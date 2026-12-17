export interface HeldItemMeta {
  id: string; // Showdown item id, e.g. 'leftovers'
  showdownName: string; // Showdown display name, e.g. 'Leftovers'
  nameZh: string;
  descZh: string;
  price: number;
  tier: 1 | 2 | 3; // 1 = Stage 0–2, 2 = Stage 3–4, 3 = Stage 5+
  role: 'offensive' | 'defensive' | 'speed' | 'berry' | 'utility';
  usageMode?: 'consumable' | 'per_battle';
}

export const HELD_ITEMS_CATALOG: HeldItemMeta[] = [
  // Tier 1 (Stage 0–2): Berries, utility & gentle single-type boosters
  {
    id: 'sitrusberry',
    showdownName: 'Sitrus Berry',
    nameZh: '文柚果',
    descZh: 'HP 降至一半或以下时自动回复 1/4 最大 HP',
    price: 900,
    tier: 1,
    role: 'berry',
    usageMode: 'consumable',
  },
  {
    id: 'lumberry',
    showdownName: 'Lum Berry',
    nameZh: '木子果',
    descZh: '陷入异常状态或混乱时自动解除',
    price: 900,
    tier: 1,
    role: 'berry',
    usageMode: 'consumable',
  },
  {
    id: 'shellbell',
    showdownName: 'Shell Bell',
    nameZh: '贝壳之铃',
    descZh: '每次对对手造成伤害时，回复造成伤害的 1/8 HP',
    price: 1000,
    tier: 1,
    role: 'defensive',
  },
  {
    id: 'widelens',
    showdownName: 'Wide Lens',
    nameZh: '广角镜',
    descZh: '招式命中率提升 10%',
    price: 1000,
    tier: 1,
    role: 'utility',
  },
  {
    id: 'quickclaw',
    showdownName: 'Quick Claw',
    nameZh: '先制之爪',
    descZh: '每回合有 20% 概率抢先出招',
    price: 1000,
    tier: 1,
    role: 'speed',
  },
  {
    id: 'charcoal',
    showdownName: 'Charcoal',
    nameZh: '木炭',
    descZh: '火属性招式威力提升 20%',
    price: 1100,
    tier: 1,
    role: 'offensive',
  },
  {
    id: 'mysticwater',
    showdownName: 'Mystic Water',
    nameZh: '神秘水滴',
    descZh: '水属性招式威力提升 20%',
    price: 1100,
    tier: 1,
    role: 'offensive',
  },
  {
    id: 'miracleseed',
    showdownName: 'Miracle Seed',
    nameZh: '奇迹种子',
    descZh: '草属性招式威力提升 20%',
    price: 1100,
    tier: 1,
    role: 'offensive',
  },
  {
    id: 'magnet',
    showdownName: 'Magnet',
    nameZh: '磁铁',
    descZh: '电属性招式威力提升 20%',
    price: 1100,
    tier: 1,
    role: 'offensive',
  },
  {
    id: 'blacksludge',
    showdownName: 'Black Sludge',
    nameZh: '黑色污泥',
    descZh: '毒系每回合回 1/16 最大 HP；非毒系每回合损 1/8',
    price: 1200,
    tier: 1,
    role: 'defensive',
  },
  {
    id: 'airballoon',
    showdownName: 'Air Balloon',
    nameZh: '气球',
    descZh: '免疫地面属性招式，受到伤害后破裂',
    price: 1200,
    tier: 1,
    role: 'utility',
    usageMode: 'per_battle',
  },
  // Tier 2 (Stage 3–4): Mid-game tactical gear
  {
    id: 'heavydutyboots',
    showdownName: 'Heavy-Duty Boots',
    nameZh: '厚底靴',
    descZh: '上场时不受隐形岩、撒菱、毒菱、黏黏网影响',
    price: 2000,
    tier: 2,
    role: 'utility',
  },
  {
    id: 'eviolite',
    showdownName: 'Eviolite',
    nameZh: '进化奇石',
    descZh: '还能进化的宝可梦防御与特防提升 50%',
    price: 2200,
    tier: 2,
    role: 'defensive',
  },
  {
    id: 'rockyhelmet',
    showdownName: 'Rocky Helmet',
    nameZh: '凸凸头盔',
    descZh: '受接触类招式攻击时，令攻击方损失 1/6 最大 HP',
    price: 2200,
    tier: 2,
    role: 'defensive',
  },
  {
    id: 'expertbelt',
    showdownName: 'Expert Belt',
    nameZh: '达人带',
    descZh: '效果绝佳的招式伤害提升 20%',
    price: 2400,
    tier: 2,
    role: 'offensive',
  },
  {
    id: 'weaknesspolicy',
    showdownName: 'Weakness Policy',
    nameZh: '弱点保险',
    descZh: '受效果绝佳攻击时，攻击与特攻各大幅提升 2 级',
    price: 2600,
    tier: 2,
    role: 'utility',
    usageMode: 'per_battle',
  },
  // Tier 3 (Stage 5+): Competitive endgame gear
  {
    id: 'focussash',
    showdownName: 'Focus Sash',
    nameZh: '气势披带',
    descZh: '满血受到致命一击时必定保留 1 点 HP',
    price: 3400,
    tier: 3,
    role: 'utility',
    usageMode: 'per_battle',
  },
  {
    id: 'leftovers',
    showdownName: 'Leftovers',
    nameZh: '吃剩的东西',
    descZh: '每回合结束回复 1/16 最大 HP',
    price: 3600,
    tier: 3,
    role: 'defensive',
  },
  {
    id: 'assaultvest',
    showdownName: 'Assault Vest',
    nameZh: '突击背心',
    descZh: '特防提升 50%，但无法使出变化招式',
    price: 3800,
    tier: 3,
    role: 'defensive',
  },
  {
    id: 'lifeorb',
    showdownName: 'Life Orb',
    nameZh: '生命宝珠',
    descZh: '攻击伤害提升 30%，造成伤害后损 1/10 最大 HP',
    price: 4200,
    tier: 3,
    role: 'offensive',
  },
  {
    id: 'choiceband',
    showdownName: 'Choice Band',
    nameZh: '讲究头带',
    descZh: '攻击提升 50%，上场后仅能使出首个招式（换下解除）',
    price: 4200,
    tier: 3,
    role: 'offensive',
  },
  {
    id: 'choicespecs',
    showdownName: 'Choice Specs',
    nameZh: '讲究眼镜',
    descZh: '特攻提升 50%，上场后仅能使出首个招式（换下解除）',
    price: 4200,
    tier: 3,
    role: 'offensive',
  },
  {
    id: 'choicescarf',
    showdownName: 'Choice Scarf',
    nameZh: '讲究围巾',
    descZh: '速度提升 50%，上场后仅能使出首个招式（换下解除）',
    price: 4500,
    tier: 3,
    role: 'speed',
  },
];

export function pickStageHeldItem(stage: number, seed: string): HeldItemMeta {
  const maxTier: 1 | 2 | 3 = stage <= 2 ? 1 : stage <= 4 ? 2 : 3;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const primaryPool = HELD_ITEMS_CATALOG.filter((it) => it.tier === maxTier);
  const fullPool = HELD_ITEMS_CATALOG.filter((it) => it.tier <= maxTier);
  const usePrimary = primaryPool.length > 0 && (h % 10) < 7;
  const pool = usePrimary ? primaryPool : fullPool.length > 0 ? fullPool : HELD_ITEMS_CATALOG;
  h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
  return pool[h % pool.length];
}

export interface TmCatalogEntry {
  moveId: string;
  nameZh: string;
  type: string;
  power: number;
  descZh: string;
  price: number;
  tier: 1 | 2 | 3; // 1 = Stage 0–2, 2 = Stage 3–4, 3 = Stage 5+ & highTms
}

export const TM_CATALOG: TmCatalogEntry[] = [
  // Tier 1 (Stage 0–2, 50–65 BP & utility, ₽800–1,200)
  { moveId: 'protect', nameZh: '守住', type: 'Normal', power: 0, descZh: '本回合防住对手攻击（连续使用成功率下降）', price: 800, tier: 1 },
  { moveId: 'thunderwave', nameZh: '电磁波', type: 'Electric', power: 0, descZh: '放出微弱电流令对手陷入麻痹状态', price: 900, tier: 1 },
  { moveId: 'rocktomb', nameZh: '岩石封锁', type: 'Rock', power: 60, descZh: '投掷岩石攻击，100% 降低对手 1 级速度', price: 950, tier: 1 },
  { moveId: 'aerialace', nameZh: '燕返', type: 'Flying', power: 60, descZh: '飞行系必中物攻，无视命中与闪避变化', price: 950, tier: 1 },
  { moveId: 'waterpulse', nameZh: '水之波动', type: 'Water', power: 60, descZh: '水系特攻，20% 概率令对手混乱', price: 1000, tier: 1 },
  { moveId: 'magicalleaf', nameZh: '魔法叶', type: 'Grass', power: 60, descZh: '草系必中特攻，发射神奇叶片追踪对手', price: 1000, tier: 1 },
  { moveId: 'mudshot', nameZh: '泥巴射击', type: 'Ground', power: 55, descZh: '地面系特攻，100% 降低对手 1 级速度', price: 1000, tier: 1 },
  { moveId: 'electroweb', nameZh: '电网', type: 'Electric', power: 55, descZh: '电系敌方全体特攻，降低对手 1 级速度', price: 1050, tier: 1 },
  { moveId: 'flamecharge', nameZh: '蓄能焰袭', type: 'Fire', power: 50, descZh: '火系物攻，命中后自身速度提升 1 级', price: 1050, tier: 1 },
  { moveId: 'snarl', nameZh: '大声咆哮', type: 'Dark', power: 55, descZh: '恶系敌方全体特攻，降低对手 1 级特攻', price: 1050, tier: 1 },
  { moveId: 'icywind', nameZh: '冰冻之风', type: 'Ice', power: 55, descZh: '冰系敌方全体特攻，降低对手 1 级速度', price: 1100, tier: 1 },
  { moveId: 'bulldoze', nameZh: '重踏', type: 'Ground', power: 60, descZh: '地面系全体物攻，降低命中目标 1 级速度', price: 1100, tier: 1 },
  { moveId: 'lowsweep', nameZh: '下盘踢', type: 'Fighting', power: 65, descZh: '格斗系物攻，100% 降低对手 1 级速度', price: 1150, tier: 1 },
  { moveId: 'venoshock', nameZh: '毒液冲击', type: 'Poison', power: 65, descZh: '毒系特攻，若对手处于中毒状态则威力翻倍', price: 1150, tier: 1 },
  // Tier 2 (Stage 3–4, 70–85 BP & tactical, ₽1,800–2,400)
  { moveId: 'brickbreak', nameZh: '劈瓦', type: 'Fighting', power: 75, descZh: '格斗系物攻，击碎对手光墙、反射壁与极光幕', price: 1850, tier: 2 },
  { moveId: 'uturn', nameZh: '急速折返', type: 'Bug', power: 70, descZh: '虫系物攻，命中后立即替换后备登场', price: 2000, tier: 2 },
  { moveId: 'rockslide', nameZh: '岩崩', type: 'Rock', power: 75, descZh: '岩石系敌方全体物攻，30% 概率畏缩', price: 2000, tier: 2 },
  { moveId: 'stealthrock', nameZh: '隐形岩', type: 'Rock', power: 0, descZh: '在对手场地撒下岩石陷阱，换人时造成岩石伤害', price: 2000, tier: 2 },
  { moveId: 'xscissor', nameZh: '十字剪', type: 'Bug', power: 80, descZh: '稳定高命中虫系物攻', price: 2000, tier: 2 },
  { moveId: 'shadowball', nameZh: '暗影球', type: 'Ghost', power: 80, descZh: '幽灵系特攻，20% 概率降对手 1 级特防', price: 2200, tier: 2 },
  { moveId: 'darkpulse', nameZh: '恶之波动', type: 'Dark', power: 80, descZh: '恶系特攻，20% 概率令对手畏缩', price: 2200, tier: 2 },
  { moveId: 'ironhead', nameZh: '铁头', type: 'Steel', power: 80, descZh: '钢系物攻，30% 概率令对手畏缩', price: 2200, tier: 2 },
  { moveId: 'dragonclaw', nameZh: '龙爪', type: 'Dragon', power: 80, descZh: '稳定高命中龙系物攻', price: 2200, tier: 2 },
  { moveId: 'dazzlinggleam', nameZh: '魔法闪耀', type: 'Fairy', power: 80, descZh: '妖精系敌方全体特攻（不误伤队友）', price: 2300, tier: 2 },
  // Tier 3 (Stage 5+ & highTms, 90–120 BP & top setup, ₽3,000–4,500)
  { moveId: 'energyball', nameZh: '能量球', type: 'Grass', power: 90, descZh: '草系特攻，10% 概率降对手 1 级特防', price: 3000, tier: 3 },
  { moveId: 'sludgebomb', nameZh: '污泥炸弹', type: 'Poison', power: 90, descZh: '毒系特攻，30% 概率令对手中毒', price: 3000, tier: 3 },
  { moveId: 'thunderbolt', nameZh: '十万伏特', type: 'Electric', power: 90, descZh: '电系特攻，10% 概率令对手麻痹', price: 3200, tier: 3 },
  { moveId: 'icebeam', nameZh: '冰冻光束', type: 'Ice', power: 90, descZh: '冰系特攻，10% 概率令对手冰冻', price: 3200, tier: 3 },
  { moveId: 'flamethrower', nameZh: '喷射火焰', type: 'Fire', power: 90, descZh: '火系特攻，10% 概率令对手灼伤', price: 3200, tier: 3 },
  { moveId: 'surf', nameZh: '冲浪', type: 'Water', power: 90, descZh: '水系敌我全体特攻（双打会波及队友）', price: 3200, tier: 3 },
  { moveId: 'psychic', nameZh: '精神强念', type: 'Psychic', power: 90, descZh: '超能系特攻，10% 概率降对手 1 级特防', price: 3200, tier: 3 },
  { moveId: 'swordsdance', nameZh: '剑舞', type: 'Normal', power: 0, descZh: '自身攻击大幅提升 2 级', price: 3500, tier: 3 },
  { moveId: 'calmmind', nameZh: '冥想', type: 'Psychic', power: 0, descZh: '自身特攻与特防各提升 1 级', price: 3500, tier: 3 },
  { moveId: 'earthquake', nameZh: '地震', type: 'Ground', power: 100, descZh: '地面系敌我全体物攻（双打会波及队友）', price: 4000, tier: 3 },
  { moveId: 'closecombat', nameZh: '近身战', type: 'Fighting', power: 120, descZh: '格斗系高威力物攻，使用后自身双防各 -1', price: 4500, tier: 3 },
];

export interface NatureMintMeta {
  nature: string;
  nameZh: string;
  descZh: string;
  price: number;
}

export const NATURE_MINTS_CATALOG: NatureMintMeta[] = [
  { nature: 'Adamant', nameZh: '固执薄荷', descZh: '改为固执性格（攻击+ / 特攻-）', price: 800 },
  { nature: 'Modest', nameZh: '内敛薄荷', descZh: '改为内敛性格（特攻+ / 攻击-）', price: 800 },
  { nature: 'Jolly', nameZh: '爽朗薄荷', descZh: '改为爽朗性格（速度+ / 特攻-）', price: 800 },
  { nature: 'Timid', nameZh: '胆小薄荷', descZh: '改为胆小性格（速度+ / 攻击-）', price: 800 },
  { nature: 'Bold', nameZh: '大胆薄荷', descZh: '改为大胆性格（防御+ / 攻击-）', price: 800 },
  { nature: 'Calm', nameZh: '温和薄荷', descZh: '改为温和性格（特防+ / 攻击-）', price: 800 },
];

export interface MegaStoneMeta {
  id: string; // Showdown item id, e.g. 'charizarditex'
  showdownName: string; // Showdown item name, e.g. 'Charizardite X'
  speciesId: string; // Base species id, e.g. 'charizard'
  lineageIds: string[]; // Pre-evos + base so party-aware shop can offer it early
  nameZh: string;
  descZh: string;
  price: number;
}

export const MEGA_STONES_CATALOG: MegaStoneMeta[] = [
  { id: 'venusaurite', showdownName: 'Venusaurite', speciesId: 'venusaur', lineageIds: ['bulbasaur', 'ivysaur', 'venusaur'], nameZh: '妙蛙花进化石', descZh: '妙蛙花携带后可超级进化', price: 1500 },
  { id: 'charizarditex', showdownName: 'Charizardite X', speciesId: 'charizard', lineageIds: ['charmander', 'charmeleon', 'charizard'], nameZh: '喷火龙进化石X', descZh: '喷火龙携带后超级进化为X形态', price: 1600 },
  { id: 'charizarditey', showdownName: 'Charizardite Y', speciesId: 'charizard', lineageIds: ['charmander', 'charmeleon', 'charizard'], nameZh: '喷火龙进化石Y', descZh: '喷火龙携带后超级进化为Y形态', price: 1600 },
  { id: 'blastoisinite', showdownName: 'Blastoisinite', speciesId: 'blastoise', lineageIds: ['squirtle', 'wartortle', 'blastoise'], nameZh: '水箭龟进化石', descZh: '水箭龟携带后可超级进化', price: 1500 },
  { id: 'sceptilite', showdownName: 'Sceptilite', speciesId: 'sceptile', lineageIds: ['treecko', 'grovyle', 'sceptile'], nameZh: '蜥蜴王进化石', descZh: '蜥蜴王携带后可超级进化', price: 1500 },
  { id: 'blazikenite', showdownName: 'Blazikenite', speciesId: 'blaziken', lineageIds: ['torchic', 'combusken', 'blaziken'], nameZh: '火焰鸡进化石', descZh: '火焰鸡携带后可超级进化', price: 1600 },
  { id: 'swampertite', showdownName: 'Swampertite', speciesId: 'swampert', lineageIds: ['mudkip', 'marshtomp', 'swampert'], nameZh: '巨沼怪进化石', descZh: '巨沼怪携带后可超级进化', price: 1500 },
  { id: 'gardevoirite', showdownName: 'Gardevoirite', speciesId: 'gardevoir', lineageIds: ['ralts', 'kirlia', 'gardevoir'], nameZh: '沙奈朵进化石', descZh: '沙奈朵携带后可超级进化', price: 1500 },
  { id: 'galladite', showdownName: 'Galladite', speciesId: 'gallade', lineageIds: ['ralts', 'kirlia', 'gallade'], nameZh: '艾路雷朵进化石', descZh: '艾路雷朵携带后可超级进化', price: 1500 },
  { id: 'lucarionite', showdownName: 'Lucarionite', speciesId: 'lucario', lineageIds: ['riolu', 'lucario'], nameZh: '路卡利欧进化石', descZh: '路卡利欧携带后可超级进化', price: 1600 },
  { id: 'garchompite', showdownName: 'Garchompite', speciesId: 'garchomp', lineageIds: ['gible', 'gabite', 'garchomp'], nameZh: '烈咬陆鲨进化石', descZh: '烈咬陆鲨携带后可超级进化', price: 1600 },
  { id: 'metagrossite', showdownName: 'Metagrossite', speciesId: 'metagross', lineageIds: ['beldum', 'metang', 'metagross'], nameZh: '巨金怪进化石', descZh: '巨金怪携带后可超级进化', price: 1600 },
  { id: 'salamencite', showdownName: 'Salamencite', speciesId: 'salamence', lineageIds: ['bagon', 'shelgon', 'salamence'], nameZh: '暴飞龙进化石', descZh: '暴飞龙携带后可超级进化', price: 1600 },
  { id: 'gengarite', showdownName: 'Gengarite', speciesId: 'gengar', lineageIds: ['gastly', 'haunter', 'gengar'], nameZh: '耿鬼进化石', descZh: '耿鬼携带后可超级进化', price: 1600 },
  { id: 'alakazite', showdownName: 'Alakazite', speciesId: 'alakazam', lineageIds: ['abra', 'kadabra', 'alakazam'], nameZh: '胡地进化石', descZh: '胡地携带后可超级进化', price: 1500 },
  { id: 'scizorite', showdownName: 'Scizorite', speciesId: 'scizor', lineageIds: ['scyther', 'scizor'], nameZh: '巨钳螳螂进化石', descZh: '巨钳螳螂携带后可超级进化', price: 1500 },
  { id: 'tyranitarite', showdownName: 'Tyranitarite', speciesId: 'tyranitar', lineageIds: ['larvitar', 'pupitar', 'tyranitar'], nameZh: '班基拉斯进化石', descZh: '班基拉斯携带后可超级进化', price: 1600 },
  { id: 'gyaradosite', showdownName: 'Gyaradosite', speciesId: 'gyarados', lineageIds: ['magikarp', 'gyarados'], nameZh: '暴鲤龙进化石', descZh: '暴鲤龙携带后可超级进化', price: 1500 },
  { id: 'absolite', showdownName: 'Absolite', speciesId: 'absol', lineageIds: ['absol'], nameZh: '阿勃梭鲁进化石', descZh: '阿勃梭鲁携带后可超级进化', price: 1400 },
  { id: 'mawilite', showdownName: 'Mawilite', speciesId: 'mawile', lineageIds: ['mawile'], nameZh: '大嘴娃进化石', descZh: '大嘴娃携带后可超级进化', price: 1500 },
  { id: 'kangaskhanite', showdownName: 'Kangaskhanite', speciesId: 'kangaskhan', lineageIds: ['kangaskhan'], nameZh: '袋兽进化石', descZh: '袋兽携带后可超级进化', price: 1600 },
  { id: 'aggronite', showdownName: 'Aggronite', speciesId: 'aggron', lineageIds: ['aron', 'lairon', 'aggron'], nameZh: '波士可多拉进化石', descZh: '波士可多拉携带后可超级进化', price: 1500 },
  { id: 'altarianite', showdownName: 'Altarianite', speciesId: 'altaria', lineageIds: ['swablu', 'altaria'], nameZh: '七夕青鸟进化石', descZh: '七夕青鸟携带后可超级进化', price: 1400 },
  { id: 'lopunnite', showdownName: 'Lopunnite', speciesId: 'lopunny', lineageIds: ['buneary', 'lopunny'], nameZh: '长耳兔进化石', descZh: '长耳兔携带后可超级进化', price: 1500 },
  { id: 'sablenite', showdownName: 'Sablenite', speciesId: 'sableye', lineageIds: ['sableye'], nameZh: '勾魂眼进化石', descZh: '勾魂眼携带后可超级进化', price: 1400 },
  { id: 'medichamite', showdownName: 'Medichamite', speciesId: 'medicham', lineageIds: ['meditite', 'medicham'], nameZh: '恰雷姆进化石', descZh: '恰雷姆携带后可超级进化', price: 1500 },
  { id: 'manectite', showdownName: 'Manectite', speciesId: 'manectric', lineageIds: ['electrike', 'manectric'], nameZh: '雷电兽进化石', descZh: '雷电兽携带后可超级进化', price: 1400 },
  { id: 'sharpedonite', showdownName: 'Sharpedonite', speciesId: 'sharpedo', lineageIds: ['carvanha', 'sharpedo'], nameZh: '巨牙鲨进化石', descZh: '巨牙鲨携带后可超级进化', price: 1400 },
  { id: 'cameruptite', showdownName: 'Cameruptite', speciesId: 'camerupt', lineageIds: ['numel', 'camerupt'], nameZh: '喷火驼进化石', descZh: '喷火驼携带后可超级进化', price: 1400 },
  { id: 'banettite', showdownName: 'Banettite', speciesId: 'banette', lineageIds: ['shuppet', 'banette'], nameZh: '诅咒娃娃进化石', descZh: '诅咒娃娃携带后可超级进化', price: 1400 },
  { id: 'pinsirite', showdownName: 'Pinsirite', speciesId: 'pinsir', lineageIds: ['pinsir'], nameZh: '凯罗斯进化石', descZh: '凯罗斯携带后可超级进化', price: 1500 },
  { id: 'heracronite', showdownName: 'Heracronite', speciesId: 'heracross', lineageIds: ['heracross'], nameZh: '赫拉克罗斯进化石', descZh: '赫拉克罗斯携带后可超级进化', price: 1500 },
  { id: 'houndoominite', showdownName: 'Houndoominite', speciesId: 'houndoom', lineageIds: ['houndour', 'houndoom'], nameZh: '黑鲁加进化石', descZh: '黑鲁加携带后可超级进化', price: 1400 },
  { id: 'ampharosite', showdownName: 'Ampharosite', speciesId: 'ampharos', lineageIds: ['mareep', 'flaaffy', 'ampharos'], nameZh: '电龙进化石', descZh: '电龙携带后可超级进化', price: 1400 },
  { id: 'steelixite', showdownName: 'Steelixite', speciesId: 'steelix', lineageIds: ['onix', 'steelix'], nameZh: '大钢蛇进化石', descZh: '大钢蛇携带后可超级进化', price: 1400 },
  { id: 'aerodactylite', showdownName: 'Aerodactylite', speciesId: 'aerodactyl', lineageIds: ['aerodactyl'], nameZh: '化石翼龙进化石', descZh: '化石翼龙携带后可超级进化', price: 1500 },
  { id: 'beedrillite', showdownName: 'Beedrillite', speciesId: 'beedrill', lineageIds: ['weedle', 'kakuna', 'beedrill'], nameZh: '大针蜂进化石', descZh: '大针蜂携带后可超级进化', price: 1400 },
  { id: 'pidgeotite', showdownName: 'Pidgeotite', speciesId: 'pidgeot', lineageIds: ['pidgey', 'pidgeotto', 'pidgeot'], nameZh: '大比鸟进化石', descZh: '大比鸟携带后可超级进化', price: 1400 },
  { id: 'slowbronite', showdownName: 'Slowbronite', speciesId: 'slowbro', lineageIds: ['slowpoke', 'slowbro'], nameZh: '呆壳兽进化石', descZh: '呆壳兽携带后可超级进化', price: 1400 },
  { id: 'abomasite', showdownName: 'Abomasite', speciesId: 'abomasnow', lineageIds: ['snover', 'abomasnow'], nameZh: '暴雪王进化石', descZh: '暴雪王携带后可超级进化', price: 1400 },
  { id: 'glalitite', showdownName: 'Glalitite', speciesId: 'glalie', lineageIds: ['snorunt', 'glalie'], nameZh: '冰鬼护进化石', descZh: '冰鬼护携带后可超级进化', price: 1400 },
  { id: 'audinite', showdownName: 'Audinite', speciesId: 'audino', lineageIds: ['audino'], nameZh: '差不多娃娃进化石', descZh: '差不多娃娃携带后可超级进化', price: 1400 },
  { id: 'diancite', showdownName: 'Diancite', speciesId: 'diancie', lineageIds: ['diancie'], nameZh: '蒂安希进化石', descZh: '蒂安希携带后可超级进化', price: 1800 },
  { id: 'latiasite', showdownName: 'Latiasite', speciesId: 'latias', lineageIds: ['latias'], nameZh: '拉帝亚斯进化石', descZh: '拉帝亚斯携带后可超级进化', price: 1800 },
  { id: 'latiosite', showdownName: 'Latiosite', speciesId: 'latios', lineageIds: ['latios'], nameZh: '拉帝欧斯进化石', descZh: '拉帝欧斯携带后可超级进化', price: 1800 },
  { id: 'mewtwonitex', showdownName: 'Mewtwonite X', speciesId: 'mewtwo', lineageIds: ['mewtwo'], nameZh: '超梦进化石X', descZh: '超梦携带后超级进化为X形态', price: 2000 },
  { id: 'mewtwonitey', showdownName: 'Mewtwonite Y', speciesId: 'mewtwo', lineageIds: ['mewtwo'], nameZh: '超梦进化石Y', descZh: '超梦携带后超级进化为Y形态', price: 2000 },
];

export interface ZCrystalMeta {
  id: string; // Showdown item id, e.g. 'firiumz'
  showdownName: string; // e.g. 'Firium Z'
  type: string; // e.g. 'Fire'
  nameZh: string;
  descZh: string;
  price: number;
}

export const Z_CRYSTALS_CATALOG: ZCrystalMeta[] = [
  { id: 'normaliumz', showdownName: 'Normalium Z', type: 'Normal', nameZh: '一般Z', descZh: '将一般属性招式升级为究极无敌大冲撞', price: 1300 },
  { id: 'firiumz', showdownName: 'Firium Z', type: 'Fire', nameZh: '火Z', descZh: '将火属性招式升级为超强极限爆焰弹', price: 1400 },
  { id: 'wateriumz', showdownName: 'Waterium Z', type: 'Water', nameZh: '水Z', descZh: '将水属性招式升级为超级水流大漩涡', price: 1400 },
  { id: 'grassiumz', showdownName: 'Grassium Z', type: 'Grass', nameZh: '草Z', descZh: '将草属性招式升级为绚烂缤纷花怒放', price: 1400 },
  { id: 'electriumz', showdownName: 'Electrium Z', type: 'Electric', nameZh: '电Z', descZh: '将电属性招式升级为终极伏特狂雷闪', price: 1400 },
  { id: 'iciumz', showdownName: 'Icium Z', type: 'Ice', nameZh: '冰Z', descZh: '将冰属性招式升级为激狂大地万里冰', price: 1400 },
  { id: 'fightiniumz', showdownName: 'Fightinium Z', type: 'Fighting', nameZh: '格斗Z', descZh: '将格斗属性招式升级为全力无双激烈拳', price: 1400 },
  { id: 'poisoniumz', showdownName: 'Poisonium Z', type: 'Poison', nameZh: '毒Z', descZh: '将毒属性招式升级为强酸剧毒灭绝雨', price: 1300 },
  { id: 'groundiumz', showdownName: 'Groundium Z', type: 'Ground', nameZh: '地面Z', descZh: '将地面属性招式升级为地隆啸天大终结', price: 1400 },
  { id: 'flyiniumz', showdownName: 'Flyinium Z', type: 'Flying', nameZh: '飞行Z', descZh: '将飞行属性招式升级为极速俯冲轰烈撞', price: 1400 },
  { id: 'psychiumz', showdownName: 'Psychium Z', type: 'Psychic', nameZh: '超能Z', descZh: '将超能属性招式升级为至高精神破坏波', price: 1400 },
  { id: 'buginiumz', showdownName: 'Buginium Z', type: 'Bug', nameZh: '虫Z', descZh: '将虫属性招式升级为绝对捕食回旋斩', price: 1300 },
  { id: 'rockiumz', showdownName: 'Rockium Z', type: 'Rock', nameZh: '岩石Z', descZh: '将岩石属性招式升级为毁天灭地巨岩坠', price: 1400 },
  { id: 'ghostiumz', showdownName: 'Ghostium Z', type: 'Ghost', nameZh: '幽灵Z', descZh: '将幽灵属性招式升级为无尽暗夜之诱惑', price: 1400 },
  { id: 'dragoniumz', showdownName: 'Dragonium Z', type: 'Dragon', nameZh: '龙Z', descZh: '将龙属性招式升级为究极巨龙震天地', price: 1400 },
  { id: 'darkiniumz', showdownName: 'Darkinium Z', type: 'Dark', nameZh: '恶Z', descZh: '将恶属性招式升级为黑洞吞噬万物灭', price: 1400 },
  { id: 'steeliumz', showdownName: 'Steelium Z', type: 'Steel', nameZh: '钢Z', descZh: '将钢属性招式升级为超绝螺旋连击', price: 1400 },
  { id: 'fairiumz', showdownName: 'Fairium Z', type: 'Fairy', nameZh: '妖精Z', descZh: '将妖精属性招式升级为可爱星星飞天撞', price: 1400 },
];

export interface TeraShardMeta {
  id: string;
  type: string;
  nameZh: string;
  descZh: string;
  price: number;
}

export const TERA_SHARDS_CATALOG: TeraShardMeta[] = [
  { id: 'terashard_normal', type: 'Normal', nameZh: '一般太晶碎块', descZh: '将宝可梦的太晶属性更改为一般', price: 900 },
  { id: 'terashard_fire', type: 'Fire', nameZh: '火太晶碎块', descZh: '将宝可梦的太晶属性更改为火', price: 900 },
  { id: 'terashard_water', type: 'Water', nameZh: '水太晶碎块', descZh: '将宝可梦的太晶属性更改为水', price: 900 },
  { id: 'terashard_grass', type: 'Grass', nameZh: '草太晶碎块', descZh: '将宝可梦的太晶属性更改为草', price: 900 },
  { id: 'terashard_electric', type: 'Electric', nameZh: '电太晶碎块', descZh: '将宝可梦的太晶属性更改为电', price: 900 },
  { id: 'terashard_ice', type: 'Ice', nameZh: '冰太晶碎块', descZh: '将宝可梦的太晶属性更改为冰', price: 900 },
  { id: 'terashard_fighting', type: 'Fighting', nameZh: '格斗太晶碎块', descZh: '将宝可梦的太晶属性更改为格斗', price: 900 },
  { id: 'terashard_poison', type: 'Poison', nameZh: '毒太晶碎块', descZh: '将宝可梦的太晶属性更改为毒', price: 900 },
  { id: 'terashard_ground', type: 'Ground', nameZh: '地面太晶碎块', descZh: '将宝可梦的太晶属性更改为地面', price: 900 },
  { id: 'terashard_flying', type: 'Flying', nameZh: '飞行太晶碎块', descZh: '将宝可梦的太晶属性更改为飞行', price: 900 },
  { id: 'terashard_psychic', type: 'Psychic', nameZh: '超能太晶碎块', descZh: '将宝可梦的太晶属性更改为超能', price: 900 },
  { id: 'terashard_bug', type: 'Bug', nameZh: '虫太晶碎块', descZh: '将宝可梦的太晶属性更改为虫', price: 900 },
  { id: 'terashard_rock', type: 'Rock', nameZh: '岩石太晶碎块', descZh: '将宝可梦的太晶属性更改为岩石', price: 900 },
  { id: 'terashard_ghost', type: 'Ghost', nameZh: '幽灵太晶碎块', descZh: '将宝可梦的太晶属性更改为幽灵', price: 900 },
  { id: 'terashard_dragon', type: 'Dragon', nameZh: '龙太晶碎块', descZh: '将宝可梦的太晶属性更改为龙', price: 900 },
  { id: 'terashard_dark', type: 'Dark', nameZh: '恶太晶碎块', descZh: '将宝可梦的太晶属性更改为恶', price: 900 },
  { id: 'terashard_steel', type: 'Steel', nameZh: '钢太晶碎块', descZh: '将宝可梦的太晶属性更改为钢', price: 900 },
  { id: 'terashard_fairy', type: 'Fairy', nameZh: '妖精太晶碎块', descZh: '将宝可梦的太晶属性更改为妖精', price: 900 },
];

export const GMAX_CAPABLE_SPECIES = new Set<string>([
  'venusaur', 'charizard', 'blastoise', 'butterfree', 'pikachu', 'meowth', 'machamp',
  'gengar', 'kingler', 'lapras', 'eevee', 'snorlax', 'garbodor', 'melmetal',
  'rillaboom', 'cinderace', 'inteleon', 'corviknight', 'orbeetle', 'drednaw',
  'coalossal', 'flapple', 'appletun', 'sandaconda', 'toxtricity', 'centiskorch',
  'hatterene', 'grimmsnarl', 'alcremie', 'copperajah', 'duraludon', 'urshifu',
]);

export interface FrontierPedestalMeta {
  id: 'mega' | 'zmove' | 'dynamax' | 'tera';
  nameZh: string;
  itemNameZh: string;
  descZh: string;
  accentHex: string;
}

export const FRONTIER_PEDESTALS_CATALOG: FrontierPedestalMeta[] = [
  {
    id: 'mega',
    nameZh: '超级进化',
    itemNameZh: '超级环',
    descZh: '启用双方超级进化，休息站上架超级石。',
    accentHex: '#ec4899',
  },
  {
    id: 'zmove',
    nameZh: 'Z 招式',
    itemNameZh: 'Z强力手环',
    descZh: '启用双方 Z 招式，休息站上架 Z 纯晶。',
    accentHex: '#f59e0b',
  },
  {
    id: 'dynamax',
    nameZh: '极巨化',
    itemNameZh: '极巨腕带',
    descZh: '我方可极巨/超极巨化（关键战敌方亦可用），上架极巨汤。',
    accentHex: '#ef4444',
  },
  {
    id: 'tera',
    nameZh: '太晶化',
    itemNameZh: '太晶珠',
    descZh: '每战自动充能太晶化，上架太晶碎块。',
    accentHex: '#06b6d4',
  },
];

export function getMegaStoneForSpecies(speciesId: string): MegaStoneMeta | undefined {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return MEGA_STONES_CATALOG.find((m) => m.speciesId === key);
}

export function getZCrystalForType(type: string): ZCrystalMeta | undefined {
  return Z_CRYSTALS_CATALOG.find((z) => z.type.toLowerCase() === type.toLowerCase());
}

export function getHeldItemMeta(idOrName?: string): HeldItemMeta | undefined {
  if (!idOrName) return undefined;
  const key = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const std = HELD_ITEMS_CATALOG.find((it) => it.id === key);
  if (std) return std;
  const mega = MEGA_STONES_CATALOG.find((m) => m.id === key);
  if (mega) {
    return {
      id: mega.id,
      showdownName: mega.showdownName,
      nameZh: mega.nameZh,
      descZh: mega.descZh,
      price: mega.price,
      tier: 3,
      role: 'offensive',
    };
  }
  const zc = Z_CRYSTALS_CATALOG.find((z) => z.id === key);
  if (zc) {
    return {
      id: zc.id,
      showdownName: zc.showdownName,
      nameZh: zc.nameZh,
      descZh: zc.descZh,
      price: zc.price,
      tier: 2,
      role: 'offensive',
    };
  }
  return undefined;
}

export function getHeldItemZh(idOrName?: string): string {
  if (!idOrName) return '';
  return getHeldItemMeta(idOrName)?.nameZh ?? idOrName;
}
