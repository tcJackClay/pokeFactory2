import type {
  BakeryTreatId,
  BattleGimmickId,
  HubUpgradeDefinition,
  HubUpgradeId,
  PokeblockKind,
  SafariShopItemKind,
  TownDistrictDefinition,
  TownDistrictId,
  TownDistrictStatus,
  TownPreRunSupplyId,
  TownStyleId,
  UniqueLabSignalDefinition,
} from '@rogue/shared';

export const BERRY_MAX_PENDING_ROUNDS = 5;
export const SAFARI_MAX_BALLS = 20;
export const SAFARI_BALL_BUY_PRICE = 150;
export const SAFARI_REFRESH_COST = 300;
export const SAFARI_NORMAL_POOL_LIMIT = 30;
export const SAFARI_EXPANDED_POOL_LIMIT = 50;
export const SAFARI_LEGEND_POOL_LIMIT = 10;
export const RESTSTOP_MOVE_RELEARNER_PRICE = 800;
export const RESTSTOP_DAYCARE_PHONE_PRICE = 1200;

// Gold-only out-of-run Town Training, Breeder & Endgame Supply prices
export const TOWN_DOJO_MOVE_PRICE = 1200;
export const TOWN_MINT_PRICE = 1500;
export const TOWN_ABILITY_CAPSULE_PRICE = 2000;
export const TOWN_ABILITY_PATCH_PRICE = 4500;
export const TOWN_EMERGENCY_BERRY_PRICE = 250;
export const MAX_PRERUN_SUPPLIES = 2;
export const EXPAND_PRERUN_SLOTS_PRICE = 15000;
export const BREEDER_EGG_NORMAL_PRICE = 3000;
export const BREEDER_EGG_RARE_PRICE = 8000;
export const BREEDER_EGG_GYMS_REQUIRED = 3;
export const SUPPLY_EXCHANGE_GOLD_RATE = 400;
export const MAX_ACTIVE_UNIQUE_SIGNALS = 2;

export const UNIQUE_LAB_SIGNALS_CATALOG: UniqueLabSignalDefinition[] = [
  {
    id: 'unique_surf_pikachu',
    speciesId: 'pikachu',
    nameZh: '冲浪皮卡丘',
    taglineZh: '异域水电双修',
    ability: 'Lightning Rod',
    abilityZh: '避雷针',
    signatureMoveId: 'surf',
    signatureMoveZh: '冲浪',
    nature: 'Timid',
  },
  {
    id: 'unique_adapt_dratini',
    speciesId: 'dratini',
    nameZh: '神速迷你龙',
    taglineZh: '适应力先制龙裔',
    ability: 'Adaptability',
    abilityZh: '适应力',
    signatureMoveId: 'extremespeed',
    signatureMoveZh: '神速',
    nature: 'Adamant',
  },
  {
    id: 'unique_levitate_gastly',
    speciesId: 'gastly',
    nameZh: '漂浮鬼斯',
    taglineZh: '免地经典暗影',
    ability: 'Levitate',
    abilityZh: '飘浮',
    signatureMoveId: 'nastyplot',
    signatureMoveZh: '诡计',
    nature: 'Timid',
  },
  {
    id: 'unique_magic_abra',
    speciesId: 'abra',
    nameZh: '魔守凯西',
    taglineZh: '无伤生命宝珠胚',
    ability: 'Magic Guard',
    abilityZh: '魔法防守',
    signatureMoveId: 'aurasphere',
    signatureMoveZh: '波导弹',
    nature: 'Timid',
  },
  {
    id: 'unique_drizzle_lapras',
    speciesId: 'lapras',
    nameZh: '降雨拉普拉斯',
    taglineZh: '自开雨天必中雷',
    ability: 'Drizzle',
    abilityZh: '降雨',
    signatureMoveId: 'freezedry',
    signatureMoveZh: '冷冻干燥',
    nature: 'Modest',
  },
  {
    id: 'unique_pixilate_ralts',
    speciesId: 'ralts',
    nameZh: '妖皮拉鲁拉丝',
    taglineZh: '高音爆裂妖精胚',
    ability: 'Pixilate',
    abilityZh: '妖精皮肤',
    signatureMoveId: 'hypervoice',
    signatureMoveZh: '巨声',
    nature: 'Timid',
  },
  {
    id: 'unique_speed_torchic',
    speciesId: 'torchic',
    nameZh: '加速火稚鸡',
    taglineZh: '健美推队斗鸡',
    ability: 'Speed Boost',
    abilityZh: '加速',
    signatureMoveId: 'bulkup',
    signatureMoveZh: '健美',
    nature: 'Jolly',
  },
  {
    id: 'unique_intimidate_gible',
    speciesId: 'gible',
    nameZh: '威吓圆陆鲨',
    taglineZh: '龙舞陆鲨奇异种',
    ability: 'Intimidate',
    abilityZh: '威吓',
    signatureMoveId: 'dragondance',
    signatureMoveZh: '龙之舞',
    nature: 'Jolly',
  },
];

export const SAFARI_SHOP_CATALOG: Array<{
  id: SafariShopItemKind;
  nameZh: string;
  spriteKey: string;
  price: number;
  bundleQty?: number;
  bundlePrice?: number;
  catchMult: number;
  requiresDistrictId?: TownDistrictId;
  requiresUpgradeId?: HubUpgradeId;
  descZh: string;
}> = [
  {
    id: 'safari',
    nameZh: '原野球',
    spriteKey: 'pokeball',
    price: 150,
    bundleQty: 5,
    bundlePrice: 650,
    catchMult: 1.0,
    descZh: '基础捕获 1.0×',
  },
  {
    id: 'great',
    nameZh: '超级球',
    spriteKey: 'greatball',
    price: 400,
    catchMult: 1.6,
    requiresDistrictId: 'marts',
    descZh: '捕获 1.6×（建商店区解锁）',
  },
  {
    id: 'ultra',
    nameZh: '高级球',
    spriteKey: 'ultraball',
    price: 850,
    catchMult: 2.3,
    requiresUpgradeId: 'town_marts_pokeballs',
    descZh: '捕获 2.3×（建精灵球专柜解锁）',
  },
  {
    id: 'master',
    nameZh: '大师球',
    spriteKey: 'masterball',
    price: 8000,
    catchMult: 100,
    requiresUpgradeId: 'hub_safari_legends',
    descZh: '100% 必中必收（建传说洞窟解锁）',
  },
  {
    id: 'razz',
    nameZh: '蔓莓果',
    spriteKey: 'sitrusberry',
    price: 250,
    catchMult: 1.2,
    descZh: '引诱停步 5 秒，捕获 +20%',
  },
];

export const TOWN_PRERUN_SUPPLIES_CATALOG: Array<{
  id: TownPreRunSupplyId;
  nameZh: string;
  spriteKey: string;
  price: number;
  requiresUpgradeId?: HubUpgradeId;
  descZh: string;
}> = [
  {
    id: 'super_potions',
    nameZh: '好伤药 ×3',
    spriteKey: 'super-potion',
    price: 900,
    descZh: '下局出发背包额外携带好伤药 ×3',
  },
  {
    id: 'quick_balls',
    nameZh: '先机球 ×3',
    spriteKey: 'quickball',
    price: 1200,
    descZh: '下局出发背包额外携带先机球 ×3',
  },
  {
    id: 'coin_case',
    nameZh: '冒险硬币盒',
    spriteKey: 'amuletcoin',
    price: 2000,
    descZh: '下局出发额外获得 +₽1,500 局内启动资金',
  },
  {
    id: 'random_held',
    nameZh: '携带物补给箱',
    spriteKey: 'leftovers',
    price: 2500,
    requiresUpgradeId: 'town_marts_held',
    descZh: '下局出发额外随机获赠 1 件战术携带物',
  },
  {
    id: 'lucky_charm_pack',
    nameZh: '强运补给包',
    spriteKey: 'full-restore',
    price: 3000,
    requiresUpgradeId: 'hub_marts_stock',
    descZh: '下局出发额外携带全复药 ×2 与高级球 ×2',
  },
  {
    id: 'training_brace_kit',
    nameZh: '特训护腕包',
    spriteKey: 'rare-candy',
    price: 3500,
    requiresUpgradeId: 'town_marts_held',
    descZh: '下局出发额外携带活力碎片 ×2 与 PP全补剂 ×2',
  },
];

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
    berryCost: 2,
    moneyCost: 500,
    descZh: '指定单项 IV +1（上限 31）',
  },
  {
    id: 'pie',
    nameZh: '树果大派',
    deltaIv: 5,
    berryCost: 8,
    moneyCost: 2000,
    descZh: '指定单项 IV +5（上限 31）',
  },
  {
    id: 'weaken_tea',
    nameZh: '清淡果茶',
    deltaIv: -5,
    berryCost: 2,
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
}> = [];

export const TOWN_STYLES_CATALOG: Array<{
  id: TownStyleId;
  nameZh: string;
  price: number;
  accentCls: string;
}> = [
  { id: 'wooden', nameZh: '绿野木屋', price: 0, accentCls: 'from-emerald-600/25 via-emerald-950/15 to-transparent' },
  { id: 'red_brick', nameZh: '红砖小镇', price: 8000, accentCls: 'from-orange-500/25 via-amber-950/15 to-transparent' },
  { id: 'flowers', nameZh: '花海广场', price: 12000, accentCls: 'from-pink-500/25 via-rose-950/15 to-transparent' },
  { id: 'gym_fort', nameZh: '道馆要塞', price: 20000, accentCls: 'from-sky-500/25 via-indigo-950/15 to-transparent' },
  { id: 'champion_hall', nameZh: '冠军殿堂', price: 30000, accentCls: 'from-amber-400/30 via-yellow-900/20 to-transparent' },
];

// Rule 1: Building Supplies ONLY unlock districts & upgrades (costMoney is strictly 0 across all buildings!)
export const TOWN_DISTRICTS_CATALOG: TownDistrictDefinition[] = [
  {
    id: 'town_square',
    nameZh: '城镇广场',
    descZh: '解锁双打 2v2、高难度、种子、特殊挑战与局外/休息站招式道场。',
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
    descZh: '放归冒险中捕获的宝可梦并丢球收编，扩建「传说洞窟」解锁神兽草坪。',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'challenge_frontier',
    nameZh: '挑战前沿',
    descZh: '首通后免费开辟：逐座建造 4 大对战机制台座与护符祭坛。',
    requiresHallOfFame: true,
    unlockConditionZh: '首次通关名人堂后免费建造',
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'berry_field',
    nameZh: '树果田',
    descZh: '按过关进度产树果（最多叠存 5 轮），含 3 级疗伤水壶与丰收线。',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'marts',
    nameZh: '商店区',
    descZh: '建成享休息站 95 折并开放局外携行补给，含 4 条货架升级线。',
    costSupplies: 18,
    costMoney: 0,
  },
  {
    id: 'daycare',
    nameZh: '培育屋',
    descZh: '建成即解锁双搭档开局！含成长同步、无线电话与图鉴寻蛋师。',
    requiresDistrictId: 'berry_field',
    unlockConditionZh: '需先建造「树果田」',
    costSupplies: 18,
    costMoney: 0,
  },
  {
    id: 'market',
    nameZh: '城镇集市',
    descZh: '建成出发资金 +₽400 并开放树果摊，含烘焙坊、薄荷特性铺与冒险银行。',
    requiresDistrictId: 'marts',
    unlockConditionZh: '需先建造「商店区」',
    costSupplies: 18,
    costMoney: 0,
  },
];

export const HUB_UPGRADES_CATALOG: HubUpgradeDefinition[] = [
  // Town Square — Stage 1/2/4
  {
    id: 'town_square_school',
    districtId: 'town_square',
    branchId: 'school',
    branchZh: '训练家学院线',
    tier: 1,
    areaZh: '城镇广场',
    nameZh: '对战学院',
    descZh: '解锁双打 2v2、困难/残酷难度与自定义种子，出发 Lv+1。',
    costSupplies: 8,
    costMoney: 0,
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
    costSupplies: 12,
    costMoney: 0,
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
    descZh: '开放局外招式道场（₽1200 定制搭档起手招）及休息站招式回忆（₽800）。',
    costSupplies: 8,
    costMoney: 0,
  },

  // Prof Lab
  {
    id: 'town_lab_dex_rules',
    districtId: 'prof_lab',
    branchId: 'dex_rules',
    branchZh: '生态规则线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '生态图鉴仪',
    descZh: '在冒险规则中解锁 37 种生态图鉴池切换与突破上限/努力值开关。',
    costSupplies: 8,
    costMoney: 0,
  },
  {
    id: 'town_lab_starter_iv',
    districtId: 'prof_lab',
    branchId: 'iv',
    branchZh: '智能个体线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '智能个体培育仪',
    descZh: '搭档按种族值自动保底主力双维 31V，且冒险野生/巢穴个体下限永久 +4。',
    costSupplies: 10,
    costMoney: 0,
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
    costSupplies: 12,
    costMoney: 0,
  },
  {
    id: 'town_lab_unique_mon',
    districtId: 'prof_lab',
    branchId: 'unique_lab',
    branchZh: '异域研究线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '异域信号仪',
    descZh: '激活最多 2 个异域信号，在冒险路线偶遇带特异特性与绝招的稀有变体。',
    costSupplies: 16,
    costMoney: 0,
  },

  // Safari Zone — 3 rich branches: Capacity Expand, Radar & Legends Cave
  {
    id: 'hub_safari_expand',
    districtId: 'safari_zone',
    branchId: 'safari_capacity',
    branchZh: '园区扩建线',
    tier: 1,
    areaZh: '原野区',
    nameZh: '原野扩建',
    descZh: '草坪同屏 5→8 只、原野池 30→50 格，每局结算（≥1徽章）赠原野球 ×2。',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'hub_safari_radar',
    districtId: 'safari_zone',
    branchId: 'safari_radar',
    branchZh: '雷达侦察线',
    tier: 1,
    areaZh: '原野区',
    nameZh: '原野雷达',
    descZh: '草坪直显高V / 梦特 / 闪光标记，且原野区全球种捕获率 +15%。',
    costSupplies: 12,
    costMoney: 0,
  },
  {
    id: 'hub_safari_legends',
    districtId: 'safari_zone',
    branchId: 'legends',
    branchZh: '传说洞窟线',
    tier: 1,
    areaZh: '原野区',
    nameZh: '传说洞窟',
    descZh: '开放「原野」中的传说洞窟草坪与大师球购买，收编冒险捕获的传说宝可梦。',
    costSupplies: 18,
    costMoney: 0,
  },

  // Challenge Frontier — Tiered Plan A 4 pedestals + 2-tier Charm Altar (107◈ endgame arc)
  {
    id: 'frontier_gimmick_mega',
    districtId: 'challenge_frontier',
    branchId: 'mega',
    branchZh: '超级进化台座',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '超级进化台座',
    descZh: '我方解锁超级进化与休息站超级石货架（纯我方正向；开放敌方机制高赏金开关）。',
    costSupplies: 15,
    costMoney: 0,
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
    costSupplies: 18,
    costMoney: 0,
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
    costSupplies: 20,
    costMoney: 0,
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
    costSupplies: 22,
    costMoney: 0,
  },
  {
    id: 'hub_challenge_frontier',
    districtId: 'challenge_frontier',
    branchId: 'altar',
    branchZh: '护符祭坛线',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '护符祭坛 Lv.1',
    descZh: '开局可装配护符上限由 1 枚提升至 2 枚。',
    costSupplies: 12,
    costMoney: 0,
  },
  {
    id: 'hub_challenge_frontier_plus',
    districtId: 'challenge_frontier',
    branchId: 'altar',
    branchZh: '护符祭坛线',
    tier: 2,
    areaZh: '挑战前沿',
    nameZh: '护符祭坛 Lv.2',
    descZh: '开局可装配护符上限提升至满级 3 枚。',
    costSupplies: 20,
    costMoney: 0,
    requiresUpgradeId: 'hub_challenge_frontier',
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
    costSupplies: 6,
    costMoney: 0,
  },
  {
    id: 'town_marts_pokeballs',
    districtId: 'marts',
    branchId: 'balls',
    branchZh: '精灵球专柜线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '精灵球专柜',
    descZh: '解锁休息站特殊球货架与原野区高级球（₽850）购买权限。',
    costSupplies: 6,
    costMoney: 0,
  },
  {
    id: 'town_marts_pokeballs_plus',
    districtId: 'marts',
    branchId: 'balls',
    branchZh: '精灵球专柜线',
    tier: 2,
    areaZh: '商店区',
    nameZh: '捕猎大师专柜',
    descZh: '局内野生捕获率永久 +15%，且每次出发附赠高级球 ×2、先机球 ×1。',
    costSupplies: 10,
    costMoney: 0,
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
    costSupplies: 6,
    costMoney: 0,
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
    costSupplies: 10,
    costMoney: 0,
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
    descZh: '解锁休息站战术携带物货架、出发携行箱及出发随机赠 1 件携带物。',
    costSupplies: 8,
    costMoney: 0,
  },

  // Berry Field — Brewing Flask (1 -> 2 -> 3 max) & Harvest Yield (3 -> 6 -> 10)
  {
    id: 'town_berry_flask',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 1,
    areaZh: '树果田',
    nameZh: '疗伤水壶',
    descZh: '解锁随身疗伤水壶（每阶段 1 次全队满血回 PP，休息站补满）。',
    costSupplies: 6,
    costMoney: 0,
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
    costSupplies: 10,
    costMoney: 0,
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
    costSupplies: 15,
    costMoney: 0,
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
    costSupplies: 6,
    costMoney: 0,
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
    costSupplies: 10,
    costMoney: 0,
    requiresUpgradeId: 'town_berry_harvest',
  },

  // Daycare (building Daycare directly unlocks 2-partner Singles opening!)
  {
    id: 'town_daycare_exp',
    districtId: 'daycare',
    branchId: 'growth',
    branchZh: '成长同步线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '培育屋成长同步',
    descZh: '每局打通 ≥3 道馆（或通关）获 1 次免费特训次数，为电脑伙伴随机/指定单项 IV +2。',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'hub_daycare_phone',
    districtId: 'daycare',
    branchId: 'phone',
    branchZh: '远程通讯线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '培育屋无线电话',
    descZh: '在休息站开放无线电话服务（每次 ₽1200 远程召唤 1 只电脑伙伴入队，继承定制配招）。',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'hub_daycare_breeder',
    districtId: 'daycare',
    branchId: 'breeder',
    branchZh: '图鉴寻蛋线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '图鉴寻蛋师',
    descZh: '花金币委托从已收录图鉴孵指定初阶蛋（过 3 道馆孵化，保底 3×31V）。',
    costSupplies: 14,
    costMoney: 0,
  },

  // Market — Clean 3-branch Gold-powered out-of-run Cultivation & Bank Center
  {
    id: 'town_market_bakery',
    districtId: 'market',
    branchId: 'bakery',
    branchZh: '烘焙坊线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '树果烘焙坊',
    descZh: '用树果 + ₽ 烤蛋糕(2果+1 IV) / 大派(8果+5 IV) / 果茶(2果-5 IV)。',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'town_market_treats',
    districtId: 'market',
    branchId: 'treats',
    branchZh: '薄荷特性线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '薄荷特性铺',
    descZh: '开放局外薄荷改性格(₽1500)、特性胶囊(₽2000)/膏药(₽4500)及休息站薄荷货架。',
    costSupplies: 8,
    costMoney: 0,
  },
  {
    id: 'hub_market_bank',
    districtId: 'market',
    branchId: 'bank',
    branchZh: '冒险银行线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '冒险基金银行',
    descZh: '出发资金再 +₽600，击败每关 Boss 按局内现金派息 10%（上限 ₽800）；满建后可 ◈1 兑 ₽400。',
    costSupplies: 8,
    costMoney: 0,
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
  if (hasHubUpgrade(upgrades, 'hub_challenge_frontier_plus')) return 3;
  if (hasHubUpgrade(upgrades, 'hub_challenge_frontier')) return 2;
  return 1;
}

export function getMaxStartPartners(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined
): number {
  return isTownDistrictUnlocked(districts, upgrades, 'daycare') ? 2 : 1;
}

export function getMaxPreRunSupplies(expanded?: boolean): number {
  return expanded ? 3 : MAX_PRERUN_SUPPLIES;
}

export function getSafariMaxRoamers(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'hub_safari_expand') ? 8 : 5;
}

export function getSafariNormalPoolLimit(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'hub_safari_expand')
    ? SAFARI_EXPANDED_POOL_LIMIT
    : SAFARI_NORMAL_POOL_LIMIT;
}

export function hasSafariRadar(upgrades: HubUpgradeId[] | undefined): boolean {
  return hasHubUpgrade(upgrades, 'hub_safari_radar');
}

export function getWildCaptureBonusMult(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'town_marts_pokeballs_plus') ? 1.15 : 1.0;
}

export function getWildIvFloorBonus(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'town_lab_starter_iv') ? 4 : 0;
}

export function isAllTownMaxed(
  districts: TownDistrictId[] | undefined,
  upgrades: HubUpgradeId[] | undefined
): boolean {
  const allDistricts = TOWN_DISTRICTS_CATALOG.every((d) =>
    isTownDistrictUnlocked(districts, upgrades, d.id)
  );
  if (!allDistricts) return false;
  return HUB_UPGRADES_CATALOG.every((u) => hasHubUpgrade(upgrades, u.id));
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
  if (isTownDistrictUnlocked(districts, upgrades, 'market')) bonus += 400;
  if (hasHubUpgrade(upgrades, 'hub_market_bank')) bonus += 600;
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
