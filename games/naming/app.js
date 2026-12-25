/*
 * 字斟名酌 · 页面交互
 * 纯静态、无第三方依赖；手机优先，离线可用。
 */
(function (root) {
  'use strict';

  var E = root.NamingEngine;
  var CustomLib = root.NamingCustomLib || null;
  var STORAGE_KEY = 'tiaoqi.naming.v1';
  var TABS = ['generate', 'idiom', 'poetry', 'char', 'test', 'library', 'custom', 'famous', 'favorites', 'charpool'];
  var TAB_GROUPS = {
    generate: ['generate'],
    test: ['test'],
    inspiration: ['idiom', 'poetry', 'char', 'library', 'famous'],
    mine: ['favorites', 'charpool', 'custom']
  };
  var GROUP_LABELS = { generate: '找名字', test: '测已有名', inspiration: '找灵感', mine: '我的短名单' };
  var DIM_LABELS = { sound: '音韵', shape: '字形', meaning: '寓意', unique: '独特', pair: '搭配' };
  var GENDER_LABELS = { n: '中性', m: '偏男宝', f: '偏女宝' };
  var STYLE_LABELS = { any: '不限', loud: '响亮', soft: '柔和' };
  var IDIOM_PAGE = 36;
  var IDIOM_MAX = 300;
  var IDIOM_SORT_LABELS = { score: '综合排序', sound: '音律优先', meaning: '寓意优先', pattern: '取字自然优先', random: '随机排序' };
  var POETRY_PAGE = 36;
  var POETRY_MAX = 300;
  var POETRY_SORT_LABELS = { score: '综合排序', sound: '音律优先', meaning: '寓意优先', random: '随机排序' };
  var RISK_CLASS = { very_low: 'risk-low', low: 'risk-low', medium: 'risk-mid', high: 'risk-high', very_high: 'risk-high' };
  var TASTE_TAGS = ['安宁', '品德', '智慧', '文采', '草木', '山水', '星辰', '光明', '美玉', '福泽', '志向', '美好', '温柔', '纯真', '包容', '声音', '时光', '坚韧', '快乐', '自然', '希望', '健康', '自由'];
  var state = {
    prefs: null,
    results: [],
    resultShown: 0,
    custom: { enabled: true, chars: [] },
    charPool: [],
    charPoolOnly: false,
    customEditing: null,
    customFormTags: [],
    testResult: null,
    favorites: [],
    compare: [],
    history: [],
    feedback: {},
    feedbackMeta: {},
    preference: { likedTags: [], dislikedTags: [], likedChars: [], dislikedChars: [], likedReasons: [], dislikedReasons: [] },
    seenNames: [],
    exposure: {},
    generating: false,
    generateSeq: 0,
    resultFilter: 'all',
    testReadingChoices: {},
    scanning: false,
    scanCancel: null,
    modalReturnFocus: null,
    charLimit: 36,
    famousLimit: 60,
    charFilters: { query: '', gender: 'n', tag: '', structures: [], minStrokes: 1, maxStrokes: 15 },
    libraryMode: 'core',
    libraryFilters: { query: '', tag: '' },
    refLimit: 48,
    refFilters: { query: '', level: '', radical: '', status: 'all', minStrokes: '', maxStrokes: '' },
    famousFilters: { query: '', cat: '' },
    idiom: {
      patterns: [0, 1, 2, 3, 4],
      allowSupplement: true,
      sort: 'score',
      seed: '',
      limit: IDIOM_PAGE,
      structures: [],
      positionStructures: ['', ''],
      minStrokes: 1,
      maxStrokes: 30,
      query: '',
      loading: false,
      result: null,
      lockSig: '',
      error: '',
      dataPromise: null,
      patternsRendered: false,
      worker: undefined,
      seq: 0
    },
    poetry: {
      allowSupplement: true,
      sort: 'score',
      seed: '',
      limit: POETRY_PAGE,
      structures: [],
      positionStructures: ['', ''],
      minStrokes: 1,
      maxStrokes: 30,
      book: '',
      query: '',
      loading: false,
      result: null,
      lockSig: '',
      error: '',
      dataPromise: null,
      worker: undefined,
      booksRendered: false,
      seq: 0
    }
  };
  var els = {};
  var toastTimer = 0;
  var referenceRadicalCache = null;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function genderLabelOf(char) {
    if (!char || !char.g) return '未知';
    return GENDER_LABELS[char.g] || '中性';
  }

  function truncate(text, length) {
    var value = String(text || '');
    return value.length > length ? value.slice(0, length) + '…' : value;
  }

  function formatNumber(value) {
    try {
      return new Intl.NumberFormat('zh-CN').format(value);
    } catch (err) {
      return String(value);
    }
  }

  function formatDate(timestamp) {
    var date = new Date(timestamp);
    if (isNaN(date.getTime())) return '';
    return (date.getMonth() + 1) + '月' + date.getDate() + '日';
  }

  function defaultPrefs() {
    return {
      prefsSchema: 2,
      surname: '李',
      gender: 'n',
      genderStrict: false,
      tags: [],
      structures: [],
      positionStructures: ['', '', ''],
      style: 'any',
      tonePref: 'any',
      minStrokes: 1,
      maxStrokes: 15,
      length: 2,
      avoid: '',
      must: '',
      mustPosition: 'any',
      avoidFamous: false,
      avoidCommon: false,
      avoidHomophone: true,
      allowRepeat: false,
      count: 12,
      minScore: 68,
      maxScore: 100,
      lockFirst: '',
      lockSecond: '',
      lockThird: '',
      seed: 0
    };
  }

  function normalizePrefs(raw) {
    var p = Object.assign(defaultPrefs(), raw || {});
    p.surname = Array.from(String(p.surname || '')).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); }).join('').slice(0, 2) || '李';
    p.gender = ['n', 'm', 'f'].indexOf(p.gender) >= 0 ? p.gender : 'n';
    p.genderStrict = !!p.genderStrict;
    var allowedTags = E && E.getTags ? E.getTags() : TASTE_TAGS;
    p.tags = Array.isArray(p.tags) ? p.tags.filter(function (tag) { return allowedTags.indexOf(tag) >= 0; }) : [];
    var allowedStructures = getStructureOptions();
    p.structures = Array.isArray(p.structures) ? p.structures.filter(function (structure, index, arr) {
      return allowedStructures.indexOf(structure) >= 0 && arr.indexOf(structure) === index;
    }) : [];
    var rawPositions = Array.isArray(p.positionStructures) ? p.positionStructures : [];
    p.positionStructures = [0, 1, 2].map(function (index) {
      var structure = String(rawPositions[index] || '');
      return allowedStructures.indexOf(structure) >= 0 ? structure : '';
    });
    p.style = ['any', 'loud', 'soft'].indexOf(p.style) >= 0 ? p.style : 'any';
    p.tonePref = ['any', 'levelEnd', 'obliqueEnd', 'alternating'].indexOf(p.tonePref) >= 0 ? p.tonePref : 'any';
    p.minStrokes = clamp(parseInt(p.minStrokes, 10) || 1, 1, 18);
    p.maxStrokes = clamp(parseInt(p.maxStrokes, 10) || 15, 1, 18);
    if (p.minStrokes > p.maxStrokes) p.minStrokes = p.maxStrokes;
    p.length = clamp(parseInt(p.length, 10) || 2, 1, 3);
    p.avoid = String(p.avoid || '');
    p.must = Array.from(String(p.must || '')).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); }).join('').slice(0, 1);
    p.mustPosition = ['any', 'first', 'second', 'third', 'last'].indexOf(p.mustPosition) >= 0 ? p.mustPosition : 'any';
    if (p.length < 2 && p.mustPosition === 'second') p.mustPosition = 'any';
    if (p.length < 3 && p.mustPosition === 'third') p.mustPosition = 'any';
    p.avoidFamous = !!p.avoidFamous;
    p.avoidCommon = !!p.avoidCommon;
    p.avoidHomophone = p.avoidHomophone !== false;
    p.allowRepeat = !!p.allowRepeat;
    p.count = clamp(parseInt(p.count, 10) || 12, 1, 60);
    var rawMinScore = parseInt(p.minScore, 10);
    var rawMaxScore = parseInt(p.maxScore, 10);
    p.minScore = isNaN(rawMinScore) ? 68 : clamp(rawMinScore, 0, 100);
    p.maxScore = isNaN(rawMaxScore) ? 100 : clamp(rawMaxScore, 0, 100);
    if (p.minScore > p.maxScore) {
      var swapScore = p.minScore;
      p.minScore = p.maxScore;
      p.maxScore = swapScore;
    }
    p.lockFirst = firstHanChar(p.lockFirst);
    p.lockSecond = firstHanChar(p.lockSecond);
    p.lockThird = firstHanChar(p.lockThird);
    p.seed = Number.isFinite(Number(p.seed)) && Number(p.seed) > 0 ? Number(p.seed) : Date.now();
    return p;
  }

  function firstHanChar(value) {
    return Array.from(String(value || '')).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); })[0] || '';
  }

  function normalizeFeedbackMeta(raw, feedback) {
    var result = {};
    if (!raw || typeof raw !== 'object') return result;
    Object.keys(raw).forEach(function (name) {
      var key = normalizeNameKey(name);
      var item = raw[name];
      if (!key || !item || typeof item !== 'object') return;
      var verdict = item.verdict || (feedback && feedback[key]) || '';
      if (['like', 'dislike'].indexOf(verdict) < 0) return;
      result[key] = {
        verdict: verdict,
        reason: String(item.reason || '').slice(0, 24),
        tags: Array.isArray(item.tags) ? item.tags.slice(0, 6).map(String) : [],
        chars: Array.isArray(item.chars) ? item.chars.slice(0, 3).map(String) : [],
        tonePattern: String(item.tonePattern || '').slice(0, 16),
        gender: ['m', 'f', 'n'].indexOf(item.gender) >= 0 ? item.gender : 'n'
      };
    });
    return result;
  }

  function normalizeSeenNames(value) {
    var result = [];
    var seen = new Set();
    (Array.isArray(value) ? value : []).forEach(function (name) {
      var key = normalizeNameKey(name);
      if (!key || seen.has(key)) return;
      seen.add(key);
      result.push(key);
    });
    return result.slice(-500);
  }

  function normalizeExposureState(value) {
    var result = {};
    if (!value || typeof value !== 'object') return result;
    Object.keys(value).forEach(function (name) {
      var key = normalizeNameKey(name);
      var count = parseInt(value[name], 10);
      if (key && !isNaN(count) && count > 0) result[key] = Math.min(count, 99);
    });
    return result;
  }

  function normalizeFavorite(item) {
    if (!item || !item.full) return null;
    return {
      full: String(item.full).slice(0, 8),
      pinyin: String(item.pinyin || ''),
      score: clamp(parseInt(item.score, 10) || 0, 0, 100),
      grade: String(item.grade || 'D').slice(0, 1),
      dims: item.dims && typeof item.dims === 'object' ? {
        sound: clamp(parseInt(item.dims.sound, 10) || 0, 0, 100),
        shape: clamp(parseInt(item.dims.shape, 10) || 0, 0, 100),
        meaning: clamp(parseInt(item.dims.meaning, 10) || 0, 0, 100),
        unique: clamp(parseInt(item.dims.unique, 10) || 0, 0, 100)
      } : null,
      tags: Array.isArray(item.tags) ? item.tags.slice(0, 6).map(String) : [],
      badges: Array.isArray(item.badges) ? item.badges.slice(0, 3).map(function (text) { return String(text).slice(0, 12); }) : [],
      idiom: String(item.idiom || '').slice(0, 16),
      note: String(item.note || '').slice(0, 80),
      status: ['pending', 'leaning', 'cut'].indexOf(item.status) >= 0 ? item.status : 'pending',
      savedAt: Number(item.savedAt) || Date.now()
    };
  }

  function normalizeFavorites(list) {
    if (!Array.isArray(list)) return [];
    var seen = new Set();
    var result = [];
    list.forEach(function (item) {
      var value = normalizeFavorite(item);
      if (!value || seen.has(value.full)) return;
      seen.add(value.full);
      result.push(value);
    });
    return result.slice(0, 100);
  }

  function normalizeHistory(list) {
    if (!Array.isArray(list)) return [];
    var seen = new Set();
    var result = [];
    list.forEach(function (item) {
      if (!item || !item.full) return;
      var full = String(item.full).slice(0, 8);
      if (seen.has(full)) return;
      seen.add(full);
      result.push({
        full: full,
        score: clamp(parseInt(item.score, 10) || 0, 0, 100),
        grade: String(item.grade || 'D').slice(0, 1),
        at: Number(item.at) || Date.now()
      });
    });
    return result.slice(0, 30);
  }

  function customCharsAll() {
    return state.custom && Array.isArray(state.custom.chars) ? state.custom.chars : [];
  }

  function activeCustomChars() {
    if (!state.custom || state.custom.enabled === false) return [];
    return customCharsAll().slice();
  }

  function customCharOf(c) {
    return customCharsAll().filter(function (item) { return item.c === c; })[0] || null;
  }

  function normalizeNameKey(name) {
    return String(name || '').replace(/\s+/g, '').slice(0, 8);
  }

  function normalizeCharPool(list) {
    var result = [];
    var seen = new Set();
    (Array.isArray(list) ? list : []).forEach(function (item) {
      var c = String(item || '').trim();
      if (!/^[\u3400-\u9fff]$/.test(c) || seen.has(c)) return;
      seen.add(c);
      result.push(c);
    });
    return result.slice(0, 1000);
  }

  function isDislikedName(name) {
    var key = normalizeNameKey(name);
    return !!key && state.feedback[key] === 'dislike';
  }

  function dislikedNames() {
    return Object.keys(state.feedback || {}).filter(function (name) {
      return state.feedback[name] === 'dislike';
    }).map(normalizeNameKey).filter(function (name, index, arr) {
      return name && arr.indexOf(name) === index;
    });
  }

  function activeCharPool() {
    return normalizeCharPool(state.charPool);
  }

  function charPoolBlockedMessage() {
    if (!state.charPoolOnly) return '';
    if (!activeCharPool().length) return '字池还是空的，请先在“字池”页添加钟意的字，或关闭“只用字池”开关。';
    return '';
  }

  function charPoolOptions() {
    if (!state.charPoolOnly) return {};
    var pool = activeCharPool();
    return pool.length ? { charPool: pool } : {};
  }

  function topPreferenceKeys(counts, limit) {
    return Object.keys(counts).sort(function (a, b) {
      if (counts[b] !== counts[a]) return counts[b] - counts[a];
      return a.localeCompare(b, 'zh');
    }).slice(0, limit);
  }

  function buildPreferenceProfile(feedback, feedbackMeta) {
    var likedTags = {};
    var dislikedTags = {};
    var likedChars = {};
    var dislikedChars = {};
    var likedReasons = {};
    var dislikedReasons = {};
    var meta = feedbackMeta || state.feedbackMeta || {};
    var fb = feedback || state.feedback || {};
    Object.keys(meta).forEach(function (name) {
      var item = meta[name];
      if (!item) return;
      var verdict = fb[name] || item.verdict || '';
      if (verdict !== 'like' && verdict !== 'dislike') return;
      var tagTarget = verdict === 'like' ? likedTags : dislikedTags;
      var charTarget = verdict === 'like' ? likedChars : dislikedChars;
      var reasonTarget = verdict === 'like' ? likedReasons : dislikedReasons;
      (item.tags || []).forEach(function (tag) {
        if (tag) tagTarget[tag] = (tagTarget[tag] || 0) + 1;
      });
      (item.chars || []).forEach(function (ch) {
        if (ch) charTarget[ch] = (charTarget[ch] || 0) + 1;
      });
      if (item.reason) reasonTarget[item.reason] = (reasonTarget[item.reason] || 0) + 1;
    });
    return {
      likedTags: topPreferenceKeys(likedTags, 24),
      dislikedTags: topPreferenceKeys(dislikedTags, 24),
      likedChars: topPreferenceKeys(likedChars, 24),
      dislikedChars: topPreferenceKeys(dislikedChars, 24),
      likedReasons: topPreferenceKeys(likedReasons, 16),
      dislikedReasons: topPreferenceKeys(dislikedReasons, 16)
    };
  }

  function recomputePreference() {
    state.preference = buildPreferenceProfile(state.feedback, state.feedbackMeta);
    return state.preference;
  }

  function customOptions() {
    var opts = {};
    var chars = activeCustomChars();
    if (chars.length) opts.customChars = chars;
    var excluded = dislikedNames();
    if (excluded.length) opts.excludedNames = excluded;
    var poolOpts = charPoolOptions();
    if (poolOpts.charPool) opts.charPool = poolOpts.charPool;
    if (state.seenNames && state.seenNames.length) opts.seenNames = state.seenNames.slice(-500);
    if (state.exposure && Object.keys(state.exposure).length) opts.exposure = state.exposure;
    var pref = state.preference;
    if (pref && (pref.likedTags.length || pref.dislikedTags.length || pref.likedChars.length ||
        pref.dislikedChars.length || pref.likedReasons.length || pref.dislikedReasons.length)) {
      opts.preference = pref;
    }
    return opts;
  }

  function mergedChars() {
    var chars = customCharsAll();
    return chars.length ? E.getChars(chars) : E.getChars();
  }

  function charAny(c) {
    var chars = customCharsAll();
    return chars.length ? E.getChar(c, chars) : E.getChar(c);
  }

  function loadState(raw) {
    var value = raw || {};
    var prefsRaw = value.prefs || {};
    if (prefsRaw.prefsSchema !== 2 && prefsRaw.avoidFamous === true) {
      prefsRaw = Object.assign({}, prefsRaw, { avoidFamous: false });
    }
    var feedback = {};
    if (value.feedback && typeof value.feedback === 'object') {
      Object.keys(value.feedback).forEach(function (name) {
        var key = normalizeNameKey(name);
        if (key && ['like', 'dislike'].indexOf(value.feedback[name]) >= 0) feedback[key] = value.feedback[name];
      });
    }
    var disliked = new Set(Object.keys(feedback).filter(function (name) { return feedback[name] === 'dislike'; }));
    var favorites = normalizeFavorites(value.favorites).filter(function (item) { return !disliked.has(normalizeNameKey(item.full)); });
    var history = normalizeHistory(value.history).filter(function (item) { return !disliked.has(normalizeNameKey(item.full)); });
    var feedbackMeta = normalizeFeedbackMeta(value.feedbackMeta, feedback);
    Object.keys(feedbackMeta).forEach(function (name) {
      if (!feedback[name]) delete feedbackMeta[name];
    });
    var profile = buildPreferenceProfile(feedback, feedbackMeta);
    return {
      prefs: normalizePrefs(prefsRaw),
      favorites: favorites,
      history: history,
      feedback: feedback,
      feedbackMeta: feedbackMeta,
      preference: profile,
      seenNames: normalizeSeenNames(value.seenNames),
      exposure: normalizeExposureState(value.exposure),
      charPool: normalizeCharPool(value.charPool),
      charPoolOnly: value.charPoolOnly === true
    };
  }

  function badgesOf(result) {
    var collision = result && result.collision;
    var badges = [];
    if (!collision) return badges;
    if (collision.famous) badges.push('撞名提示');
    else if (collision.common && (collision.common.full || collision.common.given)) badges.push('常见名参考');
    if (collision.homophone) badges.push('谐音风险');
    if (collision.profileNearWord) badges.push('姓氏近音');
    if (result.avoidHit) badges.push('避讳命中');
    if (collision.positiveHomophone) badges.push('正面联想');
    if (result.idiom || (result.idioms && result.idioms.length)) badges.push('成语化用');
    if (result.poem || (result.poems && result.poems.length)) badges.push('诗文出处');
    return badges.slice(0, 3);
  }

  function favoriteFromResult(result) {
    var idiom = result.idiom ? result.idiom.word : (result.idioms && result.idioms[0] ? result.idioms[0].word : '');
    return {
      full: result.full,
      pinyin: result.pinyin,
      score: result.score,
      grade: result.grade,
      dims: Object.assign({}, result.dims),
      tags: (result.tags || []).slice(0, 6),
      badges: badgesOf(result),
      idiom: idiom || '',
      note: '',
      status: 'pending',
      savedAt: Date.now()
    };
  }

  function toggleFavorite(list, item) {
    var value = normalizeFavorite(item);
    if (!value) return list.slice();
    var exists = list.some(function (entry) { return entry.full === value.full; });
    if (exists) return list.filter(function (entry) { return entry.full !== value.full; });
    return [value].concat(list).slice(0, 100);
  }

  function addHistory(list, result) {
    if (!result || !result.full) return list.slice();
    var entry = {
      full: result.full,
      score: result.score,
      grade: result.grade,
      at: Date.now()
    };
    return [entry].concat(list.filter(function (item) { return item.full !== entry.full; })).slice(0, 30);
  }

  function cleanupExcludedFromState() {
    state.favorites = state.favorites.filter(function (item) { return !isDislikedName(item.full); });
    state.compare = state.compare.filter(function (name) { return !isDislikedName(name); });
    state.history = state.history.filter(function (item) { return !isDislikedName(item.full); });
    if (state.testResult && isDislikedName(state.testResult.full)) state.testResult = null;
  }

  function setFeedback(name, next, meta) {
    var key = normalizeNameKey(name);
    if (!key) return '';
    if (state.feedback[key] === next) {
      delete state.feedback[key];
      delete state.feedbackMeta[key];
      recomputePreference();
      return '';
    }
    state.feedback[key] = next;
    var previous = state.feedbackMeta[key] || {};
    state.feedbackMeta[key] = Object.assign({
      verdict: next,
      reason: previous.reason || '',
      tags: previous.tags || [],
      chars: previous.chars || [],
      tonePattern: previous.tonePattern || '',
      gender: previous.gender || 'n'
    }, meta || {}, { verdict: next });
    if (next === 'dislike') {
      state.favorites = state.favorites.filter(function (item) { return normalizeNameKey(item.full) !== key; });
      state.compare = state.compare.filter(function (item) { return normalizeNameKey(item) !== key; });
      state.history = state.history.filter(function (item) { return normalizeNameKey(item.full) !== key; });
      if (state.testResult && normalizeNameKey(state.testResult.full) === key) state.testResult = null;
    }
    recomputePreference();
    return next;
  }

  function restoreExcludedName(name) {
    var key = normalizeNameKey(name);
    if (!key || state.feedback[key] !== 'dislike') return;
    delete state.feedback[key];
    delete state.feedbackMeta[key];
    recomputePreference();
    persist();
    renderResults();
    renderFavorites();
    renderTestResult();
    renderIdiomResults();
    renderPoetryResults();
    renderDaily();
    toast('已恢复「' + key + '」');
  }

  var FEEDBACK_REASONS = {
    like: [
      ['sound', '音韵好听'],
      ['meaning', '寓意喜欢'],
      ['shape', '字形好看'],
      ['unique', '独特不撞名'],
      ['pair', '搭配自然'],
      ['other', '其他']
    ],
    dislike: [
      ['common', '太常见'],
      ['rare', '生僻或补充字'],
      ['homophone', '谐音或近音'],
      ['style', '风格不喜欢'],
      ['pair', '搭配生硬'],
      ['shape', '字形不喜欢'],
      ['meaning', '寓意不喜欢'],
      ['other', '其他']
    ]
  };

  function feedbackMetaFromResult(result) {
    return {
      tags: ((result && result.tags) || []).slice(0, 6).map(String),
      chars: ((result && result.chars) || []).map(function (char) { return char.c; }).slice(0, 3),
      tonePattern: String((result && result.tonePattern) || ''),
      gender: result && result.gender ? result.gender : 'n'
    };
  }

  function openFeedbackReason(result, verdict) {
    if (!result || !result.full || ['like', 'dislike'].indexOf(verdict) < 0) return;
    var name = normalizeNameKey(result.full);
    state.feedbackReasonTarget = { name: name, verdict: verdict };
    var options = FEEDBACK_REASONS[verdict] || [];
    openModal('<h2 id="modalTitle" class="modal-title">' + (verdict === 'like' ? '喜欢哪里？' : '为什么不喜欢？') + ' <small>' + esc(name) + '</small></h2>' +
      '<p class="micro">可选原因只保存在本机，用来轻微调整后续混排，不改变参考分，也不会公开。</p>' +
      '<div class="reason-grid">' + options.map(function (item) {
        return '<button class="reason-pick" data-reason-pick="' + esc(item[0]) + '" type="button"><b>' + esc(item[1]) + '</b></button>';
      }).join('') + '</div>' +
      '<div class="modal-actions"><button class="ghost small" data-reason-skip="1" type="button">暂不说明</button></div>');
  }

  function applyFeedbackReason(reason) {
    var target = state.feedbackReasonTarget;
    if (!target) return;
    var key = normalizeNameKey(target.name);
    var verdict = state.feedback[key] || target.verdict;
    if (!key || ['like', 'dislike'].indexOf(verdict) < 0) {
      state.feedbackReasonTarget = null;
      closeModal();
      return;
    }
    var meta = state.feedbackMeta[key] || { verdict: verdict, tags: [], chars: [] };
    meta.verdict = verdict;
    meta.reason = reason || '';
    state.feedbackMeta[key] = meta;
    recomputePreference();
    persist();
    state.feedbackReasonTarget = null;
    closeModal();
    renderResults();
    renderFavorites();
    renderTestResult();
    renderIdiomResults();
    renderPoetryResults();
    if (verdict === 'dislike') renderDaily();
    renderPreferenceHint();
    toast(reason ? '已记录原因，后续混排会轻微参考' : '已记录反馈');
  }

  function sameStyleGenerate(result) {
    if (!result || !result.full) return;
    var allowedTags = E && E.getTags ? E.getTags() : TASTE_TAGS;
    var tags = ((result.tags || []).filter(function (tag) { return allowedTags.indexOf(tag) >= 0; })).slice(0, 3);
    if (!tags.length) {
      toast('当前结果没有可用于同风格筛选的意境标签');
      return;
    }
    runGenerate(false, { tags: tags, excludedNames: [result.full] });
  }

  function openSwapModal(result) {
    if (!result || !result.chars || !result.chars.length) return;
    var givenChars = result.chars.map(function (char) { return char.c; });
    var buttons = givenChars.map(function (ch, pos) {
      var keep = givenChars.filter(function (_, index) { return index !== pos; }).join('、') || '其余位置';
      return '<button class="reason-pick" data-swap-pos="' + pos + '" data-swap-name="' + esc(result.full) + '" type="button"><b>换第' + (pos + 1) + '字</b><span>保留「' + esc(keep) + '」，替换「' + esc(ch) + '」</span></button>';
    }).join('');
    openModal('<h2 id="modalTitle" class="modal-title">换一个字 <small>' + esc(result.full) + '</small></h2>' +
      '<p class="micro">会保留其余位置为锁字，只替换选中的位置，并排除当前整名。</p>' +
      '<div class="reason-grid">' + buttons + '</div>');
  }

  function swapResultChar(name, pos) {
    var full = normalizeNameKey(name);
    var parsed = E.parseFullName(full);
    var givenChars = Array.from(parsed.given || '');
    if (givenChars.length < 2 || givenChars.length > 3) {
      toast('该名字暂不支持按位置替换');
      return;
    }
    if (pos < 0 || pos >= givenChars.length) return;
    state.prefs = collectPrefs();
    state.prefs.length = givenChars.length;
    if (els.nameLength) els.nameLength.value = String(givenChars.length);
    syncPositionStructureControls();
    syncMustPositionOptions();
    for (var i = 0; i < 3; i += 1) {
      var key = lockKeyFor(i);
      state.prefs[key] = (i < givenChars.length && i !== pos) ? givenChars[i] : '';
    }
    renderLockBar();
    closeModal();
    runGenerate(false, { excludedNames: [full] });
  }

  function buildShareText(result) {
    if (!result) return '';
    var risk = result.collision ? ' · 重名风险' + result.collision.label : '';
    var confidence = result.confidence ? ' · 数据置信度' + result.confidence.label : '';
    var idiom = result.idiom || (result.idioms && result.idioms[0]) || null;
    var idiomLine = idiom && idiom.word ? '可化用成语：' + idiom.word + (idiom.explanation ? '（' + truncate(idiom.explanation, 28) + '）' : '') + '\n' : '';
    var poem = result.poem || (result.poems && result.poems[0]) || null;
    var poemLine = poem && poem.pair ? '可化用诗文：' + poem.book + '《' + poem.title + '》' + (poem.author ? ' · ' + poem.author : '') + '“' + poem.line + '”\n' : '';
    return result.full + '  ' + result.pinyin + '\n' +
      '综合 ' + result.score + ' 分 · ' + result.grade + ' 级' + risk + confidence + '\n' +
      '音韵 ' + result.dims.sound + ' · 字形 ' + result.dims.shape + ' · 寓意 ' + result.dims.meaning + ' · 独特 ' + result.dims.unique +
      (result.pair && typeof result.pair.score === 'number' ? ' · 搭配 ' + result.pair.score : '') + '\n' +
      idiomLine + poemLine +
      (result.review ? result.review.summary : '') + '\n' +
      '评分来自字斟名酌的本地规则；常见名为人工参考，不是户籍统计。';
  }

  function searchChars(chars, query, filters) {
    var q = String(query || '').trim().toLowerCase();
    var opts = filters || {};
    return (chars || []).filter(function (char) {
      if (!char) return false;
      if (opts.gender && opts.gender !== 'n' && char.g !== opts.gender && char.g !== 'n') return false;
      if (opts.tag && (char.tags || []).indexOf(opts.tag) < 0) return false;
      if (opts.structures && opts.structures.length && opts.structures.indexOf(char.st) < 0) return false;
      if (opts.minStrokes && char.s < opts.minStrokes) return false;
      if (opts.maxStrokes && char.s > opts.maxStrokes) return false;
      if (!q) return true;
      var haystack = [char.c, char.p, char.py, char.st, char.m, char.u].concat(char.tags || []).join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    });
  }

  function gradeClass(grade) {
    return 'grade-' + String(grade || 'D').toLowerCase();
  }

  function collisionLabel(collision) {
    if (!collision) return '';
    if (collision.famous) return '撞名提示';
    if (collision.common && collision.common.full) return '常见名参考';
    if (collision.common && collision.common.given) return '常见度提示';
    return collision.label;
  }

  function riskText(result) {
    if (!result || !result.collision) return '';
    return collisionLabel(result.collision);
  }

  function riskClass(collision) {
    if (!collision) return '';
    if (collision.famous || (collision.common && (collision.common.full || collision.common.given))) return 'risk-mid';
    return RISK_CLASS[collision.level] || '';
  }

  function $(selector) {
    return document.querySelector(selector);
  }

  function $$(selector) {
    return Array.prototype.slice.call(document.querySelectorAll(selector));
  }

  function setActive(selector, attr, value) {
    $$(selector).forEach(function (button) {
      button.classList.toggle('active', button.getAttribute(attr) === value);
    });
  }

  function getStructureOptions() {
    return E && E.getStructures ? E.getStructures() : ['上下', '左右', '独体', '半包围', '品字'];
  }

  function renderStructurePicker(container, selected) {
    if (!container) return;
    var chosen = Array.isArray(selected) ? selected : [];
    container.innerHTML = getStructureOptions().map(function (structure) {
      var active = chosen.indexOf(structure) >= 0;
      return '<button class="tag' + (active ? ' active' : '') + '" data-structure="' + esc(structure) + '" type="button" aria-pressed="' + (active ? 'true' : 'false') + '">' + esc(structure) + '</button>';
    }).join('');
  }

  function renderPositionStructureSelect(select, selected) {
    if (!select) return;
    var options = getStructureOptions();
    var value = String(selected || '');
    select.innerHTML = '<option value="">不限</option>' + options.map(function (structure) {
      return '<option value="' + esc(structure) + '">' + esc(structure) + '</option>';
    }).join('');
    select.value = options.indexOf(value) >= 0 ? value : '';
  }

  function toggleStructureList(list, structure) {
    var index = list.indexOf(structure);
    if (index >= 0) list.splice(index, 1);
    else list.push(structure);
    return index < 0;
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        prefs: state.prefs,
        favorites: state.favorites,
        history: state.history,
        feedback: state.feedback,
        feedbackMeta: state.feedbackMeta,
        preference: state.preference,
        seenNames: state.seenNames,
        exposure: state.exposure,
        charPool: state.charPool,
        charPoolOnly: state.charPoolOnly
      }));
    } catch (err) {
      /* 本地存储不可用时保持当前会话 */
    }
  }

  function toast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('show');
    }, 2200);
  }

  function copyText(text) {
    var value = String(text || '');
    if (!value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () {
        toast('已复制');
      }).catch(function () {
        fallbackCopy(value);
      });
      return;
    }
    fallbackCopy(value);
  }

  function fallbackCopy(value) {
    try {
      var area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      toast('已复制');
    } catch (err) {
      toast('复制失败，请长按选择文字');
    }
  }

  function shareText(text) {
    var value = String(text || '');
    if (!value) return;
    if (navigator.share) {
      try {
        var result = navigator.share({ title: '字斟名酌 · 名字参考', text: value });
        if (result && result.catch) result.catch(function () { copyText(value); });
        return;
      } catch (err) {
        copyText(value);
        return;
      }
    }
    copyText(value);
  }

  function openModal(html) {
    if (!els.modal) return;
    state.modalReturnFocus = document.activeElement;
    els.modalBody.innerHTML = html;
    els.modal.hidden = false;
    document.body.classList.add('modal-open');
    var target = els.modal.querySelector('.modal-close') || els.modal.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (target && target.focus) target.focus();
  }

  function closeModal() {
    if (!els.modal || els.modal.hidden) return;
    els.modal.hidden = true;
    els.modalBody.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (state.modalReturnFocus && state.modalReturnFocus.focus) {
      try { state.modalReturnFocus.focus(); } catch (err) { /* ignore */ }
    }
    state.modalReturnFocus = null;
  }

  function trapModalFocus(event) {
    if (!els.modal || els.modal.hidden || event.key !== 'Tab') return;
    var focusable = $$('#modal button, #modal [href], #modal input, #modal select, #modal textarea, #modal [tabindex]:not([tabindex="-1"])')
      .filter(function (node) { return !node.disabled && node.offsetParent !== null; });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function groupForTab(tab) {
    var groups = Object.keys(TAB_GROUPS);
    for (var i = 0; i < groups.length; i += 1) {
      if (TAB_GROUPS[groups[i]].indexOf(tab) >= 0) return groups[i];
    }
    return 'generate';
  }

  function switchTab(tab) {
    if (TABS.indexOf(tab) < 0) return;
    if (tab === 'custom' && !CustomLib) tab = 'favorites';
    var group = groupForTab(tab);
    setActive('.primary-tab', 'data-group', group);
    $$('.primary-tab').forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-group') === group ? 'true' : 'false');
    });
    $$('.tab').forEach(function (button) {
      var selected = button.getAttribute('data-tab') === tab;
      var visible = button.getAttribute('data-group') === group;
      button.hidden = !visible;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
    });
    $$('.panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.getAttribute('data-panel') === tab);
    });
    if (tab === 'idiom') ensureIdiomTab();
    if (tab === 'poetry') ensurePoetryTab();
    if (tab === 'char') renderCharGrid();
    if (tab === 'library') renderLibrary();
    if (tab === 'charpool') renderCharPool();
    if (tab === 'custom') renderCustom();
    if (tab === 'famous') renderFamous();
    if (tab === 'favorites') renderFavorites();
  }

  function populate() {
    var stats = E.getStats();
    var tags = E.getTags();
    if (els.statRow) {
      var activeCustom = activeCustomChars().length;
      var totalChars = stats.chars + (stats.extraChars || 0) + activeCustom;
      els.statRow.innerHTML = [
        ['字库', formatNumber(totalChars) + ' 字'],
        ['组合', formatNumber(totalChars * Math.max(0, totalChars - 1))],
        ['名人', formatNumber(stats.famous) + ' 条'],
        ['姓氏', formatNumber(stats.surnames) + ' 个']
      ].map(function (item) {
        return '<span class="stat"><b>' + esc(item[1]) + '</b><em>' + esc(item[0]) + '</em></span>';
      }).join('');
    }
    if (els.surnameList) {
      els.surnameList.innerHTML = E.getSurnames().map(function (item) {
        return '<option value="' + esc(item.n) + '">' + esc(item.p || '') + '</option>';
      }).join('');
    }
    if (els.tagPicker) {
      var selected = new Set(state.prefs.tags);
      els.tagPicker.innerHTML = TASTE_TAGS.filter(function (tag) { return tags.indexOf(tag) >= 0; }).map(function (tag) {
        return '<button class="tag' + (selected.has(tag) ? ' active' : '') + '" data-tag="' + esc(tag) + '" type="button">' + esc(tag) + '</button>';
      }).join('');
    }
    renderStructurePicker(els.structurePicker, state.prefs.structures);
    renderStructurePicker(els.idiomStructures, state.idiom.structures);
    renderStructurePicker(els.poetryStructures, state.poetry.structures);
    renderStructurePicker(els.charStructures, state.charFilters.structures);
    renderPositionStructureSelect(els.posStructureFirst, state.prefs.positionStructures[0]);
    renderPositionStructureSelect(els.posStructureSecond, state.prefs.positionStructures[1]);
    renderPositionStructureSelect(els.posStructureThird, state.prefs.positionStructures[2]);
    renderPositionStructureSelect(els.idiomStructureFirst, state.idiom.positionStructures[0]);
    renderPositionStructureSelect(els.idiomStructureSecond, state.idiom.positionStructures[1]);
    ['charTag', 'libraryTag'].forEach(function (id) {
      if (!els[id]) return;
      els[id].innerHTML = '<option value="">全部标签</option>' + tags.map(function (tag) {
        return '<option value="' + esc(tag) + '">' + esc(tag) + '</option>';
      }).join('');
    });
    if (els.famousCat) {
      var cats = Array.from(new Set(E.getFamous().map(function (item) { return item.cat; }))).sort(function (a, b) { return a.localeCompare(b, 'zh'); });
      els.famousCat.innerHTML = '<option value="">全部类别</option>' + cats.map(function (cat) {
        return '<option value="' + esc(cat) + '">' + esc(cat) + '</option>';
      }).join('');
    }
    if (els.customLookupCount) els.customLookupCount.textContent = formatNumber(stats.lookup);
  }

  function applyPrefsToForm() {
    var p = state.prefs;
    if (els.surnameInput) els.surnameInput.value = p.surname;
    if (els.idiomSurname && !els.idiomSurname.value.trim()) els.idiomSurname.value = p.surname;
    if (els.poetrySurname && !els.poetrySurname.value.trim()) els.poetrySurname.value = p.surname;
    if (els.styleSelect) els.styleSelect.value = p.style;
    if (els.toneSelect) els.toneSelect.value = p.tonePref;
    if (els.nameLength) els.nameLength.value = String(p.length);
    if (els.posStructureFirst) els.posStructureFirst.value = p.positionStructures[0] || '';
    if (els.posStructureSecond) els.posStructureSecond.value = p.positionStructures[1] || '';
    if (els.posStructureThird) els.posStructureThird.value = p.positionStructures[2] || '';
    if (els.countSelect) els.countSelect.value = String(p.count);
    if (els.strokeMinRange) els.strokeMinRange.value = String(p.minStrokes);
    if (els.strokeRange) els.strokeRange.value = String(p.maxStrokes);
    if (els.strokeVal) els.strokeVal.textContent = p.minStrokes + '–' + p.maxStrokes;
    if (els.strokeMinVal) els.strokeMinVal.textContent = String(p.minStrokes);
    if (els.strokeMaxVal) els.strokeMaxVal.textContent = String(p.maxStrokes);
    if (els.minScoreRange) els.minScoreRange.value = String(p.minScore);
    if (els.maxScoreRange) els.maxScoreRange.value = String(p.maxScore);
    if (els.minScoreVal) els.minScoreVal.textContent = String(p.minScore);
    if (els.maxScoreVal) els.maxScoreVal.textContent = String(p.maxScore);
    if (els.scoreRangeVal) els.scoreRangeVal.textContent = p.minScore + '–' + p.maxScore;
    if (els.avoidInput) els.avoidInput.value = p.avoid;
    if (els.mustInput) els.mustInput.value = p.must;
    if (els.mustPosition) els.mustPosition.value = p.mustPosition;
    syncMustPositionOptions();
    syncPositionStructureControls();
    if (els.avoidFamous) els.avoidFamous.checked = p.avoidFamous;
    if (els.avoidCommon) els.avoidCommon.checked = p.avoidCommon;
    if (els.avoidHomophone) els.avoidHomophone.checked = p.avoidHomophone;
    if (els.allowRepeat) els.allowRepeat.checked = p.allowRepeat;
    if (els.genderStrict) els.genderStrict.checked = p.genderStrict;
    renderLockBar();
    setActive('#genderSeg button', 'data-gender', p.gender);
    $$('#tagPicker .tag').forEach(function (button) {
      button.classList.toggle('active', p.tags.indexOf(button.getAttribute('data-tag')) >= 0);
    });
    $$('#structurePicker .tag').forEach(function (button) {
      var active = p.structures.indexOf(button.getAttribute('data-structure')) >= 0;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    updateSurnameNote();
  }

  function lockKeyFor(pos) {
    return ['lockFirst', 'lockSecond', 'lockThird'][pos] || '';
  }

  function locksSignature() {
    var p = state.prefs || defaultPrefs();
    return [p.lockFirst || '', p.lockSecond || '', p.lockThird || ''].join('|');
  }

  function renderLockBar() {
    if (!els.lockBar) return;
    var p = state.prefs || defaultPrefs();
    var locks = [p.lockFirst, p.lockSecond, p.lockThird];
    var active = [];
    locks.forEach(function (ch, index) {
      if (ch) active.push('<button class="lock-chip" data-unlock-pos="' + index + '" type="button" title="点击解锁">第' + (index + 1) + '字 · ' + esc(ch) + ' ×</button>');
    });
    els.lockBar.innerHTML = '<span class="lock-label">已锁字：</span>' +
      (active.length ? active.join('') + '<button class="tiny" id="clearLocksBtn" type="button">清除锁字</button>' : '<span class="micro">未锁字；点候选卡上的“锁第N字”可固定该位置。</span>');
  }

  function setLockAt(pos, char) {
    var key = lockKeyFor(pos);
    if (!key) return;
    state.prefs[key] = char ? firstHanChar(char) : '';
    renderLockBar();
  }

  function renderTagPickerSelection() {
    if (!document.querySelectorAll) return;
    $$('#tagPicker .tag').forEach(function (button) {
      var active = state.prefs.tags.indexOf(button.getAttribute('data-tag')) >= 0;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function renderPreferenceHint() {
    if (!els.preferenceHint) return;
    var meta = state.feedbackMeta || {};
    var liked = 0;
    var disliked = 0;
    Object.keys(meta).forEach(function (name) {
      var verdict = (state.feedback && state.feedback[name]) || (meta[name] && meta[name].verdict);
      if (verdict === 'like') liked += 1;
      else if (verdict === 'dislike') disliked += 1;
    });
    var p = state.preference || {};
    var reasonBits = [];
    if (p.likedReasons && p.likedReasons.length) reasonBits.push('喜欢原因：' + p.likedReasons.slice(0, 3).join('、'));
    if (p.dislikedReasons && p.dislikedReasons.length) reasonBits.push('回避原因：' + p.dislikedReasons.slice(0, 3).join('、'));
    els.preferenceHint.hidden = false;
    els.preferenceHint.innerHTML = (liked || disliked || reasonBits.length)
      ? '<b>本地偏好</b><span>已参考 ' + liked + ' 个保持项与 ' + disliked + ' 个排除项微调排序' +
        (reasonBits.length ? '；' + esc(reasonBits.join('；')) : '') + '。只影响混排顺序，不改参考分。</span>'
      : '<b>本地偏好</b><span>给名字点“喜欢/不喜欢”并选原因后，会据此微调后续混排；不改变参考分。</span>';
  }

  function clearPreferenceData() {
    state.feedbackMeta = {};
    state.seenNames = [];
    state.exposure = {};
    recomputePreference();
    persist();
    renderPreferenceHint();
    renderResults();
    toast('已清空偏好与曝光记录，已排除名单仍保留');
  }

  function collectPrefs() {
    var p = Object.assign({}, state.prefs);
    if (els.surnameInput) p.surname = els.surnameInput.value;
    if (els.styleSelect) p.style = els.styleSelect.value;
    if (els.toneSelect) p.tonePref = els.toneSelect.value;
    if (els.nameLength) p.length = els.nameLength.value;
    if (els.countSelect) p.count = els.countSelect.value;
    if (els.strokeMinRange) p.minStrokes = els.strokeMinRange.value;
    if (els.strokeRange) p.maxStrokes = els.strokeRange.value;
    if (els.minScoreRange) p.minScore = els.minScoreRange.value;
    if (els.maxScoreRange) p.maxScore = els.maxScoreRange.value;
    if (els.avoidInput) p.avoid = els.avoidInput.value;
    if (els.mustInput) p.must = els.mustInput.value;
    if (els.mustPosition) p.mustPosition = els.mustPosition.value;
    if (els.avoidFamous) p.avoidFamous = els.avoidFamous.checked;
    if (els.avoidCommon) p.avoidCommon = els.avoidCommon.checked;
    if (els.avoidHomophone) p.avoidHomophone = els.avoidHomophone.checked;
    if (els.allowRepeat) p.allowRepeat = els.allowRepeat.checked;
    if (els.genderStrict) p.genderStrict = els.genderStrict.checked;
    p.tags = state.prefs.tags.slice();
    p.structures = state.prefs.structures.slice();
    var fallbackPositions = state.prefs.positionStructures || ['', '', ''];
    p.positionStructures = [
      els.posStructureFirst ? els.posStructureFirst.value : (fallbackPositions[0] || ''),
      els.posStructureSecond ? els.posStructureSecond.value : (fallbackPositions[1] || ''),
      els.posStructureThird ? els.posStructureThird.value : (fallbackPositions[2] || '')
    ];
    return normalizePrefs(p);
  }

  function syncMustPositionOptions() {
    if (!els.mustPosition) return;
    var length = state.prefs ? state.prefs.length : 2;
    Array.from(els.mustPosition.options).forEach(function (option) {
      option.disabled = (option.value === 'second' && length < 2) || (option.value === 'third' && length < 3);
    });
    var selected = els.mustPosition.options[els.mustPosition.selectedIndex];
    if (selected && selected.disabled) {
      els.mustPosition.value = 'any';
      if (state.prefs) state.prefs.mustPosition = 'any';
    }
  }

  function syncPositionStructureControls() {
    var length = state.prefs ? state.prefs.length : 2;
    if (els.nameLength) {
      var parsed = parseInt(els.nameLength.value, 10);
      if (parsed >= 1 && parsed <= 3) length = parsed;
    }
    [['posStructureSecond', 2], ['posStructureThird', 3]].forEach(function (pair) {
      var el = els[pair[0]];
      if (!el) return;
      var disabled = length < pair[1];
      el.disabled = disabled;
      var slot = el.closest ? el.closest('.structure-slot') : null;
      if (slot) slot.classList.toggle('is-disabled', disabled);
    });
  }

  function renderSurnameProfile(profile) {
    var box = els.surnameProfilePanel;
    if (!box) return;
    if (!profile || (!profile.tips?.length && !profile.badWords?.length && !profile.cautionWords?.length && !profile.nearWords?.length && !profile.examples?.length)) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    var parts = [];
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (m) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]); }); };
    if (profile.badWords && profile.badWords.length) {
      parts.push('<div class="profile-row"><b>避雷同音：</b>' + profile.badWords.map(function (w) { return '<span class="profile-chip warn">' + esc(w.text) + '</span>'; }).join(' ') + '</div>');
    }
    if (profile.cautionWords && profile.cautionWords.length) {
      parts.push('<div class="profile-row"><b>同音留意：</b>' + profile.cautionWords.map(function (w) { return '<span class="profile-chip">' + esc(w.text) + '</span>'; }).join(' ') + '</div>');
    }
    if (profile.nearWords && profile.nearWords.length) {
      parts.push('<div class="profile-row"><b>近音留意：</b>' + profile.nearWords.map(function (w) { return '<span class="profile-chip near">' + esc(w.text) + '</span>'; }).join(' ') + '</div>');
    }
    if (profile.tips && profile.tips.length) {
      parts.push('<div class="profile-row"><b>取名建议：</b><ul class="profile-tips">' + profile.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>');
    }
    if (profile.examples && profile.examples.length) {
      parts.push('<div class="profile-row"><b>示例：</b>' + profile.examples.map(function (ex) { return '<span class="profile-chip example">' + esc(ex) + '</span>'; }).join(' ') + '</div>');
    }
    box.innerHTML = parts.join('');
    box.hidden = false;
  }
    function updateSurnameNote() {
    if (!els.surnameInput || !els.surnameNote) return;
    var value = els.surnameInput.value.trim();
    var surname = E.findSurname(value);
    if (!value) {
      els.surnameNote.textContent = '支持单姓、复姓与父母双姓';
      els.surnameNote.className = 'micro';
      renderSurnameProfile(null);
      return;
    }
    if (surname && !surname.unknown) {
      var profile = E.getSurnameProfile(surname.n);
      els.surnameNote.textContent = (surname.p || '') + ' · ' + (surname.s || '?') + ' 画' + (profile && profile.note ? ' · ' + profile.note : '');
      els.surnameNote.className = 'micro ok';
      renderSurnameProfile(profile);
    } else {
      els.surnameNote.textContent = '未收录该姓氏，可继续使用';
      els.surnameNote.className = 'micro warn';
      renderSurnameProfile(null);
    }
  }

  function setBusy(busy, mode) {
    var scanning = busy && mode === 'scan';
    var generating = busy && mode === 'generate';
    if (els.generateBtn) {
      els.generateBtn.disabled = !!busy;
      els.generateBtn.textContent = generating ? '生成中…' : '生成名字';
    }
    if (els.scanBtn) {
      els.scanBtn.disabled = !!generating;
      els.scanBtn.textContent = scanning ? '取消扫描' : '扫全库选优';
    }
  }

  function resultPageSize() {
    return Math.max(parseInt(state.prefs && state.prefs.count, 10) || 12, 12);
  }

  function updateResultsCount() {
    if (!els.resultsCount) return;
    var total = state.results.filter(function (item) { return !isDislikedName(item.full); }).length;
    if (!total) {
      els.resultsCount.textContent = '0 个';
      return;
    }
    if (state.resultFilter === 'liked') {
      els.resultsCount.textContent = visibleResults().length + ' 个喜欢 / ' + total + ' 个';
      return;
    }
    els.resultsCount.textContent = state.resultShown >= total ? total + ' 个' : state.resultShown + ' / ' + total + ' 个';
  }

  function applyGenerateResult(result) {
    var names = Array.isArray(result.names) ? result.names.slice() : [];
    var filtered = names.filter(function (item) { return !isDislikedName(item.full); });
    state.results = filtered;
    state.resultFilter = 'all';
    state.resultShown = Math.min(state.results.length, Math.max(parseInt(state.prefs && state.prefs.count, 10) || 12, 1));
    var enrichOptions = Object.assign({}, state.prefs, { count: state.prefs.count, totalLimit: 500 }, customOptions());
    for (var ei = 0; ei < state.resultShown && ei < state.results.length; ei += 1) {
      var current = state.results[ei];
      if (current && (current._lazy || !current.review)) {
        var enriched = E.enrichNameResult(current, enrichOptions);
        if (current._exposed) enriched._exposed = true;
        state.results[ei] = enriched;
      }
    }
    if (els.generateMeta) {
      var note = result.sampled ? '（三字名从组合中抽样评估，不是逐条扫完）' : '（当前条件下逐条扫描）';
      if (result.scanned !== undefined) {
        var tail = result.names.length > state.resultShown
          ? '；保留前 ' + result.names.length + ' 个，先展示 ' + state.resultShown + ' 个，可继续展开。'
          : '；展示前 ' + result.names.length + ' 个。';
        var scanRange = (result.minScore !== undefined ? result.minScore : state.prefs.minScore) + '–' + (result.maxScore !== undefined ? result.maxScore : state.prefs.maxScore);
        els.generateMeta.textContent = '已' + (result.sampled ? '抽样评估 ' + formatNumber(result.scanned) + ' 种组合' + note : '逐条扫描当前条件下的 ' + formatNumber(result.scanned) + ' 种组合' + note) + '，参考分区间 ' + scanRange + '，用时 ' + (result.elapsed / 1000).toFixed(1) + ' 秒' + tail + '已按风格、用字、全名读音与曝光次数多样性混排；参考分仅作相对比较。';
      } else {
        var below = (result.names || []).filter(function (item) { return item.relaxedBelow; }).length;
        var scoreRange = (result.minScore !== undefined ? result.minScore : state.prefs.minScore) + '–' + (result.maxScore !== undefined ? result.maxScore : state.prefs.maxScore);
        els.generateMeta.textContent = '候选字筛后 ' + result.poolSize + ' 个，共 ' + formatNumber(result.combos) + ' 种有效组合；参考分区间 ' + scoreRange + (result.relaxed ? '，区间内数量不足，已放宽下限展示' + (below ? '，其中 ' + below + ' 个低于区间下限已标注' : '') : '') + '。已按风格、用字、全名读音与曝光次数多样性混排；参考分仅作相对比较。';
      }
    }
    updateResultsCount();
    renderResults();
    if (!state.results.length && els.resultList) {
      var emptyMessage = result.message || (names.length ? '当前结果都已标记为不喜欢，可在“已排除名单”里恢复，或调整条件重新生成。' : '试试放宽笔画、意境或避讳条件。');
      els.resultList.innerHTML = '<div class="empty"><span class="empty-seal">宽</span><h3>没有找到合适的组合</h3><p>' + esc(emptyMessage) + '</p></div>';
    }
  }

  function getScanWorker() {
    if (state.scanWorker !== undefined) return state.scanWorker;
    if (!root.Worker) {
      state.scanWorker = null;
      return null;
    }
    try {
      state.scanWorker = new root.Worker('./naming-worker.js');
    } catch (err) {
      state.scanWorker = null;
    }
    return state.scanWorker;
  }

  function scanAsync(options, onProgress) {
    return new Promise(function (resolve) {
      var worker = getScanWorker();
      if (!worker) {
        resolve(E.scanTop(options));
        return;
      }
      var id = (state.scanSeq || 0) + 1;
      state.scanSeq = id;
      var settled = false;
      function cleanup() {
        worker.onmessage = null;
        worker.onerror = null;
      }
      function finish(value) {
        if (settled) return;
        settled = true;
        cleanup();
        state.scanCancel = null;
        resolve(value);
      }
      function fallback() {
        if (settled) return;
        settled = true;
        cleanup();
        state.scanWorker = null;
        state.scanCancel = null;
        try {
          if (worker.terminate) worker.terminate();
        } catch (err) { /* ignore */ }
        resolve(E.scanTop(options));
      }
      state.scanCancel = function () {
        if (settled) return;
        settled = true;
        cleanup();
        state.scanWorker = null;
        state.scanCancel = null;
        try { if (worker.terminate) worker.terminate(); } catch (err) { /* ignore */ }
        resolve(null);
      };
      worker.onmessage = function (event) {
        var data = event.data || {};
        if (data.id !== id) return;
        if (settled) return;
        if (data.progress) {
          if (typeof onProgress === 'function') onProgress(data.progress);
          return;
        }
        if (data.error) {
          fallback();
          return;
        }
        finish(data.result);
      };
      worker.onerror = fallback;
      try {
        worker.postMessage({ id: id, type: 'scan', options: options });
      } catch (err) {
        fallback();
      }
    });
  }

  function generateAsync(options) {
    return new Promise(function (resolve, reject) {
      var worker = getScanWorker();
      if (!worker) {
        try { resolve(E.generateNames(options)); } catch (err) { reject(err); }
        return;
      }
      var id = 'gen-' + ((state.scanSeq || 0) + 1);
      state.scanSeq = (state.scanSeq || 0) + 1;
      var settled = false;
      function cleanup() {
        worker.onmessage = null;
        worker.onerror = null;
      }
      function fallback() {
        if (settled) return;
        settled = true;
        cleanup();
        state.scanWorker = null;
        try { if (worker.terminate) worker.terminate(); } catch (err) { /* ignore */ }
        try { resolve(E.generateNames(options)); } catch (err) { reject(err); }
      }
      worker.onmessage = function (event) {
        var data = event.data || {};
        if (data.id !== id || settled) return;
        if (data.error) {
          fallback();
          return;
        }
        settled = true;
        cleanup();
        resolve(data.result);
      };
      worker.onerror = fallback;
      try {
        worker.postMessage({ id: id, type: 'generate', options: options });
      } catch (err) {
        fallback();
      }
    });
  }

  function cancelScan() {
    if (state.scanCancel) {
      state.scanCancel();
      return;
    }
    state.scanning = false;
    setBusy(false);
  }

  function ensureIdiomScript() {
    if (root.NAMING_IDIOM_DATA) {
      try { E.setIdiomData(root.NAMING_IDIOM_DATA); } catch (err) { /* ignore */ }
      return Promise.resolve(root.NAMING_IDIOM_DATA);
    }
    if (state.idiom.dataPromise) return state.idiom.dataPromise;
    state.idiom.dataPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = './idiom-data.js';
      script.async = true;
      script.setAttribute('data-naming-idiom', '1');
      script.onload = function () {
        if (!root.NAMING_IDIOM_DATA) {
          state.idiom.dataPromise = null;
          reject(new Error('成语数据未就绪'));
          return;
        }
        try {
          E.setIdiomData(root.NAMING_IDIOM_DATA);
        } catch (err) { /* ignore */ }
        resolve(root.NAMING_IDIOM_DATA);
      };
      script.onerror = function () {
        state.idiom.dataPromise = null;
        reject(new Error('成语数据加载失败，请检查网络后重试'));
      };
      document.head.appendChild(script);
    });
    return state.idiom.dataPromise;
  }

  function getIdiomWorker() {
    if (state.idiom.worker !== undefined) return state.idiom.worker;
    if (!root.Worker) {
      state.idiom.worker = null;
      return null;
    }
    try {
      state.idiom.worker = new root.Worker('./naming-worker.js');
    } catch (err) {
      state.idiom.worker = null;
    }
    return state.idiom.worker;
  }

  function idiomSearchWorker(options) {
    return new Promise(function (resolve, reject) {
      var worker = getIdiomWorker();
      if (!worker) {
        reject(new Error('worker unavailable'));
        return;
      }
      var id = 'idiom-' + Date.now() + '-' + Math.random();
      var settled = false;
      function cleanup() {
        worker.onmessage = null;
        worker.onerror = null;
      }
      worker.onmessage = function (event) {
        var data = event.data || {};
        if (data.id !== id || settled) return;
        settled = true;
        cleanup();
        if (data.error) reject(new Error(data.error));
        else resolve(data.result);
      };
      worker.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        state.idiom.worker = null;
        try { if (worker.terminate) worker.terminate(); } catch (err) { /* ignore */ }
        reject(new Error('worker error'));
      };
      try {
        worker.postMessage({ id: id, type: 'idiom', options: options });
      } catch (err) {
        settled = true;
        cleanup();
        reject(err);
      }
    });
  }

  function collectIdiomOptions() {
    var surname = els.idiomSurname ? els.idiomSurname.value.trim() : '';
    if (!surname) surname = state.prefs.surname || '李';
    var query = els.idiomSearch ? els.idiomSearch.value.trim() : state.idiom.query;
    var allowSupplement = els.idiomAllowSupplement ? els.idiomAllowSupplement.checked : state.idiom.allowSupplement;
    var sort = els.idiomSort ? els.idiomSort.value : state.idiom.sort;
    var minStrokes = clamp(parseInt(els.idiomStrokeMin ? els.idiomStrokeMin.value : state.idiom.minStrokes, 10) || 1, 1, 30);
    var maxStrokes = clamp(parseInt(els.idiomStrokeMax ? els.idiomStrokeMax.value : state.idiom.maxStrokes, 10) || 30, 1, 30);
    if (minStrokes > maxStrokes) {
      if (els.idiomStrokeMin && parseInt(els.idiomStrokeMin.value, 10) === minStrokes) maxStrokes = minStrokes;
      else minStrokes = maxStrokes;
    }
    state.idiom.minStrokes = minStrokes;
    state.idiom.maxStrokes = maxStrokes;
    var options = Object.assign({
      surname: surname,
      patterns: state.idiom.patterns.slice(),
      allowSupplement: allowSupplement,
      structures: state.idiom.structures.slice(),
      positionStructures: state.idiom.positionStructures.slice(),
      query: query,
      sort: sort,
      seed: state.idiom.seed,
      count: state.idiom.limit,
      lockFirst: state.prefs.lockFirst || '',
      lockSecond: state.prefs.lockSecond || ''
    }, customOptions());
    if (minStrokes > 1 || maxStrokes < 30) {
      options.minStrokes = minStrokes;
      options.maxStrokes = maxStrokes;
    }
    return options;
  }

  function syncIdiomStrokeControls() {
    var box = state.idiom;
    if (els.idiomStrokeMin) els.idiomStrokeMin.value = String(box.minStrokes);
    if (els.idiomStrokeMax) els.idiomStrokeMax.value = String(box.maxStrokes);
    if (els.idiomStrokeMinVal) els.idiomStrokeMinVal.textContent = String(box.minStrokes);
    if (els.idiomStrokeMaxVal) els.idiomStrokeMaxVal.textContent = String(box.maxStrokes);
    if (els.idiomStrokeVal) els.idiomStrokeVal.textContent = box.minStrokes + '–' + box.maxStrokes;
  }

  function updateIdiomStroke(changed) {
    if (!els.idiomStrokeMin && !els.idiomStrokeMax) return;
    var min = clamp(parseInt(els.idiomStrokeMin ? els.idiomStrokeMin.value : state.idiom.minStrokes, 10) || 1, 1, 30);
    var max = clamp(parseInt(els.idiomStrokeMax ? els.idiomStrokeMax.value : state.idiom.maxStrokes, 10) || 30, 1, 30);
    if (min > max) {
      if (changed === 'min') max = min;
      else min = max;
    }
    state.idiom.minStrokes = min;
    state.idiom.maxStrokes = max;
    if (els.idiomStrokeMin) els.idiomStrokeMin.value = String(min);
    if (els.idiomStrokeMax) els.idiomStrokeMax.value = String(max);
    if (els.idiomStrokeMinVal) els.idiomStrokeMinVal.textContent = String(min);
    if (els.idiomStrokeMaxVal) els.idiomStrokeMaxVal.textContent = String(max);
    if (els.idiomStrokeVal) els.idiomStrokeVal.textContent = min + '–' + max;
  }

  function renderIdiomPatterns() {
    if (!els.idiomPatterns) return;
    var patterns = E.getIdiomPatterns ? E.getIdiomPatterns() : [];
    els.idiomPatterns.innerHTML = patterns.map(function (item, index) {
      var active = state.idiom.patterns.indexOf(index) >= 0;
      return '<button class="tag' + (active ? ' active' : '') + '" data-idiom-pattern="' + index + '" type="button" aria-pressed="' + (active ? 'true' : 'false') + '" title="示例：' + esc(item.example) + '">' + esc(item.label) + '<small>' + esc(item.example) + '</small></button>';
    }).join('');
    state.idiom.patternsRendered = true;
  }

  function idiomHasMore(result) {
    return !!(result && result.hasMore && state.idiom.limit < IDIOM_MAX);
  }

  function renderIdiomMeta() {
    var result = state.idiom.result;
    if (els.idiomCount) {
      els.idiomCount.textContent = result && result.loaded ? formatNumber(result.total) + ' 个匹配' : '…';
    }
    if (!els.idiomMeta) return;
    if (state.idiom.loading) {
      els.idiomMeta.textContent = state.idiom.result && state.idiom.result.loaded
        ? '正在展开更多结果…'
        : '正在匹配成语库…首次打开需加载约 3.9MB 数据，之后由本地缓存读取。';
    } else if (state.idiom.error) {
      els.idiomMeta.textContent = '匹配失败：' + state.idiom.error;
    } else if (result && result.loaded) {
      var extra = result.limited ? '；先按字面与音形预筛前 ' + formatNumber(result.matched) + ' 个' : '';
      var sortLabel = IDIOM_SORT_LABELS[result.sort || state.idiom.sort] || IDIOM_SORT_LABELS.score;
      var moreText = idiomHasMore(result) ? '，可继续展开' : '';
      els.idiomMeta.textContent = '共匹配 ' + formatNumber(result.total) + ' 个搭配' + extra + '，已展示 ' + formatNumber(result.candidates.length) + ' 个（' + sortLabel + '）' + moreText + '。数据来源：chinese-xinhua（MIT）。';
    } else {
      els.idiomMeta.textContent = '按成语取字位置生成两字名，支持补充字、关键词搜索与多种排序。';
    }
  }

  function idiomCardHtml(result) {
    var idiom = result.idiom || (result.idioms && result.idioms[0]) || null;
    if (!idiom || !idiom.word) return '';
    if (result.idiom) {
      return '<div class="idiom-source">' +
        '<div class="idiom-source-head"><b>' + esc(idiom.word) + '</b><span class="idiom-pattern">' + esc(idiom.patternLabel || '') + '取字</span></div>' +
        (idiom.pinyin ? '<p class="idiom-pinyin">' + esc(idiom.pinyin) + '</p>' : '') +
        '<p class="idiom-explanation">' + esc(idiom.explanation || '原数据未提供释义。') + '</p>' +
        '<p class="micro">出处与释义来自 chinese-xinhua；评分仅作弱参考，请结合原意判断是否适合取名。</p>' +
      '</div>';
    }
    return '<p class="idiom-line">可化用：' + esc(idiom.word) + (idiom.patternLabel ? '（' + esc(idiom.patternLabel) + '）' : '') + '</p>';
  }

  function renderIdiomResults() {
    if (!els.idiomResults) return;
    var box = state.idiom;
    if (box.loading && !box.result) {
      els.idiomResults.innerHTML = '<div class="empty"><span class="empty-seal">语</span><h3>正在翻成语库</h3><p>首次打开会加载完整成语数据，稍等一下。</p></div>';
      return;
    }
    if (box.error) {
      els.idiomResults.innerHTML = '<div class="empty"><span class="empty-seal">语</span><h3>成语库暂时没打开</h3><p>' + esc(box.error) + '</p></div>';
      return;
    }
    if (!box.result) {
      els.idiomResults.innerHTML = '<div class="empty"><span class="empty-seal">语</span><h3>从成语里借一点意思</h3><p>选好取字位置和姓氏，点“找成语搭配”，就能看到带原成语与释义的两字名。</p></div>';
      return;
    }
    var idiomCandidates = (box.result.candidates || []).filter(function (result) { return !isDislikedName(result.full); });
    if (!idiomCandidates.length) {
      els.idiomResults.innerHTML = '<div class="empty"><span class="empty-seal">空</span><h3>这组条件没有匹配</h3><p>可以换一个关键词、启用补充字，或至少保留一种取字方式。</p></div>';
      return;
    }
    var html = idiomCandidates.map(function (result, index) {
      return nameCard(result, index, 'idiom');
    }).join('');
    if (box.loading) {
      html += '<button class="ghost more-results" id="idiomMoreBtn" type="button" disabled>正在展开更多…</button>';
    } else if (idiomHasMore(box.result)) {
      html += '<button class="ghost more-results" id="idiomMoreBtn" type="button">展开更多（已显示 ' + formatNumber(box.result.candidates.length) + ' / 共匹配 ' + formatNumber(box.result.total) + ' 个）</button>';
    } else if (state.idiom.limit >= IDIOM_MAX && box.result.total > box.result.candidates.length) {
      html += '<p class="micro">已展示前 ' + IDIOM_MAX + ' 个结果，可用关键词、取字方式或补充字开关缩小范围。</p>';
    }
    els.idiomResults.innerHTML = html;
  }

  function runIdiomSearch(more) {
    if (!E || !els.idiomResults) return;
    var poolBlock = charPoolBlockedMessage();
    if (poolBlock) {
      toast(poolBlock);
      return;
    }
    var expanding = more === true;
    if (state.idiom.loading) {
      state.idiom.queued = expanding ? 'more' : 'new';
      return;
    }
    var sort = els.idiomSort ? els.idiomSort.value : state.idiom.sort;
    if (!IDIOM_SORT_LABELS[sort]) sort = 'score';
    state.idiom.sort = sort;
    if (expanding) {
      if (!state.idiom.result || !state.idiom.result.hasMore || state.idiom.limit >= IDIOM_MAX) return;
      state.idiom.limit = Math.min(IDIOM_MAX, state.idiom.limit + IDIOM_PAGE);
    } else {
      state.idiom.limit = IDIOM_PAGE;
    }
    if (sort === 'random' && (!expanding || !state.idiom.seed)) {
      state.idiom.seed = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    } else if (sort !== 'random') {
      state.idiom.seed = '';
    }
    var options = collectIdiomOptions();
    state.idiom.query = options.query;
    state.idiom.allowSupplement = options.allowSupplement;
    state.idiom.lockSig = locksSignature();
    if (!expanding) state.idiom.result = null;
    var token = (state.idiom.seq || 0) + 1;
    state.idiom.seq = token;
    state.idiom.loading = true;
    state.idiom.error = '';
    renderIdiomMeta();
    renderIdiomResults();
    ensureIdiomScript().catch(function () {});
    idiomSearchWorker(options).catch(function () {
      return ensureIdiomScript().then(function () {
        return E.idiomCandidates(options);
      });
    }).then(function (result) {
      if (token !== state.idiom.seq) return;
      if (!result || !result.loaded) throw new Error('成语数据未加载');
      state.idiom.result = result;
      state.idiom.loading = false;
      state.idiom.error = '';
      renderIdiomMeta();
      renderIdiomResults();
    }).catch(function (err) {
      if (token !== state.idiom.seq) return;
      state.idiom.loading = false;
      state.idiom.error = err && err.message ? err.message : '匹配失败';
      renderIdiomMeta();
      renderIdiomResults();
    }).then(function () {
      if (state.idiom.queued) {
        var queued = state.idiom.queued;
        state.idiom.queued = false;
        runIdiomSearch(queued === 'more');
      }
    });
  }

  function ensureIdiomTab() {
    var box = state.idiom;
    if (!box.patternsRendered) renderIdiomPatterns();
    if (els.idiomSurname && !els.idiomSurname.value.trim()) els.idiomSurname.value = state.prefs.surname || '李';
    if (els.idiomSearch && !els.idiomSearch.value && box.query) els.idiomSearch.value = box.query;
    if (els.idiomAllowSupplement) els.idiomAllowSupplement.checked = box.allowSupplement !== false;
    if (els.idiomSort) els.idiomSort.value = box.sort || 'score';
    if (els.idiomStructureFirst) els.idiomStructureFirst.value = box.positionStructures[0] || '';
    if (els.idiomStructureSecond) els.idiomStructureSecond.value = box.positionStructures[1] || '';
    syncIdiomStrokeControls();
    if (!box.loading && (!box.result || box.lockSig !== locksSignature())) {
      runIdiomSearch();
    } else {
      renderIdiomMeta();
      renderIdiomResults();
    }
    ensureIdiomScript().catch(function () {});
  }

  function ensurePoetryScript() {
    if (root.NAMING_POETRY_DATA) {
      try { E.setPoetryData(root.NAMING_POETRY_DATA); } catch (err) { /* ignore */ }
      return Promise.resolve(root.NAMING_POETRY_DATA);
    }
    if (state.poetry.dataPromise) return state.poetry.dataPromise;
    state.poetry.dataPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = './poetry-data.js';
      script.async = true;
      script.setAttribute('data-naming-poetry', '1');
      script.onload = function () {
        if (!root.NAMING_POETRY_DATA) {
          state.poetry.dataPromise = null;
          reject(new Error('诗文数据未就绪'));
          return;
        }
        try {
          E.setPoetryData(root.NAMING_POETRY_DATA);
        } catch (err) { /* ignore */ }
        resolve(root.NAMING_POETRY_DATA);
      };
      script.onerror = function () {
        state.poetry.dataPromise = null;
        reject(new Error('诗文数据加载失败，请检查网络后重试'));
      };
      document.head.appendChild(script);
    });
    return state.poetry.dataPromise;
  }

  function getPoetryWorker() {
    if (state.poetry.worker !== undefined) return state.poetry.worker;
    if (!root.Worker) {
      state.poetry.worker = null;
      return null;
    }
    try {
      state.poetry.worker = new root.Worker('./naming-worker.js');
    } catch (err) {
      state.poetry.worker = null;
    }
    return state.poetry.worker;
  }

  function poetrySearchWorker(options) {
    return new Promise(function (resolve, reject) {
      var worker = getPoetryWorker();
      if (!worker) {
        reject(new Error('worker unavailable'));
        return;
      }
      var id = 'poetry-' + Date.now() + '-' + Math.random();
      var settled = false;
      function cleanup() {
        worker.onmessage = null;
        worker.onerror = null;
      }
      worker.onmessage = function (event) {
        var data = event.data || {};
        if (data.id !== id || settled) return;
        settled = true;
        cleanup();
        if (data.error) reject(new Error(data.error));
        else resolve(data.result);
      };
      worker.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        state.poetry.worker = null;
        try { if (worker.terminate) worker.terminate(); } catch (err) { /* ignore */ }
        reject(new Error('worker error'));
      };
      try {
        worker.postMessage({ id: id, type: 'poetry', options: options });
      } catch (err) {
        settled = true;
        cleanup();
        reject(err);
      }
    });
  }

  function renderPoetryBooks() {
    if (!els.poetryBook || state.poetry.booksRendered) return;
    var books = E.getPoetryBooks ? E.getPoetryBooks() : [];
    var current = state.poetry.book || els.poetryBook.value || '';
    els.poetryBook.innerHTML = '<option value="">全部典籍</option>' + books.map(function (book) {
      return '<option value="' + esc(book.id) + '">' + esc(book.name) + '</option>';
    }).join('');
    els.poetryBook.value = books.some(function (book) { return book.id === current; }) ? current : '';
    state.poetry.booksRendered = true;
  }

  function collectPoetryOptions() {
    var surname = els.poetrySurname ? els.poetrySurname.value.trim() : '';
    if (!surname) surname = state.prefs.surname || '李';
    var query = els.poetrySearch ? els.poetrySearch.value.trim() : state.poetry.query;
    var allowSupplement = els.poetryAllowSupplement ? els.poetryAllowSupplement.checked : state.poetry.allowSupplement;
    var sort = els.poetrySort ? els.poetrySort.value : state.poetry.sort;
    var book = els.poetryBook ? els.poetryBook.value : state.poetry.book;
    var minStrokes = clamp(parseInt(els.poetryStrokeMin ? els.poetryStrokeMin.value : state.poetry.minStrokes, 10) || 1, 1, 30);
    var maxStrokes = clamp(parseInt(els.poetryStrokeMax ? els.poetryStrokeMax.value : state.poetry.maxStrokes, 10) || 30, 1, 30);
    if (minStrokes > maxStrokes) {
      if (els.poetryStrokeMin && parseInt(els.poetryStrokeMin.value, 10) === minStrokes) maxStrokes = minStrokes;
      else minStrokes = maxStrokes;
    }
    state.poetry.minStrokes = minStrokes;
    state.poetry.maxStrokes = maxStrokes;
    state.poetry.book = book || '';
    var options = Object.assign({
      surname: surname,
      allowSupplement: allowSupplement,
      structures: state.poetry.structures.slice(),
      positionStructures: state.poetry.positionStructures.slice(),
      query: query,
      sort: sort,
      seed: state.poetry.seed,
      count: state.poetry.limit,
      lockFirst: state.prefs.lockFirst || '',
      lockSecond: state.prefs.lockSecond || ''
    }, customOptions());
    if (book) options.book = book;
    if (minStrokes > 1 || maxStrokes < 30) {
      options.minStrokes = minStrokes;
      options.maxStrokes = maxStrokes;
    }
    return options;
  }

  function syncPoetryStrokeControls() {
    var box = state.poetry;
    if (els.poetryStrokeMin) els.poetryStrokeMin.value = String(box.minStrokes);
    if (els.poetryStrokeMax) els.poetryStrokeMax.value = String(box.maxStrokes);
    if (els.poetryStrokeMinVal) els.poetryStrokeMinVal.textContent = String(box.minStrokes);
    if (els.poetryStrokeMaxVal) els.poetryStrokeMaxVal.textContent = String(box.maxStrokes);
    if (els.poetryStrokeVal) els.poetryStrokeVal.textContent = box.minStrokes + '–' + box.maxStrokes;
  }

  function updatePoetryStroke(changed) {
    if (!els.poetryStrokeMin && !els.poetryStrokeMax) return;
    var min = clamp(parseInt(els.poetryStrokeMin ? els.poetryStrokeMin.value : state.poetry.minStrokes, 10) || 1, 1, 30);
    var max = clamp(parseInt(els.poetryStrokeMax ? els.poetryStrokeMax.value : state.poetry.maxStrokes, 10) || 30, 1, 30);
    if (min > max) {
      if (changed === 'min') max = min;
      else min = max;
    }
    state.poetry.minStrokes = min;
    state.poetry.maxStrokes = max;
    if (els.poetryStrokeMin) els.poetryStrokeMin.value = String(min);
    if (els.poetryStrokeMax) els.poetryStrokeMax.value = String(max);
    if (els.poetryStrokeMinVal) els.poetryStrokeMinVal.textContent = String(min);
    if (els.poetryStrokeMaxVal) els.poetryStrokeMaxVal.textContent = String(max);
    if (els.poetryStrokeVal) els.poetryStrokeVal.textContent = min + '–' + max;
  }

  function poetryHasMore(result) {
    return !!(result && result.hasMore && state.poetry.limit < POETRY_MAX);
  }

  function renderPoetryMeta() {
    var result = state.poetry.result;
    if (els.poetryCount) {
      els.poetryCount.textContent = result && result.loaded ? formatNumber(result.total) + ' 个匹配' : '…';
    }
    if (!els.poetryMeta) return;
    if (state.poetry.loading) {
      els.poetryMeta.textContent = state.poetry.result && state.poetry.result.loaded
        ? '正在展开更多诗文搭配…'
        : '正在翻检诗文，首次打开会加载完整诗文数据…';
    } else if (state.poetry.error) {
      els.poetryMeta.textContent = '匹配失败：' + state.poetry.error;
    } else if (result && result.loaded) {
      var sortLabel = POETRY_SORT_LABELS[result.sort || state.poetry.sort] || POETRY_SORT_LABELS.score;
      var moreText = poetryHasMore(result) ? '，可继续展开' : '';
      var selected = Array.isArray(result.selectedBooks) ? result.selectedBooks : [];
      var bookLabel = selected.length === 1 ? selected[0] : (selected.length > 1 ? selected.join('、') : '全部典籍');
      els.poetryMeta.textContent = '共匹配 ' + formatNumber(result.total) + ' 个搭配，已展示 ' + formatNumber(result.candidates.length) + ' 个（' + sortLabel + '，' + bookLabel + '）' + moreText + '。数据来源：chinese-poetry（MIT）。';
    } else {
      els.poetryMeta.textContent = '从诗文相邻两字中寻找可化用的搭配，支持典籍筛选、关键词搜索、结构、笔画与排序。';
    }
  }

  function poemCitationHtml(poem) {
    if (!poem) return '';
    var meta = [poem.book, poem.title ? '《' + poem.title + '》' : '', poem.author].filter(Boolean).join(' · ');
    var line = poem.before !== undefined && poem.after !== undefined
      ? esc(poem.before) + '<mark>' + esc(poem.pair || '') + '</mark>' + esc(poem.after)
      : esc(poem.line || '');
    return '<div class="poem-cite"><p class="poem-cite-meta">' + esc(meta) + '</p><p class="poem-cite-line">' + line + '</p></div>';
  }

  function poetryCardHtml(result) {
    if (!result) return '';
    var list = [];
    if (result.poem) list = result.poems && result.poems.length ? result.poems : [result.poem];
    else if (result.poems && result.poems.length) list = result.poems;
    if (!list.length) return '';
    var seen = new Set();
    var unique = [];
    list.forEach(function (item) {
      if (!item) return;
      var key = [item.book, item.title, item.author, item.line].join('|');
      if (seen.has(key)) return;
      seen.add(key);
      unique.push(item);
    });
    if (!unique.length) return '';
    return '<div class="idiom-source poem-source">' +
      '<div class="idiom-source-head"><b>' + esc(unique[0].pair || '') + '</b><span class="idiom-pattern">诗文出处</span></div>' +
      unique.slice(0, 3).map(poemCitationHtml).join('') +
      '<p class="micro">诗文原文来自 chinese-poetry（MIT），仅作语源参考。</p>' +
    '</div>';
  }

  function renderPoetryResults() {
    if (!els.poetryResults) return;
    var box = state.poetry;
    if (box.loading && !box.result) {
      els.poetryResults.innerHTML = '<div class="empty"><span class="empty-seal">诗</span><h3>正在翻检诗文</h3><p>首次打开会加载完整诗文数据，稍等一下。</p></div>';
      return;
    }
    if (box.error) {
      els.poetryResults.innerHTML = '<div class="empty"><span class="empty-seal">诗</span><h3>诗文库暂时没打开</h3><p>' + esc(box.error) + '</p></div>';
      return;
    }
    if (!box.result) {
      els.poetryResults.innerHTML = '<div class="empty"><span class="empty-seal">诗</span><h3>从诗文里借一点意境</h3><p>选好典籍和姓氏，点“找诗文搭配”，就能看到带原文出处的两字名。</p></div>';
      return;
    }
    var poetryCandidates = (box.result.candidates || []).filter(function (result) { return !isDislikedName(result.full); });
    if (!poetryCandidates.length) {
      els.poetryResults.innerHTML = '<div class="empty"><span class="empty-seal">空</span><h3>这组条件没有匹配</h3><p>可以换一个关键词、典籍，启用补充字，或放宽结构/笔画筛选。</p></div>';
      return;
    }
    var html = poetryCandidates.map(function (result, index) {
      return nameCard(result, index, 'poetry');
    }).join('');
    if (box.loading) {
      html += '<button class="ghost more-results" id="poetryMoreBtn" type="button" disabled>正在展开更多…</button>';
    } else if (poetryHasMore(box.result)) {
      html += '<button class="ghost more-results" id="poetryMoreBtn" type="button">展开更多（已显示 ' + formatNumber(box.result.candidates.length) + ' / 共匹配 ' + formatNumber(box.result.total) + ' 个）</button>';
    } else if (state.poetry.limit >= POETRY_MAX && box.result.total > box.result.candidates.length) {
      html += '<p class="micro">已展示前 ' + POETRY_MAX + ' 个结果，可用关键词、典籍或补充字开关缩小范围。</p>';
    }
    els.poetryResults.innerHTML = html;
  }

  function runPoetrySearch(more) {
    if (!E || !els.poetryResults) return;
    var poolBlock = charPoolBlockedMessage();
    if (poolBlock) {
      toast(poolBlock);
      return;
    }
    var expanding = more === true;
    if (state.poetry.loading) {
      state.poetry.queued = expanding ? 'more' : 'new';
      return;
    }
    var sort = els.poetrySort ? els.poetrySort.value : state.poetry.sort;
    if (!POETRY_SORT_LABELS[sort]) sort = 'score';
    state.poetry.sort = sort;
    if (expanding) {
      if (!state.poetry.result || !state.poetry.result.hasMore || state.poetry.limit >= POETRY_MAX) return;
      state.poetry.limit = Math.min(POETRY_MAX, state.poetry.limit + POETRY_PAGE);
    } else {
      state.poetry.limit = POETRY_PAGE;
    }
    if (sort === 'random' && (!expanding || !state.poetry.seed)) {
      state.poetry.seed = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    } else if (sort !== 'random') {
      state.poetry.seed = '';
    }
    var options = collectPoetryOptions();
    state.poetry.query = options.query;
    state.poetry.allowSupplement = options.allowSupplement;
    state.poetry.lockSig = locksSignature();
    if (!expanding) state.poetry.result = null;
    var token = (state.poetry.seq || 0) + 1;
    state.poetry.seq = token;
    state.poetry.loading = true;
    state.poetry.error = '';
    renderPoetryMeta();
    renderPoetryResults();
    ensurePoetryScript().catch(function () {});
    poetrySearchWorker(options).catch(function () {
      return ensurePoetryScript().then(function () {
        return E.poetryCandidates(options);
      });
    }).then(function (result) {
      if (token !== state.poetry.seq) return;
      if (!result || !result.loaded) throw new Error('诗文数据未加载');
      state.poetry.result = result;
      state.poetry.loading = false;
      state.poetry.error = '';
      renderPoetryMeta();
      renderPoetryResults();
    }).catch(function (err) {
      if (token !== state.poetry.seq) return;
      state.poetry.loading = false;
      state.poetry.error = err && err.message ? err.message : '匹配失败';
      renderPoetryMeta();
      renderPoetryResults();
    }).then(function () {
      if (state.poetry.queued) {
        var queued = state.poetry.queued;
        state.poetry.queued = false;
        runPoetrySearch(queued === 'more');
      }
    });
  }

  function ensurePoetryTab() {
    var box = state.poetry;
    renderPoetryBooks();
    renderStructurePicker(els.poetryStructures, box.structures);
    renderPositionStructureSelect(els.poetryStructureFirst, box.positionStructures[0] || '');
    renderPositionStructureSelect(els.poetryStructureSecond, box.positionStructures[1] || '');
    if (els.poetrySurname && !els.poetrySurname.value.trim()) els.poetrySurname.value = state.prefs.surname || '李';
    if (els.poetrySearch && !els.poetrySearch.value && box.query) els.poetrySearch.value = box.query;
    if (els.poetryAllowSupplement) els.poetryAllowSupplement.checked = box.allowSupplement !== false;
    if (els.poetrySort) els.poetrySort.value = box.sort || 'score';
    if (els.poetryBook) els.poetryBook.value = box.book || '';
    if (els.poetryStructureFirst) els.poetryStructureFirst.value = box.positionStructures[0] || '';
    if (els.poetryStructureSecond) els.poetryStructureSecond.value = box.positionStructures[1] || '';
    syncPoetryStrokeControls();
    if (!box.loading && (!box.result || box.lockSig !== locksSignature())) {
      runPoetrySearch();
    } else {
      renderPoetryMeta();
      renderPoetryResults();
    }
    ensurePoetryScript().catch(function () {});
  }

  function runGenerate(scan, extra) {
    extra = extra || {};
    if (state.generating || state.scanning) return;
    state.prefs = collectPrefs();
    if (Array.isArray(extra.tags)) {
      var allowedTags = E && E.getTags ? E.getTags() : TASTE_TAGS;
      state.prefs.tags = extra.tags.filter(function (tag, index, arr) {
        return allowedTags.indexOf(tag) >= 0 && arr.indexOf(tag) === index;
      });
      renderTagPickerSelection();
    }
    var poolBlock = charPoolBlockedMessage();
    if (poolBlock) {
      toast(poolBlock);
      if (els.generateMeta) els.generateMeta.textContent = poolBlock;
      return;
    }
    if (!scan) state.prefs.seed = Date.now();
    persist();
    var title = state.prefs.surname + '姓 · ' + state.prefs.length + ' 字名';
    if (state.prefs.tags.length) title += ' · ' + state.prefs.tags.slice(0, 2).join(' / ');
    if (els.resultsTitle) els.resultsTitle.textContent = title;
    var generateOptions = Object.assign({}, state.prefs, { count: state.prefs.count, totalLimit: 500 }, customOptions());
    generateOptions.enrichCount = state.prefs.count;
    var extraExcluded = [];
    if (extra.fresh) extraExcluded = extraExcluded.concat(state.seenNames || []);
    if (Array.isArray(extra.excludedNames)) extraExcluded = extraExcluded.concat(extra.excludedNames);
    if (extraExcluded.length) {
      var mergedExcluded = (generateOptions.excludedNames || []).concat(extraExcluded).map(normalizeNameKey).filter(function (name, index, arr) {
        return name && arr.indexOf(name) === index;
      });
      generateOptions.excludedNames = mergedExcluded;
    }
    if (!scan) {
      state.generating = true;
      var generateToken = (state.generateSeq || 0) + 1;
      state.generateSeq = generateToken;
      setBusy(true, 'generate');
      renderPreferenceHint();
      if (els.generateMeta) els.generateMeta.textContent = '正在后台生成并整理候选，页面仍可滚动…';
      generateAsync(generateOptions).then(function (result) {
        if (generateToken !== state.generateSeq) return;
        applyGenerateResult(result);
      }).catch(function () {
        if (generateToken !== state.generateSeq) return;
        applyGenerateResult(E.generateNames(generateOptions));
      }).finally(function () {
        if (generateToken !== state.generateSeq) return;
        state.generating = false;
        setBusy(false);
        renderPreferenceHint();
      });
      return;
    }
    state.scanning = true;
    setBusy(true, 'scan');
    if (els.generateMeta) els.generateMeta.textContent = state.prefs.length === 3 ? '正在后台抽样扫描三字名，以控制手机耗时…' : '正在后台扫描全库…';
    if (els.resultList) {
      els.resultList.innerHTML = '<div class="empty"><span class="empty-seal">扫</span><h3>正在扫库</h3><p>扫描在后台进行，页面仍可滚动；点“取消扫描”可随时停止。</p></div>';
    }
    scanAsync(Object.assign({}, state.prefs, { limit: Math.max(state.prefs.count, 500) }, customOptions(), {
      enrichCount: state.prefs.count,
      excludedNames: generateOptions.excludedNames
    }), function (progress) {
      if (!els.generateMeta) return;
      var percent = progress.total > 0 ? Math.max(1, Math.min(99, Math.round(progress.scanned / progress.total * 100))) : 0;
      els.generateMeta.textContent = '正在扫描 ' + formatNumber(progress.scanned) + ' / ' + formatNumber(progress.total) + (percent ? '（' + percent + '%）' : '') + '…';
    }).then(function (result) {
      if (!result) {
        if (els.generateMeta) els.generateMeta.textContent = '扫描已取消';
        if (state.results.length) {
          renderResults();
        } else if (els.resultList) {
          els.resultList.innerHTML = '<div class="empty"><span class="empty-seal">停</span><h3>扫描已取消</h3><p>可以重新点“扫全库选优”，或先用“生成名字”快速看看。</p></div>';
        }
        return;
      }
      applyGenerateResult(result);
    }).catch(function () {
      applyGenerateResult(E.scanTop(Object.assign({}, state.prefs, { limit: Math.max(state.prefs.count, 500) }, customOptions(), {
        enrichCount: state.prefs.count,
        excludedNames: generateOptions.excludedNames
      })));
    }).finally(function () {
      state.scanning = false;
      state.scanCancel = null;
      setBusy(false);
      renderPreferenceHint();
    });
  }

  function dimBars(result) {
    var keys = ['sound', 'shape', 'meaning', 'unique'];
    if (result.pair && typeof result.pair.score === 'number') keys.push('pair');
    return keys.map(function (key) {
      var value = key === 'pair' ? result.pair.score : (result.dims ? result.dims[key] : undefined);
      if (typeof value !== 'number') return '';
      return '<div class="dim"><span>' + DIM_LABELS[key] + '</span><div class="bar"><i style="width:' + value + '%"></i></div><b>' + value + '</b></div>';
    }).join('');
  }

  function flagsHtml(result) {
    return (result.flags || []).slice(0, 4).map(function (flag) {
      var cls = flag.level === 'bad' ? 'bad' : flag.level === 'good' ? 'good' : 'warn';
      return '<span class="flag ' + cls + '">' + esc(flag.text) + '</span>';
    }).join('');
  }

  function favoriteOf(name) {
    return state.favorites.find(function (item) { return item.full === name; }) || null;
  }

  function isCompared(name) {
    return state.compare.indexOf(name) >= 0;
  }

  function nameCard(result, index, context) {
    var fav = !!favoriteOf(result.full);
    var compared = isCompared(result.full);
    var feedback = state.feedback[result.full] || '';
    var status = feedback === 'like' ? '喜欢' : feedback === 'dislike' ? '已排除' : '';
    var lockButtons = (result.chars || []).map(function (char, pos) {
      var locked = state.prefs[lockKeyFor(pos)] === char.c;
      return '<button class="tiny' + (locked ? ' on' : '') + '" data-action="lock" data-lock-pos="' + pos + '" data-lock-char="' + esc(char.c) + '" type="button">' + (locked ? '已锁第' + (pos + 1) + '字' : '锁第' + (pos + 1) + '字') + '</button>';
    }).join('');
    return '<article class="name-card" data-name-index="' + index + '" data-context="' + context + '">' +
      '<div class="name-card-top">' +
        '<div class="name-heading"><h3>' + esc(result.full) + '</h3><p>' + esc(result.pinyin) + (result.tonePattern ? ' · 声调 ' + esc(result.tonePattern) : '') + '</p></div>' +
        '<div class="score-badge reference" title="参考分仅用于相对比较，不代表名字好坏"><b>' + result.score + '</b><span>参考</span></div>' +
      '</div>' +
      '<div class="name-tags">' + (result.tags || []).slice(0, 4).map(function (tag) { return '<span>' + esc(tag) + '</span>'; }).join('') +
        (status ? '<span class="feedback-tag">' + esc(status) + '</span>' : '') +
        (result.collision ? '<span class="risk ' + riskClass(result.collision) + '">' + esc(riskText(result)) + '</span>' : '') +
        (result.relaxedBelow ? '<span class="risk risk-mid">低于目标分</span>' : '') +
        ((result.chars || []).some(function (char) { return char.supplement; }) ? '<span class="supplement-tag">含补充字</span>' : '') +
        (result.confidence ? '<span class="confidence conf-' + esc(result.confidence.level) + '">数据置信 ' + esc(result.confidence.label) + '</span>' : '') +
      '</div>' +
      idiomCardHtml(result) + poetryCardHtml(result) +
      '<div class="dims">' + dimBars(result) + '</div>' +
      '<p class="review-line">' + esc(result.review ? result.review.summary : '') + '</p>' +
      '<div class="flags">' + flagsHtml(result) + '</div>' +
      '<div class="card-actions">' +
        '<button class="tiny' + (feedback === 'like' ? ' on' : '') + '" data-action="like" type="button">喜欢</button>' +
        '<button class="tiny' + (feedback === 'dislike' ? ' on' : '') + '" data-action="dislike" type="button">不喜欢</button>' +
        '<button class="tiny" data-action="favorite" type="button">' + (fav ? '已收藏' : '收藏') + '</button>' +
        '<button class="tiny' + (compared ? ' on' : '') + '" data-action="compare" type="button">' + (compared ? '已选对比' : '对比') + '</button>' +
        '<button class="tiny" data-action="detail" type="button">证据卡</button>' +
        '<button class="tiny" data-action="speak" type="button">读一遍</button>' +
        lockButtons +
        '<button class="tiny" data-action="swap" type="button">换字</button>' +
        '<button class="tiny" data-action="sameStyle" type="button">同风格换</button>' +
      '</div>' +
    '</article>';
  }

  function visibleResults() {
    var list = state.results.map(function (result, index) { return { result: result, index: index }; }).filter(function (entry) {
      return !isDislikedName(entry.result.full);
    });
    if (state.resultFilter === 'liked') {
      list = list.filter(function (entry) {
        return state.feedback[entry.result.full] === 'like' || !!favoriteOf(entry.result.full);
      });
    }
    return list;
  }

  function enrichListedResults(list) {
    if (!list || !list.length) return;
    var opts = Object.assign({}, state.prefs, { count: state.prefs.count, totalLimit: 500 }, customOptions());
    for (var i = 0; i < list.length; i += 1) {
      var entry = list[i];
      var result = entry.result;
      if (!result || (!result._lazy && result.review)) continue;
      var enriched = E.enrichNameResult(result, opts);
      if (result._exposed) enriched._exposed = true;
      entry.result = enriched;
      if (typeof entry.index === 'number' && entry.index >= 0 && entry.index < state.results.length) {
        state.results[entry.index] = enriched;
      }
    }
  }

  function recordResultExposure(shown) {
    var changed = false;
    (shown || []).forEach(function (entry) {
      var item = entry.result;
      if (!item || item._exposed) return;
      item._exposed = true;
      var key = normalizeNameKey(item.full);
      if (!key) return;
      if (state.seenNames.indexOf(key) < 0) state.seenNames.push(key);
      state.exposure[key] = Math.min(99, (parseInt(state.exposure[key], 10) || 0) + 1);
      changed = true;
    });
    if (changed) {
      state.seenNames = normalizeSeenNames(state.seenNames);
      persist();
    }
  }

  function renderResults() {
    if (!els.resultList) return;
    if (!state.results.length) return;
    if (state.resultShown < 1) state.resultShown = state.results.length;
    var list = visibleResults();
    enrichListedResults(list.slice(0, state.resultShown));
    var shown = list.slice(0, state.resultShown);
    recordResultExposure(shown);
    var html = shown.map(function (entry) {
      return nameCard(entry.result, entry.index, 'results');
    }).join('');
    if (!shown.length) {
      if (!list.length && state.resultFilter !== 'liked' && state.results.every(function (item) { return isDislikedName(item.full); })) {
        html = '<div class="empty small"><span class="empty-seal">筛</span><h3>当前候选都已标记为不喜欢</h3><p>可在“收藏 · 我的短名单”底部的“已排除名单”恢复，或调整条件重新生成。</p></div>';
      } else {
        html = '<div class="empty small"><span class="empty-seal">筛</span><h3>当前筛选下没有候选</h3><p>切回“查看全部”，或先点几个“喜欢”。</p></div>';
      }
    } else if (list.length > state.resultShown) {
      html += '<button class="ghost more-results" id="moreResults" type="button">继续展开（还有 ' + (list.length - state.resultShown) + ' 个）</button>';
    }
    els.resultList.innerHTML = html;
    updateResultsCount();
    if (els.resultFilterBtn) els.resultFilterBtn.textContent = state.resultFilter === 'liked' ? '查看全部' : '只看喜欢';
  }

  function findAnyResult(name) {
    if (!name) return null;
    var pools = [state.results, state.favorites];
    for (var i = 0; i < pools.length; i += 1) {
      var hit = (pools[i] || []).find(function (item) { return item && item.full === name; });
      if (hit && hit.dims) return hit;
    }
    if (state.testResult && state.testResult.full === name) return state.testResult;
    var parsed = E.parseFullName(name);
    return E.scoreName(parsed.surname, parsed.given, Object.assign({}, state.prefs, customOptions()));
  }

  function speakName(name) {
    if (!name) return;
    var synth = root.speechSynthesis;
    var Utterance = root.SpeechSynthesisUtterance;
    if (!synth || !Utterance) {
      toast('当前浏览器不支持朗读，可先看拼音');
      return;
    }
    try {
      synth.cancel();
      var utter = new Utterance(String(name));
      utter.lang = 'zh-CN';
      utter.rate = 0.82;
      utter.pitch = 1;
      synth.speak(utter);
      toast('正在朗读：' + name);
    } catch (err) {
      toast('朗读失败，可先看拼音');
    }
  }

  function statusLabel(status) {
    return status === 'leaning' ? '倾向' : status === 'cut' ? '淘汰' : '待定';
  }

  function detailCharRows(result) {
    return (result.chars || []).map(function (char) {
      return '<li><b>' + esc(char.c) + '</b> ' + esc(char.p || char.py || '') + ' · ' + (char.s || '?') + ' 画 · ' + esc(char.st || '') +
        (char.m ? ' · ' + esc(char.m) : '') + '</li>';
    }).join('');
  }

  function openNameDetail(result) {
    if (!result) return;
    var risks = (result.collision && result.collision.factors ? result.collision.factors : []).filter(function (item) {
      return item.level === 'bad' || item.level === 'warn' || item.level === 'good';
    });
    var strengths = result.review && result.review.strengths ? result.review.strengths : [];
    var suggestions = result.review && result.review.suggestions ? result.review.suggestions : [];
    var idiom = result.idiom || (result.idioms && result.idioms[0]);
    var poem = result.poem || (result.poems && result.poems[0]);
    var evidence = [];
    if (idiom && idiom.word) evidence.push('成语：' + idiom.word + (idiom.explanation ? ' · ' + idiom.explanation : ''));
    if (poem && poem.pair) evidence.push('诗文：' + (poem.book || '') + (poem.title ? '《' + poem.title + '》' : '') + ' “' + (poem.line || poem.pair) + '”');
    (result.pair && result.pair.notes ? result.pair.notes : []).forEach(function (note) { evidence.push(note); });
    var html = '<div class="detail-head"><p class="kicker">证据卡</p><div class="detail-name">' + esc(result.full) + '</div><div class="detail-pinyin">' + esc(result.pinyin) + ' · 参考匹配 ' + result.score + ' · ' + esc(result.grade) + ' 级</div></div>' +
      '<div class="detail-grid">' +
        '<div class="detail-block"><h4>先说人话</h4><p>' + esc(result.review ? result.review.summary : '这是一组按当前条件生成的候选，请结合家庭语感确认。') + '</p>' +
          (strengths.length ? '<ul>' + strengths.slice(0, 4).map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
        '<div class="detail-block"><h4>要确认的地方</h4>' +
          (suggestions.length || risks.length ? '<ul>' + suggestions.concat(risks.map(function (item) { return item.text; })).slice(0, 6).map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>' : '<p>暂未命中内置风险表，仍建议用方言和真实场景读一遍。</p>') + '</div>' +
        '<div class="detail-block"><h4>逐字证据</h4><ul>' + detailCharRows(result) + '</ul></div>' +
        '<div class="detail-block"><h4>出处与搭配</h4>' + (evidence.length ? '<ul>' + evidence.slice(0, 6).map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>' : '<p>没有命中主包成语或诗文引用，不代表名字不好，只代表本库没有收录这组语源。</p>') + '</div>' +
        '<div class="detail-block"><h4>读音与场景</h4><p>' + esc(result.pinyin) + '</p><ul class="checklist"><li>用普通话连读三遍，听声调是否顺口</li><li>用家乡话/方言读一遍，确认没有意外谐音</li><li>想象老师点名、同学叫小名、正式场合介绍</li><li>写下全名，看看笔画和结构是否好写</li><li>核对证件拼音、多音字读音和家谱避讳</li></ul>' +
          '<div class="detail-actions"><button class="tiny" data-detail-action="speak" data-name="' + esc(result.full) + '" type="button">朗读姓名</button></div></div>' +
        '<div class="detail-block"><h4>下一步</h4><p>喜欢就收藏并标记“倾向”；不喜欢就排除，下次生成不再出现。最后只把 2–4 个名字放进对比。</p>' +
          '<div class="detail-actions">' +
            '<button class="tiny" data-detail-action="like" data-name="' + esc(result.full) + '" type="button">喜欢</button>' +
            '<button class="tiny" data-detail-action="dislike" data-name="' + esc(result.full) + '" type="button">排除</button>' +
            '<button class="tiny" data-detail-action="favorite" data-name="' + esc(result.full) + '" type="button">收藏</button>' +
            '<button class="tiny" data-detail-action="compare" data-name="' + esc(result.full) + '" type="button">加入对比</button>' +
            '<button class="tiny" data-detail-action="test" data-name="' + esc(result.full) + '" type="button">完整测名</button>' +
            '<button class="tiny" data-detail-action="copy" data-name="' + esc(result.full) + '" type="button">复制说明</button>' +
          '</div></div>' +
      '</div>';
    openModal(html);
  }

  function printShortlist() {
    if (!state.favorites.length) {
      toast('短名单还是空的，先收藏几个名字');
      return;
    }
    var items = state.favorites.filter(function (item) { return !isDislikedName(item.full); }).sort(function (a, b) {
      var order = { leaning: 0, pending: 1, cut: 2 };
      return (order[a.status] || 1) - (order[b.status] || 1) || b.score - a.score;
    });
    var rows = items.map(function (item) {
      return '<tr><td><b>' + esc(item.full) + '</b><br><small>' + esc(item.pinyin) + '</small></td>' +
        '<td>' + item.score + ' · ' + esc(item.grade) + '<br><small>' + esc(statusLabel(item.status)) + '</small></td>' +
        '<td>' + esc((item.tags || []).join(' / ')) + '<br><small>' + esc((item.badges || []).join(' / ')) + '</small></td>' +
        '<td>' + esc(item.note || '—') + '</td></tr>';
    }).join('');
    var sheet = document.createElement('section');
    sheet.className = 'panel print-target print-sheet';
    sheet.innerHTML = '<h1>字斟名酌 · 家庭起名短名单</h1><p>姓氏：' + esc(state.prefs.surname) + ' · 生成时间：' + formatDate(Date.now()) + '</p>' +
      '<table><thead><tr><th>姓名</th><th>参考</th><th>意象/提示</th><th>家人备注</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h2>拍板前再读一遍</h2><p>普通话连读、方言读法、老师点名、同学叫法、证件拼音、多音字与家谱避讳。参考分只用于同批比较，不是客观排名。</p>';
    document.body.appendChild(sheet);
    try {
      root.print();
    } finally {
      setTimeout(function () { sheet.remove(); }, 800);
    }
  }

  function findResult(context, index) {
    if (context === 'results') return state.results[index];
    if (context === 'test') return state.testResult;
    if (context === 'idiom') return state.idiom.result && state.idiom.result.candidates ? state.idiom.result.candidates.filter(function (item) { return !isDislikedName(item.full); })[index] : null;
    if (context === 'poetry') return state.poetry.result && state.poetry.result.candidates ? state.poetry.result.candidates.filter(function (item) { return !isDislikedName(item.full); })[index] : null;
    return null;
  }

  function handleNameAction(event) {
    var button = event.target.closest('[data-action]');
    if (!button) return;
    var card = button.closest('[data-context]');
    if (!card) return;
    var context = card.getAttribute('data-context');
    var index = parseInt(card.getAttribute('data-name-index'), 10) || 0;
    var result = findResult(context, index);
    if (!result) return;
    var action = button.getAttribute('data-action');
    if (action === 'favorite') {
      state.favorites = toggleFavorite(state.favorites, favoriteFromResult(result));
      persist();
      renderResults();
      renderTestResult();
      renderFavorites();
      renderIdiomResults();
      renderPoetryResults();
      toast(state.favorites.some(function (item) { return item.full === result.full; }) ? '已收藏' : '已取消收藏');
    } else if (action === 'like' || action === 'dislike') {
      var feedbackMeta = feedbackMetaFromResult(result);
      var nextState = setFeedback(result.full, action, feedbackMeta);
      if (nextState === 'like') {
        if (!favoriteOf(result.full)) state.favorites = toggleFavorite(state.favorites, favoriteFromResult(result));
        var likedItem = favoriteOf(result.full);
        if (likedItem) likedItem.status = 'leaning';
      }
      persist();
      renderResults();
      renderFavorites();
      renderTestResult();
      renderIdiomResults();
      renderPoetryResults();
      if (nextState === 'dislike') renderDaily();
      renderPreferenceHint();
      toast(nextState === 'like' ? '已标记喜欢，下次生成会保留这类偏好' : nextState === 'dislike' ? '已排除，所有页面不再出现，可在“已排除名单”恢复' : '已取消标记');
      if (nextState === 'like' || nextState === 'dislike') openFeedbackReason(result, nextState);
    } else if (action === 'lock') {
      var lockPos = parseInt(button.getAttribute('data-lock-pos'), 10) || 0;
      var lockChar = button.getAttribute('data-lock-char') || '';
      var lockKey = lockKeyFor(lockPos);
      if (!lockKey) return;
      state.prefs = collectPrefs();
      if (state.prefs[lockKey] === lockChar) {
        state.prefs[lockKey] = '';
        toast('已解锁第' + (lockPos + 1) + '字');
      } else {
        state.prefs[lockKey] = lockChar;
        toast('已锁定第' + (lockPos + 1) + '字「' + lockChar + '」');
      }
      renderLockBar();
      persist();
      runGenerate(false);
      if (context === 'idiom') runIdiomSearch(false);
      else if (context === 'poetry') runPoetrySearch(false);
    } else if (action === 'swap') {
      openSwapModal(result);
    } else if (action === 'sameStyle') {
      sameStyleGenerate(result);
    } else if (action === 'compare') {
      if (!favoriteOf(result.full)) state.favorites = toggleFavorite(state.favorites, favoriteFromResult(result));
      var pos = state.compare.indexOf(result.full);
      if (pos >= 0) state.compare.splice(pos, 1);
      else {
        if (state.compare.length >= 4) {
          toast('最多同时对比 4 个');
          return;
        }
        state.compare.push(result.full);
      }
      persist();
      renderResults();
      renderFavorites();
      toast(pos >= 0 ? '已移出对比' : '已加入对比，去“我的短名单”查看');
    } else if (action === 'detail') {
      openNameDetail(result);
    } else if (action === 'speak') {
      speakName(result.full);
    } else if (action === 'copy') {
      copyText(buildShareText(result));
    } else if (action === 'share') {
      shareText(buildShareText(result));
    } else if (action === 'test') {
      state.testReadingChoices = {};
      if (els.testName) els.testName.value = result.full;
      if (context === 'idiom' || context === 'poetry') {
        state.testResult = result;
      } else {
        state.testResult = E.scoreName(E.parseFullName(result.full).surname, E.parseFullName(result.full).given, Object.assign({ style: els.testStyle ? els.testStyle.value : 'any' }, customOptions()));
      }
      if (state.testResult) state.history = addHistory(state.history, state.testResult);
      persist();
      renderTestResult();
      switchTab('test');
    } else if (action === 'char') {
      openCharDetail(button.getAttribute('data-char'));
    }
  }

  function renderDaily() {
    if (!els.dailyCard) return;
    var word = E.dailyWord();
    var poolBlock = charPoolBlockedMessage();
    var name = poolBlock ? null : E.dailyName(Object.assign({ surname: state.prefs.surname }, customOptions()));
    els.dailyCard.innerHTML = '<div class="daily-head"><div><p class="kicker">每日一字</p><h3>' + esc(word.c) + ' <small>' + esc(word.p) + '</small></h3></div><span class="daily-stroke">' + word.s + ' 画 · ' + esc(word.st) + '</span></div>' +
      '<p class="daily-meaning">' + esc(word.m) + '</p>' +
      '<p class="daily-use">' + esc(word.u) + '</p>' +
      '<div class="daily-tags">' + (word.tags || []).map(function (tag) { return '<span>' + esc(tag) + '</span>'; }).join('') + '</div>' +
      (name ? '<div class="daily-name"><span>今天可以看看</span><b>' + esc(name.full) + '</b><em>' + name.score + ' 分 · ' + esc(name.pinyin) + '</em></div>' : '') +
      (poolBlock ? '<p class="micro">' + esc(poolBlock) + '</p>' : '') +
      '<div class="card-actions"><button class="tiny" data-daily-char="' + esc(word.c) + '" type="button">看这个字</button><button class="tiny" data-daily-name="' + esc(name ? name.full : '') + '" type="button">测今日名</button></div>';
  }

  function hasCharInPool(c) {
    return (state.charPool || []).indexOf(c) >= 0;
  }

  function toggleCharPool(c) {
    if (!charAny(c)) return;
    var index = state.charPool.indexOf(c);
    if (index >= 0) state.charPool.splice(index, 1);
    else state.charPool.push(c);
    state.charPool = normalizeCharPool(state.charPool);
    persist();
    renderCharPool();
    renderCharGrid();
    renderReferenceLibrary();
    toast(index >= 0 ? '已移出字池' : '已加入字池');
  }

  function removeCharPool(c) {
    var index = state.charPool.indexOf(c);
    if (index < 0) return;
    state.charPool.splice(index, 1);
    state.charPool = normalizeCharPool(state.charPool);
    persist();
    renderCharPool();
    renderCharGrid();
    renderReferenceLibrary();
    toast('已移出字池');
  }

  function addReferenceToCustom(c) {
    var char = E.getChar(c);
    if (!char) return;
    if (!char.supplement) {
      toast('该字已在核心字库中，无需加入自定义字库');
      return;
    }
    if (!CustomLib) {
      toast('自定义字库插件未加载');
      return;
    }
    var existing = customCharOf(c);
    if (existing) {
      editCustomChar(c);
      return;
    }
    resetCustomForm();
    switchTab('custom');
    if (els.customChar) els.customChar.value = c;
    handleCustomLookup();
    if (els.customMeaning) els.customMeaning.focus();
    toast('已带入参考字的读音与笔画，请补充结构、气质与标签后保存');
  }

  function renderCharPool() {
    var pool = normalizeCharPool(state.charPool);
    if (els.charPoolCount) els.charPoolCount.textContent = pool.length + ' 个';
    if (els.charPoolOnly) els.charPoolOnly.checked = !!state.charPoolOnly;
    if (!els.charPoolList) return;
    if (!pool.length) {
      els.charPoolList.innerHTML = '<div class="empty small"><span class="empty-seal">池</span><h3>还没有钟意的字</h3><p>去“单字”页点开任意一个字，选择“加入字池”，之后就能只从这些字里起名。</p></div>';
      return;
    }
    els.charPoolList.innerHTML = pool.map(function (c) {
      var char = charAny(c);
      var pinyin = char ? (char.p || char.py || '') : '';
      return '<div class="char-pool-chip"><button class="pool-char" data-pool-open="' + esc(c) + '" type="button"><b>' + esc(c) + '</b><small>' + esc(pinyin) + '</small></button><button class="tiny" data-pool-remove="' + esc(c) + '" type="button">移出</button></div>';
    }).join('');
  }

  function charCard(char) {
    return '<button class="char-card" data-char="' + esc(char.c) + '" type="button">' +
      '<span class="char-glyph">' + esc(char.c) + '</span>' +
      '<span class="char-pinyin">' + esc(char.p) + '</span>' +
      '<span class="char-meta">' + char.s + ' 画 · ' + esc(char.st) + (char.custom ? ' · 自定义' : '') + (hasCharInPool(char.c) ? ' · 字池' : '') + '</span>' +
      '<span class="char-tags">' + (char.tags || []).slice(0, 2).map(function (tag) { return '<i>' + esc(tag) + '</i>'; }).join('') + '</span>' +
      '<span class="char-mean">' + esc(truncate(char.m, 30)) + '</span>' +
    '</button>';
  }

  function updateCharStrokeControls() {
    if (els.charStrokeMin) els.charStrokeMin.value = String(state.charFilters.minStrokes);
    if (els.charStroke) els.charStroke.value = String(state.charFilters.maxStrokes);
    if (els.charStrokeVal) els.charStrokeVal.textContent = state.charFilters.minStrokes + '–' + state.charFilters.maxStrokes;
    if (els.charStrokeMinVal) els.charStrokeMinVal.textContent = String(state.charFilters.minStrokes);
    if (els.charStrokeMaxVal) els.charStrokeMaxVal.textContent = String(state.charFilters.maxStrokes);
  }

  function applyCharStrokeFilter(changed) {
    if (!els.charStrokeMin && !els.charStroke) return;
    var min = clamp(parseInt(els.charStrokeMin ? els.charStrokeMin.value : state.charFilters.minStrokes, 10) || 1, 1, 18);
    var max = clamp(parseInt(els.charStroke ? els.charStroke.value : state.charFilters.maxStrokes, 10) || 15, 1, 18);
    if (min > max) {
      if (changed === 'min') max = min;
      else min = max;
    }
    state.charFilters.minStrokes = min;
    state.charFilters.maxStrokes = max;
    state.charLimit = 36;
    updateCharStrokeControls();
    renderCharGrid();
  }

  function renderCharGrid() {
    if (!els.charGrid) return;
    var all = searchChars(mergedChars(), state.charFilters.query, state.charFilters);
    var shown = all.slice(0, state.charLimit);
    els.charGrid.innerHTML = shown.length ? shown.map(charCard).join('') : '<div class="empty small"><p>没有符合条件的字，换个关键词或放宽笔画。</p></div>';
    if (els.charMoreBtn) els.charMoreBtn.hidden = all.length <= shown.length;
    updateCharStrokeControls();
  }

  function openCharDetail(c) {
    var char = charAny(c);
    if (!char) return;
    var related = E.relatedChars(char, 8);
    var source = [];
    if (char.custom) source.push('自定义字库');
    else if (char.extra) source.push('诗意扩展字');
    else if (char.supplement) source.push('参考字 · 仅客观数据');
    if (char.wx) source.push('五行 ' + char.wx);
    if (char.rad) source.push('部首 ' + char.rad);
    if (char.trad && char.trad !== char.c) source.push('繁体 ' + char.trad);
    if (char.lv) source.push(char.lv + ' 级字');
    var html = '<h2 id="modalTitle" class="modal-title">' + esc(char.c) + ' <small>' + esc(char.p) + '</small></h2>' +
      '<div class="modal-char-meta">' + char.s + ' 画 · ' + esc(char.st) + ' · ' + esc(genderLabelOf(char)) + (source.length ? ' · ' + esc(source.join(' · ')) : '') + '</div>' +
      '<div class="modal-tags">' + (char.tags || []).map(function (tag) { return '<span>' + esc(tag) + '</span>'; }).join('') + '</div>' +
      '<h3>释义</h3><p>' + esc(char.m) + '</p>' +
      '<h3>入名参考</h3><p>' + esc(char.u) + '</p>' +
      '<div class="modal-actions"><button class="primary small" data-modal-action="test-char" data-char="' + esc(char.c) + '" type="button">用这个字测名</button>' +
        '<button class="ghost small" data-modal-action="pool-toggle" data-char="' + esc(char.c) + '" type="button">' + (hasCharInPool(char.c) ? '已在字池 · 移出' : '加入字池') + '</button>' +
        (char.supplement ? '<button class="ghost small" data-modal-action="custom-add" data-char="' + esc(char.c) + '" type="button">加入自定义字库</button>' : '') +
        (char.custom ? '<button class="ghost small" data-modal-action="edit-custom" data-char="' + esc(char.c) + '" type="button">编辑自定义字</button>' : '') +
        '<button class="ghost small" data-modal-action="copy-char" data-char="' + esc(char.c) + '" type="button">复制</button></div>' +
      (related.length ? '<h3>意境相近</h3><div class="related-row">' + related.map(function (item) {
        return '<button class="related-chip" data-modal-char="' + esc(item.c) + '" type="button">' + esc(item.c) + ' <small>' + esc(item.p) + '</small></button>';
      }).join('') + '</div>' : '');
    openModal(html);
  }

  function renderTestResult() {
    if (!els.testResult) return;
    var result = state.testResult;
    if (!result) {
      els.testResult.innerHTML = '<div class="empty"><span class="empty-seal">测</span><h3>输入一个名字，看看它落在哪里</h3><p>会从音韵、字形、寓意、独特性与搭配五项给出分数，并提示名人撞名与谐音。</p></div>';
      return;
    }
    var collision = result.collision || E.collisionCheck(result.full, result.given, result.surnameInfo, result.chars);
    var similar = (result.similar || E.similarNames(result.full, result.given, result.surnameInfo, 5)).filter(function (item) { return !isDislikedName(item.name); });
    var chars = result.chars.map(function (char) {
      return '<div class="test-char"><b>' + esc(char.c) + '</b><span>' + esc(char.p) + '</span><em>' + char.s + ' 画 · ' + esc(char.st) + (char.supplement ? ' · 补充字' : '') + '</em><p>' + esc(char.m) + '</p><small>' + esc(char.u) + '</small></div>';
    }).join('');
    var review = result.review || { strengths: [], suggestions: [], summary: '' };
    var idiomList = (result.idioms && result.idioms.length) ? result.idioms : (result.idiom ? [result.idiom] : []);
    var idiomHtml = idiomList.length ? '<div class="idiom-source test-idiom"><h3>可化用成语</h3>' + idiomList.map(function (item) {
      return '<div class="idiom-source-head"><b>' + esc(item.word) + '</b><span class="idiom-pattern">' + esc(item.patternLabel || '') + '取字</span></div>' +
        (item.pinyin ? '<p class="idiom-pinyin">' + esc(item.pinyin) + '</p>' : '') +
        '<p class="idiom-explanation">' + esc(item.explanation || '原数据未提供释义。') + '</p>';
    }).join('') + '<p class="micro">出处与释义来自 chinese-xinhua（MIT）；可化用只提示语源，评分仅作弱参考，请结合原意判断是否适合取名。</p></div>' : '';
    var poemList = (result.poems && result.poems.length) ? result.poems : (result.poem ? [result.poem] : []);
    var poemHtml = poemList.length ? '<div class="idiom-source test-poem"><h3>可化用诗文</h3>' + poemList.slice(0, 3).map(poemCitationHtml).join('') + '<p class="micro">诗文原文来自 chinese-poetry（MIT）；仅作语源参考，请结合原文判断是否适合取名。</p></div>' : '';
    var readingHtml = result.chars.filter(function (char) {
      return char.readings && char.readings.length > 1;
    }).map(function (char) {
      return '<label class="reading-pick"><span>' + esc(char.c) + '</span><select data-reading-char="' + esc(char.c) + '" aria-label="' + esc(char.c) + ' 的读音">' +
        char.readings.map(function (reading) {
          return '<option value="' + esc(reading.py) + '"' + (reading.py === char.py ? ' selected' : '') + '>' + esc(reading.p) + '（' + esc(reading.t) + '声）</option>';
        }).join('') + '</select></label>';
    }).join('');
    var fav = state.favorites.some(function (item) { return item.full === result.full; });
    var factorHtml = collision.factors && collision.factors.length ? '<ul class="risk-factors">' + collision.factors.slice(0, 8).map(function (factor) {
      var cls = factor.level === 'bad' ? 'bad' : factor.level === 'good' ? 'good' : 'warn';
      return '<li class="' + cls + '">' + esc(factor.text) + '</li>';
    }).join('') + '</ul>' : '';
    els.testResult.innerHTML = '<div class="test-card">' +
      '<div class="test-top"><div><p class="kicker">测名结果</p><h2>' + esc(result.full) + '</h2><p>' + esc(result.pinyin) + ' · 声调 ' + esc(result.tonePattern || '—') + '</p></div><div class="score-badge ' + gradeClass(result.grade) + '"><b>' + result.score + '</b><span>' + esc(result.grade) + '</span></div></div>' +
      (result.confidence ? '<p class="confidence-line">数据置信度 <b>' + esc(result.confidence.label) + '</b> · ' + esc(result.confidence.note) + '</p>' : '') +
      (readingHtml ? '<div class="reading-row"><span class="reading-label">多音字读音</span>' + readingHtml + '</div>' : '') +
      '<div class="dims">' + dimBars(result) + '</div>' +
      '<p class="review-line">' + esc(review.summary) + '</p>' +
      '<div class="review-columns"><div><h3>可取之处</h3><ul>' + review.strengths.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul></div><div><h3>可以再想</h3><ul>' + review.suggestions.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul></div></div>' +
      '<div class="flags">' + flagsHtml(result) + '</div>' +
      idiomHtml + poemHtml +
      '<div class="collision-box"><div class="collision-head"><h3>撞名与常见度参考</h3><span class="risk ' + riskClass(collision) + '">' + esc(collisionLabel(collision)) + '</span></div><p>' + esc(collision.reasons.join('；')) + '</p>' + factorHtml + '<p class="micro">' + esc(collision.note) + '</p>' +
      (similar.length ? '<div class="similar-row">' + similar.map(function (item) {
        return '<span class="similar-item"><b>' + esc(item.name) + '</b><small>' + esc(item.source) + ' · ' + esc(item.reason) + '</small></span>';
      }).join('') + '</div>' : '') + '</div>' +
      '<h3 class="char-title">逐字看</h3><div class="test-chars">' + chars + '</div>' +
      '<div class="card-actions">' +
        '<button class="tiny" data-test-action="favorite" type="button">' + (fav ? '已收藏' : '收藏') + '</button>' +
        '<button class="tiny" data-test-action="copy" type="button">复制</button>' +
        '<button class="tiny" data-test-action="share" type="button">分享</button>' +
        '<button class="tiny" data-test-action="test" type="button">重新测</button>' +
      '</div>' +
    '</div>';
    if (els.testResult.querySelector('[data-action="favorite"]')) {
      /* 收藏按钮由独立事件处理，避免与结果卡索引混用 */
    }
  }

  function runTest(preserveReadings) {
    if (!els.testName) return;
    var raw = els.testName.value.trim();
    if (!raw) {
      toast('先输入一个姓名');
      return;
    }
    var parsed = E.parseFullName(raw);
    if (!parsed.given.length) {
      toast('至少输入姓和名两个字');
      return;
    }
    if (isDislikedName(parsed.full)) {
      toast('该名字已标记为不喜欢，请先在“我的短名单 → 已排除名单”中恢复');
      return;
    }
    var style = els.testStyle ? els.testStyle.value : 'any';
    if (!preserveReadings) state.testReadingChoices = {};
    var choices = {};
    Object.keys(state.testReadingChoices || {}).forEach(function (char) {
      if (parsed.given.indexOf(char) >= 0) choices[char] = state.testReadingChoices[char];
    });
    state.testResult = E.scoreName(parsed.surname, parsed.given, Object.assign({ style: style, readings: choices }, customOptions()));
    if (!state.testResult) {
      toast('这个名字暂时测不了');
      return;
    }
    state.history = addHistory(state.history, state.testResult);
    persist();
    renderTestResult();
  }

  function referenceCardHtml(char, poolSet, customSet) {
    var inPool = poolSet.has(char.c);
    var custom = customSet.has(char.c);
    var badges = (char.multi || (char.readings && char.readings.length > 1) ? '<i>多音</i>' : '') +
      (inPool ? '<i class="on">字池</i>' : '') + (custom ? '<i class="on">自定义</i>' : '');
    return '<article class="ref-card">' +
      '<button class="ref-open" data-ref-open="' + esc(char.c) + '" type="button">' +
        '<span class="ref-glyph">' + esc(char.c) + '</span>' +
        '<span class="ref-pinyin">' + esc(char.p || '') + '</span>' +
        '<span class="ref-meta">' + char.s + ' 画 · ' + (char.lv ? esc(char.lv) + ' 级' : '等级未知') + ' · 部首 ' + esc(char.rad || '—') + '</span>' +
        (badges ? '<span class="ref-flags">' + badges + '</span>' : '') +
      '</button>' +
      '<div class="ref-actions">' +
        '<button class="tiny' + (inPool ? ' on' : '') + '" data-ref-pool="' + esc(char.c) + '" type="button">' + (inPool ? '移出字池' : '加入字池') + '</button>' +
        '<button class="tiny' + (custom ? ' on' : '') + '" data-ref-custom="' + esc(char.c) + '" type="button">' + (custom ? '编辑自定义' : '加入自定义') + '</button>' +
      '</div>' +
    '</article>';
  }

  function referenceRadicals(refs) {
    if (!referenceRadicalCache) {
      referenceRadicalCache = Array.from(new Set(refs.map(function (char) { return char.rad; }).filter(Boolean))).sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
    }
    return referenceRadicalCache;
  }

  function renderReferenceLibrary() {
    if (!els.refCharGrid || state.libraryMode !== 'reference') return;
    var refs = E.getReferenceChars();
    var f = state.refFilters || {};
    if (els.refSearch) els.refSearch.value = f.query || '';
    if (els.refLevel) els.refLevel.value = f.level || '';
    if (els.refStatus) els.refStatus.value = f.status || 'all';
    if (els.refStrokeMin) els.refStrokeMin.value = f.minStrokes || '';
    if (els.refStrokeMax) els.refStrokeMax.value = f.maxStrokes || '';
    if (els.refRadical) {
      if (els.refRadical.options.length <= 1) {
        els.refRadical.innerHTML = '<option value="">全部部首</option>' + referenceRadicals(refs).map(function (rad) {
          return '<option value="' + esc(rad) + '">' + esc(rad) + '</option>';
        }).join('');
      }
      els.refRadical.value = f.radical || '';
    }
    var q = String(f.query || '').trim().toLowerCase();
    var level = String(f.level || '');
    var radical = String(f.radical || '');
    var status = f.status || 'all';
    var minStrokes = parseInt(f.minStrokes, 10);
    var maxStrokes = parseInt(f.maxStrokes, 10);
    if (isNaN(minStrokes)) minStrokes = null;
    if (isNaN(maxStrokes)) maxStrokes = null;
    var poolSet = new Set(normalizeCharPool(state.charPool));
    var customSet = new Set(customCharsAll().map(function (char) { return char.c; }));
    var list = refs.filter(function (char) {
      if (level && String(char.lv || '') !== level) return false;
      if (radical && char.rad !== radical) return false;
      if (minStrokes !== null && char.s < minStrokes) return false;
      if (maxStrokes !== null && char.s > maxStrokes) return false;
      if (status === 'pool' && !poolSet.has(char.c)) return false;
      if (status === 'notpool' && poolSet.has(char.c)) return false;
      if (status === 'custom' && !customSet.has(char.c)) return false;
      if (status === 'notcustom' && customSet.has(char.c)) return false;
      if (!q) return true;
      var haystack = [char.c, char.p, char.py, char.rad, char.trad, char.wx, char.lv ? char.lv + '级' : '', char.s + '画'].join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    }).sort(function (a, b) {
      return a.s - b.s || String(a.py).localeCompare(String(b.py)) || String(a.c).localeCompare(String(b.c), 'zh-Hans-CN');
    });
    var shown = list.slice(0, state.refLimit);
    if (els.refCharCount) els.refCharCount.textContent = list.length ? '显示 ' + shown.length + ' / ' + formatNumber(list.length) + ' 字' : '没有符合条件的参考字';
    els.refCharGrid.innerHTML = shown.length ? shown.map(function (char) {
      return referenceCardHtml(char, poolSet, customSet);
    }).join('') : '<div class="empty small"><span class="empty-seal">参</span><h3>没有符合条件的参考字</h3><p>换个汉字、拼音、部首、笔画或加入状态再试。</p></div>';
    if (els.refMoreBtn) {
      els.refMoreBtn.hidden = list.length <= shown.length;
      els.refMoreBtn.textContent = '展开更多（还有 ' + formatNumber(Math.max(0, list.length - shown.length)) + ' 字）';
    }
  }

  function renderLibrary() {
    if (!els.charTable) return;
    var stats = E.getStats();
    var customTotal = customCharsAll().length;
    var activeCustom = activeCustomChars().length;
    var extraChars = stats.extraChars || 0;
    var baseChars = stats.chars + extraChars;
    var totalChars = baseChars + activeCustom;
    var refTotal = stats.referenceChars || 0;
    var showingRef = state.libraryMode === 'reference';
    if (els.libraryModeCore) {
      els.libraryModeCore.classList.toggle('active', !showingRef);
      els.libraryModeCore.setAttribute('aria-pressed', !showingRef ? 'true' : 'false');
    }
    if (els.libraryModeRef) {
      els.libraryModeRef.classList.toggle('active', showingRef);
      els.libraryModeRef.setAttribute('aria-pressed', showingRef ? 'true' : 'false');
    }
    if (els.refModeCount) els.refModeCount.textContent = formatNumber(refTotal);
    if (els.coreLibrary) els.coreLibrary.hidden = showingRef;
    if (els.referenceLibrary) els.referenceLibrary.hidden = !showingRef;
    if (els.libraryCount) els.libraryCount.textContent = (showingRef ? formatNumber(refTotal) : totalChars) + ' 字';
    if (els.libraryNote) {
      els.libraryNote.innerHTML = '<p>内置字库共 <b>' + baseChars + '</b> 字，其中常用字 ' + stats.chars + ' 个（一级字 ' + stats.level1 + ' 个、二级字 ' + stats.level2 + ' 个），诗意扩展字 <b>' + extraChars + '</b> 个；' + (customTotal ? '另有 <b>' + customTotal + '</b> 个自定义字（' + (state.custom.enabled === false ? '已停用' : '启用 ' + activeCustom + ' 个') + '）；' : '') + '当前启用 <b>' + totalChars + '</b> 字，可组成 <b>' + formatNumber(totalChars * Math.max(0, totalChars - 1)) + '</b> 种有序两字组合。另有 ' + formatNumber(stats.lookup) + ' 个一二级字，其中剔除核心字后余 <b>' + formatNumber(refTotal) + '</b> 个参考字可在“参考字库”中搜索并加入字池或自定义字库；' + (stats.multiReadings || 0) + ' 个多音字保留可选读音。成语词条来自 <b>chinese-xinhua</b>（MIT），主包内置 500 字内的 ' + formatNumber(stats.idiomPairs || 0) + ' 个成语搭配，完整成语库按需加载。</p>' +
        '<p class="micro">拼音、部首、笔画、五行、繁体来自 <b>通用规范汉字表</b>（ben-hua/general_standard_chinese，Apache-2.0）；常用字、扩展字的结构、气质、标签、释义与评分规则由本项目人工整理。自定义字由用户在本机补充，不属于内置人工校对字库。五行仅作趣味参考。</p>';
    }
    var query = state.libraryFilters.query;
    var tag = state.libraryFilters.tag;
    var all = mergedChars().filter(function (char) {
      if (tag && (char.tags || []).indexOf(tag) < 0) return false;
      if (!query) return true;
      return [char.c, char.p, char.m, char.u, char.custom ? '自定义' : ''].concat(char.tags || []).join(' ').toLowerCase().indexOf(query.toLowerCase()) >= 0;
    });
    els.charTable.innerHTML = all.map(function (char) {
      return '<button class="table-row" data-char="' + esc(char.c) + '" type="button"><b>' + esc(char.c) + '</b><span>' + esc(char.p) + '</span><span>' + char.s + ' 画</span><span>' + esc(char.st) + '</span><span>' + esc(GENDER_LABELS[char.g]) + '</span><span class="table-tags">' + (char.custom ? '自定义' : (char.tags || []).slice(0, 2).map(esc).join(' / ')) + '</span><span class="table-mean">' + esc(truncate(char.m, 34)) + '</span></button>';
    }).join('') || '<div class="empty small"><p>没有匹配的字。</p></div>';
    if (showingRef) renderReferenceLibrary();
  }

  function renderFamous() {
    if (!els.famousList) return;
    var all = E.getFamous().filter(function (item) { return !isDislikedName(item.n); });
    var q = state.famousFilters.query.toLowerCase();
    var cat = state.famousFilters.cat;
    var filtered = all.filter(function (item) {
      if (cat && item.cat !== cat) return false;
      if (!q) return true;
      return [item.n, item.cat, item.note].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    if (els.famousCount) els.famousCount.textContent = filtered.length + ' 条';
    var shown = filtered.slice(0, state.famousLimit);
    els.famousList.innerHTML = shown.map(function (item) {
      return '<div class="famous-item"><div><b>' + esc(item.n) + '</b><span>' + esc(item.cat) + '</span><p>' + esc(item.note) + '</p></div><div class="famous-actions"><button class="tiny" data-famous-action="test" data-name="' + esc(item.n) + '" type="button">测名</button><button class="tiny" data-famous-action="avoid" data-name="' + esc(item.n) + '" type="button">加入避讳</button></div></div>';
    }).join('') || '<div class="empty small"><p>没有匹配的名人条目。</p></div>';
    if (els.famousMoreBtn) els.famousMoreBtn.hidden = filtered.length <= shown.length;
  }

  function renderCompare() {
    if (!els.compareBox) return;
    state.compare = state.compare.filter(function (name) {
      return !isDislikedName(name) && state.favorites.some(function (item) { return item.full === name; });
    });
    var items = state.compare.map(function (name) {
      return state.favorites.find(function (item) { return item.full === name; });
    }).filter(Boolean);
    if (items.length < 2) {
      els.compareBox.hidden = !items.length;
      els.compareBox.innerHTML = items.length ? '<p class="micro">已选 1 个，再点一个“对比”即可并排比较。</p>' : '';
      return;
    }
    var rows = [
      ['结论', function (item) { return statusLabel(item.status); }],
      ['综合', function (item) { return item.score + ' 分 · ' + item.grade; }],
      ['音韵', function (item) { return item.dims ? item.dims.sound : '—'; }],
      ['字形', function (item) { return item.dims ? item.dims.shape : '—'; }],
      ['寓意', function (item) { return item.dims ? item.dims.meaning : '—'; }],
      ['独特', function (item) { return item.dims ? item.dims.unique : '—'; }],
      ['提示', function (item) { return (item.badges || []).join(' / ') || '—'; }],
      ['备注', function (item) { return item.note || '—'; }]
    ];
    els.compareBox.hidden = false;
    els.compareBox.innerHTML = '<div class="compare-head"><b>并排对比</b><button class="tiny" data-compare-clear type="button">清空</button></div>' +
      '<table class="compare-table"><thead><tr><th></th>' + items.map(function (item) {
        return '<th>' + esc(item.full) + '</th>';
      }).join('') + '</tr></thead><tbody>' + rows.map(function (row) {
        return '<tr><th>' + row[0] + '</th>' + items.map(function (item) {
          return '<td>' + esc(String(row[1](item))) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
  }

  function renderExcluded() {
    var names = dislikedNames();
    if (els.excludedCount) els.excludedCount.textContent = names.length + ' 个';
    if (!els.excludedList) return;
    els.excludedList.innerHTML = names.length ? names.map(function (name) {
      return '<div class="excluded-item"><span>' + esc(name) + '</span><button class="tiny" data-restore-name="' + esc(name) + '" type="button">恢复</button></div>';
    }).join('') : '<p class="micro">还没有排除的名字。</p>';
  }

  function renderFavorites() {
    var visibleFavorites = state.favorites.filter(function (item) { return !isDislikedName(item.full); });
    var visibleHistory = state.history.filter(function (item) { return !isDislikedName(item.full); });
    if (els.favoriteCount) els.favoriteCount.textContent = visibleFavorites.length + ' 个';
    renderCompare();
    if (els.favoriteList) {
      els.favoriteList.innerHTML = visibleFavorites.length ? visibleFavorites.map(function (item) {
        var selected = state.compare.indexOf(item.full) >= 0;
        var badges = (item.badges || []).map(function (badge) {
          return '<span class="flag ' + (badge === '正面联想' || badge === '成语化用' || badge === '诗文出处' ? 'good' : 'warn') + '">' + esc(badge) + '</span>';
        }).join('');
        var status = item.status || 'pending';
        var statusOptions = [['pending', '待定'], ['leaning', '倾向'], ['cut', '淘汰']].map(function (entry) {
          return '<option value="' + entry[0] + '"' + (status === entry[0] ? ' selected' : '') + '>' + entry[1] + '</option>';
        }).join('');
        return '<div class="favorite-item status-' + esc(status) + '" data-fav-item="' + esc(item.full) + '"><div class="favorite-top"><div><b>' + esc(item.full) + '</b><span>' + esc(item.pinyin) + '</span></div><div class="score-badge small ' + gradeClass(item.grade) + '"><b>' + item.score + '</b><span>' + esc(item.grade) + '</span></div></div>' +
          '<div class="favorite-meta">' + esc((item.tags || []).join(' / ')) + ' · ' + formatDate(item.savedAt) + (item.idiom ? ' · 可化用：' + esc(item.idiom) : '') + '</div>' +
          (badges ? '<div class="flags">' + badges + '</div>' : '') +
          '<label class="favorite-status">家庭结论 <select class="favorite-status-select" data-fav-status="' + esc(item.full) + '" aria-label="' + esc(item.full) + ' 的家庭结论">' + statusOptions + '</select></label>' +
          '<input class="fav-note" data-note-name="' + esc(item.full) + '" maxlength="80" placeholder="备注（可选）：为什么喜欢它" value="' + esc(item.note || '') + '" aria-label="' + esc(item.full) + ' 备注">' +
          '<div class="card-actions"><button class="tiny" data-fav-action="detail" data-name="' + esc(item.full) + '" type="button">证据卡</button><button class="tiny" data-fav-action="test" data-name="' + esc(item.full) + '" type="button">测名</button><button class="tiny' + (selected ? ' on' : '') + '" data-fav-action="compare" data-name="' + esc(item.full) + '" type="button">' + (selected ? '已选对比' : '对比') + '</button><button class="tiny" data-fav-action="copy" data-name="' + esc(item.full) + '" type="button">复制</button><button class="tiny" data-fav-action="remove" data-name="' + esc(item.full) + '" type="button">移除</button></div></div>';
      }).join('') : '<div class="empty small"><p>还没有收藏。生成或测名后，点“收藏”就会留在这里。</p></div>';
    }
    if (els.historyList) {
      els.historyList.innerHTML = visibleHistory.length ? visibleHistory.map(function (item) {
        return '<button class="history-row" data-history-name="' + esc(item.full) + '" type="button"><span>' + esc(item.full) + '</span><em>' + item.score + ' 分 · ' + esc(item.grade) + '</em><small>' + formatDate(item.at) + '</small></button>';
      }).join('') : '<p class="micro">还没有测名记录。</p>';
    }
    renderExcluded();
  }

  function testName(name) {
    if (!els.testName) return;
    els.testName.value = name;
    state.testReadingChoices = {};
    switchTab('test');
    runTest();
  }

  function avoidName(name) {
    if (!els.avoidInput) return;
    var existing = els.avoidInput.value.trim();
    var value = (existing ? existing + '、' : '') + name;
    els.avoidInput.value = value;
    state.prefs.avoid = els.avoidInput.value;
    persist();
    switchTab('generate');
    toast('已加入避讳，下次生成会避开');
  }

  function downloadFavorites() {
    if (!state.favorites.length) {
      toast('还没有收藏');
      return;
    }
    try {
      var blob = new Blob([JSON.stringify({ app: '字斟名酌', version: 1, favorites: state.favorites }, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = '字斟名酌-收藏.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('已导出收藏');
    } catch (err) {
      toast('导出失败');
    }
  }

  function importFavorites(file) {
    if (!file) return;
    if (file.size && file.size > 2 * 1024 * 1024) {
      toast('收藏文件过大，请检查后再导入');
      return;
    }
    var reader = new (root.FileReader || FileReader)();
    reader.onload = function () {
      try {
        var payload = JSON.parse(String(reader.result || '{}'));
        var incoming = Array.isArray(payload) ? payload : (Array.isArray(payload.favorites) ? payload.favorites : []);
        if (!incoming.length) {
          toast('文件里没有可导入的收藏');
          return;
        }
        var before = state.favorites.length;
        state.favorites = normalizeFavorites(state.favorites.concat(incoming)).filter(function (item) { return !isDislikedName(item.full); });
        persist();
        renderFavorites();
        toast('已导入 ' + Math.max(0, state.favorites.length - before) + ' 个收藏');
      } catch (err) {
        toast('导入失败：文件不是有效的收藏 JSON');
      }
    };
    reader.onerror = function () {
      toast('读取文件失败');
    };
    reader.readAsText(file, 'utf-8');
  }

  function showAbout() {
    var sw = E.getScoreWeights();
    var mw = sw.multi;
    var s1 = sw.single;
    var pct = function (value) { return Math.round(value * 100) + '%'; };
    openModal('<h2 id="modalTitle" class="modal-title">方法与数据</h2>' +
      '<p>字斟名酌不是“算命”，也不承诺“好名”。它做的事情很朴素：先把候选字限制在常用、好写、适合入名的范围内，再按音韵、字形、寓意与撞名风险逐项打分，帮父母更快地缩小范围。</p>' +
      '<h3>五项评分</h3><ul><li><b>音韵 ' + pct(mw.sound) + '</b>：声调起伏、相邻声母/韵母是否重复、声母发音部位与方法、末字收尾；复姓会完整纳入。</li><li><b>寓意 ' + pct(mw.meaning) + '</b>：人工整理的意象标签、字义强度、诗文意象与泛化字区分，气质只作轻度软匹配。</li><li><b>字形 ' + pct(mw.shape) + '</b>：笔画总量、字与字笔画差、结构变化与书写负担。</li><li><b>独特 ' + pct(mw.unique) + '</b>：名人撞名、内置常见名参考、高频起名字、叠字、避雷与谐音；与“重名风险”共用同一模型。</li><li><b>搭配 ' + pct(mw.pair) + '</b>：按二字顺序判断经典佳名搭配、成语/诗文语源、意象呼应、反向语感与不宜搭配提醒。两字及以上按以上权重；单字名为音韵 ' + pct(s1.sound) + '、寓意 ' + pct(s1.meaning) + '、字形 ' + pct(s1.shape) + '、独特 ' + pct(s1.unique) + '。</li></ul>' +
      '<h3>数据与边界</h3><p>单字读音、部首、笔画、五行、繁体来自《通用规范汉字表》公开数据（Apache-2.0）；500 个常用字与 105 个诗意扩展字的释义、气质与标签由本项目人工整理，另有 6492 个一二级字用于测名补全与成语取字。多音字保留多个读音，名字场景的默认读音是人工约定，可在测名结果中切换；补充字没有人工气质字段，气质按“未知”处理，不会算作中性。</p><p>成语词条来自 chinese-xinhua（pwxcoo/chinese-xinhua，MIT），保留原成语、拼音与释义；取字位置、明显负面词过滤与释义截断由本项目处理。成语拼音只用于多音字语境取音，异常条目回退到补充字默认读音。含补充字时评分保守扣分并标注低置信度。</p><p>诗文原文来自 chinese-poetry（MIT），首批收录诗经、楚辞、论语、唐诗三百首、宋词三百首与千家诗；繁体篇目使用 OpenCC（Apache-2.0）转为简体，只保留原文、篇名与作者，不引入今译与赏析。取相邻二字搭配并过滤明显负面字、虚词和人工搭配风险词；诗文出处只作语源提示，不代表名字有典故或好坏。</p><p>名人库、常见名参考、谐音词与避雷示例都是项目人工整理的参考表，不是户籍统计或真实频率数据。重名风险只表示“在内置表里是否常见”，不能推断现实中的同龄重名率。数据置信度只表示字库字段完整度，不代表名字好坏。五行只作趣味参考，不作为命理依据。</p>' +
      '<h3>成语起名</h3><p>成语起名是从四字成语中取两字作为名字，并展示原成语、取字位置与释义。默认启用首两字、末两字、首三字、二四字、首尾字五种取法，“中两字”默认关闭；默认允许从一、二级字补充表取字。成语语义丰富，但字面与名字语境可能发生偏差，评分只作弱参考，请务必读原成语与释义后再判断。</p>' +
      '<h3>喜欢、不喜欢与字池</h3><p>标记“不喜欢”的名字会从所有页面隐藏：生成、扫库、每日、成语、诗文和测名不再显示，收藏与历史中的同名也会移除。若误排除，可在“收藏 · 我的短名单”底部的“已排除名单”恢复。喜欢与不喜欢只保存在本机。</p><p>“字池”是单独收集钟意字的清单，在“单字”页点开任意字即可加入或移出。开启“只从字池取字”后，常规生成、扫库、每日、成语与诗文都只使用字池里的字；测名页仍可输入任意字。字池独立于自定义字库，不会修改内置字库。</p>' +
      '<h3>参考字库</h3><p>参考字库是《通用规范汉字表》中未进入核心字库的 5887 个一、二级字，只提供拼音、笔画、部首、繁体与等级等客观数据，不包含人工整理的结构、气质、标签与释义。可按汉字、拼音、部首、笔画、等级与加入状态搜索；参考字可直接加入字池（开启“只从字池取字”后按补充字保守评分并标注“含补充字”），也可加入自定义字库补齐字段后再正式参与评分。</p>' +
      '<h3>自定义字库</h3><p>自定义字库是可插拔的本机扩展：只能从内置一、二级字补充表中选择未进入内置字库的字，补充气质、结构、标签与释义后参与生成、扫库与测名；不会修改或覆盖内置 605 字。可随时停用、删除或导入导出，关闭后所有规则与原始内置字库一致。</p>' +
      '<p class="micro">向 YaoZeyuan/name-generator 的音韵规则与多音字取音思路、SiwuXue/chinese-naming-mcp-toolset 的重名检查框架致意；成语词条来自 pwxcoo/chinese-xinhua（MIT）。本项目未直接复制其代码，重名判断与成语取字以本地可解释规则实现。</p>');
  }

  var CUSTOM_LOOKUP_DEFAULT = '输入后自动从一、二级字表补全读音与笔画；仅支持未进入内置字库的字。';

  function renderCustomTagPicker() {
    if (!els.customTagPicker) return;
    var tags = E.getTags();
    var selected = state.customFormTags || [];
    els.customTagPicker.innerHTML = tags.map(function (tag) {
      return '<button class="tag' + (selected.indexOf(tag) >= 0 ? ' active' : '') + '" data-custom-tag="' + esc(tag) + '" type="button">' + esc(tag) + '</button>';
    }).join('');
  }

  function handleCustomLookup() {
    if (!els.customChar) return;
    var chars = Array.from(els.customChar.value.trim());
    var c = chars[0] || '';
    if (!c) {
      if (els.customLookupNote) { els.customLookupNote.textContent = CUSTOM_LOOKUP_DEFAULT; els.customLookupNote.className = 'micro'; }
      return;
    }
    var info = E.getChar(c);
    if (!info) {
      if (els.customLookupNote) { els.customLookupNote.textContent = '该字不在一、二级字补充表中，无法加入自定义字库。'; els.customLookupNote.className = 'micro warn'; }
      return;
    }
    if (!info.supplement) {
      if (els.customLookupNote) { els.customLookupNote.textContent = '「' + c + '」已在内置字库中，无需重复添加。'; els.customLookupNote.className = 'micro warn'; }
      return;
    }
    if (els.customPinyin) els.customPinyin.value = info.p || '';
    if (els.customTone) els.customTone.value = String(info.t || 1);
    if (els.customStrokes) els.customStrokes.value = String(info.s || '');
    if (els.customLookupNote) {
      els.customLookupNote.textContent = '已从一、二级字表带入：' + (info.p || '') + ' · ' + info.s + ' 画' + (info.lv ? ' · ' + info.lv + ' 级字' : '') + '；可继续补充标签与释义。';
      els.customLookupNote.className = 'micro ok';
    }
  }

  function resetCustomForm() {
    state.customEditing = null;
    state.customFormTags = [];
    if (els.customChar) els.customChar.value = '';
    if (els.customPinyin) els.customPinyin.value = '';
    if (els.customTone) els.customTone.value = '1';
    if (els.customStrokes) els.customStrokes.value = '';
    if (els.customGender) els.customGender.value = 'n';
    if (els.customStructure) els.customStructure.value = '未知';
    if (els.customMeaning) els.customMeaning.value = '';
    if (els.customUsage) els.customUsage.value = '';
    if (els.customFormTitle) els.customFormTitle.textContent = '添加一个字';
    if (els.customEditMark) els.customEditMark.hidden = true;
    if (els.customSaveBtn) els.customSaveBtn.textContent = '保存自定义字';
    if (els.customFormNote) { els.customFormNote.textContent = '自定义字只保存在本机，不会改写内置字库。'; els.customFormNote.className = 'micro'; }
    if (els.customLookupNote) { els.customLookupNote.textContent = CUSTOM_LOOKUP_DEFAULT; els.customLookupNote.className = 'micro'; }
    renderCustomTagPicker();
  }

  function editCustomChar(c) {
    var char = customCharsAll().filter(function (item) { return item.c === c; })[0];
    if (!char || !CustomLib) return;
    state.customEditing = char.c;
    state.customFormTags = (char.tags || []).slice();
    if (els.customChar) els.customChar.value = char.c;
    if (els.customPinyin) els.customPinyin.value = char.p || '';
    if (els.customTone) els.customTone.value = String(char.t || 1);
    if (els.customStrokes) els.customStrokes.value = String(char.s || '');
    if (els.customGender) els.customGender.value = char.g || 'n';
    if (els.customStructure) els.customStructure.value = char.st || '未知';
    if (els.customMeaning) els.customMeaning.value = char.m || '';
    if (els.customUsage) els.customUsage.value = char.u || '';
    if (els.customFormTitle) els.customFormTitle.textContent = '编辑：' + char.c;
    if (els.customEditMark) els.customEditMark.hidden = false;
    if (els.customSaveBtn) els.customSaveBtn.textContent = '更新自定义字';
    if (els.customFormNote) { els.customFormNote.textContent = '正在编辑「' + char.c + '」，保存后会更新本机数据。'; els.customFormNote.className = 'micro'; }
    if (els.customLookupNote) { els.customLookupNote.textContent = '已带入原自定义数据，可修改气质、结构、标签与释义。'; els.customLookupNote.className = 'micro'; }
    renderCustomTagPicker();
    switchTab('custom');
  }

  function saveCustomForm() {
    if (!CustomLib) { toast('自定义字库插件未加载'); return; }
    var raw = {
      c: els.customChar ? els.customChar.value.trim() : '',
      p: els.customPinyin ? els.customPinyin.value.trim() : '',
      t: els.customTone ? els.customTone.value : '1',
      s: els.customStrokes ? els.customStrokes.value : '',
      g: els.customGender ? els.customGender.value : 'n',
      st: els.customStructure ? els.customStructure.value : '未知',
      tags: (state.customFormTags || []).slice(),
      m: els.customMeaning ? els.customMeaning.value.trim() : '',
      u: els.customUsage ? els.customUsage.value.trim() : ''
    };
    var result = CustomLib.upsertChar(state.custom, raw);
    if (!result.ok) {
      if (els.customFormNote) { els.customFormNote.textContent = result.error; els.customFormNote.className = 'micro warn'; }
      toast(result.error);
      return;
    }
    state.custom = result.state;
    populate();
    renderCustom();
    renderLibrary();
    renderCharGrid();
    resetCustomForm();
    toast(result.updated ? '已更新自定义字' : '已添加自定义字');
  }

  function deleteCustomChar(c) {
    if (!CustomLib) return;
    if (root.confirm && !root.confirm('确定删除自定义字「' + c + '」吗？')) return;
    var result = CustomLib.removeChar(state.custom, c);
    state.custom = result.state;
    if (state.customEditing === c) resetCustomForm();
    populate();
    renderCustom();
    renderLibrary();
    renderCharGrid();
    toast(result.removed ? '已删除自定义字' : '未找到该自定义字');
  }

  function renderCustom() {
    if (!els.customList) return;
    var chars = customCharsAll();
    var enabled = !state.custom || state.custom.enabled !== false;
    if (els.customCount) els.customCount.textContent = chars.length + ' 个';
    if (els.customEnabled) {
      els.customEnabled.checked = enabled;
      els.customEnabled.disabled = !CustomLib;
    }
    if (!chars.length) {
      els.customList.innerHTML = '<div class="empty small"><span class="empty-seal">增</span><h3>还没有自定义字</h3><p>从左侧选择一、二级字补充表中的字，补充标签与释义后就会出现在这里，并可并入起名与测名。</p></div>';
      return;
    }
    els.customList.innerHTML = chars.map(function (char) {
      return '<div class="custom-item' + (enabled ? '' : ' off') + '" data-custom-row="' + esc(char.c) + '">' +
        '<div class="custom-top"><b>' + esc(char.c) + '</b><span>' + esc(char.p) + '</span><em>' + char.s + ' 画 · ' + esc(char.st) + ' · ' + esc(genderLabelOf(char)) + (char.lv ? ' · ' + char.lv + ' 级字' : '') + '</em>' +
          (enabled ? '' : '<span class="flag warn">已停用</span>') + '</div>' +
        '<div class="name-tags">' + (char.tags || []).map(function (tag) { return '<span>' + esc(tag) + '</span>'; }).join('') + '<span class="flag good">自定义</span></div>' +
        '<p>' + esc(char.m) + '</p><small>' + esc(char.u) + '</small>' +
        '<div class="card-actions">' +
          '<button class="tiny" data-custom-action="edit" data-char="' + esc(char.c) + '" type="button">编辑</button>' +
          '<button class="tiny" data-custom-action="test" data-char="' + esc(char.c) + '" type="button">测名</button>' +
          '<button class="tiny" data-custom-action="copy" data-char="' + esc(char.c) + '" type="button">复制</button>' +
          '<button class="tiny" data-custom-action="delete" data-char="' + esc(char.c) + '" type="button">删除</button>' +
        '</div></div>';
    }).join('');
  }

  function downloadCustomLib() {
    if (!CustomLib) return;
    if (!customCharsAll().length) { toast('还没有自定义字'); return; }
    try {
      var blob = new Blob([CustomLib.exportPayload(state.custom)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = '字斟名酌-自定义字库.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('已导出自定义字库');
    } catch (err) {
      toast('导出失败');
    }
  }

  function importCustomLib(file) {
    if (!CustomLib || !file) return;
    if (file.size && file.size > 2 * 1024 * 1024) {
      toast('自定义字库文件过大，请检查后再导入');
      return;
    }
    var reader = new (root.FileReader || FileReader)();
    reader.onload = function () {
      var result = CustomLib.importPayload(state.custom, String(reader.result || ''));
      if (!result.ok) {
        toast(result.error);
        return;
      }
      state.custom = result.state;
      populate();
      renderCustom();
      renderLibrary();
      renderCharGrid();
      toast('已导入：新增 ' + result.added + ' 个，更新 ' + result.updated + ' 个' + (result.skipped ? '，跳过 ' + result.skipped + ' 个' : ''));
    };
    reader.onerror = function () { toast('读取文件失败'); };
    reader.readAsText(file, 'utf-8');
  }

  function updateBackToTop() {
    if (!els.backToTop) return;
    var y = root.scrollY || root.pageYOffset || document.documentElement.scrollTop || 0;
    els.backToTop.hidden = y < 480;
  }

  function scrollPageToTop() {
    var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (root.scrollTo) root.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    else root.scrollTop = 0;
  }

  function bindEvents() {
    if (els.backToTop) els.backToTop.addEventListener('click', scrollPageToTop);
    root.addEventListener('scroll', updateBackToTop, { passive: true });
    if (els.primaryTabs) {
      els.primaryTabs.addEventListener('click', function (event) {
        var button = event.target.closest('[data-group]');
        if (!button) return;
        var group = button.getAttribute('data-group');
        var tabs = TAB_GROUPS[group] || [];
        var target = tabs[0];
        if (target === 'custom' && !CustomLib) target = 'favorites';
        if (target) switchTab(target);
      });
    }
    if (els.resultFilterBtn) {
      els.resultFilterBtn.addEventListener('click', function () {
        state.resultFilter = state.resultFilter === 'liked' ? 'all' : 'liked';
        state.resultShown = Math.max(state.results.length, state.resultShown);
        renderResults();
      });
    }
    if (els.openCompareBtn) {
      els.openCompareBtn.addEventListener('click', function () {
        if (state.compare.length < 2) toast('先给 2–4 个候选点“对比”');
        switchTab('favorites');
      });
    }
    if (els.printShortlistBtn) els.printShortlistBtn.addEventListener('click', printShortlist);
    if (els.printShortlistBtn2) els.printShortlistBtn2.addEventListener('click', printShortlist);
    if (els.tabs) {
      els.tabs.addEventListener('click', function (event) {
        var button = event.target.closest('[data-tab]');
        if (button) switchTab(button.getAttribute('data-tab'));
      });
      els.tabs.addEventListener('keydown', function (event) {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(event.key) < 0) return;
        event.preventDefault();
        var current = TABS.indexOf((document.activeElement && document.activeElement.getAttribute('data-tab')) || 'generate');
        var next = current;
        if (event.key === 'ArrowLeft') next = (current - 1 + TABS.length) % TABS.length;
        if (event.key === 'ArrowRight') next = (current + 1) % TABS.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = TABS.length - 1;
        switchTab(TABS[next]);
        var target = document.getElementById('tab-' + TABS[next]);
        if (target) target.focus();
      });
    }
    if (els.idiomPatterns) {
      els.idiomPatterns.addEventListener('click', function (event) {
        var button = event.target.closest('[data-idiom-pattern]');
        if (!button) return;
        var index = parseInt(button.getAttribute('data-idiom-pattern'), 10);
        if (!(index >= 0)) return;
        var pos = state.idiom.patterns.indexOf(index);
        if (pos >= 0) {
          if (state.idiom.patterns.length <= 1) {
            toast('至少保留一种取字方式');
            return;
          }
          state.idiom.patterns.splice(pos, 1);
        } else {
          state.idiom.patterns.push(index);
          state.idiom.patterns.sort(function (a, b) { return a - b; });
        }
        renderIdiomPatterns();
        runIdiomSearch();
      });
    }
    if (els.idiomStrokeMin) {
      els.idiomStrokeMin.addEventListener('input', function () { updateIdiomStroke('min'); });
      els.idiomStrokeMin.addEventListener('change', function () {
        updateIdiomStroke('min');
        runIdiomSearch(false);
      });
    }
    if (els.idiomStrokeMax) {
      els.idiomStrokeMax.addEventListener('input', function () { updateIdiomStroke('max'); });
      els.idiomStrokeMax.addEventListener('change', function () {
        updateIdiomStroke('max');
        runIdiomSearch(false);
      });
    }
    if (els.idiomBtn) els.idiomBtn.addEventListener('click', runIdiomSearch);
    if (els.idiomAllowSupplement) els.idiomAllowSupplement.addEventListener('change', function () {
      state.idiom.allowSupplement = els.idiomAllowSupplement.checked;
      runIdiomSearch(false);
    });
    if (els.idiomSort) els.idiomSort.addEventListener('change', function () {
      state.idiom.sort = els.idiomSort.value;
      runIdiomSearch(false);
    });
    if (els.idiomSearch) {
      els.idiomSearch.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          runIdiomSearch();
        }
      });
      els.idiomSearch.addEventListener('change', function () {
        if (state.idiom.result) runIdiomSearch();
      });
    }
    if (els.idiomSurname) {
      els.idiomSurname.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          runIdiomSearch();
        }
      });
    }
    if (els.poetryStructures) {
      els.poetryStructures.addEventListener('click', function (event) {
        var button = event.target.closest('[data-structure]');
        if (!button) return;
        var active = toggleStructureList(state.poetry.structures, button.getAttribute('data-structure'));
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        runPoetrySearch(false);
      });
    }
    ['poetryStructureFirst', 'poetryStructureSecond'].forEach(function (id, index) {
      if (!els[id]) return;
      els[id].addEventListener('change', function () {
        state.poetry.positionStructures[index] = els[id].value;
        runPoetrySearch(false);
      });
    });
    if (els.poetryStrokeMin) {
      els.poetryStrokeMin.addEventListener('input', function () { updatePoetryStroke('min'); });
      els.poetryStrokeMin.addEventListener('change', function () {
        updatePoetryStroke('min');
        runPoetrySearch(false);
      });
    }
    if (els.poetryStrokeMax) {
      els.poetryStrokeMax.addEventListener('input', function () { updatePoetryStroke('max'); });
      els.poetryStrokeMax.addEventListener('change', function () {
        updatePoetryStroke('max');
        runPoetrySearch(false);
      });
    }
    if (els.poetryBtn) els.poetryBtn.addEventListener('click', function () { runPoetrySearch(false); });
    if (els.poetryAllowSupplement) els.poetryAllowSupplement.addEventListener('change', function () {
      state.poetry.allowSupplement = els.poetryAllowSupplement.checked;
      runPoetrySearch(false);
    });
    if (els.poetrySort) els.poetrySort.addEventListener('change', function () {
      state.poetry.sort = els.poetrySort.value;
      runPoetrySearch(false);
    });
    if (els.poetryBook) els.poetryBook.addEventListener('change', function () {
      state.poetry.book = els.poetryBook.value;
      runPoetrySearch(false);
    });
    if (els.poetrySearch) {
      els.poetrySearch.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          runPoetrySearch(false);
        }
      });
      els.poetrySearch.addEventListener('change', function () {
        if (state.poetry.result) runPoetrySearch(false);
      });
    }
    if (els.poetrySurname) {
      els.poetrySurname.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          runPoetrySearch(false);
        }
      });
    }
    if (els.genderSeg) {
      els.genderSeg.addEventListener('click', function (event) {
        var button = event.target.closest('[data-gender]');
        if (!button) return;
        state.prefs.gender = button.getAttribute('data-gender');
        setActive('#genderSeg button', 'data-gender', state.prefs.gender);
        persist();
      });
    }
    if (els.tagPicker) {
      els.tagPicker.addEventListener('click', function (event) {
        var button = event.target.closest('[data-tag]');
        if (!button) return;
        var tag = button.getAttribute('data-tag');
        var index = state.prefs.tags.indexOf(tag);
        if (index >= 0) state.prefs.tags.splice(index, 1);
        else state.prefs.tags.push(tag);
        button.classList.toggle('active', index < 0);
        persist();
      });
    }
    if (els.structurePicker) {
      els.structurePicker.addEventListener('click', function (event) {
        var button = event.target.closest('[data-structure]');
        if (!button) return;
        var active = toggleStructureList(state.prefs.structures, button.getAttribute('data-structure'));
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        persist();
      });
    }
    if (els.idiomStructures) {
      els.idiomStructures.addEventListener('click', function (event) {
        var button = event.target.closest('[data-structure]');
        if (!button) return;
        var active = toggleStructureList(state.idiom.structures, button.getAttribute('data-structure'));
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        runIdiomSearch(false);
      });
    }
    ['posStructureFirst', 'posStructureSecond', 'posStructureThird'].forEach(function (id) {
      if (!els[id]) return;
      els[id].addEventListener('change', function () {
        state.prefs = collectPrefs();
        persist();
      });
    });
    ['idiomStructureFirst', 'idiomStructureSecond'].forEach(function (id, index) {
      if (!els[id]) return;
      els[id].addEventListener('change', function () {
        state.idiom.positionStructures[index] = els[id].value;
        runIdiomSearch(false);
      });
    });
    function updateStrokePrefs(changed) {
      if (!els.strokeMinRange && !els.strokeRange) return;
      var min = clamp(parseInt(els.strokeMinRange ? els.strokeMinRange.value : state.prefs.minStrokes, 10) || 1, 1, 18);
      var max = clamp(parseInt(els.strokeRange ? els.strokeRange.value : state.prefs.maxStrokes, 10) || 15, 1, 18);
      if (min > max) {
        if (changed === 'min') max = min;
        else min = max;
      }
      state.prefs.minStrokes = min;
      state.prefs.maxStrokes = max;
      if (els.strokeMinRange) els.strokeMinRange.value = String(min);
      if (els.strokeRange) els.strokeRange.value = String(max);
      if (els.strokeVal) els.strokeVal.textContent = min + '–' + max;
      if (els.strokeMinVal) els.strokeMinVal.textContent = String(min);
      if (els.strokeMaxVal) els.strokeMaxVal.textContent = String(max);
    }
    if (els.strokeMinRange) {
      els.strokeMinRange.addEventListener('input', function () { updateStrokePrefs('min'); });
    }
    if (els.strokeRange) {
      els.strokeRange.addEventListener('input', function () { updateStrokePrefs('max'); });
    }
    function updateScorePrefs(changed) {
      if (!els.minScoreRange && !els.maxScoreRange) return;
      var rawMin = parseInt(els.minScoreRange ? els.minScoreRange.value : state.prefs.minScore, 10);
      var rawMax = parseInt(els.maxScoreRange ? els.maxScoreRange.value : state.prefs.maxScore, 10);
      var min = clamp(isNaN(rawMin) ? state.prefs.minScore : rawMin, 0, 100);
      var max = clamp(isNaN(rawMax) ? state.prefs.maxScore : rawMax, 0, 100);
      if (min > max) {
        if (changed === 'min') max = min;
        else min = max;
      }
      state.prefs.minScore = min;
      state.prefs.maxScore = max;
      if (els.minScoreRange) els.minScoreRange.value = String(min);
      if (els.maxScoreRange) els.maxScoreRange.value = String(max);
      if (els.minScoreVal) els.minScoreVal.textContent = String(min);
      if (els.maxScoreVal) els.maxScoreVal.textContent = String(max);
      if (els.scoreRangeVal) els.scoreRangeVal.textContent = min + '–' + max;
    }
    if (els.minScoreRange) {
      els.minScoreRange.addEventListener('input', function () { updateScorePrefs('min'); });
    }
    if (els.maxScoreRange) {
      els.maxScoreRange.addEventListener('input', function () { updateScorePrefs('max'); });
    }
    [['surnameInput', 'input', updateSurnameNote], ['styleSelect', 'change', null], ['toneSelect', 'change', null], ['nameLength', 'change', null], ['countSelect', 'change', null], ['avoidInput', 'input', null], ['mustInput', 'input', null], ['mustPosition', 'change', null]].forEach(function (pair) {
      var el = els[pair[0]];
      if (!el) return;
      el.addEventListener(pair[1], function () {
        if (pair[2]) pair[2]();
        state.prefs = collectPrefs();
        if (pair[0] === 'nameLength') {
          syncMustPositionOptions();
          syncPositionStructureControls();
        }
        persist();
      });
    });
    ['avoidFamous', 'avoidCommon', 'avoidHomophone', 'allowRepeat', 'genderStrict'].forEach(function (id) {
      if (!els[id]) return;
      els[id].addEventListener('change', function () {
        state.prefs = collectPrefs();
        persist();
      });
    });
    if (els.generateBtn) els.generateBtn.addEventListener('click', function () { runGenerate(false); });
    if (els.scanBtn) els.scanBtn.addEventListener('click', function () {
      if (state.scanning) {
        cancelScan();
        return;
      }
      runGenerate(true);
    });
    if (els.freshBatchBtn) els.freshBatchBtn.addEventListener('click', function () {
      runGenerate(false, { fresh: true });
    });
    if (els.clearPreferenceBtn) els.clearPreferenceBtn.addEventListener('click', clearPreferenceData);
    if (els.lockBar) els.lockBar.addEventListener('click', function (event) {
      var unlock = event.target.closest('[data-unlock-pos]');
      if (unlock) {
        state.prefs = collectPrefs();
        setLockAt(parseInt(unlock.getAttribute('data-unlock-pos'), 10) || 0, '');
        persist();
        runGenerate(false);
        return;
      }
      if (event.target.closest('#clearLocksBtn')) {
        state.prefs = collectPrefs();
        state.prefs.lockFirst = '';
        state.prefs.lockSecond = '';
        state.prefs.lockThird = '';
        renderLockBar();
        persist();
        runGenerate(false);
      }
    });
    if (els.resultList) els.resultList.addEventListener('click', handleNameAction);
    if (els.idiomResults) els.idiomResults.addEventListener('click', handleNameAction);
    if (els.poetryResults) els.poetryResults.addEventListener('click', handleNameAction);
    if (els.poetryResults) els.poetryResults.addEventListener('click', function (event) {
      if (!event.target.closest('#poetryMoreBtn')) return;
      event.preventDefault();
      runPoetrySearch(true);
    });
    if (els.idiomResults) els.idiomResults.addEventListener('click', function (event) {
      if (!event.target.closest('#idiomMoreBtn')) return;
      event.preventDefault();
      runIdiomSearch(true);
    });
    if (els.resultList) els.resultList.addEventListener('click', function (event) {
      if (!event.target.closest('#moreResults')) return;
      state.resultShown = Math.min(state.results.length, state.resultShown + resultPageSize());
      renderResults();
    });
    if (els.testResult) els.testResult.addEventListener('click', function (event) {
      var action = event.target.closest('[data-test-action]');
      if (!action) return;
      var kind = action.getAttribute('data-test-action');
      if (kind === 'copy') copyText(buildShareText(state.testResult));
      if (kind === 'share') shareText(buildShareText(state.testResult));
      if (kind === 'favorite') {
        state.favorites = toggleFavorite(state.favorites, favoriteFromResult(state.testResult));
        persist();
        renderTestResult();
        renderResults();
        renderFavorites();
        toast(state.favorites.some(function (item) { return item.full === state.testResult.full; }) ? '已收藏' : '已取消收藏');
      }
      if (kind === 'test') runTest();
    });
    if (els.testResult) els.testResult.addEventListener('change', function (event) {
      var select = event.target.closest('[data-reading-char]');
      if (!select) return;
      state.testReadingChoices[select.getAttribute('data-reading-char')] = select.value;
      runTest(true);
    });
    if (els.testBtn) els.testBtn.addEventListener('click', function () { runTest(false); });
    if (els.testName) {
      els.testName.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') runTest();
      });
      els.testName.addEventListener('input', function () {
        state.testReadingChoices = {};
      });
    }
    if (els.randomCharBtn) els.randomCharBtn.addEventListener('click', function () {
      var chars = mergedChars();
      openCharDetail(chars[Math.floor(Math.random() * chars.length)].c);
    });
    if (els.charSearch) els.charSearch.addEventListener('input', function () {
      state.charFilters.query = els.charSearch.value;
      state.charLimit = 36;
      renderCharGrid();
    });
    if (els.charGender) els.charGender.addEventListener('change', function () {
      state.charFilters.gender = els.charGender.value;
      state.charLimit = 36;
      renderCharGrid();
    });
    if (els.charTag) els.charTag.addEventListener('change', function () {
      state.charFilters.tag = els.charTag.value;
      state.charLimit = 36;
      renderCharGrid();
    });
    if (els.charStructures) els.charStructures.addEventListener('click', function (event) {
      var button = event.target.closest('[data-structure]');
      if (!button) return;
      var active = toggleStructureList(state.charFilters.structures, button.getAttribute('data-structure'));
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      state.charLimit = 36;
      renderCharGrid();
    });
    if (els.charStrokeMin) els.charStrokeMin.addEventListener('input', function () { applyCharStrokeFilter('min'); });
    if (els.charStroke) els.charStroke.addEventListener('input', function () { applyCharStrokeFilter('max'); });
    if (els.charMoreBtn) els.charMoreBtn.addEventListener('click', function () {
      state.charLimit += 36;
      renderCharGrid();
    });
    if (els.charGrid) els.charGrid.addEventListener('click', function (event) {
      var button = event.target.closest('[data-char]');
      if (button) openCharDetail(button.getAttribute('data-char'));
    });
    if (els.dailyCard) els.dailyCard.addEventListener('click', function (event) {
      var charButton = event.target.closest('[data-daily-char]');
      var nameButton = event.target.closest('[data-daily-name]');
      if (charButton) openCharDetail(charButton.getAttribute('data-daily-char'));
      if (nameButton && nameButton.getAttribute('data-daily-name')) testName(nameButton.getAttribute('data-daily-name'));
    });
    if (els.librarySearch) els.librarySearch.addEventListener('input', function () {
      state.libraryFilters.query = els.librarySearch.value;
      renderLibrary();
    });
    if (els.libraryTag) els.libraryTag.addEventListener('change', function () {
      state.libraryFilters.tag = els.libraryTag.value;
      renderLibrary();
    });
    [els.libraryModeCore, els.libraryModeRef].forEach(function (button) {
      if (!button) return;
      button.addEventListener('click', function () {
        state.libraryMode = button.getAttribute('data-library-mode') === 'reference' ? 'reference' : 'core';
        renderLibrary();
      });
    });
    function resetRefView() {
      state.refLimit = 48;
      renderReferenceLibrary();
    }
    if (els.refSearch) els.refSearch.addEventListener('input', function () {
      state.refFilters.query = els.refSearch.value;
      resetRefView();
    });
    if (els.refLevel) els.refLevel.addEventListener('change', function () {
      state.refFilters.level = els.refLevel.value;
      resetRefView();
    });
    if (els.refRadical) els.refRadical.addEventListener('change', function () {
      state.refFilters.radical = els.refRadical.value;
      resetRefView();
    });
    if (els.refStatus) els.refStatus.addEventListener('change', function () {
      state.refFilters.status = els.refStatus.value;
      resetRefView();
    });
    [els.refStrokeMin, els.refStrokeMax].forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', function () {
        state.refFilters.minStrokes = els.refStrokeMin ? els.refStrokeMin.value : '';
        state.refFilters.maxStrokes = els.refStrokeMax ? els.refStrokeMax.value : '';
        resetRefView();
      });
    });
    if (els.refMoreBtn) els.refMoreBtn.addEventListener('click', function () {
      state.refLimit += 48;
      renderReferenceLibrary();
    });
    if (els.refCharGrid) els.refCharGrid.addEventListener('click', function (event) {
      var openBtn = event.target.closest('[data-ref-open]');
      if (openBtn) {
        openCharDetail(openBtn.getAttribute('data-ref-open'));
        return;
      }
      var poolBtn = event.target.closest('[data-ref-pool]');
      if (poolBtn) {
        toggleCharPool(poolBtn.getAttribute('data-ref-pool'));
        return;
      }
      var customBtn = event.target.closest('[data-ref-custom]');
      if (customBtn) addReferenceToCustom(customBtn.getAttribute('data-ref-custom'));
    });
    if (els.charTable) els.charTable.addEventListener('click', function (event) {
      var row = event.target.closest('[data-char]');
      if (row) openCharDetail(row.getAttribute('data-char'));
    });
    if (els.famousSearch) els.famousSearch.addEventListener('input', function () {
      state.famousFilters.query = els.famousSearch.value;
      state.famousLimit = 60;
      renderFamous();
    });
    if (els.famousCat) els.famousCat.addEventListener('change', function () {
      state.famousFilters.cat = els.famousCat.value;
      state.famousLimit = 60;
      renderFamous();
    });
    if (els.famousMoreBtn) els.famousMoreBtn.addEventListener('click', function () {
      state.famousLimit += 60;
      renderFamous();
    });
    if (els.famousList) els.famousList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-famous-action]');
      if (!button) return;
      var name = button.getAttribute('data-name');
      if (button.getAttribute('data-famous-action') === 'avoid') avoidName(name);
      else testName(name);
    });
    if (els.favoriteList) els.favoriteList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-fav-action]');
      if (!button) return;
      var name = button.getAttribute('data-name');
      var action = button.getAttribute('data-fav-action');
      var item = state.favorites.find(function (entry) { return entry.full === name; });
      if (action === 'remove') {
        state.favorites = state.favorites.filter(function (entry) { return entry.full !== name; });
        persist();
        renderFavorites();
        toast('已移除');
      } else if (action === 'copy' && item) {
        copyText(item.full + '  ' + item.pinyin + '\n' + item.score + ' 分 · ' + item.grade);
      } else if (action === 'test') {
        testName(name);
      } else if (action === 'detail' && item) {
        var found = findAnyResult(name);
        if (found) openNameDetail(found);
        else toast('该名字暂无可展示的评估');
      } else if (action === 'compare' && item) {
        var compareIndex = state.compare.indexOf(name);
        if (compareIndex >= 0) {
          state.compare.splice(compareIndex, 1);
        } else {
          if (state.compare.length >= 4) {
            toast('最多同时对比 4 个');
            return;
          }
          state.compare.push(name);
        }
        renderFavorites();
      }
    });
    if (els.favoriteList) els.favoriteList.addEventListener('change', function (event) {
      var statusSelect = event.target.closest('[data-fav-status]');
      if (statusSelect) {
        var statusName = statusSelect.getAttribute('data-fav-status');
        var statusItem = state.favorites.find(function (entry) { return entry.full === statusName; });
        if (!statusItem) return;
        statusItem.status = ['pending', 'leaning', 'cut'].indexOf(statusSelect.value) >= 0 ? statusSelect.value : 'pending';
        persist();
        renderFavorites();
        toast('已标记为「' + statusLabel(statusItem.status) + '」');
        return;
      }
      var input = event.target.closest('[data-note-name]');
      if (!input) return;
      var noteName = input.getAttribute('data-note-name');
      var noteItem = state.favorites.find(function (entry) { return entry.full === noteName; });
      if (!noteItem) return;
      noteItem.note = String(input.value || '').slice(0, 80);
      persist();
      renderFavorites();
      toast('备注已保存');
    });
    if (els.compareBox) els.compareBox.addEventListener('click', function (event) {
      if (!event.target.closest('[data-compare-clear]')) return;
      state.compare = [];
      renderFavorites();
    });
    if (els.historyList) els.historyList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-history-name]');
      if (button) testName(button.getAttribute('data-history-name'));
    });
    if (els.exportFavorites) els.exportFavorites.addEventListener('click', downloadFavorites);
    if (els.importFavoritesBtn && els.importFavorites) {
      els.importFavoritesBtn.addEventListener('click', function () { els.importFavorites.click(); });
      els.importFavorites.addEventListener('change', function () {
        importFavorites(els.importFavorites.files && els.importFavorites.files[0]);
        els.importFavorites.value = '';
      });
    }
    if (els.clearFavorites) els.clearFavorites.addEventListener('click', function () {
      if (!state.favorites.length) return;
      if (root.confirm && !root.confirm('确定清空全部收藏吗？')) return;
      state.favorites = [];
      persist();
      renderFavorites();
      toast('收藏已清空');
    });
    if (els.customChar) els.customChar.addEventListener('input', handleCustomLookup);
    if (els.customTagPicker) els.customTagPicker.addEventListener('click', function (event) {
      var button = event.target.closest('[data-custom-tag]');
      if (!button) return;
      var tag = button.getAttribute('data-custom-tag');
      var index = state.customFormTags.indexOf(tag);
      if (index >= 0) state.customFormTags.splice(index, 1);
      else state.customFormTags.push(tag);
      renderCustomTagPicker();
    });
    if (els.customSaveBtn) els.customSaveBtn.addEventListener('click', saveCustomForm);
    if (els.customResetBtn) els.customResetBtn.addEventListener('click', resetCustomForm);
    if (els.customEnabled) els.customEnabled.addEventListener('change', function () {
      if (!CustomLib) return;
      state.custom = CustomLib.setEnabled(state.custom, els.customEnabled.checked);
      populate();
      renderCustom();
      renderLibrary();
      renderCharGrid();
      toast(state.custom.enabled ? '已启用自定义字库' : '已停用自定义字库');
    });
    if (els.customList) els.customList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-custom-action]');
      if (!button) return;
      var c = button.getAttribute('data-char');
      var action = button.getAttribute('data-custom-action');
      if (action === 'edit') editCustomChar(c);
      else if (action === 'test') testName(state.prefs.surname + c);
      else if (action === 'copy') copyText(c);
      else if (action === 'delete') deleteCustomChar(c);
    });
    if (els.charPoolOnly) els.charPoolOnly.addEventListener('change', function () {
      state.charPoolOnly = !!els.charPoolOnly.checked;
      persist();
      renderCharPool();
      toast(state.charPoolOnly ? '生成将只使用字池里的字' : '已恢复使用全部字库');
    });
    if (els.charPoolClear) els.charPoolClear.addEventListener('click', function () {
      if (!normalizeCharPool(state.charPool).length) return;
      if (root.confirm && !root.confirm('确定清空字池吗？')) return;
      state.charPool = [];
      persist();
      renderCharPool();
      renderCharGrid();
      renderReferenceLibrary();
      toast('字池已清空');
    });
    if (els.charPoolList) els.charPoolList.addEventListener('click', function (event) {
      var openBtn = event.target.closest('[data-pool-open]');
      if (openBtn) {
        openCharDetail(openBtn.getAttribute('data-pool-open'));
        return;
      }
      var removeBtn = event.target.closest('[data-pool-remove]');
      if (removeBtn) removeCharPool(removeBtn.getAttribute('data-pool-remove'));
    });
    if (els.excludedList) els.excludedList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-restore-name]');
      if (button) restoreExcludedName(button.getAttribute('data-restore-name'));
    });
    if (els.exportCustomBtn) els.exportCustomBtn.addEventListener('click', downloadCustomLib);
    if (els.importCustomBtn && els.importCustom) {
      els.importCustomBtn.addEventListener('click', function () { els.importCustom.click(); });
      els.importCustom.addEventListener('change', function () {
        importCustomLib(els.importCustom.files && els.importCustom.files[0]);
        els.importCustom.value = '';
      });
    }
    if (els.aboutBtn) els.aboutBtn.addEventListener('click', showAbout);
    if (els.modalClose) els.modalClose.addEventListener('click', closeModal);
    if (els.modal) {
      els.modal.addEventListener('click', function (event) {
        if (event.target === els.modal) closeModal();
      });
      els.modalBody.addEventListener('click', function (event) {
        var reasonPick = event.target.closest('[data-reason-pick]');
        if (reasonPick) {
          applyFeedbackReason(reasonPick.getAttribute('data-reason-pick'));
          return;
        }
        if (event.target.closest('[data-reason-skip]')) {
          applyFeedbackReason('');
          return;
        }
        var swapPick = event.target.closest('[data-swap-pos]');
        if (swapPick) {
          swapResultChar(swapPick.getAttribute('data-swap-name'), parseInt(swapPick.getAttribute('data-swap-pos'), 10) || 0);
          return;
        }
        var related = event.target.closest('[data-modal-char]');
        if (related) {
          openCharDetail(related.getAttribute('data-modal-char'));
          return;
        }
        var detailButton = event.target.closest('[data-detail-action]');
        if (detailButton) {
          var detailAction = detailButton.getAttribute('data-detail-action');
          var detailName = detailButton.getAttribute('data-name');
          var detailResult = findAnyResult(detailName);
          if (!detailResult) return;
          if (detailAction === 'speak') {
            speakName(detailName);
          } else if (detailAction === 'copy') {
            copyText(buildShareText(detailResult));
          } else if (detailAction === 'test') {
            closeModal();
            testName(detailName);
          } else if (detailAction === 'favorite') {
            state.favorites = toggleFavorite(state.favorites, favoriteFromResult(detailResult));
            persist();
            closeModal();
            renderResults();
            renderTestResult();
            renderFavorites();
            renderIdiomResults();
            renderPoetryResults();
            toast(favoriteOf(detailName) ? '已收藏' : '已取消收藏');
          } else if (detailAction === 'compare') {
            if (!favoriteOf(detailName)) state.favorites = toggleFavorite(state.favorites, favoriteFromResult(detailResult));
            var cp = state.compare.indexOf(detailName);
            if (cp >= 0) state.compare.splice(cp, 1);
            else if (state.compare.length < 4) state.compare.push(detailName);
            else { toast('最多同时对比 4 个'); return; }
            persist();
            closeModal();
            renderResults();
            renderFavorites();
            toast(cp >= 0 ? '已移出对比' : '已加入对比');
          } else if (detailAction === 'like' || detailAction === 'dislike') {
            var detailState = setFeedback(detailName, detailAction, feedbackMetaFromResult(detailResult));
            if (detailState === 'like') {
              if (!favoriteOf(detailName)) state.favorites = toggleFavorite(state.favorites, favoriteFromResult(detailResult));
              var likedDetail = favoriteOf(detailName);
              if (likedDetail) likedDetail.status = 'leaning';
            }
            persist();
            closeModal();
            renderResults();
            renderFavorites();
            renderTestResult();
            renderIdiomResults();
            renderPoetryResults();
            if (detailState === 'dislike') renderDaily();
            renderPreferenceHint();
            toast(detailState === 'like' ? '已标记喜欢' : detailState === 'dislike' ? '已排除，所有页面不再出现，可在“已排除名单”恢复' : '已取消标记');
            if (detailState === 'like' || detailState === 'dislike') openFeedbackReason(detailResult, detailState);
          }
          return;
        }
        var action = event.target.closest('[data-modal-action]');
        if (!action) return;
        var kind = action.getAttribute('data-modal-action');
        var char = action.getAttribute('data-char');
        if (kind === 'copy-char') copyText(char);
        if (kind === 'pool-toggle') {
          toggleCharPool(char);
          openCharDetail(char);
          return;
        }
        if (kind === 'custom-add') {
          closeModal();
          addReferenceToCustom(char);
          return;
        }
        if (kind === 'edit-custom') {
          closeModal();
          editCustomChar(char);
        }
        if (kind === 'test-char') {
          closeModal();
          if (els.testName) els.testName.value = state.prefs.surname + char;
          switchTab('test');
          runTest();
        }
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeModal();
      trapModalFocus(event);
    });
  }

  function cacheElements() {
    [
      'statRow', 'primaryTabs', 'tabs', 'surnameInput', 'surnameNote', 'surnameList', 'surnameProfilePanel', 'genderSeg', 'genderStrict', 'tagPicker', 'structurePicker',
      'posStructureFirst', 'posStructureSecond', 'posStructureThird',
      'styleSelect', 'toneSelect', 'nameLength', 'countSelect', 'strokeMinRange', 'strokeMaxVal', 'strokeRange', 'strokeVal',
      'strokeMinVal', 'minScoreRange', 'minScoreVal', 'maxScoreRange', 'maxScoreVal', 'scoreRangeVal', 'avoidInput', 'mustInput',
      'mustPosition', 'avoidFamous', 'avoidCommon', 'avoidHomophone', 'allowRepeat', 'generateBtn', 'scanBtn', 'lockBar',
      'generateMeta', 'resultsTitle', 'resultsCount', 'resultList', 'decisionToolbar', 'resultFilterBtn', 'openCompareBtn', 'printShortlistBtn', 'freshBatchBtn', 'clearPreferenceBtn', 'preferenceHint', 'randomCharBtn', 'dailyCard',
      'idiomSurname', 'idiomSearch', 'idiomPatterns', 'idiomStructures', 'idiomStructureFirst', 'idiomStructureSecond',
      'idiomStrokeMin', 'idiomStrokeMax', 'idiomStrokeVal', 'idiomStrokeMinVal', 'idiomStrokeMaxVal',
      'idiomAllowSupplement', 'idiomSort', 'idiomBtn', 'idiomMeta', 'idiomCount', 'idiomResults',
      'poetrySurname', 'poetrySearch', 'poetryStructures', 'poetryStructureFirst', 'poetryStructureSecond',
      'poetryStrokeMin', 'poetryStrokeMax', 'poetryStrokeVal', 'poetryStrokeMinVal', 'poetryStrokeMaxVal',
      'poetryAllowSupplement', 'poetrySort', 'poetryBook', 'poetryBtn', 'poetryMeta', 'poetryCount', 'poetryResults',
      'charSearch', 'charGender', 'charTag', 'charStructures', 'charStrokeMin', 'charStrokeMaxVal', 'charStroke', 'charStrokeVal', 'charStrokeMinVal', 'charGrid', 'charMoreBtn',
      'testName', 'testStyle', 'testBtn', 'testResult', 'libraryCount', 'libraryNote',
      'libraryModeCore', 'libraryModeRef', 'refModeCount', 'coreLibrary', 'referenceLibrary',
      'refSearch', 'refLevel', 'refRadical', 'refStatus', 'refStrokeMin', 'refStrokeMax',
      'refCharCount', 'refCharGrid', 'refMoreBtn',
      'librarySearch', 'libraryTag', 'charTable', 'customCount', 'customLookupCount',
      'customEnabled', 'customFormTitle', 'customEditMark', 'customChar', 'customPinyin',
      'customTone', 'customStrokes', 'customGender', 'customStructure', 'customTagPicker',
      'customMeaning', 'customUsage', 'customSaveBtn', 'customResetBtn', 'customFormNote',
      'customLookupNote', 'customList', 'exportCustomBtn', 'importCustomBtn', 'importCustom',
      'famousCount', 'famousSearch', 'famousCat',
      'famousList', 'famousMoreBtn', 'favoriteCount', 'printShortlistBtn2', 'exportFavorites', 'importFavoritesBtn',
      'importFavorites', 'clearFavorites', 'compareBox',
      'favoriteList', 'historyList', 'excludedCount', 'excludedList', 'charPoolCount', 'charPoolOnly', 'charPoolClear', 'charPoolList', 'aboutBtn', 'modal', 'modalBody', 'modalClose', 'toast', 'backToTop'
    ].forEach(function (id) {
      els[id] = document.getElementById(id);
    });
  }

  function boot() {
    if (!E) {
      document.body.innerHTML = '<p style="padding:24px;font-family:sans-serif">字库加载失败，请刷新页面。</p>';
      return;
    }
    E.ensure();
    cacheElements();
    var saved;
    try {
      saved = loadState(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
    } catch (err) {
      saved = loadState({});
    }
    state.prefs = saved.prefs;
    state.favorites = saved.favorites;
    state.history = saved.history;
    state.feedback = saved.feedback || {};
    state.feedbackMeta = saved.feedbackMeta || {};
    state.preference = saved.preference || buildPreferenceProfile(state.feedback, state.feedbackMeta);
    state.seenNames = saved.seenNames || [];
    state.exposure = saved.exposure || {};
    state.charPool = saved.charPool || [];
    state.charPoolOnly = !!saved.charPoolOnly;
    cleanupExcludedFromState();
    if (CustomLib) {
      state.custom = CustomLib.load();
    } else {
      state.custom = { enabled: false, chars: [] };
      ['tab-custom', 'panel-custom'].forEach(function (id) {
        var node = document.getElementById(id);
        if (node) node.hidden = true;
      });
    }
    populate();
    applyPrefsToForm();
    renderPreferenceHint();
    bindEvents();
    updateBackToTop();
    switchTab('generate');
    renderDaily();
    renderTestResult();
    renderFavorites();
    renderLibrary();
    renderCharGrid();
    renderCharPool();
    renderIdiomPatterns();
    renderIdiomMeta();
    renderIdiomResults();
    renderPoetryMeta();
    renderPoetryResults();
    if (CustomLib) {
      resetCustomForm();
      renderCustom();
    }
    if (navigator.serviceWorker) {
      var swReloading = false;
      var hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!hadController || swReloading) return;
        swReloading = true;
        root.location.reload();
      });
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
  }

  root.__naming = {
    TABS: TABS.slice(),
    TASTE_TAGS: TASTE_TAGS.slice(),
    defaultPrefs: defaultPrefs,
    normalizePrefs: normalizePrefs,
    normalizeFeedbackMeta: normalizeFeedbackMeta,
    normalizeSeenNames: normalizeSeenNames,
    normalizeExposureState: normalizeExposureState,
    buildPreferenceProfile: buildPreferenceProfile,
    normalizeFavorite: normalizeFavorite,
    normalizeFavorites: normalizeFavorites,
    normalizeHistory: normalizeHistory,
    normalizeCharPool: normalizeCharPool,
    isDislikedName: isDislikedName,
    dislikedNames: dislikedNames,
    activeCharPool: activeCharPool,
    loadState: loadState,
    favoriteFromResult: favoriteFromResult,
    toggleFavorite: toggleFavorite,
    addHistory: addHistory,
    buildShareText: buildShareText,
    searchChars: searchChars,
    gradeClass: gradeClass,
    state: state
  };

  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
