import type { LocalApp, LocalProfileStore } from '@rogue/game-engine';
import type { PlayerProfile, RunState } from '@rogue/shared';
import {
  createCloudSyncBridge,
  fetchCloudVictoryLapPool,
  type RawFetchFn,
} from './cloudSync';
import {
  createBrowserLocalStoragePersistence,
  type BrowserPersistenceHandle,
} from './localStoragePersistence';
import { jsonResponse } from '../utils/jsonResponse';

interface EngineRuntime {
  app: LocalApp;
  store: LocalProfileStore;
  persistence: BrowserPersistenceHandle;
  syncFromStorageIfNewer: () => void;
  setAiConfig: (raw: unknown) => void;
  sanitizeImportedProfile: (
    incoming: Partial<PlayerProfile>,
    opts: { signed: boolean; safeProfileId: string }
  ) => PlayerProfile;
  sanitizeImportedRun: (raw: unknown, safeProfileId: string) => RunState | null;
  healStuckVictoryLapOpponent: (store: LocalProfileStore, profileId: string) => RunState | null;
}

async function syncVictoryLapPoolFromCloud(
  rawFetch: RawFetchFn,
  runtime: EngineRuntime
): Promise<boolean> {
  const pool = await fetchCloudVictoryLapPool(rawFetch, undefined, 5000);
  if (pool && pool.length > 0) {
    runtime.store.setCachedHallOfFamePool(pool);
    return true;
  }
  return false;
}

let runtimePromise: Promise<EngineRuntime> | null = null;
let aiConfigFetchedOnce = false;

async function ensureRuntime(rawFetch: RawFetchFn): Promise<EngineRuntime> {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const [engineMod, persistenceHandle] = await Promise.all([
        import('@rogue/game-engine'),
        createBrowserLocalStoragePersistence(),
      ]);
      const cloudBridge = createCloudSyncBridge(rawFetch);
      const store = new engineMod.LocalProfileStore(persistenceHandle.persistence, cloudBridge);
      persistenceHandle.onExternalUpdate((freshSnapshot) => {
        store.replaceFromSnapshot(freshSnapshot);
      });
      const syncFromStorageIfNewer = () => {
        const freshSnapshot = persistenceHandle.syncIfNewer();
        if (freshSnapshot) {
          store.replaceFromSnapshot(freshSnapshot);
        }
      };
      const app = await engineMod.createLocalGameEngine(store, { localMode: true });
      return {
        app,
        store,
        persistence: persistenceHandle,
        syncFromStorageIfNewer,
        setAiConfig: (raw: unknown) => {
          engineMod.setLocalAiRemoteConfig(raw);
        },
        sanitizeImportedProfile: engineMod.sanitizeImportedProfile,
        sanitizeImportedRun: engineMod.sanitizeImportedRun,
        healStuckVictoryLapOpponent: engineMod.healStuckVictoryLapOpponent,
      };
    })().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

function getHeader(init: RequestInit | undefined, name: string): string | undefined {
  if (!init?.headers) return undefined;
  const target = name.toLowerCase();
  if (init.headers instanceof Headers) {
    return init.headers.get(name) ?? undefined;
  }
  if (Array.isArray(init.headers)) {
    const found = init.headers.find(([k]) => k.toLowerCase() === target);
    return found?.[1];
  }
  for (const [k, v] of Object.entries(init.headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return undefined;
}

async function tryCloudWithLocalFallback(
  rawFetch: RawFetchFn,
  runtime: EngineRuntime,
  apiPath: string,
  init?: RequestInit,
  onCloudJson?: (json: unknown) => void,
  timeoutMs = 5000
): Promise<Response> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    init?.signal?.addEventListener('abort', onAbort, { once: true });
    let res: Response;
    try {
      res = await rawFetch(apiPath, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      init?.signal?.removeEventListener('abort', onAbort);
    }
    if (res.status === 304) return res;
    if (res.ok) {
      if (onCloudJson) {
        try {
          const cloned = res.clone();
          const data = await cloned.json();
          onCloudJson(data);
        } catch {
          // ignore non-json
        }
      }
      return res;
    }
  } catch {
    // offline or cloud unreachable -> fall back cleanly to local cache
  }
  return runtime.app.handleFetch(apiPath, init);
}

/**
 * Pure-local single-player engine with optional cloud cross-user features:
 * - Routes all single-player gameplay/hub/save endpoints to the local browser engine (synchronous localStorage)
 * - Syncs monotonic localStorage sequence before every request so stale background tabs can never overwrite newer tabs
 * - Routes cross-user endpoints (leaderboard, Hall of Fame, 10-min transfer relay, AI hot config)
 *   to the ultra-slim server with graceful offline fallback
 */
export async function dispatchHybridApiRequest(
  apiPath: string,
  init: RequestInit | undefined,
  rawFetch: RawFetchFn
): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const qIdx = apiPath.indexOf('?');
  const pathname = qIdx >= 0 ? apiPath.slice(0, qIdx) : apiPath;

  const runtime = await ensureRuntime(rawFetch);
  runtime.syncFromStorageIfNewer();

  // Trigger a single background AI hot-config sync after boot (bounded by 5s timeout)
  if (!aiConfigFetchedOnce && pathname !== '/api/ai-config') {
    aiConfigFetchedOnce = true;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    void rawFetch('/api/ai-config', { method: 'GET', ...(ctrl ? { signal: ctrl.signal } : {}) })
      .then(async (res) => {
        if (res.ok) {
          runtime.setAiConfig(await res.json());
        }
      })
      .catch(() => {})
      .finally(() => {
        if (timer) clearTimeout(timer);
      });
  }

  // 0. Health probe: check slim-cloud first (short 2.5s timeout), cleanly falling back to local engine offline
  if (method === 'GET' && pathname === '/api/health') {
    return tryCloudWithLocalFallback(rawFetch, runtime, apiPath, init, undefined, 2500);
  }

  // 1. Cloud AI hot config (with local fallback + live sync into local engine)
  if (method === 'GET' && pathname === '/api/ai-config') {
    aiConfigFetchedOnce = true;
    return tryCloudWithLocalFallback(rawFetch, runtime, apiPath, init, (cfg) => {
      runtime.setAiConfig(cfg);
    });
  }

  // 2. Cloud cross-user leaderboards & Hall of Fame (with offline local fallback)
  if (
    method === 'GET' &&
    (pathname === '/api/leaderboard' ||
      pathname === '/api/victory-lap/leaderboard' ||
      pathname === '/api/hall-of-fame' ||
      /^\/api\/profile\/[^/]+\/leaderboard$/.test(pathname))
  ) {
    return tryCloudWithLocalFallback(rawFetch, runtime, apiPath, init);
  }

  // 3. Cross-device transfer code: upload local save snapshot to slim 10-min relay
  const transferCreateMatch =
    method === 'POST' ? pathname.match(/^\/api\/profile\/([^/]+)\/transfer-code$/) : null;
  if (transferCreateMatch) {
    const profileId = decodeURIComponent(transferCreateMatch[1]);
    const token = getHeader(init, 'X-Profile-Token');
    const profile = runtime.store.get(profileId);
    if (!profile) {
      return jsonResponse({ error: '存档不存在' }, { status: 404 });
    }
    if (runtime.store.hasToken(profileId) && !runtime.store.verifyToken(profileId, token)) {
      return jsonResponse({ error: '身份凭证无效，请刷新页面或重新导入存档' }, { status: 401 });
    }
    const activeRun = runtime.store.getActiveRun(profileId);
    try {
      return await rawFetch('/api/transfer/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile, activeRun, ...(token ? { authToken: token } : {}) }),
        signal: init?.signal,
      });
    } catch {
      return jsonResponse({ error: '当前离线，无法生成跨设备引继码，请改用本地导出 JSON 备份' }, { status: 503 });
    }
  }

  // 4. Cross-device transfer preview: pure slim server lookup
  if (method === 'POST' && pathname === '/api/profile/transfer-preview') {
    try {
      return await rawFetch(apiPath, init);
    } catch {
      return jsonResponse({ error: '无法连接云端引继服务，请检查网络后重试' }, { status: 503 });
    }
  }

  // 5. Cross-device transfer redeem: fetch from slim relay -> import into local storage!
  if (method === 'POST' && pathname === '/api/profile/transfer-redeem') {
    let cloudRes: Response;
    try {
      cloudRes = await rawFetch(apiPath, init);
    } catch {
      return jsonResponse({ error: '无法连接云端引继服务，请检查网络后重试' }, { status: 503 });
    }
    if (!cloudRes.ok) {
      return cloudRes;
    }
    const payload = (await cloudRes.json()) as {
      ok?: boolean;
      profile?: PlayerProfile;
      activeRun?: RunState | null;
      authToken?: string;
    };
    if (!payload?.profile || typeof payload.profile.id !== 'string') {
      return jsonResponse({ error: '引继数据格式无效' }, { status: 502 });
    }
    runtime.syncFromStorageIfNewer();
    const sanitized = runtime.sanitizeImportedProfile(payload.profile, {
      signed: true,
      safeProfileId: payload.profile.id,
    });
    const activeRun = runtime.sanitizeImportedRun(payload.activeRun, sanitized.id);
    const imported = runtime.store.importCloudSave(sanitized, activeRun, payload.authToken);
    return jsonResponse(
      {
        ok: true,
        profile: imported.profile,
        authToken: imported.token,
        hasActiveRun: Boolean(activeRun && activeRun.status === 'ACTIVE'),
      },
      {
        status: 200,
        headers: { 'X-Action-Revision': imported.revision },
      }
    );
  }

  // 6. Refresh online Hall of Fame pool before Victory Lap start/report & auto-heal any stuck Victory Lap on load
  const currentRunMatch = method === 'GET' ? pathname.match(/^\/api\/runs\/current\/([^/]+)$/) : null;
  if (currentRunMatch) {
    const profileId = decodeURIComponent(currentRunMatch[1]);
    const currentRun = runtime.store.getActiveRun(profileId);
    if (currentRun?.status === 'ACTIVE' && currentRun.victoryLap?.active) {
      const needsHeal = !currentRun.victoryLap.currentOpponent;
      const emptyPool = runtime.store.getActiveHallOfFameChampions().length === 0;
      if (needsHeal || emptyPool) {
        await syncVictoryLapPoolFromCloud(rawFetch, runtime);
        runtime.syncFromStorageIfNewer();
        if (needsHeal) {
          runtime.healStuckVictoryLapOpponent(runtime.store, profileId);
        }
      }
    }
  }

  if (
    method === 'POST' &&
    /^\/api\/runs\/[^/]+\/(?:once\/)?victory-lap(?:\/report)?$/.test(pathname)
  ) {
    await syncVictoryLapPoolFromCloud(rawFetch, runtime);
    runtime.syncFromStorageIfNewer();
  }

  // 7. Default: all single-player gameplay/hub/run endpoints execute locally synchronously in <2ms!
  return runtime.app.handleFetch(apiPath, init);
}

export async function flushLocalGameEngine(): Promise<void> {
  if (!runtimePromise) return;
  const runtime = await runtimePromise;
  await runtime.persistence.flush();
}
