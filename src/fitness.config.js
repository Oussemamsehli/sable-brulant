// TOUS les seuils du Fitness Engine sont ici (ceux du basket restent dans
// gestures.config.js). Unité « épaules » : largeur d'épaules à l'image.
// Valeurs de départ, à régler sur des enregistrements réels.

export const FITNESS = {
  minVisibility: 0.5,
  smoothing: 0.08, // lissage de la progression (constante de temps, s)
  lostGrace: 0.3, // au-delà, la répétition en cours est abandonnée (s)
  rest: 0.2, // progression en deçà : position de repos
  refractory: 0.25, // pause minimale entre deux répétitions d'un même côté (s)
  minDuration: 0.25, // plus bref : parasite (s)
  maxDuration: 6, // plus long : la répétition ne compte pas (s)
  qualityWeights: { amplitude: 0.7, regularity: 0.3 },

  // Pour chaque signal : repos -> sommet, puis amplitude jugée pleine.
  overheadRaises: { rest: -0.9, top: 0.7, full: 1.2, maxSpread: 1.0 },
  armJacks: { rest: 25, top: 140, full: 165, minSpread: 1.0 }, // degrés depuis la verticale basse
  punches: { rest: 0.6, top: 0.9, full: 0.97, maxHeight: 0.8 }, // extension du bras (0..1)
  torsoTwists: { rest: 8, top: 28, full: 45 }, // degrés d'écart épaules / hanches
};
