import type { CampaignDefinition, CampaignId, RunState } from '@rogue/shared';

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
    nameZh: '经典禁药挑战',
    badgeZh: '1.4x 积分',
    descZh: '禁止战斗中使用恢复道具，还原硬核对战体验。',
    scoreMultiplier: 1.4,
    forcedCurses: ['curse_no_battle_heal'],
  },
  {
    id: 'gauntlet',
    nameZh: '满级车轮试炼',
    badgeZh: '1.6x 积分',
    descZh: '初始搭档直接 Lv.50 起步，直面高强度连战！',
    scoreMultiplier: 1.6,
    forcedCurses: ['curse_wild_tough'],
    starterLevelOverride: 50,
  },
  {
    id: 'pokeball_limit',
    nameZh: '限球挑战',
    badgeZh: '1.8x 积分',
    descZh: '开局仅提供 3 颗精灵球，考验精准收服策略。',
    scoreMultiplier: 1.8,
    forcedCurses: ['curse_shop_tax'],
    maxPokeballsOverride: 3,
  },
  {
    id: 'low_bst',
    nameZh: '四人小队挑战',
    badgeZh: '2.0x 积分',
    descZh: '队伍上限缩减至 4 只，敌方等级额外提升。',
    scoreMultiplier: 2.0,
    forcedCurses: ['curse_party_limit', 'curse_party_limit', 'curse_wild_tough'],
  },
  {
    id: 'nuzlocke_iron',
    nameZh: '铁人放生挑战',
    badgeZh: '2.5x 积分',
    descZh: '强制开启放生诅咒 + 禁药诅咒 + 狂暴诅咒，步步惊心！',
    scoreMultiplier: 2.5,
    forcedCurses: ['curse_release_fainted', 'curse_no_battle_heal', 'curse_wild_tough'],
  },
  {
    id: 'one_hp',
    nameZh: '极限绝境挑战',
    badgeZh: '3.0x 积分',
    descZh: '全负面诅咒叠加的终极试炼，冲击排行榜巅峰！',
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

  return Math.max(100, Math.round(base * campaign.scoreMultiplier * diffMult));
}
