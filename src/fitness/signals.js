// Points du squelette -> mesures indépendantes de la taille et de la distance.
// Logique pure. Contrairement à readBody (basket), les hanches ne sont pas
// obligatoires : chaque exercice demande seulement les points qu'il utilise.
import { mirror, POINTS } from '../webcam/pose.js';

const distance3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const degrees = (radians) => (radians * 180) / Math.PI;

/** Points demandés (en miroir), ou null si l'un d'eux est invisible. */
export function pick(landmarks, names, aspect, minVisibility) {
  if (!landmarks) return null;
  const out = {};
  for (const name of names) {
    const p = landmarks[POINTS[name]];
    if (!p || (p.visibility ?? 1) < minVisibility) return null;
    out[name] = mirror(p, aspect);
  }
  return out;
}

export const shoulderWidth = (body) => Math.hypot(body.shoulderA.x - body.shoulderB.x, body.shoulderA.y - body.shoulderB.y);

/** Hauteur d'un poignet au-dessus des épaules, en largeurs d'épaules. */
export function wristHeight(body, side) {
  const shoulderY = (body.shoulderA.y + body.shoulderB.y) / 2;
  return (shoulderY - body[`wrist${side}`].y) / shoulderWidth(body);
}

/** Écartement latéral d'un poignet par rapport à son épaule. */
export const spread = (body, side) => Math.abs(body[`wrist${side}`].x - body[`shoulder${side}`].x) / shoulderWidth(body);

/** Angle épaule -> poignet depuis la verticale basse : 0 bras baissé, 180 levé. */
export function elevation(body, side) {
  const s = body[`shoulder${side}`];
  const w = body[`wrist${side}`];
  return degrees(Math.atan2(Math.abs(w.x - s.x), w.y - s.y));
}

/** Extension du bras en 3D : 1 = tendu, quelle que soit sa direction. */
export function extension(world, side) {
  const s = world[POINTS[`shoulder${side}`]];
  const e = world[POINTS[`elbow${side}`]];
  const w = world[POINTS[`wrist${side}`]];
  const length = distance3(s, e) + distance3(e, w);
  return length > 0 ? distance3(s, w) / length : 0;
}

/** Rotation des épaules par rapport aux hanches, en degrés (signée). */
export function twist(world) {
  const yaw = (a, b) => degrees(Math.atan2(world[b].z - world[a].z, Math.abs(world[b].x - world[a].x)));
  return yaw(POINTS.shoulderA, POINTS.shoulderB) - yaw(POINTS.hipA, POINTS.hipB);
}
