import type { PlayerProfile, TownStyleId, UiThemeDefinition, UiThemeId } from '@rogue/shared';

export const TOWN_STYLE_IDS: readonly TownStyleId[] = [
  'wooden',
  'red_brick',
  'flowers',
  'gym_fort',
  'champion_hall',
];

export const UI_THEMES_CATALOG: readonly UiThemeDefinition[] = [
  // ── 5 Town Style Themes (unlocked with Gold in Town → 城镇风貌) ──
  {
    id: 'wooden',
    nameZh: '绿野木屋',
    taglineZh: '薄荷青翠 · 草地格纹',
    unlockType: 'town',
    townStyleId: 'wooden',
    priceMoney: 0,
    unlockConditionZh: '默认解锁',
    preview: {
      primary: '#1fc3b3',
      secondary: '#0ea5e9',
      surfaceLight: '#f2f9f6',
      surfaceDark: '#122128',
      patternKind: 'meadow',
    },
  },
  {
    id: 'red_brick',
    nameZh: '红砖小镇',
    taglineZh: '陶红琥珀 · 交错砖纹',
    unlockType: 'town',
    townStyleId: 'red_brick',
    priceMoney: 8000,
    unlockConditionZh: '城镇风貌 ₽8,000 解锁',
    preview: {
      primary: '#e05d34',
      secondary: '#d97706',
      surfaceLight: '#fff8f2',
      surfaceDark: '#261916',
      patternKind: 'brick',
    },
  },
  {
    id: 'flowers',
    nameZh: '花海广场',
    taglineZh: '樱粉叶绿 · 花瓣底纹',
    unlockType: 'town',
    townStyleId: 'flowers',
    priceMoney: 12000,
    unlockConditionZh: '城镇风貌 ₽12,000 解锁',
    preview: {
      primary: '#ec4899',
      secondary: '#10b981',
      surfaceLight: '#fff7fb',
      surfaceDark: '#241628',
      patternKind: 'petal',
    },
  },
  {
    id: 'gym_fort',
    nameZh: '道馆要塞',
    taglineZh: '机能钢蓝 · 战术网格',
    unlockType: 'town',
    townStyleId: 'gym_fort',
    priceMoney: 20000,
    unlockConditionZh: '城镇风貌 ₽20,000 解锁',
    preview: {
      primary: '#2563eb',
      secondary: '#64748b',
      surfaceLight: '#f3f7fe',
      surfaceDark: '#101a2e',
      patternKind: 'hex',
    },
  },
  {
    id: 'champion_hall',
    nameZh: '冠军殿堂',
    taglineZh: '皇紫鎏金 · 星辉菱纹',
    unlockType: 'town',
    townStyleId: 'champion_hall',
    priceMoney: 30000,
    unlockConditionZh: '城镇风貌 ₽30,000 解锁',
    preview: {
      primary: '#7c3aed',
      secondary: '#eab308',
      surfaceLight: '#faf6ff',
      surfaceDark: '#1a132c',
      patternKind: 'diamond',
    },
  },

  // ── 6 Achievement-Unlocked Complete Curated Themes (no mix-and-match) ──
  {
    id: 'eevee_cafe',
    nameZh: '暖绒奶茶',
    taglineZh: '焦糖奶油 · 温馨格纹',
    unlockType: 'achievement',
    sourceAchievementId: 'safari_15',
    sourceAchievementIds: ['safari_15'],
    unlockConditionZh: '达成成就「原野起步」（收录 15 种）解锁',
    preview: {
      primary: '#b4692c',
      secondary: '#e0a96d',
      surfaceLight: '#fdf8f0',
      surfaceDark: '#231b15',
      patternKind: 'plaid',
    },
  },
  {
    id: 'gengar_night',
    nameZh: '幽影暗夜',
    taglineZh: '暗紫绯光 · 星月暗纹',
    unlockType: 'achievement',
    sourceAchievementId: 'blasting_off',
    sourceAchievementIds: ['blasting_off', 'battle_veteran_50'],
    unlockConditionZh: '击败反派首领 或 累计 50 胜解锁',
    preview: {
      primary: '#6d28d9',
      secondary: '#f43f5e',
      surfaceLight: '#f6f3fd',
      surfaceDark: '#191229',
      patternKind: 'moon',
    },
  },
  {
    id: 'rayquaza_jade',
    nameZh: '苍穹翡翠',
    taglineZh: '烈空翠金 · 云流暗纹',
    unlockType: 'achievement',
    sourceAchievementId: 'champion',
    sourceAchievementIds: ['champion'],
    unlockConditionZh: '达成成就「初登名人堂」解锁',
    preview: {
      primary: '#059669',
      secondary: '#eab308',
      surfaceLight: '#f2fbf6',
      surfaceDark: '#0f211c',
      patternKind: 'cloud',
    },
  },
  {
    id: 'kyogre_abyss',
    nameZh: '深海漩涡',
    taglineZh: '渊海蓝珊 · 海浪波纹',
    unlockType: 'achievement',
    sourceAchievementId: 'gen3_clear',
    sourceAchievementIds: ['gen3_clear', 'monotype_any'],
    unlockConditionZh: '通关「丰缘世代」或任意纯属性通关解锁',
    preview: {
      primary: '#0284c7',
      secondary: '#f43f5e',
      surfaceLight: '#f1f9fe',
      surfaceDark: '#0d1d2e',
      patternKind: 'wave',
    },
  },
  {
    id: 'rainbow_prism',
    nameZh: '九界棱镜',
    taglineZh: '虹彩青玫 · 棱镜折射',
    unlockType: 'achievement',
    sourceAchievementId: 'gen_explorer_3',
    sourceAchievementIds: ['gen_explorer_3', 'gen_master_all'],
    unlockConditionZh: '累计制霸任意 3 个正统世代解锁',
    preview: {
      primary: '#0ea5e9',
      secondary: '#ec4899',
      surfaceLight: '#f5f8ff',
      surfaceDark: '#13182b',
      patternKind: 'prism',
    },
  },
  {
    id: 'cynthia_gold',
    nameZh: '曜黑鎏金',
    taglineZh: '神奥黑金 · 遗迹菱纹',
    unlockType: 'achievement',
    sourceAchievementId: 'diff_brutal_clear',
    sourceAchievementIds: ['diff_brutal_clear'],
    unlockConditionZh: '以残酷难度通关冒险解锁',
    preview: {
      primary: '#ca8a04',
      secondary: '#334155',
      surfaceLight: '#faf8f2',
      surfaceDark: '#171512',
      patternKind: 'ruins',
    },
  },
];

export const VALID_UI_THEME_IDS: ReadonlySet<string> = new Set(UI_THEMES_CATALOG.map((t) => t.id));

export function isTownThemeId(id: string | null | undefined): id is TownStyleId {
  return Boolean(id && (TOWN_STYLE_IDS as readonly string[]).includes(id));
}

export function getUiThemeById(id: string | null | undefined): UiThemeDefinition {
  return UI_THEMES_CATALOG.find((t) => t.id === id) ?? UI_THEMES_CATALOG[0];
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
  for (const t of profile.unlockedThemeIds ?? []) {
    if (VALID_UI_THEME_IDS.has(t)) out.add(t);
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
  return getUnlockedThemeIds(profile).includes(themeId);
}

export function resolveActiveThemeId(
  profile?: Pick<
    PlayerProfile,
    'townStyle' | 'unlockedTownStyles' | 'equippedThemeId' | 'unlockedThemeIds' | 'completedQuests' | 'claimedQuests'
  > | null
): UiThemeId {
  if (!profile) return 'wooden';
  const unlocked = new Set(getUnlockedThemeIds(profile));
  if (profile.equippedThemeId && unlocked.has(profile.equippedThemeId)) {
    return profile.equippedThemeId;
  }
  if (profile.townStyle && unlocked.has(profile.townStyle)) {
    return profile.townStyle;
  }
  return 'wooden';
}
