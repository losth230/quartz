// Store React — persistance locale et multijoueur strict.
// En mode Supabase, les mutations restent locales pendant le tour. Les actions
// inter-joueurs passent par une outbox persistée AVANT leur commit local ; la
// fin de tour confirme toute l'outbox, vérifie tous les sièges de la référence,
// puis utilise la Edge Function ou un repli local publié uniquement par CAS.
//
// Repères d'audit conservés : R5 (2026-10-19) a brûlé le protocole v1 et son
// feature flag ; le bug du 2026-10-18 (mode/salon jamais persistés, joueur
// rejoué déconnecté) est couvert par LS_SALON/LS_NUMERO et la réintégration
// ci-dessous. L'ancien best-effort et le « Forcer » qui ignoraient la barrière
// ne sont surtout pas restaurés : les bugs du 2026-10-17 sont traités par
// sections filtrées par siège, outbox idempotente, CAS et relectures strictes.

import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react'
import type { GameState } from '../engine/types'
import { runTurn } from '../engine/tour'
import { etatReseau } from '../engine/fusion'
import type { SetupLine } from '../engine/setup'
import { createGame } from '../engine/setup'
import { cfgOf, convergerConfig, type GameConfig } from '../config/defaultConfig'
import * as storage from './storage'
import * as remote from '../supabase/client'
import { jsonCanonique } from '../supabase/jsonStrict'
import { entetesDepuisEvenements, empreinteEntetesEvenements } from '../supabase/operations'
import {
  analyserBarriere, construireBrouillonResolution, preparerEtatAvecConfig,
  verifierContinuiteReference,
} from './resolutionLocale'
import {
  FileEvenements, cleClientSection, nouvelleCleClient,
} from './fileEvenements'

export type Mode = 'local' | 'supabase'
export interface ResultatAction {
  ok: boolean
  message: string
  avertissement?: boolean
}

const LS_SALON = 'cpe.salon'
const LS_NUMERO = 'cpe.monNumero'
function readPersistedSalon(): string {
  try { return window.localStorage.getItem(LS_SALON) ?? '' } catch { return '' }
}
function persistSalon(salonId: string): boolean {
  try {
    if (salonId) window.localStorage.setItem(LS_SALON, salonId)
    else window.localStorage.removeItem(LS_SALON)
    return true
  } catch { return false }
}
function numeroInitial(): number {
  try {
    const brut = window.localStorage.getItem(LS_NUMERO)
    if (!brut) return 1
    const n = Number(brut)
    return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 1
  } catch { return 1 }
}

export interface EtatBarriere {
  prets: Set<number>
  attendus: number[]
  monTourPousse: boolean
}
const BARRIERE_VIDE: EtatBarriere = { prets: new Set(), attendus: [], monTourPousse: false }

interface GameContextValue {
  state: GameState | null
  mode: Mode
  salon: string
  saving: boolean
  conflit: boolean
  lastSavedAt: number | null
  /** R3 (2026-10-19) : échec localStorage visible, avec export JSON de
   * secours dans TurnBar ; ne jamais laisser la partie ne vivre qu'en mémoire
   * sans avertissement (quota ou mode privé). */
  saveLocaleEchec: boolean
  globalConfig: GameConfig
  peutEditerConfig: boolean
  calculTour: boolean
  erreurMultijoueur: string | null
  setGlobalCfg: (fn: (c: GameConfig) => void) => void
  newGame: (setups: SetupLine[], seed: number, mode: Mode, salon?: string) => void
  creerPartie: (setups: SetupLine[], seed: number, mode: Mode, salon?: string) => Promise<ResultatAction>
  joinGame: (salon: string) => Promise<ResultatAction>
  monNumero: number
  setMonNumero: (n: number) => void
  barriere: EtatBarriere
  forceNextTurn: () => void
  nextTurn: () => void
  reessayerMultijoueur: () => Promise<boolean>
  update: (mutator: (s: GameState) => void) => void
  /** Applique une action inter-joueurs et persiste son événement avant le
   * commit local. Null/undefined du mutateur = aucune action, aucun envoi. */
  updatePartagee: (
    type: 'transfert_ville' | 'transfert_pop',
    mutator: (s: GameState) => Record<string, unknown> | null | undefined,
  ) => Promise<boolean>
  replaceState: (s: GameState) => void
  reset: () => void
  importState: (json: string) => boolean
  exportState: () => string
}

const GameContext = createContext<GameContextValue | null>(null)

function initialGlobalConfig(): GameConfig {
  const loaded = storage.loadGlobalConfig()
  return JSON.parse(JSON.stringify(cfgOf(loaded ?? undefined).config)) as GameConfig
}

/** F3 (audit 2026-10-27) : clone en séparant la population et en gardant la
 * config par référence. Les mutateurs s'exécutent HORS du updater React ;
 * l'ancienne file pendingMutators et ses effets de bord au rendu sont retirés. */
function clonerEtat(prev: GameState): GameState {
  const population = structuredClone(prev.population)
  return {
    ...structuredClone({ ...prev, population: {}, config: undefined }),
    population,
    config: prev.config,
  } as GameState
}

function sectionPour(state: GameState, joueur: number): remote.SectionJoueur {
  const player = state.players.find((p) => p.n === joueur)
  if (!player) throw new Error(`Siège J${joueur} absent de l'état local`)
  const population = state.population[joueur]
  const routes = state.routesCommerce
  const citesLibres = state.citesLibres
  const log = state.log
  if (!Array.isArray(population) || !Array.isArray(routes) || !Array.isArray(citesLibres) || !Array.isArray(log)) {
    throw new Error(`Section J${joueur} refusée : population, routes, cités libres et log doivent être des tableaux`)
  }
  return {
    player: structuredClone(player),
    population: structuredClone(population),
    // Bug 2026-10-17 : ne jamais pousser les routes des autres sièges, sous
    // peine de les dupliquer lors de la fusion des sections.
    routes: structuredClone(routes.filter((r) => r.joueur === joueur)),
    citesLibres: structuredClone(citesLibres),
    log: structuredClone(log.slice(-50)),
    tour: state.turn,
  }
}

function empreinteLocale(state: GameState): string {
  return jsonCanonique(etatReseau(state))
}

function messageErreur(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

interface Operation { id: number }

export function GameProvider({ children }: { children: React.ReactNode }) {
  const erreurInitialeRef = useRef<string | null>(null)
  const [globalConfig, setGlobalConfig] = useState<GameConfig>(initialGlobalConfig)
  const [state, setState] = useState<GameState | null>(() => {
    try {
      const loaded = storage.loadLocal()
      if (!loaded) return null
      return preparerEtatAvecConfig(loaded, convergerConfig(globalConfig))
    } catch (e) {
      erreurInitialeRef.current = `Sauvegarde locale refusée : ${messageErreur(e)}`
      return null
    }
  })
  const [mode, setMode] = useState<Mode>('local')
  const [salon, setSalon] = useState('')
  const [saving, setSaving] = useState(false)
  const [conflit, setConflit] = useState(false)
  const [saveLocaleEchec, setSaveLocaleEchec] = useState(false)
  const [calculTour, setCalculTour] = useState(false)
  const [erreurMultijoueur, setErreurMultijoueur] = useState<string | null>(erreurInitialeRef.current)
  const [monNumero, setMonNumero] = useState<number>(numeroInitial)
  const [barriere, setBarriere] = useState<EtatBarriere>(BARRIERE_VIDE)
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)

  const stateRef = useRef(state)
  const globalConfigRef = useRef(globalConfig)
  const modeRef = useRef<Mode>(mode)
  const salonRef = useRef(salon)
  const monNumeroRef = useRef(monNumero)
  const barriereRef = useRef<EtatBarriere>(barriere)
  const referenceRef = useRef<remote.ReferenceDistante | null>(null)
  const generationRef = useRef(0)
  const operationRef = useRef(0)
  const operationEnCoursRef = useRef(false)
  const blocageRef = useRef<string | null>(null)
  const localDirtyRef = useRef(false)
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const persistPending = useRef<GameState | null>(null)
  const relancerRef = useRef<(reprise?: boolean) => Promise<void>>(async () => {})

  const outboxRef = useRef<FileEvenements | null>(null)
  if (!outboxRef.current) {
    outboxRef.current = new FileEvenements({
      getItem: (cle) => window.localStorage.getItem(cle),
      setItem: (cle, valeur) => window.localStorage.setItem(cle, valeur),
      removeItem: (cle) => window.localStorage.removeItem(cle),
      keys: () => {
        const cles: string[] = []
        for (let i = 0; i < window.localStorage.length; i++) {
          const cle = window.localStorage.key(i)
          if (cle !== null) cles.push(cle)
        }
        return cles
      },
    }, (e) => remote.envoyerEvenement(e))
  }
  const outbox = outboxRef.current

  const majBarriere = useCallback((valeur: EtatBarriere) => {
    barriereRef.current = valeur
    setBarriere(valeur)
  }, [])

  const flushLocal = useCallback((specifique?: GameState): boolean => {
    if (persistTimer.current) clearTimeout(persistTimer.current)
    persistTimer.current = null
    const aSauver = specifique ?? persistPending.current ?? stateRef.current
    persistPending.current = null
    if (!aSauver) {
      if (!operationEnCoursRef.current) setSaving(false)
      return true
    }
    const ok = storage.saveLocal(aSauver)
    setSaveLocaleEchec(!ok)
    if (ok) setLastSavedAt(Date.now())
    // Une opération réseau peut avoir commencé après le debounce local : son
    // verrou et son indicateur restent actifs jusqu'à finOperation/invalidation.
    if (!operationEnCoursRef.current) setSaving(false)
    return ok
  }, [])

  const planifierLocal = useCallback((s: GameState) => {
    persistPending.current = s
    if (persistTimer.current) clearTimeout(persistTimer.current)
    setSaving(true)
    persistTimer.current = setTimeout(() => flushLocal(), 400)
  }, [flushLocal])

  const commiterEtat = useCallback((s: GameState, options: { dirty?: boolean; immediate?: boolean } = {}) => {
    stateRef.current = s
    setState(s)
    generationRef.current++
    localDirtyRef.current = options.dirty !== false
    if (options.immediate) flushLocal(s)
    else planifierLocal(s)
  }, [flushLocal, planifierLocal])

  // Marqueur (x) historique : toute config extérieure est convergée avant
  // adoption, puis injectée sans écraser les autres champs de l'état.
  const syncGlobalCfg = useCallback((config: GameConfig, injecter = true) => {
    const clone = JSON.parse(JSON.stringify(convergerConfig(config))) as GameConfig
    globalConfigRef.current = clone
    setGlobalConfig(clone)
    storage.saveGlobalConfig(clone)
    const courant = stateRef.current
    if (injecter && courant && courant.config !== clone) {
      const suivant = { ...courant, config: clone }
      stateRef.current = suivant
      setState(suivant)
      generationRef.current++
    }
  }, [])

  const invaliderOperations = useCallback(() => {
    operationRef.current++
    operationEnCoursRef.current = false
    setSaving(false)
    setCalculTour(false)
  }, [])

  const debutOperation = useCallback((ignorerBlocage = false): Operation | null => {
    if (operationEnCoursRef.current || (!ignorerBlocage && blocageRef.current)) return null
    const operation = { id: ++operationRef.current }
    operationEnCoursRef.current = true
    setSaving(true)
    return operation
  }, [])

  const operationValide = useCallback((operation: Operation, generation?: number): boolean => {
    if (operationRef.current !== operation.id) return false
    if (generation !== undefined && generationRef.current !== generation) {
      // Le token est encore le nôtre mais sa base a changé : libérer CE
      // verrou. Si une opération plus récente existe, le test d'id ci-dessus
      // est déjà sorti sans toucher à son état.
      operationEnCoursRef.current = false
      setSaving(false)
      setCalculTour(false)
      return false
    }
    return true
  }, [])

  const finOperation = useCallback((operation: Operation) => {
    if (operationRef.current !== operation.id) return
    operationEnCoursRef.current = false
    setSaving(false)
    setCalculTour(false)
  }, [])

  const bloquerResolution = useCallback((message: string) => {
    generationRef.current++
    invaliderOperations()
    setErreurMultijoueur(message)
  }, [invaliderOperations])

  const bloquerMultijoueur = useCallback((message: string) => {
    blocageRef.current = message
    generationRef.current++
    invaliderOperations()
    setErreurMultijoueur(message)
  }, [invaliderOperations])

  const listerOutbox = useCallback((salonId: string) => {
    try { return outbox.lister(salonId) } catch (e) {
      bloquerMultijoueur(messageErreur(e))
      return null
    }
  }, [outbox, bloquerMultijoueur])

  /** Accepte une référence stricte. Sauf jointure explicite, un même tour ne
   * remplace jamais les actions locales ; un tour distant plus récent prime,
   * sauf si une outbox non confirmée impose un blocage visible. */
  const accepterReference = useCallback((
    reference: remote.ReferenceDistante,
    config: GameConfig,
    jointureExplicite = false,
    avertissement = '',
    remplacerLocalPlusRecent = false,
  ): boolean => {
    const local = stateRef.current
    const enAttente = listerOutbox(reference.id)
    if (!enAttente) return false
    if (!local && enAttente.length > 0) {
      referenceRef.current = reference
      bloquerMultijoueur('La sauvegarde locale est absente mais son outbox ne l’est pas ; référence conservée sans adoption, utilisez « Réessayer »')
      return false
    }
    if (local && local.turn > reference.state.turn && !remplacerLocalPlusRecent) {
      setErreurMultijoueur(`Référence plus ancienne ignorée (local tour ${local.turn}, distant tour ${reference.state.turn})`)
      return false
    }
    if (local && local.turn === reference.state.turn && !jointureExplicite) {
      if (referenceRef.current?.empreinteState === reference.empreinteState) {
        referenceRef.current = reference
        return true
      }
      bloquerMultijoueur('Deux références différentes existent pour le même tour ; aucune version locale ou distante n’a été écrasée')
      return false
    }
    if (local && reference.state.turn > local.turn && enAttente.length > 0) {
      bloquerMultijoueur('Le salon a avancé alors que des actions locales ne sont pas confirmées ; versions conservées sans écrasement')
      return false
    }
    const avaitDesActionsLocales = localDirtyRef.current
    const actionsNonPoussees = Boolean(local && (
      (reference.state.turn > local.turn && avaitDesActionsLocales)
      || (remplacerLocalPlusRecent && local.turn > reference.state.turn)
    ))
    try {
      const preparation = preparerEtatAvecConfig(reference.state, config)
      invaliderOperations()
      syncGlobalCfg(config, false)
      referenceRef.current = reference
      commiterEtat(preparation, { dirty: false, immediate: true })
      majBarriere(BARRIERE_VIDE)
      const message = avertissement || (actionsNonPoussees
        ? 'Référence distante adoptée ; des actions locales non poussées ont pu être perdues'
        : '')
      blocageRef.current = null
      setConflit(Boolean(message))
      setErreurMultijoueur(message || null)
      return true
    } catch (e) {
      bloquerMultijoueur(`Référence distante inutilisable : ${messageErreur(e)}`)
      return false
    }
  }, [bloquerMultijoueur, commiterEtat, invaliderOperations, listerOutbox, majBarriere, syncGlobalCfg])

  const installerSalon = useCallback((salonId: string): string => {
    modeRef.current = 'supabase'
    salonRef.current = salonId
    setMode('supabase')
    setSalon(salonId)
    return persistSalon(salonId)
      ? ''
      : 'Salon actif en mémoire, mais sa réintégration automatique ne peut pas être mémorisée'
  }, [])

  const joinGame = useCallback(async (salonId: string): Promise<ResultatAction> => {
    // Une jointure est un choix explicite : elle peut sortir d'un blocage de
    // contexte, mais jamais écraser une outbox encore non réconciliée.
    const operation = debutOperation(true)
    if (!operation) return { ok: false, message: erreurMultijoueur ?? 'Une opération multijoueur est déjà en cours' }
    try {
      const enAttente = listerOutbox(salonId)
      if (!enAttente) return { ok: false, message: blocageRef.current ?? 'Outbox illisible' }
      if (enAttente.length) {
        const message = 'Des événements de ce salon sont encore locaux ; utilisez « Réessayer » ou exportez puis réinitialisez avant de rejoindre'
        bloquerMultijoueur(message)
        return { ok: false, message }
      }
      const config = await remote.chargerConfigMondiale()
      if (!operationValide(operation)) return { ok: false, message: 'Jointure invalidée par une opération plus récente' }
      if (!config.ok) { finOperation(operation); setErreurMultijoueur(config.erreur); return { ok: false, message: config.erreur } }
      const reference = await remote.loadRemote(salonId)
      if (!operationValide(operation)) return { ok: false, message: 'Jointure invalidée par une opération plus récente' }
      if (!reference.ok) { finOperation(operation); setErreurMultijoueur(reference.erreur); return { ok: false, message: reference.erreur } }
      if (!reference.valeur.state.players.some((p) => p.n === monNumeroRef.current)) {
        const message = `Siège J${monNumeroRef.current} absent du salon ; choisissez un siège existant avant de rejoindre`
        finOperation(operation); setErreurMultijoueur(message); return { ok: false, message }
      }
      const local = stateRef.current
      let avertissement = !local && erreurInitialeRef.current
        ? `${erreurInitialeRef.current} Jointure explicite : la sauvegarde illisible sera remplacée par la référence distante.`
        : ''
      if (local && local.turn > reference.valeur.state.turn) {
        const message = 'La sauvegarde locale est plus récente que le salon ; jointure bloquée sans écrasement'
        finOperation(operation); setErreurMultijoueur(message); return { ok: false, message }
      }
      if (local && local.turn === reference.valeur.state.turn) {
        try {
          if (empreinteLocale(local) !== reference.valeur.empreinteState) {
            avertissement = [avertissement, 'Jointure explicite : la sauvegarde locale du même tour a été remplacée par la référence distante']
              .filter(Boolean).join(' ')
          }
        } catch (e) {
          const message = `Sauvegarde locale invalide, jointure bloquée : ${messageErreur(e)}`
          finOperation(operation); setErreurMultijoueur(message); return { ok: false, message }
        }
      }
      const ok = accepterReference(reference.valeur, config.valeur, true, avertissement)
      if (!ok) {
        finOperation(operation)
        return { ok: false, message: blocageRef.current ?? 'Jointure impossible' }
      }
      erreurInitialeRef.current = null
      // Ne mémoriser le salon qu'après une adoption réussie : une jointure
      // refusée ne doit pas changer silencieusement le contexte courant.
      const avertissementFinal = [avertissement, installerSalon(salonId)].filter(Boolean).join(' ')
      if (avertissementFinal) {
        setConflit(true)
        setErreurMultijoueur(avertissementFinal)
      }
      finOperation(operation)
      return {
        ok: true,
        message: avertissementFinal || `Salon « ${salonId} » rejoint`,
        avertissement: Boolean(avertissementFinal),
      }
    } catch (e) {
      const message = `Jointure impossible : ${messageErreur(e)}`
      finOperation(operation); setErreurMultijoueur(message)
      return { ok: false, message }
    }
  }, [accepterReference, bloquerMultijoueur, debutOperation, finOperation, installerSalon, listerOutbox, operationValide, erreurMultijoueur])

  const newGame = useCallback((setups: SetupLine[], seed: number, m: Mode, salonId?: string) => {
    if (m === 'supabase') {
      setErreurMultijoueur('Utilisez « Créer la partie » pour créer et vérifier le salon distant')
      return
    }
    invaliderOperations()
    erreurInitialeRef.current = null
    blocageRef.current = null
    referenceRef.current = null
    localDirtyRef.current = false
    modeRef.current = 'local'; salonRef.current = ''
    setMode('local'); setSalon(''); setErreurMultijoueur(null); setConflit(false)
    majBarriere(BARRIERE_VIDE)
    persistSalon('')
    const s = createGame(setups, seed, 'local', convergerConfig(globalConfigRef.current))
    commiterEtat(s, { dirty: false, immediate: true })
    void salonId
  }, [commiterEtat, invaliderOperations, majBarriere])

  const creerPartie = useCallback(async (
    setups: SetupLine[], seed: number, m: Mode, salonId?: string,
  ): Promise<ResultatAction> => {
    if (m !== 'supabase') {
      newGame(setups, seed, m)
      return { ok: true, message: 'Partie locale créée' }
    }
    if (!salonId) return { ok: false, message: 'Code de salon requis' }
    const operation = debutOperation(true)
    if (!operation) return { ok: false, message: erreurMultijoueur ?? 'Une opération multijoueur est déjà en cours' }
    try {
      const enAttente = listerOutbox(salonId)
      if (!enAttente) return { ok: false, message: blocageRef.current ?? 'Outbox illisible' }
      if (enAttente.length) {
        const message = 'Des événements de ce salon sont encore locaux ; réconciliez-les ou réinitialisez avant de créer une partie avec ce code'
        bloquerMultijoueur(message)
        return { ok: false, message }
      }
      const config = await remote.chargerConfigMondiale()
      if (!operationValide(operation)) return { ok: false, message: 'Création invalidée par une opération plus récente' }
      if (!config.ok) { finOperation(operation); setErreurMultijoueur(config.erreur); return { ok: false, message: config.erreur } }
      const candidat = createGame(setups, seed, 'supabase', config.valeur)
      if (!candidat.players.some((p) => p.n === monNumeroRef.current)) {
        const message = `Siège J${monNumeroRef.current} absent de la nouvelle partie`
        finOperation(operation); setErreurMultijoueur(message); return { ok: false, message }
      }
      const avertissementRemplacement = stateRef.current
        ? 'Création explicite : la sauvegarde locale précédente a été remplacée par la nouvelle référence.'
        : erreurInitialeRef.current
          ? `${erreurInitialeRef.current} Création explicite : la sauvegarde illisible sera remplacée par la nouvelle référence.`
          : ''
      const creation = await remote.creerSalonRemote(salonId, candidat)
      if (!operationValide(operation)) return { ok: false, message: 'Création invalidée par une opération plus récente' }
      if (creation.ok) {
        const ok = accepterReference(creation.valeur, config.valeur, true, avertissementRemplacement, true)
        if (!ok) {
          finOperation(operation)
          const detail = blocageRef.current ?? 'référence relue non adoptée'
          setErreurMultijoueur(`Salon distant créé, mais adoption locale bloquée : ${detail}`)
          return { ok: false, message: `Salon distant créé, mais adoption locale bloquée : ${detail}` }
        }
        erreurInitialeRef.current = null
        const avertissementCreation = [avertissementRemplacement, installerSalon(salonId)].filter(Boolean).join(' ')
        if (avertissementCreation) {
          setConflit(true)
          setErreurMultijoueur(avertissementCreation)
        }
        finOperation(operation)
        return {
          ok: true,
          message: avertissementCreation || `Salon « ${salonId} » créé et publié`,
          avertissement: Boolean(avertissementCreation),
        }
      }
      if (!creation.incertain) {
        finOperation(operation); setErreurMultijoueur(creation.erreur)
        return { ok: false, message: creation.erreur }
      }
      // Réponse perdue après un INSERT peut-être réussi : ne rejoindre que
      // l'existant strictement identique. Un autre état reste un conflit visible.
      const existant = await remote.loadRemote(salonId)
      if (!operationValide(operation)) return { ok: false, message: 'Réconciliation invalidée' }
      if (!existant.ok) {
        const message = `${creation.erreur} ; relecture impossible : ${existant.erreur}`
        finOperation(operation); setErreurMultijoueur(message); return { ok: false, message }
      }
      let memeEtat: boolean
      try { memeEtat = empreinteLocale(candidat) === existant.valeur.empreinteState } catch (e) {
        const message = `État candidat invalide pendant la réconciliation : ${messageErreur(e)}`
        finOperation(operation); setErreurMultijoueur(message); return { ok: false, message }
      }
      if (!memeEtat) {
        const message = 'La réponse de création a été perdue et le salon existant est DIFFÉRENT du candidat ; aucune version locale ou distante n’a été écrasée. Vérifiez le code et l’historique avant de rejoindre explicitement.'
        bloquerMultijoueur(message)
        return { ok: false, message }
      }
      const avertissementExistant = 'La réponse de création a été perdue ; le salon existant identique a été rejoint. La création initiale reste incertaine.'
      const ok = accepterReference(
        existant.valeur, config.valeur, true,
        [avertissementExistant, avertissementRemplacement].filter(Boolean).join(' '), true,
      )
      if (!ok) {
        finOperation(operation)
        return { ok: false, message: blocageRef.current ?? avertissementExistant }
      }
      erreurInitialeRef.current = null
      const avertissement = [avertissementExistant, avertissementRemplacement, installerSalon(salonId)].filter(Boolean).join(' ')
      setConflit(true)
      setErreurMultijoueur(avertissement)
      finOperation(operation)
      return { ok: true, message: avertissement, avertissement: true }
    } catch (e) {
      const message = `Création impossible : ${messageErreur(e)}`
      finOperation(operation); setErreurMultijoueur(message)
      return { ok: false, message }
    }
  }, [accepterReference, bloquerMultijoueur, debutOperation, finOperation, installerSalon, listerOutbox, newGame, operationValide, erreurMultijoueur])

  const setMonNumeroPersist = useCallback((n: number) => {
    if (modeRef.current === 'supabase' && salonRef.current) {
      setErreurMultijoueur('Le siège est verrouillé une fois le salon rejoint')
      return
    }
    if (!Number.isInteger(n) || n < 1 || n > 8) {
      setErreurMultijoueur('Numéro de joueur invalide')
      return
    }
    monNumeroRef.current = n
    setMonNumero(n)
    try { window.localStorage.setItem(LS_NUMERO, String(n)) } catch { setErreurMultijoueur('Le siège ne peut pas être mémorisé dans ce navigateur') }
  }, [])

  const mutationBloquee = useCallback((): boolean => {
    if (blocageRef.current) { setErreurMultijoueur(blocageRef.current); return true }
    if (operationEnCoursRef.current) { setErreurMultijoueur('Une opération multijoueur est en cours ; mutation refusée pour éviter une course'); return true }
    if (modeRef.current === 'supabase' && barriereRef.current.monTourPousse) {
      setErreurMultijoueur('La section de fin de tour est déjà poussée ; les mutations sont verrouillées jusqu’à la résolution')
      return true
    }
    return false
  }, [])

  // F3 / bug 2026-10-17 : le mutateur et runTurn restent hors du updater ;
  // commiterEtat met stateRef à jour SYNCHRONEMENT avant tout await réseau.
  const update = useCallback((mutator: (s: GameState) => void) => {
    const precedent = stateRef.current
    if (!precedent || mutationBloquee()) return
    try {
      const draft = clonerEtat(precedent)
      mutator(draft)
      commiterEtat(draft)
    } catch (e) { setErreurMultijoueur(`Mutation refusée : ${messageErreur(e)}`) }
  }, [commiterEtat, mutationBloquee])

  const updatePartagee = useCallback(async (
    type: 'transfert_ville' | 'transfert_pop',
    mutator: (s: GameState) => Record<string, unknown> | null | undefined,
  ): Promise<boolean> => {
    const precedent = stateRef.current
    if (!precedent || mutationBloquee()) return false
    if (modeRef.current !== 'supabase' || !salonRef.current) {
      try {
        const draft = clonerEtat(precedent)
        const payload = mutator(draft)
        if (!payload) return false
        commiterEtat(draft, { immediate: true })
        return true
      } catch (e) { setErreurMultijoueur(`Action refusée : ${messageErreur(e)}`); return false }
    }
    const operation = debutOperation()
    if (!operation) return false
    const salonId = salonRef.current
    try {
      const draft = clonerEtat(precedent)
      const payload = mutator(draft)
      if (!payload) { finOperation(operation); return false }
      const evenement = {
        salon: salonId, tour: draft.turn, joueur: monNumeroRef.current, type, payload,
        cleClient: nouvelleCleClient(type),
      }
      // Persistance AVANT commit local et AVANT réseau.
      outbox.enfiler(evenement)
      commiterEtat(draft, { immediate: true })
      const generation = generationRef.current
      const resultat = await outbox.pousser(salonId)
      if (!operationValide(operation, generation)) return false
      if (!resultat.ok) { bloquerMultijoueur(resultat.erreur); return false }
      if (resultat.valeur.restantes !== 0) {
        bloquerMultijoueur('Des événements locaux restent non confirmés ; résolution et nouvelles mutations bloquées')
        return false
      }
      finOperation(operation)
      return true
    } catch (e) {
      bloquerMultijoueur(`Action partagée non persistée ou non confirmée : ${messageErreur(e)}`)
      return false
    }
  }, [bloquerMultijoueur, commiterEtat, debutOperation, finOperation, mutationBloquee, operationValide, outbox])

  const resoudreDistant = useCallback(async (
    operation: Operation,
    generation: number,
    reference: remote.ReferenceDistante,
    tour: number,
    erreurServeur: string,
  ): Promise<void> => {
    // Après un échec incertain, relire avant tout runTurn local.
    const refRelue = await remote.loadRemote(reference.id)
    if (!operationValide(operation, generation)) return
    if (!refRelue.ok) { bloquerResolution(`${erreurServeur} ; relecture impossible : ${refRelue.erreur}`); return }
    // La référence ayant servi à la barrière ne doit pas avoir été réécrite
    // pendant l'appel serveur. Un tour plus récent est adopté ci-dessous ;
    // toute autre divergence bloque avant la lecture des événements/runTurn.
    const continuite = verifierContinuiteReference(reference, refRelue.valeur, tour)
    if (continuite) { bloquerResolution(`${erreurServeur} ; ${continuite}`); return }
    const cfgRelu = await remote.chargerConfigMondiale()
    if (!operationValide(operation, generation)) return
    if (!cfgRelu.ok) { bloquerResolution(cfgRelu.erreur); return }
    if (refRelue.valeur.state.turn > tour) {
      accepterReference(refRelue.valeur, cfgRelu.valeur)
      return
    }
    const events = await remote.lireEvenementsTourRemote(reference.id, tour)
    if (!operationValide(operation, generation)) return
    if (!events.ok) { bloquerResolution(events.erreur); return }
    const empreinteEvents = jsonCanonique(events.valeur)
    setCalculTour(true)
    await new Promise((resolve) => setTimeout(resolve, 30))
    if (!operationValide(operation, generation)) return
    let draft: GameState
    try {
      draft = construireBrouillonResolution({
        reference: refRelue.valeur, config: cfgRelu.valeur,
        evenements: events.valeur, tourAttendu: tour,
      }, (brouillon) => {
        brouillon.log.push({ turn: tour, type: 'Système', joueur: null, texte: `⚠️ ${erreurServeur} — repli local publié par CAS.` })
        runTurn(brouillon)
      }).draft
    } catch (e) { bloquerResolution(`Repli local refusé : ${messageErreur(e)}`); return }
    // Même garde anti-course que la Edge Function : une action arrivée pendant
    // runTurn interdit la publication de ce brouillon qui l'ignorerait.
    const eventsRecents = await remote.lireEvenementsTourRemote(reference.id, tour)
    if (!operationValide(operation, generation)) return
    if (!eventsRecents.ok) { bloquerResolution(eventsRecents.erreur); return }
    if (jsonCanonique(eventsRecents.valeur) !== empreinteEvents) {
      bloquerResolution('Événements modifiés pendant le repli local ; relire et recommencer, aucune publication')
      return
    }
    const publication = await remote.publierEtatFusionne(refRelue.valeur, draft)
    if (!operationValide(operation, generation)) return
    if (publication.ok) {
      accepterReference(publication.valeur, cfgRelu.valeur, false, 'Edge Function indisponible : repli local publié par CAS')
      return
    }
    // Échec incertain OU conflit CAS : relire ne relance aucune écriture.
    // Si un autre exécutant a publié, adopter sa référence ; sinon conserver
    // les deux versions et afficher à la fois l'écriture et la relecture.
    const apres = await remote.loadRemote(reference.id)
    if (!operationValide(operation, generation)) return
    if (!apres.ok) {
      bloquerResolution(`${publication.erreur} ; relecture impossible : ${apres.erreur}`)
      return
    }
    if (apres.valeur.state.turn > tour) {
      const cfgApres = await remote.chargerConfigMondiale()
      if (!operationValide(operation, generation)) return
      if (!cfgApres.ok) { bloquerResolution(cfgApres.erreur); return }
      accepterReference(apres.valeur, cfgApres.valeur, false, 'Un autre exécutant a publié le tour ; référence distante adoptée après échec du CAS local')
      return
    }
    bloquerResolution(`${publication.erreur} ; relecture toujours au tour ${apres.valeur.state.turn}`)
  }, [accepterReference, bloquerResolution, operationValide])

  const adopterReferencePubliee = useCallback(async (
    operation: Operation,
    generation: number,
    salonId: string,
    tourLocal: number,
    tourMinimal: number,
    contexte: string,
  ): Promise<void> => {
    const publier = await remote.loadRemote(salonId)
    if (!operationValide(operation, generation)) return
    if (!publier.ok) {
      bloquerResolution(`${contexte} ; relecture impossible : ${publier.erreur}`)
      return
    }
    if (publier.valeur.state.turn <= tourLocal || publier.valeur.state.turn < tourMinimal) {
      bloquerResolution(`${contexte} ; relecture incohérente : tour distant ${publier.valeur.state.turn}, local ${tourLocal}, minimum annoncé ${tourMinimal}`)
      return
    }
    // La Edge Function a pu lire une config plus récente que le client :
    // réinjecter l'ancienne ferait diverger le prochain runTurn local.
    const configPubliee = await remote.chargerConfigMondiale()
    if (!operationValide(operation, generation)) return
    if (!configPubliee.ok) { bloquerResolution(configPubliee.erreur); return }
    if (!accepterReference(publier.valeur, configPubliee.valeur)) {
      bloquerResolution(`${contexte} : référence relue non adoptée ; aucune version écrasée`)
    }
  }, [accepterReference, bloquerResolution, operationValide])

  const relancer = useCallback(async (reprise = false): Promise<void> => {
    const local = stateRef.current
    const salonId = salonRef.current
    if (!local || modeRef.current !== 'supabase' || !salonId) return
    if (barriereRef.current.monTourPousse && !reprise) {
      setErreurMultijoueur('Section déjà poussée ; utilisez « Réessayer » après correction du problème affiché')
      return
    }
    const operation = debutOperation(reprise)
    if (!operation) { setErreurMultijoueur(blocageRef.current ?? 'Opération déjà en cours'); return }
    const generation = generationRef.current
    try {
      const moi = monNumeroRef.current
      if (!local.players.some((p) => p.n === moi)) {
        bloquerMultijoueur(`Siège J${moi} absent de la partie`); return
      }
      if (!barriereRef.current.monTourPousse) {
        outbox.enfiler({
          salon: salonId, tour: local.turn, joueur: moi, type: 'section',
          payload: sectionPour(local, moi) as unknown as Record<string, unknown>,
          cleClient: cleClientSection(salonId, local.turn, moi),
        })
        majBarriere({ ...barriereRef.current, monTourPousse: true })
      }
      const pousse = await outbox.pousser(salonId)
      if (!operationValide(operation, generation)) return
      if (!pousse.ok) { bloquerMultijoueur(pousse.erreur); return }
      if (pousse.valeur.restantes !== 0) {
        bloquerMultijoueur('Outbox non vide après envoi ; aucune résolution tentée'); return
      }
      const config = await remote.chargerConfigMondiale()
      if (!operationValide(operation, generation)) return
      if (!config.ok) { bloquerResolution(config.erreur); return }
      const reference = await remote.loadRemote(salonId)
      if (!operationValide(operation, generation)) return
      if (!reference.ok) { bloquerResolution(reference.erreur); return }
      if (reference.valeur.state.turn > local.turn) { accepterReference(reference.valeur, config.valeur); return }
      if (reference.valeur.state.turn !== local.turn) {
        bloquerResolution(`Référence au tour ${reference.valeur.state.turn}, état local au tour ${local.turn}`); return
      }
      if (referenceRef.current
        && referenceRef.current.state.turn === local.turn
        && referenceRef.current.empreinteState !== reference.valeur.empreinteState) {
        bloquerMultijoueur('La référence a changé sans changer de tour ; base locale et distante conservées sans écrasement')
        return
      }
      referenceRef.current = reference.valeur
      let evenements = await remote.lireEvenementsTourRemote(salonId, local.turn)
      if (!operationValide(operation, generation)) return
      if (!evenements.ok) { bloquerResolution(evenements.erreur); return }
      let analyse = analyserBarriere(reference.valeur, evenements.valeur, local.turn)
      majBarriere({ prets: analyse.prets, attendus: analyse.attendus, monTourPousse: true })
      let empreinteEntetes = empreinteEntetesEvenements(entetesDepuisEvenements(evenements.valeur))

      // Polling borné et LÉGER : les payloads de population ne sont relus que
      // lorsqu'un en-tête change, jamais toutes les deux secondes (egress).
      // Toute erreur est visible et interrompt le poll au lieu d'être transformée
      // en liste vide. Le realtime peut invalider ce token.
      for (let tick = 0; analyse.manquants.length && tick < 60; tick++) {
        // saving reste vrai pendant toute l'opération : les boutons Réessayer
        // et Forcer ne doivent pas apparaître cliquables alors que le verrou
        // de mutation est encore détenu par ce polling.
        await new Promise((resolve) => setTimeout(resolve, 2000))
        if (!operationValide(operation, generation)) return
        const entetes = await remote.lireEntetesEvenementsTourRemote(salonId, local.turn)
        if (!operationValide(operation, generation)) return
        if (!entetes.ok) { bloquerResolution(entetes.erreur); return }
        const empreinteLue = empreinteEntetesEvenements(entetes.valeur)
        if (empreinteLue === empreinteEntetes) continue
        evenements = await remote.lireEvenementsTourRemote(salonId, local.turn)
        if (!operationValide(operation, generation)) return
        if (!evenements.ok) { bloquerResolution(evenements.erreur); return }
        if (empreinteEntetesEvenements(entetesDepuisEvenements(evenements.valeur)) !== empreinteLue) {
          bloquerResolution('La file a changé entre le polling léger et sa relecture complète ; aucune résolution, utilisez « Réessayer »')
          return
        }
        analyse = analyserBarriere(reference.valeur, evenements.valeur, local.turn)
        empreinteEntetes = empreinteLue
        majBarriere({ prets: analyse.prets, attendus: analyse.attendus, monTourPousse: true })
      }
      if (analyse.manquants.length) {
        bloquerResolution(`Barrière incomplète : sièges ${analyse.manquants.join(', ')} sans section. « Forcer » ne les ignore pas.`)
        return
      }

      const serveur = await remote.resoudreTourServeur(salonId, local.turn)
      if (!operationValide(operation, generation)) return
      if (serveur.ok) {
        await adopterReferencePubliee(
          operation, generation, salonId, local.turn, serveur.tour,
          'Résolution serveur confirmée',
        )
        return
      }
      if (serveur.incertain && !serveur.repliLocalAutorise) {
        // Réponse 200 malformée : relecture seulement, aucun runTurn local.
        await adopterReferencePubliee(
          operation, generation, salonId, local.turn, local.turn + 1, serveur.error,
        )
        return
      }
      if (!serveur.repliLocalAutorise) { bloquerResolution(serveur.error); return }
      await resoudreDistant(operation, generation, reference.valeur, local.turn, serveur.error)
    } catch (e) {
      const message = `Fin de tour interrompue : ${messageErreur(e)}`
      // Avant la section confirmée, une erreur de persistance/préparation doit
      // bloquer aussi les mutations ; après, « Réessayer » reste possible.
      if (barriereRef.current.monTourPousse) bloquerResolution(message)
      else bloquerMultijoueur(message)
    }
  }, [accepterReference, adopterReferencePubliee, bloquerMultijoueur, bloquerResolution, debutOperation, finOperation, majBarriere, operationValide, outbox, resoudreDistant])
  relancerRef.current = relancer

  // F4 (2026-10-27) : bandeau de calcul PUIS yield de 30 ms avant runTurn,
  // hors updater React ; le jeton empêche un ancien calcul de publier après
  // une référence plus récente.
  const nextTurnLocal = useCallback(async () => {
    const operation = debutOperation()
    if (!operation) return
    const generation = generationRef.current
    setCalculTour(true)
    await new Promise((resolve) => setTimeout(resolve, 30))
    if (!operationValide(operation, generation)) return
    try {
      const precedent = stateRef.current
      if (!precedent) { finOperation(operation); return }
      const draft = clonerEtat(precedent)
      runTurn(draft)
      commiterEtat(draft, { immediate: true })
      localDirtyRef.current = false
      finOperation(operation)
    } catch (e) { setErreurMultijoueur(`Calcul du tour impossible : ${messageErreur(e)}`); finOperation(operation) }
  }, [commiterEtat, debutOperation, finOperation, operationValide])

  const nextTurn = useCallback(() => {
    if (modeRef.current === 'supabase' && salonRef.current) void relancerRef.current(false)
    else void nextTurnLocal()
  }, [nextTurnLocal])

  const forceNextTurn = useCallback(() => {
    // « Forcer » relance le même protocole strict : aucun siège absent n'est
    // retiré de la liste et aucune publication directe n'est autorisée.
    if (modeRef.current === 'supabase') void relancerRef.current(true)
    else void nextTurnLocal()
  }, [nextTurnLocal])

  const reessayerMultijoueur = useCallback(async (): Promise<boolean> => {
    const salonId = salonRef.current
    if (!salonId || operationEnCoursRef.current) return false
    const operation = debutOperation(true)
    if (!operation) return false
    const generation = generationRef.current
    const repriseResolution = barriereRef.current.monTourPousse
    const bloquerReprise = (message: string) => {
      if (repriseResolution) bloquerResolution(message)
      else bloquerMultijoueur(message)
    }
    try {
      const enAttente = listerOutbox(salonId)
      if (!enAttente) return false
      if (!enAttente.length && !repriseResolution) {
        finOperation(operation)
        setErreurMultijoueur('Ce blocage ne se résout pas par un simple renvoi ; rejoignez explicitement le salon ou exportez puis réinitialisez la copie locale')
        return false
      }
      if (enAttente.length) {
        const resultat = await outbox.pousser(salonId)
        if (!operationValide(operation, generation)) return false
        if (!resultat.ok || resultat.valeur.restantes !== 0) {
          bloquerMultijoueur(resultat.ok ? 'Outbox encore non vide' : resultat.erreur)
          return false
        }
      }
      // Après un envoi autrefois incertain, relire avant de lever le blocage.
      const config = await remote.chargerConfigMondiale()
      if (!operationValide(operation, generation)) return false
      if (!config.ok) { bloquerReprise(config.erreur); return false }
      const reference = await remote.loadRemote(salonId)
      if (!operationValide(operation, generation)) return false
      if (!reference.ok) { bloquerReprise(reference.erreur); return false }
      const local = stateRef.current
      if (!local) {
        // La sauvegarde a pu être perdue tandis que l'outbox persistait. Les
        // événements viennent d'être confirmés : adopter la base distante ne
        // les efface pas, ils seront rejoués lors de la prochaine résolution.
        return accepterReference(reference.valeur, config.valeur, true, 'Sauvegarde locale absente ; outbox réconciliée et référence distante adoptée')
      }
      if (reference.valeur.state.turn > local.turn) {
        return accepterReference(
          reference.valeur, config.valeur, false,
          'Événements de l’outbox confirmés ; référence distante plus récente adoptée. Vérifiez les autres mutations locales non poussées',
        )
      }
      if (local.turn > reference.valeur.state.turn) {
        bloquerMultijoueur('La copie locale reste plus récente que le salon ; aucune version écrasée')
        return false
      }
      if (referenceRef.current
        && referenceRef.current.state.turn === reference.valeur.state.turn
        && referenceRef.current.empreinteState !== reference.valeur.empreinteState) {
        bloquerMultijoueur('La référence du même tour a changé pendant la panne ; blocage conservé')
        return false
      }
      referenceRef.current = reference.valeur
      blocageRef.current = null
      setErreurMultijoueur(null)
      finOperation(operation)
      if (repriseResolution) await relancerRef.current(true)
      return true
    } catch (e) {
      bloquerReprise(`Réessai multijoueur interrompu : ${messageErreur(e)}`)
      return false
    }
  }, [accepterReference, bloquerMultijoueur, bloquerResolution, debutOperation, finOperation, listerOutbox, operationValide, outbox])

  const setGlobalCfg = useCallback((fn: (c: GameConfig) => void) => {
    if (stateRef.current) return
    try {
      const draft = JSON.parse(JSON.stringify(convergerConfig(globalConfigRef.current))) as GameConfig
      fn(draft)
      syncGlobalCfg(draft, false)
      void remote.sauverConfigMondiale(draft).then((resultat) => {
        if (!resultat.ok) setErreurMultijoueur(resultat.erreur)
      })
    } catch (e) { setErreurMultijoueur(`Configuration refusée : ${messageErreur(e)}`) }
  }, [syncGlobalCfg])

  const replaceState = useCallback((s: GameState) => {
    if (modeRef.current === 'supabase') {
      setErreurMultijoueur('Remplacement global interdit dans un salon ; passez par les mutations et la fin de tour')
      return
    }
    commiterEtat(s, { immediate: true })
  }, [commiterEtat])

  const reset = useCallback(() => {
    // Le salon courant peut avoir été quitté sans purger son outbox : le reset
    // explicite nettoie donc toutes les files de ce navigateur, pas seulement
    // celle dont le code est encore mémorisé.
    try { outbox.purgerTout() } catch (e) {
      setErreurMultijoueur(`Reset annulé, outbox non purgeable : ${messageErreur(e)}`); return
    }
    invaliderOperations()
    erreurInitialeRef.current = null
    storage.clearLocal()
    persistSalon('')
    stateRef.current = null; setState(null)
    modeRef.current = 'local'; salonRef.current = ''
    setMode('local'); setSalon(''); setConflit(false); setErreurMultijoueur(null)
    referenceRef.current = null; localDirtyRef.current = false; blocageRef.current = null
    majBarriere(BARRIERE_VIDE)
  }, [invaliderOperations, majBarriere, outbox])

  const importState = useCallback((json: string): boolean => {
    if (modeRef.current === 'supabase') {
      setErreurMultijoueur('Import global interdit dans un salon multijoueur')
      return false
    }
    const s = storage.importJson(json)
    if (!s) { setErreurMultijoueur('Import JSON invalide ; aucune version existante écrasée'); return false }
    try {
      const prepare = preparerEtatAvecConfig(s, convergerConfig(globalConfigRef.current))
      commiterEtat(prepare, { immediate: true })
      erreurInitialeRef.current = null
      return true
    } catch (e) { setErreurMultijoueur(`Import refusé : ${messageErreur(e)}`); return false }
  }, [commiterEtat])

  const exportState = useCallback(() => (state ? storage.exportJson(state) : ''), [state])

  // Réintégration au montage : même tour = local conservé ; local plus récent
  // = blocage ; distant plus récent = distant prime sauf outbox non confirmée.
  useEffect(() => {
    let actif = true
    const salonId = readPersistedSalon()
    void (async () => {
      if (!salonId) {
        const config = await remote.chargerConfigMondiale()
        if (!actif || !config.ok) {
          if (actif && !config.ok && config.code !== 'CONFIG_ABSENTE') setErreurMultijoueur(config.erreur)
          return
        }
        syncGlobalCfg(config.valeur)
        return
      }
      const operation = debutOperation(true)
      if (!operation) return
      const generationInitiale = generationRef.current
      const valideMontage = () => {
        if (!actif) return false
        if (operationValide(operation, generationInitiale)) return true
        // Si CE token est toujours le nôtre mais que l'état a changé, ne pas
        // laisser une réintégration silencieusement annulée.
        if (operationRef.current === operation.id) {
          setErreurMultijoueur('Réintégration interrompue car la copie locale a changé ; rejoignez explicitement le salon')
        }
        return false
      }
      const config = await remote.chargerConfigMondiale()
      if (!valideMontage()) return
      if (!config.ok) { bloquerMultijoueur(config.erreur); return }
      const reference = await remote.loadRemote(salonId)
      if (!valideMontage()) return
      if (!reference.ok) { bloquerMultijoueur(reference.erreur); return }
      const enAttente = listerOutbox(salonId)
      if (!enAttente || !valideMontage()) return
      const local = stateRef.current
      const avertissementSalon = installerSalon(salonId)
      if (!local && erreurInitialeRef.current) {
        referenceRef.current = reference.valeur
        bloquerMultijoueur(`${erreurInitialeRef.current} ; réintégration automatique bloquée pour ne pas écraser la sauvegarde illisible. Conservez une copie du stockage local, puis rejoignez explicitement le salon ou réinitialisez.`)
        return
      }
      if (!local) {
        if (enAttente.length) {
          referenceRef.current = reference.valeur
          bloquerMultijoueur(`La sauvegarde locale est absente mais son outbox ne l’est pas ; versions conservées, utilisez « Réessayer » ${avertissementSalon}`)
          return
        }
        accepterReference(reference.valeur, config.valeur, true, avertissementSalon)
        return
      }
      if (local.turn > reference.valeur.state.turn) {
        referenceRef.current = reference.valeur
        bloquerMultijoueur(`Sauvegarde locale plus récente (tour ${local.turn}) que le salon (tour ${reference.valeur.state.turn}) ; aucune version écrasée ${avertissementSalon}`)
        return
      }
      if (reference.valeur.state.turn > local.turn) {
        if (enAttente.length) {
          referenceRef.current = reference.valeur
          bloquerMultijoueur(`Le distant est plus récent et des actions locales ne sont pas confirmées ; versions conservées ${avertissementSalon}`)
          return
        }
        accepterReference(
          reference.valeur, config.valeur, false,
          [
            'Le salon avait avancé pendant votre absence ; référence distante adoptée. Des mutations locales non poussées ont pu être perdues',
            avertissementSalon,
          ].filter(Boolean).join(' '),
        )
        return
      }
      // Même tour : le local contient légitimement des actions absentes de la
      // référence. On le conserve et on réenvoie toute outbox commencée. Comme
      // la base de référence n'est pas persistée, on le marque PRUDEMMENT comme
      // potentiellement sale : une avance distante ultérieure affichera un
      // avertissement au lieu de prétendre que ce local était certainement propre.
      referenceRef.current = reference.valeur
      const localConfig = { ...local, config: config.valeur }
      commiterEtat(localConfig, { dirty: true, immediate: true })
      if (avertissementSalon) {
        setConflit(true)
        setErreurMultijoueur(avertissementSalon)
      }
      const generation = generationRef.current
      if (enAttente.length) {
        const pousse = await outbox.pousser(salonId)
        if (!actif || !operationValide(operation, generation)) return
        if (!pousse.ok) { bloquerMultijoueur(pousse.erreur); return }
        if (pousse.valeur.restantes !== 0) {
          bloquerMultijoueur('Des événements sont apparus pendant la réintégration ; outbox conservée et mutations bloquées')
          return
        }
      }
      const events = await remote.lireEvenementsTourRemote(salonId, local.turn)
      if (!actif || !operationValide(operation, generation)) return
      if (!events.ok) { bloquerMultijoueur(events.erreur); return }
      try {
        const analyse = analyserBarriere(reference.valeur, events.valeur, local.turn)
        majBarriere({ prets: analyse.prets, attendus: analyse.attendus, monTourPousse: analyse.prets.has(monNumeroRef.current) })
        finOperation(operation)
      } catch (e) { bloquerMultijoueur(`Barrière de réintégration invalide : ${messageErreur(e)}`) }
    })()
    return () => {
      actif = false
      generationRef.current++
      invaliderOperations()
      if (persistPending.current) storage.saveLocal(persistPending.current)
    }
    // Une seule réintégration au montage ; les callbacks sont invalidés par
    // génération et par le nettoyage ci-dessus (y compris en StrictMode).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Realtime strict : le signal ne porte jamais l'état accepté. Un ticket
  // empêche les réponses de config de se terminer dans le désordre ; à
  // l’adoption, accepterReference arbitre contre l’état local LE PLUS RÉCENT.
  useEffect(() => {
    if (mode !== 'supabase' || !salon) return
    let actif = true
    let sequence = 0
    const unsub = remote.subscribeRemote(salon, (reference) => {
      const ticket = ++sequence
      void (async () => {
        const config = await remote.chargerConfigMondiale()
        if (!actif || ticket !== sequence || salonRef.current !== salon) return
        if (!config.ok) { bloquerMultijoueur(config.erreur); return }
        accepterReference(reference, config.valeur)
      })()
    }, (message) => { if (actif) setErreurMultijoueur(message) })
    return () => {
      actif = false
      sequence++
      unsub()
    }
  }, [mode, salon, accepterReference, bloquerMultijoueur])

  const peutEditerConfig = state == null
  const value = useMemo<GameContextValue>(() => ({
    state, mode, salon, saving, conflit, lastSavedAt, saveLocaleEchec,
    globalConfig, peutEditerConfig, setGlobalCfg, calculTour, erreurMultijoueur,
    newGame, creerPartie, joinGame, nextTurn, update, updatePartagee,
    replaceState, reset, importState, exportState, monNumero,
    setMonNumero: setMonNumeroPersist, barriere, forceNextTurn, reessayerMultijoueur,
  }), [
    state, mode, salon, saving, conflit, lastSavedAt, saveLocaleEchec, globalConfig,
    peutEditerConfig, setGlobalCfg, calculTour, erreurMultijoueur, newGame, creerPartie,
    joinGame, nextTurn, update, updatePartagee, replaceState, reset, importState,
    exportState, monNumero, setMonNumeroPersist, barriere, forceNextTurn, reessayerMultijoueur,
  ])

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext)
  if (!ctx) throw new Error('useGame doit être utilisé dans <GameProvider>')
  return ctx
}
