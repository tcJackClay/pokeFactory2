export type CampaignId =
  | 'standard'
  | 'low_bst'
  | 'classic'
  | 'gauntlet'
  | 'pokeball_limit'
  | 'nuzlocke_iron'
  | 'one_hp';

export interface CampaignDefinition {
  id: CampaignId;
  nameZh: string;
  badgeZh: string;
  descZh: string;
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
  campaignId: CampaignId;
  victory: boolean;
  badges: number;
  battlesWon: number;
  monsCaught: number;
  score: number;
  partySpeciesIds: string[];
  finishedAt: string;
}
