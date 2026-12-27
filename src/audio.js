// Sons synthétisés (aucun fichier audio).

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  // À appeler depuis un geste utilisateur (règle des navigateurs).
  unlock() {
    this.ctx ??= new AudioContext();
    this.ctx.resume();
  }

  tone(freq, duration, { type = 'sine', gain = 0.2, to = freq, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const vol = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    vol.gain.setValueAtTime(gain, t);
    vol.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(vol).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  noise(duration, frequency, gain) {
    if (!this.ctx || this.muted) return;
    const length = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const vol = this.ctx.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    vol.gain.value = gain;
    src.buffer = buffer;
    src.connect(filter).connect(vol).connect(this.ctx.destination);
    src.start();
  }

  handle(e) {
    const level = (speed) => Math.min(1, speed / 7);
    if (e.type === 'dribble') this.tone(130, 0.12, { to: 60, gain: 0.22 });
    if (e.type === 'floor') this.tone(130, 0.14, { to: 55, gain: 0.3 * level(e.speed) });
    if (e.type === 'rim') this.tone(520, 0.3, { type: 'triangle', to: 480, gain: 0.25 * level(e.speed) });
    if (e.type === 'board') this.tone(210, 0.15, { type: 'square', to: 150, gain: 0.12 * level(e.speed) });
    if (e.type === 'score') {
      this.noise(0.35, 3200, 0.5);
      this.tone(660, 0.18, { type: 'triangle', delay: 0.05, gain: 0.15 });
      this.tone(990, 0.3, { type: 'triangle', delay: 0.16, gain: 0.15 });
    }
    if (e.type === 'block' || e.type === 'steal') this.tone(180, 0.25, { type: 'square', to: 90, gain: 0.18 });
    if (e.type === 'buzzer') this.tone(220, 0.9, { type: 'sawtooth', gain: 0.2 });
  }
}
