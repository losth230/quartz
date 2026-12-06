# Règles et arbitrages — source de vérité du design

Ce document archive **toutes les décisions de design actées** pour « Chasse & Pêche »,
arbitrées par Thibaut Lafue (game designer). Il complète le classeur Excel (référence
de fond) : en cas de divergence, **l'arbitrage le plus récent de ce document gagne**.
Un moteur IA (ou un développeur) qui implémente une mécanique DOIT vérifier ici
l'arbitrage correspondant — et ne pas « réinventer » une règle déjà tranchée.

L'historique d'implémentation (commits, incidents techniques) est dans
[journal-technique.md](journal-technique.md).

## Décisions fondatrices

- **L'Influence n'existe plus : remplacée par les émissaires.** (Info plus récente que
  le classeur 7.19 et que le référentiel web — les références restantes à l'Influence
  sont à convertir en émissaires.)
- **Thibaut est l'arbitre** : je propose des options, il tranche, j'implémente. Les
  arbitrages listés ci-dessous sont ACTÉS et doivent être considérés comme la règle.

## Mécaniques du moteur (vérifiées dans le code)

- **Vassalité** : serment `vassalDe`, tribut `vassalPrelevement = 0.5` (50 % des gains
  d'Or des habitants du vassal versés au suzerain), chaînes A→B→C possibles, serments
  croisés interdits.
- **Cités libres** : suzeraineté à 3 émissaires (`emissaires: Record<joueur, n>`, suivi
  manuel dans l'app, 1 tentative par saison) ; taxes versées au suzerain (Chasseurs
  ×2 Nourriture) ; une cité libre sous suzeraineté compte comme un serment.
- **Dogmes** : NON implémentés dans le moteur (affichés dans les Référentiels, appliqués
  au plateau) — sauf le Pacifisme (voir ci-dessous).
- **Rangs de pontificat** : Rang I à 100 Tourisme, II à 180, III à 340, cumulables ;
  le pontife reçoit aussi les bonus « fidèles ».

### Dogme du Pacifisme (refondu — architecture actée)

Pontife = bonus de SUZERAIN, Fidèles = bonus de VASSAL ; fidèles vassaux « de n'importe
quel suzerain » :

- **bonusPontife** — R1 : 1 émissaire immédiat avec la cité libre de son choix, puis
  1 émissaire supplémentaire à chaque passage d'âge. R2 : +3 Or et +3 Nourriture par
  tour par serment possédé (vassaux + cités libres), max 4 serments. R3 : suzeraineté
  d'une cité libre dès 2 émissaires (au lieu de 3), pas de double taxes.
- **bonusFideles** — R1 : tribut de vassalité allégé à 40 % (au lieu de 50 %). R2 :
  tant que vassal : habitations +10 Garnison et +2 Or/tour. R3 : tant que vassal :
  +10 Garnison, +2 Nourriture et +2 Or/tour supplémentaires.
- L'ancien bonus « révocation −2 Ressources −10 Or » est retiré complètement.
- Interprétation à confirmer : R1 pontife lu comme « 1 émissaire par cité libre de
  son choix » (pas un émissaire global).

## Voies de victoire — « Lauriers » (structure actée, validation MANUELLE, textes RETIRÉS)

Chaque voie a **4 Lauriers** ; validation en **ordre strict** ; **crise à chaque
Laurier I-III** validé ; bonus one-shot uniquement si le Laurier est complété pendant
l'âge de même numéro ; Laurier III sans bonus ; **Laurier IV = victoire**. Les joueurs
cochent eux-mêmes dans l'application (pas d'auto-détection).

**(RETRAIT 2026-10-24, arbitrage « supprimer les conditions de victoire » :**
les TEXTES de conditions et de bonus des 6 voies (Culturelle, Démographique,
Diplomatique, Économique, Militaire, Scientifique — 24 Lauriers) sont SUPPRIMÉS
du référentiel et de l'application (Lauriers VIDÉS). La structure reste
INTACTE : 6 voies × 4 Lauriers à cocher sur l'accueil (ordre strict),
radar de progression, crises au plateau, Laurier IV = victoire. Les
nouveaux textes de conditions sont **à redéfinir par l'arbitre**.
Historique des conditions de l'époque (table `victoires` de
`referentiels.json` — l'ancien contenu reste dans l'historique git) :
**Diplomatique** (émissaires, suzeraineté, Empereur) · **Culturelle**
(Pontificat, Merveilles, Tourisme) · **Démographique** (habitations,
population) · **Économique** (aménagements, routes, Or, Guildes) ·
**Militaire** (captures, Donjon/Caserne, armée) · **Scientifique**
(Science/tour, Cabinet d'astronomie, arbres de Progrès — conditions
caduques dès la suppression du système de progrès, plus tôt dans la
journée.)

## Rangs de pays (refonte arbitrée 2026-10-14)

Remplace le prérequis « 1 serment par rang intermédiaire » du classeur, jugé inadéquat
(rareté des serments à 6-8 joueurs). Design final :

- **Échelle féodale unique pour tous** — le bloc Républicain
  (Commune/District/Union/Confédération) est supprimé (avec ses bonus Influence
  obsolètes) ; les régimes Démocratie/Socialisme partent aussi de la Baronnie.
  Titres : **Baronnie → Comté → Duché → Royaume → Empire**.
- **Aucune référence aux Terres** dans les rangs (un vassal peut détenir plus de
  terres que son suzerain sans être forcé de monter).
- **Octroi : 1 Ministre par rang** (cap cumulé 1→5). Les bonus « +1 Ministre
  supplémentaire » (voie diplomatique, orientations/dogmes — sources historiques,
  les dogmes sont retirés du référentiel depuis le 2026-10-24) = dépassements de
  plafond, toujours valides.
- Table : **Baronnie** = départ, 1 Ministre · **Comté** = 20 Or + 40 Nourriture +
  1 serment, 2 Ministres · **Duché** = 30 Or + 60 Nourriture + 2 serments, 3
  Ministres · **Royaume** = 50 Or + 100 Nourriture + 3 serments, 4 Ministres ·
  **Empire** = 100 Or + 200 Nourriture + 4 serments, 5 Ministres.
  **La seule condition de montée est le nombre de serments (1/2/3/4)** — pas de
  Donjon, pas de Tourisme, pas d'autre grandeur. Serment = vassal OU cité libre
  sous suzeraineté. Le cap Pacifisme R2 (max 4 serments) coïncide avec le seuil
  impérial (constaté, non corrigé).
- **Succession (Avènement)** : avec héritier → l'Héritier devient Dirigeant et paie
  le **sacre d'avènement = moitié du prix de son rang** ; sans héritier → le noble
  élu devient Dirigeant + **crise aléatoire** tirée de la table des crises.
  « Renouvellement d'hommage des vassaux » et « la cour tombe » : proposés, NON
  retenus. Le délai/chute de rang du sacre impayé n'est PAS implémenté (paiement
  seul) — à arbitrer si besoin.
- Réécritures induites : loi Démocratie « Elections : sacre d'avènement gratuit » ;
  trait Héritier = « L'Héritier devient Dirigeant lors de la succession. Si votre
  héritier meurt, déclenchez une crise. » (la moitié « Terres » est obsolète).
- Implémentation : `DEFAULT_CONFIG.paysRangs` (table éditable dans
  Référentiels → « Pays & rangs »), `rangPaysNiveau` (factions.ts),
  `sermentsPossedes` (engine.ts), bouton « ⬆ Sacre » (page Royaume) avec débit
  automatique, avènement dans sante.ts `handleDirigeantSuccession`, cap Ministres
  en simple avertissement (jamais bloquant).

## Ministres / portefeuilles (arbitrages actés)

- **Système retenu** : titre « Ministre » (cap = rang de pays, cumulable, jamais
  bloquant), les ministres portent des **portefeuilles** aux effets distincts,
  soumis à un **rang de pays minimum**. Nomination : **nobles et membres de
  dynasties uniquement, strict** (pas d'anoblissement par la charge).
- **Effets MIXTES** : les simples appliqués automatiquement par l'application
  (« Auto »), les complexes appliqués au plateau (« Plateau »).
- **Portefeuilles CUMULABLES** (2× le même = OK) ; le catalogue doit couvrir toutes
  les voies de victoire.
- Les 7 ministères du classeur ont été renommés en offices de cour
  (SIMPLIFICATION 2026-10-23 : les ministres/offices sont RETIRÉS du
  jeu pour l'instant, arbitrage Thibaut « alléger pour dérouiller » ;
  vague 2, arbitrage 2026-10-23 : « Grand bailli : c'est un ministre,
  on supprime pour l'instant » — l'office et son effet sont supprimés,
  il ne reste plus aucune mention moteur) :
  Colonial→**Grand bailli**, Culture→**Maître des arts**, Défense→**Grand prévôt**,
  Economie→**Surintendant des finances**,
  Guerre→**Grand écuyer**, Recherche→**Grand bibliothécaire**.
  (Le renommage Ecologie→**Grand veneur** a disparu le 2026-10-22 :
  l'office a été RETIRÉ avec son effet — il n'y a plus de consommation
  des habitations à réduire.)
- **Catalogue en ligne : 18 portefeuilles** (adapté de la partie réelle de Thibaut ;
  5 supprimés : Maître des arts, Intendant des hommes, Maître des œuvres, Maître des
  espions, Ambassadeur des cités). Effets **Auto codés** :
  - Grand bailli : fondation d'habitation −8 Or −3 Bois (plafonnés à 0 ; améliorations non réduites).
  - Grand prévôt : +1 Fer/tour + 10 Garnison × rang de pays par habitation (dynamique).
  - Surintendant des finances : après construction d'un bâtiment, 1 ressource au
    choix produite par l'habitation × rang.
  - Grand bibliothécaire : +rang de pays en Science au déblocage d'une technologie.
  - Légat du pontificat : +20 Tourisme à la fin de chaque saison.
  - Connétable : +15 Garnison à la prise de fonction (permanent).
  - Et les effets Auto historiques : Trésorier (+5 Or/tour), Grand Précepteur
    (+1 Science/tour), Sénéchal (+15 Nourriture fin d'été), Maître de cour
    (+2 Tourisme fin de saison), Grand Chambellan (+10 % taxes reçues, cumulable
    avec le gouverneur), Chancelier de justice (−25 % sacres), Archichancelier
    (sacre d'avènement ÷2).
  - **Non automatisables** (absents de l'app) : Grand écuyer (une levée d'armée ne
    coûte rien), Chancelier des émissaires (saisie manuelle prévue page Cités
    libres), Maître des guildes (aucune limite de guildes), Maréchal (pas de points
    de moralité).
- Interactions à surveiller : Chancelier de justice + Archichancelier s'empilent
  (avènement ≈ 37,5 % du prix) ; la loi Démocratie (avènement gratuit) prime ;
  PAS de serment virtuel (contournerait la condition de montée en rang).
- Le catalogue est **entièrement éditable** dans Paramètres → Ministères
  (nom, rang minimum, mode Auto/Plateau, effet, +/− lignes).
- **NETTOYAGE 2026-10-24** (retour arbitre « garder la ligne titre, vider
  ses textes ») : les derniers TEXTES résiduels partent du référentiel —
  la ligne titre « Ministre » RESTE dans la table métiers (attribuable
  manuellement, INERTE : le système des ministères n'existe plus) mais
  sa description (« Plusieurs autorisés »), son effet (« Octroie un
  ministre… ») et son coût de révocation (« 30 Or + 6 Soie ») sont
  VIDÉS ; plus aucune fiche de peuple ne promet de ministre.

## Progrès technologiques (SUPPRIMÉS le 2026-10-24 — arbitrage « supprimer proprement les progrès et qu'il ne reste rien »)

**Décision actée 2026-10-24** : le système de progrès (arbres par âge,
techs A1/A2/B1/B2/C, déblocages, effets, onglet Progrès, éditeur de
paramètres) est SUPPRIMÉ du jeu. Historique des règles qu'il portait
(pour mémoire, tout est dans l'historique git au 2026-10-23 et avant) :
tech 2 exigeait la tech 1 de sa branche ; la tech C exigeait les 2
techs d'une même branche ; un arbre était terminé à exactement 3
technologies (tech C optionnelle) ; 3 arbres complétés de l'âge N-1
ouvraient l'âge N ; les effets s'appliquaient au plateau sauf le coût
en Science, déduit automatiquement puis remboursé à la reprise ;
21 arbres (7 colonnes × 3 âges), paramétrables dans Paramètres →
Progrès.

Ce qui RESTE : la **ressource Science** (impôts, métiers
Chercheur/Scientifique, Observatoire,
Laboratoire de Falheim, Dashboard) et les textes des Lauriers
Scientifique — (NOTE 2026-10-29, refonte « 12 lois » : le champ
`scienceParConstruction` de la culture Déisme est RETIRÉ — la
nouvelle loi Déisme « Monuments pieux » est un emplacement de
Scientifique par bâtiment DE FACTION (marqueur `batimentDeFaction`,
cf. section « Refonte des cultures ») — dont les conditions II/III/IV sont **CADUQUES** (elles
référencent des arbres qui n'existent plus) : redesign de la voie à
arbitrer.

## Barème d'équilibrage de référence (validé en approche)

- Fidèle ≈ 50 % du pontife ; Rang 2 ≈ ×1,5 du Rang 1.
- 1 Science/tour ≈ 4 éq-Or (benchmark Tour de sorcier) ; 1 habitant net ≈ 0,1 Or
  (Chasseur) ; 15 habitants ≈ +1,5 Or/tour.

### Propositions d'équilibrage EN ATTENTE (présentées, non appliquées)

- Capitalisme fidèle R3 (+20 Or/tour) : outlier brut à corriger.
- Lumières : R1=R2 (copié-collé) — proposer +2 Science au R2 pontife.
- Guerres-Saintes pontife R2 « Tourisme +20 » : non-bonus hors thème — proposer un
  bonus militaire (ex. levée −20 Or).
- Socialisme fidèle R1 identique pontife (+15 hab) — proposer 10.
- Seuil 20 Tourisme (3 ressources/été) du classeur absent du référentiel web :
  divergence à harmoniser.

## Arbitrages de jeu au fil des sessions (tous ACTÉS)

- **Aménagements dédoublables** ; les bâtiments restent uniques par ville.
- **Supprimer une ville** (revu 2026-10-21) : la population CLASSIQUE de la
  ville (roturiers, vivants et décédés) est **SUPPRIMÉE avec elle — fiches
  définitivement effacées, aucune trace**. Seule la COUR (nobles) reste
  inscrite auprès de son joueur, champ « ville » laissé tel quel (l'arbitre
  la reloge ensuite) ; un noble ne disparaît jamais par suppression de
  ville. (Retour initial 2026-10-14 « les habitants restent » abrogé.)
- **Transférer une ville** : la ville ET sa population « classique » (vivants et
  décédés) changent de propriétaire ; la COUR (nobles) reste auprès de son joueur,
  ré-ancrée sur sa première ville restante ; renommage automatique en cas de
  collision (« Bourg 1 2 »). Un noble ne change de joueur que par DON explicite.
- **Le mariage manuel unit deux NOBLES** vivants, majeurs, non mariés — y compris de
  joueurs différents ou d'une cité libre. **La personne mariée DÉMÉNAGE** dans la
  ville de son conjoint (changement de joueur ou de cité possible) ; c'est la
  personne de la ligne qui déménage, pas le conjoint choisi dans le menu. Le moteur
  sait retrouver un conjoint chez n'importe quel porteur (veuvage, naissances).
  L'INTERFACE de proposition ne cible que les nobles du MÊME porteur (fin du
  ciblage des autres joueurs) ; le moteur garde sa capacité inter-porteurs.
- **Dons** : transfert d'un habitant OU d'un noble vers un autre joueur ou une cité
  libre, dans tous les sens ; ré-ancrage sur la première ville de la cible si besoin.
- **Cités libres « comme des joueurs »** : population en onglet (roturiers et
  nobles), démographie MANUELLE (statut éditable ; naissances/vieillissement au
  plateau — l'automatisation complète n'est pas demandée), consommation de
  Nourriture plate par cité. Une cité libre créée automatiquement par joueur au
  setup, caractéristiques tirées au hasard.
- **Nouvelle ville/château = 50 habitants SANS noble** (~40 % d'adultes mariés —
  mariages entre adultes seulement).
- **Gouverneur automatique** : une ville sans gouverneur qui abrite un noble prend
  son noble LE PLUS ÂGÉ comme gouverneur à chaque fin de tour (hors
  Dirigeant/Héritier), AVANT le calcul des gains → **Gouverneur = +10 % d'impôts
  sur sa ville** (cumulable avec le Grand Chambellan, s'applique aussi à l'impôt
  manuel).
- **Impôts manuels** : générables HORS fin de tour autant de fois que voulu — les
  boutons AJOUTENT l'impôt par-dessus celui du fin de tour (rattrapage, jamais un
  remplacement).
- **Marchands / routes commerciales** : titre « Marchand », UNE route par marchand
  (ville du marchand ↔ ville d'un autre joueur) ; +4 Or/tour aux DEUX joueurs ;
  le propriétaire **copie l'AMÉNAGEMENT ENTIER** de la ville ciblée (toutes ses
  ressources positives, modifiable à tout moment, saisonnier — une production
  d'été n'est copiée qu'en été ; la Garnison (valeur d'état) et les effets
  négatifs sont exclus ; **le Tourisme EST copiable** — arbitrage 2026-10-19 :
  le stock de Tourisme n'est jamais cumulé, il est recalculé à chaque fin de tour
  (stock = production) et le Tourisme copié compte dans ce calcul) ;
  fermeture automatique si le marchand meurt ou perd son titre.
- **Taxes** : effet ±25 % (Faibles ×0,75, Fortes ×1,25 — arbitrage du ±50 % initial).
- **Nombre de joueurs** : 2 à 8 à la création (le jeu est conçu pour 6-8, la borne
  basse est souple pour les tests).
- **Couleurs** : J1 rouge, J2 bleu royal, J3 vert, J4 jaune, J5 violet, J6 orange,
  J7 turquoise, J8 rose #EC4899 ; couleurs de ressources paramétrables
  (Référentiels → Couleurs, avec transparence des lignes de tableaux, défaut 85 %).
- **Proximité des villes** : Plaine = rien, Rivière = +12 Nourriture/tour,
  Mer = +7 (paramétrable) ; les aménagements marins restent disponibles partout.
  Le bonus est visible dans les DEUX récaps de la page Pays : colonne
  « Proximité » du récap par tour ET du récap dernier tour (correctif
  2026-11-01 : la colonne et le montant manquaient au récap dernier tour,
  dont le Total ne comptait pas le bonus).
- **Production des villes** : capital par défaut VIDE (aucun bâtiment initial) ;
  toutes les ressources affichées même à production 0.
- **Martialité supprimée** (arbitrage 2026-10-21) : la règle de genre
  « Martialité » disparaît du jeu — Soldat et Commandant passent à regleGenre
  vide (aucune restriction de sexe), le recrutement des armées (soldats ET
  commandants) est ouvert aux deux sexes, la colonne martialité disparaît des
  cultures (référentiel, Référentiels, Paramètres). **L'HÉRÉDITÉ est
  conservée** (Dirigeant/Héritier et les métiers marqués Hérédité continuent
  d'être régis par elle). Les configs sauvegardées sont converties par la
  migration ciblée `martialiteSupprimee` (pattern (z), sans incrémenter
  SCHEMA_VERSION_CONFIG — les configs v3 convergées ne rejouent pas les
  migrations v3).
- **Tous les dogmes supprimés** (arbitrage 2026-10-24, « pour l'instant » —
  retrait provisoire décidé par l'arbitre) : la table `dogmes` du
  référentiel (Lumières, Capitalisme, Guerres-Saintes, Pacifisme,
  Socialisme — bonus Pontife/Fidèles en texte libre, jamais branchés sur
  le moteur) disparaît du classeur, du type `GameConfig` et du wiki
  (l'onglet « Tourisme & dogmes » redevient « Tourisme », seule la carte
  des seuils de tourisme reste). La valeur `'dogme'` quitte l'union
  `SourceRegle` sans être réutilisée (stabilité des ids) ; les docblocks
  concernés documentent le retrait (règle 9). Les configs sauvegardées
  sont purgées par un `delete` ciblé dans `cfgOf` (patron taxes25, SANS
  bump de SCHEMA_VERSION_CONFIG — un bump renverrait les configs v4
  convergées dans la branche de migration complète qui ré-ajoute les
  entrées supprimées). Le contenu reste dans l'historique git : un
  éventuel retour des dogmes repartira de zéro. NB : le mot
  « Pontificat » reste présent dans des TEXTES d'affichage (seuils de
  tourisme, condition de la voie Culturelle) — concept plateau à
  réarbitrer si les dogmes reviennent.
- **Suppression des événements de saison et des cartes dynastie + purge
  résiduelle de l'Influence** (arbitrage 2026-10-24, « on supprime tous
  les dogmes pour l'instant » puis « purge l'influence, les événements
  de dynastie, les événements d'hiver et d'été ») :
  - La table `events` (18 événements été/hiver, 4 niveaux de texte
    faible/moyenne/forte/extrême, tirée au CHANGEMENT de saison avec un
    dé de danger + `modDanger`, effets chiffrés via `eventEffets` et les
    params `evMult*`/`dangerSeuil*`) disparaît du référentiel, du type
    `GameConfig`, du moteur (étape 1 de `runTurn` : la saison change
    désormais à sec, sans tirage) et de l'UI (onglets Paramètres
    « Événements » et « Effets évts », compteur de l'aide-mémoire).
  - La table `dynasties` (38 cartes tirées à CHAQUE tour pour chaque
    joueur, effets chiffrés via `dynastieEffets`) disparaît pareillement
    (étape 2 de `runTurn`, onglets « Dynasties » et « Cartes », mini
    « Événement de dynastie » de la page Royaume). NB : `Player.dynastie`
    (la CARTE courante) devient un champ optionnel conservé pour les
    vieilles sauvegardes, sans producteur ni lecteur ; il ne faut pas le
    confondre avec `Character.dynastie`, le NOM DE FAMILLE du
    personnage, qui reste un concept noyau.
  - Les types de journal `'Événement'`/`'Dynastie'` RESTENT dans l'union
    `LogEntry` et l'affichage du journal : plus produits, mais les
    vieilles parties continuent d'afficher leurs anciennes lignes.
  - Les params `evMultFaible/Moyenne/Forte/Extreme` et
    `dangerSeuilForte/Extreme` sont retirés (le groupe « Événements »
    de l'onglet Formules disparaît) ; `GameState.modDanger` devient
    optionnel.
  - **Purge résiduelle de l'Influence** : la mécanique avait été
    remplacée par les émissaires depuis longtemps, mais il restait des
    textes — la `regleCitesLibres` du référentiel (« gagner de
    l'influence » → « gagner des émissaires », migration ciblée par
    remplacement de fragments dans `cfgOf`) et l'aide des cités libres.
    Dans le diag autonome, les 4 rangs républicains (Commune, District,
    Union, Confédération — bonus libellés en Influence) disparaissent ;
    `rangParDefaut` retombe sur la Baronnie pour tous les régimes.
  - Purge des configs sauvegardées par `delete` ciblés dans `cfgOf`
    (patron taxes25, SANS bump de SCHEMA_VERSION_CONFIG — même
    raisonnement que pour les dogmes : un bump renverrait les configs
    convergées dans la branche de migration complète). L'ancien contenu
    reste dans l'historique git : un éventuel retour (événements de
    saison refondus, cartes dynastie) repartira de zéro. L'INFLUENCE
    CULTURELLE (conversions de villes par le tourisme) est un concept
    distinct et n'est PAS touchée.

## Rework des habitants (design arbitré 2026-10-20 — VAGUES 1 & 2 IMPLÉMENTÉES)

Refonte complète du système d'habitants demandée par l'arbitre le 2026-10-20.
Les arbitrages ci-dessous sont ACTÉS et les **VAGUES 1 & 2 SONT
IMPLÉMENTÉES** (2026-10-20, voir journal-technique.md). Cette section reste la référence de
l'implémentation (le code devra y revenir avant chaque vague).

### Modèle d'habitant (arbitré)

- Champs conservés tels quels : **nom, prénom, dynastie, âge, sexe,
  orientation sexuelle, mariage, culture, ville**, traits génétiques (rework
  ultérieur), et le **statut Sain / Malade / Enceinte / Décédé** (inchangé).
- **`titre` devient `métier`** : les rôles de cour (Dirigeant, Héritier,
  Gouverneur, Ministre, Marchand, Professeur, Maréchal) migrent DANS le champ
  métier — plus de champ « titre » distinct.
- **Nouveau `domicile`** (identifiant de bâtiment de logement, ou null =
  sans domicile) : aucun effet au plateau tant que les bâtiments de logement
  n'existent pas (vague 3).
- **Suppression d'`ageMax`** : plus d'âge-plafond individuel ; les fonctions
  associées (`computeAgeMax`, résurrection) sont retirées.

### Santé et mortalité (arbitré)

- La mort ne vient plus d'un plafond d'âge : chaque tour, la probabilité de
  CONTRACTER la maladie croît avec l'âge — courbe de Gompertz
  `min(cap, base × exp(pente × âge))`, calibrée par simulation Monte-Carlo
  pour une espérance de vie d'environ **60 ans**.
- **Un malade qui re-contracte la maladie MEURT** (règle existante de
  `maladieStep`) — la maladie reste la seule cause de mort.
- Paramètres `maladieBase`/`maladiePente`/`maladieCap` éditables (Paramètres →
  Maladie) ; calibrés à **0.0025 / 0.08 / 0.9** par Monte-Carlo (N=200 000) :
  E[âge de décès] = 59,5 ans, médiane 60, p10 48, p90 70. Les modificateurs
  de bâtiments existants (`malContraction`, `bonusGuerison`,
  `bonusGuerisonGlobal`, `modMaladieEnceinte`) sont conservés.
- Implémenté (interim traits) : jusqu'au rework des traits, `life_delta`
  module la PENTE de la courbe (somme des deltas des traits, bornée ±50 %).

### Métiers (arbitré)

- Registre des métiers (ex-table des titres) : chaque métier a un **nombre
  maximal de postes par ville**, qui évoluera avec les bâtiments et
  aménagements présents (vague 3).
- **Chasseur** : capacité paramétrable DIFFÉRENTE selon le type d'habitation
  (Ville vs Château).
- **Priorisation** : un habitant sans métier prend en priorité un métier
  autre que Chasseur si une place y est libre ; si seul Chasseur a des
  places, il devient Chasseur ; si aucun métier n'a de place, il est
  **Sans-emploi**.
- **Surnombre** (cap baissé, bâtiment perdu…) : les PLUS ÂGÉS perdent leur
  métier en premier.
- **Sans-emploi** : aucun effet au plateau (neutre), impôt nul.
- Règles propres de cour conservées : Gouverneur = noble le plus âgé de la
  ville (hors Dirigeant/Héritier, +10 % impôts), cap des Ministres = rang de
  pays, Dirigeant/Héritier inchangés.
- Impôts : « métiers × taxes » remplace « titres × taxes ».
- Choc attendu sur les parties existantes (50 habitants/ville avec des caps
  bas → vagues massives de Sans-emploi au premier tour) → caps de base
  GÉNÉREUSES ARBITRÉES le 2026-10-20 : **Ville 50 / Château 25** (« très
  généreux »), paramétrables (`capMetierChasseurVille` /
  `capMetierChasseurChateau`). Seul le Chasseur est plafonné en vague 1 ;
  les autres métiers pourront déclarer `capParVille` au référentiel
  (absent = illimité). La réaffectation tourne à chaque tour AVANT le
  calcul des gains (étape 2ter, les caps s'appliquent aux impôts du tour).

### Migration (actée techniquement)

- `SCHEMA_VERSION_ETAT`++ dans `engine/migrations.ts` : conversion
  `titre` → `métier` (mapping 1:1 des noms actuels), retrait d'`ageMax`,
  `domicile` → null. Les parties en cours doivent rester jouables sans
  intervention manuelle.

### Plan en 3 vagues (proposé)

1. **V1 moteur — FAIT (2026-10-20)** : renommage intégral titre → métier
   (~60 fichiers UI+moteur), champ domicile, fin d'ageMax + courbe calibrée,
   caps Chasseur (Ville 50 / Château 25), réaffectation chaque tour par
   ville (étape 2ter), migrations état v3 + config v3, harnais 112/112.
2. **V2 UI — FAIT (2026-10-20)** : PopulationTable — colonne Domicile
   (null = « — », logements en vague 3) et écran « Métiers et places
   par ville » (en poste / cap / places libres par ville et métier,
   Chasseur Ville 50 / Château 25, ligne Sans-emploi toujours présente,
   helper moteur occupationsMetierVille).
3. **V3 (ultérieure)** : métiers créés par les bâtiments/aménagements,
   production taxable étendue, bâtiments de logement → domicile.

## Rework métiers & aménagements — vague 3 (arbitré 2026-10-21, design consolidé)

Suite du rework des habitants : les métiers deviennent des **postes à
emplacements** créés par les aménagements. Tous les arbitrages ci-dessous
sont ACTÉS (session 2026-10-21) — l'implémentation est planifiée en
sous-vagues 3a (métiers & emplacements) puis 3b (routes dissociées).

### Métiers de production (arbitré)

- **Aucune éducation requise** : un emplacement libre est pris
  automatiquement (priorisation vague 1 : métier autre que Chasseur
  d'abord, habitant sans métier ; les plus âgés perdent leur poste en
  premier au surnombre). La colonne éducation disparaît des métiers de
  production.
- Gains par habitant et par tour : Chasseur +2 Nourriture (défaut,
  porté de +1,5 à +2 par l'arbitrage du 2026-11-01) ·
  Artiste +5 Tourisme · Commerçant +1 Or · Bûcheron +0,5 Bois ·
  Mineur +0,5 Pierre · Forgeron +0,5 Fer · Tisseur +0,5 Soie ·
  Éleveur +0,5 Bétail +2 Nourriture · Charbonnier +0,5 Charbon ·
  Fermier +10 Nourriture (ÉTÉ uniquement — historique du même jour
  2026-11-01 : +5 → +15 → +10, arbitrages successifs de Thibaut) ·
  Archéologue +4 Tourisme ·
  Pêcheur +4 Nourriture · Scientifique +0,5 Science · Marchand +2 Or.
- **Le marqueur `ete` s'applique PARTOUT** (correctif arbitré
  2026-11-01, relance Thibaut « les fermiers ne produisent qu'en
  été ») : villes ( EconomieEngine, `detailGainsVille` ) **ET cités
  libres** ( `detailCiteLibre` respecte désormais le champ `ete` et la
  saison — avant le correctif, un Fermier de cité libre produisait
  toute l'année). Le badge du métier porte « (été) » dans la table
  population.
- **Garde : +10 Garnison — STATIQUE** (« la Garnison n'est jamais par
  tour ») : le bonus est ACTIF tant que le Garde tient le poste ;
  retiré s'il part ou meurt.
- **Métiers de taxe** : Professeur +10 % taxe Science, Banquier +10 %
  taxe Or, Troubadour +10 % taxe Tourisme — dans leur ville. Les bonus
  de taxe se cumulent de façon **ADDITIVE** avec le Gouverneur (+10 %
  d'impôts) : ex. Gouverneur + Professeur = +20 % sur la Science.
- Rôles de cour inchangés : Dirigeant, Héritier, Gouverneur, Ministre
  (noblesse et règles propres conservées).
- Soldat (15 pts d'armée) et Commandant (45 pts, nobles) : attribution
  Armée, aucune restriction de sexe (arbitrage martialité du même jour).
- **Chasseur = métier par défaut** : cap par habitation (paramètres
  Ville/Château conservés) + emplacements des aménagements ; tout
  habitant sans place est **Sans-emploi** (rôle neutre, impôt nul).
  Une ville sans aménagement ne produit quasiment rien par métiers —
  assumé (c'était déjà le cas).
- **Disparitions ACTÉES** : Artisan (→ Commerçant), Chercheur
  (→ Scientifique), Sportif (→ Garde), **Propagandiste supprimé** (les
  3 charges de conversion disparaissent ; en migration, ses titulaires
  deviennent Sans-emploi). **24 métiers** au référentiel.

### Aménagements tier 1 : production → emplacements (arbitré)

La production directe des aménagements tier 1 (coût inchangé :
8 Or + 3 Bois) est remplacée par des emplacements de métiers. La
production calibrée retombe sur les valeurs actuelles (10/14 aménagements
identiques si tous les emplacements sont remplis) :

- Baleinier : +3 Pêcheur, +2 Commerçant
- Bâteau de pêche : +2 Pêcheur
- Carrière : +2 Mineur
- Champ : +3 Fermier
- Foire : +1 Artiste, +1 Commerçant
- Mine de Charbon : +2 Charbonnier
- Mine de Fer : +2 Forgeron
- Mine d'Or : +3 Marchand
- Observatoire : +1 Scientifique
- Pâturage : +2 Éleveur
- Rizière : +4 Fermier
- Scierie : +2 Bûcheron, +2 Chasseur
- Sériciculture : +2 Tisseur, +2 Chasseur
- Site archéologique : +2 Archéologue

- Garde, Professeur, Banquier, Troubadour : **aucune source d'emplacement
  tier 1** — les bâtiments qui les créeront arrivent plus tard (tiers
  suivants) ; en attendant, attribution manuelle MJ possible.
- Caps par ville, **vague 3b (actée 2026-10-22) : CUMULATIVES** =
  **base du RANG d'habitation** (colonne « Métiers disponibles » du
  référentiel Habitations — ex. Hameau : 50 Chasseurs, 2 Gardes,
  1 Commerçant, 1 Gouverneur ; Motte : 40 Chasseurs, 4 Gardes,
  1 Gouverneur) **+ emplacements des bâtiments ET aménagements
  présents** (vague 3a). Les paramètres `capMetierChasseurVille` /
  `capMetierChasseurChateau` sont SUPPRIMÉS. La Garde, le Commerçant
  et le Gouverneur deviennent donc PLAFONNÉS par la base du rang
  (jamais auto-attribués pour le Gouverneur — poste noble) ;
  Banquier/Troubadour/cour/armée restent hors champ (∞, règles
  propres) tant qu'aucun rang/bâtiment ne leur donne de base.

### Améliorations d'aménagements : tiers 2 et 3 (arbitré 2026-10-22)

Un aménagement de tier 1 peut être **AMÉLIORÉ** : le tier 2
**remplace** une instance du tier 1 dans la ville, le tier 3 remplace
une instance du tier 2 — l'amélioration n'est jamais une construction
en plus. Chaque action n'améliore qu'**UN exemplaire** (un même
terrain peut être aménagé plusieurs fois, ex. 2 Champs dont un seul
amélioré) ; le tier inférieur remplacé **ne compte plus ses
emplacements** (caps recalculées automatiquement).

- **Gates** : améliorer en tier 2 exige une **habitation de rang 2**
  (Cité/Donjon) ; le tier 3 exige le **rang 3** (Grande Cité /
  Forteresse). Le tier inférieur doit être présent dans la ville.
  Garde-fous NON bloquants à la maison (⚠ dans le log, action quand
  même enregistrée) — la vue filtre déjà les options.
- **Coûts uniformes** (indépendants de l'aménagement) :
  tier 2 = **15 Or + 3 Pierre** ; tier 3 = **35 Or + 3 Fer**.
  Les réductions habituelles s'appliquent (technologies, Camp de
  bâtisseurs).
- **Nommage** : « Baleinier (tier 2) » / « Baleinier (tier 3) » ;
  champs référentiel `rangMinHabitation` (2/3) et
  `remplaceAmenagement` (le tier remplacé).

Emplacements du **tier 2** (coût 15 Or + 3 Pierre) :

- Baleinier : +5 Pêcheur, +5 Commerçant
- Bâteau de pêche : +4 Pêcheur
- Carrière : +4 Mineur
- Champ : +6 Fermier
- Foire : +2 Artiste, +2 Commerçant
- Mine de Charbon : +4 Charbonnier
- Mine de Fer : +4 Forgeron, +1 Garde
- Mine d'Or : +7 Marchand
- Observatoire : +3 Scientifique
- Pâturage : +5 Éleveur
- Rizière : +8 Fermier
- Scierie : +4 Bûcheron, +1 Tisseur
- Sériciculture : +4 Tisseur, +2 Commerçant
- Site archéologique : +4 Archéologue

Emplacements du **tier 3** (coût 35 Or + 3 Fer) :

- Baleinier : +7 Pêcheur, +10 Commerçant
- Bâteau de pêche : +7 Pêcheur
- Carrière : +6 Mineur, +2 Charbonnier
- Champ : +10 Fermier
- Foire : +4 Artiste, +4 Commerçant
- Mine de Charbon : +6 Charbonnier
- Mine de Fer : +6 Forgeron, +3 Garde
- Mine d'Or : +12 Marchand
- Observatoire : +5 Scientifique
- Pâturage : +8 Éleveur
- Rizière : +15 Fermier
- Scierie : +6 Bûcheron, +2 Tisseur
- Sériciculture : +6 Tisseur, +5 Commerçant
- Site archéologique : +7 Archéologue

### Marchand & routes commerciales dissociées (arbitré puis ACTÉ le 2026-10-24)

- Le **Marchand devient un métier de production** (+2 Or/tour) ; ses
  emplacements viennent des Mines d'Or et des routes commerciales.
- La **route commerciale est dissociée du Marchand** : ouverte
  indépendamment, elle permet de **copier exactement UN aménagement**
  de la ville ciblée — **y compris ses emplacements de population** —
  et octroie **+1 emplacement de Marchand au joueur à l'origine et
  +1 au joueur ciblé**.
- **Le bonus +4 Or/tour des deux côtés disparaît** : la route ne
  rapporte plus QUE la copie + les emplacements Marchand.
- **Arbitrages complémentaires actés le 2026-10-24** (clôture du « à
  trancher », réponses Thibaut) :
  - **Destinations** : villes des autres joueurs **et cités
    libres**. Vers une cité : rien à copier (aucun aménagement) ;
    +1 emplacement de Marchand à l'origine et à la cité ; le métier
    Marchand devient accessible aux habitants de la cité dès qu'elle
    a des routes entrantes (leur production alimente les taxes
    versées au suzerain) ; `capMarchandsCite` = nombre de routes
    entrantes, informatif — les cités restent hors des caps.
  - **Coût d'ouverture** : **gratuit** (statu quo).
  - **Fermeture manuelle** : **seulement le joueur à l'origine**
    (bouton ✕ côté origine uniquement — la cible n'a pas de bouton).
  - **Routes existantes des parties en cours** : **SUPPRIMÉES** — les
    vieilles routes du modèle « marchand titulaire » (champ
    `marchandId`) sont invisibles puis purgées au premier fin de tour
    avec un log dédié « à rouvrir manuellement ».
  - **Cap** (défaut assumé, continuité) : l'ancien cap
    `maxMarchandsJoueur` devient **`maxRoutesJoueur`** (clé de paramètre
    `maxMarchands` conservée pour les configs existantes) — il compte
    les ROUTES détenues (même plafond et mêmes bonus tech/bâtiments
    que l'ancien cap de marchands), toujours **annoncé, jamais
    bloquant**.
  - **Auto-fermeture** (garde-fou technique assumé) : ville d'origine
    perdue, cible disparue (joueur, ville ou cité annexée),
    aménagement copié disparu de la ville ciblée.
  - **Copie** : les emplacements de population du métier copié se
    matérialisent dans la **ville d'origine** (via les caps) — « copier
    exactement un aménagement, y compris ses emplacements ».
  - **Exception provisoire de la 3a levée** : plus de Marchand
    « titulaire » de route — l'ancienne exemption de réaffectation
    (« un marchand qui tient une route n'est jamais en surnombre »)
    disparaît, les emplacements des routes sont portés par le cap
    lui-même (ctx routes de `capMetierVille`).

### Suppression du métier de Marchand (ACTÉ le 2026-10-24)

Retour arbitre de Thibaut en clôture de la sous-vague 3b : « supprime
carrément le métier de marchand ». Le métier disparaît du référentiel
et du picker ; les routes commerciales RESTENT (modèle dissocié de la
3b : gratuites, sans personnage, fermeture origine seule).

- **Mine d'Or** : GARDÉE sans effet (plus d'emplacements de
  Marchand, pas de production directe — bâtiment en attente de
  reconversion éventuelle).
- **Tech « Commerce lointain »** : GARDÉE sans effet (l'ancien
  « +3 Or par Marchand vivant » disparaît avec le métier ; la tech
  reste débloquable dans l'arbre, aucune règle ne la représente).
- **Routes vers cités libres** : NOUVELLE MÉCANIQUE — une route vers
  une cité libre octroie **+1 émissaire** auprès de ladite cité
  **TANT QUE la route est active**. `emissairesEffectifsCite`
  (engine/citesLibres.ts) = émissaires placés + routes actives du
  joueur ; le badge « suzerain possible » (3 émissaires) et
  l'affichage lisent les EFFECTIFS, les boutons +/- ne touchent que
  les émissaires placés ; fermer la route retire le bonus.
- **Porteurs du titre en cours de partie** (défaut assumé) : au
  premier fin de tour, `reaffecterMetiers` purge les porteurs de
  métiers absents du référentiel (passage Sans-emploi avec log
  dédié), puis la passe places libres leur redonne un poste.
- **Compatibilité configs** : purge ciblée dans `cfgOf` (patron
  dogmes/événements, SANS bump de `SCHEMA_VERSION_CONFIG` — règle
  (x)) : entrée `Marchand` de `metiers` et `metiersEffets`, effets
  `prodParMetier` de métier `Marchand` des arbres de progrès —
  retirés des configs SAUVEGARDÉES (qui embarquent le référentiel
  fusionné) comme des anciennes.
- **Ce qui ne change pas** : routes vers villes = copie de
  l'aménagement ENTIER à l'origine (production + emplacements de
  métier du bâtiment copié), RIEN côté cible ; cap `maxRoutesJoueur`
  (annoncé, jamais bloquant) ; gratuité ; fermeture ✕ origine seule ;
  purge des vieilles routes `marchandId` au premier fin de tour.

### Plan d'implémentation (proposé)

1. **3a — métiers & emplacements** : référentiel 24 métiers +
   emplacements des aménagements + caps dynamiques par ville +
   bonus de taxe additifs + Garde statique + migrations (état :
   renommages des métiers ; config : pattern (z)) + UI (PopulationTable,
   écran Métiers et places par ville, Référentiels, Paramètres).
   **→ IMPLÉMENTÉE le 2026-10-21** (moteur + UI + migrations état v4 /
   config `metiersAmenagements2026`, 136 tests verts) — voir
   journal-technique.md, entrée « vague 3a ». Exceptions provisoires
   tant que la 3b n'est pas là : les routes commerciales restent
   « telles quelles » (+4 Or/tour + copie, tenues par un Marchand) et
   un Marchand qui TIENT une route occupe un poste créé par elle
   (jamais en surnombre — sinon toute route mourrait à chaque fin de
   tour) ; le métier « Fermier » porte le marqueur `ete` (production
   d'été lu sur le métier, plus sur le Champ). **→ exceptions LEVÉES
   le 2026-10-24 par la sous-vague 3b (point 2)**.
2. **3b — routes dissociées** : après les arbitrages restants.
   **→ IMPLÉMENTÉE le 2026-10-24** (arbitrages complémentaires actés
   le même jour, cf. section « Marchand & routes commerciales
   dissociées » ci-dessus) : moteur (commerce.ts réécrit — routes
   sans personnage, gratuites, joueur OU cité libre ciblée, plus
   d'Or passif, fermeture origine seule, purge des vieilles routes
   `marchandId` ; emplacements des routes portés par le cap
   `capMetierVille` via ctx ; `metiersAccessiblesCite` ouvre Marchand
   aux cités avec routes entrantes ; paramètre `marchandOrTour`
   retiré, `maxMarchandsJoueur` renommé `maxRoutesJoueur`) + UI
   (CommerceRoutes formulaire cascade origine → cible, routes
   entrantes affichées sans ✕, badge cap routes, carte Métiers et
   places avec ctx, fiche cité avec routes entrantes) + tests
   (commerce.test.ts réécrit, 140 verts). Voir journal-technique.md,
   entrée « routes commerciales dissociées — sous-vague 3b (2) ».
   NB (soir 2026-10-24) : les extensions PROPRES au Marchand de ce
   point (emplacements +1 par route chaque côté, `capMarchandsCite`,
   Marchand accessible aux habitants des cités) sont ABROGÉES le
   jour même par la suppression du métier — point 3 ci-dessous.
3. **Suppression du métier de Marchand** (retour arbitre
   2026-10-24, cf. section dédiée ci-dessus).
   **→ IMPLÉMENTÉE le 2026-10-24** : référentiel (métier + effet wiki
   + notes Marchand retirés, Mine d'Or et « Commerce lointain »
   gardés sans effet, trait Éloquent nettoyé) ; moteur (commerce.ts
   sans `TITRE_MARCHAND`/`capMarchandsCite` ;
   citesLibres.ts `emissairesEffectifsCite` ; metiers.ts sans
   emplacements de Marchand par route + purge des titres disparus
   dans `reaffecterMetiers` ; purge `cfgOf` des entrées Marchand des
   configs) ; UI (CommerceRoutes, CarteCite émissaires+routes,
   CarteMetiersPlaces, AideAuto) ; tests réécrits (140 verts). Voir
   journal-technique.md, entrée « suppression du métier de
   Marchand ».

### Rangs d'habitation & bâtiments tier 1 — VAGUE 3b (actée 2026-10-22)

Reprise de la proposition de Thibaut (habitations et bâtiments de
rang 1). Arbitrages actés lors de la session :

- **Rangs Ville** : Hameau (20 Or + 10 Bois + 6 Bétail, 0 hab.
  requis) → base 50 Chasseurs, 2 Gardes, 1 Commerçant, 1
  Gouverneur ; Cité (40 Or + 8 Bétail + 6 Pierres, 120 hab.) →
  30 Chasseurs, 4 Gardes, 5 Commerçants, 1 Gouverneur ; Grande Cité
  (40 Or + 12 Bétail + 12 Charbons, 200 hab.) → 8 Gardes,
  10 Commerçants, 1 Gouverneur.
- **Rangs Château** : Motte (20 Or + 12 Bois + 2 Bétail) → 40
  Chasseurs, 4 Gardes, 1 Gouverneur ; Donjon (40 Or + 2 Bétail +
  12 Pierres, 120) → 20 Chasseurs, 8 Gardes, 1 Gouverneur ;
  Forteresse (120 Or + 10 Pierres + 12 Fer, 200) → 16 Gardes,
  1 Gouverneur.
- **« Domiciles disponibles »** (ex-« Habitations disponibles »,
  ex. 50 maisons, 10 Auberge) : **AFFICHAGE SEUL** pour l'instant —
  aucun effet moteur (à câbler plus tard).
- **Consommation par tour et garnison de base des RANGS :
  SUPPRIMÉES** (« les Gardes font tout ») — la garnison d'une ville
  vient des Gardes en poste (+garnisonParGarde statique, vague 3a)
  et des bâtiments ; les fonctions moteur deviennent des no-ops.
  NB : garnisons des régimes (garnisonParRang Autoritarisme),
  ministères (Connétable) et bâtiments rang 2+ restent telles
  quelles — **point ouvert**.
- **Bâtiments tier 1** (emplacements ajoutés à la base du rang) :
  Poste de garde (les deux, 25 Or + 4 Fer) +4 Garde ; Camp de
  bûcheron (les deux) +2 Bûcheron ; Camp de mineur (les deux) +2
  Mineur ; Echoppe (Ville, 10 Or + 3 Bois) +2 Commerçant et
  +1 route commerciale (maxMarchandsJoueur) ; Grange (Ville,
  10 Or + 3 Bétail + 3 Bois) +2 Éleveur, +4 Fermier ; École
  élémentaire (Château, 10 Or + 2 Bétail, consomme 1 Or/tour)
  +1 Professeur et +1 Scientifique (« chercheur » = alias du métier
  Scientifique — arbitré) ; Herses (les deux, 4 Or + 2 Bois,
  bataille de siège) ; Terrain d'entraînement (Château, 12 Or +
  3 Bois) −10 Or sur une levée d'armée dans cette habitation ;
  Conjuratoire (Château, 10 Or + 2 Pierre) +15 Tourisme/tour ;
  Herboristerie (les deux, 10 Or + 2 Pierre) ±5 % contracter/guérir ;
  Ponton (Ville, 5 Or + 5 Bois) +2 Pêcheur et +0,5 Bétail par tour
  et par Pêcheur (gains bruts, taxés comme les autres) — **villes
  côtières uniquement**.
- **Réaffectation automatique** : elle n'attribue JAMAIS les postes
  nobles (Gouverneur) ni les métiers à attribution Armée/Succession/
  Ville — la base du rang les plafonne (surnombre applicable) mais
  ne les remplit pas.
- **Ordre de prise de poste (arbitrage Thibaut, 2026-10-22) :
  « n'importe quel métier → Chasseur → sans métier »** — le métier de
  Chasseur est le DERNIER pris. Un Chasseur en poste CHANGE de métier
  dès qu'un autre poste est disponible (il est prioritaire sur les
  sans-emploi pour ce poste, tri par âge décroissant) ; son poste de
  Chasseur se libère alors pour les candidats suivants, qui ne
  deviennent Chasseurs que s'il ne reste aucun autre poste. Câblé
  dans `reaffecterMetiers` (metiers.ts), testé (métier pris puis
  poste libéré repris par un sans-emploi ; sans autre poste, les
  Chasseurs restent en place).
- **Migration** : les configs sauvegardées sans les colonnes
  « Métiers/Domiciles disponibles » les reçoivent depuis la ligne du
  référentiel par défaut de même (type, rang) ; les anciens champs
  consommation/garnison sont ignorés.
- **« Côtière » = proximité Rivière OU Mer** (arbitrage Thibaut,
  2026-10-22 : toute proximité autre que « Plaine ») — câblé moteur :
  hors proximité, le Ponton n'ouvre aucun poste et son bonus disparaît
  (helper `villeCotiere`, garde-fou d'avertissement à la construction).
- **Purge des anciennes descriptions (2026-10-22)** : la description
  du métier Chasseur du référentiel dit désormais « Dernier métier
  pris (poste de repli) : change de métier dès qu'un autre poste est
  disponible » ; les six rangées de rang « Consomme X par tour.
  Y Garnison. » ont été retirées du référentiel
  (batimentsVille/batimentsChateau) — consommation et garnison de
  base des rangs n'existent plus.
- **Retrait du code mort (2026-10-22, retour Thibaut sur la revue
  critique des habitations)** : purgé du moteur et de l'UI tout ce qui
  ne produisait plus d'effet — `garnisonBaseVille`, `consommationsVille`,
  `consommationsPays`, `appliquerConsommationsHabitations`, `fmtCourt`,
  l'étape moteur 3octies, le canal « habitations » des récaps (Conso
  villes) et ses colonnes mortes (VilleCarte « Conso. habitation »,
  récaps « Conso villes »), la ligne « base du rang » du détail de
  garnison ; le **Grand veneur** est retiré du référentiel et filtré des
  configs embarquées (17 portefeuilles) ; la table dupliquée
  `rangsHabitation` est retirée (referentiels.json, interface, défauts,
  replis « ancien format »). La production des habitations et leurs
  emplacements restent intacts.
- **Dette legacy retirée (2026-10-23, retour Thibaut — revue
  structure/SOLID)** : les tables pré-canonicalisation
  (`batimentsVille`, `batimentsChateau`, `batimentsCouts`,
  `amenagements`) disparaissent — `normaliserBatiments()` dérive
  tout de la table canonique `constructions` ; le repli
  `coutBatiment` (texte legacy) est supprimé au profit du seul
  chemin canonique. **Formats unifiés** : les métiers sont
  TOUJOURS au singulier ; `metiersBase` est un tableau structuré
  `[{metier, places}]` (plus de chaîne `metiersDisponibles`, plus
  de parsing runtime, migration idempotente des configs
  persistées). **Lookup unique** (type,rang) partagé partout.
  Les effets moteur des constructions sont en données dans le
  référentiel (`ecoleRang`, `malContraction`, `bonusGuerison`,
  `bonusGuerisonGlobal`).
- **Points ouverts** : garnisons hors-rang (régimes, ministères,
  bâtiments rang 2+) inchangées ; **Guilde des médecins**
  (bonusGuerisonGlobal 0,10) — arbitrer coût et constructibilité ;
  scalabilité (mémoïsation) : vague SUIVANTE après la vague 2
  (arbitrage Thibaut 2026-10-23 : vague 2 SOLID d'abord).
  Vague 2 SOLID ARBITRÉE le 2026-10-23 et IMPLÉMENTÉE le
  2026-10-24 (cycles d'imports 25 → 0, ports ctx.ports,
  Ponton→proximité, Grand bailli supprimé — cf. bullet vague 2
  ci-dessous) ; la façade engine.ts est SUPPRIMÉE le 2026-10-24
  (tour.ts + edge.ts — fin de la vague 2).
- **Simplification provisoire (2026-10-23, retour Thibaut « alléger
  pour dérouiller »)** : la SANTÉ est ignorée pour l'instant ; les
  constructions de rang d'habitation 2+ sont SUPPRIMÉES du
  référentiel (118 → 41 — bâtiments et aménagements, tiers 2/3 et
  Chapelle compris ; la mécanique d'amélioration reste en place,
  les tests la couvrent avec des defs réinjectées localement).
  Hotfix du soir : `cfgOf` FILTRE AUSSI les rangs 2+ des configs
  MONDE sauvegardées avant (la complétion n'ajoutait que les
  manquantes sans retirer les disparues — un « Moulin à vent »
  restait constructible dans une NOUVELLE partie) ;
  les derniers reliquats des RÈGLES DE FACTIONS partent des fiches
  peuples ; les MINISTRES sont supprimés EN TOTAL (module, effets,
  UI, table référentiel, colonne paysRangs — migration d'état v2
  no-op, l'étiquette « Ministre » des vieux états est inoffensive) ;
  la mécanique d'ÉDUCATION est supprimée EN TOTAL (labels,
  événements, table educations, champ des métiers, attribution
  'Education', contrainte de validation, paramètres
  chanceEduc*/profBonusEduc) — les Professeurs, les écoles
  (ecoleRang) et la migration scolaire RESTENT. Points ouverts
  mis à jour : Guilde des médecins CLOSE (santé ignorée) ;
  scalabilité toujours remise à plus tard ; retour des rangs 2+ /
  ministres / éducations à arbitrer quand le jeu sera dérouillé ;
  vague suivante VALIDÉE par Thibaut : redécoupage engine.ts (S) et
  couche ports/contrats (D) — design à présenter au prochain tour.
- **Retrait INTÉGRAL des règles de factions (complément 2026-10-24,
  retour arbitre « vide toutes les lignes de règles + les
  descriptions, ne garde que les noms »)** : les fiches des 6 peuples
  (Basiléens, Peaux Vertes, Elfes d'Or, Sylvains, Norls, Vermvres de
  Kaoss) sont VIDÉES — descriptions et lignes de règles supprimées,
  seuls les NOMS restent (la structure des fiches est conservée pour
  les recevoir à nouveau). L'onglet Peuples n'affiche plus que les
  noms ; les fiches sont à redéfinir par l'arbitre. Plus AUCUNE règle
  affichée ne promet un effet que le jeu ne tient plus.

### Déménagement : perte du métier ET du domicile (arbitré 2026-10-21, vague 3a ; complément Dirigeant/Héritier le même soir)

- **Règle** : un habitant qui CHANGE d'habitation (il déménage vers
  une autre ville) **perd son métier ET son domicile** — les postes à
  emplacements sont créés par les aménagements de la ville qu'il
  quitte, le domicile est un bâtiment de cette ville. Il redevient
  Sans-emploi (rôle neutre, impôt nul) jusqu'à la réaffectation de fin
  de tour ; un Gouverneur perdu ainsi est re-désigné automatiquement
  (noble le plus âgé de la ville, règle (w)).
- **Sites de déménagement réels** (le moteur y applique
  `perteDemenagement`) : don du personnage à un autre porteur
  (`deplacerPersonnage` — joueur ou cité libre), mariage chez le
  conjoint (`marierPersonnages`), migration automatique de population
  (`migrerPopulation`), cour ré-ancrée après transfert de ville
  (`transfererVille` — la cour suit son joueur mais change de ville),
  nobles ré-ancrés ville → cité libre (`citesLibres.ts`). NB : la
  SUPPRESSION de ville n'y figure plus — depuis l'arbitrage du
  2026-10-21 sa population classique est effacée et sa cour reste
  telle quelle (pas de changement d'habitation).
- **Exceptions** : le RENOMMAGE d'une ville (même ville, nouveau nom)
  et le TRANSFERT DE PROPRIÉTÉ d'une ville (les habitants ne bougent
  pas — la population classique suit la ville et garde son poste et
  son domicile ; seule la cour restée derrière, ré-ancrée sur une
  autre ville du joueur, perd les deux).
- **Arbitrage complémentaire (acté 2026-10-21, soir) : un DIRIGEANT ou
  un HÉRITIER ne déménage JAMAIS** — son titre n'est pas perdu par un
  changement d'habitation, aucune succession ne se déclenche :
  - **don** : refusé AVANT toute mutation (« Un Dirigeant ou un Héritier
    ne déménage jamais ») — `deplacerPersonnage` retourne l'erreur,
    personnage inchangé ;
  - **mariage** : le conjoint non ancré DÉMÉNAGE chez le
    Dirigeant/Héritier (inversion de la règle (o) pour ce cas) ; si les
    DEUX époux sont ancrés (Dirigeant/Héritier) dans des cours
    différentes, le mariage est REFUSÉ avant toute mutation ; même
    porteur → mariage normal, aucun déménagement ;
  - **ré-ancrage de cour** (transfert/suppression de ville, ville
    devenue cité libre) : le Dirigeant/Héritier suit sa cour (sa ville
    est perdue, il DOIT suivre) mais GARDE son titre et son domicile
    de fonction ;
  - la migration automatique (`migrerPopulation`) ne déplace QUE des
    enfants : un Dirigeant/Héritier n'y passe jamais.

## Conventions techniques de règles (à respecter en implémentant)

- **Effets structurés** : les constructions (bâtiments + aménagements) portent
  `effets: {ressource, quantite, ete?}[]` ; le champ texte `production` reste en
  repli d'affichage. `RESSOURCES_INSTANTANEES = {Garnison}` (valeur
  d'état) ; le Tourisme est un flux NORMAL dont le stock n'est jamais cumulé —
  recalculé à chaque fin de tour (stock = production, retours arbitre 2026-10-16
  et 2026-10-19 ; le Tourisme copié par une route commerciale compte).
- Un gain instantané crédité (Tourisme, Garnison Connétable) n'est **pas retiré**
  ensuite (démolition ou mort ne rembourse pas) — à arbitrer si l'inverse est voulu.
- Migrations de configuration : passer par `cfgOf`/`convergerConfig` et
  `SCHEMA_VERSION_CONFIG` (voir AGENTS.md) ; le registre versionné
  (`engine/migrations.ts`, champ `schema` sur l'état) gère les évolutions du format
  des sauvegardes — toute nouvelle migration doit y être pure et numérotée.

## Suites possibles (proposées à l'arbitre, non tranchées)

1. ~~Harmonisation des autres dogmes (le Pacifisme seul est refondu).~~
   **CADUC le 2026-10-24** : tous les dogmes sont supprimés du
   référentiel (cf. arbitrages de sessions).
2. ~~Implémentation moteur des effets automatiques du Pacifisme (tribut 40 % par
   joueur via override de `vassalPrelevement`, flux par serment, saisons/âges connus).~~
   **CADUC le 2026-10-24** : le Pacifisme disparaît avec les dogmes ; ne
   redevient d'actualité qu'en cas de retour refondu des dogmes.
3. ~~Purge de l'Influence de tout le référentiel : voie diplomatique, seuils
   « 10 Influence/été », décisions, progrès Délégation/Ambassade/Vassalisation,
   universités, marchands.~~ **FAITE le 2026-10-24** (retour arbitre) : la
   mécanique avait déjà été remplacée par les émissaires (arbitrage
   fondateur) ; les résidus de texte restants (regleCitesLibres, aide
   des cités libres, rangs républicains du diag) sont purgés (cf.
   arbitrages de sessions). L'influence culturelle (tourisme) reste.
4. ~~Vague qualité : assainissement des cycles d'imports `rules/ ↔ engine/`
   (13 cycles) et découpage des 5 grosses vues restantes~~ **FAIT le
   2026-10-24** : le point « 13 cycles » était périmé — ils avaient déjà
   été cassés par la vague 2 SOLID (2026-10-23/24, 0 cycle, graphe
   acyclique) ; le découpage des 5 vues (PopulationTable,
   ReferenceDataPanel, ConfigTables, RoyaumeView, CitesLibresView) est
   fait, sémantique strictement identique (cf. journal technique,
   section « Vague qualité »).
- **Refonte SOLID vague 2 (2026-10-23/24, arbitrages Thibaut « tout
  dans la vague 2 », « une seule config globale modifiable en dehors
  des parties et jamais remodifiée après »)** : la couche rules
  (registre d'effets) n'importe plus le moteur — les usines de règles
  prennent la config convergée en argument (`C: Cfg` requis) et les
  effets lisent des PORTS injectés par le moteur dans le contexte
  (`ctx.ports { C, capitaleDe, rangNiveau, garnisonVille }`) ; les
  25 cycles d'imports du moteur sont cassés (graphe entièrement
  acyclique : indexPopulation, rangs, progresTech, garnisons,
  geographie — nouveaux modules bas niveau ré-exportés par leurs
  modules d'origine) ; **façade engine.ts supprimée** le 2026-10-24 :
  runTurn + sermentsPossedes → tour.ts, entrée bundle Edge → edge.ts,
  20 consommateurs recâblés vers les modules sources ; **Ponton→proximité** :
  « côtière » = TOUTE proximité autre que « Plaine » (l'arbitrage
  2026-10-22 câblé littéralement — une future proximité comptera sans
  toucher au code) ; **Grand bailli** supprimé (« c'est un ministre,
  on supprime pour l'instant ») — plus aucun effet moteur ni mention
  code. Scalabilité (mémoïsation du cfgOf par référence) : vague
  suivante.
- **Vague scalabilité (2026-10-24, mémoïsation actée)** : la condition
  de sûreté actée vague 2 (« une seule config globale, jamais
  remodifiée après adoption ») est désormais PORTANTE — cfgOf est
  mémoïsé par RÉFÉRENCE de config (WeakMap) : une config éditée EN
  PLACE au lieu d'être remplacée par une nouvelle référence servirait
  un cache périmé, la règle de remplacement doit donc rester
  intangible. L'index de population (id → vivant) devient chirurgical
  (naissance/décès en O(1), le mariage n'y touche plus) et la
  réaffectation des métiers partitionne les vivants par ville une
  fois par joueur. Bench 16 000 habitants : fin de tour ~9,8 s →
  ~2,0 s, état du jeu strictement identique (A/B déterministe
  3 tours). Détail : docs/ia/journal-technique.md.


## Domiciles, bonheur et statut social (2026-10-24, arbitrages Thibaut)

**Domiciles** — SIMPLE : un type = un nom + une qualité 0-4
(Masure 0, Maison 1, Auberge 2, Maison de notable 3, Palais 4 —
la qualité EST le gain de prestige par tour) ;
pas de capacité ni coût (les bâtiments constructibles viendront) ;
le rang de la ville DÉFINIT l'offre (stock `City.domiciles`,
posé à la création et au changement de rang). **Unité (arbitrage
final 2026-10-24, confirmé après l'audit B3 : « 1 personne =
1 maison »)** — l'ATTRIBUTION loge par FOYER (une maison par
famille, 1 place), le BONHEUR mesure par HABITANT (pression
immobilière par tête) : deux échelles volontaires.

**Qualité des métiers** — aménagement = roturier, bâtiment =
bourgeois (Commerçant/Scientifique/Banquier/Troubadour/Professeur/
Garde), lignée nobleSeul = noble. Champ donnée, ne change rien
à l'affectation.

**Bonheur des villes** — moyenne SIMPLE de 4 scores [0-100]
(retour Thibaut 2026-11-01 « retire le tourisme du bonheur » :
l'axe Tourisme — part du joueur dans le tourisme mondial — est
retiré de la moyenne ; historique : la v3 du 2026-10-24 comptait
5 facteurs) :
- Emploi, Logement, Sécurité : formule OPTIMUM symétrique (100
  si offre = demande EXACTEMENT, malus IDENTIQUE en manque et en
  excès : ±25 % → 75, ×2 → 0) ;
- Logement PAR HABITANT (1 logement = 1 habitant logé) ;
- Sécurité : cible = 100 × rang d'habitation ;
- Santé : 100 − % de malades ;
- Le Tourisme reste une course entre joueurs (dogmes de culture,
  paliers, pèlerinage) mais n'entre PLUS dans le bonheur ;
- Indicateur PUR pour l'instant (aucun effet natalité/impôts).

**Prestige et rangs sociaux** — le prestige est FAMILIAL :
- convergence des couples (moyenne + gain commun) ;
- héritage à l'âge adulte : 50 % du prestige MOYEN des parents,
  joué une fois (la génération fondatrice sans parents n'hérite
  pas — elle part de 0) ;
- rangs dérivés : < 100 roturier, ≥ 100 bourgeois, ≥ 250 noble ;
  anoblissement AUTOMATIQUE pour l'instant (la grâce du souverain
  reste une piste) ;
- gain par tour : −2 sans emploi / sans domicile / malade,
  domicile +0..+4 (qualité −1), métier +2 bourgeois / +5 noble,
  +1 si bonheur de la ville > 50 ;
- mariages LIBRES + bonus de même condition (mariageMemeRang
  +0,10 — aucune interdiction entre conditions).

**Chute** — par érosion naturelle du prestige (les conditions qui
se dégradent l'usent ; à 0 le foyer retombe roturier). Journal
des changements de rang (📈 bourgeoisie, 👑 noblesse, 📉 chutes).

## La cour, le rang de naissance et les logements (arbitrages Thibaut, 2026-10-26)

**Rang d'un personnage (rangDe)** — le rang affiché (colonne
« Dynastie · Rang », page Population) tient compte de la NAISSANCE :
- dynastie NOBLE → NOBLE DE NAISSANCE, quel que soit le prestige ;
- dynastie roturière → rang du prestige (roturier < 100,
  bourgeois ≥ 100, anobli ≥ 250).

**300 prestige de base pour les nobles de naissance**
(PRESTIGE_NOBLE_NAISSANCE) :
- posé à la CRÉATION du personnage (setup — couple royal, fratrie,
  enfants ; naissances — bébé de dynastie noble, bâtard noble
  inclus ; familles nobles ajoutées en cours de partie, joueurs et
  cités libres) ;
- héritage avec PLANCHER : à l'âge adulte, un enfant de dynastie
  noble ne peut pas hériter sous 300 (au-dessus, l'héritage normal
  prime — 50 % de parents à 700+700 = 350) ;
- 300 ≥ 250 → le noble de naissance est noble AUSSI par le
  prestige : consommation Nourriture noble, hébergement prioritaire
  dans l'ordre de service, score de mariage — sans règle spéciale.

**La cour** (tableau supérieur de la page Population) — appartenance
par RANG : nobles de naissance + roturiers anoblis par le prestige.
La famille dirigeante y siège DÈS LE DÉPART. Le mariage manuel reste
limité aux maisons de DYNASTIE noble (un anobli de dynastie
roturière reste refusé — la question reste ouverte).

**Colonnes du tableau population** — « Dynastie » et « Rang »
FUSIONNÉES en une seule cellule : nom de dynastie + badge de rang +
prestige en muted.

**Logements** —
- la CAPITALE démarre avec 8 PALAIS (à la place de la Maison de
  notable du rang de départ) : servie la première dans l'ordre de
  prestige décroissant, la famille dirigeante (nobles de naissance
  à 300) y vit ;
- les TYPES DE LOGEMENT (table domiciles : Taudis 0, Maison 1,
  Auberge 2, Maison de notable 3, Palais 4) sont visibles dans les
  Référentiels (onglet « Habitations ») et éditables dans les
  Paramètres (onglet « Habitations ») ; la qualité 0-4 d'un logement
  EST son gain de prestige par tour pour l'habitant logé.

**Convention UI** (retour Thibaut 2026-10-26) — les textes de
l'interface ne citent plus les arbitrages ni les retours de session :
le contexte de design vit dans CE document (les tooltips de la page
Population ont été nettoyés en conséquence).

## Le mariage manuel suit le RANG (arbitrage Thibaut, 2026-10-27)

« Le mariage manuel reste limité aux nobles, mais un bourgeois qui
devient noble doit pouvoir être marié manuellement. »

- **Avant** : le mariage manuel (bouton « 💍 Marier avec… » de la page
  Population, moteur `marierPersonnages`) exigeait une DYNASTIE noble
  chez les deux époux — un roturier anobli par le prestige (rang
  noble à 250+) restait exclu.
- **Après** : l'éligibilité suit le RANG (`rangDe`) — sont mariables
  les personnages de rang **noble**, c'est-à-dire :
  - nobles de NAISSANCE (dynastie noble, base 300), ou
  - roturiers ANOBLIS par le prestige (250+, rang « noble »).
  Un bourgeois (100-249) ou un roturier (< 100) reste exclu.
- Le moteur (`marierPersonnages`) et le picker de l'interface
  (`eligibleMariage`) appliquent la même règle : deux sites, un seul
  critère. Les autres gardes-fous ne changent pas (majeurs, vivants,
  célibataires, même porteur pour le picker, déménagement chez le
  conjoint).

## Les effets des bâtiments et les routes commerciales (arbitrage Thibaut, 2026-10-27)

« Les effets des bâtiments ne sont pas clairs. J'ai l'impression qu'ils
sont codés en dur, alors que la banque sert justement à éviter ça, et
je ne vois pas dans l'échoppe la possibilité de posséder une route
commerciale supplémentaire. »

**Où vivent les effets d'un bâtiment** (règle d'architecture, rappel) :
- flux de production (Or, Nourriture, Tourisme, Charbon…) et Garnison
  → la BANQUE D'EFFETS (rules/registry → contributionBanque), dont la
  source est le champ structuré `effets` du référentiel ;
- emplacements de métiers → champ `emplacements` ;
- logements → champs `taudisApportes` / `domicilesApportes` ;
- santé / écoles → champs `ecoleRang`, `malContraction`,
  `bonusGuerison`… ;
- et désormais ROUTES commerciales → champ **`routesApportees`**.

**Le cas des routes** : le cap conseillé de routes commerciales
(`maxRoutesJoueur`) comptait des NOMS de bâtiments codés en dur
(« Plateforme commerciale », « Guilde des marchands », « Echoppe ») —
les deux premiers n'existent même PLUS au référentiel (vestiges du
classeur), et la **Place du marché**, qui promet pourtant « 1 route
commerciale supplémentaire » dans sa description, n'était PAS comptée.
Depuis 2026-10-27 : chaque bâtiment présent apporte ses
`routesApportees` du référentiel (Echoppe [Ville] : 1, Echoppe
[Château] : 1, Place du marché : 1), le moteur somme le champ pour
toutes les villes du joueur (bon groupe Ville/Château), et le résumé
affichable (picker « + Construire », badges de la carte de ville,
wiki Référentiels → Bâtiments) affiche « +1 route commerciale » —
l'effet de l'échoppe est donc VISIBLE à l'écran. Un bâtiment hors
référentiel n'apporte rien, comme pour toute production. Le cap
reste un cap CONSEILLÉ (jamais bloquant — convention du jeu).

## Coûts, prérequis, métiers et logements : des valeurs, par la banque (arbitrage Thibaut, 2026-10-27)

**Retour Thibaut** : « je veux que le coût ne soit pas textuel mais des
valeurs qui passent par la banque. Idem pour l'attribution de métiers
(champs "valeur"/"métier"), idem pour les logements. »

**Le coût** : le coût d'une construction vivait dans un TEXTE libre du
référentiel (« 25 Or + 4 Fer », « Silo à grain requis, 15 Or + 4 Bois +
4 Bétail ») interprété par une regex (`parseCoutTexte`). Depuis
2026-10-27, chaque entrée porte ses coûts en DONNÉES :
`couts: [{ressource, valeur}]` — 94/94 entrées migrées, 198 paires,
fidélité vérifiée pair à pair (0 écart avec l'ancienne lecture). Le
moteur agrège (`coutConstructionRef`), l'UI affiche le calcul
(« 25 Or + 4 Fer »), l'onglet 🎛 Paramètres édite les paires
(ressource + valeur) via `CoutEditor`.

**Le prérequis** : il vitait DANS le texte du coût, extrait par regex
(« X requis. »). Il devient un champ dédié `requis` (12 entrées :
Caserne → Poste de garde, Place du marché → Echoppe, Clinique →
Herboristerie…), éditable dans Paramètres, lu par
`prerequisConstruction` — règle inchangée : le prérequis doit être
construit dans la MÊME ville (garde-fou non bloquant, ⚠ dans le log).

**Les métiers et les logements passent par la banque** : la banque
d'effets est la voie UNIQUE des effets depuis 2026-10-19, mais les
EMPLACEMENTS de métiers (`emplacements: [{metier, places}]`) et les
LOGEMENTS (`taudisApportes`, `domicilesApportes`) étaient encore lus
en champs AD HOC par le moteur. Depuis 2026-10-27, le registre
(`rules/registry.ts`) les TRADUIT en effets de banque au même titre
que les flux :
- `emplacements` → effets **`placesMetier`** {metier, valeur} ;
- `taudisApportes` / `domicilesApportes` → effets **`logements`**
  {logement, valeur} — les Taudis et les autres domiciles passent par
  le MÊME canal.

La contribution de la banque gagne deux canaux (`placesMetier`,
`logements`), lus par `emplacementsConstructionRef` /
`logementsConstructionRef` (métiers : caps par ville ; logements :
parc de la ville, bonheur, attribution des domiciles). Une
construction porte une règle dès qu'elle a un effet QUELCONQUE.
Les lectures acceptent la config de la partie en argument — les
éditions de Paramètres s'appliquent (effets, emplacements, logements).

**Textes vidés** : les champs textuels `cout`, `production` et
`description` des constructions sont VIDÉS du référentiel (plus aucun
lecteur ; ils restent OPTIONNELS dans le type pour les vieilles
configs). Les colonnes « Production (texte) » et « Description » de
l'onglet Paramètres et du wiki Référentiels sont retirées — le résumé
affichable (`resumeConstruction`), calculé par le moteur, fait foi.

**Compatibilité des configs sauvegardées** : `migrerConstructions`
passe de « ajouter les entrées manquantes » à une complétion CHAMP À
CHAMP par (nom, groupe) — même patron que `migrerFactions`. Les
vieilles configs reçoivent les champs nouveaux (`couts`, `requis`) ;
tout champ sauvegardé garde la priorité (une édition perso survit).

**Camp de bâtisseurs** : sa réduction (5 Or, 1 Bois) est un repli
STRUCTURÉ (champ `reduction` si le Camp entre un jour au référentiel
— mécanisme dormant) — plus d'analyse de description textuelle.

**Idem types d'habitation** (retour Thibaut 2026-10-27, « appliquer
aux types d'habitation les changements faits sur les bâtiments et
aménagements ») : le coût d'amélioration des rangs (Hameau → Grande
Cité, Motte → Forteresse) vit désormais en paires
`couts: [{ressource, valeur}]` — les 6 rangs migrés (Hameau 20 Or +
10 Bois + 6 Bétail… Forteresse 120 Or + 10 Pierre + 12 Fer), texte
`cout` vidé. `coutRang` (engine/habitations.ts) agrège les paires
(`agregerCouts`, partagé avec `coutConstructionRef`) ;
`debiterCoutHabitation` débite le stock à la construction du rang.
L'analyseur de texte `parseCoutTexte` est RETIRÉ du moteur — plus
AUCUN coût du jeu n'est analysé, tout est lu des données. L'onglet
Paramètres édite les paires via `CoutEditor` (même éditeur que les
constructions) ; le wiki Habitations et le sélecteur de rang (page
Pays) affichent le coût calculé. `migrerTypesHabitation` complète
`couts` depuis la ligne du défaut de même (type, rang) — idempotent,
même patron que `domicilesRang`.

## Le registre de règles, vu PAR CANAL (retour Thibaut, 2026-10-27)

La migration « tout par la banque » a fait passer le registre de ~15
règles manuscrites (les seules exceptions) à **90 règles générées**
(une par construction qui a un effet quelconque ; les 4 règles
« merveille » ont disparu le jour même avec la suppression des
merveilles, cf. ci-dessous) — plus rigoureux, mais moins lisible
à l'inspection. Le diag
(`scripts/diag.ts` → `diag-out.txt`, joué par la CI) rend désormais
le registre **filtré par canal** (type d'effet) :

```
total : 86 règles — sources : batiment 40, amenagement 42, regime 1, culture 3
── canal placesMetier : 71 règles ──
  batiment.poste-de-garde@ville — Poste de garde (Ville) : Garde +4 · Taudis +10
── canal logements : 47 règles ──
── canal fluxVille : 9 règles ──
── canal garnisonVille : 1 règle ──
── canal fluxParAmenagement : 1 règle ──
── canal fluxParVilleCultureMonde : 3 règles ──
```

Chaque ligne porte l'id stable, le nom (et le groupe Ville/Château),
les conditions éventuelles (`[si regime=Socialisme, saison=Été]`) et
les effets signés. Un effet bizarre en partie se localise par canal
puis par nom — plus de lecture séquentielle.
(NOTE 2026-10-29, refonte « 12 lois » : l'extrait ci-dessus est
HISTORIQUE — le canal `fluxParVilleCultureMonde` et la source
`culture` sont retirés du registre ; il ne reste que les canaux
des constructions et du régime, 84 règles.) Une règle multi-canaux
apparaît dans chaque canal concerné (le canal est un filtre, pas un
tri) ; un canal inconnu est signalé `⚠`.

## Merveilles supprimées, remplacements purgés, HabitationDef unifié (audit, arbitrages Thibaut 2026-10-27)

À la demande de Thibaut, un audit des modules bâtiments, aménagements,
population et métiers (erreurs, code mort, SOLID, cohérence) a été
suivi de quatre arbitrages :

1. **Suppression de TOUTES les merveilles « pour l'instant »** (retour
   explicite de Thibaut). Les 4 entrées du référentiel (Sanctuaire de
   Salmodiva, Jardins d'Alexandrie, Mont Caracole, Grands bains)
   disparaissent, avec le module `engine/merveilles.ts` (effet
   one-shot, réduction de levée, doublement de Science du Laboratoire
   de Falheim) et `engine/statutAuto.ts` (pastilles vert/jaune/rouge
   — elles ne concernaient plus que les merveilles). Le sélecteur
   « + Construire » n'a plus de catégorie « Merveilles · rang N », le
   wiki n'a plus de famille Merveille, et `SourceRegle` perd la
   valeur `'merveille'` (jamais réutilisable — stabilité des règles
   déjà saisies ; le registre passe de 90 à 86 règles).
   **Compatibilité vieilles parties** (MÀJ le jour même, retour
   Thibaut « on peut supprimer les anciennes parties » puis « oui,
   purge à l'ouverture » — voir la section suivante) : les 4
   entrées encore portées par une config d'avant le retrait sont
   PURGÉES à l'ouverture par la migration v5 ; seuls les bâtiments
   merveilles DÉJÀ CONSTRUITS dans les villes restent dans l'état —
   bâtiments inconnus du référentiel, ils ne produisent rien, pas de
   crash (même logique que les bâtiments rang 2 retirés puis
   réactivés).
2. **Table REMPLACE purgée** : seuls restent les remplacements dont
   les DEUX extrémités existent au référentiel (Camp de
   travailleurs→Camps de bûcheron/mineur, Silo à grain→Grange, Moulin
   à vent→Silo/Grange, Ecole intermédiaire→Ecole élémentaire). Les
   clés et cibles mortes (guildes et écoles supprimées du
   référentiel) partent — la règle « un remplaçant neutralise les
   effets du remplacé » ne change pas.
3. **Code mort retiré** (aucun appelant, aucun test) : `batimentRef`,
   `habitantsRequisVille`, les vues normalisées
   `AmenagementDef/amenagementsDefs/AMENAGEMENTS/amenagementDef`
   (le champ `effet` est vide depuis le passage aux coûts
   structurés), les replis inatteignables de `coutAmenagement`
   (Baleinier, coût forcé 8 Or/3 Bois — le nom est désormais REQUIS
   et un aménagement hors référentiel n'a pas de coût). Les exports
   usage-interne uniquement sont dé-exportés (13 fonctions/types).
   `metiersAccessibles` perd son paramètre joueur inutilisé.
4. **HabitationDef unifié** : l'interface n'est plus définie en
   double (engine/types.ts et config/defaultConfig.ts) — l'unique
   définition vit dans engine/types.ts, importée et ré-exportée par
   la config ; les deux définitions étaient structurellement
   identiques.

L'audit a par ailleurs confirmé SAIN la voie unique banque partout
(flux, métiers, logements, garnisons), le passage de la config à tous
les sites d'appel moteur et l'orchestration population.

## Réalignement automatique des BÂTIMENTS au chargement (arbitrage Thibaut, 2026-10-27 — migration v5)

Après le tour « audit », Thibaut constate sur sa partie (Ctrl+F5) :
« tu as récupéré les anciennes règles des bâtiments, par exemple le
bûcheron qui donne du bois plutôt que des emplacements de bûcheron ».

**Diagnostic** : la config vit DANS la partie sauvegardée. Les parties
d'avant le rework « production → emplacements » portent encore les
vieux effets de flux (`effets: [{Bois, 1}]` pour le Camp de bûcheron),
et `migrerConstructions` fusionne champ à champ `{...défaut, ...entrée}`
— le champ SAUVEGARDÉ prime, donc le vieux flux survivait alors que
les `emplacements` absents étaient complétés par le défaut : le
bâtiment produisait le Bois de l'ancienne règle ET les emplacements de
la nouvelle (double comptage). Les parties à tampon ≥ 4 ne repassaient
plus par les migrations, figeant le problème.

**Arbitrage** : « on peut supprimer les anciennes parties, et oui, le
réalignement doit être automatique au chargement. »

1. **SCHEMA_VERSION_CONFIG 4 → 5** : les configs tamponnées v4
   repassent UNE fois par le bloc de migrations (patron règle (x)).
   Les vieilles parties sont jetables — la résurrection éventuelle
   d'entrées disparues est acceptable.
2. **`realignerAmenagements` devient `realignerConstructions`** : le
   réalignement v4 (aménagements, vague 3a) s'étend aux BÂTIMENTS.
   Toute construction du référentiel est une donnée de RÉFÉRENCE,
   pas de personnalisation : toute entrée de même (nom, groupe) est
   REMPLACÉE par l'entrée courante du référentiel (effets,
   emplacements, couts, textes). Les constructions PERSO (clé absente
   du référentiel) sont conservées telles quelles, et une édition
   saisie APRÈS la convergence survit aux re-lectures (le
   réalignement ne joue qu'une fois, à la migration).
3. **Purge des merveilles à l'ouverture** : les 4 merveilles encore
   portées par les vieilles configs disparaissent à la migration v5
   (filtre `famille !== 'Merveille'` avant le réalignement) — le
   « (52) » constaté dans l'onglet Paramètres redevient 48. Les
   bâtiments merveilles déjà construits restent dans l'état.

Verrous : config.test.ts — réalignement du Camp de bûcheron
pré-rework (effet de flux disparu, emplacements `2 Bûcheron`, couts
du référentiel), purge des 4 merveilles, perso conservé, idempotence,
édition post-convergence non écrasée ; les tests des migrations
ciblées passent leurs configs à schemaVersion 5.

## La case requise dans le titre des aménagements (arbitrage Thibaut, 2026-10-27)

« Pour les aménagements, met la case requise entre parenthèses dans le
titre de l'aménagement. » Le titre affiché partout (picker
« + Aménager une case… », badge d'un aménagement construit, wiki)
est « nom (case requise) » : « Baleinier (Baleine) », « Champ
(Plaine) », « Baleinier (tier 2) (Baleine) » — les parenthèses
viennent APRÈS le nom complet des tiers. Un aménagement perso sans
case requise reste au titre nu.

- Les parenthèses sont un pur AFFICHAGE : jamais stockées dans
  l'état ni la config — l'éditeur des Paramètres édite le nom brut
  (champ `terrain` à part), le picker embarque le nom brut en
  `value`.
- Les anciens emplacements de la même info sont retirés pour éviter
  le doublon : suffixe « · terrain » à droite du coût du picker,
  suffixe « (terrain) » du résumé muet du badge, colonne Terrain du
  wiki.

## Le 4e tableau « Métiers » de la carte de ville (arbitrage Thibaut, 2026-10-27)

« Ajouter un nouveau tableau avec les 3 tableaux de logement, culture et
garnison, qui recense tous les métiers disponibles et occupés. » Le bloc
POPULATION, GARNISON & LOGEMENTS de chaque carte de ville porte un
4e tableau « Métiers : N en poste » :

- une ligne par métier OCCUPÉ (en poste > 0) ou DISPONIBLE (cap
  finie : base du rang d'habitation + emplacements des bâtiments et
  aménagements), la ligne Sans-emploi toujours présente (rôle
  neutre — impôt nul, aucun effet) ;
- colonnes : en poste · places libres (« — » pour les métiers non
  plafonnés ici : rôles de cour, armée, Banquier, Troubadour,
  Dirigeant/Héritier…) ; le surnombre s'affiche en rouge ;
- pied de tableau : habitants en poste / vivants de la ville ;
- mêmes données que le panneau Population (helper moteur
  occupationsMetierVille) : aucune règle nouvelle, aucune logique
  dupliquée — la carte de ville et le panneau Population ne
  peuvent pas se contredire.

## Le régime des taxes PAR RESSOURCE (arbitrage Thibaut, 2026-10-28)

« J'aimerais maintenant changer les taxes : faibles avec naissances et production
nourritures ×1,25, mais toutes les autres productions ×0,75. Normales. Hautes
avec naissances et production nourritures ×0,75, mais toutes les autres
productions ×1,25. » Le niveau de taxes d'une ville (et des cités libres) module
la production des habitants **ressource par ressource** — la **Nourriture part
du côté des naissances**, toutes les **autres ressources à l'envers** :

| Niveau | Naissances | Nourriture | Autres productions |
| --- | --- | --- | --- |
| Faible | ×1,25 | ×1,25 | ×0,75 |
| Moyenne | ×1 | ×1 | ×1 |
| Forte | ×0,75 | ×0,75 | ×1,25 |

- **Portée inchangée** : le facteur module la production des MÉTIERS des
  habitants (c'est « ce que les taxes rapportent ») — bâtiments, aménagements,
  lignes « Autres », commerce et proximité ne sont PAS taxés ; la consommation
  de Nourriture reste non taxée. Idem cités libres (transfert au suzerain) —
  le facteur s'applique après la règle « Chasseurs ×1,1 » propre aux cités.
- Les bonus de taxe (Gouverneur +10 %, Banquier/Professeur/Troubadour +10 % sur
  leur ressource) restent ADDITIFS par ressource, appliqués APRÈS le facteur de
  niveau de taxes.
- **Paramètres** (groupes « Taxes ») : nouvelles clés `taxNourrFaibles`/`taxNourrHautes`
  (1,25/0,75) ; les clés historiques `taxOrFaibles`/`taxOrHautes` (0,75/1,25)
  changent de SENS — elles ne portent plus que les ressources hors Nourriture
  (valeurs inchangées, les configs sauvegardées restent valides) ;
  `taxNaissFaibles`/`taxNaissHautes` (1,25/0,75) ne bougent pas (marqueur (z),
  reconfirmé).
- Les multiplicateurs ne s'appliquent PAS à ce que la Nourriture a de spécial :
  la « Nourr - été » des aménagements et la proximité restent hors taxes.

## Les armées par la banque (arbitrage Thibaut, 2026-10-28)

« Je me fiche qu'ils vivent dans les paramètres, général et soldat sont des
métiers, ils doivent donc vivre dans la banque, tout ce qui est logique de se
trouver en banque doit rejoindre la banque. » — les données d'armée qui avaient
une FICHE naturelle migrent du pot commun des paramètres vers le RÉFÉRENTIEL,
et les réductions de levée deviennent un CANAL de la banque comme les flux :

- **Puissances et âges → LIGNES DE MÉTIER** (onglet Métiers du référentiel) :
  Soldat `puissanceArmee` 15, `ageMin` 16, `ageMax` 30 ; Commandant
  `puissanceArmee` 45. Lues par `puissanceArmeeMetier(metier, C, repli)` et
  `agesRecrutementSoldat(C)` (engine/armees.ts) — le recrutement, le calcul de
  puissance et l'init de levée suivent la fiche éditée immédiatement.
- **Réductions de levée → FICHES DE CONSTRUCTION** (champ `reductionLeveeArmee`),
  traduites par le registre en effet de banque `reductionLeveeArmee` (type
  RESTAURÉ le 2026-10-28 avec un producteur — il avait été purgé le 2026-10-24
  « sans producteur ») :

  | Construction | Groupe | Réduction de levée |
  | --- | --- | --- |
  | Terrain d'entrainement | Château | 10 Or |
  | Ecole militaire | Château | 25 Or |
  | Guilde des explorateurs | Château | 20 Or |
  | Grande caserne | Capitale | 8 Or |

  Le canal s'agrège dans la contribution (`reductionLeveeArmee`) et se lit par
  `reductionLeveeBatiments(ville, C)` : `prixArmee(puissanceCible, C, ville)`
  facture `armeePrixOr` Or par tranche de `armeePriXPuissance` points, MOINS la
  somme des réductions des bâtiments de la VILLE DE LEVÉE (plancher 0). La levée
  se passe dans une habitation (retour 2026-10-15) : les aménagements ne
  comptent pas, seuls les bâtiments de la ville s'appliquent.
- **Périmètre inchangé** : les prix de base `armeePrixOr` (1) et
  `armeePriXPuissance` (2) RESTENT en paramètres (aucune fiche naturelle) ;
  la garnison des Gardes (`garnisonParGarde`) reste HORS périmètre armées.
- **Flag mort retiré** : `prochaineArmeeReduite` (Stratégies militaires I,
  −50 Or sur la prochaine levée, revue 2026-10-15) était mort depuis la purge
  du système de progrès du 2026-10-24 (aucun producteur) — arbitrage : « garde
  la fonction en banque mais retire cet effet précisément ». Le champ
  disparaît du type et de prixArmee ; une vieille sauvegarde qui le porte
  encore se charge sans erreur (champ inconnu ignoré).
- **Migration `armeesBanque2026`** (marqueur (z), sans bump de tampon) : les
  configs sauvegardées AVANT l'arbitrage portent les valeurs dans les
  paramètres — la migration les SÈME sur les lignes de métier et les fiches de
  construction (en préservant tout champ déjà défini), puis pose le drapeau.
  Les 4 paramètres historiques (`puissanceSoldat`, `puissanceGeneral`,
  `soldatAgeMin`, `soldatAgeMax`) restent des REFLIS de compatibilité :
  lus uniquement si la ligne ne porte pas le champ, plus éditables dans
  l'onglet Paramètres (retirés de PARAM_META).
- **UI** : la page Armées lit les métiers dynamiquement (titre « Soldat 15 pts,
  Commandant 45 pts » dérivé, paragraphes d'âge et de prix dynamiques) ;
  l'onglet Métiers du wiki gagne une colonne « Armée » (puissance + âges) ;
  l'éditeur des constructions gagne une colonne « Réduc. levée (Or) » ;
  `resumeConstruction` affiche « levée d'armée −N Or » (picker, badges, wiki).

## Pertes, renfort et retrait de la cible (arbitrage Thibaut, 2026-10-28)

> ⚠ AMENDÉ LE MÊME JOUR (2e retour) — voir la section suivante : le point 1 ci-dessous
> (dérivation pour les armées suivies) est ABANDONNÉ. La puissance stockée fait foi
> pour TOUTE armée, et les pertes abaissent AUSSI la puissance cible.

Trois retours arbitre après la session « les armées rejoignent la banque » :

1. **Pertes d'une armée non suivie** (bug « infliger des pertes réduit l'armée à 45 à
   chaque fois ») : une armée dont `soldats` est vide — levée fraîche pas encore passée
   par le recrutement d'un tour, ou import du classeur — n'adosse sa puissance à AUCUN
   personnage. Sa puissance **STOCKÉE fait foi** : les pertes y sont **soustractives**
   (nb × points du Soldat, + points du Commandant s'il tombe), sans tuer personne et
   SANS dérivation — l'ancienne dérivation `soldats × 15 + commandant` l'écrasait à son
   seul commandant (45), quel que soit le nombre de pertes. La fin de service y est
   soustractive aussi (le commandant libéré redevient Chasseur). Une armée **suivie**
   (soldats non vide) garde son comportement : soldats réels tués, puissance dérivée.
   `recomputeArmy` reste une dérivation pure — contrat : ne l'appeler QUE sur une
   armée suivie (les mutateurs capturent « suivie » AVANT les kills, pour qu'une armée
   dont tous les soldats tombent retombe juste à 0 ou au commandant survivant).
   Un commandant mort entre deux tours coûte ses points à l'armée non suivie (détaché,
   −45 sur la stockée).
2. **Renfort** (« considéré en tout point comme une levée d'armée au sein d'une armée
   existante ») : même prix que la levée (Or × pts / armeePriXPuissance), mêmes
   **réductions de la ville de renfort** (canal `reductionLeveeArmee`), Or débité une
   fois, **puissance cible relevée de N** — le recrutement de chaque tour comble
   l'écart par de vraies recrues. Pour une armée non suivie, les premières recrues la
   font passer en dérivation (migration vers le suivi) : sa puissance devient alors
   celle de ses soldats réels — si la population manque de candidats, l'écart s'affiche
   tel quel (vérité des nombres).
3. **Retrait de la case « cible »** : la sélection d'un joueur visé ne servait à rien
   — champ `cible` retiré du type `Army` et de l'UI (note RETRAIT in situ) ; une
   vieille sauvegarde peut encore porter la clé, elle est ignorée.

## La puissance stockée fait foi ; les pertes abaissent la cible (arbitrage Thibaut, 2026-10-28, 2e retour)

Suite du renfort déployé ce matin : le renfort fonctionne, mais les pertes et la fin de
service font encore retomber une armée à 45. Cause : les recrues du renfort faisaient
passer l'armée au modèle « suivie », et toute perte RE-DÉRIVAIT la puissance depuis les
soldats survivants — 2 recrues tuées dans une armée de plateau de 200 pts → 0 soldat +
commandant = 45. Décisions :

1. **Plus aucune dérivation** : la puissance STOCKÉE d'une armée — sa valeur de plateau,
   levée, renfort ou pertes décomptées — n'est JAMAIS recalculée depuis ses soldats,
   qu'elle les suive ou non. `recomputeArmy` (dérivation soldats × pts + commandant)
   est RETIRÉ du moteur.
2. **Pertes et fin de service soustractives sur la puissance ET la puissance cible** :
   N pertes = −N × points du Soldat, + points du Commandant s'il tombe (plancher 0 sur
   les deux) ; les soldats réellement suivis meurent (ou redeviennent Chasseurs),
   jusqu'à N ; une armée non suivie ne perd que des points.
3. **Pas de remplissage automatique** : la cible suivant les pertes, l'armée ne se
   re-remplit pas au tour suivant. Le renfort (ou une levée) relève la cible ; le
   recrutement de chaque tour comble l'écart en AUGMENTANT la stockée de la valeur des
   recrues — sans jamais la re-dériver. Un commandant mort entre deux tours est détaché
   et coûte ses points, la vacance se comble par recrutement (la cible est intacte).

   AMENDEMENT (3e retour, même jour) : le point « une armée non suivie ne perd que des
   points » est CADUC — l'armée est liée à la population, cf. section suivante.

## L'armée est liée à la population ; les pertes tuent de vrais habitants (arbitrage Thibaut, 2026-10-28, 3e retour)

Deux retours d'arbitre sur le panneau Armées : (1) « plutôt que des champs textes pour
pertes, ajouts et levée d'armées, affichez un menu déroulant, ce sera plus simple » ;
(2) « l'armée est liée à la population, donc des pertes dans une armée doit tuer des
habitants ». Décisions :

1. **Les pertes tuent de VRAIS habitants** : les soldats réellement suivis meurent
   d'abord (ordre d'engagement), puis le COMPLÉMENT est pris parmi les candidats
   RECRUTABLES — mêmes critères que le recrutement : vivants, aux âges de la ligne
   Soldat (16-30 ans par défaut), sans armée, métier libre ou Chasseur — dans l'ordre
   du recensement. Un Dirigeant ou un homme d'âge mûr ne meurt pas au front. Le pool
   épuisé, les points SEULS continuent de baisser (plancher 0).
2. **Fin de service symétrique** : au-delà des soldats suivis, le complément est
   démobilisé parmi les mêmes candidats recrutables, qui quittent la vie civile et
   redeviennent Chasseurs (convention Dissoudre) — ils restent vivants et productifs.
3. **Menus déroulants** : plus AUCUN champ de saisie — pertes (1 à 20, « N pertes
   (−N × pts) »), renfort (+15 à +300 pts, prix de levée affiché par option), puissance
   cible de levée (45 à 300 pts, prix affiché par option). `NumberInput` retiré du
   panneau Armées.
4. **Journal des armées enrichi** : pertes et fin de service listent les noms des
   tombés / libérés, pour lecture immédiate au fil du recensement.

## Flux de migration par bonheur (arbitrage Thibaut, 2026-10-28, 2e arbitrage du jour)

« J'aimerais un flux de migration en fonction du bonheur : plus le bonheur est bas, plus un
habitant a de chances de quitter sa ville, pour une autre ville aléatoire, pondérée par la
culture similaire et le bonheur de chacune des villes. » Décisions (retours explicites
Thibaut : linéaire « entre 0 % et 10 %, le 10 % à 0 de bonheur et le 0 % à 100 » ;
destinations « toutes les villes du monde » ; exclusions « tous les vivants sauf Dirigeant
et Héritier ») :

1. **Départ LINÉAIRE** : à chaque fin de tour, chaque habitant vivant (sauf Dirigeant et
   Héritier, qui ne déménagent jamais — règle 2026-10-21 — et sauf soldats/commandants
   EN ARMÉE : l'armée lie l'habitant, cf. « L'armée est liée à la population » ; AMENDEMENT
   du jour) quitte sa ville avec
   `p = migrationBonheurMax × (100 − bonheur de sa ville) / 100` — 0 % à 100 de bonheur,
   5 % à 50, 10 % à 0 (défauts). Bonheur = la moyenne des 4 facteurs du système de
   bonheur (2026-10-24, tourisme retiré 2026-11-01), calculé une fois par ville et par tour.
2. **Destination pondérée, pas filtrée — v2 (retour Thibaut, 3e arbitrage du
   jour)** : tirage parmi TOUTES les villes du monde (tous joueurs, transfert physique
   de population au besoin — même principe que l'ancienne migration scolaire ; les
   cités libres ne sont pas destinations), chaque ville candidate pesant
   `poids = (ville du MÊME JOUEUR ? migrationBonheurMemeJoueur : 1) × (culture
   identique à celle du migrant ? migrationBonheurCulture : 1) × (1 + bonheur de la
   candidate / 100)` — une ville du même joueur pèse 1,5× (défaut : la migration
   interne est privilégiée), une ville de SA culture 1,25× (défaut — le ×4 de la mise
   en place du matin est REMPLACÉ), une ville à 100 de bonheur pèse 2× une ville à 0 —
   les trois effets se multiplient. Exclusion de la ville source PAR IDENTITÉ
   (plusieurs joueurs peuvent avoir une ville homonyme, ex. « Capitale ») — la seule
   exclue du tirage : un personnage peut REVENIR vers une ville d'où il vient (retour
   Thibaut explicite : « ce n'est pas un bug »).
   AMENDEMENT v3 (6e arbitrage, 2026-10-29 : « la formule se base sur le
   bonheur et tous les autres modificateurs sont additifs ») :
   `poids = attrait × (1 + même joueur + culture identique + bonus du
   tiré)` — l'attrait `1 + bonheur/100` (×[1 ; 2]) reste la seule base
   multiplicative ; défauts +0,5 même joueur, +0,25 culture, +1
   emploi/logement pour qui manque. Exemple arbitre : culture + même
   joueur = attrait × 1,75. Le multiplicatif v2 ci-dessus est REMPLACÉ
   (historisé).
3. **Conséquences** : tout déménagement applique `perteDemenagement` (métier ET domicile
   perdus — convention établie) et journalise en type « Système » avec le motif
   « cherche meilleure vie » ; un habitant ne migre qu'UNE fois par tour.
4. **Placement étape 4bis** (après tous les moteurs de population) : un migrant n'est
   pas retraité (vieillissement, maladie) au même tour chez son nouveau porteur —
   l'ancienne migration scolaire vivait DANS populationTurn et cumulait ces effets.
5. **Paramètres** (groupe Population) : `migrationBonheurMax` (0,10),
   `migrationBonheurCulture` (1,25 — v2) et `migrationBonheurMemeJoueur` (1,5 — v2,
   NOUVEAU). Pas de plafond par ville : la linéarité 0-10 % fait foi. À proba max 0,
   le flux est coupé. AMENDÉ le 2026-10-29 (5e arbitrage) : s'ajoutent
   `migrationBonheurEmploi` (1,5) et `migrationBonheurLogement` (1,5) — cf. point 8.
   AMENDÉ le 2026-10-29 (6e arbitrage, v3 ADDITIVE) : `migrationBonheurCulture`
   **0,25**, `migrationBonheurMemeJoueur` **0,5**, `migrationBonheurEmploi`
   **1**, `migrationBonheurLogement` **1** — bonus ADDITIFS sur la base
   d'attrait du bonheur (cf. points 2 et 8) ; les multiplicatifs ×1,25/×1,5
   (v2) et ×1,5 (emploi/logement) sont REMPLACÉS (historisés).
6. **FOYER COMPLET (amendement du jour, retour CI du flux v1 puis 4e retour
   arbitre « lorsqu'un personnage déménage, il déménage avec son/sa conjoint.e et
   leurs enfants non mariés »)** : le tirage individuel séparait des époux entre
   porteurs — or le moteur interdit le remariage tant que l'époux vit (cour) : un
   « divorcé par la distance » ne pouvait plus jamais fonder de foyer. Un départ
   emporte donc le conjoint de la même ville ET leurs ENFANTS NON MARIÉS de la ville
   (mereId/pereId d'un membre du couple, sans mariageId — la majorité n'exclut pas,
   seul le mariage fait foyer propre ; un enfant marié part avec SON conjoint à son
   propre tirage, jamais emporté par ses parents), tous sans tirage propre, à la
   destination du tirage du foyer ; si le conjoint est ancré (Dirigeant, Héritier,
   en armée), le foyer NE PART PAS ; si le conjoint est absent de la ville (défunt ou
   domicilié ailleurs), l'habitant part avec ses enfants non mariés ; un enfant ancré
   (Héritier, soldat) RESTE — il ne déménage jamais et n'entrave pas le départ du
   reste du foyer. Invariants : aucun mariage ne traverse deux porteurs après le
   flux, et aucun enfant non marié ne reste sans parent dans sa ville de départ.
7. **Cultures recalculées** : les arrivées pouvant renverser la majorité, le flux
   recalcule la culture de chaque ville (majorité des vivants) en fin d'étape 4bis —
   l'invariant de l'étape 3.6 de populationTurn tient aussi après le flux.
8. **FACTEURS EMPLOI & LOGEMENT (arbitrage Thibaut, 2026-10-29, 5e retour du flux :
   « un habitant sans métier qui migre a davantage d'intérêt à rejoindre une ville
   avec des emplois disponibles, idem pour le logement »)** : le poids d'une candidate
   est multiplié par `migrationBonheurEmploi` (défaut 1,5) si le TIRÉ est sans
   métier et que la ville a des postes non pourvus (postes offerts > adultes en
   poste), et par `migrationBonheurLogement` (défaut 1,5) s'il est sans domicile
   et que la ville a des lits libres (logements > habitants vivants) — les deux se
   multiplient avec les facteurs v2 (même joueur, culture, bonheur). Le statut
   regardé est celui du tiré AVANT départ : à l'arrivée, perteDemenagement laisse
   tous les migrants sans métier ni domicile ; le foyer (conjoint, enfants) suit le
   statut de son chef sans influer. Les disponibilités sont photographiées UNE fois
   par ville et par tour au début du flux — les arrivées du flux n'occupent ni
   poste ni lit (réaffectation au tour suivant). NB setup : au démarrage toutes les
   villes ont postes et lits libres — les facteurs pèsent alors uniformément sur
   toutes les candidates (aucun changement de tirage) ; ils ne différencient que
   les mondes où certaines villes saturent.
   AMENDEMENT v3 (6e arbitrage, 2026-10-29 : « on peut mettre facteur emploi et
   facteur logement à ×2 ») : les facteurs deviennent des BONUS ADDITIFS —
   défaut +1 chacun (la ville pèse ×2 pour qui manque), passés en argument
   `bonusAdditifs` de `poidsDestination` où ils S'ADDITIONNENT aux
   modificateurs même joueur (+0,5) et culture (+0,25) :
   `poids = attrait × (1 + joueur + culture + bonus)` ; le multiplicatif ×1,5
   du 5e arbitrage est REMPLACÉ (historisé). La photographie des disponibilités
   et le statut du TIRÉ avant départ sont conservés tels quels.

## Retrait de la migration par scolarité (arbitrage Thibaut, 2026-10-28)

« Commence par retirer la migration par scolarité. » Le seul système de migration
automatique restant (la migration spontanée par attrait touristique avait déjà été
retirée le 2026-10-19) disparaît à son tour. Décisions :

1. **Plus AUCUNE migration automatique de population** : `migrerPopulation`, le cache
   `villesAvecProfesseur`, l'interface `CibleVille` et l'étape 3.6bis du tour sont
   supprimés (note RETRAIT in situ avec l'historique VBA : 10 % même joueur, 2 %
   suzerain, 1 % monde, Obstinés exclus). Un enfant sans Professeur dans sa ville y
   reste, point final.
2. **Les seuls déplacements restants sont VOLONTAIRES** : mariages et cour (un époux
   non ancré déménage chez l'autre), transferts de cour, acquisition d'une cité libre.
   Le principe survit dans `cour.ts` : un personnage qui change de joueur est
   physiquement déplacé dans le tableau de population de son nouveau joueur.
3. **Paramètres en REFLIS** : `migrationEcole` (0,10), `migrationSuzerain` (0,02) et
   `migrationMonde` (0,01) ne sont plus éditables dans l'onglet Paramètres (retrait de
   PARAM_META, patron du retrait armées) mais restent dans l'interface et les défauts
   pour les configs sauvegardées — plus aucun lecteur au moteur.
4. **Tests de régression** : sur 20 tours avec un Professeur disponible chez un autre
   joueur, aucun enfant ne quitte sa ville et aucune entrée « scolarité » n'apparaît
   au journal.


## Refonte des cultures — 12 lois (arbitrages Thibaut, 2026-10-29)

Proposition de Thibaut (« voici ce que je pensais faire des cultures »),
revue design puis actée. **Périmètre** : une culture porte une **loi de
VILLE** (joue pour la culture MAJORITAIRE de la cité, `ville.culture`)
et une **loi d'HABITANT** (joue pour la culture PROPRE du personnage,
où qu'il vive). Les 6 noms de cultures sont conservés ; les régimes
(loi de royaume) ne sont pas touchés. Toutes les ANCIENNES lois sont
REMPLACÉES/HISTORISÉES (Entraide, Prier les dieux/Enfant Divin,
Prêcheurs/Soldats de la Lumière, Ecologisme, Adaptation/Sorcellerie,
Supériorité évidente/Par le fer — historique git) : les règles de pays
« +N par habitation de cette culture dans le monde » quittent la
banque (source `culture`, effet `fluxParVilleCultureMonde` supprimés).

### Les 12 lois (défauts du référentiel)

| Culture | Loi de VILLE | Loi d'HABITANT |
| --- | --- | --- |
| Communautarisme (Parité) | **Logements élargis** — +5 Taudis au parc | **Bourgeoisie facile** — seuil bourgeois 100 → 80 |
| Déisme (Masculine) | **Monuments pieux** — +1 place de Scientifique par bâtiment de faction | **Lavages de main** — −2 % de contraction des maladies |
| Lunisme (Masculine) | **Villes Saintes** — +2 Palais au parc | **Foi supérieure** — nobles : +1 Tourisme/tour |
| Naturalisme (Parité) | **Champs nourriciers** — fermiers : +1 Nourriture/tour en été | **Walpurgis** — fertFactor 1,1 (+10 % naissances) |
| Sethisme (Féminine) | **Caravanes** — ≥3 aménagements : +1 route au cap | **Conseil des Sages** — nobles : +0,1 Science/tour |
| Zélotisme (Féminine) | **Ferveur martiale** — habitations hors culture : −20 Garnison × rang | **Corps de fer** — Gardes : +10 Garnison, +0,2 Or/tour |

### Arbitrages et interprétations actés

1. **Logements élargis / Villes Saintes** : les lits de la loi suivent la
   MÊME convention que les apports de constructions — comptés dans le
   parc (`logementsVille` → axe Logement du bonheur et magnét migratoire
   v3 `logementsLibres`), affichés dans le tableau Logements de la carte
   de ville, NON attribuables nommément (`attribuerDomicilesVille` ne
   lit que `ville.domiciles`). NB : aucun rang n'offre de Palais — la loi
   Lunisme est le premier fournisseur. (REMPLACÉ le même jour, 6e retour
   arbitre Thibaut : « il faut que les lits des lois puissent abriter
   des habitants, sinon ça ne sert à rien » — les lits des lois sont
   désormais ATTRIBUTABLES nommément : `attribuerDomicilesVille` ajoute
   `domicilesCultureVille` au stock de service, au même titre que le
   stock du rang ; les Palais issus de la loi restent RÉSERVÉS aux
   nobles (retour 2026-10-28). ASYMÉTRIE assumée : les lits des
   CONSTRUCTIONS restent non attribuables — convention inchangée, non
   visée par le retour.)
2. **Monuments pieux** : les « bâtiments de faction » n'existent plus
   comme donnée depuis le 2026-10-19 — l'ancienne loi (crédit de +4
   Science à la construction, `scienceParConstruction`) est retirée ;
   la nouvelle loi est un **EMPLACEMENT** : +1 place de Scientifique
   par bâtiment (catégorie Bâtiment, aménagements exclus) dans les
   villes de culture Déisme. (REMPLACÉ le même jour, retour arbitre
   Thibaut : « les bâtiments de faction vont revenir — laisse le
   Monuments pieux sur eux » : la loi ne compte plus TOUS les
   bâtiments mais les seuls **BÂTIMENTS DE FACTION**, identifiés par
   le marqueur `batimentDeFaction` du référentiel — marqueur
   dormant, aucune entrée ne le porte aujourd'hui, la loi compte 0
   emplacement jusqu'au retour des 19 constructions de faction.)
3. **Lavages de main** : modificateur additif de contraction
   (`maladieContractMod` −0,02), lu sur la culture PROPRE du personnage.
4. **Bourgeoisie facile** : le seuil bourgeois devient un PARAMÈTRE de
   `rangSocial` (`seuilBourgeoisCulture` : 80 pour le Communautarisme,
   100 ailleurs) ; `rangDe` (le rang affiché ET mécanique : conso/prod,
   mariage, hébergement, lois nobles) l'applique. Le seuil noble (250)
   ne bouge pas.
5. **Champs nourriciers** : le Fermier est déjà un métier `ete` — le
   bonus suit la même saison ; × multiplicateur de rang, avant taxes
   (même pattern que le bonus Ponton/Pêcheur).
6. **Foi supérieure / Conseil des Sages / Corps de fer (Or)** : lois
   d'HABITANT agrégées par `loisHabitants` (canal « Régimes &
   cultures » du récap, étape 3septies avec la loi du régime ; le
   Tourisme luniste compte dans « stock = production »). « Noble » =
   le rang `rangDe` (noblesse de naissance incluse).
7. **Caravanes** : le cap `maxRoutesJoueur` est PAR JOUEUR — le « cap de
   cette ville » se traduit par **+1 au cap du joueur par ville sethiste
   qualifiée** (≥3 aménagements). Le cap reste une annonce, jamais
   bloquant.
8. **Corps de fer (Garnison)** : le +10 est une valeur d'ÉTAT qui **SE
   CUMULE** au défaut moteur `garnisonParGarde` (un Garde zélotiste =
   20) ; le +0,2 Or/tour est un flux (banque des lois d'habitant).
9. **Ferveur martiale** : malus MONDIAL permanent — dès qu'au moins une
   ville de culture Zélotisme existe (villes des JOUEURS, cités libres
   hors champ), chaque habitation qui n'est PAS de cette culture perd
   20 × rang de l'habitation, appliqué UNE fois par habitation (pas de
   cumul si plusieurs villes zélotistes), **plancher 0**. La ligne
   « culture » apparaît dans le détail de garnison.

## Refonte des régimes — 8 lois (arbitrages Thibaut, 2026-10-29)

Proposition de Thibaut (4 régimes politiques × 2 lois), revue puis actée.
**Principe réaffirmé par Thibaut** : un bonus de VILLE s'applique au
joueur qui CONTRÔLE la ville ; un bonus d'HABITANT s'applique à
l'habitant porteur, donc au joueur qui le possède (ex. Sethisme : les
Caravanes créditent le propriétaire de la ville, la Science des nobles
sethistes suit le noble où qu'il vive). **Périmètre** : chaque loi est
lue par le MOTEUR là où elle agit — la VOIE BANQUE est CLOSE pour les
régimes (source `regime` retirée du registre, 84 → 83 règles) ;
Élections et Droit Divin étaient déjà codées, Conscription existait en
texte depuis l'origine mais n'avait JAMAIS été codée.

### Les 8 lois (défauts du référentiel)

| Régime | Loi 1 | Loi 2 |
| --- | --- | --- |
| Autoritarisme | **Conscription** — prix de levée d'armée −10 Or par rang du pays | **Frontières closes** — départs migratoires ×0,8 (20 % de chances de moins de partir) |
| Socialisme | **Terre d'accueil** — +1 Or par migrant arrivant | **Redistribution** — bourgeois 1 / nobles 2 Nourriture par tour |
| Démocratie | **Élections** — sacre d'avènement gratuit | **Le pouvoir du peuple** — +5 Bonheur par habitation |
| Monarchie | **Droit Divin** — +1 serment | **Vassaux dévoués** — tribut reçu ×1,05 |

### Arbitrages et interprétations actés

1. **Conscription** : −10 Or × rang du PAYS (`rangPaysNiveau` :
   Baronnie 1, Comté 2, Duché 3, Royaume 4, Empire 5 — hors échelle 0)
   dans `prixArmee`, CUMULÉ à la réduction de ville (Terrain
   d'entraînement −10), PLANCHER 0. La levée reste payée par le joueur
   qui lève, via ses propres ressources.
2. **Frontières closes** : multiplicateur ×0,8 sur la probabilité de
   DÉPART du tirage migratoire (les arrivées ne changent pas).
3. **Terre d'accueil** : +1 Or par migrant ARRIVANT — foyer ENTIER (un
   foyer de 3 comptant 3 migrants), déménagements INTERNES inclus,
   crédité au joueur DESTINATAIRE, une ligne de log par migrant.
4. **Redistribution** : la consommation passe par
   `consoNourrHabitant(c, C, regime?)` — bourgeois 1 (défaut 2),
   nobles 2 (défaut 4) Nourriture/tour. (REMPLACÉ/historisé :
   l'ancienne loi Socialisme de la banque « Pour le peuple » était la
   dernière règle vivante de la source `regime`.)
5. **Élections** : sacre d'avènement GRATUIT (structurelle :
   `engine/sante.ts`, `fDemocratie`) — déjà codée depuis l'origine.
6. **Le pouvoir du peuple** : +5 Bonheur par HABITATION du joueur,
   plafonné à 100 (`bonusBonheurRegime` + `bonheurVilleComplete`
   min(100, …)).
7. **Droit Divin** : +1 SERMENT (structurelle : `engine/tour.ts`,
   `bonusMonarchie`) — déjà codé.
8. **Vassaux dévoués** : le tribut REÇU est ×1,05 — le vassal paie SA
   part (la différence est CRÉÉE : aucun vassal ne paie plus, seul le
   suzerain reçoit davantage).
9. **(RETRAIT banque)** : la source `regime` quitte le registre —
   `reglesRegimes`/`effetsRegime` supprimés ; anciennes lois
   « garnison des habitations +15 par rang d'habitation »
   (`garnisonParRang`) et « +5 Nourriture d'été pour champs et
   rizières » (`nourrEteChampRiziere`) REMPLACÉES/historisées (git).
   Le canal du récap ressources est RENOMMÉ « Lois des cultures »
   (clé `loisCultures` — il ne porte plus que les lois d'HABITANT des
   cultures ; l'ancienne clé `regimesCultures` reste orpheline dans
   les vieux historiques pour ne pas corrompre les sauvegardes).
10. **Paramétrage intégral** : les 7 montants chiffrés
    (`leveeOrParRangPays` 10, `departHabitantsMult` 0,8,
    `orParMigrant` 1, `consoNourrBourgeoisRegime` 1,
    `consoNourrNobleRegime` 2, `bonheurParHabitation` 5,
    `tributVassalMult` 1,05) vivent dans le référentiel — éditables
    via l'onglet Régimes des Paramètres et visibles dans le wiki
    Référentiels (colonne « Loi chiffrée »).

## Classes sociales des villes — l'inventaire social (retour Thibaut, 2026-10-28, 6e retour du jour)

Thibaut demande un tableau des classes sociales PRÉSENTES dans chaque
ville, sous le tableau des métiers. Même esprit que « Cultures
présentes » : une photographie sociale de la ville.

### Arbitrages et interprétations actés

1. **Classes présentes seulement** : une classe sans habitant dans la
   ville ne s'affiche pas (cohérent avec Cultures présentes et avec
   les tableaux métiers récents) ; ville vide → « aucun habitant ».
2. **Ordre hiérarchique** : noble, puis bourgeois, puis roturier —
   du sommet de l'échelle vers le bas, comme la colonne Rang du
   panneau Population.
3. **Le rang suit la règle moteur `rangDe`, sans redéfinition** :
   noble de NAISSANCE (dynastie noble) ou prestige ≥ 250 ; bourgeois
   ≥ 100 ; roturier sinon. La refonte 12 lois s'applique donc
   TELLE QUELLE : un habitant Communautarisme passe bourgeois dès 80
   (« Bourgeoisie facile ») dans ce tableau comme partout ailleurs.
4. **Colonnes** : classe · nombre de vivants · part en % des vivants
   de la ville (même convention d'arrondi que les cultures) ;
   la classe Noble en gras, les autres en neutre.
5. **Position** : colonne droite de la carte de ville, SOUS le
   tableau des métiers (le wrapper d'empilement sert désormais aux
   deux colonnes — filets identiques entre tous les tableaux).

## Dogmes de culture — paliers de Tourisme (arbitrages Thibaut, 2026-10-30)

Quand une CULTURE (pas un joueur) atteint un palier de Tourisme,
le joueur ayant le plus de Tourisme dans cette culture — le
PONTIFE — choisit un DOGME qui affecte les
habitants ou les villes de cette culture. La MISE EN FORME a été
codée en 1re séance (fondations, table vide) ; en 2e séance du
30/10, les **12 DOGMES DÉFINITIFS retenus par Thibaut** sont entrés
au référentiel et leurs effets sont BRANCHÉS MOTEUR.

1. **Paliers** : un palier tous les 50 de Tourisme (paramètre
   éditable `palierTourismeDogme`, groupe Culture) — 50, 100, 150…
   Un dogme à CHAQUE palier ; les dogmes se CUMULENT à l'infini,
   jamais retirés, jamais remplacés.
2. **Tourisme d'une culture** : SOMME des valeurs de Tourisme des
   villes de cette culture, TOUS JOUEURS confondus, SANS les cités
   libres. Même lecture que le tableau de production de la ville
   (`productionVille`, canal « total »).
3. **Pontife** (rebaptisé au 6e retour, 2026-10-30 — arbitrage
   Thibaut « remplace dominant par pontife » : le rôle s'appelait
   « dominant » dans les arbitrages du 30/10) : le joueur dont les
   villes de la culture totalisent le plus de Tourisme — le choix
   du palier lui revient au moment du choix (il peut CHANGER d'un
   palier à l'autre ; égalité : plus petit n° de joueur,
   déterminisme). Le dogme est inscrit au nom du pontife, pas de
   l'appelant.
4. **Cumul** : dogmes, lois et effets de culture se CUMULENT.
5. **Choix validé** : le dogme doit exister dans la table
   `dogmes` du référentiel POUR CETTE culture — les 12 dogmes du
   30/10 sont GÉNÉRIQUES (`culture: '*'` : proposés à toute
   culture). Un dogme est UNIQUE par culture : le cumul à l'infini
   porte sur des dogmes DIFFÉRENTS, jamais le même deux fois
   (`choisirDogme` refuse le doublon).

**Distinction** : les seuils `tourismeSeuils` du référentiel
(Rang I/II/III à 100/180/340) sont les PONTIFICATS, par JOUEUR —
mécanisme distinct des dogmes, par CULTURE, cumulables à l'infini.

### Les 12 dogmes (défauts du référentiel, 2e séance du 30/10)

Tous GÉNÉRIQUES (`culture: '*'`) ; les chiffres vivent dans le
champ `effets` de la table (source de vérité : éditer la valeur au
référentiel change l'effet des dogmes DÉJÀ pris, lu par type par
`effetsDogmeCulture`).

| Dogme | Effet (type référentiel, valeur) |
|---|---|
| Dogme du Travail | travailNourriture +1 — sans-emplois de la culture : +1 Nourriture/tour (avant taxes, sans multiplicateur de rang) |
| Dogme de la Famille | fecondite +0,1 — fécondité ×1,1 pour les personnages de la culture, CÔTÉ HOMME ET CÔTÉ FEMME : chaque époux apporte SA part de fécondité au JET de conception (un époux porteur multiplie sa part) — mais la fécondité AFFICHÉE d'une épouse ne monte jamais à cause de la culture de son mari (5e retour) |
| Dogme de la Patrie | gardeParHabitation +2 — cap de Garde +2 dans les villes de la culture |
| Dogme de l'Égalité | consoNourrBourgeois 1 — les bourgeois de la culture consomment 1 Nourriture (FIXE : l'emporte sur régime et défaut) |
| Dogme de la Solidarité | taudisParHabitation +5 — +5 Taudis par habitation de la culture (lits attribuables, entrée séparée de la loi) |
| Dogme de la Fraternité | AUCUN effet moteur — révoltes −20 % : la mécanique des révoltes n'est PAS implémentée (le dogme est au référentiel, son effet viendra avec elle) |
| Dogme de la Liberté | bonheurVille +10 — +10 Bonheur dans les villes de la culture (avant le plafond 100) |
| Dogme de la Santé | maladieContractMod −0,05 — −5 points de contraction pour les personnages de la culture |
| Dogme de l'Évangile | pressionCulture +0,1 — poids de la culture ×1,1 dans le tirage de conversion culturelle (le poids du TIRAGE pondéré par le tourisme, lecture 2026-11-16 ; sous la V2 du 14/11 c'était le poids final, présence locale incluse) |
| Dogme de la Mère Patrie | tributVassal +0,05 — tribut REÇU par un suzerain de la culture ×1,05 (les DEUX chemins : fin de tour et impôt manuel ; le vassal paie SA part, la différence est créée) |
| Dogme des Guerres Saintes | garnisonHorsCulture −40 — garnison des villes d'une AUTRE culture −40, une fois PAR culture porteuse (les villes porteuses sont protégées, plancher 0) |
| Dogme du Nationalisme | conversionLocale +0,15 — habitants d'autres cultures vivant dans une ville de la culture : +0,15 × poids des autres cultures AJOUTÉ au poids de la culture d'accueil dans le tirage de conversion (pas de jet séparé) |

### Interprétations d'implémentation (à arbitrer)

- **Loi d'habitant vs loi de ville** : Travail, Famille, Égalité et
  Santé portent sur la culture PROPRE du personnage, où qu'il vive
  (même lecture que la loi « Lavages de main » du Déisme) ;
  Patrie, Solidarité, Liberté, Évangile et Nationalisme portent sur
  la culture de la VILLE ; Guerres Saintes et Mère Patrie sur les
  cultures porteuses au MONDE (garnison / tribut).
- **Égalité** : le dogme FIXE la consommation (1), il l'emporte
  sur la loi de régime et le défaut moteur ; sans `state` (cités
  libres), le dogme n'est pas consulté.
- **Famille** (correctif arbitre 30/10, 4e retour : « le
  multiplicateur est côté homme et femme » ; PUIS 5e retour : « le
  calcul de la conception prend en compte la fécondité homme et la
  fécondité femme — une femme n'a pas à gagner en fécondité si son
  mari est d'une culture féconde ») : chaque personnage porte la
  fécondité de SA culture propre (côté homme et côté femme). Le JET
  de conception (qui multiplie la fécondité homme et la fécondité
  femme) fait intervenir chaque époux avec le dogme de SA culture :
  un mari porteur multiplie SA part dans le JET (une épouse
  non porteuse conçoit ×1,1 avec lui), un couple porteur des deux
  côtés conçoit ×1,21. Mais la fécondité AFFICHÉE d'une épouse
  (computeFecondite) ne monte JAMAIS à cause de la culture de son
  mari — le facteur de l'époux de l'affichage ne porte plus son
  dogme.
- **Nationalisme** (correctif arbitre 30/10, 4e retour : « ce n'est
  pas un nouveau jet, mais pris en compte dans le test de
  conversion culturelle déjà présent ») : PAS de tirage séparé —
  dans le tirage pondéré existant, la culture d'accueil gagne
  +0,15 × le poids total des autres cultures. Les chances en plus
  ne mènent QUE vers la culture d'accueil (jamais une tierce
  culture), et le log est l'entrée de conversion normale.
- **Portée générale** (confirmée par l'arbitre) : aucun dogme
  n'a d'effet sur les personnages des autres cultures — seuls les
  habitants de la culture porteuse (loi d'habitant) ou les villes
  de la culture (loi de ville) sont touchés, selon la ligne du
  tableau ci-dessus.
- **Mère Patrie** : la culture du SUZERAIN compte (tribut reçu),
  pas celle du vassal — la différence ×1,05 est CRÉÉE pour le
  suzerain (même arbitrage que la loi « Vassaux dévoués »).
- **Guerres Saintes** : à montant FIXE (pas × rang, contrairement
  à la Ferveur martiale), cumulées entre cultures porteuses,
  plancher 0 ; les cités libres ne portent pas la protection.
- **Fraternité** : zéro effet moteur tant que les révoltes
  n'existent pas — retour Thibaut explicite « non implémenté ».
- **Pas d'annonce de palier au journal de fin de tour** (choix
  maintenu) : l'entrée « Culture » part du CHOISIR du pontife ;
  une annonce répétée tant que le choix pend serait du bruit.

**Affichage** : carte « Culture du pays » (page Pays) — total
Tourisme de la culture tous joueurs, palier en cours, dogmes pris
(avec la description du référentiel), paliers en attente (badge
warn + pontife) et CHOIX INTERACTIF : le pontife clique un
dogme disponible par palier en attente (mutateur
`choisirDogmeJoueur` de PlayerView → `choisirDogme` valide et
journalise ; un refus part au journal « Système »). La carte
« Dogmes de culture » du wiki (onglet Tourisme, page
Référentiels) montre la table complète — retour de la carte
retirée le 24/10. L'annonce de palier à chaque fin de tour reste
non codée (choix ci-dessus).

**ONGLET « Dogmes » (5e retour arbitre Thibaut du 30/10 : « il
faudrait un onglet Dogmes, au même titre qu'un onglet royaume et
Pays »)** : nouvelle section de premier niveau de la navigation
(🕯 Dogmes, entre Pays et Population), avec la barre J1..J8 —
vue TOUTES CULTURES PRÉSENTES : une carte par culture (Tourisme
moteur, paliers franchis, pontife, dogmes pris avec descriptions,
paliers en attente et CHOIX INTERACTIF quand le joueur sélectionné
est pontife — même mutateur généralisé à toute culture), plus la
table complète du référentiel (12 dogmes, effets moteur, cultures
qui les ont pris). La carte « Culture du pays » de la page Pays
reste inchangée.

**Historique** : un ancien système de dogmes (effets d'affichage
Pontife/Fidèles, jamais branché moteur) a été retiré le 2026-10-24
« un éventuel retour des dogmes repartira de zéro » — c'est ce
retour ; la purge cfgOf ne retire plus que les entrées ANCIEN
format (sans champ `culture`), le nouveau format passe.

**6e retour (2026-10-30) — « pontife » + correctif de la table vide** :
(1) arbitrage Thibaut « remplace dominant par pontife » : le rôle
« joueur ayant le plus de Tourisme dans la culture » s'appelle
désormais le PONTIFE — renommé partout (UI, journal, moteur,
identifiants : `joueurPontifeCulture`), la logique est inchangée
(le terme « dominant » reste cité dans les arbitrages historiques
ci-dessus et le journal technique, append-only). (2) INCIDENT
signalé par Thibaut : « je n'arrive pas à choisir de dogme,
la table du référentiel est vide » — les configs sauvegardées
AVANT le 24/10 portent la table `dogmes` à l'ANCIEN format ;
la purge de cfgOf la filtrait en table VIDE, qui (une fois
convergée et re-sauvegardée) ÉCRASAIT les 12 dogmes du défaut à
chaque relecture : l'onglet Dogmes voyait un référentiel vide et
n'offrait aucun choix. Correctif (cfgOf) : une table dogmes
absente, VIDE, ou tout ancien format retombe sur les DÉFAUTS du
référentiel ; seule une table au NOUVEAU format la masque — les
vieilles sauvegardes récupèrent les 12 dogmes d'elles-mêmes.
Verrouillé aux tests (config.test.ts : convergence + relecture ;
dogmes.test.ts : garde-fou réécrit). Amendement documenté : la
propriété « une table explicitement vidée par l'arbitre reste
vide » est retirée — pour vider le référentiel, on retire les
entrées du défaut, pas via une config vide.

**7e retour (2026-10-31) — les dogmes dans chaque culture de la
page Dogmes, plusieurs par ligne** : arbitrage Thibaut « il
faudrait que les dogmes à choisir soient dans l'onglet Dogmes et
plusieurs dogmes par ligne. En fait, il faudrait qu'il y ait les
dogmes dans chaque culture de la page Dogmes ». La carte de chaque
culture de l'onglet 🕯 Dogmes liste désormais TOUS les dogmes du
référentiel pour elle (entrées génériques « toutes cultures » ou
propres à la culture), TOUJOURS visibles, en GRILLE plusieurs par
ligne : chaque tuile porte le nom du dogme, sa description du
référentiel, et son état — PRIS (palier, choisi par qui, jamais
remplaçable) ou DISPONIBLE ; le bouton « Choisir » n'apparaît que
si le joueur sélectionné est le pontife avec un palier en attente
(les tuiles restent affichées, sans bouton, pour les autres — on
voit les dogmes de CHAQUE culture sans changer de joueur). Un
dogme pris retiré du référentiel entre-temps reste affiché
(« plus au référentiel. Jamais remplaçable »). La table complète
du référentiel (12 dogmes, effets moteur, « Pris par ») reste en
bas de page. Remplace l'ancien bloc conditionnel « pris listés +
choix uniquement si pontife sélectionné ». Verrouillé au test de
rendu DogmesView (grille présente, une tuile par dogme × culture,
« Disponible » rendu).

**8e retour (2026-11-01) — le choix des dogmes retiré de l'onglet
Pays** : arbitrage Thibaut « retire le choix des dogmes de
l'onglet pays ». Le CHOIX interactif vit désormais UNIQUEMENT dans
l'onglet 🕯 Dogmes (dogmes en grille par culture, 7e retour). La
carte « 🛕 Culture du pays » de la page Pays redevient LECTURE
SEULE : Tourisme de la culture, paliers franchis, dogmes pris avec
descriptions — la prop `choisir` de CulturePays, le mutateur
choisirDogmeJoueur de PlayerView, les boutons « Choisir » et les
mentions interactives (« c'est à toi de choisir », « à choisir
par X ») sont retirés ; un simple pointeur « le choix du dogme se
fait dans l'onglet 🕯 Dogmes » s'affiche quand un palier attend.
Le mutateur moteur choisirDogme est INCHANGÉ (utilisé par
DogmesView) — aucune règle de fond ne change.

**Bonus du pontife — le PÈLERINAGE (arbitrage Thibaut, 2026-11-01)**
: « j'aime bien l'idée des pèlerinages, les habitations de la
culture renvoie 5% de leur production au pontife, comme pour les
taxes ». Implémenté (étape 3quindecies de FinDeTour,
`engine/pelerinage.ts`) :

1. **QUI PAIE** : toutes les habitations de la culture, chez TOUS
   les joueurs, Y COMPRIS celles du pontife (net nul chez lui,
   mais comptées — l'homogénéité prime sur l'exonération).
2. **COMBIEN** : `pelerinageTaux` (défaut 5 %, paramètre « Culture »)
   de TOUTE la production de chaque habitation — Or, Nourriture,
   Science (« comme pour les taxes »). Lecture moteur :
   `productionVille(ville)` canal « total » — la production
   réellement créditée au tour (bâtiments + aménagements + été +
   autres + villageois). Une ressource DÉFICITAIRE pour la ville
   (total ≤ 0) n'est pas dimée : la dîme ne rembourse jamais.
3. **PRÉLÈVEMENT RÉEL** : les parts SORTENT du stock du
   propriétaire et ENTRENT au stock du pontife, ressource par
   ressource — pattern tribut de vassalité, PAS de création d'Or
   (motif « différence créée » de la Mère Patrie rejeté pour ce
   flux). Les stocks peuvent passer négatifs.
4. **QUI REÇOIT** : le PONTIFE de la culture (le plus de Tourisme,
   `joueurPontifeCulture`), ÉVALUÉ AU MOMENT DU PRÉLÈVEMENT — le
   flux suit le siège, pas la personne : un changement de pontife
   déroute la dîme dès le tour suivant.
5. **QUAND** : chaque fin de tour, APRÈS le calcul des productions
   et AVANT le moteur de population. **Activation** : uniquement
   après le 1er dogme pris par la culture — pas de culte établi,
   pas de dîme (une culture dont le Tourisme retombe à 0 garde ses
   dogmes et paie toujours ; seule l'absence de destinataire —
   pontife undefined — suspend la dîme).
6. **C'EST UNE DÎME, PAS UNE TAXE** : le bonus Grand Chambellan
   « +10 % de taxes reçues » NE S'Y APPLIQUE PAS (recommandation
   arbitre acceptée) ; le dogme Mère Patrie (tributVassal) ne
   touche que les tributs vassaux. Le montant est EXACTEMENT
   taux × production, sans aucun multiplicateur.
7. **VISIBILITÉ** : un log « 🕯 Pèlerinage » PAR VERSEMENT (payeur,
   Or/Nourr./Science versés, pontife, culture) + canal
   « Pèlerinage » du récap de production (page Pays : colonne du
   récap par tour, colonne du récap dernier tour, lignes payé/reçu
   de l'origine des apports) — solde net, négatif = payée,
   positif = reçue.
8. **Un seul flux par culture** : plusieurs dogmes pris n'ouvrent
   pas la dîme plusieurs fois — la dîme est UN prélèvement par
   culture et par tour.

**Table de l'ordre des effets de tour (demande Thibaut, 2026-11-01)**
: « dans la page du référentiel, ajoute une table qui précise
l'ordre de calcul des effets de tour ». NOUVEL onglet « Ordre du
tour » du wiki des Référentiels (entre « Cités libres » et
« Victoires ») : table des 20 étapes de FinDeTour (numéro
historique, nom, description) LUE DEPUIS LE MOTEUR — registre
`ETAPES_TOUR` exporté de `engine/tour.ts`, verrouillé par
`engine/tour.test.ts` (numéros + noms exacts) et par le test de
rendu R3 du wiki (chaque étape du registre rendue avec son nom ;
taux du tribut vassal et de la dîme affichés en valeur LIVE des
paramètres). Le pèlerinage y figure comme étape 3quindecies ;
les étapes retirées (événements, cartes dynastie, consommation
d'habitations, bonus de faction, progrès) n'y figurent plus —
l'historique vit dans git et le journal technique.

## Émissaires des bâtiments : Délégation, Chancellerie, Ambassade (arbitrage Thibaut, 2026-11-03)

**Retour Thibaut** : trois nouveaux bâtiments de CHÂTEAU, chaîne de
tiers d'émissaires « tant que ce bâtiment est construit » :
- **Délégation** (tier 1) : 10 Or + 4 Soie — **+1 émissaire** tant
  que construite ;
- **Chancellerie** (tier 2, Délégation requise) : 20 Or + 4 Pierres +
  6 Soies — REMPLACE la Délégation — **+2 émissaires** tant que
  construite ;
- **Ambassade** (tier 3, Chancellerie requise) : 40 Or + 4 Charbons +
  10 Soies — REMPLACE la Chancellerie — **+4 émissaires** tant que
  construite.

**Modélisation** (patron `routesApportees` de l'Échoppe, valeur
d'ÉTAT « tant que construit ») :
- nouveau champ **`emissairesApportes`** du référentiel
  (`ConstructionRef`), lu par `emissairesApportesConstructionRef`
  (constructions.ts) — le résumé affichable (picker « + Construire »,
  badges de la carte de ville, wiki Référentiels → Bâtiments) montre
  « +1/+2/+4 émissaire(s) » ;
- comptage par joueur : **`emissairesBatimentsJoueur`**
  (batiments.ts) somme le champ sur toutes les villes du joueur
  (groupe Ville/Château), en réutilisant la mécanique des
  REMPLACEMENTS (`batimentsRemplaces`) : **le tier remplacé ne
  compte PLUS** — la Chancellerie neutralise le +1 de la Délégation,
  l'Ambassade le +2 de la Chancellerie ; les bonus se CUMULENT
  entre villes ;
- la réserve MOBILISABLE du joueur = `p.emissaires` (réserve
  MANUELLE, revue 2026-10-15) **+** ce bonus : la carte
  « Réserves d'émissaires » (cités libres) affiche
  « +N (bâtiments) → M mobilisables », et le placement
  (`changerEmissaires`) vérifie la limite sur cette réserve totale
  — un débit plafonne la réserve manuelle à 0 (le bonus absorbe,
  placement « à crédit » autorisé) ; un émissaire déjà PLACÉ dans
  une cité libre y reste même si le bâtiment disparaît ;
- familles/rangs : les trois entrées vivent au référentiel en
  famille **Economique** (cohérente avec l'Échoppe), groupe
  Château, rangs minimums 1/2/3 (Motte / Donjon / Forteresse) —
  convention des tiers des aménagements.

**Verrous** : `engine/emissaires.test.ts` (Délégation +1 ;
Chancellerie remplace → +2 seul ; Ambassade remplace → +4 seul ;
chaîne complète → +4 ; cumul multi-villes ; bâtiment sans
émissaires = 0 ; libellés « +N émissaire(s) ») ; compteurs du
référentiel amendés dans `state/config.test.ts` (51 bâtiments,
25 de rang ≥ 2).

## 2026-11-03 (retour n° 2 du jour) — VAGUE TIER 3 : 20 bâtiments (Barraquements, Responsable des voies, Banlieue, Complexe d'exploitation maritime, Usine, Plateforme commerciale, Commanderie, Ecole supérieure, Institut de recherche, Hôpital, 6 guildes)

**Retour Thibaut** (texte exact, tier 3 Militaire / Économique /
Guildes) : « Barraquements (les deux) : requiert caserne, 25 Or +
4 Fer. +4 emplacements de Garde. Responsable des voies, 30 Or +
6 Soie. les case à 3 cases ou moins de cette habitation ne
coûtent qu'un PM à franchir. Banlieue (les deux) : Quartier
intermédiaire requis, 40 Or + 10 Fer + 10 Fer. +40 Maisons. » —
coquille « 10 Fer + 10 Fer » corrigée en **40 Or + 10 Fer +
10 Bois** (arbitrage Thibaut) ; puis le lot Économique (Complexe
d'exploitation maritime +24 Commerçant, Usine, Plateforme
commerciale +2 routes, Commanderie +10 Artistes, Ecole
supérieure, Institut de recherche +8 Scientifiques, Hôpital +10
Guérisseurs) et les six guildes de classe (bourgeois, marchands,
marins, diplomates, évangélistes, savants).

**Le référentiel passe de 51 à 71 bâtiments** (93 → 113
constructions) : 9 entrées Ville, 11 entrées Château, toutes rang
minimum 3 (Grande Cité / Forteresse), familles Militaire /
Economique / Guilde. « les deux » = versions Ville ET Château
(Barraquements, Banlieue, Hôpital, Guilde des bourgeois) ;
« Complexe d'exploitation maritime » = VILLE, coût arbitré
Thibaut **50 Or + 10 Bois + 4 Fer** (pas de paramètre cotier) ;
Responsable des voies = château. Orthographe « Barraquements »
conservée telle quelle.

**Arbitrages de modélisation** :
- **règle « le remplacé ne compte plus » GÉNÉRALISÉE** aux
  valeurs d'état : nouvelle primitive `batimentsActifsVille`
  (batiments.ts, réutilise `batimentsRemplaces` privé) branchée
  dans `emplacementsMetierVille` (caps de métiers),
  `maxRoutesJoueur` (routes apportées) et
  `domicilesApportesVille` (domiciles) — sans elle, Complexe +
  Guilde des marins = cap 64 Commerçants au lieu de 40,
  Plateforme + Guilde des marchands = +4 routes au lieu de +2 ;
- **modificateurs de PAYS** (`modificateursPaysJoueur`,
  interface `ModificateursPays`) : 6 nouveaux champs de
  `ConstructionRef` — `multProductionBourgeois` (Guilde des
  bourgeois : ×1,5 ADDITIONNEL au multiplicateur de rang,
  cumul multiplicatif par instance → ×2,25 pour un bourgeois),
  `bonusMetierParHabitant` (Guilde des marins : +0,5 Or par
  Commerçant, avant taxes, × mult de rang — patron Ponton),
  `multRevenusCommerce` (Guilde des marchands : ×1,5 DANS
  `effetsCommerceJoueur`, source unique stock + récap),
  `tributVassalPlus` (Guilde des diplomates : +5 % sur les DEUX
  chemins du tribut, vassal paie SA part, différence CRÉÉE —
  patrons Mère Patrie / Vassaux dévoués), `conversionLocalePlus`
  (Guilde des évangélistes : poids de la culture de la ville ×1,1
  pour les habitants de cette ville dans le tirage de conversion —
  « poids dans la conversion ×1.1 », pattern exact de l'Évangile
  appliqué à la culture d'accueil, TRANSFORMATION 2026-11-16 :
  l'ancien « +10 % vers la culture de la ville » du pattern
  Nationalisme est retiré), `scienceProfesseurPlus`
  (Guilde des savants : part de taxe Science du Professeur 0,10 →
  0,15) ;
- **effets de PLATEAU** (`effetPlateau`, texte d'affichage
  uniquement) : Responsable des voies (cases à ≤3 : 1 PM) et
  Guilde des marchands (portée des routes +6 cases) — la portée
  se règle À LA MAIN sur le plateau, AUCUNE lecture moteur ;
- **chaînes de tiers** : Guilde des marchands remplace la
  Plateforme commerciale (routes +2 conservées), Guilde des
  marins remplace le Complexe, Guilde des diplomates remplace
  l'Ambassade (émissaires +7 — le +4 de l'Ambassade ne compte
  plus), Guilde des évangélistes remplace la Commanderie, Guilde
  des savants remplace l'Institut de recherche ; Ecole
  supérieure remplace l'Ecole INTERMÉDIAIRE (arbitrage
  Thibaut — le texte disait « élémentaire », la chaîne est
  intermédiaire → supérieure, `ecoleRang` 3) ;
- toutes les guildes consomment 1 Charbon par tour (canal
  `effets`, patron Guilde des artisans de la terre), la Guilde
  des évangélistes produit Tourisme +70 (canal `effets`).

**Verrous** : `engine/tier3.test.ts` (7 tests : agrégat
`modificateursPaysJoueur` identités → guildes → cumuls ×2,25 →
diplomates émissaires +7 l'Ambassade neutralisée → conversion
+0,1 ; `batimentsActifsVille` caps Complexe→marins +16 pas +40,
Ecoles +2/+1, routes +3 pas +5 ; `detailGainsVille` chasseurs
2/3/4,5, commerçant 1→1,5 Or, part Science 0,10→0,15 ; commerce
×1,5 avec la vraie fixture 2 joueurs ; tribut vassal ×1,05 sur
les DEUX chemins ; conversion dans le tirage avec une guilde de
TEST injectée, la vraie portant Tourisme +70 qui polluerait la
pression ; libellés des guildes dans `resumeConstruction`) ;
compteurs du référentiel amendés dans `state/config.test.ts`
(71 bâtiments, 45 de rang ≥ 2).

**Diagnostic** : `diag-out.txt` régénéré (101 règles au total —
18 règles de bâtiments en plus : placesMetier 71 → 82, logements
47 → 51, fluxVille 9 → 15).

## 2026-11-04 — Convention d'affichage : l'italique signale ce qui n'est pas pris en compte par le moteur

**Arbitrage Thibaut (retour du 2026-11-04)** : les descriptions d'effets
NON pris en compte par le moteur — effets de plateau, arbitrés à la main
au plateau — s'affichent en ITALIQUE partout où un résumé d'effets est
rendu (picker « + Construire », wiki Référentiels).

Implémentation : `resumeConstruction` (engine/constructions.ts) enveloppe
le champ `effetPlateau` du marqueur `*…*` — le texte est inchangé, seul
le rendu change ; `TexteAvecItalique` (components/ui.tsx) sépare les
segments marqués et les rend en `<i>` (Picker.tsx,
reference/OngletsBatiments.tsx). Concerne aujourd'hui le Responsable des
voies (cases à 3 cases ou moins : 1 PM) et la Guilde des marchands
(portée des routes +6 cases) ; toute future entrée `effetPlateau`
héritera du même affichage.


## Merveilles naturelles (fiches Thibaut 2026-10-25)

Tier SPÉCIAL des aménagements : aménageables comme un aménagement
de base (coût uniforme **12 Or + 5 Bois**), **jamais améliorables**
(aucun tier 2/3). Groupe « Merveille naturelle », catégorie dédiée
du picker « + Aménager une case… ».

- **Caverne de la tisseuse** : +1 Soie PAR RANG d'habitation
  (Hameau 1, Cité 2, Grande Cité 3) — champ `effetsParRang`,
  moteur × rangNiveau de la ville porteuse.
- **Jardins Flamboyants** : +10 Bonheur dans l'habitation — champ
  `bonheurApporte`, cumulable, plafonné par le min(100) du bonheur.
- **Pic Ascendant** : +1 Science/tour (flux) ; siège −30 garnison
  (effet de PLATEAU, italique).
- **Ruines de Seth** : +2 Or, +10 Tourisme par tour.
- **Sépulcre du Rayonnant** : +20 Garnison (valeur d'état — les
  aménagements rejoignent le canal garnison des bâtiments) et
  +10 Taudis (canal logements).
- **Trésor du roi sorcier** : +1 route commerciale (champ
  `routesApportees` — les aménagements rejoignent le cap).
- **Coeur Ancestral** : +1 émissaire tant que possédée (champ
  `emissairesApportes`, suivi plateau).
- **Echine du dragon** : +1 Charbon, +1 Fer par tour.
- **Pilliers Célestes** : armées +1 PM (effet de PLATEAU, italique).
- **Antre de Magmadon** : levée d'armée −15 Or dans cette
  habitation (champ `reductionLeveeArmee` — les aménagements
  rejoignent le canal de réduction).

Implémentation : fiches 2026-10-25, `merveillesNaturelle.test.ts`
(9 tests). Les canaux banque existants (effets/logements/routes/
émissaires/réduction) sont réutilisés ; DEUX nouveaux champs
données : `effetsParRang` (production × rang) et `bonheurApporte`
(bonheur des constructions). Les sites de consommation (garnison,
réduction de levée, cap de routes) lisent désormais les
AMÉNAGEMENTS en plus des bâtiments.

## Métiers de la nourriture — recalibrage (arbitrage 2026-11-11)

- **Fermier** : **+15 Nourriture par tour, ÉTÉ seulement** (était
  +10 depuis le 2026-11-01 — historique du jour : 5 le matin, 15
  l'après-midi, 10 le soir ; retour à 15) ;
- **Chasseur** : **+2 Nourriture par tour** (inchangé — déjà à 2
  depuis le recalibrage précédent) ;
- **Éleveur** : **+4 Nourriture par tour** (était +2 ; le +0,5
  Bétail de la fiche précédente est conservé).

Le garde-fou cfgOf migre les anciens défauts du Fermier (5, 10,
15) vers le défaut courant — la config mondiale du salon en cours
 passe à +15 sans republication.


## Ordre de résolution des tours (arbitrage 2026-11-11)

Principe directeur : **« ce que je vois en clôturant est ce qui
produira »** — les revenus se calculent sur la population telle
que le joueur la voit ; tout ce qui fait bouger la population se
joue APRÈS le crédit des revenus.

Ordre (runTurn) :
1. **Purge surnombre** (métiers retirés + caps) — AVANT les
   gains : un métier en surnombre ne produit JAMAIS ;
2. **Revenus des habitants** (métiers × taxes − conso), vassalité,
   crédit au stock ;
3. **Autres canaux** (bâtiments → pèlerinage, ordre inchangé) ;
4. **Population — phase A (les MORTS)** : mariages,
   vieillissement, métier à l'âge adulte, maladie/décès ;
5. **Migration par bonheur (les DÉPARTS)** — entre les morts et
   les naissances ;
6. **Population — phase B (les NAISSANCES)** : accouchements,
   conceptions, culture, domiciles, prestige ;
7. **Gouverneurs automatiques** — un gouverneur décédé est
   remplacé DANS LE MÊME TOUR ; le +10 % prend effet au tour
   suivant ;
8. **Places libres (réattributions)** — les postes libérés par
   les décès/départs sont repris dans le même tour, les nouveaux
   titulaires produisent au tour suivant ;
9. **Armées** (recrutement) ;
10. **Snapshot historique** (il porte la saison jouée) ;
11. **Changement de saison** — FIN de tour : les revenus se
    calculent dans la saison affichée pendant le tour (les
    effets de saison — Fermiers, Nourr-été — prennent effet au
    tour suivant la bascule) ;
12. **Tour suivant**.

Conséquences assumées (arbitre) : un mort du tour a produit une
dernière fois (il était vivant à la clôture) ; les Fermiers ne
produisent qu'à partir du 2e tour d'Été ; le bonus d'un
gouverneur nommé en fin de tour s'applique au tour suivant.

## Logements — trois arbitrages (2026-11-12)

1. **PLANCHER NOBLE** : un noble ne reçoit JAMAIS un domicile de
   qualité inférieure à la **Maison de notable** (qualité 3) —
   s'il n'y a plus de place noble (notable/Palais), le noble
   reste SANS domicile. Un noble hérité d'un Taudis (vieille
   partie) est relogé à la première attribution. Amendement au
   retour « 1 logement = 1 habitant » (2026-10-26) : il vaut
   pour les roturiers.
2. **La CAPITALE porte 8 Palais par défaut TOUT LE TEMPS** — en
   plus du stock de son rang, à la création ET à chaque
   changement de rang : les Palais ne disparaissent plus lors
   de l'amélioration de la capitale.
3. **PLUS AUCUN logement sur les AMÉNAGEMENTS** (les 14
   aménagements × tiers 1/2/3, 36 entrées nettoyées) — les
   aménagements n'ouvrent que des EMPLOIS. Les BÂTIMENTS gardent
   leurs logements (Poste de garde +10 Taudis, Quartier
   intermédiaire +20 Maisons…) ; les MERVEILLES NATURELLES
   gardent leurs effets (Sépulcre du Rayonnant +10 Taudis, fiche
   arbitre 2026-11-11) — à retirer aussi si l'arbitre le veut.

## Le texte des tables de référentiel fait foi au dépôt (convention 2026-11-12, retour Thibaut « je vois de vieux textes »)

**Constat** (retour Thibaut du 12/11) : les descriptions des régimes
politiques « ne font aucun sens » — il voyait les ANCIENS textes
(garnisons +15 par rang d'habitation, rizières) conservés par sa config
navigateur, à côté des MONTANTS chiffrés réalignés par la refonte
« 8 lois » du 29/10 ; même chose dans « Pays & rangs » avec des bonus
de fin d'été / fin d'hiver, hérités du modèle d'avant la refonte des
rangs du 14/10 (bonus saisonniers, ministres, Influence).

**Cause racine** : `migrerRegimes` complétait les montants mais
conservait le TEXTE `loi` tel quel (`loi: r.loi`) ; `migrerPaysRangs`
remplaçait la table au VIEUX format mais gardait telle quelle une
table au format neuf portant un champ `bonus` périmé. Le design vit
pourtant dans le DÉPÔT (règle du 19/10 : le dépôt est la référence
unique).

**Décision (convention, actée sur le même patron que le garde-fou
victoires — le texte du référentiel fait foi)** :
- `migrerRegimes` (config/defaultConfig.ts) : le texte `loi` d'un
  régime qui porte le nom d'un régime du référentiel est RÉALIGNÉ sur
  celui du référentiel à chaque chargement (cfgOf). Les MONTANTS
  réglés restent conservés (un 0 explicite reste une loi désactivée) ;
  un régime hors référentiel est conservé tel quel.
- `migrerPaysRangs` (config/defaultConfig.ts, désormais exportée et
  testée) : le champ `bonus` d'un rang qui porte le nom d'un rang du
  référentiel est RÉALIGNÉ sur ce dernier (vide à ce jour — le design
  des rangs féodaux n'a AUCUN bonus). Les coûts (Or/Nourriture/
  serments) réglés restent conservés ; un rang ajouté par l'arbitre
  (hors échelle du référentiel) est conservé avec son annotation.
- Paramètres (UI) : la colonne « Loi (texte) » de l'onglet Régimes et
  la colonne « Bonus » de « Pays & rangs » passent en LECTURE SEULE
  (les textes vivent dans le référentiel du dépôt ; seuls les
  montants chiffrés se règlent dans les paramètres).
- Verrous : 2 tests natifs dans engine/regimes.test.ts (réalignement
  des vieux textes, conservation des montants réglés, purge des
  champs morts ; bonus périmés réalignés, coûts et rangs arbitres
  conservés, vieux format à blocs → défauts).

## Routes commerciales : la copie voit aussi les emplacements de métier (correctif 2026-11-12, retour Thibaut « les routes ne permettent pas de copier un aménagement »)

**Constat** (retour du 12/11) : le Select « Aménagement copié » du
formulaire de route commerciale reste VIDE et l'ouverture refuse tout
(« n'a aucune production copiable ») — impossible d'ouvrir une route
vers la ville d'un autre joueur.

**Cause racine** : bug de garde, PAS un manque de fonctionnalité.
`amenagementsCopiables` (engine/commerce.ts) ne listait que les
aménagements à FLUX copiables (`ressourcesCopiables`) — or depuis la
vague 3a, les aménagements de base n'ont PLUS de flux : leurs apports
vivent dans les `emplacements` du référentiel ({metier, places} — Champ :
3 Fermier, Mine de Fer, Scierie…). Ne restaient copiables que les
quelques constructions à flux (merveilles naturelles, Hôtel de
tourisme…). Le mécanisme de copie d'emplacements EXISTAIT et marchait
déjà : `emplacementsRoutesVille` (engine/metiers.ts) ajoute les
emplacements de l'aménagement copié aux caps de la ville d'ORIGINE,
conformément au design ACTÉ le 2026-10-24 (« copier exactement un
aménagement, y compris ses emplacements de population »).

**Décision (correctif, retour au design acté)** :
- **Copiable = flux OU emplacements** : `amenagementsCopiables`
  accepte désormais un aménagement qui porte AU MOINS un emplacement
  de métier (`emplacementsCopiables`, places > 0). Le Select se
  remplit ; la garde refusante ne rejette plus qu'un aménagement sans
  flux NI emplacements (« n'a rien à copier (ni production, ni
  emplacements de métier) »), à l'identique dans `creerRouteCommerce`
  et `changerCopieRoute`.
- **Journal** : la description de la copie liste flux ET emplacements
  (« 3 place(s) Fermier »). Les emplacements se matérialisent TOUJOURS
  via les caps de la ville d'origine (ctx routes de `capMetierVille`),
  jamais crédités dans `effetsRouteProprietaire` — inchangé.
- **UI** (components/pays/CommerceRoutes.tsx) : colonne « Copie /
  tour (production + emplacements) » affichant sous la production les
  places copiées (« +3 place(s) Fermier (cap de la ville d'origine) ») ;
  paragraphes d'aide et label du champ reformulés (production le cas
  échéant + emplacements ajoutés aux caps).
- **Verrous** : 2 tests natifs dans engine/commerce.test.ts (Champ à
  emplacements seuls : il apparaît dans les copiables, la route
  s'ouvre, le cap Fermier de la ville d'origine gagne SES 3 places,
  le journal décrit « 3 place(s) Fermier » ; aménagement sans flux ni
  emplacements refusé, y compris par `changerCopieRoute`).

## Paliers de dogmes : le Tourisme des lois d'habitant compte (correctif 2026-11-12, retour Thibaut « le tourisme du lunisme n'est pas compté pour les dogmes »)

**Constat** (retour du 12/11) : un joueur luniste ne franchit pas
les paliers de Tourisme de sa culture alors que « Foi supérieure »
(+1 Tourisme par noble, référentiel) lui rapporte du Tourisme
chaque tour.

**Cause racine** : les paliers (`tourismeCulture`, `joueurPontifeCulture`
— engine/dogmes.ts) ne lisaient que le Tourisme des VILLES
(`productionVille`, arbitrage n°2 du 30/10 : « somme des valeurs de
Tourisme de ses villes, tous joueurs, sans les cités libres »). Or
depuis la refonte « 12 lois » des cultures (29/10), le Tourisme du
Lunisme vit dans le canal lois d'HABITANT (`loisHabitants` :
+N par noble luniste, où qu'il vive — arbitrage « bonus partout où
il vit »), un canal agrégé côté JOUEUR qui n'apparaît PAS dans
`productionVille` (par ville). Le Tourisme luniste était donc bien
crédité au joueur (« stock = production », `tourismeCourant`) mais
restait INVISIBLE pour les paliers : un joueur luniste sans
Chapelle ne franchissait jamais le premier palier.

**Décision (correctif, amendement de l'arbitrage n°2 du 30/10)** :
- Le Tourisme d'une culture pour les paliers = somme des valeurs de
  Tourisme des villes de cette culture (tous joueurs, sans les cités
  libres — inchangé) PLUS le Tourisme des lois d'HABITANT de cette
  culture (`tourismeLoisHabitantsCulture` — engine/production.ts,
  la part « Tourisme » de `detailLoisHabitants` revenant à la
  culture). Même lecture pour le PONTIFE : un joueur porteur de
  nobles lunistes peut être pontife du Lunisme sans en posséder les
  villes productrices.
- Aucun double compte possible : `productionVille` ne porte pas le
  canal lois d'habitant ; les lois ne sont sommées que pour leur
  culture porteuse.
- UI : DogmesView et la carte « Culture du pays » reformulent la
  définition (« villes de cette culture, tous joueurs, sans les
  cités libres, + lois d'habitant de la culture »).
- Verrous : 1 test natif dans engine/dogmes.test.ts (2 nobles
  lunistes sans ville productrice → tourismeCulture = 2, pontife =
  leur joueur, 1 palier franchi à palier 2) ; le test de
  l'arbitrage n°2 (populations vides) garde sa lecture.

## Transferts de ville et dons de personnages : survivent à la fusion des sections (correctif 2026-11-12, retour Thibaut « les villes disparaissent lors du transfert de ville, idem pour la population lors du transfert de pop »)

**Constat** (retour du 12/11) : une ville transférée à un autre
joueur en cours de tour DISPARAÎT à la résolution du tour (plus chez
personne) ; de même un habitant donné via « Donner à… » (onglet
Population) disparaît du monde.

**Cause racine** (même famille que le bug 2026-10-17, corrigé
CÔTÉ VILLE seulement à l'époque) :
- VILLE : le rejeu (`rejouerTransfertVille`) cherchait la ville PAR
  NOM chez le DONNEUR dans l'état fusionné. Or la fusion remplace le
  joueur par SA section — et depuis le rafraîchissement de la
  section À CHAQUE mutation (correctif 2026-10-17 des mutations
  post-push), la section du donneur, poussée APRÈS le transfert
  local, ne contient PLUS la ville ; celle du receveur ne l'a jamais
  contenue (on ne voit les actions des autres qu'à la résolution).
  Ville introuvable → rejeu « idempotent » sans effet → ville perdue
  des deux côtés, habitants compris.
- POPULATION : le don (`donnerA` → `deplacerPersonnage`) était une
  mutation INTER-JOUEURS sans événement partagé : la fusion
  remplace population[src] par la section du donneur (sans la
  fiche, il ne l'a plus) et population[dst] par celle du receveur
  (qui ne l'a jamais vue localement) → le personnage disparaissait
  du monde à la fin du tour.

**Décision (correctif — le même protocole v2 pour les deux)** :
- L'événement partagé 'transfert_ville' embarque désormais la ville
  COMPLÈTE et les fiches des habitants qui suivent, capturées AVANT
  le transfert local (`transfererVillePartage`) : à la résolution,
  si la ville n'est plus chez le donneur, le rejeu la MATÉRIALISE
  chez le receveur (renommage de collision et resynchronisation du
  Tourisme comme `transfererVille` ; la cour restée a déjà été
  ré-ancrée par la section du donneur). Le chemin historique est
  conservé (ville encore chez le donneur → `transfererVille`
  complet) : les événements de l'ancien format restent rejouables.
- NOUVEAU événement partagé 'transfert_pop' pour les dons
  (« Donner à… ») : fiche complète APRÈS le don local + clés
  STABLES de porteurs (joueur par NUMÉRO, cité libre par NOM —
  l'index des options de don ne survit pas au tour). Le rejeu
  (`rejouerTransfertPop`, shared.ts) fait un déplacement BRUT :
  retrait de la fiche par id de toutes les populations, insertion
  chez la cible si absente. La logique du don (ré-ancrage de ville,
  perte du métier) n'est PAS rejouée : elle est déjà dans la fiche.
- Idempotence dans les deux cas : ville/fiche déjà chez la cible →
  aucun doublon (notamment le don vers une cité libre dont la
  version modifiée a déjà été fusionnée par diff).
- Le MARIAGE manuel inter-porteurs reste hors protocole :
  l'interface restreint déjà le choix du conjoint au porteur courant
  (marqueur (z)) — le moteur sait l'unir entre porteurs, mais aucune
  UI ne le propose : rien à rejouer.
- **Verrous** : 3 tests natifs dans engine/fusion.test.ts (scénarios
  donneur/receveur complets : transfert de ville dont la section du
  donneur ne porte plus la ville → ville matérialisée chez le
  receveur AVEC ses habitants, aucun doublon au rejeu double ; don
  joueur→joueur → fiche chez le receveur, aucun doublon ; don
  joueur→cité libre → idempotent quand la cité modifiée est déjà
  fusionnée par diff).

## Coeur Ancestral : le +1 émissaire des merveilles naturelles est compté dans la réserve mobilisable (correctif 2026-11-12, retour Thibaut « lors de la création du coeur ancestral, aucun émissaire n'est crédité »)

**Constat** (retour du 12/11) : construire le Coeur Ancestral ne
crédite aucun émissaire.

**Cause racine** : la réserve MOBILISABLE d'émissaires = réserve
manuelle (p.emissaires, saisie au plateau) + le bonus des
constructions « tant que présentes » (champ emissairesApportes du
référentiel, arbitrage 2026-11-03). Mais le comptage
(emissairesBatimentsJoueur, engine/batiments.ts) ne parcourait que
les BÂTIMENTS (ville.batiments) — or le Coeur Ancestral est une
MERVEILLE NATURELLE (catégorie Aménagement) : il vit dans
ville.amenagements et n'était compté NULLE PART. Le référentiel et
le picker « + Construire » affichaient correctement « +1 émissaire »
(resumeConstruction) ; seule la réserve mobilisable était aveugle.

**Décision (correctif)** :
- Le champ emissairesApportes couvre TOUTE construction : BÂTIMENTS
  ET AMÉNAGEMENTS, merveilles naturelles comprises. La fonction de
  comptage est renommée emissairesConstructionsJoueur (l'ancien nom
  emissairesBatimentsJoueur mentait sur le périmètre).
- Les BÂTIMENTS gardent la règle « les REMPLACÉS ne comptent plus »
  (la Chancellerie neutralise la Délégation qu'elle remplace…) ;
  les AMÉNAGEMENTS n'ont rien à neutraliser : l'amélioration
  remplace l'exemplaire EN PLACE dans la liste
  (Constructions.ts, cible[iBase] = nom) qui ne porte donc que des
  aménagements actifs, et les merveilles ne sont jamais
  améliorables.
- Revue des AUTRES sources d'émissaires (toutes vérifiées saines) :
  routes vers cité libre (+1 émissaire AUPRÈS de la cité tant que
  la route est active, emissairesEffectifsCite — hors réserve) ;
  ville libérée en cité libre (+1 émissaire PLACÉ dans la cité,
  villeDevientCiteLibre) ; cité annexée (émissaires placés
  RECREDITÉS aux réserves, citeLibreDevientVille) ; réserve
  manuelle du plateau. Les bâtiments porteurs : Délégation +1,
  Chancellerie +2, Ambassade +4, Guilde des diplomates +7.
- **Verrous** : test Coeur Ancestral étendu dans
  merveillesNaturelles.test.ts (le champ ET le comptage dans la
  réserve) ; +1 test natif emissaires.test.ts (aménagement porteur
  compté, cumul bâtiment + aménagement, aménagement sans émissaires
  neutre).

## Récapitulatif des évolutions de population par habitation (retour Thibaut 2026-11-12 « il est difficile de suivre les migrations, ajoute en haut de la page des habitations un récapitulatif rapide : naissances, migrations, etc. »)

**Constat** : les mouvements de population du tour (naissances,
décès, arrivées et départs du flux de migration) n'étaient visibles
qu'en fouillant le Journal entrée par entrée — aucun récapitulatif
par habitation n'existait, et le « Récap du dernier tour » de la
page Population (conceptions, naissances, décès, mariages,
conversions, métiers) ne parlait PAS des migrations.

**Décision** :
- `PlayerRecap.mouvementsVille` : compteur PAR HABITATION (clé =
  nom de la ville) des naissances, décès, arrivées et départs du
  tour moteur. Champ OPTIONNEL (vieilles sauvegardes : posé
  paresseusement par `bumpMouvement`, engine/shared.ts ; les vues
  lisent `?? {}`).
- **Carte « Villes » (page 👑 Pays)** : bloc « Évolutions de
  population du dernier tour » EN TÊTE, une ligne par habitation —
  👶 naissances, ⚰️ décès, ⬅️ arrivées, ➡️ départs, solde, ligne
  Total ; « — » à 0 ; villes du joueur dans l'ordre, puis toute
  ville du récap transférée en cours de tour (mouvement visible).
- **Récap du dernier tour (page 👥 Population)** : ligne
  « Migrations : X arrivée(s) / Y départ(s) » quand il y en a eu,
  avec pointeur vers le détail par ville.
- **Journal** : la ligne « Migrations — X arrivée(s), Y départ(s) »
  du récap de fin de tour ne paraît que s'il y a eu des migrations.

**Périmètre (arbitrage d'implémentation)** :
- ARRIVÉES créditées au récap du joueur DESTINATAIRE (y compris
  les migrants venus d'AUTRES joueurs) ; DÉPARTS au récap du
  joueur SOURCE — une migration INTERNE compte les deux sur le
  même récap. Le FOYER COMPLET compte chaque membre
  (chef + conjoint + enfants non mariés) au départ ET à l'arrivée.
- Naissances : la ville de la MÈRE (fratrie comprise). Décès :
  maladie uniquement (seule cause de décès du moteur).
- Les actions MANUELLES (ajout d'habitants, dons de personnages,
  transferts de ville, pertes militaires) restent au 📜 Journal :
  elles ne passent pas par le récap de fin de tour — note de bas
  de carte.

**Verrous** : engine/mouvements.test.ts NOUVEAU (7 tests) —
primitives pures (emptyRecap, bumpMouvement, totauxMouvements,
repli vieilles sauvegardes), décès sur la ville du défunt,
fratrie de 2 naissances dans la ville de la mère, migration
croisée (départ côté source / arrivée côté destinataire), foyer
complet (3 départs ET 3 arrivées), migration interne (les deux
compteurs sur le même récap), ligne Migrations du journal
(absente sans mouvement, totaux exacts sinon).

## Chaîne santé : l'Herboristerie offre des postes, le Guérisseur passe à ±3 %, la Guilde des médecins devient constructible (arbitrages Thibaut 2026-11-13 « l'herboristerie ne produit plus de flat mais offre 2 postes de guérisseur », « le guérisseur réduit de 3 % les chances de contracter une maladie et augmente de 3 % les chances de guérison », « la guilde des médecins offre 10 postes de guérisseur et augmente l'efficacité de tous les guérisseurs du pays de 1 % »)

**Constat** : l'Herboristerie (Ville et Château) portait un flat
+5 % contraction / +5 % guérison lu par le moteur de maladie à
chaque tour (champs malContraction / bonusGuerison) ; le
Guérisseur donnait ±2 % par poste (paramètres
guerisseurContraction / guerisseurGuerison) ; la « Guilde des
médecins » (livret 7.19) n'était PAS constructible — codée en dur
dans la vue batiments avec un +10 % de guérison globale
(bonusGuerisonGlobal), sans ligne au référentiel.

**Décision** :
- **Herboristerie** (Ville + Château, rang 1, coût inchangé
  10 Or + 2 Pierre) : les champs flat DISPARAISSENT ; elle offre
  **2 postes de Guérisseur** (emplacements). Le prérequis de la
  Clinique (Herboristerie) ne change pas.
- **Guérisseur** : chaque Guérisseur vivant en poste dans la ville
  donne **−3 % contraction / +3 % guérison** (paramètres
  0.02 → 0.03), cumulables.
- **Guilde des médecins** (arbitrages complémentaires Thibaut
  2026-11-13 : coût 50 Or + 12 Pierre + 4 Fer, requiert
  l'Hôpital, rang 4, le +10 % global est REMPLACÉ, efficacité
  PLAFONNÉE à une Guilde) : DEUX nouvelles entrées au référentiel
  (Ville + Château, famille Guilde) constructibles —
  **10 postes de Guérisseur** chacune, et **+1 % d'efficacité
  pour TOUS les Guérisseurs du PAYS** (chaque Guérisseur passe de
  ±3 % à ±4 %, contraction et guérison) tant que le joueur
  possède AU MOINS UNE Guilde, dans n'importe laquelle de ses
  villes. PLAFOND : Ville + Château ne cumulent pas (le moteur
  teste la PRÉSENCE, pas le nombre). Le +10 % bonusGuerisonGlobal
  disparaît avec l'entrée codée en dur : plus AUCUNE entrée du
  référentiel ne porte de champ santé aujourd'hui (le rendu
  générique de resumeConstruction reste pour une future donnée).
- **Migration ciblée** santeGuerisseurs2026 (patron taxes25, sans
  bump de SCHEMA_VERSION_CONFIG) : les configs sauvegardées
  encore aux ANCIENS défauts sont mises à jour (paramètres
  0.02 → 0.03, flats 0.05 retirés + 2 postes semés sur
  l'Herboristerie sans emplacements) ; une personnalisation est
  conservée. La Guilde est AJOUTÉE aux configs existantes par le
  garde-fou « constructions du référentiel manquantes » (elle est
  neuve) ; le paramètre guildeMedecinsEfficacite vient de
  mergeParams.
- Fiche métier du Guérisseur (référentiel) actualisée : « +3 % de
  chances de guérison et −3 % de risque de contracter la maladie
  pour la ville tant qu'en poste. »

**Chaîne santé complète** : Herboristerie (rang 1, 2 postes) →
Clinique (rang 2, 5 postes, exige l'Herboristerie) → Hôpital
(rang 3, 10 postes, exige la Clinique) → Guilde des médecins
(rang 4, 10 postes + efficacité pays, exige l'Hôpital). Une
ville avec toute la chaîne offre 27 postes de Guérisseur.

**Verrous** : engine/sante.test.ts (Guérisseur ±3 %, Herboristerie
2 postes sans flats, Clinique 5 ; Guilde constructible Ville +
Château 10 postes/rang 4/requis Hôpital/coût 50-12-4, vue
batiments sans Guilde en dur ; efficacité +1 % plafonnée ;
migration santeGuerisseurs2026 avec personnalisation conservée
et idempotence) ; engine/domiciles.test.ts (fiche Herboristerie :
2 guérisseur dans le résumé structuré, plus de flat) ;
state/config.test.ts (vue batiments dérivée : plus de flats
santé au canonique, Guilde absente de la vue, écoles intactes ;
compteurs bâtiments 73 / rang 2+ 47) ; config/params.test.ts
(commentaire). **351/351 tests natifs** (348 + 3), diag régénéré :
110 règles (batiment 63, canal placesMetier 86) — seules les
4 nouvelles lignes de postes changent.

## Pas de conception le tour de l'accouchement (arbitrage Thibaut 2026-11-13 « il faut changer ça, une femme ne peut accoucher et tomber enceinte au même tour »)

**Constat** : dans `conceptionEtNaissances` (une seule étape du
tour), l'étape 1 (accouchements) remettait la mère à 'Sain', et
l'étape 2 (conceptions) la reprenait immédiatement — au cap de
probabilité (fertBaseRate 1, facteurs cumulés ≥ 1), une jeune mère
enchaînait UN BÉBÉ PAR TOUR (un tour = 2 ans) sans aucun délai de
récupération.

**Décision** :
- Les mères qui viennent d'accoucher à l'étape 1 sont EXCLUES du
  jet de conception de CE tour (ensemble `accoucheesCeTour` local
  à l'appel). Une grossesse Issue d'un accouchement ne peut plus
  commencer le tour même de celui-ci.
- **Portée d'UN tour, pas de cooldown persistant** : aucun champ
  d'état, aucune migration — au tour suivant, la mère est de
  nouveau éligible. Au cap, une mère accouche au mieux UN tour
  SUR DEUX (conception au tour suivant, accouchement au tour
  d'après) — soit un bébé tous les 4 ans de temps de jeu.
- La fécondité AFFICHÉE (`computeFecondite`) est inchangée : elle
  décrit la proba d'une femme ÉLIGIBLE.

**Verrous** : engine/naissances.test.ts NOUVEAU (1 test) — la
mère accouche et reste 'Sain' au lieu de re-concevoir immédiatement
(avec conception certaine forcée : sans l'exclusion, elle serait
retombée enceinte à 100 %) ; contrôle positif qu'une femme
éligible du même tour conçoit bien ; au tour SUIVANT la mère
redevient éligible et conçoit ; le témoin, enceinte au 2e tour,
accouche sans re-concevoir (double vérification de la règle).
**352/352 tests natifs** (351 + 1). Diag régénéré : log 550 → 459
entrées sur les 4 tours simulés (grossesses en chaîne évitées),
commandants J1 4 → 6 (dynamique décalée) — les tables de règles
sont inchangées.

## Multiplicateur de Nourriture des cités libres retiré (retour Thibaut 2026-11-13)

**Demande** : « tu peux retirer le multiplicateur de nourriture pour
les cités libres ».

**Avant** : règle propre aux cités libres (revue 2026-10-16, ×2
avant) — les Chasseurs d'une cité libre produisaient 1,1 × la
Nourriture de leur fiche métier (constante
`MULT_NOURR_CHASSEUR_CITE`, engine/citesLibres.ts). Cette
production brute alimentait les taxes versées au suzerain (étape
3decies : production nette plafonnée aux parties positives).

**Décision** :
- La constante `MULT_NOURR_CHASSEUR_CITE` est SUPPRIMÉE : les
  Chasseurs d'une cité libre produisent la valeur de BASE du
  référentiel, exactement comme les Chasseurs d'une ville de
  joueur. Aucune autre ressource ni métier n'était concerné (le
  multiplicateur ne s'appliquait qu'à la ressource « Nourriture »
  des Chasseurs).
- Aucun champ d'état, aucune migration : les taxes des cités sous
  suzeraineté sont recalculées au tour suivant avec la nouvelle
  règle (le transfert est dérivé de la production à chaque fin de
  tour, jamais persistant).
- Écosystème nettoyé de toute mention : journaux moteur (log des
  taxes, récap ressources, message de création des cités au setup),
  description de l'étape 3decies, vues (carte de règle, carte de
  cité, carte vassalité), tests réalignés sur la valeur de base.

**Effet pour l'arbitre** : une cité libre sous suzeraineté verse
environ 9 % de Nourriture en moins à son suzerain (part Chasseurs
de sa production) ; les autres ressources sont inchangées. La
consommation de la cité (par habitant vivant) est inchangée — une
cité de 50 Chasseurs reste largement excédentaire.

**Verrous** : taxes.test.ts réaligné — le test « Fermier de cité ne
produit qu'en été » attend désormais 15 + 2 = 17 Nourriture en été
(au lieu de 18,7) et 2 en hiver (au lieu de 2,2) ; le test des
niveaux de taxes (Faible/Forte par ressource) reste exact (les
facteurs s'appliquent après la production brute, inchangé par la
suppression). **352/352 tests natifs**, tsc = baseline stub
@supabase seule. Diag BYTE-IDENTIQUE (le scénario diag n'exerce
AUCUNE cité libre sous suzeraineté : zéro ligne « Cités libres »
dans le log — identité légitime).

## Conversion culturelle V2 « Pression/Ancrage » (arbitrage Thibaut 2026-11-14, base c3035943)

> **⚠ SUPERSEDÉ le 2026-11-16** — retour au TIRAGE pondéré par le
> tourisme (Thibaut « je préférais l'ancien ») : cf. la section
> « Retour au tirage de conversion » en fin de document. Le duel
> Pression/Ancrage, le plancher des villes pures et les paramètres
> conversionPoidsLocal / conversionPlancher / conversionAncrageNoble
> sont RETIRÉS ; les migrations conversionDeterministe2026 et
> conversionTaux2026 subsistent pour dépouiller les vieilles
> sauvegardes.

**Demande.** « Est-ce que tu pourrais me proposer autre chose pour la
conversion culturelle, qui soit plus cohérente et plus jouable de
manière technique ? » — l'ancien moteur tirait au hasard, pour chaque
habitant, une tentative à 10 % (conversionProba) puis une culture au
hasard dans un tirage pondéré (pression + poids de sa propre culture
×5 + voisins de même culture ×5) : peu lisible, peu pilotable, et une
ville 100 % homogène restait convertissable en bloc par un seul tirage
de plus-value « +5 par voisin de même culture » local.

**Arbitrages actés (Thibaut, séance du 14/11).** V2 déterministe
« Pression/Ancrage » retenue ; plancher minuscule CONSERVÉ (une ville
homogène n'est pas immunisée, conversion résiduelle rare) ;
conversion personnage par personnage, les FAMILLES N'INTERVIENNENT
PAS (pas de bascule familiale, pas de facteur conjoint/enfants) ;
cap « 1 par ville et par tour » retenu mais en PARAMÈTRE réglable
(conversionMax, équilibrage explicite différé en second temps —
« seulement 2 par tour est trop léger »).

**Règle câblée.** Le calcul de PRESSION par culture est conservé
tel quel (tourisme général par culture + tourisme rattaché aux
habitations, crédité à la culture de la ville). Nouveau moteur, par
ville :

- **Force(culture)** = pression(culture) + conversionPoidsLocal ×
  vivants de la culture dans la ville, le tout ×(1 + évangile
  pressionCulture) ; bonus d'accueil cumulé pour la culture de la
  ville : +(Nationalisme conversionLocale + Guilde des évangélistes
  conversionLocalePlus) × force totale des AUTRES cultures (remap
  exact des dogmes/Guilde, pas de jet séparé).
- **Culture dominante D** = force maximale (ex æquo : ordre du
  référentiel).
- **Ancrage(habitant)** = conversionPoidsLocal × compatriotes de sa
  culture dans la ville + noblesse (rang noble :
  conversionAncrageNoble 15). C'est la RÉSISTANCE ; un isolé bascule
  avant une communauté, un roturier avant un noble.
- **Conversions déterministes** : parmi les éligibles (vivants de
  culture ≠ D, Dirigeant immunisé), D convertit ceux dont l'ancrage
  < Force(D), les moins ancrés d'abord (ex æquo : ordre de
  recensement), au plus conversionMax par ville et par tour (défaut
  1). Ville mixte où tout le monde résiste : ZÉRO conversion,
  l'ancrage protège totalement, aucun rng.
- **Plancher minuscule** : une ville 100 % dominante tente
  rng.chance(conversionPlancher, 1 %) → 1 habitant (premier au
  recensement) bascule vers la culture étrangère la plus forte.
  Sous pression touristique massive (pression > démographie locale),
  la culture étrangère devient dominante et la ville se retourne
  tour après tour ; sous faible pression, le converti isolé est
  ré-assimilé au tour suivant (l'ancrage majoritaire reprend le
  dessus) — la ville homogène résiste.

**Effets attendus (scénarios validés)** : minorité fond à
conversionMax par tour (les colons isolés d'abord, une colonie
nombreuse tient plus longtemps mais fond sauf renfort continu) ; un
tourisme ~250 (≈ 7 Chapelles) renverse une ville pure de 50
habitants ; une ville homogène résiste à une pression de 7 ;
l'Évangile ×1,1 et le Nationalisme +0,15 restent des leviers
d'accélération lisibles dans les forces.

**Transparence.** Bloc « Balance culturelle » dans la carte de
ville (VilleCarte) : force par culture (pression + présence),
dominante, conversions prévues ce tour ou cause d'immobilité
(ancrage suffisant / plancher X % vers Y). Source unique :
detailConversionVille (engine/culture.ts) — la vue et le moteur
calculent les mêmes nombres.

**Paramètres.** REUTILISÉ : conversionPoidsLocal (5 — double face :
poids démographique dans la Force, ancrage par compatriote).
NOUVEAUX : conversionMax (1, PROVISOIRE — équilibrage en second
temps), conversionPlancher (0,01), conversionAncrageNoble (15).
Retirés : conversionProba (0,1) et conversionMemeCulture (5) —
plus de tirage au hasard. Migration ciblée conversionDeterministe2026
(patron taxes25, sans bump de tampon) : les 2 clés mortes sont
dépouillées, les 3 nouvelles viennent de mergeParams.

**Verrous.** Nouveau engine/conversion.test.ts (8 tests : ville
homogène + plancher, minorité fond à 1/tour, conversionMax=3,
renversement par tourisme, ordre isolé-avant-communauté, noble
résiste, Dirigeant immunisé, majorité des villes) ;
dogmes.test.ts (Évangile force ×1,1 exact, Nationalisme
+0,15 × Σ autres exact, conversion déterministe sans rng) et
tier3.test.ts (Guilde +0,1 × Σ autres exact) réécrits sur le
détail. **360/360 tests natifs** (352 + 8), 36 fichiers ; tsc =
baseline stub @supabase seule. Diag régénéré : seuls les compteurs
de simulation bougent (log 459 → 497 entrées, commandants J1 6 → 4
— le moteur ne consomme plus un rng par habitant, le flux aléatoire
des événements aval est décalé ; RIEN d'autre ne diffère).

## Cap de conversion proportionnel — 10 % des habitants (arbitrage Thibaut 2026-11-15)

> **⚠ SUPERSEDÉ le 2026-11-16** — avec le retour au tirage, il n'y a
> plus de CAP ni de taux par ville : chaque habitant a son propre jet
> (cf. la section « Retour au tirage de conversion »). conversionTaux
> est retiré par la migration conversionTirage2026.

**Arbitrage.** « Le cap de conversion passe à 10 % des habitants de
la ville » — le cap FIXE de la V2 (conversionMax 1 par ville-tour,
posé provisoirement le 2026-11-14) devient un TAUX : la culture
dominante convertit au plus 10 % des VIVANTS de la ville par tour
(arrondi à l'inférieur, minimum 1 conversion). Le duel
« Pression/Ancrage » est inchangé par ailleurs (forces, ancrage,
plancher 1 %, Dirigeant immunisé, nobles en dernier).

**Effet.** Une minorité fond à vitesse démographique : 10 Déistes
parmi 50 habitants = 5 conversions/tour (2 tours pour disparaître),
au lieu d'1/tour ; le paramètre reste réglable (conversionTaux,
départ 0,10) pour l'équilibrage. La ligne « cap de conversion »
s'affiche dans le bloc « Balance culturelle » de la carte de ville.

**Paramètre.** conversionTaux (0,10) REMPLACE conversionMax (1) —
changement d'UNITÉ (un « 1 » sauvegardé voudrait dire 100 %) : la
clé conversionMax est retirée par migration ciblée
conversionTaux2026 (patron taxes25, sans bump de tampon) ; une
éventuelle personnalisation de conversionMax retombe sur le défaut
10 %.

**Verrous.** engine/conversion.test.ts mis à jour : cap 5 sur 50
vivants (minorité fond en 2 tours), conversionTaux 0,3 → cap 15
(toute la minorité en un tour), cap 5 sur ville pure renversée par
tourisme massif, cap 4 sur 43 vivants (isolé avant communauté,
taux 0,05 → cap 2), noble protégé PAR LA FORCE (ancrage 110 > force
100) alors que les roturiers remplissent le cap. **360/360 tests
natifs**, tsc = baseline stub @supabase seule. Diag régénéré :
seuls les compteurs de simulation bougent (log 497 → 513,
commandants J1 4 → 5 — plus de conversions par tour, suites
aléatoires aval décalées).

## Migration par bonheur — échelle divisée par deux (arbitrage Thibaut 2026-11-15)

**Arbitrage.** « Pour les mouvements de population liés au bonheur,
au lieu de faire 0-10 % entre 100 et 0 de bonheur, j'aimerais
descendre à 0-5 % de migration » — l'échelle LINÉAIRE posée le
2026-10-28 est DIVISÉE PAR DEUX : la proba de départ par habitant
p = migrationBonheurMax × (100 − bonheur) / 100 garde sa forme,
mais le défaut passe de 0,10 à 0,05 — soit 0 % à 100 de bonheur,
2,5 % à 50, 5 % à 0 (l'ancien 5 % à 50 devient le nouveau MAXIMUM à
0). Le reste du flux est inchangé : tirage PAR HABITANT vivant à
chaque fin de tour (Dirigeant/Héritier immunisés), destinations
toutes villes du monde pondérées (bonheur ×[1 ; 2], +0,25 culture,
+0,5 même joueur, +1 emploi/logement manquants, ADDITIF v3),
multiplicateur de régime (Autoritarisme ×0,8).

**Effet.** Un mécontentement modéré ne saigne plus les villes : à
50 de bonheur un habitant n'a plus que 2,5 % de partir par tour
(~13 % en 6 tours) contre 5 % avant ; l'exode ne s'installe qu'aux
bonheurs durablement effondrés, ce qui rend la migration par
bonheur un signal d'alerte plutôt qu'une constante.

**Paramètre.** migrationBonheurMax défaut 0,10 → 0,05 (AMENDÉ
2026-11-15 dans l'interface, le défaut et PARAM_META). Migration
ciblée migrationBonheurDemi2026 (patron taxes25, sans bump du
tampon schemaVersion) : seule une valeur ENCORE à l'ancien défaut
0,10 est ramenée à 0,05 — une PERSONNALISATION est conservée telle
quelle. Le paramètre reste réglable dans le panneau de config
(groupe Population).

**Verrous.** engine/migrationBonheur.test.ts mis à jour : linéarité
assertée sur le nouveau défaut (0,05 à 0, 0,025 à 50, 0,0125 à 75),
flux réel étendu de 3 à 8 tours aux nouveaux défauts (graine fixe,
≥ 1 départ « cherche meilleure vie »). Les autres tests utilisent
des valeurs EXPLICITES (0, 1, 10 pour départ certain) et restent
valides. **360/360 tests natifs**, tsc = baseline stub @supabase
seule. Diag régénéré : seuls les compteurs de simulation bougent
(log 513 → 427, commandants J1 5 → 4 — moins de départs, suites
aléatoires aval décalées).

## Merveilles mondiales (arbitrage Thibaut 2026-11-15, base 01ca3a40)

Retour des merveilles (les 4 du référentiel historique avaient été
retirées le 2026-10-27) : **11 merveilles mondiales** fournies par
Thibaut, bâtiments de famille « Merveille », constructibles dans
**n'importe quelle habitation** (Ville OU Château) selon le **tier**
de la fiche (= rangMinHabitation 1/2/3 : Hameau→Cité→Grande Cité /
Motte→Donjon→Forteresse). Coûts et effets des fiches :

| Merveille | Tier | Coût | Effets |
| --- | --- | --- | --- |
| Sanctuaire de Salmodiva | 1 | 20 Or + 20 Bois | +5 Soie/tour ; Fermiers de la ville +2 Nourriture/tour **en été** ; +4 emplacements de Fermier |
| Musée d'Archéologie | 1 | 40 Or + 10 Pierres + 10 Soie | +30 Tourisme |
| Jardins d'Alexandrie | 1 | 40 Or + 10 Bétail + 10 Bois | +30 Maisons |
| Tour de Crystal | 1 | 40 Or + 10 Charbon | à la construction, le constructeur choisit un dogme **hors palier** pour sa culture ; chances de conversion des habitants de la ville réduites de 10 % (proba du jet ÷1,1) |
| Temple de Bahamutt | 2 | 40 Or + 20 Fer | +30 Tourisme ; +4 emplacements de Garde |
| Ordre des chevaliers du Notan | 2 | 70 Or + 40 Fer + 10 Charbon | levée d'armée −50 Or dans cette ville ; « attaquer une habitation réduit sa garnison de 50 » (effet de plateau) |
| Antre de la déesse araignée | 3 | 80 Or + 30 Soie + 20 Charbon | +5 émissaires tant que construite ; +2 Soie/tour |
| Laboratoire de Falheim | 3 | 90 Or + 30 Pierres + 30 Fer | Science des Professeurs de la ville +10 % ; +12 emplacements de Scientifique |
| Palais des empereurs de Lun | 3 | 100 Or + 30 Bois + 30 Pierres | +80 Tourisme |
| Pyramide des Xoltans | 3 | 100 Or + 60 Bois + 30 Pierres | production des Bourgeois de la ville ×2 ; +40 Maisons |
| Antichambre d'Alexandrie | 3 | 120 Or + 50 Pierres | +1 route commerciale ; aménagements octroyés par les routes ×2 |

**Arbitrages actés avec Thibaut :**

1. **Uniques au monde** : chaque merveille n'existe qu'en UN
   exemplaire dans le monde — le premier construit gagne. Le
   mutateur de construction REFUSE (seul garde-fou bloquant) si la
   merveille est déjà construite dans une autre ville, du même
   joueur ou d'un autre ; le picker l'annonce en rouge.
2. **Ordre des chevaliers du Notan**, « attaquer une habitation
   réduit sa garnison de 50 » : effet de PLATEAU, affiché en
   italique sur la fiche, résolu à la main — aucun effet moteur.
3. **Tour de Crystal** : le choix de dogme est HORS palier de
   Tourisme (palier 0), pour la culture du CONSTRUCTEUR, choisi par
   lui (pas le pontife), à consommer dans l'onglet Dogmes ; il ne
   consomme pas les paliers de Tourisme de la culture.
4. **Tour de Crystal**, « chances de conversion réduites de 10 % » :
   la PROBA du jet de conversion de chaque habitant de cette ville est
   divisée par 1,1 (ancrageConversionMultVille — retour au tirage
   2026-11-16 ; sous la V2 du 2026-11-14 c'était l'ancrage ×1,1) —
   la carte de ville affiche la proba réelle.
5. « Chercheurs » = métier **Scientifique** (renommé Professeur le
   2026-10-21) ; le Laboratoire de Falheim monte la part de taxe
   Science des Professeurs de la ville +10 % (additive, cumul Guilde
   des savants).
6. **Pyramide des Xoltans**, « production doublée » : ×2 **EN PLUS**
   du multiplicateur de rang social (bourgeois ×1,5 de rang ×2 =
   ×3), même sémantique que la Guilde des bourgeois mais PAR VILLE.
7. **Antichambre d'Alexandrie**, « aménagements octroyés par les
   routes doublés » : les FLUX copiés des routes sont doublés (même
   canal que la Guilde des marchands, cumul multiplicatif) ; les
   EMPLACEMENTS copiés restent au nominal.
8. Les effets « de la ville » (Pyramide, Sanctuaire, Laboratoire,
   Tour de Crystal) ne portent QUE sur l'habitation qui accueille la
   merveille ; Antre, Antichambre et Temple portent au niveau du
   joueur (émissaires, routes, tourisme).

Vieilles parties : la convergence purge les 4 anciennes merveilles
(deux homonymes des nouvelles) et réintègre les 11 nouvelles
automatiquement — aucune migration manuelle. **371/371 tests natifs**
(360 + 11 nouveaux : référentiel, convergence, unicité mondiale,
Pyramide ×2, Sanctuaire été, Laboratoire +10 %/+12, Antre +5,
Antichambre routes ×2/flux ×2, ancrage ×1,1, dogme hors palier,
libellés), tsc = baseline stub @supabase seule. Diag régénéré :
110 → 119 règles (les 11 merveilles), compteurs de simulation
inchangés.


## Siège affiché dans la barre de tour (retour Thibaut 2026-11-14 « il faudrait ajouter un petit symbole avec le numéro du joueur en haut pour pas que les joueurs se perdent »)

Incident déclencheur (salon chasse-pecheL1, 2026-11-14) : la fin de
tour « semblait planter et bloquer en permanence » à 1/2 joueur
prêt. Diagnostic complet : le numéro de joueur se choisit À LA MAIN
à l'écran de connexion (« Mon n° de joueur », défaut 1, AUCUNE
unicité vérifiée) et les deux navigateurs étaient sur le MÊME siège
(Joueur 1). La poussée de section est un upsert (clé unique salon /
tour / joueur / type) : la fin de tour du second navigateur REMPLACE
la section du premier au lieu d'ajouter la sienne — la barrière ne
voit jamais 2/2 et le tour ne se résout jamais. Le serveur (Edge
Function resoudre-tour) était sain — vérifié de bout en bout sur un
clone des données réelles (fusion + tour + publication en 1,5 s) —
et le moteur innocent (18 ms sur l'état réel, aucune régression
mesurable du tour des merveilles).

Arbitrage : le siège devient VISIBLE en permanence, sans toucher à
l'attribution (le choix manuel reste la règle — pas de réservation
automatique de siège).

1. Badge « 👤 Vous êtes Joueur N » dans la barre de tour (mode
   multijoueur uniquement), avec info-bulle rappelant que deux
   navigateurs sur le même siège s'écrasent leur fin de tour et
   bloquent la barrière.
2. Bandeau d'attente de fin de tour : chaque siège reste listé
   (« ✅ J1 ⏳ J2 ») et le vôtre est marqué « (vous) » — qui attend
   qui se lit en un coup d'œil, et un siège dupliqué saute aux yeux.

Aucune mécanique de jeu n'est modifiée ; en mode local (sans salon),
le badge ne s'affiche pas (le siège n'y pilote rien).


## Conversion culturelle AVANT la migration (retour Thibaut 2026-11-14 « un habitant qui arrive dans une nouvelle ville garde sa culture d'origine »)

Incident déclencheur (salon chasse-pecheL2, tours 5-7) : « J1 attire
les habitants de J2, qui sont zélotes, mais pourtant il n'y a que des
culturalistes dans sa ville ». Diagnostic : l'attraction est RÉELLE —
le flux de migration par bonheur (arbitrage 2026-10-28) amène bien
des zélotes chez J1 (journal : Florine « quitte Capitale pour
Capitale chez Joueur 1 » au tour 6, puis Guillemette, Charlemagne et
Horu au tour 7) — mais l'ordre du tour faisait jouer la conversion
culturelle (rework « Pression/Ancrage » du 2026-11-14) APRÈS la
migration : un arrivant isolé n'a aucun compatriote dans sa ville
d'accueil, son ancrage vaut 0 (formule arbitrée : poids local ×
compatriotes de sa culture dans la ville), la culture dominante le
convertit donc SYSTÉMATIQUEMENT le tour même de son arrivée (cap
minimum 1 conversion par ville et par tour). La minorité zélote était
retournée avant même la publication du tour : elle n'a jamais été
visible dans la composition de la ville.

Arbitrage : la conversion culturelle se joue DÉSORMAIS AVANT la
migration dans l'ordre du tour (elle devient l'étape 4bis, la
migration passe 4ter, la phase des naissances 4quater). Séquence
finale : morts (phase A) → conversions (4bis) → départs/migrations
(4ter) → naissances (phase B). Un habitant qui arrive garde sa
culture d'origine le tour de son arrivée ; il n'est éligible à une
conversion qu'au tour suivant — un isolé d'ancrage 0 bascule alors
(le rework « un isolé bascule avant une communauté » reste la règle,
l'assimilation est différée, pas supprimée).

Conséquences : l'arbitrage 2026-11-11 « les morts et départs avant
les naissances » est conservé ; les majorités culturelles des villes
restent recomptées après les naissances (un nouveau-né porte la
culture de sa mère — la minorité d'un arrivant peut croître par les
naissances) ; le plancher des villes 100 % pures (1 %) est inchangé ;
le registre du wiki « Ordre du tour » reflète la nouvelle séquence
(21 étapes : « Moteur de population — phase A », « Conversions
culturelles », « Migration par bonheur »).

> **NB retour au tirage 2026-11-16** : l'ORDRE (conversion 4bis
> AVANT migration 4ter) est STRUCTUREL et conservé sous le tirage.
> La conversion lit la population PRÉ-FLUX : un arrivant ne peut
> toujours pas être converti dans sa ville d'ARRIVÉE le tour même
> de son arrivée — en revanche il a pu être converti dans sa ville
> de DÉPART le même tour (le tirage joue sur les habitants présents
> avant le flux). L'ancien invariant « aucun migré ne change de
> culture le tour de son arrivée » est donc trop fort sous le
> tirage ; le test d'ordre le vérifie désormais conversion coupée
> (conversionProba 0) puis réactivée (conversionProba 1).

Vérifications : 372/372 tests natifs (371 + 1 nouveau : un arrivant
garde sa culture le tour de son arrivée, l'assimilation reprend au
tour suivant — test rouge sur l'ancien ordre, vert sur le nouveau).
Le test de déterminisme du moteur a été corrigé au passage : newId
(shared.ts) embarque Date.now() (voulu pour l'unicité des ids en
partie réelle) et la comparaison au bit près ne passait que parce
qu'aucune naissance ne survenait au premier tour de la graine du
test ; les ids « c… » des nouveau-nés (et leurs références) sont
désormais réécrits déterministiquement avant la comparaison, le flux
rng reste comparé au bit près.

## Canal d’apports « Terre d’accueil » + crises de pure narration (arbitrages Thibaut 2026-11-14)

Incident déclencheur (salon chasse-pecheL2) : « l’Or du J1 semble
buggé, il gagne beaucoup plus d’Or que ce qui est affiché (+1.3) ».
Diagnostic : l’Or est CORRECT — c’est la loi Socialisme « Terre
d’accueil » (+1 Or par migrant arrivé, refonte « 8 lois » des régimes
2026-10-29) : J1 attire 23 à 73 migrants par tour (bonheur fort
contre la crise de J2). Mais l’Or de la loi était crédité
DIRECTEMENT au stock (rs.stock += orParMig, engine/migrationBonheur)
avec un log individuel « 🌍 Terre d’accueil — Joueur 1 reçoit 1 Or »
et AUCUN canal d’apports : le « +1,3 » du récap ne montrait que le
canal « population ». Réconciliation vérifiée au centime sur tous
les tours publiés (T27 : +24,32 = 1,32 + 23 ; T29 : +53,08 = 3,08 +
50 − 40 ; T31 : +34,32 ; T32 : +64,32 = 1,32 + 73 − 48 de
constructions).

Arbitrage 1 (canal d’apports) : le flux de migration RETOURNE
l’Or perçu par destinataire ; l’étape 4ter de tour.ts le trace au
snapshot comme canal « Terre d’accueil » (ApportsTour.terreAccueil,
compté au Total du récap ressources du dernier tour, colonne
dédiée). L’Or de la loi est désormais visible et compté dans le
récap — les historiques d’avant le canal retombent à vide par repli.

Arbitrage 2 (crises) : les 6 crises de succession du référentiel
(Sécession, Famine, Grèves, Abandon Divin, Incroyance, Fuite de
capitaux) promettaient des effets mécaniques « dans 3 tours… » qui
n’ont JAMAIS existé dans le moteur (vérifié : seul sante.ts tire le
texte pour le log de succession, victory.ts le mentionne pour les
Lauriers — aucun effet n’est appliqué). Les textes sont reformulés
en PURE NARRATION — plus aucune promesse d’effet ; l’onglet Crises
du référentiel en ligne le dit explicitement. (Une Grève T29 côté
J1 et une T33 côté J2 étaient déjà tombées — aucun effet ne se
serait produit, ni avant ni après.)

Note enquête (écart T33) : J1 −24,14 Or / J2 +24,48 Or sans canal
visible au tour 33 — élucidé : c’est du commerce (arbitrage Thibaut
2026-11-14), pas un bug du moteur ; aucune garde de fusion ajoutée.

Vérifications : 374/374 tests natifs (372 + 2 nouveaux : le retour
du flux porte l’Or exact par destinataire ; le canal du snapshot
égale le nombre exact de migrants reçus après runTurn).

## Terre d’accueil — l’Or n’est octroyé que pour les arrivants d’un AUTRE joueur (arbitrage Thibaut 2026-11-14 « il faudrait que l’or ne soit octroyé que par les étrangers, donc d’un joueur différent, qui arrivent »)

La loi Socialisme « Terre d’accueil » (+1 Or par migrant arrivé,
refonte « 8 lois » 2026-10-29) créditait l’Or pour TOUTE arrivée,
y compris les déménagements INTERNES (un habitant qui passe d’une
ville à l’autre du MÊME joueur — l’arbitrage d’origine disait
« la loi récompense l’ARRIVÉE, pas le franchissement d’une
frontière »).

Arbitrage : seuls les arrivants d’un joueur DIFFÉRENT rapportent
désormais l’Or au destinataire — un déménagement interne (rester
chez le même joueur) ne rapporte PLUS rien. La loi récompense le
franchissement d’une frontière, ce qui remplace l’arbitrage
2026-10-29 « déménagements internes inclus ». Le foyer entier
(conjoint, enfants) compte toujours, tant qu’il vient d’un autre
joueur ; le canal d’apports « Terre d’accueil » du récap (arbitrage
du même jour) ne trace donc que l’Or inter-joueurs. Le texte de la
loi du référentiel est aligné : « chaque fois qu’un migrant d’un
autre joueur arrive dans une de vos villes, recevez 1 Or (un
déménagement interne ne compte pas) ».

Vérifications : 375/375 tests natifs (374 + 1 nouveau : un
déménagement interne à destination d’une ville du même joueur ne
crédite AUCUN Or — ni stock, ni log, ni canal ; le setup du test
neutralise les 8 joueurs par défaut du setup standard par des
soldats, la seule destination aux lits libres est la seconde ville
du joueur Socialisme).

## 2026-11-14 — Le Bétail ne produit PAS de Nourriture (arbitrage Thibaut)

**Contexte** (enquête « les changements de nourriture ne sont jamais
ceux affichés dans la barre des ressources ») : le moteur créditait,
depuis la revue de valeurs du 2026-10-16, un bonus caché « chaque unité
de Bétail en stock rapporte 4 Nourriture par tour » dans le canal
« autres » du récap (`appliquerEffetsAutres`), sans que ce revenu
n’apparaisse nulle part dans la barre de ressources
(`productionDetaillee` calcule le canal « autres » sur les seules
lignes « Autres » des villes). Résultat en partie réelle L2 : jusqu’à
+161 Nourriture/tour crédités au J2 (Bétail fin de tour × 4, vérifié
tour par tour sur les 42 tours de l’historique) jamais affichés —
l’écart barre vs réel croissait à chaque tour.

**Arbitrage** : « le bétail ne produit pas de nourriture, ça n’a jamais
été demandé » (Thibaut, 2026-11-14). Le bonus est RETIRÉ du moteur :
le canal « autres » ne porte plus que les lignes « Autres » du
classeur (nombre × bonus par ville). La fonction `nourritureBetail`
est supprimée d’`economie.ts`. Barre, récap et stock réels sont
désormais cohérents pour ce canal.

**Règle** : le Bétail en stock ne produit rien par tour ; sa seule
valeur est celle des lignes « Autres » des villes et des effets qui
le consomment (habitations, sacres, etc.).

**Note d’enquête** (pour mémoire, aucun changement de règle) : les
autres écarts Nourriture observés historiquement (J1 T6-T27, J2 T5-T17)
sont des dépenses/trades CLIENT (commerce, constructions — jamais
tracés dans la barre ni le récap, même pattern que pour l’Or) ; les
sacres de rang de pays (40/60/100/200 Nourriture) ne sont pas en cause
(les deux joueurs sont Baronnie). Le détail de timing « le bonus était
calculé sur le Bétail de FIN de tour » devient sans objet après le
retrait.

## 2026-11-14 (suite) — Les logements des constructions abritent la population (retour Thibaut)

**Contexte** : « les bâtiments et autres qui produisent du logement
créent des logements mais qui ne sont jamais utilisés par la
population ». Les domiciles apportés par les constructions
(bâtiments, canal `logements` — domicilesApportesVille : Bas quartier
+20 Taudis, Poste de garde/Caserne +10 Taudis, Quartier
intermédiaire +20 Maisons, Haut quartier +20 Maisons de notable…)
comptaient dans le PARC (axe Logement du bonheur, magnét migratoire,
affichage VilleCarte) mais restaient HORS attribution nominative par
la convention du 2026-10-29 (« apports de constructions non
attribuables »). En partie réelle L2 : la Capitale du J1 comptait
50 logements de constructions vides (20 Taudis + 30 Maisons) avec
722 habitants sans domicile.

**Règle (SUPERSÈDE la convention du 2026-10-29)** : TOUT lit du parc
est ATTRIBUTABLE — le stock de service d’attribuerDomicilesVille
agrège désormais le stock du rang, les lits des lois de ville de la
culture (déjà attribuables depuis le 2026-10-29) ET les apports de
constructions. Les mêmes règles s’appliquent indifféremment à
l’origine des lits : ordre de service par prestige décroissant,
1 logement = 1 habitant, réserve noble (Maison de notable / Palais
réservés aux nobles) et plancher noble (un noble ne reçoit jamais
sous la qualité 3). Plus aucun canal de logements ne reste du parc
mort.

**Effet en partie réelle L2** (simulation vérifiée sur l’état T42) :
Capitale J1 passe de 134 à 184 logés (+50, exactement ses lits de
constructions) dès le prochain tour résolu par l’Edge ; le J2 est
inchangé (aucun de ses bâtiments n’apporte de logements).

## 2026-11-14 (suite 2) — Une seule passe de conception par tour (fix doublon)

**Contexte** (signalement « il y a beaucoup trop de naissances —
est-ce qu’une femme peut enfanter et tomber enceinte au même
tour ? ») : un DOUBLON d’appel de `conceptionEtNaissances` dans
`populationTourB` (le bloc « 3.4 Grossesses et naissances » était
dupliqué mot pour mot) exécutait DEUX passes de conception par
tour. La 2e passait après la 1re dans le même tour : les femmes qui
venaient de concevoir à la 1re passe accouchaient à la 2e — une
GROSSESSE DE 0 TOUR, en violation directe de l’arbitrage du
2026-11-13 (« une femme ne peut pas accoucher et concevoir au même
tour ») que le doublon rendait inopérant dans les deux sens : grossesse
instantanée ET doublement du jet de conception (les femmes non
enceintes passaient deux fois au tirage).

**Réponse à la question posée** : NON — depuis l’arbitrage du
2026-11-13, une mère qui vient d’accoucher ne peut pas concevoir au
même tour (exclusion d’un tour, pas de cooldown persistant) ; et
depuis ce fix, une femme qui conçoit au tour T accouche au tour T+1
au plus tôt — jamais dans le même tour.

**Règle (inchangée, désormais effective)** : la fécondité est
résolue en UNE passe par tour — 1. accouchements des Enceintes du
tour précédent, 2. un seul jet de conception par femme éligible.
Cycle minimal par femme : conception T, naissance T+1, conception
possible T+2 — soit au maximum un enfant tous les deux tours.

**Chiffres sur l’état réel L2** (simulation T42→43) : J1 naissances
227 → 129, conceptions 217 → 92, croissance +230 → +132 vivants/tour ;
J2 naissances 119 → 84, conceptions 112 → 32, croissance +99 →
+64. Le diag moteur passe de 647 à 408 entrées de log sur 4 tours.

**Paramètre restant** : fertBaseRate = 1 (arbitrage 2026-11-02) —
une femme mariée de 16-25 ans avec un mari jeune conçoit à chaque
tour éligible. Si le taux de naissances reste trop élevé après ce
fix, le levier est la baisse de fertBaseRate (paramètre « Fécondité
de base », onglet Paramètres — pas d’arbitrage pris ce jour).

## 2026-11-14 (suite 3) — Les bâtiments de prérequis remplacent le tier précédent

**Contexte** (demande « pour les bâtiments : les bâtiments de
prérequis doivent remplacer le bâtiment de tier précédent ») : le
champ `requis` d’une construction (Caserne ← Poste de garde, Place
du marché ← Echoppe, Port de pêche et Port de commerce ← Ponton,
Hôpital ← Clinique, Barraquements ← Caserne, Usine ← Camp de
travailleurs…) exigeait la présence du bâtiment inférieur mais le
LAISSAIT dans la ville : ses effets restaient comptés en cumul, à
l’inverse des remplacements explicites (`remplaceBatiment` : Silo à
grain ← Grange, Ecole supérieure ← Ecole intermédiaire, Camp de
travailleurs ← Camp de bûcheron et Camp de mineur) qui neutralisent
le remplacé. 17 paires prérequis/successeur du référentiel n’étaient
pas couvertes, et le mutateur `faireConstruire` laissait le prérequis
dans la liste `ville.batiments` alors que le moteur ne neutralisait
rien du tout.

**Règle (2026-11-14)** : un bâtiment qui porte un `requis` REMPLACE
son prérequis à la construction — effets neutralisés dans le moteur
ET retrait de la liste des bâtiments de la ville (même mécanique que
les tiers d’aménagements, vague 3c). `remplaceBatimentRef` unionne
désormais les remplacements explicites (`remplaceBatiment`) et le
prérequis ; deux successeurs d’un même prérequis coexistent (Port de
pêche et Port de commerce remplacent chacun le Ponton, pas l’un
l’autre). Aucun aménagement ne porte `requis` : la règle ne concerne
que les bâtiments. La propagation est automatique aux effets, caps
de métiers, garnison, routes commerciales et domiciles, ainsi qu’à
l’affichage (« remplacé par »).

**Changement de régime des cumuls** (chiffres des tests) : Poste de
garde + Caserne ne cumule plus (domiciles apportés : 10 au lieu de
20) ; Place du marché + Plateforme commerciale → +2 routes (et non
+3) ; Place + Guilde des marchands reste +3 (la Guilde remplace la
Plateforme, pas la Place) ; la Place du marché qui exige l’Echoppe
retombe à +1 route au lieu de +2. Les états sauvegardés existants ne
sont pas modifiés rétroactivement : seule la construction future
retire le prérequis de la liste.

## 2026-11-15 (retour du matin) — Chaîne nourriture, Fermier +20, Pêcheur +6 sans bétail, Sanctuaire de Samodiva au coût de Soie, densités labo 4 %

**Chaîne nourriture** (retour « pour les bâtiments nourriture, la
vraie chaine est grange -> silo à grain -> moulin à vent -> guilde
des artisans de la terre ») : le champ `requis` complète la chaîne
aux deux bouts — le Silo à grain EXIGE la Grange, la Guilde des
artisans de la terre EXIGE le Moulin à vent (le Moulin à vent
exigeait déjà le Silo à grain) ; chaque successeur REMPLACE son
prérequis (règle des prérequis du 2026-11-14) et le remplacement
explicite du Moulin couvre toute la chaîne (Silo + Grange).

**Guilde des artisans de la terre** : augmente de 5 la production
de Nourriture EN ÉTÉ (+5 Nourriture par tour, effet `ete` du canal
« Nourr - été », crédité au stock EN PLUS de la nourriture
générale, jamais doublonné avec les flux normaux — le Charbon −1
reste un flux permanent). Le canal s’appelle
`effetsNourrEteBatimentsVille` : bâtiments remplacés exclus,
branché dans l’étape « Nourr - été » du tour aux côtés des
aménagements Champ/Rizière.

**Fermier** : 20 Nourriture en été (avant 15) — la fiche reste
`ete` (été seulement). **Pêcheur** : 6 Nourriture TOUTE L’ANNÉE
(avant 4) et PAS de bétail — l’ancien bonus « +0,5 Bétail par
Pêcheur dans une ville côtière avec bâtiment côtier (Ponton) » du
2026-11-02 est retiré ; le champ `cotier` du référentiel ne régit
plus que les EMPLACEMENTS de métiers (capMetierVille). Configs
sauvegardées : garde-fous de migration par cfgOf (5/10/15 → 20
pour le Fermier ; 4 → 6 pour le Pêcheur, fiche jamais été), les
valeurs personnalisées par l’arbitre sont conservées.

**Sanctuaire de Samodiva** : ne produit PAS 5 Soies par tour —
les 5 Soies deviennent un COÛT de construction (20 Or + 20 Bois +
5 Soie) ; le bonus « Fermiers +2 Nourriture par habitant en été »
est inchangé. (NB : l’entrée du référentiel est orthographiée
« Sanctuaire de Salmodiva » ; renommage à arbitrer séparément —
le nom est une clé d’état.)

**Densités du labo générateur** : les 6 ressources de base passent
de 3,5 % à 4 % (Baleines, Poissons, Or, Fer, Charbon, Soie) ; le
Bétail et les Ruines à 5 % (Bétail : 4,5 → 5 % ; Ruines :
6 → 5 %, proximité 0 % conservée : ruines toujours éparpillées) ;
le Geyser reste hors champ (12 %). Cache-buster ?v=23.

## 2026-11-15 (suite) — Merveilles naturelles : plus aucune muette ; « Salmodiva » confirmé

**Retour Thibaut** : « dans les merveilles naturelles, caverne de la
tisseuse et jardins flamboyants n'ont pas de texte ».

**Diagnostic** : `resumeConstruction` ne rendait ni le canal
`effetsParRang` ni le canal `bonheurApporte` — les deux seules
merveilles portant ces canaux (Caverne de la tisseuse : +1 Soie par
rang d'habitation ; Jardins Flamboyants : +10 Bonheur) affichaient
donc un résumé VIDE dans le wiki et le picker, alors que leurs
effets s'appliquaient bien en jeu. Les 8 autres merveilles étaient
déjà couvertes par les canaux classiques.

**Règle** : tout canal d'effet porté par une construction du
référentiel DOIT être rendu par le résumé — un effet invisible dans
le wiki est un bug d'affichage, pas une spécificité. Rendu ajouté :
`+{quantité} {ressource} par rang d'habitation / tour` pour
`effetsParRang`, `+{n} Bonheur dans l'habitation` pour
`bonheurApporte`. Test de garde : les 10 merveilles naturelles
rendent toutes un résumé non vide, libellés exacts vérifiés pour
Caverne et Jardins.

**Arbitrage orthographe** : Thibaut confirme que « Salmodiva » est
l'orthographe voulue — l'entrée du référentiel « Sanctuaire de
Salmodiva » est CORRECTE telle quelle, PAS de renommage (le nom
reste une clé d'état stable). La mention « renommage à arbitrer »
du 2026-11-15 (retour du matin) est close.

## 2026-11-15 (suite 2) — Bonheur affiché de la carte de ville : LE calcul du moteur (Jardins Flamboyants visibles)

**Retour Thibaut** : « jardins flamboyants ne semble pas
fonctionner ».

**Diagnostic** : le +10 Bonheur des Jardins Flamboyants (canal
`bonheurApporte`) S'APPLIQUAIT bien côté moteur — le calcul
complet `bonheurVilleComplete` (utilisé par la migration par
bonheur et le statut social) somme bien le canal, et un test
moteur (merveillesNaturelles.test.ts) le vérifiait déjà. Mais
l'AFFICHAGE de la carte de ville (VilleCarte.tsx) recalculait le
bonheur À LA MAIN : `min(100, bonheurVille + bonus de régime)`,
en OMETTANT le canal des merveilles naturelles (et le dogme
`bonheurVille` de la culture de la ville) — le chiffre affiché ne
bougeait donc jamais à la construction des Jardins, d'où
l'impression de dysfunctionnement.

**Règle** : TOUT affichage du bonheur d'une ville DOIT appeler le
calcul complet du moteur (`bonheurVilleComplete`) — jamais une
recopie de formule. La carte de ville affiche désormais la valeur
du moteur et détaille les contributions entre parenthèses
(régime, dogme, merveilles). Test de garde ajouté : les Jardins
ajoutent exactement +10 au bonheur complet, cumulé au reste,
plafonné à 100.

Au passage corrigé par la même règle : le dogme de la Liberté
(effet `bonheurVille`, +10 dans les villes de la culture
porteuse) n'apparaissait pas non plus dans l'affichage.

## 2026-11-15 (suite 3) — Productions réelles des métiers affichées dans la page Population

**Retour Thibaut** : « il faudrait que les productions réelles des
métiers des joueurs soient affichées dans la page population ».

**Règle** : la carte « 🏘️ Métiers et places par ville » de la page
Population porte une colonne « Production / tour » : pour chaque
métier de chaque ville, la production brute RÉELLE par tour — LA
valeur du moteur, pas un recalcul parallèle. Source : le canal
`parMetier` de `detailGainsVille` (economie.ts), décomposition PAR
MÉTIER du canal `metiers` existant : saison courante appliquée (le
Fermier ne produit qu'en été), fiche × multiplicateur de rang
social (bourgeois ×1,5, noble ×1,5) × bonus guildes tier 3 (Guilde
des marins +0,5 Or/Commerçant…) × merveilles mondiales (Sanctuaire
de Salmodiva +2 Nourriture/Fermier en été…) × champs nourriciers
(Naturalisme +1/Fermier en été), AVANT taxes. « — » = ne produit
rien dans les conditions actuelles (métier absent du canal, ex.
Fermier hors été ; enfant ; métier non productif). La ligne
Sans-emploi ne montre une production QUE si le dogme du Travail
(travailNourriture) crédite les sans-emplois. Les cités libres
n'ont pas de production créditée par le moteur (colonne vide) ;
les taxes et le net restent dans le détail de la carte de ville.

**Invariants (test de garde)** : la somme des ressources du canal
parMetier, tous métiers confondus, égale EXACTEMENT le canal
metiers commun — chaque crédit passe par le même helper (aucun
double comptage possible) ; Fermier présent en été (+20 × nb),
absent hors été ; Pêcheur +6 toute l'année.

## 2026-11-16 — Retour au tirage de conversion pondéré par le tourisme (arbitrage Thibaut « je préférais l'ancien »)

**Arbitrage.** La V2 « Pression/Ancrage » (2026-11-14, sections
supersédées ci-dessus) est RETIRÉE. Retour à l'ANCIEN mécanisme,
arbitré SANS le poids des compatriotes : chaque habitant vivant
(hors Dirigeant) a **conversionProba = 5 %** par tour de se
convertir ; la culture d'arrivée est tirée **au hasard pondéré par
le TOURISME de chaque culture du monde** (pression : tourisme
général + tourisme des habitations de la culture). Toutes les
cultures du monde sont candidates, **la culture actuelle incluse**
(tirée = pas de conversion, le jet est « consommé »).

**Éléments conservés / transformés.**
- **Évangile** (pressionCulture +0,1) : le poids de SA culture
  ×1,1 dans le tirage.
- **Nationalisme** (conversionLocale +0,15) : pour un habitant
  d'une autre culture vivant dans une ville de la culture, +0,15 ×
  poids total des AUTRES cultures ajouté au poids de la culture
  d'accueil — dans le tirage, pas de jet séparé.
- **Guilde des évangélistes** (conversionLocalePlus) :
  TRANSFORMÉE — « poids dans la conversion ×1.1 » comme
  l'Évangile, appliqué au poids de la culture de la ville
  d'accueil pour les habitants de cette ville (l'ancien « +10 %
  de part vers la ville d'accueil » du pattern Nationalisme est
  retiré).
- **Tour de Crystal** (merveille, ancrageConversionMultVille) :
  « chances de conversion réduites de 10 % » = proba du jet ÷1,1
  pour les habitants de la ville.
- **Ordre du tour** : la conversion (4bis) reste AVANT la
  migration (4ter, arbitrage incident salon L2 du 2026-11-14) ;
  cf. le NB de la section « Conversion culturelle AVANT la
  migration ».

**Paramètres.** conversionProba (0,05) REVIENT, réglable
(PARAM_META, groupe Culture) ; conversionPoidsLocal /
conversionTaux / conversionPlancher / conversionAncrageNoble /
conversionMemeCulture sont retirés. Migration ciblée
**conversionTirage2026** (patron taxes25, sans bump de tampon) :
purge des 5 clés mortes + pose le flag ; la migration V2
conversionDeterministe2026 subsiste pour les vieilles sauvegardes
et ne détruit plus conversionProba (seule conversionMemeCulture
reste délétée).

**Verrous.** engine/conversion.test.ts réécrit (7 tests : jet 5 %
vivants hors Dirigeant/décédé ; pondération tourisme ; culture
actuelle candidate ; Guilde ×1,1 ; Tour de Crystal proba ÷1,1 ;
migration conversionTirage2026 idempotente ; updateCityCultures)
; dogmes.test.ts et tier3.test.ts réalignés (poidsConversion) ;
merveilles.test.ts (Tour de Crystal proba) ; migrationBonheur.test
(ts) test d'ordre réécrit en deux tours (conversionProba 0 puis 1)
; regression.test.ts : l'invariant « une seule passe de
conception » AMENDÉ — une femme enceinte qui fait une FAUSSE
COUCHE à l'étape santé (arbitrage 2026-11-02) peut RE-CONCEVOIR à
la passe des naissances du même tour (cas Béatrix Morneplaine,
graine 20261018 T3, révélé par le décalage du flux aléatoire) :
conceptions = nouvelles enceintes + re-conceptions après fausse
couche, toujours PAS de grossesse de 0 tour. **312/312 tests
natifs.** Diag régénéré : log 408 → 463, commandants J1 4 → 3
(le tirage par habitant consomme plus de rng, tout le flux aléatoire
aval est décalé — rien d'autre ne diffère).

---

## 2026-11-16 (suite) — Peuple des habitants : identité héritée de la mère, immuable, avec effets (arbitrage Thibaut)

**Arbitrage.** « Rajouter un nouveau paramètre pour les habitants : le
peuple. Le peuple fonctionnerait comme la culture mais serait défini par
le peuple choisi par le joueur au début de partie, et héréditaire par la
mère. L'idée est que le peuple d'un habitant offre un bonus, comme les
cultures, à la différence près qu'un habitant ne peut jamais changer
de peuple. » Acté 2026-11-16 :

- le champ `peuple` est posé au SETUP (peuple du joueur porteur) ;
- **hérité par la MÈRE** à la naissance (bâtards inclus) ; le prénom est
  tiré dans la banque de noms du peuple de la mère (repli : porteur) ;
- **immuable** : ni la conversion culturelle ni la migration ne le
  touchent jamais — il n'y a PAS de mécanique de changement de peuple ;
- les vieilles sauvegardes sont rattrapées par `normaliserEtat`
  (backfill idempotent au peuple du porteur).

**Premier effet test : les Khazhags Nains « isolationnistes ».** Nouveau
peuple sélectionnable (banque de noms n°2 : Schwarzmond, Alaric…). La
nouvelle table `effetsPeuple` du référentiel porte, par peuple, des
modificateurs ADDITIFS en **points absolus** (5 % → 3 %, pas −20 %) :

- `migrationBonheurMod : -0.02` — −2 points de chances de partir à cause
  du bonheur ;
- `conversionProbaMod : -0.02` — −2 points de chances au jet de
  conversion culturelle (après la division Tour de Crystal, clampé à 0).

**Cités libres.** Chaque cité libre du setup porte le peuple de son
joueur ; une cité libre qui APPARAÎT en cours de partie reçoit un peuple
TIRÉ AU HASARD parmi les peuples disponibles (tirage sauvegardé dans la
cité) ; les habitants qui la quittent conservent leur peuple (immuable).
Une ville qui DEVIENT cité libre en cours de partie reçoit aussi un
peuple tiré au hasard.

**Affichage.** Colonne « Peuple » dans la page Population (après la
culture).

**Verrous.** engine/peuple.test.ts (8 tests : référentiel/banque 2/
effets ; setup peuple joueur + cités libres ; héritage mère + banque de
prénoms ; jamais converti, photo avant/après tir forcé ; jet Khazhag
0,05 − 0,02 = 0,03 vs Basiléens 0,05 ; départ bonheur −2 points absolus
élément-wise, clamp 0 ; rattrapage normaliserEtat idempotent ; cité
libre apparue peuple aléatoire, partants le conservent). 320/320 tests
natifs. Le tirage peuple de `ajouterCiteLibre` reste TOUJOURS consommé
(flux aléatoire inchangé pour les tests seedés). Diag régénéré.

---

## 2026-11-16 (suite 2) — Fiche de faction « Nains » Khazhags : Or des mines, clause d'arrivée, talents par Lauriers (arbitrages Thibaut)

**Système acté** (sessions de design 2026-11-16) : une faction = une
fiche de peuple à **strate de base** (table `effetsPeuple`, active dès
le setup) **+ des TALENTS débloqués par LAURIERS** de voies de victoire
(« base au setup + chaque fois qu'un palier de victoire est atteint il
déverrouille un talent de faction »). Le talent est **ENTIÈREMENT
DÉRIVÉ de `p.lauriers`** (talentsActifs, table `talentsPeuple`) :
aucun état à stocker ni synchroniser, le multijoueur n'a rien à
transporter. Entrées d'une même voie ADDITIONNÉES (L1 + L3 cumulés dès
le Laurier III). Arbitrages transverses : **forces pures** (pas de
faiblesses), **choix libres avec doublons possibles** (les effets sont
portés par le JOUEUR, jamais par la faction — aucun compteur global),
et le talent Scientifique est **porté par le joueur** (« tous les
habitants du joueur » : un immigrant d'autre peuple chez le Nain
profite du savoir-faire nain).

**Fiche Khazhags Nains (actée, table effetsPeuple + talentsPeuple) :**

- **Or des mines** (base, `emplacementsParAmenagement`) : +1 emplacement
  de Commerçant par aménagement de Carrière, Mine d'Or, Mine de Fer ou
  Mine de Charbon (tiers 2/3 compris — s'additionne aux emplacements
  propres des fiches des mines, lu dans la cap de métier de la ville).
- **Isolationnistes, 3e clause** (base, `poidsArriveeMod : 0,8`) :
  arbitré « **poids ×0,8** » — MULTIPLICATIF sur le poids de tirage
  des destinations d'un joueur Khazhag, uniquement pour les migrants
  d'AUTRES joueurs (migration INTERNE inchangée). Hors convention des
  points absolus des deux autres clauses : arbitré explicitement en
  POIDS.
- **Économique** — Laurier I « Routes de l'entrefer » (`emplacementsParRoute`) :
  +1 emplacement de Mineur et +1 Commerçant par route sortante, dans la
  ville d'ORIGINE. Laurier III « Or du commerce nain » (`fluxParMetier`) :
  Commerçants +0,5 Or/tour, avant taxes, × multiplicateur de rang
  (patron Guilde des marins, canal `parMetier`).
- **Scientifique** — Laurier I « Savoir des profondeurs » (`fluxParMetier`) :
  Mineurs, Forgerons et Charbonniers +0,1 Science/tour, avant taxes,
  × multiplicateur de rang. Laurier III : à définir.
- **Militaire** — Laurier I « Semelles de granit » : les armées naines
  peuvent entrer sur les cases de montagne pour 2 PM — règle de
  PLATEAU, aide de jeu affichée, jamais moteur (même convention que
  les dogmes). Laurier III « Guerre des tunnels »
  (`reductionLeveeParBatiment`) : Poste de garde −10, Caserne −20,
  Barraquements −30 Or sur le prix de levée (par bâtiment présent
  dans la ville de levée, S'ADDITIONNE aux canaux réductionLeveeArmee
  et aux lois de régime, plancher 0).

**Verrous** (engine/talentsPeuple.test.ts, 7 tests : référentiel 5
talents sur voies valides ; talentsActifs dérivés des Lauriers
(ordre strict, voie hors fiche, peuple sans fiche, joueur absent) ;
Or des mines écart Nains/Basiléens = +4 pour 4 mines, sans ctx aucun
effet ; Routes de l'entrefer +1 Mineur/+1 Commerçant par route
sortante ; Savoir des profondeurs +0,1 Science par Mineur AVANT
taxes, portée joueur (habitant Basiléen chez le Nain profite aussi) ;
Guerre des tunnels −60 pour Poste+Caserne+Barraquements, rien avant
le Laurier III ; poids ×0,8 — même flux de tirage, chaque poids
Khazhags = poids Basiléens × 0,8, helper défaut 1). 395 tests natifs
(388 + 7). Reste à faire (arbitré différé) : affichage UI des
talents (fiche peuple lisible au setup/radar).

---

## 2026-11-16 (suite 3) — Conditions des LAURIERS réécrites (arbitrage Thibaut, textes d'affichage)

Les textes de conditions des Lauriers (vidés le 2026-10-24) sont
RÉÉCRITS au référentiel — validation TOUJOURS MANUELLE au radar
(décision inchangée), le moteur ne vérifie pas ; les textes
réactivent le survol « prochain : … » du radar et sont ACTUALISÉS
automatiquement dans les configs sauvegardées par le garde-fou
« mise à jour des conditions » de cfgOf. **Motif acté : chaque voie
suit le même escalier** — Laurier I spécifique → habitation rang 2
(Cité/Donjon) → Laurier III spécifique → habitation rang 3
(Grande Cité/Forteresse) → Laurier IV = triomphe.

- **Culturelle** : I « Accumuler 100 Tourisme » (même seuil que le
  Rang I de pontificat — synergie assumée) ; II rang 2 ; III
  « 3 merveilles » (merveilles mondiales, uniques au monde) ; IV
  « Toutes les habitations du monde, y compris chez les autres
  joueurs, sont de ta culture » (arbitré MONDIAL).
- **Démographique** : I « 3 habitations » ; II rang 2 ; III « 100
  bourgeois » ; IV « 90 de bonheur dans toutes tes habitations ».
- **Diplomatique** : I « 2 cités libres vassales » ; II rang 2 ;
  III « rang d'Empereur » (rang de pays 5) ; IV « 12 émissaires
  dans la même cité libre ».
- **Économique** : I « 2 routes commerciales » ; II rang 2 ; III
  « 50 Commerçants » (confirmé après hésitation) ; IV « 5 guildes »
  (bâtiments uniques par ville : plusieurs villes nécessaires).
- **Militaire** : I « 300 points d'armée en campagne » (arbitré —
  lourd pour un palier I, assumé) ; II rang 2 ; III rang 3 ; IV
  « −100 Or de levée d'armée dans une de tes habitations »
  (faisable : canaux réductionLeveeArmee 63 max + Conscription
  autoritarisme jusqu'à 50 + talent Khazhags « Guerre des tunnels »
  60 — plusieurs chemins, synergie fiche Nains).
- **Scientifique** : IGNORÉE pour l'instant (conditions laissées
  vides, à arbitrer plus tard — propositions faites : 5
  Scientifiques / 20 Science par tour / Observatoire et
  Laboratoire de Falheim).

**Faisabilité vérifiée au référentiel** : l'escalier rang 2/rang 3
est atteignable (Hameau→Cité→Grande Cité / Motte→Donjon→Forteresse,
bâtiments rang 3 et guildes présents), 5 guildes ≥ 7 existantes,
merveilles mondiales au nombre de 5.

## 2026-11-16 (suite 4) — LAURIERS I à V : palier commun au IV, triomphes au V (arbitrage Thibaut)

Refonte de l'escalier acté en suite 3 : **les voies passent à CINQ
Lauriers**. Le motif devient — Laurier I spécifique → habitation
rang 2 (Cité/Donjon) → Laurier III spécifique → **Laurier IV COMMUN
à toutes les voies : habitation de rang 3 (Grande Cité ou
Forteresse)** → **Laurier V = le triomphe de la voie** (l'ancien
Laurier IV de la suite 3). Obtenir le Laurier V = VICTOIRE (le
moteur valide désormais à 5 Lauriers cochés, plus 4).

- **Culturelle** : V « Toutes les habitations du monde (y compris
  chez les autres joueurs) sont de ta culture ».
- **Démographique** : V « 90 de bonheur dans toutes tes
  habitations ».
- **Diplomatique** : V « 12 émissaires dans la même cité libre ».
- **Économique** : V « 5 guildes ».
- **Militaire** : III réécrit « Posséder une habitation avec 4
  bâtiments militaires » (arbitré : TOUTE la famille Militaire du
  référentiel compte, quartiers inclus — Bas quartier, Quartier
  intermédiaire, Haut quartier, Banlieue ; faisable dès le rang 2 :
  Herses + Caserne + Réseau de routes + Tour de sorcier) ; V
  « −100 Or de levée d'armée dans une de tes habitations ».
- **Scientifique** : toujours différée (5 Lauriers vides).

**Crises** (arbitrage Thibaut, révision de la règle « chaque Laurier
I-III déclenche une crise ») : **une crise est tirée aux Lauriers I
et III UNIQUEMENT** — pas de crise aux Lauriers II, IV ni V.

Conséquences moteur : `cocherLaurier` borne 1-5 (ordre strict
inchangé), la proclamation de victoire passe au Laurier V, le radar
affiche Lauriers validés / 5, et le journal ne rappelle la crise
qu'aux paliers I et III. Les Lauriers déjà validés dans les parties
en cours (p.lauriers) sont conservés : un joueur à 4 Lauriers doit
désormais le triomphe (Laurier V) pour gagner.

## 2026-11-16 (suite 5) — JAUGES AUTOMATIQUES des Lauriers, coche manuelle (arbitrage Thibaut)

« Jauge automatique avec coche manuelle me semble bien » — l'app
CALCULE où en est chaque joueur sur chaque condition et l'affiche,
mais la validation reste 100 % manuelle au radar (arbitre
maître). Motifs actés :

- **Culturelle I** : « avoir 100 tourisme correspond à avoir une
  PRODUCTION de 100 tourisme » — le texte devient « Produire 100
  Tourisme par tour » (le Tourisme n'est jamais cumulé : stock =
  production, resynchroniserTourisme).
- Affichage : progression « actuel/cible » à côté des coches du
  tableau de l'accueil ET au survol du radar (« prochain : …
  (34/50) »).
- **Pourquoi pas de coche auto** : certaines conditions sont
  transitoires (300 pts d'armée perdus, routes fermées, rang déchu)
  alors qu'un Laurier validé ne se dévalide pas ; et les talents de
  peuple en dérivent — les allers-retours y mettraient le feu.

Arbitrages de comptage (proposés puis actés avec les jauges) :
- « Habitations » du monde (Culturelle V) = les VILLES des joueurs ;
  les cités libres sont des cités, pas des habitations.
- Militaire III : TOUTE la famille Militaire compte (quartiers
  inclus), bâtiments PRÉSENTS dans la liste de l'habitation (les
  remplacements neutralisent les effets, pas la présence).
- Économique V : 5 bâtiments de famille Guilde présents chez le
  joueur.
- Militaire V : réduction TOTALE de la MEILLEURE habitation
  (bâtiments + Conscription × rang de pays + talents de peuple),
  même formule que le prix de levée.
- Armée en campagne (Militaire I) : somme des PUISSANCES des armées
  levées du joueur ; les garnisons (calcul par ville) ne comptent
  pas.

Audit de faisabilité préalable : 100 % des conditions des 5 voies
définies sont calculables depuis l'état existant (zéro champ
nouveau) ; la voie Scientifique (différée) reste sans jauge
(repli « … »).

## 2026-11-17 — FICHE KHAZHAGS NAINS (2) : Or des mines différencié, Forge, métier Ingénieur, Grand Atelier des Ingénieurs (arbitrages Thibaut)

Demande Thibaut du 17/11 + arbitrages demandés dans la foulée :

- **Or des mines** (effet de base, `effetsPeuple`) devient
  DIFFÉRENCIÉ par type de mine (tiers 2/3 inclus) : « +1
  commerçant pour les aménagements de mine d'or, +1 emplacement de
  mineur pour les aménagements de carrière, +1 emplacement de
  forgeron pour les mines de fer et +1 emplacement de charbonnier
  pour les mines de charbon » (plus de +1 Commerçant générique sur
  les 4 types).
- **Forge** (NOUVEAU bâtiment de faction) : coût 10 Or + 8 Pierres,
  consomme 1 Bois par tour, +2 emplacements d'Ingénieur et +1
  emplacement de Charbonnier. **Arbitré : construite dans les
  groupes Ville ET Château** (2 entrées du référentiel).
- **Ingénieur** (NOUVEAU métier dédié à la faction) : « augmentent
  l'or par tour des habitants de 10 % et la science par tour des
  habitants de 10 %, c'est l'équivalent de banquier + professeur »
  (canal des taxes, cumul additif avec les autres titulaires).
  **Arbitré : roturier** (pas bourgeois).
- **Grand Atelier des Ingénieurs** (NOUVELLE merveille mondiale
  unique) : coût 80 Or + 40 Pierres + 20 Fer + 20 Charbon,
  consomme 1 Charbon par tour, « compte comme une guilde en ce qui
  concerne les conditions de victoire » (famille Guilde → jauge
  Économique V). « Tous les ingénieurs de votre pays augmentent
  la génération d'or de 20 % au lieu de 10 % et la génération
  [de science] de 50 % au lieu de 10 % » — **arbitré : 20/50 AU
  LIEU DE 10/10, pas additif** (le message de Thibaut portait
  « génération d'or » deux fois ; la seconde clause se lit comme
  la SCIENCE, sinon elle contredit la première). **Arbitré :
  réservé aux Khazhags Nains aussi** (comme la Forge).

Décisions d'implémentation (proposées, non arbitrées) :

- `peuples: ['Khazhags Nains']` sur les 3 entrées : le picker
  MASQUE le bâtiment chez les autres peuples, le mutateur REFUSE
  (garde-fou BLOQUANT, même calibre que l'unicité mondiale —
  exclusivité réelle, coût non débité).
- `uniqueAuMonde: true` sur le Grand Atelier : l'unicité mondiale
  (1 seule, 1er construit) s'étend AU-DELÀ de la famille
  « Merveille » — le Grand Atelier est de famille Guilde mais
  reçoit le même garde-fou, la même alerte rouge et le même BYPASS
  de groupe que les merveilles (constructible dans toute
  habitation, Ville ou Château).
- `batimentDeFaction: true` sur Forge et Grand Atelier : la loi
  Déisme « Monuments pieux » (+N Scientifiques par bâtiment de
  faction) s'active sur eux — comportement voulu, prévu depuis le
  retour arbitre du 2026-10-29 (« les bâtiments de faction vont
  revenir — laisse le Monuments pieux sur eux »).
- Forge : famille Economique (elle occupe le créneau « 1
  bâtiment Économique par rang » de la ville) — pour ne pas gonfler
  la famille Militaire ni la jauge des guildes ; rang
  d'habitation 1. Grand Atelier : rang 3 (convention merveilles),
  il occupe le créneau « 1 Guilde par ville » de sa ville
  (conséquence assumée de « compte comme une guilde »).
- Les parts d'Ingénieur vivent dans le RÉFÉRENTIEL
  (`ingenieurOrPart` / `ingenieurSciencePart` sur le Grand
  Atelier), lues par `partsIngenieurJoueur` (niveau JOUEUR, patron
  `scienceProfesseurPlusVille` mais pays) — rien ne vit dans le
  code. Sans Grand Atelier : +10 %/+10 % (patron Banquier +
  Professeur codé sur `C.p.metierIngenieur`, paramètre semé par
  `mergeParams`).
- Configs sauvegardées : les 3 constructions et la ligne métier
  Ingénieur sont AJOUTÉES automatiquement par le garde-fou
  `cfgOf` (complétion par nom / métiers manquants), SANS bump de
  `SCHEMA_VERSION_CONFIG` — la partie en cours les reçoit sans
  republier la config.

---

## 2026-11-17 (retour fiche) — Fiche peuple du wiki : pouvoirs HABITANTS vs pouvoirs JOUEUR séparés, bâtiments & merveilles de faction, mise en page (arbitrage Thibaut)

**Arbitrage.** Retour Thibaut sur la fiche Khazhags du wiki :
« la mise en page n'est pas très propre », « sépare les pouvoirs des
nains HABITANTS de juste les pouvoirs que reçoit le joueur s'il joue
nain », « il manque les bâtiments et merveilles de faction ».

- **Séparation des pouvoirs.** La table `effetsPeuple` porte
  désormais DEUX textes séparés : `effetHabitants` (pouvoirs portés
  par CHAQUE habitant du peuple : Isolationniste — migration,
  conversion, attraction ×0,8) et `effetJoueur` (pouvoirs portés par
  le peuple du JOUEUR porteur : Or des mines — emplacements par
  aménagement, profitant à toute sa population, pas aux habitants
  Khazhags vivant chez un autre joueur). L'ancien champ combiné
  `effet` devient optionnel, gardé comme REPLI d'affichage pour les
  fiches/vieilles configs qui ne portent que lui — les modificateurs
  moteur (champs structurés) sont inchangés.
- **Bâtiments & merveilles de faction.** La fiche liste les
  constructions du référentiel réservées au peuple (champ `peuples` :
  Forge, Grand Atelier des Ingénieurs), doublons Ville/Château
  fusionnés (groupes en badge), avec rang, famille, coût et effets
  calculés par le moteur (mêmes canaux que le wiki Bâtiments) ;
  badge « unique au monde » pour `uniqueAuMonde`/famille Merveille.
- **Mise en page.** Fiche réorganisée en sections libellées, cartes
  de largeur égale (`.fiche-pouvoir`) : Pouvoirs des habitants ·
  Pouvoirs du joueur · Talents par voie · Bâtiments & merveilles de
  faction. Le paragraphe technique d'en-tête est remplacé par une
  phrase lisible.

**Verrous.** peuple.test.ts : assertions des deux textes séparés
(Isolationniste / Or des mines). 342/342 tests moteur locaux, CI 404.

---

## 2026-11-18 — Fiche « PEAUX VERTES » : deuxième faction jouable (fiche Thibaut)

**Fiche fournie par Thibaut** (deuxième faction, après les Khazhags
Nains). Le peuple PEAUX VERTES existait déjà comme peuple LIBRE
jouable (banque de noms n°1) : la fiche ajoute ses pouvoirs, ses
talents et ses constructions, sans toucher au système.

### Base (effetsPeuple, deux canaux)

- **Taillés pour la guerre** (pouvoirs HABITANTS) : un habitant
  Peaux-Vertes de métier Commandant, Soldat ou Garde ne consomme
  AUCUNE nourriture — règle évaluée AVANT le rang social, le dogme
  et le régime : même un noble Garde ne consomme rien. Portée par le
  peuple de l'HABITANT (hérité de la mère), où qu'il vive.
- **Union du Klan** (pouvoirs JOUEUR) : fonder une habitation coûte
  3 Bois et 5 Or de moins — uniquement le PREMIER rang du type (la
  fondation) ; les AMÉLIORATIONS de rang ne sont jamais réduites
  (cliquet), la réduction est clampée à 0 par ressource.

### Bâtiment & merveille de faction

- **Autel Eud Guer** (bâtiment de faction, Ville ET Château, rang
  d'habitation 1, 6 Bois + 12 Or, réservé PEAUX VERTES) : −15 Or sur
  la levée d'armée dans cette habitation (cumulatif par exemplaire,
  même canal que les réductions de bâtiments) et +15 Taudis.
- **Grand Autel Noirecendre** (merveille de faction, famille
  Merveille → unique au monde, 80 Or + 60 Bois + 20 Pierre) : tant
  qu'elle tient, chaque Autel Eud Guer du joueur (toutes villes)
  gagne +15 Or de levée, +1 émissaire et +15 Taudis
  (canal `buffBatiment*`, niveau JOUEUR, rétroactif sur les autels
  déjà posés).

### Talents (lauriers, renommables par l'arbitre)

- **Démographique I « Crocs et pièges »** : Chasseurs +1
  Nourriture/tour (flux par habitant avant taxes, même patron que la
  Guilde des marins) et +5 emplacements de Chasseur PAR RANG
  d'habitation (rangNiveau) ; **III « Autels hurlants »** : +10
  Bonheur par Autel Eud Guer (avant le plafond 100).
- **Militaire I « Jambes de raid »** : +1 PM et 1 armée
  supplémentaire — règle de PLATEAU, texte seul : le moteur n'a ni
  PM ni plafond d'armées (ce dernier a été retiré, retour
  2026-10-18) ; **III « Klan en marche »** : coût de levée −10 Or
  PAR ARMÉE POSSÉDÉE, appliqué APRÈS les réductions de ville, plancher
  0, volontairement HORS `reductionLeveeArmeeVille` pour ne pas
  fausser la jauge des Lauriers (niveau habitation).
- **Diplomatique I « Serments de sang »** : tribut vassal +2 % par
  Autel Eud Guer, ADDITIF aux canaux existants (dogme Mère Patrie,
  Guilde des diplomates, régime), partagé entre l'impôt manuel
  (`impotsVassaux`) et le tribut de fin de tour ; **III « La peur du
  klan »** : coût de levée des armées des VASSAUX +10 Or par rang
  de pays du SUZERAIN (`prixArmee` reçoit le suzerain en 5e
  argument, `ArmiesPanel` le passe sur les 7 grilles) et +2
  emplacements de Garde par Autel.

**Verrous.** `peauxvertes.test.ts` (12 tests) : référentiel, deux
canaux base, consommation 0, fondation réduite vs amélioration
intacte, autel (levée/Taudis), Grand Autel (buffs + unicité via
`merveilleConstruiteAilleurs`), Démo I/III, Mil I inerte vs Mil III,
Dipl I ratios ×1,02/×1,04, Dipl III (+2 Gardes, +10/+20 Or Baronnie
→ Comté).


## 2026-12-02 — Seuls les peuples libres et les Khazhags Nains existent (arbitrage Thibaut)

**Arbitrage.** « Seuls les peuples libres et les Khazhags Nains
doivent exister. Les autres doivent disparaître. » Acté 2026-12-02 :

- **peuplesLibres** (jouables) : Basiléens, PEAUX VERTES, ELFES D'OR,
  Sylvains — inchangés ;
- **peuplesAutres** (PNJ du monde) : les **NORLS** et les **VERMINES
  DE KAOSS** sont RETIRÉS du référentiel ; seuls les **Khazhags
  Nains** restent ;
- les KROVORS, THRAKSANS, LEGIONS D'OUTRE-TOMBE et HOMMES LEZARDS
  avaient déjà disparu du référentiel lors des vagues précédentes.

**Purge des configs sauvegardées.** Même patron que la purge des
merveilles (2026-10-27) : un bloc de `cfgOf` filtre `peuplesLibres` et
`peuplesAutres` des noms retirés, à CHAQUE lecture, idempotent, SANS
bump de `SCHEMA_VERSION_CONFIG` (règle (x)) — sans lui, `alignerPeuples`
conservait leurs fiches vides comme des peuples « personnalisés »
hors référentiel, encore visibles dans l'onglet Peuples. Les clés
mortes de `BANQUE_PEUPLE` (HOMMES LEZARDS, NAINS, NORLS, LEGIONS
D'OUTRE-TOMBE, VERMINES DE KAOSS, KROVORS, THRAKSANS) sont retirées ;
seuls les 5 peuples existants portent une banque de noms.

**États existants.** Un joueur ou habitant dont l'état porte
`peuple: 'NORLS'` (ou Vermines) garde son étiquette : identité sans
mécanique, `peupleDef` renvoie undefined, aucun crash. Les nouvelles
parties ne peuvent plus sélectionner ces peuples (setup et cités
libres tirent dans la liste restante).

**Verrous.** `state/config.test.ts` (+1 test : référentiel sans les
deux noms, `peuplesAutres == ['Khazhags Nains']`, purge d'une config
sauvegardée déjà convergée, idempotence, peuple personnalisé autre
conservé).


## 2026-12-02 (corrigé, 12h05) — Ne restent que PEAUX VERTES, Khazhags Nains et Légions d'Outre-Tombe

**Arbitrage.** « Tu as raison je me suis trompé : seuls les
PEAUX VERTES et les Khazhags Nains doivent exister. Les autres
doivent disparaître. De plus, voici un 3e peuple à ajouter et
coder : les Légions d'Outre-Tombe. » Compléments demandés à
l'arbitre et actés : « médecin » = métier **Guérisseur**,
« chercheur » = métier **Scientifique**, « Artiste » = le métier
existant (5 Tourisme) ; les Légions d'Outre-Tombe sont un peuple
**JOUABLE** (« il n'y a pas de peuple PNJ ») ; Militaire I : les
garnisons réduites de 20 sont celles des **habitations qui
abritent un Cimetière, par exemplaire**.

**Peuples.** `peuplesLibres` = PEAUX VERTES, Khazhags Nains,
Légions d'Outre-Tombe (les Khazhags, peuple « autre » depuis
l'origine, deviennent JOUABLES) ; `peuplesAutres` = **VIDE**.
Basiléens, ELFES D'OR et Sylvains disparaissent du référentiel.
La purge de `cfgOf` (matin) est étendue aux trois noms, PLUS un
DÉPLACEMENT Khazhags autres → libres et une COMPLÉTION : une
config déjà convergée (tampon à jour) ne passe pas par
`migrerFactions` ; le bloc lui ré-ajoute les peuples du
référentiel courant qui lui manquent (idempotent, règle (x)).
`BANQUE_PEUPLE` = { PEAUX VERTES : 1, Khazhags Nains : 2,
Légions d'Outre-Tombe : 2 } (les Légions réutilisent la banque 2,
arbitrable). Les identités des vieilles sauvegardes (Basiléens,
etc.) restent des étiquettes sans mécanique, aucun crash.

**Fiche Légions d'Outre-Tombe** (noms de talents inventés,
renommables par l'arbitre) :

- **Base** : *Résilience* (habitants) : −2 % de contraction des
  maladies — nouveau canal `maladieContractMod` d'`EffetPeupleDef`,
  lu par `maladieStep` via `modPeupleHabitant` (union étendue),
  additif aux lois/dogmes de la Santé. *Vénérer Yehudiah*
  (joueur) : +1 emplacement de Scientifique dans la CAPITALE —
  nouveau canal `emplacementsMetierCapitale`, lu par
  `emplacementsMetierVille` (test `capitaleDe(p)` de factions.ts).
- **Cimetière** (bâtiment de faction, Ville ET Château,
  8 Pierres + 12 Or) : 2 emplacements de Guérisseur (canal
  `emplacements` — le cap Guérisseur, non borné sans lui, devient
  2 par exemplaire), +5 Bonheur (`bonheurApporte`), +2 % de
  chances de conversion des habitants — nouveau canal
  `conversionPlus`, lu dans `applyCultureInfluence` PAR EXEMPLAIRE
  de la ville d'accueil. Distance « à 7 cases ou moins d'un autre
  Cimetière » : règle de PLATEAU (`effetPlateau`), le moteur
  n'a pas de grille de distance.
- **Flamboyant des Racines** (merveille de faction, unique au
  monde, 60 Or + 60 Pierres + 60 Bois) : tant qu'il tient, chaque
  Cimetière du PAYS prend +1 % de conversion — nouveau canal
  `buffBatimentConversionPlus`, même patron `buffBatiment*` que
  le Grand Autel Noirecendre, compté sur les exemplaires du
  bâtiment buffé CHEZ LE JOUEUR (toutes villes) ; à sa
  construction, +10 Science PAR Cimetière déjà bâti — canal
  `scienceParBatimentALaConstruction`, crédit ONE-TIME dans
  `faireConstruire` (mutateur UI, log Système).
- **Culturelle I « Liturgies des tombes »** : +2 emplacements
  d'Artiste par Cimetière (canal `emplacementsParBatiment`
  existant) ; **III « Culte des ancêtres »** : production de
  Tourisme totale ×1,10 — nouveau canal `multTourismeJoueur`,
  appliqué au canal Tourisme de `productionVille` (le total
  joueur = somme des villes suit mécaniquement).
- **Scientifique I « Sagesse des stèles »** : +1 emplacement de
  Scientifique dans la CAPITALE par Cimetière BÂTI (toutes
  villes) — nouveau canal `emplacementsParBatimentCapitale` ;
  **III « Sagesse interdite »** : Scientifiques +0,15 Science par
  tour (canal `fluxParMetier` existant).
- **Militaire I « Marches funèbres »** : rivières/marais à 1 PM
  (règle de PLATEAU, texte seul) + les Cimetières réduisent de 20
  la Garnison des habitations qui les abritent — nouveau canal
  `garnisonParBatiment` (valeur négative, PAR EXEMPLAIRE, lu par
  `garnisonHabitationVille`, plancher 0 existant) ; **III
  « Croisade des morts »** : 2 armées par saison + 1 armée
  supplémentaire — règle de PLATEAU, aucun canal moteur.

**Verrous.** `engine/legions.test.ts` (13 tests : référentiel
fiche/talents/constructions, Résilience, Vénérer Yehudiah
(capitale seule), Cimetière (caps Guérisseur, bonheur, conversion
mesurée par un Rng enregistreur, buff Flamboyant niveau pays),
Culturelle I/III, Scientifique I/III, Militaire I (garnison −20,
plancher) et III (plateau inerte). `state/config.test.ts` :
réécriture du test de purge (3 peuples libres dans l'ordre,
`peuplesAutres` vide, purge des 3 noms, déplacement Khazhags,
complétion Légions, idempotence, peuple perso conservé) ;
fiche « personnalisée » du test des fiches vidées basculée de
Basiléens (désormais purgé) à PEAUX VERTES. Compteurs merveilles
12 → 13 (référentiel, convergence, idempotence, config v5 :
94 bâtiments). `habitations.test.ts` : le test du coût `couts`
neutralise le peuple du joueur (le setup modulo lui donne
désormais PEAUX VERTES, peuple à réduction de fondation).


## JdR — retrait de la méta-monnaie Espoir/Désespoir (2026-12-06)

- **La méta-monnaie Espoir/Désespoir est supprimée du système JdR** (arbitrage
  Thibaut, session du 2026-12-06) : plus de dé de couleur distincte, plus de
  réserve d'Espoir côté joueurs ni de Désespoir côté MJ. La section
  « Espoir et Désespoir » a été retirée de content/JdR/Règles/Règles.md.
- **La règle Expériences et Valeurs est conservée** (+2d6 sur un test cohérent
  avec les expériences/valeurs du personnage), désormais sans coût en Espoir ;
  sa **recharge exacte reste à définir** (marqué dans le texte des règles).
- **Hors périmètre de cet arbitrage** : la peur et l'état Paniqué, les
  immunités « Peur » des créatures et les phobies des Traums restent inchangés ;
  l'« Aura de désespoir » du Chevalier noir (Revenant) est un simple nom de
  capacité, sans lien avec la méta-monnaie, et n'est pas modifiée.
