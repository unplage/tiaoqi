/*
 * 音频缓存存储（IndexedDB，失败时降级为内存）
 * 记录：{ key, name, singer, album, source, cover, blob, mime, ext, size, quality, via, savedAt, ... }
 */
const DB_NAME = 'lumen-music';
const DB_VERSION = 1;
const STORE = 'tracks';

const memory = new Map();
let dbPromise = null;

function canUseIDB() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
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

/**
 * 写入缓存记录。
 * @returns {Promise<{persisted: boolean, reason?: string}>}
 *   persisted=true 表示已持久化到 IndexedDB；
 *   persisted=false 表示仅存于内存（刷新即丢失），reason 说明原因。
 */
export async function putCachedTrack(rec) {
  const db = await openDB();
  if (!db) {
    memory.set(rec.key, rec);
    return { persisted: false, reason: 'IndexedDB 不可用，已仅存内存' };
  }
  try {
    await requestDone(db.transaction(STORE, 'readwrite').objectStore(STORE).put(rec));
    return { persisted: true };
  } catch (e) {
    memory.set(rec.key, rec);
    const reason = e?.name === 'QuotaExceededError'
      ? '存储空间不足'
      : (e?.message || e?.name || '写入失败');
    return { persisted: false, reason };
  }
}

export async function getCachedTrack(key) {
  const db = await openDB();
  if (!db) return memory.get(key) || null;
  try {
    return (await requestDone(db.transaction(STORE, 'readonly').objectStore(STORE).get(key))) || memory.get(key) || null;
  } catch {
    return memory.get(key) || null;
  }
}

export async function getAllCachedTracks() {
  const db = await openDB();
  let list = [];
  if (db) {
    try {
      list = (await requestDone(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())) || [];
    } catch {
      list = [];
    }
  }
  if (!list.length && memory.size) list = Array.from(memory.values());
  return list;
}

/** 仅统计数量（走 IDB count()，不载入任何 blob，适合启动时刷新角标） */
export async function countCachedTracks() {
  const db = await openDB();
  if (!db) return memory.size;
  try {
    return await requestDone(db.transaction(STORE, 'readonly').objectStore(STORE).count());
  } catch {
    return memory.size;
  }
}

export async function deleteCachedTrack(key) {
  memory.delete(key);
  const db = await openDB();
  if (!db) return;
  try {
    await requestDone(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key));
  } catch {
    /* ignore */
  }
}
