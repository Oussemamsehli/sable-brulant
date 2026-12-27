import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/game.js';

const DT = 1 / 120;
// Tir volontairement court, défenseur écarté.
function brick() {
  const game = new Game(() => 0.5);
  game.start('duel');
  game.defender.x = 6;
  game.step(DT, { shootStart: true });
  for (let i = 0; i < 30; i++) game.step(DT, {});
  game.step(DT, { shootRelease: true });
  const events = [];
  const tick = (input = {}) => {
    game.step(DT, input);
    events.push(...game.events.splice(0).map((e) => e.type));
  };
  for (let i = 0; i < 600 && !game.loose; i++) tick();
  return { game, events, tick };
}
// Court vers le ballon.
const chase = (game) => ({
  moveX: Math.sign(game.ball.x - game.player.x) * (Math.abs(game.ball.x - game.player.x) > 0.1),
  moveZ: Math.sign(game.ball.z - game.player.z) * (Math.abs(game.ball.z - game.player.z) > 0.1),
  sprint: true,
});

test('un tir raté donne un ballon à prendre, que le tireur peut récupérer', () => {
  const { game, events, tick } = brick();
  assert.ok(game.loose);
  for (let i = 0; i < 480 && game.loose; i++) {
    Object.assign(game.defender, { x: 7, z: 10 });
    tick(chase(game));
  }
  assert.ok(events.includes('rebound'));
  assert.equal(game.ballState, 'held');
});

test('si on reste planté, le défenseur prend le rebond et la possession repart', () => {
  const { game, events, tick } = brick();
  for (let i = 0; i < 720; i++) tick();
  assert.equal(events.filter((e) => e === 'rebound').length, 0);
  assert.equal(game.ballState, 'held');
  assert.equal(game.defenseScore, 0);
});
