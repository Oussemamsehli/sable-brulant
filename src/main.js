import * as THREE from 'three';
import './style.css';
import { Sound } from './audio.js';
import { Game } from './game.js';
import { GESTURES } from './gestures.config.js';
import { Hud } from './hud.js';
import { KeyboardMouseInput, mergeIntents } from './input.js';
import { attackerPose, createPlayer, defenderPose } from './player.js';
import { createBallMesh, createWorld } from './scene.js';
import { createCamera } from './webcam/camera.js';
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
const { scene, net, time } = createWorld();
const player = createPlayer();
const rival = createPlayer({ jersey: '#3a2a78', shorts: '#e9c46a', skin: '#8d5a3b' });
const ball = createBallMesh();
scene.add(player.root, rival.root, ball);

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

const webcam = new WebcamControl({ openCamera: createCamera, onChange: showWebcam });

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
  game.start(mode, level);
  hud.showGame(game);
}

// Entrée, ou un saut à la webcam : on enchaîne.
const restart = () => start(game.lastMode, game.level);
const proceed = () => (upcoming ? start(null, upcoming) : restart());

function toMenu() {
  countdown = 0;
  upcoming = null;
  game.toMenu();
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
    e.preventDefault();
    if (game.mode === 'fini') proceed();
    else if ($('career').hidden) start('chrono');
  }
  if (e.code === 'KeyM') sound.muted = !sound.muted;
  if (e.code === 'KeyC') webcam.calibrate();
  if (e.code === 'KeyV') toggleDebug();
});

let netKick = 0;

function step(intents) {
  game.step(STEP, intents);
  for (const e of game.events.splice(0)) {
    sound.handle(e);
    hud.handle(e);
    if (e.type === 'score') netKick = 1;
    if (e.type === 'end') {
      endedAt = performance.now();
      if (game.level) upcoming = hud.showLevelEnd(game, e);
      else hud.showEnd(game);
    }
  }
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
  const k = 1 - Math.exp(-dt * 5);
  camera.position.lerp(camGoal, k);
  camTarget.lerp(lookGoal, k);
  camera.lookAt(camTarget);

  hud.update(game);
  renderer.render(scene, camera);
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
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
  webcam.update(now, $('cam-view'));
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
