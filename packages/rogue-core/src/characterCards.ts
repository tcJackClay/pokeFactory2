import type { CharacterCardDefinition, PlayerProfile } from '@rogue/shared';

/**
 * Legacy Building Supplies costs for pre-redesign saves.
 * Used ONCE in ProfileStore.normalizeProfile to refund every Building Supply spent on old cards.
 */
export const LEGACY_CARD_SUPPLIES_COST: Readonly<Record<string, number>> = {
  brendan: 0,
  may: 0,
  wally: 10,
  steven: 15,
  n: 15,
  lillie: 15,
  red: 20,
  nemona: 20,
  leon: 25,
  cynthia: 30,
};

/**
 * Pool of practical tactical held items for Steven's starting passive (no overpowered mega stones/leftovers spam,
 * clean mid-tier competitive items that make every run feel distinct).
 */
export const STEVEN_STARTER_HELD_POOL = [
  'sitrusberry',
  'lumberry',
  'focussash',
  'eviolite',
  'shellbell',
  'muscleband',
  'wiseglasses',
  'expertbelt',
  'quickclaw',
  'rockyhelmet',
] as const;

/**
 * Option A Horizontal Light Playstyle Character Cards:
 * - Zero Building Supplies (◈) cost — never competes with Town progression
 * - Equal horizontal value across 10 distinct playstyles
 * - Legendary Champions (Steven / Red / Leon / Cynthia) unlock via prestige Achievements
 * - Companion/Rival cards (Wally / Lillie / N / Nemona) unlock via either early Milestone OR Gold
 */
export const CHARACTER_CARDS: CharacterCardDefinition[] = [
  {
    id: 'brendan',
    nameZh: '祐树',
    titleZh: '丰缘新星',
    regionZh: '丰缘',
    trainerSprite: 'brendan',
    accentGradient: 'from-emerald-950 via-teal-900/50 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'free',
    unlockConditionZh: '默认解锁',
    passiveTagZh: '稳健起步',
    passiveDescZh: '开局冒险资金 +₽500，前期商店补给更充裕。',
    startBonusMoney: 500,
  },
  {
    id: 'may',
    nameZh: '小遥',
    titleZh: '丰缘探索者',
    regionZh: '丰缘',
    trainerSprite: 'may',
    accentGradient: 'from-rose-950 via-pink-900/40 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'free',
    unlockConditionZh: '默认解锁',
    passiveTagZh: '精准捕手',
    passiveDescZh: '开局额外携带 2 颗超级球，且局内野生捕获率 +8%。',
    startBonusGreatBalls: 2,
    wildCatchRateMult: 1.08,
  },
  {
    id: 'wally',
    nameZh: '满充',
    titleZh: '逆袭的挑战者',
    regionZh: '丰缘',
    trainerSprite: 'wally',
    accentGradient: 'from-lime-950 via-emerald-900/40 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'milestone_or_gold',
    unlockCostMoney: 3000,
    unlockAchievementId: 'gym_4',
    unlockConditionZh: '达成「半程徽章」成就 或 ₽3,000 解锁',
    passiveTagZh: '极速练级',
    passiveDescZh: '每胜软等级上限推进 +1 级，且局内经验获取 +15%，更快成型进化。',
    expGainMult: 1.15,
    softCapStepBonus: 1,
  },
  {
    id: 'lillie',
    nameZh: '莉莉艾',
    titleZh: '阿罗拉同行者',
    regionZh: '阿罗拉',
    trainerSprite: 'lillie',
    accentGradient: 'from-sky-950 via-indigo-950/60 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'milestone_or_gold',
    unlockCostMoney: 5000,
    unlockAchievementId: 'gym_8',
    unlockConditionZh: '达成「八大徽章」成就 或 ₽5,000 解锁',
    passiveTagZh: '旅途疗愈',
    passiveDescZh: '休息站全队恢复服务与恢复药售价 -25%，续航更省心。',
    reststopHealDiscountMult: 0.75,
  },
  {
    id: 'n',
    nameZh: 'N',
    titleZh: '理想之声',
    regionZh: '合众',
    trainerSprite: 'n',
    accentGradient: 'from-teal-950 via-cyan-950/60 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'milestone_or_gold',
    unlockCostMoney: 6000,
    unlockAchievementId: 'safari_15',
    unlockConditionZh: '达成「原野起步」成就 或 ₽6,000 解锁',
    passiveTagZh: '星光亲和',
    passiveDescZh: '局内野生与巢穴遭遇闪光宝可梦的概率 +15%。',
    wildShinyRateMult: 1.15,
  },
  {
    id: 'nemona',
    nameZh: '妮莫',
    titleZh: '帕底亚对战狂热者',
    regionZh: '帕底亚',
    trainerSprite: 'nemona',
    accentGradient: 'from-orange-950 via-amber-950/50 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'milestone_or_gold',
    unlockCostMoney: 8000,
    unlockAchievementId: 'battle_veteran_50',
    unlockConditionZh: '达成「百战老兵」成就 或 ₽8,000 解锁',
    passiveTagZh: '赏金猎人',
    passiveDescZh: '局内训练家、劲敌与馆主对战胜利赏金 +20%。',
    trainerBountyMult: 1.2,
  },
  {
    id: 'steven',
    nameZh: '大吾',
    titleZh: '丰缘冠军·稀石藏家',
    regionZh: '丰缘',
    trainerSprite: 'steven',
    accentGradient: 'from-slate-800 via-sky-950/70 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'achievement',
    unlockAchievementId: 'champion',
    unlockConditionZh: '成就专属：达成「初登名人堂」解锁',
    passiveTagZh: '稀石秘宝',
    passiveDescZh: '每局出发随机获赠 1 件实用携带道具放入背包。',
    startRandomHeldItem: true,
  },
  {
    id: 'red',
    nameZh: '赤红',
    titleZh: '白银山传奇',
    regionZh: '关都',
    trainerSprite: 'red',
    accentGradient: 'from-red-950 via-rose-950/60 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'achievement',
    unlockAchievementId: 'vl_streak_5',
    unlockConditionZh: '成就专属：胜利圈达成 5 连胜解锁',
    passiveTagZh: '白银威压',
    passiveDescZh: '每局开局自带力量强化 ×1 与特攻强化 ×1（战中随时爆发）。',
    startBattleBoosters: { 'x-attack': 1, 'x-sp-atk': 1 },
  },
  {
    id: 'leon',
    nameZh: '丹帝',
    titleZh: '伽勒尔不败冠军',
    regionZh: '伽勒尔',
    trainerSprite: 'leon',
    accentGradient: 'from-purple-950 via-fuchsia-950/50 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'achievement',
    unlockAchievementId: 'diff_hard_clear',
    unlockConditionZh: '成就专属：困难或残酷难度通关解锁',
    passiveTagZh: '冠军礼遇',
    passiveDescZh: '每局首次购买招式学习器或机制道具享 7 折优惠。',
    firstTmOrGimmickDiscountMult: 0.7,
  },
  {
    id: 'cynthia',
    nameZh: '竹兰',
    titleZh: '神奥神话冠军',
    regionZh: '神奥',
    trainerSprite: 'cynthia',
    accentGradient: 'from-amber-950 via-yellow-950/40 to-slate-950',
    unlockCostSupplies: 0,
    unlockType: 'achievement',
    unlockAchievementId: 'diff_brutal_clear',
    unlockConditionZh: '成就专属：残酷难度通关解锁',
    passiveTagZh: '多属性大师',
    passiveDescZh: '结算时队伍每多 1 种不同主属性，局外金币与评分 +5%（最高 +30%）。',
    multiTypeRewardBonusPerType: 0.05,
  },
];

export function getCharacterCardById(id: string): CharacterCardDefinition {
  return CHARACTER_CARDS.find((c) => c.id === id) ?? CHARACTER_CARDS[0];
}

export function canUnlockCardByAchievement(card: CharacterCardDefinition, profile: PlayerProfile): boolean {
  if (card.unlockType === 'free') return true;
  if (!card.unlockAchievementId) return false;
  return (
    profile.completedQuests.includes(card.unlockAchievementId) ||
    profile.claimedQuests.includes(card.unlockAchievementId)
  );
}

export function computeLegacyCardSuppliesRefund(unlockedCardIds: string[] | undefined): number {
  if (!Array.isArray(unlockedCardIds)) return 0;
  let total = 0;
  for (const id of new Set(unlockedCardIds)) {
    total += LEGACY_CARD_SUPPLIES_COST[id] ?? 0;
  }
  return total;
}
