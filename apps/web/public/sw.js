/**
 * A deliberately small service worker: enough to install the app and survive a
 * bad connection, and no more.
 *
 * What it does NOT do is as important as what it does. Nothing under /api is
 * ever cached — a broker must never be shown yesterday's lead list, an invoice
 * that has since been paid, or a listing that has been withdrawn, and a stale
 * bearer response is worse than no response. Only the shell and static assets
 * are held, so the app opens offline and then tells the truth: it cannot reach
 * the server.
 */
const VERSION = 'rebms-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Live data, signed URLs and anything behind a token: always the network.
  if (url.pathname.startsWith('/api/')) return;

  // A navigation gets the network first so a deploy is picked up immediately,
  // and falls back to the cached shell when there is no network at all.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(VERSION).then((cache) => cache.put('/', copy));
          return response;
        })
        .catch(() => caches.match('/').then((cached) => cached ?? Response.error())),
    );
    return;
  }

  // Static assets are content-hashed by the build, so a hit is always correct.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
