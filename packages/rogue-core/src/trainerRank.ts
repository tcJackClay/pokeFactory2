import type { AchievementRarity, PlayerProfile } from '@rogue/shared';
import { getAchievementById } from './achievements.js';
import { countClearedOrthodoxGenerations } from './generations.js';
import { isTownDistrictUnlocked, TOWN_DISTRICTS_CATALOG } from './hubUpgrades.js';

export const TRAINER_RANK_MAX = 99;

export type TrainerRankTierId = 'rookie' | 'elite' | 'expert' | 'master' | 'champion' | 'legend';

export interface TrainerRankTierMeta {
  id: TrainerRankTierId;
  minRank: number;
  nameZh: string;
  badgeClass: string;
  barClass: string;
  textClass: string;
}

export const TRAINER_RANK_TIERS: readonly TrainerRankTierMeta[] = [
  {
    id: 'rookie',
    minRank: 1,
    nameZh: '新星',
    badgeClass: 'border-[#1fc3b3] bg-gradient-to-b from-[#2fd8c7] to-[#139c8f]',
    barClass: 'from-[#2fd8c7] to-[#139c8f]',
    textClass: 'text-[#0f766e] dark:text-[#5eead4]',
  },
  {
    id: 'elite',
    minRank: 10,
    nameZh: '精锐',
    badgeClass: 'border-[#0ea5e9] bg-gradient-to-b from-[#38bdf8] to-[#0284c7]',
    barClass: 'from-[#38bdf8] to-[#0284c7]',
    textClass: 'text-[#0369a1] dark:text-[#7dd3fc]',
  },
  {
    id: 'expert',
    minRank: 25,
    nameZh: '专家',
    badgeClass: 'border-[#8b5cf6] bg-gradient-to-b from-[#a78bfa] to-[#6d28d9]',
    barClass: 'from-[#a78bfa] to-[#6d28d9]',
    textClass: 'text-[#6d28d9] dark:text-[#c4b5fd]',
  },
  {
    id: 'master',
    minRank: 45,
    nameZh: '大师',
    badgeClass: 'border-[#f59e0b] bg-gradient-to-b from-[#fbbf24] to-[#d97706]',
    barClass: 'from-[#fbbf24] to-[#d97706]',
    textClass: 'text-[#b45309] dark:text-[#fde047]',
  },
  {
    id: 'champion',
    minRank: 70,
    nameZh: '冠军',
    badgeClass: 'border-[#f43f5e] bg-gradient-to-b from-[#fb7185] to-[#be123c]',
    barClass: 'from-[#fb7185] to-[#be123c]',
    textClass: 'text-[#be123c] dark:text-[#fda4af]',
  },
  {
    id: 'legend',
    minRank: 90,
    nameZh: '传奇',
    badgeClass: 'border-[#fbbf24] bg-gradient-to-br from-[#f59e0b] via-[#ec4899] to-[#7c3aed]',
    barClass: 'from-[#f59e0b] via-[#ec4899] to-[#7c3aed]',
    textClass: 'text-[#c026d3] dark:text-[#f5d0fe]',
  },
] as const;

export interface TrainerRankPillar {
  id: 'achievements' | 'collection' | 'town' | 'conquest' | 'battle';
  labelZh: string;
  exp: number;
  summaryZh: string;
}

export interface TrainerRankInfo {
  rank: number;
  isMaxRank: boolean;
  totalExp: number;
  currentLevelExp: number;
  nextLevelExp: number;
  progressPct: number;
  tier: TrainerRankTierMeta;
  pillars: TrainerRankPillar[];
}

const ACHIEVEMENT_EXP_BY_RARITY: Record<AchievementRarity, number> = {
  common: 60,
  rare: 120,
  epic: 220,
  legendary: 360,
};

/**
 * EXP required to advance from `rank` to `rank + 1`.
 * Smooth linear progression: R1->R2 = 120, R10->R11 = 282, R50->R51 = 1002, R98->R99 = 1866.
 * Cumulative EXP to reach RANK 99 = 97,314 EXP (calibrated to real completionist catalogs).
 */
export function getTrainerRankStepExp(rank: number): number {
  const safeRank = Math.max(1, Math.floor(rank));
  return 120 + (safeRank - 1) * 18;
}

export function resolveTrainerRankTier(rank: number): TrainerRankTierMeta {
  let chosen = TRAINER_RANK_TIERS[0];
  for (const tier of TRAINER_RANK_TIERS) {
    if (rank >= tier.minRank) chosen = tier;
  }
  return chosen;
}

/**
 * Pure account-wide comprehensive mastery Rank (RANK 1..99).
 * Derived deterministically from existing persisted PlayerProfile fields (zero save migration).
 */
export function calculateTrainerRank(profile: PlayerProfile | null | undefined): TrainerRankInfo {
  if (!profile) {
    return {
      rank: 1,
      isMaxRank: false,
      totalExp: 0,
      currentLevelExp: 0,
      nextLevelExp: getTrainerRankStepExp(1),
      progressPct: 0,
      tier: TRAINER_RANK_TIERS[0],
      pillars: [
        { id: 'achievements', labelZh: '成就里程', exp: 0, summaryZh: '0 项成就' },
        { id: 'collection', labelZh: '图鉴收集', exp: 0, summaryZh: '0 种收录' },
        { id: 'town', labelZh: '城镇建设', exp: 0, summaryZh: '0 项升级' },
        { id: 'conquest', labelZh: '通关征服', exp: 0, summaryZh: '0 次殿堂' },
        { id: 'battle', labelZh: '连战履历', exp: 0, summaryZh: '0 场胜绩' },
      ],
    };
  }

  // 1. Achievements (rarity-weighted, deduplicated & validated against catalog)
  const uniqueCompleted = new Set(profile.completedQuests ?? []);
  let validAchCount = 0;
  let achExp = 0;
  for (const id of uniqueCompleted) {
    const def = getAchievementById(id);
    if (!def) continue;
    validAchCount += 1;
    achExp += def.rarity ? (ACHIEVEMENT_EXP_BY_RARITY[def.rarity] ?? 60) : 60;
  }

  // 2. Collection (Dex + Shiny + Mastered + Exotic Dual-Color)
  const dexCount = new Set(profile.safariSpeciesIds ?? []).size;
  const shinyCount = new Set(profile.shinySafariSpeciesIds ?? []).size;
  const masteredCount = new Set(profile.masteredSpeciesIds ?? []).size;
  const exoticNormCount = new Set(profile.collectedExoticIds ?? []).size;
  const exoticShinyCount = new Set(profile.collectedShinyExoticIds ?? []).size;
  const collectionExp =
    dexCount * 15 +
    shinyCount * 80 +
    masteredCount * 100 +
    exoticNormCount * 160 +
    exoticShinyCount * 320;
  const collectionParts = [`图鉴 ${dexCount}`];
  if (shinyCount > 0) collectionParts.push(`闪光 ${shinyCount}`);
  if (masteredCount > 0) collectionParts.push(`精通 ${masteredCount}`);
  if (exoticNormCount + exoticShinyCount > 0) {
    collectionParts.push(`异域 ${exoticNormCount + exoticShinyCount}`);
  }

  // 3. Town Construction (extra built districts beyond 3 defaults + hub upgrades)
  const builtDistricts = TOWN_DISTRICTS_CATALOG.filter((d) =>
    isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, d.id)
  ).length;
  const extraDistricts = Math.max(0, builtDistricts - 3);
  const upgradeCount = new Set(profile.hubUpgrades ?? []).size;
  const townExp = extraDistricts * 220 + upgradeCount * 140;

  // 4. Conquest & Mastery (anti-farming HoF cap at 20 + orthodox gens + challenges + difficulty/format + cards)
  const hofCount = Math.max(0, Math.floor(profile.hallOfFameCount ?? 0));
  const countedHof = Math.min(20, hofCount);
  const clearedGens = countClearedOrthodoxGenerations(profile.clearedGenerations);
  const clearedSpecialChallenges = new Set(
    (profile.clearedCampaignIds ?? []).filter((id) => id && id !== 'standard')
  ).size;
  const clearedDiffs = new Set(profile.clearedDifficulties ?? []);
  const clearedFormats = new Set(profile.clearedFormats ?? []);
  const extraCards = Math.max(0, new Set(profile.unlockedCardIds ?? []).size - 2);
  const conquestExp =
    countedHof * 350 +
    clearedGens * 450 +
    clearedSpecialChallenges * 350 +
    (clearedDiffs.has('AVERAGE') ? 300 : 0) +
    (clearedDiffs.has('BRUTAL') ? 800 : 0) +
    (clearedFormats.has('DOUBLES') ? 400 : 0) +
    extraCards * 200;
  const conquestParts = [`殿堂 ${hofCount}${hofCount > 20 ? '(计20)' : ''}`];
  if (clearedGens > 0) conquestParts.push(`${clearedGens}/9 世代`);
  if (clearedSpecialChallenges > 0) conquestParts.push(`${clearedSpecialChallenges} 挑战`);
  if (extraCards > 0) conquestParts.push(`${extraCards} 角色卡`);

  // 5. Battle & Victory Lap Career
  const streaks = profile.victoryLapBestStreakByDifficulty ?? {};
  const bestStreak = Math.min(30, Math.max(0, streaks.AVERAGE ?? 0, streaks.BRUTAL ?? 0));
  const brutalStreak = Math.min(30, Math.max(0, streaks.BRUTAL ?? 0));
  const totalWins = Math.max(0, Math.floor(profile.totalBattlesWon ?? 0));
  const countedWins = Math.min(2000, totalWins);
  const battleExp = bestStreak * 180 + brutalStreak * 80 + countedWins * 2;
  const battleParts = [`${totalWins} 胜`];
  if (bestStreak > 0) battleParts.push(`最高 ${bestStreak} 连战`);

  const pillars: TrainerRankPillar[] = [
    { id: 'achievements', labelZh: '成就里程', exp: achExp, summaryZh: `${validAchCount} 项成就` },
    { id: 'collection', labelZh: '图鉴收集', exp: collectionExp, summaryZh: collectionParts.join(' · ') },
    { id: 'town', labelZh: '城镇建设', exp: townExp, summaryZh: `${builtDistricts} 区域 · ${upgradeCount} 升级` },
    { id: 'conquest', labelZh: '通关征服', exp: conquestExp, summaryZh: conquestParts.join(' · ') },
    { id: 'battle', labelZh: '连战履历', exp: battleExp, summaryZh: battleParts.join(' · ') },
  ];

  const totalExp = pillars.reduce((sum, p) => sum + p.exp, 0);

  let rank = 1;
  let remaining = totalExp;
  while (rank < TRAINER_RANK_MAX) {
    const step = getTrainerRankStepExp(rank);
    if (remaining < step) break;
    remaining -= step;
    rank += 1;
  }

  const isMaxRank = rank >= TRAINER_RANK_MAX;
  const nextLevelExp = isMaxRank ? getTrainerRankStepExp(TRAINER_RANK_MAX - 1) : getTrainerRankStepExp(rank);
  const currentLevelExp = isMaxRank ? nextLevelExp : remaining;
  const progressPct = isMaxRank ? 100 : Math.min(99, Math.floor((currentLevelExp / nextLevelExp) * 100));

  return {
    rank,
    isMaxRank,
    totalExp,
    currentLevelExp,
    nextLevelExp,
    progressPct,
    tier: resolveTrainerRankTier(rank),
    pillars,
  };
}
