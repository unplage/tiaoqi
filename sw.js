// sw.js - 通用 Service Worker (适配 GitHub Pages 多项目)
// 动态确定当前应用的子目录，隔离缓存，确保离线访问正常

// ---------- 1. 动态路径与缓存名称 ----------
// 获取当前 sw.js 所在的目录路径（例如 '/pwa1/'）
const BASE_PATH = self.location.pathname.replace(/[^/]+$/, '');
// 构建带项目标识的缓存名称，避免多项目冲突
// 例如 '/pwa1/' -> 前缀 'pwa-cache-pwa1-'
const CACHE_PREFIX = `pwa-cache${BASE_PATH.replace(/\//g, '-')}`;
const CACHE_NAME = `${CACHE_PREFIX}v139`;

// 预缓存资源列表（全部使用相对于当前 sw.js 的路径）
const PRECACHE_URLS = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}games/chinese-checkers/index.html`,
  `${BASE_PATH}games/chinese-checkers/ai-worker.js`,
  `${BASE_PATH}games/gomoku/index.html`,
  `${BASE_PATH}games/gomoku/gomoku-ai-worker.js`,
  `${BASE_PATH}games/match3/index.html`,
  `${BASE_PATH}games/wheel/index.html`,
  `${BASE_PATH}games/wheel/manifest.json`,
  `${BASE_PATH}games/doushouqi/index.html`,
  `${BASE_PATH}games/doushouqi/manifest.json`,
  `${BASE_PATH}games/shooter/index.html`,
  `${BASE_PATH}games/shooter/manifest.json`,
  `${BASE_PATH}games/mario/index.html`,
  `${BASE_PATH}games/mario/manifest.json`,
  `${BASE_PATH}games/sanguo/index.html`,
  `${BASE_PATH}games/sanguo/manifest.json`,
  `${BASE_PATH}games/xiangzhang/index.html`,
  `${BASE_PATH}games/xiangzhang/manifest.json`,
  `${BASE_PATH}games/longhu/index.html`,
  `${BASE_PATH}games/longhu/manifest.json`,
  `${BASE_PATH}games/cheerboard/index.html`,
  `${BASE_PATH}games/cheerboard/styles.css`,
  `${BASE_PATH}games/cheerboard/app.js`,
  `${BASE_PATH}games/cheerboard/manifest.json`,
  `${BASE_PATH}games/naming/index.html`,
  `${BASE_PATH}games/naming/styles.css`,
  `${BASE_PATH}games/naming/app.js`,
  `${BASE_PATH}games/naming/data.js`,
  `${BASE_PATH}games/naming/engine.js`,
  `${BASE_PATH}games/naming/custom-lib.js`,
  `${BASE_PATH}games/naming/manifest.json`,
  `${BASE_PATH}games/mahjong/index.html`,
  `${BASE_PATH}games/music/index.html`,
  `${BASE_PATH}games/music/styles.css`,
  `${BASE_PATH}games/music/app.js`,
  `${BASE_PATH}games/music/match.js`,
  `${BASE_PATH}games/music/playlist-import.js`,
  `${BASE_PATH}games/music/download-core.js`,
  `${BASE_PATH}games/music/filename-template.js`,
  `${BASE_PATH}games/music/source-manifest.js`,
  `${BASE_PATH}games/music/search.js`,
  `${BASE_PATH}games/music/source-runtime.js`,
  `${BASE_PATH}games/music/lyrics.js`,
  `${BASE_PATH}games/music/cache-store.js`,
  `${BASE_PATH}games/music/tag-writer.js`,
  `${BASE_PATH}games/music/manifest.webmanifest`,
  `${BASE_PATH}games/music/icon.svg`,
  `${BASE_PATH}games/music/icon-192.png`,
  `${BASE_PATH}games/music/icon-512.png`,
  `${BASE_PATH}manifest.json`,
  `${BASE_PATH}icons/icon-192.png`,
  `${BASE_PATH}icons/icon-512.png`,
  `${BASE_PATH}icons/icon-maskable-192.png`,
  `${BASE_PATH}icons/icon-maskable-512.png`,
  `${BASE_PATH}icons/icon-180.png`,
  `${BASE_PATH}icons/favicon.ico`,
];

// 静态资源扩展名（用于判断是否缓存优先）
const STATIC_EXTENSIONS = ['js', 'css', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'woff', 'woff2', 'ttf', 'eot', 'ico'];

// ---------- 2. 工具函数 ----------
function isStaticResource(url) {
  const ext = url.pathname.split('.').pop().toLowerCase();
  return STATIC_EXTENSIONS.includes(ext);
}

function isNavigateRequest(request) {
  return request.mode === 'navigate' || (request.method === 'GET' && request.destination === 'document');
}

// ---------- 3. 安装阶段 ----------
self.addEventListener('install', (event) => {
  console.log('[SW] 安装中，BASE_PATH =', BASE_PATH);
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] 预缓存资源:', PRECACHE_URLS);
        // 使用 allSettled 忽略单个资源失败
        return Promise.allSettled(
          PRECACHE_URLS.map(url => cache.add(url).catch(err => console.warn(`预缓存失败 ${url}:`, err)))
        );
      })
  );
});

// ---------- 4. 激活阶段（只清理当前项目的旧缓存） ----------
self.addEventListener('activate', (event) => {
  console.log('[SW] 激活中...');
  self.clients.claim();
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cache => {
          // 只删除当前项目前缀的旧缓存，不影响同源其他项目
          if (cache.startsWith(CACHE_PREFIX) && cache !== CACHE_NAME) {
            console.log('[SW] 删除旧缓存:', cache);
            return caches.delete(cache);
          }
        })
      );
    })
  );
});

// ---------- 5. 请求拦截 ----------
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 只处理同源 GET 请求
  if (url.origin !== location.origin || request.method !== 'GET') {
    return;
  }

  // ----- 5.1 导航请求（HTML）：网络优先，失败回退缓存 -----
  if (isNavigateRequest(request)) {
    event.respondWith(
      fetch(request)
        .then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(async () => {
          // 网络失败，尝试从缓存获取
          const cachedResponse = await caches.match(request);
          if (cachedResponse) {
            console.log('[SW] 离线模式，使用缓存页面:', url.pathname);
            return cachedResponse;
          }
          // 连缓存都没有，返回自定义离线页（可预置 offline.html）
          // 如果希望更美观，可以预缓存一个 offline.html 并在这里返回它
          return new Response(
            '<h1>📴 离线状态</h1><p>请检查网络连接后刷新页面。</p>',
            { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // ----- 5.2 静态资源请求：缓存优先，未命中则网络请求并缓存 -----
  if (isStaticResource(url)) {
    event.respondWith(
      caches.match(request).then(cachedResponse => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, responseClone));
          }
          return networkResponse;
        }).catch(() => {
          // 完全离线且无缓存，返回空响应（可自定义）
          return new Response('', { status: 408 });
        });
      })
    );
    return;
  }

  // ----- 5.3 其他请求（如 API）默认不缓存，直接走网络 -----
  // （业务数据通常存储在 IndexedDB 中，不受影响）
});
