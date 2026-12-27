import {
  DEFAULT_AI_REMOTE_CONFIG,
  sanitizeAiRemoteConfig,
  type AiBattleTelemetry,
  type AiHabitDelta,
  type AiPlayerModelSnapshot,
  type AiRemoteConfig,
  type BattleRole,
  type DifficultyPreset,
  type RevealedMonIntelSnapshot,
} from '@rogue/shared';
import { sha256Hex } from './cryptoCompat.js';

export interface AiTelemetryBucket {
  aiConfigVersion: string;
  battleRole: BattleRole;
  difficulty: DifficultyPreset;
  samples: number;
  playerWins: number;
  playerLosses: number;
  otherOutcomes: number;
  turnsSum: number;
  playerRemainingSum: number;
  avgDecisionMsSum: number;
  p95DecisionMsMax: number;
  timeoutCount: number;
  fallbackCount: number;
  updatedAt: number;
}

let activeRemoteConfig: AiRemoteConfig = structuredClone(DEFAULT_AI_REMOTE_CONFIG);
let activeRemoteEtag = computeConfigEtag(activeRemoteConfig);

function computeConfigEtag(cfg: AiRemoteConfig): string {
  const hash = sha256Hex(JSON.stringify(cfg)).slice(0, 16);
  return `W/"${cfg.version}-${hash}"`;
}

export function setLocalAiRemoteConfig(raw: unknown): { config: AiRemoteConfig; etag: string } {
  activeRemoteConfig = sanitizeAiRemoteConfig(raw);
  activeRemoteEtag = computeConfigEtag(activeRemoteConfig);
  return { config: activeRemoteConfig, etag: activeRemoteEtag };
}

export function getLocalAiRemoteConfig(): { config: AiRemoteConfig; etag: string } {
  return { config: activeRemoteConfig, etag: activeRemoteEtag };
}

function clampDeltaPair(pair: unknown): [number, number] {
  if (!Array.isArray(pair) || pair.length < 2) return [0, 0];
  const a = typeof pair[0] === 'number' && Number.isFinite(pair[0]) ? Math.max(0, Math.min(30, Math.round(pair[0]))) : 0;
  const b = typeof pair[1] === 'number' && Number.isFinite(pair[1]) ? Math.max(0, Math.min(30, Math.round(pair[1]))) : 0;
  return [a, b];
}

function decayMergePair(
  prev: [number, number] | undefined,
  delta: [number, number]
): [number, number] {
  const p0 = prev ? Math.max(0, Math.min(200, prev[0])) * 0.9 : 0;
  const p1 = prev ? Math.max(0, Math.min(200, prev[1])) * 0.9 : 0;
  return [
    Math.min(200, Math.round((p0 + delta[0]) * 100) / 100),
    Math.min(200, Math.round((p1 + delta[1]) * 100) / 100),
  ];
}

export function mergeAiHabitDelta(
  existing: AiPlayerModelSnapshot | undefined,
  delta: AiHabitDelta | undefined
): AiPlayerModelSnapshot | undefined {
  if (!delta) return existing;
  const sw = clampDeltaPair(delta.switchUnderThreat);
  const pr = clampDeltaPair(delta.protectRepeat);
  const hl = clampDeltaPair(delta.healLowHp);
  const hasAny = sw[0] + sw[1] + pr[0] + pr[1] + hl[0] + hl[1] > 0;
  if (!hasAny) return existing;

  return {
    v: 1,
    switchUnderThreat: decayMergePair(existing?.switchUnderThreat, sw),
    protectRepeat: decayMergePair(existing?.protectRepeat, pr),
    healLowHp: decayMergePair(existing?.healLowHp, hl),
    battles: (existing?.battles ?? 0) + 1,
    updatedAt: Date.now(),
  };
}

export function mergeRivalIntelDelta(
  existing: Record<string, RevealedMonIntelSnapshot> | undefined,
  delta: Record<string, RevealedMonIntelSnapshot> | undefined
): Record<string, RevealedMonIntelSnapshot> | undefined {
  if (!delta || typeof delta !== 'object') return existing;
  const entries = Object.entries(delta);
  if (entries.length === 0) return existing;

  const merged: Record<string, RevealedMonIntelSnapshot> = { ...(existing ?? {}) };
  for (const [rawUid, snap] of entries) {
    if (!rawUid || rawUid.length > 64 || !snap || typeof snap !== 'object') continue;
    const prev = merged[rawUid];
    const cleanMoves = Array.isArray(snap.moves)
      ? snap.moves
          .filter((m): m is string => typeof m === 'string' && m.length > 0 && m.length <= 40)
          .map((m) => m.toLowerCase().replace(/[^a-z0-9]/g, ''))
          .filter(Boolean)
      : [];
    const prevMoves = prev?.moves ?? [];
    const combinedMoves: string[] = [];
    for (const m of [...cleanMoves, ...prevMoves]) {
      if (!combinedMoves.includes(m)) combinedMoves.push(m);
      if (combinedMoves.length >= 8) break;
    }
    const speciesId =
      typeof snap.speciesId === 'string' && snap.speciesId.length > 0 && snap.speciesId.length <= 48
        ? snap.speciesId.toLowerCase().replace(/[^a-z0-9-]/g, '')
        : prev?.speciesId ?? '';
    if (!speciesId) continue;

    merged[rawUid] = {
      speciesId,
      moves: combinedMoves,
      ability:
        typeof snap.ability === 'string' && snap.ability.length <= 48
          ? snap.ability
          : prev?.ability,
      item:
        snap.item === null
          ? null
          : typeof snap.item === 'string' && snap.item.length <= 48
            ? snap.item
            : prev?.item,
      teraType:
        typeof snap.teraType === 'string' && snap.teraType.length <= 24
          ? snap.teraType
          : prev?.teraType,
      lastSeenStage:
        typeof snap.lastSeenStage === 'number' && Number.isFinite(snap.lastSeenStage)
          ? Math.max(0, Math.min(20, Math.round(snap.lastSeenStage)))
          : prev?.lastSeenStage ?? 0,
    };
  }

  const keys = Object.keys(merged);
  if (keys.length > 12) {
    keys.sort((a, b) => (merged[b]?.lastSeenStage ?? 0) - (merged[a]?.lastSeenStage ?? 0));
    const trimmed: Record<string, RevealedMonIntelSnapshot> = {};
    for (const k of keys.slice(0, 12)) {
      trimmed[k] = merged[k];
    }
    return trimmed;
  }
  return merged;
}

const MAX_TELEMETRY_BUCKETS = 96;
const localTelemetryBuckets = new Map<string, AiTelemetryBucket>();

export function recordLocalAiTelemetry(t: AiBattleTelemetry | undefined): void {
  if (!t || typeof t !== 'object') return;
  if (!t.aiConfigVersion || !t.battleRole || !t.difficulty) return;
  const key = `${t.aiConfigVersion}|${t.battleRole}|${t.difficulty}`;
  if (!localTelemetryBuckets.has(key) && localTelemetryBuckets.size >= MAX_TELEMETRY_BUCKETS) {
    let victimKey: string | null = null;
    let victimAt = Infinity;
    for (const [k, b] of localTelemetryBuckets.entries()) {
      if (b.aiConfigVersion !== activeRemoteConfig.version && b.updatedAt < victimAt) {
        victimAt = b.updatedAt;
        victimKey = k;
      }
    }
    if (!victimKey) {
      for (const [k, b] of localTelemetryBuckets.entries()) {
        if (b.updatedAt < victimAt) {
          victimAt = b.updatedAt;
          victimKey = k;
        }
      }
    }
    if (victimKey) localTelemetryBuckets.delete(victimKey);
    else return;
  }
  const cur: AiTelemetryBucket = localTelemetryBuckets.get(key) ?? {
    aiConfigVersion: String(t.aiConfigVersion).slice(0, 64),
    battleRole: t.battleRole,
    difficulty: t.difficulty,
    samples: 0,
    playerWins: 0,
    playerLosses: 0,
    otherOutcomes: 0,
    turnsSum: 0,
    playerRemainingSum: 0,
    avgDecisionMsSum: 0,
    p95DecisionMsMax: 0,
    timeoutCount: 0,
    fallbackCount: 0,
    updatedAt: Date.now(),
  };

  cur.samples += 1;
  if (t.outcome === 'WIN') cur.playerWins += 1;
  else if (t.outcome === 'LOSE') cur.playerLosses += 1;
  else cur.otherOutcomes += 1;

  cur.turnsSum += Math.max(0, Math.min(200, Number(t.turns) || 0));
  cur.playerRemainingSum += Math.max(0, Math.min(6, Number(t.playerRemaining) || 0));
  cur.avgDecisionMsSum += Math.max(0, Math.min(10000, Number(t.avgDecisionMs) || 0));
  cur.p95DecisionMsMax = Math.max(cur.p95DecisionMsMax, Math.max(0, Math.min(10000, Number(t.p95DecisionMs) || 0)));
  cur.timeoutCount += Math.max(0, Math.min(200, Number(t.timeoutCount) || 0));
  cur.fallbackCount += Math.max(0, Math.min(200, Number(t.fallbackCount) || 0));
  cur.updatedAt = Date.now();
  localTelemetryBuckets.set(key, cur);
}

export function getLocalAiTelemetrySummary(versionFilter?: string) {
  return Array.from(localTelemetryBuckets.values())
    .filter((b) => !versionFilter || b.aiConfigVersion === versionFilter)
    .map((b) => ({
      aiConfigVersion: b.aiConfigVersion,
      battleRole: b.battleRole,
      difficulty: b.difficulty,
      samples: b.samples,
      playerClearRate: b.samples > 0 ? Number((b.playerWins / b.samples).toFixed(4)) : 0,
      avgTurns: b.samples > 0 ? Number((b.turnsSum / b.samples).toFixed(1)) : 0,
      avgPlayerRemaining: b.samples > 0 ? Number((b.playerRemainingSum / b.samples).toFixed(2)) : 0,
      avgDecisionMs: b.samples > 0 ? Number((b.avgDecisionMsSum / b.samples).toFixed(1)) : 0,
      p95DecisionMsMax: Number(b.p95DecisionMsMax.toFixed(1)),
      timeoutRate: b.samples > 0 ? Number((b.timeoutCount / Math.max(1, b.turnsSum)).toFixed(4)) : 0,
      fallbackCount: b.fallbackCount,
      updatedAt: b.updatedAt,
    }));
}
