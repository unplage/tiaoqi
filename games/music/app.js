import {
  PLATFORMS, ENABLED_KEYS, aggregateSearch, searchPlaylists, fetchPlaylistSongs,
  searchKgMore, searchTxPage, searchWyPage, searchAudiusPage, searchMgMore,
  KG_PAGE_SIZE, KG_MAX_PAGE, TX_PAGE_SIZE, WY_PAGE_SIZE, AUDIUS_PAGE_SIZE,
  TX_MAX_PAGE, WY_MAX_PAGE, MG_MAX_PAGE, AUDIUS_MAX_OFFSET,
  PLAYLIST_PAGE_SIZE, PLAYLIST_MAX_PAGE,
} from './search.js';
import { LXSourceRuntime, loadStoredSources, saveStoredSources, makeSourceRecord } from './source-runtime.js';
import { fetchLyrics, parseLrc, alignTranslation, lyricCache, setLyric } from './lyrics.js';
import { tagAudioFile } from './tag-writer.js';
import {
  rankSearchItems, sameSong, scoreCandidate, matchLevel, pickAutoMatch, describeQuality,
} from './match.js';
import {
  parsePlaylistText, decodeTextBytes, identifyPlaylistLinks, dedupeRows,
  parsePlaylistJson, exportPlaylistsJson,
} from './playlist-import.js';
import {
  renderTrackBase, DEFAULT_FILENAME_TEMPLATE, DEFAULT_FILENAME_CONFLICT,
  FILENAME_TOKENS,
} from './filename-template.js';
import { inspectSourceManifest, LX_CLIENT_VERSION } from './source-manifest.js';
import {
  getCachedTrack, getCacheMetaList, getCacheBudget,
  putCachedTrack, deleteCachedTrack, countCachedTracks,
  canUsePartials, getPartialSize, appendPartial, readPartialBlob, deletePartial,
} from './cache-store.js';
import { buildRangeHeaders, parseContentRange, partialKeyFor, resumeOffsetFor, isCompleteDownload } from './download-core.js';

/* ------------------------------- 常量 ------------------------------- */
const LS = {
  quality: 'lxpwa.quality',
  volume: 'lxpwa.volume',
  queue: 'lxpwa.queue',
  disclaimer: 'lxpwa.disclaimer.v1',
  playlists: 'lxpwa.playlists.v1',
  searchMode: 'lxpwa.searchMode',
  resultView: 'lxpwa.resultView',
  playlistSort: 'lxpwa.playlistSort',
  playMode: 'lxpwa.playMode',
  filenameTemplate: 'lxpwa.filenameTemplate',
  filenameConflict: 'lxpwa.filenameConflict',
  downloadQueue: 'lxpwa.downloadQueue.v1',
};
const MAX_CACHE_BYTES = 300 * 1024 * 1024;
const SOURCE_CONFIG_KEY = 'lxpwa.sourceConfigs.v1';
const KG_INITIAL_PAGES = 4;
const KG_MORE_PAGES = 3;
const PLAYLIST_INITIAL_PAGES = 4;
const PLAYLIST_MORE_PAGES = 3;
/* 分片渲染：首屏条数与每次追加条数（配合 IntersectionObserver 滚动哨兵） */
const RENDER_PAGE_SIZE = 60;
const QUALITY_LABEL = {
  '128k': '标准 128K',
  '192k': '较高 192K',
  '320k': '高清 320K',
  flac: '无损 FLAC',
  flac24bit: '无损 24-bit',
  '24bit': '无损 24-bit',
  hires: 'Hi-Res',
  atmos: '全景声 Atmos',
  atmos_plus: '全景声 Atmos+',
  master: '母带 Master',
};
/* 数值越大档位越高：用于就近选档、降档重试与缓存音质校验 */
const QUALITY_RANK = {
  '128k': 1, '192k': 2, '320k': 3,
  flac: 4, flac24bit: 5, '24bit': 5,
  hires: 6, atmos: 7, 'atmos_plus': 8, master: 9,
};
const qualityRank = (q) => QUALITY_RANK[q] || 0;
const PLAY_MODES = ['list', 'shuffle', 'one'];
const PLAY_MODE_LABEL = { list: '顺序播放', shuffle: '随机播放', one: '单曲循环' };

const ICONS = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l10.6-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h2v14H7zM20 5.14v13.72a1 1 0 0 1-1.53.85L8 12.85a1 1 0 0 1 0-1.7l10.47-6.86A1 1 0 0 1 20 5.14z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 5h2v14h-2zM4 5.14v13.72a1 1 0 0 0 1.53.85L16 12.85a1 1 0 0 0 0-1.7L5.53 4.29A1 1 0 0 0 4 5.14z"/></svg>',
  modeList: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>',
  modeShuffle: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>',
  modeOne: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/><text x="12" y="15.5" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor" font-family="sans-serif">1</text></svg>',
  volume: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 10v4h4l5 4V6L7 10H3zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 10v4h4l5 4V6L7 10H3zm13.6 2 2.2-2.2-1.4-1.4-2.2 2.2-2.2-2.2-1.4 1.4 2.2 2.2-2.2 2.2 1.4 1.4 2.2-2.2 2.2 2.2 1.4-1.4-2.2-2.2z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10l-1 13H8L7 7zm2-3h6l1 2H8l1-2z"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 4a6 6 0 1 0 3.7 10.7l4.3 4.3 1.4-1.4-4.3-4.3A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 18a3 3 0 1 1-2-2.8V6l12-2v10.8A3 3 0 1 1 17 12V8.2L9 9.5z"/></svg>',
  source: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h16v4H4zM4 11h10v3H4zM4 16h7v3H4z"/></svg>',
  queue: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 6h16v2H4zM4 11h16v2H4zM4 16h10v2H4z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5a7 7 0 0 1 6.7 5h-2.1A5 5 0 0 0 7 12H5a7 7 0 0 1 7-7zm0 14a7 7 0 0 1-6.7-5h2.1A5 5 0 0 0 17 12h2a7 7 0 0 1-7 7z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3zm-1 14-4-4 1.4-1.4L11 13.2l5.6-5.6L18 9l-7 7z"/></svg>',
  lyrics: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h11v2H4zM4 9h11v2H4zM4 13h7v2H4zM18.5 6a2.5 2.5 0 1 0 1.8 4.3V6.2l1.7-.5v2.1l-1.7.5v6.2a2.5 2.5 0 1 1-1.8-2.4zM20 5.5l.5-.15V3.7l-2 .6v2z"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 4h2v8.2l3.1-3.1 1.4 1.4L12 16l-5.5-5.5 1.4-1.4L11 12.2zM5 18h14v2H5z"/></svg>',
  cache: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h16v3H4zM4 10h16v3H4zM4 15h10v3H4zM17 14v3h-3v2h3v3h2v-3h3v-2h-3v-3z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.7 4.2 13A4.9 4.9 0 0 1 11.1 6l.9.9.9-.9A4.9 4.9 0 0 1 19.8 13z"/></svg>',
  playlist: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h12v2H4zM4 10h12v2H4zM4 15h8v2H4zM18 14v3h-3v2h3v3h2v-3h3v-2h-3v-3z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m14.9 5.1 4 4L8 20H4v-4zM16.3 3.7l1.4-1.4a1 1 0 0 1 1.4 0l2.6 2.6a1 1 0 0 1 0 1.4l-1.4 1.4z"/></svg>',
};

/* ------------------------------- 工具 ------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatTime = (sec) => {
  sec = Number(sec) || 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
};
const platform = (key) => key === 'local'
  ? { name: '我的歌单', short: 'PL', color: '#7c5cff' }
  : (PLATFORMS[key] || { name: key, short: key.toUpperCase(), color: '#64748b' });
// 仅在 https 页面升级 http（http 在 https 页会被混合内容拦截，升级是改善尝试）；
// http 页面（本地开发）保持原样，避免改坏仅支持 http 的资源
const upgradeToHttps = (url) => (
  typeof url === 'string' && typeof location !== 'undefined' && location.protocol === 'https:'
  && /^http:\/\//i.test(url) ? 'https://' + url.slice(7) : url
);

export function toast(message, type = 'info', ms = 3200) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, ms);
}

/* --------------------------- 分片渲染（滚动哨兵） ---------------------------
 * 结果/歌单详情/缓存库先只渲染首屏 RENDER_PAGE_SIZE 条，
 * 滚动到哨兵附近再追加，避免一次性 innerHTML 上千条导致卡顿。
 * 无 IntersectionObserver 时退回全量渲染。 */
const HAS_IO = typeof IntersectionObserver === 'function';

function sentinelHtml(kind) {
  return '<div class="render-sentinel" data-sentinel="' + kind + '" aria-hidden="true"></div>';
}

let renderIO = null;
function ensureRenderIO() {
  if (renderIO) return renderIO;
  renderIO = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const kind = entry.target?.dataset?.sentinel;
      if (kind === 'results') {
        state.resultLimit += RENDER_PAGE_SIZE;
        renderResults();
      } else if (kind === 'pd') {
        state.pdLimit += RENDER_PAGE_SIZE;
        renderPlaylistDetail();
      } else if (kind === 'cache') {
        state.cacheLimit += RENDER_PAGE_SIZE;
        renderCacheList();
      }
    }
  }, { rootMargin: '900px 0px' });
  return renderIO;
}

function observeSentinel(root) {
  if (!HAS_IO || !root) return;
  const el = root.querySelector?.('.render-sentinel');
  if (el) ensureRenderIO().observe(el);
}

/* --------------------------- 浮层（弹窗/抽屉/歌词）管理 --------------------------- */
const LAYER_SELECTORS = [
  '#disclaimer-modal', '#sources-modal', '#source-config-modal', '#cache-modal',
  '#playlists-modal', '#import-playlist-modal', '#playlist-detail-modal', '#addto-modal',
  '#queue-drawer', '#lyrics-view',
];
const FOCUSABLE_SEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let layerOpener = null;

function topOpenLayer() {
  let top = null;
  let topZ = -1;
  for (const sel of LAYER_SELECTORS) {
    const el = $(sel);
    if (el && el.classList.contains('show')) {
      const z = Number(getComputedStyle(el).zIndex) || 0;
      if (z >= topZ) { top = el; topZ = z; }
    }
  }
  return top;
}

/** 打开浮层：显示 + 解除 inert + 焦点移入（关闭后归还） */
function openLayer(el) {
  if (!el || el.classList.contains('show')) return;
  const ae = document.activeElement;
  if (ae && ae !== document.body) layerOpener = ae;
  el.classList.add('show');
  el.removeAttribute('inert');
  requestAnimationFrame(() => {
    const f = el.querySelector(FOCUSABLE_SEL);
    try { (f || el).focus({ preventScroll: true }); } catch { /* ignore */ }
  });
}

/** 关闭浮层：隐藏 + 恢复 inert + 焦点归还触发者 */
function closeLayer(el) {
  if (!el || !el.classList.contains('show')) return;
  el.classList.remove('show');
  el.setAttribute('inert', '');
  if (layerOpener && document.contains(layerOpener)) {
    try { layerOpener.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
  layerOpener = null;
}

/* --------------------------- 源配置持久化 --------------------------- */
function loadSourceConfigs() {
  try {
    const raw = localStorage.getItem(SOURCE_CONFIG_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch { return {}; }
}

function saveSourceConfigs() {
  try {
    localStorage.setItem(SOURCE_CONFIG_KEY, JSON.stringify(state.sourceConfigs || {}));
    return true;
  } catch { return false; }
}

/* ------------------------------- 状态 ------------------------------- */
const state = {
  platformKeys: new Set(ENABLED_KEYS),
  resultFilter: 'all',
  results: [],
  searching: false,
  searchToken: 0,
  searchErrors: [],
  searched: false,
  searchQuery: '',
  searchKeys: [],
  searchTotals: {},
  kgPagesLoaded: 0,
  loadingMore: false,
  // 各源分页游标与状态（与 search.js pageInfo 对应）
  txPagesLoaded: 0,
  wyPagesLoaded: 0,
  mgPagesLoaded: 0,
  audiusOffset: 0,
  txHasMore: false,
  txBackend: '',
  txFallback: false,
  wyHasMore: false,
  mgHasMore: false,
  audiusHasMore: false,
  resultView: localStorage.getItem(LS.resultView) === 'list' ? 'list' : 'grid',
  queue: [],
  current: null,
  currentIndex: -1,
  quality: localStorage.getItem(LS.quality) || '128k',
  volume: Number(localStorage.getItem(LS.volume) ?? 0.8),
  muted: false,
  sources: loadStoredSources(),
  runtimes: new Map(),
  sourceChecks: new Map(),
  checkingAllSources: false,
  checkAllDone: 0,
  checkAllTotal: 0,
  loadingKeys: new Set(),
  playToken: 0,
  playMode: PLAY_MODES.includes(localStorage.getItem(LS.playMode)) ? localStorage.getItem(LS.playMode) : 'list',
  consecutiveFails: 0,
  lyrics: null,
  lyricsKey: '',
  lyricsActive: -1,
  triedSources: new Set(),
  playErrors: [],
  resumeAt: 0,
  currentPlayUrl: '',
  resolvedKey: '',
  cachedObjectUrl: '',
  cacheRecords: [],
  downloadTasks: [],
  downloadSeq: 0,
  downloadActive: 0,
  playFailed: false,
  searchMode: (() => {
    const saved = localStorage.getItem(LS.searchMode);
    return saved === 'playlists' || saved === 'source' ? saved : 'songs';
  })(),
  sourceSearchCursors: [],
  sourceSearchQuery: '',
  coverTried: new Map(),
  sourceConfigs: loadSourceConfigs(),
  sourceConfigContext: null,
  playlistFilter: 'all',
  playlistResults: [],
  playlistSearching: false,
  playlistErrors: [],
  playlistSearchToken: 0,
  playlistQuery: '',
  playlistTotals: {},
  playlistPagesLoaded: 0,
  playlistLoadingMore: false,
  playlistSort: ['default', 'playcount', 'songcount', 'collect'].includes(localStorage.getItem(LS.playlistSort))
    ? localStorage.getItem(LS.playlistSort) : 'default',
  playlists: loadPlaylists(),
  pendingSong: null,
  openPlaylist: null,
  publicPlaylistCache: new Map(),
  /* 分片渲染进度 */
  resultLimit: RENDER_PAGE_SIZE,
  pdLimit: RENDER_PAGE_SIZE,
  pdRenderedKey: '',
  cacheLimit: RENDER_PAGE_SIZE,
  /* 离线歌单同步 */
  syncing: false,
  syncToken: 0,
  syncId: '',
  upgradeHinted: new Set(),
};

let audio = null;

/* --------------------------- 运行时加载 --------------------------- */
/** 源通过 updateAlert 主动推送更新提示（只展示源自己提供的内容） */
function notifySourceAlert(record, alert) {
  const data = alert && typeof alert === 'object' ? alert : {};
  const log = String(data.log || data.message || '').trim();
  const updateUrl = typeof data.updateUrl === 'string' && /^https?:\/\//i.test(data.updateUrl)
    ? data.updateUrl
    : '';
  if (!log && !updateUrl) return;
  const msg = '「' + record.name + '」' + (log || '有更新');
  if (!updateUrl || typeof document === 'undefined') { toast(msg, 'info', 8000); return; }
  const box = $('#toasts');
  if (!box) { toast(msg, 'info', 8000); return; }
  const el = document.createElement('div');
  el.className = 'toast info show';
  el.style.pointerEvents = 'auto';
  el.textContent = msg + ' ';
  const a = document.createElement('a');
  a.href = updateUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = '查看更新';
  a.className = 'toast-link';
  el.appendChild(a);
  box.appendChild(el);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, 10000);
}

function ensureRuntime(record) {
  const cached = state.runtimes.get(record.id);
  if (cached?.runtime) return Promise.resolve(cached.runtime);
  if (cached?.promise) return cached.promise;
  const promise = (async () => {
    const rt = new LXSourceRuntime();
    rt.onAlert = (alert) => notifySourceAlert(record, alert);
    await rt.load(record.code, record.meta);
    // 若该源此前保存过配置且有配置界面，加载后自动回填，无需用户每次重新输入
    const saved = state.sourceConfigs?.[record.id];
    if (saved && typeof saved === 'object' && typeof rt.configHandler === 'function') {
      try {
        const view = await rt.requestConfigView(3500);
        if (typeof view?.onSave === 'function') {
          const res = await Promise.resolve(view.onSave({ ...saved }));
          if (res && res.result === false && res.message) {
            toast('「' + record.name + '」配置回填失败：' + res.message, 'warn', 5000);
          }
        }
      } catch { /* 配置回填失败不影响源本身加载 */ }
    }
    state.runtimes.set(record.id, { runtime: rt });
    return rt;
  })();
  state.runtimes.set(record.id, { promise });
  promise.catch((err) => { state.runtimes.set(record.id, { error: err }); });
  return promise;
}

/** 按档位就近选音质：精确命中 > 不高于目标中最高档 > 最接近的更高档 > 列表首个 */
function pickQuality(available, want) {
  const list = (Array.isArray(available) && available.length ? available : ['128k'])
    .filter((q) => typeof q === 'string' && q);
  if (!list.length) return '128k';
  if (list.includes(want)) return want;
  const wantRank = qualityRank(want) || QUALITY_RANK['128k'];
  const lower = list.filter((q) => qualityRank(q) > 0 && qualityRank(q) <= wantRank)
    .sort((a, b) => qualityRank(b) - qualityRank(a));
  if (lower.length) return lower[0];
  const higher = list.filter((q) => qualityRank(q) > wantRank)
    .sort((a, b) => qualityRank(a) - qualityRank(b));
  return higher[0] || list[0];
}

/** 同源音质尝试顺序：首选档 → 更低档逐级下降 → 更高档逐级上升 */
function qualityAttempts(available, want) {
  const list = (Array.isArray(available) && available.length ? available : ['128k'])
    .filter((q) => typeof q === 'string' && q);
  if (!list.length) return ['128k'];
  const first = pickQuality(list, want);
  const firstRank = qualityRank(first) || 0;
  const out = [];
  const seen = new Set();
  const add = (q) => {
    if (!seen.has(q) && list.includes(q)) { seen.add(q); out.push(q); }
  };
  add(first);
  list.slice().sort((a, b) => qualityRank(b) - qualityRank(a)).forEach((q) => {
    if (qualityRank(q) > 0 && qualityRank(q) <= firstRank) add(q);
  });
  list.slice().sort((a, b) => qualityRank(a) - qualityRank(b)).forEach((q) => {
    if (qualityRank(q) > firstRank) add(q);
  });
  list.forEach(add);
  return out;
}

function buildMusicInfo(item) {
  const meta = item.raw || {};
  // 先铺开源搜索保留的原始字段（自定义源可能在 musicUrl 里读取任意自定义键），再覆盖规范化字段
  const info = {
    ...meta,
    source: item.source,
    name: item.name,
    songname: item.name,
    singer: item.singer,
    artist: item.singer,
    albumName: item.album,
    album: item.album,
    interval: item.duration ? formatTime(item.duration) : '',
    img: item.cover || '',
    meta,
  };
  if (item.hash) info.hash = item.source === 'kg' ? String(item.hash).toLowerCase() : item.hash;
  if (item.mid) info.mid = item.mid;
  if (item.songmid) info.songmid = item.source === 'kg' ? String(item.songmid).toLowerCase() : item.songmid;
  if (item.id) info.id = item.source === 'kg' ? String(item.id).toLowerCase() : item.id;
  if (item.source === 'mg') info.copyrightId = item.id;
  if (item.source === 'kg') {
    const hash = info.hash || kgMetaHash(meta);
    if (hash) info.hash = hash;
    const albumId = meta.album_id ?? meta.albumId;
    if (albumId !== undefined && albumId !== null && albumId !== '') info.albumId = albumId;
    const albumAudioId = meta.album_audio_id ?? meta.albumAudioId;
    if (albumAudioId !== undefined && albumAudioId !== null && albumAudioId !== '') info.albumAudioId = albumAudioId;
    const types = [];
    if (hash) types.push({ type: '128k', size: meta.filesize ? String(meta.filesize) : null, hash });
    const h320 = kgMetaHash(meta, '320hash');
    if (h320) types.push({ type: '320k', size: meta['320filesize'] ? String(meta['320filesize']) : null, hash: h320 });
    const hsq = kgMetaHash(meta, 'sqhash');
    if (hsq) types.push({ type: 'flac', size: meta.sqfilesize ? String(meta.sqfilesize) : null, hash: hsq });
    if (types.length) {
      info.types = types;
      info._types = {};
      for (const t of types) info._types[t.type] = { size: t.size, hash: t.hash };
    }
  }
  return info;
}

function kgMetaHash(meta, key = 'hash') {
  return typeof meta?.[key] === 'string' ? meta[key].toLowerCase() : '';
}

async function prepareSource(rec, item, quality) {
  const rt = await ensureRuntime(rec);
  if (!rt.sources.includes(item.source)) {
    const err = new Error('不支持 ' + platform(item.source).name);
    err.code = 'UNSUPPORTED';
    throw err;
  }
  const info = rt.getSourceInfo(item.source);
  if (!info.actions.includes('musicUrl')) {
    const err = new Error('不支持播放');
    err.code = 'UNSUPPORTED';
    throw err;
  }
  return { rt, quality: pickQuality(info.actionQualitys?.musicUrl || info.qualitys, quality) };
}

function formatPlayErrors(errors) {
  const parts = [];
  const seen = new Set();
  for (const { name, error } of errors || []) {
    const msg = String(error?.message || error || '未知错误');
    const key = name + '|' + msg;
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push((name ? name + '：' : '') + msg);
  }
  if (!parts.length) return '';
  const shown = parts.slice(0, 4).join('；');
  return shown + (parts.length > 4 ? '；等 ' + parts.length + ' 个源' : '');
}

/** 用指定源解析播放地址：按音质降档重试，返回 {url, via, quality} */
async function resolveSourceUrl(rec, item, wantQuality = state.quality, prepared = null) {
  const prep = prepared || await prepareSource(rec, item, wantQuality);
  const srcInfo = prep.rt.getSourceInfo(item.source);
  const musicInfo = buildMusicInfo(item);
  const attempts = qualityAttempts(srcInfo.actionQualitys?.musicUrl || srcInfo.qualitys, wantQuality);
  let lastErr = null;
  for (let qi = 0; qi < attempts.length; qi++) {
    try {
      const url = await prep.rt.getMusicUrl({
        source: item.source,
        quality: attempts[qi],
        musicInfo,
        timeout: qi === 0 ? undefined : 10000,
      });
      return { url, via: rec.name, quality: attempts[qi] };
    } catch (e) {
      lastErr = e;
      // 超时说明源可能挂起，不再继续降档折磨它
      if (/超时/.test(e?.message || '')) break;
    }
  }
  throw lastErr || new Error('解析失败');
}

function showPlayFailure(err) {
  const msg = err?.message || String(err);
  state.playFailed = true;
  $('#player-sub').textContent = msg;
  toast(msg, 'error', 7000);
}

/** 播放失败后自动跳下一首（队列多于 1 首且有源时）；连续失败达到上限则停止，避免整队列快速烧完 */
function maybeAutoSkip(token) {
  if (state.queue.length < 2) return;
  if (!state.sources.some((r) => r.enabled)) return; // 无源时跳过无意义
  state.consecutiveFails++;
  const limit = Math.min(state.queue.length, 5);
  if (state.consecutiveFails > limit) {
    state.consecutiveFails = 0;
    toast('连续 ' + limit + ' 首播放失败，已停止自动跳过', 'error', 6000);
    return;
  }
  toast('播放失败，2 秒后自动跳到下一首…', 'warn', 2000);
  setTimeout(() => {
    if (token !== state.playToken) return; // 用户已手动操作
    if (!state.playFailed) return;
    playNext();
  }, 2000);
}

function revokeCachedObjectUrl() {
  if (!state.cachedObjectUrl) return;
  try { URL.revokeObjectURL(state.cachedObjectUrl); } catch { /* ignore */ }
  state.cachedObjectUrl = '';
}

/* resumeAt：loadedmetadata 一次性监听器，必须绑定 token 并可清理，
 * 否则快速切歌时旧监听器会把新歌 seek 到旧位置 */
let resumeMetaListener = null;

function clearResumeListener() {
  if (resumeMetaListener && audio) {
    try { audio.removeEventListener('loadedmetadata', resumeMetaListener); } catch { /* ignore */ }
  }
  resumeMetaListener = null;
}

function scheduleResume(token, resumeAt) {
  clearResumeListener();
  if (!(resumeAt > 0)) return;
  const fn = () => {
    if (resumeMetaListener === fn) resumeMetaListener = null;
    if (token !== state.playToken) return;
    try {
      const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : resumeAt;
      audio.currentTime = Math.min(resumeAt, max);
    } catch { /* ignore */ }
  };
  resumeMetaListener = fn;
  try { audio.addEventListener('loadedmetadata', fn, { once: true }); } catch { /* ignore */ }
}

/** 彻底停止当前播放：作废在途解析/换源、释放 objectURL、中断网络加载 */
function stopPlayback() {
  state.playToken++;
  clearResumeListener();
  revokeCachedObjectUrl();
  state.current = null;
  state.currentIndex = -1;
  state.currentPlayUrl = '';
  state.resolvedKey = '';
  state.resumeAt = 0;
  state.playFailed = false;
  for (const key of state.loadingKeys) setCardLoading(key, false);
  state.loadingKeys.clear();
  try {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } catch { /* ignore */ }
}

function resetPlayingUi() {
  $('#player-title').textContent = '未在播放';
  $('#player-sub').textContent = '—';
  updatePlayButton();
}

function sameAudioUrl(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  try {
    const base = typeof location !== 'undefined' ? location.href : undefined;
    return new URL(a, base).href === new URL(b, base).href;
  } catch {
    return false;
  }
}

function playResolved(item, token, got) {
  const playUrl = upgradeToHttps(got.url);
  state.playFailed = false;
  state.consecutiveFails = 0;
  revokeCachedObjectUrl();
  state.currentPlayUrl = playUrl;
  state.resolvedKey = item.key;
  const resumeAt = state.resumeAt;
  state.resumeAt = 0;
  scheduleResume(token, resumeAt);
  audio.src = playUrl;
  updateSub(item, got);
  setupMediaSession(item);
  audio.play().catch(() => {
    if (token !== state.playToken) return;
    $('#player-sub').textContent = '点播放键开始 · ' + got.via;
    toast('自动播放被浏览器拦截，请点播放键', 'warn');
  });
  refreshDownloadButton();
}

async function playCached(item, rec, token) {
  if (token !== state.playToken) return;
  const blob = await normalizeCachedBlob(rec.blob);
  if (token !== state.playToken) return;
  const url = URL.createObjectURL(blob);
  state.playFailed = false;
  state.consecutiveFails = 0;
  revokeCachedObjectUrl();
  state.cachedObjectUrl = url;
  state.currentPlayUrl = '';
  state.resolvedKey = item.key;
  const resumeAt = state.resumeAt;
  state.resumeAt = 0;
  scheduleResume(token, resumeAt);
  audio.src = url;
  updateSub(item, { via: '本地缓存', quality: rec.quality });
  setupMediaSession(item);
  audio.play().catch((err) => {
    if (token !== state.playToken) return;
    // 解码/格式错误由 error 事件统一回退联网，避免误提示「自动播放拦截」
    if (err?.name === 'NotSupportedError' || err?.name === 'DecodeError') return;
    $('#player-sub').textContent = '点播放键开始 · 本地缓存';
    toast('自动播放被浏览器拦截，请点播放键', 'warn');
  });
  refreshDownloadButton();
}

/** 缓存音质是否满足当前选择：缓存 ≥ 所选音质即可（本地播放不耗流量） */
function cacheQualityOk(cached, want) {
  const cq = cached?.quality;
  if (!cq || !QUALITY_RANK[cq]) return true; // 旧记录无音质信息，放行
  return QUALITY_RANK[cq] >= (QUALITY_RANK[want] || 1);
}

/** 跨源同曲缓存复用：歌名/版本/歌手匹配，且音质不低于所选档位 */
async function findCachedEquivalent(item, want, metas) {
  if (!item?.key) return null;
  let list = metas;
  if (!list) {
    try { list = await getCacheMetaList(); } catch { return null; }
  }
  const cands = (list || []).filter((m) =>
    m && m.key !== item.key && (m.opfsPath || m.hasBlob !== false) && sameSong(item, m) && cacheQualityOk(m, want));
  if (!cands.length) return null;
  cands.sort((a, b) => {
    const qa = QUALITY_RANK[a.quality] || 0;
    const qb = QUALITY_RANK[b.quality] || 0;
    return (qb - qa) || ((Number(b.size) || 0) - (Number(a.size) || 0)) || ((b.savedAt || 0) - (a.savedAt || 0));
  });
  return cands[0];
}

/** 搜索结果自带的平台直链（如咪咕）：无需源即可尝试，作为最后兜底 */
function tryDirectUrl(item, token) {
  const u = item?.directUrl;
  if (typeof u !== 'string' || !/^https?:\/\//i.test(u)) return false;
  if (token !== state.playToken) return false;
  playResolved(item, token, { url: u, via: '平台直链', quality: state.quality });
  return true;
}

async function startPlayback(item, token, resumeAt, opts = {}) {
  if (token !== state.playToken) return;
  state.resumeAt = resumeAt || 0;

  if (!opts.skipCache) {
    let cached = null;
    try { cached = await getCachedTrack(item.key); } catch { cached = null; }
    if (token !== state.playToken) return;
    if (cached?.blob && cacheQualityOk(cached, state.quality)
        && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try { await playCached(item, cached, token); return; } catch { /* 缓存不可用时继续联网 */ }
    }
    if (cached?.blob && !cacheQualityOk(cached, state.quality) && !state.upgradeHinted.has(item.key)) {
      state.upgradeHinted.add(item.key);
      toast('本地缓存音质低于所选档位，已改为在线播放；可在缓存库点「升级」重新缓存', 'info', 4500);
    }
    // 同曲跨源缓存复用（例如同首歌在另一个平台已缓存）
    const eq = await findCachedEquivalent(item, state.quality);
    if (eq && token === state.playToken) {
      let full = null;
      try { full = await getCachedTrack(eq.key); } catch { full = null; }
      if (full?.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        try { await playCached(item, full, token); return; } catch { /* 继续联网 */ }
      }
    }
  }

  const enabled = state.sources.filter((r) => r.enabled);
  if (!enabled.length) {
    // 无源时仍可尝试搜索结果自带的直链
    if (tryDirectUrl(item, token)) return;
    throw new Error('本工具不内置播放源，请先在「源管理」导入音乐源');
  }
  const records = enabled.filter((r) => !state.triedSources.has(r.id));
  if (!records.length) {
    if (tryDirectUrl(item, token)) return;
    const detail = formatPlayErrors(state.playErrors);
    throw new Error('所有音乐源均失效' + (detail ? '：' + detail : ''));
  }

  let supported = 0;
  for (const rec of records) {
    if (token !== state.playToken) return;
    state.triedSources.add(rec.id);
    let prepared;
    try {
      prepared = await prepareSource(rec, item, state.quality);
    } catch (e) {
      state.playErrors.push({ name: rec.name, error: e });
      continue;
    }
    supported++;
    try {
      $('#player-sub').textContent = '解析中 · ' + rec.name + '…';
      const got = await resolveSourceUrl(rec, item, state.quality, prepared);
      if (token !== state.playToken) return;
      playResolved(item, token, got);
      return;
    } catch (e) {
      state.playErrors.push({ name: rec.name, error: e });
    }
  }

  if (token !== state.playToken) return;
  // 所有源失败后，尝试搜索结果自带的直链兜底
  if (tryDirectUrl(item, token)) return;
  const detail = formatPlayErrors(state.playErrors);
  const unsupported = state.playErrors.some((e) => e.error?.code === 'UNSUPPORTED');
  if (!supported) {
    throw new Error((unsupported
      ? '已导入的音乐源都不支持 ' + platform(item.source).name
      : '没有可用的音乐源') + (detail ? '：' + detail : ''));
  }
  throw new Error('所有音乐源均失效' + (detail ? '：' + detail : ''));
}

/* ------------------------------- 播放 ------------------------------- */
/* 歌单/队列持久化只保留解析播放地址所需的源元数据，丢掉体积大的原始响应 */
const PLAYBACK_META_KEYS = [
  'hash', 'sqhash', '320hash', 'album_id', 'audio_id', 'album_audio_id',
  'albumId', 'albumAudioId', 'mixsongid', 'mid', 'media_mid', 'strMediaMid',
  'album_mid', 'albumMid', 'songid', 'song_id', 'copyrightId', 'contentId',
  'songname', 'singername', 'album_name', 'filename', 'remark', 'duration',
  'filesize', 'sqfilesize', '320filesize', 'privilege', 'pay_type', 'extname',
];

function compactMeta(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  let count = 0;
  const put = (dst, key, val, depth) => {
    if (count > 160 || val === undefined || val === null) return;
    const t = typeof val;
    if (t === 'string') {
      if (val.length > 3000) return;
      dst[key] = val; count++;
    } else if (t === 'number' || t === 'boolean') {
      dst[key] = val; count++;
    } else if (Array.isArray(val) && depth < 2) {
      const arr = [];
      for (const v of val.slice(0, 30)) {
        if (typeof v === 'string' && v.length <= 3000) arr.push(v);
        else if (typeof v === 'number' || typeof v === 'boolean') arr.push(v);
        else if (v && typeof v === 'object' && depth < 1) {
          const o = {};
          let n = 0;
          for (const [k2, v2] of Object.entries(v)) {
            if (n >= 20) break;
            const pt = typeof v2;
            if (pt === 'string' && v2.length <= 1000) { o[k2] = v2; n++; }
            else if (pt === 'number' || pt === 'boolean') { o[k2] = v2; n++; }
          }
          if (n) arr.push(o);
        }
      }
      if (arr.length) { dst[key] = arr; count++; }
    } else if (t === 'object' && depth < 2) {
      const o = {};
      let n = 0;
      for (const [k2, v2] of Object.entries(val)) {
        if (n >= 50) break;
        const before = count;
        put(o, k2, v2, depth + 1);
        if (count > before) n++;
      }
      if (n) { dst[key] = o; count++; }
    }
  };
  // 白名单中的关键解析字段优先保留，再补充源搜索的自定义字段
  for (const k of PLAYBACK_META_KEYS) {
    if (raw[k] !== undefined && raw[k] !== null) put(out, k, raw[k], 0);
  }
  for (const [k, v] of Object.entries(raw)) {
    if (out[k] !== undefined) continue;
    put(out, k, v, 0);
  }
  return out;
}

function stripItem(item) {
  const { raw, coverOffline, ...rest } = item;
  const meta = compactMeta(raw);
  if (meta && Object.keys(meta).length) rest.raw = meta;
  return rest;
}

function addToQueue(item, play = false) {
  if (!state.queue.some((q) => q.key === item.key)) {
    state.queue.push(stripItem(item));
    saveQueue();
    renderQueue();
  }
  if (play) playItem(item);
}

function playItem(item, opts = {}) {
  if (!state.queue.some((q) => q.key === item.key)) {
    state.queue.push(stripItem(item));
    saveQueue();
    renderQueue();
  }
  state.current = item;
  state.currentIndex = state.queue.findIndex((q) => q.key === item.key);
  setNowPlaying(item);
  if (!item.cover) ensureItemCover(item);
  if ($('#lyrics-view')?.classList.contains('show')) loadLyrics(item);
  renderQueue();
  highlightPlaying();

  const token = ++state.playToken;
  try { audio.pause(); } catch { /* ignore */ }
  clearResumeListener();
  state.triedSources = new Set();
  state.playErrors = [];
  state.currentPlayUrl = '';
  state.resolvedKey = '';
  state.resumeAt = Number(opts.resumeAt) || 0;
  state.playFailed = false;
  state.loadingKeys.add(item.key);
  setCardLoading(item.key, true);
  $('#player-sub').textContent = '正在匹配音乐源…';

  startPlayback(item, token, state.resumeAt, { skipCache: !!opts.skipCache })
    .catch((err) => {
      if (token !== state.playToken) return;
      showPlayFailure(err);
      maybeAutoSkip(token);
    })
    .finally(() => {
      state.loadingKeys.delete(item.key);
      setCardLoading(item.key, false);
    });
}

function updateSub(item, got) {
  const p = platform(item.source);
  const parts = [p.name, '解析源：' + got.via];
  if (got.quality && got.quality !== state.quality) parts.push('音质 ' + (QUALITY_LABEL[got.quality] || got.quality));
  $('#player-sub').textContent = parts.join(' · ');
}

function applyPlayerCover(item) {
  const cover = $('#player-cover');
  if (!cover || !item) return;
  const coverUrl = item.coverOffline || item.cover;
  if (coverUrl) {
    cover.style.backgroundImage = 'url("' + coverUrl.replace(/"/g, '%22') + '")';
    cover.classList.add('has-img');
    cover.textContent = '';
  } else {
    cover.style.backgroundImage = '';
    cover.classList.remove('has-img');
    cover.style.background = 'linear-gradient(135deg,' + platform(item.source).color + ', #1e293b)';
    cover.textContent = platform(item.source).short;
  }
}

function setNowPlaying(item) {
  $('#player-title').textContent = item.name || '未在播放';
  $('#player-sub').textContent = item.singer || '—';
  applyPlayerCover(item);
  document.documentElement.style.setProperty('--accent', platform(item.source).color);
}

function normalizeImageUrl(url) {
  if (typeof url !== 'string') return '';
  let s = url.trim();
  if (!s) return '';
  if (s.startsWith('//')) s = 'https:' + s;
  if (/^http:\/\//i.test(s)) s = upgradeToHttps(s);
  if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
  return '';
}

function updateCoverUi(item) {
  if (!item?.cover) return;
  $$('#results [data-key]').forEach((card) => {
    if (card.dataset.key !== item.key) return;
    const box = card.querySelector('.card-cover');
    if (!box) return;
    box.classList.remove('noimg');
    let img = box.querySelector('img');
    if (!img) {
      img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => { img.remove(); box.classList.add('noimg'); });
      box.insertBefore(img, box.firstChild);
    }
    img.src = item.cover;
  });
  if (state.current?.key === item.key) {
    applyPlayerCover(state.current);
    setupMediaSession(state.current);
  }
}

/** 源搜索/源播放结果常缺少封面：依次调用启用源的 pic 动作补图，失败静默忽略 */
async function ensureItemCover(item) {
  if (!item) return '';
  if (item.cover) return item.cover;
  const known = state.current?.key === item.key && state.current.cover ? state.current.cover
    : ([...state.results, ...state.queue].find((it) => it.key === item.key && it.cover)?.cover || '');
  if (known) { item.cover = known; return known; }
  const enabled = state.sources.filter((r) => r.enabled);
  const sig = enabled.map((r) => r.id).join(',');
  if (state.coverTried.get(item.key) === sig) return '';
  state.coverTried.set(item.key, sig);
  for (const rec of enabled) {
    try {
      const rt = await ensureRuntime(rec);
      if (!rt.sources.includes(item.source)) continue;
      const info = rt.getSourceInfo(item.source);
      if (!info.actions.includes('pic')) continue;
      const url = await rt.getPic({ source: item.source, musicInfo: buildMusicInfo(item) });
      const normalized = normalizeImageUrl(url);
      if (!normalized) continue;
      item.cover = normalized;
      for (const list of [state.results, state.queue]) {
        for (const it of list) {
          if (it.key === item.key && !it.cover) it.cover = normalized;
        }
      }
      if (state.current && state.current.key === item.key) state.current.cover = normalized;
      updateCoverUi(item);
      return normalized;
    } catch { /* try next source */ }
  }
  return '';
}

function setupMediaSession(item) {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: item.name || '',
    artist: item.singer || '',
    album: item.album || '',
    artwork: item.cover ? [{ src: item.cover, sizes: '500x500' }] : [],
  });
  const act = (name, fn) => { try { navigator.mediaSession.setActionHandler(name, fn); } catch { /* ignore */ } };
  act('play', () => audio.play());
  act('pause', () => audio.pause());
  act('previoustrack', () => playPrev());
  act('nexttrack', () => playNext());
  act('seekto', (e) => { if (e.fastSeek && 'fastSeek' in audio) audio.fastSeek(e.seekTime); else audio.currentTime = e.seekTime; });
}

function playNext(fromEnded = false) {
  if (!state.queue.length) return;
  const len = state.queue.length;
  // 单曲循环：自然播完时重播当前曲；手动点下一首仍前进
  if (fromEnded && state.playMode === 'one' && state.current) {
    try {
      audio.currentTime = 0;
      audio.play().catch(() => { /* ignore */ });
    } catch { /* ignore */ }
    return;
  }
  let next;
  if (state.playMode === 'shuffle' && len > 1) {
    do { next = Math.floor(Math.random() * len); } while (next === state.currentIndex);
  } else {
    next = (state.currentIndex + 1) % len;
  }
  const item = state.queue[next];
  if (item) playItem(item);
}

function playPrev() {
  if (!state.queue.length) return;
  const prev = (state.currentIndex - 1 + state.queue.length) % state.queue.length;
  const item = state.queue[prev];
  if (item) playItem(item);
}

function togglePlay() {
  if (state.playFailed && state.current) {
    playItem(state.current);
    return;
  }
  if (!audio.src) {
    if (state.queue.length) playItem(state.queue[Math.max(0, state.currentIndex)]);
    else toast('先搜索并点一首歌吧', 'info');
    return;
  }
  if (audio.paused) audio.play().catch(() => toast('播放失败', 'error'));
  else audio.pause();
}

function updatePlayButton() {
  const btn = $('#btn-play');
  btn.innerHTML = audio && !audio.paused ? ICONS.pause : ICONS.play;
}

function updateModeButton() {
  const btn = $('#btn-mode');
  if (!btn) return;
  btn.innerHTML = state.playMode === 'shuffle' ? ICONS.modeShuffle
    : state.playMode === 'one' ? ICONS.modeOne : ICONS.modeList;
  const label = '播放模式：' + PLAY_MODE_LABEL[state.playMode];
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.classList.toggle('on', state.playMode !== 'list');
}

function cyclePlayMode() {
  const i = PLAY_MODES.indexOf(state.playMode);
  state.playMode = PLAY_MODES[(i + 1) % PLAY_MODES.length];
  try { localStorage.setItem(LS.playMode, state.playMode); } catch { /* ignore */ }
  updateModeButton();
  toast(PLAY_MODE_LABEL[state.playMode], 'info');
}

/* ------------------------------- 歌词 ------------------------------- */
function normalizeLyric(got) {
  const lines = parseLrc(got.lrc || '');
  if (lines.length) {
    return { status: 'ready', lines, trans: alignTranslation(lines, got.trans || ''), raw: got.lrc, via: got.via || '' };
  }
  const raw = String(got.lrc || '');
  return { status: raw.trim() ? 'plain' : 'empty', lines: [], trans: [], raw, via: got.via || '' };
}

async function loadLyrics(item) {
  if (!item) { renderLyrics(); return; }
  state.lyricsKey = item.key;
  const cached = lyricCache.get(item.key);
  if (cached) { state.lyrics = normalizeLyric(cached); renderLyrics(); return; }
  state.lyrics = { status: 'loading', lines: [], trans: [], raw: '', via: '' };
  renderLyrics();

  // 1) 自定义源若支持 lyric 动作，优先用源
  for (const rec of state.sources.filter((r) => r.enabled)) {
    try {
      const rt = await ensureRuntime(rec);
      const info = rt.getSourceInfo(item.source);
      if (!info.actions.includes('lyric')) continue;
      const got = await rt.getLyric({ source: item.source, musicInfo: buildMusicInfo(item) });
      if (got?.lrc) {
        const raw = { lrc: got.lrc, trans: got.trans || '', via: rec.name };
        setLyric(item.key, raw);
        if (state.lyricsKey !== item.key) return;
        state.lyrics = normalizeLyric(raw);
        renderLyrics();
        return;
      }
    } catch { /* 继续尝试下一个源 */ }
  }

  // 2) 内置歌词接口
  try {
    const got = await fetchLyrics(item);
    if (state.lyricsKey !== item.key) return;
    state.lyrics = normalizeLyric(got);
    renderLyrics();
  } catch (e) {
    if (state.lyricsKey !== item.key) return;
    state.lyrics = { status: 'empty', lines: [], trans: [], raw: '', error: e.message || String(e) };
    renderLyrics();
  }
}

function renderLyrics() {
  const item = state.current;
  const ly = state.lyrics;
  const title = $('#lyrics-title');
  const sub = $('#lyrics-sub');
  const cover = $('#lyrics-cover');
  const bg = $('#lyrics-bg');
  if (!title) return;

  title.textContent = item ? item.name : '未在播放';
  sub.textContent = item
    ? [item.singer, platform(item.source).name, ly?.via].filter(Boolean).join(' · ')
    : '—';

  const lyricsCoverUrl = item ? (item.coverOffline || item.cover) : '';
  if (lyricsCoverUrl) {
    cover.style.backgroundImage = 'url("' + lyricsCoverUrl.replace(/"/g, '%22') + '")';
    cover.textContent = '';
    bg.style.backgroundImage = 'url("' + lyricsCoverUrl.replace(/"/g, '%22') + '")';
  } else {
    cover.style.backgroundImage = '';
    cover.style.background = 'linear-gradient(135deg,' + platform(item?.source || 'kg').color + ', #1e293b)';
    cover.textContent = item ? platform(item.source).short : '';
    bg.style.backgroundImage = '';
  }

  const list = $('#lyrics-list');
  if (!item) { list.innerHTML = '<div class="lyrics-empty">播放一首歌后查看歌词</div>'; return; }
  if (!ly || ly.status === 'loading') {
    list.innerHTML = '<div class="lyrics-loading"><span class="lyrics-spinner"></span>正在获取歌词…</div>';
    return;
  }
  if (ly.status === 'empty' || (!ly.lines.length && !ly.raw)) {
    list.innerHTML = '<div class="lyrics-empty">暂无歌词<span>' + esc(ly.error || '可能是纯音乐，或歌词接口暂时不可用') + '</span></div>';
    return;
  }
  if (ly.status === 'plain') {
    list.innerHTML = String(ly.raw).split(/\r?\n/).map((t) => t.trim()).filter(Boolean)
      .map((t, i) => '<p class="lyric-line plain" data-idx="' + i + '">' + esc(t) + '</p>').join('');
    state.lyricsActive = -1;
    updateLyricsActive(true);
    return;
  }
  const parts = [];
  for (let i = 0; i < ly.lines.length; i++) {
    const l = ly.lines[i];
    if (i > 0) {
      const gap = l.time - ly.lines[i - 1].time;
      if (gap >= 8) parts.push('<div class="lyric-gap" aria-hidden="true">· · · 间奏 ' + Math.round(gap) + 's · · ·</div>');
    }
    const tr = ly.trans[i] || '';
    let orig;
    if (l.words && l.words.length > 1) {
      orig = '<span class="lyric-orig lyric-words">' + l.words.map((w) =>
        '<span class="lyric-word" data-time="' + w.time + '">' + esc(w.text) + '</span>').join('') + '</span>';
    } else {
      orig = '<span class="lyric-orig">' + esc(l.text) + '</span>';
    }
    parts.push('<button class="lyric-line" data-idx="' + i + '" data-time="' + l.time + '">' +
      orig +
      (tr ? '<span class="lyric-trans">' + esc(tr) + '</span>' : '') +
    '</button>');
  }
  list.innerHTML = parts.join('');
  state.lyricsActive = -1;
  updateLyricsActive(true);
}

function updateLyricWords(lineEl, t) {
  if (!lineEl) return;
  const words = lineEl.querySelectorAll('.lyric-word[data-time]');
  if (!words.length) return;
  let activeIdx = -1;
  for (let i = 0; i < words.length; i++) {
    if (Number(words[i].dataset.time) <= t) activeIdx = i;
    else break;
  }
  for (let i = 0; i < words.length; i++) {
    words[i].classList.toggle('past', i <= activeIdx);
    words[i].classList.toggle('active', i === activeIdx);
  }
}

function updateLyricsActive(force = false) {
  const ly = state.lyrics;
  if (!ly || !ly.lines.length && ly.status !== 'plain') return;
  const t = audio.currentTime + 0.08;
  const list = $('#lyrics-list');
  if (ly.status === 'plain') {
    const lines = $$('.lyric-line.plain', list);
    if (!lines.length) return;
    const dur = Number(audio.duration);
    let idx = 0;
    if (Number.isFinite(dur) && dur > 0) {
      idx = Math.min(lines.length - 1, Math.floor((audio.currentTime / dur) * lines.length));
    }
    if (idx === state.lyricsActive && !force) return;
    state.lyricsActive = idx;
    lines.forEach((el, i) => el.classList.toggle('active', i === idx));
    const active = lines[idx];
    if (active && $('#lyrics-view').classList.contains('show')) {
      const listRect = list.getBoundingClientRect();
      const lineRect = active.getBoundingClientRect();
      const delta = (lineRect.top - listRect.top) - (list.clientHeight - lineRect.height) / 2;
      if (Math.abs(delta) > 1) {
        if (typeof list.scrollTo === 'function') list.scrollTo({ top: list.scrollTop + delta, behavior: 'smooth' });
        else list.scrollTop += delta;
      }
    }
    return;
  }
  if (ly.status !== 'ready') return;
  let idx = -1;
  for (let i = 0; i < ly.lines.length; i++) {
    if (ly.lines[i].time <= t) idx = i;
    else break;
  }
  if (idx === state.lyricsActive && !force) {
    const cur = list.querySelector('.lyric-line.active');
    if (cur) updateLyricWords(cur, t);
    return;
  }
  state.lyricsActive = idx;
  $$('.lyric-line', list).forEach((el) => {
    const on = Number(el.dataset.idx) === idx;
    el.classList.toggle('active', on);
    if (!on) el.querySelectorAll('.lyric-word.past, .lyric-word.active').forEach((w) => w.classList.remove('past', 'active'));
  });
  const active = list.querySelector('.lyric-line.active');
  if (active) updateLyricWords(active, t);
  // 只滚歌词列表本身：scrollIntoView 会连带滚动 overflow:hidden 的祖先（歌词层/面板），
  // 导致头部被顶出、底部露出与播放器之间的空隙
  if (active && $('#lyrics-view').classList.contains('show')) {
    const listRect = list.getBoundingClientRect();
    const lineRect = active.getBoundingClientRect();
    const delta = (lineRect.top - listRect.top) - (list.clientHeight - lineRect.height) / 2;
    if (Math.abs(delta) > 1) {
      if (typeof list.scrollTo === 'function') list.scrollTo({ top: list.scrollTop + delta, behavior: 'smooth' });
      else list.scrollTop += delta;
    }
  }
}

function openLyrics() {
  // 打开前/后重测播放器高度，避免布局变化后仍留缝
  armPlayerHeightSync();
  openLayer($('#lyrics-view'));
  // 防御：若之前 scrollIntoView/焦点滚动把面板或歌词层顶偏，打开时复位
  const view = $('#lyrics-view');
  view.scrollTop = 0;
  view.scrollLeft = 0;
  const panel = view.querySelector('.lyrics-panel');
  if (panel) { panel.scrollTop = 0; panel.scrollLeft = 0; }
  if (state.current) loadLyrics(state.current);
  else renderLyrics();
}

function closeLyrics() {
  closeLayer($('#lyrics-view'));
}

/* ----------------------------- 缓存 / 下载 ----------------------------- */
function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '未知大小';
  if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

function guessExt(url, mime, quality) {
  const m = /\.(mp3|flac|m4a|aac|ogg|wav)(?:$|[?#])/i.exec(String(url || ''));
  if (m) return m[1].toLowerCase();
  const t = String(mime || '').toLowerCase();
  if (t.includes('flac')) return 'flac';
  if (t.includes('mp4') || t.includes('m4a') || t.includes('aac')) return 'm4a';
  if (t.includes('ogg')) return 'ogg';
  if (t.includes('wav')) return 'wav';
  return qualityRank(quality) >= QUALITY_RANK.flac ? 'flac' : 'mp3';
}

/** 按魔数嗅探真实音频格式，返回 { ext, mime }；无法识别返回 null */
function sniffAudioFormat(bytes) {
  if (!bytes || bytes.length < 12) return null;
  const b = bytes;
  // FLAC: "fLaC"
  if (b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43) {
    return { ext: 'flac', mime: 'audio/flac' };
  }
  // MP4/M4A: ...."ftyp"
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    return { ext: 'm4a', mime: 'audio/mp4' };
  }
  // OGG: "OggS"
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) {
    return { ext: 'ogg', mime: 'audio/ogg' };
  }
  // WAV: "RIFF"...."WAVE"
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
      && b[8] === 0x57 && b[9] === 0x41 && b[10] === 0x56 && b[11] === 0x45) {
    return { ext: 'wav', mime: 'audio/wav' };
  }
  // MP3: "ID3" 或帧同步 0xFFEx
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) {
    return { ext: 'mp3', mime: 'audio/mpeg' };
  }
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) {
    // ADTS AAC：layer bits = 00；否则按 MPEG 音频层视为 mp3
    const layer = (b[1] >> 1) & 0x03;
    if (layer === 0) return { ext: 'aac', mime: 'audio/aac' };
    return { ext: 'mp3', mime: 'audio/mpeg' };
  }
  return null;
}

async function readBlobHead(blob, n = 16) {
  try {
    const slice = blob.slice(0, n);
    if (typeof slice.arrayBuffer === 'function') return new Uint8Array(await slice.arrayBuffer());
    if (typeof FileReader !== 'function') return null;
    return await new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(new Uint8Array(fr.result));
      fr.onerror = () => resolve(null);
      fr.readAsArrayBuffer(slice);
    });
  } catch {
    return null;
  }
}

/**
 * 修正缓存 blob 的 MIME：旧记录可能存了错误 Content-Type（如 octet-stream），
 * 导致 objectURL 播放失败；按文件头嗅探后重建正确类型的 Blob。
 */
async function normalizeCachedBlob(blob) {
  if (!blob) throw new Error('缓存为空');
  const head = await readBlobHead(blob, 16);
  const fmt = sniffAudioFormat(head);
  if (fmt) {
    if (blob.type === fmt.mime) return blob;
    return new Blob([blob], { type: fmt.mime });
  }
  // 无法嗅探：若 MIME 不是已知音频类型，改成 octet-stream 让浏览器自行嗅探
  const t = String(blob.type || '').toLowerCase();
  const knownAudio = /^(audio|video)\//.test(t) || t === 'application/ogg';
  if (t && !knownAudio) return new Blob([blob], { type: 'application/octet-stream' });
  return blob;
}

function trackFileBase(rec) {
  let template = DEFAULT_FILENAME_TEMPLATE;
  let conflict = DEFAULT_FILENAME_CONFLICT;
  try {
    template = localStorage.getItem(LS.filenameTemplate) || DEFAULT_FILENAME_TEMPLATE;
    conflict = localStorage.getItem(LS.filenameConflict) || DEFAULT_FILENAME_CONFLICT;
  } catch { /* ignore */ }
  return renderTrackBase(rec, {
    template,
    conflict,
    qualityLabel: QUALITY_LABEL[rec.quality] || rec.quality || '',
  });
}

function bindFilenameSettings() {
  const tpl = $('#filename-template');
  const conflict = $('#filename-conflict');
  if (tpl) {
    try { tpl.value = localStorage.getItem(LS.filenameTemplate) || DEFAULT_FILENAME_TEMPLATE; } catch { tpl.value = DEFAULT_FILENAME_TEMPLATE; }
    tpl.addEventListener('input', () => {
      const v = tpl.value.trim() || DEFAULT_FILENAME_TEMPLATE;
      try { localStorage.setItem(LS.filenameTemplate, v); } catch { /* ignore */ }
    });
  }
  if (conflict) {
    let cur = DEFAULT_FILENAME_CONFLICT;
    try { cur = localStorage.getItem(LS.filenameConflict) || DEFAULT_FILENAME_CONFLICT; } catch { /* ignore */ }
    if (![...conflict.options].some((o) => o.value === cur)) cur = DEFAULT_FILENAME_CONFLICT;
    conflict.value = cur;
    conflict.addEventListener('change', () => {
      try { localStorage.setItem(LS.filenameConflict, conflict.value); } catch { /* ignore */ }
    });
  }
  const reset = $('#btn-filename-reset');
  if (reset) {
    reset.addEventListener('click', () => {
      try {
        localStorage.removeItem(LS.filenameTemplate);
        localStorage.removeItem(LS.filenameConflict);
      } catch { /* ignore */ }
      if (tpl) tpl.value = DEFAULT_FILENAME_TEMPLATE;
      if (conflict) conflict.value = DEFAULT_FILENAME_CONFLICT;
      toast('已恢复默认文件名设置', 'success');
    });
  }
  const hint = $('#filename-tokens');
  if (hint) hint.textContent = FILENAME_TOKENS.map((k) => '{' + k + '}').join(' ');
}

function cacheFilename(rec) {
  return trackFileBase(rec) + '.' + (rec.ext || guessExt(rec.url, rec.mime, rec.quality));
}

function saveBlob(blob, filename) {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    toast('当前浏览器不支持直接导出，请使用缓存库播放', 'warn');
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }, 4000);
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, ms);
    Promise.resolve(promise).then(
      (value) => { if (!settled) { settled = true; clearTimeout(timer); resolve(value); } },
      () => { if (!settled) { settled = true; clearTimeout(timer); resolve(null); } },
    );
  });
}

/** 导出时取封面：优先缓存里的 coverBlob，其次网络（限时，失败忽略） */
async function coverForExport(rec) {
  if (rec.coverBlob) return rec.coverBlob;
  if (!rec.cover) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch { /* ignore */ } }, 8000) : 0;
    const res = await fetch(rec.cover, { credentials: 'omit', mode: 'cors', cache: 'force-cache', signal: ctrl?.signal });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size > 0 && blob.size < 3 * 1024 * 1024 && /^image\//.test(blob.type || '')) return blob;
  } catch { /* ignore */ }
  return null;
}

/** 导出时取歌词：命中歌词缓存直接用，否则限时联网获取 */
async function lyricsForExport(rec) {
  const cached = lyricCache.get(rec.key);
  if (cached?.lrc) return cached.lrc;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '';
  try {
    const got = await withTimeout(fetchLyrics(rec), 8000);
    return got?.lrc || '';
  } catch {
    return '';
  }
}

/**
 * 导出歌曲文件：把封面/歌词/歌曲信息写入音频标签，不支持内嵌时旁挂 .lrc。
 * @returns {Promise<{embedded:boolean, lyrics:boolean, cover:boolean, reason?:string}>}
 */
async function exportTrackFile(rec, onStatus) {
  if (!rec?.blob) throw new Error('缓存文件不可用');
  const ext = rec.ext || guessExt(rec.url, rec.mime, rec.quality);
  const base = trackFileBase(rec);
  onStatus?.('正在获取封面与歌词…');
  const [cover, lyrics] = await Promise.all([coverForExport(rec), lyricsForExport(rec)]);
  onStatus?.('正在写入标签…');
  let tagged;
  try {
    tagged = await tagAudioFile(rec.blob, ext, {
      title: rec.name,
      artist: rec.singer,
      album: rec.album,
      lyrics,
      cover,
    });
  } catch (e) {
    tagged = { blob: rec.blob, embedded: false, reason: e?.message || String(e) };
  }
  saveBlob(tagged.blob, base + '.' + ext);
  if (!tagged.embedded && lyrics) {
    const lrc = new Blob([lyrics], { type: 'text/plain;charset=utf-8' });
    setTimeout(() => saveBlob(lrc, base + '.lrc'), 500);
  }
  return { embedded: !!tagged.embedded, lyrics: !!lyrics, cover: !!cover, reason: tagged.reason };
}

function makeProgressToast(text) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast show';
  el.textContent = text;
  box.appendChild(el);
  let closed = false;
  const close = (delay) => {
    if (closed) return;
    closed = true;
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, delay);
  };
  return {
    update(t) { if (!closed) el.textContent = t; },
    done(t) { if (closed) return; el.textContent = t; el.classList.add('success'); close(2200); },
    fail(t) { if (closed) return; el.textContent = t; el.classList.add('error'); close(5200); },
  };
}

async function fetchBlobWithProgress(url, onProgress, opts = {}) {
  const signal = opts.signal;
  const resumeKey = opts.resumeKey || '';
  const partials = !!(resumeKey && canUsePartials());
  let prev = 0;
  if (partials) {
    try { prev = await getPartialSize(resumeKey); } catch { prev = 0; }
    if (prev > MAX_CACHE_BYTES) {
      await deletePartial(resumeKey).catch(() => {});
      prev = 0;
    }
  }

  const doFetch = async (offset) => fetch(url, {
    credentials: 'omit',
    mode: 'cors',
    cache: 'no-store',
    headers: buildRangeHeaders(offset),
    signal,
  });

  let res = await doFetch(prev);
  let decision = resumeOffsetFor(res, prev);
  if (decision.status === 416 && prev > 0 && partials) {
    await deletePartial(resumeKey).catch(() => {});
    prev = 0;
    res = await doFetch(0);
    decision = resumeOffsetFor(res, 0);
  }
  if (res.status === 416) throw new Error('续传位置失效，请重试');
  if (!res.ok) throw new Error('HTTP ' + res.status);

  if (prev > 0 && !decision.resume) {
    // 服务端忽略 Range（200）或 206 缺少可信的 Content-Range：不能把当前响应
    // 直接拼到旧分片后面，必须丢弃旧分片并从头获取。
    if (res.status !== 200) {
      try { await res.body?.cancel?.(); } catch { /* ignore */ }
      await deletePartial(resumeKey).catch(() => {});
      prev = 0;
      res = await doFetch(0);
      if (res.status === 416) throw new Error('续传位置失效，请重试');
      if (!res.ok) throw new Error('HTTP ' + res.status);
    } else {
      await deletePartial(resumeKey).catch(() => {});
      prev = 0;
    }
    decision = resumeOffsetFor(res, prev);
  }

  const mime = res.headers.get('content-type') || '';
  const offset = decision.resume ? prev : 0;
  let total = Number(res.headers.get('content-length')) || 0;
  if (res.status === 206) {
    const cr = parseContentRange(res.headers.get('content-range'));
    if (!cr || cr.start !== offset) {
      try { await res.body?.cancel?.(); } catch { /* ignore */ }
      throw new Error('服务端返回了无效的分段响应，请重试');
    }
    total = cr.total || (offset + total);
  }
  const incompleteError = (loaded) => new Error('下载不完整（' + loaded + '/' + (total || '?') + '），已保留断点，请重试');

  if (!res.body || typeof res.body.getReader !== 'function') {
    let blob;
    if (typeof res.blob === 'function') blob = await res.blob();
    else if (typeof res.arrayBuffer === 'function') {
      blob = new Blob([await res.arrayBuffer()], { type: mime || 'application/octet-stream' });
    } else {
      throw new Error('当前环境不支持读取音频数据');
    }
    const loaded = offset + blob.size;
    if (!isCompleteDownload(loaded, total)) throw incompleteError(loaded);
    if (offset > 0) {
      const part = await readPartialBlob(resumeKey);
      if (!part) throw new Error('分片合并失败');
      const type = mime || blob.type || 'application/octet-stream';
      const merged = new Blob([part, blob], { type });
      if (!isCompleteDownload(merged.size, total)) throw incompleteError(merged.size);
      await deletePartial(resumeKey).catch(() => {});
      onProgress?.(merged.size, total || merged.size);
      return { blob: merged, mime: type };
    }
    onProgress?.(loaded, total || loaded);
    return { blob, mime: mime || blob.type };
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = offset;
  const usePartial = partials;
  try {
    while (true) {
      if (signal?.aborted) {
        try { await reader.cancel(); } catch { /* ignore */ }
        const err = new Error('已暂停');
        err.name = 'AbortError';
        throw err;
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      if (usePartial) {
        const ok = await appendPartial(resumeKey, value);
        if (!ok) throw new Error('当前浏览器不支持分片续传');
      } else {
        chunks.push(value);
      }
      loaded += value.length;
      onProgress?.(loaded, total);
      if (loaded > MAX_CACHE_BYTES) {
        try { await reader.cancel(); } catch { /* ignore */ }
        if (usePartial) await deletePartial(resumeKey).catch(() => {});
        throw new Error('文件超过 ' + Math.round(MAX_CACHE_BYTES / 1024 / 1024) + 'MB，已取消');
      }
    }
  } catch (e) {
    // 暂停/网络中断保留分片，下次从已写入字节续传
    if (e?.name === 'AbortError') throw e;
    throw e;
  }
  if (!isCompleteDownload(loaded, total)) throw incompleteError(loaded);
  if (usePartial) {
    const file = await readPartialBlob(resumeKey);
    if (!file) throw new Error('分片合并失败');
    if (!isCompleteDownload(file.size, total)) throw incompleteError(file.size);
    await deletePartial(resumeKey).catch(() => {});
    const type = mime || file.type || 'application/octet-stream';
    const blob = file.type === type ? file : new Blob([file], { type });
    return { blob, mime: type };
  }
  const blob = new Blob(chunks, { type: mime || 'application/octet-stream' });
  return { blob, mime: mime || blob.type };
}
async function resolveBestUrl(item) {
  const records = state.sources.filter((r) => r.enabled);
  const errors = [];
  for (const rec of records) {
    try {
      const prepared = await prepareSource(rec, item, state.quality);
      return await resolveSourceUrl(rec, item, state.quality, prepared);
    } catch (e) {
      errors.push({ name: rec.name, error: e });
    }
  }
  // 无源或全部失败：尝试搜索结果自带的直链（Audius/iTunes/咪咕）
  if (typeof item.directUrl === 'string' && /^https?:\/\//i.test(item.directUrl)) {
    return { url: item.directUrl, via: '平台直链', quality: state.quality };
  }
  if (!records.length) throw new Error('本工具不内置播放源，请先在「源管理」导入音乐源');
  const detail = formatPlayErrors(errors);
  throw new Error('所有音乐源均失效' + (detail ? '：' + detail : ''));
}

/**
 * 下载音频并写入缓存（不负责导出文件；单曲下载上限见 fetchBlobWithProgress）。
 * 封面并行下载，按文件头校正格式/音质，写入前执行 LRU 预算淘汰。
 * @param {object} item 歌曲元数据
 * @param {string} url 已解析（并升级过 https）的播放地址
 * @param {{quality?:string, via?:string, onProgress?:(loaded:number,total:number)=>void}} opts
 * @returns {Promise<{rec:object, put:object, evicted:number}>}
 */
async function storeTrackCache(item, url, opts = {}) {
  // 封面与音频并行下载（封面失败不影响缓存）
  const coverPromise = (async () => {
    let coverUrl = item.cover;
    if (!coverUrl) {
      try { coverUrl = await ensureItemCover(item); } catch { coverUrl = ''; }
    }
    if (!coverUrl) return null;
    try {
      const res = await fetch(coverUrl, { credentials: 'omit', mode: 'cors', cache: 'force-cache' });
      if (!res.ok) return null;
      const b = await res.blob();
      if (b.size > 0 && b.size < 2 * 1024 * 1024 && /^image\//.test(b.type || '')) return b;
    } catch { /* ignore */ }
    return null;
  })();
  const resumeKey = opts.resumeKey || '';
  const { blob, mime } = await fetchBlobWithProgress(url, opts.onProgress, {
    signal: opts.signal,
    resumeKey,
  });
  const coverBlob = await coverPromise;
  // 按文件头校正真实格式/ MIME / 音质（源常把非 flac 内容标成 flac）
  const head = await readBlobHead(blob, 16);
  const fmt = sniffAudioFormat(head);
  const ext = fmt?.ext || guessExt(url, mime, opts.quality);
  const finalMime = fmt?.mime || mime || 'application/octet-stream';
  let quality = opts.quality;
  if (fmt && fmt.ext !== 'flac' && qualityRank(quality) >= QUALITY_RANK.flac) {
    // 请求无损但实际不是 FLAC：按码率估算真实档位，避免缓存库误标「无损」
    const dur = Number(item.duration) || 0;
    const kbps = dur > 0 ? Math.round((blob.size * 8) / dur / 1000) : 0;
    quality = kbps >= 280 ? '320k' : kbps >= 176 ? '192k' : '128k';
  }
  const finalBlob = blob.type === finalMime ? blob : new Blob([blob], { type: finalMime });
  const rec = {
    key: item.key,
    name: item.name,
    singer: item.singer,
    album: item.album,
    source: item.source,
    cover: item.cover,
    id: item.id,
    mid: item.mid,
    songmid: item.songmid,
    hash: item.hash,
    duration: item.duration,
    blob: finalBlob,
    mime: finalMime,
    ext,
    size: finalBlob.size,
    quality,
    via: opts.via || '',
    savedAt: Date.now(),
  };
  if (coverBlob) rec.coverBlob = coverBlob;
  // 总容量预算：超限时按 LRU 淘汰旧缓存
  const evicted = await enforceCacheBudget(finalBlob.size);
  const put = await putCachedTrack(rec);
  return { rec, put, evicted };
}

/**
 * 下载候选队列（惰性）：当前播放地址 → 平台直链 → 各启用源逐档音质解析。
 * 解析失败的源写入 errors 供最终提示；用惰性生成器避免重复解析全部源。
 */
async function* downloadCandidates(item, errors = []) {
  const seen = new Set();
  const normalize = (u) => {
    if (typeof u !== 'string') return '';
    let s = u.trim();
    if (s.startsWith('//')) s = 'https:' + s;
    s = upgradeToHttps(s);
    return /^https?:\/\//i.test(s) ? s : '';
  };
  const emit = function* (url, quality, via) {
    const u = normalize(url);
    if (!u || seen.has(u)) return;
    seen.add(u);
    yield { url: u, quality, via };
  };
  if (state.resolvedKey === item.key && /^https?:/i.test(state.currentPlayUrl || '')) {
    yield* emit(state.currentPlayUrl, state.quality, '当前播放');
  }
  if (typeof item.directUrl === 'string') {
    yield* emit(item.directUrl, state.quality, '平台直链');
  }
  for (const rec of state.sources.filter((r) => r.enabled)) {
    let prepared;
    try {
      prepared = await prepareSource(rec, item, state.quality);
    } catch (e) {
      errors.push({ name: rec.name, error: e });
      continue;
    }
    const srcInfo = prepared.rt.getSourceInfo(item.source);
    const attempts = qualityAttempts(srcInfo.actionQualitys?.musicUrl || srcInfo.qualitys, state.quality);
    const musicInfo = buildMusicInfo(item);
    let yielded = false;
    let lastErr = null;
    for (let qi = 0; qi < attempts.length; qi++) {
      try {
        const url = await prepared.rt.getMusicUrl({
          source: item.source,
          quality: attempts[qi],
          musicInfo,
          timeout: qi === 0 ? 15000 : 10000,
        });
        for (const cand of emit(url, attempts[qi], rec.name)) {
          yielded = true;
          yield cand;
        }
      } catch (e) {
        lastErr = e;
        if (/超时/.test(e?.message || '')) break;
      }
    }
    if (!yielded && lastErr) errors.push({ name: rec.name, error: lastErr });
  }
}

const DOWNLOAD_MAX_ACTIVE = 2;

function downloadStatusText(t) {
  if (t.status === 'waiting') return '等待中';
  if (t.status === 'resolving') return t.message || '解析下载地址…';
  if (t.status === 'downloading') return t.message || '下载中…';
  if (t.status === 'pausing') return '正在暂停…';
  if (t.status === 'canceling') return '正在取消…';
  if (t.status === 'paused') return t.message || '已暂停 · 已保留断点';
  if (t.status === 'exporting') return t.message || '正在导出文件…';
  if (t.status === 'done') return t.message || '已完成';
  if (t.status === 'error') return t.message || '下载失败';
  if (t.status === 'canceled') return '已取消';
  return t.message || '';
}

function downloadTaskActive(t) {
  return ['waiting', 'resolving', 'downloading', 'pausing', 'canceling', 'exporting'].includes(t.status);
}

function hasActiveDownloadFor(key) {
  return state.downloadTasks.some((t) => t.item?.key === key && downloadTaskActive(t));
}

let queuePersistTimer = 0;

function saveDownloadQueue() {
  try {
    const tasks = state.downloadTasks
      .filter((t) => !['done', 'canceled'].includes(t.status))
      .slice(0, 40)
      .map((t) => ({
        id: t.id,
        item: t.item,
        status: t.status,
        progress: t.progress || 0,
        loaded: t.loaded || 0,
        total: t.total || 0,
        message: t.message || '',
        error: t.error || '',
        exportFile: !!t.exportFile,
        partialKey: t.partialKey || '',
        lastUrl: t.lastUrl || '',
        lastError: t.lastError || '',
        syncId: t.syncId || '',
      }));
    if (tasks.length) localStorage.setItem(LS.downloadQueue, JSON.stringify(tasks));
    else localStorage.removeItem(LS.downloadQueue);
  } catch { /* 存储空间不足或隐私模式时忽略 */ }
}

function scheduleSaveDownloadQueue() {
  if (queuePersistTimer) return;
  queuePersistTimer = setTimeout(() => {
    queuePersistTimer = 0;
    saveDownloadQueue();
  }, 1000);
}

function restoreDownloadTasks() {
  let list = [];
  try {
    const raw = localStorage.getItem(LS.downloadQueue);
    if (raw) list = JSON.parse(raw);
  } catch { list = []; }
  if (!Array.isArray(list)) list = [];
  let maxSeq = 0;
  const restored = [];
  for (const t of list.slice(0, 40)) {
    if (!t || !t.item?.key || !t.item?.source) continue;
    const m = /^dl_(\d+)$/.exec(String(t.id || ''));
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
    const status = t.status === 'error' ? 'error' : 'paused';
    restored.push({
      id: t.id || ('dl_' + (++maxSeq)),
      item: t.item,
      status,
      progress: Number(t.progress) || 0,
      loaded: Number(t.loaded) || 0,
      total: Number(t.total) || 0,
      message: status === 'error' ? (t.message || '下载失败') : '刷新后已暂停，点击继续恢复下载',
      error: t.error || '',
      exportFile: !!t.exportFile,
      controller: null,
      partialKey: t.partialKey || '',
      lastUrl: t.lastUrl || '',
      lastError: t.lastError || '',
      syncId: '',
      cancelled: false,
    });
  }
  state.downloadSeq = Math.max(state.downloadSeq, maxSeq, restored.length);
  state.downloadTasks = restored;
  renderDownloadQueue();
  refreshDownloadButton();
}

function updateTaskDom(task) {
  const rows = document.querySelectorAll('#download-queue .dtask');
  let row = null;
  for (const r of rows) if (r.dataset.id === task.id) { row = r; break; }
  if (!row) { renderDownloadQueue(); return; }
  const pct = task.status === 'done' ? 100 : Math.max(0, Math.min(100, Math.round((task.progress || 0) * 100)));
  const bar = row.querySelector('.dtask-bar > i');
  if (bar) bar.style.width = pct + '%';
  const sub = row.querySelector('.dtask-sub');
  if (sub) {
    const size = task.total > 0
      ? formatSize(task.loaded || 0) + ' / ' + formatSize(task.total)
      : (task.loaded ? formatSize(task.loaded) : '');
    sub.textContent = downloadStatusText(task) + (task.status === 'downloading' && size ? ' · ' + size : '');
  }
  row.dataset.status = task.status;
}

function renderDownloadQueue() {
  const wrap = $('#download-queue-wrap');
  const box = $('#download-queue');
  if (!wrap || !box) return;
  const tasks = state.downloadTasks;
  wrap.classList.toggle('hidden', !tasks.length);
  if (!tasks.length) { box.innerHTML = ''; return; }
  box.innerHTML = tasks.map((t) => {
    const pct = t.status === 'done' ? 100 : Math.max(0, Math.min(100, Math.round((t.progress || 0) * 100)));
    let actions = '';
    if (['waiting', 'resolving', 'downloading', 'pausing', 'canceling', 'exporting'].includes(t.status)) {
      if (t.status === 'downloading') {
        actions += '<button class="icon-btn" data-dact="pause" title="暂停">' + ICONS.pause + '</button>';
      }
      if (t.status !== 'canceling') {
        actions += '<button class="icon-btn" data-dact="cancel" title="取消">' + ICONS.close + '</button>';
      }
    } else if (t.status === 'paused') {
      actions += '<button class="icon-btn" data-dact="resume" title="继续">' + ICONS.play + '</button>';
      actions += '<button class="icon-btn danger" data-dact="cancel" title="取消并清理断点">' + ICONS.trash + '</button>';
    } else if (t.status === 'error') {
      actions += '<button class="icon-btn" data-dact="retry" title="重试">' + ICONS.download + '</button>';
      if (t.lastUrl) actions += '<button class="icon-btn" data-dact="open" title="打开直链">' + ICONS.play + '</button>';
      actions += '<button class="icon-btn danger" data-dact="remove" title="移除">' + ICONS.trash + '</button>';
    } else {
      actions += '<button class="icon-btn" data-dact="remove" title="移除记录">' + ICONS.close + '</button>';
    }
    return '<div class="dtask" data-id="' + esc(t.id) + '" data-status="' + esc(t.status) + '">' +
      '<div class="dtask-main">' +
        '<div class="dtask-title">' + esc(t.item?.name || '未知歌曲') + '</div>' +
        '<div class="dtask-sub">' + esc(downloadStatusText(t)) + '</div>' +
        '<div class="dtask-bar"><i style="width:' + pct + '%"></i></div>' +
      '</div>' +
      '<div class="dtask-actions">' + actions + '</div>' +
    '</div>';
  }).join('');
  saveDownloadQueue();
}

function enqueueDownload(item, opts = {}) {
  if (!item?.key) return null;
  const existing = state.downloadTasks.find((t) => t.item?.key === item.key &&
    (downloadTaskActive(t) || t.status === 'paused'));
  if (existing) {
    if (opts.exportFile) existing.exportFile = true;
    if (opts.syncId) existing.syncId = opts.syncId;
    if (existing.status === 'paused') {
      existing.status = 'waiting';
      existing.message = '等待续传…';
      renderDownloadQueue();
      pumpDownloads();
    } else {
      toast('该歌曲已在下载队列中', 'info');
      renderDownloadQueue();
    }
    return existing;
  }
  const task = {
    id: 'dl_' + (++state.downloadSeq),
    item: { ...item },
    status: 'waiting',
    syncId: opts.syncId || '',
    progress: 0,
    loaded: 0,
    total: 0,
    message: '',
    error: '',
    exportFile: !!opts.exportFile,
    controller: null,
    partialKey: '',
    lastUrl: '',
  };
  state.downloadTasks.unshift(task);
  renderDownloadQueue();
  pumpDownloads();
  return task;
}

function pumpDownloads() {
  while (state.downloadActive < DOWNLOAD_MAX_ACTIVE) {
    const task = state.downloadTasks.find((t) => t.status === 'waiting');
    if (!task) break;
    state.downloadActive++;
    task.status = 'resolving';
    task.message = '解析下载地址…';
    renderDownloadQueue();
    runDownloadTask(task).catch((e) => {
      task.status = 'error';
      task.message = '下载失败：' + (e?.message || String(e));
      task.error = task.message;
    }).finally(() => {
      task.controller = null;
      state.downloadActive = Math.max(0, state.downloadActive - 1);
      renderDownloadQueue();
      refreshDownloadButton();
      pumpDownloads();
    });
  }
  refreshDownloadButton();
}

async function runDownloadTask(task) {
  const item = task.item;
  let success = null;
  let reused = false;

  const existing = await getCachedTrack(item.key).catch(() => null);
  if (existing?.blob && cacheQualityOk(existing, state.quality)) {
    success = { rec: existing, put: null, evicted: 0, cached: true };
  } else {
    const eqMeta = await findCachedEquivalent(item, state.quality);
    if (eqMeta) {
      const eq = await getCachedTrack(eqMeta.key).catch(() => null);
      if (eq?.blob) {
        success = {
          rec: {
            ...eq,
            key: item.key,
            name: item.name,
            singer: item.singer,
            album: item.album,
            source: item.source,
            cover: item.cover || eq.cover,
            duration: item.duration ?? eq.duration,
          },
          put: null,
          evicted: 0,
          cached: true,
        };
        reused = true;
      }
    }
  }

  if (!success) {
    const resolveErrors = [];
    let lastErr = null;
    let tried = 0;
    for await (const cand of downloadCandidates(item, resolveErrors)) {
      if (task.cancelled) break;
      tried++;
      task.lastUrl = cand.url;
      task.status = 'downloading';
      task.controller = new AbortController();
      const nextPartialKey = partialKeyFor(item, cand.url);
      if (task.partialKey && task.partialKey !== nextPartialKey) {
        await deletePartial(task.partialKey).catch(() => {});
      }
      task.partialKey = nextPartialKey;
      task.loaded = 0;
      task.total = 0;
      task.progress = 0;
      task.message = '连接 ' + (cand.via || '下载源') + '…';
      if (state.resolvedKey === item.key && state.currentPlayUrl === cand.url && state.currentQuality === cand.quality) {
        task.loaded = 0;
      }
      renderDownloadQueue();
      try {
        success = await storeTrackCache(item, cand.url, {
          quality: cand.quality,
          via: cand.via,
          signal: task.controller.signal,
          resumeKey: task.partialKey,
          onProgress: (loaded, total) => {
            task.loaded = loaded;
            task.total = total || task.total || 0;
            task.progress = task.total > 0 ? Math.min(1, loaded / task.total) : 0;
            task.message = '下载中';
            updateTaskDom(task);
            scheduleSaveDownloadQueue();
          },
        });
        task.controller = null;
        break;
      } catch (e) {
        const ctrl = task.controller;
        task.controller = null;
        const aborted = task.cancelled || task.status === 'pausing' || ctrl?.signal?.aborted || e?.name === 'AbortError';
        if (aborted) {
          if (task.cancelled) break;
          task.status = 'paused';
          task.message = '已暂停 · 已保留断点';
          task.progress = task.total > 0 ? Math.min(1, task.loaded / task.total) : 0;
          renderDownloadQueue();
          return;
        }
        lastErr = e;
      }
    }
    if (task.cancelled) {
      if (task.partialKey) await deletePartial(task.partialKey).catch(() => {});
      task.status = 'canceled';
      task.message = '已取消';
      renderDownloadQueue();
      return;
    }
    if (!success) {
      task.status = 'error';
      if (!tried) {
        const detail = formatPlayErrors(resolveErrors);
        task.message = detail ? '解析失败：' + detail : '没有可用的播放源';
      } else {
        const msg = lastErr?.message || String(lastErr || '下载失败');
        if ((lastErr?.name === 'TypeError' || /fetch|network|cors|failed/i.test(msg)) && /^https?:/i.test(task.lastUrl)) {
          task.message = '该音源未开放跨域下载，可打开/复制直链手动保存';
          task.cors = true;
          try { await navigator.clipboard?.writeText?.(task.lastUrl); } catch { /* ignore */ }
        } else {
          task.message = '下载失败：' + msg;
        }
      }
      task.error = task.message;
      renderDownloadQueue();
      return;
    }
  }

  const { rec, put, evicted, cached } = success;
  if (evicted > 0) toast('缓存接近上限，已清理 ' + evicted + ' 首最旧缓存', 'info', 4000);
  await refreshCacheCount();
  if ($('#cache-modal')?.classList.contains('show')) {
    await loadCacheRecords();
    await renderCacheList();
  }
  task.progress = 1;
  task.loaded = rec.size || task.loaded;
  task.total = rec.size || task.total;
  let exportNote = '';
  if (task.exportFile) {
    task.status = 'exporting';
    task.message = '缓存完成，正在导出文件…';
    renderDownloadQueue();
    const bar = makeProgressToast('准备导出…');
    try {
      const exp = await exportTrackFile(rec, (t) => bar.update(t));
      exportNote = exp.embedded ? '（含封面/歌词）' : '';
      if (put?.persisted) {
        bar.done('已缓存并导出：' + cacheFilename(rec) + exportNote);
      } else if (put) {
        bar.fail('已导出文件；缓存写入失败（' + (put.reason || '未知原因') + '），刷新后离线缓存会丢失');
      } else {
        bar.done((cached ? '已从本地缓存导出' : '已导出文件') + exportNote);
      }
    } catch (e) {
      task.status = 'done';
      task.message = '已缓存，但导出失败：' + (e?.message || String(e));
      renderDownloadQueue();
      return;
    }
  }
  task.status = 'done';
  if (put && !put.persisted) {
    task.message = '已下载；缓存未持久化（' + (put.reason || '未知原因') + '）';
  } else if (reused) {
    task.message = '已复用同曲缓存' + (exportNote ? '并导出' + exportNote : '');
  } else if (task.exportFile) {
    task.message = '已缓存并导出' + exportNote;
  } else if (cached) {
    task.message = '已存在于缓存库';
  } else {
    task.message = '已缓存';
  }
  renderDownloadQueue();
  refreshDownloadButton();
}

async function cancelDownloadTask(task) {
  if (!task) return;
  task.cancelled = true;
  if (['downloading', 'pausing', 'resolving'].includes(task.status)) {
    task.status = 'canceling';
    task.message = '正在取消…';
    task.controller?.abort();
    renderDownloadQueue();
  } else {
    if (task.partialKey) await deletePartial(task.partialKey).catch(() => {});
    task.status = 'canceled';
    task.message = '已取消';
    renderDownloadQueue();
  }
}

function stopPlaylistSync(cancel = true) {
  const syncId = state.syncId;
  state.syncToken++;
  if (cancel && syncId) {
    for (const task of state.downloadTasks) {
      if (task.syncId === syncId && !['done', 'error', 'canceled'].includes(task.status)) {
        cancelDownloadTask(task).catch(() => {});
      }
    }
  }
  state.syncing = false;
  state.syncId = '';
  if (state.openPlaylist) renderPlaylistDetail();
}

async function handleDownloadQueueAction(e) {
  const btn = e.target.closest('[data-dact]');
  const row = e.target.closest('.dtask');
  if (!btn || !row) return;
  const task = state.downloadTasks.find((t) => t.id === row.dataset.id);
  if (!task) return;
  const act = btn.dataset.dact;
  if (act === 'pause') {
    if (task.status !== 'downloading' || !task.controller) return;
    task.status = 'pausing';
    task.message = '正在暂停…';
    task.controller.abort();
    renderDownloadQueue();
    return;
  }
  if (act === 'cancel') {
    await cancelDownloadTask(task);
    return;
  }
  if (act === 'resume') {
    if (task.status !== 'paused') return;
    task.status = 'waiting';
    task.message = '等待续传…';
    renderDownloadQueue();
    pumpDownloads();
    return;
  }
  if (act === 'retry') {
    if (task.status !== 'error') return;
    if (task.partialKey) await deletePartial(task.partialKey).catch(() => {});
    task.cancelled = false;
    task.partialKey = '';
    task.lastUrl = '';
    task.lastError = '';
    task.progress = 0;
    task.loaded = 0;
    task.total = 0;
    task.message = '等待重试…';
    task.status = 'waiting';
    renderDownloadQueue();
    pumpDownloads();
    return;
  }
  if (act === 'open' && task.lastUrl) {
    try { window.open(task.lastUrl, '_blank', 'noopener'); } catch { /* ignore */ }
    return;
  }
  if (act === 'remove') {
    if (task.controller) task.controller.abort();
    if (task.partialKey && task.status !== 'done') await deletePartial(task.partialKey).catch(() => {});
    state.downloadTasks = state.downloadTasks.filter((t) => t.id !== task.id);
    renderDownloadQueue();
    refreshDownloadButton();
  }
}

function downloadCurrent() {
  const item = state.current;
  if (!item) { toast('先播放一首歌再缓存下载', 'warn'); return; }
  enqueueDownload(item, { exportFile: true });
  toast('已加入下载队列，可在缓存库查看进度', 'info');
}
/**
 * 离线歌单同步：统一走下载队列（并发 2），已缓存或同曲缓存跳过；
 * 可在缓存库暂停/续传/取消单曲，也可用歌单详情按钮停止本次同步。
 */
async function syncPlaylistOffline() {
  const pl = state.openPlaylist;
  if (!pl?.songs?.length) return;
  if (state.syncing) { stopPlaylistSync(true); toast('已停止离线同步', 'info'); return; }
  const token = ++state.syncToken;
  const syncId = 'sync_' + token + '_' + Date.now();
  state.syncId = syncId;
  state.syncing = true;
  const setStatus = (msg) => {
    if (token !== state.syncToken || state.openPlaylist?.key !== pl.key) return;
    const el = $('#pd-status');
    if (el) el.textContent = msg;
  };
  if (state.openPlaylist) renderPlaylistDetail();
  try {
    const pending = [];
    let skipped = 0;
    for (const song of pl.songs) {
      if (token !== state.syncToken) return;
      const existing = await getCachedTrack(song.key).catch(() => null);
      if (existing?.blob && cacheQualityOk(existing, state.quality)) { skipped++; continue; }
      if (await findCachedEquivalent(song, state.quality)) { skipped++; continue; }
      pending.push(song);
    }
    if (!pending.length) {
      setStatus('歌单歌曲均已缓存');
      toast('歌单歌曲均已缓存，无需同步', 'info');
      return;
    }
    setStatus('已加入下载队列：0/' + pending.length + '…');
    for (const song of pending) {
      if (token !== state.syncToken) return;
      enqueueDownload(song, { exportFile: false, syncId });
    }
    while (token === state.syncToken) {
      const related = state.downloadTasks.filter((t) => t.syncId === syncId);
      const active = related.filter((t) => downloadTaskActive(t));
      const done = related.filter((t) => t.status === 'done').length;
      const paused = related.filter((t) => t.status === 'paused' || t.status === 'pausing').length;
      const failed = related.filter((t) => t.status === 'error').length;
      const canceled = related.filter((t) => t.status === 'canceled' || t.status === 'canceling').length;
      setStatus('离线同步 已完成 ' + done + '/' + related.length +
        (skipped ? ' · 已存在 ' + skipped : '') +
        (paused ? ' · 暂停 ' + paused : '') +
        (failed ? ' · 失败 ' + failed : '') +
        (canceled ? ' · 取消 ' + canceled : ''));
      if (!active.length) break;
      await new Promise((r) => setTimeout(r, 350));
    }
    if (token !== state.syncToken) return;
    const related = state.downloadTasks.filter((t) => t.syncId === syncId);
    const done = related.filter((t) => t.status === 'done').length;
    const failed = related.filter((t) => t.status === 'error').length;
    const paused = related.filter((t) => t.status === 'paused').length;
    const canceled = related.filter((t) => t.status === 'canceled').length;
    const parts = ['离线同步完成 ' + done + ' 首'];
    if (skipped) parts.push('已存在 ' + skipped + ' 首');
    if (paused) parts.push('暂停 ' + paused + ' 首（可在缓存库继续）');
    if (failed) parts.push('失败 ' + failed + ' 首');
    if (canceled) parts.push('取消 ' + canceled + ' 首');
    toast(parts.join('，'), failed ? 'warn' : 'success', 6000);
    await refreshCacheCount();
    refreshDownloadButton();
    if ($('#cache-modal').classList.contains('show')) {
      await loadCacheRecords();
      await renderCacheList();
    }
  } finally {
    if (token === state.syncToken) {
      state.syncing = false;
      state.syncId = '';
      if (state.openPlaylist) renderPlaylistDetail();
    }
  }
}
async function refreshDownloadButton() {
  const btn = $('#btn-download');
  if (!btn) return;
  const item = state.current;
  let cached = false;
  let lowQuality = false;
  if (item) {
    try {
      const metas = await getCacheMetaList();
      const meta = metas.find((m) => m.key === item.key);
      cached = !!meta;
      lowQuality = !!(meta && meta.quality && !cacheQualityOk(meta, state.quality));
    } catch { cached = false; }
  }
  btn.classList.toggle('cached', cached && !lowQuality);
  btn.classList.toggle('upgrade', lowQuality);
  const active = hasActiveDownloadFor(item?.key);
  btn.disabled = active;
  btn.title = active ? '正在下载队列中…'
    : lowQuality ? '已有低音质缓存，点击重新下载并升级到 ' + (QUALITY_LABEL[state.quality] || state.quality)
    : cached ? '已缓存：点击导出文件' : '缓存并下载当前歌曲';
}

async function refreshCacheCount() {
  try {
    const n = await countCachedTracks();
    const el = $('#cache-count');
    if (el) el.textContent = String(n);
  } catch { /* ignore */ }
}

/** 载入缓存元数据（不含音频 blob，供缓存库弹窗渲染；播放/导出时再按需读 blob） */
async function loadCacheRecords() {
  try {
    const records = await getCacheMetaList();
    records.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    state.cacheRecords = records;
  } catch {
    state.cacheRecords = [];
  }
  state.cacheLimit = RENDER_PAGE_SIZE;
  return state.cacheRecords;
}

/**
 * 缓存总容量预算（LRU）：超预算时按 savedAt 从旧到新淘汰。
 * 只读元数据索引（不加载任何音频 blob），预算按浏览器配额动态计算。
 * @returns {Promise<number>} 被淘汰的条数
 */
async function enforceCacheBudget(incomingSize) {
  let records = [];
  let maxBytes = 500 * 1024 * 1024;
  try {
    [records, maxBytes] = await Promise.all([getCacheMetaList(), getCacheBudget()]);
  } catch {
    return 0;
  }
  let total = records.reduce((n, r) => n + (Number(r.size) || 0), 0);
  if (total + incomingSize <= maxBytes) return 0;
  records.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
  let evicted = 0;
  for (const rec of records) {
    if (total + incomingSize <= maxBytes) break;
    await deleteCachedTrack(rec.key);
    total -= Number(rec.size) || 0;
    evicted++;
  }
  return evicted;
}

function findDuplicateRemovals(records) {
  const sorted = [...(records || [])].sort((a, b) => {
    const qa = QUALITY_RANK[a.quality] || 0;
    const qb = QUALITY_RANK[b.quality] || 0;
    return (qb - qa) || ((Number(b.size) || 0) - (Number(a.size) || 0)) || ((b.savedAt || 0) - (a.savedAt || 0));
  });
  const kept = [];
  const removed = [];
  for (const rec of sorted) {
    if (kept.some((k) => sameSong(k, rec))) removed.push(rec.key);
    else kept.push(rec);
  }
  return removed;
}

let cacheCoverUrls = [];

function revokeCacheCoverUrls() {
  for (const u of cacheCoverUrls) {
    try { URL.revokeObjectURL(u); } catch { /* ignore */ }
  }
  cacheCoverUrls = [];
}

async function renderCacheList() {
  const list = $('#cache-list');
  const records = state.cacheRecords;
  const sub = $('#cache-sub');
  revokeCacheCoverUrls();
  let maxBytes = 500 * 1024 * 1024;
  try { maxBytes = await getCacheBudget(); } catch { /* use default */ }
  const totalSize = records.reduce((n, r) => n + (Number(r.size) || 0), 0);
  if (sub) {
    sub.textContent = '已缓存 ' + records.length + ' 首 · ' + formatSize(totalSize) +
      ' / ' + Math.round(maxBytes / 1024 / 1024) + 'MB' +
      (records.length ? ' · 可离线播放' : '');
  }
  if (!records.length) {
    list.innerHTML = '<div class="cache-empty">还没有缓存。<br>播放歌曲后点播放器的「下载」按钮，或在歌单详情里点「离线同步」，即可缓存到本地并导出文件。</div>';
    return;
  }
  const dupRemove = new Set(findDuplicateRemovals(records));
  const dedupeBtn = $('#btn-cache-dedupe');
  if (dedupeBtn) {
    dedupeBtn.disabled = dupRemove.size === 0;
    dedupeBtn.textContent = dupRemove.size ? '清理重复项（' + dupRemove.size + '）' : '清理重复项';
  }
  const shown = records.slice(0, state.cacheLimit);
  list.innerHTML = shown.map((rec) => {
    const low = !!(rec.quality && !cacheQualityOk(rec, state.quality));
    const p = platform(rec.source);
    // 优先用缓存的封面数据（离线可用），其次才是远程 URL
    let coverUrl = '';
    if (rec.coverBlob && typeof URL !== 'undefined' && URL.createObjectURL) {
      try {
        coverUrl = URL.createObjectURL(rec.coverBlob);
        cacheCoverUrls.push(coverUrl);
      } catch { coverUrl = ''; }
    }
    if (!coverUrl) coverUrl = rec.cover || '';
    const coverStyle = coverUrl
      ? "background-image:url('" + esc(coverUrl) + "')"
      : 'background:linear-gradient(135deg,' + p.color + ',#1e293b)';
    return '<div class="cache-item" data-key="' + esc(rec.key) + '">' +
      '<div class="cache-cover" style="' + coverStyle + '">' + (coverUrl ? '' : esc(p.short)) + '</div>' +
      '<div class="cache-meta">' +
        '<div class="cache-title">' + esc(rec.name || '未知歌曲') + (dupRemove.has(rec.key) ? ' <span class="cache-tag">重复</span>' : '') + (low ? ' <span class="cache-tag upgrade">可升级</span>' : '') + '</div>' +
        '<div class="cache-sub">' + esc([rec.singer, QUALITY_LABEL[rec.quality] || describeQuality(rec), formatSize(rec.size)].filter(Boolean).join(' · ')) + '</div>' +
      '</div>' +
      '<div class="cache-actions">' +
        (low ? '<button class="icon-btn upgrade" data-act="upgrade" title="重新缓存为 ' + esc(QUALITY_LABEL[state.quality] || state.quality) + '">' + ICONS.refresh + '</button>' : '') +
        '<button class="icon-btn" data-act="play" title="播放缓存">' + ICONS.play + '</button>' +
        '<button class="icon-btn" data-act="save" title="导出文件">' + ICONS.download + '</button>' +
        '<button class="icon-btn danger" data-act="delete" title="删除">' + ICONS.trash + '</button>' +
      '</div>' +
    '</div>';
  }).join('') + (records.length > shown.length ? sentinelHtml('cache') : '');
  observeSentinel(list);
}

async function openCacheModal() {
  openLayer($('#cache-modal'));
  renderDownloadQueue();
  $('#cache-list').innerHTML = '<div class="cache-empty">读取缓存中…</div>';
  await loadCacheRecords();
  refreshCacheCount();
  await renderCacheList();
}

let playerCoverUrl = '';

/** 播放缓存记录：列表里只有元数据，播放前按需读取音频 blob（OPFS/IndexedDB） */
async function playCacheRecord(rec) {
  if (!rec?.key) { toast('缓存记录无效', 'warn'); return; }
  let full = null;
  try { full = await getCachedTrack(rec.key); } catch { full = null; }
  if (!full?.blob) { toast('缓存文件不可用（可能已被清理），改为在线播放', 'warn'); closeLayer($('#cache-modal')); return; }
  if (playerCoverUrl) {
    try { URL.revokeObjectURL(playerCoverUrl); } catch { /* ignore */ }
    playerCoverUrl = '';
  }
  const item = {
    key: full.key,
    source: full.source,
    name: full.name,
    singer: full.singer,
    album: full.album,
    cover: full.cover,
    id: full.id,
    mid: full.mid,
    songmid: full.songmid,
    hash: full.hash,
    duration: full.duration,
  };
  // 离线封面：优先用缓存的封面数据（stripItem 会剔除，不入队列/歌单）
  if (full.coverBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      playerCoverUrl = URL.createObjectURL(full.coverBlob);
      item.coverOffline = playerCoverUrl;
    } catch { /* ignore */ }
  }
  playItem(item);
  closeLayer($('#cache-modal'));
  toast('正在播放缓存', 'success');
}

/* ------------------------------- 搜索 ------------------------------- */
function rankResults(items, query) {
  return rankSearchItems(items, query);
}

function doSearch() {
  if (state.searchMode === 'playlists') return doPlaylistSearch();
  if (state.searchMode === 'source') return doSourceSearch();
  return doSongSearch();
}

async function doSongSearch() {
  const q = $('#search-input').value.trim();
  if (!q) return;
  const keys = Array.from(state.platformKeys);
  if (!keys.length) { toast('至少选择一个平台', 'warn'); return; }
  const token = ++state.searchToken;
  state.searching = true;
  state.searched = true;
  state.resultFilter = 'all';
  state.resultLimit = RENDER_PAGE_SIZE;
  state.searchQuery = q;
  state.searchKeys = keys;
  state.searchErrors = [];
  state.searchTotals = {};
  state.kgPagesLoaded = 0;
  state.txPagesLoaded = 0;
  state.wyPagesLoaded = 0;
  state.mgPagesLoaded = 0;
  state.audiusOffset = 0;
  state.txHasMore = false;
  state.txBackend = '';
  state.txFallback = false;
  state.wyHasMore = false;
  state.mgHasMore = false;
  state.audiusHasMore = false;
  state.loadingMore = false;
  renderFilters();
  renderResults();
  $('#result-status').textContent = '正在搜索「' + q + '」…';
  const pending = new Set(keys);
  try {
    const { items, errors, totals, pageInfo } = await aggregateSearch(q, keys, {
      kgPages: KG_INITIAL_PAGES,
      onSource: (part) => {
        if (token !== state.searchToken || state.searchMode !== 'songs') return;
        pending.delete(part.key);
        if (part.total !== undefined) state.searchTotals[part.key] = part.total;
        if (part.info?.txBackend) state.txBackend = part.info.txBackend;
        if (part.info && 'txFallback' in part.info) state.txFallback = !!part.info.txFallback;
        if (part.error) state.searchErrors.push(part.error);
        if (part.errors?.length) state.searchErrors.push(...part.errors);
        if (part.items?.length) {
          const seen = new Set(state.results.map((r) => r.key));
          const fresh = [];
          for (const it of part.items) {
            if (!it.key || seen.has(it.key)) continue;
            seen.add(it.key);
            fresh.push(it);
          }
          if (fresh.length) state.results = rankResults([...state.results, ...fresh], q);
        }
        if (state.results.length) {
          const waiting = Array.from(pending).map((k) => platform(k).name);
          $('#result-status').textContent = '已找到 ' + state.results.length + ' 首 · 搜索中 ' +
            (keys.length - pending.size) + '/' + keys.length +
            (waiting.length ? '（等待 ' + waiting.join('、') + '）' : '');
          renderFilters();
          renderResults();
        } else {
          $('#result-status').textContent = '正在搜索「' + q + '」… ' + (keys.length - pending.size) + '/' + keys.length;
        }
      },
    });
    if (token !== state.searchToken || state.searchMode !== 'songs') return;
    state.results = rankResults(items, q);
    state.searchErrors = errors;
    state.searchTotals = totals || {};
    state.kgPagesLoaded = pageInfo?.kgPages || 0;
    state.txPagesLoaded = pageInfo?.txPage || 0;
    state.wyPagesLoaded = pageInfo?.wyPage || 0;
    state.mgPagesLoaded = pageInfo?.mgPage || 0;
    state.audiusOffset = pageInfo?.audiusOffset || 0;
    state.txHasMore = !!pageInfo?.txHasMore;
    state.txBackend = pageInfo?.txBackend || '';
    state.txFallback = !!pageInfo?.txFallback;
    state.wyHasMore = !!pageInfo?.wyHasMore;
    state.mgHasMore = !!pageInfo?.mgHasMore;
    state.audiusHasMore = !!pageInfo?.audiusHasMore;
    const errText = errors.length ? ' · ' + errors.map((e) => platform(e.source).name + '失败').join('、') : '';
    $('#result-status').textContent = items.length
      ? buildSongStatus()
      : '没有找到结果' + errText;
    if (errors.length) errors.forEach((e) => console.warn('[' + e.source + ']', e.message));
  } catch (e) {
    if (token !== state.searchToken || state.searchMode !== 'songs') return;
    state.results = [];
    state.searchTotals = {};
    $('#result-status').textContent = '搜索失败：' + e.message;
    toast('搜索失败：' + e.message, 'error');
  } finally {
    if (token === state.searchToken && state.searchMode === 'songs') {
      state.searching = false;
      renderFilters();
      renderResults();
    }
  }
}

function buildSongStatus() {
  const rows = state.results;
  const counts = {};
  for (const r of rows) counts[r.source] = (counts[r.source] || 0) + 1;
  const order = ['kg', 'tx', 'wy', 'mg', 'kw', 'qsvip', 'qs', 'xm', 'ns', 'ytb', 'bili', 'audius', 'itunes', 'local'];
  const keys = Object.keys(counts).sort((a, b) => {
    const ai = order.indexOf(a);
    const bi = order.indexOf(b);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || String(a).localeCompare(String(b));
  });
  const parts = keys.map((k) => {
    if (k === 'kg') {
      const total = Number(state.searchTotals?.kg) || 0;
      return total > counts.kg ? '酷狗 ' + counts.kg + '/' + total : platform(k).name + ' ' + counts.kg;
    }
    if (k === 'tx' && state.txFallback) return platform(k).name + ' ' + counts[k] + '（联想降级）';
    return platform(k).name + ' ' + counts[k];
  });
  let text = '找到 ' + rows.length + ' 首';
  if (parts.length) text += ' · ' + parts.join(' · ');
  if (state.searchErrors.length) {
    text += ' · ' + state.searchErrors.map((e) => (e.label || platform(e.source).name) + '失败').join('、');
  }
  return text;
}

/** 解析源搜索返回值：兼容数组、{list}、{data:{list}} 与常见别名 */
function extractSourceSearchList(result) {
  if (Array.isArray(result)) return { list: result, isEnd: false, total: 0 };
  if (!result || typeof result !== 'object') return { list: [], isEnd: true, total: 0 };
  let list = [];
  for (const key of ['list', 'data', 'songs', 'items', 'results']) {
    if (Array.isArray(result[key])) { list = result[key]; break; }
  }
  if (!list.length && result.data && typeof result.data === 'object') {
    for (const key of ['list', 'songs', 'items', 'results']) {
      if (Array.isArray(result.data[key])) { list = result.data[key]; break; }
    }
  }
  const rawEnd = result.isEnd ?? result.is_end ?? result.end;
  let isEnd = false;
  if (typeof rawEnd === 'boolean') isEnd = rawEnd;
  else if (typeof rawEnd === 'string') isEnd = /^(true|1|yes)$/i.test(rawEnd.trim());
  else if (typeof rawEnd === 'number') isEnd = rawEnd === 1;
  const total = Number(result.total ?? result.totalCount ?? result.count) || 0;
  return { list, isEnd, total };
}

function parseSourceDuration(v) {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.max(0, v > 10000 ? Math.round(v / 1000) : v);
  }
  if (typeof v === 'string') {
    const t = v.trim();
    if (!t) return 0;
    if (/^\d+(\.\d+)?$/.test(t)) {
      const n = Number(t);
      return n > 10000 ? Math.round(n / 1000) : n;
    }
    const m = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/.exec(t);
    if (m) {
      return m[3] !== undefined
        ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
        : Number(m[1]) * 60 + Number(m[2]);
    }
  }
  return 0;
}

/** 将 LX 源搜索返回的单条结果归一化为应用队列条目（保留全部原始字段供 musicUrl 使用） */
function normalizeSourceSearchSong(x, srcKey, rec) {
  if (!x || typeof x !== 'object') return null;
  const meta = x.meta && typeof x.meta === 'object' && !Array.isArray(x.meta) ? x.meta : {};
  const raw = { ...meta, ...x };
  const name = String(x.name || x.songname || x.song || x.title || meta.name || meta.songname || meta.song || '').trim();
  if (!name) return null;
  let singer = x.singer ?? x.artist ?? x.author ?? x.singers ?? meta.singer ?? meta.artist ?? '';
  if (Array.isArray(singer)) {
    singer = singer.map((v) => (typeof v === 'string' ? v : (v?.name || ''))).filter(Boolean).join(' / ');
  }
  singer = String(singer || '').trim();
  const album = String(x.albumName || x.album || x.album_name || x.albumname || meta.albumName || meta.album || meta.album_name || '').trim();
  const cover = normalizeImageUrl(x.img || x.pic || x.cover || x.picture || x.artwork || meta.img || meta.pic || meta.cover || meta.picture || '');
  const id = x.id ?? x.songmid ?? x.mid ?? x.hash ?? x.filehash ?? meta.id ?? meta.songmid ?? meta.mid ?? meta.hash ?? meta.filehash ?? '';
  const hash = x.hash ?? x.filehash ?? x.hashValue ?? meta.hash ?? meta.filehash ?? '';
  const mid = x.mid ?? x.songmid ?? meta.mid ?? meta.songmid ?? '';
  const songmid = x.songmid ?? x.mid ?? meta.songmid ?? meta.mid ?? '';
  const duration = parseSourceDuration(x.interval ?? x.duration ?? x.time ?? meta.interval ?? meta.duration ?? '');
  const directRaw = x.directUrl || x.url || meta.directUrl || '';
  const directUrl = /^https?:\/\//i.test(String(directRaw)) ? normalizeImageUrl(String(directRaw)) : '';
  const keyPart = String(id || hash || mid || (name + '|' + singer));
  const mergedRaw = { ...raw };
  if (hash !== undefined && hash !== '') mergedRaw.hash = hash;
  if (mid !== undefined && mid !== '') mergedRaw.mid = mid;
  if (songmid !== undefined && songmid !== '') mergedRaw.songmid = songmid;
  const item = {
    key: 'src:' + rec.id + ':' + srcKey + ':' + keyPart,
    source: srcKey,
    id: String(id ?? ''),
    name,
    singer,
    album,
    cover,
    duration,
    raw: mergedRaw,
  };
  if (mid !== undefined && mid !== '') item.mid = String(mid);
  if (songmid !== undefined && songmid !== '') item.songmid = String(songmid);
  if (hash !== undefined && hash !== '') item.hash = String(hash);
  if (directUrl) item.directUrl = directUrl;
  return item;
}

const SOURCE_SEARCH_LIMIT = 20;
const SOURCE_SEARCH_MAX_PAGE = 10;

async function runSourceSearchCursor(cursor) {
  const { rec, source, page } = cursor;
  const rt = await ensureRuntime(rec);
  if (!rt.sources.includes(source)) return { items: [], rawCount: 0, isEnd: true, total: 0 };
  const info = rt.getSourceInfo(source);
  if (!info.actions.includes('search') && !info.actions.includes('musicSearch')) {
    return { items: [], rawCount: 0, isEnd: true, total: 0 };
  }
  const keyword = state.sourceSearchQuery || state.searchQuery;
  const result = await rt.search({
    source,
    keyword,
    page,
    limit: SOURCE_SEARCH_LIMIT,
    timeout: 15000,
  });
  const { list, isEnd, total } = extractSourceSearchList(result);
  const items = list.map((x) => normalizeSourceSearchSong(x, source, rec)).filter(Boolean);
  return { items, rawCount: list.length, isEnd, total };
}

async function doSourceSearch() {
  const q = $('#search-input').value.trim();
  if (!q) return;
  const token = ++state.searchToken;
  state.searching = true;
  state.searched = true;
  state.resultFilter = 'all';
  state.resultLimit = RENDER_PAGE_SIZE;
  state.searchQuery = q;
  state.sourceSearchQuery = q;
  state.searchKeys = [];
  state.searchTotals = {};
  state.searchErrors = [];
  state.results = [];
  state.sourceSearchCursors = [];
  state.loadingMore = false;
  renderFilters();
  renderResults();
  $('#result-status').textContent = '正在搜索「' + q + '」…';
  try {
    const enabled = state.sources.filter((r) => r.enabled);
    if (!enabled.length) throw new Error('还没有启用的音乐源，请先在「源管理」导入并启用');
    const built = await Promise.all(enabled.map(async (rec) => {
      try {
        const rt = await ensureRuntime(rec);
        const cursors = [];
        for (const source of rt.sources) {
          if (source === 'local') continue;
          const info = rt.getSourceInfo(source);
          if (info.actions.includes('search') || info.actions.includes('musicSearch')) {
            cursors.push({ rec, source, page: 1, hasMore: true, recName: rec.name });
          }
        }
        return { cursors, errors: [] };
      } catch (e) {
        return { cursors: [], errors: [{ source: rec.name, label: rec.name, message: e?.message || String(e) }] };
      }
    }));
    if (token !== state.searchToken || state.searchMode !== 'source') return;
    const cursors = built.flatMap((b) => b.cursors);
    const initErrors = built.flatMap((b) => b.errors);
    state.searchErrors.push(...initErrors);
    state.sourceSearchCursors = cursors;
    if (!cursors.length) {
      state.results = [];
      $('#result-status').textContent = initErrors.length
        ? '没有可用的源搜索：' + initErrors.map((e) => e.label + '初始化失败').join('、')
        : '已启用源均未声明 search / musicSearch 动作';
      toast('源搜索：没有可用的搜索接口', 'warn', 5000);
      return;
    }
    let doneCount = 0;
    const taskResults = await Promise.all(cursors.map(async (c) => {
      try {
        const res = await runSourceSearchCursor(c);
        c.page = 2;
        if (c.page > SOURCE_SEARCH_MAX_PAGE || res.isEnd || res.rawCount === 0) c.hasMore = false;
        return { items: res.items, cursor: c };
      } catch (e) {
        c.hasMore = false;
        const label = c.recName + '·' + platform(c.source).name;
        return { items: [], error: { source: c.source, label, message: e?.message || String(e) } };
      } finally {
        doneCount++;
        if (token === state.searchToken && state.searchMode === 'source') {
          $('#result-status').textContent = '正在搜索「' + q + '」… ' + doneCount + '/' + cursors.length;
        }
      }
    }));
    if (token !== state.searchToken || state.searchMode !== 'source') return;
    const all = [];
    for (const r of taskResults) {
      if (r.error) state.searchErrors.push(r.error);
      for (const it of r.items || []) all.push(it);
    }
    const seen = new Set();
    const dedup = [];
    for (const it of all) {
      if (!it?.key || seen.has(it.key)) continue;
      seen.add(it.key);
      dedup.push(it);
    }
    state.results = rankResults(dedup, q);
    state.sourceSearchCursors = cursors.filter((c) => c.hasMore);
    $('#result-status').textContent = buildSongStatus();
  } catch (e) {
    if (token !== state.searchToken || state.searchMode !== 'source') return;
    state.results = [];
    $('#result-status').textContent = '源搜索失败：' + (e?.message || e);
    toast('源搜索失败：' + (e?.message || e), 'error', 5000);
  } finally {
    if (token === state.searchToken && state.searchMode === 'source') {
      state.searching = false;
      renderFilters();
      renderResults();
    }
  }
}

async function loadMoreSourceResults() {
  const active = (state.sourceSearchCursors || []).filter((c) => c.hasMore);
  if (!active.length) return;
  const token = state.searchToken;
  state.loadingMore = true;
  renderResults();
  try {
    const settled = await Promise.all(active.map(async (c) => {
      try {
        const res = await runSourceSearchCursor(c);
        c.page += 1;
        if (c.page > SOURCE_SEARCH_MAX_PAGE || res.isEnd || res.rawCount === 0) c.hasMore = false;
        return { items: res.items, cursor: c, rawCount: res.rawCount };
      } catch (e) {
        c.hasMore = false;
        const label = c.recName + '·' + platform(c.source).name;
        return { items: [], cursor: c, error: { source: c.source, label, message: e?.message || String(e) } };
      }
    }));
    if (token !== state.searchToken || state.searchMode !== 'source') return;
    const seen = new Set(state.results.map((r) => r.key));
    for (const r of settled) {
      if (r.error) state.searchErrors.push(r.error);
      let added = 0;
      for (const it of r.items || []) {
        if (!it?.key || seen.has(it.key)) continue;
        seen.add(it.key);
        state.results.push(it);
        added++;
      }
      if (r.items?.length && added === 0) r.cursor.hasMore = false;
    }
    state.sourceSearchCursors = active.filter((c) => c.hasMore);
    $('#result-status').textContent = buildSongStatus();
  } catch (e) {
    if (token === state.searchToken) toast('加载更多失败：' + (e?.message || e), 'error');
  } finally {
    if (token === state.searchToken && state.searchMode === 'source') {
      state.loadingMore = false;
      renderFilters();
      renderResults();
    }
  }
}

function kgHasMore() {
  if (!state.searchKeys.includes('kg') || !state.searchQuery) return false;
  if (state.resultFilter !== 'all' && state.resultFilter !== 'kg') return false;
  const total = Number(state.searchTotals?.kg) || 0;
  if (total <= 0) return false;
  return state.kgPagesLoaded * KG_PAGE_SIZE < total && state.kgPagesLoaded < KG_MAX_PAGE;
}

/** 通用前置：搜索词包含该源 + 未被结果过滤器排除 */
function sourceCanMore(key) {
  if (!state.searchKeys.includes(key) || !state.searchQuery) return false;
  if (state.resultFilter !== 'all' && state.resultFilter !== key) return false;
  return true;
}
function txCanMore() {
  return sourceCanMore('tx') && state.txHasMore && state.txPagesLoaded < TX_MAX_PAGE;
}
function wyCanMore() {
  return sourceCanMore('wy') && state.wyHasMore && state.wyPagesLoaded < WY_MAX_PAGE;
}
function mgCanMore() {
  return sourceCanMore('mg') && state.mgHasMore && state.mgPagesLoaded < MG_MAX_PAGE;
}
function audiusCanMore() {
  return sourceCanMore('audius') && state.audiusHasMore && state.audiusOffset < AUDIUS_MAX_OFFSET;
}
function anyCanMore() {
  return kgHasMore() || txCanMore() || wyCanMore() || mgCanMore() || audiusCanMore();
}

async function loadMoreResults() {
  if (state.loadingMore || state.searching) return;
  if (state.searchMode === 'source') return loadMoreSourceResults();
  if (state.searchMode !== 'songs' || !anyCanMore()) return;
  const token = state.searchToken;
  state.loadingMore = true;
  renderResults();

  const alive = () => token === state.searchToken && state.searchMode === 'songs';
  const mergeItems = (items) => {
    const seen = new Set(state.results.map((r) => r.key));
    for (const it of items) {
      if (!it.key || seen.has(it.key)) continue;
      seen.add(it.key);
      state.results.push(it);
    }
  };

  // 并行路：kg / tx / wy / audius；mg 串行路内部自带间隔（限流敏感）
  const tasks = [];
  if (kgHasMore()) {
    tasks.push((async () => {
      const from = state.kgPagesLoaded + 1;
      const pages = Math.min(KG_MORE_PAGES, KG_MAX_PAGE - state.kgPagesLoaded);
      const { items, total, errors } = await searchKgMore(state.searchQuery, from, pages);
      if (!alive()) return;
      state.kgPagesLoaded += pages;
      if (total) state.searchTotals.kg = total;
      mergeItems(items);
      if (errors?.length) state.searchErrors.push(...errors);
    })());
  }
  if (txCanMore()) {
    tasks.push((async () => {
      const page = state.txPagesLoaded + 1;
      const r = await searchTxPage(state.searchQuery, page, { backend: state.txBackend });
      if (!alive()) return;
      state.txPagesLoaded = page;
      state.txHasMore = r.hasMore && page < TX_MAX_PAGE;
      if (r.backend) state.txBackend = r.backend;
      if ('fallback' in r) state.txFallback = !!r.fallback;
      mergeItems(r.items);
    })());
  }
  if (wyCanMore()) {
    tasks.push((async () => {
      const page = state.wyPagesLoaded + 1;
      const r = await searchWyPage(state.searchQuery, page);
      if (!alive()) return;
      state.wyPagesLoaded = page;
      state.wyHasMore = r.hasMore && page < WY_MAX_PAGE;
      mergeItems(r.items);
    })());
  }
  if (audiusCanMore()) {
    tasks.push((async () => {
      const offset = state.audiusOffset;
      const r = await searchAudiusPage(state.searchQuery, offset);
      if (!alive()) return;
      state.audiusOffset = offset + r.items.length;
      state.audiusHasMore = r.hasMore && state.audiusOffset < AUDIUS_MAX_OFFSET;
      mergeItems(r.items);
    })());
  }
  if (mgCanMore()) {
    tasks.push((async () => {
      const from = state.mgPagesLoaded + 1;
      const count = Math.min(3, MG_MAX_PAGE - state.mgPagesLoaded);
      const r = await searchMgMore(state.searchQuery, from, count);
      if (!alive()) return;
      state.mgPagesLoaded += r.pagesLoaded || 0;
      state.mgHasMore = r.hasMore && state.mgPagesLoaded < MG_MAX_PAGE;
      mergeItems(r.items);
      if (r.errors?.length) state.searchErrors.push(...r.errors);
    })());
  }

  try {
    const settled = await Promise.allSettled(tasks);
    if (!alive()) return;
    const failed = settled
      .filter((s) => s.status === 'rejected')
      .map((s) => s.reason?.message || String(s.reason));
    if (failed.length) {
      toast('加载更多部分失败：' + failed.slice(0, 2).join('；'), 'error');
      failed.forEach((m) => console.warn('[loadMore]', m));
    }
    $('#result-status').textContent = buildSongStatus();
    renderFilters();
  } finally {
    if (alive()) {
      state.loadingMore = false;
      renderResults();
    }
  }
}

function filteredResults() {
  if (state.resultFilter === 'all') return state.results;
  return state.results.filter((r) => r.source === state.resultFilter);
}

function renderFilters() {
  if (state.searchMode === 'playlists') { renderPlaylistFilters(); return; }
  const box = $('#result-filters');
  if (!state.searched) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  box.classList.remove('hidden');
  const keys = Array.from(new Set(state.results.map((r) => r.source)));
  const total = state.results.length;
  const chips = ['all', ...keys].map((key) => {
    const on = state.resultFilter === key;
    const count = key === 'all' ? total : state.results.filter((r) => r.source === key).length;
    const label = key === 'all' ? '全部' : platform(key).name;
    return '<button class="filter-chip' + (on ? ' on' : '') + '" data-filter="' + key + '">' +
      esc(label) + '<span>' + count + '</span></button>';
  }).join('');
  box.innerHTML = chips;
}

function renderResults() {
  if (state.searchMode === 'playlists') { renderPlaylistResults(); return; }
  const box = $('#results');
  applyResultView();
  if (state.searching && !state.results.length) {
    box.innerHTML = Array.from({ length: 8 }).map(() => '<div class="card skeleton"><div class="sk-cover"></div><div class="sk-line"></div><div class="sk-line short"></div></div>').join('');
    return;
  }
  const rows = filteredResults();
  const isSourceMode = state.searchMode === 'source';
  if (!rows.length) {
    const canRetry = state.searched && state.searchErrors.length > 0;
    box.innerHTML = '<div class="empty">' +
      '<div class="empty-art">' + ICONS.music + '</div>' +
      '<h3>' + (state.searched ? '没有结果' : (isSourceMode ? '源搜索' : '搜索你想听的歌')) + '</h3>' +
      '<p>' + (state.searched
        ? (canRetry ? (isSourceMode ? '部分源搜索失败，可重试或查看源配置' : '搜索部分平台失败，可重试或换个关键词')
          : (isSourceMode ? '换个关键词，或检查已启用源的搜索接口' : '换个关键词或换几个平台试试'))
        : (isSourceMode ? '输入关键词，调用已导入源声明的 search / musicSearch 接口' : '输入歌名，回车即可在酷狗 / QQ / 网易 / 咪咕 中搜索')) + '</p>' +
      (canRetry ? '<button class="ghost-btn" data-retry-search style="margin-top:14px">重试搜索</button>' : '') +
      '</div>';
    return;
  }
  const cap = HAS_IO ? state.resultLimit : rows.length;
  const shown = rows.slice(0, cap);
  box.innerHTML = shown.map((r) => {
    const p = platform(r.source);
    const loading = state.loadingKeys.has(r.key);
    const cover = r.cover
      ? '<img src="' + esc(r.cover) + '" alt="" loading="lazy" onerror="this.remove();this.parentElement.classList.add(\'noimg\')">'
      : '';
    return '<article class="card' + (loading ? ' loading' : '') + (state.current?.key === r.key ? ' active' : '') + '" data-key="' + esc(r.key) + '" style="--tint:' + p.color + '">' +
      '<div class="card-cover' + (r.cover ? '' : ' noimg') + '">' + cover +
        '<span class="src-badge">' + esc(p.name) + '</span>' +
        '<span class="cover-fallback">' + esc(p.short) + '</span>' +
        '<button class="card-play" data-act="play" title="播放">' + ICONS.play + '</button>' +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-title" title="' + esc(r.name) + '">' + esc(r.name) + '</div>' +
        '<div class="card-sub" title="' + esc(r.singer) + '">' + esc(r.singer || '未知歌手') + '</div>' +
        '<div class="card-foot"><span class="album" title="' + esc(r.album || '') + '">' + esc(r.album || '\u00a0') + '</span>' +
          '<span class="dur">' + (r.duration ? formatTime(r.duration) : '') + '</span></div>' +
      '</div>' +
      '<button class="card-fav" data-act="fav" title="加入歌单">' + ICONS.heart + '</button>' +
      '<button class="card-add" data-act="add" title="加入队列">' + ICONS.plus + '</button>' +
    '</article>';
  }).join('') +
    (rows.length > shown.length ? sentinelHtml('results') : '') +
    renderLoadMore(shown.length);
  observeSentinel(box);
}

function renderLoadMore(shown) {
  if (state.searchMode === 'source') {
    const hasMore = (state.sourceSearchCursors || []).some((c) => c.hasMore);
    if (!hasMore) return '';
    return '<div class="load-more-bar">' +
      '<button class="ghost-btn load-more-btn" data-load-more' + (state.loadingMore ? ' disabled' : '') + '>' +
        (state.loadingMore ? '加载中…' : '加载更多结果') +
      '</button>' +
      '<span class="load-more-hint">已显示 ' + shown + ' 首 · 源搜索</span>' +
    '</div>';
  }
  if (!anyCanMore()) return '';
  const hints = [];
  if (kgHasMore()) {
    const total = Number(state.searchTotals?.kg) || 0;
    if (total > 0) hints.push('酷狗共 ' + total + ' 首');
  }
  const moreCount = [txCanMore(), wyCanMore(), mgCanMore(), audiusCanMore()].filter(Boolean).length;
  if (moreCount) hints.push(moreCount + ' 个平台还有更多');
  return '<div class="load-more-bar">' +
    '<button class="ghost-btn load-more-btn" data-load-more' + (state.loadingMore ? ' disabled' : '') + '>' +
      (state.loadingMore ? '加载中…' : '加载更多结果') +
    '</button>' +
    '<span class="load-more-hint">已显示 ' + shown + ' 首' +
      (hints.length ? ' · ' + hints.join(' · ') : '') + '</span>' +
  '</div>';
}

function setCardLoading(key, on) {
  $$('#results [data-key]').forEach((el) => {
    if (el.dataset.key === key) el.classList.toggle('loading', on);
  });
  $$('#queue-list [data-key]').forEach((el) => {
    if (el.dataset.key === key) el.classList.toggle('loading', on);
  });
}

function highlightPlaying() {
  $$('#results [data-key]').forEach((el) => {
    el.classList.toggle('active', !!state.current && el.dataset.key === state.current.key);
  });
  $$('#queue-list [data-key]').forEach((el) => {
    el.classList.toggle('active', !!state.current && el.dataset.key === state.current.key);
  });
  $$('#pd-list [data-song-key]').forEach((el) => {
    el.classList.toggle('active', !!state.current && el.dataset.songKey === state.current.key);
  });
}

/* ------------------------------- 队列 ------------------------------- */
function saveQueue() {
  try {
    localStorage.setItem(LS.queue, JSON.stringify(state.queue.slice(-200)));
  } catch { /* ignore */ }
}

function restoreQueue() {
  try {
    const raw = localStorage.getItem(LS.queue);
    if (!raw) return;
    const list = JSON.parse(raw);
    if (Array.isArray(list)) state.queue = list.filter((x) => x && x.key && x.source);
  } catch { /* ignore */ }
}

function renderQueue() {
  const box = $('#queue-list');
  if (!state.queue.length) {
    box.innerHTML = '<div class="queue-empty">队列还是空的</div>';
    $('#queue-count').textContent = '0';
    return;
  }
  $('#queue-count').textContent = String(state.queue.length);
  box.innerHTML = state.queue.map((item, i) => {
    const p = platform(item.source);
    const active = state.current?.key === item.key;
    const loading = state.loadingKeys.has(item.key);
    return '<div class="queue-item' + (active ? ' active' : '') + (loading ? ' loading' : '') + '" data-key="' + esc(item.key) + '" data-idx="' + i + '" style="--tint:' + p.color + '">' +
      '<span class="q-index">' + (active ? '<span class="eq"><i></i><i></i><i></i></span>' : (i + 1)) + '</span>' +
      '<div class="q-meta"><div class="q-title">' + esc(item.name) + '</div><div class="q-sub">' + esc(item.singer || '') + ' · ' + esc(p.name) + '</div></div>' +
      '<button class="q-remove" data-remove="' + i + '" title="移除">' + ICONS.close + '</button>' +
    '</div>';
  }).join('');
}

function removeQueueItem(index) {
  const removed = state.queue[index];
  if (!removed) return;
  state.queue.splice(index, 1);
  if (state.current?.key === removed.key) {
    // 作废在途解析，防止已删除的歌被"幽灵播放"
    stopPlayback();
    resetPlayingUi();
  } else if (state.current) {
    state.currentIndex = state.queue.findIndex((q) => q.key === state.current.key);
  }
  saveQueue();
  renderQueue();
  highlightPlaying();
}

/* --------------------------- 歌单 --------------------------- */
function loadPlaylists() {
  try {
    const raw = localStorage.getItem(LS.playlists);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((pl) => pl && pl.id && pl.name).map((pl) => ({
      id: String(pl.id),
      name: String(pl.name).slice(0, 60),
      description: String(pl.description || ''),
      createdAt: Number(pl.createdAt) || Date.now(),
      updatedAt: Number(pl.updatedAt) || Number(pl.createdAt) || Date.now(),
      songs: Array.isArray(pl.songs)
        ? pl.songs.filter((s) => s && s.key && s.source).map((s) => stripItem(s))
        : [],
    })).slice(0, 200);
  } catch { return []; }
}

function savePlaylists() {
  try {
    localStorage.setItem(LS.playlists, JSON.stringify(state.playlists));
  } catch {
    toast('歌单保存失败：浏览器存储空间不足', 'error', 5000);
  }
  renderPlaylistCount();
}

function renderPlaylistCount() {
  const el = $('#playlist-count');
  if (el) el.textContent = String(state.playlists.length);
}

function makePlaylistId() {
  return 'pl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function playlistCover(pl) {
  const song = (pl?.songs || []).find((s) => s.cover);
  return upgradeToHttps(song?.cover || '');
}

function exportPlaylistsFile(playlists, filename) {
  const list = (playlists || []).filter((p) => p && Array.isArray(p.songs));
  if (!list.length) { toast('没有可导出的歌单', 'warn'); return; }
  const json = exportPlaylistsJson(list);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  saveBlob(blob, filename);
  toast('已导出 ' + list.length + ' 个歌单', 'success');
}

function exportFileName(pl) {
  const name = String(pl?.name || 'playlist').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'playlist';
  return name + '.json';
}

function createPlaylist(name, song) {
  name = String(name || '').trim().slice(0, 40);
  if (!name) { toast('请输入歌单名称', 'warn'); return null; }
  if (state.playlists.some((pl) => pl.name.toLowerCase() === name.toLowerCase())) {
    toast('同名歌单已存在', 'warn');
    return null;
  }
  const pl = {
    id: makePlaylistId(),
    name,
    description: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    songs: [],
  };
  if (song) pl.songs.push(stripItem(song));
  state.playlists.unshift(pl);
  savePlaylists();
  renderPlaylists();
  refreshLocalPlaylistSearch();
  return pl;
}

function deletePlaylist(id) {
  const pl = state.playlists.find((p) => p.id === id);
  if (!pl) return;
  if (typeof confirm === 'function' && !confirm('删除歌单「' + pl.name + '」？')) return;
  state.playlists = state.playlists.filter((p) => p.id !== id);
  savePlaylists();
  renderPlaylists();
  if (state.openPlaylist?.kind === 'local' && state.openPlaylist.id === id) closePlaylistDetail();
  refreshLocalPlaylistSearch();
  toast('已删除歌单', 'info');
}

function renamePlaylist(id) {
  const pl = state.playlists.find((p) => p.id === id);
  if (!pl) return;
  const name = String(prompt('重命名歌单', pl.name) || '').trim().slice(0, 40);
  if (!name || name === pl.name) return;
  if (state.playlists.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
    toast('同名歌单已存在', 'warn');
    return;
  }
  pl.name = name;
  pl.updatedAt = Date.now();
  savePlaylists();
  renderPlaylists();
  refreshLocalPlaylistSearch();
  if (state.openPlaylist?.kind === 'local' && state.openPlaylist.id === id) {
    state.openPlaylist.name = name;
    renderPlaylistDetail();
  }
}

function addSongToPlaylist(pl, item) {
  if (!pl || !item?.key) return false;
  if (pl.songs.some((s) => s.key === item.key)) return false;
  const total = state.playlists.reduce((n, p) => n + p.songs.length, 0);
  if (total >= 5000) { toast('歌单歌曲总数已达上限', 'warn'); return false; }
  pl.songs.push(stripItem(item));
  pl.updatedAt = Date.now();
  savePlaylists();
  renderPlaylists();
  refreshLocalPlaylistSearch();
  if (state.openPlaylist?.kind === 'local' && state.openPlaylist.id === pl.id) {
    state.openPlaylist.songs = pl.songs;
    state.openPlaylist.trackCount = pl.songs.length;
    state.openPlaylist.cover = playlistCover(pl);
    renderPlaylistDetail();
  }
  return true;
}

function removeSongFromPlaylist(pl, key) {
  if (!pl) return;
  pl.songs = pl.songs.filter((s) => s.key !== key);
  pl.updatedAt = Date.now();
  savePlaylists();
  renderPlaylists();
  refreshLocalPlaylistSearch();
  if (state.openPlaylist?.kind === 'local' && state.openPlaylist.id === pl.id) {
    state.openPlaylist.songs = pl.songs;
    state.openPlaylist.trackCount = pl.songs.length;
    state.openPlaylist.cover = playlistCover(pl);
    renderPlaylistDetail();
  }
  toast('已从歌单移除', 'info');
}

async function fetchJsonWithTimeout(url, ms = 9000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch { /* ignore */ } }, ms) : 0;
  try {
    const res = await fetch(url, { credentials: 'omit', mode: 'cors', signal: ctrl?.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    const m = /^[a-zA-Z_$][\w$]*\(([\s\S]*)\)\s*;?$/.exec(text.trim());
    return JSON.parse(m ? m[1] : text);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchSharedPlaylist(link) {
  if (link.platform === 'kugou' || link.platform === 'kg') {
    const songs = await fetchPlaylistSongs({ kind: 'public', source: 'kg', id: link.id, key: 'kgpl:' + link.id });
    return { name: '', rows: songs.map((s) => ({ title: s.name, artist: s.singer, album: s.album, duration: s.duration, _pre: s })) };
  }
  if (link.platform === 'netease') {
    const data = await fetchJsonWithTimeout('https://music.163.com/api/playlist/detail?id=' + encodeURIComponent(link.id));
    const pl = data?.playlist || data?.result || {};
    const tracks = pl.tracks || [];
    return {
      name: pl.name || '',
      rows: tracks.map((t) => ({
        title: t.name || '',
        artist: (t.artists || t.ar || []).map((a) => a.name).filter(Boolean).join('/'),
        album: (t.album || t.al || {}).name || '',
        duration: Math.round((Number(t.duration || t.dt) || 0) / 1000),
      })),
    };
  }
  if (link.platform === 'qq') {
    const url = 'https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&disstid=' +
      encodeURIComponent(link.id) + '&format=jsonp&g_tk=5381';
    const data = await fetchJsonWithTimeout(url);
    const cd = data?.cdlist?.[0] || {};
    const songs = cd.songlist || [];
    return {
      name: cd.dissname || '',
      rows: songs.map((s) => ({
        title: s.songname || s.name || '',
        artist: (s.singer || []).map((a) => a.name).filter(Boolean).join('/'),
        album: s.albumname || '',
        duration: Number(s.interval) || 0,
      })),
    };
  }
  if (link.platform === 'kuwo') {
    throw new Error('酷我歌单暂不支持跨域读取，请改用 CSV/TXT 清单导入');
  }
  throw new Error('暂不支持该平台的歌单链接');
}

async function mapLimit(items, limit, fn, onDone) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      try { out[i] = await fn(items[i], i); } catch { out[i] = null; }
      done++;
      onDone?.(done, items.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

let importPlaylistBusy = false;
let importDraft = null;
let importResolvedName = '';
let importResolvedDesc = '';

function resetImportDraft() {
  importDraft = null;
  importResolvedName = '';
  importResolvedDesc = '';
  const box = $('#import-playlist-preview');
  if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
  const btn = $('#btn-import-playlist-run');
  if (btn) btn.textContent = '解析并匹配';
}

function platformName(source) {
  try { return platform(source).name; } catch { return source || ''; }
}

function renderImportPreview() {
  const box = $('#import-playlist-preview');
  const btn = $('#btn-import-playlist-run');
  if (!box) return;
  if (!importDraft || !importDraft.rows.length) {
    box.classList.add('hidden');
    box.innerHTML = '';
    if (btn) btn.textContent = '解析并匹配';
    return;
  }
  const rows = importDraft.rows;
  let matched = 0;
  for (const r of rows) if (r.chosen >= 0) matched++;
  let html = '<div class="imp-head">识别 ' + rows.length + ' 首 · 自动匹配 ' + matched + ' 首 · 未匹配 ' + (rows.length - matched) + ' 首。导入前可取消勾选或手动改选，低置信度结果建议先核对。</div>';
  rows.forEach((d, i) => {
    const chosen = d.chosen >= 0 ? d.cands[d.chosen] : null;
    const score = chosen ? chosen.score : 0;
    const level = chosen ? matchLevel(score) : 'none';
    const badge = chosen
      ? '<span class="imp-badge ' + level + '">' + (score >= 85 ? '高置信 ' : score >= 70 ? '建议核对 ' : '低置信 ') + score + '</span>'
      : '<span class="imp-badge none">未匹配</span>';
    const opts = ['<option value="-1"' + (d.chosen < 0 ? ' selected' : '') + '>跳过这首歌</option>'].concat(
      d.cands.map((c, ci) =>
        '<option value="' + ci + '"' + (d.chosen === ci ? ' selected' : '') + '>' +
        esc((c.item.name || '未知歌曲') + ' - ' + (c.item.singer || '未知歌手') + ' [' + platformName(c.item.source) + '] · ' + c.score) +
        '</option>')
    ).join('');
    html += '<div class="imp-row" data-imp-row="' + i + '">' +
      '<label class="imp-check"><input type="checkbox" data-imp-include' + (d.chosen >= 0 ? ' checked' : '') + '><span></span></label>' +
      '<div class="imp-main"><div class="imp-orig">' + esc(d.row.title) + (d.row.artist ? ' - ' + esc(d.row.artist) : '') + '</div>' +
        '<select class="imp-select" data-imp-choice>' + opts + '</select></div>' +
      '<div class="imp-side">' + badge + '</div>' +
    '</div>';
  });
  box.innerHTML = html;
  box.classList.remove('hidden');
  if (btn) btn.textContent = '确认导入（' + matched + ' 首）';
}

function commitImportDraft() {
  if (!importDraft) return false;
  const box = $('#import-playlist-preview');
  const rows = importDraft.rows;
  const rowEls = box ? $$('.imp-row', box) : [];
  const picked = [];
  for (let i = 0; i < rows.length; i++) {
    const el = rowEls[i];
    if (!el) continue;
    const inc = el.querySelector('[data-imp-include]')?.checked;
    const val = Number(el.querySelector('[data-imp-choice]')?.value ?? -1);
    if (!inc || !(val >= 0)) continue;
    const cand = rows[i].cands[val]?.item;
    if (cand?.key) picked.push(cand);
  }
  if (!picked.length) {
    toast('没有选中任何歌曲，请至少保留一首或取消导入', 'warn');
    return true;
  }
  const nameInput = $('#import-playlist-name');
  const name = ((nameInput?.value || '').trim() || importResolvedName || '').slice(0, 40);
  if (!name) { toast('请输入歌单名称', 'warn'); return true; }
  let pl = state.playlists.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (!pl) pl = createPlaylist(name);
  if (!pl) { toast('创建歌单失败', 'error'); return true; }
  if (importResolvedDesc && !pl.description) pl.description = importResolvedDesc.slice(0, 200);
  const have = new Set(pl.songs.map((s) => s.key));
  const totalBefore = state.playlists.reduce((n, p) => n + p.songs.length, 0);
  let added = 0;
  let duplicated = 0;
  let overLimit = 0;
  for (const it of picked) {
    if (have.has(it.key)) { duplicated++; continue; }
    if (totalBefore + added >= 5000) { overLimit++; continue; }
    pl.songs.push(stripItem(it));
    have.add(it.key);
    added++;
  }
  pl.updatedAt = Date.now();
  savePlaylists();
  renderPlaylists();
  refreshLocalPlaylistSearch();
  const parts = ['已导入「' + pl.name + '」：新增 ' + added + ' 首'];
  if (duplicated) parts.push('已在歌单 ' + duplicated + ' 首');
  if (overLimit) parts.push('超出上限 ' + overLimit + ' 首');
  toast(parts.join('，'), 'success', 6000);
  resetImportDraft();
  $('#import-playlist-text').value = '';
  $('#import-playlist-name').value = '';
  const fileInput = $('#import-playlist-file');
  if (fileInput) fileInput.value = '';
  $('#import-playlist-status').textContent = '';
  closeLayer($('#import-playlist-modal'));
  closeLayer($('#playlists-modal'));
  openLocalPlaylist(pl);
  return true;
}

function importJsonPlaylists(lists) {
  let firstPl = null;
  let totalAdded = 0;
  let totalSkipped = 0;
  let countPl = 0;
  lists.forEach((jp, idx) => {
    const songs = (jp.rows || []).map((r) => r._pre).filter((s) => s?.key && s?.source && s?.name).map(stripItem);
    if (!songs.length) return;
    let baseName = (jp.name || ('恢复歌单 ' + (idx + 1))).slice(0, 40);
    let pl = state.playlists.find((p) => p.name.toLowerCase() === baseName.toLowerCase());
    if (!pl) pl = createPlaylist(baseName);
    if (!pl) {
      let n = 2;
      while (!pl && n < 50) {
        const cand = (baseName.slice(0, 36) + ' (' + n + ')');
        if (!state.playlists.some((p) => p.name.toLowerCase() === cand.toLowerCase())) pl = createPlaylist(cand);
        n++;
      }
    }
    if (!pl) return;
    if (jp.description && !pl.description) pl.description = jp.description.slice(0, 200);
    const have = new Set(pl.songs.map((s) => s.key));
    const totalBefore = state.playlists.reduce((n, p) => n + p.songs.length, 0);
    let added = 0;
    for (const s of songs) {
      if (have.has(s.key)) { totalSkipped++; continue; }
      if (totalBefore + added >= 5000) { totalSkipped++; continue; }
      pl.songs.push(s);
      have.add(s.key);
      added++;
    }
    pl.updatedAt = Date.now();
    if (added) { totalAdded += added; countPl++; firstPl = firstPl || pl; }
  });
  if (totalAdded) {
    savePlaylists();
    renderPlaylists();
    refreshLocalPlaylistSearch();
  }
  return { added: totalAdded, skipped: totalSkipped, countPl, firstPl };
}

async function runImportPlaylist() {
  if (importDraft) { commitImportDraft(); return; }
  if (importPlaylistBusy) return;
  const statusEl = $('#import-playlist-status');
  const btn = $('#btn-import-playlist-run');
  const setStatus = (msg) => { if (statusEl) statusEl.textContent = msg || ''; };
  const fileInput = $('#import-playlist-file');
  const file = fileInput?.files?.[0] || null;
  const pasted = $('#import-playlist-text')?.value || '';
  if (!file && !pasted.trim()) { toast('请选择清单文件或粘贴歌单内容', 'warn'); return; }
  importPlaylistBusy = true;
  if (btn) { btn.disabled = true; btn.textContent = '解析中…'; }
  try {
    let decodedText = '';
    let sourceHint = '';
    if (file) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      decodedText = decodeTextBytes(bytes);
      sourceHint = file.name;
    } else {
      decodedText = pasted;
    }
    const trimmed = decodedText.trim();
    if (/^[\[{]/.test(trimmed)) {
      const lists = parsePlaylistJson(trimmed);
      if (!lists) throw new Error('JSON 歌单格式不受支持：需要包含歌曲 key / source / name（建议使用本应用导出的歌单 JSON）');
      const res = importJsonPlaylists(lists);
      if (!res.added) throw new Error('JSON 中没有可导入的新歌曲（可能已在歌单中）');
      const parts = ['已从 JSON 导入 ' + res.added + ' 首' + (res.skipped ? '，跳过 ' + res.skipped + ' 首重复/超限歌曲' : '')];
      toast(parts.join(''), 'success', 6000);
      setStatus('');
      resetImportDraft();
      $('#import-playlist-text').value = '';
      $('#import-playlist-name').value = '';
      if (fileInput) fileInput.value = '';
      closeLayer($('#import-playlist-modal'));
      closeLayer($('#playlists-modal'));
      if (res.firstPl) openLocalPlaylist(res.firstPl);
      return;
    }
    let rows = [];
    let playlistName = ($('#import-playlist-name')?.value || '').trim();
    let description = '';
    if (file) {
      rows = parsePlaylistText(decodedText, file.name);
      if (!playlistName) playlistName = file.name.replace(/\.[^.]+$/, '').slice(0, 40);
    } else {
      const links = identifyPlaylistLinks(pasted);
      if (links.length) {
        setStatus('正在读取分享歌单…');
        const fetched = [];
        const failures = [];
        for (const link of links) {
          try {
            const got = await fetchSharedPlaylist(link);
            if (got.name && !playlistName) playlistName = got.name.slice(0, 40);
            fetched.push(...got.rows);
          } catch (e) {
            const reason = e?.name === 'AbortError' ? '请求超时' : (e?.message || String(e));
            failures.push(reason);
          }
        }
        if (!fetched.length && failures.length) {
          throw new Error('分享链接读取失败（' + failures[0] + '）。该平台歌单接口可能限制跨域，请改用 CSV/TXT 清单、JSON 或酷狗公开歌单链接。');
        }
        rows = fetched;
        sourceHint = '分享链接';
      } else {
        rows = parsePlaylistText(pasted, '');
        sourceHint = '粘贴文本';
      }
    }
    rows = dedupeRows(rows);
    if (!rows.length) throw new Error('未识别到歌曲行或有效歌单链接');
    if (!playlistName) {
      const d = new Date();
      playlistName = '导入歌单 ' + (d.getMonth() + 1) + '-' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    const total = Math.min(rows.length, 200);
    if (rows.length > total) rows = rows.slice(0, total);
    const keys = [...state.platformKeys];
    const searchKeys = keys.length ? keys : ENABLED_KEYS;
    const draftRows = new Array(rows.length).fill(null);
    setStatus('正在匹配歌曲 0/' + total + '…');
    await mapLimit(rows, 2, async (row, i) => {
      if (row._pre) {
        draftRows[i] = { row, cands: [{ item: row._pre, score: 100 }], chosen: 0 };
        return;
      }
      const q = [row.title, row.artist].filter(Boolean).join(' ');
      let resp = null;
      try { resp = await aggregateSearch(q, searchKeys); } catch { resp = null; }
      const ranked = rankResults(resp?.items || [], q);
      const target = { name: row.title, singer: row.artist, album: row.album, duration: row.duration };
      const scored = [];
      for (const cand of ranked) {
        if (!cand?.key) continue;
        const sc = scoreCandidate(target, cand);
        if (sc >= 20) scored.push({ item: cand, score: sc });
      }
      scored.sort((a, b) => b.score - a.score);
      const top = scored.slice(0, 5);
      draftRows[i] = {
        row,
        cands: top,
        chosen: pickAutoMatch(target, scored),
      };
    }, (done, n) => setStatus('正在匹配歌曲 ' + done + '/' + n + '…'));
    importResolvedName = playlistName;
    importResolvedDesc = description;
    importDraft = {
      rows: draftRows.filter(Boolean),
      sourceHint,
      totalRows: rows.length,
    };
    renderImportPreview();
    const matched = importDraft.rows.filter((r) => r.chosen >= 0).length;
    setStatus('匹配完成：' + matched + '/' + importDraft.rows.length + ' 首可导入，请确认后点击「确认导入」。');
  } catch (e) {
    const msg = e?.message || String(e);
    setStatus(msg);
    toast(msg, 'error', 6000);
  } finally {
    importPlaylistBusy = false;
    if (btn) {
      btn.disabled = false;
      if (!importDraft) btn.textContent = '解析并匹配';
    }
  }
}

function localPlaylistResults(q) {
  const needle = String(q || '').trim().toLowerCase();
  return state.playlists.filter((pl) => {
    if (!needle) return true;
    if (pl.name.toLowerCase().includes(needle)) return true;
    return pl.songs.some((s) =>
      String(s.name || '').toLowerCase().includes(needle) ||
      String(s.singer || '').toLowerCase().includes(needle));
  }).map((pl) => ({
    kind: 'local',
    key: 'local:' + pl.id,
    id: pl.id,
    source: 'local',
    name: pl.name,
    cover: playlistCover(pl),
    creator: '我的歌单',
    trackCount: pl.songs.length,
    playCount: 0,
    description: pl.description || '',
    updatedAt: pl.updatedAt,
  }));
}

function refreshLocalPlaylistSearch() {
  if (state.searchMode !== 'playlists') return;
  const q = $('#search-input')?.value.trim() || '';
  const local = localPlaylistResults(q);
  state.playlistResults = [...local, ...state.playlistResults.filter((r) => r.kind !== 'local')];
  renderFilters();
  renderResults();
}

function renderPlaylists() {
  renderPlaylistCount();
  const box = $('#playlists-list');
  const total = $('#playlist-total');
  if (total) total.textContent = String(state.playlists.length);
  if (!box) return;
  if (!state.playlists.length) {
    box.innerHTML = '<div class="playlist-empty">还没有歌单。在上方输入名称新建，再点歌曲卡片上的 ♥ 加入。</div>';
    return;
  }
  box.innerHTML = state.playlists.map((pl) => {
    const p = platform(pl.songs[0]?.source || 'local');
    const cover = playlistCover(pl);
    return '<div class="playlist-row" data-pl-id="' + esc(pl.id) + '" style="--tint:' + p.color + '">' +
      '<div class="pl-cover' + (cover ? '' : ' noimg') + '">' +
        (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy" onerror="this.remove();this.parentElement.classList.add(\'noimg\')">' : '') +
        '<span class="cover-fallback">' + ICONS.music + '</span>' +
      '</div>' +
      '<div class="pl-meta"><div class="pl-name">' + esc(pl.name) + '</div>' +
        '<div class="pl-sub">' + pl.songs.length + ' 首 · ' + (pl.songs.length ? '点击打开' : '空歌单') + '</div></div>' +
      '<div class="pl-actions">' +
        '<button class="icon-btn" data-act="play" title="播放全部"' + (pl.songs.length ? '' : ' disabled') + '>' + ICONS.play + '</button>' +
        '<button class="icon-btn" data-act="rename" title="重命名">' + ICONS.edit + '</button>' +
        '<button class="icon-btn danger" data-act="delete" title="删除">' + ICONS.trash + '</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

function renderAddToPlaylists() {
  const box = $('#addto-list');
  if (!box) return;
  const song = state.pendingSong;
  if (!state.playlists.length) {
    box.innerHTML = '<div class="addto-empty">还没有歌单，在下面新建一个并添加。</div>';
    return;
  }
  box.innerHTML = state.playlists.map((pl) => {
    const has = !!(song && pl.songs.some((s) => s.key === song.key));
    const cover = playlistCover(pl);
    return '<button class="addto-item' + (has ? ' added' : '') + '" data-addto="' + esc(pl.id) + '"' + (has ? ' disabled' : '') + '>' +
      '<span class="addto-cover' + (cover ? '' : ' noimg') + '">' +
        (cover ? '<img src="' + esc(cover) + '" alt="" onerror="this.remove();this.parentElement.classList.add(\'noimg\')">' : '') +
        '<span class="addto-fallback">' + ICONS.music + '</span>' +
      '</span>' +
      '<span class="addto-meta"><span class="addto-name">' + esc(pl.name) + '</span>' +
        '<span class="addto-sub">' + pl.songs.length + ' 首' + (has ? ' · 已添加' : '') + '</span></span>' +
      (has ? '<span class="addto-check">✓</span>' : '<span class="addto-plus">' + ICONS.plus + '</span>') +
    '</button>';
  }).join('');
}

function openAddToPlaylist(item) {
  if (!item) return;
  state.pendingSong = item;
  $('#addto-song').textContent = item.name + (item.singer ? ' · ' + item.singer : '');
  renderAddToPlaylists();
  openLayer($('#addto-modal'));
  setTimeout(() => $('#addto-new')?.focus(), 60);
}

function closeAddToPlaylist() {
  closeLayer($('#addto-modal'));
  state.pendingSong = null;
}

function openPlaylistCard(kind, id) {
  if (kind === 'local') {
    const pl = state.playlists.find((p) => p.id === id);
    if (pl) openLocalPlaylist(pl);
    else toast('歌单不存在', 'warn');
    return;
  }
  const p = state.playlistResults.find((r) => r.kind === 'public' && r.id === id);
  if (p) openPublicPlaylist(p);
  else toast('歌单不存在', 'warn');
}

function openLocalPlaylist(pl) {
  state.openPlaylist = {
    kind: 'local', key: 'local:' + pl.id, id: pl.id, source: 'local',
    name: pl.name, cover: playlistCover(pl), creator: '我的歌单',
    trackCount: pl.songs.length, playCount: 0, description: pl.description || '',
    songs: pl.songs, playlist: pl, loading: false, error: '',
  };
  renderPlaylistDetail();
  openLayer($('#playlist-detail-modal'));
}

function openPublicPlaylist(p) {
  state.openPlaylist = {
    kind: 'public', key: p.key || ('kgpl:' + p.id), id: p.id, source: p.source || 'kg',
    name: p.name, cover: p.cover, creator: p.creator, trackCount: p.trackCount,
    playCount: p.playCount, description: p.description || '',
    songs: [], loading: true, error: '',
  };
  renderPlaylistDetail();
  openLayer($('#playlist-detail-modal'));
  loadPublicPlaylistSongs(state.openPlaylist);
}

async function loadPublicPlaylistSongs(pl) {
  const key = pl.key;
  const cached = state.publicPlaylistCache.get(pl.id);
  if (cached) {
    if (state.openPlaylist?.key !== key) return;
    pl.songs = cached;
    pl.loading = false;
    pl.trackCount = cached.length;
    renderPlaylistDetail();
    return;
  }
  try {
    const songs = await fetchPlaylistSongs({
      kind: 'public', source: pl.source, id: pl.id, name: pl.name, cover: pl.cover,
    });
    if (state.openPlaylist?.key !== key) return;
    if (state.publicPlaylistCache.size >= 20) {
      const oldest = state.publicPlaylistCache.keys().next().value;
      if (oldest != null) state.publicPlaylistCache.delete(oldest);
    }
    state.publicPlaylistCache.set(pl.id, songs);
    pl.songs = songs;
    pl.loading = false;
    pl.trackCount = songs.length || pl.trackCount;
    renderPlaylistDetail();
  } catch (e) {
    if (state.openPlaylist?.key !== key) return;
    pl.loading = false;
    pl.error = e?.message || String(e);
    renderPlaylistDetail();
  }
}

function closePlaylistDetail() {
  if (state.syncing) stopPlaylistSync(true);
  else state.syncToken++;
  closeLayer($('#playlist-detail-modal'));
  state.openPlaylist = null;
}

function renderPlaylistDetail() {
  const pl = state.openPlaylist;
  if (!pl) return;
  // 切换歌单时重置分片渲染进度
  if (state.pdRenderedKey !== pl.key) {
    state.pdRenderedKey = pl.key;
    state.pdLimit = RENDER_PAGE_SIZE;
  }
  const cover = $('#pd-cover');
  if (cover) {
    if (pl.cover) {
      cover.style.backgroundImage = 'url("' + pl.cover.replace(/"/g, '%22') + '")';
      cover.textContent = '';
      cover.classList.add('has-img');
    } else {
      cover.style.backgroundImage = '';
      cover.classList.remove('has-img');
      cover.style.background = 'linear-gradient(135deg,' + platform(pl.source).color + ', #1e293b)';
      cover.textContent = platform(pl.source).short;
    }
  }
  $('#pd-title').textContent = pl.name;
  const parts = [pl.creator, pl.kind === 'local' ? '本地歌单' : platform(pl.source).name];
  if (pl.loading) parts.push('加载中…');
  else parts.push((pl.songs?.length ?? pl.trackCount ?? 0) + ' 首');
  $('#pd-sub').textContent = parts.filter(Boolean).join(' · ');

  const status = $('#pd-status');
  if (pl.loading) status.textContent = '正在获取歌单歌曲…';
  else if (pl.error) status.textContent = '加载失败：' + pl.error;
  else if (!pl.songs.length) status.textContent = pl.kind === 'local' ? '歌单还是空的，去歌曲卡片点 ♥ 加入' : '这个歌单暂时没有可播放歌曲';
  else status.textContent = '共 ' + pl.songs.length + ' 首';

  const canPlay = !pl.loading && !pl.error && pl.songs.length > 0;
  $('#pd-play-all').disabled = !canPlay;
  $('#pd-queue-all').disabled = !canPlay;
  const syncBtn = $('#pd-sync');
  if (syncBtn) {
    syncBtn.disabled = !canPlay;
    syncBtn.textContent = state.syncing ? '停止同步' : '离线同步';
    syncBtn.title = state.syncing ? '停止本次离线同步（已暂停任务保留断点）' : '把歌单里未缓存的歌曲批量缓存到本地（离线可听）';
  }
  const exportBtn = $('#pd-export');
  if (exportBtn) exportBtn.disabled = !pl.songs?.length;

  const list = $('#pd-list');
  if (pl.loading) {
    list.innerHTML = Array.from({ length: 6 }).map(() =>
      '<div class="pd-item skeleton"><span class="pd-index"></span><div class="pd-meta"><div class="sk-line"></div><div class="sk-line short"></div></div></div>').join('');
    return;
  }
  if (pl.error) {
    list.innerHTML = '<div class="pd-empty">加载失败<span>' + esc(pl.error) + '</span></div>';
    return;
  }
  if (!pl.songs.length) {
    list.innerHTML = '<div class="pd-empty">' +
      (pl.kind === 'local' ? '歌单还没有歌曲<span>在歌曲卡片或播放器上点 ♥ 即可加入</span>' : '暂无歌曲<span>换个歌单试试</span>') +
      '</div>';
    return;
  }
  const cap = HAS_IO ? state.pdLimit : pl.songs.length;
  const shownSongs = pl.songs.slice(0, cap);
  list.innerHTML = shownSongs.map((song, i) => {
    const p = platform(song.source);
    const active = state.current?.key === song.key;
    return '<div class="pd-item' + (active ? ' active' : '') + '" data-song-key="' + esc(song.key) + '" style="--tint:' + p.color + '">' +
      '<span class="pd-index">' + (active ? '<span class="eq"><i></i><i></i><i></i></span>' : (i + 1)) + '</span>' +
      '<div class="pd-cover-sm' + (song.cover ? '' : ' noimg') + '">' +
        (song.cover
          ? '<img src="' + esc(song.cover) + '" alt="" loading="lazy" onerror="this.remove();this.parentElement.classList.add(\'noimg\')">'
          : '') +
        '<span>' + esc(p.short) + '</span>' +
      '</div>' +
      '<div class="pd-meta"><div class="pd-song">' + esc(song.name) + '</div>' +
        '<div class="pd-artist">' + esc([song.singer, p.name].filter(Boolean).join(' · ')) + '</div></div>' +
      '<span class="pd-dur">' + (song.duration ? formatTime(song.duration) : '') + '</span>' +
      '<div class="pd-actions">' +
        '<button class="icon-btn" data-act="play" title="播放">' + ICONS.play + '</button>' +
        '<button class="icon-btn" data-act="queue" title="加入队列">' + ICONS.plus + '</button>' +
        '<button class="icon-btn" data-act="fav" title="收藏到歌单">' + ICONS.heart + '</button>' +
        (pl.kind === 'local' ? '<button class="icon-btn danger" data-act="remove" title="从歌单移除">' + ICONS.trash + '</button>' : '') +
      '</div>' +
    '</div>';
  }).join('') + (pl.songs.length > shownSongs.length ? sentinelHtml('pd') : '');
  observeSentinel(list);
}

function addManyToQueue(items) {
  let added = 0;
  for (const item of items || []) {
    if (!item?.key) continue;
    if (!state.queue.some((q) => q.key === item.key)) {
      state.queue.push(stripItem(item));
      added++;
    }
  }
  if (added) {
    saveQueue();
    renderQueue();
  }
  return added;
}

function playPlaylistSongs(songs, label) {
  if (!songs?.length) { toast('歌单还没有歌曲', 'warn'); return; }
  addManyToQueue(songs);
  playItem(songs[0]);
  toast('开始播放' + (label ? '「' + label + '」' : '歌单'), 'success');
}

function queuePlaylistSongs(songs) {
  if (!songs?.length) { toast('歌单还没有歌曲', 'warn'); return; }
  const added = addManyToQueue(songs);
  toast(added ? '已加入队列 ' + added + ' 首' : '歌曲已在队列中', 'success');
}

function formatCount(n) {
  n = Number(n) || 0;
  if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
  return String(n);
}

function playlistSortValue(p, sort) {
  if (sort === 'playcount') return p.playCount || 0;
  if (sort === 'songcount') return p.trackCount || 0;
  if (sort === 'collect') return p.collectCount || 0;
  return 0;
}

function rankPlaylists(rows, q, sort = state.playlistSort) {
  const needle = String(q || '').toLowerCase();
  const locals = [];
  const pubs = [];
  for (const r of rows) (r.kind === 'local' ? locals : pubs).push(r);
  locals.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0) || String(a.name).localeCompare(String(b.name)));
  pubs.sort((a, b) => {
    if (sort !== 'default') {
      const d = playlistSortValue(b, sort) - playlistSortValue(a, sort);
      if (d) return d;
    } else {
      const an = a.name.toLowerCase().includes(needle) ? 0 : 1;
      const bn = b.name.toLowerCase().includes(needle) ? 0 : 1;
      if (an !== bn) return an - bn;
    }
    return (b.playCount || 0) - (a.playCount || 0);
  });
  return [...locals, ...pubs];
}

function filteredPlaylistResults() {
  let rows = state.playlistResults;
  if (state.playlistFilter === 'local') rows = rows.filter((r) => r.kind === 'local');
  else if (state.playlistFilter !== 'all') rows = rows.filter((r) => r.kind === 'public' && r.source === state.playlistFilter);
  return rankPlaylists(rows, state.playlistQuery, state.playlistSort);
}

function playlistHasMore() {
  if (state.searchMode !== 'playlists' || !state.playlistQuery) return false;
  if (state.playlistFilter !== 'all' && state.playlistFilter !== 'kg') return false;
  const total = Number(state.playlistTotals?.kg) || 0;
  if (total <= 0) return false;
  return state.playlistPagesLoaded * PLAYLIST_PAGE_SIZE < total && state.playlistPagesLoaded < PLAYLIST_MAX_PAGE;
}

function countLoadedPlaylistPages(fromPage, pageCount, errors) {
  const failed = new Set((errors || []).map((e) => e.page));
  let ok = 0;
  for (let p = fromPage; p < fromPage + pageCount; p++) {
    if (failed.has(p)) break;
    ok++;
  }
  return ok;
}

function buildPlaylistStatus(localCount) {
  const pub = state.playlistResults.filter((r) => r.kind === 'public').length;
  const total = Number(state.playlistTotals?.kg) || 0;
  const pubText = total > pub ? '公开 ' + pub + '/' + total : '公开 ' + pub;
  let text = '找到 ' + state.playlistResults.length + ' 个歌单（我的 ' + localCount + ' · ' + pubText + '）';
  if (state.playlistErrors.length) text += ' · 部分失败';
  return text;
}

function renderPlaylistFilters() {
  const box = $('#result-filters');
  applyPlaylistTools();
  if (state.searchMode !== 'playlists') return;
  if (!state.searched || !state.playlistResults.length) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const local = state.playlistResults.filter((r) => r.kind === 'local').length;
  const pub = state.playlistResults.filter((r) => r.kind === 'public').length;
  box.classList.remove('hidden');
  box.innerHTML = ['all', 'local', 'kg'].map((key) => {
    const on = state.playlistFilter === key;
    const count = key === 'all' ? state.playlistResults.length : key === 'local' ? local : pub;
    const label = key === 'all' ? '全部' : key === 'local' ? '我的歌单' : '酷狗歌单';
    return '<button class="filter-chip' + (on ? ' on' : '') + '" data-pl-filter="' + key + '">' +
      esc(label) + '<span>' + count + '</span></button>';
  }).join('');
}

function renderPlaylistResults() {
  const box = $('#results');
  if (!box || state.searchMode !== 'playlists') return;
  applyPlaylistTools();
  if (state.playlistSearching) {
    box.innerHTML = Array.from({ length: 6 }).map(() =>
      '<div class="playlist-card skeleton"><div class="pl-cover sk-cover"></div><div class="sk-line"></div><div class="sk-line short"></div></div>').join('');
    return;
  }
  const rows = filteredPlaylistResults();
  if (!rows.length) {
    let hint = '还没有歌单<span>点右上角「歌单」新建，再在歌曲卡片上点 ♥ 加入</span>';
    if (state.playlistFilter === 'local') hint = '我的歌单里没有匹配结果<span>在歌曲卡片或播放器上点 ♥ 即可加入</span>';
    else if (state.playlistFilter === 'kg') hint = '没有公开歌单结果<span>换个关键词试试</span>';
    else if (state.playlists.length) hint = '没有找到歌单<span>换个关键词，或先在「我的歌单」里新建一个</span>';
    const canRetry = state.playlistErrors.length > 0 && state.playlistQuery;
    box.innerHTML = '<div class="empty"><div class="empty-art">' + ICONS.playlist + '</div>' +
      '<h3>' + (state.searched ? '没有歌单结果' : '搜索歌单') + '</h3><p>' + hint + '</p>' +
      (canRetry ? '<button class="ghost-btn" data-retry-search-pl style="margin-top:14px">重试搜索</button>' : '') +
      '</div>';
    return;
  }
  const cap = HAS_IO ? state.resultLimit : rows.length;
  const shown = rows.slice(0, cap);
  const pubShown = state.playlistResults.filter((r) => r.kind === 'public').length;
  const totalPub = Number(state.playlistTotals?.kg) || 0;
  const more = playlistHasMore()
    ? '<div class="load-more-bar">' +
        '<button class="ghost-btn load-more-btn" data-load-more-pl' + (state.playlistLoadingMore ? ' disabled' : '') + '>' +
          (state.playlistLoadingMore ? '加载中…' : '加载更多歌单') + '</button>' +
        '<span class="load-more-hint">已显示 ' + pubShown + ' 个 · 酷狗共 ' + totalPub + ' 个</span>' +
      '</div>'
    : '';
  box.innerHTML = shown.map((p) => {
    const pl = platform(p.source);
    const cover = p.cover
      ? '<img src="' + esc(p.cover) + '" alt="" loading="lazy" onerror="this.remove();this.parentElement.classList.add(\'noimg\')">'
      : '';
    return '<article class="playlist-card" data-pl-key="' + esc(p.key) + '" data-pl-kind="' + p.kind + '" data-pl-id="' + esc(p.id) + '" style="--tint:' + pl.color + '">' +
      '<div class="pl-cover' + (cover ? '' : ' noimg') + '">' +
        cover +
        '<span class="cover-fallback">' + ICONS.music + '</span>' +
        '<span class="pl-badge">' + (p.kind === 'local' ? '我的歌单' : esc(pl.name)) + '</span>' +
        (p.playCount ? '<span class="pl-play-count">▶ ' + formatCount(p.playCount) + '</span>' : '') +
      '</div>' +
        '<div class="pl-body">' +
        '<div class="pl-name">' + esc(p.name) + '</div>' +
        '<div class="pl-sub">' + esc(p.creator || '未知创建者') + ' · ' + (p.trackCount || 0) + ' 首</div>' +
      '</div>' +
    '</article>';
  }).join('') +
    (rows.length > shown.length ? sentinelHtml('results') : '') +
    more;
  observeSentinel(box);
}

async function doPlaylistSearch() {
  const q = $('#search-input').value.trim();
  const token = ++state.playlistSearchToken;
  state.searched = true;
  state.playlistFilter = 'all';
  state.resultLimit = RENDER_PAGE_SIZE;
  state.playlistErrors = [];
  state.playlistQuery = q;
  state.playlistTotals = {};
  state.playlistPagesLoaded = 0;
  state.playlistLoadingMore = false;
  const local = localPlaylistResults(q);
  state.playlistResults = local.slice();
  if (!q) {
    state.playlistSearching = false;
    $('#result-status').textContent = local.length ? '我的歌单 · ' + local.length + ' 个' : '还没有歌单，点右上角「歌单」新建';
    renderFilters();
    renderResults();
    return;
  }
  state.playlistSearching = true;
  $('#result-status').textContent = '正在搜索歌单「' + q + '」…';
  renderFilters();
  renderResults();
  try {
    const res = await searchPlaylists(q, 1, PLAYLIST_INITIAL_PAGES);
    if (token !== state.playlistSearchToken || state.searchMode !== 'playlists') return;
    state.playlistPagesLoaded = countLoadedPlaylistPages(1, PLAYLIST_INITIAL_PAGES, res.errors);
    state.playlistTotals.kg = res.total || 0;
    if (res.errors?.length) state.playlistErrors.push(...res.errors);
    state.playlistResults = [...local, ...res.items];
    $('#result-status').textContent = buildPlaylistStatus(local.length);
  } catch (e) {
    if (token !== state.playlistSearchToken || state.searchMode !== 'playlists') return;
    const msg = e?.message || String(e);
    state.playlistErrors.push({ source: 'kg', message: msg });
    $('#result-status').textContent = local.length
      ? '找到 ' + local.length + ' 个我的歌单 · 公开歌单搜索失败：' + msg
      : '歌单搜索失败：' + msg;
    toast('歌单搜索失败：' + msg, 'error');
  } finally {
    if (token === state.playlistSearchToken && state.searchMode === 'playlists') {
      state.playlistSearching = false;
      renderFilters();
      renderResults();
    }
  }
}

async function loadMorePlaylists() {
  if (state.playlistLoadingMore || state.playlistSearching || !playlistHasMore()) return;
  const token = state.playlistSearchToken;
  state.playlistLoadingMore = true;
  renderResults();
  try {
    const from = state.playlistPagesLoaded + 1;
    const pages = Math.min(PLAYLIST_MORE_PAGES, PLAYLIST_MAX_PAGE - state.playlistPagesLoaded);
    const res = await searchPlaylists(state.playlistQuery, from, pages);
    if (token !== state.playlistSearchToken || state.searchMode !== 'playlists') return;
    state.playlistPagesLoaded += countLoadedPlaylistPages(from, pages, res.errors);
    if (res.total) state.playlistTotals.kg = res.total;
    const seen = new Set(state.playlistResults.map((r) => r.key));
    for (const it of res.items) {
      if (!seen.has(it.key)) { seen.add(it.key); state.playlistResults.push(it); }
    }
    if (res.errors?.length) state.playlistErrors.push(...res.errors);
    const localCount = state.playlistResults.filter((r) => r.kind === 'local').length;
    $('#result-status').textContent = buildPlaylistStatus(localCount);
    renderFilters();
  } catch (e) {
    if (token === state.playlistSearchToken) toast('加载更多歌单失败：' + (e?.message || e), 'error');
  } finally {
    if (token === state.playlistSearchToken && state.searchMode === 'playlists') {
      state.playlistLoadingMore = false;
      renderResults();
    }
  }
}

function applyPlaylistTools() {
  const tools = $('#playlist-tools');
  if (!tools) return;
  const show = state.searchMode === 'playlists' && state.searched;
  tools.classList.toggle('hidden', !show);
  const sel = $('#playlist-sort');
  if (sel && sel.value !== state.playlistSort) sel.value = state.playlistSort;
}

function updateSearchModeUI() {
  $$('#search-modes [data-mode]').forEach((btn) => {
    const on = btn.dataset.mode === state.searchMode;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const isPlaylist = state.searchMode === 'playlists';
  const isSource = state.searchMode === 'source';
  const input = $('#search-input');
  if (input) {
    input.placeholder = isPlaylist ? '搜索歌单，留空查看我的歌单…'
      : isSource ? '输入关键词，用已导入源搜索…' : '输入歌名、歌手… 回车搜索';
  }
  $('#platform-chips')?.classList.toggle('hidden', isPlaylist || isSource);
  $('#playlist-note')?.classList.toggle('hidden', !isPlaylist);
  $('#source-note')?.classList.toggle('hidden', !isSource);
  $('#results')?.classList.toggle('playlist-grid', isPlaylist);
  applyPlaylistTools();
  applyResultView();
}

function applyResultView() {
  const box = $('#results');
  const songLike = state.searchMode === 'songs' || state.searchMode === 'source';
  if (box) box.classList.toggle('list-view', songLike && state.resultView === 'list');
  const sw = $('#view-switch');
  if (!sw) return;
  sw.classList.toggle('hidden', state.searchMode !== 'playlists' && state.searched ? false : true);
  $$('#view-switch [data-view]').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.view === state.resultView);
  });
}

function setSearchMode(mode) {
  if (mode !== 'songs' && mode !== 'playlists' && mode !== 'source') return;
  if (state.searchMode === mode) return;
  state.searchMode = mode;
  localStorage.setItem(LS.searchMode, mode);
  state.searchToken++;
  state.playlistSearchToken++;
  state.searching = false;
  state.playlistSearching = false;
  state.resultFilter = 'all';
  state.playlistFilter = 'all';
  state.resultLimit = RENDER_PAGE_SIZE;
  state.searched = false;
  state.results = [];
  state.playlistResults = [];
  state.searchErrors = [];
  state.playlistErrors = [];
  state.playlistQuery = '';
  state.playlistTotals = {};
  state.playlistPagesLoaded = 0;
  state.playlistLoadingMore = false;
  state.searchQuery = '';
  state.sourceSearchQuery = '';
  state.sourceSearchCursors = [];
  state.searchKeys = [];
  state.searchTotals = {};
  state.kgPagesLoaded = 0;
  state.txPagesLoaded = 0;
  state.wyPagesLoaded = 0;
  state.mgPagesLoaded = 0;
  state.audiusOffset = 0;
  state.txHasMore = false;
  state.txBackend = '';
  state.txFallback = false;
  state.wyHasMore = false;
  state.mgHasMore = false;
  state.audiusHasMore = false;
  state.loadingMore = false;
  updateSearchModeUI();
  const q = $('#search-input').value.trim();
  if (q || mode === 'playlists') {
    doSearch();
  } else {
    $('#result-status').textContent = mode === 'source' ? '输入关键词开始源搜索' : '输入歌名开始搜索';
    renderFilters();
    renderResults();
  }
}

/* --------------------------- 源配置界面 --------------------------- */
function sourceConfigOptions(item) {
  let raw = item.options ?? item.option ?? item.list ?? [];
  if (Array.isArray(raw)) {
    return raw.map((o) => {
      if (o && typeof o === 'object') {
        return {
          value: String(o.value ?? o.id ?? o.key ?? ''),
          label: String(o.label ?? o.name ?? o.title ?? o.value ?? ''),
        };
      }
      return { value: String(o), label: String(o) };
    });
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([k, v]) => ({ value: String(k), label: String(v) }));
  }
  return [];
}

function renderSourceConfigForm(rec, view) {
  const form = $('#source-config-form');
  if (!form) return;
  form.innerHTML = '';
  const saved = state.sourceConfigs?.[rec.id] || {};
  const items = Array.isArray(view?.config) ? view.config : [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || !item.key) continue;
    const key = String(item.key);
    const title = String(item.title || item.label || key);
    const rawType = String(item.type || 'input').toLowerCase();
    const hasSaved = Object.prototype.hasOwnProperty.call(saved, key);
    const value = hasSaved ? saved[key] : (item.value ?? '');
    const field = document.createElement('label');
    field.className = 'cfg-field';
    const label = document.createElement('span');
    label.className = 'cfg-label';
    label.textContent = title + (item.required ? ' *' : '');
    field.appendChild(label);
    let control;
    if (rawType === 'select' || Array.isArray(item.options) || (item.options && typeof item.options === 'object')) {
      control = document.createElement('select');
      const opts = sourceConfigOptions(item);
      const cur = String(value ?? '');
      if (!opts.some((o) => o.value === cur)) opts.unshift({ value: cur, label: cur });
      for (const o of opts) {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = o.label || o.value;
        control.appendChild(opt);
      }
      control.value = cur;
      control.dataset.cfgType = 'select';
    } else if (['switch', 'boolean', 'bool', 'toggle'].includes(rawType)) {
      field.classList.add('cfg-switch-row');
      control = document.createElement('input');
      control.type = 'checkbox';
      control.checked = value === true || value === 'true' || value === 1 || value === '1';
      control.dataset.cfgType = 'switch';
    } else if (rawType === 'textarea') {
      control = document.createElement('textarea');
      control.rows = 3;
      control.value = String(value ?? '');
      control.dataset.cfgType = 'textarea';
    } else {
      control = document.createElement('input');
      control.type = rawType === 'password' ? 'password' : rawType === 'number' ? 'number' : 'text';
      if (rawType === 'number') control.step = 'any';
      control.value = String(value ?? '');
      if (item.placeholder) control.placeholder = String(item.placeholder);
      control.dataset.cfgType = rawType === 'number' ? 'number' : 'input';
    }
    control.name = key;
    control.dataset.cfgKey = key;
    control.spellcheck = false;
    field.appendChild(control);
    if (item.description) {
      const desc = document.createElement('small');
      desc.className = 'cfg-desc';
      desc.textContent = String(item.description);
      field.appendChild(desc);
    }
    form.appendChild(field);
  }
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'cfg-empty';
    empty.textContent = '该源没有可配置项';
    form.appendChild(empty);
  }
}

async function openSourceConfigFor(rec) {
  try {
    const rt = await ensureRuntime(rec);
    if (typeof rt.configHandler !== 'function') {
      toast('该源没有提供配置界面', 'info');
      return;
    }
    const view = await raceTimeout(rt.requestConfigView(4000), 6000, '读取源配置');
    state.sourceConfigContext = { rec, view };
    $('#source-config-title').textContent = view.title || ('「' + rec.name + '」配置');
    renderSourceConfigForm(rec, view);
    const msg = $('#source-config-message');
    if (msg) { msg.textContent = ''; msg.className = 'cfg-message'; }
    openLayer($('#source-config-modal'));
  } catch (e) {
    toast('打开源配置失败：' + (e?.message || e), 'error', 5000);
  }
}

function collectSourceConfigForm() {
  const config = {};
  $$('#source-config-form [data-cfg-key]').forEach((el) => {
    const key = el.dataset.cfgKey;
    if (el.dataset.cfgType === 'switch') config[key] = !!el.checked;
    else config[key] = el.value;
  });
  return config;
}

function closeSourceConfigModal() {
  closeLayer($('#source-config-modal'));
  state.sourceConfigContext = null;
}

async function saveSourceConfig() {
  const ctx = state.sourceConfigContext;
  if (!ctx) return;
  const { rec, view } = ctx;
  const config = collectSourceConfigForm();
  const msgEl = $('#source-config-message');
  const setMsg = (text, ok) => {
    if (!msgEl) return;
    msgEl.textContent = text || '';
    msgEl.className = 'cfg-message' + (ok ? ' ok' : ' err');
  };
  let res;
  try {
    if (typeof view.onSave === 'function') {
      res = await Promise.resolve(view.onSave(config));
    }
  } catch (e) {
    setMsg('保存失败：' + (e?.message || e), false);
    return;
  }
  if (res && res.result === false) {
    setMsg(res.message || '保存失败', false);
    return;
  }
  const prev = state.sourceConfigs[rec.id];
  state.sourceConfigs = { ...state.sourceConfigs, [rec.id]: config };
  if (!saveSourceConfigs()) {
    if (prev === undefined) delete state.sourceConfigs[rec.id];
    else state.sourceConfigs[rec.id] = prev;
    setMsg('保存失败：浏览器存储空间不足', false);
    return;
  }
  setMsg(res?.message || '配置已保存', true);
  toast('「' + rec.name + '」配置已保存' + (res?.message ? '：' + res.message : ''), 'success', 4000);
  closeSourceConfigModal();
}

/* --------------------------- 源管理 UI --------------------------- */
const SOURCE_TEST_QUERY = '晴天';
const sourceTestTrackCache = new Map();

function raceTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label + '超时')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function fetchSourceTestTrack(source) {
  if (sourceTestTrackCache.has(source)) return sourceTestTrackCache.get(source);
  const promise = (async () => {
    if (source === 'kg') return (await searchKgMore(SOURCE_TEST_QUERY, 1, 1)).items[0] || null;
    if (source === 'tx') return (await searchTxPage(SOURCE_TEST_QUERY, 1)).items[0] || null;
    if (source === 'wy') return (await searchWyPage(SOURCE_TEST_QUERY, 1)).items[0] || null;
    if (source === 'mg') return (await searchMgMore(SOURCE_TEST_QUERY, 1, 1)).items[0] || null;
    return null;
  })();
  sourceTestTrackCache.set(source, promise);
  promise.catch(() => sourceTestTrackCache.delete(source));
  return promise;
}

function sourceCheckLevel(message) {
  const s = String(message || '');
  if (/收费|付费|购买|专辑|版权|无版权|下架|不存在|未找到|not\s*found|no\s*(song|music)|登录|会员|vip|privilege|pay/i.test(s)) return 'warn';
  return 'fail';
}

async function checkSourcePlatform(rt, source) {
  const info = rt.getSourceInfo(source);
  if (!info.actions.includes('musicUrl')) return { source, status: 'fail', message: '未声明 musicUrl 动作' };
  if (source === 'kw') return { source, status: 'skip', message: '酷我搜索接口已禁用，无法自动获取测试曲目' };
  const item = await fetchSourceTestTrack(source);
  if (!item) return { source, status: 'skip', message: '未获取到测试曲目' };
  const quality = pickQuality(info.qualitys, '128k');
  const url = await rt.getMusicUrl({
    source,
    quality,
    musicInfo: buildMusicInfo(item),
    timeout: 12000,
  });
  let host = '';
  try { host = new URL(url).host; } catch { /* ignore */ }
  return {
    source,
    status: 'ok',
    message: '返回有效地址' + (host ? ' · ' + host : ''),
  };
}

async function checkSource(rec, opts = {}) {
  if (!rec) return null;
  const current = state.sourceChecks.get(rec.id);
  if (current?.status === 'checking') return current;
  state.sourceChecks.set(rec.id, { status: 'checking', platforms: [], at: Date.now() });
  renderSourceList();

  let result;
  try {
    const rt = await raceTimeout(ensureRuntime(rec), 12000, '源初始化');
    const sources = rt.sources.filter((k) => k !== 'local');
    if (!sources.length) throw new Error('脚本未声明任何音乐源');
    const outcomes = await Promise.all(sources.map(async (source) => {
      try {
        return await checkSourcePlatform(rt, source);
      } catch (e) {
        const message = e?.message || String(e);
        return { source, status: sourceCheckLevel(message), message };
      }
    }));
    const manifestCheck = inspectSourceManifest(rec, LX_CLIENT_VERSION);
    const okCount = outcomes.filter((o) => o.status === 'ok').length;
    let status = okCount ? 'ok'
      : outcomes.some((o) => o.status === 'warn' || o.status === 'skip') ? 'warn' : 'fail';
    if (manifestCheck.errors.length) {
      status = 'fail';
      result = { status, platforms: outcomes, at: Date.now(), manifest: manifestCheck, message: manifestCheck.errors.join('；') };
    } else {
      result = { status, platforms: outcomes, at: Date.now(), manifest: manifestCheck };
    }
  } catch (e) {
    result = { status: 'fail', message: e?.message || String(e), platforms: [], at: Date.now() };
  }
  state.sourceChecks.set(rec.id, result);
  renderSourceList();

  if (!opts.silent) {
    if (result.status === 'ok') toast('「' + rec.name + '」检测通过', 'success', 4000);
    else if (result.status === 'warn') toast('「' + rec.name + '」部分平台可用或测试曲受限', 'warn', 5000);
    else toast('「' + rec.name + '」检测失败：' + (result.message || '请查看检测详情'), 'error', 6000);
  }
  return result;
}

async function checkAllSources() {
  if (state.checkingAllSources) return;
  const list = state.sources.slice();
  if (!list.length) { toast('还没有导入音乐源', 'info'); return; }
  state.checkingAllSources = true;
  state.checkAllDone = 0;
  state.checkAllTotal = list.length;
  updateCheckAllButton();
  let ok = 0;
  let warn = 0;
  let fail = 0;
  for (let i = 0; i < list.length; i++) {
    state.checkAllDone = i;
    updateCheckAllButton();
    const r = await checkSource(list[i], { silent: true });
    if (r?.status === 'ok') ok++;
    else if (r?.status === 'warn') warn++;
    else fail++;
  }
  state.checkingAllSources = false;
  state.checkAllDone = 0;
  state.checkAllTotal = 0;
  updateCheckAllButton();
  toast('检测完成：通过 ' + ok + ' · 受限 ' + warn + ' · 失败 ' + fail, fail ? 'warn' : 'success', 6000);
}

function updateCheckAllButton() {
  const btn = $('#btn-check-all');
  if (!btn) return;
  btn.disabled = state.checkingAllSources || !state.sources.length;
  if (state.checkingAllSources) {
    btn.textContent = state.checkAllTotal
      ? '检测中 ' + state.checkAllDone + '/' + state.checkAllTotal + '…'
      : '检测中…';
  } else {
    btn.textContent = '检测全部';
  }
}

function renderSourceCheckLine(rec) {
  const chk = state.sourceChecks.get(rec.id);
  if (!chk) return '';
  if (chk.status === 'checking') {
    return '<div class="s-check load"><span class="s-check-title">检测中…</span>' +
      '<span class="s-check-detail">正在初始化源并测试各平台解析</span></div>';
  }
  const label = chk.status === 'ok' ? '检测通过'
    : (chk.platforms || []).some((o) => o.status === 'warn') ? '可用（受限）'
    : chk.status === 'warn' ? '无法完整检测' : '检测失败';
  const plats = (chk.platforms || []).map((o) => {
    const p = platform(o.source);
    const mark = o.status === 'ok' ? '✓' : o.status === 'warn' ? '!' : o.status === 'skip' ? '–' : '✗';
    return '<span class="s-check-plat ' + o.status + '" title="' + esc(p.name + '：' + o.message) + '">' +
      esc(p.short) + ' ' + mark + '</span>';
  }).join('');
  const bad = (chk.platforms || []).find((o) => o.status !== 'ok');
  const detail = chk.message || (bad ? platform(bad.source).name + '：' + bad.message : '各平台均返回有效播放地址');
  return '<div class="s-check ' + chk.status + '"><span class="s-check-title">' + label + '</span>' +
    plats + '<span class="s-check-detail" title="' + esc(detail) + '">' + esc(detail) + '</span></div>';
}

function renderSourceList() {
  const box = $('#source-list');
  updateCheckAllButton();
  if (!state.sources.length) {
    box.innerHTML = '<div class="source-empty">还没有导入音乐源。本应用不内置任何播放源，请粘贴/上传 LX 自定义源脚本。</div>';
    $('#source-count').textContent = '0';
    return;
  }
  $('#source-count').textContent = String(state.sources.length);
  box.innerHTML = state.sources.map((rec, index) => {
    const entry = state.runtimes.get(rec.id);
    const rt = entry?.runtime;
    const err = entry?.error;
    const loading = !!(entry && entry.promise);
    const checking = state.sourceChecks.get(rec.id)?.status === 'checking';
    const plats = rt ? rt.sources.filter((k) => k !== 'local') : [];
    const status = loading ? '<span class="s-status load">加载中…</span>'
      : err ? '<span class="s-status err" title="' + esc(err.message || err) + '">加载失败</span>'
      : rt ? '<span class="s-status ok">已就绪</span>'
      : '<span class="s-status">未加载</span>';
    const badges = plats.length
      ? plats.map((k) => '<span class="plat-badge" style="--tint:' + platform(k).color + '">' + esc(platform(k).name) + '</span>').join('')
      : '<span class="plat-badge muted">未知平台</span>';
    const version = rec.meta?.version ? (/^v/i.test(rec.meta.version) ? rec.meta.version : 'v' + rec.meta.version) : '';
    const metaLine = [rec.meta?.author ? '作者 ' + rec.meta.author : '', version].filter(Boolean).join(' · ');
    const mf = inspectSourceManifest(rec, LX_CLIENT_VERSION);
    const mfClass = mf.errors.length ? 'fail' : mf.warnings.length ? 'warn' : 'ok';
    const mfDetail = mf.errors.length ? mf.errors.join('；') : mf.warnings.length ? mf.warnings.join('；') : mf.summary;
    const mfLine = '<div class="s-manifest ' + mfClass + '" title="' + esc(mfDetail) + '">' +
      esc(mf.errors.length || mf.warnings.length ? '源声明：' + mfDetail : '源声明：' + mf.summary) + '</div>';
    let capsLine = '';
    if (rt && plats.length) {
      const actSet = new Set();
      const qSet = new Set();
      for (const k of plats) {
        try {
          const info = rt.getSourceInfo(k);
          for (const a of info?.actions || []) actSet.add(a);
          for (const q of info?.qualitys || []) qSet.add(q);
        } catch { /* ignore */ }
      }
      const actName = { musicUrl: '播放', lyric: '歌词', pic: '封面', search: '搜索', musicSearch: '源搜索' };
      const acts = [...actSet].filter((a) => actName[a]).map((a) => actName[a]);
      const qs = [...qSet];
      const capParts = [];
      if (acts.length) capParts.push('支持：' + acts.join('/'));
      if (qs.length) capParts.push('音质：' + qs.join('/'));
      if (capParts.length) capsLine = '<div class="s-caps">' + esc(capParts.join(' · ')) + '</div>';
    }
    return '<div class="source-item' + (rec.enabled ? '' : ' disabled') + '" data-id="' + esc(rec.id) + '">' +
      '<div class="s-main">' +
        '<div class="s-title-row"><span class="s-order">#' + (index + 1) + '</span><span class="s-name">' + esc(rec.name) + '</span>' + status +
          '<label class="switch" title="启用/禁用"><input type="checkbox" data-act="toggle"' + (rec.enabled ? ' checked' : '') + '><span></span></label>' +
        '</div>' +
        (metaLine ? '<div class="s-meta">' + esc(metaLine) + '</div>' : '') +
        (rec.meta?.description ? '<div class="s-desc">' + esc(rec.meta.description) + '</div>' : '') +
        '<div class="s-plats">' + badges + '</div>' +
        capsLine +
        mfLine +
        renderSourceCheckLine(rec) +
      '</div>' +
      '<div class="s-actions">' +
        (rt && typeof rt.configHandler === 'function'
          ? '<button class="icon-btn" data-act="config" title="源配置">' + ICONS.edit + '</button>'
          : '') +
        '<button class="icon-btn" data-act="check" title="检测有效性"' + (checking ? ' disabled' : '') + '>' + ICONS.check + '</button>' +
        (rt ? '' : '<button class="icon-btn" data-act="load" title="加载/重试">' + ICONS.refresh + '</button>') +
        '<button class="icon-btn danger" data-act="delete" title="删除">' + ICONS.trash + '</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

async function loadAllSources() {
  const pending = state.sources.filter((r) => {
    const e = state.runtimes.get(r.id);
    return !e || (!e.runtime && !e.promise && !e.error);
  });
  if (!pending.length) return;
  renderSourceList();
  await Promise.allSettled(pending.map(async (rec) => {
    try { await ensureRuntime(rec); } catch { /* handled in list */ }
    renderSourceList();
  }));
}

async function importSource(code, name) {
  code = String(code || '').trim();
  if (!code) { toast('内容为空', 'warn'); return; }
  if (/^\s*<(?:!doctype|html)/i.test(code)) {
    toast('这看起来是网页而不是 LX 自定义源脚本', 'warn');
    return;
  }
  if (code.length > 1024 * 1024) {
    toast('脚本过大（超过 1MB），无法导入', 'warn');
    return;
  }
  const record = makeSourceRecord(code, { name });
  try {
    await ensureRuntime(record);
  } catch (e) {
    state.runtimes.delete(record.id);
    toast('导入失败：' + (e.message || e), 'error', 5000);
    return;
  }
  // 先持久化成功再入内存状态，保证状态与存储一致
  const next = [...state.sources, record];
  if (!saveStoredSources(next)) {
    state.runtimes.delete(record.id);
    toast('导入失败：浏览器存储空间不足', 'error', 5000);
    return;
  }
  state.sources = next;
  renderSourceList();
  toast('已导入「' + record.name + '」', 'success');
}

async function handleImport() {
  const tab = $('.import-tabs .on')?.dataset.tab || 'paste';
  try {
    if (tab === 'paste') {
      await importSource($('#source-code').value, '');
      $('#source-code').value = '';
    } else if (tab === 'url') {
      const url = $('#source-url').value.trim();
      if (!url) return toast('请输入脚本地址', 'warn');
      const res = await fetch(url, { credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const code = await res.text();
      await importSource(code, url.split('/').pop() || '');
      $('#source-url').value = '';
    } else {
      const file = $('#source-file').files?.[0];
      if (!file) return toast('请选择文件', 'warn');
      const code = await file.text();
      await importSource(code, file.name.replace(/\.js$/i, ''));
      $('#source-file').value = '';
    }
  } catch (e) {
    toast('导入失败：' + (e.message || e), 'error', 5000);
  }
}

/* ------------------------------- 事件绑定 ------------------------------- */
function bindEvents() {
  $('#search-form').addEventListener('submit', (e) => { e.preventDefault(); doSearch(); });
  $('#search-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });

  $('#platform-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-platform]');
    if (!btn) return;
    const key = btn.dataset.platform;
    if (!PLATFORMS[key]?.enabled) { toast(PLATFORMS[key].name + '：' + PLATFORMS[key].note, 'warn'); return; }
    if (state.platformKeys.has(key)) state.platformKeys.delete(key);
    else state.platformKeys.add(key);
    renderPlatformChips();
  });

  $('#search-modes').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (btn) setSearchMode(btn.dataset.mode);
  });

  $('#result-filters').addEventListener('click', (e) => {
    if (state.searchMode === 'playlists') {
      const chip = e.target.closest('[data-pl-filter]');
      if (!chip) return;
      state.playlistFilter = chip.dataset.plFilter;
      state.resultLimit = RENDER_PAGE_SIZE;
      renderFilters();
      renderResults();
      return;
    }
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.resultFilter = btn.dataset.filter;
    state.resultLimit = RENDER_PAGE_SIZE;
    renderFilters();
    renderResults();
  });

  $('#results').addEventListener('click', (e) => {
    if (state.searchMode === 'playlists') {
      if (e.target.closest('[data-load-more-pl]')) { loadMorePlaylists(); return; }
      if (e.target.closest('[data-retry-search-pl]')) { doSearch(); return; }
      const plCard = e.target.closest('[data-pl-key]');
      if (!plCard) return;
      openPlaylistCard(plCard.dataset.plKind, plCard.dataset.plId);
      return;
    }
    if (e.target.closest('[data-load-more]')) { loadMoreResults(); return; }
    if (e.target.closest('[data-retry-search]')) { doSearch(); return; }
    const card = e.target.closest('[data-key]');
    if (!card) return;
    const item = state.results.find((r) => r.key === card.dataset.key) ||
      state.queue.find((r) => r.key === card.dataset.key);
    if (!item) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'fav') { openAddToPlaylist(item); return; }
    if (act === 'add') { addToQueue(item); toast('已加入队列', 'success'); return; }
    playItem(item);
  });

  $('#view-switch').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (!btn) return;
    state.resultView = btn.dataset.view === 'list' ? 'list' : 'grid';
    localStorage.setItem(LS.resultView, state.resultView);
    applyResultView();
  });

  $('#playlist-sort')?.addEventListener('change', (e) => {
    const v = e.target.value;
    state.playlistSort = ['default', 'playcount', 'songcount', 'collect'].includes(v) ? v : 'default';
    localStorage.setItem(LS.playlistSort, state.playlistSort);
    renderResults();
  });

  $('#queue-list').addEventListener('click', (e) => {
    const remove = e.target.closest('[data-remove]');
    if (remove) { removeQueueItem(Number(remove.dataset.remove)); return; }
    const row = e.target.closest('[data-key]');
    if (!row) return;
    const item = state.queue.find((q) => q.key === row.dataset.key);
    if (item) playItem(item);
  });

  $('#btn-play').addEventListener('click', togglePlay);
  $('#btn-next').addEventListener('click', () => playNext(false));
  $('#btn-prev').addEventListener('click', playPrev);
  $('#btn-mode').addEventListener('click', cyclePlayMode);
  $('#btn-lyrics').addEventListener('click', openLyrics);
  $('#lyrics-close').addEventListener('click', closeLyrics);
  $('#lyrics-view').addEventListener('click', (e) => {
    if (e.target === $('#lyrics-view')) closeLyrics();
  });
  $('#lyrics-list').addEventListener('click', (e) => {
    const line = e.target.closest('[data-time]');
    if (!line || !state.lyrics || state.lyrics.status !== 'ready') return;
    const t = Number(line.dataset.time);
    if (!Number.isFinite(t)) return;
    try { audio.currentTime = t; } catch { /* ignore */ }
    if (audio.paused) audio.play().catch(() => { /* ignore */ });
    updateLyricsActive(true);
  });
  $('#player-cover').addEventListener('click', openLyrics);
  $('#btn-download').addEventListener('click', downloadCurrent);
  $('#btn-cache').addEventListener('click', openCacheModal);
  $('#cache-close').addEventListener('click', () => closeLayer($('#cache-modal')));
  $('#cache-modal').addEventListener('click', (e) => {
    if (e.target === $('#cache-modal')) closeLayer($('#cache-modal'));
  });
  $('#download-queue').addEventListener('click', handleDownloadQueueAction);
  $('#btn-cache-dedupe').addEventListener('click', async () => {
    const records = await getCacheMetaList().catch(() => []);
    const remove = findDuplicateRemovals(records);
    if (!remove.length) { toast('没有发现重复歌曲', 'info'); return; }
    for (const key of remove) {
      await deleteCachedTrack(key).catch(() => {});
    }
    await loadCacheRecords();
    await renderCacheList();
    await refreshCacheCount();
    refreshDownloadButton();
    toast('已清理 ' + remove.length + ' 个低音质重复缓存', 'success');
  });
  $('#cache-list').addEventListener('click', async (e) => {
    const row = e.target.closest('.cache-item');
    if (!row) return;
    const rec = state.cacheRecords.find((r) => r.key === row.dataset.key);
    if (!rec) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'delete') {
      await deleteCachedTrack(rec.key);
      state.cacheRecords = state.cacheRecords.filter((r) => r.key !== rec.key);
      renderCacheList();
      refreshCacheCount();
      refreshDownloadButton();
      toast('已删除缓存', 'success');
      return;
    }
    if (act === 'upgrade') {
      const cur = state.current?.key === rec.key ? state.current : {};
      const item = {
        ...cur,
        key: rec.key, source: rec.source, name: rec.name, singer: rec.singer,
        album: rec.album, cover: rec.cover, id: rec.id, mid: rec.mid,
        songmid: rec.songmid, hash: rec.hash, duration: rec.duration,
      };
      enqueueDownload(item, { exportFile: false });
      toast('已加入音质升级队列（目标 ' + (QUALITY_LABEL[state.quality] || state.quality) + '）', 'info');
      return;
    }
    if (act === 'save') {
      let full = null;
      try { full = await getCachedTrack(rec.key); } catch { full = null; }
      if (!full?.blob) { toast('缓存文件不可用', 'warn'); return; }
      const bar = makeProgressToast('准备导出…');
      try {
        const exp = await exportTrackFile(full, (t) => bar.update(t));
        bar.done(exp.embedded ? '已导出（含封面/歌词）' : '已导出文件');
      } catch (e) {
        bar.fail('导出失败：' + (e?.message || String(e)));
      }
      return;
    }
    playCacheRecord(rec);
  });

  $('#btn-playlists').addEventListener('click', () => {
    renderPlaylists();
    openLayer($('#playlists-modal'));
  });
  $('#btn-open-import-playlist').addEventListener('click', () => {
    $('#import-playlist-status').textContent = '';
    resetImportDraft();
    openLayer($('#import-playlist-modal'));
  });
  $('#btn-export-all-playlists').addEventListener('click', () => {
    if (!state.playlists.length) { toast('还没有可导出的歌单', 'warn'); return; }
    const d = new Date();
    const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    exportPlaylistsFile(state.playlists, 'lumen-playlists-' + stamp + '.json');
  });
  $('#pd-export').addEventListener('click', () => {
    const pl = state.openPlaylist;
    if (!pl?.songs?.length) { toast('歌单没有可导出的歌曲', 'warn'); return; }
    exportPlaylistsFile([{ name: pl.name, description: pl.description || '', songs: pl.songs }], exportFileName(pl));
  });
  $('#import-playlist-close').addEventListener('click', () => closeLayer($('#import-playlist-modal')));
  $('#import-playlist-text').addEventListener('input', () => resetImportDraft());
  $('#import-playlist-file').addEventListener('change', () => resetImportDraft());
  $('#import-playlist-preview').addEventListener('change', (e) => {
    const row = e.target.closest('.imp-row');
    if (!row) return;
    const cb = row.querySelector('[data-imp-include]');
    const sel = row.querySelector('[data-imp-choice]');
    if (!cb || !sel) return;
    if (e.target === cb && cb.checked && Number(sel.value) < 0) {
      const first = [...sel.options].find((o) => Number(o.value) >= 0);
      if (first) sel.value = first.value;
    }
    if (e.target === sel && Number(sel.value) >= 0) cb.checked = true;
  });
  $('#import-playlist-modal').addEventListener('click', (e) => {
    if (e.target === $('#import-playlist-modal')) closeLayer($('#import-playlist-modal'));
  });
  $('#btn-import-playlist-run').addEventListener('click', runImportPlaylist);
  $('#playlists-close').addEventListener('click', () => closeLayer($('#playlists-modal')));
  $('#playlists-modal').addEventListener('click', (e) => {
    if (e.target === $('#playlists-modal')) closeLayer($('#playlists-modal'));
  });
  $('#btn-create-playlist').addEventListener('click', () => {
    const input = $('#new-playlist-name');
    const pl = createPlaylist(input.value);
    if (pl) { input.value = ''; toast('已创建「' + pl.name + '」', 'success'); }
  });
  $('#new-playlist-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('#btn-create-playlist').click(); }
  });
  $('#playlists-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-pl-id]');
    if (!row) return;
    const pl = state.playlists.find((p) => p.id === row.dataset.plId);
    if (!pl) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'play') { playPlaylistSongs(pl.songs, pl.name); return; }
    if (act === 'rename') { renamePlaylist(pl.id); return; }
    if (act === 'delete') { deletePlaylist(pl.id); return; }
    openLocalPlaylist(pl);
  });

  $('#addto-close').addEventListener('click', closeAddToPlaylist);
  $('#addto-modal').addEventListener('click', (e) => {
    if (e.target === $('#addto-modal')) closeAddToPlaylist();
  });
  $('#addto-list').addEventListener('click', (e) => {
    const item = e.target.closest('[data-addto]');
    if (!item) return;
    const pl = state.playlists.find((p) => p.id === item.dataset.addto);
    if (!pl || !state.pendingSong) return;
    if (addSongToPlaylist(pl, state.pendingSong)) {
      toast('已添加到「' + pl.name + '」', 'success');
      renderAddToPlaylists();
      setTimeout(closeAddToPlaylist, 420);
    } else {
      toast('已在歌单中', 'info');
    }
  });
  $('#btn-addto-create').addEventListener('click', () => {
    const input = $('#addto-new');
    const pl = createPlaylist(input.value, state.pendingSong);
    if (pl) {
      input.value = '';
      toast('已创建并添加', 'success');
      renderAddToPlaylists();
      setTimeout(closeAddToPlaylist, 420);
    }
  });
  $('#addto-new').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('#btn-addto-create').click(); }
  });

  $('#pd-close').addEventListener('click', closePlaylistDetail);
  $('#playlist-detail-modal').addEventListener('click', (e) => {
    if (e.target === $('#playlist-detail-modal')) closePlaylistDetail();
  });
  $('#pd-play-all').addEventListener('click', () => {
    if (state.openPlaylist) playPlaylistSongs(state.openPlaylist.songs, state.openPlaylist.name);
  });
  $('#pd-queue-all').addEventListener('click', () => {
    if (state.openPlaylist) queuePlaylistSongs(state.openPlaylist.songs);
  });
  $('#pd-sync')?.addEventListener('click', () => { syncPlaylistOffline().catch(() => {}); });
  $('#pd-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-song-key]');
    const pl = state.openPlaylist;
    if (!row || !pl) return;
    const song = pl.songs.find((s) => s.key === row.dataset.songKey);
    if (!song) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'queue') { addToQueue(song); toast('已加入队列', 'success'); return; }
    if (act === 'fav') { openAddToPlaylist(song); return; }
    if (act === 'remove') {
      if (pl.kind === 'local' && pl.playlist) removeSongFromPlaylist(pl.playlist, song.key);
      return;
    }
    playItem(song);
  });
  $('#btn-fav').addEventListener('click', () => {
    if (!state.current) { toast('先播放一首歌', 'warn'); return; }
    openAddToPlaylist(state.current);
  });

  $('#btn-disclaimer').addEventListener('click', () => showDisclaimer(true));
  $('#disclaimer-close').addEventListener('click', () => closeLayer($('#disclaimer-modal')));
  $('#disclaimer-modal').addEventListener('click', (e) => {
    if (e.target === $('#disclaimer-modal')) closeLayer($('#disclaimer-modal'));
  });
  $('#disclaimer-agree').addEventListener('change', (e) => {
    $('#disclaimer-accept').disabled = !e.target.checked;
  });
  $('#disclaimer-accept').addEventListener('click', () => {
    if (!$('#disclaimer-agree').checked) return;
    localStorage.setItem(LS.disclaimer, '1');
    closeLayer($('#disclaimer-modal'));
    if (!state.sources.length) {
      openLayer($('#sources-modal'));
      renderSourceList();
      loadAllSources();
    }
  });
  $('#btn-mute').addEventListener('click', () => {
    state.muted = !state.muted;
    audio.muted = state.muted;
    $('#btn-mute').innerHTML = state.muted ? ICONS.mute : ICONS.volume;
  });
  // ≤420px 隐藏静音键：若此时处于静音状态则自动解除，避免无法恢复
  const muteQuery = window.matchMedia('(max-width: 420px)');
  const syncMuteVisibility = () => {
    if (muteQuery.matches && state.muted) {
      state.muted = false;
      audio.muted = false;
      $('#btn-mute').innerHTML = ICONS.volume;
    }
  };
  if (muteQuery.addEventListener) muteQuery.addEventListener('change', syncMuteVisibility);
  syncMuteVisibility();
  $('#volume').addEventListener('input', (e) => {
    state.volume = Number(e.target.value) / 100;
    audio.volume = state.volume;
    state.muted = false;
    audio.muted = false;
    $('#btn-mute').innerHTML = ICONS.volume;
    localStorage.setItem(LS.volume, String(state.volume));
  });
  $('#quality').addEventListener('change', (e) => {
    state.quality = e.target.value;
    refreshDownloadButton();
    if ($('#cache-modal')?.classList.contains('show')) renderCacheList();
    localStorage.setItem(LS.quality, state.quality);
    if (state.current && audio.src && !audio.paused) {
      const t = audio.currentTime;
      toast('切换音质，重新解析…', 'info');
      playItem(state.current, { resumeAt: t, skipCache: true });
    }
  });
  $('#progress').addEventListener('input', (e) => {
    if (!audio.duration) return;
    const ratio = Number(e.target.value) / 1000;
    audio.currentTime = ratio * audio.duration;
  });
  // 拖动期间暂停 timeupdate 回写，避免滑块被抢回
  const progressEl = $('#progress');
  const beginSeek = () => { progressEl.dataset.seeking = '1'; };
  const endSeek = () => { delete progressEl.dataset.seeking; };
  progressEl.addEventListener('pointerdown', beginSeek);
  progressEl.addEventListener('pointerup', endSeek);
  progressEl.addEventListener('pointercancel', endSeek);
  window.addEventListener('pointerup', endSeek);
  progressEl.addEventListener('blur', endSeek);

  $('#btn-sources').addEventListener('click', () => {
    openLayer($('#sources-modal'));
    renderSourceList();
    loadAllSources();
  });
  $('#sources-close').addEventListener('click', () => closeLayer($('#sources-modal')));
  $('#sources-modal').addEventListener('click', (e) => {
    if (e.target === $('#sources-modal')) closeLayer($('#sources-modal'));
  });
  $('#source-config-close').addEventListener('click', closeSourceConfigModal);
  $('#source-config-cancel').addEventListener('click', closeSourceConfigModal);
  $('#source-config-modal').addEventListener('click', (e) => {
    if (e.target === $('#source-config-modal')) closeSourceConfigModal();
  });
  $('#source-config-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSourceConfig();
  });

  $('.import-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    $$('.import-tabs button').forEach((b) => b.classList.toggle('on', b === btn));
    $$('.import-pane').forEach((p) => p.classList.add('hidden'));
    const map = { paste: '#import-paste', url: '#import-url', file: '#import-file' };
    $(map[btn.dataset.tab])?.classList.remove('hidden');
  });

  $('#btn-import').addEventListener('click', handleImport);

  $('#source-list').addEventListener('click', async (e) => {
    const item = e.target.closest('[data-id]');
    if (!item) return;
    const rec = state.sources.find((r) => r.id === item.dataset.id);
    if (!rec) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'delete') {
      const next = state.sources.filter((r) => r.id !== rec.id);
      if (!saveStoredSources(next)) { toast('删除失败：无法写入浏览器存储', 'error'); return; }
      state.sources = next;
      state.runtimes.delete(rec.id);
      if (state.sourceConfigs && Object.prototype.hasOwnProperty.call(state.sourceConfigs, rec.id)) {
        const nextCfg = { ...state.sourceConfigs };
        delete nextCfg[rec.id];
        state.sourceConfigs = nextCfg;
        saveSourceConfigs();
      }
      renderSourceList();
      toast('已删除「' + rec.name + '」', 'info');
    } else if (act === 'config') {
      openSourceConfigFor(rec);
    } else if (act === 'load') {
      try { await ensureRuntime(rec); renderSourceList(); toast('已加载「' + rec.name + '」', 'success'); }
      catch (err) { renderSourceList(); toast('加载失败：' + (err.message || err), 'error'); }
    } else if (act === 'check') {
      checkSource(rec);
    }
  });
  $('#btn-check-all').addEventListener('click', checkAllSources);
  $('#source-list').addEventListener('change', (e) => {
    const input = e.target.closest('[data-act="toggle"]');
    if (!input) return;
    const item = input.closest('[data-id]');
    const rec = state.sources.find((r) => r.id === item.dataset.id);
    if (!rec) return;
    const prev = rec.enabled;
    rec.enabled = input.checked;
    if (!saveStoredSources(state.sources)) {
      rec.enabled = prev;
      input.checked = prev;
      toast('保存失败：浏览器存储空间不足', 'error');
      return;
    }
    renderSourceList();
  });

  const toggleQueueDrawer = (show) => {
    const drawer = $('#queue-drawer');
    const backdrop = $('#drawer-backdrop');
    if (show === undefined) show = !drawer.classList.contains('show');
    if (show) { openLayer(drawer); backdrop.classList.add('show'); }
    else { closeLayer(drawer); backdrop.classList.remove('show'); }
    renderQueue();
  };
  window.__toggleQueueDrawer = toggleQueueDrawer;
  $('#btn-queue').addEventListener('click', () => toggleQueueDrawer());
  $('#queue-close').addEventListener('click', () => toggleQueueDrawer(false));
  $('#drawer-backdrop').addEventListener('click', () => toggleQueueDrawer(false));
  $('#queue-clear').addEventListener('click', () => {
    if (!state.queue.length) return;
    if (typeof confirm === 'function' && !confirm('清空播放队列？')) return;
    state.queue = [];
    stopPlayback();
    resetPlayingUi();
    saveQueue();
    renderQueue();
    highlightPlaying();
  });

  document.addEventListener('keydown', (e) => {
    // Escape：关闭最上层浮层
    if (e.key === 'Escape') {
      const layer = topOpenLayer();
      if (layer) {
        e.preventDefault();
        if (layer.id === 'queue-drawer') window.__toggleQueueDrawer?.(false);
        else if (layer.id === 'source-config-modal') closeSourceConfigModal();
        else closeLayer(layer);
        return;
      }
    }
    // Tab：浮层内焦点圈定
    if (e.key === 'Tab') {
      const layer = topOpenLayer();
      if (layer) {
        const items = Array.from(layer.querySelectorAll(FOCUSABLE_SEL))
          .filter((el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement);
        if (items.length) {
          const first = items[0];
          const last = items[items.length - 1];
          if (!layer.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          } else if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
      return;
    }
    // 快捷键：焦点在表单控件或按钮上时不抢事件
    if (e.target.matches('input, textarea, select, button, [contenteditable]')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === '/') { e.preventDefault(); $('#search-input').focus(); }
    else if (e.key === 'ArrowRight' && e.altKey) playNext(false);
    else if (e.key === 'ArrowLeft' && e.altKey) playPrev();
  });
}

/* --------------------------- 音频事件 --------------------------- */
function bindAudio() {
  audio = $('#audio');
  audio.volume = state.volume;
  $('#volume').value = String(Math.round(state.volume * 100));
  $('#btn-mute').innerHTML = ICONS.volume;

  audio.addEventListener('play', () => { updatePlayButton(); highlightPlaying(); });
  audio.addEventListener('pause', updatePlayButton);
  audio.addEventListener('ended', () => playNext(true));
  audio.addEventListener('loadedmetadata', () => {
    $('#dur-time').textContent = formatTime(audio.duration);
  });
  audio.addEventListener('timeupdate', () => {
    $('#cur-time').textContent = formatTime(audio.currentTime);
    if (audio.duration && !$('#progress').dataset.seeking) {
      $('#progress').value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    }
    if ('mediaSession' in navigator && audio.duration && Number.isFinite(audio.duration)) {
      try {
        navigator.mediaSession.setPositionState({ duration: audio.duration, position: audio.currentTime, playbackRate: audio.playbackRate });
      } catch { /* ignore */ }
    }
    if (state.lyrics && (state.lyrics.status === 'ready' || state.lyrics.status === 'plain')) updateLyricsActive();
  });
  audio.addEventListener('error', () => {
    if (!audio.src || !state.current) return;
    const fromCache = !!state.cachedObjectUrl && sameAudioUrl(audio.src, state.cachedObjectUrl);
    if (!fromCache) {
      if (!state.currentPlayUrl) return;
      if (!sameAudioUrl(audio.src, state.currentPlayUrl)) return;
    }
    state.currentPlayUrl = '';
    // MediaError.code 分类，给出更准确的失败原因
    const errText = {
      1: '播放被中止',
      2: '网络错误，连接中断',
      3: '解码失败，文件可能损坏',
      4: '格式不支持或地址失效',
    }[audio.error?.code] || '音频加载失败';
    // 缓存播放失败（MIME/损坏等）：跳过缓存回退联网，联网正常时用户仍能听
    if (fromCache) {
      revokeCachedObjectUrl();
      toast('本地缓存无法播放（' + errText + '），改为联网播放…', 'warn');
      startPlayback(state.current, state.playToken, 0, { skipCache: true })
        .catch((err) => {
          if (state.current) showPlayFailure(err);
        });
      return;
    }
    const remaining = state.sources.some((r) => r.enabled && !state.triedSources.has(r.id));
    if (remaining) {
      const resumeAt = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      toast('播放失败（' + errText + '），自动换源…', 'warn');
      // skipCache：保持用户选择的音质意图，不静默回落到旧音质缓存
      startPlayback(state.current, state.playToken, resumeAt, { skipCache: true })
        .catch((err) => {
          if (state.current) showPlayFailure(err);
        });
      return;
    }
    const detail = formatPlayErrors(state.playErrors);
    const msg = '所有音乐源均失效' + (detail ? '：' + detail : '（' + errText + '，可能防盗链或链接过期）');
    state.playFailed = true;
    $('#player-sub').textContent = msg;
    toast(msg, 'error', 7000);
    maybeAutoSkip(state.playToken);
  });
}

/* --------------------------- 初始渲染 --------------------------- */
function showDisclaimer(force = false) {
  openLayer($('#disclaimer-modal'));
  const agree = $('#disclaimer-agree');
  const accept = $('#disclaimer-accept');
  const accepted = localStorage.getItem(LS.disclaimer) === '1';
  agree.checked = accepted && !force;
  accept.disabled = !agree.checked;
}

function maybeShowDisclaimer() {
  if (localStorage.getItem(LS.disclaimer) !== '1') showDisclaimer();
}

function renderPlatformChips() {
  const box = $('#platform-chips');
  box.innerHTML = ENABLED_KEYS.concat(['kw']).map((key) => {
    const p = PLATFORMS[key];
    const on = state.platformKeys.has(key);
    const disabled = !p.enabled;
    return '<button class="chip' + (on ? ' on' : '') + (disabled ? ' off' : '') + '" data-platform="' + key + '"' +
      (disabled ? ' title="' + esc(p.note) + '"' : '') + '>' +
      '<i style="background:' + p.color + '"></i>' + esc(p.name) + (disabled ? ' · 不可用' : '') + '</button>';
  }).join('');
}

/** 用播放器实测高度覆盖 --player-h，消除歌词层/toast 与播放器顶边的空隙或遮挡 */
function syncPlayerHeightVar() {
  const el = document.querySelector('.player');
  if (!el) return;
  const rect = el.getBoundingClientRect();
  if (!(rect.height > 0)) return;
  // 固定底栏：顶边到视口底的距离即应让出的高度；clientHeight 比 innerHeight 更贴固定定位视口
  const vh = document.documentElement.clientHeight || window.innerHeight || 0;
  const h = Math.max(0, vh - rect.top);
  document.documentElement.style.setProperty('--player-h', h + 'px');
}

/** 打开歌词后连续几帧重测，捕捉字体/布局稳定后的最终播放器高度 */
function armPlayerHeightSync() {
  syncPlayerHeightVar();
  let n = 0;
  const tick = () => {
    syncPlayerHeightVar();
    if (++n < 8) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function init() {
  audio = $('#audio');
  bindAudio();
  bindEvents();
  syncPlayerHeightVar();
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => syncPlayerHeightVar());
    ro.observe(document.querySelector('.player'));
  } else {
    window.addEventListener('resize', syncPlayerHeightVar);
  }
  // 移动端地址栏伸缩 / 旋转会改视口高度
  window.addEventListener('resize', syncPlayerHeightVar);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', syncPlayerHeightVar);
  $('#btn-play').innerHTML = ICONS.play;
  $('#btn-prev').innerHTML = ICONS.prev;
  $('#btn-next').innerHTML = ICONS.next;
  updateModeButton();
  $('#btn-playlists').insertAdjacentHTML('afterbegin', ICONS.playlist);
  $('#btn-queue').insertAdjacentHTML('afterbegin', ICONS.queue);
  $('#btn-sources').insertAdjacentHTML('afterbegin', ICONS.source);
  $('#btn-cache').insertAdjacentHTML('afterbegin', ICONS.cache);
  $('#btn-download').innerHTML = ICONS.download;
  $('#btn-fav').innerHTML = ICONS.heart;
  $('#btn-lyrics').innerHTML = ICONS.lyrics;
  $('#lyrics-close').innerHTML = ICONS.close;
  $('#sources-close').innerHTML = ICONS.close;
  $('#source-config-close').innerHTML = ICONS.close;
  $('#cache-close').innerHTML = ICONS.close;
  $('#disclaimer-close').innerHTML = ICONS.close;
  $('#queue-close').innerHTML = ICONS.close;
  $('#playlists-close').innerHTML = ICONS.close;
  $('#pd-close').innerHTML = ICONS.close + '<span>关闭</span>';
  $('#addto-close').innerHTML = ICONS.close;
  $('#quality').value = state.quality;
  $('#audio').volume = state.volume;
  bindFilenameSettings();
  restoreDownloadTasks();
  restoreQueue();
  updateSearchModeUI();
  renderPlatformChips();
  renderSourceList();
  renderQueue();
  renderPlaylistCount();
  renderPlaylists();
  if (state.searchMode === 'playlists') doSearch();
  else renderResults();
  updatePlayButton();
  refreshCacheCount();
  refreshDownloadButton();
  maybeShowDisclaimer();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      // 受控更新：发现新版本时提示用户，点击后才激活并刷新
      const promptUpdate = () => {
        const box = $('#toasts');
        if (!box || document.getElementById('sw-update-toast')) return;
        const el = document.createElement('div');
        el.id = 'sw-update-toast';
        el.className = 'toast show warn';
        el.style.pointerEvents = 'auto';
        el.textContent = '发现新版本 ';
        const btn = document.createElement('button');
        btn.className = 'ghost-btn';
        btn.style.cssText = 'height:28px;padding:0 12px;margin-left:6px;font-size:12px';
        btn.textContent = '点击刷新';
        btn.addEventListener('click', () => {
          window.__swReloadOnControl = true;
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          else location.reload();
          el.remove();
        });
        el.appendChild(btn);
        box.appendChild(el);
        setTimeout(() => {
          el.classList.remove('show');
          setTimeout(() => el.remove(), 250);
        }, 15000);
      };
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          // installed + 已有旧 SW 接管 = 后台已下载好新版本
          if (sw.state === 'installed' && navigator.serviceWorker.controller) promptUpdate();
        });
      });
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing || !window.__swReloadOnControl) return;
        refreshing = true;
        location.reload();
      });
    }).catch((e) => console.warn('SW 注册失败', e));
  }
  // 申请持久化存储，降低浏览器在空间紧张时清除 IndexedDB 缓存的概率
  if (navigator.storage?.persist) {
    navigator.storage.persist().catch(() => { /* ignore */ });
  }
  if (!state.sources.length) {
    setTimeout(() => toast('本工具不内置播放源，请先在「源管理」导入音乐源', 'info', 5000), 900);
  }
  window.addEventListener('beforeunload', () => {
    if (queuePersistTimer) { clearTimeout(queuePersistTimer); queuePersistTimer = 0; }
    saveDownloadQueue();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
