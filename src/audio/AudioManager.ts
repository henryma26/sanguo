export type SfxId =
  | 'clash'
  | 'arrow'
  | 'thunder'
  | 'explosion'
  | 'horn'
  | 'drum'
  | 'victory'
  | 'upgrade'
  | 'hit'
  | 'heavy_slash'
  | 'heavy_arrow'
  | 'heavy_thunder'
  | 'ultimate_roar'
  | 'coin'
  | 'enemy_die_human'
  | 'enemy_die_armor'
  | 'enemy_die_monster'
  | 'spear_smash'
  | 'sword_smash'
  | 'fire_ignite'
  | 'fire_burn';

/**
 * Commercial Web Audio Manager:
 * - Streaming compressed MP3/OGG BGM playback with browser autoplay unlock & smooth loop
 * - Lazy AudioBuffer caching for external SFX files + zero-latency procedural Web Audio fallback
 * - Automatic pitch & volume micro-randomization to eliminate ear fatigue during dense TD waves
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmUrl: string | null = null;
  private wasBgmPlayingBeforeHide = false;
  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.handleAppBackground();
    } else {
      this.handleAppForeground();
    }
  };
  private readonly onPageHide = () => this.handleAppBackground();
  private readonly onPageShow = () => this.handleAppForeground();

  public bgmEnabled = true;
  public sfxEnabled = true;
  public bgmVolume = 0.42;
  public sfxVolume = 0.85;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.onPageHide);
      window.addEventListener('pageshow', this.onPageShow);
    }
  }

  private handleAppBackground(): void {
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.wasBgmPlayingBeforeHide = true;
      this.bgmAudio.pause();
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private handleAppForeground(): void {
    if (this.wasBgmPlayingBeforeHide && this.bgmEnabled) {
      this.wasBgmPlayingBeforeHide = false;
      this.unlockAndPlayBgm();
    }
  }

  private resolveAssetUrl(path: string): string {
    if (/^(https?:|data:|blob:)/.test(path)) return path;
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
    const cleanBase = base.endsWith('/') ? base : `${base}/`;
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    return `${cleanBase}${cleanPath}`;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setBgmTrack(path: string, volume = 0.42): void {
    const resolved = this.resolveAssetUrl(path);
    this.bgmVolume = volume;
    if (this.bgmUrl === resolved && this.bgmAudio) {
      this.bgmAudio.volume = volume;
      return;
    }
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.src = '';
    }
    this.bgmUrl = resolved;
    const audio = new Audio(resolved);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = volume;
    this.bgmAudio = audio;
  }

  public unlockAndPlayBgm(): void {
    this.ensureContext();
    if (!this.bgmEnabled || !this.bgmAudio) return;
    this.bgmAudio.volume = this.bgmVolume;
    if (!this.bgmAudio.paused) return;
    const p = this.bgmAudio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay policy blocked; next user gesture will unlock cleanly
      });
    }
  }

  public isBgmPlaying(): boolean {
    return Boolean(this.bgmAudio && !this.bgmAudio.paused);
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (!this.bgmAudio) return this.bgmEnabled;
    if (this.bgmEnabled) {
      this.unlockAndPlayBgm();
    } else {
      this.bgmAudio.pause();
    }
    return this.bgmEnabled;
  }

  public async preloadSfxBuffer(id: string, path: string): Promise<void> {
    if (this.bufferCache.has(id)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const res = await fetch(this.resolveAssetUrl(path));
    if (!res.ok) return;
    const ab = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(ab);
    this.bufferCache.set(id, decoded);
  }

  private commonSfxPreloaded = false;
  public async preloadCommonSfx(): Promise<void> {
    if (this.commonSfxPreloaded) return;
    this.commonSfxPreloaded = true;
    await Promise.allSettled([
      this.preloadSfxBuffer('spear_smash', 'assets/audio/sfx/heroes/herospearsmash.mp3'),
      this.preloadSfxBuffer('sword_smash', 'assets/audio/sfx/heroes/heroswordsmash.mp3'),
      this.preloadSfxBuffer('arrow', 'assets/audio/sfx/heroes/herobow.mp3'),
      this.preloadSfxBuffer('enemy_die_human', 'assets/audio/sfx/enemies/humandie.mp3'),
      this.preloadSfxBuffer('enemy_die_armor', 'assets/audio/sfx/enemies/hugearmordie.mp3'),
      this.preloadSfxBuffer('enemy_die_monster', 'assets/audio/sfx/enemies/monsterdie.mp3'),
    ]);
  }

  public playSfx(id: SfxId | string, volumeScale = 1): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const pitchJitter = 0.92 + Math.random() * 0.16;
    const volJitter = (0.9 + Math.random() * 0.2) * this.sfxVolume * volumeScale;

    const cached = this.bufferCache.get(id);
    if (cached) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = cached;
      src.playbackRate.value = pitchJitter;
      gain.gain.value = volJitter;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return;
    }

    const now = ctx.currentTime;
    switch (id) {
      case 'arrow':
        this.synthArrow(ctx, now, pitchJitter, volJitter);
        break;
      case 'thunder':
        this.synthThunder(ctx, now, pitchJitter, volJitter);
        break;
      case 'explosion':
        this.synthExplosion(ctx, now, volJitter);
        break;
      case 'horn':
        this.synthHorn(ctx, now, volJitter);
        break;
      case 'drum':
        this.synthDrum(ctx, now, pitchJitter, volJitter);
        break;
      case 'upgrade':
        this.synthChime(ctx, now, [523.25, 659.25, 783.99, 1046.5], volJitter);
        break;
      case 'victory':
        this.synthChime(ctx, now, [293.66, 369.99, 440.0, 587.33, 739.99], volJitter * 1.15);
        break;
      case 'heavy_slash':
        this.synthClash(ctx, now, pitchJitter * 0.72, volJitter * 1.4);
        this.synthDrum(ctx, now, 0.85, volJitter * 0.8);
        break;
      case 'heavy_arrow':
        this.synthArrow(ctx, now, pitchJitter * 1.25, volJitter * 1.3);
        this.synthExplosion(ctx, now + 0.04, volJitter * 0.55);
        break;
      case 'heavy_thunder':
        this.synthThunder(ctx, now, pitchJitter * 0.85, volJitter * 1.35);
        break;
      case 'ultimate_roar':
        this.synthDrum(ctx, now, 0.65, volJitter * 1.25);
        this.synthHorn(ctx, now + 0.03, volJitter * 1.3);
        break;
      case 'coin':
        this.synthChime(ctx, now, [1318.5, 1760.0], volJitter * 0.52);
        break;
      case 'hit':
        this.synthHit(ctx, now, pitchJitter, volJitter);
        break;
      case 'fire_ignite':
        this.synthFireIgnite(ctx, now, volJitter);
        break;
      case 'fire_burn':
        this.synthFireBurn(ctx, now, pitchJitter, volJitter);
        break;
      case 'enemy_die_human':
      case 'enemy_die_armor':
      case 'enemy_die_monster':
        break;
      case 'clash':
      default:
        this.synthClash(ctx, now, pitchJitter, volJitter);
        break;
    }
  }

  private synthClash(ctx: AudioContext, now: number, pitch: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(940 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(320 * pitch, now + 0.065);
    gain.gain.setValueAtTime(0.055 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  private synthHit(ctx: AudioContext, now: number, pitch: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    gain.gain.setValueAtTime(0.09 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private synthArrow(ctx: AudioContext, now: number, pitch: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(310 * pitch, now + 0.075);
    gain.gain.setValueAtTime(0.065 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private synthExplosion(ctx: AudioContext, now: number, vol: number): void {
    const dur = 0.34;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  private synthThunder(ctx: AudioContext, now: number, pitch: number, vol: number): void {
    this.synthExplosion(ctx, now, vol * 0.85);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1260 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.24);
    gain.gain.setValueAtTime(0.11 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  private synthHorn(ctx: AudioContext, now: number, vol: number): void {
    [293.66, 369.99, 440.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 960;
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.08 * vol, t0 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }

  private synthDrum(ctx: AudioContext, now: number, pitch: number, vol: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    gain.gain.setValueAtTime(0.24 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private synthChime(ctx: AudioContext, now: number, freqs: number[], vol: number): void {
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.08;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.11 * vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.44);
    });
  }

  private synthFireIgnite(ctx: AudioContext, now: number, vol: number): void {
    const dur = 0.68;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const white = Math.random() * 2 - 1;
      smooth = smooth * 0.65 + white * 0.35;
      const env = Math.sin(Math.min(1, t / 0.18) * Math.PI * 0.5) * Math.pow(1 - t, 1.15);
      const crackle = Math.random() < 0.008 ? (Math.random() * 2 - 1) * 1.4 : 0;
      data[i] = (smooth * 0.9 + crackle) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(280, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  private synthFireBurn(ctx: AudioContext, now: number, pitch: number, vol: number): void {
    const dur = 0.58;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI);
      const white = Math.random() * 2 - 1;
      lp = lp * 0.82 + white * 0.18;
      // Warm flame roar + sharp high-frequency crackling sparks
      const pop = Math.random() < 0.0065 ? (Math.random() * 2 - 1) * 2.2 : 0;
      const sizzle = white * 0.22;
      data[i] = (lp * 0.85 + sizzle + pop) * env;
    }

    // Layer 1: Warm roaring fire body
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = buf;
    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.frequency.setValueAtTime(340 * pitch, now);
    roarFilter.Q.value = 0.9;
    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.2 * vol, now);
    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(ctx.destination);
    roarSrc.start(now);

    // Layer 2: Crisp crackling embers / burning sizzle
    const crackleSrc = ctx.createBufferSource();
    crackleSrc.buffer = buf;
    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(2200 * pitch, now);
    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.11 * vol, now);
    crackleSrc.connect(hpFilter);
    hpFilter.connect(crackleGain);
    crackleGain.connect(ctx.destination);
    crackleSrc.start(now);
  }

  public dispose(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.onPageHide);
      window.removeEventListener('pageshow', this.onPageShow);
    }
    this.wasBgmPlayingBeforeHide = false;
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.src = '';
      this.bgmAudio = null;
    }
    this.bufferCache.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
