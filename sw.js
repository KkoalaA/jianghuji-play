'use strict';
const CACHE_PREFIX = "jh-cache-";
const CACHE_NAME = "jh-cache-a7bdda9d22";
const CORE_URLS = [
  "./",
  "./assets/index-D27o_37T.css",
  "./assets/index-QtogC1hp.js",
  "./icons/fan192.png",
  "./icons/fan512.png",
  "./index.html",
  "./manifest.webmanifest"
];
const MEDIA_URLS = [
  "./assets/common/lake.webp",
  "./assets/demo-chuncha/boat.webp",
  "./assets/demo-chuncha/friends.webp",
  "./assets/demo-chuncha/gu.webp",
  "./assets/demo-chuncha/jade.webp",
  "./assets/demo-chuncha/lu.webp",
  "./assets/demo-chuncha/pei.webp",
  "./assets/demo-chuncha/qian.webp",
  "./assets/demo-chuncha/rare.webp",
  "./assets/demo-chuncha/river.webp",
  "./assets/demo-chuncha/tang.webp",
  "./assets/demo-chuncha/tea.webp",
  "./assets/demo-chuncha/wen.webp"
];

async function warmMediaSequentially() {
  const cache = await caches.open(CACHE_NAME);
  for (const url of MEDIA_URLS) {
    try {
      const existing = await cache.match(url, { ignoreSearch: true });
      if (existing) continue;
      const response = await fetch(url);
      if (response && response.ok) {
        await cache.put(url, response.clone());
      }
    } catch {
      // Ignore individual weak-network failures; images will be cached on demand.
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_URLS);
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
      // Warm heavy images sequentially in background without blocking install or first paint.
      warmMediaSequentially().catch(() => {});
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('./index.html', { ignoreSearch: true });
          if (cached) return cached;
          return caches.match('./', { ignoreSearch: true });
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      });
    }),
  );
});
