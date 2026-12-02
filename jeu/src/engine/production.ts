// ══════════════════════════════════════════════════════════════════════
//  PRODUCTION PAR TOUR — VUE DÉTAILLÉE PAR CANAL (page « Pays »)
//  Recense l'ensemble des productions par tour d'un joueur :
//    · base (production propre du pays, stockée dans resources[r].prod),
//    · habitants (metiers × taxes — toutes ressources —, moins la
//      consommation — Économie),
//    · bâtiments (production exacte du référentiel, Ville / Château /
//      Capitale),
//    · aménagements (production exacte du référentiel, terrain),
//    · autres (lignes « Autres » des villes : ressource × nombre × bonus),
//    · lois des cultures (lois d'HABITANT des cultures —
//      engine/regimes.ts, paramétrables dans les référentiels ;
//      RETRAIT 2026-10-29, refonte « 8 lois » : les lois de régime
//      ne passent plus par la banque),
//    · vassalité (tribut payé / reçu, paramètre vassalPrelevement).
//  La production affichée est CALCULÉE (non modifiable) : le stock du
//  tour N égale le stock du tour N−1 plus la production par tour.
// ══════════════════════════════════════════════════════════════════════

import type { City, GameState, Player } from './types'
import type { Cfg } from './gameData'
import { calculerGainsPopulation, detailGainsVille } from './economie'
import { effetsBatimentsVille, detailsBatimentsJoueur } from './batiments'
import { effetsAmenagementsVille, effetsNourrEteAmenagementsVille, detailsAmenagementsJoueur } from './amenagements'
import { effetsAutresVille, effetsNourrEteAutresVille, estNourrEte, detailsAutresJoueur } from './autres'
import { loisHabitants, detailLoisHabitants } from './regimes'
import { citesLibresDe, detailCiteLibre } from './citesLibres'
import { bonusProximite } from './villes'
import { effetsCommerceJoueur, detailCommerceJoueur } from './commerce'
import { talentsActifs } from './talentsPeuple'
import { pelerinageJoueur, culturesDimieres, dimeCulture } from './pelerinage'

export interface ProductionDetail {
  /** production de base du pays (stockée dans resources[r].prod) — la
   *  nourriture générale n'est jamais doublée : la nourriture d'été est
   *  une production séparée (canal nourrEte) */
  base: Record<string, number>
  /** gains d'habitants (métiers × taxes — toutes ressources —, − consommation)
   *  × gainsCrediteStock */
  habitants: Record<string, number>
  /** effets automatiques des bâtiments */
  batiments: Record<string, number>
  /** effets des aménagements de terrain (HORS production d'été) */
  amenagements: Record<string, number>
  /** nourriture d'ÉTÉ (ligne « Nourr - été » du classeur : aménagements
   *  Champ/Rizière + lignes « Autres » « Nourr - été ») — créditée au
   *  stock de Nourriture uniquement en été (0 en hiver) */
  nourrEte: Record<string, number>
  /** lignes « Autres » des villes (ressource × nombre × bonus) */
  autres: Record<string, number>
  /** lois d'HABITANT des cultures (engine/regimes.ts) — canal
   *  « Lois des cultures » du récap.
   *  (RETRAIT 2026-10-29, refonte « 8 lois » des régimes : les
   *  lois des régimes ne passent plus par ce canal — la source
   *  'regime' quitte la banque ; la clé regimesCultures est
   *  RENOMMÉE loisCultures.) */
  loisCultures: Record<string, number>
  /** taxes reçues des cités libres sous suzeraineté du joueur
   *  (engine/citesLibres.ts — étape 3decies) */
  citesLibres: Record<string, number>
  /** tribut de vassalité (négatif = payé, positif = reçu) */
  vassalite: Record<string, number>
  /** routes commerciales dissociées (engine/commerce.ts — étape
   *  3terdecies : copie de la production de l'aménagement entier de
   *  la ville ciblée, dans la ville d'origine, saisonnière (u) ; le
   *  bonus d'Or passif marchandOrTour a été retiré le 2026-10-24 —
   *  sous-vague 3b, arbitrage Thibaut) */
  commerce: Record<string, number>
  /** bonus de proximité des villes (marqueur (y) : Rivière +12, Mer
   *  +7 Nourriture/tour par défaut — engine/villes.ts bonusProximite) */
  proximite: Record<string, number>
  /** dîme du pèlerinage (bonus du pontife, arbitrage Thibaut
   *  2026-11-01 — étape 3quindecies du moteur, engine/pelerinage.ts) :
   *  SOLDE NET par ressource, négatif = dîme payée (ses habitations
   *  des cultures ayant un dogme), positif = dîme reçue en tant que
   *  pontife. Comptée dans le total : la production affichée égale
   *  ce qui est réellement crédité au prochain tour. */
  pelerinage: Record<string, number>
  /** (RETRAIT 2026-10-24, suppression du système de progrès : le canal
   *  « Progrès » n'est plus calculé. La clé orpheline `progres` des
   *  vieux historiques est simplement ignorée.) */
  /** Entretien des armées : canal vide (règle du classeur — prix payé
   *  UNE FOIS à la levée, pas d'entretien par tour). */
  armees: Record<string, number>
  /** somme de tous les canaux */
  total: Record<string, number>
}

/** Gains bruts d'habitants d'un joueur, AVANT tribut de vassalité.
 *  calculerGainsPopulation est déterministe (le rng n'est pas consommé). */
function gainsBruts(state: GameState, p: Player): Record<string, number> {
  return calculerGainsPopulation(state, p)
}

/** Production par tour détaillée d'un joueur, canal par canal.
 *  Reflète exactement les étapes du moteur (FinDeTour) : les valeurs
 *  affichées ici sont celles créditées au stock au prochain tour. */
export function productionDetaillee(state: GameState, p: Player, C: Cfg): ProductionDetail {
  const saison: GameState['saison'] = state.saison
  const coefGains = C.p.gainsCrediteStock
  const prelevement = C.p.vassalPrelevement

  // Base : production propre du pays (la nourriture générale n'est
  //  JAMAIS doublée — l'été n'ajoute que la production « Nourr - été »,
  //  à part, ci-dessous).
  const base: Record<string, number> = {}
  for (const [res, rs] of Object.entries(p.resources)) {
    if (rs.prod !== 0) base[res] = rs.prod
  }

  // Habitants : gains propres (avant tribut) × coefficient de crédit
  const habitants: Record<string, number> = {}
  for (const [res, v] of Object.entries(gainsBruts(state, p))) {
    if (v !== 0) habitants[res] = v * coefGains
  }

  // Bâtiments + aménagements (hors été) + autres : effets par tour
  // (non taxés, non prélevés par la vassalité)
  const batiments: Record<string, number> = {}
  const amenagements: Record<string, number> = {}
  const autres: Record<string, number> = {}
  for (const ville of p.villes) {
    for (const [res, v] of Object.entries(effetsBatimentsVille(ville, C))) {
      batiments[res] = (batiments[res] ?? 0) + v
    }
    for (const [res, v] of Object.entries(effetsAmenagementsVille(ville, C.config))) {
      amenagements[res] = (amenagements[res] ?? 0) + v
    }
    for (const [res, v] of Object.entries(effetsAutresVille(ville))) {
      autres[res] = (autres[res] ?? 0) + v
    }
  }

  // Nourr - été : production de NOURRITURE D'ÉTÉ (ligne « Nourr - été »
  //  du classeur) — aménagements d'été (Champ, Rizière) + lignes
  //  « Autres » « Nourr - été ». Créditée au stock UNIQUEMENT en été
  //  (0 en hiver) ; ajoutée à la nourriture générale, jamais doublée.
  const nourrEte: Record<string, number> = {}
  if (saison === 'Été') {
    for (const ville of p.villes) {
      for (const [res, v] of Object.entries(effetsNourrEteAmenagementsVille(ville, C.config))) {
        nourrEte[res] = (nourrEte[res] ?? 0) + v
      }
      for (const [res, v] of Object.entries(effetsNourrEteAutresVille(ville))) {
        nourrEte[res] = (nourrEte[res] ?? 0) + v
      }
    }
  }

  // Lois des cultures : lois d'HABITANT des cultures (refonte 12
  // lois, 2026-10-29 — ex. Lunisme « Foi supérieure » : +N Tourisme
  // par noble luniste ; REMPLACÉ l'ancienne règle de pays « +N par
  // habitation de cette culture dans le monde ») — étape 3septies
  // du moteur.
  // (RETRAIT 2026-10-29, refonte « 8 lois » des régimes : les lois
  // des RÉGIMES ne passent plus par ce canal — plus aucune loi de
  // régime via la banque ; le canal est RENOMMÉ « Lois des
  // cultures » et ne porte plus que loisHabitants.)
  const loisCultures: Record<string, number> = {}
  for (const [res, v] of Object.entries(loisHabitants(state, p, C))) {
    loisCultures[res] = (loisCultures[res] ?? 0) + v
  }

  // (Proximité : agrégée plus bas, juste avant le total.)

  // Vassalité : tribut payé au suzerain + tributs reçus des vassaux
  // (seuls les revenus d'habitants sont prélevés — étape 3bis du moteur)
  const vassalite: Record<string, number> = {}
  if (p.vassalDe != null) {
    const part = (gainsBruts(state, p)['Or'] ?? 0) * prelevement * coefGains
    if (part !== 0) vassalite['Or'] = (vassalite['Or'] ?? 0) - part
  }
  for (const q of state.players) {
    if (q.vassalDe !== p.n) continue
    const part = (gainsBruts(state, q)['Or'] ?? 0) * prelevement * coefGains
    if (part !== 0) vassalite['Or'] = (vassalite['Or'] ?? 0) + part
  }

  // (Retrait 2026-10-22, nettoyage du code mort : le canal
  //  « habitations » — consommation par tour des rangs d'habitation,
  //  supprimée par l'arbitrage vague 3b — n'existe plus.)

  // Cités libres : taxes versées par les cités sous suzeraineté du
  //  joueur (production nette de ses habitants — le ×1,1 Nourriture
  //  des Chasseurs est retiré, arbitrage 2026-11-13) — étape
  //  3decies du moteur.
  const citesLibres: Record<string, number> = {}
  for (const cite of citesLibresDe(state)) {
    if (cite.suzerain !== p.n) continue
    for (const [res, v] of Object.entries(detailCiteLibre(cite, C, state).transfert)) {
      if (v !== 0) citesLibres[res] = (citesLibres[res] ?? 0) + v
    }
  }

  // Commerce : routes possédées (copie de l'aménagement visé —
  //  plus de Marchand depuis le retrait du métier le 2026-10-24,
  //  arbitrage Thibaut), saisonnières.
  const commerce: Record<string, number> = {}
  for (const [res, v] of Object.entries(effetsCommerceJoueur(state, p, saison, C))) {
    if (v !== 0) commerce[res] = v
  }

  // Proximité (marqueur (y)) : bonus de Nourriture par tour de la
  //  proximité de chaque ville (Rivière / Mer — engine/villes.ts),
  //  non taxé, non prélevé.
  const proximite: Record<string, number> = {}
  for (const ville of p.villes) {
    const b = bonusProximite(ville, C)
    if (b !== 0) proximite['Nourriture'] = (proximite['Nourriture'] ?? 0) + b
  }

  // Pèlerinage (étape 3quindecies, arbitrage Thibaut 2026-11-01) :
  //  solde net de la dîme du pontife — payée sur les habitations
  //  des cultures ayant un dogme, reçue en tant que pontife
  //  (engine/pelerinage.ts, vue pelerinageJoueur : même lecture que
  //  l'étape du moteur, sans mutation).
  const pelerinage = pelerinageJoueur(state, p, C)

  // (RETRAIT 2026-10-24, suppression du système de progrès : le canal
  //  « Progrès » — flux par tour des technologies débloquées — n'est
  //  plus calculé.)
  // Armées : entretien déjà payé à la LEVÉE (règle du classeur,
  //  retour Thibaut : pas d'entretien par tour) — canal vide ici.
  const armees: Record<string, number> = {}
  // Total (le canal « Pèlerinage » est compté : la production
  //  affichée égale ce qui est réellement crédité au prochain tour,
  //  la dîme comprise)
  const total: Record<string, number> = {}
  for (const canal of [base, habitants, batiments, amenagements, nourrEte, autres, loisCultures, citesLibres, commerce, proximite, vassalite, pelerinage, armees]) {
    for (const [res, v] of Object.entries(canal)) {
      total[res] = (total[res] ?? 0) + v
    }
  }
  return { base, habitants, batiments, amenagements, nourrEte, autres, loisCultures, citesLibres, commerce, proximite, vassalite, pelerinage, armees, total }
}

// ══════════════════════════════════════════════════════════════════════
//  PRODUCTION D'UNE VILLE (bas de son cadre, page « Pays »)
//  Ce que la ville produit par tour, canal par canal : bâtiments,
//  aménagements, lignes « Autres », villageois (metiers × taxes −
//  consommation, × coefficient de crédit au stock) et consommation
//  par tour de son habitation (négative). La production de base du
//  pays, les lois de régime/culture et le tribut de vassalité sont
//  des canaux du PAYS, pas de la ville — ils ne figurent pas ici.
// ══════════════════════════════════════════════════════════════════════

export interface ProductionVilleDetail {
  /** effets automatiques des bâtiments de la ville */
  batiments: Record<string, number>
  /** effets des aménagements de terrain, HORS production d'été */
  amenagements: Record<string, number>
  /** nourriture d'ÉTÉ de la ville (ligne « Nourr - été » du classeur :
   *  aménagements Champ/Rizière + lignes « Autres » « Nourr - été ») —
   *  créditée uniquement en été (0 en hiver) */
  nourrEte: Record<string, number>
  /** lignes « Autres » de la ville (ressource × nombre × bonus) */
  autres: Record<string, number>
  /** villageois (metiers × taxes − consommation) × gainsCrediteStock */
  habitants: Record<string, number>
  /** somme de tous les canaux de la ville */
  total: Record<string, number>
}

/** Production par tour d'UNE VILLE — affichée en bas de son cadre
 *  (page « Pays »). Reflète les étapes du moteur qui concernent la
 *  ville (bâtiments, aménagements, autres, habitants). */
export function productionVille(
  state: GameState, p: Player, ville: City, C: Cfg,
): ProductionVilleDetail {
  const saison: GameState['saison'] = state.saison
  const coef = C.p.gainsCrediteStock
  const batiments = effetsBatimentsVille(ville, C)
  const amenagements = effetsAmenagementsVille(ville, C.config)
  // Nourr - été de la ville : production d'été (Champ, Rizière…) +
  // lignes « Autres » « Nourr - été » — créditée uniquement en été.
  const nourrEte: Record<string, number> = {}
  if (saison === 'Été') {
    for (const src of [effetsNourrEteAmenagementsVille(ville, C.config), effetsNourrEteAutresVille(ville)]) {
      for (const [res, v] of Object.entries(src)) {
        nourrEte[res] = (nourrEte[res] ?? 0) + v
      }
    }
  }
  const autres = effetsAutresVille(ville)
  const habitants: Record<string, number> = {}
  for (const [res, v] of Object.entries(detailGainsVille(state, p, ville, C).net)) {
    if (v !== 0) habitants[res] = v * coef
  }
  const total: Record<string, number> = {}
  for (const canal of [batiments, amenagements, nourrEte, autres, habitants]) {
    for (const [res, v] of Object.entries(canal)) {
      total[res] = (total[res] ?? 0) + v
    }
  }
  // (Fiche Légions d'Outre-Tombe 2026-12-02, Culturelle III « Culte
  //  des ancêtres » : production de Tourisme TOTALE du joueur
  //  ×(1+part), talents additifs — appliqué au canal Tourisme de
  //  CHAQUE ville ; le stock joueur est recalculé = production
  //  (regimes.ts tourismeCourant), le total suit donc mécaniquement.)
  if (total['Tourisme']) {
    const multTourisme = 1 + talentsActifs(p, C).reduce(
      (n, t) => n + (t.multTourismeJoueur ?? 0), 0)
    total['Tourisme'] *= multTourisme
  }
  return { batiments, amenagements, nourrEte, autres, habitants, total }
}

/** Tourisme des LOIS D'HABITANT d'une culture pour un joueur
 *  (correctif 2026-11-12, retour Thibaut « le tourisme du lunisme
 *  n'est pas compté pour les dogmes ») : la part « Tourisme » du
 *  canal « Lois des cultures » qui revient à CETTE culture — ex.
 *  Lunisme « Foi supérieure » +N Tourisme par noble luniste, où
 *  qu'il vive (arbitrage « bonus partout où il vit »). Les paliers
 *  de dogmes (engine/dogmes.ts tourismeCulture) lisaient UNIQUEMENT
 *  le Tourisme des VILLES (productionVille ne porte PAS le canal
 *  lois d'habitant, agrégé côté joueur) : le Tourisme luniste était
 *  crédité au joueur (« stock = production », engine/regimes.ts
 *  tourismeCourant) mais INVISIBLE pour les paliers. Exporté ici
 *  (production importe déjà regimes et est déjà importé par
 *  dogmes.ts : aucun nouveau cycle d'import). */
export function tourismeLoisHabitantsCulture(
  state: GameState, p: Player, culture: string, C: Cfg,
): number {
  let total = 0
  for (const d of detailLoisHabitants(state, p, C)) {
    if (d.res === 'Tourisme' && d.culture === culture) total += d.total
  }
  return total
}

// (RETRAIT 2026-10-19, retour arbitre : attraitTouristiqueVille et
//  attraitMaxMonde ont été retirés avec la migration spontanée par
//  attrait touristique — système à refaire.)

// ══════════════════════════════════════════════════════════════════════
//  PROVENANCE DES APPORTS (encadré « Récap des ressources — origine de
//  chaque apport », page « Pays ») : pour chaque ressource, la liste
//  des origines de ses apports par tour (nom du bâtiment, village de
//  tel villageois, loi du régime, règle de pays, consommation…).
//  Les valeurs sont celles du prochain tour (calculées, étapes du
//  moteur FinDeTour) ; leur somme par canal égale ProductionDetail.
// ══════════════════════════════════════════════════════════════════════

/** Canal d'un apport (colonne du récap ressources). */
export type CanalApport =
  | 'Base' | 'Habitants' | 'Bâtiments' | 'Aménagements' | 'Nourr - été' | 'Autres'
  | 'Lois des cultures' | 'Cités libres' | 'Commerce' | 'Proximité' | 'Vassalité'
  | 'Pèlerinage'

export interface ProvenanceApport {
  /** canal de l'apport (colonne du récap) */
  canal: CanalApport
  /** origine lisible : nom du bâtiment, « villageois de X », loi… */
  origine: string
  /** valeur par tour (négative = débit) */
  valeur: number
}

/** Pour chaque ressource, la liste des origines de ses apports par
 *  tour — une entrée par origine. Ressources sans apport : absentes.
 *  (RETRAIT 2026-10-29, refonte « 8 lois » des régimes : plus de
 *  ligne « loi du régime » ici — effetsRegime est supprimé et les
 *  lois des régimes agissent dans leurs canaux propres (armées,
 *  migration, économie, bonheur, vassalité) ; le canal des lois
 *  d'habitant est RENOMMÉ « Lois des cultures », comme la
 *  colonne du récap ressources.) */
export function provenancesApports(
  state: GameState, p: Player, C: Cfg,
): Record<string, ProvenanceApport[]> {
  const saison: GameState['saison'] = state.saison
  const coef = C.p.gainsCrediteStock
  const prelevement = C.p.vassalPrelevement
  const out: Record<string, ProvenanceApport[]> = {}
  const push = (res: string, canal: CanalApport, origine: string, valeur: number) => {
    if (valeur === 0) return
    ;(out[res] ?? (out[res] = [])).push({ canal, origine, valeur })
  }

  // Base : production propre du pays (nourriture générale, jamais doublée)
  for (const [res, rs] of Object.entries(p.resources)) {
    if (rs.prod !== 0) push(res, 'Base', 'production propre du pays', rs.prod)
  }

  // Habitants : villageois de chaque ville (metiers × taxes − conso)
  for (const ville of p.villes) {
    const tg = detailGainsVille(state, p, ville, C)
    for (const [res, v] of Object.entries(tg.net)) {
      push(res, 'Habitants',
        `villageois de ${ville.nom} (metiers × taxes — ${tg.habitants} hab.)`, v * coef)
    }
  }

  // Bâtiments (nom × villes qui le possèdent)
  for (const l of detailsBatimentsJoueur(p, C)) {
    for (const [res, v] of Object.entries(l.effets)) {
      push(res, 'Bâtiments',
        `${l.nom} (${l.villes.join(', ')})${l.remplacePar.length > 0 ? ' — remplacé' : ''}`, v)
    }
  }

  // Aménagements (HORS production d'été — canal séparé « Nourr - été »)
  for (const l of detailsAmenagementsJoueur(p, saison, C.config)) {
    if (l.eteSeulement) continue // → canal « Nourr - été »
    for (const [res, v] of Object.entries(l.effets)) {
      push(res, 'Aménagements',
        `${l.nom} (${l.villes.join(', ')})`, v)
    }
  }

  // Nourr - été : production de NOURRITURE D'ÉTÉ (ligne « Nourr - été »
  //  du classeur) — aménagements d'été (Champ, Rizière) et lignes
  //  « Autres » de ressource « Nourr - été ». Créditée uniquement en
  //  été (0 en hiver), en plus de la nourriture générale.
  if (saison === 'Été') {
    for (const l of detailsAmenagementsJoueur(p, saison, C.config)) {
      if (!l.eteSeulement) continue
      for (const [res, v] of Object.entries(l.effets)) {
        push(res, 'Nourr - été',
          `${l.nom} (${l.villes.join(', ')}) — nourriture d'été, créditée en été`, v)
      }
    }
    for (const l of detailsAutresJoueur(p)) {
      if (!estNourrEte(l.ressource)) continue
      push('Nourriture', 'Nourr - été',
        `${l.source || 'sans source'} (${l.villes.join(', ')}) : ${l.nombre} × ${l.bonus} — nourriture d'été`, l.effets)
    }
  }

  // Autres (source × ressource) — hors lignes « Nourr - été » (canal
  //  dédié, été seulement)
  for (const l of detailsAutresJoueur(p)) {
    if (estNourrEte(l.ressource)) continue
    push(l.ressource, 'Autres',
      `${l.source || 'sans source'} (${l.villes.join(', ')}) : ${l.nombre} × ${l.bonus}`, l.effets)
  }

  // Lois des cultures : lois d'HABITANT des cultures uniquement.
  // (RETRAIT 2026-10-29, refonte « 8 lois » des régimes : la boucle
  //  effetsRegime « loi du régime » est retirée — les lois des
  //  régimes (Conscription, Frontières closes, Terre d'accueil,
  //  Redistribution, Pouvoir du peuple, Élections, Droit Divin,
  //  Vassaux dévoués) agissent dans leurs canaux propres et ne
  //  passent plus par la banque ni par ce récap.)
  for (const d of detailLoisHabitants(state, p, C)) {
    push(d.res, 'Lois des cultures',
      `loi d'habitant « ${d.loi} » (${d.culture}) : +${d.parHab} × ${d.nb}`, d.total)
  }


  // Cités libres : taxes des cités sous suzeraineté du joueur
  for (const cite of citesLibresDe(state)) {
    if (cite.suzerain !== p.n) continue
    const d = detailCiteLibre(cite, C, state)
    for (const [res, v] of Object.entries(d.transfert)) {
      push(res, 'Cités libres',
        `taxes de ${cite.nom} (${d.habitants} hab. dont ${d.adultes} adulte(s) / ${d.enfants} enfant(s), ${d.chasseurs} chasseur(s))`, v)
    }
  }

  // Commerce : routes possédées (copie d'un aménagement de la ville
  //  ciblée — les routes entrantes ne créditent plus rien depuis la
  //  vague 3b, puis le retrait du métier de Marchand le 2026-10-24).
  for (const d of detailCommerceJoueur(state, p, saison, C)) {
    for (const [res, v] of Object.entries(d.effets)) {
      push(res, 'Commerce', d.origine, v)
    }
  }

  // Proximité : bonus de Nourriture des villes au bord d'une rivière
  //  ou de la mer (marqueur (y) — engine/villes.ts bonusProximite),
  //  non taxé, non prélevé.
  for (const ville of p.villes) {
    const b = bonusProximite(ville, C)
    if (b !== 0) push('Nourriture', 'Proximité',
      `${ville.nom} (${ville.proximite === 'Mer' ? 'bord de mer' : 'bord de rivière'})`, b)
  }

  // Vassalité : tribut payé au suzerain + tributs reçus des vassaux
  if (p.vassalDe != null) {
    const suz = state.players.find((q) => q.n === p.vassalDe)
    const part = (gainsBruts(state, p)['Or'] ?? 0) * prelevement * coef
    push('Or', 'Vassalité', `tribut payé à ${suz?.nom ?? '?'}`, -part)
  }
  for (const q of state.players) {
    if (q.vassalDe !== p.n) continue
    const part = (gainsBruts(state, q)['Or'] ?? 0) * prelevement * coef
    push('Or', 'Vassalité', `tribut reçu de ${q.nom}`, part)
  }

  // Pèlerinage (étape 3quindecies, arbitrage Thibaut 2026-11-01) :
  //  dîme payée sur les habitations des cultures ayant un dogme,
  //  dîme reçue en tant que pontife — lignes séparées payé / reçu
  //  (le solde du canal « Pèlerinage » du récap en est la somme).
  for (const culture of culturesDimieres(state)) {
    const dime = dimeCulture(state, culture, C)
    if (!dime) continue
    for (const v of dime.versements) {
      if (v.payeur.n === p.n) {
        for (const [res, montant] of Object.entries(v.montants)) {
          push(res, 'Pèlerinage',
            `dîme versée à ${dime.pontife.nom} (${v.payeur.villes.filter((x) => x.culture === culture).length} habitation(s) de la culture ${culture})`, -montant)
        }
      }
      if (dime.pontife.n === p.n) {
        for (const [res, montant] of Object.entries(v.montants)) {
          push(res, 'Pèlerinage',
            `dîme reçue de ${v.payeur.nom} (culture ${culture})`, montant)
        }
      }
    }
  }

  return out
}
