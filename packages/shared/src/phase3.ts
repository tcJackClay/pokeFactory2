export interface CharmCurseDefinition {
  id: string;
  kind: 'CHARM' | 'CURSE';
  nameZh: string;
  descZh: string;
  rewardBonusPct: number; // e.g. +30 for curses, 0 for charms
}

export type CardUnlockType = 'free' | 'gold' | 'achievement' | 'milestone_or_gold';

export interface CharacterCardDefinition {
  id: string;
  nameZh: string;
  titleZh: string;
  regionZh: string;
  trainerSprite: string;
  accentGradient: string;
  /** @deprecated Kept at 0 so character cards never cost Building Supplies */
  unlockCostSupplies: number;
  unlockType: CardUnlockType;
  unlockCostMoney?: number;
  unlockConditionZh: string;
  unlockAchievementId?: string;
  unlockAchievementIds?: string[];
  passiveTagZh: string;
  passiveDescZh: string;
  startBonusMoney?: number;
  startBonusGreatBalls?: number;
  startBonusUltraBalls?: number;
  startBonusFullRestores?: number;
  startHeldItems?: Record<string, number>;
  wildCatchRateMult?: number;
  wildIvFloorBonus?: number;
  expGainMult?: number;
  softCapStepBonus?: number;
  reststopHealDiscountMult?: number;
  reststopBallDiscountMult?: number;
  reststopRareDiscountMult?: number;
  reststopExtraHeldSlots?: number;
  wildShinyRateMult?: number;
  trainerBountyMult?: number;
  startRandomHeldItem?: boolean;
  startBattleBoosters?: Partial<Record<'x-attack' | 'x-sp-atk', number>>;
  firstTmOrGimmickDiscountMult?: number;
  multiTypeRewardBonusPerType?: number;
  gymWinBonusRareCandy?: number;
  bossWinBonusMoney?: number;
  rivalOrHideoutBountyMoney?: number;
  rivalOrHideoutHealRatio?: number;
  specialRoomBonusMoney?: number;
  postRunSuppliesMult?: number;
  postRunBonusSafariBalls?: number;
  /** Optional high-skill leaderboard contract archetype for Prestige cards */
  leaderboardContract?:
    | 'rainbow_pure'
    | 'dragon_flight'
    | 'mineral_guard'
    | 'kanto_origin'
    | 'small_squad'
    | 'low_bst';
  leaderboardContractLabelZh?: string;
  leaderboardContractDescZh?: string;
}
