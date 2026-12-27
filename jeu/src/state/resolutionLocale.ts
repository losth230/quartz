// Résolution locale gardée, pure et sans réseau. Le store fournit référence,
// configuration et événements tous relus strictement ; ce module refuse toute
// barrière incomplète ou tout rejeu impossible AVANT la publication CAS.

import type { GameState } from '../engine/types'
import type { GameConfig } from '../config/defaultConfig'
import { normaliserEtat } from '../engine/villes'
import { elargirEtat } from '../engine/compact'
import { migrerEtat } from '../engine/migrations'
import {
  fusionnerSections, rejouerEvenementsPartages, appliquerConfigMondiale,
  type SectionJoueurFusion, type EvenementPartage,
} from '../engine/fusion'
import { runTurn } from '../engine/tour'
import {
  partitionEvenements, canonicaliserEvenementExistant, validerCoherenceTour,
  type EvenementDistance, type ReferenceDistante,
} from '../supabase/operations'
import { canonicaliserJson } from '../supabase/jsonStrict'

export type CodeErreurResolution = 'CONFIG_ABSENTE' | 'FORME_INVALIDE' | 'TOUR_INCOHERENT' | 'BARRIERE_INCOMPLETE' | 'REJEU_IMPOSSIBLE'

export class ErreurResolution extends Error {
  readonly code: CodeErreurResolution
  constructor(code: CodeErreurResolution, message: string) {
    super(message)
    this.name = 'ErreurResolution'
    this.code = code
  }
}

export function preparerEtatAvecConfig(state: GameState, config: GameConfig): GameState {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new ErreurResolution('CONFIG_ABSENTE', 'CONFIG_ABSENTE : configuration mondiale requise')
  }
  const copie = structuredClone({ ...state, config: undefined }) as GameState
  copie.config = canonicaliserJson(config)
  elargirEtat(copie)
  // Indépendant du tampon schema : un état schema=4 peut malgré tout avoir
  // un champ optionnel absent, et un champ présent malformé doit lever ici.
  normaliserEtat(copie)
  migrerEtat(copie)
  normaliserEtat(copie)
  return copie
}

export interface BarriereAnalysee {
  attendus: number[]
  manquants: number[]
  prets: Set<number>
  sections: Record<string, SectionJoueurFusion>
  partages: EvenementPartage[]
}

function siegesPayloadValides(e: EvenementDistance, attendus: number[]): boolean {
  if (e.type === 'transfert_ville') {
    return attendus.includes(e.payload.src as number) && attendus.includes(e.payload.dst as number)
  }
  if (e.type === 'transfert_pop') {
    for (const cle of [e.payload.src, e.payload.dst]) {
      if (!cle || typeof cle !== 'object' || Array.isArray(cle)) return false
      const detenteur = cle as Record<string, unknown>
      if (detenteur.kind === 'joueur' && !attendus.includes(detenteur.n as number)) return false
    }
  }
  return true
}

export function analyserBarriere(
  reference: ReferenceDistante,
  evenements: EvenementDistance[],
  tourAttendu: number,
): BarriereAnalysee {
  const coherence = validerCoherenceTour(reference.state.turn, reference.tourPublie)
  if (coherence) throw new ErreurResolution('FORME_INVALIDE', coherence)
  if (reference.state.turn !== tourAttendu) {
    throw new ErreurResolution('TOUR_INCOHERENT', `Référence au tour ${reference.state.turn}, résolution demandée pour ${tourAttendu}`)
  }
  const attendus = reference.state.players.map((p) => p.n)
  if (!attendus.length || new Set(attendus).size !== attendus.length) {
    throw new ErreurResolution('FORME_INVALIDE', 'sièges de référence invalides ou dupliqués')
  }
  const ids = new Set<number>()
  for (const e of evenements) {
    if (!Number.isInteger(e.id) || e.id < 1 || ids.has(e.id)) {
      throw new ErreurResolution('FORME_INVALIDE', 'identifiant d’événement invalide ou dupliqué')
    }
    ids.add(e.id)
    if (e.salon !== reference.id) throw new ErreurResolution('FORME_INVALIDE', 'événement d’un autre salon')
    if (e.tour !== tourAttendu) throw new ErreurResolution('FORME_INVALIDE', 'événement d’un autre tour')
    try {
      canonicaliserEvenementExistant({
        salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type,
        payload: e.payload, cleClient: e.cleClient,
      })
    } catch (erreur) {
      throw new ErreurResolution('FORME_INVALIDE', erreur instanceof Error ? erreur.message : String(erreur))
    }
    if (!siegesPayloadValides(e, attendus)) {
      throw new ErreurResolution('FORME_INVALIDE', `siège source/destination étranger dans l’événement ${e.id}`)
    }
  }
  const partition = partitionEvenements(evenements, attendus)
  if (partition.erreur) throw new ErreurResolution('FORME_INVALIDE', partition.erreur)
  const manquants = attendus.filter((n) => !partition.prets.has(n))
  return {
    attendus,
    manquants,
    prets: partition.prets,
    sections: partition.sections as Record<string, SectionJoueurFusion>,
    partages: partition.partages.map((e) => ({ joueur: e.joueur, type: e.type, payload: e.payload })),
  }
}

export interface EntreeResolutionLocale {
  reference: ReferenceDistante
  config: GameConfig
  evenements: EvenementDistance[]
  tourAttendu: number
}

/**
 * Vérifie que la référence relue après un échec serveur est bien celle qui a
 * servi à préparer la barrière. Un tour plus récent est laissé au chemin
 * d'adoption du store ; un tour plus ancien ou une réécriture du même tour
 * interdisent tout runTurn/publish local.
 *
 * Les métadonnées updatedAt/updatedBy sont volontairement comparées aussi :
 * même si elles ne modifient pas le jeu, leur changement peut signaler une
 * écriture concurrente. Le repli conservateur demande alors une nouvelle
 * tentative au lieu de publier sur une base dont la continuité est douteuse.
 */
export function verifierContinuiteReference(
  referenceInitiale: ReferenceDistante,
  referenceRelue: ReferenceDistante,
  tourAttendu: number,
): string | null {
  if (referenceRelue.id !== referenceInitiale.id) {
    return `salon de référence changé (${referenceInitiale.id} → ${referenceRelue.id})`
  }
  if (referenceInitiale.state.turn !== tourAttendu) {
    return `référence initiale au tour ${referenceInitiale.state.turn}, résolution demandée pour ${tourAttendu}`
  }
  if (referenceRelue.state.turn > tourAttendu) return null
  if (referenceRelue.state.turn < tourAttendu) {
    return `référence relue au tour ${referenceRelue.state.turn}, antérieure au tour ${tourAttendu}`
  }
  if (referenceRelue.tourPublie !== referenceInitiale.tourPublie
    || referenceRelue.empreinteState !== referenceInitiale.empreinteState
    || referenceRelue.updatedAt !== referenceInitiale.updatedAt
    || referenceRelue.updatedBy !== referenceInitiale.updatedBy) {
    return 'la référence a changé sans changer de tour ; repli local interrompu, aucune publication'
  }
  return null
}

export function construireBrouillonResolution(
  entree: EntreeResolutionLocale,
  executerTour: (draft: GameState) => void = runTurn,
): { draft: GameState; barriere: BarriereAnalysee } {
  const barriere = analyserBarriere(entree.reference, entree.evenements, entree.tourAttendu)
  if (barriere.manquants.length) {
    throw new ErreurResolution('BARRIERE_INCOMPLETE', `Barrière incomplète : sièges ${barriere.manquants.join(', ')} sans section`)
  }
  let draft: GameState
  try {
    const reference = preparerEtatAvecConfig(entree.reference.state, entree.config)
    draft = fusionnerSections(reference, barriere.sections)
    const erreursRejeu = rejouerEvenementsPartages(draft, barriere.partages)
    if (erreursRejeu.length) throw new ErreurResolution('REJEU_IMPOSSIBLE', erreursRejeu.join(' ; '))
    appliquerConfigMondiale(draft, entree.config)
  } catch (e) {
    if (e instanceof ErreurResolution) throw e
    throw new ErreurResolution('FORME_INVALIDE', `Préparation de la résolution impossible : ${e instanceof Error ? e.message : String(e)}`)
  }
  try { executerTour(draft) } catch (e) {
    throw new ErreurResolution('FORME_INVALIDE', `runTurn a échoué : ${e instanceof Error ? e.message : String(e)}`)
  }
  if (draft.turn !== entree.tourAttendu + 1) {
    throw new ErreurResolution('TOUR_INCOHERENT', `runTurn doit produire exactement le tour ${entree.tourAttendu + 1}`)
  }
  return { draft, barriere }
}
