/* fb-log.js — v488: سجل أحداث في Firestore + مستندات حالة مشتقة (مستند صغير لكل حدث).
   الفكرة: أي حاجة بيعملها في التطبيق تتكتب على طول تحت uid بتاعه، عشان تتقرا من بره
   من غير تخمين. مفيش قراية من السحابة هنا — كتابة بس.

   المسارات:
     users/{uid}/events/{at}_{rand}_{type}   حدث واحد صغير لكل تاتش مهم
     users/{uid}/state/app                   آخر فتحة، آخر شاشة، عدد الأحداث
     users/{uid}/subject_state/{sid}         تقدّم المادة وآخر حاجة اتفتحت فيها
     users/{uid}/file_state/{fileId}         الملف: اتنزّل؟ اتفتح؟ آخر صفحة؟
*/
(function (global) {
  'use strict';
  const FS = 'https://firestore.googleapis.com/v1/projects/mataloub/databases/(default)/documents';
  const BASE = 'projects/mataloub/databases/(default)/documents/';
  const QKEY = 'matloub.evq';
  const SKEY = 'matloub.evstate';
  const FKEY = 'matloub.evfiles';
  const MAXQ = 200;
  const BATCH = 40;

  function load(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function buildName() { try { return (typeof BUILD === 'string') ? BUILD : ''; } catch (e) { return ''; } }
  function nowMs() { return Date.now(); }
  function safeId(s) { return String(s || '').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 100) || 'x'; }
  function short(s, n) { return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 90); }

  let q = load(QKEY, []);
  let timer = 0;
  let busy = false;

  /* ---------- تشفير قيم Firestore ---------- */
  function val(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
    if (typeof v === 'object') { const f = {}; Object.keys(v).forEach(function (k) { f[k] = val(v[k]); }); return { mapValue: { fields: f } }; }
    return { stringValue: String(v) };
  }
  function flds(obj) { const out = {}; Object.keys(obj || {}).forEach(function (k) { if (obj[k] !== undefined && obj[k] !== null) out[k] = val(obj[k]); }); return out; }
  function wEvent(path, obj) { return { update: { name: BASE + path, fields: flds(obj) } }; }
  function wMerge(path, obj) {
    const f = flds(obj);
    return { update: { name: BASE + path, fields: f }, updateMask: { fieldPaths: Object.keys(f) } };
  }

  /* v519: ملخص تقدّم واحد مقروء من بره — كل مادة خلص كام من كام، وآخر اللي خلصه بالاسم والوقت. */
  function progressDoc() {
    try {
      const items = (global.state && global.state.items) || [];
      const t0 = new Date(); t0.setHours(0, 0, 0, 0);
      let late = 0;
      items.forEach(function (it) {
        if (it.done) return;
        const d = it.due ? new Date(it.due) : null;
        if (d && !isNaN(d.getTime()) && d.getTime() < t0.getTime()) late++;
      });
      const dl = (((global.store && global.store.doneLog) || [])).slice(-40).map(function (r) {
        return { id: String(r.id || ''), title: short(r.title, 90), course: short(r.course, 60), at: Number(r.at) || (Date.parse(r.at) || 0) };
      });
      const subs = [];
      const rev = (typeof global.reviewState === 'function') ? global.reviewState() : null;
      if (rev && rev.subjects) rev.subjects.forEach(function (s) {
        let d = 0, tot = 0;
        (s.topics || []).forEach(function (t) {
          const kids = t.children || t.items || [];
          if (kids.length) { tot += kids.length; d += kids.filter(function (c) { return !!c.done; }).length; }
          else { tot += 1; d += (Number(t.pct) >= 100 || t.done) ? 1 : 0; }
        });
        subs.push({ id: String(s.id || ''), title: short(s.title, 90), done: d, total: tot });
      });
      return {
        at: nowMs(), build: buildName(),
        itemsDone: items.filter(function (it) { return !!it.done; }).length,
        itemsTotal: items.length, late: late,
        doneLog: dl, subjects: subs
      };
    } catch (e) { return null; }
  }

  /* ---------- الحالة المشتقة ---------- */
  function subjAgg(sid) {
    try {
      const s = (typeof global.reviewSubject === 'function') ? global.reviewSubject(sid) : null;
      if (!s) return null;
      /* أرقام التقدّم من نفس الدالة اللي التطبيق بيرسم بيها، مش حساب تاني ممكن يختلف */
      let done = 0, total = 0, pct = 0;
      if (typeof global.subjectPct === 'function') {
        const sp = global.subjectPct(s) || {};
        done = Number(sp.done) || 0; total = Number(sp.total) || 0; pct = Number(sp.pct) || 0;
      }
      const chapters = {};
      (s.topics || []).forEach(function (t) {
        const kids = t.children || t.items || [];
        if (kids.length) chapters[safeId(t.id)] = { done: kids.filter(function (c) { return !!c.done; }).length, total: kids.length };
      });
      const out = { title: short(s.title, 90), done: done, total: total, pct: pct, chapters: chapters };
      if (s.examAt) out.examAt = String(s.examAt);
      try { out.timeMs = (typeof global.subjectTimeMs === 'function') ? Number(global.subjectTimeMs(s)) || 0 : 0; } catch (eT) {}
      out.active = !!s.active;
      out.running = !!Number(s.startedAt);
      return out;
    } catch (e) { return null; }
  }
  function subjName(sid) {
    try {
      const s = (typeof global.reviewSubject === 'function') ? global.reviewSubject(sid) : null;
      if (s && s.title) return short(s.title, 90);
    } catch (e) {}
    return '';
  }

  /* ---------- خريطة التابات → أحداث ---------- */
  const TYPE = {
    'subject-open': 'subject_open', 'chapter-open': 'chapter_open', 'item-open': 'item_open',
    'item-toggle': 'item_toggle', 'toggle': 'item_toggle', 'topic-done': 'item_done', 'topic-again': 'item_undo',
    'day-done': 'item_done', 'notif-done': 'notif_done',
    'note-save': 'note_add', 'note-add': 'note_add', 'note-done': 'note_add', 'chp-note': 'note_add', 'rtopic-note': 'note_add',
    'rename-save': 'rename', 'reorder-done': 'reorder',
    'file-open': 'file_open', 'mng-open-file': 'file_open', 'open-local': 'file_open', 'open-embed': 'file_open',
    'drv-open-file': 'file_open', 'item-open-file': 'file_open', 'saved-open': 'file_open',
    'item-download': 'file_download', 'dl-lib': 'file_download', 'drv-dl': 'file_download', 'apk-download': 'file_download',
    'share-local': 'file_download', 'page-save-gallery': 'file_download',
    'pref-theme': 'settings_change', 'pref-fs': 'settings_change', 'pref-week': 'settings_change', 'pref-defer': 'settings_change',
    'lang-set': 'settings_change', 'gr-weights': 'settings_change', 'gr-quizmode': 'settings_change', 'color-set': 'settings_change',
    'about-open': 'screen_open', 'app-settings-open': 'screen_open', 'settings-close': 'screen_open',
    'storage-open-page': 'screen_open', 'sync-open': 'screen_open', 'trash-open': 'screen_open',
    'notif-open-page': 'screen_open', 'notif-close-page': 'screen_open', 'rsheet-done': 'screen_open',
    /* v529: أحداث الحساب كانت بتضيع — الدوسة على الخروج أو الدخول ماكانش ليها أي أثر في السجل */
    'signout-ask': 'signout_ask', 'signout-now': 'signout_now', 'acc-sync-now': 'acc_sync',
    'signin-go': 'signin_go', 'drive-connect': 'signin_go', 'ms-login': 'signin_go',
    'ms-signin': 'signin_go', 'viewer-signin': 'signin_go', 'drive-open-page': 'screen_open'
  };

  function logTap(act, el, pre) {
    let type = TYPE[act] || '';
    if (!type) {
      if (act === 'session-toggle' || act === 'subject-start' || act === 'subject-stop') {
        type = pre.running ? 'session_stop' : 'session_start';
      } else return;
    }
    const sid = el.getAttribute('data-subject') || el.getAttribute('data-id') || '';
    let name = short(el.textContent, 70);
    const d = { act: act, scr: (global.ui && ui.tab) || '' };
    if (sid) d.sid = sid;
    if (el.getAttribute('data-topic')) d.tid = el.getAttribute('data-topic');
    if (el.getAttribute('data-item')) d.iid = el.getAttribute('data-item');
    if (el.getAttribute('data-note')) d.nid = el.getAttribute('data-note');
    if (el.getAttribute('data-file') || el.getAttribute('data-id')) d.file = el.getAttribute('data-file') || el.getAttribute('data-id');
    if (name) d.name = name;
    ev(type, d);
  }

  /* ---------- تسجيل حدث ---------- */
  function ev(type, data) {
    const d = data || {};
    const e = { type: String(type || ''), at: nowMs(), b: buildName() };
    ['sid', 'tid', 'iid', 'name', 'file', 'scr', 'act', 's', 'v', 'from', 'to'].forEach(function (k) {
      if (d[k] === undefined || d[k] === null || d[k] === '') return;
      e[k] = (typeof d[k] === 'number') ? d[k] : short(d[k], 120);
    });
    q.push(e);
    if (q.length > MAXQ) q.splice(0, q.length - MAXQ);
    save(QKEY, q);
    schedule();
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(function () { timer = 0; flush(); }, 1200);
  }

  /* ---------- الكتابة ---------- */
  async function tok() {
    try {
      if (!(global.FBSync && typeof global.FBSync.tok === 'function')) return null;
      return await global.FBSync.tok();
    } catch (e) { return null; }
  }

  async function flush() {
    if (busy || !q.length) return;
    const t = await tok();
    if (!t || !t.uid || !t.idToken) return;
    busy = true;
    const batch = q.slice(0, BATCH);
    const base = 'users/' + t.uid + '/';
    const writes = [];
    const seenSub = {}, seenFile = {};
    let lastAt = 0, lastScr = '';
    batch.forEach(function (e) {
      const id = String(e.at) + '_' + Math.random().toString(36).slice(2, 7) + '_' + safeId(e.type);
      writes.push(wEvent(base + 'events/' + id, e));
      if (e.at > lastAt) lastAt = e.at;
      if (e.scr) lastScr = e.scr;
      if (e.sid) seenSub[e.sid] = true;
      if (e.file && (e.type === 'file_open' || e.type === 'file_download')) seenFile[e.file] = e;
    });
    /* حالة المادة: أرقام التقدم وآخر حاجة اتفتحت — مستند واحد لكل مادة */
    Object.keys(seenSub).forEach(function (sid) {
      const agg = subjAgg(sid);
      const last = batch.filter(function (e) { return String(e.sid) === String(sid); }).pop() || {};
      const obj = { sid: sid, title: (agg && agg.title) || subjName(sid) || '', updatedAt: lastAt, lastEvent: last.type || '', lastItemId: last.iid || last.tid || '', lastItemName: last.name || '' };
      if (agg) { obj.done = agg.done; obj.total = agg.total; obj.pct = agg.pct; obj.chapters = agg.chapters; obj.active = agg.active; obj.running = agg.running; obj.timeMs = agg.timeMs || 0; if (agg.examAt) obj.examAt = agg.examAt; }
      if (last.type === 'subject_open' || last.type === 'chapter_open' || last.type === 'item_open') obj.lastOpenedAt = last.at;
      writes.push(wMerge(base + 'subject_state/' + safeId(sid), obj));
    });
    /* حالة الملفات: اتنزّل؟ اتفتح؟ آخر صفحة؟ — العدادات محفوظة على الجهاز */
    const fstate = load(FKEY, {});
    Object.keys(seenFile).forEach(function (fid) {
      const e = seenFile[fid];
      const cur = fstate[fid] || { opens: 0, downloads: 0 };
      if (e.type === 'file_download') { cur.downloads = (cur.downloads || 0) + 1; cur.downloaded = true; cur.downloadedAt = e.at; }
      else { cur.opens = (cur.opens || 0) + 1; cur.openedAt = e.at; }
      cur.name = cur.name || e.name || '';
      fstate[fid] = cur;
      const obj = { fileId: fid, name: cur.name, updatedAt: lastAt, opens: cur.opens || 0, downloads: cur.downloads || 0 };
      if (cur.downloaded) { obj.downloaded = true; obj.downloadedAt = cur.downloadedAt || 0; }
      if (cur.openedAt) obj.openedAt = cur.openedAt;
      writes.push(wMerge(base + 'file_state/' + safeId(fid), obj));
    });
    save(FKEY, fstate);
    /* حالة التطبيق */
    const st = load(SKEY, { opens: 0, events: 0 });
    st.events = (st.events || 0) + batch.length;
    st.lastEventAt = lastAt;
    if (lastScr) st.lastScreen = lastScr;
    save(SKEY, st);
    const pr = progressDoc();
    if (pr) writes.push(wMerge(base + 'state/progress', pr));
    writes.push(wMerge(base + 'state/app', {
      build: buildName(), uid: t.uid, lastEventAt: lastAt, events: st.events,
      lastScreen: st.lastScreen || '', lastOpenAt: st.lastOpenAt || 0, updatedAt: nowMs()
    }));
    try {
      const r = await fetch(FS + ':commit', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + t.idToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes: writes })
      });
      if (!r.ok) {
        let txt = '';
        try { txt = await r.text(); } catch (eT) {}
        throw new Error('commit-' + r.status + ' ' + String(txt).slice(0, 220));
      }
      q = q.slice(batch.length);
      save(QKEY, q);
    } catch (err) {
      try { localStorage.setItem('matloub.evErr', JSON.stringify({ m: String(err && err.message || err), at: nowMs() })); } catch (e2) {}
    } finally {
      busy = false;
      if (q.length) schedule();
    }
  }

  /* ---------- الالتقاط ---------- */
  function preState(el) {
    const out = { running: false };
    try {
      const sid = el.getAttribute('data-subject') || el.getAttribute('data-id') || '';
      const s = (global.reviewSubject && sid) ? global.reviewSubject(sid) : null;
      if (s) out.running = !!(Number(s.startedAt) || 0);
    } catch (e) {}
    return out;
  }
  function wire() {
    document.addEventListener('click', function (e) {
      const t = e.target && e.target.closest ? e.target.closest('[data-act],[data-tab]') : null;
      if (!t) return;
      const tab = t.getAttribute('data-tab');
      if (tab) { ev('screen_open', { scr: tab, act: 'tab' }); return; }
      const act = t.getAttribute('data-act') || '';
      if (!act || act === 'sheet-close' || act === 'modal-close') return;
      logTap(act, t, preState(t));
    }, true);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush();
    });
    global.addEventListener('pagehide', function () { flush(); });
    /* فتحة التطبيق */
    const st = load(SKEY, { opens: 0, events: 0 });
    st.opens = (st.opens || 0) + 1;
    st.lastOpenAt = nowMs();
    save(SKEY, st);
    ev('app_open', { scr: (global.ui && ui.tab) || 'today', b: buildName() });
    try {
      if (global.FBSync && global.FBSync.enabled && global.FBSync.enabled()) { /* التوكن جاهز بعد أول مزامنة */ }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  /* v501: كتابة/تحديث مستند حالة مباشرة (فهرسة الملفات مثلًا) */
  const pendingState = {};
  let stateTimer = 0;
  function writeState(coll, id, obj) {
    try {
      const key = String(coll) + '/' + String(id);
      pendingState[key] = { coll: String(coll), id: String(id), obj: obj || {} };
      if (stateTimer) return;
      stateTimer = setTimeout(flushState, 1500);
    } catch (e) {}
  }
  async function flushState() {
    stateTimer = 0;
    const keys = Object.keys(pendingState);
    if (!keys.length) return;
    const t = await tok();
    if (!t || !t.uid || !t.idToken) return;
    const base = 'users/' + t.uid + '/';
    const writes = [];
    keys.forEach(function (k) {
      const it = pendingState[k];
      delete pendingState[k];
      writes.push(wMerge(base + it.coll + '/' + safeId(it.id), Object.assign({ updatedAt: nowMs() }, it.obj)));
    });
    try {
      const r = await fetch(FS + ':commit', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + t.idToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes: writes })
      });
      if (!r.ok) throw new Error('state-' + r.status);
    } catch (e2) {
      try { localStorage.setItem('matloub.evErr', JSON.stringify({ m: String(e2 && e2.message || e2), at: nowMs() })); } catch (e3) {}
    }
  }

  /* v520: الإتمام بيتسجل من مكان واحد (setDone) — كل الطرق (الدائرة، الإشعار، السحب، الشيت)
     بتعدي من هنا، فمبقاش ينفع حاجة تتعلّم خلص من غير ما تتسجل. */
  function logDone(it, done) {
    if (!it) return;
    ev(done ? 'item_done' : 'item_undo', {
      iid: String(it.id || ''), name: short(it.title, 90),
      s: short(it.course, 60), v: short(it.due, 20), act: 'setDone'
    });
  }
  global.FBLog = {
    ev: ev,
    done: logDone,
    writeState: writeState,
    flush: flush,
    queued: function () { return q.length; },
    state: function () { return load(SKEY, {}); },
    lastErr: function () { try { return JSON.parse(localStorage.getItem('matloub.evErr') || '{}'); } catch (e) { return {}; } }
  };
})(window);
