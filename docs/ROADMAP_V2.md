# Sable Brûlant 2.0 : audit et plan d'intégration (Phase 0)

Audit du 28/12/2026. Aucun fichier source n'a été modifié.

Chaque affirmation importante porte son origine :
**[mesuré]** exécuté pendant l'audit · **[lu]** constaté dans le code · **[supposé]** hypothèse à vérifier.

## 0. À retenir

1. La base est saine : logique de jeu pure, intentions, événements, configuration à part. Le Fitness Engine peut s'ajouter à côté sans réécriture. **[lu]**
2. **Le code actuel ne respecte pas la règle « ne pas bloquer le rendu pendant l'inférence »** : `detectForVideo` s'exécute sur le fil principal, dans la boucle de rendu. Webcam allumée, une image passe de 17 ms à 57–76 ms (p50) et le jeu tombe à 13–29 images/s. **[mesuré]**, Firefox sans écran, en calibration, personne dans l'image. C'est le premier chantier.
3. Deux des quatre exercices (coups de poing vers la caméra, rotations du torse) reposent surtout sur la **profondeur**, que la caméra unique estime mal. À valider sur de vrais enregistrements avant de construire la séance. **[supposé]**
4. Les gestes webcam n'ont **jamais été validés avec une vraie personne**. Tout le volet fitness dépend de cette validation.

## 1. État actuel

### Baseline

| Élément | Valeur |
| --- | --- |
| Commit de référence | `47fddeb` (branche `main`, poussée sur GitHub, dépôt public) |
| Environnement | Node 20.20.2, npm 10.8.2, Firefox 162.0.2 |
| Dépendances | `three` 0.170.0, `@mediapipe/tasks-vision` 0.10.21 (figée), `vite` 6.4.6 |
| Tests | **34 / 34 réussis** en 0,4 s **[mesuré]** |
| Build | réussi ; `dist/` 25 Mo dont 19 Mo de WebAssembly MediaPipe ; bundle principal 590 ko (avertissement Vite > 500 ko) **[mesuré]** |

### Fonctionnalités terminées (à ne pas réimplémenter)

- Basket 3D : déplacement, sprint, dribble, tir au timing, physique ballon / planche / arceau, 2 et 3 points.
- Modes : entraînement libre, défi 60 s, duel 1 contre 1, Carrière (8 défis, 1 à 3 étoiles).
- Gestes techniques, rebond disputé, jauge Flamme (points doublés), séries.
- Webcam : MediaPipe Pose local, calibration, lissage, confiance minimale, perte de suivi, anti-doublon (pause et réarmement), mode debug, clavier en secours.
- Records et progression en `localStorage`, sons synthétisés, décor et effets générés par le code, réduction automatique des effets.

### Limites connues

- Gestes à la webcam non validés par une personne réelle ; son jamais vérifié à l'oreille.
- Pas de **pause** : `Échap` quitte la partie. **[lu]**
- La calibration exige les hanches visibles ; assis ou trop près, elle échoue. **[lu]**
- Objectifs de Carrière réglés avec des joueurs automatiques.

## 2. Architecture existante

```
index.html ── main.js (orchestrateur : boucle, écrans, clavier global)
                ├─ input.js ─────────────┐
                ├─ webcam/control.js ────┤ mergeIntents() → intentions
                │    ├─ camera.js (getUserMedia + PoseLandmarker)
                │    ├─ calibration.js, gestures.js, pose.js, overlay.js
                ├─ game.js ◄─────────────┘ → events[]
                │    ├─ defender.js, physics.js, shot.js, career.js, config.js
                ├─ scene.js, player.js, scenery.js, effects.js   (Three.js)
                └─ hud.js, audio.js                              (consomment events[])
```

| Module | Lignes | Rôle | Testable sans navigateur |
| --- | --- | --- | --- |
| `game.js` | 537 | règles, modes, possession, gestes, rebond, Flamme | oui |
| `defender.js`, `physics.js`, `shot.js` | 300 | IA et physique | oui |
| `webcam/gestures.js`, `calibration.js`, `pose.js` | 261 | squelette → intentions | oui |
| `webcam/control.js` | 114 | cycle de vie, caméra injectable | oui, **mais aucun test** |
| `main.js` | 287 | colle tout | non |
| `hud.js`, `index.html`, `style.css` | 434 | interface | non |

Boucle : pas fixe de 1/120 s pour la simulation, rendu libre. La logique coûte environ 1,4 µs par pas **[mesuré]** : elle n'est pas un sujet de performance.

### Composants réutilisables

| Besoin 2.0 | Existant réutilisable | Adaptation |
| --- | --- | --- |
| Capture et modèle | `camera.js`, `WebcamControl` (caméra injectable) | analyseur interchangeable, sortie 3D, Web Worker |
| Calibration | `Calibrator` | variante fitness sans hanches obligatoires |
| Lissage, perte de suivi | logique de `GestureDetector` | extraire une version pour les nouveaux signaux, sans toucher à l'originale |
| Seuils centralisés | modèle de `gestures.config.js` | nouveau `fitness.config.js` |
| Événements | `events[]` consommés par `hud` et `audio` | même schéma pour la séance |
| Démonstration d'un exercice | `createPlayer().update(pose)` avec `pose.hands` | animer les bras du personnage ; rotation du seul torse à ajouter |
| Ambiance | `scenery.cheer`, `effects.confetti / flame / shake` | appeler depuis la séance |
| Sauvegarde protégée | `loadProgress` / `saveStars` (`career.js`) | dépôt versionné |
| Tests de gestes | squelettes synthétiques (`test/webcam.test.js`) | les étendre aux exercices |

## 3. Performance et mémoire

Mesures dans **Firefox sans écran**, 1280×800, rendu rapporté « Intel(R) HD Graphics, or similar » (libellé générique). Elles viennent de scripts temporaires, hors du dépôt : l'annexe B ne les reproduit pas.
 La machine a aussi une RTX 4050 : les chiffres ne valent pas pour ton Firefox habituel.

| Situation | Images/s | Image p50 / p95 |
| --- | --- | --- |
| Jeu, effets complets | 34–54 (variable d'une mesure à l'autre) | 18–29 / 36–49 ms |
| Jeu, effets réduits (`G`) | 57–60 | 17 / 20–27 ms |
| Webcam allumée | 13–29 (28–29 la veille) | 57–76 / 92–109 ms (mesures du jour) |

- **Inférence** : p50 60 ms, p95 80 ms, environ 11 analyses/s, **sans personne dans l'image** (une mesure antérieure donnait 33–37 ms et 21/s). MediaPipe a créé un contexte WebGL et n'a signalé aucun repli sur le processeur. Avec une personne : non mesuré.
- **Second passage plus lent** : dans la même page, le défi 60 s est passé de 54 à 37 images/s. Observé, cause inconnue.
- **Appels de dessin** : environ 330 par image (chrono), 380 (duel), moitié moins effets réduits. Les ampoules et troncs de palmiers sont des objets séparés, à regrouper.
- **Ressources 3D** : textures, tampons et programmes strictement stables après 11 cycles menu ↔ partie. Pas de fuite de ce côté.
- **Webcam** : les pistes sont bien arrêtées à chaque coupure. Mémoire des processus : 655 → 1089 Mo après 20 cycles, 889 Mo après 75 s de repos. **Croissance observée, cause non isolée.** Pistes : modèle relu et détecteur reconstruit à chaque activation, `video.srcObject` jamais remis à `null`. **[lu]**

### Couverture des tests

95,5 % des lignes **des seuls fichiers importés par les tests** **[mesuré]**. `main.js`, `hud.js`, `control.js`, `camera.js`, `overlay.js`, le rendu 3D n'en font pas partie ; `input.js` est à 38 %.

## 4. Architecture cible

Les fichiers existants **restent à leur place** (les tests les importent). On ajoute des dossiers. Convention gardée : noms en minuscules, comme le reste du projet (le cahier des charges propose du PascalCase : voir § 10).

```
src/
  app.js                  état de l'application : basket | burn | écrans
  fitness.config.js       tous les seuils et réglages fitness
  webcam/                 capture et pose (existant)
    pose.worker.js        inférence hors du fil principal (si le prototype réussit)
  fitness/                logique pure, sans DOM ni Three.js
    signals.js            points → signaux normalisés, lissés, avec confiance
    validator.js          machine à états d'une répétition + note de qualité
    exercises.js          critères des 4 exercices
    session.js            échauffement → exercices → récupération → retour au calme, pause
    energy.js             Flame Energy de séance et combos
    calories.js           estimation MET
    progress.js           XP, niveaux, objectifs hebdomadaires, succès
  data/
    exercise-definitions.js   textes, consignes, sécurité
    workouts.js               séances par niveau
    repository.js             sauvegarde locale versionnée
  ui/
    burn-screens.js, burn-hud.js, demo.js, fitness.css
```

### Dépendances (sens unique)

```
camera / worker → control → signals → validator ← exercises ← fitness.config
                                          │
                              session → energy, calories
                                 │ events[]
                  ui/burn-*, audio, scenery, effects
                  progress → repository
game.js  ── inchangé, ne connaît pas fitness/
fitness/ ── n'importe ni game.js, ni three, ni le DOM
```

### Fichiers à créer et à modifier

| Fichier | Nature du changement | Phase |
| --- | --- | --- |
| nouveaux fichiers ci-dessus | création | 1 à 3 |
| `webcam/camera.js` | renvoyer aussi les coordonnées 3D ; worker ; réutiliser le détecteur | 1 |
| `webcam/control.js` | accepter un analyseur (basket par défaut) | 1 |
| `main.js` | router l'état, neutraliser les raccourcis basket pendant une séance | 2 |
| `index.html` | entrée « Burn Session » et conteneurs | 2 |
| `audio.js` | sons de séance | 2, 5 |
| `player.js` | rotation du torse pour la démonstration | 2 |
| `game.js`, `career.js` | uniquement pour les défis hybrides | 4 |
| `gestures.config.js`, `webcam/gestures.js`, tests existants | **aucun changement** | toutes |

### Contrat de la détection

```js
// control → analyseur
{ time, aspect, landmarks, world }        // world : coordonnées 3D en mètres, aujourd'hui jetées
// validator → session
{ type: 'rep', exercise, side, quality }  // quality 0..1
{ type: 'phase', exercise, phase }        // repos | montée | sommet | retour
{ type: 'tracking', ok }
```

`readBody()` reste tel quel pour le basket. Il exige hanches et poignets et ignore les coudes **[lu]** ; `signals.js` aura sa propre lecture, avec une liste de points **par exercice** et la largeur d'épaules comme unité (le torse n'existe plus si les hanches sont hors champ).

## 5. Détectabilité des mouvements

| Mouvement | Signal proposé | Hanches | Difficulté | Échec probable |
| --- | --- | --- | --- | --- |
| Overhead Raises | hauteur des poignets par rapport aux épaules, coudes tendus au sommet | non | faible | mains hors image en haut |
| Arm Jacks | angle bras-torse et écartement des poignets | non | faible | mains hors image sur les côtés (format 4:3) |
| Inclinaison latérale | pente de la ligne des épaules | conseillées | faible | confondue avec un pas de côté |
| Alternating Punches | distance épaule-poignet en 3D, angle du coude, alternance | non | **élevée** | bras vers la caméra raccourci à l'image, profondeur bruitée, flou |
| Torso Twists | largeur d'épaules rapportée à celle des hanches + écart de profondeur des épaules | oui | **élevée** | sens de rotation ambigu, hanches cachées |

Replis si la profondeur ne tient pas : coups de poing en diagonale ou vers le haut ; inclinaisons latérales à la place des rotations. Décision après les enregistrements de la Phase 1.

Règles communes de validation : départ depuis la position de repos, amplitude minimale, retour exigé, durée minimale et maximale, repos entre deux répétitions, confiance minimale sur les points utiles, aucune répétition comptée pendant une perte de suivi.

**La note de qualité mesure l'amplitude, la régularité et l'alternance.** Elle ne juge pas la posture ni la biomécanique.

## 6. Données, calories, sécurité, vie privée

- **Sauvegarde** : nouvelle clé `sable-brulant.v2`, objet `{ version: 1, profile, sessions, progress }`, données corrompues ignorées, bouton de réinitialisation. Les trois clés actuelles (`record`, `record.duel`, `carriere`) ne sont ni modifiées ni supprimées. La sauvegarde dépend de l'adresse : garder le port 5183.
- **Calories** : `MET × 3,5 × poids (kg) / 200 × minutes`, sur la durée **active**. Sans poids renseigné : aucune valeur affichée, seulement l'invitation à le saisir. Toujours libellées « estimation ».
- **Valeurs MET** : réglables dans `fitness.config.js`. Point de départ **[supposé]**, à vérifier dans le *Compendium of Physical Activities* avant affichage : gymnastique modérée ≈ 3,8, soutenue ≈ 8. Pour les bras seuls, rester dans le bas de la fourchette.
- **Attente réaliste** : à 4 MET, 70 kg, 20 min ≈ 98 kcal. La séance aide à bouger ; elle ne suffit pas à elle seule pour perdre du poids. Le jeu ne le promettra pas.
- **Sécurité** : consignes avant la première séance, échauffement et retour au calme obligatoires, arrêt immédiat toujours visible, rythme plafonné, aucun bonus pour la vitesse seule, jours de récupération comptés dans les objectifs (pas de série quotidienne).
- **Vie privée** : tout reste local, la CSP actuelle est conservée. Des points du corps enregistrés sont des données personnelles : le dépôt étant **public**, les enregistrements vont dans un dossier ignoré par Git.

## 7. Risques techniques

| # | Risque | Impact | Réponse |
| --- | --- | --- | --- |
| R1 | Inférence sur le fil principal | jeu et comptage saccadés | prototype worker en tête de Phase 1 |
| R2 | MediaPipe dans un worker sous Firefox (chargement du WASM, transfert d'image, délégué graphique) non éprouvé | R1 sans solution simple | prototype à durée limitée ; repli : cadence adaptative, effets réduits d'office pendant la séance, dessin de l'aperçu allégé |
| R3 | Profondeur insuffisante (coups, rotations) | 2 exercices peu fiables | enregistrements réels, replis du § 5 |
| R4 | Cadence d'analyse basse (11–21/s) | répétitions rapides manquées | objectif ≥ 15/s, durée minimale de répétition |
| R5 | Lever les bras déclenche le tir ou le saut du basket | actions parasites | un seul analyseur actif à la fois |
| R6 | `main.js` : les raccourcis regardent `game.mode`, qui reste `menu` pendant une séance | voir ci-dessous | `app.js` + tests avant modification |
| R7 | `requestAnimationFrame` s'arrête onglet caché, `dt` plafonné | chronomètre de séance faux | pause automatique à la perte de visibilité |
| R8 | Croissance mémoire au cycle webcam | séances répétées alourdies | réutiliser le détecteur, test de plateau |
| R9 | Deux jauges « Flamme » confondues | tests et équilibrage cassés | énergie de séance séparée de `game.flame` |
| R10 | Interface illisible à 2–3 m | séance inutilisable | gros caractères, consignes sonores, aperçu en coin |
| R11 | Perte de la caméra en cours de séance | données perdues ou fausses | pause, message, reprise ou fin propre |
| R12 | Licence / poids du modèle plus précis si « lite » ne suffit pas | chargement plus long | décision séparée, seulement si mesuré nécessaire |

Détail de R6, à couvrir par des tests : `Entrée` lancerait le défi 60 s ; `Échap` irait au menu basket au lieu de mettre en pause. Le saut ne relance une partie que si `game.mode` vaut `fini` : une séance ouverte depuis un écran de fin doit d'abord repasser par `toMenu`. La souris est sans effet au menu. `C`, `V`, `M`, `G` restent utiles.

## 8. Stratégie de tests

| Niveau | Contenu | Commande |
| --- | --- | --- |
| Non-régression | les 34 tests, inchangés | `npm test` |
| Caractérisation (avant toute modification) | `WebcamControl` avec fausse caméra, raccourcis clavier, `mergeIntents` | `npm test` |
| Unitaires fitness | signaux, seuils, lissage, perte de suivi, répétitions, doublons, pause, chrono, transitions, calories, XP, sauvegarde | `npm test` |
| Relecture | séquences de points **réels** enregistrés ; ignorée proprement si le dossier est absent | `npm test` |
| Intégration | séance complète, arrêt, perte de webcam, retour au menu, basket après séance | `npm test` |
| Navigateur | scénario Firefox sans écran avec caméra factice | `npm run test:e2e` (à décider, § 10) |
| Manuel | liste de contrôle avec une vraie personne | document par phase |

Pour compter les répétitions fantômes : des enregistrements « sans exercice » (marcher, boire, se recoiffer) doivent donner **zéro** répétition.

## 9. Phases et critères d'acceptation

Pour **toutes** les phases : `npm test` réussit avec les 34 tests d'origine non modifiés ; `npm run build` réussit ; clavier, souris et modes actuels fonctionnent ; travail sur une branche `v2/phase-N-…` ; rapport final (fichiers, tests, résultats, limites, commandes) ; rien n'est poussé ni fusionné sans ton accord.

### Phase 1 — Fondations fitness

- **1a. Prototype d'inférence en worker** (à durée limitée). Accepté si, webcam allumée : image p95 ≤ 33 ms effets réduits et ≥ 15 analyses/s, sur ton Firefox. Sinon : repli R2, décision ensemble.
- **1b. Enregistreur de points** (outil de développement, sans vidéo) et une séance d'enregistrement avec toi.
- **1c. `signals`, `validator`, `exercises`, `fitness.config.js`**, tests.

Acceptation : pour chaque exercice retenu, sur des enregistrements qui n'ont pas servi au réglage, au moins 9 répétitions sur 10 comptées, aucun double comptage, zéro répétition sur les enregistrements « sans exercice ». Un exercice qui échoue est remplacé ou reporté, pas livré.

#### État au 28/12/2026 : en attente d'essais réels (non acceptée)

| Étape | État |
| --- | --- |
| 1a worker | **non concluant** : critère non vérifié sur un Firefox normal |
| 1b enregistreur | prêt (`/record.html`) ; aucune prise réelle |
| 1c validation | 4 exercices et leurs fiches, testés sur squelettes synthétiques seulement ; coups et rotations provisoires |

Restent à coder dans la Phase 1 : inclinaison latérale et maintien d'une position
(liste des mouvements du cahier des charges).

Mesures sans écran, sur une machine chargée de façon variable (image p95 /
analyses par seconde, effets complets ou réduits) :

| Chemin | image p95 | analyses/s |
| --- | --- | --- |
| Fil principal | 50–100 ms | 6–18 |
| Worker GPU | 83–84 ms | 4–7 |
| Worker CPU | 33–84 ms | 5–11 |

Le worker CPU n'atteint pas 15 analyses/s et, dans un passage à faible charge, le
fil principal en faisait 15–18. **Le choix du worker CPU par défaut est
provisoire** : une cadence basse dégrade aussi les gestes du basket, dont les
seuils sont des vitesses. Décision après relevé sur le Firefox habituel.
Version construite (`vite preview`) essayée : le worker démarre.
Connexions externes bloquées aussi dans le worker (vérifié).
Mémoire sur 20 activations puis repos : +110 Mo avec le worker CPU, +234 Mo
avant ; pas encore plate.

### Phase 2 — Burn Session

Choix du niveau, présentation, consignes de sécurité, calibration, échauffement, exercices, récupération, retour au calme, résumé ; HUD ; démonstration ; pause et arrêt.
Acceptation : séance complète rejouée automatiquement avec une caméra simulée ; pause et arrêt à tout moment ; perte de suivi → pause ; les raccourcis de R6 couverts ; 10 cycles de séance sans croissance mémoire continue (plateau après repos).

### Phase 3 — Progression

Profil, historique, calories estimées, XP, objectifs, succès, réinitialisation.
Acceptation : sauvegarde relue après rechargement ; données corrompues sans plantage ; anciens records et Carrière intacts ; aucune calorie sans poids ; XP sportifs séparés du basket.

### Phase 4 — Intégration au jeu

Flame Energy, combos physiques, défis chronométrés, séquences, adversaires à défis.
Acceptation : récompenses fondées sur la qualité et la régularité (testé : aller plus vite ne rapporte pas plus) ; `flame.test.js` et objectifs de Carrière inchangés.

### Phase 5 — Immersion

Animations, transitions, sons, réglages, responsive.
Acceptation : lisible à 2,5 m (essai réel) ; effets réduits disponibles ; pas de perte de cadence mesurable par rapport à la Phase 4.

### Phase 6 — Validation

Non-régression complète, essais réels (lumière, distance, vêtements), réglage des seuils, performance.
Acceptation : liste de contrôle manuelle remplie ; limites restantes écrites.

### Correspondance avec le cahier des charges

§ 4 détection → Phase 1 · § 5 moteur → 1 · § 6 Burn Session → 2 · § 8 calories et profil, § 9 progression → 3 · § 7 gameplay → 4 · § 10 écrans → 2, 3, 5 · § 11 confidentialité → toutes · § 12 tests → toutes · § 13 performance → 1, 6.

## 10. Décisions à prendre

1. **Noms de fichiers** : minuscules comme l'existant (proposé) ou PascalCase du cahier des charges ?
2. **Dossiers** : garder le basket où il est (proposé) au lieu de le déplacer dans `game/` ?
3. **Tests navigateur** : ajouter `puppeteer-core` en dépendance de développement pour `npm run test:e2e` ? Sinon les scénarios restent hors du dépôt et ne sont pas reproductibles.
4. **Pont entre Flame Energy et la jauge du basket** : aucun (proposé jusqu'à la Phase 4), ou un bonus de départ après une séance ?
5. **Enregistrements** : acceptes-tu que la Phase 1 enregistre tes points du corps, en local et hors Git ?

## Annexe A — Les 34 tests de référence

```
1. chaque niveau : un bon joueur gagne au moins une étoile, un joueur immobile aucune
2. le tour de plage te place à la position suivante
3. la marée montante ajoute du temps et le mode libre reste à 60 s
4. étoiles, déblocage et progression corrompue
5. un tir ouvert au bon timing marque
6. un tir face au défenseur collé est contré et ne marque jamais
7. rester planté finit en interception, puis la possession repart
8. le défenseur reste dans le terrain et hors du poteau
9. le duel se termine et repart de zéro ; les autres modes ignorent le défenseur
10. deux swishes remplissent la jauge, le tir suivant compte double puis la vide
11. un timing parfait marque depuis tout le terrain
12. un timing très en avance ou en retard rate
13. 2 points à l'intérieur de l'arc, 3 au-delà
14. la planche renvoie un ballon rapide sans le laisser passer
15. l'arceau fait rebondir et un ballon venant d'en bas ne compte pas
16. le mode 60 s se termine, et un tir lâché avant la sirène compte
17. dribble en mouvement et à la demande, puis ballon rendu après un tir
18. changement de main et entre les jambes passent le ballon de l'autre côté
19. dribbler de l'autre main à la webcam change de main
20. un geste près du défenseur le trompe, pas deux fois de suite
21. les gestes clavier passent même avec la webcam active
22. un tir raté donne un ballon à prendre, que le tireur peut récupérer
23. si on reste planté, le défenseur prend le rebond et la possession repart
24. au repos, aucune intention
25. un pas à droite donne moveX positif, à gauche négatif, avec hystérésis
26. chaque coup de main vers le bas donne un dribble
27. mains levées puis poussée : départ puis tir, une seule fois
28. lever les bras d'un seul geste ne tire pas ; les baisser annule
29. un lever de bras lent et complet ne tire pas non plus
30. corps perdu : plus de mouvement et tir annulé
31. la calibration refuse les mauvaises poses puis mesure la position neutre
32. le geste de tir marque un panier dans le jeu
33. un saut est détecté une seule fois ; marcher ou lever les bras ne saute pas
34. au saut, le joueur quitte le sol et lâche le ballon
```

## Annexe B — Vérifier cet audit

Depuis la racine du projet :

```bash
git status --short
```

```bash
git diff --stat 47fddeb -- src test index.html package.json
```

```bash
npm test
```

```bash
npm run build
```

```bash
node --test --experimental-test-coverage
```

```bash
npm run dev
```

Ces commandes ne rejouent pas les mesures de performance et de mémoire du § 3.

Attendu : seul `docs/` diffère de `47fddeb` (la deuxième commande n'affiche rien) ; 34 tests réussis ; build réussi.
