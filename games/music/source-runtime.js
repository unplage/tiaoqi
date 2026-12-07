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
  from: (data, format) => toBytes(data, format),
  bufToString: (buf, format) => bytesToString(buf, format),
};

const cryptoUtils = {
  md5,
  randomBytes(size = 16) {
    const arr = crypto.getRandomValues(new Uint8Array(size));
    let s = '';
    for (let i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, '0');
    return s;
  },
  aesEncrypt() { throw new Error('浏览器版暂不支持 AES（该源需要额外加密库）'); },
  rsaEncrypt() { throw new Error('浏览器版暂不支持 RSA（该源需要额外加密库）'); },
};

Object.freeze(bufferUtils);
Object.freeze(cryptoUtils);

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

        const text = await res.text();
        let parsed = text;
        try { parsed = JSON.parse(text); } catch { /* keep text */ }

        const respHeaders = {};
        res.headers.forEach((v, k) => { respHeaders[k] = v; });
        const resp = {
          statusCode: res.status,
          status: res.status,
          statusMessage: res.statusText,
          headers: respHeaders,
          body: parsed,
          url: res.url || url,
        };
        callback(null, resp);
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
const EVENT_NAMES = { request: 'request', inited: 'inited', updateAlert: 'updateAlert' };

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
    },
    send(event, data) {
      if (event === EVENT_NAMES.inited) {
        runtime.inited = data;
        if (runtime._resolveInited) runtime._resolveInited(data);
      } else if (event === EVENT_NAMES.updateAlert) {
        runtime.alert = data;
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
    this.inited = null;
    this.alert = null;
    this.meta = null;
    this._resolveInited = null;
    this._initedPromise = null;
  }

  /**
   * 执行源码，返回可用运行时
   * @param {string} code
   * @param {object} meta
   */
  async load(code, meta = {}) {
    this.handler = null;
    this.inited = null;
    this.alert = null;
    this.meta = meta;
    this._initedPromise = new Promise((resolve) => { this._resolveInited = resolve; });

    this.lx = createLx(this);
    // 源码通过 globalThis.lx 读取宿主能力
    globalThis.lx = this.lx;

    const runner = new Function(
      code + '\n//# sourceURL=lx-source-' + encodeURIComponent(meta.name || 'custom') + '.js'
    );
    runner();

    // 等待 inited：已同步发送则立即完成，否则最多等 3 秒
    await Promise.race([this._initedPromise, new Promise((r) => setTimeout(r, 3000))]);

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
    if (!s) return { actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac'] };
    const actions = (s.actions || []).map((a) => (typeof a === 'string' ? a : a && a.action)).filter(Boolean);
    let qualitys = s.qualitys;
    if (!Array.isArray(qualitys)) {
      const act = (s.actions || []).find((a) => a && a.action === 'musicUrl') || {};
      qualitys = act.qualitys;
    }
    return { actions: actions.length ? actions : ['musicUrl'], qualitys: Array.isArray(qualitys) && qualitys.length ? qualitys : ['128k'] };
  }

  /** 调用 musicUrl（带整体超时，防止源内部挂起导致界面卡死）
   * @param {{source:string, quality?:string, musicInfo:object, timeout?:number}} opts timeout 可选，毫秒 */
  async getMusicUrl({ source, quality = '128k', musicInfo, timeout = MUSIC_URL_TIMEOUT }) {
    if (!this.handler) throw new Error('源尚未初始化');
    // 保证脚本内延迟读取的 globalThis.lx.utils 指向有效的运行时
    globalThis.lx = this.lx;
    const result = await withTimeout(
      Promise.resolve(this.handler({
        source,
        action: 'musicUrl',
        info: { type: quality, musicInfo },
      })),
      timeout,
      '源解析'
    );
    if (typeof result !== 'string' || !/^https?:\/\//i.test(result)) {
      throw new Error('源返回的播放地址无效');
    }
    return result;
  }

  /** 调用 lyric（若源支持），带整体超时 */
  async getLyric({ source, musicInfo }) {
    if (!this.handler) throw new Error('源尚未初始化');
    const info = this.getSourceInfo(source);
    if (!info.actions.includes('lyric')) throw new Error('该源不支持歌词');
    globalThis.lx = this.lx;
    const result = await withTimeout(
      Promise.resolve(this.handler({
        source,
        action: 'lyric',
        info: { musicInfo },
      })),
      LYRIC_TIMEOUT,
      '歌词获取'
    );
    if (typeof result === 'string') return { lrc: result, trans: '' };
    if (result && typeof result === 'object') {
      const lrc = result.lyric || result.lrc || result.tlyric || '';
      if (lrc) return { lrc, trans: result.trans || result.tlyric || '' };
    }
    throw new Error('源未返回歌词');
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
