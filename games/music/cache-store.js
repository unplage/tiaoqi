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

export async function putCachedTrack(rec) {
  const db = await openDB();
  if (!db) {
    memory.set(rec.key, rec);
    return rec;
  }
  try {
    await requestDone(db.transaction(STORE, 'readwrite').objectStore(STORE).put(rec));
  } catch {
    memory.set(rec.key, rec);
  }
  return rec;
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
