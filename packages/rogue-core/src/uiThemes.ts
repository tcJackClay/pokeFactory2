import type { PlayerProfile, TownStyleId, UiThemeDefinition, UiThemeId } from '@rogue/shared';

export const TOWN_STYLE_IDS: readonly TownStyleId[] = [
  'wooden',
  'red_brick',
  'flowers',
  'gym_fort',
  'champion_hall',
];

/**
 * Legacy theme ID aliases for seamless migration of pre-reorganization saves.
 */
export const LEGACY_UI_THEME_MIGRATION: Readonly<Record<string, UiThemeId>> = {
  eevee_cafe: 'n_cube',
  gengar_night: 'red_silver',
};

/**
 * 12 Curated Complete UI Themes (6 Legendary Pokémon + 6 Iconic Characters).
 * Titles stay evocative 4-character phrases without explicitly spelling out names,
 * letting each canon palette, bespoke etched texture, and mini sprite speak for itself.
 */
export const UI_THEMES_CATALOG: readonly UiThemeDefinition[] = [
  // ── 6 Legendary Pokémon Themes ──
  {
    id: 'rayquaza_jade',
    nameZh: '苍穹翡翠',
    taglineZh: '翡翠耀金 · 双环轨道纹',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'rayquaza',
    unlockType: 'achievement',
    sourceAchievementId: 'champion',
    sourceAchievementIds: ['champion'],
    unlockConditionZh: '初登名人堂',
    preview: {
      primary: '#059669',
      secondary: '#eab308',
      surfaceLight: '#f2fbf6',
      surfaceDark: '#121816',
      patternKind: 'rayquaza',
    },
  },
  {
    id: 'kyogre_abyss',
    nameZh: '始源海渊',
    taglineZh: '深海始源赤 · α 符文折浪',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'kyogre',
    unlockType: 'achievement',
    sourceAchievementId: 'gen3_clear',
    sourceAchievementIds: ['gen3_clear', 'monotype_any'],
    unlockConditionZh: '丰缘或纯属性通关',
    preview: {
      primary: '#0284c7',
      secondary: '#e11d48',
      surfaceLight: '#f1f9fe',
      surfaceDark: '#0d1d2e',
      patternKind: 'alpha',
    },
  },
  {
    id: 'red_brick',
    nameZh: '始源熔岩',
    taglineZh: '赤岩熔金 · Ω 板块裂纹',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'groudon',
    unlockType: 'town',
    townStyleId: 'red_brick',
    priceMoney: 8000,
    unlockConditionZh: '城镇风貌 ₽8,000',
    preview: {
      primary: '#d94826',
      secondary: '#c97a3a',
      surfaceLight: '#fff8f2',
      surfaceDark: '#241714',
      patternKind: 'omega',
    },
  },
  {
    id: 'flowers',
    nameZh: '葛拉花海',
    taglineZh: '葛拉樱粉 · 六瓣花叶纹',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'shaymin',
    unlockType: 'town',
    townStyleId: 'flowers',
    priceMoney: 12000,
    unlockConditionZh: '城镇风貌 ₽12,000',
    preview: {
      primary: '#e05297',
      secondary: '#10b981',
      surfaceLight: '#fff7fb',
      surfaceDark: '#231727',
      patternKind: 'gracidea',
    },
  },
  {
    id: 'champion_hall',
    nameZh: '朔月星穹',
    taglineZh: '朔月皇紫 · 弯月星轨纹',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'lunala',
    unlockType: 'town',
    townStyleId: 'champion_hall',
    priceMoney: 30000,
    unlockConditionZh: '城镇风貌 ₽30,000',
    preview: {
      primary: '#7c3aed',
      secondary: '#eab308',
      surfaceLight: '#faf6ff',
      surfaceDark: '#19132b',
      patternKind: 'lunala',
    },
  },
  {
    id: 'rainbow_prism',
    nameZh: '太晶星壳',
    taglineZh: '太晶青玫 · 六角星壳切面',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'terapagos',
    unlockType: 'achievement',
    sourceAchievementId: 'gen_explorer_3',
    sourceAchievementIds: ['gen_explorer_3', 'gen_master_all', 'taste_the_rainbow'],
    unlockConditionZh: '彩虹模式通关 或 制霸 3 个正统世代',
    preview: {
      primary: '#0ea5e9',
      secondary: '#ec4899',
      surfaceLight: '#f4f8ff',
      surfaceDark: '#12182b',
      patternKind: 'tera',
    },
  },
  {
    id: 'christmas_eve',
    nameZh: '冬夜暖灯',
    taglineZh: '冷杉暖红 · 冬夜雪晶纹',
    group: 'legendary',
    iconKind: 'pokemon',
    iconId: 'delibird',
    unlockType: 'achievement',
    sourceAchievementId: 'christmas_festival',
    sourceAchievementIds: ['christmas_festival'],
    unlockConditionZh: '圣诞活动领取',
    preview: {
      primary: '#15803d',
      secondary: '#dc2626',
      surfaceLight: '#f6fbf7',
      surfaceDark: '#111d18',
      patternKind: 'snowflake',
    },
  },

  // ── 6 Iconic Character Themes ──
  {
    id: 'wooden',
    nameZh: '丰缘青翠',
    taglineZh: '薄荷晴空 · 领航员坐标格',
    group: 'character',
    iconKind: 'trainer',
    iconId: 'brendan',
    unlockType: 'town',
    townStyleId: 'wooden',
    priceMoney: 0,
    unlockConditionZh: '默认解锁',
    preview: {
      primary: '#1fc3b3',
      secondary: '#0ea5e9',
      surfaceLight: '#f2f9f6',
      surfaceDark: '#122128',
      patternKind: 'pokenav',
    },
  },
  {
    id: 'gym_fort',
    nameZh: '苍钢巨金',
    taglineZh: '精钢苍蓝 · 巨金 X 晶格',
    group: 'character',
    iconKind: 'trainer',
    iconId: 'steven',
    unlockType: 'town',
    townStyleId: 'gym_fort',
    priceMoney: 20000,
    unlockConditionZh: '城镇风貌 ₽20,000',
    preview: {
      primary: '#2d66d6',
      secondary: '#64748b',
      surfaceLight: '#f3f7fe',
      surfaceDark: '#111c30',
      patternKind: 'metagross',
    },
  },
  {
    id: 'cynthia_gold',
    nameZh: '神奥黑金',
    taglineZh: '曜黑流沙金 · 泪滴遗迹纹',
    group: 'character',
    iconKind: 'trainer',
    iconId: 'cynthia',
    unlockType: 'achievement',
    sourceAchievementId: 'diff_brutal_clear',
    sourceAchievementIds: ['diff_brutal_clear'],
    unlockConditionZh: '残酷难度通关',
    preview: {
      primary: '#b8860b',
      secondary: '#334155',
      surfaceLight: '#faf8f2',
      surfaceDark: '#161412',
      patternKind: 'cynthia',
    },
  },
  {
    id: 'red_silver',
    nameZh: '白银雪峰',
    taglineZh: '帽徽赤红 · 雪峰精灵球弧',
    group: 'character',
    iconKind: 'trainer',
    iconId: 'red',
    unlockType: 'achievement',
    sourceAchievementId: 'blasting_off',
    sourceAchievementIds: ['blasting_off', 'battle_veteran_50'],
    unlockConditionZh: '击败首领或累计 50 胜',
    preview: {
      primary: '#dc2626',
      secondary: '#1e40af',
      surfaceLight: '#fcf9f9',
      surfaceDark: '#1d1417',
      patternKind: 'redcap',
    },
  },
  {
    id: 'n_cube',
    nameZh: '黑白魔方',
    taglineZh: '苍翠素灰 · 立方体魔方格',
    group: 'character',
    iconKind: 'trainer',
    iconId: 'n',
    unlockType: 'achievement',
    sourceAchievementId: 'safari_15',
    sourceAchievementIds: ['safari_15'],
    unlockConditionZh: '图鉴收录 15 种',
    preview: {
      primary: '#0d9488',
      secondary: '#475569',
      surfaceLight: '#f7f9f8',
      surfaceDark: '#141718',
      patternKind: 'ncube',
    },
  },
  {
    id: 'marnie_punk',
    nameZh: '尖钉暗莓',
    taglineZh: '暗莓炭紫 · 朋克铆钉电纹',
    group: 'character',
    iconKind: 'trainer',
    iconId: 'galar_marnie',
    unlockType: 'achievement',
    sourceAchievementId: 'vl_streak_5',
    sourceAchievementIds: ['vl_streak_5', 'safari_50'],
    unlockConditionZh: '连战 5 胜或收录 50 种',
    preview: {
      primary: '#be185d',
      secondary: '#5b21b6',
      surfaceLight: '#fbf7fa',
      surfaceDark: '#1c1522',
      patternKind: 'marnie',
    },
  },
];

export const VALID_UI_THEME_IDS: ReadonlySet<string> = new Set(UI_THEMES_CATALOG.map((t) => t.id));

export function normalizeUiThemeId(id: string | null | undefined): UiThemeId | null {
  if (!id || typeof id !== 'string') return null;
  if (VALID_UI_THEME_IDS.has(id)) return id as UiThemeId;
  return LEGACY_UI_THEME_MIGRATION[id] ?? null;
}

export function isTownThemeId(id: string | null | undefined): id is TownStyleId {
  return Boolean(id && (TOWN_STYLE_IDS as readonly string[]).includes(id));
}

export function getUiThemeById(id: string | null | undefined): UiThemeDefinition {
  const normalized = normalizeUiThemeId(id);
  return UI_THEMES_CATALOG.find((t) => t.id === normalized) ?? UI_THEMES_CATALOG.find((t) => t.id === 'wooden')!;
}

export function isAchievementThemeEarned(
  theme: UiThemeDefinition,
  profile: Pick<PlayerProfile, 'completedQuests' | 'claimedQuests'>
): boolean {
  if (theme.unlockType !== 'achievement') return false;
  const ids = theme.sourceAchievementIds ?? (theme.sourceAchievementId ? [theme.sourceAchievementId] : []);
  if (ids.length === 0) return false;
  const done = new Set([...(profile.completedQuests ?? []), ...(profile.claimedQuests ?? [])]);
  return ids.some((aid) => done.has(aid));
}

export function getUnlockedThemeIds(
  profile: Pick<
    PlayerProfile,
    'townStyle' | 'unlockedTownStyles' | 'unlockedThemeIds' | 'completedQuests' | 'claimedQuests'
  >
): UiThemeId[] {
  const out = new Set<UiThemeId>(['wooden']);
  if (profile.townStyle && isTownThemeId(profile.townStyle)) {
    out.add(profile.townStyle);
  }
  for (const s of profile.unlockedTownStyles ?? []) {
    if (isTownThemeId(s)) out.add(s);
  }
  for (const raw of profile.unlockedThemeIds ?? []) {
    const mapped = normalizeUiThemeId(raw);
    if (mapped) out.add(mapped);
  }
  for (const def of UI_THEMES_CATALOG) {
    if (def.unlockType === 'achievement' && isAchievementThemeEarned(def, profile)) {
      out.add(def.id);
    }
  }
  return Array.from(out);
}

export function isThemeUnlocked(
  profile: Pick<
    PlayerProfile,
    'townStyle' | 'unlockedTownStyles' | 'unlockedThemeIds' | 'completedQuests' | 'claimedQuests'
  >,
  themeId: UiThemeId
): boolean {
  const mapped = normalizeUiThemeId(themeId);
  return Boolean(mapped && getUnlockedThemeIds(profile).includes(mapped));
}

export function resolveActiveThemeId(
  profile?: Pick<
    PlayerProfile,
    'townStyle' | 'unlockedTownStyles' | 'equippedThemeId' | 'unlockedThemeIds' | 'completedQuests' | 'claimedQuests'
  > | null
): UiThemeId {
  if (!profile) return 'wooden';
  const unlocked = new Set(getUnlockedThemeIds(profile));
  const mappedEquipped = normalizeUiThemeId(profile.equippedThemeId);
  if (mappedEquipped && unlocked.has(mappedEquipped)) {
    return mappedEquipped;
  }
  if (profile.townStyle && unlocked.has(profile.townStyle)) {
    return profile.townStyle;
  }
  return 'wooden';
}
