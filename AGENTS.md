# AGENTS.md — Contexte du dépôt pour moteurs IA

Ce fichier est le point d'entrée pour tout agent IA (ou humain) qui veut comprendre,
modifier ou étendre ce projet sans devoir dérouler tout l'historique.

## Le projet en 30 secondes

**« Chasse & Pêche »** est un jeu de campagne de table pour 6 à 8 joueurs, conçu et
arbitré par **Thibaut Lafue** (game designer — ses décisions font foi). Deux livrables :

1. **Un classeur Excel source** (règles du jeu, non versionné ici) — la référence de fond.
2. **Cette application web de suivi de partie** (React 18 + TypeScript strict), qui
   automatise le « moteur » du jeu (impôts, production, démographie, fin de tour) et
   sert d'aide de jeu pour ce qui se joue au plateau. Déployée sur GitHub Pages :
   https://losth230.github.io/quartz/jeu/

Le dépôt `losth230/quartz` contient aussi le site vitrine « Quartz » ; le jeu vit sous
`src/` sur la branche **`chasse-et-peche-web`** (c'est LA branche fonctionnelle du jeu).

## Philosophie de conception (source de vérité)

- **Thibaut propose/valide, l'IA implémente.** Chaque décision de design actée est
  enregistrée dans [docs/ia/regles-et-arbitrages.md](docs/ia/regles-et-arbitrages.md).
  Avant de coder une mécanique, vérifier ce fichier : l'arbitrage existe peut-être déjà.
- **Automatique vs plateau** : l'application crédite automatiquement tout ce qui est
  calculable (impôts, production, consommation, démographie, ministres « Auto »…) ;
  tout le reste (émissaires, effets de technologies, ministres « Plateau », voies de
  victoire à cocher, armées, dogmes) est suivi à la main. L'aide « 🧮 Qu'est-ce que
  l'application compte automatiquement ? » (page Pays) fait foi.
- **Ce qui n'est pas compté par le moteur s'affiche en ITALIQUE** (convention
  2026-11-04, retour Thibaut) : dans le picker « + Construire » et le wiki
  Référentiels, les effets de plateau (arbitrés à la main au plateau) partent du
  moteur enveloppés du marqueur `*…*` (`resumeConstruction`) et sont rendus en
  `<i>` par `TexteAvecItalique` (components/ui.tsx).
- **L'Influence n'existe plus** : remplacée par les **émissaires**. Toute référence
  restante à l'Influence dans les textes est une dette à convertir.
- **La Garnison est une valeur d'état instantanée** (`RESSOURCES_INSTANTANEES`,
  engine/constructions.ts) : jamais un flux par tour. **Le Tourisme est un FLUX
  normal** (retour arbitre 2026-10-16) : affiché dans les récaps comme les autres
  ressources ; seule différence, le moteur recalcule le stock (= production) au
  lieu de le cumuler. (Historique : le Tourisme a été « crédité UNE fois » jusqu'au
  retour du 2026-10-16 — d'où des commentaires internes encore contradictoires,
  dette documentée dans docs/ia/audit-code-2026-10-19.md.)
- **Ni bonus de faction, ni attrait migratoire** (retrait 2026-10-19, retour arbitre —
  systèmes à refaire) : le champ « Peuple » du setup est une identité SANS effets ; les
  migrations spontanées n'existent plus (seules restent les migrations scolarté) ; les
  docblocks d'arbitrage concernés ne sont pas supprimés mais remplacés par un
  commentaire « RETRAIT 2026-10-19 (retour arbitre — à refaire) » ; les fiches
  peuplesLibres/peuplesAutres restent dans le référentiel comme source pour la refonte.
  (Mise à jour 2026-11-16 : le « Peuple » du setup PORTE DÉSORMAIS DES EFFETS par
  habitant — champ `peuple` hérité de la mère, immuable, table `effetsPeuple` du
  référentiel ; voir docs/ia/regles-et-arbitrages.md, section « Peuple des habitants ».
  L'attrait migratoire, lui, reste retiré.)
- **Toute évolution du référentiel devant atteindre des configs existantes** →
  incrémenter `SCHEMA_VERSION_CONFIG` (config/defaultConfig.ts). Les configs sont
  « convergées » une fois puis tamponnées : supprimer/renommer une ligne dans les
  Paramètres est DÉFINITIF (seule une table vidée entièrement retrouve les défauts).
- **Le TEXTE d'affichage des tables de référentiel fait foi au DÉPÔT** (convention
  2026-11-12, retour Thibaut « je vois de vieux textes ») : les textes `loi` des
  régimes et `bonus` des rangs de pays sont RÉALIGNÉS sur le référentiel à chaque
  chargement (cfgOf → migrerRegimes / migrerPaysRangs, patron garde-fou victoires) —
  les configs locales antérieures aux refontes ne portent plus d'anciens textes
  (garnisons, rizières, bonus saisonniers) à côté des montants MIGRÉS. Les montants
  chiffrés réglés restent conservés ; les colonnes texte des Paramètres sont en
  lecture seule.

## Structure du code

```
src/
├── main.tsx, App.tsx        — point d'entrée, navigation 7 sections, ErrorBoundary global + par onglet
├── config/                  — defaultConfig.ts (référentiel par défaut + migrations cfgOf/convergerConfig),
│                              referentiels.json (données du classeur), params.ts (formules paramétrables)
├── engine/                  — LE MOTEUR PUR (aucun React) :
│                              engine.ts (runTurn = fin de tour en ~20 étapes numérotées 1bis, 1ter, 2bis…),
│                              setup.ts (createGame), production.ts (production détaillée par canal),
│                              economie.ts (impôts), villes.ts (supprimer/transférer une ville),
│                              cour.ts (dons/mariages), commerce.ts (routes de marchands),
│                              titres.ts, naissances.ts, sante.ts (démographie), ministeres.ts,
│                              factions.ts (utilitaires peuples : nbAmenagements, nbVassaux,
│                              rangPaysNiveau, capitaleDe — bonus RETIRÉS), regimes.ts,
│                              (progresAuto.ts RETIRÉ le 2026-10-24 — système de progrès supprimé),
│                              constructions.ts/batiments.ts/amenagements.ts (effets du référentiel),
│                              fusion.ts (multijoueur par sections), compact.ts (format compact partagé),
│                              migrations.ts (registre versionné), victory.ts (Lauriers I à IV),
│                              validation.ts, types.ts
├── rules/                   — couche lecture-seule « banque d'effets » au-dessus du moteur (refact en préparation)
├── state/                   — store.tsx (useGame, le SEUL état partagé), storage.ts (localStorage compacté),
│                              fileEvenements.ts (outbox idempotente), resolutionLocale.ts (repli strict),
│                              configPriorite.ts (config mondiale > embarquée > locale)
├── supabase/client.ts        — multijoueur : salon, sections par joueur, barrière de fin de tour,
│                              operations.ts (lectures/CAS stricts), jsonStrict.ts, resolutionServeur.ts,
│                              résolution serveur (Edge Function Deno `supabase/functions/resoudre-tour`)
├── components/              — une vue par onglet (Dashboard, PlayerView ~150 lignes = assemblage,
│                              PopulationTable, RoyaumeView, CitesLibresView, ArmiesPanel,
│                              (ProgresView RETIRÉ le 2026-10-24),
│                              EventLogPanel, HistoryPanel, ParamsPanel, SetupPanel, ReferenceDataPanel…)
│   └── pays/                 — cartes de la page « Pays », un fichier par carte
├── styles.css               — styles globaux (design sombre, cartes)
└── engine/*.test.ts, rules/*.test.ts, state/*.test.ts, components/*.test.ts
                             — 516 tests natifs node:test verts dans la revue locale du 2026-12-27,
                             hors components et stub local @supabase/supabase-js ; 13 fichiers React / 23 tests de rendu non exécutés
                             localement (React absent). Les anciens compteurs historiques sont conservés
                             dans docs/ia/journal-technique.md ; la CI reste la référence après push.
```

## Multijoueur (protocole v2 durci — à ne pas casser)

Les mutations ordinaires restent locales. Les actions INTER-JOUEURS (dons et
transferts de ville) passent par `state/fileEvenements.ts` : outbox persistée
AVANT le commit local, `cle_client` idempotente, payload capturé, confirmation
puis relecture anti-course avant retrait. Un échec reste visible et bloque les
mutations/résolutions concernés ; il ne devient jamais un succès best-effort.
Le reset explicite, après confirmation mentionnant TOUTES les files locales,
purge aussi les outboxes des salons orphelins, sans toucher aux clés sans
rapport ni aux salons distants ; une purge impossible affiche une erreur et
empêche la poursuite du reset.

Au « Fin de tour », toute l'outbox doit être confirmée AVANT la section. Les
sièges attendus sont déduits de la référence, jamais du client. « Forcer »
relance le même protocole strict : sections étrangères, dupliquées, malformées
ou d'un autre tour et sièges manquants sont refusés. La résolution serveur puis
le repli local exigent configuration, référence et événements valides. Seules
les erreurs réseau/404/5xx après retry autorisent le repli ; les 400/401/403/409
et les autres 4xx hors 404 sont définitifs, sans retry ni contournement local.

Toute publication de référence est un CAS sur `tour_publie`, avec
`draft.turn === tour + 1` et relecture exacte, côté client comme Edge Function.
La file est relue après `runTurn` pour refuser un brouillon qui ignorerait une
action arrivée pendant le calcul. Ne jamais réintroduire de sauvegarde automatique
de l'état global ni de purge automatique de `cp_events`.

Avant `runTurn`, la résolution distante re-vérifie la continuité de la référence
relue : salon, tour, `tour_publie`, empreinte de l'état et métadonnées. Un tour
plus récent retourne au store pour adoption ; une réécriture du même tour ou un
retour en arrière bloque. Comparer `updated_at`/`updated_by` est volontairement
conservateur : même une écriture metadata-only impose une nouvelle tentative.

Lectures fail-closed : `null`, erreur HTTP, JSON ou forme malformée produit une
erreur visible, jamais une liste vide ou une absence silencieuse. Le realtime
est un signal suivi d'une lecture stricte. Pour préserver l'egress Supabase,
le polling de secours lit uniquement `id,tour_publie,updated_at,updated_by` ;
celui de barrière lit les en-têtes sans `payload` et ne relit le complet que
sur changement. Ne jamais rétablir un polling de l'état ou des sections complètes.

Création par INSERT strict : un code existant est signalé. Si la réponse est
perdue, seul un existant strictement identique peut être rejoint. À la
réintégration, le même tour conserve le local ; un local plus récent bloque ;
un distant plus récent prime avec avertissement pour les actions non poussées.
Une outbox orpheline ou non confirmée bloque toute adoption silencieuse.

Le protocole v1 (colonne `sections`, feature flag `cpe.proto2`) est BRÛLÉ
depuis le 2026-10-19 (audit R5). Déploiement obligatoire dans cet ordre :
SQL manuel et sauvegarde → `node scripts/build-function.mjs` + tests du bundle,
puis Edge Function avec `validation.ts` → client web. Ne pas inverser.

## Validation avant tout push

1. `npx tsc --noEmit` — **strict** : `noUnusedLocals` et `noUnusedParameters` sont
   ACTIVÉS (depuis le 2026-10-19) ; toute déclaration non lue casse la CI.
2. `npx tsc -p supabase/functions/resoudre-tour/tsconfig.check.json` — check strict
   DÉDIÉ au handler de l'Edge Function (stubs jsr:/`_engine.mjs` dans
   `supabase/functions/resoudre-tour/types/stubs.d.ts`). Le tsconfig du jeu
   n'inclut PAS `supabase/functions/` et les tests ne couvrent que le bundle
   moteur : sans ce check, un identifiant non défini dans le handler part en
   production (incident 2026-10-19 : `cfgMondiale`, ReferenceError à chaque
   résolution serveur, déployé vert par tous les contrôles).
3. `npm test` — suite CI complète. Revue locale du 2026-12-27 : commande Node
   avec `scripts/diag-loader.mjs` sur `src/engine`, `src/rules`, `src/config`,
   `src/supabase` et `src/state` = **516/516 verts**, hors `components` et stub
   `@supabase/supabase-js`. Les 13 fichiers React / 23 tests de rendu n'ont pas
   été exécutés localement (dépendances absentes). Contrôles locaux : 24 fichiers
   TS/MJS modifiés passent `node --check` et 5 extraits de logique TSX hors JSX
   passent ; cela ne remplace NI tsc NI le build JSX.
   R3 (2026-10-24) : chaque vue
   vérifie des DONNÉES dérivées de l'état, pas seulement des titres. R4 : la
   banque `rules/` ne garde que les effets produits par le référentiel.
4. `npm run build` (vite) — le job CI « Build jeu » bundle le tout.
5. `npm run build:function && npm run test:function` — obligatoire après toute
   évolution des imports du handler. Le test refuse explicitement un
   `_engine.mjs` obsolète ; ne jamais le patcher manuellement.

La CI (« CI jeu ») tourne sur la branche du jeu : type-check strict + tests + build +
déploiement GitHub Pages + Edge Function. Un push qui casse un test NE DOIT PAS être
déployé : la partie en ligne de l'arbitre tourne en continu.

## Pièges documentés (incidents réels)

- **Ordre des hooks React** : jamais de `useState` après un retour anticipé dans un
  composant → « Rendered more hooks than during the previous render » = page blanche.
- **JSX non parsé par les tests natifs** : vérifier l'équilibre des balises
  (un `<ErrorBoundary>` jamais refermé a fait échouer un build CI).
- **Jamais `a || b ?? c` sans parenthèses** : erreur de syntaxe esbuild/JS.
- **Formulaire en cascade** : les `<Select>` contrôlés restent à `''` tant qu'on ne les
  touche pas → toujours soumettre la valeur EFFECTIVE (état || première option).
- **Vieilles sauvegardes** : tout état ingéré passe par `normaliserEtat()` (tableaux
  manquants = crash moteur ET rendu).
- **Edits automatisés** : re-diffuser TOUJOURS le fichier complet contre la base après
  une série d'éditions scriptées (sed ou équivalent) avant de pousser.

## Où trouver le détail

- **[docs/ia/regles-et-arbitrages.md](docs/ia/regles-et-arbitrages.md)** — toutes les
  décisions de design actées, mécaniques moteur vérifiées, propositions en attente.
- **[docs/ia/journal-technique.md](docs/ia/journal-technique.md)** — historique des
  évolutions (marqueurs (g)→(z), (a), refontes, purge qualité), conventions de
  déploiement et incidents.
- **[docs/ia/audit-code-2026-10-19.md](docs/ia/audit-code-2026-10-19.md)** —
  rapport d'audit complet du 19/10/2026 : bugs corrigés (B1/B2), risques et dettes
  priorisés (R2-R5, M1-M7), plan d'action.
- **`Règles.md`** (racine) — règles du jeu rédigées pour les joueurs.
- **`README.md`** (section jeu) — manuel utilisateur de l'application.

## Conventions de contribution

- Messages de commit en français, style `feat(jeu): …` / `fix(jeu): …` /
  `chore(qualité): …` / `test(moteur): …` / `docs(ia): …`.
- Le code et les commentaires de code sont en français (y compris les docblocks qui
  documentent les arbitrages et les retours de l'arbitre avec leur date).
- Ne jamais supprimer ou « simplifier » un docblock qui archive un arbitrage de design :
  c'est la mémoire des règles.
- Toute documentation produite sur le projet (audit, rapport, synthèse technique) est
  VERSÉE dans `docs/ia/` — et le **SUIVI DE SESSION lui-même vit dans
  docs/ia/journal-technique.md** (historique, incidents, shas, tête de branche), mis à
  jour à CHAQUE session : le dépôt est LA référence unique de l'état du projet, aucune
  base locale de session n'est maintenue en parallèle.
