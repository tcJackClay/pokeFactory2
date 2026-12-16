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
 * Patches window.fetch once at startup:
 * 1) Automatically attaches X-Profile-Token from localStorage on /api/ calls for save protection.
 * 2) When deployed under a subpath (APP_BASE !== ""), prefixes /api/... -> `${APP_BASE}/api/...`.
 */
export function installBaseFetchShim(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const origFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const isApiStr = typeof input === 'string' && (input.startsWith('/api/') || (APP_BASE && input.startsWith(`${APP_BASE}/api/`)));
    const isApiUrl =
      input instanceof URL &&
      input.origin === window.location.origin &&
      (input.pathname.startsWith('/api/') || (APP_BASE && input.pathname.startsWith(`${APP_BASE}/api/`)));

    let nextInput = input;
    if (APP_BASE) {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        nextInput = withBase(input);
      } else if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        const nextUrl = new URL(input.toString());
        nextUrl.pathname = withBase(nextUrl.pathname);
        nextInput = nextUrl;
      }
    }

    if (isApiStr || isApiUrl) {
      try {
        const token = localStorage.getItem('rogue_profile_token');
        if (token) {
          const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
          if (!headers.has('X-Profile-Token')) {
            headers.set('X-Profile-Token', token);
          }
          return origFetch(nextInput, { ...init, headers });
        }
      } catch {
        // ignore storage errors
      }
    }

    return origFetch(nextInput, init);
  }) as typeof window.fetch;
}
