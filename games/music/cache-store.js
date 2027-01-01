/*
 * 音频缓存存储
 * - 元数据走独立 meta store（不含音频 blob）：算总量/渲染缓存库不再全量读取音频，
 *   解决缓存变大后每次写入都把所有 blob 读进内存的性能/内存问题
 * - 音频本体优先写 OPFS 文件（可流式写入、不占 IndexedDB 配额），失败回落 IndexedDB tracks store
 * - 全部不可用时降级为内存 Map（刷新即丢失）
 * 记录：{ key, name, singer, album, source, cover, coverBlob?, blob?, mime, ext, size,
 *         quality, via, savedAt, hasBlob, opfsPath, ... }
 */
const DB_NAME = 'lumen-music';
const DB_VERSION = 2;
const STORE = 'tracks'; // 完整记录（含 blob，OPFS 不可用时的回落 + 旧版本数据）
const META = 'meta';    // 仅元数据（含 coverBlob，不含音频 blob）
const OPFS_DIR = 'lumen-audio';

const MB = 1024 * 1024;
const DEFAULT_BUDGET = 500 * MB;   // 无配额信息时的默认总预算
const MAX_BUDGET = 4 * 1024 * MB;  // 预算上限

const memory = new Map();
let dbPromise = null;
let budgetPromise = null;
let opfsSupported = null; // null=未探测

function canUseIDB() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function canUseOpfs() {
  if (opfsSupported !== null) return opfsSupported;
  try {
    opfsSupported = typeof navigator !== 'undefined'
      && !!navigator.storage
      && typeof navigator.storage.getDirectory === 'function';
  } catch {
    opfsSupported = false;
  }
  return opfsSupported;
}

function openDB() {
  if (!canUseIDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function requestDone(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, store, mode) {
  return db.transaction(store, mode).objectStore(store);
}

/* ------------------------------ OPFS ------------------------------ */
function djb2(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function opfsName(key) {
  const safe = String(key).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96) || 'track';
  return safe + '_' + djb2(String(key)) + '.bin';
}

async function opfsDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(OPFS_DIR, { create: true });
}

async function opfsWrite(key, blob) {
  const dir = await opfsDir();
  const name = opfsName(key);
  const fh = await dir.getFileHandle(name, { create: true });
  if (typeof fh.createWritable !== 'function') {
    opfsSupported = false;
    throw new Error('当前浏览器不支持 OPFS 写入');
  }
  const w = await fh.createWritable();
  try {
    await w.write(blob);
    await w.close();
  } catch (e) {
    try { await w.abort(); } catch { /* ignore */ }
    throw e;
  }
  return name;
}

async function opfsRead(name) {
  const dir = await opfsDir();
  const fh = await dir.getFileHandle(name);
  return await fh.getFile();
}

async function opfsRemove(name) {
  try {
    const dir = await opfsDir();
    await dir.removeEntry(name);
  } catch { /* ignore */ }
}

/* ------------------------------ 元数据 ------------------------------ */
/** 从完整记录派生元数据（剥离音频 blob，保留 coverBlob 等小字段） */
function makeMeta(rec, extra = {}) {
  const { blob, ...rest } = rec;
  return { ...rest, ...extra };
}

async function putMeta(meta) {
  const db = await openDB();
  if (!db) return false;
  try {
    await requestDone(tx(db, META, 'readwrite').put(meta));
    return true;
  } catch {
    return false;
  }
}

/** 旧版本（v1，只有 tracks）一次性回填 meta：逐条游标读取，避免同时驻留全部 blob */
async function backfillMeta(db) {
  const metas = [];
  await new Promise((resolve) => {
    let req;
    try {
      req = tx(db, STORE, 'readonly').openCursor();
    } catch {
      resolve();
      return;
    }
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) { resolve(); return; }
      try { metas.push(makeMeta(cur.value, { hasBlob: true, opfsPath: '' })); } catch { /* ignore */ }
      cur.continue();
    };
    req.onerror = () => resolve();
  });
  if (metas.length) {
    try {
      const transaction = db.transaction(META, 'readwrite');
      const store = transaction.objectStore(META);
      for (const m of metas) store.put(m);
      await new Promise((resolve) => {
        transaction.oncomplete = resolve;
        transaction.onerror = resolve;
        transaction.onabort = resolve;
      });
    } catch { /* ignore */ }
  }
  return metas;
}

/**
 * 读取全部缓存元数据（不含音频 blob）。
 * 旧数据自动回填 meta；内存回落记录一并合并。
 * @returns {Promise<Array>}
 */
export async function getCacheMetaList() {
  const db = await openDB();
  let list = [];
  if (db) {
    try {
      list = (await requestDone(tx(db, META, 'readonly').getAll())) || [];
    } catch {
      list = [];
    }
    if (!list.length) {
      let legacy = 0;
      try { legacy = await requestDone(tx(db, STORE, 'readonly').count()) || 0; } catch { legacy = 0; }
      if (legacy > 0) list = await backfillMeta(db);
    }
  }
  if (memory.size) {
    const seen = new Set(list.map((m) => m.key));
    for (const rec of memory.values()) {
      if (seen.has(rec.key)) continue;
      list.push(makeMeta(rec, { hasBlob: true, opfsPath: '' }));
    }
  }
  return list;
}

/**
 * 缓存总预算（动态）：按浏览器存储配额的 60% 估算，
 * 默认至少 500MB、最多 4GB；无配额信息时用 500MB。
 * 结果缓存（配额在页面生命周期内不会变）。
 * @returns {Promise<number>} 字节数
 */
export function getCacheBudget() {
  if (!budgetPromise) {
    budgetPromise = (async () => {
      try {
        const est = typeof navigator !== 'undefined' && navigator.storage?.estimate
          ? await navigator.storage.estimate()
          : null;
        const quota = Number(est?.quota) || 0;
        if (quota > 0) {
          const soft = Math.floor(quota * 0.6);
          const budget = soft >= DEFAULT_BUDGET ? Math.min(soft, MAX_BUDGET) : Math.floor(quota * 0.8);
          return Math.max(64 * MB, Math.min(budget, MAX_BUDGET));
        }
      } catch { /* ignore */ }
      return DEFAULT_BUDGET;
    })();
  }
  return budgetPromise;
}

/* ------------------------------ 写入 ------------------------------ */
/**
 * 写入缓存记录（音频优先 OPFS，回落 IndexedDB，再回落内存）。
 * @returns {Promise<{persisted: boolean, reason?: string, via?: string}>}
 *   persisted=true 表示已持久化；persisted=false 表示仅存内存（刷新即丢失）。
 */
export async function putCachedTrack(rec) {
  const db = await openDB();

  // 1) OPFS 优先：音频不占 IndexedDB 配额，写入走文件流
  if (canUseOpfs() && rec.blob) {
    let name = null;
    try {
      name = await opfsWrite(rec.key, rec.blob);
      const meta = makeMeta(rec, { hasBlob: false, opfsPath: name });
      if (db) {
        await requestDone(tx(db, META, 'readwrite').put(meta));
        // 升级路径：清掉旧版 tracks 里的完整记录，避免双份占用
        try { await requestDone(tx(db, STORE, 'readwrite').delete(rec.key)); } catch { /* ignore */ }
        memory.delete(rec.key);
        return { persisted: true, via: 'opfs' };
      }
      // 无 IndexedDB：文件已写入，但索引只能放内存
      memory.set(rec.key, rec);
      return { persisted: false, reason: 'IndexedDB 不可用，索引仅存内存（音频文件已写入）', via: 'opfs' };
    } catch {
      if (name) await opfsRemove(name);
      // 落到 IndexedDB 分支继续
    }
  }

  // 2) IndexedDB 完整记录
  if (!db) {
    memory.set(rec.key, rec);
    return { persisted: false, reason: 'IndexedDB 不可用，已仅存内存' };
  }
  try {
    await requestDone(tx(db, STORE, 'readwrite').put(rec));
    // meta 失败不致命：getCachedTrack/countCachedTracks 有 tracks 兜底
    try {
      await requestDone(tx(db, META, 'readwrite').put(makeMeta(rec, { hasBlob: true, opfsPath: '' })));
    } catch { /* ignore */ }
    return { persisted: true, via: 'idb' };
  } catch (e) {
    memory.set(rec.key, rec);
    const reason = e?.name === 'QuotaExceededError'
      ? '存储空间不足'
      : (e?.message || e?.name || '写入失败');
    return { persisted: false, reason };
  }
}

/* ------------------------------ 读取 ------------------------------ */
/** 读取完整记录（含 blob；OPFS 记录会读文件挂回 blob）。meta/文件缺失时返回无 blob 记录或 null。 */
export async function getCachedTrack(key) {
  const mem = memory.get(key);
  if (mem) return mem;
  const db = await openDB();
  if (!db) return null;

  let meta = null;
  try { meta = (await requestDone(tx(db, META, 'readonly').get(key))) || null; } catch { meta = null; }

  if (meta?.opfsPath) {
    try {
      const file = await opfsRead(meta.opfsPath);
      return { ...meta, blob: file };
    } catch {
      return null; // 文件丢失/不可读 → 调用方回退联网
    }
  }

  try {
    const rec = (await requestDone(tx(db, STORE, 'readonly').get(key))) || null;
    if (rec) return rec;
  } catch { /* ignore */ }

  return meta || null;
}

/** 仅判断是否存在（读小体积 meta，不碰音频 blob） */
export async function hasCachedTrack(key) {
  if (memory.has(key)) return true;
  const db = await openDB();
  if (!db) return false;
  try { if (await requestDone(tx(db, META, 'readonly').get(key))) return true; } catch { /* ignore */ }
  try { if (await requestDone(tx(db, STORE, 'readonly').get(key))) return true; } catch { /* ignore */ }
  return false;
}

/** 仅统计数量（优先 meta count，不载入 blob，适合启动时刷新角标） */
export async function countCachedTracks() {
  const db = await openDB();
  if (!db) return memory.size;
  try {
    const n = await requestDone(tx(db, META, 'readonly').count()) || 0;
    if (n > 0) return n;
  } catch { /* ignore */ }
  try {
    const n = await requestDone(tx(db, STORE, 'readonly').count()) || 0;
    if (n > 0) return n;
  } catch { /* ignore */ }
  return memory.size;
}

/* ------------------------------ 删除 ------------------------------ */
export async function deleteCachedTrack(key) {
  memory.delete(key);
  const db = await openDB();
  if (!db) return;
  let meta = null;
  try { meta = (await requestDone(tx(db, META, 'readonly').get(key))) || null; } catch { /* ignore */ }
  if (meta?.opfsPath) await opfsRemove(meta.opfsPath);
  try { await requestDone(tx(db, META, 'readwrite').delete(key)); } catch { /* ignore */ }
  try { await requestDone(tx(db, STORE, 'readwrite').delete(key)); } catch { /* ignore */ }
}

/* ------------------------------ OPFS 分片（Range 断点续传） ------------------------------ */
function partialOpfsName(key) {
  const safe = String(key).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'part';
  return '_part_' + safe + '_' + djb2(String(key)) + '.part';
}

export function canUsePartials() {
  return canUseOpfs();
}

export async function getPartialSize(key) {
  if (!canUseOpfs()) return 0;
  try {
    const dir = await opfsDir();
    const fh = await dir.getFileHandle(partialOpfsName(key));
    const file = await fh.getFile();
    return file.size || 0;
  } catch {
    return 0;
  }
}

export async function appendPartial(key, data) {
  if (!canUseOpfs()) return false;
  const dir = await opfsDir();
  const name = partialOpfsName(key);
  let size = 0;
  try {
    const old = await dir.getFileHandle(name);
    size = (await old.getFile()).size || 0;
  } catch { /* 新文件 */ }
  const fh = await dir.getFileHandle(name, { create: true });
  if (typeof fh.createWritable !== 'function') {
    opfsSupported = false;
    return false;
  }
  const w = await fh.createWritable({ keepExistingData: size > 0 });
  try {
    if (size > 0 && typeof w.seek === 'function') await w.seek(size);
    await w.write(data);
    await w.close();
  } catch (e) {
    try { await w.abort(); } catch { /* ignore */ }
    throw e;
  }
  return true;
}

export async function readPartialBlob(key) {
  if (!canUseOpfs()) return null;
  try {
    const dir = await opfsDir();
    const fh = await dir.getFileHandle(partialOpfsName(key));
    const file = await fh.getFile();
    return file.size > 0 ? file : null;
  } catch {
    return null;
  }
}

export async function deletePartial(key) {
  if (!canUseOpfs()) return;
  try {
    const dir = await opfsDir();
    await dir.removeEntry(partialOpfsName(key));
  } catch { /* ignore */ }
}
