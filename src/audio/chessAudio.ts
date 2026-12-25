/**
 * Synthesized Web Audio API chess sound effects.
 * Zero external audio assets — works completely offline.
 */

class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem('maia3_muted') === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      window.localStorage.setItem('maia3_muted', mute ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    return this.ctx;
  }

  private woodKnock(
    ctx: AudioContext,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    volume: number,
    duration = 0.075
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration * 0.7);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);

    // Subtle filtered click transient for tactile wood feel
    const bufferSize = Math.floor(ctx.sampleRate * 0.018);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart * 3.1, startTime);
    filter.Q.setValueAtTime(1.6, startTime);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(volume * 0.55, startTime);
    nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.02);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(startTime);
  }

  public playMove(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.woodKnock(ctx, t, 290, 115, 0.28, 0.068);
  }

  public playCastle(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.woodKnock(ctx, t, 260, 108, 0.22, 0.06);
    this.woodKnock(ctx, t + 0.095, 315, 125, 0.26, 0.07);
  }

  public playCapture(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.woodKnock(ctx, t, 195, 72, 0.34, 0.085);
    this.woodKnock(ctx, t + 0.018, 440, 165, 0.2, 0.055);
  }

  public playCheck(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.woodKnock(ctx, t, 280, 110, 0.22, 0.06);

    const notes = [659.25, 880]; // E5 -> A5 subtle crisp alert
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const st = t + 0.02 + i * 0.065;
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.0001, st);
      gain.gain.linearRampToValueAtTime(0.09, st + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.18);
    });
  }

  public playUndo(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.09);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public playGameOver(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.075;
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.0001, st);
      gain.gain.linearRampToValueAtTime(0.09, st + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.58);
    });
  }
}

export const chessAudio = new ChessAudioEngine();
