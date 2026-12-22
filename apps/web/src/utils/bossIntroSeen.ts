const SEEN_BOSS_INTROS_KEY = 'erw_seen_boss_intros_v1';

type SeenBossMap = Record<string, string[]>;

function normalizeTrainerKey(trainerSprite: string | undefined, enemyName: string): string {
  const spriteNorm = (trainerSprite ?? '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (spriteNorm) return `sprite:${spriteNorm}`;
  const cleanedName = enemyName
    .replace(/[（(][^）)]*系[）)]/g, '')
    .replace(/^[^·]*·\s*/, '')
    .trim()
    .toLowerCase();
  return cleanedName ? `name:${cleanedName}` : '';
}

function readSeenMap(): SeenBossMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEEN_BOSS_INTROS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SeenBossMap;
  } catch {
    return {};
  }
}

function writeSeenMap(map: SeenBossMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEEN_BOSS_INTROS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / private-mode write errors
  }
}

export function hasSeenBossIntro(
  profileId: string | undefined,
  trainerSprite: string | undefined,
  enemyName: string
): boolean {
  const key = normalizeTrainerKey(trainerSprite, enemyName);
  if (!key) return true;
  const bucket = profileId || 'default';
  const map = readSeenMap();
  const list = map[bucket];
  return Array.isArray(list) && list.includes(key);
}

export function markBossIntroSeen(
  profileId: string | undefined,
  trainerSprite: string | undefined,
  enemyName: string
): void {
  const key = normalizeTrainerKey(trainerSprite, enemyName);
  if (!key) return;
  const bucket = profileId || 'default';
  const map = readSeenMap();
  const list = Array.isArray(map[bucket]) ? map[bucket] : [];
  if (!list.includes(key)) {
    map[bucket] = [...list, key];
    writeSeenMap(map);
  }
}
