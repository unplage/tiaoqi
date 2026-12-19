(function () {
  'use strict';

  /* ============================================================
   * 应援牌 · Cheer Board
   * 舞台渲染 / 编辑控制 / 本地存储 / 分享导出
   * ============================================================ */

  const $ = (id) => document.getElementById(id);
  const LS_KEY = 'cheerboard:v1';
  const BG_LS_KEY = 'cheerboard:bg';
  const DB_NAME = 'cheerboard-db';
  const DB_STORE = 'assets';
  const DB_VER = 1;

  const LIMITS = { text: 500, playlist: 30, boards: 30, name: 24 };

  const FONTS = {
    sans: "'Noto Sans SC','PingFang SC','Microsoft YaHei',system-ui,-apple-system,'Segoe UI',sans-serif",
    round: "'Yuanti SC','YouYuan','PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif",
    serif: "'Noto Serif SC','Songti SC','SimSun','STSong',serif",
    kai: "'Kaiti SC','STKaiti','KaiTi','楷体',serif",
    mono: "'SFMono-Regular',Consolas,'Courier New',monospace",
    display: "Impact,'Arial Black','Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif"
  };

  const FONT_FALLBACK = ", system-ui, -apple-system, 'Segoe UI', sans-serif";

  const MODES = [
    { id: 'static', label: '固定', icon: '▣' },
    { id: 'marqueeX', label: '横向滚动', icon: '⇄' },
    { id: 'marqueeY', label: '竖向滚动', icon: '⇅' },
    { id: 'breathe', label: '呼吸', icon: '◌' },
    { id: 'blink', label: '闪烁', icon: '✦' },
    { id: 'bounce', label: '弹跳', icon: '↕' },
    { id: 'rainbow', label: '彩虹流光', icon: '🌈' },
    { id: 'neon', label: '霓虹', icon: '✧' },
    { id: 'typewriter', label: '打字机', icon: '⌨' },
    { id: 'karaoke', label: '逐字高亮', icon: '♪' }
  ];
  const MODE_IDS = MODES.map((m) => m.id);

  const BG_TYPES = [
    { id: 'solid', label: '纯色', icon: '■' },
    { id: 'gradient', label: '渐变', icon: '▨' },
    { id: 'image', label: '照片', icon: '🖼️' },
    { id: 'stars', label: '星空', icon: '🌟' },
    { id: 'aurora', label: '极光', icon: '🌌' },
    { id: 'waves', label: '波纹', icon: '🌊' },
    { id: 'grid', label: '霓虹网格', icon: '▦' },
    { id: 'sakura', label: '樱花', icon: '🌸' }
  ];
  const BG_IDS = BG_TYPES.map((b) => b.id);

  const KAOMOJI = [
    '(๑•̀ㅂ•́)و✧', '٩(ˊᗜˋ*)و', '(ง •_•)ง', 'ヾ(≧▽≦*)o', '(´▽`ʃ♡ƪ)',
    '(*/ω＼*)', '(＾▽＾)', '(>_<)', '(◕‿◕)', 'ヽ(•‿•)ノ',
    '(╯°□°）╯︵ ┻━┻', '♪(´▽｀)', '(￣▽￣)ノ', '(づ｡◕‿‿◕｡)づ', '( ˘ ³˘)♥',
    '(๑>؂<๑)', '٩(◕‿◕｡)۶', '( •̀ ω •́ )y', '(｡･ω･｡)ﾉ♡', 'o(*￣▽￣*)ブ',
    '(๑•́ ₃ •̀๑)', '(￣ε￣＠)', '(๑>ᴗ<๑)', '(=^･ω･^=)', '(っ˘ω˘ς )',
    '༼ つ ◕_◕ ༽つ', '(☞ﾟヮﾟ)☞', '☜(ﾟヮﾟ☜)', '(ノ°ο°)ノ', '(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧'
  ];

  const EMOJI_GROUPS = {
    support: {
      label: '应援',
      list: ['📣', '🎉', '🎊', '💖', '💗', '💓', '💞', '💕', '✨', '🌟', '⭐', '💫', '🔥', '🙌', '👏', '🥳', '🎈', '🫶', '💐', '🏆']
    },
    hearts: {
      label: '爱心',
      list: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💖', '💗', '💓', '💞', '💕', '💘', '💝', '💟', '♥️', '💌']
    },
    stars: {
      label: '星星',
      list: ['✨', '🌟', '⭐', '💫', '🌠', '🌌', '🌙', '☀️', '🪐', '🌞', '🌝', '🌛', '🎇', '🎆', '⚡', '💥']
    },
    animals: {
      label: '动物',
      list: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🦄', '🐙', '🦋', '🐝', '🐧']
    },
    hands: {
      label: '手势',
      list: ['👏', '🙌', '👍', '🤘', '✌️', '🤞', '🫶', '💪', '🙏', '🤟', '👊', '✊', '🖖', '👌', '🤙', '👐']
    },
    symbols: {
      label: '符号',
      list: ['♪', '♫', '♬', '★', '☆', '♥', '♡', '✧', '✦', '❀', '✿', '☄', '☀', '☾', '∞', '＄', '＃', '％', '＆', '→']
    },
    kaomoji: { label: '颜文字', list: KAOMOJI }
  };

  const DEFAULT_SETTINGS = {
    text: '加油！你是最棒的！',
    font: 'sans',
    fontSize: 15,
    weight: 900,
    letterSpacing: 2,
    lineHeight: 1.2,
    italic: false,
    autoFit: true,
    align: 'center',
    color: '#ffffff',
    gradient: true,
    gradientFrom: '#ff8bd1',
    gradientTo: '#a855f7',
    strokeColor: '#ff2d95',
    strokeWidth: 0,
    glowColor: '#ff2d95',
    glow: 18,
    mode: 'static',
    scrollDir: 'left',
    speed: 60,
    bgType: 'gradient',
    bgColor: '#12031f',
    bgFrom: '#1a0325',
    bgTo: '#3b0764',
    bgAngle: 135,
    blur: 0,
    darken: 25,
    fit: 'cover',
    vignette: 0,
    emojiBurst: true,
    emojiRain: false,
    emojiSet: 'hearts',
    bpm: 0,
    vibrate: false,
    reducedMotion: false,
    padding: 6,
    theme: 'neonPink',
    maxLines: 0,
    overflowStrategy: 'shrink',
    paragraphGap: 0.5,
    wordBreak: 'break-word'
  };

  const THEMES = [
    {
      id: 'neonPink', label: '霓虹粉', sub: 'Neon Pink',
      patch: {
        mode: 'neon', font: 'sans', weight: 900, italic: false,
        color: '#fff0fb', gradient: true, gradientFrom: '#ff8bd1', gradientTo: '#a855f7',
        strokeColor: '#ff2d95', strokeWidth: 1.5, glowColor: '#ff2d95', glow: 24,
        bgType: 'gradient', bgFrom: '#1a0325', bgTo: '#3b0764', bgAngle: 150, darken: 18, vignette: 18
      }
    },
    {
      id: 'glowGreen', label: '荧光绿', sub: 'Glow',
      patch: {
        mode: 'neon', font: 'sans', weight: 900,
        color: '#eaffea', gradient: true, gradientFrom: '#eaffea', gradientTo: '#86efac',
        strokeColor: '#39ff14', strokeWidth: 1, glowColor: '#39ff14', glow: 22,
        bgType: 'gradient', bgFrom: '#04140a', bgTo: '#052e16', bgAngle: 160, darken: 16, vignette: 12
      }
    },
    {
      id: 'cyberPurple', label: '赛博紫', sub: 'Cyber',
      patch: {
        mode: 'breathe', font: 'display', weight: 900,
        color: '#f5f3ff', gradient: true, gradientFrom: '#22d3ee', gradientTo: '#c084fc',
        strokeColor: '#312e81', strokeWidth: 0, glowColor: '#7c3aed', glow: 18,
        bgType: 'gradient', bgFrom: '#0f0524', bgTo: '#1e1b4b', bgAngle: 130, darken: 24, vignette: 22
      }
    },
    {
      id: 'sunset', label: '日落橙', sub: 'Sunset',
      patch: {
        mode: 'breathe', font: 'sans', weight: 900,
        color: '#fff7ed', gradient: true, gradientFrom: '#fde68a', gradientTo: '#fb7185',
        strokeColor: '#7c2d12', strokeWidth: 0, glowColor: '#f59e0b', glow: 16,
        bgType: 'gradient', bgFrom: '#2b0a3d', bgTo: '#7c2d12', bgAngle: 145, darken: 15, vignette: 16
      }
    },
    {
      id: 'ocean', label: '海洋蓝', sub: 'Ocean',
      patch: {
        mode: 'static', font: 'round', weight: 800,
        color: '#ecfeff', gradient: true, gradientFrom: '#67e8f9', gradientTo: '#bfdbfe',
        strokeColor: '#082f49', strokeWidth: 0, glowColor: '#38bdf8', glow: 14,
        bgType: 'waves', bgFrom: '#031b3a', bgTo: '#0e7490', bgAngle: 135, darken: 20, vignette: 20
      }
    },
    {
      id: 'rainbow', label: '彩虹流光', sub: 'Rainbow',
      patch: {
        mode: 'rainbow', font: 'sans', weight: 900,
        color: '#ffffff', gradient: true, gradientFrom: '#ff5f6d', gradientTo: '#4facfe',
        strokeColor: '#000000', strokeWidth: 0, glowColor: '#ffffff', glow: 10,
        bgType: 'solid', bgColor: '#05010f', darken: 10, vignette: 14
      }
    },
    {
      id: 'blackGold', label: '黑金', sub: 'Gold',
      patch: {
        mode: 'static', font: 'serif', weight: 800,
        color: '#ffd166', gradient: false, gradientFrom: '#ffd166', gradientTo: '#b45309',
        strokeColor: '#7c5a00', strokeWidth: 1, glowColor: '#f59e0b', glow: 12,
        bgType: 'solid', bgColor: '#050505', darken: 8, vignette: 18
      }
    },
    {
      id: 'minimal', label: '极简白', sub: 'Minimal',
      patch: {
        mode: 'static', font: 'sans', weight: 800,
        color: '#111827', gradient: false, gradientFrom: '#111827', gradientTo: '#374151',
        strokeColor: '#ffffff', strokeWidth: 0, glowColor: '#ffffff', glow: 0,
        bgType: 'solid', bgColor: '#ffffff', darken: 0, vignette: 0
      }
    },
    {
      id: 'chalk', label: '黑板粉笔', sub: 'Chalk',
      patch: {
        mode: 'static', font: 'kai', weight: 700,
        color: '#f8fafc', gradient: false, gradientFrom: '#f8fafc', gradientTo: '#a7f3d0',
        strokeColor: '#000000', strokeWidth: 0, glowColor: '#a7f3d0', glow: 6,
        bgType: 'solid', bgColor: '#18251f', darken: 6, vignette: 10
      }
    },
    {
      id: 'sakura', label: '樱花', sub: 'Sakura',
      patch: {
        mode: 'bounce', font: 'round', weight: 800,
        color: '#fff1f7', gradient: true, gradientFrom: '#ffd1e8', gradientTo: '#ff8bd1',
        strokeColor: '#831843', strokeWidth: 0, glowColor: '#f472b6', glow: 16,
        bgType: 'sakura', bgFrom: '#2b0a1b', bgTo: '#831843', bgAngle: 135, darken: 14, vignette: 12
      }
    },
    {
      id: 'starry', label: '星空', sub: 'Starry',
      patch: {
        mode: 'breathe', font: 'sans', weight: 800,
        color: '#eff6ff', gradient: true, gradientFrom: '#ffffff', gradientTo: '#9ec5ff',
        strokeColor: '#1e3a8a', strokeWidth: 0, glowColor: '#60a5fa', glow: 16,
        bgType: 'stars', bgFrom: '#05010f', bgTo: '#1e1b4b', bgAngle: 135, darken: 10, vignette: 16
      }
    },
    {
      id: 'fire', label: '火焰', sub: 'Fire',
      patch: {
        mode: 'blink', font: 'sans', weight: 900,
        color: '#fff7ed', gradient: true, gradientFrom: '#fff7ae', gradientTo: '#f97316',
        strokeColor: '#7f1d1d', strokeWidth: 1, glowColor: '#ef4444', glow: 24,
        bgType: 'gradient', bgFrom: '#1a0505', bgTo: '#7c2d12', bgAngle: 155, darken: 12, vignette: 20
      }
    }
  ];

  const SHARE_KEYS = [
    'font', 'fontSize', 'weight', 'letterSpacing', 'lineHeight', 'italic', 'autoFit', 'align',
    'color', 'gradient', 'gradientFrom', 'gradientTo', 'strokeColor', 'strokeWidth',
    'glowColor', 'glow', 'mode', 'scrollDir', 'speed', 'bgType', 'bgColor', 'bgFrom', 'bgTo',
    'bgAngle', 'blur', 'darken', 'fit', 'vignette', 'emojiBurst', 'emojiRain', 'emojiSet',
    'bpm', 'reducedMotion', 'padding', 'theme',
    'maxLines', 'overflowStrategy', 'paragraphGap', 'wordBreak'
  ];

  const HEX_RE = /^#[0-9a-fA-F]{6}$/;
  const DIRECTIONS = ['left', 'right', 'up', 'down'];
  const ALIGNS = ['left', 'center', 'right'];
  const FITS = ['cover', 'contain', 'auto'];
  const EMOJI_SETS = ['support', 'hearts', 'stars', 'animals', 'hands', 'mixed'];

  /* ---------------- 纯函数（可测试） ---------------- */

  function clampNum(value, min, max, fallback) {
    const n = Number(value);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function colorOr(value, fallback) {
    return typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback;
  }

  function sanitizeText(value) {
    return String(value == null ? '' : value).replace(/\r\n?/g, '\n').slice(0, LIMITS.text);
  }

  let seq = 0;
  function uid() {
    seq += 1;
    return Date.now().toString(36) + '-' + seq.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function clone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (e) { return null; }
  }

  function clampSettings(input) {
    const s = Object.assign({}, DEFAULT_SETTINGS);
    if (input && typeof input === 'object') {
      Object.keys(DEFAULT_SETTINGS).forEach((key) => {
        if (input[key] !== undefined && input[key] !== null) s[key] = input[key];
      });
    }
    s.text = sanitizeText(s.text);
    s.font = FONTS[s.font] ? s.font : 'sans';
    s.fontSize = clampNum(s.fontSize, 4, 40, 15);
    s.weight = Math.round(clampNum(s.weight, 300, 900, 900) / 100) * 100;
    s.letterSpacing = clampNum(s.letterSpacing, 0, 20, 2);
    s.lineHeight = clampNum(s.lineHeight, 0.8, 2, 1.2);
    s.italic = !!s.italic;
    s.autoFit = s.autoFit !== false;
    s.align = ALIGNS.indexOf(s.align) >= 0 ? s.align : 'center';
    s.color = colorOr(s.color, '#ffffff');
    s.gradient = !!s.gradient;
    s.gradientFrom = colorOr(s.gradientFrom, '#ff8bd1');
    s.gradientTo = colorOr(s.gradientTo, '#a855f7');
    s.strokeColor = colorOr(s.strokeColor, '#ff2d95');
    s.strokeWidth = clampNum(s.strokeWidth, 0, 12, 0);
    s.glowColor = colorOr(s.glowColor, '#ff2d95');
    s.glow = clampNum(s.glow, 0, 40, 18);
    s.mode = MODE_IDS.indexOf(s.mode) >= 0 ? s.mode : 'static';
    s.scrollDir = DIRECTIONS.indexOf(s.scrollDir) >= 0 ? s.scrollDir : 'left';
    s.speed = clampNum(s.speed, 10, 300, 60);
    s.bgType = BG_IDS.indexOf(s.bgType) >= 0 ? s.bgType : 'gradient';
    s.bgColor = colorOr(s.bgColor, '#12031f');
    s.bgFrom = colorOr(s.bgFrom, '#1a0325');
    s.bgTo = colorOr(s.bgTo, '#3b0764');
    s.bgAngle = clampNum(s.bgAngle, 0, 360, 135);
    s.blur = clampNum(s.blur, 0, 20, 0);
    s.darken = clampNum(s.darken, 0, 90, 25);
    s.fit = FITS.indexOf(s.fit) >= 0 ? s.fit : 'cover';
    s.vignette = clampNum(s.vignette, 0, 90, 0);
    s.emojiBurst = s.emojiBurst !== false;
    s.emojiRain = !!s.emojiRain;
    s.emojiSet = EMOJI_SETS.indexOf(s.emojiSet) >= 0 ? s.emojiSet : 'hearts';
    s.bpm = clampNum(s.bpm, 0, 180, 0);
    s.vibrate = !!s.vibrate;
    s.reducedMotion = !!s.reducedMotion;
    s.padding = clampNum(s.padding, 0, 15, 6);
    s.maxLines = clampNum(s.maxLines, 0, 10, 0);
    s.overflowStrategy = ['shrink','scroll','truncate'].indexOf(s.overflowStrategy) >= 0 ? s.overflowStrategy : 'shrink';
    s.paragraphGap = clampNum(s.paragraphGap, 0, 3, 0.5);
    s.wordBreak = ['break-word','break-all','keep-all'].indexOf(s.wordBreak) >= 0 ? s.wordBreak : 'break-word';
    s.theme = typeof s.theme === 'string' && s.theme ? s.theme : 'custom';
    return s;
  }

  function normalizePlaylist(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const ids = {};
    for (let i = 0; i < list.length && out.length < LIMITS.playlist; i += 1) {
      const raw = list[i];
      if (!raw) continue;
      const text = sanitizeText(typeof raw === 'string' ? raw : (raw.text != null ? raw.text : raw.t));
      if (!text.trim()) continue;
      let id = raw && typeof raw === 'object' && raw.id ? String(raw.id) : uid();
      if (ids[id]) id = uid();
      ids[id] = true;
      const source = raw && typeof raw === 'object' ? (raw.duration != null ? raw.duration : raw.d) : 8;
      const duration = clampNum(source, 2, 120, 8);
      out.push({ id: id, text: text, duration: Math.round(duration) });
    }
    return out;
  }

  function normalizeBoards(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (let i = 0; i < list.length && out.length < LIMITS.boards; i += 1) {
      const raw = list[i];
      if (!raw || typeof raw !== 'object') continue;
      out.push({
        id: raw.id ? String(raw.id) : uid(),
        name: String(raw.name || '未命名应援牌').slice(0, LIMITS.name),
        settings: clampSettings(raw.settings),
        playlist: normalizePlaylist(raw.playlist),
        createdAt: Number(raw.createdAt) || Date.now()
      });
    }
    return out;
  }

  function nextPlaylistIndex(current, length, random, rand) {
    if (!length) return -1;
    if (length === 1) return 0;
    if (random) {
      const rnd = typeof rand === 'function' ? rand : Math.random;
      let n = Math.floor(rnd() * length);
      if (!isFinite(n)) n = 0;
      n = Math.max(0, Math.min(length - 1, n));
      if (n === current) n = (n + 1) % length;
      return n;
    }
    return ((current % length) + 1) % length;
  }

  function marqueeCopies(viewportSize, unitSize) {
    const v = Number(viewportSize);
    const u = Number(unitSize);
    if (!isFinite(v) || !isFinite(u) || u <= 0) return 1;
    return Math.max(1, Math.ceil(v / u) + 1);
  }

  function activeEmojiList(set) {
    if (set === 'mixed') {
      return []
        .concat(EMOJI_GROUPS.support.list, EMOJI_GROUPS.hearts.list, EMOJI_GROUPS.stars.list, EMOJI_GROUPS.hands.list);
    }
    return (EMOJI_GROUPS[set] || EMOJI_GROUPS.hearts).list;
  }

  /* ---------------- 分享编码 ---------------- */

  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(String(str));
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function b64ToUtf8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeShare(str) {
    return utf8ToB64(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeShare(code) {
    let s = String(code).replace(/-/g, '+').replace(/_/g, '/');
    const pad = (4 - (s.length % 4)) % 4;
    if (pad) s += '='.repeat(pad);
    return b64ToUtf8(s);
  }

  /* ---------------- 运行时状态 ---------------- */

  const state = {
    settings: Object.assign({}, DEFAULT_SETTINGS),
    playlist: [],
    boards: [],
    loop: true,
    random: false,
    playIndex: -1,
    playlistTimer: 0,
    paused: false,
    hudOpen: false,
    hudTimer: 0,
    pseudoFull: false,
    anims: [],
    beatTimer: 0,
    rainTimer: 0,
    typeTimer: 0,
    typeDelay: 0,
    renderToken: 0,
    renderRaf: 0,
    saveTimer: 0,
    bgImageURL: '',
    bgObjectURL: '',
    bgBlob: null,
    lastTap: 0,
    tapTimer: 0
  };

  let wakeLock = null;

  /* ---------------- 存储 ---------------- */

  function readStored() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return {
        settings: clampSettings(data.settings),
        playlist: normalizePlaylist(data.playlist),
        boards: normalizeBoards(data.boards),
        loop: data.loop !== false,
        random: !!data.random
      };
    } catch (e) {
      return null;
    }
  }

  function scheduleSave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveNow, 280);
  }

  function saveNow() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        settings: state.settings,
        playlist: state.playlist,
        boards: state.boards,
        loop: state.loop,
        random: state.random,
        updatedAt: Date.now()
      }));
    } catch (e) {
      console.warn('应援牌存档失败', e);
    }
  }

  function idbOpen() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('idb open'));
    });
  }

  function idbSet(key, value) {
    return idbOpen().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('idb set')); };
    }));
  }

  function idbGet(key) {
    return idbOpen().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(key);
      req.onsuccess = () => { db.close(); resolve(req.result); };
      req.onerror = () => { db.close(); reject(req.error || new Error('idb get')); };
    }));
  }

  function idbDel(key) {
    return idbOpen().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('idb del')); };
    }));
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('read fail'));
      reader.readAsDataURL(blob);
    });
  }

  /* ---------------- DOM 小工具 ---------------- */

  function setCtlValue(id, value) { const el = $(id); if (el) el.value = value; }
  function setCtlChecked(id, value) { const el = $(id); if (el) el.checked = !!value; }
  function setCtlText(id, text) { const el = $(id); if (el) el.textContent = text; }
  function setCtlHidden(id, hidden) { const el = $(id); if (el) el.hidden = !!hidden; }

  function markSeg(selector, key, value) {
    document.querySelectorAll(selector + ' button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset[key] === value);
    });
  }

  function showToast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function updateTextCount() {
    setCtlText('textCount', state.settings.text.length + ' / ' + LIMITS.text);
  }

  function fmtDate(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* ---------------- 控件同步 ---------------- */

  function touchedStyle() {
    state.settings.theme = 'custom';
    syncThemeActive();
  }

  function syncThemeActive() {
    document.querySelectorAll('#themeGrid button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === state.settings.theme);
    });
  }

  function syncModeControls() {
    const s = state.settings;
    document.querySelectorAll('#modeGrid button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === s.mode);
    });
    document.querySelectorAll('#dirSeg button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.dir === s.scrollDir);
    });
    setCtlHidden('scrollCtrl', !(s.mode === 'marqueeX' || s.mode === 'marqueeY'));
  }

  function syncBgControls() {
    const s = state.settings;
    document.querySelectorAll('#bgGrid button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bg === s.bgType);
    });
    setCtlHidden('bgSolidRow', s.bgType !== 'solid');
    setCtlHidden('bgGradRow', s.bgType !== 'gradient');
    setCtlHidden('bgImageRow', s.bgType !== 'image');
    markSeg('#fitSeg', 'fit', s.fit);
  }

  function syncPlaylistControls() {
    setCtlText('listCount', state.playlist.length + ' / ' + LIMITS.playlist);
    setCtlChecked('loopChk', state.loop);
    setCtlChecked('randomChk', state.random);
    updatePlaylistBadge();
  }

  function syncControlsLight() {
    const s = state.settings;
    setCtlValue('fontSelect', s.font);
    setCtlValue('sizeRange', s.fontSize);
    setCtlText('sizeVal', s.fontSize);
    setCtlValue('weightRange', s.weight);
    setCtlText('weightVal', s.weight);
    setCtlValue('lsRange', s.letterSpacing);
    setCtlText('lsVal', s.letterSpacing + 'px');
    setCtlValue('lhRange', s.lineHeight);
    setCtlText('lhVal', s.lineHeight);
    setCtlChecked('italicChk', s.italic);
    setCtlChecked('autoFitChk', s.autoFit);
    markSeg('#alignSeg', 'align', s.align);

    setCtlValue('maxLines', s.maxLines);
    setCtlText('maxLinesVal', String(s.maxLines));
    setCtlValue('paragraphGap', s.paragraphGap);
    setCtlText('pgVal', s.paragraphGap.toFixed(1) + 'em');
    markSeg('#overflowSeg', 'overflow', s.overflowStrategy);
    markSeg('#wordBreakSeg', 'wb', s.wordBreak);

    setCtlValue('colorPick', s.color);
    setCtlChecked('gradientChk', s.gradient);
    setCtlValue('gradFrom', s.gradientFrom);
    setCtlValue('gradTo', s.gradientTo);
    setCtlHidden('gradientRow', !s.gradient);
    setCtlValue('strokeColor', s.strokeColor);
    setCtlValue('strokeWidth', s.strokeWidth);
    setCtlText('strokeWidthVal', s.strokeWidth + 'px');
    setCtlValue('glowColor', s.glowColor);
    setCtlValue('glowRange', s.glow);
    setCtlText('glowVal', s.glow + 'px');
    setCtlValue('speedRange', s.speed);
    setCtlText('speedVal', s.speed);
    syncModeControls();

    setCtlValue('bgColor', s.bgColor);
    setCtlValue('bgFrom', s.bgFrom);
    setCtlValue('bgTo', s.bgTo);
    setCtlValue('bgAngle', s.bgAngle);
    setCtlText('bgAngleVal', s.bgAngle + '°');
    setCtlValue('blurRange', s.blur);
    setCtlText('blurVal', s.blur + 'px');
    setCtlValue('darkenRange', s.darken);
    setCtlValue('darkenRange2', s.darken);
    setCtlText('darkenVal', s.darken + '%');
    setCtlText('darkenVal2', s.darken + '%');
    setCtlValue('vignetteRange', s.vignette);
    setCtlText('vignetteVal', s.vignette + '%');
    syncBgControls();

    setCtlChecked('burstChk', s.emojiBurst);
    setCtlChecked('rainChk', s.emojiRain);
    setCtlValue('emojiSet', s.emojiSet);
    setCtlValue('bpmRange', s.bpm);
    setCtlText('bpmVal', s.bpm > 0 ? s.bpm + ' BPM' : '关闭');
    setCtlChecked('vibrateChk', s.vibrate);
    setCtlChecked('reducedChk', s.reducedMotion);

    syncPlaylistControls();
    syncThemeActive();
  }

  function syncAllControls() {
    setCtlValue('textInput', state.settings.text);
    updateTextCount();
    syncControlsLight();
    renderPlaylist();
    renderBoards();
  }

  /* ---------------- 舞台尺寸与渲染 ---------------- */

  function baseFontPx() {
    const stage = $('stage');
    if (!stage) return 48;
    const w = stage.clientWidth || 360;
    const h = stage.clientHeight || 220;
    const base = Math.min(w, h);
    return Math.max(12, base * state.settings.fontSize / 100);
  }

  function cancelAnims() {
    state.anims.forEach((anim) => {
      try { anim.cancel(); } catch (e) { /* ignore */ }
    });
    state.anims = [];
    clearInterval(state.typeTimer);
    state.typeTimer = 0;
    clearTimeout(state.typeDelay);
    state.typeDelay = 0;
    clearInterval(state.beatTimer);
    state.beatTimer = 0;
  }

  function scheduleRender() {
    if (state.renderRaf) return;
    state.renderRaf = requestAnimationFrame(() => {
      state.renderRaf = 0;
      renderAll();
    });
  }

  function renderAll() {
    const stage = $('stage');
    if (!stage) return;
    const s = state.settings;
    const token = ++state.renderToken;
    cancelAnims();

    const reducedMode = s.reducedMotion && (
      s.mode === 'marqueeX' || s.mode === 'marqueeY' || s.mode === 'typewriter' || s.mode === 'karaoke'
    );
    const cls = ['stage', 'mode-' + (reducedMode ? 'static' : s.mode), 'dir-' + s.scrollDir];
    if ((s.gradient || s.mode === 'rainbow') && s.mode !== 'karaoke') cls.push('text-gradient');
    if (s.italic) cls.push('italic');
    if (s.glow > 0) cls.push('has-glow');
    if (s.align === 'left') cls.push('align-left');
    if (s.align === 'right') cls.push('align-right');
    if (s.reducedMotion) cls.push('reduced');
    if (state.paused) cls.push('paused');
    if (state.pseudoFull) cls.push('pseudo-full');
    if (state.hudOpen) cls.push('hud-open');
    stage.className = cls.join(' ');

    const fpx = baseFontPx();
    stage.style.setProperty('--fs', fpx + 'px');
    stage.style.setProperty('--weight', String(s.weight));
    stage.style.setProperty('--ls', s.letterSpacing + 'px');
    stage.style.setProperty('--lh', String(s.lineHeight));
    stage.style.setProperty('--pad', s.padding + '%');
    stage.style.setProperty('--stroke-w', s.strokeWidth + 'px');
    stage.style.setProperty('--stroke-c', s.strokeColor);
    stage.style.setProperty('--glow-c', s.glowColor);
    stage.style.setProperty('--glow-s', s.glow + 'px');
    stage.style.setProperty('--text-c', s.color);
    stage.style.setProperty('--grad-a', s.gradientFrom);
    stage.style.setProperty('--grad-b', s.gradientTo);
    stage.style.setProperty('--align', s.align);
    stage.style.setProperty('--font', FONTS[s.font] + FONT_FALLBACK);
    stage.style.setProperty('--word-break', s.wordBreak);
    stage.style.setProperty('--hyphens', s.wordBreak === 'break-word' ? 'auto' : 'none');
    stage.style.setProperty('--overflow-wrap', s.wordBreak === 'break-word' ? 'break-word' : 'normal');

    applyBackground();
    renderText(token);
    ensureRain();
    if (s.bpm > 0 && !s.reducedMotion) startBeat();
    updatePlaylistBadge();
  }

  function applyBackground() {
    const bg = $('bg');
    const tint = $('bgTint');
    const vignette = $('vignette');
    const s = state.settings;
    if (!bg) return;

    bg.className = 'bg bg-' + s.bgType;
    bg.style.background = '';
    bg.style.backgroundImage = '';
    bg.style.backgroundSize = '';
    bg.style.backgroundPosition = '';
    bg.style.backgroundRepeat = '';
    bg.style.filter = '';
    bg.style.transform = '';
    bg.style.animation = '';

    if (s.bgType === 'solid') {
      bg.style.background = s.bgColor;
    } else if (s.bgType === 'gradient') {
      bg.style.background = 'linear-gradient(' + s.bgAngle + 'deg, ' + s.bgFrom + ', ' + s.bgTo + ')';
    } else if (s.bgType === 'image') {
      if (state.bgImageURL) {
        bg.style.backgroundImage = 'url("' + state.bgImageURL + '")';
        bg.style.backgroundSize = s.fit === 'contain' ? 'contain' : (s.fit === 'auto' ? 'auto' : 'cover');
        bg.style.backgroundPosition = 'center';
        bg.style.backgroundRepeat = 'no-repeat';
        bg.style.transform = 'scale(1.08)';
        if (s.blur > 0) bg.style.filter = 'blur(' + s.blur + 'px)';
      } else {
        bg.style.background = 'linear-gradient(' + s.bgAngle + 'deg, ' + s.bgFrom + ', ' + s.bgTo + ')';
      }
    }

    if (tint) tint.style.background = 'rgba(0,0,0,' + (s.darken / 100) + ')';
    if (vignette) vignette.style.opacity = String(s.vignette / 100);
  }

  function renderText(token) {
    const track = $('textTrack');
    const viewport = $('textViewport');
    if (!track || !viewport) return;

    track.innerHTML = '';
    track.className = 'text-track';
    track.style.transform = '';

    const text = state.settings.text || ' ';
    const mode = state.settings.mode;
    const reduce = state.settings.reducedMotion;

    if (reduce && (mode === 'marqueeX' || mode === 'marqueeY' || mode === 'typewriter' || mode === 'karaoke')) {
      renderStatic(text, token);
      return;
    }
    if (mode === 'marqueeX') { renderMarqueeX(text, token); return; }
    if (mode === 'marqueeY') { renderMarqueeY(text, token); return; }
    if (mode === 'typewriter') { renderTypewriter(text, token); return; }
    if (mode === 'karaoke') { renderKaraoke(text, token); return; }
    renderStatic(text, token);
  }

  function renderStatic(text, token) {
    const track = $('textTrack');
    const viewport = $('textViewport');
    if (!track || !viewport) return;

    const fit = document.createElement('div');
    fit.className = 'text-fit';
    const msg = document.createElement('div');
    msg.className = 'msg';

    const s = state.settings;
    const paras = text.split('\n').filter(p => p.length > 0 || s.paragraphGap > 0);
    paras.forEach((para, idx) => {
      const p = document.createElement('p');
      p.textContent = para || '\u00A0';
      p.style.margin = '0';
      if (idx > 0) p.style.marginTop = s.paragraphGap + 'em';
      msg.appendChild(p);
    });

    msg.style.wordBreak = s.wordBreak;
    msg.style.hyphens = s.wordBreak === 'break-word' ? 'auto' : 'none';
    msg.style.webkitHyphens = msg.style.hyphens;
    msg.style.overflowWrap = s.wordBreak === 'break-word' ? 'break-word' : 'normal';

    fit.appendChild(msg);
    track.appendChild(fit);

    if (s.maxLines > 0) {
      msg.style.display = '-webkit-box';
      msg.style.webkitBoxOrient = 'vertical';
      msg.style.webkitLineClamp = String(s.maxLines);
      msg.style.overflow = 'hidden';
      msg.style.textOverflow = 'ellipsis';
    }

    requestAnimationFrame(() => {
      if (token !== state.renderToken) return;
      if (!s.autoFit) return;
      const maxW = viewport.clientWidth * 0.92;
      const maxH = viewport.clientHeight * 0.92;
      const rect = msg.getBoundingClientRect();
      const sw = Math.max(rect.width, msg.scrollWidth || 0);
      const sh = Math.max(rect.height, msg.scrollHeight || 0);
      if (!sw || !sh) return;
      if (sw > maxW || sh > maxH) {
        if (s.overflowStrategy === 'shrink') {
          const cs = window.getComputedStyle ? window.getComputedStyle(msg) : null;
          const current = cs ? parseFloat(cs.fontSize) : baseFontPx();
          const scale = Math.min(maxW / sw, maxH / sh, 1);
          if (scale < 1) msg.style.fontSize = Math.max(8, current * scale) + 'px';
        } else if (s.overflowStrategy === 'scroll') {
          msg.style.overflow = 'auto';
          track.style.overflow = 'auto';
        } else if (s.overflowStrategy === 'truncate') {
          msg.style.overflow = 'hidden';
          msg.style.textOverflow = 'ellipsis';
          msg.style.whiteSpace = 'nowrap';
        }
      }
    });
  }

  function renderMarqueeX(text, token) {
    const track = $('textTrack');
    const viewport = $('textViewport');
    if (!track || !viewport) return;

    const group = document.createElement('span');
    group.className = 'text-group';
    const run = document.createElement('span');
    run.className = 'text-run';
    const clean = text.replace(/\n+/g, ' ').trim() + ' \u00A0\u00A0';
    run.textContent = clean;
    group.appendChild(run);
    track.appendChild(group);

    announceForA11y(clean);

    requestAnimationFrame(() => {
      if (token !== state.renderToken) return;
      const unit = run.getBoundingClientRect().width;
      if (!unit) return;
      const copies = marqueeCopies(viewport.clientWidth, unit);
      group.textContent = '';
      for (let i = 0; i < copies; i += 1) group.appendChild(run.cloneNode(true));
      const group2 = group.cloneNode(true);
      track.appendChild(group2);
      const distance = group.getBoundingClientRect().width;
      if (!distance) return;
      const left = state.settings.scrollDir !== 'right';
      const speed = Math.max(10, state.settings.speed);
      const duration = Math.max(1600, distance / speed * 1000);
      const from = left ? 'translateX(0)' : 'translateX(-' + distance + 'px)';
      const to = left ? 'translateX(-' + distance + 'px)' : 'translateX(0)';
      const anim = track.animate(
        [{ transform: from }, { transform: to }],
        { duration: duration, iterations: Infinity, easing: 'linear' }
      );
      state.anims.push(anim);
      if (state.paused) anim.pause();
    });
  }

  function renderMarqueeY(text, token) {
    const track = $('textTrack');
    const viewport = $('textViewport');
    if (!track || !viewport) return;

    const group = document.createElement('div');
    group.className = 'v-group';
    const run = document.createElement('div');
    run.className = 'text-run v';
    run.textContent = text;
    group.appendChild(run);
    track.appendChild(group);

    announceForA11y(text);

    requestAnimationFrame(() => {
      if (token !== state.renderToken) return;
      const unit = run.getBoundingClientRect().height;
      if (!unit) return;
      const copies = marqueeCopies(viewport.clientHeight, unit);
      group.textContent = '';
      for (let i = 0; i < copies; i += 1) group.appendChild(run.cloneNode(true));
      const group2 = group.cloneNode(true);
      track.appendChild(group2);
      const distance = group.getBoundingClientRect().height;
      if (!distance) return;
      const up = state.settings.scrollDir !== 'down';
      const speed = Math.max(10, state.settings.speed);
      const duration = Math.max(1600, distance / speed * 1000);
      const from = up ? 'translateY(0)' : 'translateY(-' + distance + 'px)';
      const to = up ? 'translateY(-' + distance + 'px)' : 'translateY(0)';
      const anim = track.animate(
        [{ transform: from }, { transform: to }],
        { duration: duration, iterations: Infinity, easing: 'linear' }
      );
      state.anims.push(anim);
      if (state.paused) anim.pause();
    });
  }

  function renderTypewriter(text, token) {
    const track = $('textTrack');
    if (!track) return;

    const fit = document.createElement('div');
    fit.className = 'text-fit';
    const msg = document.createElement('div');
    msg.className = 'msg';
    const span = document.createElement('span');
    span.className = 'type-text';
    const caret = document.createElement('span');
    caret.className = 'type-caret';
    caret.textContent = '|';
    caret.setAttribute('aria-hidden', 'true');
    msg.appendChild(span);
    msg.appendChild(caret);
    fit.appendChild(msg);
    track.appendChild(fit);

    const chars = Array.from(text);
    let i = 0;
    const step = () => {
      if (token !== state.renderToken) {
        clearInterval(state.typeTimer);
        state.typeTimer = 0;
        return;
      }
      if (state.paused) return;
      i += 1;
      span.textContent = chars.slice(0, i).join('');
      announceForA11y(chars.slice(0, i).join(''));
      if (i >= chars.length) {
        clearInterval(state.typeTimer);
        state.typeTimer = 0;
        state.typeDelay = setTimeout(() => {
          if (token === state.renderToken && !state.paused) renderAll();
        }, 2600);
      }
    };
    step();
    state.typeTimer = setInterval(step, 110);
  }

  function renderKaraoke(text, token) {
    const track = $('textTrack');
    if (!track) return;

    const fit = document.createElement('div');
    fit.className = 'text-fit';
    const msg = document.createElement('div');
    msg.className = 'msg';
    let delay = 0;
    const MAX_SPAN_CHARS = 300;
    const lines = text.split('\n');
    let totalChars = 0;
    lines.forEach((line) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'karaoke-line';
      const chars = Array.from(line);
      if (!chars.length) {
        lineEl.appendChild(document.createTextNode(' '));
      } else {
        const useSpans = totalChars < MAX_SPAN_CHARS;
        const remaining = MAX_SPAN_CHARS - totalChars;
        if (useSpans) {
          const spanChars = chars.slice(0, remaining);
          const textChars = chars.slice(remaining);
          spanChars.forEach((ch) => {
            const span = document.createElement('span');
            span.className = 'karaoke-char';
            span.textContent = ch;
            span.style.animationDelay = (delay * 0.08) + 's';
            delay += 1;
            lineEl.appendChild(span);
          });
          if (textChars.length) {
            const rest = document.createTextNode(textChars.join(''));
            lineEl.appendChild(rest);
          }
          totalChars += spanChars.length;
        } else {
          lineEl.appendChild(document.createTextNode(chars.join('')));
        }
      }
      msg.appendChild(lineEl);
    });
    fit.appendChild(msg);
    track.appendChild(fit);

    announceForA11y(text);

    const total = delay * 0.08 + 2.4;
    let lineIdx = 0;
    lines.forEach((line) => {
      if (line.trim()) {
        setTimeout(() => {
          if (token === state.renderToken) announceForA11y(line);
        }, lineIdx * 80);
      }
      lineIdx++;
    });

    state.typeDelay = setTimeout(() => {
      if (token === state.renderToken && !state.paused) renderAll();
    }, total * 1000);
  }

  function announceForA11y(text) {
    const viewport = $('textViewport');
    if (!viewport) return;
    const live = viewport.getAttribute('aria-live');
    if (live === 'polite' || live === 'assertive') {
      viewport.setAttribute('aria-live', 'off');
      viewport.textContent = '';
      requestAnimationFrame(() => {
        viewport.setAttribute('aria-live', live);
        viewport.textContent = text;
      });
    }
  }

  /* ---------------- 特效 ---------------- */

  function ensureRain() {
    const s = state.settings;
    if (!s.emojiRain || s.reducedMotion) {
      stopRain(true);
      return;
    }
    if (state.rainTimer) return;
    state.rainTimer = setInterval(spawnRain, 420);
  }

  function stopRain(clear) {
    clearInterval(state.rainTimer);
    state.rainTimer = 0;
    if (clear) {
      const fx = $('fx');
      if (fx) fx.querySelectorAll('.fx-emoji').forEach((el) => el.remove());
    }
  }

  function randomEmoji(set) {
    const list = activeEmojiList(set);
    return list[Math.floor(Math.random() * list.length)] || '✨';
  }

  function spawnRain() {
    if (state.paused || !state.settings.emojiRain) return;
    const stage = $('stage');
    const fx = $('fx');
    if (!stage || !fx) return;
    if (fx.querySelectorAll('.fx-emoji').length > 36) return;

    const span = document.createElement('span');
    span.className = 'fx-emoji';
    span.textContent = randomEmoji(state.settings.emojiSet);
    const size = Math.max(18, stage.clientHeight * (0.035 + Math.random() * 0.045));
    span.style.fontSize = size + 'px';
    span.style.left = (Math.random() * 96) + '%';
    span.style.animation = 'emojiFall ' + (4 + Math.random() * 4) + 's linear forwards';
    span.style.animationDelay = (Math.random() * 0.5) + 's';
    fx.appendChild(span);
    setTimeout(() => span.remove(), 9200);
  }

  function burstAt(x, y) {
    if (!state.settings.emojiBurst) return;
    const fx = $('fx');
    if (!fx) return;
    for (let i = 0; i < 14; i += 1) {
      const span = document.createElement('span');
      span.className = 'burst-emoji';
      span.textContent = randomEmoji(state.settings.emojiSet);
      const angle = Math.random() * Math.PI * 2;
      const dist = 40 + Math.random() * 95;
      span.style.left = x + 'px';
      span.style.top = y + 'px';
      span.style.fontSize = (16 + Math.random() * 18) + 'px';
      span.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      span.style.setProperty('--dy', (Math.sin(angle) * dist - 28) + 'px');
      span.style.animation = 'emojiBurst ' + (700 + Math.random() * 400) + 'ms ease-out forwards';
      fx.appendChild(span);
      setTimeout(() => span.remove(), 1300);
    }
  }

  function startBeat() {
    const s = state.settings;
    if (s.bpm <= 0 || s.reducedMotion) return;
    const viewport = $('textViewport');
    if (!viewport || !viewport.animate) return;
    const dur = 60000 / s.bpm;
    const anim = viewport.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.065)' }, { transform: 'scale(1)' }],
      { duration: dur, iterations: Infinity, easing: 'ease-in-out' }
    );
    state.anims.push(anim);
    if (state.paused) anim.pause();
    if (s.vibrate && navigator && navigator.vibrate) {
      state.beatTimer = setInterval(() => {
        if (!state.paused) navigator.vibrate(16);
      }, dur);
    }
  }

  /* ---------------- 控件内容生成 ---------------- */

  function populateEmojiControls() {
    const sel = $('emojiCategory');
    const grid = $('emojiGrid');
    if (sel) {
      Object.keys(EMOJI_GROUPS).forEach((key) => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = EMOJI_GROUPS[key].label;
        sel.appendChild(opt);
      });
      sel.value = 'support';
      sel.addEventListener('change', renderEmojiGrid);
    }
    if (grid) renderEmojiGrid();
  }

  function renderEmojiGrid() {
    const grid = $('emojiGrid');
    const sel = $('emojiCategory');
    if (!grid) return;
    const key = sel ? sel.value : 'support';
    const group = EMOJI_GROUPS[key] || EMOJI_GROUPS.support;
    grid.className = 'emoji-grid' + (key === 'kaomoji' ? ' kaomoji' : '');
    grid.innerHTML = '';
    group.list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = item;
      btn.title = '插入 ' + item;
      btn.addEventListener('click', () => insertText(item));
      grid.appendChild(btn);
    });
  }

  function themeChipBg(theme) {
    const p = theme.patch || {};
    if (p.bgType === 'solid') return p.bgColor || '#111111';
    if (p.bgType === 'gradient') {
      return 'linear-gradient(135deg,' + (p.bgFrom || '#111') + ',' + (p.bgTo || '#333') + ')';
    }
    return 'linear-gradient(135deg,' + (p.bgFrom || '#0b1024') + ',' + (p.bgTo || '#2b1b45') + ')';
  }

  function populateThemes() {
    const grid = $('themeGrid');
    if (!grid) return;
    THEMES.forEach((theme) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-chip';
      btn.dataset.theme = theme.id;
      btn.style.background = themeChipBg(theme);
      const name = document.createElement('b');
      name.textContent = theme.label;
      const sub = document.createElement('small');
      sub.textContent = theme.sub || '';
      btn.appendChild(name);
      btn.appendChild(sub);
      btn.addEventListener('click', () => applyTheme(theme.id));
      grid.appendChild(btn);
    });
  }

  function applyTheme(id) {
    const theme = THEMES.filter((t) => t.id === id)[0];
    if (!theme) return;
    Object.assign(state.settings, theme.patch, { theme: id });
    syncControlsLight();
    scheduleRender();
    scheduleSave();
    showToast('已应用「' + theme.label + '」主题');
  }

  function populateModes() {
    const grid = $('modeGrid');
    if (!grid) return;
    MODES.forEach((mode) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.mode = mode.id;
      const icon = document.createElement('i');
      icon.textContent = mode.icon;
      const label = document.createElement('span');
      label.textContent = mode.label;
      btn.appendChild(icon);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        state.settings.mode = mode.id;
        touchedStyle();
        syncModeControls();
        scheduleRender();
        scheduleSave();
      });
      grid.appendChild(btn);
    });
  }

  function populateBgTypes() {
    const grid = $('bgGrid');
    if (!grid) return;
    BG_TYPES.forEach((type) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.bg = type.id;
      const icon = document.createElement('i');
      icon.textContent = type.icon;
      const label = document.createElement('span');
      label.textContent = type.label;
      btn.appendChild(icon);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        state.settings.bgType = type.id;
        touchedStyle();
        syncBgControls();
        syncControlsLight();
        scheduleRender();
        scheduleSave();
        if (type.id === 'image' && !state.bgImageURL) showToast('可在下方选择一张本地照片');
      });
      grid.appendChild(btn);
    });
  }

  /* ---------------- 文字插入与节目单 ---------------- */

  function insertText(txt) {
    const input = $('textInput');
    if (!input) return;
    stopPlaylist(true);
    const value = input.value || '';
    const start = typeof input.selectionStart === 'number' ? input.selectionStart : value.length;
    const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : start;
    const next = (value.slice(0, start) + txt + value.slice(end)).slice(0, LIMITS.text);
    input.value = next;
    state.settings.text = next;
    const pos = Math.min(start + txt.length, LIMITS.text);
    try {
      input.focus();
      input.setSelectionRange(pos, pos);
    } catch (e) { /* ignore */ }
    updateTextCount();
    scheduleRender();
    scheduleSave();
  }

  function updatePlaylistBadge() {
    const badge = $('playlistBadge');
    if (!badge) return;
    if (state.playIndex >= 0 && state.playlist[state.playIndex]) {
      badge.textContent = (state.playIndex + 1) + '/' + state.playlist.length;
    } else {
      badge.textContent = state.playlist.length ? state.playlist.length + ' 条' : '';
    }
  }

  function updatePlaylistActive() {
    const box = $('playlistList');
    if (!box) return;
    Array.prototype.forEach.call(box.children, (row) => {
      const idx = Number(row.dataset.index);
      row.classList.toggle('active', idx === state.playIndex);
    });
  }

  function renderPlaylist() {
    const box = $('playlistList');
    if (!box) return;
    box.innerHTML = '';
    if (!state.playlist.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '还没有节目，先添加当前文字。';
      box.appendChild(empty);
    } else {
      state.playlist.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'pl-item' + (idx === state.playIndex ? ' active' : '');
        row.dataset.index = String(idx);

        const text = document.createElement('div');
        text.className = 'pl-text';
        text.textContent = item.text;
        text.title = item.text;
        text.addEventListener('click', () => {
          stopPlaylist(true);
          state.settings.text = item.text;
          setCtlValue('textInput', item.text);
          updateTextCount();
          renderAll();
          scheduleSave();
          showToast('已载入节目文字');
        });

        const dur = document.createElement('input');
        dur.type = 'number';
        dur.min = '2';
        dur.max = '120';
        dur.value = String(item.duration);
        dur.title = '展示时长（秒）';
        dur.addEventListener('change', () => {
          item.duration = Math.round(clampNum(dur.value, 2, 120, 8));
          dur.value = String(item.duration);
          scheduleSave();
          if (idx === state.playIndex) scheduleNext();
        });

        const up = document.createElement('button');
        up.type = 'button';
        up.className = 'icon-btn';
        up.textContent = '↑';
        up.title = '上移';
        up.addEventListener('click', () => movePlaylistItem(idx, -1));

        const down = document.createElement('button');
        down.type = 'button';
        down.className = 'icon-btn';
        down.textContent = '↓';
        down.title = '下移';
        down.addEventListener('click', () => movePlaylistItem(idx, 1));

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'icon-btn danger';
        del.textContent = '✕';
        del.title = '删除';
        del.addEventListener('click', () => removePlaylistItem(idx));

        row.appendChild(text);
        row.appendChild(dur);
        row.appendChild(up);
        row.appendChild(down);
        row.appendChild(del);
        box.appendChild(row);
      });
    }
    syncPlaylistControls();
  }

  function movePlaylistItem(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= state.playlist.length) return;
    const activeId = state.playIndex >= 0 && state.playlist[state.playIndex] ? state.playlist[state.playIndex].id : null;
    const tmp = state.playlist[index];
    state.playlist[index] = state.playlist[target];
    state.playlist[target] = tmp;
    if (activeId) state.playIndex = state.playlist.findIndex((item) => item.id === activeId);
    renderPlaylist();
    updatePlaylistBadge();
    scheduleSave();
  }

  function removePlaylistItem(index) {
    const wasActive = index === state.playIndex;
    state.playlist.splice(index, 1);
    if (wasActive) stopPlaylist(true);
    else if (index < state.playIndex) state.playIndex -= 1;
    renderPlaylist();
    updatePlaylistBadge();
    scheduleSave();
  }

  function addPlaylistItem() {
    const text = sanitizeText(state.settings.text);
    if (!text.trim()) { showToast('先输入一点文字再添加'); return; }
    if (state.playlist.length >= LIMITS.playlist) { showToast('节目单最多 ' + LIMITS.playlist + ' 条'); return; }
    state.playlist.push({ id: uid(), text: text, duration: 8 });
    renderPlaylist();
    scheduleSave();
    showToast('已加入节目单');
  }

  function showPlaylistItem(index) {
    if (index < 0 || index >= state.playlist.length) return;
    const item = state.playlist[index];
    state.playIndex = index;
    state.settings.text = item.text;
    setCtlValue('textInput', item.text);
    updateTextCount();
    renderAll();
    updatePlaylistActive();
    updatePlaylistBadge();
    scheduleNext();
  }

  function startPlaylist() {
    if (!state.playlist.length) { showToast('节目单还是空的，先添加一条吧'); return; }
    if (state.paused) setPaused(false);
    showPlaylistItem(0);
    showToast('开始播放节目单');
  }

  function stopPlaylist(silent) {
    clearTimeout(state.playlistTimer);
    state.playlistTimer = 0;
    state.playIndex = -1;
    updatePlaylistActive();
    updatePlaylistBadge();
    if (!silent) showToast('已停止节目单');
  }

  function scheduleNext() {
    clearTimeout(state.playlistTimer);
    state.playlistTimer = 0;
    if (state.playIndex < 0 || state.paused) return;
    const item = state.playlist[state.playIndex];
    if (!item) return;
    state.playlistTimer = setTimeout(() => {
      if (state.paused) return;
      if (!state.loop && !state.random && state.playIndex >= state.playlist.length - 1) {
        stopPlaylist(true);
        return;
      }
      const next = nextPlaylistIndex(state.playIndex, state.playlist.length, state.random, Math.random);
      showPlaylistItem(next);
    }, Math.max(2000, item.duration * 1000));
  }

  function nextManual() {
    if (!state.playlist.length) { showToast('节目单为空'); return; }
    if (state.playIndex < 0) { showPlaylistItem(0); return; }
    const next = nextPlaylistIndex(state.playIndex, state.playlist.length, state.random, Math.random);
    showPlaylistItem(next);
  }

  /* ---------------- 我的应援牌 ---------------- */

  function renderBoards() {
    const box = $('boardsList');
    if (!box) return;
    box.innerHTML = '';
    if (!state.boards.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '还没有保存的应援牌，配置好后点“保存”。';
      box.appendChild(empty);
      return;
    }
    state.boards.forEach((board) => {
      const row = document.createElement('div');
      row.className = 'board-item';
      const name = document.createElement('div');
      name.className = 'board-name';
      name.textContent = board.name;
      name.title = '载入「' + board.name + '」';
      name.style.cursor = 'pointer';
      name.addEventListener('click', () => loadBoard(board.id));
      const time = document.createElement('span');
      time.className = 'board-time';
      time.textContent = fmtDate(board.createdAt);
      const load = document.createElement('button');
      load.type = 'button';
      load.className = 'icon-btn';
      load.textContent = '↺';
      load.title = '载入';
      load.addEventListener('click', () => loadBoard(board.id));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-btn danger';
      del.textContent = '✕';
      del.title = '删除';
      del.addEventListener('click', () => removeBoard(board.id));
      row.appendChild(name);
      row.appendChild(time);
      row.appendChild(load);
      row.appendChild(del);
      box.appendChild(row);
    });
  }

  function saveBoard() {
    const input = $('boardName');
    const typed = input ? String(input.value || '').trim() : '';
    const name = (typed || ('应援牌 ' + (state.boards.length + 1))).slice(0, LIMITS.name);
    const board = {
      id: uid(),
      name: name,
      settings: clone(state.settings) || clampSettings(state.settings),
      playlist: clone(state.playlist) || [],
      createdAt: Date.now()
    };
    state.boards.unshift(board);
    if (state.boards.length > LIMITS.boards) state.boards.length = LIMITS.boards;
    if (input) input.value = '';
    renderBoards();
    scheduleSave();
    showToast('已保存「' + name + '」');
  }

  function loadBoard(id) {
    const board = state.boards.filter((b) => b.id === id)[0];
    if (!board) return;
    stopPlaylist(true);
    state.settings = clampSettings(clone(board.settings) || board.settings);
    state.playlist = normalizePlaylist(clone(board.playlist) || []);
    state.paused = false;
    syncAllControls();
    renderAll();
    scheduleSave();
    showToast('已载入「' + board.name + '」');
  }

  function removeBoard(id) {
    const board = state.boards.filter((b) => b.id === id)[0];
    if (!board) return;
    if (typeof confirm === 'function' && !confirm('删除「' + board.name + '」？')) return;
    state.boards = state.boards.filter((b) => b.id !== id);
    renderBoards();
    scheduleSave();
    showToast('已删除');
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function backupArchive() {
    const data = {
      app: 'cheerboard',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      playlist: state.playlist,
      boards: state.boards,
      loop: state.loop,
      random: state.random
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(blob, 'cheerboard-backup-' + stamp + '.json');
    showToast('存档已导出（不含背景图片）');
  }

  function importArchive(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || ''));
        if (!data || typeof data !== 'object') throw new Error('bad data');
        state.settings = clampSettings(data.settings);
        state.playlist = normalizePlaylist(data.playlist);
        state.boards = normalizeBoards(data.boards);
        state.loop = data.loop !== false;
        state.random = !!data.random;
        if (state.settings.bgType === 'image' && !state.bgImageURL) state.settings.bgType = 'gradient';
        stopPlaylist(true);
        state.paused = false;
        syncAllControls();
        renderAll();
        scheduleSave();
        showToast('存档已导入');
      } catch (e) {
        showToast('导入失败：文件格式不正确');
      }
    };
    reader.onerror = () => showToast('读取文件失败');
    reader.readAsText(file);
  }

  /* ---------------- 分享 ---------------- */

  function shareSettingsSnapshot() {
    const out = {};
    SHARE_KEYS.forEach((key) => { out[key] = state.settings[key]; });
    if (out.bgType === 'image') out.bgType = 'gradient';
    return out;
  }

  function buildSharePayload() {
    return {
      v: 1,
      t: state.settings.text,
      s: shareSettingsSnapshot(),
      p: state.playlist.map((item) => ({ t: item.text, d: item.duration })),
      l: state.loop,
      r: state.random
    };
  }

  function applySharePayload(data) {
    if (!data || typeof data !== 'object') return false;
    const settings = Object.assign({}, data.s || {});
    settings.text = typeof data.t === 'string' ? data.t : (data.s && data.s.text) || '';
    state.settings = clampSettings(settings);
    state.playlist = normalizePlaylist(Array.isArray(data.p)
      ? data.p.map((item) => (typeof item === 'string' ? item : { text: item.t, duration: item.d }))
      : []);
    state.loop = data.l !== false;
    state.random = !!data.r;
    if (state.settings.bgType === 'image' && !state.bgImageURL) state.settings.bgType = 'gradient';
    stopPlaylist(true);
    state.paused = false;
    syncAllControls();
    renderAll();
    scheduleSave();
    return true;
  }

  function readShareHash() {
    const hash = typeof location !== 'undefined' ? String(location.hash || '') : '';
    if (hash.indexOf('#b=') !== 0) return;
    try {
      const data = JSON.parse(decodeShare(hash.slice(3)));
      if (applySharePayload(data)) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
        showToast('已载入分享的应援牌');
      }
    } catch (e) {
      console.warn('分享链接解析失败', e);
    }
  }

  function shareLink() {
    let url = '';
    try {
      const code = encodeShare(JSON.stringify(buildSharePayload()));
      url = location.origin + location.pathname + '#b=' + code;
      try { history.replaceState(null, '', '#b=' + code); } catch (e) { /* ignore */ }
    } catch (e) {
      showToast('生成分享链接失败');
      return;
    }
    const done = () => showToast(url.length > 7000 ? '链接已复制，内容较长部分平台可能打不开' : '分享链接已复制');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => {
        window.prompt('复制分享链接', url);
      });
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch (e) {
        window.prompt('复制分享链接', url);
      }
    }
  }

  /* ---------------- 背景图片 ---------------- */

  function setBgURL(url) {
    if (state.bgObjectURL && state.bgObjectURL !== url) {
      try { URL.revokeObjectURL(state.bgObjectURL); } catch (e) { /* ignore */ }
    }
    state.bgObjectURL = url && url.indexOf('blob:') === 0 ? url : '';
    state.bgImageURL = url || '';
  }

  function compressImage(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob((blob) => {
            URL.revokeObjectURL(url);
            if (blob) resolve(blob);
            else reject(new Error('toBlob failed'));
          }, 'image/jpeg', quality);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('image load failed'));
      };
      img.src = url;
    });
  }

  async function handleBgFile(file) {
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
      showToast('请选择图片文件');
      return;
    }
    showToast('正在处理图片…');
    try {
      const blob = await compressImage(file, 1920, 0.85);
      state.bgBlob = blob;
      setBgURL(URL.createObjectURL(blob));
      try {
        await idbSet('bg', blob);
        try { localStorage.removeItem(BG_LS_KEY); } catch (e) { /* ignore */ }
      } catch (e) {
        try {
          const dataURL = await blobToDataURL(blob);
          localStorage.setItem(BG_LS_KEY, dataURL);
        } catch (e2) { /* 忽略：仅本次会话可用 */ }
      }
      state.settings.bgType = 'image';
      syncControlsLight();
      scheduleRender();
      scheduleSave();
      showToast('背景图片已保存到本机');
    } catch (e) {
      console.warn('背景图片处理失败', e);
      showToast('图片处理失败，请换一张试试');
    }
  }

  async function restoreBgImage() {
    try {
      const blob = await idbGet('bg');
      if (blob) {
        state.bgBlob = blob;
        setBgURL(URL.createObjectURL(blob));
        return;
      }
    } catch (e) { /* fallback below */ }
    try {
      const dataURL = localStorage.getItem(BG_LS_KEY);
      if (dataURL) {
        state.bgBlob = null;
        setBgURL(dataURL);
      }
    } catch (e) { /* ignore */ }
  }

  async function clearBgImage() {
    try { await idbDel('bg'); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(BG_LS_KEY); } catch (e) { /* ignore */ }
    setBgURL('');
    state.bgBlob = null;
    state.settings.bgType = 'gradient';
    syncControlsLight();
    scheduleRender();
    scheduleSave();
    showToast('已移除背景图片');
  }

  /* ---------------- 导出图片 ---------------- */

  function loadImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image load failed')); };
      img.src = url;
    });
  }

  function loadImageFromURL(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image load failed'));
      img.src = url;
    });
  }

  function canvasGradient(ctx, w, h, angleDeg, c1, c2) {
    const rad = (angleDeg - 90) * Math.PI / 180;
    const cx = w / 2;
    const cy = h / 2;
    const len = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
    const dx = Math.cos(rad) * len / 2;
    const dy = Math.sin(rad) * len / 2;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    return grad;
  }

  function drawCoverImage(ctx, img, w, h, fit) {
    const iw = img.width;
    const ih = img.height;
    if (!iw || !ih) return;
    let scale;
    if (fit === 'contain') scale = Math.min(w / iw, h / ih);
    else if (fit === 'auto') scale = 1;
    else scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  function drawExportPattern(ctx, w, h, s, scale) {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    if (s.bgType === 'stars' || s.bgType === 'sakura') {
      const stars = s.bgType === 'stars';
      ctx.fillStyle = stars ? '#05010f' : '#2b0a1b';
      ctx.fillRect(0, 0, w, h);
      const colors = stars
        ? ['#ffffff', '#c7d2fe', '#fef08a', '#a5f3fc', '#fbcfe8']
        : ['#ffb7d5', '#ff8ec4', '#ffd6e8', '#ff9ccc', '#ffc2dd'];
      const count = Math.round(w * h / (stars ? 2200 : 5200));
      for (let i = 0; i < count; i += 1) {
        const x = rnd() * w;
        const y = rnd() * h;
        const r = (stars ? 1 : 2.4) + rnd() * (stars ? 2 : 5);
        ctx.globalAlpha = 0.4 + rnd() * 0.55;
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.beginPath();
        if (stars) ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
        else ctx.ellipse(x, y, r, r * 0.62, rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (s.bgType === 'aurora') {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);
      const spots = [
        [0.18, 0.26, 34, 211, 238],
        [0.84, 0.18, 168, 85, 247],
        [0.52, 0.92, 34, 197, 94]
      ];
      spots.forEach((spot) => {
        const cx = w * spot[0];
        const cy = h * spot[1];
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.58);
        grad.addColorStop(0, 'rgba(' + spot[2] + ',' + spot[3] + ',' + spot[4] + ',0.56)');
        grad.addColorStop(0.72, 'rgba(' + spot[2] + ',' + spot[3] + ',' + spot[4] + ',0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      return;
    }

    if (s.bgType === 'waves') {
      ctx.fillStyle = '#03121f';
      ctx.fillRect(0, 0, w, h);
      const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(21,94,117,0.8)');
      grad.addColorStop(0.5, 'rgba(14,116,144,0.42)');
      grad.addColorStop(1, 'rgba(3,18,31,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(34,211,238,0.16)';
      ctx.lineWidth = Math.max(1, 2 * scale);
      for (let i = 0; i < 12; i += 1) {
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, Math.min(w, h) * (0.12 + i * 0.065), 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }

    if (s.bgType === 'grid') {
      ctx.fillStyle = '#050510';
      ctx.fillRect(0, 0, w, h);
      const step = Math.max(12, 46 * scale);
      ctx.lineWidth = Math.max(1, scale);
      ctx.strokeStyle = 'rgba(34,211,238,0.15)';
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(168,85,247,0.15)';
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      return;
    }

    ctx.fillStyle = canvasGradient(ctx, w, h, s.bgAngle, s.bgFrom, s.bgTo);
    ctx.fillRect(0, 0, w, h);
  }

  function wrapLines(ctx, text, maxWidth) {
    const out = [];
    String(text).split('\n').forEach((para) => {
      if (!para) { out.push(''); return; }
      let line = '';
      Array.from(para).forEach((ch) => {
        const test = line + ch;
        if (line && ctx.measureText(test).width > maxWidth) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      });
      if (line) out.push(line);
    });
    return out.length ? out : [''];
  }

  function drawExportText(ctx, w, h, ratio, stageFont) {
    const s = state.settings;
    const text = s.text;
    if (!text || !text.trim()) return;
    const family = FONTS[s.font] || FONTS.sans;
    const padX = w * Math.max(0.06, (s.padding || 6) / 100);
    const maxW = w - padX * 2;
    const maxH = h * 0.9;
    let fontPx = Math.max(8, stageFont * ratio);
    const lineRatio = s.lineHeight;
    const font = () => (s.italic ? 'italic ' : '') + s.weight + ' ' + fontPx + 'px ' + family;

    let lines = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      ctx.font = font();
      lines = wrapLines(ctx, text, maxW);
      const totalH = lines.length * fontPx * lineRatio;
      if (totalH <= maxH) break;
      fontPx = Math.max(8, fontPx * (maxH / totalH) * 0.98);
    }
    ctx.font = font();
    let widest = 0;
    lines.forEach((line) => { widest = Math.max(widest, ctx.measureText(line).width); });
    if (widest > maxW) {
      fontPx = Math.max(8, fontPx * (maxW / widest));
      ctx.font = font();
      lines = wrapLines(ctx, text, maxW);
    }

    ctx.textAlign = s.align === 'left' ? 'left' : (s.align === 'right' ? 'right' : 'center');
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const x = s.align === 'left' ? padX : (s.align === 'right' ? w - padX : w / 2);
    const lh = fontPx * lineRatio;
    const startY = h / 2 - (lines.length - 1) * lh / 2;

    if (s.mode === 'rainbow') {
      const grad = ctx.createLinearGradient(padX, 0, w - padX, 0);
      grad.addColorStop(0, '#ff5f6d');
      grad.addColorStop(0.25, '#ffc371');
      grad.addColorStop(0.5, '#47cf73');
      grad.addColorStop(0.75, '#4facfe');
      grad.addColorStop(1, '#c471ed');
      ctx.fillStyle = grad;
    } else if (s.gradient) {
      ctx.fillStyle = canvasGradient(ctx, w, h, 90, s.gradientFrom, s.gradientTo);
    } else {
      ctx.fillStyle = s.color;
    }

    ctx.shadowColor = s.glow > 0 ? s.glowColor : 'transparent';
    ctx.shadowBlur = s.glow > 0 ? s.glow * ratio : 0;
    if (s.strokeWidth > 0) {
      ctx.lineWidth = s.strokeWidth * ratio;
      ctx.strokeStyle = s.strokeColor;
    }

    lines.forEach((line, i) => {
      const y = startY + i * lh;
      if (s.strokeWidth > 0) ctx.strokeText(line, x, y);
      ctx.fillText(line, x, y);
    });
    ctx.shadowBlur = 0;
  }

  async function exportImage() {
    const stage = $('stage');
    if (!stage) return;
    showToast('正在生成图片…');
    try {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) throw new Error('stage size');
      const scale = Math.min(2, 1440 / Math.max(rect.width, rect.height));
      const W = Math.round(rect.width * scale);
      const H = Math.round(rect.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no context');
      const s = state.settings;

      ctx.fillStyle = s.bgColor || '#12031f';
      ctx.fillRect(0, 0, W, H);

      if (s.bgType === 'image') {
        const img = state.bgBlob
          ? await loadImageFromBlob(state.bgBlob)
          : (state.bgImageURL ? await loadImageFromURL(state.bgImageURL) : null);
        if (img) {
          ctx.save();
          if (s.blur > 0 && 'filter' in ctx) ctx.filter = 'blur(' + (s.blur * scale) + 'px)';
          drawCoverImage(ctx, img, W, H, s.fit);
          ctx.restore();
        } else {
          ctx.fillStyle = canvasGradient(ctx, W, H, s.bgAngle, s.bgFrom, s.bgTo);
          ctx.fillRect(0, 0, W, H);
        }
      } else if (s.bgType === 'solid') {
        ctx.fillStyle = s.bgColor;
        ctx.fillRect(0, 0, W, H);
      } else if (s.bgType === 'gradient') {
        ctx.fillStyle = canvasGradient(ctx, W, H, s.bgAngle, s.bgFrom, s.bgTo);
        ctx.fillRect(0, 0, W, H);
      } else {
        drawExportPattern(ctx, W, H, s, scale);
      }

      ctx.fillStyle = 'rgba(0,0,0,' + (s.darken / 100) + ')';
      ctx.fillRect(0, 0, W, H);

      if (s.vignette > 0) {
        const radius = Math.max(W, H) * 0.85;
        const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, radius);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,' + (s.vignette / 100) + ')');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      }

      const stageFont = parseFloat(window.getComputedStyle($('textTrack')).fontSize) || baseFontPx();
      drawExportText(ctx, W, H, W / rect.width, stageFont);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('toBlob failed');
      const filename = 'cheerboard-' + Date.now() + '.png';
      if (window.File && navigator.canShare && navigator.share) {
        try {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: '应援牌' });
            showToast('已打开分享');
            return;
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
      }
      downloadBlob(blob, filename);
      showToast('图片已导出');
    } catch (e) {
      console.warn('导出图片失败', e);
      showToast('导出失败，请重试');
    }
  }

  /* ---------------- 全屏 / 常亮 / 暂停 ---------------- */

  function isFullscreen() {
    const stage = $('stage');
    return !!document.fullscreenElement || !!(stage && stage.classList.contains('pseudo-full'));
  }

  function openHud() {
    const stage = $('stage');
    state.hudOpen = true;
    if (stage) stage.classList.add('hud-open');
    scheduleHudHide();
  }

  function closeHud() {
    const stage = $('stage');
    state.hudOpen = false;
    if (stage) stage.classList.remove('hud-open');
    clearTimeout(state.hudTimer);
  }

  function toggleHud() {
    if (state.hudOpen) closeHud();
    else openHud();
  }

  function scheduleHudHide() {
    clearTimeout(state.hudTimer);
    if (!isFullscreen()) return;
    state.hudTimer = setTimeout(closeHud, 3200);
  }

  async function requestWakeLock() {
    try {
      if (!('wakeLock' in navigator) || wakeLock) return;
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) { /* 部分浏览器不支持 */ }
  }

  function releaseWakeLock() {
    try {
      if (wakeLock) wakeLock.release();
    } catch (e) { /* ignore */ }
    wakeLock = null;
  }

  async function enterFullscreen() {
    const stage = $('stage');
    if (!stage) return;
    try {
      if (stage.requestFullscreen) {
        await stage.requestFullscreen({ navigationUI: 'hide' });
      } else if (stage.webkitRequestFullscreen) {
        stage.webkitRequestFullscreen();
      } else {
        state.pseudoFull = true;
        stage.classList.add('pseudo-full');
        document.body.classList.add('fs-lock');
      }
    } catch (e) {
      state.pseudoFull = true;
      stage.classList.add('pseudo-full');
      document.body.classList.add('fs-lock');
    }
    try {
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch (e) { /* 桌面 / iOS 常不支持 */ }
    requestWakeLock();
    openHud();
    scheduleRender();
    showToast('全屏应援中 · 点击画面显示控制条');
  }

  async function exitFullscreen() {
    const stage = $('stage');
    try {
      if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
    } catch (e) { /* ignore */ }
    if (state.pseudoFull) {
      state.pseudoFull = false;
      if (stage) stage.classList.remove('pseudo-full');
      document.body.classList.remove('fs-lock');
    }
    try {
      if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
    } catch (e) { /* ignore */ }
    releaseWakeLock();
    closeHud();
    scheduleRender();
  }

  function setPaused(paused) {
    state.paused = !!paused;
    const stage = $('stage');
    if (stage) stage.classList.toggle('paused', state.paused);
    const btn = $('hudPause');
    if (btn) btn.textContent = state.paused ? '▶' : '⏸';
    state.anims.forEach((anim) => {
      try {
        if (state.paused) anim.pause();
        else anim.play();
      } catch (e) { /* ignore */ }
    });
    if (state.paused) {
      clearTimeout(state.playlistTimer);
      state.playlistTimer = 0;
      clearInterval(state.typeTimer);
      state.typeTimer = 0;
    } else if (state.playIndex >= 0) {
      scheduleNext();
    }
    if (!state.paused && (state.settings.mode === 'typewriter' || state.settings.mode === 'karaoke')) {
      scheduleRender();
    }
  }

  function observeResize() {
    const stage = $('stage');
    if (!stage) return;
    if (typeof ResizeObserver !== 'undefined') {
      try {
        const ro = new ResizeObserver(() => scheduleRender());
        ro.observe(stage);
        return;
      } catch (e) { /* fallback */ }
    }
    window.addEventListener('resize', scheduleRender);
  }

  function bind(id, event, handler) {
    const el = $(id);
    if (el) el.addEventListener(event, handler);
  }

  /* ---------------- 事件绑定 ---------------- */

  function bindControls() {
    populateEmojiControls();
    populateThemes();
    populateModes();
    populateBgTypes();

    bind('textInput', 'input', (e) => {
      if (state.playIndex >= 0) stopPlaylist(true);
      state.settings.text = sanitizeText(e.target.value);
      updateTextCount();
      scheduleRender();
      scheduleSave();
    });

    bind('randomKaomoji', 'click', () => {
      insertText(KAOMOJI[Math.floor(Math.random() * KAOMOJI.length)]);
    });

    bind('fontSelect', 'change', (e) => {
      state.settings.font = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('sizeRange', 'input', (e) => {
      state.settings.fontSize = clampNum(e.target.value, 4, 40, 15);
      setCtlText('sizeVal', state.settings.fontSize);
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('weightRange', 'input', (e) => {
      state.settings.weight = Math.round(clampNum(e.target.value, 300, 900, 900) / 100) * 100;
      setCtlText('weightVal', state.settings.weight);
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('lsRange', 'input', (e) => {
      state.settings.letterSpacing = clampNum(e.target.value, 0, 20, 2);
      setCtlText('lsVal', state.settings.letterSpacing + 'px');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('lhRange', 'input', (e) => {
      state.settings.lineHeight = clampNum(e.target.value, 0.8, 2, 1.2);
      setCtlText('lhVal', state.settings.lineHeight);
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('italicChk', 'change', (e) => {
      state.settings.italic = e.target.checked;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('autoFitChk', 'change', (e) => {
      state.settings.autoFit = e.target.checked;
      scheduleRender();
      scheduleSave();
    });
    bindSeg('#alignSeg', 'align', (value) => {
      state.settings.align = value;
      touchedStyle();
      syncControlsLight();
      scheduleRender();
      scheduleSave();
    });

    bind('maxLines', 'input', (e) => {
      state.settings.maxLines = clampNum(e.target.value, 0, 10, 0);
      setCtlText('maxLinesVal', String(state.settings.maxLines));
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('paragraphGap', 'input', (e) => {
      state.settings.paragraphGap = clampNum(e.target.value, 0, 3, 0.5);
      setCtlText('pgVal', state.settings.paragraphGap.toFixed(1) + 'em');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bindSeg('#overflowSeg', 'overflow', (value) => {
      state.settings.overflowStrategy = value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bindSeg('#wordBreakSeg', 'wb', (value) => {
      state.settings.wordBreak = value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });

    bind('colorPick', 'input', (e) => {
      state.settings.color = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('gradientChk', 'change', (e) => {
      state.settings.gradient = e.target.checked;
      setCtlHidden('gradientRow', !e.target.checked);
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('gradFrom', 'input', (e) => {
      state.settings.gradientFrom = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('gradTo', 'input', (e) => {
      state.settings.gradientTo = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('strokeColor', 'input', (e) => {
      state.settings.strokeColor = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('strokeWidth', 'input', (e) => {
      state.settings.strokeWidth = clampNum(e.target.value, 0, 12, 0);
      setCtlText('strokeWidthVal', state.settings.strokeWidth + 'px');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('glowColor', 'input', (e) => {
      state.settings.glowColor = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('glowRange', 'input', (e) => {
      state.settings.glow = clampNum(e.target.value, 0, 40, 18);
      setCtlText('glowVal', state.settings.glow + 'px');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('speedRange', 'input', (e) => {
      state.settings.speed = clampNum(e.target.value, 10, 300, 60);
      setCtlText('speedVal', state.settings.speed);
      scheduleRender();
      scheduleSave();
    });
    bindSeg('#dirSeg', 'dir', (value) => {
      state.settings.scrollDir = value;
      touchedStyle();
      syncModeControls();
      scheduleRender();
      scheduleSave();
    });

    bind('bgColor', 'input', (e) => {
      state.settings.bgColor = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('bgFrom', 'input', (e) => {
      state.settings.bgFrom = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('bgTo', 'input', (e) => {
      state.settings.bgTo = e.target.value;
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('bgAngle', 'input', (e) => {
      state.settings.bgAngle = clampNum(e.target.value, 0, 360, 135);
      setCtlText('bgAngleVal', state.settings.bgAngle + '°');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bind('blurRange', 'input', (e) => {
      state.settings.blur = clampNum(e.target.value, 0, 20, 0);
      setCtlText('blurVal', state.settings.blur + 'px');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    ['darkenRange', 'darkenRange2'].forEach((id) => {
      bind(id, 'input', (e) => {
        state.settings.darken = clampNum(e.target.value, 0, 90, 25);
        setCtlValue('darkenRange', state.settings.darken);
        setCtlValue('darkenRange2', state.settings.darken);
        setCtlText('darkenVal', state.settings.darken + '%');
        setCtlText('darkenVal2', state.settings.darken + '%');
        touchedStyle();
        scheduleRender();
        scheduleSave();
      });
    });
    bind('vignetteRange', 'input', (e) => {
      state.settings.vignette = clampNum(e.target.value, 0, 90, 0);
      setCtlText('vignetteVal', state.settings.vignette + '%');
      touchedStyle();
      scheduleRender();
      scheduleSave();
    });
    bindSeg('#fitSeg', 'fit', (value) => {
      state.settings.fit = value;
      touchedStyle();
      syncBgControls();
      scheduleRender();
      scheduleSave();
    });
    bind('bgFile', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleBgFile(file);
      e.target.value = '';
    });
    bind('bgClear', 'click', clearBgImage);

    bind('burstChk', 'change', (e) => {
      state.settings.emojiBurst = e.target.checked;
      scheduleSave();
    });
    bind('rainChk', 'change', (e) => {
      state.settings.emojiRain = e.target.checked;
      ensureRain();
      scheduleSave();
      showToast(e.target.checked ? 'emoji 雨已开启' : '已关闭 emoji 雨');
    });
    bind('emojiSet', 'change', (e) => {
      state.settings.emojiSet = e.target.value;
      if (state.settings.emojiRain) {
        stopRain(true);
        ensureRain();
      }
      scheduleSave();
    });
    bind('bpmRange', 'input', (e) => {
      state.settings.bpm = clampNum(e.target.value, 0, 180, 0);
      setCtlText('bpmVal', state.settings.bpm > 0 ? state.settings.bpm + ' BPM' : '关闭');
      scheduleRender();
      scheduleSave();
    });
    bind('vibrateChk', 'change', (e) => {
      state.settings.vibrate = e.target.checked;
      scheduleRender();
      scheduleSave();
    });
    bind('reducedChk', 'change', (e) => {
      state.settings.reducedMotion = e.target.checked;
      ensureRain();
      scheduleRender();
      scheduleSave();
    });

    bind('addPlaylist', 'click', addPlaylistItem);
    bind('playPlaylist', 'click', startPlaylist);
    bind('stopPlaylist', 'click', () => stopPlaylist(false));
    bind('clearPlaylist', 'click', () => {
      if (!state.playlist.length) return;
      if (typeof confirm === 'function' && !confirm('清空整个节目单？')) return;
      stopPlaylist(true);
      state.playlist = [];
      renderPlaylist();
      scheduleSave();
      showToast('节目单已清空');
    });
    bind('loopChk', 'change', (e) => {
      state.loop = e.target.checked;
      scheduleSave();
    });
    bind('randomChk', 'change', (e) => {
      state.random = e.target.checked;
      scheduleSave();
    });

    bind('saveBoard', 'click', saveBoard);
    bind('backupBtn', 'click', backupArchive);
    bind('importBtn', 'click', () => { const input = $('importFile'); if (input) input.click(); });
    bind('importFile', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      importArchive(file);
      e.target.value = '';
    });
    bind('resetAll', 'click', () => {
      if (typeof confirm === 'function' && !confirm('恢复默认设置？当前文字与样式会被重置，节目单与我的应援牌会保留。')) return;
      stopPlaylist(true);
      state.settings = clampSettings({});
      state.paused = false;
      syncAllControls();
      renderAll();
      scheduleSave();
      showToast('已恢复默认设置');
    });

    bind('startBtn', 'click', enterFullscreen);
    bind('fsCorner', 'click', enterFullscreen);
    bind('hudFull', 'click', enterFullscreen);
    bind('hudExit', 'click', exitFullscreen);
    bind('hudPause', 'click', () => { setPaused(!state.paused); scheduleHudHide(); });
    bind('hudNext', 'click', () => { nextManual(); scheduleHudHide(); });
    bind('shareBtn', 'click', shareLink);
    bind('exportBtn', 'click', exportImage);

    const tabs = $('tabs');
    if (tabs) {
      tabs.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('button[data-tab]') : null;
        if (!btn) return;
        document.querySelectorAll('#tabs button').forEach((item) => item.classList.toggle('active', item === btn));
        document.querySelectorAll('.pane').forEach((pane) => pane.classList.toggle('active', pane.dataset.pane === btn.dataset.tab));
      });
    }

    const stage = $('stage');
    if (stage) {
      stage.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('.stage-hud')) return;
        const now = Date.now();
        if (now - state.lastTap < 300) {
          clearTimeout(state.tapTimer);
          state.lastTap = 0;
          setPaused(!state.paused);
          return;
        }
        state.lastTap = now;
        if (state.settings.emojiBurst) {
          const rect = stage.getBoundingClientRect();
          burstAt(e.clientX - rect.left, e.clientY - rect.top);
        }
        state.tapTimer = setTimeout(() => toggleHud(), 260);
      });
    }

    document.addEventListener('fullscreenchange', () => {
      const fs = !!document.fullscreenElement;
      if (fs) {
        requestWakeLock();
        openHud();
        scheduleRender();
      } else if (!state.pseudoFull) {
        releaseWakeLock();
        closeHud();
        try {
          if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
        } catch (e) { /* ignore */ }
        scheduleRender();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isFullscreen()) requestWakeLock();
    });

    document.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPaused(!state.paused);
      } else if (e.key === 'ArrowRight') {
        nextManual();
      } else if (e.key === 'Escape' && isFullscreen()) {
        exitFullscreen();
      }
    });

    window.addEventListener('beforeunload', saveNow);
  }

  function bindSeg(selector, key, handler) {
    const seg = document.querySelector(selector);
    if (!seg) return;
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('button[data-' + key + ']') : null;
      if (!btn) return;
      document.querySelectorAll(selector + ' button').forEach((item) => item.classList.toggle('active', item === btn));
      handler(btn.dataset[key]);
    });
  }

  /* ---------------- 启动 ---------------- */

  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('../../sw.js').catch((err) => {
        console.warn('应援牌 Service Worker 注册失败', err);
      });
    }
  }

  function bootstrap() {
    const stage = $('stage');
    const input = $('textInput');
    if (!stage || !input || typeof stage.addEventListener !== 'function') return;

    const stored = readStored();
    if (stored) {
      state.settings = stored.settings;
      state.playlist = stored.playlist;
      state.boards = stored.boards;
      state.loop = stored.loop;
      state.random = stored.random;
    }

    bindControls();
    syncAllControls();
    renderAll();
    observeResize();
    registerSW();
    readShareHash();

    restoreBgImage().then(() => {
      syncControlsLight();
      renderAll();
    }).catch(() => { /* 无背景图时忽略 */ });
  }

  const api = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    THEMES: THEMES,
    MODES: MODES,
    BG_TYPES: BG_TYPES,
    EMOJI_GROUPS: EMOJI_GROUPS,
    KAOMOJI: KAOMOJI,
    FONTS: FONTS,
    LIMITS: LIMITS,
    clampNum: clampNum,
    colorOr: colorOr,
    sanitizeText: sanitizeText,
    clampSettings: clampSettings,
    normalizePlaylist: normalizePlaylist,
    normalizeBoards: normalizeBoards,
    nextPlaylistIndex: nextPlaylistIndex,
    marqueeCopies: marqueeCopies,
    activeEmojiList: activeEmojiList,
    encodeShare: encodeShare,
    decodeShare: decodeShare
  };
  if (typeof window !== 'undefined') window.__cb = api;

  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
