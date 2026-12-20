import type { DifficultyPreset } from './constants.js';

export type BattleRole =
  | 'GYM'
  | 'ELITE'
  | 'CHAMPION'
  | 'RIVAL'
  | 'TEAM_BOSS'
  | 'OTHER';

export type TargetBattleRole = Exclude<BattleRole, 'OTHER'>;

export type AiTierId = 'T0' | 'T1' | 'T2' | 'T3';

export interface RevealedMonIntelSnapshot {
  speciesId: string;
  moves: string[];
  ability?: string;
  item?: string | null;
  teraType?: string;
  lastSeenStage: number;
}

export interface AiPlayerModelSnapshot {
  v: 1;
  switchUnderThreat: [number, number];
  protectRepeat: [number, number];
  healLowHp: [number, number];
  battles: number;
  updatedAt: number;
}

export interface AiHabitDelta {
  switchUnderThreat: [number, number];
  protectRepeat: [number, number];
  healLowHp: [number, number];
}

export interface AiBattleTelemetry {
  aiConfigVersion: string;
  battleRole: BattleRole;
  difficulty: DifficultyPreset;
  tier: AiTierId;
  outcome: 'WIN' | 'LOSE' | 'FLED' | 'CAUGHT';
  turns: number;
  playerRemaining: number;
  avgDecisionMs: number;
  p95DecisionMs: number;
  timeoutCount: number;
  fallbackCount: number;
}

export interface AiBattleReport {
  habitDelta?: AiHabitDelta;
  rivalIntelDelta?: Record<string, RevealedMonIntelSnapshot>;
  telemetry?: AiBattleTelemetry;
}

export interface AiTierParams {
  engine: 'legacy' | 'search';
  aiK?: number;
  oppK?: number;
  seeds?: number;
  endgameDepth?: number;
  temperature?: number;
  nodeBudget?: number;
}

export interface AiEvalWeights {
  hp: number;
  alive: number;
  speed: number;
  boost: number;
  hazard: number;
  status: number;
  gimmick: number;
  matchup: number;
  aceProtect: number;
  playerHealReserve: number;
}

export interface AiSetInferenceConfig {
  competitiveWeight: number;
  levelUpWeight: number;
  tmWeight: number;
  riskBlend: number;
}

export interface AiRoleOverride {
  temperatureBoost?: number;
  earlyStageNodeScale?: number;
}

export interface AiRemoteConfig {
  version: string;
  killSwitch: boolean;
  rivalCrossBattleMemory: boolean;
  includeTeamAdmin: boolean;
  rollout: {
    percent: number;
    salt: string;
  };
  roles: Record<TargetBattleRole, Record<DifficultyPreset, AiTierId>>;
  roleOverrides?: Partial<Record<TargetBattleRole, AiRoleOverride>>;
  tiers: Record<AiTierId, AiTierParams>;
  hardTimeoutMs: number;
  evalWeights: AiEvalWeights;
  playerModelPrior: {
    switchUnderThreat: [number, number];
    protectRepeat: [number, number];
    healLowHp: [number, number];
  };
  setInference: AiSetInferenceConfig;
}
