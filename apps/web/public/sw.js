const CACHE_NAME = 'emerald-rogue-sprites-v1';
const CACHEABLE_HOSTS = [
  'play.pokemonshowdown.com',
  'raw.githubusercontent.com',
];

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (!CACHEABLE_HOSTS.includes(url.hostname)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const resp = await fetch(req);
        if (resp.ok || resp.type === 'opaque') {
          cache.put(req, resp.clone());
        }
        return resp;
      } catch {
        return new Response('', { status: 504 });
      }
    })
  );
});
