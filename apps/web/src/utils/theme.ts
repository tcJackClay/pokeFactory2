import type { TownStyleId } from '@rogue/shared';

export type ThemePreference = 'dark' | 'light' | 'system';

const STORAGE_KEY = 'color-scheme';
const SKIN_STORAGE_KEY = 'town-skin';
const SKIN_IDS: readonly TownStyleId[] = ['wooden', 'red_brick', 'flowers', 'gym_fort', 'champion_hall'];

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

export function normalizeSkin(raw: unknown): TownStyleId {
  return SKIN_IDS.includes(raw as TownStyleId) ? (raw as TownStyleId) : 'wooden';
}

export function getStoredSkin(): TownStyleId {
  try {
    return normalizeSkin(localStorage.getItem(SKIN_STORAGE_KEY));
  } catch {
    return 'wooden';
  }
}

/** Applies the town skin app-wide. The profile's townStyle is the source of truth; storage only avoids first-paint flashes. */
export function applySkin(skin: TownStyleId): void {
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
