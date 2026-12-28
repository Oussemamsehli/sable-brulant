import * as THREE from 'three';
import './style.css';
import { Sound } from './audio.js';
import { Game } from './game.js';
import { GESTURES } from './gestures.config.js';
import { Hud } from './hud.js';
import { KeyboardMouseInput, mergeIntents } from './input.js';
import { createCharacter } from './character.js';
import { createRacks } from './racks.js';
import { attackerPose, defenderPose } from './player.js';
import { createBallMesh, createWorld } from './scene.js';
import { createEffects } from './effects.js';
import { createScenery } from './scenery.js';
import { createCamera } from './webcam/camera.js';
import { createWorkerCamera } from './webcam/worker-camera.js';
import { WebcamControl } from './webcam/control.js';

const STEP = 1 / 120;

const canvas = document.getElementById('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (error) {
  document.getElementById('menu').innerHTML =
    "<h2>3D indisponible</h2><p>Ce navigateur n'a pas accès à WebGL. Ouvre le jeu dans Firefox ou Chrome avec l'accélération matérielle activée.</p>";
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
const { scene, net, time, setNight } = createWorld();
const scenery = createScenery(scene);
const player = createCharacter();
const rival = createCharacter({ jersey: '#3a2a78', shorts: '#e9c46a', skin: '#8d5a3b', shoes: '#1b1b2a', tint: '#b8a49c', band: '#e9c46a' });
const ball = createBallMesh();
const ballSkin = ball.children[0].material;
const ballColor = ballSkin.color.clone();
const racks = createRacks(scene);
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.45, 0.62, 32),
  new THREE.MeshBasicMaterial({ color: '#9dffd8', transparent: true, opacity: 0.9 }),
);
marker.rotation.x = -Math.PI / 2;
scene.add(player.root, rival.root, ball, marker);
const effects = createEffects(renderer, scene, camera);

const game = new Game();
const input = new KeyboardMouseInput(canvas);
const hud = new Hud();
const sound = new Sound();

const $ = (id) => document.getElementById(id);
let countdown = 0;

function showWebcam() {
  const { state, message, progress, debug } = webcam;
  const on = state === 'calibrating' || state === 'active';
  $('cam').hidden = !on;
  $('cam').className = state === 'calibrating' ? 'calibrating' : debug ? 'debug' : '';
  $('cam-message').textContent = message;
  $('cam-progress').style.width = state === 'calibrating' ? `${progress * 100}%` : '0';
  $('cam-toggle').textContent = state === 'loading' ? 'Chargement…' : on ? 'Couper la webcam' : 'Activer la webcam';
  $('cam-calibrate').hidden = $('cam-debug').hidden = !on;
  $('cam-quit').hidden = state !== 'calibrating';
  $('cam-error').hidden = !(state === 'off' && message);
  $('cam-error').textContent = state === 'off' ? message : '';
}

// Analyse dans un worker ; repli sur le fil principal s'il ne démarre pas.
// ?pose=main force l'ancien chemin, pour comparer.
async function openPoseCamera() {
  const query = new URLSearchParams(location.search);
  if (query.get('pose') !== 'main') {
    try {
      // CPU par défaut : il laisse la puce graphique au rendu.
      const delegate = query.get('delegate') === 'gpu' ? 'GPU' : 'CPU';
      return await createWorkerCamera({ fps: GESTURES.tracking.detectFps, delegate });
    } catch (error) {
      console.warn('Détection en worker indisponible', error);
    }
  }
  return createCamera();
}

const webcam = new WebcamControl({ openCamera: openPoseCamera, onChange: showWebcam });

// Chiffres à relever en mode debug (V) : cadence d'analyse et fluidité.
const frameTimes = [];
let statsAt = 0;
function showStats(now, dt) {
  frameTimes.push(dt * 1000);
  if (frameTimes.length > 240) frameTimes.shift();
  if (now - statsAt < 500) return;
  statsAt = now;
  const s = webcam.stats();
  $('cam-stats').hidden = !(webcam.debug && s);
  if (!s) return;
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const where = s.worker ? `worker ${s.delegate}` : 'fil principal';
  const ms = s.inferenceMs ? ` · ${s.inferenceMs.toFixed(0)} ms` : '';
  $('cam-stats').textContent = `${where} · ${s.rate.toFixed(0)} analyses/s${ms} · image p95 ${p95.toFixed(0)} ms · effets ${effects.high ? 'complets' : 'réduits'}`;
}

function toggleDebug() {
  webcam.debug = !webcam.debug;
  showWebcam();
}

$('cam-toggle').addEventListener('click', () => {
  document.activeElement?.blur();
  webcam.toggle();
});
$('cam-calibrate').addEventListener('click', () => {
  document.activeElement?.blur();
  webcam.calibrate();
});
$('cam-debug').addEventListener('click', toggleDebug);
$('cam-quit').addEventListener('click', () => {
  document.activeElement?.blur();
  webcam.toggle();
});

let upcoming = null; // niveau suivant proposé
let endedAt = 0;

function start(mode, level = null) {
  upcoming = null;
  sound.unlock();
  document.activeElement?.blur(); // Espace ne doit pas recliquer le bouton
  input.reset({ cancel: false });
  webcam.resetGestures();
  // Avec la webcam, le temps de retourner à sa place.
  countdown = webcam.state === 'off' ? 0 : GESTURES.startCountdown;
  game.start(mode, level, { webcam: webcam.state !== 'off' });
  setNight(Boolean(game.level?.night));
  hud.showGame(game);
}

// Entrée, ou un saut à la webcam : on enchaîne.
const restart = () => start(game.lastMode, game.level);
const proceed = () => (upcoming ? start(null, upcoming) : restart());

function toMenu() {
  countdown = 0;
  upcoming = null;
  game.toMenu();
  setNight(false);
  hud.showMenu();
}

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => start(b.dataset.mode)));
$('replay').addEventListener('click', restart);
$('next').addEventListener('click', proceed);
$('career-open').addEventListener('click', () => hud.showCareer((level) => start(null, level)));
document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', toMenu));
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  // Pendant la calibration, Échap revient au clavier sans quitter la partie.
  if (e.code === 'Escape') {
    if (webcam.state === 'calibrating') webcam.toggle();
    else toMenu();
  }
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (game.mode === 'menu' || game.mode === 'fini')) {
    if (game.mode === 'menu' && !$('career').hidden) return; // le bouton choisi
    e.preventDefault();
    if (game.mode === 'fini') proceed();
    else if ($('career').hidden) start('chrono');
  }
  if (e.code === 'KeyM') sound.muted = !sound.muted;
  if (e.code === 'KeyC') webcam.calibrate();
  if (e.code === 'KeyV') toggleDebug();
  if (e.code === 'KeyG') {
    autoQuality = false;
    setQuality(!effects.high);
    hud.flash(effects.high ? 'Effets activés' : 'Effets réduits');
  }
});

let netKick = 0;

function step(intents) {
  game.step(STEP, intents);
  for (const e of game.events.splice(0)) {
    sound.handle(e);
    hud.handle(e);
    if (e.type === 'score') {
      netKick = 1;
      scenery.cheer(e.double || e.points >= 3 ? 1 : 0.7);
      effects.confetti(rim, e.double || e.swish ? 90 : 45);
    }
    if (e.type === 'block') effects.shake(1);
    if (e.type === 'rim' || e.type === 'board') effects.shake(Math.min(0.35, e.speed / 20));
    if (e.type === 'onfire' || e.type === 'fool' || e.type === 'rebound') scenery.cheer(0.5);
    if (e.type === 'dribble' || e.type === 'floor') effects.dust({ x: game.ball.x, y: 0.05, z: game.ball.z }, 5);
    if (e.type === 'end') {
      endedAt = performance.now();
      if (game.level) upcoming = hud.showLevelEnd(game, e);
      else hud.showEnd(game);
    }
  }
}

const rim = { x: 0, y: 3.05, z: 0 };
let stride = 0;

// Effets coûteux (halo, ombres, pleine résolution) : coupés si l'ordinateur peine.
let autoQuality = true;
let slowTime = 0;
function setQuality(high) {
  effects.high = high;
  renderer.shadowMap.enabled = high;
  renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 2) : 1);
  scene.traverse((o) => o.material && [o.material].flat().forEach((m) => (m.needsUpdate = true)));
  resize();
}

const camTarget = new THREE.Vector3(0, 2, 2);
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();

function render(dt) {
  time.value += dt;
  player.update(attackerPose(game));
  rival.root.visible = game.rules.duel;
  if (game.rules.duel) rival.update(defenderPose(game));

  const b = game.ball;
  ball.position.set(b.x, b.y, b.z);
  // Le ballon doré se voit aussi en main et en vol.
  if (game.ballState === 'flight' ? game.shot.money : game.moneyBall) ballSkin.color.set('#ffd23f');
  else ballSkin.color.copy(ballColor);
  racks.update(game);
  scenery.showSideLights(!game.rules.contest);
  if (game.ballState === 'flight') {
    ball.rotation.x += b.vz * dt * 5;
    ball.rotation.z -= b.vx * dt * 5;
  }

  netKick = Math.max(0, netKick - dt * 2.2);
  const wave = Math.sin((1 - netKick) * 18) * netKick;
  net.scale.set(1 - wave * 0.15, 1 + wave * 0.45, 1 - wave * 0.15);

  // Caméra derrière le joueur, tournée vers le panier.
  const p = game.player;
  const narrow = Math.max(0, 1.4 - camera.aspect) * 4;
  // En duel, vue un peu décalée et plus haute pour voir le défenseur.
  const duel = game.rules.duel;
  camGoal.set(p.x * 0.75 + (duel ? 2.1 : 0), duel ? 4.5 : 3.6, p.z + 5.6 + narrow);
  // Le regard monte un peu pour suivre les tirs en cloche.
  const lift = game.ballState === 'flight' ? Math.max(0, b.y - 3.6) * 0.35 : 0;
  lookGoal.set(p.x * 0.35, 1.85 + lift, p.z * 0.3 - 0.2);
  // Au concours, la caméra reste derrière le tireur, dans l'axe du panier.
  if (game.rules.contest) {
    const d = Math.hypot(p.x, p.z) || 1;
    const back = 4.8 + narrow;
    // Assez haut pour passer au-dessus des guirlandes.
    camGoal.set(p.x + (p.x / d) * back, 5.3, p.z + (p.z / d) * back);
    lookGoal.set(p.x * 0.3, 0.7 + lift, p.z * 0.3);
  }
  const k = 1 - Math.exp(-dt * 5);
  camera.position.lerp(camGoal, k);
  camTarget.lerp(lookGoal, k);
  camera.lookAt(camTarget);

  if (game.ballState === 'flight' && game.shot.double) effects.flame(ball.position);
  else if (game.flame === 1 && game.ballState === 'held') effects.flame(ball.position);
  stride += p.speed * dt;
  if (stride > 0.7) {
    stride = 0;
    effects.dust({ x: p.x, y: 0.05, z: p.z }, p.speed > 4 ? 7 : 3);
  }
  marker.visible = Boolean(game.spot) && game.playing;
  if (marker.visible) {
    marker.position.set(game.spot.x, 0.02, game.spot.z);
    marker.scale.setScalar(1 + Math.sin(time.value * 5) * 0.08);
  }
  scenery.update(time.value, dt);
  effects.update(dt, camera);

  hud.update(game);
  effects.render();
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  effects.resize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
camera.position.set(0, 3.5, 10);

let last = performance.now();
let accumulator = 0;
let queued = null; // intentions en attente du prochain pas de simulation

renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  // Plus de 4 s sous 24 images par seconde : on allège.
  slowTime = dt > 1 / 24 && !document.hidden ? slowTime + dt : 0;
  if (autoQuality && effects.high && slowTime > 4) {
    autoQuality = false;
    setQuality(false);
    hud.flash('Effets réduits (G pour les remettre)');
  }
  webcam.update(now, $('cam-view'));
  showStats(now, dt);
  // Le jeu attend pendant la calibration et le compte à rebours.
  const waiting = game.playing && (webcam.state === 'calibrating' || countdown > 0);
  if (waiting && webcam.state !== 'calibrating') countdown = Math.max(0, countdown - dt);
  $('countdown').hidden = !(game.playing && countdown > 0 && webcam.state !== 'calibrating');
  $('countdown').textContent = `Recule !\n${Math.ceil(countdown)}`;
  accumulator = waiting ? 0 : accumulator + dt;
  if (waiting) game.charge = null; // pas de tir en suspens
  const fromWebcam = webcam.state === 'active' || webcam.intents.shootCancel ? webcam.read() : null;
  // Loin du clavier : un saut lance la suite.
  if (game.mode === 'fini' && fromWebcam?.jump && now - endedAt > 2500) proceed();
  const read = mergeIntents(input.read(), waiting ? null : fromWebcam);
  if (queued) {
    if (queued.shootStart) read.assist = queued.assist; // pas encore joué
    if (queued.jump) read.assist ??= queued.assist;
    for (const key of ['shootStart', 'shootRelease', 'shootCancel', 'recall', 'jump', 'move']) read[key] ||= queued[key];
  }
  queued = read;
  while (accumulator >= STEP) {
    step(queued);
    // Les événements ponctuels ne servent qu'au premier pas.
    queued = { ...queued, shootStart: false, shootRelease: false, shootCancel: false, recall: false, jump: false, move: null };
    accumulator -= STEP;
  }
  render(dt);
});

// Accès de test en développement uniquement.
if (import.meta.env.DEV) window.__game = { game, step, render, STEP, webcam };
