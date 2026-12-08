const CACHE = 'hero-v70-' + self.registration.scope;
const ESSENTIAL = [
  './index.html',
  './design70.css',
  './viewer64.js',
  './mock-core67.js',
  './mock-exam67.js',
  './memory-core68.js',
  './memory-trial68.js',
  './capture-view68.js',
  './asset-status70.js',
  './animated-art70.js',
  './manifest.webmanifest'
];
const OPTIONAL_IMAGES = [
  './icon-192.png',
  './icon-512.png',
  './art/3837baa96c56880d.gif',
  './art/memory-trial.webp',
  './art/mock-exam.webp',
  './art/ranks/rank-G.webp',
  './art/ranks/rank-F.webp',
  './art/ranks/rank-E.webp',
  './art/ranks/rank-D.webp',
  './art/ranks/rank-C.webp',
  './art/ranks/rank-B.webp',
  './art/ranks/rank-A.webp',
  './art/ranks/rank-S.webp',
  './art/ranks/rank-SS.webp',
  './art/ranks/rank-SSS.webp',
  './art/ranks/rank-infinity.webp',
  './art/4529ca9e63395025.webp',
  './art/455889ab3e9964f4.webp',
  './art/54278ab1a6c14bfc.webp',
  './art/6ada7639007e1fe3.webp',
  './art/89ec00355d57006f.webp',
  './art/af64de1def31b603.webp',
  './art/caebe2b701a2f7b3.webp'
];

const withinScope = path => new URL(path, self.registration.scope).href;
const index = withinScope('./index.html');
const shell = new Set(ESSENTIAL.map(withinScope));
const pictures = new Set(OPTIONAL_IMAGES.map(withinScope));

async function fetchOptional(url, cache) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(url, {cache:'reload', signal:controller.signal});
    if (!response.ok || !response.headers.get('Content-Type')?.toLowerCase().startsWith('image/')) {
      return Response.error();
    }
    // Keep the fetched response usable even if this device has no cache space.
    try { await cache.put(url, response.clone()); } catch (error) { console.warn(error); }
    return response;
  } catch {
    return Response.error();
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...shell].map(url => new Request(url, {cache:'reload'})));
    const response = await cache.match(index);
    if (!(await response.text()).includes('<meta name="hero-release" content="70">')) {
      throw new Error('App shell does not match release 70');
    }
    await Promise.allSettled([...pictures].map(url => fetchOptional(url, cache)));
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
  const optional = pictures.has(request.url);
  if (!navigation && !shell.has(request.url) && !optional) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(navigation ? index : request);
    return cached || (optional ? fetchOptional(request.url, cache) : Response.error());
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'asset-status70' || !event.ports[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      const available = await Promise.all(OPTIONAL_IMAGES.map(async path => ({
        path: path.slice(2),
        cached: Boolean(await cache.match(withinScope(path)))
      })));
      port.postMessage(available);
    } catch {
      port.postMessage(null);
    }
  })());
});
