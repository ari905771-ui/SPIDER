// Procedural Web Audio API synthesizer for Spider'Alone
// Zero external audio files / zero 404s.

export type AudioMode = 'loading' | 'menu' | 'playing';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private unlocked = false;
  private mode: AudioMode = 'loading';

  private musicTimer: number | null = null;
  private musicStep = 0;

  // Continuous swing wind & rain ambience nodes
  private whooshGain: GainNode | null = null;
  private whooshFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private lastReelTick = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public unlock(): boolean {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.24;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.85;
        this.sfxGain.connect(this.masterGain);

        // Pre-build reusable white noise buffer (1.5s)
        const sampleRate = this.ctx.sampleRate;
        const len = Math.floor(sampleRate * 1.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        // Start continuous filtered wind node for smooth web-swinging whoosh
        this.setupSwingWindLoop();
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      this.unlocked = this.ctx.state === 'running' || true;
      this.startMusicLoop();
      return true;
    } catch {
      return false;
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMode(mode: AudioMode): void {
    this.mode = mode;
    if (!this.musicGain || !this.ctx) return;
    const target = mode === 'loading' ? 0.26 : mode === 'menu' ? 0.22 : 0.14;
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  private setupSwingWindLoop(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    this.whooshFilter = filter;
    this.whooshGain = gain;

    // Gentle continuous rain ambience layer
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.5;
    const rainGain = this.ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.sfxGain);
    rainSrc.start();
    this.rainGain = rainGain;
  }

  public updateRainAmbience(active: boolean): void {
    if (!this.ctx || !this.rainGain) return;
    const target = active && !this.muted ? 0.085 : 0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
  }

  public playThunder(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(58, now + 1.35);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 1.45);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Cinematic superhero minor arpeggio (D minor: D2, F2, A2, Bb2, C3, A2)
    const bassNotes = [73.42, 73.42, 87.31, 73.42, 110.0, 98.0, 87.31, 65.41];
    const leadNotes = [293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66, 261.63];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.musicStep % bassNotes.length;
      this.musicStep++;

      // Warm sub-bass pulse
      const bassOsc = this.ctx.createOscillator();
      const bassFilter = this.ctx.createBiquadFilter();
      const bassEnv = this.ctx.createGain();
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(bassNotes[idx], now);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(this.mode === 'playing' ? 320 : 240, now);
      bassEnv.gain.setValueAtTime(0.001, now);
      bassEnv.gain.linearRampToValueAtTime(0.28, now + 0.04);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassEnv);
      bassEnv.connect(this.musicGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.45);

      // Subtle atmospheric synth shimmer on loading/menu screens
      if (this.mode !== 'playing' || idx % 2 === 0) {
        const padOsc = this.ctx.createOscillator();
        const padEnv = this.ctx.createGain();
        padOsc.type = 'triangle';
        padOsc.frequency.setValueAtTime(leadNotes[idx], now);
        padEnv.gain.setValueAtTime(0.001, now);
        padEnv.gain.linearRampToValueAtTime(this.mode === 'loading' ? 0.14 : 0.08, now + 0.08);
        padEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        padOsc.connect(padEnv);
        padEnv.connect(this.musicGain);
        padOsc.start(now);
        padOsc.stop(now + 0.58);
      }
    }, 360);
  }

  public playLoadChime(stepRatio: number): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320 + stepRatio * 420, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playUiClick(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
    env.gain.setValueAtTime(0.14, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // Classic "THWIP!" web shooter sound
  public playWebShoot(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Noise burst through fast sweeping bandpass
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3600, now + 0.06);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.18);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.45, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.2);

    // High elastic snap chirp
    const osc = this.ctx.createOscillator();
    const oEnv = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
    oEnv.gain.setValueAtTime(0.22, now);
    oEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(oEnv);
    oEnv.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public updateSwingWhoosh(active: boolean, speed: number): void {
    if (!this.ctx || !this.whooshGain || !this.whooshFilter) return;
    const now = this.ctx.currentTime;
    const normSpeed = Math.min(1, Math.max(0, (speed - 3) / 22));
    const targetGain = active && !this.muted ? 0.06 + normSpeed * 0.28 : 0;
    const targetFreq = 260 + normSpeed * 1250;
    this.whooshGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.whooshFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
  }

  public playWebReel(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastReelTick < 110) return;
    this.lastReelTick = nowMs;
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1080, now + 0.04);
    env.gain.setValueAtTime(0.05, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    env.gain.setValueAtTime(0.24, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playLand(intensity = 0.6): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.08, intensity * 0.35));
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    env.gain.setValueAtTime(vol, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playPunchWhoosh(comboStep: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    const base = 420 + comboStep * 140;
    filter.frequency.setValueAtTime(base, now);
    filter.frequency.exponentialRampToValueAtTime(base * 2.2, now + 0.09);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.28, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playHitImpact(comboStep: number, isKo: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Punch body thump
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sawtooth';
    const startFreq = isKo ? 180 : 140 + comboStep * 35;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (isKo ? 0.26 : 0.12));
    env.gain.setValueAtTime(isKo ? 0.42 : 0.3, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + (isKo ? 0.28 : 0.14));
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isKo ? 0.3 : 0.15));

    // Crisp KO chime
    if (isKo) {
      const bell = this.ctx.createOscillator();
      const bEnv = this.ctx.createGain();
      bell.type = 'triangle';
      bell.frequency.setValueAtTime(520, now);
      bell.frequency.exponentialRampToValueAtTime(880, now + 0.18);
      bEnv.gain.setValueAtTime(0.2, now);
      bEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      bell.connect(bEnv);
      bEnv.connect(this.sfxGain);
      bell.start(now);
      bell.stop(now + 0.25);
    }
  }

  public playWebDash(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.28);
    env.gain.setValueAtTime(0.28, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.31);
    this.playWebShoot();
  }

  public playShockSlam(): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Deep bass drop
    const sub = this.ctx.createOscillator();
    const subEnv = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    subEnv.gain.setValueAtTime(0.55, now);
    subEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(subEnv);
    subEnv.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.46);

    // Shockwave burst noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.35);
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.4, now);
    nEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(filter);
    filter.connect(nEnv);
    nEnv.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.4);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    env.gain.setValueAtTime(0.18, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
