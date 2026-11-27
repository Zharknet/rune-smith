const CACHE_NAME = 'runesmith-shell-v19';
const APP_SHELL = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/css/styles-extra.css?v=20261127-9',
  '/js/draft/app.js?v=20261127-9',
  '/js/draft/live-api.js?v=20261127-9',
  '/js/draft/live-assets.js?v=20261127-9',
  '/js/draft/dashboard.js?v=20261127-9',
  '/js/shared/rune-tooltip.js?v=20261127-9',
  '/js/shared/pwa.js?v=20261120-2',
  '/manifest.webmanifest',
  '/assets/icons/icon.svg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/tft.html',
  '/js/tft/tft.js?v=20261127-9',
  '/css/tft.css?v=20261127-9'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin || new URL(request.url).pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(new URL(request.url).pathname, copy));
      return response;
    }).catch(() => caches.match(new URL(request.url).pathname)));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    return response;
  })));
});
