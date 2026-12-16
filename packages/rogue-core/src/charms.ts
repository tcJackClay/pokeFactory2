import type { CharmCurseDefinition } from '@rogue/shared';

export const CHARMS_CATALOG: CharmCurseDefinition[] = [
  {
    id: 'charm_shop_discount',
    kind: 'CHARM',
    nameZh: '折扣护符',
    descZh: '休息站商店全商品享受 7 折优惠',
    rewardBonusPct: 0,
  },
  {
    id: 'charm_catching',
    kind: 'CHARM',
    nameZh: '捕获护符',
    descZh: '野生宝可梦捕获率提升至 1.8 倍',
    rewardBonusPct: 0,
  },
  {
    id: 'charm_exp',
    kind: 'CHARM',
    nameZh: '幸运蛋护符',
    descZh: '战斗获得的经验值提升至 1.5 倍',
    rewardBonusPct: 0,
  },
  {
    id: 'charm_bounty',
    kind: 'CHARM',
    nameZh: '护符金币',
    descZh: '所有战斗胜利赏金提升 50%',
    rewardBonusPct: 50,
  },
  {
    id: 'charm_wild_shiny',
    kind: 'CHARM',
    nameZh: '闪耀护符',
    descZh: '野生遭遇出现闪光宝可梦的概率大幅提升',
    rewardBonusPct: 0,
  },
  {
    id: 'charm_extra_life',
    kind: 'CHARM',
    nameZh: '复活护符',
    descZh: '团灭时消耗此护符，令全队以 50% HP 复活并继续冒险',
    rewardBonusPct: 0,
  },
  {
    id: 'charm_recovery',
    kind: 'CHARM',
    nameZh: '治愈护符',
    descZh: '每场战斗胜利后，全队存活宝可梦自动回复 15% 最大 HP',
    rewardBonusPct: 0,
  },
];

export const CURSES_CATALOG: CharmCurseDefinition[] = [
  {
    id: 'curse_party_limit',
    kind: 'CURSE',
    nameZh: '孤狼诅咒',
    descZh: '最大队伍人数限制为 4 只（战斗赏金 +30%）',
    rewardBonusPct: 30,
  },
  {
    id: 'curse_no_battle_heal',
    kind: 'CURSE',
    nameZh: '禁药诅咒',
    descZh: '战斗中禁止使用背包伤药类道具（战斗赏金 +25%）',
    rewardBonusPct: 25,
  },
  {
    id: 'curse_shop_tax',
    kind: 'CURSE',
    nameZh: '通胀诅咒',
    descZh: '休息站商店商品价格上涨 40%（战斗赏金 +20%）',
    rewardBonusPct: 20,
  },
  {
    id: 'curse_release_fainted',
    kind: 'CURSE',
    nameZh: '放生诅咒 (Nuzlocke)',
    descZh: '战败濒死的宝可梦将永久离队（战斗赏金 +50%）',
    rewardBonusPct: 50,
  },
  {
    id: 'curse_wild_tough',
    kind: 'CURSE',
    nameZh: '狂暴诅咒',
    descZh: '所有敌方宝可梦等级额外 +2（战斗赏金 +35%）',
    rewardBonusPct: 35,
  },
  {
    id: 'curse_everstone',
    kind: 'CURSE',
    nameZh: '不变之石诅咒',
    descZh: '本局禁止所有宝可梦进化（战斗赏金 +40%）',
    rewardBonusPct: 40,
  },
  {
    id: 'curse_species_clause',
    kind: 'CURSE',
    nameZh: '唯一物种诅咒',
    descZh: '同行队伍中不可携带重复物种（战斗赏金 +20%）',
    rewardBonusPct: 20,
  },
];

export function getShopPriceMultiplier(activeCharms: string[] = [], activeCurses: string[] = []): number {
  let mult = 1.0;
  if (activeCharms.includes('charm_shop_discount')) mult *= 0.7;
  if (activeCurses.includes('curse_shop_tax')) mult *= 1.4;
  return mult;
}

export function getBountyMultiplier(
  activeCharms: string[] = [],
  activeCurses: string[] = [],
  healingFlaskEnabled = false
): number {
  let bonusPct = healingFlaskEnabled ? 15 : 0;
  for (const c of [...CHARMS_CATALOG, ...CURSES_CATALOG]) {
    if (activeCharms.includes(c.id) || activeCurses.includes(c.id)) {
      bonusPct += c.rewardBonusPct;
    }
  }
  return 1 + bonusPct / 100;
}

export function getMaxPartySize(activeCurses: string[] = []): number {
  return activeCurses.includes('curse_party_limit') ? 4 : 6;
}
