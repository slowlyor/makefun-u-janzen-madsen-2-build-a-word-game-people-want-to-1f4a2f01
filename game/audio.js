// Wordwell sound effects: every sound is synthesized with the Web Audio API.
// No audio files, no network — just oscillators and envelopes.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  // Lazily create the audio context on the first user gesture (browsers
  // block audio before interaction). Safe to call any time.
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return true;
  }

  // One short tone: frequency in Hz, length in seconds, waveform and gain.
  tone(freq, seconds, type = 'sine', gain = 0.12, when = 0) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  // A soft click when a tile is picked.
  click() {
    this.tone(660, 0.07, 'triangle', 0.09);
  }

  // A rising two-note chime when a word clears.
  chime(combo) {
    const base = 523.25 * Math.pow(1.059463, Math.min(combo, 6));
    this.tone(base, 0.16, 'sine', 0.12);
    this.tone(base * 1.5, 0.22, 'sine', 0.1, 0.07);
  }

  // A dull low buzz when a word is rejected.
  buzz() {
    this.tone(110, 0.22, 'sawtooth', 0.07);
    this.tone(98, 0.22, 'sawtooth', 0.05, 0.02);
  }

  // A deep drop thud when a new letter lands in the well.
  drop() {
    this.tone(180, 0.09, 'sine', 0.06);
  }

  // A rising arpeggio when the level goes up.
  levelUp() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.1, i * 0.07));
  }

  // A slow descending phrase for game over.
  gameOver() {
    [392, 329.63, 261.63, 196].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.1, i * 0.16));
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
