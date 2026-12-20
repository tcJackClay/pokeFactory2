import {
  DEFAULT_AI_REMOTE_CONFIG,
  sanitizeAiRemoteConfig,
  type AiRemoteConfig,
  type AiTierId,
  type AiTierParams,
  type BattleRole,
  type DifficultyPreset,
  type TargetBattleRole,
} from '@rogue/shared';

export { DEFAULT_AI_REMOTE_CONFIG, sanitizeAiRemoteConfig };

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
