// Règles et état du jeu. Ne connaît ni le DOM ni Three.js : il reçoit des
// "intentions" (déplacement, dribble, tir) et émet des événements.
import { starsFor } from './career.js';
import { BALL, CONTEST, COURT, DEFENDER, DRIBBLE, FLAME, HOOP, JUMP, MOVES, PLAYER, REBOUND, RULES, SHOT } from './config.js';
import { Defender } from './defender.js';
import { createBall, stepBall } from './physics.js';
import { computeShot, hoopDistance, perfectHalfWidth, shotPoints } from './shot.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const NO_ASSIST = { chargeTime: SHOT.chargeTime, windowScale: 1 };

const MODES = {
  libre: { timed: false, duel: false },
  chrono: { timed: true, duel: false },
  duel: { timed: true, duel: true },
  concours: { timed: true, duel: false, contest: true },
};

export class Game {
  constructor(random = Math.random) {
    this.random = random;
    this.events = [];
    this.player = { x: 0, z: 5, speed: 0, walk: 0 };
    this.ball = createBall();
    this.defender = new Defender();
    this.mode = 'menu'; // menu | libre | chrono | duel | concours | fini
    this.lastMode = null; // mode de la partie en cours ou terminée
    this.rules = MODES.libre;
    this.level = null; // niveau de carrière en cours
    this.resetRound();
  }

  resetRound() {
    this.score = 0;
    this.made = 0;
    this.attempts = 0;
    this.streak = 0;
    this.timeLeft = this.level?.seconds ?? (this.rules.contest ? (this.webcam ? CONTEST.webcamSeconds : CONTEST.seconds) : RULES.roundSeconds);
    this.contestOver = false;
    this.bestStreak = 0;
    this.spotIndex = 0; // positions réussies
    this.defender.skill = this.level?.skill ?? 1;
    this.defenseScore = 0;
    this.flame = 0; // 0..1
    this.hand = 1; // 1 : main droite, -1 : main gauche
    this.clock = 0;
    this.lastFool = { type: null, at: -Infinity };
    this.events.length = 0;
    this.newPossession();
  }

  newPossession() {
    const start = this.rules.duel ? DEFENDER.attackerStart : { x: 0, z: 5 };
    Object.assign(this.player, start, { speed: 0 });
    this.defender.reset(this.player);
    this.restartIn = null; // duel : délai avant la possession suivante
    this.jumpT = null; // temps écoulé depuis le début du saut
    this.giveBall();
  }

  // Position à rejoindre dans les défis « positions ».
  get spot() {
    const spots = this.rules.contest ? CONTEST.spots : this.level?.spots;
    return spots ? spots[this.spotIndex % spots.length] : null;
  }

  // Valeur comparée aux objectifs du niveau.
  get progress() {
    const kind = this.level?.kind;
    if (kind === 'spots') return this.spotIndex;
    if (kind === 'streak') return this.bestStreak;
    if (kind === 'duel') return this.score - this.defenseScore;
    return this.score;
  }

  start(mode, level = null, { webcam = false } = {}) {
    this.webcam = webcam;
    if (level) mode = level.duel ? 'duel' : 'chrono';
    this.level = level;
    this.mode = mode;
    this.lastMode = mode;
    this.rules = MODES[mode];
    this.resetRound();
  }

  toMenu() {
    this.mode = 'menu';
    this.rules = MODES.libre;
    this.level = null;
    this.newPossession();
  }

  // Le prochain ballon (ou celui en main) est-il le ballon doré ?
  get moneyBall() {
    if (!this.rules.contest) return false;
    const thrown = this.ballState === 'flight' ? this.attempts - 1 : this.attempts;
    return thrown % CONTEST.ballsPerSpot === CONTEST.ballsPerSpot - 1;
  }

  heat(amount) {
    if (this.rules.contest) return; // pas de jauge : le barème reste fixe
    const wasFull = this.flame >= 1;
    this.flame = clamp(this.flame + amount, 0, 1);
    if (this.flame > 0.999) this.flame = 1;
    if (!wasFull && this.flame === 1) this.emit('onfire');
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  get playing() {
    return Object.hasOwn(MODES, this.mode);
  }

  giveBall() {
    this.ballState = 'held'; // held | flight | stolen
    this.charge = null;
    this.assist = NO_ASSIST;
    this.jumpShot = false; // saut en cours qui va lâcher le ballon
    this.move = null; // geste technique en cours : { type, t, from, to }
    this.moveCooldown = 0;
    this.dribblePhase = 0;
    this.dribbling = false;
    this.shot = null;
    if (this.spot) Object.assign(this.player, this.spot); // le jeu te place
    Object.assign(this.ball, { vx: 0, vy: 0, vz: 0 });
    this.placeHeldBall();
  }

  get jumpHeight() {
    return this.jumpT === null ? 0 : Math.sin((Math.PI * this.jumpT) / JUMP.duration) * JUMP.height;
  }

  // Rotation du corps pendant un pivot.
  get spinAngle() {
    return this.move?.type === 'spin' ? (2 * Math.PI * this.move.t * this.move.from) / MOVES.duration.spin : 0;
  }

  // Direction horizontale du joueur vers le panier.
  facing() {
    const d = hoopDistance(this.player.x, this.player.z) || 1;
    return { x: -this.player.x / d, z: -this.player.z / d };
  }

  releasePoint() {
    const f = this.facing();
    return { x: this.player.x + f.x * 0.15, y: PLAYER.releaseHeight + this.jumpHeight, z: this.player.z + f.z * 0.15 };
  }

  placeHeldBall() {
    const toHoop = this.facing();
    const cos = Math.cos(this.spinAngle);
    const sin = Math.sin(this.spinAngle);
    const f = { x: toHoop.x * cos - toHoop.z * sin, z: toHoop.x * sin + toHoop.z * cos };
    const side = { x: -f.z, z: f.x }; // côté droit
    const p = this.player;
    let ahead = 0.34;
    let right = 0;
    let y = 1.15;
    if (this.charge !== null) {
      // Le ballon monte vers le point de lâcher.
      const t = Math.min(1, this.charge / 0.35);
      ahead = 0.34 - 0.19 * t;
      right = 0.08 * t * this.hand;
      y = 1.15 + (PLAYER.releaseHeight - 1.15) * t;
    } else if (this.move) {
      const { type, t, from, to } = this.move;
      const s = Math.min(1, t / MOVES.duration[type]);
      const ease = s * s * (3 - 2 * s);
      right = 0.42 * (from + (to - from) * ease);
      y = BALL.radius + 0.6 * Math.abs(1 - 2 * s); // un rebond bas
      if (type === 'crossover') ahead = 0.48; // passe devant : exposé
      else if (type === 'legs') ahead = 0.42 * Math.abs(1 - 2 * s); // passe sous le corps
      else {
        ahead = 0.1;
        y = 0.9;
      }
    } else if (this.dribbling) {
      const s = this.dribblePhase; // 0 = main, 0.5 = sol
      const h = Math.abs(1 - 2 * s);
      ahead = 0.32;
      right = 0.42 * this.hand;
      y = BALL.radius + (1.0 - BALL.radius) * (1 - (1 - h) ** 2);
    }
    this.ball.x = p.x + f.x * ahead + side.x * right;
    this.ball.z = p.z + f.z * ahead + side.z * right;
    this.ball.y = y + this.jumpHeight;
  }

  /** input : { moveX, moveZ, sprint, dribble, shootStart, shootRelease, shootCancel, recall } */
  step(dt, input) {
    if (!this.playing) return;
    this.clock += dt;
    this.movePlayer(dt, input);
    if (this.jumpT !== null) {
      this.jumpT += dt;
      if (this.jumpT >= JUMP.duration) this.jumpT = null;
    }
    const jumps = input.jump && this.jumpT === null;
    if (jumps) this.jumpT = 0;
    if (this.rules.duel) this.stepDefender(dt);

    if (this.rules.timed && this.timeLeft > 0) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft === 0) {
        this.charge = null;
        this.emit('buzzer');
      }
    }

    if (this.ballState === 'held') this.stepHeld(dt, input, jumps);
    else if (this.ballState === 'flight') this.stepFlight(dt, input);
    else this.placeStolenBall();

    if (this.rules.duel) this.stepPossession(dt);

    // Le tir lâché avant la sirène compte : on attend qu'il soit joué.
    const timeUp = this.rules.timed && this.timeLeft === 0 && !(this.shot && !this.shot.done);
    if (timeUp || this.contestOver) {
      this.mode = 'fini';
      const value = this.progress;
      this.emit('end', { value, stars: this.level ? starsFor(this.level, value) : 0 });
    }
  }

  movePlayer(dt, input) {
    const p = this.player;
    let { moveX = 0, moveZ = 0 } = input;
    if (this.rules.contest) moveX = moveZ = 0; // au concours, le jeu te place
    // Sauter pour le rebond rapproche du ballon (la webcam ne permet pas d'avancer).
    const lunging = this.loose && this.jumpT !== null && input.lunge !== false;
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }
    // Pieds fixes pendant la préparation du tir.
    const max = this.charge !== null ? 0 : input.sprint ? PLAYER.sprintSpeed : PLAYER.speed;
    const x0 = p.x;
    const z0 = p.z;
    p.x = clamp(p.x + moveX * max * dt, -COURT.halfWidth, COURT.halfWidth);
    p.z = clamp(p.z + moveZ * max * dt, COURT.minZ, COURT.maxZ);
    const d = hoopDistance(p.x, p.z);
    if (d < COURT.minHoopDistance) {
      p.x *= COURT.minHoopDistance / d;
      p.z *= COURT.minHoopDistance / d;
    }
    if (lunging) {
      const dx = this.ball.x - p.x;
      const dz = this.ball.z - p.z;
      const gap = Math.hypot(dx, dz);
      const reach = Math.min(gap, REBOUND.lunge * dt);
      if (gap > 0) {
        p.x = clamp(p.x + (dx / gap) * reach, -COURT.halfWidth, COURT.halfWidth);
        p.z = clamp(p.z + (dz / gap) * reach, COURT.minZ, COURT.maxZ);
      }
    }
    p.speed = Math.hypot(p.x - x0, p.z - z0) / dt;
    p.walk += p.speed * dt;
  }

  // Ballon raté que les deux peuvent aller chercher.
  get loose() {
    return this.ballState === 'flight' && this.shot.loose;
  }

  stepDefender(dt) {
    const d = this.defender;
    const p = this.player;
    d.step(dt, p, this.charge !== null, this.assist.chargeTime / SHOT.chargeTime, this.loose ? this.ball : null);
    // Le défenseur tient sa position : c'est l'attaquant qui est repoussé.
    const dx = p.x - d.x;
    const dz = p.z - d.z;
    const gap = Math.hypot(dx, dz);
    if (!this.loose && gap > 0 && gap < DEFENDER.bodyDistance) {
      p.x = clamp(d.x + (dx / gap) * DEFENDER.bodyDistance, -COURT.halfWidth, COURT.halfWidth);
      p.z = clamp(d.z + (dz / gap) * DEFENDER.bodyDistance, COURT.minZ, COURT.maxZ);
    }
  }

  stepPossession(dt) {
    if (this.restartIn === null) return;
    this.restartIn -= dt;
    if (this.restartIn <= 0 && this.timeLeft > 0) this.newPossession();
  }

  defenseStop(type) {
    this.defenseScore += DEFENDER.stopPoints;
    this.streak = 0;
    this.flame = 0;
    this.restartIn = DEFENDER.resetDelay;
    this.emit(type, { points: DEFENDER.stopPoints });
  }

  placeStolenBall() {
    const d = this.defender;
    Object.assign(this.ball, { x: d.x, y: 1.15, z: d.z + 0.34 });
  }

  // Saut avec le ballon : on garde le timing de la jauge si elle est lancée.
  startJumpShot(input) {
    this.endMove();
    this.assist = input.assist ?? this.assist;
    if (this.charge === null || this.charge < JUMP.minCharge) {
      this.charge = SHOT.sweetSpot + (this.random() * 2 - 1) * JUMP.spread;
    }
    this.jumpShot = true;
    this.dribbling = false;
  }

  startMove(type) {
    const from = this.hand;
    this.move = { type, t: 0, from, to: type === 'spin' ? from : -from };
    this.dribbling = true;
    this.dribblePhase = 0;
    this.emit('move', { move: type });
    if (this.rules.duel) this.tryFool(type, from);
  }

  // Le défenseur mord s'il est proche et ne vient pas de voir le même geste.
  tryFool(type, from) {
    const d = this.defender;
    const gap = Math.hypot(d.x - this.player.x, d.z - this.player.z);
    const recent = this.clock - this.lastFool.at < MOVES.foolCooldown;
    if (gap > MOVES.foolRange || recent || type === this.lastFool.type) return;
    const f = this.facing();
    d.fool(-f.z * from, f.x * from); // emporté du côté où était le ballon
    this.lastFool = { type, at: this.clock };
    this.emit('fool', { move: type });
    this.heat(FLAME.fool);
  }

  endMove() {
    if (!this.move) return;
    this.hand = this.move.to;
    this.move = null;
    this.moveCooldown = MOVES.cooldown;
    this.dribbling = false;
    this.dribblePhase = 0;
  }

  // Renvoie true tant qu'un geste est en cours.
  stepMove(dt, input) {
    this.moveCooldown = Math.max(0, this.moveCooldown - dt);
    if (!this.move && this.moveCooldown === 0) {
      // Dribbler de l'autre main (webcam) fait un changement de main.
      const switches = input.dribble && input.hand && input.hand !== this.hand;
      const type = input.move ?? (switches ? 'crossover' : null);
      if (type) this.startMove(type);
    }
    if (!this.move) return false;
    const half = MOVES.duration[this.move.type] / 2;
    const before = this.move.t;
    this.move.t += dt;
    if (before < half && this.move.t >= half) this.emit('dribble');
    if (this.move.t >= half * 2) this.endMove();
    return true;
  }

  stepHeld(dt, input, jumps) {
    if (jumps && this.timeLeft > 0) this.startJumpShot(input);
    if (this.jumpShot) {
      this.placeHeldBall();
      if (this.jumpT === null || this.jumpT >= JUMP.releaseAt) this.shoot();
      return;
    }
    if (input.shootStart && this.charge === null && this.timeLeft > 0) {
      this.endMove();
      this.charge = 0;
      this.dribbling = false;
      // Le tir à la webcam demande une jauge plus lente et plus tolérante.
      this.assist = input.assist ?? NO_ASSIST;
    }
    if (input.shootCancel) this.charge = null;

    if (this.charge !== null) {
      this.charge = Math.min(1, this.charge + dt / (this.assist.chargeTime * (this.level?.gauge ?? 1)));
      if (input.shootRelease || this.charge >= 1) {
        this.shoot();
        return;
      }
    } else if (this.stepMove(dt, input)) {
      // le geste technique pilote le ballon
    } else {
      // Dribble : automatique en mouvement, ou à la demande sur place.
      const wants = input.dribble || this.player.speed > 0.2;
      if (wants && !this.dribbling) {
        this.dribbling = true;
        this.dribblePhase = 0;
      }
      if (this.dribbling) {
        const before = this.dribblePhase;
        this.dribblePhase += dt / DRIBBLE.period;
        if (before < 0.5 && this.dribblePhase >= 0.5) this.emit('dribble');
        if (this.dribblePhase >= 1) {
          if (wants) this.dribblePhase -= 1;
          else {
            this.dribbling = false;
            this.dribblePhase = 0;
          }
        }
      }
    }
    this.placeHeldBall();

    if (this.rules.duel && this.timeLeft > 0 && this.defender.watchBall(dt, this.ball, this.dribbling, this.charge !== null)) {
      this.ballState = 'stolen';
      this.charge = null;
      this.dribbling = false;
      this.placeStolenBall();
      this.defenseStop('steal');
    }
  }

  // 1 : tir ouvert ; moins quand le défenseur gêne.
  window() {
    return this.rules.duel ? 1 - DEFENDER.contestShrink * this.defender.contest(this.player) : 1;
  }

  shoot() {
    const from = this.releasePoint();
    const blocked = this.rules.duel && this.defender.canBlock(this.player);
    const window = this.window();
    const wobble = (1 - window) * DEFENDER.contestWobble;
    const result = computeShot(from, this.charge, this.random, window * this.assist.windowScale, wobble);
    Object.assign(this.ball, from, { vx: result.vx, vy: result.vy, vz: result.vz });
    this.shot = {
      points: this.rules.contest ? (this.moneyBall ? CONTEST.moneyPoints : 1) : shotPoints(this.player.x, this.player.z),
      money: this.moneyBall,
      doneFor: 0,
      quality: result.quality,
      scored: false,
      done: false,
      touched: false,
      loose: false,
      double: this.flame === 1,
      from: { x: this.player.x, z: this.player.z },
      age: 0,
      floorAge: null,
    };
    this.attempts++;
    this.ballState = 'flight';
    this.charge = null;
    if (blocked) {
      // Tir déjà joué : le ballon rabattu ne peut plus marquer.
      this.shot.done = true;
      Object.assign(this.ball, { vx: -this.ball.vx * 0.5, vy: 1.5, vz: Math.abs(this.ball.vz) * 0.5 + 1.5 });
      this.defenseStop('block');
    } else {
      this.emit('shoot', { quality: result.quality });
    }
  }

  stepFlight(dt, input) {
    const shot = this.shot;
    shot.age += dt;
    for (const e of stepBall(this.ball, dt)) {
      if (e.type === 'score') {
        if (shot.scored || shot.done) continue;
        shot.scored = true;
        shot.done = true;
        const points = shot.points * (shot.double ? FLAME.multiplier : 1);
        this.score += points;
        this.made++;
        this.streak++;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        const spot = this.spot;
        if (this.level && spot && Math.hypot(shot.from.x - spot.x, shot.from.z - spot.z) < 1.2) this.spotIndex++;
        if (this.level?.bonus && this.timeLeft > 0) this.timeLeft += this.level.bonus;
        if (this.rules.duel) this.restartIn = DEFENDER.resetDelay;
        this.emit('score', { points, swish: !shot.touched, double: shot.double, money: shot.money });
        // Un tir doublé consomme la jauge.
        if (shot.double) this.flame = 0;
        else this.heat(FLAME.basket + (shot.touched ? 0 : FLAME.swish));
        continue;
      }
      if (e.type === 'rim' || e.type === 'board') shot.touched = true;
      if (e.type === 'floor') {
        if (!shot.done) this.miss();
        if (shot.floorAge === null) shot.floorAge = 0;
      }
      this.emit(e.type, { speed: e.speed });
    }
    // Raté dès que le ballon redescend nettement sous l'arceau.
    if (!shot.done && this.ball.vy < 0 && this.ball.y < REBOUND.missBelow) this.miss();
    if (shot.floorAge !== null) shot.floorAge += dt;
    if (shot.age > RULES.maxFlight && !shot.done) this.miss(); // coincé sur la planche

    if (this.rules.contest) {
      this.stepContest(dt);
      return;
    }

    if (this.rules.duel) {
      if (shot.loose) this.contestRebound();
      return;
    }

    const near =
      Math.hypot(this.ball.x - this.player.x, this.ball.z - this.player.z) < PLAYER.pickupRadius &&
      this.ball.y < PLAYER.pickupMaxHeight;
    const returned = shot.floorAge !== null && shot.floorAge >= RULES.autoReturnDelay;
    const canLeave = shot.done;
    if (canLeave && (returned || (near && shot.age > 0.5) || input.recall || shot.age > RULES.maxFlight)) {
      this.giveBall();
    }
  }

  // Concours : ballon suivant, position suivante, fin après le 25e tir.
  stepContest(dt) {
    const shot = this.shot;
    if (!shot.done) return;
    shot.doneFor += dt;
    const total = CONTEST.spots.length * CONTEST.ballsPerSpot;
    if (this.attempts >= total) {
      if (shot.doneFor >= CONTEST.endDelay) this.contestOver = true;
    } else if (shot.doneFor >= CONTEST.nextBallDelay && this.timeLeft > 0) {
      const spot = Math.floor(this.attempts / CONTEST.ballsPerSpot);
      this.spotIndex = spot; // le bandeau du haut l'annonce, sans masquer le résultat
      this.giveBall();
    }
  }

  contestRebound() {
    const { ball, player, defender } = this;
    if (this.shot.age < 0.5 || this.timeLeft === 0) return;
    // Passé derrière la planche, le ballon est hors jeu : on ne fait pas attendre.
    if (ball.z < HOOP.boardZ - 0.3 && ball.y < 1.5) {
      this.shot.loose = false;
      this.restartIn = 1;
      this.emit('out');
      return;
    }
    const reach = (actor) => Math.hypot(ball.x - actor.x, ball.z - actor.z);
    if (reach(player) < REBOUND.grabRadius && ball.y < REBOUND.grabHeight + this.jumpHeight) {
      this.restartIn = null;
      defender.stun = MOVES.stun; // un instant avant qu'il se replace
      defender.exposure = 0;
      this.giveBall();
      this.emit('rebound');
      this.heat(FLAME.rebound);
    } else if (defender.looseTime > REBOUND.delay && reach(defender) < REBOUND.defenderRadius && ball.y < REBOUND.defenderHeight) {
      this.shot.loose = false;
      this.ballState = 'stolen';
      this.restartIn = DEFENDER.resetDelay;
      this.placeStolenBall();
      this.emit('lost');
    }
  }

  miss() {
    this.shot.done = true;
    this.streak = 0;
    this.flame = this.shot.double ? 0 : Math.max(0, this.flame - FLAME.miss);
    if (this.rules.duel) {
      this.shot.loose = true;
      this.restartIn = REBOUND.timeout;
    }
    this.emit('miss', { quality: this.shot.quality });
  }

  meter() {
    if (this.charge === null || this.jumpShot) return null;
    const half = perfectHalfWidth(hoopDistance(this.player.x, this.player.z)) * this.window() * this.assist.windowScale;
    return { value: this.charge, sweet: SHOT.sweetSpot, half };
  }
}
