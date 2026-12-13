export interface CharmCurseDefinition {
  id: string;
  kind: 'CHARM' | 'CURSE';
  nameZh: string;
  descZh: string;
  rewardBonusPct: number; // e.g. +30 for curses, 0 for charms
}

export interface CharacterCardDefinition {
  id: string;
  nameZh: string;
  titleZh: string;
  regionZh: string;
  trainerSprite: string;
  accentGradient: string;
  unlockCostSupplies: number; // 0 = unlocked by default
  passiveDescZh: string;
  startBonusMoney?: number;
  startBonusGreatBalls?: number;
}
