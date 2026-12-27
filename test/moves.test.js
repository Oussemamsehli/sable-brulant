import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/game.js';
import { mergeIntents } from '../src/input.js';

const DT = 1 / 120;
const run = (game, seconds, input = {}) => {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    game.step(DT, input);
    events.push(...game.events.splice(0));
  }
  return events;
};

test('changement de main et entre les jambes passent le ballon de l\'autre côté', () => {
  const game = new Game(() => 0.5);
  game.start('libre');
  for (const move of ['crossover', 'legs']) {
    const hand = game.hand;
    game.step(DT, { move });
    run(game, 1);
    assert.equal(game.hand, -hand);
    assert.equal(game.move, null);
  }
});

test('dribbler de l\'autre main à la webcam change de main', () => {
  const game = new Game(() => 0.5);
  game.start('libre');
  game.step(DT, { dribble: true, hand: -1 });
  run(game, 1);
  assert.equal(game.hand, -1);
});

test('un geste près du défenseur le trompe, pas deux fois de suite', () => {
  const game = new Game(() => 0.5);
  game.start('duel');
  run(game, 0.2);
  Object.assign(game.defender, { x: 0, z: game.player.z - 1.2 });
  const x = game.defender.x;
  game.step(DT, { move: 'crossover' });
  run(game, 0.4);
  assert.ok(game.defender.x > x + 0.3, 'il part du côté de l\'ancienne main (droite)');
  run(game, 0.3);
  game.step(DT, { move: 'crossover' });
  assert.ok(!game.events.some((e) => e.type === 'fool'));
});

test('les gestes clavier passent même avec la webcam active', () => {
  assert.equal(mergeIntents({ move: 'spin' }, { moveX: 0 }).move, 'spin');
});
