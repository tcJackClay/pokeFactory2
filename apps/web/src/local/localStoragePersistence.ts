import type { EngineSnapshot, GameEnginePersistence } from '@rogue/game-engine';

export const LOCAL_SAVE_KEY = 'rogue_local_save_v1';
export const LOCAL_SAVE_SEQ_KEY = 'rogue_local_save_seq_v1';

const LEGACY_IDB_NAME = 'emerald_rogue_local_v1';
const LEGACY_IDB_VERSION = 1;
const LEGACY_IDB_STORE = 'kv';
const LEGACY_IDB_SNAPSHOT_KEY = 'engine_snapshot_v1';
const LEGACY_IDB_TIMEOUT_MS = 1500;
const SPRITE_CACHE_NAME = 'emerald-rogue-sprites-v2';

const MAX_LOCAL_HOF_PER_PROFILE = 5;
const MAX_LOCAL_LEADERBOARD = 20;
const MAX_LOCAL_VICTORY_LAP_RANKINGS = 10;

export const LOCAL_SAVE_ERROR_MESSAGE =
  '本机存储空间不足或写入受限，当前进度未能保存到浏览器，请立即导出 JSON 备份。';

let currentSaveError: string | null = null;
const saveErrorListeners = new Set<() => void>();

export function getLocalStorageSaveError(): string | null {
  return currentSaveError;
}

export function subscribeLocalStorageSaveError(listener: () => void): () => void {
  saveErrorListeners.add(listener);
  return () => {
    saveErrorListeners.delete(listener);
  };
}

export function clearLocalStorageSaveError(): void {
  setLocalStorageSaveError(null);
}

function setLocalStorageSaveError(message: string | null): void {
  if (currentSaveError === message) return;
  currentSaveError = message;
  for (const listener of saveErrorListeners) {
    try {
      listener();
    } catch {
      // isolate subscriber errors
    }
  }
}

export type MinimalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface BrowserPersistenceHandle {
  persistence: GameEnginePersistence;
  flush(): Promise<void>;
  syncIfNewer(): EngineSnapshot | null;
  getLoadedSeq(): number;
  onExternalUpdate(cb: (snapshot: EngineSnapshot) => void): () => void;
  dispose(): void;
}

export interface LocalStoragePersistenceOptions {
  storage?: MinimalStorage | null;
  readLegacyIdb?: () => Promise<EngineSnapshot | null>;
  evictSpriteCache?: () => void;
  onSaveError?: (message: string | null) => void;
  listenWindowStorage?: boolean;
}

function isValidSnapshot(value: unknown): value is EngineSnapshot {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { version?: unknown }).version === 1 &&
    typeof (value as { profiles?: unknown }).profiles === 'object' &&
    (value as { profiles?: unknown }).profiles !== null
  );
}

function safeGetItem(storage: MinimalStorage | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function readSeq(storage: MinimalStorage | null): number {
  const raw = safeGetItem(storage, LOCAL_SAVE_SEQ_KEY);
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function readSnapshotFromStorage(storage: MinimalStorage | null): EngineSnapshot | null {
  const raw = safeGetItem(storage, LOCAL_SAVE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isValidSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Strips cloud matchmaking caches and stale receipts so single-player saves stay
 * compact (~30-180 KB) well within mobile localStorage 5 MB quotas.
 */
export function compactSnapshotForLocalStorage(
  snapshot: EngineSnapshot,
  opts?: { aggressive?: boolean; activeProfileId?: string | null }
): EngineSnapshot {
  const aggressive = Boolean(opts?.aggressive);
  const rawProfiles = snapshot.profiles ?? {};
  const rawTokens = snapshot.tokens ?? {};
  const rawRuns = snapshot.runs ?? {};
  const rawRevisions = snapshot.actionRevisions ?? {};

  const activeId = opts?.activeProfileId && rawProfiles[opts.activeProfileId] ? opts.activeProfileId : null;

  const profiles: EngineSnapshot['profiles'] = {};
  const tokens: EngineSnapshot['tokens'] = {};
  const runs: EngineSnapshot['runs'] = {};
  const actionRevisions: EngineSnapshot['actionRevisions'] = {};

  const keptProfileIds = aggressive && activeId ? [activeId] : Object.keys(rawProfiles);
  for (const pid of keptProfileIds) {
    if (rawProfiles[pid]) profiles[pid] = structuredClone(rawProfiles[pid]);
    if (rawTokens[pid]) tokens[pid] = rawTokens[pid];
    if (rawRuns[pid]) runs[pid] = structuredClone(rawRuns[pid]);
    if (rawRevisions[pid]) actionRevisions[pid] = rawRevisions[pid];
  }

  const keptSet = new Set(keptProfileIds);

  if (aggressive) {
    return {
      version: 1,
      profiles,
      tokens,
      runs,
      leaderboard: [],
      hofChampions: [],
      victoryLapRankings: [],
      transferCodes: [],
      actionRevisions,
      actionReceipts: [],
      routeRerolls: [],
      nextReceiptSeq: typeof snapshot.nextReceiptSeq === 'number' && snapshot.nextReceiptSeq >= 1 ? snapshot.nextReceiptSeq : 1,
    };
  }

  // Keep only the local player's own Hall of Fame records (never persist the 60-team cloud Victory Lap pool)
  const hofCountByProfile = new Map<string, number>();
  const hofChampions = (Array.isArray(snapshot.hofChampions) ? snapshot.hofChampions : [])
    .filter((c) => c && typeof c.profileId === 'string' && keptSet.has(c.profileId))
    .sort((a, b) => String(b.clearedAt ?? '').localeCompare(String(a.clearedAt ?? '')))
    .filter((c) => {
      const count = hofCountByProfile.get(c.profileId) ?? 0;
      if (count >= MAX_LOCAL_HOF_PER_PROFILE) return false;
      hofCountByProfile.set(c.profileId, count + 1);
      return true;
    })
    .map((c) => structuredClone(c));

  const leaderboard = (Array.isArray(snapshot.leaderboard) ? snapshot.leaderboard : [])
    .filter((l) => l && typeof l.profileId === 'string' && keptSet.has(l.profileId))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, MAX_LOCAL_LEADERBOARD)
    .map((l) => structuredClone(l));

  const victoryLapRankings = (Array.isArray(snapshot.victoryLapRankings) ? snapshot.victoryLapRankings : [])
    .filter((r) => r && typeof r.profileId === 'string' && keptSet.has(r.profileId))
    .sort((a, b) => (b.bestStreak ?? 0) - (a.bestStreak ?? 0))
    .slice(0, MAX_LOCAL_VICTORY_LAP_RANKINGS)
    .map((r) => structuredClone(r));

  // Keep only route rerolls belonging to currently active runs so mid-route paid incense survives refresh
  const activeRunKeys = new Set<string>();
  for (const run of Object.values(runs)) {
    if (run && run.status === 'ACTIVE' && run.activeNodeId) {
      activeRunKeys.add(`${run.id}:${run.stage}:${run.activeNodeId}`);
    }
  }
  const routeRerolls = (Array.isArray(snapshot.routeRerolls) ? snapshot.routeRerolls : [])
    .filter((rr) => rr && activeRunKeys.has(`${rr.runId}:${rr.stage}:${rr.nodeId}`))
    .map((rr) => structuredClone(rr));
  const neededReceiptSeqs = new Set(routeRerolls.map((rr) => rr.receiptSeq));
  const actionReceipts = (Array.isArray(snapshot.actionReceipts) ? snapshot.actionReceipts : [])
    .filter((r) => r && keptSet.has(r.profileId) && neededReceiptSeqs.has(r.seq))
    .map((r) => structuredClone(r));

  return {
    version: 1,
    profiles,
    tokens,
    runs,
    leaderboard,
    hofChampions,
    victoryLapRankings,
    transferCodes: [],
    actionRevisions,
    actionReceipts,
    routeRerolls,
    nextReceiptSeq: typeof snapshot.nextReceiptSeq === 'number' && snapshot.nextReceiptSeq >= 1 ? snapshot.nextReceiptSeq : 1,
  };
}

/**
 * One-time read-only lift from the legacy IndexedDB database so existing local-first
 * players seamlessly move into synchronous localStorage without losing progress.
 * Closes the IDB handle immediately and never writes to IndexedDB again.
 */
function readLegacyIndexedDbOnce(): Promise<EngineSnapshot | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    let openedDb: IDBDatabase | null = null;
    const finish = (val: EngineSnapshot | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        openedDb?.close();
      } catch {
        // ignore close errors
      }
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), LEGACY_IDB_TIMEOUT_MS);
    try {
      const req = indexedDB.open(LEGACY_IDB_NAME, LEGACY_IDB_VERSION);
      req.onupgradeneeded = () => {
        // Brand-new browser with no prior IndexedDB save: abort upgrade instead of creating an empty DB
        try {
          req.transaction?.abort();
        } catch {
          // ignore
        }
        finish(null);
      };
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
      req.onsuccess = () => {
        const db = req.result;
        openedDb = db;
        if (!db.objectStoreNames.contains(LEGACY_IDB_STORE)) {
          finish(null);
          return;
        }
        try {
          const tx = db.transaction(LEGACY_IDB_STORE, 'readonly');
          const store = tx.objectStore(LEGACY_IDB_STORE);
          const getReq = store.get(LEGACY_IDB_SNAPSHOT_KEY);
          getReq.onsuccess = () => {
            const val = getReq.result as unknown;
            finish(isValidSnapshot(val) ? val : null);
          };
          getReq.onerror = () => finish(null);
          tx.onerror = () => finish(null);
          tx.onabort = () => finish(null);
        } catch {
          finish(null);
        }
      };
    } catch {
      finish(null);
    }
  });
}

function defaultEvictSpriteCache(): void {
  try {
    void globalThis.caches?.delete?.(SPRITE_CACHE_NAME).catch(() => {});
  } catch {
    // ignore unsupported Cache Storage API
  }
}

function resolveDefaultStorage(): MinimalStorage | null {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Pure synchronous localStorage persistence with:
 * - Zero async IndexedDB connections (immune to iOS/WeChat background handle disconnects)
 * - Strict monotonic sequence numbers + synchronous pre-request cross-tab sync (prevents stale tabs from rolling back newer tabs)
 * - Compact serialization & QuotaExceededError self-healing + visible save failure alerting (never silently swallows write errors)
 * - One-time read-only migration lift from legacy IndexedDB on first boot
 */
export async function createBrowserLocalStoragePersistence(
  options?: LocalStoragePersistenceOptions
): Promise<BrowserPersistenceHandle> {
  const storage = options?.storage !== undefined ? options.storage : resolveDefaultStorage();
  const readLegacyIdb = options?.readLegacyIdb ?? readLegacyIndexedDbOnce;
  const evictSpriteCache = options?.evictSpriteCache ?? defaultEvictSpriteCache;
  const reportSaveError = options?.onSaveError ?? setLocalStorageSaveError;
  const listenWindowStorage = options?.listenWindowStorage ?? typeof window !== 'undefined';

  let cached: EngineSnapshot | null = readSnapshotFromStorage(storage);
  let loadedSeq = cached ? Math.max(1, readSeq(storage)) : readSeq(storage);
  const externalListeners = new Set<(snap: EngineSnapshot) => void>();

  const writeSync = (payload: EngineSnapshot, nextSeq: number): boolean => {
    if (!storage) return false;
    const serialized = JSON.stringify(payload);
    // Write snapshot payload first, then advance monotonic sequence so sibling tabs
    // never observe an advanced seq paired with an older payload.
    storage.setItem(LOCAL_SAVE_KEY, serialized);
    storage.setItem(LOCAL_SAVE_SEQ_KEY, String(nextSeq));
    return storage.getItem(LOCAL_SAVE_SEQ_KEY) === String(nextSeq);
  };

  // One-time read-only lift from legacy IndexedDB if localStorage save key does not exist yet
  if (!cached && storage) {
    const legacySnapshot = await readLegacyIdb();
    // Re-check localStorage after awaiting IDB in case a sibling tab already wrote first
    const raceSnapshot = readSnapshotFromStorage(storage);
    if (raceSnapshot) {
      cached = raceSnapshot;
      loadedSeq = Math.max(1, readSeq(storage));
    } else if (legacySnapshot && Object.keys(legacySnapshot.profiles ?? {}).length > 0) {
      const compacted = compactSnapshotForLocalStorage(legacySnapshot);
      const nextSeq = Math.max(readSeq(storage), 0) + 1;
      try {
        if (!writeSync(compacted, nextSeq)) {
          throw new Error('localStorage migration write verification failed');
        }
        cached = compacted;
        loadedSeq = nextSeq;
        reportSaveError(null);
      } catch {
        evictSpriteCache();
        const emergency = compactSnapshotForLocalStorage(legacySnapshot, {
          aggressive: true,
          activeProfileId: safeGetItem(storage, 'rogue_profile_id'),
        });
        try {
          if (writeSync(emergency, nextSeq)) {
            cached = emergency;
            loadedSeq = nextSeq;
            reportSaveError(null);
          } else {
            cached = emergency;
            reportSaveError(LOCAL_SAVE_ERROR_MESSAGE);
          }
        } catch {
          cached = emergency;
          reportSaveError(LOCAL_SAVE_ERROR_MESSAGE);
        }
      }
    }
  }

  const syncIfNewer = (): EngineSnapshot | null => {
    if (!storage) return null;
    const storedSeq = readSeq(storage);
    const hasNewSeq = storedSeq > loadedSeq;
    const hydratedFromEmpty = !cached && storedSeq >= 1;
    if (!hasNewSeq && !hydratedFromEmpty) return null;
    const fresh = readSnapshotFromStorage(storage);
    if (!fresh) return null;
    cached = fresh;
    loadedSeq = Math.max(storedSeq, 1);
    return structuredClone(fresh);
  };

  const notifyExternal = (fresh: EngineSnapshot) => {
    for (const listener of externalListeners) {
      try {
        listener(structuredClone(fresh));
      } catch {
        // isolate listener failures
      }
    }
  };

  const onStorageEvent = (event: StorageEvent) => {
    if (event.key !== null && event.key !== LOCAL_SAVE_KEY && event.key !== LOCAL_SAVE_SEQ_KEY) return;
    const fresh = syncIfNewer();
    if (fresh) notifyExternal(fresh);
  };

  if (listenWindowStorage && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorageEvent);
  }

  const persistence: GameEnginePersistence = {
    load() {
      return cached ? structuredClone(cached) : null;
    },
    save(snapshot: EngineSnapshot) {
      const compacted = compactSnapshotForLocalStorage(snapshot);
      const nextSeq = Math.max(loadedSeq, readSeq(storage)) + 1;
      if (!storage) {
        cached = compacted;
        reportSaveError(LOCAL_SAVE_ERROR_MESSAGE);
        return;
      }
      try {
        if (!writeSync(compacted, nextSeq)) {
          throw new Error('localStorage write verification failed');
        }
        cached = compacted;
        loadedSeq = nextSeq;
        reportSaveError(null);
        return;
      } catch {
        // Self-heal quota exhaustion: evict sprite cache, prune non-active profiles & caches, retry once
        evictSpriteCache();
        const emergency = compactSnapshotForLocalStorage(snapshot, {
          aggressive: true,
          activeProfileId: safeGetItem(storage, 'rogue_profile_id'),
        });
        try {
          if (!writeSync(emergency, nextSeq)) {
            throw new Error('localStorage emergency write verification failed');
          }
          cached = emergency;
          loadedSeq = nextSeq;
          reportSaveError(null);
          return;
        } catch {
          cached = compacted;
          reportSaveError(LOCAL_SAVE_ERROR_MESSAGE);
        }
      }
    },
  };

  return {
    persistence,
    async flush() {
      // Synchronous persistence: every save is already committed before save() returns.
    },
    syncIfNewer,
    getLoadedSeq() {
      return loadedSeq;
    },
    onExternalUpdate(cb: (snapshot: EngineSnapshot) => void) {
      externalListeners.add(cb);
      return () => {
        externalListeners.delete(cb);
      };
    },
    dispose() {
      if (listenWindowStorage && typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorageEvent);
      }
      externalListeners.clear();
    },
  };
}
