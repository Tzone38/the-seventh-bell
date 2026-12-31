/**
 * Original procedural Web Audio music & SFX engine for The Seventh Bell.
 * Zero external audio files, zero API keys.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private step = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.28;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.55;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startBattleMusic(): void {
    this.unlock();
    if (!this.ctx || !this.musicGain || this.musicTimer !== null) return;

    // Gentle filtered rain bed
    const bufSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.28;
    }
    const rain = this.ctx.createBufferSource();
    rain.buffer = buffer;
    rain.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.5;
    const rGain = this.ctx.createGain();
    rGain.gain.value = 0.09;
    rain.connect(filter);
    filter.connect(rGain);
    rGain.connect(this.musicGain);
    rain.start();
    this.rainNode = rain;

    // Original minor-mode dusk battle ostinato (D minor / Dorian bell pulse)
    const bassNotes = [73.42, 73.42, 87.31, 82.41, 65.41, 65.41, 82.41, 73.42];
    const bellNotes = [293.66, 349.23, 440.0, 392.0, 329.63, 293.66, 440.0, 523.25];

    this.step = 0;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted) return;
      const now = this.ctx.currentTime;
      const i = this.step % 8;

      // Muted brass-like bass pulse
      const bOsc = this.ctx.createOscillator();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassNotes[i], now);
      const bFilt = this.ctx.createBiquadFilter();
      bFilt.type = 'lowpass';
      bFilt.frequency.setValueAtTime(360, now);
      bFilt.frequency.exponentialRampToValueAtTime(140, now + 0.34);
      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.24, now + 0.02);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      bOsc.connect(bFilt);
      bFilt.connect(bGain);
      bGain.connect(this.musicGain);
      bOsc.start(now);
      bOsc.stop(now + 0.42);

      // Haunting bronze bell arpeggio every beat
      if (this.step % 2 === 0 || i === 7) {
        this.playBellHarmonic(bellNotes[(this.step * 3) % bellNotes.length], 0.08, 0.55, this.musicGain);
      }

      this.step++;
    }, 340);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.rainNode) {
      try {
        this.rainNode.stop();
      } catch {
        // ignore if already stopped
      }
      this.rainNode = null;
    }
  }

  private playBellHarmonic(freq: number, volume: number, duration: number, target: AudioNode): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const ratios = [1, 2.02, 2.98];
    ratios.forEach((ratio, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * ratio, now);
      const g = this.ctx!.createGain();
      const v = volume / (idx + 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(v, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration / (idx * 0.6 + 1));
      osc.connect(g);
      g.connect(target);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    });
  }

  public playBellNote(freqHz: number, duration = 1.25): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    this.playBellHarmonic(freqHz, 0.34, duration, this.sfxGain);
  }

  public playMenuClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.05);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playSlash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // White noise burst + downward pitch
    const len = Math.floor(this.ctx.sampleRate * 0.14);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2200, now);
    filt.frequency.exponentialRampToValueAtTime(500, now + 0.13);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  public playTimedPerfect(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    this.playBellHarmonic(659.25, 0.25, 0.38, this.sfxGain);
    this.playBellHarmonic(880.0, 0.18, 0.45, this.sfxGain);
  }

  public playGuardClang(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    this.playBellHarmonic(392.0, 0.24, 0.28, this.sfxGain);
  }

  public playBreakShatter(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    this.playBellHarmonic(220.0, 0.32, 0.75, this.sfxGain);
    this.playBellHarmonic(587.33, 0.22, 0.6, this.sfxGain);
    this.playSlash();
  }

  public playResonanceAwaken(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const notes = [293.66, 440.0, 587.33, 880.0];
    notes.forEach((n, idx) => {
      window.setTimeout(() => {
        if (this.sfxGain) this.playBellHarmonic(n, 0.2, 0.9, this.sfxGain);
      }, idx * 80);
    });
  }

  public playHeal(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    this.playBellHarmonic(523.25, 0.18, 0.45, this.sfxGain);
    window.setTimeout(() => {
      if (this.sfxGain) this.playBellHarmonic(659.25, 0.18, 0.55, this.sfxGain);
    }, 90);
  }

  public playVictory(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    this.stopMusic();
    const fanfare = [293.66, 369.99, 440.0, 587.33];
    fanfare.forEach((n, idx) => {
      window.setTimeout(() => {
        if (this.sfxGain) this.playBellHarmonic(n, 0.22, 0.85, this.sfxGain);
      }, idx * 140);
    });
  }
}

export const soundEngine = new SoundEngine();
