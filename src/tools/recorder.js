// Outil de développement : enregistre les points du corps (jamais l'image) pour
// régler et vérifier la validation des exercices. Ouvrir /record.html.
import { GESTURES } from '../gestures.config.js';
import { drawOverlay } from '../webcam/overlay.js';
import { createCamera } from '../webcam/camera.js';
import { createWorkerCamera } from '../webcam/worker-camera.js';
import { BEAT, PREPARE, TAKES } from './takes.js';

const $ = (id) => document.getElementById(id);
const round = (points) => points?.map((p) => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4), +(p.visibility ?? 1).toFixed(2)]) ?? null;

// Mêmes variantes que le jeu : ?delegate=gpu ou ?pose=main.
const query = new URLSearchParams(location.search);
const openPose = () =>
  query.get('pose') === 'main'
    ? createCamera()
    : createWorkerCamera({ fps: GESTURES.tracking.detectFps, delegate: query.get('delegate') === 'gpu' ? 'GPU' : 'CPU' });
const arrivals = [];
let camera = null;
let audio = null;
let index = 0;
let state = 'idle'; // idle | prepare | record | count
let since = 0;
let beats = 0;
let frames = [];

function beep(frequency) {
  const osc = audio.createOscillator();
  const volume = audio.createGain();
  osc.frequency.value = frequency;
  volume.gain.setValueAtTime(0.25, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
  osc.connect(volume).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.2);
}

function show() {
  const take = TAKES[index];
  $('start').hidden = state !== 'idle' || index >= TAKES.length;
  $('redo').hidden = $('skip').hidden = !camera || index >= TAKES.length;
  $('count').hidden = state !== 'count';
  if (!take) {
    $('title').textContent = 'Terminé, merci !';
    $('hint').textContent = 'Les prises sont dans recordings/. Tu peux fermer la page.';
    $('big').textContent = '';
    camera?.close();
    camera = null;
    return;
  }
  $('title').textContent = `${index + 1}/${TAKES.length} · ${take.name}`;
  $('hint').textContent = take.hint;
}

function begin() {
  state = 'prepare';
  since = performance.now();
  frames = [];
  beats = 0;
  $('status').textContent = '';
  show();
}

function tick(now) {
  if (!camera) return;
  requestAnimationFrame(tick);
  let landmarks;
  try {
    landmarks = camera.detect(now);
  } catch (error) {
    $('status').textContent = `La détection s’est arrêtée : ${error.message}. Recharge la page.`;
    camera.close();
    camera = null;
    return;
  }
  if (landmarks !== undefined) {
    arrivals.push(now);
    while (now - arrivals[0] > 2000) arrivals.shift();
    $('rate').textContent = `${Math.round(arrivals.length / 2)} analyses/s`;
    drawOverlay($('view'), { video: camera.video, landmarks, detector: null, debug: false, config: GESTURES });
    if (state === 'record') {
      const aspect = camera.video.videoWidth / camera.video.videoHeight;
      frames.push({ t: +(((camera.async ? camera.frameTime : now) - since) / 1000).toFixed(3), aspect: +aspect.toFixed(3), points: round(landmarks), world: round(camera.world) });
    }
  }
  const elapsed = (now - since) / 1000;
  if (state === 'prepare') {
    $('big').textContent = Math.max(1, Math.ceil(PREPARE - elapsed));
    if (elapsed >= PREPARE) {
      state = 'record';
      since = now;
      beep(880);
    }
  } else if (state === 'record') {
    const take = TAKES[index];
    if (beats < take.beats && elapsed >= 1 + beats * BEAT) {
      beats++;
      beep(520);
    }
    $('big').textContent = `${beats} / ${take.beats}`;
    if (elapsed >= 1 + take.beats * BEAT) {
      state = 'count';
      beep(880);
      $('big').textContent = 'Fini';
      $('reps').value = take.label === 'rien' ? 0 : take.beats;
      $('status').textContent = 'Corrige le nombre si besoin, puis Enregistrer (ou Entrée).';
      show();
      $('save').focus();
    }
  }
}

$('start').addEventListener('click', async () => {
  document.activeElement.blur();
  audio ??= new AudioContext();
  if (!camera) {
    $('status').textContent = 'Ouverture de la webcam…';
    try {
      camera = await openPose();
    } catch (error) {
      $('status').textContent = error.message;
      return;
    }
    requestAnimationFrame(tick);
  }
  begin();
});
$('redo').addEventListener('click', () => {
  document.activeElement.blur();
  begin();
});
$('skip').addEventListener('click', () => {
  document.activeElement.blur();
  index++;
  state = 'idle';
  show();
  if (index < TAKES.length) begin();
});
$('save').addEventListener('click', async () => {
  const { label, split } = TAKES[index];
  const response = await fetch('/__recordings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label, split, reps: Number($('reps').value), frames }),
  });
  if (!response.ok) {
    $('status').textContent = `Non enregistré : ${await response.text()}`;
    return;
  }
  index++;
  state = 'idle';
  show();
  if (index < TAKES.length) begin();
});
show();
