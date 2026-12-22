const SEEN_LEGEND_INTROS_KEY = 'erw_seen_legend_intros_v1';

type SeenLegendMap = Record<string, string[]>;

function normalizeSpeciesKey(speciesId: string): string {
  return speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function readSeenMap(): SeenLegendMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEEN_LEGEND_INTROS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SeenLegendMap;
  } catch {
    return {};
  }
}

function writeSeenMap(map: SeenLegendMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEEN_LEGEND_INTROS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / private-mode write errors
  }
}

export function hasSeenLegendaryIntro(profileId: string | undefined, speciesId: string): boolean {
  const key = normalizeSpeciesKey(speciesId);
  if (!key) return true;
  const bucket = profileId || 'default';
  const map = readSeenMap();
  const list = map[bucket];
  return Array.isArray(list) && list.includes(key);
}

export function markLegendaryIntroSeen(profileId: string | undefined, speciesId: string): void {
  const key = normalizeSpeciesKey(speciesId);
  if (!key) return;
  const bucket = profileId || 'default';
  const map = readSeenMap();
  const list = Array.isArray(map[bucket]) ? map[bucket] : [];
  if (!list.includes(key)) {
    map[bucket] = [...list, key];
    writeSeenMap(map);
  }
}
