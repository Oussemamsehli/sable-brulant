# Sable Brûlant

Basket de plage au coucher du soleil, dans le navigateur (Three.js + Vite).

```bash
npm install
npm run dev     # http://localhost:5183
npm test        # physique et règles
```

## Étapes

1. Clavier/souris, dribble, tir au timing, physique, score, mode 60 s — **fait**
2. 1 contre 1 avec un défenseur — **fait**
3. Contrôle webcam (MediaPipe Pose, en local), calibration, mode debug — **codé, à essayer avec une vraie webcam**

## Organisation

| Fichier | Rôle |
| --- | --- |
| `src/config.js` | réglages de jeu |
| `src/input.js` | clavier/souris vers intentions de jeu |
| `src/game.js` | règles et état |
| `src/defender.js` | IA du défenseur (réglages : `DEFENDER` dans `config.js`) |
| `src/physics.js`, `src/shot.js` | ballon, arceau, planche, calcul du tir |
| `src/scene.js`, `src/player.js` | rendu 3D |
| `src/hud.js`, `src/audio.js` | interface et sons |

## Duel

60 secondes. Tu attaques, le défenseur défend : tes paniers (2 ou 3 points) contre
ses arrêts (2 points par contre ou interception). Un tir raté se dispute au rebond : si tu
l'attrapes, tu gardes la possession ; si c'est lui, elle repart, sans points. À la
webcam, sauter te projette vers le ballon.

## Webcam

Modèle à placer une fois dans `public/models/pose_landmarker_lite.task` (5,8 Mo) :

```bash
curl -fL --create-dirs -o public/models/pose_landmarker_lite.task https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
```

Gestes : main vers le bas = dribble, pas de côté = déplacement, mains au visage,
courte pause, puis poussée vers le haut = tir ; un saut lâche aussi le ballon
(timing de la jauge si les mains étaient levées, sinon tiré au sort) (baisser les bras annule). Avancer et reculer : clavier.
`C` recalibre, `V` affiche le squelette et les seuils. Tous les seuils sont dans
`src/gestures.config.js`.

Vie privée : les images restent sur la machine. `@mediapipe/tasks-vision` est figé
en 0.10.21 (des versions plus récentes envoient des statistiques d'usage à Google),
et la politique de sécurité de la page interdit les connexions externes.

## Gestes techniques

`E` changement de main, `A` entre les jambes, `X` pivot (touches d'un clavier AZERTY).
À la webcam, dribbler de l'autre main change de main. Un geste fait près du
défenseur peut l'emporter du mauvais côté, sauf s'il vient de voir le même.

## Jauge Flamme

Paniers (bonus sans toucher), défenseur trompé et rebonds la remplissent ; un tir
raté la fait baisser, un contre ou une interception la vide. Pleine, le tir
suivant compte double. Réglages : `FLAME` dans `config.js`.

## Carrière

Huit défis à débloquer, notés de une à trois étoiles (`src/career.js`). La
progression est gardée dans le navigateur. À la webcam, un saut sur l'écran de
fin lance la suite.

## Graphismes

Halo lumineux, public, guirlandes, oiseaux, voilier, phare, confettis, flammes et
poussière de sable, tout généré par le code. `G` coupe les effets coûteux ; le
jeu le fait seul si l'affichage reste lent.

## Fitness (en construction, voir docs/ROADMAP_V2.md)

La détection de pose tourne dans un Web Worker (`?pose=main` revient à l'ancien
chemin, `?delegate=gpu` essaie la puce graphique). En mode debug (`V`), le
panneau affiche la cadence d'analyse et la fluidité. L'enregistreur accepte les
mêmes options d'adresse.

- `src/fitness/` : signaux, exercices, comptage des répétitions (seuils dans
  `src/fitness.config.js`). Pas encore branché au jeu.
- `http://localhost:5183/record.html` : enregistre les points du corps (aucune
  image) dans `recordings/`, ignoré par Git.
- `npm run replay` : compare le comptage aux répétitions réellement faites.
- `npm run test:e2e` : vérifications dans Firefox sans écran (serveur lancé).

## Personnages

Joueur et adversaire : modèles « Universal Base Characters » de
[Quaternius](https://quaternius.com) (CC0, voir `public/characters/LICENSE.txt`),
allégés par `scripts/prepare-characters.py`. `?perso=capsules` revient aux
anciens personnages.

## Concours à 3 points

75 secondes (130 avec la webcam), 5 positions autour de l'arc, 5 ballons par position : 1 point par
panier, le dernier ballon (doré) en vaut 2, soit 30 au maximum. Le jeu te place,
il ne reste qu'à tirer (clavier, souris ou saut devant la webcam).
