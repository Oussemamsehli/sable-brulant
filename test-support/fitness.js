// Squelettes 3D synthétiques pour les exercices : une pose est décrite par
// l'angle et l'allonge de chaque bras, puis projetée à l'image.
import { RepValidator } from '../src/fitness/validator.js';
import { POINTS } from '../src/webcam/pose.js';

const ASPECT = 4 / 3;
const WIDTH = 0.16; // largeur d'épaules, en hauteurs d'image
const ARM = 0.26;
const FPS = 20;
const rad = (d) => (d * Math.PI) / 180;

/**
 * left/right : { angle (depuis la verticale basse), reach (0..1), wide (bras
 * sur le côté ou vers l'avant) }. extension : raccourci pour un coup de face.
 */
export function pose({ left = {}, right = {}, twist = 0, extension = null, hips = true } = {}) {
  const arm = (spec, i) => {
    if (extension) return { angle: 90, reach: extension[i], wide: false };
    return { angle: 5, reach: 1, wide: false, ...spec };
  };
  return { arms: [arm(left, 0), arm(right, 1)], twist, hips };
}
export const rest = pose();
export const arms = (spec) => pose({ left: spec, right: spec });

const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b) => (t) => ({
  hips: a.hips && b.hips,
  twist: lerp(a.twist, b.twist, t),
  arms: a.arms.map((arm, i) => ({
    angle: lerp(arm.angle, b.arms[i].angle, t),
    reach: lerp(arm.reach, b.arms[i].reach, t),
    wide: t < 0.5 ? arm.wide : b.arms[i].wide,
  })),
});

export function skeleton({ arms: both, twist, hips }) {
  const image = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  // p : en hauteurs d'image, x vers la droite du joueur (image brute : miroir).
  const put = (name, p, z = 0, visibility = 1) => {
    image[POINTS[name]] = { x: 0.5 - p.x / ASPECT, y: p.y, z, visibility };
    world[POINTS[name]] = { x: -p.x, y: p.y - 0.4, z };
  };
  ['A', 'B'].forEach((side, i) => {
    const s = i === 0 ? -1 : 1;
    const turn = rad(twist);
    const shoulder = { x: (s * WIDTH * Math.cos(turn)) / 2, y: 0.4 };
    const depth = (s * WIDTH * Math.sin(turn)) / 2;
    const { angle, reach, wide } = both[i];
    const length = ARM * reach;
    // Bras tendu vers le côté (wide) : l'angle se voit à l'image. Vers l'avant :
    // seule la hauteur se voit, le reste part en profondeur.
    const wrist = {
      x: shoulder.x + (wide ? s * Math.sin(rad(angle)) * length : s * 0.01),
      y: shoulder.y + Math.cos(rad(angle)) * length,
    };
    const forward = wide ? 0 : -Math.sin(rad(angle)) * length;
    // Le coude s'écarte quand le bras est replié.
    const bend = Math.sqrt(Math.max(0, (ARM / 2) ** 2 - (length / 2) ** 2));
    const elbow = { x: (shoulder.x + wrist.x) / 2 + s * bend, y: (shoulder.y + wrist.y) / 2 };
    put(`shoulder${side}`, shoulder, depth);
    put(`elbow${side}`, elbow, depth + forward / 2);
    put(`wrist${side}`, wrist, depth + forward);
    put(`hip${side}`, { x: s * 0.05, y: 0.65 }, 0, hips ? 1 : 0.1);
  });
  return { landmarks: image, world, aspect: ASPECT };
}

/** n allers-retours : repos, montée, tenue, descente. */
export function cycle(from, to, n, seconds = 0.5, settle = true) {
  const out = [];
  for (let i = 0; i < n; i++) out.push([seconds, from], [seconds, mix(from, to)], [seconds / 2, to], [seconds, mix(to, from)]);
  if (settle) out.push([seconds, from]);
  return out;
}

/** Joue [durée, pose] dans le validateur ; pose null = corps perdu. */
export function play(id, segments) {
  const validator = new RepValidator(id);
  const events = [];
  let time = 0;
  for (const [duration, spec] of segments) {
    for (let i = 1; i <= Math.round(duration * FPS); i++) {
      time += 1 / FPS;
      const p = typeof spec === 'function' ? spec(i / Math.round(duration * FPS)) : spec;
      events.push(...validator.update({ time, ...(p ? skeleton(p) : { landmarks: null, world: null, aspect: ASPECT }) }));
    }
  }
  return events;
}
export const count = (events, type) => events.filter((e) => e.type === type).length;
