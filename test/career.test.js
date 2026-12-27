import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUnlocked, LEVELS, loadProgress, saveStars, starsFor } from '../src/career.js';
import { SHOT } from '../src/config.js';
import { Game } from '../src/game.js';

const DT = 1 / 120;
const level = (id) => LEVELS.find((l) => l.id === id);

// Joueur scripté : attend, tire au bon moment, recommence.
function play(lvl, { good = true } = {}) {
  const game = new Game(() => 0.5);
  game.start(null, lvl);
  let end = null;
  let wait = 0;
  for (let i = 0; i < 40000 && !end; i++) {
    const input = {};
    if (good && game.ballState === 'held') {
      if (game.charge === null) {
        wait += DT;
        if (wait > 0.2) {
          // En duel, on écarte le défenseur : seul le comptage est testé ici.
          if (game.rules.duel) Object.assign(game.defender, { x: 7, z: 10 });
          input.shootStart = true;
          wait = 0;
        }
      } else if (game.charge >= SHOT.sweetSpot - 0.02) input.shootRelease = true;
    }
    game.step(DT, input);
    end = game.events.splice(0).find((e) => e.type === 'end');
  }
  return { game, end };
}

test('chaque niveau : un bon joueur gagne au moins une étoile, un joueur immobile aucune', () => {
  for (const lvl of LEVELS) {
    assert.ok(play(lvl).end.stars >= 1, lvl.id);
    assert.equal(play(lvl, { good: false }).end.stars, 0, lvl.id);
  }
});

test('le tour de plage te place à la position suivante', () => {
  const { game } = play(level('tour'));
  assert.ok(game.spotIndex >= 7);
});

test('la marée montante ajoute du temps et le mode libre reste à 60 s', () => {
  const game = new Game(() => 0.5);
  game.start(null, level('survie'));
  assert.equal(game.timeLeft, 20);
  game.start('chrono');
  assert.equal(game.timeLeft, 60);
  assert.equal(game.defender.skill, 1);
});

test('étoiles, déblocage et progression corrompue', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const first = LEVELS[0];
  assert.equal(starsFor(first, first.stars[1]), 2);
  assert.ok(!isUnlocked({}, 1));
  let progress = saveStars({}, first, 2, storage);
  progress = saveStars(progress, first, 1, storage);
  assert.deepEqual(loadProgress(storage), { [first.id]: 2 });
  assert.ok(isUnlocked(progress, 1));
  data.set('sable-brulant.carriere', '{oups');
  assert.deepEqual(loadProgress(storage), {});
});
