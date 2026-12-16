/**
 * Normalizes Vite BASE_URL (e.g. "/" in local dev or "/rogue/" in subpath deploy)
 * into a prefix without trailing slash ("" or "/rogue").
 */
export const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

/**
 * Prefixes root-relative static asset or API paths with APP_BASE so both
 * root deploys ("/") and subpath deploys ("/rogue/") resolve identically.
 */
export function withBase(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!APP_BASE) return normalized;
  if (normalized === APP_BASE || normalized.startsWith(`${APP_BASE}/`)) return normalized;
  return `${APP_BASE}${normalized}`;
}

/**
 * Patches window.fetch once when deployed under a subpath (APP_BASE !== "")
 * so all fetch("/api/...") calls automatically route to `${APP_BASE}/api/...`.
 */
export function installBaseFetchShim(): void {
  if (!APP_BASE || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const origFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return origFetch(withBase(input), init);
    }
    if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
      const nextUrl = new URL(input.toString());
      nextUrl.pathname = withBase(nextUrl.pathname);
      return origFetch(nextUrl, init);
    }
    return origFetch(input, init);
  }) as typeof window.fetch;
}
