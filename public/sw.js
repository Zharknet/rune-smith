const CACHE_NAME = 'runesmith-shell-v27';
const APP_SHELL = [
  '/',
  '/index.html',
  '/js/shared/profile-cooldown.js?v=20261128-cooldown',
  '/js/shared/router.js?v=20261128-cooldown',
  '/css/styles.css',
  '/css/styles-extra.css?v=20261128-cooldown',
  '/js/draft/app.js?v=20261128-cooldown',
  '/js/draft/live-api.js?v=20261128-cooldown',
  '/js/draft/live-assets.js?v=20261128-cooldown',
  '/js/draft/dashboard.js?v=20261128-cooldown',
  '/js/shared/rune-tooltip.js?v=20261128-cooldown',
  '/js/shared/pwa.js?v=20261120-2',
  '/manifest.webmanifest',
  '/assets/icons/icon.svg',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/tft.html',
  '/js/tft/tft.js?v=20261128-cooldown',
  '/css/tft.css?v=20261128-cooldown'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('runesmith-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && ['/', '/index.html', '/tft.html'].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match(url.pathname)));
  } else if (APP_SHELL.includes(url.pathname + url.search)) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
  }
});
