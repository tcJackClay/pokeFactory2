import zhDictRaw from '../data/zh_dict.json' with { type: 'json' };

interface ZhDictData {
  species: Record<string, string>;
  moves: Record<string, string>;
  moveDescriptions: Record<string, string>;
  abilities?: Record<string, string>;
  abilityDescriptions?: Record<string, string>;
}

const zhDict = zhDictRaw as ZhDictData;

export const TYPE_ZH: Record<string, string> = {
  Normal: '一般',
  Fire: '火',
  Water: '水',
  Grass: '草',
  Electric: '电',
  Ice: '冰',
  Fighting: '格斗',
  Poison: '毒',
  Ground: '地面',
  Flying: '飞行',
  Psychic: '超能',
  Bug: '虫',
  Rock: '岩石',
  Ghost: '幽灵',
  Dragon: '龙',
  Dark: '恶',
  Steel: '钢',
  Fairy: '妖精',
  Stellar: '星晶',
};

export const CATEGORY_ZH: Record<string, string> = {
  Physical: '物理',
  Special: '特殊',
  Status: '变化',
};

export const WEATHER_ZH: Record<string, string> = {
  sunnyday: '大晴天',
  desolateland: '大日照',
  raindance: '下雨',
  primordialsea: '大雨',
  sandstorm: '沙暴',
  hail: '冰雹',
  snow: '下雪',
  deltastream: '乱流',
};

export const TERRAIN_ZH: Record<string, string> = {
  electricterrain: '电气场地',
  grassyterrain: '青草场地',
  psychicterrain: '精神场地',
  mistyterrain: '薄雾场地',
};

export const BOOST_STAT_ZH: Record<string, string> = {
  atk: '攻',
  def: '防',
  spa: '特攻',
  spd: '特防',
  spe: '速',
  accuracy: '命中',
  evasion: '闪避',
};

export const NATURE_ZH: Record<string, string> = {
  hardy: '勤奋',
  lonely: '怕寂寞',
  brave: '勇敢',
  adamant: '固执',
  naughty: '顽皮',
  bold: '大胆',
  docile: '坦率',
  relaxed: '悠闲',
  impish: '淘气',
  lax: '乐天',
  timid: '胆小',
  hasty: '急躁',
  serious: '认真',
  jolly: '爽朗',
  naive: '天真',
  modest: '内敛',
  mild: '慢吞吞',
  quiet: '冷静',
  bashful: '害羞',
  rash: '马虎',
  calm: '温和',
  gentle: '温顺',
  sassy: '自大',
  careful: '慎重',
  quirky: '浮躁',
};

function normId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function getTypeZh(type: string): string {
  return TYPE_ZH[type] ?? type;
}

export function getCategoryZh(category: string): string {
  return CATEGORY_ZH[category] ?? category;
}

export function getWeatherZh(weatherId: string): string {
  return WEATHER_ZH[normId(weatherId)] ?? weatherId;
}

export function getTerrainZh(terrainId: string): string {
  return TERRAIN_ZH[normId(terrainId)] ?? terrainId;
}

export function getSpeciesZh(speciesIdOrName: string, fallback?: string): string {
  const key = normId(speciesIdOrName);

  // Explicit form suffixes with clear Chinese labels so regional/mega/legendary forms are visually distinct
  // (applied whenever zhDict lacks a distinct form-specific label, e.g. GBA headers storing "快龙" for dragonitemega)
  const suffixLabels: Array<[string, string, 'prefix' | 'suffix']> = [
    ['megax', '超级', 'prefix'],
    ['megay', '超级', 'prefix'],
    ['mega', '超级', 'prefix'],
    ['primal', '原始', 'prefix'],
    ['gmax', '超极巨', 'prefix'],
    ['alola', '阿罗拉·', 'prefix'],
    ['galar', '伽勒尔·', 'prefix'],
    ['hisui', '洗翠·', 'prefix'],
    ['paldeacombat', '帕底亚斗战·', 'prefix'],
    ['paldeablaze', '帕底亚火炽·', 'prefix'],
    ['paldeaaqua', '帕底亚水澜·', 'prefix'],
    ['paldea', '帕底亚·', 'prefix'],
    ['origin', '·起源', 'suffix'],
    ['therian', '·灵兽', 'suffix'],
    ['unbound', '·解放', 'suffix'],
    ['crowned', '·王形态', 'suffix'],
    ['rapidstrike', '·连击流', 'suffix'],
    ['ice', '·骑白马', 'suffix'],
    ['shadow', '·骑黑马', 'suffix'],
    ['black', '·暗黑', 'suffix'],
    ['white', '·焰白', 'suffix'],
    ['duskmane', '·黄昏之鬃', 'suffix'],
    ['dawnwings', '·拂晓之翼', 'suffix'],
    ['ultra', '·究极', 'suffix'],
    ['bloodmoon', '·赫月', 'suffix'],
    ['wellspring', '·水井面具', 'suffix'],
    ['hearthflame', '·火灶面具', 'suffix'],
    ['cornerstone', '·础石面具', 'suffix'],
    ['stellar', '·星晶', 'suffix'],
    ['terastal', '·太晶', 'suffix'],
    ['resolute', '·觉悟', 'suffix'],
    ['10', '·10%', 'suffix'],
    ['complete', '·完全体', 'suffix'],
    ['midnight', '·黑夜', 'suffix'],
    ['dusk', '·黄昏', 'suffix'],
    ['lowkey', '·低调', 'suffix'],
    ['heat', '·加热', 'suffix'],
    ['wash', '·清洗', 'suffix'],
    ['frost', '·结冰', 'suffix'],
    ['fan', '·旋转', 'suffix'],
    ['mow', '·切割', 'suffix'],
    ['sky', '·天空', 'suffix'],
    ['attack', '·攻击', 'suffix'],
    ['defense', '·防御', 'suffix'],
    ['speed', '·速度', 'suffix'],
    ['pompom', '·啪滋', 'suffix'],
    ['pau', '·呼拉', 'suffix'],
    ['sensu', '·轻盈', 'suffix'],
    ['sandy', '·砂土', 'suffix'],
    ['trash', '·垃圾', 'suffix'],
    ['bluestriped', '·蓝条纹', 'suffix'],
    ['whitestriped', '·白条纹', 'suffix'],
    ['f', '♀', 'suffix'],
  ];

  const exactZh = zhDict.species[key];
  for (const [suffix, label, pos] of suffixLabels) {
    if (key.endsWith(suffix) && key.length > suffix.length) {
      const base = key.slice(0, -suffix.length);
      const baseZh = zhDict.species[base];
      if (baseZh && (!exactZh || exactZh === baseZh)) {
        if (suffix === 'megax') return `超级${baseZh}X`;
        if (suffix === 'megay') return `超级${baseZh}Y`;
        return pos === 'prefix' ? `${label}${baseZh}` : `${baseZh}${label}`;
      }
    }
  }
  if (exactZh) return exactZh;
  return fallback ?? speciesIdOrName;
}

const SPECIAL_GIMMICK_MOVE_ZH: Record<string, string> = {
  // 18 Generic Type Z-Moves
  breakneckblitz: '究极无敌大冲撞',
  alloutpummeling: '全力无双激烈拳',
  supersonicskystrike: '极速俯冲轰烈撞',
  aciddownpour: '强酸剧毒灭绝雨',
  tectonicrage: '地隆啸天大终结',
  continentalcrush: '毁天灭地巨岩坠',
  savagespinout: '绝对捕食回旋斩',
  neverendingnightmare: '无尽暗夜之诱惑',
  corkscrewcrash: '超绝螺旋连击',
  infernooverdrive: '超强极限爆焰弹',
  hydrovortex: '超级水流大漩涡',
  bloomdoom: '绚烂缤纷花怒放',
  gigavolthavoc: '终极伏特狂雷闪',
  shatteredpsyche: '至高精神破坏波',
  subzeroslammer: '激狂大地万里冰',
  devastatingdrake: '究极巨龙震天地',
  blackholeeclipse: '黑洞吞噬万物灭',
  twinkletackle: '可爱星星飞天撞',
  // Signature Z-Moves
  catastropika: '皮卡皮卡必杀击',
  '10000000voltthunderbolt': '千万伏特',
  stokedsparksurfer: '驾雷驭电戏冲浪',
  sinisterarrowraid: '遮天蔽日暗影箭',
  maliciousmoonsault: '极恶飞跃粉碎击',
  oceanicoperetta: '海神庄严交响乐',
  pulverizingpancake: '认真起来大爆击',
  extremeevoboost: '九彩升华齐聚顶',
  genesissupernova: '起源超新星大爆炸',
  soulstealing7starstrike: '七星夺魂腿',
  splinteredstormshards: '狼啸石牙飓风暴',
  clangoroussoulblaze: '炽魂热舞烈音爆',
  lightthatburnsthesky: '焚天灭世炽光爆',
  menacingmoonrazemaelstrom: '月华飞溅落灵袭',
  searingsunrazesmash: '日光回旋下苍穹',
  letsnuggleforever: '亲密无间大乱揍',
  guardianofalola: '巨人卫士·阿罗拉',
  // 18 Generic Max Moves + Max Guard
  maxstrike: '极巨攻击',
  maxknuckle: '极巨拳斗',
  maxairstream: '极巨飞冲',
  maxooze: '极巨酸毒',
  maxquake: '极巨大地',
  maxrockfall: '极巨岩石',
  maxflutterby: '极巨虫蛊',
  maxphantasm: '极巨幽魂',
  maxsteelspike: '极巨钢铁',
  maxflare: '极巨火爆',
  maxgeyser: '极巨水流',
  maxovergrowth: '极巨草原',
  maxlightning: '极巨闪电',
  maxmindstorm: '极巨超能',
  maxhailstorm: '极巨寒冰',
  maxwyrmwind: '极巨龙骑',
  maxdarkness: '极巨恶霸',
  maxstarfall: '极巨妖精',
  maxguard: '极巨防壁',
};

export function getMoveZh(moveIdOrName: string, fallback?: string): string {
  const key = normId(moveIdOrName);
  return zhDict.moves[key] ?? SPECIAL_GIMMICK_MOVE_ZH[key] ?? fallback ?? moveIdOrName;
}

export function getMoveDescZh(moveIdOrName: string, fallback?: string): string {
  const key = normId(moveIdOrName);
  return zhDict.moveDescriptions[key] ?? fallback ?? '';
}

export function getAbilityZh(abilityIdOrName: string, fallback?: string): string {
  const key = normId(abilityIdOrName);
  return zhDict.abilities?.[key] ?? fallback ?? abilityIdOrName;
}

export function getAbilityDescZh(abilityIdOrName: string, fallback?: string): string {
  const key = normId(abilityIdOrName);
  return zhDict.abilityDescriptions?.[key] ?? fallback ?? '';
}

export function getNatureZh(nature?: string): string {
  if (!nature) return '';
  return NATURE_ZH[normId(nature)] ?? nature;
}

export function getPokemonCryUrl(speciesId: string): string {
  return `https://play.pokemonshowdown.com/audio/cries/${normId(speciesId)}.mp3`;
}
