import type {
  HubUpgradeDefinition,
  HubUpgradeId,
  TownDistrictDefinition,
  TownDistrictId,
  TownDistrictStatus,
  TownStyleId,
} from '@rogue/shared';

export const TOWN_STYLES_CATALOG: Array<{ id: TownStyleId; nameZh: string; accentCls: string }> = [
  { id: 'wooden', nameZh: '绿野木屋', accentCls: 'from-emerald-600/25 via-emerald-950/15 to-transparent' },
  { id: 'red_brick', nameZh: '红砖小镇', accentCls: 'from-orange-500/25 via-amber-950/15 to-transparent' },
  { id: 'flowers', nameZh: '花海广场', accentCls: 'from-pink-500/25 via-rose-950/15 to-transparent' },
  { id: 'gym_fort', nameZh: '道馆要塞', accentCls: 'from-sky-500/25 via-indigo-950/15 to-transparent' },
];

export const TOWN_DISTRICTS_CATALOG: TownDistrictDefinition[] = [
  {
    id: 'town_square',
    nameZh: '城镇广场',
    descZh: '解锁困难/残酷难度、自定义种子、主题战役与免费招式回忆。',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'prof_lab',
    nameZh: '博士实验室',
    descZh: '解锁 37 种生态图鉴、进阶规则、个体保底与异色研究。',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'safari_zone',
    nameZh: '原野区',
    descZh: '保育已收服精灵，扩建传说洞窟解锁准神伙伴。',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'challenge_frontier',
    nameZh: '挑战前沿',
    descZh: '首通后解锁：在冒险规则中开放 4 大对战机制、护符与诅咒。',
    requiresHallOfFame: true,
    unlockConditionZh: '首次通关名人堂后免费建造',
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'marts',
    nameZh: '商店区',
    descZh: '建成即享休息站 95 折，含综合百货、精灵球专柜、携带物行商三线升级。',
    costSupplies: 2,
    costMoney: 400,
  },
  {
    id: 'berry_field',
    nameZh: '树果田',
    descZh: '建成即每局赠文柚果 ×1，含药水工坊（疗伤水壶）与树果丰收双线升级。',
    costSupplies: 2,
    costMoney: 500,
  },
  {
    id: 'daycare',
    nameZh: '培育屋',
    descZh: '宝可梦寄养与成长区，含同伴容量线与远程通讯线两条升级方向。',
    requiresDistrictId: 'berry_field',
    unlockConditionZh: '需先建造「树果田」',
    costSupplies: 3,
    costMoney: 600,
  },
  {
    id: 'market',
    nameZh: '城镇集市',
    descZh: '建成即享出发资金 +₽200，含冒险银行线与宝可方块线两条升级方向。',
    requiresDistrictId: 'marts',
    unlockConditionZh: '需先建造「商店区」',
    costSupplies: 2,
    costMoney: 500,
  },
];

export const HUB_UPGRADES_CATALOG: HubUpgradeDefinition[] = [
  // Town Square — 2 independent branches (Trainer School 2-tier chain & Move Tutors)
  {
    id: 'town_square_school',
    districtId: 'town_square',
    branchId: 'school',
    branchZh: '训练家学院线',
    tier: 1,
    areaZh: '城镇广场',
    nameZh: '对战学院',
    descZh: '出发等级 +1、赠好伤药 ×1，并解锁困难/残酷难度与自定义种子。',
    costSupplies: 3,
    costMoney: 800,
  },
  {
    id: 'town_square_campaigns',
    districtId: 'town_square',
    branchId: 'school',
    branchZh: '训练家学院线',
    tier: 2,
    areaZh: '城镇广场',
    nameZh: '战役沙盘',
    descZh: '在冒险规则中解锁全部 6 个高阶主题战役模式。',
    costSupplies: 4,
    costMoney: 1200,
    requiresUpgradeId: 'town_square_school',
  },
  {
    id: 'hub_move_relearner',
    districtId: 'town_square',
    branchId: 'tutors',
    branchZh: '招式教学线',
    tier: 1,
    areaZh: '城镇广场',
    nameZh: '招式回忆师',
    descZh: '休息站招式回忆免费，随时重学升级表招式。',
    costSupplies: 4,
    costMoney: 1000,
  },

  // Prof Lab — 3 independent branches (Dex/Rules unlock + IV Breeding chain + Shiny Research)
  {
    id: 'town_lab_dex_rules',
    districtId: 'prof_lab',
    branchId: 'dex_rules',
    branchZh: '生态规则线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '生态图鉴仪',
    descZh: '在冒险规则中解锁 37 种生态图鉴池切换与突破上限/努力值开关。',
    costSupplies: 3,
    costMoney: 700,
  },
  {
    id: 'town_lab_starter_iv',
    districtId: 'prof_lab',
    branchId: 'iv',
    branchZh: '个体培育线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '个体培育仪',
    descZh: '新冒险搭档与实验室领养保底 2 项 31V 个体。',
    costSupplies: 4,
    costMoney: 1100,
  },
  {
    id: 'town_lab_starter_iv_plus',
    districtId: 'prof_lab',
    branchId: 'iv',
    branchZh: '个体培育线',
    tier: 2,
    areaZh: '博士实验室',
    nameZh: '个体培育仪',
    descZh: '新冒险搭档与实验室领养保底提升至 3 项 31V 个体。',
    costSupplies: 6,
    costMoney: 1800,
    requiresUpgradeId: 'town_lab_starter_iv',
  },
  {
    id: 'town_lab_shiny_research',
    districtId: 'prof_lab',
    branchId: 'shiny',
    branchZh: '异色研究线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '闪光研究台',
    descZh: '随机搭档与冒险野生遇敌的基础闪光率永久翻倍。',
    costSupplies: 5,
    costMoney: 1500,
  },

  // Safari Zone — 1 branch (Legend Cave)
  {
    id: 'hub_safari_legends',
    districtId: 'safari_zone',
    branchId: 'legends',
    branchZh: '传说洞窟线',
    tier: 1,
    areaZh: '原野区',
    nameZh: '传说洞窟',
    descZh: '立即向电脑收录 3 只准神（迷你龙 / 幼基拉斯 / 宝贝龙）。',
    costSupplies: 8,
    costMoney: 2200,
    unlockSpeciesIds: ['dratini', 'larvitar', 'bagon'],
  },

  // Challenge Frontier — 1 branch (Charm Altar)
  {
    id: 'hub_challenge_frontier',
    districtId: 'challenge_frontier',
    branchId: 'altar',
    branchZh: '护符祭坛线',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '护符祭坛扩建',
    descZh: '开局可装配护符上限由 1 枚提升至 3 枚。',
    costSupplies: 5,
    costMoney: 1200,
  },

  // Marts — 3 parallel branches (matching GBA General Stock / PokéBall Shop / Held Items Shop)
  {
    id: 'hub_marts_stock',
    districtId: 'marts',
    branchId: 'general',
    branchZh: '综合百货线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '综合商店扩容',
    descZh: '休息站全商品永久 9 折，出发附赠超级球 ×2、好伤药 ×1。',
    costSupplies: 4,
    costMoney: 800,
  },
  {
    id: 'town_marts_pokeballs',
    districtId: 'marts',
    branchId: 'balls',
    branchZh: '精灵球专柜线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '高级球专柜',
    descZh: '每次出发额外附赠高级球 ×2、先机球 ×1。',
    costSupplies: 4,
    costMoney: 1000,
  },
  {
    id: 'town_marts_held',
    districtId: 'marts',
    branchId: 'held',
    branchZh: '携带物行商线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '携带物行商',
    descZh: '每次出发随机获赠 1 件战术携带物进入背包。',
    costSupplies: 5,
    costMoney: 1300,
  },

  // Berry Field — 2 parallel branches (Brewing Flask 2-tier chain vs Higher Yield Harvest)
  {
    id: 'town_berry_flask',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 1,
    areaZh: '树果田',
    nameZh: '疗伤水壶',
    descZh: '解锁随身疗伤水壶：每阶段 3 次全队满血回 PP，休息站自动补满。',
    costSupplies: 3,
    costMoney: 800,
  },
  {
    id: 'town_berry_flask_plus',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 2,
    areaZh: '树果田',
    nameZh: '水壶扩容',
    descZh: '随身疗伤水壶最大充能由 3 次提升至 4 次。',
    costSupplies: 5,
    costMoney: 1400,
    requiresUpgradeId: 'town_berry_flask',
  },
  {
    id: 'town_berry_harvest',
    districtId: 'berry_field',
    branchId: 'harvest',
    branchZh: '树果丰收线',
    tier: 1,
    areaZh: '树果田',
    nameZh: '丰收树果田',
    descZh: '每次出发额外附赠文柚果 ×1、木子果 ×1。',
    costSupplies: 3,
    costMoney: 900,
  },

  // Daycare — 2 parallel branches (Capacity -> Exp Share chain, Phone line)
  {
    id: 'hub_daycare_partner',
    districtId: 'daycare',
    branchId: 'capacity',
    branchZh: '同伴容量线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '同伴出战槽',
    descZh: '解锁第 2 搭档槽，单打也可携 2 只伙伴开局。',
    costSupplies: 5,
    costMoney: 1200,
  },
  {
    id: 'town_daycare_exp',
    districtId: 'daycare',
    branchId: 'capacity',
    branchZh: '同伴容量线',
    tier: 2,
    areaZh: '培育屋',
    nameZh: '学习装置强化',
    descZh: '每次出发初始全队额外获得 +1 级成长加成。',
    costSupplies: 4,
    costMoney: 1200,
    requiresUpgradeId: 'hub_daycare_partner',
  },
  {
    id: 'hub_daycare_phone',
    districtId: 'daycare',
    branchId: 'phone',
    branchZh: '远程通讯线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '培育屋无线电话',
    descZh: '休息站免费远程召唤 1 只电脑伙伴入队。',
    costSupplies: 5,
    costMoney: 1400,
  },

  // Market — 2 parallel branches (Bank line vs Pokéblock Blender line)
  {
    id: 'hub_market_bank',
    districtId: 'market',
    branchId: 'bank',
    branchZh: '冒险银行线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '冒险基金银行',
    descZh: '每次新冒险额外发放 +₽800 启动资金。',
    costSupplies: 4,
    costMoney: 1000,
  },
  {
    id: 'town_market_blender',
    districtId: 'market',
    branchId: 'blender',
    branchZh: '宝可方块线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '方块搅拌机',
    descZh: '每次出发额外发放 +₽400，且甜蜜树默认自带搭档同属性诱饵。',
    costSupplies: 4,
    costMoney: 1100,
  },
];

export function getTownDistrictById(id: string): TownDistrictDefinition | undefined {
  return TOWN_DISTRICTS_CATALOG.find((d) => d.id === id);
}

/** True when the district itself has already been built and is ready to use */
export function isTownDistrictUnlocked(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined,
  districtId: TownDistrictId
): boolean {
  const def = getTownDistrictById(districtId);
  if (def?.defaultUnlocked) return true;
  if (districts?.includes(districtId)) return true;
  // Backward-compatible: if any facility in this district is already built, treat district as built
  return HUB_UPGRADES_CATALOG.some(
    (u) => u.districtId === districtId && Boolean(upgrades?.includes(u.id))
  );
}

/**
 * Resolves the explicit 3-state building status:
 * - BUILT: Constructed and ready to use & upgrade
 * - BUILDABLE: Unlock prerequisite met, blueprint ready to construct
 * - LOCKED: Unlock prerequisite not yet met
 */
export function getTownDistrictStatus(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined,
  districtId: TownDistrictId,
  opts?: { hallOfFameCount?: number }
): TownDistrictStatus {
  if (isTownDistrictUnlocked(districts, upgrades, districtId)) {
    return 'BUILT';
  }
  const def = getTownDistrictById(districtId);
  if (!def) return 'LOCKED';
  if (def.requiresHallOfFame && (opts?.hallOfFameCount ?? 0) < 1) {
    return 'LOCKED';
  }
  if (def.requiresDistrictId && !isTownDistrictUnlocked(districts, upgrades, def.requiresDistrictId)) {
    return 'LOCKED';
  }
  return 'BUILDABLE';
}

export function getHubUpgradeById(id: string): HubUpgradeDefinition | undefined {
  return HUB_UPGRADES_CATALOG.find((u) => u.id === id);
}

export function hasHubUpgrade(upgrades: HubUpgradeId[] | undefined, id: HubUpgradeId): boolean {
  return Boolean(upgrades?.includes(id));
}

export function getMaxStartCharms(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'hub_challenge_frontier') ? 3 : 1;
}

export function isHardDifficultyUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_square_school') || hasHubUpgrade(upgrades, 'town_square_campaigns');
}

export function isCampaignsUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_square_campaigns');
}

export function isLabDexRulesUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_lab_dex_rules');
}

export function isHealingFlaskUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_berry_flask') || hasHubUpgrade(upgrades, 'town_berry_flask_plus');
}

export function getMaxFlaskCharges(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'town_berry_flask_plus') ? 4 : 3;
}

export function getHubShopDiscount(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined
): number {
  if (hasHubUpgrade(upgrades, 'hub_marts_stock')) return 0.9;
  if (isTownDistrictUnlocked(districts, upgrades, 'marts')) return 0.95;
  return 1;
}

export function getHubStartMoneyBonus(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined
): number {
  return (
    (isTownDistrictUnlocked(districts, upgrades, 'market') ? 200 : 0) +
    (hasHubUpgrade(upgrades, 'hub_market_bank') ? 800 : 0) +
    (hasHubUpgrade(upgrades, 'town_market_blender') ? 400 : 0)
  );
}
