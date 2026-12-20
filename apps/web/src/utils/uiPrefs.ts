/** Small persisted UI preferences that do not belong to the server profile. */
function readBool(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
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

export const uiPrefs = {
  get skipEmbarkReveal(): boolean {
    return readBool(SKIP_EMBARK_REVEAL);
  },
  set skipEmbarkReveal(v: boolean) {
    writeBool(SKIP_EMBARK_REVEAL, v);
  },
  /** Accessibility fallback for the Safari swipe throw: tap a target to throw with a fixed "nice" grade. */
  get safariTapThrow(): boolean {
    return readBool(SAFARI_TAP_THROW);
  },
  set safariTapThrow(v: boolean) {
    writeBool(SAFARI_TAP_THROW, v);
  },
};
