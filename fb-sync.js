/* fb-sync.js — مزامنة بيانات التطبيق مع Firestore.
   الحالة: مطفية (FB_SYNC_ENABLED = false). مابتلمسش أي حاجة لحد ما تتفتح.
   القاعدة: كتابة بس (dual write) — مفيش قراية ولا مسح لأي حاجة على الجهاز. */
(function (global) {
  'use strict';
  const FB_SYNC_ENABLED = false;      /* ← تتفتح بعد ما دخول جوجل يتأكد على تليفونه */
  const IDB = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=';
  const FS = 'https://firestore.googleapis.com/v1/projects/mataloub/databases/(default)/documents/';

  let sess = null;   /* { uid, idToken, exp } */
  let busy = false;
  let lastAt = 0;

  /* الفلاج: ثابت مطفّي، أو مفتاح محلي بنستخدمه في الاختبار بس */
  function on() {
    if (FB_SYNC_ENABLED) return true;
    try { return global.localStorage && localStorage.getItem('matloub.fbsync') === '1'; } catch (e) { return false; }
  }

  function key() {
    try { return (global.__cfg && global.__cfg.firebase && global.__cfg.firebase.apiKey) || ''; } catch (e) { return ''; }
  }

  /* هوية Firebase من توكن جوجل اللي التطبيق أخده أصلاً لدرايف — مفيش دخول تاني */
  async function auth() {
    if (sess && Date.now() < sess.exp - 60000) return sess;
    let tok = '';
    try { tok = (typeof driveTokenLive === 'function' ? driveTokenLive() : '') || ''; } catch (e) {}
    if (!tok) throw new Error('no-google-token');
    const body = { postBody: 'access_token=' + encodeURIComponent(tok) + '&providerId=google.com', requestUri: 'http://localhost', returnSecureToken: true };
    const r = await fetch(IDB + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(function () { return {}; });
    if (!j.idToken || !j.localId) throw new Error('fb-auth-' + ((j.error && j.error.message) || r.status));
    sess = { uid: j.localId, idToken: j.idToken, exp: Date.now() + (Number(j.expiresIn || 3600) * 1000) };
    return sess;
  }

  function val(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
    if (typeof v === 'object') { const f = {}; Object.keys(v).forEach(function (k) { f[k] = val(v[k]); }); return { mapValue: { fields: f } }; }
    return { stringValue: String(v) };
  }
  function fields(obj) {
    const out = {};
    Object.keys(obj || {}).forEach(function (k) { if (obj[k] !== undefined && obj[k] !== null) out[k] = val(obj[k]); });
    return out;
  }
  function patch(path, obj, s) {
    const f = fields(obj);
    const mask = Object.keys(f).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&');
    return fetch(FS + path + (mask ? '?' + mask : ''), {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + s.idToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: f })
    }).then(function (r) { if (!r.ok) throw new Error('fb-write-' + r.status); return true; });
  }

  function itemId(it) {
    return String(it.id || '').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 120) || ('i' + Math.random().toString(36).slice(2, 10));
  }

  /* كتابة كل الحاجات (مهامه وتعديلاته) — دفعة صغيرة في كل مرة، ومن غير أي مسح */
  async function pushAll() {
    if (!on() || busy) return;
    busy = true;
    try {
      const s = await auth();
      const items = (global.state && state.items) || [];
      await patch('users/' + s.uid + '/meta/app', { build: (typeof BUILD === 'string' ? BUILD : ''), updatedAt: Date.now(), count: items.length }, s);
      const slice = items.slice(0, 200);
      for (const it of slice) {
        await patch('users/' + s.uid + '/items/' + itemId(it), {
          title: it.title || '', course: it.course || '', due: it.due || '', end: it.end || '',
          place: it.place || '', note: it.note || '', kind: it.kind || '', priority: it.priority || '',
          done: !!it.done, src: it.src || '', updatedAt: Date.now()
        }, s);
      }
      lastAt = Date.now();
    } catch (e) {
      /* مفيش تسجيل دخول أو مفيش نت: بنسكت، مفيش أي أثر على الشاشة */
    } finally {
      busy = false;
    }
  }

  /* فحص الاتصال: بيحوّل توكن جوجل لهوية Firebase ويكتب مستند واحد صغير.
     مش بينقل أي بيانات — بس بنعرف منه إن الدخول والكتابة شغالين. */
  async function probe() {
    try {
      const s = await auth();
      const at = Date.now();
      const ua = (navigator.userAgent || '').slice(0, 80);
      await patch('users/' + s.uid + '/meta/app', { build: (typeof BUILD === 'string' ? BUILD : ''), at: at, ua: ua }, s);
      try { localStorage.setItem('matloub.fb', JSON.stringify({ uid: s.uid, at: at })); } catch (e) {}
      return { uid: s.uid, at: at };
    } catch (e) {
      try { localStorage.setItem('matloub.fb', JSON.stringify({ uid: '', at: 0, err: String(e && e.message || e) })); } catch (e2) {}
      return null;
    }
  }
  function fbState() {
    try { return JSON.parse(localStorage.getItem('matloub.fb') || '{}'); } catch (e) { return {}; }
  }

  global.FBSync = {
    probe: probe,
    state: fbState,
    enabled: on,
    push: pushAll,
    lastAt: function () { return lastAt; }
  };
})(window);
