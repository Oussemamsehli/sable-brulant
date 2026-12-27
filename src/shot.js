// Calcul du tir : trajectoire idéale vers l'arceau, puis erreur selon le timing.
import { BALL, COURT, HOOP, SHOT } from './config.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const hoopDistance = (x, z) => Math.hypot(x, z);

export function perfectHalfWidth(distance) {
  const t = clamp((distance - 1.5) / 5.5, 0, 1);
  return SHOT.perfectHalfClose + (SHOT.perfectHalfFar - SHOT.perfectHalfClose) * t;
}

export function shotPoints(x, z) {
  return hoopDistance(x, z) > COURT.threePointRadius ? 3 : 2;
}

/** Vitesse initiale qui envoie le ballon pile au centre de l'arceau. */
export function idealVelocity(from) {
  const dx = -from.x;
  const dz = -from.z;
  const d = Math.hypot(dx, dz);
  const apex = HOOP.rimHeight + 0.6 + 0.22 * d; // en cloche : entrée plus verticale
  const vy = Math.sqrt(2 * BALL.gravity * (apex - from.y));
  const t = vy / BALL.gravity + Math.sqrt((2 * (apex - HOOP.rimHeight)) / BALL.gravity);
  // Compense l'intégration pas à pas de la physique (voir stepBall).
  const h = 1 / 120 / BALL.substeps;
  return { vx: dx / t, vy: vy + (BALL.gravity * h) / 2, vz: dz / t };
}

/**
 * charge : position de la jauge au lâcher (0..1).
 * Renvoie la vitesse du tir et la qualité du timing.
 */
export function computeShot(from, charge, random = Math.random, shrink = 1, wobble = 0) {
  const d = hoopDistance(from.x, from.z);
  const half = perfectHalfWidth(d) * shrink;
  const offset = charge - SHOT.sweetSpot;
  const error = Math.sign(offset) * Math.max(0, Math.abs(offset) - half);
  const ideal = idealVelocity(from);

  // wobble : imprécision due à la gêne du défenseur, même avec un bon timing.
  const shake = wobble ? (random() * 2 - 1) * wobble : 0;
  const speed = 1 + error * SHOT.speedErrorGain + shake;
  const angle = (random() * 2 - 1) * Math.abs(error) * SHOT.sideErrorGain;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  let quality = 'parfait';
  if (error !== 0) {
    const early = error < 0 ? 'tôt' : 'tard';
    quality = Math.abs(error) < 0.06 ? `un peu ${early}` : `trop ${early}`;
  }

  return {
    quality,
    error,
    vx: (ideal.vx * cos - ideal.vz * sin) * speed,
    vy: ideal.vy * speed,
    vz: (ideal.vx * sin + ideal.vz * cos) * speed,
  };
}
