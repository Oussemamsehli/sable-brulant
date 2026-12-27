// Effets visuels : halo lumineux, particules (confettis, flammes, sable) et
// secousses de caméra. La touche G coupe les effets coûteux.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const MAX = 500;

// Réserve de particules réutilisées.
function createPool(scene, { size, blending }) {
  const positions = new Float32Array(MAX * 3).fill(-100);
  const colors = new Float32Array(MAX * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending }),
  );
  points.frustumCulled = false;
  scene.add(points);
  const list = Array.from({ length: MAX }, () => ({ life: 0, v: new THREE.Vector3(), gravity: 0 }));
  const color = new THREE.Color();
  let next = 0;

  return {
    emit(at, velocity, hex, life, gravity) {
      const i = next;
      next = (next + 1) % MAX;
      const p = list[i];
      p.life = life;
      p.gravity = gravity;
      p.v.copy(velocity);
      positions.set([at.x, at.y, at.z], i * 3);
      color.set(hex);
      colors.set([color.r, color.g, color.b], i * 3);
    },
    update(dt) {
      list.forEach((p, i) => {
        if (p.life <= 0) return;
        p.life -= dt;
        p.v.y -= p.gravity * dt;
        positions[i * 3] += p.v.x * dt;
        positions[i * 3 + 1] = Math.max(0.02, positions[i * 3 + 1] + p.v.y * dt);
        positions[i * 3 + 2] += p.v.z * dt;
        if (p.life <= 0) positions[i * 3 + 1] = -100;
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
}

export function createEffects(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // Seuil haut : seules les vraies lumières (soleil, ampoules, flammes) rayonnent.
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.4, 0.82));
  composer.addPass(new OutputPass());

  const sparks = createPool(scene, { size: 0.14, blending: THREE.AdditiveBlending });
  const bits = createPool(scene, { size: 0.11, blending: THREE.NormalBlending });
  const velocity = new THREE.Vector3();
  const spread = (s) => (Math.random() - 0.5) * s;
  const confetti = ['#ff6b4a', '#ffd166', '#2fb6b0', '#7b5cff', '#ffe9c4'];
  let shake = 0;

  return {
    high: true,
    resize(width, height) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
    },
    render() {
      if (this.high) composer.render();
      else renderer.render(scene, camera);
    },
    shake(strength) {
      shake = Math.max(shake, strength);
    },
    confetti(at, count) {
      for (let i = 0; i < count; i++) {
        velocity.set(spread(4), 1 + Math.random() * 3.5, spread(4));
        bits.emit(at, velocity, confetti[i % confetti.length], 1.2 + Math.random(), 5);
      }
    },
    dust(at, count) {
      for (let i = 0; i < count; i++) {
        velocity.set(spread(1.6), Math.random() * 0.8, spread(1.6));
        bits.emit(at, velocity, '#e8b981', 0.3 + Math.random() * 0.35, 2);
      }
    },
    flame(at) {
      for (let i = 0; i < 4; i++) {
        velocity.set(spread(0.5), 0.4 + Math.random(), spread(0.5));
        sparks.emit(at, velocity, i % 2 ? '#ffb347' : '#ff4d1f', 0.25 + Math.random() * 0.25, -0.5);
      }
    },
    update(dt, shakenCamera) {
      sparks.update(dt);
      bits.update(dt);
      shake = Math.max(0, shake - dt * 2.5);
      if (shake) {
        shakenCamera.position.x += spread(shake * 0.18);
        shakenCamera.position.y += spread(shake * 0.18);
      }
    },
  };
}
