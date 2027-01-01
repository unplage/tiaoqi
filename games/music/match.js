/*
 * 歌曲匹配 / 去重纯逻辑（不依赖 DOM / 网络，可在 Node 中直接测试）
 * 借鉴 LenoMusic match_score / dedupe 的核心口径：
 * 歌名归一化、版本标记、歌手分词、二元组相似度、时长校正与打分分档。
 */

const VERSION_KEYWORDS = [
  'live', '现场', '伴奏', 'instrumental', 'inst', 'remix', 'dj', 'cover', '翻唱',
  'demo', 'acoustic', 'karaoke', 'ktv', 'remaster', 'explicit', 'clean', 'radio',
  'extended', 'unplugged', 'piano', 'tv size', 'solo', '加速', '降速', '升调',
  '降调', '慢摇', '纯音乐', 'feat', 'ft.', 'feat.', '版',
];

const BRACKET_PAIRS = { '(': ')', '（': '）', '[': ']', '【': '】' };

export function normalizeText(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s\-–—_·.,，。!！?？'"‘’“”()（）\[\]【】{}<>《》]/g, '');
}

function asciiAlnum(ch) {
  return /[a-z0-9]/.test(ch);
}

function keywordHit(low, kw) {
  if (!kw) return false;
  if (/[^\x00-\x7f]/.test(kw)) return low.includes(kw);
  let from = 0;
  while (from <= low.length - kw.length) {
    const i = low.indexOf(kw, from);
    if (i < 0) return false;
    const left = i === 0 || !asciiAlnum(low[i - 1]);
    const right = i + kw.length >= low.length || !asciiAlnum(low[i + kw.length]);
    if (left && right) return true;
    from = i + 1;
  }
  return false;
}

function hasVersionKeyword(inner) {
  const low = String(inner || '').toLowerCase();
  return VERSION_KEYWORDS.some((k) => keywordHit(low, k));
}

function walkTitle(title) {
  const s = String(title || '');
  let core = '';
  const tags = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const close = BRACKET_PAIRS[ch];
    if (close) {
      let j = i + 1;
      while (j < s.length && s[j] !== close) j++;
      if (j < s.length) {
        const inner = s.slice(i + 1, j);
        if (inner.trim().length <= 24 && hasVersionKeyword(inner)) {
          const tag = normalizeText(inner);
          if (tag && !tags.includes(tag)) tags.push(tag);
          i = j + 1;
          continue;
        }
        core += s.slice(i, j + 1);
        i = j + 1;
        continue;
      }
    }
    core += ch;
    i++;
  }
  return { core: normalizeText(core), tags };
}

export function versionTags(title) {
  return walkTitle(title).tags.slice().sort();
}

export function coreTitle(title) {
  return walkTitle(title).core;
}

export function artistTokens(artist) {
  let s = String(artist || '').toLowerCase();
  const seps = ['/', '&', '、', ';', '；', ',', '，', ' feat. ', ' feat ', ' ft. ', ' ft ', ' x ', ' × ', ' and '];
  for (const sep of seps) s = s.split(sep).join('|');
  const out = [];
  for (const part of s.split('|')) {
    const t = normalizeText(part);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

export function artistMatch(a, b) {
  const ta = artistTokens(a);
  const tb = artistTokens(b);
  if (!ta.length || !tb.length) return true;
  for (const x of ta) {
    for (const y of tb) {
      if (x === y || (x.length >= 2 && y.includes(x)) || (y.length >= 2 && x.includes(y))) return true;
    }
  }
  return false;
}

export function bigrams(s) {
  const str = normalizeText(s);
  const out = [];
  if (!str) return out;
  if (str.length === 1) return [str];
  for (let i = 0; i < str.length - 1; i++) out.push(str.slice(i, i + 2));
  return out;
}

export function titleSimilarity(a, b) {
  const ca = coreTitle(a);
  const cb = coreTitle(b);
  if (!ca || !cb) return 0;
  if (ca === cb) return 1;
  if (ca.length >= 2 && cb.length >= 2 && (ca.includes(cb) || cb.includes(ca))) {
    return Math.min(ca.length, cb.length) / Math.max(ca.length, cb.length) * 0.94;
  }
  const ba = bigrams(ca);
  const bb = bigrams(cb);
  if (!ba.length || !bb.length) return 0;
  const counts = new Map();
  for (const g of ba) counts.set(g, (counts.get(g) || 0) + 1);
  let inter = 0;
  for (const g of bb) {
    const n = counts.get(g) || 0;
    if (n > 0) { inter++; counts.set(g, n - 1); }
  }
  return (2 * inter) / (ba.length + bb.length);
}

export function parseDuration(raw) {
  if (raw === null || raw === undefined) return -1;
  const s = String(raw).trim();
  if (!s) return -1;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Math.round(Number(s));
  const m = /^(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?$/.exec(s);
  if (!m) return -1;
  const frac = m[3] ? Number(('0.' + m[3])) : 0;
  return Math.round(Number(m[1]) * 60 + Number(m[2]) + frac);
}

export function sameSong(a, b, opts = {}) {
  if (!a || !b) return false;
  const t1 = a.name ?? a.title ?? a;
  const t2 = b.name ?? b.title ?? b;
  const c1 = coreTitle(t1);
  const c2 = coreTitle(t2);
  if (!c1 || !c2) return false;
  const tags1 = versionTags(t1).join('+');
  const tags2 = versionTags(t2).join('+');
  if (tags1 !== tags2) return false;
  if (c1 !== c2 && titleSimilarity(t1, t2) < 0.86) return false;
  const a1 = a.singer ?? a.artist ?? '';
  const a2 = b.singer ?? b.artist ?? '';
  if (opts.requireArtist && (!a1 || !a2)) return false;
  return artistMatch(a1, a2);
}

export function scoreCandidate(target, candidate) {
  const tt = target.name ?? target.title ?? '';
  const ct = candidate.name ?? candidate.title ?? '';
  const ta = target.singer ?? target.artist ?? '';
  const ca = candidate.singer ?? candidate.artist ?? '';
  const salbum = target.album ?? '';
  const calbum = candidate.album ?? '';
  const sdur = parseDuration(target.duration);
  const cdur = parseDuration(candidate.duration);

  const ctn = coreTitle(ct);
  const ttn = coreTitle(tt);
  let titleScore = 0;
  if (ctn && ttn) {
    if (ctn === ttn) titleScore = 60;
    else titleScore = Math.round(titleSimilarity(tt, ct) * 58);
  }

  let artistScore = 0;
  const tTokens = artistTokens(ta);
  const cTokens = artistTokens(ca);
  if (!tTokens.length) artistScore = 15;
  else if (!cTokens.length) artistScore = 0;
  else if (tTokens.some((x) => cTokens.includes(x))) artistScore = 30;
  else if (artistMatch(ta, ca)) artistScore = 18;

  let albumScore = 0;
  if (salbum && calbum && normalizeText(salbum) === normalizeText(calbum)) albumScore = 5;

  let durScore = 0;
  if (sdur > 0 && cdur > 0) {
    const diff = Math.abs(sdur - cdur);
    if (diff <= 2) durScore = 5;
    else if (diff <= 6) durScore = 3;
    else if (diff > 20) durScore = -8;
  }

  const targetTags = versionTags(tt).join('+');
  const candTags = versionTags(ct).join('+');
  let versionAdj = 0;
  if (targetTags !== candTags) {
    if (!targetTags) versionAdj = -22;
    else versionAdj = -12;
  }

  return Math.max(0, Math.min(100, titleScore + artistScore + albumScore + durScore + versionAdj));
}

export function matchLevel(score) {
  if (score >= 85) return 'high';
  if (score >= 70) return 'check';
  if (score >= 50) return 'low';
  return 'none';
}

export function bestMatch(target, candidates) {
  let best = null;
  let bestScore = -1;
  for (const c of candidates || []) {
    const score = scoreCandidate(target, c);
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best ? { item: best, score: bestScore, level: matchLevel(bestScore) } : null;
}

/** 自动导入匹配：低分、缺少歌手、歌手不一致或最高分并列时都不自动选中 */
export function pickAutoMatch(target, scored) {
  if (!target || !Array.isArray(scored) || !scored.length) return -1;
  let topScore = -1;
  let topIdx = -1;
  let ties = 0;
  for (let i = 0; i < scored.length; i++) {
    const s = Number(scored[i]?.score) || 0;
    if (s > topScore) { topScore = s; topIdx = i; ties = 1; }
    else if (s === topScore) ties++;
  }
  if (topIdx < 0 || topScore < 70 || ties > 1) return -1;
  const item = scored[topIdx]?.item;
  if (!item) return -1;
  const ta = String(target.singer ?? target.artist ?? '').trim();
  const ca = String(item.singer ?? item.artist ?? '').trim();
  if (!ta || !ca) return -1;
  return artistMatch(ta, ca) ? topIdx : -1;
}

/** 搜索结果排序：查询词可以是「歌名 歌手」，支持多词命中与版本降权 */
export function scoreSearchItem(item, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return 0;
  const name = String(item?.name || '').toLowerCase();
  const singer = String(item?.singer || '').toLowerCase();
  const nName = coreTitle(name);
  const nQuery = coreTitle(q);
  const tokens = q.split(/\s+/).filter(Boolean);

  let score = 0;
  if (name === q) score += 120;
  else if (name.startsWith(q)) score += 80;
  else if (name.includes(q)) score += 55;

  if (singer === q) score += 60;
  else if (singer.includes(q)) score += 35;

  if (nQuery && nName === nQuery) score += 40;
  else if (nQuery && nName && nName.includes(nQuery)) score += 18;

  if (tokens.length > 1) {
    const hay = name + ' ' + singer;
    const hits = tokens.filter((t) => hay.includes(t)).length;
    if (hits === tokens.length) score += 45;
    else score += hits * 10;
  }

  // 查询没有指定版本时，对 Live/伴奏/翻唱等降权；指定了则保留
  const qTags = versionTags(q);
  const iTags = versionTags(name);
  if (iTags.length && !qTags.length) score -= 35;
  if (qTags.length && !qTags.every((t) => iTags.includes(t))) score -= 20;

  if (/原唱|翻唱|cover|dj|remix|片段|铃声|纯音乐|instrumental/i.test(name) && !/原唱|翻唱|cover|dj|remix|片段|铃声|纯音乐|instrumental/i.test(q)) {
    score -= 15;
  }
  return score;
}

export function rankSearchItems(items, query) {
  return (items || []).map((r, i) => ({ r, i, s: scoreSearchItem(r, query) }))
    .sort((a, b) => (b.s - a.s) || (a.i - b.i))
    .map((x) => x.r);
}

/** 按文件大小 / 时长 / 扩展名给出可读音质名（缓存库展示用） */
export function describeQuality(rec) {
  const ext = String(rec?.ext || '').toLowerCase();
  const size = Number(rec?.size) || 0;
  const dur = Number(rec?.duration) || 0;
  const q = String(rec?.quality || '');
  if (ext === 'flac' || ext === 'ape' || ext === 'wav' || ext === 'alac') {
    return ext.toUpperCase();
  }
  if (q && /^\d+k$/.test(q)) return q.toUpperCase().replace('K', 'K');
  if (size > 0 && dur > 0) {
    const kbps = Math.round((size * 8) / dur / 1000);
    if (kbps > 0) return (ext === 'm4a' ? 'AAC' : ext.toUpperCase() || 'AUDIO') + ' ' + kbps + 'K';
  }
  return q || (ext ? ext.toUpperCase() : '未知音质');
}
