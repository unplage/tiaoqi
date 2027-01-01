/*
 * 搜索适配器（零后端）
 * - kg: 酷狗 JSONP（https，可在 HTTPS 页面使用），支持翻页，可拉取更多结果
 * - tx: vkeys QQ（CORS），单次最多 60 条
 * - wy: vkeys 网易（CORS），单次约 20 条
 * - mg: oiapi 咪咕（CORS，按歌名直出，通常只有 1 条）
 * - kw: 酷我搜索接口是 http，HTTPS 页面会被混合内容拦截，默认禁用
 */

export const PLATFORMS = {
  kg: { key: 'kg', name: '酷狗', short: 'KG', color: '#4f8cff', enabled: true, note: 'JSONP 搜索' },
  tx: { key: 'tx', name: 'QQ音乐', short: 'TX', color: '#31c27c', enabled: true, note: 'vkeys CORS' },
  wy: { key: 'wy', name: '网易云', short: 'WY', color: '#ff4d6d', enabled: true, note: 'vkeys CORS' },
  mg: { key: 'mg', name: '咪咕', short: 'MG', color: '#ff8a3d', enabled: true, note: 'oiapi 直出' },
  audius: { key: 'audius', name: 'Audius', short: 'AU', color: '#7c3aed', enabled: true, note: '免费正版独立音乐 · 无需源，全长播放' },
  itunes: { key: 'itunes', name: 'iTunes试听', short: 'IT', color: '#fc3c44', enabled: true, note: 'Apple 官方 30 秒试听，无需源' },
  kw: { key: 'kw', name: '酷我', short: 'KW', color: '#f5b301', enabled: false, note: 'HTTP 接口，HTTPS 下不可用' },
  qs: { key: 'qs', name: '汽水音乐', short: 'QS', color: '#00d4aa', enabled: false, note: '仅由导入源支持' },
  qsvip: { key: 'qsvip', name: '汽水音乐 VIP', short: 'QV', color: '#00b894', enabled: false, note: '仅由导入源支持' },
  xm: { key: 'xm', name: '虾米音乐', short: 'XM', color: '#ff6a00', enabled: false, note: '仅由导入源支持' },
  ytb: { key: 'ytb', name: 'YouTube', short: 'YT', color: '#ff0033', enabled: false, note: '仅由导入源支持' },
  bili: { key: 'bili', name: '哔哩哔哩', short: 'BL', color: '#fb7299', enabled: false, note: '仅由导入源支持' },
  ns: { key: 'ns', name: 'NS', short: 'NS', color: '#64748b', enabled: false, note: '仅由导入源支持' },
};

export const ENABLED_KEYS = Object.keys(PLATFORMS).filter((k) => PLATFORMS[k].enabled);

/* 酷狗每页条数（接口实际单页上限是 30）与安全翻页上限 */
export const KG_PAGE_SIZE = 30;
export const KG_MAX_PAGE = 20;

/* 各源分页参数（均已实测）：vkeys QQ 每页 60、网易上游截断 20、
   咪咕 page 分页但每页 1 条且易限流、Audius offset 分页 */
export const TX_PAGE_SIZE = 60;
export const WY_PAGE_SIZE = 20;
export const TX_MAX_PAGE = 10;
export const WY_MAX_PAGE = 10;
export const MG_MAX_PAGE = 10;
export const AUDIUS_PAGE_SIZE = 50;
export const AUDIUS_MAX_OFFSET = 500;

/* vkeys 单次请求上限：QQ 最多 60，网易约 20 */
const VKEYS_TX_NUM = 60;
const VKEYS_WY_NUM = 60;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------ JSONP ------------------------------ */
export function jsonp(url, cbParam = 'callback', timeout = 15000) {
  return new Promise((resolve, reject) => {
    const name = '__lxpwa_jp_' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      try { delete window[name]; } catch { window[name] = undefined; }
      script.remove();
    };
    window[name] = (data) => { cleanup(); resolve(data); };
    timer = setTimeout(() => { cleanup(); reject(new Error('JSONP 超时')); }, timeout);
    script.onerror = () => { cleanup(); reject(new Error('JSONP 加载失败')); };
    script.src = url + (url.includes('?') ? '&' : '?') + cbParam + '=' + name;
    document.head.appendChild(script);
  });
}

async function jsonpRetry(url, attempts = 2, cbParam = 'callback', timeout = 15000) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      return await jsonp(url, cbParam, timeout);
    } catch (err) {
      last = err;
      if (i < attempts - 1) await delay(350 * (i + 1));
    }
  }
  throw last;
}

/* ------------------------------ 工具 ------------------------------ */
function timeoutSignal(ms) {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
  } catch { /* fall through */ }
  // 老浏览器没有 AbortSignal.timeout：用 AbortController 兜底，保证超时始终生效
  try {
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  } catch {
    return undefined;
  }
}

async function fetchJson(url, ms = 8000, attempts = 1) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: timeoutSignal(ms), credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      last = err;
      if (i < attempts - 1) await delay(350 * (i + 1));
    }
  }
  throw last;
}

/* vkeys 在业务异常时仍返回 HTTP 200 + code!=200，需要识别并重试 */
async function fetchVkeysJson(url, ms = 8000, attempts = 1) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: timeoutSignal(ms), credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (data && data.code !== undefined && Number(data.code) !== 200) {
        throw new Error(data.message || ('接口异常 ' + data.code));
      }
      return data;
    } catch (err) {
      last = err;
      if (i < attempts - 1) await delay(350 * (i + 1));
    }
  }
  throw last;
}

export function normalizeCover(url) {
  if (typeof url !== 'string' || !url) return '';
  let u = url.trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7);
  return u;
}

function parseInterval(text) {
  if (text === undefined || text === null || text === '') return 0;
  const s = String(text).trim();
  if (!s) return 0;
  // 纯数字：直接按秒
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  // mm:ss
  const mmss = s.match(/^(\d{1,3}):(\d{1,2})$/);
  if (mmss) return parseInt(mmss[1], 10) * 60 + parseInt(mmss[2], 10);
  // 「X分Y秒」
  const m = s.match(/(?:(\d+)\s*分)?\s*(?:(\d+)\s*秒)?/);
  if (!m || (!m[1] && !m[2])) return 0;
  const min = parseInt(m[1] || '0', 10);
  const sec = parseInt(m[2] || '0', 10);
  return min * 60 + sec;
}

/* ------------------------------ 酷狗 ------------------------------ */
/* 酷狗 hash 统一小写：搜索接口返回小写、歌单接口返回大写，
   而绝大多数 LX 源自建 key 时按小写 hash 计算，混用会导致 Bad key */
function kgHash(value) {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

function kgRaw(x) {
  const raw = { ...x };
  for (const k of ['hash', 'sqhash', '320hash']) {
    if (typeof raw[k] === 'string') raw[k] = raw[k].toLowerCase();
  }
  return raw;
}

function mapKgSong(x) {
  const hash = kgHash(x.hash || x.sqhash || x['320hash']);
  return {
    key: 'kg:' + hash,
    source: 'kg',
    id: hash,
    songmid: hash,
    hash,
    name: x.songname || x.filename || '',
    singer: x.singername || '',
    album: x.album_name || x.remark || '',
    cover: '',
    duration: Number(x.duration) || 0,
    raw: kgRaw(x),
  };
}

async function searchKgPage(query, page = 1, pageSize = KG_PAGE_SIZE) {
  const url =
    'https://mobiles.kugou.com/api/v3/search/song?format=jsonp&keyword=' +
    encodeURIComponent(query) +
    '&page=' + page + '&pagesize=' + pageSize + '&showtype=1';
  const data = await jsonpRetry(url, 1, 'callback', 8000);
  const info = data?.data?.info || [];
  const total = Number(data?.data?.total) || 0;
  return { items: info.map(mapKgSong).filter((x) => x.id && x.name), total };
}

/*
 * 拉取酷狗指定范围的分页结果（fromPage 从 1 开始）。
 * 返回去重后的 items、接口报告的总数 total，以及失败的分页错误。
 */
export async function searchKgMore(query, fromPage = 1, pageCount = 1, pageSize = KG_PAGE_SIZE) {
  if (!query) return { items: [], total: 0, errors: [] };
  pageCount = Math.max(1, Math.min(pageCount, KG_MAX_PAGE));
  const pages = [];
  for (let i = 0; i < pageCount; i++) pages.push(fromPage + i);

  const settled = await Promise.allSettled(pages.map((p) => searchKgPage(query, p, pageSize)));
  const seen = new Set();
  const items = [];
  const errors = [];
  let total = 0;
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      if (r.value.total) total = Math.max(total, r.value.total);
      for (const it of r.value.items) {
        if (!it.key || seen.has(it.key)) continue;
        seen.add(it.key);
        items.push(it);
      }
    } else {
      errors.push({ source: 'kg', page: pages[i], message: r.reason?.message || String(r.reason) });
    }
  });
  return { items, total, errors };
}

/* ------------------------------ QQ ------------------------------ */
function mapTxSong(x) {
  return {
    key: 'tx:' + (x.mid || x.id || ''),
    source: 'tx',
    id: String(x.mid || x.id || ''),
    songmid: String(x.mid || x.id || ''),
    mid: String(x.mid || ''),
    name: x.song || x.name || '',
    singer: x.singer || '',
    album: x.album || '',
    cover: normalizeCover(x.cover),
    duration: parseInterval(x.interval),
    raw: x,
  };
}

function mapTxSmartboxSong(x) {
  const mid = String(x.mid || '');
  const id = mid || String(x.id || x.docid || '');
  return {
    key: 'tx:' + id,
    source: 'tx',
    id,
    songmid: id,
    mid,
    name: x.name || x.song || '',
    singer: x.singer || '',
    album: '',
    cover: '',
    duration: 0,
    raw: x,
  };
}

export function mapTxMusicuSong(x) {
  const mid = String(x.mid || x.songmid || '');
  const id = mid || String(x.id || '');
  const singer = Array.isArray(x.singer)
    ? x.singer.map((a) => (typeof a === 'string' ? a : (a?.name || ''))).filter(Boolean).join('/')
    : (typeof x.singer === 'string' ? x.singer : (x.singername || ''));
  const albumObj = x.album && typeof x.album === 'object' ? x.album : {};
  const album = albumObj.name || x.albumname || (typeof x.album === 'string' ? x.album : '');
  const albumMid = albumObj.mid || '';
  return {
    key: 'tx:' + id,
    source: 'tx',
    id,
    songmid: id,
    mid,
    name: x.name || x.title || x.songname || '',
    singer,
    album,
    cover: albumMid ? 'https://y.gtimg.cn/music/photo_new/T002R300x300M000' + albumMid + '.jpg' : '',
    duration: Number(x.interval) || Number(x.duration) || 0,
    raw: x,
  };
}

function makeTxSearchId() {
  let s = '';
  for (let i = 0; i < 32; i++) s += '0123456789ABCDEF'[Math.floor(Math.random() * 16)];
  return s + String(Date.now() % 100000).padStart(5, '0');
}

async function searchTxMusicuPage(query, page = 1) {
  const payload = {
    comm: { ct: '19', cv: '1859', uin: '0' },
    req_1: {
      module: 'music.search.SearchCgiService',
      method: 'DoSearchForQQMusicDesktop',
      param: {
        grp: 1,
        num_per_page: 20,
        page_num: Math.max(1, page),
        query,
        remoteplace: 'txt.yqq.song',
        searchid: makeTxSearchId(),
        search_type: 0,
      },
    },
  };
  const url = 'https://u.y.qq.com/cgi-bin/musicu.fcg?format=jsonp&data=' +
    encodeURIComponent(JSON.stringify(payload)).replace(/%20/g, '+');
  const data = await jsonp(url, 'callback', 5000);
  const req = data?.req_1 || data?.['music.search.SearchCgiService'];
  if (!req || Number(req.code) !== 0) {
    throw new Error('QQ 搜索接口返回 ' + (req?.code ?? '无响应'));
  }
  const song = req?.data?.body?.song || {};
  const list = Array.isArray(song.list) ? song.list : [];
  const items = list.map(mapTxMusicuSong).filter((x) => x.id && x.name);
  if (!items.length && page === 1) throw new Error('QQ 搜索无可用结果');
  const total = Number(song.totalnum ?? req?.data?.meta?.sum) || 0;
  return {
    items,
    hasMore: items.length >= 20 && (!total || page * 20 < total),
    total: total || items.length,
    backend: 'musicu',
  };
}

async function searchTxSmartbox(query) {
  const url = 'https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?format=json&key=' + encodeURIComponent(query);
  const data = await jsonpRetry(url, 1, 'jsonpCallback', 4000);
  const rows = data?.data?.song?.itemlist || [];
  return rows.map(mapTxSmartboxSong).filter((x) => x.id && x.name);
}

/** QQ 分页（page 从 1 开始，每页最多 60；主接口失败依次回退音乐搜索接口、官方联想搜索） */
export async function searchTxPage(query, page = 1, opts = {}) {
  const pg = Math.max(1, page);
  const preferred = opts?.backend || '';
  if (pg > 1 && preferred === 'musicu') {
    try { return await searchTxMusicuPage(query, pg); }
    catch { return { items: [], hasMore: false, backend: 'musicu' }; }
  }
  if (pg > 1 && preferred === 'smartbox') {
    return { items: [], hasMore: false, backend: 'smartbox' };
  }
  try {
    const data = await fetchVkeysJson(
      'https://api.vkeys.cn/v2/music/tencent?word=' + encodeURIComponent(query) +
      '&num=' + VKEYS_TX_NUM + '&page=' + pg,
      6000, 1
    );
    const rows = data?.data || [];
    const items = rows.map(mapTxSong).filter((x) => x.id && x.name);
    if (items.length || pg > 1) {
      return { items, hasMore: rows.length >= TX_PAGE_SIZE, backend: 'vkeys' };
    }
    throw new Error('QQ 搜索接口无结果');
  } catch (err) {
    if (pg > 1) {
      try { return await searchTxMusicuPage(query, pg); }
      catch { return { items: [], hasMore: false, backend: 'vkeys' }; }
    }
  }
  if (pg > 1) return { items: [], hasMore: false, backend: 'musicu' };
  // 两个降级接口并发：优先使用结果更多的音乐搜索接口，失败时立即取联想结果
  let smartErr = null;
  const smartboxPromise = searchTxSmartbox(query).catch((e) => { smartErr = e; return []; });
  try {
    return await searchTxMusicuPage(query, pg);
  } catch (err) { /* 继续等待联想搜索降级 */ }
  const items = await smartboxPromise;
  if (!items.length && smartErr) throw smartErr;
  return { items, hasMore: false, total: items.length, fallback: true, backend: 'smartbox' };
}

async function searchTx(query) {
  return (await searchTxPage(query, 1)).items;
}

/* ------------------------------ 网易 ------------------------------ */
function mapWySong(x) {
  return {
    key: 'wy:' + (x.id || ''),
    source: 'wy',
    id: String(x.id || ''),
    songmid: String(x.id || ''),
    name: x.song || x.name || '',
    singer: x.singer || '',
    album: x.album || '',
    cover: normalizeCover(x.cover),
    duration: parseInterval(x.interval ?? x.duration ?? ''),
    raw: x,
  };
}

/** 网易分页（page 从 1 开始；上游每页实际约 20 条） */
export async function searchWyPage(query, page = 1) {
  const data = await fetchVkeysJson(
    'https://api.vkeys.cn/v2/music/netease?word=' + encodeURIComponent(query) +
    '&num=' + VKEYS_WY_NUM + '&page=' + Math.max(1, page),
    8000, 1
  );
  const rows = data?.data || [];
  return {
    items: rows.map(mapWySong).filter((x) => x.id && x.name),
    hasMore: rows.length >= WY_PAGE_SIZE,
  };
}

async function searchWy(query) {
  return (await searchWyPage(query, 1)).items;
}

/* ------------------------------ 咪咕 ------------------------------ */
const MG_BR = { '128k': 'PQ', '320k': 'HQ', flac: 'SQ', hires: 'SQ' };
export async function fetchMiguByKeyword(keyword, quality = '128k', page = 1) {
  const br = MG_BR[quality] || 'PQ';
  const url = 'https://oiapi.net/api/MiGu_Music?msg=' + encodeURIComponent(keyword) +
    '&br=' + br + '&n=1' + (page > 1 ? '&page=' + page : '');
  let data = await fetchJson(url, 6000, 1);
  // code=-2 为高频限流（实测）：退避 2.5s 后重试一次
  if (data?.code === -2 || data?.code === '-2') {
    await delay(2500);
    data = await fetchJson(url, 6000, 1);
  }
  if (data?.code !== 1) throw new Error(data?.message || '咪咕接口异常');
  // code===1 但无数据 = 没有这首歌，不是接口失败
  return data.data || null;
}

function mapMgSong(d, query) {
  const direct = typeof d.url === 'string' && /^https?:\/\//i.test(d.url) ? normalizeCover(d.url) : '';
  const id = String(d.copyrightId || d.contentId || 'mg_' + query);
  return {
    key: 'mg:' + id,
    source: 'mg',
    id,
    songmid: id,
    name: d.song || query,
    singer: d.singer || '',
    album: '',
    cover: normalizeCover(d.picture || d.cover || ''),
    duration: parseInterval(d.duration ?? d.time ?? ''),
    directUrl: direct,
    raw: d,
  };
}

/** 咪咕单页（每页 1 条；page>1 实测有效但易限流） */
async function searchMgPage(query, page = 1) {
  const d = await fetchMiguByKeyword(query, '128k', page);
  if (!d || typeof d !== 'object') return [];
  return [mapMgSong(d, query)];
}

async function searchMg(query) {
  return searchMgPage(query, 1);
}

/**
 * 咪咕串行翻页：页间 800ms 间隔降低限流概率。
 * 成功页返回条目；空页视为到底（hasMore=false）；
 * 限流/错误 → 停止本批次并带 errors 返回（hasMore 保持 true 供稍后重试）。
 */
export async function searchMgMore(query, fromPage = 2, count = 3) {
  const items = [];
  const errors = [];
  let hasMore = true;
  let pagesLoaded = 0;
  for (let i = 0; i < count; i++) {
    const page = fromPage + i;
    try {
      const rows = await searchMgPage(query, page);
      if (!rows.length) { hasMore = false; break; }
      items.push(...rows);
      pagesLoaded++;
    } catch (e) {
      errors.push({ source: 'mg', page, message: e?.message || String(e) });
      break;
    }
    if (i < count - 1) await delay(800);
  }
  return { items, hasMore, errors, pagesLoaded };
}

/* ------------------------------ Audius（公开 API，免 Key，CORS*） ------------------------------ */
const AUDIUS_API = 'https://discoveryprovider.audius.co/v1';
const AUDIUS_APP = 'tiaoqi';

function mapAudiusTrack(t) {
  return {
    key: 'audius:' + t.id,
    source: 'audius',
    id: String(t.id || ''),
    songmid: String(t.id || ''),
    name: t.title || '',
    singer: t.user?.name || t.user?.handle || '',
    album: '',
    cover: normalizeCover(t.artwork?.['480x480'] || t.artwork?.['150x150'] || ''),
    duration: Number(t.duration) || 0,
    // 稳定流端点：每次请求签发新 302，audio 原生跟随，无签名过期问题
    directUrl: AUDIUS_API + '/tracks/' + encodeURIComponent(t.id) + '/stream?app_name=' + AUDIUS_APP,
    raw: t,
  };
}

/** Audius offset 分页（实测 offset 有效，limit 最高 100+） */
export async function searchAudiusPage(query, offset = 0, limit = AUDIUS_PAGE_SIZE) {
  const data = await fetchJson(
    AUDIUS_API + '/tracks/search?query=' + encodeURIComponent(query) +
    '&limit=' + limit + '&offset=' + offset + '&app_name=' + AUDIUS_APP
  );
  const rows = Array.isArray(data?.data) ? data.data : [];
  return {
    items: rows.map(mapAudiusTrack).filter((x) => x.id && x.name),
    hasMore: rows.length >= limit,
  };
}

async function searchAudius(query) {
  return (await searchAudiusPage(query, 0)).items;
}

/* ------------------------------ iTunes 试听（Apple 公开搜索 API，CORS*） ------------------------------ */
async function searchItunes(query) {
  const data = await fetchJson(
    'https://itunes.apple.com/search?term=' + encodeURIComponent(query) +
    '&entity=song&limit=100&media=music'
  );
  const rows = Array.isArray(data?.results) ? data.results : [];
  return rows.map((r) => ({
    key: 'itunes:' + r.trackId,
    source: 'itunes',
    id: String(r.trackId || ''),
    songmid: String(r.trackId || ''),
    name: r.trackName || '',
    singer: r.artistName || '',
    album: r.collectionName || '',
    cover: normalizeCover(String(r.artworkUrl100 || '').replace(/100x100bb/, '400x400bb')),
    duration: Math.round((Number(r.trackTimeMillis) || 0) / 1000),
    // Apple 官方 30 秒 AAC 预览
    directUrl: r.previewUrl || '',
    raw: r,
  })).filter((x) => x.id && x.name && x.directUrl);
}

/* ------------------------------ 歌单（酷狗 JSONP） ------------------------------ */
export const PLAYLIST_PAGE_SIZE = 30;
export const PLAYLIST_MAX_PAGE = 20;

function kgPlaylistCover(x) {
  let url = x.imgurl
    || x.trans_param?.skin?.background_info?.image_info?.image_url
    || x.trans_param?.skin?.thumbnail
    || '';
  if (typeof url === 'string') url = url.replace('{size}', '480');
  return normalizeCover(url);
}

async function searchKgPlaylistPage(query, page = 1, pageSize = PLAYLIST_PAGE_SIZE) {
  const url =
    'https://mobiles.kugou.com/api/v3/search/special?format=jsonp&keyword=' +
    encodeURIComponent(query) +
    '&page=' + page + '&pagesize=' + pageSize;
  const data = await jsonpRetry(url, 1, 'callback', 8000);
  const info = data?.data?.info || [];
  const total = Number(data?.data?.total) || 0;
  const items = info.map((x) => ({
    kind: 'public',
    key: 'kgpl:' + x.specialid,
    source: 'kg',
    id: String(x.specialid || ''),
    name: x.specialname || x.contain || '',
    cover: kgPlaylistCover(x),
    creator: x.nickname || '',
    trackCount: Number(x.songcount) || 0,
    playCount: Number(x.playcount) || 0,
    collectCount: Number(x.collectcount) || 0,
    description: x.intro || '',
    raw: x,
  })).filter((x) => x.id && x.name);
  return { items, total };
}

/*
 * 拉取酷狗公开歌单（支持分页）。
 * 返回 { items, total, errors }，items 已按 key 去重。
 */
export async function searchPlaylists(query, fromPage = 1, pageCount = 1) {
  if (!query) return { items: [], total: 0, errors: [] };
  pageCount = Math.max(1, Math.min(pageCount, PLAYLIST_MAX_PAGE));
  const pages = [];
  for (let i = 0; i < pageCount; i++) pages.push(fromPage + i);
  const settled = await Promise.allSettled(pages.map((p) => searchKgPlaylistPage(query, p)));
  const seen = new Set();
  const items = [];
  const errors = [];
  let total = 0;
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      if (r.value.total) total = Math.max(total, r.value.total);
      for (const it of r.value.items) {
        if (!it.key || seen.has(it.key)) continue;
        seen.add(it.key);
        items.push(it);
      }
    } else {
      errors.push({ source: 'kg', page: pages[i], message: r.reason?.message || String(r.reason) });
    }
  });
  return { items, total, errors };
}

function parseKgFilename(x) {
  const filename = String(x.filename || x.songname || x.name || '').trim();
  const singer = String(x.singername || x.singer || '').trim();
  const idx = filename.indexOf(' - ');
  if (idx > 0) {
    const left = filename.slice(0, idx).trim();
    const right = filename.slice(idx + 3).trim();
    return { singer: singer || left, name: right || filename };
  }
  return { singer, name: filename || singer };
}

function normalizeKgPlaylistSong(x, playlist) {
  const hash = kgHash(x.hash || x.sqhash || x['320hash']);
  if (!hash) return null;
  const { singer, name } = parseKgFilename(x);
  const album = String(x.album_name || x.remark || '').trim();
  return {
    key: 'kg:' + hash,
    source: 'kg',
    id: hash,
    songmid: hash,
    hash,
    name: name || '未知歌曲',
    singer,
    album,
    cover: playlist?.cover || '',
    duration: Number(x.duration) || 0,
    raw: kgRaw({
      ...x,
      songname: x.songname || name,
      singername: x.singername || singer,
      album_name: x.album_name || album,
    }),
  };
}

async function fetchKgPlaylistSongs(playlist) {
  const id = String(playlist?.id || '').replace(/^kgpl:/, '');
  if (!id) throw new Error('歌单 ID 无效');
  const all = [];
  let page = 1;
  let total = Infinity;
  while (page <= 5 && all.length < total) {
    const url =
      'https://mobiles.kugou.com/api/v3/special/song?specialid=' +
      encodeURIComponent(id) +
      '&page=' + page + '&pagesize=200&format=jsonp';
    const data = await jsonpRetry(url);
    const info = data?.data?.info || [];
    total = Number(data?.data?.total) || all.length + info.length;
    all.push(...info);
    if (!info.length || info.length < 200) break;
    page++;
  }
  return all.map((x) => normalizeKgPlaylistSong(x, playlist)).filter(Boolean);
}

export async function fetchPlaylistSongs(playlist) {
  if (!playlist) throw new Error('歌单为空');
  if (playlist.source === 'kg' || playlist.kind === 'public') return fetchKgPlaylistSongs(playlist);
  throw new Error('暂不支持该歌单来源');
}

/* ------------------------------ 聚合 ------------------------------ */
const SEARCHERS = { tx: searchTx, wy: searchWy, mg: searchMg, audius: searchAudius, itunes: searchItunes };

/*
 * 聚合歌曲搜索。
 * opts.kgPages 控制首次请求酷狗翻多少页（默认 1 页），用来一次性拿到更多结果。
 * 返回 { items, errors, totals, pageInfo }：
 *   totals.kg  酷狗接口报告的总命中数（用于「加载更多」判断是否还有）
 *   totals.*   各源本次拿到的条数
 *   pageInfo   各源分页游标与 hasMore：
 *     kgPages / txPage / wyPage / mgPage（已加载页数）
 *     audiusOffset（已加载条数，即下次 offset）
 *     txHasMore / wyHasMore / mgHasMore / audiusHasMore
 */
export async function aggregateSearch(query, keys = ENABLED_KEYS, opts = {}) {
  const kgPages = Math.max(1, Math.min(opts.kgPages || 1, KG_MAX_PAGE));
  const items = [];
  const errors = [];
  const totals = {};
  const pageInfo = {};

  const report = (key, result, error) => {
    if (result) {
      if (result.total !== undefined) totals[key] = result.total;
      if (result.info) Object.assign(pageInfo, result.info);
      if (result.items?.length) items.push(...result.items);
      if (result.errors?.length) result.errors.forEach((e) => errors.push(e));
    }
    if (error) errors.push(error);
    if (typeof opts.onSource === 'function') {
      try {
        opts.onSource({
          key,
          items: result?.items || [],
          total: result?.total ?? 0,
          info: result?.info || null,
          error,
          errors: result?.errors || [],
        });
      } catch { /* 展示回调异常不影响其他来源 */ }
    }
  };

  const runners = {
    kg: async () => {
      const r = await searchKgMore(query, 1, kgPages);
      // 只把「从第 1 页起连续成功的页数」记为已加载：
      // 失败页之后下次从断点续拉，避免失败页结果被永久跳过
      const failedPages = new Set((r.errors || []).map((e) => e.page));
      let ok = 0;
      for (let p = 1; p <= kgPages; p++) {
        if (failedPages.has(p)) break;
        ok++;
      }
      return {
        items: r.items,
        total: r.total,
        info: { kgPages: ok },
        errors: (r.errors || []).map((e) => ({ source: 'kg', message: e.message })),
      };
    },
    tx: async () => {
      const r = await searchTxPage(query, 1);
      return {
        items: r.items,
        total: r.items.length,
        info: { txPage: 1, txHasMore: r.hasMore, txBackend: r.backend || 'vkeys', txFallback: !!r.fallback },
      };
    },
    wy: async () => {
      const r = await searchWyPage(query, 1);
      return {
        items: r.items,
        total: r.items.length,
        info: { wyPage: 1, wyHasMore: r.hasMore },
      };
    },
    audius: async () => {
      const r = await searchAudiusPage(query, 0);
      return {
        items: r.items,
        total: r.items.length,
        info: { audiusOffset: r.items.length, audiusHasMore: r.hasMore },
      };
    },
    mg: async () => {
      const rows = await searchMg(query);
      return {
        items: rows,
        total: rows.length,
        info: { mgPage: 1, mgHasMore: rows.length > 0 },
      };
    },
  };

  await Promise.all(keys.map(async (key) => {
    let result = null;
    let error = null;
    try {
      const runner = runners[key] || (SEARCHERS[key]
        ? async () => {
          const rows = await SEARCHERS[key](query);
          return { items: rows, total: rows.length };
        }
        : null);
      if (!runner) return;
      result = await runner();
    } catch (err) {
      error = { source: key, message: err?.message || String(err) };
    }
    report(key, result, error);
  }));

  const seen = new Set();
  const unique = [];
  for (const it of items) {
    if (!it.key || seen.has(it.key)) continue;
    seen.add(it.key);
    unique.push(it);
  }
  return { items: unique, errors, totals, pageInfo };
}
