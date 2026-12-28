# Sable Brûlant : ce qui a été réalisé

Jeu de basket 3D dans le navigateur, sur un terrain de plage au coucher du soleil.
Fait avec Three.js et Vite ; la détection des gestes utilise MediaPipe Pose, en local.

## Les étapes demandées

1. **Clavier et souris** : déplacement, dribble, tir avec jauge de timing, physique
   du ballon, de la planche et de l'arceau, score, mode 60 secondes.
2. **1 contre 1** : un défenseur qui suit, contre les tirs et intercepte le ballon.
3. **Webcam** : main vers le bas pour dribbler, pas de côté pour se déplacer, bras
   levés puis poussée pour tirer, saut pour sauter. Calibration, mode debug
   (squelette et seuils), clavier en secours. Tous les seuils sont dans
   `src/gestures.config.js`.

## Les ajouts

- **Gestes techniques** : changement de main, passement entre les jambes, pivot.
  Ils peuvent tromper le défenseur.
- **Rebond disputé** en duel après un tir raté.
- **Jauge Flamme** : pleine, le tir suivant compte double.
- **Mode Carrière** : 8 défis à débloquer, de 1 à 3 étoiles, dont 3 duels.
- **Graphismes** : halo lumineux, public, guirlandes, oiseaux, voilier, phare,
  niveau de nuit, confettis, flammes, poussière de sable.

## Lancer le jeu

```bash
npm --prefix /home/oussema/Bureau/Claude/sable-brulant run dev
```

Puis ouvrir http://localhost:5183 dans Firefox.

## Commandes

| Action | Touche |
|---|---|
| Bouger / sprinter | ZQSD ou flèches / Maj |
| Dribbler | F ou clic droit |
| Tirer | maintenir Espace ou clic gauche, puis relâcher |
| Changer de main / entre les jambes / pivot | E / A / X |
| Reprendre le ballon / menu | R / Échap |
| Son / effets graphiques | M / G |

## Vérifications

- 34 tests automatiques passent (`npm test`).
- Parties jouées automatiquement dans Firefox, avec une webcam simulée.

## Pas encore vérifié

- Les gestes à la webcam avec une vraie personne.
- Le son.
- La difficulté de la Carrière, réglée avec des joueurs automatiques.

## GitHub

https://github.com/Oussemamsehli/sable-brulant (dépôt public, branche `main`).

Le modèle de pose n'est pas inclus : la commande pour le télécharger est dans le
`README.md`.
