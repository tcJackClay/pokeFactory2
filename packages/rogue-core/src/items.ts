export interface HeldItemMeta {
  id: string; // Showdown item id, e.g. 'leftovers'
  showdownName: string; // Showdown display name, e.g. 'Leftovers'
  nameZh: string;
  descZh: string;
  price: number;
  role: 'offensive' | 'defensive' | 'speed' | 'berry' | 'utility';
}

export const HELD_ITEMS_CATALOG: HeldItemMeta[] = [
  {
    id: 'leftovers',
    showdownName: 'Leftovers',
    nameZh: '吃剩的东西',
    descZh: '每回合结束回复最大 HP 的 1/16',
    price: 1400,
    role: 'defensive',
  },
  {
    id: 'lifeorb',
    showdownName: 'Life Orb',
    nameZh: '生命宝珠',
    descZh: '招式威力提升 1.3 倍，但每次攻击损耗 1/10 HP',
    price: 1600,
    role: 'offensive',
  },
  {
    id: 'focussash',
    showdownName: 'Focus Sash',
    nameZh: '气势披带',
    descZh: '满血受到致命攻击时必定保留 1 点 HP（每战一次）',
    price: 1400,
    role: 'utility',
  },
  {
    id: 'choiceband',
    showdownName: 'Choice Band',
    nameZh: '讲究头带',
    descZh: '物攻提升 1.5 倍，但只能连续使用同一招式',
    price: 1600,
    role: 'offensive',
  },
  {
    id: 'choicespecs',
    showdownName: 'Choice Specs',
    nameZh: '讲究眼镜',
    descZh: '特攻提升 1.5 倍，但只能连续使用同一招式',
    price: 1600,
    role: 'offensive',
  },
  {
    id: 'choicescarf',
    showdownName: 'Choice Scarf',
    nameZh: '讲究围巾',
    descZh: '速度提升 1.5 倍，但只能连续使用同一招式',
    price: 1600,
    role: 'speed',
  },
  {
    id: 'assaultvest',
    showdownName: 'Assault Vest',
    nameZh: '突击背心',
    descZh: '特防提升 1.5 倍，但无法使出变化招式',
    price: 1500,
    role: 'defensive',
  },
  {
    id: 'eviolite',
    showdownName: 'Eviolite',
    nameZh: '进化奇石',
    descZh: '未最终进化的宝可梦防御与特防提升 1.5 倍',
    price: 1300,
    role: 'defensive',
  },
  {
    id: 'rockyhelmet',
    showdownName: 'Rocky Helmet',
    nameZh: '凸凸头盔',
    descZh: '受到接触类招式攻击时，令对手损失 1/6 最大 HP',
    price: 1300,
    role: 'defensive',
  },
  {
    id: 'expertbelt',
    showdownName: 'Expert Belt',
    nameZh: '达人带',
    descZh: '效果绝佳的招式威力提升 1.2 倍',
    price: 1300,
    role: 'offensive',
  },
  {
    id: 'weaknesspolicy',
    showdownName: 'Weakness Policy',
    nameZh: '弱点保险',
    descZh: '受到效果绝佳攻击时，攻击与特攻各大幅提升 2 级',
    price: 1500,
    role: 'utility',
  },
  {
    id: 'heavydutyboots',
    showdownName: 'Heavy-Duty Boots',
    nameZh: '厚底靴',
    descZh: '免疫隐形岩、撒菱、毒菱等场地陷阱效果',
    price: 1200,
    role: 'utility',
  },
  {
    id: 'sitrusberry',
    showdownName: 'Sitrus Berry',
    nameZh: '文柚果',
    descZh: 'HP 降至一半以下时自动食用并回复 1/4 最大 HP',
    price: 900,
    role: 'berry',
  },
  {
    id: 'lumberry',
    showdownName: 'Lum Berry',
    nameZh: '木子果',
    descZh: '陷入异常状态或混乱时自动解除（每战一次）',
    price: 900,
    role: 'berry',
  },
  {
    id: 'blacksludge',
    showdownName: 'Black Sludge',
    nameZh: '黑色污泥',
    descZh: '毒属性宝可梦每回合回复 1/16 HP',
    price: 1100,
    role: 'defensive',
  },
  {
    id: 'airballoon',
    showdownName: 'Air Balloon',
    nameZh: '气球',
    descZh: '免疫地面属性招式，受到攻击后破裂',
    price: 1100,
    role: 'utility',
  },
];

export interface TmCatalogEntry {
  moveId: string;
  nameZh: string;
  type: string;
  power: number;
  descZh: string;
  price: number;
}

export const TM_CATALOG: TmCatalogEntry[] = [
  { moveId: 'earthquake', nameZh: '地震', type: 'Ground', power: 100, descZh: '高威力地面系群体物攻', price: 1400 },
  { moveId: 'thunderbolt', nameZh: '十万伏特', type: 'Electric', power: 90, descZh: '稳定电系特攻，附带麻痹概率', price: 1200 },
  { moveId: 'icebeam', nameZh: '冰冻光束', type: 'Ice', power: 90, descZh: '稳定冰系特攻，克制龙/飞/地/草', price: 1200 },
  { moveId: 'flamethrower', nameZh: '喷射火焰', type: 'Fire', power: 90, descZh: '稳定火系特攻，附带灼伤概率', price: 1200 },
  { moveId: 'surf', nameZh: '冲浪', type: 'Water', power: 90, descZh: '稳定水系范围特攻', price: 1200 },
  { moveId: 'shadowball', nameZh: '暗影球', type: 'Ghost', power: 80, descZh: '幽灵系特攻，有概率降特防', price: 1100 },
  { moveId: 'psychic', nameZh: '精神强念', type: 'Psychic', power: 90, descZh: '超能系特攻，有概率降特防', price: 1200 },
  { moveId: 'energyball', nameZh: '能量球', type: 'Grass', power: 90, descZh: '草系特攻，有概率降特防', price: 1100 },
  { moveId: 'sludgebomb', nameZh: '污泥炸弹', type: 'Poison', power: 90, descZh: '毒系特攻，30% 概率令对手中毒', price: 1100 },
  { moveId: 'darkpulse', nameZh: '恶之波动', type: 'Dark', power: 80, descZh: '恶系特攻，20% 概率令对手畏缩', price: 1100 },
  { moveId: 'dazzlinggleam', nameZh: '魔法闪耀', type: 'Fairy', power: 80, descZh: '妖精系双打群体特攻', price: 1200 },
  { moveId: 'closecombat', nameZh: '近身战', type: 'Fighting', power: 120, descZh: '超高威力格斗物攻，降双防', price: 1500 },
  { moveId: 'rockslide', nameZh: '岩崩', type: 'Rock', power: 75, descZh: '岩石系范围物攻，30% 畏缩', price: 1100 },
  { moveId: 'ironhead', nameZh: '铁头', type: 'Steel', power: 80, descZh: '钢系物攻，30% 畏缩', price: 1100 },
  { moveId: 'dragonclaw', nameZh: '龙爪', type: 'Dragon', power: 80, descZh: '稳定高命中龙系物攻', price: 1100 },
  { moveId: 'uturn', nameZh: '急速折返', type: 'Bug', power: 70, descZh: '攻击后立即换人轮转', price: 1200 },
  { moveId: 'protect', nameZh: '守住', type: 'Normal', power: 0, descZh: '本回合完全防住对手攻击（双打神技）', price: 900 },
  { moveId: 'swordsdance', nameZh: '剑舞', type: 'Normal', power: 0, descZh: '攻击大幅提升 2 级', price: 1300 },
  { moveId: 'calmmind', nameZh: '冥想', type: 'Psychic', power: 0, descZh: '特攻与特防各提升 1 级', price: 1300 },
  { moveId: 'stealthrock', nameZh: '隐形岩', type: 'Rock', power: 0, descZh: '在对手场地撒下尖锐岩石陷阱', price: 1100 },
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

export function getHeldItemMeta(idOrName?: string): HeldItemMeta | undefined {
  if (!idOrName) return undefined;
  const key = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return HELD_ITEMS_CATALOG.find((it) => it.id === key);
}

export function getHeldItemZh(idOrName?: string): string {
  if (!idOrName) return '';
  return getHeldItemMeta(idOrName)?.nameZh ?? idOrName;
}
