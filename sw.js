const CACHE = 'matloub-v8';
const ASSETS = [
  './',
  './index.html',
  './app.js?v=6',
  './style.css?v=6',
  './fonts.css?v=6',
  './manifest.json',
  './tasks.json',
  './fonts/plex-400-arabic.woff2',
  './fonts/plex-400-latin.woff2',
  './fonts/plex-500-arabic.woff2',
  './fonts/plex-500-latin.woff2',
  './fonts/plex-600-arabic.woff2',
  './fonts/plex-600-latin.woff2',
  './fonts/plex-700-arabic.woff2',
  './fonts/plex-700-latin.woff2',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Tasks data: network first, cached copy when offline.
  if (url.pathname.slice(-11) === '/tasks.json') {
    const key = new Request(url.origin + url.pathname);
    event.respondWith(
      fetch(request, { cache: 'no-store' }).then(function (response) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(key, copy); });
        return response;
      }).catch(function () {
        return caches.match(key, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          return new Response('{"items":[]}', { headers: { 'Content-Type': 'application/json' } });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        return response;
      }).catch(function () {
        if (request.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
