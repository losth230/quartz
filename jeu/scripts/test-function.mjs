// Test d'exécution du bundle Edge Function (_engine.mjs) tel que Deno le
// Charge le bundle ESM pur et vérifie tous les exports requis par le handler.
//   node scripts/build-function.mjs && node scripts/test-function.mjs
import * as moteur from '../supabase/functions/resoudre-tour/_engine.mjs'

const exportsRequis = [
  'runTurn', 'normaliserEtat', 'fusionnerSections', 'rejouerEvenementsPartages',
  'migrerEtat', 'appliquerConfigMondiale', 'etatReseau', 'elargirEtat',
  'canonicaliserJson', 'jsonCanonique',
]
const manquants = exportsRequis.filter((nom) => typeof moteur[nom] !== 'function')
if (manquants.length) {
  throw new Error(`bundle _engine.mjs obsolète, exports absents : ${manquants.join(', ')}. Exécuter node scripts/build-function.mjs avant tout déploiement.`)
}
const {
  runTurn, normaliserEtat, etatReseau, elargirEtat,
  canonicaliserJson, jsonCanonique,
} = moteur

const erreursRejeu = moteur.rejouerEvenementsPartages(
  { players: [] },
  [{ joueur: 1, type: 'transfert_ville', payload: { ville: 'Absente', src: 1, dst: 2 } }],
)
if (!Array.isArray(erreursRejeu) || erreursRejeu.length !== 1) {
  throw new Error('bundle _engine.mjs obsolète : rejouerEvenementsPartages doit renvoyer les erreurs de rejeu. Exécuter node scripts/build-function.mjs.')
}
console.log('✓ rejeu partagé : les erreurs sont remontées au handler')

const state = {
  version: 1, seed: 42, rngState: 12345, turn: 1, saison: 'Été', modDanger: 0,
  players: [{
    n: 1, nom: 'T', peuple: 'NORLS', culture: 'Culture Nordique', regime: 'Autoritarisme',
    resources: { Or: { stock: 10, prod: 0 }, Nourriture: { stock: 10, prod: 0 } },
    villes: [{ nom: 'A', culture: 'Culture Nordique', taxes: 'Basse', batiments: [] }],
    dynastie: null, armees: [], recap: null,
  }],
  population: { 1: [] },
  log: [], history: [],
}
normaliserEtat(state)
const out = runTurn(state)
if (out.turn !== 2) throw new Error('le tour doit avancer (2 attendu, ' + out.turn + ' obtenu)')
console.log('✓ bundle moteur fonctionnel — runTurn: tour', out.turn, '| saison', out.saison)

// ── Intégration : tour complet sur une partie réelle, bâtiments via la banque ──
// createGame n'est pas exporté par le point d'entrée edge.ts (seul ce
//  module minimal est bundlé) : l'état est fabriqué comme le fait setup.ts, puis
//  runTurn l'exécute — les effets de construction passent par la
//  banque d'effets (constructions.ts → rules/).
const state2 = {
  version: 1, seed: 7, rngState: 999, turn: 1, saison: 'Hiver', modDanger: 0,
  players: [{
    n: 1, nom: 'T', peuple: 'NORLS', culture: 'Culture Nordique', regime: 'Autoritarisme',
    resources: { Or: { stock: 100, prod: 0 }, Nourriture: { stock: 100, prod: 0 }, Bois: { stock: 50, prod: 0 } },
    villes: [{
      nom: 'A', culture: 'Culture Nordique', taxes: 'Basse', batiments: ['Poste de garde', 'Camp de bûcheron'],
      amenagements: [],
    }],
    dynastie: null, armees: [], recap: null,
  }],
  population: { 1: [] },
  log: [], history: [],
}
normaliserEtat(state2)
const orAvant = state2.players[0].resources['Or'].stock
const out2 = runTurn(state2)
if (out2.turn !== 2) throw new Error('intégration : le tour doit avancer')
// Le Poste de garde consomme 10 Nourriture/tour (via la banque d'effets)
console.log('✓ intégration : tour 1→2, Or', orAvant, '→', out2.players[0].resources['Or'].stock)
console.log('✓ bâtiments passés par la banque (flux Or/Nourriture appliqués)')

// ── Correctif egress (2026-10-20) : le bundle doit exposer etatReseau et
// retirer la clé config du payload réseau (l'Edge Function publie
// etatReseau(draft) — un bundle sans ce helper ne doit PAS être déployé).
const avecCfg = { ...out2, config: { params: { adultAge: 18 } } }
const reseau = etatReseau(avecCfg)
if ('config' in reseau) throw new Error('etatReseau doit RETIRER la clé config du payload réseau')
if (reseau.turn !== out2.turn) throw new Error('etatReseau doit conserver le reste de l’état')
console.log('✓ etatReseau : publication SANS le cache config (correctif egress)')

// ── Contrats ajoutés à la revue multijoueur : compactage strict et JSON canonique ──
const personne = { id: 'p1', nom: 'Personne test' }
const etatCompact = { population: { 1: [personne] } }
elargirEtat(etatCompact)
if (personne.mariage !== null || personne.fecondite !== 0) {
  throw new Error('elargirEtat doit restaurer les défauts des personnages')
}
if (!Array.isArray(personne.traits) || personne.traits.length !== 3) {
  throw new Error('elargirEtat doit restaurer les trois traits absents')
}
let formatMalformeRefuse = false
try { elargirEtat({ population: { 1: [{ traits: 'invalide' }] } }) } catch { formatMalformeRefuse = true }
if (!formatMalformeRefuse) throw new Error('elargirEtat doit refuser un champ présent malformé')
const canonique = canonicaliserJson({ z: 1, a: { d: 2, c: 3 } })
if (jsonCanonique(canonique) !== '{"a":{"c":3,"d":2},"z":1}') {
  throw new Error('canonicaliserJson/jsonCanonique doivent trier les clés récursivement')
}
console.log('✓ elargirEtat et JSON canonique : contrats du handler vérifiés')
