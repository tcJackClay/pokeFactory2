import type { CampaignDefinition, CampaignId, RunState } from '@rogue/shared';
import { getCharacterCardById } from './characterCards.js';

export const CAMPAIGNS_CATALOG: CampaignDefinition[] = [
  {
    id: 'standard',
    nameZh: '自由肉鸽冒险',
    badgeZh: '标准',
    descZh: '无强制限制，自由搭配护符、诅咒与赛制。',
    scoreMultiplier: 1.0,
    forcedCurses: [],
  },
  {
    id: 'classic',
    nameZh: '大赛规则',
    badgeZh: '1.4x 积分',
    descZh: '遵循官方对战大赛规则，战斗中禁用背包恢复道具。',
    scoreMultiplier: 1.4,
    forcedCurses: ['curse_no_battle_heal'],
  },
  {
    id: 'gauntlet',
    nameZh: '神仙打架',
    badgeZh: '1.6x 积分',
    descZh: '搭档 Lv.50 起步，跳过发育直接高强连战！',
    scoreMultiplier: 1.6,
    forcedCurses: ['curse_wild_tough'],
    starterLevelOverride: 50,
  },
  {
    id: 'pokeball_limit',
    nameZh: '三球入魂',
    badgeZh: '1.8x 积分',
    descZh: '开局仅 3 颗精灵球且物价上涨，每球必争。',
    scoreMultiplier: 1.8,
    forcedCurses: ['curse_shop_tax'],
    maxPokeballsOverride: 3,
  },
  {
    id: 'low_bst',
    nameZh: '怪物猎人',
    badgeZh: '2.0x 积分',
    descZh: '4 人狩猎小队上限（最多带 4 只），全图敌人强化！',
    scoreMultiplier: 2.0,
    forcedCurses: ['curse_party_limit', 'curse_party_limit', 'curse_wild_tough'],
  },
  {
    id: 'nuzlocke_iron',
    nameZh: '一命铁人',
    badgeZh: '2.5x 积分',
    descZh: '濒死永久放生 + 战斗禁药 + 强敌压阵。',
    scoreMultiplier: 2.5,
    forcedCurses: ['curse_release_fainted', 'curse_no_battle_heal', 'curse_wild_tough'],
  },
  {
    id: 'one_hp',
    nameZh: '地狱全开',
    badgeZh: '3.0x 积分',
    descZh: '减员、禁药、通胀、放生、强敌全开！',
    scoreMultiplier: 3.0,
    forcedCurses: [
      'curse_party_limit',
      'curse_no_battle_heal',
      'curse_shop_tax',
      'curse_release_fainted',
      'curse_wild_tough',
    ],
  },
];

export function getCampaignById(id?: string): CampaignDefinition {
  return CAMPAIGNS_CATALOG.find((c) => c.id === id) ?? CAMPAIGNS_CATALOG[0];
}

export function calculateRunScore(run: RunState): number {
  const campaign = getCampaignById(run.campaignId);
  const diffMult =
    run.difficulty === 'EASY'
      ? 0.8
      : run.difficulty === 'HARD'
        ? 1.3
        : run.difficulty === 'BRUTAL'
          ? 1.6
          : 1.0;

  const base =
    run.badges * 1000 +
    run.stats.battlesWon * 150 +
    run.stats.monsCaught * 120 +
    run.stats.shinyCaught * 500 +
    run.stats.legendsCaught * 800 +
    (run.status === 'VICTORY' ? 5000 : 0);

  // Cynthia Option A passive: +5% score per unique primary type in final party (max +30%)
  let cardMult = 1.0;
  if (run.equippedCardId) {
    const card = getCharacterCardById(run.equippedCardId);
    if (card.multiTypeRewardBonusPerType && run.party?.length) {
      const uniqueTypes = new Set(run.party.map((m) => m.types?.[0]).filter(Boolean)).size;
      cardMult = 1 + Math.min(6, uniqueTypes) * card.multiTypeRewardBonusPerType;
    }
  }

  return Math.max(100, Math.round(base * campaign.scoreMultiplier * diffMult * cardMult));
}
