import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeText, versionTags, coreTitle, artistTokens, artistMatch,
  titleSimilarity, sameSong, scoreCandidate, matchLevel, bestMatch, pickAutoMatch,
  rankSearchItems, describeQuality, parseDuration,
} from './match.js';
import {
  parseCsv, parseM3u, parsePlainList, parsePlaylistText, parseCsvLine,
  detectDelimiter, decodeTextBytes, identifyPlaylistLinks, dedupeRows,
  exportPlaylistsJson, parsePlaylistJson,
} from './playlist-import.js';
import {
  parseContentRange, buildRangeHeaders, partialKeyFor, resumeOffsetFor, isCompleteDownload,
} from './download-core.js';
import {
  renderTrackBase, DEFAULT_FILENAME_TEMPLATE, DEFAULT_FILENAME_CONFLICT,
} from './filename-template.js';
import {
  LX_CLIENT_VERSION, parseVersion, compareVersions, parseSourceManifest, inspectSourceManifest,
} from './source-manifest.js';
import { parseLrc } from './lyrics.js';
import { mapTxMusicuSong } from './search.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');

assert.equal(normalizeText(' 晴天 (Live)！ '), '晴天live');
assert.deepEqual(versionTags('晴天 (Live)'), ['live']);
assert.deepEqual(versionTags('晴天 [live]'), ['live']);
assert.equal(coreTitle('晴天 (Live)'), '晴天');
assert.equal(parseDuration('4:29'), 269);
assert.equal(parseDuration(270), 270);
assert.equal(parseDuration('bad'), -1);
const txMusicu = mapTxMusicuSong({
  mid: 'txmid', title: '晴天', singer: [{ name: '周杰伦' }],
  album: { name: '叶惠美', mid: 'albm' }, interval: 269,
});
assert.equal(txMusicu.key, 'tx:txmid');
assert.equal(txMusicu.name, '晴天');
assert.equal(txMusicu.singer, '周杰伦');
assert.equal(txMusicu.album, '叶惠美');
assert.equal(txMusicu.duration, 269);
assert.ok(txMusicu.cover.includes('albm'));


assert.deepEqual(artistTokens('周杰伦 / 费玉清'), ['周杰伦', '费玉清']);
assert.equal(artistMatch('周杰伦 / 费玉清', '费玉清'), true);
assert.equal(artistMatch('周杰伦', '林俊杰'), false);
assert.equal(titleSimilarity('晴天', '晴天 (Live)'), 1);
assert.ok(titleSimilarity('七里香', '七里香 (Live)') > 0.9);

assert.equal(sameSong({ name: '晴天 (Live)', singer: '周杰伦' }, { name: '晴天 [Live]', singer: '周杰伦' }), true);
assert.equal(sameSong({ name: '晴天 (Live)', singer: '周杰伦' }, { name: '晴天', singer: '周杰伦' }), false);
assert.equal(sameSong({ name: '晴天', singer: '周杰伦' }, { name: '晴天', singer: '翻唱歌手' }), false);

const exact = scoreCandidate(
  { name: '晴天', singer: '周杰伦', duration: '269' },
  { name: '晴天', singer: '周杰伦', duration: '270' },
);
const live = scoreCandidate(
  { name: '晴天', singer: '周杰伦', duration: '269' },
  { name: '晴天 (Live)', singer: '周杰伦', duration: '270' },
);
assert.ok(exact >= 90, 'exact score ' + exact);
assert.ok(live < exact, 'live should score lower');
assert.equal(matchLevel(exact), 'high');
assert.equal(matchLevel(72), 'check');
assert.equal(matchLevel(55), 'low');
assert.equal(matchLevel(10), 'none');

const best = bestMatch(
  { name: '晴天', singer: '周杰伦' },
  [{ name: '晴天 (Live)', singer: '周杰伦' }, { name: '晴天', singer: '周杰伦' }],
);
assert.equal(best.item.name, '晴天');
assert.equal(best.level, 'high');
const safeScored = [{ item: { name: '晴天', singer: '周杰伦' }, score: 92 }];
assert.equal(pickAutoMatch({ name: '晴天', singer: '周杰伦' }, safeScored), 0);
assert.equal(pickAutoMatch({ name: '晴天', singer: '周杰伦' }, [{ item: { name: '晴天', singer: '周杰伦' }, score: 69 }]), -1);
assert.equal(pickAutoMatch({ name: '晴天', singer: '周杰伦' }, [
  { item: { name: '晴天', singer: '周杰伦' }, score: 92 },
  { item: { name: '晴天', singer: '周杰伦' }, score: 92 },
]), -1);
assert.equal(pickAutoMatch({ name: '晴天', singer: '' }, safeScored), -1);
assert.equal(pickAutoMatch({ name: '晴天', singer: '周杰伦' }, [{ item: { name: '晴天', singer: '' }, score: 92 }]), -1);
assert.equal(pickAutoMatch({ name: '晴天', singer: '周杰伦' }, [{ item: { name: '晴天', singer: '林俊杰' }, score: 92 }]), -1);

const ranked = rankSearchItems([
  { name: '晴天 (Live)', singer: '周杰伦' },
  { name: '晴天 (伴奏)', singer: '周杰伦' },
  { name: '晴天', singer: '周杰伦' },
], '晴天');
assert.equal(ranked[0].name, '晴天');
const songs = rankSearchItems([
  { name: '晴天', singer: '周杰伦' },
  { name: '晴天', singer: '周杰伦' },
  { name: '晴天', singer: '林俊杰' },
], '晴天 周杰伦');
assert.equal(songs[0].singer, '周杰伦');
assert.match(describeQuality({ ext: 'flac', size: 30000000 }), /FLAC/);
assert.match(describeQuality({ ext: 'mp3', size: 8000000, duration: 200 }), /320K/);

assert.deepEqual(parseCsvLine('"晴天, 电影版",周杰伦,"叶惠美"'), ['晴天, 电影版', '周杰伦', '叶惠美']);
assert.equal(detectDelimiter('a;b;c'), ';');
assert.equal(detectDelimiter('a\tb\tc'), '\t');

const csv = '歌名,歌手,专辑,时长\n"晴天",周杰伦,叶惠美,4:29\n"七里香",周杰伦,七里香,299\n';
const csvRows = parseCsv(csv);
assert.equal(csvRows.length, 2);
assert.equal(csvRows[0].title, '晴天');
assert.equal(csvRows[0].artist, '周杰伦');
assert.equal(csvRows[0].duration, '269');
assert.equal(csvRows[1].duration, '299');

const m3u = '#EXTM3U\n#EXTINF:269,周杰伦 - 晴天\nhttp://x/1.mp3\n#EXTINF:240,七里香\nhttp://x/2.mp3\n';
const m3uRows = parseM3u(m3u);
assert.equal(m3uRows.length, 2);
assert.equal(m3uRows[0].title, '晴天');
assert.equal(m3uRows[0].artist, '周杰伦');
assert.equal(m3uRows[1].title, '七里香');

const plainRows = parsePlainList('1. 晴天 - 周杰伦\n2、七里香 - 周杰伦\n');
assert.equal(plainRows.length, 2);
assert.equal(plainRows[0].title, '晴天');
assert.equal(plainRows[0].artist, '周杰伦');
assert.equal(plainRows[1].title, '七里香');
const numericRows = parsePlainList('1979 - The Smashing Pumpkins\n7 Years - Lukas Graham\n2.5 - Test\n3) 晴天 - 周杰伦\n4、七里香 - 周杰伦\n');
assert.equal(numericRows.length, 5);
assert.equal(numericRows[0].title, '1979');
assert.equal(numericRows[0].artist, 'The Smashing Pumpkins');
assert.equal(numericRows[1].title, '7 Years');
assert.equal(numericRows[1].artist, 'Lukas Graham');
assert.equal(numericRows[2].title, '2.5');
assert.equal(numericRows[2].artist, 'Test');
assert.equal(numericRows[3].title, '晴天');
assert.equal(numericRows[4].title, '七里香');

assert.equal(parsePlaylistText('```csv\n歌名,歌手\n晴天,周杰伦\n```', 'list.csv').length, 1);
const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('歌名,歌手\n晴天,周杰伦')]);
assert.ok(decodeTextBytes(bom).startsWith('歌名,歌手'));

const links = identifyPlaylistLinks('分享 https://music.163.com/#/playlist?id=12345 和 https://y.qq.com/n/ryqq/playlist/98765');
assert.equal(links.length, 2);
assert.equal(links[0].platform, 'netease');
assert.equal(links[0].id, '12345');
assert.equal(links[1].platform, 'qq');
assert.equal(links[1].id, '98765');
const kgLink = identifyPlaylistLinks('https://www.kugou.com/yy/special/single/4321.html')[0];
assert.equal(kgLink.platform, 'kugou');
assert.equal(kgLink.id, '4321');
const kwLink = identifyPlaylistLinks('https://www.kuwo.cn/playlist_detail/6789')[0];
assert.equal(kwLink.platform, 'kuwo');
assert.equal(kwLink.id, '6789');

assert.equal(dedupeRows([
  { title: '晴天', artist: '周杰伦' },
  { title: '晴天', artist: '周杰伦' },
  { title: '晴天', artist: '林俊杰' },
]).length, 2);
const exported = exportPlaylistsJson([{
  name: '我的歌单',
  description: '测试',
  songs: [{ key: 'tx:1', source: 'tx', id: '1', name: '晴天', singer: '周杰伦', album: '叶惠美', extra: 'drop' }],
}], 123456);
const exportedObj = JSON.parse(exported);
assert.equal(exportedObj.format, 'lumen-playlist');
assert.equal(exportedObj.exportedAt, 123456);
assert.equal(exportedObj.playlists[0].songs[0].extra, undefined);
const importedJson = parsePlaylistJson(exported);
assert.equal(importedJson[0].name, '我的歌单');
assert.equal(importedJson[0].rows[0]._pre.key, 'tx:1');
assert.equal(importedJson[0].rows[0].title, '晴天');
assert.equal(parsePlaylistJson('{bad json'), null);
assert.equal(parsePlaylistJson(''), null);

assert.equal(renderTrackBase({ singer: '周杰伦', name: '晴天' }), '周杰伦 - 晴天');
assert.equal(renderTrackBase({ singer: 'A/B', name: 'C:D*?' }, { template: '{singer}-{title}' }), 'A B-C D');
assert.equal(renderTrackBase({ singer: '', name: '' }, { template: '{album}' }), 'music');
const songIdBase = renderTrackBase({ singer: '周杰伦', name: '晴天', source: 'tx', id: 'abc123' }, { conflict: 'songid' });
assert.equal(songIdBase, '周杰伦 - 晴天 [tx-abc123]');
const stampBase = renderTrackBase({ singer: '周杰伦', name: '晴天' }, { conflict: 'timestamp', now: Date.now() });
assert.match(stampBase, /^周杰伦 - 晴天 \d{8}-\d{4}$/);
assert.equal(DEFAULT_FILENAME_TEMPLATE, '{singer} - {title}');
assert.equal(DEFAULT_FILENAME_CONFLICT, 'browser');

assert.deepEqual(parseVersion('v1.2.3'), [1, 2, 3]);
assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
assert.equal(compareVersions('1.2', '1.2.0'), 0);
assert.equal(compareVersions('bad', '1.0.0'), null);
const manifestText = '/*\n * @name 测试源\n * @version 1.2.0\n * @author 测试\n * @protocol lx\n */';
const manifest = parseSourceManifest(manifestText);
assert.equal(manifest.name, '测试源');
assert.equal(manifest.version, '1.2.0');
assert.equal(manifest.protocol, 'lx');
const mfOk = inspectSourceManifest({ code: manifestText }, LX_CLIENT_VERSION);
assert.equal(mfOk.ok, true);
assert.equal(mfOk.errors.length, 0);
const mfWarn = inspectSourceManifest({ code: manifestText.replace('@protocol lx', '') }, LX_CLIENT_VERSION);
assert.equal(mfWarn.warnings.length, 1);
const mfNeed = inspectSourceManifest({ code: manifestText + '\n// @minClientVersion 9.0.0' }, LX_CLIENT_VERSION);
assert.equal(mfNeed.errors.length, 1);
assert.equal(mfNeed.ok, false);

const lrcLines = parseLrc('[00:01.00]<00:01.00>你<00:01.50>好\n[00:03.00]间奏\n');
assert.equal(lrcLines.length, 2);
assert.equal(lrcLines[0].text, '你好');
assert.equal(lrcLines[0].words.length, 2);
assert.equal(lrcLines[0].words[1].time, 1.5);
assert.equal(lrcLines[1].words, undefined);
const multiTimeLrc = parseLrc('[00:01.00][00:10.00]<00:01.00>你<00:01.50>好');
assert.equal(multiTimeLrc.length, 2);
assert.deepEqual(multiTimeLrc[0].words.map((w) => w.time), [1, 1.5]);
assert.deepEqual(multiTimeLrc[1].words.map((w) => w.time), [10, 10.5]);
const kuwoLrc = parseLrc('[kuwo:110]\n[00:04.99]<1996,-1996>词<8982,4990>：');
assert.equal(kuwoLrc.length, 1);
assert.equal(kuwoLrc[0].text, '词：');
assert.ok(Math.abs(kuwoLrc[0].words[0].time - 4.99) < 1e-9);
assert.ok(Math.abs(kuwoLrc[0].words[1].time - 5.988) < 1e-9);
assert.ok(Math.abs(kuwoLrc[0].words[0].end - 5.988) < 1e-9);
assert.ok(Math.abs(kuwoLrc[0].words[1].end - 6.986) < 1e-9);
const kuwoAbsLrc = parseLrc('[kuwo:0]\n[00:01.00]<1000,500>字<1600,500>好');
assert.equal(kuwoAbsLrc[0].text, '字好');
assert.ok(Math.abs(kuwoAbsLrc[0].words[0].time - 0.75) < 1e-9);
assert.ok(Math.abs(kuwoAbsLrc[0].words[1].time - 1.05) < 1e-9);
const transLrc = parseLrc('[00:30.00]原文\n[00:35.00]<0,0>译文');
assert.equal(transLrc.length, 1);
assert.equal(transLrc[0].time, 30);
assert.equal(transLrc[0].text, '原文 译文');
const inlineTransLrc = parseLrc('[00:30.00]原文<0,0>译文');
assert.equal(inlineTransLrc.length, 1);
assert.equal(inlineTransLrc[0].text, '原文译文');
assert.equal(parseLrc('[00:05.00][男] 第一句')[0].text, '[男] 第一句');
assert.equal(parseLrc('[00:01.00]a<100 b')[0].text, 'a<100 b');

const cr = parseContentRange('bytes 100-199/1000');
assert.deepEqual(cr, { start: 100, end: 199, total: 1000, length: 100 });
assert.equal(parseContentRange('bytes */1000'), null);
assert.deepEqual(buildRangeHeaders(0), {});
assert.deepEqual(buildRangeHeaders(100), { Range: 'bytes=100-' });
assert.equal(partialKeyFor({ key: 'tx:abc' }, 'https://a/1.mp3'), partialKeyFor({ key: 'tx:abc' }, 'https://a/1.mp3'));
assert.notEqual(partialKeyFor({ key: 'tx:abc' }, 'https://a/1.mp3'), partialKeyFor({ key: 'tx:abc' }, 'https://a/2.mp3'));

const mkRes = (status, headers) => ({ status, headers: { get: (k) => headers[k.toLowerCase()] || '' } });
assert.deepEqual(resumeOffsetFor(mkRes(206, { 'content-range': 'bytes 100-999/1000' }), 100), { offset: 100, total: 1000, resume: true });
assert.deepEqual(resumeOffsetFor(mkRes(200, { 'content-length': '1000' }), 100), { offset: 0, total: 1000, resume: false, restart: true });
assert.equal(resumeOffsetFor(mkRes(416, {}), 100).status, 416);
assert.deepEqual(resumeOffsetFor(mkRes(200, { 'content-length': '1000' }), 0), { offset: 0, total: 1000, resume: false });
assert.equal(resumeOffsetFor(mkRes(206, { 'content-length': '900' }), 100).restart, true);
assert.equal(isCompleteDownload(1000, 1000), true);
assert.equal(isCompleteDownload(999, 1000), false);
assert.equal(isCompleteDownload(999, 0), true);

const app = read('app.js');
assert.ok(app.includes("from './match.js'"));
assert.ok(app.includes("from './playlist-import.js'"));
assert.ok(app.includes("from './download-core.js'"));
assert.ok(app.includes('rankSearchItems(items, query)'));
assert.ok(app.includes('findCachedEquivalent'));
assert.ok(app.includes('runImportPlaylist'));
assert.ok(app.includes("link.platform === 'kugou'"));
assert.ok(app.includes('resumeOffsetFor(res, prev)'));
assert.ok(app.includes('isCompleteDownload('));
assert.ok(app.includes('pickAutoMatch(target, scored)'));
const enqueueSrc = app.slice(app.indexOf('function enqueueDownload'), app.indexOf('function pumpDownloads'));
assert.ok(enqueueSrc.includes('if (opts.syncId) existing.syncId = opts.syncId;'));
assert.ok(app.includes('runDownloadTask'));
assert.ok(app.includes('handleDownloadQueueAction'));
assert.ok(app.includes("from './filename-template.js'"));
assert.ok(app.includes("from './source-manifest.js'"));
assert.ok(app.includes('bindFilenameSettings()'));
assert.ok(app.includes('restoreDownloadTasks()'));
assert.ok(app.includes('saveDownloadQueue'));
assert.ok(app.includes('commitImportDraft'));
assert.ok(app.includes('inspectSourceManifest(rec, LX_CLIENT_VERSION)'));
assert.ok(app.includes('exportPlaylistsJson(list)'));
assert.ok(app.includes('parsePlaylistJson(trimmed)'));
assert.ok(app.includes("addEventListener('beforeunload'"));
assert.ok(app.includes('stopPlaylistSync'));
assert.ok(app.includes('updateLyricWords'));
assert.ok(app.includes('onSource: (part)'));
assert.ok(app.includes('state.searching && !state.results.length'));
assert.ok(app.includes('{ backend: state.txBackend }'));
const search = read('search.js');
assert.ok(search.includes('opts.onSource'));
assert.ok(search.includes('DoSearchForQQMusicDesktop'));
assert.ok(search.includes("backend: 'musicu'"));
assert.ok(search.includes("backend: 'smartbox'"));
assert.ok(app.includes('联想降级'));
assert.ok(search.includes('fetchVkeysJson(url, ms = 8000, attempts = 1)'));


const index = read('index.html');
assert.ok(index.includes('id="download-queue"'));
assert.ok(index.includes('id="import-playlist-modal"'));
assert.ok(index.includes('id="btn-cache-dedupe"'));
assert.ok(index.includes('id="btn-open-import-playlist"'));
assert.ok(index.includes('id="filename-template"'));
assert.ok(index.includes('id="filename-conflict"'));
assert.ok(index.includes('id="import-playlist-preview"'));
assert.ok(index.includes('id="btn-export-all-playlists"'));
assert.ok(index.includes('id="pd-export"'));

const sw = read('sw.js');
for (const f of ['match.js', 'playlist-import.js', 'download-core.js', 'filename-template.js', 'source-manifest.js']) {
  assert.ok(sw.includes('`${BASE_PATH}' + f + '`'), 'sw precache missing ' + f);
}
const checkHtml = read('_check.html');
for (const f of ['match.js', 'playlist-import.js', 'download-core.js', 'filename-template.js', 'source-manifest.js']) {
  assert.ok(checkHtml.includes("'" + f + "'"), '_check missing ' + f);
}
const musicVer = Number((sw.match(/const CACHE_VERSION = 'v(\d+)'/) || [])[1]);
const rootSw = fs.readFileSync(path.join(dir, '..', '..', 'sw.js'), 'utf8');
const rootVer = Number((rootSw.match(/const CACHE_NAME = `\$\{CACHE_PREFIX\}v(\d+)`/) || [])[1]);
assert.ok(musicVer > 24, 'music sw version should be bumped');
assert.ok(rootVer > 136, 'root sw version should be bumped when music sw bumped');
for (const f of ['match.js', 'playlist-import.js', 'download-core.js', 'filename-template.js', 'source-manifest.js']) {
  assert.ok(rootSw.includes('${BASE_PATH}games/music/' + f + '`'), 'root sw precache missing music/' + f);
}

const partials = read('cache-store.js');
for (const fn of ['getPartialSize', 'appendPartial', 'readPartialBlob', 'deletePartial', 'canUsePartials']) {
  assert.ok(partials.includes('export ' + (fn === 'canUsePartials' ? 'function' : 'async function') + ' ' + fn), 'cache-store missing ' + fn);
}

console.log('music verify OK: match / import / range / queue / filename / manifest / lrc wiring');
