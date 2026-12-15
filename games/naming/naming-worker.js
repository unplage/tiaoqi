/*
 * 字斟名酌 · 扫库 Worker
 * 在后台线程执行全库扫描，避免阻塞手机页面。
 */
importScripts('./data.js', './engine.js');

self.onmessage = function (event) {
  var data = event.data || {};
  if (data.type !== 'scan') return;
  try {
    var result = self.NamingEngine.scanTop(data.options || {}, function (progress) {
      self.postMessage({ id: data.id, progress: progress });
    });
    self.postMessage({ id: data.id, result: result });
  } catch (err) {
    self.postMessage({ id: data.id, error: String(err && err.message ? err.message : err) });
  }
};
