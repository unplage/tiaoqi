/*
 * 歌词获取（零后端）
 * 实测可用：
 *  - QQ：  vkeys /v2/music/tencent/lyric?mid=...（CORS 回显 Origin）
 *  - 网易：vkeys /v2/music/netease/lyric?id=...（CORS 回显 Origin）
 *  - 酷狗 / 咪咕：无稳定 CORS 歌词接口，回退到「按歌名+歌手匹配 QQ 歌词」
 * 返回的 trans 为翻译歌词（可能为空）。
 */

export const lyricCache = new Map();

/* 歌词持久化：离线/刷新后仍可用（localStorage，按写入时间保留最近 100 条） */
const LS_LYRICS = 'lxpwa.lyrics.v1';
const LYRICS_PERSIST_MAX = 100;

function persistAllLyrics() {
  try {
    const entries = Array.from(lyricCache.entries())
      .map(([k, v]) => [k, { lrc: v.lrc, trans: v.trans || '', via: v.via || '', at: v.at || 0 }])
      .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
      .slice(0, LYRICS_PERSIST_MAX);
    const obj = {};
    for (const [k, v] of entries) obj[k] = v;
    localStorage.setItem(LS_LYRICS, JSON.stringify(obj));
  } catch { /* 配额不足时放弃持久化，内存缓存仍可用 */ }
}

function hydrateLyricCache() {
  try {
    const raw = localStorage.getItem(LS_LYRICS);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v.lrc === 'string' && v.lrc) {
        lyricCache.set(k, { lrc: v.lrc, trans: v.trans || '', via: v.via || '', at: v.at || 0 });
      }
    }
  } catch { /* ignore */ }
}
hydrateLyricCache();

/** 写入歌词缓存并持久化（超限时淘汰最旧） */
export function setLyric(key, val) {
  const rec = { lrc: val.lrc || '', trans: val.trans || '', via: val.via || '', at: Date.now() };
  lyricCache.set(key, rec);
  if (lyricCache.size > LYRICS_PERSIST_MAX) {
    let oldestKey = null;
    let oldestAt = Infinity;
    for (const [k, v] of lyricCache) {
      const at = v.at || 0;
      if (at < oldestAt) { oldestAt = at; oldestKey = k; }
    }
    if (oldestKey) lyricCache.delete(oldestKey);
  }
  persistAllLyrics();
}

function timeoutSignal(ms) {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
  } catch { /* fall through */ }
  try {
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  } catch {
    return undefined;
  }
}

async function fetchJson(url, ms = 12000) {
  const res = await fetch(url, { credentials: 'omit', signal: timeoutSignal(ms) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

const normName = (s) => String(s || '')
  .toLowerCase()
  .replace(/\(.*?\)|（.*?）|\[.*?\]|【.*?】/g, '')
  .replace(/[\s\-—_/·.,，。!！?？'"]/g, '');

/** 解析 LRC，返回按时间排序的 [{time, text}] */
export function parseLrc(text) {
  if (!text) return [];
  const out = [];
  const re = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  for (const raw of String(text).split(/\r?\n/)) {
    const stamps = [];
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(raw))) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      let frac = 0;
      if (m[3]) frac = parseInt((m[3] + '000').slice(0, 3), 10) / 1000;
      stamps.push(min * 60 + sec + frac);
    }
    if (!stamps.length) continue;
    const content = raw.replace(/\[[^\]]*\]/g, '').trim();
    if (!content) continue;
    for (const t of stamps) out.push({ time: t, text: content });
  }
  out.sort((a, b) => a.time - b.time);
  const seen = new Set();
  return out.filter((l) => {
    const k = l.time.toFixed(3) + '|' + l.text;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** 把翻译歌词按时间对齐到主歌词 */
export function alignTranslation(lines, transText) {
  const tLines = parseLrc(transText);
  const map = new Map();
  for (const t of tLines) map.set(Math.round(t.time * 10), t.text);
  return lines.map((l) => {
    const key = Math.round(l.time * 10);
    if (map.has(key)) return map.get(key);
    for (const d of [1, -1, 2, -2, 3, -3, 4, -4]) {
      if (map.has(key + d)) return map.get(key + d);
    }
    return '';
  });
}

async function qqLyricByMid(mid) {
  const d = await fetchJson('https://api.vkeys.cn/v2/music/tencent/lyric?mid=' + encodeURIComponent(mid));
  if (d?.code !== 200 || !d.data?.lrc) throw new Error(d?.message || 'QQ 歌词为空');
  return { lrc: d.data.lrc, trans: d.data.trans || '', via: 'QQ 歌词' };
}

async function neteaseLyricById(id) {
  const d = await fetchJson('https://api.vkeys.cn/v2/music/netease/lyric?id=' + encodeURIComponent(id));
  if (d?.code !== 200 || !d.data?.lrc) throw new Error(d?.message || '网易歌词为空');
  return { lrc: d.data.lrc, trans: d.data.trans || '', via: '网易歌词' };
}

async function findQqMid(name, singer) {
  const word = [name, singer].filter(Boolean).join(' ');
  const d = await fetchJson('https://api.vkeys.cn/v2/music/tencent?word=' + encodeURIComponent(word) + '&num=10');
  const rows = d?.data || [];
  if (!rows.length) return '';
  const target = normName(name);
  const sTarget = normName(singer);
  const exact = rows.find((r) => normName(r.song) === target &&
    (!sTarget || normName(r.singer).includes(sTarget) || sTarget.includes(normName(r.singer))));
  const sameName = rows.find((r) => normName(r.song) === target);
  const fuzzy = rows.find((r) => {
    const n = normName(r.song);
    return n && target && (n.includes(target) || target.includes(n));
  });
  return (exact || sameName || fuzzy || rows[0]).mid || '';
}

async function qqLyricByName(name, singer) {
  const mid = await findQqMid(name, singer);
  if (!mid) throw new Error('未匹配到歌词');
  return qqLyricByMid(mid);
}

/* ------------------------------ LRCLIB（同步歌词，CORS*，免 Key） ------------------------------ */
const LRCLIB_API = 'https://lrclib.net/api';

function lrclibPick(item, rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const dur = Number(item.duration) || 0;
  const name = normName(item.name);
  const singer = normName(item.singer);
  const scored = rows.map((r) => {
    let s = 0;
    const rn = normName(r.trackName);
    const rs = normName(r.artistName);
    if (rn && name && rn === name) s += 100;
    else if (rn && name && (rn.includes(name) || name.includes(rn))) s += 50;
    if (rs && singer && (rs.includes(singer) || singer.includes(rs))) s += 40;
    // 时长越接近分越高（LRCLIB duration 为秒）
    const rd = Number(r.duration) || 0;
    if (dur > 0 && rd > 0) {
      const diff = Math.abs(rd - dur);
      if (diff <= 3) s += 60;
      else if (diff <= 8) s += 25;
      else s -= 30;
    }
    if (!r.syncedLyrics) s -= 50;
    return { r, s };
  }).sort((a, b) => b.s - a.s);
  const best = scored[0];
  return best && best.s >= 80 ? best.r : null;
}

async function lrclibGet(item) {
  const params = new URLSearchParams();
  if (item.name) params.set('track_name', item.name);
  if (item.singer) params.set('artist_name', item.singer);
  if (item.album) params.set('album_name', item.album);
  if ([...params.keys()].length < 2) throw new Error('LRCLIB 参数不足');
  const d = await fetchJson(LRCLIB_API + '/get?' + params.toString());
  if (d?.syncedLyrics && lrclibPick(item, [d])) return d;
  if (d?.plainLyrics && lrclibPick(item, [d])) return d;
  throw new Error('LRCLIB get 无匹配');
}

async function lrclibSearch(item) {
  const q = [item.name, item.singer].filter(Boolean).join(' ');
  if (!q) throw new Error('LRCLIB 搜索词为空');
  const rows = await fetchJson(LRCLIB_API + '/search?q=' + encodeURIComponent(q));
  const hit = lrclibPick(item, rows);
  if (!hit) throw new Error('LRCLIB 搜索无匹配');
  return hit;
}

async function lrclibLyric(item) {
  let hit = null;
  try { hit = await lrclibGet(item); } catch { /* 回落搜索 */ }
  if (!hit) hit = await lrclibSearch(item);
  const lrc = hit.syncedLyrics || hit.plainLyrics || '';
  if (!lrc.trim()) throw new Error('LRCLIB 歌词为空');
  return { lrc, trans: '', via: 'LRCLIB' };
}

/**
 * 获取歌词：优先平台原生，失败后按歌名匹配 QQ 歌词兜底
 * @returns {Promise<{lrc:string, trans:string, via:string}>}
 */
export async function fetchLyrics(item) {
  if (!item) throw new Error('没有正在播放的歌曲');
  const cacheKey = item.key || [item.source, item.id, item.name].join('|');
  if (lyricCache.has(cacheKey)) return lyricCache.get(cacheKey);

  const jobs = [];
  // LRCLIB 同步歌词优先（免 Key、CORS 友好），失败自动回落平台链
  jobs.push(() => lrclibLyric(item));
  if (item.source === 'tx' && (item.mid || item.songmid)) {
    jobs.push(() => qqLyricByMid(item.mid || item.songmid));
  }
  if (item.source === 'wy' && item.id) {
    jobs.push(() => neteaseLyricById(item.id));
  }
  jobs.push(() => qqLyricByName(item.name, item.singer));

  let lastErr = null;
  let plain = null;
  for (const job of jobs) {
    try {
      const got = await job();
      if (!got || !got.lrc) continue;
      if (parseLrc(got.lrc).length) {
        setLyric(cacheKey, got);
        return got;
      }
      if (got.lrc.trim()) plain = got; // 无时间轴，先留着
    } catch (e) {
      lastErr = e;
    }
  }
  if (plain) {
    setLyric(cacheKey, plain);
    return plain;
  }
  throw lastErr || new Error('暂无歌词');
}
