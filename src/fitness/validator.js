// Compte les répétitions : repos -> montée -> sommet -> retour au repos.
// Une répétition exige de partir du repos et d'y revenir ; une perte de suivi
// l'abandonne. La note juge l'amplitude et la régularité, jamais la vitesse.
import { FITNESS } from '../fitness.config.js';
import { EXERCISES, measureExercise } from './exercises.js';

const fresh = () => ({ phase: 'unknown', value: null, start: 0, amplitude: 0, spread: 0, last: -Infinity, durations: [] });

export class RepValidator {
  constructor(id, config = FITNESS) {
    if (!EXERCISES[id]) throw new Error(`Exercice inconnu : ${id}`);
    this.id = id;
    this.config = config;
    this.reset();
  }

  reset() {
    this.channels = new Map();
    this.count = 0;
    this.time = null;
    this.lostSince = null;
    this.tracking = true;
  }

  /** frame : { time (s), aspect, landmarks, world }. Renvoie des événements. */
  update(frame) {
    const c = this.config;
    const events = [];
    const dt = this.time === null ? 0 : frame.time - this.time;
    this.time = frame.time;

    const measured = measureExercise(this.id, frame, c.minVisibility);
    if (!measured) {
      this.lostSince ??= frame.time;
      if (this.tracking && frame.time - this.lostSince >= c.lostGrace) {
        this.tracking = false;
        for (const state of this.channels.values()) Object.assign(state, { phase: 'unknown', value: null });
        events.push({ type: 'tracking', ok: false });
      }
      return events;
    }
    this.lostSince = null;
    if (!this.tracking) {
      this.tracking = true;
      events.push({ type: 'tracking', ok: true });
    }

    const { spread = 0, ...channels } = measured;
    for (const [side, { progress, amplitude }] of Object.entries(channels)) {
      if (!this.channels.has(side)) this.channels.set(side, fresh());
      const s = this.channels.get(side);
      const a = 1 - Math.exp(-dt / c.smoothing);
      s.value = s.value === null ? progress : s.value + (progress - s.value) * a;
      this.advance(s, side, amplitude, spread, frame.time, events);
    }
    return events;
  }

  advance(s, side, amplitude, spread, time, events) {
    const c = this.config;
    const resting = s.value <= c.rest;
    const enter = (phase) => {
      s.phase = phase;
      events.push({ type: 'phase', exercise: this.id, side, phase });
    };

    if (s.phase === 'unknown') {
      if (resting) s.phase = 'rest';
      return;
    }
    if (s.phase === 'rest') {
      if (resting) return;
      Object.assign(s, { start: time, amplitude: 0, spread: 0 });
      enter('rising');
    }
    s.amplitude = Math.max(s.amplitude, amplitude);
    s.spread = Math.max(s.spread, spread);
    if (s.phase === 'rising' && s.value >= 1) enter('top');
    if (!resting) return;

    const reached = s.phase === 'top';
    enter('rest');
    const duration = time - s.start;
    const accept = EXERCISES[this.id].accept;
    if (!reached || duration < c.minDuration || duration > c.maxDuration || time - s.last < c.refractory) return;
    if (accept && !accept(s.spread)) return;
    s.last = time;
    this.count++;
    events.push({ type: 'rep', exercise: this.id, side, quality: this.quality(s, duration) });
  }

  quality(s, duration) {
    const previous = s.durations;
    const usual = previous.reduce((sum, d) => sum + d, 0) / (previous.length || 1);
    const regularity = previous.length ? Math.max(0, 1 - Math.abs(duration - usual) / usual) : 1;
    s.durations = [...previous.slice(-4), duration];
    const w = this.config.qualityWeights;
    return w.amplitude * s.amplitude + w.regularity * regularity;
  }
}
