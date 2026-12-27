import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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

function getDataDir(): string {
  return process.env.ROGUE_AI_DATA_DIR
    ? path.resolve(process.env.ROGUE_AI_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
}

function getAiConfigFile(): string {
  return path.join(getDataDir(), 'ai-config.json');
}

function getAiTelemetryFile(): string {
  return path.join(getDataDir(), 'ai-telemetry.json');
}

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

let cachedConfigPath = '';
let cachedConfigMtime = -1;
let cachedConfig: AiRemoteConfig = DEFAULT_AI_REMOTE_CONFIG;
let cachedEtag = computeConfigEtag(DEFAULT_AI_REMOTE_CONFIG);

function computeConfigEtag(cfg: AiRemoteConfig): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(cfg))
    .digest('hex')
    .slice(0, 16);
  return `W/"${cfg.version}-${hash}"`;
}

export function getActiveAiRemoteConfig(): { config: AiRemoteConfig; etag: string } {
  const cfgFile = getAiConfigFile();
  try {
    if (fs.existsSync(cfgFile)) {
      const stat = fs.statSync(cfgFile);
      if (cfgFile !== cachedConfigPath || stat.mtimeMs !== cachedConfigMtime) {
        const raw = JSON.parse(fs.readFileSync(cfgFile, 'utf8')) as unknown;
        cachedConfig = sanitizeAiRemoteConfig(raw);
        cachedEtag = computeConfigEtag(cachedConfig);
        cachedConfigPath = cfgFile;
        cachedConfigMtime = stat.mtimeMs;
      }
      return { config: cachedConfig, etag: cachedEtag };
    }
  } catch {
    // Fall back safely to default compiled config on disk/JSON error
  }
  if (cachedConfigPath !== cfgFile || cachedConfigMtime !== 0) {
    cachedConfig = DEFAULT_AI_REMOTE_CONFIG;
    cachedEtag = computeConfigEtag(DEFAULT_AI_REMOTE_CONFIG);
    cachedConfigPath = cfgFile;
    cachedConfigMtime = 0;
  }
  return { config: cachedConfig, etag: cachedEtag };
}

// ==================== Habit Model & Rival Intel Merging (C3, C7) ====================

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
    // Keep most recently observed moves first, capped at 8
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

  // Cap total tracked mons per run at 12 (evicting oldest lastSeenStage)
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

// ==================== Telemetry Aggregation (P9) ====================

const telemetryBuckets = new Map<string, AiTelemetryBucket>();
let loadedTelemetryPath = '';

function loadTelemetryOnce(): void {
  const telemetryFile = getAiTelemetryFile();
  if (loadedTelemetryPath === telemetryFile) return;
  telemetryBuckets.clear();
  loadedTelemetryPath = telemetryFile;
  try {
    if (!fs.existsSync(telemetryFile)) return;
    const raw = JSON.parse(fs.readFileSync(telemetryFile, 'utf8')) as AiTelemetryBucket[];
    if (Array.isArray(raw)) {
      for (const b of raw) {
        if (b && b.aiConfigVersion && b.battleRole && b.difficulty) {
          telemetryBuckets.set(`${b.aiConfigVersion}|${b.battleRole}|${b.difficulty}`, b);
        }
      }
    }
  } catch {
    // ignore corrupted telemetry cache
  }
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
let telemetryDirty = false;

export function flushAiTelemetryNow(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!telemetryDirty) return;
  telemetryDirty = false;
  try {
    const dir = getDataDir();
    const targetFile = getAiTelemetryFile();
    fs.mkdirSync(dir, { recursive: true });
    const tmpFile = `${targetFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(Array.from(telemetryBuckets.values()), null, 2), 'utf8');
    fs.renameSync(tmpFile, targetFile);
  } catch {
    // non-fatal
  }
}

function scheduleTelemetryFlush(): void {
  telemetryDirty = true;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushAiTelemetryNow();
  }, 3000);
  if (typeof flushTimer.unref === 'function') {
    flushTimer.unref();
  }
}

const MAX_TELEMETRY_BUCKETS = 96;
const VALID_ROLES = new Set<BattleRole>(['GYM', 'ELITE', 'CHAMPION', 'RIVAL', 'TEAM_BOSS', 'OTHER']);
const VALID_DIFFS = new Set<DifficultyPreset>(['EASY', 'AVERAGE', 'BRUTAL']);

function evictStaleTelemetryBucketIfNeeded(activeVersion: string): boolean {
  if (telemetryBuckets.size < MAX_TELEMETRY_BUCKETS) return true;
  let victimKey: string | null = null;
  let victimUpdatedAt = Infinity;
  // Prefer evicting the oldest non-active-version bucket so current-version telemetry is never starved
  for (const [k, b] of telemetryBuckets.entries()) {
    if (b.aiConfigVersion !== activeVersion && b.updatedAt < victimUpdatedAt) {
      victimUpdatedAt = b.updatedAt;
      victimKey = k;
    }
  }
  if (!victimKey) {
    for (const [k, b] of telemetryBuckets.entries()) {
      if (b.updatedAt < victimUpdatedAt) {
        victimUpdatedAt = b.updatedAt;
        victimKey = k;
      }
    }
  }
  if (victimKey) {
    telemetryBuckets.delete(victimKey);
    return true;
  }
  return false;
}

export function recordAiBattleTelemetry(
  t: AiBattleTelemetry | undefined,
  opts?: { enforceActiveVersion?: boolean }
): void {
  if (!t || typeof t !== 'object') return;
  if (!t.aiConfigVersion || !t.battleRole || !t.difficulty) return;
  if (!VALID_ROLES.has(t.battleRole) || !VALID_DIFFS.has(t.difficulty)) return;
  const cleanVer = String(t.aiConfigVersion).trim().slice(0, 64);
  const activeVersion = getActiveAiRemoteConfig().config.version;
  if (opts?.enforceActiveVersion) {
    if (cleanVer !== activeVersion && cleanVer !== DEFAULT_AI_REMOTE_CONFIG.version) return;
  }
  loadTelemetryOnce();
  const key = `${cleanVer}|${t.battleRole}|${t.difficulty}`;
  if (!telemetryBuckets.has(key) && !evictStaleTelemetryBucketIfNeeded(activeVersion)) return;
  const cur: AiTelemetryBucket = telemetryBuckets.get(key) ?? {
    aiConfigVersion: cleanVer,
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

  telemetryBuckets.set(key, cur);
  scheduleTelemetryFlush();
}

export function getAiTelemetrySummary(versionFilter?: string) {
  loadTelemetryOnce();
  const list = Array.from(telemetryBuckets.values()).filter(
    (b) => !versionFilter || b.aiConfigVersion === versionFilter
  );
  return list.map((b) => ({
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
