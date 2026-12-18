import { getPokemonCryUrl } from '@rogue/assets';

class BattleAudioManager {
  private ctx: AudioContext | null = null;
  public muted = false;
  public speedMult: 1 | 2 = 1;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playHit(superEffective = false) {
    if (superEffective) {
      this.tone(520, 0.09, 'sawtooth', 0.09, 0);
      this.tone(780, 0.14, 'square', 0.08, 0.07);
    } else {
      this.tone(240, 0.08, 'triangle', 0.09, 0);
      this.tone(160, 0.1, 'sine', 0.07, 0.05);
    }
  }

  public playHeal() {
    this.tone(440, 0.1, 'sine', 0.07, 0);
    this.tone(554, 0.1, 'sine', 0.07, 0.09);
    this.tone(659, 0.16, 'sine', 0.08, 0.18);
  }

  public playBallShake() {
    this.tone(320, 0.08, 'triangle', 0.06, 0);
    this.tone(420, 0.08, 'triangle', 0.06, 0.09);
  }

  public playCaptureSuccess() {
    this.tone(523, 0.11, 'triangle', 0.08, 0);
    this.tone(659, 0.11, 'triangle', 0.08, 0.11);
    this.tone(784, 0.11, 'triangle', 0.08, 0.22);
    this.tone(1046, 0.28, 'triangle', 0.09, 0.34);
  }

  public playShinySparkle() {
    this.tone(1046, 0.09, 'sine', 0.08, 0);
    this.tone(1318, 0.09, 'sine', 0.08, 0.07);
    this.tone(1568, 0.1, 'triangle', 0.09, 0.14);
    this.tone(2093, 0.22, 'sine', 0.08, 0.22);
    this.tone(2637, 0.18, 'sine', 0.06, 0.3);
  }

  public playIntroSting(isLegendary: boolean) {
    if (isLegendary) {
      this.tone(196, 0.22, 'triangle', 0.09, 0);
      this.tone(294, 0.22, 'triangle', 0.08, 0.06);
      this.tone(587, 0.28, 'sine', 0.08, 0.16);
      this.tone(880, 0.25, 'sine', 0.06, 0.22);
    } else {
      this.tone(330, 0.12, 'sawtooth', 0.07, 0);
      this.tone(440, 0.14, 'square', 0.07, 0.08);
      this.tone(659, 0.22, 'triangle', 0.09, 0.15);
    }
  }

  public playCry(speciesId: string) {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const audio = new Audio(getPokemonCryUrl(speciesId));
      audio.volume = 0.22;
      audio.play().catch(() => {});
    } catch {
      // Ignore autoplay/network failures silently
    }
  }
}

export const battleAudio = new BattleAudioManager();
