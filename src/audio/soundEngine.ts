import type { TowerType } from '../data/gameData';

export type BgmTrack = 'title' | 'battle' | 'boss';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public sfxEnabled = true;
  public bgmEnabled = true;
  public bgmVolume = 0.8;
  public sfxVolume = 0.8;
  public vibrationEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private currentTrack: BgmTrack = 'title';
  private audioElements: Partial<Record<BgmTrack, HTMLAudioElement>> = {};
  private unlocked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getAudioElement(track: BgmTrack): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioElements[track]) {
      const urls: Record<BgmTrack, string> = {
        title: './assets/audio/bgm-title.mp3',
        battle: './assets/audio/bgm-battle.mp3',
        boss: './assets/audio/bgm-boss.mp3',
      };
      const audio = new Audio(urls[track]);
      audio.loop = true;
      audio.preload = 'auto';
      const baseVol = track === 'boss' ? 0.45 : (track === 'battle' ? 0.38 : 0.32);
      audio.volume = Math.max(0, Math.min(1, baseVol * this.bgmVolume));
      this.audioElements[track] = audio;
    }
    return this.audioElements[track]!;
  }

  public unlock(): void {
    this.unlocked = true;
    this.ensureContext();
    if (this.bgmEnabled) {
      this.playBgm(this.currentTrack);
    }
  }

  public setSfx(on: boolean): void {
    this.sfxEnabled = on;
  }

  public setBgm(on: boolean): void {
    this.bgmEnabled = on;
    if (on) {
      this.playBgm(this.currentTrack);
    } else {
      this.stopBgm();
    }
  }

  public setBgmVolume(ratio: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, ratio));
    for (const [track, audio] of Object.entries(this.audioElements)) {
      if (audio) {
        const baseVol = track === 'boss' ? 0.45 : (track === 'battle' ? 0.38 : 0.32);
        audio.volume = Math.max(0, Math.min(1, baseVol * this.bgmVolume));
      }
    }
  }

  public setSfxVolume(ratio: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, ratio));
  }

  public setVibration(on: boolean): void {
    this.vibrationEnabled = on;
  }

  public vibrate(pattern: number | number[] = 25): void {
    if (!this.vibrationEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {}
    }
  }

  public playBgm(track: BgmTrack): void {
    const prevTrack = this.currentTrack;
    this.currentTrack = track;

    if (!this.bgmEnabled) {
      this.stopBgm();
      return;
    }

    if (prevTrack !== track && this.audioElements[prevTrack]) {
      try {
        this.audioElements[prevTrack]!.pause();
        this.audioElements[prevTrack]!.currentTime = 0;
      } catch {}
    }

    const audio = this.getAudioElement(track);
    if (audio && this.unlocked) {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          if (this.bgmTimer === null) this.startFallbackSynthBgm();
        });
      }
    } else if (this.unlocked) {
      this.startFallbackSynthBgm();
    }
  }

  public startBgm(): void {
    this.playBgm(this.currentTrack);
  }

  public stopBgm(): void {
    if (this.currentTrack && this.audioElements[this.currentTrack]) {
      try {
        this.audioElements[this.currentTrack]!.pause();
      } catch {}
    }
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startFallbackSynthBgm(): void {
    if (!this.bgmEnabled || this.bgmTimer !== null) return;
    const notes = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 392.0, 523.25, 440.0, 392.0, 329.63];
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = notes[this.bgmStep % notes.length];
      this.bgmStep++;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.032, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    }, 520);
  }

  public playWoodTap(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.065);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playBuild(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 440, 587.33].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.12, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.15);
    });
  }

  public playSell(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [784, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.09, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.18);
    });
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    return buffer;
  }

  public playShoot(type: TowerType): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'hamster') {
      // Crisp wooden-mechanical rapid "ta-ta" pop + brass striker click
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(340, now);
      body.frequency.exponentialRampToValueAtTime(145, now + 0.055);
      bodyGain.gain.setValueAtTime(0.11, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      body.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      body.start(now);
      body.stop(now + 0.065);

      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.045);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.value = 2.4;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
    } else if (type === 'penguin') {
      // Crystalline ice chime + frost sparkle shimmer
      const freqs = [1174.66, 1567.98, 2093.0];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.018);
        osc.frequency.exponentialRampToValueAtTime(f * 1.03, now + idx * 0.018 + 0.14);
        gain.gain.setValueAtTime(0.055 / (idx + 1), now + idx * 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.018 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.018);
        osc.stop(now + idx * 0.018 + 0.17);
      });
      const crackle = ctx.createBufferSource();
      crackle.buffer = this.createNoiseBuffer(ctx, 0.08);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3400, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.045, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      crackle.connect(hp);
      hp.connect(cGain);
      cGain.connect(ctx.destination);
      crackle.start(now);
    } else if (type === 'redpanda') {
      // Sweeping bamboo-wind leaf blade whoosh ("shing-swoosh")
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = this.createNoiseBuffer(ctx, 0.16);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(650, now);
      bp.frequency.exponentialRampToValueAtTime(1950, now + 0.06);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.15);
      bp.Q.value = 3.2;
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.14, now);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      whoosh.connect(bp);
      bp.connect(wGain);
      wGain.connect(ctx.destination);
      whoosh.start(now);

      const flute = ctx.createOscillator();
      const fGain = ctx.createGain();
      flute.type = 'triangle';
      flute.frequency.setValueAtTime(587.33, now);
      flute.frequency.exponentialRampToValueAtTime(880, now + 0.05);
      flute.frequency.exponentialRampToValueAtTime(440, now + 0.13);
      fGain.gain.setValueAtTime(0.05, now);
      fGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      flute.connect(fGain);
      fGain.connect(ctx.destination);
      flute.start(now);
      flute.stop(now + 0.15);
    } else {
      // Rabbit blossom cannon: warm wooden drum thump + blooming chord burst
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(190, now);
      thump.frequency.exponentialRampToValueAtTime(58, now + 0.22);
      tGain.gain.setValueAtTime(0.18, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      thump.connect(tGain);
      tGain.connect(ctx.destination);
      thump.start(now);
      thump.stop(now + 0.25);

      [523.25, 659.25, 783.99].forEach((f, idx) => {
        const bloom = ctx.createOscillator();
        const bGain = ctx.createGain();
        bloom.type = 'triangle';
        bloom.frequency.setValueAtTime(f, now + 0.03 + idx * 0.025);
        bGain.gain.setValueAtTime(0.045, now + 0.03 + idx * 0.025);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24 + idx * 0.025);
        bloom.connect(bGain);
        bGain.connect(ctx.destination);
        bloom.start(now + 0.03 + idx * 0.025);
        bloom.stop(now + 0.26 + idx * 0.025);
      });
    }
  }

  public playEnemyDeath(isBoss = false): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Metallic clockwork gear clatter + wind-up spring ping
    const clinks = isBoss ? [260, 420, 680, 940, 1280] : [540, 820, 1140];
    clinks.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * (isBoss ? 0.055 : 0.032);
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t0 + (isBoss ? 0.16 : 0.09));
      gain.gain.setValueAtTime(isBoss ? 0.1 : 0.06, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + (isBoss ? 0.18 : 0.1));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + (isBoss ? 0.19 : 0.11));
    });
    const rattle = ctx.createBufferSource();
    rattle.buffer = this.createNoiseBuffer(ctx, isBoss ? 0.28 : 0.11);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.Q.value = 1.8;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(isBoss ? 0.12 : 0.06, now);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.28 : 0.11));
    rattle.connect(bp);
    bp.connect(rGain);
    rGain.connect(ctx.destination);
    rattle.start(now);
  }

  public playCoreHit(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Resonant wooden hollow knock + warning low bell
    [196, 146.83].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.05;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t0 + 0.24);
      gain.gain.setValueAtTime(0.15, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.27);
    });
  }

  public playFanfare(victory: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const seq = victory ? [392, 493.88, 587.33, 783.99, 987.77] : [349.23, 329.63, 293.66, 220];
    seq.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.11;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.12, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    });
  }
}

export const soundEngine = new SoundEngine();
