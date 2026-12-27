// Interface HTML : score, chrono, jauge de tir, messages, menus.
import { RULES } from './config.js';

const BEST_KEYS = { chrono: 'sable-brulant.record', duel: 'sable-brulant.record.duel' };
const $ = (id) => document.getElementById(id);

function readBest(key) {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

export class Hud {
  constructor() {
    this.best = { chrono: readBest(BEST_KEYS.chrono), duel: readBest(BEST_KEYS.duel) };
    this.flashTimer = null;
    this.showMenu();
  }

  showMenu() {
    $('menu').hidden = false;
    $('end').hidden = true;
    $('hud').hidden = true;
    $('best').textContent = this.best.chrono;
    $('best-duel').textContent = this.best.duel;
  }

  showGame(mode) {
    $('menu').hidden = true;
    $('end').hidden = true;
    $('hud').hidden = false;
    $('timer-box').hidden = mode === 'libre';
    $('rival-box').hidden = mode !== 'duel';
    $('danger').hidden = true;
    $('score-label').textContent = mode === 'duel' ? 'Toi' : 'Score';
    $('flash').textContent = '';
  }

  showEnd(game) {
    const mode = game.lastMode;
    const duel = mode === 'duel';
    const record = game.score > this.best[mode];
    if (record) {
      this.best[mode] = game.score;
      try {
        localStorage.setItem(BEST_KEYS[mode], String(game.score));
      } catch {
        // stockage indisponible : le record reste en mémoire
      }
    }
    const margin = game.score - game.defenseScore;
    $('end').hidden = false;
    $('end-title').textContent = !duel ? 'Sirène !' : margin > 0 ? 'Victoire !' : margin < 0 ? 'Défaite' : 'Égalité';
    $('end-score').textContent = duel ? `${game.score} – ${game.defenseScore}` : game.score;
    $('end-detail').textContent = `${game.made} / ${game.attempts} tirs réussis en ${RULES.roundSeconds} s`;
    $('end-record').textContent = record ? 'Nouveau record !' : `Record : ${this.best[mode]}`;
  }

  flash(text, tone = '') {
    const el = $('flash');
    el.textContent = text;
    el.className = '';
    void el.offsetWidth; // relance l'animation
    el.className = `show ${tone}`;
  }

  handle(e) {
    if (e.type === 'rebound') this.flash('Rebond !', 'good');
    if (e.type === 'out') this.flash('Ballon sorti', 'bad');
    if (e.type === 'lost') this.flash('Rebond défensif', 'bad');
    if (e.type === 'onfire') this.flash('EN FEU ! Prochain tir ×2', 'good');
    if (e.type === 'fool') this.flash('Il a mordu !', 'good');
    if (e.type === 'block') this.flash('CONTRÉ !', 'bad');
    if (e.type === 'steal') this.flash('Intercepté !', 'bad');
    if (e.type === 'score') this.flash(`${e.double ? 'EN FEU ! ' : e.swish ? 'SWISH ! ' : 'PANIER ! '}+${e.points}`, 'good');
    if (e.type === 'miss') this.flash(e.quality === 'parfait' ? 'Raté' : `Raté — ${e.quality}`, 'bad');
    if (e.type === 'shoot' && e.quality === 'parfait') this.flash('Timing parfait', 'good');
  }

  update(game) {
    $('score').textContent = game.score;
    $('streak').textContent = game.streak > 1 ? `Série ×${game.streak}` : '';
    const seconds = Math.ceil(game.timeLeft);
    $('timer').textContent = seconds;
    $('timer').classList.toggle('urgent', seconds <= 10);

    $('rival').textContent = game.defenseScore;
    $('flame-fill').style.width = `${game.flame * 100}%`;
    $('flame').classList.toggle('full', game.flame === 1);
    $('flame-label').textContent = game.flame === 1 ? 'En feu : points ×2' : 'Flamme';
    const exposure = game.rules.duel && game.ballState === 'held' ? game.defender.exposure : 0;
    $('danger').hidden = exposure < 0.1;
    $('danger-fill').style.width = `${Math.min(1, exposure) * 100}%`;

    const meter = game.meter();
    $('meter').hidden = !meter;
    if (meter) {
      $('meter-fill').style.height = `${meter.value * 100}%`;
      const zone = $('meter-zone');
      zone.style.bottom = `${(meter.sweet - meter.half) * 100}%`;
      zone.style.height = `${meter.half * 200}%`;
    }
  }
}
