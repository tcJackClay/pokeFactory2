const CACHE_NAME = 'emerald-rogue-sprites-v2';
const LEGACY_CACHE_PREFIX = 'emerald-rogue-sprites-';
const MAX_CACHE_ENTRIES = 1500;
const EVICT_BATCH_SIZE = 200;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(LEGACY_CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimCacheIfNeeded(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHE_ENTRIES) return;
    const toDelete = keys.slice(0, Math.min(EVICT_BATCH_SIZE, keys.length - MAX_CACHE_ENTRIES + EVICT_BATCH_SIZE));
    await Promise.all(toDelete.map((req) => cache.delete(req)));
  } catch {
    // Ignore storage quota errors
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;

  const url = new URL(req.url);
  const isSameOriginCdn =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/rogue/cdn/') || url.pathname.startsWith('/cdn/'));
  if (!isSameOriginCdn) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const resp = await fetch(req);
        // Strictly cache only HTTP 200 responses (never cache 404, 5xx, or opaque responses)
        if (resp.status === 200 && resp.type === 'basic') {
          cache.put(req, resp.clone()).then(() => trimCacheIfNeeded(cache)).catch(() => {});
        }
        return resp;
      } catch {
        return new Response('', { status: 504 });
      }
    })
  );
});
