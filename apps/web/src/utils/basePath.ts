import { resolveAction } from '@rogue/shared';
import { actions, type CheckApplied } from './actionClient';
import { dispatchHybridApiRequest } from '../local/hybridTransport';

const nativeFetch: typeof window.fetch | null =
  typeof window !== 'undefined' && typeof window.fetch === 'function' ? window.fetch.bind(window) : null;

function isLocalEngineEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.VITE_FORCE_REMOTE_API === '1') return false;
  if ((window as unknown as { __ROGUE_FORCE_REMOTE_API__?: boolean }).__ROGUE_FORCE_REMOTE_API__) return false;
  return true;
}

if (isLocalEngineEnabled()) {
  actions.setLocalMode(true);
}

function stripAppBase(pathname: string): string {
  if (APP_BASE && pathname.startsWith(`${APP_BASE}/`)) {
    return pathname.slice(APP_BASE.length);
  }
  return pathname;
}

function rawCloudFetch(apiPath: string, init?: RequestInit): Promise<Response> {
  const fetcher = nativeFetch ?? window.fetch.bind(window);
  return fetcher(withBase(apiPath), attachProfileAuthHeader(init));
}

/**
 * Resolves the deployment base prefix ("" in root dev or "/rogue" in subpath deploy).
 * Self-heals via window.location.pathname if a subpath deploy is ever built with default BASE_URL="/".
 */
function resolveAppBase(): string {
  const envBase = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/').replace(/\/+$/, '');
  if (envBase) return envBase;
  if (typeof window !== 'undefined') {
    const p = window.location.pathname || '';
    if (p === '/rogue' || p.startsWith('/rogue/')) {
      return '/rogue';
    }
  }
  return '';
}

export const APP_BASE = resolveAppBase();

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

function isApiPath(pathname: string): boolean {
  return pathname.startsWith('/api/') || (Boolean(APP_BASE) && pathname.startsWith(`${APP_BASE}/api/`));
}

function attachProfileAuthHeader(init?: RequestInit, fallbackHeaders?: HeadersInit): RequestInit | undefined {
  try {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('rogue_profile_token') : null;
    const profileId = typeof localStorage !== 'undefined' ? localStorage.getItem('rogue_profile_id') : null;
    if (!token && !profileId) return init;
    const headers = new Headers(init?.headers ?? fallbackHeaders);
    if (token && !headers.has('X-Profile-Token')) {
      headers.set('X-Profile-Token', token);
    }
    if (profileId && !headers.has('X-Profile-Id')) {
      headers.set('X-Profile-Id', profileId);
    }
    return { ...init, headers };
  } catch {
    return init;
  }
}

/**
 * Explicit API fetch helper immune to browser extensions overwriting window.fetch:
 * - Always resolves subpath prefix (e.g. "/api/..." -> "/rogue/api/...") before calling fetch
 * - Always attaches X-Profile-Token from localStorage for authenticated save endpoints
 */
export function baseRequest(input: string | URL, init?: RequestInit): Promise<Response> {
  let target: string | URL = input;
  let needsAuth = false;
  let apiPathWithQuery: string | null = null;

  if (typeof input === 'string') {
    if (isApiPath(input)) {
      needsAuth = true;
      apiPathWithQuery = stripAppBase(input);
      target = withBase(input);
    }
  } else if (input instanceof URL) {
    if (typeof window !== 'undefined' && input.origin === window.location.origin && isApiPath(input.pathname)) {
      needsAuth = true;
      apiPathWithQuery = `${stripAppBase(input.pathname)}${input.search}`;
      const nextUrl = new URL(input.toString());
      nextUrl.pathname = withBase(nextUrl.pathname);
      target = nextUrl;
    }
  }

  const nextInit = needsAuth ? attachProfileAuthHeader(init) : init;
  if (apiPathWithQuery && isLocalEngineEnabled()) {
    return dispatchHybridApiRequest(apiPathWithQuery, nextInit, rawCloudFetch);
  }
  const fetcher = nativeFetch ?? window.fetch.bind(window);
  return fetcher(target, nextInit);
}

function routeRequest(input: string | URL, init: RequestInit | undefined, defer: boolean, checkApplied?: CheckApplied) {
  if (isLocalEngineEnabled()) {
    return baseRequest(input, init);
  }
  if (init?.method?.toUpperCase() === 'POST') {
    const path = typeof input === 'string' ? input :
      input.origin === window.location.origin ? input.pathname : '';
    const match = resolveAction(APP_BASE && path.startsWith(APP_BASE + '/') ? path.slice(APP_BASE.length) : path);
    if (match) return actions.submit(baseRequest, match, init, defer, checkApplied);
  }
  if (typeof input === 'string' && (
    /^\/api\/runs\//.test(input) || /^\/api\/profile\/[^/]+$/.test(input) ||
    /^\/api\/profile\/[^/]+\/(?!export|transfer)/.test(input)
  ) && !/^\/api\/profile\/(?:import|transfer)/.test(input)) {
    return actions.observe(baseRequest, input, init ?? {});
  }
  return baseRequest(input, init);
}

export function apiFetch(input: string | URL, init?: RequestInit, checkApplied?: CheckApplied) {
  return routeRequest(input, init, false, checkApplied);
}

export function checkpointFetch(input: string, init: RequestInit) {
  return routeRequest(input, init, true);
}

let fetchShimInstalled = false;

/**
 * Defense-in-depth fallback shim on window.fetch for any third-party or legacy caller.
 * Application code should always call apiFetch() directly.
 */
export function installBaseFetchShim(): void {
  if (fetchShimInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  fetchShimInstalled = true;
  const origFetch = window.fetch.bind(window);

  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    let nextInput: RequestInfo | URL = input;
    let isApi = false;
    let reqHeaders: HeadersInit | undefined;

    if (typeof input === 'string') {
      isApi = isApiPath(input);
      if (isApi && APP_BASE && input.startsWith('/api/')) {
        nextInput = withBase(input);
      }
    } else if (input instanceof URL) {
      if (input.origin === window.location.origin && isApiPath(input.pathname)) {
        isApi = true;
        if (APP_BASE && input.pathname.startsWith('/api/')) {
          const nextUrl = new URL(input.toString());
          nextUrl.pathname = withBase(nextUrl.pathname);
          nextInput = nextUrl;
        }
      }
    } else if (typeof Request !== 'undefined' && input instanceof Request) {
      reqHeaders = input.headers;
      try {
        const parsed = new URL(input.url);
        if (parsed.origin === window.location.origin && isApiPath(parsed.pathname)) {
          isApi = true;
          if (APP_BASE && parsed.pathname.startsWith('/api/')) {
            parsed.pathname = withBase(parsed.pathname);
            nextInput = new Request(parsed.toString(), input);
          }
        }
      } catch {
        // ignore invalid Request URL
      }
    }

    if (isApi) {
      return origFetch(nextInput, attachProfileAuthHeader(init, reqHeaders));
    }
    return origFetch(nextInput, init);
  }) as typeof window.fetch;
}
