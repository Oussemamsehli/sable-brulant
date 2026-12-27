import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHOT } from '../src/config.js';
import { Game } from '../src/game.js';

const DT = 1 / 120;
function shoot(game) {
  Object.assign(game.player, { x: 0, z: 5 });
  game.step(DT, { shootStart: true });
  while (game.charge < SHOT.sweetSpot - DT) game.step(DT, {});
  game.step(DT, { shootRelease: true });
  const events = [];
  for (let i = 0; i < 600; i++) {
    game.step(DT, {});
    events.push(...game.events.splice(0));
  }
  return events;
}

test('deux swishes remplissent la jauge, le tir suivant compte double puis la vide', () => {
  const game = new Game(() => 0.5);
  game.start('libre');
  shoot(game);
  shoot(game);
  assert.equal(game.flame, 1);
  assert.equal(game.score, 4);
  assert.equal(shoot(game).find((e) => e.type === 'score').points, 4);
  assert.equal(game.score, 8);
  assert.equal(game.flame, 0);
  game.flame = 1;
  game.start('libre');
  assert.equal(game.flame, 0);
});
