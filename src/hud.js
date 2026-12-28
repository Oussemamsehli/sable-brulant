// Interface HTML : score, chrono, jauge de tir, messages, menus.
import { CONTEST } from './config.js';
import { UNITS, isUnlocked, LEVELS, loadProgress, nextLevel, saveStars } from './career.js';

const BEST_KEYS = { chrono: 'sable-brulant.record', duel: 'sable-brulant.record.duel', concours: 'sable-brulant.record.concours' };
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
    this.best = Object.fromEntries(Object.entries(BEST_KEYS).map(([mode, key]) => [mode, readBest(key)]));
    this.progress = loadProgress(globalThis.localStorage);
    this.showMenu();
  }

  showMenu() {
    $('menu').hidden = false;
    $('end').hidden = true;
    $('career').hidden = true;
    $('hud').hidden = true;
    $('best').textContent = this.best.chrono;
    $('best-duel').textContent = this.best.duel;
    $('best-contest').textContent = this.best.concours;
  }

  showCareer(onPick) {
    $('menu').hidden = true;
    $('career').hidden = false;
    $('levels').replaceChildren(
      ...LEVELS.map((level, index) => {
        const button = document.createElement('button');
        const open = isUnlocked(this.progress, index);
        const got = this.progress[level.id] ?? 0;
        button.className = 'level';
        button.disabled = !open;
        button.innerHTML = `<b>${index + 1}. ${level.name}</b><small>${open ? level.text : 'Réussis le niveau précédent'}</small><i>${'★'.repeat(got)}${'☆'.repeat(3 - got)}</i>`;
        button.addEventListener('click', () => onPick(level));
        return button;
      }),
    );
  }

  showGame(game) {
    $('menu').hidden = true;
    $('end').hidden = true;
    $('career').hidden = true;
    $('hud').hidden = false;
    $('timer-box').hidden = !game.rules.timed;
    $('rival-box').hidden = !game.rules.duel;
    $('danger').hidden = true;
    $('score-label').textContent = game.rules.duel ? 'Toi' : 'Score';
    $('goal').hidden = !(game.level || game.rules.contest);
    $('goal').classList.remove('done');
    $('flame').hidden = Boolean(game.rules.contest);
    $('flash').textContent = '';
    if (game.level) this.flash(game.level.name, 'good');
  }

  // Écran de fin d'un niveau ; renvoie le niveau suivant s'il est ouvert.
  showLevelEnd(game, { value, stars }) {
    const level = game.level;
    this.progress = saveStars(this.progress, level, stars, globalThis.localStorage);
    const next = this.progress[level.id] ? nextLevel(level) : null;
    $('end').hidden = false;
    $('end-title').textContent = stars ? (nextLevel(level) ? 'Niveau réussi !' : 'Champion de la plage !') : 'Raté…';
    $('end-score').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('end-detail').textContent = `${value} ${UNITS[level.kind]} · objectif ${level.stars.join(' / ')}`;
    $('end-record').textContent = next ? `À suivre : ${next.name}` : '';
    $('next').hidden = !(stars && next);
    return stars ? next : null;
  }

  showEnd(game) {
    $('next').hidden = true;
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
    $('end-title').textContent = !duel ? (mode === 'concours' ? 'Concours terminé !' : 'Sirène !') : margin > 0 ? 'Victoire !' : margin < 0 ? 'Défaite' : 'Égalité';
    $('end-score').textContent = duel ? `${game.score} – ${game.defenseScore}` : game.score;
    const most = CONTEST.spots.length * (CONTEST.ballsPerSpot - 1 + CONTEST.moneyPoints);
    if (mode === 'concours') $('end-score').textContent = `${game.score} / ${most}`;
    $('end-detail').textContent = `${game.made} / ${game.attempts} tirs réussis`;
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
    if (e.type === 'score') {
      const call = e.double ? 'EN FEU ! ' : e.money ? 'BALLON DORÉ ! ' : e.swish ? 'SWISH ! ' : 'PANIER ! ';
      this.flash(`${call}+${e.points}`, 'good');
    }
    if (e.type === 'spot') this.flash(`Position ${e.number} / ${CONTEST.spots.length}`);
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
    if (game.rules.contest) {
      const thrown = game.ballState === 'flight' ? game.attempts - 1 : game.attempts;
      const ballNumber = (thrown % CONTEST.ballsPerSpot) + 1;
      $('goal').textContent = `Position ${game.spotIndex + 1} / ${CONTEST.spots.length} · Ballon ${ballNumber} / ${CONTEST.ballsPerSpot}${game.moneyBall ? ' · DORÉ ×2' : ''}`;
    }
    const level = game.level;
    if (level) {
      const target = level.stars.find((t) => game.progress < t) ?? level.stars[2];
      $('goal').textContent = `${level.name} : ${game.progress} / ${target} ${UNITS[level.kind]}`;
      $('goal').classList.toggle('done', game.progress >= level.stars[0]);
    }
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
