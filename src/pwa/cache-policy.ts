export const CACHE_PREFIX = 'jh-cache-';

export function normalizePrecachePath(relPath: string): string {
  const cleaned = relPath.replaceAll('\\', '/').replace(/^\.?\//, '');
  return cleaned ? `./${cleaned}` : './';
}

export function getOutdatedCacheNames(
  existingNames: readonly string[],
  activeCacheName: string,
): string[] {
  return existingNames.filter(
    (name) => name.startsWith(CACHE_PREFIX) && name !== activeCacheName,
  );
}

export function buildServiceWorkerSource(
  cacheName: string,
  precacheUrls: readonly string[],
): string {
  const urlsJson = JSON.stringify(precacheUrls, null, 2);
  return `'use strict';
const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${urlsJson};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(PRECACHE_URLS);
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
`;
}
