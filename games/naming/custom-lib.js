/*
 * 字斟名酌 · 自定义字库插件
 * 可选加载：从一、二级字补充表中挑选未进入 500 字库的字，补充本地释义与标签。
 * 数据独立保存在本机，不修改内置 data.js，可随时停用、删除或整体导入导出。
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'tiaoqi.naming.custom.v1';
  var VERSION = 1;
  var MAX_CHARS = 120;

  function engine() {
    return root.NamingEngine || null;
  }

  function defaultState() {
    return { version: VERSION, enabled: true, chars: [] };
  }

  function normalizeState(raw) {
    var value = raw && typeof raw === 'object' ? raw : {};
    var E = engine();
    var chars = E && E.normalizeCustomChars ? E.normalizeCustomChars(Array.isArray(value.chars) ? value.chars : []) : [];
    return {
      version: VERSION,
      enabled: value.enabled !== false,
      chars: chars.slice(0, MAX_CHARS)
    };
  }

  function storageOf(storage) {
    if (storage) return storage;
    try {
      return root.localStorage || null;
    } catch (err) {
      return null;
    }
  }

  function load(storage) {
    var store = storageOf(storage);
    if (!store) return defaultState();
    try {
      var raw = store.getItem(STORAGE_KEY);
      return raw ? normalizeState(JSON.parse(raw)) : defaultState();
    } catch (err) {
      return defaultState();
    }
  }

  function save(state, storage) {
    var clean = normalizeState(state);
    var store = storageOf(storage);
    if (!store) return clean;
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch (err) {
      /* 本地存储不可用时保持当前会话 */
    }
    return clean;
  }

  function activeChars(state) {
    var clean = state && Array.isArray(state.chars) ? state : { enabled: true, chars: [] };
    return clean.enabled !== false ? clean.chars.slice() : [];
  }

  function upsertChar(state, raw, storage) {
    var E = engine();
    if (!E || !E.validateCustomChar) return { ok: false, error: '引擎未提供自定义字校验接口。', state: normalizeState(state) };
    var checked = E.validateCustomChar(raw);
    var current = normalizeState(state);
    if (!checked.ok) return { ok: false, error: checked.error, state: current };
    var existed = current.chars.some(function (item) { return item.c === checked.char.c; });
    var chars = current.chars.filter(function (item) { return item.c !== checked.char.c; });
    if (!existed && chars.length >= MAX_CHARS) {
      return { ok: false, error: '自定义字库最多保存 ' + MAX_CHARS + ' 个字。', state: current };
    }
    chars.push(checked.char);
    var next = save({ version: VERSION, enabled: current.enabled, chars: chars }, storage);
    return { ok: true, state: next, char: checked.char, updated: existed };
  }

  function removeChar(state, c, storage) {
    var current = normalizeState(state);
    var target = String(c || '');
    var chars = current.chars.filter(function (item) { return item.c !== target; });
    var removed = chars.length !== current.chars.length;
    var next = save({ version: VERSION, enabled: current.enabled, chars: chars }, storage);
    return { ok: removed, state: next, removed: removed };
  }

  function setEnabled(state, enabled, storage) {
    var current = normalizeState(state);
    return save({ version: VERSION, enabled: enabled !== false, chars: current.chars }, storage);
  }

  function exportPayload(state) {
    var clean = normalizeState(state);
    return JSON.stringify({
      app: '字斟名酌',
      kind: 'custom-chars',
      version: VERSION,
      enabled: clean.enabled,
      chars: clean.chars
    }, null, 2);
  }

  function importPayload(state, payload, storage) {
    var E = engine();
    var current = normalizeState(state);
    if (!E || !E.validateCustomChar) return { ok: false, error: '引擎未提供自定义字校验接口。', state: current, added: 0, updated: 0, skipped: 0 };
    var raw = payload;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (err) {
        return { ok: false, error: '导入失败：文件不是有效的 JSON。', state: current, added: 0, updated: 0, skipped: 0 };
      }
    }
    var incoming = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.chars) ? raw.chars : []);
    if (!incoming.length) return { ok: false, error: '文件里没有可导入的自定义字。', state: current, added: 0, updated: 0, skipped: 0 };
    var byChar = new Map(current.chars.map(function (item) { return [item.c, item]; }));
    var added = 0;
    var updated = 0;
    var skipped = 0;
    incoming.forEach(function (item) {
      var checked = E.validateCustomChar(item);
      if (!checked.ok) {
        skipped += 1;
        return;
      }
      if (byChar.has(checked.char.c)) updated += 1;
      else {
        if (byChar.size >= MAX_CHARS) {
          skipped += 1;
          return;
        }
        added += 1;
      }
      byChar.set(checked.char.c, checked.char);
    });
    if (!added && !updated) {
      return { ok: false, error: '没有可导入的有效自定义字（可能已在内置字库或超出范围）。', state: current, added: 0, updated: 0, skipped: skipped };
    }
    var next = save({ version: VERSION, enabled: current.enabled, chars: Array.from(byChar.values()) }, storage);
    return { ok: true, state: next, added: added, updated: updated, skipped: skipped };
  }

  root.NamingCustomLib = {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    MAX_CHARS: MAX_CHARS,
    defaultState: defaultState,
    normalizeState: normalizeState,
    load: load,
    save: save,
    activeChars: activeChars,
    upsertChar: upsertChar,
    removeChar: removeChar,
    setEnabled: setEnabled,
    exportPayload: exportPayload,
    importPayload: importPayload
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
