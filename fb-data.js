/* fb-data.js — طبقة بيانات Firestore للتطبيق، بـREST من غير SDK.
   الحالة: مكتوبة ولسه مش متوصلة بالصفحة (مفيش <script> ليها في index.html)،
   عشان ماتغيّرش أي سلوك لحد ما قاعدة البيانات وطريقة الدخول يتفتحوا. */
(function (global) {
  'use strict';
  const IDB = 'https://identitytoolkit.googleapis.com/v1/';
  const TOK = 'https://securetoken.googleapis.com/v1/token';
  const FS = 'https://firestore.googleapis.com/v1/projects/';
  const PROJECT = 'mataloub';

  let cfg = { key: '', project: PROJECT };
  let auth = null;          /* { idToken, uid, refreshToken, exp } */
  let pending = null;       /* وعد واحد للدخول، مفيش تسجيل مكرر */

  function key() { return cfg.key || (global.__cfg && global.__cfg.firebase && global.__cfg.firebase.apiKey) || ''; }

  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.error && j.error.message) || ('http' + r.status)); return j; }); });
  }

  /* دخول مجهول: هوية للجهاز، من غير إيميل ولا باسورد */
  function signInAnon() {
    if (auth && Date.now() < auth.exp - 60000) return Promise.resolve(auth);
    if (pending) return pending;
    pending = post(IDB + 'accounts:signUp?key=' + encodeURIComponent(key()), { returnSecureToken: true })
      .then(function (j) {
        auth = { idToken: j.idToken, uid: j.localId, refreshToken: j.refreshToken, exp: Date.now() + (Number(j.expiresIn || 3600) * 1000) };
        pending = null;
        return auth;
      })
      .catch(function (e) { pending = null; throw e; });
    return pending;
  }

  function refresh() {
    if (!auth || !auth.refreshToken) return signInAnon();
    return post(TOK + '?key=' + encodeURIComponent(key()), { grant_type: 'refresh_token', refresh_token: auth.refreshToken })
      .then(function (j) {
        auth.idToken = j.id_token; auth.refreshToken = j.refresh_token || auth.refreshToken;
        auth.exp = Date.now() + (Number(j.expires_in || 3600) * 1000);
        return auth;
      });
  }

  function token() {
    return (auth && Date.now() < auth.exp - 60000) ? Promise.resolve(auth.idToken) : refresh().then(function (a) { return a.idToken; });
  }

  function docUrl(path) {
    return FS + cfg.project + '/databases/(default)/documents/' + path;
  }

  /* تحويل قيم JS لشكل Firestore */
  function val(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
    if (typeof v === 'object') { const f = {}; Object.keys(v).forEach(function (k) { f[k] = val(v[k]); }); return { mapValue: { fields: f } }; }
    return { stringValue: String(v) };
  }
  function plain(v) {
    if (!v || typeof v !== 'object') return null;
    if ('nullValue' in v) return null;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('stringValue' in v) return v.stringValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain);
    if ('mapValue' in v) { const o = {}; const f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = plain(f[k]); }); return o; }
    return null;
  }

  function get(path) {
    return token().then(function (t) {
      return fetch(docUrl(path), { headers: { Authorization: 'Bearer ' + t } }).then(function (r) {
        if (r.status === 404) return null;
        return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.error && j.error.message) || ('http' + r.status)); return plain({ mapValue: { fields: j.fields || {} } }); });
      });
    });
  }

  function set(path, obj) {
    const fields = {};
    Object.keys(obj || {}).forEach(function (k) { fields[k] = val(obj[k]); });
    return token().then(function (t) {
      return fetch(docUrl(path) + '?updateMask.fieldPaths=' + Object.keys(fields).join('&updateMask.fieldPaths='), {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: fields })
      }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.error && j.error.message) || ('http' + r.status)); return true; }); });
    });
  }

  function del(path) {
    return token().then(function (t) {
      return fetch(docUrl(path), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t } })
        .then(function (r) { if (!r.ok && r.status !== 404) throw new Error('http' + r.status); return true; });
    });
  }

  global.FBData = {
    configure: function (o) { cfg = Object.assign(cfg, o || {}); },
    signInAnon: signInAnon,
    uid: function () { return auth ? auth.uid : ''; },
    get: get, set: set, del: del
  };
})(window);
