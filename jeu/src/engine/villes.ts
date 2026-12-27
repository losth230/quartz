// ══════════════════════════════════════════════════════════════════════
//  VILLES — SUPPRESSION ET TRANSFERT ENTRE JOUEURS
//  Retours Thibaut (2026-10-14) : chaque ville de la page « Pays »
//  peut être SUPPRIMÉE (détruite / retirée de la partie) ou
//  TRANSFÉRÉE à un autre joueur (capture, vente, cadeau).
//  · supprimerVille : retire la ville du joueur ; sa population
//    CLASSIQUE (roturiers inscrits dans cette ville) est SUPPRIMÉE
//    avec elle, fiches effacées (arbitrage Thibaut 2026-10-21) ;
//    seule la COUR (nobles) reste inscrite auprès de son joueur
//    (l'arbitre la reloge ensuite). Si la ville était la
//    capitale, la première ville restante devient capitale (règle
//    générale : capitaleDe = ville nommée « Capitale », sinon la 1re).
//  · transfererVille : déplace la ville ET sa population « classique »
//    (vivants et décédés inscrits dans cette ville) vers le joueur
//    cible : ils produisent désormais pour lui (gains d'habitants par
//    metiers × taxes) et y sont éditables dans son onglet Population.
//    La COUR du joueur (nobles — tableau « La cour » de l'onglet
//    Population) reste auprès de lui : un noble ne change de joueur
//    que s'il est explicitement DONNÉ (donnerPersonnage, cour.ts —
//    retour Thibaut 2026-10-14). Les nobles restés derrière sont
//    ré-ancrés sur la première ville restante du joueur. Si le joueur
//    cible possède déjà une ville du même nom, la ville transférée est
//    RENOMMÉE automatiquement (ex. « Capitale 2 ») pour que ses
//    habitants restent rattachables sans ambiguïté.
// ══════════════════════════════════════════════════════════════════════

import type { Character, City, GameState, Player } from './types'
import { stockRang } from './domiciles'
import { cfgOf, type Cfg } from './gameData'
import { isNobleDyn, perteDemenagement } from './shared'
// (M6 2026-10-19) : productionTourismeBatiment n'est plus importé ici —
//  le transfert de ville passe par resynchroniserTourisme (stock =
//  production courante), plus de crédit « statique » manuel.
import { resynchroniserTourisme } from './regimes'
export { villeCotiere } from './geographie'

/** MARQUEUR (a) — garde-fou ANCIENNES SAUVEGARDES / états distants : complète
 *  les tableaux et dictionnaires indispensables au moteur et au rendu.
 *  · une ville sans `batiments` faisait crasher moteur ET rendu
 *    (« ville.batiments is not iterable » → page Pays toute blanche) ;
 *  · un état sans `history` faisait crasher le récap du dernier tour
 *    (rendu) ET le fin de tour (snapshotRessources → .push).
 *  Appelé à CHAQUE ingestion d'un état dans l'application (chargement
 *  local, salon rejoint, mise à jour realtime, import JSON).
 *  Idempotent, ne touche à rien d'autre. */
export function normaliserEtat(state: GameState): void {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('normaliserEtat : état objet attendu')
  }
  const tableau = <T>(valeur: T | undefined, chemin: string): T[] => {
    if (valeur === undefined) return []
    if (!Array.isArray(valeur)) throw new Error(`normaliserEtat : ${chemin} doit être un tableau`)
    return valeur
  }
  const C = cfgOf(state.config)
  state.history = tableau(state.history, 'history')
  state.log = tableau(state.log, 'log')
  state.routesCommerce = tableau(state.routesCommerce, 'routesCommerce')
  state.citesLibres = tableau(state.citesLibres, 'citesLibres')
  if (state.dogmesBonus !== undefined) {
    state.dogmesBonus = tableau(state.dogmesBonus, 'dogmesBonus')
  }
  // (Dogmes de culture, 2026-10-30 : champ optionnel des états,
  //  complété pour les sauvegardes antérieures au 30/10 — même
  //  contrat que routesCommerce/citesLibres. NB : l'arbitrage A1
  //  du 30/10 (PAS de complétion de p.armees) ne concerne que les
  //  sauvegardes ANTÉRIEURES AUX ARMÉES, déclarées obsolètes ; les
  //  champs ajoutés à partir de cette date suivent le contrat
  //  historique « tableaux manquants = crash moteur ET rendu ».)
  state.dogmes = tableau(state.dogmes, 'dogmes')
  if (state.population === undefined) state.population = {}
  else if (state.population === null || typeof state.population !== 'object' || Array.isArray(state.population)) {
    throw new Error('normaliserEtat : population doit être un objet')
  }
  if (!Array.isArray(state.players)) throw new Error('normaliserEtat : players doit être un tableau')
  // (Peuple des habitants, arbitrage Thibaut 2026-11-16 : champ
  //  optionnel — les habitants des sauvegardes antérieures sont
  //  rattrapés au peuple de leur PORTEUR (pour une cité libre : le
  //  peuple de la cité s'il existe, sinon AUCUN — pas de peuple, pas
  //  d'effet). Idempotent.)
  for (const p of state.players) {
    if (!p || typeof p !== 'object') throw new Error('normaliserEtat : joueur invalide')
    const population = state.population[p.n]
    // La population de chaque siège est requise : une clé absente ne doit
    // jamais devenir [] dans une section, cela effacerait silencieusement des
    // habitants si la sauvegarde ou la référence est incomplète.
    if (!Array.isArray(population)) {
      throw new Error(`normaliserEtat : population[${p.n}] doit être un tableau`)
    }
    for (const c of population) {
      if (c.peuple === undefined) c.peuple = p.peuple
    }
  }
  for (const p of state.players) {
    p.villes = tableau(p.villes, `players.${p.n}.villes`)
    for (const v of p.villes) {
      v.batiments = tableau(v.batiments, `ville.${v.nom}.batiments`)
      v.amenagements = tableau(v.amenagements, `ville.${v.nom}.amenagements`)
      v.autres = tableau(v.autres, `ville.${v.nom}.autres`)
      // Seul un stock ABSENT est recréé ; un stock présent invalide est refusé.
      v.domiciles = v.domiciles === undefined
        ? stockRang(v.type ?? 'Ville', v.rang ?? 'Hameau', C)
        : tableau(v.domiciles, `ville.${v.nom}.domiciles`)
    }
  }
}

/** Supprime la i-ème ville d'un joueur (bouton « Supprimer la ville »,
 *  confirmation côté interface). Arbitrage Thibaut (2026-10-21) : la
 *  population CLASSIQUE de la ville (roturiers, vivants ET décédés)
 *  est SUPPRIMÉE avec elle — fiches définitivement effacées, aucune
 *  trace. Seule la COUR (nobles) reste inscrite auprès de son joueur
 *  (un noble ne quitte jamais son porteur autrement que par don
 *  explicite) ; son champ « ville » est laissé tel quel, l'arbitre
 *  reloge la cour quand le joueur refonde une ville. Retourne le nom
 *  de la ville supprimée (null = introuvable). */
export function supprimerVille(state: GameState, p: Player, idx: number): string | null {
  const C = cfgOf(state.config)
  const ville = p.villes[idx]
  if (!ville) return null
  // Tourisme (retour Thibaut 2026-10-16) : la production de la ville
  //  disparaît — le stock est recalculé = production courante.
  resynchroniserTourisme(state, p, `ville « ${ville.nom} » supprimée`)
  p.villes.splice(idx, 1)
  // Arbitrage Thibaut (2026-10-21) : la pop classique de la ville
  //  supprimée disparaît AVEC elle (suppression DÉFINITIVE, vivants et
  //  décédés) ; la cour (nobles) reste inscrite.
  const pop = state.population[p.n] ?? []
  const supprimes = new Set(pop.filter((c) => c.ville === ville.nom && !isNobleDyn(c.dynastie, C)))
  if (supprimes.size) {
    state.population[p.n] = pop.filter((c) => !supprimes.has(c))
  }
  state.log.push({
    turn: state.turn, type: 'Système', joueur: p.n,
    texte: `🗑 ${ville.nom} n'est plus une ville de ${p.nom} (supprimée) — ${supprimes.size} fiche(s) de population classique effacée(s) avec elle ; la cour (nobles) reste inscrite (l'arbitre la reloge).`,
  })
  return ville.nom
}

/** Transfère la i-ème ville d'un joueur à un autre joueur (capture,
 *  vente, cadeau). La ville ET sa population « classique » (vivants et
 *  décédés inscrits dans la ville) changent de propriétaire : ils
 *  produisent désormais pour le joueur cible. La COUR (nobles du
 *  joueur) reste auprès de lui, ré-ancrée sur sa première ville
 *  restante. Retourne true si le transfert a eu lieu. */
export function transfererVille(
  state: GameState, p: Player, idx: number, cible: Player,
): boolean {
  const C = cfgOf(state.config)
  const ville = p.villes[idx]
  if (!ville || cible.n === p.n) return false
  // M6 (audit 2026-10-19, unification) : Tourisme = stock recalculé sur
  //  la production courante (retour Thibaut 2026-10-16) — CHAQUE côté est
  //  resynchronisé APRÈS le déplacement (le donneur sans la ville, le
  //  receveur avec). L'ancien crédit « statique » manuel par bâtiment
  //  (posé AVANT le push de la ville) approximait la production sans
  //  les canaux flux (banque/commerce) et était écrasé au resync du
  //  tour suivant — incohérence transitoire supprimée.
  p.villes.splice(idx, 1)
  resynchroniserTourisme(state, p, `ville « ${ville.nom} » transférée à ${cible.nom}`)
  cible.villes.push(ville)
  resynchroniserTourisme(state, cible, `ville « ${ville.nom} » reçue de ${p.nom}`)
  // Les habitants « classiques » de la ville suivent (vivants ET
  //  décédés, pour l'arbre généalogique) ; la cour (nobles) reste
  //  auprès de son joueur — on ne déplace un noble que sur DON
  //  explicite (donnerPersonnage, engine/cour.ts).
  const ancienNom = ville.nom
  const popSrc = state.population[p.n] ?? []
  const restants: Character[] = []
  const deplaces: Character[] = []
  const courRestee: Character[] = []
  for (const c of popSrc) {
    if (c.ville !== ancienNom) restants.push(c)
    else if (isNobleDyn(c.dynastie, C)) {
      // noble de la ville : il RESTE chez son joueur (ré-ancré plus bas)
      courRestee.push(c)
      restants.push(c)
    } else deplaces.push(c)
  }
  // Collision de nom chez le nouveau propriétaire (ex. deux « Capitale ») :
  //  la ville transférée est renommée pour que ses habitants restent
  //  rattachables sans ambiguïté (filtre « ville », gains par ville…).
  //  M5 (audit 2026-10-19, à garder en tête) : les associations par NOM
  //  de ville (gouverneur, c.ville, filtres de population —
  //  economie.ts/metiers.ts/villes.ts) tiennent parce que ce renommage
  //  AUTOMATIQUE met à jour les habitants en même temps que la ville.
  //  Toute future UI de renommage MANUEL doit répercuter le nom sur
  //  gouverneurs + populations + rattachements, sinon elle casse
  //  gouverneurs et filtres.
  let renommee = ''
  if (cible.villes.some((v) => v !== ville && v.nom === ancienNom)) {
    let i = 2
    while (cible.villes.some((v) => v.nom === `${ancienNom} ${i}`)) i++
    renommee = `${ancienNom} ${i}`
    ville.nom = renommee
    for (const c of deplaces) c.ville = renommee
  }
  // La cour restée derrière est ré-ancrée sur la première ville
  //  restante du joueur (elle continue de produire) ; s'il ne lui
  //  reste aucune ville, le champ « ville » est laissé tel quel
  //  (l'arbitre reloge la cour quand le joueur refonde une ville).
  const refuge = p.villes[0]?.nom
  // Vague 3a (arbitrage 2026-10-21) : la cour change d'habitation →
  //  perte du métier et du domicile (Sans-emploi ; les Gouverneurs
  //  seront re-désignés à la fin du tour). Les roturiers `deplaces`
  //  restent dans LEUR ville (transfert de propriété, pas un
  //  déménagement) : ils gardent leur poste.
  // Arbitrage complémentaire (2026-10-21) : un Dirigeant ou Héritier
  //  ne déménage jamais — ré-ancré avec sa cour (sa ville est perdue,
  //  il DOIT suivre) mais il GARDE son titre et son domicile.
  if (refuge) for (const c of courRestee) {
    c.ville = refuge
    perteDemenagement(c, C)
  }
  state.population[p.n] = restants
  state.population[cible.n] = [...(state.population[cible.n] ?? []), ...deplaces]
  state.log.push({
    turn: state.turn, type: 'Système', joueur: cible.n,
    texte: `🗝 ${ancienNom}${renommee ? ` (renommée « ${renommee} »)` : ''} passe de ${p.nom} à ${cible.nom}${deplaces.length ? `, avec ses ${deplaces.length} habitant(s) (production des métiers recalculée pour ${cible.nom})` : ''}${courRestee.length ? ` — la cour de ${p.nom} (${courRestee.length} noble(s)) reste auprès de lui` : ''}.`,
  })
  return true
}

/** Rejouer un transfert de ville au moment de la RÉSOLUTION du tour
 *  (protocole v2 — bug 2026-10-17 : une ville transférée était perdue
 *  à la fin de tour). Le transfert est une mutation INTER-JOUEURS :
 *  il modifie l'état du joueur CIBLE (villes, population), or la
 *  section d'un joueur ne porte que sur lui-même — la section du
 *  receveur, poussée avant le transfert, l'écrasait à la fusion.
 *  Le transfert est donc stocké en ÉVÉNEMENT PARTAGÉ du tour
 *  (type 'transfert_ville') et REJOUÉ ici, APRÈS la fusion des
 *  sections, sur l'état fusionné.
 *
 *  BUG 2026-11-12 (retour Thibaut : « les villes disparaissent lors du
 *  transfert de ville ») : le rejeu cherchait la ville PAR NOM chez le
 *  donneur dans l'état fusionné — or depuis le rafraîchissement de la
 *  section À CHAQUE mutation (store.tsx), la section du DONNEUR
 *  poussée APRÈS le transfert local ne contient PLUS la ville, et
 *  celle du receveur non plus : la ville était introuvable CHEZ
 *  PERSONNE, le rejeu rendait false et la ville DISPARAISSAIT. Le
 *  payload embarque désormais la ville COMPLÈTE (villeObj) et les
 *  fiches des habitants qui suivent (deplaces), capturées par
 *  transfererVillePartage AVANT le transfert local : si la ville
 *  n'est plus chez le donneur, le rejeu la MATÉRIALISE chez le
 *  receveur. Les événements de l'ANCIEN format (sans villeObj)
 *  restent rejouables par le chemin historique tant que la ville
 *  est encore chez le source (rétrocompatibilité du tour en cours).
 */
export interface PayloadTransfertVille {
  ville: string
  src: number
  dst: number
  /** Ville complète au moment du transfert (AVANT renommage de
   *  collision) — matérialisée chez le receveur si le donneur ne
   *  l'a plus à la fusion. Optionnel : ancien format. */
  villeObj?: City
  /** Habitants « classiques » qui suivent la ville (fiches complètes,
   *  AVANT transfert) — ré-insérés chez le receveur si leurs fiches
   *  n'ont survécu dans aucune section. Optionnel : ancien format. */
  deplaces?: Character[]
}

/** Transfère la ville (transfererVille ci-dessus) ET retourne le
 *  payload de l'ÉVÉNEMENT PARTAGÉ 'transfert_ville' à pousser par
 *  l'UI (cp_events) : nom avant renommage + ville complète + fiches
 *  des habitants qui suivent, capturées AVANT la mutation locale.
 *  Retourne null si le transfert a été refusé (rien à pousser). */
export function transfererVillePartage(
  state: GameState, p: Player, idx: number, cible: Player,
): PayloadTransfertVille | null {
  const C = cfgOf(state.config)
  const ville = p.villes[idx]
  if (!ville || cible.n === p.n) return null
  const nomAvant = ville.nom
  const villeObj = structuredClone(ville)
  // Même filtre que transfererVille (roturiers de la ville, vivants
  //  ET décédés ; la cour reste) — fiches capturées AVANT mutation.
  const deplaces = structuredClone(
    (state.population[p.n] ?? []).filter(
      (c) => c.ville === nomAvant && !isNobleDyn(c.dynastie, C),
    ),
  )
  if (!transfererVille(state, p, idx, cible)) return null
  return { ville: nomAvant, src: p.n, dst: cible.n, villeObj, deplaces }
}

/** Rejoue un transfert de ville sur l'état FUSIONNÉ (voir
 *  PayloadTransfertVille) : chemin classique si la ville est encore
 *  chez le source (section du donneur antérieure au transfert —
 *  transfererVille refait alors tout le déplacement), sinon
 *  MATÉRIALISATION depuis le payload (ville + habitants). Idempotent :
 *  déjà rejoué → true sans rien toucher. */
export function rejouerTransfertVille(
  state: GameState,
  payload: PayloadTransfertVille,
): boolean {
  const src = state.players.find((q) => q.n === payload.src)
  const dst = state.players.find((q) => q.n === payload.dst)
  if (!src || !dst) return false
  // La ville a pu être renommée (collision chez le receveur lors du
  //  premier passage) : on la retrouve par nom chez le source.
  const idx = src.villes.findIndex((v) => v.nom === payload.ville)
  if (idx >= 0) return transfererVille(state, src, idx, dst)
  // BUG 2026-11-12 : la ville n'est plus chez le source — la section
  //  du donneur a été poussée APRÈS le transfert local. Sans
  //  villeObj (ancien format), rien à matérialiser : déjà rejouée
  //  (double événement) ou données déjà perdues (tour antérieur).
  if (!payload.villeObj) return false
  // Narrowing : les accès dans un CALLBACK perdent l'affinement de
  //  payload.villeObj (« possibly undefined ») — tout passe par des
  //  consts locales.
  const nomAvant = payload.villeObj.nom
  const ville = structuredClone(payload.villeObj)
  const deplaces = (payload.deplaces ?? []).filter((c) => typeof c?.id === 'string')
  // Idempotence : un habitant qui suit la ville est déjà chez le
  //  receveur → le transfert a déjà été rejoué (ou la fusion des
  //  cités/sections l'a déjà amené) → sans effet. Une ville SANS
  //  habitant n'a pas d'identifiant : on ne DEVINE PAS « déjà
  //  rejoué » sur une collision de nom (le receveur peut avoir une
  //  autre ville homonyme qui est la sienne — deviner perdrait le
  //  transfert légitime) : on MATÉRIALISE avec renommage de
  //  collision, comme transfererVille.
  if (deplaces.some((c) => (state.population[dst.n] ?? []).some((x) => x.id === c.id))) return true
  // Retirer d'éventuels résidus chez le source (défense : fiches
  //  encore dans sa section pré-transfert).
  for (const c of deplaces) {
    const arr = state.population[src.n] ?? []
    const i = arr.findIndex((x) => x.id === c.id)
    if (i >= 0) arr.splice(i, 1)
  }
  // Matérialiser la ville chez le receveur, avec le MÊME renommage de
  //  collision que transfererVille (rattachement des habitants sans
  //  ambiguïté — M5).
  let renommee = ''
  if (dst.villes.some((v) => v.nom === ville.nom)) {
    let i = 2
    while (dst.villes.some((v) => v.nom === `${ville.nom} ${i}`)) i++
    renommee = `${ville.nom} ${i}`
    ville.nom = renommee
  }
  dst.villes.push(ville)
  const fiches = deplaces.map((c) => {
    const f = structuredClone(c)
    if (renommee) f.ville = renommee
    return f
  })
  state.population[dst.n] = [...(state.population[dst.n] ?? []), ...fiches]
  // Le tourisme est un stock resynchronisé sur la production (M6) :
  //  recalculer les deux côtés comme transfererVille.
  resynchroniserTourisme(state, src, `ville « ${nomAvant} » transférée à ${dst.nom} (rejeu)`)
  resynchroniserTourisme(state, dst, `ville « ${ville.nom} » reçue de ${src.nom} (rejeu)`)
  state.log.push({
    turn: state.turn, type: 'Système', joueur: dst.n,
    texte: `🗝 ${nomAvant}${renommee ? ` (renommée « ${renommee} »)` : ''} passe de ${src.nom} à ${dst.nom}${fiches.length ? `, avec ses ${fiches.length} habitant(s)` : ''} — transfert rejoué à la résolution du tour.`,
  })
  return true
}

// ── Proximité des villes (marqueur (y), retour Thibaut 2026-10-15) ──────

/** Bonus de Nourriture par tour de la proximité d'une ville (marqueur
 *  (y)) : « Rivière » → proxRiviereNourriture, « Mer » →
 *  proxMerNourriture, « Plaine » (ou absent) → 0. Crédité
 *  automatiquement à chaque fin de tour (canal « Proximité » du récap
 *  ressources — appliquerBonusProximite appelée par runTurn
 *  dans tour.ts) ; montants
 *  paramétrables dans Paramètres → Formules → Villes. */
export function bonusProximite(ville: City, C: Cfg): number {
  if (ville.proximite === 'Rivière') return C.p.proxRiviereNourriture
  if (ville.proximite === 'Mer') return C.p.proxMerNourriture
  return 0
}

/** Étape moteur (marqueur (y)) : crédite au stock le bonus de
 *  proximité de CHAQUE ville (Rivière +12, Mer +7 Nourriture/tour par
 *  défaut) et retourne les apports par joueur (canal « Proximité » du
 *  récap ressources ; pas de log par tour pour ne pas noyer le
 *  journal). */
export function appliquerBonusProximite(
  state: GameState, C: Cfg = cfgOf(state.config),
): Record<number, Record<string, number>> {
  const out: Record<number, Record<string, number>> = {}
  for (const p of state.players) {
    const gains: Record<string, number> = {}
    for (const v of p.villes) {
      const b = bonusProximite(v, C)
      if (b !== 0) gains['Nourriture'] = (gains['Nourriture'] ?? 0) + b
    }
    for (const [res, v] of Object.entries(gains)) {
      const rs = p.resources[res]
      if (rs) rs.stock += v
    }
    if (Object.keys(gains).length > 0) out[p.n] = gains
  }
  return out
}
