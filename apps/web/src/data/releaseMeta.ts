export type GameInfoTab = 'guide' | 'changelog' | 'credits' | 'disclaimer';

export const APP_RELEASE_VERSION = 'v0.2-dev';
export const CHANGELOG_SEEN_STORAGE_KEY = 'rogue_last_seen_changelog';

export function hasUnreadChangelog(): boolean {
  try {
    return localStorage.getItem(CHANGELOG_SEEN_STORAGE_KEY) !== APP_RELEASE_VERSION;
  } catch {
    return false;
  }
}

export function markChangelogSeen(): void {
  try {
    localStorage.setItem(CHANGELOG_SEEN_STORAGE_KEY, APP_RELEASE_VERSION);
  } catch {
    // ignore storage errors in restricted contexts
  }
}
