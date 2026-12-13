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
  if (zhDict.species[key]) return zhDict.species[key];
  // Fallback for regional/mega suffixes by checking base species prefix
  for (const suffix of ['megax', 'megay', 'mega', 'alola', 'galar', 'hisui', 'paldea', 'gmax']) {
    if (key.endsWith(suffix)) {
      const base = key.slice(0, -suffix.length);
      if (zhDict.species[base]) return zhDict.species[base];
    }
  }
  return fallback ?? speciesIdOrName;
}

export function getMoveZh(moveIdOrName: string, fallback?: string): string {
  const key = normId(moveIdOrName);
  return zhDict.moves[key] ?? fallback ?? moveIdOrName;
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
