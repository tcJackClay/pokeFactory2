import type {
  AiEvalWeights,
  AiRemoteConfig,
  AiRoleOverride,
  AiSetInferenceConfig,
  AiTierId,
  AiTierParams,
  TargetBattleRole,
} from './ai.js';
import type { DifficultyPreset } from './constants.js';

export const DEFAULT_AI_REMOTE_CONFIG: AiRemoteConfig = {
  version: '2026.12.20-v2',
  killSwitch: false,
  rivalCrossBattleMemory: true,
  includeTeamAdmin: false,
  rollout: {
    percent: 100,
    salt: 'ai-v2',
  },
  roles: {
    GYM: { EASY: 'T1', AVERAGE: 'T2', BRUTAL: 'T3' },
    ELITE: { EASY: 'T1', AVERAGE: 'T2', BRUTAL: 'T3' },
    CHAMPION: { EASY: 'T1', AVERAGE: 'T2', BRUTAL: 'T3' },
    RIVAL: { EASY: 'T1', AVERAGE: 'T2', BRUTAL: 'T3' },
    TEAM_BOSS: { EASY: 'T1', AVERAGE: 'T2', BRUTAL: 'T3' },
  },
  roleOverrides: {
    GYM: { temperatureBoost: 0.0, earlyStageNodeScale: 1.0 },
  },
  tiers: {
    T0: { engine: 'legacy' },
    T1: {
      engine: 'search',
      aiK: 3,
      oppK: 3,
      seeds: 1,
      endgameDepth: 1,
      temperature: 0.6,
      nodeBudget: 24,
    },
    T2: {
      engine: 'search',
      aiK: 4,
      oppK: 4,
      seeds: 2,
      endgameDepth: 2,
      temperature: 0.3,
      nodeBudget: 64,
    },
    T3: {
      engine: 'search',
      aiK: 6,
      oppK: 5,
      seeds: 2,
      endgameDepth: 3,
      temperature: 0.1,
      nodeBudget: 160,
    },
  },
  hardTimeoutMs: 1800,
  evalWeights: {
    hp: 1.65,
    alive: 0.26,
    speed: 0.38,
    boost: 0.42,
    hazard: 0.38,
    status: 0.32,
    gimmick: 0.42,
    matchup: 0.48,
    aceProtect: 0.28,
    playerHealReserve: 0.18,
  },
  playerModelPrior: {
    switchUnderThreat: [3, 5],
    protectRepeat: [1, 8],
    healLowHp: [2, 4],
  },
  setInference: {
    competitiveWeight: 0.35,
    levelUpWeight: 0.5,
    tmWeight: 0.15,
    riskBlend: 0.3,
  },
};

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
