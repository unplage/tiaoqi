/*
 * 导出文件名模板（纯逻辑，可在 Node 中验证）
 * 支持变量：{singer} {title} {album} {quality} {source}
 * 重名策略：browser（交给浏览器） / timestamp（追加时间） / songid（追加平台与歌曲ID）
 */

export const DEFAULT_FILENAME_TEMPLATE = '{singer} - {title}';
export const DEFAULT_FILENAME_CONFLICT = 'browser';
export const FILENAME_TOKENS = ['singer', 'title', 'album', 'quality', 'source'];
export const FILENAME_CONFLICTS = ['browser', 'timestamp', 'songid'];

function pad(n) { return String(n).padStart(2, '0'); }

export function formatStamp(ms) {
  const d = new Date(Number(ms) || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
}

export function sanitizeBase(s) {
  return String(s || '')
    .replace(/[\\/:*?"<>|\n\r\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 120) || 'music';
}

export function renderTrackBase(rec, opts = {}) {
  const template = String(opts.template || DEFAULT_FILENAME_TEMPLATE);
  const conflict = FILENAME_CONFLICTS.includes(opts.conflict) ? opts.conflict : DEFAULT_FILENAME_CONFLICT;
  const tokens = {
    singer: rec?.singer || '',
    title: rec?.name || rec?.title || '',
    album: rec?.album || '',
    quality: opts.qualityLabel || rec?.quality || '',
    source: rec?.source || '',
  };
  let base = template.replace(/\{(\w+)\}/g, (m, key) => (key in tokens ? tokens[key] : m));
  if (!base.trim() || /^[\s\-–—·]+$/.test(base.trim())) base = [tokens.singer, tokens.title].filter(Boolean).join(' - ');
  if (conflict === 'timestamp') {
    const stamp = formatStamp(opts.now || rec?.savedAt || Date.now());
    if (stamp) base += ' ' + stamp;
  } else if (conflict === 'songid') {
    const id = rec?.id || rec?.hash || rec?.mid || rec?.songmid || '';
    const suffix = [rec?.source || '', id].filter(Boolean).join('-').slice(0, 24);
    if (suffix) base += ' [' + suffix + ']';
  }
  return sanitizeBase(base);
}
