// Source clavier/souris. Elle produit des intentions de jeu ; à l'étape 3, la
// webcam sera une seconde source produisant les mêmes intentions, et le clavier
// restera en secours.

export class KeyboardMouseInput {
  constructor(target) {
    this.keys = new Set();
    this.mouseDribble = false;
    this.pending = { shootStart: false, shootRelease: false, shootCancel: false, recall: false, move: null };
    this.shootSource = null; // 'Space' ou 'mouse'

    // event.code désigne la position physique : ZQSD sur AZERTY = WASD.
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.startShot('Space');
      if (e.code === 'KeyR') this.pending.recall = true;
      // Sur AZERTY : E, A et X.
      if (e.code === 'KeyE') this.pending.move = 'crossover';
      if (e.code === 'KeyQ') this.pending.move = 'legs';
      if (e.code === 'KeyX') this.pending.move = 'spin';
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') this.endShot('Space');
    });
    target.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.startShot('mouse');
      if (e.button === 2) this.mouseDribble = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.endShot('mouse');
      if (e.button === 2) this.mouseDribble = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.reset());
  }

  startShot(source) {
    if (this.shootSource) return;
    this.shootSource = source;
    this.pending.shootStart = true;
  }

  endShot(source) {
    if (this.shootSource !== source) return;
    this.shootSource = null;
    this.pending.shootRelease = true;
  }

  reset({ cancel = true } = {}) {
    this.keys.clear();
    this.mouseDribble = false;
    this.shootSource = null;
    this.pending = { shootStart: false, shootRelease: false, shootCancel: cancel, recall: false, move: null };
  }

  /** Lit les intentions ; les événements ponctuels sont consommés. */
  read() {
    const down = (...codes) => codes.some((c) => this.keys.has(c));
    const intents = {
      moveX: (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0),
      moveZ: (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0),
      sprint: down('ShiftLeft', 'ShiftRight'),
      dribble: down('KeyF') || this.mouseDribble,
      ...this.pending,
    };
    this.pending = { shootStart: false, shootRelease: false, shootCancel: false, recall: false, move: null };
    return intents;
  }
}

/** Réunit clavier et webcam : le clavier reste toujours disponible et prioritaire. */
export function mergeIntents(keyboard, webcam) {
  if (!webcam) return keyboard;
  return {
    moveX: keyboard.moveX || webcam.moveX,
    moveZ: keyboard.moveZ,
    sprint: keyboard.moveX ? keyboard.sprint : keyboard.sprint || webcam.sprint,
    dribble: keyboard.dribble || webcam.dribble,
    shootStart: keyboard.shootStart || webcam.shootStart,
    shootRelease: keyboard.shootRelease || webcam.shootRelease,
    shootCancel: keyboard.shootCancel || webcam.shootCancel,
    jump: webcam.jump,
    hand: webcam.hand,
    move: keyboard.move,
    recall: keyboard.recall,
    assist: keyboard.shootStart ? undefined : webcam.assist,
  };
}
