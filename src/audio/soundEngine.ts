/**
 * Original procedural Web Audio music & SFX engine for The Seventh Bell.
 * Supports 7 distinct themes with smooth transitions and separate Music/SFX volume sliders.
 * Zero external audio files, zero API keys.
 */
export type MusicTheme = 'none' | 'title' | 'town' | 'forest' | 'dungeon' | 'battle' | 'boss' | 'dawn';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted = false;
  private masterVol = 0.78;
  private musicVol = 0.36;
  private sfxVol = 0.62;
  private musicTimer: number | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private currentTheme: MusicTheme = 'none';
  private step = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVol;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setVolumes(master: number, music: number, sfx: number): void {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.musicVol = Math.max(0, Math.min(1, music));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    if (!this.ctx) return;
    if (this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVol, this.ctx.currentTime, 0.04);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicVol, this.ctx.currentTime, 0.05);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.04);
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.masterVol, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getTheme(): MusicTheme {
    return this.currentTheme;
  }

  public playTheme(theme: MusicTheme): void {
    if (theme === this.currentTheme && this.musicTimer !== null) return;
    this.stopMusic();
    this.currentTheme = theme;
    if (theme === 'none') return;

    this.unlock();
    if (!this.ctx || !this.musicGain) return;

    const wantsRain = theme === 'title' || theme === 'town' || theme === 'battle';
    if (wantsRain) this.startRainBed();

    // Theme palettes (original modal motifs)
    const configs: Record<Exclude<MusicTheme, 'none'>, { tempo: number; bass: number[]; lead: number[]; wave: OscillatorType; bellVol: number }> = {
      title: {
        tempo: 680,
        bass: [73.42, 65.41, 55.0, 65.41],
        lead: [293.66, 349.23, 440.0, 523.25, 440.0, 329.63],
        wave: 'triangle',
        bellVol: 0.14,
      },
      town: {
        tempo: 620,
        bass: [98.0, 87.31, 82.41, 73.42],
        lead: [293.66, 329.63, 392.0, 440.0, 392.0, 329.63],
        wave: 'triangle',
        bellVol: 0.11,
      },
      forest: {
        tempo: 740,
        bass: [65.41, 61.74, 58.27, 65.41],
        lead: [329.63, 392.0, 493.88, 392.0, 293.66],
        wave: 'sine',
        bellVol: 0.1,
      },
      dungeon: {
        tempo: 820,
        bass: [55.0, 55.0, 51.91, 49.0],
        lead: [220.0, 261.63, 311.13, 261.63],
        wave: 'sine',
        bellVol: 0.12,
      },
      battle: {
        tempo: 340,
        bass: [73.42, 73.42, 87.31, 82.41, 65.41, 65.41, 82.41, 73.42],
        lead: [293.66, 349.23, 440.0, 392.0, 329.63, 293.66, 440.0, 523.25],
        wave: 'sawtooth',
        bellVol: 0.09,
      },
      boss: {
        tempo: 255,
        bass: [65.41, 65.41, 77.78, 65.41, 98.0, 87.31, 77.78, 69.3],
        lead: [261.63, 311.13, 392.0, 523.25, 466.16, 392.0, 349.23, 311.13],
        wave: 'sawtooth',
        bellVol: 0.11,
      },
      dawn: {
        tempo: 640,
        bass: [130.81, 146.83, 164.81, 196.0],
        lead: [392.0, 440.0, 523.25, 659.25, 587.33, 523.25],
        wave: 'triangle',
        bellVol: 0.15,
      },
    };

    const cfg = configs[theme];
    this.step = 0;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted) return;
      const now = this.ctx.currentTime;
      const bFreq = cfg.bass[this.step % cfg.bass.length];

      const bOsc = this.ctx.createOscillator();
      bOsc.type = cfg.wave;
      bOsc.frequency.setValueAtTime(bFreq, now);
      const bFilt = this.ctx.createBiquadFilter();
      bFilt.type = 'lowpass';
      bFilt.frequency.setValueAtTime(theme === 'boss' ? 460 : 320, now);
      bFilt.frequency.exponentialRampToValueAtTime(120, now + cfg.tempo * 0.00095);
      const bGain = this.ctx.createGain();
      bGain.gain.setValueAtTime(0.0008, now);
      bGain.gain.linearRampToValueAtTime(theme === 'boss' || theme === 'battle' ? 0.24 : 0.16, now + 0.025);
      bGain.gain.exponentialRampToValueAtTime(0.0008, now + cfg.tempo * 0.00105);
      bOsc.connect(bFilt);
      bFilt.connect(bGain);
      bGain.connect(this.musicGain);
      bOsc.start(now);
      bOsc.stop(now + cfg.tempo * 0.0011 + 0.05);

      if (this.step % 2 === 0 || theme === 'boss' || theme === 'dawn') {
        const note = cfg.lead[(this.step * 2) % cfg.lead.length];
        this.playBellHarmonic(note, cfg.bellVol, theme === 'dawn' ? 1.1 : 0.65, this.musicGain);
      }

      this.step++;
    }, cfg.tempo);
  }

  public startBattleMusic(): void {
    this.playTheme('battle');
  }

  private startRainBed(): void {
    if (!this.ctx || !this.musicGain) return;
    const bufSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * 0.24;
    const rain = this.ctx.createBufferSource();
    rain.buffer = buffer;
    rain.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.55;
    const rGain = this.ctx.createGain();
    rGain.gain.value = 0.085;
    rain.connect(filter);
    filter.connect(rGain);
    rGain.connect(this.musicGain);
    rain.start();
    this.rainNode = rain;
    this.rainGain = rGain;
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
        // ignore
      }
      this.rainNode = null;
      this.rainGain = null;
    }
    this.currentTheme = 'none';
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
      g.gain.linearRampToValueAtTime(v, now + 0.012);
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
    [293.66, 440.0, 587.33, 880.0].forEach((n, idx) => {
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
    [293.66, 369.99, 440.0, 587.33].forEach((n, idx) => {
      window.setTimeout(() => {
        if (this.sfxGain) this.playBellHarmonic(n, 0.22, 0.85, this.sfxGain);
      }, idx * 140);
    });
  }

  public getRainGain(): GainNode | null {
    return this.rainGain;
  }
}

export const soundEngine = new SoundEngine();
