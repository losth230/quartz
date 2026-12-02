// ══════════════════════════════════════════════════════════════════════
//  MÉTIERS, PROFESSEURS ET MARIAGES
//  Professeurs, mariages, metiers automatiques et règles d'attribution.
//  Portage des macros VBA du classeur Chasse & Pêche 7.19.
//  Découpage SOLID du moteur : un module = une responsabilité de domaine.
// ══════════════════════════════════════════════════════════════════════

import type { Character, City, GameState, Player, PlayerRecap } from './types'
import type { Rng } from './rng'
import { cfgOf, metierDef, cultureDef, traitDef, peupleEffetDef, type Cfg } from './gameData'
import { talentsActifs } from './talentsPeuple'
import { schoolRankOf } from './gameData2'
import { bump, fullName, isNobleDyn } from './shared'
import { rangDe } from './statutSocial'
import { constructionRef, emplacementsConstructionRef, estCotiereRef } from './constructions'
import { batimentsActifsVille } from './batiments'
import { metiersDisponiblesRang } from './habitations'
import { rangNiveau } from './rangs'
import { villeCotiere } from './geographie'
import { effetsDogmeCulture } from './dogmes'
import { capitaleDe } from './factions'

// ── Professeurs ─────────────────────────────────────────────────────────

export function maybeAssignProfesseurs(state: GameState, p: Player, rng: Rng, recap: PlayerRecap) {
  const C = cfgOf(state.config)
  const pop = state.population[p.n] ?? []
  for (const ville of p.villes) {
    const rank = schoolRankOf(ville.batiments, C.config)
    if (rank <= 0) continue
    const vivants = pop.filter((c) => c.statut !== 'Décédé' && c.ville === ville.nom)
    let nbProfs = vivants.filter((c) => c.metier === C.p.metierProfesseur).length
    if (nbProfs >= rank) continue
    // chance = professeurBaseChance / ln(profs + 2,72)
    const chance = C.p.professeurBaseChance / Math.log(nbProfs + 2.72)
    if (!rng.chance(chance)) continue
    // VBA : pas de Professeur « Obstiné » (TRAIT_NO_EDUC).
    // Candidats : SANS metier ou roturier (metier Chasseur) — le setup
    //  metier tous les adultes Chasseur, l'ancien filtre !c.metier
    //  rendait la liste TOUJOURS vide (bug : aucun professeur n'était
    //  jamais nommé automatiquement). Même logique que les Marchands
    //  automatiques d'avant la sous-vague 3b (peuplerMarchands,
    //  retiré le 2026-10-24 avec la dissociation des routes).
    const candidats = vivants.filter((c) =>
      c.age >= C.p.adultAge &&
      (!c.metier || c.metier === C.p.metierChasseur) &&
      !(c.traits ?? []).includes(C.p.traitObstine))
    if (candidats.length === 0) continue
    const elu = rng.pick(candidats)
    elu.metier = C.p.metierProfesseur
    nbProfs++
    bump(recap.metiersAttribues, C.p.metierProfesseur)
    state.log.push({
      turn: state.turn + 1, type: 'Métier', joueur: p.n,
      texte: `${fullName(elu)} est promu Professeur à ${ville.nom}.`,
    })
  }
}

// ── Mariages ────────────────────────────────────────────────────────────

export function gestionMariages(state: GameState, p: Player, rng: Rng, recap: PlayerRecap) {
  const C = cfgOf(state.config)
  const pop = state.population[p.n] ?? []
  const celib = pop.filter(
    (c) => c.statut !== 'Décédé' && !c.mariageId && c.age >= C.p.adultAge,
  )
  const mariesIds = new Set<string>()
  const marier = (a: Character, b: Character) => {
    // Vague scalabilité : un mariage NE TOUCHE PAS l'index de
    //  population (id -> objet vivant : les mutations de champs
    //  mariage/mariageId y sont visibles) — plus d'invalidation O(N)
    //  suivie d'une reconstruction par mariage.
    a.mariage = fullName(b)
    b.mariage = fullName(a)
    // M1 (2026-10-19) : identité du conjoint par id (nom = affichage).
    a.mariageId = b.id
    b.mariageId = a.id
    mariesIds.add(b.id)
    const noble = isNobleDyn(a.dynastie, C) && isNobleDyn(b.dynastie, C)
    if (noble) bump(recap.mariagesNobles, formatDynastyPair(a.dynastie, b.dynastie))
    state.log.push({
      turn: state.turn + 1, type: 'Mariage', joueur: p.n,
      texte: noble
        ? `Mariage noble : ${fullName(a)} (${a.dynastie}) épouse ${fullName(b)} (${b.dynastie}).`
        : `Mariage : ${fullName(a)} épouse ${fullName(b)}.`,
    })
  }
  /** Tente de marier `a` avec un candidat libre. false = plus de candidats. */
  const tenter = (a: Character, candidats: Character[]): boolean => {
    const dispo = candidats.filter((x) => !x.mariageId && !mariesIds.has(x.id))
    if (dispo.length === 0) return false
    const b = rng.pick(dispo)
    if (rng.chance(computeMarriageProbability(a, b, C))) marier(a, b)
    return true
  }
  // (ARBITRAGE Thibaut 2026-11-02 : les mariages automatiques n'ont
  //  lieu qu'entre habitants d'une MÊME VILLE — chaque célibataire
  //  ne rencontre que les célibataires du sexe opposé de SA ville.
  //  AVANT : toute la population du joueur, toutes villes confondues.)
  const celibParVille = new Map<string, Character[]>()
  for (const c of celib) {
    const l = celibParVille.get(c.ville)
    if (l) l.push(c)
    else celibParVille.set(c.ville, [c])
  }
  for (const celibVille of celibParVille.values()) {
    const femmes = rng.shuffle(celibVille.filter((c) => c.sexe === 'F'))
    const hommes = celibVille.filter((c) => c.sexe === 'M')
    for (const f of femmes) {
      if (f.mariageId) continue
      if (!tenter(f, hommes)) break
    }
  }
  // (RETRAIT 2026-11-02, arbitrage Thibaut : les passes de mariages
  //  homosexuels et le champ homoAutorisee disparaissent — « l'homosexualité
  //  n'influence que les naissances » (orientationFertFactor, naissances.ts).
  //  Le champ cultureDef.homoAutorisee est retiré du référentiel avec ;
  //  l'ancien contenu reste dans l'historique git, règle 9.)
}

function formatDynastyPair(d1: string, d2: string): string {
  return d1 <= d2 ? `${d1} & ${d2}` : `${d2} & ${d1}`
}

export function computeMarriageProbability(f: Character, h: Character, C: Cfg = cfgOf()): number {
  const nobleF = isNobleDyn(f.dynastie, C)
  const nobleH = isNobleDyn(h.dynastie, C)
  let score: number
  if (!nobleF && !nobleH) score = C.p.mariageRoturiers
  else if (nobleF && nobleH) score = C.p.mariageNobles
  else score = C.p.mariageMesalliance // mésalliance
  // bonus metier non-Chasseur (par époux)
  if (f.metier && f.metier !== C.p.metierChasseur) score += C.p.mariageBonusMetier
  if (h.metier && h.metier !== C.p.metierChasseur) score += C.p.mariageBonusMetier
  // mods marriage_mod des traits (bornés ±mariageTraitMax par époux)
  score += characterMarriageMod(f, C) + characterMarriageMod(h, C)
  // culture
  if (f.culture && h.culture) {
    score += f.culture.toLowerCase() === h.culture.toLowerCase()
      ? C.p.mariageMemeCulture
      : C.p.mariageAutreCulture
  }
  // MÊME RANG SOCIAL (vague E, arbitrage Thibaut 2026-10-24 : les
  //  mariages restent LIBRES — un bonus favorise les unions de
  //  même condition, aucune interdiction entre conditions).
  // (refonte 12 lois, 2026-10-29 : rangDe des deux fiancés — le
  //  seuil bourgeois peut être ABAISSÉ par la loi d'habitant du
  //  Communautarisme « Bourgeoisie facile » (80 au lieu de 100))
  if (rangDe(f, C) === rangDe(h, C)) score += C.p.mariageMemeRang
  // écart d'âge
  score -= Math.abs(f.age - h.age) * C.p.mariageParAnEcart
  // bâtards
  const batF = (f.traits ?? []).includes(C.p.traitBatard)
  const batH = (h.traits ?? []).includes(C.p.traitBatard)
  if (batF) score += C.p.mariageBatard
  if (batH) score += C.p.mariageBatard
  if (batF && batH) score += C.p.mariageDeuxBatards
  if (batF && nobleF && nobleH) score += C.p.mariageBatard
  if (batH && nobleH && nobleF) score += C.p.mariageBatard
  return Math.min(C.p.mariagePlafond, Math.max(C.p.mariagePlancher, score))
}

function characterMarriageMod(c: Character, C: Cfg = cfgOf()): number {
  let total = 0
  for (const t of (c.traits ?? [])) {
    if (!t) continue
    const td = traitDef(t, C.config)
    if (td) total += td.marriage_mod
  }
  return Math.min(C.p.mariageTraitMax, Math.max(-C.p.mariageTraitMax, total))
}

// ── Metier automatique à l'âge adulte ────────────────────────────────────

export function assignAdultMetier(
  state: GameState, p: Player, c: Character, recap: PlayerRecap,
  vivantsParVille?: Map<string, Character[]>,
) {
  const C = cfgOf(state.config)
  // Vague 3a (rework métiers & emplacements, 2026-10-21) : AUCUNE
  //  éducation n'est requise — un habitant qui atteint l'âge adulte
  //  prend un emplacement LIBRE (priorisation vague 1 : métier autre
  //  que Chasseur d'abord, ordre du référentiel) ; sans place il reste
  //  Sans-emploi (rôle neutre, impôt nul). Les bâtards suivent la même
  //  règle que les autres habitants (plus de filtre spécial). La
  //  réaffectation de fin de tour (étape 2ter) rééquilibre les places
  //  de toute façon.
  const ville = p.villes.find((v) => v.nom === c.ville)
  let metier: string | null = null
  if (ville) {
    metier = premierPosteLibre(state, p, ville, C, vivantsParVille)
  }
  c.metier = metier
  if (metier) bump(recap.metiersAttribues, metier)
}

// ── Metiers accessibles (règle simplifiée) ────────────────────────────────

/** Metiers accessibles aux habitants d'un joueur (vague 3a) : TOUS
 *  les métiers du référentiel sans éducation requise — métiers de
 *  production (Chasseur, Pêcheur, Bûcheron, Mineur…), Garde,
 *  Banquier, Troubadour, Gouverneur, Dirigeant,
 *  Héritier (nomination manuelle, remplacement automatique par
 *  l'interface). Le Marchand a été RETIRÉ du jeu le 2026-10-24
 *  (arbitrage Thibaut : « supprime carrément le métier de
 *  marchand ») — il n'apparaît plus dans le picker ; les éventuels
 *  porteurs des parties en cours perdent le titre au premier fin
 *  de tour (reaffecterMetiers purge les métiers disparus).
 *  Sont exclus du picker les métiers à attribution
 *  Armée (Soldat, Commandant — engagement militaire), Succession et
 *  Ville, ainsi que le Professeur (nomination automatique par les
 *  écoles). L'avertissement de places est une aide, jamais bloquant
 *  — la réaffectation de fin de tour règle le surnombre. */
// (AUDIT 2026-10-27 : le paramètre joueur inutilisé `_p` est retiré.)
export function metiersAccessibles(state: GameState, C: Cfg = cfgOf(state.config)): string[] {
  const out: string[] = [C.p.metierChasseur, C.p.metierGouverneur]
  // Dirigeant / Héritier (retour utilisateur 2026-10-17) : nomination
  //  MANUELLE possible — le picker « Attribuer… » de la page
  //  Population remplace automatiquement l'actuel porteur (le metier
  //  est unique : l'ancien Dirigeant/Héritier redevient sans metier).
  //  Le remplacement est fait par l'interface (changeMetier) ; la
  //  validation (unicité, dynastie) reste un AVERTISSEMENT, jamais
  //  bloquant — convention du jeu.
  out.push(C.p.metierDirigeant, C.p.metierHeritierStr)
  // Vague 3a (2026-10-21) : AUCUNE éducation n'est requise — les métiers
  //  de production (Pêcheur, Bûcheron, Mineur…), la Garde, le Banquier
  //  et le Troubadour sont attribuables manuellement (l'avertissement
  //  de places est une aide, jamais bloquant — la réaffectation de fin
  //  de tour règle le surnombre). Restent exclus du picker : les métiers
  //  à attribution Armée (engagement militaire) et le Professeur
  //  (nomination automatique par les écoles).
  for (const t of C.metiers) {
    if (t.attribution === 'Armée' || t.attribution === 'Succession' || t.attribution === 'Ville') continue
    out.push(t.metier)
  }
  return [...new Set(out)]
}

export function metierAllowedForCharacter(metier: string, c: Character, p: Player, C: Cfg = cfgOf()): boolean {
  const td = metierDef(metier, C.config)
  if (!td) return false
  if (td.nobleSeul && !isNobleDyn(c.dynastie, C)) return false
  if (td.regleGenre === 'Masculine' && c.sexe !== 'M') return false
  if (td.regleGenre === 'Féminine' && c.sexe !== 'F') return false
  if (td.regleGenre === 'Hérédité' || td.regleGenre === 'Culture') {
    const cult = cultureDef(p.culture, C.config)
    if (cult) {
      if (cult.heredite === 'Masculine' && c.sexe !== 'M') return false
      if (cult.heredite === 'Féminine' && c.sexe !== 'F') return false
    }
  }
  return true
}

// ── Gouverneurs automatiques (marqueur (w), retour Thibaut) ──────────────

/** Gouverneur en poste dans une ville d'un joueur (vivant, metier
 *  « Gouverneur », rattaché à la ville) — null si la ville n'a pas
 *  de gouverneur. */
export function gouverneurDeVille(
  state: GameState, p: Player, ville: string, C: Cfg = cfgOf(state.config),
): Character | null {
  return (state.population[p.n] ?? []).find(
    (c) => c.statut !== 'Décédé' && c.metier === C.p.metierGouverneur && c.ville === ville,
  ) ?? null
}

/** Si une ville sans gouverneur abrite au moins un noble, le noble le
 *  plus âgé devient AUTOMATIQUEMENT gouverneur (retour Thibaut, marqueur
 *  (w) — appelé à chaque fin de tour AVANT le calcul des gains : le
 *  bonus +10 % d'impôts s'applique dès le tour de la nomination). Le
 *  Dirigeant et l'Héritier ne sont jamais choisis (leur metier
 *  commande la succession et ne se remplace pas). */
export function designerGouverneurs(state: GameState, C: Cfg = cfgOf(state.config)): void {
  for (const p of state.players) {
    const pop = state.population[p.n] ?? []
    for (const ville of p.villes) {
      if (gouverneurDeVille(state, p, ville.nom, C)) continue
      const nobles = pop.filter(
        (c) => c.statut !== 'Décédé' && c.ville === ville.nom
          && isNobleDyn(c.dynastie, C)
          && c.metier !== C.p.metierDirigeant && c.metier !== C.p.metierHeritierStr,
      )
      if (nobles.length === 0) continue
      const elu = nobles.reduce((a, b) => (b.age > a.age ? b : a))
      elu.metier = C.p.metierGouverneur
      state.log.push({
        turn: state.turn + 1, type: 'Métier', joueur: p.n,
        texte: `🏰 ${ville.nom} n'a pas de ${C.p.metierGouverneur} — ${fullName(elu)}, noble le plus âgé de la ville, prend automatiquement la charge (+10 % d'impôts sur la ville).`,
      })
    }
  }
}

// ── Caps de métiers par ville (vagues 1, 3a puis 3b) ───────────────────
//  Vague 3b (rangs & bâtiments de tier 1, arbitrage 2026-10-22) : les
//  caps sont CUMULATIVES — cap d'un métier = BASE DU RANG
//  d'habitation (colonne « Métiers disponibles », ex. Hameau :
//  40 Chasseurs — fiche habitations 2026-10-26, ex-50 —, 2 Gardes,
//  1 Commerçant, 1 Gouverneur) + EMPLACEMENTS
//  des bâtiments ET aménagements présents (Poste de garde : +4 Garde…).
//  Les paramètres capMetierChasseur* sont supprimés (le cas spécial
//  Chasseur disparaît). Un capParVille déclaré au référentiel
//  s'AJOUTE. Les métiers SANS base au rang, sans emplacement et non
//  productifs (Banquier, Troubadour, rôles de cour, Dirigeant/
//  Héritier, métiers personnalisés hors référentiel) restent ∞ :
//  leurs règles propres s'appliquent.

/** Emplacements de `metier` accordés par les bâtiments ET les
 *  aménagements présents dans la ville (vague 3a : aménagements ;
 *  vague 3b 2026-10-22 : les BÂTIMENTS comptent aussi, ex. Poste de
 *  garde +4 Garde — somme des `emplacements` des constructions de la
 *  ville, format référentiel `emplacements: [{ metier, places }]`). */
function emplacementsMetierVille(
  metier: string, ville: City, C: Cfg = cfgOf(),
  ctx?: { state: GameState; joueur: number },
): number {
  let total = 0
  // (Vague tier 3, 2026-11-03 : la boucle BÂTIMENTS passe par
  //  batimentsActifsVille — la règle « le remplacé ne compte plus »
  //  s'étend aux EMPLACEMENTS : la Guilde des marins (+40 Commerçant)
  //  neutralise les 24 du Complexe d'exploitation maritime qu'elle
  //  remplace (cap 40, pas 64), l'Ecole supérieure les places de
  //  l'Ecole intermédiaire. Les AMÉNAGEMENTS restent hors remplacement.)
  for (const nom of [...batimentsActifsVille(ville, C), ...(ville.amenagements ?? [])]) {
    const ref = constructionRef(nom, C.config)
    if (!ref) continue
    // (2026-11-02, paramètre `cotier` : bâtiment CÔTIER — ses
    //  emplacements ne comptent que si la ville a une proximité
    //  (toute proximité autre que « Plaine » — villeCotiere,
    //  geographie.ts) ; hors proximité le bâtiment reste affiché
    //  mais n'ouvre aucun poste. Donnée du référentiel (Ponton),
    //  plus de nom codé en dur.)
    if (estCotiereRef(ref) && !villeCotiere(ville)) continue
    for (const e of emplacementsConstructionRef(ref, C.config)) {
      if (e.metier === metier) total += e.places
    }
  }
  // Sous-vague 3b (2026-10-24, arbitrage Thibaut) : les routes
  //  commerciales dissociées ouvrent aussi des emplacements (cf.
  //  emplacementsRoutesVille) — ctx optionnel car les cités libres
  //  sont hors du champ des caps et certains appelants n'ont pas le
  //  state sous la main.
  // (Refonte 12 lois, 2026-10-29, Déisme « Monuments pieux » : +N
  //  places de Scientifique par BÂTIMENT DE FACTION de la ville,
  //  si la VILLE est de culture Déisme. Les « bâtiments de faction »
  //  du classeur n'existent plus comme donnée depuis le 2026-10-19 :
  //  l'ancienne loi (crédit de +4 Science à la construction, retirée
  //  avec la refonte) est REMPLACÉE/HISTORISÉE par cet emplacement.
  //  REMPLACÉ le 2026-10-29 bis (retour arbitre Thibaut : « les
  //  bâtiments de faction vont revenir — laisse le Monuments pieux
  //  sur eux ») : la loi ne compte plus TOUS les bâtiments mais les
  //  seuls bâtiments de faction — marqueur `batimentDeFaction` du
  //  référentiel, aucune entrée ne le porte aujourd'hui, la loi
  //  DORT à 0 emplacement jusqu'à leur retour.)
  if (metier === 'Scientifique') {
    const n = cultureDef(ville.culture, C.config)?.scientifiqueParBatiment ?? 0
    if (n) total += n * (ville.batiments ?? []).filter(
      (b) => constructionRef(b, C.config)?.batimentDeFaction === true,
    ).length
  }
  if (ctx) total += emplacementsRoutesVille(metier, ctx.state, ctx.joueur, ville.nom, C)
  // (Effets de peuple du JOUEUR, arbitrage Thibaut 2026-11-16 « Or
  //  des mines » : la fiche effetsPeuple du peuple du joueur ouvre
  //  des emplacements PAR AMÉNAGEMENT PRÉSENT dans la ville (+1
  //  Commerçant par carrière/mine des Khazhags Nains). Sans ctx
  //  (cités libres, appels sans état) : aucun effet.)
  if (ctx) {
    const pj = ctx.state.players.find((q) => q.n === ctx.joueur)
    for (const epa of peupleEffetDef(pj?.peuple ?? '', C.config)?.emplacementsParAmenagement ?? []) {
      if (epa.metier !== metier) continue
      total += epa.places * (ville.amenagements ?? [])
        .filter((a) => epa.amenagements.includes(a)).length
    }
  }
  // (Talents de peuple LAURIERS, arbitrage Thibaut 2026-11-16
  //  « Routes de l'entrefer » : un talent actif (Économique) ouvre
  //  des emplacements PAR ROUTE SORTANTE du joueur, dans la ville
  //  d'ORIGINE de la route. Porté par le peuple du JOUEUR.)
  if (ctx) {
    const pj = ctx.state.players.find((q) => q.n === ctx.joueur)
    const nbRoutes = (ctx.state.routesCommerce ?? []).filter(
      (r) => !('marchandId' in r) && r.joueur === ctx.joueur && r.villeOrigine === ville.nom,
    ).length
    if (nbRoutes > 0) {
      for (const t of talentsActifs(pj, C)) {
        for (const e of t.emplacementsParRoute ?? []) {
          if (e.metier === metier) total += e.places * nbRoutes
        }
      }
    }
    // (Fiche PEAUX VERTES, arbitrage Thibaut 2026-11-18 — deux
    //  canaux de talents « emplacements », portés par le peuple du
    //  JOUEUR : emplacementsParBatiment (+2 Garde PAR Autel Eud
    //  Guer construit dans la ville, Diplomatique III) et
    //  emplacementsParRangHabitation (+5 Chasseurs PAR RANG de
    //  l'habitation, Démographique I, × rangNiveau).)
    for (const t of talentsActifs(pj, C)) {
      for (const eb of t.emplacementsParBatiment ?? []) {
        if (eb.metier !== metier) continue
        total += eb.places * (ville.batiments ?? []).filter((b) => b === eb.batiment).length
      }
      for (const er of t.emplacementsParRangHabitation ?? []) {
        if (er.metier !== metier) continue
        total += er.places * rangNiveau(ville, C)
      }
    }
    // (Fiche Légions d'Outre-Tombe 2026-12-02 : les emplacements de
    //  la CAPITALE — le peuple du joueur (Vénérer Yehudiah : +1
    //  Scientifique) et le talent Sagesse des stèles (+1
    //  Scientifique PAR Cimetière bâti) n'ouvrent des places QUE
    //  dans la capitale du joueur, quelle que soit la ville où les
    //  Cimetières sont bâtis. Hors capitale : aucun effet.)
    if (pj && capitaleDe(pj)?.nom === ville.nom) {
      for (const ec of peupleEffetDef(pj?.peuple ?? '', C.config)?.emplacementsMetierCapitale ?? []) {
        if (ec.metier !== metier) continue
        total += ec.places
      }
      for (const t of talentsActifs(pj, C)) {
        for (const eb of t.emplacementsParBatimentCapitale ?? []) {
          if (eb.metier !== metier) continue
          total += eb.places * pj.villes.reduce(
            (n, v) => n + (v.batiments ?? []).filter((b) => b === eb.batiment).length, 0)
        }
      }
    }
  }
  return total
}

/** Emplacements de `metier` ouverts par les routes commerciales
 *  dissociées (sous-vague 3b, 2026-10-24, arbitrage Thibaut) dans la
 *  ville `villeNom` du joueur `joueur` : uniquement les emplacements
 *  du métier copié dans l'aménagement visé par chaque route
 *  SORTANTE (la copie vit dans la ville d'ORIGINE —
 *  engine/commerce.ts, effetsRouteProprietaire). Les routes
 *  ENTRANTES n'ouvrent plus RIEN côté cible : le +1 Marchand par
 *  route (chaque côté), ajouté par la sous-vague 3b, a été RETIRÉ le
 *  2026-10-24 avec le métier de Marchand lui-même (arbitrage Thibaut
 *  : « supprime carrément le métier de marchand ») ; une route vers
 *  une cité libre octroie désormais +1 émissaire (citesLibres.ts,
 *  emissairesEffectifsCite). Lecture INLINE de state.routesCommerce,
 *  sans import de commerce.ts (anti-cycle). Les vieilles routes du
 *  modèle « marchand titulaire » (champ marchandId, retiré du
 *  modèle le 2026-10-24) ne comptent PAS. */
function emplacementsRoutesVille(
  metier: string, state: GameState, joueur: number, villeNom: string, C: Cfg,
): number {
  const routes = state.routesCommerce ?? []
  if (routes.length === 0) return 0
  let total = 0
  for (const r of routes) {
    if ('marchandId' in r) continue
    if (r.joueur === joueur && r.villeOrigine === villeNom) {
      const ref = r.amenagement ? constructionRef(r.amenagement, C.config) : null
      if (ref) {
        for (const e of emplacementsConstructionRef(ref, C.config)) {
          if (e.metier === metier) total += e.places
        }
      }
    }
  }
  return total
}

export function capMetierVille(
  metier: string | null, ville: City, C: Cfg = cfgOf(),
  ctx?: { state: GameState; joueur: number },
): number {
  if (!metier) return Number.POSITIVE_INFINITY
  const empl = emplacementsMetierVille(metier, ville, C, ctx)
  const td = metierDef(metier, C.config)
  // (Dogme de la Patrie, 2026-10-30 : +v métiers de GARDE dans les
  //  habitations de la culture porteuse (effet gardeParHabitation,
  //  défaut +2) — loi de VILLE (culture majoritaire de la cité) :
  //  la cap de Garde d'une ville dont la CULTURE a pris le dogme
  //  monte, au bénéfice de qui y vit. CUMULÉE aux bases du rang
  //  et aux emplacements des constructions, même règle additive
  //  que la vague 3b. Ajoutée aux DEUX branches de cap FINIE ;
  //  sans ctx (appel sans état) le dogme n'est pas consulté.)
  const dogmeGarde = metier === C.p.metierGarde && ctx?.state
    ? effetsDogmeCulture(ctx.state, ville.culture, 'gardeParHabitation', C)
    : 0
  if (td?.capParVille !== undefined) return td.capParVille + empl + dogmeGarde
  // Vague 3b : cap CUMULATIVE = base du RANG d'habitation
  //  (« Métiers disponibles » du rang — Hameau : 40 Chasseurs,
  //  2 Gardes, 1 Commerçant, 1 Gouverneur…) + emplacements des
  //  bâtiments/aménagements.
  const base = metiersDisponiblesRang(ville, C)[metier] ?? 0
  // Métier de production (gain par tour) : plafonné même sans base
  //  au rang — cap = base + emplacements (sans les deux, cap 0 :
  //  arbitrage 3a assumé).
  const productif = !!td && ((td.ressource1 !== '' && td.valeur1 !== 0) || (td.ressource2 !== '' && td.valeur2 !== 0))
  if (productif || base > 0 || empl > 0 || dogmeGarde > 0) return base + empl + dogmeGarde
  // Rôles de cour, armée, Banquier, Troubadour, Dirigeant/Héritier
  //  et métiers personnalisés hors référentiel : non plafonnés ici.
  return Number.POSITIVE_INFINITY
}

/** Métiers plafonnés (cap FINIE) d'une ville, dans l'ordre de
 *  PRIORISATION (référentiel, Chasseur en dernier — arbitrage
 *  Thibaut 2026-10-22 : « n'importe quel métier → Chasseur → sans
 *  métier »), avec leurs places libres (cap − en poste, vivants
 *  seulement). */
function postesLibresVille(
  vivants: Character[], ville: City, C: Cfg,
  ctx?: { state: GameState; joueur: number },
): Array<{ metier: string; libres: number }> {
  const enPoste: Record<string, number> = {}
  for (const c of vivants) {
    if (c.metier) enPoste[c.metier] = (enPoste[c.metier] ?? 0) + 1
  }
  const plafonnes: string[] = []
  for (const t of C.metiers) {
    // Vague 3b : la réaffectation automatique ne touche PAS aux
    //  postes nobles (Gouverneur — élu/nommé selon ses propres
    //  règles), ni aux métiers à attribution Armée / Succession /
    //  Ville (Professeur : nomination par les écoles) — sinon elle
    //  créerait des Gouverneurs roturiers ou invaliderait des
    //  nominations automatiques. Ces postes restent plafonnés (le
    //  surnombre s'applique), mais jamais ATTRIBUÉS ici.
    if (t.nobleSeul || t.attribution === 'Armée' || t.attribution === 'Succession' || t.attribution === 'Ville') continue
    if (Number.isFinite(capMetierVille(t.metier, ville, C, ctx))) plafonnes.push(t.metier)
  }
  // priorisation : le Chasseur passe en dernier (poste de repli — arbitrage 2026-10-22)
  plafonnes.sort((a, b) => (a === C.p.metierChasseur ? 1 : 0) - (b === C.p.metierChasseur ? 1 : 0))
  return plafonnes.map((m) => ({
    metier: m,
    libres: Math.max(0, Math.floor(capMetierVille(m, ville, C, ctx)) - (enPoste[m] ?? 0)),
  }))
}

/** Premier poste libre pour un habitant (priorisation : métier autre
 *  que Chasseur d'abord, ordre du référentiel ; null = aucun).
 *  vivantsParVille (vague scalabilité) : partition des vivants du
 *  joueur précalculée par l'appelant — évite de refiltrer TOUTE la
 *  population par habitant venant à l'âge adulte. Le filtre sur le
 *  statut reste joué à l'appel (morts plus tôt dans le tour exclus) :
 *  sémantique identique. */
function premierPosteLibre(
  state: GameState, p: Player, ville: City, C: Cfg,
  vivantsParVille?: Map<string, Character[]>,
): string | null {
  const vivants = vivantsParVille
    ? (vivantsParVille.get(ville.nom) ?? []).filter((c) => c.statut !== 'Décédé')
    : (state.population[p.n] ?? []).filter((c) => c.statut !== 'Décédé' && c.ville === ville.nom)
  const postes = postesLibresVille(vivants, ville, C, { state, joueur: p.n })
  const premier = postes.find((x) => x.libres > 0)
  return premier ? premier.metier : null
}

interface OccupationMetier {
  /** Métier concerné — null = ligne neutre (Sans-emploi, ou
   *  Enfants quand enfants = true). */
  metier: string | null
  /** Occupants VIVANTS en poste (les Décédés ne comptent pas). */
  enPoste: number
  /** Capacité de la ville pour ce métier (capMetierVille) —
   *  Infinity = illimité (ou cité libre : hors champ des caps). */
  cap: number
  /** Ligne neutre ENFANTS (retour Thibaut 2026-10-28) : vivants
   *  d'âge < adultAge sans métier — pas des chômeurs ; ils
   *  deviennent Sans-emploi à l'âge adulte (assignAdultMetier
   *  leur attribue alors un poste si une place est libre). */
  enfants?: boolean
}

/** Vue « métiers et places par ville » (vague 2 UI, rework habitants
 *  2026-10-20) : pour les habitants d'une ville, une ligne par métier
 *  OCCUPÉ ou PLAFONNÉ (cap finie — ex. Chasseur), dans l'ordre du
 *  référentiel ; les métiers personnalisés hors référentiel
 *  (anciennes sauvegardes) sont conservés en fin de liste ; la ligne
 *  « Sans-emploi » (neutre : impôt nul, aucun effet) est TOUJOURS
 *  présente, en dernière position — elle ne compte que les ADULTES
 *  sans métier (retour Thibaut 2026-10-28 : les ENFANTS d'âge <
 *  adultAge forment une ligne « Enfants » à part, juste avant,
 *  uniquement s'il y en a ; un enfant porteur d'un métier affecté
 *  manuellement reste compté dans sa ligne de métier).
 *  ville = null (cité libre) → toutes les caps sont infinies. */
export function occupationsMetierVille(
  habitants: Character[], ville: City | null, C: Cfg = cfgOf(),
  ctx?: { state: GameState; joueur: number },
): OccupationMetier[] {
  const vivants = habitants.filter((c) => c.statut !== 'Décédé')
  const par: Record<string, number> = {}
  let sans = 0
  let enfants = 0
  for (const c of vivants) {
    if (c.metier) par[c.metier] = (par[c.metier] ?? 0) + 1
    else if (c.age < C.p.adultAge) enfants++
    else sans++
  }
  const lignes: OccupationMetier[] = []
  const ajoute = (m: string) => lignes.push({
    metier: m, enPoste: par[m] ?? 0,
    cap: ville ? capMetierVille(m, ville, C, ctx) : Number.POSITIVE_INFINITY,
  })
  for (const m of C.metiers) {
    const cap = ville ? capMetierVille(m.metier, ville, C, ctx) : Number.POSITIVE_INFINITY
    if ((par[m.metier] ?? 0) > 0 || Number.isFinite(cap)) ajoute(m.metier)
  }
  for (const m of Object.keys(par)) {
    if (!C.metiers.some((x) => x.metier === m)) ajoute(m)
  }
  // (Retour Thibaut 2026-10-28 : les enfants ne sont pas des
  //  sans-emplois — ligne « Enfants » à part, AVANT le Sans-emploi
  //  qui clôt toujours la liste, et uniquement s'il y en a.)
  if (enfants > 0) {
    lignes.push({ metier: null, enPoste: enfants, cap: Number.POSITIVE_INFINITY, enfants: true })
  }
  lignes.push({ metier: null, enPoste: sans, cap: Number.POSITIVE_INFINITY })
  return lignes
}

/** Réaffectation des postes plafonnés, par joueur et par ville
 *  (vague 1 puis 3a, étape 2ter — AVANT le calcul des gains) :
 *  · SURNOMBRE (cap baissée, aménagement perdu…) : les PLUS ÂGÉS
 *    perdent leur poste en premier (passage Sans-emploi — rôle
 *    neutre : impôt nul, aucun effet) ;
 *  · PLACES LIBRES (arbitrage Thibaut 2026-10-22) : ordre de prise
 *    de poste « n'importe quel métier → Chasseur → sans métier ».
 *    Les Sans-emploi ADULTES prennent un poste, les plus âgés
 *    d'abord (jamais les enfants), en priorisant un métier AUTRE
 *    QUE Chasseur (ordre du référentiel) ; et les CHASSEURS en
 *    poste CHANGENT de métier dès qu'un poste AUTRE est disponible
 *    (même priorisation, même ordre d'âge) — le Chasseur n'est
 *    jamais qu'un poste de repli ; sans place, l'habitant reste
 *    Sans-emploi.
 *  Les cités libres ne passent PAS ici (hors du champ des caps). */
// (RÉORDONNANCEMENT DES TOURS, arbitrage Thibaut 2026-11-11 : la
//  réaffectation est DÉCOUPÉE en deux phases —
//  · purgerMetiersSurnombre : purge des métiers retirés + surnombre,
//    AVANT le calcul des gains (un métier en surnombre ne produit
//    JAMAIS — arbitre : « les métiers en surnombre ne produisent
//    plus ») ;
//  · attribuerPlacesLibres : prise des postes libres, APRÈS le
//    moteur de population (morts/départs/naissances) — les
//    réattributions se font en fin de tour : un poste libéré par
//    un décès est repris DANS LE MÊME TOUR (le nouveau titulaire
//    produit au tour suivant).
//  reaffecterMetiers (les deux phases d'affilée) reste exporté pour
//  les tests et les usages hors tour.)
export function reaffecterMetiers(state: GameState, C: Cfg = cfgOf(state.config)): void {
  purgerMetiersSurnombre(state, C)
  attribuerPlacesLibres(state, C)
}

/** Phase 1 — purge des métiers retirés du référentiel + surnombre
 *  (les plus âgés sortent). AVANT le calcul des gains. */
export function purgerMetiersSurnombre(state: GameState, C: Cfg = cfgOf(state.config)): void {
  for (const p of state.players) {
    const pop = state.population[p.n] ?? []
    // Vague scalabilité (arbitrage Thibaut) : partition des vivants
    //  par ville UNE fois par joueur (O(pop)) — l'ancien filtre par
    //  ville coûtait O(pop × villes). Ordre intra-bucket préservé :
    //  le tri stable par âge des candidats donne le même résultat.
    const vivantsParVille = new Map<string, Character[]>()
    for (const c of pop) {
      if (c.statut === 'Décédé') continue
      const l = vivantsParVille.get(c.ville)
      if (l) l.push(c)
      else vivantsParVille.set(c.ville, [c])
    }
    for (const ville of p.villes) {
      const vivants = vivantsParVille.get(ville.nom) ?? []
      // 0. purge des métiers RETIRÉS du référentiel (2026-10-24,
      //    arbitrage Thibaut : « supprime carrément le métier de
      //    marchand ») : le Marchand n'existe plus — ses porteurs des
      //    parties en cours perdent le titre (passage Sans-emploi),
      //    AVANT le surnombre ; la passe places libres ci-dessous
      //    leur redonne un poste aux places disponibles. Garde « si
      //    le métier n'est plus dans C.metiers » : une config future
      //    qui le réintroduirait ne serait pas purgée.
      if (!C.metiers.some((t) => t.metier === 'Marchand')) {
        const exMarchands = vivants.filter((c) => c.metier === 'Marchand')
        if (exMarchands.length > 0) {
          for (const c of exMarchands) c.metier = null
          state.log.push({
            turn: state.turn + 1, type: 'Métier', joueur: p.n,
            texte: `${ville.nom} : le métier de Marchand a été retiré du jeu — ${exMarchands.length} habitant(s) perd(ent) le titre (sans emploi, puis reprise d'un poste aux places libres).`,
          })
        }
      }
      // 1. surnombre : par métier plafonné, les plus âgés sortent.
      //    Sous-vague 3b (2026-10-24, arbitrage Thibaut) : les routes
      //    commerciales dissociées ne portent PLUS de marchand
      //    titulaire — l'ancienne exemption « tientRoute » (un
      //    marchand qui tient une route n'est jamais en surnombre)
      //    est retirée ; les emplacements ouverts par les routes
      //    (copie d'aménagement à l'origine) sont portés par le cap
      //    lui-même (ctx routes ci-dessous).
      const enPoste: Record<string, Character[]> = {}
      for (const c of vivants) {
        if (!c.metier) continue
        ;(enPoste[c.metier] ?? (enPoste[c.metier] = [])).push(c)
      }
      for (const t of C.metiers) {
        const cap = capMetierVille(t.metier, ville, C, { state, joueur: p.n })
        if (!Number.isFinite(cap)) continue
        const occupants = enPoste[t.metier] ?? []
        if (occupants.length <= Math.floor(cap)) continue
        const perdants = [...occupants].sort((x, y) => y.age - x.age)
          .slice(0, occupants.length - Math.floor(cap))
        for (const c of perdants) c.metier = null
        state.log.push({
          turn: state.turn + 1, type: 'Métier', joueur: p.n,
          texte: `${ville.nom} : capacité de ${t.metier.toLowerCase()}(s) atteinte (${Math.floor(cap)}) — ${perdants.length} habitant(s) (les plus âgés) passe(nt) sans emploi.`,
        })
      }
    }
  }
}

/** Phase 2 — prise des postes libres (sans-emploi et Chasseurs de
 *  repli), APRÈS le moteur de population : les réattributions de
 *  fin de tour. Un poste libéré par un décès du tour est repris
 *  DANS LE MÊME TOUR (arbitrage Thibaut 2026-11-11 : « si un
 *  gouverneur — ou tout autre métier — meurt, il est remplacé dans
 *  le même tour ») ; le nouveau titulaire produit au tour suivant. */
export function attribuerPlacesLibres(state: GameState, C: Cfg = cfgOf(state.config)): void {
  for (const p of state.players) {
    const pop = state.population[p.n] ?? []
    const vivantsParVille = new Map<string, Character[]>()
    for (const c of pop) {
      if (c.statut === 'Décédé') continue
      const l = vivantsParVille.get(c.ville)
      if (l) l.push(c)
      else vivantsParVille.set(c.ville, [c])
    }
    for (const ville of p.villes) {
      const vivants = vivantsParVille.get(ville.nom) ?? []
      // 2. places libres (arbitrage Thibaut 2026-10-22) : ordre de
      //    prise de poste « n'importe quel métier → Chasseur → sans
      //    métier ». Candidats : les Sans-emploi ADULTES ET les
      //    CHASSEURS en poste (un Chasseur CHANGE de métier dès qu'un
      //    poste AUTRE que Chasseur est disponible — le Chasseur
      //    n'est jamais qu'un poste de repli), les plus âgés d'abord
      //    (jamais les enfants).
      const attribues = new Map<string, number>()
      const changements = new Map<string, number>()
      const candidats = vivants
        .filter((c) => (!c.metier && c.age >= C.p.adultAge) || c.metier === C.p.metierChasseur)
        .sort((a, b) => b.age - a.age)
      if (candidats.length > 0) {
        // postes recalculés APRÈS le surnombre (les perdants ci-dessus
        //  sont déjà Sans-emploi et ne comptent plus comme en poste)
        const postes = postesLibresVille(vivants, ville, C, { state, joueur: p.n })
        for (const c of candidats) {
          const etaitChasseur = c.metier === C.p.metierChasseur
          // un Chasseur ne « prend » pas son propre poste : il ne
          //  bouge que vers un métier AUTRE (s'il ne reste que des
          //  postes de Chasseur, il reste Chasseur — sans consommer
          //  de place) ; les autres candidats les prennent.
          const poste = postes.find((x) => x.libres > 0
            && (!etaitChasseur || x.metier !== C.p.metierChasseur))
          if (!poste) { if (etaitChasseur) continue; else break }
          c.metier = poste.metier
          poste.libres -= 1
          if (etaitChasseur) {
            // son poste de Chasseur se libère — disponible pour les
            //  candidats suivants (le cap n'est pas concerné : il
            //  repart du nombre d'occupants au prochain tour).
            const pChasseur = postes.find((x) => x.metier === C.p.metierChasseur)
            if (pChasseur) pChasseur.libres += 1
            changements.set(poste.metier, (changements.get(poste.metier) ?? 0) + 1)
          } else {
            attribues.set(poste.metier, (attribues.get(poste.metier) ?? 0) + 1)
          }
        }
      }
      if (attribues.size > 0) {
        const textePostes = [...attribues.entries()].map(([m, n]) => `${n} ${m.toLowerCase()}(s)`).join(', ')
        state.log.push({
          turn: state.turn + 1, type: 'Métier', joueur: p.n,
          texte: `${ville.nom} : ${[...attribues.values()].reduce((x, y) => x + y, 0)} sans-emploi(s) pren(nen)t un poste (places disponibles) — ${textePostes}.`,
        })
      }
      if (changements.size > 0) {
        const textePostes = [...changements.entries()].map(([m, n]) => `${n} ${m.toLowerCase()}(s)`).join(', ')
        state.log.push({
          turn: state.turn + 1, type: 'Métier', joueur: p.n,
          texte: `${ville.nom} : ${[...changements.values()].reduce((x, y) => x + y, 0)} chasseur(s) change(nt) de métier (places disponibles) — ${textePostes} ; le Chasseur n est jamais qu un poste de repli.`,
        })
      }
    }
  }
}
