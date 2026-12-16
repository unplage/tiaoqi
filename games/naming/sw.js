/*
 * 字斟名酌 · 独立离线缓存
 * 修改本目录资源后请提升 CACHE 版本。
 */
const CACHE = 'naming-v14';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './engine.js',
  './custom-lib.js',
  './app.js',
  './naming-worker.js',
  './manifest.json',
  '../../icons/favicon.ico',
  '../../icons/icon-180.png',
  '../../icons/icon-192.png',
  '../../icons/icon-512.png',
  '../../icons/icon-maskable-192.png',
  '../../icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('naming-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => {
        return caches.match(request)
          .then((cached) => cached || caches.match('./index.html'))
          .then((cached) => cached || caches.match('./'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        fetch(request).then((response) => {
          if (response && response.ok) caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
        }).catch(() => {});
        return cached;
      }
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => {
        if (request.mode === 'navigate') return caches.match('./index.html');
        return caches.match('./');
      });
    })
  );
});
