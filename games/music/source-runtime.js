/*
 * LX 自定义源运行时（浏览器版）
 * - 在页面主线程执行用户导入的自定义源脚本
 * - 提供 lx.request / lx.utils / lx.on / lx.send 的兼容实现
 * - 取流请求受浏览器 CORS 限制（与 LX 桌面端不同，这是纯前端的固有限制）
 */

const STORAGE_KEY = 'lxpwa.sources.v1';

/* ------------------------------ MD5 ------------------------------ */
function add32(a, b) { return (a + b) & 0xffffffff; }
function cmn(q, a, b, x, s, t) {
  a = add32(add32(a, q), add32(x, t));
  return add32((a << s) | (a >>> (32 - s)), b);
}
function ff(a, b, c, d, x, s, t) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | ~d), a, b, x, s, t); }
function md5cycle(x, k) {
  let a = x[0], b = x[1], c = x[2], d = x[3];
  a = ff(a, b, c, d, k[0], 7, -680876936);
  d = ff(d, a, b, c, k[1], 12, -389564586);
  c = ff(c, d, a, b, k[2], 17, 606105819);
  b = ff(b, c, d, a, k[3], 22, -1044525330);
  a = ff(a, b, c, d, k[4], 7, -176418897);
  d = ff(d, a, b, c, k[5], 12, 1200080426);
  c = ff(c, d, a, b, k[6], 17, -1473231341);
  b = ff(b, c, d, a, k[7], 22, -45705983);
  a = ff(a, b, c, d, k[8], 7, 1770035416);
  d = ff(d, a, b, c, k[9], 12, -1958414417);
  c = ff(c, d, a, b, k[10], 17, -42063);
  b = ff(b, c, d, a, k[11], 22, -1990404162);
  a = ff(a, b, c, d, k[12], 7, 1804603682);
  d = ff(d, a, b, c, k[13], 12, -40341101);
  c = ff(c, d, a, b, k[14], 17, -1502002290);
  b = ff(b, c, d, a, k[15], 22, 1236535329);
  a = gg(a, b, c, d, k[1], 5, -165796510);
  d = gg(d, a, b, c, k[6], 9, -1069501632);
  c = gg(c, d, a, b, k[11], 14, 643717713);
  b = gg(b, c, d, a, k[0], 20, -373897302);
  a = gg(a, b, c, d, k[5], 5, -701558691);
  d = gg(d, a, b, c, k[10], 9, 38016083);
  c = gg(c, d, a, b, k[15], 14, -660478335);
  b = gg(b, c, d, a, k[4], 20, -405537848);
  a = gg(a, b, c, d, k[9], 5, 568446438);
  d = gg(d, a, b, c, k[14], 9, -1019803690);
  c = gg(c, d, a, b, k[3], 14, -187363961);
  b = gg(b, c, d, a, k[8], 20, 1163531501);
  a = gg(a, b, c, d, k[13], 5, -1444681467);
  d = gg(d, a, b, c, k[2], 9, -51403784);
  c = gg(c, d, a, b, k[7], 14, 1735328473);
  b = gg(b, c, d, a, k[12], 20, -1926607734);
  a = hh(a, b, c, d, k[5], 4, -378558);
  d = hh(d, a, b, c, k[8], 11, -2022574463);
  c = hh(c, d, a, b, k[11], 16, 1839030562);
  b = hh(b, c, d, a, k[14], 23, -35309556);
  a = hh(a, b, c, d, k[1], 4, -1530992060);
  d = hh(d, a, b, c, k[4], 11, 1272893353);
  c = hh(c, d, a, b, k[7], 16, -155497632);
  b = hh(b, c, d, a, k[10], 23, -1094730640);
  a = hh(a, b, c, d, k[13], 4, 681279174);
  d = hh(d, a, b, c, k[0], 11, -358537222);
  c = hh(c, d, a, b, k[3], 16, -722521979);
  b = hh(b, c, d, a, k[6], 23, 76029189);
  a = hh(a, b, c, d, k[9], 4, -640364487);
  d = hh(d, a, b, c, k[12], 11, -421815835);
  c = hh(c, d, a, b, k[15], 16, 530742520);
  b = hh(b, c, d, a, k[2], 23, -995338651);
  a = ii(a, b, c, d, k[0], 6, -198630844);
  d = ii(d, a, b, c, k[7], 10, 1126891415);
  c = ii(c, d, a, b, k[14], 15, -1416354905);
  b = ii(b, c, d, a, k[5], 21, -57434055);
  a = ii(a, b, c, d, k[12], 6, 1700485571);
  d = ii(d, a, b, c, k[3], 10, -1894986606);
  c = ii(c, d, a, b, k[10], 15, -1051523);
  b = ii(b, c, d, a, k[1], 21, -2054922799);
  a = ii(a, b, c, d, k[8], 6, 1873313359);
  d = ii(d, a, b, c, k[15], 10, -30611744);
  c = ii(c, d, a, b, k[6], 15, -1560198380);
  b = ii(b, c, d, a, k[13], 21, 1309151649);
  a = ii(a, b, c, d, k[4], 6, -145523070);
  d = ii(d, a, b, c, k[11], 10, -1120210379);
  c = ii(c, d, a, b, k[2], 15, 718787259);
  b = ii(b, c, d, a, k[9], 21, -343485551);
  x[0] = add32(a, x[0]);
  x[1] = add32(b, x[1]);
  x[2] = add32(c, x[2]);
  x[3] = add32(d, x[3]);
}
function md5blk(bytes) {
  const out = new Array(16);
  for (let i = 0; i < 64; i += 4) {
    out[i >> 2] = bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24);
  }
  return out;
}
export function md5(input) {
  let bytes = input instanceof Uint8Array ? input
    : input instanceof ArrayBuffer ? new Uint8Array(input)
    : new TextEncoder().encode(String(input));
  const len = bytes.length;
  const state = [1732584193, -271733879, -1732584194, 271733878];
  let i;
  for (i = 64; i <= len; i += 64) md5cycle(state, md5blk(bytes.subarray(i - 64, i)));
  bytes = bytes.subarray(i - 64);
  const tail = new Uint8Array(64);
  tail.set(bytes);
  tail[bytes.length] = 0x80;
  const bitLen = len * 8;
  if (bytes.length > 55) {
    md5cycle(state, md5blk(tail));
    tail.fill(0);
  }
  tail[56] = bitLen & 0xff;
  tail[57] = (bitLen >>> 8) & 0xff;
  tail[58] = (bitLen >>> 16) & 0xff;
  tail[59] = (bitLen >>> 24) & 0xff;
  md5cycle(state, md5blk(tail));
  const hex = [];
  for (const v of state) {
    for (let j = 0; j < 4; j++) hex.push(((v >> (j * 8)) & 0xff).toString(16).padStart(2, '0'));
  }
  return hex.join('');
}

/* --------------------------- Buffer 兼容 --------------------------- */
function toBytes(data, format) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) return Uint8Array.from(data);
  if (typeof data === 'string') {
    if (format === 'base64') {
      const bin = atob(data);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (format === 'hex') {
      const out = new Uint8Array(data.length >> 1);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(data.substr(i * 2, 2), 16);
      return out;
    }
    return new TextEncoder().encode(data);
  }
  return new TextEncoder().encode(String(data));
}
function bytesToString(bytes, format) {
  bytes = toBytes(bytes);
  if (format === 'base64') {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  if (format === 'hex') {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
    return s;
  }
  return new TextDecoder().decode(bytes);
}
const bufferUtils = {
  from: (data, format) => bufferFromValue(data, format),
  bufToString: (buf, format) => bytesToString(buf, format),
};

/* --------------------------- 对称 / 非对称加密（同步，兼容源调用方式） --------------------------- */
function ensureBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView && ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (Array.isArray(value)) return Uint8Array.from(value, (v) => Number(v) & 0xff);
  return new TextEncoder().encode(String(value == null ? '' : value));
}

function gfMul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}
function gfPow(a, n) {
  let r = 1;
  while (n) {
    if (n & 1) r = gfMul(r, a);
    a = gfMul(a, a);
    n >>= 1;
  }
  return r;
}
const rotl8 = (x, n) => ((x << n) | (x >>> (8 - n))) & 0xff;
const AES_SBOX = (() => {
  const box = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const inv = i === 0 ? 0 : gfPow(i, 254);
    box[i] = (inv ^ rotl8(inv, 1) ^ rotl8(inv, 2) ^ rotl8(inv, 3) ^ rotl8(inv, 4) ^ 0x63) & 0xff;
  }
  return box;
})();

function aesKeySchedule(keyBytes) {
  const nk = keyBytes.length >> 2;
  if (![4, 6, 8].includes(nk) || keyBytes.length !== nk * 4) {
    throw new Error('AES 密钥长度无效（需 16/24/32 字节）');
  }
  const rounds = nk + 6;
  const w = new Uint8Array((rounds + 1) * 16);
  w.set(keyBytes, 0);
  const temp = new Uint8Array(4);
  let generated = keyBytes.length;
  let rcon = 1;
  while (generated < w.length) {
    temp.set(w.subarray(generated - 4, generated));
    if (generated % (nk * 4) === 0) {
      const t0 = temp[0];
      temp[0] = AES_SBOX[temp[1]] ^ rcon;
      temp[1] = AES_SBOX[temp[2]];
      temp[2] = AES_SBOX[temp[3]];
      temp[3] = AES_SBOX[t0];
      rcon = gfMul(rcon, 2);
    } else if (nk > 6 && generated % (nk * 4) === 16) {
      for (let i = 0; i < 4; i++) temp[i] = AES_SBOX[temp[i]];
    }
    for (let i = 0; i < 4 && generated < w.length; i++, generated++) {
      w[generated] = w[generated - nk * 4] ^ temp[i];
    }
  }
  return { roundKeys: w, rounds };
}

function aesEncryptBlock(input, roundKeys, rounds) {
  const s = new Uint8Array(input);
  const addRoundKey = (round) => {
    const o = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= roundKeys[o + i];
  };
  const subBytes = () => { for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]]; };
  const shiftRows = () => {
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[3]; s[3] = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = t;
  };
  const mixColumns = () => {
    for (let c = 0; c < 4; c++) {
      const o = c * 4;
      const a0 = s[o], a1 = s[o + 1], a2 = s[o + 2], a3 = s[o + 3];
      s[o] = gfMul(a0, 2) ^ gfMul(a1, 3) ^ a2 ^ a3;
      s[o + 1] = a0 ^ gfMul(a1, 2) ^ gfMul(a2, 3) ^ a3;
      s[o + 2] = a0 ^ a1 ^ gfMul(a2, 2) ^ gfMul(a3, 3);
      s[o + 3] = gfMul(a0, 3) ^ a1 ^ a2 ^ gfMul(a3, 2);
    }
  };
  addRoundKey(0);
  for (let r = 1; r < rounds; r++) {
    subBytes(); shiftRows(); mixColumns(); addRoundKey(r);
  }
  subBytes(); shiftRows(); addRoundKey(rounds);
  return s;
}

/** 同步 AES（ECB / CBC，PKCS#7），签名对齐源里的 utils.crypto.aesEncrypt(data, mode, key, iv) */
function aesEncrypt(data, mode, key, iv) {
  const modeStr = String(mode || 'aes-128-ecb').toLowerCase();
  const parts = modeStr.replace(/^aes-/, '').split('-').filter(Boolean);
  const encMode = parts[parts.length - 1] === 'cbc' ? 'cbc' : 'ecb';
  const keyBytes = ensureBytes(key);
  const { roundKeys, rounds } = aesKeySchedule(keyBytes);
  const input = ensureBytes(data);
  const padLen = 16 - (input.length % 16);
  const padded = new Uint8Array(input.length + padLen);
  padded.set(input);
  padded.fill(padLen, input.length);
  const out = new Uint8Array(padded.length);
  let chain = encMode === 'cbc' ? ensureBytes(iv || new Uint8Array(16)).slice(0, 16) : null;
  if (chain && chain.length < 16) {
    const tmp = new Uint8Array(16);
    tmp.set(chain);
    chain = tmp;
  }
  for (let off = 0; off < padded.length; off += 16) {
    const block = new Uint8Array(16);
    for (let i = 0; i < 16; i++) block[i] = padded[off + i] ^ (chain ? chain[i] : 0);
    const enc = aesEncryptBlock(block, roundKeys, rounds);
    out.set(enc, off);
    if (chain) chain = enc;
  }
  return out;
}

/* --------------------------- RSA 公钥加密（PKCS#1 v1.5） --------------------------- */
function bytesToBigInt(bytes) {
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return hex ? BigInt('0x' + hex) : 0n;
}
function bigIntToBytes(n, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  return out;
}
function modPow(base, exp, mod) {
  let result = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return result;
}
function derRead(bytes, offset) {
  if (offset + 2 > bytes.length) throw new Error('RSA 公钥数据无效');
  const tag = bytes[offset];
  let len = bytes[offset + 1];
  let start = offset + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4) throw new Error('RSA 公钥长度无效');
    len = 0;
    for (let i = 0; i < n; i++) len = (len << 8) | bytes[start + i];
    start += n;
  }
  return { tag, len, start, end: start + len };
}
function parseRsaPublicKey(key) {
  let der;
  if (typeof key === 'string') {
    const trimmed = key.trim();
    if (trimmed.includes('BEGIN')) {
      der = toBytes(trimmed.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''), 'base64');
    } else if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
      der = toBytes(trimmed.replace(/\s+/g, ''), 'base64');
    } else {
      der = ensureBytes(trimmed);
    }
  } else {
    der = ensureBytes(key);
  }
  const top = derRead(der, 0);
  if (top.tag !== 0x30) throw new Error('RSA 公钥格式无效');
  const first = derRead(der, top.start);
  let nNode, eNode;
  if (first.tag === 0x30) {
    // SubjectPublicKeyInfo: SEQUENCE { AlgorithmIdentifier, BIT STRING }
    const bit = derRead(der, first.end);
    if (bit.tag !== 0x03) throw new Error('RSA 公钥格式无效');
    const inner = derRead(der, bit.start + 1);
    if (inner.tag !== 0x30) throw new Error('RSA 公钥格式无效');
    nNode = derRead(der, inner.start);
    eNode = derRead(der, nNode.end);
  } else if (first.tag === 0x02) {
    // PKCS#1 RSAPublicKey: SEQUENCE { INTEGER n, INTEGER e }
    nNode = first;
    eNode = derRead(der, first.end);
  } else {
    throw new Error('RSA 公钥格式无效');
  }
  const n = bytesToBigInt(der.subarray(nNode.start, nNode.end));
  const e = bytesToBigInt(der.subarray(eNode.start, eNode.end));
  if (n <= 0n || e <= 0n) throw new Error('RSA 公钥内容无效');
  return { n, e, k: Math.ceil(n.toString(16).length / 2) };
}
function rsaEncrypt(data, key) {
  const { n, e, k } = parseRsaPublicKey(key);
  const msg = ensureBytes(data);
  if (msg.length > k - 11) throw new Error('RSA 明文过长');
  const em = new Uint8Array(k);
  em[0] = 0;
  em[1] = 2;
  const psLen = k - msg.length - 3;
  const rand = new Uint8Array(psLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(rand);
  } else {
    for (let i = 0; i < psLen; i++) rand[i] = Math.floor(Math.random() * 255) + 1;
  }
  for (let i = 0; i < psLen; i++) em[2 + i] = rand[i] === 0 ? 1 : rand[i];
  em[2 + psLen] = 0;
  em.set(msg, 3 + psLen);
  return bigIntToBytes(modPow(bytesToBigInt(em), e, n), k);
}

const cryptoUtils = {
  md5,
  randomBytes(size = 16) {
    const arr = crypto.getRandomValues(new Uint8Array(size));
    let s = '';
    for (let i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, '0');
    return s;
  },
  aesEncrypt,
  rsaEncrypt,
};

Object.freeze(bufferUtils);
Object.freeze(cryptoUtils);

/* --------------------------- 全局 Buffer 垫片（部分源直接用 Buffer.from） --------------------------- */
function bufferFromValue(value, encoding) {
  if (value instanceof LxBuffer) return new LxBuffer(value);
  if (value instanceof Uint8Array) return new LxBuffer(value);
  if (value instanceof ArrayBuffer) return new LxBuffer(value);
  if (ArrayBuffer.isView && ArrayBuffer.isView(value)) {
    return new LxBuffer(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
  }
  if (Array.isArray(value)) return new LxBuffer(Uint8Array.from(value, (v) => Number(v) & 0xff));
  if (typeof value === 'string') {
    const enc = String(encoding || 'utf8').toLowerCase();
    if (enc === 'hex') return new LxBuffer(toBytes(value, 'hex'));
    if (enc === 'base64') return new LxBuffer(toBytes(value, 'base64'));
    if (enc === 'latin1' || enc === 'binary' || enc === 'ascii') {
      const out = new LxBuffer(value.length);
      for (let i = 0; i < value.length; i++) out[i] = value.charCodeAt(i) & 0xff;
      return out;
    }
    return new LxBuffer(new TextEncoder().encode(value));
  }
  return new LxBuffer(0);
}
class LxBuffer extends Uint8Array {
  static from(value, encoding) { return bufferFromValue(value, encoding); }
  static alloc(size, fill = 0, encoding) {
    const out = new LxBuffer(size);
    if (typeof fill === 'string') {
      const bytes = bufferFromValue(fill, encoding);
      for (let i = 0; i < size; i++) out[i] = bytes[i % bytes.length] || 0;
    } else {
      out.fill(Number(fill) & 0xff);
    }
    return out;
  }
  static allocUnsafe(size) { return new LxBuffer(size); }
  static isBuffer(value) { return value instanceof Uint8Array; }
  static byteLength(value, encoding) { return bufferFromValue(value, encoding).length; }
  static isEncoding(enc) { return /^(utf-?8|hex|base64|latin1|binary|ascii)$/i.test(String(enc || '')); }
  static concat(list, totalLength) {
    const parts = Array.from(list || [], (v) => bufferFromValue(v));
    const len = totalLength === undefined ? parts.reduce((n, v) => n + v.length, 0) : Number(totalLength);
    const out = new LxBuffer(len);
    let off = 0;
    for (const part of parts) {
      if (off >= len) break;
      const take = Math.min(part.length, len - off);
      out.set(part.subarray(0, take), off);
      off += take;
    }
    return out;
  }
  toString(encoding = 'utf8', start = 0, end = this.length) {
    const slice = this.subarray(start, end);
    const enc = String(encoding || 'utf8').toLowerCase();
    if (enc === 'utf8' || enc === 'utf-8') return new TextDecoder().decode(slice);
    if (enc === 'hex') return bytesToString(slice, 'hex');
    if (enc === 'base64') return bytesToString(slice, 'base64');
    if (enc === 'latin1' || enc === 'binary' || enc === 'ascii') {
      let out = '';
      for (let i = 0; i < slice.length; i++) out += String.fromCharCode(slice[i]);
      return out;
    }
    return new TextDecoder().decode(slice);
  }
}
function installBufferShim() {
  if (typeof globalThis.Buffer === 'function' && typeof globalThis.Buffer.from === 'function') return;
  globalThis.Buffer = LxBuffer;
}

/* ------------------------------ 超时工具 ------------------------------ */
/**
 * 给任意 Promise 加整体超时（无法真正中断源内部逻辑，但保证调用方不会永久挂起）
 * @param {Promise} promise
 * @param {number} ms
 * @param {string} label 超时提示前缀
 */
function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label + '超时（' + Math.round(ms / 1000) + ' 秒）')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// 解析播放地址的整体超时；歌词略短
const MUSIC_URL_TIMEOUT = 20000;
const LYRIC_TIMEOUT = 15000;

/* ------------------------------ 工具 ------------------------------ */
const hasHeader = (headers, name) =>
  Object.keys(headers || {}).some((k) => k.toLowerCase() === name.toLowerCase());

function createRequest(defaultTimeout = 15000) {
  return function request(url, options = {}, callback = () => {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout || defaultTimeout);
    (async () => {
      try {
        let method = (options.method || 'GET').toUpperCase();
        const headers = { ...(options.headers || {}) };
        let body = options.body;

        if (options.form) {
          const params = new URLSearchParams();
          for (const [k, v] of Object.entries(options.form)) params.append(k, v);
          body = params.toString();
          if (!hasHeader(headers, 'content-type')) headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }

        if (body !== undefined && typeof body !== 'string' && !(body instanceof Uint8Array) && !(body instanceof ArrayBuffer) && !(body instanceof URLSearchParams) && !(body instanceof FormData)) {
          if (!hasHeader(headers, 'content-type')) headers['Content-Type'] = 'application/json';
          body = JSON.stringify(body);
        }

        const res = await fetch(url, {
          method,
          headers,
          body: method === 'GET' || method === 'HEAD' ? undefined : body,
          signal: controller.signal,
          redirect: 'follow',
          credentials: 'omit',
        });

        const respType = String(options.responseType || '').toLowerCase();
        const contentType = String(res.headers.get('content-type') || '').toLowerCase();
        const wantBinary = respType === 'arraybuffer' || respType === 'buffer' || respType === 'blob'
          || /^(audio|video|image)\//.test(contentType);
        const respHeaders = {};
        res.headers.forEach((v, k) => { respHeaders[k] = v; });
        // 206 分段响应若未暴露 Content-Range，Content-Length 只是分段长度而非文件总长，避免误导校验
        if (res.status === 206 && !hasHeader(respHeaders, 'content-range')) {
          for (const key of Object.keys(respHeaders)) {
            if (key.toLowerCase() === 'content-length') delete respHeaders[key];
          }
        }
        let parsed;
        let raw = '';
        let bytes = 0;
        if (method === 'HEAD') {
          // HEAD 没有响应体，保持空内容类型兼容但不读取流
          if (wantBinary && respType !== 'text' && respType !== 'json') {
            parsed = new Uint8Array(0);
            if (respType === 'blob' && typeof Blob !== 'undefined') {
              parsed = new Blob([], { type: contentType || 'application/octet-stream' });
            }
          } else {
            parsed = '';
          }
        } else if (wantBinary && respType !== 'text' && respType !== 'json') {
          const buffer = await res.arrayBuffer();
          bytes = buffer.byteLength;
          parsed = new Uint8Array(buffer);
          if (respType === 'blob' && typeof Blob !== 'undefined') {
            parsed = new Blob([parsed], { type: contentType || 'application/octet-stream' });
          }
        } else {
          const text = await res.text();
          raw = text;
          bytes = new TextEncoder().encode(text).length;
          parsed = text;
          try { parsed = JSON.parse(text); } catch { /* keep text */ }
        }

        const resp = {
          statusCode: res.status,
          status: res.status,
          statusMessage: res.statusText,
          headers: respHeaders,
          body: parsed,
          raw: wantBinary ? '' : raw,
          bytes,
          rawBody: wantBinary ? parsed : undefined,
          url: res.url || url,
        };
        callback(null, resp, parsed);
      } catch (err) {
        const e = err && err.name === 'AbortError' ? new Error('请求超时') : err;
        callback(e, null);
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => controller.abort();
  };
}

/* --------------------------- lx 运行时 --------------------------- */
const EVENT_NAMES = {
  request: 'request',
  inited: 'inited',
  updateAlert: 'updateAlert',
  showConfigView: 'showConfigView',
};

function createLx(runtime) {
  // 冻结 lx 及其嵌套对象：源脚本无法篡改 API 表面（如替换 request 伪造其它源的请求）
  return Object.freeze({
    EVENT_NAMES: Object.freeze({ ...EVENT_NAMES }),
    version: '2.0.0',
    env: 'desktop',
    currentScriptInfo: runtime.meta || {},
    request: createRequest(),
    on(event, handler) {
      if (event === EVENT_NAMES.request) runtime.handler = handler;
      else if (event === 'request') runtime.handler = handler;
      else if (event === EVENT_NAMES.showConfigView || event === 'showConfigView') {
        runtime.configHandler = handler;
      }
    },
    send(event, data) {
      if (event === EVENT_NAMES.inited) {
        runtime.inited = data;
        if (runtime._resolveInited) runtime._resolveInited(data);
      } else if (event === EVENT_NAMES.updateAlert) {
        runtime.alert = data;
        try { runtime.onAlert && runtime.onAlert(data); } catch { /* ignore */ }
      } else if (event === EVENT_NAMES.showConfigView || event === 'showConfigView') {
        runtime.configView = data;
        if (runtime._resolveConfig) {
          const resolve = runtime._resolveConfig;
          runtime._resolveConfig = null;
          resolve(data);
        }
      }
    },
    utils: Object.freeze({
      buffer: bufferUtils,
      crypto: cryptoUtils,
    }),
  });
}

function parseMeta(code, fallbackName = '未命名源') {
  const meta = { name: fallbackName, description: '', author: '', version: '' };
  const block = code.slice(0, 2000);
  const grab = (key) => {
    const re = new RegExp('@' + key + '\\s+([^\\n\\r*]+)');
    const m = block.match(re);
    return m ? m[1].trim() : '';
  };
  meta.name = grab('name') || fallbackName;
  meta.description = grab('description');
  meta.author = grab('author');
  meta.version = grab('version');
  return meta;
}

export class LXSourceRuntime {
  constructor() {
    this.lx = null;
    this.handler = null;
    this.configHandler = null;
    this.inited = null;
    this.alert = null;
    this.configView = null;
    this.onAlert = null;
    this.meta = null;
    this._resolveInited = null;
    this._initedPromise = null;
    this._resolveConfig = null;
  }

  /**
   * 执行源码，返回可用运行时
   * @param {string} code
   * @param {object} meta
   */
  async load(code, meta = {}) {
    this.handler = null;
    this.configHandler = null;
    this.inited = null;
    this.alert = null;
    this.configView = null;
    this._resolveInited = null;
    this._resolveConfig = null;
    this.meta = meta;
    this._initedPromise = new Promise((resolve) => { this._resolveInited = resolve; });
    installBufferShim();

    this.lx = createLx(this);
    // 源码通过 globalThis.lx 读取宿主能力
    globalThis.lx = this.lx;

    const runner = new Function(
      code + '\n//# sourceURL=lx-source-' + encodeURIComponent(meta.name || 'custom') + '.js'
    );
    runner();

    // 等待 inited：已同步发送则立即完成；部分源需要先异步拉取平台/用户信息再发送
    await Promise.race([this._initedPromise, new Promise((r) => setTimeout(r, 5500))]);

    if (typeof this.handler !== 'function') {
      throw new Error('该脚本没有注册 request 处理器（可能不是 LX 自定义源）');
    }
    return this;
  }

  /** 支持的音乐源 key 列表 */
  get sources() {
    const s = this.inited && this.inited.sources;
    if (s && typeof s === 'object') return Object.keys(s);
    return ['kw', 'kg', 'tx', 'wy', 'mg'];
  }

  /** 某源支持的动作与音质 */
  getSourceInfo(key) {
    const s = this.inited && this.inited.sources && this.inited.sources[key];
    if (!s) {
      return {
        actions: ['musicUrl'],
        qualitys: ['128k', '320k', 'flac', 'flac24bit'],
        actionQualitys: {},
        defaultQuality: '',
      };
    }
    const rawActions = Array.isArray(s.actions) ? s.actions : [];
    const actions = [];
    const actionQualitys = {};
    for (const a of rawActions) {
      if (typeof a === 'string') actions.push(a);
      else if (a && typeof a === 'object' && a.action) {
        actions.push(a.action);
        if (Array.isArray(a.qualitys)) actionQualitys[a.action] = a.qualitys.slice();
      }
    }
    if (!actions.length) actions.push('musicUrl');
    let qualitys = s.qualitys;
    if (!Array.isArray(qualitys) || !qualitys.length) {
      qualitys = actionQualitys.musicUrl || actionQualitys.musicSearch || actionQualitys.search;
    }
    if (!Array.isArray(qualitys) || !qualitys.length) qualitys = ['128k'];
    return {
      actions,
      qualitys: qualitys.filter((q) => typeof q === 'string'),
      actionQualitys,
      defaultQuality: typeof s.defaultQuality === 'string' ? s.defaultQuality : '',
    };
  }

  supports(action, key) {
    return this.getSourceInfo(key).actions.includes(action);
  }

  /** 通用动作调用：统一组装 info 并加超时 */
  async callAction(action, { source, musicInfo, quality, keyword, page, limit, extra, timeout = 15000 } = {}) {
    if (!this.handler) throw new Error('源尚未初始化');
    // 保证脚本内延迟读取的 globalThis.lx.utils 指向有效的运行时
    globalThis.lx = this.lx;
    const info = {};
    if (musicInfo !== undefined) info.musicInfo = musicInfo;
    if (quality !== undefined) info.type = quality;
    if (keyword !== undefined) info.keyword = keyword;
    if (page !== undefined) info.page = page;
    if (limit !== undefined) {
      info.limit = limit;
      info.pagesize = limit;
    }
    if (extra && typeof extra === 'object') {
      for (const [k, v] of Object.entries(extra)) {
        if (info[k] === undefined && v !== undefined) info[k] = v;
      }
    }
    const result = await withTimeout(
      Promise.resolve(this.handler({ source, action, info })),
      timeout,
      action === 'musicUrl' ? '源解析' : action === 'lyric' ? '歌词获取' : '源请求'
    );
    return result;
  }

  /** 调用 musicUrl（带整体超时，防止源内部挂起导致界面卡死）
   * @param {{source:string, quality?:string, musicInfo:object, timeout?:number}} opts timeout 可选，毫秒 */
  async getMusicUrl({ source, quality = '128k', musicInfo, timeout = MUSIC_URL_TIMEOUT }) {
    const result = await this.callAction('musicUrl', { source, musicInfo, quality, timeout });
    let url = result;
    if (url && typeof url === 'object' && typeof url.url === 'string') url = url.url;
    if (typeof url !== 'string' || !url.trim()) throw new Error('源返回的播放地址无效');
    url = url.trim();
    if (url.startsWith('//')) url = 'https:' + url;
    if (!/^https?:\/\//i.test(url)) throw new Error('源返回的播放地址无效');
    return url;
  }

  /** 调用 lyric（若源支持），带整体超时 */
  async getLyric({ source, musicInfo }) {
    const info = this.getSourceInfo(source);
    if (!info.actions.includes('lyric')) throw new Error('该源不支持歌词');
    const result = await this.callAction('lyric', { source, musicInfo, timeout: LYRIC_TIMEOUT });
    if (typeof result === 'string') return { lrc: result, trans: '' };
    if (result && typeof result === 'object') {
      const lrc = result.lyric || result.lrc || result.tlyric || '';
      if (lrc) {
        return {
          lrc,
          trans: result.trans || result.tlyric || result.translation || '',
        };
      }
    }
    throw new Error('源未返回歌词');
  }

  /** 调用源搜索（search / musicSearch 动作），返回原始结果供上层归一化 */
  async search({ source, keyword, page = 1, limit = 20, timeout = 15000 }) {
    const info = this.getSourceInfo(source);
    const action = info.actions.includes('search')
      ? 'search'
      : info.actions.includes('musicSearch') ? 'musicSearch' : '';
    if (!action) throw new Error('该源不支持搜索');
    return this.callAction(action, {
      source,
      keyword,
      page,
      limit,
      timeout,
      extra: { type: 'music', filter: 'name' },
    });
  }

  /** 调用 pic 动作获取封面地址（仅接受 http(s) 地址） */
  async getPic({ source, musicInfo, timeout = 12000 }) {
    const info = this.getSourceInfo(source);
    if (!info.actions.includes('pic')) throw new Error('该源不支持封面');
    const result = await this.callAction('pic', { source, musicInfo, timeout });
    let url = '';
    if (typeof result === 'string') url = result.trim();
    else if (result && typeof result === 'object') {
      const v = result.url || result.pic || result.cover || result.img || '';
      if (typeof v === 'string') url = v.trim();
    }
    if (url.startsWith('//')) url = 'https:' + url;
    if (!/^https?:\/\//i.test(url)) throw new Error('源未返回封面地址');
    return url;
  }

  /** 请求源的配置视图（showConfigView 事件；源若未提供则抛错） */
  async requestConfigView(timeout = 5000) {
    if (typeof this.configHandler !== 'function') throw new Error('该源没有提供配置界面');
    globalThis.lx = this.lx;
    this.configView = null;
    let timer;
    const viewPromise = new Promise((resolve, reject) => {
      this._resolveConfig = resolve;
      timer = setTimeout(() => {
        if (this._resolveConfig === resolve) this._resolveConfig = null;
        reject(new Error('读取源配置超时'));
      }, timeout);
    });
    try {
      await Promise.resolve(this.configHandler({}));
      const view = await viewPromise;
      if (!view || typeof view !== 'object') throw new Error('源返回的配置视图无效');
      return view;
    } finally {
      clearTimeout(timer);
      this._resolveConfig = null;
    }
  }

}

/* --------------------------- 导入源存储 --------------------------- */
export function loadStoredSources() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

export function saveStoredSources(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    // localStorage 配额超限等：不抛出，由调用方决定回滚或提示
    return false;
  }
}

export function makeSourceRecord(code, extra = {}) {
  const meta = parseMeta(code, extra.name);
  return {
    id: extra.id || 'src_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: extra.name || meta.name,
    meta,
    code,
    addedAt: Date.now(),
    enabled: extra.enabled !== false,
  };
}

export { parseMeta };
