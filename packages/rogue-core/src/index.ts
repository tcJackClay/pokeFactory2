import {
  GYM_FIRST_LEVEL_CAP,
  GYM_LEVEL_CAP_JUMP,
  type AdventureNode,
  type CampaignId,
  type DifficultyPreset,
  type RoomType,
  type RunSchedule,
  type RunScoreBreakdown,
  type RunSettlementSummary,
  type RunState,
} from '@rogue/shared';

export * from './shop.js';
export * from './items.js';
export * from './masteryAchievements.js';
export * from './achievements.js';
export * from './cosmetics.js';
export * from './generations.js';
export * from './charms.js';
export * from './characterCards.js';
export * from './campaigns.js';
export * from './hubUpgrades.js';
export * from './pcBox.js';
export * from './trainerRank.js';
export * from './gameshowPrizes.js';
export * from './safariThrowGuard.js';
export * from './uiThemes.js';
export * from './trainerLooks.js';
export * from './seasonalEvents.js';

export function getSelectableNodeIds(run: RunState): string[] {
  if (run.status !== 'ACTIVE') return [];
  if (
    run.activeNodeId &&
    !run.completedNodeIds.includes(run.activeNodeId) &&
    run.nodes.some((n) => n.id === run.activeNodeId)
  ) {
    return [run.activeNodeId];
  }
  if (!run.currentNodeId) {
    return run.nodes.filter((n) => n.depth === 0).map((n) => n.id);
  }
  const current = run.nodes.find((n) => n.id === run.currentNodeId);
  if (!current) return [];
  return current.nextIds.filter((id) => !run.completedNodeIds.includes(id));
}

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: string): () => number {
  let a = hashSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_LEVEL_OFFSET_STEP = 4;

/**
 * Authentic Emerald Rogue 2.0 level cap curve (mirrors rogue_trainers.c:322-348):
 * - Stage 0..7 (Gym 1..8): 15, 25, 35, 45, 55, 65, 75, 85
 * - Stage 8..11 (Elite Four 1..4): 88, 91, 94, 97
 * - Stage 12+ (Champion / Final Champion / Victory Lap): 100
 */
export function getLevelCapForStage(bossStageIndex: number): number {
  if (bossStageIndex < 8) {
    return Math.min(100, GYM_FIRST_LEVEL_CAP + bossStageIndex * GYM_LEVEL_CAP_JUMP);
  }
  if (bossStageIndex < 12) {
    const gymLastLvlCap = GYM_FIRST_LEVEL_CAP + GYM_LEVEL_CAP_JUMP * 7; // 85
    const eliteLvlRange = 100 - gymLastLvlCap; // 15
    const eliteLvlJump = Math.floor(eliteLvlRange / 5); // 3
    return Math.min(100, gymLastLvlCap + eliteLvlJump * (bossStageIndex - 7)); // 88, 91, 94, 97
  }
  return 100;
}

export function getInitialLevelOffset(levelCap: number, startLevel: number): number {
  return Math.max(0, Math.min(3, levelCap - startLevel));
}

export function getSoftLevelCap(levelCap: number, levelOffset?: number): number {
  const offset = Math.max(0, Math.floor(levelOffset ?? 0));
  return Math.max(5, Math.min(levelCap, levelCap - offset));
}

type RunRules = Pick<RunState,
  'campaignId' | 'battleFormat' | 'difficulty' | 'patchMode' | 'configLab' |
  'seasonalEventId' | 'victoryLap' | 'victoryLapCount'
>;

export function isStandardAverageSinglesRun(run: RunRules): boolean {
  return run.campaignId === 'standard' && run.difficulty === 'AVERAGE' && run.battleFormat === 'SINGLES' &&
    !run.patchMode && !run.configLab?.rainbowMode && !run.seasonalEventId &&
    !run.victoryLap?.active && !run.victoryLapCount;
}

// Player battle EXP only. The run's soft cap still drives opponents, catch-up sync and the next step.
export function getPlayerBattleExpCap(
  run: RunRules & Pick<RunState, 'stage' | 'levelCap' | 'softLevelCap'>,
  doubles = false
): number {
  const cap = run.softLevelCap ?? run.levelCap;
  if (run.stage === 2 && run.levelCap === 35 && cap === 29 && !doubles &&
      !run.configLab?.overLevel && isStandardAverageSinglesRun(run)) {
    return 30;
  }
  return cap;
}

/**
 * Non-Boss free catch-up level-sync anchor:
 * Strictly caps progress sync at min(softLevelCap, highestAlivePartyLevel), so:
 * - Fresh runs with 0 battles never grant free levels before fighting;
 * - Newly caught lower-level teammates can immediately catch up to the active lead;
 * - Rare-Candy over-leveled teammates NEVER drag other teammates above softLevelCap.
 */
export function getProgressSyncTargetLevel(
  run: Pick<RunState, 'levelCap' | 'softLevelCap' | 'party'>
): number {
  const hardCap = Math.max(5, Math.min(100, Math.floor(run.levelCap)));
  const softCap = Math.max(5, Math.min(hardCap, Math.floor(run.softLevelCap ?? hardCap)));
  const highestAlive = (run.party ?? []).reduce(
    (max, m) => (m.currentHp > 0 ? Math.max(max, Math.floor(m.level)) : max),
    0
  );
  if (highestAlive <= 0) return softCap;
  return Math.max(5, Math.min(softCap, highestAlive));
}

export interface RareCandyAllowanceResult {
  allowed: boolean;
  reason?: 'not_found' | 'fainted' | 'at_max_level';
  softCap: number;
  hardCap: number;
  maxLevel: number;
  wouldExceedSoftCap: boolean;
  wouldExceedHardCap: boolean;
}

/**
 * Rare Candy rule:
 * - Any living Pokémon below Lv.100 may eat Rare Candy for strictly +1 level,
 *   freely exceeding both softLevelCap and stage hard levelCap (up to Lv.100).
 * - Free Level Sync remains strictly capped at softLevelCap (progress) / levelCap (boss)
 *   so teammates NEVER piggyback past caps.
 */
export function getRareCandyAllowance(
  run: Pick<RunState, 'levelCap' | 'softLevelCap' | 'party' | 'configLab'>,
  targetMonUid: string
): RareCandyAllowanceResult {
  const hardCap = Math.max(5, Math.min(100, Math.floor(run.levelCap)));
  const softCap = Math.max(5, Math.min(hardCap, Math.floor(run.softLevelCap ?? hardCap)));
  const maxLevel = 100;
  const targetMon = (run.party ?? []).find((m) => m.uid === targetMonUid);
  if (!targetMon) {
    return {
      allowed: false,
      reason: 'not_found',
      softCap,
      hardCap,
      maxLevel,
      wouldExceedSoftCap: false,
      wouldExceedHardCap: false,
    };
  }
  const wouldExceedSoftCap = targetMon.level + 1 > softCap;
  const wouldExceedHardCap = targetMon.level + 1 > hardCap;
  if (targetMon.currentHp <= 0) {
    return {
      allowed: false,
      reason: 'fainted',
      softCap,
      hardCap,
      maxLevel,
      wouldExceedSoftCap,
      wouldExceedHardCap,
    };
  }
  if (targetMon.level >= maxLevel) {
    return {
      allowed: false,
      reason: 'at_max_level',
      softCap,
      hardCap,
      maxLevel,
      wouldExceedSoftCap,
      wouldExceedHardCap,
    };
  }
  return {
    allowed: true,
    softCap,
    hardCap,
    maxLevel,
    wouldExceedSoftCap,
    wouldExceedHardCap,
  };
}

export function advanceLevelOffsetAfterBattle(
  currentOffset: number | undefined,
  step = DEFAULT_LEVEL_OFFSET_STEP
): number {
  const offset = Math.max(0, Math.floor(currentOffset ?? 0));
  return Math.max(0, offset - step);
}

/**
 * Mirrors rogue_controller.c:6504 & 6551:
 * When advancing to the next stage after defeating a Boss, reset offset to (nextCap - prevCap)
 * and immediately apply one post-battle reduction step.
 */
export function computeNextStageLevelOffset(
  prevLevelCap: number,
  nextLevelCap: number,
  step = DEFAULT_LEVEL_OFFSET_STEP
): number {
  const rawJump = Math.max(0, nextLevelCap - prevLevelCap);
  return Math.max(0, rawJump - step);
}

export function getHubRewardRateForDifficulty(difficulty: DifficultyPreset | string): number {
  switch (difficulty) {
    case 'EASY':
      return 200;
    case 'BRUTAL':
      return 350;
    case 'AVERAGE':
    default:
      return 250;
  }
}

import { getCharacterCardById } from './characterCards.js';

export function getUniquePrimaryTypeCount(party: RunState['party'] | undefined): number {
  if (!Array.isArray(party)) return 0;
  const types = new Set<string>();
  for (const m of party) {
    const primary = m.types?.[0];
    if (primary) types.add(primary);
  }
  return types.size;
}

/**
 * Authentic Emerald Rogue 2.0 post-run Hub reward calculation (mirrors Rogue_PostRunRewardMoney
 * in rogue_controller.c:3783-3813), rewarding both Victory and mid-run Defeat based on progress.
 */
export function calculatePostRunHubRewards(
  run: RunState,
  isVictory: boolean,
  score: number,
  scoreBreakdown?: RunScoreBreakdown
): RunSettlementSummary {
  const roomsCleared = Math.max(
    run.stats.roomsCleared ?? 0,
    run.stage * 4 + (run.completedNodeIds?.length ?? 0)
  );
  const battlesWon = run.stats.battlesWon ?? 0;
  const effectiveSteps = Math.max(roomsCleared, battlesWon);
  const difficultyRate = getHubRewardRateForDifficulty(run.difficulty);

  let hubMoneyAwarded = 0;
  let buildingSuppliesAwarded = 0;

  if (isVictory) {
    hubMoneyAwarded = Math.min(50000, 6000 + effectiveSteps * difficultyRate);
    buildingSuppliesAwarded = 15;
  } else if (effectiveSteps >= 1 || run.badges >= 1) {
    // Smooth linear post-run Building Supplies (breaks the old 5-badge 14-cap freeze!)
    hubMoneyAwarded = Math.min(25000, effectiveSteps * difficultyRate + run.badges * 300);
    if (run.badges === 0) {
      buildingSuppliesAwarded = effectiveSteps >= 2 ? 1 : 0;
    } else {
      buildingSuppliesAwarded = Math.min(13, run.badges);
    }
  }

  const hasEnemyGimmickBonus =
    Boolean(run.enemyGimmicksEnabled) && (run.enabledGimmicks?.length ?? 0) > 0;
  if (hasEnemyGimmickBonus) {
    hubMoneyAwarded = Math.round(hubMoneyAwarded * 1.3);
    buildingSuppliesAwarded = Math.round(buildingSuppliesAwarded * 1.3);
  }

  // Cynthia Option A passive: +5% post-run Hub Gold per unique primary type in final party (max +30%)
  const equippedCard = run.equippedCardId ? getCharacterCardById(run.equippedCardId) : null;
  if (equippedCard?.multiTypeRewardBonusPerType && hubMoneyAwarded > 0) {
    const uniqueTypes = Math.min(6, getUniquePrimaryTypeCount(run.party));
    const mult = 1 + uniqueTypes * equippedCard.multiTypeRewardBonusPerType;
    hubMoneyAwarded = Math.round(hubMoneyAwarded * mult);
  }

  // Lance Option A passive: +20% post-run Building Supplies
  if (equippedCard?.postRunSuppliesMult && buildingSuppliesAwarded > 0) {
    buildingSuppliesAwarded = Math.round(buildingSuppliesAwarded * equippedCard.postRunSuppliesMult);
  }

  return {
    isVictory,
    roomsCleared,
    badges: run.badges,
    battlesWon,
    difficultyRate,
    hubMoneyAwarded,
    buildingSuppliesAwarded,
    ...(hasEnemyGimmickBonus ? { enemyGimmickBonus: true } : {}),
    score,
    ...(scoreBreakdown ? { scoreBreakdown } : {}),
    settledAt: new Date().toISOString(),
  };
}

export interface PostRunRewardStep {
  labelZh: string;
  mult: number;
  result: number;
}

export interface PostRunRewardBreakdown {
  effectiveSteps: number;
  usedBattlesWon: boolean;
  baseMoneyBeforeCap: number;
  moneyCap: number;
  moneyCapped: boolean;
  baseMoney: number;
  moneyFormulaZh: string;
  baseSupplies: number;
  suppliesFormulaZh: string;
  moneySteps: PostRunRewardStep[];
  suppliesSteps: PostRunRewardStep[];
  finalMoney: number;
  finalSupplies: number;
}

/**
 * Deterministic breakdown mirror of `calculatePostRunHubRewards` so the settlement UI
 * can show exact effective steps (max of roomsCleared vs battlesWon), badge bonuses,
 * caps, and per-multiplier rounding without requiring extra persisted fields.
 */
export function explainPostRunHubRewards(
  settlement: Pick<
    RunSettlementSummary,
    | 'isVictory'
    | 'roomsCleared'
    | 'badges'
    | 'battlesWon'
    | 'difficultyRate'
    | 'hubMoneyAwarded'
    | 'buildingSuppliesAwarded'
    | 'enemyGimmickBonus'
  >,
  equippedCardId?: string,
  party?: RunState['party']
): PostRunRewardBreakdown {
  const effectiveSteps = Math.max(settlement.roomsCleared, settlement.battlesWon);
  const usedBattlesWon = settlement.battlesWon > settlement.roomsCleared;
  const stepLabel = usedBattlesWon ? `${effectiveSteps} 胜` : `${effectiveSteps} 房`;
  const moneyCap = settlement.isVictory ? 50000 : 25000;

  let baseMoneyBeforeCap = 0;
  let baseMoney = 0;
  let moneyFormulaZh = '推进不足，无基础资金奖励';
  let baseSupplies = 0;
  let suppliesFormulaZh = '推进不足，无基础建材奖励';

  if (settlement.isVictory) {
    baseMoneyBeforeCap = 6000 + effectiveSteps * settlement.difficultyRate;
    baseMoney = Math.min(moneyCap, baseMoneyBeforeCap);
    moneyFormulaZh = `通关基数 ₽6,000 + ${stepLabel} × ₽${settlement.difficultyRate} = ₽${baseMoneyBeforeCap.toLocaleString()}${
      baseMoneyBeforeCap > moneyCap ? `（上限 ₽${moneyCap.toLocaleString()}）` : ''
    }`;
    baseSupplies = 15;
    suppliesFormulaZh = '通关基础 +15 ◈';
  } else if (effectiveSteps >= 1 || settlement.badges >= 1) {
    baseMoneyBeforeCap = effectiveSteps * settlement.difficultyRate + settlement.badges * 300;
    baseMoney = Math.min(moneyCap, baseMoneyBeforeCap);
    moneyFormulaZh = `${stepLabel} × ₽${settlement.difficultyRate}${
      settlement.badges > 0 ? ` + ${settlement.badges} 徽章 × ₽300` : ''
    } = ₽${baseMoneyBeforeCap.toLocaleString()}${
      baseMoneyBeforeCap > moneyCap ? `（上限 ₽${moneyCap.toLocaleString()}）` : ''
    }`;
    if (settlement.badges === 0) {
      baseSupplies = effectiveSteps >= 2 ? 1 : 0;
      suppliesFormulaZh = effectiveSteps >= 2 ? '推进 ≥2 步保底 +1 ◈' : '推进不足 2 步（+0 ◈）';
    } else {
      baseSupplies = Math.min(13, settlement.badges);
      suppliesFormulaZh = `${settlement.badges} 徽章 +${baseSupplies} ◈${
        settlement.badges > 13 ? '（上限 13）' : ''
      }`;
    }
  }

  let runningMoney = baseMoney;
  let runningSupplies = baseSupplies;
  const moneySteps: PostRunRewardStep[] = [];
  const suppliesSteps: PostRunRewardStep[] = [];

  if (settlement.enemyGimmickBonus) {
    runningMoney = Math.round(runningMoney * 1.3);
    runningSupplies = Math.round(runningSupplies * 1.3);
    if (baseMoney > 0) {
      moneySteps.push({ labelZh: '敌方机制 +30%', mult: 1.3, result: runningMoney });
    }
    if (baseSupplies > 0) {
      suppliesSteps.push({ labelZh: '敌方机制 +30%', mult: 1.3, result: runningSupplies });
    }
  }

  const equippedCard = equippedCardId ? getCharacterCardById(equippedCardId) : null;
  if (equippedCard?.multiTypeRewardBonusPerType && runningMoney > 0) {
    const uniqueTypes = Math.min(6, getUniquePrimaryTypeCount(party));
    if (uniqueTypes > 0) {
      const mult = 1 + uniqueTypes * equippedCard.multiTypeRewardBonusPerType;
      runningMoney = Math.round(runningMoney * mult);
      moneySteps.push({
        labelZh: `${equippedCard.nameZh} ${uniqueTypes}主属性 +${Math.round((mult - 1) * 100)}%`,
        mult,
        result: runningMoney,
      });
    }
  }

  if (equippedCard?.postRunSuppliesMult && runningSupplies > 0) {
    runningSupplies = Math.round(runningSupplies * equippedCard.postRunSuppliesMult);
    suppliesSteps.push({
      labelZh: `${equippedCard.nameZh}建材 ×${equippedCard.postRunSuppliesMult.toFixed(2)}`,
      mult: equippedCard.postRunSuppliesMult,
      result: runningSupplies,
    });
  }

  return {
    effectiveSteps,
    usedBattlesWon,
    baseMoneyBeforeCap,
    moneyCap,
    moneyCapped: baseMoneyBeforeCap > moneyCap,
    baseMoney,
    moneyFormulaZh,
    baseSupplies,
    suppliesFormulaZh,
    moneySteps,
    suppliesSteps,
    finalMoney: settlement.hubMoneyAwarded,
    finalSupplies: settlement.buildingSuppliesAwarded,
  };
}

export const VICTORY_LAP_MILESTONE_SUPPLIES: Readonly<Record<number, number>> = {
  5: 10,
  10: 20,
  15: 35,
};

export function normalizeVictoryLapDifficulty(
  difficulty: DifficultyPreset | string | undefined
): 'EASY' | 'AVERAGE' | 'BRUTAL' {
  if (difficulty === 'EASY' || difficulty === 'AVERAGE' || difficulty === 'BRUTAL') {
    return difficulty;
  }
  return 'AVERAGE';
}

/**
 * Ranked difficulties eligible for global Leaderboards, Hall of Fame pool, and Victory Lap.
 * EASY is kept for pure casual / Pokédex play and never enters global boards.
 */
export function isRankedDifficulty(
  difficulty: DifficultyPreset | string | undefined
): difficulty is 'AVERAGE' | 'BRUTAL' {
  return difficulty === 'AVERAGE' || difficulty === 'BRUTAL';
}

export function normalizeRankedDifficulty(
  difficulty: DifficultyPreset | string | undefined
): 'AVERAGE' | 'BRUTAL' {
  return difficulty === 'BRUTAL' ? 'BRUTAL' : 'AVERAGE';
}

export function calculateVictoryLapRewards(
  totalWins: number,
  alreadyClaimedMilestones: number[] = []
): {
  hubMoneyAwarded: number;
  baseSuppliesAwarded: number;
  milestoneSuppliesAwarded: number;
  totalSuppliesAwarded: number;
  newlyClaimedMilestones: number[];
} {
  const wins = Math.max(0, Math.floor(totalWins));
  const fullTierWins = Math.min(wins, 10);
  const reducedTierWins = Math.max(0, wins - 10);
  const hubMoneyAwarded = Math.min(6000, fullTierWins * 300 + reducedTierWins * 150);
  const baseSuppliesAwarded = Math.min(12, Math.floor(wins / 3) * 2);

  const claimedSet = new Set(alreadyClaimedMilestones);
  const newlyClaimedMilestones: number[] = [];
  let milestoneSuppliesAwarded = 0;
  for (const threshold of [5, 10, 15]) {
    if (wins >= threshold && !claimedSet.has(threshold)) {
      newlyClaimedMilestones.push(threshold);
      milestoneSuppliesAwarded += VICTORY_LAP_MILESTONE_SUPPLIES[threshold] ?? 0;
    }
  }

  return {
    hubMoneyAwarded,
    baseSuppliesAwarded,
    milestoneSuppliesAwarded,
    totalSuppliesAwarded: baseSuppliesAwarded + milestoneSuppliesAwarded,
    newlyClaimedMilestones,
  };
}

const ROUTE_SUBTYPES = ['CALM', 'AVERAGE', 'TOUGH'] as const;
const ROUTE_ECO_TYPES = [
  'Grass', 'Fire', 'Water', 'Electric', 'Bug', 'Flying',
  'Normal', 'Poison', 'Ground', 'Rock', 'Fighting', 'Psychic',
  'Ice', 'Ghost', 'Dark', 'Steel', 'Dragon', 'Fairy',
] as const;

/**
 * Pre-schedules global run milestones across 14 stages (mirrors ChooseLegendarysForNewAdventure,
 * ChooseTeamEncountersForNewAdventure, and shrineSpawnDifficulty in rogue_controller.c:4308-4316).
 */
export function createRunSchedule(seed: string): RunSchedule {
  const rng = createSeededRng(`${seed}-global-schedule`);
  const earlyLegend = 2 + Math.floor(rng() * 3); // Stage 2..4
  const lateLegend = 6 + Math.floor(rng() * 2);  // Stage 6..7
  const e4Legend = 9 + Math.floor(rng() * 3);    // Stage 9..11
  const legendaryStages = Array.from(new Set([earlyLegend, lateLegend, e4Legend]));

  // Hideouts overlap heavily with legendary stages for Hideout -> Legendary linkage
  const earlyHideout = earlyLegend;
  const lateHideout = lateLegend;
  const extraHideout = 1 + Math.floor(rng() * 2); // Stage 1..2
  const hideoutStages = Array.from(new Set([extraHideout, earlyHideout, lateHideout]));

  const shrineStage = 1 + Math.floor(rng() * 11); // Unique shrine stage
  return { legendaryStages, hideoutStages, shrineStage };
}

interface BranchPreset {
  minCount: number;
  maxCount: number;
  chances: [number, number, number]; // [y-1, y, y+1]
}

const GBA_BRANCH_PRESETS: BranchPreset[] = [
  { minCount: 1, maxCount: 3, chances: [0.4, 0.4, 0.4] },  // 0: Mixed/Standard
  { minCount: 1, maxCount: 2, chances: [0.4, 0.0, 0.4] },  // 1: Branches
  { minCount: 2, maxCount: 2, chances: [0.1, 0.5, 0.1] },  // 2: Lines
  { minCount: 1, maxCount: 1, chances: [0.4, 0.0, 0.4] },  // 3: Wiggling line
  { minCount: 3, maxCount: 3, chances: [1.0, 1.0, 1.0] },  // 4: Fork
  { minCount: 1, maxCount: 3, chances: [0.5, 0.1, 0.5] },  // 5: Mixed Alt
];

/**
 * Generates an authentic Emerald Rogue 2.0 Adventure Path (mirrors src/rogue_adventurepaths.c):
 * - Standard 5-layer grid tree (totalLength = 5; Gauntlet stage 0 = 6, subsequent = 2)
 * - Generated backwards from Boss (depth = totalLength - 1, gridY = 1) using TOP/MID/BOT non-crossing masks
 * - Multi-entry starting layer (2..3 parallel choices at depth = 0)
 * - Empty safe shortcut tiles (PASS / ADVPATH_ROOM_NONE) scaling by stage tier (0% / 5% / 20% / 30%)
 * - Strict per-stage uniqueness (Count <= 1) for special encounters & stage-gated progression
 * - Weighted Reststop placement (at least 1, prefers late layer, never adjacent to Reststop or Legendary)
 * - Direct Hideout -> Legendary edge linkage (+200 weight equivalent)
 * - Late-stage Wild Den replacement preserving minimum regular routes
 */
export function generateStagePath(
  seed: string,
  stageIndex: number,
  depthCount = 5,
  campaignId?: CampaignId,
  schedule?: RunSchedule
): AdventureNode[] {
  const rng = createSeededRng(`${seed}-stage-${stageIndex}`);
  const isGauntlet = campaignId === 'gauntlet';
  const totalLength = isGauntlet ? (stageIndex === 0 ? 6 : 2) : Math.max(4, depthCount);

  // 1. Build 3-track (gridY in 0..2) backwards grid tree from Boss (depth = totalLength - 1, gridY = 1)
  const layerMaps: Array<Map<number, { depth: number; gridY: number; nextYs: Set<number> }>> =
    Array.from({ length: totalLength }, () => new Map());

  const ensureCell = (depth: number, gridY: number) => {
    const clampedY = Math.max(0, Math.min(2, gridY));
    let cell = layerMaps[depth].get(clampedY);
    if (!cell) {
      cell = { depth, gridY: clampedY, nextYs: new Set<number>() };
      layerMaps[depth].set(clampedY, cell);
    }
    return cell;
  };

  ensureCell(totalLength - 1, 1); // Boss at center track

  const colPresets: BranchPreset[] = Array.from({ length: totalLength }, (_, idx) => {
    if (idx === 0) {
      return { minCount: 2, maxCount: 3, chances: [0.45, 0.55, 0.45] };
    }
    if (isGauntlet) {
      return { minCount: 1, maxCount: 2, chances: [0.4, 0.4, 0.4] };
    }
    return GBA_BRANCH_PRESETS[Math.floor(rng() * GBA_BRANCH_PRESETS.length)];
  });

  // Expand backwards from depth = totalLength - 1 down to 1
  for (let d = totalLength - 1; d >= 1; d--) {
    const stepFromBoss = totalLength - 1 - d;
    const preset = colPresets[Math.min(colPresets.length - 1, stepFromBoss)];
    const currCells = Array.from(layerMaps[d].values()).sort((a, b) => a.gridY - b.gridY);

    // Planar non-crossing edge selection: as targetCell.gridY increases, its chosen predecessors
    // must be >= maxPrevYUsed so two edges (prevA -> currA) and (prevB -> currB) never X-cross.
    let maxPrevYUsed = 0;
    for (const targetCell of currCells) {
      const candidates: Array<{ y: number; chance: number }> = [];
      for (const dy of [-1, 0, 1] as const) {
        const ny = targetCell.gridY + dy;
        if (ny >= 0 && ny <= 2 && ny >= maxPrevYUsed) {
          candidates.push({ y: ny, chance: preset.chances[dy + 1] });
        }
      }
      // Always guarantee at least 1 planar predecessor (clamping to maxPrevYUsed if needed)
      if (candidates.length === 0) {
        candidates.push({ y: Math.min(2, Math.max(maxPrevYUsed, targetCell.gridY)), chance: 1 });
      }

      const chosenYs: number[] = [];
      for (const cand of candidates) {
        if (rng() < cand.chance && chosenYs.length < preset.maxCount) {
          chosenYs.push(cand.y);
        }
      }

      // Guarantee minCount (and at least 1 predecessor so no orphan target)
      const minNeeded = Math.min(candidates.length, Math.max(1, preset.minCount));
      while (chosenYs.length < minNeeded) {
        const remaining = candidates.filter((c) => !chosenYs.includes(c.y));
        if (remaining.length === 0) break;
        const pick = remaining[Math.floor(rng() * remaining.length)];
        chosenYs.push(pick.y);
      }

      for (const prevY of chosenYs) {
        const prevCell = ensureCell(d - 1, prevY);
        prevCell.nextYs.add(targetCell.gridY);
        if (prevY > maxPrevYUsed) maxPrevYUsed = prevY;
      }
    }

    // Guarantee depth 0 has 2..3 parallel starting entrances on standard multi-layer maps without introducing crossings
    if (d === 1 && totalLength >= 4 && layerMaps[0].size < 2) {
      const targetYs = currCells.map((c) => c.gridY);
      const existingEdges = (): Array<{ from: number; to: number }> => {
        const list: Array<{ from: number; to: number }> = [];
        for (const [fy, cell] of layerMaps[0].entries()) {
          for (const ty of cell.nextYs) list.push({ from: fy, to: ty });
        }
        return list;
      };
      for (const candidateY of [0, 1, 2]) {
        if (layerMaps[0].size >= 2) break;
        if (layerMaps[0].has(candidateY)) continue;
        const edges = existingEdges();
        const nonCrossingTargets = targetYs.filter(
          (ty) =>
            Math.abs(ty - candidateY) <= 1 &&
            edges.every((e) => !((candidateY < e.from && ty > e.to) || (candidateY > e.from && ty < e.to)))
        );
        const targetPick =
          nonCrossingTargets.length > 0
            ? nonCrossingTargets.reduce((best, y) => (Math.abs(y - candidateY) < Math.abs(best - candidateY) ? y : best))
            : null;
        if (targetPick !== null) {
          const entryCell = ensureCell(0, candidateY);
          entryCell.nextYs.add(targetPick);
        }
      }
    }
  }

  // Materialize AdventureNode layers sorted by gridY (0, 1, 2)
  const layers: AdventureNode[][] = [];
  const nodeByCoord = new Map<string, AdventureNode>();
  const usedRestSubtypes = new Set<string>();

  const pickUniqueRestSubType = (): string => {
    if (isGauntlet || stageIndex >= 12) return 'FULL';
    // Authentic GBA reststop weights: Stage 0–1 (SHOP/BATTLE/DAYCARE equal), Stage 2–11 (15/15/15/1 rare FULL)
    const weighted: Array<{ type: string; w: number }> = [
      { type: 'SHOP', w: 15 },
      { type: 'BATTLE', w: 15 },
      { type: 'DAYCARE', w: 15 },
      ...(stageIndex >= 2 ? [{ type: 'FULL', w: stageIndex >= 8 ? 6 : 1 }] : []),
    ];
    const unused = weighted.filter((e) => !usedRestSubtypes.has(e.type));
    const pool = unused.length > 0 ? unused : weighted.slice(0, 3);
    const totalW = pool.reduce((s, e) => s + e.w, 0);
    let roll = rng() * totalW;
    let chosen = pool[0].type;
    for (const entry of pool) {
      roll -= entry.w;
      if (roll <= 0) {
        chosen = entry.type;
        break;
      }
    }
    usedRestSubtypes.add(chosen);
    return chosen;
  };

  for (let d = 0; d < totalLength; d++) {
    const cells = Array.from(layerMaps[d].values()).sort((a, b) => a.gridY - b.gridY);
    const usedLayerTypes = new Set<string>();
    const pickRouteTypeHint = (): string => {
      const avail = ROUTE_ECO_TYPES.filter((t) => !usedLayerTypes.has(t));
      const pool = avail.length > 0 ? avail : [...ROUTE_ECO_TYPES];
      const chosen = pool[Math.floor(rng() * pool.length)];
      usedLayerTypes.add(chosen);
      return chosen;
    };

    const layerNodes: AdventureNode[] = cells.map((cell, laneIdx) => {
      const isBoss = d === totalLength - 1;
      const isStart = d === 0;
      const pickRouteDifficulty = (): string => {
        const r = rng();
        if (stageIndex >= 8) {
          // Authentic GBA E4 & Champion route weighting (0:1:8 CALM:AVERAGE:TOUGH; start col slightly gentler)
          if (isStart) return r < 0.3 ? 'AVERAGE' : 'TOUGH';
          return r < 1 / 9 ? 'AVERAGE' : 'TOUGH';
        }
        // Gym stages (0..7): authentic 3:4:1 CALM:AVERAGE:TOUGH (start col calmer)
        if (isStart) return r < 0.6 ? 'CALM' : 'AVERAGE';
        if (r < 3 / 8) return 'CALM';
        if (r < 7 / 8) return 'AVERAGE';
        return 'TOUGH';
      };
      const routeDiff: string | undefined = isBoss
        ? stageIndex < 8
          ? `GYM_${stageIndex + 1}`
          : stageIndex < 12
            ? `ELITE_${stageIndex - 7}`
            : 'CHAMPION'
        : pickRouteDifficulty();

      const node: AdventureNode = {
        id: `s${stageIndex}-d${d}-y${cell.gridY}`,
        depth: d,
        lane: laneIdx,
        gridY: cell.gridY,
        roomType: isBoss ? 'BOSS' : 'ROUTE',
        subType: routeDiff,
        routeTypeHint: isBoss ? undefined : pickRouteTypeHint(),
        nextIds: [],
        visited: false,
      };
      nodeByCoord.set(`${d}:${cell.gridY}`, node);
      return node;
    });

    layers.push(layerNodes);
  }

  // Wire forward edges (nextIds) and build reverse parent lookup
  const parentsMap = new Map<string, AdventureNode[]>();
  const childrenMap = new Map<string, AdventureNode[]>();
  const allNodes = layers.flat();
  for (const n of allNodes) {
    parentsMap.set(n.id, []);
    childrenMap.set(n.id, []);
  }

  for (let d = 0; d < totalLength - 1; d++) {
    for (const cell of layerMaps[d].values()) {
      const fromNode = nodeByCoord.get(`${d}:${cell.gridY}`);
      if (!fromNode) continue;
      const sortedNextYs = Array.from(cell.nextYs).sort((a, b) => a - b);
      for (const ny of sortedNextYs) {
        const toNode = nodeByCoord.get(`${d + 1}:${ny}`);
        if (!toNode) continue;
        fromNode.nextIds.push(toNode.id);
        childrenMap.get(fromNode.id)!.push(toNode);
        parentsMap.get(toNode.id)!.push(fromNode);
      }
    }
  }

  const isPrecededBy = (node: AdventureNode, rt: RoomType) =>
    (parentsMap.get(node.id) ?? []).some((p) => p.roomType === rt);
  const isProceededBy = (node: AdventureNode, rt: RoomType) =>
    (childrenMap.get(node.id) ?? []).some((c) => c.roomType === rt);
  const countRoomType = (rt: RoomType) => allNodes.filter((n) => n.roomType === rt).length;

  const assignRoomType = (node: AdventureNode, rt: RoomType) => {
    node.roomType = rt;
    if (rt === 'RESTSTOP') {
      node.subType = pickUniqueRestSubType();
      node.routeTypeHint = undefined;
    } else if (rt !== 'ROUTE') {
      node.subType = undefined;
      node.routeTypeHint = undefined;
    }
  };

  // Gauntlet short-path rest stop rule (mirrors rogue_adventurepaths.c:626-636)
  if (isGauntlet) {
    const preBoss = layers[Math.max(0, totalLength - 2)] ?? [];
    for (const n of preBoss) {
      if (n.roomType === 'ROUTE') assignRoomType(n, 'RESTSTOP');
    }
  }

  // 2. Empty safe shortcut tiles (PASS / ADVPATH_ROOM_NONE, mirrors rogue_adventurepaths.c:638-681)
  if (!isGauntlet && stageIndex >= 1 && totalLength >= 4) {
    let passChance = stageIndex >= 12 ? 0.3 : stageIndex >= 8 ? 0.2 : 0.05;
    const passFalloff = stageIndex >= 12 ? 0.04 : 0.05;
    const maxPassNodes = stageIndex >= 8 ? 2 : 1;
    let passPlaced = 0;

    const passCandidates = allNodes.filter(
      (n) => n.roomType === 'ROUTE' && n.depth >= 1 && n.depth <= totalLength - 2
    );
    for (let i = passCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [passCandidates[i], passCandidates[j]] = [passCandidates[j], passCandidates[i]];
    }
    for (const node of passCandidates) {
      if (passPlaced >= maxPassNodes) break;
      const layerSiblings = layers[node.depth];
      // Avoid making an entire layer empty
      if (layerSiblings.length <= 1) continue;
      if (layerSiblings.every((s) => s.id === node.id || s.roomType === 'PASS')) continue;
      if (rng() < passChance) {
        assignRoomType(node, 'PASS');
        passPlaced += 1;
        passChance = Math.max(0.01, passChance - passFalloff);
      }
    }
  }

  // 3. Build stage-appropriate special encounter pool (strict Count <= 1 per special type)
  const specialPool: RoomType[] = [];
  if (!isGauntlet) specialPool.push('RESTSTOP');

  const wantsLegend = isGauntlet
    ? stageIndex === 0
    : Boolean(schedule?.legendaryStages.includes(stageIndex));
  const wantsHideout = !isGauntlet && Boolean(schedule?.hideoutStages.includes(stageIndex));
  const wantsShrine = isGauntlet || schedule?.shrineStage === stageIndex;

  if (wantsLegend) specialPool.push('LEGENDARY');
  if (wantsHideout) specialPool.push('TEAM_HIDEOUT');
  if (wantsShrine) specialPool.push('SHRINE');

  if (!isGauntlet && stageIndex >= 1 && rng() < 0.6) specialPool.push('HONEY_TREE');
  if (rng() < 0.33) specialPool.push('CATCHING_CONTEST');
  if (!isGauntlet && stageIndex < 8 && rng() < 0.4) specialPool.push('SIGN');
  if (!isGauntlet && stageIndex >= 1 && rng() < 0.33) specialPool.push('BATTLE_SIM');

  if (isGauntlet) {
    if (rng() < 0.4) specialPool.push('DARK_DEAL');
  } else {
    // Authentic stage-gated LAB / GAMESHOW / DARK_DEAL (mirrors rogue_adventurepaths.c:734-778)
    const allowLab = stageIndex >= 3 && stageIndex % 3 !== 1 && rng() < 0.25;
    if (allowLab) specialPool.push('LAB');

    const allowDarkDeal = stageIndex >= 3 && stageIndex % 3 !== 0 && rng() < 0.35;
    const allowGameshow = stageIndex <= 5 && rng() < 0.5;
    if (stageIndex >= 6) {
      if (allowDarkDeal) specialPool.push('DARK_DEAL');
    } else if (stageIndex >= 3) {
      if (allowDarkDeal) specialPool.push('DARK_DEAL');
      if (allowGameshow) specialPool.push('GAMESHOW');
    } else {
      if (allowGameshow) specialPool.push('GAMESHOW');
    }
  }

  const pickWeightedNodeForRoom = (roomType: RoomType): AdventureNode | null => {
    const candidates = allNodes.filter((n) => n.roomType === 'ROUTE');
    if (candidates.length === 0) return null;

    const scored = candidates
      .map((node) => {
        let weight = 10;
        const isFirstCol = node.depth === 0;
        const isLateCol = node.depth >= totalLength - 2; // Pre-boss column
        const isMidCol = !isFirstCol && !isLateCol;

        switch (roomType) {
          case 'RESTSTOP':
            if (isLateCol) weight += 90;
            if (isFirstCol) weight -= 40;
            if (
              isPrecededBy(node, 'RESTSTOP') ||
              isProceededBy(node, 'RESTSTOP') ||
              isPrecededBy(node, 'LEGENDARY') ||
              isProceededBy(node, 'LEGENDARY')
            ) {
              weight = 0;
            }
            break;
          case 'LEGENDARY':
            if (isLateCol) weight += 80;
            if (isFirstCol) weight -= 40;
            if (node.nextIds.length === 1) weight += 40;
            if (isPrecededBy(node, 'TEAM_HIDEOUT')) weight += 200;
            if (isPrecededBy(node, 'RESTSTOP') || isProceededBy(node, 'RESTSTOP')) weight = Math.max(1, weight - 50);
            break;
          case 'TEAM_HIDEOUT':
            if (isLateCol) weight -= 40;
            if (node.nextIds.length === 1) weight += 10;
            if (isProceededBy(node, 'LEGENDARY')) weight += 200;
            break;
          case 'SHRINE':
          case 'LAB':
            if (isLateCol) weight += 80;
            break;
          case 'CATCHING_CONTEST':
          case 'GAMESHOW':
          case 'BATTLE_SIM':
            if (isFirstCol) weight -= 40;
            else if (isMidCol) weight += 80;
            break;
          case 'SIGN':
            if (isFirstCol) weight += 80;
            else if (isMidCol) weight += 40;
            break;
        }

        if (isPrecededBy(node, roomType)) weight -= 5;
        if (isProceededBy(node, roomType)) weight -= 5;
        return { node, weight: Math.max(0, weight) };
      })
      .filter((entry) => entry.weight > 0);

    if (scored.length === 0) return null;
    const totalW = scored.reduce((s, e) => s + e.weight, 0);
    let roll = rng() * totalW;
    for (const entry of scored) {
      roll -= entry.weight;
      if (roll <= 0) return entry.node;
    }
    return scored[scored.length - 1].node;
  };

  // Place guaranteed high-priority rooms first: Hideout -> Legendary linkage, then Shrine, then Reststop
  if (wantsHideout && wantsLegend) {
    // Find a direct edge (hideoutNode -> legendNode) in mid->late layers for authentic +200 linkage
    const linkedPairs: Array<{ hideout: AdventureNode; legend: AdventureNode }> = [];
    for (const parent of allNodes) {
      if (parent.roomType !== 'ROUTE' || parent.depth === 0 || parent.depth >= totalLength - 2) continue;
      for (const child of childrenMap.get(parent.id) ?? []) {
        if (child.roomType === 'ROUTE' && child.depth === totalLength - 2) {
          linkedPairs.push({ hideout: parent, legend: child });
        }
      }
    }
    if (linkedPairs.length > 0) {
      const pair = linkedPairs[Math.floor(rng() * linkedPairs.length)];
      assignRoomType(pair.hideout, 'TEAM_HIDEOUT');
      assignRoomType(pair.legend, 'LEGENDARY');
    } else {
      const hNode = pickWeightedNodeForRoom('TEAM_HIDEOUT');
      if (hNode) assignRoomType(hNode, 'TEAM_HIDEOUT');
      const lNode = pickWeightedNodeForRoom('LEGENDARY');
      if (lNode) assignRoomType(lNode, 'LEGENDARY');
    }
  } else {
    if (wantsHideout) {
      const hNode = pickWeightedNodeForRoom('TEAM_HIDEOUT');
      if (hNode) assignRoomType(hNode, 'TEAM_HIDEOUT');
    }
    if (wantsLegend) {
      const lNode = pickWeightedNodeForRoom('LEGENDARY');
      if (lNode) assignRoomType(lNode, 'LEGENDARY');
    }
  }

  if (wantsShrine) {
    const sNode = pickWeightedNodeForRoom('SHRINE');
    if (sNode) assignRoomType(sNode, 'SHRINE');
  }

  // Always ensure at least 1 RESTSTOP on standard paths (with progressive fallback so 0-Reststop maps never happen)
  if (!isGauntlet) {
    let firstRest = pickWeightedNodeForRoom('RESTSTOP');
    if (!firstRest) {
      // Fallback 1: relax LEGENDARY-adjacency veto, prefer depth >= 1 routes (late layers first)
      const nonStartRoutes = allNodes
        .filter((n) => n.roomType === 'ROUTE' && n.depth >= 1)
        .sort((a, b) => b.depth - a.depth);
      const anyRoutes = allNodes
        .filter((n) => n.roomType === 'ROUTE')
        .sort((a, b) => b.depth - a.depth);
      firstRest = nonStartRoutes[0] ?? anyRoutes[0] ?? null;
    }
    if (firstRest) assignRoomType(firstRest, 'RESTSTOP');
  }

  // Fill remaining special encounters (strictly <= 1 of each special type, preserving at least 2 routes)
  // Shuffle optionalSpecials deterministically so tail-positioned rooms (e.g. GAMESHOW / DARK_DEAL) are NEVER starved!
  const optionalSpecials = specialPool.filter(
    (rt) => rt !== 'RESTSTOP' && rt !== 'LEGENDARY' && rt !== 'TEAM_HIDEOUT' && rt !== 'SHRINE'
  );
  for (let i = optionalSpecials.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [optionalSpecials[i], optionalSpecials[j]] = [optionalSpecials[j], optionalSpecials[i]];
  }
  const routeBudget = Math.max(0, allNodes.filter((n) => n.roomType === 'ROUTE').length - 2);
  const replaceTarget = Math.min(routeBudget, Math.max(1, Math.ceil(optionalSpecials.length * 0.75)));

  let placedOptional = 0;
  for (const rt of optionalSpecials) {
    if (placedOptional >= replaceTarget) break;
    if (countRoomType(rt) > 0) continue;
    const target = pickWeightedNodeForRoom(rt);
    if (target) {
      assignRoomType(target, rt);
      placedOptional += 1;
    }
  }

  // Optional 2nd Reststop (~25% chance when enough routes remain and non-adjacent)
  if (!isGauntlet && allNodes.filter((n) => n.roomType === 'ROUTE').length >= 4 && rng() < 0.25) {
    const secondRest = pickWeightedNodeForRoom('RESTSTOP');
    if (secondRest) assignRoomType(secondRest, 'RESTSTOP');
  }

  // 4. Wild Den replacement (mirrors rogue_adventurepaths.c:815-869)
  let remainingRoutes = allNodes.filter((n) => n.roomType === 'ROUTE').length;
  let denChance = stageIndex >= 12 ? 0.85 : stageIndex >= 8 ? 0.6 : stageIndex >= 1 ? 0.35 : 0.05;
  const denFalloff = stageIndex >= 12 ? 0.15 : stageIndex >= 8 ? 0.1 : stageIndex >= 1 ? 0.18 : 0;
  const minRouteCount = stageIndex >= 12 ? 1 : 2;

  const denCandidates = allNodes.filter((n) => n.roomType === 'ROUTE');
  for (let i = denCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [denCandidates[i], denCandidates[j]] = [denCandidates[j], denCandidates[i]];
  }
  for (const node of denCandidates) {
    if (remainingRoutes <= minRouteCount) break;
    if (node.roomType === 'ROUTE' && rng() < denChance) {
      assignRoomType(node, 'WILD_DEN');
      remainingRoutes -= 1;
      denChance = Math.max(0.01, denChance - denFalloff);
    }
  }

  // 5. Assign deterministic per-node rngSeed (mirrors rogue_adventurepaths.c:211 & 1014-1015)
  for (const node of allNodes) {
    node.rngSeed = Math.floor(rng() * 0xffffffff) >>> 0;
  }
  const bossNode = allNodes.find((n) => n.roomType === 'BOSS');
  if (bossNode && bossNode.rngSeed !== undefined) {
    for (const node of allNodes) {
      if (node.roomType === 'SIGN') {
        node.rngSeed = bossNode.rngSeed;
      }
    }
  }

  return allNodes;
}

/**
 * Balanced Web-Fast Wild Encounter Chain shiny odds denominator
 * (mirrors GetEncounterChainShinyOdds in src/rogue_controller.c:284-302):
 * - Count <= 4: stays at baseOdds (100 -> 1.0%, or 50 -> 2.0% with Lab Shiny Research)
 * - Count 5..48 (or 5..24 with Shiny Research): linearly interpolates down to targetOdds = 16 (1/16 cap)
 */
export function getWildChainShinyOdds(
  chainCount: number,
  hasShinyBoost = false,
  baseOdds = hasShinyBoost ? 50 : 100
): number {
  const targetOdds = 16;
  if (chainCount <= 4) return baseOdds;
  const range = (hasShinyBoost ? 24 : 48) - 4;
  const t = Math.min(chainCount - 4, range);
  return Math.max(targetOdds, Math.floor((targetOdds * t + baseOdds * (range - t)) / range));
}

/**
 * Authentic Emerald Rogue 2.0 Wild Chain state transition
 * (mirrors DidCompleteWildChain / DidFailWildChain / UpdateWildEncounterChain
 *  in src/rogue_controller.c:6268-6305, 6639-6645):
 * - WIN (KO): increments chain if same species, else starts new chain at 1
 * - CAUGHT: resets chain
 * - FLED / LOSE: resets chain ONLY if fighting the currently chained species
 */
export function updateWildChainState(
  current: { speciesId: string; count: number } | undefined,
  outcome: 'WIN' | 'CAUGHT' | 'FLED' | 'LOSE' | 'LOOT',
  wildSpeciesId?: string
): { speciesId: string; count: number } | undefined {
  if (outcome === 'LOOT' || !wildSpeciesId) return current;
  if (outcome === 'CAUGHT') return undefined;
  if (outcome === 'WIN') {
    if (current && current.speciesId === wildSpeciesId) {
      return { speciesId: wildSpeciesId, count: Math.min(255, current.count + 1) };
    }
    return { speciesId: wildSpeciesId, count: 1 };
  }
  // FLED or LOSE
  if (current && current.speciesId === wildSpeciesId) {
    return undefined;
  }
  return current;
}
