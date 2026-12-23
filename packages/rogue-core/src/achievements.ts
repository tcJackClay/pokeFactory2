import type {
  AchievementRarity,
  AchievementUnlockNotice,
  GenerationId,
  HubUpgradeId,
  PlayerProfile,
  QuestCategory,
  QuestDefinition,
  RoomType,
  RunState,
  VictoryLapDifficulty,
} from '@rogue/shared';
import {
  countClearedOrthodoxGenerations,
  GENERATIONS_CATALOG,
  ORTHODOX_GENERATION_IDS,
  resolveGenerationByVariantKey,
} from './generations.js';
import { getMaxPartySize } from './charms.js';
import { CARD_FRAMES_CATALOG } from './cosmetics.js';
import { TOWN_DISTRICTS_CATALOG } from './hubUpgrades.js';
import {
  MASTERY_ACHIEVEMENTS_CATALOG,
  MASTERY_QUEST_MONEY_REWARD,
  countMasteredFamilies,
  getMasteryAchievementById,
  getMasteryAchievementsForSpecies,
} from './masteryAchievements.js';

export type QuestTriggerEvent =
  | 'RUN_START'
  | 'RUN_END'
  | 'EARN_BADGE'
  | 'ENTER_HALL_OF_FAME'
  | 'MON_CAUGHT'
  | 'SHINY_CAUGHT'
  | 'LEGEND_CAUGHT'
  | 'MON_FAINTED'
  | 'TRAINER_BATTLE_START'
  | 'ANY_BATTLE_END'
  | 'EXIT_ENCOUNTER'
  | 'MAP_SPECIFIC_EVENT'
  | 'SHOP_BUY'
  | 'POKEDEX_UPDATE'
  | 'SAFARI_CATCH'
  | 'TOWN_BUILD'
  | 'VICTORY_LAP_WIN'
  | 'MISC_UPDATE';

export interface QuestEvalContext {
  roomType?: RoomType | string;
  profile?: PlayerProfile;
  isLegendarySpecies?: (speciesId: string) => boolean;
  getSpeciesBst?: (speciesId: string, item?: string, ability?: string) => number;
  getSpeciesLineageIds?: (speciesId: string) => string[];
  getSpeciesForwardLineageTypes?: (speciesId: string) => string[];
  victoryLapStreak?: number;
  victoryLapDifficulty?: VictoryLapDifficulty;
  victoryLapIsSelfMirror?: boolean;
  caughtShiny?: boolean;
  caughtLegendary?: boolean;
}

export type { AchievementUnlockNotice };

export interface AchievementProgress {
  current: number;
  target: number;
  ratio: number;
  unitZh?: string;
}

export interface ComputedQuestRewards {
  money: number;
  supplies: number;
  rewardSpecies: Array<{ speciesId: string; shiny?: boolean }>;
  shopItemIds: string[];
  gmaxSpeciesIds: string[];
  directItems: Array<{ kind: 'held' | 'ball' | 'key_item'; itemKey: string; count: number }>;
  hubUpgrades: HubUpgradeId[];
  flags: string[];
  titleId?: string;
  frameId?: string;
  badgeId?: string;
  cardId?: string;
}

interface AchievementRule {
  def: QuestDefinition;
  money: number;
  supplies: number;
  rewardShopItemIds?: string[];
  events: QuestTriggerEvent[];
  guard?: (event: QuestTriggerEvent, run: RunState, ctx?: QuestEvalContext) => boolean; // return true to mark FAILED for this run
  check: (event: QuestTriggerEvent, run: RunState, ctx: QuestEvalContext, completedSet: Set<string>) => boolean;
  progress: (profile: PlayerProfile | null, run?: RunState | null, ctx?: QuestEvalContext) => AchievementProgress;
}

const MONOTYPE_META: Array<{ id: string; type: string; nameZh: string; zCrystalId: string; teraShardId: string }> = [
  { id: 'normal_master', type: 'Normal', nameZh: '一般', zCrystalId: 'normaliumz', teraShardId: 'terashard_normal' },
  { id: 'fire_master', type: 'Fire', nameZh: '火', zCrystalId: 'firiumz', teraShardId: 'terashard_fire' },
  { id: 'water_master', type: 'Water', nameZh: '水', zCrystalId: 'wateriumz', teraShardId: 'terashard_water' },
  { id: 'grass_master', type: 'Grass', nameZh: '草', zCrystalId: 'grassiumz', teraShardId: 'terashard_grass' },
  { id: 'electric_master', type: 'Electric', nameZh: '电', zCrystalId: 'electriumz', teraShardId: 'terashard_electric' },
  { id: 'ice_master', type: 'Ice', nameZh: '冰', zCrystalId: 'iciumz', teraShardId: 'terashard_ice' },
  { id: 'fighting_master', type: 'Fighting', nameZh: '格斗', zCrystalId: 'fightiniumz', teraShardId: 'terashard_fighting' },
  { id: 'poison_master', type: 'Poison', nameZh: '毒', zCrystalId: 'poisoniumz', teraShardId: 'terashard_poison' },
  { id: 'ground_master', type: 'Ground', nameZh: '地面', zCrystalId: 'groundiumz', teraShardId: 'terashard_ground' },
  { id: 'flying_master', type: 'Flying', nameZh: '飞行', zCrystalId: 'flyiniumz', teraShardId: 'terashard_flying' },
  { id: 'psychic_master', type: 'Psychic', nameZh: '超能力', zCrystalId: 'psychiumz', teraShardId: 'terashard_psychic' },
  { id: 'bug_master', type: 'Bug', nameZh: '虫', zCrystalId: 'buginiumz', teraShardId: 'terashard_bug' },
  { id: 'rock_master', type: 'Rock', nameZh: '岩石', zCrystalId: 'rockiumz', teraShardId: 'terashard_rock' },
  { id: 'ghost_master', type: 'Ghost', nameZh: '幽灵', zCrystalId: 'ghostiumz', teraShardId: 'terashard_ghost' },
  { id: 'dragon_master', type: 'Dragon', nameZh: '龙', zCrystalId: 'dragoniumz', teraShardId: 'terashard_dragon' },
  { id: 'dark_master', type: 'Dark', nameZh: '恶', zCrystalId: 'darkiniumz', teraShardId: 'terashard_dark' },
  { id: 'steel_master', type: 'Steel', nameZh: '钢', zCrystalId: 'steeliumz', teraShardId: 'terashard_steel' },
  { id: 'fairy_master', type: 'Fairy', nameZh: '妖精', zCrystalId: 'fairiumz', teraShardId: 'terashard_fairy' },
];

export const MONOTYPE_ACHIEVEMENT_IDS = new Set(MONOTYPE_META.map((m) => m.id));

function normalizeSpeciesKey(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function partyContainsInitialPartner(run: RunState, ctx?: QuestEvalContext): boolean {
  if (run.initialStarterUid !== undefined) {
    return !!run.initialStarterUid && run.party.filter(m => m.uid === run.initialStarterUid).length === 1;
  }
  const starterId = run.initialStarterSpeciesId;
  if (!starterId) return run.party.length > 0;
  const targetNorm = normalizeSpeciesKey(starterId);
  const starterLineage = new Set(
    (ctx?.getSpeciesLineageIds?.(starterId) ?? [starterId]).map(normalizeSpeciesKey)
  );
  starterLineage.add(targetNorm);
  return run.party.some((m) => {
    const monNorm = normalizeSpeciesKey(m.speciesId);
    if (starterLineage.has(monNorm)) return true;
    const monLineage = ctx?.getSpeciesLineageIds?.(m.speciesId) ?? [];
    return monLineage.some((lid) => starterLineage.has(normalizeSpeciesKey(lid)));
  });
}

function getBestVlStreak(profile: PlayerProfile | null | undefined, diff?: VictoryLapDifficulty): number {
  const map = profile?.victoryLapBestStreakByDifficulty;
  if (!map) return 0;
  if (diff) return Math.max(0, map[diff] ?? 0);
  return Math.max(0, map.EASY ?? 0, map.AVERAGE ?? 0, map.BRUTAL ?? 0);
}

function countBuiltDistricts(profile: PlayerProfile | null | undefined): number {
  const set = new Set<string>(['town_square', 'prof_lab', 'safari_zone']);
  for (const d of profile?.townDistricts ?? []) set.add(d);
  let count = 0;
  for (const def of TOWN_DISTRICTS_CATALOG) {
    if (def.defaultUnlocked || set.has(def.id)) count += 1;
  }
  return count;
}

function countOwnedLegends(profile: PlayerProfile | null | undefined, ctx?: QuestEvalContext): number {
  const mons = profile?.safariMons ?? [];
  const legendIds = new Set<string>();
  for (const m of mons) {
    if (m.isLegendary || ctx?.isLegendarySpecies?.(m.speciesId)) {
      legendIds.add(normalizeSpeciesKey(m.speciesId));
    }
  }
  return legendIds.size;
}

function countCompletedMonotypes(completedSet: Set<string>): number {
  let n = 0;
  for (const id of MONOTYPE_ACHIEVEMENT_IDS) {
    if (completedSet.has(id)) n += 1;
  }
  return n;
}

const GENERATION_ACHIEVEMENT_IDS = new Set<string>(
  ORTHODOX_GENERATION_IDS.map((g) => `${g}_clear`)
);

function countCompletedGenerations(completedSet: Set<string>, profile?: PlayerProfile | null): number {
  const seen = new Set<string>();
  for (const g of ORTHODOX_GENERATION_IDS) {
    if (completedSet.has(`${g}_clear`)) seen.add(g);
  }
  for (const g of profile?.clearedGenerations ?? []) {
    if (ORTHODOX_GENERATION_IDS.includes(g)) seen.add(g);
  }
  return seen.size;
}

function makeProgress(current: number, target: number, unitZh?: string): AchievementProgress {
  const safeTarget = Math.max(1, target);
  const clamped = Math.max(0, Math.min(safeTarget, Math.floor(current)));
  return {
    current: clamped,
    target: safeTarget,
    ratio: clamped / safeTarget,
    ...(unitZh ? { unitZh } : {}),
  };
}

function defBase(opts: {
  id: string;
  nameZh: string;
  descriptionZh: string;
  category: QuestCategory;
  displayGroup: string;
  rarity: AchievementRarity;
  money: number;
  supplies: number;
  rewardTitleId?: string;
  rewardFrameId?: string;
  rewardBadgeId?: string;
  rewardCardId?: string;
  progressTarget?: number;
}): QuestDefinition {
  return {
    id: opts.id,
    name: opts.id,
    nameZh: opts.nameZh,
    description: opts.descriptionZh,
    descriptionZh: opts.descriptionZh,
    displayGroup: opts.displayGroup,
    category: opts.category,
    rarity: opts.rarity,
    rewardTitleId: opts.rewardTitleId,
    rewardFrameId: opts.rewardFrameId,
    rewardBadgeId: opts.rewardBadgeId,
    rewardCardId: opts.rewardCardId,
    progressTarget: opts.progressTarget ?? 1,
    flags: [],
    triggers: [],
    rewards: [
      ...(opts.money > 0 ? [{ type: 'money', amount: opts.money }] : []),
      ...(opts.supplies > 0 ? [{ type: 'building_supplies', amount: opts.supplies }] : []),
    ],
    sourceFile: 'packages/rogue-core/src/achievements.ts',
  };
}

const ACHIEVEMENT_RULES: AchievementRule[] = [
  // ==================== 1. ADVENTURE (冒险征程 · 24 items) ====================
  {
    def: defBase({
      id: 'first_adventure',
      nameZh: '初出茅庐',
      descriptionZh: '在冒险中首次捕获 1 只野生宝可梦。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'common',
      money: 1000,
      supplies: 2,
      rewardTitleId: 'title_rookie',
      progressTarget: 1,
    }),
    money: 1000,
    supplies: 2,
    events: ['MON_CAUGHT', 'SHINY_CAUGHT', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'MON_CAUGHT' ||
      ev === 'SHINY_CAUGHT' ||
      (run.stats.monsCaught ?? 0) >= 1 ||
      (ctx.profile?.safariSpeciesIds?.length ?? 0) >= 2,
    progress: (profile, run) =>
      makeProgress(
        Math.max(run?.stats.monsCaught ?? 0, (profile?.safariSpeciesIds?.length ?? 0) >= 2 ? 1 : 0),
        1,
        '只'
      ),
  },
  {
    def: defBase({
      id: 'gym_1',
      nameZh: '道馆首胜',
      descriptionZh: '击败第 1 位道馆馆主，赢得首枚徽章。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'common',
      money: 1200,
      supplies: 3,
      progressTarget: 1,
    }),
    money: 1200,
    supplies: 3,
    events: ['EARN_BADGE', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      run.badges >= 1 || (ctx.profile?.maxBadgesReached ?? 0) >= 1 || (ctx.profile?.hallOfFameCount ?? 0) >= 1,
    progress: (profile, run) =>
      makeProgress(
        Math.max(run?.badges ?? 0, profile?.maxBadgesReached ?? 0, (profile?.hallOfFameCount ?? 0) > 0 ? 1 : 0),
        1,
        '徽章'
      ),
  },
  {
    def: defBase({
      id: 'gym_4',
      nameZh: '半程徽章',
      descriptionZh: '单局冒险集齐 4 枚道馆徽章。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'common',
      money: 2000,
      supplies: 5,
      rewardBadgeId: 'badge_gyms',
      progressTarget: 4,
    }),
    money: 2000,
    supplies: 5,
    events: ['EARN_BADGE', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      run.badges >= 4 || (ctx.profile?.maxBadgesReached ?? 0) >= 4 || (ctx.profile?.hallOfFameCount ?? 0) >= 1,
    progress: (profile, run) =>
      makeProgress(
        Math.max(run?.badges ?? 0, profile?.maxBadgesReached ?? 0, (profile?.hallOfFameCount ?? 0) > 0 ? 4 : 0),
        4,
        '徽章'
      ),
  },
  {
    def: defBase({
      id: 'gym_8',
      nameZh: '八大徽章',
      descriptionZh: '单局冒险集齐全部 8 枚道馆徽章。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'rare',
      money: 3500,
      supplies: 8,
      rewardFrameId: 'gym_emblem',
      progressTarget: 8,
    }),
    money: 3500,
    supplies: 8,
    events: ['EARN_BADGE', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      run.badges >= 8 || (ctx.profile?.maxBadgesReached ?? 0) >= 8 || (ctx.profile?.hallOfFameCount ?? 0) >= 1,
    progress: (profile, run) =>
      makeProgress(
        Math.max(run?.badges ?? 0, profile?.maxBadgesReached ?? 0, (profile?.hallOfFameCount ?? 0) > 0 ? 8 : 0),
        8,
        '徽章'
      ),
  },
  {
    def: defBase({
      id: 'elite_four',
      nameZh: '四天王突破',
      descriptionZh: '单局连续击败 8 位馆主与全部 4 位四天王（12 徽章）。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'rare',
      money: 5000,
      supplies: 10,
      progressTarget: 12,
    }),
    money: 5000,
    supplies: 10,
    events: ['EARN_BADGE', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      run.badges >= 12 || (ctx.profile?.maxBadgesReached ?? 0) >= 12 || (ctx.profile?.hallOfFameCount ?? 0) >= 1,
    progress: (profile, run) =>
      makeProgress(
        Math.max(run?.badges ?? 0, profile?.maxBadgesReached ?? 0, (profile?.hallOfFameCount ?? 0) > 0 ? 12 : 0),
        12,
        '关'
      ),
  },
  {
    def: defBase({
      id: 'champion',
      nameZh: '初登名人堂',
      descriptionZh: '首次通关完整冒险，击败冠军载入全服名人堂。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'rare',
      money: 8000,
      supplies: 15,
      rewardTitleId: 'title_hof_rookie',
      rewardFrameId: 'league_crown',
      rewardBadgeId: 'badge_champ',
      rewardCardId: 'steven',
      progressTarget: 1,
    }),
    money: 8000,
    supplies: 15,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, _run, ctx) => ev === 'ENTER_HALL_OF_FAME' || (ctx.profile?.hallOfFameCount ?? 0) >= 1,
    progress: (profile) => makeProgress(profile?.hallOfFameCount ?? 0, 1, '次'),
  },
  {
    def: defBase({
      id: 'hall_of_fame_3',
      nameZh: '三冠加冕',
      descriptionZh: '累计通关进入名人堂 3 次。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'rare',
      money: 10000,
      supplies: 15,
      rewardTitleId: 'title_hof_3',
      progressTarget: 3,
    }),
    money: 10000,
    supplies: 15,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.hallOfFameCount ?? 0) >= 3,
    progress: (profile) => makeProgress(profile?.hallOfFameCount ?? 0, 3, '次'),
  },
  {
    def: defBase({
      id: 'hall_of_fame_10',
      nameZh: '十冠传奇',
      descriptionZh: '累计通关进入名人堂 10 次。',
      category: 'ADVENTURE',
      displayGroup: '主线里程碑',
      rarity: 'legendary',
      money: 20000,
      supplies: 25,
      rewardTitleId: 'title_hof_10',
      rewardFrameId: 'ten_crowns_imperial',
      rewardBadgeId: 'badge_ten_crowns',
      progressTarget: 10,
    }),
    money: 20000,
    supplies: 25,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.hallOfFameCount ?? 0) >= 10,
    progress: (profile) => makeProgress(profile?.hallOfFameCount ?? 0, 10, '次'),
  },
  // Special Rooms (10 strictly gated on real room objective completion!)
  {
    def: defBase({
      id: 'blasting_off',
      nameZh: '击溃反派首领',
      descriptionZh: '在反派据点击败反派组织首领。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2500,
      supplies: 5,
      rewardFrameId: 'team_villain',
      rewardBadgeId: 'badge_justice',
    }),
    money: 2500,
    supplies: 5,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, run, ctx) => ctx.roomType === 'TEAM_HIDEOUT' && Boolean(run.stats.defeatedEvilTeamBoss),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('blasting_off') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'all_skill',
      nameZh: '问答满贯王',
      descriptionZh: '在趣味问答房间连续答对全部 3 轮题目。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'rare',
      money: 2500,
      supplies: 4,
      rewardTitleId: 'title_quiz_king',
      rewardFrameId: 'quiz_star',
    }),
    money: 2500,
    supplies: 4,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'GAMESHOW',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('all_skill') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'pok_ball_go',
      nameZh: '捕虫大赛冠军',
      descriptionZh: '在捕捉大赛房间捕获高分宝可梦并赢得优胜。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2500,
      supplies: 4,
    }),
    money: 2500,
    supplies: 4,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'CATCHING_CONTEST',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('pok_ball_go') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'enticing_pokeblock',
      nameZh: '寻香而来',
      descriptionZh: '在甜蜜树房间成功捕获被香气吸引的宝可梦。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2000,
      supplies: 3,
    }),
    money: 2000,
    supplies: 3,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'HONEY_TREE',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('enticing_pokeblock') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'elo_climb',
      nameZh: '租借大师',
      descriptionZh: '在模拟对战房间使用租借队伍赢得胜利。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2500,
      supplies: 4,
    }),
    money: 2500,
    supplies: 4,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'BATTLE_SIM',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('elo_climb') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'fateful_encounter',
      nameZh: '命运邂逅',
      descriptionZh: '在神秘研究所领养 1 只宝可梦加入队伍。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2000,
      supplies: 3,
    }),
    money: 2000,
    supplies: 3,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'LAB',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('fateful_encounter') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'mankey_s_paw',
      nameZh: '黑暗契约',
      descriptionZh: '在黑暗交易房间完成一次护符与诅咒交易。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2000,
      supplies: 3,
    }),
    money: 2000,
    supplies: 3,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'DARK_DEAL',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('mankey_s_paw') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'blessing_s_favour',
      nameZh: '圣灰祈福',
      descriptionZh: '在圣灰神龛房间接受护符祈福。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2000,
      supplies: 3,
    }),
    money: 2000,
    supplies: 3,
    events: ['MAP_SPECIFIC_EVENT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'SHRINE',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('blessing_s_favour') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'hidden_grotto',
      nameZh: '隐秘巢穴捕手',
      descriptionZh: '在野生巢穴房间成功捕获 1 只宝可梦。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2000,
      supplies: 3,
    }),
    money: 2000,
    supplies: 3,
    events: ['MON_CAUGHT', 'SHINY_CAUGHT'],
    check: (_ev, _run, ctx) => ctx.roomType === 'WILD_DEN',
    progress: (profile) => makeProgress(profile?.completedQuests.includes('hidden_grotto') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'mr_randoman',
      nameZh: '随机侠的祝福',
      descriptionZh: '在冒险中接受一次随机侠的随机换队洗牌。',
      category: 'ADVENTURE',
      displayGroup: '奇遇探索',
      rarity: 'common',
      money: 2500,
      supplies: 4,
    }),
    money: 2500,
    supplies: 4,
    events: ['MAP_SPECIFIC_EVENT', 'EXIT_ENCOUNTER'],
    check: (_ev, run) => (run.randomanUsedNodes?.length ?? 0) > 0,
    progress: (profile) => makeProgress(profile?.completedQuests.includes('mr_randoman') ? 1 : 0, 1),
  },
  // Economy, Battles & Gimmicks (6)
  {
    def: defBase({
      id: 'shopping_spree',
      nameZh: '挥金如土',
      descriptionZh: '在单次休息站停留期间消费满 ₽15,000。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'rare',
      money: 3000,
      supplies: 4,
      progressTarget: 15000,
    }),
    money: 3000,
    supplies: 4,
    events: ['SHOP_BUY', 'EXIT_ENCOUNTER'],
    check: (_ev, run, ctx) =>
      ctx.roomType === 'RESTSTOP' && (run.stats.reststopMoneySpent ?? 0) >= 15000,
    progress: (profile, run) =>
      makeProgress(
        profile?.completedQuests.includes('shopping_spree') ? 15000 : (run?.stats.reststopMoneySpent ?? 0),
        15000,
        '₽'
      ),
  },
  {
    def: defBase({
      id: 'big_saver',
      nameZh: '精打细算',
      descriptionZh: '离开休息站时，本局冒险随身现金持有满 ₽30,000。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'rare',
      money: 3000,
      supplies: 4,
      progressTarget: 30000,
    }),
    money: 3000,
    supplies: 4,
    events: ['EXIT_ENCOUNTER'],
    check: (_ev, run, ctx) => ctx.roomType === 'RESTSTOP' && run.money >= 30000,
    progress: (profile, run) =>
      makeProgress(profile?.completedQuests.includes('big_saver') ? 30000 : (run?.money ?? 0), 30000, '₽'),
  },
  {
    def: defBase({
      id: 'battle_veteran_50',
      nameZh: '百战老兵',
      descriptionZh: '生涯累计赢得 50 场对战胜利。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'common',
      money: 4000,
      supplies: 6,
      rewardTitleId: 'title_battle_fanatic',
      progressTarget: 50,
    }),
    money: 4000,
    supplies: 6,
    events: ['ANY_BATTLE_END', 'VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.totalBattlesWon ?? 0) >= 50,
    progress: (profile) => makeProgress(profile?.totalBattlesWon ?? 0, 50, '胜'),
  },
  {
    def: defBase({
      id: 'battle_veteran_200',
      nameZh: '千锤百炼',
      descriptionZh: '生涯累计赢得 200 场对战胜利。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'rare',
      money: 8000,
      supplies: 12,
      rewardBadgeId: 'badge_veteran',
      progressTarget: 200,
    }),
    money: 8000,
    supplies: 12,
    events: ['ANY_BATTLE_END', 'VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.totalBattlesWon ?? 0) >= 200,
    progress: (profile) => makeProgress(profile?.totalBattlesWon ?? 0, 200, '胜'),
  },
  {
    def: defBase({
      id: 'gimmick_mega_clear',
      nameZh: '超进化共鸣',
      descriptionZh: '启用超级进化（Mega）机制并通关一次冒险。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'rare',
      money: 4000,
      supplies: 6,
    }),
    money: 4000,
    supplies: 6,
    events: ['ENTER_HALL_OF_FAME'],
    check: (_ev, run) => Boolean(run.enabledGimmicks?.includes('mega')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('gimmick_mega_clear') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'gimmick_dynamax_clear',
      nameZh: '极巨共鸣',
      descriptionZh: '启用极巨化机制并通关一次冒险，解锁局外商店「极巨菇」购买。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'rare',
      money: 4000,
      supplies: 6,
    }),
    money: 4000,
    supplies: 6,
    rewardShopItemIds: ['max_mushrooms'],
    events: ['ENTER_HALL_OF_FAME'],
    check: (_ev, run) => Boolean(run.enabledGimmicks?.includes('dynamax')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('gimmick_dynamax_clear') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'gimmick_all_clear',
      nameZh: '强敌机制通关',
      descriptionZh: '开启「敌方机制解放」开关与至少 1 项我方对战机制并成功通关一次冒险。',
      category: 'ADVENTURE',
      displayGroup: '经济与战斗',
      rarity: 'epic',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_gimmick_lord',
    }),
    money: 6000,
    supplies: 10,
    events: ['ENTER_HALL_OF_FAME'],
    check: (_ev, run) => Boolean(run.enemyGimmicksEnabled && (run.enabledGimmicks?.length ?? 0) > 0),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('gimmick_all_clear') ? 1 : 0, 1),
  },
  // 9 Orthodox Generation Tour Clears (gen1_clear ~ gen9_clear)
  ...GENERATIONS_CATALOG.filter((g) => g.id !== 'modern').map<AchievementRule>((gen) => {
    const achId = gen.clearAchievementId!;
    const titleId = `title_${gen.id}`;
    return {
      def: defBase({
        id: achId,
        nameZh: `${gen.regionZh.replace('地区', '')}制霸`,
        descriptionZh: `使用「${gen.badgeZh} · ${gen.nameZh}」通关完整冒险并进入名人堂。`,
        category: 'ADVENTURE',
        displayGroup: '世代巡礼',
        rarity: 'rare',
        money: 6000,
        supplies: 10,
        rewardTitleId: titleId,
        rewardCardId: gen.unlockCardId,
        progressTarget: 1,
      }),
      money: 6000,
      supplies: 10,
      events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
      check: (ev, run, ctx) => {
        if (ev === 'ENTER_HALL_OF_FAME') {
          return resolveGenerationByVariantKey(run.pokedexVariant).id === gen.id;
        }
        return Boolean(ctx.profile?.clearedGenerations?.includes(gen.id as GenerationId));
      },
      progress: (profile) =>
        makeProgress(
          profile?.completedQuests.includes(achId) ||
            profile?.clearedGenerations?.includes(gen.id as GenerationId)
            ? 1
            : 0,
          1
        ),
    };
  }),

  // ==================== 2. CHALLENGE (极限挑战 · 20 items) ====================
  // 3 Difficulties (简单 / 普通 / 残酷)
  {
    def: defBase({
      id: 'diff_easy_clear',
      nameZh: '简单启程',
      descriptionZh: '以简单或更高难度通关完整冒险。',
      category: 'CHALLENGE',
      displayGroup: '难度征服',
      rarity: 'common',
      money: 2000,
      supplies: 4,
    }),
    money: 2000,
    supplies: 4,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, _run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME' ||
      (ctx.profile?.clearedDifficulties?.length ?? 0) > 0 ||
      (ctx.profile?.hallOfFameCount ?? 0) >= 1,
    progress: (profile) =>
      makeProgress((profile?.hallOfFameCount ?? 0) > 0 || (profile?.clearedDifficulties?.length ?? 0) > 0 ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'diff_average_clear',
      nameZh: '普通试炼',
      descriptionZh: '以普通或更高难度通关完整冒险。',
      category: 'CHALLENGE',
      displayGroup: '难度征服',
      rarity: 'common',
      money: 4000,
      supplies: 8,
    }),
    money: 4000,
    supplies: 8,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) => {
      if (ev === 'ENTER_HALL_OF_FAME') {
        return run.difficulty === 'AVERAGE' || run.difficulty === 'BRUTAL';
      }
      const cleared = ctx.profile?.clearedDifficulties ?? [];
      return cleared.includes('AVERAGE') || cleared.includes('BRUTAL');
    },
    progress: (profile) =>
      makeProgress(profile?.completedQuests.includes('diff_average_clear') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'diff_brutal_clear',
      nameZh: '残酷通关',
      descriptionZh: '以最高「残酷」难度通关完整冒险。',
      category: 'CHALLENGE',
      displayGroup: '难度征服',
      rarity: 'legendary',
      money: 15000,
      supplies: 25,
      rewardTitleId: 'title_brutal_overlord',
      rewardFrameId: 'brutal_obsidian',
      rewardBadgeId: 'badge_brutal',
      rewardCardId: 'cynthia',
    }),
    money: 15000,
    supplies: 25,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.difficulty === 'BRUTAL'
        : Boolean(ctx.profile?.clearedDifficulties?.includes('BRUTAL')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('diff_brutal_clear') ? 1 : 0, 1),
  },
  // Any Special Challenge + 6 Specific Campaigns (1:1 aligned to campaigns.ts!)
  {
    def: defBase({
      id: 'campaign_any_clear',
      nameZh: '特殊挑战通关',
      descriptionZh: '以任意「特殊挑战」模式通关完整冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'epic',
      money: 8000,
      supplies: 15,
      rewardTitleId: 'title_challenge_conqueror',
      rewardCardId: 'leon',
    }),
    money: 8000,
    supplies: 15,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) => {
      if (ev === 'ENTER_HALL_OF_FAME') {
        return Boolean(run.campaignId && run.campaignId !== 'standard');
      }
      return Boolean((ctx.profile?.clearedCampaignIds ?? []).some((id) => Boolean(id) && id !== 'standard'));
    },
    progress: (profile) =>
      makeProgress(
        profile?.completedQuests.includes('campaign_any_clear') ||
          (profile?.clearedCampaignIds ?? []).some((id) => Boolean(id) && id !== 'standard')
          ? 1
          : 0,
        1
      ),
  },
  {
    def: defBase({
      id: 'campaign_classic',
      nameZh: '官方大赛冠军',
      descriptionZh: '以特殊挑战「大赛规则」（战斗禁药）模式通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_vgc_champ',
    }),
    money: 6000,
    supplies: 10,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.campaignId === 'classic'
        : Boolean(ctx.profile?.clearedCampaignIds?.includes('classic')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('campaign_classic') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'campaign_gauntlet',
      nameZh: '神仙打架通关',
      descriptionZh: '以特殊挑战「神仙打架」（Lv.50 起步高强连战）模式通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
    }),
    money: 6000,
    supplies: 10,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.campaignId === 'gauntlet'
        : Boolean(ctx.profile?.clearedCampaignIds?.includes('gauntlet')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('campaign_gauntlet') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'campaign_pokeball_limit',
      nameZh: '三球入魂通关',
      descriptionZh: '以特殊挑战「三球入魂」（开局仅 3 球+物价上涨）模式通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'epic',
      money: 7000,
      supplies: 12,
      rewardTitleId: 'title_three_balls',
    }),
    money: 7000,
    supplies: 12,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.campaignId === 'pokeball_limit'
        : Boolean(ctx.profile?.clearedCampaignIds?.includes('pokeball_limit')),
    progress: (profile) =>
      makeProgress(profile?.completedQuests.includes('campaign_pokeball_limit') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'campaign_low_bst',
      nameZh: '怪物猎人通关',
      descriptionZh: '以特殊挑战「怪物猎人」（4 人狩猎小队）模式通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'epic',
      money: 8000,
      supplies: 14,
      rewardTitleId: 'title_monster_hunter',
    }),
    money: 8000,
    supplies: 14,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.campaignId === 'low_bst'
        : Boolean(ctx.profile?.clearedCampaignIds?.includes('low_bst')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('campaign_low_bst') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'campaign_nuzlocke_iron',
      nameZh: '一命铁人',
      descriptionZh: '以特殊挑战「一命铁人」（放生+禁药+强敌）模式通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'epic',
      money: 10000,
      supplies: 18,
      rewardTitleId: 'title_ironman',
      rewardFrameId: 'iron_shield',
      rewardBadgeId: 'badge_ironman',
    }),
    money: 10000,
    supplies: 18,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.campaignId === 'nuzlocke_iron'
        : Boolean(ctx.profile?.clearedCampaignIds?.includes('nuzlocke_iron')),
    progress: (profile) =>
      makeProgress(profile?.completedQuests.includes('campaign_nuzlocke_iron') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'campaign_one_hp',
      nameZh: '地狱全开通关',
      descriptionZh: '以终极特殊挑战「地狱全开」（全诅咒叠加）模式通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '特殊挑战',
      rarity: 'legendary',
      money: 18000,
      supplies: 30,
      rewardTitleId: 'title_hellwalker',
      rewardFrameId: 'inferno_ember',
    }),
    money: 18000,
    supplies: 30,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.campaignId === 'one_hp'
        : Boolean(ctx.profile?.clearedCampaignIds?.includes('one_hp')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('campaign_one_hp') ? 1 : 0, 1),
  },
  // 10 Strictly Verified Tactical Challenges
  {
    def: defBase({
      id: 'true_tactics',
      nameZh: '零阵亡完美通关',
      descriptionZh: '通关一次完整冒险，全程没有任何我方宝可梦陷入濒死。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'epic',
      money: 8000,
      supplies: 14,
      rewardTitleId: 'title_deathless',
      rewardFrameId: 'deathless_crystal',
      rewardBadgeId: 'badge_deathless',
    }),
    money: 8000,
    supplies: 14,
    events: ['MON_FAINTED', 'ENTER_HALL_OF_FAME'],
    guard: (ev, run) => ev === 'MON_FAINTED' || (run.stats.faintedCount ?? 0) > 0,
    check: (ev, run) => ev === 'ENTER_HALL_OF_FAME' && (run.stats.faintedCount ?? 0) === 0,
    progress: (profile) => makeProgress(profile?.completedQuests.includes('true_tactics') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'care_tactics',
      nameZh: '守护搭档',
      descriptionZh: '单局赢得前 4 枚徽章，期间初始搭档全程未濒死且仍在队中。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'common',
      money: 3000,
      supplies: 6,
      progressTarget: 4,
    }),
    money: 3000,
    supplies: 6,
    events: ['MON_FAINTED', 'EARN_BADGE'],
    guard: (_ev, run) => Boolean(run.stats.partnerFainted),
    check: (ev, run, ctx) =>
      ev === 'EARN_BADGE' &&
      run.badges >= 4 &&
      !run.stats.partnerFainted &&
      partyContainsInitialPartner(run, ctx),
    progress: (profile, run) =>
      makeProgress(
        profile?.completedQuests.includes('care_tactics')
          ? 4
          : run && !run.stats.partnerFainted
            ? run.badges
            : 0,
        4,
        '徽章'
      ),
  },
  {
    def: defBase({
      id: 'smart_tactics',
      nameZh: '羁绊到底',
      descriptionZh: '单局集齐 8 枚道馆徽章，期间初始搭档全程未濒死且仍在队中。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_bond_keeper',
      progressTarget: 8,
    }),
    money: 6000,
    supplies: 10,
    events: ['MON_FAINTED', 'EARN_BADGE'],
    guard: (_ev, run) => Boolean(run.stats.partnerFainted),
    check: (ev, run, ctx) =>
      ev === 'EARN_BADGE' &&
      run.badges >= 8 &&
      !run.stats.partnerFainted &&
      partyContainsInitialPartner(run, ctx),
    progress: (profile, run) =>
      makeProgress(
        profile?.completedQuests.includes('smart_tactics')
          ? 8
          : run && !run.stats.partnerFainted
            ? run.badges
            : 0,
        8,
        '徽章'
      ),
  },
  {
    def: defBase({
      id: 'doubles_champion',
      nameZh: '双打战术大师',
      descriptionZh: '以双打 2v2 赛制通关完整冒险进入名人堂。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_doubles_cmd',
      rewardFrameId: 'doubles_duo',
    }),
    money: 6000,
    supplies: 10,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME'
        ? run.battleFormat === 'DOUBLES'
        : Boolean(ctx.profile?.clearedFormats?.includes('DOUBLES')),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('doubles_champion') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'taste_the_rainbow',
      nameZh: '品味彩虹',
      descriptionZh: '开启「彩虹模式」（馆主、四天王与冠军全混池乱序且整局 13 场首领属性不重样）通关完整冒险进入名人堂。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'epic',
      money: 10000,
      supplies: 18,
      rewardTitleId: 'title_rainbow_walker',
      rewardFrameId: 'rainbow_shuffle',
      rewardBadgeId: 'badge_rainbow',
    }),
    money: 10000,
    supplies: 18,
    events: ['ENTER_HALL_OF_FAME'],
    check: (ev, run) => ev === 'ENTER_HALL_OF_FAME' && Boolean(run.configLab?.rainbowMode),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('taste_the_rainbow') ? 1 : 0, 1),
  },
  {
    def: {
      ...defBase({
        id: 'christmas_festival',
        nameZh: '冬夜奇迹',
        descriptionZh: '圣诞活动期间捕获任意 1 只圣诞独特宝可梦，或单局推进满 3 关。',
        category: 'COLLECTION',
        displayGroup: '节日限定',
        rarity: 'epic',
        money: 5000,
        supplies: 8,
        rewardTitleId: 'title_christmas_courier',
        rewardFrameId: 'christmas_wreath',
        rewardBadgeId: 'badge_christmas',
      }),
      flags: ['SEASONAL_EVENT'],
    },
    money: 5000,
    supplies: 8,
    events: [],
    check: () => false,
    progress: (profile) =>
      makeProgress(
        profile?.completedQuests.includes('christmas_festival') ||
          profile?.christmasEvent?.milestoneClaimed ||
          profile?.christmasEvent?.milestoneEligible
          ? 1
          : 0,
        1
      ),
  },
  {
    def: defBase({
      id: 'no_legend_clear',
      nameZh: '凡躯弑神',
      descriptionZh: '全程不携带任何传说或幻之宝可梦参战并通关冒险。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'rare',
      money: 5000,
      supplies: 8,
    }),
    money: 5000,
    supplies: 8,
    events: ['RUN_START', 'TRAINER_BATTLE_START', 'ANY_BATTLE_END', 'ENTER_HALL_OF_FAME'],
    guard: (_ev, run, ctx) =>
      Boolean(ctx?.isLegendarySpecies && run.party.some((m) => ctx.isLegendarySpecies!(m.speciesId))),
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME' &&
      run.party.length > 0 &&
      !(ctx.isLegendarySpecies && run.party.some((m) => ctx.isLegendarySpecies!(m.speciesId))),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('no_legend_clear') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'limited_capture',
      nameZh: '精简阵容',
      descriptionZh: '通关进入名人堂时，本局冒险恰好捕获了 5 只宝可梦。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'rare',
      money: 5000,
      supplies: 8,
      progressTarget: 5,
    }),
    money: 5000,
    supplies: 8,
    events: ['ENTER_HALL_OF_FAME'],
    check: (ev, run) => ev === 'ENTER_HALL_OF_FAME' && (run.stats.monsCaught ?? 0) === 5,
    progress: (profile, run) =>
      makeProgress(
        profile?.completedQuests.includes('limited_capture') ? 5 : Math.min(5, run?.stats.monsCaught ?? 0),
        5,
        '只'
      ),
  },
  {
    def: defBase({
      id: 'solo_partner_clear',
      nameZh: '孤胆英雄',
      descriptionZh: '通关进入名人堂时，队伍中仅携有 1 只宝可梦夺冠。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'epic',
      money: 10000,
      supplies: 16,
      rewardTitleId: 'title_solo_hero',
    }),
    money: 10000,
    supplies: 16,
    events: ['ENTER_HALL_OF_FAME'],
    check: (ev, run) => ev === 'ENTER_HALL_OF_FAME' && run.party.length === 1,
    progress: (profile) => makeProgress(profile?.completedQuests.includes('solo_partner_clear') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'underdog_bst',
      nameZh: '以弱胜强',
      descriptionZh: '全程训练家对战与进入名人堂时，全队宝可梦有效种族值总和均不超过 480。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'epic',
      money: 9000,
      supplies: 15,
      rewardTitleId: 'title_underdog',
    }),
    money: 9000,
    supplies: 15,
    events: ['TRAINER_BATTLE_START', 'ENTER_HALL_OF_FAME'],
    guard: (ev, run, ctx) => {
      if (ev === 'ENTER_HALL_OF_FAME') return false;
      if (run.party.length === 0 || !ctx?.getSpeciesBst) return false;
      return !run.party.every((m) => (ctx.getSpeciesBst!(m.speciesId, m.item, m.ability) ?? 999) <= 480);
    },
    check: (ev, run, ctx) =>
      ev === 'ENTER_HALL_OF_FAME' &&
      run.party.length > 0 &&
      Boolean(ctx.getSpeciesBst) &&
      run.party.every((m) => (ctx.getSpeciesBst!(m.speciesId, m.item, m.ability) ?? 999) <= 480),
    progress: (profile) => makeProgress(profile?.completedQuests.includes('underdog_bst') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'flask_challenge_clear',
      nameZh: '水壶试炼通关',
      descriptionZh: '在开启治疗水壶模式下通关完整冒险。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
    }),
    money: 6000,
    supplies: 10,
    events: ['ENTER_HALL_OF_FAME'],
    check: (ev, run) => ev === 'ENTER_HALL_OF_FAME' && Boolean(run.healingFlaskEnabled),
    progress: (profile) =>
      makeProgress(profile?.completedQuests.includes('flask_challenge_clear') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'orre_style',
      nameZh: '欧雷双星',
      descriptionZh: '以双打 2v2 赛制通关，且最终夺冠队伍同时包含太阳伊布与月亮伊布。',
      category: 'CHALLENGE',
      displayGroup: '战术极限',
      rarity: 'epic',
      money: 8000,
      supplies: 12,
      rewardTitleId: 'title_orre_legend',
    }),
    money: 8000,
    supplies: 12,
    events: ['ENTER_HALL_OF_FAME'],
    check: (ev, run) => {
      if (ev !== 'ENTER_HALL_OF_FAME' || run.battleFormat !== 'DOUBLES') return false;
      const ids = new Set(run.party.map((m) => normalizeSpeciesKey(m.speciesId)));
      return ids.has('espeon') && ids.has('umbreon');
    },
    progress: (profile) => makeProgress(profile?.completedQuests.includes('orre_style') ? 1 : 0, 1),
  },

  // ==================== 3. HALL_OF_FAME (殿堂与冠军连战 · 24 items) ====================
  // 6 Real-Player Victory Lap Achievements
  {
    def: defBase({
      id: 'vl_first_win',
      nameZh: '殿堂首胜',
      descriptionZh: '在真实玩家冠军连战中击败首位名人堂冠军对手。',
      category: 'HALL_OF_FAME',
      displayGroup: '冠军连战',
      rarity: 'common',
      money: 2500,
      supplies: 5,
      progressTarget: 1,
    }),
    money: 2500,
    supplies: 5,
    events: ['VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      (ctx.victoryLapStreak ?? run.victoryLap?.streak ?? 0) >= 1 || getBestVlStreak(ctx.profile) >= 1,
    progress: (profile, run) =>
      makeProgress(Math.max(getBestVlStreak(profile), run?.victoryLap?.streak ?? 0), 1, '胜'),
  },
  {
    def: defBase({
      id: 'vl_streak_5',
      nameZh: '连战 5 胜',
      descriptionZh: '在真实玩家冠军连战达成单次 5 连胜。',
      category: 'HALL_OF_FAME',
      displayGroup: '冠军连战',
      rarity: 'rare',
      money: 6000,
      supplies: 12,
      rewardTitleId: 'title_vl_5',
      rewardBadgeId: 'badge_vl5',
      rewardCardId: 'red',
      progressTarget: 5,
    }),
    money: 6000,
    supplies: 12,
    events: ['VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      (ctx.victoryLapStreak ?? run.victoryLap?.streak ?? 0) >= 5 || getBestVlStreak(ctx.profile) >= 5,
    progress: (profile, run) =>
      makeProgress(Math.max(getBestVlStreak(profile), run?.victoryLap?.streak ?? 0), 5, '连胜'),
  },
  {
    def: defBase({
      id: 'vl_streak_10',
      nameZh: '连战 10 胜',
      descriptionZh: '在真实玩家冠军连战达成单次 10 连胜。',
      category: 'HALL_OF_FAME',
      displayGroup: '冠军连战',
      rarity: 'epic',
      money: 12000,
      supplies: 20,
      rewardTitleId: 'title_vl_10',
      rewardFrameId: 'radiant_ten_wins',
      progressTarget: 10,
    }),
    money: 12000,
    supplies: 20,
    events: ['VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      (ctx.victoryLapStreak ?? run.victoryLap?.streak ?? 0) >= 10 || getBestVlStreak(ctx.profile) >= 10,
    progress: (profile, run) =>
      makeProgress(Math.max(getBestVlStreak(profile), run?.victoryLap?.streak ?? 0), 10, '连胜'),
  },
  {
    def: defBase({
      id: 'vl_streak_15',
      nameZh: '不败神话',
      descriptionZh: '在真实玩家冠军连战达成 15 连胜，踏入极限耐力殿堂。',
      category: 'HALL_OF_FAME',
      displayGroup: '冠军连战',
      rarity: 'legendary',
      money: 25000,
      supplies: 35,
      rewardTitleId: 'title_vl_15',
      rewardBadgeId: 'badge_vl15',
      progressTarget: 15,
    }),
    money: 25000,
    supplies: 35,
    events: ['VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, run, ctx) =>
      (ctx.victoryLapStreak ?? run.victoryLap?.streak ?? 0) >= 15 || getBestVlStreak(ctx.profile) >= 15,
    progress: (profile, run) =>
      makeProgress(Math.max(getBestVlStreak(profile), run?.victoryLap?.streak ?? 0), 15, '连胜'),
  },
  {
    def: defBase({
      id: 'vl_self_mirror',
      nameZh: '超越昨日之我',
      descriptionZh: '在冠军连战击败时空镜像「曾经的自己」。',
      category: 'HALL_OF_FAME',
      displayGroup: '冠军连战',
      rarity: 'epic',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_mirror_breaker',
      rewardFrameId: 'mirror_prism',
      rewardBadgeId: 'badge_mirror',
    }),
    money: 6000,
    supplies: 10,
    events: ['VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => Boolean(ctx.victoryLapIsSelfMirror || ctx.profile?.defeatedSelfMirror),
    progress: (profile) =>
      makeProgress(profile?.defeatedSelfMirror || profile?.completedQuests.includes('vl_self_mirror') ? 1 : 0, 1),
  },
  {
    def: defBase({
      id: 'vl_brutal_5',
      nameZh: '残酷殿堂五连胜',
      descriptionZh: '在残酷难度的冠军连战中达成单次 5 连胜。',
      category: 'HALL_OF_FAME',
      displayGroup: '冠军连战',
      rarity: 'legendary',
      money: 15000,
      supplies: 25,
      rewardTitleId: 'title_vl_brutal_5',
      progressTarget: 5,
    }),
    money: 15000,
    supplies: 25,
    events: ['VICTORY_LAP_WIN', 'MISC_UPDATE'],
    check: (_ev, run, ctx) => {
      const liveDiff = ctx.victoryLapDifficulty ?? run.victoryLap?.difficulty;
      const liveStreak = ctx.victoryLapStreak ?? run.victoryLap?.streak ?? 0;
      return (liveDiff === 'BRUTAL' && liveStreak >= 5) || getBestVlStreak(ctx.profile, 'BRUTAL') >= 5;
    },
    progress: (profile, run) => {
      const liveBrutal = run?.victoryLap?.difficulty === 'BRUTAL' ? (run.victoryLap.streak ?? 0) : 0;
      return makeProgress(Math.max(getBestVlStreak(profile, 'BRUTAL'), liveBrutal), 5, '连胜');
    },
  },
  // Cross-Generation Meta Achievements (2)
  {
    def: defBase({
      id: 'gen_explorer_3',
      nameZh: '时空旅人',
      descriptionZh: '累计制霸任意 3 个不同正统世代（Gen 1~9）。',
      category: 'HALL_OF_FAME',
      displayGroup: '世代荣耀',
      rarity: 'epic',
      money: 10000,
      supplies: 15,
      rewardTitleId: 'title_gen_explorer_3',
      rewardBadgeId: 'badge_gen_explorer',
      progressTarget: 3,
    }),
    money: 10000,
    supplies: 15,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, ctx, completedSet) => countCompletedGenerations(completedSet, ctx.profile) >= 3,
    progress: (profile) =>
      makeProgress(
        Math.max(
          countClearedOrthodoxGenerations(profile?.clearedGenerations),
          Array.from(GENERATION_ACHIEVEMENT_IDS).filter((id) => profile?.completedQuests.includes(id)).length
        ),
        3,
        '世代'
      ),
  },
  {
    def: defBase({
      id: 'gen_master_all',
      nameZh: '全世代通关',
      descriptionZh: '累计制霸全部 9 个正统世代（Gen 1~9），登顶全世代传奇。',
      category: 'HALL_OF_FAME',
      displayGroup: '世代荣耀',
      rarity: 'legendary',
      money: 30000,
      supplies: 40,
      rewardTitleId: 'title_gen_master_all',
      rewardFrameId: 'rainbow_nine_gens',
      rewardBadgeId: 'badge_gen_master',
      rewardCardId: 'lance',
      progressTarget: 9,
    }),
    money: 30000,
    supplies: 40,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, ctx, completedSet) => countCompletedGenerations(completedSet, ctx.profile) >= 9,
    progress: (profile) =>
      makeProgress(
        Math.max(
          countClearedOrthodoxGenerations(profile?.clearedGenerations),
          Array.from(GENERATION_ACHIEVEMENT_IDS).filter((id) => profile?.completedQuests.includes(id)).length
        ),
        9,
        '世代'
      ),
  },
  // 18 Monotype Masters (authentic GBA type_master.json rewards: each unlocks matching Type Z-Crystal & Type Tera Shard in Hub Mart!)
  // During trainer battles, pre-evos whose forward evolution lineage gains the target type are permitted;
  // on entering the Hall of Fame, every party member must actively possess the target type.
  ...MONOTYPE_META.map<AchievementRule>((mt) => ({
    def: defBase({
      id: mt.id,
      nameZh: `${mt.nameZh}属性大师`,
      descriptionZh: `仅使用包含「${mt.nameZh}」属性的宝可梦完成全部训练家对战（进化链后续可获得该属性的初阶宝可梦也可参战，最终进殿堂时全队须均具备该属性），解锁局外商店对应属性 Z 纯晶与太晶碎块。`,
      category: 'HALL_OF_FAME',
      displayGroup: '纯色属性大师',
      rarity: 'rare',
      money: 5000,
      supplies: 8,
    }),
    money: 5000,
    supplies: 8,
    rewardShopItemIds: [mt.zCrystalId, mt.teraShardId],
    events: ['TRAINER_BATTLE_START', 'ENTER_HALL_OF_FAME'],
    guard: (ev, run, ctx) => {
      if (ev === 'ENTER_HALL_OF_FAME') return false;
      if (run.party.length === 0) return false;
      return !run.party.every((m) => {
        if (m.types.includes(mt.type)) return true;
        const forwardTypes = ctx?.getSpeciesForwardLineageTypes?.(m.speciesId);
        return Boolean(forwardTypes && forwardTypes.includes(mt.type));
      });
    },
    check: (ev, run) =>
      ev === 'ENTER_HALL_OF_FAME' &&
      run.party.length > 0 &&
      run.party.every((m) => m.types.includes(mt.type)),
    progress: (profile) => makeProgress(profile?.completedQuests.includes(mt.id) ? 1 : 0, 1),
  })),

  // ==================== 4. COLLECTION (原野与收藏 · 14 items) ====================
  {
    def: defBase({
      id: 'safari_15',
      nameZh: '原野起步',
      descriptionZh: '在电脑与原野区累计收录满 15 种不同宝可梦。',
      category: 'COLLECTION',
      displayGroup: '图鉴与原野',
      rarity: 'common',
      money: 2500,
      supplies: 4,
      rewardTitleId: 'title_safari_ranger',
      progressTarget: 15,
    }),
    money: 2500,
    supplies: 4,
    events: ['SAFARI_CATCH', 'POKEDEX_UPDATE', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.safariSpeciesIds?.length ?? 0) >= 15,
    progress: (profile) => makeProgress(profile?.safariSpeciesIds?.length ?? 0, 15, '种'),
  },
  {
    def: defBase({
      id: 'safari_50',
      nameZh: '原野收藏家',
      descriptionZh: '在电脑与原野区累计收录满 50 种不同宝可梦。',
      category: 'COLLECTION',
      displayGroup: '图鉴与原野',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_dex_collector',
      rewardFrameId: 'dex_scholar',
      rewardBadgeId: 'badge_dex',
      progressTarget: 50,
    }),
    money: 6000,
    supplies: 10,
    events: ['SAFARI_CATCH', 'POKEDEX_UPDATE', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.safariSpeciesIds?.length ?? 0) >= 50,
    progress: (profile) => makeProgress(profile?.safariSpeciesIds?.length ?? 0, 50, '种'),
  },
  {
    def: defBase({
      id: 'safari_120',
      nameZh: '原野大收藏家',
      descriptionZh: '在电脑与原野区累计收录满 120 种不同宝可梦。',
      category: 'COLLECTION',
      displayGroup: '图鉴与原野',
      rarity: 'legendary',
      money: 15000,
      supplies: 20,
      rewardTitleId: 'title_prof_dex',
      progressTarget: 120,
    }),
    money: 15000,
    supplies: 20,
    events: ['SAFARI_CATCH', 'POKEDEX_UPDATE', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.safariSpeciesIds?.length ?? 0) >= 120,
    progress: (profile) => makeProgress(profile?.safariSpeciesIds?.length ?? 0, 120, '种'),
  },
  {
    def: defBase({
      id: 'true_legend',
      nameZh: '传说捕获者',
      descriptionZh: '在冒险或原野区成功捕获 1 只传说或幻之宝可梦。',
      category: 'COLLECTION',
      displayGroup: '图鉴与原野',
      rarity: 'rare',
      money: 5000,
      supplies: 10,
      rewardTitleId: 'title_legend_catcher',
      rewardBadgeId: 'badge_legend',
    }),
    money: 5000,
    supplies: 10,
    events: ['LEGEND_CAUGHT', 'SAFARI_CATCH', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'LEGEND_CAUGHT' ||
      Boolean(ctx.caughtLegendary) ||
      (run.stats.legendsCaught ?? 0) >= 1 ||
      countOwnedLegends(ctx.profile, ctx) >= 1,
    progress: (profile, run, ctx) =>
      makeProgress(
        Math.max(run?.stats.legendsCaught ?? 0, countOwnedLegends(profile, ctx)),
        1,
        '只'
      ),
  },
  {
    def: defBase({
      id: 'safari_legend_3',
      nameZh: '传说收藏家',
      descriptionZh: '电脑中收录满 3 种不同传说或幻之宝可梦。',
      category: 'COLLECTION',
      displayGroup: '图鉴与原野',
      rarity: 'epic',
      money: 10000,
      supplies: 15,
      progressTarget: 3,
    }),
    money: 10000,
    supplies: 15,
    events: ['SAFARI_CATCH', 'LEGEND_CAUGHT', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => countOwnedLegends(ctx.profile, ctx) >= 3,
    progress: (profile, _run, ctx) => makeProgress(countOwnedLegends(profile, ctx), 3, '种'),
  },
  {
    def: defBase({
      id: 'mastery_10',
      nameZh: '精通大师',
      descriptionZh: '带领 10 种不同宝可梦家族进入名人堂并获得精通勋章。',
      category: 'COLLECTION',
      displayGroup: '图鉴与原野',
      rarity: 'rare',
      money: 6000,
      supplies: 10,
      rewardTitleId: 'title_breeder_pro',
      progressTarget: 10,
    }),
    money: 6000,
    supplies: 10,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) =>
      countMasteredFamilies(ctx.profile?.masteredSpeciesIds, ctx.getSpeciesLineageIds) >= 10,
    progress: (profile, _run, ctx) =>
      makeProgress(
        countMasteredFamilies(profile?.masteredSpeciesIds, ctx?.getSpeciesLineageIds),
        10,
        '家族'
      ),
  },
  {
    def: defBase({
      id: 'shiny_a_day',
      nameZh: '闪光初遇',
      descriptionZh: '在冒险或原野区成功捕获 1 只闪光宝可梦。',
      category: 'COLLECTION',
      displayGroup: '闪光狩猎',
      rarity: 'rare',
      money: 4000,
      supplies: 8,
      rewardTitleId: 'title_shiny_hunter',
      rewardFrameId: 'shiny_spark',
      rewardBadgeId: 'badge_shiny',
    }),
    money: 4000,
    supplies: 8,
    events: ['SHINY_CAUGHT', 'SAFARI_CATCH', 'MISC_UPDATE'],
    check: (ev, run, ctx) =>
      ev === 'SHINY_CAUGHT' ||
      Boolean(ctx.caughtShiny) ||
      (run.stats.shinyCaught ?? 0) >= 1 ||
      (ctx.profile?.shinySafariSpeciesIds?.length ?? 0) >= 1 ||
      (ctx.profile?.totalShinyCaught ?? 0) >= 1,
    progress: (profile, run) =>
      makeProgress(
        Math.max(
          run?.stats.shinyCaught ?? 0,
          profile?.shinySafariSpeciesIds?.length ?? 0,
          profile?.totalShinyCaught ?? 0
        ),
        1,
        '只'
      ),
  },
  {
    def: defBase({
      id: 'shiny_collector_5',
      nameZh: '闪光收藏家',
      descriptionZh: '在电脑与原野区累计收录满 5 种不同闪光宝可梦。',
      category: 'COLLECTION',
      displayGroup: '闪光狩猎',
      rarity: 'legendary',
      money: 12000,
      supplies: 18,
      rewardTitleId: 'title_shiny_master',
      rewardFrameId: 'starlight_aurora',
      progressTarget: 5,
    }),
    money: 12000,
    supplies: 18,
    events: ['SHINY_CAUGHT', 'SAFARI_CATCH', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.shinySafariSpeciesIds?.length ?? 0) >= 5,
    progress: (profile) => makeProgress(profile?.shinySafariSpeciesIds?.length ?? 0, 5, '种'),
  },
  {
    def: defBase({
      id: 'full_shiny_clear',
      nameZh: '闪亮闪亮',
      descriptionZh: '通关进入殿堂时，当前模式满编队伍（常规 6 只 / 限编至少 4 只）全部为闪光宝可梦。',
      category: 'COLLECTION',
      displayGroup: '闪光狩猎',
      rarity: 'legendary',
      money: 15000,
      supplies: 20,
      progressTarget: 6,
    }),
    money: 15000,
    supplies: 20,
    events: ['ENTER_HALL_OF_FAME'],
    check: (ev, run) => {
      if (ev !== 'ENTER_HALL_OF_FAME') return false;
      const requiredSize = Math.max(4, getMaxPartySize(run.activeCurses));
      return run.party.length >= requiredSize && run.party.every((m) => Boolean(m.shiny));
    },
    progress: (profile, run) => {
      const target = Math.max(4, getMaxPartySize(run?.activeCurses));
      if (profile?.completedQuests.includes('full_shiny_clear')) {
        return makeProgress(target, target, '只');
      }
      const shinyCount = run?.party?.filter((m) => Boolean(m.shiny)).length ?? 0;
      return makeProgress(Math.min(shinyCount, target), target, '只');
    },
  },
  {
    def: defBase({
      id: 'wild_chain_10',
      nameZh: '连锁猎手',
      descriptionZh: '单局冒险中，野生宝可梦连击链达到 10 连锁。',
      category: 'COLLECTION',
      displayGroup: '闪光狩猎',
      rarity: 'rare',
      money: 3500,
      supplies: 6,
      progressTarget: 10,
    }),
    money: 3500,
    supplies: 6,
    events: ['ANY_BATTLE_END'],
    check: (_ev, run) => (run.wildChain?.count ?? 0) >= 10,
    progress: (profile, run) =>
      makeProgress(
        profile?.completedQuests.includes('wild_chain_10') ? 10 : (run?.wildChain?.count ?? 0),
        10,
        '连锁'
      ),
  },
  {
    def: defBase({
      id: 'town_districts_4',
      nameZh: '城镇奠基',
      descriptionZh: '建成城镇中的 4 个功能区域。',
      category: 'COLLECTION',
      displayGroup: '城镇建设',
      rarity: 'common',
      money: 3000,
      supplies: 5,
      progressTarget: 4,
    }),
    money: 3000,
    supplies: 5,
    events: ['TOWN_BUILD', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => countBuiltDistricts(ctx.profile) >= 4,
    progress: (profile) => makeProgress(countBuiltDistricts(profile), 4, '区'),
  },
  {
    def: defBase({
      id: 'town_districts_all',
      nameZh: '繁华镇长',
      descriptionZh: '建成城镇中的全部 8 个功能区域。',
      category: 'COLLECTION',
      displayGroup: '城镇建设',
      rarity: 'epic',
      money: 10000,
      supplies: 15,
      rewardTitleId: 'title_emerald_mayor',
      rewardFrameId: 'emerald_mayor',
      rewardBadgeId: 'badge_town',
      progressTarget: 8,
    }),
    money: 10000,
    supplies: 15,
    events: ['TOWN_BUILD', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => countBuiltDistricts(ctx.profile) >= 8,
    progress: (profile) => makeProgress(countBuiltDistricts(profile), 8, '区'),
  },
  {
    def: defBase({
      id: 'town_upgrades_15',
      nameZh: '设施专家',
      descriptionZh: '累计在城镇中建造 15 项功能设施升级。',
      category: 'COLLECTION',
      displayGroup: '城镇建设',
      rarity: 'rare',
      money: 8000,
      supplies: 12,
      progressTarget: 15,
    }),
    money: 8000,
    supplies: 12,
    events: ['TOWN_BUILD', 'MISC_UPDATE'],
    check: (_ev, _run, ctx) => (ctx.profile?.hubUpgrades?.length ?? 0) >= 15,
    progress: (profile) => makeProgress(profile?.hubUpgrades?.length ?? 0, 15, '项'),
  },
  {
    def: defBase({
      id: 'monotype_any',
      nameZh: '纯色专精',
      descriptionZh: '完成任意 1 个纯属性大师通关成就。',
      category: 'COLLECTION',
      displayGroup: '纯色荣耀',
      rarity: 'rare',
      money: 5000,
      supplies: 8,
      rewardTitleId: 'title_monotype_spec',
      rewardBadgeId: 'badge_monotype',
      progressTarget: 1,
    }),
    money: 5000,
    supplies: 8,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, _ctx, completedSet) => countCompletedMonotypes(completedSet) >= 1,
    progress: (profile) =>
      makeProgress(countCompletedMonotypes(new Set(profile?.completedQuests ?? [])), 1, '系'),
  },
  {
    def: defBase({
      id: 'monotype_5',
      nameZh: '五系通吃',
      descriptionZh: '累计完成 5 个不同属性的纯色大师通关成就。',
      category: 'COLLECTION',
      displayGroup: '纯色荣耀',
      rarity: 'legendary',
      money: 15000,
      supplies: 20,
      rewardTitleId: 'title_element_lord',
      rewardFrameId: 'element_master',
      progressTarget: 5,
    }),
    money: 15000,
    supplies: 20,
    events: ['ENTER_HALL_OF_FAME', 'MISC_UPDATE'],
    check: (_ev, _run, _ctx, completedSet) => countCompletedMonotypes(completedSet) >= 5,
    progress: (profile) =>
      makeProgress(countCompletedMonotypes(new Set(profile?.completedQuests ?? [])), 5, '系'),
  },
];

const RULE_BY_ID = new Map<string, AchievementRule>(ACHIEVEMENT_RULES.map((r) => [r.def.id, r]));

export const ACHIEVEMENTS_CATALOG: QuestDefinition[] = ACHIEVEMENT_RULES.map((r) => r.def);

export const ALL_ACHIEVEMENTS_CATALOG: QuestDefinition[] = [
  ...ACHIEVEMENTS_CATALOG,
  ...MASTERY_ACHIEVEMENTS_CATALOG,
];

export function getAchievementById(id: string): QuestDefinition | undefined {
  return RULE_BY_ID.get(id)?.def ?? getMasteryAchievementById(id);
}

export function computeQuestRewards(quest: QuestDefinition): ComputedQuestRewards {
  const rule = RULE_BY_ID.get(quest.id);
  if (rule) {
    return {
      money: rule.money,
      supplies: rule.supplies,
      rewardSpecies: [],
      shopItemIds: [...(rule.rewardShopItemIds ?? [])],
      gmaxSpeciesIds: [],
      directItems: [],
      hubUpgrades: [],
      flags: [],
      titleId: rule.def.rewardTitleId,
      frameId: rule.def.rewardFrameId,
      badgeId: rule.def.rewardBadgeId,
      cardId: rule.def.rewardCardId,
    };
  }
  const masteryDef = getMasteryAchievementById(quest.id);
  if (masteryDef || quest.category === 'MASTERY') {
    const src = masteryDef ?? quest;
    return {
      money: MASTERY_QUEST_MONEY_REWARD,
      supplies: 0,
      rewardSpecies: [],
      shopItemIds: [...(src.rewardShopItemIds ?? [])],
      gmaxSpeciesIds: [...(src.rewardGmaxSpeciesIds ?? [])],
      directItems: [],
      hubUpgrades: [],
      flags: [],
    };
  }
  let money = 0;
  let supplies = 0;
  for (const r of quest.rewards ?? []) {
    if (r.type === 'money' && typeof r.amount === 'number') money += r.amount;
    if (r.type === 'building_supplies' && typeof r.amount === 'number') supplies += r.amount;
  }
  return {
    money,
    supplies,
    rewardSpecies: [],
    shopItemIds: [...(quest.rewardShopItemIds ?? [])],
    gmaxSpeciesIds: [...(quest.rewardGmaxSpeciesIds ?? [])],
    directItems: [],
    hubUpgrades: [],
    flags: [],
    titleId: quest.rewardTitleId,
    frameId: quest.rewardFrameId,
    badgeId: quest.rewardBadgeId,
    cardId: quest.rewardCardId,
  };
}

export function getAchievementProgress(
  questId: string,
  profile: PlayerProfile | null,
  run?: RunState | null,
  ctx?: QuestEvalContext
): AchievementProgress {
  const rule = RULE_BY_ID.get(questId);
  if (!rule) return makeProgress(profile?.completedQuests.includes(questId) ? 1 : 0, 1);
  if (profile?.completedQuests.includes(questId)) {
    const base = rule.progress(profile, run, ctx);
    return { current: base.target, target: base.target, ratio: 1, unitZh: base.unitZh };
  }
  return rule.progress(profile, run, ctx);
}

/**
 * Evaluates strictly verified achievement triggers and per-run guard failures.
 * Runs in two passes so meta achievements (e.g. monotype_any / monotype_5) can unlock
 * immediately in the same event as a monotype completion.
 */
export function evaluateQuestUnlocks(
  quests: QuestDefinition[],
  completedIds: Set<string>,
  event: QuestTriggerEvent,
  run: RunState,
  ctx: QuestEvalContext = {}
): AchievementUnlockNotice[] {
  const allowedIds = new Set(quests.map((q) => q.id));
  const workingCompleted = new Set(completedIds);
  const failedSet = new Set(run.failedQuestIds ?? []);
  const newlyUnlocked: AchievementUnlockNotice[] = [];

  const runPass = (): number => {
    let added = 0;
    for (const rule of ACHIEVEMENT_RULES) {
      const id = rule.def.id;
      if (!allowedIds.has(id)) continue;
      if (workingCompleted.has(id)) continue;
      if (!rule.events.includes(event)) continue;

      if (rule.guard && rule.guard(event, run, ctx)) {
        failedSet.add(id);
        continue;
      }
      if (failedSet.has(id)) continue;

      if (rule.check(event, run, ctx, workingCompleted)) {
        workingCompleted.add(id);
        added += 1;
        newlyUnlocked.push({
          questId: id,
          nameZh: rule.def.nameZh,
          descriptionZh: rule.def.descriptionZh,
          rewardMoney: rule.money,
          rewardSupplies: rule.supplies,
        });
      }
    }
    if (event === 'ENTER_HALL_OF_FAME' || event === 'MISC_UPDATE') {
      const candidateSpecies = new Set<string>(ctx.profile?.masteredSpeciesIds ?? []);
      if (event === 'ENTER_HALL_OF_FAME') {
        for (const m of run.party) {
          candidateSpecies.add(m.speciesId);
          for (const lid of ctx.getSpeciesLineageIds?.(m.speciesId) ?? []) {
            candidateSpecies.add(lid);
          }
        }
      }
      for (const spId of candidateSpecies) {
        for (const mq of getMasteryAchievementsForSpecies(spId)) {
          if (!allowedIds.has(mq.id)) continue;
          if (workingCompleted.has(mq.id)) continue;
          workingCompleted.add(mq.id);
          added += 1;
          newlyUnlocked.push({
            questId: mq.id,
            nameZh: mq.nameZh,
            descriptionZh: mq.descriptionZh,
            rewardMoney: MASTERY_QUEST_MONEY_REWARD,
            rewardSupplies: 0,
          });
        }
      }
    }
    return added;
  };

  const firstAdded = runPass();
  if (firstAdded > 0) {
    runPass();
  }

  if (failedSet.size > 0) {
    run.failedQuestIds = Array.from(failedSet);
  }
  return newlyUnlocked;
}

/**
 * Ensures any achievement-linked cosmetics (Titles / Frames / Honor Badges) and
 * achievement-exclusive Character Cards are cleanly granted onto the profile for
 * every claimed (or retroactively completed) achievement.
 */
export function grantAchievementRewardsToProfile(
  profile: PlayerProfile,
  questId: string
): {
  money: number;
  supplies: number;
  titleId?: string;
  frameId?: string;
  badgeId?: string;
  cardId?: string;
  shopItemIds: string[];
  gmaxSpeciesIds: string[];
} {
  const def = getAchievementById(questId);
  if (!def) return { money: 0, supplies: 0, shopItemIds: [], gmaxSpeciesIds: [] };
  const rewards = computeQuestRewards(def);
  profile.money += rewards.money;
  profile.buildingSupplies += rewards.supplies;

  if (rewards.titleId) {
    const set = new Set(profile.unlockedTitleIds ?? []);
    set.add(rewards.titleId);
    profile.unlockedTitleIds = Array.from(set);
  }
  if (rewards.frameId) {
    const set = new Set(profile.unlockedFrameIds ?? ['classic_mint']);
    set.add(rewards.frameId);
    profile.unlockedFrameIds = Array.from(set);
  }
  if (rewards.badgeId) {
    const set = new Set(profile.unlockedBadgeIds ?? []);
    set.add(rewards.badgeId);
    profile.unlockedBadgeIds = Array.from(set);
  }
  if (rewards.cardId) {
    const set = new Set(profile.unlockedCardIds ?? ['brendan', 'may']);
    set.add(rewards.cardId);
    profile.unlockedCardIds = Array.from(set);
  }
  if (rewards.shopItemIds.length > 0) {
    const shopSet = new Set(profile.unlockedShopItems ?? []);
    for (const itemId of rewards.shopItemIds) {
      shopSet.add(itemId);
    }
    profile.unlockedShopItems = Array.from(shopSet);
  }
  if (rewards.gmaxSpeciesIds.length > 0) {
    const gmaxSet = new Set(profile.unlockedGmaxSpeciesIds ?? []);
    for (const spId of rewards.gmaxSpeciesIds) {
      gmaxSet.add(spId);
    }
    profile.unlockedGmaxSpeciesIds = Array.from(gmaxSet);
  }
  return {
    money: rewards.money,
    supplies: rewards.supplies,
    titleId: rewards.titleId,
    frameId: rewards.frameId,
    badgeId: rewards.badgeId,
    cardId: rewards.cardId,
    shopItemIds: rewards.shopItemIds,
    gmaxSpeciesIds: rewards.gmaxSpeciesIds,
  };
}

/**
 * Syncs unlocked cosmetic items, achievement-exclusive cards, and claimed mastery/quest
 * Hub Mart rare items (Mega Stones, Z-Crystals, Tera Shards, Max Mushrooms, Gmax species).
 * Also backfills completed mastery achievements from legacy profile.masteredSpeciesIds
 * without revoking any already-unlocked items.
 */
export function syncClaimedAchievementCosmetics(profile: PlayerProfile): void {
  const completedSet = new Set(profile.completedQuests ?? []);
  if ((profile.masteredSpeciesIds?.length ?? 0) > 0) {
    let addedMastery = false;
    for (const spId of profile.masteredSpeciesIds ?? []) {
      for (const mq of getMasteryAchievementsForSpecies(spId)) {
        if (!completedSet.has(mq.id)) {
          completedSet.add(mq.id);
          addedMastery = true;
        }
      }
    }
    if (addedMastery) {
      profile.completedQuests = Array.from(completedSet);
    }
  }

  const claimedSet = new Set(profile.claimedQuests ?? []);
  const earnedSet = new Set([...completedSet, ...claimedSet]);
  const titles = new Set(profile.unlockedTitleIds ?? []);
  const frames = new Set(profile.unlockedFrameIds ?? ['classic_mint']);
  frames.add('classic_mint');
  frames.add('pokeball_ring');
  const badges = new Set(profile.unlockedBadgeIds ?? []);
  const cards = new Set(profile.unlockedCardIds ?? ['brendan', 'may']);
  cards.add('brendan');
  cards.add('may');
  const unlockedShop = new Set(profile.unlockedShopItems ?? []);
  const unlockedGmax = new Set(profile.unlockedGmaxSpeciesIds ?? []);

  for (const id of claimedSet) {
    const def = getAchievementById(id);
    if (!def) continue;
    if (def.rewardTitleId) titles.add(def.rewardTitleId);
    if (def.rewardFrameId) frames.add(def.rewardFrameId);
    if (def.rewardBadgeId) badges.add(def.rewardBadgeId);
    if (def.rewardCardId) cards.add(def.rewardCardId);
    if (def.rewardShopItemIds) {
      for (const itemId of def.rewardShopItemIds) unlockedShop.add(itemId);
    }
    if (def.rewardGmaxSpeciesIds) {
      for (const spId of def.rewardGmaxSpeciesIds) unlockedGmax.add(spId);
    }
  }

  // Auto-sync achievement-linked Pixel Avatar Frames
  for (const f of CARD_FRAMES_CATALOG) {
    if (f.unlockType === 'free') {
      frames.add(f.id);
    } else if (f.unlockType === 'achievement' && f.sourceAchievementId && earnedSet.has(f.sourceAchievementId)) {
      frames.add(f.id);
    }
  }

  for (const id of earnedSet) {
    const rule = RULE_BY_ID.get(id);
    if (!rule?.rewardShopItemIds) continue;
    for (const itemId of rule.rewardShopItemIds) {
      unlockedShop.add(itemId);
    }
  }

  profile.unlockedTitleIds = Array.from(titles);
  profile.unlockedFrameIds = Array.from(frames);
  profile.unlockedBadgeIds = Array.from(badges);
  profile.unlockedCardIds = Array.from(cards);
  profile.unlockedShopItems = Array.from(unlockedShop);
  if (unlockedGmax.size > 0 || profile.unlockedGmaxSpeciesIds) {
    profile.unlockedGmaxSpeciesIds = Array.from(unlockedGmax);
  }
}
