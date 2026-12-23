/** Small persisted UI preferences that do not belong to the server profile. */
export type VisualQualityPreset = 'eco' | 'balanced' | 'rich';

function readBool(key: string, defaultValue = false): boolean {
  try {
    const v = localStorage.getItem(key);
    if (v === null) return defaultValue;
    return v === '1';
  } catch {
    return defaultValue;
  }
}

function writeBool(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

const SKIP_EMBARK_REVEAL = 'pref-skip-embark-reveal';
const SAFARI_TAP_THROW = 'pref-safari-tap-throw';
const FROSTED_GLASS = 'pref-frosted-glass';
const AMBIENT_BACKDROP = 'pref-ambient-backdrop';
const HAPTICS_ENABLED = 'pref-haptics-enabled';

export const UI_PREFS_CHANGE_EVENT = 'rogue-ui-prefs-change';

function emitUiPrefsChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(UI_PREFS_CHANGE_EVENT));
  }
}

export function applyVisualPrefs(): void {
  if (typeof document === 'undefined') return;
  const glass = readBool(FROSTED_GLASS, true);
  const ambient = readBool(AMBIENT_BACKDROP, false);
  document.documentElement.dataset.glass = glass ? 'on' : 'off';
  document.documentElement.dataset.ambient = ambient ? 'on' : 'off';
}

export const uiPrefs = {
  get skipEmbarkReveal(): boolean {
    return readBool(SKIP_EMBARK_REVEAL, false);
  },
  set skipEmbarkReveal(v: boolean) {
    writeBool(SKIP_EMBARK_REVEAL, v);
  },
  /** Accessibility fallback for the Safari swipe throw: tap a target to throw with a fixed "nice" grade. */
  get safariTapThrow(): boolean {
    return readBool(SAFARI_TAP_THROW, false);
  },
  set safariTapThrow(v: boolean) {
    writeBool(SAFARI_TAP_THROW, v);
  },
  /** Subtle frosted-glass translucency so bespoke theme patterns peek through cards & bars. Default ON. */
  get frostedGlass(): boolean {
    return readBool(FROSTED_GLASS, true);
  },
  set frostedGlass(v: boolean) {
    writeBool(FROSTED_GLASS, v);
    applyVisualPrefs();
  },
  /** Slow ambient drift on the theme backdrop pattern. Default OFF (Balanced preset). */
  get ambientBackdrop(): boolean {
    return readBool(AMBIENT_BACKDROP, false);
  },
  set ambientBackdrop(v: boolean) {
    writeBool(AMBIENT_BACKDROP, v);
    applyVisualPrefs();
  },
  /** Tactile vibration feedback on battle hits and exploration. Default ON. */
  get hapticsEnabled(): boolean {
    return readBool(HAPTICS_ENABLED, true);
  },
  set hapticsEnabled(v: boolean) {
    writeBool(HAPTICS_ENABLED, v);
    if (!v) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(0);
        }
      } catch {
        // Ignore unsupported platforms
      }
    }
  },
  get visualPreset(): VisualQualityPreset {
    const g = readBool(FROSTED_GLASS, true);
    const a = readBool(AMBIENT_BACKDROP, false);
    if (!g && !a) return 'eco';
    if (g && a) return 'rich';
    return 'balanced';
  },
  applyVisualPreset(preset: VisualQualityPreset): void {
    if (preset === 'eco') {
      writeBool(FROSTED_GLASS, false);
      writeBool(AMBIENT_BACKDROP, false);
    } else if (preset === 'rich') {
      writeBool(FROSTED_GLASS, true);
      writeBool(AMBIENT_BACKDROP, true);
    } else {
      writeBool(FROSTED_GLASS, true);
      writeBool(AMBIENT_BACKDROP, false);
    }
    applyVisualPrefs();
    emitUiPrefsChange();
  },
};
