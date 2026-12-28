// Squelettes synthétiques et fausse caméra pour les tests (hors de test/ :
// node --test ne doit pas exécuter ce fichier).
import { POINTS } from '../src/webcam/pose.js';

export const ASPECT = 4 / 3;
export const TORSO = 0.25;
export const SHOULDER_Y = 0.4;

/** left/right : hauteur des poignets par rapport aux épaules (torses). */
export function standing({ left = -1.1, right = left, visible = 1 } = {}) {
  const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const set = (name, x, y) => (points[POINTS[name]] = { x, y, visibility: visible });
  set('shoulderA', 0.58, SHOULDER_Y);
  set('shoulderB', 0.42, SHOULDER_Y);
  set('hipA', 0.55, SHOULDER_Y + TORSO);
  set('hipB', 0.45, SHOULDER_Y + TORSO);
  set('wristA', 0.62, SHOULDER_Y - left * TORSO);
  set('wristB', 0.38, SHOULDER_Y - right * TORSO);
  return points;
}

export function fakeCamera() {
  return {
    video: { videoWidth: 640, videoHeight: 480 },
    next: undefined,
    closed: 0,
    detect() {
      return this.next;
    },
    close() {
      this.closed++;
    },
  };
}

export function fakeCanvas() {
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  return { width: 480, height: 360, getContext: () => context };
}
