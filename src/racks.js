// Présentoirs du concours à 3 points : un par position, à côté du tireur, avec
// les ballons qu'il lui reste à prendre.
import * as THREE from 'three';
import { BALL, CONTEST } from './config.js';
import { createBallMesh } from './scene.js';

export function createRacks(scene) {
  const wood = new THREE.MeshStandardMaterial({ color: '#8a5a35', roughness: 0.85 });
  const gap = BALL.radius * 2.15;
  const racks = CONTEST.spots.map((spot) => {
    const rack = new THREE.Group();
    const length = gap * CONTEST.ballsPerSpot;
    const add = (w, h, d, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
      m.position.set(0, y, z);
      m.castShadow = true;
      rack.add(m);
    };
    add(0.26, 0.05, length, 0.72, 0);
    for (const end of [-1, 1]) add(0.06, 0.72, 0.06, 0.36, (end * length) / 2);
    const balls = Array.from({ length: CONTEST.ballsPerSpot }, (_, i) => {
      const ball = createBallMesh();
      ball.position.set(0, 0.745 + BALL.radius, (i - (CONTEST.ballsPerSpot - 1) / 2) * gap);
      if (i === CONTEST.ballsPerSpot - 1) {
        const skin = ball.children[0].material;
        skin.color.set('#ffd23f');
      }
      rack.add(ball);
      return ball;
    });
    // À la gauche du tireur, aligné vers le panier.
    const d = Math.hypot(spot.x, spot.z);
    rack.position.set(spot.x - (spot.z / d) * 0.95, 0, spot.z + (spot.x / d) * 0.95);
    rack.rotation.y = Math.atan2(spot.x, spot.z);
    scene.add(rack);
    return { rack, balls };
  });

  return {
    update(game) {
      const contest = Boolean(game.rules.contest);
      const taken = game.attempts + (game.ballState === 'held' ? 1 : 0);
      racks.forEach(({ rack, balls }, spot) => {
        rack.visible = contest;
        // Les ballons du fond partent en premier ; le doré reste pour la fin.
        const used = taken - spot * CONTEST.ballsPerSpot;
        balls.forEach((ball, i) => (ball.visible = i >= used));
      });
    },
  };
}
