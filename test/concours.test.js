import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTEST, COURT, SHOT } from '../src/config.js';
import { Game } from '../src/game.js';
import { shotPoints } from '../src/shot.js';

const DT = 1 / 120;
const step = (game, input = {}) => {
  game.step(DT, input);
  return game.events.splice(0);
};

/** Joue un tir (jauge relâchée à `charge`) puis attend le ballon suivant. */
function shoot(game, charge = SHOT.sweetSpot) {
  const events = [...step(game, { shootStart: true })];
  while (game.charge !== null && game.charge < charge - DT / SHOT.chargeTime - 1e-9) events.push(...step(game));
  events.push(...step(game, { shootRelease: true }));
  for (let t = 0; t < 8 && game.mode === 'concours' && game.ballState !== 'held'; t += DT) events.push(...step(game));
  return events;
}

const contest = () => {
  const game = new Game(() => 0.5);
  game.start('concours');
  return game;
};

test('les 5 positions sont à 3 points et sur le terrain', () => {
  assert.equal(CONTEST.spots.length, 5);
  for (const s of CONTEST.spots) {
    assert.equal(shotPoints(s.x, s.z), 3);
    assert.ok(Math.abs(s.x) <= COURT.halfWidth && s.z >= COURT.minZ && s.z <= COURT.maxZ);
  }
});

test('un sans-faute : 30 points, 25 tirs, et le temps suffit', () => {
  const game = contest();
  const events = [];
  const spots = [];
  for (let i = 0; i < 25 && game.mode === 'concours'; i++) {
    spots.push(game.spotIndex);
    events.push(...shoot(game));
  }
  assert.deepEqual(spots, Array.from({ length: 25 }, (_, i) => Math.floor(i / 5)));
  assert.equal(game.score, 30);
  assert.equal(game.attempts, 25);
  assert.equal(game.mode, 'fini');
  assert.ok(game.timeLeft > 10, `marge : ${game.timeLeft.toFixed(1)} s`);
  assert.equal(events.filter((e) => e.type === 'score' && e.money).length, 5);
  assert.equal(events.filter((e) => e.type === 'end').length, 1);
});

test('le 5e ballon vaut 2, les autres 1, et la position avance même sur des ratés', () => {
  const game = contest();
  for (let i = 0; i < 4; i++) shoot(game, 0.2);
  assert.equal(game.score, 0);
  assert.equal(game.moneyBall, true);
  shoot(game);
  assert.equal(game.score, 2);
  assert.equal(game.spotIndex, 1);
  assert.equal(game.moneyBall, false);
  assert.ok(Math.hypot(game.player.x - CONTEST.spots[1].x, game.player.z - CONTEST.spots[1].z) < 1e-9);
});

test('pas de déplacement, pas de jauge Flamme', () => {
  const game = contest();
  const { x, z } = game.player;
  for (let i = 0; i < 60; i++) step(game, { moveX: 1, moveZ: 1, sprint: true });
  assert.deepEqual([game.player.x, game.player.z], [x, z]);
  for (let i = 0; i < 6; i++) shoot(game);
  assert.equal(game.flame, 0);
});

test('la sirène termine le concours ; les autres modes gardent leurs règles', () => {
  const game = contest();
  const events = [];
  for (let t = 0; t < CONTEST.seconds + 1; t += DT) events.push(...step(game));
  assert.equal(game.mode, 'fini');
  assert.equal(events.filter((e) => e.type === 'end').length, 1);
  game.start('chrono');
  assert.equal(game.moneyBall, false);
  assert.equal(game.spot, null);
});

test('avec la webcam, le concours dure plus longtemps', () => {
  const game = new Game();
  game.start('concours', null, { webcam: true });
  assert.equal(game.timeLeft, CONTEST.webcamSeconds);
  game.start('concours');
  assert.equal(game.timeLeft, CONTEST.seconds);
});
