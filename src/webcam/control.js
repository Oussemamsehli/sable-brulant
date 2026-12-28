// Pilote la webcam : activation, calibration, gestes, aperçu et mode debug.
import { GESTURES } from '../gestures.config.js';
import { Calibrator } from './calibration.js';
import { GestureDetector } from './gestures.js';
import { drawOverlay } from './overlay.js';

const EVENTS = ['shootStart', 'shootRelease', 'shootCancel', 'jump'];

export class WebcamControl {
  /** openCamera est injectable pour les tests. */
  constructor({ openCamera, onChange = () => {}, config = GESTURES }) {
    this.openCamera = openCamera;
    this.onChange = onChange;
    this.config = config;
    this.state = 'off'; // off | loading | calibrating | active
    this.message = '';
    this.progress = 0;
    this.debug = false;
    this.camera = null;
    this.detector = null;
    this.landmarks = null;
    this.calibrator = new Calibrator(config);
    this.lastDetect = 0;
    this.arrivals = [];
    this.intents = this.neutral();
  }

  neutral() {
    return { moveX: 0, sprint: false, dribble: false, hand: 0, shootStart: false, shootRelease: false, shootCancel: false, jump: false };
  }

  set(state, message = '') {
    this.state = state;
    this.message = message;
    this.onChange();
  }

  async toggle() {
    if (this.state === 'loading') return;
    if (this.state !== 'off') {
      this.camera.close();
      this.camera = this.detector = this.landmarks = null;
      this.intents = { ...this.neutral(), shootCancel: true };
      this.set('off');
      return;
    }
    this.set('loading', 'Chargement de la détection…');
    try {
      this.camera = await this.openCamera();
      this.calibrate();
    } catch (error) {
      console.warn(error);
      this.set('off', `${error?.userMessage ? error.message : 'La détection n’a pas pu démarrer.'} Le clavier reste actif.`);
    }
  }

  calibrate() {
    if (!this.camera) return;
    this.calibrator.reset();
    this.detector = null;
    this.progress = 0;
    this.intents = { ...this.neutral(), shootCancel: true };
    this.set('calibrating', 'Mets-toi debout face à la caméra, bras le long du corps.');
  }

  // Analyses par seconde, pour le panneau debug.
  count(now) {
    this.arrivals.push(now);
    while (now - this.arrivals[0] > 2000) this.arrivals.shift();
  }

  stats() {
    if (!this.camera) return null;
    const span = this.arrivals.at(-1) - this.arrivals[0];
    return {
      rate: span > 0 ? (this.arrivals.length - 1) / (span / 1000) : 0,
      worker: Boolean(this.camera.async),
      delegate: this.camera.delegate ?? null,
      inferenceMs: this.camera.inferenceMs ?? null,
    };
  }

  /** now en millisecondes. */
  update(now, canvas) {
    if (!this.camera) return;
    // Une caméra asynchrone cadence elle-même ses analyses.
    if (!this.camera.async && now - this.lastDetect < 1000 / this.config.tracking.detectFps - 2) return;
    let landmarks;
    try {
      landmarks = this.camera.detect(now);
    } catch (error) {
      console.warn(error);
      this.toggle();
      this.set('off', 'La détection s’est arrêtée. Le clavier reste actif.');
      return;
    }
    if (landmarks === undefined) return;
    // Les vitesses des gestes se mesurent à l'instant de capture, pas d'arrivée.
    const time = this.camera.async ? this.camera.frameTime : now;
    this.lastDetect = time;
    this.landmarks = landmarks;
    this.count(now);
    const video = this.camera.video;
    const aspect = video.videoWidth / video.videoHeight || 4 / 3;

    if (this.state === 'calibrating') {
      const step = this.calibrator.update(landmarks, time / 1000, aspect);
      this.progress = step.progress;
      if (step.result) {
        this.detector = new GestureDetector(step.result, this.config);
        this.set('active', 'Webcam prête');
      } else if (step.message !== this.message) this.set('calibrating', step.message);
      else this.onChange();
    } else if (this.state === 'active') {
      const next = this.detector.update(landmarks, time / 1000, aspect);
      for (const key of EVENTS) next[key] ||= this.intents[key]; // non encore lus
      this.intents = next;
      const message = this.detector.body ? 'Webcam prête' : 'Corps non visible';
      if (message !== this.message) this.set('active', message);
    }
    drawOverlay(canvas, { video, landmarks, detector: this.detector, debug: this.debug, config: this.config });
  }

  /** Intentions pour le jeu ; les événements sont consommés. */
  read() {
    const out = { ...this.intents };
    for (const key of EVENTS) this.intents[key] = false;
    if (out.shootStart || out.jump) out.assist = this.config.shot;
    return out;
  }

  /** Nouvelle partie : on oublie le geste en cours. */
  resetGestures() {
    this.detector?.reset();
    this.intents = this.neutral();
  }
}
