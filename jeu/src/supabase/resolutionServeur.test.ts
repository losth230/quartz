import { test } from 'node:test'
import assert from 'node:assert/strict'
import { executerResolutionServeur, repliLocalAutorise, type ReponseResolutionHttp } from './resolutionServeur'

function reponse(status: number, corps: unknown): ReponseResolutionHttp {
  return { status, json: async () => corps }
}
const sansAttente = { attendre: async () => {}, delaiBaseMs: 0 }

test('résolution serveur : succès strict et idempotence déjà publiée', async () => {
  let appels = 0
  const r = await executerResolutionServeur(async () => {
    appels++
    return reponse(200, { ok: true, tour: 2, dejaPublie: true })
  }, 1, sansAttente)
  assert.deepEqual(r, { ok: true, tour: 2, dejaPublie: true, essais: 1 })
  assert.equal(appels, 1)
})

test('résolution serveur : tout 4xx hors 404 est définitif, sans retry ni repli', async () => {
  for (const status of [400, 401, 403, 408, 409, 418, 429, 451, 499]) {
    let appels = 0
    const r = await executerResolutionServeur(async () => {
      appels++
      return reponse(status, { ok: false, error: 'refus métier' })
    }, 1, sansAttente)
    assert.equal(r.ok, false)
    if (!r.ok) {
      assert.equal(r.code, 'REFUS_DEFINITIF')
      assert.equal(r.definitif, true)
      assert.equal(r.retryable, false)
      assert.equal(repliLocalAutorise(r), false)
      assert.match(r.error, /refus métier/)
    }
    assert.equal(appels, 1, `HTTP ${status}`)
  }
})

test('résolution serveur : réseau retryé une fois puis repli local explicitement autorisé', async () => {
  let appels = 0
  const r = await executerResolutionServeur(async () => {
    appels++
    throw new TypeError('fetch failed')
  }, 1, sansAttente)
  assert.equal(appels, 2)
  assert.equal(r.ok, false)
  if (!r.ok) {
    assert.equal(r.code, 'RESEAU')
    assert.equal(r.incertain, true)
    assert.equal(r.retryable, false)
    assert.equal(repliLocalAutorise(r), true)
  }
})

test('résolution serveur : 404 retryé, repli autorisé seulement après le dernier essai', async () => {
  let appels = 0
  const r = await executerResolutionServeur(async () => {
    appels++
    return reponse(404, { ok: false, error: 'function not found' })
  }, 1, sansAttente)
  assert.equal(appels, 2)
  assert.equal(r.ok, false)
  if (!r.ok) {
    assert.equal(r.incertain, false)
    assert.equal(repliLocalAutorise(r), true)
  }
})

test('résolution serveur : un refus après une issue incertaine conserve l’obligation de relecture', async () => {
  for (const premiere of ['reseau', '500'] as const) {
    let appels = 0
    const r = await executerResolutionServeur(async () => {
      appels++
      if (appels === 1 && premiere === 'reseau') throw new TypeError('réponse perdue')
      return appels === 1
        ? reponse(500, { error: 'échec après calcul possible' })
        : reponse(403, { error: 'refus définitif du second essai' })
    }, 1, sansAttente)
    assert.equal(appels, 2)
    assert.equal(r.ok, false)
    if (!r.ok) {
      assert.equal(r.definitif, true)
      assert.equal(r.incertain, true, `${premiere} puis 403 ne doit pas effacer l’incertitude`)
      assert.equal(r.repliLocalAutorise, false)
      assert.match(r.error, /relecture obligatoire/)
    }
  }
})

test('résolution serveur : 500 retryé puis succès, sans repli', async () => {
  let appels = 0
  const r = await executerResolutionServeur(async () => {
    appels++
    return appels === 1 ? reponse(500, { error: 'cold start' }) : reponse(200, { ok: true, tour: 2 })
  }, 1, sansAttente)
  assert.deepEqual(r, { ok: true, tour: 2, dejaPublie: false, essais: 2 })
  assert.equal(repliLocalAutorise(r), false)
})

test('résolution serveur : 200 malformé ou non JSON = incertain, relecture obligatoire', async () => {
  for (const rep of [reponse(200, { ok: true }), reponse(200, null), { status: 200, json: async () => { throw new Error('JSON KO') } }]) {
    let appels = 0
    const r = await executerResolutionServeur(async () => { appels++; return rep }, 1, sansAttente)
    assert.equal(appels, 1)
    assert.equal(r.ok, false)
    if (!r.ok) {
      assert.equal(r.code, 'FORME_INVALIDE')
      assert.equal(r.incertain, true)
      assert.equal(r.retryable, false)
      assert.equal(repliLocalAutorise(r), false)
    }
  }
})

test('résolution serveur : succès au mauvais tour refusé comme forme invalide', async () => {
  for (const corps of [
    { ok: true, tour: 1 },
    { ok: true, tour: 3, dejaPublie: false },
    { ok: true, tour: 3 },
  ]) {
    const r = await executerResolutionServeur(async () => reponse(200, corps), 1, sansAttente)
    assert.equal(r.ok, false)
    if (!r.ok) {
      assert.equal(r.code, 'FORME_INVALIDE')
      assert.equal(r.incertain, true)
      assert.equal(repliLocalAutorise(r), false)
    }
  }
})

test('résolution serveur : une idempotence déjà publiée peut annoncer un tour plus récent', async () => {
  const r = await executerResolutionServeur(
    async () => reponse(200, { ok: true, tour: 3, dejaPublie: true }), 1, sansAttente,
  )
  assert.deepEqual(r, { ok: true, tour: 3, dejaPublie: true, essais: 1 })
})
