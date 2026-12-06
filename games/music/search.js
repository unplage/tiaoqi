/*
 * 搜索适配器（零后端）
 * - kg: 酷狗 JSONP（https，可在 HTTPS 页面使用）
 * - tx: vkeys QQ（CORS）
 * - wy: vkeys 网易（CORS）
 * - mg: oiapi 咪咕（CORS，按歌名直出，通常只有 1 条）
 * - kw: 酷我搜索接口是 http，HTTPS 页面会被混合内容拦截，默认禁用
 */

export const PLATFORMS = {
  kg: { key: 'kg', name: '酷狗', short: 'KG', color: '#4f8cff', enabled: true, note: 'JSONP 搜索' },
  tx: { key: 'tx', name: 'QQ音乐', short: 'TX', color: '#31c27c', enabled: true, note: 'vkeys CORS' },
  wy: { key: 'wy', name: '网易云', short: 'WY', color: '#ff4d6d', enabled: true, note: 'vkeys CORS' },
  mg: { key: 'mg', name: '咪咕', short: 'MG', color: '#ff8a3d', enabled: true, note: 'oiapi 直出' },
  kw: { key: 'kw', name: '酷我', short: 'KW', color: '#f5b301', enabled: false, note: 'HTTP 接口，HTTPS 下不可用' },
};

export const ENABLED_KEYS = Object.keys(PLATFORMS).filter((k) => PLATFORMS[k].enabled);

/* ------------------------------ JSONP ------------------------------ */
export function jsonp(url, cbParam = 'callback', timeout = 10000) {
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

/* ------------------------------ 工具 ------------------------------ */
function timeoutSignal(ms) {
  try { return AbortSignal.timeout(ms); } catch { return undefined; }
}

async function fetchJson(url, ms = 12000) {
  const res = await fetch(url, { signal: timeoutSignal(ms), credentials: 'omit' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export function normalizeCover(url) {
  if (typeof url !== 'string' || !url) return '';
  let u = url.trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7);
  return u;
}

function parseInterval(text) {
  if (!text) return 0;
  const m = String(text).match(/(?:(\d+)\s*分)?\s*(?:(\d+)\s*秒)?/);
  if (!m) return 0;
  const min = parseInt(m[1] || '0', 10);
  const sec = parseInt(m[2] || '0', 10);
  return min * 60 + sec;
}

const MAX_PER_SOURCE = 24;

/* ------------------------------ 酷狗 ------------------------------ */
async function searchKg(query) {
  const url =
    'https://mobiles.kugou.com/api/v3/search/song?format=jsonp&keyword=' +
    encodeURIComponent(query) +
    '&page=1&pagesize=' + MAX_PER_SOURCE + '&showtype=1';
  const data = await jsonp(url);
  const info = data?.data?.info || [];
  return info.map((x) => {
    const hash = x.hash || x.sqhash || x['320hash'] || '';
    return {
      key: 'kg:' + hash,
      source: 'kg',
      id: hash,
      songmid: hash,
      hash,
      name: x.songname || x.filename || '',
      singer: x.singername || '',
      album: x.album_name || '',
      cover: '',
      duration: Number(x.duration) || 0,
      raw: x,
    };
  }).filter((x) => x.id && x.name);
}

/* ------------------------------ QQ ------------------------------ */
async function searchTx(query) {
  const data = await fetchJson('https://api.vkeys.cn/v2/music/tencent?word=' + encodeURIComponent(query) + '&num=' + MAX_PER_SOURCE);
  const rows = data?.data || [];
  return rows.map((x) => ({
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
  })).filter((x) => x.id && x.name);
}

/* ------------------------------ 网易 ------------------------------ */
async function searchWy(query) {
  const data = await fetchJson('https://api.vkeys.cn/v2/music/netease?word=' + encodeURIComponent(query) + '&num=' + MAX_PER_SOURCE);
  const rows = data?.data || [];
  return rows.map((x) => ({
    key: 'wy:' + (x.id || ''),
    source: 'wy',
    id: String(x.id || ''),
    songmid: String(x.id || ''),
    name: x.song || x.name || '',
    singer: x.singer || '',
    album: x.album || '',
    cover: normalizeCover(x.cover),
    duration: 0,
    raw: x,
  })).filter((x) => x.id && x.name);
}

/* ------------------------------ 咪咕 ------------------------------ */
const MG_BR = { '128k': 'PQ', '320k': 'HQ', flac: 'SQ', hires: 'SQ' };
export async function fetchMiguByKeyword(keyword, quality = '128k') {
  const br = MG_BR[quality] || 'PQ';
  const data = await fetchJson('https://oiapi.net/api/MiGu_Music?msg=' + encodeURIComponent(keyword) + '&br=' + br + '&n=1');
  if (data?.code !== 1 || !data.data) throw new Error(data?.message || '咪咕无结果');
  return data.data;
}

async function searchMg(query) {
  const d = await fetchMiguByKeyword(query, '128k');
  const direct = typeof d.url === 'string' && /^https?:\/\//i.test(d.url) ? normalizeCover(d.url) : '';
  const id = String(d.copyrightId || d.contentId || 'mg_' + query);
  return [{
    key: 'mg:' + id,
    source: 'mg',
    id,
    songmid: id,
    name: d.song || query,
    singer: d.singer || '',
    album: '',
    cover: normalizeCover(d.picture || d.cover || ''),
    duration: 0,
    directUrl: direct,
    raw: d,
  }];
}

/* ------------------------------ 歌单（酷狗 JSONP） ------------------------------ */
const PLAYLIST_SEARCH_LIMIT = 18;

function kgPlaylistCover(x) {
  let url = x.imgurl
    || x.trans_param?.skin?.background_info?.image_info?.image_url
    || x.trans_param?.skin?.thumbnail
    || '';
  if (typeof url === 'string') url = url.replace('{size}', '480');
  return normalizeCover(url);
}

async function searchKgPlaylists(query) {
  const url =
    'https://mobiles.kugou.com/api/v3/search/special?format=jsonp&keyword=' +
    encodeURIComponent(query) +
    '&page=1&pagesize=' + PLAYLIST_SEARCH_LIMIT;
  const data = await jsonp(url);
  const info = data?.data?.info || [];
  return info.map((x) => ({
    kind: 'public',
    key: 'kgpl:' + x.specialid,
    source: 'kg',
    id: String(x.specialid || ''),
    name: x.specialname || x.contain || '',
    cover: kgPlaylistCover(x),
    creator: x.nickname || '',
    trackCount: Number(x.songcount) || 0,
    playCount: Number(x.playcount) || 0,
    description: x.intro || '',
    raw: x,
  })).filter((x) => x.id && x.name);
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
  const hash = x.hash || x.sqhash || x['320hash'] || '';
  if (!hash) return null;
  const { singer, name } = parseKgFilename(x);
  return {
    key: 'kg:' + hash,
    source: 'kg',
    id: hash,
    songmid: hash,
    hash,
    name: name || '未知歌曲',
    singer,
    album: '',
    cover: playlist?.cover || '',
    duration: Number(x.duration) || 0,
    raw: x,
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
    const data = await jsonp(url);
    const info = data?.data?.info || [];
    total = Number(data?.data?.total) || all.length + info.length;
    all.push(...info);
    if (!info.length || info.length < 200) break;
    page++;
  }
  return all.map((x) => normalizeKgPlaylistSong(x, playlist)).filter(Boolean);
}

export async function searchPlaylists(query) {
  return searchKgPlaylists(query);
}

export async function fetchPlaylistSongs(playlist) {
  if (!playlist) throw new Error('歌单为空');
  if (playlist.source === 'kg' || playlist.kind === 'public') return fetchKgPlaylistSongs(playlist);
  throw new Error('暂不支持该歌单来源');
}

/* ------------------------------ 聚合 ------------------------------ */
const SEARCHERS = { kg: searchKg, tx: searchTx, wy: searchWy, mg: searchMg };

export async function aggregateSearch(query, keys = ENABLED_KEYS) {
  const items = [];
  const errors = [];
  await Promise.all(keys.map(async (key) => {
    const fn = SEARCHERS[key];
    if (!fn) return;
    try {
      const rows = await fn(query);
      items.push(...rows);
    } catch (err) {
      errors.push({ source: key, message: err?.message || String(err) });
    }
  }));
  return { items, errors };
}
