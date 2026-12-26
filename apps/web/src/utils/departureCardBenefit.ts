import { getHeldItemZh } from '@rogue/core';
import type { CharacterCardDefinition } from '@rogue/shared';

const increase = (multiplier: number) => `+${Math.round((multiplier - 1) * 100)}%`;
const discount = (multiplier: number) => `${Math.round(multiplier * 100) / 10} 折`;

// Show one applicable benefit on the normal departure gate. Full abilities stay on the character page.
export function departureCardBenefit(card: CharacterCardDefinition, bagWipe: boolean, maxPokeballs?: number) {
  if (card.startBonusMoney) return `多带 ${card.startBonusMoney} 元`;
  if (!bagWipe) {
    // A campaign ball limit replaces all starting balls, including the card bonus.
    const gifts: string[] = [];
    if (maxPokeballs === undefined) {
      if (card.startBonusGreatBalls) return `多带 ${card.startBonusGreatBalls} 个超级球`;
      if (card.startBonusUltraBalls) gifts.push(`高级球×${card.startBonusUltraBalls}`);
    }
    if (card.startBonusFullRestores) gifts.push(`全复药×${card.startBonusFullRestores}`);
    if (card.startRandomHeldItem) gifts.push('随机携带物×1');
    for (const [id, count] of Object.entries(card.startHeldItems ?? {})) {
      if (count > 0) gifts.push(`${getHeldItemZh(id)}×${count}`);
    }
    if (gifts.length) return gifts.join(' · ');
  }

  if (card.wildCatchRateMult) return `野生捕获率 ${increase(card.wildCatchRateMult)}`;
  if (card.softCapStepBonus) return '等级上限提升更快';
  if (card.wildIvFloorBonus) return `野生个体值下限 +${card.wildIvFloorBonus}`;
  if (card.reststopBallDiscountMult) return `休息站精灵球 ${discount(card.reststopBallDiscountMult)}`;
  if (card.reststopHealDiscountMult) return `休息站回复药 ${discount(card.reststopHealDiscountMult)}`;
  if (card.reststopRareDiscountMult) return `稀有道具 ${discount(card.reststopRareDiscountMult)}`;
  if (card.firstTmOrGimmickDiscountMult) return `首购招式机或机制道具 ${discount(card.firstTmOrGimmickDiscountMult)}`;
  if (card.wildShinyRateMult) return `野生闪光率 ${increase(card.wildShinyRateMult)}`;
  if (card.trainerBountyMult) return `训练家赏金 ${increase(card.trainerBountyMult)}`;
  if (card.bossWinBonusMoney) return `守关战获胜 +${card.bossWinBonusMoney} 元`;
  if (card.gymWinBonusRareCandy) return `击败馆主得神奇糖果×${card.gymWinBonusRareCandy}`;
  if (card.rivalOrHideoutBountyMoney) return `击败劲敌 +${card.rivalOrHideoutBountyMoney} 元`;
  if (card.specialRoomBonusMoney) return `完成奇遇 +${card.specialRoomBonusMoney} 元`;
  if (card.postRunSuppliesMult) return `结算建材 ${increase(card.postRunSuppliesMult)}`;
  if (card.multiTypeRewardBonusPerType) return `每种主属性结算金 +${Math.round(card.multiTypeRewardBonusPerType * 100)}%`;
  if (bagWipe && card.startRandomHeldItem) return '裸包不赠携带物';
  return card.passiveTagZh;
}
