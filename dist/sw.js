/* Basketball Official Scoreboard — lightweight offline service worker */
const CACHE_VERSION = 'v1';
const CORE_CACHE = `bos-core-${CACHE_VERSION}`;
const RUNTIME_CACHE = `bos-runtime-${CACHE_VERSION}`;

const PRECACHE_MANIFEST = ["/","/index.html","/assets/index-D79VQwCF.js","/assets/index-DYWI1FP7.css","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/icon-192.png","/icons/icon-512.png","/icons/icon-maskable-512.png","/icons/icon.svg","/manifest.json","/sounds/Charge SFX.mp3","/sounds/Defense.mp3","/sounds/Official NBA Horn SFX - Rambie.mp3","/sounds/SHOT CLOCK SOUND EFFECT HD 🏀 (NO COPYRIGHT) - SOUND EFFECTS HD.mp3","/sounds/Score.mp3"];
const PRECACHE_ASSETS = Array.isArray(PRECACHE_MANIFEST)
  ? PRECACHE_MANIFEST
  : ['/', '/index.html', '/manifest.json'];

const RUNTIME_PATHS = ['/assets/'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CORE_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CORE_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) {
    const cache = await caches.open(RUNTIME_CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CORE_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    return (
      (await caches.match('/index.html')) ||
      (await cache.match(request)) ||
      Response.error()
    );
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__scoreboard/')) return;
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  const isAsset =
    RUNTIME_PATHS.some((path) => url.pathname.startsWith(path)) ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.json';

  if (isAsset) {
    event.respondWith(
      cacheFirst(request).catch(
        async () => (await caches.match(request)) || Response.error(),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request)),
  );
});
