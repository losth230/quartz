import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, defaultSetups } from '../engine/setup'
import { cloneDefaultConfig, type GameConfig } from '../config/defaultConfig'
import type { GameState, Player } from '../engine/types'
import type { EvenementDistance, ReferenceDistante } from '../supabase/operations'
import {
  analyserBarriere, construireBrouillonResolution, ErreurResolution,
  preparerEtatAvecConfig, verifierContinuiteReference,
} from './resolutionLocale'

const SALON = 'salon-test'
function partie(): GameState {
  return createGame(defaultSetups().slice(0, 2), 42, 'supabase', cloneDefaultConfig())
}
function reference(state = partie()): ReferenceDistante {
  return { id: SALON, state, tourPublie: state.turn === 1 ? 0 : state.turn, updatedAt: '', updatedBy: '', empreinteState: '' }
}
function section(state: GameState, joueur: number, tour = state.turn) {
  const player = state.players.find((p) => p.n === joueur) as Player
  return {
    player: structuredClone(player),
    population: structuredClone(state.population[joueur] ?? []),
    routes: structuredClone((state.routesCommerce ?? []).filter((r) => r.joueur === joueur)),
    citesLibres: structuredClone(state.citesLibres ?? []),
    log: [],
    tour,
  }
}
function evenement(state: GameState, joueur: number, id = joueur, tour = state.turn): EvenementDistance {
  return {
    id, salon: SALON, tour, joueur, type: 'section',
    payload: section(state, joueur, tour) as Record<string, unknown>,
    cleClient: `section:${tour}:${joueur}:${SALON}`,
  }
}
function codeErreur(action: () => unknown): string {
  try { action() } catch (e) {
    assert.ok(e instanceof ErreurResolution)
    return e.code
  }
  assert.fail('une ErreurResolution était attendue')
}

test('résolution locale : la barrière déduit tous les sièges de la référence', () => {
  const state = partie()
  const r = reference(state)
  const analyse = analyserBarriere(r, [evenement(state, 1)], 1)
  assert.deepEqual(analyse.attendus, [1, 2])
  assert.deepEqual(analyse.manquants, [2])
  assert.throws(() => construireBrouillonResolution({ reference: r, config: cloneDefaultConfig(), evenements: [evenement(state, 1)], tourAttendu: 1 }), (e: unknown) => {
    return e instanceof ErreurResolution && e.code === 'BARRIERE_INCOMPLETE'
  })
})

test('résolution locale : section étrangère, dupliquée ou mauvais tour refusée', () => {
  const state = partie()
  const r = reference(state)
  const etrangere = evenement(state, 2, 3)
  etrangere.joueur = 3
  etrangere.payload = section(state, 2) as Record<string, unknown>
  etrangere.payload.player = { ...(etrangere.payload.player as Record<string, unknown>), n: 3 }
  assert.equal(codeErreur(() => analyserBarriere(r, [etrangere], 1)), 'FORME_INVALIDE')

  const doublon = evenement(state, 1, 3)
  doublon.cleClient = 'autre-cle'
  assert.equal(codeErreur(() => analyserBarriere(r, [evenement(state, 1), doublon], 1)), 'FORME_INVALIDE')

  const autreTour = evenement(state, 1, 1, 2)
  assert.equal(codeErreur(() => analyserBarriere(r, [autreTour], 1)), 'FORME_INVALIDE')
})

test('résolution locale : référence ou événement malformé ne devient jamais une barrière vide', () => {
  const state = partie()
  const r = reference(state)
  const incoherente = { ...r, tourPublie: 1 }
  assert.equal(codeErreur(() => analyserBarriere(incoherente, [], 1)), 'FORME_INVALIDE')
  const mauvaisSalon = { ...evenement(state, 1), salon: 'autre-salon' }
  assert.equal(codeErreur(() => analyserBarriere(r, [mauvaisSalon], 1)), 'FORME_INVALIDE')
  const payloadInvalide = { ...evenement(state, 1), payload: { player: { n: 1 }, tour: 1 } }
  assert.equal(codeErreur(() => analyserBarriere(r, [payloadInvalide], 1)), 'FORME_INVALIDE')
})

test('résolution locale : configuration mondiale absente refusée explicitement', () => {
  const state = partie()
  assert.equal(codeErreur(() => preparerEtatAvecConfig(state, null as unknown as GameConfig)), 'CONFIG_ABSENTE')
  assert.throws(() => construireBrouillonResolution({
    reference: reference(state), config: null as unknown as GameConfig,
    evenements: [evenement(state, 1), evenement(state, 2)], tourAttendu: 1,
  }), (e: unknown) => e instanceof ErreurResolution && e.code === 'CONFIG_ABSENTE')
})

test('résolution locale : normalisation stricte sans ajouter les champs optionnels absents', () => {
  const config = cloneDefaultConfig()
  const malforme = structuredClone(partie())
  ;(malforme as unknown as Record<string, unknown>).log = {}
  assert.throws(() => preparerEtatAvecConfig(malforme, config), /log.*tableau/)

  const populationAbsente = structuredClone(partie())
  delete populationAbsente.population[1]
  assert.throws(() => preparerEtatAvecConfig(populationAbsente, config), /population\[1\].*tableau/)

  const ancien = structuredClone(partie()) as unknown as Record<string, unknown>
  delete ancien.routesCommerce
  delete ancien.dogmesBonus
  const prepare = preparerEtatAvecConfig(ancien as unknown as GameState, config)
  assert.deepEqual(prepare.routesCommerce, [])
  assert.equal(prepare.dogmesBonus, undefined, 'ce champ optionnel reste absent s’il l’était')
})

test('résolution locale : succès avec runTurn injecté, config réattachée et tour + 1 exact', () => {
  const state = partie()
  const config = cloneDefaultConfig()
  const sections = [evenement(state, 1), evenement(state, 2)]
  ;(sections[0]?.payload.player as { nom: string }).nom = 'Nom fusionné'
  const { draft, barriere } = construireBrouillonResolution(
    { reference: reference(state), config, evenements: sections, tourAttendu: 1 },
    (brouillon) => { brouillon.turn += 1 },
  )
  assert.equal(draft.turn, 2)
  assert.equal(draft.players.find((p) => p.n === 1)?.nom, 'Nom fusionné')
  assert.deepEqual(draft.config, config)
  assert.deepEqual(barriere.manquants, [])
  assert.equal(state.turn, 1, 'la référence ne doit pas être mutée')
})

test('résolution locale : runTurn qui ne produit pas tour + 1 est refusé', () => {
  const state = partie()
  assert.throws(() => construireBrouillonResolution({
    reference: reference(state), config: cloneDefaultConfig(),
    evenements: [evenement(state, 1), evenement(state, 2)], tourAttendu: 1,
  }, () => {}), (e: unknown) => e instanceof ErreurResolution && e.code === 'TOUR_INCOHERENT')
})

test('résolution locale : siège source ou destination étranger refusé avant rejeu', () => {
  const state = partie()
  const transfert: EvenementDistance = {
    id: 3, salon: SALON, tour: 1, joueur: 1, type: 'transfert_ville',
    payload: { ville: 'Capitale', src: 1, dst: 99, villeObj: { nom: 'Capitale' }, deplaces: [] },
    cleClient: 'transfert-etranger',
  }
  assert.equal(codeErreur(() => analyserBarriere(reference(state), [transfert], 1)), 'FORME_INVALIDE')
})

test('résolution locale : rejeu partagé legacy impossible bloque avant runTurn', () => {
  const state = partie()
  const sections = [evenement(state, 1), evenement(state, 2)]
  const transfert: EvenementDistance = {
    id: 3, salon: SALON, tour: 1, joueur: 1, type: 'transfert_ville',
    payload: { ville: 'Ville absente', src: 1, dst: 2 },
    cleClient: 'transfert-impossible',
  }
  let appele = false
  assert.throws(() => construireBrouillonResolution({
    reference: reference(state), config: cloneDefaultConfig(),
    evenements: [...sections, transfert], tourAttendu: 1,
  }, () => { appele = true }), (e: unknown) => e instanceof ErreurResolution && e.code === 'REJEU_IMPOSSIBLE')
  assert.equal(appele, false)
})

test('résolution locale : une référence réécrite pendant le repli bloque la continuité', () => {
  const initial = reference()
  assert.equal(verifierContinuiteReference(initial, structuredClone(initial), 1), null)

  const etatChange = { ...initial, empreinteState: 'autre-empreinte' }
  assert.match(verifierContinuiteReference(initial, etatChange, 1) ?? '', /sans changer de tour/)

  const versionChangee = { ...initial, tourPublie: 1 }
  assert.match(verifierContinuiteReference(initial, versionChangee, 1) ?? '', /sans changer de tour/)

  // Les métadonnées sont aussi un signal d'écriture concurrente : le repli
  // conservateur exige une nouvelle tentative plutôt que de les ignorer.
  const metadonneesChangees = { ...initial, updatedAt: '2026-12-27T00:00:00Z' }
  assert.match(verifierContinuiteReference(initial, metadonneesChangees, 1) ?? '', /sans changer de tour/)

  const autreSalon = { ...initial, id: 'autre-salon' }
  assert.match(verifierContinuiteReference(initial, autreSalon, 1) ?? '', /salon de référence changé/)

  const plusRecent = {
    ...initial,
    state: { ...initial.state, turn: 2 },
    tourPublie: 2,
  }
  assert.equal(verifierContinuiteReference(initial, plusRecent, 1), null, 'le store adopte ce tour plus récent')

  const initialTour2 = {
    ...initial,
    state: { ...initial.state, turn: 2 },
    tourPublie: 2,
  }
  assert.match(verifierContinuiteReference(initialTour2, initial, 2) ?? '', /antérieure/)
})
