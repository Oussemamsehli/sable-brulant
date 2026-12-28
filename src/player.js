// Personnage original en formes simples, animé par le code.
// Les mains suivent le ballon : le dribble et le tir se lisent directement.
import * as THREE from 'three';
import { BALL } from './config.js';

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
const UP = new THREE.Vector3(0, 1, 0);

function part(geometry, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Cylindre tendu entre deux points (bras, jambes).
function limb(radius, material, parent) {
  const m = part(new THREE.CylinderGeometry(radius, radius * 0.85, 1, 8), material, parent);
  const dir = new THREE.Vector3();
  return (a, b) => {
    dir.subVectors(b, a);
    const len = dir.length();
    m.scale.y = len;
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, dir.divideScalar(len || 1));
  };
}

export function createPlayer({ jersey = '#ff6b4a', shorts = '#123f52', skin = '#b9774f' } = {}) {
  const root = new THREE.Group();
  const jerseyM = mat(jersey);
  const shortsM = mat(shorts);
  const skinM = mat(skin);
  const cream = mat('#ffe9c4');

  part(new THREE.CapsuleGeometry(0.21, 0.36, 4, 12), jerseyM, root, 0, 1.22).scale.z = 0.72;
  part(new THREE.CylinderGeometry(0.205, 0.22, 0.22, 12), shortsM, root, 0, 0.92).scale.z = 0.75;
  part(new THREE.BoxGeometry(0.3, 0.05, 0.02), cream, root, 0, 1.3, -0.158);
  const head = part(new THREE.SphereGeometry(0.155, 18, 14), skinM, root, 0, 1.7);
  // Bandeau, chignon et lunettes.
  part(new THREE.TorusGeometry(0.15, 0.025, 8, 24), mat('#2fb6b0'), head, 0, 0.05).rotation.x = Math.PI / 2;
  part(new THREE.SphereGeometry(0.085, 12, 10), mat('#2a1b17'), head, 0, 0.17, 0.03);
  part(new THREE.BoxGeometry(0.2, 0.045, 0.03), mat('#1b1b2a'), head, 0, 0.005, 0.145);

  const arms = [-1, 1].map((side) => ({
    side,
    upper: limb(0.055, skinM, root),
    lower: limb(0.047, skinM, root),
    hand: part(new THREE.SphereGeometry(0.058, 10, 8), skinM, root),
    shoulder: new THREE.Vector3(side * 0.25, 1.42, 0),
    target: new THREE.Vector3(),
  }));
  const legs = [-1, 1].map((side) => ({
    side,
    thigh: limb(0.085, shortsM, root),
    shin: limb(0.06, skinM, root),
    shoe: part(new THREE.BoxGeometry(0.13, 0.09, 0.26), cream, root),
    target: new THREE.Vector3(),
  }));

  const hand = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const local = new THREE.Vector3();

  /**
   * pose : { x, z, fx, fz, speed, walk, jump, stance, ball, hands }
   * ball est en coordonnées monde ; hands(côté, ballonLocal, balancier, main) place une main.
   * Le modèle regarde vers +z local.
   */
  function update(pose) {
    const { fx, fz, speed, walk, jump = 0, stance = 0 } = pose;
    root.position.set(pose.x, jump, pose.z);
    root.rotation.y = Math.atan2(fx, fz);
    root.updateMatrixWorld();
    local.set(pose.ball.x, pose.ball.y, pose.ball.z);
    root.worldToLocal(local);

    const moving = Math.min(1, speed / 2);
    for (const leg of legs) {
      const swing = Math.sin(walk * 4.2 + (leg.side > 0 ? Math.PI : 0)) * moving;
      hip.set(leg.side * 0.12, 0.88, 0);
      foot.set(leg.side * (0.17 + stance * 0.13), 0.08 + Math.max(0, swing) * 0.14, swing * 0.28);
      knee.addVectors(hip, foot).multiplyScalar(0.5);
      knee.z += 0.08;
      leg.target.copy(foot);
      leg.thigh(hip, knee);
      leg.shin(knee, foot);
      leg.shoe.position.set(foot.x, foot.y - 0.02, foot.z + 0.05);
    }

    for (const arm of arms) {
      // En +z local, la droite du personnage est en -x.
      const isRight = arm.side < 0;
      const swing = Math.sin(walk * 4.2 + (isRight ? 0 : Math.PI)) * moving;
      pose.hands(arm.side, local, swing, hand);
      arm.target.copy(hand);
      elbow.addVectors(arm.shoulder, hand).multiplyScalar(0.5);
      elbow.x += arm.side * 0.1;
      elbow.y -= 0.08;
      arm.upper(arm.shoulder, elbow);
      arm.lower(elbow, hand);
      arm.hand.position.copy(hand);
    }
  }

  // Cibles des mains et des pieds, reprises par le personnage articulé.
  const targets = {
    arms: arms.map((a) => ({ side: a.side, hand: a.target })),
    legs: legs.map((l) => ({ side: l.side, foot: l.target })),
  };

  return { root, update, targets };
}

export function attackerPose(game) {
  const p = game.player;
  const toHoop = game.facing();
  const cos = Math.cos(game.spinAngle);
  const sin = Math.sin(game.spinAngle);
  const f = { x: toHoop.x * cos - toHoop.z * sin, z: toHoop.x * sin + toHoop.z * cos };
  return {
    x: p.x,
    z: p.z,
    fx: f.x,
    fz: f.z,
    speed: p.speed,
    walk: p.walk,
    jump: game.jumpHeight,
    stance: game.move?.type === 'legs' ? 1.3 : 0, // jambes écartées
    ball: game.ball,
    hands(side, ball, swing, hand) {
      const isRight = side < 0;
      const holding = game.ballState === 'held';
      // La main qui dribble ; pendant un geste, celle du côté du ballon (x local < 0 : droite).
      const active = game.move ? ball.x < 0 === isRight : game.hand > 0 === isRight;
      if (holding && game.dribbling && active) hand.set(ball.x, Math.max(0.72, ball.y + BALL.radius), ball.z);
      else if (holding && !game.dribbling) hand.set(ball.x + side * BALL.radius, ball.y - 0.03, ball.z);
      else if (game.ballState === 'flight' && game.shot.age < 0.45) hand.set(side * 0.17, 2.05, 0.3); // fin de geste
      else hand.set(side * 0.36, 0.95, swing * 0.25 + 0.05);
    },
  };
}

export function defenderPose(game) {
  const d = game.defender;
  const p = game.player;
  return {
    x: d.x,
    z: d.z,
    fx: p.x - d.x,
    fz: p.z - d.z,
    speed: d.speed,
    walk: d.walk,
    jump: d.jumpHeight,
    stance: d.jumpT === null ? 1 : 0,
    ball: game.ball,
    hands(side, ball, swing, hand) {
      if (game.ballState === 'stolen') hand.set(ball.x + side * BALL.radius, ball.y, ball.z);
      else if (d.jumpT !== null || game.charge !== null) hand.set(side * 0.22, 2.2, 0.28); // bras levés
      else if (d.exposure > 0.15 && side * ball.x >= 0) {
        // La main part vers le ballon : signal d'interception.
        hand.set(ball.x * 0.7, 1.0, Math.min(0.75, ball.z * 0.8));
      } else hand.set(side * 0.72, 1.15, 0.18);
    },
  };
}
