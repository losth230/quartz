// Opérations Supabase strictes et injectables. Aucune erreur, ligne nulle ou
// forme inattendue n'est convertie en liste vide / absence silencieuse.

import type { GameState } from '../engine/types'
import type { GameConfig } from '../config/defaultConfig'
import { etatReseau } from '../engine/fusion'
import { elargirEtat, ErreurFormatEtat } from '../engine/compact'
import { canonicaliserJson, estObjetJson, jsonCanonique, memeJsonCanonique, ErreurJsonStrict } from './jsonStrict'

export class ErreurFormeOperation extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurFormeOperation'
  }
}

function estErreurForme(e: unknown): boolean {
  return e instanceof ErreurFormeOperation || e instanceof ErreurJsonStrict || e instanceof ErreurFormatEtat
}

export const TABLE_PARTIES = 'parties_chasse_peche'
export const TABLE_EVENTS = 'cp_events'
export const CONFIG_MONDIALE_ID = '__config__'

// Les types fluides de supabase-js sont volontairement laissés au wrapper ;
// les tests fournissent un petit double qui compte précisément les requêtes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ClientOperations { from(table: string): any }

export interface ReferenceDistante {
  id: string
  state: GameState
  tourPublie: number
  updatedAt: string
  updatedBy: string
  /** JSON canonique de l'état réseau BRUT, avant élargissement des défauts. */
  empreinteState: string
}

/** Métadonnées légères du polling : ne jamais y ajouter `state`, dont la
 * lecture toutes les cinq secondes épuiserait le quota egress Supabase. */
export interface VersionReference {
  id: string
  tourPublie: number
  updatedAt: string
  updatedBy: string
}

export function empreinteVersionReference(version: VersionReference): string {
  return jsonCanonique({
    id: version.id,
    tourPublie: version.tourPublie,
    updatedAt: version.updatedAt,
    updatedBy: version.updatedBy,
  })
}

export interface EvenementDistance {
  id: number
  salon: string
  tour: number
  joueur: number
  type: string
  payload: Record<string, unknown>
  cleClient: string
}

/** En-tête sans payload pour le polling de barrière. Toute modification
 * d'en-tête provoque une lecture complète et stricte avant toute résolution. */
export interface EnteteEvenement {
  id: number
  salon: string
  tour: number
  joueur: number
  type: string
  cleClient: string
}

export function entetesDepuisEvenements(evenements: readonly EvenementDistance[]): EnteteEvenement[] {
  return evenements.map((e) => ({
    id: e.id, salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type, cleClient: e.cleClient,
  }))
}

export function empreinteEntetesEvenements(entetes: readonly EnteteEvenement[]): string {
  return jsonCanonique(entetes)
}

export type CodeErreurOperation =
  | 'SALON_INVALIDE' | 'SALON_INTROUVABLE' | 'SALON_EXISTANT'
  | 'CONFIG_ABSENTE' | 'FORME_INVALIDE' | 'REFUS_DEFINITIF'
  | 'RESEAU' | 'CONFLIT_CLE' | 'CONFLIT_CAS' | 'PERSISTANCE'

export interface EchecOperation {
  ok: false
  erreur: string
  code: CodeErreurOperation
  /** True : aucune reprise automatique et aucun repli local. */
  definitif: boolean
  /** True : l'écriture a pu aboutir malgré l'erreur ; relire avant toute décision. */
  incertain: boolean
}

export type ResultatOperation<T> =
  | { ok: true; valeur: T; dejaPublie?: boolean }
  | EchecOperation

export function succesOperation<T>(valeur: T, dejaPublie = false): ResultatOperation<T> {
  return dejaPublie ? { ok: true, valeur, dejaPublie: true } : { ok: true, valeur }
}

export function echecOperation(
  code: CodeErreurOperation,
  erreur: string,
  definitif: boolean,
  incertain = false,
): EchecOperation {
  return { ok: false, code, erreur, definitif, incertain }
}

function messageErreur(e: unknown): string {
  if (e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string') {
    return (e as { message: string }).message
  }
  return String(e)
}

export function statutHttp(e: unknown): number | null {
  if (!e || typeof e !== 'object') return null
  const r = e as { status?: unknown; statusCode?: unknown }
  const brut = typeof r.status === 'number' ? r.status : r.statusCode
  return typeof brut === 'number' && Number.isInteger(brut) ? brut : null
}

export function estRefusDefinitif(e: unknown): boolean {
  const statut = statutHttp(e)
  // 404 peut signifier « Edge Function absente » et reste retryable pour la
  // résolution. Tout autre 4xx est un refus définitif, y compris les 4xx
  // moins courants : ne jamais les transformer en issue réseau incertaine.
  if (statut !== null && statut >= 400 && statut < 500 && statut !== 404) return true
  const code = e && typeof e === 'object' ? (e as { code?: unknown }).code : null
  return code === '23505' || code === '42501'
}

function echecReseau(e: unknown, contexte: string, ecriture: boolean): EchecOperation {
  const definitif = estRefusDefinitif(e)
  return echecOperation(
    definitif ? 'REFUS_DEFINITIF' : 'RESEAU',
    `${contexte} : ${messageErreur(e)}`,
    definitif,
    ecriture && !definitif,
  )
}

function echecForme(contexte: string, detail: string, ecriture = false): EchecOperation {
  return echecOperation('FORME_INVALIDE', `${contexte} : ${detail}`, true, ecriture)
}

export function validerSalon(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 128
    && id.trim() === id && id !== CONFIG_MONDIALE_ID && !/[\u0000-\u001f]/.test(id)
}

function entier(valeur: unknown, min = 0): valeur is number {
  return typeof valeur === 'number' && Number.isInteger(valeur) && valeur >= min
}

function objetSimple(valeur: unknown): valeur is Record<string, unknown> {
  return estObjetJson(valeur)
}

function validerMetadonneesEcriture(clientId: unknown, maintenant: unknown): void {
  if (typeof clientId !== 'string' || !clientId.trim() || clientId.length > 256) {
    throw new ErreurFormeOperation('updated_by absent, vide ou trop long')
  }
  if (typeof maintenant !== 'string' || !maintenant.trim()) {
    throw new ErreurFormeOperation('updated_at absent ou vide')
  }
}

export function validerCoherenceTour(tour: unknown, tourPublie: unknown): string | null {
  if (!entier(tour, 1)) return 'state.turn doit être un entier ≥ 1'
  if (!entier(tourPublie, 0)) return 'tour_publie doit être un entier ≥ 0'
  if (tour === 1 && tourPublie !== 0) return 'tour initial 1 : tour_publie doit valoir 0'
  if (tour > 1 && tourPublie !== tour) return 'après le tour initial, tour_publie doit égaler state.turn'
  return null
}

/** Valide et élargit une COPIE ; ne mute jamais la ligne reçue. */
export function copierEtatStrict(state: unknown, contexte = 'état'): GameState {
  if (!objetSimple(state)) throw new ErreurFormeOperation(`${contexte} : objet JSON attendu`)
  const copie = structuredClone(state) as unknown as GameState
  const brut = copie as unknown as Record<string, unknown>
  if (!entier(brut.turn, 1)) throw new ErreurFormeOperation(`${contexte} : tour entier ≥ 1 attendu`)
  if (!Array.isArray(brut.players) || brut.players.length === 0) throw new ErreurFormeOperation(`${contexte} : players non vide attendu`)
  const sieges = new Set<number>()
  for (const p of brut.players) {
    if (!objetSimple(p) || !entier(p.n, 1) || sieges.has(p.n)) throw new ErreurFormeOperation(`${contexte} : siège invalide ou dupliqué`)
    sieges.add(p.n)
  }
  if (!objetSimple(brut.population)) throw new ErreurFormeOperation(`${contexte} : population objet attendu`)
  for (const n of sieges) {
    if (!Array.isArray(brut.population[n])) {
      throw new ErreurFormeOperation(`${contexte} : population[${n}] doit être un tableau, absent ou malformé refusé`)
    }
  }
  for (const cle of ['log', 'history', 'routesCommerce', 'citesLibres', 'dogmes', 'dogmesBonus']) {
    if (brut[cle] !== undefined && !Array.isArray(brut[cle])) throw new ErreurFormeOperation(`${contexte} : ${cle} doit être un tableau`)
  }
  elargirEtat(copie)
  return copie
}

function versionDepuisLigne(ligne: unknown, salonAttendu: string): VersionReference {
  if (!objetSimple(ligne) || ligne.id !== salonAttendu || !validerSalon(ligne.id)
    || !entier(ligne.tour_publie, 0)
    || typeof ligne.updated_at !== 'string' || !ligne.updated_at
    || typeof ligne.updated_by !== 'string' || !ligne.updated_by.trim()) {
    throw new ErreurFormeOperation('métadonnées de salon absentes, malformées ou différentes de la requête')
  }
  return {
    id: salonAttendu,
    tourPublie: ligne.tour_publie as number,
    updatedAt: ligne.updated_at as string,
    updatedBy: ligne.updated_by as string,
  }
}

function referenceDepuisLigne(ligne: unknown, salonAttendu?: string): ReferenceDistante {
  if (!objetSimple(ligne)) throw new ErreurFormeOperation('ligne de salon objet attendu')
  const id = ligne.id
  if (typeof id !== 'string' || !validerSalon(id) || (salonAttendu !== undefined && id !== salonAttendu)) {
    throw new ErreurFormeOperation('id de salon absent ou différent de la requête')
  }
  const coherence = validerCoherenceTour(ligne.state && (ligne.state as Record<string, unknown>).turn, ligne.tour_publie)
  if (coherence) throw new ErreurFormeOperation(coherence)
  const stateReseau = canonicaliserJson(ligne.state) as unknown as GameState
  const state = copierEtatStrict(stateReseau, `salon ${id}`)
  const coherenceRelue = validerCoherenceTour(state.turn, ligne.tour_publie)
  if (coherenceRelue) throw new ErreurFormeOperation(coherenceRelue)
  if (typeof ligne.updated_at !== 'string' || !ligne.updated_at
    || typeof ligne.updated_by !== 'string' || !ligne.updated_by.trim()) {
    throw new ErreurFormeOperation('updated_at/updated_by absents ou malformés')
  }
  return {
    id,
    state,
    tourPublie: ligne.tour_publie as number,
    updatedAt: ligne.updated_at,
    updatedBy: ligne.updated_by,
    empreinteState: jsonCanonique(etatReseau(stateReseau)),
  }
}

export async function lireReference(
  sb: ClientOperations, salon: string,
): Promise<ResultatOperation<ReferenceDistante>> {
  if (!validerSalon(salon)) return echecOperation('SALON_INVALIDE', 'Code de salon invalide', true)
  try {
    const { data, error } = await sb.from(TABLE_PARTIES)
      .select('id,state,tour_publie,updated_at,updated_by').eq('id', salon).maybeSingle()
    if (error) return echecReseau(error, `Lecture du salon ${salon}`, false)
    if (data === null) return echecOperation('SALON_INTROUVABLE', `Salon ${salon} introuvable`, true)
    return succesOperation(referenceDepuisLigne(data, salon))
  } catch (e) {
    return estErreurForme(e)
      ? echecForme(`Lecture du salon ${salon}`, messageErreur(e))
      : echecReseau(e, `Lecture du salon ${salon}`, false)
  }
}

export async function lireVersionReference(
  sb: ClientOperations, salon: string,
): Promise<ResultatOperation<VersionReference>> {
  if (!validerSalon(salon)) return echecOperation('SALON_INVALIDE', 'Code de salon invalide', true)
  try {
    const { data, error } = await sb.from(TABLE_PARTIES)
      .select('id,tour_publie,updated_at,updated_by').eq('id', salon).maybeSingle()
    if (error) return echecReseau(error, `Lecture de la version du salon ${salon}`, false)
    if (data === null) return echecOperation('SALON_INTROUVABLE', `Salon ${salon} introuvable`, true)
    return succesOperation(versionDepuisLigne(data, salon))
  } catch (e) {
    return estErreurForme(e)
      ? echecForme(`Lecture de la version du salon ${salon}`, messageErreur(e))
      : echecReseau(e, `Lecture de la version du salon ${salon}`, false)
  }
}

export async function chargerConfigRequise(
  sb: ClientOperations,
): Promise<ResultatOperation<GameConfig>> {
  try {
    const { data, error } = await sb.from(TABLE_PARTIES)
      .select('id,state').eq('id', CONFIG_MONDIALE_ID).maybeSingle()
    if (error) return echecReseau(error, 'Lecture de la configuration mondiale', false)
    if (data === null) return echecOperation('CONFIG_ABSENTE', 'CONFIG_ABSENTE : publiez la configuration mondiale avant d’utiliser le multijoueur', true)
    if (!objetSimple(data) || data.id !== CONFIG_MONDIALE_ID || !objetSimple(data.state) || !objetSimple(data.state.config)) {
      return echecForme('Configuration mondiale', 'ligne ou champ config invalide')
    }
    const config = canonicaliserJson(data.state.config) as unknown as GameConfig
    return succesOperation(config)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme('Configuration mondiale', messageErreur(e))
      : echecReseau(e, 'Lecture de la configuration mondiale', false)
  }
}

export async function sauverConfigMondiale(
  sb: ClientOperations, config: GameConfig, clientId: string, maintenant: string,
): Promise<ResultatOperation<GameConfig>> {
  let canonique: GameConfig
  let ligne: Record<string, unknown>
  try {
    if (!objetSimple(config)) return echecForme('Configuration mondiale', 'config invalide')
    validerMetadonneesEcriture(clientId, maintenant)
    canonique = canonicaliserJson(config)
    // Canonicaliser la LIGNE entière avant le premier réseau : un undefined
    // dans une métadonnée ne doit pas disparaître silencieusement au JSON.
    ligne = canonicaliserJson({
      id: CONFIG_MONDIALE_ID,
      state: { config: canonique },
      tour_publie: 0,
      updated_by: clientId,
      updated_at: maintenant,
    })
  } catch (e) {
    return echecForme('Configuration mondiale', messageErreur(e))
  }
  try {
    const { data, error } = await sb.from(TABLE_PARTIES).upsert(ligne).select('id')
    if (error) return echecReseau(error, 'Publication de la configuration mondiale', true)
    if (!Array.isArray(data) || data.length !== 1 || !objetSimple(data[0]) || data[0].id !== CONFIG_MONDIALE_ID) {
      return echecForme('Publication de la configuration mondiale', 'relecture INSERT/UPSERT invalide', true)
    }
    // Le RETURNING de l'UPSERT ne suffit pas à détecter un écrivain concurrent
    // ou une transformation serveur. Une lecture indépendante doit confirmer
    // la valeur exacte avant de présenter la configuration comme publiée.
    const relue = await chargerConfigRequise(sb)
    if (!relue.ok) return { ...relue, incertain: true }
    if (jsonCanonique(relue.valeur) !== jsonCanonique(canonique)) {
      return echecForme('Publication de la configuration mondiale', 'relecture indépendante différente de la valeur envoyée', true)
    }
    return succesOperation(relue.valeur)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme('Publication de la configuration mondiale', messageErreur(e), true)
      : echecReseau(e, 'Publication de la configuration mondiale', true)
  }
}

export function ligneCreationSalon(
  id: string, state: GameState, clientId: string, maintenant: string,
): { id: string; state: GameState; sections: Record<string, never>; turn_done: number; tour_publie: number; updated_by: string; updated_at: string } {
  return {
    id,
    state: etatReseau(state),
    sections: {},
    turn_done: state.turn,
    tour_publie: 0,
    updated_by: clientId,
    updated_at: maintenant,
  }
}

export async function creerSalon(
  sb: ClientOperations, id: string, state: GameState, clientId: string, maintenant: string,
): Promise<ResultatOperation<ReferenceDistante>> {
  if (!validerSalon(id)) return echecOperation('SALON_INVALIDE', 'Code de salon invalide', true)
  let ligne: ReturnType<typeof ligneCreationSalon>
  try {
    if (state.turn !== 1) return echecOperation('FORME_INVALIDE', 'Un nouveau salon doit commencer au tour 1', true)
    validerMetadonneesEcriture(clientId, maintenant)
    copierEtatStrict(etatReseau(state), 'création')
    ligne = ligneCreationSalon(id, state, clientId, maintenant)
    ligne = canonicaliserJson(ligne)
  } catch (e) {
    return echecForme('Création du salon', messageErreur(e))
  }
  try {
    const { data, error } = await sb.from(TABLE_PARTIES).insert(ligne).select('id,state,tour_publie,updated_at,updated_by')
    if (error) {
      if (statutHttp(error) === 409 || (error as { code?: unknown }).code === '23505') {
        return echecOperation('SALON_EXISTANT', `Le code de salon ${id} existe déjà ; rejoignez-le au lieu de le recréer`, true)
      }
      return echecReseau(error, 'Création du salon', true)
    }
    if (!Array.isArray(data) || data.length !== 1) {
      return echecForme('Création du salon', 'exactement une ligne relue est requise', true)
    }
    const relue = referenceDepuisLigne(data[0], id)
    if (relue.empreinteState !== jsonCanonique(ligne.state)) {
      return echecForme('Création du salon', 'état relu différent de la création', true)
    }
    return succesOperation(relue)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme('Création du salon', messageErreur(e), true)
      : echecReseau(e, 'Création du salon', true)
  }
}

export interface NouvelleEvenement {
  salon: string
  tour: number
  joueur: number
  type: string
  payload: Record<string, unknown>
  cleClient: string
}

function cleDetenteurValide(v: unknown): boolean {
  if (!objetSimple(v)) return false
  return (v.kind === 'joueur' && entier(v.n, 1))
    || (v.kind === 'cite' && typeof v.nom === 'string' && v.nom.length > 0)
}

export function sectionStricteValide(section: unknown, tour: number, joueur?: number): section is Record<string, unknown> {
  if (!objetSimple(section) || !objetSimple(section.player)) return false
  return section.tour === tour
    && entier(section.player.n, 1)
    && (joueur === undefined || section.player.n === joueur)
    && Array.isArray(section.population)
    && Array.isArray(section.routes)
    && Array.isArray(section.citesLibres)
    && Array.isArray(section.log)
}

function payloadEvenementValide(type: string, payload: Record<string, unknown>, nouveau: boolean): boolean {
  if (type === 'transfert_ville') {
    const commun = typeof payload.ville === 'string' && payload.ville.length > 0
      && entier(payload.src, 1) && entier(payload.dst, 1) && payload.src !== payload.dst
    if (!commun) return false
    if (payload.villeObj !== undefined && !objetSimple(payload.villeObj)) return false
    if (payload.deplaces !== undefined && !Array.isArray(payload.deplaces)) return false
    return !nouveau || (objetSimple(payload.villeObj) && Array.isArray(payload.deplaces))
  }
  if (type === 'transfert_pop') {
    return objetSimple(payload.personnage) && typeof payload.personnage.id === 'string'
      && cleDetenteurValide(payload.src) && cleDetenteurValide(payload.dst)
  }
  return false
}

function canonicaliserEvenement(e: NouvelleEvenement, nouveau: boolean): NouvelleEvenement {
  if (!validerSalon(e.salon) || !entier(e.tour, 1) || !entier(e.joueur, 1)) throw new ErreurFormeOperation('événement : salon, tour ou joueur invalide')
  if (typeof e.cleClient !== 'string' || !e.cleClient.trim() || e.cleClient.length > 256) throw new ErreurFormeOperation('événement : cle_client invalide')
  if (!objetSimple(e.payload)) throw new ErreurFormeOperation('événement : payload objet attendu')
  const payload = canonicaliserJson(e.payload)
  if (e.type === 'section') {
    if (!sectionStricteValide(payload, e.tour, e.joueur)) throw new ErreurFormeOperation('section incomplète, malformée ou d’un autre tour')
  } else if (!['transfert_ville', 'transfert_pop'].includes(e.type) || !payloadEvenementValide(e.type, payload, nouveau)) {
    throw new ErreurFormeOperation(`type ou payload d’événement invalide : ${e.type}`)
  }
  return { salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type, payload, cleClient: e.cleClient }
}

export function canonicaliserNouvelEvenement(e: NouvelleEvenement): NouvelleEvenement {
  return canonicaliserEvenement(e, true)
}

/** Relit un événement déjà persisté. Les anciens transferts de ville sans
 * villeObj/deplaces restent lisibles pour que le rejeu puisse produire son
 * erreur explicite ; une NOUVELLE écriture exige toujours le format complet. */
export function canonicaliserEvenementExistant(e: NouvelleEvenement): NouvelleEvenement {
  return canonicaliserEvenement(e, false)
}

function ligneEvenement(e: NouvelleEvenement): Record<string, unknown> {
  return {
    salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type,
    payload: e.payload, cle_client: e.cleClient,
  }
}

function evenementDepuisLigne(ligne: unknown, salon: string, tour: number): EvenementDistance {
  if (!objetSimple(ligne) || !entier(ligne.id, 1) || ligne.salon !== salon
    || !entier(ligne.tour, 1) || ligne.tour !== tour
    || !entier(ligne.joueur, 1) || typeof ligne.type !== 'string'
    || typeof ligne.cle_client !== 'string' || !ligne.cle_client || !objetSimple(ligne.payload)) {
    throw new ErreurFormeOperation('ligne cp_events malformée')
  }
  const payload = canonicaliserJson(ligne.payload)
  if (ligne.type === 'section') {
    if (!sectionStricteValide(payload, tour, ligne.joueur as number)) throw new ErreurFormeOperation(`section J${ligne.joueur} invalide ou d’un autre tour`)
  } else if (!['transfert_ville', 'transfert_pop'].includes(ligne.type) || !payloadEvenementValide(ligne.type, payload, false)) {
    throw new ErreurFormeOperation(`événement inconnu ou invalide : ${ligne.type}`)
  }
  return {
    id: ligne.id, salon, tour, joueur: ligne.joueur, type: ligne.type,
    payload, cleClient: ligne.cle_client,
  }
}

async function lireEvenementParCle(sb: ClientOperations, salon: string, cleClient: string): Promise<EvenementDistance | null> {
  const { data, error } = await sb.from(TABLE_EVENTS)
    .select('id,salon,tour,joueur,type,payload,cle_client')
    .eq('salon', salon).eq('cle_client', cleClient)
  if (error) throw error
  if (!Array.isArray(data)) throw new ErreurFormeOperation('relecture par cle_client : data null ou non tableau')
  if (data.length === 0) return null
  if (data.length !== 1) throw new ErreurFormeOperation('cle_client dupliquée')
  const brut = data[0] as Record<string, unknown>
  return evenementDepuisLigne(brut, salon, brut.tour as number)
}

function memeEvenement(a: EvenementDistance, b: NouvelleEvenement): boolean {
  return a.salon === b.salon && a.tour === b.tour && a.joueur === b.joueur
    && a.type === b.type && a.cleClient === b.cleClient && memeJsonCanonique(a.payload, b.payload)
}

export async function insererEvenement(
  sb: ClientOperations, entree: NouvelleEvenement,
): Promise<ResultatOperation<EvenementDistance>> {
  let evenement: NouvelleEvenement
  try {
    evenement = canonicaliserNouvelEvenement(entree)
  } catch (e) {
    return echecForme('Écriture cp_events', messageErreur(e))
  }
  try {
    const { data, error } = await sb.from(TABLE_EVENTS).insert(ligneEvenement(evenement))
      .select('id,salon,tour,joueur,type,payload,cle_client')
    if (error) {
      const conflit = statutHttp(error) === 409 || (error as { code?: unknown }).code === '23505'
      // Seuls les conflits d'unicité sont réconciliés. Un 400/401/403 reste
      // définitif même si une ligne portant cette clé existe par ailleurs.
      if (conflit) {
        try {
          const existante = await lireEvenementParCle(sb, evenement.salon, evenement.cleClient)
          if (existante && memeEvenement(existante, evenement)) return succesOperation(existante)
        } catch { /* le conflit reste bloquant et visible */ }
        return echecOperation('CONFLIT_CLE', `Conflit de cle_client ou de siège pour ${evenement.cleClient} ; payload non écrasé`, true)
      }
      return echecReseau(error, 'Écriture cp_events', true)
    }
    if (!Array.isArray(data) || data.length !== 1) return echecForme('Écriture cp_events', 'exactement une ligne relue est requise', true)
    const relue = evenementDepuisLigne(data[0], evenement.salon, evenement.tour)
    if (!memeEvenement(relue, evenement)) return echecForme('Écriture cp_events', 'ligne relue différente', true)
    return succesOperation(relue)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme('Écriture cp_events', messageErreur(e), true)
      : echecReseau(e, 'Écriture cp_events', true)
  }
}

export async function lireEvenementsTour(
  sb: ClientOperations, salon: string, tour: number,
): Promise<ResultatOperation<EvenementDistance[]>> {
  if (!validerSalon(salon) || !entier(tour, 1)) return echecOperation('FORME_INVALIDE', 'Lecture cp_events : salon ou tour invalide', true)
  try {
    const { data, error } = await sb.from(TABLE_EVENTS)
      .select('id,salon,tour,joueur,type,payload,cle_client').eq('salon', salon).eq('tour', tour)
    if (error) return echecReseau(error, `Lecture cp_events ${salon}/${tour}`, false)
    if (!Array.isArray(data)) return echecForme(`Lecture cp_events ${salon}/${tour}`, 'data null ou non tableau')
    const evenements = data.map((ligne) => evenementDepuisLigne(ligne, salon, tour))
      .sort((a, b) => a.id - b.id)
    const cles = new Set<string>()
    const sections = new Set<number>()
    for (const e of evenements) {
      if (cles.has(e.cleClient)) return echecOperation('FORME_INVALIDE', `cle_client dupliquée : ${e.cleClient}`, true)
      cles.add(e.cleClient)
      if (e.type === 'section') {
        if (sections.has(e.joueur)) return echecOperation('FORME_INVALIDE', `section dupliquée pour J${e.joueur}`, true)
        sections.add(e.joueur)
      }
    }
    return succesOperation(evenements)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme(`Lecture cp_events ${salon}/${tour}`, messageErreur(e))
      : echecReseau(e, `Lecture cp_events ${salon}/${tour}`, false)
  }
}

export async function lireEntetesEvenementsTour(
  sb: ClientOperations, salon: string, tour: number,
): Promise<ResultatOperation<EnteteEvenement[]>> {
  if (!validerSalon(salon) || !entier(tour, 1)) return echecOperation('FORME_INVALIDE', 'Lecture cp_events : salon ou tour invalide', true)
  try {
    // EGRESS : ce polling ne ramène jamais les sections/populations. Un
    // changement d'en-tête est ensuite validé par lireEvenementsTour.
    const { data, error } = await sb.from(TABLE_EVENTS)
      .select('id,salon,tour,joueur,type,cle_client').eq('salon', salon).eq('tour', tour)
    if (error) return echecReseau(error, `Lecture des en-têtes cp_events ${salon}/${tour}`, false)
    if (!Array.isArray(data)) return echecForme(`Lecture des en-têtes cp_events ${salon}/${tour}`, 'data null ou non tableau')
    const ids = new Set<number>()
    const cles = new Set<string>()
    const sections = new Set<number>()
    const entetes = data.map((ligne): EnteteEvenement => {
      if (!objetSimple(ligne) || !entier(ligne.id, 1) || ids.has(ligne.id)
        || ligne.salon !== salon || !entier(ligne.tour, 1) || ligne.tour !== tour
        || !entier(ligne.joueur, 1) || typeof ligne.type !== 'string' || !ligne.type
        || typeof ligne.cle_client !== 'string' || !ligne.cle_client || ligne.cle_client.length > 256
        || cles.has(ligne.cle_client)) {
        throw new ErreurFormeOperation('en-tête cp_events malformé ou dupliqué')
      }
      if (ligne.type === 'section') {
        if (sections.has(ligne.joueur)) throw new ErreurFormeOperation(`section dupliquée pour J${ligne.joueur}`)
        sections.add(ligne.joueur)
      }
      ids.add(ligne.id)
      cles.add(ligne.cle_client)
      return {
        id: ligne.id as number, salon, tour, joueur: ligne.joueur as number,
        type: ligne.type as string, cleClient: ligne.cle_client as string,
      }
    }).sort((a, b) => a.id - b.id)
    return succesOperation(entetes)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme(`Lecture des en-têtes cp_events ${salon}/${tour}`, messageErreur(e))
      : echecReseau(e, `Lecture des en-têtes cp_events ${salon}/${tour}`, false)
  }
}

export function partitionEvenements(evenements: EvenementDistance[], attendus: number[]): {
  sections: Record<string, Record<string, unknown>>
  partages: EvenementDistance[]
  prets: Set<number>
  erreur?: string
} {
  const attendusSet = new Set(attendus)
  const sections: Record<string, Record<string, unknown>> = {}
  const partages: EvenementDistance[] = []
  const prets = new Set<number>()
  const cles = new Set<string>()
  if (attendus.length === 0 || attendusSet.size !== attendus.length
    || attendus.some((n) => !entier(n, 1))) {
    return { sections, partages, prets, erreur: 'liste des sièges attendus invalide ou dupliquée' }
  }
  for (const e of evenements) {
    if (cles.has(e.cleClient)) return { sections, partages, prets, erreur: `cle_client dupliquée : ${e.cleClient}` }
    cles.add(e.cleClient)
    if (!attendusSet.has(e.joueur)) return { sections, partages, prets, erreur: `événement étranger au siège J${e.joueur}` }
    if (e.type === 'section') {
      if (prets.has(e.joueur)) return { sections, partages, prets, erreur: `section dupliquée pour J${e.joueur}` }
      sections[String(e.joueur)] = e.payload
      prets.add(e.joueur)
    } else if (e.type === 'transfert_ville' || e.type === 'transfert_pop') partages.push(e)
    else return { sections, partages, prets, erreur: `type d’événement inconnu : ${e.type}` }
  }
  return { sections, partages, prets }
}

export interface PublicationCas {
  salon: string
  tourReference: number
  tourPublieLu: number
  draft: GameState
  clientId: string
  maintenant: string
}

export async function publierEtatFusionneCas(
  sb: ClientOperations, publication: PublicationCas,
): Promise<ResultatOperation<ReferenceDistante>> {
  const { salon, tourReference, tourPublieLu, draft, clientId, maintenant } = publication
  let state: GameState
  let ligne: Record<string, unknown>
  try {
    if (!validerSalon(salon)) return echecOperation('SALON_INVALIDE', 'CAS : salon invalide ou __config__', true)
    const coherence = validerCoherenceTour(tourReference, tourPublieLu)
    if (coherence) return echecOperation('FORME_INVALIDE', `CAS : ${coherence}`, true)
    if (draft.turn !== tourReference + 1) return echecOperation('FORME_INVALIDE', 'CAS : le brouillon doit être exactement tour + 1', true)
    validerMetadonneesEcriture(clientId, maintenant)
    copierEtatStrict(etatReseau(draft), 'brouillon CAS')
    state = canonicaliserJson(etatReseau(draft))
    ligne = canonicaliserJson({
      state,
      turn_done: tourReference,
      tour_publie: draft.turn,
      updated_by: clientId,
      updated_at: maintenant,
    })
  } catch (e) {
    return echecForme('Publication CAS', messageErreur(e))
  }
  try {
    const { data, error } = await sb.from(TABLE_PARTIES).update(ligne)
      .eq('id', salon).eq('tour_publie', tourPublieLu)
      .select('id,state,tour_publie,updated_at,updated_by')
    if (error) return echecReseau(error, 'Publication CAS', true)
    if (!Array.isArray(data)) return echecForme('Publication CAS', 'relecture null ou non tableau', true)
    if (data.length === 0) {
      const actuelle = await lireReference(sb, salon)
      if (!actuelle.ok) return { ...actuelle, incertain: true }
      if (actuelle.valeur.state.turn === draft.turn
        && actuelle.valeur.empreinteState === jsonCanonique(state)) {
        return succesOperation(actuelle.valeur, true)
      }
      return echecOperation('CONFLIT_CAS', 'Publication CAS refusée : tour_publie a changé et le brouillon ne correspond pas à la référence', true)
    }
    if (data.length !== 1) return echecForme('Publication CAS', 'plusieurs lignes modifiées', true)
    const relue = referenceDepuisLigne(data[0], salon)
    if (relue.tourPublie !== draft.turn || relue.empreinteState !== jsonCanonique(state)) {
      return echecForme('Publication CAS', 'ligne relue différente du brouillon', true)
    }
    return succesOperation(relue)
  } catch (e) {
    return estErreurForme(e)
      ? echecForme('Publication CAS', messageErreur(e), true)
      : echecReseau(e, 'Publication CAS', true)
  }
}

/** Empreinte utilisée par l'outbox pour détecter clé identique/payload différent. */
export function empreinteEvenement(e: NouvelleEvenement): string {
  return jsonCanonique(canonicaliserNouvelEvenement(e))
}
