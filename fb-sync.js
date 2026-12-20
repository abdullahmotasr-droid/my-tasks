/* fb-sync.js — مزامنة بيانات التطبيق مع Firestore.
   الحالة: مطفية (FB_SYNC_ENABLED = false). مابتلمسش أي حاجة لحد ما تتفتح.
   القاعدة: كتابة بس (dual write) — مفيش قراية ولا مسح لأي حاجة على الجهاز. */
(function (global) {
  'use strict';
  const FB_SYNC_ENABLED = true;       /* v469: كتابة موازية فقط — مفيش قراية ولا مسح */
  const IDB = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=';
  const ANON = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=';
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

  /* v473: الهوية المجهولة بتتحفظ — قبل كده كل فتحة كانت بتعمل مستخدم جديد
     والبيانات بتتوزع على uids مختلفة. بنحفظ الـrefresh token ونجدد بيه. */
  function anonLoad() { try { return JSON.parse(global.localStorage.getItem('matloub.fbanon') || '{}') || {}; } catch (e) { return {}; } }
  function anonSave(s) { try { global.localStorage.setItem('matloub.fbanon', JSON.stringify({ uid: s.uid, refreshToken: s.refreshToken || '', at: Date.now() })); } catch (e) {} }
  function anonForget() { try { global.localStorage.removeItem('matloub.fbanon'); } catch (e) {} }
  /* v537: جلسة جوجل بقت تتحفظ — توكن جوجل بيموت بعد ساعة، وكان التطبيق يعتبره
     مسجّل خروج كل ساعة ويطلب منه يسجّل دخول تاني. بنحفظ refresh token بتاع Firebase
     اللي طلع من تحويل جوجل، ونجدد بيه الجلسة من غير ما نطلب منه حاجة. */
  function gLoad() { try { return JSON.parse(global.localStorage.getItem('matloub.fbgoogle') || '{}') || {}; } catch (e) { return {}; } }
  function gSave(o) { try { global.localStorage.setItem('matloub.fbgoogle', JSON.stringify({ uid: o.uid || '', refreshToken: o.refreshToken || '', at: Date.now() })); } catch (e) {} }
  function gForget() { try { global.localStorage.removeItem('matloub.fbgoogle'); } catch (e) {} }
  /* v537: «افصل وسيب البيانات» — بنوقف أي رفع للسحابة لحد ما يسجّل دخول تاني */
  function localOnlyNow() {
    try { return JSON.parse(global.localStorage.getItem('matloub.theme') || '{}').localOnly === true; } catch (e) { return false; }
  }
  function noteErr(m) { try { global.localStorage.setItem('matloub.fberr', JSON.stringify({ m: String(m).slice(0, 160), at: Date.now() })); } catch (e) {} }
  /* v495: الخطأ بيتشال أول ما الكتابة تنجح — السطر في «حول» لازم يقول الحالة الحالية مش خطأ قديم */
  function clearErr() { try { global.localStorage.removeItem('matloub.fberr'); } catch (e) {} }
  function lastErr() { try { return JSON.parse(global.localStorage.getItem('matloub.fberr') || '{}') || {}; } catch (e) { return {}; } }

  /* هوية Firebase من توكن جوجل اللي التطبيق أخده أصلاً لدرايف — مفيش دخول تاني */
  async function auth() {
    if (sess && Date.now() < sess.exp - 60000) return sess;
    /* 1) الأفضل: هوية من توكن جوجل بتاعه (نفس التوكن اللي التطبيق بياخده لدرايف) */
    let tok = '';
    try { tok = (typeof driveTokenLive === 'function' ? driveTokenLive() : '') || ''; } catch (e) {}
    /* v483: التوكن المحفوظ ممكن يكون منتهي أو مش صالح للنداء ده — بنتأكد قبل التحويل */
    if (tok) {
      try {
        const chk = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + tok } });
        if (!chk.ok) {
          /* v541: ممنوع نجدد توكن جوجل من هنا — النداء ده بيفتح صفحة جوجل في المتصفح
             جوه التطبيق، وده اللي كان بيرمي المستخدم على صفحة تسجيل دخول وهو داخل أصلاً.
             الهوية بقت تتجدد من جلسة Firebase المحفوظة تحت، والدرايف ليه طريقه لوحده. */
          noteErr('google: token rejected ' + chk.status + ' — بنكمل بالجلسة المحفوظة');
          tok = '';
        }
      } catch (eChk) { tok = ''; }
    }
    if (tok) {
      try {
        const body = { postBody: 'access_token=' + encodeURIComponent(tok) + '&providerId=google.com', requestUri: 'http://localhost', returnSecureToken: true };
        const r = await fetch(IDB + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(function () { return {}; });
        if (j.idToken && j.localId) {
          sess = { uid: j.localId, idToken: j.idToken, exp: Date.now() + (Number(j.expiresIn || 3600) * 1000), kind: 'google', refreshToken: j.refreshToken || '' };
          if (j.refreshToken) gSave({ uid: j.localId, refreshToken: j.refreshToken });
          anonForget();
          return sess;
        }
        noteErr('google: ' + ((j.error && j.error.message) || 'no-token'));
      } catch (e2) { noteErr('google: ' + (e2 && e2.message || e2)); }
    }
    /* 1.5) جلسة جوجل محفوظة — بنجددها بالـrefresh token بتاعها.
       ده اللي بيمنع إن التطبيق يطلب منه يسجّل دخول كل ما توكن جوجل يخلص. */
    const gs = gLoad();
    if (gs && gs.refreshToken) {
      try {
        const rg = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(key()), {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(gs.refreshToken)
        });
        const jg = await rg.json().catch(function () { return {}; });
        if (jg.id_token && jg.user_id) {
          sess = { uid: jg.user_id, idToken: jg.id_token, exp: Date.now() + (Number(jg.expires_in || 3600) * 1000), kind: 'google', refreshToken: jg.refresh_token || gs.refreshToken };
          gSave({ uid: jg.user_id, refreshToken: sess.refreshToken });
          return sess;
        }
        /* الـrefresh token اترفض (اتلغى أو الحساب اتغير) — بنشيله ونكمل بالطرق التانية */
        if (jg && jg.error && String(jg.error).toUpperCase().indexOf('INVALID') >= 0) gForget();
        noteErr('google-refresh: ' + ((jg.error && (jg.error.message || jg.error)) || 'no-token'));
      } catch (eGR) { noteErr('google-refresh-net: ' + (eGR && eGR.message || eGR)); }
    }
    /* 2) وإلا هوية مجهولة على الجهاز — بنجدد المحفوظة الأول عشان تفضل نفس الهوية */
    const saved = anonLoad();
    if (saved && saved.refreshToken) {
      let netFail = null;
      try {
        const r3 = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(key()), {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(saved.refreshToken)
        });
        const j3 = await r3.json().catch(function () { return {}; });
        if (j3.id_token && j3.user_id) {
          sess = { uid: j3.user_id, idToken: j3.id_token, exp: Date.now() + (Number(j3.expires_in || 3600) * 1000), kind: 'anon', refreshToken: j3.refresh_token || saved.refreshToken };
          anonSave(sess);
          return sess;
        }
        noteErr('anon-refresh: ' + ((j3.error && (j3.error.message || j3.error)) || 'no-token'));
      } catch (e3) {
        /* v495: فشل شبكة مش سبب نعمل هوية مجهولة جديدة — كده البيانات بتتفرّق على حسابين.
           بنفشل المحاولة ونسيب الهوية المحفوظة زي ما هي لحد ما الشبكة ترجع. */
        netFail = String(e3 && e3.message || e3);
        noteErr('anon-refresh: ' + netFail);
      }
      if (netFail) throw new Error('fb-net: ' + netFail);
    }
    /* v533: لو فيه هوية محفوظة على الجهاز، ممنوع نعمل هوية مجهولة جديدة.
       ده اللي كان بيفرّق بياناته على عشرات الحسابات: كل فتحة كانت بتعمل uid جديد
       وبياخد نسخة ناقصة من اللي على الجهاز. دلوقتي بنفضل على الهوية القديمة. */
    {
      const keep = anonLoad();
      if (keep && keep.uid) {
        noteErr('anon: الهوية المحفوظة مش بتتجدد دلوقتي — البيانات بتفضل على الجهاز لحد ما الشبكة ترجع');
        throw new Error('fb-identity-kept');
      }
    }
    const r2 = await fetch(ANON + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
    const j2 = await r2.json().catch(function () { return {}; });
    if (!j2.idToken || !j2.localId) throw new Error('fb-auth-' + ((j2.error && j2.error.message) || r2.status));
    sess = { uid: j2.localId, idToken: j2.idToken, exp: Date.now() + (Number(j2.expiresIn || 3600) * 1000), kind: 'anon', refreshToken: j2.refreshToken };
    anonSave(sess);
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
    if (localOnlyNow()) return { skipped: 'local-only' };
    if (!on() || busy) return;
    busy = true;
    try {
      const s = await auth();
      let items = [];
      try { items = (typeof state !== 'undefined' && state && state.items) || []; } catch (eI) {}
      const now = Date.now();
      /* الهيكلة: profile / meta / subjects / items / days — كل نوع في مكانه */
      const prof = (typeof meProfile === 'function') ? meProfile() : {};
      if (prof && (prof.name || prof.email)) {
        await patch('users/' + s.uid + '/profile', { name: prof.name || '', email: prof.email || '', photo: prof.picture || '', at: now }, s);
      }
      await patch('users/' + s.uid + '/meta/app', { build: (typeof BUILD === 'string' ? BUILD : ''), at: now, count: items.length }, s);
      /* المواد وفصولها — قايمة مستقلة، مش جوه كل مهمة */
      let subs = [];
      try { subs = (typeof store !== 'undefined' && store && store.review && Array.isArray(store.review.subjects)) ? store.review.subjects : []; } catch (eS) {}
      const subIdByTitle = {};
      for (let i = 0; i < subs.length && i < 40; i++) {
        const sub = subs[i];
        const sid = String(sub.id || ('s' + i));
        subIdByTitle[String(sub.title || '')] = sid;
        await patch('users/' + s.uid + '/subjects/' + sid, { title: sub.title || '', order: i, at: now }, s);
      }
      const slice = items.slice(0, 200);
      for (const it of slice) {
        await patch('users/' + s.uid + '/items/' + itemId(it), {
          title: it.title || '', course: it.course || '', due: it.due || '', end: it.end || '',
          place: it.place || '', note: it.note || '', kind: it.kind || '', priority: it.priority || '',
          done: !!it.done, src: it.src || '', subjectId: subIdByTitle[String(it.course || '')] || '', at: now
        }, s);
      }
      /* لقطة اليوم — أرقام بس، عشان نعرف التقدم يوم بيوم */
      let days = {};
      try { days = (typeof store !== 'undefined' && store && store.days) ? store.days : {}; } catch (eD) {}
      const dayKeys = Object.keys(days).slice(-14);
      for (const k of dayKeys) {
        const d = days[k] || {};
        const doneN = Array.isArray(d.done) ? d.done.length : (Number(d.done) || 0);
        await patch('users/' + s.uid + '/days/' + k, { done: doneN, total: Number(d.total) || items.length, at: now }, s);
      }
      lastAt = now;
      clearErr();
    } catch (e) {
      /* مفيش تسجيل دخول أو مفيش نت: مفيش أثر على الشاشة، بس بنسجّل السبب للحالة */
      noteErr('push: ' + (e && e.message || e));
    } finally {
      busy = false;
    }
  }

  /* فحص الاتصال: بيحوّل توكن جوجل لهوية Firebase ويكتب مستند واحد صغير.
     مش بينقل أي بيانات — بس بنعرف منه إن الدخول والكتابة شغالين. */
  async function probe() {
    if (localOnlyNow()) return { skipped: 'local-only' };
    try {
      const s = await auth();
      const at = Date.now();
      const ua = (navigator.userAgent || '').slice(0, 80);
      await patch('users/' + s.uid + '/meta/app', { build: (typeof BUILD === 'string' ? BUILD : ''), at: at, ua: ua }, s);
      clearErr();
      try { localStorage.setItem('matloub.fb', JSON.stringify({ uid: s.uid, at: at })); } catch (e) {}
      return { uid: s.uid, at: at };
    } catch (e) {
      try { localStorage.setItem('matloub.fb', JSON.stringify({ uid: '', at: 0, err: String(e && e.message || e) })); } catch (e2) {}
      return null;
    }
  }
  function fbState() {
    let st = {};
    try { st = JSON.parse(localStorage.getItem('matloub.fb') || '{}'); } catch (e) { st = {}; }
    const e2 = lastErr();
    if (e2 && e2.m) { st.err = e2.m; st.errAt = e2.at || 0; }
    const a = anonLoad();
    if (!st.uid && a && a.uid) { st.uid = a.uid; st.at = a.at || 0; }
    return st;
  }

  /* v482: إجابة «تم / لم يتم» بتتكتب للسحابة عشان الإنسنت يقراها.
     المسار: users/{uid}/answers/{autoId} — الحقول: itemId, notifId, answer(done|no), title, at */
  async function answer(a) {
    const s2 = await auth();
    const id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await patch('users/' + s2.uid + '/answers/' + id, {
      itemId: String((a && a.itemId) || ''),
      notifId: String((a && a.notifId) || ''),
      answer: String((a && a.answer) || ''),
      title: String((a && a.title) || '').slice(0, 120),
      at: Date.now()
    }, s2);
    return id;
  }

  global.FBSync = {
    /* v488: سجل الأحداث بياخد نفس الهوية من غير ما يعمل تسجيل دخول تاني */
    tok: async function () { const s = await auth(); return { uid: s.uid, idToken: s.idToken }; },
    answer: answer,
    probe: probe,
    state: fbState,
    enabled: on,
    push: pushAll,
    lastAt: function () { return lastAt; },
    googleSaved: function () { const g = gLoad(); return !!(g && g.uid && g.refreshToken); },
    googleForget: function () { gForget(); }
  };
})(window);
