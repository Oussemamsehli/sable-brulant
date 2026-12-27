// Physique du ballon : gravité + collisions sphère contre sol, planche, arceau, poteau.
// Aucune dépendance à Three.js, pour pouvoir la tester avec Node.
import { BALL, HOOP } from './config.js';

export function createBall() {
  return { x: 0, y: BALL.radius, z: 3, vx: 0, vy: 0, vz: 0 };
}

// Pousse le ballon hors d'un point de contact et fait rebondir la vitesse.
// Renvoie la vitesse d'impact (0 si pas de contact).
function collidePoint(ball, px, py, pz, minDist, restitution) {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const dz = ball.z - pz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist >= minDist || dist === 0) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  ball.x = px + nx * minDist;
  ball.y = py + ny * minDist;
  ball.z = pz + nz * minDist;
  const vn = ball.vx * nx + ball.vy * ny + ball.vz * nz;
  if (vn >= 0) return 0;
  const j = (1 + restitution) * vn;
  ball.vx -= j * nx;
  ball.vy -= j * ny;
  ball.vz -= j * nz;
  return -vn;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function collideBoard(ball) {
  const half = HOOP.boardThickness / 2;
  const px = clamp(ball.x, -HOOP.boardHalfWidth, HOOP.boardHalfWidth);
  const py = clamp(ball.y, HOOP.boardBottom, HOOP.boardTop);
  const pz = clamp(ball.z, HOOP.boardZ - half, HOOP.boardZ + half);
  return collidePoint(ball, px, py, pz, BALL.radius, BALL.boardRestitution);
}

function collideRim(ball) {
  const dist = Math.hypot(ball.x, ball.z);
  if (dist === 0) return 0;
  const px = (ball.x / dist) * HOOP.rimRadius;
  const pz = (ball.z / dist) * HOOP.rimRadius;
  return collidePoint(ball, px, HOOP.rimHeight, pz, BALL.radius + HOOP.rimTube, BALL.rimRestitution);
}

function collidePole(ball) {
  if (ball.y > HOOP.poleHeight) return 0;
  return collidePoint(ball, 0, ball.y, HOOP.poleZ, BALL.radius + HOOP.poleRadius, 0.5);
}

/**
 * Avance le ballon de dt secondes. Renvoie la liste des événements :
 * { type: 'floor' | 'board' | 'rim' | 'score', speed }
 */
export function stepBall(ball, dt) {
  const events = [];
  const h = dt / BALL.substeps;
  for (let i = 0; i < BALL.substeps; i++) {
    const prevY = ball.y;
    ball.vy -= BALL.gravity * h;
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;
    ball.z += ball.vz * h;

    // Panier : le centre traverse le plan de l'arceau vers le bas, à l'intérieur.
    if (prevY >= HOOP.rimHeight && ball.y < HOOP.rimHeight && Math.hypot(ball.x, ball.z) < HOOP.rimRadius) {
      events.push({ type: 'score', speed: -ball.vy });
      // Le filet freine le ballon.
      ball.vx *= 0.3;
      ball.vz *= 0.3;
      ball.vy *= 0.6;
    }

    const rim = collideRim(ball);
    if (rim > 0.4) events.push({ type: 'rim', speed: rim });
    const board = collideBoard(ball);
    if (board > 0.4) events.push({ type: 'board', speed: board });
    collidePole(ball);

    if (ball.y < BALL.radius) {
      ball.y = BALL.radius;
      if (ball.vy < 0) {
        const speed = -ball.vy;
        ball.vy = speed > 0.6 ? speed * BALL.floorRestitution : 0;
        ball.vx *= BALL.floorFriction;
        ball.vz *= BALL.floorFriction;
        if (speed > 0.6) events.push({ type: 'floor', speed });
      }
    }
  }
  return events;
}
