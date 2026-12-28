// Vie du décor : tribunes et public, guirlandes, oiseaux, voilier, phare.
// Tout est généré par le code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

// Public en instances : un dessin par partie du corps (maillot, peau, jambes,
// cheveux, bras), partagé par tous les spectateurs assis.
function spectatorParts() {
  const at = (geometry, x, y, z, rx = 0) => geometry.rotateX(rx).translate(x, y, z);
  const limb = (r, length) => new THREE.CapsuleGeometry(r, length, 2, 6);
  const pair = (make) => mergeGeometries([make(-1), make(1)]);
  // Origine : sur le banc, au milieu du bassin ; le spectateur regarde vers +z.
  const torso = new THREE.CylinderGeometry(0.15, 0.11, 0.42, 10).scale(1, 1, 0.65);
  return {
    shirt: mergeGeometries([at(torso, 0, 0.27, 0), at(new THREE.SphereGeometry(0.15, 10, 6).scale(1, 0.45, 0.65), 0, 0.47, 0)]),
    skin: mergeGeometries([
      at(new THREE.SphereGeometry(0.1, 12, 10).scale(0.9, 1.12, 0.95), 0, 0.66, 0),
      at(new THREE.CylinderGeometry(0.038, 0.045, 0.09, 8), 0, 0.53, 0),
      pair((s) => at(limb(0.042, 0.24), s * 0.08, -0.11, 0.29)),
    ]),
    legs: pair((s) => at(limb(0.066, 0.2), s * 0.08, 0.05, 0.13, Math.PI / 2)),
    hair: at(new THREE.SphereGeometry(0.104, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.685, -0.012, -0.35),
    // Bras seul, pivot à l'épaule, pendant vers le bas.
    arm: mergeGeometries([at(limb(0.042, 0.15), 0, -0.1, 0), at(limb(0.034, 0.15), 0, -0.26, 0.05, -0.55), at(new THREE.SphereGeometry(0.04, 6, 5), 0, -0.37, 0.12)]),
  };
}

function createCrowd(group) {
  const rand = seeded(31);
  const seats = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const z = -3.4 - row * 0.75;
      const y = 0.2 + row * 0.34;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(5.4, y * 2, 0.6), mat('#8a5a35'));
      bench.position.set(side * 5.4, 0, z);
      bench.receiveShadow = true;
      group.add(bench);
      for (let x = 2.9; x < 8; x += 0.55) {
        if (rand() < 0.82) seats.push({ x: side * (x + rand() * 0.15), y, z, phase: rand() * 6.28, size: 0.92 + rand() * 0.16 });
      }
    }
  }
  const parts = spectatorParts();
  const meshes = Object.fromEntries(
    Object.entries(parts).map(([name, geometry]) => [
      name,
      new THREE.InstancedMesh(geometry, mat('#ffffff'), name === 'arm' ? seats.length * 2 : seats.length),
    ]),
  );
  const shirts = ['#ff6b4a', '#2fb6b0', '#ffd166', '#7b5cff', '#ffe9c4', '#e8437a', '#3a86c8'];
  const skins = ['#e0ac7e', '#b9774f', '#8d5a3b', '#6b4028', '#f1c8a0'];
  const trousers = ['#2b3a55', '#4a3b35', '#1f4f5c', '#d8c3a0'];
  const hairs = ['#1c1411', '#4a2e1c', '#8a5a2b', '#d9a441', '#6e6a66'];
  const color = new THREE.Color();
  const any = (list) => list[Math.floor(rand() * list.length)];
  seats.forEach((_, i) => {
    const shirt = any(shirts);
    meshes.shirt.setColorAt(i, color.set(shirt));
    meshes.skin.setColorAt(i, color.set(any(skins)));
    meshes.legs.setColorAt(i, color.set(any(trousers)));
    meshes.hair.setColorAt(i, color.set(any(hairs)));
    meshes.arm.setColorAt(i * 2, color.set(shirt));
    meshes.arm.setColorAt(i * 2 + 1, color);
  });
  group.add(...Object.values(meshes));
  const body = new THREE.Object3D();
  const arm = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  return (t, excitement) => {
    seats.forEach((s, i) => {
      const hop = Math.max(0, Math.sin(t * 11 + s.phase)) * 0.28 * excitement;
      body.position.set(s.x + Math.sin(t * 1.6 + s.phase) * 0.015, s.y + 0.06 + hop, s.z);
      body.rotation.set(0, Math.sin(s.phase) * 0.25, Math.sin(t * 1.3 + s.phase) * 0.03);
      body.scale.setScalar(s.size);
      body.updateMatrix();
      for (const name of ['shirt', 'skin', 'legs', 'hair']) meshes[name].setMatrixAt(i, body.matrix);
      for (const side of [-1, 1]) {
        // Les bras se lèvent quand le public s'enflamme.
        arm.position.set(side * 0.18, 0.45, 0);
        arm.rotation.set(-0.25 - excitement * 0.5, 0, side * (0.1 + excitement * (2.5 + 0.3 * Math.sin(t * 9 + s.phase))));
        arm.updateMatrix();
        meshes.arm.setMatrixAt(i * 2 + (side + 1) / 2, matrix.multiplyMatrices(body.matrix, arm.matrix));
      }
    });
    for (const mesh of Object.values(meshes)) mesh.instanceMatrix.needsUpdate = true;
  };
}

// Ampoules colorées entre des mâts ; elles brillent avec l'effet de halo.
function createLights(group) {
  const posts = [[-8.3, -1.9], [-8.3, 4.6], [-8.3, 11], [8.3, -1.9], [8.3, 4.6], [8.3, 11]];
  for (const [x, z] of posts) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 8), mat('#5a3a25'));
    post.position.set(x, 2.1, z);
    post.castShadow = true;
    group.add(post);
  }
  // Guirlandes latérales à part : on les retire quand la caméra filme de côté.
  const sides = new THREE.Group();
  group.add(sides);
  const strands = [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3]];
  const colors = ['#ffd166', '#ff6b4a', '#9dffd8', '#ff9ecb'];
  const bulbs = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const geometry = new THREE.SphereGeometry(0.06, 8, 6);
  const wire = new THREE.LineBasicMaterial({ color: '#3a2a30' });
  for (const [a, b] of strands) {
    const points = [];
    const long = a === 0 && b === 3;
    const count = long ? 26 : 12;
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const sag = Math.sin(Math.PI * u) * (long ? 0.55 : 0.4);
      const p = new THREE.Vector3(
        posts[a][0] + (posts[b][0] - posts[a][0]) * u,
        (long ? 5 : 4.15) - sag,
        posts[a][1] + (posts[b][1] - posts[a][1]) * u,
      );
      points.push(p);
      if (i > 0 && i < count) {
        const bulb = new THREE.Mesh(geometry, bulbs[i % bulbs.length]);
        bulb.position.copy(p).y -= 0.08;
        (long ? group : sides).add(bulb);
      }
    }
    (long ? group : sides).add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wire));
  }
  return sides;
}

function createBirds(group) {
  const rand = seeded(47);
  const material = new THREE.MeshBasicMaterial({ color: '#3b1f3f', side: THREE.DoubleSide });
  const wing = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.7, 0, 0.1), new THREE.Vector3(0, 0, 0.28)]);
  const birds = Array.from({ length: 7 }, () => {
    const bird = new THREE.Group();
    const left = new THREE.Mesh(wing, material);
    const right = new THREE.Mesh(wing, material);
    right.scale.x = -1;
    bird.add(left, right);
    group.add(bird);
    return { bird, left, right, x: rand() * 80 - 40, y: 9 + rand() * 7, z: -35 - rand() * 30, speed: 1 + rand() * 1.4, phase: rand() * 6 };
  });
  return (t) => {
    for (const b of birds) {
      b.bird.position.set(((b.x + t * b.speed + 40) % 80) - 40, b.y + Math.sin(t * 0.7 + b.phase) * 0.6, b.z);
      const flap = Math.sin(t * 6 + b.phase) * 0.6;
      b.left.rotation.z = flap;
      b.right.rotation.z = -flap;
    }
  };
}

function createBoat(group) {
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.8, 0.6, 4), mat('#7a2e3a'));
  hull.scale.set(1.8, 1, 0.6);
  const sail = new THREE.Shape();
  sail.moveTo(0, 0);
  sail.lineTo(1.9, 0.2);
  sail.lineTo(0, 3.6);
  const cloth = new THREE.Mesh(new THREE.ShapeGeometry(sail), mat('#ffe9c4', { side: THREE.DoubleSide, emissive: '#553322' }));
  cloth.position.y = 0.5;
  boat.add(hull, cloth);
  group.add(boat);
  return (t) => {
    boat.position.set(((t * 0.5 + 55) % 90) - 45, 0.25 + Math.sin(t * 1.3) * 0.08, -48);
    boat.rotation.z = Math.sin(t * 0.9) * 0.04;
  };
}

function createLighthouse(group) {
  const tower = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.1 - i * 0.14, 1.24 - i * 0.14, 2, 12), mat(i % 2 ? '#d9534f' : '#fff0d2'));
    band.position.y = 1 + i * 2;
    tower.add(band);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff2b0' }));
  lamp.position.y = 8.6;
  const beamGeometry = new THREE.ConeGeometry(2.2, 22, 16, 1, true);
  beamGeometry.translate(0, -11, 0);
  beamGeometry.rotateZ(Math.PI / 2);
  const reach = beamGeometry.attributes.position;
  const fade = new Float32Array(reach.count * 3);
  for (let i = 0; i < reach.count; i++) {
    const k = Math.max(0, 1 - Math.hypot(reach.getX(i), reach.getY(i), reach.getZ(i)) / 8);
    fade.set([k, k, k], i * 3);
  }
  beamGeometry.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  const beam = new THREE.Mesh(
    beamGeometry,
    new THREE.MeshBasicMaterial({ color: '#fff2b0', vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  beam.position.y = 8.6;
  tower.add(lamp, beam);
  tower.position.set(27, 0, -34);
  group.add(tower);
  return (t) => {
    beam.rotation.y = t * 0.6;
  };
}

export function createScenery(scene) {
  const group = new THREE.Group();
  const crowd = createCrowd(group);
  const sideLights = createLights(group);
  const birds = createBirds(group);
  const boat = createBoat(group);
  const lighthouse = createLighthouse(group);
  scene.add(group);

  let excitement = 0;
  return {
    showSideLights(on) {
      sideLights.visible = on;
    },
    cheer(strength = 1) {
      excitement = Math.max(excitement, strength);
    },
    update(t, dt) {
      excitement = Math.max(0, excitement - dt * 0.55);
      crowd(t, excitement);
      birds(t);
      boat(t);
      lighthouse(t);
    },
  };
}
