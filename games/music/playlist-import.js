/*
 * 歌单清单解析（CSV / M3U / M3U8 / TXT / 分享链接文本）
 * 纯逻辑模块：不依赖 DOM，浏览器与 Node 均可直接测试。
 */

const HEADER_ALIAS = {
  title: ['歌名', '歌曲', '曲名', '标题', '歌曲名', 'title', 'name', 'song'],
  artist: ['歌手', '艺术家', '演唱者', '歌手名', 'artist', 'artists', 'singer'],
  album: ['专辑', '专辑名', 'album'],
  duration: ['时长', '时长(秒)', '时长（秒）', '秒', 'duration', 'duration(s)', 'time'],
  playlist: ['歌单', '歌单名', 'playlist'],
};
const PLATFORM_ALIAS = {
  netease: ['网易云', '网易', 'netease', '网易云音乐'],
  qq: ['qq', 'qq音乐', 'qqmusic', 'tencent'],
  kugou: ['酷狗', 'kugou'],
  kuwo: ['酷我', 'kuwo'],
};

function headerField(h) {
  const x = String(h || '').trim().toLowerCase().replace(/[\s\ufeff]/g, '');
  for (const [field, names] of Object.entries(HEADER_ALIAS)) {
    if (names.includes(x)) return field;
  }
  return '';
}

export function normPlatform(raw) {
  const s = String(raw || '').trim().toLowerCase();
  for (const [id, names] of Object.entries(PLATFORM_ALIAS)) {
    if (names.includes(s)) return id;
  }
  return '';
}

export function stripFence(text) {
  let t = String(text || '').trim();
  const m = /^```[a-zA-Z0-9_-]*\s*\n([\s\S]*?)\n?```$/.exec(t);
  return m ? m[1].trim() : t;
}

/** 读取文本文件字节：UTF-8（含 BOM）优先，非法 UTF-8 回退 GB18030 */
export function decodeTextBytes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes || ''));
  let off = 0;
  if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) off = 3;
  const body = u8.subarray(off);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(body);
  } catch {
    try { return new TextDecoder('gb18030').decode(body); } catch { return new TextDecoder().decode(body); }
  }
}

export function detectDelimiter(line) {
  let comma = 0, semi = 0, tab = 0;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') quoted = !quoted;
    else if (!quoted) {
      if (ch === ',') comma++;
      else if (ch === ';') semi++;
      else if (ch === '\t') tab++;
    }
  }
  if (tab > comma && tab > semi) return '\t';
  if (semi > comma) return ';';
  return ',';
}

export function parseCsvLine(line, delim = ',') {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; }
        else quoted = false;
      } else cur += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delim) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function splitLines(text) {
  return String(text || '').replace(/\r\n?/g, '\n').split('\n');
}

function durationText(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d+(?:\.\d+)?$/.test(s)) return String(Math.round(Number(s)));
  const m = /^(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?$/.exec(s);
  if (!m) return '';
  return String(Math.round(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0)));
}

export function parseCsv(text) {
  const t = stripFence(text);
  const lines = splitLines(t).filter((l) => l.trim());
  if (!lines.length) return [];
  const delim = detectDelimiter(lines[0]);
  const table = lines.map((l) => parseCsvLine(l, delim));
  let headers = null;
  if (table[0].filter((c) => headerField(c)).length >= 1) {
    headers = table.shift().map(headerField);
  } else {
    headers = ['title', 'artist', 'album', 'duration', 'playlist'];
  }
  const out = [];
  for (const cells of table) {
    const row = { title: '', artist: '', album: '', duration: '', playlist: '' };
    for (let i = 0; i < cells.length; i++) {
      const field = headers[i];
      if (!field) continue;
      if (field === 'duration') row.duration = durationText(cells[i]);
      else row[field] = cells[i];
    }
    if (row.title) out.push(row);
  }
  return out;
}

export function parseM3u(text) {
  const lines = splitLines(stripFence(text));
  const out = [];
  let pending = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const body = line.slice(8);
      const comma = body.indexOf(',');
      let dur = '';
      let name = body;
      if (comma >= 0) {
        dur = durationText(body.slice(0, comma));
        name = body.slice(comma + 1).trim();
      }
      let title = name;
      let artist = '';
      const sep = name.indexOf(' - ');
      if (sep > 0) {
        const a = name.slice(0, sep).trim();
        const b = name.slice(sep + 3).trim();
        if (b) { artist = a; title = b; } else { title = a; }
      }
      pending = { title, artist, album: '', duration: dur, playlist: '' };
      continue;
    }
    if (line.startsWith('#')) continue;
    if (pending) { out.push(pending); pending = null; }
    else {
      const sep = line.lastIndexOf(' - ');
      if (sep > 0) out.push({ title: line.slice(sep + 3).trim(), artist: line.slice(0, sep).trim(), album: '', duration: '', playlist: '' });
      else out.push({ title: line.replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, ''), artist: '', album: '', duration: '', playlist: '' });
    }
  }
  if (pending) out.push(pending);
  return out.filter((r) => r.title);
}

export function parsePlainList(text) {
  const out = [];
  for (const raw of splitLines(stripFence(text))) {
    const line = raw.trim().replace(/^(?:\d+[.、)）](?!\d)\s*|\(\d+\)\s*|（\d+）\s*)/, '');
    if (!line || line.startsWith('#')) continue;
    const sep = line.includes(' - ') ? ' - ' : (line.includes('\t') ? '\t' : '');
    if (sep) {
      const parts = line.split(sep);
      const a = parts.shift().trim();
      const b = parts.join(sep).trim();
      if (a && b) {
        // 按「歌名 - 歌手」解析
        out.push({ title: a, artist: b, album: '', duration: '', playlist: '' });
        continue;
      }
    }
    out.push({ title: line, artist: '', album: '', duration: '', playlist: '' });
  }
  return out;
}

export function parsePlaylistText(text, filename = '') {
  const raw = stripFence(text);
  if (!raw.trim()) return [];
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.csv') || (raw.split('\n')[0] || '').split(/[,\t;]/).some((c) => headerField(c))) {
    const rows = parseCsv(raw);
    if (rows.length) return rows;
  }
  if (lower.endsWith('.m3u') || lower.endsWith('.m3u8') || /^#EXTM3U/m.test(raw)) {
    const rows = parseM3u(raw);
    if (rows.length) return rows;
  }
  return parsePlainList(raw);
}

export function extractUrls(text) {
  const out = [];
  const re = /https?:\/\/[^\s<>"'）)，。；;]+/gi;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const u = m[0].replace(/[.,;!?]+$/, '');
    if (!out.includes(u)) out.push(u);
  }
  return out;
}

function queryParam(url, key) {
  try {
    const u = new URL(url);
    let v = u.searchParams.get(key) || '';
    if (!v && u.hash) {
      const q = u.hash.indexOf('?');
      if (q >= 0) v = new URLSearchParams(u.hash.slice(q + 1)).get(key) || '';
    }
    return v;
  } catch {
    const m = new RegExp('[?&]' + key + '=([^&#]+)').exec(String(url || ''));
    return m ? decodeURIComponent(m[1]) : '';
  }
}

function pathId(url, marker) {
  const k = String(url || '').indexOf(marker);
  if (k < 0) return '';
  const rest = String(url).slice(k + marker.length);
  const m = /^\d+/.exec(rest);
  return m ? m[0] : '';
}

/** 识别分享文案中的公开歌单链接，返回 [{platform,id,url}] */
export function identifyPlaylistLinks(text) {
  const out = [];
  for (const url of extractUrls(text)) {
    const low = url.toLowerCase();
    let platform = '';
    let id = '';
    if (/music\.163\.com|163cn\.tv/.test(low)) {
      platform = 'netease';
      id = queryParam(url, 'id') || pathId(url, '/playlist/');
    } else if (/y\.qq\.com|qq\.com/.test(low)) {
      platform = 'qq';
      id = pathId(url, '/playlist/') || queryParam(url, 'disstid') || (low.includes('taoge.html') ? queryParam(url, 'id') : '');
    } else if (/kugou\.com/.test(low)) {
      platform = 'kugou';
      id = pathId(url, '/special/single/') || pathId(url, '/plist/list/') || queryParam(url, 'specialid');
    } else if (/kuwo\.cn/.test(low)) {
      platform = 'kuwo';
      id = pathId(url, '/playlist_detail/') || queryParam(url, 'pid');
    }
    if (platform && id) out.push({ platform, id, url });
  }
  return out;
}

export function dedupeRows(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows || []) {
    const key = (r.title || '').trim().toLowerCase() + '|' + (r.artist || '').trim().toLowerCase();
    if (!r.title || seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

const EXPORT_SONG_FIELDS = [
  'key', 'source', 'id', 'mid', 'songmid', 'hash',
  'name', 'singer', 'album', 'duration', 'cover',
];

export function exportPlaylistsJson(playlists, exportedAt = Date.now()) {
  const list = (playlists || []).filter((p) => p && p.name).map((p) => ({
    name: String(p.name).slice(0, 40),
    description: String(p.description || ''),
    songs: (p.songs || []).map((s) => {
      const out = {};
      for (const f of EXPORT_SONG_FIELDS) if (s && s[f] !== undefined && s[f] !== '') out[f] = s[f];
      return out;
    }).filter((s) => s.key && s.source && s.name),
  }));
  return JSON.stringify({
    format: 'lumen-playlist',
    version: 1,
    exportedAt,
    playlists: list,
  }, null, 2);
}

/** 解析 Lumen 导出的歌单 JSON；不是该格式返回 null */
export function parsePlaylistJson(text) {
  const raw = stripFence(text).trim();
  if (!raw || (raw[0] !== '{' && raw[0] !== '[')) return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  let list = [];
  if (Array.isArray(data)) {
    if (data.some((x) => x && typeof x === 'object' && Array.isArray(x.songs))) list = data;
    else list = [{ name: '', songs: data }];
  } else if (data && data.format === 'lumen-playlist' && Array.isArray(data.playlists)) {
    list = data.playlists;
  } else if (data && data.playlist && Array.isArray(data.playlist.songs)) {
    list = [data.playlist];
  } else if (data && Array.isArray(data.songs)) {
    list = [data];
  } else {
    return null;
  }
  const playlists = [];
  for (const pl of list) {
    if (!pl || typeof pl !== 'object' || !Array.isArray(pl.songs)) continue;
    const rows = [];
    for (const s of pl.songs) {
      if (!s || typeof s !== 'object') continue;
      if (!s.key || !s.source || !s.name) continue;
      rows.push({
        title: String(s.name),
        artist: String(s.singer || ''),
        album: String(s.album || ''),
        duration: s.duration || '',
        _pre: s,
      });
    }
    playlists.push({
      name: String(pl.name || '').slice(0, 40),
      description: String(pl.description || ''),
      rows,
    });
  }
  return playlists.length ? playlists : null;
}
