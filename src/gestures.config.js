// TOUS les seuils des gestes webcam sont ici.
// Unité « torse » : distance épaules-hanches mesurée pendant la calibration.
// Les hauteurs de mains sont comptées depuis les épaules (positif = au-dessus).

export const GESTURES = {
  startCountdown: 5, // secondes pour reculer avant le début d'une partie

  tracking: {
    detectFps: 30, // analyses par seconde au maximum
    minVisibility: 0.5, // en dessous, un point est considéré comme perdu
    smoothing: 0.06, // lissage des points (constante de temps, s)
    velocityWindow: 0.1, // durée sur laquelle on mesure les vitesses (s)
    lostCancel: 0.35, // tir annulé si le corps disparaît plus longtemps (s)
  },

  calibration: {
    countdown: 3, // secondes pour se placer une fois visible
    hold: 2, // secondes immobile
    armsDownMargin: 0, // les mains doivent être sous les épaules d'au moins ça (hauteur d'image)
    maxDrift: 0.12, // mouvement toléré (torses)
    minTorso: 0.12, // en dessous (fraction de la hauteur d'image), trop loin
    sideMargin: 0.2, // il faut être à cette distance des bords (fraction)
  },

  move: {
    // Pas de côté, mesuré au milieu des hanches.
    enter: 0.3, // on commence à bouger au-delà (torses)
    exit: 0.18, // on s'arrête en deçà (hystérésis)
    full: 0.9, // vitesse maximale à ce décalage
    minSpeed: 0.45, // vitesse au démarrage (0..1)
    sprint: 1.1, // sprint au-delà de ce décalage
  },

  dribble: {
    below: -0.15, // la main doit être sous les épaules d'au moins cette hauteur
    speed: 1.2, // vitesse de descente (torses/s)
    rearm: 0.25, // il faut remonter à cette vitesse avant le dribble suivant
    latch: 0.2, // durée pendant laquelle le geste reste actif (s)
    sideMargin: 0.05, // main à gauche ou à droite du milieu des épaules (torses)
  },

  jump: {
    rise: 0.18, // montée des hanches et des épaules (torses)
    speed: 0.8, // vitesse de montée minimale (torses/s)
    baseline: 1.5, // temps d'adaptation à ta hauteur debout (s)
    rearm: 0.07, // il faut être redescendu sous cette hauteur
    cooldown: 0.8, // pause entre deux sauts (s)
  },

  shot: {
    raiseAbove: 0.05, // les deux mains au-dessus des épaules : on arme
    cancelBelow: -0.25, // mains redescendues : tir annulé
    // Les mains doivent marquer une pause avant que la poussée compte, sinon
    // lever les bras d'un seul geste lancerait le tir.
    pauseSpeed: 0.35, // vitesse sous laquelle les mains sont « posées » (torses/s)
    pauseTime: 0.12, // durée de la pause (s)
    pushRise: 0.3, // montée des mains qui déclenche le tir (torses)
    pushSpeed: 0.9, // vitesse de montée minimale (torses/s)
    cooldown: 0.6, // pause après un tir (s)
    // Assistance : la caméra ajoute du retard, la jauge est plus lente et tolérante.
    chargeTime: 1.4,
    windowScale: 2.2,
  },
};
