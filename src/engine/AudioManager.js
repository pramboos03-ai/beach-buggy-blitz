/**
 * Procedural Web Audio API sound engine for Beach Buggy Blitz.
 * Never throws if AudioContext is unavailable or suspended.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.unlocked = false;

    // Continuous engine & drift nodes
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineGain = null;
    this.engineFilter = null;

    this.driftGain = null;
    this.driftFilter = null;
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      this._setupEngineNodes();
      this._setupDriftNoise();
      this.unlocked = true;
    } catch {
      // Ignore audio failures in restricted environments
    }
  }

  _setupEngineNodes() {
    if (!this.ctx) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 27.5;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 280;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();
  }

  _setupDriftNoise() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1100;
    this.driftFilter.Q.value = 3.2;

    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;

    noise.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.masterGain);
    noise.start();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateEngine(active, speedRatio, isBoosting, isDrifting) {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.driftGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const clamped = Math.max(0, Math.min(1.5, speedRatio));
    const baseFreq = 52 + clamped * 118 + (isBoosting ? 36 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(220 + clamped * 680 + (isBoosting ? 400 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.08 + Math.min(1, clamped) * 0.08, now, 0.06);

    const targetDrift = isDrifting && clamped > 0.25 ? 0.09 : 0;
    this.driftGain.gain.setTargetAtTime(targetDrift, now, 0.04);
  }

  _tone(freqStart, freqEnd, duration, type = 'sine', gainVal = 0.25, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore
    }
  }

  _noiseBurst(duration = 0.25, filterFreq = 500, gainVal = 0.28) {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  playCountdown(isGo) {
    if (isGo) {
      this._tone(587.33, 880, 0.35, 'triangle', 0.32);
      this._tone(880, 1174.66, 0.35, 'sine', 0.2, 0.06);
    } else {
      this._tone(440, 440, 0.18, 'triangle', 0.24);
    }
  }

  playRouletteTick() {
    this._tone(680, 760, 0.05, 'square', 0.09);
  }

  playItemLock() {
    this._tone(523.25, 783.99, 0.14, 'triangle', 0.24);
    this._tone(783.99, 1046.5, 0.18, 'triangle', 0.24, 0.09);
  }

  playTurbo() {
    this._tone(180, 620, 0.36, 'sawtooth', 0.22);
    this._noiseBurst(0.28, 1600, 0.18);
  }

  playRocketLaunch() {
    this._tone(740, 210, 0.32, 'sawtooth', 0.24);
    this._noiseBurst(0.22, 1200, 0.18);
  }

  playExplosion() {
    this._tone(130, 36, 0.45, 'sawtooth', 0.35);
    this._noiseBurst(0.45, 700, 0.4);
  }

  playShield() {
    this._tone(360, 720, 0.25, 'sine', 0.22);
    this._tone(540, 1080, 0.25, 'triangle', 0.16, 0.06);
  }

  playOilSlip() {
    this._tone(480, 160, 0.28, 'sine', 0.24);
    this._tone(340, 120, 0.28, 'triangle', 0.18, 0.08);
  }

  playBump() {
    this._tone(140, 65, 0.1, 'triangle', 0.2);
    this._noiseBurst(0.08, 450, 0.15);
  }

  playLap(isFinal) {
    if (isFinal) {
      this._tone(523.25, 523.25, 0.12, 'square', 0.18, 0);
      this._tone(659.25, 659.25, 0.12, 'square', 0.18, 0.12);
      this._tone(783.99, 1046.5, 0.32, 'square', 0.2, 0.24);
    } else {
      this._tone(523.25, 659.25, 0.14, 'triangle', 0.22, 0);
      this._tone(659.25, 783.99, 0.2, 'triangle', 0.22, 0.11);
    }
  }

  playFinish(won) {
    const notes = won
      ? [523.25, 659.25, 783.99, 1046.5]
      : [440, 523.25, 587.33, 659.25];
    notes.forEach((n, i) => {
      this._tone(n, n * 1.01, 0.26, 'triangle', 0.25, i * 0.11);
    });
  }
}
