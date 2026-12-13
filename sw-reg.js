/* v370: مفيش ريلود أوتوماتيك خالص.
   قبل كده: لما سيرفس-وركر جديد ياخد السيطرة كنا بنعمل location.reload() لوحدنا،
   وكان ده بيقفل التطبيق على وشه وهو بيشتغل. دلوقتي بنسجّل السيرفس-وركر وبنفحص
   التحديث في الخلفية بس — التحديث بيحصل لما هو يدوس «حدّث» بنفسه. */
if ('serviceWorker' in navigator) {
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
