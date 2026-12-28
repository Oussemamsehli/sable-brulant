// Personnage articulé (modèle Quaternius, CC0) piloté par les mouvements du
// joueur en capsules : mêmes mains, mêmes pieds, résolus sur le squelette.
// Tant que le modèle n'est pas chargé, ou s'il échoue, les capsules restent.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createPlayer } from './player.js';

let assets = null;
function loadAssets() {
  const load = (name) => new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}characters/${name}.gltf`);
  assets ??= Promise.all([load('Superhero_Male_FullBody'), load('Hair_Buzzed')]);
  return assets;
}

// Repères de la tenue dans la pose de repos : hauteur, écart au centre, bras ou
// non. La coupe se fait ensuite pixel par pixel, pour des ourlets droits.
function markOutfit(mesh, bone) {
  const { position, skinIndex } = mesh.geometry.attributes;
  const height = (n) => bone(n).getWorldPosition(new THREE.Vector3()).y;
  const cuts = new THREE.Vector3(height('calf_l') + 0.06, height('spine_01') + 0.06, height('neck_01') - 0.02);
  if (mesh.geometry.attributes.outfit) return cuts;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const outfit = new Float32Array(position.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
    const arm = /upperarm|lowerarm|hand|index|middle|pinky|ring|thumb/.test(names[skinIndex.getX(i)]);
    outfit.set([p.y, Math.abs(p.x), arm ? 1 : 0], i * 3);
  }
  mesh.geometry.setAttribute('outfit', new THREE.BufferAttribute(outfit, 3));
  return cuts;
}

function dress(material, jersey, shorts, cuts) {
  const uniforms = {
    jersey: { value: new THREE.Color(jersey) },
    shorts: { value: new THREE.Color(shorts) },
    cuts: { value: cuts }, // bas du short, taille, encolure
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'attribute vec3 outfit; varying vec3 vOutfit;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOutfit = outfit;');
    shader.fragmentShader =
      'uniform vec3 jersey; uniform vec3 shorts; uniform vec3 cuts; varying vec3 vOutfit;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (vOutfit.z < 0.5) {
          if (vOutfit.x > cuts.x && vOutfit.x < cuts.y) diffuseColor.rgb = shorts;
          else if (vOutfit.x >= cuts.y && vOutfit.x < cuts.z && vOutfit.y < 0.2) diffuseColor.rgb = jersey;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'tenue';
}

function createShoe(color) {
  const shoe = new THREE.Group();
  const upper = new THREE.Mesh(new RoundedBoxGeometry(0.135, 0.11, 0.29, 3, 0.045), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  const sole = new THREE.Mesh(new RoundedBoxGeometry(0.145, 0.035, 0.3, 2, 0.015), new THREE.MeshStandardMaterial({ color: '#f4ead8', roughness: 0.8 }));
  sole.position.y = -0.055;
  upper.castShadow = true;
  shoe.add(upper, sole);
  return shoe;
}

function createRig([body, hair], { jersey, shorts, shoes, tint, band }) {
  const model = clone(body.scene);
  model.updateMatrixWorld(true);
  const bone = (name) => model.getObjectByName(name);
  const world = (b) => b.getWorldPosition(new THREE.Vector3());

  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false; // la boîte englobante ne suit pas les os
    if (mesh.material.name !== 'MI_Superhero_Male') return;
    const cuts = markOutfit(mesh, bone);
    mesh.material = mesh.material.clone();
    mesh.material.color.set(tint);
    dress(mesh.material, jersey, shorts, cuts);
  });

  // Coiffure, bandeau et chaussures accrochés aux os, placés dans la pose de repos.
  const head = bone('Head');
  const cut = hair.scene.clone(true);
  cut.traverse((m) => {
    if (!m.isMesh) return;
    m.material = m.material.clone();
    m.material.color.set('#2a1b17');
  });
  model.add(cut);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.012, 8, 28), new THREE.MeshStandardMaterial({ color: band }));
  ring.position.copy(world(head)).add(new THREE.Vector3(0, 0.108, 0.014));
  ring.rotation.x = Math.PI / 2 - 0.12;
  ring.scale.y = 1.2;
  model.add(ring);
  model.updateMatrixWorld(true);
  head.attach(cut);
  head.attach(ring);

  for (const s of ['l', 'r']) {
    const ankle = world(bone(`foot_${s}`));
    const shoe = createShoe(shoes);
    shoe.position.set(ankle.x, 0.072, ankle.z + 0.075);
    model.add(shoe);
    model.updateMatrixWorld(true);
    bone(`foot_${s}`).attach(shoe);
  }

  const bones = [];
  model.traverse((b) => b.isBone && bones.push([b, b.quaternion.clone(), b.position.clone()]));
  const footRest = Object.fromEntries(['l', 'r'].map((s) => [s, bone(`foot_${s}`).getWorldQuaternion(new THREE.Quaternion())]));
  return { model, bone, bones, footRest };
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const u = new THREE.Vector3();
const pole = new THREE.Vector3();
const joint = new THREE.Vector3();
const target = new THREE.Vector3();
const turn = new THREE.Quaternion();
const q = new THREE.Quaternion();
const parentQ = new THREE.Quaternion();

/** Tourne un os pour que son enfant pointe vers un point du monde. */
function aim(bone, child, point) {
  bone.getWorldPosition(a);
  child.getWorldPosition(b).sub(a).normalize();
  c.copy(point).sub(a).normalize();
  turn.setFromUnitVectors(b, c);
  bone.getWorldQuaternion(q).premultiply(turn);
  bone.parent.getWorldQuaternion(parentQ).invert();
  bone.quaternion.copy(parentQ.multiply(q));
  bone.updateWorldMatrix(false, true);
}

/** Cinématique inverse à deux os : épaule-coude-main ou hanche-genou-pied. */
function reach(upper, lower, end, goal, bend, short = 0) {
  upper.getWorldPosition(a);
  const l1 = lower.getWorldPosition(b).distanceTo(a);
  const l2 = end.getWorldPosition(c).distanceTo(b);
  u.copy(goal).sub(a);
  const far = u.length();
  const d = THREE.MathUtils.clamp(far - short, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.001);
  u.divideScalar(far || 1);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  pole.copy(bend).addScaledVector(u, -bend.dot(u)).normalize();
  joint.copy(a).addScaledVector(u, along).addScaledVector(pole, out);
  target.copy(a).addScaledVector(u, d);
  const tip = target.clone();
  aim(upper, lower, joint.clone());
  aim(lower, end, tip);
}

const goal = new THREE.Vector3();
const bend = new THREE.Vector3();
const rootQ = new THREE.Quaternion();

function animate(rig, root, targets, stance, moving) {
  for (const [bone, rotation, position] of rig.bones) {
    bone.quaternion.copy(rotation);
    bone.position.copy(position);
  }
  const pelvis = rig.bone('pelvis');
  root.updateMatrixWorld(true);
  // Le bassin s'abaisse en défense et en course, pour que les genoux plient.
  pelvis.getWorldPosition(a);
  a.y -= 0.035 + stance * 0.09 + moving * 0.025;
  pelvis.position.copy(pelvis.parent.worldToLocal(a));
  pelvis.updateWorldMatrix(false, true);
  root.getWorldQuaternion(rootQ);

  for (const leg of targets.legs) {
    const s = leg.side > 0 ? 'l' : 'r';
    const foot = rig.bone(`foot_${s}`);
    root.localToWorld(goal.copy(leg.foot));
    goal.y += 0.03;
    bend.set(leg.side * 0.15, 0, 1).applyQuaternion(rootQ);
    reach(rig.bone(`thigh_${s}`), rig.bone(`calf_${s}`), foot, goal, bend);
    foot.parent.getWorldQuaternion(parentQ).invert(); // semelle à plat
    foot.quaternion.copy(parentQ.multiply(q.copy(rootQ).multiply(rig.footRest[s])));
  }
  for (const arm of targets.arms) {
    const s = arm.side > 0 ? 'l' : 'r';
    goal.copy(arm.hand);
    // Une main ne traverse pas le corps (dribble entre les jambes) : elle passe devant.
    if (Math.abs(goal.x) < 0.22 && goal.y > 0.4 && goal.y < 1.5 && goal.z < 0.3) goal.z = 0.3;
    root.localToWorld(goal);
    bend.set(arm.side * 0.8, -0.5, -0.6).applyQuaternion(rootQ);
    // Le poignet s'arrête avant la cible : la paume arrive dessus.
    reach(rig.bone(`upperarm_${s}`), rig.bone(`lowerarm_${s}`), rig.bone(`hand_${s}`), goal, bend, 0.06);
  }
}

export function createCharacter({ jersey = '#ff6b4a', shorts = '#123f52', skin = '#b9774f', shoes = '#ffe9c4', tint = '#ffffff', band = '#2fb6b0' } = {}) {
  const capsules = createPlayer({ jersey, shorts, skin });
  let rig = null;
  if (new URLSearchParams(location.search).get('perso') !== 'capsules') {
    loadAssets()
      .then((loaded) => {
        rig = createRig(loaded, { jersey, shorts, shoes, tint, band });
        for (const child of capsules.root.children) child.visible = false;
        capsules.root.add(rig.model);
      })
      .catch((error) => console.warn('Personnage 3D indisponible, capsules gardées.', error));
  }

  function update(pose) {
    // Le modèle est créé à l'origine : il suit ensuite le groupe du joueur.
    capsules.update(pose);
    if (rig && capsules.root.visible) animate(rig, capsules.root, capsules.targets, pose.stance ?? 0, Math.min(1, pose.speed / 2));
  }

  return { root: capsules.root, update };
}
