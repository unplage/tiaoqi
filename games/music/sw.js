/* Lumen Music Service Worker：应用外壳离线缓存（导航网络优先，静态资源缓存优先 + 后台更新） */
const BASE_PATH = self.location.pathname.replace(/[^/]+$/, '');
const PROJECT_PREFIX = `pwa-cache${BASE_PATH.replace(/\//g, '-').replace(/--/g, '-').replace(/(^-|-$)/g, '')}`;
const CACHE_VERSION = 'v26';
const CACHE_NAME = `${PROJECT_PREFIX}${CACHE_VERSION}`;
const OWN_CACHE_RE = new RegExp('^' + PROJECT_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 'v\\d+$');

const PRECACHE_URLS = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}styles.css`,
  `${BASE_PATH}app.js`,
  `${BASE_PATH}match.js`,
  `${BASE_PATH}playlist-import.js`,
  `${BASE_PATH}download-core.js`,
  `${BASE_PATH}filename-template.js`,
  `${BASE_PATH}source-manifest.js`,
  `${BASE_PATH}search.js`,
  `${BASE_PATH}source-runtime.js`,
  `${BASE_PATH}lyrics.js`,
  `${BASE_PATH}cache-store.js`,
  `${BASE_PATH}tag-writer.js`,
  `${BASE_PATH}manifest.webmanifest`,
  `${BASE_PATH}icon.svg`,
  `${BASE_PATH}icon-192.png`,
  `${BASE_PATH}icon-512.png`,
];

const STATIC_EXTENSIONS = ['js', 'css', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'woff', 'woff2', 'ttf', 'eot', 'ico', 'webmanifest'];

function isStaticResource(url) {
  const ext = url.pathname.split('.').pop().toLowerCase();
  return STATIC_EXTENSIONS.includes(ext);
}

function isNavigateRequest(request) {
  return request.mode === 'navigate' || (request.method === 'GET' && request.destination === 'document');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(
        PRECACHE_URLS.map(url => cache.add(url).catch(err => console.warn(`预缓存失败 ${url}:`, err)))
      ))
      // 不在这里 skipWaiting：由页面侧「发现新版本 → 点刷新」主动触发（见 SKIP_WAITING 消息）
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(cacheNames => Promise.all(
      cacheNames.map(cache => {
        if (cache !== CACHE_NAME && OWN_CACHE_RE.test(cache)) {
          return caches.delete(cache);
        }
      })
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // 第三方接口 / JSONP / CDN 不拦截，交给网络
  if (url.origin !== self.location.origin) return;

  if (isNavigateRequest(request)) {
    event.respondWith(
      fetch(request)
        .then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, responseClone)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if ((await caches.match('./index.html'))) {
            return caches.match('./index.html');
          }
          return new Response('离线且无缓存', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  if (isStaticResource(url)) {
    const networkPromise = fetch(request).then(networkResponse => {
      if (networkResponse && networkResponse.status === 200) {
        const responseClone = networkResponse.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, responseClone)).catch(() => {});
      }
      return networkResponse;
    }).catch(() => null);
    event.waitUntil(networkPromise.then(() => {}));
    event.respondWith(
      caches.match(request).then(cachedResponse => {
        if (cachedResponse) return cachedResponse;
        return networkPromise.then(r => r || new Response(
          '<h1>📴 离线且该资源未缓存</h1><p>请联网后重新打开本页面。</p>',
          { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        ));
      })
    );
    return;
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
