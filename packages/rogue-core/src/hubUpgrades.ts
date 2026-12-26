import type {
  BakeryTreatId,
  BattleFormat,
  BattleGimmickId,
  DifficultyPreset,
  HubBagState,
  HubUpgradeDefinition,
  HubUpgradeId,
  PlayerProfile,
  PokeblockKind,
  SafariShopItemKind,
  SafariWildPoolEntry,
  TownDistrictDefinition,
  TownDistrictId,
  TownDistrictStatus,
  TownPreRunSupplyId,
  TownStyleId,
  UniqueLabSignalDefinition,
  UniqueMonRarity,
} from '@rogue/shared';

export const BERRY_MAX_PENDING_ROUNDS = 5;
export const SAFARI_REFRESH_COST = 300;
export const SAFARI_NORMAL_POOL_LIMIT = 30;
export const SAFARI_EXPANDED_POOL_LIMIT = 50;
export const SAFARI_LEGEND_POOL_LIMIT = 10;
export const RESTSTOP_MOVE_RELEARNER_PRICE = 0; // Authentic GBA: Level-up relearning is FREE anywhere in Party Menu!
export const RESTSTOP_DAYCARE_PHONE_PRICE = 1200;

// Gold-only out-of-run Town Training, Breeder & Bank prices
export const TOWN_DOJO_MOVE_PRICE = 1200;
export const TOWN_MINT_PRICE = 1500;
export const TOWN_ABILITY_CAPSULE_PRICE = 6000;
export const TOWN_ABILITY_PATCH_PRICE = 7000;
export const TOWN_EMERGENCY_BERRY_PRICE = 250;
export const SMALL_COIN_CASE_PRICE = 1300; // Authentic GBA Bank: ¥1,300 -> +₽1,000 per run (reusable!)
export const SMALL_COIN_CASE_VALUE = 1000;
export const LARGE_COIN_CASE_PRICE = 12500; // Authentic GBA Bank: ¥12,500 -> +₽10,000 per run (reusable!)
export const LARGE_COIN_CASE_VALUE = 10000;
export const MAX_SMALL_COIN_CASES = 5; // Max +₽5,000/run from Small Coin Cases
export const MAX_LARGE_COIN_CASES = 2; // Max +₽20,000/run from Large Coin Cases (combined cap +₽25,000/run)
export const MAX_PRERUN_SUPPLIES = 2;
export const EXPAND_PRERUN_SLOTS_PRICE = 15000;
export const BREEDER_EGG_NORMAL_PRICE = 3000;
export const BREEDER_EGG_RARE_PRICE = 8000;
export const BREEDER_EGG_GYMS_REQUIRED = 3;
export const SUPPLY_EXCHANGE_GOLD_RATE = 400;
export const MAX_ACTIVE_UNIQUE_SIGNALS = 1;
export const UNIQUE_LAB_REFRESH_COST = 800;

export const UNIQUE_RARITY_STYLE_MAP: Record<
  UniqueMonRarity,
  {
    labelZh: string;
    shortZh: string;
    pillClass: string;
    borderClass: string;
    accentHex: string;
  }
> = {
  COMMON: {
    labelZh: '普通独特',
    shortZh: '独特',
    pillClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35',
    borderClass: '!border-emerald-400/70',
    accentHex: '#10b981',
  },
  RARE: {
    labelZh: '稀有独特',
    shortZh: '稀有独特',
    pillClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/40',
    borderClass: '!border-blue-400/75',
    accentHex: '#2563eb',
  },
  EPIC: {
    labelZh: '史诗独特',
    shortZh: '史诗独特',
    pillClass: 'bg-purple-500/18 text-purple-700 dark:text-purple-300 border border-purple-500/45',
    borderClass: '!border-purple-400/80',
    accentHex: '#9333ea',
  },
  EXOTIC: {
    labelZh: '异域',
    shortZh: '异域',
    pillClass: 'bg-rose-500/18 text-rose-700 dark:text-rose-300 border border-rose-500/45',
    borderClass: '!border-rose-400/80',
    accentHex: '#e11d48',
  },
};

export function getUniqueLabSlotCount(hubUpgrades?: HubUpgradeId[]): number {
  if (!hasHubUpgrade(hubUpgrades, 'town_lab_unique_mon')) return 0;
  if (hasHubUpgrade(hubUpgrades, 'town_lab_unique_exotic')) return 5;
  if (hasHubUpgrade(hubUpgrades, 'town_lab_unique_epic')) return 4;
  return 3;
}

export function getUniqueLabMaxLocked(hubUpgrades?: HubUpgradeId[]): number {
  return hasHubUpgrade(hubUpgrades, 'town_lab_unique_mon') ? 1 : 0;
}

export function getUniqueLabUnlockedRarities(hubUpgrades?: HubUpgradeId[]): UniqueMonRarity[] {
  if (!hasHubUpgrade(hubUpgrades, 'town_lab_unique_mon')) return [];
  const tiers: UniqueMonRarity[] = ['COMMON', 'RARE'];
  if (hasHubUpgrade(hubUpgrades, 'town_lab_unique_epic')) tiers.push('EPIC');
  if (hasHubUpgrade(hubUpgrades, 'town_lab_unique_exotic')) tiers.push('EXOTIC');
  return tiers;
}

export function createEmptyHubBag(): HubBagState {
  return {
    balls: {},
    heals: {},
    heldItems: {},
    tms: [],
    evoItems: {},
    coinCases: { small: 0, large: 0 },
  };
}

export const UNIQUE_LAB_SIGNALS_CATALOG: UniqueLabSignalDefinition[] = [
  // 8 Popular Fan-Favorites (upgraded to full 4 signature cross-species moves!)
  { id: 'unique_surf_pikachu', speciesId: 'pikachu', nameZh: '电涌冲浪皮卡丘', traitZh: '电涌冲浪', taglineZh: '电气场地水冰飞四修', ability: 'Electric Surge', abilityZh: '电气制造者', signatureMoveId: 'surf', signatureMoveZh: '冲浪', extraMoveIds: ['fly', 'extremespeed', 'icebeam'], nature: 'Timid' },
  { id: 'unique_adapt_dratini', speciesId: 'dratini', nameZh: '神速迷你龙', traitZh: '神速', taglineZh: '适应力龙舞先制龙裔', ability: 'Adaptability', abilityZh: '适应力', signatureMoveId: 'extremespeed', signatureMoveZh: '神速', extraMoveIds: ['sacredsword', 'dragondance', 'flareblitz'], nature: 'Adamant' },
  { id: 'unique_levitate_gastly', speciesId: 'gastly', nameZh: '漂浮鬼斯', traitZh: '漂浮', taglineZh: '耿鬼永恒免地经典种', ability: 'Levitate', abilityZh: '飘浮', signatureMoveId: 'nastyplot', signatureMoveZh: '诡计', extraMoveIds: ['icebeam', 'aurasphere', 'recover'], nature: 'Timid' },
  { id: 'unique_magic_abra', speciesId: 'abra', nameZh: '念场凯西', traitZh: '念场', taglineZh: '精神场地蝶舞广域炮台', ability: 'Psychic Surge', abilityZh: '精神制造者', signatureMoveId: 'expandingforce', signatureMoveZh: '广域战力', extraMoveIds: ['aurasphere', 'moonblast', 'quiverdance'], nature: 'Timid' },
  { id: 'unique_drizzle_lapras', speciesId: 'lapras', nameZh: '降雨拉普拉斯', traitZh: '降雨', taglineZh: '雨天满血喷水必中暴风', ability: 'Drizzle', abilityZh: '降雨', signatureMoveId: 'freezedry', signatureMoveZh: '冷冻干燥', extraMoveIds: ['hurricane', 'waterspout', 'recover'], nature: 'Modest' },
  { id: 'unique_pixilate_ralts', speciesId: 'ralts', nameZh: '妖皮拉鲁拉丝', traitZh: '妖皮', taglineZh: '蝶舞爆音波妖精核弹', ability: 'Pixilate', abilityZh: '妖精皮肤', signatureMoveId: 'boomburst', signatureMoveZh: '爆音波', extraMoveIds: ['quiverdance', 'hypervoice', 'earthpower'], nature: 'Timid' },
  { id: 'unique_speed_torchic', speciesId: 'torchic', nameZh: '无防猛禽火稚鸡', traitZh: '无防猛禽', taglineZh: '必中飞膝与胜利之舞', ability: 'No Guard', abilityZh: '无防守', signatureMoveId: 'highjumpkick', signatureMoveZh: '飞膝踢', extraMoveIds: ['inferno', 'stoneedge', 'victorydance'], nature: 'Jolly' },
  { id: 'unique_intimidate_gible', speciesId: 'gible', nameZh: '威吓圆陆鲨', traitZh: '威吓', taglineZh: '龙舞突飞先制陆鲨王', ability: 'Intimidate', abilityZh: '威吓', signatureMoveId: 'dragondance', signatureMoveZh: '龙之舞', extraMoveIds: ['headlongrush', 'flareblitz', 'bulletpunch'], nature: 'Jolly' },

  // 16 Authentic GBA Emerald Rogue 2.0 Underdog-Ascended EXOTIC Legends (4 signature moves each!)
  { id: 'unique_sharp_farfetchd', speciesId: 'farfetchd', nameZh: '锋锐剑圣大葱鸭', traitZh: '锋锐剑圣', taglineZh: '四斩击神技全吃锋锐加成', ability: 'Sharpness', abilityZh: '锋锐', signatureMoveId: 'sacredsword', signatureMoveZh: '圣剑', extraMoveIds: ['ceaselessedge', 'solarblade', 'bitterblade'], nature: 'Jolly' },
  { id: 'unique_adapt_spinarak', speciesId: 'spinarak', nameZh: '致命刺客圆丝蛛', traitZh: '致命刺客', taglineZh: '适应力致命针刺迎头一击', ability: 'Adaptability', abilityZh: '适应力', signatureMoveId: 'firstimpression', signatureMoveZh: '迎头一击', extraMoveIds: ['fellstinger', 'gunkshot', 'uturn'], nature: 'Adamant' },
  { id: 'unique_storm_castform', speciesId: 'castform', nameZh: '三风暴飘浮泡泡', traitZh: '三风暴', taglineZh: '无防守必中三大神兽风暴', ability: 'No Guard', abilityZh: '无防守', signatureMoveId: 'bleakwindstorm', signatureMoveZh: '枯叶风暴', extraMoveIds: ['wildboltstorm', 'sandsearstorm', 'shoreup'], nature: 'Timid' },
  { id: 'unique_dancer_lotad', speciesId: 'lotad', nameZh: '舞者莲叶童子', traitZh: '舞者', taglineZh: '蝶舞火之舞全场狂欢', ability: 'Dancer', abilityZh: '舞者', signatureMoveId: 'quiverdance', signatureMoveZh: '蝶舞', extraMoveIds: ['fierydance', 'petaldance', 'featherdance'], nature: 'Timid' },
  { id: 'unique_serene_carnivine', speciesId: 'carnivine', nameZh: '毒链天恩尖牙笼', traitZh: '毒链天恩', taglineZh: '天恩邪毒锁链与蘑菇孢子', ability: 'Serene Grace', abilityZh: '天恩', signatureMoveId: 'malignantchain', signatureMoveZh: '邪毒锁链', extraMoveIds: ['spore', 'airslash', 'tropkick'], nature: 'Jolly' },
  { id: 'unique_levitate_klink', speciesId: 'klink', nameZh: '悬浮铁壁齿轮儿', traitZh: '悬浮铁壁', taglineZh: '免地健美扑击等离子拳', ability: 'Levitate', abilityZh: '飘浮', signatureMoveId: 'plasmafists', signatureMoveZh: '等离子闪电拳', extraMoveIds: ['bodypress', 'bulkup', 'rapidspin'], nature: 'Impish' },
  { id: 'unique_flash_litleo', speciesId: 'litleo', nameZh: '烈焰怒火小狮狮', traitZh: '烈焰怒火', taglineZh: '怒火中烧与火焰守护', ability: 'Flash Fire', abilityZh: '引火', signatureMoveId: 'fierywrath', signatureMoveZh: '怒火中烧', extraMoveIds: ['aurasphere', 'burningjealousy', 'burningbulwark'], nature: 'Timid' },
  { id: 'unique_fluffy_drampa', speciesId: 'drampa', nameZh: '绒甲龙光老翁龙', traitZh: '绒甲龙光', taglineZh: '毛茸茸减伤随机双倍龙光', ability: 'Fluffy', abilityZh: '毛茸茸', signatureMoveId: 'ficklebeam', signatureMoveZh: '随机光', extraMoveIds: ['sludgebomb', 'psychic', 'recover'], nature: 'Modest' },
  { id: 'unique_swim_clobbopus', speciesId: 'clobbopus', nameZh: '浪拳拳拳蛸', traitZh: '浪拳', taglineZh: '悠游自如喷射拳飞身重压', ability: 'Swift Swim', abilityZh: '悠游自如', signatureMoveId: 'jetpunch', signatureMoveZh: '喷射拳', extraMoveIds: ['flipturn', 'swordsdance', 'flyingpress'], nature: 'Adamant' },
  { id: 'unique_shell_capsakid', speciesId: 'capsakid', nameZh: '怒壳熔岩热辣娃', traitZh: '怒壳熔岩', taglineZh: '愤怒甲壳种子闪光闪焰高歌', ability: 'Anger Shell', abilityZh: '愤怒甲壳', signatureMoveId: 'seedflare', signatureMoveZh: '种子闪光', extraMoveIds: ['magmastorm', 'torchsong', 'quiverdance'], nature: 'Timid' },
  { id: 'unique_fist_tympole', speciesId: 'tympole', nameZh: '连打铁拳圆蝌蚪', traitZh: '连打铁拳', taglineZh: '铁拳水流连打三色重拳', ability: 'Iron Fist', abilityZh: '铁拳', signatureMoveId: 'surgingstrikes', signatureMoveZh: '水流连打', extraMoveIds: ['firepunch', 'thunderpunch', 'bulletpunch'], nature: 'Adamant' },
  { id: 'unique_ruin_burmy', speciesId: 'burmy', nameZh: '灾玉萤火结草儿', traitZh: '灾玉萤火', taglineZh: '灾祸之玉萤火阳春核爆', ability: 'Beads of Ruin', abilityZh: '灾祸之玉', signatureMoveId: 'tailglow', signatureMoveZh: '萤火', extraMoveIds: ['seedflare', 'springtidestorm', 'earthpower'], nature: 'Timid' },
  { id: 'unique_earth_carbink', speciesId: 'carbink', nameZh: '食土圣钻小碎钻', traitZh: '食土圣钻', taglineZh: '食土免地新月祈祷大扫除', ability: 'Earth Eater', abilityZh: '食土', signatureMoveId: 'lunarblessing', signatureMoveZh: '新月祈祷', extraMoveIds: ['tidyup', 'hyperdrill', 'mortalspin'], nature: 'Impish' },
  { id: 'unique_storm_wattrel', speciesId: 'wattrel', nameZh: '雷翼电海燕', traitZh: '雷翼', taglineZh: '引水迅雷死亡之翼电光束', ability: 'Storm Drain', abilityZh: '引水', signatureMoveId: 'thunderclap', signatureMoveZh: '迅雷', extraMoveIds: ['oblivionwing', 'electroshot', 'aurasphere'], nature: 'Timid' },
  { id: 'unique_moxie_shinx', speciesId: 'shinx', nameZh: '圣火暴走小猫怪', traitZh: '圣火暴走', taglineZh: '自信过度磨爪神圣之火', ability: 'Moxie', abilityZh: '自信过度', signatureMoveId: 'sacredfire', signatureMoveZh: '神圣之火', extraMoveIds: ['honeclaws', 'highhorsepower', 'gunkshot'], nature: 'Jolly' },
  { id: 'unique_puppet_venipede', speciesId: 'venipede', nameZh: '毒儡百足蜈蚣', traitZh: '毒儡', taglineZh: '毒傀儡剧毒混乱晶光转转', ability: 'Poison Puppeteer', abilityZh: '毒傀儡', signatureMoveId: 'mortalspin', signatureMoveZh: '晶光转转', extraMoveIds: ['pounce', 'suckerpunch', 'milkdrink'], nature: 'Jolly' },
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
  { id: 'safari', nameZh: '原野球', spriteKey: 'pokeball', price: 150, bundleQty: 5, bundlePrice: 650, catchMult: 1.0, descZh: '基础捕获 1.0×' },
  { id: 'great', nameZh: '超级球', spriteKey: 'greatball', price: 400, catchMult: 1.6, requiresDistrictId: 'marts', descZh: '捕获 1.6×' },
  { id: 'ultra', nameZh: '高级球', spriteKey: 'ultraball', price: 850, catchMult: 2.3, requiresUpgradeId: 'town_marts_pokeballs', descZh: '捕获 2.3×' },
  { id: 'master', nameZh: '大师球', spriteKey: 'masterball', price: 8000, catchMult: 100, requiresUpgradeId: 'hub_safari_legends', descZh: '100% 必中必收' },
  { id: 'razz', nameZh: '蔓莓果', spriteKey: 'razzberry', price: 250, catchMult: 1.2, descZh: '停步 5 秒 · 捕获 +12%' },
];

// Kept empty/deprecated in favor of persistent Hub Bag snapshot carry-in (Decision #2)
export const TOWN_PRERUN_SUPPLIES_CATALOG: Array<{
  id: TownPreRunSupplyId;
  nameZh: string;
  spriteKey: string;
  price: number;
  requiresUpgradeId?: HubUpgradeId;
  descZh: string;
}> = [];

export const BAKERY_TREATS_CATALOG: Array<{
  id: BakeryTreatId;
  nameZh: string;
  deltaIv: number;
  berryCost: number;
  moneyCost: number;
  descZh: string;
}> = [
  { id: 'cupcake', nameZh: '树果蛋糕', deltaIv: 1, berryCost: 2, moneyCost: 500, descZh: '单项 IV +1，上限 31' },
  { id: 'pie', nameZh: '树果大派', deltaIv: 5, berryCost: 8, moneyCost: 2000, descZh: '单项 IV +5，上限 31' },
  { id: 'weaken_tea', nameZh: '清淡果茶', deltaIv: -5, berryCost: 2, moneyCost: 500, descZh: '单项 IV -5，压低速或物攻' },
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
  { id: 'wooden', nameZh: '丰缘青翠', price: 0, accentCls: 'from-emerald-600/25 via-emerald-950/15 to-transparent' },
  { id: 'red_brick', nameZh: '始源熔岩', price: 8000, accentCls: 'from-orange-500/25 via-amber-950/15 to-transparent' },
  { id: 'flowers', nameZh: '葛拉花海', price: 12000, accentCls: 'from-pink-500/25 via-rose-950/15 to-transparent' },
  { id: 'gym_fort', nameZh: '苍钢巨金', price: 20000, accentCls: 'from-sky-500/25 via-indigo-950/15 to-transparent' },
  { id: 'champion_hall', nameZh: '朔月星穹', price: 30000, accentCls: 'from-violet-500/30 via-amber-900/20 to-transparent' },
];

// Rule 1: Building Supplies ONLY unlock districts & upgrades (costMoney is strictly 0 across all buildings!)
export const TOWN_DISTRICTS_CATALOG: TownDistrictDefinition[] = [
  {
    id: 'town_square',
    nameZh: '城镇广场',
    descZh: '双打、高难度、种子、特殊挑战、球哥赠球与招式教学',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'prof_lab',
    nameZh: '博士实验室',
    descZh: '进阶规则、个体保底、闪光研究与独特实验室',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'safari_zone',
    nameZh: '原野区',
    descZh: '放归捕获宝可梦并丢球收编，扩建后开放传说草坪',
    defaultUnlocked: true,
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'challenge_frontier',
    nameZh: '挑战前沿',
    descZh: '建造超级进化、Z 招式、极巨与太晶台座',
    requiresHallOfFame: true,
    unlockConditionZh: '首次通关名人堂后免费建造',
    costSupplies: 0,
    costMoney: 0,
  },
  {
    id: 'berry_field',
    nameZh: '树果田',
    descZh: '按过关进度产树果，含 3 级疗伤水壶与丰收线',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'marts',
    nameZh: '商店区',
    descZh: '全商店永久 95 折，开放出发自动带入且局后无损的局外背包',
    costSupplies: 18,
    costMoney: 0,
  },
  {
    id: 'daycare',
    nameZh: '培育屋',
    descZh: '开放寄放特训、局内无线电话与图鉴寻蛋师',
    requiresDistrictId: 'berry_field',
    unlockConditionZh: '需先建造「树果田」',
    costSupplies: 18,
    costMoney: 0,
  },
  {
    id: 'market',
    nameZh: '城镇集市',
    descZh: '起步资金 +₽400，开放树果摊、烘焙坊、薄荷铺与冒险银行',
    requiresDistrictId: 'marts',
    unlockConditionZh: '需先建造「商店区」',
    costSupplies: 18,
    costMoney: 0,
  },
];

export const HUB_UPGRADES_CATALOG: HubUpgradeDefinition[] = [
  // Town Square
  {
    id: 'town_square_school',
    districtId: 'town_square',
    branchId: 'school',
    branchZh: '训练家学院线',
    tier: 1,
    areaZh: '城镇广场',
    nameZh: '对战学院',
    descZh: '解锁双打 2v2、残酷难度与自定义种子，出发 Lv+1',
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
    descZh: '在冒险规则解锁 6 种特殊挑战模式',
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
    nameZh: '招式教学道场',
    descZh: '开放局外蛋招式与教学招式定制道场',
    costSupplies: 8,
    costMoney: 0,
  },

  // Prof Lab
  {
    id: 'town_lab_dex_rules',
    districtId: 'prof_lab',
    branchId: 'dex_rules',
    branchZh: '规则研究线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '高阶规则仪',
    descZh: '解锁突破等级上限、努力值成长与裸包开局开关',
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
    descZh: '随机与新领搭档、寻蛋与实验室保底主力双维 31V，野生与巢穴个体下限 +4',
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
    descZh: '随机搭档与冒险野生遇敌基础闪光率翻倍',
    costSupplies: 12,
    costMoney: 0,
  },
  {
    id: 'town_lab_unique_mon',
    districtId: 'prof_lab',
    branchId: 'unique_lab',
    branchZh: '独特研究线',
    tier: 1,
    areaZh: '博士实验室',
    nameZh: '独特宝可梦实验室',
    descZh: '开放 3 格普通与稀有动态词条展示槽，锁定 1 只进下局必遇',
    costSupplies: 12,
    costMoney: 0,
  },
  {
    id: 'town_lab_unique_epic',
    districtId: 'prof_lab',
    branchId: 'unique_lab',
    branchZh: '独特研究线',
    tier: 2,
    areaZh: '博士实验室',
    nameZh: '深层异域共振',
    descZh: '展示槽扩至 4 格，解锁 1 特性 3 绝招史诗独特',
    costSupplies: 10,
    costMoney: 0,
    requiresUpgradeId: 'town_lab_unique_mon',
  },
  {
    id: 'town_lab_unique_exotic',
    districtId: 'prof_lab',
    branchId: 'unique_lab',
    branchZh: '独特研究线',
    tier: 3,
    areaZh: '博士实验室',
    nameZh: '异域奇点解析',
    descZh: '展示槽满 5 格，解锁 24 种 4 招 4V 异域并直出异域闪光',
    costSupplies: 16,
    costMoney: 0,
    requiresUpgradeId: 'town_lab_unique_epic',
  },

  // Safari Zone
  {
    id: 'hub_safari_expand',
    districtId: 'safari_zone',
    branchId: 'safari_capacity',
    branchZh: '园区扩建线',
    tier: 1,
    areaZh: '原野区',
    nameZh: '原野扩建',
    descZh: '草坪同屏 5→8 只、原野池 30→50 格，满 1 徽章结算赠原野球 ×2',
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
    descZh: '草坪直显高 V、梦特与闪光标记，全原野球捕获率 +15%',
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
    descZh: '开放原野传说洞窟草坪与大师球购买',
    costSupplies: 18,
    costMoney: 0,
  },

  // Challenge Frontier — Plan A 4 Gimmick Pedestals ONLY (No Hub Charm/Curse Altar!)
  {
    id: 'frontier_gimmick_mega',
    districtId: 'challenge_frontier',
    branchId: 'mega',
    branchZh: '超级进化台座',
    tier: 1,
    areaZh: '挑战前沿',
    nameZh: '超级进化台座',
    descZh: '解锁我方超级进化与原始回归、超级石货架及敌方机制开关',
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
    descZh: '解锁我方 Z 招式与 18 属性及 16 专属 Z 纯晶货架',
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
    descZh: '解锁我方极巨与超极巨化及极巨菇货架',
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
    descZh: '解锁我方太晶化与 18 属性及星晶碎块货架',
    costSupplies: 22,
    costMoney: 0,
  },

  // Marts — Authentic GBA Hub Mart branches (expand permanent Hub Bag shopping; never lock in-run Reststops!)
  {
    id: 'hub_marts_stock',
    districtId: 'marts',
    branchId: 'general',
    branchZh: '综合百货线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '局外药品扩容',
    descZh: '上架全满药、全复药、万灵药、活力碎片与块、PP 补剂与 18 抗性果，全商店 9 折',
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
    nameZh: '局外球专柜',
    descZh: '上架超级球、高级球及特色球，原野开放高级球',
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
    nameZh: '全品类球柜',
    descZh: '上架先机、黑暗、计时与究极球，首通后上架大师球，野生捕获率 +15%',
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
    nameZh: '局外招式机柜',
    descZh: '上架基础与进阶永久可复用 TM，每局自动携带',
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
    nameZh: '全套永久 TM',
    descZh: '商店解锁全部 62 张永久可复用 TM，购入后局内外无限免费学',
    costSupplies: 10,
    costMoney: 0,
    requiresUpgradeId: 'town_marts_tms',
  },
  {
    id: 'town_marts_enhancers',
    districtId: 'marts',
    branchId: 'held',
    branchZh: '行商专柜线',
    tier: 1,
    areaZh: '商店区',
    nameZh: '局外进化强化铺',
    descZh: '上架全套进化石、连接绳、三地区遗物与 X 战斗强化',
    costSupplies: 6,
    costMoney: 0,
  },
  {
    id: 'town_marts_held',
    districtId: 'marts',
    branchId: 'held',
    branchZh: '行商专柜线',
    tier: 2,
    areaZh: '商店区',
    nameZh: '局外携带物行商',
    descZh: '上架全部战术携带物及已解锁专属 Mega 石、Z 纯晶与神兽道具',
    costSupplies: 10,
    costMoney: 0,
    requiresUpgradeId: 'town_marts_enhancers',
  },

  // Berry Field
  {
    id: 'town_berry_flask',
    districtId: 'berry_field',
    branchId: 'brewing',
    branchZh: '药水工坊线',
    tier: 1,
    areaZh: '树果田',
    nameZh: '疗伤水壶',
    descZh: '解锁随身疗伤水壶，每阶段 1 次全队满血回 PP，护士处补满',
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
    descZh: '随身疗伤水壶最大充能由 1 次升至 2 次',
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
    descZh: '随身疗伤水壶最大充能升至上限 3 次',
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
    descZh: '树果田每轮产 6 颗、上限叠存 30 颗，路线树果树 +2',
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
    descZh: '树果田每轮产 10 颗、上限叠存 50 颗，路线树果树 +4',
    costSupplies: 10,
    costMoney: 0,
    requiresUpgradeId: 'town_berry_harvest',
  },

  // Daycare
  {
    id: 'town_daycare_exp',
    districtId: 'daycare',
    branchId: 'growth',
    branchZh: '成长同步线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '培育屋成长同步',
    descZh: '单局 ≥3 道馆获免费 IV +2（上限 5），并开放 1 格寄放经验槽（25% 共享）',
    costSupplies: 10,
    costMoney: 0,
  },
  {
    id: 'town_daycare_exp_plus',
    districtId: 'daycare',
    branchId: 'growth',
    branchZh: '成长同步线',
    tier: 2,
    areaZh: '培育屋',
    nameZh: '培育屋寄放扩容',
    descZh: '寄放经验槽扩至 2 格，局外经验共享提升至 50%',
    costSupplies: 12,
    costMoney: 0,
    requiresUpgradeId: 'town_daycare_exp',
  },
  {
    id: 'town_daycare_exp_max',
    districtId: 'daycare',
    branchId: 'growth',
    branchZh: '成长同步线',
    tier: 3,
    areaZh: '培育屋',
    nameZh: '培育屋全景同步',
    descZh: '寄放经验槽扩至 3 格，局外经验共享提升至 100%',
    costSupplies: 16,
    costMoney: 0,
    requiresUpgradeId: 'town_daycare_exp_plus',
  },
  {
    id: 'hub_daycare_phone',
    districtId: 'daycare',
    branchId: 'phone',
    branchZh: '远程通讯线',
    tier: 1,
    areaZh: '培育屋',
    nameZh: '培育屋无线电话',
    descZh: '培育休息站开放无线电话，每次 ₽1200 召唤 1 只电脑搭档入队',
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
    descZh: '按已录图鉴委托孵初阶蛋，过 3 道馆孵化且保底 3×31V',
    costSupplies: 14,
    costMoney: 0,
  },

  // Market
  {
    id: 'town_market_bakery',
    districtId: 'market',
    branchId: 'bakery',
    branchZh: '烘焙坊线',
    tier: 1,
    areaZh: '城镇集市',
    nameZh: '树果烘焙坊',
    descZh: '树果配金币烘焙改 IV，蛋糕 2 果 +1、大派 8 果 +5、果茶 2 果 -5',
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
    descZh: '开放薄荷改性格 ₽1500、特性胶囊 ₽6000 与特性膏药 ₽7000',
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
    descZh: '售永久硬币盒最高 +₽25,000/局，Boss 派息 10% 上限 ₽800，满建 ◈1 兑 ₽400',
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

/** Out-of-run Hub Charms are disabled (Decision #3); always returns 0 */
export function getMaxStartCharms(_upgrades: HubUpgradeId[] | undefined): number {
  return 0;
}

/** Authentic GBA rule: Singles always departs with 1 starter; only Doubles (2v2) allows a 2nd co-lead. */
export function getMaxStartPartners(
  _districts: TownDistrictId[] | undefined,
  _upgrades: HubUpgradeId[] | undefined,
  battleFormat?: BattleFormat
): number {
  return battleFormat === 'DOUBLES' ? 2 : 1;
}

export function getMaxPreRunSupplies(expanded?: boolean): number {
  return expanded ? 3 : MAX_PRERUN_SUPPLIES;
}

export function getSafariMaxRoamers(upgrades: HubUpgradeId[] | undefined): number {
  return hasHubUpgrade(upgrades, 'hub_safari_expand') ? 8 : 5;
}

// The field and paid throws must agree, including a legacy or empty session.
// Only use the reserve when none of the current locations still resolve.
type SafariFieldProfile = Pick<PlayerProfile, 'safariWildPool' | 'safariOverworld' | 'hubUpgrades'>;

export function resolveSafariField(profile?: SafariFieldProfile | null) {
  const field = profile?.safariOverworld;
  const legends = field?.area === 'legends_cave';
  const pool = (profile?.safariWildPool ?? []).filter(entry => Boolean(entry.isLegendary) === legends);
  const byUid = new Map(pool.map(entry => [entry.uid, entry]));
  const fled = new Set(field?.fledUids ?? []);
  const roaming = (field?.roamingUids ?? [])
    .filter(uid => !fled.has(uid))
    .map(uid => byUid.get(uid))
    .filter((entry): entry is SafariWildPoolEntry => !!entry);
  const entries = roaming.length ? roaming
    : pool.filter(entry => !fled.has(entry.uid)).slice(0, getSafariMaxRoamers(profile?.hubUpgrades));
  return { entries, usingReserve: !roaming.length };
}

export function getSafariRoamingEntries(profile?: SafariFieldProfile | null): SafariWildPoolEntry[] {
  return resolveSafariField(profile).entries;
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

export function getRouteBerryTreeYield(upgrades: HubUpgradeId[] | undefined): number {
  if (hasHubUpgrade(upgrades, 'town_berry_harvest_plus')) return 5;
  if (hasHubUpgrade(upgrades, 'town_berry_harvest')) return 3;
  return 1;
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
  upgrades: HubUpgradeId[] | undefined,
  coinCases?: { small: number; large: number }
): number {
  let bonus = 0;
  if (coinCases) {
    bonus += Math.max(0, coinCases.small) * SMALL_COIN_CASE_VALUE;
    bonus += Math.max(0, coinCases.large) * LARGE_COIN_CASE_VALUE;
  }
  if (isTownDistrictUnlocked(districts, upgrades, 'market')) bonus += 400;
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

export function getDaycareExpSlotCount(upgrades: HubUpgradeId[] | undefined): number {
  if (hasHubUpgrade(upgrades, 'town_daycare_exp_max')) return 3;
  if (hasHubUpgrade(upgrades, 'town_daycare_exp_plus')) return 2;
  if (hasHubUpgrade(upgrades, 'town_daycare_exp')) return 1;
  return 0;
}

export function getDaycareExpShareRatio(upgrades: HubUpgradeId[] | undefined): number {
  if (hasHubUpgrade(upgrades, 'town_daycare_exp_max')) return 1;
  if (hasHubUpgrade(upgrades, 'town_daycare_exp_plus')) return 0.5;
  if (hasHubUpgrade(upgrades, 'town_daycare_exp')) return 0.25;
  return 0;
}

/**
 * Computes post-run persistent Hub level gain per embarked PC partner.
 * Anti-farming gate: requires at least 1 badge or Victory.
 * Solo PC embark gets 2x progressUnits; dual PC embark splits 1x each; scaled by difficulty.
 */
export function calculatePostRunHubLevelGain(opts: {
  badges: number;
  victoryLapStreak?: number;
  isVictory: boolean;
  difficulty: DifficultyPreset;
  embarkedPcMonCount: number;
}): number {
  if (!opts.isVictory && opts.badges < 1) return 0;
  const rawProgress =
    Math.max(0, Math.floor(opts.badges)) + Math.max(0, Math.floor(opts.victoryLapStreak ?? 0));
  const progressUnits = opts.isVictory ? Math.max(1, rawProgress) : rawProgress;
  if (progressUnits <= 0) return 0;
  const basePerMon = opts.embarkedPcMonCount >= 2 ? progressUnits : progressUnits * 2;
  const diffMult = opts.difficulty === 'EASY' ? 0.75 : opts.difficulty === 'BRUTAL' ? 1.25 : 1.0;
  return Math.max(1, Math.round(basePerMon * diffMult));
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

/**
 * Decision #2: In-run Reststop shelves are purely Stage-driven (NEVER locked by Hub Mart upgrades!).
 */
export function getReststopShelfUnlocks(upgrades: HubUpgradeId[] | undefined): ReststopShelfUnlocks {
  return {
    generalStock: true,
    specialBalls: true,
    tms: true,
    highTms: true,
    heldItems: true,
    mints: true,
    moveRelearner: true, // Free anywhere in Party Menu
    daycarePhone: hasHubUpgrade(upgrades, 'hub_daycare_phone'),
  };
}
