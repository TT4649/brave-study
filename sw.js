const CACHE = 'hero-v68-' + self.registration.scope;
const FILES = [
  "./art/3837baa96c56880d.gif",
  './index.html',
  './design68.css',
  './viewer64.js',
  './mock-core67.js',
  './mock-exam67.js',
  './memory-core68.js',
  './memory-trial68.js',
  './capture-view68.js',
  './art/memory-trial.webp',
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


const index = new URL('./index.html', self.registration.scope).href;
const shell = FILES.map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(shell.map(url => new Request(url, { cache: 'reload' })));
    const response = await cache.match(index);
    if (!(await response.text()).includes('<meta name="hero-release" content="68">')) {
      throw new Error('App shell does not match release 68');
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const path = url.origin + url.pathname;
  const navigation = request.mode === 'navigate' &&
    (path === self.registration.scope || path === index);
  if (!navigation && !shell.includes(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(navigation ? index : request) || Response.error();
  })());
});
