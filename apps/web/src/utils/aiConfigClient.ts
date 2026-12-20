import {
  DEFAULT_AI_REMOTE_CONFIG,
  sanitizeAiRemoteConfig,
} from '@rogue/battle-adapter/battle';
import type { AiRemoteConfig } from '@rogue/shared';
import { apiFetch } from './basePath';

const STORAGE_KEY = 'rogue.aiConfig';
const REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface CachedAiConfigRecord {
  config: AiRemoteConfig;
  etag?: string;
  fetchedAt: number;
}

let memoryCache: CachedAiConfigRecord | null = null;
let inflightFetch: Promise<AiRemoteConfig> | null = null;

function readStorage(): CachedAiConfigRecord | null {
  if (memoryCache) return memoryCache;
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAiConfigRecord>;
    if (!parsed || typeof parsed !== 'object' || !parsed.config) return null;
    memoryCache = {
      config: sanitizeAiRemoteConfig(parsed.config),
      etag: typeof parsed.etag === 'string' ? parsed.etag : undefined,
      fetchedAt: typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : 0,
    };
    return memoryCache;
  } catch {
    return null;
  }
}

function writeStorage(record: CachedAiConfigRecord): void {
  memoryCache = record;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // quota / private mode
  }
}

/**
 * Synchronous read of latest cached (or built-in default) AI remote config.
 */
export function getCachedAiConfig(): AiRemoteConfig {
  const rec = readStorage();
  return rec ? rec.config : DEFAULT_AI_REMOTE_CONFIG;
}

/**
 * Fetches latest versioned AI config from `GET /api/ai-config` with ETag / 304 support.
 * Safe offline fallback: returns cached config or built-in default without throwing.
 */
export async function refreshAiConfig(force = false): Promise<AiRemoteConfig> {
  const existing = readStorage();
  const now = Date.now();
  if (!force && existing && now - existing.fetchedAt < REFRESH_INTERVAL_MS) {
    return existing.config;
  }
  if (inflightFetch) return inflightFetch;

  inflightFetch = (async () => {
    try {
      const headers: Record<string, string> = {};
      if (existing?.etag) {
        headers['If-None-Match'] = existing.etag;
      }
      const res = await apiFetch('/api/ai-config', { headers });
      if (res.status === 304 && existing) {
        writeStorage({ ...existing, fetchedAt: Date.now() });
        return existing.config;
      }
      if (!res.ok) {
        return existing?.config ?? DEFAULT_AI_REMOTE_CONFIG;
      }
      const raw = (await res.json()) as unknown;
      const sanitized = sanitizeAiRemoteConfig(raw);
      const etag = res.headers.get('etag') ?? undefined;
      writeStorage({ config: sanitized, etag, fetchedAt: Date.now() });
      return sanitized;
    } catch {
      return existing?.config ?? DEFAULT_AI_REMOTE_CONFIG;
    } finally {
      inflightFetch = null;
    }
  })();

  return inflightFetch;
}
