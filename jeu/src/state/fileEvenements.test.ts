import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FileEvenements, cleClientSection, type StockageOutbox } from './fileEvenements'
import { empreinteEvenement, echecOperation, succesOperation, type EvenementDistance, type NouvelleEvenement, type ResultatOperation } from '../supabase/operations'
import { jsonCanonique } from '../supabase/jsonStrict'

class Memoire implements StockageOutbox {
  readonly data = new Map<string, string>()
  panneEcriture = false
  getItem(cle: string) { return this.data.get(cle) ?? null }
  setItem(cle: string, valeur: string) {
    if (this.panneEcriture) throw new Error('quota')
    this.data.set(cle, valeur)
  }
  removeItem(cle: string) { this.data.delete(cle) }
  keys() { return [...this.data.keys()] }
}

const SALON = 'salon-test'
const cle = `cpe.outbox.v1.${encodeURIComponent(SALON)}`
function section(tour = 1, nom = 'A', joueur = 1) {
  return { player: { n: joueur, nom }, population: [], routes: [], citesLibres: [], log: [], tour }
}
function entree(n = 1, nom = 'A'): NouvelleEvenement {
  return { salon: SALON, tour: 1, joueur: n, type: 'section', payload: section(1, nom, n), cleClient: cleClientSection(SALON, 1, n) }
}
function confirmation(e: NouvelleEvenement): ResultatOperation<EvenementDistance> {
  return succesOperation({ id: 1, salon: e.salon, tour: e.tour, joueur: e.joueur, type: e.type, payload: e.payload, cleClient: e.cleClient })
}

test('outbox : persistance puis doublon idempotent ; même clé/payload différent refusé', () => {
  const stockage = new Memoire()
  const file = new FileEvenements(stockage, async (e) => confirmation(e))
  const e = entree()
  const a = file.enfiler(e)
  const b = file.enfiler(structuredClone(e))
  assert.equal(a.empreinte, b.empreinte)
  assert.equal(file.lister(SALON).length, 1)
  assert.throws(() => file.enfiler({ ...e, payload: section(1, 'B') }), /payload différent/)
  assert.equal(file.lister(SALON)[0]?.payload.player && (file.lister(SALON)[0]?.payload.player as { nom: string }).nom, 'A')
})

test('outbox : deux clés ne peuvent pas réserver le même siège de section', () => {
  const file = new FileEvenements(new Memoire(), async (e) => confirmation(e))
  const e = entree()
  file.enfiler(e)
  assert.throws(() => file.enfiler({ ...e, cleClient: 'autre-cle' }), /même siège|déjà réservé/)
})

test('outbox : persistance impossible bloque avant tout envoi', async () => {
  const stockage = new Memoire(); stockage.panneEcriture = true
  let envois = 0
  const file = new FileEvenements(stockage, async (e) => { envois++; return confirmation(e) })
  assert.throws(() => file.enfiler(entree()), /non persistante/)
  const r = await file.pousser(SALON)
  assert.equal(r.ok, true)
  assert.equal(envois, 0)
})

test('outbox : stockage corrompu visible, jamais interprété comme file vide', async () => {
  const stockage = new Memoire(); stockage.data.set(cle, '{json faux')
  const file = new FileEvenements(stockage, async (e) => confirmation(e))
  assert.throws(() => file.lister(SALON), /corrompue/)
  const r = await file.pousser(SALON)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.code, 'PERSISTANCE')
})

test('outbox : succès confirmé retire seulement l’événement acquitté', async () => {
  const stockage = new Memoire()
  const file = new FileEvenements(stockage, async (e) => confirmation(e))
  file.enfiler(entree(1)); file.enfiler(entree(2))
  const r = await file.pousser(SALON)
  assert.equal(r.ok, true)
  if (r.ok) { assert.equal(r.valeur.confirmes, 2); assert.equal(r.valeur.restantes, 0) }
  assert.equal(file.lister(SALON).length, 0)
})

test('outbox : échec temporaire conserve la file et permet un nouvel essai', async () => {
  const stockage = new Memoire()
  let echec = true
  const file = new FileEvenements(stockage, async (e) => echec
    ? echecOperation('RESEAU', 'panne', false, true)
    : confirmation(e))
  file.enfiler(entree())
  const r1 = await file.pousser(SALON)
  assert.equal(r1.ok, false)
  assert.equal(file.lister(SALON).length, 1)
  echec = false
  const r2 = await file.pousser(SALON)
  assert.equal(r2.ok, true)
  assert.equal(file.lister(SALON).length, 0)
})

test('outbox : exception de l’envoyeur = issue incertaine et conservation', async () => {
  const file = new FileEvenements(new Memoire(), async () => { throw new TypeError('fetch failed') })
  file.enfiler(entree())
  const r = await file.pousser(SALON)
  assert.equal(r.ok, false)
  if (!r.ok) { assert.equal(r.incertain, true); assert.equal(r.definitif, false) }
  assert.equal(file.lister(SALON).length, 1)
})

test('outbox : action ajoutée pendant le await est préservée', async () => {
  const stockage = new Memoire()
  let file: FileEvenements
  let premiere = true
  file = new FileEvenements(stockage, async (e) => {
    if (premiere) { premiere = false; file.enfiler(entree(2)) }
    return confirmation(e)
  })
  file.enfiler(entree(1))
  const r = await file.pousser(SALON)
  assert.equal(r.ok, true)
  if (r.ok) assert.equal(r.valeur.restantes, 1)
  assert.deepEqual(file.lister(SALON).map((e) => e.joueur), [2])
})

test('outbox : payload modifié pendant le await provoque un conflit et n’est pas supprimé', async () => {
  const stockage = new Memoire()
  const file = new FileEvenements(stockage, async (e) => {
    const courant = file.lister(SALON)[0]
    assert.ok(courant)
    const modifie = { ...courant, payload: section(1, 'B') }
    const avecEmpreinte = { ...modifie, empreinte: empreinteEvenement(modifie) }
    stockage.setItem(cle, jsonCanonique({ version: 1, evenements: [avecEmpreinte] }))
    return confirmation(e)
  })
  file.enfiler(entree())
  const r = await file.pousser(SALON)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.code, 'CONFLIT_CLE')
  assert.equal(file.lister(SALON).length, 1)
  assert.equal((file.lister(SALON)[0]?.payload.player as { nom: string }).nom, 'B')
})

test('outbox : purge explicite vérifiée', () => {
  const stockage = new Memoire()
  const file = new FileEvenements(stockage, async (e) => confirmation(e))
  file.enfiler(entree())
  file.purger(SALON)
  assert.equal(stockage.getItem(cle), null)
})

test('outbox : reset global purge aussi les salons orphelins sans toucher aux autres clés', () => {
  const stockage = new Memoire()
  const file = new FileEvenements(stockage, async (e) => confirmation(e))
  const autre = 'autre-salon'
  file.enfiler(entree())
  file.enfiler({ ...entree(), salon: autre, cleClient: cleClientSection(autre, 1, 1) })
  stockage.setItem('cle-sans-rapport', 'conserver')
  assert.equal(file.purgerTout(), 2)
  assert.equal(stockage.getItem(cle), null)
  assert.equal(stockage.getItem(`cpe.outbox.v1.${encodeURIComponent(autre)}`), null)
  assert.equal(stockage.getItem('cle-sans-rapport'), 'conserver')
})
