import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadLocal } from './storage'

const CLE_SAUVE = 'chasse-et-peche:save'

function avecStockage(
  brut: string | null,
  action: () => void,
  erreurLecture = false,
): void {
  const precedent = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (cle: string) => {
        if (erreurLecture) throw new Error('stockage indisponible')
        return cle === CLE_SAUVE ? brut : null
      },
      setItem: () => {},
      removeItem: () => {},
    },
  })
  try { action() } finally {
    if (precedent) Object.defineProperty(globalThis, 'localStorage', precedent)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
}

test('stockage local : absence réelle distincte d’une sauvegarde corrompue', () => {
  avecStockage(null, () => assert.equal(loadLocal(), null))
  avecStockage('{JSON cassé', () => assert.throws(() => loadLocal(), /Sauvegarde locale invalide/))
  avecStockage(JSON.stringify({ players: [] }), () => assert.throws(() => loadLocal(), /players non vide/))
})

test('stockage local : erreur de lecture et format compact malformé visibles', () => {
  avecStockage(null, () => assert.throws(() => loadLocal(), /Sauvegarde locale illisible/), true)
  const etat = { turn: 1, players: [{ n: 1 }], population: { 1: [{ id: 'p1', traits: 'invalide' }] } }
  avecStockage(JSON.stringify(etat), () => assert.throws(() => loadLocal(), /traits/))
})

test('stockage local : sauvegarde valide relue avec sa configuration par défaut', () => {
  const etat = { turn: 1, players: [{ n: 1 }], population: { 1: [] } }
  avecStockage(JSON.stringify(etat), () => {
    const relu = loadLocal()
    assert.equal(relu?.turn, 1)
    assert.ok(relu?.config)
    assert.deepEqual(relu?.population[1], [])
  })
})
