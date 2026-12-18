import type { GenerationDefinition, GenerationId, PlayerProfile } from '@rogue/shared';

export const ORTHODOX_GENERATION_IDS: readonly GenerationId[] = [
  'gen1',
  'gen2',
  'gen3',
  'gen4',
  'gen5',
  'gen6',
  'gen7',
  'gen8',
  'gen9',
] as const;

/**
 * Curated 10-Generation System (Option A pre-HoF default + 9 Orthodox Generations):
 * - Replaces the cluttered 37-variant list with 10 unmistakable Generation modes.
 * - Each orthodox generation auto-couples its regional Pokédex ecology, Gym Leaders,
 *   Elite Four, Champion, Rivals, and Evil Team Hideout in one click!
 * - First Hall of Fame clear (hallOfFameCount >= 1) unlocks all 9 Orthodox Generations.
 */
export const GENERATIONS_CATALOG: GenerationDefinition[] = [
  {
    id: 'modern',
    badgeZh: '默认',
    nameZh: '现代肉鸽',
    regionZh: '全世代精选',
    regionKey: 'ROGUE',
    pokedexVariantKey: 'POKEDEX_VARIANT_ROGUE_MODERN',
    speciesCount: 400,
    representativeSprite: 'brendan',
    accentHex: '#1fc3b3',
    descZh: '原版默认跨 1～9 世代均衡生态（400 种精选 + 全地区形态）+ 全地区随机馆主与劲敌。',
  },
  {
    id: 'gen1',
    badgeZh: 'Gen 1',
    nameZh: '关都世代',
    regionZh: '关都地区',
    regionKey: 'KANTO',
    pokedexVariantKey: 'POKEDEX_VARIANT_KANTO_LETSGO',
    speciesCount: 153,
    representativeSprite: 'red',
    accentHex: '#ef4444',
    descZh: '关都经典生态 + 关都道馆与四天王 + 火箭队据点。',
    clearAchievementId: 'gen1_clear',
    unlockCardId: 'blue',
  },
  {
    id: 'gen2',
    badgeZh: 'Gen 2',
    nameZh: '城都世代',
    regionZh: '城都地区',
    regionKey: 'JOHTO',
    pokedexVariantKey: 'POKEDEX_VARIANT_JOHTO_HGSS',
    speciesCount: 267,
    representativeSprite: 'rival_silver',
    accentHex: '#f59e0b',
    descZh: '心金魂银城都生态 + 城都馆主与白银山赤红 + 火箭队据点。',
    clearAchievementId: 'gen2_clear',
    unlockCardId: 'silver',
  },
  {
    id: 'gen3',
    badgeZh: 'Gen 3',
    nameZh: '丰缘世代',
    regionZh: '丰缘地区',
    regionKey: 'HOENN',
    pokedexVariantKey: 'POKEDEX_VARIANT_HOENN_ORAS',
    speciesCount: 211,
    representativeSprite: 'steven',
    accentHex: '#10b981',
    descZh: '红蓝绿宝石丰缘生态 + 丰缘馆主与大吾/米可利 + 海洋/熔岩队。',
    clearAchievementId: 'gen3_clear',
    unlockCardId: 'wally',
  },
  {
    id: 'gen4',
    badgeZh: 'Gen 4',
    nameZh: '神奥世代',
    regionZh: '神奥地区',
    regionKey: 'SINNOH',
    pokedexVariantKey: 'POKEDEX_VARIANT_SINNOH_PL',
    speciesCount: 210,
    representativeSprite: 'sinnoh_cynthia',
    accentHex: '#6366f1',
    descZh: '白金神奥生态 + 神奥馆主与神话冠军竹兰 + 银河队据点。',
    clearAchievementId: 'gen4_clear',
    unlockCardId: 'dawn',
  },
  {
    id: 'gen5',
    badgeZh: 'Gen 5',
    nameZh: '合众世代',
    regionZh: '合众地区',
    regionKey: 'UNOVA',
    pokedexVariantKey: 'POKEDEX_VARIANT_UNOVA_BW2',
    speciesCount: 301,
    representativeSprite: 'rival_n',
    accentHex: '#14b8a6',
    descZh: '黑2/白2合众生态 + 合众馆主与艾莉丝/阿戴克 + 等离子队据点。',
    clearAchievementId: 'gen5_clear',
    unlockCardId: 'n',
  },
  {
    id: 'gen6',
    badgeZh: 'Gen 6',
    nameZh: '卡洛斯世代',
    regionZh: '卡洛斯地区',
    regionKey: 'KALOS',
    pokedexVariantKey: 'POKEDEX_VARIANT_KALOS',
    speciesCount: 454,
    representativeSprite: 'kalos_diantha',
    accentHex: '#ec4899',
    descZh: 'X/Y 卡洛斯全生态 + 卡洛斯馆主与冠军卡露妮 + 闪焰队据点。',
    clearAchievementId: 'gen6_clear',
    unlockCardId: 'diantha',
  },
  {
    id: 'gen7',
    badgeZh: 'Gen 7',
    nameZh: '阿罗拉世代',
    regionZh: '阿罗拉地区',
    regionKey: 'ALOLA',
    pokedexVariantKey: 'POKEDEX_VARIANT_ALOLA_USUM',
    speciesCount: 403,
    representativeSprite: 'lillie',
    accentHex: '#0ea5e9',
    descZh: '究极日月阿罗拉生态 + 诸岛队长/岛屿之王与库库伊博士。',
    clearAchievementId: 'gen7_clear',
    unlockCardId: 'lillie',
  },
  {
    id: 'gen8',
    badgeZh: 'Gen 8',
    nameZh: '伽勒尔世代',
    regionZh: '伽勒尔地区',
    regionKey: 'GALAR',
    pokedexVariantKey: 'POKEDEX_VARIANT_GALAR_FULLDLC',
    speciesCount: 584,
    representativeSprite: 'galar_leon',
    accentHex: '#8b5cf6',
    descZh: '剑盾+扩展票全生态 + 伽勒尔馆主与不败冠军丹帝。',
    clearAchievementId: 'gen8_clear',
    unlockCardId: 'marnie',
  },
  {
    id: 'gen9',
    badgeZh: 'Gen 9',
    nameZh: '帕底亚世代',
    regionZh: '帕底亚地区',
    regionKey: 'PALDEA',
    pokedexVariantKey: 'POKEDEX_VARIANT_PALDEA_FULLDLC',
    speciesCount: 664,
    representativeSprite: 'rival_nemona',
    accentHex: '#f97316',
    descZh: '朱紫+零之秘宝全 664 种生态（含全 9 代新种、悖谬与帕底亚/洗翠形态）+ 帕底亚馆主与也慈。',
    clearAchievementId: 'gen9_clear',
    unlockCardId: 'iono',
  },
];

export function getGenerationById(id?: string | null): GenerationDefinition {
  return GENERATIONS_CATALOG.find((g) => g.id === id) ?? GENERATIONS_CATALOG[0];
}

/**
 * Gracefully maps any legacy 37-variant Pokedex key (e.g. KANTO_RBY, GALAR_SWSH, HOENN_RSE)
 * into its canonical 10-Generation definition so old saves & runs stay 100% compatible.
 */
export function resolveGenerationByVariantKey(variantKey?: string | null): GenerationDefinition {
  if (!variantKey) return GENERATIONS_CATALOG[0];
  const exact = GENERATIONS_CATALOG.find((g) => g.pokedexVariantKey === variantKey);
  if (exact) return exact;
  const upper = variantKey.toUpperCase();
  if (upper.includes('KANTO')) return getGenerationById('gen1');
  if (upper.includes('JOHTO')) return getGenerationById('gen2');
  if (upper.includes('HOENN')) return getGenerationById('gen3');
  if (upper.includes('SINNOH')) return getGenerationById('gen4');
  if (upper.includes('UNOVA')) return getGenerationById('gen5');
  if (upper.includes('KALOS')) return getGenerationById('gen6');
  if (upper.includes('ALOLA')) return getGenerationById('gen7');
  if (upper.includes('GALAR')) return getGenerationById('gen8');
  if (upper.includes('PALDEA')) return getGenerationById('gen9');
  return GENERATIONS_CATALOG[0];
}

/**
 * Decision #3: All 9 Orthodox Generations unlock immediately upon first Hall of Fame clear!
 */
export function isGenerationsUnlocked(profile?: Pick<PlayerProfile, 'hallOfFameCount'> | null): boolean {
  return (profile?.hallOfFameCount ?? 0) >= 1;
}

export function countClearedOrthodoxGenerations(
  clearedGenerations?: GenerationId[] | null
): number {
  if (!Array.isArray(clearedGenerations)) return 0;
  const set = new Set(clearedGenerations);
  return ORTHODOX_GENERATION_IDS.filter((id) => set.has(id)).length;
}
