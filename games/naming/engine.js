/*
 * 字斟名酌 · 评分与起名引擎
 * 无第三方依赖，浏览器与 Node 自检共用。
 */
(function (root) {
  'use strict';

  var TONE_TEXT = { 1: '阴平', 2: '阳平', 3: '上声', 4: '去声' };
  var TONE_MARK = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ' };
  var SCORE_WEIGHTS = {
    multi: { sound: 0.22, meaning: 0.22, shape: 0.12, unique: 0.18, pair: 0.26 },
    single: { sound: 0.30, meaning: 0.34, shape: 0.20, unique: 0.16 }
  };

  function getScoreWeights() {
    return {
      multi: Object.assign({}, SCORE_WEIGHTS.multi),
      single: Object.assign({}, SCORE_WEIGHTS.single)
    };
  }

  function weightedScore(dims, pair, length) {
    var weights = length >= 2 ? SCORE_WEIGHTS.multi : SCORE_WEIGHTS.single;
    var total = dims.sound * weights.sound + dims.meaning * weights.meaning +
      dims.shape * weights.shape + dims.unique * weights.unique;
    if (length >= 2) total += (pair && typeof pair.score === 'number' ? pair.score : 0) * weights.pair;
    return Math.round(total);
  }
  var HOT = new Set(['梓', '涵', '轩', '萱', '怡', '诺', '一', '子', '浩', '宇', '欣', '雨', '诗', '梦', '琪', '悦', '佳', '嘉', '瑞', '泽', '博', '文', '昊', '睿', '彤', '妍', '依', '宸', '沐', '辰', '语', '桐', '然', '安', '宁', '可', '心', '乐', '童', '瑶', '艺', '思', '芷', '汐', '奕', '芮', '茗', '珞', '婉', '玥', '珩', '煜', '若', '柔']);
  var EXTRA_DEFS = [
    '疏|左右|n|4|山水,自然,文采|疏朗清逸，取疏淡开阔之意。',
    '微|左右|n|4|温柔,文采,自然|细微见著，取温婉含蓄之意。',
    '景|上下|n|5|山水,光明,希望|风物清嘉，取景行光明之意。',
    '南|上下|n|4|山水,自然,希望|南风暖物，取向阳生长之意。',
    '晚|左右|f|4|时光,温柔,自然|晚晴映照，取从容温婉之意。',
    '渡|左右|n|4|山水,志向,自由|渡水行远，取从容进取之意。',
    '梧|左右|n|5|草木,自然,文采|梧桐清雅，取高洁舒展之意。',
    '荷|上下|f|5|草木,美好,纯真|荷风清露，取清雅纯净之意。',
    '画|半包围|n|5|文采,美好,山水|画意诗情，取才思灵动之意。',
    '棋|左右|n|4|文采,智慧|棋局从容，取沉静明理之意。',
    '水|独体|n|3|山水,自然,温柔|上善若水，取澄澈包容之意。',
    '石|半包围|n|3|山水,坚韧,自然|磐石清坚，取沉稳坚毅之意。',
    '谷|上下|n|4|山水,自然,包容|空谷幽兰，取虚怀包容之意。',
    '雾|上下|n|4|山水,温柔,自然|山雾轻笼，取朦胧含蓄之意。',
    '霜|上下|f|4|自然,坚韧,纯真|霜华清冽，取坚韧纯净之意。',
    '夕|独体|f|3|时光,温柔,自然|夕照柔和，取从容温婉之意。',
    '暮|上下|f|4|时光,山水,自然|暮色悠然，取沉静温润之意。',
    '夜|上下|n|4|时光,星辰,自然|夜色澄明，取宁静深远之意。',
    '浦|左右|n|4|山水,自然|浦溆含烟，取清远灵动之意。',
    '桥|左右|n|5|山水,志向,美好|长桥卧波，取通达开阔之意。',
    '烟|左右|f|4|山水,自然,温柔|烟雨空蒙，取清柔灵动之意。',
    '檐|左右|n|4|山水,时光,自然|飞檐映月，取娴雅安定之意。',
    '窗|上下|n|3|时光,自然,文采|窗含远岫，取明净开阔之意。',
    '灯|左右|n|4|光明,希望,时光|灯火可亲，取温暖希望之意。',
    '烛|左右|n|4|光明,希望,时光|烛照幽微，取明澈坚定之意。',
    '苔|上下|n|3|草木,山水,自然|苔痕上阶，取幽静生机之意。',
    '影|左右|n|4|山水,温柔,时光|疏影横斜，取含蓄灵动之意。',
    '归|左右|n|4|安宁,自由,自然|归真返璞，取安宁自在之意。',
    '深|左右|n|4|山水,智慧,包容|深水静流，取沉静包容之意。',
    '幽|半包围|n|4|山水,安宁,文采|幽兰空谷，取清静雅致之意。',
    '闲|半包围|n|4|安宁,自由,时光|闲云野鹤，取从容自在之意。',
    '淡|左右|n|4|安宁,纯真,山水|淡泊明志，取清和宁静之意。',
    '泊|左右|n|4|安宁,山水,自由|泊舟烟渚，取安定自在之意。',
    '空|上下|n|4|包容,智慧,山水|空明澄澈，取虚怀明理之意。',
    '致|左右|n|4|志向,文采,美好|格物致远，取专注从容之意。',
    '草|上下|n|4|草木,自然|草色新雨，取自然生机之意。',
    '木|独体|n|3|草木,自然|嘉木成荫，取质朴生长之意。',
    '叶|左右|f|4|草木,自然,美好|叶叶清风，取清新柔美之意。',
    '枝|左右|f|3|草木,自然|琼枝玉树，取灵动清雅之意。',
    '塘|左右|n|3|山水,自然|荷塘清浅，取宁静明净之意。',
    '轻|左右|f|4|温柔,自由,美好|云淡风轻，取轻盈自在之意。',
    '细|左右|f|4|温柔,自然,时光|和风细雨，取细腻温润之意。',
    '照|上下|n|4|光明,希望,山水|清光照影，取明亮温暖之意。',
    '沧|左右|n|4|山水,包容,时光|沧海辽阔，取开阔深远之意。',
    '桑|上下|n|4|草木,时光,自然|桑梓田园，取质朴长久之意。',
    '田|独体|n|4|自然,安宁,草木|田园清旷，取质朴安然之意。',
    '乡|独体|n|4|自然,安宁,希望|乡土清宁，取温暖归属之意。',
    '城|左右|n|4|山水,志向,坚韧|城阙山河，取开阔坚定之意。',
    '友|半包围|n|4|美好,包容,快乐|友直友谅，取真诚和乐之意。',
    '朋|左右|n|4|美好,快乐,包容|朋辈相携，取开朗和睦之意。',
    '高|上下|n|4|志向,光明,坚韧|高远明净，取志向开阔之意。',
    '锦|左右|f|5|美好,文采,光明|锦绣华年，取明丽丰盈之意。',
    '华|上下|n|5|美好,文采,光明|华采照人，取丰美明澈之意。',
    '绮|左右|f|5|美好,文采,温柔|绮霞清映，取明丽柔美之意。',
    '绯|左右|f|4|美好,温柔,文采|绯烟轻染，取温柔明丽之意。',
    '霓|上下|f|5|星辰,山水,美好|霓光映月，取瑰丽清朗之意。',
    '霁|上下|n|5|山水,光明,希望|雪霁天青，取明朗开阔之意。',
    '霖|上下|n|5|山水,福泽,自然|甘霖润物，取温润泽远之意。',
    '霏|上下|f|4|山水,温柔,自然|烟霏云敛，取轻柔朦胧之意。',
    '雯|上下|f|5|星辰,文采,美好|云章成雯，取文采清丽之意。',
    '峦|上下|n|4|山水,坚韧|层峦叠翠，取开阔沉稳之意。',
    '岫|左右|n|4|山水,自然,安宁|云岫出山，取清远幽静之意。',
    '杉|左右|n|4|草木,自然|杉风清朗，取挺拔自然之意。',
    '柳|左右|f|4|草木,温柔,自然|柳色依依，取温柔灵动之意。',
    '槐|左右|n|4|草木,自然,坚韧|槐荫清夏，取安然坚韧之意。',
    '芙|上下|f|5|草木,美好,温柔|清水芙蓉，取天然明净之意。',
    '蕖|上下|f|4|草木,美好,纯真|荷蕖清影，取清雅纯真之意。',
    '菱|上下|f|4|草木,山水,纯真|菱歌清越，取灵动纯净之意。',
    '萍|上下|f|4|草木,山水,自然|萍水清圆，取从容自在之意。',
    '薇|上下|f|5|草木,美好,坚韧|紫薇映日，取温柔坚韧之意。',
    '蕾|上下|f|4|草木,希望,美好|含苞待放，取希望生机之意。',
    '桃|左右|f|4|草木,美好,纯真|桃夭春色，取明媚纯真之意。',
    '杏|上下|f|3|草木,美好,纯真|杏雨江南，取清甜温润之意。',
    '梨|上下|f|4|草木,纯真,美好|梨花如雪，取清雅纯净之意。',
    '橘|左右|n|4|草木,美好,光明|橘绿橙黄，取明朗丰盈之意。',
    '橙|左右|n|4|草木,光明,美好|橙霞暖照，取明亮温暖之意。',
    '柚|左右|n|4|草木,自然,美好|柚香清远，取自然清甜之意。',
    '稻|左右|n|4|草木,自然,福泽|稻浪千重，取丰实安稳之意。',
    '麦|上下|n|4|草木,自然,希望|麦浪青青，取生长希望之意。',
    '涟|左右|f|4|山水,温柔,美好|清涟微漾，取温柔灵动之意。',
    '漪|左右|f|4|山水,温柔,文采|涟漪成纹，取含蓄灵动之意。',
    '根|左右|n|4|草木,坚韧,自然|根深叶茂，取踏实坚韧之意。',
    '芬|上下|f|4|草木,美好,温柔|芬芳清远，取温柔美好之意。',
    '馥|左右|f|4|草木,美好,文采|馥郁清芬，取丰美文雅之意。',
    '笔|上下|n|3|文采,志向,智慧|笔落清风，取才思敏捷之意。',
    '卷|上下|n|4|文采,时光,智慧|开卷有益，取好学明理之意。',
    '笺|上下|f|4|文采,美好,时光|彩笺尺素，取细腻文雅之意。',
    '赋|左右|n|4|文采,志向,智慧|登高赋诗，取才情开阔之意。',
    '词|左右|n|4|文采,声音,温柔|清词丽句，取文雅细腻之意。',
    '曲|独体|n|3|声音,文采,温柔|曲水流觞，取雅致和畅之意。',
    '适|半包围|n|4|安宁,自由,包容|安适自在，取从容豁达之意。',
    '识|左右|n|4|智慧,文采|见多识广，取明达通透之意。',
    '采|上下|n|4|文采,美好,自由|采菊东篱，取自然闲适之意。',
    '璐|左右|f|5|美玉,美好,品德|美玉流光，取温润明洁之意。',
    '钰|左右|f|5|美玉,美好,品德|珍钰含辉，取珍贵坚定之意。',
    '铮|左右|m|4|坚韧,声音,光明|铁骨铮铮，取刚正清亮之意。',
    '铎|左右|m|4|声音,品德,志向|木铎金声，取明理担当之意。',
    '铃|左右|f|4|声音,美好,快乐|清铃摇风，取清脆灵动之意。',
    '愉|左右|n|4|快乐,安宁,温柔|和愉安适，取舒朗喜乐之意。',
    '辞|左右|n|5|文采,智慧,志向|辞章清雅，取文思与风骨兼备之意。',
    '听|左右|n|4|声音,山水,安宁|听泉松风，取静心体察之意。',
    '观|左右|n|4|山水,智慧,包容|观澜知远，取开阔明理之意。',
    '流|左右|n|4|山水,自由,时光|清流不息，取灵动悠远之意。',
    '白|独体|n|4|纯真,光明,山水|月白风清，取纯净明朗之意。',
    '和|左右|n|5|山水,安宁,包容|和风清穆，取温润平和之意。'
  ];
  var LIT_CHARS = '清风月明星辰云雪山川江湖海溪泉林森桐楠松竹梅兰莲芷秋春夏冬晨旭阳晴诗书琴韵墨砚楚黎韶蕴瑾瑞玉琼淑雅逸悠然静恬初素真若望希梦远知思哲睿语婉娴妍悦欣灵淇澜岚菡萱泓疏微景南晚渡梧荷画桥烟檐灯烛苔影归深幽闲淡泊空致草叶轻细照沧桑乡锦华绮绯霓霁霖霏雯峦岫柳芙蕖菱萍薇蕾桃梨涟漪芬馥笔卷笺赋词曲采璐钰铃愉辞听观流白和霜雾夕暮夜浦';
  var PLAIN_CHARS = '德信志康泰永吉庆君良幸贤昌凯勇辉彬斌祥磊坚崇诚善平国建军强伟荣富贵福顺兴隆盛才财运发达旺鑫';
  var BUILTIN_AVOID_MULTI = '行乐重长朝和柏澄蔚遂';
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
  var SEMANTIC_CLUSTERS = {
    安宁: 'mood', 温柔: 'mood', 纯真: 'mood', 快乐: 'mood', 自由: 'mood', 希望: 'mood', 时光: 'mood', 包容: 'mood',
    品德: 'virtue', 志向: 'virtue', 坚韧: 'virtue', 健康: 'virtue', 福泽: 'virtue',
    智慧: 'arts', 文采: 'arts', 声音: 'arts', 美好: 'arts', 美玉: 'arts', 光明: 'arts',
    草木: 'nature', 山水: 'nature', 自然: 'nature', 星辰: 'nature'
  };
  var RHYME_GROUP = {
    a: 'a', ia: 'a', ua: 'a', o: 'o', uo: 'o', e: 'e', ie: 'e', ve: 'e',
    ai: 'ai', uai: 'ai', ei: 'ei', ui: 'ei', ao: 'ao', iao: 'ao', ou: 'ou', iu: 'ou',
    an: 'an', ian: 'an', uan: 'an', van: 'an', en: 'en', in: 'en', un: 'en', vn: 'en',
    ang: 'ang', iang: 'ang', uang: 'ang', eng: 'eng', ing: 'eng', ong: 'ong', iong: 'ong',
    i: 'i', ii: 'ii', u: 'u', v: 'v', er: 'er'
  };
  var NEAR_INITIALS = { zh: 'z', z: 'zh', ch: 'c', c: 'ch', sh: 's', s: 'sh', n: 'l', l: 'n', f: 'h', h: 'f' };
  var NEAR_RHYMES = { en: 'eng', eng: 'en' };
  var DEFAULT_IDIOM_PATTERNS = [
    { key: 'first2', label: '首两字', indices: [0, 1], example: '春暖' },
    { key: 'last2', label: '末两字', indices: [2, 3], example: '花开' },
    { key: 'first3', label: '首三字', indices: [0, 2], example: '春花' },
    { key: 'second4', label: '二四字', indices: [1, 3], example: '暖开' },
    { key: 'firstLast', label: '首尾字', indices: [0, 3], example: '春开' },
    { key: 'middle2', label: '中两字', indices: [1, 2], example: '暖花' }
  ];
  var DEFAULT_IDIOM_PATTERN_ORDER = [0, 1, 2, 3, 4];
  var IDIOM_PATTERN_WEIGHT = [4, 4, 2, 2, 1, 0];
  var STRUCTURES = ['上下', '左右', '独体', '半包围', '品字'];

  var DATA = null;
  var CHAR_MAP = null;
  var EXTRA_CHARS = [];
  var REFERENCE_CHARS = [];
  var POOL_CHARS = [];
  var LIT_SET = null;
  var PLAIN_SET = null;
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
  var GOOD_GIVEN = null;
  var GOOD_PAIRS = null;
  var SURNAME_PROFILE_MAP = null;
  var SYLLABLE_CACHE = null;
  var PAIR_POSITIVE = null;
  var PAIR_AVOID = null;
  var PAIR_INDEX = null;
  var PAIR_MATRIX = null;
  var PAIR_READY = false;
  var IDIOM_DATA = null;
  var IDIOM_READY = false;
  var IDIOM_META = null;
  var IDIOM_ITEMS = [];
  var IDIOM_PAIRS = [];
  var IDIOM_PAIR_MAP = new Map();
  var IDIOM_PATTERNS = DEFAULT_IDIOM_PATTERNS.slice();
  var POETRY_DATA = null;
  var POETRY_READY = false;
  var POETRY_META = null;
  var POETRY_BOOKS = [];
  var POETRY_WORKS = [];
  var POETRY_LINES = [];
  var POETRY_PAIRS = [];
  var POETRY_PAIR_MAP = new Map();
  var SCORE_IDIOM_PAIR_PATTERNS = new Map();
  var SCORE_POETRY_PAIRS = new Set();
  var SCORE_CORPUS_READY = false;
  var SCORE_CORPUS_META = null;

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
    if (fin === 'i' && ['z', 'c', 's', 'zh', 'ch', 'sh', 'r'].indexOf(ini) >= 0) fin = 'ii';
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
    if (fin === 'ii') return '开口呼';
    if (fin.charAt(0) === 'v' || fin === 'iong') return '撮口呼';
    if (fin.charAt(0) === 'i') return '齐齿呼';
    if (fin.charAt(0) === 'u' || fin === 'ong') return '合口呼';
    return '开口呼';
  }

  function rhymeGroup(fin) {
    if (!fin) return '';
    return RHYME_GROUP[fin] || fin;
  }

  function nearInitial(a, b) {
    return !!(a && b && a !== b && NEAR_INITIALS[a] === b);
  }

  function nearRhyme(a, b) {
    if (!a || !b || a === b) return false;
    var ga = rhymeGroup(a);
    var gb = rhymeGroup(b);
    return NEAR_RHYMES[ga] === gb || NEAR_RHYMES[gb] === ga;
  }

  function tagClusters(tags) {
    var result = new Set();
    (tags || []).forEach(function (tag) {
      if (SEMANTIC_CLUSTERS[tag]) result.add(SEMANTIC_CLUSTERS[tag]);
    });
    return result;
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


  function pairFitAdjust(value, a, b, classic) {
    var key = a.c + b.c;
    var hotCount = (HOT.has(a.c) ? 1 : 0) + (HOT.has(b.c) ? 1 : 0);
    var plainCount = PLAIN_SET ? ((PLAIN_SET.has(a.c) ? 1 : 0) + (PLAIN_SET.has(b.c) ? 1 : 0)) : 0;
    var common = !!(COMMON_GIVEN && COMMON_GIVEN.has(key));
    var adjusted = value;
    if (classic) {
      if (common) adjusted -= 6;
      if (hotCount >= 2) adjusted -= 8;
      else if (hotCount === 1) adjusted -= 3;
      if (plainCount >= 2) adjusted -= 6;
      else if (plainCount === 1) adjusted -= 2;
    } else {
      if (common) adjusted -= 4;
      if (hotCount >= 2) adjusted -= 6;
      else if (hotCount === 1) adjusted -= 2;
      if (plainCount >= 2) adjusted -= 4;
      else if (plainCount === 1) adjusted -= 2;
    }
    return clamp(Math.round(adjusted), 0, 88);
  }

  function classicPairScore(a, b) {
    return pairFitAdjust(88, a, b, true);
  }

  function pairMatrixValue(a, b, positive, avoidLevel) {
    if (avoidLevel) return avoidLevel;
    var ta = a.tags || [];
    var tb = b.tags || [];
    var value;
    if (!ta.length || !tb.length) {
      value = positive ? 88 : 60;
    } else {
      var shared = 0;
      for (var i = 0; i < ta.length; i += 1) {
        if (tb.indexOf(ta[i]) >= 0) shared += 1;
      }
      var ca = tagClusters(ta);
      var cb = tagClusters(tb);
      var compatible = false;
      ca.forEach(function (cluster) { if (cb.has(cluster)) compatible = true; });
      if (shared >= 2) value = 70;
      else if (shared === 1) value = 66;
      else value = compatible ? 62 : 58;
      var litA = LIT_SET && LIT_SET.has(a.c);
      var litB = LIT_SET && LIT_SET.has(b.c);
      if (litA && litB) value += 2;
      if (shared && shared === ta.length && shared === tb.length) value -= 5;
      value = clamp(Math.round(value), 0, 88);
    }
    if (positive) return classicPairScore(a, b);
    if (positive === false) return pairFitAdjust(Math.min(82, value + 4), a, b, false);
    return pairFitAdjust(value, a, b, false);
  }

  function ensurePairData() {
    if (PAIR_READY) return;
    ensure();
    PAIR_POSITIVE = new Map();
    PAIR_AVOID = new Map();
    (DATA.goodGiven || []).forEach(function (name) {
      var chars = Array.from(String(name || ''));
      if (chars.length === 2) PAIR_POSITIVE.set(chars[0] + chars[1], { name: name });
    });
    (DATA.badGiven || []).forEach(function (item) {
      if (!item) return;
      var name = typeof item === 'string' ? item : String(item.name || '');
      var chars = Array.from(name);
      if (chars.length !== 2) return;
      PAIR_AVOID.set(chars[0] + chars[1], {
        name: name,
        level: item && item.level === 'bad' ? 'bad' : 'warn',
        reason: (item && item.reason) || '搭配风险',
        note: (item && item.note) || ''
      });
    });
    PAIR_INDEX = new Map();
    var pool = POOL_CHARS;
    var count = pool.length;
    for (var i = 0; i < count; i += 1) {
      PAIR_INDEX.set(pool[i].c, i);
    }
    PAIR_MATRIX = new Int16Array(count * count);
    PAIR_MATRIX.fill(-1);

    var tagBits = new Map();
    for (var ti = 0; ti < TAGS.length; ti += 1) tagBits.set(TAGS[ti], 1 << ti);
    var clusterBits = new Map();
    var tagMask = new Int32Array(count);
    var tagCount = new Uint16Array(count);
    var clusterMask = new Int32Array(count);
    var litFlags = new Uint8Array(count);
    var hotFlags = new Uint8Array(count);
    var plainFlags = new Uint8Array(count);
    for (var ci = 0; ci < count; ci += 1) {
      var item = pool[ci];
      var tags = item.tags || [];
      var mask = 0;
      for (var tj = 0; tj < tags.length; tj += 1) {
        var bit = tagBits.get(tags[tj]);
        if (bit) mask |= bit;
        var cluster = SEMANTIC_CLUSTERS[tags[tj]];
        if (cluster) {
          var cbit = clusterBits.get(cluster);
          if (!cbit) {
            cbit = 1 << clusterBits.size;
            clusterBits.set(cluster, cbit);
          }
          clusterMask[ci] |= cbit;
        }
      }
      tagMask[ci] = mask;
      tagCount[ci] = tags.length;
      litFlags[ci] = LIT_SET && LIT_SET.has(item.c) ? 1 : 0;
      hotFlags[ci] = HOT.has(item.c) ? 1 : 0;
      plainFlags[ci] = PLAIN_SET && PLAIN_SET.has(item.c) ? 1 : 0;
    }

    var positiveCodes = new Map();
    (DATA.goodGiven || []).forEach(function (name) {
      var chars = Array.from(String(name || ''));
      if (chars.length !== 2) return;
      var ai = PAIR_INDEX.get(chars[0]);
      var bi = PAIR_INDEX.get(chars[1]);
      if (ai !== undefined && bi !== undefined) positiveCodes.set(ai * count + bi, 1);
    });
    var avoidCodes = new Map();
    (DATA.badGiven || []).forEach(function (item) {
      if (!item) return;
      var name = typeof item === 'string' ? item : String(item.name || '');
      var chars = Array.from(name);
      if (chars.length !== 2) return;
      var ai = PAIR_INDEX.get(chars[0]);
      var bi = PAIR_INDEX.get(chars[1]);
      if (ai !== undefined && bi !== undefined) {
        avoidCodes.set(ai * count + bi, item && item.level === 'bad' ? 18 : 54);
      }
    });

    for (var ai = 0; ai < count; ai += 1) {
      var ta = tagMask[ai];
      var ca = clusterMask[ai];
      var la = tagCount[ai];
      for (var bi = 0; bi < count; bi += 1) {
        var code = ai * count + bi;
        var avoidValue = avoidCodes.get(code);
        var value;
        if (avoidValue !== undefined) value = avoidValue;
        else {
          if (!la || !tagCount[bi]) {
            value = 60;
          } else {
            var sharedMask = ta & tagMask[bi];
            var shared = 0;
            var tempMask = sharedMask;
            while (tempMask) {
              shared += 1;
              tempMask &= tempMask - 1;
            }
            if (shared >= 2) value = 70;
            else if (shared === 1) value = 66;
            else if (ca & clusterMask[bi]) value = 62;
            else value = 58;
            if (litFlags[ai] && litFlags[bi]) value += 2;
            if (shared && shared === la && shared === tagCount[bi]) value -= 5;
            value = clamp(Math.round(value), 0, 88);
          }
          if (positiveCodes.has(code)) value = classicPairScore(pool[ai], pool[bi]);
          else if (positiveCodes.has(bi * count + ai)) value = pairFitAdjust(Math.min(82, value + 4), pool[ai], pool[bi], false);
          else value = pairFitAdjust(value, pool[ai], pool[bi], false);
        }
        PAIR_MATRIX[code] = value;
      }
    }
    PAIR_READY = true;
  }

  function pairScoreOnly(a, b) {
    if (!a || !b) return 60;
    ensurePairData();
    var key = a.c + b.c;
    var avoid = PAIR_AVOID.get(key);
    if (avoid) return avoid.level === 'bad' ? 18 : 54;
    if (PAIR_POSITIVE.has(key)) return pairMatrixValue(a, b, true, 0);
    if (PAIR_POSITIVE.has(b.c + a.c)) return pairMatrixValue(a, b, false, 0);
    return pairMatrixValue(a, b, null, 0);
  }

  function normalizeIdiomPatterns(rawPatterns) {
    var list = Array.isArray(rawPatterns) && rawPatterns.length ? rawPatterns : DEFAULT_IDIOM_PATTERNS;
    return list.map(function (item, index) {
      var fallback = DEFAULT_IDIOM_PATTERNS[index] || DEFAULT_IDIOM_PATTERNS[0];
      var indices = item && Array.isArray(item.indices) ? item.indices : fallback.indices;
      var i = parseInt(indices[0], 10);
      var j = parseInt(indices[1], 10);
      if (!(i >= 0 && i < 4)) i = fallback.indices[0];
      if (!(j >= 0 && j < 4)) j = fallback.indices[1];
      return {
        key: String((item && item.key) || fallback.key),
        label: String((item && item.label) || fallback.label),
        indices: [i, j],
        example: String((item && item.example) || fallback.example)
      };
    });
  }

  function idiomPublic(entry) {
    if (!entry || !entry.idiom) return null;
    return {
      word: entry.idiom.w,
      pinyin: entry.idiom.p,
      explanation: entry.idiom.e,
      pattern: entry.pattern,
      patternLabel: entry.patternLabel
    };
  }

  function setIdiomData(raw) {
    IDIOM_DATA = raw || null;
    IDIOM_READY = !!raw;
    IDIOM_META = null;
    IDIOM_ITEMS = [];
    IDIOM_PAIRS = [];
    IDIOM_PAIR_MAP = new Map();
    IDIOM_PATTERNS = normalizeIdiomPatterns(raw && raw.patterns);
    if (!raw || typeof raw !== 'object') return getIdiomStats();
    var idiomsRaw = Array.isArray(raw.idioms) ? raw.idioms : [];
    idiomsRaw.forEach(function (item) {
      var word, pinyin, explanation;
      if (Array.isArray(item)) {
        word = String(item[0] || '').trim();
        pinyin = String(item[1] || '').trim();
        explanation = String(item[2] || '').trim();
      } else if (item && typeof item === 'object') {
        word = String(item.w || item.word || '').trim();
        pinyin = String(item.p || item.pinyin || '').trim();
        explanation = String(item.e || item.explanation || '').trim();
      } else {
        return;
      }
      if (!word) return;
      var chars = Array.from(word);
      var readings = null;
      if (pinyin && chars.length) {
        var tokens = pinyin.split(/\s+/);
        if (tokens.length === chars.length) {
          var parsedList = tokens.map(function (token) {
            var parsed = parsePinyin(token);
            return { p: token, py: parsed.py, t: parsed.tone };
          });
          if (parsedList.every(function (reading) { return reading.py && reading.t >= 1 && reading.t <= 4; })) {
            readings = parsedList;
          }
        }
      }
      IDIOM_ITEMS.push({ w: word, p: pinyin, e: explanation, chars: chars, readings: readings });
    });
    var pairsText = typeof raw.pairs === 'string' ? raw.pairs : '';
    if (pairsText) {
      pairsText.split('|').forEach(function (part) {
        if (!part) return;
        var fields = part.split(':');
        if (fields.length < 3) return;
        var pairChars = Array.from(fields[0]);
        if (pairChars.length !== 2) return;
        var idx = parseInt(fields[1], 10);
        var pattern = parseInt(fields[2], 10);
        var idiom = IDIOM_ITEMS[idx];
        var patternInfo = IDIOM_PATTERNS[pattern];
        if (!idiom || !patternInfo) return;
        var entry = {
          pair: pairChars[0] + pairChars[1],
          a: pairChars[0],
          b: pairChars[1],
          idiomIdx: idx,
          idiom: idiom,
          pattern: pattern,
          patternLabel: patternInfo.label
        };
        IDIOM_PAIRS.push(entry);
        IDIOM_PAIR_MAP.set(entry.pair, entry);
      });
    }
    IDIOM_META = {
      loaded: true,
      version: String(raw.version || ''),
      idiomCount: IDIOM_ITEMS.length,
      pairCount: IDIOM_PAIRS.length,
      source: raw.source || null,
      patterns: IDIOM_PATTERNS.slice()
    };
    return getIdiomStats();
  }

  function getIdiomStats() {
    if (!IDIOM_META) {
      var raw = root.NAMING_IDIOM_DATA || (root.NAMING_DATA && root.NAMING_DATA.idiomGiven) ||
        (root.window && (root.window.NAMING_IDIOM_DATA || (root.window.NAMING_DATA && root.window.NAMING_DATA.idiomGiven)));
      return {
        loaded: false,
        available: !!raw,
        version: '',
        idiomCount: 0,
        pairCount: 0,
        source: null,
        patterns: normalizeIdiomPatterns(null)
      };
    }
    var meta = Object.assign({}, IDIOM_META, { available: true });
    meta.patterns = IDIOM_META.patterns.slice();
    return meta;
  }

  function getIdiomPatterns() {
    return (IDIOM_META ? IDIOM_META.patterns : normalizeIdiomPatterns(null)).map(function (item) {
      return { key: item.key, label: item.label, indices: item.indices.slice(), example: item.example };
    });
  }

  function ensureIdioms() {
    if (IDIOM_READY) return true;
    var raw = root.NAMING_IDIOM_DATA || (root.window && root.window.NAMING_IDIOM_DATA);
    if (!raw) {
      var data = root.NAMING_DATA || (root.window && root.window.NAMING_DATA);
      if (data && data.idiomGiven) raw = data.idiomGiven;
    }
    if (!raw) return false;
    setIdiomData(raw);
    return true;
  }

  function idiomEntryForPairKey(key) {
    if (!IDIOM_READY) {
      var hasData = root.NAMING_IDIOM_DATA || root.NAMING_DATA ||
        (root.window && (root.window.NAMING_IDIOM_DATA || root.window.NAMING_DATA));
      if (!hasData) return null;
      try {
        if (!ensureIdioms()) return null;
      } catch (err) {
        return null;
      }
    }
    return IDIOM_PAIR_MAP.get(key) || null;
  }

  function findIdiomForPair(pairOrChars, options) {
    var chars;
    if (Array.isArray(pairOrChars)) {
      chars = pairOrChars.map(function (item) { return typeof item === 'string' ? item : (item && item.c) || ''; });
    } else {
      chars = Array.from(String(pairOrChars || ''));
    }
    if (chars.length !== 2 || !chars[0] || !chars[1]) return null;
    var key = chars[0] + chars[1];
    var entry = idiomEntryForPairKey(key);
    if (!entry) return null;
    if (options && Array.isArray(options.patterns)) {
      var allowed = options.patterns.map(function (item) { return parseInt(item, 10); });
      if (allowed.indexOf(entry.pattern) < 0) return null;
    }
    var info = idiomPublic(entry);
    info.pair = entry.pair;
    return info;
  }

  function idiomCharsWithReadings(entry, chars) {
    var idiom = entry && entry.idiom;
    if (!idiom || !idiom.readings || idiom.readings.length !== chars.length) return chars;
    return chars.map(function (char, index) {
      var reading = idiom.readings[index];
      if (!reading || !char || !char.readings || !char.readings.length) return char;
      for (var i = 0; i < char.readings.length; i += 1) {
        var item = char.readings[i];
        if (item.py === reading.py && item.t === reading.t) return applyReading(char, i);
      }
      return char;
    });
  }

  function idiomQuickScore(entry, chars, query) {
    var a = chars[0];
    var b = chars[1];
    var score = 60 + (IDIOM_PATTERN_WEIGHT[entry.pattern] || 0) * 2;
    if (query && entry.pair === query) score += 500;
    chars.forEach(function (char) {
      if (char.unknown) score -= 15;
      else if (char.supplement) score -= 9;
      else score += ((typeof char.sc === 'number' ? char.sc : 3) - 3) * 5;
      if (char.custom) score -= 2;
    });
    if (a.c === b.c) score -= 6;
    if (a.t && b.t) {
      if (a.t === b.t) score -= 4;
      else score += 2;
      if (a.t === 3 && b.t === 3) score -= 4;
      if (b.t === 3) score -= 5;
      else if (b.t === 2 || b.t === 4) score += 3;
      else if (b.t === 1) score += 1;
      var aLevel = a.t <= 2;
      var bLevel = b.t <= 2;
      if (aLevel !== bLevel) score += 4;
      else score -= 3;
    }
    if (a.s > 0 && b.s > 0) {
      var diff = Math.abs(a.s - b.s);
      if (diff >= 10) score -= Math.min(8, (diff - 9) * 2);
      else if (diff >= 3 && diff <= 7) score += 2;
      if (a.st !== '未知' && b.st !== '未知' && a.st !== b.st) score += 2;
    }
    var shared = 0;
    var ta = a.tags || [];
    var tb = b.tags || [];
    for (var i = 0; i < ta.length; i += 1) {
      if (tb.indexOf(ta[i]) >= 0) shared += 1;
    }
    if (shared >= 2) score += 8;
    else if (shared === 1) score += 4;
    if (HOT.has(a.c)) score -= 3;
    if (HOT.has(b.c)) score -= 3;
    return score;
  }

  function idiomPatternRank(pattern) {
    var order = [2, 3, 0, 1, 4, 5];
    var pos = order.indexOf(Number(pattern));
    return pos < 0 ? 0 : 6 - pos;
  }

  function idiomRandomKey(entry, seed) {
    var text = String(seed || '') + '|' + entry.pair + '|' + entry.pattern;
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function idiomCandidates(options) {
    ensure();
    var patterns = getIdiomPatterns();
    if (!ensureIdioms()) {
      return {
        loaded: false,
        available: false,
        source: null,
        patterns: patterns,
        candidates: [],
        total: 0,
        scanned: 0,
        matched: 0
      };
    }
    patterns = getIdiomPatterns();
    var rawOpts = Object.assign({}, options || {});
    var sortBy = String(rawOpts.sort || 'score').toLowerCase();
    if (['score', 'sound', 'meaning', 'pattern', 'random'].indexOf(sortBy) < 0) sortBy = 'score';
    var randomSeed = rawOpts.seed !== undefined && rawOpts.seed !== null ? String(rawOpts.seed) : 'naming';
    var requestedPatterns = Array.isArray(rawOpts.patterns) ? rawOpts.patterns : DEFAULT_IDIOM_PATTERN_ORDER;
    var patternSet = new Set();
    requestedPatterns.forEach(function (value) {
      var index = parseInt(value, 10);
      if (index >= 0 && index < patterns.length) patternSet.add(index);
    });
    if (!patternSet.size) {
      DEFAULT_IDIOM_PATTERN_ORDER.forEach(function (index) { if (index < patterns.length) patternSet.add(index); });
    }
    var allowSupplement = rawOpts.allowSupplement !== false;
    var query = String(rawOpts.query || rawOpts.search || '').replace(/\s+/g, '').toLowerCase();
    var limit = clamp(parseInt(rawOpts.count || rawOpts.limit, 10) || 60, 1, 300);
    var nopts = normalizeOptions(Object.assign({}, rawOpts, { count: limit }));
    var surname = rawOpts.surname && typeof rawOpts.surname === 'object'
      ? (rawOpts.surname.n ? rawOpts.surname : findSurname(rawOpts.surname.name))
      : (rawOpts.surname ? findSurname(rawOpts.surname) : null);
    var customMap = nopts._customMap;
    var avoidInfo = nopts.avoidInfo;
    var banned = nopts.bannedGiven;
    var gender = nopts.gender;
    var wantTags = Array.isArray(rawOpts.tags) ? rawOpts.tags : [];
    var wantStructures = normalizeStructures(rawOpts.structures);
    var wantPositionStructures = normalizePositionStructures(rawOpts.positionStructures, 2);
    var hasStrokeFilter = rawOpts.minStrokes !== undefined || rawOpts.maxStrokes !== undefined;
    var minStrokes = parseInt(rawOpts.minStrokes, 10);
    var maxStrokes = parseInt(rawOpts.maxStrokes, 10);
    if (!(minStrokes >= 1)) minStrokes = 1;
    if (!(maxStrokes >= 1)) maxStrokes = 30;
    if (minStrokes > maxStrokes) { var tmp = minStrokes; minStrokes = maxStrokes; maxStrokes = tmp; }
    var charCache = new Map();
    function baseChar(code) {
      if (!charCache.has(code)) charCache.set(code, charOf(code, customMap));
      return charCache.get(code);
    }
    function fitsChar(char) {
      if (!char || char.unknown) return false;
      if (!allowSupplement && char.supplement) return false;
      if (banned && banned.has(char.c)) return false;
      if (avoidInfo && avoidInfo.chars && avoidInfo.chars.has(char.c)) return false;
      if (gender === 'm' || gender === 'f') {
        if (char.g && char.g !== 'n' && char.g !== gender) return false;
      }
      if (wantStructures.length && wantStructures.indexOf(char.st) < 0) return false;
      if (wantTags.length) {
        var tags = char.tags || [];
        var hit = false;
        for (var i = 0; i < tags.length; i += 1) {
          if (wantTags.indexOf(tags[i]) >= 0) { hit = true; break; }
        }
        if (!hit) return false;
      }
      if (hasStrokeFilter) {
        if (!(char.s >= minStrokes && char.s <= maxStrokes)) return false;
      }
      return true;
    }
    var matched = [];
    var total = 0;
    for (var i = 0; i < IDIOM_PAIRS.length; i += 1) {
      var entry = IDIOM_PAIRS[i];
      if (!patternSet.has(entry.pattern)) continue;
      if (query) {
        var idiom = entry.idiom;
        if (entry.pair.indexOf(query) < 0 && idiom.w.toLowerCase().indexOf(query) < 0 &&
            idiom.e.toLowerCase().indexOf(query) < 0 && (idiom.p || '').toLowerCase().indexOf(query) < 0) {
          continue;
        }
      }
      var a = baseChar(entry.a);
      var b = baseChar(entry.b);
      if (!fitsChar(a) || !fitsChar(b)) continue;
      if (nopts.lockFirst && a.c !== nopts.lockFirst) continue;
      if (nopts.lockSecond && b.c !== nopts.lockSecond) continue;
      if (wantPositionStructures[0] && a.st !== wantPositionStructures[0]) continue;
      if (wantPositionStructures[1] && b.st !== wantPositionStructures[1]) continue;
      total += 1;
      var chars = idiomCharsWithReadings(entry, [a, b]);
      var quick = idiomQuickScore(entry, chars, query);
      matched.push({ entry: entry, chars: chars, quick: quick, rand: sortBy === 'random' ? idiomRandomKey(entry, randomSeed) : 0 });
    }
    matched.sort(function (x, y) {
      if (sortBy === 'random') {
        if (x.rand !== y.rand) return x.rand - y.rand;
        if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
        return x.entry.pattern - y.entry.pattern;
      }
      if (y.quick !== x.quick) return y.quick - x.quick;
      if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
      return x.entry.pattern - y.entry.pattern;
    });
    var preLimit = sortBy === 'random'
      ? Math.min(matched.length, 2000)
      : Math.min(matched.length, Math.min(8000, Math.max(limit * 30, 1600)));
    var pre = matched.slice(0, preLimit);
    var liteOpts = Object.assign({}, nopts, { _hasReadings: false, _fastLite: true, lite: true });
    var liteList = [];
    for (var j = 0; j < pre.length; j += 1) {
      var item = pre[j];
      var lite = scoreNameCore(surname, item.chars, liteOpts, false);
      if (!lite) continue;
      if (lite.given !== item.entry.pair) continue;
      if (lite.avoidHit || lite.bannedGiven) continue;
      if (nopts.excludedNames.has(lite.full) || !candidateInPool(item.chars, nopts)) continue;
      if (lite.homophone) continue;
      if (lite.flags && lite.flags.some(function (flag) { return flag.level === 'bad'; })) continue;
      liteList.push({ entry: item.entry, chars: item.chars, quick: item.quick, lite: lite });
    }
    liteList.sort(function (x, y) {
      if (sortBy === 'random') {
        if (x.rand !== y.rand) return x.rand - y.rand;
        if (y.lite.score !== x.lite.score) return y.lite.score - x.lite.score;
        if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
        return x.entry.pattern - y.entry.pattern;
      }
      if (sortBy === 'sound') {
        var sx = x.lite.dims ? x.lite.dims.sound : 0;
        var sy = y.lite.dims ? y.lite.dims.sound : 0;
        if (sy !== sx) return sy - sx;
      } else if (sortBy === 'meaning') {
        var mx = x.lite.dims ? x.lite.dims.meaning : 0;
        var my = y.lite.dims ? y.lite.dims.meaning : 0;
        if (my !== mx) return my - mx;
      } else if (sortBy === 'pattern') {
        var px = idiomPatternRank(x.entry.pattern);
        var py = idiomPatternRank(y.entry.pattern);
        if (py !== px) return py - px;
      }
      if (sortBy === 'score') {
        var lba = scoreBucket(x.lite.score);
        var lbb = scoreBucket(y.lite.score);
        if (lbb !== lba) return lbb - lba;
        if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
        return x.entry.pattern - y.entry.pattern;
      }
      if (y.lite.score !== x.lite.score) return y.lite.score - x.lite.score;
      if (y.quick !== x.quick) return y.quick - x.quick;
      if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
      return x.entry.pattern - y.entry.pattern;
    });
    var fullPool = Math.min(liteList.length, Math.max(limit * 2, limit + 20));
    var fullOpts = Object.assign({}, nopts, { _hasReadings: false, lite: false });
    var results = [];
    for (var k = 0; k < fullPool; k += 1) {
      var picked = liteList[k];
      var full = scoreNameCore(surname, picked.chars, fullOpts, false);
      if (!full) continue;
      if (nopts.excludedNames.has(full.full) || !candidateInPool(picked.chars, nopts)) continue;
      var idiomInfo = idiomPublic(picked.entry);
      full.idiom = idiomInfo;
      full.pattern = picked.entry.pattern;
      full.patternLabel = picked.entry.patternLabel;
      full.givenPinyin = picked.chars.map(function (char) { return char.p || '—'; }).join(' ');
      full.searchPair = picked.entry.pair;
      full._rand = picked.rand;
      results.push(full);
    }
    results.sort(function (x, y) {
      if (sortBy === 'random') {
        if (x._rand !== y._rand) return x._rand - y._rand;
        if (y.score !== x.score) return y.score - x.score;
        if (x.given !== y.given) return x.given.localeCompare(y.given, 'zh');
        return (x.pattern || 0) - (y.pattern || 0);
      }
      if (sortBy === 'sound') {
        var sx = x.dims ? x.dims.sound : 0;
        var sy = y.dims ? y.dims.sound : 0;
        if (sy !== sx) return sy - sx;
      } else if (sortBy === 'meaning') {
        var mx = x.dims ? x.dims.meaning : 0;
        var my = y.dims ? y.dims.meaning : 0;
        if (my !== mx) return my - mx;
      } else if (sortBy === 'pattern') {
        var px = idiomPatternRank(x.pattern);
        var py = idiomPatternRank(y.pattern);
        if (py !== px) return py - px;
      }
      if (sortBy === 'score') {
        var ba = scoreBucket(x.score);
        var bb = scoreBucket(y.score);
        if (bb !== ba) return bb - ba;
        if (x.given !== y.given) return x.given.localeCompare(y.given, 'zh');
        return (x.pattern || 0) - (y.pattern || 0);
      }
      if (y.score !== x.score) return y.score - x.score;
      if (y.pair.score !== x.pair.score) return y.pair.score - x.pair.score;
      if (x.given !== y.given) return x.given.localeCompare(y.given, 'zh');
      return (x.pattern || 0) - (y.pattern || 0);
    });
    results.forEach(function (item) { delete item._rand; });
    var hasMore = results.length > limit;
    return {
      loaded: true,
      available: true,
      source: IDIOM_META ? IDIOM_META.source : null,
      patterns: patterns,
      sort: sortBy,
      limit: limit,
      hasMore: hasMore,
      candidates: results.slice(0, limit),
      total: total,
      matched: matched.length,
      scanned: IDIOM_PAIRS.length,
      limited: matched.length > preLimit
    };
  }

  function idiomsOfPair(pair) {
    var list = [];
    var seen = new Set();
    if (!pair || !Array.isArray(pair.pairs)) return list;
    pair.pairs.forEach(function (detail) {
      if (!detail || !detail.idiom) return;
      if (!seen.has(detail.idiom.word)) {
        seen.add(detail.idiom.word);
        list.push(detail.idiom);
      }
    });
    return list;
  }

  function poetryBookIdForLine(lineIdx) {
    var line = POETRY_LINES[lineIdx];
    if (!line) return '';
    var work = POETRY_WORKS[line[0]];
    if (!work) return '';
    var book = POETRY_BOOKS[work[0]];
    return book ? String(book.id || '') : '';
  }

  function poetryOccurrenceInfo(occ) {
    if (!occ) return null;
    var line = POETRY_LINES[occ.lineIdx];
    if (!line) return null;
    var work = POETRY_WORKS[line[0]];
    if (!work) return null;
    var book = POETRY_BOOKS[work[0]] || { id: '', name: '' };
    var text = String(line[1] || '');
    var pos = Math.max(0, Math.min(text.length - 2, parseInt(occ.pos, 10) || 0));
    return {
      pair: occ.pair,
      bookId: String(book.id || ''),
      book: String(book.name || ''),
      title: String(work[1] || ''),
      author: String(work[2] || ''),
      line: text,
      pos: pos,
      before: text.slice(0, pos),
      after: text.slice(pos + 2)
    };
  }

  function setPoetryData(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('诗文数据格式错误');
    var books = [];
    (Array.isArray(raw.books) ? raw.books : []).forEach(function (book) {
      if (!book) return;
      if (typeof book === 'string') books.push({ id: book, name: book });
      else books.push({ id: String(book.id || ''), name: String(book.name || book.id || '') });
    });
    var works = [];
    (Array.isArray(raw.works) ? raw.works : []).forEach(function (work) {
      if (!Array.isArray(work)) return;
      works.push([parseInt(work[0], 10) || 0, String(work[1] || ''), String(work[2] || '')]);
    });
    var lines = [];
    (Array.isArray(raw.lines) ? raw.lines : []).forEach(function (line) {
      if (!Array.isArray(line)) return;
      lines.push([parseInt(line[0], 10) || 0, String(line[1] || '')]);
    });
    var pairMap = new Map();
    var pairs = [];
    String(raw.pairs || '').split('|').forEach(function (part) {
      if (!part) return;
      var fields = part.split(':');
      if (fields.length < 3) return;
      var pchars = Array.from(fields[0]);
      if (pchars.length !== 2) return;
      var lineIdx = parseInt(fields[1], 10);
      var pos = parseInt(fields[2], 10);
      if (!(lineIdx >= 0 && lineIdx < lines.length) || !(pos >= 0)) return;
      var text = lines[lineIdx][1];
      if (pos + 2 > text.length || text.slice(pos, pos + 2) !== fields[0]) return;
      var pair = fields[0];
      var entry = pairMap.get(pair);
      if (!entry) {
        entry = { pair: pair, a: pchars[0], b: pchars[1], occurrences: [] };
        pairMap.set(pair, entry);
        pairs.push(entry);
      }
      entry.occurrences.push({ pair: pair, lineIdx: lineIdx, pos: pos });
    });
    POETRY_BOOKS = books;
    POETRY_WORKS = works;
    POETRY_LINES = lines;
    POETRY_PAIRS = pairs;
    POETRY_PAIR_MAP = pairMap;
    POETRY_DATA = raw;
    POETRY_READY = true;
    POETRY_META = {
      loaded: true,
      version: String(raw.version || ''),
      source: raw.source || null,
      stats: raw.stats || null,
      bookCount: books.length,
      workCount: works.length,
      lineCount: lines.length,
      pairCount: pairs.length,
      books: books.map(function (book) { return { id: book.id, name: book.name }; })
    };
    return getPoetryStats();
  }

  function getPoetryStats() {
    if (!POETRY_READY) {
      var raw = root.NAMING_POETRY_DATA || (root.NAMING_DATA && root.NAMING_DATA.poetryGiven) ||
        (root.window && (root.window.NAMING_POETRY_DATA || (root.window.NAMING_DATA && root.window.NAMING_DATA.poetryGiven)));
      return {
        loaded: false,
        available: !!raw,
        version: '',
        source: null,
        stats: null,
        bookCount: 0,
        workCount: 0,
        lineCount: 0,
        pairCount: 0,
        books: []
      };
    }
    return {
      loaded: true,
      available: true,
      version: POETRY_META.version,
      source: POETRY_META.source,
      stats: POETRY_META.stats,
      bookCount: POETRY_META.bookCount,
      workCount: POETRY_META.workCount,
      lineCount: POETRY_META.lineCount,
      pairCount: POETRY_META.pairCount,
      books: POETRY_META.books.map(function (book) { return { id: book.id, name: book.name }; })
    };
  }

  function getPoetryBooks() {
    if (!POETRY_READY) {
      try { ensurePoetry(); } catch (err) { /* ignore */ }
    }
    return POETRY_BOOKS.map(function (book) { return { id: book.id, name: book.name }; });
  }

  function ensurePoetry() {
    if (POETRY_READY) return true;
    var raw = root.NAMING_POETRY_DATA || (root.window && root.window.NAMING_POETRY_DATA);
    if (!raw) {
      var data = root.NAMING_DATA || (root.window && root.window.NAMING_DATA);
      if (data && data.poetryGiven) raw = data.poetryGiven;
    }
    if (!raw) return false;
    setPoetryData(raw);
    return true;
  }

  function poetryEntryForPairKey(key) {
    if (!POETRY_READY) {
      var hasData = root.NAMING_POETRY_DATA || root.NAMING_DATA ||
        (root.window && (root.window.NAMING_POETRY_DATA || root.window.NAMING_DATA));
      if (!hasData) return null;
      try {
        if (!ensurePoetry()) return null;
      } catch (err) {
        return null;
      }
    }
    return POETRY_PAIR_MAP.get(key) || null;
  }

  function poetryPublic(entry, allowedBooks) {
    if (!entry) return null;
    var occs = entry.occurrences || [];
    if (allowedBooks && allowedBooks.size) {
      occs = occs.filter(function (occ) {
        return allowedBooks.has(poetryBookIdForLine(occ.lineIdx));
      });
    }
    if (!occs.length) return null;
    var first = poetryOccurrenceInfo(occs[0]);
    if (!first) return null;
    first.pair = entry.pair;
    first.poems = occs.map(function (occ) {
      var info = poetryOccurrenceInfo(occ);
      if (info) info.pair = entry.pair;
      return info;
    }).filter(Boolean);
    return first;
  }

  function pairCharsOf(pairOrChars) {
    if (Array.isArray(pairOrChars)) {
      return pairOrChars.map(function (item) { return typeof item === 'string' ? item : (item && item.c) || ''; });
    }
    return Array.from(String(pairOrChars || ''));
  }

  function poemsOfPair(pairOrChars) {
    var chars = pairCharsOf(pairOrChars);
    if (chars.length !== 2 || !chars[0] || !chars[1]) return [];
    var entry = poetryEntryForPairKey(chars[0] + chars[1]);
    if (!entry) return [];
    return poetryPublic(entry).poems;
  }

  function findPoetryForPair(pairOrChars) {
    var chars = pairCharsOf(pairOrChars);
    if (chars.length !== 2 || !chars[0] || !chars[1]) return null;
    var entry = poetryEntryForPairKey(chars[0] + chars[1]);
    if (!entry) return null;
    return poetryPublic(entry);
  }

  function poetryQuickScore(entry, chars, query) {
    var a = chars[0];
    var b = chars[1];
    var score = 60;
    if (query && entry.pair === query) score += 500;
    chars.forEach(function (char) {
      if (char.unknown) score -= 15;
      else if (char.supplement) score -= 9;
      else score += ((typeof char.sc === 'number' ? char.sc : 3) - 3) * 5;
      if (char.custom) score -= 2;
    });
    if (a.t && b.t) {
      if (a.t === b.t) score -= 4;
      else score += 2;
      if (a.t === 3 && b.t === 3) score -= 4;
      if (b.t === 3) score -= 5;
      else if (b.t === 2 || b.t === 4) score += 3;
      else if (b.t === 1) score += 1;
      var aLevel = a.t <= 2;
      var bLevel = b.t <= 2;
      if (aLevel !== bLevel) score += 4;
      else score -= 3;
    }
    if (a.s > 0 && b.s > 0) {
      var diff = Math.abs(a.s - b.s);
      if (diff >= 10) score -= Math.min(8, (diff - 9) * 2);
      else if (diff >= 3 && diff <= 7) score += 2;
      if (a.st !== '未知' && b.st !== '未知' && a.st !== b.st) score += 2;
    }
    var shared = 0;
    var ta = a.tags || [];
    var tb = b.tags || [];
    for (var i = 0; i < ta.length; i += 1) {
      if (tb.indexOf(ta[i]) >= 0) shared += 1;
    }
    if (shared >= 2) score += 8;
    else if (shared === 1) score += 4;
    if (HOT.has(a.c)) score -= 3;
    if (HOT.has(b.c)) score -= 3;
    return score;
  }

  function poetryRandomKey(entry, seed) {
    var text = String(seed || '') + '|' + entry.pair;
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function poetryMatchesQuery(entry, query, allowedBooks) {
    if (!query) return true;
    if (entry.pair.toLowerCase().indexOf(query) >= 0) return true;
    var occs = entry.occurrences || [];
    for (var i = 0; i < occs.length; i += 1) {
      var occ = occs[i];
      if (allowedBooks && allowedBooks.size && !allowedBooks.has(poetryBookIdForLine(occ.lineIdx))) continue;
      var info = poetryOccurrenceInfo(occ);
      if (!info) continue;
      var hay = [info.book, info.title, info.author, info.line].join(' ').toLowerCase();
      if (hay.indexOf(query) >= 0) return true;
    }
    return false;
  }

  function poetryCandidates(options) {
    ensure();
    var booksMeta = getPoetryBooks();
    if (!ensurePoetry()) {
      return {
        loaded: false,
        available: false,
        source: null,
        books: booksMeta,
        candidates: [],
        total: 0,
        scanned: 0,
        matched: 0,
        sort: 'score',
        limit: 60,
        hasMore: false
      };
    }
    var rawOpts = Object.assign({}, options || {});
    var sortBy = String(rawOpts.sort || 'score').toLowerCase();
    if (['score', 'sound', 'meaning', 'random'].indexOf(sortBy) < 0) sortBy = 'score';
    var randomSeed = rawOpts.seed !== undefined && rawOpts.seed !== null ? String(rawOpts.seed) : 'naming';
    var allowSupplement = rawOpts.allowSupplement !== false;
    var query = String(rawOpts.query || rawOpts.search || '').replace(/\s+/g, '').toLowerCase();
    var limit = clamp(parseInt(rawOpts.count || rawOpts.limit, 10) || 60, 1, 300);
    var bookSet = new Set();
    if (Array.isArray(rawOpts.books)) {
      rawOpts.books.forEach(function (id) { if (id) bookSet.add(String(id)); });
    } else if (rawOpts.books) {
      bookSet.add(String(rawOpts.books));
    }
    if (rawOpts.book) bookSet.add(String(rawOpts.book));
    if (rawOpts.bookId) bookSet.add(String(rawOpts.bookId));
    var nopts = normalizeOptions(Object.assign({}, rawOpts, { count: limit }));
    var surname = rawOpts.surname && typeof rawOpts.surname === 'object'
      ? (rawOpts.surname.n ? rawOpts.surname : findSurname(rawOpts.surname.name))
      : (rawOpts.surname ? findSurname(rawOpts.surname) : null);
    var customMap = nopts._customMap;
    var avoidInfo = nopts.avoidInfo;
    var banned = nopts.bannedGiven;
    var gender = nopts.gender;
    var wantTags = Array.isArray(rawOpts.tags) ? rawOpts.tags : [];
    var wantStructures = normalizeStructures(rawOpts.structures);
    var wantPositionStructures = normalizePositionStructures(rawOpts.positionStructures, 2);
    var hasStrokeFilter = rawOpts.minStrokes !== undefined || rawOpts.maxStrokes !== undefined;
    var minStrokes = parseInt(rawOpts.minStrokes, 10);
    var maxStrokes = parseInt(rawOpts.maxStrokes, 10);
    if (!(minStrokes >= 1)) minStrokes = 1;
    if (!(maxStrokes >= 1)) maxStrokes = 30;
    if (minStrokes > maxStrokes) { var tmp = minStrokes; minStrokes = maxStrokes; maxStrokes = tmp; }
    var charCache = new Map();
    function baseChar(code) {
      if (!charCache.has(code)) charCache.set(code, charOf(code, customMap));
      return charCache.get(code);
    }
    function fitsChar(char) {
      if (!char || char.unknown) return false;
      if (!allowSupplement && char.supplement) return false;
      if (banned && banned.has(char.c)) return false;
      if (avoidInfo && avoidInfo.chars && avoidInfo.chars.has(char.c)) return false;
      if (gender === 'm' || gender === 'f') {
        if (char.g && char.g !== 'n' && char.g !== gender) return false;
      }
      if (wantStructures.length && wantStructures.indexOf(char.st) < 0) return false;
      if (wantTags.length) {
        var tags = char.tags || [];
        var hit = false;
        for (var i = 0; i < tags.length; i += 1) {
          if (wantTags.indexOf(tags[i]) >= 0) { hit = true; break; }
        }
        if (!hit) return false;
      }
      if (hasStrokeFilter) {
        if (!(char.s >= minStrokes && char.s <= maxStrokes)) return false;
      }
      return true;
    }
    var matched = [];
    var total = 0;
    for (var i = 0; i < POETRY_PAIRS.length; i += 1) {
      var entry = POETRY_PAIRS[i];
      if (bookSet.size) {
        var hasBook = false;
        for (var oi = 0; oi < entry.occurrences.length; oi += 1) {
          if (bookSet.has(poetryBookIdForLine(entry.occurrences[oi].lineIdx))) { hasBook = true; break; }
        }
        if (!hasBook) continue;
      }
      if (query && !poetryMatchesQuery(entry, query, bookSet)) continue;
      var a = baseChar(entry.a);
      var b = baseChar(entry.b);
      if (!fitsChar(a) || !fitsChar(b)) continue;
      if (nopts.lockFirst && a.c !== nopts.lockFirst) continue;
      if (nopts.lockSecond && b.c !== nopts.lockSecond) continue;
      if (wantPositionStructures[0] && a.st !== wantPositionStructures[0]) continue;
      if (wantPositionStructures[1] && b.st !== wantPositionStructures[1]) continue;
      total += 1;
      var chars = [a, b];
      var quick = poetryQuickScore(entry, chars, query);
      matched.push({ entry: entry, chars: chars, quick: quick, rand: sortBy === 'random' ? poetryRandomKey(entry, randomSeed) : 0 });
    }
    matched.sort(function (x, y) {
      if (sortBy === 'random') {
        if (x.rand !== y.rand) return x.rand - y.rand;
        if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
        return 0;
      }
      if (y.quick !== x.quick) return y.quick - x.quick;
      if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
      return 0;
    });
    var preLimit = sortBy === 'random'
      ? Math.min(matched.length, 2000)
      : Math.min(matched.length, Math.min(8000, Math.max(limit * 30, 1600)));
    var pre = matched.slice(0, preLimit);
    var liteOpts = Object.assign({}, nopts, { _hasReadings: false, _fastLite: true, lite: true, _skipPoems: true });
    var liteList = [];
    for (var j = 0; j < pre.length; j += 1) {
      var item = pre[j];
      var lite = scoreNameCore(surname, item.chars, liteOpts, false);
      if (!lite) continue;
      if (lite.given !== item.entry.pair) continue;
      if (lite.avoidHit || lite.bannedGiven) continue;
      if (nopts.excludedNames.has(lite.full) || !candidateInPool(item.chars, nopts)) continue;
      if (lite.homophone) continue;
      if (lite.flags && lite.flags.some(function (flag) { return flag.level === 'bad'; })) continue;
      liteList.push({ entry: item.entry, chars: item.chars, quick: item.quick, rand: item.rand, lite: lite });
    }
    liteList.sort(function (x, y) {
      if (sortBy === 'random') {
        if (x.rand !== y.rand) return x.rand - y.rand;
        if (y.lite.score !== x.lite.score) return y.lite.score - x.lite.score;
        if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
        return 0;
      }
      if (sortBy === 'sound') {
        var sx = x.lite.dims ? x.lite.dims.sound : 0;
        var sy = y.lite.dims ? y.lite.dims.sound : 0;
        if (sy !== sx) return sy - sx;
      } else if (sortBy === 'meaning') {
        var mx = x.lite.dims ? x.lite.dims.meaning : 0;
        var my = y.lite.dims ? y.lite.dims.meaning : 0;
        if (my !== mx) return my - mx;
      }
      if (sortBy === 'score') {
        var lba = scoreBucket(x.lite.score);
        var lbb = scoreBucket(y.lite.score);
        if (lbb !== lba) return lbb - lba;
        if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
        return 0;
      }
      if (y.lite.score !== x.lite.score) return y.lite.score - x.lite.score;
      if (y.quick !== x.quick) return y.quick - x.quick;
      if (x.entry.pair !== y.entry.pair) return x.entry.pair.localeCompare(y.entry.pair, 'zh');
      return 0;
    });
    var fullPool = Math.min(liteList.length, Math.max(limit * 2, limit + 20));
    var fullOpts = Object.assign({}, nopts, { _hasReadings: false, lite: false, _skipPoems: true });
    var results = [];
    for (var k = 0; k < fullPool; k += 1) {
      var picked = liteList[k];
      var full = scoreNameCore(surname, picked.chars, fullOpts, false);
      if (!full) continue;
      if (nopts.excludedNames.has(full.full) || !candidateInPool(picked.chars, nopts)) continue;
      var poem = poetryPublic(picked.entry, bookSet);
      if (!poem) continue;
      full.poem = poem;
      full.poems = poem.poems;
      full.givenPinyin = picked.chars.map(function (char) { return char.p || '—'; }).join(' ');
      full.searchPair = picked.entry.pair;
      full._rand = picked.rand;
      results.push(full);
    }
    results.sort(function (x, y) {
      if (sortBy === 'random') {
        if (x._rand !== y._rand) return x._rand - y._rand;
        if (y.score !== x.score) return y.score - x.score;
        if (x.given !== y.given) return x.given.localeCompare(y.given, 'zh');
        return 0;
      }
      if (sortBy === 'sound') {
        var sx = x.dims ? x.dims.sound : 0;
        var sy = y.dims ? y.dims.sound : 0;
        if (sy !== sx) return sy - sx;
      } else if (sortBy === 'meaning') {
        var mx = x.dims ? x.dims.meaning : 0;
        var my = y.dims ? y.dims.meaning : 0;
        if (my !== mx) return my - mx;
      }
      if (sortBy === 'score') {
        var ba = scoreBucket(x.score);
        var bb = scoreBucket(y.score);
        if (bb !== ba) return bb - ba;
        if (x.given !== y.given) return x.given.localeCompare(y.given, 'zh');
        return 0;
      }
      if (y.score !== x.score) return y.score - x.score;
      if (y.pair.score !== x.pair.score) return y.pair.score - x.pair.score;
      if (x.given !== y.given) return x.given.localeCompare(y.given, 'zh');
      return 0;
    });
    results.forEach(function (item) { delete item._rand; });
    var hasMore = results.length > limit;
    return {
      loaded: true,
      available: true,
      source: POETRY_META ? POETRY_META.source : null,
      books: booksMeta,
      selectedBooks: Array.from(bookSet),
      sort: sortBy,
      limit: limit,
      hasMore: hasMore,
      candidates: results.slice(0, limit),
      total: total,
      matched: matched.length,
      scanned: POETRY_PAIRS.length,
      limited: matched.length > preLimit
    };
  }

  var PAIR_TIER_LABEL = {
    classic: '经典搭配',
    cohesive: '意象相承',
    neutral: '常规搭配',
    reversed: '方向提醒',
    caution: '搭配提醒',
    avoid: '不宜搭配',
    mixed: '搭配可用',
    single: '单字',
    idiom: '成语化用',
    poetry: '诗文出处'
  };

  function idiomPatternAdjacent(patternIndex) {
    var info = IDIOM_PATTERNS && IDIOM_PATTERNS[patternIndex];
    if (!info || !Array.isArray(info.indices)) return false;
    return Math.abs(info.indices[0] - info.indices[1]) === 1;
  }

  function pairDetail(a, b) {
    var key = a.c + b.c;
    var reverseKey = b.c + a.c;
    var avoid = PAIR_AVOID.get(key);
    var classic = PAIR_POSITIVE.has(key);
    var scoringPattern = scoringIdiomPattern(key);
    var idiom = idiomEntryForPairKey(key);
    var poem = !classic && !idiom ? poetryEntryForPairKey(key) : null;
    var reverseOnly = !classic && PAIR_POSITIVE.has(reverseKey);
    var score = pairScoreFor(a, b);
    var tier = 'neutral';
    var notes = [];
    var flags = [];
    if (avoid) {
      tier = avoid.level === 'bad' ? 'avoid' : 'caution';
      notes.push('搭配提醒：' + avoid.reason + '（' + avoid.name + '）' + (avoid.note ? '：' + avoid.note : ''));
      flags.push({
        level: avoid.level === 'bad' ? 'bad' : 'warn',
        text: '搭配提醒：' + avoid.reason + '（' + avoid.name + '）'
      });
    } else if (classic) {
      tier = 'classic';
      notes.push('用字搭配自然，读来顺口。');
      flags.push({ level: 'good', text: '用字搭配自然，读来顺口。' });
    } else if (idiom) {
      tier = 'idiom';
      var adjacentIdiom = scoringPattern !== null && scoringIdiomPatternAdjacent(scoringPattern);
      notes.push('可化用成语“' + idiom.idiom.w + '”：' + idiom.idiom.e + '（取“' + idiom.patternLabel + '”，仅作语源引用参考，' + (adjacentIdiom ? '按相邻取字给予少量搭配加分' : '未计入搭配加分') + '，请结合原意判断是否适合取名。）');
      flags.push({ level: 'good', text: '可化用：' + idiom.idiom.w });
    } else if (poem) {
      tier = 'poetry';
      notes.push('可化用诗文“' + poem.pair + '”，仅作语源与意象参考，少量计入搭配分，请结合全名判断。');
      flags.push({ level: 'good', text: '可化用诗文：' + poem.pair });
    } else if (reverseOnly) {
      tier = 'reversed';
      notes.push('「' + key + '」与佳名参考方向相反，语感差异仅作温和提示，不再重扣搭配分。');
      flags.push({ level: 'warn', text: '「' + key + '」与佳名参考方向相反，建议结合整体语感确认。' });
    } else {
      var ta = a.tags || [];
      var tb = b.tags || [];
      if (!ta.length || !tb.length) {
        tier = 'neutral';
      } else {
        var shared = 0;
        for (var i = 0; i < ta.length; i += 1) {
          if (tb.indexOf(ta[i]) >= 0) shared += 1;
        }
        if (shared >= 2) {
          tier = 'cohesive';
          notes.push('名字各字意境相承，语义更完整。');
        } else if (shared === 1) {
          tier = 'cohesive';
          notes.push('名字各字有一处共同意象，语义较连贯。');
        } else {
          var ca = tagClusters(ta);
          var cb = tagClusters(tb);
          var compatible = false;
          ca.forEach(function (cluster) { if (cb.has(cluster)) compatible = true; });
          if (compatible) {
            tier = 'cohesive';
            notes.push('名字各字意象可以形成呼应。');
          } else {
            tier = 'neutral';
            notes.push('名字各字意象跨度较大，搭配略显生硬。');
          }
        }
        if (shared && shared === ta.length && shared === tb.length) {
          notes.push('各字意象几乎重复，略显单薄。');
        }
      }
    }
    return {
      a: a.c,
      b: b.c,
      key: key,
      score: score,
      tier: tier,
      label: PAIR_TIER_LABEL[tier] || '搭配可用',
      notes: notes,
      flags: flags,
      idiom: idiom ? idiomPublic(idiom) : null
    };
  }

  function pairScoreFor(a, b) {
    ensurePairData();
    if (!a || !b) return 60;
    var score;
    if (PAIR_INDEX && PAIR_INDEX.has(a.c) && PAIR_INDEX.has(b.c)) {
      var count = POOL_CHARS.length;
      score = PAIR_MATRIX[PAIR_INDEX.get(a.c) * count + PAIR_INDEX.get(b.c)];
    } else {
      score = pairScoreOnly(a, b);
    }
    var key = a.c + b.c;
    if (!PAIR_AVOID.has(key)) {
      var scoringPattern = scoringIdiomPattern(key);
      if (scoringPattern !== null) {
        if (scoringIdiomPatternAdjacent(scoringPattern)) score = Math.min(88, score + (score >= 62 ? 5 : 2));
      } else if (scoringPoetryHit(key)) {
        if (score >= 60) score = Math.min(88, score + 2);
      }
    }
    return score;
  }

  function scorePair(chars) {
    ensurePairData();
    if (!chars || chars.length < 2) {
      return { score: 80, tier: 'single', label: PAIR_TIER_LABEL.single, pairs: [], notes: [], flags: [] };
    }
    var details = [];
    var total = 0;
    var noteSeen = new Set();
    var flagSeen = new Set();
    var notes = [];
    var flags = [];
    for (var i = 1; i < chars.length; i += 1) {
      var detail = pairDetail(chars[i - 1], chars[i]);
      details.push(detail);
      total += detail.score;
      detail.notes.forEach(function (note) {
        if (!noteSeen.has(note)) { noteSeen.add(note); notes.push(note); }
      });
      detail.flags.forEach(function (flag) {
        if (!flagSeen.has(flag.text)) { flagSeen.add(flag.text); flags.push(flag); }
      });
    }
    var score = Math.round(total / details.length);
    var tier = 'mixed';
    if (details.every(function (item) { return item.tier === 'classic'; })) tier = 'classic';
    else if (details.some(function (item) { return item.tier === 'avoid'; })) tier = 'avoid';
    else if (details.some(function (item) { return item.tier === 'caution'; })) tier = 'caution';
    else if (details.some(function (item) { return item.tier === 'reversed'; })) tier = 'reversed';
    else if (details.every(function (item) { return item.tier === 'idiom'; })) tier = 'idiom';
    else if (details.every(function (item) { return item.tier === 'poetry'; })) tier = 'poetry';
    else if (details.every(function (item) { return item.tier === 'neutral'; })) tier = 'neutral';
    else if (details.every(function (item) { return item.tier === 'cohesive'; })) tier = 'cohesive';
    return {
      score: score,
      tier: tier,
      label: PAIR_TIER_LABEL[tier] || '搭配可用',
      pairs: details,
      notes: notes,
      flags: flags
    };
  }

  var CUSTOM_STRUCTURES = ['上下', '左右', '独体', '半包围', '品字', '未知'];
  var CUSTOM_LIMIT = 120;

  function markPinyin(py, tone) {
    var base = String(py || '').toLowerCase().replace(/v/g, 'ü');
    if (!(tone >= 1 && tone <= 4)) return base;
    var marks = {
      a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', 'ü': 'ǖǘǚǜ'
    };
    var chars = Array.from(base);
    var index = -1;
    for (var i = 0; i < chars.length; i += 1) {
      if (chars[i] === 'a') { index = i; break; }
    }
    if (index < 0) {
      for (var j = 0; j < chars.length; j += 1) {
        if (chars[j] === 'o' || chars[j] === 'e') { index = j; break; }
      }
    }
    if (index < 0) {
      for (var k = chars.length - 1; k >= 0; k -= 1) {
        if ('iuü'.indexOf(chars[k]) >= 0) { index = k; break; }
      }
    }
    if (index >= 0 && marks[chars[index]]) chars[index] = marks[chars[index]][tone - 1];
    return chars.join('');
  }

  function validateCustomChar(raw) {
    ensure();
    if (!raw || typeof raw !== 'object') return { ok: false, error: '自定义字数据格式错误。' };
    var chars = Array.from(String(raw.c || '').trim());
    if (chars.length !== 1 || !/^[\u3400-\u9fff]$/.test(chars[0])) {
      return { ok: false, error: '请输入单个汉字。' };
    }
    var c = chars[0];
    if (CHAR_MAP.has(c)) {
      return { ok: false, error: '「' + c + '」已在内置字库中，无需重复添加。' };
    }
    if (!LOOKUP_MAP.has(c)) {
      return { ok: false, error: '仅支持《通用规范汉字表》一、二级字中未进入内置字库的字。' };
    }
    var base = LOOKUP_MAP.get(c);
    var rawP = raw.p !== undefined && raw.p !== null && String(raw.p).trim() !== '' ? raw.p : raw.pinyin;
    var explicitP = rawP !== undefined && rawP !== null && String(rawP).trim() !== '';
    var pInput = explicitP ? String(rawP).trim() : String(base.p || '').trim();
    if (explicitP && !/^[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜvV]+$/.test(pInput)) {
      return { ok: false, error: '拼音格式不正确，请填写如 yi 或 yì。' };
    }
    var parsed = parsePinyin(pInput);
    var py = parsed.py;
    if (!py || !/^[a-z]+$/.test(py) || py.length > 8) {
      return { ok: false, error: '拼音格式不正确，请填写如 yi 或 yì。' };
    }
    var rawTone = parseInt(raw.t, 10);
    var tone = parsed.tone;
    if (!(tone >= 1 && tone <= 4)) tone = rawTone >= 1 && rawTone <= 4 ? rawTone : base.t;
    if (!(tone >= 1 && tone <= 4)) return { ok: false, error: '请选择 1–4 声。' };
    var rawS = raw.s;
    var s;
    if (rawS === undefined || rawS === null || String(rawS).trim() === '') {
      s = base.s;
    } else {
      s = parseInt(String(rawS).trim(), 10);
      if (!(s >= 1 && s <= 30) || String(rawS).trim() !== String(s)) {
        return { ok: false, error: '笔画请填写 1–30 的整数。' };
      }
    }
    if (!(s >= 1 && s <= 30)) return { ok: false, error: '笔画请填写 1–30 的整数。' };
    var g = ['m', 'f', 'n'].indexOf(raw.g) >= 0 ? raw.g : 'n';
    var st = CUSTOM_STRUCTURES.indexOf(raw.st) >= 0 ? raw.st : '未知';
    var rawTags = Array.isArray(raw.tags) ? raw.tags : [];
    var tags = [];
    rawTags.forEach(function (tag) {
      var value = String(tag);
      if (TAGS.indexOf(value) >= 0 && tags.indexOf(value) < 0) tags.push(value);
    });
    var sc = clamp(parseInt(raw.sc, 10) || 3, 1, 5);
    var m = String(raw.m || raw.meaning || '').trim().slice(0, 160) || '自定义字，暂未填写释义。';
    var u = String(raw.u || raw.usage || '').trim().slice(0, 200) || '来自自定义字库，建议结合字典进一步确认字义与用法。';
    var rad = String(raw.rad || base.rad || '').trim().slice(0, 4);
    var tradText = String(raw.trad || base.trad || c).trim();
    var trad = Array.from(tradText).length === 1 ? tradText : c;
    var marked = markPinyin(py, tone);
    var readings;
    if (base.readings && base.readings.length > 1 && base.readings.some(function (item) { return item.py === py && item.t === tone; })) {
      readings = base.readings.map(function (item) { return { p: item.p, py: item.py, t: item.t }; });
    } else {
      readings = [{ p: marked, py: py, t: tone }];
    }
    var charObj = enrichChar({
      c: c,
      p: marked,
      py: py,
      t: tone,
      s: s,
      st: st,
      g: g,
      tags: tags,
      sc: sc,
      m: m,
      u: u,
      wx: raw.wx || base.wx || null,
      rad: rad || null,
      trad: trad,
      lv: base.lv || null,
      readings: readings,
      unknown: false,
      supplement: false,
      custom: true
    });
    return { ok: true, char: charObj };
  }

  function normalizeCustomChars(list) {
    ensure();
    if (!Array.isArray(list)) return [];
    var map = new Map();
    list.forEach(function (item) {
      var checked = validateCustomChar(item);
      if (checked.ok) map.set(checked.char.c, checked.char);
    });
    return Array.from(map.values()).slice(0, CUSTOM_LIMIT);
  }

  function buildCustomMap(list) {
    if (list instanceof Map) return list;
    var map = new Map();
    normalizeCustomChars(list).forEach(function (char) { map.set(char.c, char); });
    return map;
  }

  function charOf(c, customMap) {
    var curated = CHAR_MAP.get(c);
    if (curated) return curated;
    if (customMap && customMap.has(c)) return customMap.get(c);
    if (LOOKUP_MAP.has(c)) return lookupChar(c);
    return null;
  }

  function buildExtraChars() {
    var baseSet = new Set(DATA.chars.map(function (item) { return item.c; }));
    var validTags = new Set(TAGS);
    var list = [];
    EXTRA_DEFS.forEach(function (line) {
      var parts = String(line).split('|');
      var c = parts[0];
      if (!c || baseSet.has(c)) return;
      var raw = LOOKUP_MAP.get(c);
      if (!raw) return;
      var st = STRUCTURES.indexOf(parts[1]) >= 0 ? parts[1] : '未知';
      var g = ['n', 'm', 'f'].indexOf(parts[2]) >= 0 ? parts[2] : 'n';
      var sc = clamp(parseInt(parts[3], 10) || 3, 1, 5);
      var tags = String(parts[4] || '').split(',').filter(function (tag, index, arr) {
        return validTags.has(tag) && arr.indexOf(tag) === index;
      });
      var meaning = String(parts[5] || '').trim();
      if (meaning.length < 6) meaning = '意象清雅，取自然和畅之意。';
      var usage = '取名时可与' + (tags.slice(0, 2).join('、') || '相关意象') + '类字搭配，注意与姓氏的声调错落。';
      list.push(enrichChar({
        c: c,
        p: raw.p,
        py: raw.py,
        t: raw.t,
        s: raw.s,
        st: st,
        g: g,
        tags: tags,
        sc: sc,
        m: meaning,
        u: usage,
        wx: raw.wx,
        rad: raw.rad,
        trad: raw.trad,
        lv: raw.lv,
        readings: Array.isArray(raw.readings) && raw.readings.length ? raw.readings.slice() : [{ p: raw.p, py: raw.py, t: raw.t }],
        multi: !!raw.multi,
        unknown: false,
        supplement: false,
        extra: true,
        lit: LIT_CHARS.indexOf(c) >= 0
      }));
    });
    return list;
  }

  function ensure() {
    if (DATA) return DATA;
    DATA = root.NAMING_DATA || (root.window && root.window.NAMING_DATA);
    if (!DATA) throw new Error('缺少 NAMING_DATA，请先加载 data.js');
    TAGS = (DATA.tags && DATA.tags.length) ? DATA.tags.slice() : TAG_FALLBACK.slice();
    CHAR_MAP = new Map();
    POOL_CHARS = [];
    DATA.chars.forEach(function (char) {
      var item = enrichChar(char);
      CHAR_MAP.set(char.c, item);
      POOL_CHARS.push(item);
    });
    LOOKUP_MAP = new Map();
    Object.keys(DATA.lookup || {}).forEach(function (char) {
      LOOKUP_MAP.set(char, enrichChar(DATA.lookup[char]));
    });
    EXTRA_CHARS = buildExtraChars();
    EXTRA_CHARS.forEach(function (char) {
      CHAR_MAP.set(char.c, char);
      POOL_CHARS.push(char);
    });
    REFERENCE_CHARS = [];
    LOOKUP_MAP.forEach(function (item, c) {
      if (!CHAR_MAP.has(c)) REFERENCE_CHARS.push(lookupChar(c));
    });
    LIT_SET = new Set(Array.from(LIT_CHARS));
    PLAIN_SET = new Set(Array.from(PLAIN_CHARS));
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
    GOOD_GIVEN = new Set(DATA.goodGiven || []);
    GOOD_PAIRS = (DATA.goodGiven || []).filter(function (name) {
      return Array.from(name).length === 2;
    }).map(function (name) { return Array.from(name); });
    SURNAME_PROFILE_MAP = new Map(Object.keys(DATA.surnameProfiles || {}).map(function (name) {
      return [name, DATA.surnameProfiles[name]];
    }));
    buildScoringCorpus();
    return DATA;
  }

  function buildScoringCorpus() {
    SCORE_IDIOM_PAIR_PATTERNS = new Map();
    SCORE_POETRY_PAIRS = new Set();
    SCORE_CORPUS_READY = true;
    SCORE_CORPUS_META = { version: '', idiomPairs: 0, poetryPairs: 0, source: 'main-bundle' };
    if (!DATA) return;
    var idiomRaw = DATA.idiomGiven;
    if (idiomRaw) {
      SCORE_CORPUS_META.version = String(idiomRaw.version || '');
      String(idiomRaw.pairs || '').split('|').forEach(function (part) {
        if (!part) return;
        var fields = part.split(':');
        if (fields.length < 3) return;
        var chars = Array.from(fields[0]);
        if (chars.length !== 2) return;
        var pattern = parseInt(fields[2], 10);
        if (!(pattern >= 0)) return;
        SCORE_IDIOM_PAIR_PATTERNS.set(chars[0] + chars[1], pattern);
      });
      SCORE_CORPUS_META.idiomPairs = SCORE_IDIOM_PAIR_PATTERNS.size;
    }
    var poetryRaw = DATA.poetryGiven;
    if (poetryRaw) {
      String(poetryRaw.pairs || '').split('|').forEach(function (part) {
        if (!part) return;
        var fields = part.split(':');
        if (fields.length < 3) return;
        var chars = Array.from(fields[0]);
        if (chars.length !== 2) return;
        SCORE_POETRY_PAIRS.add(chars[0] + chars[1]);
      });
      SCORE_CORPUS_META.poetryPairs = SCORE_POETRY_PAIRS.size;
    }
  }

  function scoringIdiomPattern(key) {
    ensure();
    var pattern = SCORE_IDIOM_PAIR_PATTERNS.get(key);
    return pattern === undefined ? null : pattern;
  }

  function scoringPoetryHit(key) {
    ensure();
    return SCORE_POETRY_PAIRS.has(key);
  }

  function scoringIdiomPatternAdjacent(patternIndex) {
    var info = DEFAULT_IDIOM_PATTERNS[patternIndex];
    if (!info || !Array.isArray(info.indices)) return false;
    return Math.abs(info.indices[0] - info.indices[1]) === 1;
  }

  function getScoringCorpusMeta() {
    ensure();
    return {
      version: SCORE_CORPUS_META ? SCORE_CORPUS_META.version : '',
      source: SCORE_CORPUS_META ? SCORE_CORPUS_META.source : 'main-bundle',
      idiomPairs: SCORE_CORPUS_META ? SCORE_CORPUS_META.idiomPairs : 0,
      poetryPairs: SCORE_CORPUS_META ? SCORE_CORPUS_META.poetryPairs : 0,
      deterministic: true
    };
  }

  function syntheticChar(c) {
    return {
      c: c,
      p: '—',
      py: '',
      t: 0,
      s: 0,
      st: '未知',
      g: null,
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
      g: null,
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

  function getChar(c, customChars) {
    ensure();
    var curated = CHAR_MAP.get(c);
    if (curated) return curated;
    if (customChars) {
      var customMap = buildCustomMap(customChars);
      if (customMap.has(c)) return customMap.get(c);
    }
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

  function getExtraChars() {
    ensure();
    return EXTRA_CHARS.slice();
  }

  function getReferenceChars() {
    ensure();
    return REFERENCE_CHARS.slice();
  }

  function getChars(customChars) {
    ensure();
    var list = POOL_CHARS.slice();
    if (customChars && customChars.length) {
      normalizeCustomChars(customChars).forEach(function (char) { list.push(char); });
    }
    return list;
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

  function normalizeStructures(value) {
    var list = Array.isArray(value) ? value : (value ? [value] : []);
    var result = [];
    list.forEach(function (item) {
      var text = String(item || '');
      if (STRUCTURES.indexOf(text) >= 0 && result.indexOf(text) < 0) result.push(text);
    });
    return result;
  }

  function normalizePositionStructures(value, length) {
    var list = Array.isArray(value) ? value : [];
    var result = [];
    for (var i = 0; i < length; i += 1) {
      var text = String(list[i] || '');
      result.push(STRUCTURES.indexOf(text) >= 0 ? text : '');
    }
    return result;
  }

  function positionFits(char, opts, index) {
    var need = opts.positionStructures[index];
    return !need || !!(char && char.st === need);
  }

  function charsFitPositions(chars, opts) {
    for (var i = 0; i < opts.positionStructures.length; i += 1) {
      if (!positionFits(chars[i], opts, i)) return false;
    }
    return true;
  }

  function getStructures() {
    return STRUCTURES.slice();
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
    return Object.assign({}, DATA.stats, {
      tags: TAGS.length,
      extraChars: EXTRA_CHARS.length,
      referenceChars: REFERENCE_CHARS.length,
      poolChars: POOL_CHARS.length
    });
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

  function normalizeGiven(input, readingOverrides, customMap) {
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
      if (item && typeof item === 'object' && item.c) char = charOf(item.c, customMap) || item;
      else char = charOf(String(item), customMap) || syntheticChar(String(item));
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
    if (!SYLLABLE_CACHE) SYLLABLE_CACHE = new Map();
    var cacheKey = String(surname.n || '') + '|' + String(surname.p || '') + '|' + String(surname.py || '') + '|' + (Array.isArray(surname.tones) ? surname.tones.join(',') : String(surname.tone || ''));
    var cached = SYLLABLE_CACHE.get(cacheKey);
    if (cached) return cached;
    var parts = String(surname.p || '').trim().split(/\s+/).filter(Boolean);
    var tones = Array.isArray(surname.tones) ? surname.tones : [surname.tone];
    if (!parts.length && surname.py) parts = [surname.py];
    var result = parts.map(function (part, index) {
      var parsed = parsePinyin(part);
      var c = Array.from(String(surname.n || ''))[index] || '';
      var knownChar = CHAR_MAP && c ? CHAR_MAP.get(c) : null;
      var ini = (knownChar && knownChar.ini) || parsed.ini || '';
      var fin = (knownChar && knownChar.fin) || parsed.fin || '';
      return {
        c: c,
        p: part,
        py: parsed.py || String(surname.py || '') || (knownChar && knownChar.py) || '',
        t: tones[index] || parsed.tone || surname.tone || (knownChar && knownChar.t) || 0,
        ini: ini,
        fin: fin,
        place: (knownChar && knownChar.place) || INITIAL_PLACE[ini] || '',
        method: (knownChar && knownChar.method) || INITIAL_METHOD[ini] || '',
        vowelType: (knownChar && knownChar.vowelType) || vowelType(fin)
      };
    });
    SYLLABLE_CACHE.set(cacheKey, result);
    return result;
  }

  function surnameProfileOf(surname) {
    ensure();
    if (typeof surname === 'string') surname = findSurname(surname);
    if (!surname || !surname.n) return null;
    return SURNAME_PROFILE_MAP.get(surname.n) || null;
  }

  function profileWordHit(surname, chars, words, allowToneNear) {
    if (!words || !words.length) return null;
    var seq = surnameSyllables(surname).map(function (item) {
      return { py: item.py, t: item.t };
    }).concat(chars.map(function (char) {
      return { py: char.py, t: char.t };
    }));
    for (var w = 0; w < words.length; w += 1) {
      var word = words[w];
      var tones = word.tones || [];
      if (!word.py || !tones.length || seq.length < tones.length) continue;
      var joined = '';
      var matched = true;
      var mismatches = 0;
      for (var i = 0; i < tones.length; i += 1) {
        if (!seq[i].py || !seq[i].t) { matched = false; break; }
        joined += seq[i].py;
        if (seq[i].t !== tones[i]) {
          if (!allowToneNear) { matched = false; break; }
          mismatches += 1;
        }
      }
      if (matched && joined === word.py && (!allowToneNear || (mismatches > 0 && mismatches <= 1))) return word;
    }
    return null;
  }

  function phraseHitName(surname, chars, map) {
    ensure();
    var parts = [];
    var syllables = surnameSyllables(surname);
    for (var i = 0; i < syllables.length; i += 1) {
      if (syllables[i].py) parts.push(syllables[i].py);
    }
    for (var j = 0; j < chars.length; j += 1) {
      if (chars[j].py) parts.push(chars[j].py);
    }
    for (var size = parts.length; size >= 2; size -= 1) {
      for (var start = 0; start + size <= parts.length; start += 1) {
        var key = '';
        for (var k = start; k < start + size; k += 1) key += parts[k];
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
    var score = 80;
    var same = 0;
    var distinct = new Set(values).size;
    for (var i = 1; i < values.length; i += 1) {
      if (values[i] === values[i - 1]) same += 1;
    }
    if (same === values.length - 1) {
      score -= 26;
      notes.push('全名声调相同，起伏偏平。');
    } else {
      score -= same * 5;
      if (same) notes.push('有相邻声调相同，音律略平。');
      if (values.length >= 3 && distinct >= 3) score += 5;
      else if (values.length >= 3 && distinct === 2) score -= 2;
    }
    for (var j = 1; j < values.length; j += 1) {
      if (values[j] === 3 && values[j - 1] === 3) {
        score -= 5;
        notes.push('连续两个上声连读会变调，读来稍拗口。');
        break;
      }
    }
    var last = values[values.length - 1];
    if (last === 2) score += 5;
    else if (last === 4) score += 4;
    else if (last === 1) score += 2;
    else {
      score -= 7;
      notes.push('末字为上声，收尾略短促。');
    }
    var hasLevel = values.some(isLevel);
    var hasOblique = values.some(function (tone) { return tone >= 3; });
    if (hasLevel && hasOblique) score += 5;
    else if (!hasOblique) {
      score -= 5;
      notes.push('全名声调偏平。');
    } else {
      score -= 6;
      notes.push('全名声调偏沉。');
    }
    if (values.length >= 3) {
      var alternations = 0;
      for (var k = 1; k < values.length; k += 1) {
        if (isLevel(values[k]) !== isLevel(values[k - 1])) alternations += 1;
      }
      if (alternations === values.length - 1) score += 3;
      else if (alternations === 0) score -= 3;
    }
    return { score: clamp(Math.round(score), 40, 98), pattern: values.join(''), notes: notes };
  }

  function normalizeAvoid(input, customMap) {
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
      var info = charOf(ch, customMap);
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
    var profile = surnameProfileOf(surname);
    var profileBad = profile ? profileWordHit(surname, chars, profile.badWords) : null;
    var profileCaution = profile ? profileWordHit(surname, chars, profile.cautionWords) : null;
    var homophone = profileBad || homophoneHitName(surname, chars);
    var profileNear = (profile && !homophone && !profileCaution) ? profileWordHit(surname, chars, profile.nearWords, true) : null;
    var positive = phraseHitName(surname, chars, POSITIVE_HOMOPHONE_MAP);
    if (positive && homophone) positive = null;
    if (positive && Array.from(positive.text).every(function (ch) { return full.indexOf(ch) >= 0; })) positive = null;
    var avoidCheck = options.avoidCheck || checkAvoid(full, given, chars, options.avoidInfo || normalizeAvoid(options.avoid || '', options._customMap));
    var builtin = chars.map(function (char) { return BUILTIN_AVOID.get(char.c); }).filter(Boolean);
    var unknown = chars.filter(function (char) { return char.unknown; });
    var factors = [];
    var score = 80;

    function add(delta, level, key, text) {
      score += delta;
      factors.push({ key: key, delta: delta, level: level, text: text });
    }

    if (famous) add(0, 'warn', 'famous', '与名人 ' + full + ' 同名（' + famousInfo.cat + '）：' + famousInfo.note + ' 仅作提示，不计入分数。');
    if (common.fullHit) add(0, 'warn', 'common-full', '命中常见全名人工参考表；仅作常见度提示，不计入分数。');
    else if (common.topSurname && common.givenHit) add(0, 'warn', 'common-surname-given', '常见姓氏与常见名参考叠加；仅作常见度提示，非统计。');
    else if (common.givenHit) add(0, 'warn', 'common-given', '名字本身在常见名参考表中较常见；仅作常见度提示，不计入分数。');
    if (common.givenHit) add(-8, 'info', 'common-penalty', '常见名参考命中，按常见度适度扣分（非统计）。');
    if (hotCount >= 2) add(-24, 'warn', 'hot-two', '两字均为高频起名用字');
    else if (hotCount === 1) add(-8, 'warn', 'hot-one', '含一个高频起名用字');
    if (chars.length >= 2 && chars[0].c === chars[chars.length - 1].c) add(-12, 'warn', 'repeat', '含叠字，重名概率相对较高');
    if (homophone) add(-26, 'bad', 'homophone', '谐音提醒：' + homophone.text + '（' + homophone.note + '）');
    if (profileCaution && !homophone) add(0, 'warn', 'surname-word-caution', '姓氏同音词提示：' + profileCaution.text + '（' + profileCaution.note + '）');
    if (profileNear) add(0, 'warn', 'surname-near-word', '姓氏近音提醒：' + profileNear.text + '（' + profileNear.note + '）');
    if (positive) add(0, 'good', 'positive-homophone', '正面谐音：' + positive.text + '（' + positive.note + '）');
    builtin.forEach(function (item) {
      var multiDelta = BUILTIN_AVOID_MULTI.indexOf(item.c) >= 0 ? 0 : -6;
      add(multiDelta, 'warn', 'builtin-avoid-' + item.c, '内置避雷：' + item.c + '（' + item.reason + '，' + item.note + '）');
    });
    avoidCheck.flags.forEach(function (flag) {
      add(flag.level === 'bad' ? -92 : -10, flag.level, 'user-avoid', flag.text);
    });
    if (unknown.length) add(-8, 'warn', 'unknown', '字库外字符：' + unknown.map(function (char) { return char.c; }).join('、') + '，部分维度未完整评估。');
    var extraCount = chars.filter(function (char) { return char.extra; }).length;
    if (extraCount) add(-6 * extraCount, 'info', 'extra-rare', '含扩展诗意字：' + chars.filter(function (char) { return char.extra; }).map(function (char) { return char.c; }).join('、') + '，辨识度较高但日常度略低。');
    var custom = chars.filter(function (char) { return char.custom; });
    if (custom.length) add(0, 'warn', 'custom-char', '含自定义字库用字：' + custom.map(function (char) { return char.c; }).join('、') + '（仅在本机规则中生效）。');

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
      surnameProfile: profile,
      profileBadWord: profileBad,
      profileCautionWord: profileCaution,
      profileNearWord: profileNear,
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

    var surnameCount = 0;
    var sequence = surnameSyllables(surname).map(function (item) {
      surnameCount += 1;
      return item;
    });
    if (!sequence.length) {
      var surnameChar = surnameLastChar(surname);
      if (surnameChar) {
        sequence.push(surnameChar);
        surnameCount = 1;
      } else if (surname && surname.tone > 0) {
        var singlePy = splitSyllable(surname.py || '');
        sequence.push({
          c: surname.n, t: surname.tone, py: surname.py, ini: singlePy.ini, fin: singlePy.fin,
          place: INITIAL_PLACE[singlePy.ini] || '', method: INITIAL_METHOD[singlePy.ini] || '',
          vowelType: vowelType(singlePy.fin)
        });
        surnameCount = 1;
      }
    }
    sequence = sequence.concat(chars);

    var score = 82;
    for (var i = 1; i < sequence.length; i += 1) {
      var left = sequence[i - 1];
      var right = sequence[i];
      if (!left.t || !right.t) continue;
      var weight = i === surnameCount ? 0.9 : 1;
      var pairs = [];
      if (left.t === right.t) pairs.push([7, '相邻声调相同，音律略平。']);
      if (left.py && right.py && left.py === right.py) pairs.push([22, '相邻两字同音，读来拗口。']);
      else if (left.ini && left.ini === right.ini) pairs.push([8, '相邻声母相同，读来略绕口。']);
      else if (nearInitial(left.ini, right.ini)) pairs.push([4, '相邻声母发音接近，辨识度略低。']);
      if (left.method && left.method === right.method) pairs.push([2, '声母发音方法重复。']);
      if (left.place && left.place === right.place) pairs.push([3, '声母发音部位重复。']);
      if (left.fin && left.fin === right.fin) pairs.push([8, '相邻韵母相同，音色略重复。']);
      else if (rhymeGroup(left.fin) && rhymeGroup(left.fin) === rhymeGroup(right.fin)) pairs.push([5, '相邻两字韵脚相近，连读略黏。']);
      else if (nearRhyme(left.fin, right.fin)) pairs.push([2, '相邻韵母较接近，变化略少。']);
      if (left.vowelType && left.vowelType === right.vowelType) pairs.push([2, '韵母类别重复，容易叠韵。']);
      pairs.forEach(function (pair) {
        score -= pair[0] * weight;
        if (notes.indexOf(pair[1]) < 0) notes.push(pair[1]);
      });
    }

    if (sequence.length >= 3) {
      var groups = sequence.map(function (item) { return rhymeGroup(item.fin); });
      if (groups[0] && groups.every(function (group) { return group === groups[0]; })) {
        score -= 8;
        if (notes.indexOf('全名同韵，读来像顺口溜。') < 0) notes.push('全名同韵，读来像顺口溜。');
      }
      var types = sequence.map(function (item) { return item.vowelType; });
      if (types[0] && types.every(function (type) { return type === types[0]; })) {
        score -= 4;
        if (notes.indexOf('全名口型单一，张口度变化少。') < 0) notes.push('全名口型单一，张口度变化少。');
      }
    }

    var tones = sequence.map(function (item) { return item.t; });
    var pattern = scoreTonePattern(tones);
    score = score * 0.68 + pattern.score * 0.32;
    pattern.notes.forEach(function (note) { if (notes.indexOf(note) < 0) notes.push(note); });

    var lastTone = chars[chars.length - 1].t;
    var lastFin = chars[chars.length - 1].fin || '';
    var style = options && options.style;
    if (style === 'loud') {
      if (lastTone === 2 || lastTone === 4) score += 4;
      else if (lastTone === 3) score += 1;
      else {
        score -= 4;
        notes.push('响亮取向更适合二、四声收尾。');
      }
      if (vowelType(lastFin) === '开口呼' || lastFin === 'ang' || lastFin === 'iang' || lastFin === 'uang') score += 2;
    } else if (style === 'soft') {
      if (lastTone === 1 || lastTone === 3) score += 4;
      else {
        score -= 3;
        notes.push('柔和取向更适合一、三声收尾。');
      }
      if (vowelType(lastFin) === '齐齿呼' || vowelType(lastFin) === '撮口呼' || /n$/.test(lastFin)) score += 2;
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

    return { score: clamp(Math.round(score), 45, 98), notes: notes, tonePattern: pattern.pattern };
  }

  function scoreShape(surname, chars) {
    var notes = [];
    var known = chars.filter(function (char) { return char.s > 0; });
    if (!known.length) {
      return { score: 62, notes: ['字库外字符，字形未完整评估。'] };
    }
    var score = 72;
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

  function meaningSc(char) {
    var sc = typeof char.sc === 'number' ? char.sc : 3;
    if (char.extra && sc > 3) sc -= 1;
    return sc;
  }

  function meaningHarmony(chars) {
    if (!chars || chars.length < 2) return 0;
    var total = 0;
    var pairs = 0;
    for (var i = 1; i < chars.length; i += 1) {
      var a = chars[i - 1];
      var b = chars[i];
      var ta = a.tags || [];
      var tb = b.tags || [];
      pairs += 1;
      if (!ta.length || !tb.length) continue;
      var shared = 0;
      for (var j = 0; j < ta.length; j += 1) {
        if (tb.indexOf(ta[j]) >= 0) shared += 1;
      }
      if (shared >= 2) total += 5;
      else if (shared === 1) total += 3;
      else {
        var ca = tagClusters(ta);
        var cb = tagClusters(tb);
        var compatible = false;
        ca.forEach(function (cluster) { if (cb.has(cluster)) compatible = true; });
        total += compatible ? 1 : 0;
      }
      if (shared && shared === ta.length && shared === tb.length) total -= 2;
    }
    return pairs ? Math.round(total / pairs) : 0;
  }

  function scoreMeaning(surname, chars, options) {
    var notes = [];
    var known = chars.filter(function (char) { return !char.unknown; });
    if (!known.length) {
      return { score: 52, notes: ['字库外字符，字义未完整评估。'] };
    }
    var supplementCount = known.filter(function (char) { return char.supplement; }).length;
    if (!known.some(function (char) { return !char.supplement; })) {
      return { score: 48, notes: ['该字未收录人工释义，仅按客观字表信息保守评估。'] };
    }
    if (supplementCount) {
      notes.push('含未收录人工释义的补充字，寓意仅按客观字表信息保守估算。');
    }
    var curated = known.filter(function (char) { return !char.supplement; });
    var scValues = curated.map(meaningSc);
    var avg = scValues.reduce(function (total, value) { return total + value; }, 0) / Math.max(1, scValues.length);
    var minSc = scValues.length ? Math.min.apply(Math, scValues) : 3;
    var score = 48 + (avg - 3) * 13 + (minSc - 3) * 2;
    var harmony = meaningHarmony(known);
    score += harmony;
    if (harmony >= 4 && known.length >= 2) notes.push('两字意象能够呼应，组合寓意较完整。');
    else if (harmony < 0 && known.length >= 2) notes.push('两字意象跨度较大，组合后的语义略显分散。');
    var litCount = curated.filter(function (char) { return LIT_SET && LIT_SET.has(char.c); }).length;
    var plainCount = curated.filter(function (char) { return PLAIN_SET && PLAIN_SET.has(char.c); }).length;
    if (litCount && !supplementCount) {
      score += Math.min(6, litCount * 3);
      notes.push('用字带诗文意象，寓意表达更显含蓄。');
    }
    if (plainCount) {
      score -= Math.min(8, plainCount * 4);
      notes.push('含较常见的泛化用字，寓意表达略直白。');
    }
    var gender = options && options.gender;
    if (gender === 'm' || gender === 'f') {
      var opposite = gender === 'm' ? 'f' : 'm';
      var match = curated.filter(function (char) { return char.g === gender; }).length;
      var mismatch = curated.filter(function (char) { return char.g === opposite; }).length;
      score += Math.min(3, match * 2) - Math.min(4, mismatch * 2);
      if (match === curated.length && match > 0) {
        score += 1;
        notes.push(gender === 'm' ? '用字气质偏刚朗。' : '用字气质偏温婉。');
      } else if (mismatch > 0) {
        notes.push('含与所选气质偏好不同的字，可结合整体搭配判断。');
      }
    }
    if (curated.some(function (char) { return (char.sc || 3) <= 2; })) {
      score -= 4;
      notes.push('含寓意偏弱的字。');
    }
    score -= supplementCount * 10;
    return { score: clamp(Math.round(score), 40, 92), notes: notes };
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
    if (result.pair && result.pair.score >= 88) strengths.unshift('两字搭配自然，语感较顺');
    if (result.collision && result.collision.positiveHomophone) {
      strengths.unshift('与“' + result.collision.positiveHomophone.text + '”同音，有正面联想');
    }

    if (dims.sound < 80) suggestions.push('可换一个不同声调的字，避免连读发平。');
    if (dims.shape < 80) suggestions.push('注意名字内部的笔画与结构变化，书写会更舒展。');
    if (dims.meaning < 80) suggestions.push('可换一个不同意象的字，让名字层次更丰富。');
    if (result.pair && result.pair.score < 68) suggestions.push('可调整用字或顺序，让两字搭配更自然。');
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
      else if (result.pair && result.pair.score < 68) summary += '可再斟酌搭配语感。';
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
      } else if (char.custom) {
        score -= 3;
        reasons.push(char.c + ' 来自自定义字库');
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

  function applyOptionReadings(chars, opts) {
    if (!opts || !opts._hasReadings) return chars;
    var readings = opts.readings;
    return chars.map(function (char) {
      var override = readings[char.c];
      return (override === undefined || override === null || override === '') ? char : applyReading(char, override);
    });
  }

  function scoreNameLiteResult(surname, chars, opts, truncated) {
    return scoreNameCore(surname, chars, Object.assign({}, opts, {
      _fastLite: false,
      lite: true,
      _skipPoems: true
    }), truncated);
  }

  function scoreNameCore(surname, rawChars, opts, truncated) {
    var chars = applyOptionReadings(rawChars, opts);
    if (opts._fastLite) return scoreNameLiteResult(surname, chars, opts, truncated);
    var given = chars.map(function (char) { return char.c; }).join('');
    var full = (surname ? surname.n : '') + given;
    var avoidInfo = opts.avoidInfo;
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
    var pair = scorePair(chars);
    var score = weightedScore(dims, pair, chars.length);
    if (unique.homophone) score = Math.min(score, 60);
    if (avoidCheck.exact) score = Math.min(score, 48);
    if (pair.flags.some(function (flag) { return flag.level === 'bad'; })) score = Math.min(score, 40);
    score = clamp(score, 0, 100);
    var grade = gradeOf(score);
    var notes = [].concat(sound.notes, shape.notes, meaning.notes, pair.notes, unique.notes);
    var flags = pair.flags.concat(unique.flags);
    var banned = chars.filter(function (char) { return opts.bannedGiven.has(char.c); });
    if (banned.length) flags.push({ level: 'warn', text: '含已排除名字用字：' + banned.map(function (char) { return char.c; }).join('、') + '。' });
    if (truncated) flags.push({ level: 'warn', text: '名字超过三字，暂只取前三字评分。' });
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
      pair: pair,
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
      idioms: idiomsOfPair(pair),
      poems: opts._skipPoems ? [] : poemsOfPair(given),
      review: null,
      similar: []
    };
    if (!opts.lite) {
      result.review = buildReview(result);
      result.similar = similarNames(full, given, surname, 5);
    }
    return result;
  }

  function scoreName(surnameInput, givenInput, options) {
    ensure();
    var opts = normalizeOptions(options);
    var surname = (surnameInput && typeof surnameInput === 'object' && surnameInput.n) ? surnameInput : findSurname(surnameInput);
    var normalized = normalizeGiven(givenInput, opts.readings, opts._customMap);
    var chars = normalized.chars;
    if (!chars.length) return null;
    return scoreNameCore(surname, chars, opts, normalized.truncated);
  }

  function enrichNameResult(result, options) {
    ensure();
    if (!result || !result.full || !result.chars) return result;
    if (result.review && result.review.summary && !result._lazy) return result;
    var opts = normalizeOptions(options || {});
    var surname = result.surnameInfo || findSurname(result.surname || opts.surname || '');
    var scored = scoreNameCore(surname, result.chars, Object.assign({}, opts, {
      _fastLite: false,
      lite: false,
      _skipPoems: false
    }), false);
    if (typeof result._tie === 'number') scored._tie = result._tie;
    if (result.relaxedBelow) scored.relaxedBelow = true;
    if (result._exposed) scored._exposed = true;
    return scored;
  }

  function gradeOf(score) {
    if (score >= 88) return 'S';
    if (score >= 82) return 'A';
    if (score >= 76) return 'B';
    if (score >= 68) return 'C';
    return 'D';
  }

  function scoreBucket(score) {
    return Math.floor((typeof score === 'number' ? score : 0) / 3);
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

  function toNameSet(value) {
    var result = new Set();
    if (value instanceof Set) {
      value.forEach(function (name) {
        var key = String(name || '').replace(/\s+/g, '').slice(0, 8);
        if (key) result.add(key);
      });
      return result;
    }
    var list = Array.isArray(value) ? value : String(value || '').split(/[\s,，、;；]+/);
    list.forEach(function (name) {
      var key = String(name || '').replace(/\s+/g, '').slice(0, 8);
      if (key) result.add(key);
    });
    return result;
  }

  function normalizeExposure(value) {
    var result = new Map();
    if (!value) return result;
    var source = value instanceof Map ? value : (typeof value === 'object' ? value : null);
    if (!source) return result;
    var keys = source instanceof Map ? Array.from(source.keys()) : Object.keys(source);
    keys.forEach(function (key) {
      var n = source instanceof Map ? source.get(key) : source[key];
      var count = parseInt(n, 10);
      if (key && !isNaN(count) && count > 0) result.set(String(key), Math.min(count, 99));
    });
    return result;
  }

  function normalizePreference(value) {
    var src = (value && typeof value === 'object') ? value : {};
    function strings(list, limit) {
      var arr = Array.isArray(list) ? list : [];
      var out = [];
      arr.forEach(function (item) {
        var s = String(item || '');
        if (s && out.indexOf(s) < 0 && out.length < limit) out.push(s);
      });
      return out;
    }
    return {
      likedTags: strings(src.likedTags, 24),
      dislikedTags: strings(src.dislikedTags, 24),
      likedChars: strings(src.likedChars, 24),
      dislikedChars: strings(src.dislikedChars, 24),
      likedReasons: strings(src.likedReasons, 24),
      dislikedReasons: strings(src.dislikedReasons, 24)
    };
  }

  function preferenceAdjustment(item, preference) {
    if (!preference || !item) return 0;
    var adjust = 0;
    var tags = item.tags || (item.pair && item.pair.tags) || [];
    var chars = item.chars || [];
    var reason = item.reason || (item.rankMeta && item.rankMeta.reason) || '';
    var dims = item.dims || {};
    function has(list, value) { return Array.isArray(list) && list.indexOf(value) >= 0; }
    tags.forEach(function (tag) {
      if (has(preference.likedTags, tag)) adjust += 2.2;
      if (has(preference.dislikedTags, tag)) adjust -= 2.2;
    });
    chars.forEach(function (ch) {
      var c = ch && ch.c ? ch.c : ch;
      if (has(preference.likedChars, c)) adjust += 1.2;
      if (has(preference.dislikedChars, c)) adjust -= 1.2;
    });
    if (reason) {
      if (has(preference.likedReasons, reason)) adjust += 1.6;
      if (has(preference.dislikedReasons, reason)) adjust -= 1.6;
    }
    if (has(preference.likedReasons, 'sound') && dims.sound >= 82) adjust += 1.2;
    if (has(preference.dislikedReasons, 'sound') && dims.sound < 76) adjust -= 1.2;
    if (has(preference.likedReasons, 'meaning') && dims.meaning >= 82) adjust += 1.2;
    if (has(preference.dislikedReasons, 'meaning') && dims.meaning < 76) adjust -= 1.2;
    if (has(preference.likedReasons, 'shape') && dims.shape >= 82) adjust += 0.8;
    if (has(preference.dislikedReasons, 'shape') && dims.shape < 76) adjust -= 0.8;
    if (has(preference.likedReasons, 'unique') && dims.unique >= 82) adjust += 1.2;
    if (has(preference.dislikedReasons, 'unique') && dims.unique < 76) adjust -= 1.2;
    if (has(preference.dislikedReasons, 'common') && item.common && (item.common.full || item.common.given)) adjust -= 1.6;
    if (has(preference.dislikedReasons, 'rare') && (item.chars || []).some(function (ch) { return ch && (ch.extra || ch.supplement); })) adjust -= 1.6;
    if (has(preference.likedReasons, 'pair') && item.pair && item.pair.score >= 82) adjust += 1.2;
    if (has(preference.dislikedReasons, 'pair') && item.pair && item.pair.score < 72) adjust -= 1.2;
    return adjust;
  }

  function candidateInPool(chars, opts) {
    if (!opts || !opts.charPool || !opts.charPool.size) return true;
    if (!chars || !chars.length) return false;
    for (var i = 0; i < chars.length; i += 1) {
      if (!opts.charPool.has(chars[i].c)) return false;
    }
    return true;
  }

  function normalizeOptions(options) {
    var opts = Object.assign({}, options || {});
    opts.gender = ['m', 'f', 'n'].indexOf(opts.gender) >= 0 ? opts.gender : 'n';
    opts.genderStrict = !!opts.genderStrict;
    opts.tags = Array.isArray(opts.tags) ? opts.tags.filter(function (tag) { return TAGS.indexOf(tag) >= 0; }) : [];
    opts.structures = normalizeStructures(opts.structures);
    opts.minStrokes = clamp(parseInt(opts.minStrokes, 10) || 1, 1, 30);
    opts.maxStrokes = clamp(parseInt(opts.maxStrokes, 10) || 18, 1, 30);
    if (opts.minStrokes > opts.maxStrokes) opts.minStrokes = opts.maxStrokes;
    opts.count = clamp(parseInt(opts.count, 10) || 8, 1, 60);
    opts.totalLimit = clamp(parseInt(opts.totalLimit, 10) || opts.count, opts.count, 500);
    opts.length = clamp(parseInt(opts.length, 10) || 2, 1, 3);
    opts.positionStructures = normalizePositionStructures(opts.positionStructures, opts.length);
    opts.seed = (opts.seed === undefined || opts.seed === null) ? Date.now() : opts.seed;
    opts.avoidFamous = !!opts.avoidFamous;
    opts.avoidCommon = opts.avoidCommon !== false;
    opts.avoidHomophone = opts.avoidHomophone !== false;
    opts.allowRepeat = !!opts.allowRepeat;
    opts.tonePref = ['any', 'levelEnd', 'obliqueEnd', 'alternating'].indexOf(opts.tonePref) >= 0 ? opts.tonePref : 'any';
    opts.style = ['any', 'loud', 'soft'].indexOf(opts.style) >= 0 ? opts.style : 'any';
    var parsedMinScore = parseInt(opts.minScore, 10);
    var parsedMaxScore = parseInt(opts.maxScore, 10);
    opts.minScore = isNaN(parsedMinScore) ? 68 : clamp(parsedMinScore, 0, 100);
    opts.maxScore = isNaN(parsedMaxScore) ? 100 : clamp(parsedMaxScore, 0, 100);
    if (opts.minScore > opts.maxScore) {
      var swapScore = opts.minScore;
      opts.minScore = opts.maxScore;
      opts.maxScore = swapScore;
    }
    opts.lockFirst = firstCharOf(opts.lockFirst || opts.lock);
    opts.lockSecond = firstCharOf(opts.lockSecond);
    opts.lockThird = firstCharOf(opts.lockThird);
    if (opts._customMap instanceof Map) {
      // 已在上层规范化，直接复用，避免逐候选重复校验。
    } else {
      opts.customChars = normalizeCustomChars(opts.customChars);
      opts._customMap = buildCustomMap(opts.customChars);
    }
    opts.avoidInfo = (opts.avoidInfo && opts.avoidInfo.chars instanceof Set)
      ? opts.avoidInfo
      : normalizeAvoid(opts.avoid || opts.avoidChars || '', opts._customMap);
    opts.mustChars = toCharSet(opts.must);
    opts.mustPosition = ['any', 'first', 'second', 'third', 'last'].indexOf(opts.mustPosition) >= 0 ? opts.mustPosition : 'any';
    opts.bannedGiven = toCharSet(opts.bannedGiven || opts.excludeGiven);
    opts.excludeChars = Array.from(toCharSet(opts.excludeChars));
    opts.charPool = toCharSet(opts.charPool || opts.onlyChars || opts.pool);
    opts.excludedNames = toNameSet(opts.excludedNames || opts.excludeNames);
    opts.seenNames = toNameSet(opts.seenNames);
    opts.exposure = normalizeExposure(opts.exposure);
    opts.preference = normalizePreference(opts.preference);
    opts.readings = opts.readings && typeof opts.readings === 'object' ? opts.readings : {};
    opts._hasReadings = Object.keys(opts.readings).length > 0;
    return opts;
  }

  function filterChars(options) {
    ensure();
    var opts = normalizeOptions(options);
    var chars = POOL_CHARS.slice();
    var seen = new Set(chars.map(function (char) { return char.c; }));
    if (opts._customMap && opts._customMap.size) {
      opts._customMap.forEach(function (char) {
        if (!seen.has(char.c)) {
          chars.push(char);
          seen.add(char.c);
        }
      });
    }
    if (opts.charPool.size) {
      opts.charPool.forEach(function (c) {
        if (seen.has(c) || !LOOKUP_MAP.has(c)) return;
        var ref = lookupChar(c);
        chars.push(ref);
        seen.add(c);
      });
    }
    return chars.filter(function (char) {
      if (char.s > opts.maxStrokes || char.s < opts.minStrokes) return false;
      if (opts.genderStrict && opts.gender === 'm' && char.g === 'f') return false;
      if (opts.genderStrict && opts.gender === 'f' && char.g === 'm') return false;
      if (opts.tags.length && !opts.tags.some(function (tag) { return char.tags.indexOf(tag) >= 0; })) return false;
      if (opts.structures.length && opts.structures.indexOf(char.st) < 0) return false;
      if (opts.excludeChars.indexOf(char.c) >= 0) return false;
      if (opts.charPool.size && !opts.charPool.has(char.c)) return false;
      if (opts.avoidInfo && opts.avoidInfo.chars.has(char.c)) return false;
      return true;
    });
  }

  function betterThan(a, b) {
    if (a.score !== b.score) return a.score > b.score;
    return (a._tie || 0) < (b._tie || 0);
  }

  function insertTop(list, item, limit) {
    if (list.length >= limit && !betterThan(item, list[list.length - 1])) return;
    var low = 0;
    var high = list.length;
    while (low < high) {
      var mid = (low + high) >> 1;
      if (betterThan(list[mid], item)) low = mid + 1;
      else high = mid;
    }
    list.splice(low, 0, item);
    if (list.length > limit) list.pop();
  }

  function styleLaneOf(item) {
    var chars = item.chars || [];
    var hasExtra = false;
    var hotOrCommon = !!(item.common && (item.common.full || item.common.given));
    for (var i = 0; i < chars.length; i += 1) {
      if (chars[i].extra) hasExtra = true;
      if (HOT.has(chars[i].c)) hotOrCommon = true;
      if (PLAIN_SET && PLAIN_SET.has(chars[i].c)) hotOrCommon = true;
    }
    var tier = item.pair && item.pair.tier;
    if (hasExtra || tier === 'poetry' || tier === 'idiom') return 'poetic';
    if (tier === 'classic' && !hotOrCommon) return 'classic';
    return 'plain';
  }

  function candidateOrderKey(item) {
    var chars = item.chars || [];
    var key = '';
    for (var i = 0; i < chars.length; i += 1) key += chars[i].c;
    return key || item.full || '';
  }

  function shapeKeyOf(item) {
    var chars = (item && item.chars) || [];
    return chars.map(function (char) { return char.c; }).sort().join('');
  }

  function fullPronunciationKey(item, withTone) {
    var surname = item && item.surnameInfo;
    var parts = [];
    if (surname) {
      surnameSyllables(surname).forEach(function (s) {
        var py = String(s.py || s.p || '').toLowerCase();
        if (py) parts.push(withTone && s.t ? py + s.t : py);
      });
    }
    ((item && item.chars) || []).forEach(function (char) {
      var py = String(char.py || '').toLowerCase();
      if (py) parts.push(withTone && char.t ? py + char.t : py);
    });
    return parts.join(' ');
  }

  function diversify(list, count, opts, locks, rng) {
    if (!list || !list.length || count <= 0) return [];
    var target = Math.min(count, list.length);
    var random = typeof rng === 'function' ? rng : mulberry32(1);
    var seen = new Set();
    var entries = [];
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i];
      if (!item || !item.chars) continue;
      var key = candidateOrderKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({
        item: item,
        key: key,
        shape: shapeKeyOf(item),
        lane: styleLaneOf(item),
        toneKey: fullPronunciationKey(item, true),
        plainKey: fullPronunciationKey(item, false),
        clusters: Array.from(tagClusters(item.tags || []))
      });
    }
    if (!entries.length) return [];
    var laneNames = ['classic', 'poetic', 'plain'];
    var lanes = { classic: [], poetic: [], plain: [] };
    var highest = 0;
    entries.forEach(function (entry) {
      if (entry.item.score > highest) highest = entry.item.score;
      lanes[entry.lane].push(entry);
    });
    var floorScore = Math.max(typeof opts.minScore === 'number' ? opts.minScore : 0, highest - 5);
    var qualifiedCount = entries.filter(function (entry) { return entry.item.score >= floorScore; }).length;
    var leadTarget = Math.min(target, qualifiedCount);
    laneNames.forEach(function (lane) {
      lanes[lane].sort(function (a, b) {
        if (b.item.score !== a.item.score) return b.item.score - a.item.score;
        var ta = typeof a.item._tie === 'number' ? a.item._tie : 0;
        var tb = typeof b.item._tie === 'number' ? b.item._tie : 0;
        if (ta !== tb) return ta - tb;
        return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
      });
    });
    var globalChar = {};
    var posChar = [];
    var tagCount = {};
    var tonePatternCount = {};
    var endToneCount = {};
    var initialCount = {};
    var laneCount = { classic: 0, poetic: 0, plain: 0 };
    var shapeUsed = new Set();
    var selectedEntries = [];
    var selectedKeys = new Set();
    var selectedToneKeys = new Set();
    var clusterCount = {};
    var plainCount = {};
    var clusterLimit = target <= 8 ? 2 : target <= 24 ? 3 : 4;

    function register(entry) {
      var item = entry.item;
      var chars = item.chars || [];
      selectedToneKeys.add(entry.toneKey);
      if (entry.plainKey) plainCount[entry.plainKey] = (plainCount[entry.plainKey] || 0) + 1;
      entry.clusters.forEach(function (cluster) {
        clusterCount[cluster] = (clusterCount[cluster] || 0) + 1;
      });
      for (var ci = 0; ci < chars.length; ci += 1) {
        var c = chars[ci].c;
        globalChar[c] = (globalChar[c] || 0) + 1;
        posChar[ci] = posChar[ci] || {};
        posChar[ci][c] = (posChar[ci][c] || 0) + 1;
      }
      (item.tags || []).forEach(function (tag) { tagCount[tag] = (tagCount[tag] || 0) + 1; });
      var toneKey = item.tonePattern || '';
      if (toneKey) tonePatternCount[toneKey] = (tonePatternCount[toneKey] || 0) + 1;
      if (chars.length) {
        var lastTone = chars[chars.length - 1].t || 0;
        endToneCount[lastTone] = (endToneCount[lastTone] || 0) + 1;
        var firstIni = chars[0].ini || '';
        if (firstIni) initialCount[firstIni] = (initialCount[firstIni] || 0) + 1;
      }
      laneCount[entry.lane] = (laneCount[entry.lane] || 0) + 1;
    }

    function utility(entry) {
      var item = entry.item;
      var chars = item.chars || [];
      var penalty = 0;
      for (var ci = 0; ci < chars.length; ci += 1) {
        var c = chars[ci].c;
        var globalUse = globalChar[c] || 0;
        var posUse = (posChar[ci] && posChar[ci][c]) || 0;
        penalty += globalUse * 4.5 + posUse * 6;
        if (globalUse >= 2) penalty += 4;
      }
      var toneKey = item.tonePattern || '';
      if (toneKey) penalty += (tonePatternCount[toneKey] || 0) * 1.1;
      if (chars.length) {
        var lastTone = chars[chars.length - 1].t || 0;
        penalty += (endToneCount[lastTone] || 0) * 1.4;
        var firstIni = chars[0].ini || '';
        if (firstIni) penalty += (initialCount[firstIni] || 0) * 0.9;
      }
      entry.clusters.forEach(function (cluster) {
        penalty += (clusterCount[cluster] || 0) * 2.8;
      });
      if (entry.plainKey) penalty += (plainCount[entry.plainKey] || 0) * 7;
      var repeatedTags = 0;
      (item.tags || []).forEach(function (tag) {
        if (tagCount[tag]) repeatedTags += 1;
      });
      penalty += Math.min(3, repeatedTags) * 0.8;
      penalty += (laneCount[entry.lane] || 0) * 0.7;
      if (opts.seenNames && opts.seenNames.has(item.full)) penalty += 12;
      if (opts.exposure && opts.exposure.size) penalty += (opts.exposure.get(item.full) || 0) * 4;
      var soundBoost = item.dims && typeof item.dims.sound === 'number' ? (item.dims.sound - 80) * 0.3 : 0;
      var jitter = typeof item._tie === 'number' ? ((item._tie % 1000) / 1000) * 4.8 : random() * 4.8;
      return item.score + soundBoost - penalty + jitter + preferenceAdjustment(item, opts.preference);
    }

    function take(lane, relax) {
      var arr = lanes[lane];
      var best = null;
      var bestValue = -Infinity;
      var checked = 0;
      var holdFloor = selectedEntries.length < leadTarget;
      for (var i = 0; i < arr.length && checked < 160; i += 1) {
        var entry = arr[i];
        if (holdFloor && entry.item.score < floorScore) break;
        if (selectedKeys.has(entry.key)) continue;
        if (shapeUsed.has(entry.shape)) continue;
        if (!relax) {
          if (selectedToneKeys.has(entry.toneKey)) continue;
          var clusterFull = entry.clusters.some(function (cluster) {
            return (clusterCount[cluster] || 0) >= clusterLimit;
          });
          if (clusterFull) continue;
        }
        checked += 1;
        var value = utility(entry);
        if (value > bestValue) {
          bestValue = value;
          best = entry;
        }
      }
      if (!best) return false;
      selectedEntries.push(best);
      selectedKeys.add(best.key);
      shapeUsed.add(best.shape);
      register(best);
      return true;
    }

    var activeLanes = laneNames.filter(function (lane) { return lanes[lane].length > 0; });
    while (selectedEntries.length < target) {
      var progressed = false;
      for (var li = 0; li < activeLanes.length && selectedEntries.length < target; li += 1) {
        if (take(activeLanes[li], false)) progressed = true;
      }
      if (!progressed) break;
    }
    while (selectedEntries.length < target) {
      var relaxedProgress = false;
      for (var rli = 0; rli < activeLanes.length && selectedEntries.length < target; rli += 1) {
        if (take(activeLanes[rli], true)) relaxedProgress = true;
      }
      if (!relaxedProgress) break;
    }
    if (selectedEntries.length < target) {
      for (var fi = 0; fi < entries.length && selectedEntries.length < target; fi += 1) {
        var fallback = entries[fi];
        if (selectedKeys.has(fallback.key)) continue;
        selectedEntries.push(fallback);
        selectedKeys.add(fallback.key);
        selectedToneKeys.add(fallback.toneKey);
      }
    }
    return selectedEntries.slice(0, target).map(function (entry) { return entry.item; });
  }

  function charForInput(c, customMap) {
    return charOf(c, customMap) || syntheticChar(c);
  }

  function lockKeyOf(index) {
    return ['lockFirst', 'lockSecond', 'lockThird'][index] || '';
  }

  function fixedBlockReason(char, opts) {
    if (!char) return '固定字或必含字为空。';
    if (opts.bannedGiven.has(char.c)) return '固定字或必含字「' + char.c + '」在排除名单中。';
    if (opts.charPool.size && !opts.charPool.has(char.c)) return '固定字或必含字「' + char.c + '」不在我的字池中。';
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
    if (opts.structures.length && opts.structures.indexOf(char.st) < 0) {
      return '固定字或必含字「' + char.c + '」的结构不符合所选字形结构。';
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
      locks.push(value ? charForInput(value, opts._customMap) : null);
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
      locks[target] = charForInput(mustList[0], opts._customMap);
    }
    for (var j = 0; j < locks.length; j += 1) {
      if (!locks[j]) continue;
      var reason = fixedBlockReason(locks[j], opts);
      if (reason) return { error: reason, pool: pool, locks: locks };
      if (opts.positionStructures[j] && locks[j].st !== opts.positionStructures[j]) {
        return {
          error: '固定字或必含字「' + locks[j].c + '」不符合第 ' + (j + 1) + ' 个字的字形结构要求。',
          pool: pool,
          locks: locks
        };
      }
      if (!pool.some(function (char) { return char.c === locks[j].c; })) pool.push(locks[j]);
    }
    if (opts.mustPosition === 'any') {
      var musts = Array.from(opts.mustChars);
      for (var k = 0; k < musts.length; k += 1) {
        var mustChar = charForInput(musts[k], opts._customMap);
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
    var poolMap = new Map(pool.map(function (char) { return [char.c, char]; }));
    var pairs = [];
    (GOOD_PAIRS || []).forEach(function (pair) {
      var first = poolMap.get(pair[0]);
      var second = poolMap.get(pair[1]);
      if (first && second) pairs.push([first, second]);
    });
    var positionPools = [];
    for (var pp = 0; pp < opts.length; pp += 1) {
      var need = opts.positionStructures[pp];
      var slotPool = need ? pool.filter(function (char) { return char.st === need; }) : pool.slice();
      if (locks[pp] && slotPool.indexOf(locks[pp]) < 0) slotPool = [];
      if (need && !slotPool.length) {
        return {
          error: '第 ' + (pp + 1) + ' 个字没有符合字形结构条件的可用字。',
          pool: pool,
          locks: locks
        };
      }
      positionPools.push(slotPool);
    }
    return { pool: pool, locks: locks, error: '', pairs: pairs, positionPools: positionPools };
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
    if (opts.excludedNames && opts.excludedNames.has(result.full)) return false;
    if (!candidateInPool(result.chars, opts)) return false;
    if (opts.avoidFamous && result.famous) return false;
    if (opts.avoidHomophone !== false && result.homophone) return false;
    if (result.avoidHit) return false;
    if (opts.avoidHomophone !== false && result.avoidWarn) return false;
    if (opts.avoidCommon && result.common && (result.common.full || result.common.given)) return false;
    if (result.bannedGiven) return false;
    if (!mustSatisfied(result.chars, opts)) return false;
    if (result.flags.some(function (flag) { return flag.level === 'bad'; })) return false;
    if (requireScore && (result.score < opts.minScore || result.score > opts.maxScore)) return false;
    return true;
  }

  function pickChars(pool, locks, opts, rng, pairs, positionPools) {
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
    var pairChance = opts.length >= 3 ? 0.75 : 0.55;
    if (pairs && pairs.length && opts.length >= 2 && rng() < pairChance) {
      for (var attemptPair = 0; attemptPair < 8; attemptPair += 1) {
        var pair = pairs[Math.floor(rng() * pairs.length)];
        if (!pair || pair.length !== 2) break;
        if (pair[0].c === pair[1].c && !opts.allowRepeat) continue;
        if (opts.bannedGiven.has(pair[0].c) || opts.bannedGiven.has(pair[1].c)) continue;
        var slots = [];
        for (var ps = 0; ps <= opts.length - 2; ps += 1) {
          if (!locks[ps] && !locks[ps + 1] && !chars[ps] && !chars[ps + 1] &&
              positionFits(pair[0], opts, ps) && positionFits(pair[1], opts, ps + 1)) {
            slots.push(ps);
          }
        }
        if (!slots.length) continue;
        var start = slots[Math.floor(rng() * slots.length)];
        var duplicate = false;
        for (var di = 0; di < chars.length; di += 1) {
          if (!chars[di] || di === start || di === start + 1) continue;
          if (!opts.allowRepeat && (chars[di].c === pair[0].c || chars[di].c === pair[1].c)) {
            duplicate = true;
            break;
          }
        }
        if (duplicate) continue;
        chars[start] = pair[0];
        chars[start + 1] = pair[1];
        break;
      }
    }
    for (var j = 0; j < opts.length; j += 1) {
      if (chars[j]) continue;
      var slotPool = (positionPools && positionPools[j]) || pool;
      if (!slotPool.length) return null;
      var pick = null;
      for (var attempt = 0; attempt < 24; attempt += 1) {
        var candidate = slotPool[Math.floor(rng() * slotPool.length)];
        if (!candidate) break;
        var isDuplicate = chars.some(function (char) { return char && char.c === candidate.c; });
        if (isDuplicate && !opts.allowRepeat) continue;
        if (opts.bannedGiven.has(candidate.c)) continue;
        pick = candidate;
        break;
      }
      if (!pick) return null;
      chars[j] = pick;
    }
    if (opts.mustPosition === 'any' && opts.mustChars.size && !chars.some(function (char) { return opts.mustChars.has(char.c); })) {
      var freeSlots = [];
      for (var k = 0; k < chars.length; k += 1) {
        if (!locked.has(k)) freeSlots.push(k);
      }
      if (!freeSlots.length) return null;
      var musts = Array.from(opts.mustChars);
      var options = [];
      for (var fs = 0; fs < freeSlots.length; fs += 1) {
        for (var mu = 0; mu < musts.length; mu += 1) {
          var mustChar = charForInput(musts[mu], opts._customMap);
          if (positionFits(mustChar, opts, freeSlots[fs])) options.push([freeSlots[fs], mustChar]);
        }
      }
      if (!options.length) return null;
      var chosen = options[Math.floor(rng() * options.length)];
      chars[chosen[0]] = chosen[1];
      for (var x = 0; x < chars.length; x += 1) {
        for (var y = x + 1; y < chars.length; y += 1) {
          if (chars[x].c === chars[y].c && !opts.allowRepeat) return null;
        }
      }
    }
    return chars;
  }

  function eachCombination(pool, locks, opts, callback, positionPools) {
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
      var slotPool = (positionPools && positionPools[index]) || pool;
      for (var i = 0; i < slotPool.length; i += 1) {
        var candidate = slotPool[i];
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

  function effectiveTotal(pool, locks, opts, positionPools) {
    var fixed = locks.filter(Boolean);
    if (!opts.allowRepeat) {
      var used = new Set();
      for (var i = 0; i < fixed.length; i += 1) {
        if (used.has(fixed[i].c)) return 0;
        used.add(fixed[i].c);
      }
    }
    var freePools = [];
    for (var k = 0; k < opts.length; k += 1) {
      if (!locks[k]) freePools.push((positionPools && positionPools[k]) || pool);
    }
    if (!freePools.length) return 1;
    if (opts.allowRepeat) {
      var repeatTotal = 1;
      for (var r = 0; r < freePools.length; r += 1) repeatTotal *= freePools[r].length;
      return repeatTotal;
    }
    var total = 1;
    for (var j = 0; j < freePools.length; j += 1) {
      total *= Math.max(0, freePools[j].length - fixed.length - j);
    }
    return total;
  }

  function candidateKeyOf(chars) {
    var text = '';
    for (var i = 0; i < chars.length; i += 1) text += chars[i].c;
    return text;
  }

  function shuffleCopy(list, rng) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rng() * (i + 1));
      var temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }
    return copy;
  }

  function takeFromBucket(list, count, rng) {
    if (list.length <= count) return list.slice();
    var copy = list.slice();
    for (var i = 0; i < count; i += 1) {
      var j = i + Math.floor(rng() * (copy.length - i));
      var temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
    }
    return copy.slice(0, count);
  }

  function syllableLinkPenalty(left, right) {
    if (!left || !right) return 0;
    var penalty = 0;
    if (left.t && right.t && left.t === right.t) penalty += 5;
    if (left.py && right.py && left.py === right.py) penalty += 22;
    else if (left.ini && right.ini && left.ini === right.ini) penalty += 8;
    else if (nearInitial(left.ini, right.ini)) penalty += 4;
    if (left.fin && right.fin && left.fin === right.fin) penalty += 8;
    else if (rhymeGroup(left.fin) && rhymeGroup(left.fin) === rhymeGroup(right.fin)) penalty += 5;
    else if (nearRhyme(left.fin, right.fin)) penalty += 2;
    return penalty;
  }

  function rankedPairCandidates(pool, opts, rng, limit, positionPools, surname) {
    var poolA = (positionPools && positionPools[0]) || pool;
    var poolB = (positionPools && positionPools[1]) || pool;
    var sizeA = poolA.length;
    var sizeB = poolB.length;
    if (!sizeA || !sizeB) return [];
    var target = opts.gender === 'm' || opts.gender === 'f' ? opts.gender : '';
    var opposite = target === 'm' ? 'f' : target === 'f' ? 'm' : '';
    var size = sizeA * sizeB;
    var total = 0;
    var buckets = {};
    var surnameSyllablesList = surnameSyllables(surname);
    var surnameTail = surnameSyllablesList.length ? surnameSyllablesList[surnameSyllablesList.length - 1] : null;
    var mustIndex = opts.mustChars.size && opts.mustPosition !== 'any'
      ? ({ first: 0, second: 1, last: 1 }[opts.mustPosition])
      : -1;
    var allowedA = [];
    var allowedB = [];
    var boundaryA = new Map();
    for (var ai = 0; ai < sizeA; ai += 1) {
      var ca = poolA[ai];
      if (!ca || opts.bannedGiven.has(ca.c)) continue;
      if (opts.positionStructures && opts.positionStructures[0] && ca.st !== opts.positionStructures[0]) continue;
      if (opts.avoidInfo && opts.avoidInfo.chars && opts.avoidInfo.chars.has(ca.c)) continue;
      if (mustIndex === 0 && opts.mustChars.size && !opts.mustChars.has(ca.c)) continue;
      allowedA.push(ai);
      if (surnameTail) boundaryA.set(ai, syllableLinkPenalty(surnameTail, ca));
    }
    for (var bi = 0; bi < sizeB; bi += 1) {
      var cb = poolB[bi];
      if (!cb || opts.bannedGiven.has(cb.c)) continue;
      if (opts.positionStructures && opts.positionStructures[1] && cb.st !== opts.positionStructures[1]) continue;
      if (opts.avoidInfo && opts.avoidInfo.chars && opts.avoidInfo.chars.has(cb.c)) continue;
      if (mustIndex === 1 && opts.mustChars.size && !opts.mustChars.has(cb.c)) continue;
      allowedB.push(bi);
    }
    if (!allowedA.length || !allowedB.length) return [];
    var scores = [];
    for (var av = 0; av < allowedA.length; av += 1) {
      var i = allowedA[av];
      var a = poolA[i];
      var ta = a.t !== undefined ? a.t : 0;
      var sa = typeof a.sc === 'number' ? a.sc : 3;
      var litA = LIT_SET && LIT_SET.has(a.c) ? 1 : 0;
      var hotA = HOT.has(a.c) ? 1 : 0;
      var plainA = PLAIN_SET && PLAIN_SET.has(a.c) ? 1 : 0;
      var gA = target ? (a.g === target ? 2 : a.g === opposite ? -2 : 0) : 0;
      var boundaryCost = boundaryA.has(i) ? boundaryA.get(i) * 0.9 : 0;
      for (var bv = 0; bv < allowedB.length; bv += 1) {
        var j = allowedB[bv];
        var b = poolB[j];
        if (!opts.allowRepeat && a.c === b.c) continue;
        var pairScore = pairScoreFor(a, b);
        var sb = typeof b.sc === 'number' ? b.sc : 3;
        var rough = pairScore * 1.2 + (sa + sb) * 5;
        if (litA) rough += 6;
        if (LIT_SET && LIT_SET.has(b.c)) rough += 6;
        if (hotA) rough -= 8;
        if (HOT.has(b.c)) rough -= 8;
        if (plainA) rough -= 3;
        if (PLAIN_SET && PLAIN_SET.has(b.c)) rough -= 3;
        if (a.extra) rough += 10;
        if (b.extra) rough += 10;
        if (target) rough += gA;
        if (target) rough += b.g === target ? 2 : b.g === opposite ? -2 : 0;
        if (ta && b.t) rough += ta !== b.t ? 3 : -2;
        rough -= boundaryCost;
        rough -= syllableLinkPenalty(a, b) * 0.7;
        if (a.st && b.st && a.st !== b.st) rough += 1;
        if (COMMON_GIVEN.has(a.c + b.c)) rough -= 8;
        rough += rng() * 2;
        var bucketKey = Math.round(rough * 2);
        var bucket = buckets[bucketKey];
        if (!bucket) {
          bucket = [];
          buckets[bucketKey] = bucket;
          scores.push(bucketKey);
        }
        bucket.push(i * sizeB + j);
        total += 1;
      }
    }
    if (!total) return [];
    scores.sort(function (a, b) { return b - a; });
    var spread = opts && (opts.minScore < 70 || opts.maxScore < 95);
    var reserve = spread ? Math.round(limit * 0.45) : 0;
    var topBudget = Math.max(0, limit - reserve);
    var result = [];
    var chosen = new Set();
    var taken = 0;
    for (var si = 0; si < scores.length && taken < topBudget; si += 1) {
      var elements = buckets[scores[si]];
      var need = Math.min(elements.length, topBudget - taken);
      var picked = takeFromBucket(elements, need, rng);
      for (var k = 0; k < picked.length; k += 1) {
        var code = picked[k];
        if (chosen.has(code)) continue;
        chosen.add(code);
        result.push([poolA[Math.floor(code / sizeB)], poolB[code % sizeB]]);
        taken += 1;
      }
    }
    if (reserve && result.length < limit) {
      var attempts = 0;
      var maxAttempts = reserve * 30 + 200;
      while (result.length < limit && attempts < maxAttempts) {
        attempts += 1;
        var ri = Math.floor(rng() * sizeA);
        var rj = Math.floor(rng() * sizeB);
        var a2 = poolA[ri];
        var b2 = poolB[rj];
        if (opts.bannedGiven.has(a2.c) || opts.bannedGiven.has(b2.c)) continue;
        if (!opts.allowRepeat && a2.c === b2.c) continue;
        if (opts.positionStructures && opts.positionStructures[0] && a2.st !== opts.positionStructures[0]) continue;
        if (opts.positionStructures && opts.positionStructures[1] && b2.st !== opts.positionStructures[1]) continue;
        var code2 = ri * sizeB + rj;
        if (chosen.has(code2)) continue;
        chosen.add(code2);
        result.push([a2, b2]);
      }
    }
    return result;
  }

  function charBeamScore(char, opts) {
    var sc = typeof char.sc === 'number' ? char.sc : 3;
    var score = sc * 14;
    if (LIT_SET && LIT_SET.has(char.c)) score += 14;
    if (HOT.has(char.c)) score -= 12;
    if (PLAIN_SET && PLAIN_SET.has(char.c)) score -= 5;
    if (char.supplement) score -= 12;
    if (char.unknown) score -= 20;
    var target = opts && opts.gender;
    if (target === 'm' || target === 'f') {
      var opposite = target === 'm' ? 'f' : 'm';
      if (char.g === target) score += 3;
      else if (char.g === opposite) score -= 2;
    }
    return score;
  }

  function heapPush(heap, item, limit) {
    if (limit <= 0) return;
    if (heap.length < limit) {
      heap.push(item);
      var idx = heap.length - 1;
      while (idx > 0) {
        var parent = (idx - 1) >> 1;
        if (heap[parent].score <= heap[idx].score) break;
        var tmp = heap[parent];
        heap[parent] = heap[idx];
        heap[idx] = tmp;
        idx = parent;
      }
      return;
    }
    if (item.score <= heap[0].score) return;
    heap[0] = item;
    var cur = 0;
    while (true) {
      var left = cur * 2 + 1;
      var right = left + 1;
      var smallest = cur;
      if (left < heap.length && heap[left].score < heap[smallest].score) smallest = left;
      if (right < heap.length && heap[right].score < heap[smallest].score) smallest = right;
      if (smallest === cur) break;
      var swap = heap[cur];
      heap[cur] = heap[smallest];
      heap[smallest] = swap;
      cur = smallest;
    }
  }

  function beamCandidates(pool, locks, opts, rng, onCandidate, maxFinal, beamWidth, positionPools, surname) {
    var length = opts.length;
    var base = new Array(length);
    var baseFixed = new Array(length);
    for (var i = 0; i < length; i += 1) {
      base[i] = locks[i] || null;
      baseFixed[i] = !!locks[i];
    }
    var surnameList = surnameSyllables(surname);
    var surnameTail = surnameList.length ? surnameList[surnameList.length - 1] : null;
    var surnameFirstFixed = !!baseFixed[0];
    var mustIndex = opts.mustChars.size && opts.mustPosition !== 'any'
      ? ({ first: 0, second: 1, third: 2, last: length - 1 }[opts.mustPosition])
      : -1;
    var positionOrders = [];
    for (var oi = 0; oi < length; oi += 1) {
      var slotPool = (positionPools && positionPools[oi]) || pool;
      var allowed = slotPool.filter(function (char) {
        if (!char || opts.bannedGiven.has(char.c)) return false;
        if (!positionFits(char, opts, oi)) return false;
        if (opts.avoidInfo && opts.avoidInfo.chars && opts.avoidInfo.chars.has(char.c)) return false;
        if (oi === mustIndex && !opts.mustChars.has(char.c)) return false;
        return true;
      });
      positionOrders.push(shuffleCopy(allowed, rng));
    }
    var runs = [];
    var mustAny = opts.mustPosition === 'any' && opts.mustChars.size > 0;
    if (mustAny) {
      var musts = Array.from(opts.mustChars);
      var poolByChar = new Map(pool.map(function (char) { return [char.c, char]; }));
      for (var mi = 0; mi < musts.length; mi += 1) {
        var mustChar = poolByChar.get(musts[mi]);
        if (!mustChar) continue;
        for (var slot = 0; slot < length; slot += 1) {
          if (baseFixed[slot]) continue;
          if (!positionFits(mustChar, opts, slot)) continue;
          var seededChars = base.slice();
          seededChars[slot] = mustChar;
          var seededFixed = baseFixed.slice();
          seededFixed[slot] = true;
          runs.push({ chars: seededChars, fixed: seededFixed });
        }
      }
      if (!runs.length) runs.push({ chars: base.slice(), fixed: baseFixed.slice() });
    } else {
      runs.push({ chars: base.slice(), fixed: baseFixed.slice() });
    }

    var emitted = 0;
    var seen = new Set();
    var finalLimit = maxFinal || 4000;
    var width = beamWidth || 600;
    for (var ri = 0; ri < runs.length; ri += 1) {
      if (emitted >= finalLimit) break;
      var run = runs[ri];
      var states = [{ chars: run.chars.slice(), score: 0 }];
      for (var pos = 0; pos < length; pos += 1) {
        if (!states.length) break;
        if (run.fixed[pos]) {
          for (var fi = 0; fi < states.length; fi += 1) {
            var fixedChar = states[fi].chars[pos];
            var fixedScore = charBeamScore(fixedChar, opts);
            if (pos === 0 && surnameTail) fixedScore -= syllableLinkPenalty(surnameTail, fixedChar) * 0.45;
            if (pos > 0) fixedScore += pairScoreFor(states[fi].chars[pos - 1], fixedChar);
            states[fi].score += fixedScore;
          }
          continue;
        }
        var isFinal = pos === length - 1;
        var heap = [];
        var cap = isFinal ? Math.max(finalLimit, width) : width;
        var slotOrder = positionOrders[pos];
        for (var si = 0; si < states.length; si += 1) {
          var state = states[si];
          var prevChar = pos > 0 ? state.chars[pos - 1] : null;
          for (var pi = 0; pi < slotOrder.length; pi += 1) {
            var candidate = slotOrder[pi];
            if (opts.bannedGiven.has(candidate.c)) continue;
            if (!positionFits(candidate, opts, pos)) continue;
            if (!opts.allowRepeat) {
              var duplicate = false;
              for (var q = 0; q < pos; q += 1) {
                if (state.chars[q] && state.chars[q].c === candidate.c) {
                  duplicate = true;
                  break;
                }
              }
              if (duplicate) continue;
            }
            var chars = state.chars.slice();
            chars[pos] = candidate;
            var boundaryScore = (pos === 0 && surnameTail) ? syllableLinkPenalty(surnameTail, candidate) * 0.45 : 0;
            var value = state.score + charBeamScore(candidate, opts) + (prevChar ? pairScoreFor(prevChar, candidate) : 0) - boundaryScore;
            heapPush(heap, { chars: chars, score: value }, cap);
          }
        }
        states = heap;
      }
      states.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        var ka = candidateKeyOf(a.chars);
        var kb = candidateKeyOf(b.chars);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
      for (var ei = 0; ei < states.length && emitted < finalLimit; ei += 1) {
        var chars = states[ei].chars;
        if (chars.some(function (char) { return !char; })) continue;
        if (!mustSatisfied(chars, opts)) continue;
        var key = candidateKeyOf(chars);
        if (seen.has(key)) continue;
        seen.add(key);
        onCandidate(chars);
        emitted += 1;
      }
    }
  }

  function parseEnrichCount(opts, fallback, max) {
    if (!opts || opts.enrichCount === undefined || opts.enrichCount === null || opts.enrichCount === '') return Math.min(fallback, max);
    var parsed = parseInt(opts.enrichCount, 10);
    if (isNaN(parsed)) return Math.min(fallback, max);
    return clamp(parsed, 0, max);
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
    var combos = effectiveTotal(pool, locks, opts, prepared.positionPools);
    var exactLimit = 7000;
    var totalLimit = clamp(parseInt(opts.totalLimit, 10) || opts.count, opts.count, 500);
    var liteOpts = Object.assign({}, opts, { lite: true, _fastLite: true });

    function consider(chars) {
      if (!charsFitPositions(chars, opts)) return;
      var key = candidateKeyOf(chars);
      if (seen.has(key)) return;
      seen.add(key);
      var result = scoreNameCore(surname, chars, liteOpts, false);
      result._tie = hashString(String(opts.seed) + '|' + key);
      if (!passesCandidate(result, opts, false)) return;
      if (result.score > opts.maxScore) return;
      insertTop(candidates, result, Math.max(1200, totalLimit * 3));
    }

    if (freeSlots === 0 || combos <= exactLimit) {
      eachCombination(pool, locks, opts, consider, prepared.positionPools);
    } else if (opts.length === 2) {
      if (opts.mustPosition === 'any' && opts.mustChars.size) {
        var musts = Array.from(opts.mustChars);
        var poolByChar = new Map(pool.map(function (char) { return [char.c, char]; }));
        for (var mi = 0; mi < musts.length; mi += 1) {
          var mustChar = poolByChar.get(musts[mi]);
          if (!mustChar || opts.bannedGiven.has(mustChar.c)) continue;
          for (var pi = 0; pi < pool.length; pi += 1) {
            var other = pool[pi];
            if (opts.bannedGiven.has(other.c)) continue;
            if (mustChar.c === other.c) {
              if (opts.allowRepeat) consider([mustChar, other]);
            } else {
              consider([mustChar, other]);
              consider([other, mustChar]);
            }
          }
        }
      } else {
        var pairLimit = clamp(opts.count * 700, 8000, 30000);
        var pairs = rankedPairCandidates(pool, opts, rng, pairLimit, prepared.positionPools, surname);
        for (var pairIndex = 0; pairIndex < pairs.length; pairIndex += 1) {
          consider(pairs[pairIndex]);
        }
      }
    } else {
      var beamWidth = Math.max(600, Math.min(1200, opts.count * 60));
      beamCandidates(pool, locks, opts, rng, consider, 4000, beamWidth, prepared.positionPools, surname);
      if (opts.minScore < 70 || opts.maxScore < 95) {
        var spreadSamples = Math.max(5000, Math.min(15000, opts.count * 600));
        for (var spreadIndex = 0; spreadIndex < spreadSamples; spreadIndex += 1) {
          var spreadChars = pickChars(pool, locks, opts, rng, prepared.pairs, prepared.positionPools);
          if (spreadChars) consider(spreadChars);
        }
      }
    }

    var withinMax = candidates.filter(function (item) { return item.score <= opts.maxScore; });
    var filtered = withinMax.filter(function (item) { return item.score >= opts.minScore; });
    var relaxed = filtered.length < totalLimit && withinMax.length > filtered.length;
    var selected = diversify(filtered.length >= totalLimit ? filtered : withinMax, totalLimit, opts, locks, rng);
    var enrichCount = parseEnrichCount(opts, totalLimit, selected.length);
    selected = selected.map(function (item, index) {
      if (index >= enrichCount) {
        item._lazy = true;
        if (item.score < opts.minScore) item.relaxedBelow = true;
        return item;
      }
      var tie = item._tie;
      var scored = scoreNameCore(surname, item.chars, opts, false);
      scored._tie = tie;
      if (scored.score < opts.minScore) scored.relaxedBelow = true;
      return scored;
    }).filter(function (item) { return item.score >= 0 && item.score <= opts.maxScore; });
    return {
      names: selected,
      ordering: 'diverse',
      poolSize: pool.length,
      combos: combos,
      relaxed: relaxed,
      minScore: opts.minScore,
      maxScore: opts.maxScore,
      options: opts,
      message: selected.length ? '' : '当前条件下没有挑到合适的组合，试试调整参考分区间、意境或笔画。'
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
    var total = sampled ? sampleSize : effectiveTotal(pool, locks, opts, prepared.positionPools);
    var lastReported = 0;
    var liteOpts = Object.assign({}, opts, { lite: true, _fastLite: true });
    var rng = mulberry32(hashString(String(opts.seed) + '|scan'));

    function reportProgress(force) {
      if (typeof onProgress !== 'function') return;
      if (!force && scanned - lastReported < 4000) return;
      lastReported = scanned;
      try {
        onProgress({ scanned: scanned, total: total });
      } catch (err) { /* 进度回调失败不应中断扫描 */ }
    }

    function consider(chars) {
      if (!charsFitPositions(chars, opts)) return;
      var key = candidateKeyOf(chars);
      if (seen.has(key)) return;
      seen.add(key);
      scanned += 1;
      var result = scoreNameCore(surname, chars, liteOpts, false);
      result._tie = hashString(String(opts.seed) + '|' + key);
      reportProgress(false);
      if (!passesCandidate(result, opts, true)) return;
      insertTop(best, result, Math.max(limit * 3, 800));
    }

    if (!sampled) {
      eachCombination(pool, locks, opts, consider, prepared.positionPools);
    } else {
      var beamLimit = Math.min(sampleSize, 800);
      beamCandidates(pool, locks, opts, rng, function (chars) {
        if (scanned < sampleSize) consider(chars);
      }, beamLimit, Math.max(120, Math.min(300, opts.count * 30)), prepared.positionPools, surname);
      var sampleAttempts = 0;
      var maxSampleAttempts = sampleSize * 12;
      while (scanned < sampleSize && sampleAttempts < maxSampleAttempts) {
        sampleAttempts += 1;
        var chars = pickChars(pool, locks, opts, rng, prepared.pairs, prepared.positionPools);
        if (chars) consider(chars);
      }
    }
    reportProgress(true);

    var within = best.filter(function (item) {
      return item.score >= opts.minScore && item.score <= opts.maxScore;
    });
    var curated = diversify(within, limit, opts, locks, rng);
    var enrichCount = parseEnrichCount(opts, curated.length, curated.length);
    var full = curated.map(function (item, index) {
      if (index >= enrichCount) {
        item._lazy = true;
        return item;
      }
      var tie = item._tie;
      var scored = scoreNameCore(surname, item.chars, opts, false);
      scored._tie = tie;
      return scored;
    });
    return {
      names: full,
      ordering: 'diverse',
      poolSize: pool.length,
      scanned: scanned,
      total: total,
      sampled: sampled,
      elapsed: Date.now() - started,
      minScore: opts.minScore,
      maxScore: opts.maxScore,
      options: opts,
      message: full.length ? '' : '当前参考分区间内没有符合条件的结果，可调整 0–100 参考分区间或放宽筛选。'
    };
  }

  function relatedChars(input, limit) {
    ensure();
    var char = typeof input === 'object' ? input : CHAR_MAP.get(input);
    if (!char) return [];
    var max = clamp(parseInt(limit, 10) || 8, 1, 30);
    return POOL_CHARS.filter(function (item) {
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
    return POOL_CHARS[Math.floor(rng() * POOL_CHARS.length)];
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
    version: '1.5.0',
    ensure: ensure,
    setIdiomData: setIdiomData,
    getIdiomStats: getIdiomStats,
    setPoetryData: setPoetryData,
    getPoetryStats: getPoetryStats,
    getPoetryBooks: getPoetryBooks,
    findPoetryForPair: findPoetryForPair,
    poemsOfPair: poemsOfPair,
    poetryCandidates: poetryCandidates,
    getIdiomPatterns: getIdiomPatterns,
    findIdiomForPair: findIdiomForPair,
    getStructures: getStructures,
    idiomCandidates: idiomCandidates,
    clamp: clamp,
    hashString: hashString,
    mulberry32: mulberry32,
    parsePinyin: parsePinyin,
    splitSyllable: splitSyllable,
    toneName: toneName,
    toneMark: toneMark,
    markPinyin: markPinyin,
    validateCustomChar: validateCustomChar,
    normalizeCustomChars: normalizeCustomChars,
    gradeOf: gradeOf,
    getStats: getStats,
    getScoringCorpusMeta: getScoringCorpusMeta,
    getExtraChars: getExtraChars,
    getReferenceChars: getReferenceChars,
    getChars: getChars,
    getChar: getChar,
    getSurnames: getSurnames,
    getFamous: getFamous,
    getTags: getTags,
    getHomophones: getHomophones,
    getAvoid: getAvoid,
    getCommon: getCommon,
    getSurnameProfile: surnameProfileOf,
    findSurname: findSurname,
    parseFullName: parseFullName,
    scoreName: scoreName,
    getScoreWeights: getScoreWeights,
    enrichNameResult: enrichNameResult,
    preferenceAdjustment: preferenceAdjustment,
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
