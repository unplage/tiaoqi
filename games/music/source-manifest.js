/*
 * 自定义源 manifest 检查（纯逻辑，可在 Node 中验证）
 * 兼容 LX 源文件头部的 @name/@version/@author/@description，
 * 并识别可选的 @protocol / @minVersion / @minClientVersion。
 */

export const LX_CLIENT_VERSION = '2.0.0';
export const KNOWN_PROTOCOLS = ['lx', 'lx-custom', 'lx-custom-source', 'lx-source'];

export function parseVersion(v) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+][\w.-]+)?$/i.exec(String(v || '').trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)];
}

export function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function grab(block, keys) {
  for (const key of keys) {
    const re = new RegExp('@' + key + '\\s+([^\\r\\n*]+)', 'i');
    const m = block.match(re);
    if (m && m[1].trim()) return m[1].trim();
  }
  return '';
}

export function parseSourceManifest(code, base = {}) {
  const block = String(code || '').slice(0, 4000);
  const protocolRaw = grab(block, ['protocol', 'schema']);
  return {
    name: grab(block, ['name']) || base.name || '',
    description: grab(block, ['description']) || base.description || '',
    author: grab(block, ['author']) || base.author || '',
    version: grab(block, ['version']) || base.version || '',
    protocol: protocolRaw || '',
    protocolNorm: protocolRaw.toLowerCase().replace(/^lx[-_]?/, 'lx-'),
    minClientVersion: grab(block, ['minClientVersion', 'minVersion', 'requireVersion', 'requireClientVersion']) || base.minClientVersion || '',
  };
}

/**
 * @param {{code?:string, meta?:object}} source 源记录
 * @param {string} clientVersion 当前客户端版本
 * @returns {{manifest:object, warnings:string[], errors:string[], ok:boolean, summary:string}}
 */
export function inspectSourceManifest(source, clientVersion = LX_CLIENT_VERSION) {
  const manifest = parseSourceManifest(source?.code, source?.meta || source || {});
  const warnings = [];
  const errors = [];

  if (!manifest.version) {
    warnings.push('未声明 @version，无法判断源版本');
  } else if (!parseVersion(manifest.version)) {
    warnings.push('版本号格式异常：' + manifest.version);
  }

  if (!manifest.protocol) {
    warnings.push('未声明 @protocol，按 LX 自定义源协议兼容运行');
  } else {
    const p = manifest.protocol.toLowerCase();
    const norm = p.replace(/^lx[-_]?/, 'lx-');
    const ok = KNOWN_PROTOCOLS.includes(p) || KNOWN_PROTOCOLS.includes(norm) || /^lx/.test(p);
    if (!ok) warnings.push('协议「' + manifest.protocol + '」不在已知兼容列表（' + KNOWN_PROTOCOLS.join(' / ') + '）');
  }

  if (manifest.minClientVersion) {
    const min = parseVersion(manifest.minClientVersion);
    if (!min) {
      warnings.push('最低客户端版本格式异常：' + manifest.minClientVersion);
    } else {
      const cmp = compareVersions(manifest.minClientVersion, clientVersion);
      if (cmp !== null && cmp > 0) {
        errors.push('要求客户端 ≥ ' + manifest.minClientVersion + '，当前 ' + clientVersion);
      }
    }
  }

  const parts = [];
  if (manifest.protocol) parts.push('协议 ' + manifest.protocol);
  else parts.push('协议未声明');
  if (manifest.minClientVersion) parts.push('最低客户端 ' + manifest.minClientVersion);
  if (manifest.version) parts.push('版本 ' + manifest.version);
  return {
    manifest,
    warnings,
    errors,
    ok: errors.length === 0 && warnings.length === 0,
    summary: parts.join(' · '),
  };
}
