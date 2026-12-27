import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURT, HOOP, RULES, SHOT } from '../src/config.js';
import { Game } from '../src/game.js';
import { createBall, stepBall } from '../src/physics.js';

const DT = 1 / 120;
const IDLE = {};

const run = (game, seconds, input = IDLE) => {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    game.step(DT, input);
    events.push(...game.events.splice(0));
  }
  return events;
};

// Tire depuis (x, z) en relâchant à la valeur de jauge voulue.
function shootFrom(x, z, charge, random = () => 0.5) {
  const game = new Game(random);
  game.start('libre');
  Object.assign(game.player, { x, z });
  game.step(DT, { shootStart: true });
  while (game.charge !== null && game.charge < charge - DT / SHOT.chargeTime - 1e-9) game.step(DT, IDLE);
  game.step(DT, { shootRelease: true });
  const events = game.events.splice(0).concat(run(game, RULES.maxFlight + 1));
  return { game, events };
}

test('un timing parfait marque depuis tout le terrain', () => {
  const failures = [];
  for (let x = -COURT.halfWidth; x <= COURT.halfWidth; x += 0.5) {
    for (let z = COURT.minZ; z <= COURT.maxZ; z += 0.4) {
      if (Math.hypot(x, z) < COURT.minHoopDistance) continue;
      const { game } = shootFrom(x, z, SHOT.sweetSpot);
      if (game.made !== 1) failures.push([x, Number(z.toFixed(1))]);
    }
  }
  assert.deepEqual(failures, []);
});

test('un timing très en avance ou en retard rate', () => {
  for (const charge of [0.3, 1]) {
    for (const [x, z] of [[0, 3], [0, 5], [4, 4], [0, 7]]) {
      assert.equal(shootFrom(x, z, charge).game.made, 0, `charge ${charge} depuis ${x},${z}`);
    }
  }
});

test('2 points à l\'intérieur de l\'arc, 3 au-delà', () => {
  assert.equal(shootFrom(0, 4, SHOT.sweetSpot).game.score, 2);
  assert.equal(shootFrom(0, 7, SHOT.sweetSpot).game.score, 3);
});

test('la planche renvoie un ballon rapide sans le laisser passer', () => {
  const ball = Object.assign(createBall(), { x: 0.4, y: 3.4, z: 2, vz: -20 });
  let hit = false;
  for (let i = 0; i < 40; i++) hit ||= stepBall(ball, DT).some((e) => e.type === 'board');
  assert.ok(hit);
  assert.ok(ball.z > HOOP.boardZ && ball.vz > 0);
});

test('l\'arceau fait rebondir et un ballon venant d\'en bas ne compte pas', () => {
  const onRim = Object.assign(createBall(), { x: HOOP.rimRadius, y: 3.6, z: 0 });
  const events = [];
  for (let i = 0; i < 60; i++) events.push(...stepBall(onRim, DT));
  assert.ok(events.some((e) => e.type === 'rim'));

  const fromBelow = Object.assign(createBall(), { x: 0, y: 2.5, z: 0, vy: 5 });
  const up = [];
  for (let i = 0; i < 40; i++) up.push(...stepBall(fromBelow, DT));
  assert.ok(!up.some((e) => e.type === 'score'));
});

test('le mode 60 s se termine, et un tir lâché avant la sirène compte', () => {
  const game = new Game(() => 0.5);
  game.start('chrono');
  run(game, RULES.roundSeconds - 0.8);
  game.step(DT, { shootStart: true });
  while (game.charge < SHOT.sweetSpot - DT) game.step(DT, IDLE);
  game.step(DT, { shootRelease: true });
  const events = run(game, 4);
  assert.equal(game.mode, 'fini');
  assert.equal(game.score, 2);
  assert.ok(events.findIndex((e) => e.type === 'buzzer') < events.findIndex((e) => e.type === 'score'));

  game.start('chrono');
  assert.equal(game.score, 0);
  assert.equal(game.timeLeft, RULES.roundSeconds);
});

test('dribble en mouvement et à la demande, puis ballon rendu après un tir', () => {
  const game = new Game(() => 0.5);
  game.start('libre');
  assert.ok(run(game, 1, { moveX: 1 }).filter((e) => e.type === 'dribble').length >= 1);
  run(game, 1);
  assert.equal(game.dribbling, false);
  assert.ok(run(game, 1, { dribble: true }).some((e) => e.type === 'dribble'));
  const { game: after } = shootFrom(3, 6, 0.3);
  assert.equal(after.ballState, 'held');
});
