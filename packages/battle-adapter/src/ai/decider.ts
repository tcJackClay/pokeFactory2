import type {
  AiPlayerModelSnapshot,
  AiRemoteConfig,
  AiTierId,
  AiTierParams,
  BattleGimmickId,
  BattleKind,
  BattleRole,
  DifficultyPreset,
} from '@rogue/shared';
import { chooseEnemyAction, type BattleSideId } from '../ai.js';
import { cloneBattleWithHooks, type RogueBattleHookConfig } from '../battleHooks.js';

export interface ScrubbedHypothesisSnapshot {
  weight: number;
  battleSnapStr: string;
}

export interface EnemyDecisionRequest {
  turn: number;
  battleSnapStr: string;
  /** Optional scrubbed hypothesis snapshots (populated by P3+ fair information pipeline). */
  hypotheses?: ScrubbedHypothesisSnapshot[];
  kind: BattleKind;
  battleRole: BattleRole;
  tierId: AiTierId;
  tierParams: AiTierParams;
  config: AiRemoteConfig;
  sideId: BattleSideId;
  stage: number;
  difficulty: DifficultyPreset;
  isKeyTrainer: boolean;
  enabledGimmicks: BattleGimmickId[];
  /** Public battle rules only. Unknown permits prediction, irrespective of the player’s actual item or charge. */
  playerMayTransform?: boolean;
  /** Explicit Dynamax availability flag (required in gen9customgame where side.dynamaxUsed starts true). */
  dynamaxAvailable?: boolean;
  /** True when the AI side still has its regular Z-Move charge available (distinct from Ultra Burst bonus Z). */
  zMoveChargeAvailable?: boolean;
  /** Indices into `mySide.pokemon` (at snapshot time) that have already used a gimmick in this battle. */
  usedGimmickMonIndices?: number[];
  /** Optional index into `mySide.pokemon` for an Ultra Necrozma retaining its 1 bonus signature Z-Move. */
  ultraBurstBonusZMonIndex?: number;
  /** Number of turns since this AI side last voluntarily switched (anti-oscillation tempo tracking). */
  turnsSinceLastSwitch?: number;
  aceIndex: number;
  failedMoveIdsBySlot: string[][];
  hookConfig: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog' | 'rng'>;
  seedStr: string;
  habitModel?: AiPlayerModelSnapshot;
  playerUsedHeal?: boolean;
}

export interface EnemyDecisionResponse {
  choice: string;
  ms: number;
  fallback: boolean;
  timedOut: boolean;
  nodesEvaluated: number;
}

export type SearchEngineHandler = (req: EnemyDecisionRequest) => EnemyDecisionResponse;

let registeredSearchHandler: SearchEngineHandler | null = null;

export function registerAiSearchEngine(handler: SearchEngineHandler): void {
  registeredSearchHandler = handler;
}

export function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure worker-safe entry point executing one AI decision request on a cloned Battle.
 * Falls back cleanly to legacy `chooseEnemyAction` on T0 or if search throws.
 */
export function runAiDecisionRequest(req: EnemyDecisionRequest): EnemyDecisionResponse {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  if (req.tierParams.engine === 'search' && registeredSearchHandler) {
    try {
      const res = registeredSearchHandler(req);
      if (res && typeof res.choice === 'string' && res.choice.trim().length > 0) {
        return res;
      }
    } catch {
      // Fall through cleanly to legacy fallback
    }
  }

  try {
    const snapStr = req.hypotheses?.[0]?.battleSnapStr ?? req.battleSnapStr;
    const rng = createSeededRng(`${req.seedStr}:t${req.turn}:legacy`);
    const clone = cloneBattleWithHooks(snapStr, {
      ...req.hookConfig,
      rng,
    });
    const mySide = req.sideId === 'p1' ? clone.p1 : clone.p2;
    const aceSim = mySide.pokemon[req.aceIndex] ?? mySide.pokemon[mySide.pokemon.length - 1] ?? null;
    const usedGimmickMons = new Set(
      (req.usedGimmickMonIndices ?? [])
        .map((idx) => mySide.pokemon[idx])
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
    );
    const ultraBurstBonusZSim =
      typeof req.ultraBurstBonusZMonIndex === 'number' && req.ultraBurstBonusZMonIndex >= 0
        ? mySide.pokemon[req.ultraBurstBonusZMonIndex] ?? null
        : null;
    const choice = chooseEnemyAction(clone, req.kind, {
      sideId: req.sideId,
      difficulty: req.difficulty,
      stage: req.stage,
      isKeyTrainer: req.isKeyTrainer,
      enabledGimmicks: req.enabledGimmicks,
      dynamaxAvailable: req.dynamaxAvailable,
      zMoveChargeAvailable: req.zMoveChargeAvailable,
      usedGimmickMons,
      ultraBurstBonusZSim,
      aceSim,
      failedMoveIdsBySlot: req.failedMoveIdsBySlot,
      rng,
      hookConfig: req.hookConfig,
    });
    return {
      choice,
      ms: elapsed(),
      fallback: req.tierParams.engine === 'search',
      timedOut: false,
      nodesEvaluated: 1,
    };
  } catch {
    return {
      choice: 'default',
      ms: elapsed(),
      fallback: true,
      timedOut: false,
      nodesEvaluated: 0,
    };
  }
}

export interface EnemyDecider {
  prepareTurn(req: EnemyDecisionRequest): void;
  resolveDecision(req: EnemyDecisionRequest, fallbackFn: () => string): Promise<EnemyDecisionResponse>;
  resolveDecisionSync(req: EnemyDecisionRequest, fallbackFn: () => string): EnemyDecisionResponse;
  dispose(): void;
}

/**
 * Synchronous decider used by tests, `pnpm arena`, and non-Worker environments.
 */
export class SyncSearchDecider implements EnemyDecider {
  prepareTurn(_req: EnemyDecisionRequest): void {
    // No-op in synchronous mode
  }

  resolveDecisionSync(req: EnemyDecisionRequest, fallbackFn: () => string): EnemyDecisionResponse {
    if (req.tierParams.engine !== 'search') {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const choice = fallbackFn();
      const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return { choice, ms, fallback: false, timedOut: false, nodesEvaluated: 1 };
    }
    const res = runAiDecisionRequest(req);
    if (!res.choice || res.choice === 'default') {
      const choice = fallbackFn();
      return { ...res, choice, fallback: true };
    }
    return res;
  }

  async resolveDecision(req: EnemyDecisionRequest, fallbackFn: () => string): Promise<EnemyDecisionResponse> {
    return this.resolveDecisionSync(req, fallbackFn);
  }

  dispose(): void {
    // Nothing to release
  }
}

export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  // Compatible with both DOM Worker (MessageEvent / ErrorEvent) and test mocks
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onmessage: ((ev: any) => any) | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onerror: ((ev: any) => any) | null;
}

export interface WorkerWireRequest {
  reqId: number;
  payload: EnemyDecisionRequest;
}

export interface WorkerWireResponse {
  reqId: number;
  response?: EnemyDecisionResponse;
  error?: string;
}

/**
 * Off-main-thread Web Worker decider with:
 * - Turn-start precomputation while the player is thinking
 * - Stale turn cancellation (only latest turn cache is kept)
 * - Hard timeout + crash automatic fallback to legacy AI
 */
export class BrowserWorkerDecider implements EnemyDecider {
  private worker: WorkerLike | null = null;
  private broken = false;
  private nextReqId = 1;
  private inflight: {
    reqId: number;
    turn: number;
    promise: Promise<EnemyDecisionResponse | null>;
    resolve: (res: EnemyDecisionResponse | null) => void;
  } | null = null;
  private cached: { turn: number; response: EnemyDecisionResponse } | null = null;

  constructor(private readonly createWorker: () => WorkerLike) {}

  private ensureWorker(): WorkerLike | null {
    if (this.broken) return null;
    if (this.worker) return this.worker;
    try {
      const w = this.createWorker();
      w.onmessage = (ev) => {
        const msg = ev.data as WorkerWireResponse | undefined;
        if (!msg || typeof msg.reqId !== 'number') return;
        if (!this.inflight || this.inflight.reqId !== msg.reqId) return;
        const slot = this.inflight;
        this.inflight = null;
        if (msg.response && !msg.error) {
          this.cached = { turn: slot.turn, response: msg.response };
          slot.resolve(msg.response);
        } else {
          slot.resolve(null);
        }
      };
      w.onerror = () => {
        this.broken = true;
        if (this.inflight) {
          const slot = this.inflight;
          this.inflight = null;
          slot.resolve(null);
        }
        try {
          w.terminate();
        } catch {
          // ignore
        }
        this.worker = null;
      };
      this.worker = w;
      return w;
    } catch {
      this.broken = true;
      return null;
    }
  }

  prepareTurn(req: EnemyDecisionRequest): void {
    if (req.tierParams.engine !== 'search') return;
    if (this.cached && this.cached.turn === req.turn) return;
    if (this.inflight && this.inflight.turn === req.turn) return;

    // Cancel stale inflight from an earlier turn
    if (this.inflight) {
      const prev = this.inflight;
      this.inflight = null;
      prev.resolve(null);
    }
    this.cached = null;

    const w = this.ensureWorker();
    if (!w) return;

    const reqId = this.nextReqId++;
    let resolver!: (res: EnemyDecisionResponse | null) => void;
    const promise = new Promise<EnemyDecisionResponse | null>((resolve) => {
      resolver = resolve;
    });
    this.inflight = { reqId, turn: req.turn, promise, resolve: resolver };
    try {
      const wire: WorkerWireRequest = { reqId, payload: req };
      w.postMessage(wire);
    } catch {
      this.broken = true;
      this.inflight = null;
      resolver(null);
    }
  }

  resolveDecisionSync(req: EnemyDecisionRequest, fallbackFn: () => string): EnemyDecisionResponse {
    if (this.cached && this.cached.turn === req.turn) {
      const hit = this.cached.response;
      this.cached = null;
      return hit;
    }
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const choice = fallbackFn();
    const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return { choice, ms, fallback: req.tierParams.engine === 'search', timedOut: false, nodesEvaluated: 1 };
  }

  async resolveDecision(req: EnemyDecisionRequest, fallbackFn: () => string): Promise<EnemyDecisionResponse> {
    if (req.tierParams.engine !== 'search') {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const choice = fallbackFn();
      const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return { choice, ms, fallback: false, timedOut: false, nodesEvaluated: 1 };
    }

    if (this.cached && this.cached.turn === req.turn) {
      const hit = this.cached.response;
      this.cached = null;
      return hit;
    }

    this.prepareTurn(req);
    const active = this.inflight;
    if (!active || active.turn !== req.turn) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const choice = fallbackFn();
      const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return { choice, ms, fallback: true, timedOut: false, nodesEvaluated: 1 };
    }

    const timeoutMs = Math.max(300, Math.min(3000, req.config.hardTimeoutMs || 1800));
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<'TIMEOUT'>((resolve) => {
      timer = setTimeout(() => resolve('TIMEOUT'), timeoutMs);
    });

    const raceRes = await Promise.race([active.promise, timeoutPromise]);
    if (timer) clearTimeout(timer);

    if (raceRes === 'TIMEOUT') {
      // Worker exceeded hardTimeoutMs: reset worker so it doesn't clog future turns, fall back immediately
      this.inflight = null;
      this.cached = null;
      if (this.worker) {
        try {
          this.worker.terminate();
        } catch {
          // ignore
        }
        this.worker = null;
      }
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const choice = fallbackFn();
      const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return { choice, ms: timeoutMs + ms, fallback: true, timedOut: true, nodesEvaluated: 0 };
    }

    if (raceRes && raceRes.choice) {
      if (this.cached && this.cached.turn === req.turn) {
        this.cached = null;
      }
      return raceRes;
    }

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const choice = fallbackFn();
    const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return { choice, ms, fallback: true, timedOut: false, nodesEvaluated: 1 };
  }

  dispose(): void {
    if (this.inflight) {
      this.inflight.resolve(null);
      this.inflight = null;
    }
    this.cached = null;
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // ignore
      }
      this.worker = null;
    }
  }
}
