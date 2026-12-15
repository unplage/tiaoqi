/*
 * 应援牌自检（无第三方依赖）
 * 运行：node games/cheerboard/verify.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = __dirname;
const appSource = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const rootHtml = fs.readFileSync(path.join(dir, '..', '..', 'index.html'), 'utf8');
const rootSw = fs.readFileSync(path.join(dir, '..', '..', 'sw.js'), 'utf8');

const sandbox = {
  console,
  TextEncoder,
  TextDecoder,
  btoa,
  atob,
  URL,
  document: {
    readyState: 'loading',
    addEventListener() {},
    getElementById() { return null; },
    querySelectorAll() { return []; },
    createElement() {
      return {
        style: {},
        dataset: {},
        classList: { add() {}, remove() {}, toggle() {} },
        appendChild() {},
        addEventListener() {},
        remove() {}
      };
    },
    body: { classList: { add() {}, remove() {} } },
    fullscreenElement: null
  }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(appSource, sandbox, { filename: 'app.js' });

const cb = sandbox.window.__cb;
const fails = [];
let passed = 0;
function check(ok, message) {
  if (ok) { passed += 1; return; }
  fails.push(message);
}
function eq(actual, expected, message) {
  check(actual === expected, message + '（实际：' + JSON.stringify(actual) + '，期望：' + JSON.stringify(expected) + '）');
}

check(!!cb, 'window.__cb 未暴露');
if (cb) {
  /* 1. 基础数据 */
  eq(cb.THEMES.length, 12, '主题数量应为 12');
  eq(new Set(cb.THEMES.map((t) => t.id)).size, cb.THEMES.length, '主题 id 应唯一');
  cb.THEMES.forEach((theme) => {
    check(!!theme.label && !!theme.patch && typeof theme.patch === 'object', '主题缺少 label/patch：' + theme.id);
    if (theme.patch.mode) check(cb.MODES.some((m) => m.id === theme.patch.mode), '主题动效不存在：' + theme.id);
  });
  check(cb.MODES.length >= 8, '展示动效应不少于 8 种');
  check(cb.BG_TYPES.length >= 6, '背景类型应不少于 6 种');
  check(cb.KAOMOJI.length >= 20, '颜文字列表应不少于 20 条');
  eq(new Set(cb.KAOMOJI).size, cb.KAOMOJI.length, '颜文字不应重复');
  ['support', 'hearts', 'stars', 'animals', 'hands', 'symbols', 'kaomoji'].forEach((key) => {
    check(cb.EMOJI_GROUPS[key] && cb.EMOJI_GROUPS[key].list.length > 0, '表情分组缺失：' + key);
  });
  ['support', 'hearts', 'stars', 'animals', 'hands', 'mixed'].forEach((key) => {
    check(cb.activeEmojiList(key).length > 0, 'emoji 主题列表为空：' + key);
  });
  check(cb.activeEmojiList('mixed').length >= 40, '混合 emoji 应足够多');

  /* 2. 设置钳制 */
  const clamped = cb.clampSettings({
    text: 'a'.repeat(700),
    font: 'nope',
    fontSize: 999,
    weight: 123,
    letterSpacing: 99,
    lineHeight: 9,
    align: 'middle',
    color: 'red',
    bgColor: '#ABCDEF',
    mode: 'unknown',
    scrollDir: 'sideways',
    speed: -10,
    bgType: 'weird',
    fit: 'zoom',
    emojiSet: 'bad',
    bpm: 999,
    padding: 99,
    theme: 42
  });
  eq(clamped.text.length, 500, '文字应截断到 500');
  eq(clamped.font, 'sans', '非法字体应回退 sans');
  eq(clamped.fontSize, 40, '字号应钳制到 40');
  eq(clamped.weight, 300, '字重应钳制到 300');
  eq(clamped.letterSpacing, 20, '字距应钳制到 20');
  eq(clamped.lineHeight, 2, '行距应钳制到 2');
  eq(clamped.align, 'center', '非法对齐应回退 center');
  eq(clamped.color, '#ffffff', '非法颜色应回退默认');
  eq(clamped.bgColor, '#abcdef', '颜色应统一小写');
  eq(clamped.mode, 'static', '非法动效应回退固定');
  eq(clamped.scrollDir, 'left', '非法滚动方向应回退 left');
  eq(clamped.speed, 10, '速度应钳制到 10');
  eq(clamped.bgType, 'gradient', '非法背景应回退渐变');
  eq(clamped.fit, 'cover', '非法填充应回退 cover');
  eq(clamped.emojiSet, 'hearts', '非法 emoji 主题应回退爱心');
  eq(clamped.bpm, 180, 'BPM 应钳制到 180');
  eq(clamped.padding, 15, '内边距应钳制到 15');
  eq(clamped.theme, 'custom', '非法主题应回退 custom');

  /* 3. 节目单 */
  const many = [];
  for (let i = 0; i < 35; i += 1) many.push({ text: '第' + i + '句', duration: 999 });
  many.push({ text: '   ', duration: 9 });
  const list = cb.normalizePlaylist(many);
  eq(list.length, 30, '节目单应限制 30 条');
  eq(list[0].duration, 120, '单条时长应钳制到 120');
  eq(new Set(list.map((item) => item.id)).size, list.length, '节目单 id 应唯一');
  eq(cb.normalizePlaylist(['<img src=x onerror=alert(1)>'])[0].text, '<img src=x onerror=alert(1)>', '文字应保留原文并交由 textContent 安全渲染');
  eq(cb.normalizePlaylist(null).length, 0, '空节目单应返回空数组');

  /* 4. 节目单推进 */
  eq(cb.nextPlaylistIndex(0, 3, false), 1, '顺序播放应前进');
  eq(cb.nextPlaylistIndex(2, 3, false), 0, '顺序播放应循环');
  eq(cb.nextPlaylistIndex(-1, 3, false), 0, '从头播放索引应为 0');
  eq(cb.nextPlaylistIndex(0, 0, false), -1, '空节目单索引应为 -1');
  const randomNext = cb.nextPlaylistIndex(1, 3, true, () => 0.4);
  check(randomNext >= 0 && randomNext < 3, '随机索引越界');
  check(randomNext !== 1, '随机播放不应重复当前条目');

  /* 5. 跑马灯副本 */
  eq(cb.marqueeCopies(100, 40), 4, '跑马灯副本数计算错误');
  eq(cb.marqueeCopies(100, 200), 2, '超长文字应复制两份');
  eq(cb.marqueeCopies(0, 10), 1, '零宽视口应至少一份');
  eq(cb.marqueeCopies(100, 0), 1, '零宽文字应回退一份');

  /* 6. 我的应援牌 */
  const boards = cb.normalizeBoards(new Array(35).fill(0).map((_, i) => ({
    name: '名称'.repeat(20),
    settings: { fontSize: 999, text: '牌' + i },
    playlist: ['一', '二']
  })));
  eq(boards.length, 30, '我的应援牌应限制 30 个');
  eq(boards[0].name.length, 24, '名称应截断到 24 字');
  eq(boards[0].settings.fontSize, 40, '载入存档时应钳制设置');
  eq(boards[0].playlist.length, 2, '应保留节目单');

  /* 7. 分享编码 */
  const sample = JSON.stringify({ t: '加油💪 (๑•̀ㅂ•́)و✧ ❤️', s: { mode: 'marqueeX' }, p: [{ t: '第一句', d: 8 }] });
  const code = cb.encodeShare(sample);
  check(!/[+/=]/.test(code), '分享码应为 URL 安全字符');
  eq(cb.decodeShare(code), sample, '分享码 UTF-8 往返应一致');
  eq(cb.decodeShare(cb.encodeShare('中文<>&"\'')), '中文<>&"\'', '分享码特殊字符往返应一致');
}

/* 8. 页面与清单 */
check(html.indexOf('<link rel="manifest" href="./manifest.json">') >= 0, 'index.html 缺少 manifest 引用');
check(html.indexOf('./styles.css') >= 0, 'index.html 缺少 styles.css');
check(html.indexOf('./app.js') >= 0, 'index.html 缺少 app.js');
check(html.indexOf('id="stage"') >= 0, 'index.html 缺少舞台');
check(html.indexOf('id="textInput"') >= 0, 'index.html 缺少文字输入');
check(html.indexOf('id="themeGrid"') >= 0, 'index.html 缺少主题容器');
check(html.indexOf('id="emojiGrid"') >= 0, 'index.html 缺少 emoji 容器');

eq(manifest.start_url, './', 'manifest start_url 应为相对路径');
eq(manifest.scope, './', 'manifest scope 应为相对路径');
eq(manifest.display, 'standalone', 'manifest 应为 standalone');
eq(manifest.icons.length, 4, 'manifest 应包含 4 个图标');
manifest.icons.forEach((icon) => {
  check(icon.src.indexOf('../../icons/') === 0, 'manifest 图标应为相对路径：' + icon.src);
});

/* 9. 站点集成 */
check(rootHtml.indexOf("openGame('cheerboard')") >= 0, '主页缺少应援牌入口');
check(rootHtml.indexOf('应援牌') >= 0, '主页缺少应援牌说明');
check(rootSw.indexOf('games/cheerboard/index.html') >= 0, '根 SW 未预缓存应援牌页面');
check(rootSw.indexOf('games/cheerboard/app.js') >= 0, '根 SW 未预缓存 app.js');
check(rootSw.indexOf('games/cheerboard/styles.css') >= 0, '根 SW 未预缓存 styles.css');
check(rootSw.indexOf('games/cheerboard/manifest.json') >= 0, '根 SW 未预缓存 manifest');
const rootSwVersion = (rootSw.match(/CACHE_NAME\s*=\s*`\$\{CACHE_PREFIX\}v(\d+)`/) || [])[1];
check(rootSwVersion && Number(rootSwVersion) >= 106, '根 SW 缓存版本未升级（需 >= v106）');
check(appSource.indexOf("serviceWorker.register('../../sw.js')") >= 0, '应援牌未注册根 Service Worker');

if (fails.length) {
  console.error('\n✗ 应援牌自检失败 ' + fails.length + ' 项：');
  fails.forEach((message) => console.error(' - ' + message));
  process.exit(1);
}
console.log('✓ 应援牌自检通过：' + passed + ' 项检查全部正常。');
