import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, defaultSetups } from '../engine/setup'
import type { GameState } from '../engine/types'
import {
  creerSalon, insererEvenement, lireEvenementsTour, lireEntetesEvenementsTour,
  lireReference, lireVersionReference, chargerConfigRequise, sauverConfigMondiale, publierEtatFusionneCas,
  partitionEvenements, ligneCreationSalon, estRefusDefinitif,
  empreinteVersionReference, empreinteEntetesEvenements,
  type ClientOperations, type NouvelleEvenement,
} from './operations'

interface Contexte { table: string; methode: string; payload?: unknown; selection?: string; maybeSingle: boolean; filtres: Array<[string, unknown]> }
type Reponse = { data?: unknown; error?: unknown }

function fakeSb(handler: (ctx: Contexte) => Reponse | Promise<Reponse>) {
  const requetes: Contexte[] = []
  const sb: ClientOperations = {
    from(table: string) {
      const ctx: Contexte = { table, methode: 'select', maybeSingle: false, filtres: [] }
      const builder: Record<string, unknown> = {}
      const executer = () => {
        requetes.push(ctx)
        return Promise.resolve(handler(ctx))
      }
      for (const methode of ['insert', 'update', 'upsert']) {
        builder[methode] = (payload: unknown) => { ctx.methode = methode; ctx.payload = payload; return builder }
      }
      builder.select = (colonnes?: string) => { ctx.selection = colonnes; return builder }
      builder.eq = (colonne: string, valeur: unknown) => { ctx.filtres.push([colonne, valeur]); return builder }
      builder.maybeSingle = () => { ctx.maybeSingle = true; return executer() }
      builder.then = (ok: (v: Reponse) => unknown, ko?: (e: unknown) => unknown) => executer().then(ok, ko)
      return builder
    },
  }
  return { sb, requetes }
}

function partie(): GameState { return createGame(defaultSetups().slice(0, 2), 42, 'supabase') }
function reponseLigneSalon(state: GameState, tourPublie = state.turn === 1 ? 0 : state.turn) {
  return { id: 'salon-test', state, tour_publie: tourPublie, updated_at: '2026-12-27T00:00:00Z', updated_by: 'test' }
}
function section(tour = 1, joueur = 1) {
  return { player: { n: joueur, nom: 'A' }, population: [], routes: [], citesLibres: [], log: [], tour }
}
function evenement(patch: Partial<NouvelleEvenement> = {}): NouvelleEvenement {
  return { salon: 'salon-test', tour: 1, joueur: 1, type: 'section', payload: section(), cleClient: 'cle-1', ...patch }
}
function ligneEvenement(e: NouvelleEvenement, id = 1) {
  return { id, salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type, payload: e.payload, cle_client: e.cleClient }
}

test('création : INSERT strict, exactement une ligne relue avec le bon id', async () => {
  const s = partie()
  const { sb, requetes } = fakeSb((ctx) => {
    const ligne = ctx.payload as ReturnType<typeof ligneCreationSalon>
    return { data: [{ ...reponseLigneSalon(ligne.state), id: ligne.id }] }
  })
  const r = await creerSalon(sb, 'salon-test', s, 'client', '2026-12-27T00:00:00Z')
  assert.equal(r.ok, true)
  assert.equal(requetes.length, 1)
  assert.equal(requetes[0]?.methode, 'insert')
})

test('création : un code existant 409 est définitif et ne provoque aucune lecture de réconciliation', async () => {
  const { sb, requetes } = fakeSb(() => ({ error: { status: 409, message: 'duplicate' } }))
  const r = await creerSalon(sb, 'salon-test', partie(), 'client', 'maintenant')
  assert.equal(r.ok, false)
  if (!r.ok) { assert.equal(r.code, 'SALON_EXISTANT'); assert.equal(r.definitif, true); assert.equal(r.incertain, false) }
  assert.equal(requetes.length, 1)
})

test('création : 400/401/403 ne devient jamais incertain', async () => {
  for (const status of [400, 401, 403]) {
    const { sb, requetes } = fakeSb(() => ({ error: { status, message: 'refus' } }))
    const r = await creerSalon(sb, 'salon-test', partie(), 'client', 'maintenant')
    assert.equal(r.ok, false)
    if (!r.ok) { assert.equal(r.definitif, true); assert.equal(r.incertain, false) }
    assert.equal(requetes.length, 1)
  }
}
)

test('création : JSON invalide refusé avant toute requête, sans issue incertaine', async () => {
  const s = partie() as unknown as Record<string, unknown>
  s.log = undefined
  const { sb, requetes } = fakeSb(() => ({ data: [] }))
  const r = await creerSalon(sb, 'salon-test', s as unknown as GameState, 'client', 'maintenant')
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.incertain, false)
  assert.equal(requetes.length, 0)
})

test('création : réponse réseau perdue = incertain ; relecture malformée = incertain', async () => {
  const reseau = fakeSb(() => { throw new TypeError('fetch failed') })
  const r1 = await creerSalon(reseau.sb, 'salon-test', partie(), 'client', 'maintenant')
  assert.equal(r1.ok, false)
  if (!r1.ok) { assert.equal(r1.incertain, true); assert.equal(r1.definitif, false) }
  const malforme = fakeSb(() => ({ data: [] }))
  const r2 = await creerSalon(malforme.sb, 'salon-test', partie(), 'client', 'maintenant')
  assert.equal(r2.ok, false)
  if (!r2.ok) assert.equal(r2.incertain, true)
})

test('lecture référence : tour 2 avec tour_publie 0 est refusé', async () => {
  const s = partie(); s.turn = 2
  const { sb } = fakeSb(() => ({ data: reponseLigneSalon(s, 0) }))
  const r = await lireReference(sb, 'salon-test')
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.code, 'FORME_INVALIDE')
})

test('lecture référence : population absente ou malformée pour un siège refusée', async () => {
  for (const population of ['absente', null, {}]) {
    const s = partie() as unknown as Record<string, unknown>
    if (population === 'absente') delete (s.population as Record<string, unknown>)[1]
    else (s.population as Record<string, unknown>)[1] = population
    const { sb } = fakeSb(() => ({ data: reponseLigneSalon(s as unknown as GameState) }))
    const r = await lireReference(sb, 'salon-test')
    assert.equal(r.ok, false)
    if (!r.ok) {
      assert.equal(r.code, 'FORME_INVALIDE')
      assert.match(r.erreur, /population\[1\]/)
    }
  }
})

test('configuration : absence visible et JSON invalide sans requête', async () => {
  const absent = fakeSb(() => ({ data: null }))
  const r1 = await chargerConfigRequise(absent.sb)
  assert.equal(r1.ok, false)
  if (!r1.ok) assert.equal(r1.code, 'CONFIG_ABSENTE')
  const invalide = fakeSb(() => ({ data: [] }))
  const cfg = { params: { x: Number.NaN } } as never
  const r2 = await sauverConfigMondiale(invalide.sb, cfg, 'client', 'maintenant')
  assert.equal(r2.ok, false)
  if (!r2.ok) assert.equal(r2.incertain, false)
  assert.equal(invalide.requetes.length, 0)
})

test('écritures : métadonnées invalides refusées avant toute requête', async () => {
  const draft = partie(); draft.turn = 2
  const operations: Array<() => Promise<unknown>> = []
  for (const [clientId, maintenant] of [['', 'maintenant'], ['client', ''], ['client', undefined]]) {
    const creation = fakeSb(() => ({ data: [] }))
    operations.push(async () => {
      const r = await creerSalon(creation.sb, 'salon-test', partie(), clientId as string, maintenant as string)
      assert.equal(r.ok, false)
      if (!r.ok) assert.equal(r.incertain, false)
      assert.equal(creation.requetes.length, 0)
    })
    const config = fakeSb(() => ({ data: [] }))
    operations.push(async () => {
      const r = await sauverConfigMondiale(config.sb, { params: {} } as never, clientId as string, maintenant as string)
      assert.equal(r.ok, false)
      if (!r.ok) assert.equal(r.incertain, false)
      assert.equal(config.requetes.length, 0)
    })
    const cas = fakeSb(() => ({ data: [] }))
    operations.push(async () => {
      const r = await publierEtatFusionneCas(cas.sb, {
        salon: 'salon-test', tourReference: 1, tourPublieLu: 0, draft,
        clientId: clientId as string, maintenant: maintenant as string,
      })
      assert.equal(r.ok, false)
      if (!r.ok) assert.equal(r.incertain, false)
      assert.equal(cas.requetes.length, 0)
    })
  }
  for (const operation of operations) await operation()
})

test('configuration : UPSERT canonique puis relecture indépendante comparative', async () => {
  const config = { params: { adultAge: 18 }, metiers: [] } as never
  const { sb, requetes } = fakeSb((ctx) => ctx.methode === 'upsert'
    ? { data: [{ id: '__config__' }] }
    : { data: { id: '__config__', state: { config } } })
  const r = await sauverConfigMondiale(sb, config, 'client', '2026-12-27T00:00:00Z')
  assert.equal(r.ok, true)
  assert.equal(requetes.length, 2)
  assert.equal(requetes[0]?.methode, 'upsert')
  assert.equal(requetes[1]?.maybeSingle, true)
  assert.equal(requetes[1]?.selection, 'id,state')

  const different = fakeSb((ctx) => ctx.methode === 'upsert'
    ? { data: [{ id: '__config__' }] }
    : { data: { id: '__config__', state: { config: { params: { adultAge: 99 } } } } })
  const refus = await sauverConfigMondiale(different.sb, config, 'client', '2026-12-27T00:00:00Z')
  assert.equal(refus.ok, false)
  if (!refus.ok) assert.equal(refus.incertain, true)
  assert.equal(different.requetes.length, 2)
})

test('événement : section incomplète refusée avant réseau', async () => {
  const e = evenement(); delete (e.payload as Record<string, unknown>).log
  const { sb, requetes } = fakeSb(() => ({ data: [] }))
  const r = await insererEvenement(sb, e)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.incertain, false)
  assert.equal(requetes.length, 0)
})

test('événement : INSERT et relecture canonique réussis', async () => {
  const e = evenement()
  const { sb, requetes } = fakeSb(() => ({ data: [ligneEvenement(e)] }))
  const r = await insererEvenement(sb, e)
  assert.equal(r.ok, true)
  assert.equal(requetes.length, 1)
})

test('événement : 409 avec même clé et même payload est idempotent', async () => {
  const e = evenement()
  const { sb, requetes } = fakeSb((ctx) => ctx.methode === 'insert'
    ? { error: { status: 409, message: 'duplicate' } }
    : { data: [ligneEvenement(e)] })
  const r = await insererEvenement(sb, e)
  assert.equal(r.ok, true)
  assert.equal(requetes.length, 2)
})

test('événement : même clé mais payload différent = conflit sans écrasement', async () => {
  const e = evenement()
  const autre = evenement({ payload: section() }); autre.payload.player = { n: 1, nom: 'B' }
  const { sb } = fakeSb((ctx) => ctx.methode === 'insert'
    ? { error: { status: 409, message: 'duplicate' } }
    : { data: [ligneEvenement(autre)] })
  const r = await insererEvenement(sb, e)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.code, 'CONFLIT_CLE')
})

test('événement : refus 400 reste définitif même si une ligne existe', async () => {
  const e = evenement()
  const { sb, requetes } = fakeSb((ctx) => ctx.methode === 'insert'
    ? { error: { status: 400, message: 'bad request' } }
    : { data: [ligneEvenement(e)] })
  const r = await insererEvenement(sb, e)
  assert.equal(r.ok, false)
  if (!r.ok) { assert.equal(r.definitif, true); assert.equal(r.incertain, false) }
  assert.equal(requetes.length, 1)
})

test('lectures événements : data null et sections dupliquées ne deviennent jamais une liste vide', async () => {
  const nul = fakeSb(() => ({ data: null }))
  const r1 = await lireEvenementsTour(nul.sb, 'salon-test', 1)
  assert.equal(r1.ok, false)
  const e = evenement()
  const dup = fakeSb(() => ({ data: [ligneEvenement(e, 1), ligneEvenement(e, 2)] }))
  const r2 = await lireEvenementsTour(dup.sb, 'salon-test', 1)
  assert.equal(r2.ok, false)
})

test('événement legacy : lecture tolérée, nouvelle écriture complète obligatoire', async () => {
  const legacy = evenement({
    type: 'transfert_ville', cleClient: 'legacy-transfert',
    payload: { ville: 'Capitale', src: 1, dst: 2 },
  })
  const lu = await lireEvenementsTour(fakeSb(() => ({ data: [ligneEvenement(legacy)] })).sb, 'salon-test', 1)
  assert.equal(lu.ok, true)
  const { sb, requetes } = fakeSb(() => ({ data: [] }))
  const ecriture = await insererEvenement(sb, legacy)
  assert.equal(ecriture.ok, false)
  assert.equal(requetes.length, 0, 'le format incomplet est refusé avant tout INSERT')
})

test('barrière : section étrangère refusée et attendus dupliqués refusés', async () => {
  const e = evenement({ joueur: 3, payload: section(1, 3) })
  const lu = await lireEvenementsTour(fakeSb(() => ({ data: [ligneEvenement(e)] })).sb, 'salon-test', 1)
  assert.equal(lu.ok, true)
  if (lu.ok) {
    assert.ok(partitionEvenements(lu.valeur, [1, 2]).erreur)
    assert.ok(partitionEvenements(lu.valeur, [1, 1]).erreur)
  }
})

test('CAS : salon config, mauvaise cohérence et brouillon != tour+1 refusés avant réseau', async () => {
  const draft = partie(); draft.turn = 2
  for (const p of [
    { salon: '__config__', tourReference: 1, tourPublieLu: 0, draft },
    { salon: 'salon-test', tourReference: 2, tourPublieLu: 0, draft },
    { salon: 'salon-test', tourReference: 1, tourPublieLu: 0, draft: partie() },
  ]) {
    const { sb, requetes } = fakeSb(() => ({ data: [] }))
    const r = await publierEtatFusionneCas(sb, { ...p, clientId: 'client', maintenant: 'maintenant' })
    assert.equal(r.ok, false)
    if (!r.ok) assert.equal(r.incertain, false)
    assert.equal(requetes.length, 0)
  }
})

test('CAS : JSON invalide dans le brouillon refusé avant toute requête', async () => {
  const draft = partie(); draft.turn = 2
  ;(draft as unknown as Record<string, unknown>).log = undefined
  const { sb, requetes } = fakeSb(() => ({ data: [] }))
  const r = await publierEtatFusionneCas(sb, {
    salon: 'salon-test', tourReference: 1, tourPublieLu: 0, draft,
    clientId: 'client', maintenant: '2026-12-27T00:00:00Z',
  })
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.incertain, false)
  assert.equal(requetes.length, 0)
})

test('CAS : update conditionné, sans sections:{}, avec relecture exacte', async () => {
  const draft = partie(); draft.turn = 2
  const { sb, requetes } = fakeSb((ctx) => {
    const payload = ctx.payload as Record<string, unknown>
    return { data: [{ ...reponseLigneSalon(payload.state as GameState, 2), id: 'salon-test' }] }
  })
  const r = await publierEtatFusionneCas(sb, { salon: 'salon-test', tourReference: 1, tourPublieLu: 0, draft, clientId: 'client', maintenant: 'maintenant' })
  assert.equal(r.ok, true)
  assert.equal(requetes.length, 1)
  assert.equal('sections' in (requetes[0]?.payload as Record<string, unknown>), false)
})

test('CAS : zéro ligne puis référence identique = dejaPublie ; référence différente = conflit', async () => {
  const draft = partie(); draft.turn = 2
  for (const identique of [true, false]) {
    const courant = structuredClone(draft)
    if (!identique) courant.seed = 999
    const { sb } = fakeSb((ctx) => ctx.maybeSingle
      ? { data: reponseLigneSalon(courant, 2) }
      : { data: [] })
    const r = await publierEtatFusionneCas(sb, { salon: 'salon-test', tourReference: 1, tourPublieLu: 0, draft, clientId: 'client', maintenant: 'maintenant' })
    if (identique) { assert.equal(r.ok, true); if (r.ok) assert.equal(r.dejaPublie, true) }
    else { assert.equal(r.ok, false); if (!r.ok) assert.equal(r.code, 'CONFLIT_CAS') }
  }
})

test('classification HTTP : tout 4xx sauf 404 est définitif', () => {
  for (const status of [400, 401, 403, 408, 409, 418, 429, 451, 499]) {
    assert.equal(estRefusDefinitif({ status }), true, `HTTP ${status}`)
  }
  assert.equal(estRefusDefinitif({ status: 404 }), false)
  assert.equal(estRefusDefinitif({ status: 500 }), false)
})

test('lecture référence : métadonnées updated_at/updated_by obligatoires', async () => {
  for (const patch of [{ updated_by: null }, { updated_by: '  ' }, { updated_at: null }]) {
    const ligne = { ...reponseLigneSalon(partie()), ...patch }
    const { sb, requetes } = fakeSb(() => ({ data: ligne }))
    const r = await lireReference(sb, 'salon-test')
    assert.equal(r.ok, false)
    if (!r.ok) {
      assert.equal(r.code, 'FORME_INVALIDE')
      assert.match(r.erreur, /updated_at\/updated_by/)
    }
    assert.equal(requetes.length, 1)
  }
})

test('barrière : un événement partagé étranger ou de type inconnu est refusé', async () => {
  const transfert = evenement({
    joueur: 3,
    type: 'transfert_ville',
    payload: { ville: 'A', src: 1, dst: 2, villeObj: { nom: 'A' }, deplaces: [] },
  })
  const lu = await lireEvenementsTour(fakeSb(() => ({ data: [ligneEvenement(transfert)] })).sb, 'salon-test', 1)
  assert.equal(lu.ok, true)
  if (lu.ok) assert.match(partitionEvenements(lu.valeur, [1, 2]).erreur ?? '', /étranger/)
  const inconnu = evenement({ type: 'forcer_absents', payload: {} })
  const luInconnu = await lireEvenementsTour(fakeSb(() => ({ data: [ligneEvenement(inconnu)] })).sb, 'salon-test', 1)
  assert.equal(luInconnu.ok, false, 'la lecture stricte refuse déjà les types inconnus')
})

test('polling référence : métadonnées légères strictes et version sensible au tour publié', async () => {
  const ligne = reponseLigneSalon(partie())
  const { sb, requetes } = fakeSb(() => ({ data: ligne }))
  const lu = await lireVersionReference(sb, 'salon-test')
  assert.equal(lu.ok, true)
  assert.equal(requetes[0]?.selection, 'id,tour_publie,updated_at,updated_by')
  assert.equal(requetes[0]?.selection?.includes('state'), false)
  if (lu.ok) {
    assert.equal(empreinteVersionReference(lu.valeur), empreinteVersionReference({ ...lu.valeur }))
    assert.notEqual(
      empreinteVersionReference(lu.valeur),
      empreinteVersionReference({ ...lu.valeur, tourPublie: lu.valeur.tourPublie + 1 }),
      'un nouveau tour est détecté même avec le même updated_at',
    )
  }
  const absent = await lireVersionReference(fakeSb(() => ({ data: null })).sb, 'salon-test')
  assert.equal(absent.ok, false)
  const malforme = await lireVersionReference(fakeSb(() => ({ data: { ...ligne, tour_publie: null } })).sb, 'salon-test')
  assert.equal(malforme.ok, false)
})

test('polling événements : en-têtes sans payload, null et doublons refusés', async () => {
  const e = evenement()
  const entete = { id: 1, salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type, cle_client: e.cleClient }
  const { sb, requetes } = fakeSb(() => ({ data: [entete] }))
  const lu = await lireEntetesEvenementsTour(sb, 'salon-test', 1)
  assert.equal(lu.ok, true)
  assert.equal(requetes[0]?.selection, 'id,salon,tour,joueur,type,cle_client')
  assert.equal(requetes[0]?.selection?.includes('payload'), false)
  if (lu.ok) {
    assert.notEqual(
      empreinteEntetesEvenements(lu.valeur),
      empreinteEntetesEvenements([{ ...lu.valeur[0]!, id: 2 }]),
    )
  }
  const absent = await lireEntetesEvenementsTour(fakeSb(() => ({ data: null })).sb, 'salon-test', 1)
  assert.equal(absent.ok, false)
  const duplique = await lireEntetesEvenementsTour(fakeSb(() => ({ data: [entete, { ...entete, id: 2 }] })).sb, 'salon-test', 1)
  assert.equal(duplique.ok, false)
})
