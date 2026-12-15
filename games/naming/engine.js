/*
 * 字斟名酌 · 评分与起名引擎
 * 无第三方依赖，浏览器与 Node 自检共用。
 */
(function (root) {
  'use strict';

  var TONE_TEXT = { 1: '阴平', 2: '阳平', 3: '上声', 4: '去声' };
  var TONE_MARK = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ' };
  var HOT = new Set(['梓', '涵', '轩', '萱', '怡', '诺', '一', '子', '浩', '宇', '欣', '雨', '诗', '梦', '琪', '悦', '佳', '嘉', '瑞', '泽', '博', '文', '昊', '睿', '彤', '妍', '依', '宸', '沐', '辰', '语', '桐', '然', '安', '宁', '可', '心', '乐', '童', '瑶', '艺', '思']);
  var DIM_LABEL = { sound: '音韵', shape: '字形', meaning: '寓意', unique: '独特' };
  var INITIAL_PLACE = {
    b: '唇音', p: '唇音', m: '唇音', f: '唇音',
    d: '舌尖中', t: '舌尖中', n: '舌尖中', l: '舌尖中',
    g: '舌根', k: '舌根', h: '舌根',
    j: '舌面', q: '舌面', x: '舌面',
    zh: '舌尖后', ch: '舌尖后', sh: '舌尖后', r: '舌尖后',
    z: '舌尖前', c: '舌尖前', s: '舌尖前',
    y: '零声母', w: '零声母'
  };
  var INITIAL_METHOD = {
    b: '塞音', p: '塞音', d: '塞音', t: '塞音', g: '塞音', k: '塞音',
    z: '塞擦音', c: '塞擦音', zh: '塞擦音', ch: '塞擦音', j: '塞擦音', q: '塞擦音',
    f: '擦音', s: '擦音', sh: '擦音', r: '擦音', h: '擦音', x: '擦音',
    m: '鼻音', n: '鼻音', l: '边音', y: '半元音', w: '半元音'
  };
  var TAG_FALLBACK = ['安宁', '品德', '智慧', '文采', '草木', '山水', '星辰', '光明', '美玉', '福泽', '志向', '美好', '温柔', '纯真', '包容', '声音', '时光', '坚韧', '快乐', '自然', '希望', '健康', '自由'];

  var DATA = null;
  var CHAR_MAP = null;
  var LOOKUP_MAP = null;
  var SURNAME_MAP = null;
  var FAMOUS_SET = null;
  var FAMOUS_MAP = null;
  var COMMON_FULL = null;
  var COMMON_GIVEN = null;
  var COMMON_TOP_SURNAMES = null;
  var HOMOPHONES = null;
  var HOMOPHONE_BY_LEN = null;
  var HOMOPHONE_MAP = null;
  var POSITIVE_HOMOPHONES = null;
  var POSITIVE_HOMOPHONE_BY_LEN = null;
  var POSITIVE_HOMOPHONE_MAP = null;
  var BUILTIN_AVOID = null;
  var TAGS = null;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function hashString(text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    var state = seed >>> 0;
    return function () {
      state += 0x6D2B79F5;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function parsePinyin(text) {
    var map = {
      'ā': ['a', 1], 'á': ['a', 2], 'ǎ': ['a', 3], 'à': ['a', 4],
      'ē': ['e', 1], 'é': ['e', 2], 'ě': ['e', 3], 'è': ['e', 4],
      'ī': ['i', 1], 'í': ['i', 2], 'ǐ': ['i', 3], 'ì': ['i', 4],
      'ō': ['o', 1], 'ó': ['o', 2], 'ǒ': ['o', 3], 'ò': ['o', 4],
      'ū': ['u', 1], 'ú': ['u', 2], 'ǔ': ['u', 3], 'ù': ['u', 4],
      'ǖ': ['v', 1], 'ǘ': ['v', 2], 'ǚ': ['v', 3], 'ǜ': ['v', 4],
      'ü': ['v', 0]
    };
    var base = '';
    var tone = 0;
    var source = String(text || '').trim().toLowerCase();
    for (var i = 0; i < source.length; i += 1) {
      var ch = source[i];
      if (map[ch]) {
        base += map[ch][0];
        if (map[ch][1]) tone = map[ch][1];
      } else {
        base += ch;
      }
    }
    return { py: base.replace(/[^a-z]/g, ''), tone: tone };
  }

  function splitSyllable(py) {
    var value = String(py || '').toLowerCase();
    if (!value) return { ini: '', fin: '' };
    if (value.charAt(0) === 'y') {
      var yRest = value.slice(1);
      if (yRest.charAt(0) === 'u') return { ini: 'y', fin: 'v' + yRest.slice(1) };
      if (yRest.charAt(0) === 'i') return { ini: 'y', fin: yRest };
      var yMap = { a: 'ia', e: 'ie', ao: 'iao', ou: 'iu', an: 'ian', ang: 'iang', ing: 'ing', ong: 'iong', o: 'io' };
      return { ini: 'y', fin: yMap[yRest] || ('i' + yRest) };
    }
    if (value.charAt(0) === 'w') {
      var wRest = value.slice(1);
      if (wRest === 'u') return { ini: 'w', fin: 'u' };
      var wMap = { a: 'ua', o: 'uo', ai: 'uai', ei: 'ui', an: 'uan', en: 'un', ang: 'uang', eng: 'ueng' };
      return { ini: 'w', fin: wMap[wRest] || ('u' + wRest) };
    }
    var match = value.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])(.*)$/);
    if (!match) return { ini: '', fin: value };
    var ini = match[1];
    var fin = match[2] || value;
    if (ini === 'j' || ini === 'q' || ini === 'x') {
      if (fin.charAt(0) === 'u') fin = 'v' + fin.slice(1);
    }
    return { ini: ini, fin: fin };
  }

  function toneName(tone) {
    return TONE_TEXT[tone] || '未知';
  }

  function toneMark(tone) {
    return TONE_MARK[tone] || '';
  }

  function isLevel(tone) {
    return tone === 1 || tone === 2;
  }

  function vowelType(fin) {
    if (!fin) return '';
    if (fin.charAt(0) === 'v' || fin === 'iong') return '撮口呼';
    if (fin.charAt(0) === 'i') return '齐齿呼';
    if (fin.charAt(0) === 'u' || fin === 'ong') return '合口呼';
    return '开口呼';
  }

  function enrichChar(item) {
    var syllable = splitSyllable(item.py);
    return Object.assign({}, item, {
      ini: syllable.ini,
      fin: syllable.fin,
      place: INITIAL_PLACE[syllable.ini] || '',
      method: INITIAL_METHOD[syllable.ini] || '',
      vowelType: vowelType(syllable.fin)
    });
  }

  function ensure() {
    if (DATA) return DATA;
    DATA = root.NAMING_DATA || (root.window && root.window.NAMING_DATA);
    if (!DATA) throw new Error('缺少 NAMING_DATA，请先加载 data.js');
    CHAR_MAP = new Map();
    DATA.chars.forEach(function (char) {
      CHAR_MAP.set(char.c, enrichChar(char));
    });
    LOOKUP_MAP = new Map();
    Object.keys(DATA.lookup || {}).forEach(function (char) {
      LOOKUP_MAP.set(char, enrichChar(DATA.lookup[char]));
    });
    SURNAME_MAP = new Map();
    DATA.surnames.forEach(function (surname) {
      SURNAME_MAP.set(surname.n, Object.assign({}, surname, {
        pinyin: surname.p,
        unknown: false
      }));
    });
    FAMOUS_SET = new Set(DATA.famous.map(function (item) { return item.n; }));
    FAMOUS_MAP = new Map(DATA.famous.map(function (item) { return [item.n, item]; }));
    COMMON_FULL = new Set((DATA.common && DATA.common.full) || []);
    COMMON_GIVEN = new Set((DATA.common && DATA.common.given) || []);
    COMMON_TOP_SURNAMES = new Set((DATA.common && DATA.common.surnames) || []);
    HOMOPHONES = (DATA.homophones || []).slice();
    HOMOPHONE_BY_LEN = HOMOPHONES.slice().sort(function (a, b) { return b.py.length - a.py.length; });
    HOMOPHONE_MAP = new Map(HOMOPHONES.map(function (item) { return [item.py, item]; }));
    POSITIVE_HOMOPHONES = (DATA.positiveHomophones || []).slice();
    POSITIVE_HOMOPHONE_BY_LEN = POSITIVE_HOMOPHONES.slice().sort(function (a, b) { return b.py.length - a.py.length; });
    POSITIVE_HOMOPHONE_MAP = new Map(POSITIVE_HOMOPHONES.map(function (item) { return [item.py, item]; }));
    BUILTIN_AVOID = new Map((DATA.avoid || []).map(function (item) { return [item.c, item]; }));
    TAGS = (DATA.tags && DATA.tags.length) ? DATA.tags.slice() : TAG_FALLBACK.slice();
    return DATA;
  }

  function syntheticChar(c) {
    return {
      c: c,
      p: '—',
      py: '',
      t: 0,
      s: 0,
      st: '未知',
      g: 'n',
      tags: [],
      sc: 3,
      m: '字库外字符，暂未收录完整释义。',
      u: '未收录，暂不参与读音、字形与字义的完整评分。',
      wx: null,
      rad: null,
      trad: c,
      lv: null,
      ini: '',
      fin: '',
      readings: [],
      unknown: true
    };
  }

  function lookupChar(c) {
    var item = LOOKUP_MAP.get(c);
    if (!item) return syntheticChar(c);
    return {
      c: c,
      p: item.p,
      py: item.py,
      t: item.t,
      s: item.s,
      st: '未知',
      g: 'n',
      tags: [],
      sc: 3,
      m: '该字未收录人工释义，仅提供读音、笔画等客观数据。',
      u: '测名时从宽评估，建议结合字典进一步确认字义。',
      wx: item.wx,
      rad: item.rad,
      trad: item.trad,
      lv: item.lv,
      ini: item.ini,
      fin: item.fin,
      place: item.place || '',
      method: item.method || '',
      vowelType: item.vowelType || '',
      readings: Array.isArray(item.readings) && item.readings.length ? item.readings.slice() : [{ p: item.p, py: item.py, t: item.t }],
      unknown: false,
      supplement: true,
      multi: !!item.multi
    };
  }

  function getChar(c) {
    ensure();
    var curated = CHAR_MAP.get(c);
    if (curated) return curated;
    if (LOOKUP_MAP.has(c)) return lookupChar(c);
    return null;
  }

  function applyReading(char, override) {
    if (!char || override === undefined || override === null || override === '') return char;
    var options = Array.isArray(char.readings) ? char.readings : [];
    var choice = null;
    if (typeof override === 'number') choice = options[override];
    else {
      var text = String(override);
      choice = options.filter(function (item) {
        return item.p === text || item.py === text || String(item.t) === text;
      })[0] || null;
    }
    if (!choice) return char;
    var syllable = splitSyllable(choice.py);
    return Object.assign({}, char, {
      p: choice.p,
      py: choice.py,
      t: choice.t,
      ini: syllable.ini,
      fin: syllable.fin,
      place: INITIAL_PLACE[syllable.ini] || '',
      method: INITIAL_METHOD[syllable.ini] || '',
      vowelType: vowelType(syllable.fin)
    });
  }

  function getChars() {
    ensure();
    return DATA.chars.map(function (item) { return CHAR_MAP.get(item.c); });
  }

  function getSurnames() {
    ensure();
    return DATA.surnames.slice();
  }

  function getFamous() {
    ensure();
    return DATA.famous.slice();
  }

  function getTags() {
    ensure();
    return TAGS.slice();
  }

  function getHomophones() {
    ensure();
    return HOMOPHONES.slice();
  }

  function getAvoid() {
    ensure();
    return (DATA.avoid || []).slice();
  }

  function getCommon() {
    ensure();
    return DATA.common || { given: [], full: [], surnames: [] };
  }

  function getStats() {
    ensure();
    return Object.assign({}, DATA.stats, { tags: TAGS.length });
  }

  function joinSurnames(first, second) {
    ensure();
    var left = SURNAME_MAP.get(first);
    var right = SURNAME_MAP.get(second);
    if (!left || !right) return null;
    return {
      n: first + second,
      p: left.p + ' ' + right.p,
      pinyin: left.p + ' ' + right.p,
      py: left.py + right.py,
      tones: (left.tones || [left.tone]).concat(right.tones || [right.tone]),
      tone: right.tone,
      s: (left.s || 0) + (right.s || 0),
      lv: null,
      single: false,
      unknown: false,
      joined: true
    };
  }

  function findSurname(input) {
    ensure();
    if (!input) return null;
    if (typeof input === 'object') {
      if (input.n) return input;
      if (input.name) return findSurname(input.name);
    }
    var name = String(input).trim().slice(0, 2);
    if (!name) return null;
    if (SURNAME_MAP.has(name)) return SURNAME_MAP.get(name);
    var nameChars = Array.from(name);
    if (nameChars.length === 2 && SURNAME_MAP.has(nameChars[0]) && SURNAME_MAP.has(nameChars[1])) {
      var joinedPair = joinSurnames(nameChars[0], nameChars[1]);
      if (joinedPair) return joinedPair;
    }
    var chars = Array.from(name).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); });
    if (!chars.length) return null;
    if (chars.length === 1) {
      var single = getChar(chars[0]);
      if (single) {
        return {
          n: single.c,
          p: single.p,
          pinyin: single.p,
          py: single.py,
          tones: [single.t],
          tone: single.t,
          s: single.s,
          lv: single.lv,
          unknown: false,
          fromChar: true
        };
      }
    } else if (chars.length === 2) {
      var first = getChar(chars[0]);
      var second = getChar(chars[1]);
      if (first && second) {
        return {
          n: first.c + second.c,
          p: first.p + ' ' + second.p,
          pinyin: first.p + ' ' + second.p,
          py: first.py + second.py,
          tones: [first.t, second.t],
          tone: second.t,
          s: first.s + second.s,
          lv: null,
          unknown: false,
          fromChar: true
        };
      }
    }
    return {
      n: chars.join(''),
      p: '',
      pinyin: '',
      py: '',
      tones: [],
      tone: 0,
      s: 0,
      lv: null,
      unknown: true
    };
  }

  function parseFullName(input) {
    ensure();
    var text = Array.from(String(input || '')).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); }).join('');
    if (!text) return { surname: null, given: [], full: '', raw: '' };
    var surname = null;
    var chars = Array.from(text);
    if (chars.length >= 2 && SURNAME_MAP.has(chars.slice(0, 2).join(''))) {
      surname = SURNAME_MAP.get(chars.slice(0, 2).join(''));
    } else if (chars.length >= 4 && SURNAME_MAP.has(chars[0]) && SURNAME_MAP.has(chars[1])) {
      surname = joinSurnames(chars[0], chars[1]) || findSurname(chars[0]);
    } else {
      surname = findSurname(chars[0]);
    }
    var surnameLength = surname ? Array.from(surname.n).length : 1;
    var given = Array.from(text.slice(surnameLength));
    return {
      surname: surname,
      given: given,
      full: text,
      raw: String(input || '')
    };
  }

  function normalizeGiven(input, readingOverrides) {
    ensure();
    var source = [];
    var truncated = false;
    if (Array.isArray(input)) {
      source = input.slice();
    } else {
      source = Array.from(String(input || '')).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); });
    }
    if (source.length > 3) {
      source = source.slice(0, 3);
      truncated = true;
    }
    var overrides = readingOverrides && typeof readingOverrides === 'object' ? readingOverrides : {};
    var chars = source.map(function (item) {
      var char;
      if (item && typeof item === 'object' && item.c) char = getChar(item.c) || item;
      else char = getChar(item) || syntheticChar(String(item));
      return applyReading(char, overrides[char.c]);
    });
    return { chars: chars, truncated: truncated };
  }

  function fullPinyin(surname, chars) {
    var parts = [];
    if (surname && surname.py) parts.push(surname.py);
    chars.forEach(function (char) { if (char.py) parts.push(char.py); });
    return parts.join('');
  }

  function pinyinOf(surname, chars) {
    var parts = [];
    if (surname && surname.p) parts.push(surname.p);
    chars.forEach(function (char) { parts.push(char.p || '—'); });
    return parts.join(' ');
  }

  function isFamous(full) {
    ensure();
    return FAMOUS_SET.has(full);
  }

  function homophoneHit(py) {
    ensure();
    var value = String(py || '').toLowerCase();
    if (value.length < 4) return null;
    for (var i = 0; i < HOMOPHONE_BY_LEN.length; i += 1) {
      var item = HOMOPHONE_BY_LEN[i];
      if (value.indexOf(item.py) >= 0) return item;
    }
    return null;
  }

  function surnameSyllables(surname) {
    if (!surname) return [];
    var parts = String(surname.p || '').trim().split(/\s+/).filter(Boolean);
    var tones = Array.isArray(surname.tones) ? surname.tones : [surname.tone];
    if (!parts.length && surname.py) parts = [surname.py];
    return parts.map(function (part, index) {
      var parsed = parsePinyin(part);
      return {
        c: Array.from(String(surname.n || ''))[index] || '',
        p: part,
        py: parsed.py || String(surname.py || ''),
        t: tones[index] || parsed.tone || surname.tone || 0
      };
    });
  }

  function phraseHitName(surname, chars, map) {
    ensure();
    var parts = surnameSyllables(surname).map(function (item) { return item.py; })
      .concat(chars.map(function (char) { return char.py; }))
      .filter(Boolean);
    for (var size = parts.length; size >= 2; size -= 1) {
      for (var start = 0; start + size <= parts.length; start += 1) {
        var key = parts.slice(start, start + size).join('');
        if (key.length >= 4 && map.has(key)) return map.get(key);
      }
    }
    return null;
  }

  function homophoneHitName(surname, chars) {
    return phraseHitName(surname, chars, HOMOPHONE_MAP);
  }

  function commonHit(surname, given) {
    ensure();
    var full = (surname || '') + given;
    var givenHit = COMMON_GIVEN.has(given);
    var fullHit = COMMON_FULL.has(full);
    var topSurname = COMMON_TOP_SURNAMES.has(surname || '');
    var high = fullHit || (givenHit && topSurname);
    return {
      full: high,
      given: givenHit && !high,
      fullHit: fullHit,
      givenHit: givenHit,
      topSurname: topSurname
    };
  }

  function surnameLastChar(surname) {
    if (!surname || !surname.n) return null;
    var chars = Array.from(surname.n);
    return getChar(chars[chars.length - 1]);
  }

  function scoreTonePattern(tones) {
    var values = tones.filter(function (tone) { return tone >= 1 && tone <= 4; });
    if (values.length < 2) return { score: 80, pattern: values.join(''), notes: [] };
    var notes = [];
    var score = 72;
    var same = 0;
    var changes = 0;
    for (var i = 1; i < values.length; i += 1) {
      if (values[i] === values[i - 1]) same += 1;
      else changes += 1;
    }
    if (same === values.length - 1) {
      score -= 22;
      notes.push('全名声调相同，起伏偏平。');
    } else {
      score -= same * 6;
      if (same) notes.push('有相邻声调相同，音律略平。');
    }
    if (changes >= values.length - 1) score += 6;
    var last = values[values.length - 1];
    if (last === 2) score += 10;
    else if (last === 4) score += 7;
    else if (last === 1) score += 5;
    else {
      score -= 6;
      notes.push('末字为上声，收尾略短促。');
    }
    var hasLevel = values.some(isLevel);
    var hasOblique = values.some(function (tone) { return tone >= 3; });
    if (hasLevel && hasOblique) score += 6;
    else if (!hasOblique) {
      score -= 4;
      notes.push('全名声调偏平。');
    } else {
      score -= 5;
      notes.push('全名声调偏沉。');
    }
    if (values.length === 3 && values[0] === values[1] && values[1] !== values[2]) score += 2;
    return { score: clamp(Math.round(score), 40, 100), pattern: values.join(''), notes: notes };
  }

  function normalizeAvoid(input) {
    var raw = Array.isArray(input) ? input : (input ? String(input).split(/[\s,，、;；]+/) : []);
    var chars = new Set();
    var pys = new Set();
    var names = [];
    raw.forEach(function (item) {
      var text = String(item || '').trim();
      if (!text) return;
      var chinese = Array.from(text).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); });
      if (!chinese.length) return;
      if (chinese.length > 1) {
        names.push(chinese.join(''));
        return;
      }
      var ch = chinese[0];
      names.push(ch);
      chars.add(ch);
      var info = getChar(ch);
      if (info && info.py) pys.add(info.py);
    });
    return { chars: chars, pys: pys, names: names, count: names.length };
  }

  function checkAvoid(full, given, chars, avoid) {
    var flags = [];
    var exact = false;
    if (!avoid || (!avoid.chars.size && !avoid.names.length)) return { flags: flags, exact: exact };
    if (avoid.names.indexOf(full) >= 0 || avoid.names.indexOf(given) >= 0) {
      flags.push({ level: 'bad', text: '与避讳名单中的姓名相同。' });
      exact = true;
    }
    chars.forEach(function (char) {
      if (avoid.chars.has(char.c)) {
        flags.push({ level: 'bad', text: '含避讳字「' + char.c + '」。' });
        exact = true;
      } else if (char.py && avoid.pys.has(char.py)) {
        flags.push({ level: 'warn', text: '「' + char.c + '」与避讳字同音，建议留意。' });
      }
    });
    return { flags: flags, exact: exact };
  }

  var RISK_LABEL = {
    very_low: '很低',
    low: '较低',
    medium: '中等',
    high: '较高',
    very_high: '很高'
  };

  function collisionCheck(full, given, surname, chars, options) {
    ensure();
    options = options || {};
    var name = surname ? surname.n : '';
    var common = commonHit(name, given);
    var famousInfo = FAMOUS_MAP.get(full) || null;
    var famous = !!famousInfo;
    var hotCount = chars.filter(function (char) { return HOT.has(char.c); }).length;
    var homophone = homophoneHitName(surname, chars);
    var positive = phraseHitName(surname, chars, POSITIVE_HOMOPHONE_MAP);
    if (positive && homophone) positive = null;
    if (positive && Array.from(positive.text).every(function (ch) { return full.indexOf(ch) >= 0; })) positive = null;
    var avoidCheck = options.avoidCheck || checkAvoid(full, given, chars, options.avoidInfo || normalizeAvoid(options.avoid || ''));
    var builtin = chars.map(function (char) { return BUILTIN_AVOID.get(char.c); }).filter(Boolean);
    var unknown = chars.filter(function (char) { return char.unknown; });
    var factors = [];
    var score = 92;

    function add(delta, level, key, text) {
      score += delta;
      factors.push({ key: key, delta: delta, level: level, text: text });
    }

    if (famous) add(0, 'warn', 'famous', '与名人 ' + full + ' 同名（' + famousInfo.cat + '）：' + famousInfo.note + ' 仅作提示，不计入分数。');
    if (common.fullHit) add(0, 'warn', 'common-full', '命中常见全名人工参考表；仅作常见度提示，不计入分数。');
    else if (common.topSurname && common.givenHit) add(0, 'warn', 'common-surname-given', '常见姓氏与常见名参考叠加；仅作常见度提示，非统计。');
    else if (common.givenHit) add(0, 'warn', 'common-given', '名字本身在常见名参考表中较常见；仅作常见度提示，不计入分数。');
    if (hotCount >= 2) add(-18, 'warn', 'hot-two', '两字均为高频起名用字');
    else if (hotCount === 1) add(-6, 'warn', 'hot-one', '含一个高频起名用字');
    if (chars.length >= 2 && chars[0].c === chars[chars.length - 1].c) add(-12, 'warn', 'repeat', '含叠字，重名概率相对较高');
    if (homophone) add(-26, 'bad', 'homophone', '谐音提醒：' + homophone.text + '（' + homophone.note + '）');
    if (positive) add(0, 'good', 'positive-homophone', '正面谐音：' + positive.text + '（' + positive.note + '）');
    builtin.forEach(function (item) {
      add(-4, 'warn', 'builtin-avoid-' + item.c, '内置避雷：' + item.c + '（' + item.reason + '，' + item.note + '）');
    });
    avoidCheck.flags.forEach(function (flag) {
      add(flag.level === 'bad' ? -92 : -10, flag.level, 'user-avoid', flag.text);
    });
    if (unknown.length) add(-8, 'warn', 'unknown', '字库外字符：' + unknown.map(function (char) { return char.c; }).join('、') + '，部分维度未完整评估。');

    score = clamp(Math.round(score), 0, 100);
    var level = score >= 86 ? 'very_low' : score >= 70 ? 'low' : score >= 52 ? 'medium' : score >= 32 ? 'high' : 'very_high';
    var flags = factors.filter(function (item) { return item.level === 'bad' || item.level === 'warn' || item.level === 'good'; }).map(function (item) {
      return { level: item.level, text: item.text };
    });
    return {
      score: score,
      level: level,
      label: RISK_LABEL[level],
      famous: famous,
      famousInfo: famousInfo,
      homophone: homophone,
      positiveHomophone: positive,
      common: common,
      hotCount: hotCount,
      builtinAvoid: builtin,
      factors: factors,
      flags: flags,
      reasons: factors.length ? factors.map(function (item) { return item.text; }) : ['未命中内置名人、常见名参考表或高频用字表'],
      note: '基于内置名人库、常见名人工参考表、高频用字与谐音表估算；不是公安户籍统计，也不代表真实同龄人重名率。'
    };
  }

  function similarNames(full, given, surname, limit) {
    ensure();
    var max = clamp(parseInt(limit, 10) || 5, 1, 12);
    var surnameName = surname ? surname.n : '';
    var pool = [];
    DATA.common.full.forEach(function (name) {
      pool.push({ name: name, source: '常见名参考', cat: '参考' });
    });
    DATA.common.given.forEach(function (givenName) {
      pool.push({ name: surnameName + givenName, source: '常见名参考', cat: '参考' });
    });
    DATA.famous.forEach(function (item) {
      pool.push({ name: item.n, source: '名人', cat: item.cat });
    });

    var seen = new Set();
    var scored = [];
    pool.forEach(function (item) {
      if (item.name === full || seen.has(item.name)) return;
      seen.add(item.name);
      var itemGiven = (surnameName && item.name.indexOf(surnameName) === 0) ? item.name.slice(surnameName.length) : item.name.slice(1);
      var commonChars = Array.from(itemGiven).filter(function (ch) { return given.indexOf(ch) >= 0; }).length;
      var sameSurname = (surnameName && item.name.indexOf(surnameName) === 0) ? 1 : 0;
      var givenStart = sameSurname ? surnameName.length : 1;
      var sameFirst = given && item.name.charAt(givenStart) === given.charAt(0) ? 1 : 0;
      var sameLast = given && item.name.charAt(item.name.length - 1) === given.charAt(given.length - 1) ? 1 : 0;
      if (!commonChars && !sameFirst && !sameLast) return;
      var similarity = commonChars * 0.24 + sameSurname * 0.2 + sameFirst * 0.2 + sameLast * 0.2;
      if (similarity < 0.42) return;
      scored.push({
        name: item.name,
        source: item.source,
        cat: item.cat,
        similarity: Math.min(0.99, similarity),
        reason: [
          sameSurname ? '同姓' : '',
          sameFirst ? '首字相同' : '',
          sameLast ? '末字相同' : '',
          commonChars ? '共用' + commonChars + '字' : ''
        ].filter(Boolean).join('，')
      });
    });
    scored.sort(function (a, b) {
      if (b.similarity !== a.similarity) return b.similarity - a.similarity;
      return a.name.localeCompare(b.name, 'zh');
    });
    return scored.slice(0, max);
  }

  function scoreSound(surname, chars, options) {
    var notes = [];
    var known = chars.filter(function (char) { return char.t > 0; });
    if (!known.length) {
      return { score: 72, notes: ['字库外字符，读音未完整评估。'], tonePattern: '' };
    }
    if (known.some(function (char) { return char.multi; })) {
      notes.push('含多音字，按常用读音评估。');
    }

    var sequence = surnameSyllables(surname).map(function (item) {
      var known = item.c ? getChar(item.c) : null;
      if (known && known.t > 0) return Object.assign({}, known, { t: item.t || known.t, py: item.py || known.py });
      return { c: item.c, t: item.t, py: item.py, ini: '', fin: '', place: '', method: '', vowelType: '' };
    });
    if (!sequence.length) {
      var surnameChar = surnameLastChar(surname);
      if (surnameChar) sequence.push(surnameChar);
      else if (surname && surname.tone > 0) {
        sequence.push({ c: surname.n, t: surname.tone, py: surname.py, ini: '', fin: '', place: '', method: '', vowelType: '' });
      }
    }
    sequence = sequence.concat(chars);

    var score = 86;
    for (var i = 1; i < sequence.length; i += 1) {
      var left = sequence[i - 1];
      var right = sequence[i];
      if (!left.t || !right.t) continue;
      var weight = i === 1 ? 0.6 : 1;
      var pairs = [];
      if (left.t === right.t) pairs.push([6, '相邻声调相同，音律略平。']);
      if (left.py && right.py && left.py === right.py) pairs.push([22, '相邻两字同音，读来拗口。']);
      if (left.ini && left.ini === right.ini) pairs.push([9, '相邻声母相同，读来略绕口。']);
      if (left.method && left.method === right.method) pairs.push([4, '声母发音方法重复。']);
      if (left.place && left.place === right.place) pairs.push([3, '声母发音部位重复。']);
      if (left.fin && left.fin === right.fin) pairs.push([8, '相邻韵母相同，音色略重复。']);
      if (left.vowelType && left.vowelType === right.vowelType) pairs.push([4, '韵母类别重复，容易叠韵。']);
      pairs.forEach(function (pair) {
        score -= Math.round(pair[0] * weight);
        if (notes.indexOf(pair[1]) < 0) notes.push(pair[1]);
      });
    }

    var tones = sequence.map(function (item) { return item.t; });
    var pattern = scoreTonePattern(tones);
    score = score * 0.7 + pattern.score * 0.3;
    pattern.notes.forEach(function (note) { if (notes.indexOf(note) < 0) notes.push(note); });

    var lastTone = chars[chars.length - 1].t;
    var style = options && options.style;
    if (style === 'loud') {
      if (lastTone === 2 || lastTone === 4) score += 5;
      else if (lastTone === 3) score += 1;
      else {
        score -= 4;
        notes.push('响亮取向更适合二、四声收尾。');
      }
    } else if (style === 'soft') {
      if (lastTone === 1 || lastTone === 3) score += 5;
      else {
        score -= 4;
        notes.push('柔和取向更适合一、三声收尾。');
      }
    }

    var pref = options && options.tonePref;
    if (pref === 'levelEnd') {
      if (isLevel(lastTone)) score += 3;
      else {
        score -= 5;
        notes.push('偏好平声收尾，但末字为仄声。');
      }
    } else if (pref === 'obliqueEnd') {
      if (lastTone >= 3) score += 2;
      else {
        score -= 3;
        notes.push('偏好仄声收尾，但末字为平声。');
      }
    } else if (pref === 'alternating') {
      var hasRepeat = false;
      for (var ti = 1; ti < sequence.length; ti += 1) {
        if (sequence[ti].t && sequence[ti].t === sequence[ti - 1].t) hasRepeat = true;
      }
      if (hasRepeat) {
        score -= 5;
        notes.push('相邻声调存在重复，未形成交替。');
      } else if (sequence.length >= 2) {
        score += 3;
      }
    }

    return { score: clamp(Math.round(score), 45, 100), notes: notes, tonePattern: pattern.pattern };
  }

  function scoreShape(surname, chars) {
    var notes = [];
    var known = chars.filter(function (char) { return char.s > 0; });
    if (!known.length) {
      return { score: 74, notes: ['字库外字符，字形未完整评估。'] };
    }
    var score = 88;
    var count = known.length;
    var sum = known.reduce(function (total, char) { return total + char.s; }, 0);
    var lowTotal = 7 * count;
    var highTotal = 16 * count;

    if (sum < lowTotal) {
      score -= (lowTotal - sum) * 2;
      notes.push('名字笔画偏少，字形略单薄。');
    } else if (sum > highTotal) {
      score -= (sum - highTotal) * 2;
      notes.push('名字笔画偏多，书写略繁。');
    } else if (sum >= 9 * count && sum <= 14 * count) {
      score += 3;
    }

    if (count >= 2) {
      var sizes = known.map(function (char) { return char.s; });
      var diff = Math.max.apply(Math, sizes) - Math.min.apply(Math, sizes);
      if (diff >= 10) {
        score -= (diff - 9) * 2;
        notes.push('字与字笔画悬殊，视觉略失衡。');
      }
      var structures = Array.from(new Set(known.map(function (char) { return char.st; }).filter(function (st) { return st && st !== '未知'; })));
      if (structures.length === 1) {
        score -= 6;
        notes.push('各字结构相同，变化略少。');
      } else if (structures.length >= Math.min(3, count)) {
        score += 4;
      } else if (structures.length > 1) {
        score += 2;
      }
    } else if (sum < 5) {
      score -= 8;
      notes.push('单字笔画偏少。');
    } else if (sum > 15) {
      score -= 6;
      notes.push('单字笔画偏多。');
    }

    if (surname && surname.s > 0) {
      var total = sum + surname.s;
      var maxTotal = 42 + Math.max(0, count - 2) * 6;
      if (total > maxTotal) {
        score -= 4;
        notes.push('全名笔画偏多。');
      } else if (total < 10) {
        score -= 3;
        notes.push('全名笔画偏少。');
      }
    }

    return { score: clamp(Math.round(score), 45, 100), notes: notes };
  }

  function scoreMeaning(surname, chars, options) {
    var notes = [];
    var known = chars.filter(function (char) { return !char.unknown; });
    if (!known.length) {
      return { score: 62, notes: ['字库外字符，字义未完整评估。'] };
    }
    if (!known.some(function (char) { return !char.supplement; })) {
      return { score: 70, notes: ['该字未收录人工释义，字义从宽评估。'] };
    }
    if (known.some(function (char) { return char.supplement; })) {
      notes.push('含未收录人工释义的字，字义从宽评估。');
    }
    var avg = known.reduce(function (total, char) { return total + char.sc; }, 0) / known.length;
    var score = 50 + (avg - 2) * 16;
    var tagSets = known.map(function (char) { return new Set(char.tags || []); });

    if (tagSets.length >= 2) {
      var shared = Array.from(tagSets[0]).filter(function (tag) {
        return tagSets.every(function (set) { return set.has(tag); });
      });
      if (shared.length) {
        score += Math.min(8, shared.length * 4);
        notes.push('名字各字意境相承，语义更完整。');
      } else {
        var union = new Set();
        tagSets.forEach(function (set) { set.forEach(function (tag) { union.add(tag); }); });
        if (union.size >= tagSets.length * 2) {
          score += 3;
          notes.push('名字意象互补，层次较丰富。');
        }
      }
      var signatures = tagSets.map(function (set) { return Array.from(set).sort().join('|'); });
      if (signatures[0] && signatures.every(function (value) { return value === signatures[0]; })) {
        score -= 4;
        notes.push('各字意象几乎重复，略显单薄。');
      }
    }

    var gender = options && options.gender;
    if (gender === 'm' || gender === 'f') {
      var match = known.filter(function (char) { return char.g === gender; }).length;
      var neutral = known.filter(function (char) { return char.g === 'n'; }).length;
      if (match === known.length) {
        score += 5;
        notes.push(gender === 'm' ? '气质偏刚朗。' : '气质偏温婉。');
      } else if (match === 0 && neutral === 0) {
        score -= 7;
        notes.push('与所选气质不太匹配。');
      } else {
        score += 1;
      }
    }

    if (known.some(function (char) { return char.sc <= 2; })) {
      score -= 10;
      notes.push('含寓意偏弱的字。');
    }
    return { score: clamp(Math.round(score), 50, 100), notes: notes };
  }

  function scoreUnique(full, surname, given, chars, options) {
    var collision = collisionCheck(full, given, surname, chars, options);
    return {
      score: collision.score,
      notes: collision.reasons,
      flags: collision.flags,
      famous: collision.famous,
      famousInfo: collision.famousInfo,
      homophone: collision.homophone,
      positiveHomophone: collision.positiveHomophone,
      common: collision.common,
      collision: collision
    };
  }

  function gradeOf(score) {
    if (score >= 90) return 'S';
    if (score >= 88) return 'A';
    if (score >= 84) return 'B';
    if (score >= 80) return 'C';
    return 'D';
  }

  function buildReview(result) {
    var dims = result.dims;
    var entries = Object.keys(dims).map(function (key) {
      return { key: key, value: dims[key], label: DIM_LABEL[key] };
    }).sort(function (a, b) { return b.value - a.value; });
    var strengths = [];
    var suggestions = [];
    var low = entries[entries.length - 1];

    if (dims.sound >= 87) strengths.push('平仄有变化，连读较顺口');
    if (dims.shape >= 87) strengths.push('笔画较匀称，结构有变化');
    if (dims.meaning >= 87) strengths.push('字义完整，意象较统一');
    if (dims.unique >= 87) strengths.push('未命中常见名参考与谐音表，辨识度相对较好');
    if (result.collision && result.collision.positiveHomophone) {
      strengths.unshift('与“' + result.collision.positiveHomophone.text + '”同音，有正面联想');
    }

    if (dims.sound < 80) suggestions.push('可换一个不同声调的字，避免连读发平。');
    if (dims.shape < 80) suggestions.push('注意名字内部的笔画与结构变化，书写会更舒展。');
    if (dims.meaning < 80) suggestions.push('可换一个不同意象的字，让名字层次更丰富。');
    if (dims.unique < 80) suggestions.push('可避开常见名参考表、高频字或名人同名字，降低重名概率。');

    var summary = '';
    if (result.flags && result.flags.some(function (flag) { return flag.level === 'bad' && flag.text.indexOf('谐音') >= 0; })) {
      summary = '存在谐音风险，建议结合方言再读一遍。';
    } else if (result.famous && result.famousInfo) {
      summary = '与名人 ' + result.famousInfo.n + ' 同名，仅作提示；确认语境即可。';
    } else {
      var tone = result.gender === 'm' ? '气质偏清朗' : result.gender === 'f' ? '气质偏温婉' : '气质较中性';
      summary = tone + '，' + (strengths[0] || '整体较均衡') + '。';
      if (low.value < 80) summary += '可再斟酌' + low.label + '。';
    }
    if (!strengths.length) strengths.push('名字整体可用，建议结合家族字辈与方言再读一遍');
    if (!suggestions.length) suggestions.push('整体表现均衡，可重点确认方言读音与书写习惯。');

    return {
      summary: summary,
      strengths: strengths.slice(0, 3),
      suggestions: suggestions.slice(0, 3)
    };
  }

  function genderOf(chars) {
    var known = chars.filter(function (char) { return !char.unknown; });
    if (!known.length) return 'n';
    var female = known.filter(function (char) { return char.g === 'f'; }).length;
    var male = known.filter(function (char) { return char.g === 'm'; }).length;
    if (female > male) return 'f';
    if (male > female) return 'm';
    return 'n';
  }

  function tagsOf(chars) {
    var seen = new Set();
    var result = [];
    chars.forEach(function (char) {
      (char.tags || []).forEach(function (tag) {
        if (!seen.has(tag)) {
          seen.add(tag);
          result.push(tag);
        }
      });
    });
    return result;
  }

  function confidenceOf(surname, chars, avoidInfo) {
    var score = 96;
    var reasons = [];
    if (!surname || surname.unknown) {
      score -= 26;
      reasons.push('姓氏读音或笔画未收录');
    } else if (surname.single === false && !surname.s) {
      score -= 8;
      reasons.push('姓氏笔画参考有限');
    }
    chars.forEach(function (char) {
      if (char.unknown) {
        score -= 20;
        reasons.push(char.c + ' 为字库外字符');
      } else if (char.supplement) {
        score -= 9;
        reasons.push(char.c + ' 仅有通用字典补充信息');
      }
    });
    if (avoidInfo && avoidInfo.count === 0) {
      score -= 4;
      reasons.push('未设置个人避讳');
    }
    score = clamp(Math.round(score), 20, 99);
    return {
      score: score,
      level: score >= 82 ? 'high' : score >= 58 ? 'medium' : 'low',
      label: score >= 82 ? '较高' : score >= 58 ? '中等' : '较低',
      reasons: reasons.length ? reasons : ['主要字段均在本地人工校对字库内'],
      note: '置信度只表示字库字段完整度，不代表名字好坏或命理结论。'
    };
  }

  function scoreName(surnameInput, givenInput, options) {
    ensure();
    var opts = normalizeOptions(options);
    var surname = (surnameInput && typeof surnameInput === 'object' && surnameInput.n) ? surnameInput : findSurname(surnameInput);
    var normalized = normalizeGiven(givenInput, opts.readings);
    var chars = normalized.chars;
    if (!chars.length) return null;
    var given = chars.map(function (char) { return char.c; }).join('');
    var full = (surname ? surname.n : '') + given;
    var avoidInfo = opts.avoidInfo || normalizeAvoid(opts.avoid || opts.avoidChars || '');
    var avoidCheck = checkAvoid(full, given, chars, avoidInfo);
    var sound = scoreSound(surname, chars, opts);
    var shape = scoreShape(surname, chars);
    var meaning = scoreMeaning(surname, chars, opts);
    var unique = scoreUnique(full, surname, given, chars, Object.assign({}, opts, { avoidCheck: avoidCheck, avoidInfo: avoidInfo }));
    var dims = {
      sound: sound.score,
      shape: shape.score,
      meaning: meaning.score,
      unique: unique.score
    };
    var score = Math.round(dims.sound * 0.32 + dims.meaning * 0.30 + dims.shape * 0.20 + dims.unique * 0.18);
    if (unique.homophone) score = Math.min(score, 60);
    if (avoidCheck.exact) score = Math.min(score, 48);
    score = clamp(score, 0, 100);
    var grade = gradeOf(score);
    var notes = [].concat(sound.notes, shape.notes, meaning.notes, unique.notes);
    var flags = unique.flags.slice();
    var banned = chars.filter(function (char) { return opts.bannedGiven.has(char.c); });
    if (banned.length) flags.push({ level: 'warn', text: '含已排除名字用字：' + banned.map(function (char) { return char.c; }).join('、') + '。' });
    if (normalized.truncated) flags.push({ level: 'warn', text: '名字超过三字，暂只取前三字评分。' });
    if (surname && surname.unknown) flags.push({ level: 'warn', text: '姓氏读音或笔画未收录，仅评估名字部分。' });
    var confidence = confidenceOf(surname, chars, avoidInfo);

    var result = {
      full: full,
      given: given,
      surname: surname ? surname.n : '',
      surnameInfo: surname,
      chars: chars,
      pinyin: pinyinOf(surname, chars),
      tonePattern: sound.tonePattern,
      dims: dims,
      score: score,
      grade: grade,
      flags: flags,
      notes: notes,
      tags: tagsOf(chars),
      gender: genderOf(chars),
      famous: unique.famous,
      famousInfo: unique.famousInfo,
      homophone: unique.homophone,
      positiveHomophone: unique.positiveHomophone,
      common: unique.common,
      avoidHit: avoidCheck.exact,
      avoidWarn: avoidCheck.flags.length > 0 && !avoidCheck.exact,
      bannedGiven: banned.length > 0,
      collision: unique.collision,
      confidence: confidence,
      review: null,
      similar: []
    };
    if (!opts.lite) {
      result.review = buildReview(result);
      result.similar = similarNames(full, given, surname, 5);
    }
    return result;
  }

  function firstCharOf(value) {
    var match = Array.from(String(value || '')).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); });
    return match.length ? match[0] : '';
  }

  function toCharSet(value) {
    var result = new Set();
    if (value instanceof Set) {
      value.forEach(function (ch) { if (/^[\u3400-\u9fff]$/.test(ch)) result.add(ch); });
      return result;
    }
    var text = Array.isArray(value) ? value.join('') : String(value || '');
    Array.from(text).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); }).forEach(function (ch) {
      result.add(ch);
    });
    return result;
  }

  function normalizeOptions(options) {
    var opts = Object.assign({}, options || {});
    opts.gender = ['m', 'f', 'n'].indexOf(opts.gender) >= 0 ? opts.gender : 'n';
    opts.genderStrict = !!opts.genderStrict;
    opts.tags = Array.isArray(opts.tags) ? opts.tags.filter(function (tag) { return TAGS.indexOf(tag) >= 0; }) : [];
    opts.minStrokes = clamp(parseInt(opts.minStrokes, 10) || 1, 1, 30);
    opts.maxStrokes = clamp(parseInt(opts.maxStrokes, 10) || 18, 3, 30);
    if (opts.minStrokes > opts.maxStrokes) opts.minStrokes = opts.maxStrokes;
    opts.count = clamp(parseInt(opts.count, 10) || 8, 1, 60);
    opts.totalLimit = clamp(parseInt(opts.totalLimit, 10) || opts.count, opts.count, 500);
    opts.length = clamp(parseInt(opts.length, 10) || 2, 1, 3);
    opts.seed = (opts.seed === undefined || opts.seed === null) ? Date.now() : opts.seed;
    opts.avoidFamous = !!opts.avoidFamous;
    opts.avoidCommon = opts.avoidCommon !== false;
    opts.avoidHomophone = opts.avoidHomophone !== false;
    opts.allowRepeat = !!opts.allowRepeat;
    opts.tonePref = ['any', 'levelEnd', 'obliqueEnd', 'alternating'].indexOf(opts.tonePref) >= 0 ? opts.tonePref : 'any';
    opts.style = ['any', 'loud', 'soft'].indexOf(opts.style) >= 0 ? opts.style : 'any';
    opts.minScore = clamp(parseInt(opts.minScore, 10) || 76, 40, 95);
    opts.lockFirst = firstCharOf(opts.lockFirst || opts.lock);
    opts.lockSecond = firstCharOf(opts.lockSecond);
    opts.lockThird = firstCharOf(opts.lockThird);
    opts.avoidInfo = (opts.avoidInfo && opts.avoidInfo.chars instanceof Set)
      ? opts.avoidInfo
      : normalizeAvoid(opts.avoid || opts.avoidChars || '');
    opts.mustChars = toCharSet(opts.must);
    opts.mustPosition = ['any', 'first', 'second', 'third', 'last'].indexOf(opts.mustPosition) >= 0 ? opts.mustPosition : 'any';
    opts.bannedGiven = toCharSet(opts.bannedGiven || opts.excludeGiven);
    opts.excludeChars = Array.from(toCharSet(opts.excludeChars));
    opts.readings = opts.readings && typeof opts.readings === 'object' ? opts.readings : {};
    return opts;
  }

  function filterChars(options) {
    ensure();
    var opts = normalizeOptions(options);
    return DATA.chars.map(function (item) { return CHAR_MAP.get(item.c); }).filter(function (char) {
      if (char.s > opts.maxStrokes || char.s < opts.minStrokes) return false;
      if (opts.genderStrict && opts.gender === 'm' && char.g === 'f') return false;
      if (opts.genderStrict && opts.gender === 'f' && char.g === 'm') return false;
      if (opts.tags.length && !opts.tags.some(function (tag) { return char.tags.indexOf(tag) >= 0; })) return false;
      if (opts.excludeChars.indexOf(char.c) >= 0) return false;
      if (opts.avoidInfo && opts.avoidInfo.chars.has(char.c)) return false;
      return true;
    });
  }

  function insertTop(list, item, limit) {
    if (list.length >= limit && item.score <= list[list.length - 1].score) return;
    var low = 0;
    var high = list.length;
    while (low < high) {
      var mid = (low + high) >> 1;
      if (list[mid].score >= item.score) low = mid + 1;
      else high = mid;
    }
    list.splice(low, 0, item);
    if (list.length > limit) list.pop();
  }

  function diversify(list, count) {
    var selected = [];
    var counts = [];
    list.forEach(function (item) {
      if (selected.length >= count) return;
      var chars = item.chars || [];
      var okay = true;
      for (var i = 0; i < chars.length; i += 1) {
        counts[i] = counts[i] || {};
        if ((counts[i][chars[i].c] || 0) >= 2) okay = false;
      }
      if (!okay) return;
      selected.push(item);
      chars.forEach(function (char, index) {
        counts[index][char.c] = (counts[index][char.c] || 0) + 1;
      });
    });
    if (selected.length < count) {
      list.forEach(function (item) {
        if (selected.length >= count) return;
        if (selected.indexOf(item) < 0) selected.push(item);
      });
    }
    return selected.slice(0, count);
  }

  function charForInput(c) {
    return getChar(c) || syntheticChar(c);
  }

  function lockKeyOf(index) {
    return ['lockFirst', 'lockSecond', 'lockThird'][index] || '';
  }

  function fixedBlockReason(char, opts) {
    if (!char) return '固定字或必含字为空。';
    if (opts.bannedGiven.has(char.c)) return '固定字或必含字「' + char.c + '」在排除名单中。';
    if (opts.avoidInfo.chars.has(char.c)) return '固定字或必含字「' + char.c + '」在个人避讳字中。';
    if (opts.avoidInfo.pys.has(char.py)) return '固定字或必含字「' + char.c + '」与个人避讳字同音。';
    if (opts.excludeChars.indexOf(char.c) >= 0) return '固定字或必含字「' + char.c + '」在排除字中。';
    if (char.s > 0 && (char.s < opts.minStrokes || char.s > opts.maxStrokes)) {
      return '固定字或必含字「' + char.c + '」为 ' + char.s + ' 画，超出 ' + opts.minStrokes + '–' + opts.maxStrokes + ' 画范围。';
    }
    if (opts.genderStrict && opts.gender === 'm' && char.g === 'f') return '固定字或必含字「' + char.c + '」偏女性气质，与严格筛选冲突。';
    if (opts.genderStrict && opts.gender === 'f' && char.g === 'm') return '固定字或必含字「' + char.c + '」偏男性气质，与严格筛选冲突。';
    if (opts.tags.length && !opts.tags.some(function (tag) { return (char.tags || []).indexOf(tag) >= 0; })) {
      return '固定字或必含字「' + char.c + '」不符合所选意境标签。';
    }
    return '';
  }

  function preparePool(opts) {
    var pool = filterChars(opts);
    var locks = [];
    var length = opts.length;
    for (var i = 0; i < length; i += 1) {
      var key = lockKeyOf(i);
      var value = key ? opts[key] : '';
      locks.push(value ? charForInput(value) : null);
    }
    if (length < 3 && opts.lockThird) {
      return { error: '三字位置固定只适用于三字名。', pool: pool, locks: locks };
    }
    if (opts.mustChars.size && opts.mustPosition !== 'any') {
      var mustList = Array.from(opts.mustChars);
      if (mustList.length > 1) {
        return { error: '指定必含字位置时，只能填写一个必含字。', pool: pool, locks: locks };
      }
      var indexMap = { first: 0, second: 1, third: 2 };
      var target = opts.mustPosition === 'last' ? length - 1 : indexMap[opts.mustPosition];
      if (target === undefined || target < 0 || target >= length) {
        return { error: '当前名字长度无法满足所选必含字位置。', pool: pool, locks: locks };
      }
      if (locks[target] && locks[target].c !== mustList[0]) {
        return { error: '固定字与必含字位置冲突，请调整后再试。', pool: pool, locks: locks };
      }
      locks[target] = charForInput(mustList[0]);
    }
    for (var j = 0; j < locks.length; j += 1) {
      if (!locks[j]) continue;
      var reason = fixedBlockReason(locks[j], opts);
      if (reason) return { error: reason, pool: pool, locks: locks };
      if (!pool.some(function (char) { return char.c === locks[j].c; })) pool.push(locks[j]);
    }
    if (opts.mustPosition === 'any') {
      var musts = Array.from(opts.mustChars);
      for (var k = 0; k < musts.length; k += 1) {
        var mustChar = charForInput(musts[k]);
        var mustReason = fixedBlockReason(mustChar, opts);
        if (mustReason) return { error: mustReason, pool: pool, locks: locks };
        if (!pool.some(function (char) { return char.c === mustChar.c; })) pool.push(mustChar);
      }
    }
    var seen = new Set();
    pool = pool.filter(function (char) {
      if (seen.has(char.c)) return false;
      seen.add(char.c);
      return true;
    });
    for (var m = 0; m < locks.length; m += 1) {
      if (!locks[m]) continue;
      for (var n = m + 1; n < locks.length; n += 1) {
        if (locks[n] && locks[m].c === locks[n].c && !opts.allowRepeat) {
          return { error: '固定字不能重复使用同一个字。', pool: pool, locks: locks };
        }
      }
    }
    return { pool: pool, locks: locks, error: '' };
  }

  function mustSatisfied(chars, opts) {
    if (!opts.mustChars.size) return true;
    if (opts.mustPosition === 'any' || opts.mustPosition === 'last') {
      if (opts.mustPosition === 'last') return opts.mustChars.has(chars[chars.length - 1].c);
      return chars.some(function (char) { return opts.mustChars.has(char.c); });
    }
    var index = { first: 0, second: 1, third: 2 }[opts.mustPosition];
    return index !== undefined && chars[index] && opts.mustChars.has(chars[index].c);
  }

  function passesCandidate(result, opts, requireScore) {
    if (!result) return false;
    if (opts.avoidFamous && result.famous) return false;
    if (opts.avoidHomophone !== false && result.homophone) return false;
    if (result.avoidHit) return false;
    if (opts.avoidHomophone !== false && result.avoidWarn) return false;
    if (opts.avoidCommon && result.common && (result.common.full || result.common.given)) return false;
    if (result.bannedGiven) return false;
    if (!mustSatisfied(result.chars, opts)) return false;
    if (result.flags.some(function (flag) { return flag.level === 'bad'; })) return false;
    if (requireScore && result.score < opts.minScore) return false;
    return true;
  }

  function pickChars(pool, locks, opts, rng) {
    var chars = [];
    var locked = new Set();
    for (var i = 0; i < opts.length; i += 1) {
      if (locks[i]) {
        chars.push(locks[i]);
        locked.add(i);
      } else {
        chars.push(null);
      }
    }
    for (var j = 0; j < opts.length; j += 1) {
      if (chars[j]) continue;
      var pick = null;
      for (var attempt = 0; attempt < 24; attempt += 1) {
        var candidate = pool[Math.floor(rng() * pool.length)];
        if (!candidate) break;
        var duplicate = chars.some(function (char) { return char && char.c === candidate.c; });
        if (duplicate && !opts.allowRepeat) continue;
        if (opts.bannedGiven.has(candidate.c)) continue;
        pick = candidate;
        break;
      }
      if (!pick) return null;
      chars[j] = pick;
    }
    if (opts.mustPosition === 'any' && opts.mustChars.size && !chars.some(function (char) { return opts.mustChars.has(char.c); })) {
      var slots = [];
      for (var k = 0; k < chars.length; k += 1) {
        if (!locked.has(k)) slots.push(k);
      }
      if (!slots.length) return null;
      var slot = slots[Math.floor(rng() * slots.length)];
      var musts = Array.from(opts.mustChars);
      chars[slot] = charForInput(musts[Math.floor(rng() * musts.length)]);
      for (var x = 0; x < chars.length; x += 1) {
        for (var y = x + 1; y < chars.length; y += 1) {
          if (chars[x].c === chars[y].c && !opts.allowRepeat) return null;
        }
      }
    }
    return chars;
  }

  function eachCombination(pool, locks, opts, callback) {
    var chars = new Array(opts.length);
    function walk(index) {
      if (index === opts.length) {
        callback(chars.slice());
        return;
      }
      if (locks[index]) {
        chars[index] = locks[index];
        walk(index + 1);
        return;
      }
      for (var i = 0; i < pool.length; i += 1) {
        var candidate = pool[i];
        var duplicate = false;
        if (!opts.allowRepeat) {
          for (var k = 0; k < index; k += 1) {
            if (chars[k] && chars[k].c === candidate.c) {
              duplicate = true;
              break;
            }
          }
        }
        if (duplicate) continue;
        chars[index] = candidate;
        walk(index + 1);
      }
    }
    walk(0);
  }

  function comboTotal(size, length, allowRepeat) {
    if (length === 1) return size;
    if (allowRepeat) return Math.pow(size, length);
    var total = 1;
    for (var i = 0; i < length; i += 1) total *= Math.max(0, size - i);
    return total;
  }

  function effectiveTotal(pool, locks, opts) {
    var fixed = locks.filter(Boolean);
    if (!opts.allowRepeat) {
      var used = new Set();
      for (var i = 0; i < fixed.length; i += 1) {
        if (used.has(fixed[i].c)) return 0;
        used.add(fixed[i].c);
      }
    }
    var free = locks.filter(function (char) { return !char; }).length;
    if (!free) return 1;
    if (opts.allowRepeat) return Math.pow(pool.length, free);
    var available = pool.length - fixed.length;
    if (available < free) return 0;
    var total = 1;
    for (var j = 0; j < free; j += 1) total *= Math.max(0, available - j);
    return total;
  }

  function generateNames(options) {
    ensure();
    var opts = normalizeOptions(options);
    var surname = findSurname(opts.surname || '');
    var prepared = preparePool(opts);
    var pool = prepared.pool;
    var locks = prepared.locks;
    if (prepared.error) {
      return { names: [], poolSize: pool.length, combos: 0, relaxed: false, options: opts, message: prepared.error };
    }
    if (!pool.length) {
      return { names: [], poolSize: 0, combos: 0, relaxed: false, options: opts, message: '当前筛选条件下没有可用字。' };
    }
    var freeSlots = locks.filter(function (char) { return !char; }).length;
    if (freeSlots && pool.length < (opts.allowRepeat ? 1 : freeSlots)) {
      return { names: [], poolSize: pool.length, combos: 0, relaxed: false, options: opts, message: '可用字太少，无法组成当前长度的名字。' };
    }
    var rng = mulberry32(hashString(String(opts.seed)));
    var candidates = [];
    var seen = new Set();
    var combos = effectiveTotal(pool, locks, opts);
    var exactLimit = 7000;
    var totalLimit = clamp(parseInt(opts.totalLimit, 10) || opts.count, opts.count, 500);

    function consider(chars) {
      var key = chars.map(function (char) { return char.c; }).join('');
      if (seen.has(key)) return;
      seen.add(key);
      var result = scoreName(surname, chars, Object.assign({}, opts, { lite: true }));
      if (!passesCandidate(result, opts, false)) return;
      insertTop(candidates, result, Math.max(400, totalLimit));
    }

    if (freeSlots === 0 || combos <= exactLimit) {
      eachCombination(pool, locks, opts, consider);
    } else {
      var attempts = Math.min(8000, Math.max(1200, opts.count * 260));
      for (var i = 0; i < attempts; i += 1) {
        var chars = pickChars(pool, locks, opts, rng);
        if (!chars) continue;
        consider(chars);
      }
    }

    var filtered = candidates.filter(function (item) { return item.score >= opts.minScore; });
    var relaxed = filtered.length < totalLimit && candidates.length > filtered.length;
    var selected = diversify(filtered.length >= totalLimit ? filtered : candidates, totalLimit);
    selected = selected.map(function (item) {
      var scored = scoreName(surname, item.chars, opts);
      if (scored.score < opts.minScore) scored.relaxedBelow = true;
      return scored;
    });
    return {
      names: selected,
      poolSize: pool.length,
      combos: combos,
      relaxed: relaxed,
      minScore: opts.minScore,
      options: opts,
      message: selected.length ? '' : '当前条件下没有挑到合适的组合，试试放宽意境、笔画或最低分。'
    };
  }

  function scanTop(options, onProgress) {
    ensure();
    var opts = normalizeOptions(options);
    var surname = findSurname(opts.surname || '');
    var prepared = preparePool(opts);
    var pool = prepared.pool;
    var locks = prepared.locks;
    var limit = clamp(parseInt(opts.limit, 10) || opts.count || 30, 1, 500);
    var started = Date.now();
    if (prepared.error) {
      return { names: [], poolSize: pool.length, scanned: 0, total: 0, sampled: false, elapsed: 0, options: opts, message: prepared.error };
    }
    var best = [];
    var scanned = 0;
    var seen = new Set();
    var sampled = opts.length === 3 && locks.some(function (char) { return !char; });
    var sampleSize = sampled ? clamp(parseInt(opts.sampleSize, 10) || 60000, 5000, 120000) : 0;
    var total = sampled ? sampleSize : effectiveTotal(pool, locks, opts);
    var lastReported = 0;

    function reportProgress(force) {
      if (typeof onProgress !== 'function') return;
      if (!force && scanned - lastReported < 4000) return;
      lastReported = scanned;
      try {
        onProgress({ scanned: scanned, total: total });
      } catch (err) { /* 进度回调失败不应中断扫描 */ }
    }

    function consider(chars) {
      var key = chars.map(function (char) { return char.c; }).join('');
      if (seen.has(key)) return;
      seen.add(key);
      scanned += 1;
      var result = scoreName(surname, chars, Object.assign({}, opts, { lite: true }));
      reportProgress(false);
      if (!passesCandidate(result, opts, true)) return;
      insertTop(best, result, limit);
    }

    if (!sampled) {
      eachCombination(pool, locks, opts, consider);
    } else {
      var rng = mulberry32(hashString(String(opts.seed) + '|scan'));
      for (var i = 0; i < sampleSize; i += 1) {
        var chars = pickChars(pool, locks, opts, rng);
        if (chars) consider(chars);
      }
    }
    reportProgress(true);

    var full = best.map(function (item) {
      return scoreName(surname, item.chars, opts);
    });
    return {
      names: full,
      poolSize: pool.length,
      scanned: scanned,
      total: total,
      sampled: sampled,
      elapsed: Date.now() - started,
      options: opts,
      message: full.length ? '' : '当前条件下没有达到最低分的组合，可适当降低最低分或放宽筛选。'
    };
  }

  function relatedChars(input, limit) {
    ensure();
    var char = typeof input === 'object' ? input : CHAR_MAP.get(input);
    if (!char) return [];
    var max = clamp(parseInt(limit, 10) || 8, 1, 30);
    return DATA.chars.map(function (item) { return CHAR_MAP.get(item.c); }).filter(function (item) {
      return item.c !== char.c;
    }).map(function (item) {
      var shared = (item.tags || []).filter(function (tag) { return (char.tags || []).indexOf(tag) >= 0; }).length;
      return { char: item, shared: shared };
    }).filter(function (item) {
      return item.shared > 0;
    }).sort(function (a, b) {
      if (b.shared !== a.shared) return b.shared - a.shared;
      if (b.char.sc !== a.char.sc) return b.char.sc - a.char.sc;
      return a.char.c.localeCompare(b.char.c, 'zh');
    }).slice(0, max).map(function (item) { return item.char; });
  }

  function dayKey(date) {
    var d = date || new Date();
    var month = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + month + '-' + day;
  }

  function dailyWord(salt, date) {
    ensure();
    var key = dayKey(date) + '|' + (salt || '');
    var rng = mulberry32(hashString(key));
    return CHAR_MAP.get(DATA.chars[Math.floor(rng() * DATA.chars.length)].c);
  }

  function dailyName(options, date) {
    ensure();
    var opts = Object.assign({}, options || {});
    opts.count = 1;
    opts.seed = dayKey(date) + '|' + (opts.surname || '') + '|' + (opts.tags || []).join(',');
    var result = generateNames(opts);
    return result.names[0] || null;
  }

  function totalCombos(charCount) {
    var n = parseInt(charCount, 10) || 0;
    return n * (n - 1);
  }

  root.NamingEngine = {
    version: '1.1.0',
    ensure: ensure,
    clamp: clamp,
    hashString: hashString,
    mulberry32: mulberry32,
    parsePinyin: parsePinyin,
    splitSyllable: splitSyllable,
    toneName: toneName,
    toneMark: toneMark,
    gradeOf: gradeOf,
    getStats: getStats,
    getChars: getChars,
    getChar: getChar,
    getSurnames: getSurnames,
    getFamous: getFamous,
    getTags: getTags,
    getHomophones: getHomophones,
    getAvoid: getAvoid,
    getCommon: getCommon,
    findSurname: findSurname,
    parseFullName: parseFullName,
    scoreName: scoreName,
    filterChars: filterChars,
    generateNames: generateNames,
    scanTop: scanTop,
    relatedChars: relatedChars,
    dailyWord: dailyWord,
    dailyName: dailyName,
    collisionCheck: collisionCheck,
    similarNames: similarNames,
    isFamous: isFamous,
    homophoneHit: homophoneHit,
    totalCombos: totalCombos,
    dayKey: dayKey
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
