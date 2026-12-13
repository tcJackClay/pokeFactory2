export type ThemePreference = 'dark' | 'light' | 'system';

const STORAGE_KEY = 'color-scheme';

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
