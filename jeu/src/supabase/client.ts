// Client Supabase du multijoueur. Toutes les lectures et écritures passent
// par operations.ts : une erreur, une ligne nulle ou une forme inattendue
// produit un échec visible, jamais null/false/liste vide silencieux.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { GameState } from '../engine/types'
import type { GameConfig } from '../config/defaultConfig'
import type { SectionJoueurFusion } from '../engine/fusion'
import {
  chargerConfigRequise, creerSalon, insererEvenement, lireEvenementsTour,
  lireEntetesEvenementsTour, lireReference, lireVersionReference,
  publierEtatFusionneCas, sauverConfigMondiale as sauverConfigOperation,
  validerSalon, echecOperation, empreinteVersionReference,
  TABLE_PARTIES, CONFIG_MONDIALE_ID,
  type ClientOperations, type EvenementDistance, type EnteteEvenement, type NouvelleEvenement,
  type ReferenceDistante, type ResultatOperation,
} from './operations'
import { jsonCanonique } from './jsonStrict'
import { executerResolutionServeur, type ResultatResolutionServeur } from './resolutionServeur'

export { ligneCreationSalon } from './operations'
export type { ReferenceDistante, EvenementDistance, NouvelleEvenement, ResultatOperation } from './operations'
export type { ResultatResolutionServeur } from './resolutionServeur'
export { repliLocalAutorise } from './resolutionServeur'

const LS_URL = 'cpe.supabase.url'
const LS_KEY = 'cpe.supabase.anon'
const DEFAULT_URL = 'https://kucgmmefluwmlobujanc.supabase.co'
const DEFAULT_KEY = 'sb_publishable_YB_VCzZgD2vi4xeFvFT6ZA_BA9Pwn7R'

let client: SupabaseClient | null = null

function readCreds(): { url: string; key: string } {
  let url = ''
  let key = ''
  try {
    url = window.localStorage.getItem(LS_URL) ?? ''
    key = window.localStorage.getItem(LS_KEY) ?? ''
  } catch { /* les variables d'environnement ou les défauts prennent le relais */ }
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  if (!url) url = env?.VITE_SUPABASE_URL ?? ''
  if (!key) key = env?.VITE_SUPABASE_ANON_KEY ?? ''
  if (!url) url = DEFAULT_URL
  if (!key) key = DEFAULT_KEY
  return { url, key }
}

export function supabaseCreds(): { url: string; key: string } | null {
  const { url, key } = readCreds()
  return url && key ? { url, key } : null
}

export function setSupabaseCredentials(url: string, key: string): void {
  try {
    window.localStorage.setItem(LS_URL, url.trim())
    window.localStorage.setItem(LS_KEY, key.trim())
  } catch { /* l'échec de mémorisation sera visible au prochain rechargement */ }
  client = null
}

export function clearSupabaseCredentials(): void {
  try {
    window.localStorage.removeItem(LS_URL)
    window.localStorage.removeItem(LS_KEY)
  } catch { /* rien d'autre à réinitialiser que le client ci-dessous */ }
  client = null
}

function getSupabase(): SupabaseClient | null {
  if (client) return client
  const { url, key } = readCreds()
  if (!url || !key) return null
  client = createClient(url, key, { realtime: { params: { eventsPerSecond: 5 } } })
  return client
}

function operations(): ClientOperations | null {
  try { return getSupabase() as unknown as ClientOperations | null } catch {
    client = null
    return null
  }
}

export function supabaseAvailable(): boolean {
  try { return getSupabase() !== null } catch { client = null; return false }
}

function sansClient<T>(): ResultatOperation<T> {
  return echecOperation('REFUS_DEFINITIF', 'Supabase non configuré ou client initialisable impossible', true)
}

/** Identifiant de CE navigateur, porté par updated_by et les clés client. */
export const CLIENT_ID = `c${typeof globalThis.crypto?.randomUUID === 'function'
  ? globalThis.crypto.randomUUID()
  : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`

function maintenant(): string { return new Date().toISOString() }

export async function testSupabase(): Promise<{ ok: boolean; message: string }> {
  const sb = operations()
  if (!sb) return { ok: false, message: 'Renseignez l’URL et la clé anon, puis « Connecter ».' }
  try {
    const { data, error } = await sb.from(TABLE_PARTIES).select('id').limit(1)
    if (error) return { ok: false, message: `Connexion refusée : ${error.message}. Vérifiez les identifiants et le schéma SQL.` }
    if (!Array.isArray(data)) return { ok: false, message: 'Réponse Supabase malformée (data null ou non tableau).' }
    return { ok: true, message: 'Connecté : multijoueur temps réel disponible.' }
  } catch (e) {
    return { ok: false, message: `Connexion impossible : ${e instanceof Error ? e.message : String(e)}` }
  }
}

// ── Configuration mondiale obligatoire ──────────────────────────────────
export async function chargerConfigMondiale(): Promise<ResultatOperation<GameConfig>> {
  const sb = operations()
  return sb ? chargerConfigRequise(sb) : sansClient<GameConfig>()
}

export async function sauverConfigMondiale(config: GameConfig): Promise<ResultatOperation<GameConfig>> {
  const sb = operations()
  return sb ? sauverConfigOperation(sb, config, CLIENT_ID, maintenant()) : sansClient<GameConfig>()
}

// ── Références de salon strictes ────────────────────────────────────────
export async function loadRemote(id: string): Promise<ResultatOperation<ReferenceDistante>> {
  const sb = operations()
  return sb ? lireReference(sb, id) : sansClient<ReferenceDistante>()
}

export async function creerSalonRemote(id: string, state: GameState): Promise<ResultatOperation<ReferenceDistante>> {
  const sb = operations()
  return sb ? creerSalon(sb, id, state, CLIENT_ID, maintenant()) : sansClient<ReferenceDistante>()
}

export async function publierEtatFusionne(
  reference: ReferenceDistante,
  draft: GameState,
): Promise<ResultatOperation<ReferenceDistante>> {
  const sb = operations()
  if (!sb) return sansClient<ReferenceDistante>()
  return publierEtatFusionneCas(sb, {
    salon: reference.id,
    tourReference: reference.state.turn,
    tourPublieLu: reference.tourPublie,
    draft,
    clientId: CLIENT_ID,
    maintenant: maintenant(),
  })
}

// ── Événements append-only idempotents ──────────────────────────────────
export interface SectionJoueur extends SectionJoueurFusion {
  player: unknown
  population: unknown
  routes: unknown
  citesLibres: unknown
  log: unknown
  tour: number
}

export async function envoyerEvenement(e: NouvelleEvenement): Promise<ResultatOperation<EvenementDistance>> {
  const sb = operations()
  return sb ? insererEvenement(sb, e) : sansClient<EvenementDistance>()
}

export async function pousserSectionV2(
  id: string, n: number, section: SectionJoueur,
  cleClient = `section:${section.tour}:${n}:${id}`,
): Promise<ResultatOperation<EvenementDistance>> {
  return envoyerEvenement({ salon: id, tour: section.tour, joueur: n, type: 'section', payload: section as unknown as Record<string, unknown>, cleClient })
}

export async function pousserEvenementPartage(
  id: string, tour: number, joueur: number,
  type: string, payload: Record<string, unknown>, cleClient: string,
): Promise<ResultatOperation<EvenementDistance>> {
  return envoyerEvenement({ salon: id, tour, joueur, type, payload, cleClient })
}

export async function lireEvenementsTourRemote(id: string, tour: number): Promise<ResultatOperation<EvenementDistance[]>> {
  const sb = operations()
  return sb ? lireEvenementsTour(sb, id, tour) : sansClient<EvenementDistance[]>()
}

export async function lireEntetesEvenementsTourRemote(id: string, tour: number): Promise<ResultatOperation<EnteteEvenement[]>> {
  const sb = operations()
  return sb ? lireEntetesEvenementsTour(sb, id, tour) : sansClient<EnteteEvenement[]>()
}

export async function lireEvenementsPartages(id: string, tour: number): Promise<ResultatOperation<EvenementDistance[]>> {
  const resultat = await lireEvenementsTourRemote(id, tour)
  return resultat.ok ? { ...resultat, valeur: resultat.valeur.filter((e) => e.type !== 'section') } : resultat
}

export async function lireSectionsV2(id: string, tour: number): Promise<ResultatOperation<Record<string, SectionJoueur>>> {
  const resultat = await lireEvenementsTourRemote(id, tour)
  if (!resultat.ok) return resultat
  const sections: Record<string, SectionJoueur> = {}
  for (const e of resultat.valeur) {
    if (e.type === 'section') sections[String(e.joueur)] = e.payload as unknown as SectionJoueur
  }
  return { ok: true, valeur: sections }
}

export async function lireBarriereV2(id: string, tour: number): Promise<ResultatOperation<Set<number>>> {
  const resultat = await lireEvenementsTourRemote(id, tour)
  if (!resultat.ok) return resultat
  return { ok: true, valeur: new Set(resultat.valeur.filter((e) => e.type === 'section').map((e) => e.joueur)) }
}

// ── Résolution serveur : le serveur déduit les sièges de la référence ──
export async function resoudreTourServeur(salon: string, tour: number): Promise<ResultatResolutionServeur> {
  if (!validerSalon(salon) || !Number.isInteger(tour) || tour < 1) {
    return { ok: false, code: 'FORME_INVALIDE', error: 'Salon ou tour de résolution invalide', definitif: true, incertain: false, repliLocalAutorise: false, retryable: false, essais: 0 }
  }
  const creds = supabaseCreds()
  if (!creds) {
    return { ok: false, code: 'REFUS_DEFINITIF', error: 'Supabase non configuré', definitif: true, incertain: false, repliLocalAutorise: false, retryable: false, essais: 0 }
  }
  let corps: string
  try { corps = jsonCanonique({ salon, tour }) } catch (e) {
    return { ok: false, code: 'FORME_INVALIDE', error: `Payload de résolution invalide : ${e instanceof Error ? e.message : String(e)}`, definitif: true, incertain: false, repliLocalAutorise: false, retryable: false, essais: 0 }
  }
  return executerResolutionServeur(async () => fetch(`${creds.url}/functions/v1/resoudre-tour`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${creds.key}`, apikey: creds.key },
    body: corps,
    signal: AbortSignal.timeout(60_000),
  }), tour)
}

// ── Realtime = signal, puis SELECT strict de la référence. Le polling de
// secours ne lit QUE les métadonnées : relire l'état complet toutes les 5 s
// épuiserait le quota egress sur les grosses populations (incident 2026-10-20).
interface ChannelRealtime {
  on(event: string, filtre: unknown, callback: () => void): ChannelRealtime
  subscribe(callback: (statut: string) => void): ChannelRealtime
}
interface ClientRealtimeOperations extends ClientOperations {
  channel(nom: string): ChannelRealtime
  removeChannel(channel: ChannelRealtime): unknown
}

export function subscribeRemote(
  id: string,
  onChange: (reference: ReferenceDistante) => void,
  onError: (message: string) => void,
): () => void {
  const sb = operations() as ClientRealtimeOperations | null
  if (!sb) {
    onError('Supabase non configuré : abonnement realtime impossible')
    return () => {}
  }
  let actif = true
  let sequence = 0
  let dernierStamp = ''
  let derniereEmpreinte = ''
  let derniereVersion = ''

  const rafraichir = async (complet: boolean) => {
    const ticket = ++sequence
    try {
      if (!complet) {
        const version = await lireVersionReference(sb, id)
        if (!actif || ticket !== sequence) return
        if (!version.ok) { onError(version.erreur); return }
        if (empreinteVersionReference(version.valeur) === derniereVersion) return
      }
      // Signal realtime, version détectée ou lecture initiale : seulement dans
      // ces cas on paie le SELECT de l'état complet, toujours validé strictement.
      const resultat = await lireReference(sb, id)
      if (!actif || ticket !== sequence) return
      if (!resultat.ok) { onError(resultat.erreur); return }
      const reference = resultat.valeur
      // Ne mémoriser la version qu'après une lecture complète réussie : sinon
      // un échec de lecture ferait sauter ce changement au tick suivant.
      derniereVersion = empreinteVersionReference(reference)
      if (reference.updatedAt === dernierStamp && reference.empreinteState === derniereEmpreinte) return
      dernierStamp = reference.updatedAt
      derniereEmpreinte = reference.empreinteState
      onChange(reference)
    } catch (e) {
      if (actif && ticket === sequence) onError(`Lecture realtime/polling impossible : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const channel = sb.channel(`parties:${id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: TABLE_PARTIES, filter: `id=eq.${id}` }, () => {
      void rafraichir(true)
    })
    .subscribe((statut: string) => {
      if (actif && (statut === 'CHANNEL_ERROR' || statut === 'TIMED_OUT')) {
        onError(`Realtime ${statut} ; le polling léger reste actif`)
      }
    })

  // La garde SQL impose state.turn = tour_publie à toute publication : la
  // version légère détecte donc un nouveau tour même si updated_at collisionne.
  // Le signal realtime reste un chemin complet indépendant pour les métadonnées.
  void rafraichir(true)
  const poll = setInterval(() => { void rafraichir(false) }, 5000)

  return () => {
    actif = false
    sequence++
    clearInterval(poll)
    void sb.removeChannel(channel)
  }
}

// Constante réexportée pour les liens de configuration et les tests.
export { CONFIG_MONDIALE_ID }
