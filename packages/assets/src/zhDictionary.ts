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
  snowscape: '下雪',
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

const PLATE_MEMORY_TYPE_ZH: Record<string, string> = {
  bug: '虫',
  dark: '恶',
  dragon: '龙',
  electric: '电',
  fairy: '妖精',
  fighting: '格斗',
  fire: '火',
  flying: '飞行',
  ghost: '幽灵',
  grass: '草',
  ground: '地面',
  ice: '冰',
  poison: '毒',
  psychic: '超能',
  rock: '岩石',
  steel: '钢',
  water: '水',
};

const COMPACT_EXACT_SPECIES_ZH: Record<string, string> = {
  necrozmaduskmane: '黄昏之鬃',
  necrozmadawnwings: '拂晓之翼',
  necrozmaultra: '究极奈克洛兹玛',
  zaciancrowned: '剑之王苍响',
  zamazentacrowned: '盾之王藏玛然特',
  calyrexice: '白马蕾冠王',
  calyrexshadow: '黑马蕾冠王',
  urshifurapidstrike: '连击武道熊师',
  urshifurapidstrikegmax: '超极巨连击武道熊师',
  toxtricitylowkeygmax: '超极巨低调颤弦蝾螈',
  taurospaldeacombat: '斗战肯泰罗',
  taurospaldeablaze: '火炽肯泰罗',
  taurospaldeaaqua: '水澜肯泰罗',
  ogerponwellspring: '厄诡椪·水井',
  ogerponhearthflame: '厄诡椪·火灶',
  ogerponcornerstone: '厄诡椪·础石',
  ogerpontealtera: '厄诡椪·碧草太晶',
  ogerponwellspringtera: '厄诡椪·水井太晶',
  ogerponhearthflametera: '厄诡椪·火灶太晶',
  ogerponcornerstonetera: '厄诡椪·础石太晶',
  zygardecomplete: '完全基格尔德',
  zygarde10: '10%基格尔德',
  kyuremblack: '暗黑酋雷姆',
  kyuremwhite: '焰白酋雷姆',
  ursalunabloodmoon: '赫月月月熊',
  hoopaunbound: '解放胡帕',
  keldeoresolute: '觉悟凯路迪欧',
  giratinaorigin: '起源骑拉帝纳',
  dialgaorigin: '起源帝牙卢卡',
  palkiaorigin: '起源帕路奇亚',
  landorustherian: '灵兽土地云',
  tornadustherian: '灵兽龙卷云',
  thundurustherian: '灵兽雷电云',
  enamorustherian: '灵兽眷恋云',
  lycanrocdusk: '黄昏鬃岩狼人',
  lycanrocmidnight: '黑夜鬃岩狼人',
  rockruffdusk: '黄昏岩狗狗',
  rotomheat: '加热洛托姆',
  rotomwash: '清洗洛托姆',
  rotomfrost: '结冰洛托姆',
  rotomfan: '旋转洛托姆',
  rotommow: '切割洛托姆',
  shayminsky: '天空谢米',
  floetteeternal: '永恒花叶蒂',
  magearnaoriginal: '玛机雅娜·500年前',
  magearnaoriginalmega: '超级玛机雅娜·500年前',
  absolmegaz: '超级阿勃梭鲁Z',
  garchompmegaz: '超级烈咬陆鲨Z',
  lucariomegaz: '超级路卡利欧Z',
  meowsticmmega: '超级超能妙喵♂',
  meowsticfmega: '超级超能妙喵♀',
  tatsugiricurlymega: '超级米立龙·上弓',
  tatsugiridroopymega: '超级米立龙·下垂',
  tatsugiristretchymega: '超级米立龙·平挺',
  // Genesect Drives
  genesectdouse: '盖诺赛克特·水流',
  genesectshock: '盖诺赛克特·闪电',
  genesectburn: '盖诺赛克特·火焰',
  genesectchill: '盖诺赛克特·冰冻',
  // Battle & Functional Alternate Forms
  castformsunny: '飘浮泡泡·太阳',
  castformrainy: '飘浮泡泡·雨水',
  castformsnowy: '飘浮泡泡·雪云',
  cherrimsunshine: '樱花儿·晴天',
  darmanitanzen: '达摩狒狒·达摩',
  darmanitangalarzen: '伽勒尔达摩狒狒·达摩',
  meloettapirouette: '美洛耶塔·舞步',
  greninjabond: '甲贺忍蛙·牵绊',
  greninjaash: '小智版甲贺忍蛙',
  aegislashblade: '坚盾剑怪·刀剑',
  pumpkaboosmall: '南瓜精·小尺寸',
  pumpkaboolarge: '南瓜精·大尺寸',
  pumpkaboosuper: '南瓜精·特大',
  gourgeistsmall: '南瓜怪人·小尺寸',
  gourgeistlarge: '南瓜怪人·大尺寸',
  gourgeistsuper: '南瓜怪人·特大',
  wishiwashischool: '弱丁鱼·鱼群',
  miniormeteor: '小陨星·流星',
  miniororange: '小陨星·橙核',
  minioryellow: '小陨星·黄核',
  miniorgreen: '小陨星·绿核',
  miniorblue: '小陨星·浅蓝核',
  miniorindigo: '小陨星·蓝核',
  miniorviolet: '小陨星·紫核',
  mimikyubusted: '谜拟丘·现形',
  cramorantgulping: '古月鸟·一口吞',
  cramorantgorging: '古月鸟·大口吞',
  eiscuenoice: '冰砌鹅·解冻',
  morpekohangry: '莫鲁贝可·空腹',
  eternatuseternamax: '无极巨化无极汰那',
  zarudedada: '阿爸萨戮德',
  mausholdfour: '一家鼠·四只',
  squawkabillyblue: '怒鹦哥·蓝羽',
  squawkabillyyellow: '怒鹦哥·黄羽',
  squawkabillywhite: '怒鹦哥·白羽',
  palafinhero: '海豚侠·全能',
  tatsugiridroopy: '米立龙·下垂',
  tatsugiristretchy: '米立龙·平挺',
  dudunsparcethreesegment: '土龙节节·三节',
  gimmighoulroaming: '索财灵·徒步',
  sinistchamasterpiece: '来悲粗茶·杰作',
  // Pikachu, Pichu & Eevee Special Forms
  pikachucosplay: '换装皮卡丘',
  pikachurockstar: '摇滚皮卡丘',
  pikachubelle: '贵妇皮卡丘',
  pikachupopstar: '偶像皮卡丘',
  pikachuphd: '博士皮卡丘',
  pikachulibre: '面罩摔角手皮卡丘',
  pikachuoriginal: '初始帽皮卡丘',
  pikachuhoenn: '丰缘帽皮卡丘',
  pikachusinnoh: '神奥帽皮卡丘',
  pikachuunova: '合众帽皮卡丘',
  pikachukalos: '卡洛斯帽皮卡丘',
  pikachualola: '阿罗拉帽皮卡丘',
  pikachupartner: '搭档帽皮卡丘',
  pikachustarter: '搭档皮卡丘',
  pikachuworld: '世界帽皮卡丘',
  pichuspikyeared: '刺刺耳皮丘',
  eeveestarter: '搭档伊布',
  // Alola Totem Forms
  raticatealolatotem: '霸主阿罗拉拉达',
  marowakalolatotem: '霸主阿罗拉嘎啦嘎啦',
  gumshoostotem: '霸主猫鼬探长',
  vikavolttotem: '霸主锹农炮虫',
  ribombeetotem: '霸主蝶结萌虻',
  araquanidtotem: '霸主滴蛛霸',
  lurantistotem: '霸主兰螳花',
  salazzletotem: '霸主焰后蜥',
  togedemarutotem: '霸主托戈德玛尔',
  mimikyutotem: '霸主谜拟丘',
  mimikyubustedtotem: '霸主谜拟丘·现形',
  kommoototem: '霸主杖尾鳞甲龙',
  // Cosmetic Forms (Shellos/Gastrodon, Deerling/Sawsbuck, Burmy, Vivillon, Alcremie)
  shelloseast: '无壳海兔·东海',
  gastrodoneast: '海兔兽·东海',
  deerlingsummer: '四季鹿·夏',
  deerlingautumn: '四季鹿·秋',
  deerlingwinter: '四季鹿·冬',
  sawsbucksummer: '萌芽鹿·夏',
  sawsbuckautumn: '萌芽鹿·秋',
  sawsbuckwinter: '萌芽鹿·冬',
  burmysandy: '结草儿·砂土',
  burmytrash: '结草儿·垃圾',
  vivillonicysnow: '彩粉蝶·冰雪',
  vivillonpolar: '彩粉蝶·雪国',
  vivillontundra: '彩粉蝶·雪原',
  vivilloncontinental: '彩粉蝶·大陆',
  vivillongarden: '彩粉蝶·庭园',
  vivillonelegant: '彩粉蝶·高雅',
  vivillonmodern: '彩粉蝶·摩登',
  vivillonmarine: '彩粉蝶·大海',
  vivillonarchipelago: '彩粉蝶·群岛',
  vivillonhighplains: '彩粉蝶·荒野',
  vivillonsandstorm: '彩粉蝶·沙尘',
  vivillonriver: '彩粉蝶·大河',
  vivillonmonsoon: '彩粉蝶·骤雨',
  vivillonsavanna: '彩粉蝶·热带草原',
  vivillonsun: '彩粉蝶·太阳',
  vivillonocean: '彩粉蝶·大洋',
  vivillonjungle: '彩粉蝶·热带雨林',
  vivillonfancy: '彩粉蝶·幻彩',
  vivillonpokeball: '彩粉蝶·球球',
  alcremierubycream: '霜奶仙·奶香红钻',
  alcremiematchacream: '霜奶仙·奶香抹茶',
  alcremiemintcream: '霜奶仙·奶香薄荷',
  alcremielemoncream: '霜奶仙·奶香柠檬',
  alcremiesaltedcream: '霜奶仙·奶香雪盐',
  alcremierubyswirl: '霜奶仙·红钻综合',
  alcremiecaramelswirl: '霜奶仙·焦糖综合',
  alcremierainbowswirl: '霜奶仙·三色综合',
};

export function getSpeciesZh(speciesIdOrName: string, fallback?: string): string {
  const key = normId(speciesIdOrName);
  if (COMPACT_EXACT_SPECIES_ZH[key]) {
    return COMPACT_EXACT_SPECIES_ZH[key];
  }
  if (key.startsWith('arceus') && key.length > 6) {
    const typeZh = PLATE_MEMORY_TYPE_ZH[key.slice(6)];
    if (typeZh) return `阿尔宙斯·${typeZh}`;
  }
  if (key.startsWith('silvally') && key.length > 8) {
    const typeZh = PLATE_MEMORY_TYPE_ZH[key.slice(8)];
    if (typeZh) return `银伴战兽·${typeZh}`;
  }

  // Explicit form suffixes with concise, authentic Chinese labels (species-specific suffixes live in COMPACT_EXACT_SPECIES_ZH to avoid collisions)
  const suffixLabels: Array<[string, string, 'prefix' | 'suffix']> = [
    ['megax', '超级', 'prefix'],
    ['megay', '超级', 'prefix'],
    ['megaz', '超级', 'prefix'],
    ['mega', '超级', 'prefix'],
    ['primal', '原始', 'prefix'],
    ['gmax', '超极巨', 'prefix'],
    ['alola', '阿罗拉', 'prefix'],
    ['galar', '伽勒尔', 'prefix'],
    ['hisui', '洗翠', 'prefix'],
    ['paldeacombat', '斗战', 'prefix'],
    ['paldeablaze', '火炽', 'prefix'],
    ['paldeaaqua', '水澜', 'prefix'],
    ['paldea', '帕底亚', 'prefix'],
    ['origin', '起源', 'prefix'],
    ['therian', '灵兽', 'prefix'],
    ['unbound', '解放', 'prefix'],
    ['crowned', '王', 'prefix'],
    ['rapidstrike', '连击', 'prefix'],
    ['duskmane', '黄昏', 'prefix'],
    ['dawnwings', '拂晓', 'prefix'],
    ['ultra', '究极', 'prefix'],
    ['bloodmoon', '赫月', 'prefix'],
    ['wellspring', '·水井', 'suffix'],
    ['hearthflame', '·火灶', 'suffix'],
    ['cornerstone', '·础石', 'suffix'],
    ['stellar', '星晶', 'prefix'],
    ['terastal', '太晶', 'prefix'],
    ['resolute', '觉悟', 'prefix'],
    ['10', '10%', 'prefix'],
    ['complete', '完全', 'prefix'],
    ['lowkey', '低调', 'prefix'],
    ['attack', '·攻击', 'suffix'],
    ['defense', '·防御', 'suffix'],
    ['speed', '·速度', 'suffix'],
    ['pompom', '·啪滋', 'suffix'],
    ['pau', '·呼拉', 'suffix'],
    ['sensu', '·轻盈', 'suffix'],
    ['sandy', '·砂土', 'suffix'],
    ['trash', '·垃圾', 'suffix'],
    ['bluestriped', '·蓝纹', 'suffix'],
    ['whitestriped', '·白纹', 'suffix'],
    ['antique', '·真品', 'suffix'],
    ['artisan', '·杰作', 'suffix'],
    ['masterpiece', '·杰作', 'suffix'],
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
        if (suffix === 'megaz') return `超级${baseZh}Z`;
        return pos === 'prefix' ? `${label}${baseZh}` : `${baseZh}${label}`;
      }
    }
  }
  if (exactZh) return exactZh;
  return fallback ?? speciesIdOrName;
}

/**
 * Compact display name for tight Battle HUD plates where Mega / Dynamax / Primal icons
 * are already rendered beside the name, avoiding double labels like "[DNA] 超级巨钳螳螂".
 */
export function getBattleSpeciesZh(
  speciesIdOrName: string,
  fallback?: string,
  opts?: { hideMegaPrefix?: boolean; hideGmaxPrefix?: boolean }
): string {
  let label = getSpeciesZh(speciesIdOrName, fallback);
  if (opts?.hideMegaPrefix && label.startsWith('超级') && label.length > 2) {
    label = label.slice(2);
  }
  if (opts?.hideGmaxPrefix && label.startsWith('超极巨') && label.length > 3) {
    label = label.slice(3);
  }
  return label;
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
  letssnuggleforever: '亲密无间大乱揍',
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

const ITEM_ZH: Record<string, string> = {
  // Core competitive held items
  leftovers: '吃剩的东西',
  lifeorb: '生命宝珠',
  focussash: '气势披带',
  focusband: '气势头带',
  choiceband: '讲究头带',
  choicespecs: '讲究眼镜',
  choicescarf: '讲究围巾',
  assaultvest: '突击背心',
  eviolite: '进化奇石',
  rockyhelmet: '凸凸头盔',
  expertbelt: '达人带',
  weaknesspolicy: '弱点保险',
  heavydutyboots: '厚底靴',
  safetygoggles: '防尘护目镜',
  shellbell: '贝壳之铃',
  widelens: '广角镜',
  zoomlens: '对焦镜',
  scopelens: '焦点镜',
  quickclaw: '先制之爪',
  blacksludge: '黑色污泥',
  airballoon: '气球',
  muscleband: '力量头带',
  wiseglasses: '博识眼镜',
  whiteherb: '白色香草',
  powerherb: '强力香草',
  mentalherb: '心灵香草',
  mirrorherb: '模仿香草',
  flameorb: '火焰宝珠',
  toxicorb: '剧毒宝珠',
  throatspray: '爽喉喷雾',
  boosterenergy: '驱劲能量',
  brightpowder: '光粉',
  lightclay: '光之黏土',
  terrainextender: '大地膜',
  damprock: '潮湿岩石',
  heatrock: '炽热岩石',
  smoothrock: '沙沙岩石',
  icyrock: '冰冷岩石',
  protectivepads: '部位护具',
  punchingglove: '拳击手套',
  redcard: '红牌',
  ejectbutton: '逃脱按键',
  ejectpack: '避难背包',
  shedshell: '美丽空壳',
  bigroot: '大根茎',
  metronome: '节拍器',
  normalgem: '一般宝石',
  blunderpolicy: '打空保险',
  roomservice: '客房服务',
  abilityshield: '特性护具',
  adrenalineorb: '胆怯球',
  loadeddice: '机变骰子',
  clearamulet: '清净坠饰',
  covertcloak: '密探斗篷',
  amuletcoin: '护符金币',
  luckyegg: '幸运蛋',
  machobrace: '强制锻炼器',
  soothebell: '安抚之铃',
  destinyknot: '红线',
  gripclaw: '紧缠钩爪',
  bindingband: '紧绑束带',
  floatstone: '轻石',
  snowball: '雪球',
  luminousmoss: '光苔',
  absorbBulb: '球根',
  absorbbulb: '球根',
  cellbattery: '充电电池',
  utilityumbrella: '万能伞',
  // Type-boosting items
  charcoal: '木炭',
  mysticwater: '神秘水滴',
  miracleseed: '奇迹种子',
  magnet: '磁铁',
  nevermeltice: '不融冰',
  blackbelt: '黑带',
  poisonbarb: '毒针',
  softsand: '柔软沙子',
  sharpbeak: '锐利鸟嘴',
  twistedspoon: '弯曲的汤匙',
  silverpowder: '银粉',
  hardstone: '硬石头',
  spelltag: '诅咒之符',
  dragonfang: '龙之牙',
  blackglasses: '黑色眼镜',
  metalcoat: '金属膜',
  silkscarf: '丝绸围巾',
  fairyfeather: '妖精之羽',
  // Species & form-specific held items
  lightball: '电气球',
  thickclub: '粗骨头',
  leek: '大葱',
  stick: '大葱',
  deepseatooth: '深海之牙',
  deepseascale: '深海鳞片',
  souldew: '心之水滴',
  rustedsword: '腐朽的剑',
  rustedshield: '腐朽的盾',
  redorb: '朱红色宝珠',
  blueorb: '靛蓝色宝珠',
  griseousorb: '白金宝珠',
  griseouscore: '大白金宝珠',
  adamantorb: '金刚宝珠',
  adamantcrystal: '大金刚宝珠',
  lustrousorb: '白玉宝珠',
  lustrousglobe: '大白玉宝珠',
  wellspringmask: '水井面具',
  hearthflamemask: '火灶面具',
  cornerstonemask: '础石面具',
  // Terrain Seeds
  electricseed: '电气种子',
  grassyseed: '青草种子',
  psychicseed: '精神种子',
  mistyseed: '薄雾种子',
  // 17 Arceus Plates
  flameplate: '火球石板',
  splashplate: '水滴石板',
  meadowplate: '碧绿石板',
  zapplate: '雷电石板',
  icicleplate: '冰柱石板',
  fistplate: '拳头石板',
  toxicplate: '剧毒石板',
  earthplate: '大地石板',
  skyplate: '蓝天石板',
  mindplate: '神奇石板',
  insectplate: '玉虫石板',
  stoneplate: '岩石石板',
  spookyplate: '妖怪石板',
  dracoplate: '龙之石板',
  dreadplate: '恶颜石板',
  ironplate: '钢铁石板',
  pixieplate: '妖精石板',
  // 17 Silvally Memories
  firememory: '火存储碟',
  watermemory: '水存储碟',
  grassmemory: '草存储碟',
  electricmemory: '电存储碟',
  icememory: '冰存储碟',
  fightingmemory: '格斗存储碟',
  poisonmemory: '毒存储碟',
  groundmemory: '地面存储碟',
  flyingmemory: '飞行存储碟',
  psychicmemory: '超能力存储碟',
  bugmemory: '虫存储碟',
  rockmemory: '岩石存储碟',
  ghostmemory: '幽灵存储碟',
  dragonmemory: '龙存储碟',
  darkmemory: '恶存储碟',
  steelmemory: '钢存储碟',
  fairymemory: '妖精存储碟',
  // 4 Genesect Drives
  burndrive: '火焰卡带',
  dousedrive: '水流卡带',
  shockdrive: '闪电卡带',
  chilldrive: '冰冻卡带',
  // 16 Species-Specific Z-Crystals
  pikaniumz: '皮卡丘Z',
  pikashuniumz: '智皮卡Z',
  aloraichiumz: '阿罗雷Z',
  eeviumz: '伊布Z',
  snorliumz: '卡比兽Z',
  mewniumz: '梦幻Z',
  decidiumz: '狙射树枭Z',
  inciniumz: '炽焰咆哮虎Z',
  primariumz: '西狮海壬Z',
  lycaniumz: '鬃岩狼人Z',
  mimikiumz: '谜拟丘Z',
  kommoniumz: '杖尾鳞甲龙Z',
  tapuniumz: '卡璞Z',
  solganiumz: '索尔迦雷欧Z',
  lunaliumz: '露奈雅拉Z',
  marshadiumz: '玛夏多Z',
  ultranecroziumz: '究极奈克洛兹玛Z',
  // Berries
  oranberry: '橙橙果',
  sitrusberry: '文柚果',
  lumberry: '木子果',
  chestoberry: '零余果',
  leppaberry: '苹野果',
  cheriberry: '樱子果',
  pechaberry: '桃桃果',
  rawstberry: '莓莓果',
  aspearberry: '利木果',
  persimberry: '柿仔果',
  aguavberry: '乐芭果',
  figyberry: '勿花果',
  iapapaberry: '芭亚果',
  magoberry: '芒芒果',
  wikiberry: '异奇果',
  occaberry: '巧可果',
  passhoberry: '千香果',
  wacanberry: '独木果',
  rindoberry: '罗子果',
  yacheberry: '番荔果',
  chopleberry: '莲蒲果',
  kebiaberry: '通通果',
  shucaberry: '腰木果',
  cobaberry: '棱瓜果',
  payapaberry: '福禄果',
  tangaberry: '扁樱果',
  chartiberry: '草蚕果',
  kasibberry: '佛柑果',
  habanberry: '莓榴果',
  colburberry: '刺耳果',
  babiriberry: '霹霹果',
  roseliberry: '洛玫果',
  chilanberry: '灯浆果',
  liechiberry: '枝荔果',
  ganlonberry: '龙睛果',
  salacberry: '沙鳞果',
  petayaberry: '龙火果',
  apicotberry: '杏仔果',
  lansatberry: '兰萨果',
  starfberry: '星桃果',
  enigmaberry: '谜芝果',
  micleberry: '奇秘果',
  custapberry: '释陀果',
  jabocaberry: '嘉珍果',
  rowapberry: '雾莲果',
  keeberry: '亚开果',
  marangaberry: '香罗果',
  // Evolution & Form-Change Items
  razorclaw: '锐利之爪',
  razorfang: '锐利之牙',
  kingsrock: '王者之证',
  dragonscale: '龙之鳞片',
  upgrade: '升级数据',
  dubiousdisc: '可疑补丁',
  protector: '护具',
  electirizer: '电力增幅器',
  magmarizer: '熔岩增幅器',
  reapercloth: '灵界之布',
  prismscale: '美丽鳞片',
  ovalstone: '浑圆之石',
  whippeddream: '泡沫奶油',
  sachet: '香袋',
  sweetapple: '甜甜苹果',
  tartapple: '酸酸苹果',
  syrupyapple: '蜜汁苹果',
  crackedpot: '破裂的茶壶',
  chippedpot: '缺损的茶壶',
  galaricacuff: '伽勒豆蔻手环',
  galaricawreath: '伽勒豆蔻花圈',
  blackaugurite: '黑奇石',
  peatblock: '泥炭块',
  auspiciousarmor: '庆祝之铠',
  maliciousarmor: '咒术之铠',
  leaderscrest: '头领凭证',
  metalalloy: '复合金属',
  unremarkableteacup: '凡作茶碗',
  masterpieceteacup: '杰作茶碗',
  firestone: '火之石',
  waterstone: '水之石',
  thunderstone: '雷之石',
  leafstone: '叶之石',
  moonstone: '月之石',
  sunstone: '日之石',
  shinystone: '光之石',
  duskstone: '暗之石',
  dawnstone: '觉醒之石',
  icestone: '冰之石',
  linkingcord: '联系绳',
  rotomcatalog: '洛托姆目录',
  gracidea: '葛拉西蒂亚花',
  revealglass: '现形镜',
  prisonbottle: '惩戒之壶',
  dnasplicers: '基因之楔',
  nsolarizer: '奈克洛兹玛合体器·日',
  nlunarizer: '奈克洛兹玛合体器·月',
  reignsofunity: '牵绊缰绳',
  reinsofunity: '牵绊缰绳',
  zygardecube: '基格尔德多面体',
};

export function getItemZh(itemIdOrName?: string, fallback?: string): string {
  if (!itemIdOrName) return '';
  const key = normId(itemIdOrName);
  return ITEM_ZH[key] ?? fallback ?? itemIdOrName;
}

const CRY_HYPHENATED_FORMES: Readonly<Record<string, string>> = {
  ursalunabloodmoon: 'ursaluna-bloodmoon',
  shayminsky: 'shaymin-sky',
  tornadustherian: 'tornadus-therian',
  thundurustherian: 'thundurus-therian',
  landorustherian: 'landorus-therian',
  enamorustherian: 'enamorus-therian',
  kyuremblack: 'kyurem-black',
  kyuremwhite: 'kyurem-white',
  hoopaunbound: 'hoopa-unbound',
  lycanrocmidnight: 'lycanroc-midnight',
  lycanrocdusk: 'lycanroc-dusk',
  wishiwashischool: 'wishiwashi-school',
  necrozmaduskmane: 'necrozma-duskmane',
  necrozmadawnwings: 'necrozma-dawnwings',
  necrozmaultra: 'necrozma-ultra',
  toxtricitylowkey: 'toxtricity-lowkey',
  eiscuenoice: 'eiscue-noice',
  zacianrowned: 'zacian-crowned',
  zaciancrowned: 'zacian-crowned',
  zamazentacrowned: 'zamazenta-crowned',
  calyrexice: 'calyrex-ice',
  calyrexshadow: 'calyrex-shadow',
  basculegionf: 'basculegion-f',
  oinkolognef: 'oinkologne-f',
  palafinhero: 'palafin-hero',
  ogerponwellspring: 'ogerpon-wellspring',
  ogerponhearthflame: 'ogerpon-hearthflame',
  ogerponcornerstone: 'ogerpon-cornerstone',
  terapagosterastal: 'terapagos-terastal',
  terapagosstellar: 'terapagos-stellar',
  zygardeccomplete: 'zygarde-complete',
  zygardecomplete: 'zygarde-complete',
  zygarde10: 'zygarde-10',
  oricoriopompom: 'oricorio-pompom',
  oricoriopau: 'oricorio-pau',
  oricoriosensu: 'oricorio-sensu',
  urshifurapidstrike: 'urshifu-rapidstrike',
};

const CRY_BASE_FALLBACK_SUFFIXES = [
  'paldeacombat',
  'paldeablaze',
  'paldeaaqua',
  'paldea',
  'alola',
  'galar',
  'hisui',
  'antique',
  'artisan',
  'bluestriped',
  'whitestriped',
  'sandy',
  'trash',
  'dusk',
  'megax',
  'megay',
  'megaz',
  'mmega',
  'fmega',
  'curlymega',
  'droopymega',
  'stretchymega',
  'originalmega',
  'mega',
  'primal',
  'gmax',
];

const CRY_BASE_FALLBACK_PREFIXES = [
  'arceus',
  'silvally',
  'genesect',
  'pikachu',
  'pichu',
  'eevee',
  'vivillon',
  'alcremie',
  'minior',
  'squawkabilly',
  'pumpkaboo',
  'gourgeist',
  'deerling',
  'sawsbuck',
  'shellos',
  'gastrodon',
  'burmy',
  'zarude',
  'eternatus',
  'tatsugiri',
  'maushold',
  'dudunsparce',
  'gimmighoul',
  'sinistcha',
  'poltchageist',
  'sinistea',
  'polteageist',
  'ogerpon',
  'urshifu',
  'toxtricity',
  'darmanitan',
  'greninja',
  'castform',
  'cherrim',
  'meloetta',
  'aegislash',
  'mimikyu',
  'cramorant',
  'morpeko',
  'magearna',
  'floette',
];

export function resolvePokemonCrySlug(speciesId: string): string {
  const key = normId(speciesId);
  if (CRY_HYPHENATED_FORMES[key]) return CRY_HYPHENATED_FORMES[key];
  for (const suffix of CRY_BASE_FALLBACK_SUFFIXES) {
    if (key.endsWith(suffix) && key.length > suffix.length + 2) {
      const base = key.slice(0, -suffix.length);
      if (zhDict.species[base]) return base;
    }
  }
  if (key.endsWith('totem') && key.length > 7) {
    const withoutTotem = key.slice(0, -5);
    if (withoutTotem.endsWith('alola') && zhDict.species[withoutTotem.slice(0, -5)]) {
      return withoutTotem.slice(0, -5);
    }
    if (withoutTotem.endsWith('busted') && zhDict.species[withoutTotem.slice(0, -6)]) {
      return withoutTotem.slice(0, -6);
    }
    if (zhDict.species[withoutTotem]) return withoutTotem;
  }
  for (const prefix of CRY_BASE_FALLBACK_PREFIXES) {
    if (key.startsWith(prefix) && key.length > prefix.length) {
      return prefix;
    }
  }
  if (key.endsWith('f') && key.length > 4) {
    const base = key.slice(0, -1);
    if (base === 'meowstic' || base === 'indeedee' || base === 'unfezant' || base === 'frillish' || base === 'jellicent' || base === 'pyroar') {
      return base;
    }
  }
  return key;
}

export function getPokemonCryUrl(speciesId: string): string {
  return `https://play.pokemonshowdown.com/audio/cries/${resolvePokemonCrySlug(speciesId)}.mp3`;
}
