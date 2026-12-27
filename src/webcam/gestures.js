// Gestes -> intentions de jeu. Logique pure : points du squelette + calibration
// + seuils en entrée, intentions en sortie.
import { GESTURES } from '../gestures.config.js';
import { measure, readBody } from './pose.js';

const HANDS = ['wristA', 'wristB'];

export class GestureDetector {
  constructor(calibration, config = GESTURES) {
    this.calibration = calibration; // { x, torso }
    this.config = config;
    this.reset();
  }

  reset() {
    this.body = null; // points lissés
    this.history = [];
    this.lastTime = null;
    this.lostSince = null;
    this.direction = 0;
    this.shot = 'idle'; // idle | ready | cooldown
    this.shotSince = 0;
    this.lowest = 0;
    this.armed = [true, true];
    this.dribbleUntil = 0;
    this.dribbleHand = 0; // -1 gauche, 1 droite
    this.standing = null; // hauteur habituelle des hanches et des épaules
    this.airborne = false;
    this.jumpedAt = -Infinity;
    this.values = null; // pour le mode debug
  }

  smooth(raw, dt) {
    if (!this.body) return raw;
    const a = 1 - Math.exp(-dt / this.config.tracking.smoothing);
    const out = {};
    for (const [name, p] of Object.entries(raw)) {
      const old = this.body[name];
      out[name] = { x: old.x + (p.x - old.x) * a, y: old.y + (p.y - old.y) * a, visibility: p.visibility };
    }
    return out;
  }

  // Valeurs d'il y a environ velocityWindow secondes.
  past(time, sample) {
    const h = this.history;
    h.push({ time, ...sample });
    while (h.length > 2 && h[1].time <= time - this.config.tracking.velocityWindow) h.shift();
    return h[0];
  }

  /** time en secondes. */
  update(landmarks, time, aspect) {
    const c = this.config;
    const out = { moveX: 0, sprint: false, dribble: false, shootStart: false, shootRelease: false, shootCancel: false, jump: false };
    const dt = this.lastTime === null ? 0 : time - this.lastTime;
    this.lastTime = time;

    const raw = readBody(landmarks, aspect, c.tracking.minVisibility);
    if (!raw) {
      this.lostSince ??= time;
      this.body = null;
      this.history = [];
      this.direction = 0;
      this.standing = null;
      this.values = null;
      if (this.shot === 'ready' && time - this.lostSince >= c.tracking.lostCancel) {
        this.shot = 'idle';
        out.shootCancel = true;
      }
      return out;
    }
    this.lostSince = null;
    this.body = this.smooth(raw, dt);
    const m = measure(this.body);
    const unit = this.calibration.torso;

    // Déplacement : écart des hanches par rapport à la position neutre.
    const offset = (m.hipX - this.calibration.x) / unit;
    const size = Math.abs(offset);
    const { enter, exit, full, minSpeed, sprint } = c.move;
    if (size > enter) this.direction = Math.sign(offset);
    else if (size < exit || Math.sign(offset) !== this.direction) this.direction = 0;
    if (this.direction) {
      const t = Math.min(1, Math.max(0, (size - exit) / (full - exit)));
      out.moveX = this.direction * (minSpeed + (1 - minSpeed) * t);
      out.sprint = size > sprint;
    }

    const heights = HANDS.map((hand) => (m.shoulderY - this.body[hand].y) / unit);
    const before = this.past(time, { a: heights[0], b: heights[1], hip: m.hipY, shoulder: m.shoulderY });
    const span = time - before.time;
    const speeds = [before.a, before.b].map((h, i) => (span > 0 ? (heights[i] - h) / span : 0));
    const mean = (heights[0] + heights[1]) / 2;

    // Saut : hanches ET épaules montent vite au-dessus de leur hauteur habituelle.
    const j = c.jump;
    this.standing ??= { hip: m.hipY, shoulder: m.shoulderY };
    const rise = Math.min(this.standing.hip - m.hipY, this.standing.shoulder - m.shoulderY) / unit;
    const lift = span > 0 ? Math.min(before.hip - m.hipY, before.shoulder - m.shoulderY) / unit / span : 0;
    if (rise < j.rearm) this.airborne = false;
    if (!this.airborne && rise > j.rise && lift > j.speed && time - this.jumpedAt >= j.cooldown) {
      this.airborne = true;
      this.jumpedAt = time;
      out.jump = true;
    }
    if (!this.airborne) {
      const k = 1 - Math.exp(-dt / j.baseline);
      this.standing.hip += (m.hipY - this.standing.hip) * k;
      this.standing.shoulder += (m.shoulderY - this.standing.shoulder) * k;
    }

    // Tir : mains levées (on arme), puis poussée vers le haut.
    const s = c.shot;
    if (out.jump) {
      // Le saut lâche le ballon : il remplace la poussée.
      this.shot = 'cooldown';
      this.shotSince = time;
    } else if (this.shot === 'idle' && Math.min(...heights) > s.raiseAbove) {
      this.shot = 'ready';
      this.stillSince = null;
      this.paused = false;
      out.shootStart = true;
    } else if (this.shot === 'ready') {
      const speed = (speeds[0] + speeds[1]) / 2;
      // Tant que les mains n'ont pas marqué de pause, la montée ne compte pas.
      if (!this.paused) {
        this.stillSince = Math.abs(speed) < s.pauseSpeed ? (this.stillSince ?? time) : null;
        this.paused = this.stillSince !== null && time - this.stillSince >= s.pauseTime;
        this.lowest = mean;
      }
      this.lowest = Math.min(this.lowest, mean);
      if (mean < s.cancelBelow) {
        this.shot = 'idle';
        out.shootCancel = true;
      } else if (this.paused && mean - this.lowest >= s.pushRise && speed >= s.pushSpeed) {
        this.shot = 'cooldown';
        this.shotSince = time;
        out.shootRelease = true;
      }
    } else if (this.shot === 'cooldown' && time - this.shotSince >= s.cooldown && Math.max(...heights) < s.raiseAbove) {
      this.shot = 'idle';
    }

    // Dribble : un coup de main vers le bas.
    const d = c.dribble;
    heights.forEach((height, i) => {
      if (speeds[i] > d.rearm) this.armed[i] = true;
      if (this.shot === 'idle' && this.armed[i] && height < d.below && -speeds[i] > d.speed) {
        this.armed[i] = false;
        this.dribbleUntil = time + d.latch;
        // Image en miroir : la droite du joueur a le plus grand x.
        const shoulderX = (this.body.shoulderA.x + this.body.shoulderB.x) / 2;
        const across = (this.body[HANDS[i]].x - shoulderX) / unit;
        this.dribbleHand = Math.abs(across) > d.sideMargin ? Math.sign(across) : 0;
      }
    });
    out.dribble = time < this.dribbleUntil;
    out.hand = out.dribble ? this.dribbleHand : 0;

    this.values = { hand: this.dribbleHand, offset, heights, speeds, mean, jump: rise, rise: this.shot === 'ready' ? mean - this.lowest : 0 };
    return out;
  }
}
