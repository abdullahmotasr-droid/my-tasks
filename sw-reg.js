/* v328: اتشال من index.html عشان CSP يمنع أي سكريبت داخلي */
if ('serviceWorker' in navigator) {
  var hadController = !!navigator.serviceWorker.controller;
  var swReloaded = false;
  // A new service worker taking over: refresh once, silently, so the new build shows
  // without him touching anything. Skipped on the very first install (no controller yet).
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController || swReloaded) return;
    // v274: مفيش ريلود تاني لو لسه بدّل اللغة
    try { if (Date.now() - Number(sessionStorage.getItem('matloub.langReloadAt') || 0) < 8000) return; } catch (e) {}
    try { if (sessionStorage.getItem('swAuto') === '1') return; sessionStorage.setItem('swAuto', '1'); } catch (e) {}
    swReloaded = true;
    window.location.reload();
  });
  var lastCheck = 0;
  var checkSw = function (force) {
    var now = Date.now();
    if (!force && now - lastCheck < 60000) return;
    lastCheck = now;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(function (reg) {
      if (reg.update) reg.update().catch(function () {});
    }).catch(function () {});
  };
  window.addEventListener('load', function () { checkSw(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkSw(false);
  });
}
