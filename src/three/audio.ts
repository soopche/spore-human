export type SoundKind =
  | 'footstep'
  | 'splash'
  | 'jump'
  | 'eat'
  | 'drink'
  | 'pickup'
  | 'melee'
  | 'throw'
  | 'hit'
  | 'telegraph'
  | 'dna'
  | 'sleep'
  | 'horn'
  | 'hurt';

/**
 * Computes smooth quadratic distance attenuation for 3D world audio.
 * - Within `refDist` meters: full volume (1.0).
 * - Beyond `maxDist` meters: completely silent (0.0).
 */
export function computeAudioDistanceGain(dist: number, maxDist = 28, refDist = 5.5): number {
  if (!Number.isFinite(dist) || dist <= refDist) return 1;
  if (dist >= maxDist || maxDist <= refDist) return 0;
  const t = 1 - (dist - refDist) / (maxDist - refDist);
  return Math.max(0, Math.min(1, t * t));
}

class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Plays a world-positioned sound attenuated by distance from the listener.
   * Completely silent beyond `maxDist` meters so distant battles/gathering never spam the player's ears.
   */
  public playAt(
    kind: SoundKind,
    sourceX: number,
    sourceZ: number,
    listenerX: number,
    listenerZ: number,
    maxDist = 28,
    refDist = 5.5
  ): void {
    const dist = Math.hypot(sourceX - listenerX, sourceZ - listenerZ);
    const gain = computeAudioDistanceGain(dist, maxDist, refDist);
    if (gain <= 0.025) return;
    this.play(kind, gain);
  }

  public play(kind: SoundKind, volumeScale = 1): void {
    if (volumeScale <= 0.02) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    const volMult = Math.max(0.02, Math.min(1.2, volumeScale));

    const tone = (
      type: OscillatorType,
      fStart: number,
      fEnd: number,
      dur: number,
      vol: number,
      delay = 0
    ) => {
      const scaledVol = Math.max(0.0002, vol * volMult);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(fStart * jitter, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd * jitter), now + delay + dur);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(scaledVol, now + delay + Math.min(0.02, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    switch (kind) {
      case 'footstep':
        // Walking footsteps stay silent (avoids repetitive oscillator beeping on planets/land)
        break;
      case 'splash':
        tone('sine', 380, 140, 0.16, 0.08);
        tone('triangle', 620, 220, 0.12, 0.05, 0.04);
        break;
      case 'jump':
        tone('sine', 190, 420, 0.15, 0.085);
        break;
      case 'eat':
        tone('triangle', 320, 180, 0.08, 0.09, 0);
        tone('triangle', 380, 210, 0.09, 0.09, 0.08);
        break;
      case 'drink':
        tone('sine', 320, 540, 0.11, 0.08, 0);
        tone('sine', 420, 680, 0.12, 0.07, 0.1);
        break;
      case 'pickup':
        tone('sine', 520, 780, 0.1, 0.07);
        break;
      case 'melee':
        tone('sawtooth', 260, 95, 0.11, 0.09);
        break;
      case 'throw':
        tone('triangle', 480, 210, 0.11, 0.075);
        break;
      case 'hit':
        tone('square', 165, 58, 0.14, 0.11);
        break;
      case 'telegraph':
        tone('sawtooth', 220, 390, 0.22, 0.08);
        break;
      case 'dna':
        tone('sine', 523, 659, 0.14, 0.08, 0);
        tone('sine', 659, 784, 0.16, 0.08, 0.1);
        tone('sine', 784, 1046, 0.22, 0.09, 0.2);
        break;
      case 'sleep':
        tone('sine', 392, 330, 0.28, 0.07, 0);
        tone('sine', 330, 261, 0.34, 0.07, 0.22);
        break;
      case 'horn':
        tone('sawtooth', 294, 330, 0.16, 0.07, 0);
        tone('sawtooth', 440, 440, 0.24, 0.08, 0.14);
        break;
      case 'hurt':
        tone('sawtooth', 170, 75, 0.18, 0.12);
        break;
    }
  }
}

export const soundEngine = new ProceduralAudioEngine();
