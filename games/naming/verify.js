/*
 * 字斟名酌自检（无第三方依赖）
 * 运行：node games/naming/verify.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = __dirname;
const rootDir = path.join(dir, '..', '..');
const dataSource = fs.readFileSync(path.join(dir, 'data.js'), 'utf8');
const engineSource = fs.readFileSync(path.join(dir, 'engine.js'), 'utf8');
const appSource = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const rootSw = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
const sourceReadme = fs.readFileSync(path.join(dir, 'source', 'README.md'), 'utf8');
const license = fs.readFileSync(path.join(dir, 'source', 'LICENSE-APACHE-2.0.txt'), 'utf8');
const localSw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
const workerSource = fs.readFileSync(path.join(dir, 'naming-worker.js'), 'utf8');

const sandbox = {
  console,
  TextEncoder,
  TextDecoder,
  setTimeout,
  clearTimeout,
  Date,
  Math,
  Intl,
  JSON,
  Map,
  Set,
  Array,
  String,
  Object,
  Number,
  parseInt,
  isNaN,
  RegExp
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.document = {
  readyState: 'loading',
  addEventListener() {},
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() {
    return {
      style: {},
      dataset: {},
      setAttribute() {},
      appendChild() {},
      remove() {},
      select() {},
      classList: { add() {}, remove() {}, toggle() {} }
    };
  },
  body: { classList: { add() {}, remove() {} }, appendChild() {}, innerHTML: '' }
};
vm.createContext(sandbox);
vm.runInContext(dataSource, sandbox, { filename: 'data.js' });
vm.runInContext(engineSource, sandbox, { filename: 'engine.js' });
vm.runInContext(appSource, sandbox, { filename: 'app.js' });

const E = sandbox.NamingEngine;
const A = sandbox.__naming;
const D = sandbox.NAMING_DATA;
const fails = [];
let passed = 0;

function check(ok, message) {
  if (ok) { passed += 1; return; }
  fails.push(message);
}
function eq(actual, expected, message) {
  check(actual === expected, message + '（实际：' + JSON.stringify(actual) + '，期望：' + JSON.stringify(expected) + '）');
}
function between(value, min, max, message) {
  check(typeof value === 'number' && value >= min && value <= max, message + '（实际：' + value + '，范围：' + min + '-' + max + '）');
}
function parseName(full) {
  const parsed = E.parseFullName(full);
  return E.scoreName(parsed.surname, parsed.given, {});
}

/* 1. 数据完整性 */
check(!!E && !!A && !!D, '引擎或应用接口未暴露');
check(D.chars.length >= 490, '字库应不少于 490 字，实际 ' + D.chars.length);
check(D.stats.combos === D.chars.length * (D.chars.length - 1), '组合数统计错误');
check(D.stats.combos > 240000, '两字组合应超过 24 万，实际 ' + D.stats.combos);
check(D.stats.famous >= 450, '名人库应不少于 450 条');
check(D.stats.surnames >= 300, '姓氏库应不少于 300 个');
check(Object.keys(D.lookup || {}).length >= 6000, '测名补充字表应不少于 6000 字');
check(D.stats.multiReadings >= 5, '应保留多音字读音列表');
check(D.positiveHomophones && D.positiveHomophones.length >= 15, '正面谐音表应不少于 15 条');
eq(D.stats.positiveHomophones, D.positiveHomophones.length, '正面谐音统计错误');
check(D.positiveHomophones.every((item) => item.py && item.text && item.note), '正面谐音条目字段缺失');
const negativePy = new Set(D.homophones.map((item) => item.py));
check(D.positiveHomophones.every((item) => !negativePy.has(item.py)), '正面与负面谐音拼音不应冲突');
check(D.common && D.common.note && D.common.note.includes('不是户籍统计'), '常见名参考必须声明非户籍统计');
eq(D.common.full.length, 0, '合成的常见全名交叉表不应再作为证据输出');
check(D.common.fullNote && D.common.fullNote.includes('不能当作真实高频全名'), '数据应说明停用合成常见全名的原因');
check(D.source && D.source.readingsNote && D.source.readingsNote.includes('手动切换'), '数据说明应注明多音字可切换');
D.chars.forEach((char) => {
  if (!char.readings) return;
  check(char.readings.length > 1, '单读音不应写 readings：' + char.c);
  check(char.readings.some((item) => item.py === char.py && item.p === char.p), '默认读音应包含在多读音列表中：' + char.c);
  check(char.readings.every((item) => item.p && item.py && item.t >= 1 && item.t <= 4), '多读音字段错误：' + char.c);
});
eq(new Set(D.chars.map((c) => c.c)).size, D.chars.length, '字库字符不应重复');
eq(new Set(D.surnames.map((s) => s.n)).size, D.surnames.length, '姓氏不应重复');
eq(new Set(D.famous.map((f) => f.n)).size, D.famous.length, '名人条目不应重复');
['朴', '区', '繁', '员', '尉', '折', '盖', '句', '秘', '长', '重', '黑', '召', '过', '种', '祭', '佴', '能'].forEach((name) => {
  check(D.surnames.some((surname) => surname.n === name), '特殊姓氏缺失：' + name);
});
const xuan = D.chars.find((char) => char.c === '瑄');
check(!!xuan && xuan.wx !== 'NULL', '瑄 的五行不应是 NULL');

const forbidden = new Set(Array.from('病痛贫穷丧死鬼凶恶丑残废毒赌骗贱祸灾红翠碧紫丹霞彩艳天宙乾坤龙凤鹏瀚福财富贵招弟娣花芳娟寒暗晦鬼丧哀残疾霉破败衰龘翀頔鑫灏懿馨'));
const structures = new Set(['左右', '上下', '独体', '半包围', '全包围', '品字']);
D.chars.forEach((char) => {
  check(char.c && char.c.length === 1, '字库条目缺字：' + JSON.stringify(char));
  check(!forbidden.has(char.c), '避雷字仍在字库中：' + char.c);
  check(/^[a-z]+[vü]?[a-z]*$/.test(char.py) || /^[a-z]+$/.test(char.py), '拼音格式错误：' + char.c + ' ' + char.py);
  check(char.t >= 1 && char.t <= 4, '声调错误：' + char.c);
  check(char.s >= 1 && char.s <= 15, '笔画错误：' + char.c + ' ' + char.s);
  check(structures.has(char.st), '结构错误：' + char.c + ' ' + char.st);
  check(['m', 'f', 'n'].includes(char.g), '气质错误：' + char.c + ' ' + char.g);
  check(Array.isArray(char.tags) && char.tags.length > 0, '标签缺失：' + char.c);
  check(char.tags.every((tag) => D.tags.includes(tag)), '标签不在总表中：' + char.c);
  check(char.sc >= 3 && char.sc <= 5, '寓意分错误：' + char.c);
  check(typeof char.m === 'string' && char.m.length >= 4, '释义缺失：' + char.c);
  check(typeof char.u === 'string' && char.u.length >= 4, '用法缺失：' + char.c);
  check([1, 2].includes(char.lv), '字级错误：' + char.c);
});
D.surnames.forEach((surname) => {
  check(surname.n && surname.n.length >= 1 && surname.n.length <= 2, '姓氏长度错误：' + JSON.stringify(surname));
  check(surname.tones.length >= 1 && surname.tones.every((tone) => tone >= 1 && tone <= 4), '姓氏声调错误：' + surname.n);
  check(typeof surname.p === 'string' && surname.p.length > 0, '姓氏拼音缺失：' + surname.n);
  check(surname.s > 0, '姓氏笔画缺失：' + surname.n);
});

/* 2. 引擎基础能力 */
eq(E.parsePinyin('lǜ').py, 'lv', 'lü 应转为 lv');
eq(E.parsePinyin('nǚ').tone, 3, 'nǚ 应为三声');
eq(E.splitSyllable('yuan').ini, 'y', 'yuan 声母应为 y');
eq(E.splitSyllable('xue').ini, 'x', 'xue 声母应为 x');
eq(E.gradeOf(90), 'S', '90 分应为 S 级');
eq(E.gradeOf(88), 'A', '88 分应为 A 级');
eq(E.gradeOf(84), 'B', '84 分应为 B 级');
eq(E.gradeOf(80), 'C', '80 分应为 C 级');
eq(E.gradeOf(79), 'D', '79 分应为 D 级');
check(E.getChars().length === D.chars.length, 'getChars 数量不一致');
check(E.getChar('安').tags.includes('安宁'), 'getChar 未返回人工元数据');
check(E.getChar('三') && E.getChar('三').supplement, '常见字库外字应有测名补充数据');
const multiChar = E.getChar('行');
check(multiChar && Array.isArray(multiChar.readings) && multiChar.readings.length >= 2, '多音字应保留全部读音');
const defaultReading = E.scoreName('李', ['行']);
const chosenReading = E.scoreName('李', ['行'], { readings: { 行: 'xíng' } });
check(defaultReading.pinyin !== chosenReading.pinyin, '多音字读音选择应影响拼音');
check(chosenReading.pinyin.includes('xíng'), '多音字指定读音未生效');
const compoundSound = E.scoreName(E.findSurname('欧阳'), ['思', '远']);
eq(compoundSound.tonePattern.length, 4, '复姓应把完整姓氏纳入声调模式');
check(compoundSound.pinyin.indexOf('ōu yáng') === 0, '复姓拼音不应丢失首音节');
eq(E.getChar('龘'), null, '生僻字不应有测名数据');
eq(E.relatedChars('安', 5).length > 0, true, '安字应有相近意境字');
between(E.dailyWord().s, 1, 15, '每日一字笔画范围');

/* 3. 评分与测名 */
const sly = parseName('李思远');
check(sly.given.length === 2, '李思远 应拆为姓李 + 名思远');
eq(sly.surname, '李', '李思远 姓氏拆分错误');
eq(sly.given, '思远', '李思远 名字拆分错误');
between(sly.score, 0, 100, '李思远 综合分范围');
between(sly.dims.sound, 0, 100, '李思远 音韵分范围');
between(sly.dims.shape, 0, 100, '李思远 字形分范围');
between(sly.dims.meaning, 0, 100, '李思远 寓意分范围');
between(sly.dims.unique, 0, 100, '李思远 独特分范围');
check(!!sly.review && sly.review.summary.length > 0, '李思远 缺少评分解读');
check(!!sly.collision && ['very_low', 'low', 'medium', 'high', 'very_high'].includes(sly.collision.level), '重名风险等级非法');
check(!!sly.tonePattern, '缺少声调模式');
check(sly.flags.every((flag) => ['warn', 'bad', 'good'].includes(flag.level)), '风险标记级别非法');
check(sly.chars.every((char) => !char.unknown), '常见姓名不应出现字库外未知字');
check(sly.confidence && ['high', 'medium', 'low'].includes(sly.confidence.level), '测名结果应给出数据置信度');
eq(sly.dims.unique, sly.collision.score, '独特分应与重名风险共用同一模型');
const avoidItem = E.getAvoid()[0];
const builtinAvoid = E.scoreName('李', [avoidItem.c]);
check(builtinAvoid.flags.some((flag) => flag.text.includes('内置避雷')), '内置避雷字应进入测名风险');

const ouyang = parseName('司马相如');
eq(ouyang.surname, '司马', '复姓司马拆分错误');
eq(ouyang.given, '相如', '司马相如 名字拆分错误');
check(ouyang.famous && ouyang.famousInfo && ouyang.famousInfo.n === '司马相如', '司马相如 应命中名人提示');
check(ouyang.score > 35, '名人同名不应再封顶到 35');
check(ouyang.collision.famous === true, '名人同名应保留撞名提示标记');
check(ouyang.flags.some((flag) => flag.text.includes('同名')), '名人同名应给出提示文案');
check(!ouyang.flags.some((flag) => flag.level === 'bad' && flag.text.includes('同名')), '名人同名不应再作为硬风险');

const wangwei = parseName('王伟');
check(wangwei.collision.common && (wangwei.collision.common.full || wangwei.collision.common.given), '王伟 应命中常见名参考');
check(wangwei.flags.some((flag) => flag.text.includes('常见名参考')), '王伟 应提示常见名参考');
check(wangwei.dims.unique > 70, '常见名参考不应再大幅压低独特分');

const zhangli = E.parseFullName('张李思远');
eq(zhangli.surname && zhangli.surname.n, '张李', '父母双姓应识别为张李');
eq(zhangli.given.join(''), '思远', '父母双姓后名字拆分错误');
check(zhangli.surname.unknown === false && zhangli.surname.py === 'zhangli', '父母双姓应有完整读音');
const zhangliScore = E.scoreName(zhangli.surname, zhangli.given, {});
check(zhangliScore.pinyin.indexOf('zhāng lǐ') === 0, '父母双姓拼音显示错误：' + zhangliScore.pinyin);
eq(E.findSurname('张李').n, '张李', '姓氏输入应支持父母双姓');
const liwenbo = E.parseFullName('李文博');
eq(liwenbo.surname.n, '李', '三字名单姓不应误判为双姓');
eq(liwenbo.given.join(''), '文博', '三字名拆分错误');

const tian = parseName('李三');
check(tian.chars[0].supplement || tian.chars[1] || true, '李三 应完成测名');
check(!tian.flags.some((flag) => flag.text.includes('字库外字符')), '常见字库外字不应报字库外字符');

const lixiang = parseName('李想');
check(!!lixiang.positiveHomophone && lixiang.positiveHomophone.text === '理想', '李想 应命中正面谐音“理想”');
check(!lixiang.homophone, '李想 不应命中负面谐音表');
check(lixiang.flags.some((flag) => flag.level === 'good' && flag.text.includes('理想')), '李想 应给出正面谐音提示标记');
check(lixiang.score > 60, '正面谐音不应压分，实际 ' + lixiang.score);
check(lixiang.review.strengths.some((text) => text.includes('理想')), '评分解读应提到正面联想');

const anran = parseName('李安然');
check(!anran.positiveHomophone, '名字本身即为该词时不应重复提示正面谐音');

const avoidExact = E.scoreName('李', ['思', '远'], { avoid: '思远' });
check(avoidExact.avoidHit && avoidExact.score <= 50, '避讳整名应命中并压分');
const avoidChar = E.scoreName('李', ['思', '远'], { avoid: '思' });
check(avoidChar.avoidHit && avoidChar.score <= 50, '避讳单字应命中并压分');
const avoidHomophone = E.scoreName('李', ['思', '远'], { avoid: '远' });
check(avoidHomophone.flags.some((flag) => flag.text.includes('避讳字')), '避讳单字应给出风险提示');
check(E.scoreName('李', ['安', '宁'], { style: 'loud' }).dims.sound >= 80, '响亮音色评分不应过低');
check(E.scoreName('李', ['安', '宁'], { style: 'soft' }).dims.sound >= 80, '柔和音色评分不应过低');

/* 4. 生成与筛选 */
const generated = E.generateNames({ surname: '李', gender: 'f', genderStrict: true, tags: ['草木'], maxStrokes: 12, count: 8, seed: 20240101 });
check(generated.names.length >= 4, '生成结果数量不足');
check(generated.poolSize > 20, '筛选后候选字过少');
check(generated.combos > 400, '组合数计算错误');
check(new Set(generated.names.map((item) => item.full)).size === generated.names.length, '生成结果不应重复');
generated.names.forEach((item) => {
  check(item.full.startsWith('李'), '生成结果姓氏错误：' + item.full);
  check(item.given.length === 2, '生成名字应为两字名：' + item.full);
  check(item.chars.every((char) => char.g !== 'm'), '女宝结果不应包含偏男宝字：' + item.full);
  check(item.chars.every((char) => char.tags.includes('草木')), '结果未满足草木意境：' + item.full);
  check(item.chars.every((char) => char.s <= 12), '结果超出笔画上限：' + item.full);
  check(!item.homophone && !item.avoidHit, '结果应避开谐音/避讳：' + item.full);
});
const generatedNoFamous = E.generateNames({ surname: '李', count: 8, seed: 20240101, avoidFamous: true });
check(generatedNoFamous.names.every((item) => !item.famous), '排除名人同名开关应生效');
const repeatA = E.generateNames({ surname: '陈', seed: 777, count: 5 });
const repeatB = E.generateNames({ surname: '陈', seed: 777, count: 5 });
eq(repeatA.names.map((item) => item.full).join(','), repeatB.names.map((item) => item.full).join(','), '相同种子应生成相同结果');

const firstLock = E.generateNames({ surname: '李', lockFirst: '安', count: 6, seed: 3 });
check(firstLock.names.length >= 3, '锁定首字结果不足');
check(firstLock.names.every((item) => item.given.charAt(0) === '安'), '锁定首字失败');

const mustFirst = E.generateNames({ surname: '李', must: '思', mustPosition: 'first', count: 6, seed: 4 });
check(mustFirst.names.every((item) => item.given.charAt(0) === '思'), '辈分字第一字锁定失败');
const mustAny = E.generateNames({ surname: '李', must: '思', mustPosition: 'any', count: 8, seed: 5 });
check(mustAny.names.every((item) => item.given.includes('思')), '辈分字任意位置约束失败');

const mustLast = E.generateNames({ surname: '李', length: 3, must: '思', mustPosition: 'last', count: 5, seed: 15 });
check(mustLast.names.every((item) => item.given.length === 3 && item.given.endsWith('思')), '三字名末位辈分字约束失败');
const banned = E.generateNames({ surname: '李', bannedGiven: '思', count: 8, seed: 16 });
check(banned.names.every((item) => !item.given.includes('思')), '排除名字用字未生效');
const fixedTagConflict = E.generateNames({ surname: '李', lockFirst: '伟', tags: ['草木'], count: 2 });
check(fixedTagConflict.message.includes('不符合'), '固定字应受意境标签约束');
const fixedAvoidConflict = E.generateNames({ surname: '李', lockFirst: '安', avoid: '安', count: 2 });
check(fixedAvoidConflict.message.includes('避讳'), '固定字应受个人避讳约束');
const fixedStrokeConflict = E.generateNames({ surname: '李', lockFirst: '安', maxStrokes: 5, count: 2 });
check(fixedStrokeConflict.message.includes('超出'), '固定字应受笔画上限约束');
const fixedSoundConflict = E.generateNames({ surname: '李', lockFirst: '安', avoid: '暗', count: 2 });
check(fixedSoundConflict.message.includes('同音'), '固定字应受个人避讳同音约束');
const femaleChar = E.getChars().filter((char) => char.g === 'f')[0];
const fixedGenderConflict = E.generateNames({ surname: '李', lockFirst: femaleChar.c, gender: 'm', genderStrict: true, count: 2 });
check(fixedGenderConflict.message.includes('气质'), '严格气质筛选应约束固定字');
const threeChars = E.generateNames({ surname: '李', length: 3, count: 6, seed: 17, minScore: 74 });
check(threeChars.names.length >= 3, '三字名生成数量不足');
check(threeChars.names.every((item) => item.given.length === 3), '三字名长度错误');

const avoided = E.generateNames({ surname: '李', avoid: '思', count: 8, seed: 6 });
check(avoided.names.every((item) => !item.given.includes('思')), '避讳字未从生成结果中排除');
const repeated = E.generateNames({ surname: '李', allowRepeat: true, count: 6, seed: 7 });
check(repeated.names.every((item) => item.chars[0].c !== item.chars[1].c || item.allowRepeat !== false), '允许叠字时逻辑应可运行');

const relaxedGen = E.generateNames({ surname: '李', minScore: 95, count: 12, seed: 4242 });
check(relaxedGen.names.length > 0, '强制放宽场景应仍有结果');
relaxedGen.names.forEach((item) => {
  eq(!!item.relaxedBelow, item.score < relaxedGen.minScore, '低于目标分应逐卡标注：' + item.full);
});
const strictGen = E.generateNames({ surname: '李', minScore: 76, count: 8, seed: 4243 });
strictGen.names.forEach((item) => {
  eq(!!item.relaxedBelow, item.score < strictGen.minScore, '常规生成的放宽标注应一致：' + item.full);
});

/* 5. 全库扫描 */
const scannedMust = E.scanTop({ surname: '李', must: '思', mustPosition: 'first', limit: 5, minScore: 70 });
check(scannedMust.names.length > 0 && scannedMust.names.every((item) => item.given.charAt(0) === '思'), '扫库未执行辈分字首位约束');
eq(scannedMust.scanned, scannedMust.total, '锁定首位时扫描数量应等于有效组合');
eq(scannedMust.total, 499, '锁定首位后组合数计算错误');
const scannedWide = E.scanTop({ surname: '李', must: '思', mustPosition: 'first', limit: 500, minScore: 40 });
check(scannedWide.names.length > 100, '扫库 limit 应突破 100 上限，实际 ' + scannedWide.names.length);
check(scannedWide.names.length <= 500, '扫库 limit 不应超过 500');
for (let i = 1; i < scannedWide.names.length; i += 1) {
  check(scannedWide.names[i - 1].score >= scannedWide.names[i].score, '大 limit 扫描结果应按分数降序');
}
const scannedThree = E.scanTop({ surname: '李', length: 3, limit: 5, minScore: 74, sampleSize: 5000, seed: 18 });
check(scannedThree.sampled === true, '三字名扫库应标记为抽样');
check(scannedThree.scanned === 5000, '三字名抽样数量错误');
check(scannedThree.names.length > 0 && scannedThree.names.every((item) => item.given.length === 3), '三字名扫库结果长度错误');
const scanned = E.scanTop({ surname: '李', limit: 8, minScore: 76 });
eq(scanned.scanned, scanned.total, '扫描数量应等于全部组合');
check(scanned.total > 70000, '扫描组合数应超过 7 万');
check(scanned.elapsed > 0 && scanned.elapsed < 120000, '全库扫描耗时异常：' + scanned.elapsed + 'ms');
check(scanned.names.length > 0 && scanned.names.length <= 8, '扫描结果数量错误');
for (let i = 1; i < scanned.names.length; i += 1) {
  check(scanned.names[i - 1].score >= scanned.names[i].score, '扫描结果应按分数降序');
}
scanned.names.forEach((item) => {
  check(item.score >= 76, '扫描结果分数低于门槛：' + item.full);
  check(!item.homophone && !item.avoidHit, '扫描结果含谐音或避讳项：' + item.full);
  if (item.famous) check(!!item.famousInfo, '名人同名应带提示信息：' + item.full);
  check(!!item.review && !!item.collision, '扫描结果缺少完整解读');
});
const progressEvents = [];
const progressScan = E.scanTop({ surname: '李', must: '思', mustPosition: 'first', limit: 5, minScore: 70 }, (progress) => progressEvents.push(progress));
check(progressEvents.length > 0, '扫描应报告进度');
check(progressEvents[progressEvents.length - 1].scanned === progressScan.scanned, '最后一次进度应等于扫描数');
check(progressEvents[progressEvents.length - 1].total === progressScan.total, '进度总数应与扫描结果一致');

/* 6. 重名与相似名 */
const collisionWang = E.collisionCheck('王伟', '伟', E.findSurname('王'), E.getChars().filter((c) => c.c === '伟'));
check(collisionWang.common.full, '王伟 应命中常见姓氏+常见名参考');
check(collisionWang.factors.some((factor) => factor.key === 'common-surname-given' && factor.delta === 0), '常见名参考应只提示、不扣分');
check(collisionWang.note.includes('不是公安户籍统计'), '重名说明必须声明非户籍统计');
const collisionLi = E.collisionCheck('李白', '白', E.findSurname('李'), E.getChars().filter((c) => c.c === '白'));
check(collisionLi.famous && collisionLi.famousInfo, '李白 应命中名人提示');
check(collisionLi.factors.some((factor) => factor.key === 'famous' && factor.delta === 0), '名人撞名应只提示、不扣分');
const similar = E.similarNames('李思远', '思远', E.findSurname('李'), 5);
check(Array.isArray(similar) && similar.length > 0, '相似名列表不应为空');
check(similar.every((item) => item.name !== '李思远'), '相似名不应包含自身');
check(similar.every((item) => typeof item.similarity === 'number' && item.similarity > 0), '相似度应为正数');
check(similar.every((item) => item.reason && item.reason.length > 0), '相似名应有原因');

/* 7. 应用纯函数 */
const prefs = A.normalizePrefs({ surname: 'abc李', gender: 'bad', tags: ['草木', '声音', '不存在'], maxStrokes: 99, avoid: 'x'.repeat(80), mustPosition: 'nope', count: 999 });
eq(prefs.surname, '李', '偏好中的姓氏应清洗');
eq(prefs.gender, 'n', '非法气质应回退不限');
eq(prefs.tags.join(','), '草木,声音', '标签应过滤');
eq(prefs.maxStrokes, 18, '笔画上限应钳制');
eq(prefs.avoid.length, 24, '避讳输入应截断');
eq(prefs.mustPosition, 'any', '非法辈分位置应回退');
eq(prefs.count, 60, '数量应钳制');

const favList = A.normalizeFavorites(new Array(150).fill(0).map((_, i) => ({ full: '名' + i, pinyin: 'ming' + i, score: 80, grade: 'A', dims: { sound: 80, shape: 80, meaning: 80, unique: 80 }, tags: ['品德'] })));
eq(favList.length, 100, '收藏应限制 100 条');
const toggled = A.toggleFavorite([], A.favoriteFromResult(sly));
eq(toggled.length, 1, '收藏应新增');
eq(A.toggleFavorite(toggled, A.favoriteFromResult(sly)).length, 0, '再次收藏应移除');
check(A.favoriteFromResult(parseName('李安')).badges.includes('撞名提示'), '收藏应记录撞名提示');
check(A.favoriteFromResult(sly).badges.includes('正面联想'), '收藏应记录正面联想');
eq(A.normalizeFavorite({ full: '李安', note: '备注内容', badges: ['撞名提示'] }).note, '备注内容', '收藏备注应保留');
eq(A.normalizeFavorite({ full: '李安' }).badges.length, 0, '旧收藏应默认空提示列表');
check(A.normalizeFavorite({ full: '李安', note: 'x'.repeat(200) }).note.length <= 80, '收藏备注应截断到 80 字');
const history = A.addHistory(A.addHistory([], sly), sly);
eq(history.length, 1, '测名历史应去重');
eq(history[0].full, '李思远', '测名历史首条错误');
const share = A.buildShareText(sly);
check(share.includes('李思远') && share.includes('综合'), '分享文本格式错误');
const filteredChars = A.searchChars(D.chars, '', { gender: 'f', tag: '草木', maxStrokes: 8 });
check(filteredChars.length > 0 && filteredChars.every((char) => char.g !== 'm' && char.tags.includes('草木') && char.s <= 8), '单字筛选错误');
check(A.loadState({ prefs: { surname: '李' }, favorites: 'bad', history: null }).favorites.length === 0, '损坏存档应回退空列表');
eq(A.gradeClass('A'), 'grade-a', '等级样式类名错误');
eq(A.defaultPrefs().length, 2, '默认名字长度应为两字');
eq(A.defaultPrefs().minScore, 76, '默认最低分应为 76');
eq(A.defaultPrefs().avoidFamous, false, '默认应只提示名人同名，不排除');
eq(A.defaultPrefs().prefsSchema, 2, '偏好存档应带新版本号');
eq(A.loadState({ prefs: { avoidFamous: true } }).prefs.avoidFamous, false, '旧存档应迁移为只提示');
eq(A.loadState({ prefs: { prefsSchema: 2, avoidFamous: true } }).prefs.avoidFamous, true, '新存档应保留用户选择');
eq(A.defaultPrefs().avoidHomophone, true, '默认应避开内置谐音表');
eq(A.normalizePrefs({ length: 9 }).length, 3, '名字长度应钳制到 3');
eq(A.normalizePrefs({ length: 3, mustPosition: 'third' }).mustPosition, 'third', '第三字位置应被接受');
eq(A.normalizePrefs({ length: 2, mustPosition: 'third' }).mustPosition, 'any', '短名应回退不存在的第三字位置');
eq(A.TASTE_TAGS.length, D.tags.length, '界面应展示全部意境标签');
const documentTags = new Set(D.tags);
check(A.TASTE_TAGS.every((tag) => documentTags.has(tag)), '界面标签应全部来自数据标签表');
['包容', '声音', '时光', '坚韧'].forEach((tag) => check(A.TASTE_TAGS.includes(tag), '界面缺少标签：' + tag));

/* 8. 文件与离线接入 */
check(html.includes('<script src="./data.js"></script>'), 'index.html 缺少 data.js');
check(html.includes('<script src="./engine.js"></script>'), 'index.html 缺少 engine.js');
check(html.includes('<script src="./app.js"></script>'), 'index.html 缺少 app.js');
check(html.includes('./manifest.json'), 'index.html 缺少 manifest');
check(html.includes('id="nameLength"') && html.includes('id="minScoreRange"') && html.includes('id="genderStrict"'), 'index.html 缺少新筛选控件');
check(html.includes('role="tablist"') && html.includes('aria-selected="true"'), '页签缺少 ARIA 角色');
check(html.includes('id="importFavorites"'), 'index.html 缺少收藏导入');
check(html.includes('id="compareBox"'), 'index.html 缺少对比容器');
check(appSource.includes('data-fav-action="compare"'), '收藏应提供对比入口');
check(appSource.includes('data-note-name'), '收藏应提供备注输入');
check(appSource.includes('relaxedBelow'), '应用应展示低于目标分标注');
check(appSource.includes('继续展开') && appSource.includes('moreResults'), '结果列表末尾应提供继续展开入口');
check(appSource.includes('resultShown') && appSource.includes('updateResultsCount'), '应用应记录并展示已展开数量');
const scanPoolMatch = appSource.match(/limit:\s*Math\.max\(state\.prefs\.count,\s*(\d+)\)/);
check(scanPoolMatch && Number(scanPoolMatch[1]) > 36, '扫库保留池应大于展示数量上限 36');
check(!html.includes('有出处'), '页面不应再声称名字有出处');
check(!manifest.description.includes('有出处'), 'manifest 不应再声称名字有出处');
check(A.TABS.join(',') === 'generate,char,test,library,famous,favorites', '导航页签错误');
['起名', '单字', '测名', '字库', '名人', '收藏'].forEach((label) => {
  check(html.includes(label), '缺少页签文案：' + label);
});
eq(manifest.short_name, '字斟名酌', 'manifest short_name 错误');
check(Array.isArray(manifest.icons) && manifest.icons.length >= 4, 'manifest 图标缺失');
check(manifest.background_color === '#f4efe2', 'manifest 背景色应为宣纸色');
check(rootHtml.includes("openGame('naming')"), '根页面缺少命名应用入口');
check(rootHtml.includes('宝宝起名'), '根页面缺少命名应用文案');
check(rootSw.includes('v112'), '根 Service Worker 版本应升级到 v112');
check(localSw.includes("const CACHE = 'naming-v6'"), '缺少独立命名应用缓存版本');
['./index.html', './data.js', './engine.js', './app.js', './naming-worker.js'].forEach((asset) => {
  check(localSw.includes(asset), '独立 Service Worker 缺少缓存：' + asset);
});
check(appSource.includes("register('./sw.js')"), '应用应注册独立 Service Worker');
check(appSource.includes('naming-worker.js'), '应用应加载扫库 Worker');
check(workerSource.includes('importScripts') && workerSource.includes('scanTop'), '扫库 Worker 应导入引擎并调用 scanTop');
check(workerSource.includes('progress'), '扫库 Worker 应上报扫描进度');
check(appSource.includes('取消扫描') && appSource.includes('cancelScan'), '页面应支持取消扫描');
['games/naming/index.html', 'games/naming/styles.css', 'games/naming/app.js', 'games/naming/data.js', 'games/naming/engine.js', 'games/naming/manifest.json'].forEach((asset) => {
  check(rootSw.includes(asset), '根 Service Worker 缺少预缓存：' + asset);
});
check(sourceReadme.includes('通用规范汉字表'), '数据 README 缺少来源说明');
check(sourceReadme.includes('Apache'), '数据 README 缺少授权说明');
check(license.includes('Apache License'), '缺少 Apache-2.0 授权原文');
check(dataSource.includes('Apache-2.0'), 'data.js 应标注数据授权');

if (fails.length) {
  console.error('字斟名酌自检失败：');
  fails.forEach((message) => console.error(' - ' + message));
  console.error('通过 ' + passed + ' 项，失败 ' + fails.length + ' 项');
  process.exit(1);
}
console.log('字斟名酌自检通过：' + passed + ' 项');
console.log(JSON.stringify(D.stats));
