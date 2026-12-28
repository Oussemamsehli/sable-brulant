// Comportement actuel de WebcamControl, figé avant de le faire évoluer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WebcamControl } from '../src/webcam/control.js';
import { fakeCanvas, fakeCamera, standing } from '../test-support/pose.js';

const run = (control, camera, seconds, pose, clock) => {
  for (let i = 0; i < seconds * 30; i++) {
    clock.t += 1000 / 30;
    camera.next = pose;
    control.update(clock.t, fakeCanvas());
  }
};

async function active() {
  const camera = fakeCamera();
  const control = new WebcamControl({ openCamera: async () => camera });
  const clock = { t: 0 };
  await control.toggle();
  run(control, camera, 8, standing(), clock);
  return { control, camera, clock };
}

test('activer calibre, puis devient actif ; couper ferme la caméra et annule le tir', async () => {
  const { control, camera } = await active();
  assert.equal(control.state, 'active');
  await control.toggle();
  assert.equal(control.state, 'off');
  assert.equal(camera.closed, 1);
  assert.equal(control.read().shootCancel, true);
});

test('un événement reste disponible jusqu’à sa lecture, une seule fois', async () => {
  const { control, camera, clock } = await active();
  run(control, camera, 0.3, standing({ left: 0.4 }), clock);
  assert.equal(control.read().shootStart, true);
  assert.equal(control.read().shootStart, false);
});

test('une image déjà analysée (undefined) ne change rien', async () => {
  const { control, camera, clock } = await active();
  const before = control.landmarks;
  run(control, camera, 0.5, undefined, clock);
  assert.equal(control.landmarks, before);
  assert.equal(control.state, 'active');
});

test('si la détection plante, la webcam se coupe et le dit', async () => {
  const { control, camera, clock } = await active();
  camera.detect = () => {
    throw new Error('boom');
  };
  const warn = console.warn;
  console.warn = () => {};
  run(control, camera, 0.1, standing(), clock);
  console.warn = warn;
  assert.equal(control.state, 'off');
  assert.match(control.message, /arrêtée/);
  assert.equal(camera.closed, 1);
});

test('un échec à l’ouverture laisse le clavier et un message', async () => {
  const control = new WebcamControl({ openCamera: async () => Promise.reject(new Error('non')) });
  const warn = console.warn;
  console.warn = () => {};
  await control.toggle();
  console.warn = warn;
  assert.equal(control.state, 'off');
  assert.match(control.message, /clavier/i);
});

test('caméra asynchrone : pas de double cadence, et le temps est celui de la capture', async () => {
  const camera = Object.assign(fakeCamera(), { async: true, frameTime: 0, delegate: 'CPU' });
  const control = new WebcamControl({ openCamera: async () => camera });
  await control.toggle();
  const seen = [];
  control.calibrator.update = (_landmarks, time) => (seen.push(time), { message: '', progress: 0, result: null });
  for (const now of [1000, 1005, 1010]) {
    camera.next = standing();
    camera.frameTime = now - 80;
    control.update(now, fakeCanvas());
  }
  assert.deepEqual(seen, [0.92, 0.925, 0.93]);
  assert.equal(control.stats().worker, true);
});
