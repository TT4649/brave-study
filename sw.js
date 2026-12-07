const CACHE = 'hero-v43.4-' + self.registration.scope;
const FILES = [
  "./art/3837baa96c56880d.gif",
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './art/4529ca9e63395025.webp',
  './art/455889ab3e9964f4.webp',
  './art/54278ab1a6c14bfc.webp',
  './art/6ada7639007e1fe3.webp',
  './art/89ec00355d57006f.webp',
  './art/af64de1def31b603.webp',
  './art/caebe2b701a2f7b3.webp'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(fetch(request, request.mode === 'navigate' ? { cache: 'no-cache' } : {}).catch(async () => {
    const cache = await caches.open(CACHE);
    const asset = await cache.match(request);
    if (asset) return asset;
    return request.mode === 'navigate' ? await cache.match('./index.html') : Response.error();
  }));
});
