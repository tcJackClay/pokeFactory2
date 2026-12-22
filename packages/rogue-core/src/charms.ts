import type { CharmCurseDefinition } from '@rogue/shared';

export interface AuthenticCharmCurseMeta extends CharmCurseDefinition {
  pairedEffect?: string;
  stackable?: boolean;
  poolDisabled?: boolean; // Excluded from random Dark Deal / Snowball pools (e.g. Shrine-only)
}

/**
 * Authentic GBA Emerald Rogue 2.0 In-Run Charms (include/rogue_charms.h, src/rogue_charms.c:22-219)
 * Obtained ONLY in-run (Dark Deal / Shrine); no out-of-run Hub Charm Altar.
 */
export const CHARMS_CATALOG: AuthenticCharmCurseMeta[] = [
  { id: 'charm_shop_discount', kind: 'CHARM', pairedEffect: 'shop_price', stackable: true, nameZh: '折扣护符', descZh: '休息站商店价格 -50%/层', rewardBonusPct: 0 },
  { id: 'charm_catching', kind: 'CHARM', pairedEffect: 'catch_rate', stackable: true, nameZh: '捕获护符', descZh: '精灵球捕获率 +200%/层', rewardBonusPct: 0 },
  { id: 'charm_flinch', kind: 'CHARM', pairedEffect: 'flinch', stackable: true, nameZh: '畏缩护符', descZh: '我方攻击 +15%/层概率令对手畏缩（上限 90%）', rewardBonusPct: 0 },
  { id: 'charm_crit', kind: 'CHARM', pairedEffect: 'crit', stackable: true, nameZh: '要害护符', descZh: '我方招式击中要害等级 +1/层', rewardBonusPct: 0 },
  { id: 'charm_shed_skin', kind: 'CHARM', pairedEffect: 'shed_skin', stackable: true, nameZh: '蜕皮护符', descZh: '回合末 25%/层概率解除我方异常（上限 90%）', rewardBonusPct: 0 },
  { id: 'charm_wild_iv', kind: 'CHARM', pairedEffect: 'wild_iv', stackable: true, nameZh: '强壮护符', descZh: '野生宝可梦全项个体值 +20/层（上限 31）', rewardBonusPct: 0 },
  { id: 'charm_grace', kind: 'CHARM', pairedEffect: 'grace', stackable: true, nameZh: '天恩护符', descZh: '我方招式追加效果触发率 +75%/层', rewardBonusPct: 0 },
  { id: 'charm_wild_count', kind: 'CHARM', pairedEffect: 'wild_count', stackable: true, nameZh: '野生护符', descZh: '路线野生遭遇点位 +2/层', rewardBonusPct: 0 },
  { id: 'charm_priority', kind: 'CHARM', pairedEffect: 'priority', stackable: true, nameZh: '先制护符', descZh: '每回合 15%/层概率令我方抢先出招（上限 90%）', rewardBonusPct: 0 },
  { id: 'charm_endure', kind: 'CHARM', pairedEffect: 'endure', stackable: true, nameZh: '挺住护符', descZh: '受到致命伤时 40%/层概率保留 1 点 HP（上限 90%）', rewardBonusPct: 0 },
  { id: 'charm_torment', kind: 'CHARM', pairedEffect: 'torment', stackable: false, nameZh: '无理取闹护符', descZh: '对手陷入永久无理取闹，无法连续使用同一招式', rewardBonusPct: 0 },
  { id: 'charm_pressure', kind: 'CHARM', pairedEffect: 'pressure', stackable: false, nameZh: '压迫感护符', descZh: '对手每次出招额外消耗 1 点 PP', rewardBonusPct: 0 },
  { id: 'charm_unaware', kind: 'CHARM', pairedEffect: 'unaware', stackable: false, nameZh: '纯朴护符', descZh: '我方攻击与受击时无视对手能力变化', rewardBonusPct: 0 },
  { id: 'charm_adaptability', kind: 'CHARM', pairedEffect: 'adaptability', stackable: true, nameZh: '适应力护符', descZh: '我方本系加成额外 +50%/层（上限 +150%）', rewardBonusPct: 0 },
  { id: 'charm_extra_life', kind: 'CHARM', stackable: true, poolDisabled: true, nameZh: '圣灰（复活护符）', descZh: '团灭时消耗 1 份，令全队满血满状态复活并返回地图', rewardBonusPct: 0 },
];

/**
 * Authentic GBA Emerald Rogue 2.0 In-Run Curses (include/rogue_charms.h, src/rogue_charms.c:22-391)
 * Zero bounty bonus (pure risk/trade-off from Dark Deal, Shrine, Snowball & Victory Lap).
 */
export const CURSES_CATALOG: AuthenticCharmCurseMeta[] = [
  { id: 'curse_shop_tax', kind: 'CURSE', pairedEffect: 'shop_price', stackable: true, nameZh: '通胀诅咒', descZh: '休息站商店价格 +40%/层', rewardBonusPct: 0 },
  { id: 'curse_catching', kind: 'CURSE', pairedEffect: 'catch_rate', stackable: true, nameZh: '脱逃诅咒', descZh: '精灵球捕获率 -40%/层', rewardBonusPct: 0 },
  { id: 'curse_flinch', kind: 'CURSE', pairedEffect: 'flinch', stackable: true, nameZh: '畏缩诅咒', descZh: '对手攻击 +10%/层概率令我方畏缩（上限 90%）', rewardBonusPct: 0 },
  { id: 'curse_crit', kind: 'CURSE', pairedEffect: 'crit', stackable: true, nameZh: '要害诅咒', descZh: '对手招式击中要害等级 +1/层', rewardBonusPct: 0 },
  { id: 'curse_shed_skin', kind: 'CURSE', pairedEffect: 'shed_skin', stackable: true, nameZh: '蜕皮诅咒', descZh: '回合末 15%/层概率解除对手异常（上限 90%）', rewardBonusPct: 0 },
  { id: 'curse_wild_iv', kind: 'CURSE', pairedEffect: 'wild_iv', stackable: true, nameZh: '虚弱诅咒', descZh: '野生宝可梦全项个体值 -20/层', rewardBonusPct: 0 },
  { id: 'curse_grace', kind: 'CURSE', pairedEffect: 'grace', stackable: true, nameZh: '天恩诅咒', descZh: '对手招式追加效果触发率 +50%/层', rewardBonusPct: 0 },
  { id: 'curse_wild_count', kind: 'CURSE', pairedEffect: 'wild_count', stackable: true, nameZh: '荒芜诅咒', descZh: '路线野生遭遇点位 -1/层', rewardBonusPct: 0 },
  { id: 'curse_priority', kind: 'CURSE', pairedEffect: 'priority', stackable: true, nameZh: '先制诅咒', descZh: '每回合 10%/层概率令对手抢先出招（上限 90%）', rewardBonusPct: 0 },
  { id: 'curse_endure', kind: 'CURSE', pairedEffect: 'endure', stackable: false, nameZh: '挺住诅咒', descZh: '对手受致命伤时 20% 概率保留 1 点 HP', rewardBonusPct: 0 },
  { id: 'curse_torment', kind: 'CURSE', pairedEffect: 'torment', stackable: false, nameZh: '无理取闹诅咒', descZh: '我方陷入永久无理取闹，无法连续使用同一招式', rewardBonusPct: 0 },
  { id: 'curse_pressure', kind: 'CURSE', pairedEffect: 'pressure', stackable: false, nameZh: '压迫感诅咒', descZh: '我方每次出招额外消耗 1 点 PP', rewardBonusPct: 0 },
  { id: 'curse_unaware', kind: 'CURSE', pairedEffect: 'unaware', stackable: false, nameZh: '纯朴诅咒', descZh: '对手无视我方能力强化', rewardBonusPct: 0 },
  { id: 'curse_adaptability', kind: 'CURSE', pairedEffect: 'adaptability', stackable: true, nameZh: '适应力诅咒', descZh: '对手本系加成额外 +50%/层（上限 +150%）', rewardBonusPct: 0 },
  // Curse-only GBA effects
  { id: 'curse_party_limit', kind: 'CURSE', stackable: true, poolDisabled: true, nameZh: '队伍上限诅咒', descZh: '每层令最大同行队伍上限 -1（最高 5 层降至 1 只）', rewardBonusPct: 0 },
  { id: 'curse_everstone', kind: 'CURSE', stackable: false, nameZh: '不变之石诅咒', descZh: '本局禁止所有宝可梦进化', rewardBonusPct: 0 },
  { id: 'curse_no_battle_heal', kind: 'CURSE', stackable: false, nameZh: '禁药诅咒', descZh: '战斗中禁止使用除精灵球外的背包道具', rewardBonusPct: 0 },
  { id: 'curse_species_clause', kind: 'CURSE', stackable: false, nameZh: '唯一物种诅咒', descZh: '不可收服队伍中已有的宝可梦物种', rewardBonusPct: 0 },
  { id: 'curse_item_shuffle', kind: 'CURSE', stackable: false, nameZh: '乱装诅咒', descZh: '每次进入战斗时随机打乱全队携带道具', rewardBonusPct: 0 },
  { id: 'curse_snowball', kind: 'CURSE', stackable: false, poolDisabled: true, nameZh: '滚雪球诅咒', descZh: '每赢取 1 枚徽章额外获得 1 枚随机诅咒', rewardBonusPct: 0 },
  { id: 'curse_wild_tough', kind: 'CURSE', stackable: false, poolDisabled: true, nameZh: '强敌诅咒', descZh: '全图野生与训练家等级上限及压迫力提升', rewardBonusPct: 0 },
  { id: 'curse_release_fainted', kind: 'CURSE', stackable: false, poolDisabled: true, nameZh: '放生诅咒', descZh: '战斗中濒死的宝可梦战后永久放生，且商店不售卖复活药', rewardBonusPct: 0 },
];

export function countEffectStacks(list: string[] | undefined, id: string): number {
  if (!list || list.length === 0) return 0;
  let n = 0;
  for (const x of list) if (x === id) n++;
  return Math.min(100, n);
}

export function getCharmCurseMeta(id: string): AuthenticCharmCurseMeta | undefined {
  return CHARMS_CATALOG.find((c) => c.id === id) ?? CURSES_CATALOG.find((c) => c.id === id);
}

/**
 * Authentic GBA shop price scaling (src/shop.c:715-729):
 * Discount Charm -50%/stack, Inflation Curse +40%/stack, net = max(0%, 100 + inc - dec).
 */
export function getShopPriceMultiplier(activeCharms: string[] = [], activeCurses: string[] = []): number {
  const dec = countEffectStacks(activeCharms, 'charm_shop_discount') * 50;
  const inc = countEffectStacks(activeCurses, 'curse_shop_tax') * 40;
  const totalPerc = Math.max(5, 100 + inc - dec);
  return totalPerc / 100;
}

/**
 * Authentic GBA catch-rate modifier (src/rogue_controller.c:1005-1006):
 * Catching Charm +200%/stack, Catching Curse -40%/stack.
 */
export function getCatchRateCharmMultiplier(activeCharms: string[] = [], activeCurses: string[] = []): number {
  const inc = countEffectStacks(activeCharms, 'charm_catching') * 200;
  const dec = countEffectStacks(activeCurses, 'curse_catching') * 40;
  return Math.max(0.1, (100 + inc - dec) / 100);
}

/** Authentic GBA wild IV delta (src/rogue_controller.c:1109-1110): +20/stack vs -20/stack */
export function getWildIvCharmDelta(activeCharms: string[] = [], activeCurses: string[] = []): number {
  return countEffectStacks(activeCharms, 'charm_wild_iv') * 20 - countEffectStacks(activeCurses, 'curse_wild_iv') * 20;
}

/** Authentic GBA route wild count delta (src/rogue_controller.c:7399-7451): +2/stack vs -1/stack */
export function getWildCountCharmDelta(activeCharms: string[] = [], activeCurses: string[] = []): number {
  return countEffectStacks(activeCharms, 'charm_wild_count') * 2 - countEffectStacks(activeCurses, 'curse_wild_count');
}

/** Authentic GBA: Charms & Curses give ZERO battle bounty multiplier */
export function getBountyMultiplier(
  _activeCharms: string[] = [],
  _activeCurses: string[] = [],
  _unusedFlaskFlag = false
): number {
  return 1.0;
}

/**
 * Authentic GBA Party Capacity Curse (src/rogue_charms.c:350-361):
 * maxParty = 6 - min(stacks, 5) (shrinks 6 -> 5 -> 4 -> 3 -> 2 -> 1).
 */
export function getMaxPartySize(activeCurses: string[] = []): number {
  const stacks = countEffectStacks(activeCurses, 'curse_party_limit');
  return Math.max(1, 6 - Math.min(5, stacks));
}

/**
 * Authentic GBA Dark Deal roll (Rogue_Encounter_Graveyard, rogue_controller.c:9579-9586):
 * Offers 3 distinct random non-disabled Charms + 1 pre-rolled random Curse whose pairedEffect
 * does NOT match any of the 3 offered Charms (and skips already-owned non-stackable curses).
 */
export function rollDarkDealOffering(
  seed: string,
  activeCharms: string[] = [],
  activeCurses: string[] = []
): { charms: AuthenticCharmCurseMeta[]; hiddenCurse: AuthenticCharmCurseMeta } {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const nextInt = (max: number) => {
    h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
    return max > 0 ? h % max : 0;
  };
  const shuffle = <T,>(arr: T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const charmPool = CHARMS_CATALOG.filter(
    (c) => !c.poolDisabled && (c.stackable !== false || !activeCharms.includes(c.id))
  );
  const pickedCharms = shuffle(charmPool).slice(0, 3);
  const blockedPairs = new Set(pickedCharms.map((c) => c.pairedEffect).filter(Boolean));

  const cursePool = CURSES_CATALOG.filter(
    (c) =>
      !c.poolDisabled &&
      (!c.pairedEffect || !blockedPairs.has(c.pairedEffect)) &&
      (c.stackable !== false || !activeCurses.includes(c.id))
  );
  const nonOwnedFallback = CURSES_CATALOG.filter(
    (c) => !c.poolDisabled && (c.stackable !== false || !activeCurses.includes(c.id))
  );
  const fallbackPool =
    nonOwnedFallback.length > 0 ? nonOwnedFallback : CURSES_CATALOG.filter((c) => !c.poolDisabled);
  const hiddenCurse = shuffle(cursePool.length > 0 ? cursePool : fallbackPool)[0];

  return { charms: pickedCharms, hiddenCurse };
}

/**
 * Unbiased deterministic random in-run curse roll (no phantom-charm pairedEffect distortion!).
 * Optionally excludes a specific pairedEffect (e.g. for Shrine contracts) or already-owned non-stackable curses.
 */
export function rollRandomInRunCurse(
  seed: string,
  activeCurses: string[] = [],
  excludePairedEffects: string[] = []
): AuthenticCharmCurseMeta {
  let h = 2166136261 >>> 0;
  const fullSeed = `${seed}-curse-roll`;
  for (let i = 0; i < fullSeed.length; i++) {
    h ^= fullSeed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const blocked = new Set(excludePairedEffects.filter(Boolean));
  const primaryPool = CURSES_CATALOG.filter(
    (c) =>
      !c.poolDisabled &&
      (!c.pairedEffect || !blocked.has(c.pairedEffect)) &&
      (c.stackable !== false || !activeCurses.includes(c.id))
  );
  const secondaryPool = CURSES_CATALOG.filter(
    (c) => !c.poolDisabled && (c.stackable !== false || !activeCurses.includes(c.id))
  );
  const pool = primaryPool.length > 0 ? primaryPool : secondaryPool.length > 0 ? secondaryPool : CURSES_CATALOG.filter((c) => !c.poolDisabled);
  h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
  return pool[h % pool.length];
}
