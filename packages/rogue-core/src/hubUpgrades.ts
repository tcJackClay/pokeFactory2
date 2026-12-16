import type {
  BakeryTreatId,
  BattleGimmickId,
  HubUpgradeDefinition,
  HubUpgradeId,
  PokeblockKind,
  TownDistrictDefinition,
  TownDistrictId,
  TownDistrictStatus,
  TownStyleId,
} from '@rogue/shared';

export const BERRY_MAX_PENDING_ROUNDS = 5;
export const SAFARI_MAX_BALLS = 20;
export const SAFARI_BALL_BUY_PRICE = 300;
export const RESTSTOP_MOVE_RELEARNER_PRICE = 800;
export const RESTSTOP_DAYCARE_PHONE_PRICE = 1200;

export const BAKERY_TREATS_CATALOG: Array<{
  id: BakeryTreatId;
  nameZh: string;
  deltaIv: number;
  berryCost: number;
  moneyCost: number;
  descZh: string;
}> = [
  {
    id: 'cupcake',
    nameZh: '树果蛋糕',
    deltaIv: 1,
    berryCost: 3,
    moneyCost: 500,
    descZh: '指定单项 IV +1（上限 31）',
  },
  {
    id: 'pie',
    nameZh: '树果大派',
    deltaIv: 5,
    berryCost: 15,
    moneyCost: 2500,
    descZh: '指定单项 IV +5（上限 31）',
  },
  {
    id: 'weaken_tea',
    nameZh: '清淡果茶',
    deltaIv: -5,
    berryCost: 3,
    moneyCost: 500,
    descZh: '指定单项 IV -5（压 0 速/0 攻）',
  },
];

export const POKEBLOCK_RECIPES_CATALOG: Array<{
  id: PokeblockKind;
  nameZh: string;
  berryCost: number;
  moneyCost: number;
  descZh: string;
}> = [
  {
    id: 'high_iv',
    nameZh: '高V方块',
    berryCost: 5,
    moneyCost: 400,
    descZh: '原野区投饵：保底 3 项 31V + 降警惕',
  },
  {
    id: 'shiny',
    nameZh: '闪光方块',
    berryCost: 8,
    moneyCost: 600,
    descZh: '原野区投饵：大幅提升异色率 + 降警惕',
  },
];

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
    descZh: '解锁双打 2v2、高难度、种子、特殊挑战与休息站招式回忆。',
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
    descZh: '原野捕猎小游戏：用原野球与宝可方块刷高V/闪光及传说洞窟伙伴。',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'challenge_frontier',
    nameZh: '挑战前沿',
    descZh: '首通后解锁：逐座建造 4 大对战机制台座与护符祭坛。',
    requiresHallOfFame: true,
    unlockConditionZh: '首次通关名人堂后免费建造',
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'marts',
    nameZh: '商店区',
    descZh: '建成享休息站 95 折，逐步解锁百货、特殊球、招式机与携带物货架。',
    costSupplies: 2,
    costMoney: 400,
  },
  {
    id: 'berry_field',
    nameZh: '树果田',
    descZh: '按过关进度产树果（最多叠存 5 轮），含 3 级疗伤水壶与丰收线。',
    costSupplies: 2,
    costMoney: 500,
  },
  {
    id: 'daycare',
    nameZh: '培育屋',
    descZh: '同伴出战槽、学习装置与休息站远程电话呼叫。',
    requiresDistrictId: 'berry_field',
    unlockConditionZh: '需先建造「树果田」',
    costSupplies: 3,
    costMoney: 600,
  },
  {
    id: 'market',
    nameZh: '城镇集市',
    descZh: '建成出发资金 +₽200，含局外烘焙坊、薄荷铺、银行与方块搅拌机。',
    requiresDistrictId: 'marts',
    unlockConditionZh: '需先建造「商店区」',
    costSupplies: 2,
    costMoney: 500,
  },
];

export const HUB_UPGRADES_CATALOG: HubUpgradeDefinition[] = [
  // Town Square — 2 branches (Trainer School 2-tier & Move Relearner)
  {
    id: 'town_square_school',
    districtId: 'town_square',
    branchId: 'school',
    branchZh: '训练家学院线',
    tier: 1,
    areaZh: '城镇广场',
    nameZh: '对战学院',
    descZh: '解锁双打 2v2、困难/残酷难度与自定义种子，出发 Lv+1。',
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
    nameZh: '挑战沙盘',
    descZh: '在冒险规则中解锁 6 种高阶特殊挑战模式（限球/满级车轮/低编等）。',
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
    descZh: '在休息站开放招式回忆服务（每次 ₽800，重学升级表招式）。',
    costSupplies: 4,
    costMoney: 1000,
  },

  // Prof Lab — 3 branches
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
    descZh: '新冒险搭档与原野捕获保底 2 项 31V 个体。',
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
    descZh: '新冒险搭档与原野捕获保底提升至 3 项 31V 个体。',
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
    descZh: '随机搭档、野生遇敌与原野区的基础闪光率永久翻倍。',
    costSupplies: 5,
    costMoney: 1500,
  },

  // Safari Zone — 1 branch (Legend Cave hunter area, no free giveaway)
  {
    id: 'hub_safari_legends',
    districtId: 'safari_zone',
    branchId: 'legends',
    branchZh: '传说洞窟线',
    tier: 1,
    areaZh: '原野区',
    nameZh: '传说洞窟',
    descZh: '开放原野区「传说洞窟」猎场，可亲自捕猎准神与首通后的传说宝可梦。',
    costSupplies: 8,
    costMoney: 2200,
  },

  // Challenge Frontier — 4 independent Plan A gimmick pedestals + Charm Altar
  {
    id: 'frontier_gimmick_mega',
    districtId: 'challenge_frontier',
    branchId: 'mega',
    branchZh: '超级进化台座',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '超级进化台座',
    descZh: '我方解锁超级进化与休息站超级石货架（纯我方正向；同步开放敌方机制高赏金开关）。',
    costSupplies: 4,
    costMoney: 1200,
  },
  {
    id: 'frontier_gimmick_zmove',
    districtId: 'challenge_frontier',
    branchId: 'zmove',
    branchZh: 'Z 招式台座',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: 'Z 招式台座',
    descZh: '我方解锁 Z 招式与休息站 Z 纯晶货架（纯我方正向）。',
    costSupplies: 4,
    costMoney: 1200,
  },
  {
    id: 'frontier_gimmick_dynamax',
    districtId: 'challenge_frontier',
    branchId: 'dynamax',
    branchZh: '极巨化台座',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '极巨化台座',
    descZh: '我方解锁极巨化与休息站极巨汤货架（纯我方正向）。',
    costSupplies: 5,
    costMoney: 1500,
  },
  {
    id: 'frontier_gimmick_tera',
    districtId: 'challenge_frontier',
    branchId: 'tera',
    branchZh: '太晶化台座',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '太晶化台座',
    descZh: '我方解锁太晶化与休息站太晶碎块货架（纯我方正向）。',
    costSupplies: 5,
    costMoney: 1500,
  },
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

  // Marts — 4 GBA-faithful Reststop shelf branches
  {
    id: 'hub_marts_stock',
    districtId: 'marts',
    branchId: 'general',
    branchZh: '综合百货线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '综合商店扩容',
    descZh: '解锁休息站全复药/活力碎片/PP补剂与全商品 9 折，出发赠超级球 ×2。',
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
    nameZh: '精灵球专柜',
    descZh: '解锁休息站特殊球货架（先机球 / 黑暗球 / 计时球）。',
    costSupplies: 3,
    costMoney: 800,
  },
  {
    id: 'town_marts_pokeballs_plus',
    districtId: 'marts',
    branchId: 'balls',
    branchZh: '精灵球专柜线',
    tier: 2,
    areaZh: '商店区',
    nameZh: '高级球进货',
    descZh: '每次出发额外附赠高级球 ×2、先机球 ×1。',
    costSupplies: 5,
    costMoney: 1200,
    requiresUpgradeId: 'town_marts_pokeballs',
  },
  {
    id: 'town_marts_tms',
    districtId: 'marts',
    branchId: 'tms',
    branchZh: '招式机专柜线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '招式机专柜',
    descZh: '解锁休息站基础招式学习器（TM）货架。',
    costSupplies: 3,
    costMoney: 900,
  },
  {
    id: 'town_marts_tms_plus',
    districtId: 'marts',
    branchId: 'tms',
    branchZh: '招式机专柜线',
    tier: 2,
    areaZh: '商店区',
    nameZh: '高阶招式机',
    descZh: '休息站招式机货架扩容，上架全部高威力招式学习器。',
    costSupplies: 5,
    costMoney: 1400,
    requiresUpgradeId: 'town_marts_tms',
  },
  {
    id: 'town_marts_held',
    districtId: 'marts',
    branchId: 'held',
    branchZh: '携带物行商线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '携带物行商',
    descZh: '解锁休息站战术携带物货架，且每次出发随机赠 1 件携带物。',
    costSupplies: 5,
    costMoney: 1300,
  },

  // Berry Field — 2 branches: Brewing Flask (1 -> 2 -> 3 max) & Harvest Yield (3 -> 6 -> 10 per round)
  {
    id: 'town_berry_flask',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 1,
    areaZh: '树果田',
    nameZh: '疗伤水壶',
    descZh: '解锁随身疗伤水壶（每阶段 1 次全队满血回 PP，休息站补满）。',
    costSupplies: 3,
    costMoney: 700,
  },
  {
    id: 'town_berry_flask_plus',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 2,
    areaZh: '树果田',
    nameZh: '水壶扩容',
    descZh: '随身疗伤水壶最大充能由 1 次提升至 2 次。',
    costSupplies: 4,
    costMoney: 1100,
    requiresUpgradeId: 'town_berry_flask',
  },
  {
    id: 'town_berry_flask_max',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 3,
    areaZh: '树果田',
    nameZh: '秘制大壶',
    descZh: '随身疗伤水壶最大充能提升至上限 3 次。',
    costSupplies: 6,
    costMoney: 1600,
    requiresUpgradeId: 'town_berry_flask_plus',
  },
  {
    id: 'town_berry_harvest',
    districtId: 'berry_field',
    branchId: 'harvest',
    branchZh: '树果丰收线',
    tier: 1,
    areaZh: '树果田',
    nameZh: '丰收树果田',
    descZh: '树果田每轮成熟产量提升至 6 颗（最多叠存 30 颗），出发赠木子果 ×1。',
    costSupplies: 3,
    costMoney: 900,
  },
  {
    id: 'town_berry_harvest_plus',
    districtId: 'berry_field',
    branchId: 'harvest',
    branchZh: '树果丰收线',
    tier: 2,
    areaZh: '树果田',
    nameZh: '黄金果园',
    descZh: '树果田每轮成熟产量提升至 10 颗（最多叠存 50 颗），出发赠文柚果 ×2。',
    costSupplies: 5,
    costMoney: 1400,
    requiresUpgradeId: 'town_berry_harvest',
  },

  // Daycare — 2 branches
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
    descZh: '在休息站开放无线电话服务（每次 ₽1200 远程召唤 1 只电脑伙伴入队）。',
    costSupplies: 5,
    costMoney: 1400,
  },

  // Market — 4 GBA-faithful branches (Bakery, Treat Shop, Bank, Pokéblock Blender)
  {
    id: 'town_market_bakery',
    districtId: 'market',
    branchId: 'bakery',
    branchZh: '烘焙坊线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '树果烘焙坊',
    descZh: '开放局外烘焙坊：用树果 + ₽ 烤蛋糕(+1 IV)/大派(+5 IV)/清淡果茶(-5 IV)。',
    costSupplies: 4,
    costMoney: 1000,
  },
  {
    id: 'town_market_treats',
    districtId: 'market',
    branchId: 'treats',
    branchZh: '薄荷点心线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '薄荷点心铺',
    descZh: '在休息站解锁性格薄荷货架（付费修正宝可梦性格）。',
    costSupplies: 3,
    costMoney: 900,
  },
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
    descZh: '局外用树果压制原野诱饵方块（高V/闪光），且甜蜜树自带同属诱饵。',
    costSupplies: 4,
    costMoney: 1100,
  },
];

export interface ReststopShelfUnlocks {
  generalStock: boolean;
  specialBalls: boolean;
  tms: boolean;
  highTms: boolean;
  heldItems: boolean;
  mints: boolean;
  moveRelearner: boolean;
  daycarePhone: boolean;
}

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
  return HUB_UPGRADES_CATALOG.some(
    (u) => u.districtId === districtId && Boolean(upgrades?.includes(u.id))
  );
}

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

export function isDoublesUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_square_school') || hasHubUpgrade(upgrades, 'town_square_campaigns');
}

export function isCampaignsUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_square_campaigns');
}

export function isLabDexRulesUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'town_lab_dex_rules');
}

export function getHealingFlaskMaxCharges(upgrades: HubUpgradeId[] | undefined): number {
  if (hasHubUpgrade(upgrades, 'town_berry_flask_max')) return 3;
  if (hasHubUpgrade(upgrades, 'town_berry_flask_plus')) return 2;
  if (hasHubUpgrade(upgrades, 'town_berry_flask')) return 1;
  return 0;
}

export function getMaxFlaskCharges(upgrades: HubUpgradeId[] | undefined): number {
  return getHealingFlaskMaxCharges(upgrades);
}

export function isHealingFlaskUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return getHealingFlaskMaxCharges(upgrades) > 0;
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
  let bonus = 0;
  if (isTownDistrictUnlocked(districts, upgrades, 'market')) bonus += 200;
  if (hasHubUpgrade(upgrades, 'hub_market_bank')) bonus += 800;
  return bonus;
}

export function getUnlockedGimmicks(upgrades: HubUpgradeId[] | undefined): BattleGimmickId[] {
  const out: BattleGimmickId[] = [];
  if (hasHubUpgrade(upgrades, 'frontier_gimmick_mega')) out.push('mega');
  if (hasHubUpgrade(upgrades, 'frontier_gimmick_zmove')) out.push('zmove');
  if (hasHubUpgrade(upgrades, 'frontier_gimmick_dynamax')) out.push('dynamax');
  if (hasHubUpgrade(upgrades, 'frontier_gimmick_tera')) out.push('tera');
  return out;
}

export function hasAnyGimmickPedestalUnlocked(upgrades: HubUpgradeId[] | undefined): boolean {
  return getUnlockedGimmicks(upgrades).length > 0;
}

export function getBerryYieldPerRound(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined
): number {
  if (hasHubUpgrade(upgrades, 'town_berry_harvest_plus')) return 10;
  if (hasHubUpgrade(upgrades, 'town_berry_harvest')) return 6;
  if (isTownDistrictUnlocked(districts, upgrades, 'berry_field')) return 3;
  return 0;
}

export function getReststopShelfUnlocks(upgrades: HubUpgradeId[] | undefined): ReststopShelfUnlocks {
  return {
    generalStock: hasHubUpgrade(upgrades, 'hub_marts_stock'),
    specialBalls: hasHubUpgrade(upgrades, 'town_marts_pokeballs') || hasHubUpgrade(upgrades, 'town_marts_pokeballs_plus'),
    tms: hasHubUpgrade(upgrades, 'town_marts_tms') || hasHubUpgrade(upgrades, 'town_marts_tms_plus'),
    highTms: hasHubUpgrade(upgrades, 'town_marts_tms_plus'),
    heldItems: hasHubUpgrade(upgrades, 'town_marts_held'),
    mints: hasHubUpgrade(upgrades, 'town_market_treats'),
    moveRelearner: hasHubUpgrade(upgrades, 'hub_move_relearner'),
    daycarePhone: hasHubUpgrade(upgrades, 'hub_daycare_phone'),
  };
}
