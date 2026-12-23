import type { UiThemeId } from '@rogue/shared';

export type ThemePreference = 'dark' | 'light' | 'system';

const STORAGE_KEY = 'color-scheme';
const SKIN_STORAGE_KEY = 'town-skin';
const SKIN_IDS: readonly UiThemeId[] = [
  'wooden',
  'red_brick',
  'flowers',
  'gym_fort',
  'champion_hall',
  'rayquaza_jade',
  'kyogre_abyss',
  'rainbow_prism',
  'cynthia_gold',
  'red_silver',
  'n_cube',
  'marnie_punk',
  'christmas_eve',
];

const LEGACY_SKIN_MAP: Readonly<Record<string, UiThemeId>> = {
  eevee_cafe: 'n_cube',
  gengar_night: 'red_silver',
};

export function getStoredThemePreference(): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
    if (raw === 'light dark') return 'system';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function resolveEffectiveTheme(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemePreference(pref: ThemePreference, persist = true): 'dark' | 'light' {
  const metaContent = pref === 'system' ? 'light dark' : pref;
  const effective = resolveEffectiveTheme(pref);

  if (typeof document !== 'undefined') {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      document.head.appendChild(meta);
    }
    meta.content = metaContent;

    const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.content = effective === 'light' ? '#edf2f7' : '#111520';
    }

    document.documentElement.dataset.theme = effective;
  }

  if (persist) {
    try {
      if (pref === 'system') {
        localStorage.setItem(STORAGE_KEY, 'light dark');
      } else {
        localStorage.setItem(STORAGE_KEY, pref);
      }
    } catch {
      // ignore storage errors
    }
  }

  return effective;
}

export function normalizeSkin(raw: unknown): UiThemeId {
  if (typeof raw !== 'string') return 'wooden';
  if (SKIN_IDS.includes(raw as UiThemeId)) return raw as UiThemeId;
  return LEGACY_SKIN_MAP[raw] ?? 'wooden';
}

export function getStoredSkin(): UiThemeId {
  try {
    return normalizeSkin(localStorage.getItem(SKIN_STORAGE_KEY));
  } catch {
    return 'wooden';
  }
}

/** Applies the curated UI theme app-wide. The profile's active theme is the source of truth; storage avoids first-paint flashes. */
export function applySkin(skin: UiThemeId): void {
  const next = normalizeSkin(skin);
  if (typeof document !== 'undefined' && document.documentElement.dataset.skin !== next) {
    document.documentElement.dataset.skin = next;
  }
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
}
