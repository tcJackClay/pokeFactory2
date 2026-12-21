import { getPokemonSpriteUrls, type SpriteRequest } from '@rogue/assets/client';
import { APP_BASE, withBase } from './basePath';

const MAX_CACHE_ENTRIES = 2000;
const FAILED_URL_TTL_MS = 60_000;

const RESOLVED_SPRITE_CACHE = new Map<string, string>();
const FAILED_URL_MAP = new Map<string, number>();
const PRELOADED_KEYS = new Set<string>();

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => {
    FAILED_URL_MAP.clear();
    PRELOADED_KEYS.clear();
  });
}

const SKY_URL_RE =
  /^https:\/\/raw\.githubusercontent\.com\/SkyFangames\/La-Base-de-Sky\/main\/LA%20BASE%20DE%20SKY\/Graphics\/Pokemon\/(Front|Front%20shiny|Back|Back%20shiny)\/([A-Za-z0-9_-]+\.png)$/;
const SHOWDOWN_SPRITE_RE =
  /^https:\/\/play\.pokemonshowdown\.com\/sprites\/(gen5|gen5-shiny|gen5-back|gen5-back-shiny|ani|ani-shiny|ani-back|ani-back-shiny|dex|dex-shiny)\/([a-z0-9-]+\.(?:png|gif))$/;
const POKEAPI_SPRITE_RE =
  /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/master\/sprites\/(items\/[a-z0-9-]+\.png|pokemon\/(?:other\/official-artwork\/(?:shiny\/)?|back\/(?:shiny\/)?|shiny\/)?[0-9]+\.png)$/;
const SHOWDOWN_CRY_RE =
  /^https:\/\/play\.pokemonshowdown\.com\/audio\/cries\/([a-z0-9-]+\.mp3)$/;

const SKY_FOLDER_SLUG: Record<string, string> = {
  Front: 'front',
  'Front%20shiny': 'front-shiny',
  Back: 'back',
  'Back%20shiny': 'back-shiny',
};

function shouldUseCdnProxy(): boolean {
  const isProd = typeof import.meta !== 'undefined' && Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD);
  return isProd || APP_BASE === '/rogue';
}

/**
 * Rewrites allowlisted external sprite/cry CDN URLs to our same-origin Nginx disk-cached
 * proxy under `${APP_BASE}/cdn/...` in production, keeping local Vite dev & unit tests direct.
 */
export function toCdnProxyUrl(url: string, forceProxy?: boolean): string {
  if (!url) return url;
  if (!(forceProxy ?? shouldUseCdnProxy())) return url;

  const skyMatch = SKY_URL_RE.exec(url);
  if (skyMatch) {
    const folder = SKY_FOLDER_SLUG[skyMatch[1]];
    if (folder) return withBase(`/cdn/sky/${folder}/${skyMatch[2]}`);
  }

  const sdMatch = SHOWDOWN_SPRITE_RE.exec(url);
  if (sdMatch) {
    return withBase(`/cdn/sd/${sdMatch[1]}/${sdMatch[2]}`);
  }

  const pokeapiMatch = POKEAPI_SPRITE_RE.exec(url);
  if (pokeapiMatch) {
    return withBase(`/cdn/pokeapi/${pokeapiMatch[1]}`);
  }

  const cryMatch = SHOWDOWN_CRY_RE.exec(url);
  if (cryMatch) {
    return withBase(`/cdn/cries/${cryMatch[1]}`);
  }

  return url;
}

export function getSpriteCacheKey(req: SpriteRequest): string {
  return `${req.speciesId}|${req.dexNum ?? ''}|${req.shiny ? '1' : '0'}|${req.variant ?? 'sky-gen9'}`;
}

export function isSpriteUrlFailed(url: string): boolean {
  const ts = FAILED_URL_MAP.get(url);
  if (ts === undefined) return false;
  if (Date.now() - ts >= FAILED_URL_TTL_MS) {
    FAILED_URL_MAP.delete(url);
    return false;
  }
  return true;
}

export function markSpriteResolved(cacheKey: string, url: string): void {
  if (!cacheKey || !url) return;
  FAILED_URL_MAP.delete(url);
  if (RESOLVED_SPRITE_CACHE.size >= MAX_CACHE_ENTRIES && !RESOLVED_SPRITE_CACHE.has(cacheKey)) {
    const oldestKey = RESOLVED_SPRITE_CACHE.keys().next().value;
    if (oldestKey !== undefined) RESOLVED_SPRITE_CACHE.delete(oldestKey);
  }
  RESOLVED_SPRITE_CACHE.set(cacheKey, url);
}

export function markSpriteUrlFailed(url: string): void {
  if (!url) return;
  if (FAILED_URL_MAP.size >= MAX_CACHE_ENTRIES && !FAILED_URL_MAP.has(url)) {
    const oldestUrl = FAILED_URL_MAP.keys().next().value;
    if (oldestUrl !== undefined) FAILED_URL_MAP.delete(oldestUrl);
  }
  FAILED_URL_MAP.set(url, Date.now());
  for (const [key, cachedUrl] of RESOLVED_SPRITE_CACHE) {
    if (cachedUrl === url) {
      RESOLVED_SPRITE_CACHE.delete(key);
    }
  }
}

/**
 * Returns the ordered candidate URLs for a Pokémon sprite, rewritten to same-origin CDN proxy,
 * placing any previously resolved winning URL first and skipping recently failed URLs (60s TTL).
 */
export function getCachedSpriteUrls(req: SpriteRequest): { cacheKey: string; urls: string[] } {
  const cacheKey = getSpriteCacheKey(req);
  const rawUrls = getPokemonSpriteUrls(req).map((u) => toCdnProxyUrl(u));
  const filtered = rawUrls.filter((u) => !isSpriteUrlFailed(u));
  const winner = RESOLVED_SPRITE_CACHE.get(cacheKey);
  if (winner && !isSpriteUrlFailed(winner)) {
    return {
      cacheKey,
      urls: [winner, ...filtered.filter((u) => u !== winner)],
    };
  }
  return { cacheKey, urls: filtered.length > 0 ? filtered : rawUrls };
}

/**
 * Deduplicated background sprite preloader.
 * Resolves fallback chains ahead of time so battle switch-ins and blind-box reveals render in 0ms.
 */
export function preloadPokemonSprites(items: SpriteRequest[]): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;

  for (const item of items) {
    if (!item?.speciesId) continue;
    const { cacheKey, urls } = getCachedSpriteUrls(item);
    if (urls.length === 0 || PRELOADED_KEYS.has(cacheKey) || RESOLVED_SPRITE_CACHE.has(cacheKey)) {
      continue;
    }

    if (PRELOADED_KEYS.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = PRELOADED_KEYS.values().next().value;
      if (oldestKey !== undefined) PRELOADED_KEYS.delete(oldestKey);
    }
    PRELOADED_KEYS.add(cacheKey);

    const tryLoad = (idx: number) => {
      const url = urls[idx];
      if (!url) {
        PRELOADED_KEYS.delete(cacheKey);
        return;
      }
      if (isSpriteUrlFailed(url)) {
        tryLoad(idx + 1);
        return;
      }
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        markSpriteResolved(cacheKey, url);
      };
      img.onerror = () => {
        markSpriteUrlFailed(url);
        tryLoad(idx + 1);
      };
      img.src = url;
    };

    tryLoad(0);
  }
}
