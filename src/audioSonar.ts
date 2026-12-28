/**
 * Web Audio API RF Sonar & Geiger Counter Synthesizer.
 * Enables hands-free antenna aiming and eyes-free field accessibility:
 * - 'blips': subtle radar ping whenever a new 0-hop direct packet arrives.
 * - 'geiger': rhythmic tone whose pitch (240 Hz - 1180 Hz) and cadence reflect live SNR of a pinned node (or any 0-hop packet).
 */
export type SonarMode = 'off' | 'blips' | 'geiger';

class RfAudioSonar {
  private ctx: AudioContext | null = null;
  private geigerTimer: number | null = null;
  private latestSnr = 0;
  private hasSignal = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Maps SNR (-20 dB .. +15 dB) to an intuitive audible frequency (240 Hz .. 1160 Hz).
   */
  private snrToHz(snr = 0): number {
    const clamped = Math.max(-20, Math.min(15, snr));
    const norm = (clamped + 20) / 35; // 0..1
    return Math.round(240 + norm * 920);
  }

  playDiscoveryBlip(snr = 5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseHz = this.snrToHz(snr);
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.25, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playGeigerTick(snr = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.snrToHz(snr), now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.13, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  updateGeigerSignal(snr: number | undefined): void {
    if (snr === undefined) {
      this.hasSignal = false;
      return;
    }
    this.latestSnr = snr;
    this.hasSignal = true;
  }

  startGeigerLoop(): void {
    this.stopGeigerLoop();
    this.ensureContext();

    const step = () => {
      if (this.hasSignal) {
        this.playGeigerTick(this.latestSnr);
      }
      // Stronger SNR -> faster Geiger cadence (190ms at +15dB, 1150ms at -20dB)
      const clamped = Math.max(-20, Math.min(15, this.latestSnr));
      const norm = (clamped + 20) / 35;
      const nextMs = this.hasSignal ? Math.round(1150 - norm * 940) : 1300;
      this.geigerTimer = window.setTimeout(step, nextMs);
    };

    step();
  }

  stopGeigerLoop(): void {
    if (this.geigerTimer !== null) {
      clearTimeout(this.geigerTimer);
      this.geigerTimer = null;
    }
  }
}

export const rfSonar = new RfAudioSonar();
