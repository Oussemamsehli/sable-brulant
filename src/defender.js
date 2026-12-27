// IA du défenseur : il se place entre l'attaquant et le panier, avec un temps
// de retard, saute sur les tirs et pique le ballon s'il reste exposé.
import { COURT, DEFENDER as D, MOVES, REBOUND } from './config.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Defender {
  constructor() {
    this.skill = 1; // niveau de l'adversaire (vitesse, réflexes, vol)
    this.reset(D.attackerStart);
  }

  reset(attacker) {
    Object.assign(this, D.start, { vx: 0, vz: 0, speed: 0, walk: 0 });
    this.time = 0;
    this.history = [{ t: 0, x: attacker.x, z: attacker.z }];
    this.idle = 0;
    this.chargeTime = 0;
    this.jumpT = null; // temps écoulé depuis le début du saut
    this.jumped = false;
    this.exposure = 0; // 0..1, à 1 le ballon est pris
    this.stun = 0; // trompé par un geste technique
    this.looseTime = 0; // depuis que le ballon est à prendre
  }

  /** Il part dans la direction (x, z) et met un instant à se reprendre. */
  fool(x, z) {
    this.stun = MOVES.stun;
    this.vx = x * MOVES.shove;
    this.vz = z * MOVES.shove;
    this.exposure = 0;
  }

  get jumpHeight() {
    return this.jumpT === null ? 0 : Math.sin((Math.PI * this.jumpT) / D.jumpTime) * D.jumpHeight;
  }

  // Position de l'attaquant telle que le défenseur la perçoit (en retard).
  seen(attacker) {
    this.history.push({ t: this.time, x: attacker.x, z: attacker.z });
    while (this.history.length > 1 && this.history[1].t <= this.time - D.reaction / this.skill) this.history.shift();
    return this.history[0];
  }

  /**
   * attacker : {x, z, speed} ; charging : l'attaquant arme un tir.
   * pace : lenteur de sa jauge (1 au clavier), pour sauter au bon moment.
   */
  step(dt, attacker, charging, pace = 1, loose = null) {
    this.time += dt;
    this.chargeTime = charging ? this.chargeTime + dt / pace : 0;
    if (!charging) this.jumped = false;
    this.idle = attacker.speed < 0.3 && !charging ? this.idle + dt : 0;
    const seen = this.seen(attacker);
    const x0 = this.x;
    const z0 = this.z;

    const gapToHim = Math.hypot(attacker.x - this.x, attacker.z - this.z);
    if (this.jumpT !== null) {
      this.jumpT += dt;
      if (this.jumpT >= D.jumpTime) this.jumpT = null;
    } else if (this.stun <= 0 && !this.jumped && this.chargeTime >= D.jumpDelay && gapToHim < D.jumpRange) {
      this.jumpT = 0;
      this.jumped = true;
    }

    const awake = this.time > D.wakeUp || attacker.speed > 0.3 || charging;
    const closing = this.chargeTime > D.reaction / this.skill;
    const gap = closing ? D.bodyDistance : D.gap - Math.min(D.creep, this.idle * D.creepRate);
    const toHoop = Math.hypot(seen.x, seen.z) || 1;
    const goalX = seen.x - (seen.x / toHoop) * gap;
    const goalZ = seen.z - (seen.z / toHoop) * gap;
    const max = (!awake ? 0 : closing ? D.closeoutSpeed / pace : D.speed) * this.skill;

    // Au rebond il lâche le joueur et court au ballon, après un temps de réaction.
    this.looseTime = loose ? this.looseTime + dt : 0;
    const top = !loose ? max : this.looseTime > REBOUND.delay ? REBOUND.speed : 0;
    let wantX = ((loose ? loose.x : goalX) - this.x) * 5;
    let wantZ = ((loose ? loose.z : goalZ) - this.z) * 5;
    const want = Math.hypot(wantX, wantZ);
    if (want > top) {
      wantX *= top / want;
      wantZ *= top / want;
    }
    // Inertie : un changement de direction le prend à contre-pied.
    if (this.stun > 0) {
      // Emporté par son élan : il ne corrige pas sa course.
      this.stun -= dt;
      wantX = this.vx;
      wantZ = this.vz;
    }
    const dvx = wantX - this.vx;
    const dvz = wantZ - this.vz;
    const dv = Math.hypot(dvx, dvz);
    const limit = D.acceleration * this.skill * dt;
    const k = dv > limit ? limit / dv : 1;
    this.vx += dvx * k;
    this.vz += dvz * k;

    this.x = clamp(this.x + this.vx * dt, -COURT.halfWidth, COURT.halfWidth);
    this.z = clamp(this.z + this.vz * dt, COURT.minZ, COURT.maxZ);
    const hoop = Math.hypot(this.x, this.z);
    if (hoop < D.minHoopDistance) {
      this.x *= D.minHoopDistance / hoop;
      this.z *= D.minHoopDistance / hoop;
    }
    this.speed = Math.hypot(this.x - x0, this.z - z0) / dt;
    this.walk += this.speed * dt;
  }

  // À quel point le défenseur est devant le tireur (-1 dans son dos, 1 face à lui).
  front(shooter) {
    const hx = -shooter.x;
    const hz = -shooter.z;
    const dx = this.x - shooter.x;
    const dz = this.z - shooter.z;
    const n = Math.hypot(hx, hz) * Math.hypot(dx, dz);
    return n ? (hx * dx + hz * dz) / n : 1;
  }

  contest(shooter) {
    const gap = Math.hypot(this.x - shooter.x, this.z - shooter.z);
    const near = clamp((D.contestRange - gap) / (D.contestRange - D.contestFull), 0, 1);
    return near * clamp(this.front(shooter) * 1.5, 0, 1);
  }

  canBlock(shooter) {
    const gap = Math.hypot(this.x - shooter.x, this.z - shooter.z);
    const inAir = this.jumpT !== null && this.jumpT > 0.05 && this.jumpT < D.jumpTime - 0.1;
    return inAir && gap <= D.blockRange && this.front(shooter) > 0.5;
  }

  /** Renvoie true quand l'interception réussit. */
  watchBall(dt, ball, dribbling, charging) {
    const reach = Math.hypot(ball.x - this.x, ball.z - this.z);
    if (!charging && this.stun <= 0 && this.jumpT === null && this.time > D.wakeUp && reach < D.stealReach) {
      this.exposure += (dt * (dribbling ? 1 : 0.5) * this.skill) / D.stealTime;
    } else {
      this.exposure = Math.max(0, this.exposure - dt * D.stealRecovery);
    }
    return this.exposure >= 1;
  }
}
