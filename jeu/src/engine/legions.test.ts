// ═══════════════════════════════════════════════════════════════════════════
//  TESTS FICHE « LÉGIONS D'OUTRE-TOMBE » (arbitrage Thibaut 2026-12-02)
//
//  Base effetsPeuple :
//   · Résilience (EFFET HABITANTS) : −2 % de chances de contracter
//     une maladie (maladieContractMod, même lecture additive que
//     les lois/dogmes de la Santé) ;
//   · Vénérer Yehudiah (EFFET JOUEUR) : +1 emplacement de
//     Scientifique dans la capitale (emplacementsMetierCapitale).
//  Talents (talentsPeuple) :
//   · Culturelle I « Liturgies des tombes » : +2 emplacements
//     d'Artiste par Cimetière ; III « Culte des ancêtres » :
//     production de Tourisme totale ×1,10 ;
//   · Scientifique I « Sagesse des stèles » : +1 emplacement de
//     Scientifique dans la CAPITALE par Cimetière bâti ; III
//     « Sagesse interdite » : Scientifiques +0,15 Science/tour ;
//   · Militaire I « Marches funèbres » : rivières/marais à 1 PM
//     (règle de PLATEAU, aucun canal moteur) + Cimetières : Garnison
//     des habitations qui les abritent −20 (garnisonParBatiment) ;
//     III « Croisade des morts » : 2 armées/saison + 1 armée
//     supplémentaire (règle de PLATEAU, aucun canal moteur).
//    (Noms de talents inventés par l'IA, renommables par l'arbitre.)
//  Constructions de faction :
//   · Cimetière (Ville ET Château, 8 Pierres + 12 Or,
//     batimentDeFaction, réservé Légions d'Outre-Tombe) : 2
//     Guérisseurs, +5 Bonheur, +2 % de conversion des habitants ;
//     distance 7 cases d'un autre Cimetière (règle de plateau) ;
//   · Flamboyant des Racines (famille Merveille → unique au monde,
//     60 Or + 60 Pierres + 60 Bois) : tant qu'il tient, chaque
//     Cimetière du joueur prend +1 % de conversion ; à sa
//     construction, +10 Science par Cimetière déjà bâti.
// ═══════════════════════════════════════════════════════════════════════════

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, type SetupLine } from './setup'
import type { Character, City, GameState, Player, PlayerRecap } from './types'
import type { Rng } from './rng'
import { cfgOf, modPeupleHabitant, peupleEffetDef } from './gameData'
import { talentsPeupleDef, talentsActifs } from './talentsPeuple'
import { capMetierVille } from './metiers'
import { bonheurVilleComplete } from './bonheur'
import { garnisonHabitationVille } from './garnisons'
import { productionVille } from './production'
import { detailGainsVille } from './economie'
import { applyCultureInfluence } from './culture'
import { constructionRef, coutConstructionRef } from './constructions'

const NOM = "Légions d'Outre-Tombe"

const SETUP: SetupLine[] = [
  { nom: 'Mort', peuple: NOM, culture: 'Communautarisme', regime: 'Autoritarisme',
    taillePopulation: 10, pourcentageMariages: 40, villes: ['Bourg'] },
  { nom: 'Nain', peuple: 'Khazhags Nains', culture: 'Déisme', regime: 'Autoritarisme',
    taillePopulation: 10, pourcentageMariages: 40, villes: ['Ville'] },
]

/** Grille commune de test (deux joueurs, une ville chacun). */
function grille(): { state: GameState; leg: Player; nain: Player; vL: City; vN: City } {
  const state = createGame(SETUP, 20261202, 'local')
  const leg = state.players[0] as Player
  const nain = state.players[1] as Player
  return { state, leg, nain, vL: leg.villes[0] as City, vN: nain.villes[0] as City }
}

/** Habitants d'un joueur vivants dans une ville (du setup). */
function vivantsDe(state: GameState, n: number, villeNom: string): Character[] {
  return (state.population[n] ?? []).filter((c) => c.statut !== 'Décédé' && c.ville === villeNom)
}

/** Ajoute un exemplaire d'un bâtiment à une ville (hors picker). */
function batir(ville: City, nom: string): void {
  ville.batiments.push(nom)
}

// ── Référentiel ─────────────────────────────────────────────────────────

test('référentiel : fiche effetsPeuple Légions d\'Outre-Tombe, deux canaux séparés', () => {
  const { state } = grille()
  const cfg = cfgOf(state.config).config
  assert.ok(cfg.peuples.includes(NOM), 'jouable (peuplesLibres)')
  const f = peupleEffetDef(NOM, cfg)
  assert.ok(f, 'fiche présente')
  assert.ok(f!.effetHabitants?.includes('Résilience'), 'canal habitants : Résilience')
  assert.ok(f!.effetJoueur?.includes('Vénérer Yehudiah'), 'canal joueur : Vénérer Yehudiah')
  assert.equal(f!.maladieContractMod, -0.02, 'Résilience : −2 % de contraction')
  assert.deepEqual(f!.emplacementsMetierCapitale,
    [{ metier: 'Scientifique', places: 1 }], 'Vénérer Yehudiah : +1 Scientifique en capitale')
  // Pas de canaux isolationnistes (ceux des Khazhags Nains).
  assert.equal(f!.migrationBonheurMod, undefined)
  assert.equal(f!.conversionProbaMod, undefined)
})

test('référentiel : 6 talents sur 3 voies, canaux moteurs exacts', () => {
  const { state } = grille()
  const cfg = cfgOf(state.config).config
  const ts = talentsPeupleDef(NOM, cfg)
  assert.equal(ts.length, 6, 'Culturelle I+III, Scientifique I+III, Militaire I+III')
  const par = (voie: string, min: number) => ts.find((t) => t.voie === voie && t.laurierMin === min)
  const cult1 = par('Culturelle', 1)
  const cult3 = par('Culturelle', 3)
  const sci1 = par('Scientifique', 1)
  const sci3 = par('Scientifique', 3)
  const mil1 = par('Militaire', 1)
  const mil3 = par('Militaire', 3)
  assert.ok(cult1 && cult3 && sci1 && sci3 && mil1 && mil3, 'tous les paliers présents')
  assert.deepEqual(cult1!.emplacementsParBatiment,
    [{ batiment: 'Cimetière', metier: 'Artiste', places: 2 }], '+2 Artistes par Cimetière')
  assert.equal(cult3!.multTourismeJoueur, 0.10, 'Tourisme total ×1,10')
  assert.deepEqual(sci1!.emplacementsParBatimentCapitale,
    [{ batiment: 'Cimetière', metier: 'Scientifique', places: 1 }],
    '+1 Scientifique en capitale par Cimetière')
  assert.deepEqual(sci3!.fluxParMetier,
    [{ metiers: ['Scientifique'], ressource: 'Science', valeur: 0.15 }], '+0,15 Science par Scientifique')
  assert.deepEqual(mil1!.garnisonParBatiment,
    [{ batiment: 'Cimetière', garnison: -20 }], 'Cimetières : Garnison −20')
  assert.ok(mil1!.effetPlateau?.includes('1 PM'), 'Mil I : la moitié PM vit en PLATEAU (affichage seul)')
  // Mil III « Croisade des morts » : règle de PLATEAU — AUCUN canal moteur.
  assert.equal(mil3!.fluxParMetier, undefined)
  assert.equal(mil3!.garnisonParBatiment, undefined)
  assert.equal(mil3!.emplacementsParBatiment, undefined)
  assert.ok(mil3!.effetPlateau?.includes('armée'), 'Mil III : texte de plateau présent')
})

test('référentiel : Cimetière (Ville ET Château) + Flamboyant des Racines', () => {
  const { state } = grille()
  const cfg = cfgOf(state.config).config
  const cimV = constructionRef('Cimetière', cfg, 'Ville')
  const cimC = constructionRef('Cimetière', cfg, 'Château')
  const flam = constructionRef('Flamboyant des Racines', cfg, 'Ville')
  assert.ok(cimV && cimC, 'Cimetière en Ville ET Château')
  assert.ok(flam, 'Flamboyant des Racines présent')
  for (const c of [cimV!, cimC!]) {
    assert.equal(c.batimentDeFaction, true, 'marqué bâtiment de faction')
    assert.deepEqual(c.peuples, [NOM], 'réservé aux Légions d\'Outre-Tombe')
    assert.deepEqual(coutConstructionRef(c), { Pierre: 8, Or: 12 }, 'fiche : 8 Pierres + 12 Or')
    assert.deepEqual(c.emplacements, [{ metier: 'Guérisseur', places: 2 }], '2 emplacements de Guérisseur')
    assert.equal(c.bonheurApporte, 5, '+5 Bonheur')
    assert.equal(c.conversionPlus, 0.02, '+2 % de conversion des habitants')
    assert.ok(c.effetPlateau?.includes('7 cases'), 'distance 7 cases : règle de PLATEAU')
  }
  assert.equal(flam!.famille, 'Merveille', 'famille Merveille → unique au monde')
  assert.deepEqual(flam!.peuples, [NOM], 'merveille réservée aux Légions d\'Outre-Tombe')
  assert.deepEqual(coutConstructionRef(flam!), { Or: 60, Pierre: 60, Bois: 60 },
    'fiche : 60 Or + 60 Pierres + 60 Bois')
  assert.equal(flam!.buffBatiment, 'Cimetière')
  assert.equal(flam!.buffBatimentConversionPlus, 0.01, 'chaque Cimetière : +1 % de conversion')
  assert.deepEqual(flam!.scienceParBatimentALaConstruction,
    { batiment: 'Cimetière', science: 10 }, 'à la construction : +10 Science par Cimetière')
})

// ── Base : Résilience (habitants) ───────────────────────────────────────

test('Résilience : −2 % de contraction pour un habitant Légion, 0 pour un autre peuple', () => {
  const { state } = grille()
  const C = cfgOf(state.config)
  const hab = (peuple: string): Character =>
    ({ peuple, metier: 'Fermier', prestige: 0, dynastie: '' } as unknown as Character)
  assert.equal(modPeupleHabitant(hab(NOM), 'maladieContractMod', C), -0.02,
    'habitant Légion : −0,02 de contraction (additif aux lois/dogmes de sante.ts)')
  assert.equal(modPeupleHabitant(hab('Khazhags Nains'), 'maladieContractMod', C), 0,
    'habitant Khazhag : aucun effet')
  assert.equal(modPeupleHabitant({ ...hab(NOM), peuple: undefined } as Character, 'maladieContractMod', C), 0,
    'habitant sans peuple (vieille sauvegarde) : 0, pas de crash')
  // Le canal est lu par maladieStep (sante.ts) au même titre que les
  //  lois de culture — la lecture additive est couverte par les tests
  //  sante ; ici on fige le référentiel (valeur exacte).
})

// ── Base : Vénérer Yehudiah (joueur) ────────────────────────────────────

test('Vénérer Yehudiah : +1 Scientifique dans la SEULE capitale du joueur', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  const ctx = { state, joueur: leg.n }
  // Deuxième ville du même joueur (hors capitale).
  const v2: City = { ...vL, nom: 'Deux', batiments: [], domiciles: [] }
  leg.villes.push(v2)
  const cap0 = capMetierVille('Scientifique', vL, C, ctx)
  const cap2Avant = capMetierVille('Scientifique', v2, C, ctx)
  assert.equal(cap0, 1, 'la capitale de la grille ouvre 1 place (fiche peuple)')
  assert.equal(cap2Avant, 0, 'la deuxième ville n\'ouvre RIEN (canal capitale)')
  // Le peuple du JOUEUR porte l'effet : le joueur Khazhag n'y a pas droit.
  const nain = state.players[1] as Player
  const vN = nain.villes[0] as City
  assert.equal(capMetierVille('Scientifique', vN, C, { state, joueur: nain.n }), 0,
    'un joueur d\'un autre peuple n\'a pas le canal')
})

// ── Bâtiment de faction : Cimetière ─────────────────────────────────────

test('Cimetière : 2 Guérisseurs et +5 Bonheur par exemplaire, cumulatif', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  const ctx = { state, joueur: leg.n }
  const guer0 = capMetierVille('Guérisseur', vL, C, ctx)
  assert.equal(guer0, Infinity, 'sans Cimetière, le cap Guérisseur est non borné')
  const joie0 = bonheurVilleComplete(state, leg, vL, C)
  assert.ok(joie0 <= 80, `précaution : bonheur de base ${joie0} jamais proche du plafond 100`)
  batir(vL, 'Cimetière')
  assert.equal(capMetierVille('Guérisseur', vL, C, ctx), 2, 'un Cimetière : cap 2 Guérisseurs')
  assert.equal(bonheurVilleComplete(state, leg, vL, C) - joie0, 5, '+5 Bonheur')
  batir(vL, 'Cimetière')
  assert.equal(capMetierVille('Guérisseur', vL, C, ctx), 4, 'deux exemplaires : cap 4')
  assert.equal(bonheurVilleComplete(state, leg, vL, C) - joie0, 10, 'deux exemplaires : +10')
})

test('Cimetière : +2 % de conversion par exemplaire ; Flamboyant : +1 % par Cimetière du pays', () => {
  const { state, leg, vL } = grille()
  // Un Rng déterministe qui enregistre la proba du jet et refuse la
  //  conversion (chance = false) : on mesure la COMPOSITION de la
  //  proba sans dépendre du tirage des cultures.
  const run = (): number => {
    let vue = 0
    const rng = {
      chance: (p: number) => { vue = p; return false },
      pickWeighted: (arr: unknown[]) => arr[0],
    } as unknown as Rng
    applyCultureInfluence(state, leg, rng, { conversions: {} } as unknown as PlayerRecap)
    assert.ok(vue > 0, 'le jet de conversion a bien été tenté')
    return vue
  }
  const base = run()
  batir(vL, 'Cimetière')
  assert.ok(Math.abs(run() - base - 0.02) < 1e-9, 'un Cimetière : +2 points de proba')
  batir(vL, 'Cimetière')
  assert.ok(Math.abs(run() - base - 0.04) < 1e-9, 'deux Cimetières : +4 points')
  // Le Flamboyant est posé dans une AUTRE ville : le buff reste JOUEUR
  //  (+1 % PAR Cimetière du pays, tant qu'il tient).
  const v2: City = { ...vL, nom: 'Deux', batiments: [], domiciles: [] }
  leg.villes.push(v2)
  batir(v2, 'Flamboyant des Racines')
  assert.ok(Math.abs(run() - base - 0.04 - 0.02) < 1e-9,
    'Flamboyant : +1 point PAR Cimetière (2 exemplaires → +2 points)')
  // Un joueur d'un autre peuple ne profite pas du buff (portée JOUEUR).
  const nain = state.players[1] as Player
  const vN = nain.villes[0] as City
  batir(vN, 'Flamboyant des Racines')
  let vueN = 0
  const rngN = {
    chance: (p: number) => { vueN = p; return false },
    pickWeighted: (arr: unknown[]) => arr[0],
  } as unknown as Rng
  applyCultureInfluence(state, nain, rngN, { conversions: {} } as unknown as PlayerRecap)
  assert.ok(vueN > 0 && vueN < base, 'le Khazhag convertit à la proba de base (aucun buff adverse)')
})

// ── Culturelle I « Liturgies des tombes » ────────────────────────────────

test('Culturelle I : +2 emplacements d\'Artiste par Cimetière', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  const ctx = { state, joueur: leg.n }
  const art0 = capMetierVille('Artiste', vL, C, ctx)
  leg.lauriers = { 'Culturelle': 1 }
  assert.equal(capMetierVille('Artiste', vL, C, ctx) - art0, 0, 'sans Cimetière : rien')
  batir(vL, 'Cimetière')
  assert.equal(capMetierVille('Artiste', vL, C, ctx) - art0, 2, '+2 Artistes par Cimetière')
  batir(vL, 'Cimetière')
  assert.equal(capMetierVille('Artiste', vL, C, ctx) - art0, 4, 'deux Cimetières : +4')
  // Le talent est porté par le peuple du JOUEUR : le Khazhag n'y a pas droit.
  const nain = state.players[1] as Player
  const vN = nain.villes[0] as City
  const artN0 = capMetierVille('Artiste', vN, C, { state, joueur: nain.n })
  nain.lauriers = { 'Culturelle': 1 }
  assert.equal(capMetierVille('Artiste', vN, C, { state, joueur: nain.n }) - artN0, 0,
    'pas d\'effet pour un joueur d\'un autre peuple')
})

// ── Culturelle III « Culte des ancêtres » ───────────────────────────────

test('Culturelle III : production de Tourisme de la ville ×1,10', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  // Deux Artistes roturiers en poste : la ville produit du Tourisme.
  const cibles = vivantsDe(state, leg.n, vL.nom).filter((x) => !x.metier).slice(0, 2)
  assert.ok(cibles.length === 2, 'deux habitants disponibles')
  for (const c of cibles) { c.metier = 'Artiste'; c.prestige = 0 }
  leg.lauriers = {}
  const t0 = productionVille(state, leg, vL, C).total['Tourisme'] ?? 0
  assert.ok(t0 > 0, `la ville produit du Tourisme (${t0})`)
  leg.lauriers = { 'Culturelle': 3 }
  const t1 = productionVille(state, leg, vL, C).total['Tourisme'] ?? 0
  assert.ok(Math.abs(t1 - t0 * 1.1) < 1e-6, 'L3 : Tourisme ×1,10')
  // Les autres ressources ne bougent pas.
  const p0 = productionVille(state, leg, vL, C)
  leg.lauriers = {}
  const p1 = productionVille(state, leg, vL, C)
  for (const res of Object.keys(p1.total)) {
    if (res !== 'Tourisme') {
      assert.ok(Math.abs((p1.total[res] ?? 0) - (p0.total[res] ?? 0)) < 1e-9,
        `${res} : inchangée par le talent`)
    }
  }
})

// ── Scientifique I « Sagesse des stèles » / III « Sagesse interdite » ────

test('Scientifique I : +1 Scientifique dans la capitale par Cimetière du PAYS', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  const ctx = { state, joueur: leg.n }
  // Un Cimetière dans une AUTRE ville compte quand même (par Cimetière
  //  BÂTI, cible la CAPITALE).
  const v2: City = { ...vL, nom: 'Deux', batiments: [], domiciles: [] }
  leg.villes.push(v2)
  leg.lauriers = {}
  const cap0 = capMetierVille('Scientifique', vL, C, ctx) // 1 : Vénérer Yehudiah
  leg.lauriers = { 'Scientifique': 1 }
  assert.equal(capMetierVille('Scientifique', vL, C, ctx), cap0, 'sans Cimetière : rien de plus')
  batir(v2, 'Cimetière')
  assert.equal(capMetierVille('Scientifique', vL, C, ctx) - cap0, 1,
    'Cimetière dans l\'autre ville : +1 dans la capitale')
  assert.equal(capMetierVille('Scientifique', v2, C, ctx), 0,
    'hors capitale : le talent n\'ouvre rien')
  batir(vL, 'Cimetière')
  assert.equal(capMetierVille('Scientifique', vL, C, ctx) - cap0, 2, 'deux Cimetières : +2')
})

test('Scientifique III : Scientifiques +0,15 Science par tour et par tête', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  const cibles = vivantsDe(state, leg.n, vL.nom).filter((x) => !x.metier).slice(0, 2)
  assert.ok(cibles.length === 2, 'deux habitants disponibles')
  for (const c of cibles) { c.metier = 'Scientifique'; c.prestige = 0 }
  leg.lauriers = {}
  const s0 = detailGainsVille(state, leg, vL, C).parMetier['Scientifique']?.['Science'] ?? 0
  assert.ok(s0 > 0, `les Scientifiques produisent déjà (${s0})`)
  leg.lauriers = { 'Scientifique': 3 }
  const s1 = detailGainsVille(state, leg, vL, C).parMetier['Scientifique']?.['Science'] ?? 0
  assert.ok(Math.abs(s1 - s0 - 0.15 * 2) < 1e-9, 'deux Scientifiques : +0,30 Science au total')
})

// ── Militaire I « Marches funèbres » / III « Croisade des morts » ───────

test('Militaire I : Cimetières −20 Garnison par exemplaire, plancher 0 ; moitié PM en plateau', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  // Trois Gardes en poste : garnison de base 30 (garnisonParGarde 10).
  const cibles = vivantsDe(state, leg.n, vL.nom).filter((x) => !x.metier).slice(0, 3)
  assert.ok(cibles.length === 3, 'trois habitants disponibles')
  for (const c of cibles) { c.metier = 'Garde'; c.prestige = 0 }
  leg.lauriers = {}
  assert.equal(garnisonHabitationVille(leg, vL, C, state), 30,
    'sans le talent, les Cimetières ne réduisent RIEN (3 Gardes : 30)')
  batir(vL, 'Cimetière')
  assert.equal(garnisonHabitationVille(leg, vL, C, state), 30,
    'sans le talent, le Cimetière est neutre pour la garnison')
  leg.lauriers = { 'Militaire': 1 }
  assert.equal(talentsActifs(leg, C).length, 1, 'un seul talent actif au palier I')
  assert.equal(garnisonHabitationVille(leg, vL, C, state), 10, 'Mil I : un Cimetière → 30 − 20')
  batir(vL, 'Cimetière')
  assert.equal(garnisonHabitationVille(leg, vL, C, state), 0,
    'deux Cimetières : 30 − 40 → plancher 0 (jamais négatif)')
  // La moitié « rivières/marais à 1 PM » du talent vit en PLATEAU :
  //  aucun canal moteur à tester (cf. test référentiel).
})

test('Militaire III « Croisade des morts » : règle de PLATEAU, aucun canal moteur', () => {
  const { state, leg, vL } = grille()
  const C = cfgOf(state.config)
  leg.lauriers = { 'Militaire': 3 }
  const actifs = talentsActifs(leg, C)
  assert.ok(actifs.length >= 2, 'L1+L3 cumulés au palier III')
  const croisade = actifs.find((t) => t.laurierMin === 3)
  assert.ok(croisade, 'talent du palier III actif')
  assert.ok((croisade!.effetPlateau ?? '').length > 0, 'texte de plateau présent')
  // 2 armées/saison + 1 armée possédée : règles de PLATEAU — les
  //  canaux moteur (prixArmee, cap d'armées) ne bougent pas ici.
  assert.equal(croisade!.reductionLeveeParArmeePossedee, undefined)
  assert.equal(croisade!.garnisonParBatiment, undefined)
  assert.equal(croisade!.emplacementsParBatiment, undefined)
  assert.equal(croisade!.multTourismeJoueur, undefined)
})
