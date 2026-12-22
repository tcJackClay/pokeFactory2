import { getPokemonCryUrl } from '@rogue/assets/client';
import { toCdnProxyUrl } from './spriteCache';

export type BattleSpeedMode = 1 | 2 | 'skip';

const BATTLE_SPEED_STORAGE_KEY = 'erw_battle_speed';
const BATTLE_MUTED_STORAGE_KEY = 'erw_battle_muted';
const MAX_CRY_BUFFER_CACHE = 48;
const IDLE_SUSPEND_DELAY_MS = 5000;

function readStoredBattleSpeed(): BattleSpeedMode {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(BATTLE_SPEED_STORAGE_KEY);
    if (raw === '2') return 2;
    if (raw === 'skip') return 'skip';
  } catch {
    // Ignore storage access errors (SSR / private browsing)
  }
  return 1;
}

function readStoredBattleMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(BATTLE_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Declares non-exclusive "ambient" audio session where supported (iOS Safari 16.4+,
 * modern browsers with Audio Session API) so short game SFX mix with background video/music
 * instead of stealing system audio focus.
 */
function configureAmbientAudioSession(): void {
  try {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'ambient') {
      nav.audioSession.type = 'ambient';
    }
  } catch {
    // Ignore unsupported or read-only audioSession implementations
  }
}

class BattleAudioManager {
  private ctx: AudioContext | null = null;
  private activeCrySource: AudioBufferSourceNode | null = null;
  private crySeq = 0;
  private cryBufferCache = new Map<string, AudioBuffer>();
  private idleSuspendTimer: ReturnType<typeof setTimeout> | null = null;
  private _muted = readStoredBattleMuted();
  private _speedMode: BattleSpeedMode = readStoredBattleSpeed();
  private speedListeners = new Set<(mode: BattleSpeedMode) => void>();
  private muteListeners = new Set<(muted: boolean) => void>();
  private visibilityBound = false;

  private bindVisibilitySuspend() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopCry();
        this.clearIdleSuspend();
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }
    });
  }

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(next: boolean) {
    this.setMuted(next);
  }

  public setMuted(next: boolean) {
    const val = Boolean(next);
    if (this._muted === val) return;
    this._muted = val;
    if (val) {
      this.stopCry();
      this.clearIdleSuspend();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BATTLE_MUTED_STORAGE_KEY, val ? '1' : '0');
      } catch {
        // Ignore storage write errors
      }
    }
    this.muteListeners.forEach((listener) => listener(val));
  }

  public subscribeMuted(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  public get speedMode(): BattleSpeedMode {
    return this._speedMode;
  }

  public get speedMult(): 1 | 2 {
    return this._speedMode === 2 ? 2 : 1;
  }

  public set speedMult(next: 1 | 2) {
    this.setSpeedMode(next);
  }

  public get skipAnimations(): boolean {
    return this._speedMode === 'skip';
  }

  public setSpeedMode(mode: BattleSpeedMode) {
    if (this._speedMode === mode) return;
    this._speedMode = mode;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BATTLE_SPEED_STORAGE_KEY, String(mode));
      } catch {
        // Ignore storage write errors
      }
    }
    this.speedListeners.forEach((listener) => listener(mode));
  }

  public subscribeSpeed(listener: (mode: BattleSpeedMode) => void): () => void {
    this.speedListeners.add(listener);
    return () => {
      this.speedListeners.delete(listener);
    };
  }

  private clearIdleSuspend() {
    if (this.idleSuspendTimer !== null) {
      clearTimeout(this.idleSuspendTimer);
      this.idleSuspendTimer = null;
    }
  }

  private scheduleIdleSuspend(extraMs = 0) {
    this.clearIdleSuspend();
    this.idleSuspendTimer = setTimeout(() => {
      this.idleSuspendTimer = null;
      if (!this.activeCrySource && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, IDLE_SUSPEND_DELAY_MS + extraMs);
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (typeof document !== 'undefined' && document.hidden) return null;
    this.bindVisibilitySuspend();
    configureAmbientAudioSession();
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    const state = this.ctx?.state as string | undefined;
    if (this.ctx && (state === 'suspended' || state === 'interrupted')) {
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
    this.scheduleIdleSuspend(Math.ceil((delay + duration) * 1000));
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

  public playThunder() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.72;
    // Synthesized filtered noise thunderclap + deep rolling rumble
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.24));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.002, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur);

    // Sharp electric crack + sub bass thump
    this.tone(1120, 0.055, 'sawtooth', 0.08, 0);
    this.tone(72, 0.36, 'triangle', 0.14, 0.03);
    this.tone(54, 0.42, 'sine', 0.12, 0.12);
    this.scheduleIdleSuspend(Math.ceil(dur * 1000) + 120);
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

  public playMoveSfx(kind: string, superEffective = false) {
    switch (kind) {
      case 'bolt':
      case 'sig_thunder':
        this.tone(920, 0.06, 'square', 0.08, 0);
        this.tone(640, 0.07, 'sawtooth', 0.07, 0.05);
        this.tone(1180, 0.12, 'square', 0.07, 0.11);
        break;
      case 'flame':
      case 'sig_inferno':
        this.tone(210, 0.12, 'sawtooth', 0.08, 0);
        this.tone(340, 0.14, 'triangle', 0.08, 0.06);
        this.tone(150, 0.16, 'sawtooth', 0.06, 0.12);
        break;
      case 'wave':
      case 'sig_rift':
        this.tone(360, 0.1, 'sine', 0.07, 0);
        this.tone(520, 0.12, 'sine', 0.08, 0.06);
        this.tone(420, 0.14, 'triangle', 0.07, 0.13);
        break;
      case 'frost':
        this.tone(1046, 0.08, 'sine', 0.07, 0);
        this.tone(1396, 0.1, 'triangle', 0.07, 0.06);
        this.tone(1760, 0.12, 'sine', 0.06, 0.11);
        break;
      case 'quake':
      case 'sig_blades':
        this.tone(110, 0.14, 'sawtooth', 0.1, 0);
        this.tone(85, 0.18, 'triangle', 0.1, 0.07);
        this.tone(140, 0.12, 'square', 0.06, 0.14);
        break;
      case 'beam':
      case 'sig_hyper':
        this.tone(620, 0.09, 'sawtooth', 0.07, 0);
        this.tone(880, 0.14, 'sine', 0.08, 0.06);
        this.tone(1140, 0.18, 'triangle', 0.07, 0.12);
        break;
      case 'orb':
      case 'sig_astral':
        this.tone(540, 0.1, 'sine', 0.08, 0);
        this.tone(760, 0.12, 'sine', 0.08, 0.07);
        break;
      case 'sig_meteor':
        this.tone(480, 0.08, 'triangle', 0.08, 0);
        this.tone(160, 0.16, 'sawtooth', 0.09, 0.09);
        this.tone(320, 0.14, 'square', 0.07, 0.15);
        break;
      case 'slash':
      case 'sig_combo':
        this.tone(680, 0.06, 'sawtooth', 0.08, 0);
        this.tone(420, 0.08, 'triangle', 0.08, 0.05);
        if (kind === 'sig_combo') {
          this.tone(820, 0.07, 'square', 0.07, 0.1);
        }
        break;
      case 'shield':
        this.tone(740, 0.08, 'sine', 0.07, 0);
        this.tone(988, 0.14, 'triangle', 0.07, 0.06);
        break;
      case 'buff':
        this.tone(440, 0.08, 'triangle', 0.07, 0);
        this.tone(587, 0.09, 'triangle', 0.07, 0.06);
        this.tone(784, 0.14, 'sine', 0.07, 0.12);
        break;
      case 'heal':
        this.playHeal();
        return;
      case 'debuff':
        this.tone(392, 0.09, 'triangle', 0.07, 0);
        this.tone(294, 0.13, 'sine', 0.07, 0.07);
        break;
      default:
        this.playHit(superEffective);
        return;
    }
    if (superEffective) {
      this.tone(780, 0.12, 'square', 0.06, 0.14);
    }
  }

  public stopCry() {
    this.crySeq += 1;
    if (!this.activeCrySource) return;
    const src = this.activeCrySource;
    this.activeCrySource = null;
    try {
      src.onended = null;
      src.stop();
      src.disconnect();
    } catch {
      // Ignore audio teardown errors
    }
  }

  private async loadCryBuffer(ctx: AudioContext, rawUrl: string): Promise<AudioBuffer | null> {
    const proxyUrl = toCdnProxyUrl(rawUrl);
    const cached = this.cryBufferCache.get(proxyUrl);
    if (cached) {
      // Refresh LRU order
      this.cryBufferCache.delete(proxyUrl);
      this.cryBufferCache.set(proxyUrl, cached);
      return cached;
    }
    try {
      const res = await fetch(proxyUrl);
      if (!res.ok) return null;
      const arrayBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      if (this.cryBufferCache.size >= MAX_CRY_BUFFER_CACHE) {
        const oldestKey = this.cryBufferCache.keys().next().value;
        if (oldestKey !== undefined) this.cryBufferCache.delete(oldestKey);
      }
      this.cryBufferCache.set(proxyUrl, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  /**
   * Plays a Pokémon cry exclusively through Web Audio API (AudioBufferSourceNode) rather than
   * HTMLAudioElement so mobile browsers do not acquire exclusive OS media focus and pause
   * the user's background video or music playback.
   */
  public async playCry(speciesId: string, onEnded?: () => void): Promise<'ok' | 'muted' | 'error'> {
    if (this.muted) return 'muted';
    if (typeof window === 'undefined') return 'error';
    this.stopCry();
    const seq = this.crySeq;

    const ctx = this.ensureContext();
    if (!ctx) return 'error';
    const ctxState = ctx.state as string;
    if (ctxState === 'suspended' || ctxState === 'interrupted') {
      try {
        await ctx.resume();
      } catch {
        return 'error';
      }
    }
    if (ctx.state !== 'running' || this.muted || seq !== this.crySeq) return 'error';

    const tryPlayUrl = async (url: string): Promise<boolean> => {
      const buffer = await this.loadCryBuffer(ctx, url);
      if (!buffer || this.muted || seq !== this.crySeq) return false;
      try {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = 0.55;
        source.connect(gain);
        gain.connect(ctx.destination);
        this.activeCrySource = source;
        source.onended = () => {
          if (this.activeCrySource === source) this.activeCrySource = null;
          try {
            source.disconnect();
            gain.disconnect();
          } catch {
            // Ignore teardown errors
          }
          this.scheduleIdleSuspend();
          onEnded?.();
        };
        source.start(0);
        this.scheduleIdleSuspend(Math.ceil(buffer.duration * 1000));
        return true;
      } catch {
        this.activeCrySource = null;
        return false;
      }
    };

    const primaryUrl = getPokemonCryUrl(speciesId);
    if (await tryPlayUrl(primaryUrl)) return 'ok';
    const baseFallback = speciesId.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-.*$/, '');
    if (baseFallback && baseFallback !== speciesId.toLowerCase()) {
      const fallbackUrl = getPokemonCryUrl(baseFallback);
      if (fallbackUrl !== primaryUrl && (await tryPlayUrl(fallbackUrl))) return 'ok';
    }
    return 'error';
  }
}

export const battleAudio = new BattleAudioManager();
