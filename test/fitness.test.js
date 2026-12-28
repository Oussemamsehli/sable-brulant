import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFINITIONS } from '../src/data/exercise-definitions.js';
import { EXERCISES } from '../src/fitness/exercises.js';
import { RepValidator } from '../src/fitness/validator.js';
import { arms, count, cycle, mix, play, pose, rest } from '../test-support/fitness.js';

const overhead = arms({ angle: 172, wide: false });
const jack = arms({ angle: 165, wide: true });
const side = arms({ angle: 90, wide: true });

test('levées : chaque aller-retour compte une fois, avec une note', () => {
  const events = play('overhead-raises', cycle(rest, overhead, 5));
  const reps = events.filter((e) => e.type === 'rep');
  assert.equal(reps.length, 5);
  assert.ok(reps.every((r) => r.quality > 0.8 && r.quality <= 1));
});

test('arm jacks : comptés par les côtés, et pas pris pour des levées', () => {
  const viaSides = [[0.4, rest], [0.4, mix(rest, side)], [0.4, mix(side, jack)], [0.3, jack], [0.4, mix(jack, side)], [0.4, mix(side, rest)], [0.4, rest]];
  assert.equal(count(play('arm-jacks', viaSides), 'rep'), 1);
  assert.equal(count(play('overhead-raises', viaSides), 'rep'), 0);
  assert.equal(count(play('arm-jacks', cycle(rest, overhead, 3)), 'rep'), 0);
});

test('une amplitude insuffisante ou un départ sans repos ne comptent pas', () => {
  const half = arms({ angle: 80, wide: false });
  assert.equal(count(play('overhead-raises', cycle(rest, half, 4)), 'rep'), 0);
  assert.equal(count(play('overhead-raises', [[0.5, overhead], [0.5, mix(overhead, rest)], [0.5, rest]]), 'rep'), 0);
});

test('trembler au sommet ne compte pas deux fois', () => {
  const nearly = arms({ angle: 150, wide: false });
  const segments = [[0.5, rest], [0.5, mix(rest, overhead)]];
  for (let i = 0; i < 6; i++) segments.push([0.12, mix(overhead, nearly)], [0.12, mix(nearly, overhead)]);
  segments.push([0.5, mix(overhead, rest)], [0.5, rest]);
  assert.equal(count(play('overhead-raises', segments), 'rep'), 1);
});

test('perte de suivi : la répétition en cours est abandonnée et signalée', () => {
  const events = play('overhead-raises', [[0.5, rest], [0.5, mix(rest, overhead)], [1, null], [0.5, mix(overhead, rest)], [0.5, rest]]);
  assert.equal(count(events, 'rep'), 0);
  assert.deepEqual(events.filter((e) => e.type === 'tracking').map((e) => e.ok), [false, true]);
});

test('les hanches ne sont pas nécessaires pour les bras, mais le sont pour les rotations', () => {
  const noHips = (frame) => cycle(rest, overhead, 2).map(([d, p]) => [d, typeof p === 'function' ? (t) => ({ ...p(t), hips: false }) : { ...p, hips: false }]);
  assert.equal(count(play('overhead-raises', noHips()), 'rep'), 2);
  const events = play('torso-twists', [[1, { ...rest, hips: false }]]);
  assert.equal(count(events, 'rep'), 0);
  assert.equal(events[0]?.ok, false);
});

test('coups de poing : alternance gauche et droite en 3D', () => {
  const guard = pose({ extension: [0.45, 0.45] });
  const left = pose({ extension: [1, 0.45] });
  const right = pose({ extension: [0.45, 1] });
  const segments = [...cycle(guard, left, 1, 0.25), ...cycle(guard, right, 1, 0.25)];
  const reps = play('punches', segments).filter((e) => e.type === 'rep');
  assert.deepEqual(reps.map((r) => r.side), ['left', 'right']);
});

test('rotations : chaque côté compté, hanches de face', () => {
  const front = pose({ twist: 0 });
  const segments = [...cycle(front, pose({ twist: 40 }), 2), ...cycle(front, pose({ twist: -40 }), 2)];
  const reps = play('torso-twists', segments).filter((e) => e.type === 'rep');
  assert.deepEqual(reps.map((r) => r.side), ['left', 'left', 'right', 'right']);
});

test('gestes du quotidien : aucune répétition', () => {
  const drink = pose({ left: { angle: 150, reach: 0.45 } });
  const walk = pose({ left: { angle: 25 }, right: { angle: 5 } });
  const scratch = pose({ right: { angle: 160, reach: 0.5 } });
  const segments = [...cycle(rest, drink, 3), ...cycle(rest, walk, 5, 0.3), ...cycle(rest, scratch, 3)];
  for (const id of ['overhead-raises', 'arm-jacks', 'punches', 'torso-twists']) assert.equal(count(play(id, segments), 'rep'), 0, id);
});

test('lever ou écarter les bras tendus ne compte pas comme un coup de poing', () => {
  assert.equal(count(play('punches', cycle(rest, overhead, 3)), 'rep'), 0);
  assert.equal(count(play('punches', cycle(rest, jack, 3)), 'rep'), 0);
});

test('exercice inconnu', () => {
  assert.throws(() => new RepValidator('pompes'), /inconnu/);
});

test('chaque exercice a une fiche complète', () => {
  assert.deepEqual(DEFINITIONS.map((d) => d.id), Object.keys(EXERCISES));
  for (const d of DEFINITIONS) {
    for (const key of ['name', 'description', 'difficulty']) assert.ok(d[key], `${d.id}.${key}`);
    assert.ok(d.goal.reps > 0 && d.instructions.length && d.safety.length, d.id);
  }
});
