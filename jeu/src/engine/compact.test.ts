import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, defaultSetups } from './setup'
import { elargirEtat } from './compact'
import { fusionnerSections } from './fusion'
import type { GameState } from './types'

function partie(): GameState { return createGame(defaultSetups().slice(0, 2), 42, 'local') }

test('compact : champs absents reconstruits, champ présent malformé refusé', () => {
  const s = partie()
  const c = s.population[1]?.[0]
  assert.ok(c)
  const brut = c as unknown as Record<string, unknown>
  delete brut.traits
  delete brut.metier
  elargirEtat(s)
  assert.deepEqual(c.traits, ['', '', ''])
  assert.equal(c.metier, null)
  c.traits = 'invalide' as never
  assert.throws(() => elargirEtat(s), /traits/)
})

test('compact : population null n’est pas transformée en dictionnaire vide', () => {
  const s = partie() as unknown as Record<string, unknown>
  s.population = null
  assert.throws(() => elargirEtat(s as unknown as GameState))
})

test('fusion : schema=4 avec log absent est normalisé AVANT la fusion', () => {
  const s = partie()
  s.schema = 4
  delete (s as unknown as Record<string, unknown>).log
  const out = fusionnerSections(s, {})
  assert.deepEqual(out.log, [])
})

test('fusion : schema=4 avec log présent mais malformé est refusé, pas converti en []', () => {
  const s = partie()
  s.schema = 4
  ;(s as unknown as Record<string, unknown>).log = { invalide: true }
  assert.throws(() => fusionnerSections(s, {}), /log.*tableau/)
})
