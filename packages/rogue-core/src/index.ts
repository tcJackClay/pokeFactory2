import {
  GYM_FIRST_LEVEL_CAP,
  GYM_LEVEL_CAP_JUMP,
  type AdventureNode,
  type CampaignId,
  type DifficultyPreset,
  type RoomType,
  type RunSchedule,
  type RunSettlementSummary,
  type RunState,
} from '@rogue/shared';

export * from './shop.js';
export * from './items.js';
export * from './quests.js';
export * from './charms.js';
export * from './characterCards.js';
export * from './campaigns.js';
export * from './hubUpgrades.js';

export function getSelectableNodeIds(run: RunState): string[] {
  if (run.status !== 'ACTIVE') return [];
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
    case 'HARD':
      return 300;
    case 'BRUTAL':
      return 350;
    case 'AVERAGE':
    case 'CUSTOM':
    default:
      return 250;
  }
}

/**
 * Authentic Emerald Rogue 2.0 post-run Hub reward calculation (mirrors Rogue_PostRunRewardMoney
 * in rogue_controller.c:3783-3813), rewarding both Victory and mid-run Defeat based on progress.
 */
export function calculatePostRunHubRewards(
  run: RunState,
  isVictory: boolean,
  score: number
): RunSettlementSummary {
  const roomsCleared = Math.max(
    run.stats.roomsCleared ?? 0,
    run.stage * 4 + (run.completedNodeIds?.length ?? 0)
  );
  const battlesWon = run.stats.battlesWon ?? 0;
  const effectiveSteps = Math.max(roomsCleared, battlesWon) + (run.victoryLapCount ?? 0) * 2;
  const difficultyRate = getHubRewardRateForDifficulty(run.difficulty);

  let hubMoneyAwarded = 0;
  let buildingSuppliesAwarded = 0;

  if (isVictory) {
    hubMoneyAwarded = Math.min(50000, 5000 + effectiveSteps * difficultyRate);
    buildingSuppliesAwarded = 15 + Math.min(6, (run.victoryLapCount ?? 0) * 2);
  } else if (effectiveSteps >= 1 || run.badges >= 1) {
    // Mid-run wipeout reward proportional to cleared rooms & difficulty (no suicide-farming at 0 progress)
    hubMoneyAwarded = Math.min(25000, effectiveSteps * difficultyRate + run.badges * 250);
    if (run.badges >= 1 || effectiveSteps >= 2) {
      buildingSuppliesAwarded = Math.min(
        12,
        Math.max(1, run.badges + Math.floor(effectiveSteps / 4))
      );
    }
  }

  return {
    isVictory,
    roomsCleared,
    badges: run.badges,
    battlesWon,
    difficultyRate,
    hubMoneyAwarded,
    buildingSuppliesAwarded,
    score,
    settledAt: new Date().toISOString(),
  };
}

const INTERMEDIATE_ROOMS: RoomType[] = [
  'ROUTE',
  'ROUTE',
  'ROUTE',
  'WILD_DEN',
  'HONEY_TREE',
  'CATCHING_CONTEST',
  'DARK_DEAL',
  'TEAM_HIDEOUT',
  'BATTLE_SIM',
  'GAMESHOW',
  'SIGN',
  'LEGENDARY',
  'LAB',
  'SHRINE',
];

const ROUTE_SUBTYPES = ['CALM', 'AVERAGE', 'TOUGH'] as const;
const REST_SUBTYPES = ['SHOP', 'BATTLE', 'DAYCARE', 'FULL'] as const;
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

/**
 * Generates a deterministic DAG adventure path for a single stage ending in a BOSS node.
 * Mirrors Emerald Rogue 2.0's 6 branching templates, route type hints, global run schedule,
 * Hideout -> Legendary linkage, Reststop anti-adjacency & subtype deduplication,
 * Gauntlet short-path mode, and late-stage Wild Den replacement.
 */
export function generateStagePath(
  seed: string,
  stageIndex: number,
  depthCount = 4,
  campaignId?: CampaignId,
  schedule?: RunSchedule
): AdventureNode[] {
  const rng = createSeededRng(`${seed}-stage-${stageIndex}`);
  const isGauntlet = campaignId === 'gauntlet';
  const effectiveDepth = isGauntlet ? (stageIndex === 0 ? 6 : 2) : depthCount;
  const layers: AdventureNode[][] = [];
  const usedRestSubtypes = new Set<string>();

  const pickUniqueRestSubType = (): string => {
    if (isGauntlet || stageIndex >= 12) return 'FULL';
    const basePool: string[] = ['SHOP', 'BATTLE', 'DAYCARE'];
    if (stageIndex >= 2) basePool.push('FULL');
    const unused = basePool.filter((t) => !usedRestSubtypes.has(t));
    const pool = unused.length > 0 ? unused : ['SHOP', 'BATTLE', 'DAYCARE'];
    const chosen = pool[Math.floor(rng() * pool.length)];
    usedRestSubtypes.add(chosen);
    return chosen;
  };

  for (let depth = 0; depth < effectiveDepth; depth++) {
    const isStart = depth === 0;
    const isBoss = depth === effectiveDepth - 1;
    const isPreBossRest = effectiveDepth >= 3 ? depth === effectiveDepth - 2 : depth === 0;

    // 6 dynamic column branching templates (mirrors rogue_adventurepaths.c:1154-1208)
    const colTemplate = Math.floor(rng() * 6);
    const nodeCount =
      isStart || isBoss
        ? 1
        : colTemplate === 3
          ? 2
          : colTemplate === 4
            ? 3
            : 2 + Math.floor(rng() * 2);

    const layer: AdventureNode[] = [];
    const usedLayerTypes = new Set<string>();

    const pickRouteTypeHint = (): string => {
      const avail = ROUTE_ECO_TYPES.filter((t) => !usedLayerTypes.has(t));
      const pool = avail.length > 0 ? avail : [...ROUTE_ECO_TYPES];
      const chosen = pool[Math.floor(rng() * pool.length)];
      usedLayerTypes.add(chosen);
      return chosen;
    };

    for (let lane = 0; lane < nodeCount; lane++) {
      let roomType: RoomType;
      let subType: string | undefined;
      let routeTypeHint: string | undefined;

      if (isBoss) {
        roomType = 'BOSS';
        subType = stageIndex < 8 ? `GYM_${stageIndex + 1}` : stageIndex < 12 ? `ELITE_${stageIndex - 7}` : 'CHAMPION';
      } else if (isGauntlet && stageIndex >= 1 && isStart) {
        roomType = 'RESTSTOP';
        subType = 'FULL';
      } else if (isStart) {
        roomType = 'ROUTE';
        subType = 'CALM';
        routeTypeHint = pickRouteTypeHint();
      } else if (isPreBossRest) {
        roomType = 'RESTSTOP';
        subType = pickUniqueRestSubType();
      } else {
        roomType = INTERMEDIATE_ROOMS[Math.floor(rng() * INTERMEDIATE_ROOMS.length)];
        // Prevent random Reststop right before pre-boss Reststop layer
        if (roomType === 'RESTSTOP' && depth === effectiveDepth - 3) {
          roomType = 'ROUTE';
        }
        // Honor global schedule for LEGENDARY / TEAM_HIDEOUT / SHRINE when provided
        if (schedule) {
          if (roomType === 'LEGENDARY' && !schedule.legendaryStages.includes(stageIndex)) roomType = 'WILD_DEN';
          if (roomType === 'TEAM_HIDEOUT' && !schedule.hideoutStages.includes(stageIndex)) roomType = 'ROUTE';
          if (roomType === 'SHRINE' && schedule.shrineStage !== stageIndex) roomType = 'ROUTE';
        }
        if (roomType === 'SIGN' && (stageIndex >= 8 || depth > 1)) {
          roomType = 'ROUTE';
        }
        // Late-stage Wild Den replacement (mirrors rogue_adventurepaths.c:830-868)
        if (roomType === 'ROUTE' && stageIndex >= 8) {
          const denChance = stageIndex >= 12 ? 0.8 : 0.55;
          if (rng() < denChance) {
            roomType = 'WILD_DEN';
          }
        }
        if (roomType === 'ROUTE') {
          subType = ROUTE_SUBTYPES[Math.floor(rng() * ROUTE_SUBTYPES.length)];
          routeTypeHint = pickRouteTypeHint();
        } else if (roomType === 'RESTSTOP') {
          subType = pickUniqueRestSubType();
        }
      }

      layer.push({
        id: `s${stageIndex}-d${depth}-l${lane}`,
        depth,
        lane,
        roomType,
        subType,
        routeTypeHint,
        nextIds: [],
        visited: false,
      });
    }

    layers.push(layer);
  }

  // Connect adjacent layers using dynamic branching templates
  for (let d = 0; d < layers.length - 1; d++) {
    const curr = layers[d];
    const next = layers[d + 1];
    const covered = new Set<string>();
    const branchStyle = Math.floor(rng() * 6);

    for (let i = 0; i < curr.length; i++) {
      const targetIdx = Math.min(next.length - 1, Math.floor((i * next.length) / curr.length));
      curr[i].nextIds.push(next[targetIdx].id);
      covered.add(next[targetIdx].id);

      const extraChance = branchStyle === 4 ? 0.9 : branchStyle === 2 ? 0.25 : 0.55;
      if (next.length > 1 && rng() < extraChance) {
        const altIdx = (targetIdx + 1) % next.length;
        if (!curr[i].nextIds.includes(next[altIdx].id)) {
          curr[i].nextIds.push(next[altIdx].id);
          covered.add(next[altIdx].id);
        }
      }
    }

    // Ensure every node in next layer has an incoming edge
    for (const nextNode of next) {
      if (!covered.has(nextNode.id)) {
        const parent = curr[Math.floor(rng() * curr.length)];
        parent.nextIds.push(nextNode.id);
      }
    }
  }

  // Enforce authentic global schedule placements + Hideout -> Legendary linkage (+200 weight equivalent)
  if (schedule && effectiveDepth >= 4) {
    const d1 = layers[1];
    const d2 = layers[2];
    const wantsHideout = schedule.hideoutStages.includes(stageIndex);
    const wantsLegend = schedule.legendaryStages.includes(stageIndex);
    const wantsShrine = schedule.shrineStage === stageIndex;

    if (wantsHideout && d1 && d1.length > 0) {
      const hideoutNode = d1[Math.floor(rng() * d1.length)];
      hideoutNode.roomType = 'TEAM_HIDEOUT';
      hideoutNode.subType = undefined;
      hideoutNode.routeTypeHint = undefined;

      // Strong linkage: place Legendary directly behind Team Hideout when >= 2 lanes exist at d2
      if (wantsLegend && d2 && d2.length > 1) {
        const linkedTarget = d2.find((n) => hideoutNode.nextIds.includes(n.id)) ?? d2[0];
        linkedTarget.roomType = 'LEGENDARY';
        linkedTarget.subType = undefined;
        linkedTarget.routeTypeHint = undefined;
      }
    } else if (wantsLegend && d2 && d2.length > 1) {
      const legendNode = d2[Math.floor(rng() * d2.length)];
      legendNode.roomType = 'LEGENDARY';
      legendNode.subType = undefined;
      legendNode.routeTypeHint = undefined;
    }

    if (wantsShrine && d1 && d1.length > 0) {
      const shrineCandidate = d1.find((n) => n.roomType !== 'TEAM_HIDEOUT') ?? d1[0];
      if (shrineCandidate.roomType !== 'TEAM_HIDEOUT') {
        shrineCandidate.roomType = 'SHRINE';
        shrineCandidate.subType = undefined;
        shrineCandidate.routeTypeHint = undefined;
      }
    }

    // Early SIGN placement on depth 1 during gym stages (40% chance)
    if (stageIndex < 8 && d1 && d1.length > 1 && rng() < 0.4) {
      const signCandidate = d1.find((n) => n.roomType === 'ROUTE');
      if (signCandidate) {
        signCandidate.roomType = 'SIGN';
        signCandidate.subType = undefined;
        signCandidate.routeTypeHint = undefined;
      }
    }
  }

  return layers.flat();
}
