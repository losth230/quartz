import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  analyserBarriereServeur, coherenceTourServeur, jsonValide,
  sectionServeurValide, validerConfigServeur, validerReferenceServeur,
} from '../../supabase/functions/resoudre-tour/validation'

const SALON = 'salon-test'
function reference(players = [1, 2]) {
  const state: Record<string, unknown> = {
    turn: 1, players: players.map((n) => ({ n })),
    population: Object.fromEntries(players.map((n) => [n, []])),
    log: [], history: [], routesCommerce: [], citesLibres: [],
  }
  return {
    id: SALON, tour_publie: 0, updated_at: '2026-12-27T00:00:00Z', updated_by: 'test', state,
  }
}
function section(joueur: number, tour = 1) {
  return { player: { n: joueur, nom: `J${joueur}` }, population: [], routes: [], citesLibres: [], log: [], tour }
}
interface EvenementEdgeTest {
  [cle: string]: unknown
  id: number
  salon: string
  tour: number
  joueur: number
  type: string
  payload: Record<string, unknown>
  cle_client: string
}
function evenement(id: number, joueur: number, patch: Record<string, unknown> = {}): EvenementEdgeTest {
  return {
    id, salon: SALON, tour: 1, joueur, type: 'section', payload: section(joueur),
    cle_client: `section:1:${joueur}:${SALON}`, ...patch,
  } as EvenementEdgeTest
}

test('validation Edge : JSON strict refuse undefined, non fini, cycles et Date', () => {
  assert.equal(jsonValide({ a: [1, true, null, 'x'] }), true)
  assert.equal(jsonValide({ a: undefined }), false)
  assert.equal(jsonValide({ a: Number.NaN }), false)
  assert.equal(jsonValide({ a: Number.POSITIVE_INFINITY }), false)
  assert.equal(jsonValide(new Date()), false)
  const cycle: Record<string, unknown> = {}; cycle.self = cycle
  assert.equal(jsonValide(cycle), false)
  const creux = new Array(1)
  assert.equal(jsonValide(creux), false)
})

test('validation Edge : cohérence des tours sans coercion de nombres texte', () => {
  assert.equal(coherenceTourServeur(1, 0), null)
  assert.equal(coherenceTourServeur(2, 2), null)
  assert.match(coherenceTourServeur('2', 0) ?? '', /entier/)
  assert.match(coherenceTourServeur(2, 0) ?? '', /égaler/)
  assert.match(coherenceTourServeur(1, 1) ?? '', /initial/)
})

test('validation Edge : les sièges attendus sont déduits de la référence, y compris non contigus', () => {
  const r = validerReferenceServeur(reference([2, 5, 8]), SALON)
  assert.equal(r.ok, true)
  if (r.ok) assert.deepEqual(r.valeur.attendus, [2, 5, 8])
  const duplique = reference([1, 1])
  assert.equal(validerReferenceServeur(duplique, SALON).ok, false)
  const autreSalon = validerReferenceServeur(reference(), 'autre')
  assert.equal(autreSalon.ok, false)
})

test('validation Edge : population absente ou malformée pour un siège refusée', () => {
  for (const population of [{}, { 1: null, 2: [] }, { 1: [], 2: {} }]) {
    const ligne = reference()
    ligne.state.population = population
    const r = validerReferenceServeur(ligne, SALON)
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.erreur, /population\[/)
  }
})

test('validation Edge : métadonnées de référence obligatoires', () => {
  for (const patch of [{ updated_at: null }, { updated_at: '' }, { updated_by: null }, { updated_by: '  ' }]) {
    const r = validerReferenceServeur({ ...reference(), ...patch }, SALON)
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.erreur, /updated_at\/updated_by/)
  }
})

test('validation Edge : configuration absente ou malformée visible', () => {
  const absente = validerConfigServeur(null)
  assert.equal(absente.ok, false)
  if (!absente.ok) assert.match(absente.erreur, /CONFIG_ABSENTE/)
  assert.equal(validerConfigServeur({ id: '__config__', state: {} }).ok, false)
  const valide = validerConfigServeur({ id: '__config__', state: { config: { params: { adultAge: 18 } } } })
  assert.equal(valide.ok, true)
})

test('validation Edge : section complète, bon tour et player.n = cp_events.joueur', () => {
  assert.equal(sectionServeurValide(section(2), 1, 2), true)
  assert.equal(sectionServeurValide(section(1), 1, 2), false)
  assert.equal(sectionServeurValide(section(1, 2), 1, 1), false)
  const incomplet = section(1) as Record<string, unknown>
  delete incomplet.log
  assert.equal(sectionServeurValide(incomplet, 1, 1), false)
  const texte = section(1) as Record<string, unknown>
  texte.tour = '1'
  assert.equal(sectionServeurValide(texte, 1, 1), false)
})

test('validation Edge : barrière incomplet, étranger, doublons et mauvais tour refusés', () => {
  const incomplet = analyserBarriereServeur([evenement(1, 1)], SALON, 1, [1, 2])
  assert.equal(incomplet.ok, true)
  if (incomplet.ok) assert.deepEqual(incomplet.valeur.manquants, [2])

  assert.equal(analyserBarriereServeur(null, SALON, 1, [1, 2]).ok, false)
  assert.equal(analyserBarriereServeur([evenement(1, 3)], SALON, 1, [1, 2]).ok, false)
  assert.equal(analyserBarriereServeur([evenement(1, 1), evenement(2, 1, { cle_client: 'autre' })], SALON, 1, [1, 2]).ok, false)
  assert.equal(analyserBarriereServeur([evenement(1, 1), evenement(2, 2, { cle_client: 'meme' }), evenement(3, 1, { cle_client: 'meme' })], SALON, 1, [1, 2]).ok, false)
  assert.equal(analyserBarriereServeur([evenement(1, 1, { tour: 2 })], SALON, 1, [1, 2]).ok, false)
})

test('validation Edge : événements partages valides triés et sièges du payload contrôlés', () => {
  const transfert = evenement(3, 1, {
    type: 'transfert_ville', cle_client: 'transfert-1',
    payload: { ville: 'Capitale', src: 1, dst: 2, villeObj: { nom: 'Capitale' }, deplaces: [] },
  })
  const r = analyserBarriereServeur([transfert, evenement(2, 2), evenement(1, 1)], SALON, 1, [1, 2])
  assert.equal(r.ok, true)
  if (r.ok) {
    assert.deepEqual(r.valeur.manquants, [])
    assert.deepEqual(r.valeur.evenements.map((e) => e.id), [1, 2, 3])
    assert.equal(r.valeur.partages.length, 1)
  }
  const étranger = analyserBarriereServeur([{ ...transfert, payload: { ...transfert.payload, dst: 99 } }], SALON, 1, [1, 2])
  assert.equal(étranger.ok, false)
  const inconnu = analyserBarriereServeur([evenement(1, 1, { type: 'forcer_absents', payload: {} })], SALON, 1, [1, 2])
  assert.equal(inconnu.ok, false)

  const legacy = analyserBarriereServeur([evenement(4, 1, {
    type: 'transfert_ville', cle_client: 'legacy-transfert',
    payload: { ville: 'Capitale', src: 1, dst: 2 },
  })], SALON, 1, [1, 2])
  assert.equal(legacy.ok, true, 'un ancien transfert reste lisible pour produire une erreur de rejeu explicite')
  const donEtranger = analyserBarriereServeur([evenement(5, 1, {
    type: 'transfert_pop', cle_client: 'don-etranger',
    payload: {
      personnage: { id: 'p1' },
      src: { kind: 'joueur', n: 1 }, dst: { kind: 'joueur', n: 99 },
    },
  })], SALON, 1, [1, 2])
  assert.equal(donEtranger.ok, false)
})
