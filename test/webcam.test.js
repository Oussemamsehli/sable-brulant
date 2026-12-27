import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/game.js';
import { GESTURES } from '../src/gestures.config.js';
import { mergeIntents } from '../src/input.js';
import { Calibrator } from '../src/webcam/calibration.js';
import { GestureDetector } from '../src/webcam/gestures.js';
import { POINTS } from '../src/webcam/pose.js';

const ASPECT = 4 / 3;
const FPS = 30;
const TORSO = 0.25;
const SHOULDER_Y = 0.4;

// Squelette synthétique. step : pas vers la droite du joueur (torses) ;
// left/right : hauteur des mains par rapport aux épaules (torses).
function body({ step = 0, left = -1.1, right = left, visible = 1, lift = 0 } = {}) {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  // Image brute : la droite du joueur est à gauche.
  const set = (name, dx, y) => (points[POINTS[name]] = { x: 0.5 - (step * TORSO) / ASPECT + dx, y: y - lift * TORSO, visibility: visible });
  set('shoulderA', 0.08, SHOULDER_Y);
  set('shoulderB', -0.08, SHOULDER_Y);
  set('hipA', 0.05, SHOULDER_Y + TORSO);
  set('hipB', -0.05, SHOULDER_Y + TORSO);
  set('wristA', 0.12, SHOULDER_Y - left * TORSO);
  set('wristB', -0.12, SHOULDER_Y - right * TORSO);
  return points;
}

const CALIBRATION = { x: 0.5 * ASPECT, torso: TORSO };

// Joue une suite de poses : [durée, pose] ; la pose peut être fonction du temps local.
function play(segments, detector = new GestureDetector(CALIBRATION)) {
  const frames = [];
  let time = detector.lastTime ?? 0;
  for (const [duration, pose] of segments) {
    for (let i = 1; i <= Math.round(duration * FPS); i++) {
      time += 1 / FPS;
      const p = typeof pose === 'function' ? pose(i / FPS / duration) : pose;
      frames.push(detector.update(p && body(p), time, ASPECT));
    }
  }
  return frames;
}
const count = (frames, key) => frames.filter((f) => f[key]).length;
const ramp = (from, to) => (t) => ({ left: from + (to - from) * t });

test('au repos, aucune intention', () => {
  const frames = play([[2, {}]]);
  for (const key of ['dribble', 'shootStart', 'shootRelease', 'shootCancel']) assert.equal(count(frames, key), 0);
  assert.ok(frames.every((f) => f.moveX === 0));
});

test('un pas à droite donne moveX positif, à gauche négatif, avec hystérésis', () => {
  assert.ok(play([[0.5, { step: 0.6 }]]).at(-1).moveX > 0);
  assert.ok(play([[0.5, { step: -0.6 }]]).at(-1).moveX < 0);
  assert.ok(play([[0.5, { step: 1.4 }]]).at(-1).sprint);
  const between = (GESTURES.move.enter + GESTURES.move.exit) / 2;
  assert.equal(play([[0.5, { step: between }]]).at(-1).moveX, 0);
  assert.ok(play([[0.5, { step: 0.6 }], [0.5, { step: between }]]).at(-1).moveX > 0);
  assert.equal(play([[0.5, { step: 0.6 }], [0.5, {}]]).at(-1).moveX, 0);
});

test('chaque coup de main vers le bas donne un dribble', () => {
  const down = [0.15, ramp(-0.3, -1.1)];
  const up = [0.3, ramp(-1.1, -0.3)];
  const frames = play([[0.5, { left: -0.3 }], down, up, down, up, down, [0.5, { left: -1.1 }]]);
  const pulses = frames.filter((f, i) => f.dribble && !frames[i - 1]?.dribble).length;
  assert.equal(pulses, 3);
});

const raiseAndPush = [[0.3, ramp(-1.1, 0.25)], [0.6, { left: 0.25 }], [0.2, ramp(0.25, 1.1)], [0.4, { left: 1.1 }]];

test('mains levées puis poussée : départ puis tir, une seule fois', () => {
  const frames = play(raiseAndPush);
  assert.equal(count(frames, 'shootStart'), 1);
  assert.equal(count(frames, 'shootRelease'), 1);
  assert.ok(frames.findIndex((f) => f.shootStart) < frames.findIndex((f) => f.shootRelease));
});

test('lever les bras d\'un seul geste ne tire pas ; les baisser annule', () => {
  const frames = play([[0.3, ramp(-1.1, 1.0)], [0.6, { left: 1.0 }], [0.3, ramp(1.0, -1.1)]]);
  assert.equal(count(frames, 'shootRelease'), 0);
  assert.equal(count(frames, 'shootCancel'), 1);
});

test('un lever de bras lent et complet ne tire pas non plus', () => {
  for (const seconds of [0.7, 1.2, 2]) {
    const frames = play([[seconds, ramp(-1.1, 1.0)], [0.5, { left: 1.0 }]]);
    assert.equal(count(frames, 'shootRelease'), 0, `montée en ${seconds} s`);
  }
});

test('corps perdu : plus de mouvement et tir annulé', () => {
  const frames = play([[0.5, { step: 0.8, left: 0.3 }], [1, null]]);
  assert.equal(frames.at(-1).moveX, 0);
  assert.equal(count(frames, 'shootCancel'), 1);
  const hidden = play([[0.5, { step: 0.8, visible: 0.1 }]]);
  assert.ok(hidden.every((f) => f.moveX === 0));
});

test('la calibration refuse les mauvaises poses puis mesure la position neutre', () => {
  const calibrator = new Calibrator();
  assert.match(calibrator.update(null, 0, ASPECT).message, /Recule/);
  assert.match(calibrator.update(body({ left: 0.5 }), 0.1, ASPECT).message, /bras/);
  let result = null;
  for (let t = 1; t < 10 && !result; t += 1 / FPS) result = calibrator.update(body(), t, ASPECT).result;
  assert.ok(Math.abs(result.torso - TORSO) < 0.01);
  assert.ok(Math.abs(result.x - 0.5 * ASPECT) < 0.01);
});

test('le geste de tir marque un panier dans le jeu', () => {
  const game = new Game(() => 0.5);
  game.start('libre');
  const detector = new GestureDetector(CALIBRATION);
  // Poussée environ 1 s après avoir armé : la zone parfaite de la webcam.
  const frames = play([[0.3, ramp(-1.1, 0.25)], [0.75, { left: 0.25 }], [0.2, ramp(0.25, 1.1)]], detector);
  const events = [];
  const none = { moveX: 0, moveZ: 0 };
  for (const frame of frames) {
    for (let i = 0; i < 4; i++) {
      const intents = i === 0 ? { ...frame, assist: GESTURES.shot } : { ...frame, shootStart: false, shootRelease: false };
      game.step(1 / 120, mergeIntents(none, intents));
      events.push(...game.events.splice(0));
    }
  }
  for (let i = 0; i < 600; i++) {
    game.step(1 / 120, none);
    events.push(...game.events.splice(0));
  }
  assert.equal(events.find((e) => e.type === 'shoot')?.quality, 'parfait');
  assert.equal(game.score, 2);
});

const jumpUp = [[0.5, {}], [0.25, (t) => ({ lift: 0.45 * t })], [0.25, (t) => ({ lift: 0.45 * (1 - t) })], [0.5, {}]];

test('un saut est détecté une seule fois ; marcher ou lever les bras ne saute pas', () => {
  assert.equal(count(play(jumpUp), 'jump'), 1);
  assert.equal(count(play([[0.5, {}], [0.5, { step: 0.8 }], ...raiseAndPush]), 'jump'), 0);
});

test('au saut, le joueur quitte le sol et lâche le ballon', () => {
  for (const mode of ['libre', 'duel']) {
    const game = new Game(() => 0.5);
    game.start(mode);
    if (mode === 'duel') game.defender.x = 6;
    game.step(1 / 120, { jump: true, assist: GESTURES.shot });
    let height = 0;
    const events = [];
    for (let i = 0; i < 700; i++) {
      game.step(1 / 120, {});
      height = Math.max(height, game.jumpHeight);
      events.push(...game.events.splice(0).map((e) => e.type));
    }
    assert.ok(height > 0.4);
    assert.equal(events.filter((e) => e === 'shoot').length, 1);
    assert.ok(events.includes('score'));
  }
});
