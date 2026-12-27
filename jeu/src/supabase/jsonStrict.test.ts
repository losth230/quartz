import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonicaliserJson, jsonCanonique, memeJsonCanonique } from './jsonStrict'

test('JSON canonique : clés triées et comparaison indépendante de l’ordre', () => {
  assert.equal(jsonCanonique({ z: 1, a: { d: 2, b: 3 } }), '{"a":{"b":3,"d":2},"z":1}')
  assert.equal(memeJsonCanonique({ a: 1, b: 2 }, { b: 2, a: 1 }), true)
})

test('JSON strict : undefined, NaN, Infinity, cycles et tableaux creux refusés', () => {
  for (const valeur of [undefined, Number.NaN, Number.POSITIVE_INFINITY, 1n, () => 1]) {
    assert.throws(() => canonicaliserJson(valeur))
  }
  const cycle: Record<string, unknown> = {}; cycle.moi = cycle
  assert.throws(() => canonicaliserJson(cycle))
  assert.throws(() => canonicaliserJson(new Array(1)))
  assert.throws(() => canonicaliserJson({ a: [undefined] }))
})

test('JSON strict : toJSON et Date ne sont jamais invoqués ou acceptés', () => {
  let appele = false
  const objet = { toJSON() { appele = true; return { faux: true } } }
  assert.throws(() => canonicaliserJson(objet))
  assert.equal(appele, false)
  assert.throws(() => canonicaliserJson(new Date(0)))
})

test('JSON strict : une clé __proto__ est copiée comme donnée, sans pollution', () => {
  const entree = JSON.parse('{"__proto__":{"pollue":true},"a":1}') as unknown
  const sortie = canonicaliserJson(entree) as Record<string, unknown>
  assert.equal(jsonCanonique(sortie), '{"__proto__":{"pollue":true},"a":1}')
  assert.equal(({} as Record<string, unknown>).pollue, undefined)
})
