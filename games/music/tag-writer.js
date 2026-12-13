/*
 * 音频标签写入（导出时把封面 / 歌词 / 歌曲信息内嵌进文件）
 * - MP3：重写 ID3v2.3（TIT2/TPE1/TALB/APIC/USLT）
 * - FLAC：重写 VORBIS_COMMENT + PICTURE 元数据块
 * - M4A/MP4：重写 moov/udta/meta/ilst（©nam/©ART/©alb/covr/©lyr）
 * 其余格式不原地改写，由调用方导出 .lrc 旁挂文件兜底。
 */

const enc = new TextEncoder();

/* --------------------------------- 通用 --------------------------------- */
function concat(parts) {
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function bytesOf(str) { return enc.encode(String(str == null ? '' : str)); }

/** ISO-8859-1 编码：用于 4CC 盒子类型与 ID3 APIC 的 MIME */
function latin1(str) {
  const s = String(str == null ? '' : str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

function utf16le(str) {
  const s = String(str == null ? '' : str);
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i * 2] = c & 0xff;
    out[i * 2 + 1] = (c >>> 8) & 0xff;
  }
  return out;
}

function u32be(n) {
  n = Number(n) || 0;
  return Uint8Array.of((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
}

function u32le(n) {
  n = Number(n) || 0;
  return Uint8Array.of(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff);
}

function readU32(b, o) {
  return (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
}

function fourccAt(b, o) {
  return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
}

function syncsafeBytes(n) {
  n = Number(n) || 0;
  return Uint8Array.of((n >>> 21) & 0x7f, (n >>> 14) & 0x7f, (n >>> 7) & 0x7f, n & 0x7f);
}

function readSyncsafe(b, o) {
  return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
}

function sniffImageMime(bytes) {
  if (!bytes || bytes.length < 4) return '';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'image/webp';
  return 'image/jpeg';
}

/** 去掉文件开头可能存在的 ID3v2（某些 FLAC/MP3 会带） */
function stripId3v2(bytes) {
  let off = 0;
  while (bytes.length - off >= 10
    && bytes[off] === 0x49 && bytes[off + 1] === 0x44 && bytes[off + 2] === 0x33) {
    const ver = bytes[off + 3];
    const flags = bytes[off + 5];
    if (ver < 2 || ver > 4) break;
    const size = readSyncsafe(bytes, off + 6);
    let total = 10 + size;
    // v2.4 的 footer 标志
    if (ver === 4 && (flags & 0x10)) total += 10;
    if (total < 10 || off + total > bytes.length) break;
    off += total;
  }
  return off ? bytes.subarray(off) : bytes;
}

/* --------------------------------- MP3 --------------------------------- */
function readTerminated(buf, start, wide) {
  if (wide) {
    for (let i = start; i + 1 < buf.length; i += 2) {
      if (buf[i] === 0 && buf[i + 1] === 0) return i + 2;
    }
    return buf.length;
  }
  for (let i = start; i < buf.length; i++) if (buf[i] === 0) return i + 1;
  return buf.length;
}

function decodeId3Text(encByte, bytes) {
  if (encByte === 1 || encByte === 2) {
    let start = 0;
    let le = encByte === 1;
    if (bytes[0] === 0xff && bytes[1] === 0xfe) { le = true; start = 2; }
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) { le = false; start = 2; }
    let s = '';
    for (let i = start; i + 1 < bytes.length; i += 2) {
      const c = le ? (bytes[i] | (bytes[i + 1] << 8)) : ((bytes[i] << 8) | bytes[i + 1]);
      s += String.fromCharCode(c);
    }
    return s.replace(/\u0000+$/, '');
  }
  if (encByte === 3) {
    try { return new TextDecoder('utf-8').decode(bytes).replace(/\u0000+$/, ''); } catch { /* fall through */ }
  }
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s.replace(/\u0000+$/, '');
}

/** 读取旧 ID3v2.3/2.4 里的封面与歌词，供无法联网时复用 */
function parseId3Media(bytes) {
  if (!(bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)) return null;
  const ver = bytes[3];
  if (ver !== 3 && ver !== 4) return null;
  const flags = bytes[5];
  if (flags & 0x80) return null; // 带 unsynchronisation，跳过
  const end = Math.min(bytes.length, 10 + readSyncsafe(bytes, 6));
  let o = 10;
  if (flags & 0x40) {
    if (ver === 4) o += readSyncsafe(bytes, o);
    else o += 4 + readU32(bytes, o);
  }
  const out = { cover: null, coverMime: '', lyrics: '', frames: [] };
  const replaced = new Set(['TIT2', 'TPE1', 'TALB', 'USLT', 'APIC']);
  while (o + 10 <= end) {
    if (bytes[o] === 0) break;
    const id = fourccAt(bytes, o);
    const fsz = ver === 4 ? readSyncsafe(bytes, o + 4) : readU32(bytes, o + 4);
    const fflags = (bytes[o + 8] << 8) | bytes[o + 9];
    if (fsz <= 0 || o + 10 + fsz > end) break;
    const p = bytes.subarray(o + 10, o + 10 + fsz);
    if (!fflags && id === 'APIC' && p.length > 4) {
      const encByte = p[0];
      const mimeEnd = readTerminated(p, 1, false);
      let mime = '';
      for (let i = 1; i < mimeEnd - 1; i++) mime += String.fromCharCode(p[i]);
      const picType = p[mimeEnd];
      const descEnd = readTerminated(p, mimeEnd + 1, encByte === 1 || encByte === 2);
      if (picType === 3 || !out.cover) {
        out.cover = p.subarray(descEnd);
        out.coverMime = mime || sniffImageMime(out.cover);
      }
    } else if (!fflags && id === 'USLT' && p.length > 4) {
      const encByte = p[0];
      const descEnd = readTerminated(p, 4, encByte === 1 || encByte === 2);
      out.lyrics = decodeId3Text(encByte, p.subarray(descEnd)).trim();
    } else if (!fflags && !replaced.has(id)) {
      out.frames.push({ id, payload: p });
    }
    o += 10 + fsz;
  }
  return out;
}

function id3Frame(id, body) {
  return concat([latin1(id), u32be(body.length), Uint8Array.of(0, 0), body]);
}

/** 文本帧：UTF-16LE + BOM（ID3v2.3 兼容性最好） */
function id3TextFrame(id, text) {
  const t = String(text == null ? '' : text).trim();
  if (!t) return null;
  return id3Frame(id, concat([Uint8Array.of(1, 0xff, 0xfe), utf16le(t)]));
}

function id3ApicFrame(cover, mime) {
  if (!cover || !cover.length) return null;
  const body = concat([
    Uint8Array.of(0),                 // ISO-8859-1
    latin1(mime || 'image/jpeg'),     // MIME
    Uint8Array.of(0),                 // MIME 结束
    Uint8Array.of(3),                 // 图片类型：封面
    Uint8Array.of(0),                 // 描述结束
    cover,
  ]);
  return id3Frame('APIC', body);
}

function id3UsltFrame(lyrics) {
  const text = String(lyrics || '');
  if (!text.trim()) return null;
  const body = concat([
    Uint8Array.of(1),                 // UTF-16
    latin1('chi'),                    // 语言
    Uint8Array.of(0, 0),              // 空描述
    Uint8Array.of(0xff, 0xfe),        // 正文 BOM
    utf16le(text),
  ]);
  return id3Frame('USLT', body);
}

function tagMp3(bytes, meta) {
  const old = parseId3Media(bytes) || { cover: null, coverMime: '', lyrics: '' };
  const audio = stripId3v2(bytes);
  const cover = meta.cover && meta.cover.length ? meta.cover : old.cover;
  const coverMime = meta.cover && meta.cover.length ? meta.coverMime : (old.coverMime || 'image/jpeg');
  const lyrics = String(meta.lyrics || '').trim() || old.lyrics || '';
  const frames = [
    id3TextFrame('TIT2', meta.title),
    id3TextFrame('TPE1', meta.artist),
    id3TextFrame('TALB', meta.album),
    id3UsltFrame(lyrics),
    id3ApicFrame(cover, coverMime),
  ].filter(Boolean);
  for (const f of old.frames || []) frames.push(id3Frame(f.id, f.payload));
  if (!frames.length) return bytes;
  const body = concat(frames);
  const header = concat([latin1('ID3'), Uint8Array.of(3, 0, 0), syncsafeBytes(body.length)]);
  return concat([header, body, audio]);
}

/* --------------------------------- FLAC --------------------------------- */
function flacBlock(type, payload, last) {
  const len = payload.length;
  return concat([
    Uint8Array.of((last ? 0x80 : 0) | (type & 0x7f), (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff),
    payload,
  ]);
}

function vorbisComment(fields) {
  const vendor = bytesOf('tiaoqi-music');
  const list = fields.filter((f) => f && String(f.value || '').trim());
  const parts = [u32le(vendor.length), vendor, u32le(list.length)];
  for (const f of list) {
    const entry = bytesOf(f.key + '=' + String(f.value).trim());
    parts.push(u32le(entry.length), entry);
  }
  return concat(parts);
}

function flacPicture(cover, mime) {
  const m = bytesOf(mime || 'image/jpeg');
  return concat([
    u32be(3),            // 类型：封面
    u32be(m.length), m,
    u32be(0),            // 空描述
    u32be(0), u32be(0), u32be(0), u32be(0), // 宽/高/色深/调色板
    u32be(cover.length), cover,
  ]);
}

function readU32le(b, o) {
  return ((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0);
}

function parseVorbisComment(data) {
  const entries = [];
  try {
    const vendorLen = readU32le(data, 0);
    let o = 4 + vendorLen;
    const count = readU32le(data, o);
    o += 4;
    for (let i = 0; i < count && o + 4 <= data.length; i++) {
      const len = readU32le(data, o);
      o += 4;
      if (o + len > data.length) break;
      const s = new TextDecoder('utf-8').decode(data.subarray(o, o + len));
      o += len;
      const eq = s.indexOf('=');
      if (eq > 0) entries.push({ key: s.slice(0, eq), value: s.slice(eq + 1) });
    }
  } catch { /* ignore */ }
  return entries;
}

function tagFlac(bytes, meta) {
  const data = stripId3v2(bytes);
  if (!(data[0] === 0x66 && data[1] === 0x4c && data[2] === 0x61 && data[3] === 0x43)) return bytes;
  const blocks = [];
  let oldFields = [];
  let oldPicture = null;
  let off = 4;
  while (off + 4 <= data.length) {
    const h = data[off];
    const last = !!(h & 0x80);
    const type = h & 0x7f;
    const len = (data[off + 1] << 16) | (data[off + 2] << 8) | data[off + 3];
    if (off + 4 + len > data.length) return bytes;
    const payload = data.subarray(off + 4, off + 4 + len);
    // 丢弃旧的注释/图片/填充，稍后重建
    if (type === 4) oldFields = parseVorbisComment(payload);
    else if (type === 6) oldPicture = payload;
    else if (type !== 1) blocks.push({ type, payload });
    off += 4 + len;
    if (last) break;
  }
  if (!blocks.length || blocks[0].type !== 0) return bytes;

  const oldValue = (key) => {
    const hit = oldFields.find((f) => f.key.toUpperCase() === key);
    return hit ? hit.value : '';
  };
  const pick = (value, key) => String(value || '').trim() || oldValue(key);
  const ownKeys = new Set(['TITLE', 'ARTIST', 'ALBUM', 'LYRICS']);
  const fields = oldFields.filter((f) => !ownKeys.has(f.key.toUpperCase()));
  const merged = [
    { key: 'TITLE', value: pick(meta.title, 'TITLE') },
    { key: 'ARTIST', value: pick(meta.artist, 'ARTIST') },
    { key: 'ALBUM', value: pick(meta.album, 'ALBUM') },
    { key: 'LYRICS', value: pick(meta.lyrics, 'LYRICS') },
  ].filter((f) => String(f.value || '').trim());
  const vc = vorbisComment([...merged, ...fields]);
  blocks.splice(1, 0, { type: 4, payload: vc });
  if (meta.cover && meta.cover.length) {
    blocks.push({ type: 6, payload: flacPicture(meta.cover, meta.coverMime) });
  } else if (oldPicture) {
    blocks.push({ type: 6, payload: oldPicture });
  }
  const audio = data.subarray(off);
  const out = [latin1('fLaC')];
  blocks.forEach((b, i) => out.push(flacBlock(b.type, b.payload, i === blocks.length - 1)));
  out.push(audio);
  return concat(out);
}

/* -------------------------------- M4A/MP4 -------------------------------- */
function box(type, payload) {
  const t = latin1(type);
  if (t.length !== 4) throw new Error('非法的盒子类型：' + type);
  const out = new Uint8Array(8 + payload.length);
  out.set(u32be(out.length), 0);
  out.set(t, 4);
  out.set(payload, 8);
  return out;
}

function parseBoxes(buf, start, end) {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    let size = readU32(buf, o);
    let header = 8;
    if (size === 1) {
      if (o + 16 > end) break;
      const hi = readU32(buf, o + 8);
      const lo = readU32(buf, o + 12);
      size = hi * 4294967296 + lo;
      header = 16;
      if (size < 16) break;
    } else if (size === 0) {
      size = end - o;
    }
    if (size < header || o + size > end) break;
    out.push({ type: fourccAt(buf, o + 4), start: o, end: o + size, header, dataStart: o + header, dataEnd: o + size });
    o += size;
  }
  return out;
}

function dataBox(flag, value) {
  return box('data', concat([u32be(flag), Uint8Array.of(0, 0, 0, 0), value]));
}

function textItem(type, text) {
  const t = String(text == null ? '' : text).trim();
  if (!t) return null;
  return box(type, dataBox(1, bytesOf(t)));
}

function coverItem(cover, mime) {
  if (!cover || !cover.length) return null;
  const m = String(mime || '').toLowerCase();
  if (!/^image\/(jpeg|png)$/.test(m)) return null;
  const flag = m.includes('png') ? 14 : 13;
  return box('covr', dataBox(flag, cover));
}

function makeHdlr() {
  const p = new Uint8Array(24);
  p.set(latin1('mdir'), 8);
  p.set(latin1('appl'), 12);
  return box('hdlr', p);
}

function buildIlst(ilstPayload, items, dropTypes) {
  const out = [];
  for (const c of parseBoxes(ilstPayload, 0, ilstPayload.length)) {
    if (!dropTypes.has(c.type)) out.push(ilstPayload.subarray(c.start, c.end));
  }
  for (const it of items) if (it) out.push(it);
  return concat(out);
}

function rebuildMeta(metaPayload, items, dropTypes) {
  if (metaPayload.length < 4) metaPayload = new Uint8Array(4);
  const vf = metaPayload.subarray(0, 4);
  const children = parseBoxes(metaPayload, 4, metaPayload.length);
  const out = [];
  let hasIlst = false;
  for (const c of children) {
    if (c.type === 'ilst') {
      out.push(box('ilst', buildIlst(metaPayload.subarray(c.dataStart, c.dataEnd), items, dropTypes)));
      hasIlst = true;
    } else {
      out.push(metaPayload.subarray(c.start, c.end));
    }
  }
  if (!hasIlst) {
    if (!children.some((c) => c.type === 'hdlr')) out.push(makeHdlr());
    out.push(box('ilst', buildIlst(new Uint8Array(0), items, dropTypes)));
  }
  return concat([vf, ...out]);
}

function rebuildUdta(udtaPayload, items, dropTypes) {
  const children = parseBoxes(udtaPayload, 0, udtaPayload.length);
  const out = [];
  let hasMeta = false;
  for (const c of children) {
    if (c.type === 'meta') {
      out.push(box('meta', rebuildMeta(udtaPayload.subarray(c.dataStart, c.dataEnd), items, dropTypes)));
      hasMeta = true;
    } else {
      out.push(udtaPayload.subarray(c.start, c.end));
    }
  }
  if (!hasMeta) {
    const metaPayload = concat([new Uint8Array(4), makeHdlr(), box('ilst', buildIlst(new Uint8Array(0), items, dropTypes))]);
    out.push(box('meta', metaPayload));
  }
  return concat(out);
}

/** moov 前移导致 mdat 整体位移时，同步修正 stco/co64 里的块偏移 */
function shiftChunkOffsets(moovBox, delta) {
  const out = new Uint8Array(moovBox);
  const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'udta', 'mvex', 'meta', 'ilst', 'wave']);
  const walk = (start, end) => {
    for (const b of parseBoxes(out, start, end)) {
      if (b.type === 'stco' || b.type === 'co64') {
        patchChunkBox(out, b, delta);
      } else if (containers.has(b.type)) {
        let cs = b.dataStart;
        if (b.type === 'meta') cs += 4;
        if (cs < b.dataEnd) walk(cs, b.dataEnd);
      }
    }
  };
  walk(0, out.length);
  return out;
}

function patchChunkBox(buf, boxInfo, delta) {
  const base = boxInfo.dataStart;
  if (base + 8 > boxInfo.dataEnd) return;
  const count = readU32(buf, base + 4);
  const is64 = boxInfo.type === 'co64';
  const step = is64 ? 8 : 4;
  let o = base + 8;
  for (let i = 0; i < count && o + step <= boxInfo.dataEnd; i++, o += step) {
    if (is64) {
      const hi = readU32(buf, o);
      const lo = readU32(buf, o + 4);
      const v = hi * 4294967296 + lo + delta;
      const nhi = Math.floor(v / 4294967296) >>> 0;
      const nlo = v >>> 0;
      buf[o] = (nhi >>> 24) & 0xff; buf[o + 1] = (nhi >>> 16) & 0xff; buf[o + 2] = (nhi >>> 8) & 0xff; buf[o + 3] = nhi & 0xff;
      buf[o + 4] = (nlo >>> 24) & 0xff; buf[o + 5] = (nlo >>> 16) & 0xff; buf[o + 6] = (nlo >>> 8) & 0xff; buf[o + 7] = nlo & 0xff;
    } else {
      const v = (readU32(buf, o) + delta) >>> 0;
      buf[o] = (v >>> 24) & 0xff; buf[o + 1] = (v >>> 16) & 0xff; buf[o + 2] = (v >>> 8) & 0xff; buf[o + 3] = v & 0xff;
    }
  }
}

function tagM4a(bytes, meta) {
  const tops = parseBoxes(bytes, 0, bytes.length);
  const moov = tops.find((b) => b.type === 'moov');
  if (!moov) return bytes;
  const dropTypes = new Set();
  const items = [];
  const addText = (type, value) => {
    const it = textItem(type, value);
    if (it) { items.push(it); dropTypes.add(type); }
  };
  addText('©nam', meta.title);
  addText('©ART', meta.artist);
  addText('©alb', meta.album);
  addText('©lyr', meta.lyrics);
  const cover = coverItem(meta.cover, meta.coverMime);
  if (cover) { items.push(cover); dropTypes.add('covr'); }
  if (!items.length) return bytes;

  const moovPayload = bytes.subarray(moov.dataStart, moov.dataEnd);
  const children = parseBoxes(moovPayload, 0, moovPayload.length);
  const rebuilt = [];
  let hasUdta = false;
  for (const c of children) {
    if (c.type === 'udta') {
      rebuilt.push(box('udta', rebuildUdta(moovPayload.subarray(c.dataStart, c.dataEnd), items, dropTypes)));
      hasUdta = true;
    } else {
      rebuilt.push(moovPayload.subarray(c.start, c.end));
    }
  }
  if (!hasUdta) rebuilt.push(box('udta', rebuildUdta(new Uint8Array(0), items, dropTypes)));

  let newMoov = box('moov', concat(rebuilt));
  const oldLen = moov.end - moov.start;
  if (newMoov.length !== oldLen) {
    const firstMdat = tops.find((b) => b.type === 'mdat');
    if (firstMdat && moov.start < firstMdat.start) {
      newMoov = shiftChunkOffsets(newMoov, newMoov.length - oldLen);
    }
  }

  const parts = [];
  let lastEnd = 0;
  for (const b of tops) {
    parts.push(b === moov ? newMoov : bytes.subarray(b.start, b.end));
    lastEnd = b.end;
  }
  if (lastEnd < bytes.length) parts.push(bytes.subarray(lastEnd));
  return concat(parts);
}

/* --------------------------------- 导出 --------------------------------- */
function mimeForExt(ext, fallback) {
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'flac') return 'audio/flac';
  if (ext === 'm4a' || ext === 'mp4') return 'audio/mp4';
  return fallback || 'application/octet-stream';
}

/**
 * 把歌曲信息、封面、歌词写入音频文件。
 * @param {Blob} blob 原始音频
 * @param {string} ext 扩展名（mp3/flac/m4a/...）
 * @param {{title?:string,artist?:string,album?:string,lyrics?:string,cover?:Blob|null}} meta
 * @returns {Promise<{blob:Blob, embedded:boolean, reason?:string}>}
 */
export async function tagAudioFile(blob, ext, meta = {}) {
  const e = String(ext || '').toLowerCase();
  if (e !== 'mp3' && e !== 'flac' && e !== 'm4a' && e !== 'mp4') {
    return { blob, embedded: false, reason: 'format' };
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());

  let cover = null;
  let coverMime = '';
  if (meta.cover) {
    try {
      cover = new Uint8Array(await meta.cover.arrayBuffer());
      coverMime = /^image\//.test(meta.cover.type || '') ? meta.cover.type : sniffImageMime(cover);
      if (!cover.length) cover = null;
    } catch {
      cover = null;
    }
  }

  const m = {
    title: String(meta.title || '').trim(),
    artist: String(meta.artist || '').trim(),
    album: String(meta.album || '').trim(),
    lyrics: String(meta.lyrics || '').trim(),
    cover,
    coverMime: coverMime || 'image/jpeg',
  };

  let out;
  try {
    if (e === 'mp3') out = tagMp3(bytes, m);
    else if (e === 'flac') out = tagFlac(bytes, m);
    else out = tagM4a(bytes, m);
  } catch (err) {
    return { blob, embedded: false, reason: err?.message || String(err) };
  }
  if (!out || out === bytes) return { blob, embedded: false, reason: 'unchanged' };
  return { blob: new Blob([out], { type: mimeForExt(e, blob.type) }), embedded: true };
}
