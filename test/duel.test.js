import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURT, DEFENDER, RULES, SHOT } from '../src/config.js';
import { Game } from '../src/game.js';

const DT = 1 / 120;

const duel = () => {
  const game = new Game(() => 0.5);
  game.start('duel');
  return game;
};
const run = (game, seconds, input = {}) => {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    game.step(DT, input);
    events.push(...game.events.splice(0).map((e) => e.type));
  }
  return events;
};
const shoot = (game) => {
  game.step(DT, { shootStart: true });
  while (game.charge !== null && game.charge < SHOT.sweetSpot - DT) game.step(DT, {});
  game.step(DT, { shootRelease: true });
};

test('un tir ouvert au bon timing marque', () => {
  const game = duel();
  game.defender.x = 6; // hors du coup
  shoot(game);
  const events = game.events.map((e) => e.type).concat(run(game, 2.5));
  assert.ok(events.includes('score'));
  assert.equal(game.defenseScore, 0);
});

test('un tir face au défenseur collé est contré et ne marque jamais', () => {
  const game = duel();
  run(game, 0.5);
  Object.assign(game.defender, { x: game.player.x, z: game.player.z - 0.75 });
  shoot(game);
  const events = game.events.map((e) => e.type).concat(run(game, 4));
  assert.ok(events.includes('block'));
  assert.ok(!events.includes('score'));
  assert.equal(game.score, 0);
  assert.equal(game.defenseScore, DEFENDER.stopPoints);
});

test('rester planté finit en interception, puis la possession repart', () => {
  const game = duel();
  const events = run(game, 8, { dribble: true });
  assert.ok(events.includes('steal'));
  run(game, DEFENDER.resetDelay + 0.1);
  assert.equal(game.ballState, 'held');
});

test('le défenseur reste dans le terrain et hors du poteau', () => {
  const game = duel();
  const moves = [[1, 0], [0, -1], [-1, 0], [0, 1], [1, -1], [-1, 1]];
  for (let i = 0; i < 40; i++) {
    const [moveX, moveZ] = moves[i % moves.length];
    for (let t = 0; t < 1.3; t += DT) {
      game.step(DT, { moveX, moveZ, sprint: true });
      const d = game.defender;
      assert.ok(Math.abs(d.x) <= COURT.halfWidth && d.z >= COURT.minZ && d.z <= COURT.maxZ);
      assert.ok(Math.hypot(d.x, d.z) >= DEFENDER.minHoopDistance - 1e-6);
    }
    game.events.length = 0;
    if (game.mode !== 'duel') break;
  }
});

test('le duel se termine et repart de zéro ; les autres modes ignorent le défenseur', () => {
  const game = duel();
  run(game, RULES.roundSeconds + 6, { dribble: true });
  assert.equal(game.mode, 'fini');
  assert.ok(game.defenseScore > 0);
  game.start(game.lastMode);
  assert.equal(game.mode, 'duel');
  assert.equal(game.defenseScore, 0);
  assert.equal(game.defender.z, DEFENDER.start.z);
  game.start('libre');
  assert.ok(!run(game, 10, { dribble: true }).includes('steal'));
});
