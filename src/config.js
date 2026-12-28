// Réglages de jeu (unités : mètres, secondes).
// Les seuils de gestes webcam (étape 3) iront dans un fichier séparé et unique.

export const COURT = {
  halfWidth: 7.5,
  minZ: 0.4,
  maxZ: 11,
  minHoopDistance: 0.9, // le joueur ne passe pas juste sous l'arceau
  threePointRadius: 6.25,
};

export const HOOP = {
  rimHeight: 3.05,
  rimRadius: 0.23,
  rimTube: 0.012,
  boardZ: -0.375,
  boardThickness: 0.05,
  boardHalfWidth: 0.9,
  boardBottom: 2.9,
  boardTop: 3.95,
  poleZ: -1.0,
  poleRadius: 0.09,
  poleHeight: 3.3,
};

export const BALL = {
  radius: 0.12,
  gravity: 9.81,
  floorRestitution: 0.76,
  floorFriction: 0.86,
  rimRestitution: 0.58,
  boardRestitution: 0.68,
  substeps: 4,
};

export const PLAYER = {
  speed: 3.6,
  sprintSpeed: 5.2,
  releaseHeight: 2.15,
  pickupRadius: 0.85,
  pickupMaxHeight: 1.9,
};

export const DRIBBLE = {
  period: 0.52, // un aller-retour main-sol-main
};

export const SHOT = {
  chargeTime: 1.0, // temps pour remplir la jauge
  sweetSpot: 0.72, // centre de la zone parfaite (0..1)
  perfectHalfClose: 0.07, // demi-largeur de la zone parfaite près du panier
  perfectHalfFar: 0.04, // ... et de loin
  speedErrorGain: 0.6,
  sideErrorGain: 0.12,
};

export const RULES = {
  roundSeconds: 60,
  autoReturnDelay: 1.4, // après le premier rebond au sol
  maxFlight: 6,
};

// 1 contre 1
export const DEFENDER = {
  start: { x: 0, z: 5.1 },
  attackerStart: { x: 0, z: 7.5 },
  wakeUp: 0.6, // immobile au début de chaque possession
  reaction: 0.26, // retard avec lequel il lit tes déplacements
  speed: 3.3, // moins que toi (3.6, 5.2 en sprint)
  acceleration: 9,
  closeoutSpeed: 2.0, // quand tu armes ton tir
  gap: 1.15, // distance de garde
  creep: 0.5, // il se rapproche d'autant si tu restes sur place
  creepRate: 0.25,
  bodyDistance: 0.68, // on ne se traverse pas
  minHoopDistance: 0.75,
  jumpDelay: 0.4, // temps de jauge avant qu'il saute
  jumpRange: 1.7,
  jumpTime: 0.6,
  jumpHeight: 0.45,
  contestRange: 2.0, // au-delà, tir ouvert
  contestFull: 0.8, // en deçà, contestation maximale
  contestShrink: 0.65, // réduction de la zone parfaite
  contestWobble: 0.07, // tremblement du tir quand il te gêne
  blockRange: 0.95,
  stealReach: 0.7, // distance défenseur-ballon
  stealTime: 0.8, // exposition continue avant interception
  stealRecovery: 1.5,
  stopPoints: 2, // points de la défense par contre ou interception
  resetDelay: 1.5, // pause entre deux possessions
};

// Saut (déclenché à la webcam)
export const JUMP = {
  duration: 0.6,
  height: 0.5,
  releaseAt: 0.2, // le ballon part pendant la montée
  minCharge: 0.35, // jauge déjà avancée : son timing compte ; sinon il est tiré au sort
  spread: 0.22, // écart possible autour du timing parfait pour un saut sans jauge
};

// Gestes techniques
export const MOVES = {
  duration: { crossover: 0.4, legs: 0.55, spin: 0.6 },
  cooldown: 0.25,
  foolRange: 2.2, // le défenseur doit être assez près pour mordre
  foolCooldown: 1.6, // et ne mord pas deux fois de suite au même geste
  stun: 0.45, // temps pendant lequel il est emporté du mauvais côté
  shove: 2.2, // sa vitesse dans ce mauvais sens
};

// Rebond en duel
export const REBOUND = {
  missBelow: 2.7, // le tir est raté quand il redescend sous cette hauteur
  grabRadius: 0.85,
  grabHeight: 2.0, // à ajouter à la hauteur de ton saut
  delay: 0.3, // temps avant que le défenseur réagisse
  speed: 3.3, // moins que ton sprint
  defenderRadius: 0.75,
  defenderHeight: 2.1,
  timeout: 4, // ballon que personne ne prend
  lunge: 4.5, // à la webcam, un saut te projette vers le ballon (m/s)
};

// Jauge Flamme : pleine, le tir suivant compte double
export const FLAME = {
  basket: 0.34,
  swish: 0.16, // bonus sans toucher l'arceau ni la planche
  fool: 0.15, // défenseur trompé
  rebound: 0.2,
  miss: 0.2, // perdu à chaque tir raté
  multiplier: 2,
};

// Concours à 3 points : 5 positions, 5 ballons chacune, le dernier compte double.
const CONTEST_RADIUS = 6.6;
export const CONTEST = {
  seconds: 75,
  webcamSeconds: 130, // gestes plus lents, et pas de rythme de sauts forcé
  ballsPerSpot: 5,
  moneyPoints: 2,
  nextBallDelay: 0.35, // après que le tir est joué
  endDelay: 1.2, // après le dernier tir
  // Angles depuis l'axe du panier, de la gauche vers la droite.
  spots: [-75, -40, 0, 40, 75].map((deg) => ({
    x: CONTEST_RADIUS * Math.sin((deg * Math.PI) / 180),
    z: CONTEST_RADIUS * Math.cos((deg * Math.PI) / 180),
  })),
};
