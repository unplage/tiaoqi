/*
 * 字斟名酌 · 扫库 Worker
 * 在后台线程执行全库扫描，避免阻塞手机页面。
 */
importScripts('./data.js', './engine.js');

var idiomLoaded = false;
var poetryLoaded = false;

function ensureIdiomLoaded() {
  if (idiomLoaded) return;
  importScripts('./idiom-data.js');
  self.NamingEngine.setIdiomData(self.NAMING_IDIOM_DATA);
  idiomLoaded = true;
}

function ensurePoetryLoaded() {
  if (poetryLoaded) return;
  importScripts('./poetry-data.js');
  self.NamingEngine.setPoetryData(self.NAMING_POETRY_DATA);
  poetryLoaded = true;
}

self.onmessage = function (event) {
  var data = event.data || {};
  if (data.type !== 'scan' && data.type !== 'idiom' && data.type !== 'poetry' && data.type !== 'generate') return;
  try {
    if (data.type === 'generate') {
      var generateResult = self.NamingEngine.generateNames(data.options || {});
      self.postMessage({ id: data.id, result: generateResult });
      return;
    }
    if (data.type === 'idiom') {
      ensureIdiomLoaded();
      var idiomResult = self.NamingEngine.idiomCandidates(data.options || {});
      self.postMessage({ id: data.id, result: idiomResult });
      return;
    }
    if (data.type === 'poetry') {
      ensurePoetryLoaded();
      var poetryResult = self.NamingEngine.poetryCandidates(data.options || {});
      self.postMessage({ id: data.id, result: poetryResult });
      return;
    }
    var result = self.NamingEngine.scanTop(data.options || {}, function (progress) {
      self.postMessage({ id: data.id, progress: progress });
    });
    self.postMessage({ id: data.id, result: result });
  } catch (err) {
    self.postMessage({ id: data.id, error: String(err && err.message ? err.message : err) });
  }
};
