/*
 * 下载续传纯逻辑：Content-Range 解析、Range 请求头、分片键。
 * 不依赖 DOM / 网络，可直接在 Node 中验证。
 */

export function parseContentRange(header) {
  if (!header) return null;
  const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(String(header).trim());
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  const total = m[3] === '*' ? 0 : Number(m[3]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  if (total && end >= total) return null;
  return { start, end, total, length: end - start + 1 };
}

/** 已知总大小时校验是否收齐；总大小未知时视为通过 */
export function isCompleteDownload(loaded, total) {
  const n = Number(loaded) || 0;
  const t = Number(total) || 0;
  return t <= 0 || n >= t;
}

export function buildRangeHeaders(offset) {
  const n = Number(offset) || 0;
  if (n <= 0) return {};
  return { Range: 'bytes=' + Math.floor(n) + '-' };
}

function hashStr(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function partialKeyFor(item, url) {
  const key = String(item?.key || 'track');
  const u = String(url || '');
  return key + '@' + hashStr(u);
}

/** 支持 206 时计算已下载初始偏移；服务端忽略 Range 返回 200 时从 0 重下 */
export function resumeOffsetFor(res, prevSize) {
  const prev = Math.max(0, Number(prevSize) || 0);
  if (!prev) return { offset: 0, total: Number(res?.headers?.get?.('content-length')) || 0, resume: false };
  if (res.status === 206) {
    const cr = parseContentRange(res.headers?.get?.('content-range'));
    if (cr && cr.start === prev) {
      return { offset: prev, total: cr.total || 0, resume: true };
    }
    if (cr) return { offset: 0, total: cr.total || 0, resume: false, restart: true };
  }
  if (res.status === 416) return { offset: 0, total: 0, resume: false, restart: true, status: 416 };
  const len = Number(res.headers?.get?.('content-length')) || 0;
  return { offset: 0, total: len, resume: false, restart: true };
}
