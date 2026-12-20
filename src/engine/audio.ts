export type BgmMode = 'none' | 'world' | 'battle';

/**
 * Pure Web Audio API Three Kingdoms Audio Engine:
 * - Dynamic Chinese Pentatonic (宮商角徵羽) Guzheng / Flute / War-Drum BGM
 * - Automatically shifts battle music intensity when Enemy Generals arrive or camps are low HP
 * - Rich synthesized combat & UI SFX (swords, arrows, fire, thunder, frost, chains, gacha bell)
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public bgmEnabled = true;

  private bgmMode: BgmMode = 'none';
  private battleIntense = false;
  private bgmTimer: number | null = null;
  private stepIdx = 0;

  private customBattleAudio: HTMLAudioElement | null = null;
  private customBattleBlobUrl: string | null = null;
  private bgmVolume = 0.42;

  // D Major Pentatonic scale frequencies across 3 octaves (D3..D5)
  private readonly PENTA_WORLD = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
  private readonly WORLD_MELODY = [0, 3, 4, 5, 4, 3, 2, 1, 0, 2, 3, 5, 6, 5, 4, 3];
  private readonly BATTLE_MELODY = [0, 0, 3, 4, 5, 4, 3, 2, 3, 5, 6, 5, 4, 3, 2, 0];

  /** Configure a custom looping MP3 BGM track from a base64 payload (decoded to Blob URL for reliable mobile/Safari playback) */
  public setBattleBgmBase64(base64: string, volume = 0.42): void {
    if (typeof window === 'undefined' || !base64) return;
    this.bgmVolume = volume;
    this.cleanupCustomAudio();
    let src = `data:audio/mpeg;base64,${base64}`;
    try {
      const binary = window.atob(base64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/mpeg' });
      this.customBattleBlobUrl = URL.createObjectURL(blob);
      src = this.customBattleBlobUrl;
    } catch {
      // Fallback to data URI if Blob/URL is unavailable
    }
    this.attachCustomBattleAudio(src);
  }

  /** Configure a custom looping MP3 BGM track from a URL/path */
  public setBattleBgmUrl(url: string, volume = 0.42): void {
    if (typeof window === 'undefined' || !url) return;
    this.bgmVolume = volume;
    this.cleanupCustomAudio();
    this.attachCustomBattleAudio(url);
  }

  private attachCustomBattleAudio(src: string): void {
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = this.bgmVolume;
    this.customBattleAudio = audio;
    if (this.bgmMode === 'battle' && this.bgmEnabled && !this.muted) {
      this.tryPlayCustomBattleBgm();
    }
  }

  private cleanupCustomAudio(): void {
    if (this.customBattleAudio) {
      this.customBattleAudio.pause();
      this.customBattleAudio.src = '';
      this.customBattleAudio = null;
    }
    if (this.customBattleBlobUrl) {
      try {
        URL.revokeObjectURL(this.customBattleBlobUrl);
      } catch {
        // ignore
      }
      this.customBattleBlobUrl = null;
    }
  }

  private tryPlayCustomBattleBgm(): void {
    const audio = this.customBattleAudio;
    if (!audio || !this.bgmEnabled || this.muted || this.bgmMode !== 'battle') return;
    audio.volume = this.bgmVolume;
    if (!audio.paused) return;
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Blocked until next user gesture; unlock listener will retry automatically
      });
    }
  }

  public isBattleBgmPlaying(): boolean {
    if (this.customBattleAudio && this.bgmMode === 'battle') {
      return !this.customBattleAudio.paused && this.customBattleAudio.currentTime >= 0;
    }
    return this.ctx?.state === 'running' && this.bgmTimer !== null;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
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

  public unlockAndStartBgm(mode: BgmMode): void {
    this.setBgmMode(mode);
    this.ensureCtx();
    if (mode === 'battle' && this.customBattleAudio && this.bgmEnabled && !this.muted) {
      this.tryPlayCustomBattleBgm();
    }
  }

  public setBgmMode(mode: BgmMode): void {
    const sameMode = this.bgmMode === mode;
    this.bgmMode = mode;
    if (!sameMode) {
      this.stepIdx = 0;
    }
    if (this.customBattleAudio) {
      if (mode === 'battle' && this.bgmEnabled && !this.muted) {
        if (this.bgmTimer !== null) {
          window.clearInterval(this.bgmTimer);
          this.bgmTimer = null;
        }
        this.tryPlayCustomBattleBgm();
        return;
      } else {
        this.customBattleAudio.pause();
      }
    }
    if (sameMode && this.bgmTimer !== null) return;
    this.restartBgmScheduler();
  }

  public setBattleIntense(intense: boolean): void {
    if (this.battleIntense === intense) return;
    this.battleIntense = intense;
    if (this.bgmMode === 'battle' && !this.customBattleAudio) {
      this.restartBgmScheduler();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.customBattleAudio) {
      if (this.muted) {
        this.customBattleAudio.pause();
      } else if (this.bgmEnabled && this.bgmMode === 'battle') {
        this.tryPlayCustomBattleBgm();
      }
    }
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.customBattleAudio && this.bgmMode === 'battle') {
      if (this.bgmEnabled && !this.muted) {
        this.ensureCtx();
        this.tryPlayCustomBattleBgm();
      } else {
        this.customBattleAudio.pause();
      }
      return this.bgmEnabled;
    }
    if (this.bgmEnabled) {
      this.restartBgmScheduler();
    } else if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    return this.bgmEnabled;
  }

  private restartBgmScheduler(): void {
    if (typeof window === 'undefined') return;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.bgmMode === 'none' || !this.bgmEnabled) return;
    if (this.bgmMode === 'battle' && this.customBattleAudio) {
      this.tryPlayCustomBattleBgm();
      return;
    }

    const intervalMs =
      this.bgmMode === 'world' ? 460 : this.battleIntense ? 205 : 255;

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.bgmEnabled || this.bgmMode === 'none') return;
      // Do not create AudioContext before a user gesture; only play once unlocked
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.tickBgmStep();
    }, intervalMs);
  }

  private tickBgmStep(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const i = this.stepIdx++;

    if (this.bgmMode === 'world') {
      // Gentle Guzheng pluck + occasional warm Dizi flute swell
      const noteIdx = this.WORLD_MELODY[i % this.WORLD_MELODY.length];
      const freq = this.PENTA_WORLD[noteIdx];
      this.playPluck(ctx, freq, now, 0.042, 0.55);
      if (i % 4 === 0) {
        this.playPluck(ctx, freq * 0.5, now, 0.035, 0.8);
      }
      if (i % 8 === 0) {
        this.playFluteNote(ctx, this.PENTA_WORLD[(noteIdx + 2) % this.PENTA_WORLD.length], now, 0.028, 1.25);
      }
    } else if (this.bgmMode === 'battle') {
      // Heroic Three Kingdoms War Drum + Pipa/Guzheng Ostinato
      const beat = i % 8;
      // Deep Tanggu war drum rhythm
      if (beat === 0 || beat === 3 || beat === 6 || (this.battleIntense && beat === 4)) {
        this.playWarDrum(ctx, beat === 0 ? 78 : 96, now, beat === 0 ? 0.085 : 0.055);
      }
      // Rim woodblock clack on offbeats
      if (beat === 2 || beat === 5 || (this.battleIntense && beat === 7)) {
        this.playWoodClack(ctx, now, 0.025);
      }
      // Brisk pentatonic Pipa melody
      const mIdx = this.BATTLE_MELODY[i % this.BATTLE_MELODY.length];
      const freq = this.PENTA_WORLD[mIdx] * (this.battleIntense ? 1.0 : 1.0);
      if (beat % 2 === 0 || this.battleIntense) {
        this.playPluck(ctx, freq, now, 0.044, 0.28);
      }
      // Occasional resonant bass horn swell on bar 1
      if (i % 16 === 0) {
        this.playFluteNote(ctx, 146.83, now, 0.04, 0.9);
      }
    }
  }

  private playPluck(ctx: AudioContext, freq: number, now: number, vol: number, dur: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playFluteNote(ctx: AudioContext, freq: number, now: number, vol: number, dur: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + dur * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playWarDrum(ctx: AudioContext, freq: number, now: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.35, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq * 0.52), now + 0.16);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playWoodClack(ctx: AudioContext, now: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.04);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // === COMBAT & UI SFX ===

  public playDrum(freq = 110, duration = 0.18, volume = 0.18): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.55), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playDeploy(isHero = false): void {
    if (isHero) {
      this.playHorn();
      return;
    }
    this.playDrum(155, 0.12, 0.14);
  }

  public playClash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980 + Math.random() * 260, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.06);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playArrow(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.07);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playExplosion(large = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = large ? 0.42 : 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(large ? 560 : 740, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(large ? 0.24 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playHorn(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [293.66, 369.99, 440.0];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 980;
      const t0 = now + idx * 0.06;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.08, t0 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.44);
    });
  }

  public playTactic(kind: string): void {
    if (kind === 'fire') {
      this.playExplosion(true);
    } else if (kind === 'thunder') {
      this.playThunder();
    } else if (kind === 'frost') {
      this.playFrost();
    } else if (kind === 'chain') {
      this.playChain();
    } else {
      this.playGachaBell();
    }
  }

  public playThunder(): void {
    this.playExplosion(true);
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.26);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playFrost(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1046, 1318, 1568, 2093].forEach((f, idx) => {
      this.playPluck(ctx, f, now + idx * 0.05, 0.075, 0.36);
    });
  }

  public playChain(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [420, 560, 480].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      gain.gain.setValueAtTime(0.07, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.13);
    });
  }

  public playGachaBell(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => {
      this.playPluck(ctx, f, now + idx * 0.075, 0.095, 0.5);
    });
  }

  public playDecree(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 587.33, 739.99].forEach((f, idx) => {
      this.playPluck(ctx, f, now + idx * 0.065, 0.09, 0.45);
    });
  }

  public playVictory(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const fanfare = [293.66, 369.99, 440.0, 587.33, 739.99];
    fanfare.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.1;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.12, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.46);
    });
  }
}
