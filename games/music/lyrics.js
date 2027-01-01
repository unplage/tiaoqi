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

function lyricTime(min, sec, frac) {
  let f = 0;
  if (frac) f = parseInt((frac + '000').slice(0, 3), 10) / 1000;
  return parseInt(min, 10) * 60 + parseInt(sec, 10) + f;
}

function parseTimeTag(tag) {
  const m = /^(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?$/.exec(String(tag || '').trim());
  if (!m) return null;
  return lyricTime(m[1], m[2], m[3]);
}

function parseLeadingTimeTags(raw) {
  const stamps = [];
  let i = 0;
  while (raw[i] === '[') {
    const close = raw.indexOf(']', i + 1);
    if (close < 0) break;
    const t = parseTimeTag(raw.slice(i + 1, close));
    if (t === null) break;
    stamps.push(t);
    i = close + 1;
  }
  return { stamps, rest: raw.slice(i) };
}

function parseKuwoScale(raw) {
  const m = /\[kuwo:([0-7]+)\]/i.exec(String(raw || ''));
  if (!m) return { a: 1, b: 1 };
  const v = parseInt(m[1], 8);
  if (!Number.isFinite(v) || v <= 0) return { a: 1, b: 1 };
  let a = Math.floor(v / 10);
  let b = v % 10;
  if (!a || !b) { a = 1; b = 1; }
  return { a, b };
}

function parseWordTag(tag, scale) {
  const s = String(tag || '').trim();
  if (!s) return null;
  const tm = /^(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?(?:\s*,\s*\S+)?$/.exec(s);
  if (tm) return { time: lyricTime(tm[1], tm[2], tm[3]), dur: null };
  const nm = /^(-?\d+)\s*,\s*(-?\d+)$/.exec(s);
  if (!nm) return null;
  const x = Number(nm[1]);
  const y = Number(nm[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const a = scale?.a || 1;
  const b = scale?.b || 1;
  return {
    time: Math.abs(x + y) / (a * 2) / 1000,
    dur: Math.abs(x - y) / (b * 2) / 1000,
  };
}

function parseWordTimings(content, scale) {
  const tags = [];
  let search = 0;
  while (search < content.length) {
    const open = content.indexOf('<', search);
    if (open < 0) break;
    const close = content.indexOf('>', open + 1);
    if (close < 0) break;
    const parsed = parseWordTag(content.slice(open + 1, close), scale);
    if (parsed) tags.push({ start: open, end: close + 1, time: parsed.time, dur: parsed.dur });
    search = close + 1;
  }
  if (!tags.length) return { text: content, words: [] };
  const prefix = content.slice(0, tags[0].start);
  const rawWords = tags.map((tag, i) => {
    const text = content.slice(tag.end, i + 1 < tags.length ? tags[i + 1].start : content.length);
    let end = tag.time;
    if (tag.dur !== null) end = tag.time + tag.dur;
    else if (i + 1 < tags.length) end = tags[i + 1].time;
    return { time: tag.time, end, text };
  }).filter((w) => w.text.trim());
  if (rawWords.length && prefix.trim()) rawWords[0].text = prefix + rawWords[0].text;
  const words = rawWords.map((w) => ({ time: w.time, end: w.end, text: w.text }));
  const text = (words.length ? words.map((w) => w.text).join('') : prefix).trim();
  return { text, words };
}

function fixWordTimings(lines) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const words = line.words;
    if (!words?.length) continue;
    let next = null;
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].words?.length) { next = lines[j]; break; }
    }
    let dur = (next ? next.time : line.time + 30) - line.time;
    if (!(dur >= 0.3)) dur = 0.3;
    let mx = -Infinity;
    for (const w of words) {
      if (w.time < mx) w.time = mx;
      else mx = w.time;
    }
    const first = words[0].time;
    const last = words[words.length - 1].time;
    const span = Math.max(0, last - first);
    const limFirst = Math.max(2, dur * 1.3 + 0.8);
    const limSpan = Math.max(1.5, dur * 1.6 + 1);
    const isAbs = first >= line.time - 1 && first <= line.time + limFirst && span <= limSpan;
    const isRel = first >= -0.05 && first <= limFirst && span <= limSpan;
    if (!isAbs && isRel) {
      for (const w of words) {
        w.time += line.time;
        if (Number.isFinite(w.end)) w.end += line.time;
      }
    } else if (!isAbs) {
      delete line.words;
      continue;
    }
    for (let k = 0; k < words.length; k++) {
      const w = words[k];
      const nextTime = k + 1 < words.length ? words[k + 1].time : line.time + dur;
      if (!Number.isFinite(w.end) || w.end < w.time) w.end = Math.max(w.time, nextTime);
    }
  }
}

/** 解析 LRC（兼容增强 LRC 的 <mm:ss.xx> 与酷我 <x,y> 逐字时间轴），返回按时间排序的 [{time, text, words?}] */
export function parseLrc(text) {
  if (!text) return [];
  const source = String(text);
  const scale = parseKuwoScale(source);
  const out = [];
  for (const raw of source.split(/\r?\n/)) {
    const { stamps, rest } = parseLeadingTimeTags(raw);
    if (!stamps.length) continue;
    if (!rest.trim()) continue;
    const markerAtStart = /^<0\s*,\s*0\s*>/.test(rest.trimStart());
    const cleaned = rest.replace(/<0\s*,\s*0\s*>/g, '');
    if (!cleaned.trim()) continue;
    const parsed = parseWordTimings(cleaned, scale);
    const lineText = parsed.text.trim();
    if (!lineText) continue;
    if (markerAtStart && out.length) {
      const last = out[out.length - 1];
      last.text = (last.text + ' ' + lineText).trim();
      delete last.words;
      continue;
    }
    const firstStamp = stamps[0];
    const rawWords = parsed.words;
    const absoluteWords = rawWords.length > 0 && rawWords[0].time >= firstStamp - 1;
    for (const t of stamps) {
      const shift = absoluteWords ? t - firstStamp : 0;
      const line = { time: t, text: lineText };
      if (rawWords.length > 1) {
        line.words = rawWords.map((w) => ({
          time: w.time + shift,
          end: w.end + shift,
          text: w.text,
        }));
      }
      out.push(line);
    }
  }
  out.sort((a, b) => a.time - b.time);
  const seen = new Set();
  const deduped = out.filter((l) => {
    const k = l.time.toFixed(3) + '|' + l.text;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  fixWordTimings(deduped);
  return deduped;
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
