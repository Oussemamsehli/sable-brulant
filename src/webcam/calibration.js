// Calibration : le joueur se tient droit, bras baissés ; on retient sa position
// neutre et la taille de son torse.
import { GESTURES } from '../gestures.config.js';
import { measure, readBody } from './pose.js';

export class Calibrator {
  constructor(config = GESTURES) {
    this.config = config;
    this.reset();
  }

  reset() {
    this.since = null; // début de la période valide
    this.samples = [];
  }

  /** Renvoie { message, progress, result } ; result est non nul quand c'est fini. */
  update(landmarks, time, aspect) {
    const { calibration: c, tracking } = this.config;
    const fail = (message) => {
      this.reset();
      return { message, progress: 0, result: null };
    };
    const body = readBody(landmarks, aspect, tracking.minVisibility);
    if (!body) return fail('Recule : épaules, mains et hanches doivent être visibles.');
    const m = measure(body);
    if (m.torso < c.minTorso) return fail('Approche-toi un peu.');
    if (m.hipX < c.sideMargin * aspect || m.hipX > (1 - c.sideMargin) * aspect) {
      return fail('Place-toi au centre de l’image.');
    }
    if (Math.max(m.shoulderY - body.wristA.y, m.shoulderY - body.wristB.y) > -c.armsDownMargin) return fail('Baisse les bras.');

    this.since ??= time;
    const elapsed = time - this.since;
    if (elapsed < c.countdown) {
      return { message: `En place… ${Math.ceil(c.countdown - elapsed)}`, progress: 0, result: null };
    }
    this.samples.push(m);
    const xs = this.samples.map((s) => s.hipX);
    if (Math.max(...xs) - Math.min(...xs) > c.maxDrift * m.torso) return fail('Reste immobile.');

    const progress = Math.min(1, (elapsed - c.countdown) / c.hold);
    if (progress < 1) return { message: 'Ne bouge plus…', progress, result: null };
    const mean = (key) => this.samples.reduce((sum, s) => sum + s[key], 0) / this.samples.length;
    return { message: 'Calibré !', progress: 1, result: { x: mean('hipX'), torso: mean('torso') } };
  }
}
