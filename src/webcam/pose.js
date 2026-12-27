// Points du squelette MediaPipe Pose et mise en forme. Aucune dépendance.

export const POINTS = {
  nose: 0,
  shoulderA: 11,
  shoulderB: 12,
  elbowA: 13,
  elbowB: 14,
  wristA: 15,
  wristB: 16,
  hipA: 23,
  hipB: 24,
  kneeA: 25,
  kneeB: 26,
  ankleA: 27,
  ankleB: 28,
};

export const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

const REQUIRED = ['shoulderA', 'shoulderB', 'wristA', 'wristB', 'hipA', 'hipB'];

/**
 * Image en miroir et corrigée du format : x croît vers la droite du joueur,
 * x et y ont la même échelle (1 = hauteur de l'image).
 */
export const mirror = (point, aspect) => ({ x: (1 - point.x) * aspect, y: point.y, visibility: point.visibility ?? 1 });

/** Points utiles, ou null si l'un d'eux est invisible. */
export function readBody(landmarks, aspect, minVisibility) {
  if (!landmarks) return null;
  const body = {};
  for (const name of REQUIRED) {
    const p = landmarks[POINTS[name]];
    if (!p || (p.visibility ?? 1) < minVisibility) return null;
    body[name] = mirror(p, aspect);
  }
  return body;
}

export function measure(body) {
  const shoulderY = (body.shoulderA.y + body.shoulderB.y) / 2;
  const shoulderX = (body.shoulderA.x + body.shoulderB.x) / 2;
  const hipX = (body.hipA.x + body.hipB.x) / 2;
  const hipY = (body.hipA.y + body.hipB.y) / 2;
  return { shoulderY, hipX, hipY, torso: Math.hypot(shoulderX - hipX, shoulderY - hipY) };
}
