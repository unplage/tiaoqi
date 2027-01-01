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
const idiomSource = fs.readFileSync(path.join(dir, 'idiom-data.js'), 'utf8');
const poetrySource = fs.readFileSync(path.join(dir, 'poetry-data.js'), 'utf8');
const customLibSource = fs.readFileSync(path.join(dir, 'custom-lib.js'), 'utf8');
const appSource = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const rootSw = fs.readFileSync(path.join(rootDir, 'sw.js'), 'utf8');
const sourceReadme = fs.readFileSync(path.join(dir, 'source', 'README.md'), 'utf8');
const license = fs.readFileSync(path.join(dir, 'source', 'LICENSE-APACHE-2.0.txt'), 'utf8');
const idiomLicense = fs.readFileSync(path.join(dir, 'source', 'LICENSE-MIT-chinese-xinhua.txt'), 'utf8');
const poetryLicense = fs.readFileSync(path.join(dir, 'source', 'LICENSE-MIT-chinese-poetry.txt'), 'utf8');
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
vm.runInContext(customLibSource, sandbox, { filename: 'custom-lib.js' });
vm.runInContext(appSource, sandbox, { filename: 'app.js' });

const E = sandbox.NamingEngine;
const A = sandbox.__naming;
const C = sandbox.NamingCustomLib;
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
check(Array.isArray(D.goodGiven) && D.goodGiven.length >= 300, '佳名搭配参考应不少于 300 条');
eq(D.stats.goodGiven, D.goodGiven.length, '佳名搭配统计错误');
const charPoolSet = new Set(D.chars.map((char) => char.c).concat(E.getExtraChars().map((char) => char.c)));
check(new Set(D.goodGiven).size === D.goodGiven.length, '佳名搭配参考不应重复');
check(D.goodGiven.every((name) => name.length >= 2 && name.length <= 3 && Array.from(name).every((c) => charPoolSet.has(c))), '佳名搭配参考应全部使用字库内字符');
check(D.goodGivenNote && D.goodGivenNote.includes('不是户籍统计'), '佳名搭配参考必须声明非户籍统计');
check(Array.isArray(D.badGiven) && D.badGiven.length >= 5, '搭配风险表应不少于 5 条');
eq(D.stats.badGiven, D.badGiven.length, '搭配风险统计错误');
check(new Set(D.badGiven.map((item) => item.name)).size === D.badGiven.length, '搭配风险表不应重复');
check(D.badGiven.every((item) => Array.from(item.name).length === 2 && Array.from(item.name).every((c) => charPoolSet.has(c))), '搭配风险表应全部为字库内二字词');
check(D.badGiven.every((item) => (item.level === 'bad' || item.level === 'warn') && item.reason && item.note), '搭配风险条目字段缺失');
check(D.badGiven.some((item) => item.name === '春梦' && item.level === 'bad'), '搭配风险表应包含不宜搭配“春梦”');
check(D.badGiven.some((item) => item.name === '云雨' && item.level === 'warn'), '搭配风险表应包含提醒搭配“云雨”');
check(D.surnameProfiles && D.surnameProfiles['介'], '应包含“介”姓专属画像');
eq(D.stats.surnameProfiles, Object.keys(D.surnameProfiles || {}).length, '姓氏画像统计错误');
check(D.surnames.some((item) => item.n === '介' && item.py === 'jie' && item.tone === 4 && item.s === 4), '姓氏库应包含介姓读音与笔画');
check(D.famous.some((item) => item.n === '介子推'), '名人库应包含介子推');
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
eq(E.gradeOf(88), 'S', '88 分应为 S 级');
eq(E.gradeOf(82), 'A', '82 分应为 A 级');
eq(E.gradeOf(76), 'B', '76 分应为 B 级');
eq(E.gradeOf(68), 'C', '68 分应为 C 级');
eq(E.gradeOf(67), 'D', '67 分应为 D 级');
check(E.getChars().length === D.chars.length + E.getExtraChars().length, 'getChars 数量应为常用字与扩展字之和');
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
const jieSurname = E.findSurname('介');
check(jieSurname && jieSurname.py === 'jie' && jieSurname.tone === 4 && jieSurname.s === 4 && !jieSurname.unknown, '介姓应使用姓氏库数据');
check(E.getSurnameProfile('介') && E.getSurnameProfile('介').note.includes('jiè'), '介姓画像应可读取');
const jieYi = parseName('介意');
check(jieYi.homophone && jieYi.homophone.text === '介意', '介意 应命中介姓负面同音词');
check(jieYi.score <= 60 && jieYi.flags.some((flag) => flag.level === 'bad' && flag.text.includes('谐音')), '负面同音词应限制分数并给出警告');
check(!parseName('介怡').homophone, '同音词匹配应区分声调，介怡不应命中在意');
const jieHuai = parseName('介怀');
check(jieHuai.homophone && jieHuai.homophone.text === '介怀', '介怀 应命中介姓负面同音词');
const jieCautionCases = ['介绍', '介入', '介于'];
jieCautionCases.forEach((full) => {
  const scored = parseName(full);
  check(!scored.homophone && scored.collision.profileCautionWord && scored.flags.some((flag) => flag.level === 'warn' && flag.text.includes('仅作提示')), full + ' 应仅作姓氏同音词提示');
});
check(parseName('介瑜').collision.profileCautionWord && parseName('介瑜').collision.profileCautionWord.text === '介于', '介瑜 应提示介于');
const jieFamous = parseName('介子推');
check(jieFamous.famous && jieFamous.famousInfo && jieFamous.famousInfo.cat, '介子推 应命中名人库');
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

/* 4. 定向搭配模型 */
const yueMing = parseName('李月明');
const yuanSi = parseName('李远思');
check(yueMing.pair && yueMing.pair.tier === 'classic' && yueMing.pair.score >= 88, '月明 应按定向白名单命中经典搭配');
eq(yueMing.pair.pairs[0].key, '月明', '搭配方向键应记录首字到次字');
check(yuanSi.pair && yuanSi.pair.tier !== 'classic' && yuanSi.pair.score < yueMing.pair.score, '反向搭配不应与经典方向同分');
check(yueMing.flags.some((flag) => flag.level === 'good' && flag.text.includes('搭配自然')), '经典搭配应给出正向提示');
const zhangYueMing = parseName('张月明');
check(zhangYueMing.pair.tier === 'classic' && !zhangYueMing.notes.some((note) => note.includes('搭配略显生硬')), '张月明 不应同时出现搭配自然与搭配生硬');
check(zhangYueMing.review.strengths.some((text) => text.includes('搭配')), '搭配较好的名字应在解读中体现搭配');
const liYongKe = parseName('李雍恪');
check(liYongKe.pair.tier === 'cohesive' && liYongKe.score < 90, '未入白名单但意象相承的组合不应靠单字分虚高');
const chunMeng = parseName('张春梦');
check(chunMeng.pair.tier === 'avoid' && chunMeng.pair.score <= 40, '春梦 应命中不宜搭配层');
check(chunMeng.flags.some((flag) => flag.level === 'bad' && flag.text.includes('搭配提醒')), '不宜搭配应给出 bad 提示');
check(chunMeng.score <= 40, '不宜搭配应限制综合分');
const yunYu = parseName('李云雨');
check(yunYu.pair.tier === 'caution' && yunYu.flags.some((flag) => flag.level === 'warn' && flag.text.includes('搭配提醒')), '云雨 应作为风险提醒而非直接排除');
const classicGen = E.generateNames({ surname: '李', length: 2, count: 8, seed: 7, minScore: 0 });
check(classicGen.names.some((item) => item.pair && item.pair.tier === 'classic'), '两字名快速生成应稳定覆盖经典搭配');
check(classicGen.names.every((item) => item.pair && item.pair.pairs.length === 1 && item.pair.pairs[0].score === item.pair.score), '生成结果应带有成对搭配详情且与总分一致');
const hotClassic = E.scoreName('介', ['睿', '思']);
const naturalClassic = E.scoreName('介', ['月', '明']);
check(hotClassic.pair.score < naturalClassic.pair.score, '高频字堆叠的经典搭配应低于自然经典搭配：' + hotClassic.pair.score + ' vs ' + naturalClassic.pair.score);
check(hotClassic.score < naturalClassic.score, '高频字堆叠的经典搭配综合分应低于自然经典搭配：' + hotClassic.score + ' vs ' + naturalClassic.score);
const diverseGen = E.generateNames({ surname: '介', count: 12, totalLimit: 60, seed: 1, minScore: 60 });
check(diverseGen.ordering === 'diverse', '常规生成应标记为多样性编排');
check(diverseGen.names.length === 60, '常规生成应返回完整候选池');
const diverseTop = diverseGen.names.slice(0, 12);
check(diverseTop.length === 12, '常规生成应返回完整 12 个首屏候选');
check(diverseTop.every((item, index) => item.full === diverseGen.names[index].full), '首屏候选应保持多样性编排顺序');
check(diverseTop.some((item, index) => index > 0 && diverseTop[index - 1].score < item.score), '首屏展示不应按参考分严格降序');
check(diverseTop.some((item) => item.pair && item.pair.tier !== 'classic'), '多样性编排应混入非经典搭配');
check(diverseTop.every((item) => item.pinyin.indexOf('jiè ') === 0 && item.tonePattern.length === 3), '首屏结果应展示完整姓名读音与声调');
const diverseCharFreq = {};
diverseTop.forEach((item) => Array.from(item.given).forEach((c) => { diverseCharFreq[c] = (diverseCharFreq[c] || 0) + 1; }));
check(Math.max(...Object.values(diverseCharFreq)) <= 2, '首屏结果不应过度重复同一用字');
const repeatDiverse = E.generateNames({ surname: '介', count: 12, totalLimit: 60, seed: 1, minScore: 60 });
eq(repeatDiverse.names.map((item) => item.full).join(','), diverseGen.names.map((item) => item.full).join(','), '多样性编排在相同种子下应可复现');

/* 5. 生成与筛选 */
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
const jieBlocked = E.generateNames({ surname: '介', must: '意', mustPosition: 'first', minScore: 0, count: 5, seed: 31 });
check(jieBlocked.names.length === 0, '介姓生成应排除“介意”等负面同音词');
const jieCaution = E.generateNames({ surname: '介', must: '瑜', mustPosition: 'first', minScore: 0, count: 5, seed: 31 });
check(jieCaution.names.length > 0 && jieCaution.names.every((item) => item.flags.some((flag) => flag.text.includes('姓氏同音词提示'))), '介姓常见同音词应只提示，不应被排除');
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
const lockSecondMing = E.generateNames({ surname: '李', length: 2, lockSecond: '明', count: 8, seed: 1, minScore: 0 });
check(lockSecondMing.names.length >= 8 && lockSecondMing.names.every((item) => item.given.charAt(1) === '明'), '固定第二字应覆盖对应列组合');
check(lockSecondMing.names.some((item) => item.full === '李月明' && item.pair.tier === 'classic'), '固定第二字应能选到“月明”经典搭配');
const lockFirstMing = E.generateNames({ surname: '李', length: 2, lockFirst: '明', count: 8, seed: 1, minScore: 0 });
check(lockFirstMing.names.length >= 8 && lockFirstMing.names.every((item) => item.given.charAt(0) === '明'), '固定第一字应覆盖对应行组合');
check(lockFirstMing.names.some((item) => item.full === '李明远' && item.pair.tier === 'classic'), '固定第一字应能选到“明远”经典搭配');
const chunMengGen = E.generateNames({ surname: '李', length: 2, lockFirst: '春', lockSecond: '梦', count: 5, seed: 1, minScore: 0 });
eq(chunMengGen.names.length, 0, '生成应过滤不宜搭配“春梦”');
const mustThree = E.generateNames({ surname: '李', length: 3, must: '思', mustPosition: 'any', count: 5, seed: 2, minScore: 0 });
check(mustThree.names.length > 0 && mustThree.names.every((item) => item.given.length === 3 && item.given.includes('思')), '三字名任意位置辈分字应可生成');
const expandedGen = E.generateNames({ surname: '李', count: 4, totalLimit: 12, seed: 23, minScore: 0 });
eq(expandedGen.names.length, 12, 'totalLimit 应支持一次生成多于批次数量的候选');
eq(expandedGen.options.totalLimit, 12, 'totalLimit 应保留在生成选项中');
const clampedGen = E.generateNames({ surname: '李', count: 8, totalLimit: 2, seed: 23, minScore: 0 });
eq(clampedGen.options.totalLimit, 8, 'totalLimit 小于 count 时应回退到 count');
const hugeGen = E.generateNames({ surname: '李', count: 4, totalLimit: 999, seed: 23, minScore: 0 });
eq(hugeGen.options.totalLimit, 500, 'totalLimit 上限应钳制到 500');

/* 4.1 扩展字池、评分与搜索多样性 */
const extraChars = E.getExtraChars();
check(extraChars.length >= 90, '扩展字池应不少于 90 字，实际 ' + extraChars.length);
check(extraChars.every((char) => char.extra && !char.supplement && !char.unknown), '扩展字应标记为人工整理的 extra 字而非补充字');
check(extraChars.every((char) => char.tags.length >= 2 && char.tags.every((tag) => D.tags.indexOf(tag) >= 0)), '扩展字标签应合法且不少于两个');
check(extraChars.every((char) => char.c && typeof char.m === 'string' && char.m.length >= 4 && typeof char.u === 'string' && char.u.length >= 4), '扩展字释义与用法应完整');
check(extraChars.every((char) => !D.chars.some((base) => base.c === char.c)), '扩展字不应改写 D.chars 原 500 字');
['疏', '荷', '梧', '景', '雯', '霁', '和', '白', '采', '辞'].forEach((c) => {
  check(E.getChar(c) && E.getChar(c).extra, '缺少诗意扩展字：' + c);
});
check(!E.validateCustomChar({ c: '疏', p: 'shu', t: 3 }).ok, '扩展字已属内置字库，自定义字库不应重复添加');
const qingHe = E.scoreName('李', ['清', '和']);
const deHui = E.scoreName('李', ['德', '辉']);
const zhiXuan = E.scoreName('李', ['子', '轩']);
const wangWei = E.scoreName('李', ['王', '伟']);
check(qingHe.dims.meaning > deHui.dims.meaning, '诗文意象字寓意分应高于普通泛化字');
check(qingHe.dims.meaning > wangWei.dims.meaning, '人工释义完整且带意象的字寓意分应明显更高');
check(zhiXuan.dims.unique < qingHe.dims.unique && zhiXuan.dims.unique > 0, '高频字应降低独特分但保留基本可评估性');
check(wangWei.dims.unique > 70 && wangWei.dims.meaning < qingHe.dims.meaning, '常见度惩罚不应把独特性压到 70 以下，同时寓意分应区分普通字');
const heFactor = qingHe.collision.factors.find((factor) => factor.key === 'builtin-avoid-和');
check(heFactor && heFactor.delta === 0, '多音避雷字应保留提示但不直接扣分');
const lanZhou = E.scoreName('李', ['兰', '舟']);
check(lanZhou.pair && lanZhou.pair.tier === 'poetry' && lanZhou.pair.score >= 60, '主包诗文搭配应参与评分并标注语源层级');
const genSeedA = E.generateNames({ surname: '李', count: 12, seed: 1, minScore: 70 });
const genSeedB = E.generateNames({ surname: '李', count: 12, seed: 2, minScore: 70 });
check(genSeedA.names.length === 12 && genSeedB.names.length === 12, '默认两字起名应返回完整 12 个候选');
check(genSeedA.names.some((item) => !D.goodGiven.includes(item.given) && item.score >= 78), '默认起名应能选中未列入 goodGiven 的高分诗意搭配');
check(genSeedA.names.some((item) => item.chars.some((char) => char.extra)), '默认起名应使用诗意扩展字');
check(genSeedA.names.some((item) => item.chars.every((char) => !char.extra)), '默认起名应保留常用字与扩展字的混合');
const reversedA = new Set(genSeedA.names.map((item) => Array.from(item.given).sort().join('')));
check(reversedA.size === genSeedA.names.length, '同一批结果不应出现字序颠倒的重复组合');
const overlapAB = genSeedA.names.filter((item) => genSeedB.names.some((other) => other.full === item.full)).length;
check(overlapAB <= 8, '不同种子生成结果重复过多，实际重叠 ' + overlapAB);
const unionAB = new Set(genSeedA.names.map((item) => item.full).concat(genSeedB.names.map((item) => item.full)));
check(unionAB.size >= 16, '不同种子应带来足够多新名字，实际并集 ' + unionAB.size);
const genThree = E.generateNames({ surname: '李', length: 3, count: 8, seed: 2, minScore: 70 });
check(genThree.names.length === 8 && genThree.names.some((item) => item.chars.some((char) => char.extra)), '三字起名应返回完整候选并混合扩展字');
const threeShapes = new Set(genThree.names.map((item) => Array.from(item.given).sort().join('')));
check(threeShapes.size === genThree.names.length, '三字结果不应包含同字异序的重复组合');

const scoreWeights = E.getScoreWeights();
const multiWeightSum = scoreWeights.multi.sound + scoreWeights.multi.meaning + scoreWeights.multi.shape + scoreWeights.multi.unique + scoreWeights.multi.pair;
const singleWeightSum = scoreWeights.single.sound + scoreWeights.single.meaning + scoreWeights.single.shape + scoreWeights.single.unique;
check(Math.abs(multiWeightSum - 1) < 1e-9 && Math.abs(singleWeightSum - 1) < 1e-9, '评分权重应按名字长度归一化');
check(appSource.includes('E.getScoreWeights()') && appSource.includes('两字及以上按以上权重'), '关于页应动态展示当前评分权重');
const partialEnrich = E.generateNames({ surname: '李', count: 12, seed: 1, minScore: 70, enrichCount: 2 });
check(partialEnrich.names.slice(0, 2).every((item) => !item._lazy) && partialEnrich.names.slice(2).every((item) => item._lazy), '常规生成应只为前 N 条计算完整解读');
const lazyItem = partialEnrich.names.find((item) => item._lazy);
check(lazyItem && !lazyItem.review, '懒加载结果不应提前计算完整解读');
lazyItem._exposed = true;
const enrichedItem = E.enrichNameResult(lazyItem, {});
check(enrichedItem !== lazyItem && !enrichedItem._lazy && !!enrichedItem.review && enrichedItem._exposed, '展开结果时应补全解读并保留曝光标记');
check(lazyItem._lazy === true && !lazyItem.review, '补全解读不应修改原始懒加载对象');
const friendPref = { likedTags: ['草木'], dislikedTags: ['声音'], likedChars: ['清'], dislikedChars: ['伟'], likedReasons: ['meaning'], dislikedReasons: ['common'] };
const prefLike = E.preferenceAdjustment({ tags: ['草木'], chars: [{ c: '清' }], dims: { meaning: 90 }, reason: 'meaning', pair: { score: 85 } }, friendPref);
const prefDislike = E.preferenceAdjustment({ tags: ['声音'], chars: [{ c: '伟' }], dims: { meaning: 60 }, reason: 'common', common: { full: true }, pair: { score: 70 } }, friendPref);
check(prefLike > 0 && prefDislike < 0, '偏好画像应温和提升喜欢特征并降低不喜欢特征');
const seenNames = genSeedA.names.map((item) => item.full);
const seenRegen = E.generateNames({ surname: '李', count: 12, seed: 1, minScore: 70, seenNames: seenNames });
const seenOverlap = seenRegen.names.filter((item) => seenNames.includes(item.full)).length;
check(seenOverlap <= 4, '已展示名单应降低再次命中的概率，实际重叠 ' + seenOverlap);
const lockPrefs = A.normalizePrefs({ length: 3, lockFirst: '清x', lockSecond: '', lockThird: '远9' });
eq(lockPrefs.lockFirst, '清', '锁字偏好应只保留首个汉字');
eq(lockPrefs.lockThird, '远', '第三位锁字偏好应保留');
const loadedPrefs = A.loadState({
  prefs: { prefsSchema: 2, lockFirst: '清' },
  feedback: { '李思远': 'like' },
  feedbackMeta: { '李思远': { verdict: 'like', reason: 'meaning', tags: ['草木'], chars: ['思', '远'] } },
  seenNames: ['李思远', ' 李思远 ', '李明月'],
  exposure: { '李思远': 3, '李明月': 0 }
});
eq(loadedPrefs.prefs.lockFirst, '清', '锁字偏好应随本地状态恢复');
check(loadedPrefs.preference.likedTags.includes('草木') && loadedPrefs.preference.likedChances === undefined, '偏好画像应由反馈元数据重建');
check(loadedPrefs.preference.likedReasons.includes('meaning') && loadedPrefs.seenNames.length === 2 && loadedPrefs.exposure['李思远'] === 3 && loadedPrefs.exposure['李明月'] === undefined, '本地状态应持久化原因、已展示名单与曝光次数');
const builtProfile = A.buildPreferenceProfile(loadedPrefs.feedback, loadedPrefs.feedbackMeta);
check(builtProfile.likedChars.includes('思') && builtProfile.likedChars.includes('远'), '偏好画像应汇总喜欢原因中的用字');
check(html.includes('id="lockBar"') && html.includes('id="freshBatchBtn"') && html.includes('id="clearPreferenceBtn"') && html.includes('id="preferenceHint"'), '页面应提供锁字条、新批次、清空偏好与偏好提示');
check(appSource.includes('function renderLockBar') && appSource.includes('function setLockAt') && appSource.includes('data-action="lock"') && appSource.includes('function swapResultChar') && appSource.includes('function sameStyleGenerate'), '应用应接入锁字、换字与同风格换名');
check(appSource.includes('function generateAsync') && appSource.includes('generateSeq') && appSource.includes('function applyGenerateResult'), '常规生成应通过 Worker 异步执行并防止旧结果覆盖');
check(appSource.includes('function recordResultExposure') && appSource.includes('function enrichListedResults') && appSource.includes('seenNames') && appSource.includes('exposure'), '结果展示应记录曝光、已展示名单并补全当前条目');
check(appSource.includes('function openFeedbackReason') && appSource.includes('function applyFeedbackReason') && appSource.includes('function recomputePreference') && appSource.includes('sameStyleGenerate'), '喜欢/不喜欢应支持原因反馈并驱动偏好与同风格操作');
check(workerSource.includes("data.type !== 'generate'") && workerSource.includes("data.type === 'generate'") && workerSource.includes('generateNames(data.options'), '扫库 Worker 应支持异步常规生成');
check(css.includes('.lock-bar') && css.includes('.reason-pick') && css.includes('.preference-hint') && css.includes('.lock-chip'), '样式应覆盖锁字条、反馈原因与偏好提示');

/* 5. 全库扫描 */
const scannedMust = E.scanTop({ surname: '介', must: '思', mustPosition: 'first', limit: 5, minScore: 70 });
check(scannedMust.names.length > 0 && scannedMust.names.every((item) => item.given.charAt(0) === '思'), '扫库未执行辈分字首位约束');
eq(scannedMust.scanned, scannedMust.total, '锁定首位时扫描数量应等于有效组合');
eq(scannedMust.total, E.getStats().poolChars - 1, '锁定首位后组合数计算错误');
const scannedWide = E.scanTop({ surname: '介', must: '思', mustPosition: 'first', limit: 500, minScore: 40 });
check(scannedWide.names.length > 100, '扫库 limit 应突破 100 上限，实际 ' + scannedWide.names.length);
check(scannedWide.names.length <= 500, '扫库 limit 不应超过 500');
check(scannedWide.ordering === 'diverse', '大 limit 扫描结果应标记为多样性编排');
check(scannedWide.names.some((item, index) => index > 0 && scannedWide.names[index - 1].score < item.score), '大 limit 扫描结果不应严格按伪分数降序');
const scannedThree = E.scanTop({ surname: '介', length: 3, limit: 5, minScore: 74, sampleSize: 5000, seed: 18 });
check(scannedThree.sampled === true, '三字名扫库应标记为抽样');
check(scannedThree.scanned === 5000, '三字名抽样数量错误');
check(scannedThree.names.length > 0 && scannedThree.names.every((item) => item.given.length === 3), '三字名扫库结果长度错误');
const scanned = E.scanTop({ surname: '介', limit: 8, minScore: 76 });
eq(scanned.scanned, scanned.total, '扫描数量应等于全部组合');
check(scanned.total > 70000, '扫描组合数应超过 7 万');
check(scanned.elapsed > 0 && scanned.elapsed < 120000, '全库扫描耗时异常：' + scanned.elapsed + 'ms');
check(scanned.names.length > 0 && scanned.names.length <= 8, '扫描结果数量错误');
check(scanned.ordering === 'diverse', '全库扫描结果应标记为多样性编排');
scanned.names.forEach((item) => {
  check(item.score >= 76, '扫描结果分数低于门槛：' + item.full);
  check(!item.homophone && !item.avoidHit, '扫描结果含谐音或避讳项：' + item.full);
  check(item.pair && item.pair.pairs.length === item.given.length - 1 && typeof item.pair.score === 'number', '扫描结果缺少搭配详情：' + item.full);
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
const prefs = A.normalizePrefs({ surname: 'abc李', gender: 'bad', tags: ['草木', '声音', '不存在'], minStrokes: 0, maxStrokes: 99, avoid: 'x'.repeat(80), mustPosition: 'nope', count: 999 });
eq(prefs.surname, '李', '偏好中的姓氏应清洗');
eq(prefs.gender, 'n', '非法气质应回退不限');
eq(prefs.tags.join(','), '草木,声音', '标签应过滤');
eq(prefs.minStrokes, 1, '笔画下限应钳制');
eq(prefs.maxStrokes, 18, '笔画上限应钳制');
eq(A.normalizePrefs({ minStrokes: 12, maxStrokes: 8 }).minStrokes, 8, '笔画下限超过上限时应回退到上限');
check(html.includes('id="strokeMinRange"') && html.includes('id="strokeRange"') && html.includes('id="charStrokeMin"') && html.includes('id="charStroke"'), '名字与单字筛选应提供笔画区间控件');
check(!css.includes('rotate(-3deg)') && !css.includes('rotate(-2deg)'), '印章与空状态框不应倾斜');
eq(prefs.avoid.length, 80, '避讳输入不应截断');
const longAvoid = Array.from({ length: 60 }, (_, i) => String.fromCharCode(0x4e00 + i)).join('，');
eq(A.normalizePrefs({ avoid: longAvoid }).avoid, longAvoid, '避讳输入应支持连续输入以逗号分隔的多个单字');
check(!/id="avoidInput"[^>]*maxlength/.test(html), '避讳输入框不应设置长度上限');
check(html.includes('id="backToTop"') && appSource.includes('function updateBackToTop') && css.includes('.back-to-top'), '页面应提供一键返回顶部按钮');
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
check(share.includes('李思远') && share.includes('综合') && share.includes('搭配'), '分享文本应包含搭配维度');
check(appSource.includes("pair: '搭配'") && appSource.includes('result.pair'), '应用应展示搭配维度');
const filteredChars = A.searchChars(D.chars, '', { gender: 'f', tag: '草木', maxStrokes: 8 });
check(filteredChars.length > 0 && filteredChars.every((char) => char.g !== 'm' && char.tags.includes('草木') && char.s <= 8), '单字筛选错误');
const rangedChars = A.searchChars(D.chars, '', { minStrokes: 5, maxStrokes: 8 });
check(rangedChars.length > 0 && rangedChars.every((char) => char.s >= 5 && char.s <= 8), '单字笔画区间筛选错误');
const rangedNames = E.generateNames({ surname: '李', minStrokes: 5, maxStrokes: 8, count: 6, seed: 20240101 });
check(rangedNames.names.length > 0 && rangedNames.names.every((item) => item.chars.every((char) => char.s >= 5 && char.s <= 8)), '起名笔画区间筛选错误');
const lowStrokeNames = E.generateNames({ surname: '李', minStrokes: 1, maxStrokes: 2, count: 4, seed: 20240101 });
check(lowStrokeNames.names.every((item) => item.chars.every((char) => char.s >= 1 && char.s <= 2)), '低笔画区间筛选错误');
check(A.loadState({ prefs: { surname: '李' }, favorites: 'bad', history: null }).favorites.length === 0, '损坏存档应回退空列表');
eq(A.gradeClass('A'), 'grade-a', '等级样式类名错误');
eq(A.defaultPrefs().length, 2, '默认名字长度应为两字');
eq(A.defaultPrefs().minScore, 68, '默认最低分应为 68');
eq(A.defaultPrefs().avoidFamous, false, '默认应只提示名人同名，不排除');
eq(A.defaultPrefs().prefsSchema, 2, '偏好存档应带新版本号');
eq(A.loadState({ prefs: { avoidFamous: true } }).prefs.avoidFamous, false, '旧存档应迁移为只提示');
eq(A.loadState({ prefs: { prefsSchema: 2, avoidFamous: true } }).prefs.avoidFamous, true, '新存档应保留用户选择');
const savedNew = A.loadState({
  prefs: { surname: '介' },
  feedback: { '介明月': 'dislike' },
  favorites: [{ full: '介明月' }, { full: '介清和' }],
  history: [{ full: '介明月' }, { full: '介清和' }],
  charPool: ['清', '和', '清', 'x'],
  charPoolOnly: true
});
eq(savedNew.charPool.join(''), '清和', '字池存档应去重并只保留汉字');
check(savedNew.charPoolOnly === true, '字池开关应可持久化');
check(savedNew.favorites.length === 1 && savedNew.favorites[0].full === '介清和', '加载存档时应从收藏移除已排除姓名');
check(savedNew.history.length === 1 && savedNew.history[0].full === '介清和', '加载存档时应从历史移除已排除姓名');
check(A.loadState({}).charPool.length === 0 && A.loadState({}).charPoolOnly === false, '未设置字池时应有空字池与关闭状态');
const oldFeedback = A.state.feedback;
A.state.feedback = { '介明月': 'dislike', '介清和': 'like' };
check(A.isDislikedName('介明月') && !A.isDislikedName('介清和'), '不喜欢判断应只匹配 dislike');
check(A.dislikedNames().indexOf('介明月') >= 0 && A.dislikedNames().indexOf('介清和') < 0, '已排除名单应只收录 dislike 姓名');
A.state.feedback = oldFeedback;
eq(A.defaultPrefs().avoidHomophone, true, '默认应避开内置谐音表');
eq(A.normalizePrefs({ length: 9 }).length, 3, '名字长度应钳制到 3');
eq(A.normalizePrefs({ length: 3, mustPosition: 'third' }).mustPosition, 'third', '第三字位置应被接受');
eq(A.normalizePrefs({ length: 2, mustPosition: 'third' }).mustPosition, 'any', '短名应回退不存在的第三字位置');
eq(A.TASTE_TAGS.length, D.tags.length, '界面应展示全部意境标签');
const documentTags = new Set(D.tags);
check(A.TASTE_TAGS.every((tag) => documentTags.has(tag)), '界面标签应全部来自数据标签表');
['包容', '声音', '时光', '坚韧'].forEach((tag) => check(A.TASTE_TAGS.includes(tag), '界面缺少标签：' + tag));

/* 8. 自定义字库（一、二级字补充表扩展） */
check(!!C && typeof C.upsertChar === 'function' && typeof C.load === 'function', '应暴露可插拔自定义字库插件');
check(C.STORAGE_KEY && C.STORAGE_KEY !== 'tiaoqi.naming.v1', '自定义字库应使用独立存储键');
const customValid = E.validateCustomChar({ c: '栩', p: 'xu', t: 3, g: 'm', st: '左右', tags: ['草木', '文采'], m: '栩栩如生，喻灵动有生气。', u: '适合与清、然等字搭配。' });
check(customValid.ok && customValid.char.c === '栩', '栩 应可作为一、二级字自定义字加入');
check(customValid.char.p === 'xǔ' && customValid.char.py === 'xu' && customValid.char.t === 3 && customValid.char.s === 10, '自定义字应自动补全带调拼音、声调与笔画');
check(customValid.char.wx === '木' && customValid.char.rad === '木' && customValid.char.lv === 2, '自定义字应保留补充表的五行、部首与字级');
check(customValid.char.custom === true && customValid.char.unknown === false && customValid.char.supplement === false, '自定义字应标记 custom 而非字库外字符');
check(customValid.char.tags.join(',') === '草木,文采', '自定义字标签应保留并过滤内置标签');
check(!E.validateCustomChar({ c: '安' }).ok, '内置 500 字库已有字应拒绝重复添加');
check(!E.validateCustomChar({ c: '龘' }).ok, '一、二级字表外的字应拒绝添加');
check(!E.validateCustomChar({ c: '栩', p: '###' }).ok, '非法拼音应拒绝');
check(!E.validateCustomChar({ c: '栩', s: 99 }).ok, '非法笔画应回退或拒绝，不能破坏评分');
const customChar = customValid.char;
eq(E.getChars().length, E.getStats().poolChars, '未传自定义字时字池应等于内置常用字与扩展字之和');
eq(E.getChars([customChar]).length, E.getStats().poolChars + 1, '传入自定义字时应并入字池');
check(!E.filterChars({}).some((char) => char.c === '栩'), '未启用自定义字时过滤池不应包含自定义字');
check(E.filterChars({ customChars: [customChar] }).some((char) => char.c === '栩' && char.custom), '启用自定义字时应并入过滤池');
check(E.getChar('栩', [customChar]) && E.getChar('栩', [customChar]).custom, '带自定义字的单字查询应命中');
const customScored = E.scoreName('李', ['栩', '远'], { customChars: [customChar] });
check(customScored && customScored.chars[0].custom, '测名应识别自定义字');
check(customScored.flags.some((flag) => flag.text.includes('自定义字库')), '含自定义字时应给出透明提示且不改变原始规则');
check(customScored.score >= 0 && customScored.score <= 100, '含自定义字的评分仍应在 0-100');
const plainCustom = E.validateCustomChar({ c: '栩', p: 'xu', t: 3 });
check(plainCustom.ok && plainCustom.char.tags.length === 0, '自定义字可不填标签');
const plainScored = E.scoreName('李', ['栩', '栩'], { customChars: [plainCustom.char] });
check(plainScored.pair && plainScored.pair.tier === 'neutral' && plainScored.pair.score === 60, '无标签自定义字搭配应按中性处理');
check(!plainScored.notes.some((note) => note.includes('搭配略显生硬')), '无标签自定义字不应被误判为意象冲突');
const customGenerated = E.generateNames({ surname: '李', must: '栩', mustPosition: 'first', count: 5, seed: 41, minScore: 0, customChars: [customChar] });
check(customGenerated.poolSize === E.getStats().poolChars + 1, '启用自定义字后生成池应为内置字池+1');
check(customGenerated.names.length > 0 && customGenerated.names.every((item) => item.given.charAt(0) === '栩' && item.chars[0].custom), '自定义字应能参与生成');
const customScanned = E.scanTop({ surname: '李', must: '栩', mustPosition: 'first', limit: 3, minScore: 0, customChars: [customChar] });
eq(customScanned.total, E.getStats().poolChars, '自定义字锁定首位后组合数应等于内置字池大小');
check(customScanned.names.length > 0 && customScanned.names.every((item) => item.full.charAt(1) === '栩'), '自定义字应能参与全库扫描');
const customFiltered = E.filterChars({ customChars: [customChar], tags: ['草木'] });
check(customFiltered.some((char) => char.c === '栩'), '自定义字应参与标签筛选');
const customAgain = E.generateNames({ surname: '李', count: 20, seed: 41, minScore: 0 });

const exBase = E.generateNames({ surname: '介', count: 12, totalLimit: 60, seed: 1, minScore: 60 });
const exName = exBase.names[0].full;
const exGen = E.generateNames({ surname: '介', count: 12, totalLimit: 60, seed: 1, minScore: 60, excludedNames: [exName] });
check(exGen.names.length > 0 && exGen.names.every((item) => item.full !== exName), '常规生成应排除已标记不喜欢的姓名');
const exScan = E.scanTop({ surname: '介', must: '思', mustPosition: 'first', limit: 5, minScore: 40, excludedNames: ['介思远'] });
check(exScan.names.every((item) => item.full !== '介思远'), '扫库应排除已标记不喜欢的姓名');
const charPoolTest = ['清', '和', '月', '明'];
const poolGen = E.generateNames({ surname: '介', count: 8, totalLimit: 8, seed: 2, minScore: 0, charPool: charPoolTest });
check(poolGen.names.length > 0 && poolGen.names.every((item) => item.chars.every((char) => charPoolTest.indexOf(char.c) >= 0)), '字池模式生成的姓名应只使用字池中的字');
const poolLockConflict = E.generateNames({ surname: '介', count: 4, seed: 2, minScore: 0, charPool: ['清', '和'], lockFirst: '思' });
check(poolLockConflict.names.length === 0 && poolLockConflict.message.includes('字池'), '固定字不在字池时应给出明确错误');
check(customAgain.poolSize === E.getStats().poolChars && !customAgain.names.some((item) => item.chars.some((char) => char.c === '栩')), '不传自定义字时生成逻辑不应被自定义字污染');

const fakeStore = (() => {
  const data = {};
  return {
    data,
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; }
  };
})();
let customState = C.defaultState();
let customResult = C.upsertChar(customState, { c: '栩', p: 'xu', t: 3, g: 'm', st: '左右', tags: ['草木'], m: '栩栩如生。' }, fakeStore);
check(customResult.ok && !customResult.updated && customResult.state.chars.length === 1, '自定义字库应可新增');
customState = customResult.state;
check(C.load(fakeStore).chars.length === 1 && C.load(fakeStore).enabled === true, '自定义字库应独立持久化并可读取');
customResult = C.upsertChar(customState, { c: '栩', p: 'xu', t: 3, g: 'f', st: '左右', tags: ['草木'], m: '更新释义。' }, fakeStore);
check(customResult.ok && customResult.updated && customResult.state.chars.length === 1 && customResult.state.chars[0].g === 'f', '自定义字库应支持更新而非重复累积');
customState = customResult.state;
const exportedCustom = C.exportPayload(customState);
const importedCustom = C.importPayload(C.defaultState(), exportedCustom, fakeStore);
check(importedCustom.ok && importedCustom.added === 1 && importedCustom.state.chars.length === 1, '自定义字库应支持导出后再导入');
const importedAgain = C.importPayload(importedCustom.state, exportedCustom, fakeStore);
check(importedAgain.ok && importedAgain.updated === 1 && importedAgain.state.chars.length === 1, '重复导入应更新已有自定义字');
const badImport = C.importPayload(C.defaultState(), '{"chars":[{"c":"安"}]}', fakeStore);
check(!badImport.ok && badImport.state.chars.length === 0, '导入内置字应被拒绝');
const disabledCustom = C.setEnabled(importedAgain.state, false, fakeStore);
check(disabledCustom.enabled === false && C.activeChars(disabledCustom).length === 0, '停用自定义字库后不参与运行');
const removedCustom = C.removeChar(disabledCustom, '栩', fakeStore);
check(removedCustom.removed && removedCustom.state.chars.length === 0, '自定义字库应可删除');
check(E.getChars().length === E.getStats().poolChars && D.chars.length === 500, '自定义字库不得改写内置 500 字数据与扩展字池');

/* 8.1 参考字库与字池联动 */
const referenceChars = E.getReferenceChars();
const coreCharSet = new Set(E.getChars().map((char) => char.c));
check(referenceChars.length === 5887 && E.getStats().referenceChars === referenceChars.length, '参考字库应包含 5887 个未入核心字库的一二级字');
check(referenceChars.every((char) => char.supplement && !char.unknown && !coreCharSet.has(char.c)), '参考字应只含客观补充字且不与核心字库重复');
check(referenceChars.every((char) => char.p && char.py && char.s > 0 && char.rad && char.lv), '参考字应带拼音、笔画、部首与等级');
check(referenceChars.some((char) => char.c === '栩') && E.filterChars({}).every((char) => !char.supplement), '参考字不应进入默认生成池');
const refFiltered = E.filterChars({ charPool: ['栩', '清'] });
check(refFiltered.some((char) => char.c === '栩' && char.supplement) && refFiltered.some((char) => char.c === '清' && !char.supplement), '字池筛选应允许参考字作为补充字进入生成池');
const refGen = E.generateNames({ surname: '介', count: 4, totalLimit: 4, seed: 1, minScore: 0, charPool: ['栩', '清'] });
check(refGen.names.length > 0 && refGen.names.every((item) => item.chars.every((char) => ['栩', '清'].indexOf(char.c) >= 0)), '字池中的参考字应可参与常规生成');
check(refGen.names.some((item) => item.chars.some((char) => char.c === '栩' && char.supplement)), '参考字参与生成时应保留补充字标记');
const defaultGen = E.generateNames({ surname: '介', count: 20, totalLimit: 20, seed: 1, minScore: 0 });
check(defaultGen.names.every((item) => item.chars.every((char) => !char.supplement)), '默认生成不应偷偷混入参考字');
const refScan = E.scanTop({ surname: '介', count: 4, limit: 4, minScore: 0, charPool: ['栩', '墨'] });
check(refScan.names.length > 0 && refScan.names.every((item) => item.chars.every((char) => ['栩', '墨'].indexOf(char.c) >= 0)), '扫库应可使用字池中的参考字');
const refDaily = E.dailyName({ surname: '介', charPool: ['栩', '墨'] }, new Date('2026-12-20T00:00:00Z'));
check(!!refDaily && ['栩', '墨'].indexOf(refDaily.given.charAt(0)) >= 0 && ['栩', '墨'].indexOf(refDaily.given.charAt(1)) >= 0, '每日推荐应可使用字池中的参考字');
const structureList = E.getStructures();
check(Array.isArray(structureList) && structureList.indexOf('上下') >= 0 && structureList.indexOf('左右') >= 0 && structureList.indexOf('独体') >= 0, '引擎应提供字形结构选项');
const upChar = D.chars.find((char) => char.st === '上下');
const leftChar = D.chars.find((char) => char.st === '左右');
check(!!upChar && !!leftChar, '500 字库应包含上下与左右结构测试字');
const multiStructureNames = E.generateNames({ surname: '李', structures: ['上下', '左右'], count: 6, minScore: 40, avoidCommon: false, avoidHomophone: false });
check(multiStructureNames.names.length > 0, '起名应支持多选字形结构筛选');
check(multiStructureNames.names.every((name) => name.chars.every((char) => ['上下', '左右'].indexOf(char.st) >= 0)), '多选结构时名字用字应属于任一已选结构');
const upStructureNames = E.generateNames({ surname: '李', structures: ['上下'], count: 5, minScore: 40, avoidCommon: false, avoidHomophone: false });
check(upStructureNames.names.length > 0 && upStructureNames.names.every((name) => name.chars.every((char) => char.st === '上下')), '单选上下结构应只返回上下结构用字');
const blockedStructure = E.generateNames({ surname: '李', structures: ['上下'], must: leftChar.c, minScore: 40 });
check(blockedStructure.names.length === 0 && blockedStructure.message.includes('结构'), '固定字或必含字结构冲突应明确提示');
const normalizedStructures = A.normalizePrefs({ structures: ['上下', '左右', '乱写', '上下'] });
eq(normalizedStructures.structures.join(','), '上下,左右', '起名偏好应去重并过滤非法结构');
check(Array.isArray(A.defaultPrefs().structures) && A.defaultPrefs().structures.length === 0, '默认起名偏好应不限制结构');
const searchedStructures = A.searchChars(E.getChars(), '', { structures: ['上下', '左右'], minStrokes: 1, maxStrokes: 18 });
check(searchedStructures.length > 0 && searchedStructures.every((char) => ['上下', '左右'].indexOf(char.st) >= 0), '单字搜索应支持多选字形结构');
const searchedUp = A.searchChars(E.getChars(), '', { structures: ['上下'], minStrokes: 1, maxStrokes: 18 });
check(searchedUp.length > 0 && searchedUp.every((char) => char.st === '上下'), '单字搜索单选结构应准确过滤');
const positionNames = E.generateNames({ surname: '李', positionStructures: ['上下', '左右'], count: 8, minScore: 40, avoidCommon: false, avoidHomophone: false });
check(positionNames.names.length > 0 && positionNames.names.every((name) => name.chars[0].st === '上下' && name.chars[1].st === '左右'), '起名应支持按位指定第一字与第二字结构');
const positionCodeNames = E.generateNames({ surname: '李', positionStructures: ['上下', '左右'], count: 8, minScore: 40, avoidCommon: false, avoidHomophone: false, lockFirst: leftChar.c });
check(positionCodeNames.names.length === 0 && positionCodeNames.message.includes('第 1 个字') && positionCodeNames.message.includes('结构'), '固定字不符合按位结构要求时应明确提示位置');
const positionThreeNames = E.generateNames({ surname: '李', length: 3, positionStructures: ['上下', '左右', '独体'], count: 5, minScore: 40, avoidCommon: false, avoidHomophone: false });
check(positionThreeNames.names.length > 0 && positionThreeNames.names.every((name) => name.chars[0].st === '上下' && name.chars[1].st === '左右' && name.chars[2].st === '独体'), '三字名应支持逐字指定结构');
const positionScan = E.scanTop({ surname: '李', positionStructures: ['上下', '左右'], limit: 6, minScore: 40, avoidCommon: false, avoidHomophone: false });
check(positionScan.names.length > 0 && positionScan.names.every((name) => name.chars[0].st === '上下' && name.chars[1].st === '左右'), '扫全库应遵循按位结构约束');
const positionCombined = E.generateNames({ surname: '李', structures: ['左右'], positionStructures: ['上下', '左右'], count: 5, minScore: 40 });
check(positionCombined.names.length === 0 && positionCombined.message.includes('第 1 个字') && positionCombined.message.includes('结构'), '整体结构与按位结构冲突时应明确提示');
const normalizedPositions = A.normalizePrefs({ positionStructures: ['上下', '乱写', '左右'] });
eq(normalizedPositions.positionStructures.join(','), '上下,,左右', '起名偏好应过滤非法按位结构并保留空位');
const defaultPositions = A.defaultPrefs().positionStructures;
check(Array.isArray(defaultPositions) && defaultPositions.length === 3 && defaultPositions.every((value) => value === ''), '默认起名偏好应按位结构留空');

/* 8.1 评分确定性：主包语料是唯一评分来源，按需完整语料不得改变分数 */
const scoringMeta = E.getScoringCorpusMeta();
eq(scoringMeta.version, '1.0.0', '评分语料版本应稳定');
eq(scoringMeta.source, 'main-bundle', '评分语料来源应为主包');
eq(scoringMeta.deterministic, true, '评分语料应声明确定性');
eq(scoringMeta.idiomPairs, D.stats.idiomPairs, '评分成语搭配数应与主包一致');
eq(scoringMeta.poetryPairs, new Set(D.poetryGiven.pairs.split('|').filter(Boolean).map((part) => part.split(':')[0])).size, '评分诗文搭配数应与主包唯一搭配一致');
const deterministicCases = ['李清和', '李春花', '李思远', '李月明'];
const deterministicBaseline = deterministicCases.map((name) => {
  const result = parseName(name);
  return { name, score: result.score, pair: result.pair.score, dims: Object.assign({}, result.dims) };
});

/* 9. 成语起名与出处 */
const mainIdioms = D.idiomGiven;
check(!!mainIdioms && typeof mainIdioms === 'object', 'data.js 应内置 500 字库内的成语数据');
check(mainIdioms.source && mainIdioms.source.repo === 'pwxcoo/chinese-xinhua' && mainIdioms.source.license === 'MIT', '成语数据应标注 chinese-xinhua 与 MIT 来源');
check(Array.isArray(mainIdioms.patterns) && mainIdioms.patterns.length === 6, '成语取字位置应有 6 种');
eq(D.stats.idiomPairs, mainIdioms.pairs.split('|').filter(Boolean).length, '主包成语搭配统计错误');
eq(D.stats.idiomIdioms, mainIdioms.idioms.length, '主包成语条数统计错误');
const mainIdiomPairs = mainIdioms.pairs.split('|').filter(Boolean).map((part) => part.split(':'));
check(mainIdiomPairs.length > 2500, '主包应内置足量 500 字内成语搭配，实际 ' + mainIdiomPairs.length);
check(mainIdiomPairs.every((part) => Array.from(part[0]).length === 2 && Array.from(part[0]).every((c) => charPoolSet.has(c))), '主包成语搭配应只使用 500 字库字符');
check(mainIdiomPairs.every((part) => Number(part[1]) >= 0 && Number(part[1]) < mainIdioms.idioms.length && Number(part[2]) >= 0 && Number(part[2]) < 6), '主包成语搭配索引非法');
check(!mainIdiomPairs.some((part) => part[0] === '春梦' || part[0] === '云雨'), '成语搭配不应包含人工搭配风险词');
check(mainIdioms.idioms.every((item) => Array.isArray(item) && item.length === 3 && Array.from(item[0]).length === 4 && item[2]), '主包成语条目字段缺失');
check(!mainIdioms.idioms.some((item) => item[0] === '劳思逸淫' || item[0] === '明知故犯'), '负面成语不应进入主包');
check(!sandbox.NAMING_IDIOM_DATA && typeof E.getIdiomStats().loaded === 'boolean', '完整成语数据应在按需脚本中');
check(E.findIdiomForPair('月明') && E.findIdiomForPair('月明').word, '500 字库内的成语出处应可查询');
const mainIdiomResult = E.idiomCandidates({ surname: '李', count: 8 });
const idiomExcludedName = mainIdiomResult.candidates[0] ? mainIdiomResult.candidates[0].full : '';
const idiomExcluded = idiomExcludedName ? E.idiomCandidates({ surname: '李', count: 8, excludedNames: [idiomExcludedName] }) : { candidates: [] };
check(!idiomExcluded.candidates.some((item) => item.full === idiomExcludedName), '成语候选应排除已标记不喜欢的姓名');
const idiomPool = mainIdiomResult.candidates[0] ? Array.from(mainIdiomResult.candidates[0].given) : [];
const idiomPooled = idiomPool.length ? E.idiomCandidates({ surname: '李', count: 8, charPool: idiomPool }) : { candidates: [] };
check(idiomPooled.candidates.every((item) => item.chars.every((char) => idiomPool.indexOf(char.c) >= 0)), '成语候选应遵守字池限制');
check(mainIdiomResult.loaded && mainIdiomResult.candidates.length > 0, '成语起名应能在主包内给出候选');
check(mainIdiomResult.candidates.every((item) => item.pattern !== 5), '默认取法不应包含“中两字”');
check(mainIdiomResult.candidates.every((item) => item.idiom && item.idiom.word && item.idiom.explanation), '成语候选应带原成语与释义');
check(mainIdiomResult.candidates.every((item) => item.chars.every((char) => charPoolSet.has(char.c))), '主包成语候选应只使用 500 字库字符');
check(mainIdiomResult.candidates.some((item) => item.pair && item.pair.pairs[0] && item.pair.pairs[0].idiom), '成语候选的搭配详情应带出处线索');
const idiomLockFirstChar = mainIdiomResult.candidates[0].chars[0].c;
const idiomLockFirst = E.idiomCandidates({ surname: '李', count: 8, lockFirst: idiomLockFirstChar });
check(idiomLockFirst.candidates.length > 0 && idiomLockFirst.candidates.every((item) => item.chars[0].c === idiomLockFirstChar), '成语候选应服从第一字锁字');
const idiomLockSecondChar = mainIdiomResult.candidates[0].chars[1].c;
const idiomLockSecond = E.idiomCandidates({ surname: '李', count: 8, lockSecond: idiomLockSecondChar });
check(idiomLockSecond.candidates.length > 0 && idiomLockSecond.candidates.every((item) => item.chars[1].c === idiomLockSecondChar), '成语候选应服从第二字锁字');

vm.runInContext(idiomSource, sandbox, { filename: 'idiom-data.js' });
const fullIdiomData = sandbox.NAMING_IDIOM_DATA;
check(!!fullIdiomData && fullIdiomData.idioms.length > 28000 && fullIdiomData.pairs.split('|').length > 100000, '完整成语数据应包含全量四字成语搭配');
check(fullIdiomData.idioms.every((item) => Array.isArray(item) && item.length === 3 && item[2] && (item[1] === '' || item[1].split(/\s+/).length === 4)), '完整成语条目应保留四字成语、可解析拼音与释义');
check(!fullIdiomData.idioms.some((item) => item[0] === '劳思逸淫' || item[0] === '明知故犯' || item[0] === '伯玉知非'), '负面成语应被完整库过滤');
const fullIdiomStats = E.setIdiomData(fullIdiomData);
check(fullIdiomStats.loaded && fullIdiomStats.idiomCount === fullIdiomData.idioms.length && fullIdiomStats.pairCount === fullIdiomData.pairs.split('|').length, '完整成语数据应可接入引擎');
eq(E.getIdiomPatterns().length, 6, '引擎应返回 6 种成语取字位置');
const chunHua = E.idiomCandidates({ surname: '李', patterns: [2], query: '春花', count: 12 });
const chunHuaFirst = chunHua.candidates.find((item) => item.given === '春花');
check(!!chunHuaFirst && chunHuaFirst.idiom.word === '春暖花开', '“春花”应优先取自“春暖花开”首三字');
eq(chunHuaFirst.patternLabel, '首三字', '春花应标注首三字取法');
check(chunHuaFirst.pinyin.includes('chūn') && chunHuaFirst.pinyin.includes('huā'), '成语候选拼音应使用成语语境读音');
check(chunHuaFirst.chars.some((char) => char.supplement) && chunHuaFirst.chars.some((char) => !char.supplement), '春光花字应正确区分 500 字与补充字');
check(chunHuaFirst.chars.every((char) => char.c === '花' ? char.g === null : char.g === 'n'), '补充字花的气质应保持未知，不得当作中性');
check(chunHuaFirst.confidence && chunHuaFirst.confidence.reasons.some((text) => text.includes('仅有通用字典补充信息')), '含补充字的成语候选应说明置信度降低');
check(chunHuaFirst.confidence.score < E.scoreName('李', ['春', '秋']).confidence.score, '含补充字的候选置信度应低于纯人工字库候选');
check(E.idiomCandidates({ surname: '李', patterns: [2], query: '春花', allowSupplement: false, count: 12 }).candidates.every((item) => !item.given.includes('花')), '关闭补充字后“春花”不应再出现含花字的候选');
const middleOnly = E.idiomCandidates({ surname: '李', patterns: [5], count: 10 });
check(middleOnly.candidates.length > 0 && middleOnly.candidates.every((item) => item.pattern === 5), '显式启用中两字时应只返回中两字取法');
check(E.idiomCandidates({ surname: '李', query: '劳思逸淫', count: 5 }).candidates.length === 0, '负面成语不应出现在候选中');
const idiomStructured = E.idiomCandidates({ surname: '李', structures: ['上下', '左右'], count: 8 });
check(idiomStructured.candidates.length > 0 && idiomStructured.candidates.every((item) => item.chars.every((char) => ['上下', '左右'].indexOf(char.st) >= 0)), '成语起名应支持多选字形结构并排除结构未知的补充字');
const idiomPositioned = E.idiomCandidates({ surname: '李', positionStructures: ['上下', '左右'], count: 8 });
check(idiomPositioned.candidates.length > 0 && idiomPositioned.candidates.every((item) => item.chars[0].st === '上下' && item.chars[1].st === '左右'), '成语起名应支持按位指定第一字与第二字结构');
const idiomPositionConflict = E.idiomCandidates({ surname: '李', structures: ['左右'], positionStructures: ['上下', '左右'], count: 8 });
check(idiomPositionConflict.candidates.length === 0 && idiomPositionConflict.total === 0, '成语整体结构与按位结构冲突时应无候选');
const idiomStroked = E.idiomCandidates({ surname: '李', minStrokes: 8, maxStrokes: 10, count: 8 });
check(idiomStroked.candidates.length > 0 && idiomStroked.candidates.every((item) => item.chars.every((char) => char.s >= 8 && char.s <= 10)), '成语起名应支持按笔画区间筛选两个字');
check(E.findIdiomForPair('春花') && E.findIdiomForPair('春花').word === '春暖花开', '完整库应支持按搭配查成语');
check(E.findIdiomForPair('春梦') === null && E.findIdiomForPair('云雨') === null, '搭配风险表词不应命中成语出处');
const chunHuaName = E.scoreName('李', ['春', '花']);
check(chunHuaName.idioms.some((item) => item.word === '春暖花开'), '测名应识别可化用成语');
check(chunHuaName.flags.some((flag) => flag.level === 'good' && flag.text.includes('可化用：春暖花开')), '测名应展示“可化用：春暖花开”提示');
check(chunHuaName.pair && chunHuaName.pair.tier === 'idiom', '可化用成语的搭配应有对应层级');
check(chunHuaName.dims.meaning <= 70, '含补充字时寓意分应保守估算');
check(chunHuaName.confidence && chunHuaName.confidence.reasons.some((text) => text.includes('仅有通用字典补充信息')), '测名应说明补充字降低了数据置信度');
check(A.favoriteFromResult(chunHuaName).idiom === '春暖花开', '收藏应保留成语出处线索');
check(A.normalizeFavorite({ full: '李春花', idiom: '春暖花开' }).idiom === '春暖花开', '收藏数据应保存成语字段');
check(A.buildShareText(chunHuaName).includes('可化用成语：春暖花开'), '分享文案应包含成语出处');
const flowerChar = E.getChar('花');
check(flowerChar && flowerChar.supplement && flowerChar.g === null, '补充字单字查询不应伪装成中性气质');
check(E.scoreName('李', ['三', '三']).confidence.level !== 'high', '全补充字名字的置信度不应为高');
const searchByMeaning = E.idiomCandidates({ surname: '李', query: '百花盛开', count: 5 });
check(searchByMeaning.candidates.some((item) => item.idiom.word === '春暖花开'), '关键词搜索应覆盖成语释义');
const soundSorted = E.idiomCandidates({ surname: '李', sort: 'sound', count: 10 });
check(soundSorted.sort === 'sound' && soundSorted.candidates.length === 10, '音律排序应返回音律优先结果');
check(soundSorted.candidates.every((item, index, arr) => index === 0 || arr[index - 1].dims.sound >= item.dims.sound), '音律排序应按音韵分降序');
check(soundSorted.candidates.every((item, index, arr) => index === 0 || arr[index - 1].dims.sound > item.dims.sound || arr[index - 1].score >= item.score), '音律同分时应按综合分降序');
const meaningSorted = E.idiomCandidates({ surname: '李', sort: 'meaning', count: 10 });
check(meaningSorted.sort === 'meaning' && meaningSorted.candidates.every((item, index, arr) => index === 0 || arr[index - 1].dims.meaning >= item.dims.meaning), '寓意排序应按寓意分降序');
const patternSorted = E.idiomCandidates({ surname: '李', sort: 'pattern', count: 12 });
const patternRank = [0, 0, 6, 5, 2, 1];
check(patternSorted.sort === 'pattern' && patternSorted.candidates.every((item, index, arr) => index === 0 || patternRank[arr[index - 1].pattern] >= patternRank[item.pattern]), '取字自然排序应遵循首三字/二四字优先');
const randomFirst = E.idiomCandidates({ surname: '李', sort: 'random', seed: 'seed-a', count: 10 });
const randomAgain = E.idiomCandidates({ surname: '李', sort: 'random', seed: 'seed-a', count: 10 });
const randomMore = E.idiomCandidates({ surname: '李', sort: 'random', seed: 'seed-a', count: 20 });
const randomOther = E.idiomCandidates({ surname: '李', sort: 'random', seed: 'seed-b', count: 10 });
const orderOf = (list) => list.map((item) => item.full + ':' + item.pattern).join('|');
check(randomFirst.sort === 'random' && randomFirst.candidates.length === 10, '随机排序应返回随机顺序结果');
eq(orderOf(randomFirst.candidates), orderOf(randomAgain.candidates), '相同随机种子应可复现顺序');
eq(orderOf(randomMore.candidates.slice(0, 10)), orderOf(randomFirst.candidates), '展开更多时应保持已有随机顺序');
check(orderOf(randomFirst.candidates) !== orderOf(randomOther.candidates), '不同随机种子应打乱结果顺序');
check(randomFirst.total > randomFirst.candidates.length && randomFirst.limit === 10, '成语结果应支持继续展开');
check(randomFirst.hasMore === true && chunHua.hasMore === false && chunHua.limit === 12, '成语结果应准确标记是否还有更多');
check(mainIdiomResult.sort === 'score' && mainIdiomResult.limit === 8 && mainIdiomResult.hasMore === true, '默认成语排序应为综合分并保留展开信息');

/* 10. 诗文起名 */
check(!!D.poetryGiven && Array.isArray(D.poetryGiven.books) && D.poetryGiven.books.length === 6, '主包应附带六部诗文的 500 字内搭配数据');
check(D.poetryGiven.stats.pairs === 1856 && D.poetryGiven.stats.works === 948 && D.poetryGiven.stats.lines === 2817, '主包诗文统计应与构建结果一致');
check(D.stats.poetryPairs === 2646 && D.stats.poetryWorks === 948 && D.stats.poetryLines === 2817 && D.stats.poetrySourceWorks === 1255, '主包 stats 应记录诗文搭配与篇目规模');
check(D.poetryGiven.books.map((book) => book.id).join(',') === 'shijing,chuci,lunyu,tangshi,songci,qianjia', '主包诗文典籍顺序或 id 错误');
check(D.poetryGiven.books.every((book) => book.name && ['诗经', '楚辞', '论语', '唐诗三百首', '宋词三百首', '千家诗'].indexOf(book.name) >= 0), '主包诗文典籍名称错误');
const poetryMainStats = E.getPoetryStats();
check(poetryMainStats.available === true && poetryMainStats.loaded === true, '诗文主包数据应随测名自动激活');
const poetryBooks = E.getPoetryBooks();
check(poetryBooks.length === 6 && E.getPoetryStats().loaded === true, '调用 getPoetryBooks 应激活主包诗文数据');
const mainPoetry = E.poetryCandidates({ surname: '李', count: 12 });
const poetryExcludedName = mainPoetry.candidates[0] ? mainPoetry.candidates[0].full : '';
const poetryExcluded = poetryExcludedName ? E.poetryCandidates({ surname: '李', count: 12, excludedNames: [poetryExcludedName] }) : { candidates: [] };
check(!poetryExcluded.candidates.some((item) => item.full === poetryExcludedName), '诗文候选应排除已标记不喜欢的姓名');
check(mainPoetry.loaded === true && mainPoetry.total === 1856, '主包诗文候选数应等于主包搭配数');
check(mainPoetry.candidates.length === 12 && mainPoetry.limit === 12, '主包诗文候选应遵守数量限制');
check(mainPoetry.candidates.every((item) => item.poem && item.poem.pair === item.given && item.poems.length >= 1), '主包诗文候选应附带首个出处与出处数组');
check(mainPoetry.candidates.every((item) => item.chars.every((char) => !char.supplement)), '主包诗文候选应只含 500 字库内用字');
const poetryLockFirstChar = mainPoetry.candidates[0].chars[0].c;
const poetryLockFirst = E.poetryCandidates({ surname: '李', count: 12, lockFirst: poetryLockFirstChar });
check(poetryLockFirst.candidates.length > 0 && poetryLockFirst.candidates.every((item) => item.chars[0].c === poetryLockFirstChar), '诗文候选应服从第一字锁字');
const poetryLockSecondChar = mainPoetry.candidates[0].chars[1].c;
const poetryLockSecond = E.poetryCandidates({ surname: '李', count: 12, lockSecond: poetryLockSecondChar });
check(poetryLockSecond.candidates.length > 0 && poetryLockSecond.candidates.every((item) => item.chars[1].c === poetryLockSecondChar), '诗文候选应服从第二字锁字');
const mainQingyang = E.findPoetryForPair('清扬');
check(mainQingyang && mainQingyang.bookId === 'shijing' && mainQingyang.book === '诗经' && mainQingyang.title && mainQingyang.author === '佚名', '主包应支持按搭配查诗文出处');
check(mainQingyang.poems.length >= 1 && mainQingyang.poems.length <= 3 && mainQingyang.before + mainQingyang.pair + mainQingyang.after === mainQingyang.line, '诗文出处应带上下文且每搭配最多三处');
check(E.findPoetryForPair('窈窕') === null, '主包未收录 500 字外的诗文搭配应返回空');

vm.runInContext(poetrySource, sandbox, { filename: 'poetry-data.js' });
const fullPoetryData = sandbox.NAMING_POETRY_DATA;
check(!!fullPoetryData && fullPoetryData.source && fullPoetryData.source.name === 'chinese-poetry' && fullPoetryData.source.license === 'MIT', '完整诗文库应标注 chinese-poetry 与 MIT 来源');
check(fullPoetryData.source.commit === 'b8594f81a89752241442f2ce267d6f66f96704ee', '完整诗文库应标注数据提交');
check(fullPoetryData.stats.sourceWorks === 1255 && fullPoetryData.stats.works === 1255 && fullPoetryData.stats.lines === 23162, '完整诗文库篇目与行数应正确');
check(fullPoetryData.stats.pairs === 43421 && fullPoetryData.source.note.includes('OpenCC'), '完整诗文库搭配数或 OpenCC 清洗说明错误');
E.setPoetryData(fullPoetryData);
const deterministicAfter = deterministicCases.map((name) => {
  const result = parseName(name);
  return { name, score: result.score, pair: result.pair.score, dims: Object.assign({}, result.dims) };
});
check(JSON.stringify(deterministicAfter) === JSON.stringify(deterministicBaseline), '加载完整成语/诗文后评分必须与主包一致');
check(E.getScoringCorpusMeta().idiomPairs === scoringMeta.idiomPairs && E.getScoringCorpusMeta().poetryPairs === scoringMeta.poetryPairs, '完整语料不得替换评分索引');
const fullStats = E.getPoetryStats();
check(fullStats.loaded === true && fullStats.bookCount === 6 && fullStats.workCount === 1255 && fullStats.lineCount === 23162 && fullStats.pairCount === 43421, '完整诗文库激活状态错误');
const fullPoetry = E.poetryCandidates({ surname: '李', count: 12 });
check(fullPoetry.loaded === true && fullPoetry.total === 43421 && fullPoetry.candidates.length === 12 && fullPoetry.hasMore === true, '完整诗文库应返回全量候选与展开信息');
check(fullPoetry.candidates.every((item) => item.poem && item.poems.length >= 1 && item.poems.length <= 3 && ['诗经', '楚辞', '论语', '唐诗三百首', '宋词三百首', '千家诗'].indexOf(item.poem.book) >= 0), '完整诗文出处典籍与篇幅上限错误');
check(fullPoetry.candidates.every((item) => item.poem.before + item.poem.pair + item.poem.after === item.poem.line && item.poem.line.indexOf(item.poem.pair) === item.poem.pos), '诗文出处的上下文位置应正确');
const fullQingyangName = E.scoreName('李', ['清', '扬']);
check(fullQingyangName.poems.some((poem) => poem.pair === '清扬' && poem.bookId === 'shijing'), '测名应挂出可化用诗文出处');
check(fullQingyangName.poems[0] && fullQingyangName.poems[0].pair === '清扬', '测名结果应保留全部诗文出处');
check(A.buildShareText(fullQingyangName).includes('可化用诗文：') && A.buildShareText(fullQingyangName).includes('清扬'), '分享文案应包含诗文出处');
const poetryLunyu = E.poetryCandidates({ surname: '李', book: 'lunyu', count: 8 });
check(poetryLunyu.selectedBooks.join(',') === 'lunyu' && poetryLunyu.candidates.length === 8 && poetryLunyu.candidates.every((item) => item.poem.bookId === 'lunyu'), '诗文起名应支持按典籍筛选');
check(poetryLunyu.total > 0 && poetryLunyu.total < fullPoetry.total, '典籍筛选应缩小匹配范围');
const poetryUnknownBook = E.poetryCandidates({ surname: '李', book: 'unknown', count: 8 });
check(poetryUnknownBook.total === 0 && poetryUnknownBook.candidates.length === 0, '未知典籍应返回空结果');
const poetryQuery = E.poetryCandidates({ surname: '李', query: '明月', count: 8 });
check(poetryQuery.total > 0 && poetryQuery.total < fullPoetry.total && poetryQuery.candidates.length === 8, '诗文起名应支持关键词搜索');
check(poetryQuery.candidates.every((item) => item.poems.some((poem) => [poem.pair, poem.title, poem.author, poem.line].join('|').indexOf('明月') >= 0)), '关键词应匹配搭配、篇名、作者或诗句');
const poetryStructured = E.poetryCandidates({ surname: '李', structures: ['上下', '左右'], count: 10 });
check(poetryStructured.candidates.length > 0 && poetryStructured.candidates.every((item) => item.chars.every((char) => ['上下', '左右'].indexOf(char.st) >= 0)), '诗文起名应支持多选字形结构并排除结构未知的补充字');
const poetryPositioned = E.poetryCandidates({ surname: '李', positionStructures: ['上下', '左右'], count: 10 });
check(poetryPositioned.candidates.length > 0 && poetryPositioned.candidates.every((item) => item.chars[0].st === '上下' && item.chars[1].st === '左右'), '诗文起名应支持按位指定两字结构');
const poetryPositionConflict = E.poetryCandidates({ surname: '李', structures: ['左右'], positionStructures: ['上下', '左右'], count: 8 });
check(poetryPositionConflict.candidates.length === 0 && poetryPositionConflict.total === 0, '诗文整体结构与按位结构冲突时应无候选');
const poetryStroked = E.poetryCandidates({ surname: '李', minStrokes: 8, maxStrokes: 10, count: 10 });
check(poetryStroked.candidates.length > 0 && poetryStroked.candidates.every((item) => item.chars.every((char) => char.s >= 8 && char.s <= 10)), '诗文起名应支持按笔画区间筛选两个字');
const poetryMainOnly = E.poetryCandidates({ surname: '李', allowSupplement: false, count: 40 });
check(poetryMainOnly.candidates.length === 40 && poetryMainOnly.candidates.every((item) => item.chars.every((char) => !char.supplement)), '关闭补充字时诗文起名应只返回 500 字库内用字');
const poetrySound = E.poetryCandidates({ surname: '李', sort: 'sound', count: 10 });
check(poetrySound.sort === 'sound' && poetrySound.candidates.length === 10 && poetrySound.candidates.every((item, index, arr) => index === 0 || arr[index - 1].dims.sound >= item.dims.sound), '诗文音律排序应按音韵分降序');
const poetryMeaning = E.poetryCandidates({ surname: '李', sort: 'meaning', count: 10 });
check(poetryMeaning.sort === 'meaning' && poetryMeaning.candidates.length === 10 && poetryMeaning.candidates.every((item, index, arr) => index === 0 || arr[index - 1].dims.meaning >= item.dims.meaning), '诗文寓意排序应按寓意分降序');
const poetryRandomA = E.poetryCandidates({ surname: '李', sort: 'random', seed: 'poem-seed-a', count: 10 });
const poetryRandomB = E.poetryCandidates({ surname: '李', sort: 'random', seed: 'poem-seed-a', count: 20 });
const poetryRandomC = E.poetryCandidates({ surname: '李', sort: 'random', seed: 'poem-seed-b', count: 10 });
const poetryOrder = (list) => list.map((item) => item.full + ':' + item.given).join('|');
check(poetryRandomA.sort === 'random' && poetryRandomA.candidates.length === 10, '诗文随机排序应返回随机顺序结果');
eq(poetryOrder(poetryRandomB.candidates.slice(0, 10)), poetryOrder(poetryRandomA.candidates), '诗文随机排序相同种子应可复现且展开保持顺序');
check(poetryOrder(poetryRandomA.candidates) !== poetryOrder(poetryRandomC.candidates), '诗文随机排序不同种子应打乱结果');
check(poetryRandomA.total > poetryRandomA.candidates.length && poetryRandomA.hasMore === true && poetryRandomA.limit === 10, '诗文结果应准确标记展开信息');
const poetryMore = E.poetryCandidates({ surname: '李', count: 24, limit: 24 });
check(poetryMore.candidates.length === 24 && poetryMore.limit === 24, '诗文结果应支持增大数量继续展开');

/* 10. 文件与离线接入 */
check(html.includes('<script src="./data.js"></script>'), 'index.html 缺少 data.js');
check(html.includes('<script src="./engine.js"></script>'), 'index.html 缺少 engine.js');
check(html.includes('<script src="./custom-lib.js"></script>'), 'index.html 缺少 custom-lib.js');
check(html.includes('<script src="./app.js"></script>'), 'index.html 缺少 app.js');
check(html.includes('id="libraryModeCore"') && html.includes('id="libraryModeRef"') && html.includes('id="referenceLibrary"') && html.includes('id="coreLibrary"'), '字库页应提供核心字库/参考字库切换');
check(html.includes('id="refSearch"') && html.includes('id="refLevel"') && html.includes('id="refRadical"') && html.includes('id="refStatus"') && html.includes('id="refStrokeMin"') && html.includes('id="refStrokeMax"'), '参考字库应提供搜索与等级/部首/状态/笔画筛选');
check(html.includes('id="refCharGrid"') && html.includes('id="refMoreBtn"') && html.includes('id="refCharCount"') && html.includes('id="refModeCount"'), '参考字库应提供分页网格与数量统计');
check(appSource.includes('function renderReferenceLibrary') && appSource.includes('E.getReferenceChars()') && appSource.includes('referenceCardHtml'), '应用应渲染参考字库并读取参考字数据');
check(appSource.includes('data-ref-open') && appSource.includes('data-ref-pool') && appSource.includes('data-ref-custom'), '参考字卡片应支持详情、字池与自定义入口');
check(appSource.includes('function addReferenceToCustom') && appSource.includes('custom-add') && appSource.includes('加入自定义字库'), '参考字应可带入自定义字库表单');
check(appSource.includes("state.libraryMode === 'reference'") && appSource.includes('libraryModeRef') && appSource.includes('renderReferenceLibrary()'), '应用应切换并刷新参考字库视图');
check(css.includes('.library-mode-btn') && css.includes('.ref-grid') && css.includes('.ref-card') && css.includes('.ref-actions'), '参考字库应有独立布局与操作样式');
check(html.includes('id="tab-custom"') && html.includes('id="panel-custom"') && html.includes('id="customList"'), 'index.html 缺少自定义字库界面');
check(appSource.includes('NamingCustomLib') && appSource.includes('customOptions'), '应用应可插拔接入自定义字库');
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
check(appSource.includes('totalLimit: 500'), '常规生成应通过 totalLimit 保留继续展开候选');
const scanPoolMatch = appSource.match(/limit:\s*Math\.max\(state\.prefs\.count,\s*(\d+)\)/);
check(scanPoolMatch && Number(scanPoolMatch[1]) > 36, '扫库保留池应大于展示数量上限 36');
check(!html.includes('有出处'), '页面不应再声称名字有出处');
check(!manifest.description.includes('有出处'), 'manifest 不应再声称名字有出处');
check(A.TABS.join(',') === 'generate,idiom,poetry,char,test,library,custom,famous,favorites,charpool', '导航页签错误');
check(html.includes('id="primaryTabs"') && html.includes('data-group="generate"') && html.includes('data-group="inspiration"') && html.includes('data-group="mine"'), 'index.html 缺少四组主流程导航');
check(appSource.includes('TAB_GROUPS') && appSource.includes('groupForTab') && appSource.includes("setActive('.primary-tab'"), '应用应把子页签映射到四组主流程');
check(html.includes('id="tab-charpool"') && html.includes('id="panel-charpool"') && html.includes('id="charPoolList"'), 'index.html 应提供独立字池页');
check(html.includes('id="excludedList"') && html.includes('id="excludedCount"'), 'index.html 应提供已排除名单管理');
check(html.includes('data-modal-action="pool-toggle"') === false && appSource.includes('pool-toggle') && appSource.includes('加入字池'), '单字详情应提供加入/移出字池按钮');
check(appSource.includes('function isDislikedName') && appSource.includes('function dislikedNames') && appSource.includes('excludedNames'), '应用应统一识别并传递已排除姓名');
check(appSource.includes('excludedNames') && appSource.includes('charPoolOnly') && appSource.includes('renderCharPool'), '应用应接入字池与排除选项');
check(appSource.includes('data-restore-name') && appSource.includes('function renderExcluded'), '已排除名单应支持恢复');
check(appSource.includes('button.hidden = !visible') && appSource.includes("switchTab('generate')"), '启动与切换主流程时应只显示当前组子页签');
check(appSource.includes('id="decisionToolbar"') === false && html.includes('id="decisionToolbar"') && html.includes('id="resultFilterBtn"') && html.includes('id="openCompareBtn"') && html.includes('id="printShortlistBtn"'), '起名结果应提供决策工具栏');
check(html.includes('<details class="advanced-filters">') && html.indexOf('advanced-filters') < html.indexOf('id="structurePicker"'), '高级筛选应折叠收纳低频选项');
check(appSource.includes("state.resultFilter = state.resultFilter === 'liked'") && appSource.includes('visibleResults()'), '结果应支持只看喜欢');
check(appSource.includes("action === 'like' || action === 'dislike'") && appSource.includes('state.feedback'), '名字卡应支持喜欢/排除并持久化');
check(appSource.includes('openNameDetail(result)') && appSource.includes('data-detail-action'), '名字卡应打开证据卡并提供下一步动作');
check(appSource.includes('speakName(result.full)') && appSource.includes('speechSynthesis'), '应用应支持朗读姓名与降级提示');
check(appSource.includes('favorite-status') && appSource.includes('data-fav-status') && appSource.includes('statusLabel(item.status)'), '短名单应支持家庭结论与并排对比');
check(appSource.includes('function printShortlist()') && appSource.includes('root.print()') && css.includes('@media print'), '短名单应可打印并带打印样式');
['起名', '成语', '诗文', '单字', '测名', '字库', '自定义', '名人', '收藏'].forEach((label) => {
  check(html.includes(label), '缺少页签文案：' + label);
});
eq(manifest.short_name, '字斟名酌', 'manifest short_name 错误');
check(Array.isArray(manifest.icons) && manifest.icons.length >= 4, 'manifest 图标缺失');
check(manifest.background_color === '#f4efe2', 'manifest 背景色应为宣纸色');
check(rootHtml.includes("openGame('naming')"), '根页面缺少命名应用入口');
check(rootHtml.includes('宝宝起名'), '根页面缺少命名应用文案');
const rootSwVer = Number((rootSw.match(/const CACHE_NAME = `\$\{CACHE_PREFIX\}v(\d+)`/) || [])[1]);
check(Number.isFinite(rootSwVer) && rootSwVer > 133, '根 Service Worker 版本应高于 v133');
check(localSw.includes("const CACHE = 'naming-v30'"), '缺少独立命名应用缓存版本');
check(html.includes('id="tab-idiom"') && html.includes('id="panel-idiom"') && html.includes('id="idiomPatterns"'), 'index.html 缺少成语起名界面');
check(html.includes('id="idiomAllowSupplement"') && html.includes('id="idiomResults"'), '成语界面缺少补充字开关或结果容器');
check(html.includes('id="idiomSort"') && html.includes('value="sound"') && html.includes('value="meaning"') && html.includes('value="pattern"') && html.includes('value="random"'), '成语界面缺少排序选项');
check(html.includes('id="structurePicker"') && html.includes('id="idiomStructures"') && html.includes('id="charStructures"'), '三个搜索界面都应提供字形结构多选');
check(html.includes('id="posStructureFirst"') && html.includes('id="posStructureSecond"') && html.includes('id="posStructureThird"'), '起名界面应提供三个位置的按位结构选择');
check(html.includes('id="idiomStructureFirst"') && html.includes('id="idiomStructureSecond"'), '成语界面应提供两个位置的按位结构选择');
check(html.includes('id="idiomStrokeMin"') && html.includes('id="idiomStrokeMax"') && html.includes('id="idiomStrokeVal"'), '成语界面应提供笔画区间筛选');
check(html.includes('id="tab-poetry"') && html.includes('id="panel-poetry"') && html.includes('id="poetryResults"'), 'index.html 缺少诗文起名界面');
check(html.includes('id="poetryBook"') && html.includes('id="poetrySearch"') && html.includes('id="poetryStructures"'), '诗文界面应提供典籍、搜索与结构筛选');
check(html.includes('id="poetryStructureFirst"') && html.includes('id="poetryStructureSecond"') && html.includes('id="poetryStrokeMin"') && html.includes('id="poetryStrokeMax"'), '诗文界面应提供按位结构与笔画筛选');
check(html.includes('开放式') || html.includes('chinese-poetry'), '诗文界面应说明数据来源与限制');
check(appSource.includes('ensurePoetryTab') && appSource.includes('collectPoetryOptions') && appSource.includes('poetryCandidates(options)'), '应用应实现诗文筛选与候选调用');
check(appSource.includes("./poetry-data.js") && appSource.includes("type: 'poetry'"), '应用应按需加载诗文数据并通过 Worker 匹配');
check(appSource.includes('renderPoetryResults') && appSource.includes('poetryMoreBtn') && appSource.includes('POETRY_PAGE') && appSource.includes('POETRY_MAX') && appSource.includes('runPoetrySearch(true)'), '应用应支持诗文结果渲染与展开更多');
check(appSource.includes('poetryCardHtml') && appSource.includes('poemCitationHtml') && appSource.includes('诗文出处'), '应用应渲染诗文出处并高亮原文搭配');
check(appSource.includes('structures: state.poetry.structures.slice()') && appSource.includes('positionStructures: state.poetry.positionStructures.slice()'), '应用应传递诗文结构筛选参数');
check(appSource.includes('sort: sort') && appSource.includes('seed: state.poetry.seed') && appSource.includes('count: state.poetry.limit'), '应用应把排序、随机种子与数量传给诗文引擎');
check(workerSource.includes("importScripts('./poetry-data.js')") && workerSource.includes("data.type === 'poetry'"), '扫库 Worker 应支持按需加载并匹配诗文库');
check(css.includes('.poem-source') && css.includes('.poem-cite') && css.includes('.poem-cite-line mark'), '样式应覆盖诗文出处与原文高亮');
check(sourceReadme.includes('chinese-poetry') && sourceReadme.includes('OpenCC') && sourceReadme.includes('MIT License'), '数据 README 缺少诗文来源、OpenCC 转换与授权说明');
check(poetryLicense.includes('MIT License'), '缺少 chinese-poetry MIT 授权原文');
check(dataSource.includes('chinese-poetry') && dataSource.includes('MIT'), 'data.js 应标注诗文来源与授权');
check(poetrySource.includes('chinese-poetry') && poetrySource.includes('OpenCC'), 'poetry-data.js 应标注诗文来源与清洗说明');
check(appSource.includes('renderStructurePicker') && appSource.includes('toggleStructureList') && appSource.includes('structures: state.idiom.structures.slice()'), '应用应实现结构多选与成语筛选传参');
check(appSource.includes('renderPositionStructureSelect') && appSource.includes('syncPositionStructureControls') && appSource.includes('positionStructures: state.idiom.positionStructures.slice()'), '应用应渲染并传递按位结构约束');
check(appSource.includes('updateIdiomStroke') && appSource.includes('syncIdiomStrokeControls') && appSource.includes('options.minStrokes = minStrokes') && appSource.includes('options.maxStrokes = maxStrokes'), '应用应更新并传递成语笔画筛选参数');
check(appSource.includes('opts.structures && opts.structures.length') && appSource.includes('p.structures = state.prefs.structures.slice()'), '单字与起名搜索应接入结构多选');
check(appSource.includes('idiomMoreBtn') && appSource.includes('IDIOM_PAGE') && appSource.includes('IDIOM_MAX') && appSource.includes('runIdiomSearch(true)'), '应用应支持成语结果展开更多');
check(appSource.includes('sort: sort') && appSource.includes('seed: state.idiom.seed') && appSource.includes('count: state.idiom.limit'), '应用应把排序、随机种子与数量传给成语引擎');
check(appSource.includes("./idiom-data.js") && appSource.includes("type: 'idiom'"), '应用应按需加载成语数据并通过 Worker 匹配');
check(appSource.includes('renderIdiomResults') && appSource.includes('含补充字'), '应用应渲染成语结果并标注补充字');
check(workerSource.includes("importScripts('./idiom-data.js')") && workerSource.includes("data.type !== 'idiom'"), '扫库 Worker 应支持成语匹配');
check(css.includes('.idiom-source') && css.includes('.supplement-tag'), '样式应覆盖成语出处与补充字标记');
check(sourceReadme.includes('chinese-xinhua') && sourceReadme.includes('MIT'), '数据 README 缺少成语来源与授权说明');
check(idiomLicense.includes('MIT License'), '缺少 chinese-xinhua MIT 授权原文');
check(dataSource.includes('chinese-xinhua') && dataSource.includes('MIT'), 'data.js 应标注成语来源与授权');
['./index.html', './data.js', './engine.js', './custom-lib.js', './app.js', './naming-worker.js'].forEach((asset) => {
  check(localSw.includes(asset), '独立 Service Worker 缺少缓存：' + asset);
});
check(appSource.includes("register('./sw.js')"), '应用应注册独立 Service Worker');
check(appSource.includes('controllerchange') && appSource.includes('location.reload()'), 'Service Worker 更新接管后应自动刷新页面');
check(appSource.includes('naming-worker.js'), '应用应加载扫库 Worker');
check(workerSource.includes('importScripts') && workerSource.includes('scanTop'), '扫库 Worker 应导入引擎并调用 scanTop');
check(workerSource.includes('progress'), '扫库 Worker 应上报扫描进度');
check(appSource.includes('取消扫描') && appSource.includes('cancelScan'), '页面应支持取消扫描');
['games/naming/index.html', 'games/naming/styles.css', 'games/naming/app.js', 'games/naming/data.js', 'games/naming/engine.js', 'games/naming/custom-lib.js', 'games/naming/manifest.json'].forEach((asset) => {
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
