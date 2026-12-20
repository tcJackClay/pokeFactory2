import type {
  AiEvalWeights,
  AiRemoteConfig,
  AiRoleOverride,
  AiSetInferenceConfig,
  AiTierId,
  AiTierParams,
  BattleRole,
  DifficultyPreset,
  TargetBattleRole,
} from '@rogue/shared';
import { DEFAULT_AI_REMOTE_CONFIG } from './defaultConfig.js';

const TARGET_ROLES: readonly TargetBattleRole[] = ['GYM', 'ELITE', 'CHAMPION', 'RIVAL', 'TEAM_BOSS'];
const DIFFICULTIES: readonly DifficultyPreset[] = ['EASY', 'AVERAGE', 'BRUTAL'];
const TIER_IDS: readonly AiTierId[] = ['T0', 'T1', 'T2', 'T3'];

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clampNum(v, min, max, fallback));
}

function clampPair(v: unknown, fallback: [number, number]): [number, number] {
  if (!Array.isArray(v) || v.length < 2) return [fallback[0], fallback[1]];
  return [
    clampNum(v[0], 0.5, 50, fallback[0]),
    clampNum(v[1], 0.5, 50, fallback[1]),
  ];
}

function isTierId(v: unknown): v is AiTierId {
  return typeof v === 'string' && (TIER_IDS as readonly string[]).includes(v);
}

export function sanitizeAiRemoteConfig(raw: unknown): AiRemoteConfig {
  const base = DEFAULT_AI_REMOTE_CONFIG;
  if (!raw || typeof raw !== 'object') {
    return structuredClone(base);
  }
  const obj = raw as Record<string, unknown>;

  const version =
    typeof obj.version === 'string' && obj.version.trim().length > 0 && obj.version.length <= 64
      ? obj.version.trim()
      : base.version;

  const rolloutObj = (obj.rollout && typeof obj.rollout === 'object' ? obj.rollout : {}) as Record<string, unknown>;
  const rollout = {
    percent: clampInt(rolloutObj.percent, 0, 100, base.rollout.percent),
    salt:
      typeof rolloutObj.salt === 'string' && rolloutObj.salt.length > 0 && rolloutObj.salt.length <= 48
        ? rolloutObj.salt
        : base.rollout.salt,
  };

  const rolesRaw = (obj.roles && typeof obj.roles === 'object' ? obj.roles : {}) as Record<string, unknown>;
  const roles = {} as Record<TargetBattleRole, Record<DifficultyPreset, AiTierId>>;
  for (const role of TARGET_ROLES) {
    const rRaw = (rolesRaw[role] && typeof rolesRaw[role] === 'object' ? rolesRaw[role] : {}) as Record<string, unknown>;
    roles[role] = {} as Record<DifficultyPreset, AiTierId>;
    for (const diff of DIFFICULTIES) {
      roles[role][diff] = isTierId(rRaw[diff]) ? rRaw[diff] : base.roles[role][diff];
    }
  }

  const overridesRaw = (obj.roleOverrides && typeof obj.roleOverrides === 'object' ? obj.roleOverrides : {}) as Record<
    string,
    unknown
  >;
  const roleOverrides: Partial<Record<TargetBattleRole, AiRoleOverride>> = {};
  for (const role of TARGET_ROLES) {
    const ov = overridesRaw[role];
    if (ov && typeof ov === 'object') {
      const ovObj = ov as Record<string, unknown>;
      roleOverrides[role] = {
        temperatureBoost: clampNum(ovObj.temperatureBoost, 0, 1.5, 0),
        earlyStageNodeScale: clampNum(ovObj.earlyStageNodeScale, 0.25, 1.5, 1.0),
      };
    }
  }

  const tiersRaw = (obj.tiers && typeof obj.tiers === 'object' ? obj.tiers : {}) as Record<string, unknown>;
  const tiers = {} as Record<AiTierId, AiTierParams>;
  for (const tid of TIER_IDS) {
    const bTier = base.tiers[tid];
    const tRaw = (tiersRaw[tid] && typeof tiersRaw[tid] === 'object' ? tiersRaw[tid] : {}) as Record<string, unknown>;
    const engine: 'legacy' | 'search' =
      tid === 'T0' ? 'legacy' : tRaw.engine === 'legacy' || tRaw.engine === 'search' ? tRaw.engine : bTier.engine;
    if (engine === 'legacy') {
      tiers[tid] = { engine: 'legacy' };
    } else {
      tiers[tid] = {
        engine: 'search',
        aiK: clampInt(tRaw.aiK, 1, 10, bTier.aiK ?? 4),
        oppK: clampInt(tRaw.oppK, 1, 8, bTier.oppK ?? 4),
        seeds: clampInt(tRaw.seeds, 1, 4, bTier.seeds ?? 1),
        endgameDepth: clampInt(tRaw.endgameDepth, 0, 4, bTier.endgameDepth ?? 1),
        temperature: clampNum(tRaw.temperature, 0.02, 2.0, bTier.temperature ?? 0.3),
        nodeBudget: clampInt(tRaw.nodeBudget, 0, 240, bTier.nodeBudget ?? 64),
      };
    }
  }

  const ewRaw = (obj.evalWeights && typeof obj.evalWeights === 'object' ? obj.evalWeights : {}) as Record<string, unknown>;
  const evalWeights: AiEvalWeights = {
    hp: clampNum(ewRaw.hp, 0, 5, base.evalWeights.hp),
    alive: clampNum(ewRaw.alive, 0, 5, base.evalWeights.alive),
    speed: clampNum(ewRaw.speed, 0, 5, base.evalWeights.speed),
    boost: clampNum(ewRaw.boost, 0, 5, base.evalWeights.boost),
    hazard: clampNum(ewRaw.hazard, 0, 5, base.evalWeights.hazard),
    status: clampNum(ewRaw.status, 0, 5, base.evalWeights.status),
    gimmick: clampNum(ewRaw.gimmick, 0, 5, base.evalWeights.gimmick),
    matchup: clampNum(ewRaw.matchup, 0, 5, base.evalWeights.matchup),
    aceProtect: clampNum(ewRaw.aceProtect, 0, 5, base.evalWeights.aceProtect),
    playerHealReserve: clampNum(ewRaw.playerHealReserve, 0, 5, base.evalWeights.playerHealReserve),
  };

  const priorRaw = (obj.playerModelPrior && typeof obj.playerModelPrior === 'object'
    ? obj.playerModelPrior
    : {}) as Record<string, unknown>;
  const playerModelPrior = {
    switchUnderThreat: clampPair(priorRaw.switchUnderThreat, base.playerModelPrior.switchUnderThreat),
    protectRepeat: clampPair(priorRaw.protectRepeat, base.playerModelPrior.protectRepeat),
    healLowHp: clampPair(priorRaw.healLowHp, base.playerModelPrior.healLowHp),
  };

  const setRaw = (obj.setInference && typeof obj.setInference === 'object' ? obj.setInference : {}) as Record<
    string,
    unknown
  >;
  const rawComp = clampNum(setRaw.competitiveWeight, 0, 1, base.setInference.competitiveWeight);
  const rawLvl = clampNum(setRaw.levelUpWeight, 0, 1, base.setInference.levelUpWeight);
  const rawTm = clampNum(setRaw.tmWeight, 0, 1, base.setInference.tmWeight);
  const sumW = rawComp + rawLvl + rawTm;
  const setInference: AiSetInferenceConfig =
    sumW > 0.0001
      ? {
          competitiveWeight: rawComp / sumW,
          levelUpWeight: rawLvl / sumW,
          tmWeight: rawTm / sumW,
          riskBlend: clampNum(setRaw.riskBlend, 0, 1, base.setInference.riskBlend),
        }
      : { ...base.setInference };

  return {
    version,
    killSwitch: typeof obj.killSwitch === 'boolean' ? obj.killSwitch : base.killSwitch,
    rivalCrossBattleMemory:
      typeof obj.rivalCrossBattleMemory === 'boolean' ? obj.rivalCrossBattleMemory : base.rivalCrossBattleMemory,
    includeTeamAdmin:
      typeof obj.includeTeamAdmin === 'boolean' ? obj.includeTeamAdmin : base.includeTeamAdmin,
    rollout,
    roles,
    roleOverrides,
    tiers,
    hardTimeoutMs: clampInt(obj.hardTimeoutMs, 300, 3000, base.hardTimeoutMs),
    evalWeights,
    playerModelPrior,
    setInference,
  };
}

export function isProfileInRollout(
  profileId: string | undefined,
  rollout: AiRemoteConfig['rollout']
): boolean {
  if (rollout.percent >= 100) return true;
  if (rollout.percent <= 0) return false;
  const key = `${profileId || 'anon'}:${rollout.salt}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 100) < rollout.percent;
}

export function resolveEffectiveBattleRole(
  battleRole: BattleRole | undefined,
  isTeamAdmin: boolean | undefined,
  config: AiRemoteConfig
): BattleRole {
  if (isTeamAdmin && config.includeTeamAdmin) {
    return 'TEAM_BOSS';
  }
  return battleRole ?? 'OTHER';
}

export interface ResolvedAiTier {
  role: BattleRole;
  tierId: AiTierId;
  params: AiTierParams;
  config: AiRemoteConfig;
}

export function resolveEffectiveAiTier(opts: {
  battleRole?: BattleRole;
  isTeamAdmin?: boolean;
  difficulty?: DifficultyPreset;
  stage?: number;
  profileId?: string;
  config?: AiRemoteConfig;
}): ResolvedAiTier {
  const cfg = opts.config ? sanitizeAiRemoteConfig(opts.config) : DEFAULT_AI_REMOTE_CONFIG;
  const role = resolveEffectiveBattleRole(opts.battleRole, opts.isTeamAdmin, cfg);

  if (cfg.killSwitch || role === 'OTHER' || !isProfileInRollout(opts.profileId, cfg.rollout)) {
    return {
      role,
      tierId: 'T0',
      params: { engine: 'legacy' },
      config: cfg,
    };
  }

  const diff: DifficultyPreset = opts.difficulty ?? 'AVERAGE';
  const tierId = cfg.roles[role]?.[diff] ?? 'T0';
  const rawParams = cfg.tiers[tierId] ?? { engine: 'legacy' };
  if (rawParams.engine === 'legacy') {
    return { role, tierId: 'T0', params: { engine: 'legacy' }, config: cfg };
  }

  const ov = cfg.roleOverrides?.[role];
  const params: AiTierParams = { ...rawParams };
  if (ov) {
    if (typeof ov.temperatureBoost === 'number' && ov.temperatureBoost > 0) {
      params.temperature = Math.min(2.0, (params.temperature ?? 0.3) + ov.temperatureBoost);
    }
    if (
      typeof ov.earlyStageNodeScale === 'number' &&
      ov.earlyStageNodeScale !== 1.0 &&
      (opts.stage ?? 99) <= 2
    ) {
      params.nodeBudget = Math.max(8, Math.round((params.nodeBudget ?? 64) * ov.earlyStageNodeScale));
    }
  }

  return { role, tierId, params, config: cfg };
}

/**
 * Resolves exact `BattleRole` for map nodes (AdventureMapPage / server settlement).
 * Explicitly maps:
 * - BOSS stage 0..7 -> GYM
 * - BOSS stage 8..11 -> ELITE
 * - BOSS stage 12 -> CHAMPION
 * - BOSS stage 13 -> RIVAL (authentic GBA True Final Boss Rival)
 * - MINIBOSS -> RIVAL (server generates roomType='RIVAL')
 * - everything else -> OTHER
 */
export function resolveMapNodeBattleRole(roomType: string | undefined, stage: number): BattleRole {
  if (roomType === 'BOSS') {
    if (stage <= 7) return 'GYM';
    if (stage <= 11) return 'ELITE';
    if (stage === 12) return 'CHAMPION';
    return 'RIVAL';
  }
  if (roomType === 'MINIBOSS') {
    return 'RIVAL';
  }
  return 'OTHER';
}
