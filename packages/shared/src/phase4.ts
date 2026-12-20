import type { BattleFormat } from './constants.js';
import type { RogueMonInstance } from './battle.js';
import type { BattleGimmickId } from './types.js';

export type CampaignId =
  | 'standard'
  | 'low_bst'
  | 'classic'
  | 'gauntlet'
  | 'pokeball_limit'
  | 'nuzlocke_iron'
  | 'one_hp';

export type VictoryLapDifficulty = 'EASY' | 'AVERAGE' | 'BRUTAL';

export interface CampaignDefinition {
  id: CampaignId;
  nameZh: string;
  badgeZh: string;
  descZh: string;
  /** Additive score bonus percentage (e.g. 0.25 = +25% into the unified additive multiplier pool) */
  scoreBonusPct: number;
  /** Backwards-compatible multiplier view (1 + scoreBonusPct) */
  scoreMultiplier: number;
  forcedCurses: string[];
  starterLevelOverride?: number;
  maxPokeballsOverride?: number;
}

export interface LeaderboardEntry {
  id: string;
  profileId: string;
  nickname: string;
  equippedCardId: string;
  equippedLookId?: string | null;
  trainerSprite?: string;
  equippedTitleId?: string | null;
  equippedFrameId?: string;
  equippedBadgeIds?: string[];
  trainerRank?: number;
  campaignId: CampaignId;
  difficulty?: VictoryLapDifficulty;
  battleFormat?: BattleFormat;
  seed?: string;
  victory: boolean;
  badges: number;
  battlesWon: number;
  monsCaught: number;
  score: number;
  partySpeciesIds: string[];
  partyShinyFlags?: boolean[];
  finishedAt: string;
}

export interface HallOfFameChampion {
  id: string;
  profileId: string;
  nickname: string;
  equippedCardId: string;
  equippedLookId?: string | null;
  trainerSprite?: string;
  equippedTitleId?: string | null;
  equippedFrameId?: string;
  equippedBadgeIds?: string[];
  trainerRank?: number;
  difficulty: VictoryLapDifficulty;
  battleFormat: BattleFormat;
  campaignId: CampaignId;
  seed?: string;
  score: number;
  bestStreak: number;
  party: RogueMonInstance[];
  partySpeciesIds: string[];
  partyShinyFlags?: boolean[];
  enabledGimmicks?: BattleGimmickId[];
  isActivePool: boolean;
  clearedAt: string;
}

export interface HallOfFameChampionSummary {
  id: string;
  profileId: string;
  nickname: string;
  equippedCardId: string;
  equippedLookId?: string | null;
  trainerSprite?: string;
  equippedTitleId?: string | null;
  equippedFrameId?: string;
  equippedBadgeIds?: string[];
  trainerRank?: number;
  difficulty: VictoryLapDifficulty;
  battleFormat: BattleFormat;
  campaignId: CampaignId;
  seed?: string;
  score: number;
  bestStreak: number;
  partySpeciesIds: string[];
  partyShinyFlags?: boolean[];
  isActivePool: boolean;
  clearedAt: string;
}

export interface VictoryLapRankEntry {
  id: string;
  profileId: string;
  championId: string;
  nickname: string;
  equippedCardId: string;
  equippedLookId?: string | null;
  trainerSprite?: string;
  equippedTitleId?: string | null;
  equippedFrameId?: string;
  equippedBadgeIds?: string[];
  trainerRank?: number;
  difficulty: VictoryLapDifficulty;
  battleFormat: BattleFormat;
  campaignId: CampaignId;
  seed?: string;
  bestStreak: number;
  score: number;
  partySpeciesIds: string[];
  partyShinyFlags?: boolean[];
  achievedAt: string;
}
