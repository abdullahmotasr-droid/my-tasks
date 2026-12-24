'use strict';

/* ================= constants ================= */

const APP_VERSION = '3.0';
const BUILD = 'v568';
/* v328: حدود حجم الملفات — حماية من إن مساحة التطبيق تتملى أو يتقفل المتصفح */
const FILE_MAX = 80 * 1024 * 1024;
const IMPORT_MAX = 30 * 1024 * 1024;
const APK_VERSION = '1.38';
try { document.documentElement.classList.add('is-booting'); } catch (e) {}
try { if (/MataloubApp\//.test(navigator.userAgent)) document.documentElement.classList.add('is-apk'); } catch (e) {}
/* ================= v214: التطبيق يصلّح نفسه لو الصفحة أو الملفات من نسخة قديمة في الكاش ================= */
function healStaleBuild() {
  try {
    if (Date.now() - Number(sessionStorage.getItem('matloub.heal') || 0) < 90000) return;
    sessionStorage.setItem('matloub.heal', String(Date.now()));
  } catch (e) {}
  try { if (window.caches && caches.keys) caches.keys().then(function (ks) { ks.forEach(function (k) { try { caches.delete(k); } catch (e) {} }); }); } catch (e) {}
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { try { r.unregister(); } catch (e) {} }); });
    }
  } catch (e) {}
  setTimeout(function () {
    try { location.replace(location.pathname + '?fresh=' + Date.now()); } catch (e) { try { location.reload(); } catch (e2) {} }
  }, 250);
}
(function checkBuild() {
  try {
    const m = document.querySelector('meta[name="build"]');
    const stamp = m ? String(m.getAttribute('content') || '') : '';
    if (stamp && stamp !== BUILD) { healStaleBuild(); return; }
  } catch (e) {}
  try {
    if (!navigator.onLine) return;
    fetch('./version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      const live = j && j.build ? String(j.build) : '';
      /* v454: نسخة جديدة على السيرفر مش عطل — بنعرض الشريط وننزّلها في الخلفية،
         بدل ما نمسح الكاش كل مرة ونخلّي التطبيق ينزّل نفسه من الأول. */
      if (live && live !== BUILD) { try { checkUpdate(false); } catch (eCU) {} }
    }).catch(function () {});
  } catch (e) {}
})();

const KEY = 'matloub.v2';
const KEY_V1 = 'matloub.v1';
const KEY_THEME = 'matloub.theme';
/* v548: علامة إن الجهاز اتمسح — تمنع أي رجوع من نسخة قديمة على الجهاز */
const WIPE_KEY = 'matloub.wiped';
const TASKS_URL = './tasks.json';
const FIELDS = ['title', 'course', 'due', 'end', 'place', 'note', 'kind', 'priority', 'done', 'doneAt', 'answerNoAt', 'moves'];

/* v171: اللغة — العربي هو الأساس، والإنجليزي بيقلب الاتجاه والنصوص اللي في الإطار */
const LANG_KEY = 'matloub.lang';
let LANG = 'ar';
try { const l = localStorage.getItem(LANG_KEY); if (l === 'en' || l === 'ar') LANG = l; } catch (e) {}
function T(ar, en) { return LANG === 'en' ? en : ar; }
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['الأحد', 'الاثنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
/* v521: المواد وألوانها وساعاتها بقت في القناة الخاصة (users/{uid}/data/personal)،
   مش في الكود. حد غريب بيفتح التطبيق مش شايف ولا مادة. */
let SUBJECTS = [];
const SUBJECT_COLOR = {};
function applySubjectList(list) {
  SUBJECTS = Array.isArray(list) ? list.filter(function (x) { return x && x.name; }) : [];
  Object.keys(SUBJECT_COLOR).forEach(function (k) { delete SUBJECT_COLOR[k]; });
  SUBJECTS.forEach(function (x) { SUBJECT_COLOR[x.name] = x.color || ''; });
}
const KINDS = { exam: 'امتحان', quiz: 'كويز', sheet: 'شيت', project: 'مشروع', mid: 'ميدتيرم', final: 'فاينل', submit: 'تسليم', event: 'موعد', task: 'مهمة' };
const KIND_ORDER = ['task', 'event', 'sheet', 'quiz', 'project', 'mid', 'final', 'exam', 'submit'];
const PRIOS = { high: 'عالية', normal: 'عادية', low: 'منخفضة' };
const PRIO_RANK = { high: 0, normal: 1, low: 2 };
/* v536: المادة الافتراضية — لازم تبقى أول خيار في منتقي المادة */
const GENERAL_COURSE = 'عام';
const SORTS = [
  { id: 'due', label: 'الأقرب أولاً' },
  { id: 'prio', label: 'الأولوية' },
  { id: 'course', label: 'المادة' }
];

function hexA(hex, a) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return 'rgba(0,0,0,' + a + ')';
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
/* ================= v394: سجل المواد — مادة واحدة بالـid لكل الشاشات =================
   المادة بقت كيان واحد في store.subjects: id + اسم + لون + ساعات + أسماء بديلة.
   المهام بتشاور على المادة باسمها (course)، والسجل بيترجم الاسم لسجل واحد،
   فتغيير الاسم أو اللون أو الساعات من مكان واحد بيبان في المهام والمراجعة والإحصائيات. */
function subjReg() {
  if (!store) return [];
  if (!store.subjects || !Array.isArray(store.subjects)) store.subjects = [];
  return store.subjects;
}
function subjAliases() { return store.subjectsAlias || (store.subjectsAlias = {}); }
function subjRegBuild() {
  if (!store) return;
  if (store.meta && store.meta.regV1) return;
  const reg = subjReg();
  const seen = Object.create(null);
  reg.forEach(function (e) { if (e && e.id) seen[e.id] = 1; if (e && e.title) subjAliases()[normTitle(e.title)] = e.id; });
  (mngSubjects() || []).forEach(function (s) {
    if (!s || !s.title) return;
    const key = normTitle(s.title);
    if (subjAliases()[key]) return;
    let e = reg.filter(function (x) { return x.id === s.id; })[0];
    if (!e) { e = { id: s.id, title: s.title, color: '', credits: 0, aliases: [] }; reg.push(e); }
    subjAliases()[key] = e.id;
  });
  coursesInData().forEach(function (c) {
    const key = normTitle(c);
    if (!c || subjAliases()[key]) return;
    const e = { id: 'sub-' + key.replace(/[^a-z0-9\u0621-\u064a]+/g, '-').slice(0, 40), title: c, color: '', credits: 0, aliases: [] };
    reg.push(e);
    subjAliases()[key] = e.id;
  });
  if (!store.meta) store.meta = {};
  if (state.items && state.items.length) store.meta.regV1 = 1;
  try { saveStore(); } catch (e) {}
  try { if (state.items && state.items.length) subjMergePass(); } catch (eM) {}
}
/* v394: دمج «فاينل X» مع «X» في سجل واحد من غير ما يضيع حاجة */
function subjWords(t) {
  return normTitle(t).replace(/[\/·,،()]/g, ' ').split(/\s+/).filter(Boolean).map(function (w) {
    return w.replace(/^ال/, '');
  });
}

function subjMergePass() {
  subjRegBuild();
  if (!state.items || !state.items.length) return 0;
  if (store.meta && store.meta.mergeV1 >= 2) return 0;
  const re = /^(?:فاينل|فينال|فاينال)\s+(.+)$/;
  let changed = 0;
  subjReg().slice().forEach(function (e) {
    if (!e || !e.title) return;
    const m = String(e.title).trim().match(re);
    if (!m) return;
    const base = String(m[1]).trim();
    const isFinal = function (x) { return /^(?:فاينل|فينال|فاينال)\s+/.test(String((x && x.title) || '').trim()); };
    const eWords = subjWords(e.title);
    const other = subjReg().filter(function (x) {
      if (!x || x === e) return false;
      if (isFinal(x)) return false;
      if (normTitle(x.title) === normTitle(base)) return true;
      if ((x.aliases || []).some(function (a) { return normTitle(a) === normTitle(base); })) return true;
      const xw = subjWords(x.title);
      if (!xw.length || xw.length > 2) return false;
      return xw.every(function (w) { return eWords.indexOf(w) >= 0; });
    })[0];
    if (!other) return;
    const sE = reviewSubject(e.id), sO = reviewSubject(other.id);
    const target = sE ? e : (sO ? other : e);
    const source = target === e ? other : e;
    const sT = reviewSubject(target.id), sS = reviewSubject(source.id);
    if (sT && sS && sT !== sS) {
      if (!Array.isArray(sT.topics)) sT.topics = [];
      (sS.topics || []).forEach(function (t) { if (t) sT.topics.push(t); });
      store.review.subjects = (store.review.subjects || []).filter(function (x) { return x.id !== sS.id; });
    }
    if (!Array.isArray(target.aliases)) target.aliases = [];
    [source.title].concat(source.aliases || []).forEach(function (a) {
      if (!a) return;
      if (normTitle(a) !== normTitle(target.title) && target.aliases.map(normTitle).indexOf(normTitle(a)) < 0) target.aliases.push(a);
      subjAliases()[normTitle(a)] = target.id;
    });
    if (!target.color && source.color) target.color = source.color;
    if (!target.credits && source.credits) target.credits = source.credits;
    subjAliases()[normTitle(target.title)] = target.id;
    store.subjects = subjReg().filter(function (x) { return x.id !== source.id; });
    changed++;
  });
  if (!store.meta) store.meta = {};
  store.meta.mergeV1 = 2;
  if (changed) { try { saveStore(); } catch (e) {} }
  return changed;
}

/* v400: تنظيف سجل وهمي — «أخلاقيات / ألماني» مكانش مادة، فبيتوزّع على أخلاقيات/ألماني */
function subjCleanupPass() {
  if (!store || !state.items || !state.items.length) return 0;
  if (store.meta && store.meta.cleanupV1) return 0;
  const junkTitle = 'أخلاقيات / ألماني';
  const junk = subjReg().filter(function (e) { return normTitle(e.title) === normTitle(junkTitle); })[0];
  let moved = 0;
  if (junk) {
    const eth = subjReg().filter(function (e) { return normTitle(e.title) === normTitle('أخلاقيات'); })[0];
    const ger = subjReg().filter(function (e) { return /ألمان|المان|german/i.test(String(e.title || '')); })[0];
    const isGer = function (t) { return /ألمان|المان|german/i.test(String(t || '')); };
    state.items.forEach(function (it) {
      if (!it.course) return;
      const rid = subjAliases()[normTitle(it.course)];
      if (rid !== junk.id) return;
      it.course = (isGer(it.title) && ger) ? ger.title : (eth ? eth.title : it.course);
      moved++;
    });
    const sJ = reviewSubject(junk.id);
    if (sJ) {
      const sE = eth ? reviewSubject(eth.id) : null;
      const sG = ger ? reviewSubject(ger.id) : null;
      (sJ.topics || []).slice().forEach(function (t) {
        const dest = (isGer(t.title) && sG) ? sG : (sE || sG);
        if (!dest) return;
        if (!Array.isArray(dest.topics)) dest.topics = [];
        dest.topics.push(t);
        sJ.topics = (sJ.topics || []).filter(function (x) { return x !== t; });
        moved++;
      });
      if (!(sJ.topics || []).length && store.review && Array.isArray(store.review.subjects)) {
        store.review.subjects = store.review.subjects.filter(function (x) { return x.id !== sJ.id; });
      }
    }
    delete subjAliases()[normTitle(junk.title)];
    store.subjects = subjReg().filter(function (e) { return e.id !== junk.id; });
  }
  if (!store.meta) store.meta = {};
  store.meta.cleanupV1 = 1;
  try { persist(); } catch (eP) {}
  saveStore();
  return moved;
}

/* v401: ساعات المواد اللي قالها هو — بتتحط مرة واحدة لو الخانة فاضية */
function creditsSeedPass() {
  if (!store || !state.items || !state.items.length) return 0;
  if (store.meta && store.meta.creditsV1) return 0;
  const map = CREDITS_MAP;
  if (!map || !Object.keys(map).length) return 0;
  let set = 0;
  subjReg().forEach(function (e) {
    if (!e || Number(e.credits) > 0) return;
    const keys = [e.title].concat(e.aliases || []);
    for (let i = 0; i < keys.length; i++) {
      const words = subjWords(keys[i]);
      for (const name in map) {
        if (normTitle(keys[i]) === normTitle(name) || words.indexOf(normTitle(name).replace(/^ال/, '')) >= 0) {
          e.credits = map[name];
          set++;
          return;
        }
      }
    }
  });
  if (!store.meta) store.meta = {};
  store.meta.creditsV1 = 1;
  saveStore();
  return set;
}

function subjById(id) {
  return subjReg().filter(function (e) { return e.id === id; })[0] || null;
}
function subjOf(name) {
  if (!name) return null;
  const id = subjAliases()[normTitle(name)];
  return id ? subjById(id) : null;
}
function subjDisplay(name) {
  const e = subjOf(name);
  return e ? e.title : name;
}
function subjColorOf(name) {
  const e = subjOf(name);
  if (e && e.color) return e.color;
  return '';
}
function subjCreditsOf(name) {
  const e = subjOf(name);
  return e && e.credits ? Number(e.credits) : 0;
}
function subjSetColor(name, hex) {
  subjRegBuild();
  let e = subjOf(name);
  if (!e) {
    e = { id: 'sub-' + Date.now().toString(36), title: name, color: '', credits: 0, aliases: [] };
    subjReg().push(e);
    subjAliases()[normTitle(name)] = e.id;
  }
  e.color = hex || '';
  saveStore();
  render();
}
function subjSetCredits(name, v) {
  subjRegBuild();
  let e = subjOf(name);
  if (!e) {
    e = { id: 'sub-' + Date.now().toString(36), title: name, color: '', credits: 0, aliases: [] };
    subjReg().push(e);
    subjAliases()[normTitle(name)] = e.id;
  }
  const n = parseFloat(v);
  e.credits = (isFinite(n) && n > 0) ? n : 0;
  saveStore();
}
/* تغيير اسم المادة: بيتغير في السجل وفي كل المهام وفي شجرة المراجعة */
function subjRename(oldName, newTitle) {
  const nn = String(newTitle || '').trim();
  if (!nn) return false;
  subjRegBuild();
  const e = subjOf(oldName);
  const old = String(oldName || '').trim();
  if (!e) return false;
  const wasKey = normTitle(e.title);
  e.title = nn;
  e.aliases = (e.aliases || []).filter(function (a) { return normTitle(a) !== normTitle(nn); });
  if (old && normTitle(old) !== normTitle(nn)) e.aliases.push(old);
  delete subjAliases()[wasKey];
  subjAliases()[normTitle(nn)] = e.id;
  (e.aliases || []).forEach(function (a) { subjAliases()[normTitle(a)] = e.id; });
  const eid = e.id;
  state.items.forEach(function (it) {
    if (!it.course) return;
    if (normTitle(it.course) === normTitle(old)) { it.course = nn; return; }
    const rid = subjAliases()[normTitle(it.course)];
    if (rid && rid === eid) it.course = nn;
  });
  const s2 = reviewSubject(e.id);
  if (s2) s2.title = nn;
  persist();
  saveStore();
  render();
  return true;
}
function subjAttachAlias(name, alias) {
  subjRegBuild();
  const e = subjOf(name);
  const a = String(alias || '').trim();
  if (!e || !a) return false;
  if (!Array.isArray(e.aliases)) e.aliases = [];
  if (e.aliases.map(normTitle).indexOf(normTitle(a)) < 0) e.aliases.push(a);
  subjAliases()[normTitle(a)] = e.id;
  state.items.forEach(function (it) { if (it.course && normTitle(it.course) === normTitle(a)) it.course = e.title; });
  persist();
  saveStore();
  render();
  return true;
}
function subjColorMap() {
  if (!store) return {};
  if (!store.meta) store.meta = {};
  if (!store.meta.subjectColors || typeof store.meta.subjectColors !== 'object') store.meta.subjectColors = {};
  return store.meta.subjectColors;
}
function kindColorMap() {
  if (!store) return {};
  if (!store.meta) store.meta = {};
  if (!store.meta.typeColors || typeof store.meta.typeColors !== 'object') store.meta.typeColors = {};
  return store.meta.typeColors;
}
function setSubjectColor(name, hex) {
  const m = subjColorMap();
  const k = normTitle(name);
  if (hex) m[k] = hex; else delete m[k];
  saveStore();
  render();
}
function setKindColor(kind, hex) {
  const m = kindColorMap();
  if (hex) m[kind] = hex; else delete m[kind];
  saveStore();
  render();
}
function kindColor(kind) {
  const m = kindColorMap();
  return m[kind] || '';
}
function subjCredits(name) {
  const rv = subjCreditsOf(name);
  if (rv) return rv;
  const m = (store && store.meta && store.meta.subjectCredits) || {};
  const v = parseFloat(m[normTitle(name)]);
  return isFinite(v) && v > 0 ? v : 0;
}
function setSubjCredits(name, v) { subjSetCredits(name, v); }
function subjectColor(course) {
  if (!course) return '#8a8a8a';
  const regC = subjColorOf(course);
  if (regC) return regC;
  const ov = subjColorMap()[normTitle(course)];
  if (ov) return ov;
  if (SUBJECT_COLOR[course]) return SUBJECT_COLOR[course];
  let h = 0;
  for (let i = 0; i < course.length; i++) h = (h * 31 + course.charCodeAt(i)) % 360;
  /* v481: ممنوع البنفسجي — النطاق بيتوزّع على الأحمر/البرتقالي/الأصفر والتركواز/الأخضر
     عشان أي مادة تفضل من عيلة ألوان التطبيق نفسها */
  const bands = [[12, 46], [150, 192]];
  const bd = bands[h % bands.length];
  const hue = bd[0] + (h % (bd[1] - bd[0]));
  return 'hsl(' + hue + ',42%,48%)';
}

/* ================= data layer ================= */

function emptyStore() { return { v: 2, base: [], edits: {}, added: [], removed: [], seen: [], log: {}, doneLog: [], meta: {}, notified: {}, dismissedSug: {}, localFiles: {}, review: { subjects: [], seeded: false } }; }

const DB_NAME = 'matloub';
const DB_STORE = 'kv';
const DB_KEY = 'state';
const DB_SAFETY = 'safety';
const DB_FILES = 'files';

let db = null;
let store = null;
let safetyInfo = null;

function openDB() {
  return new Promise(function (resolve, reject) {
    if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
    /* v290: من غير رقم إصدار — الإصدار الثابت (2) كان بيرفض الفتح لو الداتابيز اتحدّثت بعده */
    const req = indexedDB.open(DB_NAME);
    req.onupgradeneeded = function () {
      const d = req.result;
      if (!d.objectStoreNames.contains(DB_STORE)) d.createObjectStore(DB_STORE);
      if (!d.objectStoreNames.contains(DB_FILES)) d.createObjectStore(DB_FILES);
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

/* v289: بندوّر على الستورز الناقصة ونعملها بإصدار أعلى — البيانات القديمة بتفضل زي ما هي */
function dbMissingStores(d) {
  const out = [];
  if (!d || !d.objectStoreNames) return [DB_STORE, DB_FILES];
  if (!d.objectStoreNames.contains(DB_STORE)) out.push(DB_STORE);
  if (!d.objectStoreNames.contains(DB_FILES)) out.push(DB_FILES);
  return out;
}
function openDBVersioned(ver) {
  return new Promise(function (resolve, reject) {
    const req = indexedDB.open(DB_NAME, ver);
    req.onupgradeneeded = function () {
      const d = req.result;
      if (!d.objectStoreNames.contains(DB_STORE)) d.createObjectStore(DB_STORE);
      if (!d.objectStoreNames.contains(DB_FILES)) d.createObjectStore(DB_FILES);
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
    req.onblocked = function () { reject(new Error('blocked')); };
  });
}
async function repairDbStores(d) {
  if (!d) return d;
  const miss = dbMissingStores(d);
  if (!miss.length) return d;
  let ver = 0;
  try { ver = d.version || 0; } catch (e) { ver = 0; }
  try { d.close(); } catch (e) {}
  try {
    return await openDBVersioned(ver + 1);
  } catch (e) {
    try { return await openDB(); } catch (e2) { return null; }
  }
}

function idbGet(key) {
  return new Promise(function (resolve, reject) {
    if (!db) { resolve(null); return; }
    const tx = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key);
    tx.onsuccess = function () { resolve(tx.result || null); };
    tx.onerror = function () { reject(tx.error); };
  });
}

function idbSet(key, value) {
  return new Promise(function (resolve, reject) {
    if (!db) { resolve(false); return; }
    const tx = db.transaction(DB_STORE, 'readwrite').objectStore(DB_STORE).put(value, key);
    tx.onsuccess = function () { resolve(true); };
    tx.onerror = function () { reject(tx.error); };
  });
}

function normalizeStore(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.base)) return null;
  if (!p.edits || typeof p.edits !== 'object') p.edits = {};
  if (!Array.isArray(p.added)) p.added = [];
  if (!Array.isArray(p.removed)) p.removed = [];
  if (!Array.isArray(p.seen)) p.seen = [];
  if (!p.log || typeof p.log !== 'object') p.log = {};
  if (!p.meta || typeof p.meta !== 'object') p.meta = {};
  if (!p.prefs || typeof p.prefs !== 'object') p.prefs = {};
  if (!p.notified || typeof p.notified !== 'object') p.notified = {};
  if (!p.dismissedSug || typeof p.dismissedSug !== 'object') p.dismissedSug = {};
  if (!p.localFiles || typeof p.localFiles !== 'object') p.localFiles = {};
  if (!p.review || typeof p.review !== 'object' || !Array.isArray(p.review.subjects)) p.review = { subjects: [], seeded: false };
  p.review.subjects = p.review.subjects.filter(function (s) {
    return !(s && s.id === 'subj-met452' && !(s.topics || []).length);
  });
  p.v = 2;
  return p;
}

function legacyStore() {
  /* v548: بعد مسح البيانات ممنوع نرجّع نسخة قديمة من الجهاز */
  try { if (localStorage.getItem(WIPE_KEY)) return null; } catch (eW) { return null; }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = normalizeStore(JSON.parse(raw));
      if (p) return p;
    }
  } catch (e) {}
  return null;
}

function bootSubjects() { try { subjRegBuild(); } catch (eB) {} }

function saveStore() {
  if (!store) return;
  try { psScheduleSave(); } catch (ePS) {}
  if (db) {
    idbSet(DB_KEY, store).catch(function () {});
  } else {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }
  scheduleAutoBackup();
  backupSnapshotSoon();
}
/* v542: نسخة احتياطية كاملة على حسابه هو (نفس المكان اللي البيانات بتتحفظ فيه)،
   مش محتاجة توكن جوجل ولا أي دوس — بتتكتب لوحدها بعد أي تعديل. */
let backupTimer = 0;
function backupSnapshotSoon() {
  try { if (prefs && prefs.localOnly) return; } catch (eB0) {}
  if (backupTimer) return;
  backupTimer = setTimeout(function () {
    backupTimer = 0;
    try {
      if (!store) return;
      const snap = { at: new Date().toISOString(), build: (typeof BUILD === 'string' ? BUILD : ''), store: store };
      let str = '';
      try { str = JSON.stringify(snap); } catch (eB1) { return; }
      if (str.length > 700000) {
        snap.store = { items: store.items, base: store.base, edits: store.edits, added: store.added, review: store.review, timetable: store.timetable, prefs: store.prefs };
        try { str = JSON.stringify(snap); } catch (eB2) { return; }
      }
      privateWrite('backup', snap);
    } catch (eB3) {}
  }, 15000);
}
let freshIds = {};
let state = { items: [] };
let doneMapCache = {};

/* v209: حماية من الضغطة الوهمية بعد السكرول (لمسة على صف أثناء النزول كانت بتقفل المادة) */
let lastMoveAt = 0;
/* v215: بنقيس الحركة نفسها (مسافة) مش الوقت — الضغطة الحقيقية بعد السكرول لازم تفتح */
let tapStartY = 0, tapStartScroll = 0, tapStartAt = 0, tapMoved = false;
try {
  window.addEventListener('scroll', function () { lastMoveAt = Date.now(); }, { passive: true });
  document.addEventListener('touchstart', function (e) {
    if (!e.touches || !e.touches[0]) return;
    tapStartY = e.touches[0].clientY; tapStartScroll = window.scrollY || 0; tapStartAt = Date.now(); tapMoved = false;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!e.touches || !e.touches[0]) return;
    if (Math.abs(e.touches[0].clientY - tapStartY) > 10) tapMoved = true;
  }, { passive: true });
  document.addEventListener('pointermove', function (e) { if (e.buttons) lastMoveAt = Date.now(); }, { passive: true });
} catch (e) {}
const NOGHOST_ACTS = { 'mng-toggle': 1, 'mng-chap-toggle': 1, 'subject-open': 1, 'storage-toggle': 1, 'st-open': 1, 'notif-row': 1, 'storage-open-page': 1, 'notif-answer': 1 };

let ui = {
  reviewChapter: null,
  modal: null,
  tab: 'today',
  query: '',
  searchOpen: false,
  filters: { courses: [], kinds: [], prios: [] },
  sort: 'due',
  doneOnly: false,
  reviewItem: null,
  doneDay: {},
  sheet: null,
  editingId: null,
  draft: null,
  confirmDelete: false,
  confirmReset: false,
  pendingImport: null,
  installBannerHidden: false,
  countPop: false,
  reviewSubject: null,
  refreshing: false,
  openTopics: {},
  openDays: {}
};

let deferredPrompt = null;
let drag = null;
let suppressClick = false;
let snackTimer = null;

/* v318: أربع مواعيد امتحانات على الجهاز بس — بتتحفظ في store.added المحلي، ومش بتتكتب في
   tasks.json ولا review.json ولا أي ملف عام. الظهور في «النهاردة» و«الأسبوع» من نفس القائمة. */
/* v521: مواعيده المحلية بقت في القناة الخاصة كمان (نفس مستند personal) */
let LOCAL_EXAMS = [];
let CREDITS_MAP = {};
function seedLocalExams() {
  try {
    if (!store) return;
    /* v320: store.added قايمة محسوبة من التعديلات وبتتمسح وتتبني تاني، فالبذرة كانت بتضيع.
       بقوا في مخزن مستقل store.localItems مالوش علاقة بالملفات العامة. */
    store.localItems = store.localItems || [];
    /* v321: منع التكرار بالمعرّف — البذرة القديمة كانت لسه في store.added فبقت بتتضاف مرتين */
    const seen = {};
    (store.localItems || []).forEach(function (x) { seen[x.id] = 1; });
    const cleanAdded = [];
    (store.added || []).forEach(function (a) {
      const isSeed = LOCAL_EXAMS.some(function (x) { return x.id === a.id; });
      if (isSeed) { seen[a.id] = 1; return; }   /* بذرة قديمة: بتتشال وتتحوّل للمخزن المستقل */
      cleanAdded.push(a);
    });
    store.added = cleanAdded;
    /* v323: لو نفس الميعاد موجود أصلاً في tasks.json مانضيفهوش تاني — كان فيه تكرار
       لكويز ميكاترونكس 2 (موجود في القايمة العامة) */
    const baseDue = {};
    (store.base || []).forEach(function (b) { if (b && b.due) baseDue[String(b.due).slice(0, 16)] = 1; });
    const uniq = [];
    const u2 = {};
    (store.localItems || []).forEach(function (x) {
      if (!u2[x.id]) { u2[x.id] = 1; uniq.push(x); }
    });
    store.localItems = uniq.filter(function (x) { return !baseDue[String(x.due || '').slice(0, 16)]; });
    store.localItems.forEach(function (x) { seen[x.id] = 1; });
    let added = 0;
    /* v325: لو نسخة قديمة من نفس البذرة موجودة، بتتحدّث من الكود (الميعاد الغلط بيتصلّح) */
    LOCAL_EXAMS.forEach(function (x) {
      const cur = (store.localItems || []).filter(function (y) { return y.id === x.id; })[0];
      if (cur) { Object.assign(cur, x); return; }
      if (seen[x.id]) return;
      if (baseDue[String(x.due || '').slice(0, 16)]) return;   /* v324: موجود في القايمة العامة */
      store.localItems.push(Object.assign({}, x));
      added++;
    });
    saveStore();
    if (added) diagLog('local-exams', { n: added });
  } catch (e) {}
}

function mergeItems(base) {
  /* v319: البذرة قبل البناء — كانت بتتحط بعد ما القايمة اتبنت فماكانتش بتظهر */
  try { seedLocalExams(); } catch (eSeed) {}
  const gone = {};
  (store.removed || []).forEach(function (id) { gone[id] = true; });
  const out = [];
  (base || []).forEach(function (b) {
    if (gone[b.id]) return;
    const e = store.edits[b.id];
    out.push(e ? Object.assign({}, b, e) : Object.assign({}, b));
  });
  /* v560: البند اللي عليه علامة مسح مايرجعش حتى لو كان متضاف من الجهاز */
  (store.added || []).forEach(function (a) { if (gone[a.id]) return; out.push(Object.assign({}, a)); });
  (store.localItems || []).forEach(function (a) {
    if (gone[a.id]) return;
    if (out.some(function (o) { return o.id === a.id; })) return;
    const e2 = store.edits[a.id];
    out.push(e2 ? Object.assign({}, a, e2) : Object.assign({}, a));
  });
  return out;
}

function diffOf(it, b) {
  const diff = {};
  FIELDS.forEach(function (f) {
    const a = it[f] == null ? '' : it[f];
    const c = b[f] == null ? '' : b[f];
    if (a !== c) diff[f] = it[f];
  });
  return diff;
}

/* v466: بعد أي حفظ، لو مزامنة فايربيز مفتوحة، بنعمل كتابة موازية في الخلفية.
   لو مطفية أو مفيش دخول، الدالة بترجع فورًا من غير أي أثر. */
let __fbTimer = null;
let __fbProbed = false;
function fbProbeOnce() {
  try {
    if (__fbProbed) return;
    if (!window.FBSync || !window.FBSync.probe) return;
    __fbProbed = true;
    setTimeout(function () { try { window.FBSync.probe(); } catch (e) {} }, 2500);
  } catch (e) {}
}
function fbAfterSave() {
  try {
    if (!window.FBSync || !window.FBSync.enabled()) return;
    clearTimeout(__fbTimer);
    __fbTimer = setTimeout(function () { try { window.FBSync.push(); } catch (e) {} }, 4000);
  } catch (e) {}
}
function persist() {
  try { privatePushAll(); } catch (ePU) {}
  try {
    if (!store) store = emptyStore();
    const baseById = {};
    store.base.forEach(function (b) { baseById[b.id] = b; });
    const edits = {};
    const added = [];
    const present = {};
    state.items.forEach(function (it) {
      present[it.id] = true;
      const b = baseById[it.id];
      if (!b) { const copy = Object.assign({}, it); delete copy.fresh; added.push(copy); return; }
      const diff = diffOf(it, b);
      if (Object.keys(diff).length) edits[it.id] = diff;
    });
    const removed = store.base.filter(function (b) { return !present[b.id]; }).map(function (b) { return b.id; });
    const seen = store.seen.slice();
    state.items.forEach(function (it) { if (seen.indexOf(it.id) < 0) seen.push(it.id); });
    store.v = 2;
    store.edits = edits;
    store.added = added;
    store.removed = removed;
    store.seen = seen;
    store.prefs = prefs;
    saveStore();
    fbAfterSave();
  } catch (e) {}
}

function applyBase(base, meta) {
  if (!store) {
    store = emptyStore();
    let v1 = null;
    try {
      const raw = localStorage.getItem(KEY_V1);
      if (raw) v1 = JSON.parse(raw);
    } catch (e) {}
    const old = v1 && Array.isArray(v1.items) ? v1.items : null;
    if (old) {
      const baseById = {};
      base.forEach(function (b) { baseById[b.id] = b; });
      old.forEach(function (it) {
        const b = baseById[it.id];
        if (!b) { store.added.push(Object.assign({}, it)); return; }
        const diff = diffOf(it, b);
        if (Object.keys(diff).length) store.edits[it.id] = diff;
      });
      base.forEach(function (b) {
        if (!old.some(function (i) { return i.id === b.id; })) store.removed.push(b.id);
      });
      store.seen = old.map(function (i) { return i.id; });
    } else {
      store.seen = base.map(function (b) { return b.id; });
    }
  } else {
    const seen = {};
    store.seen.forEach(function (id) { seen[id] = true; });
    freshIds = {};
    base.forEach(function (b) { if (!seen[b.id]) freshIds[b.id] = true; });
  }
  store.base = base;
  if (meta) store.meta = meta;
  state.items = mergeItems(base);
  /* v561: بند واحد بس لكل id — التكرار كان بيطلع نفس المهمة كارتيتن على الشاشة */
  try {
    const _dd = {};
    state.items = state.items.filter(function (it) {
      const k = String((it && it.id) || '');
      if (!k) return true;
      if (_dd[k]) return false;
      _dd[k] = 1;
      return true;
    });
  } catch (eDD) {}
  doneLogEnsure();
  state.items.forEach(function (it) { it.fresh = !!freshIds[it.id]; });
  persist();
  render();
  if (Object.keys(freshIds).length) {
    setTimeout(function () {
      state.items.forEach(function (it) { it.fresh = false; });
      render();
    }, 12000);
  }
}

/* ================= v333: نت ضعيف =================
   الفتح مابيستناش الشبكة خالص. أي تحميل بياخد أكتر من ٣.٥ ثانية بيعلّم الشاشة
   «النت ضعيف» بهدوء، واللي محفوظ بيفضل زي ما هو لحد ما الجديد يوصل. */
let netState = 'ok';
let netSlowTimer = null;
let netHideTimer = null;
let netShownAt = 0;

function netNotePaint() {
  const n = document.getElementById('netNote');
  const t = document.getElementById('netNoteText');
  if (!n || !t) return;
  if (netState === 'ok') { n.hidden = true; return; }
  n.hidden = false;
  n.classList.toggle('is-off', netState === 'offline');
  t.textContent = netState === 'offline'
    ? 'مفيش نت — بنعرض اللي محفوظ على الجهاز، وبنحدّث أول ما يرجع'
    : 'النت ضعيف — بنعرض اللي محفوظ، والتحديث بيكمّل في الخلفية';
}

/* v336: لو ظهر السطر يفضل ظاهر ثانيتين ونص على الأقل — عشان مايبقاش وميض بيلمع
   ويروح قبل ما عينه تلحقه، ولو التحميل خلص بسرعة بيختفي بعدها بهدوء. */
function netSet(s) {
  if (s === 'ok' && netState !== 'ok') {
    const dt = Date.now() - netShownAt;
    if (dt < 2500) {
      if (netHideTimer) clearTimeout(netHideTimer);
      netHideTimer = setTimeout(function () {
        netHideTimer = null;
        netState = 'ok';
        netNotePaint();
      }, 2500 - dt);
      return;
    }
  }
  if (netHideTimer) { clearTimeout(netHideTimer); netHideTimer = null; }
  if (netState === s) { netNotePaint(); return; }
  netState = s;
  if (s !== 'ok') netShownAt = Date.now();
  netNotePaint();
}

function netConnectionWeak() {
  try {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    if (c.saveData) return true;
    const et = String(c.effectiveType || '');
    return et === 'slow-2g' || et === '2g' || et === '3g';
  } catch (e) { return false; }
}

function netBootGuess() {
  if (navigator.onLine === false) { netSet('offline'); return; }
  /* بس لو الشبكة وحشة جدًا (2g أو أوفر) — 3g عادي مش مستاهل تنبيه من الأول */
  try {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return;
    const et = String(c.effectiveType || '');
    if (c.saveData || et === 'slow-2g' || et === '2g') netSet('weak');
  } catch (e) {}
}

function netSlowStop() { if (netSlowTimer) { clearTimeout(netSlowTimer); netSlowTimer = null; } }
function netSlowStart() {
  netSlowStop();
  netSlowTimer = setTimeout(function () { netSlowTimer = null; if (netState !== 'offline') netSet('weak'); }, 2500);
}
function netLoadedOk() { netSlowStop(); netSet(navigator.onLine === false ? 'offline' : 'ok'); }
function netLoadedFail() { netSlowStop(); netSet(navigator.onLine === false ? 'offline' : 'weak'); }

window.addEventListener('online', function () { netSlowStop(); netSet('ok'); try { refreshNow(false); } catch (e) {} });

/* v531: لو الصفحة مفتوحة والتنبيه اتداس، السيرفس ووركر بيبعت المسار هنا */
try {
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      try { if (ev && ev.data && ev.data.mt === 'route' && ev.data.route) routeOpen(ev.data.route); } catch (e) {}
    });
  }
} catch (eSWM) {}

/* v531: لو رجع للتطبيق من تنبيه وهو مفتوح، المسار بيتنفّذ فورًا */
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible') return;
  setTimeout(function () { try { routeBoot(); } catch (e) {} }, 400);
});
window.addEventListener('offline', function () { netSet('offline'); });

/* تحميل بحد أقصى للوقت — الطلب المعلّق مايفضلش معلق للأبد على نت ضعيف */
function fetchT(url, opts, ms) {
  const ctl = ('AbortController' in window) ? new AbortController() : null;
  const o = Object.assign({}, opts || {});
  if (ctl) o.signal = ctl.signal;
  let to = null;
  const guard = new Promise(function (_, rej) {
    to = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} rej(new Error('timeout')); }, ms || 15000);
  });
  return Promise.race([fetch(url, o), guard]).then(function (r) {
    if (to) clearTimeout(to);
    return r;
  }, function (e) {
    if (to) clearTimeout(to);
    throw e;
  });
}

/* ===== v521: البيانات الشخصية بقت على مساره هو في Firebase (users/{uid}/data/*)،
   مش في ملفات عامة في الريبو. حد غريب بيفتح التطبيق بيلاقي فاضي، وصاحب الجهاز
   بيلاقي نسخته المحفوظة أو نسخته الخاصة على السيرفر. ===== */
const FB_DATA = 'https://firestore.googleapis.com/v1/projects/mataloub/databases/(default)/documents/';
/* v546: حالة المزامنة — شريط بيقول «بيتم المزامنة» طول ما في قراءة أو كتابة،
   وبيقفل بـ«متزامن» لما تخلص. الظهور متأخر 350ms عشان العمليات السريعة ماتعملش رفة. */
let syncBusy = 0;
let syncShowTimer = 0;
let syncHideTimer = 0;
function syncBarEl() { return document.getElementById('syncBar'); }
function syncPaint(on, done, txt) {
  const b = syncBarEl();
  if (!b) return;
  const t = document.getElementById('syncTxt');
  if (t) t.textContent = txt || (done ? 'متزامن — البيانات كاملة' : 'بيتم المزامنة…');
  b.hidden = !on;
  b.classList.toggle('is-done', !!done);
}
function syncBegin() {
  syncBusy++;
  /* v548: صمّام أمان — لو العدّاد اتعلق لأي سبب، الشريط يقفل لوحده */
  try {
    if (syncBusy === 1) setTimeout(function () {
      if (syncBusy > 0) { syncBusy = 0; syncPaint(false, false); }
    }, 20000);
  } catch (eW0) {}
  if (syncHideTimer) { clearTimeout(syncHideTimer); syncHideTimer = 0; }
  if (syncShowTimer || syncBusy > 1) return;
  syncShowTimer = setTimeout(function () {
    syncShowTimer = 0;
    if (syncBusy > 0) syncPaint(true, false);
  }, 350);
}
function syncEnd(ok) {
  syncBusy = Math.max(0, syncBusy - 1);
  if (syncBusy > 0) return;
  if (syncShowTimer) { clearTimeout(syncShowTimer); syncShowTimer = 0; }
  syncPaint(true, true, ok === false ? 'في حاجة مش راضية تتزامن — جرّب تاني' : 'متزامن — البيانات كاملة');
  if (syncHideTimer) clearTimeout(syncHideTimer);
  syncHideTimer = setTimeout(function () { syncHideTimer = 0; syncPaint(false, false); }, 3200);
}

async function privateRead(name) {
  /* v530: القراءة كانت بتفشل في أول ثانية قبل ما الهوية تجهز، فالتطبيق كان بيفتح فاضي
     والقراءة مش بتتكرر. دلوقتي بتستنى الهوية شوية وبتحاول تاني — والنتيجة الفاضية
     الحقيقية (مفيش مستند) بترجع على طول من غير انتظار. */
  try { if (prefs && prefs.localOnly) return null; } catch (eLO1) {}
  syncBegin();
  try {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      if (!window.FBSync || !window.FBSync.tok) return null;
      let t = null;
      try { t = await window.FBSync.tok(); } catch (eT) { t = null; }
      if (!t || !t.uid || !t.idToken) {
        await new Promise(function (res) { setTimeout(res, 700 + attempt * 900); });
        continue;
      }
      const r = await fetch(FB_DATA + 'users/' + t.uid + '/data/' + name, { headers: { Authorization: 'Bearer ' + t.idToken } });
      if (!r.ok) return null;
      const j = await r.json().catch(function () { return null; });
      const pl = j && j.fields && j.fields.payload && j.fields.payload.stringValue;
      if (!pl) return null;
      return JSON.parse(pl);
    } catch (e) {
      await new Promise(function (res) { setTimeout(res, 600 + attempt * 700); });
    }
  }
  return null;
  } finally { syncEnd(); }
}
/* v533: آخر حجم شفناه على السيرفر — ممنوع نرفع نسخة أصغر منه */
let lastRemoteItems = -1;
let lastRemoteSubs = -1;
let lastRemoteTt = -1;
const privatePending = {};
let privateTimer = 0;
function privateWrite(name, obj) {
  /* v537: فصل وسبت البيانات على الجهاز — مفيش كتابة على السحابة لحد ما يسجّل دخول تاني */
  try { if (prefs && prefs.localOnly) return; } catch (eLO0) {}
  privatePending[name] = obj;
  if (privateTimer) return;
  privateTimer = setTimeout(async function () {
    privateTimer = 0;
    const keys = Object.keys(privatePending);
    if (!keys.length) return;
    syncBegin();
    try {
      if (!window.FBSync || !window.FBSync.tok) { syncEnd(); return; }
      const t = await window.FBSync.tok();
      /* v548: كان بيرجع من غير syncEnd فالشريط يفضل شغال للأبد */
      if (!t || !t.uid || !t.idToken) { syncEnd(); return; }
      const h = { Authorization: 'Bearer ' + t.idToken, 'Content-Type': 'application/json' };
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const obj = privatePending[k];
        delete privatePending[k];
        /* v568: الدرجات بتتدمج مع نسخة السيرفر قبل الرفع — الرفع الفاضي كان بيمسح المسجّل */
        let _pay = obj;
        if (k === 'grades') {
          try {
            const rr = await fetch(FB_DATA + 'users/' + t.uid + '/data/grades', { headers: h });
            const rj = await rr.json();
            const rp = (rj && rj.fields && rj.fields.payload) ? JSON.parse(rj.fields.payload.stringValue) : null;
            if (rp && typeof rp === 'object') _pay = gradesMerge(obj, rp);
          } catch (eGM) {}
        }
        try {
          await fetch(FB_DATA + 'users/' + t.uid + '/data/' + k, {
            method: 'PATCH', headers: h,
            body: JSON.stringify({ fields: { payload: { stringValue: JSON.stringify(_pay) }, at: { integerValue: String(Date.now()) } } })
          });
        } catch (eW) {}
      }
      syncEnd();
    } catch (e) { syncEnd(false); }
  }, 2500);
}
/* v523: النسخة اللي بتترفع للسيرفر لازم تكون بنفس شكل ملف المراجعة (chapters/items)،
   مش الشكل الداخلي (topics) — وإلا الاسترجاع مش هيلاقي شباتر. */
/* v525: الملاحظة بتتنقل بكل حاجة فيها — النص، الصور، وموضع المقتطف أو الرسم على الملف */
function noteForSync(n) {
  return {
    id: n.id, text: String(n.text || ''), at: n.createdAt || n.at || '',
    pos: n.pos || null, done: !!n.done, imp: !!n.imp,
    images: Array.isArray(n.images) ? n.images.slice() : []
  };
}
function allImageKeys() {
  const seen = {}, out = [];
  try {
    const rev = reviewState();
    Object.keys(rev.noteMap || {}).forEach(function (k) {
      (rev.noteMap[k] || []).forEach(function (n) {
        (n && Array.isArray(n.images) ? n.images : []).forEach(function (ik) { if (ik && !seen[ik]) { seen[ik] = 1; out.push(ik); } });
      });
    });
    (rev.subjects || []).forEach(function (s) {
      (s.notes || []).forEach(function (n) {
        (n && Array.isArray(n.images) ? n.images : []).forEach(function (ik) { if (ik && !seen[ik]) { seen[ik] = 1; out.push(ik); } });
      });
    });
  } catch (e) {}
  return out;
}
function b64OfBlob(blob) {
  return new Promise(function (resolve) {
    try {
      const fr = new FileReader();
      fr.onload = function () { const s2 = String(fr.result || ''); resolve(s2.indexOf(',') > -1 ? s2.split(',')[1] : s2); };
      fr.onerror = function () { resolve(''); };
      fr.readAsDataURL(blob);
    } catch (e) { resolve(''); }
  });
}
async function pushImages() {
  try {
    if (!window.FBSync || !window.FBSync.tok) return 0;
    const tk = await window.FBSync.tok();
    if (!tk || !tk.uid || !tk.idToken) return 0;
    const h = { Authorization: 'Bearer ' + tk.idToken, 'Content-Type': 'application/json' };
    const keys = allImageKeys();
    let n = 0;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      try {
        const blob = await fileGet(k);
        if (!blob || !blob.size) continue;
        if (blob.size > 700000) continue;      /* صورة كبيرة أوي: تتخطى دلوقتي وتفضل على الجهاز */
        const b64 = await b64OfBlob(blob);
        if (!b64) continue;
        const r2 = await fetch(FB_DATA + 'users/' + tk.uid + '/imgs/' + encodeURIComponent(k), {
          method: 'PATCH', headers: h,
          body: JSON.stringify({ fields: { d: { stringValue: b64 }, t: { stringValue: String(blob.type || 'image/jpeg') }, at: { integerValue: String(Date.now()) } } })
        });
        if (r2.ok) n++;
      } catch (eI) {}
    }
    return n;
  } catch (e) { return 0; }
}
function reviewToFileShape() {
  const rev = reviewState();
  return {
    sig: 'local',
    subjects: (rev.subjects || []).map(function (s) {
      const tops = (s.topics || []).filter(function (t) { return !t.parentId; });
      return {
        title: s.title, course: s.course || s.title, examAt: s.examAt || '',
        srcSite: s.srcSite || '', sig: s.srcSig || 1,
        chapters: tops.map(function (t) {
          const kids = (s.topics || []).filter(function (k) { return k.parentId === t.id; });
          return {
            title: t.title, kind: 'chapter',
            pct: Number(t.pct) || 0, done: !!t.done, doneAt: t.doneAt || '',
            note: t.note || '',
            notes: (topicNotesOf(s, t) || []).map(noteForSync),
            items: kids.map(function (k) {
              return {
                title: k.title, kind: k.kind || 'file', path: k.path || '', est: Number(k.est) || 0,
                pct: Number(k.pct) || 0, done: !!k.done, doneAt: k.doneAt || '',
                page: k.page || null, file: k.file || '',
                notes: (topicNotesOf(s, k) || []).map(noteForSync)
              };
            })
          };
        }),
        notes: (notesOf(s) || []).map(noteForSync)
      };
    })
  };
}
function localStateSnapshot() {
  const out = { at: Date.now(), doneLog: [], files: {}, prefs: {}, sessions: null };
  try { out.doneLog = (store && store.doneLog) || []; } catch (e1) {}
  try { out.files = localFilesMap(); } catch (e2) {}
  try {
    out.prefs = {
      theme: prefs.theme, fs: prefs.fs, weekStart: prefs.weekStart, deferDays: prefs.deferDays,
      lang: LANG, hideExtra: !!prefs.hideExtra, extraClasses: prefs.extraClasses || [], extraHidden: prefs.extraHidden || []
    };
  } catch (e3) {}
  try { out.sessions = (store && store.sessions) || null; } catch (e4) {}
  return out;
}
/* v534: مسح بياناته بنوع — هو اللي يختار إيه يتمسح */
async function deleteDataTypes(kinds) {
  const want = {};
  (kinds || []).forEach(function (k) { want[k] = true; });
  const all = !!want.all;
  const out = [];
  if (all || want.tasks) {
    try {
      store.base = []; store.added = []; store.edits = {}; store.removed = [];
      state.items = [];
      lastRemoteItems = 0;
      privateWrite('tasks', { items: [], updated: new Date().toISOString() });
      out.push('المهام');
    } catch (e1) {}
  }
  if (all || want.notes) {
    try {
      const rev = reviewState();
      rev.noteMap = {};
      (rev.subjects || []).forEach(function (s) { s.notes = []; (s.topics || []).forEach(function (t) { t.notes = []; }); });
      saveStore();
      privateWrite('review', reviewToFileShape());
      out.push('الملاحظات');
    } catch (e2) {}
  }
  if (all || want.timetable) {
    try {
      TT_GRID = {}; TT_EXTRA = []; TT_EVENTS = [];
      try { localStorage.removeItem(TT_CACHE); } catch (e0) {}
      lastRemoteTt = 0;
      privateWrite('timetable', { grid: {}, extra: [], events: [] });
      out.push('الجدول');
    } catch (e3) {}
  }
  if (all || want.grades) {
    try {
      if (store) store.grades = {};
      saveStore();
      privateWrite('grades', {});
      out.push('الدرجات');
    } catch (e4) {}
  }
  if (all || want.files) {
    try {
      if (db) {
        await new Promise(function (res) {
          try {
            const tx = db.transaction([DB_FILES], 'readwrite');
            tx.objectStore(DB_FILES).clear();
            tx.oncomplete = function () { res(1); };
            tx.onerror = function () { res(0); };
          } catch (e) { res(0); }
        });
      }
      if (store) store.localFiles = {};
      saveStore();
      out.push('الملفات');
    } catch (e5) {}
  }
  if (all || want.subjects) {
    try {
      const rev = reviewState();
      rev.subjects = [];
      rev.noteMap = {};
      saveStore();
      privateWrite('review', reviewToFileShape());
      out.push('المواد');
    } catch (e6) {}
  }
  try { saveStore(); } catch (e7) {}
  try { render(); } catch (e8) {}
  return out;
}

function privatePushAll() {
  /* مفيش رفع لنسخة فاضية فوق نسخته — الرفع بس لما يكون فيه بيانات فعلاً */
  try {
    const n = (state.items || []).length;
    /* v533: ممنوع نرفع نسخة أصغر فوق نسخة أكبر على السيرفر */
    if (n && (lastRemoteItems < 0 || n >= lastRemoteItems)) {
      /* v561: ممنوع نرفع نفس ال-id مرتين — التكرار كان بيتخزن على السيرفر وبيرجع مكرر */
      const _upIds = {};
      const _upItems = state.items.map(function (it) { const c = Object.assign({}, it); delete c.fresh; return c; }).filter(function (it) {
        const k = String((it && it.id) || '');
        if (!k) return true;
        if (_upIds[k]) return false;
        _upIds[k] = 1;
        return true;
      });
      privateWrite('tasks', { items: _upItems, removed: (store && store.removed) ? store.removed.slice() : [], updated: new Date().toISOString() });
    }
  } catch (e1) {}
  try {
    const sn = (reviewState().subjects || []).length;
    if (sn && (lastRemoteSubs < 0 || sn >= lastRemoteSubs)) privateWrite('review', reviewToFileShape());
  } catch (e2) {}
  try {
    const gN = Object.keys(TT_GRID || {}).length;
    /* v534: الجدول الفاضي مكانش محمي — كان بيمسح الجدول اللي على السيرفر بعد أي مسح للجهاز */
    if (gN && (lastRemoteTt < 0 || gN >= lastRemoteTt)) privateWrite('timetable', { grid: TT_GRID, extra: TT_EXTRA, events: TT_EVENTS });
  } catch (e3) {}
  try { privateWrite('grades', gradesStore()); } catch (e4) {}
  try { privateWrite('state', localStateSnapshot()); } catch (e5) {}
  try { pushImages(); } catch (e6) {}
}


/* ===== v531: التنبيهات بتفتح الحاجة اللي هي عنها =====
   المسار نص بسيط من غير أي بيانات شخصية: file:<id> · tab:<name> · subject:<id> · item:<id> · done:<id> · update */
function routeFindTopic(tid) {
  try {
    const subs = (reviewState().subjects || []);
    for (let i = 0; i < subs.length; i++) {
      const t = topicById(subs[i], tid);
      if (t) return { s: subs[i], t: t };
    }
  } catch (e) {}
  return null;
}

let routeLocked = false;
function routeOpen(raw) {
  const r0 = String(raw || '').trim();
  if (!r0) return false;
  const cut = r0.indexOf(':');
  const kind = cut < 0 ? r0 : r0.slice(0, cut);
  const arg = cut < 0 ? '' : r0.slice(cut + 1);
  try {
    if (kind === 'tab') {
      routeLocked = true; setTimeout(function () { routeLocked = false; }, 5000);
      ui.sub = null; ui.drivePage = false; ui.storagePage = false; ui.aboutPage = false;
      ui.tab = arg || 'today';
      render();
      return true;
    }
    if (kind === 'update') {
      routeLocked = true; setTimeout(function () { routeLocked = false; }, 5000);
      ui.tab = 'settings'; ui.sub = null; ui.drivePage = false; ui.storagePage = false; ui.aboutPage = true;
      render();
      return true;
    }
    if (kind === 'settings') {
      routeLocked = true; setTimeout(function () { routeLocked = false; }, 5000);
      ui.tab = 'settings'; ui.sub = null; ui.aboutPage = false; render(); return true;
    }
    if (kind === 'file') {
      const f = routeFindTopic(arg);
      if (!f) return false;
      openFileFlow(f.s.id, f.t.id);
      return true;
    }
    if (kind === 'subject') {
      if (!reviewSubject(arg)) return false;
      openSheet('subject', arg);
      return true;
    }
    if (kind === 'item') {
      if (!find(arg)) return false;
      openSheet('detail', arg);
      return true;
    }
    if (kind === 'done') {
      if (!find(arg)) return false;
      setDone(arg, true, true);
      render();
      return true;
    }
    /* v547: إشعار اللقطة بيفتح اللقطة نفسها، وإشعار الملاحظة بيفتح الملاحظة */
    if (kind === 'img') {
      if (!arg) return false;
      routeLocked = true; setTimeout(function () { routeLocked = false; }, 3000);
      setTimeout(function () { stOpen(arg, true); }, 80);
      return true;
    }
    if (kind === 'note') {
      const pn = String(arg).split('|');
      if (!pn[0] || !reviewSubject(pn[0])) return false;
      routeLocked = true; setTimeout(function () { routeLocked = false; }, 3000);
      setTimeout(function () {
        openModal({ kind: 'note-view', sid: pn[0], tid: pn[1] || null, nid: pn[2] || null });
      }, 80);
      return true;
    }
  } catch (e) {}
  return false;
}

window.__mtRoute = function (r) { try { return routeOpen(r) ? '1' : '0'; } catch (e) { return '0'; } };

function routeFromHash() {
  try {
    const m = /[#&]r=([^&]+)/.exec(String(location.hash || ''));
    if (!m) return '';
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    return decodeURIComponent(m[1]);
  } catch (e) { return ''; }
}

/* بينفّذ «تم» اللي اتعلّمت من التنبيه والتطبيق مقفول، وبعدها يفتح المسار */
let routeWanted = '';
function routeCapture() {
  if (routeWanted) return routeWanted;
  let r = '';
  try { if (window.Mataloub && window.Mataloub.takeRoute) r = window.Mataloub.takeRoute() || ''; } catch (e1) {}
  if (!r) r = routeFromHash();
  routeWanted = r || '';
  return routeWanted;
}

function routeApply(tries) {
  if (!routeWanted) return;
  let ok = false;
  try { ok = routeOpen(routeWanted); } catch (e) { ok = false; }
  if (ok) {
    routeWanted = '';
    try { saveNav(); } catch (e2) {}
    return;
  }
  if ((tries || 0) < 8) setTimeout(function () { routeApply((tries || 0) + 1); }, 700);
}

function routeBoot() {
  routeCapture();
  let acts = [];
  try { if (window.Mataloub && window.Mataloub.takeActions) acts = JSON.parse(window.Mataloub.takeActions() || '[]') || []; } catch (e2) {}
  if (acts.length) {
    let changed = false;
    acts.forEach(function (a) {
      try {
        if (!a || a.act !== 'done' || !a.route) return;
        const id = String(a.route).replace(/^done:/, '').replace(/^item:/, '');
        if (find(id)) { setDone(id, true, true); changed = true; }
      } catch (e3) {}
    });
    if (changed) { try { render(); } catch (e4) {} }
  }
  routeApply(0);
  return !!routeWanted || acts.length > 0;
}

/* ===== v530: علاج القايمة الفاضية =====
   لما الملف العام فضى، التطبيق سجّل كل بنوده كـ«متشالة» في store.removed.
   فأي قراءة بعد كده لنسخته الخاصة كانت بترجع البنود وترميها تاني قبل ما تتعرض.
   الحل: أي بند راجع من نسخته الخاصة بيتشال من قايمة المتشال. */
function healRemoteItems(items) {
  try {
    if (!store || !Array.isArray(items) || !items.length) return 0;
    const ids = {};
    items.forEach(function (i) { if (i && i.id) ids[String(i.id)] = 1; });
    let n = 0;
    if (Array.isArray(store.removed) && store.removed.length) {
      const before = store.removed.length;
      store.removed = store.removed.filter(function (id) { return !ids[String(id)]; });
      n += before - store.removed.length;
    }
    if (!(store.base || []).length) { store.base = items.slice(); n += 1; }
    if (n) { try { saveStore(); } catch (e) {} }
    return n;
  } catch (e) { return 0; }
}

/* v533: اللي على الجهاز ومش على السيرفر ميتشالش — بيتضاف للي جاي من السيرفر.
   ده اللي كان بيخلي مهمة قديمة تختفي لما الهوية تتغير. */
function keepLocalExtras(remoteItems) {
  try {
    if (!store) return 0;
    const have = {};
    (remoteItems || []).forEach(function (i) { if (i && i.id) have[String(i.id)] = 1; });
    const gone = {};
    (store.removed || []).forEach(function (id) { gone[String(id)] = 1; });
    const localOnly = (store.base || []).filter(function (i) {
      return i && i.id && !have[String(i.id)] && !gone[String(i.id)];
    });
    (store.added || []).forEach(function (i) {
      if (i && i.id && !have[String(i.id)] && !gone[String(i.id)]) localOnly.push(i);
    });
    if (!localOnly.length) return 0;
    store.base = (remoteItems || []).slice();
    const seen = {};
    store.base.forEach(function (i) { if (i && i.id) seen[String(i.id)] = 1; });
    localOnly.forEach(function (i) { if (!seen[String(i.id)]) { store.base.push(i); seen[String(i.id)] = 1; } });
    saveStore();
    return localOnly.length;
  } catch (e) { return 0; }
}

function loadTasks() {
  netSlowStart();
  return privateRead('tasks')
    .then(function (j) {
      if (!j || !Array.isArray(j.items)) return { missing: true };
      return j;
    })
    .then(function (j) {
      if (j && j.missing) {
        if (store && store.base && store.base.length) {
          applyBase(store.base, Object.assign({}, store.meta || {}, { offline: false }));
          seedReview();
          render();
        } else {
          state.items = [];
          render();
        }
        netLoadedOk();
        return false;
      }
      if (!j || !Array.isArray(j.items)) throw new Error('no private copy');
      /* v560: علامات المسح اللي جاية من الحساب — البند اللي عليها مايرجعش تاني */
      try {
        if (Array.isArray(j.removed) && j.removed.length) {
          if (!store) store = emptyStore();
          const rm = j.removed.map(String);
          rm.forEach(function (id) { if (store.removed.indexOf(id) < 0) store.removed.push(id); });
          j.items = j.items.filter(function (it) { return rm.indexOf(String(it.id)) < 0; });
          if (Array.isArray(store.added)) store.added = store.added.filter(function (a) { return rm.indexOf(String(a.id)) < 0; });
        }
      } catch (eRM) {}
      try { healRemoteItems(j.items); } catch (eH) {}
      try { lastRemoteItems = j.items.length; } catch (eN) {}
      try { keepLocalExtras(j.items); } catch (eK) {}
      applyBase(j.items, { updated: j.updated || '', fetchedAt: Date.now(), offline: !navigator.onLine });
      seedReview();
      netLoadedOk();
      render();
      return true;
    })
    .catch(function () {
      /* v333: لو الشبكة وقعت، اللي على الشاشة بيفضل زي ما هو — مفيش تصفير */
      if (store && store.base && store.base.length) {
        applyBase(store.base, Object.assign({}, store.meta || {}, { offline: true }));
        seedReview();
        render();
      } else {
        state.items = [];
        render();
      }
      netLoadedFail();
      return false;
    });
}

/* v521: المواد وألوانها وساعاتها ومواعيده المحلية — من القناة الخاصة */
async function loadPersonalPrivate() {
  const p = await privateRead('personal');
  if (!p) return false;
  if (Array.isArray(p.subjects)) applySubjectList(p.subjects);
  if (p.credits && typeof p.credits === 'object') CREDITS_MAP = p.credits;
  if (Array.isArray(p.localExams)) LOCAL_EXAMS = p.localExams;
  /* البذور اللي كانت في الكود بقت من هنا — بنعيد تشغيلها بعد التحميل */
  try { seedLocalExams(); } catch (eSL) {}
  try { creditsSeedPass(); } catch (eCP) {}
  return true;
}

/* v530: الجدول والمواد بيتحفظوا كمان على الجهاز — أول فتحة من غير قراءة ناجحة
   كانت بتوري جدول فاضي تمامًا لأن الجدول مكانش بيتخزن محليًا خالص. */
const TT_CACHE = 'matloub.ttcache';
function ttCacheSave() {
  try {
    if (!TT_GRID || !Object.keys(TT_GRID || {}).length) return;
    localStorage.setItem(TT_CACHE, JSON.stringify({ grid: TT_GRID, extra: TT_EXTRA || [], events: TT_EVENTS || [], at: Date.now() }));
  } catch (e) {}
}
function ttCacheApply() {
  try {
    const c = JSON.parse(localStorage.getItem(TT_CACHE) || 'null');
    if (!c || !c.grid || !Object.keys(c.grid || {}).length) return false;
    if (!TT_GRID || !Object.keys(TT_GRID || {}).length) {
      TT_GRID = c.grid;
      if (!(TT_EXTRA || []).length) TT_EXTRA = c.extra || [];
      if (!(TT_EVENTS || []).length) TT_EVENTS = c.events || [];
      return true;
    }
  } catch (e) {}
  return false;
}

/* v521: تحميل الجدول من القناة الخاصة */
async function loadTimetablePrivate() {
  const tt = await privateRead('timetable');
  if (tt && tt.grid && typeof tt.grid === 'object') {
    TT_GRID = tt.grid;
    TT_EXTRA = Array.isArray(tt.extra) ? tt.extra : [];
    TT_EVENTS = Array.isArray(tt.events) ? tt.events : [];
    try { lastRemoteTt = Object.keys(TT_GRID || {}).length; } catch (eTN) {}
    try { ttCacheSave(); } catch (eTC) {}
    try { render(); } catch (e) {}
    return true;
  }
  return false;
}
/* v530: الدرجات كانت عايشة على التليفون بس — بقت بتتقرأ من نسخته الخاصة كمان */
/* v567: دمج درجات السيرفر مع اللي على الجهاز بند بند.
   قبل كده: لو الجهاز عنده أي مفتاح درجات، النسخة اللي على السيرفر كانت بتترمي،
   وأول بوش من الجهاز يمسح الدرجات المسجّلة (حصل فعلًا 23 ديسمبر). */
function gradesMergeOne(L, R) {
  if (!L) return JSON.parse(JSON.stringify(R));
  if (!R) return JSON.parse(JSON.stringify(L));
  const s = JSON.parse(JSON.stringify(R));
  ['weights', 'midCap12', 'quizMode'].forEach(function (f) { if (L[f] !== undefined) s[f] = L[f]; });
  const ld = (L.sheets && L.sheets.done ? L.sheets.done : []).filter(Boolean).length;
  const rd = (s.sheets && s.sheets.done ? s.sheets.done : []).filter(Boolean).length;
  const lc = (L.sheets && L.sheets.count) || 0;
  const rc = (s.sheets && s.sheets.count) || 0;
  if (L.sheets && (!s.sheets || ld > rd || (ld === rd && lc > rc))) s.sheets = JSON.parse(JSON.stringify(L.sheets));
  const mm = {};
  const mk = {};
  Object.keys(L.marks || {}).forEach(function (t) { mk[t] = 1; });
  Object.keys(s.marks || {}).forEach(function (t) { mk[t] = 1; });
  Object.keys(mk).forEach(function (t) {
    const a = (L.marks || {})[t];
    const b = (s.marks || {})[t];
    const av = a && a.score !== undefined && a.score !== null && String(a.score) !== '';
    const bv = b && b.score !== undefined && b.score !== null && String(b.score) !== '';
    const pick = av ? a : (bv ? b : (a || b));
    if (pick) mm[t] = JSON.parse(JSON.stringify(pick));
  });
  s.marks = mm;
  const qs = [];
  const by = {};
  (s.quizzes || []).forEach(function (q) { const id = String(q.id); by[id] = q; qs.push(q); });
  (L.quizzes || []).forEach(function (q) {
    const id = String(q.id);
    const cur = by[id];
    if (!cur) { by[id] = q; qs.push(q); return; }
    const lv = q.score !== undefined && q.score !== null && String(q.score) !== '';
    if (lv) {
      Object.keys(cur).forEach(function (f) { if (q[f] === undefined) q[f] = cur[f]; });
      qs[qs.indexOf(cur)] = q;
      by[id] = q;
    } else {
      Object.keys(q).forEach(function (f) { if ((cur[f] === undefined || cur[f] === '') && q[f] !== undefined) cur[f] = q[f]; });
    }
  });
  s.quizzes = qs;
  s.labels = Object.assign({}, s.labels || {}, L.labels || {});
  if (L.hideForecast) s.hideForecast = true;
  return s;
}
function gradesMerge(local, remote) {
  const out = {};
  const keys = {};
  Object.keys(remote || {}).forEach(function (k) { keys[k] = 1; });
  Object.keys(local || {}).forEach(function (k) { keys[k] = 1; });
  Object.keys(keys).forEach(function (k) {
    out[k] = gradesMergeOne((local || {})[k], (remote || {})[k]);
  });
  return out;
}

async function loadGradesPrivate() {
  try {
    const g = await privateRead('grades');
    if (!g || typeof g !== 'object') return false;
    if (!store) return false;
    const local = (store.grades && typeof store.grades === 'object') ? store.grades : null;
    const merged = gradesMerge(local || {}, g);
    if (local && JSON.stringify(merged) === JSON.stringify(local)) return false;
    store.grades = merged;
    try { saveStore(); } catch (e) {}
    return true;
  } catch (e) { return false; }
}

/* v530: لو الجدول أو المواد ماوصلوش في أول ثانية، بنعيد المحاولة بعد ما الهوية تجهز */
async function loadPrivateExtras() {
  const out = { tt: false, pe: false, gr: false };
  try { out.pe = await loadPersonalPrivate(); } catch (e1) {}
  try { out.tt = await loadTimetablePrivate(); } catch (e2) {}
  try { out.gr = await loadGradesPrivate(); } catch (e3) {}
  if (out.gr) { try { render(); } catch (e4) {} }
  return out;
}

/* v531: نفس التنزيل، ومعاه مسار — التنبيه بيفتح الملف نفسه */
function nativeFetch(url, name, mime, route) {
  try {
    if (window.Mataloub && window.Mataloub.fetchIntoLibraryRoute) {
      window.Mataloub.fetchIntoLibraryRoute(url, name, mime || '', route || '');
      return true;
    }
    if (window.Mataloub && window.Mataloub.fetchIntoLibrary) {
      window.Mataloub.fetchIntoLibrary(url, name, mime || '');
      return true;
    }
  } catch (e) {}
  return false;
}

function refreshNow(manual) {
  if (ui.refreshing) return;
  ui.refreshing = true;
  updateRefreshLabel();
  loadTasks().then(function (ok) {
    return loadReview().then(function () { return ok; });
  }).then(function (ok) {
    ui.refreshing = false;
    updateRefreshLabel();
    if (manual) snack(ok ? 'اتحدثت القائمة' : 'مفيش نت · بستخدم النسخة المحفوظة', null);
  });
}

function updateRefreshLabel() {
  if (!el.tbLastText) return;
  el.tbLastText.textContent = ui.refreshing ? 'بيحدّث…' : lastUpdateText();
  if (el.tbLast) el.tbLast.classList.toggle('is-loading', !!ui.refreshing);
  /* v472: سطر «آخر سحب» مش بيقعد على الشاشة — بيظهر بس لو محتاج انتباهه:
     وهو بيحدّث، أو من غير نت، أو آخر سحب بقاله أكتر من ساعة */
  if (el.tbLast) {
    const mta = (store && store.meta) || {};
    const at = Number(mta.fetchedAt) || 0;
    const stale = !!mta.offline || !at || (Date.now() - at > 3600000);
    el.tbLast.hidden = !ui.refreshing && !stale;
  }
}

/* ================= تحديث التطبيق ================= */

function updPrefetch(build) {
  try { if (build && build !== BUILD) swPrefetch(build); } catch (e) {}
}
function updState() {
  if (!ui.update || typeof ui.update !== 'object') ui.update = { avail: '', checkedAt: 0, dismissed: '', busy: false };
  return ui.update;
}

function updTimeText(ts) {
  if (!ts) return 'لسه مفحصتش';
  const d = new Date(ts);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function updateSubText() {
  const u = updState();
  if (u.busy) return 'بيتأكد من النسخة دلوقتي…';
  if (!u.checkedAt) return 'لسه مفحصتش';
  if (u.failAt === u.checkedAt) return 'مش قادر أتأكد دلوقتي · آخر محاولة ' + updTimeText(u.checkedAt);
  if (u.avail) return 'في نسخة جديدة ' + u.avail + ' · اتأكدت ' + updTimeText(u.checkedAt);
  return 'إنت على آخر نسخة ' + BUILD + ' · اتأكدت ' + updTimeText(u.checkedAt);
}

function paintUpdSub() {
  const node = document.getElementById('updSub');
  if (node) node.textContent = updateSubText();
}

function checkUpdate(manual) {
  const u = updState();
  u.busy = true;
  paintUpdSub();
  return fetch('./version.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (j) {
      const b = j && j.build ? String(j.build) : '';
      u.checkedAt = Date.now();
      u.busy = false;
      u.failAt = 0;
      const bNum = parseInt(String(b).replace(/[^0-9]/g, ''), 10) || 0;
      const curNum = parseInt(String(BUILD).replace(/[^0-9]/g, ''), 10) || 0;
      u.avail = b && bNum > curNum ? b : '';
      if (!u.avail) u.dismissed = '';
      paintUpdateBar();
      paintUpdSub();
      paintAboutPage();
      if (u.avail && ui.tab === 'settings' && !ui.aboutPage) render();
      if (u.avail) updPrefetch(u.avail);   /* v454: بينزّل النسخة الجديدة في الخلفية */
      if (u.avail) { try { updateNotifOnce(u.avail); } catch (eUN) {} }   /* v531: تنبيه بيفتح شاشة التحديث */

      if (manual) snack(u.avail ? 'في نسخة جديدة ' + u.avail : 'إنت على آخر نسخة ' + BUILD, null);
      return u.avail;
    })
    .catch(function () {
      u.checkedAt = Date.now();
      u.busy = false;
      u.failAt = u.checkedAt;
      paintUpdSub();
      paintAboutPage();
      if (manual) snack('مش قادر أتأكد من التحديث دلوقتي', null);
      return '';
    });
}

function autoUpdKey() { return 'autoUpd'; }
/* v247: التحديث بيشتغل لوحده — عند الرجوع للتطبيق وكل دقيقة وهو مفتوح.
   لو في شيت أو كتابة في نصها، بيتأجل لحد ما تتقفل، وبعدها بيكمّل لوحده. */
let autoUpdPending = false;
function autoUpdBusy() {
  try {
    const sh = document.querySelector('.sheet-wrap');
    if (sh && !sh.hidden) return true;
    const md = document.querySelector('.modal-wrap');
    if (md && !md.hidden) return true;
    const a = document.activeElement;
    if (a && a.tagName) {
      const t = String(a.tagName).toUpperCase();
      /* عنصر مش ظاهر (الشيت اتقفل وسايب الفوكس جواه) مش كتابة جارية */
      const shown = (a.offsetParent !== null) || a === document.body;
      if (shown && (t === 'INPUT' || t === 'TEXTAREA' || a.isContentEditable)) return true;
    }
  } catch (e) {}
  try { if (ui.sheet || ui.draft) return true; } catch (e) {}
  return false;
}
function maybeAutoUpdate() {
  /* v370: التحديث الأوتوماتيك اتشال. كان بيعمل location.replace لوحده وبيقفل التطبيق
     على وشه وهو بيستخدمه. دلوقتي أقصى حاجة: شريط صغير «في نسخة جديدة · حدّث» يقدر
     يدوس عليه وقت ما يحب، أو يقفله بـ×. مفيش أي ريلود من عندنا. */
  const u = updState();
  if (!u.avail) return false;
  try { paintUpdateBar(); } catch (e) {}
  return false;
}
function autoUpdTick(force) {
  try {
    if (document.visibilityState === 'hidden') return;
    if (!force && Date.now() - updState().checkedAt < 45000) return;
    checkUpdate(false).then(function (av) { if (av) maybeAutoUpdate(); }).catch(function () {});
  } catch (e) {}
}

/* v381: «إيه الجديد» — ملاحظات كل نسخة في notes.json */
function vNum(v) { return Number(String(v || '').replace(/[^\d]/g, '')) || 0; }
function wnLoad() {
  const body = document.getElementById('wnBody');
  if (!body) return;
  fetch('notes.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (data) {
    const cur = vNum(BUILD);
    const all = Object.keys(data || {}).map(function (k) {
      return { k: k, n: vNum(k), items: Array.isArray(data[k]) ? data[k] : [] };
    }).filter(function (o) { return o.items.length; }).sort(function (a, b) { return b.n - a.n; });
    const b2 = document.getElementById('wnBody');
    if (!b2) return;
    if (!all.length) { b2.innerHTML = '<div class="wn-empty">مفيش تفاصيل مكتوبة للتحديث ده.</div>'; return; }
    /* اللي جاي: بنود النسخ الأحدث من اللي على الجهاز، مدموجة في ليستة واحدة بكلام بسيط */
    const ahead = all.filter(function (o) { return o.n > cur; }).slice(0, 2);
    const pick = ahead.length ? ahead : all.slice(0, 1);
    const availN = vNum((updState() || {}).avail);
    /* v489: رقم النسخة رجع يبان جنب الكلام البسيط — الاتنين مع بعض مش واحد بدل التاني */
    b2.innerHTML = pick.map(function (o) {
      return '<div class="wn-ver"><div class="wn-ver-h"><span class="wn-tag" dir="ltr">' + esc(o.k) + '</span>'
        + (ahead.length && o.n === availN ? '<span class="wn-new">اللي جاي</span>' : '')
        + (ahead.length ? '' : '<span class="wn-was">آخر اللي اتغير</span>')
        + '</div><ul class="wn-list">'
        + o.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('')
        + '</ul></div>';
    }).join('');
  }).catch(function () {
    const b3 = document.getElementById('wnBody');
    if (b3) b3.innerHTML = '<div class="wn-empty">مش قادر أجيب التفاصيل دلوقتي (يمكن مفيش نت). التحديث نفسه شغال من الزرار.</div>';
  });
}
function paintUpdateBar() {
  const u = updState();
  const bar = document.getElementById('updBar');
  const show = !!u.avail && u.dismissed !== u.avail;
  try { document.body.classList.toggle('has-updbar', show); } catch (eU) {}
  if (!show) { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); return; }
  let node = bar;
  if (!node) {
    const shell = document.querySelector('.shell');
    if (!shell) return;
    node = document.createElement('div');
    node.id = 'updBar';
    node.className = 'upd-bar';
    const tabbar = document.getElementById('tabbar');
    if (tabbar && tabbar.parentNode) tabbar.parentNode.insertBefore(node, tabbar);
    else shell.appendChild(node);
  }
  node.innerHTML = '<button type="button" class="upd-txt" data-act="whatsnew-open">في تحديث جديد · <b dir="ltr">' + esc(u.avail) + '</b> · إيه اللي اتغير؟</button>'
    + '<button type="button" class="upd-go" data-act="update-apply">حدّث</button>'
    + '<button type="button" class="upd-x" data-act="update-dismiss" aria-label="بعدين">×</button>';
}

/* v454: التنزيل في الخلفية + تطبيق فوري.
   قبل كده كان بيلغي السيرفس-وركر ويمسح كل الكاش، فالتطبيق بينزّل نفسه كله من الأول
   وبيقعد معلق. دلوقتي: النسخة الجديدة بتتنزّل في الخلفية أول ما تظهر،
   و«حدّث» بيطبّق الموجود على الجهاز على طول. */
function swReady() {
  return ('serviceWorker' in navigator) ? navigator.serviceWorker.ready.catch(function () { return null; }) : Promise.resolve(null);
}
function swPrefetch(build) {
  if (!build || !('serviceWorker' in navigator)) return Promise.resolve(false);
  const want = 'matloub-v' + String(build).replace(/^v/, '');
  return caches.has(want).then(function (has) {
    if (has) return true;
    return swReady().then(function (reg) {
      const target = (reg && (reg.active || reg.installing || reg.waiting)) || navigator.serviceWorker.controller;
      if (!target) return false;
      try { target.postMessage({ type: 'prefetch', build: build }); } catch (e) { return false; }
      /* بنستنى الكاش يتكوّن (بحد أقصى ٢٥ ثانية) */
      return new Promise(function (res) {
        let n = 0;
        const t = setInterval(function () {
          n++;
          caches.has(want).then(function (ok) { if (ok || n > 50) { clearInterval(t); res(!!ok); } });
        }, 500);
      });
    });
  }).catch(function () { return false; });
}

async function applyUpdate() {
  const u = updState();
  if (u.busy) return;
  u.busy = true;
  snack('بحدّث…', null);
  try { if (store) await idbSet(DB_KEY, store); } catch (e) {}
  /* لو النسخة الجديدة مش على الجهاز، بنجيبها دلوقتي — بس من غير ما نمسح أي حاجة موجودة */
  const target = u.avail || '';
  const ready = await swPrefetch(target);
  if (!ready) snack('بنجهّز التحديث…', null);
  const base = location.origin + location.pathname;
  location.replace(base + '?v=' + Date.now());
}

function stripBust() {
  try {
    const u2 = new URL(location.href);
    if (!u2.searchParams.has('v')) return;
    u2.searchParams.delete('v');
    history.replaceState(null, '', u2.pathname + (u2.search ? u2.search : '') + u2.hash);
  } catch (e) {}
}

/* ================= dates ================= */

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
/* v562: لينك في الملاحظة يبقى قابل للضغط — لينك الفورم كان نص طويل بيتنسخ بالإيد */
function linkNote(s) {
  return esc(s).replace(/(https?:\/\/[^\s<>"']+)/g, function (u) {
    return '<a class="note-link" href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
  });
}
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function parseDue(v) {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0);
}
function hasTime(v) { return !!v && /T\d{2}:\d{2}/.test(v); }
function pad(n) { return String(n).padStart(2, '0'); }
function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
/* v535: أي وقت جاي من البيانات ممكن يكون ISO كامل (2026-12-20T12:00) —
   بنعرضه HH:MM بس، عشان مانسرّبش نص ISO في الكارت. */
function hmAny(v) {
  const str = String(v == null ? '' : v).trim();
  if (!str) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(str);
  if (m) return pad(m[1]) + ':' + m[2];
  const d = parseDue(str);
  return d ? hhmm(d) : '';
}
function ampm(d) {
  const h = d.getHours();
  const t = (h % 12 === 0 ? 12 : h % 12) + ':' + pad(d.getMinutes());
  return t + ' ' + (h < 12 ? T('ص', 'AM') : T('م', 'PM'));
}
function wdName(d) { return (LANG === 'en' ? WEEKDAYS_EN : WEEKDAYS)[d.getDay()]; }
function moName(m) { return (LANG === 'en' ? MONTHS_EN : MONTHS)[m]; }
function fmtDay(d) { return wdName(d) + ' ' + d.getDate() + ' ' + moName(d.getMonth()); }
function fmtFull(d) { return wdName(d) + ' ' + d.getDate() + ' ' + moName(d.getMonth()) + ' ' + d.getFullYear(); }
/* v345: نسخة قصيرة لتاريخ الهيدر — السنة مش محتاجة تاخد عرض على الموبايل */
function fmtHeaderDate(d) { return wdName(d) + ' ' + d.getDate() + ' ' + moName(d.getMonth()); }
function listDateText(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v == null ? '' : v));
  if (!m) return String(v == null ? '' : v) || '—';
  return Number(m[3]) + ' ' + moName(Number(m[2]) - 1) + ' ' + m[1];
}
function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function isoDue(d, withTime) { return withTime ? isoDate(d) + 'T' + hhmm(d) : isoDate(d); }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function dayDiff(a, b) { return Math.round((startOfDay(a) - startOfDay(b)) / 86400000); }
function weekStart(d) {
  const s = startOfDay(d);
  const first = typeof prefs !== 'undefined' && prefs.weekStart != null ? prefs.weekStart : 6;
  const delta = (s.getDay() - first + 7) % 7;
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() - delta);
}
function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function dayKey(d) { return isoDate(d); }

function whenText(it) {
  const d = parseDue(it.due);
  if (!d) return 'من غير ميعاد';
  const today = startOfDay(new Date());
  const diff = dayDiff(d, today);
  let label;
  if (diff === 0) label = 'النهاردة';
  else if (diff === 1) label = 'بكرة';
  else if (diff === -1) label = T('امبارح', 'Yesterday');
  else if (diff < 0) label = fmtDay(d);
  else if (diff < 7) label = fmtDay(d);
  else label = fmtDay(d);
  /* v371: الميعاد اللي ساعته 00:00 مش ساعة حقيقية — مانعرضهاش */
  const showTime = hasTime(it.due) && !(d.getHours() === 0 && d.getMinutes() === 0);
  return label + (showTime ? ' · ' + hhmm(d) : '');
}
function isLate(it) {
  const d = parseDue(it.due);
  if (!d || it.done) return false;
  return d < new Date() && !sameDay(d, new Date());
}
function isToday(it) {
  const d = parseDue(it.due);
  return !!d && sameDay(d, new Date());
}

/* ================= filtering / sorting ================= */

function sortItems(list) {
  const arr = list.slice();
  const dueCmp = function (a, b) {
    const da = parseDue(a.due), db = parseDue(b.due);
    if (da && db) return da - db;
    if (da) return -1;
    if (db) return 1;
    return String(a.title).localeCompare(String(b.title), 'ar');
  };
  if (ui.sort === 'prio') {
    arr.sort(function (a, b) {
      const r = (PRIO_RANK[a.priority] || 1) - (PRIO_RANK[b.priority] || 1);
      return r !== 0 ? r : dueCmp(a, b);
    });
  } else if (ui.sort === 'course') {
    arr.sort(function (a, b) {
      const r = String(a.course || '').localeCompare(String(b.course || ''), 'ar');
      return r !== 0 ? r : dueCmp(a, b);
    });
  } else {
    arr.sort(dueCmp);
  }
  return arr;
}

function activeFilterCount() {
  return ui.filters.courses.length + ui.filters.kinds.length + ui.filters.prios.length;
}

function filtered() {
  const q = ui.query.trim().toLowerCase();
  return state.items.filter(function (it) {
    if (q) {
      const hay = [it.title, it.course, it.note, it.place, KINDS[it.kind] || ''].join(' ').toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    if (ui.filters.courses.length && ui.filters.courses.indexOf(it.course) < 0) return false;
    if (ui.filters.kinds.length && ui.filters.kinds.indexOf(it.kind) < 0) return false;
    if (ui.filters.prios.length && ui.filters.prios.indexOf(it.priority || 'normal') < 0) return false;
    return true;
  });
}

function coursesInData() {
  const set = [];
  state.items.forEach(function (it) {
    if (it.course && set.indexOf(it.course) < 0) set.push(it.course);
  });
  SUBJECTS.forEach(function (s) { if (set.indexOf(s.name) < 0) set.push(s.name); });
  /* v536: «عام» أول خيار في قايمة المادة */
  const gi = set.indexOf(GENERAL_COURSE);
  if (gi >= 0) set.splice(gi, 1);
  set.unshift(GENERAL_COURSE);
  return set;
}

/* ================= rendering ================= */

const el = {
  view: document.getElementById('view'),
  tbDate: document.getElementById('tbDate'),
  tbLast: document.getElementById('tbLast'),
  ringFg: document.getElementById('ringFg'),
  ringPct: document.getElementById('ringPct'),
  btnSearch: document.getElementById('btnSearch'),
  btnFilter: document.getElementById('btnFilter'),
  searchbar: document.getElementById('searchbar'),
  searchInput: document.getElementById('searchInput'),
  searchClear: document.getElementById('searchClear'),
  tabbar: document.getElementById('tabbar'),
  fab: document.getElementById('fab'),
  sheetWrap: document.getElementById('sheetWrap'),
  sheet: document.getElementById('sheet'),
  modalWrap: document.getElementById('modalWrap'),
  modalTitle: document.getElementById('modalTitle'),
  modalBody: document.getElementById('modalBody'),
  snackbar: document.getElementById('snackbar'),
  snackText: document.getElementById('snackText'),
  snackUndo: document.getElementById('snackUndo'),
  topbar: document.querySelector('.topbar'),
  tbLastText: document.getElementById('tbLastText'),
  pullInd: document.getElementById('pullInd'),
  viewerWrap: document.getElementById('viewerWrap'),
  importFile: document.getElementById('importFile')
};

/* v227: حلقة النسبة بتطلع من صفر لأول مرة، وبعد كده بتتحرك بالتدرج لما الرقم يتغير */
const RING_C = 188.5;
let ringShown = false;
function countUpTo(node, to, ms, suffix) {
  if (!node) return;
  const now = function () { return (window.performance && performance.now) ? performance.now() : Date.now(); };
  const t0 = now();
  const step = function () {
    const k = Math.min(1, (now() - t0) / ms);
    node.textContent = Math.round(to * k) + (suffix || '');
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
let ringAnimUntil = 0;
let ringPending = null;
/* v229: القوس البني ليه حركته هو، مكتوبة بإيدينا (مش transition) عشان تبان على أي جهاز،
   وبمدة ومنحنى مختلفين عن عدّ الرقم — فبيتحركوا حركتين منفصلين */
function animRingTo(toPct, ms, fromOff) {
  const now = function () { return (window.performance && performance.now) ? performance.now() : Date.now(); };
  const from = (fromOff == null) ? RING_C : fromOff;
  const to = RING_C * (1 - toPct / 100);
  const t0 = now();
  const step = function () {
    const k = Math.min(1, (now() - t0) / ms);
    const e = 1 - Math.pow(1 - k, 2.6);
    el.ringFg.style.strokeDashoffset = String((from + (to - from) * e).toFixed(2));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function setRing(pct, hasData) {
  if (!el.ringFg || !el.ringPct) return;
  if (!hasData) { el.ringFg.style.strokeDashoffset = String(RING_C); el.ringPct.textContent = '0%'; return; }
  if (Date.now() < ringAnimUntil) return;
  if (ringShown) {
    animRingTo(pct, 450, parseFloat(el.ringFg.style.strokeDashoffset) || 0);
    el.ringPct.textContent = pct + '%';
    return;
  }
  ringShown = true;
  ringAnimUntil = Date.now() + 1000;
  try {
    el.ringFg.style.transition = 'none';
    el.ringFg.style.strokeDashoffset = String(RING_C);
    el.ringPct.textContent = '0%';
    requestAnimationFrame(function () {
      animRingTo(pct, 850, RING_C);
      countUpTo(el.ringPct, pct, 700, '%');
    });
  } catch (e) {
    el.ringFg.style.strokeDashoffset = String(RING_C * (1 - pct / 100));
    el.ringPct.textContent = pct + '%';
  }
}

function renderHeader() {
  el.tbDate.textContent = fmtHeaderDate(new Date());
  const total = state.items.length;
  const done = state.items.filter(function (i) { return i.done; }).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  /* v228: الحركة بتستنى السبلاش يختفي، وإلا العجلة بتتملى وراه وما بيشوفهاش */
  if (!ringShown) {
    ringPending = { pct: pct, hasData: total > 0 };
    if (total > 0) { el.ringFg.style.strokeDashoffset = String(RING_C); el.ringPct.textContent = '0%'; }
  } else {
    setRing(pct, total > 0);
  }
  updateRefreshLabel();
  el.btnFilter.classList.toggle('is-on', activeFilterCount() > 0);
  try { renderCountRing(); countPopPaint(); } catch (eC) {}
}

/* v341: دايرة حمل اليوم — نسبة ضغط من أمس والنهاردة وبكرة. مفيش كلام حواليها:
   لونها هو اللي بيقول سهل (أخضر) / متوسط (برتقالي) / صعب (أحمر). */
function loadToday() {
  const now = startOfDay(new Date());
  const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const open = state.items.filter(function (i) { return !i.done; });
  let late = 0, today = 0, tmrN = 0;
  open.forEach(function (i) {
    const d = parseDue(i.due);
    if (!d) return;
    if (d < now) late++;
    else if (sameDay(d, now)) today++;
    else if (sameDay(d, tmr)) tmrN++;
  });
  const score = today + late * 0.5 + tmrN * 0.4;
  const pct = Math.max(0, Math.min(100, Math.round((score / 8) * 100)));
  const level = score <= 2 ? 'easy' : (score <= 5 ? 'mid' : 'hard');
  return { pct: pct, level: level, late: late, today: today, tmr: tmrN };
}

function setLoadRing() {
  const fg = document.getElementById('ringLoadFg');
  const box = document.getElementById('ringLoad');
  if (!fg || !box) return;
  const L = loadToday();
  fg.style.strokeDashoffset = String(RING_C * (1 - L.pct / 100));
  box.classList.remove('is-easy', 'is-mid', 'is-hard');
  box.classList.add(L.level === 'mid' ? 'is-mid' : (L.level === 'hard' ? 'is-hard' : 'is-easy'));
  box.setAttribute('aria-label', 'حمل اليوم: ' + (L.level === 'mid' ? 'متوسط' : (L.level === 'hard' ? 'صعب' : 'سهل')));
}


/* ================= v326: مخزن البيانات الشخصية على درايف =================
   كل بياناته الشخصية (قايمته، مواعيده، تقدّمه، ملاحظاته) بتتخزن في ملف واحد
   جوه درايفه هو، بنفس التوكن اللي التطبيق بيستخدمه للنسخ. مفيش أي حاجة شخصية
   بتتبعت لملف عام. لو مفيش ربط أو مفيش معرّف تطبيق، التطبيق بيشتغل محلي زي الأول. */
const PS_NAME = 'mataloub-data.json';
const PS_KEY = 'matloub.privateFileId';
function psId() { try { return localStorage.getItem(PS_KEY) || ''; } catch (e) { return ''; } }
function psSetId(v) { try { if (v) localStorage.setItem(PS_KEY, v); } catch (e) {} }
function psPayload() {
  return {
    v: 1,
    updated: new Date().toISOString(),
    items: (state.items || []).map(function (it) { return Object.assign({}, it); }),
    edits: (store && store.edits) || {},
    removed: (store && store.removed) || [],
    added: (store && store.added) || [],
    localItems: (store && store.localItems) || []
  };
}
async function psFind(tok) {
  if (psId()) return psId();
  const q = encodeURIComponent("name='" + PS_NAME + "' and trashed=false");
  const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + q + '&fields=files(id,name,modifiedTime)&pageSize=5', { headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error('list ' + r.status);
  const j = await r.json();
  const f = (j.files || [])[0];
  if (f) { psSetId(f.id); return f.id; }
  return '';
}
async function psRead(tok, id) {
  const r = await fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media', { headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error('read ' + r.status);
  return r.json();
}
async function psWrite(tok) {
  const body = JSON.stringify(psPayload());
  const id = await psFind(tok);
  if (id) {
    const r = await fetch('https://www.googleapis.com/upload/drive/v3/files/' + id + '?uploadType=media', {
      method: 'PATCH', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body
    });
    if (!r.ok) throw new Error('write ' + r.status);
    return id;
  }
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify({ name: PS_NAME, mimeType: 'application/json' })], { type: 'application/json' }));
  form.append('file', new Blob([body], { type: 'application/json' }), PS_NAME);
  const r2 = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: form
  });
  if (!r2.ok) throw new Error('create ' + r2.status);
  const j2 = await r2.json();
  psSetId(j2.id);
  return j2.id;
}
let psTimer = null, psBusy = false;
function psScheduleSave() {
  try {
    if (!driveTokenLive()) return;
    clearTimeout(psTimer);
    psTimer = setTimeout(function () { psSaveNow(); }, 2500);
  } catch (e) {}
}
async function psSaveNow() {
  const tok = driveTokenLive();
  if (!tok || psBusy) return;
  psBusy = true;
  try {
    await psWrite(tok);
    diagLog('ps', { stage: 'saved' });
  } catch (e) {
    diagLog('ps', { stage: 'save-fail', m: String((e && e.message) || e).slice(0, 40) });
  }
  psBusy = false;
}
async function psLoadOnBoot() {
  const tok = driveTokenLive();
  if (!tok) return false;
  try {
    const id = await psFind(tok);
    if (!id) return false;
    const doc = await psRead(tok, id);
    if (!doc || !Array.isArray(doc.items)) return false;
    store = store || emptyStore();
    store.edits = Object.assign({}, doc.edits || {}, store.edits || {});
    store.removed = doc.removed || store.removed || [];
    store.added = doc.added || store.added || [];
    store.localItems = doc.localItems || store.localItems || [];
    applyBase(doc.items, { updated: doc.updated || '', fetchedAt: Date.now(), source: 'drive', offline: false });
    diagLog('ps', { stage: 'loaded', items: doc.items.length });
    return true;
  } catch (e) {
    diagLog('ps', { stage: 'load-fail', m: String((e && e.message) || e).slice(0, 40) });
    return false;
  }
}

function lastPullWhen() {
  const meta = (store && store.meta) || {};
  let t = Number(meta.fetchedAt) || 0;
  if (!t && meta.updated) {
    const du = new Date(meta.updated);
    if (!isNaN(du.getTime())) t = du.getTime();
  }
  if (!t) return '';
  const d = new Date(t);
  const today = sameDay(d, new Date());
  return today ? T('النهاردة ', 'Today ') + ampm(d) : fmtDay(d) + ' ' + ampm(d);
}

function lastUpdateText() {
  const meta = (store && store.meta) || {};
  if (!meta.fetchedAt && !meta.updated) return 'بيحمّل…';
  /* v337: السطر ده بيعني «آخر مرة التطبيق سحب القايمة بنجاح» — مش وقت تعديل الملف نفسه.
     وقت تعديل الملف بقى له سطر لوحده في «عن التطبيق» باسم واضح، عشان الأرقام ما تتلخبطش. */
  const w = lastPullWhen() || ampm(new Date());
  if (meta.offline) return T('آخر سحب: ', 'Last pull: ') + w + T(' · من غير نت', ' · offline');
  return T('آخر سحب: ', 'Last pull: ') + w;
}

/* نفس الكلام من غير المقدمة — للسطر اللي عنوانه أصلاً «آخر سحب للقائمة من النت» */
function lastPullRowText() {
  const meta = (store && store.meta) || {};
  const w = lastPullWhen();
  if (!w) return '';
  return meta.offline ? w + T(' · من غير نت', ' · offline') : w;
}

/* وقت تعديل ملف البيانات نفسه (الحقل اللي جوه tasks.json) — منفصل عن وقت السحب */
function dataEditText() {
  const meta = (store && store.meta) || {};
  const raw = meta.updated;
  if (!raw) return '';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  /* لو الملف مكتوب فيه تاريخ من غير ساعة، منعرضش ساعة من عندنا */
  const dateOnly = !/[T:]/.test(String(raw));
  return dateOnly ? fmtDay(d) : fmtDay(d) + ' ' + ampm(d);
}

function renderTabs() {
  Array.prototype.forEach.call(el.tabbar.querySelectorAll('.tab'), function (b) {
    b.classList.toggle('is-on', b.getAttribute('data-tab') === ui.tab);
  });
  el.fab.hidden = (ui.tab === 'stats' || ui.tab === 'settings' || ui.tab === 'review' || ui.tab === 'timetable');
}

/* v371: الكارت اللي خلص — وقت الخلاص الحقيقي بدل 00:00، وعنوان كامل بيلف بدل ما يتقص. */
function doneWhenText(it) {
  const raw = it.doneAt;
  const d = raw ? new Date(raw) : null;
  if (!d || isNaN(d.getTime())) return 'خلصت';
  return 'خلصت ' + (sameDay(d, new Date()) ? ampm(d) : fmtDay(d) + ' ' + ampm(d));
}

/* ================= v377: إضافة كذا حاجة من نص (لصق من أي مساعد) ================= */
function impHash(str) {
  let h = 5381;
  const t = String(str || '');
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return 'asst-' + h.toString(36);
}
function impPri(s) {
  const t = String(s || '').trim().toLowerCase();
  if (!t) return 'normal';
  if (t === 'high' || t === 'عالية' || t === 'عاليه' || t === 'مهم' || t === 'مهمة') return 'high';
  if (t === 'low' || t === 'منخفضة' || t === 'منخفضه') return 'low';
  return 'normal';
}
function impKind(s) {
  const t = String(s || '').trim().toLowerCase();
  if (!t) return 'task';
  if (t === 'exam' || t === 'امتحان') return 'exam';
  if (t === 'quiz' || t === 'كويز') return 'quiz';
  if (t === 'submit' || t === 'تسليم') return 'submit';
  return 'task';
}
function impWhen(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  const m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (m) {
    const d = m[1] + '-' + pad(Number(m[2])) + '-' + pad(Number(m[3]));
    return m[4] ? d + 'T' + pad(Number(m[4])) + ':' + m[5] : d;
  }
  const tm = t.match(/(\d{1,2}):(\d{2})/);
  const day = /بكرة|بكره/.test(t) ? 1 : (/النهاردة|النهارده/.test(t) ? 0 : null);
  if (day === null) return '';
  const n = new Date();
  n.setDate(n.getDate() + day);
  const d = isoDate(n);
  return tm ? d + 'T' + pad(Number(tm[1])) + ':' + tm[2] : d;
}
function parseImportText(txt) {
  const raw = String(txt || '').trim();
  const out = [];
  if (!raw) return out;
  if (raw.charAt(0) === '[' || raw.charAt(0) === '{') {
    let data = null;
    try { data = JSON.parse(raw); } catch (e) { return out; }
    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.tasks) ? data.tasks : []);
    arr.forEach(function (o) {
      if (!o || typeof o !== 'object') return;
      const title = String(o.title || o.name || '').trim();
      if (!title) return;
      const due = impWhen(o.when || o.due || '') || (o.date ? impWhen(String(o.date) + (o.time ? ' ' + o.time : '')) : '');
      out.push({
        title: title, due: due, course: String(o.course || o.subject || '').trim(),
        note: String(o.note || '').trim(), priority: impPri(o.priority), kind: impKind(o.kind)
      });
    });
  } else {
    raw.split(/\r?\n/).forEach(function (line) {
      const l = line.trim().replace(/^[-*•]\s+/, '');
      if (!l) return;
      const parts = l.split('|').map(function (x) { return x.trim(); });
      const title = parts[0];
      if (!title) return;
      out.push({
        title: title, due: impWhen(parts[1] || ''), course: parts[2] || '',
        note: parts[3] || '', priority: impPri(parts[4] || ''), kind: impKind(parts[5] || '')
      });
    });
  }
  return out.map(function (o) {
    o.id = impHash(o.title + '|' + o.due + '|' + o.course);
    return o;
  });
}
function impAlready(o) {
  return !!find(o.id);
}
function impPaintPreview() {
  const box = document.getElementById('impPreview');
  if (!box) return;
  const list = parseImportText(ui.importText || '');
  const sel = ui.importSel || {};
  if (!list.length) {
    box.innerHTML = (ui.importText || '').trim()
      ? '<div class="imp-note">مش قادر أقرا الصيغة دي. كل سطر: العنوان | التاريخ والساعة | المادة | ملاحظة</div>'
      : '';
    impPaintAddBtn();
    return;
  }
  const fresh = list.filter(function (o) { return !impAlready(o); });
  box.innerHTML = '<div class="imp-count">' + fresh.length + ' حاجة هتتضاف' +
    (list.length > fresh.length ? ' · ' + (list.length - fresh.length) + ' موجودة أصلاً' : '') + '</div>'
    + list.map(function (o, i) {
      const has = impAlready(o);
      const on = !has && sel[o.id] !== false;
      return '<button type="button" class="imp-row' + (on ? ' is-on' : '') + (has ? ' is-has' : '') + '"'
        + (has ? ' disabled' : ' data-act="imp-toggle" data-id="' + esc(o.id) + '"') + '>'
        + '<span class="imp-box-ic">' + (has ? '✓' : (on ? '✓' : '')) + '</span>'
        + '<span class="imp-txt"><b dir="auto">' + esc(o.title) + '</b><small>' + esc(impMeta(o)) + '</small></span>'
        + (has ? '<span class="imp-has">موجودة</span>' : '') + '</button>';
    }).join('');
  impPaintAddBtn();
}
function impMeta(o) {
  const bits = [];
  if (o.due) bits.push(whenText({ due: o.due }));
  if (o.course) bits.push(o.course);
  if (o.kind && o.kind !== 'task') bits.push(KINDS[o.kind] || '');
  if (o.priority !== 'normal') bits.push(PRIOS[o.priority]);
  if (o.note) bits.push(o.note);
  return bits.filter(Boolean).join(' · ') || 'من غير ميعاد';
}
function impPaintAddBtn() {
  const b = document.getElementById('impAdd');
  if (!b) return;
  const list = parseImportText(ui.importText || '');
  const sel = ui.importSel || {};
  const n = list.filter(function (o) { return !impAlready(o) && sel[o.id] !== false; }).length;
  b.textContent = n ? ('أضيف ' + n) : 'أضيف';
  b.disabled = !n;
}
function impUndoIds(ids) {
  const set = {};
  (ids || []).forEach(function (x) { set[x] = true; });
  state.items = state.items.filter(function (it) { return !set[it.id]; });
  if (store && store.meta && store.meta.lastImport) {
    store.meta.lastImport.ids = store.meta.lastImport.ids.filter(function (x) { return !set[x]; });
  }
  persist();
  render(true);
}
function impSelected() {
  const list = parseImportText(ui.importText || '');
  const sel = ui.importSel || {};
  return list.filter(function (o) { return !impAlready(o) && sel[o.id] !== false; });
}


/* ================= v378: الملفات اللي ليها علاقة بالحاجة بس ================= */
const REL_KINDS = ['شيت', 'سكشن', 'لاب', 'محاضره', 'تسجيل', 'فصل', 'باب', 'شابتر', 'حل', 'واجب', 'تكليف', 'سلايد', 'سلايدز', 'مشروع', 'كويز', 'امتحان', 'chapter', 'section', 'sheet', 'lecture', 'lab', 'slide', 'assignment', 'lectures'];
const REL_STOP = ['في', 'من', 'على', 'عن', 'مع', 'الي', 'او', 'و', 'ثم', 'كل', 'ده', 'دي', 'هذا', 'هذه', 'علي', 'علشان', 'عشان', 'اللي', 'اللى', 'حاجه', 'مهمه', 'نهارده', 'بكره', 'يوم', 'الاسبوع', 'الجاي', 'الليله', 'امس', 'بعد', 'قبل', 'عند', 'لسه', 'لسا'];
function normAr(v) {
  return String(v == null ? '' : v)
    .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '')
    .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
    .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .toLowerCase();
}
function relToks(v) {
  return normAr(v).replace(/[^\w\u0621-\u064A0-9]+/g, ' ').split(' ').filter(Boolean);
}
function relNums(v) {
  const out = [];
  (normAr(v).match(/\d+/g) || []).forEach(function (x) { out.push(String(Number(x))); });
  const ord = { 'الاول': '1', 'الاولي': '1', 'التاني': '2', 'الثاني': '2', 'التانيه': '2', 'الثالث': '3', 'الثالثه': '3', 'الرابع': '4', 'الرابعه': '4', 'الخامس': '5', 'السادس': '6', 'السابع': '7', 'الثامن': '8', 'التاسع': '9', 'العاشر': '10' };
  relToks(v).forEach(function (w) { if (ord[w]) out.push(ord[w]); });
  return out;
}
const REL_FAM = [
  ['محاضره', 'تسجيل', 'lecture', 'lectures', 'سلايد', 'سلايدز', 'نوتس'],
  ['باب', 'شابتر', 'فصل', 'وحده', 'chapter', 'unit']
];
function relFams(tokens) {
  const out = [];
  REL_FAM.forEach(function (fam, i) {
    if (tokens.some(function (w) { return fam.indexOf(w) >= 0; })) out.push(i);
  });
  return out;
}
function relScore(itemTxt, fileName) {
  const it = relToks(itemTxt), ft = relToks(fileName);
  const itN = relNums(itemTxt), ftN = relNums(fileName);
  const itSet = Object.create(null), ftSet = Object.create(null);
  it.forEach(function (w) { itSet[w] = 1; });
  ft.forEach(function (w) { ftSet[w] = 1; });
  const itFam = relFams(it), ftFam = relFams(ft);
  const sharedKind = REL_KINDS.filter(function (k) { return itSet[k] && ftSet[k]; });
  const famHit = itFam.filter(function (f) { return ftFam.indexOf(f) >= 0; });
  const sharedWords = it.filter(function (w) { return ftSet[w] && w.length >= 3 && REL_KINDS.indexOf(w) < 0 && REL_STOP.indexOf(w) < 0; });
  const numHit = itN.filter(function (n) { return ftN.indexOf(n) >= 0; });
  if (itN.length && ftN.length && !numHit.length) return 0;
  if (!sharedKind.length && !famHit.length && !sharedWords.length) return 0;
  return (numHit.length ? 3 : 0) + (sharedKind.length || famHit.length ? 2 : 0) + Math.min(3, sharedWords.length * 2);
}
function relSubjectFor(courseTitle) {
  const subs = mngSubjects();
  const want = String(courseTitle || '').trim();
  if (!want) return null;
  const parts = want.split(/[\/·,،]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  let sub = subs.filter(function (s) { return String(s.title || '').trim() === want; })[0];
  if (!sub) sub = subs.filter(function (s) { const t = String(s.title || '').trim(); return t && parts.some(function (p) { return p && t.indexOf(p) >= 0; }); })[0];
  if (!sub) sub = subs.filter(function (s) { const t = String(s.title || '').trim(); return t && want.indexOf(t) >= 0; })[0];
  return sub || null;
}
function relFilesList(it) {
  if (!it) return [];
  const sub = relSubjectFor(it.course);
  if (!sub) return [];
  const itemTxt = [it.title, it.note, it.place].filter(Boolean).join(' ');
  const tops = Array.isArray(sub.topics) ? sub.topics : [];
  const hits = [];
  tops.forEach(function (t) {
    if (!t) return;
    const isFile = !!(t.path || t.srcKey || (t.srcUrl && t.srcUrl.length));
    if (!isFile) return;
    const name = t.title || baseName(t.path) || 'ملف';
    const sc = relScore(itemTxt, name);
    if (sc > 0) hits.push({ sid: sub.id, tid: t.id, title: name, score: sc });
  });
  hits.sort(function (a, b) { return b.score - a.score; });
  return hits.slice(0, 6);
}
function moveStepLabel(due) {
  const d = parseDue(due);
  if (!d) return 'من غير ميعاد';
  const t = hasTime(due) && !(d.getHours() === 0 && d.getMinutes() === 0) ? ' · ' + hhmm(d) : '';
  return fmtDay(d) + t;
}
function movesHtml(it) {
  const mv = (it && Array.isArray(it.moves)) ? it.moves : [];
  if (!mv.length) return '';
  const rows = [{ due: mv[0].from, note: 'البداية' }];
  mv.forEach(function (m) {
    rows.push({ due: m.to, note: 'اتنقلت ' + fmtDay(new Date(m.at)) });
  });
  return '<div class="dt-moves">'
    + '<div class="dt-moves-head"><b>سجل التنقلات</b><span>' + mv.length + '</span></div>'
    + '<div class="dt-move-list">' + rows.map(function (r) {
        return '<div class="dt-move"><i class="dt-dot"></i><div class="dt-mv-t"><b dir="auto">' + esc(moveStepLabel(r.due)) + '</b><small>' + esc(r.note) + '</small></div></div>';
      }).join('') + '</div></div>';
}
function relFilesHtml(it) {
  const list = relFilesList(it);
  if (!list.length) return '';
  return list.map(function (f) {
    return '<button type="button" class="sf-row" data-act="task-file" data-subject="' + esc(f.sid) + '" data-topic="' + esc(f.tid) + '">'
      + '<span class="sf-name" dir="auto">' + esc(f.title) + '</span>'
      + '<span class="sf-go">' + T('افتح', 'Open') + '</span></button>';
  }).join('');
}

function cardHtml(it, index) {
  const color = subjectColor(it.course);
  const late = isLate(it);
  const event = isEvent(it);
  return `
  <div class="card-wrap" data-id="${esc(it.id)}">
    <div class="swipe-hint start"><svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"></path></svg>خلصت</div>
    ${isFixed(it) ? '' : '<div class="swipe-hint end"><svg viewBox="0 0 24 24"><path d="M12 7v5l3 2"></path><circle cx="12" cy="12" r="8"></circle></svg>بكرة</div>'}
    <article class="card${it.done ? ' is-done' : ''}${event ? ' is-event' : ''}" data-id="${esc(it.id)}" style="--sc:${color};--i:${index}">
      <div class="card-stripe"></div>
      <button type="button" class="check" data-act="check" data-id="${esc(it.id)}" aria-label="${it.done ? 'شيل التعليم' : (event ? 'علّم حضرت' : 'علّم خلص')}" aria-pressed="${it.done ? 'true' : 'false'}">
        <svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"></path></svg>
      </button>
      <div class="card-main" data-act="open" data-id="${esc(it.id)}">
        <div class="card-top">
          <h3 class="card-title">${esc(it.title)}</h3>
          ${it.fresh ? '<span class="fresh">جديد</span>' : ''}
        </div>
        <div class="card-meta">
          ${it.done ? '<span class="done-when">' + esc(doneWhenText(it)) + '</span>' : ''}
          <span${it.done ? ' class="done-due"' : ''}>${esc(whenText(it))}</span>
          ${it.place ? '<span>· ' + esc(it.place) + '</span>' : ''}
          ${it.moved === 'out' ? '<span class="mv-pill out">اتنقلت</span>' : ''}
          ${it.moved === 'in' ? '<span class="mv-pill in">منقولة</span>' : ''}
          ${late && !isFixed(it) ? '<span class="late">متأخر</span>' : ''}
          ${fixedPassed(it) ? '<span class="late">فات</span>' : ''}
        </div>
        ${it.note ? '<div class="card-note">' + linkNote(it.note) + '</div>' : ''}
        <div class="chips">
          ${event ? '<span class="tag event">موعد</span>' : ''}
          ${it.src === 'assistant' ? '<span class="tag asst">من المساعد</span>' : ''}
          ${it.course ? '<span class="tag subject"><i class="tag-dot" style="background:' + color + '"></i>' + esc(it.course) + '</span>' : ''}
          ${it.kind && KINDS[it.kind] ? (function () {
            const kc = kindColor(it.kind);
            return '<span class="tag kind"' + (kc ? ' style="color:' + kc + ';background:' + hexA(kc, 0.12) + ';border-color:' + hexA(kc, 0.3) + '"' : '') + '>'
              + '<i class="tag-dot"' + (kc ? ' style="background:' + kc + '"' : '') + '></i>' + esc(KINDS[it.kind]) + '</span>';
          })() : ''}
          ${event && it.source ? '<span class="tag kind">' + esc(it.source) + '</span>' : ''}
          <span class="tag prio-${esc(it.priority || 'normal')}">${esc(PRIOS[it.priority || 'normal'])}</span>
        </div>
      </div>
    </article>
  </div>`;
}


function toolbarHtml() {
  const courses = coursesInData();
  const sortLabel = (SORTS.find(function (s) { return s.id === ui.sort; }) || SORTS[0]).label;
  /* v536: سطر رفيع واحد بدل حيطة شرايط — الكل + ٣ مواد + «+N مادة» اللي بيفتح شيت الفلتر كامل.
     اللي مش ظاهر مش مخفي، هو في شيت الفلتر. */
  const countOpen = function (c) {
    let n = 0;
    state.items.forEach(function (it) { if (!it.done && it.course === c) n++; });
    return n;
  };
  const shown = [];
  ui.filters.courses.forEach(function (c) { if (shown.indexOf(c) < 0) shown.push(c); });
  courses.slice().sort(function (a, b) { return countOpen(b) - countOpen(a); }).forEach(function (c) {
    if (shown.length < 2 && shown.indexOf(c) < 0) shown.push(c);
  });
  const rest = courses.filter(function (c) { return shown.indexOf(c) < 0; });
  return `<div class="toolbar">
    <button type="button" class="chip${ui.filters.courses.length === 0 ? ' is-on' : ''}" data-act="course-all">الكل</button>
    ${shown.map(function (c) {
      const on = ui.filters.courses.indexOf(c) >= 0;
      return `<button type="button" class="chip${on ? ' is-on' : ''}" data-act="course" data-course="${esc(c)}">${esc(c)}</button>`;
    }).join('')}
    ${rest.length ? `<button type="button" class="chip chip-more" data-act="filter-open" aria-label="كل المواد">+${rest.length} مادة</button>` : ''}
    <button type="button" class="chip sortbtn" data-act="sort" aria-label="الترتيب: ${esc(sortLabel)}"><svg class="sort-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3"/></svg></button>
    <button type="button" class="chip chip-past" data-act="past-days" aria-label="أيام فاتت"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5L8 12l7 7"/></svg></button>
  </div>`;
}

/* v453: الإيموجي كان بيطلع مربع فاضي على خط تليفونه — بقى رسمة SVG بتترسم دايمًا */
const EMPTY_SVG = '<svg class="empty-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function emptyHtml(title, sub) {
  return `<div class="empty">${EMPTY_SVG}<b>${esc(title)}</b><small>${esc(sub)}</small></div>`;
}

function isEvent(it) {
  return it && (it.type === 'موعد' || it.type === 'event' || it.type === 'calendar');
}
/* v539: «موعد» ميعاده ثابت ومش بيتأجل — امتحان/كويز/فاينل/تسليم/موعد في الكالندر.
   أي حاجة تانية شغل مفتوح بيتأجل عادي. */
function isFixed(it) {
  if (!it) return false;
  if (it.event === true) return true;
  if (isEvent(it)) return true;
  const k = String(it.kind || '');
  return k === 'exam' || k === 'quiz' || k === 'mid' || k === 'final' || k === 'submit' || k === 'event';
}
function fixedEndAt(it) {
  const d = parseDue(it && it.due);
  if (!d) return null;
  const e = parseDue(it.end);
  if (e && e.getTime() > d.getTime()) return e;
  const hm = hmAny(it.end);
  if (hm) {
    const p = hm.split(':');
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(p[0]) || 0, Number(p[1]) || 0);
    if (t.getTime() > d.getTime()) return t;
  }
  return new Date(d.getTime() + 2 * 3600000);
}
/* الموعد عدّى؟ (وقت نهايته خلص) */
function fixedPassed(it) {
  if (!isFixed(it) || it.done) return false;
  const e = fixedEndAt(it);
  return !!e && e.getTime() < Date.now();
}

function dayGroups(list) {
  const today = startOfDay(new Date());
  const late = sortItems(list.filter(isLate));
  const byDay = {};
  const undated = [];
  list.forEach(function (it) {
    if (isLate(it)) return;
    const d = parseDue(it.due);
    if (!d) { undated.push(it); return; }
    const key = isoDate(startOfDay(d));
    if (!byDay[key]) byDay[key] = [];
    byDay[key].push(it);
  });
  const groups = [];
  if (undated.length) groups.push({ key: 'undated', label: 'من غير ميعاد', rows: sortItems(undated) });
  if (late.length) groups.push({ key: 'late', label: 'متأخر', rows: late });
  Object.keys(byDay).sort().forEach(function (key) {
    const d = parseDue(key);
    const diff = dayDiff(d, today);
    const label = diff === 0 ? 'النهاردة' : diff === 1 ? 'بكرة' : fmtDay(d);
    groups.push({ key: key, label: label, rows: sortItems(byDay[key]), collapsible: false, diff: diff });
  });
  return groups;
}

function doneBucketKey(it) {
  const today = startOfDay(new Date());
  const d = parseDue(it.due);
  if (!d) return isoDate(today);                 // من غير ميعاد واتعلم خلص = النهاردة
  const dd = startOfDay(d);
  if (dd.getTime() < today.getTime()) return 'late';
  return isoDate(dd);
}

/* ===== v457: سجل يومي ثابت — كل يوم بيتكتب مرة وبيفضل زي ما كان =====
   قبل كده «اللي خلص» كان بيتحسب من حالة العناصر الحالية، فأي تعديل بعدين بيغيّر
   الأيام اللي فاتت. هنا بنكتب صورة لليوم: العناصر المطلوبة فيه وحالتها في وقتها. */
function daySnapKey(d) { return isoDate(startOfDay(d || new Date())); }
function daySnapAll() {
  if (!store) return {};
  if (!store.days || typeof store.days !== 'object') store.days = {};
  return store.days;
}
function daySnapWant(it) {
  const tKey = isoDate(startOfDay(new Date()));
  const d = parseDue(it.due);
  if (d && isoDate(startOfDay(d)) === tKey) return true;              /* ميعاده النهاردة */
  if (it.done && it.doneAt && isoDate(new Date(it.doneAt)) === tKey) return true;  /* اتعلّم خلص النهاردة */
  if (!it.done && d && startOfDay(d).getTime() < startOfDay(new Date()).getTime()) return true; /* متأخر ولسه */
  return false;
}
function daySnapTick() {
  try {
    const all = daySnapAll();
    const tKey = daySnapKey();
    const live = (state.items || []).filter(daySnapWant);
    let snap = all[tKey];
    if (!snap) {
      snap = all[tKey] = { at: Date.now(), items: [] };
    }
    if (!Array.isArray(snap.items)) snap.items = [];
    const have = {};
    snap.items.forEach(function (r) { have[r.id] = 1; });
    live.forEach(function (it) {
      const rec = have[it.id] ? snap.items.filter(function (r) { return r.id === it.id; })[0] : null;
      if (rec) {
        rec.done = !!it.done;
        rec.doneAt = it.doneAt || '';
        rec.title = it.title || rec.title;
        rec.course = it.course || rec.course;
      } else {
        snap.items.push({ id: it.id, title: it.title || '', course: it.course || '', due: it.due || '', done: !!it.done, doneAt: it.doneAt || '' });
      }
    });
    saveStore();
    return snap;
  } catch (e) { return null; }
}

function doneDayMap() {
  const map = {};
  filtered().forEach(function (it) {
    if (!it.done) return;
    const key = doneBucketKey(it);
    (map[key] = map[key] || []).push(it);
  });
  Object.keys(map).forEach(function (k) {
    map[k] = sortItems(map[k]);
  });
  return map;
}

function withDoneGroups(groups) {
  const dm = (typeof doneMapCache !== 'undefined' && doneMapCache) ? doneMapCache : {};
  const have = {};
  groups.forEach(function (g) { have[g.key] = 1; });
  const all = groups.slice();
  Object.keys(dm).forEach(function (k) {
    if (have[k] || !(dm[k] || []).length) return;
    if (k === 'late') { all.push({ key: 'late', label: 'متأخر', rows: [] }); return; }
    if (k === 'undated') { all.push({ key: 'undated', label: 'من غير ميعاد', rows: [] }); return; }
    const d = parseDue(k);
    if (!d) return;
    const diff = dayDiff(d, startOfDay(new Date()));
    all.push({ key: k, label: diff === 0 ? 'النهاردة' : diff === 1 ? 'بكرة' : fmtDay(d), rows: [], collapsible: false, diff: diff });
  });
  const rank = function (k) { return k === 'undated' ? 0 : k === 'late' ? 1 : 2; };
  all.sort(function (a, b) {
    const ra = rank(a.key), rb = rank(b.key);
    if (ra !== rb) return ra - rb;
    return String(a.key).localeCompare(String(b.key));
  });
  return all;
}

function dayDoneChip(key) {
  const dm = (typeof doneMapCache !== 'undefined' && doneMapCache) ? doneMapCache : {};
  const n = (dm[key] || []).length;
  if (!n) return '';
  const on = !!ui.doneDay[key];
  return '<button type="button" class="day-done-btn' + (on ? ' is-on' : '') + '" data-act="day-done" data-key="' + esc(key) + '">'
    + (on ? 'اخفي اللي خلص' : 'اللي خلص') + '<span class="count">' + n + '</span></button>';
}

function dayDoneList(key) {
  /* v372: اتشالت من الصفحة — اللي خلص ليه نافذته (openSheet('done', key)). */
  return '';
}

function groupsHtml(groups) {
  /* v536: عنوان اليوم والعدّاد و«اللي خلص» على سطر رفيع واحد.
     المجموعة اللي مفيهاش حاجة مفتوحة (زي «متأخر» اللي كلها خلصت) مابتاخدش سطر لوحدها —
     شيب «اللي خلص» بتتنقل لسطر اليوم اللي بعدها. */
  let carry = '';
  let out = '';
  groups.forEach(function (g) {
    const open = !g.collapsible || !!ui.openDays[g.key];
    const chip = dayDoneChip(g.key);
    if (!g.rows.length) { carry += chip; return; }
    const head = g.collapsible
      ? `<button type="button" class="day-head is-collapsible${open ? ' is-open' : ''}" data-act="day-toggle" data-key="${esc(g.key)}">
           <span class="dh-label">${esc(g.label)}</span>
           <span class="count">${g.rows.length}</span>
           <span class="chev" aria-hidden="true">›</span>
         </button>`
      : `<div class="section-label is-tap" data-act="day-add" data-key="${esc(g.key)}" role="button" tabindex="0" aria-label="أضف حاجة يوم ${esc(g.label)}">${esc(g.label)}<span class="count">${g.rows.length}</span></div>`;
    const body = open ? g.rows.map(function (it, i) { return cardHtml(it, i); }).join('') : '';
    out += '<div class="day-head-row">' + head + carry + chip + '</div>' + dayDoneList(g.key) + body;
    carry = '';
  });
  if (carry) out += '<div class="day-head-row is-chiponly">' + carry + '</div>';
  return out;
}

function installBanner() {
  if (isAndroidApp()) return '';
  if (isStandalone() || prefs.hideInstall || ui.installBannerHidden) return '';
  /* v344: بقى سطر رفيع تحت المحتوى بدل كارت كبير فوق القايمة */
  const txt = deferredPrompt
    ? 'ثبّت التطبيق على الشاشة الرئيسية'
    : 'ثبّت التطبيق: افتح اللينك في كروم واختار «إضافة إلى الشاشة الرئيسية»';
  return '<div class="install-slim">'
    + '<span class="is-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="3"></rect><path d="M11 18h2"></path></svg></span>'
    + '<span class="is-txt">' + esc(txt) + '</span>'
    + (deferredPrompt ? '<button type="button" class="btn small primary" data-act="install">ثبّت</button>' : '')
    + '<button type="button" class="is-x" data-act="install-hide" aria-label="' + T('قفل', 'Dismiss') + '">×</button>'
    + '</div>';
}

function dueTodayItems(list) {
  const today = startOfDay(new Date());
  return list.filter(function (it) {
    const d = parseDue(it.due);
    return !!d && sameDay(startOfDay(d), today);
  });
}

function suggestionsFor(list) {
  const today = startOfDay(new Date());
  const stamp = isoDate(today);
  const dismissed = (store && store.dismissedSug) || {};
  const seen = {};
  const out = [];
  const isDueToday = function (it) {
    const d = parseDue(it.due);
    return !!d && sameDay(startOfDay(d), today);
  };
  const push = function (it, why) {
    if (!it || seen[it.id] || dismissed[it.id] === stamp) return;
    if (isDueToday(it)) return;
    seen[it.id] = true;
    out.push({ item: it, why: why });
  };
  sortItems(list.filter(function (it) { return isLate(it); })).forEach(function (it) { push(it, 'متأخر'); });
  sortItems(list.filter(function (it) {
    const d = parseDue(it.due);
    if (!d) return false;
    const diff = dayDiff(d, today);
    return diff >= 1 && diff <= 2 && (it.priority || 'normal') === 'high';
  })).forEach(function (it) { push(it, 'مهم وقريب'); });
  sortItems(list.filter(function (it) { return !parseDue(it.due) && (it.priority || 'normal') === 'high'; }))
    .forEach(function (it) { push(it, 'من غير ميعاد'); });
  return out.slice(0, 4);
}

function suggestionsHtml() {
  const list = filtered().filter(function (i) { return !i.done; });
  const sug = suggestionsFor(list);
  if (!sug.length) return '';
  let html = '<div class="section-label">اقتراحات مني<span class="count">' + sug.length + '</span></div>';
  html += '<div class="sug-box">';
  html += sug.map(function (r) {
    const it = r.item;
    return '<div class="sug-row">'
      + '<button type="button" class="mini ok" data-act="toggle" data-id="' + esc(it.id) + '" aria-label="خلص">✓</button>'
      + '<div class="sug-main" data-act="open" data-id="' + esc(it.id) + '"><div class="sug-title">' + esc(it.title) + '</div>'
      + '<div class="sug-meta">' + esc(whenText(it)) + (it.course ? ' · ' + esc(it.course) : '') + ' · ' + esc(T(r.why, EN_MAP[r.why] || r.why)) + '</div></div>'
      + '<button type="button" class="mini" data-act="sug-dismiss" data-id="' + esc(it.id) + '" aria-label="شيل الاقتراح">×</button>'
      + '</div>';
  }).join('');
  html += '</div>';
  return html;
}

/* ---------- تشجيع المذاكرة: هدف النهاردة والسلسلة ---------- */
function dailyGoal() {
  const g = store && store.meta && store.meta.goal;
  const n = parseInt(g, 10);
  return isNaN(n) ? 3 : Math.max(1, Math.min(10, n));
}
function todayDoneCount() {
  const m = doneDayMap() || {};
  return (m[isoDate(startOfDay(new Date()))] || []).length;
}
function streakDays() {
  const m = doneDayMap() || {};
  const base = startOfDay(new Date());
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const dd = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const k = isoDate(dd);
    const got = (m[k] || []).length;
    if (got) n++;
    else if (i === 0) continue; /* النهاردة لسه ما خلصش، ما بيكسرش السلسلة */
    else break;
  }
  return n;
}
function studyNudgeHtml() {
  const goal = dailyGoal();
  const done = todayDoneCount();
  const pct = Math.min(100, Math.round((done / goal) * 100));
  const streak = streakDays();
  let line;
  if (done >= goal) line = T('خلصت هدف النهاردة', 'Daily goal reached');
  else if (done) line = LANG === 'en' ? (goal - done) + ' left to reach today\'s goal' : 'فاضل ' + (goal - done) + ' على هدف النهاردة';
  else line = LANG === 'en' ? 'Today\'s goal: ' + goal + ' tasks' : 'هدف النهاردة ' + goal + ' حاجات';
  const sub = streak > 1 ? (LANG === 'en' ? streak + ' days in a row' : 'سلسلة ' + streak + ' أيام ورا بعض') : T('أول حاجة النهاردة بتبدأ السلسلة', 'The first task today starts the streak');
  return '<div class="goal-card' + (done >= goal ? ' is-done' : '') + '">'
    + '<div class="goal-row"><div class="goal-num">' + done + '<span>/' + goal + '</span></div>'
    + '<div class="goal-txt"><b>' + esc(line) + '</b><small>' + esc(sub) + '</small></div></div>'
    + '<div class="goal-bar"><i style="width:' + pct + '%"></i></div></div>';
}
/* v354: الرسمة بقت قابلة للفتح والقفل — دايرة صغيرة فيها عدد المهام،
   ولما يدوس عليها بتكبر ويظهر تحتها الأساسية واليومية. الحالة بتتحفظ. */
function mapStatsCardHtml() {
  const c = loadMapCounts();
  const rows = [
    ['عدد المهام', c.total],
    ['الأساسية', c.essential],
    ['النهاردة', c.today],
    ['خلصت من مهام النهاردة', c.todayDone + ' من ' + c.todayTotal]
  ];
  return '<div class="ms-card">' + rows.map(function (r) {
    return '<div class="ms-cell"><small>' + r[0] + '</small><b>' + r[1] + '</b></div>';
  }).join('') + '</div>';
}
function loadMapCounts() {
  const items = state.items || [];
  const total = items.length;
  const essential = items.filter(function (i) { return !i.done && (i.priority || 'normal') === 'high'; }).length;
  const today = items.filter(function (i) {
    if (i.done) return false;
    const d = parseDue(i.due);
    return !!d && sameDay(startOfDay(d), startOfDay(new Date()));
  }).length;
  /* v357: رموش الشكل = كل مهام النهاردة (اللي خلص واللي لسه)، والملوّن منها اللي خلص */
  const dueToday = items.filter(function (i) {
    const d = parseDue(i.due);
    return !!d && sameDay(startOfDay(d), startOfDay(new Date()));
  });
  const todayDone = dueToday.filter(function (i) { return i.done; }).length;
  return { total: total, essential: essential, today: today, todayTotal: dueToday.length, todayDone: todayDone };
}

/* v359: الرموش أفقية ومتمركزة على قمة الدايرة — كل رمش في نص مكانه بالظبط،
   فالمجموعة متناظرة على محور النص من ١ لحد ٥ (والرمش الواحد بيبقى شرطة أفقية في النص).
   عددها = مهام النهاردة (بحد أقصى ٥)، والملوّن = اللي خلص، وبتقصر لما العدد يزيد. */
function shapeLashes(n, done, host) {
  const box = host || document.getElementById('shLashes');
  if (!box) return;
  const N = Math.max(0, Math.min(5, n || 0));
  if (!N) { box.innerHTML = ''; return; }
  const cx = 50, cy = 57, r1 = 38.5;      /* بعيد عن حرف الدايرة بمسافة باينة */
  const gapDeg = 24;                      /* المسافة بين رمش والتاني */
  const leanDeg = 28;                     /* ميل الرمش لفوق */
  const bow = 1.8;                        /* تقويسة الرمش */
  const len = 17 - 1.5 * (N - 1);         /* الطول بينزل لما العدد يزيد */
  let out = '';
  for (let i = 0; i < N; i++) {
    const a = -90 + (i - (N - 1) / 2) * gapDeg;
    const ar = a * Math.PI / 180;
    const bx = cx + r1 * Math.cos(ar), by = cy + r1 * Math.sin(ar);
    const side = a > -89.99 ? 1 : (a < -90.01 ? -1 : 0);
    const ux = side === 0 ? 1 : side * Math.cos(leanDeg * Math.PI / 180);
    const uy = side === 0 ? 0 : -Math.sin(leanDeg * Math.PI / 180);
    const x1 = bx - ux * len / 2, y1 = by - uy * len / 2;
    const x2 = bx + ux * len / 2, y2 = by + uy * len / 2;
    const qx = (x1 + x2) / 2, qy = (y1 + y2) / 2 - bow;
    out += '<path class="sh-lash' + (i < done ? ' is-on' : '') + '" d="M ' + x1.toFixed(2) + ' ' + y1.toFixed(2)
        + ' Q ' + qx.toFixed(2) + ' ' + qy.toFixed(2) + ' ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + '"/>';
  }
  box.innerHTML = out;
}

/* v358: نفس شكل الهيدر بس بحجم كبير جوه نافذة الإحصائيات */
function shapeSvgHtml(pfx) {
  return '<svg viewBox="0 0 100 100" aria-hidden="true">'
    + '<g id="' + pfx + 'Lashes"></g>'
    + '<path class="sh-quarter" d="M 77.6 84.6 A 39 39 0 0 1 22.4 84.6"></path>'
    + '<path class="sh-quarter-fg" id="' + pfx + 'Quarter" pathLength="100" stroke-dasharray="0 100" d="M 77.6 84.6 A 39 39 0 0 1 22.4 84.6"></path>'
    + '<g class="sh-ring" transform="rotate(-90 50 57)">'
    + '<circle class="ring-bg" cx="50" cy="57" r="30"></circle>'
    + '<circle class="ring-fg" id="' + pfx + 'Ring" cx="50" cy="57" r="30"></circle>'
    + '</g>'
    + '<text class="sh-pct" id="' + pfx + 'Pct" x="50" y="64">0%</text>'
    + '</svg>';
}

function paintMapShape() {
  const c = loadMapCounts();
  const box = document.getElementById('msLashes');
  if (!box) return;
  shapeLashes(c.todayTotal, c.todayDone, box);
  const pct = c.total ? Math.round((c.total - (state.items || []).filter(function (i) { return !i.done; }).length) / c.total * 100) : 0;
  const ring = document.getElementById('msRing');
  if (ring) { ring.style.strokeDasharray = String(RING_C); ring.style.strokeDashoffset = String(RING_C * (1 - pct / 100)); }
  const t = document.getElementById('msPct');
  if (t) t.textContent = pct + '%';
  const q = document.getElementById('msQuarter');
  const qp = c.todayTotal ? Math.round((c.todayDone / c.todayTotal) * 100) : 0;
  if (q) { q.setAttribute('stroke-dasharray', qp + ' 100'); q.style.display = qp ? '' : 'none'; }
}

function renderCountRing() {
  const c = loadMapCounts();
  const tot = document.getElementById('cpTotal');
  const ess = document.getElementById('cpEssential');
  const tod = document.getElementById('cpToday');
  const q = document.getElementById('shQuarterFg');
  if (tot) tot.textContent = String(c.total);
  if (ess) ess.textContent = String(c.essential);
  if (tod) tod.textContent = String(c.today);
  shapeLashes(c.todayTotal, c.todayDone);
  if (q) {
    const p = c.todayTotal ? Math.round((c.todayDone / c.todayTotal) * 100) : 0;
    q.setAttribute('stroke-dasharray', p + ' 100');
    q.style.display = p ? '' : 'none';
  }
}

function countPopPaint() {
  const p = document.getElementById('countPop');
  const b = document.getElementById('ringCount');
  if (!p) return;
  p.hidden = !ui.countPop;
  if (b) b.classList.toggle('is-on', !!ui.countPop);
  if (ui.countPop && b) {
    const r = b.getBoundingClientRect();
    p.style.top = Math.round(r.bottom + 8) + 'px';
    p.style.right = Math.round(Math.max(10, window.innerWidth - r.right)) + 'px';
  }
}

function viewToday() {
  doneMapCache = doneDayMap();
  const open = filtered().filter(function (i) { return !i.done; });
  const today = dueTodayItems(open);
  const tKey = isoDate(startOfDay(new Date()));
  const todayDone = ((doneMapCache || {})[tKey] || []).length;
  /* v341: كارت الهدف اتشال من أول الشاشة — الدايرة فوق بقت بتقول التقدّم، والكارت في صفحة الهدف */
  let html = toolbarHtml();
  if (today.length || todayDone) {
    html += today.length
      ? '<div class="day-head-row"><div class="section-label is-tap" data-act="day-add" data-key="' + tKey + '" role="button" tabindex="0" aria-label="أضف حاجة النهاردة">النهاردة<span class="count">' + today.length + '</span></div>' + dayDoneChip(tKey) + '</div>'
      : '<div class="day-head-row is-chiponly">' + dayDoneChip(tKey) + '</div>';
    html += dayDoneList(tKey);
    html += sortItems(today).map(function (it, i) { return cardHtml(it, i); }).join('');
  }
  if (!today.length) {
    html += todayDone
      ? '<div class="idle-hint">كل اللي ميعاده النهاردة خلص. لو حبيت تشوفه اضغط «اللي خلص» فوق.</div>'
      : emptyHtml('مفيش حاجة مستحقة النهاردة', 'مفيش حاجة ميعادها النهاردة. الاقتراحات تحت لو حبيت تبدأ بحاجة.');
  }
  html += suggestionsHtml();
  /* v344: سطر التثبيت في الآخر — الشاشة الأولى للشغل بس */
  html += installBanner();
  return html;
}

function viewAll() {
  doneMapCache = doneDayMap();
  /* v543: لو فاتح يوم قديم — القايمة بتعرض يومه هو وبس، وفوقها شريط رجوع */
  if (ui.dayFocus) {
    const allF = filtered().filter(function (it) {
      const d = parseDue(it.due);
      return !!d && isoDate(startOfDay(d)) === ui.dayFocus;
    });
    const dF = parseDue(ui.dayFocus);
    let h = '<div class="day-focus-bar"><span>بتشوف <b>' + esc(fmtDay(dF)) + '</b></span>'
      + '<button type="button" class="df-x" data-act="past-clear">ارجع للنهاردة</button></div>';
    h += allF.length
      ? sortItems(allF).map(function (it, i) { return cardHtml(it, i); }).join('')
      : emptyHtml('اليوم ده فاضي', 'مفيش حاجات متسجلة فيه.');
    return h;
  }
  const list = filtered();
  const open = list.filter(function (i) { return !i.done; });
  const done = sortItems(list.filter(function (i) { return i.done; }));
  let html = toolbarHtml();
  if (!list.length) {
    html += activeFilterCount() || ui.query
      ? emptyHtml('مفيش نتايج', 'جرّب تشيل الفلتر أو تغيّر كلمة البحث.')
      : emptyHtml('لسه مفيش حاجات', 'اضغط + وابدأ ضيف اللي عليك.');
    return html;
  }
  html += groupsHtml(withDoneGroups(dayGroups(open)));
  if (done.length) {
    html += '<div class="section-label">خلصت<span class="count">' + done.length + '</span></div>' +
      done.map(function (it, i) { return cardHtml(it, i); }).join('');
  }
  return html;
}


/* ===== v145: تاب جدول الجامعة ===== */
const TT_DAYS = [
  { k: 'sat', n: 'السبت' }, { k: 'sun', n: 'الأحد' }, { k: 'mon', n: 'الاثنين' },
  { k: 'tue', n: 'الثلاثاء' }, { k: 'wed', n: 'الأربعاء' }, { k: 'thu', n: 'الخميس' }, { k: 'fri', n: 'الجمعة' }
];
/* v521: الجدول بقى في القناة الخاصة (users/{uid}/data/timetable)، مش في الكود.
   اللي بيشوفه حد غريب = جدول فاضي. */
let TT_EXTRA = [];
function ttAllExtras() {
  const hid = prefs.extraHidden || [];
  return TT_EXTRA.concat(prefs.extraClasses || []).filter(function (x) { return hid.indexOf(x.id) < 0; });
}
function ttSlotsFor(key) {
  const own = (TT_GRID[key] || []).slice();
  const ex = ttAllExtras().filter(function (x) { return x.day === key; }).map(function (x) {
    return { s: x.s, kind: x.grp ? ('إضافي · ' + x.grp) : 'حصة إضافية', from: x.from, to: x.to, p: x.p, extra: true, xid: x.id };
  });
  return own.concat(prefs.hideExtra ? [] : ex).sort(function (a, b) { return ttMinutes(a.from) - ttMinutes(b.from); });
}
let TT_GRID = {};
let TT_EVENTS = [];
function ttDayKey(d) { return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][(d || new Date()).getDay()]; }
function ttMinutes(hm) { const p = String(hm || '').split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); }
function ttNowMin() { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
function ttEventsOn(ds) {
  /* v322: «مطلوب في اليوم ده» بقى بياخد كمان أي عنصر في القايمة ميعاده اليوم ده —
     مش بس المواعيد الجاهزة، فمواعيده المحلية بتظهر في الأسبوع. */
  /* v535: توحيد صيغة الوقت — from/to ممكن يجوا ISO من عنصر في القايمة. */
  const out = TT_EVENTS.filter(function (e) { return e.d === ds; }).map(function (e) {
    return { d: e.d, kind: e.kind, s: e.s, from: hmAny(e.from), to: hmAny(e.to), p: e.p, id: e.id, all: e.all };
  });
  try {
    const seen = {};
    out.forEach(function (o) { if (o && o.s) seen[String(o.s)] = 1; });
    state.items.forEach(function (it) {
      const d = parseDue(it.due);
      if (!d || isoDate(d) !== ds) return;
      const ttl = String(it.title || '');
      if (seen[ttl]) return;
      seen[ttl] = 1;
      out.push({
        d: ds,
        kind: KINDS[it.kind] || 'مهمة',
        s: ttl,
        from: hasTime(it.due) ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '',
        to: hmAny(it.end),
        p: it.place || '',
        id: it.id,
        all: false
      });
    });
  } catch (e) {}
  return out;
}
/* v535: أول يوم امتحانات فاينل = أقرب ميعاد امتحان في تاب المراجعة.
   من اليوم ده مفيش محاضرات — الجدول بيعرض بس الحصص الإضافية والمطلوب في اليوم. */
function ttFinalsStart() {
  let best = '';
  try {
    (store.review.subjects || []).forEach(function (s) {
      const d = parseDue(s.examAt);
      if (!d) return;
      const k = isoDate(d);
      if (!best || k < best) best = k;
    });
  } catch (e) {}
  return best;
}
function ttDateForDayKey(key) {
  const idx = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(key);
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + ((idx - now.getDay() + 7) % 7));
  return d;
}
function ttCurrentIdx(slots) {
  const now = ttNowMin();
  let cur = -1;
  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    const f = ttMinutes(sl.from);
    const to = sl.to ? ttMinutes(sl.to) : (slots[i + 1] ? ttMinutes(slots[i + 1].from) : f + 90);
    if (now >= f && now < to) cur = i;
  }
  return cur;
}
function ttNextEvent() {
  const now = new Date();
  const today = isoDate(now);
  const list = TT_EVENTS.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.d < today) continue;
    if (e.d === today && e.from && ttMinutes(e.from) + 60 < ttNowMin()) continue;
    return e;
  }
  return null;
}
/* ================= v327: مواقيت الصلاة في الجدول =================
   بتتجاب لمدينته ولليوم نفسه، وبتتخزن على الجهاز، ولو النت واقف بنستخدم أقرب نسخة
   محفوظة لنفس المدينة. مفيش أي مؤقت في الخلفية. */
const PRAYER_CITIES = [
  { id: 'damietta-new', name: 'دمياط الجديدة', lat: 31.4180, lon: 31.8133 },
  { id: 'damietta', name: 'دمياط', lat: 31.4165, lon: 31.8133 },
  { id: 'cairo', name: 'القاهرة', lat: 30.0444, lon: 31.2357 },
  { id: 'alex', name: 'الإسكندرية', lat: 31.2001, lon: 29.9187 },
  { id: 'mansoura', name: 'المنصورة', lat: 31.0409, lon: 31.3785 },
  { id: 'tanta', name: 'طنطا', lat: 30.7865, lon: 31.0004 }
];
const PRAYER_KEYS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const PRAYER_NAMES = { Fajr: 'صلاة الفجر', Dhuhr: 'صلاة الظهر', Asr: 'صلاة العصر', Maghrib: 'صلاة المغرب', Isha: 'صلاة العشاء' };
function prayerCity() {
  const id = (prefs && prefs.prayerCity) || 'damietta-new';
  const hit = PRAYER_CITIES.filter(function (c) { return c.id === id; })[0];
  return hit || PRAYER_CITIES[0];
}
function prayerCacheKey(ds) { return 'matloub.prayer.' + prayerCity().id + '.' + ds; }
function prayerCached(ds) { try { return JSON.parse(localStorage.getItem(prayerCacheKey(ds)) || 'null'); } catch (e) { return null; } }
function prayerSetCache(ds, times) { try { localStorage.setItem(prayerCacheKey(ds), JSON.stringify({ at: Date.now(), times: times })); } catch (e) {} }
const prayerBusy = {};
function prayerTimes(ds) {
  const hit = prayerCached(ds);
  if (hit && hit.times) return hit.times;
  if (!prayerBusy[ds]) {
    prayerBusy[ds] = 1;
    prayerFetch(ds).then(function () { prayerBusy[ds] = 0; }, function () { prayerBusy[ds] = 0; });
  }
  return null;
}
function prayerFetch(ds) {
  const c = prayerCity();
  const parts = String(ds).split('-');
  const url = 'https://api.aladhan.com/v1/timings/' + parts[2] + '-' + parts[1] + '-' + parts[0]
    + '?latitude=' + c.lat + '&longitude=' + c.lon + '&method=5';
  return fetch(url, { cache: 'no-store' }).then(function (r) {
    if (!r.ok) throw new Error('http');
    return r.json();
  }).then(function (j) {
    const t = j && j.data && j.data.timings;
    if (!t) throw new Error('bad');
    const out = {};
    PRAYER_KEYS.forEach(function (k) { if (t[k]) out[k] = String(t[k]).slice(0, 5); });
    prayerSetCache(ds, out);
    try { render(); } catch (e) {}
    return out;
  }).catch(function () {
    /* من غير نت: أقرب نسخة محفوظة لنفس المدينة، عشان مايفضلش فاضي */
    if (!prayerCached(ds)) {
      try {
        const pfx = 'matloub.prayer.' + c.id + '.';
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.indexOf(pfx) === 0) {
            const v = JSON.parse(localStorage.getItem(k) || 'null');
            if (v && v.times) { prayerSetCache(ds, v.times); try { render(); } catch (e) {} break; }
          }
        }
      } catch (e2) {}
    }
    return null;
  });
}
/* v366: يوم فيه أكتر من صلاتين بين أول وآخر محاضرة — بنعرضهم في سطر واحد جنب بعض
   بدل ما كل واحدة تاخد خط لوحدها وتاكل مساحة. صلاتين أو أقل زي ما هما. */
function ttPrayerRowHtml(list) {
  /* v368: زي الخط القديم — خط منقّط من الطرفين، وبين كل صلاة والتانية سهم بنفس الخط. */
  const arrow = '<span class="tt-prayer-arrow" aria-hidden="true"></span>';
  const items = list.map(function (p) {
    const hh = Math.floor(p.m / 60), mm = p.m % 60;
    const nm = String(PRAYER_NAMES[p.k] || p.k).replace(/^صلاة\s*/, '');
    return '<span class="tt-prayer-t">' + esc(nm) + ' ' + pad(hh) + ':' + pad(mm) + '</span>';
  });
  return '<div class="tt-prayer-row">' + items.join(arrow) + '</div>';
}
function ttDividerHtml(k, minutes) {
  const hh = Math.floor(minutes / 60), mm = minutes % 60;
  return '<div class="tt-prayer"><span class="tt-prayer-l"></span>'
    + '<span class="tt-prayer-t">' + esc(PRAYER_NAMES[k] || k) + ' · ' + pad(hh) + ':' + pad(mm) + '</span>'
    + '<span class="tt-prayer-l"></span></div>';
}

function viewTimetable() {
  const todayK = ttDayKey(new Date());
  const sel = ui.ttDay || todayK;
  const extraAll = ttAllExtras();
  const extraList = extraAll.filter(function (x) { return x.day === sel; }).map(function (x) {
    return { s: x.s, kind: x.grp ? ('إضافي · ' + x.grp) : 'حصة إضافية', from: x.from, to: x.to, p: x.p, extra: true, xid: x.id };
  });
  const allSlots = (TT_GRID[sel] || []).concat(extraList).sort(function (a, b) { return ttMinutes(a.from) - ttMinutes(b.from); });
  const hasExtra = allSlots.some(function (x) { return !!x.extra; });
  const hideExtra = !!prefs.hideExtra;
  let slots = hideExtra ? allSlots.filter(function (x) { return !x.extra; }) : allSlots;
  const dayDate = ttDateForDayKey(sel);
  const ds = isoDate(dayDate);
  /* v535: من أول امتحان فاينل مفيش محاضرات — مانعرضش «محاضرة Circuits 12:30» يوم امتحان Circuits. */
  const finalsStart = ttFinalsStart();
  const classesOver = !!(finalsStart && ds >= finalsStart);
  if (classesOver) slots = slots.filter(function (x) { return !!x.extra; });
  const curIdx = sel === todayK ? ttCurrentIdx(slots) : -1;
  const evs = ttEventsOn(ds);
  const chips = TT_DAYS.map(function (d) {
    return '<button type="button" class="tt-chip' + (d.k === sel ? ' is-on' : '') + (d.k === todayK ? ' is-today' : '') + '" data-act="tt-day" data-day="' + d.k + '">' + d.n + '</button>';
  }).join('');
  const ptimes = prayerTimes(ds);
  const prayers = [];
  if (ptimes && slots.length) {
    const firstM = ttMinutes(slots[0].from);
    const lastSl = slots[slots.length - 1];
    const lastM = ttMinutes(lastSl.to || lastSl.from) + 45;
    PRAYER_KEYS.forEach(function (k) {
      const m = ttMinutes(ptimes[k]);
      if (!isFinite(m) || !ptimes[k]) return;
      if (m > firstM && m < lastM) prayers.push({ k: k, m: m });
    });
    prayers.sort(function (a, b) { return a.m - b.m; });
  }
  const cardArr = slots.map(function (sl, i) {
    const isNow = i === curIdx;
    const ev = evs.filter(function (e) { return e.from && ttMinutes(e.from) === ttMinutes(sl.from); })[0];
    /* v362: الحصة اللي شغالة دلوقتي — شريط تقدّم والوقت الباقي ووقت الخلاص */
    let nowBar = '', nS0 = 0, nE0 = 0;
    if (isNow) {
      const nw = ttNowMin();
      nS0 = ttMinutes(sl.from);
      nE0 = sl.to ? ttMinutes(sl.to) : (slots[i + 1] ? ttMinutes(slots[i + 1].from) : nS0 + 90);
      const span = Math.max(1, nE0 - nS0);
      const pc = Math.max(0, Math.min(100, Math.round((nw - nS0) * 100 / span)));
      nowBar = '<div class="tt-now-bar"><i id="ttNowBarFill" style="width:' + pc + '%"></i></div>'
        + '<div class="tt-now-meta"><span id="ttNowLeft">' + esc(ttElapsedText(nw - nS0)) + '</span>'
        + '<span id="ttNowRemain">' + esc(ttLeftText(nE0 - nw)) + '</span>'
        + (sl.to ? '<span>لحد ' + esc(sl.to) + '</span>' : '') + '</div>';
    }
    return '<div class="tt-slot' + (isNow ? ' is-now' : '') + (sl.extra ? ' is-extra' : '') + '"' + (isNow ? ' id="ttNowCard" data-s0="' + nS0 + '" data-e0="' + nE0 + '"' : '') + (sl.xid ? ' data-xid="' + esc(sl.xid) + '"' : '') + '>'
      + '<div class="tt-time"><b>' + esc(sl.from) + '</b>' + (sl.to ? '<i>' + esc(sl.to) + '</i>' : '') + '</div>'
      + '<div class="tt-main"><div class="tt-subj">' + esc(sl.s) + (isNow ? ' <span class="tt-now-tag">دلوقتي</span>' : '') + (sl.extra ? ' <span class="tt-extra-tag">مجموعة تانية</span>' : '') + '</div>'
      + '<div class="tt-meta">' + esc(sl.kind) + ' · ' + esc(sl.p || 'المكان مش معروف') + '</div>'
      + nowBar
      + (ev ? '<div class="tt-ev-inline">' + esc(ev.kind) + ': ' + esc(ev.s) + '</div>' : '')
      + '</div>' + (sl.xid ? '<button type="button" class="tt-x" data-act="extra-del" data-id="' + esc(sl.xid) + '" aria-label="امسح">×</button>' : '') + '</div>';
  });
  let cards = '';
  if (!slots.length) {
    cards = '<div class="tt-slot is-gap"><div class="tt-main"><div class="tt-subj">مفيش محاضرات في اليوم ده</div><div class="tt-meta">يوم فاضي.</div></div></div>';
  } else {
    /* v369: كل صلاة في مكانها الزمني — الفجوة اللي بين المحاضرتين اللي حوالينها،
       عشان يشوف الوقت جاي قبل المحاضرة ولا بعدها. الجنب-لبعض بس لو أكتر من صلاتين
       وقعوا في نفس الفجوة. */
    let di = 0;
    const emitGap = function (bucket) {
      if (!bucket.length) return;
      if (bucket.length > 2) { cards += ttPrayerRowHtml(bucket); return; }
      bucket.forEach(function (p) { cards += ttDividerHtml(p.k, p.m); });
    };
    for (let ci = 0; ci < cardArr.length; ci++) {
      const startM = ttMinutes(slots[ci].from);
      const bucket = [];
      while (di < prayers.length && prayers[di].m <= startM) { bucket.push(prayers[di]); di++; }
      emitGap(bucket);
      cards += cardArr[ci];
    }
    emitGap(prayers.slice(di));
  }
  const evHtml = evs.length ? evs.map(function (e) {
    return '<div class="tt-ev"><b>' + esc(e.kind) + '</b><span>' + esc(e.s) + '</span><small>' + (e.all ? esc('طول اليوم') : ('<span class="tt-range" dir="ltr">' + esc(e.from + (e.to ? ' – ' + e.to : '')) + '</span>' + (e.p ? ' · ' + esc(e.p) : ''))) + '</small></div>';
  }).join('') : '';
  const nxt = ttNextEvent();
  if (curIdx >= 0) { try { ttNowTickStart(); } catch (eTN) {} }
  return '<div class="tt-wrap">'
    + '<div class="tt-head"><div class="tt-title">جدول الجامعة</div><div class="tt-sub">' + esc(fmtDay(dayDate)) + '</div></div>'
    + '<div class="tt-chips">' + chips + '</div>'
    + '<div class="tt-extra-bar' + (hasExtra ? '' : ' is-solo') + '">'
    + (hasExtra ? '<button type="button" class="tt-switch' + (hideExtra ? '' : ' is-on') + '" data-act="tt-extra" role="switch" aria-checked="' + (hideExtra ? 'false' : 'true') + '"><span class="sw' + (hideExtra ? '' : ' is-on') + '"><i></i></span><span class="tt-switch-label">الحصص الإضافية</span><span class="tt-switch-n">' + extraList.length + '</span></button>' : '')
    + '<button type="button" class="tt-add-btn" data-act="extra-add-open">+ حصة إضافية</button>'
    + '</div>'
    + ((prefs.extraHidden && prefs.extraHidden.length) ? '<button type="button" class="tt-extra-toggle" data-act="extra-restore">رجّع الحصص المحذوفة</button>' : '')
    + (classesOver ? '<div class="tt-over">المحاضرات وقفت — فترة الامتحانات</div>' : '')
    + '<div class="tt-list">' + cards + '</div>'
    + (evHtml ? '<div class="tt-ev-box"><div class="tt-ev-head">مطلوب في اليوم ده</div>' + evHtml + '</div>' : '')
    + (nxt ? '<div class="tt-next"><span>الجاي:</span><b>' + esc(nxt.kind) + '</b> ' + esc(nxt.s) + ' <small>' + esc(fmtDay(new Date(nxt.d + 'T00:00:00'))) + (nxt.from ? ' · ' + esc(nxt.from) : '') + '</small></div>' : '')
    + '</div>';
}
/* v459: «مضي قد إيه» بدل «فاضل» — البار بيوضّح الباقي، والرقم يقول اللي عدّى */
function ttElapsedText(mins) {
  const m = Math.max(0, Math.round(mins));
  if (m <= 0) return 'لسه بادئة';
  if (m === 1) return 'مضي دقيقة';
  if (m === 2) return 'مضي دقيقتين';
  if (m <= 10) return 'مضي ' + m + ' دقايق';
  return 'مضي ' + m + ' دقيقة';
}
/* v362: نص الوقت الباقي في الحصة اللي شغالة */
function ttLeftText(mins) {
  const m = Math.max(0, Math.round(mins));
  if (m <= 0) return 'خلصت';
  if (m === 1) return 'فاضل دقيقة';
  if (m === 2) return 'فاضل دقيقتين';
  if (m <= 10) return 'فاضل ' + m + ' دقايق';
  return 'فاضل ' + m + ' دقيقة';
}
/* الشريط بيتحدّث كل نص دقيقة من غير ما الصفحة كلها تترسم، وبيقف لوحده
   أول ما كارت الحصة يختفي (غيّر يوم أو تاب) */
function ttNowTickStart() {
  if (window.__ttNowTick) return;
  window.__ttNowTick = setInterval(function () {
    const card = document.getElementById('ttNowCard');
    const fill = document.getElementById('ttNowBarFill');
    const left = document.getElementById('ttNowLeft');
    if (!card || !fill || !left) {
      clearInterval(window.__ttNowTick); window.__ttNowTick = null; return;
    }
    const s0 = Number(card.getAttribute('data-s0'));
    const e0 = Number(card.getAttribute('data-e0'));
    if (!isFinite(s0) || !isFinite(e0) || !e0) return;
    const nw = ttNowMin();
    const span = Math.max(1, e0 - s0);
    fill.style.width = Math.max(0, Math.min(100, Math.round((nw - s0) * 100 / span))) + '%';
    left.textContent = ttElapsedText(nw - s0);
    const rem = document.getElementById('ttNowRemain');
    if (rem) rem.textContent = ttLeftText(e0 - nw);
  }, 30000);
}
function ttScrollToNow() {
  const on = document.querySelector('.tt-chip.is-on');
  if (on) { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {} }
  const c = document.getElementById('ttNowCard');
  if (!c) return;
  try { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
}
/* منبهات الحصص: فاضل ساعة/نص ساعة/10 دقايق، وبعدين بدء الحصة (منبّه) */
function classReminders(days) {
  const out = [];
  const now = new Date();
  const horizon = addDays(now, days || 7);
  for (let i = 0; i < (days || 7); i++) {
    const d = addDays(startOfDay(now), i);
    const key = ttDayKey(d);
    const slots = ttSlotsFor(key);
    if (!slots.length) continue;
    const ds = isoDate(d);
    const evs = ttEventsOn(ds);
    slots.forEach(function (sl, idx) {
      const at0 = atHM(d, sl.from);
      const place = sl.p ? ' · ' + sl.p : '';
      const ev = evs.filter(function (e) { return e.from && ttMinutes(e.from) === ttMinutes(sl.from); })[0];
      const warn = ev ? ' — خلي بالك، هنا ' + ev.kind : (evs.length ? ' — خلي بالك، النهاردة فيه ' + evs[0].kind : '');
      [[60, 'فاضل ساعة على'], [30, 'فاضل نص ساعة على'], [10, 'اطلع دلوقتي —']].forEach(function (pp) {
        const at = new Date(at0.getTime() - pp[0] * 60000);
        if (at > now && at < horizon) out.push({ at: at.getTime(), title: pp[1] + ' ' + sl.s, body: sl.kind + place + warn, key: 'tt|' + ds + '|' + idx + '|' + pp[0], route: 'tab:timetable' });
      });
      if (at0 > now && at0 < horizon) out.push({ at: at0.getTime(), title: 'بدأت ' + sl.s, body: sl.kind + place + warn, key: 'tt|' + ds + '|' + idx + '|0', alarm: true, route: 'tab:timetable' });
    });
  }
  return out;
}

/* ================= v399: نظام الدرجات (لائحة حورس — نظام الساعات المعتمدة) ================= */
const GRADE_TYPES = ['sheet', 'quiz', 'mid', 'practical', 'project', 'final'];
const GRADE_TYPE_LABEL = { sheet: 'شيتات', quiz: 'كويزات', mid: 'ميدتيرم', practical: 'امتحان عملي', project: 'مشروع', final: 'فاينل' };
const CW_TYPES = ['sheet', 'quiz', 'mid', 'practical', 'project'];
/* v509: اسم المكوّن ممكن يتغيّر لكل مادة — كشف الدكتور بيسمّي البنود باسم تاني
   (نشاط / أعمال السنة / شفوي) والأرقام هي هي. الاسم الافتراضي بيفضل لو مفيش تخصيص. */
function gradeLabelOf(g, t) {
  try { if (g && g.labels && g.labels[t]) return String(g.labels[t]); } catch (e) {}
  return GRADE_TYPE_LABEL[t] || t;
}
const CW_MAX = 50;     /* أعمال السنة من 50 */
const FINAL_MAX = 50;  /* الفاينل من 50 */
/* v518: الميدتيرم درجته الخام من 20، لكن مساهمته في المجموع بتتقفل عند 12 (كلامه). */
const DEFAULT_WEIGHTS = { sheet: 10, quiz: 10, mid: 12, practical: 10, project: 0, final: FINAL_MAX };
const MID_RAW_MAX = 20;   /* الدرجة الخام للميدتيرم من 20 */
const MID_CAP = 12;       /* أقصى مساهمة للميدتيرم في المجموع */
const DEFAULT_SCALE = [
  { l: 'A+', min: 96, pts: 4.0 }, { l: 'A', min: 92, pts: 3.7 }, { l: 'A-', min: 88, pts: 3.4 },
  { l: 'B+', min: 84, pts: 3.2 }, { l: 'B', min: 80, pts: 3.0 }, { l: 'B-', min: 76, pts: 2.8 },
  { l: 'C+', min: 72, pts: 2.6 }, { l: 'C', min: 68, pts: 2.4 }, { l: 'C-', min: 64, pts: 2.2 },
  { l: 'D+', min: 60, pts: 2.0 }, { l: 'D', min: 55, pts: 1.5 }, { l: 'D-', min: 50, pts: 1.0 },
  { l: 'F', min: 0, pts: 0 }
];
function gradeScale() {
  if (!store) return DEFAULT_SCALE.slice();
  if (!Array.isArray(store.gradeScale) || !store.gradeScale.length) return DEFAULT_SCALE.slice();
  return store.gradeScale;
}
function gradeFor(pct) {
  const sc = gradeScale().slice().sort(function (a, b) { return b.min - a.min; });
  for (let i = 0; i < sc.length; i++) if (pct >= sc[i].min) return sc[i];
  return sc[sc.length - 1];
}
function gradesStore() {
  if (!store) return {};
  if (!store.grades || typeof store.grades !== 'object') store.grades = {};
  return store.grades;
}
function gradeOf(subjId) {
  const all = gradesStore();
  let g = all[subjId];
  if (!g || typeof g !== 'object') g = all[subjId] = {};
  if (!g.weights) g.weights = Object.assign({}, DEFAULT_WEIGHTS);
  GRADE_TYPES.forEach(function (t) { if (typeof g.weights[t] !== 'number') g.weights[t] = DEFAULT_WEIGHTS[t] || 0; });
  /* v518: أي مادة اتسجل فيها وزن الميدتيرم 20 (الافتراضي القديم) بيتحول لـ12 مرة واحدة. */
  if (!g.midCap12) { if (Number(g.weights.mid) === 20) g.weights.mid = MID_CAP; g.midCap12 = true; }
  if (!g.sheets || typeof g.sheets !== 'object') g.sheets = { count: 0, done: [] };
  if (!Array.isArray(g.sheets.done)) g.sheets.done = [];
  if (!Array.isArray(g.quizzes)) g.quizzes = [];
  if (!g.marks || typeof g.marks !== 'object') g.marks = {};
  if (g.quizMode !== 'best') g.quizMode = 'all';
  /* ترحيل من الشكل القديم (items) لو موجود */
  if (Array.isArray(g.items) && g.items.length) {
    g.items.forEach(function (it) {
      if (!it) return;
      if (it.type === 'sheet') { g.sheets.count = (g.sheets.count || 0) + 1; g.sheets.done.push(Number(it.score) >= Number(it.max) * 0.5); }
      else if (it.type === 'quiz') g.quizzes.push({ id: it.id || ('q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4)), title: it.title || '', score: Number(it.score) || 0, max: Number(it.max) || 0 });
      else g.marks[it.type] = { score: Number(it.score) || 0, max: Number(it.max) || 0 };
    });
    delete g.items;
  }
  return g;
}
function gradeComponents(subjId) {
  const g = gradeOf(subjId);
  const w = g.weights;
  const rows = [];
  const r1 = function (v) { return Math.round(v * 10) / 10; };
  /* الشيتات: الوزن بيتوزع على عدد الشيتات، والمتسلّم بياخد نصيبه */
  (function () {
    const n = Math.max(0, parseInt(g.sheets.count, 10) || 0);
    const done = (g.sheets.done || []).filter(Boolean).length;
    const max = Number(w.sheet) || 0;
    const got = n ? (max / n) * Math.min(n, done) : 0;
    rows.push({ k: 'sheet', label: gradeLabelOf(g, 'sheet'), got: got, max: max, has: done > 0,
      raw: done, rawMax: n,
      extra: n ? (done + ' من ' + n) : 'لسه' });
  })();
  /* الكويزات: الدرجة الخام بتتجمع وتتقسم على مجموع الخام وتتضرب في وزن المكوّن */
  (function () {
    const max = Number(w.quiz) || 0;
    const list = g.quizzes.filter(function (q) { return Number(q.max) > 0; });
    let earned = 0, avail = 0, got = 0;
    if (list.length) {
      if (g.quizMode === 'best') {
        const groups = {};
        list.forEach(function (q) {
          const key = normTitle(q.title || 'كويز');
          const sc = Number(q.score) || 0, mx = Number(q.max) || 0;
          const cur = groups[key];
          if (!cur || (sc / mx) > (cur.sc / cur.mx)) groups[key] = { sc: sc, mx: mx };
        });
        Object.keys(groups).forEach(function (k) { earned += groups[k].sc; avail += groups[k].mx; });
      } else {
        list.forEach(function (q) { earned += Number(q.score) || 0; avail += Number(q.max) || 0; });
      }
      got = avail ? max * Math.min(1, earned / avail) : 0;
    }
    /* v563: no-max quiz keeps its number instead of reading "not yet" */
    /* v564: ممنوع نجمع أرقام من غير حد أقصى — بتتعرض كقيم مصدر باسمها */
    const noMaxQ = g.quizzes.filter(function (q) { return !(Number(q.max) > 0) && q.score !== '' && q.score != null; });
    const onlyNoMax = !list.length && noMaxQ.length > 0;
    const srcTxt = noMaxQ.map(function (q) { return (q.title || 'بند') + ' ' + q.score; }).join(' · ');
    rows.push({ k: 'quiz', label: gradeLabelOf(g, 'quiz'), got: got, max: max, has: list.length > 0,
      noMax: onlyNoMax, raw: 0, rawMax: avail, disp: onlyNoMax ? (noMaxQ.length === 1 ? String(noMaxQ[0].score) : '—') : null, src: onlyNoMax ? srcTxt : '',
      extra: list.length
        ? (r1(earned) + ' من ' + r1(avail) + (r1(avail) !== max ? ' = ' + r1(got) + ' من ' + max : '') + (g.quizMode === 'best' ? ' · أعلى درجة' : ''))
        : (onlyNoMax ? (srcTxt + ' — كل بند لوحده، ومفيش حد أقصى مكتوب') : 'لسه') });
  })();
  ['mid', 'practical', 'project', 'final'].forEach(function (t) {
    const max = Number(w[t]) || 0;
    const m = g.marks[t] || {};
    let rawMax = Number(m.max) || 0;
    const raw = Number(m.score) || 0;
    /* v514: الميدتيرم حدّه الأقصى 20 في كل المواد — ده قاله بنفسه، فمش تخمين.
       لو الدرجة متسجلة من غير حد، بنحسبها على 20 وبنقول إن الحد ثابت. */
    let assumedMax = false;
    /* v563: لو الدرجة متسجلة بعلم إن الحد مش معروف (noMax) مانفترضش 20 */
    if (t === 'mid' && rawMax <= 0 && raw > 0 && !m.noMax) { rawMax = MID_RAW_MAX; assumedMax = true; }
    /* v510: درجة مكتوبة في الكشف من غير حد أقصى — بنعرض الرقم زي ما هو،
       ومبنخترعش مقام ولا نسبة. الحساب بيقف عند البند ده لحد ما الحد يتكتب. */
    const noMax = !assumedMax && (!!(m.noMax) || (rawMax <= 0 && raw > 0));
    const has = rawMax > 0;
    const got = has ? max * Math.min(1, raw / rawMax) : 0;
    let extra = 'لسه';
    if (noMax) extra = 'الحد الأقصى مش مكتوب في الكشف';
    else if (assumedMax) extra = raw + ' من 20' + (max && max !== MID_RAW_MAX ? ' = ' + r1(got) + ' من ' + max : '') + ' · الحد ثابت في كل المواد';
    else if (has) {
      extra = raw + ' من ' + rawMax;
      if (rawMax !== max) extra += ' = ' + r1(got) + ' من ' + max + (t === 'mid' ? ' · تحويل تقريبي' : '');
    }
    rows.push({ k: t, label: gradeLabelOf(g, t), got: got, max: max, has: has, noMax: noMax, assumedMax: assumedMax, raw: raw, rawMax: rawMax, extra: extra });
  });
  return rows;
}
function subjGrade(subjId) {
  const g = gradeOf(subjId);
  const rows = gradeComponents(subjId);
  let cwGot = 0, cwWeight = 0, cwEntered = 0, cwAny = false, cwMissing = false;
  let fGot = 0, fWeight = 0, fHas = false;
  rows.forEach(function (r) {
    if (r.k === 'final') { fWeight = r.max; fGot = r.got; fHas = r.has; return; }
    cwWeight += r.max;
    if (r.noMax) { cwMissing = true; cwAny = true; return; }
    cwGot += r.got;
    if (r.has) { cwEntered += r.max; cwAny = true; }
  });
  /* v518: مساهمة الميدتيرم بتتقفل عند 12، فمجموع أوزان أعمال السنة ممكن يبقى أقل من 50.
     التكبير التناسبي القديم كان بيخلي الميدتيرم يساهم بأكتر من 12، فبنحسب المسجّل زي ما هو
     وبنقول كام نقطة من الـ50 مش مسجّلة. */
  const cwGap = Math.max(0, CW_MAX - cwWeight);
  const cwScore = (cwWeight && !cwMissing) ? (cwWeight <= CW_MAX ? cwGot : (cwGot / cwWeight) * CW_MAX) : null;
  const fScore = fWeight ? (fGot / fWeight) * FINAL_MAX : null;
  const total = (cwScore || 0) + (fHas ? (fScore || 0) : 0);
  const activeMax = (cwAny ? (cwWeight || CW_MAX) : 0) + (fHas ? FINAL_MAX : 0);
  const activeTotal = (cwAny ? (cwScore || 0) : 0) + (fHas ? (fScore || 0) : 0);
  const out = {
    weights: g.weights, rows: rows,
    cwScore: cwScore, cwWeight: cwWeight, cwEntered: cwEntered, cwAny: cwAny, cwMissing: cwMissing, cwGap: cwGap,
    fScore: fScore, fWeight: fWeight, fHas: fHas,
    contrib: cwGot, totalWeight: cwWeight + fWeight, enteredWeight: cwEntered + (fHas ? fWeight : 0),
    total: total,
    coursePct: (cwAny || fHas) ? total : null,
    soFarPct: activeMax ? (activeTotal / activeMax) * 100 : null
  };
  out.grade = out.coursePct == null ? null : gradeFor(out.coursePct);
  out.gradeActive = out.soFarPct == null ? null : gradeFor(out.soFarPct);
  return out;
}
/* v509: قبل ما الفاينل يتسجل، مفيش «مجموع من 100» ولا تقدير نهائي —
   بنعرض أعمال السنة اللي اتسجلت فعلًا (من 50) والتقدير المتاح لحد دلوقتي.
   قبل كده كانت المادة اللي لسه فاينلها ما جاش بتطلع F وبتتحسب في المعدل. */
function gradeCwComplete(st) {
  return !st.cwMissing && Number(st.cwEntered || 0) >= Number(st.cwWeight || 0) && Number(st.cwWeight || 0) > 0;
}
function gradeHeadline(st) {
  const hasF = !!st.fHas;
  /* v510: المجموع مابيتحسبش غير لما كل بنود أعمال السنة تكون مسجلة وبمقام معروف */
  const complete = gradeCwComplete(st);
  const num = hasF ? fmtPct(st.coursePct) : (complete ? String(Math.round((st.cwScore || 0) * 10) / 10) : '—');
  const totMax = Math.round((Number(st.cwWeight) || 0) + (Number(st.fWeight) || 0));
  const sub = hasF ? ('من ' + (totMax || 100)) : ('أعمال السنة من ' + (Math.round(Number(st.cwWeight) || 0) || 50));
  const chip = hasF ? st.grade : (complete ? st.gradeActive : null);
  const note = hasF
    ? (st.gradeActive ? 'المتاح لحد دلوقتي ' + fmtPct(st.soFarPct) + ' (' + st.gradeActive.l + ')' : 'لسه مفيش درجات')
    : (st.cwMissing ? 'فيه بند مسجل من غير حد أقصى — المجموع مش محسوب'
      : (complete ? 'تقدير مبدئي · ' + fmtPct(st.soFarPct) + ' من المسجّل لحد دلوقتي'
        : (st.cwAny ? 'ناقص بنود لسه — المجموع مش كامل' : 'لسه مفيش درجات')));
  return { num: num, sub: sub, chip: chip, note: note };
}
function needInFinal(subjId, targetPct) {
  const st = subjGrade(subjId);
  if (!st.fWeight) return null;
  const cw = st.cwScore || 0;
  const needMark = targetPct - cw;
  const pct = (needMark / FINAL_MAX) * 100;
  return {
    need: Math.round(Math.max(0, needMark) * 10) / 10,
    needMark: Math.round(needMark * 10) / 10,
    needPct: Math.round(pct * 10) / 10,
    impossible: needMark > FINAL_MAX,
    already: needMark <= 0,
    examRule: targetPct >= 50 ? 30 : 0,
    cw: cw
  };
}
function isoTxt(v) { return '<span dir="ltr">' + esc(String(v == null ? '' : v)) + '</span>'; }
function grValTxt(r) {
  if (r && r.disp != null) return String(r.disp);
  if (r && r.noMax) return String(Math.round((Number(r.raw) || 0) * 10) / 10);
  return r.has ? (Math.round(r.got * 10) / 10) : '—';
}
function gcAccHtml(r) {
  return '<button type="button" class="gc-acc' + (r.has ? '' : ' is-empty') + '" data-act="gr-open" data-k="' + r.k + '">'
    + '<span class="gc-l">' + esc(r.label) + '<small>' + esc(r.extra) + '</small></span>'
    + '<span class="gc-v" dir="ltr"><b>' + grValTxt(r) + '</b>' + (r.noMax ? '<span class="gc-nomax"> من غير حد</span>' : '<span>/' + r.max + '</span>') + '</span>'
    + '<svg class="gc-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    + '</button>';
}
function grChipsHtml(id) {
  const g = gradeOf(id);
  const n = Math.max(0, parseInt(g.sheets.count, 10) || 0);
  if (!n) return '<div class="mg-empty-line">حدد عدد الشيتات الأول.</div>';
  return '<div class="sh-grid">' + Array.from({ length: n }).map(function (_, i) {
    const on = !!(g.sheets.done || [])[i];
    return '<button type="button" class="sh-chip' + (on ? ' is-on' : '') + '" data-act="gr-sheet-toggle" data-i="' + i + '">شيت ' + (i + 1) + (on ? ' ✓' : '') + '</button>';
  }).join('') + '</div>';
}
function grBodyHtml(id, k) {
  const g = gradeOf(id);
  if (k === 'sheet') {
    const n = Math.max(0, parseInt(g.sheets.count, 10) || 0);
    return '<div class="gr-line"><span>عدد الشيتات</span><input id="grSheetCount" type="number" min="0" max="30" value="' + n + '" data-act="gr-sheet-count"></div>'
      + grChipsHtml(id)
      + '<div class="gr-hint">كل شيت بتعلّمه ✓ بياخد نصيبه من الوزن، واللي ما اتسلّمش نصيبه بيروح.</div>'
      + grLinksHtml(id, 'sheet');
  }
  if (k === 'quiz') {
    return '<div class="gr-mode"><button type="button" data-act="gr-quizmode" data-v="best" class="' + (g.quizMode === 'best' ? 'is-on' : '') + '">أعلى درجة تحل محل التانية</button>'
      + '<button type="button" data-act="gr-quizmode" data-v="all" class="' + (g.quizMode !== 'best' ? 'is-on' : '') + '">كل كويز بدرجته</button></div>'
      + '<div class="gr-hint">«أعلى درجة» بتجمع الكويزات اللي بنفس الاسم وتاخد الأعلى.</div>'
      + '<div id="grQuizList">' + (g.quizzes.length ? g.quizzes.map(function (q) {
          return '<div class="gi-row" data-qrow="' + esc(q.id) + '">' + giQuizRowHtml(q) + '</div>';
        }).join('') : '<div class="mg-empty-line">مفيش كويزات.</div>') + '</div>'
      + '<button type="button" class="gr-addbtn wide" data-act="gr-quiz-add">+ كويز</button>'
      + grLinksHtml(id, 'quiz');
  }
  const m = g.marks[k] || {};
  return '<div class="gi-row"><input class="gi-in" type="number" placeholder="الدرجة" value="' + (m.score === undefined || m.score === null ? '' : m.score) + '" data-mk="' + k + '" data-mk-field="score">'
    + '<span class="gi-sl">/</span>'
    + '<input class="gi-in" type="number" placeholder="' + (k === 'final' ? '50' : 'من') + '" value="' + (m.max === undefined || m.max === null ? '' : m.max) + '" data-mk="' + k + '" data-mk-field="max"></div>'
    + '<div class="gr-hint">' + (k === 'final' ? 'درجة الفاينل من كام (مثلاً 50 أو 60).' : 'الدرجة اللي جبتها، ومن كام.') + '</div>';
}
function gradeColor(l) {
  const s = String(l || '').charAt(0).toUpperCase();
  if (s === 'A') return '#1f7a4d';
  if (s === 'B') return '#2b6cb0';
  if (s === 'C') return '#b7791f';
  if (s === 'D') return '#c05621';
  return '#c53030';
}
function gradeSideHtml(id) {
  const e = subjById(id); if (!e) return '';
  const st = subjGrade(id);
  const gr = st.gradeActive;
  const f = function (v) { return (v == null) ? '—' : (Math.round(v * 10) / 10); };
  const l1 = 'أعمال السنة ' + (st.cwAny ? f(st.cwScore) : '—') + ' من ' + CW_MAX;
  const l2 = st.fHas ? ('الفاينل ' + f(st.fScore) + ' من ' + FINAL_MAX) : 'الفاينل لسه';
  return '<span class="gr-chip big" dir="ltr" style="--sc:' + (gr ? gradeColor(gr.l) : '#b3a79c') + '">' + (gr ? esc(gr.l) : '—') + '</span>'
    + '<small>' + (gr ? gr.pts.toFixed(2) + ' نقطة' : 'لسه مفيش درجات') + '</small>'
    + '<small>' + l1 + '</small>'
    + '<small>' + l2 + '</small>';
}
function gradeBasisHtml(id) {
  const st = subjGrade(id);
  if (st.soFarPct == null) return 'لسه مفيش مكوّن فيه درجة، فمفيش نسبة تتحسب.';
  return 'النسبة دي على المتاح لحد دلوقتي. المجموع = أعمال السنة (من 50) + الفاينل (من 50): '
    + (st.grade ? isoTxt(fmtPct(st.coursePct) + ' (' + st.grade.l + ')') : isoTxt(fmtPct(st.coursePct))) + ' على أساس إن الفاينل صفر.';
}
function needParts(id, target) {
  const tRow = gradeScale().filter(function (x) { return x.l === target; })[0] || gradeScale()[0];
  const st = subjGrade(id);
  const nd = needInFinal(id, tRow.min);
  if (!nd || !st.fWeight) {
    return { v: '—', note: 'وزن الفاينل صفر، فمفيش حاجة محتاجها فيه. ظبطه من «الأوزان».', extra: '', nd: null, tRow: tRow };
  }
  const cw = Math.round((st.cwScore || 0) * 10) / 10;
  const cwMax = Math.round(Number(st.cwWeight) || 50);
  let v, note;
  if (nd.already) {
    v = 'خلاص جبته';
    note = 'معاك في أعمال السنة ' + cw + ' من ' + cwMax + '، وده كفاية لـ' + tRow.min + '%. الفاينل مش لازم يزوّد.';
  } else if (nd.impossible) {
    v = 'مش ممكن';
    note = 'محتاج ' + nd.needMark + ' من 50 في الفاينل، وده أكتر من الدرجة الكاملة — يعني ' + tRow.min + '% مش في المتناول بالفاينل لوحده.';
  } else {
    v = nd.needMark + ' من 50';
    note = 'معاك في أعمال السنة ' + cw + ' من ' + cwMax + '. عشان توصل ' + tRow.min + '% محتاج ' + nd.needMark + ' من 50 في الفاينل (يعني ' + nd.needPct + '% من الفاينل).';
  }
  const extra = tRow.min >= 50 ? 'وكمان لازم تجيب 30% على الأقل في التحريري عشان تنجح في المادة.' : '';
  return { v: v, note: note, extra: extra, nd: nd, tRow: tRow };
}
function whatIfParts(id, pct) {
  const st = subjGrade(id);
  const cw = st.cwScore || 0;
  const out = {
    wF: st.fWeight, cw: cw,
    fullPct: cw + FINAL_MAX,
    fullGrade: gradeFor(cw + FINAL_MAX),
    expPct: null, expGrade: null, exp: null, expMark: null
  };
  if (pct != null && pct !== '' && isFinite(pct) && st.fWeight) {
    const v = Math.max(0, Math.min(100, Number(pct)));
    const mark = (v / 100) * FINAL_MAX;
    out.exp = v;
    out.expMark = Math.round(mark * 10) / 10;
    out.expPct = cw + mark;
    out.expGrade = gradeFor(out.expPct);
  }
  return out;
}
function grGradeChip(gr) {
  if (!gr) return '—';
  return '<b class="gr-g" dir="ltr" style="background:' + gradeColor(gr.l) + '">' + esc(gr.l) + '</b>';
}
function grTotalTxt(v) { return (Math.round(v * 10) / 10) + ' من 100'; }
function whatIfHtml(id) {
  const g = gradeOf(id);
  const w = whatIfParts(id, g.whatIf);
  if (!w.wF) return '';
  const out = (w.expPct == null)
    ? '<span class="gr-what-hint">اكتب نسبة الفاينل المتوقعة عشان تشوف المجموع والتقدير.</span>'
    : 'المجموع هيبقى <b>' + grTotalTxt(w.expPct) + '</b> والتقدير ' + grGradeChip(w.expGrade)
      + ' <span class="gr-what-hint">(' + w.expMark + ' من 50 في الفاينل)</span>';
  return '<div class="gr-what">'
    + '<div class="gr-line"><span>لو جبت في الفاينل</span>'
    + '<input id="grWhatIf" type="number" min="0" max="100" step="1" inputmode="numeric" value="' + (w.exp == null ? '' : w.exp) + '" placeholder="مثلاً 70">'
    + '<span class="gr-sl">%</span></div>'
    + '<div class="gr-what-out">' + out + '</div>'
    + '<div class="gr-what-max">ولو جبت الدرجة الكاملة (50 من 50): المجموع <b>' + grTotalTxt(w.fullPct) + '</b> والتقدير ' + grGradeChip(w.fullGrade) + '</div>'
    + '</div>';
}
function giQuizRowHtml(q) {
  return '<input class="gi-ti" dir="auto" value="' + esc(q.title || '') + '" placeholder="كويز" data-q-id="' + esc(q.id) + '" data-q-field="title">'
    + '<input class="gi-in" type="number" value="' + (q.score === '' || q.score === undefined || q.score === null ? '' : q.score) + '" placeholder="الدرجة" data-q-id="' + esc(q.id) + '" data-q-field="score">'
    + '<span class="gi-sl">/</span>'
    + '<input class="gi-in" type="number" value="' + (q.max === '' || q.max === undefined || q.max === null ? '' : q.max) + '" placeholder="من" data-q-id="' + esc(q.id) + '" data-q-field="max">'
    + '<button type="button" class="gi-x" data-act="gr-quiz-del" data-id="' + esc(q.id) + '">×</button>';
}
function patchGradeNums() {
  if (ui.sheet !== 'subj-grade' || !el.sheet) return;
  const e = subjById(ui.editingId); if (!e) return;
  const st = subjGrade(e.id);
  st.rows.forEach(function (r) {
    const comp = el.sheet.querySelector('.ss-comp[data-k="' + r.k + '"]');
    if (!comp) return;
    const v = comp.querySelector('.gc-v');
    if (v) v.innerHTML = '<b>' + grValTxt(r) + '</b><span>/' + r.max + '</span>';
    const sm = comp.querySelector('.ss-comp-l small');
    if (sm) sm.textContent = r.extra;
  });
  const hl = gradeHeadline(st);
  const t1 = el.sheet.querySelector('.ss-total-n b');
  if (t1) t1.textContent = hl.num;
  const t1s = el.sheet.querySelector('.ss-total-n small');
  if (t1s) t1s.textContent = hl.sub;
  const t2 = el.sheet.querySelector('.ss-total-g');
  if (t2) t2.innerHTML = (hl.chip ? grGradeChip(hl.chip) : '—') + '<small>' + esc(hl.note) + '</small>';
  const halves = el.sheet.querySelectorAll('.ss-half');
  if (halves && halves.length) {
    const cwB = halves[0].querySelector('b');
    if (cwB) cwB.textContent = (gradeCwComplete(st) ? Math.round(st.cwScore * 10) / 10 : '—') + ' / 50';
    const ci = halves[0].querySelector('.ss-bar i');
    if (ci) ci.style.width = (gradeCwComplete(st) ? Math.min(100, (st.cwScore / CW_MAX) * 100) : 0) + '%';
  }
  const parts = needParts(e.id, ui.grTarget || 'B');
  const q4 = el.sheet.querySelector('.gr-need-v'); if (q4) q4.textContent = parts.v;
  const q5 = el.sheet.querySelector('.gr-need-note'); if (q5) q5.textContent = parts.note;
  const q6 = el.sheet.querySelector('.gr-need-extra');
  if (q6) { q6.textContent = parts.extra || ''; q6.style.display = parts.extra ? '' : 'none'; }
  const w = whatIfParts(e.id, gradeOf(e.id).whatIf);
  const q7 = el.sheet.querySelector('.gr-what-out');
  if (q7) q7.innerHTML = (w.expPct == null)
    ? '<span class="gr-what-hint">اكتب نسبة الفاينل المتوقعة عشان تشوف المجموع والتقدير.</span>'
    : 'المجموع هيبقى <b>' + grTotalTxt(w.expPct) + '</b> والتقدير ' + grGradeChip(w.expGrade)
      + ' <span class="gr-what-hint">(' + w.expMark + ' من 50 في الفاينل)</span>';
  const q8 = el.sheet.querySelector('.gr-what-max');
  if (q8 && w.wF) q8.innerHTML = 'ولو جبت الدرجة الكاملة (50 من 50): المجموع <b>' + grTotalTxt(w.fullPct) + '</b> والتقدير ' + grGradeChip(w.fullGrade);
}
function gpaCalc() {
  const rows = [];
  let ptsSum = 0, crSum = 0, allPass = true, partial = 0, complete = 0;
  subjReg().forEach(function (e) {
    const st = subjGrade(e.id);
    if (st.coursePct == null) return;
    const cr = Number(e.credits) || 0;
    const gr = st.fHas ? gradeFor(st.coursePct) : null;
    const prov = (!st.fHas && st.cwAny) ? gradeFor(st.soFarPct) : null;
    const anyNoMax = (st.rows || []).some(function (r) { return r.noMax; });
    rows.push({ id: e.id, title: e.title, pct: st.fHas ? st.coursePct : null, cwPct: st.cwAny ? st.soFarPct : null, grade: gr, prov: prov, credits: cr, fHas: st.fHas, noMax: anyNoMax });
    if (st.fHas) {
      if (st.coursePct < 50) allPass = false;
      complete++;
      if (cr > 0) { ptsSum += cr * gr.pts; crSum += cr; }
    } else partial++;
  });
  const gpa = crSum ? ptsSum / crSum : null;
  return {
    rows: rows, gpa: gpa, credits: crSum,
    honors: (gpa != null && gpa >= 3 && allPass),
    partial: partial, complete: complete
  };
}

/* ===== v408: ربط المهام بالدرجات ===== */
/* الدليل اللي جاي من كلامه هو بس: «شيت 5 الدوائر اتسلّم».
   «شيت الإنتاج» مفيهوش رقم، فمستحيل أعرف هو شيت كام من التلاتة، فمش بعلّم حاجة مكانه. */
const GRADE_EVIDENCE = [
  { re: /دوائر/, slot: 5, done: true }
];
function arNum(s) {
  return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
}
function taskGradeKind(it) {
  if (!it) return null;
  const t = arNum(it.title || '');
  const k = it.kind || '';
  if (/فاينل|final/i.test(t)) return 'final';
  if (/ميد|midterm|mid/i.test(t)) return 'mid';
  if (/معمل|عملي|\blab\b|practical/i.test(t)) return 'practical';
  if (k === 'quiz' || /كويز|quiz/i.test(t)) return 'quiz';
  if (/مشروع|project/i.test(t)) return 'project';
  if (/شيت|sheet/i.test(t)) return 'sheet';
  return null;
}
function sheetNoOf(title) {
  const t = arNum(title || '');
  const m = t.match(/(?:شيت|sheet)\s*\[?\s*(\d{1,2})/i);
  return m ? parseInt(m[1], 10) : null;
}
function gradeLinks() {
  if (!store.gradeLinks || typeof store.gradeLinks !== 'object') store.gradeLinks = {};
  return store.gradeLinks;
}
function taskLink(it) { return it ? (gradeLinks()[it.id] || null) : null; }
function ensureSheetSlot(subjId, it, auto) {
  const allowAuto = auto !== false;
  const g = gradeOf(subjId);
  const links = gradeLinks();
  const cur = links[it.id];
  const n = sheetNoOf(it.title);
  let slot = (cur && typeof cur.slot === 'number') ? cur.slot : null;
  let count = Math.max(0, parseInt(g.sheets.count, 10) || 0);
  if (!n && !allowAuto) slot = null;
  if (n && (slot == null || slot >= count)) { slot = n - 1; if (count < n) g.sheets.count = n; }
  else if (allowAuto && (slot == null || slot >= count)) {
    {
      const used = {};
      for (const tid in links) {
        const L = links[tid];
        if (L && L.s === subjId && L.t === 'sheet' && typeof L.slot === 'number' && tid !== it.id) used[L.slot] = 1;
      }
      let free = -1;
      const upto = Math.max(count, 1);
      for (let i = 0; i < upto; i++) { if (!used[i]) { free = i; break; } }
      if (free < 0) { g.sheets.count = count + 1; free = g.sheets.count - 1; }
      slot = free;
    }
  }
  if (!Array.isArray(g.sheets.done)) g.sheets.done = [];
  while (g.sheets.done.length < g.sheets.count) g.sheets.done.push(false);
  links[it.id] = { s: subjId, t: 'sheet', n: n, slot: slot };
  return { g: g, slot: slot };
}
function ensureQuiz(subjId, it) {
  const g = gradeOf(subjId);
  const links = gradeLinks();
  const cur = links[it.id];
  let q = (cur && cur.q) ? g.quizzes.filter(function (x) { return x.id === cur.q; })[0] : null;
  if (!q) {
    q = g.quizzes.filter(function (x) { return normTitle(x.title) === normTitle(it.title) })[0];
    if (!q) {
      q = { id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), title: it.title || 'كويز', score: '', max: '' };
      g.quizzes.push(q);
    }
  }
  links[it.id] = { s: subjId, t: 'quiz', q: q.id };
  return { g: g, q: q };
}
function gradeOnTaskDone(it, done) {
  if (!it || !store) return;
  const type = taskGradeKind(it);
  if (!type) return;
  const e = subjOf(it.course);
  if (!e) return;
  if (type === 'sheet') {
    const r = ensureSheetSlot(e.id, it);
    r.g.sheets.done[r.slot] = !!done;
  } else if (type === 'quiz') {
    if (done) ensureQuiz(e.id, it);
    else {
      const L = taskLink(it);
      if (L && L.q) {
        const g = gradeOf(e.id);
        const q = g.quizzes.filter(function (x) { return x.id === L.q })[0];
        const empty = q && (q.score === '' || q.score == null) && (q.max === '' || q.max == null);
        if (empty) {
          g.quizzes = g.quizzes.filter(function (x) { return x.id !== L.q; });
          delete gradeLinks()[it.id];
        }
      }
    }
  } else if (!taskLink(it)) {
    gradeLinks()[it.id] = { s: e.id, t: type };
  }
  saveStore();
  try { if (ui.sheet === 'subj-grade' && ui.editingId === e.id) renderSheet(); } catch (eG) {}
}
function sheetCountsFromReview() {
  const out = {};
  const rev = reviewState();
  (rev.subjects || []).forEach(function (s) {
    const e = subjOf(s.course) || subjOf(s.title) ||
      subjReg().filter(function (x) { return normTitle(x.title) === normTitle(s.title) })[0];
    if (!e) return;
    let n = out[e.id] || 0;
    (s.topics || []).forEach(function (t) {
      if (!t || t.kind !== 'sheet') return;
      const no = sheetNoOf(t.title) || sheetNoOf(t.path || '');
      if (no && no > n) n = no;
    });
    out[e.id] = n;
  });
  return out;
}
function gradeSeedPass() {
  if (!store || !state.items || !state.items.length) return 0;
  if (store.meta && store.meta.gradeSeedV3) return 0;
  let touched = 0;
  const counts = sheetCountsFromReview();
  subjReg().forEach(function (e) {
    const g = gradeOf(e.id);
    let n = counts[e.id] || 0;
    state.items.forEach(function (it) {
      if (taskGradeKind(it) !== 'sheet') return;
      const s = subjOf(it.course);
      if (!s || s.id !== e.id) return;
      const no = sheetNoOf(it.title);
      if (no && no > n) n = no;
    });
    const cur = Math.max(0, parseInt(g.sheets.count, 10) || 0);
    if (n > cur) { g.sheets.count = n; touched++; }
  });
  state.items.forEach(function (it) {
    const type = taskGradeKind(it);
    if (!type) return;
    const e = subjOf(it.course);
    if (!e) return;
    if (type === 'sheet') {
      const r = ensureSheetSlot(e.id, it, false);
      if (it.done && typeof r.slot === 'number') r.g.sheets.done[r.slot] = true;
    } else if (type === 'quiz') {
      if (it.done) ensureQuiz(e.id, it);
      else if (!taskLink(it)) gradeLinks()[it.id] = { s: e.id, t: 'quiz' };
    } else if (!taskLink(it)) gradeLinks()[it.id] = { s: e.id, t: type };
  });
  GRADE_EVIDENCE.forEach(function (ev) {
    const e = subjReg().filter(function (x) { return ev.re.test(x.title) })[0];
    if (!e) return;
    const g = gradeOf(e.id);
    if (ev.slot) {
      const idx = ev.slot - 1;
      if ((parseInt(g.sheets.count, 10) || 0) < ev.slot) g.sheets.count = ev.slot;
      if (!Array.isArray(g.sheets.done)) g.sheets.done = [];
      while (g.sheets.done.length < g.sheets.count) g.sheets.done.push(false);
      g.sheets.done[idx] = !!ev.done;
      touched++;
    }
    if (ev.task) {
      const it = state.items.filter(function (x) {
        const sx = subjOf(x.course);
        return sx && sx.id === e.id && ev.task.test(x.title || '');
      })[0];
      if (it) {
        const r = ensureSheetSlot(e.id, it, false);
        if (typeof r.slot === 'number') { r.g.sheets.done[r.slot] = !!ev.done; touched++; }
      }
    }
  });
  if (!store.meta) store.meta = {};
  store.meta.gradeSeedV1 = 1;
  store.meta.gradeSeedV2 = 1;
  store.meta.gradeSeedV3 = 1;
  saveStore();
  return touched;
}
function grEnsureSheetRecs(g) {
  const n = Math.max(0, parseInt(g.sheets.count, 10) || 0);
  if (!Array.isArray(g.sheetRecs)) g.sheetRecs = [];
  if (!Array.isArray(g.sheets.done)) g.sheets.done = [];
  while (g.sheets.done.length < n) g.sheets.done.push(false);
  for (let i = 0; i < n; i++) {
    if (!g.sheetRecs[i] || typeof g.sheetRecs[i] !== 'object') g.sheetRecs[i] = {};
    const r = g.sheetRecs[i];
    if (!r.title) r.title = 'شيت ' + (i + 1);
  }
  if (g.sheetRecs.length > n) g.sheetRecs = g.sheetRecs.slice(0, n);
  return g.sheetRecs;
}
function grSheetRec(g, i) { return grEnsureSheetRecs(g)[i] || {}; }
function revFilesFor(subjId, needle) {
  const rev = reviewState();
  const e = subjById(subjId);
  const out = [];
  const subj = (rev.subjects || []).filter(function (x) {
    const sx = subjOf(x.course) || subjOf(x.title) ||
      subjReg().filter(function (y) { return normTitle(y.title) === normTitle(x.title) })[0];
    return sx && e && sx.id === e.id;
  })[0];
  if (!subj) return out;
  const q = normTitle(needle || '');
  (subj.topics || []).forEach(function (t) {
    if (!t || !t.path) return;
    const tt = normTitle(t.title || '');
    const pp = normTitle(t.path || '');
    if (q && (tt.indexOf(q) >= 0 || pp.indexOf(q) >= 0)) {
      out.push({ id: t.id, title: t.title, path: t.path, kind: t.kind });
    }
  });
  return out;
}
function grLinksHtml(id, type) {
  const links = gradeLinks();
  const rows = [];
  for (const tid in links) {
    const L = links[tid];
    if (!L || L.s !== id) continue;
    if (type && L.t !== type) continue;
    const it = find(tid);
    if (!it) continue;
    let what = GRADE_TYPE_LABEL[L.t] || '';
    if (L.t === 'sheet') what = (typeof L.slot === 'number') ? ('شيت ' + (L.slot + 1)) : 'شيت (من غير رقم)';
    rows.push('<div class="gr-link"><span dir="auto">' + esc(it.title) + '</span><b>' + esc(what) + (it.done ? ' ✓' : '') + '</b></div>');
  }
  if (!rows.length) return '';
  return '<div class="gr-links"><small>مهام مربوطة</small>' + rows.join('') + '</div>';
}
function gradeLinkChipHtml(it) {
  const L = taskLink(it);
  const type = L ? L.t : taskGradeKind(it);
  if (!type) return '';
  const e = L ? subjById(L.s) : subjOf(it.course);
  if (!e) return '';
  const g = gradeOf(e.id);
  let what = GRADE_TYPE_LABEL[type] || '';
  let state = '';
  if (type === 'sheet') {
    what = (L && typeof L.slot === 'number') ? ('شيت ' + (L.slot + 1)) : 'شيت';
    if (L && typeof L.slot === 'number') state = (g.sheets.done || [])[L.slot] ? ' · متسلّم ✓' : ' · لسه';
    else state = ' · مش متحدد رقمه';
  } else if (type === 'quiz' && L && L.q) {
    const q = g.quizzes.filter(function (x) { return x.id === L.q })[0];
    state = (q && q.score !== '' && q.score != null && q.max !== '' && q.max != null) ? ' · درجة محفوظة' : ' · مستنية الدرجة';
  }
  return '<button type="button" class="dt-chip grade-link" data-act="dt-grade" data-id="' + esc(e.id) + '">درجات: ' + esc(what) + esc(state) + '</button>';
}
function fmtPct(v) { return v == null ? '—' : (Math.round(v * 10) / 10) + '%'; }

function gradesStatsHtml() {
  const g = gpaCalc();
  const totalCredits = subjReg().reduce(function (a, e) { return a + (Number(e.credits) || 0); }, 0);
  const gpaNote = (g.gpa == null) ? 'لسه مفيش درجات'
    : (g.partial > 0 ? 'مبدئي — على أساس إن الفاينل صفر' : 'كل المواد مكتملة');
  /* v447: الـGPA هو الرقم البارز، والساعات سطر صغير تحته */
  const gpaTxt = ((g.gpa == null || (g.complete === 0 && g.partial > 0)) ? '—' : g.gpa.toFixed(2));
  const head = '<div class="section-label">درجاتك</div>'
    + '<div class="gpa-card' + (g.partial > 0 ? ' is-partial' : '') + '">'
    + '<div class="gpa-main"><div class="gpa-num' + (gpaTxt === '—' ? ' is-empty' : '') + '">' + (gpaTxt === '—' ? 'لسه' : gpaTxt) + '</div><div class="gpa-lbl">GPA</div></div>'
    + '<div class="gpa-meta"><small>' + totalCredits + ' ساعة</small>'
    + (gpaTxt === '—' ? '' : '<small>' + (g.honors ? 'مرتبة الشرف: أيوه' : 'مرتبة الشرف: لسه') + '</small>') + '</div></div>';
  if (!g.rows.length) {
    return head
      + '<div class="note-box"><b>لسه مفيش درجات</b>افتح مادة من تحت وابدأ تدخل درجاتك — الشيتات والكويزات والميد، والنظام هيحسبلك المجموع والتقدير والـGPA.</div>'
      + '<div class="gr-list">' + subjReg().slice(0, 12).map(function (e) {
          return '<button type="button" class="gr-row" data-act="grade-open" data-id="' + esc(e.id) + '"><span class="gr-t">' + esc(e.title) + '</span><span class="gr-go">‹</span></button>';
        }).join('') + '</div>';
  }
  const byIdS = {};
  g.rows.forEach(function (r) { byIdS[r.id] = r; });
  const allRows = subjReg().map(function (x) {
    return byIdS[x.id] || { id: x.id, title: x.title, pct: null, grade: null, credits: Number(x.credits) || 0 };
  });
  const rows = allRows.map(function (r) {
    return '<button type="button" class="gr-row" data-act="grade-open" data-id="' + esc(r.id) + '">'
      + (r.grade ? '<span class="gr-chip" dir="ltr" style="--sc:' + gradeColor(r.grade.l) + '">' + esc(r.grade.l) + '</span>' : '<span class="gr-chip" style="--sc:#cfc4ba">—</span>')
      + '<span class="gr-t"><b>' + esc(r.title) + '</b><small>' + (r.pct == null ? (r.noMax ? 'درجات مسجلة — الحد الأقصى مش مكتوب' : 'لسه مفيش درجات') : fmtPct(r.pct) + ' من 100') + (r.credits ? ' · ' + r.credits + ' ساعة' : '') + '</small></span>'
      + '<span class="gr-go">‹</span></button>';
  }).join('');
  return head + '<div class="gr-list">' + rows + '</div>';
}

function viewStats() {
  const items = state.items;
  const today = new Date();
  const ws = weekStart(today);
  const doneAll = items.filter(function (i) { return i.done; });
  const doneWeek = doneAll.filter(function (i) {
    const d = i.doneAt ? new Date(i.doneAt) : null;
    return d && d >= ws;
  }).length;
  const log = (store && store.log) || {};
  let streak = 0;
  let cursor = startOfDay(today);
  if (!log[dayKey(cursor)]) cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  while (log[dayKey(cursor)]) {
    streak++;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  const lateCount = items.filter(isLate).length;
  const openCount = items.filter(function (i) { return !i.done; }).length;

  const bySubject = {};
  items.forEach(function (i) {
    const k = i.course || 'من غير مادة';
    if (!bySubject[k]) bySubject[k] = { total: 0, done: 0 };
    bySubject[k].total++;
    if (i.done) bySubject[k].done++;
  });
  const bars = Object.keys(bySubject).sort(function (a, b) { return bySubject[b].total - bySubject[a].total; }).map(function (k) {
    const s = bySubject[k];
    const pct = Math.round((s.done / s.total) * 100);
    return `<div class="bar-row" style="--sc:${subjectColor(k === 'من غير مادة' ? '' : k)}">
      <div class="bar-top"><span>${esc(k)}</span><span>${s.done}/${s.total}</span></div>
      ${pct ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    </div>`;
  }).join('');

  const finals = items.filter(function (i) {
    const d = parseDue(i.due);
    return i.kind === 'exam' && d && d > new Date() && !i.done;
  }).sort(function (a, b) { return parseDue(a.due) - parseDue(b.due); }).slice(0, 3);

  const finalsHtml = finals.length ? finals.map(function (f) {
    const d = parseDue(f.due);
    const days = dayDiff(d, new Date());
    return `<div class="cd-row" style="--sc:${subjectColor(f.course)}">
      <div><div class="cd-name">${esc(f.title)}</div><div class="cd-when">${esc(fmtDay(d))}${hasTime(f.due) ? ' · ' + hhmm(d) : ''}</div></div>
      <div class="cd-days">${days === 0 ? 'النهاردة' : days === 1 ? 'بكرة' : 'فاضل ' + days + ' يوم'}</div>
    </div>`;
  }).join('') : '<div class="note-box">مفيش فاينالات جاية مسجلة.</div>';

  return `
    <div class="section-label">نظرة سريعة</div>
    <div class="stat-grid">
      <div class="stat"><div class="k">خلصت الأسبوع ده</div><div class="v">${doneWeek} <span class="u">حاجة</span></div></div>
      <div class="stat"><div class="k">أيام ورا بعض</div><div class="v">${streak} <span class="u">${T('يوم', 'days')}</span></div></div>
      <div class="stat"><div class="k">مفتوح</div><div class="v">${openCount} <span class="u">حاجة</span></div></div>
      <div class="stat"><div class="k">متأخر</div><div class="v" style="color:${lateCount ? 'var(--danger)' : 'inherit'}">${lateCount}</div></div>
    </div>
    ${gradesStatsHtml()}
    <div class="section-label">حسب المادة</div>
    <div class="stat wide"><div class="bars">${bars || '<div class="u">لسه مفيش بيانات.</div>'}</div></div>
    <div class="section-label">الفاينالات الجاية</div>
    <div class="countdown">${finalsHtml}</div>
    <div class="note-box"><b>الأرقام دي على الجهاز ده</b>بتتحسب من اللي علّمته خلص هنا. أي تعديل على الكالندر مش بيوصل للتطبيق لوحده.</div>`;
}

/* ================= review ================= */

const TOPIC_KINDS = { chapter: 'فصل', sheet: 'شيت', lecture: 'محاضرة', lab: 'لاب', rec: 'تسجيل', file: 'ملف' };

function reviewState() {
  if (!store) store = emptyStore();
  if (!store.review || !Array.isArray(store.review.subjects)) store.review = { subjects: [], seeded: false };
  return store.review;
}

function seedReview() {
  const rev = reviewState();
  if (rev.seeded) return;
  const exams = state.items.filter(function (i) { return i.kind === 'exam' && parseDue(i.due) && /فاينل|final/i.test(i.title || ''); });
  exams.forEach(function (i) {
    if (rev.subjects.some(function (s) { return s.course === i.course; })) return;
    rev.subjects.push({
      id: 'subj-' + i.id,
      course: i.course || i.title,
      title: i.title,
      examAt: i.due,
      topics: []
    });
  });
  const extras = [];
  extras.forEach(function (e) {
    if (rev.subjects.some(function (s) { return s.title === e.title; })) return;
    rev.subjects.push({ id: e.id, course: e.course, title: e.title, examAt: e.examAt, topics: [] });
  });
  rev.seeded = true;
  saveStore();
}

const REVIEW_URL = './review.json';

function normTitle(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
}

function reviewRemoved(rev) {
  if (!rev.removed || typeof rev.removed !== 'object') rev.removed = {};
  ['subjects', 'chapters', 'items'].forEach(function (k) {
    if (!rev.removed[k] || typeof rev.removed[k] !== 'object') rev.removed[k] = {};
  });
  return rev.removed;
}

function migrateTopicKeys(rev, oldKey, newKey) {
  if (!rev || !oldKey || !newKey || oldKey === newKey) return false;
  let moved = false;
  const maps = [rev.noteMap, rev.estMap];
  maps.forEach(function (m) {
    if (!m || typeof m !== 'object') return;
    if (m['t:' + oldKey] !== undefined && m['t:' + newKey] === undefined) {
      m['t:' + newKey] = m['t:' + oldKey];
      delete m['t:' + oldKey];
      moved = true;
    }
  });
  return moved;
}

function reviewMoves(rev) {
  if (!rev.moves || typeof rev.moves !== 'object') rev.moves = {};
  return rev.moves;
}

function reviewMerged(rev) {
  if (!rev.merged || typeof rev.merged !== 'object') rev.merged = {};
  return rev.merged;
}

function resolveChapter(s, ref) {
  if (!s || !ref) return null;
  const r = String(ref);
  const list = s.topics || [];
  if (r.charAt(0) === '#') return list.filter(function (x) { return x.id === r.slice(1); })[0] || null;
  return list.filter(function (x) { return x.srcKey === r; })[0] || null;
}

/* يحافظ على أي دمج أو نقل عمله هو لما البيانات تتحدّث من السيرفر */
function applyStructureOverrides(rev, res) {
  const merged = rev.merged && typeof rev.merged === 'object' ? rev.merged : {};
  const moves = rev.moves && typeof rev.moves === 'object' ? rev.moves : {};
  rev.subjects.forEach(function (s) {
    const list = s.topics || [];
    Object.keys(merged).forEach(function (fromKey) {
      const from = list.filter(function (x) { return x.srcKey === fromKey; })[0];
      if (!from) return;
      const dest = resolveChapter(s, merged[fromKey]);
      if (!dest || dest.id === from.id) return;
      list.forEach(function (k) { if (k.parentId === from.id) k.parentId = dest.id; });
      s.topics = list.filter(function (k) { return k.id !== from.id; });
      res.changed = true;
    });
    (s.topics || []).forEach(function (t) {
      if (!t.srcKey || !moves[t.srcKey]) return;
      const dest = resolveChapter(s, moves[t.srcKey]);
      if (!dest || dest.id === t.parentId || dest.id === t.id) return;
      t.parentId = dest.id;
      res.changed = true;
    });
  });
}

function normalizeTopicOrder(s) {
  const list = (s.topics || []).slice();
  const kids = {};
  list.forEach(function (t) { if (t.parentId) { (kids[t.parentId] = kids[t.parentId] || []).push(t); } });
  const chapters = list.filter(function (t) { return !t.parentId; });
  const src = chapters.filter(function (c) { return !!c.srcKey; });
  const usr = chapters.filter(function (c) { return !c.srcKey; });
  const out = [];
  const seen = {};
  const push = function (c) {
    if (!c || seen[c.id]) return;
    seen[c.id] = 1;
    out.push(c);
    (kids[c.id] || []).forEach(function (k) { if (!seen[k.id]) { seen[k.id] = 1; out.push(k); } });
  };
  src.forEach(function (c) {
    push(c);
    usr.forEach(function (u) { if (u.anchor === c.srcKey) push(u); });
  });
  usr.forEach(push);
  list.forEach(function (t) { if (!seen[t.id]) { seen[t.id] = 1; out.push(t); } });
  s.topics = out;
}

function mergeReview(json, opts) {
  const res = { changed: false, added: 0, subjects: 0, matched: [], skipped: [] };
  if (!json || !Array.isArray(json.subjects)) return res;
  const rev = reviewState();
  const gone = reviewRemoved(rev);
  const forceEmpty = !!(opts && opts.forceEmpty);
  const docSig = json.sig == null ? '' : String(json.sig);
  const docChanged = !!docSig && rev.srcDocSig !== docSig;
  json.subjects.forEach(function (js, si) {
    if (!js || !js.title) return;
    const subjKey = 'subject:' + normTitle(js.title);
    let s = rev.subjects.filter(function (x) {
      return x.srcKey === subjKey || normTitle(x.title) === normTitle(js.title);
    })[0];
    const localCount = s ? (s.topics || []).length : 0;
    const ignoreGone = forceEmpty && localCount === 0;
    if (!ignoreGone && gone.subjects[subjKey]) {
      res.skipped.push(js.title + ' (اتمسح)');
      return;
    }
    if (!s) {
      s = {
        id: 'subj-rv-' + si, course: js.course || js.title, title: js.title,
        examAt: js.examAt || '', srcSite: js.srcSite || '', topics: [], notes: [], srcKey: subjKey
      };
      rev.subjects.push(s);
      res.changed = true;
      res.subjects++;
    } else if (!s.srcKey) {
      s.srcKey = subjKey;
      res.changed = true;
    }
    res.matched.push([js.title, s.title]);
    /* v508: تاريخ الفاينل اللي في ملف المراجعة هو المرجع — إلا لو هو عدّله بنفسه في التطبيق.
       قبل كده كان بيتملأ بس لو فاضي، فتاريخ غلط كان بيفضل غلط للأبد وكل الخطة مبنية عليه. */
    if (js.examAt && !s.examUser && String(s.examAt || '') !== String(js.examAt)) {
      s.examAt = js.examAt;
      s.planFor = '';
      res.changed = true;
    }
    if (js.note && s.srcNote !== js.note) { s.srcNote = js.note; res.changed = true; }
    if (Array.isArray(js.notes) && js.notes.length) {
      try {
        const list = notesOf(s);
        const have = {};
        list.forEach(function (x) { if (x && x.id) have[x.id] = 1; });
        js.notes.forEach(function (n) {
          if (!n || !n.id || have[n.id]) return;
          list.push({ id: n.id, text: String(n.text || ''), createdAt: n.at || '' });
          have[n.id] = 1;
          res.changed = true;
        });
      } catch (eSN) {}
    }
    if (js.srcSite && s.srcSite !== js.srcSite) { s.srcSite = js.srcSite; res.changed = true; }
    if (!Array.isArray(s.topics)) s.topics = [];

    const sig = js.sig || 1;
    const rebuild = docChanged || s.srcSig !== sig;
    const prev = {};
    const prevC = {};
    const prevP = {};
    if (rebuild) {
      s.topics.forEach(function (t) {
        if (!t || !t.title) return;
        const k = normTitle(t.title);
        const ck = k.replace(/[\s._-]+/g, '');
        if (!prev[k] || (!prev[k].done && t.done)) prev[k] = t;
        if (!prevC[ck] || (!prevC[ck].done && t.done)) prevC[ck] = t;
        if (t.path) {
          const pk = String(t.path);
          if (!prevP[pk] || (!prevP[pk].done && t.done)) prevP[pk] = t;
        }
      });
      const before = s.topics.length;
      s.topics = s.topics.filter(function (t) {
        return !(t && t.srcKey && t.srcKey.indexOf(subjKey + '||') === 0);
      });
      if (s.topics.length !== before) res.changed = true;
      s.srcSig = sig;
      res.changed = true;
    }
    const applySrc = function (t, item) {
      const src = item && item.src ? (Array.isArray(item.src) ? item.src.slice() : [item.src]) : null;
      if (src && src.length) {
        const cur = Array.isArray(t.src) ? t.src : [];
        if (src.join('|') !== cur.join('|')) { t.src = src; res.changed = true; }
      }
      const est = item && typeof item.est === 'number' ? item.est : null;
      if (est != null && t.est !== est) { t.est = est; res.changed = true; }
      const pth = item && item.path ? String(item.path) : '';
      if (pth && t.path !== pth) { t.path = pth; res.changed = true; }
      /* v524: جزء من كتاب بيبدأ من صفحة، وممكن يحدد اسم الملف كمان */
      const pc = item && item.pct != null ? Number(item.pct) : null;
      if (pc != null && isFinite(pc) && t.pct !== pc) { t.pct = pc; res.changed = true; }
      if (item && typeof item.done === 'boolean' && !!t.done !== item.done) {
        t.done = item.done; t.doneAt = item.doneAt || ''; res.changed = true;
      }
      const pg = item && item.page != null ? Number(item.page) : null;
      if (pg != null && isFinite(pg) && t.page !== pg) { t.page = pg; res.changed = true; }
      const fl = item && item.file ? String(item.file) : '';
      if (fl && t.file !== fl) { t.file = fl; res.changed = true; }
      /* v525: الملاحظات بترجع مع العنصر اللي اتكتبت عليه — من غير تكرار */
      if (item && Array.isArray(item.notes) && item.notes.length) {
        try {
          const revN = reviewState();
          if (!revN.noteMap || typeof revN.noteMap !== 'object') revN.noteMap = {};
          const nk = 't:' + (t.srcKey || ('id:' + t.id));
          if (!Array.isArray(revN.noteMap[nk])) revN.noteMap[nk] = [];
          const have = {};
          revN.noteMap[nk].forEach(function (x) { if (x && x.id) have[x.id] = 1; });
          item.notes.forEach(function (n) {
            if (!n || !n.id) return;
            const rec = {
              id: n.id, text: String(n.text || ''), createdAt: n.at || '',
              pos: n.pos || null, done: !!n.done, imp: !!n.imp,
              images: Array.isArray(n.images) ? n.images.slice() : []
            };
            if (have[n.id]) {
              /* موجودة: نكمّل الصور الناقصة بس */
              const cur = revN.noteMap[nk].filter(function (x) { return x && x.id === n.id; })[0];
              if (cur && rec.images.length) {
                cur.images = cur.images || [];
                rec.images.forEach(function (ik) { if (cur.images.indexOf(ik) < 0) { cur.images.push(ik); res.changed = true; } });
              }
              return;
            }
            revN.noteMap[nk].push(rec);
            have[n.id] = 1;
            res.changed = true;
          });
        } catch (eN) {}
      }
      return t;
    };
    const keepState = function (t, item) {
      const k = normTitle(t.title);
      const a1 = prev[k];
      const a2 = prevC[k.replace(/[\s._-]+/g, '')];
      const a3 = item && item.path ? prevP[String(item.path)] : null;
      let old = a1 || a2 || a3;
      if (a1 && a2 && !a1.done && a2.done) old = a2;
      if (old) {
        t.done = !!old.done; t.doneAt = old.doneAt || '';
        t.again = !!old.again; t.againAt = old.againAt || '';
        if (old.srcKey && t.srcKey && old.srcKey !== t.srcKey) migrateTopicKeys(rev, old.srcKey, t.srcKey);
      }
      return t;
    };
    (js.chapters || []).forEach(function (ch, ci) {
      if (!ch || !ch.title) return;
      const chKey = subjKey + '||chapter:' + normTitle(ch.title);
      if (!ignoreGone && gone.chapters[chKey]) return;
      let parent = s.topics.filter(function (t) {
        return t.srcKey === chKey || (!t.parentId && normTitle(t.title) === normTitle(ch.title));
      })[0];
      if (!parent) {
        parent = keepState({
          id: 'tp-rv-' + si + '-' + ci, title: ch.title, kind: ch.kind || 'chapter',
          done: false, doneAt: '', again: false, againAt: '', parentId: null, srcKey: chKey
        }, null);
        let lastCh = -1;
        s.topics.forEach(function (t, ti) {
          if (t && t.srcKey && t.srcKey.indexOf('||chapter:') > -1) lastCh = ti;
        });
        if (lastCh > -1) s.topics.splice(lastCh + 1, 0, parent);
        else s.topics.push(parent);
        res.changed = true;
        res.added++;
      } else if (!parent.srcKey) {
        parent.srcKey = chKey;
        res.changed = true;
      }
      /* v525: تقدّم الفصل وملاحظاته */
      applySrc(parent, ch);
      (ch.items || []).forEach(function (item, ii) {
        if (!item || !item.title) return;
        const itKey = chKey + '||item:' + normTitle(item.title);
        if (!ignoreGone && gone.items[itKey]) return;
        const found = s.topics.filter(function (t) {
          return t.srcKey === itKey || (t.parentId === parent.id && normTitle(t.title) === normTitle(item.title));
        })[0];
        if (found) { applySrc(found, item); return; }
        s.topics.push(applySrc(keepState({
          id: 'tp-rv-' + si + '-' + ci + '-' + ii, title: item.title, kind: item.kind || 'sheet',
          done: false, doneAt: '', again: false, againAt: '', parentId: parent.id, srcKey: itKey
        }, item), item));
        res.changed = true;
        res.added++;
      });
    });
    (js.items || []).forEach(function (item, ii) {
      if (!item || !item.title) return;
      const itKey = subjKey + '||top:' + normTitle(item.title);
      if (!ignoreGone && gone.items[itKey]) return;
      const found = s.topics.filter(function (t) {
        return t.srcKey === itKey || (!t.parentId && normTitle(t.title) === normTitle(item.title));
      })[0];
      if (found) { applySrc(found, item); return; }
      s.topics.push(applySrc(keepState({
        id: 'tp-rv-' + si + '-top-' + ii, title: item.title, kind: item.kind || 'file',
        done: false, doneAt: '', again: false, againAt: '', parentId: null, srcKey: itKey
      }, item), item));
      res.changed = true;
      res.added++;
    });
  });
  if (docChanged) { rev.srcDocSig = docSig; res.changed = true; }
  applyStructureOverrides(rev, res);
  rev.subjects.forEach(normalizeTopicOrder);
  return res;
}


function loadReview() {
  const rev = reviewState();
  return privateRead('review')
    .then(function (j) {
      if (!j || !Array.isArray(j.subjects)) return { missing: true };
      return j;
    })
    .then(function (j) {
      if (j && j.missing) {
        rev.sync = { at: Date.now(), added: 0, error: '', matched: [] };
        saveStore();
        return { changed: false, added: 0, error: '', matched: [] };
      }
      const res = mergeReview(j, { forceEmpty: true });
      rev.sync = { at: Date.now(), added: res.added, error: '', matched: res.matched };
      saveStore();
      if (res.changed) render();
      return res;
    })
    .catch(function (e) {
      rev.sync = { at: Date.now(), added: 0, error: (e && e.message) || 'fetch failed', matched: [] };
      saveStore();
      return { changed: false, added: 0, error: rev.sync.error, matched: [] };
    });
}

function daysLeftOf(s) {
  const d = parseDue(s.examAt);
  if (!d) return null;
  return Math.ceil((startOfDay(d) - startOfDay(new Date())) / 86400000);
}

function topTopics(s) {
  return (s.topics || []).filter(function (t) { return !t.parentId; });
}

function childrenOf(s, id) {
  return (s.topics || []).filter(function (t) { return t.parentId === id; });
}

// نسبة إنجاز لكل ملف، مش خلص/مش خلص بس. الفصل والمادة بيتحسبوا من متوسط ملفاتهم.
function readPos(t) {
  if (!t) return null;
  try {
    const pages = parseInt(localStorage.getItem('pages:' + localKey(t)) || '0', 10);
    const page = parseInt(playbackMap()['p:' + localKey(t)] || '0', 10);
    if (pages > 1 && page > 0) return { page: Math.min(page, pages), pages: pages };
  } catch (e) {}
  return null;
}
function leafPct(t) {
  if (!t) return 0;
  const manual = (typeof t.pct === 'number' && isFinite(t.pct)) ? Math.max(0, Math.min(100, Math.round(t.pct))) : (t.done ? 100 : 0);
  if (manual >= 100) return 100;
  const pos = readPos(t);
  if (pos) return Math.max(manual, Math.min(99, Math.round((pos.page / pos.pages) * 100)));
  return manual;
}

function setLeafPct(t, v) {
  if (!t) return;
  v = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  t.pct = v;
  t.done = v >= 100;
  if (t.done) {
    t.doneAt = t.doneAt || new Date().toISOString();
    t.again = false;
    t.againAt = '';
  } else {
    t.doneAt = '';
  }
}

function subjectPct(s) {
  const leaves = leavesOf(s);
  if (!leaves.length) return { pct: 0, done: 0, total: 0 };
  let sum = 0, done = 0;
  leaves.forEach(function (t) {
    const p = leafPct(t);
    sum += p;
    if (p >= 100) done++;
  });
  return { pct: Math.round((done / leaves.length) * 100), done: done, total: leaves.length, avg: Math.round(sum / leaves.length) };
}

function topicDone(s, t) {
  const kids = childrenOf(s, t.id);
  if (kids.length) return kids.every(function (k) { return leafPct(k) >= 100; });
  return leafPct(t) >= 100;
}

function leavesOf(s) {
  return (s.topics || []).filter(function (t) { return !childrenOf(s, t.id).length; });
}

function topicsLeftOf(s) {
  return leavesOf(s).filter(function (t) { return !t.done; }).length;
}

function notesOf(s) {
  if (!s.notes || !Array.isArray(s.notes)) s.notes = [];
  return s.notes;
}

function notesPending(s) {
  return notesOf(s).filter(function (n) { return !n.done; }).length;
}

function noteByIdIn(list, id) {
  if (!list) return null;
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}


function topicNotesOf(s, t) {
  const rev = reviewState();
  if (!rev.noteMap || typeof rev.noteMap !== 'object') rev.noteMap = {};
  const k = 't:' + (t && (t.srcKey || ('id:' + t.id)));
  return Array.isArray(rev.noteMap[k]) ? rev.noteMap[k] : [];
}

function topicNotesAdd(s, t) {
  const rev = reviewState();
  if (!rev.noteMap || typeof rev.noteMap !== 'object') rev.noteMap = {};
  const k = 't:' + (t && (t.srcKey || ('id:' + t.id)));
  if (!Array.isArray(rev.noteMap[k])) rev.noteMap[k] = [];
  return rev.noteMap[k];
}

function noteListFor(s, tid) {
  if (!tid) return notesOf(s);
  const t = topicById(s, tid);
  if (!t) return null;
  return topicNotesOf(s, t);
}

function byCreatedAsc(a, b) { return String((a && a.createdAt) || '').localeCompare(String((b && b.createdAt) || '')); }

function notesListSorted(s, tid) {
  const list = noteListFor(s, tid) || [];
  return list.slice().sort(byCreatedAsc);
}

function notesSorted(s) { return notesListSorted(s, null); }

function fmtClock(sec) {
  const v = Math.max(0, Math.round(Number(sec) || 0));
  return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0');
}
function notePosLabel(n) {
  if (!n || !n.pos) return '';
  if (n.pos.page) return ' · صفحة ' + n.pos.page;
  if (typeof n.pos.t === 'number') return ' · عند ' + fmtClock(n.pos.t);
  return '';
}

function noteRowHtml(s, n, tid) {
  const when = n.createdAt ? fmtDay(new Date(n.createdAt)) : '';
  const posLabel = notePosLabel(n);
  const sid = esc(s.id), nid = esc(n.id);
  const tt = tid ? ' data-topic="' + esc(tid) + '"' : '';
  const imgs = (Array.isArray(n.images) && n.images.length)
    ? '<div class="nt-imgs">' + n.images.map(function (k) {
        return '<button type="button" class="nt-img-btn" data-act="note-img" data-imgkey="' + esc(k) + '">'
          + '<img class="nt-img" data-imgkey="' + esc(k) + '" alt=""></button>';
      }).join('') + '</div>'
    : '';
  return '<div class="nt-card' + (n.done ? ' is-done' : '') + (n.imp ? ' is-imp' : '') + '">'
    + '<div class="nt-top">'
    + '<button type="button" class="mini' + (n.done ? ' ok' : '') + '" data-act="note-done" data-subject="' + sid + '" data-note="' + nid + '"' + tt + ' aria-label="اتعملت">✓</button>'
    + '<button type="button" class="nt-sum" data-act="note-expand" data-subject="' + sid + '" data-note="' + nid + '"' + tt + '>'
    + '<span class="nt-sum-text">' + (n.text ? esc(n.text) : '📷 صورة' + (n.images && n.images.length > 1 ? ' ×' + n.images.length : '')) + '</span>'
    + '<span class="nt-sum-meta">' + esc(when) + esc(posLabel) + (n.done ? ' · اتعملت' : '') + '</span>'
    + '</button>'
    + '<button type="button" class="mini imp' + (n.imp ? ' is-on' : '') + '" data-act="note-imp" data-subject="' + sid + '" data-note="' + nid + '"' + tt + ' aria-label="مهمة">★</button>'
    + '<button type="button" class="mini" data-act="note-del" data-subject="' + sid + '" data-note="' + nid + '"' + tt + ' aria-label="امسح">×</button>'
    + '</div>' + imgs + '</div>';
}

// كل ملاحظة مهمة في المادة، من أي فصل أو ملف، بتظهر فوق ملاحظات المادة نفسها
function subjectImportantNotesHtml(s) {
  const seen = Object.create(null);
  const rows = [];
  const add = function (n, tid, src) {
    if (!n || !n.imp) return;
    const k = String(n.id);
    if (seen[k]) {
      // الملف أدق من الفصل: لو الملاحظة ظهرت مرتين، نسيب ليها اسم الملف
      if (src.indexOf('على ملف') === 0 && seen[k].src.indexOf('على ملف') !== 0) seen[k].src = src;
      return;
    }
    seen[k] = { n: n, tid: tid, src: src };
    rows.push(seen[k]);
  };
  notesOf(s).forEach(function (n) { add(n, null, 'على المادة'); });
  (s.topics || []).forEach(function (t) {
    const kids = childrenOf(s, t.id);
    topicNotesOf(s, t).forEach(function (n) { add(n, t.id, kids.length ? 'على فصل: ' + t.title : 'على ملف: ' + t.title); });
    kids.forEach(function (k) {
      topicNotesOf(s, k).forEach(function (n) { add(n, k.id, 'على ملف: ' + k.title); });
    });
  });
  if (!rows.length) return '';
  return '<div class="nt-imp-head"><span>مهم في المادة</span><span class="count">' + rows.length + '</span></div>'
    + rows.map(function (r) { return '<div class="nt-src">' + esc(r.src) + '</div>' + noteRowHtml(s, r.n, r.tid); }).join('');
}

// الزرار لوحده فوق، والملاحظات تحته. المهم بيتقدّم فوق الباقي.
function notesBlockHtml(s, inSheet) {
  const list = notesSorted(s);
  const pending = notesPending(s);
  const head = inSheet ? '' : '<div class="nt-head"><span class="nt-title">ملاحظات' + (list.length ? '<span class="count">' + pending + '</span>' : '') + '</span></div>';
  const add = '<button type="button" class="nt-add" data-act="note-open" data-subject="' + esc(s.id) + '">+ أضف ملاحظة</button>';
  const rows = list.length
    ? list.map(function (n) { return noteRowHtml(s, n); }).join('')
    : '<div class="nt-empty">مفيش ملاحظات لسه</div>';
  return '<div class="sc-notes">' + head + add + subjectImportantNotesHtml(s) + rows + '</div>';
}

function notesSectionHtml(s, tid, label, emptyText) {
  const all = notesListSorted(s, tid);
  const imp = all.filter(function (n) { return n.imp; });
  /* المهم بيظهر فوق في قسم «مهم»، وبيفضل مكانه في الليستة زي ما هو */
  return '<div class="pg-sec">' + esc(label) + '<span>' + all.length + '</span></div>'
    + '<button type="button" class="nt-add" data-act="note-open" data-subject="' + esc(s.id) + '" data-topic="' + esc(tid) + '">+ أضف ملاحظة</button>'
    + (all.length
      ? ((imp.length ? '<div class="nt-imp-head"><span>مهم</span><span class="count">' + imp.length + '</span></div>' + imp.map(function (n) { return noteRowHtml(s, n, tid); }).join('') : '')
        + all.map(function (n) { return noteRowHtml(s, n, tid); }).join(''))
      : '<div class="nt-empty">' + esc(emptyText) + '</div>');
}

function notesChanged(sid) {
  saveStore();
  render();
  if (ui.sheet === 'subject' && ui.reviewSubject === sid) renderReviewSheet();
  /* الملف المفتوح: العلامات على الصفحات بتتحدّث على طول من غير ما يقفله ويفتحه تاني */
  try {
    const vb = document.getElementById('viewerBody');
    if (vb && currentViewerTopic && currentViewerSubject) renderPageMarks(vb, currentViewerTopic);
  } catch (e) {}
}

/* ---------- modal windows ----------
   Anything that used to open a panel under the thing he tapped opens here instead:
   one window with a title and its own body, never a strip of controls under the row. */
/* ===== v158: مكدس تنقل واحد — كل طبقة مفتوحة (مودال/شيت/صفحة/فيور/عنصر) ليها طبقة واحدة، والرجوع بيقفلها بالترتيب ===== */
const navStack = [];
let navBackPending = 0;
function navPushLayer(kind, closeFn) {
  navStack.push({ k: kind, c: closeFn });
  try { history.pushState({ nav: navStack.length, k: kind }, ''); } catch (e) {}
}
function navTopKind() { return navStack.length ? navStack[navStack.length - 1].k : ''; }
function navHas(kind) { for (let i = 0; i < navStack.length; i++) if (navStack[i].k === kind) return true; return false; }
function navPop(kind) {
  let guard = 0;
  while (navStack.length && guard++ < 24) {
    const top = navStack[navStack.length - 1];
    const isTarget = !kind || top.k === kind;
    navStack.pop();
    try { top.c(); } catch (e) {}
    navBackPending++;
    try { history.back(); } catch (e) { navBackPending--; }
    navPendingSweep();
    if (isTarget) return true;
    if (!navHas(kind)) return true;
  }
  return false;
}
/* v282: لو history.back() ملقاش entry (أو ماجاش popstate) العدّاد كان بيفضل عالق،
   فأول ضغطة رجوع من المستخدم كانت بتتبلع والتطبيق يقفل. دلوقتي العدّاد بيتنضف لوحده. */
function navPendingSweep() {
  setTimeout(function () { if (navBackPending > 0) navBackPending--; }, 600);
}

const __hideTimers = new WeakMap();
function overlaySync() {
  /* v315: شريط أدوات العارض يبان بس لما مفيش نافذة (شيت/مودال/منتقي) مفتوحة فوقه */
  try {
    const open = ['sheetWrap', 'modalWrap', 'pickWrap'].some(function (id) {
      const e = document.getElementById(id);
      return e && !e.hidden;
    });
    document.body.classList.toggle('overlay-open', open);
  } catch (eO) {}
}
function showAnimated(wrap) {
  if (!wrap) return;
  const t = __hideTimers.get(wrap);
  if (t) { clearTimeout(t); __hideTimers.delete(wrap); }
  wrap.classList.remove('is-closing');
  wrap.hidden = false;
  overlaySync();
}
function hideAnimated(wrap, ms) {
  if (!wrap) return;
  const t = __hideTimers.get(wrap);
  if (t) clearTimeout(t);
  if (wrap.hidden) { wrap.hidden = true; overlaySync(); return; }
  wrap.classList.add('is-closing');
  const id = setTimeout(function () {
    wrap.classList.remove('is-closing');
    wrap.hidden = true;
    overlaySync();
    __hideTimers.delete(wrap);
  }, ms || 150);
  __hideTimers.set(wrap, id);
}

function hideModalVisual() {
  ui.modal = null;
  try { modalStack = []; } catch (eHM) {}
  hideAnimated(el.modalWrap, 150);
  el.modalBody.innerHTML = '';
  el.modalTitle.textContent = '';
}

/* v549: النوافذ بقت متراكبة — اللي يفتح فوق نافذة تانية ويقفل، اللي تحته بيرجع زي ما هو */
let modalStack = [];
function openModal(m) {
  try {
    const on = el.modalWrap && !el.modalWrap.hidden && ui.modal;
    if (on && m && m.kind !== 'img-edit') {
      const last = modalStack[modalStack.length - 1];
      if (!last || last !== ui.modal) modalStack.push(ui.modal);
    }
  } catch (eMS) {}
  ui.modal = m;
  renderModal();
  showAnimated(el.modalWrap);
  if (m.kind === 'topic-menu' && m.anchor) placePop(m.anchor);
  if (navTopKind() !== 'modal') navPushLayer('modal', hideModalVisual);
}

function closeModalNow() {
  /* v549: لو فيه نافذة تحتها، نرجع لها بدل ما نقفل الكل */
  let prev = null;
  try { prev = modalStack.pop() || null; } catch (eMC) { prev = null; }
  if (prev) {
    ui.modal = prev;
    try { renderModal(); showAnimated(el.modalWrap); } catch (eMR) {}
    return;
  }
  hideModalVisual();
  if (navHas('modal')) navPop('modal');
}

function closeModal() { closeModalNow(); }

/* v282: قايمة «⋯» بقت بوبوفر صغير جنب الزرار بدل نافذة في النص */
function placePop(a) {
  const wrap = el.modalWrap;
  const box = wrap && wrap.querySelector('.modal');
  if (!box || !a) return;
  const W = window.innerWidth || 412, H = window.innerHeight || 915;
  const pw = Math.min(216, W - 20);
  box.style.width = pw + 'px';
  box.style.maxHeight = Math.round(H - 24) + 'px';
  let left = a.left + a.width / 2 - pw / 2;
  left = Math.max(10, Math.min(left, W - pw - 10));
  let top = a.bottom + 8;
  box.style.left = Math.round(left) + 'px';
  box.style.top = Math.round(top) + 'px';
  const h = box.getBoundingClientRect().height;
  if (top + h > H - 12) top = Math.max(12, a.top - h - 8);
  box.style.top = Math.round(top) + 'px';
  box.style.setProperty('--ax', Math.round(Math.max(14, Math.min(pw - 14, a.left + a.width / 2 - left))) + 'px');
}

function modalWhere(s, t) {
  if (!t) return s ? ('على ' + s.title) : '';
  return (childrenOf(s, t.id).length ? 'على فصل: ' : 'على ملف: ') + t.title;
}

function mItem(act, label, sub, attrs, cls) {
  return '<button type="button" class="m-item' + (cls ? ' ' + cls : '') + '" data-act="' + act + '"' + (attrs || '') + '>'
    + '<span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</button>';
}

/* v558: دوسة مطولة على صورة في الملاحظة = نقل / حذف / علمها مهمة */
function wireImgLong(scope) {
  try {
    const btns = (scope || el.modalBody).querySelectorAll('.nt-img-btn');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (b.dataset.longWired) continue;
      b.dataset.longWired = '1';
      let tmr = 0;
      const start = function () {
        tmr = setTimeout(function () {
          tmr = 0;
          window.__imgLongFired = true;
          const key = b.getAttribute('data-imgkey') || '';
          openModal({ kind: 'img-menu', key: key, sid: (ui.modal && ui.modal.sid) || '', tid: (ui.modal && ui.modal.tid) || '', nid: (ui.modal && ui.modal.nid) || '' });
        }, 520);
      };
      const stop = function () { if (tmr) { clearTimeout(tmr); tmr = 0; } };
      b.addEventListener('pointerdown', start);
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointerleave', stop);
      b.addEventListener('pointercancel', stop);
    }
  } catch (e) {}
}

function renderModal() {
  const m = ui.modal;
  if (!m) { el.modalWrap.hidden = true; return; }
  /* v551: الشاشة الكاملة للمحرر بس — أي نافذة تانية بترجع عادية */
  try { const bx0 = el.modalBody.closest('.modal'); if (bx0) bx0.classList.remove('is-full'); } catch (eFX) {}
  if (m.kind === 'confirm') {
    el.modalTitle.textContent = m.title || 'تأكيد';
    /* v482: نص الإشعار كامل وبخط مقروء جوه الرسالة، مش سطر صغير مقطوع */
    el.modalBody.innerHTML = '<div class="na-text">' + esc(m.text || '') + '</div>'
      + '<div class="m-actions"><button type="button" class="btn primary danger" data-act="confirm-yes">' + esc(m.yes || 'أيوه') + '</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
    return;
  }
  if (m.kind === 'notif-view') {
    el.modalTitle.textContent = m.title || T('إشعار', 'Notification');
    el.modalBody.innerHTML = '<div class="m-sub">' + esc(m.text || '') + '</div>'
      + (m.ts ? '<div class="nv-when">' + esc(notifWhen(m.ts)) + '</div>' : '')
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="modal-close">' + T('تم', 'Done') + '</button></div>';
    return;
  }
  if (m.kind === 'notif-ask') {
    const relCur = m.rel ? ((notifLoad().filter(function (x) { return String(x.id) === String(m.nid); })[0] || {}).relAns || '') : '';
    const it0 = find(m.iid) || {};
    const isDone0 = !!it0.done;
    const isNo0 = !isDone0 && !!it0.answerNoAt;
    el.modalTitle.textContent = m.title || T('إشعار', 'Notification');
    el.modalBody.innerHTML = '<div class="m-sub">' + esc(m.text || '') + '</div>'
      + (m.ts ? '<div class="nv-when">' + esc(notifWhen(m.ts)) + '</div>' : '')
      + (m.rel
        ? ('<div class="nv-ask">' + T('التعديل ده شغال عندك؟', 'Does this update work for you?') + '</div>'
          + '<div class="nv-ans-row">'
          + '<button type="button" class="btn primary nv-ans is-yes' + (relCur === 'ok' ? ' is-on' : '') + '" data-act="rel-ans" data-val="ok" data-nid="' + esc(m.nid || '') + '">' + T('تم', 'Done') + '</button>'
          + '<button type="button" class="btn ghost nv-ans is-no' + (relCur === 'no' ? ' is-on' : '') + '" data-act="rel-ans" data-val="no" data-nid="' + esc(m.nid || '') + '">' + T('لم يتم', 'Not done') + '</button>'
          + '</div>')
        : ('<div class="nv-ask">' + T('الحاجة دي اتعملت؟', 'Was this done?') + '</div>'
          + '<div class="nv-ans-row">'
          + '<button type="button" class="btn primary nv-ans is-yes' + (isDone0 ? ' is-on' : '') + '" data-act="notif-answer" data-ans="done" data-iid="' + esc(m.iid) + '" data-nid="' + esc(m.nid || '') + '">' + T('تم', 'Done') + '</button>'
          + '<button type="button" class="btn ghost nv-ans is-no' + (isNo0 ? ' is-on' : '') + '" data-act="notif-answer" data-ans="open" data-iid="' + esc(m.iid) + '" data-nid="' + esc(m.nid || '') + '">' + T('لم يتم', 'Not done') + '</button>'
          + '</div>'))
      + (m.rel ? '' : '<div class="m-actions"><button type="button" class="btn ghost" data-act="notif-open-item" data-iid="' + esc(m.iid) + '">' + T('افتح الحاجة', 'Open the task') + '</button></div>')
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">' + T('إغلاق', 'Close') + '</button></div>';
    return;
  }
  if (m.kind === 'mng-name') {
    el.modalTitle.textContent = m.label || 'تغيير الاسم';
    el.modalBody.innerHTML = '<div class="m-sub">' + esc(m.where || '') + '</div>'
      + '<input class="m-input" type="text" data-mng-input data-focus value="' + esc(m.value || '') + '" autocomplete="off">'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="mng-name-save"' + (m.sid ? ' data-subject="' + esc(m.sid) + '"' : '') + (m.tid ? ' data-topic="' + esc(m.tid) + '"' : '') + '>حفظ</button></div>';
    const fi = el.modalBody.querySelector('[data-focus]');
    if (fi) setTimeout(function () { try { fi.focus(); fi.select(); } catch (e) {} }, 60);
    return;
  }
  if (m.kind === 'share-in') {
    const subs = (reviewState().subjects || []).filter(function (x) { return x && x.id; });
    if (!subs.length) { closeModalNow(); snack('لسه مفيش مواد', null); return; }
    let sid0 = m.sid || subs[0].id;
    let s0 = null;
    for (let i = 0; i < subs.length; i++) if (subs[i].id === sid0) s0 = subs[i];
    if (!s0) { s0 = subs[0]; sid0 = s0.id; }
    const tops = (s0.topics || []).filter(function (t) { return t && t.id; });
    const tid0 = m.tid || (tops[0] && tops[0].id) || '';
    el.modalTitle.textContent = 'صورة جاية من تطبيق تاني';
    let h = '<div class="m-sub">' + esc(mtShareCount() + ' صورة · اختار تحطها فين') + '</div>';
    h += '<div class="share-thumbs">' + mtShareThumbs() + '</div>';
    h += '<label class="field"><span>المادة</span><select id="shSubject">' + subs.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === sid0 ? ' selected' : '') + '>' + esc(x.title || x.course || '') + '</option>';
    }).join('') + '</select></label>';
    h += '<label class="field"><span>الفصل / المحاضرة</span><select id="shTopic">' + (tops.length ? tops.map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (t.id === tid0 ? ' selected' : '') + '>' + esc(t.title || '') + '</option>';
    }).join('') : '<option value="">بدون</option>') + '</select></label>';
    if (m.pick) {
      const list = tid0 ? (noteListFor(s0, tid0) || []) : [];
      h += '<div class="m-sub">اختار الملاحظة اللي الصورة تتضاف عليها</div>';
      h += list.length ? list.map(function (n) {
        return '<button type="button" class="m-item" data-act="share-note" data-subject="' + esc(sid0) + '" data-topic="' + esc(tid0) + '" data-note="' + esc(n.id) + '">' + esc(n.text || '') + '</button>';
      }).join('') : '<div class="m-sub">مفيش ملاحظات في الفصل ده</div>';
      h += '<div class="m-actions"><button type="button" class="btn ghost" data-act="share-back">رجوع</button></div>';
    } else {
      h += '<div class="m-actions"><button type="button" class="btn primary" data-act="share-new">ملاحظة جديدة بالصورة</button></div>';
      h += '<div class="m-actions"><button type="button" class="btn ghost" data-act="share-existing">ضيفها على ملاحظة موجودة</button></div>';
    }
    el.modalBody.innerHTML = h;
    return;
  }
  if (m.kind === 'note-view') {
    setTimeout(function () { try { wireImgLong(el.modalBody); } catch (e) {} }, 30);
  }
  if (m.kind === 'img-edit') {
    try { const bx = el.modalBody.closest('.modal'); if (bx) bx.classList.add('is-full'); } catch (eF0) {}
    el.modalTitle.textContent = 'تعديل الصورة';
    el.modalBody.innerHTML = ieBodyHtml();
    iePaint();
    return;
  }
  if (m.kind === 'sync-what') {
    el.modalTitle.textContent = 'حالة الرفع';
    el.modalBody.innerHTML = syncWhatHtml();
    return;
  }
  if (m.kind === 'sync-info') {
    el.modalTitle.textContent = 'النسخ على درايف';
    const p = m.payload || syncPayload();
    const kb = Math.max(1, Math.round(JSON.stringify(p).length / 1024));
    const d = p.device;
    const sumLine = p.counts.subjects + ' مادة · ' + p.counts.topics + ' ملف وفصل · ' + p.counts.notes + ' ملاحظة · ' + p.counts.images + ' صورة · ' + kb + ' كيلو';
    el.modalBody.innerHTML = '<div class="m-sub">اللي بيترفع من الموبايل: ملاحظاتك والرسم والنص اللي على الصفحات. ملفات الـPDF والفيديو نفسها مش بتترفع — أصلها على تيمز.</div>'
      /* الحالة وبعدها الزرار: ده اللي بيعمله كل يوم */
      + '<div class="label">آخر رفع</div>'
      + '<div class="sub" id="syncLastState">' + esc(syncLastLine()) + '</div>'
      + (syncUrlGet() ? '<div class="m-actions"><button type="button" class="btn primary" data-act="sync-upload">ارفع دلوقتي</button></div>' : '')
      + '<div class="m-sub" id="syncUpMsg">' + esc((ui.sync && ui.sync.msg) || '') + '</div>'
      + (ui.sync && ui.sync.busy ? '<div class="m-actions"><button type="button" class="btn ghost danger" data-act="sync-cancel">قف الرفع</button></div>' : '')
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="sync-what">شوف إيه اللي اترفع وإيه اللي لسه</button></div>'
      + '<div class="m-sep"></div>'
      + '<div class="label">اللي هيتحفظ من الجهاز ده</div>'
      + '<div class="sync-rows"><div class="sync-row"><span>المجموع</span><b>' + esc(sumLine) + '</b></div></div>'
      + '<div class="m-sub">الصور بتترفع لوحدها وبحجمها الكامل بعد كده (وتقدر تخليها على الواي فاي بس).</div>'
      + '<div class="m-sep"></div>'
      + '<div class="label">الإعداد — مرة واحدة</div>'
      + '<div class="sub" id="syncUrlState">' + (syncUrlGet() ? 'الرابط متسجل ✓ · ' + esc(syncTestLine()) : 'مفيش رابط متسجل — الصق الرابط اللي هيطلع لك من Apps Script') + '</div>'
      + '<input class="m-input" id="syncUrl" type="password" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec">'
      + '<div class="m-actions">'
      + '<button type="button" class="btn primary" data-act="sync-url-save">احفظ الرابط</button>'
      + '<button type="button" class="btn ghost" data-act="sync-url-test">اختبر الاتصال</button>'
      + '</div>'
      + (syncUrlGet() ? '<div class="m-actions"><button type="button" class="btn ghost danger" data-act="sync-url-del">امسح الرابط من الجهاز</button></div>' : '')
      + '<div class="m-sub" id="syncUrlMsg"></div>'
      + '<div class="label">مفتاح الحماية</div>'
      + syncKeyUi()
      + '<div class="m-sep"></div>'
      + '<div class="label">تفاصيل الجهاز</div>'
      + '<div class="sync-rows">'
      + '<div class="sync-row"><span>الجهاز</span><b>' + esc(deviceLabel(d)) + '</b></div>'
      + '<div class="sync-row"><span>رقم الجهاز</span><b>' + esc(d.id) + '</b></div>'
      + '</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">تمام</button></div>';
    return;
  }
  if (m.kind === 'extra-add') {
    const d = ui.extraDraft || (ui.extraDraft = { day: ui.ttDay || ttDayKey(new Date()), from: '', to: '', s: '', p: '', grp: '' });
    el.modalBody.innerHTML = '<div class="m-sub">حصة بتحضرها مع مجموعة تانية. هتظهر بلون مميز وخط فوقها وتحتها، وتحت توجل «اخفي الحصص الإضافية».</div>'
      + '<div class="tt-chips" style="padding:0 0 8px">' + TT_DAYS.map(function (x) { return '<button type="button" class="tt-chip' + (x.k === d.day ? ' is-on' : '') + '" data-act="extra-day" data-day="' + x.k + '">' + x.n + '</button>'; }).join('') + '</div>'
      + '<input class="m-input" data-x="s" type="text" placeholder="اسم الحصة" autocomplete="off" value="' + esc(d.s || '') + '">'
      + '<div style="display:flex;gap:8px"><input class="m-input" data-x="from" type="time" value="' + esc(d.from || '') + '"><input class="m-input" data-x="to" type="time" value="' + esc(d.to || '') + '"></div>'
      + '<input class="m-input" data-x="p" type="text" placeholder="القاعة" autocomplete="off" value="' + esc(d.p || '') + '">'
      + '<input class="m-input" data-x="grp" type="text" placeholder="اسم المجموعة (اختياري)" autocomplete="off" value="' + esc(d.grp || '') + '">'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="extra-save">احفظ الحصة</button></div>';
    el.modalTitle.textContent = 'حصة إضافية';
    return;
  }
  /* v512: استيراد الدرجات — لصق كود أو اختيار ملف، كله محلي على الجهاز */
  if (m.kind === 'grade-import') {
    el.modalTitle.textContent = 'استيراد درجات';
    el.modalBody.innerHTML = '<div class="m-sub">الصق كود الدرجات اللي جالك، أو اختار ملف. بيتحفظ على جهازك بس ومش بيتبعت لحاجة.</div>'
      + '<textarea class="m-input gi-paste" id="giPaste" rows="4" spellcheck="false" placeholder="الصق الكود هنا"></textarea>'
      + '<label class="gi-pick"><span class="gi-pick-t">أو اختار ملف</span><span class="gi-fname" id="giFname">مفيش ملف</span><input type="file" id="giFile" accept=".json,.txt,application/json,text/plain"></label>'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="grade-import-apply">طبّق</button></div>';
    gradeImportWire();
    return;
  }
  /* v522: خطة الأيام — كل يوم بمادته وشباتره */
  if (m.kind === 'plan-days') {
    el.modalTitle.textContent = 'خطة الأيام';
    el.modalBody.innerHTML = '<div class="m-sub">كل يوم بمادته وشباتره: الأقرب امتحاناً بياخد أكبر عدد أيام، واللي بعده بياخد يومين قبل امتحانه، وآخر يوم لكل مادة مراجعة.</div>'
      + crossTimelineHtml(0)
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">تمام</button></div>';
    return;
  }
  if (m.kind === 'plan-day') {
    const day = crossPlan().filter(function (x) { return x.date === m.date; })[0];
    const sD = day ? reviewSubject(day.sid) : null;
    const chs = day ? crossDayChapters(day) : [];
    el.modalTitle.textContent = day ? planDayLabel(day.date) : 'اليوم';
    el.modalBody.innerHTML = '<div class="m-sub">' + esc(sD ? sD.title : '') + (day && day.kind === 'review' ? ' · مراجعة' : '') + '</div>'
      + (chs.length ? '<div class="tl">' + chs.map(function (c) {
        const pct = leafPct(c);
        return '<button type="button" class="tl-st' + (pct >= 100 ? ' is-done' : '') + '" data-act="plan-chapter" data-topic="' + esc(c.id) + '" data-subject="' + esc(day.sid) + '">'
          + '<i class="tl-dot"></i><span class="tl-body"><b class="tl-when">' + esc(c.title) + '</b>'
          + '<span class="tl-what">' + pct + '% · ' + ((c.children || []).length) + ' ملف</span></span><i class="tl-go">›</i></button>';
      }).join('') + '</div>' : '<div class="mplan-line">مفيش شباتر في اليوم ده</div>')
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">تمام</button></div>';
    return;
  }
  /* v506: جدول المراجعة الشامل مش تابع لمادة واحدة — بيتعرض قبل شرط المادة */
  if (m.kind === 'plan-all') {
    el.modalTitle.textContent = 'جدول المراجعة';
    el.modalBody.innerHTML = '<div class="m-sub">كل مادة ليها لفاتها — مراجعة أولى، لفة قبل الفاينل، وآخر لفة. مش أيام متتالية.</div>'
      + globalTimelineHtml(0)
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">تمام</button></div>';
    return;
  }
  if (m.kind === 'data-clear') {
    el.modalTitle.textContent = 'امسح بيانات';
    el.modalBody.innerHTML = '<div class="m-sub">علّم على اللي عايز تمسحه. المسح من جهازك ومن حسابك — مفيش رجوع بعد التأكيد.</div>'
      + '<div class="m-list">'
      + [['tasks', 'المهام'], ['notes', 'الملاحظات'], ['timetable', 'الجدول'], ['grades', 'الدرجات'],
         ['files', 'الملفات المحفوظة'], ['subjects', 'المواد والفصول'], ['all', 'كل حاجة']].map(function (k) {
          return '<label class="m-note-row" style="cursor:pointer">'
            + '<input type="checkbox" data-clear="' + k[0] + '" style="width:20px;height:20px;flex:0 0 auto;accent-color:var(--accent)">'
            + '<span class="m-item" style="border:0;background:none"><span>' + k[1] + '</span></span></label>';
        }).join('')
      + '</div>'
      + '<div class="m-actions"><button type="button" class="btn primary danger" data-act="data-clear-go">امسح المحدد</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
    return;
  }
  if (m.kind === 'review-order') {
    el.modalTitle.textContent = 'ترتيب المواد';
    const ord = reviewSubjectsOrdered();
    el.modalBody.innerHTML = '<div class="m-sub">اسحب أي مادة من المقبض عشان ترتبها زي ما تحب. لو مسحت ترتيبك، بيرجع لترتيب ميعاد الفاينل.</div>'
      + '<div class="m-list" id="revOrderList">' + ord.map(function (s0) {
          const ts = reviewExamTs(s0);
          const when = isFinite(ts) ? fmtDay(new Date(ts)) : 'ميعاد الفاينل مش متسجل';
          return '<div class="m-note-row" data-subject="' + esc(subjKeyOf(s0)) + '">'
            + '<span class="m-grab" aria-label="اسحب للترتيب">&#9776;</span>'
            + '<span class="m-item"><span dir="auto">' + esc(s0.title || '') + '</span><small>' + esc(when) + '</small></span>'
            + '</div>';
        }).join('') + '</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="review-order-reset">رجّع ترتيب الفاينل</button></div>';
    setTimeout(function () { try { wireReviewOrder(); } catch (e) {} }, 30);
    return;
  }
  const s = reviewSubject(m.sid);
  if (!s) { closeModalNow(); return; }
  const sidA = ' data-subject="' + esc(s.id) + '"';
  const tidA = m.tid ? ' data-topic="' + esc(m.tid) + '"' : '';
  let title = '';
  let body = '';

  if (m.kind === 'note-new') {
    const t = m.tid ? topicById(s, m.tid) : null;
    title = 'ملاحظة جديدة';
    const posTxt = m.pos ? (m.pos.page ? ' · صفحة ' + m.pos.page : (typeof m.pos.t === 'number' ? ' · عند ' + fmtClock(m.pos.t) : '')) : '';
    body = '<div class="m-sub">' + esc(modalWhere(s, t) + posTxt) + '</div>'
      + '<input class="m-input" data-note-input data-focus type="text" placeholder="اكتب الملاحظة في سطر" autocomplete="off" value="' + esc(m.text || '') + '">'
      + '<input class="m-input" data-note-detail type="text" placeholder="تفصيلة (اختياري)" autocomplete="off" value="' + esc(m.detail || '') + '">'
      + ((ui.noteDraftImgs && ui.noteDraftImgs.length)
        ? '<div class="m-draft-imgs">' + ui.noteDraftImgs.map(function (d, i) {
            return '<span class="m-draft-img"><img src="' + d.url + '" alt=""><button type="button" data-act="note-attach-del" data-i="' + i + '" aria-label="شيل">✕</button></span>';
          }).join('') + '</div>'
        : '')
      + '<button type="button" class="m-flag' + (m.imp ? ' is-on' : '') + '" data-act="note-imp-draft">★ ' + (m.imp ? 'مهمة' : 'علّمها مهمة') + '</button>'
      + '<div class="m-actions">'
      + '<button type="button" class="btn primary" data-act="note-add"' + sidA + tidA + '>أضف الملاحظة</button>'
      + '<button type="button" class="btn ghost" data-act="note-attach"' + sidA + tidA + '>أضف صورة</button>'
      + '</div>'
      + '<div class="m-actions">'
      + '<button type="button" class="btn ghost" data-act="note-draft-snip"' + sidA + tidA + '>أضف مقتطف من الصفحة</button>'
      + '</div>'
      + '<div class="m-actions">'
      + '<button type="button" class="btn ghost" data-act="note-camera"' + sidA + tidA + '>صورة بالكاميرا</button>'
      + '<button type="button" class="btn ghost" data-act="note-photo"' + sidA + tidA + '>صورة لوحدها</button>'
      + '</div>';
  } else if (m.kind === 'confirm') {
    title = m.title || 'تأكيد';
    body = '<div class="m-sub">' + esc(m.text || '') + '</div>'
      + '<div class="m-actions"><button type="button" class="btn primary danger" data-act="confirm-yes">' + esc(m.yes || 'أيوه') + '</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
  } else if (m.kind === 'img-menu') {
    title = 'الصورة';
    const cnt = imgRefs(m.key || '').length;
    body = '<div class="m-list">'
      + '<button type="button" class="m-item" data-act="img-move" data-imgkey="' + esc(m.key || '') + '"><span>نقل لملاحظة تانية</span></button>'
      + '<button type="button" class="m-item" data-act="img-del-ask" data-imgkey="' + esc(m.key || '') + '"><span>حذف</span></button>'
      + '<button type="button" class="m-item" data-act="img-imp" data-imgkey="' + esc(m.key || '') + '"><span>علمها مهمة</span></button>'
      + '</div>'
      + '<div class="m-sub">الصورة متخزنة مرة واحدة، وموجودة في ' + cnt + ' ملاحظة.</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
  } else if (m.kind === 'img-del-ask') {
    title = 'تحذف الصورة؟';
    const cnt2 = imgRefs(m.key || '').length;
    body = '<div class="m-sub">الصورة موجودة في ' + cnt2 + ' ملاحظة.</div>'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="img-del-one" data-imgkey="' + esc(m.key || '') + '" data-sid="' + esc(m.sid || '') + '" data-tid="' + esc(m.tid || '') + '" data-nid="' + esc(m.nid || '') + '">من الملاحظة دي بس</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost danger" data-act="img-del-all" data-imgkey="' + esc(m.key || '') + '">حذف نهائي من كل الملاحظات</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
  } else if (m.kind === 'img-move') {
    title = 'تنقلها فين؟';
    const rev0 = reviewState();
    let rows = '';
    (rev0.subjects || []).forEach(function (sub) {
      (sub.topics || []).forEach(function (tp) {
        (noteListFor(sub, tp.id) || []).forEach(function (n) {
          if (!n || String(n.id) === String(m.nid || '')) return;
          rows += '<button type="button" class="m-item" data-act="img-move-go" data-imgkey="' + esc(m.key || '') + '" data-sid="' + esc(sub.id) + '" data-tid="' + esc(tp.id || '') + '" data-nid="' + esc(n.id) + '" data-from-sid="' + esc(m.sid || '') + '" data-from-tid="' + esc(m.tid || '') + '" data-from-nid="' + esc(m.nid || '') + '">'
            + '<span>' + esc((sub.title || sub.course || '') + ' · ' + (n.text || 'ملاحظة').slice(0, 28)) + '</span></button>';
        });
      });
    });
    body = rows ? ('<div class="m-list">' + rows + '</div>') : '<div class="m-sub">مفيش ملاحظات تانية</div>';
    body += '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
  } else if (m.kind === 'img-share') {
    title = 'مشاركة الصورة';
    const hasOrig = !!m.key && !!imgOrigCache[m.key];
    body = '<div class="m-sub">' + (hasOrig
        ? 'تقدر تبعت الصورة بالرسم والنص اللي انت ضفتهم، أو زي ما هي من غيرهم.'
        : 'الصورة هتتبعت زي ما هي.') + '</div>'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="img-share-go" data-with="1">الصورة بالرسم</button></div>'
      + (hasOrig ? '<div class="m-actions"><button type="button" class="btn ghost" data-act="img-share-go" data-with="0">الصورة من غير الرسم</button></div>' : '')
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
  } else if (m.kind === 'share-file') {
    title = 'مشاركة الملف';
    const hasPageInk = inkGet(Math.max(0, (currentViewerPage || 1) - 1)).length > 0;
    const anyInk = viewerAnyInk();
    body = '<div class="m-sub">' + (anyInk
        ? 'تقدر تبعت الملف كامل بالرسم اللي انت رسمته مدموج على صفحاته، أو الملف زي ما هو من غير رسم. ولو انت واقف على صفحة عليها رسم، تقدر تشارك الصفحة دي لوحدها.'
        : 'المشاركة بتبعت الملف كامل. ولو انت واقف على صفحة عليها رسم، تقدر تشارك الصفحة دي لوحدها.') + '</div>'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="share-file-plain">' + (anyInk ? 'الملف كامل بالرسم' : 'الملف كامل (PDF)') + '</button></div>'
      + (anyInk ? '<div class="m-actions"><button type="button" class="btn ghost" data-act="share-file-orig">الملف كامل من غير الرسم</button></div>' : '')
      + (hasPageInk ? '<div class="m-actions"><button type="button" class="btn ghost" data-act="share-file-page">الصفحة اللي انا عليها بس</button></div>' : '')
      + '<div class="m-sub" style="margin-top:8px">الملف بينزل بنفس اسمه في تيمز + «المطلوب مني». الصفحة لوحدها بتطلع صورة PNG بالرسم اللي عليها.</div>';
  } else if (m.kind === 'mng-row-menu') {
    const t = m.tid ? topicById(s, m.tid) : null;
    const isSub = m.rowKind === 'sub';
    title = isSub ? (s.title || 'المادة') : ((t && t.title) || 'العنصر');
    const sidAttr = ' data-subject="' + esc(s.id) + '"';
    const tidAttr = m.tid ? ' data-topic="' + esc(m.tid) + '"' : '';
    body = '<div class="m-sub">' + esc(isSub ? 'المادة' : (m.rowKind === 'chap' ? 'فصل' : 'ملف')) + '</div>'
      + '<div class="m-list">'
      + '<button type="button" class="m-item" data-act="' + (isSub ? 'mng-sub-ren' : 'mng-top-ren') + '"' + sidAttr + tidAttr + '>تعديل الاسم</button>'
      + (m.rowKind === 'chap' ? '<button type="button" class="m-item" data-act="mng-file-add"' + sidAttr + tidAttr + '>أضف ملف للفصل</button>' : '')
      + '<button type="button" class="m-item" data-act="' + (isSub ? 'mng-sub-del' : 'mng-top-del') + '"' + sidAttr + tidAttr + '>امسح</button>'
      + '</div>';
  } else if (m.kind === 'mng-new-chap') {
    title = 'فصل جديد';
    body = '<div class="m-sub">' + esc(s.title || '') + '</div>'
      + '<input class="m-input" type="text" data-chap-input data-focus placeholder="اسم الفصل" autocomplete="off">'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="mng-chap-create" data-subject="' + esc(s.id) + '">أضف الفصل</button></div>';
  } else if (m.kind === 'page-notes') {
    const t = m.tid ? topicById(s, m.tid) : null;
    const list = (noteListFor(s, m.tid || null) || []).filter(function (n) { return n && n.pos && Number(n.pos.page) === Number(m.page); });
    title = 'ملاحظات صفحة ' + m.page;
    body = '<div class="m-sub">' + esc(modalWhere(s, t)) + '</div>'
      + '<div class="m-list" id="noteOrderList" data-page="' + Number(m.page) + '">' + list.map(function (n) {
          return '<div class="m-note-row" data-note="' + esc(n.id) + '">'
            + '<span class="m-grab" aria-label="اسحب للترتيب">&#9776;</span>'
            + '<button type="button" class="m-item" data-act="note-open-one" data-subject="' + esc(s.id) + '"' + (m.tid ? ' data-topic="' + esc(m.tid) + '"' : '') + ' data-note="' + esc(n.id) + '">'
            + '<span dir="auto">' + esc(n.text || '📷 صورة') + '</span>'
            + (n.imp ? '<span>★</span>' : '') + '</button>'
            + '</div>';
        }).join('') + '</div>'
      + '<div class="set-row"><div class="sub">اسحب الصف من المقبض عشان ترتب ملاحظات الصفحة، والترتيب هو ترتيب العلامات على الصفحة. ولنقل ملاحظة لصفحة تانية: دوسة طويلة على علامتها واسحبها.</div></div>';
    noteOrderWire = { sid: s.id, tid: m.tid || null, page: Number(m.page) };
  } else if (m.kind === 'note-move') {
    const n = noteByIdIn(noteListFor(s, m.tid || null), m.nid);
    const cur = (n && n.pos && n.pos.page) ? Number(n.pos.page) : 1;
    title = 'انقل الملاحظة لصفحة';
    body = '<div class="m-sub">' + esc(modalWhere(s, m.tid ? topicById(s, m.tid) : null)) + '</div>'
      + '<input class="m-input" type="number" min="1" inputmode="numeric" data-move-input data-focus value="' + cur + '" aria-label="رقم الصفحة">'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="note-move-save"' + (m.tid ? ' data-topic="' + esc(m.tid) + '"' : '') + ' data-note="' + esc(m.nid) + '" data-subject="' + esc(s.id) + '">انقل</button></div>';
  } else if (m.kind === 'chapter-save') {
    const c = m.tid ? topicById(s, m.tid) : null;
    if (!c) { closeModalNow(); return; }
    const files = chapterFilesOf(s, c);
    title = 'حفظ ملفات الفصل';
    body = '<div class="m-sub">' + esc(modalWhere(s, c)) + '</div>'
      + (files.length
        ? '<div class="m-checks">' + files.map(function (k) {
            const on = hasLocal(k);
            return '<label class="m-check"><input type="checkbox" data-chap-file="' + esc(k.id) + '"' + (on ? ' disabled' : '') + '>'
              + '<span>' + esc(k.title || baseName(k.path) || 'ملف') + (on ? ' · محفوظ على الجهاز' : '') + '</span></label>';
          }).join('') + '</div>'
        : '<div class="m-sub">مفيش ملفات مربوطة بالفصل ده. جرّب «من ملفات التليفون».</div>')
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="chap-save-go"' + sidA + tidA + '>احفظ المحدد</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="chap-save-pick"' + sidA + tidA + '>من ملفات التليفون</button></div>'
      + '<div class="m-sub" style="margin-top:8px">علّم على اللي عايزه بس، والباقي مش هينزل.</div>';
  } else if (m.kind === 'page-menu') {
    title = 'صفحة ' + ((m.page || 0) + 1);
    body = '<div class="m-sub">' + esc(modalWhere(s, m.tid ? topicById(s, m.tid) : null)) + '</div>'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="page-save-gallery" data-page="' + (m.page || 0) + '">احفظ الصفحة في معرض التليفون</button></div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="page-share" data-page="' + (m.page || 0) + '">شارك الصفحة</button></div>'
      + '<div class="m-sub" style="margin-top:8px">الصفحة بتتحفظ في المعرض جوه مجلد باسم المادة. لو المعرض مش بيحفظ، استخدم «شارك الصفحة» واختار منه تطبيق الصور وبعدين حفظ.</div>';
  } else if (m.kind === 'img-source') {
    const nS = noteByIdIn(noteListFor(s, m.tid || null), m.nid);
    if (!nS) { closeModalNow(); return; }
    title = 'صورة للملاحظة';
    const nSA = ' data-note="' + esc(nS.id) + '"';
    const sA2 = ' data-subject="' + esc(s.id) + '"' + (m.tid ? ' data-topic="' + esc(m.tid) + '"' : '');
    body = '<div class="m-sub">' + esc(modalWhere(s, m.tid ? topicById(s, m.tid) : null)) + '</div>'
      + '<div class="m-list">'
      + '<button type="button" class="m-item" data-act="img-src-camera"' + sA2 + nSA + '><span>صورة بالكاميرا</span></button>'
      + '<button type="button" class="m-item" data-act="img-src-gallery"' + sA2 + nSA + '><span>من معرض الصور</span></button>'
      + '<button type="button" class="m-item" data-act="img-src-files"' + sA2 + nSA + '><span>من الملفات</span></button>'
      + '</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">إلغاء</button></div>';
  } else if (m.kind === 'crop') {
    title = 'المقتطف';
    body = '<div class="m-sub">' + esc(m.where || '') + '</div>'
      + '<div class="crop-wrap"><canvas id="cropCanvas"></canvas></div>'
      + '<div class="m-actions">'
      + '<button type="button" class="btn ghost" data-act="crop-undo">امسح آخر خط</button>'
      + '<button type="button" class="btn ghost" data-act="crop-clear">امسح الكل</button>'
      + '</div>'
      + '<div class="m-actions">'
      + (pendingCrop && pendingCrop.draft
        ? '<button type="button" class="btn primary" data-act="crop-draft">حط المقتطف في الملاحظة</button>'
        : (pendingCrop && pendingCrop.attachNote
          ? '<button type="button" class="btn primary" data-act="crop-attach">ضيف المقتطف للملاحظة</button>'
          : '<button type="button" class="btn primary" data-act="crop-save">احفظ المقتطف في ملاحظة</button>'))
      + '<button type="button" class="btn ghost" data-act="crop-share">شارك</button>'
      + '</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="crop-gallery">احفظ في معرض التليفون</button></div>';
  } else if (m.kind === 'note-view' || m.kind === 'note-edit') {
    const t = m.tid ? topicById(s, m.tid) : null;
    const n = noteByIdIn(noteListFor(s, m.tid), m.nid);
    if (!n) { closeModalNow(); return; }
    lastNoteCtx = { sid: s.id, tid: m.tid || null, nid: n.id };
    const when = n.createdAt ? fmtDay(new Date(n.createdAt)) : '';
    const nA = ' data-note="' + esc(n.id) + '"';
    if (m.kind === 'note-edit') {
      title = 'تعديل الملاحظة';
      body = '<div class="m-sub">' + esc(modalWhere(s, t)) + '</div>'
        + '<input class="m-input" data-note-edit data-focus type="text" value="' + esc(n.text || '') + '">'
        + '<input class="m-input" data-note-edit-detail type="text" value="' + esc(n.detail || '') + '" placeholder="تفصيلة (اختياري)">'
        + '<div class="m-actions">'
        + '<button type="button" class="btn primary" data-act="note-save"' + sidA + tidA + nA + '>حفظ</button>'
        + '<button type="button" class="btn ghost" data-act="note-back"' + sidA + tidA + nA + '>رجوع</button>'
        + '</div>';
    } else {
      title = 'الملاحظة';
      const hideD = prefs.noteDetails === 'hide' && !ui.noteExpanded;
      body = '<div class="m-sub">' + esc(modalWhere(s, t)) + '</div>'
        + '<div class="m-note-text">' + esc(n.text || '📷 صورة') + '</div>'
        + (hideD
          ? '<div class="m-actions"><button type="button" class="btn ghost" data-act="note-show-details">اعرض التفاصيل والصور</button></div>'
          : ((n.detail ? '<div class="m-note-detail">' + esc(n.detail) + '</div>' : '')
        + ((Array.isArray(n.images) && n.images.length)
          ? '<div class="nt-imgs">' + n.images.map(function (k) {
              const tsI = n.imgT && typeof n.imgT[k] === 'number' ? n.imgT[k] : null;
              return '<button type="button" class="nt-img-btn" data-act="note-img" data-imgkey="' + esc(k) + '">'
                + '<img class="nt-img" data-imgkey="' + esc(k) + '" alt="">'
                + (tsI === null ? '' : '<i class="nt-img-t">' + esc(fmtClock(tsI)) + '</i>')
                + '</button>';
            }).join('') + '</div>'
          : '')
        + ''))
        + ((m.fromVideo && document.querySelector('#viewerBody video'))
          ? '<div class="m-actions"><button type="button" class="btn ghost" data-act="note-shot-add"' + sidA + tidA + nA + '>زوّد لقطة من الفيديو دلوقتي</button></div>'
          : '')
        + '<div class="m-note-meta">' + esc(when) + (n.done ? ' · اتعملت' : '') + (n.imp ? ' · ★ مهمة' : '') + '</div>'
        + '<div class="m-actions">'
        + '<button type="button" class="btn primary" data-act="note-edit"' + sidA + tidA + nA + '>تعديل</button>'
        + '<button type="button" class="btn ghost" data-act="note-imp"' + sidA + tidA + nA + '>' + (n.imp ? 'شيل المهم' : '★ مهمة') + '</button>'
        + '</div>'
        + ((n.pos && typeof n.pos.t === 'number' && t)
          ? '<div class="m-actions"><button type="button" class="btn ' + (m.fromVideo ? 'primary' : 'ghost') + '" data-act="note-jump"' + sidA + tidA + nA + '>روح للدقيقة ' + esc(fmtClock(n.pos.t)) + '</button></div>'
          : '')
        + '<div class="m-actions">'
        + '<button type="button" class="btn ghost" data-act="note-img-source"' + sidA + tidA + nA + '>أضف صورة</button>'
        + (t ? '<button type="button" class="btn ghost" data-act="note-add-snippet"' + sidA + tidA + nA + '>أضف مقتطف</button>' : '')
        + '</div>'
        + '<div class="m-actions">'
        + '<button type="button" class="btn ghost" data-act="note-merge-pick"' + sidA + tidA + nA + '>ادمجها مع ملاحظة تانية</button>'
        + '</div>'
        + '<div class="m-actions">'
        + '<button type="button" class="btn ghost danger" data-act="note-del"' + sidA + tidA + nA + '>امسح</button>'
        + '</div>';
    }
  } else if (m.kind === 'note-merge-pick') {
    const t = m.tid ? topicById(s, m.tid) : null;
    const list = (noteListFor(s, m.tid || null) || []).filter(function (n) { return n && String(n.id) !== String(m.nid); });
    title = 'ادمجها مع مين؟';
    body = '<div class="m-sub">' + esc(modalWhere(s, t)) + ' · هتندمج في الملاحظة اللي تختارها وتفضل هي</div>'
      + (list.length
        ? '<div class="m-list">' + list.map(function (n) {
            const pgTxt = n.pos && n.pos.page ? 'صفحة ' + n.pos.page : (n.pos && typeof n.pos.t === 'number' ? 'عند ' + fmtClock(n.pos.t) : '');
            return '<button type="button" class="m-item" data-act="note-merge-go"' + sidA + tidA + ' data-src="' + esc(m.nid) + '" data-note="' + esc(n.id) + '">'
              + '<span>' + esc((n.text || '📷 صورة').slice(0, 60)) + (n.imp ? ' ★' : '') + '</span>'
              + '<small>' + esc(pgTxt) + '</small></button>';
          }).join('') + '</div>'
        : '<div class="m-sub">مفيش ملاحظات تانية في ' + esc(t ? 'الملف ده' : 'المادة دي') + '</div>')
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="note-back"' + sidA + tidA + ' data-note="' + esc(m.nid) + '">رجوع</button></div>';
  } else if (m.kind === 'topic-menu') {
    const t = m.tid ? topicById(s, m.tid) : null;
    if (!t) { closeModalNow(); return; }
    const kids = childrenOf(s, t.id);
    const isParent = kids.length > 0;
    const sibs = t.parentId ? childrenOf(s, t.parentId) : topTopics(s);
    const idx = sibs.indexOf(t);
    const notes = topicNotesOf(s, t);
    const has = hasLocal(t);
    title = t.title;
    const estM = topicEstMin(s, t);
    /* v481: ترتيب منطقي — اسم، ملاحظة، وقت، موضع، وبعدهم الباقي، والمسح لوحده تحت */
    let items = '<div class="tm-card">'
      + '<button type="button" class="tm-row" data-act="rsheet-edit"' + sidA + tidA + '><span>تغيير الاسم</span><i class="tm-go">›</i></button>'
      + '<button type="button" class="tm-row" data-act="note-open"' + sidA + tidA + '><span>ملاحظة</span>' + (notes.length ? '<b class="tm-val">' + notes.length + '</b>' : '') + '<i class="tm-go">›</i></button>'
      + '<button type="button" class="tm-row" data-act="est-edit"' + sidA + tidA + '><span>الوقت التقديري</span><b class="tm-val">' + (estM > 0 ? '≈ ' + fmtEst(estM) : 'مش متحدد') + '</b><i class="tm-go">›</i></button>'
      + '</div><div class="tm-card tm-pos">'
      + '<button type="button" class="tm-row" data-act="reorder-open" data-subject="' + esc(s.id) + '" data-parent="' + esc(t.parentId || '') + '"><span>تغيير الترتيب</span><b class="tm-val">' + (idx + 1) + ' من ' + sibs.length + '</b><i class="tm-go">›</i></button>'
      + '</div>';
    items += '<div class="tm-card">';
    if (!isParent) items += mItem('rtopic-move', 'انقل لفصل', '', sidA + tidA);
    if (isParent && sibs[idx + 1]) items += mItem('rtopic-merge', 'دمج مع «' + esc(sibs[idx + 1].title) + '»', '', sidA + tidA + ' data-target="' + esc(sibs[idx + 1].id) + '"');
    if (isParent) items += mItem('rtopic-split', 'فصل جديد بعده', '', sidA + tidA);
    if (srcUrl(s, t)) {
      items += mItem('open-embed', 'افتح المصدر', 'من تيمز', sidA + tidA);
      items += '<a class="m-item" href="' + esc(srcUrl(s, t)) + '?download=1" target="_blank" rel="noopener noreferrer"><span>نزّل</span><small>في التنزيلات</small></a>';
    }
    if (!isParent) {
      items += has
        ? mItem('open-local', 'افتح من الجهاز', 'من غير نت', sidA + tidA) + mItem('del-local-ask', 'امسح النسخة', 'من مكتبة التطبيق', sidA + tidA, 'warn')
        : mItem('add-local', 'أضف نسخة على الجهاز', 'تفتح من غير نت', sidA + tidA);
    }
    items += '</div>';
    items += '<button type="button" class="tm-del" data-act="rsheet-del"' + sidA + tidA + '>امسح ' + (isParent ? 'الفصل ومعاه ' + kids.length + ' عنصر' : 'العنصر') + '</button>';
    body = '<div class="tm-wrap">' + items + '</div>'
      + (t.path ? '<div class="m-sub" dir="auto" style="margin:12px 2px 0">' + esc(t.path) + '</div>' : '');
  } else if (m.kind === 'move') {
    const t = m.tid ? topicById(s, m.tid) : null;
    if (!t) { closeModalNow(); return; }
    title = 'انقل «' + t.title + '» لفصل';
    const targets = (s.topics || []).filter(function (x) { return !x.parentId && x.id !== t.parentId && x.id !== t.id; });
    body = '<div class="m-list">'
      + mItem('rtopic-move-to', '+ فصل جديد', '', ' data-topic="' + esc(t.id) + '" data-target="#new"')
      + targets.map(function (x) { return mItem('rtopic-move-to', esc(x.title), '', ' data-topic="' + esc(t.id) + '" data-target="' + esc(x.id) + '"'); }).join('')
      + '</div><div class="m-sub" style="margin-top:10px">تعليمك وملاحظاتك ووقتك بيفضلوا زي ما هما.</div>';
  } else if (m.kind === 'est') {
    const t = m.tid ? topicById(s, m.tid) : null;
    if (!t) { closeModalNow(); return; }
    const overridden = typeof estMap()[topicEstKey(s, t)] === 'number';
    title = 'الوقت التقديري';
    body = '<div class="m-sub">' + esc(t.title) + '</div>'
      + '<input class="m-input" type="number" min="0" step="5" inputmode="numeric" data-est-input data-focus value="' + topicEstMin(s, t) + '" aria-label="دقايق تقديرية">'
      + '<div class="m-actions">'
      + '<button type="button" class="btn primary" data-act="est-save"' + sidA + tidA + '>حفظ</button>'
      + (overridden ? '<button type="button" class="btn ghost" data-act="est-reset"' + sidA + tidA + '>رجّع تقديرنا</button>' : '')
      + '</div>';
  } else if (m.kind === 'rename') {
    const t = m.tid ? topicById(s, m.tid) : null;
    if (!t) { closeModalNow(); return; }
    title = 'تغيير الاسم';
    body = '<input class="m-input" type="text" data-rename-input data-focus value="' + esc(t.title) + '" autocomplete="off">'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="rename-save"' + sidA + tidA + '>حفظ</button></div>';
  } else if (m.kind === 'plan-pass') {
    /* v506: تفاصيل لفة على الخط الزمني — العناصر، تعليم المنجز، وفتح الملف من هنا */
    const p = planPassById(s, String(m.pass || ''));
    if (!p) { closeModalNow(); return; }
    const byId = {};
    planUnits(s).forEach(function (x) { byId[x.it.id] = x; });
    const doneN = planPassDone(s, p);
    title = p.title;
    body = '<div class="m-sub">' + esc(planPassRange(p)) + ' · ' + doneN + '/' + (p.ids || []).length + ' عنصر</div>'
      + '<div class="pp-list">' + (p.ids || []).map(function (id) {
          const x = byId[id];
          if (!x) return '';
          const done = leafPct(x.it) >= 100;
          const has = hasLocal(x.it);
          return '<div class="pp-row' + (done ? ' is-done' : '') + '">'
            + '<button type="button" class="pp-check" data-act="pp-toggle" data-subject="' + esc(s.id) + '" data-topic="' + esc(id) + '" data-pass="' + esc(p.id) + '">' + (done ? '✓' : '') + '</button>'
            + '<span class="pp-t">' + esc(x.it.title) + (String(x.chapterTitle || '') && String(x.chapterTitle) !== String(x.it.title) ? '<i>' + esc(x.chapterTitle) + '</i>' : '') + '</span>'
            + '<button type="button" class="pp-file" data-act="pp-open" data-subject="' + esc(s.id) + '" data-topic="' + esc(id) + '">' + (has ? 'افتح' : 'نزّل') + '</button>'
            + '</div>';
        }).join('') + '</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">تمام</button></div>';
  } else if (m.kind === 'new-topic') {
    title = 'موضوع جديد';
    const parentOptions = topTopics(s).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.title) + '</option>'; }).join('');
    body = '<input class="m-input" id="mNewTitle" data-focus type="text" placeholder="فصل 5 · شيت 3 · محاضرة 7" autocomplete="off">'
      + '<select id="mNewKind"><option value="chapter">فصل</option><option value="sheet">شيت</option><option value="lecture">محاضرة</option></select>'
      + '<select id="mNewParent"><option value="">بدون أب · فصل رئيسي</option>' + parentOptions + '</select>'
      + '<div class="m-actions"><button type="button" class="btn primary" data-act="new-topic-add"' + sidA + '>أضف</button></div>';
  } else if (m.kind === 'del-local') {
    const t = m.tid ? topicById(s, m.tid) : null;
    if (!t) { closeModalNow(); return; }
    const nm = (localMeta(t) || {}).name || baseName(t.path) || t.title;
    title = 'امسح النسخة؟';
    body = '<div class="m-sub">' + esc(nm) + '</div>'
      + '<div class="m-note-text">هتتشال من مكتبة التطبيق على تليفونه. الملف الأصلي على تيمز مش بيتأثر.</div>'
      + '<div class="m-actions">'
      + '<button type="button" class="btn danger" data-act="del-local"' + sidA + tidA + '>امسح النسخة</button>'
      + '<button type="button" class="btn ghost" data-act="modal-close">إلغاء</button>'
      + '</div>';
  }

  el.modalTitle.textContent = title;
  el.modalBody.innerHTML = body;
  const isPop = !!(m.kind === 'topic-menu' && m.anchor);
  el.modalWrap.classList.toggle('is-pop', isPop);
  try { el.modalWrap.classList.toggle('tm-sheet', m.kind === 'topic-menu'); } catch (eTM) {}
  if (!isPop) {
    const bx = el.modalWrap.querySelector('.modal');
    if (bx) { bx.style.left = ''; bx.style.top = ''; bx.style.width = ''; bx.style.maxHeight = ''; }
  }
  if (noteOrderWire) { const w = noteOrderWire; noteOrderWire = null; wireNoteOrder(w); }
  hydrateNoteImages();
  const f = el.modalBody.querySelector('[data-focus]');
  if (f) setTimeout(function () { try { f.focus(); if (f.select && f.type !== 'number') f.select(); } catch (e) {} }, 60);
}

function dailyTargetOf(s) {
  const left = topicsLeftOf(s);
  if (!left) return 0;
  const dl = daysLeftOf(s);
  if (dl == null) return Math.min(left, 1);
  return Math.max(1, Math.ceil(left / Math.max(1, dl)));
}

function isBackToday(t) {
  return !!(t.again && t.againAt && parseDue(t.againAt) && parseDue(t.againAt) <= startOfDay(new Date()));
}

function dailyReview() {
  const rev = reviewState();
  const out = [];
  rev.subjects.forEach(function (s) {
    if (!subjectStarted(s)) return;
    const queue = leavesOf(s).filter(function (t) { return !t.done; });
    const back = queue.filter(isBackToday);
    const fresh = queue.filter(function (t) {
      if (back.indexOf(t) >= 0) return false;
      if (t.again && t.againAt && parseDue(t.againAt) > startOfDay(new Date())) return false;
      return true;
    });
    const target = dailyTargetOf(s);
    const take = Math.max(0, target - back.length);
    back.concat(fresh.slice(0, take)).forEach(function (t) { out.push({ subject: s, topic: t }); });
  });
  out.sort(function (a, b) {
    const da = parseDue(a.subject.examAt);
    const db = parseDue(b.subject.examAt);
    if (da && db) return da - db;
    if (da) return -1;
    if (db) return 1;
    return String(a.subject.title).localeCompare(String(b.subject.title), 'ar');
  });
  return out;
}

function reviewTopicHtml(subject, topic, compact) {
  const color = subjectColor(subject.course);
  const kind = TOPIC_KINDS[topic.kind] || '';
  const meta = [kind, topic.again ? 'محتاج إعادة' : ''].filter(Boolean).join(' · ');
  const isDone = leafPct(topic) >= 100;
  return `<div class="rev-topic${isDone ? ' is-done' : ''}" style="--sc:${color}" data-subject="${esc(subject.id)}" data-topic="${esc(topic.id)}">
    <span class="dot"></span>
    <div class="t"><b>${esc(topic.title)}</b><span>${esc(meta)}</span></div>
    <div class="rev-actions">
      <button type="button" class="mini ok" data-act="topic-done" data-subject="${esc(subject.id)}" data-topic="${esc(topic.id)}" aria-label="خلص">✓</button>
      <button type="button" class="mini warn" data-act="topic-again" data-subject="${esc(subject.id)}" data-topic="${esc(topic.id)}" aria-label="محتاج إعادة">↻</button>
    </div>
  </div>`;
}

function subjectStarted(s) { return !!(s && s.active); }

function setSubjectStarted(sid, on) {
  const s = reviewSubject(sid);
  if (!s) return;
  s.active = !!on;
  saveStore();
  render();
  if (ui.sheet === 'subject' && ui.reviewSubject === sid) renderReviewSheet();
  if (on) snack('بدأت: ' + s.title, null);
  else snack('وقفنا: ' + s.title + ' · التقدم والملاحظات والوقت محفوظين', function () {
    s.active = true; saveStore(); render();
  });
}

function idleSubjectHtml(s) {
  const color = subjectColor(s.course);
  const d = parseDue(s.examAt);
  const when = d ? fmtDay(d) + (hasTime(s.examAt) ? ' · ' + hhmm(d) : '') : 'من غير ميعاد';
  const sp = subjectPct(s);
  const touched = sp.pct ? ' · ' + sp.pct + '%' : '';
  return `<div class="idle-sub" style="--sc:${color}">
    <div class="idle-main" data-act="subject-open" data-id="${esc(s.id)}">
      <div class="idle-name">${esc(s.title)}</div>
      <div class="idle-when">${esc(when)}${touched}</div>
      ${sp.pct ? `<div class="idle-bar"><i style="width:${sp.pct}%"></i></div>` : ''}
    </div>
    <button type="button" class="btn small primary" data-act="subject-start" data-id="${esc(s.id)}">ابدأ</button>
  </div>`;
}

function subjectCardHtml(s) {
  const color = subjectColor(s.course);
  const sp = subjectPct(s);
  const total = sp.total;
  const done = sp.done;
  const pct = sp.pct;
  const dl = daysLeftOf(s);
  const d = parseDue(s.examAt);
  const when = d ? fmtDay(d) + (hasTime(s.examAt) ? ' · ' + hhmm(d) : '') : 'لسه مفيش ميعاد · اضغط وحدده';
  const days = dl == null ? 'من غير ميعاد' : dl < 0 ? 'عدّى' : dl === 0 ? 'النهاردة' : dl === 1 ? 'بكرة' : 'فاضل ' + dl + ' يوم';
  const target = dailyTargetOf(s);
  const notesLeft = notesPending(s);
  return `<article class="subject-card" style="--sc:${color}" data-act="subject-open" data-id="${esc(s.id)}">
    <div class="sc-head">
      <div><div class="sc-name">${esc(s.title)}${notesLeft ? '<span class="nt-badge">' + notesLeft + '</span>' : ''}</div><div class="sc-when">${esc(when)}</div></div>
      <div class="sc-days">${esc(days)}</div>
    </div>
    <div class="sc-prog">${pct ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ''}<span class="pct">${pct}%</span></div>
    <div class="sc-foot"><span>${done}/${total} عنصر · <span data-time-for="${esc(s.id)}">${fmtDur(subjectTimeMs(s))}</span>${s.startedAt ? ' · شغال' : ''}${(!s.startedAt && s.lastChunk && s.lastChunk.auto) ? (s.lastChunk.capped ? ' · جلسة اتقفلت بعد 4 ساعات' : ' · جلسة اتقفلت لوحدها') : ''}${subjectEstMin(s) > 0 ? ' · تقديري ≈' + fmtEst(subjectEstMin(s)) : ''}</span><span>${target ? 'هدف النهاردة: ' + target : 'مفيش مواضيع لسه'}</span></div>
    ${notesBlockHtml(s)}
  </article>`;
}

/* v478: «تحديث المواضيع» رجع، لكن في آخر القايمة كسطر هادي — مش شريط فوق كل الشاشات.
   وبيبان بس لما يكون فيه حاجة تتعمل أو لما يكون فيه آخر تحديث يتقال. */
function reviewSyncFootHtml() {
  const rev = reviewState();
  const sync = rev.sync || {};
  /* v548: «آخر تحديث» اتشال — شريط المزامنة هو اللي بيقول حالة المزامنة */
  const err = sync.error ? ('آخر محاولة فشلت · ' + sync.error) : '';
  return '<div class="rev-sync-foot">'
    + '<button type="button" class="rev-sync-btn" data-act="review-refresh">تحديث المواضيع</button>'
    + (err ? '<span class="rev-sync-when is-err">' + esc(err) + '</span>' : '')
    + '</div>';
}

function reviewSyncHtml() {
  const rev = reviewState();
  const sync = rev.sync || {};
  let fromFile = 0;
  rev.subjects.forEach(function (s) {
    (s.topics || []).forEach(function (t) { if (t.srcKey) fromFile++; });
  });
  /* v366: النص بقى قصير عشان يفضل في سطر واحد جنب الزرار (كان بيكسر سطرين). */
  /* v548: النص ده اتشال — التوقيت بقى في شريط المزامنة */
  let text;
  if (sync.error) text = 'آخر محاولة فشلت';
  else if (!sync.at) text = 'لسه مجبتش مواضيع من الملف';
  else text = '';
  return '<div class="rev-sync"><span class="rev-sync-text">' + esc(text) + '</span>'
    + '<button type="button" class="mini add" data-act="review-refresh">تحديث المواضيع</button></div>';
}

function savedRowsForSubject(s) {
  const out = [];
  const tops = topTopics(s);
  tops.forEach(function (top) {
    const kids = childrenOf(s, top.id);
    const items = [top].concat(kids);
    items.forEach(function (t) {
      if (hasLocal(t)) out.push({ t: t, chapter: kids.length ? top : null });
    });
  });
  return out;
}

function savedTotal() {
  let n = 0;
  reviewState().subjects.forEach(function (s) { n += savedRowsForSubject(s).length; });
  return n;
}

function renderSavedPage() {
  const subs = reviewState().subjects;
  const blocks = subs.map(function (s) {
    const rows = savedRowsForSubject(s);
    if (!rows.length) return '';
    const groups = [];
    const seen = {};
    rows.forEach(function (r) {
      const key = r.chapter ? r.chapter.id : '_';
      if (!seen[key]) { seen[key] = { label: r.chapter ? r.chapter.title : 'ملفات المادة', rows: [] }; groups.push(seen[key]); }
      seen[key].rows.push(r.t);
    });
    return '<div class="sv-sub"><div class="sv-sub-h">' + esc(s.title) + '<span>' + rows.length + '</span></div>'
      + groups.map(function (g) {
          return '<div class="sv-folder">' + esc(g.label) + '</div>'
            + g.rows.map(function (t) {
                const m = localMeta(t) || {};
                return '<div class="sv-row">'
                  + '<button type="button" class="sv-main" data-act="open-local" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">'
                  + '<b dir="auto">' + esc(m.name || baseName(t.path) || t.title) + '</b>'
                  + '<small>' + (m.size ? fmtBytes(m.size) + ' · ' : '') + 'على الجهاز</small></button>'
                  + '<button type="button" class="mini" data-act="saved-del" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">×</button>'
                  + '</div>';
              }).join('');
        }).join('')
      + '</div>';
  }).join('');
  el.sheet.style.setProperty('--sc', subjectColor(''));
  el.sheet.classList.add('is-page');
  el.sheet.innerHTML = `
    <div class="pg-top">
      <button type="button" class="pg-back" data-act="saved-close" aria-label="رجوع">→</button>
      <div class="pg-head">
        <div class="pg-kicker">بتفتح من غير نت ومن غير تسجيل دخول</div>
        <h1 class="pg-title">الملفات على الجهاز</h1>
      </div>
    </div>
    ${blocks || '<div class="nt-empty">لسه مفيش ملفات محفوظة. افتح أي عنصر واضغط «حفظ على الجهاز».</div>'}
    <div class="pg-hint">الملفات دي متخزنة على تليفونه هو بس، وبتتفتح من غير ما يحتاج نت ولا حساب.</div>`;
}

/* v533: ترتيب المواد — افتراضيًا بتاريخ الفاينل، أو ترتيب يدوي بيسحبه بنفسه */
function subjKeyOf(s) { return String((s && (s.title || s.id)) || '') + '|' + String((s && s.course) || ''); }
function reviewExamTs(s) {
  const v = s && (s.examAt || s.exam || s.finalAt);
  const t = v ? Date.parse(String(v)) : NaN;
  return isNaN(t) ? Infinity : t;
}
function reviewSubjectsOrdered() {
  const rev = reviewState();
  const list = (rev.subjects || []).slice();
  const ord = Array.isArray(rev.order) ? rev.order : null;
  if (ord && ord.length) {
    const pos = {};
    ord.forEach(function (k, i) { pos[k] = i; });
    list.sort(function (a, b) {
      const pa = pos[subjKeyOf(a)], pb = pos[subjKeyOf(b)];
      const ha = pa === undefined ? 1e9 : pa, hb = pb === undefined ? 1e9 : pb;
      if (ha !== hb) return ha - hb;
      const d = reviewExamTs(a) - reviewExamTs(b);
      return isFinite(d) && d ? d : String(a.title || '').localeCompare(String(b.title || ''), 'ar');
    });
    return list;
  }
  list.sort(function (a, b) {
    const d = reviewExamTs(a) - reviewExamTs(b);
    if (isFinite(d) && d) return d;
    return String(a.title || '').localeCompare(String(b.title || ''), 'ar');
  });
  return list;
}

function viewReview() {
  const rev = reviewState();
  const today = dailyReview();
  let html = '';
  /* v506: جدول المراجعة الشامل على التاب نفسه — أول 3 محطات على الخط الزمني */
  try {
    if (globalPlanStations().length) {
      html += '<div class="mplan-card gs-card">'
        + '<div class="mplan-top"><b class="mplan-t">جدول المراجعة</b>'
        + '<button type="button" class="plan-btn" data-act="plan-all">الجدول كله</button>'
        + '<button type="button" class="plan-btn" data-act="plan-days">خطة الأيام</button></div>'
        + globalTimelineHtml(3)
        + '</div>';
    }
  } catch (eGS) {}
  /* v476: شريط «آخر تحديث / تحديث المواضيع» اتشال من الشاشة بناءً على طلبه */
  const savedN = savedTotal();
  if (savedN) {
    html += '<button type="button" class="saved-entry" data-act="saved-open"><b>الملفات على الجهاز</b><span>' + savedN + ' ملف بيفتح من غير نت</span></button>';
  }
  /* v533: ترتيب المواد — بالفاينل افتراضيًا، أو بالسحب زي ما يحب */
  html += '<button type="button" class="saved-entry" data-act="review-order"><b>ترتيب المواد</b><span>'
    + ((rev.order && rev.order.length) ? 'ترتيبك اليدوي' : 'بميعاد الفاينل')
    + ' · دوس تغيّره</span></button>';
  const startedNow = rev.subjects.filter(subjectStarted);
  if (startedNow.length) {
    html += '<div class="section-label">مراجعة النهاردة<span class="count">' + today.length + '</span></div>';
    if (!today.length) {
      html += emptyHtml('مفيش حاجة النهاردة', '');
    } else {
      html += today.map(function (r) { return reviewTopicHtml(r.subject, r.topic, true); }).join('');
    }
  }
  const ordered = reviewSubjectsOrdered();
  const active = ordered.filter(subjectStarted);
  const idle = ordered.filter(function (s) { return !subjectStarted(s); });
  if (active.length) {
    html += '<div class="section-label">شغال عليه<span class="count">' + active.length + '</span></div>';
    html += active.map(subjectCardHtml).join('');
  }
  if (idle.length) {
    html += '<div class="section-label">لسه مبدأناش<span class="count">' + idle.length + '</span></div>';

    html += idle.map(idleSubjectHtml).join('');
  }
  html += reviewSyncFootHtml();
  return html;
}

const SESSION_MAX_CHUNK = 4 * 60 * 60 * 1000;   // أقصى مدة تتسجل لجلسة واحدة
const SESSION_HB_GRACE = 90 * 1000;             // بنحسب لحد آخر نبضة + دقيقة ونص
const SESSION_RESUME_GRACE = 2 * 60 * 1000;     // لو الصفحة عملت reload والساعة لسه سخنة نكمل نفس الجلسة
let tickTimer = null;

function arPlural(n, one, two, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  return n + ' ' + ((n >= 3 && n <= 10) ? many : one);
}

function fmtDur(ms) {
  const total = Math.max(0, Number(ms) || 0);
  if (total < 60000) return total ? 'أقل من دقيقة' : '0 دقيقة';
  const mins = Math.floor(total / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hs = arPlural(h, 'ساعة', 'ساعتين', 'ساعات');
  const ms_ = arPlural(m, 'دقيقة', 'دقيقتين', 'دقائق');
  if (!h) return ms_;
  if (!m) return hs;
  return hs + ' و' + ms_;
}

function subjectTimeMs(s) {
  const base = Number(s && s.timeMs) || 0;
  const st = Number(s && s.startedAt) || 0;
  return base + (st ? Math.max(0, Date.now() - st) : 0);
}

function sessionBeat(s) {
  const st = Number(s && s.startedAt) || 0;
  if (!st) return;
  const now = Date.now();
  if (now - (Number(s.hbAt) || 0) < 15000) return;
  s.hbAt = now;
  saveStore();
}

function sessionAliveUntil(s) {
  const st = Number(s && s.startedAt) || 0;
  if (!st) return 0;
  const hb = Number(s && s.hbAt) || 0;
  return Math.min(Date.now(), (hb || st) + SESSION_HB_GRACE);
}

function autoCloseSession(s) {
  const st = Number(s && s.startedAt) || 0;
  if (!st) return false;
  let gap = sessionAliveUntil(s) - st;
  let capped = false;
  if (gap > SESSION_MAX_CHUNK) { gap = SESSION_MAX_CHUNK; capped = true; }
  if (gap < 0) gap = 0;
  s.timeMs = (Number(s.timeMs) || 0) + gap;
  s.lastChunk = { ms: gap, at: Date.now(), auto: true, capped: capped };
  s.startedAt = null;
  s.hbAt = null;
  saveStore();
  return true;
}

// بيتشغل عند فتح التطبيق أو رجوعه للشاشة: بيقفل أي جلسة كانت شغالة
function reconcileSessions() {
  let closed = false;
  reviewState().subjects.forEach(function (s) {
    const st = Number(s.startedAt) || 0;
    if (!st) return;
    const now = Date.now();
    const alive = sessionAliveUntil(s);
    if (now - alive <= SESSION_RESUME_GRACE && now - st <= SESSION_MAX_CHUNK) {
      s.timeMs = (Number(s.timeMs) || 0) + Math.max(0, alive - st);
      s.startedAt = now;
      s.hbAt = now;
      saveStore();
      return;
    }
    autoCloseSession(s);
    closed = true;
  });
  return closed;
}

function undoLastChunk(sid) {
  const s = reviewSubject(sid);
  if (!s || !s.lastChunk) return;
  s.timeMs = Math.max(0, (Number(s.timeMs) || 0) - (Number(s.lastChunk.ms) || 0));
  s.lastChunk = null;
  saveStore();
  render();
  if (ui.sheet === 'subject' && ui.reviewSubject === sid) renderReviewSheet();
}

function toggleSession(sid) {
  const s = reviewSubject(sid);
  if (!s) return;
  const st = Number(s.startedAt) || 0;
  if (st) {
    let gap = sessionAliveUntil(s) - st;
    if (gap > SESSION_MAX_CHUNK) gap = SESSION_MAX_CHUNK;
    if (gap < 0) gap = 0;
    s.timeMs = (Number(s.timeMs) || 0) + gap;
    s.lastChunk = { ms: gap, at: Date.now(), auto: false, capped: false };
    s.startedAt = null;
    s.hbAt = null;
  } else {
    s.startedAt = Date.now();
    s.hbAt = Date.now();
  }
  saveStore();
  render();
  if (ui.sheet === 'subject' && ui.reviewSubject === sid) renderReviewSheet();
  startTicker();
}

function startTicker() {
  const any = reviewState().subjects.some(function (s) { return !!s.startedAt; });
  if (!any) {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    return;
  }
  if (tickTimer) return;
  let beats = 0;
  tickTimer = setInterval(function () {
    const now = Date.now();
    let closed = false;
    reviewState().subjects.forEach(function (s) {
      const st = Number(s.startedAt) || 0;
      if (st && now - st > SESSION_MAX_CHUNK) { if (autoCloseSession(s)) closed = true; }
    });
    if (closed) {
      render();
      if (ui.sheet === 'subject') renderReviewSheet();
      return;
    }
    document.querySelectorAll('[data-time-for]').forEach(function (node) {
      const s = reviewSubject(node.getAttribute('data-time-for'));
      if (s) node.textContent = fmtDur(subjectTimeMs(s));
    });
    if (++beats >= 30) {
      beats = 0;
      if (document.visibilityState === 'visible') reviewState().subjects.forEach(sessionBeat);
    }
  }, 1000);
}

function reviewSubject(id) {
  const rev = reviewState();
  for (let i = 0; i < rev.subjects.length; i++) if (rev.subjects[i].id === id) return rev.subjects[i];
  return null;
}

function subjectOfTopic(t) {
  if (!t) return null;
  const rev = reviewState();
  for (let i = 0; i < rev.subjects.length; i++) {
    const subs = rev.subjects[i].topics || [];
    for (let j = 0; j < subs.length; j++) if (subs[j].id === t.id) return rev.subjects[i];
  }
  return null;
}
function topicById(s, id) {
  for (let i = 0; i < (s.topics || []).length; i++) if (s.topics[i].id === id) return s.topics[i];
  return null;
}
/* v519: الإتمام كان بيتسجل في مكانين منفصلين — شجرة المراجعة (t.done) وقائمة المهام (it.done).
   عشان كده بند كان بيتعلّم خلص في المراجعة ويفضل «متأخر» في القائمة. أي تعليم دلوقتي بيعلم التاني. */
function revAllTopics() {
  const out = [];
  try {
    const rev = reviewState();
    (rev.subjects || []).forEach(function (s) {
      (s.topics || []).forEach(function (t) { out.push({ s: s, t: t }); });
    });
  } catch (e) {}
  return out;
}
function sameTitle(a, b) {
  const x = normTitle(a || ''), y = normTitle(b || '');
  if (!x || !y) return false;
  return x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0;
}
/* موضوع اتعلّم في المراجعة -> البنود المطابقة في قائمة المهام */
function linkItemsDoneFromTopic(s, t, done) {
  let n = 0;
  (state.items || []).forEach(function (it) {
    if (!!it.done === !!done) return;
    if (!sameTitle(it.title, t.title)) return;
    if (s && s.title && it.course && !sameTitle(it.course, s.title)) return;
    it.done = !!done;
    it.doneAt = done ? new Date().toISOString() : '';
    if (done) { try { doneLogAdd(it); } catch (e) {} } else { try { doneLogRemove(it.id); } catch (e) {} }
    n++;
  });
  if (n) { try { persist(); } catch (e2) {} }
  return n;
}
/* بند اتعلّم في قائمة المهام -> موضوع المراجعة المطابق */
function linkTopicDoneFromItem(it, done) {
  if (!it) return 0;
  const hit = revAllTopics().filter(function (r) { return sameTitle(r.t.title, it.title); })[0];
  if (!hit) return 0;
  const want = done ? 100 : 0;
  if (leafPct(hit.t) === want) return 0;
  setLeafPct(hit.t, want);
  try { saveStore(); } catch (e) {}
  return 1;
}


function estMap() {
  const rev = reviewState();
  if (!rev.estMap || typeof rev.estMap !== 'object') rev.estMap = {};
  return rev.estMap;
}

function topicEstKey(s, t) { return 't:' + (t && (t.srcKey || ('id:' + t.id))); }

function estOf(s, t) {
  const m = estMap();
  const k = topicEstKey(s, t);
  if (typeof m[k] === 'number') return m[k];
  // التقديرات بتبدأ من صفر لحد ما هو يكتبها بنفسه؛ الحقل القابل للتعديل والمجاميع شغالين.
  return 0;
}

function topicEstMin(s, t) {
  const kids = childrenOf(s, t.id);
  if (kids.length) return kids.reduce(function (a, k) { return a + estOf(s, k); }, 0);
  return estOf(s, t);
}

function subjectEstMin(s) {
  return leavesOf(s).reduce(function (a, t) { return a + estOf(s, t); }, 0);
}

function fmtEst(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  if (!m) return '—';
  const h = Math.floor(m / 60), mm = m % 60;
  if (!h) return mm + 'د';
  return h + 'س' + (mm ? ' ' + mm + 'د' : '');
}


function shrinkImage(file, max) {
  return new Promise(function (resolve) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function () {
      try {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * r);
        c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { resolve(b || file); }, 'image/jpeg', 0.82);
      } catch (e) { URL.revokeObjectURL(url); resolve(file); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

async function addNotePhotos(sid, tid, files) {
  const s = reviewSubject(sid);
  if (!s || !files || !files.length) return;
  const t = tid ? topicById(s, tid) : null;
  const list = t ? topicNotesAdd(s, t) : notesOf(s);
  const note = {
    id: 'nt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    text: '',
    detail: '',
    images: [],
    createdAt: new Date().toISOString(),
    done: false,
    doneAt: ''
  };
  try {
    for (let i = 0; i < files.length; i++) {
      const blob = await shrinkImage(files[i], 1600);
      const key = 'note:' + note.id + ':' + i;
      await filePut(key, blob);
      note.images.push(key);
    }
    list.push(note);
    notesChanged(s.id, null);
    snack(note.images.length > 1 ? 'اتضافت ' + note.images.length + ' صور' : 'اتضافت الصورة', null);
  } catch (e) {
    snack('مقدرتش أحفظ الصورة', null);
  }
}

function pickNotePhotos(sid, tid) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.multiple = true;
  inp.style.position = 'fixed';
  inp.style.left = '-9999px';
  document.body.appendChild(inp);
  inp.addEventListener('change', function () {
    const files = inp.files ? Array.prototype.slice.call(inp.files) : [];
    if (inp.parentNode) inp.parentNode.removeChild(inp);
    if (files.length) addNotePhotos(sid, tid, files);
  });
  inp.click();
}

function hydrateNoteImages() {
  const nodes = document.querySelectorAll('img.nt-img[data-imgkey]');
  for (let i = 0; i < nodes.length; i++) {
    (function (node) {
      if (node.dataset.loaded) return;
      node.dataset.loaded = '1';
      fileGet(node.getAttribute('data-imgkey')).then(function (b) {
        if (b) { try { node.src = URL.createObjectURL(b); } catch (e) {} }
      });
    })(nodes[i]);
  }
}

const SP_BASE = 'https://horusuni.sharepoint.com';

// SharePoint document libraries are not all called "Shared Documents": some courses keep
// their files in a library literally named "Class Materials". The stored path tells us which:
// if it carries a "Class Materials" segment, the library is Class Materials and the path starts
// there; otherwise it is the default library (Shared Documents) and the path is relative to it.
function srcLibPath(p) {
  const segs = String(p || '').split('/').filter(Boolean);
  const at = segs.indexOf('Class Materials');
  if (at >= 0) return { lib: 'Class Materials', rel: segs.slice(at + 1) };
  return { lib: 'Shared Documents', rel: segs };
}

function srcUrl(s, t) {
  const site = s && s.srcSite ? String(s.srcSite) : '';
  const p = t && t.path ? String(t.path) : '';
  if (!site || !p || !/\.[a-z0-9]{2,5}$/i.test(p)) return '';
  const parts = srcLibPath(p);
  const rel = parts.rel.map(function (x) { return encodeURIComponent(x); }).join('/');
  return SP_BASE + '/sites/' + site + '/' + encodeURIComponent(parts.lib) + '/' + rel;
}
// Opening a file must not download it: on Android Chrome a direct PDF link is saved to
// Downloads first, and a slow or partial download then reads to the phone as "invalid format".
// ?web=1 lands on SharePoint's own preview page instead, which renders in the browser and,
// when the university session is missing, shows SharePoint's sign-in instead of a broken file.
function srcViewUrl(s, t) {
  const u = srcUrl(s, t);
  return u ? u + '?web=1' : '';
}

// SharePoint's own file preview, rendered in a page that allows framing. Used for the in-app
// viewer so the file never leaves the app: a direct PDF link is handed to whatever app the
// phone has registered for PDFs (Google Drive on his), which cannot read a SharePoint file.
function srcRelPath(s, t) {
  const site = s && s.srcSite ? String(s.srcSite) : '';
  const p = t && t.path ? String(t.path) : '';
  if (!site || !p) return '';
  const parts = srcLibPath(p);
  return '/sites/' + site + '/' + parts.lib + '/' + parts.rel.join('/');
}

function srcEmbedUrl(s, t) {
  const rel = srcRelPath(s, t);
  if (!rel) return '';
  const site = String(s.srcSite);
  return SP_BASE + '/sites/' + site + '/_layouts/15/embed.aspx?id=' + encodeURIComponent(rel) + '&action=embedview';
}




/* v494: أيقونة الملف على حسب نوعه الحقيقي، مش على حسب إنه محفوظ ولا لأ */
function fileExtOf(t) {
  let name = '';
  try { const m = localMeta(t); if (m && m.name) name = m.name; } catch (e) {}
  if (!name) name = String((t && (t.path || t.fileName || t.name)) || '');
  const m2 = /([A-Za-z0-9]{2,5})$/.exec(String(name).split('?')[0]);
  return m2 ? m2[1].toLowerCase() : '';
}
function fileKindOf(t) {
  let mime = '';
  try { const m = localMeta(t); if (m && m.type) mime = String(m.type); } catch (e) {}
  const ext = fileExtOf(t);
  if (/^image\//.test(mime) || /^(png|jpe?g|gif|webp|bmp|heic|svg)$/.test(ext)) return 'img';
  if (/^video\//.test(mime) || /^(mp4|mkv|mov|webm|avi|m4v)$/.test(ext)) return 'video';
  if (/^audio\//.test(mime) || /^(mp3|m4a|wav|ogg|aac|opus)$/.test(ext)) return 'audio';
  if (/pdf/.test(mime) || ext === 'pdf') return 'pdf';
  if (/^(docx?|rtf|txt)$/.test(ext) || /word/.test(mime)) return 'doc';
  if (/^(xlsx?|csv)$/.test(ext) || /sheet/.test(mime)) return 'sheet';
  if (/^(pptx?)$/.test(ext) || /presentation/.test(mime)) return 'slides';
  if (/^(zip|rar|7z)$/.test(ext)) return 'zip';
  return 'file';
}
const FILE_ICONS = {
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3v5h5M8.5 16.5h7M8.5 12.5h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3v5h5M8.5 12h7M8.5 15.5h7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  sheet: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 12h8M8 15.5h8M11.5 12v6.5" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  slides: '<rect x="4" y="5" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 16v3M9 20h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  img: '<rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="10" r="1.4" fill="currentColor"/><path d="M5.5 17l4.5-4.5 3 3 2.5-2.5 3 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10.5 9.5l4.5 2.5-4.5 2.5z" fill="currentColor"/>',
  audio: '<path d="M9 17V6l9-2v11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="2.3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="16" cy="15.5" r="2.3" fill="none" stroke="currentColor" stroke-width="1.7"/>',
  zip: '<rect x="5" y="4" width="14" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M11 4v2M13 6v2M11 8v2M13 10v2M11 12v2" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="10.6" y="14" width="2.8" height="3" rx=".6" fill="currentColor"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'
};
function fileIconSvg(t) {
  const k = fileKindOf(t);
  return '<svg viewBox="0 0 24 24" aria-hidden="true" class="t-src-ic">' + (FILE_ICONS[k] || FILE_ICONS.file) + '</svg>';
}


/* v494: «حل شيت 1» مايسبقش «شيت 1» — تعليم الحل بيعلّم الأصل، وفك الأصل بيفك حلوله */
function topicAllOf(s) {
  const out = [];
  (s.topics || []).forEach(function (t) {
    out.push(t);
    (t.children || []).forEach(function (k) { out.push(k); });
  });
  return out;
}
function topicBaseTitle(title) {
  return normTitle(title).replace(/^(حل|حلول|اجابه|إجابة)\s+/, '');
}
function topicCascadeDone(s, t, on) {
  const my = normTitle(t.title);
  const base = topicBaseTitle(t.title);
  const all = topicAllOf(s);
  if (on) {
    if (base && base !== my) {
      all.forEach(function (o) {
        if (normTitle(o.title) === base && leafPct(o) < 100) setLeafPct(o, 100);
      });
    }
  } else {
    all.forEach(function (o) {
      if (normTitle(o.title) !== my && topicBaseTitle(o.title) === my && leafPct(o) >= 100) setLeafPct(o, 0);
    });
  }
}

function topicRowHtml(s, t, siblings, inner, opt) {
  opt = opt || {};
  const idx = siblings.indexOf(t);
  const kids = childrenOf(s, t.id);
  const isParent = kids.length > 0;
  const done = topicDone(s, t);
  const doneKids = kids.filter(function (k) { return k.done; }).length;
  const sid = esc(s.id), tid = esc(t.id);
  const notes = topicNotesOf(s, t);
  const pct = kids.length ? Math.round((doneKids / kids.length) * 100) : 0;
  const chev = '<svg class="chev-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"></path></svg>';
  const titleHtml = isParent
    ? '<button type="button" class="t-name t-name-btn" data-act="chapter-open" data-topic="' + tid + '"><span dir="auto">' + esc(t.title) + '</span>' + chev + '</button>'
    : '<button type="button" class="t-name t-name-btn" data-act="item-open" data-subject="' + sid + '" data-topic="' + tid + '"><span dir="auto">' + esc(t.title) + '</span>' + chev + '</button>';

  if (isParent) {
    return '<div class="topic-row is-parent' + (done ? ' is-done' : '') + '" data-subject="' + sid + '" data-topic="' + tid + '">'
      + '<div class="tr-main">'
      + '<button type="button" class="tr-tick' + (done ? ' ok' : '') + '" data-act="rsheet-done" data-subject="' + sid + '" data-topic="' + tid + '" aria-label="خلص">✓</button>'
      + '<div class="t-body">'
      + '<div class="ch-line">' + titleHtml + (siblings.length > 1 ? '<span class="ch-seq">' + (idx + 1) + ' من ' + siblings.length + '</span>' : '') + '</div>'
      + '<div class="ch-meta"><b>' + pct + '%</b><span class="ch-dot">·</span><span>' + doneKids + '/' + kids.length + ' عنصر</span>' + (topicEstMin(s, t) > 0 ? '<span class="ch-dot">·</span><span>≈ ' + fmtEst(topicEstMin(s, t)) + '</span>' : '') + (pct ? '<span class="ch-mini"><i style="width:' + pct + '%"></i></span>' : '') + '</div>'
      + '</div>'
      + '<button type="button" class="tr-more" data-act="topic-menu" data-subject="' + sid + '" data-topic="' + tid + '" aria-label="خيارات">⋯</button>'
      + '</div>'
      + (inner || '')
      + '</div>';
  }

  const kindWord = TOPIC_KINDS[t.kind] || 'ملف';
  const ipct = leafPct(t);
  return '<div class="topic-row is-child' + (done ? ' is-done' : '') + (notes.length ? ' has-note' : '') + '" data-subject="' + sid + '" data-topic="' + tid + '">'
    + '<div class="tr-main">'
    + '<button type="button" class="tr-tick' + (done ? ' ok' : '') + '" data-act="rsheet-done" data-subject="' + sid + '" data-topic="' + tid + '" aria-label="خلص">✓</button>'
    + '<div class="t-body"><div class="t-line">' + titleHtml
    + (notes.length ? '<span class="t-notedot" aria-hidden="true"></span>' : '')
    + '<span class="t-kind">' + esc(kindWord) + '</span>'
    + (hasLocal(t)
      ? '<button type="button" class="t-src is-local" data-act="open-local" data-subject="' + sid + '" data-topic="' + tid + '" aria-label="افتح من الجهاز">' + fileIconSvg(t) + '</button>'
      : (srcUrl(s, t) ? '<button type="button" class="t-src" data-act="open-embed" data-subject="' + sid + '" data-topic="' + tid + '" aria-label="افتح الملف جوه التطبيق">' + fileIconSvg(t) + '</button>' : ''))
    + '</div>'
    + (!opt.noPath && t.path ? '<div class="t-meta"><span class="t-path" dir="ltr">' + esc(t.path) + '</span>' + (hasLocal(t) ? '<span class="t-local">على الجهاز · ' + fmtBytes((localMeta(t) || {}).size) + '</span>' : '') + '</div>' : '')
    + '</div>'
    + '<span class="t-pct">' + ipct + '%</span>'
    + '<button type="button" class="tr-more" data-act="topic-menu" data-subject="' + sid + '" data-topic="' + tid + '" aria-label="خيارات">⋯</button>'
    + '</div>'
    + '</div>';
}

const NAV_KEY = 'matloub.nav';
/* v165: الشاشة المفتوحة بتتحفظ للجلسة بس — قفل التطبيق وفتحه من جديد يبدأ من الرئيسية */
function navStore() { try { return window.sessionStorage; } catch (e) { try { return window.localStorage; } catch (e2) { return null; } } }
function navStoreGet(k) { try { const s = navStore(); return s ? s.getItem(k) : null; } catch (e) { return null; } }
function navStoreSet(k, v) { try { const s = navStore(); if (s) s.setItem(k, v); } catch (e) {} }
function navSnapshot() {
  return {
    tab: ui.tab,
    sub: ui.sub || null,
    subject: ui.reviewSubject || null,
    chapter: ui.reviewChapter || null,
    item: ui.reviewItem || null,
    saved: !!ui.savedPage,
    sheet: ui.sheet || null
  };
}
let navRestoring = false;
function saveNav() {
  if (navRestoring) return;
  navStoreSet(NAV_KEY, JSON.stringify(navSnapshot()));
}
function restoreNavWhenReady(raw, tries) {
  navRestoring = true;
  let n = null;
  try { n = JSON.parse(raw || navStoreGet(NAV_KEY) || 'null'); } catch (e) { n = null; }
  /* v215: بنرجع للتبويب اللي كان فيه بس — الشيتات بتقفل مع كل فتح أو تحديث */
  const okTab = ['today', 'all', 'review', 'timetable', 'stats', 'settings'];
  if (!routeLocked && n && n.tab && okTab.indexOf(n.tab) !== -1) ui.tab = n.tab;
  /* v273: لو كان فاتح صفحة جوه الإعدادات (زي الشكل والتنبيهات) نرجعها زي ما كانت */
  if (n && n.sub && ui.tab === 'settings') ui.sub = n.sub;
  ui.sheet = null;
  ui.reviewSubject = null;
  ui.reviewChapter = null;
  ui.reviewItem = null;
  ui.savedPage = false;
  navRestoring = false;
  render();
  saveNav();
  try { document.documentElement.classList.remove('is-booting'); } catch (e) {}
}

/* ===== v481: وضع ترتيب بالسحب — نفس التفاعل في أي مكان فيه ترتيب ===== */
function reorderPageHtml(s) {
  const parentId = (ui.reorder && ui.reorder.parentId) || null;
  const list = parentId ? childrenOf(s, parentId) : topTopics(s);
  const head = parentId ? 'ترتيب عناصر الفصل' : 'ترتيب الفصول';
  return `
    <div class="pg-top">
      <button type="button" class="pg-back" data-act="reorder-cancel" aria-label="إلغاء">→</button>
      <div class="pg-head">
        <h1 class="pg-title">تغيير الترتيب</h1>
        <div class="pg-kicker">اسحب أي شريط من مكانه لفوق أو لتحت</div>
      </div>
    </div>
    <div class="ro-wrap" data-sid="${esc(s.id)}" data-parent="${parentId ? esc(parentId) : ''}">
      ${list.map(function (t, i) {
        return '<div class="ro-strip" data-id="' + esc(t.id) + '">'
          + '<span class="ro-hand" aria-hidden="true">≡</span>'
          + '<span class="ro-body"><b dir="auto">' + esc(t.title) + '</b></span>'
          + '<span class="ro-num">' + (i + 1) + '</span>'
          + '</div>';
      }).join('')}
    </div>
    <div class="sheet-actions" style="margin-top:14px"><button type="button" class="btn primary" data-act="reorder-done">تم</button></div>`;
}

let roWire = null;
/* v487: سحب حقيقي بالمؤشر (Pointer Events).
   الشريط المسحوب بيتشال من التدفق كنسخة ثابتة (fixed) بتمشي مع الصباع،
   القايمة نفسها مابتتسحبش ولا بتتحرك (سكرول مقفول طول اللمسة)،
   ومكان النزول بيتحسب من إحداثيات الصباع على مكان الصفوف الأصلي — فمفيش اهتزاز.
   الصباع لو مال جانبيًا السحب مابيتلغيش، بناخد الحركة الرأسية بس. */
function wireReorder() {
  const wrap = el.sheet.querySelector('.ro-wrap');
  if (!wrap || wrap.__wired) return;
  wrap.__wired = true;
  const strips = function () { return Array.prototype.slice.call(wrap.querySelectorAll('.ro-strip')); };
  let ghost = null, dragEl = null, pid = null, startY = 0, offsetY = 0;
  let baseRects = [], from = -1, to = -1, hDrag = 0, savedScroll = null;

  function lockScroll(on) {
    try {
      if (on) {
        savedScroll = { sheet: el.sheet.style.overflow, body: document.body.style.overflow, html: document.documentElement.style.overflow, ta: el.sheet.style.touchAction };
        el.sheet.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        document.documentElement.style.overflow = 'hidden';
        el.sheet.style.touchAction = 'none';
      } else if (savedScroll) {
        el.sheet.style.overflow = savedScroll.sheet || '';
        document.body.style.overflow = savedScroll.body || '';
        document.documentElement.style.overflow = savedScroll.html || '';
        el.sheet.style.touchAction = savedScroll.ta || '';
        savedScroll = null;
      }
    } catch (eL) {}
  }
  function renumber() {
    strips().forEach(function (s2, i) { const n = s2.querySelector('.ro-num'); if (n) n.textContent = String(i + 1); });
  }
  function pickIndex(clientY) {
    const n = baseRects.length;
    const center = clientY - offsetY + hDrag / 2;
    let k = 0;
    for (let i = 0; i < n; i++) { if (center > baseRects[i].top + baseRects[i].height / 2) k = i + 1; }
    return Math.max(0, Math.min(k, n - 1));
  }
  function shiftFor(target) {
    /* بيفتح فراغ في مكان النزول، وبيعدّل الأرقام على طول عشان تشوف النتيجة قبل ما تسيب */
    strips().forEach(function (s2, i) {
      let d = 0, num = i + 1;
      if (i === from) { num = target + 1; }
      else if (target > from && i > from && i <= target) { d = -hDrag; num = i; }
      else if (target < from && i >= target && i < from) { d = hDrag; num = i + 2; }
      s2.style.transform = d ? 'translate3d(0,' + d + 'px,0)' : '';
      const n = s2.querySelector('.ro-num');
      if (n) n.textContent = String(num);
      if (i === from && ghost) { const g = ghost.querySelector('.ro-num'); if (g) g.textContent = String(num); }
    });
  }
  function finish(commit) {
    if (!dragEl) return;
    const all = strips();
    const rest = all.filter(function (s2) { return s2 !== dragEl; });
    const idx = commit ? Math.max(0, Math.min(to, rest.length)) : Math.max(0, Math.min(from, rest.length));
    rest.splice(idx, 0, dragEl);
    strips().forEach(function (s2) { s2.style.transform = ''; });
    dragEl.classList.remove('is-source');
    rest.forEach(function (s2) { wrap.appendChild(s2); });
    if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
    ghost = null; dragEl = null; pid = null; baseRects = []; from = -1; to = -1;
    renumber();
    lockScroll(false);
  }
  function onDown(ev) {
    if (dragEl) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const t = ev.target && ev.target.closest ? ev.target.closest('.ro-strip') : null;
    if (!t || !wrap.contains(t)) return;
    ev.preventDefault();
    ev.stopPropagation();
    const all = strips();
    from = all.indexOf(t);
    if (from < 0) return;
    to = from;
    baseRects = all.map(function (s2) { const r = s2.getBoundingClientRect(); return { top: r.top, height: r.height, left: r.left, width: r.width }; });
    hDrag = baseRects[from].height;
    const r0 = baseRects[from];
    startY = ev.clientY;
    offsetY = ev.clientY - r0.top;
    dragEl = t;
    t.classList.add('is-source');
    ghost = t.cloneNode(true);
    ghost.className = 'ro-strip ro-ghost';
    ghost.style.position = 'fixed';
    ghost.style.top = r0.top + 'px';
    ghost.style.left = r0.left + 'px';
    ghost.style.width = r0.width + 'px';
    ghost.style.height = r0.height + 'px';
    ghost.style.margin = '0';
    ghost.style.pointerEvents = 'none';
    ghost.style.transform = 'translate3d(0,0,0)';
    document.body.appendChild(ghost);
    pid = ev.pointerId;
    lockScroll(true);
  }
  function onMove(ev) {
    if (!dragEl || (pid !== null && ev.pointerId !== pid)) return;
    if (ev.cancelable) ev.preventDefault();
    const dy = ev.clientY - startY;
    ghost.style.transform = 'translate3d(0,' + dy + 'px,0)';
    const t2 = pickIndex(ev.clientY);
    if (t2 !== to) { to = t2; shiftFor(to); }
  }
  function onUp(ev) {
    if (!dragEl) return;
    if (ev && pid !== null && ev.pointerId !== pid) return;
    finish(!ev || ev.type === 'pointerup');
  }
  wrap.addEventListener('pointerdown', onDown, { passive: false });
  document.addEventListener('pointermove', onMove, { passive: false });
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
  /* شبكة أمان على أندرويد: أي حركة لمس أثناء السحب مابتسحبش الصفحة */
  wrap.addEventListener('touchmove', function (ev) { if (dragEl) { if (ev.cancelable) ev.preventDefault(); } }, { passive: false });
  roWire = { wrap: wrap };
}

function reorderApply() {
  const wrap = el.sheet.querySelector('.ro-wrap');
  if (!wrap) return;
  const sid = wrap.getAttribute('data-sid');
  const parentId = wrap.getAttribute('data-parent') || null;
  const s = reviewSubject(sid);
  if (!s) return;
  const ids = Array.prototype.slice.call(wrap.querySelectorAll('.ro-strip')).map(function (x) { return x.getAttribute('data-id'); });
  const group = parentId ? childrenOf(s, parentId) : topTopics(s);
  const posOf = group.map(function (t) { return s.topics.indexOf(t); }).sort(function (a, b) { return a - b; });
  const byId = {};
  group.forEach(function (t) { byId[t.id] = t; });
  ids.forEach(function (id, i) {
    const idx = posOf[i];
    if (idx != null && byId[id]) s.topics[idx] = byId[id];
  });
  saveStore();
  ui.reorder = null;
  renderReviewSheet();
  render();
  snack('الترتيب اتحفظ', null);
}

function renderReviewSheet() {
  if (ui.savedPage) { renderSavedPage(); return; }
  const s = reviewSubject(ui.reviewSubject);
  if (!s) return;
  if (ui.reorder && ui.reorder.sid === s.id) {
    el.sheet.style.setProperty('--sc', subjectColor(s.course));
    el.sheet.classList.add('is-page');
    el.sheet.innerHTML = reorderPageHtml(s);
    setTimeout(function () { try { wireReorder(); } catch (eW) {} }, 30);
    return;
  }
  if (ui.reviewItem) {
    const it = topicById(s, ui.reviewItem);
    if (it) { renderItemPage(s, it); return; }
    ui.reviewItem = null;
  }
  if (ui.reviewChapter) {
    const c = (s.topics || []).filter(function (x) { return x.id === ui.reviewChapter; })[0];
    if (c) { renderChapterPage(s, c); return; }
    ui.reviewChapter = null;
  }
  const d = parseDue(s.examAt);
  const tops = topTopics(s);
  const rows = tops.map(function (t) {
    const kids = childrenOf(s, t.id);
    let inner = '';
    if (kids.length && ui.openTopics[t.id]) {
      inner = '<div class="ch-kids">' + kids.map(function (k) { return topicRowHtml(s, k, kids); }).join('') + '</div>';
    }
    return topicRowHtml(s, t, tops, inner);
  }).join('');
  const parentOptions = tops.map(function (t) {
    return '<option value="' + esc(t.id) + '">' + esc(t.title) + '</option>';
  }).join('');
  const sp = subjectPct(s);
  const leaves = leavesOf(s);
  try { setTimeout(function () { pushFileIndex(s); }, 400); } catch (eFI) {}
  el.sheet.style.setProperty('--sc', subjectColor(s.course));
  /* v480: المادة بقت صفحة كاملة ليها مكانها — نفس نظام صفحات الفصل والعنصر */
  el.sheet.classList.add('is-page');
  el.sheet.innerHTML = `
    <div class="pg-top subj-top">
      <button type="button" class="pg-back" data-act="sheet-close" aria-label="رجوع">→</button>
      <div class="pg-head">
        <h1 class="pg-title" dir="auto">${esc(s.title)}</h1>
        <div class="pg-kicker">${esc(s.course || 'مادة')} · ${tops.length} فصل</div>
      </div>
      <div class="subj-figs"><b>${sp.pct}%</b><span>${sp.done}/${sp.total} عنصر</span></div>
    </div>
    ${sp.pct ? '<div class="pg-bar"><i style="width:' + sp.pct + '%"></i></div>' : ''}
    <div class="pg-meta">
      <span>الفاينل: <b>${d ? esc(fmtDay(d)) + (hasTime(s.examAt) ? ' · ' + hhmm(d) : '') : 'مش محدد'}</b></span>
      <span>الوقت: <b>${fmtDur(subjectTimeMs(s))}</b></span>
      ${subjectEstMin(s) > 0 ? '<span>تقديري ≈ <b>' + fmtEst(subjectEstMin(s)) + '</b></span>' : ''}
    </div>
    ${studyPlanHtml(s)}
    ${fileIndexHtml(s)}
    <div class="pg-state">
      <button type="button" class="pg-pill" data-act="rsheet-new-open">موضوع +</button>
      <button type="button" class="pg-pill" data-act="session-toggle" data-subject="${esc(s.id)}">${s.startedAt ? 'اقفل الجلسة' : 'ابدأ جلسة'}</button>
      ${subjectStarted(s) ? '<button type="button" class="pg-pill" data-act="subject-stop" data-id="' + esc(s.id) + '">وقف المادة</button>' : ''}
    </div>
    ${(!s.startedAt && s.lastChunk && s.lastChunk.auto) ? '<div class="sh-note"><span>' + (s.lastChunk.capped ? 'الجلسة اللي فاتت اتقفلت لوحدها بعد 4 ساعات' : 'الجلسة اللي فاتت اتقفلت لوحدها') + ' · الوقت المسجل: ' + fmtDur(s.lastChunk.ms) + '</span><button type="button" class="mini" data-act="undo-chunk" data-subject="' + esc(s.id) + '">امسحها</button></div>' : ''}
    <div class="pg-sec">المواضيع<span>${tops.length} فصل</span></div>
    ${rows || '<div class="nt-empty">مفيش مواضيع في المادة دي لسه</div>'}
    ${s.srcNote ? '<div class="rev-note">' + esc(s.srcNote) + '</div>' : ''}
    <div class="pg-sec">ملاحظات<span>${notesPending(s)}</span></div>
    ${notesBlockHtml(s, true)}
    <div class="sheet-actions" style="margin-top:16px"><button type="button" class="btn ghost" data-act="sheet-close">تم</button></div>`;
}

/* ---------- local copies (bytes kept on the device) ---------- */
function fmtBytes(n) {
  n = Number(n) || 0;
  const en = (typeof LANG !== 'undefined' && LANG === 'en');
  if (n < 1024) return n + (en ? ' B' : ' بايت');
  if (n < 1024 * 1024) return Math.round(n / 1024) + (en ? ' KB' : ' كيلو');
  if (n < 1024 * 1024 * 1024) return (Math.round((n / (1024 * 1024)) * 10) / 10) + (en ? ' MB' : ' ميجا');
  return (Math.round((n / (1024 * 1024 * 1024)) * 10) / 10) + (en ? ' GB' : ' جيجا');
}
function localFilesMap() {
  if (!store) return {};
  if (!store.localFiles || typeof store.localFiles !== 'object') store.localFiles = {};
  return store.localFiles;
}
function localKey(t) { return t ? (t.srcKey || ('p:' + (t.path || t.id))) : ''; }
function localMeta(t) { return localFilesMap()[localKey(t)] || null; }
function hasLocal(t) { return !!localMeta(t) || !!(t && t.book && localFilesMap()['book:' + t.book]); }

function fileGet(key) {
  return new Promise(function (resolve) {
    if (!db) { resolve(null); return; }
    try {
      const r = db.transaction(DB_FILES, 'readonly').objectStore(DB_FILES).get(key);
      r.onsuccess = function () { resolve(r.result || null); };
      r.onerror = function () { resolve(null); };
    } catch (e) { resolve(null); }
  });
}
let autoBkPending = {};
try { autoBkPending = JSON.parse(localStorage.getItem('matloub.bkPending') || '{}') || {}; } catch (e) { autoBkPending = {}; }
function bkPendingSave() { try { localStorage.setItem('matloub.bkPending', JSON.stringify(autoBkPending)); } catch (e) {} }
/* v233: الطابور كان في الذاكرة بس، فأي ملف اتحفظ قبل قفل التطبيق ماكانش بيترفع أبدًا.
   دلوقتي بيتخزن، وبنعيد بناءه من الملفات اللي على الجهاز اللي لسه مش مرفوعة. */
async function driveSeedQueue() {
  try {
    const ents = await idbEntries();
    const ids = driveCfg().ids || {};
    let added = 0;
    for (let i = 0; i < ents.length; i++) {
      const k = ents[i].key;
      if (!k || ids[k]) continue;
      if (k.indexOf('voice:') === 0) continue;   /* v373: التسجيلات مش بتترفع تلقائي */
      if (!autoBkPending[k]) { autoBkPending[k] = 1; added++; }
    }
    if (added) bkPendingSave();
    return added;
  } catch (e) { return 0; }
}
function filePutOnce(key, blob) {
  return new Promise(function (resolve, reject) {
    if (!db) { reject(new Error('no db')); return; }
    let tx;
    try { tx = db.transaction(DB_FILES, 'readwrite'); } catch (e) { reject(e); return; }
    try { tx.objectStore(DB_FILES).put(blob, key); } catch (e) { reject(e); return; }
    tx.oncomplete = function () { autoBkPending[key] = 1; bkPendingSave(); resolve(true); scheduleAutoBackup(); };
    tx.onerror = function () { reject(tx.error || new Error('put failed')); };
    tx.onabort = function () { reject(tx.error || new Error('put aborted')); };
  });
}
/* v289: لو الحفظ فشل لأن الداتابيز ناقصة ستور، بنصلّحها ونجرب تاني مرة واحدة */
function filePut(key, blob) {
  return filePutOnce(key, blob).catch(function (e) {
    return repairDbStores(db).then(function (d) {
      db = d;
      if (!db) throw e;
      return filePutOnce(key, blob);
    });
  });
}
function fileDel(key) {
  return new Promise(function (resolve) {
    if (!db) { resolve(false); return; }
    try {
      const tx = db.transaction(DB_FILES, 'readwrite');
      tx.objectStore(DB_FILES).delete(key);
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { resolve(false); };
    } catch (e) { resolve(false); }
  });
}

function pickLocalFile(sid, tid) {
  const s = reviewSubject(sid);
  const t = s ? topicById(s, tid) : null;
  if (!t) return;
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.id = 'localFilePicker';
  inp.style.position = 'fixed';
  inp.style.left = '-9999px';
  document.body.appendChild(inp);
  inp.addEventListener('change', function () {
    const f = inp.files && inp.files[0];
    if (inp.parentNode) inp.parentNode.removeChild(inp);
    if (f) saveLocalFile(t, f);
  });
  inp.click();
}

/* ================= v187: مركز الإشعارات ================= */
const NOTIF_KEY = 'matloub.notifs';
const NOTIF_MAX = 120;
function notifLoad() {
  try { const a = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function notifSave(a) {
  try { localStorage.setItem(NOTIF_KEY, JSON.stringify((a || []).slice(0, NOTIF_MAX))); } catch (e) {}
  notifPaint();
}
function pushNotif(o) {
  if (!o || !o.id) return;
  const a = notifLoad();
  if (a.some(function (x) { return String(x.id) === String(o.id); })) return;
  a.unshift({
    id: String(o.id), ts: o.ts || Date.now(),
    title: String(o.title || ''), body: String(o.body || ''),
    kind: o.kind || 'info',
    priority: o.priority === 'high' ? 'high' : 'normal',
    target: o.target || null, read: false
  });
  notifSave(a);
}
function notifUnreadCount() { return notifLoad().filter(function (x) { return !x.read; }).length; }
function notifMarkRead(id) {
  const a = notifLoad();
  a.forEach(function (x) { if (String(x.id) === String(id)) x.read = true; });
  notifSave(a);
}
function notifDel(id) { notifSave(notifLoad().filter(function (x) { return String(x.id) !== String(id); })); }
function notifClearAll() { notifSave([]); }
function notifWhen(ts) {
  const d = new Date(ts || 0);
  if (isNaN(d.getTime())) return '';
  const diff = dayDiff(new Date(), d);
  if (diff <= 0) return T('النهاردة ', 'Today ') + ampm(d);
  if (diff === 1) return T('امبارح ', 'Yesterday ') + ampm(d);
  return fmtDay(d) + ' ' + ampm(d);
}
function notifIcon(kind) {
  if (kind === 'message') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-5 4z"></path></svg>';
  if (kind === 'item') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>';
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 3 .6 4.6 1.6 5.8.5.6.1 1.7-.7 1.7H5.1c-.8 0-1.2-1.1-.7-1.7C5.4 13.6 6 12 6 9z"></path><path d="M9.5 19a2.5 2.5 0 0 0 5 0"></path></svg>';
}
/* v245: سؤال «تم / لم يتم» جوه كارت الإشعار — الضغطة على الزرارين دول مابتفتحش الكارت،
   والإجابة بتتسجل على الحاجة نفسها وبتفضل محفوظة. */
/* إشعارات التحديثات: «تم» / «لم يتم» — رد على التعديل نفسه، مش تعليم مهمة */
function isReleaseNote(n) { return !!n && String(n.id || '').indexOf('done-') >= 0; }
function relAnswersHtml() {
  const list = notifLoad().filter(isReleaseNote);
  const ans = list.filter(function (n) { return n.relAns; });
  let h = '<div class="set-card"><div class="set-row"><div><div class="label">' + T('ملاحظاتك على التحديثات', 'Your update feedback') + '</div><div class="sub">'
    + (ans.length ? T(ans.length + ' تحديث مسجل', ans.length + ' logged') : T('لسه مفيش ردود', 'No answers yet')) + '</div></div></div>';
  ans.slice(0, 12).forEach(function (n) {
    h += '<div class="set-row"><div><div class="label">' + esc(n.title || '') + '</div><div class="sub">'
      + (n.relAns === 'ok' ? T('تم', 'Done') : T('لم يتم', 'Not done')) + ' · ' + esc(notifWhen(n.relAnsAt || n.ts)) + '</div></div></div>';
  });
  h += '</div>';
  if (ans.length) h += '<div class="set-actions"><button type="button" class="btn ghost" data-act="rel-share">' + T('ابعت الردود على واتساب', 'Send answers to WhatsApp') + '</button></div>';
  return h;
}
/* v547: كل نوع إشعار وله أزراره — تذكير مهمة بس هو اللي بياخد «تم» و«غفوة»،
   وإشعار اللقطة بياخد «افتح اللقطة»، وإشعار الملف «افتح الملف». مفيش أزرار مالهاش معنى. */
function notifActsHtml(n) {
  if (!n) return '';
  const t = n.target || null;
  if (n.kind === 'task' && t && t.kind === 'item' && t.id) {
    return '<div class="nt-acts">'
      + '<button type="button" class="nt-btn ok" data-act="notif-answer" data-ans="done" data-iid="' + esc(t.id) + '" data-nid="' + esc(n.id) + '">' + T('تم', 'Done') + '</button>'
      + '<button type="button" class="nt-btn" data-act="notif-snooze" data-id="' + esc(n.id) + '">' + T('غفوة ٣٠ دقيقة', 'Snooze 30m') + '</button>'
      + '</div>';
  }
  if (t && t.kind === 'img' && t.key) {
    return '<div class="nt-acts"><button type="button" class="nt-btn" data-act="notif-open-img" data-key="' + esc(t.key) + '" data-id="' + esc(n.id) + '">' + T('افتح اللقطة', 'Open snippet') + '</button></div>';
  }
  if (t && t.kind === 'note' && t.sid) {
    return '<div class="nt-acts"><button type="button" class="nt-btn" data-act="notif-open-note" data-sid="' + esc(t.sid) + '" data-tid="' + esc(t.tid || '') + '" data-nid2="' + esc(t.nid || '') + '" data-id="' + esc(n.id) + '">' + T('افتح الملاحظة', 'Open note') + '</button></div>';
  }
  if (t && t.kind === 'file' && t.sid) {
    return '<div class="nt-acts"><button type="button" class="nt-btn" data-act="notif-open-file" data-sid="' + esc(t.sid) + '" data-tid="' + esc(t.tid || '') + '" data-id="' + esc(n.id) + '">' + T('افتح الملف', 'Open file') + '</button></div>';
  }
  return '';
}
function notifRowHtml(n) {
  return '<div class="nt-row' + (n.read ? '' : ' is-unread') + '">'
    + '<button type="button" class="nt-main" data-act="notif-row" data-id="' + esc(n.id) + '">'
    + '<span class="nt-ic">' + notifIcon(n.kind) + '</span>'
    + '<span class="nt-txt"><span class="nt-title">' + esc(n.title) + '</span>'
    + (n.body ? '<span class="nt-body">' + esc(n.body) + '</span>' : '')
    + '<span class="nt-when">' + esc(notifWhen(n.ts)) + '</span></span>'
    + '</button>'
    + '<button type="button" class="nt-x" data-act="notif-del" data-id="' + esc(n.id) + '" aria-label="' + T('امسح الإشعار', 'Delete notification') + '">×</button>'
    + notifActsHtml(n)
    + '</div>';
}
function notifPageHtml() {
  const a = notifLoad();
  let h = '<div class="pg-top">'
    + '<button type="button" class="pg-back" data-act="notif-close-page" aria-label="' + T('رجوع', 'Back') + '">→</button>'
    + '<div class="pg-title">' + T('الإشعارات', 'Notifications') + '</div>'
    + (a.length ? '<button type="button" class="mini txt" data-act="notif-clear">' + T('امسح الكل', 'Clear all') + '</button>' : '')
    + '</div>';
  h += a.length ? a.map(notifRowHtml).join('') : '<div class="nt-empty">' + T('مفيش إشعارات لسه', 'No notifications yet') + '</div>';
  return h;
}
function notifStripHtml() {
  /* v346: لو الشريط مقفول من × أو من الإعدادات، مفيش شريط — الإشعارات بتفضل في الجرس */
  if (prefs.stripOn === false) return '';
  const un = notifLoad().filter(function (x) { return !x.read; });
  if (!un.length) return '';
  /* v341: سطر واحد رفيع — اللي بعده بيتشاف من الجرس، عشان الشاشة الأولى تفضل للشغل */
  const hi = un.filter(function (x) { return x.priority === 'high'; })[0] || un[0] || null;
  if (!hi) return '';
  return '<div class="ns-slim">'
    + '<span class="ns-ic">' + notifIcon(hi.kind) + '</span>'
    + '<button type="button" class="ns-one" data-act="notif-row" data-id="' + esc(hi.id) + '">' + esc(String(hi.title || '')) + '</button>'
    + '<button type="button" class="ns-x" data-act="notif-read" data-id="' + esc(hi.id) + '" aria-label="' + T('شيله من فوق', 'Dismiss') + '">×</button>'
    + '</div>';
}
function notifPaint() {
  const badge = document.getElementById('notifBadge');
  const n = notifUnreadCount();
  if (badge) { badge.textContent = n > 9 ? '9+' : String(n); badge.hidden = !n || faceMuted(); }
  const strip = document.getElementById('notifStrip');
  if (strip) {
    const h = notifStripHtml();
    const stripChanged = (h !== strip.__lastHtml);
    strip.__lastHtml = h;
    strip.innerHTML = h;
    strip.hidden = !h || faceMuted();
    /* v473: الشريط مابقاش ملزوق تحت الهيدر — بقى كارت عايم تحت، مش بيزق المحتوى */
    strip.style.top = '';
    try { document.body.classList.toggle('has-nstrip', !!h); } catch (eN) {}
    if (h) trDom(strip);
    /* v244: إشعار جديد لسه ظاهر — الكارت بياخد حركة دخول في نفس اللحظة */
    if (h && stripChanged) growForceFresh(strip);
  }
  const page = document.getElementById('notifPage');
  if (page && !page.hidden) {
    const list = document.getElementById('notifList');
    if (list) { list.innerHTML = notifPageHtml(); trDom(list); }
  }
}
function openNotifs() {
  const page = document.getElementById('notifPage');
  if (!page) return;
  try { growReset(page); } catch (e) {}
  page.hidden = false;
  notifPaint();
  const list = document.getElementById('notifList');
  if (list) list.scrollTop = 0;
  /* v244: قائمة الإشعارات بتاخد حركة كل مرة تتفتح، مش أول مرة بس */
  growForceFresh(page);
  if (navTopKind() !== 'notifs') navPushLayer('notifs', closeNotifsNow);
}
function closeNotifsNow() {
  const page = document.getElementById('notifPage');
  if (page) page.hidden = true;
}
function closeNotifs() {
  if (navHas('notifs')) { navPop('notifs'); return; }
  closeNotifsNow();
}
function openNotifRow(id) {
  const n = notifLoad().filter(function (x) { return String(x.id) === String(id); })[0];
  if (!n) return;
  notifMarkRead(id);
  const t = n.target || null;
  /* v547: الإشعار بيفتح اللي هو عنه بالظبط */
  if (t && t.kind === 'img' && t.key) { try { stOpen(t.key, true); } catch (eI) {} return; }
  if (t && t.kind === 'note' && t.sid) {
    openModal({ kind: 'note-view', sid: t.sid, tid: t.tid || null, nid: t.nid || null });
    return;
  }
  if (t && t.kind === 'file' && t.sid) { try { openFileFlow(t.sid, t.tid || null); } catch (eF) {} return; }
  if (t && t.kind === 'item' && t.id) {
    const there = (state.items || []).some(function (i) { return String(i.id) === String(t.id); });
    if (there) {
      /* v247: تفاصيل الإشعار فيها نفس «تم / لم يتم»، والاتنين بيسجلوا على نفس الحاجة */
      openModal({ kind: 'notif-ask', title: n.title, text: n.body, ts: n.ts, iid: String(t.id), nid: String(n.id) });
    }
    else { snack(T('الحاجة دي مبقاش موجودة', 'That item is gone'), null); }
    return;
  }
  /* v261: إشعار التحديث بيفتح تفاصيله، وجوّه «تم / لم يتم» — مفيش أزرار على الكارت بره */
  if (isReleaseNote(n)) {
    openModal({ kind: 'notif-ask', rel: true, title: n.title, text: n.body, ts: n.ts, nid: String(n.id) });
    return;
  }
  if (n.kind === 'message') {
    openModal({ kind: 'notif-view', title: n.title, text: n.body, ts: n.ts });
    return;
  }
  openNotifs();
}
let ringCtx = null;
function ringOnce() {
  try {
    if (isAndroidApp()) return; /* أندرويد بيرن بصوته هو */
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ringCtx) ringCtx = new AC();
    const c = ringCtx;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    const t0 = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
    g.connect(c.destination);
    [880, 1320].forEach(function (f, i) {
      const o = c.createOscillator();
      o.type = 'sine'; o.frequency.value = f;
      o.connect(g); o.start(t0 + i * 0.03); o.stop(t0 + 0.95);
    });
  } catch (e) {}
}

/* ---------- v249: سجل التغييرات — مش إشعارات ---------- */
/* ---------- علامة «خلصت» من بره التطبيق (notify.json) ---------- */
/* v187: رنة واحدة نضيفة، مفيش تكرار */
function fireLoud(title, body) {
  /* v329: والموبايل على وشه مفيش رنة ولا إشعار — الكارت بيفضل مستني في القايمة */
  if (faceMuted()) return;
  try { localStorage.setItem('matloub.lastFire', String(Date.now())); } catch (e) {}
  try {
    if (isAndroidApp() && window.Mataloub && window.Mataloub.notify) window.Mataloub.notify(title, body);
    else if ('Notification' in window && Notification.permission === 'granted') {
      const nn = new Notification(title, { body: body, tag: 'matloub-notif', silent: true });
      nn.onclick = function () { try { window.focus(); } catch (e) {} nn.close(); openNotifs(); };
    }
  } catch (e) {}
  ringOnce();
}
function stopLoud() {}
async function checkNotifyMark() {
  try {
    const r = await fetch('./notify.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    try { localStorage.setItem('matloub.lastCheck', String(Date.now())); } catch (e) {}
    const id = String(j.id || j.at || '');
    if (!id) return;
    /* لو التطبيق نفسه بعت الإشعار ده وهو مقفول، مانرنّش تاني */
    try {
      if (window.Mataloub && window.Mataloub.notifyMark && window.Mataloub.notifyMark() === id) {
        try { localStorage.setItem('matloub.notifyMark', id); } catch (e) {}
        return;
      }
    } catch (e) {}
    let seen = '';
    try { seen = localStorage.getItem('matloub.notifyMark') || ''; } catch (e) {}
    if (id === seen) return;
    try { localStorage.setItem('matloub.notifyMark', id); } catch (e) {}
    pushNotif({
      id: 'msg-' + id, ts: Date.now(),
      title: j.title || 'خلصنا', body: j.body || 'الشغل اللي طلبته خلص',
      kind: 'message', priority: j.priority === 'high' ? 'high' : 'normal',
      target: j.target || null
    });
    fireLoud(j.title || 'خلصنا', j.body || 'الشغل اللي طلبته خلص');
  } catch (e) {}
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible') { stopLoud(); checkNotifyMark(); }
});
document.addEventListener('input', function (e) {
  if (!e.target || e.target.id !== 'stFilter') return;
  ui.storageFilter = e.target.value;
  clearTimeout(window.__stT);
  window.__stT = setTimeout(function () {
    paintStorage();
    const i = document.getElementById('stFilter');
    if (i) { try { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } catch (er) {} }
  }, 350);
});

/* ---------- فحص الملفات: هل اللي نزل ملف فعلاً؟ ---------- */
function sniffHead(bytes) {
  const n = bytes.length;
  const b = function (i) { return bytes[i]; };
  let txt = '';
  try {
    const lim = Math.min(n, 1024);
    for (let i = 0; i < lim; i++) txt += String.fromCharCode(bytes[i]);
  } catch (e) {}
  const low = txt.toLowerCase();
  const flat = low.replace(/\s+/g, ' ').trim();
  const isPdf = n > 4 && b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46;
  const isJpg = n > 3 && b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF;
  const isPng = n > 8 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4E && b(3) === 0x47;
  const isZip = n > 4 && b(0) === 0x50 && b(1) === 0x4B;
  const isMp4 = n > 12 && low.indexOf('ftyp') > 0 && low.indexOf('ftyp') < 12;
  const isWebm = n > 4 && b(0) === 0x1A && b(1) === 0x45 && b(2) === 0xDF && b(3) === 0xA3;
  const isMp3 = n > 3 && ((b(0) === 0x49 && b(1) === 0x44 && b(2) === 0x33) || (b(0) === 0xFF && (b(1) & 0xE0) === 0xE0));
  const isOgg = n > 4 && b(0) === 0x4F && b(1) === 0x67 && b(2) === 0x67 && b(3) === 0x53;
  const isHtml = flat.indexOf('<!doctype') === 0 || flat.indexOf('<html') === 0 || flat.indexOf('<?xml') === 0 || flat.indexOf('<head') === 0;
  const isLogin = isHtml && /login\.microsoftonline|sign in to your account|adfs|shibboleth|<title>sign in|name="username"|id="password"|his-login|microsoftonline\.com/.test(flat);
  let kind = 'other';
  if (isPdf) kind = 'pdf';
  else if (isPng || isJpg) kind = 'image';
  else if (isMp4 || isWebm) kind = 'video';
  else if (isMp3 || isOgg) kind = 'audio';
  else if (isZip) kind = 'zip';
  else if (isLogin) kind = 'login';
  else if (isHtml) kind = 'html';
  return { kind: kind, login: isLogin };
}
async function sniffBlob(blob) {
  try {
    const buf = await blob.slice(0, 1024).arrayBuffer();
    return sniffHead(new Uint8Array(buf));
  } catch (e) { return { kind: 'other', login: false }; }
}
function guessMime(name) {
  const n = String(name || '').toLowerCase();
  if (/\.pdf$/.test(n)) return 'application/pdf';
  if (/\.mp4$/.test(n) || /\.m4v$/.test(n)) return 'video/mp4';
  if (/\.webm$/.test(n)) return 'video/webm';
  if (/\.mov$/.test(n)) return 'video/quicktime';
  if (/\.mkv$/.test(n)) return 'video/x-matroska';
  if (/\.mp3$/.test(n)) return 'audio/mpeg';
  if (/\.m4a$/.test(n)) return 'audio/mp4';
  if (/\.wav$/.test(n)) return 'audio/wav';
  if (/\.ogg$/.test(n) || /\.opus$/.test(n)) return 'audio/ogg';
  if (/\.png$/.test(n)) return 'image/png';
  if (/\.jpe?g$/.test(n)) return 'image/jpeg';
  if (/\.webp$/.test(n)) return 'image/webp';
  if (/\.docx?$/.test(n)) return 'application/msword';
  if (/\.pptx?$/.test(n)) return 'application/vnd.ms-powerpoint';
  return '';
}
function effType(name, type) {
  const t = String(type || '').toLowerCase();
  if (!t || t === 'application/octet-stream' || t === 'binary/octet-stream' || t === 'application/unknown') {
    return guessMime(name) || t;
  }
  return t;
}
function expectedKind(name, mime, path) {
  const t = String(name || '') + ' ' + String(path || '');
  if (/\.pdf$/i.test(String(name || '')) || /\.pdf$/i.test(String(path || '')) || /pdf/i.test(String(mime || ''))) return 'pdf';
  if (/^image\//i.test(mime || '') || /\.(png|jpe?g|gif|webp|heic)$/i.test(t)) return 'image';
  if (/^video\//i.test(mime || '') || /\.(mp4|webm|mkv|mov)$/i.test(t)) return 'video';
  if (/^audio\//i.test(mime || '') || /\.(mp3|m4a|ogg|wav|opus)$/i.test(t)) return 'audio';
  return '';
}
function markSaveBlock(sid, tid, why) {
  const s = reviewSubject(sid);
  const t = s ? topicById(s, tid) : null;
  ui.saveBlock = { key: t ? localKey(t) : '', sid: sid, tid: tid, why: why };
}

/* ---------- التخزين ---------- */
let storageCache = null;
function idbKeys(prefix) {
  return new Promise(function (resolve) {
    const out = [];
    if (!db) { resolve(out); return; }
    try {
      const req = db.transaction(DB_FILES, 'readonly').objectStore(DB_FILES).openCursor();
      req.onsuccess = function () {
        const c = req.result;
        if (!c) { resolve(out); return; }
        const k = String(c.key);
        if (!prefix || k.indexOf(prefix) === 0) out.push(k);
        c.continue();
      };
      req.onerror = function () { resolve(out); };
    } catch (e) { resolve(out); }
  });
}
function idbEntries() {
  return new Promise(function (resolve) {
    const out = [];
    if (!db) { resolve(out); return; }
    try {
      const req = db.transaction(DB_FILES, 'readonly').objectStore(DB_FILES).openCursor();
      req.onsuccess = function () {
        const c = req.result;
        if (!c) { resolve(out); return; }
        out.push({ key: String(c.key), blob: c.value });
        c.continue();
      };
      req.onerror = function () { resolve(out); };
    } catch (e) { resolve(out); }
  });
}
function storageSubjectMap() {
  const out = {};
  const rev = reviewState();
  /* الملاحظات بتتخزن في noteMap، والصور بتبع المادة/المحاضرة اللي الملاحظة فيها */
  const nm = rev.noteMap || {};
  Object.keys(nm).forEach(function (k) {
    const arr = nm[k];
    if (!Array.isArray(arr)) return;
    let sid0 = '', subjName = '', title = '';
    rev.subjects.forEach(function (sub) {
      (sub.topics || []).forEach(function (t) {
        const key0 = 't:' + (t.srcKey || ('id:' + t.id));
        if (key0 === k) { sid0 = sub.id; subjName = sub.title; title = t.title; }
      });
    });
    arr.forEach(function (n) {
      (n.images || []).forEach(function (ik) { out[ik] = { sid: sid0, subject: subjName, title: title, note: true }; });
    });
  });
  rev.subjects.forEach(function (sub) {
    (sub.topics || []).forEach(function (t) {
      out[localKey(t)] = { sid: sub.id, subject: sub.title, title: t.title };
      (t.notes || []).forEach(function (n) {
        (n.images || []).forEach(function (k) { out[k] = { sid: sub.id, subject: sub.title, title: t.title, note: true }; });
      });
    });
    (sub.notes || []).forEach(function (n) {
      (n.images || []).forEach(function (k) { out[k] = { sid: sub.id, subject: sub.title, title: sub.title, note: true }; });
    });
  });
  return out;
}

async function storageScan() {
  const ents = await idbEntries();
  const smap = storageSubjectMap();
  const files = [];
  const imgs = [];
  const groups = {};
  let noteBytes = 0, noteCount = 0;
  const bucket = function (name) {
    const k = name || 'من غير مادة';
    if (!groups[k]) groups[k] = { name: k, files: [], imgs: [], noteBytes: 0, noteCount: 0, bytes: 0 };
    return groups[k];
  };
  for (let i = 0; i < ents.length; i++) {
    const k = ents[i].key, blob = ents[i].blob;
    const size = (blob && blob.size) || 0;
    const info0 = smap[k] || null;
    const subjName = info0 ? info0.subject : 'من غير مادة';
    if (k.indexOf('note:') === 0) {
      noteBytes += size; noteCount++;
      const im = { key: k, size: size, subject: subjName, title: info0 ? info0.title : '', img: true };
      imgs.push(im);
      const g0 = bucket(subjName);
      g0.imgs.push(im); g0.noteBytes += size; g0.noteCount++; g0.bytes += size;
      continue;
    }
    const meta = localFilesMap()[k] || {};
    const name = meta.name || k;
    const info = blob ? await sniffBlob(blob) : { kind: 'other' };
    const want = expectedKind(name, meta.type || (blob && blob.type) || '', '');
    const bad = !blob || (want && info.kind !== want) || info.kind === 'html' || info.kind === 'login';
    const f = { key: k, size: size, name: name, type: meta.type || '', at: meta.at || 0, kind: info.kind, bad: bad, subject: subjName, title: info0 ? info0.title : name };
    files.push(f);
    const g = bucket(subjName);
    g.files.push(f);
    g.bytes += size;
  }
  files.sort(function (a, b) { return b.size - a.size; });
  imgs.sort(function (a, b) { return b.size - a.size; });
  let used = 0, quota = 0;
  try { const est = await navigator.storage.estimate(); used = est.usage || 0; quota = est.quota || 0; } catch (e) {}
  const glist = Object.keys(groups).map(function (k) { return groups[k]; })
    .filter(function (g) { return g.files.length || g.noteCount; })
    .sort(function (a, b) { return b.bytes - a.bytes; });
  storageCache = { files: files, imgs: imgs, groups: glist, noteBytes: noteBytes, noteCount: noteCount, used: used, quota: quota, at: Date.now() };
  return storageCache;
}

async function deleteLocalCopy(key) {
  await fileDel(key);
  const m = localFilesMap();
  delete m[key];
  saveStore();
  storageCache = null;
}
async function dropNoteImages(keys) {
  const set = {};
  keys.forEach(function (k) { if (k.indexOf('note:') === 0) set[k] = 1; });
  if (!Object.keys(set).length) return;
  const strip = function (n) {
    if (n && Array.isArray(n.images)) n.images = n.images.filter(function (k) { return !set[k]; });
  };
  ((store && store.review && store.review.subjects) || []).forEach(function (s) {
    (s.topics || []).forEach(function (t) { (t.notes || []).forEach(strip); });
    (s.notes || []).forEach(strip);
  });
  saveStore();
}

async function clearNoteImages() {
  const keys = await idbKeys('note:');
  for (let i = 0; i < keys.length; i++) await fileDel(keys[i]);
  ((store && store.review && store.review.subjects) || []).forEach(function (s) {
    (s.topics || []).forEach(function (t) {
      ((t.notes) || []).forEach(function (n) { if (Array.isArray(n.images)) n.images = []; });
    });
    ((s.notes) || []).forEach(function (n) { if (Array.isArray(n.images)) n.images = []; });
  });
  saveStore();
  storageCache = null;
  return keys.length;
}
async function clearAppCache() {
  try {
    if (window.caches) {
      const ks = await caches.keys();
      for (let i = 0; i < ks.length; i++) await caches.delete(ks[i]);
    }
  } catch (e) {}
  storageCache = null;
}

async function saveLocalFile(t, f) {
  const key = localKey(t);
  /* v328: ملف أكبر من الحد مايتحفظش، ورسالة واضحة بدل ما المساحة تتملى */
  if (f && f.size && f.size > FILE_MAX) {
    snack('الملف كبير أوي (' + fmtBytes(f.size) + ') — أقصى ' + fmtBytes(FILE_MAX) + '. نزّله على درايف وافتحه من هناك', null);
    return;
  }
  try {
    const info = await sniffBlob(f);
    const want = expectedKind(f.name, f.type, t.path);
    if (info.kind === 'login' || info.kind === 'html') {
      const so = subjectOfTopic(t);
      markSaveBlock(so ? so.id : (ui.reviewSubject || ''), t.id, 'login');
      if (ui.sheet === 'subject') renderReviewSheet();
      snack('اللي نزل صفحة تسجيل دخول مش الملف — سجّل دخول الجامعة وجرّب تاني', null);
      return;
    }
    if (want && info.kind !== want) {
      const so2 = subjectOfTopic(t);
      markSaveBlock(so2 ? so2.id : (ui.reviewSubject || ''), t.id, 'wrong');
      if (ui.sheet === 'subject') renderReviewSheet();
      snack('اللي نزل مش ' + (want === 'pdf' ? 'PDF' : 'ملف') + ' سليم — جرّب تنزله تاني', null);
      return;
    }
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    const realType = effType(f.name, f.type) || '';
    const keep = (realType && realType !== f.type) ? new Blob([f], { type: realType }) : f;
    await filePut(key, keep);
    try { diagLog('save', { ok: 1, size: keep.size || 0, type: String(realType || '').slice(0, 20) }); } catch (e) {}
    if (ui.saveBlock && ui.saveBlock.key === key) ui.saveBlock = null;
    localFilesMap()[key] = { name: f.name, type: realType, size: f.size || 0, at: Date.now() };
    saveStore();
    const pend = ui.pendingOpen;
    if (pend && pend.key === key) {
      ui.pendingOpen = null;
      setTimeout(function () { openLocalTopic(pend.sid, pend.tid); }, 500);
    }
    if (ui.sheet === 'subject') renderReviewSheet();
    snack('اتحفظت على الجهاز · ' + fmtBytes(f.size), null);
  } catch (e) {
    try { diagLog('save-fail', { m: String((e && (e.name + ': ' + e.message)) || e).slice(0, 60) }); } catch (e5) {}
    /* v289: الفشل ده كان توست بيعدّي — دلوقتي بيبان كارت على صفحة الملف بسبب واضح */
    try { const so3 = subjectOfTopic(t); markSaveBlock(so3 ? so3.id : (ui.reviewSubject || ''), t.id, 'io'); } catch (e3) {}
    if (ui.sheet === 'subject') { try { renderReviewSheet(); } catch (e4) {} }
    snack('مقدرتش أحفظ الملف على الجهاز', null);
  }
}

/* ---------- استقبال ملف من تطبيق الأندرويد ----------
   التطبيق بيحمّل الملف اللي بيتفتح جواه، وبعدين بينده على الدوال دي
   عشان الملف يتحط في مكتبة التطبيق على طول من غير ما يدوس حاجة. */
function findFileTopicByName(name) {
  const rev = reviewState();
  const target = normFileName(name);
  if (!target) return null;
  let soft = null;
  for (let i = 0; i < rev.subjects.length; i++) {
    const s = rev.subjects[i];
    const list = s.topics || [];
    for (let j = 0; j < list.length; j++) {
      const t = list[j];
      if (childrenOf(s, t.id).length) continue;
      const cands = [t.title, baseName(t.path || '')].map(normFileName).filter(Boolean);
      if (cands.indexOf(target) !== -1) return { s: s, t: t };
      if (!soft) {
        for (let k = 0; k < cands.length; k++) {
          if (cands[k].length > 3 && (cands[k].indexOf(target) !== -1 || target.indexOf(cands[k]) !== -1)) { soft = { s: s, t: t }; break; }
        }
      }
    }
  }
  return soft;
}

const mtIngestBuf = {};
function mtB64Blob(b64, mime) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'application/octet-stream' });
}
async function mtIngestOne(name, mime, b64) {
  try { diagLog('ingest', { stage: 'start', name: String(name || '').slice(0, 22), kb: Math.round(String(b64 || '').length * 0.75 / 1024) }); } catch (e0) {}
  /* الأهم: الملف بيروح للملف اللي انت فتحته من التطبيق، مش بالاسم */
  let hit = null;
  if (ui.pendingOpen && ui.pendingOpen.sid && ui.pendingOpen.tid) {
    const ps = reviewSubject(ui.pendingOpen.sid);
    const pt = ps ? topicById(ps, ui.pendingOpen.tid) : null;
    if (pt) hit = { s: ps, t: pt };
  }
  if (!hit) hit = findFileTopicByName(name);
  if (!hit) { try { diagLog('ingest', { stage: 'nomatch', name: String(name || '').slice(0, 22) }); } catch (e1) {} snack('نزل الملف، بس مش عارف ألحقه بأنهي ملف — افتح صفحة الملف واستخدم «حفظ نسخة»', null); return 'nomatch'; }
  try {
    const blob = mtB64Blob(b64, mime);
    const nm = name || baseName(hit.t.path || '') || hit.t.title;
    const f = new File([blob], nm, { type: mime || blob.type || guessMime(nm) || '' });
    if (ui.pendingOpen && ui.pendingOpen.key && localKey(hit.t) !== ui.pendingOpen.key) ui.pendingOpen = { key: localKey(hit.t), sid: hit.s.id, tid: hit.t.id };
    else if (!ui.pendingOpen) ui.pendingOpen = { key: localKey(hit.t), sid: hit.s.id, tid: hit.t.id };
    await saveLocalFile(hit.t, f);
    /* كمان نسخة على جهاز التليفون + إشعار بالملف عشان يفتحه من بره التطبيق */
    if (isAndroidApp()) { try { nativeOut('save', nm, f.type || mime || 'application/octet-stream', blob); } catch (e) {} }
    notifyFileSaved(nm);
    try { diagLog('ingest', { stage: 'ok', name: String(nm || '').slice(0, 22) }); } catch (e2) {}
    return 'ok';
  } catch (e) { try { diagLog('ingest', { stage: 'err', m: String((e && (e.name + ': ' + e.message)) || e).slice(0, 50) }); } catch (e3) {} return 'err'; }
}

function notifyFileSaved(name, where) {
  const body = 'الملف اتحفظ: ' + (name || 'ملف') + ' — ' + (where || 'تقدر تفتحه من المكتبة أو من تنزيلات التليفون');
  try {
    if (!isAndroidApp() && !faceMuted() && 'Notification' in window && Notification.permission === 'granted') new Notification('الملف اتحفظ', { body: body, tag: 'matloub-file' });
  } catch (e) {}
  snack(body, null);
}
function mtTellApp(status) {
  try { if (window.Mataloub && window.Mataloub.done) window.Mataloub.done(String(status)); } catch (e) {}
}
window.mtIngestStart = function (id, name, mime) {
  mtIngestBuf[id] = { name: name || '', mime: mime || '', parts: [] };
  return true;
};
window.mtIngestChunk = function (id, b64) {
  const b = mtIngestBuf[id];
  if (b && b64) b.parts.push(b64);
  return true;
};
window.mtIngestEnd = function (id) {
  const b = mtIngestBuf[id];
  delete mtIngestBuf[id];
  if (!b) return 'nobuf';
  mtIngestOne(b.name, b.mime, b.parts.join('')).then(mtTellApp);
  return 'started';
};
window.mtSaveBlocked = function (name, kind) {
  const hit = findFileTopicByName(name);
  if (hit) {
    markSaveBlock(hit.s.id, hit.t.id, kind === 'wrong' ? 'wrong' : 'login');
    ui.pendingOpen = null;
    if (ui.sheet === 'subject') renderReviewSheet();
  }
  snack('اللي نزل صفحة تسجيل دخول مش الملف — سجّل دخول الجامعة وجرّب تاني', null);
  return 'ok';
};
window.mtIngestBase64 = function (name, mime, b64) {
  mtIngestOne(name, mime, b64).then(mtTellApp);
  return 'started';
};

/* تنزيل ومشاركة من جوه تطبيق الأندرويد: التطبيق هو اللي بينفذهم */
function blobToB64(b) {
  return new Promise(function (resolve, reject) {
    try {
      const fr = new FileReader();
      fr.onload = function () {
        const str = String(fr.result || '');
        const i = str.indexOf(',');
        resolve(i >= 0 ? str.slice(i + 1) : '');
      };
      fr.onerror = function () { reject(new Error('read')); };
      fr.readAsDataURL(b);
    } catch (e) { reject(e); }
  });
}
function hasNativeOut() { return !!(window.Mataloub && window.Mataloub.outStart); }

/* إشعار أندرويد حقيقي (مش بانر) — بيتنفّذ جوه التطبيق بس، وبيتكرر لو التطبيق مش مفتوح قدامه */
function mtNotify(title, body, route) {
  try {
    /* v547: الإشعار بيمشي معاه مسار — الدوسة عليه بتفتح الحاجة اللي هو عنها،
       مش آخر حاجة كانت مفتوحة في التطبيق */
    const r = String(route || '');
    if (r && window.Mataloub && window.Mataloub.notifyDoneRoute) {
      window.Mataloub.notifyDoneRoute(String(title || ''), String(body || ''), r);
      return;
    }
    if (window.Mataloub && window.Mataloub.notifyDone) window.Mataloub.notifyDone(String(title || ''), String(body || ''));
  } catch (e) {}
}

/* التطبيق بينده الدالة دي لما يبقى فيه ملف جوه الصفحة (blob) عايز ينزّله على التليفون */
window.mtSaveBlobUrl = function (url, name, mime) {
  fetch(url).then(function (r) { return r.blob(); }).then(function (b) {
    return nativeOut('save', name || 'file', mime || b.type || 'application/octet-stream', b);
  }).catch(function () { });
  return 'started';
};
/* آخر عملية حفظ اتعملت: بنسجّلها عشان تبان في صفحة الإصدار ونعرف هي وصلت لأي طريق */
function noteOut(kind, name, size, extra) {
  try {
    const meta = (store && store.meta) || {};
    meta.lastOut = { k: kind, n: String(name || ''), s: Number(size) || 0, t: Date.now(), x: extra || '' };
    if (store) { store.meta = meta; saveStore(); }
  } catch (e) {}
}
async function nativeOut(kind, name, mime, blob, folder) {
  const id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    noteOut(kind, name, blob && blob.size, folder || '');
    const b64 = await blobToB64(blob);
    if (window.Mataloub.outStartIn) window.Mataloub.outStartIn(id, kind, name, mime || 'application/octet-stream', folder || '');
    else window.Mataloub.outStart(id, kind, name, mime || 'application/octet-stream');
    const step = 96 * 1024;
    for (let i = 0; i < b64.length; i += step) window.Mataloub.outChunk(id, b64.slice(i, i + step));
    window.Mataloub.outEnd(id);
  } catch (e) {
    noteOut(kind, name, 0, 'فشل: ' + String((e && e.message) || e));
    snack('مقدرتش أكمّل العملية', null);
  }
}

/* v232: أي حفظ لصورة بيروح معرض التليفون جوه مجلد المادة، مش التنزيلات */
function isImgBlob(b, name) {
  const tp = (b && b.type) || '';
  if (/^image\//.test(tp)) return true;
  return /\.(png|jpe?g|webp|gif)$/i.test(String(name || ''));
}
function shareBlobWeb(b, name) {
  let f = null;
  try { f = new File([b], name, { type: b.type || 'image/png' }); } catch (e) { f = null; }
  if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
    navigator.share({ files: [f], title: name }).catch(function () {});
    return;
  }
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  snack('المشاركة مش مدعومة هنا — الصورة اتحفظت في التنزيلات', null);
}
function saveImgToGallery(blob, name, folder) {
  if (!blob) { snack('مقدرتش أجهز الصورة', null); return 'fail'; }
  const fold = folder || viewerSubjectName();
  if (hasNativeOut()) { nativeOut('gallery', name, blob.type || 'image/png', blob, fold); return 'native'; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  notifyFileSaved(name, 'اتحفظت في تنزيلات المتصفح — جوه التطبيق بتتحفظ في معرض التليفون جوه مجلد «' + fold + '»');
  return 'download';
}

async function deleteLocal(sid, tid) {
  const s = reviewSubject(sid);
  const t = s ? topicById(s, tid) : null;
  if (!t) return;
  const key = localKey(t);
  await fileDel(key);
  const m = localFilesMap();
  delete m[key];
  saveStore();
  if (ui.savedPage) { renderSavedPage(); render(); return; }
  if (ui.sheet === 'subject') renderReviewSheet();
  render();
  snack('النسخة اتمسحت من الجهاز', null);
}


/* ===== v525: كتاب المادة في مساره الخاص =====
   الملف نفسه كبير على مستند واحد، فبيتخزن أجزاء تحت users/{uid}/books/{name}/parts/*.
   التطبيق بينزّله مرة واحدة أول ما يفتح جزء، وبيحفظه على الجهاز، وبعد كده بيفتح من غير نت. */
function bookKeyOf(t) { return (t && t.book) ? ('book:' + String(t.book)) : ''; }
async function bookBlob(t) {
  const name = t && t.book ? String(t.book) : '';
  if (!name) return null;
  const key = 'book:' + name;
  let cached = null;
  try { cached = await fileGet(key); } catch (e) {}
  if (cached && cached.size) return cached;
  try {
    if (!window.FBSync || !window.FBSync.tok) return null;
    const tk = await window.FBSync.tok();
    if (!tk || !tk.uid || !tk.idToken) return null;
    const h = { Authorization: 'Bearer ' + tk.idToken };
    const base = FB_DATA + 'users/' + tk.uid + '/books/' + encodeURIComponent(name) + '/parts/';
    const rm = await fetch(base + 'meta', { headers: h });
    if (!rm.ok) return null;
    const mj = await rm.json().catch(function () { return null; });
    const n = Number((mj && mj.fields && mj.fields.n && mj.fields.n.integerValue) || 0);
    if (!n) return null;
    let b64 = '';
    for (let i = 0; i < n; i++) {
      const ri = await fetch(base + 'p' + i, { headers: h });
      if (!ri.ok) return null;
      const ji = await ri.json().catch(function () { return null; });
      const d = ji && ji.fields && ji.fields.d && ji.fields.d.stringValue;
      if (!d) return null;
      b64 += d;
    }
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: 'application/pdf' });
    try { await filePut(key, blob); } catch (e1) {}
    localFilesMap()[key] = { name: name, type: 'application/pdf', size: blob.size, at: Date.now() };
    try { saveStore(); } catch (e2) {}
    return blob;
  } catch (e) { return null; }
}

/* v524: جزء من كتاب بيبدأ من صفحة معيّنة — بنحطّ موضع القراءة بتاعه قبل ما يتفتح،
   وكل جزء ليه مفتاحه الخاص فمفيش جزء بيلخبط موضع التاني. */
function seedPagePos(t) {
  try {
    if (!t || !Number(t.page)) return;
    const k = 'p:' + localKey(t);
    if (!playbackMap()[k]) setPlayback(k, Number(t.page));
  } catch (e) {}
}
async function openEmbedTopic(sid, tid) {
  const s = reviewSubject(sid);
  const t = s ? topicById(s, tid) : null;
  if (!t) return;
  seedPagePos(t);
  if (t.book) {
    const bl = await bookBlob(t);
    if (bl) { showViewer(t, bl, s); return; }
  }
  const src = srcEmbedUrl(s, t);
  if (!src) { snack('مفيش لينك للملف ده', null); return; }
  showEmbed(s, t, src);
}

/* ليه التنزيل ممكن ما يشتغلش: نسخة تطبيق قديمة مفيهاش الجسر، أو مفيش رابط للملف. */
function libBlockReason(s, t) {
  if (!isAndroidApp()) return 'web';
  if (!(window.Mataloub && window.Mataloub.fetchIntoLibrary)) return 'oldapp';
  if (!srcUrl(s, t)) return 'nourl';
  return '';
}

/* زرار واحد: افتح الملف. لو مش محفوظ، بينزل الأول وبعدين يفتح لوحده. */
/* ================= v294: تشخيص الملفات =================
   كل خطوة في فتح الملف بتتسجّل (فتح، بلوب، محرّك الـPDF، الصفحات، الخطأ) — عشان لما الملف
   مايفتحش على تليفونه نعرف من الجهاز نفسه فين وقف، بدل التخمين. */
const diagLogArr = [];
function localFilesBytes() {
  let b = 0;
  try {
    const m = localFilesMap();
    Object.keys(m).forEach(function (k) { b += Number((m[k] && m[k].size) || 0) || 0; });
  } catch (e) {}
  return b;
}
function diagLog(tag, extra) {
  try {
    const o = { t: new Date().toISOString().slice(11, 19), tag: String(tag) };
    if (extra && typeof extra === 'object') {
      Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    }
    diagLogArr.push(o);
    while (diagLogArr.length > 40) diagLogArr.shift();
    try { localStorage.setItem('matloub.diag', JSON.stringify(diagLogArr)); } catch (e) {}
  } catch (e) {}
}
try {
  const dPrev = JSON.parse(localStorage.getItem('matloub.diag') || '[]');
  if (Object.prototype.toString.call(dPrev) === '[object Array]') dPrev.forEach(function (x) { diagLogArr.push(x); });
} catch (e) {}
window.addEventListener('error', function (ev) {
  try {
    const tp = window.__lastTap;
    const act = (tp && Date.now() - tp.at < 5000) ? (tp.act + (tp.id ? '#' + tp.id : '')) : '';
    diagLog('js-error', { act: act, m: String((ev && ev.message) || '').slice(0, 70), f: String((ev && ev.filename) || '').split('/').pop(), l: (ev && ev.lineno) || 0 });
  } catch (e) {}
});
/* v296: آخر زرار اتلمس — لو معالجه وقع، الخطأ بيطلع باسم الزرار في التشخيص */
document.addEventListener('click', function (ev) {
  try {
    const b = (ev.target && ev.target.closest) ? ev.target.closest('[data-act]') : null;
    window.__lastTap = { act: b ? String(b.getAttribute('data-act') || '') : '', id: b ? String(b.getAttribute('data-id') || '') : '', at: Date.now() };
  } catch (e) {}
}, true);
window.addEventListener('unhandledrejection', function (ev) {
  try { const r = ev && ev.reason; diagLog('reject', { m: String((r && (r.message || r.name)) || r) }); } catch (e) {}
});
function diagText() {
  const lines = [];
  lines.push('matloub diag · ' + BUILD + ' · ' + (isAndroidApp() ? ('app ' + (apkVersion() || '?')) : 'web'));
  lines.push('ua: ' + (navigator.userAgent || ''));
  try { lines.push('files: ' + Object.keys(localFilesMap()).length + ' · ' + fmtBytes(localFilesBytes())); } catch (e) {}
  lines.push('bridge: ' + (window.Mataloub ? 'yes' : 'no') + (window.Mataloub && window.Mataloub.fetchIntoLibrary ? ' +library' : ''));
  diagLogArr.forEach(function (o) {
    const parts = [];
    Object.keys(o).forEach(function (k) { if (k !== 't' && k !== 'tag') parts.push(k + '=' + o[k]); });
    lines.push(o.t + ' ' + o.tag + (parts.length ? ' ' + parts.join(' ') : ''));
  });
  return lines.join('\n');
}
async function diagShare() {
  const txt = diagText();
  try {
    if (window.Mataloub && window.Mataloub.outStart) {
      await nativeOut('share', 'matloub-diag.txt', 'text/plain', new Blob([txt], { type: 'text/plain' }));
      return;
    }
  } catch (e) {}
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(txt); snack('التشخيص اتنسخ', null); return; }
  } catch (e) {}
  download('matloub-diag.txt', txt, 'text/plain');
}
function filesDiagHtml() {
  let n = 0, bytes = 0;
  try { const m = localFilesMap(); n = Object.keys(m).length; bytes = localFilesBytes(); } catch (e) {}
  const est = (window.__diagEst && typeof window.__diagEst === 'object') ? window.__diagEst : null;
  const estTxt = est ? (fmtBytes(est.usage || 0) + ' من ' + fmtBytes(est.quota || 0)) : 'بتحسب…';
  const perTxt = (window.__diagPersist === true) ? 'متاح' : (window.__diagPersist === false ? 'مش مضمون' : '—');
  /* v362: سطور السجل الخام اتشالت من الشاشة — دي بيانات تشخيص، مكانها زرار «شارك التشخيص» */
  const rows = '<div class="set-row"><div style="flex:1"><div class="sub" style="margin:0">'
    + esc(diagLogArr.length ? ('السجل فيه ' + diagLogArr.length + ' حدث — ابعته بـ«شارك التشخيص» لو محتاج حد يبص عليه')
      : 'مفيش حاجة مسجّلة لسه — افتح ملف وارجع هنا.') + '</div></div></div>';
  return '<div class="section-label">تشخيص الملفات</div>'
    + '<div class="set-card">'
    + '<div class="set-row"><div style="flex:1"><div class="label">ملفات محفوظة على الجهاز</div></div><div class="sub" style="margin:0">' + n + ' · ' + esc(fmtBytes(bytes)) + '</div></div>'
    + '<div class="set-row"><div style="flex:1"><div class="label">مساحة التخزين المستخدمة</div></div><div class="sub" style="margin:0">' + esc(estTxt) + '</div></div>'
    + '<div class="set-row"><div style="flex:1"><div class="label">تخزين دائم</div></div><div class="sub" style="margin:0">' + esc(perTxt) + '</div></div>'
    + rows
    + '</div>'
    + '<div class="set-actions">'
    + '<button type="button" class="btn small primary" data-act="diag-share">شارك التشخيص</button>'
    + '<button type="button" class="btn small ghost" data-act="diag-clear">امسح السجل</button>'
    + '</div>';
}
function diagRefreshEstimate() {
  /* مرة واحدة كل ما الصفحة تتفتح — الاستدعاء المتكرر كان بيعمل رندر لا نهائي */
  if (window.__diagEstAsked) return;
  window.__diagEstAsked = 1;
  setTimeout(function () { window.__diagEstAsked = 0; }, 4000);
  try {
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (e) {
        const prev = window.__diagEst;
        const next = { usage: (e && e.usage) || 0, quota: (e && e.quota) || 0 };
        const changed = !prev || prev.usage !== next.usage || prev.quota !== next.quota;
        window.__diagEst = next;
        if (changed) { try { if (ui.settingsPage || ui.sub) render(); } catch (x) {} }
      }).catch(function () {});
    }
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (v) { window.__diagPersist = !!v; }).catch(function () {});
    }
  } catch (e) {}
}

async function openFileFlow(sid, tid) {
  const s = reviewSubject(sid);
  const t = s ? topicById(s, tid) : null;
  if (!s || !t) return;
  /* v295: الاسترجاع قبل أي محاولة تنزيل — عشان تغيير الاسم مايبقاش سبب إن الملف مايفتحش */
  let rec = { blob: null, ambiguous: 0 };
  try { rec = await recoverLocalFile(s, t); } catch (e) {}
  if (rec && rec.blob) { showViewer(t, rec.blob, s); return; }
  /* مش هربط واحد غلط: لو فيه أكتر من ملف محفوظ بنفس الاسم بنقول له وننزّل من جديد
     بدل ما نربط ملف مادة تانية بيه. */
  const ambMsg = (rec && rec.ambiguous)
    ? ('فيه ' + rec.ambiguous + ' ملفات محفوظة بنفس الاسم — مش هربط واحد غلط، بينزل من جديد…')
    : '';
  if (hasLocal(t)) { openLocalTopic(sid, tid); return; }
  const why = libBlockReason(s, t);
  if (why === 'oldapp') { snack('نسخة التطبيق اللي عندك قديمة ومفيهاش التنزيل. نزّل آخر نسخة من نفس اللينك', null); return; }
  if (why === 'nourl') { snack('الملف ده مش مربوط بمسار في شيربوينت', null); return; }
  if (why === 'web') { pickLocalFile(sid, tid); return; }
  if (!navigator.onLine) {
    snack('الملف ده مش محفوظ على الجهاز — محتاج نت أول مرة عشان ينزل', null);
    return;
  }
  const url4 = srcUrl(s, t);
  const bridge4 = !!(window.Mataloub && typeof window.Mataloub.fetchIntoLibrary === 'function');
  /* v477: في المتصفح/الـPWA مفيش جسر تنزيل — الزرار مايفضلش بلا نتيجة */
  if (!bridge4) {
    if (url4) {
      try { window.open(url4, '_blank', 'noopener'); } catch (eO) { try { location.href = url4; } catch (eO2) {} }
      snack('الملف بيفتح في المتصفح — نزّله وسيبه في التطبيق عشان يفتح من غير نت', null);
    } else {
      snack('الملف ده مش مربوط بمسار، ومش محفوظ على الجهاز', null);
    }
    return;
  }
  ui.pendingOpen = { key: localKey(t), sid: s.id, tid: t.id };
  try { diagLog('dl', { why: String(why), name: String(baseName(t.path) || t.title || '').slice(0, 22) }); } catch (e) {}
  nativeFetch(url4, baseName(t.path) || t.title, '', 'file:' + t.id);
  snack(ambMsg || 'بينزل الملف… هيفتح لوحده أول ما يخلص', null);
}

/* ================= v295: استرجاع الملف المحفوظ قبل أي تنزيل =================
   الملف بيتحفظ بمفتاح مبني على اسم المادة/الفصل/العنصر. لو الاسم ده اتغيّر في ملف المراجعة،
   النسخة المحفوظة بتفضل في الداتابيز تحت المفتاح القديم ومش بتتلاقى، والتطبيق كان بيروح
   ينزّلها تاني (والرابط محتاج تسجيل دخول جامعة) — فمفيش حاجة بتفتح.
   قواعد الأمان: مطابقة هوية الملف بالحرف (اسم الملف كامل بامتداده، أو المسار القديم)،
   وممنوع نربط من مادة لمادة تانية، وممنوع ناخد ملف عنصر تاني لسه موجود،
   ولو فيه أكتر من مرشّح واحد بنرفض ونقول — ممنوع نربط ملف غلط. */
function fileBaseName(x) { return normTitle(String(x == null ? '' : x).split('/').pop()); }
function fileStemOf(x) { return normTitle(fileBaseName(x).replace(/\.[a-z0-9]{1,5}$/i, '')); }
function subjOfKey(k) {
  const str = String(k == null ? '' : k);
  return str.indexOf('subject:') === 0 ? str.split('||')[0] : '';
}
async function recoverLocalFile(s, t) {
  const out = { blob: null, ambiguous: 0, hits: 0 };
  if (!t) return out;
  const cur = localKey(t);
  if (localMeta(t)) return out;
  const m = localFilesMap();
  const live = {};
  try {
    ((reviewState() && reviewState().subjects) || []).forEach(function (ss) {
      (ss.topics || []).forEach(function (tt) { const kk = localKey(tt); if (kk) live[kk] = 1; });
    });
  } catch (e) {}
  const wantFull = t.path ? fileBaseName(t.path) : '';
  const wantStem = t.path ? fileStemOf(t.path) : fileStemOf(t.title);
  const curSubj = subjOfKey(cur);
  const hits = [];
  Object.keys(m).forEach(function (k) {
    if (k === cur) return;
    if (live[k]) return;                    /* مش ملف يتيم — ده ملف عنصر تاني لسه موجود */
    const meta = m[k] || {};
    const nmFull = fileBaseName(meta.name || '');
    const nmStem = fileStemOf(meta.name || '');
    if (!nmFull) return;
    const kSubj = subjOfKey(k);
    if (kSubj && curSubj && kSubj !== curSubj) return;   /* ممنوع من مادة لمادة */
    if (wantFull) { if (nmFull !== wantFull) return; }    /* الاسم كامل بامتداده — الـPDF مايتلخبطش مع التسجيل */
    else { if (!wantStem || nmStem !== wantStem) return; }
    hits.push(k);
  });
  out.hits = hits.length;
  if (!hits.length) { diagLog('recover', { hit: 0, want: String(wantFull || wantStem).slice(0, 22) }); return out; }
  if (hits.length > 1) {
    out.ambiguous = hits.length;
    diagLog('recover-ambiguous', { n: hits.length, want: String(wantFull || wantStem).slice(0, 22) });
    return out;
  }
  const k = hits[0];
  const b = await fileGet(k);
  if (!b) { diagLog('recover', { hit: 'meta-only' }); return out; }
  try { await filePut(cur, b); } catch (e) { diagLog('recover', { hit: 'write-fail' }); return out; }
  m[cur] = {
    name: (m[k] && m[k].name) || (wantFull || t.title),
    type: (m[k] && m[k].type) || b.type || '',
    size: (m[k] && m[k].size) || b.size || 0,
    at: Date.now()
  };
  saveStore();
  diagLog('recover', { from: String(k).slice(0, 18), to: String(cur).slice(0, 18) });
  out.blob = b;
  return out;
}

async function openLocalTopic(sid, tid) {
  const s = reviewSubject(sid);
  const t = s ? topicById(s, tid) : null;
  if (!t) return;
  let blob = await fileGet(localKey(t));
  if (!blob && t.book) { try { blob = await fileGet(bookKeyOf(t)); } catch (eB) {} }
  try {
    const mm = localMeta(t) || {};
    diagLog('open', { key: String(localKey(t)).slice(0, 20), blob: blob ? (blob.size || 0) : 0, type: (blob && blob.type) || '-', meta: mm.size || 0, name: String(mm.name || t.title || '').slice(0, 24) });
  } catch (e) {}
  if (!blob) {
    const rel = await recoverLocalFile(s, t);
    if (rel && rel.blob) { showViewer(t, rel.blob, s); return; }
    const k = localKey(t);
    const m = localFilesMap();
    if (m[k]) { delete m[k]; saveStore(); }
    /* v289: بدل ما يقف مكانه ويقول «نزّلها تاني» وخلاص، بينزّلها بنفسه ويكمّل */
    if (!openHealDone[k]) {
      openHealDone[k] = 1;
      snack('النسخة اللي على الجهاز مش موجودة — بينزّل الملف من جديد', null);
      openFileFlow(sid, tid);
      return;
    }
    snack('مش قادر أفتح الملف من الجهاز — جرّب تنزّله تاني من صفحة الملف', null);
    return;
  }
  showViewer(t, blob, s);
}

const openHealDone = {};
let viewerUrl = '';
let currentViewerBlob = null;
let currentViewerName = '';
let currentViewerTopic = null;
let currentViewerSubject = null;
let currentViewerPage = 1;
let currentViewerPages = 0;
let currentViewerTime = 0;
/* زووم على الملف بس: الصفحات بتكبر والواجهة ثابتة */
let viewerZoom = 1;
/* المقاس الأصلي لكل صفحة قبل أي زووم — بنقيسه مرة واحدة وبعد كده بنضرب فيه */
function viewerBaseSize(pg) {
  if (!pg) return null;
  if (!pg.dataset.baseW) {
    const cv = pg.querySelector('.vw-page');
    if (!cv) return null;
    const r = cv.getBoundingClientRect();
    const w = Math.round(r.width) || cv.width || 0;
    const h = Math.round(r.height) || cv.height || 0;
    if (!w || !h) return null;
    pg.dataset.baseW = String(w);
    pg.dataset.baseH = String(h);
  }
  return { w: Number(pg.dataset.baseW) || 0, h: Number(pg.dataset.baseH) || 0 };
}
function applyViewerZoom(k) {
  const body = document.getElementById('viewerBody');
  if (!body) return;
  viewerZoom = Math.max(1, Math.min(3, Number(k) || 1));
  const pgs = body.querySelectorAll('.vw-pg');
  for (let i = 0; i < pgs.length; i++) {
    const pg = pgs[i];
    const cv = pg.querySelector('.vw-page');
    const bs = viewerBaseSize(pg);
    if (!bs) continue;
    const w = Math.round(bs.w * viewerZoom);
    const h = Math.round(bs.h * viewerZoom);
    /* الصفحة نفسها هي اللي بتكبر — مش بس الإطار حواليها،
       وإلا كانت بتفضل بنفس الحجم والإطار بس اللي بيكبر فتبان الشاشة بتزحلق */
    pg.style.width = w + 'px';
    pg.style.maxWidth = 'none';
    if (cv) { cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.style.maxWidth = 'none'; }
  }
  body.style.overflowX = viewerZoom === 1 ? '' : 'auto';
  /* من غير scroll anchoring عشان المتصفح ما يثبتش مكان السكرول لوحده وقت التغيير */
  try { body.style.overflowAnchor = viewerZoom === 1 ? '' : 'none'; } catch (e) {}
  if (viewerZoom === 1) { try { body.scrollLeft = 0; body.scrollTop = 0; } catch (e) {} }
  const pill = document.getElementById('viewerZoomPill');
  if (pill) {
    pill.hidden = viewerZoom === 1;
    pill.textContent = Math.round(viewerZoom * 100) + '%';
  }
}
function wireViewerPinch() {
  const body = document.getElementById('viewerBody');
  if (!body || body.dataset.pinch) return;
  body.dataset.pinch = '1';
  let startD = 0, base = 1;
  const dist = function (t) {
    const dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.hypot(dx, dy) || 1;
  };
  body.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length === 2) { startD = dist(e.touches); base = viewerZoom; }
  }, { passive: true });
  body.addEventListener('touchmove', function (e) {
    if (!(e.touches && e.touches.length === 2) || !startD) return;
    const k = base * (dist(e.touches) / startD);
    const r = body.getBoundingClientRect();
    const cx = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - r.left;
    const cy = ((e.touches[0].clientY + e.touches[1].clientY) / 2) - r.top;
    const before = { sw: body.scrollWidth || 1, sh: body.scrollHeight || 1, sl: body.scrollLeft, st: body.scrollTop };
    const fx = (before.sl + cx) / before.sw;
    const fy = (before.st + cy) / before.sh;
    applyViewerZoom(k);
    /* نخلي اللي تحت الصوابع هو اللي يفضل تحتها بعد الزووم */
    try {
      const maxX = Math.max(0, body.scrollWidth - body.clientWidth);
      const maxY = Math.max(0, body.scrollHeight - body.clientHeight);
      body.scrollLeft = Math.min(maxX, Math.max(0, fx * body.scrollWidth - cx));
      body.scrollTop = Math.min(maxY, Math.max(0, fy * body.scrollHeight - cy));
    } catch (er) {}
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  body.addEventListener('touchend', function (e) {
    if (e.touches && e.touches.length < 2) startD = 0;
  });
}
/* لما ملاحظة بتشاور على دقيقة في فيديو: بنفتح الفيديو وننط على الدقيقة دي */
const pendingSeek = Object.create(null);

function playbackMap() {
  try { return JSON.parse(localStorage.getItem('matloub.pos') || '{}'); } catch (e) { return {}; }
}
function setPlayback(k, v) {
  if (!k) return;
  const m = playbackMap();
  m[k] = v;
  try { localStorage.setItem('matloub.pos', JSON.stringify(m)); } catch (e) {}
}
/* ملاحظات الفيديو: بتظهر تحت الفيديو، والضغط عليها بينقل الفيديو للدقيقة بتاعتها */
function videoNotesFor(t) {
  if (!t || !currentViewerSubject) return [];
  const s = reviewSubject(currentViewerSubject.id) || currentViewerSubject;
  return (noteListFor(s, t.id) || [])
    .filter(function (n) { return n && n.pos && typeof n.pos.t === 'number'; })
    .sort(function (a, b) { return Number(a.pos.t) - Number(b.pos.t); });
}
function renderVideoNotes(t) {
  const box = document.getElementById('vwVNotes');
  if (!box) return;
  const list = videoNotesFor(t);
  if (!list.length) {
    box.innerHTML = '<div class="vw-vn-empty">مفيش ملاحظات على الفيديو لسه — وقّف عند الدقيقة اللي عايزها ودوس «ملاحظة على الدقيقة دي».</div>';
    return;
  }
  box.innerHTML = '<div class="vw-vn-head">ملاحظات الفيديو · ' + list.length + '</div>'
    + list.map(function (n) {
        const sec = Math.round(Number(n.pos.t) || 0);
        const imgs = (Array.isArray(n.images) && n.images.length) ? '<i class="vw-vn-i">📷</i>' : '';
        return '<button type="button" class="vw-vn' + (n.imp ? ' is-imp' : '') + '" data-act="vnote-jump" data-t="' + sec + '" data-note="' + esc(n.id) + '"'
          + ' data-subject="' + esc(currentViewerSubject ? currentViewerSubject.id : '') + '" data-topic="' + esc(t.id) + '">'
          + '<b class="vw-vn-t">' + esc(fmtClock(sec)) + '</b>'
          + '<span class="vw-vn-x">' + esc(String(n.text || '📷 صورة').slice(0, 90)) + (n.imp ? ' ★' : '') + '</span>'
          + imgs
          + '</button>';
      }).join('');
}
function renderVideoShots() {
  const box = document.getElementById('vwVShots');
  if (!box) return;
  const list = ui.videoShots || [];
  if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = '<div class="vw-vs-head">لقطات هتتحفظ مع الملاحظة (' + list.length + ')</div>'
    + '<div class="vw-vs-row">' + list.map(function (d, i) {
        return '<span class="vw-vs"><button type="button" class="vw-vs-open" data-act="video-shot-open" data-i="' + i + '" aria-label="افتح اللقطة"><img src="' + d.url + '" alt=""></button>'
          + '<button type="button" data-act="video-shot-del" data-i="' + i + '" aria-label="شيل">✕</button></span>';
      }).join('') + '</div>';
}

let pdfScrollHandler = null;
let viewerDraw = false, viewerCut = false, viewerPen = '#e11d48';
let viewerInkTool = 'pen';   /* pen | mark | text */
let pendingCrop = null;

function showViewer(t, blob, s) {
  const meta = localMeta(t) || {};
  currentViewerTopic = t || null;
  currentViewerSubject = s || null;
  currentViewerPage = 1;
  currentViewerPages = 0;
  currentViewerTime = 0;
  const noteBtn0 = document.getElementById('viewerNote');
  if (noteBtn0) noteBtn0.hidden = !(t && s);
  const posPill0 = document.getElementById('viewerPos');
  if (posPill0) { posPill0.hidden = true; posPill0.textContent = ''; }
  const name = meta.name || t.title;
  const type = effType(name, blob.type || meta.type) || '';
  const wrap = document.getElementById('viewerWrap');
  const body = document.getElementById('viewerBody');
  if (!wrap || !body) return;
  /* v503: البار بيظهر من أول لحظة — قبل أي عارض، عشان لو أي مسار رسم فشل البار مايغيبش */
  const toolsEarly = document.getElementById('viewerTools');
  if (toolsEarly) toolsEarly.hidden = false;
  const noteEarly = document.getElementById('viewerNote'); if (noteEarly) noteEarly.hidden = !(t && s);
  const shareEarly = document.getElementById('viewerShare'); if (shareEarly) shareEarly.hidden = false;
  const saveEarly = document.getElementById('viewerSave'); if (saveEarly) saveEarly.hidden = false;
  const clnEarly = document.getElementById('viewerClean'); if (clnEarly) clnEarly.hidden = false;
  document.getElementById('viewerName').textContent = name;
  if (viewerUrl) { try { URL.revokeObjectURL(viewerUrl); } catch (e) {} }
  viewerZoom = 1;
  const oldPill = document.getElementById('viewerZoomPill');
  if (oldPill) oldPill.hidden = true;
  try { diagLog('view', { type: String(type || '-').slice(0, 18), kb: Math.round((blob && blob.size || 0) / 1024) }); } catch (e0) {}
  viewerUrl = URL.createObjectURL(blob);
  currentViewerBlob = blob;
  ui.fileErr = null;
  currentViewerName = name;
  const shareBtn = document.getElementById('viewerShare');
  const saveBtn = document.getElementById('viewerSave');
  if (shareBtn) shareBtn.hidden = false;
  if (saveBtn) saveBtn.hidden = false;
  if (pdfScrollHandler) { body.removeEventListener('scroll', pdfScrollHandler); pdfScrollHandler = null; }
  body.innerHTML = '';
  body.scrollTop = 0;
  if (/^image\//.test(type)) {
    body.innerHTML = '<img class="vw-img" src="' + viewerUrl + '" alt="">';
  } else if (/^video\//.test(type)) {
    const sidV = currentViewerSubject ? ' data-subject="' + esc(currentViewerSubject.id) + '"' : '';
    const tidV = t ? ' data-topic="' + esc(t.id) + '"' : '';
    body.innerHTML = '<video class="vw-video" src="' + viewerUrl + '" controls playsinline></video>'
      + '<div class="vw-video-acts">'
      + '<button type="button" class="btn primary" data-act="note-at-minute"' + sidV + tidV + '>ملاحظة على الدقيقة دي</button>'
      + '<button type="button" class="btn ghost" data-act="video-shot">لقطة من الفيديو</button>'
      + '<button type="button" class="btn ghost" data-act="video-save-phone">حفظ في تنزيلات التليفون</button>'
      + '</div>'
      + '<div class="vw-vshots" id="vwVShots" hidden></div>'
      + '<div class="vw-vnotes" id="vwVNotes"></div>';
    ui.videoShots = [];
    renderVideoNotes(t);
    const vid = body.querySelector('video');
    if (vid && t) {
      const wantT = pendingSeek[localKey(t)];
      if (typeof wantT === 'number') {
        delete pendingSeek[localKey(t)];
        vid.addEventListener('loadedmetadata', function () {
          try { vid.currentTime = wantT; vid.play().catch(function () {}); } catch (e) {}
        });
      }
      const pk = 'v:' + localKey(t);
      const pos = playbackMap()[pk];
      if (pos && pos > 5) {
        vid.addEventListener('loadedmetadata', function () {
          try { if (pos < (vid.duration || 0) - 3) vid.currentTime = pos; } catch (e) {}
        });
      }
      let lastSave = 0;
      vid.addEventListener('timeupdate', function () {
        currentViewerTime = vid.currentTime || 0;
        const pill = document.getElementById('viewerPos');
        if (pill) { pill.hidden = false; pill.textContent = fmtClock(currentViewerTime); }
        const now = Date.now();
        if (now - lastSave < 4000) return;
        lastSave = now;
        setPlayback(pk, vid.currentTime);
      });
      vid.addEventListener('pause', function () { setPlayback(pk, vid.currentTime); });
    }
  } else if (/^audio\//.test(type)) {
    body.innerHTML = '<audio class="vw-audio" src="' + viewerUrl + '" controls></audio>';
  } else if (/pdf/i.test(type) || /\.pdf$/i.test(name)) {
    renderPdfInto(body, viewerUrl, name, t);
  } else {
    body.innerHTML = '<div class="vw-load">بيفتح الملف…</div>';
    sniffBlob(blob).then(function (info) {
      if (info.kind === 'login' || info.kind === 'html') {
        renderPdfFallback(body, name, viewerUrl, 'الملف اللي محفوظ مش ملف — غالبًا صفحة تسجيل دخول اتحفظت مكانه');
        return;
      }
      body.innerHTML = '<div class="vw-none">'
        + '<div class="vw-none-t">النوع ده مش بيتعرض جوه التطبيق</div>'
        + '<div class="vw-none-s">' + esc(name) + '</div>'
        + '<div class="vw-none-acts">'
        + '<a class="btn ghost" download="' + esc(name) + '" href="' + viewerUrl + '">نزّل نسخة</a>'
        + '<button type="button" class="btn ghost" data-act="viewer-del">امسح النسخة دي</button>'
        + '</div></div>';
    });
  }
  const toolsEl = document.getElementById('viewerTools');
  if (toolsEl) toolsEl.hidden = false;
  const isPdf0 = /pdf/i.test(type) || /\.pdf$/i.test(name);
  const inkB = document.getElementById('viewerInk'); if (inkB) inkB.hidden = !isPdf0;
  const cutB = document.getElementById('viewerCut'); if (cutB) cutB.hidden = !isPdf0;
  /* v497: لو الاسم من غير امتداد والنوع مش معروف، بنبص على أول بايتات الملف —
     الـPDF بيبدأ بـ%PDF، وساعتها لازم «رسم» و«مقتطف» يبانوا زي أي PDF */
  if (!isPdf0 && !/^(image|video|audio)\//.test(String(type))) {
    try {
      blob.slice(0, 5).text().then(function (head) {
        if (String(head).indexOf('%PDF') !== 0) return;
        const i2 = document.getElementById('viewerInk'); if (i2) i2.hidden = false;
        const c2 = document.getElementById('viewerCut'); if (c2) c2.hidden = false;
        const t2 = document.getElementById('viewerTools'); if (t2) t2.hidden = false;
      }).catch(function () {});
    } catch (eSN) {}
  }
  setViewerMode('read');
  wrap.hidden = false;
  /* v309: العارض بقى مسار كامل في الصفحة نفسها، مش طبقة فوقها */
  try { document.body.classList.add('is-viewer'); } catch (eIV) {}
  /* v369: صفحة الملف اللي فتحنا منها العارض كانت بتفضل معروضة فوق الصفحات،
     فكارت «مؤقت مذاكرة» كان بيبان وسط الورق. بنخفيها طول ما العارض مفتوح. */
  try { document.body.classList.add('vw-hide-page'); } catch (eIVb) {}
  try { viewerStudyPaint(); } catch (eIVc) {}
  if (navTopKind() !== 'viewer') navPushLayer('viewer', closeViewer);
}

function showEmbed(s, t, src) {
  const wrap = document.getElementById('viewerWrap');
  const body = document.getElementById('viewerBody');
  if (!wrap || !body) return;
  const nameEl = document.getElementById('viewerName');
  if (nameEl) nameEl.textContent = t.title || 'الملف';
  if (viewerUrl) { try { URL.revokeObjectURL(viewerUrl); } catch (e) {} }
  viewerUrl = '';
  const direct = (s && srcViewUrl(s, t)) || '';
  body.innerHTML = '<iframe class="vw-embed" src="' + esc(src) + '" title="' + esc(t.title || '') + '" loading="lazy" referrerpolicy="no-referrer"></iframe>'
    + (direct ? '<div class="vw-embed-bar"><a class="mini" href="' + esc(direct) + '" target="_blank" rel="noopener noreferrer">افتح في تاب جديد</a><span class="vw-embed-note">بيفتح بحساب الجامعة</span></div>' : '');
  wrap.hidden = false;
  /* v503: نفس البار في مسار العرض المدمج كمان */
  const toolsE = document.getElementById('viewerTools'); if (toolsE) toolsE.hidden = false;
  const noteE = document.getElementById('viewerNote'); if (noteE) noteE.hidden = false;
  const shareE = document.getElementById('viewerShare'); if (shareE) shareE.hidden = false;
  const saveE = document.getElementById('viewerSave'); if (saveE) saveE.hidden = false;
  const clnE = document.getElementById('viewerClean'); if (clnE) clnE.hidden = false;
  try { document.body.classList.add('is-viewer'); } catch (eIV2) {}
  try { document.body.classList.add('vw-hide-page'); } catch (eIV2b) {}
  try { viewerStudyPaint(); } catch (eIV2c) {}
  if (navTopKind() !== 'viewer') navPushLayer('viewer', closeViewer);
}

function closeViewer() {
  try { document.body.classList.remove('is-viewer'); } catch (eIV3) {}
  try { document.body.classList.remove('vw-hide-page'); } catch (eIV3b) {}
  const wrap = document.getElementById('viewerWrap');
  if (wrap) wrap.hidden = true;
  const sb = document.getElementById('viewerShare'); if (sb) sb.hidden = true;
  const db2 = document.getElementById('viewerSave'); if (db2) db2.hidden = true;
  const cl2 = document.getElementById('viewerClean'); if (cl2) cl2.hidden = true;
  const tools2 = document.getElementById('viewerTools'); if (tools2) tools2.hidden = true;
  setViewerMode('read');
  currentViewerBlob = null;
  const body = document.getElementById('viewerBody');
  if (body) body.innerHTML = '';
  if (viewerUrl) { try { URL.revokeObjectURL(viewerUrl); } catch (e) {} }
  viewerUrl = '';
}


function renderPageMarks(body, t) {
  if (!body || !t || !currentViewerSubject) return;
  const s = reviewSubject(currentViewerSubject.id) || currentViewerSubject;
  const list = noteListFor(s, t.id);
  const byPage = {};
  list.forEach(function (n) {
    if (n && n.pos && n.pos.page) { const k = Number(n.pos.page); (byPage[k] = byPage[k] || []).push(n); }
  });
  const pgs = body.querySelectorAll('.vw-pg');
  for (let i = 0; i < pgs.length; i++) {
    const pg = pgs[i];
    const old = pg.querySelector('.vw-marks');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const notes = byPage[i + 1];
    if (!notes || !notes.length) continue;
    const wrap = document.createElement('div');
    wrap.className = 'vw-marks';
    const shown = notes.slice(0, 6);
    shown.forEach(function (n, idx) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vw-mark' + (n.imp ? ' is-imp' : '');
      b.setAttribute('data-act', 'mark-open');
      b.setAttribute('data-page', String(i + 1));
      b.setAttribute('data-note', n.id);
      b.setAttribute('data-count', '1');
      b.setAttribute('data-topic', t.id);
      b.setAttribute('aria-label', 'ملاحظة ' + (idx + 1) + ' على صفحة ' + (i + 1));
      b.innerHTML = '<b>' + String(idx + 1) + '</b>' + (n.imp ? '<i class="vw-mark-star">★</i>' : '');
      wireMarkDrag(b, pg, t);
      wrap.appendChild(b);
    });
    if (notes.length > shown.length) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'vw-mark is-more';
      more.setAttribute('data-act', 'mark-open');
      more.setAttribute('data-page', String(i + 1));
      more.setAttribute('data-note', notes[0].id);
      more.setAttribute('data-count', String(notes.length));
      more.setAttribute('data-topic', t.id);
      more.setAttribute('aria-label', 'كل ملاحظات الصفحة');
      more.innerHTML = '<b>+' + (notes.length - shown.length) + '</b>';
      wrap.appendChild(more);
    }
    pg.appendChild(wrap);
  }
}

/* سحب الملاحظة من صفحة لصفحة: دوسة طويلة على علامتها، وبعدين اسحبها
   والصفحة اللي تحت الصباع بتتعلّم، وسيبها تروح هناك. ولو حبيت، النمرة لسه موجودة كخطة تانية. */
let markDrag = null;
/* بعد أي سحب لعلامة، أي كليك جاي (التليفون بيولّد كليك بعد ما الصباع يتشال) بيتبلع،
   وإلا كانت الملاحظة بتتفتح بعد ما تنقلها. */
let markClickBlock = 0;
function blockMarkClicks(ms) { markClickBlock = Date.now() + (ms || 600); }
document.addEventListener('click', function (e) {
  if (Date.now() < markClickBlock) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true);
document.addEventListener('touchend', function (e) {
  if (Date.now() < markClickBlock && e.cancelable) e.preventDefault();
}, { passive: false, capture: true });
/* دمج ملاحظتين: لما تسيب علامة ملاحظة فوق علامة تانية بنسأله الأول،
   وبعد ما يوافق بنجمع النصين والصور في ملاحظة واحدة. */
function noteMergePreview(a, b) {
  const t1 = String((a && a.text) || '').trim();
  const t2 = String((b && b.text) || '').trim();
  return '«' + (t1.length > 40 ? t1.slice(0, 40) + '…' : t1) + '» + «' + (t2.length > 40 ? t2.slice(0, 40) + '…' : t2) + '»';
}
function mergeNoteText(a, b) {
  const x = String(a || '').trim(), y = String(b || '').trim();
  if (x && y) return x + ' · ' + y;
  return x || y;
}
function mergeNotes(sid, tid, srcId, dstId) {
  const s = reviewSubject(sid);
  const arr = s ? noteListFor(s, tid) : null;
  if (!arr) return null;
  const src = arr.filter(function (n) { return n && String(n.id) === String(srcId); })[0];
  const dst = arr.filter(function (n) { return n && String(n.id) === String(dstId); })[0];
  if (!src || !dst || src === dst) return null;
  const srcIdx = arr.indexOf(src);
  const snap = {
    src: src, srcIdx: srcIdx,
    srcText: src.text || '', srcDetail: src.detail || '', srcImp: !!src.imp, srcCreated: src.createdAt || '',
    dstText: dst.text || '', dstDetail: dst.detail || '', dstImp: !!dst.imp, dstCreated: dst.createdAt || '',
    dstImages: (dst.images || []).slice(), dstDone: !!dst.done, dstId: dst.id
  };
  dst.text = mergeNoteText(dst.text, src.text);
  dst.detail = mergeNoteText(dst.detail, src.detail);
  dst.imp = !!(dst.imp || src.imp);
  if (src.createdAt && (!dst.createdAt || String(src.createdAt) < String(dst.createdAt))) dst.createdAt = src.createdAt;
  if (!Array.isArray(dst.images)) dst.images = [];
  const dstImgs = dst.images;
  (src.images || []).forEach(function (k, i) {
    const nk = 'note:' + dst.id + ':m' + Date.now().toString(36) + i;
    try {
      fileGet(k).then(function (b) {
        if (!b) return;
        filePut(nk, b).then(function () { if (dstImgs.indexOf(nk) < 0) dstImgs.push(nk); }, function () {});
      }, function () {});
    } catch (e) {}
    if (dstImgs.indexOf(nk) < 0) dstImgs.push(nk);
  });
  arr.splice(srcIdx, 1);
  notesChanged(sid);
  return snap;
}
function undoNoteMerge(sid, tid, snap) {
  if (!snap) return;
  const s = reviewSubject(sid);
  const arr = s ? noteListFor(s, tid) : null;
  if (!arr) return;
  const dst = arr.filter(function (n) { return n && String(n.id) === String(snap.dstId); })[0]
    || arr.filter(function (n) { return n && n.pos && String(n.id) !== String(snap.src.id); })[0];
  if (dst) {
    dst.text = snap.dstText;
    dst.detail = snap.dstDetail;
    dst.imp = snap.dstImp;
    dst.createdAt = snap.dstCreated;
    dst.images = snap.dstImages.slice();
    dst.done = snap.dstDone;
  }
  snap.src.text = snap.srcText;
  snap.src.detail = snap.srcDetail;
  snap.src.imp = snap.srcImp;
  snap.src.createdAt = snap.srcCreated;
  if (arr.indexOf(snap.src) < 0) arr.splice(Math.max(0, Math.min(snap.srcIdx, arr.length)), 0, snap.src);
  notesChanged(sid);
}

/* ترتيب الملاحظات: بنشيل الملاحظة من مكانها وندخّلها في المكان اللي سبتها فيه،
   والنمر على الصفحة بتتظبط لوحدها على ترتيب القايمة. */
function reorderNote(arr, note, page, idx) {
  const oldIdx = arr.indexOf(note);
  if (oldIdx < 0) return false;
  const curPage = note.pos ? Number(note.pos.page) : 0;
  const pageNotes = arr.filter(function (n) { return n !== note && n.pos && Number(n.pos.page) === page; });
  const before = pageNotes[Math.max(0, Math.min(idx, pageNotes.length))] || null;
  if (curPage === page) {
    let self = 0;
    for (let i = 0; i < oldIdx; i++) { const n = arr[i]; if (n.pos && Number(n.pos.page) === page) self++; }
    const where = before ? pageNotes.indexOf(before) : pageNotes.length;
    if (self === where) return false;
  }
  arr.splice(oldIdx, 1);
  note.pos = Object.assign({}, note.pos || {}, { page: page });
  delete note.pos.t;
  let at;
  if (before) at = arr.indexOf(before);
  else if (pageNotes.length) at = arr.indexOf(pageNotes[pageNotes.length - 1]) + 1;
  else {
    at = arr.length;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i].pos ? Number(arr[i].pos.page) : 0;
      if (p && p > page) { at = i; break; }
    }
  }
  arr.splice(at < 0 ? arr.length : at, 0, note);
  return true;
}
function wireMarkDrag(btn, pg, t) {
  let holdT = 0, startY = 0, startX = 0, moved = false;
  const clearHold = function () { if (holdT) { clearTimeout(holdT); holdT = 0; } };
  const body = function () { return document.getElementById('viewerBody'); };
  const pagesOf = function () { const b = body(); return b ? b.querySelectorAll('.vw-pg') : []; };
  const pageUnder = function (y) {
    const b = body();
    if (!b) return 0;
    const pgs = pagesOf();
    let near = 0, nearD = 1e9;
    for (let i = 0; i < pgs.length; i++) {
      const r = pgs[i].getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) return i + 1;
      const d = Math.min(Math.abs(y - r.top), Math.abs(y - r.bottom));
      if (d < nearD) { nearD = d; near = i + 1; }
    }
    return near;
  };
  const paintDrop = function (n) {
    const pgs = pagesOf();
    for (let i = 0; i < pgs.length; i++) pgs[i].classList.toggle('is-drop', i + 1 === n);
  };
  /* مكان السقوط جوه الصفحة: العلامات اللي فوق الصباع بتعدّي، والخط اللي تحت الصباع
     هو المكان اللي الملاحظة هتنزل فيه. */
  const dropIdx = function (n, y) {
    const pgs = pagesOf();
    const pg = pgs[n - 1];
    if (!pg) return 0;
    const ms = Array.prototype.slice.call(pg.querySelectorAll('.vw-mark:not(.is-more)')).filter(function (m) { return m !== btn; });
    for (let i = 0; i < ms.length; i++) {
      const r = ms[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return ms.length;
  };
  const paintGap = function (n, idx) {
    const pgs = pagesOf();
    for (let i = 0; i < pgs.length; i++) {
      const gs = pgs[i].querySelectorAll('.vw-mark-gap');
      for (let k = 0; k < gs.length; k++) if (gs[k].parentNode) gs[k].parentNode.removeChild(gs[k]);
    }
    const pg = pgs[n - 1];
    if (!pg) return;
    let wrap = pg.querySelector('.vw-marks');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'vw-marks'; pg.appendChild(wrap); }
    const ms = Array.prototype.slice.call(wrap.querySelectorAll('.vw-mark:not(.is-more)')).filter(function (m) { return m !== btn; });
    const gap = document.createElement('div');
    gap.className = 'vw-mark-gap';
    if (idx >= ms.length) wrap.appendChild(gap); else wrap.insertBefore(gap, ms[idx]);
  };
  const ghostAt = function (x, y) {
    if (!markDrag || !markDrag.ghost) return;
    markDrag.ghost.style.left = (x - 18) + 'px';
    /* الشبح فوق الصباع شوية عشان خط المكان اللي هتنزل فيه يبان تحته */
    markDrag.ghost.style.top = (y - 58) + 'px';
  };
  const tick = function () {
    if (!markDrag || !markDrag.active) return;
    const b = body();
    if (!b) return;
    const r = b.getBoundingClientRect();
    const edge = 96;
    const y = markDrag.y;
    if (y < r.top + edge) b.scrollTop -= Math.max(4, (r.top + edge - y) / 3);
    else if (y > r.bottom - edge) b.scrollTop += Math.max(4, (y - (r.bottom - edge)) / 3);
    markDrag.page = pageUnder(y);
    paintDrop(markDrag.page);
    const di = dropIdx(markDrag.page, y);
    if (di !== markDrag.idx || markDrag.gapPage !== markDrag.page) {
      markDrag.idx = di; markDrag.gapPage = markDrag.page;
      paintGap(markDrag.page, di);
    }
    requestAnimationFrame(tick);
  };
  const begin = function (x, y) {
    const s2 = currentViewerSubject ? (reviewSubject(currentViewerSubject.id) || currentViewerSubject) : null;
    if (!s2) return;
    const note = noteByIdIn(noteListFor(s2, t.id), btn.getAttribute('data-note'));
    if (!note) return;
    const g = document.createElement('div');
    g.className = 'vw-mark-ghost';
    g.innerHTML = btn.innerHTML;
    document.body.appendChild(g);
    markDrag = { note: note, sid: s2.id, tid: t.id, active: true, page: Number(btn.getAttribute('data-page')) || 1, ghost: g, x: x, y: y, idx: -1, gapPage: 0 };
    btn.classList.add('is-dragging');
    blockMarkClicks(900);
    document.addEventListener('pointermove', onDocMove, true);
    document.addEventListener('pointerup', onDocUp, true);
    document.addEventListener('pointercancel', onDocUp, true);
    ghostAt(x, y);
    const wr = document.getElementById('viewerWrap');
    if (wr) wr.classList.add('is-markdrag');
    try { if (navigator.vibrate) navigator.vibrate(14); } catch (e) {}
    requestAnimationFrame(tick);
  };
  const onDocMove = function (e) {
    if (!markDrag || !markDrag.active) return;
    if (e.cancelable) e.preventDefault();
    markDrag.x = e.clientX; markDrag.y = e.clientY;
    ghostAt(e.clientX, e.clientY);
  };
  const onDocUp = function (e) {
    if (!markDrag || !markDrag.active) return;
    if (e.cancelable) e.preventDefault();
    end(true);
  };
  const end = function (dropped) {
    const st = markDrag;
    markDrag = null;
    clearHold();
    blockMarkClicks(700);
    try {
      document.removeEventListener('pointermove', onDocMove, true);
      document.removeEventListener('pointerup', onDocUp, true);
      document.removeEventListener('pointercancel', onDocUp, true);
    } catch (e) {}
    const wrapEl = document.getElementById('viewerWrap');
    if (wrapEl) wrapEl.classList.remove('is-markdrag');
    paintDrop(0);
    paintGap(0, 0);
    try { btn.classList.remove('is-dragging'); } catch (e) {}
    if (!st) return;
    if (st.ghost && st.ghost.parentNode) st.ghost.parentNode.removeChild(st.ghost);
    if (!dropped) return;
    const target = st.page;
    if (!target) return;
    const s2 = reviewSubject(st.sid) || currentViewerSubject;
    const arr = s2 ? noteListFor(s2, st.tid) : null;
    if (!arr || !st.note) return;
    /* سابها فوق علامة تانية؟ يبقى نسأله قبل ما ندمج.
       بنقيس على صباعه وعلى الشبح اللي فوق صباعه، وبناخد أقرب علامة في أي صفحة،
       عشان العلامات صغيرة والسحب بالسنتيمتر مش دقيق. */
    const overId = (function () {
      const all = Array.prototype.slice.call(document.querySelectorAll('#viewerBody .vw-mark:not(.is-more)'))
        .filter(function (m) { return m !== btn; });
      const pts = [[st.x, st.y], [st.x, st.y - 58]];
      let best = '', bestD = 1e9;
      for (let p = 0; p < pts.length; p++) {
        for (let i = 0; i < all.length; i++) {
          const r = all[i].getBoundingClientRect();
          const dx = Math.max(r.left - pts[p][0], 0, pts[p][0] - r.right);
          const dy = Math.max(r.top - pts[p][1], 0, pts[p][1] - r.bottom);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d <= 46 && d < bestD) { bestD = d; best = all[i].getAttribute('data-note') || ''; }
        }
      }
      return best;
    })();
    if (overId && String(overId) !== String(st.note.id)) {
      const other = arr.filter(function (n) { return n && String(n.id) === String(overId); })[0];
      if (other) {
        askConfirm({
          title: 'أدمج الملاحظتين؟',
          text: 'هتبقى ملاحظة واحدة فيها: ' + noteMergePreview(other, st.note),
          yes: 'أيوه ادمجهم',
          op: 'do-note-merge',
          key: st.sid + '|' + (st.tid || '') + '|' + st.note.id + '|' + other.id
        });
        return;
      }
    }
    const cur = st.note.pos ? Number(st.note.pos.page) : 0;
    const idx = (typeof st.idx === 'number' && st.idx >= 0) ? st.idx : 999;
    const before = arr.map(function (n) { return { n: n, page: n.pos ? Number(n.pos.page) : 0 }; });
    const moved = reorderNote(arr, st.note, target, idx);
    if (!moved) { snack('الملاحظة زي ما هي', null); return; }
    notesChanged(st.sid);
    const num = arr.filter(function (n) { return n.pos && Number(n.pos.page) === target; }).indexOf(st.note) + 1;
    const msg = target === cur
      ? 'الملاحظة بقت رقم ' + num + ' على الصفحة'
      : 'الملاحظة اتنقلت لصفحة ' + target + (num ? ' وبقت رقم ' + num : '');
    snack(msg, function () {
      arr.length = 0;
      before.forEach(function (b) {
        if (b.n.pos) { if (b.page) b.n.pos.page = b.page; else delete b.n.pos.page; }
        arr.push(b.n);
      });
      notesChanged(st.sid);
      snack('رجعت زي ما كانت', null);
    });
  };
  btn.addEventListener('pointerdown', function (e) {
    if (e.button && e.button !== 0) return;
    e.stopPropagation();
    startX = e.clientX; startY = e.clientY; moved = false;
    try { btn.setPointerCapture(e.pointerId); } catch (er) {}
    clearHold();
    holdT = setTimeout(function () {
      holdT = 0;
      if (moved) return;
      btn.dataset.dragged = '1';
      begin(startX, startY);
    }, 420);
  });
  btn.addEventListener('pointermove', function (e) {
    if (markDrag && markDrag.active) return;
    if (!holdT) return;
    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) { moved = true; clearHold(); }
  });
  btn.addEventListener('pointerup', function () {
    if (markDrag && markDrag.active) return;
    clearHold();
  });
  btn.addEventListener('pointercancel', function () { if (markDrag && markDrag.active) return; clearHold(); });
  /* اللمس على العلامة مايوصلش للصفحة، وإلا دوسة الصفحة الطويلة كانت بتفتح قايمة الصفحة
     وانت لسه بتسحب الملاحظة. */
  const stopTouch = function (e) { e.stopPropagation(); };
  btn.addEventListener('touchstart', stopTouch, { passive: true });
  btn.addEventListener('touchmove', stopTouch, { passive: true });
  btn.addEventListener('touchend', stopTouch, { passive: true });
  btn.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
}
function attachPdfTracking(t, body) {
  wireViewerPinch();
  const canvases = Array.prototype.slice.call(body.querySelectorAll('.vw-page'));
  if (!canvases.length) return;
  currentViewerPages = canvases.length;
  const key = t ? 'p:' + localKey(t) : '';
  const saved = key ? playbackMap()[key] : 0;
  const topOf = function (c) {
    return c.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
  };
  const goTo = function (n) {
    const c = canvases[Math.max(0, Math.min(canvases.length - 1, n - 1))];
    if (c) body.scrollTop = topOf(c) - 6;
  };
  const mark = function () {
    const wr = document.getElementById('viewerWrap');
    if (!body.clientHeight || (wr && wr.hidden)) return;
    if (!canvases[0] || !canvases[0].isConnected) return;
    let idx = 1;
    /* آخر صفحة في مستند قصير ممكن ما توصلش لأول الشاشة خالص،
       فلو إحنا في آخر التمرير بنعتبرها الصفحة الحالية. */
    const atEnd = body.scrollTop >= (body.scrollHeight - body.clientHeight) - 6;
    if (atEnd) idx = canvases.length;
    else for (let i = 0; i < canvases.length; i++) {
      if (topOf(canvases[i]) - 60 <= body.scrollTop) idx = i + 1; else break;
    }
    currentViewerPage = idx;
    const pill = document.getElementById('viewerPos');
    if (pill) { pill.hidden = false; pill.textContent = 'صفحة ' + idx + ' / ' + canvases.length; }
  };
  if (saved) { goTo(saved); }
  mark();
  let last = 0;
  if (pdfScrollHandler) body.removeEventListener('scroll', pdfScrollHandler);
  pdfScrollHandler = function () {
    const now = Date.now();
    if (now - last < 600) return;
    last = now;
    mark();
    if (key) setPlayback(key, currentViewerPage);
  };
  body.addEventListener('scroll', pdfScrollHandler);
}

/* ---------- الرسم على الصفحات والمقتطف (v78) ---------- */
let lastInkPage = -1;
let viewerErase = false;
function inkTargetPage() {
  if (lastInkPage >= 0) return lastInkPage;
  return Math.max(0, (currentViewerPage || 1) - 1);
}
function inkKeyFor(page) {
  const t = currentViewerTopic;
  return t ? 'ink:' + localKey(t) + ':' + page : '';
}
function hasInk(t) {
  if (!t) return false;
  const p = 'ink:' + localKey(t) + ':';
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(p) === 0) return true;
    }
  } catch (e) {}
  return false;
}
function outNamePlain(t, name) {
  const nm = String(name || 'file');
  const dot = nm.lastIndexOf('.');
  const base = dot > 0 ? nm.slice(0, dot) : nm;
  const ext = dot > 0 ? nm.slice(dot) : '';
  return base + ' - المطلوب مني' + ext;
}
function outName(t, name) {
  const nm = String(name || 'file');
  const dot = nm.lastIndexOf('.');
  const base = dot > 0 ? nm.slice(0, dot) : nm;
  const ext = dot > 0 ? nm.slice(dot) : '';
  const tag = hasInk(t) ? ' - المطلوب مني - عليه رسم' : ' - المطلوب مني';
  return base + tag + ext;
}
/* v550: زرار «من غير الرسم» في عارض الملفات — يخفي الرسم والنص المضاف عشان يشوف الصفحة نضيفة */
(function () {
  function wireClean() {
    const b = document.getElementById('viewerClean');
    if (!b || b.dataset.wired) return;
    b.dataset.wired = '1';
    b.addEventListener('click', function () {
      const body = document.getElementById('viewerBody');
      if (!body) return;
      const on = body.classList.toggle('hide-ink');
      b.classList.toggle('is-on', on);
      b.textContent = on ? 'ورّي الرسم' : 'من غير الرسم';
    });
  }
  try { document.addEventListener('DOMContentLoaded', wireClean); } catch (e) {}
  setInterval(function () {
    const b = document.getElementById('viewerClean');
    if (b && !b.hidden) wireClean();
  }, 1500);
})();

function inkGet(page) {
  const k = inkKeyFor(page);
  if (!k) return [];
  try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function inkSet(page, strokes) {
  const k = inkKeyFor(page);
  if (!k) return;
  try {
    if (strokes && strokes.length) localStorage.setItem(k, JSON.stringify(strokes));
    else localStorage.removeItem(k);
  } catch (e) {}
}
function drawTextOn(ctx, st, W, H) {
  const fs = Math.max(11, Math.round((st.size || 0.045) * W));
  ctx.save();
  ctx.font = 'bold ' + fs + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = st.c || '#e11d48';
  ctx.fillText(String(st.s || ''), st.x * W, st.y * H);
  ctx.restore();
}
function inkTextHit(st, x, y) {
  if (!st || st.t !== 'text') return false;
  const fs = st.size || 0.045;
  const halfW = Math.max(0.03, (String(st.s || '').length * fs * 0.3));
  return Math.abs(st.x - x) < halfW && Math.abs(st.y - y) < fs * 1.1;
}
function drawStrokeOn(ctx, st, W, H) {
  if (!st) return;
  if (st.t === 'text') { drawTextOn(ctx, st, W, H); return; }
  if (!st.p || !st.p.length) return;
  const hl = st.k === 'hl';
  ctx.save();
  ctx.globalAlpha = hl ? 0.35 : 1;
  ctx.strokeStyle = st.c || (hl ? '#f5c542' : '#e11d48');
  ctx.lineWidth = Math.max(1, (st.w || 0.008) * W);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < st.p.length; i++) {
    const x = st.p[i][0] * W, y = st.p[i][1] * H;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  if (st.p.length === 1) ctx.lineTo(st.p[0][0] * W + 0.6, st.p[0][1] * H + 0.6);
  ctx.stroke();
  ctx.restore();
}
function paintInk(ink, page, live) {
  if (!ink) return;
  const ctx = ink.getContext('2d');
  ctx.clearRect(0, 0, ink.width, ink.height);
  const all = inkGet(page);
  for (let i = 0; i < all.length; i++) drawStrokeOn(ctx, all[i], ink.width, ink.height);
  if (live) drawStrokeOn(ctx, live, ink.width, ink.height);
}
function pageIndexOf(el) { return parseInt(el.getAttribute('data-page'), 10) || 0; }

function repaintPage(page) {
  const body = document.getElementById('viewerBody');
  const inks = body ? body.querySelectorAll('.vw-ink') : [];
  for (let i = 0; i < inks.length; i++) if (pageIndexOf(inks[i]) === page) paintInk(inks[i], page, null);
}

function wireInkPage(pg) {
  const ink = pg.querySelector('.vw-ink');
  if (!ink || ink.dataset.wired) return;
  ink.dataset.wired = '1';
  const page = pageIndexOf(ink);
  let cur = null, cutStart = null, cutRect = null, erased = false;

  /* الدوسة الطويلة بتتسمع على الصفحة نفسها مش على طبقة الرسم،
     لأن طبقة الرسم بتستقبل اللمس بس وقت الرسم. */
  let holdT = 0, holdAt = null;
  const clearHold = function () {
    if (holdT) { clearTimeout(holdT); holdT = 0; }
    holdAt = null;
  };
  const holdStart = function (e) {
    if (viewerDraw || viewerCut) return;
    const p0 = (e.touches && e.touches[0]) ? e.touches[0] : e;
    if (!p0 || typeof p0.clientX !== 'number') return;
    holdAt = { x: p0.clientX, y: p0.clientY };
    if (holdT) clearTimeout(holdT);
    holdT = setTimeout(function () {
      holdT = 0;
      if (!holdAt) return;
      holdAt = null;
      currentViewerPage = page + 1;
      lastInkPage = page;
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (er) {}
      openPageMenu(page);
    }, 500);
  };
  const openPageMenu = function (idx) {
    currentViewerPage = idx + 1;
    lastInkPage = idx;
    openModal({ kind: 'page-menu', sid: currentViewerSubject ? currentViewerSubject.id : '', tid: currentViewerTopic ? currentViewerTopic.id : null, page: idx });
  };
  const holdMove = function (e) {
    if (!holdT || !holdAt) return;
    const p0 = (e.touches && e.touches[0]) ? e.touches[0] : e;
    if (!p0) return;
    if (Math.abs(p0.clientX - holdAt.x) > 12 || Math.abs(p0.clientY - holdAt.y) > 12) clearHold();
  };
  if (!pg.dataset.holdWired) {
    pg.dataset.holdWired = '1';
    pg.addEventListener('touchstart', holdStart, { passive: true });
    pg.addEventListener('touchmove', holdMove, { passive: true });
    pg.addEventListener('touchend', clearHold);
    pg.addEventListener('touchcancel', clearHold);
    pg.addEventListener('pointerdown', holdStart);
    pg.addEventListener('pointermove', holdMove);
    pg.addEventListener('pointerup', clearHold);
    pg.addEventListener('pointercancel', clearHold);
    /* أندرويد ويب فيو بيطلّع contextmenu مع الضغط الطويل، فده طريق تاني مضمون */
    pg.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (viewerDraw || viewerCut) return;
      openPageMenu(page);
    });
  }
  const rel = function (e) {
    const r = ink.getBoundingClientRect();
    return { x: (e.clientX - r.left) / (r.width || 1), y: (e.clientY - r.top) / (r.height || 1), w: r.width, px: e.clientX - r.left, py: e.clientY - r.top };
  };
  ink.addEventListener('pointerdown', function (e) {
    if (!viewerDraw && !viewerCut) return;
    e.preventDefault();
    try { ink.setPointerCapture(e.pointerId); } catch (er) {}
    const p = rel(e);
    if (viewerCut) { cutStart = { x: p.px, y: p.py }; cutRect = null; return; }
    lastInkPage = page;
    currentViewerPage = page + 1;
    if (viewerErase) { erased = true; eraseAt(ink, page, p.x, p.y); return; }
    if (viewerInkTool === 'text') {
      const ti = document.getElementById('inkTextInput');
      const v = ti ? String(ti.value || '').trim() : '';
      if (!v) { snack('اكتب النص الأول في الخانة اللي تحت', null); return; }
      const all0 = inkGet(page);
      all0.push({ t: 'text', s: v, x: p.x, y: p.y, c: viewerPen, size: 0.045 });
      inkSet(page, all0);
      if (ti) ti.value = '';
      paintInk(ink, page, null);
      snack('النص اتحط — دوس تاني عشان تضيف نص جديد', null);
      return;
    }
    cur = viewerInkTool === 'mark'
      ? { k: 'hl', c: '#f5c542', w: 18 / (p.w || 360), p: [[p.x, p.y]] }
      : { c: viewerPen, w: 3 / (p.w || 360), p: [[p.x, p.y]] };
    paintInk(ink, page, cur);
  });
  let lastPtrAt = 0;
  ink.addEventListener('pointermove', function (e) {
    lastPtrAt = Date.now();
    if (!viewerDraw && !viewerCut) {
      if (holdAt && (Math.abs(e.clientX - holdAt.x) > 10 || Math.abs(e.clientY - holdAt.y) > 10)) clearHold();
      return;
    }
    const p = rel(e);
    if (viewerErase && viewerDraw) {
      e.preventDefault();
      erased = true;
      eraseAt(ink, page, p.x, p.y);
      return;
    }
    if (viewerCut) {
      if (!cutStart) return;
      e.preventDefault();
      cutRect = { x: Math.min(cutStart.x, p.px), y: Math.min(cutStart.y, p.py), w: Math.abs(p.px - cutStart.x), h: Math.abs(p.py - cutStart.y) };
      paintInk(ink, page, null);
      const ctx = ink.getContext('2d');
      const f = ink.width / (p.w || 1);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = Math.max(1, 2 * f);
      ctx.strokeRect(cutRect.x * f, cutRect.y * f, cutRect.w * f, cutRect.h * f);
      ctx.restore();
      return;
    }
    if (!cur) return;
    e.preventDefault();
    cur.p.push([p.x, p.y]);
    paintInk(ink, page, cur);
  });
  const fin = function () {
    clearHold();
    if (erased) {
      /* الممحاة بتقفل لوحدها بعد المسحة: القلم بيرجع على طول عشان يقدر يكتب تاني */
      erased = false;
      viewerErase = false;
      const eb0 = document.getElementById('inkErase');
      if (eb0) eb0.classList.remove('is-on');
      snack('الممحاة اتقفلت — القلم رجع', null);
    }
    if (viewerCut && cutStart) {
      const r = cutRect;
      cutStart = null; cutRect = null;
      paintInk(ink, page, null);
      if (r && r.w > 24 && r.h > 24) makeCrop(pg, page, r);
      return;
    }
    if (!cur) return;
    const all = inkGet(page);
    all.push(cur);
    inkSet(page, all);
    cur = null;
    paintInk(ink, page, null);
  };
  ink.addEventListener('pointerup', fin);
  ink.addEventListener('pointercancel', fin);
  /* v530: بعض الأجهزة بتقطع سلسلة الـpointer في نص الخط (سكرول أو فيو)،
     والخط كان بيقف عند أول حركة. هنا بنكمل من أحداث اللمس نفسها. */
  ink.addEventListener('touchmove', function (e) {
    if (!viewerDraw || !cur) return;
    if (Date.now() - lastPtrAt < 140) return;
    const t0 = e.touches && e.touches[0];
    if (!t0) return;
    if (e.cancelable) e.preventDefault();
    const p = rel(t0);
    cur.p.push([p.x, p.y]);
    paintInk(ink, page, cur);
  }, { passive: false });
  ink.addEventListener('touchend', function () {
    if (!viewerDraw || !cur) return;
    const all = inkGet(page);
    all.push(cur);
    inkSet(page, all);
    cur = null;
    paintInk(ink, page, null);
  });
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}
function eraseAt(ink, page, x, y) {
  const all = inkGet(page);
  if (!all.length) return;
  const R = 0.035;
  const hit = function (st) {
    if (inkTextHit(st, x, y)) return true;
    if (!st || !st.p || !st.p.length) return false;
    if (st.p.length === 1) return Math.hypot(st.p[0][0] - x, st.p[0][1] - y) < R;
    for (let i = 1; i < st.p.length; i++) {
      if (segDist(x, y, st.p[i - 1][0], st.p[i - 1][1], st.p[i][0], st.p[i][1]) < R) return true;
    }
    return false;
  };
  const keep = all.filter(function (st) { return !hit(st); });
  if (keep.length === all.length) return;
  inkSet(page, keep);
  paintInk(ink, page, null);
}

function initInkPages(body) {
  const pgs = body.querySelectorAll('.vw-pg');
  for (let i = 0; i < pgs.length; i++) {
    wireInkPage(pgs[i]);
    paintInk(pgs[i].querySelector('.vw-ink'), i, null);
  }
}

function setViewerMode(mode) {
  viewerDraw = mode === 'draw';
  viewerCut = mode === 'cut';
  if (!viewerDraw) {
    viewerErase = false;
    const eb = document.getElementById('inkErase');
    if (eb) eb.classList.remove('is-on');
  }
  const body = document.getElementById('viewerBody');
  if (body) {
    body.classList.toggle('is-draw', viewerDraw);
    body.classList.toggle('is-cut', viewerCut);
  }
  const tools = document.getElementById('viewerTools');
  const inkTools = document.getElementById('inkTools');
  if (tools) tools.hidden = viewerDraw || viewerCut;
  if (inkTools) inkTools.hidden = !viewerDraw;
  const txtRow = document.getElementById('inkTextRow');
  if (txtRow) txtRow.hidden = !viewerDraw || viewerInkTool !== 'text';
}

function setInkTool(tool) {
  viewerInkTool = tool || 'pen';
  viewerErase = false;
  const eb = document.getElementById('inkErase');
  if (eb) eb.classList.remove('is-on');
  const map = { pen: 'inkPen', mark: 'inkMark', text: 'inkTextTool' };
  Object.keys(map).forEach(function (k) {
    const b = document.getElementById(map[k]);
    if (b) b.classList.toggle('is-on', k === viewerInkTool);
  });
  const txtRow = document.getElementById('inkTextRow');
  if (txtRow) txtRow.hidden = viewerInkTool !== 'text';
  const txtIn = document.getElementById('inkTextInput');
  if (viewerInkTool === 'text' && txtIn) { try { txtIn.focus(); } catch (e) {} }
}

function makeCrop(pg, page, rect) {
  const cv = pg.querySelector('.vw-page'), ink = pg.querySelector('.vw-ink');
  if (!cv || !ink) return;
  const f = cv.width / (cv.getBoundingClientRect().width || 1);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(rect.w * f));
  out.height = Math.max(1, Math.round(rect.h * f));
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(cv, rect.x * f, rect.y * f, out.width, out.height, 0, 0, out.width, out.height);
  ctx.drawImage(ink, rect.x * f, rect.y * f, out.width, out.height, 0, 0, out.width, out.height);
  pendingCrop = {
    url: out.toDataURL('image/png'),
    sid: currentViewerSubject ? currentViewerSubject.id : '',
    tid: currentViewerTopic ? currentViewerTopic.id : '',
    page: page + 1,
    attachNote: ui.snippetFor || null,
    draft: ui.noteDraft || null
  };
  ui.snippetFor = null;
  setViewerMode('read');
  openModal({ kind: 'crop', sid: pendingCrop.sid, tid: pendingCrop.tid, where: 'مقتطف من صفحة ' + (page + 1) });
  initCropEditor();
}

function initCropEditor() {
  const cv = document.getElementById('cropCanvas');
  if (!cv || !pendingCrop) return;
  const img = new Image();
  img.onload = function () {
    const maxW = Math.max(180, Math.min(((el.modalBody ? el.modalBody.clientWidth : 360) || 360) - 34, 380));
    const maxH = Math.max(160, Math.round((window.innerHeight || 720) * 0.42));
    const sc = Math.min(1, maxW / img.width, maxH / img.height);
    cv.width = Math.max(1, Math.round(img.width * sc));
    cv.height = Math.max(1, Math.round(img.height * sc));
    cv.style.width = cv.width + 'px';
    cv.style.height = cv.height + 'px';
    const ctx = cv.getContext('2d');
    pendingCrop.strokes = [];
    pendingCrop.repaint = function () {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      for (let i = 0; i < pendingCrop.strokes.length; i++) drawStrokeOn(ctx, pendingCrop.strokes[i], cv.width, cv.height);
    };
    pendingCrop.repaint();
  };
  img.src = pendingCrop.url;
  let cur = null;
  const rel = function (e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / (r.width || 1), y: (e.clientY - r.top) / (r.height || 1), w: r.width };
  };
  cv.addEventListener('pointerdown', function (e) {
    if (!pendingCrop || !pendingCrop.repaint) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    const p = rel(e);
    cur = { c: viewerPen, w: 3 / (p.w || 360), p: [[p.x, p.y]] };
    pendingCrop.strokes.push(cur);
    pendingCrop.repaint();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!cur || !pendingCrop || !pendingCrop.repaint) return;
    e.preventDefault();
    const p = rel(e);
    cur.p.push([p.x, p.y]);
    pendingCrop.repaint();
  });
  const fin = function () { cur = null; };
  cv.addEventListener('pointerup', fin);
  cv.addEventListener('pointercancel', fin);
}

/* المقتطف بقى بيتحفظ جوه ملاحظة، وبيكتب معاه الملاحظة بتاعته */
/* v530: المقتطف لازم يكون الملف مفتوح قدامه الأول */
async function snippetStartCut(sid, tid, n) {
  const wrap = document.getElementById('viewerWrap');
  const isOpen = !!(wrap && !wrap.hidden);
  const same = isOpen && currentViewerTopic && String(currentViewerTopic.id) === String(tid || '');
  if (!same) {
    if (!tid) {
      ui.snippetFor = null;
      ui.noteDraft = null;
      snack('الملاحظة دي على المادة نفسها — افتح الملف اللي عايز تقتص منه الأول', null);
      return;
    }
    snack('بفتح الملف…', null);
    try { await openFileFlow(sid, tid); } catch (e0) {}
    await new Promise(function (res) { setTimeout(res, 1400); });
  }
  const wrap2 = document.getElementById('viewerWrap');
  if (!wrap2 || wrap2.hidden) {
    ui.snippetFor = null;
    ui.noteDraft = null;
    snack('الملف مش مفتوح — نزّله الأول وبعدها اعمل المقتطف', null);
    return;
  }
  const pgNo = n && n.pos && Number(n.pos.page) ? Number(n.pos.page) : 0;
  if (pgNo > 1) {
    try {
      const pg = document.querySelectorAll('#viewerBody .vw-pg')[pgNo - 1];
      if (pg) { pg.scrollIntoView({ block: 'start' }); currentViewerPage = pgNo; }
    } catch (eP) {}
  }
  setViewerMode('cut');
  snack('اسحب على الجزء اللي عايزه يبقى مقتطف', null);
}

async function cropIntoDraft() {
  const cv = document.getElementById('cropCanvas');
  const d = ui.noteDraft;
  if (!cv || !pendingCrop || !d) return;
  try {
    const blob = await new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
    if (!blob) throw new Error('noblob');
    const url = URL.createObjectURL(blob);
    ui.noteDraftImgs = [{ blob: blob, url: url }];
    const pos = (pendingCrop && pendingCrop.page) ? { page: pendingCrop.page } : (d.pos || null);
    const draft = Object.assign({}, d, { pos: pos });
    pendingCrop = null;
    ui.noteDraft = null;
    closeModal();
    setTimeout(function () { openModal({ kind: 'note-new', sid: draft.sid, tid: draft.tid, pos: draft.pos, text: draft.text, detail: draft.detail, imp: draft.imp }); }, 120);
  } catch (e) { snack('مقدرتش أجهز المقتطف', null); }
}

async function snippetToNote() {
  const cv = document.getElementById('cropCanvas');
  if (!cv || !pendingCrop) return;
  const s = reviewSubject(pendingCrop.sid);
  if (!s) return;
  const blob = await new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
  if (!blob) { snack('مقدرتش أجهز المقتطف', null); return; }
  const sid = pendingCrop.sid, tid = pendingCrop.tid || null, page = pendingCrop.page;
  ui.noteDraftImgs = [{ blob: blob, url: URL.createObjectURL(blob) }];
  pendingCrop = null;
  openModal({ kind: 'note-new', sid: sid, tid: tid, pos: { page: page } });
}


/* ترتيب ملاحظات الصفحة بالسحب من المقبض */
let noteOrderWire = null;
function wireNoteOrder(cfg) {
  const list = document.getElementById('noteOrderList');
  if (!list) return;
  const rows = function () { return Array.prototype.slice.call(list.querySelectorAll('.m-note-row')); };
  let drag = null;
  const moveRow = function (y) {
    if (!drag) return;
    drag.dy = y - drag.y0;
    drag.row.style.transform = 'translateY(' + drag.dy + 'px)';
    const all = rows();
    const others = all.filter(function (r) { return r !== drag.row; });
    const rect = drag.row.getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    let before = null;
    for (let i = 0; i < others.length; i++) {
      const rr = others[i].getBoundingClientRect();
      if (mid < rr.top + rr.height / 2) { before = others[i]; break; }
    }
    if (before) {
      if (drag.row.nextElementSibling !== before) list.insertBefore(drag.row, before);
    } else if (list.lastElementChild !== drag.row) {
      list.appendChild(drag.row);
    }
  };
  const finish = function () {
    if (!drag) return;
    const row = drag.row;
    row.classList.remove('is-dragging');
    row.style.transform = '';
    drag = null;
    const ids = rows().map(function (r) { return r.getAttribute('data-note'); });
    const s2 = reviewSubject(cfg.sid);
    const arr = s2 ? noteListFor(s2, cfg.tid) : null;
    if (!arr) return;
    const slots = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].pos && Number(arr[i].pos.page) === cfg.page) slots.push(i);
    }
    const byId = {};
    arr.forEach(function (n) { if (n) byId[n.id] = n; });
    slots.forEach(function (slot, k) {
      const n = byId[ids[k]];
      if (n) arr[slot] = n;
    });
    saveStore();
    notesChanged(cfg.sid);
    openModal({ kind: 'page-notes', sid: cfg.sid, tid: cfg.tid, page: cfg.page });
  };
  rows().forEach(function (row) {
    const grab = row.querySelector('.m-grab');
    if (!grab) return;
    grab.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      try { grab.setPointerCapture(e.pointerId); } catch (er) {}
      const r = row.getBoundingClientRect();
      drag = { row: row, y0: r.top, dy: 0 };
      row.classList.add('is-dragging');
    });
    grab.addEventListener('pointermove', function (e) {
      if (!drag) return;
      e.preventDefault();
      moveRow(e.clientY);
    });
    const up = function (e) { if (drag) { e.preventDefault(); finish(); } };
    grab.addEventListener('pointerup', up);
    grab.addEventListener('pointercancel', up);
  });
}

/* v533: سحب المواد لترتيبها — نفس فكرة سحب ملاحظات الصفحة */
function wireReviewOrder() {
  const list = document.getElementById('revOrderList');
  if (!list) return;
  const rows = function () { return Array.prototype.slice.call(list.querySelectorAll('.m-note-row')); };
  let drag = null;
  const save = function () {
    const rev = reviewState();
    rev.order = rows().map(function (r) { return r.getAttribute('data-subject'); });
    saveStore();
    try { privateWrite('review', reviewToFileShape()); } catch (e) {}
    try { render(); } catch (e2) {}
    snack('ترتيبك اتحفظ', null);
  };
  const moveRow = function (y) {
    if (!drag) return;
    drag.dy = y - drag.y0;
    drag.row.style.transform = 'translateY(' + drag.dy + 'px)';
    const rect = drag.row.getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    const others = rows().filter(function (r) { return r !== drag.row; });
    let before = null;
    for (let i = 0; i < others.length; i++) {
      const rr = others[i].getBoundingClientRect();
      if (mid < rr.top + rr.height / 2) { before = others[i]; break; }
    }
    if (before) { if (drag.row.nextElementSibling !== before) list.insertBefore(drag.row, before); }
    else if (list.lastElementChild !== drag.row) list.appendChild(drag.row);
  };
  const finish = function () {
    if (!drag) return;
    drag.row.classList.remove('is-dragging');
    drag.row.style.transform = '';
    drag = null;
    save();
  };
  rows().forEach(function (row) {
    const grab = row.querySelector('.m-grab');
    if (!grab || grab.dataset.wired) return;
    grab.dataset.wired = '1';
    grab.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      try { grab.setPointerCapture(e.pointerId); } catch (er) {}
      drag = { row: row, y0: row.getBoundingClientRect().top, dy: 0 };
      row.classList.add('is-dragging');
    });
    grab.addEventListener('pointermove', function (e) { if (!drag) return; e.preventDefault(); moveRow(e.clientY); });
    const up = function (e) { if (drag) { e.preventDefault(); finish(); } };
    grab.addEventListener('pointerup', up);
    grab.addEventListener('pointercancel', up);
  });
}

/* مقتطف بيتضاف لملاحظة موجودة: نفس محرر المقتطف، بس بيتحفظ جوه الملاحظة دي */
async function attachCropToNote() {
  const cv = document.getElementById('cropCanvas');
  if (!cv || !pendingCrop || !pendingCrop.attachNote) return;
  const target = pendingCrop.attachNote;
  const s = reviewSubject(target.sid);
  if (!s) return;
  const n = noteByIdIn(noteListFor(s, target.tid || null), target.nid);
  if (!n) { snack('مش لاقي الملاحظة', null); return; }
  try {
    const blob = await new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
    if (!blob) throw new Error('noblob');
    if (!Array.isArray(n.images)) n.images = [];
    const key = 'note:' + n.id + ':' + n.images.length;
    await filePut(key, blob);
    n.images.push(key);
    pendingCrop = null;
    saveStore();
    notesChanged(s.id);
    closeModal();
    snack('المقتطف اتضاف للملاحظة', null);
  } catch (e) { snack('مقدرتش أضيف المقتطف', null); }
}

async function doShareViewer(blob, name) {
  if (!blob) return;
  if (hasNativeOut()) { nativeOut('share', name, blob.type || 'application/octet-stream', blob); return; }
  try {
    const f = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; }
  } catch (e) {}
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}


function viewerSubjectName() {
  const s = currentViewerSubject ? (reviewSubject(currentViewerSubject.id) || currentViewerSubject) : null;
  return (s && s.title) || 'المطلوب مني';
}

async function pageShotBlob(idx) {
  const body = document.getElementById('viewerBody');
  if (!body) return null;
  const pgs = body.querySelectorAll('.vw-pg');
  const pg = body.querySelector('.vw-pg[data-page="' + idx + '"]') || pgs[idx];
  if (!pg) return null;
  let cv = pg.querySelector('.vw-page');
  const ink = pg.querySelector('.vw-ink');
  if (!cv) return null;
  for (let w = 0; w < 6 && (!cv.width || !cv.height); w++) {
    await new Promise(function (r) { setTimeout(r, 200); });
    cv = pg.querySelector('.vw-page');
    if (!cv) return null;
  }
  const grab = function () {
    const out = document.createElement('canvas');
    out.width = cv.width; out.height = cv.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(cv, 0, 0);
    if (ink) ctx.drawImage(ink, 0, 0);
    return new Promise(function (res) { out.toBlob(function (b) { res(b); }, 'image/png'); });
  };
  let blob = await grab();
  if (!blob || blob.size < 1200) {
    await new Promise(function (r) { setTimeout(r, 350); });
    const again = await grab();
    if (again && (!blob || again.size > blob.size)) blob = again;
  }
  if (!blob) return null;
  const base = String(currentViewerName || 'file').replace(/\.[a-z0-9]+$/i, '');
  return { blob: blob, name: base + ' - صفحة ' + (idx + 1) + '.png' };
}

async function savePageToGallery(idx) {
  const shot = await pageShotBlob(idx);
  if (!shot) { snack('مقدرتش أجهز الصفحة', null); return; }
  saveImgToGallery(shot.blob, shot.name, viewerSubjectName());
}

async function sharePageNow(idx) {
  const shot = await pageShotBlob(idx);
  if (!shot) { snack('مقدرتش أجهز الصفحة', null); return; }
  if (hasNativeOut()) { nativeOut('share', shot.name, 'image/png', shot.blob); return; }
  try {
    const f = new File([shot.blob], shot.name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; }
  } catch (e) {}
  await doShareViewer(shot.blob, shot.name);
}

async function shareCurrentPage() {
  const body = document.getElementById('viewerBody');
  if (!body) return;
  const idx = Math.max(0, (currentViewerPage || 1) - 1);
  const pg = body.querySelector('.vw-pg[data-page="' + idx + '"]') || body.querySelectorAll('.vw-pg')[idx];
  if (!pg) { snack('مش لاقي الصفحة', null); return; }
  const cv = pg.querySelector('.vw-page');
  const ink = pg.querySelector('.vw-ink');
  if (!cv) { snack('الصفحة مش متعرضة', null); return; }
  const out = document.createElement('canvas');
  out.width = cv.width; out.height = cv.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(cv, 0, 0);
  if (ink) ctx.drawImage(ink, 0, 0);
  const blob = await new Promise(function (res) { out.toBlob(function (b) { res(b); }, 'image/png'); });
  if (!blob) { snack('مقدرتش أجهز الصفحة', null); return; }
  const base = String(currentViewerName || 'file').replace(/\.[a-z0-9]+$/i, '');
  const nm = base + ' - المطلوب مني - صفحة ' + (idx + 1) + '.png';
  if (hasNativeOut()) { nativeOut('share', nm, 'image/png', blob); return; }
  try {
    const f = new File([blob], nm, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; }
  } catch (e) {}
  await doShareViewer(blob, nm);
}
async function shareAnnotatedPages() {
  const body = document.getElementById('viewerBody');
  if (!body) return;
  const pgs = Array.prototype.slice.call(body.querySelectorAll('.vw-pg'));
  const files = [];
  const base = String(currentViewerName || 'file').replace(/\.[a-z0-9]+$/i, '');
  for (let i = 0; i < pgs.length; i++) {
    const cv = pgs[i].querySelector('.vw-page');
    const ink = pgs[i].querySelector('.vw-ink');
    if (!cv || !ink) continue;
    if (!inkGet(i).length) continue;
    const out = document.createElement('canvas');
    out.width = cv.width; out.height = cv.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(cv, 0, 0);
    ctx.drawImage(ink, 0, 0);
    const blob = await new Promise(function (res) { out.toBlob(function (b) { res(b); }, 'image/png'); });
    if (blob) files.push(new File([blob], base + ' - المطلوب مني - صفحة ' + (i + 1) + '.png', { type: 'image/png' }));
  }
  if (!files.length) { snack('مفيش صفحة عليها رسم', null); return; }
  if (hasNativeOut()) {
    for (let i = 0; i < files.length; i++) nativeOut('share', files[i].name, 'image/png', files[i]);
    return;
  }
  try {
    if (navigator.canShare && navigator.canShare({ files: files })) { await navigator.share({ files: files }); return; }
  } catch (e) {}
  for (let i = 0; i < files.length; i++) await doShareViewer(files[i], files[i].name);
}

/* ---------- PDF كامل وفيه الرسم مدموج على الصفحات ---------- */
/* مش بنستخدم مكتبة: بنحوّل كل صفحة (الورقة + طبقة الرسم) لصورة JPEG
   وبنلفّها في PDF صغير مبني هنا. الناتج ملف واحد بنفس عدد الصفحات. */
function b64ToBytes(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
function pageJpegParts(pg) {
  const cv = pg.querySelector('.vw-page');
  const ink = pg.querySelector('.vw-ink');
  if (!cv || !cv.width) return Promise.resolve(null);
  const out = document.createElement('canvas');
  out.width = cv.width; out.height = cv.height;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(cv, 0, 0);
  if (ink) ctx.drawImage(ink, 0, 0);
  return new Promise(function (res) {
    out.toBlob(function (b) {
      if (!b) { res(null); return; }
      const fr = new FileReader();
      fr.onload = function () {
        const s = String(fr.result || '');
        const comma = s.indexOf(',');
        if (comma < 0) { res(null); return; }
        res({ jpeg: b64ToBytes(s.slice(comma + 1)), w: out.width, h: out.height });
      };
      fr.onerror = function () { res(null); };
      fr.readAsDataURL(b);
    }, 'image/jpeg', 0.86);
  });
}
function buildPdfFromJpegPages(pages) {
  const enc = new TextEncoder();
  const chunks = [];
  let len = 0;
  const offs = [];
  const push = function (u8) { chunks.push(u8); len += u8.length; };
  const put = function (s) { push(enc.encode(s)); };
  const obj = function (n, body) { offs[n] = len; put(n + ' 0 obj\n' + body + '\nendobj\n'); };
  const n = pages.length;
  put('%PDF-1.4\n');
  const kids = [];
  for (let i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>');
  for (let i = 0; i < n; i++) {
    const p = pages[i];
    const pObj = 3 + i * 3, cObj = pObj + 1, iObj = pObj + 2;
    const W = Math.round(p.w * 0.75 * 100) / 100;
    const H = Math.round(p.h * 0.75 * 100) / 100;
    const content = 'q\n' + W + ' 0 0 ' + H + ' 0 0 cm\n/Im0 Do\nQ\n';
    obj(cObj, '<< /Length ' + enc.encode(content).length + ' >>\nstream\n' + content + 'endstream');
    offs[iObj] = len;
    put(iObj + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h
      + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n');
    push(p.jpeg);
    put('\nendstream\nendobj\n');
    obj(pObj, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + ']'
      + ' /Resources << /XObject << /Im0 ' + iObj + ' 0 R >> >> /Contents ' + cObj + ' 0 R >>');
  }
  const total = 3 + n * 3;
  const xrefAt = len;
  let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let k = 1; k < total; k++) {
    x += ('0000000000' + String(offs[k] || 0)).slice(-10) + ' 00000 n \n';
  }
  put(x);
  put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n');
  let size = 0;
  for (let i = 0; i < chunks.length; i++) size += chunks[i].length;
  const all = new Uint8Array(size);
  let at = 0;
  for (let i = 0; i < chunks.length; i++) { all.set(chunks[i], at); at += chunks[i].length; }
  return all;
}
async function buildAnnotatedPdfBlob() {
  const body = document.getElementById('viewerBody');
  if (!body) return null;
  const pgs = Array.prototype.slice.call(body.querySelectorAll('.vw-pg'));
  if (!pgs.length) return null;
  const pages = [];
  for (let i = 0; i < pgs.length; i++) {
    const part = await pageJpegParts(pgs[i]);
    if (part) pages.push(part);
  }
  if (!pages.length) return null;
  return new Blob([buildPdfFromJpegPages(pages)], { type: 'application/pdf' });
}
function viewerAnyInk() {
  const body = document.getElementById('viewerBody');
  if (!body) return false;
  const inks = body.querySelectorAll('.vw-ink');
  for (let i = 0; i < inks.length; i++) if (inkGet(pageIndexOf(inks[i])).length) return true;
  return false;
}
/* المشاركة: لو فيه رسم، بنبعت ملف واحد PDF فيه الرسم مدموج. لو مفيش، الملف الأصلي زي ما هو. */
async function shareViewerFullPdf() {
  const nm0 = outName(currentViewerTopic, currentViewerName || 'file');
  if (!viewerAnyInk()) {
    await doShareViewer(currentViewerBlob, nm0);
    return;
  }
  snack('بجهّز الملف بالرسم…', null);
  let blob = null;
  try { blob = await buildAnnotatedPdfBlob(); } catch (e) { blob = null; }
  if (!blob) {
    snack('مقدرتش أجهّز الملف بالرسم — هبعت الملف الأصلي', null);
    await doShareViewer(currentViewerBlob, nm0);
    return;
  }
  const base = String(currentViewerName || 'file').replace(/\.[a-z0-9]+$/i, '');
  await doShareViewer(blob, base + ' - المطلوب مني - عليه رسم.pdf');
}

async function shareCrop() {
  const cv = document.getElementById('cropCanvas');
  if (!cv) return;
  let blob = null;
  if (ui.cropClean && pendingCrop && pendingCrop.url) {
    try { const r = await fetch(pendingCrop.url); blob = await r.blob(); } catch (e) { blob = null; }
  }
  if (!blob) blob = await new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
  if (!blob) return;
  const name = 'مقتطف-' + (pendingCrop ? pendingCrop.page : 1) + '.png';
  if (hasNativeOut()) { nativeOut('share', name, 'image/png', blob); return; }
  try {
    const f = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; }
  } catch (e) {}
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}

/* محرّك العرض بيتحمّل مرة واحدة ويتخزن: بنجرّب كذا مرة قبل ما نقول إنه مش موجود،
   لأن النت الضعيف كان بيوقّع التحميل ويدّي شاشة خطأ والملف أصلاً محفوظ على الجهاز. */
async function ensurePdfjs() {
  let last = null;
  for (let i = 0; i < 3; i++) {
    try { return await loadPdfjs(); } catch (e) {
      last = e;
      pdfjsPromise = null;
      await new Promise(function (r) { setTimeout(r, 700 + i * 1400); });
    }
  }
  throw last || new Error('pdfjs');
}

/* محرّك الـPDF: بنجرّب نسخة الموديولز الأول، ولو الويب فيو ما بيفهمهاش (أندرويد قديم)
   بنحمّل النسخة العادية بسكريبت عادي. الاتنين بيشتغلوا من غير نت بعد أول مرة. */
let pdfjsPromise = null;
/* v300: محرّك ٢.١٦ كان بيعتمد على globalThis وgetTransform وPromise.allSettled — التلاتة
   مش موجودين في ويب فيو ٦٦ (أندرويد ٩). النسخة 1.10.88 مكتوبة ES5 وبترسم على نفس الويب فيو،
   واتأكدت منها على أندرويد ٩ بالظبط. الفرق الوحيد في الاستخدام: getViewport بتاخد رقم مش أوبجكت،
   وrender بيرجّع tasك من غير promise — الاتنين بيتظبطوا هنا. */
function shimPdf110(P) {
  if (!P || P.__shim110) return P;
  try { P.__shim110 = 1; } catch (e) {}
  /* v306: الـworker كان بيسيب قراءة الملف معلّقة على ويب فيو قديم (المحرّك بيحمّل،
     وبعدها doc بيفضل «…» للأبد). بنقرا على الخيط الرئيسي: أبطأ شوية بس بيخلص. */
  try { P.disableWorker = true; } catch (e0) {}
  try { P.workerSrc = './pdf.worker.legacy-110.min.js'; } catch (e1) {}
  try { P.GlobalWorkerOptions = P.GlobalWorkerOptions || { workerSrc: './pdf.worker.legacy-110.min.js' }; } catch (e1b) {}
  /* v301: اللف بيحصل على getDocument نفسه — PDFDocumentProxy مش مضمون إنه مكشوف في البيلد
     المضغوط، ولما كان مش مكشوف اللف ما كانش بيتركب والكانفس كان بيطلع 0×0. */
  try {
    const ogDoc = P.getDocument;
    if (ogDoc && !P.__shim110doc) {
      P.__shim110doc = 1;
      P.getDocument = function () {
        const task = ogDoc.apply(P, arguments);
        try {
          task.promise = task.promise.then(function (doc) {
            try {
              const ogp = doc.getPage;
              doc.getPage = function (n) {
                return ogp.call(doc, n).then(function (page) {
                  try {
                    const ov = page.getViewport;
                    page.getViewport = function (o) {
                      const sc = (o && typeof o === 'object') ? (o.scale || 1) : (o || 1);
                      return ov.call(page, sc);
                    };
                    const or = page.render;
                    page.render = function (params) {
                      const task2 = or.call(page, params);
                      if (task2 && !task2.promise) {
                        task2.promise = new Promise(function (res2) {
                          try { task2.onContinue = function () { res2(); }; } catch (e4) {}
                          setTimeout(res2, 4000);
                        });
                      }
                      return task2;
                    };
                  } catch (e2) {}
                  return page;
                });
              };
            } catch (e3) {}
            return doc;
          });
        } catch (e5) {}
        return task;
      };
    }
  } catch (e6) {}
  return P;
}
function loadLegacyPdfjs() {
  return new Promise(function (res, rej) {
    if (window.pdfjsLib) { res(window.pdfjsLib); return; }
    if (window.PDFJS) { res(shimPdf110(window.PDFJS)); return; }
    const sc = document.createElement('script');
    sc.src = './pdf.legacy-110.min.js';
    sc.onload = function () {
      if (window.PDFJS) { res(shimPdf110(window.PDFJS)); return; }
      rej(new Error('no PDFJS'));
    };
    sc.onerror = function () { rej(new Error('legacy load failed')); };
    document.head.appendChild(sc);
  });
}
function loadPdfjs() {
  if (pdfjsPromise) return pdfjsPromise;
  const wantLegacy = isAndroidApp() || /[?&]pdf=legacy/.test(location.search);
  pdfjsPromise = (async function () {
    if (!wantLegacy) {
      try {
        const m = await import('./pdf.min.mjs');
        m.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
        return m;
      } catch (e) {}
    }
    const legacy = await loadLegacyPdfjs();
    try { if (legacy.GlobalWorkerOptions) legacy.GlobalWorkerOptions.workerSrc = './pdf.worker.legacy-110.min.js'; } catch (eL) {}
    return legacy;
  })().catch(function (e) { pdfjsPromise = null; throw e; });
  return pdfjsPromise;
}

/* ---------- مؤقت مذاكرة 25 دقيقة، بيتسجل على الملف ---------- */
const STUDY_MIN = 25;
let studyTick = null;

function studyKeyOf(t) { return t ? 'study:' + localKey(t) : ''; }
function studyInfo(t) {
  const k = studyKeyOf(t);
  if (!k) return {};
  try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; }
}
function studyAdd(t, sec) {
  const k = studyKeyOf(t);
  if (!k) return;
  const inf = studyInfo(t);
  inf.sec = (Number(inf.sec) || 0) + sec;
  inf.runs = (Number(inf.runs) || 0) + 1;
  try { localStorage.setItem(k, JSON.stringify(inf)); } catch (e) {}
}
function timerState() {
  try { return JSON.parse(localStorage.getItem('matloub.timer') || 'null'); } catch (e) { return null; }
}
function timerSave(st) {
  try {
    if (st) localStorage.setItem('matloub.timer', JSON.stringify(st));
    else localStorage.removeItem('matloub.timer');
  } catch (e) {}
}
function timerLeft(st) {
  if (!st) return STUDY_MIN * 60;
  return st.running ? Math.max(0, Math.round((st.endAt - Date.now()) / 1000)) : Math.max(0, st.left || 0);
}
function fmtLeft(sec) {
  return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
}
/* v369: مؤقت المذاكرة في هيدر العارض — زرار صغير ثابت بره صفحات الـPDF.
   نفس المؤقت ونفس الحالة بالظبط اللي في صفحة الملف (study-start / study-pause). */
function viewerStudyPaint() {
  const b = document.getElementById('viewerStudy');
  if (!b) return;
  const s = currentViewerSubject, t = currentViewerTopic;
  if (!s || !t) { b.hidden = true; return; }
  const st = timerState();
  const mine = st && st.key === localKey(t);
  const running = !!(mine && st.running);
  const left = mine ? timerLeft(st) : STUDY_MIN * 60;
  b.hidden = false;
  b.setAttribute('data-act', running ? 'study-pause' : 'study-start');
  b.setAttribute('data-subject', s.id);
  b.setAttribute('data-topic', t.id);
  b.setAttribute('aria-label', running ? 'وقّف مؤقت المذاكرة' : 'ابدأ ' + STUDY_MIN + ' دقيقة مذاكرة');
  b.className = 'vw-study' + (running ? ' is-run' : '');
  b.textContent = running ? fmtLeft(left) : STUDY_MIN + ' دقيقة';
}

function studyCardHtml(s, t) {
  const inf = studyInfo(t);
  const mins = Math.round((Number(inf.sec) || 0) / 60);
  const st = timerState();
  const mine = st && st.key === localKey(t);
  const left = mine ? timerLeft(st) : STUDY_MIN * 60;
  const running = !!(mine && st.running);
  const started = mine && left < STUDY_MIN * 60;
  return '<div class="study-card">'
    + '<div class="study-row"><div class="study-txt"><b>مؤقت مذاكرة</b><small>' + (mins ? 'ذاكرت على الملف ده ' + mins + ' دقيقة' : STUDY_MIN + ' دقيقة مركزة') + '</small></div>'
    + '<div class="study-time' + (running ? ' is-run' : '') + '" id="studyTime">' + fmtLeft(left) + '</div></div>'
    + '<div class="study-acts">'
    + (running
      ? '<button type="button" class="btn small ghost" data-act="study-pause">وقّف مؤقت</button>'
      : '<button type="button" class="btn small primary" data-act="study-start" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">' + (started ? 'كمّل' : 'ابدأ ' + STUDY_MIN + ' دقيقة') + '</button>')
    + (started ? '<button type="button" class="btn small ghost" data-act="study-reset">إعادة</button>' : '')
    + '</div></div>';
}
function notifyStudyDone(title) {
  const body = 'خلصت ' + STUDY_MIN + ' دقيقة مذاكرة' + (title ? ' على ' + title : '');
  try {
    if (isAndroidApp() && window.Mataloub && window.Mataloub.notifyRoute) window.Mataloub.notifyRoute('مذاكرة', body, 'tab:today');
    else if (isAndroidApp() && window.Mataloub && window.Mataloub.notify) window.Mataloub.notify('مذاكرة', body);
    else if (!faceMuted() && 'Notification' in window && Notification.permission === 'granted') new Notification('مذاكرة', { body: body });
  } catch (e) {}
  const d = new Date(); const dk = d.getFullYear() + '-' + (d.getMonth()+1) + '-' + d.getDate();
  pushNotif({ id: 'study-' + dk, ts: Date.now(), title: 'مذاكرة', body: body, kind: 'info' });
  snack(body, null);
}
function studyTickStop() {
  if (studyTick) { clearInterval(studyTick); studyTick = null; }
}
function studyTickStart() {
  if (studyTick) return;
  studyTick = setInterval(function () {
    const st = timerState();
    if (!st || !st.running) { studyTickStop(); return; }
    const left = timerLeft(st);
    const node = document.getElementById('studyTime');
    if (node) node.textContent = fmtLeft(left);
    const vp = document.getElementById('viewerStudy');
    if (vp && !vp.hidden) vp.textContent = fmtLeft(left);
    if (left <= 0) {
      const s = reviewSubject(st.sid);
      const t = s ? topicById(s, st.tid) : null;
      timerSave(null);
      studyTickStop();
      if (t) studyAdd(t, STUDY_MIN * 60);
      notifyStudyDone(t ? t.title : '');
      if (ui.sheet === 'subject') renderReviewSheet();
    }
  }, 1000);
}
/* v361: بنقرا بايتات الملف من البلوب اللي في الإيد على طول.
   fetch على blob: URL بيفشل على ويب فيو قديم (أندرويد ٩) وبيطلع "Failed to fetch"
   فالملف اللي على الجهاز مايفتحش خالص. FileReader بيشتغل في كل حاجة. */
function blobToBuffer(b) {
  return new Promise(function (res, rej) {
    try {
      const fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(fr.error || new Error('read-fail')); };
      fr.readAsArrayBuffer(b);
    } catch (e) { rej(e); }
  });
}
async function viewerBytes(url) {
  if (currentViewerBlob && currentViewerBlob.size) {
    try { return await pTimeout(blobToBuffer(currentViewerBlob), 30000, 'body'); }
    catch (eB) { try { diagLog('pdf', { stage: 'blob-read-fail', m: String((eB && eB.message) || eB).slice(0, 40) }); } catch (eB2) {} }
  }
  const resp = await pTimeout(fetch(url), 30000, 'fetch');
  return await pTimeout(resp.arrayBuffer(), 30000, 'body');
}

/* v361: أي فشل في عرض الملف بيتقال جوه صفحة الملف نفسها، في مسار الصفحة العادي.
   قبل كده كان بيترسم جوه العارض كطبقة، والطبقة كانت بتفضل مرسومة فوق شاشات
   تانية وأزرارها تتراكب على المحتوى. */
function failFileToPage(why, detail) {
  const s = currentViewerSubject, t = currentViewerTopic;
  if (!s || !t) return false;
  try { closeViewer(); } catch (e0) {}
  ui.fileErr = {
    key: localKey(t),
    why: String(why || ''),
    detail: String(detail || '').slice(0, 200),
    at: Date.now()
  };
  try {
    ui.sheet = 'review';
    ui.savedPage = false;
    ui.reviewSubject = s.id;
    ui.reviewItem = t.id;
    renderReviewSheet();
    el.sheetWrap.hidden = false;
  } catch (e1) {}
  return true;
}

function fileErrCardHtml(s, t) {
  const e = ui.fileErr || {};
  const whyTxt = e.why === 'engine'
    ? 'محرّك عرض الـ PDF مش نازل على التليفون لسه. أول ما النت يرجع بينزل مرة واحدة، وبعدها كل الملفات بتفتح من غير نت.'
    : 'النسخة اللي على الجهاز مش راضية تتقرا. جرّب تاني، ولو فضلت كده نزّلها من جديد من شيربوينت.';
  return '<div class="file-err">'
    + '<div class="fe-t">الملف مش بيتعرض</div>'
    + '<div class="fe-s">' + esc(whyTxt) + '</div>'
    + '<div class="fe-acts">'
    + '<button type="button" class="btn small primary" data-act="file-open" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">جرّب تاني</button>'
    + (isAndroidApp() ? '<button type="button" class="btn small ghost" data-act="open-external-topic" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">افتحه بتطبيق التليفون</button>' : '')
    + '</div></div>';
}

function renderPdfFallback(body, name, url, why, kind, detail) {
  /* v361: الأول نحاول نرجّع المستخدم لصفحة الملف بدل طبقة فوق الشاشة */
  if (failFileToPage(kind === 'engine' ? 'engine' : why, detail)) return;
  const safe = esc(name || 'ملف.pdf');
  if (kind === 'engine') {
    /* الملف نفسه محفوظ وسليم — اللي ناقص محرّك العرض، فبنحاول لوحده أول ما النت يرجع */
    body.innerHTML = '<div class="vw-none">'
      + '<div class="vw-none-t">الملف محفوظ على الجهاز</div>'
      + '<div class="vw-none-s">ناقص محرّك العرض ينزل مرة واحدة. أول ما النت يرجع هيفتح لوحده.</div>'
      + '<div class="vw-none-acts">'
      + '<button type="button" class="btn primary" data-act="pdf-retry">جرّب تاني</button>'
      + '<button type="button" class="btn ghost" data-act="viewer-external">افتحه بتطبيق التليفون</button>'
      + '</div>'
      + '<div class="vw-none-h">الملف اللي على الجهاز مش هيتأثر.</div>'
      + '</div>';
    if (!window.__pdfOnlineHook) {
      window.__pdfOnlineHook = 1;
      window.addEventListener('online', function () {
        const b = document.querySelector('[data-act="pdf-retry"]');
        if (b) b.click();
      });
    }
    return;
  }
  body.innerHTML = '<div class="vw-none">'
    + '<div class="vw-none-t">مقدرتش أعرض الـ PDF جوه التطبيق</div>'
    + (why ? '<div class="vw-none-s">' + esc(why) + '</div>' : '')
    + '<div class="vw-none-acts">'
    + '<button type="button" class="btn primary" data-act="pdf-retry">جرّب تاني</button>'
    + '<button type="button" class="btn ghost" data-act="viewer-external">افتحه بتطبيق التليفون</button>'
    + '<a class="btn ghost" download="' + safe + '" href="' + url + '">نزّل نسخة</a>'
    + '</div>'
    + '<div class="vw-none-acts">'
    + '<button type="button" class="btn ghost" data-act="viewer-signin">سجّل دخول الجامعة</button>'
    + '<button type="button" class="btn ghost" data-act="viewer-del">امسح النسخة دي</button>'
    + '</div>'
    + (detail ? '<div class="vw-none-d">' + esc(String(detail).slice(0, 220)) + '</div>' : '')
    + '<div class="vw-none-h">ولو لسه مش بيتعرض، نزّله وافتحه من تطبيق PDF على الموبايل.</div>'
    + '</div>';
}

/* أي انتظار هنا ليه وقت محدد: لو المحرّك أو الملف خد وقت طويل، بنقول للمستخدم
   ونديه زرار محاولة تانية بدل ما الشاشة تفضل معلقة على «بيفتح الـ PDF…» */
function pTimeout(promise, ms, tag) {
  return new Promise(function (res, rej) {
    const to = setTimeout(function () { rej(new Error(tag || 'timeout')); }, ms);
    promise.then(function (v) { clearTimeout(to); res(v); }, function (e) { clearTimeout(to); rej(e); });
  });
}
function vwSlowNotice(body) {
  const box = body && body.querySelector('.vw-load');
  if (!box || box.querySelector('[data-act="pdf-retry"]')) return;
  box.innerHTML = '<div>بياخد وقت أطول من المعتاد…</div>'
    + '<div class="vw-none-acts" style="margin-top:10px">'
    + '<button type="button" class="btn primary" data-act="pdf-retry">جرّب تاني</button>'
    + '</div>';
}
async function renderPdfInto(body, url, name, t) {
  /* v305: كل خطوة في العرض بتتكتب على الشاشة نفسها بالعربي وبالإنجليزي — عشان صورة واحدة
     من تليفونه تقول بالظبط فين الوقفة: المحرّك، قراءة الملف، عدد الصفحات، مقاس الكانفس، والخطأ. */
  const TR = { eng: 'engine: …', doc: 'doc: …', canv: 'canvas: …', err: '' };
  function trPaint() {
    try {
      /* v312: السجل مش بيتعرض على الشاشة — بيتسجل في localStorage وفي التشخيص بس */
      let p = body.querySelector('#pdfTrace');
      if (!p) {
        p = document.createElement('div');
        p.id = 'pdfTrace';
        p.setAttribute('dir', 'ltr');
        p.hidden = true;
        body.appendChild(p);
      }
      p.style.cssText = 'direction:ltr;text-align:left;font:12px/1.55 monospace;background:#101010;color:#39ff88;padding:8px 10px;border-radius:8px;margin:6px 0;white-space:pre-wrap;word-break:break-word;max-height:38vh;overflow:auto';
      const lines = ['build ' + BUILD, TR.eng, TR.doc, TR.canv, TR.err].filter(Boolean);
      p.textContent = lines.join('\n');
      try { localStorage.setItem('matloub.pdfTrace', p.textContent); } catch (eT) {}
    } catch (eP) {}
  }
  trPaint();

  body.innerHTML = '<div class="vw-load">بيفتح الـ PDF…</div>';
  let slowT = setTimeout(function () { vwSlowNotice(body); }, 9000);
  const clearSlow = function () { if (slowT) { clearTimeout(slowT); slowT = 0; } };
  let pdfjs = null;
  try { diagLog('pdf', { stage: 'engine-start' }); } catch (e0) {}
  try { pdfjs = await pTimeout(ensurePdfjs(), 25000, 'engine'); diagLog('pdf', { stage: 'engine-ok' }); TR.eng = 'engine: ok ' + String((pdfjs && pdfjs.version) || '?'); trPaint(); } catch (e) { clearSlow(); diagLog('pdf', { stage: 'engine-fail', m: String((e && e.message) || e) }); TR.eng = 'engine: FAIL ' + String((e && e.message) || e).slice(0, 120); TR.err = 'error: ' + String((e && e.message) || e).slice(0, 160); trPaint(); renderPdfFallback(body, name, url, '', 'engine'); trPaint(); return; }
  try {
    const buf = await viewerBytes(url);
    const head = new Uint8Array(buf.slice(0, 5));
    const isPdf = buf.byteLength > 4 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46;
    if (!isPdf) { renderPdfFallback(body, name, url, 'الملف اللي محفوظ مش PDF — غالبًا صفحة تسجيل دخول اتحفظت مكان الملف'); return; }
    diagLog('pdf', { stage: 'bytes', kb: Math.round(buf.byteLength / 1024) });
    const doc = await pTimeout(pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, standardFontDataUrl: './standard_fonts/' }).promise, 30000, 'doc');
    TR.doc = 'doc: ok · pages ' + doc.numPages; trPaint();
    diagLog('pdf', { stage: 'doc-ok', pages: doc.numPages });
    if (t) { try { localStorage.setItem('pages:' + localKey(t), String(doc.numPages)); } catch (e) {} }
    body.innerHTML = '<div class="vw-prog" id="vwProg"><div class="vw-prog-t">بيفتح الملف… <span id="vwProgN">0 من ' + doc.numPages + '</span></div><div class="vw-prog-bar"><i id="vwProgFill"></i></div></div>';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.min((body.clientWidth || 360) - 20, 820);
    for (let i = 1; i <= doc.numPages; i++) {
      if (!viewerUrl) return;
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (width / base.width) * dpr });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = Math.floor(vp.width / dpr) + 'px';
      canvas.className = 'vw-page';
      canvas.setAttribute('dir', 'ltr');
      const pg = document.createElement('div');
      pg.className = 'vw-pg';
      pg.appendChild(canvas);
      const __prN = document.getElementById('vwProgN');
      const __prF = document.getElementById('vwProgFill');
      if (__prN) __prN.textContent = i + ' من ' + doc.numPages;
      if (__prF) __prF.style.width = Math.round((i / doc.numPages) * 100) + '%';
      const ink = document.createElement('canvas');
      ink.className = 'vw-ink';
      ink.width = canvas.width;
      ink.height = canvas.height;
      ink.setAttribute('data-page', String(i - 1));
      pg.appendChild(ink);
      body.appendChild(pg);
      const ctx = canvas.getContext('2d');
      ctx.direction = 'ltr';
      TR.canv = 'canvas p' + i + ': ' + canvas.width + 'x' + canvas.height + ' (css ' + canvas.style.width + ')'; trPaint();
      try {
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
      } catch (ePg) {
        /* صفحة واحدة فشلت: بنسيب مكانها ونكمّل الباقي بدل ما نوقّع الملف كله */
        diagLog('pdf', { stage: 'page-fail', m: String((ePg && ePg.message) || ePg).slice(0, 60) });
        pg.classList.add('vw-pg-failed');
      }
    }
    clearSlow();
    const __prDone = document.getElementById('vwProg');
    if (__prDone && __prDone.parentNode) __prDone.parentNode.removeChild(__prDone);
    /* v317: الزينة بعد الرسم (طبقة الحبر، العلامات، التتبّع) مايصحّش إن فشلها يطلّع كارت
       «مقدرتش أعرض» على صفحة اترسمت خلاص. كل واحدة في حالها. */
    try { initInkPages(body); } catch (eD1) { diagLog('pdf', { stage: 'deco-ink', m: String((eD1 && eD1.message) || eD1).slice(0, 40) }); }
    try { renderPageMarks(body, t); } catch (eD2) { diagLog('pdf', { stage: 'deco-marks', m: String((eD2 && eD2.message) || eD2).slice(0, 40) }); }
    try { attachPdfTracking(t, body); } catch (eD3) { diagLog('pdf', { stage: 'deco-track', m: String((eD3 && eD3.message) || eD3).slice(0, 40) }); }
    try { viewerStudyPaint(); } catch (eD4) {}
  } catch (e) {
    clearSlow();
    diagLog('pdf', { stage: 'fail', m: String((e && e.message) || e).slice(0, 50) });
    TR.err = 'error: ' + String((e && (e.stack || e.message)) || e).slice(0, 200); trPaint();
    const why = (e && String(e.message || '').indexOf('timeout') >= 0)
      ? 'الملف خد وقت طويل في الفتح — جرّب تاني. ولو النت ضعيف، سيب الملف يفتح مرة واحدة وبعدها بيفتح من غير نت'
      : 'الصفحات مش اتعرضت على الجهاز ده';
    try { body.innerHTML = ''; } catch (eClr) {}
    renderPdfFallback(body, name, url, why, '', TR.err);
    trPaint();
  }
}

function chapterPct(s, c) {
  const kids = childrenOf(s, c.id);
  let sum = 0, doneKids = 0;
  kids.forEach(function (k) {
    const p = leafPct(k);
    sum += p;
    if (p >= 100) doneKids++;
  });
  return { kids: kids, doneKids: doneKids, pct: kids.length ? Math.round(sum / kids.length) : 0 };
}

function baseName(p) {
  const parts = String(p || '').split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

function saveBlockCardHtml(s, t) {
  if (!ui.saveBlock || ui.saveBlock.key !== localKey(t)) return '';
  const login = ui.saveBlock.why === 'login';
  const io = ui.saveBlock.why === 'io';
  return '<div class="save-block">'
    + '<div class="sb-t">الملف مانزلش</div>'
    + '<div class="sb-s">' + (login
      ? 'اللي رجع من شيربوينت صفحة تسجيل دخول، مش الملف — الجلسة كانت خلصت. سجّل دخول الجامعة من هنا وبعدين جرّب التنزيل تاني، والملف هيتحفظ في المكتبة.'
      : (io
        ? 'الملف نزل بس مكانش بيتحفظ في مكتبة التطبيق. جرّب تاني، ولو فضلت المشكلة امسح نسخة قديمة من الإعدادات › التخزين عشان تفضّي مساحة.'
        : 'اللي نزل مش ملف سليم. سجّل دخول الجامعة وجرّب التنزيل تاني.')) + '</div>'
    + '<div class="sb-acts">'
    + (srcViewUrl(s, t) ? '<button type="button" class="btn small primary" data-act="ms-signin" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">سجّل دخول الجامعة</button>' : '')
    + (isAndroidApp() && srcViewUrl(s, t) ? '<button type="button" class="btn small ghost" data-act="open-external-topic" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">افتحه بتطبيق التليفون</button>' : '')
    + (isAndroidApp() ? '<button type="button" class="btn small ghost" data-act="open-in-app-topic" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">افتح جوه التطبيق</button>' : '')
    + '<button type="button" class="btn small ghost" data-act="dl-retry" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">جرّب التنزيل تاني</button>'
    + '</div></div>';
}

function renderItemPage(s, t) {
  const p = leafPct(t);
  const done = p >= 100;
  const openUrl = srcViewUrl(s, t);
  const inApp = srcEmbedUrl(s, t);
  const sid = esc(s.id), tid = esc(t.id);
  const kids = childrenOf(s, t.id);
  const notes = topicNotesOf(s, t);
  const local = hasLocal(t);
  const lm = local ? (localMeta(t) || {}) : null;
  const fname = (lm && lm.name) || baseName(t.path) || t.title;
  const folder = String(t.path || '').split('/').slice(0, -1).join('/');
  el.sheet.style.setProperty('--sc', subjectColor(s.course));
  el.sheet.classList.add('is-page');
  el.sheet.innerHTML = `
    <div class="pg-top">
      <button type="button" class="pg-back" data-act="item-close" aria-label="رجوع">→</button>
      <div class="pg-head">
        <div class="pg-kicker">${esc(s.title)} · ${esc(TOPIC_KINDS[t.kind] || 'ملف')}</div>
        <h1 class="pg-title" dir="auto">${esc(t.title)}</h1>
      </div>
      ${done ? '<span class="pg-flag">خلصتها</span>' : (p > 0 ? '<span class="pg-flag is-part">' + p + '%</span>' : '')}
    </div>
    ${t.path ? `<div class="pg-file">
      <span class="pg-file-ico">${esc((fname.split('.').pop() || 'ملف').toUpperCase().slice(0, 4))}</span>
      <span class="pg-file-body">
        <b dir="auto">${esc(fname)}</b>
        <small dir="ltr">${esc(folder || (Array.isArray(t.src) ? t.src.join(' · ') : ''))}</small>
      </span>
      <span class="pg-file-badge ${local ? 'is-local' : ''}">${local ? 'على الجهاز' : 'تيمز'}</span>
    </div>` : ''}
    <button type="button" class="pg-main" data-act="file-open" data-subject="${sid}" data-topic="${tid}"><span>افتح الملف</span><small>${local ? 'من مكتبة التطبيق، من غير نت' : (isAndroidApp() ? 'بينزل مرة واحدة وبيفتح بعدها من غير نت' : 'بيفتح جوه التطبيق بعد ما تحفظه مرة')}</small></button>
    ${(ui.fileErr && ui.fileErr.key === localKey(t)) ? fileErrCardHtml(s, t) : ''}
    ${openUrl ? `<a class="pg-alt" href="${esc(openUrl)}" target="_blank" rel="noopener noreferrer"><span>افتح الأصل في شيربوينت</span><small>عشان تتأكد إن الملف اتغير</small></a>` : ''}
    ${saveBlockCardHtml(s, t)}
    ${local ? `<div class="pg-lib"><span>${esc(fmtBytes((lm && lm.size) || 0))} على الجهاز</span><button type="button" class="pg-lib-del" data-act="local-del" data-subject="${sid}" data-topic="${tid}">${ui.confirmLocalDel === localKey(t) ? 'متأكد؟ امسح النسخة' : 'حذف من المكتبة'}</button></div>` : ''}
    <div class="pg-diff">
      <div class="pg-diff-h">صعوبة العنصر<span>${topicDiff(t)} من 5</span></div>
      <div class="pg-diff-row">
        ${[1, 2, 3, 4, 5].map(function (v) {
          return '<button type="button" class="pg-diff-b' + (topicDiff(t) === v ? ' is-on' : '') + '" data-act="item-diff" data-subject="' + sid + '" data-topic="' + tid + '" data-val="' + v + '">' + v + '</button>';
        }).join('')}
      </div>
      <div class="pg-diff-note">${['سهل جدًا', 'سهل', 'متوسط', 'صعب', 'صعب جدًا'][topicDiff(t) - 1]} · بتحدد وزنها في خطة المذاكرة</div>
    </div>
    <div class="pg-prog">
      <div class="pg-prog-top"><span>التقدم في الملف</span><b>${p}%</b></div>
      ${p ? `<div class="pg-prog-bar"><i style="width:${p}%"></i></div>` : ''}
      <div class="pg-steps">
        ${[0, 25, 50, 75, 100].map(function (v) {
          return `<button type="button" class="pg-step${p === v ? ' is-on' : ''}" data-act="item-pct" data-subject="${sid}" data-topic="${tid}" data-val="${v}">${v}%</button>`;
        }).join('')}
      </div>
    </div>
    ${studyCardHtml(s, t)}
    ${notesSectionHtml(s, t.id, 'ملاحظات على الملف ده', 'مفيش ملاحظات على الملف ده لسه')}
    ${kids.length ? '<div class="pg-sec">جواه<span>' + kids.length + '</span></div>' + kids.map(function (k) { return topicRowHtml(s, k, kids); }).join('') : ''}
    <div class="pg-hint">${isAndroidApp()
      ? 'الملف بيتحفظ في مكتبة التطبيق لوحده أول ما تفتحه، ومن هنا تنزله على تليفونك أو تشاركه.'
      : 'الملفات اللي بتحفظها بتتخزن في مكتبة التطبيق على تليفونه، وبتفتح بعد كده من غير نت ومن غير تسجيل دخول. والباقي بيفتح في تاب بحساب الجامعة عشان مايسألكش كل مرة.'}</div>`;
  hydrateNoteImages();
  saveNav();
}

// الملاحظات متجمعة بالملف وبترتيب الفصل، مش بتاريخ الإنشاء.
function chapterNotesFeedHtml(s, c) {
  const groups = [{ src: 'على الفصل', tid: c.id, list: topicNotesOf(s, c).slice().sort(byCreatedAsc) }];
  childrenOf(s, c.id).forEach(function (k) {
    groups.push({ src: 'على ملف: ' + k.title, tid: k.id, list: topicNotesOf(s, k).slice().sort(byCreatedAsc) });
  });
  const total = groups.reduce(function (a, g) { return a + g.list.length; }, 0);
  if (!total) return '<div class="nt-empty">مفيش ملاحظات على الفصل ده لسه</div>';
  const onlyImp = ui.notesFilter === 'imp';
  const chips = '<div class="chips" style="margin:8px 0 4px">'
    + '<button type="button" class="chip' + (onlyImp ? '' : ' is-on') + '" data-act="notes-filter" data-val="all">كل الملاحظات</button>'
    + '<button type="button" class="chip' + (onlyImp ? ' is-on' : '') + '" data-act="notes-filter" data-val="imp">المهمة بس</button>'
    + '</div>';
  const imp = [];
  groups.forEach(function (g) {
    g.list.forEach(function (n) { if (n.imp) imp.push({ n: n, tid: g.tid, src: g.src }); });
  });
  let html = '';
  const seen = Object.create(null);
  const impRows = [];
  imp.forEach(function (r) {
    if (seen[r.n.id]) return;
    seen[r.n.id] = 1;
    impRows.push(r);
  });
  if (impRows.length) {
    html += '<div class="nt-imp-head"><span>مهم في الفصل</span><span class="count">' + impRows.length + '</span></div>'
      + impRows.map(function (r) { return '<div class="nt-src">' + esc(r.src) + '</div>' + noteRowHtml(s, r.n, r.tid); }).join('');
  }
  if (onlyImp) return chips + html + (impRows.length ? '' : '<div class="nt-empty">مفيش ملاحظات معلّمة مهمة</div>');
  /* المهم بيظهر فوق في «مهم في الفصل» وبيفضل مكانه جوه ملفه زي ما هو */
  const seenG = Object.create(null);
  html += groups.map(function (g) {
    const rows = g.list.filter(function (n) {
      if (seenG[n.id]) return false;
      seenG[n.id] = 1;
      return true;
    });
    if (!rows.length) return '';
    return '<div class="nt-src">' + esc(g.src) + '</div>'
      + rows.map(function (n) { return noteRowHtml(s, n, g.tid); }).join('');
  }).join('');
  return chips + html;
}

function normFileName(x) {
  return String(x || '').toLowerCase()
    .replace(/\.(pdf|mp4|m4v|mov|png|jpe?g|docx?|pptx?|xlsx?)$/i, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '');
}

function matchTopicForFile(s, cid, name) {
  const kids = childrenOf(s, cid);
  const target = normFileName(name);
  if (!target) return null;
  let hit = kids.filter(function (k) { return normFileName(baseName(k.path)) === target; })[0];
  if (hit) return hit;
  hit = kids.filter(function (k) {
    const n = normFileName(baseName(k.path));
    return n && (n.indexOf(target) >= 0 || target.indexOf(n) >= 0);
  })[0];
  return hit || null;
}

async function savePickedFiles(s, cid, files) {
  let matched = 0, added = 0, skipped = 0, tooBig = 0;
  if (!Array.isArray(s.topics)) s.topics = [];
  for (let i = 0; i < files.length; i++) {
    if (files[i] && files[i].size > FILE_MAX) { tooBig++; continue; }
    let t = matchTopicForFile(s, cid, files[i].name);
    if (!t) {
      /* ملف جديد مش موجود في الشجرة: بنعمله جوه الفصل ده */
      t = {
        id: 't' + Date.now().toString(36) + i,
        title: String(files[i].name || 'ملف').replace(/\.[a-z0-9]+$/i, ''),
        path: files[i].name || '',
        parentId: cid || null,
        topics: []
      };
      s.topics.push(t);
      added++;
    }
    try {
      await filePut(localKey(t), files[i]);
      localFilesMap()[localKey(t)] = { name: files[i].name, type: files[i].type || '', size: files[i].size || 0, at: Date.now() };
      matched++;
    } catch (e) { skipped++; }
  }
  saveStore();
  try { renderReviewSheet(); } catch (e) {}
  render();
  snack('اتحفظ ' + matched + ' ملف' + (added ? ' · ' + added + ' جديد في الشجرة' : '') + (skipped ? ' · ' + skipped + ' فشل' : '') + (tooBig ? ' · ' + tooBig + ' كبير أوي (أقصى ' + fmtBytes(FILE_MAX) + ')' : ''), null);
  return { matched: matched, added: added, skipped: skipped };
}

function chapterFilesOf(s, c) {
  if (!s || !c) return [];
  return childrenOf(s, c.id).filter(function (k) { return !!srcUrl(s, k); });
}

function pickManyLocalFiles(sid, cid) {
  const s = reviewSubject(sid);
  if (!s) return;
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.multiple = true;
  inp.style.position = 'fixed';
  inp.style.left = '-9999px';
  document.body.appendChild(inp);
  inp.addEventListener('change', function () {
    const files = inp.files ? Array.prototype.slice.call(inp.files) : [];
    if (inp.parentNode) inp.parentNode.removeChild(inp);
    if (!files.length) return;
    savePickedFiles(s, cid, files);
  });
  inp.click();
}


/* v499: بلوك خطة المذاكرة — من النهاردة لأول امتحان، وباقي الشغل في المادة دي */

/* ===== v501: صعوبة العنصر + فهرسة الملفات ===== */
const DIFF_BY_KIND = { sheet: 3, solution: 2, lecture: 3, rec: 2, grades: 1, file: 3, chapter: 3 };
function topicDiff(t) {
  const n = Number(t && t.diff);
  if (n >= 1 && n <= 5) return Math.round(n);
  return DIFF_BY_KIND[String((t && t.kind) || '')] || 3;
}
function setTopicDiff(s, t, n) {
  const v = Math.max(1, Math.min(5, Math.round(Number(n) || 3)));
  t.diff = v;
  saveStore();
  try { if (window.FBLog) window.FBLog.ev('topic_diff', { sid: s.id, tid: t.id, name: t.title, v: v }); } catch (e1) {}
}
/* نوع الملف من اسمه/مساره — ملفات الدرجات ليها نوع لوحدها */
function topicFileKind(t) {
  const s = (String((t && t.title) || '') + ' ' + String((t && t.path) || '') + ' ' + String((t && t.kind) || '')).toLowerCase();
  if (/درجات|نتيجة|نتائج|grade|result|score/.test(s)) return 'grades';
  if (/حل |حل_|solution|solve|اجاب|إجاب/.test(s)) return 'solution';
  if (/شيت|sheet|اسايمنت|assignment|تكليف|homework/.test(s)) return 'sheet';
  if (/تسجيل|record|فيديو|video|محاضرة مسجلة/.test(s)) return 'recording';
  if (/محاضر|lecture|سلايد|slide|سكشن|section/.test(s)) return 'lecture';
  return 'other';
}
const FILE_KIND_LABEL = { sheet: 'شيتات', solution: 'حلول', lecture: 'محاضرات', recording: 'تسجيلات', grades: 'درجات', other: 'ملفات تانية' };
/* كل ملف في المادة: نوعه، حجمه، فصله، ولو محفوظ على الجهاز */
function fileIndexOf(s) {
  const out = [];
  (s.topics || []).forEach(function (top) {
    const kids = (top.children || []);
    const list = kids.length ? kids : [top];
    list.forEach(function (k) {
      if (!k || (!k.path && !hasLocal(k))) return;
      const lm = localMeta(k) || {};
      const name = lm.name || baseName(k.path) || k.title || '';
      out.push({
        topicId: k.id,
        chapterId: kids.length ? top.id : '',
        chapterTitle: kids.length ? top.title : '',
        title: k.title || name,
        name: name,
        ext: (String(name).split('.').pop() || '').toLowerCase().slice(0, 5),
        kind: topicFileKind(k),
        sizeBytes: Number(lm.size) || 0,
        downloaded: hasLocal(k) ? true : false,
        diff: topicDiff(k),
        done: leafPct(k) >= 100
      });
    });
  });
  return out;
}
function fileIndexHtml(s) {
  const files = fileIndexOf(s).filter(function (f) { return f.downloaded; });
  if (!files.length) return '<div class="fx-card is-empty"><div class="fx-line">مفيش ملفات محفوظة على الجهاز لسه — أول ما تحفظ ملف هيبان هنا بحجمه</div></div>';
  let bytes = 0;
  files.forEach(function (f) { bytes += f.sizeBytes; });
  /* v506: لو الملف اتحفظ من غير اسم، بنعرض اسم الموضوع بدل ما يبان الحجم لوحده */
  const shown = files.slice(0, 4).map(function (f) {
    const nm = String(f.name || '').trim() || String(f.title || '').trim() || 'ملف محفوظ';
    return '<div class="fx-row"><span class="fx-n" dir="auto">' + esc(nm) + '</span><b class="fx-s">' + esc(fmtBytes(f.sizeBytes)) + '</b></div>';
  }).join('');
  return '<div class="fx-card">'
    + '<div class="fx-h">ملفات محفوظة على الجهاز<span>' + files.length + ' · ' + esc(fmtBytes(bytes)) + '</span></div>'
    + shown
    + (files.length > 4 ? '<div class="fx-more">+' + (files.length - 4) + ' ملف كمان</div>' : '')
    + '</div>';
}
/* الفهرسة بتتكتب في Firestore: users/{uid}/file_state/{id} */
function pushFileIndex(s) {
  try {
    if (!window.FBLog || !window.FBLog.writeState) return;
    const files = fileIndexOf(s);
    files.forEach(function (f) {
      window.FBLog.writeState('file_state', String(s.id) + '_' + String(f.topicId), {
        subjectId: s.id, subjectTitle: s.title || '', chapterId: f.chapterId, chapterTitle: f.chapterTitle,
        topicId: f.topicId, title: f.title, name: f.name, ext: f.ext, kind: f.kind,
        sizeBytes: f.sizeBytes, downloaded: !!f.downloaded, diff: f.diff, done: !!f.done
      });
    });
  } catch (e) {}
}
function pushPlan(s) {
  try {
    if (!window.FBLog || !window.FBLog.writeState) return;
    window.FBLog.writeState('plan_state', String(s.id), {
      subjectId: s.id, subjectTitle: s.title || '', examAt: s.examAt || '',
      passes: (s.plan || []).map(function (r) { return { id: r.id, title: r.title, from: r.from, to: r.to, ids: r.ids || [] }; })
    });
  } catch (e) {}
}
function planItemsOf(s) {
  const out = [];
  (s.topics || []).forEach(function (top) {
    const kids = (top.children || []);
    if (kids.length) kids.forEach(function (k) { out.push({ it: k, chapterId: top.id, chapterTitle: top.title }); });
    else out.push({ it: top, chapterId: top.id, chapterTitle: top.title });
  });
  return out;
}
function planDaysLeft(s) {
  const d = parseDue(s.examAt);
  if (!d) return [];
  const out = [];
  const cur = startOfDay(new Date());
  const end = startOfDay(d);
  for (let x = new Date(cur); x < end; x.setDate(x.getDate() + 1)) out.push(isoDate(new Date(x)));
  return out;
}
function planDiffOf(it) { return topicDiff(it); }
/* v502: خطة يوم بيوم — بنوزّع العناصر الفاضلة على الأيام بصعوبة متساوية، وكل يوم بياخد شباتر ورا بعض */
function planUnits(s) {
  /* نفس المجموعة اللي الهيدر بيعدّها (كل مواضيع المادة) — عشان الأرقام تطابق */
  return (s.topics || []).map(function (t) { return { it: t, chapterId: t.id, chapterTitle: t.title }; });
}
/* v506: خطة المراجعة بقت مخطط زمني بلّفات، مش أيام متتالية.
   العناصر الفاضلة بتتقسم على 2-3 لفات (مراجعة أولى / لفة تانية / آخر لفة قبل الفاينل)،
   كل لفة ليها مدى تواريخ وبتتقعد كنقطة على خط زمني رأسي — مدمج بدل بلوكات كبيرة. */
function planPasses(s) {
  const days = planDaysLeft(s);
  const left = planUnits(s).filter(function (x) { return leafPct(x.it) < 100; });
  if (!days.length || !left.length) return [];
  const n = days.length;
  const ids = left.map(function (x) { return x.it.id; });
  if (n <= 2 || ids.length <= 3) {
    return [{ id: 'p1', title: 'مراجعة قبل الفاينل', from: days[0], to: days[n - 1], ids: ids }];
  }
  const byDiff = left.slice().sort(function (a, b) { return planDiffOf(b.it) - planDiffOf(a.it); }).map(function (x) { return x.it.id; });
  const used = {};
  const take = function (k) {
    const out = byDiff.filter(function (id) { return !used[id]; }).slice(0, k);
    out.forEach(function (id) { used[id] = 1; });
    return out;
  };
  const passes = [];
  if (n >= 6) {
    const p3 = take(Math.max(2, Math.round(ids.length * 0.15)));
    const p2 = take(Math.max(2, Math.round(ids.length * 0.25)));
    const p1 = ids.filter(function (id) { return !used[id]; });
    if (p1.length) passes.push({ id: 'p1', title: 'المراجعة الأولى', from: days[0], to: days[Math.max(0, n - 4)], ids: p1 });
    if (p2.length) passes.push({ id: 'p2', title: 'اللفة التانية', from: days[Math.max(0, n - 3)], to: days[n - 2], ids: p2 });
    if (p3.length) passes.push({ id: 'p3', title: 'آخر لفة قبل الفاينل', from: days[n - 1], to: days[n - 1], ids: p3 });
  } else {
    const p2 = take(Math.max(2, Math.round(ids.length * 0.3)));
    const p1 = ids.filter(function (id) { return !used[id]; });
    if (p1.length) passes.push({ id: 'p1', title: 'المراجعة الأولى', from: days[0], to: days[n - 2], ids: p1 });
    if (p2.length) passes.push({ id: 'p2', title: 'قبل الفاينل', from: days[n - 1], to: days[n - 1], ids: p2 });
  }
  return passes;
}
function planOf(s) {
  const p = s.plan;
  const shape = Array.isArray(p) && p.every(function (r) { return r && typeof r.id === 'string' && Array.isArray(r.ids) && r.from; });
  /* v508: الخطة بتبقى مربوطة بتاريخ الفاينل اللي اتبنت عليه — أي تغيير في التاريخ بيعيد بناءها */
  const fresh = shape && String(s.planFor || '') === String(s.examAt || '');
  if (!fresh) {
    s.plan = planPasses(s);
    s.planFor = s.examAt || '';
    try { saveStore(); } catch (e) {}
  }
  return Array.isArray(s.plan) ? s.plan : [];
}
function planPassById(s, id) {
  return planOf(s).filter(function (p) { return p.id === id; })[0] || null;
}
function planDayLabel(iso) {
  const d = parseDue(iso);
  if (!d) return iso;
  const today = startOfDay(new Date());
  const that = startOfDay(d);
  const diff = Math.round((that - today) / 86400000);
  if (diff === 0) return 'النهاردة';
  if (diff === 1) return 'بكرة';
  return fmtDay(d);
}
/* v507: محطة على الخط = تاريخ تسليم اللفة (آخر يوم فيها).
   «النهاردة» بتتكتب بس لو التاريخ فعلاً النهاردة — أي تاريخ تاني بياخد يوم الأسبوع والتاريخ. */
function planStationDate(p) {
  const end = String((p && (p.to || p.from)) || '');
  const d = parseDue(end);
  if (!d) return end;
  if (dayDiff(d, new Date()) === 0) return 'النهاردة';
  return fmtDay(d);
}
/* بداية اللفة بتتكتب بس لو مش النهاردة (عشان مفيش «النهاردة» على محطة مستقبلية) */
function planStationFrom(p) {
  const from = String((p && p.from) || '');
  const to = String((p && (p.to || p.from)) || '');
  if (!from || from === to) return '';
  const d = parseDue(from);
  if (!d) return '';
  if (dayDiff(d, new Date()) === 0) return '';
  return 'من ' + d.getDate() + ' ' + moName(d.getMonth());
}
function planPassRange(p) {
  const a = planStationFrom(p);
  const b = planStationDate(p);
  return a ? a + ' لحد ' + b : b;
}
function planPassDone(s, p) {
  const byId = {};
  planUnits(s).forEach(function (x) { byId[x.it.id] = x; });
  let done = 0;
  (p.ids || []).forEach(function (id) { const x = byId[id]; if (x && leafPct(x.it) >= 100) done++; });
  return done;
}
function planNextPass(s) {
  const passes = planOf(s);
  for (let i = 0; i < passes.length; i++) {
    if (planPassDone(s, passes[i]) < (passes[i].ids || []).length) return passes[i];
  }
  return null;
}

/* ===== v522: خطة أيام متشابكة على مستوى كل المواد =====
   مش «المادة اللي امتحانها قريب تاخد كل الأيام». المادة الأقرب تاخد أكبر عدد أيام،
   واللي بعدها تاخد يومين في الفراغ اللي قبلها، عشان مفيش مادة تفضل مقفولة لحد أسبوعها.
   كل يوم بيسمّي المادة والشباتر بتاعتها، وآخر يوم لكل مادة مراجعة. */
function crossChapters(s) {
  const tops = (s.topics || []).filter(function (t) { return !t.parentId; });
  const out = tops.map(function (t) {
    let est = 0, n = 0;
    (function walk(x) {
      const kids = (s.topics || []).filter(function (k) { return k.parentId === x.id; });
      if (!kids.length) { n += 1; est += Number(estOf(s, x)) || 0; return; }
      kids.forEach(walk);
    })(t);
    return { id: t.id, title: t.title, est: est, n: n };
  });
  out.sort(function (a, b) { return (b.est || b.n) - (a.est || a.n); });
  return out;
}
function crossPlanBuild() {
  const subs = (reviewState().subjects || []).filter(function (x) { return parseDue(x.examAt); });
  subs.sort(function (a, b) { return parseDue(a.examAt) - parseDue(b.examAt); });
  const today = startOfDay(new Date());
  const plan = [];   /* {date, s, ids:[], kind} */
  const dayList = [];  /* لكل مادة: أيامها */
  let cursor = today;
  for (let i = 0; i < subs.length; i++) {
    const exam = startOfDay(parseDue(subs[i].examAt));
    const win = [];
    for (let d = new Date(cursor); d < exam; d = addDays(d, 1)) win.push(isoDate(d));
    if (!win.length) { cursor = addDays(exam, 1); continue; }
    let tail = 0;
    if (subs[i + 1] && win.length >= 5) tail = Math.min(2, win.length - 3);
    dayList.push({ s: subs[i], days: win.slice(0, win.length - tail), spare: [], exam: exam });
    if (tail) {
      const nxt = dayList[dayList.length - 1].s === subs[i + 1] ? null : subs[i + 1];
      const tailDays = win.slice(win.length - tail);
      /* الأيام دي بتتسجل للمادة اللي بعدها لما نوصلها */
      if (!dayList.__pre) dayList.__pre = {};
      (dayList.__pre[subs[i + 1].id] = dayList.__pre[subs[i + 1].id] || []).push.apply(dayList.__pre[subs[i + 1].id], tailDays);
    }
    cursor = addDays(exam, 1);
  }
  /* الأيام اللي سبقت المادة (من الفراغ اللي قبلها) بتتضاف لأيامها */
  const pre = dayList.__pre || {};
  dayList.forEach(function (row) {
    const add = pre[row.s.id];
    if (add && add.length) {
      const set = {};
      row.days.forEach(function (d) { set[d] = 1; });
      add.forEach(function (d) { if (!set[d]) { row.days.push(d); set[d] = 1; } });
      row.days.sort();
    }
  });
  /* لو مادة شباترها أقل من أيامها، الأيام الزيادة تتوزع على المادة الأكتر احتياجاً
     (بنود أكتر لكل يوم) من المواد اللي امتحانها لسه جاي — مش بالضرورة اللي بعدها بالترتيب */
  const pressure = {};
  dayList.forEach(function (row) {
    const chs = crossChapters(row.s);
    pressure[row.s.id] = { row: row, items: chs.reduce(function (a, c) { return a + (c.n || 1); }, 0), days: Math.max(1, row.days.length) };
  });
  const examOf = {};
  dayList.forEach(function (row) { examOf[row.s.id] = row.exam; });
  const spare = [];
  dayList.forEach(function (row) {
    const chs = crossChapters(row.s);
    const cap = Math.max(1, chs.length) + 1;
    if (row.days.length > cap) spare.push.apply(spare, row.days.splice(cap));
  });
  spare.sort();
  spare.forEach(function (d) {
    let best = null, bestScore = -1;
    dayList.forEach(function (row) {
      if (String(isoDate(row.exam)) <= String(d)) return;   /* امتحانها عدّى */
      const pr = pressure[row.s.id];
      const score = pr.items / (pr.days + 1);
      if (score > bestScore) { bestScore = score; best = row; }
    });
    if (best) { best.days.push(d); best.days.sort(); pressure[best.s.id].days++; }
  });
  /* التوزيع: الشباتر الأثقل على أول الأيام، وآخر يوم مراجعة */
  dayList.forEach(function (row) {
    const chs = crossChapters(row.s);
    if (!chs.length) return;
    const days = row.days.slice().sort();
    if (!days.length) return;
    /* يوم المراجعة بس لو فيه على الأقل يومين دراسة — لو الأيام قليلة، اليومين دراسة */
    const wantReview = days.length >= 3;
    const study = wantReview ? days.slice(0, days.length - 1) : days;
    const reviewDay = wantReview ? days[days.length - 1] : null;
    const buckets = study.map(function () { return []; });
    chs.forEach(function (c, i) { buckets[i % buckets.length].push(c); });
    /* لو الشباتر أقل من الأيام، اليوم الفاضي بياخد نفس الشباتر كلفة تانية (مراجعة) */
    buckets.forEach(function (b, i) { if (!b.length) buckets[i] = [chs[i % chs.length]]; });
    study.forEach(function (d, i) {
      plan.push({ date: d, sid: row.s.id, title: row.s.title, ids: buckets[i].map(function (c) { return c.id; }), kind: 'study' });
    });
    if (reviewDay) {
      const heavy = chs.slice(0, 4).map(function (c) { return c.id; });
      plan.push({ date: reviewDay, sid: row.s.id, title: row.s.title, ids: heavy, kind: 'review' });
    }
    plan.push({ date: isoDate(row.exam), sid: row.s.id, title: row.s.title, ids: [], kind: 'exam', at: row.s.examAt });
  });
  plan.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : (String(a.date) > String(b.date) ? 1 : 0); });
  return plan;
}
function crossPlan() {
  const sig = (reviewState().subjects || []).map(function (x) { return x.id + ':' + (x.examAt || ''); }).join('|') + '|' + isoDate(new Date());
  if (!store) return [];
  if (!store.crossPlan || store.crossPlan.sig !== sig) {
    store.crossPlan = { sig: sig, days: crossPlanBuild() };
    try { saveStore(); } catch (e) {}
  }
  return (store.crossPlan && store.crossPlan.days) || [];
}
function crossDayChapters(d) {
  const s = reviewSubject(d.sid);
  if (!s) return [];
  return (d.ids || []).map(function (id) { return topicById(s, id); }).filter(Boolean);
}
function crossTimelineHtml(limit) {
  const days = crossPlan();
  if (!days.length) return '';
  const today = isoDate(new Date());
  const rows = (limit ? days.slice(0, limit) : days).map(function (d) {
    if (d.kind === 'exam') {
      const dd = parseDue(d.at || d.date);
      return '<div class="tl-st is-exam"><i class="tl-dot"></i><span class="tl-body">'
        + '<b class="tl-when">' + esc(planDayLabel(d.date)) + (dd ? ' · ' + esc(hhmm(dd)) : '') + '</b>'
        + '<span class="tl-what">امتحان ' + esc(d.title) + '</span></span></div>';
    }
    const chs = crossDayChapters(d);
    const names = chs.map(function (c) { return c.title; }).join(' · ');
    const doneN = chs.filter(function (c) { return leafPct(c) >= 100; }).length;
    const isToday = d.date === today;
    return '<button type="button" class="tl-st' + (doneN && doneN === chs.length ? ' is-done' : '') + (isToday ? ' is-next' : '') + '"'
      + ' data-act="plan-day" data-date="' + esc(d.date) + '">'
      + '<i class="tl-dot"></i>'
      + '<span class="tl-body"><b class="tl-when">' + esc(planDayLabel(d.date)) + '</b>'
      + '<span class="tl-what">' + esc(d.title) + ' · ' + (d.kind === 'review' ? 'مراجعة: ' : '') + esc(names)
      + ' · ' + doneN + '/' + chs.length + '</span></span><i class="tl-go">›</i></button>';
  }).join('');
  return '<div class="tl">' + rows + '</div>';
}
function crossDaySheetHtml(date) {
  const d = crossPlan().filter(function (x) { return x.date === date; })[0];
  if (!d) return '<div class="sheet-grab"></div><h2>اليوم مش في الخطة</h2>';
  const s = reviewSubject(d.sid);
  const chs = crossDayChapters(d);
  const rows = chs.map(function (c) {
    const pct = leafPct(c);
    return '<button type="button" class="tl-st' + (pct >= 100 ? ' is-done' : '') + '" data-act="chapter-open" data-topic="' + esc(c.id) + '" data-subject="' + esc(d.sid) + '">'
      + '<i class="tl-dot"></i><span class="tl-body"><b class="tl-when">' + esc(c.title) + '</b>'
      + '<span class="tl-what">' + pct + '% · ' + ((c.children || []).length) + ' ملف</span></span><i class="tl-go">›</i></button>';
  }).join('');
  return '<div class="sheet-grab"></div>'
    + '<div class="ss-head"><h2>' + esc(planDayLabel(date)) + '</h2><span class="ss-head-btns"><button type="button" class="ss-tab" data-act="sheet-close">تمام</button></span></div>'
    + '<div class="ss-sub">' + esc(s ? s.title : d.title) + (d.kind === 'review' ? ' · مراجعة' : '') + '</div>'
    + (rows || '<div class="mplan-line">مفيش شباتر في اليوم ده</div>');
}

function planTimelineHtml(s) {
  const d = parseDue(s.examAt);
  if (!d) return '';
  const sp = subjectPct(s);
  const left = planUnits(s).filter(function (x) { return leafPct(x.it) < 100; });
  const days = planDaysLeft(s);
  const passes = planOf(s);
  /* v506: التاريخ ونسبة المادة معروضين فوق الكارت — مش بنكررهم هنا */
  const head = days.length
    ? 'فاضل ' + days.length + (days.length === 1 ? ' يوم' : ' أيام')
    : 'يوم الفاينل';
  const next = planNextPass(s);
  const rows = passes.map(function (p) {
    const doneN = planPassDone(s, p);
    const full = doneN >= (p.ids || []).length;
    const isNext = next && next.id === p.id;
    return '<button type="button" class="tl-st' + (full ? ' is-done' : '') + (isNext ? ' is-next' : '') + '"'
      + ' data-act="plan-pass" data-subject="' + esc(s.id) + '" data-pass="' + esc(p.id) + '">'
      + '<i class="tl-dot"></i>'
      + '<span class="tl-body"><b class="tl-when">' + esc(planStationDate(p)) + '</b>'
      + '<span class="tl-what">' + esc(p.title) + ' · ' + doneN + '/' + (p.ids || []).length + ' عنصر'
      + (planStationFrom(p) ? ' · ' + esc(planStationFrom(p)) : '') + '</span></span>'
      + '<i class="tl-go">›</i></button>';
  }).join('');
  const passesN = passes.length;
  return '<div class="mplan-card">'
    + '<div class="mplan-top"><b class="mplan-t">خطة المراجعة</b><span class="mplan-cnt">'
    + (passesN === 1 ? 'لفة واحدة' : passesN + ' لفات') + '</span></div>'
    + '<div class="mplan-sub">' + esc(head) + (left.length ? ' · ' + left.length + ' عنصر فاضل' : '') + '</div>'
    + (rows ? '<div class="tl">' + rows + '</div>' : '<div class="mplan-line">مفيش عناصر فاضلة — كل حاجة خلصت</div>')
    + '</div>';
}
function studyPlanHtml(s) { return planTimelineHtml(s); }
/* كل لفات كل المواد على خط واحد — ده «جدول المراجعة الشامل» */
function globalPlanStations() {
  const subs = (reviewState().subjects || []);
  const out = [];
  subs.forEach(function (s) {
    const d = parseDue(s.examAt);
    if (!d) return;
    planOf(s).forEach(function (p) { out.push({ s: s, p: p, from: String(p.from || ''), to: String(p.to || p.from || ''), exam: d.getTime() }); });
  });
  /* v507: الترتيب بالتاريخ بصرامة — تاريخ تسليم اللفة، وبعده بدايتها، وبعده الفاينل */
  const key = function (x) { return String((x.p && (x.p.to || x.p.from)) || ''); };
  out.sort(function (a, b) {
    const ka = key(a), kb = key(b);
    if (ka !== kb) return ka < kb ? -1 : 1;
    const fa = String((a.p && a.p.from) || ''), fb = String((b.p && b.p.from) || '');
    if (fa !== fb) return fa < fb ? -1 : 1;
    return a.exam - b.exam;
  });
  return out;
}
function globalTimelineHtml(limit) {
  let st = globalPlanStations();
  if (!st.length) return '';
  if (limit) st = st.slice(0, limit);
  return '<div class="tl">' + st.map(function (x) {
    const doneN = planPassDone(x.s, x.p);
    const full = doneN >= (x.p.ids || []).length;
    return '<button type="button" class="tl-st' + (full ? ' is-done' : '') + '"'
      + ' data-act="plan-pass" data-subject="' + esc(x.s.id) + '" data-pass="' + esc(x.p.id) + '">'
      + '<i class="tl-dot"></i>'
      + '<span class="tl-body"><b class="tl-when">' + esc(planStationDate(x.p)) + '</b>'
      + '<span class="tl-what">' + esc(x.s.title) + ' — ' + esc(x.p.title) + ' · ' + doneN + '/' + (x.p.ids || []).length
      + (planStationFrom(x.p) ? ' · ' + esc(planStationFrom(x.p)) : '') + '</span></span>'
      + '<i class="tl-go">›</i></button>';
  }).join('') + '</div>';
}
function firstExamOf() {
  try {
    const subs = reviewState().subjects || [];
    let best = null;
    subs.forEach(function (x) {
      const d = parseDue(x.examAt);
      if (!d) return;
      if (!best || d < best.d) best = { d: d, title: x.title, id: x.id, days: daysLeftOf(x), when: fmtDay(d) + (hasTime(x.examAt) ? ' · ' + hhmm(d) : '') };
    });
    return best;
  } catch (e) { return null; }
}
function renderChapterPage(s, c) {
  const tops = topTopics(s);
  const seq = tops.indexOf(c) + 1;
  const st = chapterPct(s, c);
  const notes = topicNotesOf(s, c);
  const saved = st.kids.filter(function (k) { return hasLocal(k); }).length;
  const allNotes = topicNotesOf(s, c).length + childrenOf(s, c.id).reduce(function (a, k) { return a + topicNotesOf(s, k).length; }, 0);
  el.sheet.style.setProperty('--sc', subjectColor(s.course));
  el.sheet.classList.add('is-page');
  el.sheet.innerHTML = `
    <div class="pg-top">
      <button type="button" class="pg-back" data-act="chapter-close" aria-label="رجوع للفصول">→</button>
      <div class="pg-head">
        <div class="pg-kicker">شابتر ${seq} من ${tops.length} · ${esc(s.title)}</div>
        <h1 class="pg-title" dir="auto">${esc(c.title)}</h1>
      </div>
      <div class="pg-ring"><b>${st.pct}%</b><small>${st.doneKids}/${st.kids.length}</small></div>
    </div>
    <div class="pg-bar"><i style="width:${st.pct}%"></i></div>
    <div class="pg-meta">
      ${topicEstMin(s, c) > 0 ? '<span>الوقت التقديري ≈ <b>' + fmtEst(topicEstMin(s, c)) + '</b></span>' : ''}
      ${saved ? '<span>' + saved + ' ملف على الجهاز</span>' : ''}
      ${allNotes ? '<span>ملاحظات: ' + allNotes + '</span>' : ''}
    </div>
    <div class="pg-state">
      <button type="button" class="pg-pill" data-act="save-all" data-subject="${esc(s.id)}" data-topic="${esc(c.id)}">حفظ ملفات الفصل</button>
    </div>
    <div class="pg-sec">اللي جوه الفصل<span>${st.doneKids}/${st.kids.length}</span></div>
    ${st.kids.length ? st.kids.map(function (k) { return topicRowHtml(s, k, st.kids, '', { noPath: true }); }).join('') : '<div class="nt-empty">مفيش عناصر في الفصل ده</div>'}
    <div class="pg-sec">ملاحظات الفصل<span>${allNotes}</span></div>
    <button type="button" class="nt-add" data-act="note-open" data-subject="${esc(s.id)}" data-topic="${esc(c.id)}">+ أضف ملاحظة على الفصل</button>
    ${chapterNotesFeedHtml(s, c)}
    <div class="pg-hint">اضغط على أي عنصر يفتح صفحته، ومن هناك تحفظ الملف في مكتبة التطبيق مرة واحدة ويفتح بعدها من غير نت.</div>`;
  hydrateNoteImages();
  saveNav();
}

function stSelected() {
  if (!ui.stSel) ui.stSel = {};
  return ui.stSel;
}
function stSelKeys() { return Object.keys(stSelected()).filter(function (k) { return stSelected()[k]; }); }
function stSelSize() {
  const c = storageCache;
  if (!c) return 0;
  const sel = stSelected();
  let n = 0;
  c.files.forEach(function (f) { if (sel[f.key]) n += f.size; });
  c.imgs.forEach(function (f) { if (sel[f.key]) n += f.size; });
  return n;
}


function askConfirm(o) {
  openModal({ kind: 'confirm', title: o.title || 'تأكيد', text: o.text || '', yes: o.yes || 'أيوه', op: o.op || '', key: o.key || '' });
}
/* v549: عارض الصورة على الشاشة كلها — بيشتغل من لينك جاهز كمان، مش بس من المخزن */
/* ===== v555: مدير الطبقات =====
   كل حاجة بتتفتح بتاخد طبقتها لوحدها بالترتيب: اللي يفتح بعدين يبقى فوق،
   واللي يقفل بيسيب طبقته. مفيش z-index ثابت بالإيد في أي مكان. */
const Layer = (function () {
  const SEL = ['.modal-wrap', '.sheet-wrap', '.viewer-wrap', '#imgLight', '.pick-wrap',
               '.settings-page', '#notifPage', '.count-pop', '.pop-menu'];
  const BASE = 200, STEP = 10, TOP_BOOST = 5000;
  let order = [];
  let raf = 0;
  function isOn(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden) return false;
    try {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    } catch (e0) { return false; }
    return true;
  }
  function overlays() {
    const out = [];
    SEL.forEach(function (sel) {
      const list = document.querySelectorAll(sel);
      for (let i = 0; i < list.length; i++) out.push(list[i]);
    });
    return out;
  }
  function paint() {
    raf = 0;
    const vis = overlays().filter(isOn);
    /* اللي كان مفتوح بيفضل في مكانه، والجديد بيتضاف فوق */
    order = order.filter(function (el) { return vis.indexOf(el) >= 0; });
    vis.forEach(function (el) { if (order.indexOf(el) < 0) order.push(el); });
    order.forEach(function (el, i) { try { el.style.zIndex = String(BASE + i * STEP); } catch (e1) {} });
    /* البانرات بتفضل دايماً فوق الكل */
    ['#snackbar', '#toast', '.snack', '#pullInd', '#splash'].forEach(function (sel) {
      const e = document.querySelector(sel);
      if (e && isOn(e)) e.style.zIndex = String(BASE + order.length * STEP + TOP_BOOST);
    });
  }
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(paint);
  }
  function start() {
    try {
      new MutationObserver(schedule).observe(document.body, {
        attributes: true, attributeFilter: ['hidden', 'class', 'style'], subtree: true, childList: true
      });
    } catch (e) {}
    document.addEventListener('click', schedule, true);
    window.addEventListener('resize', schedule);
    /* v555: إعادة حساب دورية — أي عنصر اتفتح أو اتقفل بأي طريقة بياخد طبقته الصح */
    setInterval(paint, 700);
    schedule();
  }
  /* v556: تسجيل صريح لعنصر اتفتح — يضمن إنه ياخد طبقته في نفس اللحظة */
  function bring(el) {
    if (!el) return;
    try {
      if (order.indexOf(el) < 0) order.push(el);
      paint();
    } catch (e) {}
  }
  /* v556: أعلى طبقة حالية — بيستخدمها اللي عايز يضمن إنه فوق في نفس اللحظة */
  function topZ() {
    let n = 0;
    try { n = overlays().filter(isOn).length; } catch (e) { n = order.length; }
    return BASE + (n + 1) * STEP;
  }
  return { start: start, paint: paint, schedule: schedule, bring: bring, topZ: topZ, order: function () { return order.slice(); } };
})();
try { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', Layer.start); else Layer.start(); } catch (eL) {}

/* v557: أفعال بار عارض الصورة — كل زرار ليه تنفيذ مباشر */
/* ===== v558: صورة واحدة مخزّنة مرة، والملاحظات بتشاور عليها بالكيّ ===== */
function imgRefs(key) {
  const out = [];
  try {
    const rev = reviewState();
    (rev.subjects || []).forEach(function (sub) {
      (sub.topics || []).forEach(function (tp) {
        const scan = function (arr) {
          (arr || []).forEach(function (n) {
            if (n && Array.isArray(n.images) && n.images.indexOf(key) >= 0) {
              out.push({ sid: sub.id, tid: tp.id || null, nid: n.id });
            }
          });
        };
        scan(tp.notes);
        (tp.items || []).forEach(function (it) { scan(it.notes); });
      });
    });
  } catch (e) {}
  return out;
}
function imgDetach(key, ref) {
  try {
    const sub = reviewSubject(ref.sid);
    if (!sub) return;
    const arr = noteListFor(sub, ref.tid || null) || [];
    arr.forEach(function (n) {
      if (!n || String(n.id) !== String(ref.nid) || !Array.isArray(n.images)) return;
      const i = n.images.indexOf(key);
      if (i >= 0) n.images.splice(i, 1);
    });
  } catch (e) {}
}
function imgAttach(key, ref) {
  try {
    const sub = reviewSubject(ref.sid);
    if (!sub) return;
    const arr = noteListFor(sub, ref.tid || null) || [];
    arr.forEach(function (n) {
      if (!n || String(n.id) !== String(ref.nid)) return;
      if (!Array.isArray(n.images)) n.images = [];
      if (n.images.indexOf(key) < 0) n.images.push(key);
    });
  } catch (e) {}
}

function imgBarAct(act, key, ov) {
  const im = ov ? ov.querySelector('img') : null;
  const src = im ? (im.getAttribute('data-imgurl') || im.src) : '';
  const closeOv = function () { try { ov.classList.remove('is-on'); } catch (e) {} };
  const getBlob = function () {
    return fetch(src).then(function (r) { return r.blob(); });
  };
  if (act === 'img-edit') {
    if (!key) { snack('الصورة دي مش متخزنة', null); return; }
    closeOv();
    ieOpen(key);
    return;
  }
  if (act === 'img-clean') {
    if (!key) return;
    const b = ov.querySelector('[data-act="img-clean"]');
    const on = b && b.getAttribute('data-on') === '1';
    if (on) {
      if (im.getAttribute('data-imgfull')) im.src = im.getAttribute('data-imgfull');
      if (b) { b.setAttribute('data-on', '0'); b.classList.remove('is-on'); }
      return;
    }
    fileGet(imgOrigKey(key)).then(function (o) {
      if (!o) { snack('مفيش نسخة من غير رسم', null); return; }
      im.setAttribute('data-imgfull', im.src);
      im.src = URL.createObjectURL(o);
      if (b) { b.setAttribute('data-on', '1'); b.classList.add('is-on'); }
    }).catch(function () { snack('مفيش نسخة من غير رسم', null); });
    return;
  }
  if (act === 'img-del') {
    openModal({ kind: 'confirm', title: 'تمسح الصورة؟', text: 'الصورة هتتشال من الملاحظة على الجهاز.', yes: 'امسح', op: 'img-del-go', key: key || '' });
    return;
  }
  if (act === 'img-imp') {
    /* v559: المهمة بتاخد عنوانها من الملاحظة نفسها — مش اسم عام */
    let title = '';
    let ref0 = null;
    try {
      const refs0 = imgRefs(key);
      ref0 = refs0[0] || null;
      if (ref0) {
        const sub0 = reviewSubject(ref0.sid);
        const arr0 = noteListFor(sub0, ref0.tid || null) || [];
        const n0 = arr0.filter(function (x) { return String(x.id) === String(ref0.nid); })[0];
        const line0 = n0 && n0.text ? String(n0.text).split('\n')[0].trim() : '';
        title = line0.slice(0, 60) || (sub0 && (sub0.title || sub0.course)) || '';
      }
    } catch (e0) {}
    try {
      const it = { id: 'img-' + Date.now().toString(36), title: title || 'صورة', due: isoDate(new Date()) + 'T09:00', kind: 'task', priority: 'high', note: 'صورة من الملاحظة', img: key || '' };
      state.items.unshift(it);
      persist();
      render();
      if (!title) { try { openSheet('form', it.id); } catch (e2) {} snack('اكتب عنوان المهمة', null); }
      else snack('اتضافت مهمة: ' + title, null);
    } catch (e) { snack('مقدرتش أضيفها', null); }
    return;
  }
  const kind = act === 'img-gal' ? 'gallery' : (act === 'img-share' ? 'share' : 'save');
  getBlob().then(function (b) {
    const nm = 'mataloub-' + Date.now() + '.png';
    if (kind === 'share') { openModal({ kind: 'img-share', key: key, blob: b, name: nm }); return; }
    if (hasNativeOut()) nativeOut(kind, nm, 'image/png', b, 'المطلوب مني');
    else download(nm, b, 'image/png');
    snack(kind === 'gallery' ? 'بيتحفظ في المعرض' : 'بينزل على تليفونك', null);
  }).catch(function () {
    try {
      const a = document.createElement('a');
      a.href = src; a.download = 'mataloub-' + Date.now() + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      snack('بينزل على تليفونك', null);
    } catch (e2) { snack('مقدرتش أجهز الصورة', null); }
  });
}

function imgLightShow(url, key) {
  if (!url) return;
  let ov = document.getElementById('imgLight');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'imgLight';
    ov.className = 'img-light';
    ov.addEventListener('click', function (e) {
      /* v553: الضغط على أزرار البار مايقفلش العارض */
      try { if (e.target && e.target.closest && e.target.closest('.img-light-bar')) return; } catch (eI) {}
      ov.classList.remove('is-on');
    });
    document.body.appendChild(ov);
  }
  /* v550: قبل التعديل — تنزيل وحفظ في المعرض ومشاركة، وزرار يخفي الرسم والنص */
  const hasOrig = !!(key && imgOrigHas(key));
  const ik = function (k) {
    return {
      dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10"></path><path d="M8 11l4 4 4-4"></path><path d="M5 19h14"></path></svg>',
      gal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.5"></rect><circle cx="9" cy="10" r="1.6"></circle><path d="M5 17l5-5 4 4 2-2 3 3"></path></svg>',
      sh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5"></path><path d="M8 9l4-4 4 4"></path><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"></path></svg>',
      eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z"></path><circle cx="12" cy="12" r="2.6"></circle></svg>',
      ed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 10-10-3-3L5 16z"></path><path d="M14 6l3 3"></path></svg>'
    }[k] || '';
  };
  ov.innerHTML = '<img alt="" src="' + url + '" data-imgurl="' + esc(url) + '" data-imgkey="' + esc(key || '') + '">'
    + '<div class="img-light-bar">'
    + '<button type="button" class="il-b" data-act="img-dl" data-imgkey="' + esc(key || '') + '">' + ik('dl') + '<span>' + T('نزّل', 'Download') + '</span></button>'
    + '<button type="button" class="il-b" data-act="img-gal" data-imgkey="' + esc(key || '') + '">' + ik('gal') + '<span>' + T('المعرض', 'Gallery') + '</span></button>'
    + '<button type="button" class="il-b" data-act="img-share" data-imgkey="' + esc(key || '') + '">' + ik('sh') + '<span>' + T('شارك', 'Share') + '</span></button>'
    + (hasOrig ? '<button type="button" class="il-b" data-act="img-clean" data-imgkey="' + esc(key || '') + '" data-on="0">' + ik('eye') + '<span>' + T('من غير الرسم', 'Hide ink') + '</span></button>' : '')
    + (key ? '<button type="button" class="il-b is-primary" data-act="img-edit" data-imgkey="' + esc(key) + '">' + ik('ed') + '<span>' + T('تعديل', 'Edit') + '</span></button>' : '')
    + (key ? '<button type="button" class="il-b" data-act="img-del" data-imgkey="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14"></path><path d="M9 7V5h6v2"></path><path d="M7 7l1 12h8l1-12"></path></svg><span>' + T('امسح', 'Delete') + '</span></button>' : '')
    + (key ? '<button type="button" class="il-b" data-act="img-imp" data-imgkey="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.2 5.2 5.6.5-4.3 3.7 1.3 5.5L12 16l-4.8 2.9 1.3-5.5-4.3-3.7 5.6-.5z"></path></svg><span>' + T('مهمة', 'Important') + '</span></button>' : '')
    + '</div>';
  try { document.body.appendChild(ov); } catch (eAp) {}
  ov.classList.add('is-on');
  try { Layer.bring(ov); } catch (eLb) {}
  /* v557: العارض دايمًا فوق الكل — مش داخل ترتيب أي طبقة تانية */
  try { ov.style.zIndex = '2147483000'; } catch (eLz) {}
  try { if (ov.parentNode !== document.documentElement) document.documentElement.appendChild(ov); } catch (ePa) {}
  /* v557: كل زرار في البار ليه مستمع مباشر — مش معتمد على تفويض عام */
  try {
    const bs = ov.querySelectorAll('.img-light-bar [data-act]');
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (b.dataset.wired) continue;
      b.dataset.wired = '1';
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        try { imgBarAct(b.getAttribute('data-act'), b.getAttribute('data-imgkey') || '', ov); } catch (eX) { snack('مقدرتش أنفّذ', null); }
      });
    }
  } catch (eW2) {}
}

function stOpen(key, isImg) {
  if (!key) return;
  if (isImg) {
    fileGet(key).then(function (b) {
      if (!b) { snack('الصورة مش موجودة على الجهاز', null); return; }
      imgLightShow(URL.createObjectURL(b), key);
    });
    return;
  }
  const rev = reviewState();
  for (let i = 0; i < rev.subjects.length; i++) {
    const sub = rev.subjects[i];
    const tops = sub.topics || [];
    for (let j = 0; j < tops.length; j++) {
      if (localKey(tops[j]) === key) { openLocalTopic(sub.id, tops[j].id); return; }
    }
  }
  snack('الملف مش في الشجرة — يمكن المادة اتشالت', null);
}
function stRow(item, isImg) {
  const sel = stSelected();
  const on = !!sel[item.key];
  const confirm = ui.confirmStorageKey === item.key;
  const label = isImg ? ('صورة' + (item.title ? ' · ' + item.title : '')) : item.name;
  return '<div class="st-row' + (on ? ' is-sel' : '') + '">'
    + '<button type="button" class="st-check' + (on ? ' is-on' : '') + '" data-act="storage-sel" data-key="' + esc(item.key) + '" aria-label="اختار">' + (on ? '✓' : '') + '</button>'
    + '<button type="button" class="st-row-main st-open-btn" data-act="st-open" data-key="' + esc(item.key) + '" data-img="' + (isImg ? '1' : '0') + '"><b dir="auto">' + esc(label) + '</b><small>' + esc(fmtBytes(item.size)) + (item.bad ? ' · <span class="st-bad">مش سليم</span>' : '') + '</small></button>'
    + '<button type="button" class="mini txt' + (confirm ? ' danger-btn' : '') + '" data-act="storage-del" data-key="' + esc(item.key) + '" data-name="' + esc(label) + '">' + (confirm ? 'متأكد؟' : 'حذف') + '</button>'
    + '</div>';
}
function stChips(c) {
  const t = ui.storageType || 'all';
  const z = ui.storageSize || 'all';
  const sj = ui.storageSubject || '';
  const chip = function (act, val, label, on) {
    return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-act="' + act + '" data-val="' + esc(val) + '">' + label + '</button>';
  };
  const subjNames = (c.groups || []).map(function (g) { return g.name; });
  return '<div class="st-chips">'
    + chip('st-type', 'all', 'الكل', t === 'all') + chip('st-type', 'files', 'ملفات', t === 'files') + chip('st-type', 'imgs', 'صور', t === 'imgs')
    + '</div>'
    + '<div class="st-chips">'
    + chip('st-size', 'all', 'أي حجم', z === 'all') + chip('st-size', 'big', 'أكبر من 5 ميجا', z === 'big') + chip('st-size', 'small', 'أقل من ميجا', z === 'small')
    + '</div>'
    + '<div class="st-chips">'
    + chip('st-subj', '', 'كل المواد', !sj)
    + subjNames.map(function (n) { return chip('st-subj', n, esc(n), sj === n); }).join('')
    + '</div>';
}
function storageInner() {
  const c = storageCache;
  if (!c) return '<div class="set-row"><div class="sub">' + T('بيتحسب…', 'Calculating…') + '</div></div>';
  const libBytes = c.files.reduce(function (a, f) { return a + f.size; }, 0);
  const total = libBytes + c.noteBytes;
  const pct = c.quota ? Math.min(100, Math.round((c.used / c.quota) * 100)) : 0;
  const bad = c.files.filter(function (f) { return f.bad; });
  const q = String(ui.storageFilter || '').trim();
  const match = function (name) { return !q || String(name).indexOf(q) !== -1; };
  const fType = ui.storageType || 'all';
  const fSize = ui.storageSize || 'all';
  const fSubj = ui.storageSubject || '';
  const sizeOk = function (n) {
    if (fSize === 'big') return n >= 5 * 1024 * 1024;
    if (fSize === 'small') return n < 1024 * 1024;
    return true;
  };
  const groups = (c.groups || []).filter(function (g) {
    if (fSubj && g.name !== fSubj) return false;
    if (!q) return true;
    return g.name.indexOf(q) !== -1 || g.files.some(function (f) { return match(f.name); }) || g.imgs.some(function (f) { return match(f.title); });
  });
  const selKeys = stSelKeys();
  const tree = groups.map(function (g) {
    const rows = fType === 'imgs' ? '' : g.files.filter(function (f) { return (match(f.name) || g.name.indexOf(q) !== -1) && sizeOk(f.size); }).map(function (f) { return stRow(f, false); }).join('');
    const imgRows = fType === 'files' ? '' : g.imgs.filter(function (f) { return (match(f.title) || g.name.indexOf(q) !== -1) && sizeOk(f.size); }).map(function (f) { return stRow(f, true); }).join('');
    if (!rows && !imgRows) return '';
    return '<div class="st-group">'
      + '<div class="st-group-head"><span>' + esc(g.name) + '</span><small>' + esc(fmtBytes(g.bytes)) + '</small></div>'
      + (rows || '')
      + (imgRows ? '<div class="st-sub">صور الملاحظات والمقتطفات (' + g.imgs.length + ')</div>' + imgRows : '')
      + '</div>';
  }).join('');
  const selBar = selKeys.length
    ? '<div class="st-selbar"><span>' + selKeys.length + ' محدد · ' + esc(fmtBytes(stSelSize())) + '</span>'
      + '<button type="button" class="mini txt' + (ui.confirmSelDel ? ' danger-btn' : '') + '" data-act="storage-delsel">' + (ui.confirmSelDel ? 'متأكد؟ امسح' : 'امسح المحدد') + '</button></div>'
    : '';
  if (!ui.storagePage) {
    return '<div class="set-row tap-row" role="button" tabindex="0" data-act="storage-open-page"><div><div class="label">إدارة الملفات والصور</div><div class="sub">' + esc(fmtBytes(total)) + T(' على الجهاز', ' on this device') + ' · ' + c.files.length + T(' ملف', ' files') + ' · ' + c.noteCount + T(' صورة', ' images') + '</div></div></div>';
  }
  return '<div class="set-row' + (ui.storagePage ? '' : ' tap-row') + '"' + (ui.storagePage ? '' : ' role="button" tabindex="0" data-act="storage-toggle"') + '><div style="flex:1"><div class="label">' + T('المكتبة على الموبايل', 'Library on this phone') + '</div><div class="sub">' + esc(fmtBytes(total)) + (c.quota ? T(' من أصل ', ' of ') + esc(fmtBytes(c.quota)) : '') + ' · ' + c.files.length + T(' ملف', ' files') + ' · ' + c.noteCount + T(' صورة', ' images') + '</div></div></div>'
    + (pct >= 1 ? '<div class="st-bar"><i style="width:' + pct + '%"></i></div>' : '')
    + (bad.length ? '<div class="st-warn">' + bad.length + ' ملف محفوظ مش سليم (غالبًا صفحة تسجيل دخول). امسحه ونزّله تاني بعد ما تسجّل دخول.</div>' : '')
    + ((ui.storageOpen || ui.storagePage)
      ? '<div class="st-filter"><input type="search" id="stFilter" placeholder="دوّر على مادة أو ملف…" value="' + esc(q) + '" autocomplete="off"></div>'
        + stChips(c)
        + '<div class="st-tools"><button type="button" class="mini txt" data-act="storage-selall">حدد الكل</button>'
        + (selKeys.length ? '<button type="button" class="mini txt" data-act="storage-selnone">إلغاء التحديد</button>' : '') + '</div>'
        + selBar
        + (tree || '<div class="st-empty">مفيش حاجة محفوظة على الجهاز</div>')
      : '')
    + '<div class="set-row"><div><div class="label">كاش التطبيق</div><div class="sub">ملفات النسخ القديمة — بتمسح من غير ما تلمس بياناتك</div></div>'
    + '<button type="button" class="mini txt' + (ui.confirmClearCache ? ' danger-btn' : '') + '" data-act="storage-clear-cache">' + (ui.confirmClearCache ? 'متأكد؟' : 'امسح') + '</button></div>'
    + '<div class="set-row"><div class="sub">الحذف بيمسح النسخة اللي على الجهاز بس. الملف الأصلي في شيربوينت زي ما هو، وتقدر تنزله تاني في أي وقت.</div></div>';
}
function mngSubjects() {
  const r = (store && store.review) || null;
  return r && Array.isArray(r.subjects) ? r.subjects : [];
}

function mngOpenSet() { if (!ui.mngOpen || typeof ui.mngOpen !== 'object') ui.mngOpen = {}; return ui.mngOpen; }
/* v209: الشجرة كانت بتقفل كلها لو الصفحة اتعادت — الحالة بتتحفظ وترجع */
function mngPersist() {
  try { localStorage.setItem('matloub.mngopen', JSON.stringify({ s: mngOpenSet(), c: ui.mngChap || {} })); } catch (e) {}
}
function mngRestore() {
  try {
    const j = JSON.parse(localStorage.getItem('matloub.mngopen') || 'null');
    if (j && j.s && typeof j.s === 'object') ui.mngOpen = j.s;
    if (j && j.c && typeof j.c === 'object') ui.mngChap = j.c;
  } catch (e) {}
}
const MNG_ICO_FOLDER = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
const MNG_ICO_FILE = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 3h7l4 4v14H7Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';
const MNG_ICO_CHEV = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function mngRow(o) {
  /* o: {kind, id, title, sub, hasKids, open, acts:[...], ico} */
  const chev = o.hasKids ? '<span class="tr-chev' + (o.open ? ' is-open' : '') + '">' + MNG_ICO_CHEV + '</span>' : '<span class="tr-chev is-empty"></span>';
  const plus = o.plusAct ? '<button type="button" class="tr-icobtn" data-act="' + o.plusAct + '"' + o.plusData + ' aria-label="أضف">+</button>' : '';
  const more = o.menuAct ? '<button type="button" class="tr-icobtn" data-act="' + o.menuAct + '"' + o.menuData + ' aria-label="خيارات">⋯</button>' : '';
  const mainAct = o.mainAct || '';
  const tag = mainAct ? 'button' : 'div';
  return '<div class="tr-node' + (o.cls ? ' ' + o.cls : '') + '">'
    + '<' + tag + ' type="button" class="tr-row' + (mainAct ? ' is-tap' : '') + '"'
    + (mainAct ? ' data-act="' + mainAct + '"' + (o.mainData || '') : '') + '>'
    + chev
    + '<span class="tr-ico">' + (o.ico || '') + '</span>'
    + '<span class="tr-txt"><b dir="auto">' + esc(o.title || 'بدون اسم') + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span>'
    + '</' + tag + '>'
    + plus + more
    + '</div>';
}

function mngCounts(s) {
  const tops = Array.isArray(s && s.topics) ? s.topics : [];
  let chap = 0, files = 0;
  const roots = tops.filter(function (t) { return t && !t.parentId; });
  roots.forEach(function (t) {
    const kids = tops.filter(function (k) { return k && k.parentId === t.id; });
    if (kids.length) { chap++; files += kids.length; } else files++;
  });
  return { chap: chap, files: files };
}
function mngMatch(q, txt) {
  if (!q) return true;
  return String(txt || '').toLowerCase().indexOf(q) >= 0;
}
function mngListHtml() {
  const subs = mngSubjects();
  const openSet = mngOpenSet();
  if (!ui.mngChap || typeof ui.mngChap !== 'object') ui.mngChap = {};
  const chapOpen = ui.mngChap;
  const q = String(ui.mngQ || '').trim().toLowerCase();
  if (!subs.length) {
    return '<div class="mg-empty"><b>مفيش مواد لسه</b><small>ابدأ بمادة واحدة، وبعدها ضيف تحتها الفصول والملفات.</small>'
      + '<button type="button" class="btn primary mg-empty-btn" data-act="mng-sub-new">+ مادة جديدة</button></div>';
  }
  const html = subs.map(function (s) {
    const tops = Array.isArray(s.topics) ? s.topics : [];
    const c = mngCounts(s);
    const hitSub = mngMatch(q, s.title);
    const roots = tops.filter(function (t) { return !t.parentId; });
    const looseFiles = [];
    const chapHit = function (t) {
      const kids = tops.filter(function (k) { return k.parentId === t.id; });
      return mngMatch(q, t.title) || kids.some(function (k) { return mngMatch(q, k.title); });
    };
    if (q && !hitSub && !roots.some(chapHit) && !looseFiles.some(function (f) { return mngMatch(q, f.title); })) return '';
    const isOpen = !!openSet[s.id] || (!!q && !hitSub);
    const head = '<div class="mg-sub-head">'
      + '<button type="button" class="mg-row" data-act="mng-toggle" data-subject="' + esc(s.id) + '">'
      + '<span class="mg-ico">' + MNG_ICO_FOLDER + '</span>'
      + '<span class="mg-txt"><b dir="auto">' + esc(s.title) + '</b>'
      + '<small>' + c.chap + ' فصول · ' + c.files + ' ملفات</small></span>'
      + '<span class="tr-chev' + (isOpen ? ' is-open' : '') + '">' + MNG_ICO_CHEV + '</span></button>'
      + '<button type="button" class="mg-add-chap" data-act="mng-chap-new" data-subject="' + esc(s.id) + '">+ فصل</button>'
      + '<button type="button" class="mg-more" data-act="mng-menu" data-subject="' + esc(s.id) + '" data-kind="sub" aria-label="خيارات">⋯</button>'
      + '</div>';
    if (!isOpen) return '<div class="mg-sub">' + head + '</div>';
    const fileRow = function (sid, t) {
      return '<button type="button" class="mg-file" data-act="mng-open-file" data-subject="' + esc(sid) + '" data-topic="' + esc(t.id) + '">'
        + '<span class="mg-fico">' + MNG_ICO_FILE + '</span>'
        + '<span class="mg-txt"><b dir="auto">' + esc(t.title || 'ملف') + '</b><small>' + (hasLocal(t) ? 'محفوظ على الجهاز' : 'ملف') + (t.size ? ' · ' + esc(sizeText(t.size)) : '') + '</small></span>'
        + '<span class="mg-open">افتح</span></button>'
        + '<button type="button" class="mg-more" data-act="mng-menu" data-subject="' + esc(sid) + '" data-topic="' + esc(t.id) + '" data-kind="file" aria-label="خيارات">⋯</button>';
    };
    const body = [];
    roots.forEach(function (t) {
      const kids = tops.filter(function (k) { return k.parentId === t.id; });
      if (!kids.length) {
        if (q && !hitSub && !mngMatch(q, t.title)) return;
        body.push('<div class="mg-file-row">' + fileRow(s.id, t) + '</div>');
        return;
      }
      if (q && !hitSub && !mngMatch(q, t.title) && !kids.some(function (k) { return mngMatch(q, k.title); })) return;
      const cOpen = !!chapOpen[t.id] || (!!q && !mngMatch(q, t.title));
      body.push('<div class="mg-chap">'
        + '<div class="mg-chap-head">'
        + '<button type="button" class="mg-row mg-row-chap" data-act="mng-chap-toggle" data-topic="' + esc(t.id) + '">'
        + '<span class="tr-chev' + (cOpen ? ' is-open' : '') + '">' + MNG_ICO_CHEV + '</span>'
        + '<span class="mg-txt"><b dir="auto">' + esc(t.title) + '</b><small>' + kids.length + ' ملف</small></span></button>'
        + '<button type="button" class="mg-add-file" data-act="mng-file-add" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '">+ ملف</button>'
        + '<button type="button" class="mg-more" data-act="mng-menu" data-subject="' + esc(s.id) + '" data-topic="' + esc(t.id) + '" data-kind="chap" aria-label="خيارات">⋯</button>'
        + '</div>'
        + (cOpen ? '<div class="mg-files">' + (kids.length
            ? kids.filter(function (k) { return mngMatch(q, k.title) || mngMatch(q, t.title); }).map(function (k) { return '<div class="mg-file-row">' + fileRow(s.id, k) + '</div>'; }).join('')
            : '<div class="mg-empty-line">مفيش ملفات في الفصل ده — «+ ملف» يضيف.</div>') + '</div>' : '')
        + '</div>');
    });
    looseFiles.forEach(function (f) {
      if (q && !mngMatch(q, f.title) && !hitSub) return;
      body.push('<div class="mg-file-row">' + fileRow(s.id, f) + '</div>');
    });
    return '<div class="mg-sub is-open">' + head + '<div class="mg-body">' + (body.length ? body.join('') : '<div class="mg-empty-line">المادة فاضية — «+ فصل» يبدأ.</div>') + '</div></div>';
  }).join('');
  return html || '<div class="mg-empty"><b>مفيش نتايج</b><small>جرّب كلمة تانية.</small></div>';
}
function mngPaintList() {
  const box = document.getElementById('mgList');
  if (box) { box.innerHTML = mngListHtml(); trDom(box); }
}
function mngPageHtml() {
  if (!ui.__mngRestored) { ui.__mngRestored = true; mngRestore(); }
  const subs = mngSubjects();
  let chap = 0, files = 0;
  subs.forEach(function (s) { const c = mngCounts(s); chap += c.chap; files += c.files; });
  return '<div class="mg-sum">'
    + '<div class="mg-sum-txt"><b>' + subs.length + ' مواد</b><small>' + (chap ? chap + ' فصول · ' : '') + files + ' ملف</small></div>'
    + '<button type="button" class="btn primary mg-add" data-act="mng-sub-new">+ مادة جديدة</button>'
    + '</div>'
    + '<div class="mg-search"><input id="mngSearch" type="text" placeholder="دوّر على مادة أو فصل أو ملف" autocomplete="off" value="' + esc(ui.mngQ || '') + '"></div>'
    + '<div class="mg-list" id="mgList">' + mngListHtml() + '</div>'
    + '';
}

async function addPhotosToNote(s, tid, note, files) {
  if (!note || !files || !files.length) return 0;
  if (!Array.isArray(note.images)) note.images = [];
  const base = Date.now();
  let added = 0;
  for (let i = 0; i < files.length; i++) {
    try {
      const blob = await shrinkImage(files[i], 1600);
      const key = 'note:' + note.id + ':' + base + ':' + i;
      await filePut(key, blob);
      note.images.push(key);
      added++;
    } catch (e) {}
  }
  try { notesChanged(s.id, tid); } catch (e) {}
  saveStore();
  /* v550: نافذة «صورة للملاحظة» كانت بتفضل مفتوحة بعد ما الصورة تتضاف —
     دلوقتي بتقفل لوحدها وبترجع للملاحظة اللي تحتها */
  try { closeModalNow(); } catch (eC) {}
  snack(added > 1 ? 'اتضافت ' + added + ' صور للملاحظة' : 'اتضافت الصورة للملاحظة', null);
  return added;
}

function paintStorage() {
  const box = document.getElementById('storageBox');
  if (box) { box.innerHTML = storageInner(); trDom(box); }
  /* v254: صفحة المكتبة المفتوحة كمان — الأرقام كانت بتفضل قديمة بعد المسح لحد ما تقفل وتفتح */
  try {
    const sbody = document.getElementById('storagePageScroll');
    if (sbody && ui.storagePage) { sbody.innerHTML = storageInner(); trDom(sbody); }
  } catch (e) {}
}


/* ================= v90: درايف + حساب الجامعة ================= */

/* ================= v93: الإعدادات قايمة أزرار، وكل واحد صفحته ================= */

function closeAnyPage() {
  ui.storagePage = false; ui.drivePage = false; ui.aboutPage = false; ui.sub = null;
  render();
  saveNav();
}
function pushPageHistory() {
  const snap = { drive: !!ui.drivePage, storage: !!ui.storagePage, about: !!ui.aboutPage, sub: ui.sub || null };
  navPushLayer('page', function () {
    ui.drivePage = snap.drive; ui.storagePage = snap.storage; ui.aboutPage = snap.about; ui.sub = snap.sub;
    render();
    saveNav();
  });
}
function closePageNow(back) {
  const had = ui.storagePage || ui.drivePage || ui.aboutPage || !!ui.sub;
  if (navHas('page')) { navPop('page'); return had; }
  closeAnyPage();
  return had;
}
function settingsParts() {
  const raw = viewSettings();
  const chunks = String(raw).split('<div class="section-label">');
  const head = chunks.shift();
  const out = [];
  chunks.forEach(function (p, i) {
    const end = p.indexOf('</div>');
    const title = p.slice(0, end < 0 ? 40 : end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    out.push({ id: 'sec' + i, title: title, html: '<div class="section-label">' + p });
  });
  if (head && head.replace(/\s+/g, '').length) out.unshift({ id: 'secapp', title: 'التطبيق', html: head });
  return out;
}
/* v169: الإعدادات بقت خمس أبواب بدل ١٢ باب، وكل باب فيه كل حاجة تخصه */
/* ================= v388: سلة المحذوفات =================
   أي حاجة بتتمسح (مهمة، ملاحظة، مادة، فصل، ملف) بتتحفظ هنا بمحتواها، وتقدر ترجعها،
   وبتتمسح نهائي بعد المدة (15 يوم افتراضي، وتتغير من الإعدادات). */
/* ================= v389: ألوان المواد والأنواع + الساعات المعتمدة ================= */
const COLOR_PALETTE = ['#b4552d', '#c2410c', '#a16207', '#4d7c0f', '#15803d', '#0f766e', '#0e7490', '#1d4ed8', '#4338ca', '#6d28d9', '#a21caf', '#be123c', '#78716c', '#334155'];
function colorDotsHtml(scope, key, cur) {
  return '<div class="cl-pal">' + COLOR_PALETTE.map(function (c) {
    return '<button type="button" class="cl-dot' + (cur === c ? ' is-on' : '') + '" data-act="color-set" data-scope="' + esc(scope) + '" data-key="' + esc(key) + '" data-hex="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
  }).join('') + '<button type="button" class="cl-auto' + (!cur ? ' is-on' : '') + '" data-act="color-set" data-scope="' + esc(scope) + '" data-key="' + esc(key) + '" data-hex="">تلقائي</button></div>';
}
function gradesSettingsHtml() {
  const sc = gradeScale();
  return '<div class="gr-sec"><b>جداول التقديرات والنقاط</b>'
    + '<div class="gr-warn">مبدئي — عدّلها على لائحة كليتك. الأرقام دي مش رسمية، والحساب شغال بأي أرقام تحطها.</div>'
    + '<div class="sc-list">' + sc.map(function (x) {
        return '<div class="sc-row"><span class="sc-l">' + esc(x.l) + '</span>'
          + '<label class="sc-i"><span>من</span><input type="number" min="0" max="100" value="' + x.min + '" data-scale-l="' + esc(x.l) + '" data-field="min"></label>'
          + '<label class="sc-i"><span>نقاط</span><input type="number" min="0" max="4" step="0.1" value="' + x.pts + '" data-scale-l="' + esc(x.l) + '" data-field="pts"></label>'
          + '</div>';
      }).join('') + '</div>'
    + '<button type="button" class="btn ghost gr-reset" data-act="scale-reset">رجّع الجدول المبدئي</button></div>';
}

function colorsPageHtml() {
  subjRegBuild();
  try { subjMergePass(); } catch (eM) {}
  const reg = subjReg().slice().sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || ''), 'ar'); });
  const subRows = reg.length ? reg.map(function (e) {
    const col = e.color || subjectColor(e.title);
    const cred = e.credits ? (e.credits + ' ساعات') : 'من غير ساعات';
    const al = (e.aliases || []).length ? ' · ' + ((e.aliases || []).length + 1) + ' أسماء' : '';
    return '<button type="button" class="sj-card" data-act="subj-edit" data-id="' + esc(e.id) + '">'
      + '<span class="sj-dot" style="background:' + esc(col) + '"></span>'
      + '<span class="sj-t"><b dir="auto">' + esc(e.title) + '</b><small>' + esc(cred + al) + '</small></span>'
      + '<span class="sj-go">‹</span></button>';
  }).join('') : '<div class="mg-empty-line">لسه مفيش مواد. ضيف مادة من «المواد والملفات».</div>';
  const kindRows = KIND_ORDER.map(function (k) {
    const kc = kindColor(k);
    return '<div class="sj-kind"><span class="sj-dot sm" style="background:' + esc(kc || '#c9bdb2') + '"></span>'
      + '<b>' + esc(KINDS[k] || k) + '</b>'
      + '<span class="sj-pal">' + colorDotsHtml('kind', k, kc) + '</span></div>';
  }).join('');
  return '<div class="cl-sec"><div class="cl-h"><b>المواد</b><small>دوس على أي مادة تغيّر اسمها أو لونها أو ساعاتها — والتغيير بيبان في المهام والمراجعة والإحصائيات</small></div>'
    + '<div class="sj-list">' + subRows + '</div></div>'
    + '<div class="cl-sec"><div class="cl-h"><b>ألوان الأنواع</b><small>لكل نوع لونه: شيت، كويز، مشروع، ميد، فاينل…</small></div>' + kindRows + '</div>';
}

function trashDays() {
  const n = parseInt(prefs.trashDays, 10);
  return (isNaN(n) || n < 1) ? 15 : Math.min(365, n);
}
function trashList() {
  if (!store.trash || !Array.isArray(store.trash)) store.trash = [];
  return store.trash;
}
const TRASH_LABEL = { task: 'مهمة', note: 'ملاحظة', subject: 'مادة', chapter: 'فصل', file: 'ملف' };
function trashAdd(type, name, payload, ctx) {
  const list = trashList();
  list.unshift({
    id: 'tr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    type: type, name: String(name || 'بدون اسم'),
    at: new Date().toISOString(), payload: payload, ctx: ctx || {}
  });
  if (list.length > 300) list.length = 300;
  saveStore();
}
function trashDaysLeft(e) {
  const end = new Date(e.at).getTime() + trashDays() * 86400000;
  return Math.max(0, Math.ceil((end - Date.now()) / 86400000));
}
function trashPurge() {
  if (!store || !Array.isArray(store.trash) || !store.trash.length) return 0;
  const cut = Date.now() - trashDays() * 86400000;
  const before = store.trash.length;
  store.trash = store.trash.filter(function (e) { return new Date(e.at).getTime() >= cut; });
  const gone = before - store.trash.length;
  if (gone) saveStore();
  return gone;
}
function trashRestore(id) {
  const list = trashList();
  const i = list.map(function (e) { return e.id; }).indexOf(id);
  if (i < 0) return false;
  const e = list[i];
  try {
    if (e.type === 'task') {
      if (find(e.payload.id)) return false;
      state.items.push(e.payload);
      persist();
    } else if (e.type === 'note') {
      const s = reviewSubject(e.ctx.sid);
      if (!s) return false;
      const arr = noteListFor(s, e.ctx.tid || null);
      if (!arr) return false;
      arr.push(e.payload);
      try { notesChanged(s.id, e.ctx.tid || null); } catch (eN) {}
      saveStore();
    } else if (e.type === 'subject') {
      if (!store.review) store.review = { seeded: true, subjects: [], noteMap: {} };
      if (!Array.isArray(store.review.subjects)) store.review.subjects = [];
      store.review.subjects.push(e.payload);
      saveStore();
    } else if (e.type === 'chapter' || e.type === 'file') {
      const s = reviewSubject(e.ctx.sid);
      if (!s) return false;
      if (!Array.isArray(s.topics)) s.topics = [];
      s.topics.push(e.payload.topic);
      (e.payload.kids || []).forEach(function (k) { s.topics.push(k); });
      saveStore();
    } else return false;
  } catch (err) { return false; }
  list.splice(i, 1);
  saveStore();
  render();
  return true;
}
function trashDrop(id) {
  const list = trashList();
  const i = list.map(function (e) { return e.id; }).indexOf(id);
  if (i < 0) return;
  list.splice(i, 1);
  saveStore();
  render();
}
function trashPageHtml() {
  trashPurge();
  const list = trashList();
  const days = trashDays();
  const head = '<div class="tr-set">'
    + '<div class="tr-set-t"><b>بتتمسح نهائي بعد</b><small>أي حاجة في السلة بتتشال لوحدها بعد المدة دي</small></div>'
    + '<div class="seg tr-seg">'
    + [15, 30].map(function (d) { return '<button type="button" data-act="trash-days" data-v="' + d + '" class="' + (days === d ? 'is-on' : '') + '">' + d + ' يوم</button>'; }).join('')
    + '</div>'
    + '<div class="tr-custom"><span class="tr-custom-l">أيام مخصصة</span><input id="trashDaysInput" type="number" min="1" max="365" value="' + days + '" inputmode="numeric"><button type="button" class="tr-custom-btn" data-act="trash-days-set">خلّيها</button></div>'
    + '</div>';
  if (!list.length) return head + '<div class="mg-empty"><b>السلة فاضية</b><small>أي حاجة تمسحها هتلاقيها هنا وتقدر ترجّعها.</small></div>';
  return head + '<div class="tr-list">' + list.map(function (e) {
    const left = trashDaysLeft(e);
    const when = fmtDay(new Date(e.at));
    return '<div class="tr-item">'
      + '<button type="button" class="tr-main" data-act="trash-open" data-id="' + esc(e.id) + '"><span class="tr-chip">' + esc(TRASH_LABEL[e.type] || 'حاجة') + '</span>'
      + '<b dir="auto">' + esc(e.name) + '</b>'
      + '<small>اتمسحت ' + esc(when) + ' · فاضل ' + left + ' يوم</small></button>'
      + '<div class="tr-acts">'
      + '<button type="button" class="tr-restore" data-act="trash-restore" data-id="' + esc(e.id) + '">رجّع</button>'
      + '<button type="button" class="tr-drop" data-act="trash-del" data-id="' + esc(e.id) + '" aria-label="امسح نهائي">امسح نهائي</button>'
      + '</div></div>';
  }).join('') + '</div>';
}

/* v463: نص الحجم — بايت / كيلو / ميجا، من غير تقريب غلط */
function sizeText(b) {
  const n = Number(b) || 0;
  if (n <= 0) return '';
  if (n < 1024) return n + ' بايت';
  if (n < 1048576) return (Math.round(n / 102.4) / 10) + ' كيلو';
  return (Math.round(n / 104857.6) / 10) + ' ميجا';
}
/* v463: مدى «الأسبوع ده» حسب بداية الأسبوع اللي اختارها */
function weekRangeText() {
  const ws = Number(prefs.weekStart);
  const now = startOfDay(new Date());
  const back = ((now.getDay() - (isFinite(ws) ? ws : 6)) + 7) % 7;
  const a = addDays(now, -back);
  const b = addDays(a, 6);
  const md = function (d) { return d.getDate() + ' ' + ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][d.getMonth()]; };
  return md(a) + ' — ' + md(b);
}
function settingsGroups() {
  /* v362: الأبواب بقت مربوطة بعنوان القسم نفسه مش برقمه (secN).
     الأرقام كانت بتتزحّح كل ما قسم يتضاف، فقسم «التخطيط» كان بيختفي خالص
     و«المواد والملفات» كان بيطلع جوه «بياناتك». */
  return [
    { id: 'grp-look', title: T('الشكل والتنبيهات', 'Look & alerts'), sub: T('اللغة والمواقيت والشكل والتنبيهات', 'Language, prayer times, look and alerts'), parts: ['الشكل', 'التنبيهات'] },
    { id: 'grp-plan', title: T('خطة اليوم', "Today's plan"), sub: T('بداية الأسبوع والتأجيل الافتراضي', 'Week start and default postpone'), parts: ['التخطيط'] },
    { id: 'grp-files', title: T('المواد والملفات', 'Subjects & files'), sub: T('المواد والفصول والمساحة اللي على الجهاز', 'Subjects, chapters and space on the phone'), parts: ['المواد والملفات', 'إدارة التخزين'] },
    { id: 'grp-data', title: T('الحساب والبيانات', 'Account & data'), sub: T('حسابك ودرايف والمزامنة والنسخ', 'Your account, Drive, sync and backup'), parts: ['بياناتي الشخصية', 'النسخ والمزامنة', 'النسخ الاحتياطي', 'البيانات'] },
    { id: 'grp-grades', title: T('الدرجات', 'Grades'), sub: T('جداول التقديرات والنقاط', 'Grade bands and points'), parts: [] },
    { id: 'grp-colors', title: T('ألوان ومواد', 'Colors & subjects'), sub: T('لون كل مادة ونوع، والساعات المعتمدة', 'Colour per subject and type, and credit hours'), parts: [] },
    { id: 'grp-trash', title: T('سلة المحذوفات', 'Trash'), sub: T('اللي اتمسح — ترجّعه أو تمسحه نهائي', 'Deleted items — restore or purge'), parts: [] },
    { id: 'grp-app', title: T('التطبيق', 'App'), sub: T('الإصدار والتشخيص والتنبيهات', 'Version, diagnostics and alerts'), parts: ['التطبيق'] }
  ];
}
function settingsGroup(id) {
  return settingsGroups().filter(function (g) { return g.id === id; })[0] || null;
}
function driveRowHtml() {
  return '<div class="section-label">درايف</div>'
    + '<div class="set-card"><button type="button" class="sp-item" data-act="drive-open-page">'
    + '<span class="sp-two"><span>ملفاتك على درايف</span><span class="sp-sub">تشوف وتنزّل وترفع، والنسخ بيتم من هنا</span></span>'
    + '<span class="sp-arrow">&#8249;</span></button></div>';
}
function diagRowHtml() {
  var head = '<div class="section-label">' + T('تشخيص المتابعة', 'Background check diagnostics') + '</div>';
  if (!isAndroidApp()) {
    /* v230: نفس السطور بتبان في المتصفح كمان، من غير جسر التطبيق */
    function wLine(k, v, bad2) {
      return '<div class="set-row"><div style="flex:1"><div class="label">' + esc(k) + '</div></div>'
        + '<div class="sub" style="margin:0;text-align:end;max-width:55%;overflow-wrap:anywhere' + (bad2 ? ';color:var(--danger)' : '') + '">' + esc(v) + '</div></div>';
    }
    var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    var permTxt = perm === 'granted' ? T('مسموح', 'Allowed')
      : (perm === 'denied' ? T('مرفوض من المتصفح', 'Blocked by the browser')
        : (perm === 'default' ? T('لسه ما اتسألش', 'Not asked yet') : T('المتصفح مش بيدعم', 'Not supported')));
    var lc = '', lf = '';
    try { lc = localStorage.getItem('matloub.lastCheck') || ''; } catch (e) {}
    try { lf = localStorage.getItem('matloub.lastFire') || ''; } catch (e) {}
    return head + '<div class="set-card">'
      + wLine(T('إذن الإشعارات', 'Notification permission'), permTxt, perm !== 'granted')
      + wLine(T('استثناء البطارية', 'Battery exemption'), T('جوه التطبيق المتسطب بس', 'Only inside the installed app'))
      + wLine(T('آخر فحص', 'Last check'), lc ? notifWhen(+lc) : T('لسه ما حصلش', 'Never yet'), !lc)
      + wLine(T('آخر إشعار', 'Last notification'), lf ? notifWhen(+lf) : T('لسه ما اتبعتش', 'None yet'), !lf)
      + '</div>';
  }
  var d = null, fail = '';
  try {
    if (!window.Mataloub || !window.Mataloub.diag) {
      fail = T('التطبيق ده أقدم من 1.25 — نزّل النسخة الجديدة عشان التشخيص يشتغل', 'This app build is older than 1.25 — install the new one');
    } else {
      var raw = window.Mataloub.diag();
      d = JSON.parse(String(raw || ''));
      if (!d || typeof d !== 'object' || !d.v) { d = null; fail = T('تعذر القراءة', 'Could not read'); }
    }
  } catch (e) { d = null; fail = T('تعذر القراءة', 'Could not read'); }
  if (fail) {
    var av = '';
    try { av = apkVersion() || ''; } catch (e2) {}
    return head + '<div class="set-card"><div class="set-row"><div style="flex:1">'
      + '<div class="label" style="color:var(--danger)">' + esc(fail) + '</div>'
      + '<div class="sub">' + esc(T('إصدار التطبيق', 'App version') + ': ' + (av || T('مش معروف', 'unknown'))) + '</div>'
      + '</div></div></div>';
  }
  try {
    function yes(b) { return b ? T('أيوه', 'Yes') : T('لأ', 'No'); }
    function when(ts) { return ts ? notifWhen(ts) : T('لسه ما حصلش', 'Never yet'); }
    function line(k, v, bad2) {
      return '<div class="set-row"><div style="flex:1"><div class="label">' + esc(k) + '</div></div>'
        + '<div class="sub" style="margin:0;text-align:end;max-width:55%;overflow-wrap:anywhere' + (bad2 ? ';color:var(--danger)' : '') + '">' + esc(v) + '</div></div>';
    }
    return head + '<div class="set-card">'
      + line(T('إصدار التطبيق', 'App version'), (d.v || '?') + ' · ' + T('أندرويد', 'Android') + ' ' + (d.code || '?'))
      + line(T('إذن الإشعارات', 'Notification permission'), yes(d.notif), !d.notif)
      + line(T('استثناء البطارية', 'Battery exemption'), yes(d.batt), !d.batt)
      + line(T('المنبّه متجدول', 'Alarm scheduled'), yes(d.armed), !d.armed)
      + (d.exact
        ? line(T('منبّه دقيق', 'Exact alarm allowed'), yes(true))
        : '<div class="set-row"><div style="flex:1"><div class="label" style="color:var(--danger)">' + T('المنبّهات الدقيقة مقفولة', 'Exact alarms are off') + '</div>'
          + '<div class="sub">' + T('من غيرها أندرويد بيأجّل التنبيه. اسمح بها مرة واحدة.', 'Without it Android delays alerts. Allow it once.') + '</div></div>'
          + '<button type="button" class="btn small primary" data-act="exact-ask">' + T('اسمح', 'Allow') + '</button></div>')
      + (d.armedN != null ? line(T('منبّهات المهام المتجدولة', 'Task alarms scheduled'), String(d.armedN), !d.armedN) : '')
      + (d.mode ? line(T('نوع المنبّه', 'Alarm mode'), d.mode) : '')
      + line(T('آخر فحص', 'Last check'), when(d.lastCheck), !d.lastCheck)
      + line(T('الفحص الجاي بعد', 'Next check in'), d.gap ? T(Math.round(d.gap / 60000) + ' دقيقة', Math.round(d.gap / 60000) + ' min') : '—')
      + line(T('الشاشة شغالة دلوقتي', 'Screen on now'), yes(d.screen))
      + line(T('آخر إشعار اتبعت', 'Last notification posted'), d.lastFire ? when(d.lastFire) : T('لسه ما اتبعتش', 'None yet'))
      + line(T('الإشعار اللي بعته', 'Notification id it posted'), d.mark || '—')
      + line(T('آخر إشعار في الملف', 'Newest id in the feed'), d.lastSeenId || '—')
      + (function () {
          try {
            const fb = (window.FBSync && window.FBSync.state) ? window.FBSync.state() : {};
            if (!fb || (!fb.uid && !fb.err)) return '';
            if (fb.uid) return line(T('فايربيز', 'Firebase'), T('متوصل · ', 'connected · ') + String(fb.uid).slice(0, 10) + '… · ' + when(fb.at));
            return line(T('فايربيز', 'Firebase'), T('مش متوصل: ', 'not connected: ') + String(fb.err || '').slice(0, 40), true);
          } catch (e) { return ''; }
        })()
      + (d.err ? line(T('آخر خطأ', 'Last error'), d.err, true) : '')
      + '</div>';
  } catch (e3) {
    return head + '<div class="set-card"><div class="set-row"><div style="flex:1"><div class="label" style="color:var(--danger)">'
      + T('تعذر القراءة', 'Could not read') + '</div></div></div></div>';
  }
}
function watchRowHtml() {
  if (!isAndroidApp()) return '';
  var okN = true, okB = true;
  try { okN = !window.Mataloub.notifOk || window.Mataloub.notifOk(); } catch (e) {}
  try { okB = !window.Mataloub.batteryOk || window.Mataloub.batteryOk(); } catch (e) {}
  var all = okN && okB;
  return '<div class="section-label">' + T('إشعارات والتطبيق مقفول', 'Alerts while closed') + '</div>'
    + '<div class="set-card"><div class="set-row"><div><div class="label">'
    + (all ? T('المتابعة شغالة', 'Background alerts are on') : T('محتاج إذنين عشان يشتغل', 'Needs two permissions'))
    + '</div><div class="sub">'
    + T('التطبيق بيسأل كل ٥ دقايق لو فيه جديد. عشان يوصل والتطبيق مقفول محتاج إذن الإشعارات، ويبقى مش متقيّد من البطارية.',
        'The app checks every 5 minutes. To reach you while closed it needs notification permission and no battery restriction.')
    + '</div></div>'
    + '<button type="button" class="btn small ' + (all ? 'ghost' : 'primary') + '" data-act="watch-ask">'
    + (all ? T('تمام', 'Done') : T('شغّلها', 'Enable')) + '</button></div></div>';
}
/* v363: اختبار حقيقي لمسار «والتطبيق مقفول» — منبّه أندرويد بعد دقيقة */
function closedTestRowHtml() {
  if (!isAndroidApp()) return '';
  const has = !!(window.Mataloub && window.Mataloub.testClosed);
  return '<div class="set-card"><div class="set-row"><div><div class="label">'
    + T('جرّب تنبيه والتطبيق مقفول', 'Test an alert while closed') + '</div><div class="sub">'
    + (has
      ? T('بيجدول تنبيه بعد دقيقة. اقفل التطبيق واستنى — لو وصل يبقى المسار شغال على تليفونك.',
          'Schedules an alert a minute from now. Close the app and wait — if it arrives, the path works on your phone.')
      : T('التطبيق اللي عندك أقدم من 1.31 — نزّل النسخة الجديدة الأول.', 'Your app is older than 1.31 — install the new build first.'))
    + '</div></div>'
    + '<button type="button" class="btn small ' + (has ? 'primary' : 'ghost') + '" data-act="notif-closed-test">'
    + T('جرّب', 'Test') + '</button></div></div>';
}
function aboutRowHtml() {
  return '<div class="section-label">الإصدار</div>'
    + '<div class="set-card"><button type="button" class="sp-item" data-act="about-open">'
    + '<span class="sp-two"><span>الإصدار والتحديث</span><span class="sp-sub">' + esc(BUILD)
    + (isAndroidApp() && apkVersion() ? ' · التطبيق ' + esc(apkVersion()) : '')
    + (updState().avail ? ' · في تحديث ' + esc(updState().avail) : '') + '</span></span>'
    + '<span class="sp-arrow">&#8249;</span></button></div>';
}
function langRowHtml() {
  return '<div class="section-label">' + T('اللغة', 'Language') + '</div>'
    + '<div class="set-card">'
    + '<div class="set-row"><div><div class="label">' + T('لغة التطبيق', 'App language') + '</div><div class="sub">'
    + T('العربي هو الأساس، وتقدر ترجع له في أي وقت. بياناتك وملاحظاتك زي ما هي.', 'Arabic stays the default; you can switch back any time. Your notes and data are untouched.')
    + '</div></div></div>'
    + '<div class="set-actions">'
    + '<button type="button" class="btn small ' + (LANG === 'ar' ? 'primary' : 'ghost') + '" data-act="lang-set" data-lang="ar">العربية</button>'
    + '<button type="button" class="btn small ' + (LANG === 'en' ? 'primary' : 'ghost') + '" data-act="lang-set" data-lang="en">English</button>'
    + '</div></div>';
}
function prayerCityRowHtml() {
  const cur = prayerCity();
  const opts = PRAYER_CITIES.map(function (c) {
    return '<option value="' + esc(c.id) + '"' + (c.id === cur.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
  }).join('');
  return '<div class="set-card"><div class="set-row"><div><div class="label">مدينة مواقيت الصلاة</div>'
    + '<div class="sub">المواقيت بتتحسب للمدينة دي ولليوم نفسه، وبتتخزن على الجهاز.</div></div>'
    + '<select class="mini" data-prayer-city>' + opts + '</select></div></div>';
}
document.addEventListener('change', function (ev2) {
  const sel = ev2.target && ev2.target.closest && ev2.target.closest('[data-prayer-city]');
  if (!sel) return;
  prefs.prayerCity = sel.value;
  saveStore();
  try { render(); } catch (e) {}
  snack('المواقيت هتتحسب لـ' + prayerCity().name, null);
});

function groupPageHtml(g) {
  const parts = settingsParts();
  const byTitle = Object.create(null);
  parts.forEach(function (p) { byTitle[p.title] = p; });
  let html = '';
  if (g.id === 'grp-data') html += '<div class="set-card ac-card">' + accountHeroHtml() + '</div>';
  if (g.id === 'grp-look') html += langRowHtml() + prayerCityRowHtml();
  (g.parts || []).forEach(function (title) {
    const p = byTitle[title];
    if (!p) return;
    html += (title === 'المواد والملفات') ? mngPageHtml() : p.html;
    if (title === 'بياناتي الشخصية') html += driveRowHtml() + signOutRowHtml() + accountSectionHtml() + msSectionHtml();
  });
  /* v362: التشخيص بقى في آخر باب التطبيق — مش أول حاجة، ومش مكرر في باب الملفات */
  if (g.id === 'grp-trash') { html += trashPageHtml(); }
  if (g.id === 'grp-colors') { html += colorsPageHtml(); }
  if (g.id === 'grp-grades') { html += gradesSettingsHtml(); }
  if (g.id === 'grp-app') { html += aboutRowHtml(); html += diagRowHtml(); html += watchRowHtml(); html += closedTestRowHtml(); html += filesDiagHtml(); diagRefreshEstimate(); }
  return html;
}
function settingsListHtml() {
  const items = settingsGroups().map(function (g) {
    return '<button type="button" class="sp-item" data-act="sub-open" data-id="' + esc(g.id) + '">'
      + '<span class="sp-two"><span>' + esc(g.title) + '</span><span class="sp-sub">' + esc(g.sub) + '</span></span>'
      + '<span class="sp-arrow">&#8249;</span></button>';
  }).join('');
  return '<div class="set-card sp-list">' + items + '</div>';
}
/* ===== v144: هوية الجهاز واللي هيترفع ===== */
function deviceInfo() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem('mataloub-device') || 'null'); } catch (e) {}
  if (d && d.id) {
    /* بنحدّث نسخة التطبيق كل مرة عشان نعرف كل جهاز بأي نسخة */
    const nowApp = isAndroidApp() ? (apkVersion() || '') : '';
    if (nowApp && nowApp !== d.app) { d.app = nowApp; try { localStorage.setItem('mataloub-device', JSON.stringify(d)); } catch (e) {} }
    return d;
  }
  const ua = navigator.userAgent || '';
  const mm = ua.match(/Android[^;]*;\s*([^)]+)\)/);
  d = {
    id: 'dev_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    at: new Date().toISOString(),
    platform: isAndroidApp() ? 'android' : 'web',
    app: isAndroidApp() ? (apkVersion() || '') : '',
    browser: (/Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'متصفح'),
    model: (mm && mm[1] ? String(mm[1]).replace(/Build.*$/, '').trim() : '')
  };
  try { localStorage.setItem('mataloub-device', JSON.stringify(d)); } catch (e) {}
  return d;
}
function deviceLabel(d) {
  d = d || deviceInfo();
  if (d.platform === 'android') return 'تطبيق أندرويد' + (d.app ? ' ' + d.app : '') + (d.model ? ' · ' + d.model : '');
  return d.browser + (d.model ? ' · ' + d.model : '') + ' (متصفح)';
}
/* اللي هيترفع: الرسم والتظليل والنص لكل صفحة، والملاحظات بكل بياناتها، وهوية الجهاز.
   الملفات نفسها (PDF/فيديو) مش بتترفع. */
const SYNC_IMG_KEY = 'mataloub.syncimg';
function syncImgMap() { try { return JSON.parse(localStorage.getItem(SYNC_IMG_KEY) || '{}'); } catch (e) { return {}; } }
function syncImgSave(m) { try { localStorage.setItem(SYNC_IMG_KEY, JSON.stringify(m || {})); } catch (e) {} }
function syncImageKeys() {
  const rev = reviewState();
  const seen = Object.create(null);
  const out = [];
  Object.keys(rev.noteMap || {}).forEach(function (k) {
    const arr = rev.noteMap[k];
    if (!Array.isArray(arr)) return;
    arr.forEach(function (n) {
      if (!n || !Array.isArray(n.images)) return;
      n.images.forEach(function (key) { if (key && !seen[key]) { seen[key] = 1; out.push(key); } });
    });
  });
  return out;
}
async function syncPostImage(key, blob, device) {
  const u = syncUrlGet();
  if (!u) return { ok: false, msg: 'مفيش رابط متسجل' };
  try {
    const b64 = await blobToB64(blob);
    const r = await netPost(u, JSON.stringify({ action: 'image', key: syncKeyGet(), device: device || '', imgKey: key, mime: blob.type || 'image/png', data: b64 }), 90000);
    let j = null;
    try { j = JSON.parse(r.txt); } catch (e) {}
    if (!r.ok) return { ok: false, msg: (r.err ? netErrText(r) : ((j && j.error) ? String(j.error) : 'السيرفر رد ' + r.status)) };
    if (j && j.ok) return { ok: true, msg: String(j.saved || key) };
    return { ok: false, msg: (j && j.error) ? String(j.error) : ('رد غير متوقع: ' + String(r.txt || '').slice(0, 120)) };
  } catch (e) { return { ok: false, msg: String((e && e.message) || e) }; }
}
async function syncImagesUpload(onStep) {
  const keys = syncImageKeys();
  const map = syncImgMap();
  let done = 0, skipped = 0, failed = 0, lastErr = '';
  let dev = '';
  try { dev = ((syncPayload() || {}).device || {}).id || ''; } catch (e) {}
  for (let i = 0; i < keys.length; i++) {
    if (ui.sync && ui.sync.cancel) break;
    const key = keys[i];
    if (onStep) onStep(done + skipped + failed + 1, keys.length);
    let blob = null;
    try { blob = await fileGet(key); } catch (e) { blob = null; }
    if (!blob) { skipped++; continue; }
    if (map[key] && map[key].s === blob.size) { skipped++; continue; }
    const r = await syncPostImage(key, blob, dev);
    if (r.ok) { done++; map[key] = { s: blob.size, at: Date.now() }; syncImgSave(map); }
    else { failed++; lastErr = r.msg || ''; }
  }
  return { total: keys.length, done: done, skipped: skipped, failed: failed, msg: lastErr };
}
const SYNC_LAST_KEY = 'mataloub.synclast';
function syncLastGet() { try { return JSON.parse(localStorage.getItem(SYNC_LAST_KEY) || 'null'); } catch (e) { return null; } }
function syncLastSet(o) { try { if (o) localStorage.setItem(SYNC_LAST_KEY, JSON.stringify(o)); else localStorage.removeItem(SYNC_LAST_KEY); } catch (e) {} }
function syncLastLine() {
  const t = syncLastGet();
  if (!t || !t.at) return 'لسه مرفعتش حاجة من الجهاز ده';
  let when = '';
  try { when = ampm(new Date(t.at)); } catch (e) { when = ''; }
  const kb = t.size ? (Math.round(t.size / 102.4) / 10) + ' كيلو' : '';
  return (t.ok ? 'آخر رفع نجح' : 'آخر رفع فشل') + (kb ? ' · ' + kb : '') + (when ? ' · ' + when : '') + (t.ok ? '' : (t.msg ? ' · ' + t.msg : ''));
}
/* ===== سجل آخر رفع: بنسجّل بصمة كل ملاحظة وكل صفحة عليها رسم، عشان نعرف المرفوع من المستني ===== */
const SYNC_SNAP_KEY = 'mataloub.syncsnap';
function syncSnapGet() { try { return JSON.parse(localStorage.getItem(SYNC_SNAP_KEY) || 'null'); } catch (e) { return null; } }
function syncSnapSet(o) { try { if (o) localStorage.setItem(SYNC_SNAP_KEY, JSON.stringify(o)); else localStorage.removeItem(SYNC_SNAP_KEY); } catch (e) {} }
function syncHash(str) {
  let h = 2166136261;
  const t = String(str || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
function noteHash(n) {
  if (!n) return '';
  return syncHash([n.text || '', n.detail || '', n.imp ? 1 : 0, n.done ? 1 : 0, n.doneAt || '',
    (n.pos ? ((n.pos.page || '') + '/' + (n.pos.t || '')) : ''), (Array.isArray(n.images) ? n.images.join('|') : '')].join('\u0001'));
}
function syncSnapBuild() {
  const p = syncPayload();
  const notes = {}, ink = {};
  (p.notes || []).forEach(function (n) { if (n && n.id) notes[n.id] = noteHash(n); });
  Object.keys(p.ink || {}).forEach(function (k) { ink[k] = syncHash(JSON.stringify(p.ink[k])); });
  return { at: Date.now(), notes: notes, ink: ink };
}
function syncTopicLabels(p) {
  const lbl = {};
  (p.subjects || []).forEach(function (s) {
    (s.topics || []).forEach(function (t) {
      if (!t || !t.srcKey) return;
      lbl[t.srcKey] = (t.title || s.title || '');
    });
  });
  return lbl;
}
function swState(st) {
  if (st === 'up') return '<span class="sw-st up">مرفوع ✓</span>';
  if (st === 'pend') return '<span class="sw-st pend">مستني الرفع</span>';
  return '<span class="sw-st unk">مش متسجل</span>';
}
function swRows(rows) {
  if (!rows.length) return '<div class="m-sub">مفيش حاجة هنا.</div>';
  const cap = 300;
  const shown = rows.slice(0, cap);
  return '<div class="sw-box">' + shown.map(function (r) {
    return '<div class="sw-row"><span class="sw-nm">' + esc(r.nm) + '</span>' + swState(r.st) + '</div>';
  }).join('') + '</div>' + (rows.length > cap ? '<div class="m-sub">وفيه ' + (rows.length - cap) + ' كمان مش ظاهرين في اللستة.</div>' : '');
}
function syncWhatHtml() {
  const p = syncPayload();
  const snap = syncSnapGet();
  const imap = syncImgMap();
  const last = syncLastGet();
  const lbl = syncTopicLabels(p);
  const nRows = [], iRows = [], kRows = [];
  let nUp = 0, nPend = 0, iUp = 0, iPend = 0, kUp = 0, kPend = 0;
  (p.notes || []).forEach(function (n) {
    let st = 'unk';
    if (snap) {
      if (snap.notes && snap.notes[n.id] === noteHash(n)) { st = 'up'; nUp++; } else { st = 'pend'; nPend++; }
    }
    const where = lbl[n.src] || '';
    const tx = String(n.text || '').trim();
    nRows.push({ nm: (where ? where + ' · ' : '') + (tx || 'ملاحظة من غير نص'), st: st });
    (Array.isArray(n.images) ? n.images : []).forEach(function (key, i) {
      const up = !!imap[key];
      if (up) iUp++; else iPend++;
      iRows.push({ nm: (tx ? tx.slice(0, 40) : 'لقطة') + ' · صورة ' + (i + 1), st: up ? 'up' : 'pend' });
    });
  });
  Object.keys(p.ink || {}).forEach(function (key) {
    const j = key.lastIndexOf('#');
    const lk = j >= 0 ? key.slice(0, j) : key;
    const pg = j >= 0 ? key.slice(j + 1) : '';
    let st = 'unk';
    if (snap) {
      if (snap.ink && snap.ink[key] === syncHash(JSON.stringify(p.ink[key]))) { st = 'up'; kUp++; } else { st = 'pend'; kPend++; }
    }
    const cnt = Array.isArray(p.ink[key]) ? p.ink[key].length : 0;
    kRows.push({ nm: (lbl[lk] || 'صفحة') + (pg ? ' · صفحة ' + pg : '') + ' · ' + cnt + ' خط/نص', st: st });
  });
  nRows.sort(function (a, b) { return (a.st === 'pend' ? 0 : 1) - (b.st === 'pend' ? 0 : 1); });
  iRows.sort(function (a, b) { return (a.st === 'pend' ? 0 : 1) - (b.st === 'pend' ? 0 : 1); });
  kRows.sort(function (a, b) { return (a.st === 'pend' ? 0 : 1) - (b.st === 'pend' ? 0 : 1); });
  let head = 'لسه مرفعتش حاجة من الجهاز ده';
  if (last && last.at) {
    let when = '';
    try { when = ampm(new Date(last.at)); } catch (e) { when = ''; }
    const kb = last.size ? (Math.round(last.size / 102.4) / 10) + ' كيلو · ' : '';
    head = (last.ok ? 'آخر رفع ناجح' : 'آخر رفع فشل') + (when ? ' · ' + when : '') + (kb ? ' · ' + kb : '');
  }
  return '<div class="m-sub">' + esc(head) + '</div>'
    + (snap ? '' : '<div class="m-sub">مفيش سجل تفصيلي لرفع سابق على الجهاز ده، فمش معروف كل عنصر اترفع ولا لأ. أول رفع بعد التحديث ده هيسجّل التفاصيل عنصر عنصر.</div>')
    + '<div class="sw-chips">'
    + '<span class="sw-chip">ملاحظات مرفوعة ' + nUp + ' · مستنية ' + nPend + '</span>'
    + '<span class="sw-chip">صور مرفوعة ' + iUp + ' · مستنية ' + iPend + '</span>'
    + '<span class="sw-chip">صفحات مرفوعة ' + kUp + ' · مستنية ' + kPend + '</span>'
    + '</div>'
    + '<div class="sw-h">الملاحظات (' + (p.notes || []).length + ')</div>'
    + swRows(nRows)
    + '<div class="sw-h">صور الملاحظات (' + (iUp + iPend) + ')</div>'
    + swRows(iRows)
    + '<div class="sw-h">الرسم والتظليل والنص على الصفحات (' + (kUp + kPend) + ')</div>'
    + swRows(kRows)
    + '<div class="sw-h">مش بيترفع خالص</div>'
    + '<div class="sw-box">'
    + '<div class="sw-row"><span class="sw-nm">ملفات PDF والفيديو نفسها (بتتفتح من تيمز)</span><span class="sw-st unk">على الجهاز</span></div>'
    + '<div class="sw-row"><span class="sw-nm">النسخ اللي بتنزل على الجهاز للقراءة من غير نت</span><span class="sw-st unk">على الجهاز</span></div>'
    + '<div class="sw-row"><span class="sw-nm">المهام والجدول (بيانات التطبيق اليومية)</span><span class="sw-st unk">على الجهاز</span></div>'
    + '<div class="sw-row"><span class="sw-nm">رابط النسخ ومفتاح الحماية</span><span class="sw-st unk">على الجهاز</span></div>'
    + '</div>'
    + '<div class="m-actions"><button type="button" class="btn ghost" data-act="modal-close">تمام</button></div>';
}
async function syncUpload() {
  const u = syncUrlGet();
  if (!u) return { ok: false, msg: 'مفيش رابط متسجل' };
  if (!syncKeyGet()) return { ok: false, msg: 'مفيش مفتاح — ولّده الأول' };
  let body = '';
  try {
    const p = syncPayload();
    body = JSON.stringify({ action: 'upload', key: syncKeyGet(), device: ((p || {}).device || {}).id || '', payload: p });
  } catch (e) { return { ok: false, msg: 'مقدرتش أجهز البيانات' }; }
  /* v443: سقف حجم — فوق ٣ ميجا الطلب الواحد بيعلّق على نت ضعيف، فبنقوله بصراحة */
  if (body.length > SYNC_MAX_BYTES) {
    return { ok: false, tooBig: true, size: body.length,
      msg: 'البيانات بقت كبيرة (' + (Math.round(body.length / 104857.6) / 10) + ' ميجا) والطلب الواحد مش هينفع — محتاجة تترفع على أجزاء' };
  }
  const msU = body.length > 700 * 1024 ? 120000 : 45000;
  const r = await netPost(u, body, msU);
  let j = null;
  try { j = JSON.parse(r.txt); } catch (e) {}
  if (!r.ok) return { ok: false, msg: (r.err ? netErrText(r) : (j && j.error ? String(j.error) : 'السيرفر رد ' + r.status)), size: body.length };
  if (j && j.ok) return { ok: true, msg: String(j.saved || 'اترفع'), size: body.length };
  return { ok: false, msg: (j && j.error) ? String(j.error) : ('رد غير متوقع: ' + String(r.txt || '').slice(0, 140)), size: body.length };
}
/* ===== مفتاح الحماية: التطبيق بيولّده، وبيتحط في Code.gs، وكل طلب لازم يبعته ===== */
const SYNC_KEY_KEY = 'mataloub.synckey';
const SYNC_KEY_PEND = 'mataloub.synckey.pending';
function syncKeyGet() { try { return localStorage.getItem(SYNC_KEY_KEY) || ''; } catch (e) { return ''; } }
function syncKeySet(k) { try { if (k) localStorage.setItem(SYNC_KEY_KEY, k); else localStorage.removeItem(SYNC_KEY_KEY); } catch (e) {} }
function syncKeyPending() { try { return sessionStorage.getItem(SYNC_KEY_PEND) || ''; } catch (e) { return ''; } }
function syncKeyPendingSet(k) { try { if (k) sessionStorage.setItem(SYNC_KEY_PEND, k); else sessionStorage.removeItem(SYNC_KEY_PEND); } catch (e) {} }
function syncKeyGen() {
  const bytes = new Uint8Array(16);
  try { (window.crypto || window.msCrypto).getRandomValues(bytes); }
  catch (e) { for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256); }
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
  return out;
}
function syncKeyUi() {
  const key = syncKeyGet();
  const pend = syncKeyPending();
  if (key && pend) {
    return '<div class="sub">انسخ المفتاح ده وحطه في Code.gs مكان SYNC_KEY (بين العلامتين) وبعدين اضغط «خلصت». مش هيظهر تاني بعد كده.</div>'
      + '<input class="m-input sync-key" id="syncKeyOut" type="text" readonly value="' + esc(key) + '" dir="ltr">'
      + '<div class="m-actions">'
      + '<button type="button" class="btn ghost" data-act="sync-key-copy">انسخ المفتاح</button>'
      + '<button type="button" class="btn primary" data-act="sync-key-done">خلصت</button>'
      + '</div>';
  }
  if (key) {
    return '<div class="sub">المفتاح متولد على الجهاز ✓ وبيتبعت مع كل طلب. لو مش نسخته في Code.gs، ولّد واحد جديد وانسخه.</div>'
      + '<div class="m-actions"><button type="button" class="btn ghost" data-act="sync-key-gen">ولّد مفتاح جديد</button></div>';
  }
  return '<div class="sub">مفيش مفتاح لسه. ولّد واحد، وانقله لـ Code.gs — من غيره السكربت بيرفض أي طلب.</div>'
    + '<div class="m-actions"><button type="button" class="btn primary" data-act="sync-key-gen">ولّد مفتاح</button></div>';
}
/* ===== v443: كل طلب شبكة ليه مهلة، ومفيش طلب يعلّق التطبيق ===== */
const SYNC_MAX_BYTES = 3 * 1024 * 1024;
function netPost(u, body, ms) {
  const msUse = (window.__netMs || ms || 45000);
  return new Promise(function (resolve) {
    let done = false;
    const ctl = ('AbortController' in window) ? new AbortController() : null;
    const finish = function (o) { if (done) return; done = true; try { clearTimeout(timer); } catch (e) {} resolve(o); };
    const timer = setTimeout(function () {
      try { if (ctl) ctl.abort(); } catch (e) {}
      finish({ ok: false, status: 0, txt: '', err: 'timeout' });
    }, msUse);
    try {
      fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, signal: ctl ? ctl.signal : undefined })
        .then(function (res) { return res.text().then(function (txt) { finish({ ok: res.ok, status: res.status, txt: txt }); }); })
        .catch(function (e) { finish({ ok: false, status: 0, txt: '', err: String((e && e.name) || (e && e.message) || e) }); });
    } catch (e) { finish({ ok: false, status: 0, txt: '', err: String(e) }); }
  });
}
function netErrText(r) {
  if (!r) return 'فشل';
  if (r.err === 'timeout' || r.err === 'AbortError') return 'النت بطيء أو قاطع، والطلب وقف بعد المهلة';
  if (!r.status) return 'مش قادر أوصل للسيرفر' + (r.err ? ' (' + r.err + ')' : '');
  return 'السيرفر رد ' + r.status;
}
/* ===== رابط النسخ (Apps Script): بيتخزن على الجهاز بس، مش بيتبعت مع أي بيانات ومش بيتعرض على الشاشة ===== */
const SYNC_URL_KEY = 'mataloub.syncurl';
const SYNC_TEST_KEY = 'mataloub.synctest';
function syncUrlGet() { try { return localStorage.getItem(SYNC_URL_KEY) || ''; } catch (e) { return ''; } }
function syncUrlSet(u) { try { if (u) localStorage.setItem(SYNC_URL_KEY, u); else localStorage.removeItem(SYNC_URL_KEY); } catch (e) {} }
function syncTestGet() { try { return JSON.parse(localStorage.getItem(SYNC_TEST_KEY) || 'null'); } catch (e) { return null; } }
function syncTestSet(o) { try { if (o) localStorage.setItem(SYNC_TEST_KEY, JSON.stringify(o)); else localStorage.removeItem(SYNC_TEST_KEY); } catch (e) {} }
function syncUrlOk(u) { return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_\-]+\/exec$/.test(String(u || '').trim()); }
function syncTestLine() {
  const t = syncTestGet();
  if (!t || !t.at) return 'لسه مجربتش الاتصال';
  let when = '';
  try { when = ampm(new Date(t.at)); } catch (e) { when = ''; }
  return (t.ok ? 'الاتصال شغال' : 'الاتصال مش شغال') + (when ? ' · آخر اختبار ' + when : '') + (t.ok ? '' : (t.msg ? ' · ' + t.msg : ''));
}
async function syncPing() {
  const u = syncUrlGet();
  if (!u) return { ok: false, msg: 'مفيش رابط متسجل' };
  if (!syncKeyGet()) return { ok: false, msg: 'مفيش مفتاح — ولّده الأول' };
  try {
    const ctl = ('AbortController' in window) ? new AbortController() : null;
    const tm = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 20000) : null;
    const res = await fetch(u, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping', key: syncKeyGet(), device: ((syncPayload() || {}).device || {}).id || '' }),
      signal: ctl ? ctl.signal : undefined
    });
    if (tm) clearTimeout(tm);
    const txt = await res.text();
    let j = null;
    try { j = JSON.parse(txt); } catch (e) {}
    if (!res.ok) return { ok: false, msg: 'السيرفر رد ' + res.status };
    if (j && j.ok) return { ok: true, msg: j.folder ? ('المجلد: ' + j.folder) : 'تمام' };
    return { ok: false, msg: (j && j.error) ? String(j.error) : ('رد غير متوقع: ' + String(txt || '').slice(0, 140)) };
  } catch (e) {
    return { ok: false, msg: String((e && e.message) || e) };
  }
}
function syncPayload() {
  const rev = reviewState();
  const subs = Array.isArray(rev.subjects) ? rev.subjects : [];
  const subjects = [];
  const notes = [];
  const ink = {};
  let topicCount = 0, noteCount = 0, imgCount = 0, inkPages = 0, inkItems = 0;
  subs.forEach(function (s) {
    const topics = (s.topics || []).map(function (t) {
      topicCount++;
      const lk = localKey(t);
      const pfx = 'ink:' + lk + ':';
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf(pfx) !== 0) continue;
          const arr = JSON.parse(localStorage.getItem(k) || '[]');
          if (Array.isArray(arr) && arr.length) {
            ink[lk + '#' + k.slice(pfx.length)] = arr;
            inkPages++;
            inkItems += arr.length;
          }
        }
      } catch (e) {}
      return { id: t.id, title: t.title || '', parentId: t.parentId || null, srcKey: t.srcKey || '', path: t.path || '', kind: t.kind || '' };
    });
    subjects.push({ id: s.id, title: s.title || '', examAt: s.examAt || '', topics: topics });
  });
  Object.keys(rev.noteMap || {}).forEach(function (k) {
    const arr = rev.noteMap[k];
    if (!Array.isArray(arr)) return;
    const src = k.indexOf('t:') === 0 ? k.slice(2) : '';
    arr.forEach(function (n) {
      if (!n) return;
      noteCount++;
      const imgs = Array.isArray(n.images) ? n.images.slice() : [];
      imgCount += imgs.length;
      notes.push({
        src: src, id: n.id, text: n.text || '', detail: n.detail || '',
        imp: !!n.imp, done: !!n.done, doneAt: n.doneAt || '', createdAt: n.createdAt || '',
        pos: n.pos || null, images: imgs
      });
    });
  });
  return {
    v: 1,
    at: new Date().toISOString(),
    device: deviceInfo(),
    subjects: subjects,
    notes: notes,
    ink: ink,
    counts: { subjects: subjects.length, topics: topicCount, notes: noteCount, images: imgCount, inkPages: inkPages, inkItems: inkItems }
  };
}

function driveCfg() {
  try { const v = JSON.parse(localStorage.getItem('mataloub-drive') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
}
function driveSaveCfg(o) {
  const c = Object.assign(driveCfg(), o || {});
  try { localStorage.setItem('mataloub-drive', JSON.stringify(c)); } catch (e) {}
  return c;
}
/* v483: بنجيب توكن جوجل طازة بصمت لما التوكن المحفوظ يترفض — عشان تحويل Firebase ينجح */
window.__refreshGoogleToken = function () {
  return new Promise(function (resolve) {
    let done = false;
    const fin = function (v) { if (!done) { done = true; resolve(v || ''); } };
    setTimeout(function () { fin(''); }, 12000);
    driveLoadGis().then(function () {
      const cfgUse = driveCfg();
      if (!cfgUse.clientId) { fin(''); return; }
      try {
        const c = google.accounts.oauth2.initTokenClient({
          client_id: cfgUse.clientId,
          scope: 'https://www.googleapis.com/auth/drive.file email profile',
          prompt: '',
          callback: function (resp) {
            /* v517: توكن من غير إذن درايف مش نافع للرفع — بنرفضه بدل ما نحفظه */
            if (resp && resp.access_token && resp.scope && resp.scope.indexOf('drive.file') < 0) { fin(''); return; }
            if (resp && resp.access_token) {
              driveSaveCfg({ token: resp.access_token, exp: Date.now() + ((resp.expires_in || 3600) * 1000), at: Date.now() });
              fin(resp.access_token);
            } else fin('');
          }
        });
        c.requestAccessToken({ prompt: '' });
      } catch (e) { fin(''); }
    }).catch(function () { fin(''); });
  });
};


/* ===== v525: حالة تسجيل الدخول =====
   مش مسجل دخول: شريط واضح فوق + علامة صغيرة. لو قال «مش دلوقتي» بنسكت عنه 3 أيام
   والتطبيق بيفضل شغال عادي — مفيش أي حجب. وبعد ما يسجل، بياناته بتترفع لحسابه
   واللي على السيرفر بيتدمج مع اللي على الجهاز من غير تكرار. */
function signinConnected() {
  try { if (driveTokenLive()) return true; } catch (e) {}
  /* v537: توكن جوجل بيموت بعد ساعة — الجلسة المحفوظة بتتحسب دخول برضه،
     وإلا التطبيق يفضل يقول «مش مسجل دخول» كل ساعة وبياناته شغالة عادي. */
  try { if (window.FBSync && window.FBSync.googleSaved && window.FBSync.googleSaved()) return true; } catch (e2) {}
  return false;
}
function signinSnoozed() {
  const t = Number(prefs.signinSnooze) || 0;
  return t > Date.now();
}
function renderSigninUi() {
  const on = signinConnected();
  const show = !on && !signinSnoozed();
  const b = document.getElementById('signinBanner');
  if (b) b.hidden = !show;
  try { document.documentElement.classList.toggle('no-signin', !on); } catch (e) {}
}
function signinSkip() {
  try { savePrefs({ signinSnooze: Date.now() + (3 * 86400000) }, { quiet: true }); } catch (e) {}
  renderSigninUi();
  snack('تمام، التطبيق شغال عادي. تقدر تربط من الإعدادات في أي وقت', null);
}
async function privatePushNow() {
  privateTimer = 0;
  try { privatePushAll(); } catch (e) {}
  privateTimer = 0;
  const keys = Object.keys(privatePending);
  if (!keys.length) return;
  try {
    if (!window.FBSync || !window.FBSync.tok) return;
    const t = await window.FBSync.tok();
    if (!t || !t.uid || !t.idToken) return;
    const h = { Authorization: 'Bearer ' + t.idToken, 'Content-Type': 'application/json' };
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const obj = privatePending[k];
      delete privatePending[k];
      try {
        await fetch(FB_DATA + 'users/' + t.uid + '/data/' + k, {
          method: 'PATCH', headers: h,
          body: JSON.stringify({ fields: { payload: { stringValue: JSON.stringify(obj) }, at: { integerValue: String(Date.now()) } } })
        });
      } catch (eW) {}
    }
  } catch (e) {}
}
async function afterSignIn() {
  try { localStorage.removeItem(WIPE_KEY); } catch (eW0) {}
  try { if (window.FBSync && window.FBSync.reset) window.FBSync.reset(); } catch (e0) {}
  /* v537: رجع يسجّل دخول — وضع «البيانات على الجهاز لوحده» بيتشال والمزامنة ترجع */
  try { if (prefs.localOnly) savePrefs({ localOnly: false }, { quiet: true }); } catch (eLO) {}
  /* 1) اللي على حسابه (لو موجود) يتدمج مع اللي على الجهاز — من غير تكرار */
  try {
    const remote = await privateRead('tasks');
    if (remote && Array.isArray(remote.items)) {
      const have = {};
      state.items.forEach(function (i) { have[String(i.id)] = 1; have['t:' + normTitle(i.title)] = 1; });
      let added = 0;
      remote.items.forEach(function (ri) {
        if (!ri || !ri.id) return;
        if (have[String(ri.id)] || have['t:' + normTitle(ri.title)]) return;
        const copy = Object.assign({}, ri);
        delete copy.fresh;
        state.items.push(copy);
        added++;
      });
      if (added) { try { persist(); } catch (eP) {} }
    }
  } catch (e1) {}
  /* 2) المراجعة: نفس دمج الملفات بالعنوان، مش تكرار */
  try { await loadReview(); } catch (e2) {}
  try { await loadTimetablePrivate(); } catch (e3) {}
  /* 3) نرفع النسخة المدمجة لحسابه */
  try { await privatePushNow(); } catch (e4) {}
  try { render(); } catch (e5) {}
  snack('اتوصل — بياناتك بقت على حسابك', null);
}

function driveTokenLive() {
  const c = driveCfg();
  return c.token && c.exp && Date.now() < c.exp - 60000 ? c.token : '';
}
function driveLoadGis() {
  return new Promise(function (resolve, reject) {
    if (window.google && google.accounts && google.accounts.oauth2) { resolve(true); return; }
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true;
    sc.onload = function () { resolve(true); };
    sc.onerror = function () { reject(new Error('gis')); };
    document.head.appendChild(sc);
  });
}
/* v465: دخول جوجل من متصفح التليفون (تطبيق 1.35+). لو مافيش جسر أو فشل
   أو ماردش في دقيقتين، بنرجع للطريقة القديمة اللي شغالة جوه التطبيق. */
function nativeGoogle() {
  return new Promise(function (resolve) {
    if (!window.Mataloub || !window.Mataloub.googleSignIn) { resolve(false); return; }
    const cid = 'android';
    let done = false;
    const finish = function (ok) {
      if (done) return;
      done = true;
      try { delete window.__mtGoogleToken; } catch (e) {}
      resolve(ok);
    };
    window.__mtGoogleToken = function (r) {
      try {
        if (r && r.token) {
          driveSaveCfg({ token: r.token, exp: Date.now() + ((r.exp || 3600) * 1000), at: Date.now() });
          finish(true);
        } else { finish(false); }
      } catch (e) { finish(false); }
    };
    try { window.Mataloub.googleSignIn(cid); } catch (e) { finish(false); return; }
    setTimeout(function () { finish(false); }, 120000);
  });
}
async function driveConnect() {
  /* v333: لو الإعداد لسه جاي من config.json، بنستناه هنا بس — مش في فتح التطبيق */
  try { await cfgPromise; } catch (eCP) {}
  const cfg = driveCfg();
  /* v326: معرّف التطبيق ممكن ييجي من config.json المنشور، فمش محتاج يتكتب على التليفون */
  if (!cfg.clientId && window.__cfg && window.__cfg.googleClientId) driveSaveCfg({ clientId: window.__cfg.googleClientId });
  const cfg2 = driveCfg();
  if (!cfg2.clientId) { snack('معرّف تطبيق جوجل مش متسجل لسه', null); return; }
  const cfgUse = cfg2;
  if (isAndroidApp()) {
    /* v469: جوه التطبيق ممنوع نستخدم جوجل في الويب فيو (جوجل بترفضها).
       المسار الوحيد: صفحة الربط في متصفح التليفون، وهي ترجّع التوكن. */
    if (!window.Mataloub || !window.Mataloub.googleSignIn) { snack('حدّث التطبيق من زرار التحديث الأول', null); return; }
    snack('فتحنا صفحة الربط في المتصفح — اختار حسابك وارجع', null);
    const got = await nativeGoogle();
    if (got) { try { await afterSignIn(); } catch (eAS) {} fetchGoogleProfile().then(function (ok) { if (ok) render(); }); return; }
    snack('الربط ما كملش — جرّب تاني من نفس الزرار', null);
    return;
  }
  try { await driveLoadGis(); } catch (e) { snack('مش قادر أوصل لجوجل — اتأكد من النت', null); return; }
  try {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: cfgUse.clientId,
      scope: 'https://www.googleapis.com/auth/drive.file email profile',
      /* v517: prompt consent عشان جوجل ما ترجّعش توكن من غير إذن درايف لو كان وافق قبل كده على الإيميل بس */
      prompt: 'consent',
      callback: function (resp) {
        if (resp && resp.access_token && resp.scope && resp.scope.indexOf('drive.file') < 0) {
          snack('جوجل ما ادّتش إذن درايف — جرّب تربط تاني ووافق على الوصول لملفاتك', null);
          return;
        }
        if (resp && resp.access_token) {
          driveSaveCfg({ token: resp.access_token, exp: Date.now() + ((resp.expires_in || 3600) * 1000), at: Date.now() });
          render();
          snack('درايف اتوصل', null);
          try { if (window.FBSync && window.FBSync.probe) window.FBSync.probe(); } catch (e) {}
          fetchGoogleProfile().then(function (ok) { if (ok) render(); });
        } else {
          snack('ماحصلش ربط', null);
        }
      }
    });
    client.requestAccessToken({ prompt: '' });
  } catch (e) { snack('الربط مامشيش', null); }
}
async function driveFolder(tok) {
  const cfg = driveCfg();
  if (cfg.folderId) return cfg.folderId;
  const r = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'المطلوب مني - نسخة احتياطية', mimeType: 'application/vnd.google-apps.folder' })
  });
  if (!r.ok) throw new Error('folder ' + r.status);
  const j = await r.json();
  driveSaveCfg({ folderId: j.id });
  return j.id;
}
async function driveUploadBlob(blob, name, folderId, tok) {
  const meta = { name: name, mimeType: blob.type || 'application/octet-stream' };
  if (folderId) meta.parents = [folderId];
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', blob, name);
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name', {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: form
  });
  if (!r.ok) throw new Error('upload ' + r.status);
  return r.json();
}
async function driveBackup() {
  const tok = driveTokenLive();
  if (!tok) { snack('اربط درايف الأول', null); return; }
  const c = storageCache || await storageScan();
  const sel = stSelected();
  const selKeys2 = Object.keys(sel);
  const sk0 = driveSkipped();
  const byKey = {};
  c.files.concat(c.imgs).forEach(function (f) { byKey[f.key] = f; });
  const keys = (selKeys2.length ? selKeys2 : c.files.concat(c.imgs).map(function (f) { return f.key; }))
    .filter(function (k) { return !sk0[k] && driveAllowed(byKey[k] || { key: k, subject: '' }); });
  if (!keys.length) { snack('مفيش حاجة تترفع', null); return; }
  let folderId = '';
  try { folderId = await driveFolder(tok); } catch (e) { snack('مش قادر أعمل فولدر على درايف', null); return; }
  ui.driveBusy = { done: 0, total: keys.length };
  render();
  let ok = 0, fail = 0;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const blob = await fileGet(k);
    if (blob) {
      const meta = localFilesMap()[k] || {};
      const nm = String(meta.name || k).replace(/[\\/:*?"<>|]/g, '-');
      try { await driveUploadBlob(blob, nm, folderId, tok); ok++; } catch (e) { fail++; }
    }
    ui.driveBusy = { done: i + 1, total: keys.length };
    render();
  }
  ui.driveBusy = null;
  driveSaveCfg({ lastAt: Date.now(), lastOk: ok, lastFail: fail });
  render();
  snack('اترفع ' + ok + (fail ? ' · فشل ' + fail : ''), null);
}
let autoBkTimer = null;
function scheduleAutoBackup() {
  if (!driveTokenLive()) return;
  const mode = driveCfg().mode || 'auto';
  if (mode === 'manual') return;
  const wait = mode === 'auto' ? 15000 : (mode === '60' ? 3600000 : 900000);
  clearTimeout(autoBkTimer);
  autoBkTimer = setTimeout(function () { driveAutoSync(); }, wait);
}
let bkSeeded = false;
async function driveAutoSync() {
  const tok = driveTokenLive();
  if (!tok) return;
  const cfg = driveCfg();
  if (!bkSeeded) { bkSeeded = true; await driveSeedQueue(); }
  if (cfg.auto === false) return;
  if (ui.driveBusy) return;
  try {
    const folderId = await driveFolder(tok);
    const skA = driveSkipped();
    const smA = storageSubjectMap();
    const keys = Object.keys(autoBkPending).filter(function (k) {
      const info = smA[k];
      const subj = info ? info.subject : 'من غير مادة';
      return !skA[k] && driveAllowed({ key: k, subject: subj, img: k.indexOf('note:') === 0 });
    });
    if (keys.length) {
      ui.driveBusy = { done: 0, total: keys.length };
      render();
      const ids = Object.assign({}, cfg.ids || {});
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const blob = await fileGet(k);
        if (blob) {
          const meta = localFilesMap()[k] || {};
          const nm = String(meta.name || k).replace(/[\\/:*?"<>|]/g, '-');
          try {
            if (ids[k]) {
              await fetch('https://www.googleapis.com/upload/drive/v3/files/' + ids[k] + '?uploadType=media', {
                method: 'PATCH', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': blob.type || 'application/octet-stream' }, body: blob
              });
            } else {
              const j = await driveUploadBlob(blob, nm, folderId, tok);
              if (j && j.id) ids[k] = j.id;
            }
            delete autoBkPending[k]; bkPendingSave();
          } catch (e) {}
        } else { delete autoBkPending[k]; bkPendingSave(); }
      }
      driveSaveCfg({ ids: ids });
      ui.driveBusy = null;
      render();
    }
    const snap = new Blob([JSON.stringify(store || {})], { type: 'application/json' });
    if (cfg.stateId) {
      await fetch('https://www.googleapis.com/upload/drive/v3/files/' + cfg.stateId + '?uploadType=media', {
        method: 'PATCH', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: snap
      });
    } else {
      const j = await driveUploadBlob(snap, 'mataloub-state.json', folderId, tok);
      if (j && j.id) driveSaveCfg({ stateId: j.id });
    }
    try {
      const dev0 = deviceInfo();
      const stamp = new Blob([JSON.stringify({ id: dev0.id, label: dev0.label, at: Date.now() })], { type: 'application/json' });
      if (cfg.deviceId) {
        await fetch('https://www.googleapis.com/upload/drive/v3/files/' + cfg.deviceId + '?uploadType=media', {
          method: 'PATCH', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: stamp
        });
      } else {
        const jd = await driveUploadBlob(stamp, 'mataloub-device-' + dev0.id + '.json', folderId, tok);
        if (jd && jd.id) driveSaveCfg({ deviceId: jd.id });
      }
      deviceStampSave(Date.now());
    } catch (e) {}
    driveSaveCfg({ lastAt: Date.now() });
    const md0 = driveMode();
    if (md0 === '15' || md0 === '60') scheduleAutoBackup();
    if (ui.tab === 'settings') render();
  } catch (e) {}
}

/* ================= v92: صفحة درايف ================= */
function driveMode() { return driveCfg().mode || 'auto'; }
function driveSubjectRules() { const c = driveCfg(); return (c.subjRules && typeof c.subjRules === 'object') ? c.subjRules : {}; }
function driveRuleFor(name) {
  const r = driveSubjectRules()[name || 'من غير مادة'];
  return (r === 'none' || r === 'notes') ? r : 'all';
}
function driveRuleSet(name, v) {
  const nm = name || 'من غير مادة';
  const r = Object.assign({}, driveSubjectRules());
  if (!v || v === 'all') delete r[nm]; else r[nm] = v;
  driveSaveCfg({ subjRules: r });
}
/* قاعدة المادة: كل حاجة / صور الملاحظات بس / مستثناة */
function driveAllowed(f) {
  if (!f) return false;
  const rule = driveRuleFor(f.subject);
  if (rule === 'none') return false;
  if (rule === 'notes' && !f.img) return false;
  return !driveSkipped()[f.key];
}

function driveSkipped() { const c = driveCfg(); return c.skip && typeof c.skip === 'object' ? c.skip : {}; }
function driveSetSkip(k, on) {
  const c = driveCfg();
  const sk = Object.assign({}, c.skip || {});
  if (on) sk[k] = 1; else delete sk[k];
  driveSaveCfg({ skip: sk });
}
async function driveListFiles() {
  const tok = driveTokenLive();
  if (!tok) return { ok: false, files: [] };
  const cfg = driveCfg();
  try {
    const fid = cfg.folderId || await driveFolder(tok);
    const q = encodeURIComponent("'" + fid + "' in parents and trashed=false");
    const r = await fetch('https://www.googleapis.com/drive/v3/files?q=' + q + '&pageSize=200&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime,mimeType,webViewLink)', {
      headers: { Authorization: 'Bearer ' + tok }
    });
    if (!r.ok) return { ok: false, files: [] };
    const j = await r.json();
    return { ok: true, files: (j.files || []) };
  } catch (e) { return { ok: false, files: [] }; }
}
function driveRefresh() {
  ui.driveLoading = true; render();
  driveListFiles().then(function (res) {
    ui.driveLoading = false;
    ui.driveFiles = res.files || [];
    ui.driveListOk = res.ok;
    render();
  });
}
/* ===== درايف من السكربت (v159): قائمة المجلدات والملفات، نزول، ورفع ===== */
const DRV_MAX = 8 * 1024 * 1024;
function drvState() {
  if (!ui.drv) ui.drv = { stack: [], items: null, busy: false, msg: '' };
  return ui.drv;
}
async function drvCall(action, extra) {
  const u = syncUrlGet();
  if (!u) return { ok: false, msg: 'الرابط مش متسجل — افتح «النسخ والمزامنة» الأول' };
  if (!syncKeyGet()) return { ok: false, msg: 'مفيش مفتاح — ولّده من «النسخ والمزامنة»' };
  const body = Object.assign({ action: action, key: syncKeyGet(), device: ((syncPayload() || {}).device || {}).id || '' }, extra || {});
  const r = await netPost(u, JSON.stringify(body), 45000);
  let j = null;
  try { j = JSON.parse(r.txt); } catch (e) {}
  if (!r.ok) return { ok: false, msg: (r.err ? netErrText(r) : ((j && j.error) ? String(j.error) : 'السيرفر رد ' + r.status)) };
  if (j && j.ok) return { ok: true, data: j };
  return { ok: false, msg: (j && j.error) ? String(j.error) : ('رد غير متوقع: ' + String(r.txt || '').slice(0, 120)) };
}
async function drvLoad() {
  const st = drvState();
  if (st.busy) return;
  st.busy = true;
  st.msg = 'بجيب الملفات…';
  if (ui.drivePage) render();
  const cur = st.stack.length ? st.stack[st.stack.length - 1] : null;
  const r = await drvCall('driveList', cur ? { folderId: cur.id } : {});
  st.busy = false;
  if (!r.ok) { st.msg = r.msg || 'فشل'; }
  else { st.items = r.data.items || []; st.msg = st.items.length ? (st.items.length + ' عنصر') : 'المجلد فاضي'; }
  if (ui.drivePage) render();
}
async function drvDownload(id, name) {
  const st = drvState();
  st.msg = 'بنزّل ' + name + '…';
  if (ui.drivePage) render();
  const r = await drvCall('driveGet', { fileId: id });
  if (!r.ok) { st.msg = r.msg || 'فشل النزول'; if (ui.drivePage) render(); return; }
  try {
    const bin = atob(String(r.data.data || ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: r.data.mime || 'application/octet-stream' });
    const nm = r.data.name || name;
    if (hasNativeOut()) {
      await nativeOut('save', nm, r.data.mime || 'application/octet-stream', blob);
      st.msg = 'نزل على الموبايل: ' + nm;
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = nm;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 2000);
      st.msg = 'بينزل في مجلد التنزيلات: ' + nm;
    }
  } catch (e) { st.msg = 'مقدرتش أجهّز الملف: ' + String((e && e.message) || e); }
  if (ui.drivePage) render();
}
async function drvUploadFiles(list) {
  const st = drvState();
  const cur = st.stack.length ? st.stack[st.stack.length - 1] : null;
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    st.msg = 'برفع ' + f.name + ' (' + (i + 1) + '/' + list.length + ')…';
    if (ui.drivePage) render();
    if (f.size > DRV_MAX) { st.msg = f.name + ' كبير على الرفع من هنا (أقصى ٨ ميجا)'; if (ui.drivePage) render(); continue; }
    let b64 = '';
    try { b64 = await blobToB64(f); } catch (e) { st.msg = 'مقدرتش أقرا ' + f.name; if (ui.drivePage) render(); continue; }
    const r = await drvCall('drivePut', { name: f.name, mime: f.type || 'application/octet-stream', data: b64, folderId: cur ? cur.id : '' });
    st.msg = r.ok ? ('اترفع: ' + ((r.data && r.data.name) || f.name)) : ('فشل الرفع: ' + (r.msg || ''));
    if (ui.drivePage) render();
  }
  const lastMsg = st.msg;
  await drvLoad();
  st.msg = lastMsg;
  if (ui.drivePage) render();
}
/* v235: تمييز الأجهزة — كل جهاز بياخد هوية ثابتة وبيسيب بصمة صغيرة في فولدر النسخة */
function deviceInfo() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem('matloub.device') || 'null'); } catch (e) { d = null; }
  if (!d || !d.id) {
    const ua = navigator.userAgent || '';
    const plat = /Android/i.test(ua) ? 'أندرويد' : /iPhone|iPad/i.test(ua) ? 'آيفون' : /Windows/i.test(ua) ? 'ويندوز' : /Mac/i.test(ua) ? 'ماك' : 'جهاز';
    const br = /Chrome/i.test(ua) ? 'كروم' : /Safari/i.test(ua) ? 'سفاري' : /Firefox/i.test(ua) ? 'فايرفوكس' : 'متصفح';
    d = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), label: plat + ' · ' + br, at: 0 };
    try { localStorage.setItem('matloub.device', JSON.stringify(d)); } catch (e) {}
  }
  return d;
}
function deviceStampSave(at) {
  const d = deviceInfo();
  d.at = at || Date.now();
  try { localStorage.setItem('matloub.device', JSON.stringify(d)); } catch (e) {}
}
function driveDeviceRowHtml() {
  const d = deviceInfo();
  const when = d.at ? (fmtDay(new Date(d.at)) + ' · ' + ampm(new Date(d.at))) : 'لسه مرفعتش من هنا';
  return '<div class="set-card"><div class="set-row"><div><div class="label">الجهاز ده: ' + esc(d.label) + '</div>'
    + '<div class="sub">آخر رفع من هنا: ' + when + '</div></div></div></div>';
}
const DRIVE_MODES = [['auto', 'فوري'], ['15', 'كل ١٥ دقيقة'], ['60', 'كل ساعة'], ['manual', 'يدوي']];
function driveModeLabel(m) {
  for (let i = 0; i < DRIVE_MODES.length; i++) if (DRIVE_MODES[i][0] === m) return DRIVE_MODES[i][1];
  return 'فوري';
}
function driveModeBlockHtml() {
  const m = driveMode();
  const when = m === 'auto' ? 'بعد ١٥ ثانية من أي تغيير' : m === '60' ? 'كل ساعة' : m === '15' ? 'كل ١٥ دقيقة' : 'يدوي — انت اللي تبدأ النسخ';
  return '<div class="set-card"><div class="set-row"><div><div class="label">إمتى ينسخ لوحده</div><div class="sub">' + when + '</div></div>'
    + '<button type="button" class="mini txt" data-act="drive-mode-cycle">' + driveModeLabel(m) + '</button></div></div>';
}
function drivePageHtml() {
  const st = drvState();
  const u = syncUrlGet();
  if (!u || !syncKeyGet()) {
    return driveDeviceRowHtml() + driveModeBlockHtml() + '<div class="set-card"><div class="set-row"><div><div class="label">درايف من السكربت</div><div class="sub">'
      + (u ? 'المفتاح مش متولد لسه' : 'رابط النسخ مش متسجل') + ' — ظبّط الاتنين من «النسخ والمزامنة» وبعدها الصفحة دي هتشتغل.</div></div></div></div>'
      + '<div class="set-actions"><button type="button" class="btn primary" data-act="sync-open">افتح النسخ والمزامنة</button></div>';
  }
  const cur = st.stack.length ? st.stack[st.stack.length - 1] : null;
  const items = st.items;
  let list = '';
  if (!items) list = '<div class="m-sub">' + esc(st.busy ? (st.msg || 'بجيب الملفات…') : '') + '</div>';
  else {
    const folders = items.filter(function (x) { return x.isFolder; });
    const files = items.filter(function (x) { return !x.isFolder; });
    list = folders.map(function (f) {
      return '<button type="button" class="st-row drv-folder" data-act="drv-open" data-id="' + esc(f.id) + '" data-name="' + esc(f.name) + '">'
        + '<div class="st-row-main"><b dir="auto">' + esc(f.name) + '</b><small>مجلد</small></div>'
        + '<span class="sp-arrow">&#8249;</span></button>';
    }).join('') + files.map(function (f) {
      const sz = f.size ? fmtBytes(Number(f.size)) : '';
      const dt = f.modified ? fmtDay(new Date(f.modified)) : '';
      return '<div class="st-row"><div class="st-row-main"><b dir="auto">' + esc(f.name) + '</b><small>' + esc([sz, dt].filter(Boolean).join(' · ')) + '</small></div>'
        + '<button type="button" class="mini txt" data-act="drv-dl" data-id="' + esc(f.id) + '" data-name="' + esc(f.name) + '">نزّل</button></div>';
    }).join('') + (items.length ? '' : '<div class="m-sub">مفيش حاجة هنا.</div>');
  }
  return driveDeviceRowHtml() + driveModeBlockHtml() + '<div class="set-card">'
    + '<div class="set-row"><div><div class="label">' + esc(cur ? cur.name : 'درايفي') + '</div><div class="sub">' + (cur ? 'جوه مجلد' : 'جوه درايفك') + '</div></div>'
    + (cur ? '<button type="button" class="mini txt" data-act="drv-up">للفوق</button>' : '') + '</div>'
    + '</div>'
    + '<div class="set-actions">'
    + '<button type="button" class="btn small primary" data-act="drv-pick">ارفع ملف من الموبايل</button>'
    + '<button type="button" class="btn small ghost" data-act="drv-refresh">حدّث</button>'
    + '</div>'
    + '<input type="file" id="drvFile" multiple hidden>'
    + '<div class="m-sub" id="drvMsg">' + esc(st.msg || '') + '</div>'
    + '<div class="set-card">' + list + '</div>';
}
/* v206: صف الحساب الشخصي منفصل عن حساب الجامعة (تيمز) */
const ME_EMAIL_DEFAULT = 'abdullahmotasr@gmail.com';
function meEmail() {
  const meta = (store && store.meta) || {};
  const v = String(meta.meEmail || '').trim();
  return v || ME_EMAIL_DEFAULT;
}
/* v470: رأس صفحة الحساب — صورة/حرف أول + الاسم + الإيميل + حالة الربط */
function meProfile() {
  try { return JSON.parse(localStorage.getItem('matloub.me') || '{}') || {}; } catch (e) { return {}; }
}
function meProfileSave(p) {
  try { localStorage.setItem('matloub.me', JSON.stringify(Object.assign({}, meProfile(), p || {}, { at: Date.now() }))); } catch (e) {}
}
/* بنجيب الاسم والصورة من جوجل بنفس التوكن — مرة واحدة وبنتخزن */
function fetchGoogleProfile() {
  const tok = (typeof driveTokenLive === 'function') ? driveTokenLive() : '';
  if (!tok) return Promise.resolve(false);
  return fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + tok } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (p) {
      if (!p) return false;
      meProfileSave({ name: p.name || '', email: p.email || '', picture: p.picture || '' });
      return true;
    })
    .catch(function () { return false; });
}
function accountHeroHtml() {
  const em = (typeof meEmail === 'function' ? meEmail() : '') || '';
  const drv = (typeof driveCfg === 'function' ? driveCfg() : {}) || {};
  const live = (typeof driveTokenLive === 'function') ? driveTokenLive() : '';
  const fb = (window.FBSync && window.FBSync.state) ? window.FBSync.state() : {};
  const prof = meProfile();
  const local = String(em).split('@')[0] || '';
  const name = prof.name || (local ? local.replace(/[._-]+/g, ' ').trim() : T('حسابك', 'Your account'));
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  const photo = prof.picture || '';
  const chip = function (txt, on) {
    return '<span class="ac-chip' + (on ? ' is-on' : '') + '">' + esc(txt) + '</span>';
  };
  return '<div class="ac-hero">'
    + (photo
        ? '<div class="ac-ava ac-ava-img"><img src="' + esc(photo) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove(\'ac-ava-img\');this.remove()"></div>'
        : '<div class="ac-ava">' + esc(initial) + '</div>')
    + '<div class="ac-id"><b dir="auto">' + esc(name) + '</b>'
    + '<small dir="ltr">' + esc(em || T('مفيش إيميل محفوظ', 'No email saved')) + '</small></div>'
    + '<div class="ac-chips">'
    + chip(T('جوجل', 'Google'), !!live)
    + chip(T('فايربيز', 'Firebase'), !!fb.uid)
    + '</div>'
    + '</div>';
}

/* ===== v526: صفحة الحساب — تسجيل الخروج الآمن =====
   الخروج مابيمسحش حاجة قبل ما يتأكد إن كل حاجة (مهام، شجرة، ملاحظات، صور، تقدّم، درجات، جدول)
   موجودة على حسابه. لو الرفع ناقص، بيمتنع ويقول السبب. */
function countNotesLocal() {
  let n = 0;
  try {
    const rev = reviewState();
    Object.keys(rev.noteMap || {}).forEach(function (k) { n += (rev.noteMap[k] || []).length; });
    (rev.subjects || []).forEach(function (s2) { n += (s2.notes || []).length; });
  } catch (e) {}
  return n;
}
function countNotesInDoc(r) {
  let n = 0;
  try {
    (r.subjects || []).forEach(function (s2) {
      n += (s2.notes || []).length;
      (s2.chapters || []).forEach(function (c) {
        n += (c.notes || []).length;
        (c.items || []).forEach(function (it) { n += (it.notes || []).length; });
      });
    });
  } catch (e) {}
  return n;
}
async function remoteHasEverything() {
  const t = await privateRead('tasks');
  const r = await privateRead('review');
  const ttR = await privateRead('timetable');
  const grR = await privateRead('grades');
  const ttLocal = !!(TT_GRID && Object.keys(TT_GRID || {}).length);
  const ttRemote = !!(ttR && ttR.grid && Object.keys(ttR.grid || {}).length);
  const grLocal = !!(store && store.grades && Object.keys(store.grades || {}).length);
  const grRemote = !!(grR && Object.keys(grR || {}).length);
  if (ttLocal && !ttRemote) return { ok: false, why: 'timetable' };
  if (grLocal && !grRemote) return { ok: false, why: 'grades' };
  const imgs = allImageKeys().length;
  const localItems = (state.items || []).length;
  const localSubs = (reviewState().subjects || []).length;
  const remoteItems = (t && Array.isArray(t.items)) ? t.items.length : -1;
  const remoteSubs = (r && Array.isArray(r.subjects)) ? r.subjects.length : -1;
  const remoteNotes = countNotesInDoc(r || {});
  const localNotes = countNotesLocal();
  return {
    ok: remoteItems >= localItems && remoteSubs >= localSubs && remoteNotes >= localNotes,
    local: { items: localItems, subjects: localSubs, notes: localNotes, images: imgs },
    remote: { items: remoteItems, subjects: remoteSubs, notes: remoteNotes }
  };
}
/* v548: شاشة «بيتم مسح البيانات» — بدل ما التطبيق يهنج شوية ويقفل */
function wipeScreen(txt) {
  try {
    let o = document.getElementById('wipeScreen');
    if (!o) {
      o = document.createElement('div');
      o.id = 'wipeScreen';
      o.className = 'wipe-screen';
      o.innerHTML = '<div class="ws-box"><span class="ws-spin" aria-hidden="true"></span><span id="wipeTxt"></span></div>';
      document.body.appendChild(o);
    }
    const t = document.getElementById('wipeTxt');
    if (t) t.textContent = txt || 'بيتم مسح البيانات…';
    o.classList.add('is-on');
  } catch (e) {}
}

async function clearLocalPersonal() {
  /* v548: المسح بقى كامل — كل قاعدة البيانات وكل مفاتيح التطبيق والكاش.
     المشكلة اللي كانت: matloub.v2 و matloub.v1 (نسخة كاملة من المهام والمراجعة)
     كانوا بيفضلوا على الجهاز، والتطبيق كان بيرجع يقرا منهم أول ما يفتح. */
  try { if (db) { try { db.close(); } catch (eC) {} } } catch (e0) {}
  db = null;
  try {
    const names = [];
    try {
      const list = await indexedDB.databases();
      (list || []).forEach(function (d) { if (d && d.name) names.push(d.name); });
    } catch (eL) {}
    ['matloub', 'matloub-sw', 'matloub-files', 'matloub-books', 'matloub-img', 'matloub-data'].forEach(function (n) {
      if (names.indexOf(n) < 0) names.push(n);
    });
    for (let i = 0; i < names.length; i++) {
      await new Promise(function (res) {
        let done = false;
        const fin = function () { if (!done) { done = true; res(1); } };
        try {
          const rq = indexedDB.deleteDatabase(names[i]);
          rq.onsuccess = fin; rq.onerror = fin; rq.onblocked = fin;
          setTimeout(fin, 1500);
        } catch (eD) { fin(); }
      });
    }
  } catch (e1) {}
  try {
    Object.keys(localStorage).forEach(function (k) {
      if (k === KEY_THEME) return;
      if (k.indexOf('matloub.') === 0 || k.indexOf('mataloub-') === 0) {
        try { localStorage.removeItem(k); } catch (eR) {}
      }
    });
  } catch (e2) {}
  try {
    if (window.caches && caches.keys) {
      const ks = await caches.keys();
      for (let i = 0; i < ks.length; i++) { try { await caches.delete(ks[i]); } catch (eK) {} }
    }
  } catch (e3) {}
  try { localStorage.setItem(WIPE_KEY, String(Date.now())); } catch (e4) {}
  try { store = null; } catch (e5) {}
  try { state.items = []; } catch (e6) {}
}
async function accountSignOut(mode) {
  const erase = mode !== 'keep';
  /* v529: تسجيل الخروج بقى بيتسجل — بداية ومحاولة ونهاية */
  try { if (window.FBLog) FBLog.ev('signout_start', { scr: (ui && ui.tab) || '', mode: erase ? 'erase' : 'keep' }); } catch (eS0) {}
  ui.confirmSignOut = false;
  try { render(); } catch (e0) {}
  if (erase) wipeScreen('بنجهّز نسختك على حسابك…');
  snack('بأتأكد إن كل حاجة اتحفظت على حسابك…', null);
  try { privatePushAll(); } catch (e1) {}
  try { await privatePushNow(); } catch (e2) {}
  try { await pushImages(); } catch (e3) {}
  /* لو هيمسح نسخة الجهاز لازم نتأكد إن حسابه فيه كل حاجة الأول.
     لو هيسيبها، مفيش خطر إن حاجة تضيع منه على الجهاز. */
  const chk = erase ? await remoteHasEverything() : { ok: true };
  if (!chk.ok) {
    try { if (window.FBLog) { FBLog.ev('signout_blocked', { name: (chk.why || chk.reason || '') + '' }); FBLog.flush(); } } catch (eS1) {}
    try { render(); } catch (e4) {}
    try { const wo = document.getElementById('wipeScreen'); if (wo) wo.classList.remove('is-on'); } catch (eW1) {}
    snack('مش هسجّل خروج قبل ما أتأكد إن كل حاجة على حسابك — جرّب تاني بعد شوية', null);
    return;
  }
  try { driveSaveCfg({ token: '', exp: 0, at: 0 }); } catch (e5) {}
  try { localStorage.removeItem('matloub.fb'); } catch (e6) {}
  try { if (window.FBLog) { FBLog.ev('signout_ok', { scr: (ui && ui.tab) || '' }); await FBLog.flush(); } } catch (eS2) {}
  try { if (window.FBSync && window.FBSync.googleForget) window.FBSync.googleForget(); } catch (eG) {}
  try { if (window.FBSync && window.FBSync.reset) window.FBSync.reset(); } catch (e7) {}
  if (erase) {
    wipeScreen('بيتم مسح البيانات…');
    await clearLocalPersonal();
    wipeScreen('اتمسح — بيفتح من جديد…');
    snack('اتفصل، والبيانات المحلية اتمسحت — كل حاجة محفوظة على حسابك', null);
  } else {
    /* v537: البيانات تفضل على الجهاز، والمزامنة تتوقف لحد ما يسجّل دخول تاني */
    try { savePrefs({ localOnly: true }, { quiet: true }); } catch (eLK) {}
    snack('اتفصل — بياناتك فضلت على الجهاز ومش بترفع لحد ما تسجّل دخول تاني', null);
  }
  setTimeout(function () { try { location.reload(); } catch (e8) {} }, 600);
}

function signOutRowHtml() {
  const live = (typeof driveTokenLive === 'function') ? driveTokenLive() : '';
  const fb = (window.FBSync && window.FBSync.state) ? window.FBSync.state() : {};
  if (!live && !fb.uid) return '';
  return '<div class="set-card"><div class="set-row"><div><div class="label">' + T('فصل الحساب من الجهاز', 'Sign out on this device') + '</div>'
    + '<div class="sub">' + T('تقدر تمسح نسخة الجهاز أو تسيبها — هنسألك الأول.', 'You can erase this device or keep it — we ask first.') + '</div></div>'
    + (ui.confirmSignOut
      ? '<button type="button" class="btn small danger" data-act="signout-now">' + T('متأكد؟ افصل', 'Sure? Sign out') + '</button>'
      : '<button type="button" class="btn small ghost" data-act="signout-ask">' + T('افصل', 'Sign out') + '</button>')
    + '</div></div>';
}
function accountSectionHtml() {
  const me = meEmail();
  const on = signinConnected();
  const cnt = { items: (state.items || []).length, subs: (reviewState().subjects || []).length, notes: countNotesLocal(), imgs: allImageKeys().length };
  const head = '<div class="acc-head' + (on ? ' is-on' : '') + '">'
    + '<span class="acc-dot" aria-hidden="true"></span>'
    + '<div class="acc-txt"><b>' + (on ? T('متصل بحسابك', 'Signed in') : T('مش مسجل دخول', 'Not signed in')) + '</b>'
    + '<small dir="ltr">' + esc(me || '') + '</small></div>'
    + '</div>';
  const stateLine = on
    ? T('بياناتك بتتحفظ على حسابك وبتنزل على أي جهاز تسجل منه.', 'Your data is saved to your account and comes back on any device you sign in from.')
    : T('بياناتك على الجهاز ده بس. سجّل دخول عشان تتحفظ على حسابك ومتضيعش لو غيّرت التليفون.', 'Your data is on this device only. Sign in to keep it on your account.');
  return '<div class="section-label">' + T('الحساب', 'Account') + '</div>'
    + '<div class="set-card acc-card">'
    + head
    + '<div class="set-row"><div class="sub">' + esc(stateLine) + '</div></div>'
    + '<div class="acc-stats">'
    + '<span><b>' + cnt.items + '</b>' + T('مهمة', 'tasks') + '</span>'
    + '<span><b>' + cnt.subs + '</b>' + T('مادة', 'subjects') + '</span>'
    + '<span><b>' + cnt.notes + '</b>' + T('ملاحظة', 'notes') + '</span>'
    + '<span><b>' + cnt.imgs + '</b>' + T('صورة', 'images') + '</span>'
    + '</div>'
    + (on
      ? '<div class="set-actions"><button type="button" class="btn small primary" data-act="acc-sync-now">' + T('حدّث على حسابي دلوقتي', 'Save to my account now') + '</button>'
        + '<button type="button" class="btn small ghost" data-act="signout-ask">' + T('تسجيل الخروج', 'Sign out') + '</button></div>'
      : '<div class="set-actions"><button type="button" class="btn small primary" data-act="signin-go">' + T('اربط جوجل', 'Sign in with Google') + '</button></div>')
    + '<div class="set-row"><div style="flex:1;min-width:0"><div class="label">' + T('إيميلك', 'Your email') + '</div>'
    + '<div class="sub" dir="ltr" style="text-align:start;word-break:break-all">' + esc(me || T('مش محفوظ', 'Not saved')) + '</div></div></div>'
    + '<div class="st-filter"><input type="email" id="meEmail" dir="ltr" value="' + esc(me) + '" placeholder="name@gmail.com" autocomplete="off"></div>'
    + '<div class="set-actions"><button type="button" class="btn small ghost" data-act="me-save">' + T('احفظ الإيميل', 'Save the email') + '</button></div>'
    + '</div>';
}
function msSectionHtml() {
  const meta = (store && store.meta) || {};
  const em = meta.msAccount || '';
  return '<div class="section-label">الحساب الجامعي</div>'
    + '<div class="set-card">'
    + '<div class="set-row"><div><div class="label">' + T('إيميل الجامعة (تيمز)', 'University email (Teams)') + '</div><div class="sub" dir="ltr" style="text-align:start;word-break:break-all">' + (em ? esc(em) : T('مش محفوظ', 'Not saved')) + '</div></div>'
    + (em ? '<button type="button" class="mini txt" data-act="ms-switch">بدّل</button>' : '') + '</div>'
    + '<div class="st-filter"><input type="email" id="msEmail" dir="ltr" placeholder="' + (em ? '' : 'name@university.edu.eg') + '" value="' + esc(em) + '" autocomplete="off"></div>'
    + '<div class="set-actions"><button type="button" class="btn small primary" data-act="ms-save">احفظ الحساب</button>'
    + '<button type="button" class="btn small ghost" data-act="ms-login">افتح تسجيل الدخول</button></div>'
    + '<div class="set-row"><div class="sub">تسجيل الدخول بيحصل عند مايكروسوفت في المتصفح، والتطبيق مابيشوفش باسوردك. ربط الجلسة جوه التطبيق محتاج تسجيل تطبيق في Azure من حساب الجامعة، وده الخطوة الجاية.</div></div>'
    + '</div>';
}
/* نسخة التطبيق اللي متثبتة على الموبايل — بتيجي من الجسر جوه الأندرويد */
function apkVersion() {
  try {
    if (window.Mataloub && window.Mataloub.appVersion) return String(window.Mataloub.appVersion() || '');
  } catch (e) {}
  return '';
}
function apkVersionLine() {
  const inst = apkVersion();
  if (isAndroidApp()) {
    if (!inst) return 'التطبيق اللي متثبت مش بيقول نسخته — نزّل النسخة الجديدة من تحت';
    return inst === APK_VERSION ? inst + ' · أحدث نسخة' : inst + ' · في أحدث: ' + APK_VERSION;
  }
  if (isStandalone()) return 'مفتوح من الشاشة الرئيسية — أحدث نسخة للتطبيق: ' + APK_VERSION;
  return 'إنت فاتح في المتصفح — أحدث نسخة للتطبيق: ' + APK_VERSION;
}
function lastOutText(meta) {
  const o = meta && meta.lastOut;
  if (!o || !o.t) return 'لسه مفيش حاجة اتحفظت من التطبيق';
  const kind = o.k === 'gallery' ? 'معرض' : (o.k === 'share' ? 'مشاركة' : 'تنزيل');
  const kb = o.s ? (Math.round(o.s / 102.4) / 10) + ' كيلو' : 'بدون حجم';
  let when = '';
  try { when = new Date(o.t).toLocaleString('ar-EG'); } catch (e) { when = String(o.t); }
  return kind + ' · ' + (o.n || '') + ' · ' + kb + ' · ' + when + (o.x ? ' · ' + o.x : '');
}
/* v473: سطر حالة المزامنة — بيقول الهوية وآخر كتابة وآخر خطأ من غير ما نفتح الكونسول */
/* v505: رسالة الخطأ اللي بتظهر له لازم تكون بالمصري — مش نص الخدمة الإنجليزي.
   ولو جوجل قافلة المشروع نفسه، بنقولها بصراحة ونطمّنه إن بياناته على الجهاز. */
function syncErrText(err) {
  const s = String(err || '');
  if (/Permission denied on the service|ACCESS_DENIED|PERMISSION_DENIED|disabled the use of APIs/i.test(s)) {
    return 'جوجل قافلة مشروع المزامنة — بياناتك على جهازك زي ما هي، والمزامنة هترجع لوحدها لما المشروع يترجع';
  }
  if (/INVALID_REFRESH_TOKEN|TOKEN_EXPIRED|USER_DISABLED/i.test(s)) return 'جلسة المزامنة القديمة بطلت — بيعمل جلسة جديدة';
  if (/fb-net|Failed to fetch|NetworkError|Load failed/i.test(s)) return 'النت قطع — هيعيد المحاولة لوحده';
  return s;
}
function syncStatusRow() {
  /* v496: صفوف بدل سطر واحد طويل — الحساب، آخر كتابة، والحالة كل واحدة لوحدها */
  const st = (window.FBSync && window.FBSync.state) ? window.FBSync.state() : {};
  const uid = String(st.uid || '');
  const at = Number(st.at || 0);
  const err = String(st.err || '');
  const errAt = Number(st.errAt || 0);
  const fresh = err && errAt > at;
  const rows = [];
  rows.push('<div class="ab-row"><span class="ab-k">الحساب</span><b class="ab-v">' + (uid ? esc(uid.slice(0, 8)) + '…' : 'لسه مفيش') + '</b></div>');
  rows.push('<div class="ab-row"><span class="ab-k">آخر كتابة</span><b class="ab-v">' + (at ? ampm(new Date(at)) : '—') + '</b></div>');
  rows.push('<div class="ab-row"><span class="ab-k">الحالة</span><b class="ab-v"' + (fresh ? ' style="color:var(--danger)"' : '') + '>'
    + (fresh ? 'آخر محاولة فشلت' + (errAt ? ' ' + ampm(new Date(errAt)) : '') + ': ' + esc(syncErrText(err)) : (uid ? 'متزامن' : 'مش متزامن')) + '</b></div>');
  return rows.join('');
}

function apkRowText() {
  const line = String(apkVersionLine() || '');
  if (/متصفح|browser/i.test(line)) return '1.36 · بتفتح من المتصفح';
  return line;
}
function apkShortLine() {
  /* v496: الشريحة بتاعة نسخة التطبيق بتاخد الرقم بس، مش الجملة كلها */
  const line = String(apkVersionLine() || '');
  const m = /(\d+\.\d+)/.exec(line);
  if (m) return m[1];
  if (/متصفح|browser/i.test(line)) return 'متصفح';
  return line.slice(0, 12);
}
function aboutPageHtml() {
  /* v496: صفحة الإصدار اتعاد بناؤها — هيراركي واضح، كروت، ومفيش زرار أحمر كبير ولا صناديق متراكبة */
  const meta = (store && store.meta) || {};
  const u = updState();
  const st = (window.FBSync && window.FBSync.state) ? window.FBSync.state() : {};
  const syncOk = !!st.uid && !(Number(st.errAt || 0) > Number(st.at || 0));
  const row = function (label, value, id) {
    return '<div class="ab-row"><span class="ab-k">' + esc(label) + '</span>'
      + '<b class="ab-v"' + (id ? ' id="' + id + '"' : '') + '>' + esc(value) + '</b></div>';
  };
  return ''
    + '<div class="ab-hero">'
    + '<div class="ab-hero-t">متلوب</div>'
    + '<div class="ab-hero-s">التطبيق اللي بتذاكر منه</div>'
    + '<div class="ab-ver">'
    + '<span class="ab-vchip">الويب ' + esc(BUILD) + '</span>'
    + (apkVersionLine() ? '<span class="ab-vchip">التطبيق ' + esc(apkShortLine()) + '</span>' : '')
    + '<span class="ab-vchip' + (syncOk ? ' is-ok' : '') + '">' + (st.uid ? (syncOk ? 'متزامن' : 'فيه مشكلة') : 'مش متزامن') + '</span>'
    + '</div>'
    + '</div>'

    + '<div class="ab-card">'
    + '<div class="ab-h">التحديث</div>'
    + row('آخر فحص', updateSubText(), 'updSub')
    + row('نسخة التطبيق (APK)', apkRowText())
    + '<div class="ab-acts">'
    + (u.avail
      ? '<button type="button" class="ab-btn is-main" data-act="update-apply">حدّث لـ ' + esc(u.avail) + '</button>'
      : '<button type="button" class="ab-btn" data-act="update-check">' + (u.busy ? 'بيفحص…' : 'افحص التحديث') + '</button>')
    + (u.avail ? '<button type="button" class="ab-btn" data-act="update-check">' + (u.busy ? 'بيفحص…' : 'افحص تاني') + '</button>' : '')
    + '<button type="button" class="ab-btn" data-act="apk-download">نزّل التطبيق (APK)</button>'
    + '</div>'
    + '</div>'

    + '<div class="ab-card">'
    + '<div class="ab-h">المزامنة</div>'
    + syncStatusRow()
    + '</div>'

    + '<div class="ab-card">'
    + '<div class="ab-h">البيانات</div>'
    + row('آخر سحب للقائمة', lastPullRowText())
    + (dataEditText() ? row('آخر تعديل في الملف', dataEditText()) : '')
    + row('آخر حفظ من التطبيق', lastOutText(meta))
    + '</div>'

    + installSettingsHtml()
    + relAnswersHtml()
    + '<div class="ab-note">التطبيق بيتثبت من ملف APK على الأندرويد. لو نزّلته من المتصفح، افتح الملف ووافق على التثبيت — ملفاتك ونسختك بتفضل زي ما هي.</div>';
}
/* v347: زرار تثبيت حقيقي في الإعدادات — اللي قفل سطر التثبيت يلاقي طريقة من غير ما يدور */
function installSettingsHtml() {
  if (isAndroidApp() || isStandalone()) {
    return '<div class="set-card"><div class="set-row"><div><div class="label">التطبيق على الشاشة الرئيسية</div>'
      + '<div class="sub">التطبيق متثبت بالفعل — بتفتحه من الأيقونة زي أي تطبيق تاني</div></div></div></div>';
  }
  return '<div class="ab-card"><div class="ab-h">التثبيت</div><div class="ab-acts">'
    + '<button type="button" class="ab-btn is-main" data-act="install">ثبّت التطبيق على الشاشة الرئيسية</button></div></div>';
}

function paintAboutPage() {
  const b = document.getElementById('aboutScroll');
  if (!b || !ui.aboutPage) return;
  const k = b.scrollTop;
  b.innerHTML = aboutPageHtml();
  trDom(b);
  if (k) b.scrollTop = k;
}
function viewSettings() {
  const seg = function (options, current, act) {
    return '<div class="seg">' + options.map(function (o) {
      return '<button type="button" data-act="' + act + '" data-val="' + o.id + '" class="' + (String(current) === String(o.id) ? 'is-on' : '') + '">' + o.label + '</button>';
    }).join('') + '</div>';
  };
  const meta = (store && store.meta) || {};
  const lastBackup = meta.lastBackup
    ? fmtDay(new Date(meta.lastBackup)) + ' · ' + ampm(new Date(meta.lastBackup))
    : 'لسه معملتش نسخة';
  const safety = safetyInfo && safetyInfo.savedAt
    ? fmtDay(new Date(safetyInfo.savedAt)) + ' · ' + ampm(new Date(safetyInfo.savedAt))
    : null;
  const standalone = isStandalone();
  const perm = notifSupport();
  const np = notifPrefs();
  const kindChip = function (k, label) {
    return '<button type="button" class="chip' + (np.kinds[k] ? ' is-on' : '') + '" data-act="notif-kind" data-kind="' + k + '">' + label + '</button>';
  };
  const permText = isAndroidApp()
    ? 'التنبيهات بتطلع من التطبيق نفسه'
    : perm === 'granted' ? 'شغالة على الجهاز ده' : perm === 'denied' ? 'مقفولة من إعدادات المتصفح' : perm === 'unsupported' ? 'المتصفح ده مش بيدعمها' : 'لسه متفعّلتش';
  const appCard = isAndroidApp()
    ? '<div class="section-label">التطبيق</div><div class="set-card"><div class="set-row"><div><div class="label">تطبيق أندرويد</div><div class="sub">متثبت على الموبايل وبيتحدث لوحده</div></div></div></div>'
    : '';
  return `
    ${appCard}
${isAndroidApp() ? '' : `    <div class="section-label">التطبيق</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">${standalone ? 'متثبت على الشاشة' : 'ثبّت التطبيق'}</div><div class="sub">${standalone ? 'بتفتحه من الأيقونة، وبيشتغل من غير نت' : 'أيقونة على الشاشة الرئيسية'}</div></div>
        ${standalone ? '' : (deferredPrompt ? '<button type="button" class="btn small primary" data-act="install">ثبّت</button>' : '')}
      </div>
      ${standalone ? '' : '<div class="set-actions"><div class="sub">افتح اللينك في كروم مش المتصفح اللي جوه واتساب، وبعدين من القائمة اختار «إضافة إلى الشاشة الرئيسية».</div></div>'}
    </div>

`}
    <div class="section-label">بياناتي الشخصية</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">${driveTokenLive() ? 'مربوطة بجوجل درايف' : 'مش مربوطة بجوجل درايف'}</div><div class="sub">${esc(lastUpdateText())} · ${driveTokenLive() ? 'بتتحدّث من الملف الخاص في درايفك' : 'بياناتك على الجهاز بس لحد ما تربط'}</div></div>
        ${driveTokenLive() ? '' : '<button type="button" class="btn small primary" data-act="drive-connect">اربط</button>'}
      </div>
    </div>

    <div class="section-label">النسخ والمزامنة</div>
    <div class="set-card">
      <div class="set-row tap-row" data-act="sync-open">
        <div><div class="label">النسخ على جوجل درايف</div><div class="sub">${esc(syncLastLine())}</div></div>
        <span class="row-chev">‹</span>
      </div>
      <div class="set-row">
        <div><div class="label">حالة الرفع</div><div class="sub">كل ملاحظة وصورة: اترفعت ولا لسه</div></div>
        <button type="button" class="mini txt" data-act="sync-what">شوف</button>
      </div>
    </div>

    <div class="section-label">التنبيهات</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">تنبيهات من التطبيق</div><div class="sub">${permText}</div></div>
        <button type="button" class="sw${perm === 'granted' ? ' is-on' : ''}" data-act="notif-enable" role="switch" aria-checked="${perm === 'granted' ? 'true' : 'false'}" aria-label="تنبيهات من التطبيق"><i></i></button>
      </div>
      <div class="set-row times">
        <label class="field inline"><span>تنبيه قبل اليوم</span><input type="time" data-notif="eve" readonly value="${esc(np.eve)}"></label>
        <label class="field inline"><span>تنبيه يوم التسليم</span><input type="time" data-notif="day" readonly value="${esc(np.day)}"></label>
      </div>
      <div class="set-row"><div class="label">إيه اللي ينبهك</div></div>
      <div class="set-actions"><div class="chips" style="margin:0">
        ${kindChip('event', 'مواعيد')}${kindChip('submit', 'تسليمات')}${kindChip('exam', 'امتحانات')}${kindChip('review', 'مراجعة')}
      </div></div>
      <div class="set-row">
        <div><div class="label">تنبيه مراجعة يومي</div><div class="sub" id="dailySub">${np.daily.on ? 'شغال الساعة ' + esc(np.daily.at) : 'مقفول'}</div></div>
        <button type="button" class="sw${np.daily.on ? ' is-on' : ''}" data-act="notif-daily" role="switch" aria-checked="${np.daily.on ? 'true' : 'false'}" aria-label="تنبيه مراجعة يومي"><i></i></button>
      </div>
      <div class="set-row" id="dailyAtRow" ${np.daily.on ? '' : 'hidden'}><label class="field inline"><span>وقت المراجعة</span><input type="time" data-notif="daily-at" readonly value="${esc(np.daily.at)}"></label></div>
      <div class="set-row">
        <div><div class="label">ساعات الهدوء</div><div class="sub" id="quietSub">${np.quiet.on ? 'مفيش تنبيه من ' + esc(np.quiet.from) + ' لـ ' + esc(np.quiet.to) : 'مقفولة'}</div></div>
        <button type="button" class="sw${np.quiet.on ? ' is-on' : ''}" data-act="notif-quiet" role="switch" aria-checked="${np.quiet.on ? 'true' : 'false'}" aria-label="ساعات الهدوء"><i></i></button>
      </div>
      <div class="set-row" id="quietRow" ${np.quiet.on ? '' : 'hidden'}><label class="field inline"><span>من</span><input type="time" data-notif="quiet-from" readonly value="${esc(np.quiet.from)}"><span>لـ</span><input type="time" data-notif="quiet-to" readonly value="${esc(np.quiet.to)}"></label></div>
      <div class="set-row">
        <div><div class="label">اقلب الموبايل على وشه: الإشعارات تطفي</div><div class="sub" id="faceSub">${esc(faceSubText())}</div></div>
        <button type="button" class="sw${faceMuteOn() ? ' is-on' : ''}" data-act="notif-face" role="switch" aria-checked="${faceMuteOn() ? 'true' : 'false'}" aria-label="اقلب الموبايل على وشه"><i></i></button>
      </div>
      <div class="set-row">
        <div><div class="label">شريط الإشعارات فوق</div><div class="sub">${prefs.stripOn === false ? 'مقفول — الإشعارات بتتجمع في الجرس، والسطر مش بيظهر' : 'شغال — بيظهر أول إشعار لسه مقروءش'}</div></div>
        <button type="button" class="sw${prefs.stripOn === false ? '' : ' is-on'}" data-act="strip-restore" role="switch" aria-checked="${prefs.stripOn === false ? 'false' : 'true'}" aria-label="شريط الإشعارات فوق"><i></i></button>
      </div>

      <div class="set-actions">
        <button type="button" class="btn small ghost" data-act="notif-test">جرّب تنبيه</button>
      </div>
      <div class="set-row"><div class="sub">${isAndroidApp() ? 'التنبيهات جوه التطبيق بتوصل حتى لو التطبيق مقفول، وبتتظبط على نفس المواعيد اللي فوق.' : 'أندرويد بيشغّلها في الخلفية كل فترة مش في وقت محدد، والآيفون مش بيدعمها من غير سيرفر. وبتتأكد كمان كل مرة تفتح التطبيق. واتساب تفضل الأساس.'}</div></div>
    </div>

    <div class="section-label">الشكل</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">الثيم</div><div class="sub">بيتبع النظام إلا لو اخترت بنفسك</div></div>
        ${seg([{ id: 'system', label: 'النظام' }, { id: 'light', label: 'فاتح' }, { id: 'dark', label: 'غامق' }], prefs.theme, 'pref-theme')}
      </div>
      <div class="set-row">
        <div><div class="label">حجم الخط</div><div class="sub">على الجهاز ده</div></div>
        ${seg([{ id: 'sm', label: 'صغير' }, { id: 'md', label: 'عادي' }, { id: 'lg', label: 'كبير' }], prefs.fs, 'pref-fs')}
      </div>
    </div>

    <div class="section-label">مسح البيانات</div>
    <div class="set-card">
      <div class="set-row tap-row" data-act="data-clear-open">
        <div><div class="label">امسح بيانات</div><div class="sub">تختار إيه يتمسح: مهام، ملاحظات، جدول، درجات، ملفات، أو كل حاجة</div></div>
        <span class="row-chev">‹</span>
      </div>
    </div>

    <div class="section-label">الملاحظات</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">تفاصيل الملاحظة</div><div class="sub">${prefs.noteDetails === 'hide' ? 'مخفية — بتفتح على نص الملاحظة وبس، وتقدر توريها' : 'ظاهرة — الملاحظة بتفتح بتفاصيلها وصورها'}</div></div>
        ${seg([{ id: 'show', label: 'ظاهرة' }, { id: 'hide', label: 'مخفية' }], prefs.noteDetails === 'hide' ? 'hide' : 'show', 'pref-noteopen')}
      </div>
    </div>

    <div class="section-label">التخطيط</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">بداية الأسبوع</div><div class="sub">بيحدد حساب «الأسبوع ده»</div></div>
        ${seg([{ id: '6', label: 'السبت' }, { id: '0', label: 'الأحد' }, { id: '1', label: 'الاثنين' }], prefs.weekStart, 'pref-week')}
      </div>
      <div class="set-row">
        <div><div class="label">التأجيل الافتراضي</div><div class="sub">لما تسحب السطر ناحية الشمال</div></div>
        ${seg([{ id: '1', label: 'يوم' }, { id: '2', label: 'يومين' }, { id: '7', label: 'أسبوع' }], prefs.deferDays, 'pref-defer')}
      </div>
      <div class="set-row">
        <div><div class="label">الأسبوع ده</div><div class="sub">من أول يوم الأسبوع لآخره</div></div>
        <span class="week-range">${weekRangeText()}</span>
      </div>
    </div>

    <div class="section-label">المواد والملفات</div>
    <div class="set-card">
      <div class="set-row tap-row" data-act="mng-open">
        <div><div class="label">المواد والملفات</div><div class="sub">${mngSubjects().length} مادة · تضيف مادة، تعدّل الاسم، أو تمسح</div></div>
        <span class="row-chev">‹</span>
      </div>
    </div>

    <div class="section-label">إدارة التخزين</div>
    <div class="set-card" id="storageBox">${storageInner()}</div>

    <div class="section-label">النسخ الاحتياطي</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">آخر نسخة</div><div class="sub">${esc(lastBackup)}</div></div>
      </div>
      <div class="set-actions">
        <button type="button" class="btn small primary" data-act="backup-json">نزّل نسخة (JSON)</button>
        <button type="button" class="btn small" data-act="backup-full">نسخة كاملة (للترحيل)</button>
        <button type="button" class="btn small" data-act="backup-csv">نزّل جدول (CSV)</button>
      </div>
      <div class="set-actions">
        <button type="button" class="btn small ghost" data-act="import-open">استرجع من ملف</button>
        ${safety ? '<button type="button" class="btn small ghost" data-act="safety-restore">رجّع نسخة الأمان</button>' : ''}
      </div>
      <div class="set-row">
        <div><div class="label">نسخة أمان تلقائية</div><div class="sub">${safety ? esc(safety) : 'بتتعمل لوحدها قبل أي استرجاع'}</div></div>
      </div>
    </div>


    <div class="section-label">البيانات</div>
    <div class="set-card">
      <div class="set-row">
        <div><div class="label">مسح بيانات الجهاز</div><div class="sub">التعليم والتعديلات اللي عملتها هنا</div></div>
        ${ui.confirmReset
          ? '<button type="button" class="danger-btn" data-act="reset-now">متأكد؟ امسح</button>'
          : '<button type="button" class="danger-btn" data-act="reset-ask">امسح</button>'}
      </div>
    </div>

    <div class="note-box"><b>التطبيق ده نسخة من القائمة</b>الحاجات الجديدة بتنزل لوحدها من القائمة الأساسية. تعليمك وتعديلاتك بتفضل على الجهاز ده، وبتتقفل في أي وقت بنسخة احتياطية.</div>`;
}

/* ================= backup / restore ================= */

function download(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () {
    URL.revokeObjectURL(url);
    if (a.parentNode) a.parentNode.removeChild(a);
  }, 1500);
}

function buildBackup() {
  return {
    app: 'المطلوب مني',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    prefs: prefs,
    data: store || emptyStore()
  };
}

/* v450: نسخة كاملة للترحيل — كل اللي في التطبيق في ملف واحد.
   ملفات الـPDF والفيديو نفسها مش جواه (بتتنزّل من تيمز تاني)، بس أسماءها وأحجامها موجودة كسجل. */
async function buildFullBackup() {
  const kv = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k === 'mataloub.syncurl' || k === 'mataloub.synckey') continue;   /* أسرار: مش بتتصدّر */
      kv[k] = localStorage.getItem(k);
    }
  } catch (e) {}
  const files = [];
  let filesBytes = 0, imagesIncluded = 0;
  try {
    const keys = await new Promise(function (res) {
      const tx = db.transaction(DB_FILES, 'readonly');
      const st = tx.objectStore(DB_FILES);
      const rq = st.getAllKeys();
      rq.onsuccess = function () { res(rq.result || []); };
      rq.onerror = function () { res([]); };
    });
    for (let i = 0; i < keys.length; i++) {
      const k = String(keys[i]);
      const b = await fileGet(k);
      if (!b) continue;
      filesBytes += b.size || 0;
      files.push({ key: k, size: b.size || 0, type: b.type || '' });
    }
  } catch (e) {}
  const rev = (function () { try { return reviewState(); } catch (e) { return null; } })();
  return {
    app: 'المطلوب مني',
    kind: 'full',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    prefs: prefs,
    data: store || emptyStore(),
    review: rev,
    kv: kv,
    files: files,
    voice: (function () { try { return vnSavedList(); } catch (e) { return []; } })(),
    counts: {
      items: (store && store.items ? store.items.length : 0),
      subjects: (rev && rev.subjects ? rev.subjects.length : 0),
      kvKeys: Object.keys(kv).length,
      files: files.length,
      filesMB: Math.round(filesBytes / 104857.6) / 10
    },
    note: 'الملفات المحفوظة على الجهاز (PDF/فيديو/تسجيلات) مش جوه الملف ده — أسماؤها وأحجامها في files. الصور والملاحظات والرسم والدرجات كلها جوه kv وdata وreview.'
  };
}
async function backupFull() {
  snack('بجهّز النسخة الكاملة…', null);
  try {
    const b = await buildFullBackup();
    download('my-tasks-full-' + isoDate(new Date()) + '.json', JSON.stringify(b, null, 1), 'application/json');
    snack('النسخة الكاملة نزلت (' + b.counts.items + ' مهمة · ' + b.counts.subjects + ' مادة · ' + b.counts.kvKeys + ' مفتاح)', null);
  } catch (e) { snack('مقدرتش أجهّز النسخة', null); }
}

function backupJson() {
  download('my-tasks-backup-' + isoDate(new Date()) + '.json', JSON.stringify(buildBackup(), null, 2), 'application/json');
  if (store) {
    store.meta = Object.assign({}, store.meta, { lastBackup: Date.now() });
    saveStore();
  }
  render();
  snack('نزّلت النسخة', null);
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function backupCsv() {
  const rows = [['العنوان', 'المادة', 'النوع', 'الأولوية', 'الميعاد', 'الساعة', 'المكان', 'ملاحظة', 'خلص', 'تاريخ الإنجاز']];
  sortItems(state.items).forEach(function (it) {
    const d = parseDue(it.due);
    rows.push([
      it.title,
      it.course || '',
      KINDS[it.kind] || '',
      PRIOS[it.priority || 'normal'],
      d ? isoDate(d) : '',
      d && hasTime(it.due) ? hhmm(d) : '',
      it.place || '',
      it.note || '',
      it.done ? 'أيوه' : 'لأ',
      it.doneAt ? isoDate(new Date(it.doneAt)) : ''
    ]);
  });
  download('my-tasks-' + isoDate(new Date()) + '.csv', '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'), 'text/csv;charset=utf-8');
  snack('نزّلت الجدول', null);
}

function validateBackup(obj) {
  if (!obj || typeof obj !== 'object') return 'الملف فاضي أو مش مقروء.';
  const d = obj.data || obj;
  if (!d || typeof d !== 'object' || !Array.isArray(d.base)) return 'الملف ده مش نسخة من التطبيق.';
  if (d.edits != null && typeof d.edits !== 'object') return 'التعديلات اللي في الملف مش سليمة.';
  if (d.added != null && !Array.isArray(d.added)) return 'السطور المضافة مش سليمة.';
  if (d.removed != null && !Array.isArray(d.removed)) return 'بيانات الحذف مش سليمة.';
  const bad = d.base.filter(function (r) { return !r || typeof r.id !== 'string' || typeof r.title !== 'string'; });
  if (bad.length) return 'فيه ' + bad.length + ' سطر ناقص بياناته في الملف.';
  return null;
}

function readImportFile(file) {
  if (file && file.size > IMPORT_MAX) { snack('النسخة دي كبيرة أوي (' + fmtBytes(file.size) + ') — اتأكد إنها نسخة التطبيق', null); return; }
  const reader = new FileReader();
  reader.onload = function () {
    let obj = null;
    try { obj = JSON.parse(String(reader.result)); } catch (e) { snack('الملف مش JSON سليم', null); return; }
    const err = validateBackup(obj);
    if (err) { snack(err, null); return; }
    ui.pendingImport = normalizeStore(JSON.parse(JSON.stringify(obj.data || obj)));
    openSheet('import');
  };
  reader.onerror = function () { snack('مقدرتش أقرا الملف', null); };
  reader.readAsText(file);
}

async function applyImport() {
  const incoming = ui.pendingImport;
  if (!incoming) return;
  if (store && db) {
    try {
      await idbSet(DB_SAFETY, { savedAt: Date.now(), store: JSON.parse(JSON.stringify(store)) });
      safetyInfo = { savedAt: Date.now() };
    } catch (e) {}
  }
  store = incoming;
  if (store.prefs) Object.assign(prefs, store.prefs);
  state.items = mergeItems(store.base);
  saveStore();
  applyPrefs();
  ui.pendingImport = null;
  closeSheet();
  render(true);
  snack('اترجعت النسخة · ' + state.items.length + ' حاجة', null);
}

async function restoreSafety() {
  if (!db) return;
  const saved = await idbGet(DB_SAFETY);
  if (!saved || !saved.store) { snack('مفيش نسخة أمان محفوظة', null); return; }
  store = normalizeStore(saved.store);
  if (store && store.prefs) Object.assign(prefs, store.prefs);
  state.items = store ? mergeItems(store.base) : [];
  saveStore();
  applyPrefs();
  render(true);
  snack('رجعت نسخة الأمان', null);
}

let lastViewHtml = '';
let lastViewTab = '';

function renderView(animate) {
  let html = '';
  if (ui.tab === 'today') html = viewToday();
  else if (ui.tab === 'all') html = viewAll();
  else if (ui.tab === 'review') html = viewReview();
  else if (ui.tab === 'timetable') html = viewTimetable();
  else if (ui.tab === 'stats') html = viewStats();
  else html = '';
  /* نفس الشكل بالحرف؟ مفيش داعي نمسح ونعيد بناء الصفحة — ده اللي كان بيعمل رفة. */
  const tabChanged = lastViewTab !== ui.tab;
  const bootFirstView = !lastViewTab;   /* v242: أول رسم بعد فتح التطبيق مش تبديل تبويب */
  if (html === lastViewHtml && lastViewTab === ui.tab && el.view.innerHTML.length) return;
  /* v242: بين التبويبات مفيش تذكّر موضع — كل تبويب بيفتح من فوق خالص */
  const keepY = (tabChanged && !bootFirstView) ? 0 : (window.scrollY || document.documentElement.scrollTop || 0);
  const sheetEl = document.getElementById('sheet');
  const sheetWrap = document.getElementById('sheetWrap');
  const keepSheet = sheetEl && sheetWrap && !sheetWrap.hidden ? sheetEl.scrollTop : -1;
  lastViewHtml = html;
  lastViewTab = ui.tab;
  el.view.innerHTML = html;
  /* v263: نفس التاب ودي مش أول رجة؟ يبقى ده تحديث حالة، مش دخول شاشة —
     العناصر الجديدة بتظهر على طول من غير موجة دخول كاملة. */
  if (!tabChanged && !bootFirstView) { try { growMarkSettled(el.view); } catch (e) {} }
  if (ui.tab === 'timetable') setTimeout(ttScrollToNow, 60);
  if (tabChanged && !bootFirstView) {
    try { window.scrollTo(0, 0); } catch (e) {}
    try { el.view.scrollTop = 0; } catch (e) {}
    try { for (const k in __scrollMem) { delete __scrollMem[k]; } } catch (e) {}
  } else if (keepY) { try { window.scrollTo(0, keepY); } catch (e) {} }
  if (keepSheet >= 0 && sheetEl) sheetEl.scrollTop = keepSheet;
  if (tabChanged || bootFirstView) {
    el.view.classList.remove('enter');
    void el.view.offsetWidth;
    el.view.classList.add('enter');
  }
}

let splashDone = false;
function hideSplash() {
  if (splashDone) return;
  splashDone = true;
  /* v236: أول ما الـsplash يختفي، الدخول يبدأ فورًا — مفيش انتظار لمُشغّل تاني */
  try { splashWait = 0; growRetry = 0; growSchedule(); } catch (e) {}
  const sp = document.getElementById('splash');
  if (!sp) return;
  setTimeout(function () {
    sp.classList.add('is-gone');
    setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 400);
  }, 350);
}

/* v211: أي عنصر بيتضاف بيكبر من مكانه — scale(0) → scale(1)، والاتجاه من أقرب ركن لطرفه */
/* ================= v221: بدائية دخول واحدة لكل الشاشات =================
   قاعدة واحدة: أي عنصر بيترسم بيدخل بحركة تكبير، الحاوية الأول وبعدها اللي جواها،
   بترتيب الـDOM (اللي هو ترتيب RTL البصري). الحالة النهائية ظاهرة دايماً:
   لو الحركة ما اشتغلتش أو اتقطعت، العنصر بيبان عادي. مفيش عنصر بيعتمد على حدث انتهاء أنيميشن. */
const GROW_MAX = 1400;
const GROW_GAP = 9;       /* v293: الخطوة بين العناصر ٩ مللي — الموجة كلها تحت نص ثانية */
const GROW_MAX_DELAY = 930; /* آخر عنصر يبدأ قبل كده، فالشوط كله تحت ~1.1 ثانية */
const GROW_BUDGET = 260;  /* سقف آخر بداية في الشاشة، لو عدّاه بنقصر الجدول كله بنفس النسبة */  /* سقف لبداية الحاوية الواحدة: الأخوات ما بيتزاحموش أبداً، اللي بيتقفل هو الأساس */
const GROW_DUR = 140;
const grownOnce = (typeof WeakSet === 'function') ? new WeakSet() : null;

/* v224: كل عنصر بيكبر من مركزه — مفيش أصل في ركن ومفيش إزاحة لجهة */
function growOriginFrom(el, dir) {
  if (!el) return;
  try {
    /* v226: من الركن اللي الكلام بيبدأ منه فوق — يمين في العربي، شمال في الإنجليزي.
       الاتجاه بيتقرا لكل عنصر لوحده، فاللي جوّاه نص إنجليزي (dir=auto) بيكبر من الشمال. */
    el.style.transformOrigin = (dir === 'ltr' ? '0% 0' : '100% 0');
    el.style.removeProperty('--sx');
    el.style.removeProperty('--sy');
  } catch (e) {}
}

/* v249: العناصر اللي واخدة الشاشة كلها، والنوافذ/البطاقات اللي في النص، بتفتح من النص.
   استثناء: صفحة «المطلوب مني» (النهاردة وكله) بتفضل زي ما هي. */
function growOriginSide(el, rect) {
  try {
    const vw = window.innerWidth || 400;
    const w = (el.offsetWidth || (rect && rect.width) || 0);
    const wide = w >= vw * 0.8;
    let inOverlay = false;
    try { inOverlay = !!(el.closest && el.closest('.sheet-wrap, .modal-wrap, .pick-wrap, #sheet, #modal, #pickWrap')); } catch (e) {}
    let inSettings = false;
    try { inSettings = !!(el.closest && el.closest('#settingsPage, #subPage, #storagePage, #drivePage, #aboutPage')); } catch (e) {}
    const keepSide = (ui.tab === 'today' || ui.tab === 'all');
    /* v251: كل اللي جوه الإعدادات بيفتح من النص — صفوف ونوافذ زي بعض */
    if (!keepSide && (wide || inOverlay || inSettings)) { el.style.transformOrigin = '50% 50%'; return; }
  } catch (e) {}
  growOriginFrom(el, growDirOf(el));
}

function growApply(el, delay, hHint) {
  if (!el || el.nodeType !== 1) return;
  /* v277: بعد أول موجة مع التشغيل، أي عنصر جديد في أول تانيتين مبياخدش حركة —
     كانت الكروت بتختفي وتظهر تاني لما البيانات بتوصل بعد الرسمة الأولى */
  try { if (growBootWaveDone && (Date.now() - GROW_BOOT_AT) < 2400) return; } catch (e) {}
  /* v236: الكروت بوب صغير، وباقي العناصر تكبير عادي لـ1 */
  const isCard = !!(el.classList && (el.classList.contains('card') || el.classList.contains('subject-card') || el.classList.contains('stat-card')));
  /* v296/v297: الكروت والصفوف بتبدأ من ٥٠٪ (مسافة 0.5)، والقوائم الكثيفة بس هي اللي من ٩٠٪.
     القائمة الكثيفة = صف قصير (أقل من ٦٤ بكسل) جوه قائمة طويلة (٦ صفوف أو أكتر)؛
     الصف القصير اللي لوحده أو جوه كارت بياخد ٥٠٪ زي الكروت.
     المدة بتتناسب مع المسافة بنفس السرعة: ٦٤٠ مللي لكل وحدة مسافة. */
  let hh = Number(hHint) || 0;
  if (!hh) { try { hh = el.offsetHeight || 0; } catch (e0) {} }
  let sibs = 0;
  try { sibs = el.parentNode ? el.parentNode.childElementCount : 0; } catch (e1) {}
  /* v297: الجزء الصغير اللي جوه بلوك بيكبر مع البلوك نفسه — لو خد ٥٠٪ كمان كان هيتضاعف
     ويبان الكارت فاضي من جوه، فبيفضل ٩٠٪ زي الأول. */
  let ancGrow = false;
  try { ancGrow = !!(el.parentElement && el.parentElement.closest('.grow-in, .grow-in-pop, .grow-in-dense, .grow-in-dense-pop')); } catch (e2) {}
  const dense = hh > 0 && hh < 64 && (sibs >= 6 || ancGrow);
  const cls = dense ? (isCard ? 'grow-in-dense-pop' : 'grow-in-dense') : (isCard ? 'grow-in-pop' : 'grow-in');
  const dur = dense ? (isCard ? 72 : 64) : (isCard ? 340 : 320);
  const GROW_CLASSES = ['grow-in', 'slide-in', 'grow-in-pop', 'grow-in-dense', 'grow-in-dense-pop'];
  try {
    el.style.animationDelay = delay + 'ms';
    GROW_CLASSES.forEach(function (c) { el.classList.remove(c); });
    void el.offsetWidth;
    el.classList.add(cls);
    if (grownOnce) grownOnce.add(el);
    clearTimeout(el.__growT);
    /* شبكة أمان: الكلاس بيتشال بمؤقت مهما حصل، فمفيش عنصر بيفضل مخفي */
    el.__growT = setTimeout(function () {
      try { GROW_CLASSES.forEach(function (c) { el.classList.remove(c); }); el.style.animationDelay = ''; } catch (e) {}
    }, delay + dur + 80);
  } catch (e) {}
}

function growRoots() {
  const out = [];
  /* v240: صفحات جوه الإعدادات كانت مش في القائمة فمكانش فيها أي دخول */
  const ids = ['topbar', 'notifStrip', 'view', 'settingsPage', 'storagePage', 'subPage', 'drivePage', 'aboutPage', 'notifPage', 'viewerWrap', 'pickWrap', 'sheet', 'modal', 'modalBody', 'driveScroll', 'snackbar', 'fab'];
  for (let i = 0; i < ids.length; i++) {
    const e = document.getElementById(ids[i]);
    if (!e || e.hidden) continue;
    let r = null;
    try { r = e.getBoundingClientRect(); } catch (err) {}
    if (r && r.height > 24 && r.width > 24) out.push(e);
  }
  return out;
}

/* v227: الاتجاه من أقرب [dir] فوق العنصر — قراءة خصائص عادية، مفيش حساب ستايل */
function growDirOf(el) {
  let n = el;
  while (n && n.nodeType === 1) {
    const d = n.getAttribute && n.getAttribute('dir');
    if (d === 'rtl' || d === 'ltr') return d;
    n = n.parentElement;
  }
  return (document.documentElement.getAttribute('dir') === 'ltr') ? 'ltr' : 'rtl';
}

/* v227: اللي بره الشاشة مايتحركش دلوقتي — بيتسجل، وأول ما يدخل الشاشة بالسكرول بياخد حركته.
   كده الشاشة الكبيرة (٥٦٦ عنصر) مش بتشغّل ٥٦٦ حركة على جهاز قديم. */
let growIO = null;
function growQueue(el, delay) {
  if (typeof IntersectionObserver !== 'function') {
    const r0 = el.getBoundingClientRect();
    growOriginSide(el, r0);
    growApply(el, delay, (r0 && r0.height) || 0);
    return;
  }
  if (!growIO) {
    growIO = new IntersectionObserver(function (entries) {
      for (let i = 0; i < entries.length; i++) {
        const en = entries[i];
        if (!en.isIntersecting) continue;
        const el = en.target;
        try { growIO.unobserve(el); } catch (e) {}
        const d = el.__gd || 0;
        el.__gd = 0;
        /* v252: نفس قاعدة الأصل زي العناصر الظاهرة — اللي جوه الإعدادات من النص */
        const rr = el.getBoundingClientRect();
        growOriginSide(el, rr);
        /* الارتفاع وقت الحركة نفسها (مش وقت الرصد) — عشان القرار يبقى على المقاس الحقيقي */
        growApply(el, d, el.offsetHeight || (rr && rr.height) || 0);
      }
    }, { rootMargin: '260px 0px 260px 0px' });
  }
  el.__gd = delay;
  try { growIO.observe(el); } catch (e) {}
}

let growTimer = null;
let growRetry = 0;
let growColdGuard = 0;
/* v277: موجة الدخول بتتلعب مرة واحدة بس مع كل تشغيل.
   التطبيق بيرسم اكتر من مرة وهو بيفتح (بيانات، رجوع للتاب، إشعارات)، وكل رسمة
   كانت بتخلي الكروت تختفي وتظهر تاني. دلوقتي أول موجة بس هي اللي بتتحرك. */
const GROW_BOOT_AT = Date.now();
let growBootWaveDone = false;
/* v280: مفتاح الصفحة الظاهرة — عشان الموجة تتنفذ مرة واحدة لكل صفحة */
let growWaveKey = '';
function growPageKey() {
  try {
    return [ui.tab || '', ui.sub || '', ui.storagePage ? 's' : '', ui.drivePage ? 'd' : '', ui.aboutPage ? 'a' : '',
      ui.reviewSubject || '', ui.reviewChapter || '', ui.reviewItem || '', ui.sheet ? '1' : ''].join('|');
  } catch (e) { return ''; }
}
let growColdTab = '';
let splashWait = 0;
/* v245: قاعدة عامة — أي صفحة أو طبقة بتظهر تاني بتاخد حركة دخول من أول وجديد.
   قبل كده الحركة كانت بتتحسب مرة واحدة لكل عنصر، فالصفحة اللي بتتفتح للمرة التانية كانت بتظهر ثابتة. */
const GROW_PAGE_IDS = ['view', 'settingsPage', 'storagePage', 'subPage', 'drivePage', 'aboutPage', 'notifPage', 'notifStrip', 'viewerWrap', 'pickWrap', 'sheet', 'modal', 'modalBody'];
let growVisMap = null;
function growTrackVisibility() {
  if (!growVisMap) growVisMap = {};
  for (let i = 0; i < GROW_PAGE_IDS.length; i++) {
    const id = GROW_PAGE_IDS[i];
    const e = document.getElementById(id);
    if (!e) continue;
    let vis = false;
    try { vis = !e.hidden && e.offsetHeight > 0; } catch (err) {}
    const was = !!growVisMap[id];
    if (vis && !was) {
      try { growReset(e); } catch (err) {}
      /* الصفحة لسه بتتملى بعد ما ظهرت — لازم الموجة اللي بعدها تشتغل */
      try { growColdGuard = 0; } catch (err) {}
    }
    growVisMap[id] = vis;
  }
}

function growSweep() {
  if (document.documentElement.classList.contains('noanim')) return;
  /* v236: مفيش جدولة والـsplash لسه على الشاشة — الحركة كانت بتخلص وراه وهو مش شايفها */
  try {
    const sp0 = document.getElementById('splash');
    if (sp0 && !sp0.hidden) {
      const cs = getComputedStyle(sp0);
      const op = parseFloat(cs.opacity || '1');
      if (cs.display !== 'none' && op > 0.05 && splashWait < 60) {
        splashWait++;
        clearTimeout(growTimer);
        growTimer = setTimeout(function () { growTimer = null; growSweep(); }, 120);
        return;
      }
      if (cs.display === 'none' || op <= 0.05) splashWait = 0;
    }
  } catch (e) {}
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  /* v238: إعادة رسم الشاشة بعد الدخول (زي شريط الإشعار اللي بيوصل من الشبكة بعد ثانية)
     كانت بتعمل موجة دخول تانية — الكروت تختفي وتظهر تاني. بنمنع الموجة التانية
     لو لسه نفس التاب وخلال ٢.٥ ثانية من الموجة الأولى. */
  /* v245: الصفحة اللي ظهرت دلوقتي لازم تاخد حركتها حتى لو كان في موجة لسه شغالة */
  try { growTrackVisibility(); } catch (e) {}
  const wkNow = growPageKey();
  if (growBootWaveDone && wkNow === growWaveKey) {
    try {
      const rb = growRoots();
      for (let ib = 0; ib < rb.length; ib++) growMarkSettled(rb[ib]);
    } catch (e) {}
    return;
  }
  if (growColdGuard && Date.now() < growColdGuard && growColdTab === ui.tab) return;
  const roots = growRoots();
  if (!roots.length) return;
  const skip = { SCRIPT: 1, STYLE: 1, PATH: 1, DEFS: 1, TEMPLATE: 1 };
  const plan = [];
  /* كل عنصر عنده أبناء هو خطوة لوحده: بيبدأ، وبعد فاصل ثابت يبدأ أول ابن،
     وبعده أخواته بفاصل برضه، وكل ابن بيكرر نفس الحكاية مع أبنائه لحد آخر ورقة. */
  /* v227: الطبقات اللي بتفتح فوق الشاشة (الشيت والمودال والسنيكبار) بتتزح من تحت،
     فساعتها العناصر بتبقى كلها "بره الشاشة" ومكانتش بتاخد ترتيبها — كانت كلها بتقع على 90/180/270.
     الطبقات دي بتتعدى بالكامل، والسكرول بس هو اللي بيستنى. */
  const overlayRoots = {};
  for (let oi = 0; oi < roots.length; oi++) {
    const rid = roots[oi].id;
    if (rid === 'sheet' || rid === 'modalBody' || rid === 'snackbar') overlayRoots[rid] = 1;
  }
  const visit = function (parent, parentRect, depth, ov) {
    /* جوه الأيقونة (svg) مفيش عناصر بتتحرك لوحدها: الأيقونة كلها بتكبر مرة واحدة */
    if (parent.namespaceURI && parent.namespaceURI.indexOf('svg') >= 0) return;
    const kids = parent.children;
    for (let k = 0; k < kids.length; k++) {
      const c = kids[k];
      if (skip[c.tagName]) continue;
      /* v229: الهيدر ثابت — أي حاجة متعلّمة no-anim مش بتاخد حركة دخول */
      if (c.classList && (c.classList.contains('no-anim') || c.classList.contains('tt-chips'))) continue;
      /* حلقة النسبة ليها حركتها هي (بتتملى من صفر)، وممنوع أي حركة تلمس transform-origin بتاعها */
      if (c.id === 'ring') continue;
      if (grownOnce && grownOnce.has(c)) continue;
      /* v236: عنصر لسه بياخد حركته (كلاس grow-in شغال أو مستني تأخيره) ميتقاسش تاني —
         وقتها مقاسه صفر، والسويتش كان بيحسبه بره الشاشة ويعيد جدولته. */
      if (c.classList && (c.classList.contains('grow-in') || c.classList.contains('grow-in-pop'))) continue;
      let r = null;
      try { r = c.getBoundingClientRect(); } catch (e) {}
      if (r && r.width > 1 && r.height > 1 && plan.length < GROW_MAX) {
        plan.push({ el: c, parent: parent, idx: k, r: r, delay: 0, vis: false, ov: ov, depth: depth });
      }
      visit(c, (r && r.width) ? r : parentRect, depth + 1, ov);
    }
  };
  for (let ri = 0; ri < roots.length; ri++) {
    let rr = null;
    try { rr = roots[ri].getBoundingClientRect(); } catch (e) {}
    /* v237: زرار "+" هو نفسه اللي بيتحرك، مش أبناؤه — جواه أيقونة svg بس،
       وvisit بتعدّي محتوى svg، فكان بيفضل ثابت مهما ضفناه في الجذور. */
    if (roots[ri].id === 'fab' && !(grownOnce && grownOnce.has(roots[ri])) && plan.length < GROW_MAX) {
      plan.push({ el: roots[ri], parent: roots[ri].parentElement, idx: 9999, r: rr, delay: 0, vis: false, ov: true, depth: 1 });
    }
    visit(roots[ri], rr, 1, !!overlayRoots[roots[ri].id]);
  }
  /* المقاسات بتتقرأ كلها الأول وبعدين الحالة الابتدائية بتتكتب — قراءة تخطيط واحدة،
     وكل عنصر بياخد حالته الصغيرة قبل أول رسم، فمفيش إطار بحجم كامل ثم تصغير */
  /* v229: ارتفاع الشاشة الحقيقي اللي بيشوفه، مش رقم مفترض */
  const vh = (window.visualViewport && window.visualViewport.height) ? window.visualViewport.height : (window.innerHeight || 800);
  const V_MARGIN = 260;
  let visN = 0;
  for (let m = 0; m < plan.length; m++) {
    const it = plan[m];
    it.vis = it.ov || (it.r.bottom > -V_MARGIN && it.r.top < vh + V_MARGIN);
    if (it.vis) visN++;
  }
  /* v236: في التحميل البارد التخطيط ممكن يكون لسه مش جاهز، فكل المقاسات صفر ومفيش حركة خالص.
     لو ده حصل بنعيد المحاولة كام مرة بدل ما الشاشة تفتح من غير دخول. */
  if (!visN && plan.length) {
    if (growRetry < 4) {
      growRetry++;
      setTimeout(function () { try { growSweep(); } catch (e) {} }, 160);
    }
    /* مفيش حاجة ظاهرة = مفيش حاجة نعملها. مش بنأجّل الكل عشان مايتحركوش كلهم مرة واحدة بعدين. */
    return;
  }
  if (visN) growRetry = 0;
  /* v227: الفاصل 90ms حقيقي بين كل عنصر وأخيه — مفيش ضغط للمسافة.
     الترتيب بيتحسب على العناصر اللي في الشاشة بس، فالكارت التاسع بيبدأ عند 810ms
     مش عند 2700ms، وكل حاوية بتسلّم دورها لأول ابن فيها وبعده أخواته بفاصل 90ms.
     اللي تحت الشاشة بيستنى لحد ما يدخل الشاشة بالسكرول. */
  /* v236: ترتيب صارم — الابن مايبدأش قبل أبوه، والأخ مايبدأش قبل ما اللي قبله يخلّص شلاله كله.
     الجدول بيتحسب بالخطوة الحقيقية، ولو طال أكتر من الميزانية بنقصر الخطوة نفسها (مش المدد)
     عشان الشلال يفضل مرتّب ومفيش تداخل. */
  /* v240: ترتيب واحد صريح من فوق لتحت — بنمشي على العناصر بترتيب الـDOM (اللي هو ترتيب الشاشة)،
     وكل عنصر بياخد دوره بعد اللي قبله بخطوة صغيرة. الخطوة بتتحسب على عدد العناصر الظاهرة فعلاً
     بمقاس الشاشة الحقيقي، فالشوط كله بيخلص في حدود نص ثانية مهما كان عددهم.
     كل عنصر بيبدأ مخفي (animation-fill-mode: backwards) وبيظهر في دوره بالظبط. */
  const gapEff = Math.max(6, Math.min(22, Math.floor(620 / Math.max(1, visN))));
  const startOf = new Map();
  let dseq = 0;
  /* v286: صفحة الإعدادات كانت بتفضل فاضية لحظة بعد ما تفتح — أول صف بقى يبدأ فورًا
     والخطوة بين الصفوف أقصر (٦ مللي)، فالصفحة بتبان مليانة من أول إطار. */
  const spRoot = document.getElementById('settingsPage');
  let spSeq = 0;
  for (let j = 0; j < plan.length; j++) {
    const it = plan[j];
    if (!it.vis) continue;
    if (spRoot && spRoot !== it.el && spRoot.contains(it.el)) {
      startOf.set(it.el, spSeq);
      spSeq += 6;
      continue;
    }
    startOf.set(it.el, dseq);
    /* v249: الأب الكبير ٩ مللي، واللي جوه كارت/ديف ١٧ مللي */
    dseq += (it.depth >= 3 ? 17 : 9);
  }
  /* الموجة الأولى بس هي اللي بتتحرك على طول (في حدود الميزانية) — الباقي بيستنى دوره
     وبياخد حركته بالترتيب، فمفيش عنصر تحت بيسبق اللي فوقه. */
  let maxD = 0, queuedN = 0;
  for (let j = 0; j < plan.length; j++) {
    const it = plan[j];
    if (!it.vis) continue;
    const d0 = startOf.get(it.el) || 0;
    if (d0 > GROW_BUDGET) { it.vis = false; it.qDelay = Math.min(d0 - GROW_BUDGET, GROW_GAP * 3); queuedN++; continue; }
    it.delay = d0;
    if (d0 > maxD) maxD = d0;
  }
  /* v249: لو الشوط طال أكتر من الميزانية بنقص الجدول كله بنفس النسبة — الفواصل تفضل زي ما هي نسبيًا */
  if (maxD > GROW_BUDGET && maxD > 0) {
    const k2 = GROW_BUDGET / maxD;
    for (let j2 = 0; j2 < plan.length; j2++) {
      const it2 = plan[j2];
      if (!it2.vis) continue;
      const d2 = startOf.get(it2.el) || 0;
      if (d2 > GROW_BUDGET) continue;
      it2.delay = Math.round(d2 * k2);
    }
    maxD = GROW_BUDGET;
  }
  try { window.__growStats = { n: plan.length, visible: visN, wave: visN - queuedN, queued: queuedN, rawMax: Math.round(maxD), maxStart: Math.round(maxD), gap: GROW_GAP }; } catch (e) {}
  try { window.__growStats = { n: plan.length, visible: visN, rawMax: Math.round(rawMax), maxStart: Math.round(maxD), k: +k.toFixed(3), gap: gapEff }; } catch (e) {}
  if (!growColdGuard) { growColdGuard = Date.now() + 2500; growColdTab = ui.tab; }
  for (let j = 0; j < plan.length; j++) {
    const it = plan[j];
    if (it.vis) {
      growOriginSide(it.el, it.r);
      /* الزرار دايرة، فمركز الحركة لازم يكون نصّه */
      if (it.el.id === 'fab') { try { it.el.style.transformOrigin = '50% 50%'; } catch (e) {} }
      /* v240: مفيش استثناءات في التأخير — كل عنصر بياخد دوره بالترتيب من فوق لتحت */
      growApply(it.el, it.delay, (it.r && it.r.height) || 0);
    } else {
      growQueue(it.el, (typeof it.qDelay === 'number') ? it.qDelay : Math.min((it.idx + 1) * GROW_GAP, 3 * GROW_GAP));
    }
  }
  growBootWaveDone = true;
  try { growWaveKey = wkNow; } catch (e) {}
}

/* v225: الشاشة اللي بتترجع تاني لازم تاخد الحركة من أول وجديد.
   الـWeakSet كان بيمنع أي عنصر اتقص عليه مرة إنه يتحرك تاني، فالإعدادات (اللي بتترسم مرة واحدة)
   كانت بتتحرك أول مرة بس. بنمسح العلامة عن جذر الشاشة اللي ظهرت، والسويتش بيلقطها قبل أول رسم. */
function growReset(root) {
  if (!root || !grownOnce || root.nodeType !== 1) return;
  try {
    grownOnce.delete(root);
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) grownOnce.delete(all[i]);
  } catch (e) {}
}

/* v263: تغيير حالة جوه نفس التاب (تعليم مهمة خلصت، «اللي خلص»، فلتر، ترتيب)
   مبيعملش موجة دخول تانية. العناصر اللي اتقفلت قبل كده بتفضل مقفولة،
   فالصفحة بتتحدث في مكانها من غير ما الكروت تختفي وتظهر تاني. */
function growMarkSettled(root) {
  if (!root || !grownOnce || root.nodeType !== 1) return;
  try {
    grownOnce.add(root);
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) grownOnce.add(all[i]);
  } catch (e) {}
}

let lastGrowTab = '';
function growResetForTab() {
  try {
    if (lastGrowTab === ui.tab) return;
    lastGrowTab = ui.tab;
    statsAnimated = false;
    growReset(document.getElementById('topbar'));
    growReset(el.view);
    growReset(document.getElementById('settingsPage'));
    growReset(document.getElementById('storagePage'));
    growReset(document.getElementById('subPage'));
    growReset(document.getElementById('drivePage'));
    growReset(document.getElementById('aboutPage'));
  } catch (e) {}
}

/* v244: عنصر جديد ظهر دلوقتي (كارت إشعار، سجل الإشعارات) لازم ياخد حركته في لحظته،
   حتى لو كان لسه في نافذة الـ٢.٥ ثانية اللي بتمنع الموجة التانية بعد إعادة الرسم. */
function growForceFresh(root) {
  try { if (root) growReset(root); } catch (e) {}
  try { growColdGuard = 0; } catch (e) {}
  try { growSchedule(); } catch (e) {}
}

function growSchedule() {
  if (growTimer) return;
  growTimer = setTimeout(function () { growTimer = null; growSweep(); }, 90);
}
try {
  new MutationObserver(function () { growSweep(); })
    .observe(document.documentElement, { childList: true, subtree: true });
} catch (e) {}
/* v245: صفحة بتظهر من غير ما محتواها يتغير (زي الرجوع لصفحة كانت مفتوحة) مفيش طفرة childList،
   فالمراقب ده بيسمع لـ hidden بس ويجدول موجة */
try {
  new MutationObserver(function () { growSchedule(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['hidden'], subtree: true });
} catch (e) {}

/* v227: أشرطة المواد في الإحصائيات بتتملى من صفر لما الشاشة تفتح */
let statsAnimated = false;
function animateStatsBars() {
  const v = el.view;
  if (!v) return;
  const bars = Array.prototype.slice.call(v.querySelectorAll('.bar > i'));
  if (!bars.length) return;
  const targets = bars.map(function (b) { return { el: b, w: b.style.width || '0%' }; });
  targets.forEach(function (t) { t.el.style.transition = 'none'; t.el.style.width = '0%'; });
  void v.offsetWidth;
  targets.forEach(function (t, i) {
    t.el.style.transition = 'width 700ms cubic-bezier(.2,.9,.25,1) ' + (i * 60) + 'ms';
    t.el.style.width = t.w;
  });
}

/* v230: كل شاشة بتفتكر مكانها — الرجوع لشاشة بيرجعك لنفس النقطة مش لأولها */
const __scrollMem = {};
let __lastScreenKey = '';
function scrKey() {
  return (ui.tab || 'today') + '|' + (ui.sub || '') + '|' + (ui.drivePage ? 'd' : '') + (ui.aboutPage ? 'a' : '') + (ui.storagePage ? 's' : '');
}
function scrSaveKey(k) {
  if (!k) return;
  try { __scrollMem[k] = { y: window.scrollY || 0, v: (el.view && el.view.scrollTop) || 0 }; } catch (e) {}
}
function scrRestoreKey(k) {
  const m = __scrollMem[k];
  if (!m) return;
  try { window.scrollTo(0, m.y || 0); } catch (e) {}
  try { if (el.view) el.view.scrollTop = m.v || 0; } catch (e) {}
}

function render(animate) {
  try { if (__lastScreenKey) scrSaveKey(__lastScreenKey); } catch (e) {}
  try { renderSigninUi(); } catch (eSI) {}
  try { growResetForTab(); } catch (e) {}
  try { schedulePushReminders(); } catch (e) {}
  renderHeader();
  renderTabs();
  renderView(animate);
  try { if (ui.tab === 'stats' && !statsAnimated) { statsAnimated = true; animateStatsBars(); } } catch (e) {}
  hideSplash();
  try {
    const __k = scrKey();
    if (__k !== __lastScreenKey) {
      __lastScreenKey = __k;
      requestAnimationFrame(function () { try { scrRestoreKey(__k); } catch (e) {} });
    }
  } catch (e) {}
  try {
    /* v237: الحلقة بتبدأ تتفل من صفر في نفس اللحظة اللي السبلاش بيختفي فيها فعلاً
       (display:none) — مش بعد ٣٠٠ مللي ولا وهي مستخبية ورا السبلاش */
    if (!ringShown && ringPending && ringPending.hasData && !ringPending.t) {
      ringPending.t = true;
      var ringTry = function () {
        try {
          var sp = document.getElementById('splash');
          var still = sp && getComputedStyle(sp).display !== 'none';
          if (still) { requestAnimationFrame(ringTry); return; }
          setRing(ringPending.pct, true);
        } catch (e) {}
      };
      requestAnimationFrame(ringTry);
    }
  } catch (e) {}
  if (!window.__notifyPoll) { window.__notifyPoll = setInterval(checkNotifyMark, 30000); checkNotifyMark(); }
  const dpEl = document.getElementById('drivePage');
  if (dpEl) {
    if (ui.drivePage) {
      const dbody = document.getElementById('driveScroll');
      if (dbody) dbody.innerHTML = drivePageHtml();
      dpEl.hidden = false;
    } else dpEl.hidden = true;
  }
  const abEl = document.getElementById('aboutPage');
  if (abEl) {
    if (ui.aboutPage) {
      const abody = document.getElementById('aboutScroll');
      if (abody) abody.innerHTML = aboutPageHtml();
      abEl.hidden = false;
    } else abEl.hidden = true;
  }
  const stpEl = document.getElementById('storagePage');
  if (stpEl) {
    if (ui.storagePage) {
      const sbody = document.getElementById('storagePageScroll');
      if (sbody) sbody.innerHTML = storageInner();
      stpEl.hidden = false;
    } else stpEl.hidden = true;
  }
  const subEl = document.getElementById('subPage');
  if (subEl) {
    if (ui.sub) {
      const grp = settingsGroup(ui.sub);
      const part = grp ? null : settingsParts().filter(function (p) { return p.id === ui.sub; })[0];
      const st = document.getElementById('subTitle');
      const sb = document.getElementById('subScroll');
      if (st) st.textContent = grp ? grp.title : (part ? part.title : '');
      if (sb) {
        const keep = sb.scrollTop;
        const hSub = grp ? groupPageHtml(grp) : (part ? ((part.title.indexOf('المواد') !== -1) ? mngPageHtml() : part.html) : '');
        /* v277: نفس المحتوى مش بيتمسح ويترسم تاني — كانت الصفحة بتفضى لحظة وترجع */
        /* v279: ممنوع نفضّي الصفحة — لو المحتوى لسه مش جاهز نسيب اللي موجود */
        if (hSub && sb.__lastHtml !== hSub) { sb.innerHTML = hSub; sb.__lastHtml = hSub; trDom(sb); }
        if (keep) sb.scrollTop = keep;
      }
      const subWasHidden = subEl.hidden;
      subEl.hidden = false;
      /* v278: بنصفّر الحركة لما الصفحة تفتح من جديد بس — مش مع كل إعادة رسم،
         كانت الصفحة تفضى وترجع تترسم لما نافذة تتفتح فوقها */
      if (subWasHidden) { try { growReset(subEl); growColdGuard = 0; } catch (e) {} }
    } else {
      subEl.hidden = true;
    }
  }
  const spEl = document.getElementById('settingsPage');
  if (spEl) {
    if (ui.tab === 'settings' && !ui.drivePage && !ui.sub && !ui.storagePage && !ui.aboutPage) {
      const body = document.getElementById('settingsScroll');
      if (body) {
        const keepS = body.scrollTop;
        const hSet = settingsListHtml();
        if (body.__lastHtml !== hSet) { body.innerHTML = hSet; body.__lastHtml = hSet; trDom(body); }
        if (keepS) body.scrollTop = keepS;
      }
      const spWasHidden = spEl.hidden;
      spEl.hidden = false;
      if (spWasHidden) { try { growReset(spEl); growColdGuard = 0; } catch (e) {} }
    } else {
      spEl.hidden = true;
    }
  }
  if (ui.tab === 'settings') {
    if (storageCache) paintStorage();
    else storageScan().then(function () { if (ui.tab === 'settings') paintStorage(); });
  }
  notifPaint();
  if (LANG === 'en') trDom(document.getElementById('app') || document.body);
  saveNav();
}


(function sheetDragSetup() {
  const sh = document.getElementById('sheet');
  if (!sh || sh.dataset.dragSetup) return;
  sh.dataset.dragSetup = '1';
  let startY = 0, dy = 0, dragging = false, t0 = 0;
  sh.addEventListener('pointerdown', function (e) {
    if (sh.scrollTop > 4) return;
    if (e.target && e.target.closest && e.target.closest('button, input, textarea, a, select')) return;
    startY = e.clientY; dy = 0; dragging = true; t0 = Date.now();
    sh.style.transition = 'none';
    try { sh.setPointerCapture(e.pointerId); } catch (er) {}
  });
  sh.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    dy = Math.max(0, e.clientY - startY);
    if (dy > 0) e.preventDefault();
    sh.style.transform = 'translateY(' + dy + 'px)';
  });
  const end = function () {
    if (!dragging) return;
    dragging = false;
    sh.style.transition = 'transform .22s ease';
    /* v223: الشيت ما يقفلش بحركة صغيرة — لازم سحبة واضحة، عشان ما يقفلش وهو بيسكرول */
    const fast = (Date.now() - t0) < 260 && dy > 150;
    sh.style.transform = '';
    if (dy > 230 || fast) { try { closeSheet(); } catch (er) {} }
  };
  sh.addEventListener('pointerup', end);
  sh.addEventListener('pointercancel', end);
  sh.addEventListener('pointerleave', end);
})();
/* ================= install ================= */

function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
}

/* جوه تطبيق الأندرويد؟ التطبيق بيحط window.Mataloub، والمتصفح مابيحطهوش */
/* زر الرجوع في الأندرويد: بنقفل اللي مفتوح الأول، وبعدين نرجّع من الإعدادات، وبعد كده نسيب النظام */
window.mtBack = function () {
  try {
    if (navStack.length) { navPop(); return '1'; }
    /* v282: شباك أو صفحة مفتوحين من غير طبقة تنقل (حصل بعد الاسترجاع) — نقفلهم بدل ما التطبيق يقفل */
    if (ui.sub) { closePageNow(true); return '1'; }
    if (ui.sheet) { closeSheetNow(); return '1'; }
    if (ui.savedPage) { ui.savedPage = false; render(); return '1'; }
    if (ui.tab && ui.tab !== 'today') {
      ui.tab = 'today';
      ui.lastTab = null;
      render(true);
      return '1';
    }
  } catch (e) {}
  return '0';
};

function isAndroidApp() {
  return !!(window.Mataloub && window.Mataloub.outStart);
}

window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredPrompt = e;
  render();
});
window.addEventListener('appinstalled', function () {
  deferredPrompt = null;
  render();
  snack('اتثبت على الشاشة', null);
});

async function doInstall() {
  if (!deferredPrompt) { snack('المتصفح ده مابيعرضش التثبيت — افتح اللينك في كروم واختار «إضافة إلى الشاشة الرئيسية»', null); return; }
  deferredPrompt.prompt();
  try { await deferredPrompt.userChoice; } catch (e) {}
  deferredPrompt = null;
  render();
}

/* ================= notifications ================= */

function notifSupport() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function notifKindOf(it) {
  if (isEvent(it)) return 'event';
  if (it.kind === 'submit') return 'submit';
  if (it.kind === 'exam' || it.kind === 'quiz') return 'exam';
  return 'review';
}

function atHM(base, hm) {
  const parts = String(hm || '').split(':');
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), isNaN(h) ? 0 : h, isNaN(m) ? 0 : m);
}

function inQuietHours(now, q) {
  if (!q || !q.on) return false;
  const f = atHM(now, q.from);
  const t = atHM(now, q.to);
  const mins = now.getHours() * 60 + now.getMinutes();
  const from = f.getHours() * 60 + f.getMinutes();
  const to = t.getHours() * 60 + t.getMinutes();
  if (from === to) return false;
  return from < to ? (mins >= from && mins < to) : (mins >= from || mins < to);
}

function reminderList(items, now) {
  const np = notifPrefs();
  if (inQuietHours(now, np.quiet)) return [];
  const out = [];
  items.forEach(function (it) {
    if (it.done) return;
    const d = parseDue(it.due);
    if (!d) return;
    if (!np.kinds[notifKindOf(it)]) return;
    const day = startOfDay(d);
    const stamp = isoDate(day);
    const eve = atHM(addDays(day, -1), np.eve);
    const morn = atHM(day, np.day);
    const tail = whenText(it) + (it.place ? ' · ' + it.place : '');
    if (now >= eve && now < day) {
      out.push({ key: it.id + '|eve|' + stamp, title: 'بكرة: ' + it.title, body: tail });
    }
    if (now >= morn && now < addDays(day, 1)) {
      out.push({ key: it.id + '|morn|' + stamp, title: 'النهاردة: ' + it.title, body: tail });
    }
  });
  if (np.daily && np.daily.on) {
    const at = atHM(now, np.daily.at);
    if (now >= at && now < addDays(startOfDay(now), 1)) {
      const todays = dailyReview();
      if (todays.length) {
        out.push({
          key: 'daily|' + isoDate(now),
          title: 'مراجعة النهاردة',
          body: todays.length + ' حاجة مستنية · ' + todays[0].subject.title
        });
      }
    }
  }
  return out;
}

async function showReminder(r) {
  if (faceMuted()) return;
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(r.title, {
    body: r.body,
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: r.key,
    dir: 'rtl',
    lang: 'ar',
    actions: [
      { action: 'done', title: 'تم' },
      { action: 'snooze', title: 'غفوة ٣٠ دقيقة' }
    ],
    data: { url: './', route: r.route || '', key: r.key || '' }
  });
}

/* v531: تنبيه التحديث — بيفتح شاشة الإصدار والتحديث */
function updateNotifOnce(ver) {
  try {
    if (!ver) return;
    const key = 'matloub.updNotif';
    if (localStorage.getItem(key) === String(ver)) return;
    if (!document.hidden) return;
    localStorage.setItem(key, String(ver));
    const title = 'في تحديث جديد';
    const body = 'النسخة ' + ver + ' جاهزة — دوس تفتح شاشة التحديث';
    if (isAndroidApp() && window.Mataloub && window.Mataloub.notifyRoute) {
      window.Mataloub.notifyRoute(title, body, 'update');
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body: body, tag: 'matloub-update' });
    }
  } catch (e) {}
}

/* v532: الغفوة — التنبيه اللي اتأجل مش بيرجع قبل وقته، وبعدها يرجع عادي */
function reminderIsFresh(r) {
  if (!r || !r.key || !store) return false;
  if (store.notified && store.notified[r.key]) return false;
  if (!store.snoozeUntil || typeof store.snoozeUntil !== 'object') store.snoozeUntil = {};
  const su = store.snoozeUntil[r.key];
  if (su) {
    if (su > Date.now()) return false;
    delete store.snoozeUntil[r.key];
    if (store.notified) delete store.notified[r.key];
  }
  return true;
}

/* v532: «تم» و«غفوة» اللي اتعلّموا من تنبيه المتصفح (السيرفس ووركر) بيتنفّذوا هنا */
function applySwActions() {
  try {
    if (!store) return false;
    let changed = false;
    const pd = store.pendingDone;
    if (pd && typeof pd === 'object') {
      Object.keys(pd).forEach(function (id) {
        const it = find(id);
        if (it && !it.done) { setDone(id, true, true); changed = true; }
      });
      delete store.pendingDone;
    }
    const sn = store.snooze;
    if (sn && typeof sn === 'object') {
      store.snoozeUntil = store.snoozeUntil || {};
      Object.keys(sn).forEach(function (k) {
        store.snoozeUntil[k] = sn[k];
        if (store.notified) delete store.notified[k];
      });
      delete store.snooze;
      changed = true;
    }
    if (changed) { saveStore(); try { render(); } catch (e) {} }
    return changed;
  } catch (e) { return false; }
}

async function checkReminders(force) {
  if (notifSupport() !== 'granted') return 0;
  if (!store) store = emptyStore();
  if (!store.notified) store.notified = {};
  try { applySwActions(); } catch (eSA) {}
  const due = reminderList(state.items, new Date());
  const fresh = due.filter(function (r) { return reminderIsFresh(r); });
  if (!fresh.length) return 0;
  const limit = force ? 3 : 2;
  for (let i = 0; i < Math.min(limit, fresh.length); i++) {
    try {
      await showReminder(fresh[i]);
      /* v250: كل تنبيه مهمة بيتسجل كمان في مركز الإشعارات والعدّاد */
      try {
        const itId = String(fresh[i].key || '').split('|')[0];
        pushNotif({
          id: 'rem-' + fresh[i].key, ts: Date.now(),
          title: fresh[i].title, body: fresh[i].body || '',
          kind: 'task', priority: 'high',
          target: itId ? { kind: 'item', id: itId } : null
        });
      } catch (e) {}
      store.notified[fresh[i].key] = Date.now();
    } catch (e) {}
  }
  const keys = Object.keys(store.notified);
  if (keys.length > 200) {
    keys.sort(function (a, b) { return store.notified[a] - store.notified[b]; });
    keys.slice(0, keys.length - 200).forEach(function (k) { delete store.notified[k]; });
  }
  saveStore();
  return fresh.length;
}

/* التطبيق بيجدول التنبيهات بنفسه: بنبعتله المواعيد الجاية */
function futureReminders(days) {
  const np = notifPrefs();
  const now = new Date();
  const horizon = addDays(now, days || 7);
  const out = [];
  (state.items || []).forEach(function (it) {
    if (it.done) return;
    const d = parseDue(it.due);
    if (!d) return;
    if (!np.kinds[notifKindOf(it)]) return;
    const day = startOfDay(d);
    const tail = whenText(it) + (it.place ? ' · ' + it.place : '');
    const eve = atHM(addDays(day, -1), np.eve);
    const morn = atHM(day, np.day);
    if (eve > now && eve < horizon && !inQuietHours(eve, np.quiet)) out.push({ at: eve.getTime(), title: 'بكرة: ' + it.title, body: tail, key: it.id + '|eve|' + isoDate(day), route: 'item:' + it.id });
    if (morn > now && morn < horizon && !inQuietHours(morn, np.quiet)) out.push({ at: morn.getTime(), title: 'النهاردة: ' + it.title, body: tail, key: it.id + '|morn|' + isoDate(day), route: 'item:' + it.id });
  });
  if (np.daily && np.daily.on) {
    for (let i = 0; i < (days || 7); i++) {
      const at = atHM(addDays(startOfDay(now), i), np.daily.at);
      if (at > now && at < horizon && !inQuietHours(at, np.quiet)) out.push({ at: at.getTime(), title: 'مراجعة النهاردة', body: 'شوف اللي مستني النهاردة', key: 'daily|' + isoDate(at), route: 'tab:today' });
    }
  }
  out.sort(function (a, b) { return a.at - b.at; });
  return out.slice(0, 60);
}

let pushRemindersTimer = 0;
function pushRemindersToApp() {
  if (!isAndroidApp() || !window.Mataloub || !window.Mataloub.setReminders) return;
  try {
    const list = futureReminders(7).concat(classReminders(7))
      .sort(function (a, b) { return a.at - b.at; })
      .slice(0, 160)
      .map(function (r) { return { at: r.at, title: r.title, body: r.body, key: r.key, alarm: !!r.alarm, route: r.route || '' }; });
    window.Mataloub.setReminders(JSON.stringify(list));
  } catch (e) {}
}
function schedulePushReminders() {
  if (!isAndroidApp()) return;
  clearTimeout(pushRemindersTimer);
  pushRemindersTimer = setTimeout(pushRemindersToApp, 1200);
}

async function enableNotifications() {
  if (!('Notification' in window)) { snack('المتصفح ده مش بيدعم التنبيهات', null); return; }
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  if (perm !== 'granted') { snack('التنبيهات مقفولة · افتحها من إعدادات المتصفح', null); render(); return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    if (reg.periodicSync && reg.periodicSync.register) {
      await reg.periodicSync.register('reminders', { minInterval: 12 * 60 * 60 * 1000 });
    }
  } catch (e) {}
  const n = await checkReminders(true);
  render();
  snack(n ? 'التنبيهات اتفعّلت' : 'التنبيهات اتفعّلت · مفيش حاجة مستحقة دلوقتي', null);
}

async function testNotification() {
  if (notifSupport() !== 'granted') { snack('فعّل التنبيهات الأول', null); return; }
  try {
    await showReminder({ key: 'test|' + Date.now(), title: 'المطلوب مني', body: 'التنبيهات شغالة على الجهاز ده.' });
    snack('اتبعت تنبيه تجريبي', null);
  } catch (e) { snack('مقدرتش أبعت التنبيه', null); }
}

/* ================= snackbar ================= */

function snack(msg, undoFn) {
  /* v490: الرسائل المؤقتة كلها من هنا — توست واحد، ألوان التطبيق، فوق الشريط السفلي، وبينقفل باللمس */
  el.snackText.textContent = msg;
  el.snackUndo.hidden = !undoFn;
  el.snackbar.hidden = false;
  /* v537: زرار + بيختفي والتوست ظاهر — كانوا بيعتمدوا فوق بعض في آخر الشاشة */
  try { document.body.classList.add('has-snack'); } catch (eSK) {}
  const snackHide = function () {
    el.snackbar.hidden = true;
    try { document.body.classList.remove('has-snack'); } catch (eSK2) {}
  };
  el.snackUndo.onclick = function (ev) {
    if (ev) ev.stopPropagation();
    snackHide();
    if (undoFn) undoFn();
  };
  el.snackbar.onclick = function () { snackHide(); clearTimeout(snackTimer); };
  clearTimeout(snackTimer);
  snackTimer = setTimeout(snackHide, undoFn ? 6000 : 3400);
}

/* ================= mutations ================= */

function find(id) {
  for (let i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
  return null;
}

function logBump(delta) {
  if (!store) store = emptyStore();
  if (!store.log) store.log = {};
  const k = dayKey(new Date());
  store.log[k] = Math.max(0, (store.log[k] || 0) + delta);
  if (!store.log[k]) delete store.log[k];
}

function doneLogEnsure() {
  if (!store) store = emptyStore();
  if (!Array.isArray(store.doneLog)) store.doneLog = [];
  const known = {};
  store.doneLog.forEach(function (r) { if (r && r.id) known[r.id] = true; });
  state.items.forEach(function (it) {
    if (it.done && it.doneAt && !known[it.id]) {
      store.doneLog.push({ id: it.id, title: it.title || '', course: it.course || '', kind: it.kind || '', at: it.doneAt });
    }
  });
}

function doneLogAdd(it) {
  if (!store) store = emptyStore();
  if (!Array.isArray(store.doneLog)) store.doneLog = [];
  store.doneLog = store.doneLog.filter(function (r) { return r.id !== it.id; });
  store.doneLog.push({ id: it.id, title: it.title || '', course: it.course || '', kind: it.kind || '', at: it.doneAt || new Date().toISOString() });
}

function doneLogRemove(id) {
  if (!store || !Array.isArray(store.doneLog)) return;
  store.doneLog = store.doneLog.filter(function (r) { return r.id !== id; });
}

function setDone(id, done, animateCard) {
  const it = find(id);
  if (!it) return;
  const before = { done: it.done, doneAt: it.doneAt || '' };
  it.done = done;
  it.doneAt = done ? new Date().toISOString() : '';
  if (done) doneLogAdd(it); else doneLogRemove(it.id);
  logBump(done ? 1 : -1);
  persist();
  try { if (window.FBLog && FBLog.done) FBLog.done(it, done); } catch (eLG) {}
  try { linkTopicDoneFromItem(it, done); } catch (eLK) {}
  try { gradeOnTaskDone(it, done); } catch (eGD) {}
  if (animateCard && done) {
    const card = el.view.querySelector('.card[data-id="' + id + '"]');
    if (card) {
      card.classList.add('is-done', 'is-completing');
      setTimeout(function () { render(); }, 360);
    } else render();
  } else render();
  /* v536: شيت «اللي خلص» لازم يتحدّث كمان، وإلا العنصر يفضل ظاهر بعد ما نشيل تعليمه */
  try { if (ui.sheet === 'detail' || ui.sheet === 'done') renderSheet(); } catch (eDT) {}
  /* v541: لو خلّص حاجة قبل ميعادها بنقولها له صريح — مش بنمنعها */
  let okMsg = 'تمام، اتعلّم خلص';
  if (done) {
    const dDue = parseDue(it.due);
    if (dDue && startOfDay(dDue).getTime() > startOfDay(new Date()).getTime()) {
      okMsg = 'خلصت بدري — اتسجلت في يوم ' + fmtDay(dDue);
    }
  }
  snack(done ? okMsg : 'رجع للجدول', function () {
    const cur = find(id);
    if (!cur) return;
    cur.done = before.done;
    cur.doneAt = before.doneAt;
    if (before.done) doneLogAdd(cur); else doneLogRemove(cur.id);
    logBump(before.done ? 1 : -1);
    persist();
    try { gradeOnTaskDone(cur, before.done); } catch (eGU) {}
    render();
    try { if (ui.sheet === 'detail' || ui.sheet === 'done') renderSheet(); } catch (eGU2) {}
  });
}

/* v360: الحاجة اللي بتتأجل لسبب مش في إيده (كويز، أوفيس آورز) مابقتش تتضاف من جديد:
   الأصل بيفضل في يومه متعلّم «اتنقلت»، ونسخة منه بتنزل الأسبوع اللي بعده في يوم المادة
   بتاعها متعلّمة «منقولة». */
const TT_DAY_NUM = { sat: 6, sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5 };
function courseDayNum(course) {
  const name = String(course || '').trim().toLowerCase();
  if (!name) return -1;
  const keys = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
  for (let i = 0; i < keys.length; i++) {
    const slots = TT_GRID[keys[i]] || [];
    for (let j = 0; j < slots.length; j++) {
      if (String(slots[j].s || '').trim().toLowerCase() === name) return TT_DAY_NUM[keys[i]];
    }
  }
  return -1;
}
function courseStartTime(course) {
  const name = String(course || '').trim().toLowerCase();
  if (!name) return '';
  const keys = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
  for (let i = 0; i < keys.length; i++) {
    const slots = TT_GRID[keys[i]] || [];
    for (let j = 0; j < slots.length; j++) {
      if (String(slots[j].s || '').trim().toLowerCase() === name) return slots[j].from || '';
    }
  }
  return '';
}
/* تاريخ النقل: نفس يوم المادة في الأسبوع اللي بعد أسبوع العنصر */
function moveTargetFor(it) {
  const base = startOfDay(parseDue(it.due) || new Date());
  const wk = Number(prefs && prefs.weekStart != null ? prefs.weekStart : 6);
  const back = ((base.getDay() - wk) % 7 + 7) % 7;
  const wkStart = addDays(base, -back + 7);          /* بداية الأسبوع اللي بعده */
  let day = courseDayNum(it.course);
  if (day < 0) day = base.getDay();
  const off = ((day - wk) % 7 + 7) % 7;
  const target = addDays(wkStart, off);
  const withTime = hasTime(it.due);
  const t = withTime ? hhmm(parseDue(it.due)) : courseStartTime(it.course);
  if (t) {
    const p2 = t.split(':');
    target.setHours(Number(p2[0]) || 0, Number(p2[1]) || 0, 0, 0);
  }
  return { date: target, withTime: !!t };
}
function markMoved(id) {
  const it = find(id);
  if (!it) return;
  if (!it.due) { snack('الحاجة دي ملهاش يوم تتعلّم عليه', null); return; }
  const wasOut = it.moved || '';
  const mt = moveTargetFor(it);
  const copy = Object.assign({}, it);
  copy.id = uid();
  copy.due = isoDue(mt.date, mt.withTime);
  copy.end = '';
  copy.done = false;
  copy.moved = 'in';
  copy.movedFrom = it.due;
  copy.movedOf = it.id;
  delete copy.fresh;
  it.moved = 'out';
  logMove(copy, it.due, copy.due);
  logMove(it, it.due, copy.due);
  state.items.push(copy);
  persist();
  closeSheet();
  render(true);
  snack('اتنقلت لـ ' + fmtDay(mt.date), function () {
    const cur = find(it.id);
    if (cur) { if (wasOut) cur.moved = wasOut; else delete cur.moved; if (Array.isArray(cur.moves)) cur.moves.pop(); }
    state.items = state.items.filter(function (x) { return x.id !== copy.id; });
    persist();
    render();
  });
}

/* v380: سجل التنقلات — كل مرة الحاجة بتتنقل بنسجل من إمتى لإمتى وإمتى */
function logMove(it, fromDue, toDue) {
  if (!it) return;
  const from = String(fromDue || ''), to = String(toDue || '');
  if (from === to) return;
  if (!Array.isArray(it.moves)) it.moves = [];
  it.moves.push({ from: from, to: to, at: new Date().toISOString() });
  if (it.moves.length > 20) it.moves = it.moves.slice(-20);
}
function deferTo(id, target) {
  /* v539: الموعد الثابت مش بيتأجل — ميعاده راح خلاص */
  try { if (isFixed(find(id))) { snack('ده موعد بميعاد ثابت — مينفعش يتأجل', null); return; } } catch (eDF) {}
  const it = find(id);
  if (!it) return;
  const before = { due: it.due || '', end: it.end || '' };
  const withTime = hasTime(it.due);
  const old = parseDue(it.due);
  const nd = startOfDay(target);
  if (withTime && old) nd.setHours(old.getHours(), old.getMinutes(), 0, 0);
  it.due = isoDue(nd, withTime);
  it.end = '';
  logMove(it, before.due, it.due);
  persist();
  render();
  snack('اتأجل لـ ' + fmtDay(nd), function () {
    const cur = find(id);
    if (!cur) return;
    cur.due = before.due;
    cur.end = before.end;
    if (Array.isArray(cur.moves)) cur.moves.pop();
    persist();
    render();
  });
}

function uid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/* ================= sheets ================= */

function draftFrom(it) {
  const d = parseDue(it && it.due);
  return {
    title: it ? it.title : '',
    course: it && it.course ? it.course : (coursesInData()[0] || ''),
    date: d ? isoDate(d) : '',
    time: d && hasTime(it.due) ? hhmm(d) : '',
    note: it ? [it.place, it.note].filter(Boolean).join(' · ') : '',
    priority: it ? it.priority || 'normal' : 'normal',
    kind: it && it.kind ? it.kind : 'task'
  };
}

function openChapterPage(id) {
  ui.reviewChapter = id;
  renderReviewSheet();
  el.sheetWrap.hidden = false;
  el.sheet.scrollTop = 0;
  saveNav();
  if (navTopKind() !== 'chapter') navPushLayer('chapter', function () { ui.reviewChapter = null; renderReviewSheet(); saveNav(); });
}

function closeChapterPage() {
  if (navHas('chapter')) { navPop('chapter'); return; }
  ui.reviewChapter = null;
  renderReviewSheet();
}

/* v358: الدايرة بتكبر وتستقر جوه نافذة الإحصائيات (FLIP) — نفس شكلها بالظبط */
function openMapStats() {
  const from = document.getElementById('ringCount');
  const r0 = from ? from.getBoundingClientRect() : null;
  openSheet('mapstats');
  if (el.sheet) el.sheet.scrollTop = 0;
  const t = document.getElementById('msShape');
  if (!t || !r0 || !r0.width) return;
  t.style.transition = 'none';
  t.style.opacity = '0';
  setTimeout(function () {
    if (!t.isConnected) return;
    const r1 = t.getBoundingClientRect();
    if (!r1.width) return;
    const sc = r0.width / r1.width;
    const dx = (r0.left + r0.width / 2) - (r1.left + r1.width / 2);
    const dy = (r0.top + r0.height / 2) - (r1.top + r1.height / 2);
    t.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    requestAnimationFrame(function () {
      t.style.transition = 'transform .46s cubic-bezier(.2,.8,.25,1), opacity .24s ease';
      t.style.transform = 'translate(0px,0px) scale(1)';
      t.style.opacity = '1';
    });
  }, 340);
}

function openSheet(kind, id) {
  try { document.body.classList.remove('vw-hide-page'); } catch (eSH) {}
  /* v380: الشيت اللي بيتفتح جوه شيت تاني بيرجع للي قبله — الرجوع خطوة خطوة */
  const prevSnap = ui.sheet ? { kind: ui.sheet, editingId: ui.editingId, draft: ui.draft, doneKey: ui.doneKey, reviewSubject: ui.reviewSubject } : null;
  ui.sheet = kind;
  ui.doneKey = kind === 'done' ? (id || '') : '';
  ui.reviewChapter = null;
  if (prevSnap) {
    navPushLayer('sheet', function () {
      ui.sheet = prevSnap.kind; ui.editingId = prevSnap.editingId; ui.draft = prevSnap.draft;
      ui.doneKey = prevSnap.doneKey || ''; ui.reviewSubject = prevSnap.reviewSubject || null;
      ui.confirmDelete = false; renderSheet(); saveNav();
    });
  } else pushSheetHistory();
  if (kind === 'subject') { ui.reviewSubject = id; renderReviewSheet(); showAnimated(el.sheetWrap); saveNav(); return; }
  ui.editingId = id || null;
  ui.confirmDelete = false;
  ui.draft = kind === 'form' ? draftFrom(id ? find(id) : null) : null;
  renderSheet();
  showAnimated(el.sheetWrap);
}

function pushSheetHistory() {
  if (navTopKind() !== 'sheet') navPushLayer('sheet', closeSheetNow);
}

function closeSheetNow() {
  ui.reviewChapter = null;
  ui.sheet = null;
  ui.editingId = null;
  ui.draft = null;
  ui.confirmDelete = false;
  ui.pendingImport = null;
  hideAnimated(el.sheetWrap, 160);
}

function closeSheet() {
  if (navHas('sheet')) { navPop('sheet'); return; }
  closeSheetNow();
}

document.addEventListener('input', function (event) {
  const t = event.target;
  if (t && t.id === 'mngSearch') { ui.mngQ = t.value; mngPaintList(); return; }
  if (t && t.id === 'f-note') {
    t.style.height = 'auto';
    t.style.height = Math.min(220, Math.max(48, t.scrollHeight)) + 'px';
    return;
  }
  if (!t || t.id !== 'impText') return;
  ui.importText = t.value;
  impPaintPreview();
});

document.addEventListener('change', function (event) {
  const t = event.target;
  if (t && t.getAttribute && t.getAttribute('data-scale-l')) {
    const L = t.getAttribute('data-scale-l');
    const F = t.getAttribute('data-field');
    const sc2 = gradeScale().map(function (x) { return Object.assign({}, x); });
    sc2.forEach(function (x) {
      if (x.l !== L) return;
      const v = parseFloat(t.value);
      if (!isFinite(v)) return;
      if (F === 'min') x.min = Math.max(0, Math.min(100, v));
      else x.pts = Math.max(0, Math.min(4, v));
    });
    store.gradeScale = sc2;
    saveStore();
    render();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-gr-w')) {
    const gW = gradeOf(ui.editingId);
    gW.weights[t.getAttribute('data-gr-w')] = Math.max(0, Math.min(100, parseInt(t.value, 10) || 0));
    saveStore();
    renderSheet();
    render();
    return;
  }
  if (t && t.id === 'grTarget') { ui.grTarget = t.value; patchGradeNums(); return; }
  if (t && t.id === 'grWhatIf') {
    const gW = gradeOf(ui.editingId);
    const raw = String(t.value || '').trim();
    gW.whatIf = raw === '' ? null : Math.max(0, Math.min(100, parseFloat(raw)));
    saveStore(); patchGradeNums();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-act') === 'gr-sheet-count') {
    const gS = gradeOf(ui.editingId);
    const n = Math.max(0, Math.min(30, parseInt(t.value, 10) || 0));
    gS.sheets.count = n;
    if (!Array.isArray(gS.sheets.done)) gS.sheets.done = [];
    gS.sheets.done = gS.sheets.done.slice(0, n);
    while (gS.sheets.done.length < n) gS.sheets.done.push(false);
    saveStore();
    if (ui.sheet === 'gr-sheets') { renderSheet(); render(); return; }
    const body = el.sheet.querySelector('.ss-comp[data-k="sheet"] .ss-comp-b') || el.sheet.querySelector('.gc-body');
    if (body) {
      const old = body.querySelector('.sh-grid') || body.querySelector('.mg-empty-line');
      if (old) {
        const box = document.createElement('div');
        box.innerHTML = grChipsHtml(ui.editingId);
        const fresh = box.firstChild;
        old.parentNode.replaceChild(fresh, old);
      }
    }
    patchGradeNums(); render();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-sf')) {
    const gS = gradeOf(ui.editingId);
    const iS = Number(t.getAttribute('data-i')) || 0;
    const recs = grEnsureSheetRecs(gS);
    const fS = t.getAttribute('data-sf');
    if (!recs[iS]) recs[iS] = {};
    recs[iS][fS] = t.value;
    saveStore();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-qf')) {
    const gQ = gradeOf(ui.editingId);
    const idQ = t.getAttribute('data-id');
    const fQ = t.getAttribute('data-qf');
    gQ.quizzes.forEach(function (q) { if (q.id === idQ) q[fQ] = t.value; });
    saveStore();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-mf')) {
    const gM = gradeOf(ui.editingId);
    const fM = t.getAttribute('data-mf');
    const tM = ui.grMark || 'mid';
    if (!gM.marks[tM]) gM.marks[tM] = { score: '', max: '' };
    gM.marks[tM][fM] = t.value;
    saveStore();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-q-id')) {
    const gQ = gradeOf(ui.editingId);
    const idQ = t.getAttribute('data-q-id');
    const fQ = t.getAttribute('data-q-field');
    gQ.quizzes.forEach(function (q) { if (q.id === idQ) q[fQ] = t.value; });
    saveStore(); patchGradeNums(); render();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-mk')) {
    const gM = gradeOf(ui.editingId);
    const kM = t.getAttribute('data-mk');
    const fM = t.getAttribute('data-mk-field');
    if (!gM.marks[kM]) gM.marks[kM] = { score: '', max: '' };
    gM.marks[kM][fM] = t.value;
    saveStore(); patchGradeNums(); render();
    return;
  }
  if (t && t.getAttribute && t.getAttribute('data-cred-for')) {
    setSubjCredits(t.getAttribute('data-cred-for'), t.value);
    snack(t.value ? ('الساعات: ' + t.value) : 'اتشالت الساعات', null);
    return;
  }
  if (!t || t.id !== 'drvFile') return;
  const files = t.files ? Array.prototype.slice.call(t.files) : [];
  t.value = '';
  if (files.length) drvUploadFiles(files);
});

document.addEventListener('click', function (event) {
  const vn = event.target && event.target.closest && event.target.closest('#viewerNote');
  if (vn) {
    if (!currentViewerTopic || !currentViewerSubject) return;
    let pos = null;
    if (currentViewerPages) pos = { page: currentViewerPage };
    else if (currentViewerTime > 0) pos = { t: Math.round(currentViewerTime) };
    openModal({ kind: 'note-new', sid: currentViewerSubject.id, tid: currentViewerTopic.id, pos: pos });
    return;
  }
  const inkBtn = event.target && event.target.closest && event.target.closest('#viewerInk');
  if (inkBtn) { setViewerMode(viewerDraw ? 'read' : 'draw'); return; }
  const cutBtn = event.target && event.target.closest && event.target.closest('#viewerCut');
  if (cutBtn) {
    const wasCut = viewerCut;
    setViewerMode(wasCut ? 'read' : 'cut');
    snack(wasCut ? 'وضع القص اتقفل' : 'اسحب على الجزء اللي عايزه', null);
    return;
  }
  const dotBtn = event.target && event.target.closest && event.target.closest('.ink-dot');
  if (dotBtn) {
    viewerPen = dotBtn.getAttribute('data-ink') || '#e11d48';
    const dots = document.querySelectorAll('.ink-dot');
    for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('is-on', dots[i] === dotBtn);
    return;
  }
  const penBtn = event.target && event.target.closest && event.target.closest('#inkPen');
  if (penBtn) { setInkTool('pen'); snack('القلم شغال — ارسم براحتك', null); return; }
  const markBtn = event.target && event.target.closest && event.target.closest('#inkMark');
  if (markBtn) { setInkTool('mark'); snack('التظليل شغال — اسحب على السطر', null); return; }
  const txtToolBtn = event.target && event.target.closest && event.target.closest('#inkTextTool');
  if (txtToolBtn) { setInkTool('text'); snack('اكتب النص وبعدين المس مكانه في الصفحة', null); return; }
  const undoBtn = event.target && event.target.closest && event.target.closest('#inkUndo');
  if (undoBtn) {
    const pg = inkTargetPage();
    const all = inkGet(pg);
    if (!all.length) { snack('مفيش رسم على الصفحة دي', null); return; }
    all.pop();
    inkSet(pg, all);
    repaintPage(pg);
    snack(all.length ? 'اتشال آخر خط' : 'الصفحة بقت فاضية', null);
    return;
  }
  const clearBtn = event.target && event.target.closest && event.target.closest('#inkClear');
  if (clearBtn) {
    const pg = inkTargetPage();
    inkSet(pg, []);
    repaintPage(pg);
    snack('اتمسح رسم الصفحة', null);
    return;
  }
  const eraseBtn = event.target && event.target.closest && event.target.closest('#inkErase');
  if (eraseBtn) {
    viewerErase = !viewerErase;
    eraseBtn.classList.toggle('is-on', viewerErase);
    snack(viewerErase ? 'الممحاة شغالة — المس الخط عشان يمسح' : 'الممحاة اتقفلت', null);
    return;
  }
  const inkDoneBtn = event.target && event.target.closest && event.target.closest('#inkDone');
  if (inkDoneBtn) { setViewerMode('read'); return; }
  const sfPlain = event.target && event.target.closest && event.target.closest('[data-act="share-file-plain"]');
  if (sfPlain) {
    closeModal();
    shareViewerFullPdf();
    return;
  }
  const sfOrig = event.target && event.target.closest && event.target.closest('[data-act="share-file-orig"]');
  if (sfOrig) {
    closeModal();
    doShareViewer(currentViewerBlob, outNamePlain(currentViewerTopic, currentViewerName || 'file'));
    return;
  }
  const sfPage = event.target && event.target.closest && event.target.closest('[data-act="share-file-page"]');
  if (sfPage) { closeModal(); shareCurrentPage(); return; }
  const sfInk = event.target && event.target.closest && event.target.closest('[data-act="share-file-ink"]');
  if (sfInk) {
    closeModal();
    shareAnnotatedPages();
    return;
  }
  const sh = event.target && event.target.closest && event.target.closest('#viewerShare');
  if (sh) {
    if (!currentViewerBlob) return;
    if (hasInk(currentViewerTopic)) { openModal({ kind: 'share-file', sid: currentViewerSubject ? currentViewerSubject.id : '' }); return; }
    const nm = outName(currentViewerTopic, currentViewerName || 'file');
    if (hasNativeOut()) {
      nativeOut('share', nm, currentViewerBlob.type || 'application/octet-stream', currentViewerBlob);
      return;
    }
    let f = null;
    try { f = new File([currentViewerBlob], nm, { type: currentViewerBlob.type || 'application/octet-stream' }); } catch (e) { f = null; }
    if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f], title: nm }).catch(function () {});
    } else {
      snack('المشاركة مش مدعومة على المتصفح ده', null);
    }
    return;
  }
  const sv = event.target && event.target.closest && event.target.closest('#viewerSave');
  if (sv) {
    if (!currentViewerBlob || !viewerUrl) return;
    if (isImgBlob(currentViewerBlob, currentViewerName)) {
      saveImgToGallery(currentViewerBlob, outName(currentViewerTopic, currentViewerName || 'صورة'), viewerSubjectName());
      return;
    }
    if (hasNativeOut()) {
      const nmSv = outName(currentViewerTopic, currentViewerName || 'file');
      nativeOut('save', nmSv, currentViewerBlob.type || 'application/octet-stream', currentViewerBlob);
      notifyFileSaved(nmSv, 'بيتحفظ في تنزيلات التليفون');
      return;
    }
    const a = document.createElement('a');
    a.href = viewerUrl;
    a.download = outName(currentViewerTopic, currentViewerName || 'file');
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 3000);
    snack('بينزل في مجلد التنزيلات', null);
    return;
  }
  const x = event.target && event.target.closest && event.target.closest('#viewerClose');
  if (!x) return;
  if (navHas('viewer')) { navPop('viewer'); return; }
  closeViewer();
});

window.addEventListener('popstate', function () {
  if (navBackPending > 0) { navBackPending--; return; }
  /* v530: الرجوع وإحنا بنرسم أو بنقتطف كان بيقفل العارض كله. بقى بيخرج من الوضع بس. */
  if (viewerDraw || viewerCut) {
    const wasDraw = viewerDraw;
    setViewerMode('read');
    try { history.pushState({ nav: navStack.length, k: navTopKind() || 'viewer' }, ''); } catch (eB1) {}
    snack(wasDraw ? 'قفلت الرسم — الرسم محفوظ على الصفحة' : 'قفلت المقتطف', null);
    return;
  }
  const top = navStack.pop();
  if (top) { try { top.c(); } catch (e) {} return; }
  /* v282: لو فيه شباك مفتوح من غير طبقة، نقفله بدل ما الرجوع يخرج من التطبيق */
  if (ui.sheet) { closeSheetNow(); return; }
  if (ui.sub) { closePageNow(true); return; }
  if (ui.tab && ui.tab !== 'today') { ui.tab = 'today'; render(); saveNav(); return; }
  /* مفيش حاجة مفتوحة وإحنا في الرئيسية: سيب النظام يتصرف */
});

/* v209: ملفات الحاجة جوه نفس شاشة التعديل */
function taskFilesHtml(courseTitle) {
  const subs = mngSubjects();
  const want = String(courseTitle || '').trim();
  const parts = want.split(/[\/·,،]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  let sub = subs.filter(function (s) { return String(s.title || '').trim() === want; })[0];
  if (!sub) sub = subs.filter(function (s) { const t = String(s.title || '').trim(); return t && parts.some(function (p) { return p && t.indexOf(p) >= 0; }); })[0];
  if (!sub) sub = subs.filter(function (s) { const t = String(s.title || '').trim(); return t && want.indexOf(t) >= 0; })[0];
  if (!sub) return '<div class="sf-note">' + T('مفيش مادة مربوطة بالحاجة دي، فمفيش ملفات.', 'No subject is linked to this task, so there are no files.') + '</div>';
  const tops = (sub.topics || []).filter(function (t) { return t && (t.path || (t.kids || []).length); });
  if (!tops.length) return '<div class="sf-note">' + T('المادة دي لسه ملهاش ملفات.', 'This subject has no files yet.') + '</div>';
  return tops.slice(0, 8).map(function (t) {
    return '<button type="button" class="sf-row" data-act="task-file" data-subject="' + esc(sub.id) + '" data-topic="' + esc(t.id) + '">'
      + '<span class="sf-name" dir="auto">' + esc(t.title || baseName(t.path) || 'ملف') + '</span>'
      + '<span class="sf-go">' + T('افتح', 'Open') + '</span></button>';
  }).join('') + (tops.length > 8 ? '<div class="sf-note">' + T('و', 'and ') + (tops.length - 8) + T(' كمان في تبويب المراجعة', ' more in the Review tab') + '</div>' : '');
}
/* ================= v218: ضغطة الزرار — دايرة لون بتتوسع من مكان اللمس ================= */
try {
  document.addEventListener('pointerdown', function (e) {
    try {
      const b = e.target && e.target.closest ? e.target.closest('button, .btn, .mini, .chip, .tab, .set-row.tap-row, .idle-main') : null;
      if (!b || b.disabled) return;
      if (document.documentElement.classList.contains('noanim')) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const r = b.getBoundingClientRect();
      const size = Math.round(Math.max(r.width, r.height) * 2.2);
      const d = document.createElement('span');
      d.className = 'rip';
      d.style.width = size + 'px';
      d.style.height = size + 'px';
      d.style.left = Math.round(e.clientX - r.left) + 'px';
      d.style.top = Math.round(e.clientY - r.top) + 'px';
      b.appendChild(d);
      setTimeout(function () { try { if (d.parentNode) d.parentNode.removeChild(d); } catch (err) {} }, 470);
    } catch (err) {}
  }, { passive: true });
} catch (e) {}

/* ================= v213: تسجيل صوتي جوه التطبيق ================= */
const VN_KEY = 'matloub.voicenotes';
/* الإرسال مقفول لحد ما مسار التوصيل يتأكد — النص بيتحفظ على الجهاز على طول */
const VN_SEND_ON = false;
function vnAll() { try { const a = JSON.parse(localStorage.getItem(VN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function vnSave(a) { try { localStorage.setItem(VN_KEY, JSON.stringify((a || []).slice(0, 200))); } catch (e) {} }
function vnAdd(text) {
  const a = vnAll();
  const id = 'vn-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  a.unshift({ id: id, text: text, at: new Date().toISOString(), sent: false });
  vnSave(a);
  return id;
}
function vnErrMsg(code) {
  const c = String(code || '');
  if (c === 'perm') return 'محتاج إذن المايك عشان أسجل. من إعدادات الموبايل: التطبيقات ← التطبيق ← الأذونات ← الميكروفون ← السماح.';
  if (c === 'empty') return 'مسعتش كلام. قرّب الموبايل من بقك وجرّب تاني.';
  if (c === '7') return 'مسعتش الكلام بوضوح. جرّب تاني في مكان أهدى.';
  if (c === '6') return 'مفيش كلام اتسجل. اضغط ابدأ التسجيل واتكلم على طول.';
  if (c === '12' || c === '13' || c === '15') return 'التحويل بالعربي مش متاح على الجهاز. نزّل حزمة العربي من إعدادات جوجل (الإدخال الصوتي ← تنزيل اللغات) أو وصّل نت وجرّب تاني.';
  if (c === '1' || c === '2' || c === '3') return 'التحويل محتاج نت، أو حزمة العربي أوفلاين مش منزّلة على الجهاز. نزّلها من إعدادات جوجل (الإدخال الصوتي ← تنزيل اللغات) أو وصّل نت.';
  if (c === '9') return 'المايك مرفوض من النظام. فعّل إذن الميكروفون للتطبيق من إعدادات الموبايل.';
  if (c === 'start') return 'التعرف على الكلام مش شغال على الجهاز. اتأكد إن تطبيق جوجل متحدّث، أو جرّب والنت موصول.';
  return 'التسجيل وقف. جرّب تاني.';
}
function vnUi(state, text, err) {
  ui.voiceState = state || 'idle';
  if (typeof text === 'string') ui.voiceText = text;
  if (typeof err !== 'undefined') ui.voiceErr = err || '';
  try { if (ui.sheet === 'voice') renderSheet(); } catch (e) {}
}
window.__mtVoice = function (text, err) {
  if (err) { vnUi('err', '', vnErrMsg(err)); return; }
  const t = String(text || '').trim();
  if (!t) { vnUi('err', '', vnErrMsg('empty')); return; }
  vnUi('done', t, '');
};
/* ================= v373: تسجيل صوتي بيشتغل فعلًا =================
   Web Speech/native مش موجودين على موباه (مفيش باك عربي)، فالتسجيل كان بيقف عند
   «التعرف على الكلام مش شغال». دلوقتي بنسجّل بـMediaRecorder، ونحفظ المقطع في
   المكتبة على الجهاز، ونعرضه يتسمع. النص بيتكتب بالإيد — مفيش طريق مسدود ولا صوت بيضيع. */
let vnRec = null, vnChunks = [], vnTick = null, vnRecStart = 0, vnTries = 0;
function vnMMSS(s) { s = Math.max(0, Math.round(s || 0)); return (s < 600 ? '0' : '') + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
function vnClipKey(id) { return 'voice:' + id; }
function vnSavedList() { try { return JSON.parse(localStorage.getItem('matloub.voiceSaved') || '[]') || []; } catch (e) { return []; } }
function vnSavedSave(a) { try { localStorage.setItem('matloub.voiceSaved', JSON.stringify(a.slice(0, 12))); } catch (e) {} }
function vnCanRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
async function vnRecordStart() {
  ui.voiceErr = '';
  if (!vnCanRecord()) {
    /* جهاز قديم/متصفح من غير MediaRecorder: بنجرّب المسار القديم بدل ما نسدّ الطريق */
    try { if (window.Mataloub && window.Mataloub.startVoice) { ui.voiceState = 'rec'; renderSheet(); window.Mataloub.startVoice(); return; } } catch (e) {}
    vnUi('err', '', 'التسجيل مش مدعوم على الجهاز ده. اكتب اللي عايزه في المربع تحت — مش هيضيع حاجة.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    vnTries = 0;
    vnChunks = [];
    /* v442: تسجيل خفيف — 24 كيلوبت أوبوس بدل 126 الافتراضي (٥ أضعاف أصغر)،
       وبحد أقصى ٣ دقايق عشان مايتحولش لملف ضخم على تليفون ضعيف. */
    let mr = null;
    try {
      mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 });
    } catch (eOpt) {
      try { mr = new MediaRecorder(stream, { audioBitsPerSecond: 24000 }); }
      catch (eOpt2) { mr = new MediaRecorder(stream); }
    }
    vnRec = mr;
    vnRecStart = Date.now();
    if (vnTick) { clearInterval(vnTick); vnTick = null; }
    vnTick = setInterval(function () {
      const secs = Math.floor((Date.now() - vnRecStart) / 1000);
      const lbl = document.getElementById('vnMicLabel');
      if (lbl) lbl.textContent = 'بسمعك… ' + vnMMSS(secs);
      const tm = document.getElementById('vnTimer');
      if (tm) tm.textContent = 'بيسجّل ' + vnMMSS(secs) + ' · بيقف لوحده عند 03:00';
      if (secs >= 180) { try { clearInterval(vnTick); } catch (e3) {} vnTick = null; vnStopRec(); }
    }, 500);
    mr.ondataavailable = function (e) { if (e.data && e.data.size) vnChunks.push(e.data); };
    mr.onstop = function () {
      try { if (vnTick) { clearInterval(vnTick); vnTick = null; } } catch (e0) {}
      try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e2) {} }); } catch (e1) {}
      vnRec = null;
      const type = (vnChunks[0] && vnChunks[0].type) || 'audio/webm';
      const blob = new Blob(vnChunks, { type: type });
      vnChunks = [];
      if (!blob.size) { vnUi('err', '', 'التسجيل طلع فاضي. جرّب تاني أو اكتب النص.'); return; }
      vnKeepClip(blob);
    };
    mr.start();
    ui.voiceState = 'rec';
    renderSheet();
  } catch (e) {
    const nm = String((e && e.name) || '');
    const denied = (nm === 'NotAllowedError' || nm === 'SecurityError');
    /* v445: في تطبيق الأندرويد أول طلب بيتبعت لنظام الموبايل ويرجع مرفوض في نفس اللحظة،
       فالطلب التاني بينجح لو هو وافق. بنجرّب تاني لوحدنا بدل ما نعرض رسالة رفض كاذبة. */
    if (denied && vnTries < 1) {
      vnTries++;
      ui.voiceState = 'opening'; ui.voiceErr = '';
      try { if (ui.sheet === 'voice') renderSheet(); } catch (e2) {}
      await new Promise(function (r) { setTimeout(r, 900); });
      vnRecordStart();
      return;
    }
    vnTries = 0;
    const msg = denied
      ? 'المايك مرفوض. فعّل إذن الميكروفون للتطبيق من إعدادات الموبايل، أو اكتب النص في المربع.'
      : 'مقدرتش أفتح المايك (' + (nm || 'error') + '). اكتب النص في المربع — مش هيضيع حاجة.';
    vnUi('err', '', msg);
  }
}
function vnStopRec() {
  try { if (vnRec && vnRec.state !== 'inactive') { vnRec.stop(); return; } } catch (e) {}
  vnRec = null;
  ui.voiceState = 'idle';
  renderSheet();
}
async function vnKeepClip(blob) {
  const id = 'v' + Date.now();
  /* v442: الحفظ بيبان على الشاشة — «بيتحفظ» وبعدها «اتحفظ»، ولو فشل بيقول السبب */
  ui.voiceState = 'saving';
  ui.voiceErr = '';
  try { if (ui.sheet === 'voice') renderSheet(); } catch (e) {}
  let saved = false;
  const t0 = Date.now();
  try { await filePut(vnClipKey(id), blob); saved = true; } catch (e) { ui.voiceErr = 'مقدرتش أحفظ التسجيل على الجهاز (يمكن المساحة مليت). جرّب تسجيل أقصر.'; }
  const list = vnSavedList();
  list.unshift({ id: id, at: Date.now(), size: blob.size, saved: saved });
  vnSavedSave(list);
  if (ui.voiceClipUrl) { try { URL.revokeObjectURL(ui.voiceClipUrl); } catch (e) {} }
  ui.voiceClipUrl = URL.createObjectURL(blob);
  ui.voiceClipId = id;
  ui.voiceState = 'done';
  if (saved) ui.voiceErr = '';
  renderSheet();
  snack(saved ? ('التسجيل اتحفظ (' + Math.max(1, Math.round(blob.size / 1024)) + ' كيلو في ' + Math.max(1, Math.round((Date.now() - t0) / 100) / 10) + ' ثانية)') : 'التسجيل جاهز — اسمعه واكتب اللي قلته', null);
}
async function vnPlayClip(id) {
  try {
    const blob = await new Promise(function (res, rej) {
      const tx = db.transaction(DB_FILES, 'readonly');
      const rq = tx.objectStore(DB_FILES).get(vnClipKey(id));
      rq.onsuccess = function () { res(rq.result || null); };
      rq.onerror = function () { rej(rq.error); };
    });
    if (!blob) { snack('التسجيل ده مش موجود على الجهاز', null); return; }
    const u = URL.createObjectURL(blob);
    const au = new Audio(u);
    au.onended = function () { try { URL.revokeObjectURL(u); } catch (e) {} };
    au.play().catch(function () { snack('مقدرتش أشغّل التسجيل', null); });
  } catch (e) { snack('مقدرتش أشغل التسجيل', null); }
}
function vnStart() {
  if (ui.voiceState === 'rec' && vnRec) { vnStopRec(); return; }
  vnRecordStart();
  return;
  /* المسار القديم (Web Speech) تحت — بيتنفّذ بس لو vnCanRecord رجّع false في vnRecordStart */
}
function vnStartLegacy() {
  ui.voiceErr = '';
  ui.voiceState = 'rec';
  renderSheet();
  try { if (window.Mataloub && window.Mataloub.startVoice) { window.Mataloub.startVoice(); return; } } catch (e) {}
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { vnUi('err', '', 'التسجيل شغال جوه تطبيق الأندرويد. المتصفح ده مفيهوش تعرف على الكلام.'); return; }
  try {
    const r = new SR();
    r.lang = 'ar-EG'; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
    r.onresult = function (ev) {
      let t = '';
      try { t = ev.results[0][0].transcript || ''; } catch (e) {}
      window.__mtVoice(t, t ? '' : 'empty');
    };
    r.onerror = function (ev) {
      const e = (ev && ev.error) || '';
      window.__mtVoice('', e === 'no-speech' ? '6' : (e === 'not-allowed' ? '9' : '2'));
    };
    r.start();
  } catch (e) { vnUi('err', '', vnErrMsg('start')); }
}
async function vnFlush() {
  if (!VN_SEND_ON) return;
  const u = syncUrlGet();
  if (!u) return;
  let dev = '';
  try { dev = ((syncPayload() || {}).device || {}).id || ''; } catch (e) {}
  const a = vnAll();
  let changed = false;
  for (let i = a.length - 1; i >= 0; i--) {
    const n = a[i];
    if (!n || n.sent) continue;
    /* v442: كل محاولة ليها سقف ١٥ ثانية، و٣ محاولات، وبعدها الحالة «فشل» —
       عشان مايفضلش حاجة عالقة على «بيتبعت» للأبد. */
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        const timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (eA) {} }, 15000);
        let res = null;
        try {
          res = await fetch(u, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'note', key: syncKeyGet(), device: dev, id: n.id, text: n.text, at: n.at }),
            signal: ctl ? ctl.signal : undefined
          });
        } finally { clearTimeout(timer); }
        const txt = await res.text();
        let j = null;
        try { j = JSON.parse(txt); } catch (e) {}
        if (res.ok && j && j.ok) { n.sent = true; n.state = 'sent'; ok = true; changed = true; }
        else if (attempt === 3) { n.state = 'failed'; changed = true; }
      } catch (e) {
        if (attempt === 3) { n.state = 'failed'; changed = true; }
        else { await new Promise(function (r) { setTimeout(r, 700 * attempt); }); }
      }
    }
  }
  if (changed) vnSave(a);
}
window.addEventListener('online', function () { vnFlush(); });

/* v445: رجع من إعدادات الموبايل؟ نتأكد من الإذن لوحدنا ونشيل رسالة الرفض من غير reload */
function vnMicState() {
  return new Promise(function (res) {
    try {
      if (!navigator.permissions || !navigator.permissions.query) { res('unknown'); return; }
      navigator.permissions.query({ name: 'microphone' }).then(function (s) { res(s && s.state ? s.state : 'unknown'); })
        .catch(function () { res('unknown'); });
    } catch (e) { res('unknown'); }
  });
}
async function vnRecheckMic() {
  if (ui.sheet !== 'voice') return;
  if (!ui.voiceErr || !/المايك مرفوض/.test(ui.voiceErr)) return;
  const st = await vnMicState();
  if (st === 'granted') {
    ui.voiceErr = '';
    ui.voiceState = 'idle';
    try { renderSheet(); } catch (e) {}
    snack('إذن المايك اتفعّل — دوس ابدأ التسجيل', null);
    return;
  }
  /* الإذن ممكن يبقى متفعّل من غير ما المتصفح يقول — بنجرّب المايك نفسه مرة واحدة بهدوء */
  if (st !== 'denied') {
    try {
      const s2 = await navigator.mediaDevices.getUserMedia({ audio: true });
      try { s2.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      ui.voiceErr = '';
      ui.voiceState = 'idle';
      try { renderSheet(); } catch (e) {}
    } catch (e) {}
  }
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible') { setTimeout(vnRecheckMic, 350); }
});
window.addEventListener('focus', function () { setTimeout(vnRecheckMic, 350); });

function renderSheet() {
  if (!ui.sheet) return;
  /* v537: فصل الحساب بقى باختيار — يمسح نسخة الجهاز ولا يسيبها */
  /* v543: أيام فاتت — قايمة بالأيام اللي قبل النهاردة اللي فيها حاجات، تدوس يوم يفتحه */
  if (ui.sheet === 'past-days') {
    const today0 = startOfDay(new Date());
    const map = {};
    (state.items || []).forEach(function (it) {
      const d = parseDue(it.due);
      if (!d) return;
      const k = isoDate(startOfDay(d));
      if (k >= isoDate(today0)) return;
      if (!map[k]) map[k] = { n: 0, open: 0 };
      map[k].n++;
      if (!it.done) map[k].open++;
    });
    const keys = Object.keys(map).sort().reverse().slice(0, 30);
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>أيام فاتت<span class="count">${keys.length}</span></h2>
      ${keys.length ? keys.map(function (k) {
        const d = parseDue(k);
        const r = map[k];
        return '<button type="button" class="past-row" data-act="past-open" data-key="' + esc(k) + '">'
          + '<span>' + esc(fmtDay(d)) + (r.open ? ' <small>· ' + r.open + ' مفتوح</small>' : '') + '</span>'
          + '<span class="pr-n">' + r.n + '</span></button>';
      }).join('') : '<div class="nt-empty">مفيش أيام قبل النهاردة فيها حاجات</div>'}
      <div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>`;
    return;
  }
  if (ui.sheet === 'signout') {
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>فصل الحساب</h2>
      <div class="m-sub">اختار هيحصل إيه في نسخة الجهاز.</div>
      <button type="button" class="btn danger so-btn" data-act="signout-now">افصل وامسح بيانات الجهاز</button>
      <div class="so-note">بنرفع كل حاجة على حسابك ونتأكد إنها اتحفظت هناك الأول، وبعدها نمسح نسخة الجهاز.</div>
      <button type="button" class="btn ghost so-btn" data-act="signout-keep">افصل وسيب البيانات على الجهاز</button>
      <div class="so-note">بياناتك تفضل زي ما هي على التليفون، ومش هتترفع على حسابك لحد ما تسجّل دخول تاني.</div>
      <div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button></div>`;
    return;
  }
  if (ui.sheet === 'goal') {
    const goal = dailyGoal();
    const done = todayDoneCount();
    const pct = Math.min(100, Math.round((done / goal) * 100));
    const streak = streakDays();
    const line = done >= goal ? 'خلصت هدف النهاردة' : (done ? 'فاضل ' + (goal - done) + ' على هدف النهاردة' : 'هدف النهاردة ' + goal + ' حاجات');
    const sub = streak > 1 ? 'سلسلة ' + streak + ' أيام ورا بعض' : 'أول حاجة النهاردة بتبدأ السلسلة';
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>هدف النهاردة</h2>
      <div class="goal-card${done >= goal ? ' is-done' : ''}">
        <div class="goal-row"><div class="goal-num">${done}<span>/${goal}</span></div>
        <div class="goal-txt"><b>${esc(line)}</b><small>${esc(sub)}</small></div></div>
        <div class="goal-bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>`;
    return;
  }
  if (ui.sheet === 'done') {
    const dm = (typeof doneMapCache !== 'undefined' && doneMapCache) ? doneMapCache : {};
    const key = ui.doneKey || '';
    const rows = dm[key] || [];
    /* v457: الأيام اللي فاتت بتتعرض من السجل المحفوظ بتاعها، مش من حالة العناصر الحالية */
    const snapRec = (store && store.days && store.days[key] && key !== daySnapKey()) ? store.days[key] : null;
    if (snapRec && Array.isArray(snapRec.items) && snapRec.items.length) {
      const sRows = snapRec.items;
      el.sheet.innerHTML = `
        <div class="sheet-grab"></div>
        <h2>سجل اليوم<span class="count">${sRows.length}</span></h2>
        <div class="dlog-row dlog-head"><span>الحاجة</span><span>الحالة</span></div>
        <div class="dlog-list">${sRows.map(function (r) {
          return '<div class="dlog-row"><span class="dlog-t">' + esc(r.title) + (r.course ? '<small>' + esc(r.course) + '</small>' : '') + '</span>'
            + '<span class="dlog-s' + (r.done ? ' is-done' : '') + '">' + (r.done ? 'تم ✓' : 'لم يتم') + '</span></div>';
        }).join('')}</div>
        <div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>`;
      return;
    }
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>اللي خلص<span class="count">${rows.length}</span></h2>
      <div class="day-done-list">${rows.length ? rows.map(function (it, i) { return cardHtml(it, i); }).join('') : '<div class="nt-empty">مفيش حاجة خلصت هنا لسه</div>'}</div>
      <div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>`;
    return;
  }
  if (ui.sheet === 'mapstats') {
    /* v489: الشيت اتعاد بناؤه: كل حقيقة مرة واحدة، كروت زي باقي التطبيق، ومن غير مساحة ميتة */
    const c = loadMapCounts();
    const doneAll = (state.items || []).filter(function (i) { return i.done; }).length;
    const openN = Math.max(0, c.total - doneAll);
    const goal = dailyGoal();
    const done = todayDoneCount();
    const pctG = Math.min(100, Math.round((done / goal) * 100));
    const streak = streakDays();
    const todayBig = c.todayTotal ? (c.todayDone + '/' + c.todayTotal) : '0';
    const todaySub = c.todayTotal ? (c.today ? 'فاضل ' + c.today : 'كله خلص') : 'مفيش مستحق';
    const goalLine = done >= goal ? 'خلصت هدف النهاردة' : (done ? 'فاضل ' + (goal - done) + ' على هدف النهاردة' : 'هدف النهاردة ' + goal + ' حاجات');
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="ms-head">
        <div class="ms-shape" id="msShape">${shapeSvgHtml('ms')}</div>
        <div class="ms-sum">
          <div class="ms-big">${doneAll}<span>/${c.total}</span></div>
          <div class="ms-cap">مهمة خلصت</div>
          ${c.essential ? `<div class="ms-chip">${c.essential} أساسية لسه مفتوحة</div>` : ''}
        </div>
      </div>
      <div class="ms-grid">
        <div class="ms-cell"><b>${todayBig}</b><span>النهاردة · ${esc(todaySub)}</span></div>
        <div class="ms-cell"><b>${openN}</b><span>لسه مفتوحة</span></div>
        <div class="ms-cell"><b>${streak}</b><span>${streak === 1 ? 'يوم ورا بعضه' : 'أيام ورا بعض'}</span></div>
      </div>
      <div class="goal-card${done >= goal ? ' is-done' : ''} ms-goal">
        <div class="goal-row"><div class="goal-num">${done}<span>/${goal}</span></div>
        <div class="goal-txt"><b>${esc(goalLine)}</b><small>${streak > 1 ? 'سلسلة ' + streak + ' أيام' : 'أول حاجة النهاردة بتبدأ السلسلة'}</small></div></div>
        <div class="goal-bar"><i style="width:${pctG}%"></i></div>
      </div>
      <div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>`;
    paintMapShape();
    return;
  }
  if (ui.sheet === 'voice') {
    const st = ui.voiceState || 'idle';
    const rec = st === 'rec';
    const txt = ui.voiceText || '';
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>سجّل وأنا أضيفها</h2>
      <div class="note-box"><b>اتكلم عادي</b>التسجيل بيتحفظ على جهازك وتقدر تسمعه في أي وقت. تحويل الصوت لنص بالعربي مش متاح على الموبايل ده، فاكتب اللي قلته في المربع تحت وأنا أضيفه — التسجيل نفسه مش بيضيع.</div>
      <button type="button" class="btn primary vn-mic${rec ? ' is-rec' : ''}" data-act="voice-start"><svg viewBox="0 0 24 24" aria-hidden="true" class="vn-ic"><path d="M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span id="vnMicLabel">${rec ? 'بسمعك… اتكلم' : (st === 'opening' ? 'بفتح المايك…' : 'ابدأ التسجيل')}</span></button>
      ${rec ? '<div class="vn-timer" id="vnTimer">بيسجّل · بيقف لوحده عند 03:00</div>' : ''}
      ${st === 'saving' ? '<div class="vn-timer">بيتحفظ على الجهاز…</div>' : ''}
      ${ui.voiceErr ? `<div class="vn-err">${esc(ui.voiceErr)}</div>
        ${/المايك مرفوض/.test(ui.voiceErr) ? '<div class="vn-fix"><button type="button" class="btn ghost" data-act="voice-retry">جرّب المايك تاني</button>'
          + ((window.Mataloub && window.Mataloub.openAppSettings) ? '<button type="button" class="btn ghost" data-act="voice-settings">افتح إعدادات التطبيق</button>' : '')
          + '</div>' : ''}` : ''}
      ${ui.voiceClipUrl ? `<div class="vn-clip"><audio controls src="${esc(ui.voiceClipUrl)}"></audio><small>التسجيل الأخير — اسمعه واكتب اللي قلته تحت</small></div>` : ''}
      ${(function () {
        const list = vnSavedList();
        if (!list.length) return '';
        return '<div class="vn-saved"><b>تسجيلاتك على الجهاز</b>' + list.slice(0, 5).map(function (c) {
          const d = new Date(c.at);
          return '<button type="button" class="vn-row" data-act="voice-play" data-id="' + esc(c.id) + '"><span class="vn-play">▶</span>'
            + '<span class="vn-meta">' + esc(fmtDay(d) + ' ' + ampm(d)) + ' · ' + Math.max(1, Math.round((c.size || 0) / 1024)) + ' كيلو</span></button>';
        }).join('') + '</div>';
      })()}
      <label class="field"><span>النص</span><textarea id="vn-text" rows="3" placeholder="هيظهر هنا اللي هتقوله…">${esc(txt)}</textarea></label>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="voice-send"${txt.trim() ? '' : ' disabled'}>ابعت</button>
        <button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>
      </div>`;
    return;
  }
  if (ui.sheet === 'text-import') {
    const lastIds = (store && store.meta && store.meta.lastImport && store.meta.lastImport.ids) || [];
    const aliveLast = lastIds.filter(function (idI) { return !!find(idI); });
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>إضافة من نص</h2>
      <div class="note-box"><b>الصق هنا اللي وصل لك</b>كل سطر حاجة: <b>العنوان | التاريخ والساعة | المادة | ملاحظة</b>. ولو وصلك JSON من أي مساعد تاني، الصقه زي ما هو. كل حاجة بتتضاف بتتوسم «من المساعد» وتقدر ترجعها بزرار واحد.</div>
      <label class="field"><span>النص</span><textarea id="impText" rows="5" placeholder="تسليم شيت 7 | 2026-12-15 14:30 | فيزياء | مع مجموعة 2">${esc(ui.importText || '')}</textarea></label>
      <div id="impPreview"></div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" id="impAdd" data-act="imp-add" disabled>أضيف</button>
        <button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>
      </div>
      ${aliveLast.length ? '<button type="button" class="btn ghost imp-undo" data-act="imp-undo">تراجع عن آخر استيراد (' + aliveLast.length + ')</button>' : ''}`;
    impPaintPreview();
    return;
  }
  if (ui.sheet === 'detail') {
    const it = ui.editingId ? find(ui.editingId) : null;
    if (!it) { el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>الحاجة مش موجودة</h2><div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>'; return; }
    const dDue = parseDue(it.due);
    const endTxt = it.end ? hhmm(new Date(it.end)) : '';
    const late = isLate(it);
    const sc = subjectColor(it.course);
    const stateCls = it.done ? ' is-done' : (late ? ' is-late' : '');
    const stateTxt = it.done ? 'خلصت' : (late ? 'متأخرة' : 'مفتوحة');
    const whenMain = dDue ? whenText(it).split(' · ')[0] : 'من غير ميعاد';
    const whenTime = dDue ? [whenText(it).split(' · ')[1], endTxt].filter(Boolean).join(' — ') : '';
    const blocks = [];
    if (it.place) blocks.push(['place', 'المكان', it.place]);
    if (it.note) blocks.push(['note', 'ملاحظة', it.note]);
    if (it.done) blocks.push(['done', 'خلصت في', doneWhenText(it)]);
    if (it.src === 'assistant') blocks.push(['asst', 'المصدر', 'اتضافت من المساعد']);
    const ICO = {
      place: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/>',
      note: '<path d="M6 4h9l3 3v13H6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 10h6M9 14h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
      done: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.5 12.2l2.4 2.4 4.6-4.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
      asst: '<path d="M12 4l1.9 4.1 4.6.6-3.4 3.1.9 4.5L12 14.2 8 16.3l.9-4.5L5.5 8.7l4.6-.6z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
    };
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="dt-hero" style="--sc:${sc}">
        <div class="dt-hero-top">
          <span class="dt-pill${stateCls}">${esc(stateTxt)}</span>
          ${it.priority === 'high' ? '<span class="dt-pill prio">أولوية عالية</span>' : ''}
        </div>
        <h2 class="dt-title">${esc(it.title)}</h2>
        <div class="dt-when${late ? ' is-late' : ''}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.6V12l3 1.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          <b>${esc(whenMain)}</b>${whenTime ? '<span>' + esc(whenTime) + '</span>' : ''}
        </div>
      </div>
      <div class="dt-chips">
        ${it.course ? '<span class="dt-chip sub" style="--sc:' + sc + '">' + esc(it.course) + '</span>' : ''}
        <span class="dt-chip">${esc(KINDS[it.kind] || 'مهمة')}</span>
        <span class="dt-chip">أولوية ${esc(PRIOS[it.priority || 'normal'])}</span>
        ${it.src === 'assistant' ? '<span class="dt-chip asst">من المساعد</span>' : ''}
        ${gradeLinkChipHtml(it)}
      </div>
      ${blocks.length ? '<div class="dt-blocks">' + blocks.map(function (b) {
        return '<div class="dt-block dt-b-' + b[0] + '"><span class="dt-bi"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICO[b[0]] + '</svg></span>'
          + '<div class="dt-bt"><small>' + b[1] + '</small><b dir="auto">' + (b[0] === 'note' ? linkNote(b[2]) : esc(b[2])) + '</b></div></div>';
      }).join('') + '</div>' : ''}
      ${movesHtml(it)}
      <div class="dt-acts dt-acts-one">
        <button type="button" class="btn primary dt-ico-btn" data-act="dt-edit" aria-label="تعديل"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="1.9"/></svg></button>
        <button type="button" class="btn ghost dt-ico-btn dt-del-btn" data-act="dt-del" data-id="${esc(it.id)}" aria-label="حذف"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        ${isFixed(it) ? '' : `<button type="button" class="btn ghost" data-act="defer-open" data-id="${esc(it.id)}">اتأجل</button>`}
        <button type="button" class="btn ghost" data-act="sheet-close">تمام</button>
      </div>
      ${relFilesList(it).length ? '<div class="dt-files-card">'
        + '<div class="dt-files-head"><span class="dt-fi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6l2 2h8v9a1 1 0 0 1-1 1H4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></span><b>ملفات ليها علاقة</b><span class="dt-files-n">' + relFilesList(it).length + '</span></div>'
        + relFilesHtml(it) + '</div>' : ''}`;
    return;
  }
  if (ui.sheet === 'mng-add') {
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>مادة جديدة</h2>
      <label class="field"><span>اسم المادة</span><input class="m-input" id="mngNewSub" type="text" placeholder="مثال: فيزياء" autocomplete="off"></label>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="mng-sub-add">أضف المادة</button>
        <button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>
      </div>`;
    return;
  }
  if (ui.sheet === 'whatsnew') {
    const uW = updState();
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>إيه الجديد</h2>
      <div class="m-sub">${uW.avail ? 'في تحديث جديد جاهز' : 'التطبيق اللي عندك على آخر حاجة'}</div>
      <div id="wnBody"><div class="wn-load">بجيب التفاصيل…</div></div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="${uW.avail ? 'update-apply' : 'update-check'}">${uW.avail ? 'حدّث' : 'شوف التحديث'}</button>
        <button type="button" class="btn ghost" data-act="sheet-close">بعدين</button>
      </div>`;
    wnLoad();
    return;
  }
  if (ui.sheet === 'grade-weights') {
    const e = subjById(ui.editingId);
    const g = gradeOf(ui.editingId);
    const cwSum = CW_TYPES.reduce(function (a, t) { return a + (Number(g.weights[t]) || 0); }, 0);
    const fSum = Number(g.weights.final) || 0;
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>أوزان المادة</h2>
      <div class="m-sub" dir="auto">${esc(e ? e.title : '')}</div>
      <div class="gr-w">${GRADE_TYPES.map(function (t) {
        return '<label class="gr-wi"><span>' + esc(gradeLabelOf(g, t)) + '</span><input type="number" min="0" max="100" value="' + (Number(g.weights[t]) || 0) + '" data-gr-w="' + t + '"></label>';
      }).join('')}</div>
      <div class="gr-wsum${cwSum === 50 ? ' ok' : ''}">أعمال السنة: ${cwSum} من 50${cwSum === 50 ? ' ✓' : ''} · الفاينل: ${fSum} من 50</div>
      <div class="gr-hint">المجموع = أعمال السنة (من 50) + الفاينل (من 50).</div>
      <div class="gr-hint">الميدتيرم: الدرجة الخام من 20، ومساهمتها في المجموع بتتقفل عند 12. طريقة التحويل (نسبة 20 لـ12) دي فهمك، مش نص مؤكد من اللائحة.</div>
      <div class="gr-sec"><b>الكويز المعيد</b>
        <div class="seg gr-mode">
          <button type="button" data-act="gr-quizmode" data-v="best" class="${g.quizMode === 'best' ? 'is-on' : ''}">أعلى درجة تحل محل التانية</button>
          <button type="button" data-act="gr-quizmode" data-v="all" class="${g.quizMode !== 'best' ? 'is-on' : ''}">كل كويز بدرجته</button>
        </div>
        <div class="gr-need-note">«أعلى درجة» بتجمع الكويزات اللي بنفس الاسم وتاخد الأعلى.</div>
      </div>
      <div class="sheet-actions"><button type="button" class="btn primary" data-act="sheet-close">تمام</button></div>`;
    return;
  }
  if (ui.sheet === 'subj-grade') {
    const e = subjById(ui.editingId);
    if (!e) { el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>المادة مش موجودة</h2>'; return; }
    if (ui.grMode === 'sum') {
      const stS = subjGrade(e.id);
      const cwP = stS.cwAny ? Math.min(100, ((stS.cwScore || 0) / CW_MAX) * 100) : 0;
      const fP = stS.fHas ? Math.min(100, ((stS.fScore || 0) / FINAL_MAX) * 100) : 0;
      const rowsSum = stS.rows.map(function (r) {
        return '<div class="gc-row' + (r.has ? '' : ' is-empty') + '"><span class="gc-l">' + esc(r.label) + '<small>' + esc(String(r.extra || '').split(' = ')[0]) + '</small></span>'
          + '<span class="gc-v" dir="ltr"><b>' + grValTxt(r) + '</b>' + (r.noMax ? '<span class="gc-nomax"> من غير حد</span>' : '<span>/' + r.max + '</span>') + '</span></div>';
      }).join('');
      el.sheet.innerHTML = `
        <div class="sheet-grab"></div>
        <div class="ss-head"><span class="ss-hero"><span class="sj-dot big" style="background:${esc(e.color || subjectColor(e.title))}"></span><b class="ss-title">${esc(e.title)}</b></span>
          <span class="ss-head-btns"><button type="button" class="ss-tab is-on" data-act="gr-mode" data-v="detail">ملخص</button><button type="button" class="ss-tab" data-act="gr-back-list">رجوع</button></span></div>
        <div class="ss-total">
          <div class="ss-total-n"><b>${gradeHeadline(stS).num}</b><small>${gradeHeadline(stS).sub}</small></div>
          <div class="ss-total-g">${gradeHeadline(stS).chip ? grGradeChip(gradeHeadline(stS).chip) : '—'}</div>
        </div>
        <div class="ss-half">
          <div class="ss-half-h"><span>أعمال السنة</span><b dir="ltr">${(gradeCwComplete(stS) ? Math.round(stS.cwScore * 10) / 10 : '—')} / 50</b></div>
          <div class="ss-bar"><i style="width:${cwP}%"></i></div>
        </div>
        <div class="gr-sec"><div class="gc-list">${rowsSum}</div></div>`;
      return;
    }
    if (ui.grMode === 'list') {
      const gg = gpaCalc();
      const byId = {};
      gg.rows.forEach(function (r) { byId[r.id] = r; });
      const rowsS = subjReg().map(function (x) {
        return byId[x.id] || { id: x.id, title: x.title, pct: null, grade: null, credits: Number(x.credits) || 0 };
      }).map(function (r) {
        const on = r.id === e.id;
        return '<button type="button" class="ss-row' + (on ? ' is-on' : '') + '" data-act="gr-pick" data-id="' + esc(r.id) + '">'
          + (r.grade ? '<span class="gr-chip" dir="ltr" style="--sc:' + gradeColor(r.grade.l) + '">' + esc(r.grade.l) + '</span>'
            : (r.prov ? '<span class="gr-chip" dir="ltr" style="--sc:#cfc4ba">' + esc(r.prov.l) + '</span>' : '<span class="gr-chip" style="--sc:#cfc4ba">—</span>'))
          + '<span class="ss-row-t"><b>' + esc(r.title) + '</b><small>'
          + (r.grade ? fmtPct(r.pct) + ' من 100'
            : (r.prov ? 'أعمال السنة ' + fmtPct(r.cwPct) + ' · مستني الفاينل'
              : (r.noMax ? 'درجة مسجلة · الحد الأقصى مش مكتوب' : 'لسه مفيش درجات')))
          + (r.credits ? ' · ' + r.credits + ' ساعة' : '') + '</small></span>'
          + '<span class="gr-go">‹</span></button>';
      }).join('');
      el.sheet.innerHTML = `
        <div class="sheet-grab"></div>
        <div class="ss-head"><h2>ملخص الدرجات</h2><span class="ss-head-btns"><button type="button" class="ss-tab" data-act="grade-import">استيراد</button><button type="button" class="ss-tab" data-act="gr-mode" data-v="detail">تفاصيل المادة</button></span></div>
        <div class="ss-sub">المجموع من 100 = أعمال السنة (من 50) + الفاينل (من 50). دوس على أي مادة تفتحها بالتفصيل.</div>
        <div class="ss-list">${rowsS}</div>`;
      return;
    }
    const st = subjGrade(e.id);
    const target = ui.grTarget || 'B';
    const np = needParts(e.id, target);
    const cwPct = st.cwAny && CW_MAX ? Math.min(100, ((st.cwScore || 0) / CW_MAX) * 100) : 0;
    const fPct = st.fHas ? Math.min(100, ((st.fScore || 0) / FINAL_MAX) * 100) : 0;
    const comps = st.rows.map(function (r) {
      return '<button type="button" class="gtile' + (r.has ? '' : ' is-empty') + '" data-act="gr-comp" data-k="' + r.k + '">'
        + '<span class="gtile-l">' + esc(r.label) + '</span>'
        + '<span class="gtile-v" dir="ltr"><b>' + grValTxt(r) + '</b>' + (r.noMax ? '<span class="gc-nomax"> من غير حد</span>' : '<span>/' + r.max + '</span>') + '</span>'
        + '<span class="gtile-s">' + esc(String(r.extra || '').split(' = ')[0]) + '</span></button>';
    }).join('');
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="ss-head">
        <span class="ss-hero"><span class="sj-dot big" style="background:${esc(e.color || subjectColor(e.title))}"></span><b class="ss-title">${esc(e.title)}</b>${e.credits ? '<span class="sj-hrs">' + e.credits + (e.creditsEst ? ' تقديري' : '') + ' ساعة</span>' : ''}</span>
        <span class="ss-head-btns"><button type="button" class="ss-tab" data-act="gr-mode" data-v="sum">ملخص</button><button type="button" class="ss-tab" data-act="gr-back-list">رجوع</button></span>
      </div>
      <div class="ss-total">
        <div class="ss-total-n"><b>${gradeHeadline(st).num}</b><small>${gradeHeadline(st).sub}</small></div>
        <div class="ss-total-g">${gradeHeadline(st).chip ? grGradeChip(gradeHeadline(st).chip) : '—'}<small>${gradeHeadline(st).note}</small></div>
      </div>
      <div class="ss-half">
        <div class="ss-half-h"><span>أعمال السنة <small class="gr-sec-sub">(أوزان إعدادات التطبيق)</small></span><b dir="ltr">${(gradeCwComplete(st) ? Math.round(st.cwScore * 10) / 10 : '—')} / ${Math.round(st.cwWeight || CW_MAX)}</b></div>
        <div class="ss-bar"><i style="width:${cwPct}%"></i></div>
        <div class="gr-need-note">الأرقام دي ماشية على الأوزان المحفوظة في إعدادات التطبيق، مش على نظام درجات المادة الرسمي — والنظام الرسمي لسه مش متأكد.</div>
        ${st.cwGap ? (st.cwMissing
          ? '<div class="gr-need-note">فيه بند متسجل من غير حد أقصى — المجموع مش محسوب لحد ما الحد يتكتب.</div>'
          : '<div class="gr-need-note">أعلى مجموع للمكوّنات المسجّلة ' + st.cwWeight + ' من 50 (الميدتيرم بيتحسب ' + MID_CAP + ' بدل ' + MID_RAW_MAX + ')، فالمجموع محسوب على الـ' + st.cwWeight + ' — على أوزان التطبيق.</div>') : ''}
      </div>
      <div class="gr-sec">
        <div class="gr-sec-h"><b>المكوّنات</b><button type="button" class="gr-wbtn" data-act="gr-weights">الأوزان</button></div>
        <div class="gtiles">${comps}</div>
      </div>
      ${(gradeOf(e.id).hideForecast || st.cwMissing) ? '<div class="gr-sec"><b>محتاج كام في الفاينل؟</b><div class="gr-need-note">' + (st.cwMissing ? 'الحساب مخفي في المادة دي — فيه بند مسجل من غير حد أقصى، فمفيش مجموع ولا هدف يتحسب قبل ما الحد يتكتب.' : 'الحساب مخفي في المادة دي. نظام الدرجات الرسمي مش متأكد، والأرقام المسجلة فوق هي اللي في الكشف بس — مش مجموع رسمي ومش هدف.') + '</div></div>' : `      <div class="gr-sec">
        <b>محتاج كام في الفاينل؟ <span class="gr-sec-sub">(على الـ100 كاملة)</span></b>
        <div class="gr-need">
          <select id="grTarget">${gradeScale().map(function (x) {
            return '<option value="' + esc(x.l) + '"' + (x.l === target ? ' selected' : '') + '>' + esc(x.l) + ' (' + x.min + '%+)</option>';
          }).join('')}</select>
          <div class="gr-need-v">${esc(np.v)}</div>
        </div>
        <div class="gr-need-note">${esc(np.note)}</div>
        <div class="gr-need-note gr-need-extra"${np.extra ? '' : ' style="display:none"'}>${esc(np.extra || '')}</div>
        ${whatIfHtml(e.id)}
      </div>`}`;
    return;
  }
  if (ui.sheet === 'gr-sheets') {
    const e = subjById(ui.editingId);
    if (!e) { el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>المادة مش موجودة</h2>'; return; }
    const g = gradeOf(e.id);
    const recs = grEnsureSheetRecs(g);
    const row = subjGrade(e.id).rows.filter(function (r) { return r.k === 'sheet'; })[0];
    const n = Math.max(0, parseInt(g.sheets.count, 10) || 0);
    const doneN = (g.sheets.done || []).filter(Boolean).length;
    const pct = n ? Math.min(100, (doneN / n) * 100) : 0;
    const cards = Array.from({ length: n }).map(function (_, i) {
      const rc = recs[i] || {};
      const on = !!(g.sheets.done || [])[i];
      const bits = [];
      if (rc.score !== '' && rc.score != null && Number(rc.max) > 0) bits.push(rc.score + '/' + rc.max);
      if (rc.subAt) bits.push(rc.subAt);
      else if (rc.doneAt) bits.push(rc.doneAt);
      const meta = bits.length ? bits.join(' · ') : (on ? 'متسلّم' : 'لسه متسلّمش');
      const num = (i + 1 < 10) ? ('0' + (i + 1)) : String(i + 1);
      const defT = 'شيت ' + (i + 1);
      const ownT = (rc.title && rc.title.trim() && rc.title.trim() !== defT) ? rc.title.trim() : '';
      return '<button type="button" class="shcard' + (on ? ' is-on' : '') + '" data-act="gr-sheet-open" data-i="' + i + '">'
        + '<span class="shcard-top"><b class="shcard-n" dir="ltr">' + num + '</b><span class="shcard-dot">' + (on ? '✓' : '') + '</span></span>'
        + (ownT ? '<span class="shcard-t">' + esc(ownT) + '</span>' : '')
        + '<span class="shcard-m">' + esc(meta) + '</span></button>';
    }).join('');
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="pg-head">
        <div class="pg-head-l"><small>${esc(e.title)}</small><h2>الشيتات</h2></div>
        <button type="button" class="pg-back" data-act="gr-back-subj">رجوع</button>
      </div>
      <div class="pg-stat">
        <div class="pg-stat-n" dir="ltr"><b>${row ? grValTxt(row) : '—'}</b><span>/${row ? row.max : 10}</span></div>
        <div class="pg-stat-m">
          <div class="pg-stat-t"><b>متسلّم ${doneN} من ${n}</b><span dir="ltr">${Math.round(pct)}%</span></div>
          <div class="pg-bar"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="pg-tools"><span>عدد الشيتات</span><input id="grSheetCount" type="number" min="0" max="40" value="${n}" data-act="gr-sheet-count"></div>
      ${n ? '<div class="shgrid">' + cards + '</div>' : '<div class="pg-empty">حدد عدد الشيتات الأول عشان يظهرلك كارت لكل شيت.</div>'}`;
    return;
  }
  if (ui.sheet === 'gr-sheet-one') {
    const e = subjById(ui.editingId);
    const g = gradeOf(e.id);
    const i = Number(ui.grSheet) || 0;
    const rc = grSheetRec(g, i);
    const on = !!(g.sheets.done || [])[i];
    const files = revFilesFor(e.id, 'شيت ' + (i + 1));
    const dash = function (v) { return (v === '' || v == null) ? '<span class="rc-none">—</span>' : esc(String(v)); };
    const num = (i + 1 < 10) ? ('0' + (i + 1)) : String(i + 1);
    /* v439: «الملف» بيفتح الملف نفسه لو مربوط بواحد من فايلاته — ومش بنخترع ملف لو مفيش */
    const fileHit = (function () {
      const nm = normTitle(String(rc.file || ''));
      if (!nm) return null;
      let hit = files.filter(function (f) {
        return normTitle(f.title || '') === nm || normTitle(String(f.path || '').split('/').pop()) === nm;
      })[0];
      if (!hit && files.length === 1) hit = files[0];
      return hit || null;
    })();
    const fileCell = fileHit
      ? '<button type="button" class="rc-cell rc-wide rc-link" data-act="gr-file-open" data-subject="' + esc(e.id) + '" data-topic="' + esc(fileHit.id) + '"><span>الملف</span><b dir="auto">' + esc(rc.file || fileHit.title) + '</b><i class="rc-go">←</i></button>'
      : '<div class="rc-cell rc-wide"><span>الملف</span><b dir="auto">' + (rc.file ? esc(rc.file) : '<span class="rc-none">مفيش ملف لسه</span>') + '</b></div>';
    if (!ui.grEdit) {
      el.sheet.innerHTML = `
        <div class="sheet-grab"></div>
        <div class="pg-head">
          <div class="pg-head-l"><small>${esc(e.title)}</small><h2>${esc(rc.title || ('شيت ' + (i + 1)))}</h2></div>
          <span class="pg-head-btns"><button type="button" class="pg-edit" data-act="gr-edit">تعديل</button><button type="button" class="pg-back" data-act="gr-back-sheets">رجوع</button></span>
        </div>
        <div class="rc-band${on ? ' is-on' : ''}">
          <span class="rc-band-n" dir="ltr">${num}</span>
          <span class="rc-band-t">${on ? 'متسلّم ✓' : 'لسه متسلّمش'}</span>
        </div>
        ${fileCell}
        <div class="rc-grid">
          <div class="rc-cell"><span>الدرجة</span><b dir="ltr">${(rc.score !== '' && rc.score != null) ? esc(rc.score + (Number(rc.max) > 0 ? ' / ' + rc.max : '')) : '<span class="rc-none">—</span>'}</b></div>
          <div class="rc-cell"><span>اتعمل امتى</span><b dir="ltr">${dash(rc.doneAt)}</b></div>
          <div class="rc-cell"><span>اتسلّم امتى</span><b dir="ltr">${dash(rc.subAt)}</b></div>
          <div class="rc-cell"><span>ملاحظة</span><b dir="auto">${dash(rc.note)}</b></div>
        </div>
        ${files.length ? '<div class="rc-files"><small>ملفات الشيت من فايلاتك</small>' + files.map(function (f) {
          return '<button type="button" class="rc-file" data-act="gr-file-open" data-subject="' + esc(e.id) + '" data-topic="' + esc(f.id) + '"><span dir="auto">' + esc(f.title) + '</span><i class="rc-go">←</i></button>';
        }).join('') + '</div>' : ''}`;
      return;
    }
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="pg-head">
        <div class="pg-head-l"><small>تعديل · ${esc(e.title)}</small><input class="rc-title-in" type="text" dir="auto" value="${esc(rc.title || '')}" placeholder="شيت ${i + 1}" data-sf="title" data-i="${i}"></div>
        <span class="pg-head-btns"><button type="button" class="pg-edit is-primary" data-act="gr-edit-done">احفظ</button><button type="button" class="pg-back" data-act="gr-back-sheets">إلغاء</button></span>
      </div>
      <button type="button" class="rc-band${on ? ' is-on' : ''}" data-act="gr-sheet-toggle" data-i="${i}">
        <span class="rc-band-n" dir="ltr">${num}</span>
        <span class="rc-band-t">${on ? 'متسلّم ✓' : 'لسه متسلّمش'}</span>
      </button>
      <div class="rc-cell rc-wide"><span>الملف</span><input class="rc-in" type="text" dir="auto" value="${esc(rc.file || '')}" placeholder="اسم الملف" data-sf="file" data-i="${i}"></div>
      <div class="rc-grid">
        <div class="rc-cell"><span>الدرجة</span><div class="rc-inline"><input class="rc-in rc-in-s" type="number" inputmode="decimal" value="${rc.score == null ? '' : esc(rc.score)}" placeholder="—" data-sf="score" data-i="${i}"><i>/</i><input class="rc-in rc-in-s" type="number" inputmode="decimal" value="${rc.max == null ? '' : esc(rc.max)}" placeholder="من" data-sf="max" data-i="${i}"></div></div>
        <div class="rc-cell"><span>اتعمل امتى</span><input class="rc-in" type="date" value="${esc(rc.doneAt || '')}" data-sf="doneAt" data-i="${i}"></div>
        <div class="rc-cell"><span>اتسلّم امتى</span><input class="rc-in" type="date" value="${esc(rc.subAt || '')}" data-sf="subAt" data-i="${i}"></div>
        <div class="rc-cell"><span>ملاحظة</span><input class="rc-in" type="text" dir="auto" value="${esc(rc.note || '')}" placeholder="أي حاجة عن الشيت" data-sf="note" data-i="${i}"></div>
      </div>`;
    return;
  }
  if (ui.sheet === 'gr-quizzes') {
    const e = subjById(ui.editingId);
    const g = gradeOf(e.id);
    const row = subjGrade(e.id).rows.filter(function (r) { return r.k === 'quiz'; })[0];
    const list = g.quizzes.map(function (q) {
      const bits = [];
      if (q.covered) bits.push(q.covered);
      const hasQ = Number(q.max) > 0;
      const rawQ = (q.score === '' || q.score == null) ? '' : q.score;
      /* v563: a recorded mark with no stated maximum shows its number, not "not yet" */
      const nomaxQ = !hasQ && rawQ !== '';
      if (hasQ) bits.push('درجة: ' + (q.score === '' ? '—' : q.score) + '/' + q.max);
      else if (nomaxQ) bits.push('درجة: ' + rawQ + ' — الحد مش مكتوب');
      else bits.push('من غير درجة لسه');
      return '<button type="button" class="gtile gtile-sq' + ((hasQ || nomaxQ) ? ' is-on' : ' is-empty') + '" data-act="gr-quiz-open" data-id="' + esc(q.id) + '">'
        + '<span class="gtile-l">' + esc(q.title || 'كويز') + '</span>'
        + '<span class="gtile-b">' + ((hasQ || nomaxQ) ? '✓' : '•') + '</span>'
        + '<span class="gtile-s">' + (hasQ ? esc((q.score === '' ? '—' : q.score) + '/' + q.max) : (nomaxQ ? esc(rawQ + ' من غير حد') : 'لسه')) + '</span></button>';
    }).join('');
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="ss-head"><h2>الكويزات · ${esc(e.title)}</h2><button type="button" class="ss-tab" data-act="gr-back-subj">رجوع</button></div>
      <div class="ss-score">${row ? (row.src ? '<b dir="ltr">' + esc(row.src) + '</b><small>كل بند لوحده — مفيش حد أقصى مكتوب، ومفيش مجموع</small>' : '<b dir="ltr">' + grValTxt(row) + (row.noMax ? ' من غير حد' : '/' + row.max) + '</b><small>' + esc(String(row.extra || '').split(' = ')[0]) + '</small>') : ''}</div>
      <div class="gr-mode"><button type="button" data-act="gr-quizmode" data-v="best" class="${g.quizMode === 'best' ? 'is-on' : ''}">أعلى درجة تحل محل التانية</button>
        <button type="button" data-act="gr-quizmode" data-v="all" class="${g.quizMode !== 'best' ? 'is-on' : ''}">كل كويز بدرجته</button></div>
      <div class="gtiles gtiles-3">${list || '<div class="mg-empty-line">مفيش كويزات لسه.</div>'}</div>
      <div class="sheet-actions"><button type="button" class="btn primary" data-act="gr-quiz-add">+ كويز</button><button type="button" class="btn ghost" data-act="gr-back-subj">تمام</button></div>`;
    return;
  }
  if (ui.sheet === 'gr-quiz-one') {
    const e = subjById(ui.editingId);
    const g = gradeOf(e.id);
    const q = g.quizzes.filter(function (x) { return x.id === ui.grQuiz; })[0];
    if (!q) { el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>الكويز مش موجود</h2>'; return; }
    const files = revFilesFor(e.id, q.title || '');
    const dash = function (v) { return (v === '' || v == null) ? '<span class="rec-dash">—</span>' : esc(String(v)); };
    if (!ui.grEdit) {
      el.sheet.innerHTML = `
        <div class="sheet-grab"></div>
        <div class="ss-head"><h2>${esc(q.title || 'كويز')}</h2>
          <span class="ss-head-btns"><button type="button" class="ss-tab is-primary" data-act="gr-edit">تعديل</button><button type="button" class="ss-tab" data-act="gr-back-quizzes">رجوع</button></span></div>
        <div class="rec">
          <div class="rec-row"><span>كان في إيه</span><b dir="auto">${dash(q.covered)}</b></div>
          <div class="rec-row"><span>الدرجة</span><b dir="ltr">${Number(q.max) > 0 ? esc((q.score === '' ? '—' : q.score) + ' / ' + q.max) : '<span class="rec-dash">—</span>'}</b></div>
          <div class="rec-row"><span>ملاحظة</span><b dir="auto">${dash(q.note)}</b></div>
        </div>
        ${files.length ? '<div class="gr-links"><small>مراجعة الكويز من فايلاتك</small>' + files.map(function (f) {
          return '<div class="gr-link"><span dir="auto">' + esc(f.title) + '</span></div>';
        }).join('') + '</div>' : '<div class="gr-hint">مفيش ملفات باسم الكويز في فايلاتك.</div>'}
        <div class="sheet-actions"><button type="button" class="btn ghost" data-act="gr-back-quizzes">تمام</button></div>`;
      return;
    }
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="ss-head"><h2>تعديل · ${esc(q.title || 'كويز')}</h2><button type="button" class="ss-tab" data-act="gr-edit-done">احفظ</button></div>
      <label class="field"><span>اسم الكويز</span><input class="m-input" type="text" dir="auto" value="${esc(q.title || '')}" placeholder="كويز" data-qf="title" data-id="${esc(q.id)}"></label>
      <label class="field"><span>كان في إيه</span><input class="m-input" type="text" dir="auto" value="${esc(q.covered || '')}" placeholder="الموضوع اللي الكويز كان فيه" data-qf="covered" data-id="${esc(q.id)}"></label>
      <div class="gr-line"><span>الدرجة</span><input type="number" value="${q.score == null ? '' : esc(q.score)}" placeholder="—" data-qf="score" data-id="${esc(q.id)}"><span class="gr-sl">/</span><input type="number" value="${q.max == null ? '' : esc(q.max)}" placeholder="من" data-qf="max" data-id="${esc(q.id)}"></div>
      <label class="field"><span>ملاحظة</span><input class="m-input" type="text" dir="auto" value="${esc(q.note || '')}" placeholder="أي حاجة عن الكويز" data-qf="note" data-id="${esc(q.id)}"></label>
      <div class="sheet-actions"><button type="button" class="btn primary" data-act="gr-edit-done">احفظ</button><button type="button" class="btn ghost danger" data-act="gr-quiz-del" data-id="${esc(q.id)}">امسح</button></div>`;
    return;
  }
  if (ui.sheet === 'gr-mark') {
    const e = subjById(ui.editingId);
    const g = gradeOf(e.id);
    const t = ui.grMark || 'mid';
    const m = g.marks[t] || {};
    const files = revFilesFor(e.id, GRADE_TYPE_LABEL[t]);
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="ss-head"><h2>${esc(GRADE_TYPE_LABEL[t])} · ${esc(e.title)}</h2><button type="button" class="ss-tab" data-act="gr-back-subj">رجوع</button></div>
      <div class="gr-line"><span>الدرجة</span><input type="number" value="${m.score == null ? '' : esc(m.score)}" placeholder="—" data-mf="score"><span class="gr-sl">/</span><input type="number" value="${m.max == null ? '' : esc(m.max)}" placeholder="${t === 'final' ? 50 : 'من'}" data-mf="max"></div>
      <label class="field"><span>التاريخ</span><input class="m-input" type="date" value="${esc(m.date || '')}" data-mf="date"></label>
      <label class="field"><span>ملاحظة</span><input class="m-input" type="text" dir="auto" value="${esc(m.note || '')}" placeholder="أي حاجة" data-mf="note"></label>
      ${files.length ? '<div class="gr-links"><small>ملفات ليها علاقة</small>' + files.map(function (f) {
        return '<div class="gr-link"><span dir="auto">' + esc(f.title) + '</span></div>';
      }).join('') + '</div>' : ''}
      <div class="sheet-actions"><button type="button" class="btn ghost" data-act="gr-back-subj">تمام</button></div>`;
    return;
  }
  if (ui.sheet === 'subj-edit') {
    const e = subjById(ui.editingId);
    if (!e) { el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>المادة مش موجودة</h2><div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>'; return; }
    const al = (e.aliases || []).filter(Boolean);
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="sj-hero"><span class="sj-dot big" style="background:${esc(e.color || subjectColor(e.title))}"></span><h2 class="dt-title">${esc(e.title)}</h2>${e.credits ? '<span class="sj-hrs">' + e.credits + (e.creditsEst ? ' تقديري' : '') + ' ساعة</span>' : ''}</div>
      <label class="field"><span>اسم المادة</span><input id="subjName" type="text" value="${esc(e.title)}" autocomplete="off"></label>
      <div class="field"><span>الساعات المعتمدة</span>
        <div class="hrs-box">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.6V12l3 1.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          <input id="subjCred" type="number" min="0" max="12" step="0.5" value="${e.credits || ''}" placeholder="عدد الساعات" inputmode="decimal">
        </div>
      </div>
      <div class="cl-h"><b>اللون</b></div>
      ${colorDotsHtml('subject', e.title, e.color || '')}
      ${al.length ? '<div class="sj-alias"><small>أسماء بتشاور على نفس المادة</small>' + al.map(function (a) { return '<span class="sj-al">' + esc(a) + '</span>'; }).join('') + '</div>' : ''}
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="subj-save" data-id="${esc(e.id)}">احفظ</button>
        <button type="button" class="btn ghost" data-act="sheet-close">تمام</button>
      </div>`;
    return;
  }
  if (ui.sheet === 'trash-view') {
    const e = trashList().filter(function (x) { return x.id === ui.editingId; })[0];
    if (!e) {
      el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>مش موجود في السلة</h2><div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>';
      return;
    }
    const left = trashDaysLeft(e);
    const pl = e.payload || {};
    let body = '';
    if (e.type === 'task') {
      const it = pl;
      const sc = subjectColor(it.course);
      const endTxt = it.end ? hhmm(new Date(it.end)) : '';
      const late = isLate(it);
      const blocks = [];
      if (it.place) blocks.push(['place', 'المكان', it.place]);
      if (it.note) blocks.push(['note', 'ملاحظة', it.note]);
      if (it.done) blocks.push(['done', 'خلصت في', doneWhenText(it)]);
      const rel = relFilesList(it);
      body = '<div class="dt-hero" style="--sc:' + sc + '">'
        + '<div class="dt-hero-top"><span class="dt-pill">' + esc(KINDS[it.kind] || 'مهمة') + '</span>'
        + (it.priority === 'high' ? '<span class="dt-pill prio">أولوية عالية</span>' : '') + '</div>'
        + '<h2 class="dt-title">' + esc(it.title) + '</h2>'
        + '<div class="dt-when"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.6V12l3 1.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><b>' + esc(whenText(it)) + '</b>' + (endTxt ? '<span>' + esc(endTxt) + '</span>' : '') + '</div></div>'
        + '<div class="dt-chips">' + (it.course ? '<span class="dt-chip sub" style="--sc:' + sc + '">' + esc(it.course) + '</span>' : '') + '</div>'
        + (blocks.length ? '<div class="dt-blocks">' + blocks.map(function (b) {
            return '<div class="dt-block"><div class="dt-bt"><small>' + b[1] + '</small><b dir="auto">' + (b[0] === 'note' ? linkNote(b[2]) : esc(b[2])) + '</b></div></div>';
          }).join('') + '</div>' : '')
        + (rel.length ? '<div class="dt-files-card"><div class="dt-files-head"><b>ملفات ليها علاقة</b><span class="dt-files-n">' + rel.length + '</span></div>'
            + rel.map(function (f) { return '<div class="sf-row"><span class="sf-name" dir="auto">' + esc(f.title) + '</span></div>'; }).join('') + '</div>' : '');
    } else if (e.type === 'note') {
      const imgs = (Array.isArray(pl.images) && pl.images.length)
        ? '<div class="nt-imgs">' + pl.images.map(function (k) {
            return '<span class="nt-img-btn"><img class="nt-img" data-imgkey="' + esc(k) + '" alt=""></span>';
          }).join('') + '</div>' : '';
      const where = e.ctx && e.ctx.sid ? (function () {
        const sub = reviewSubject(e.ctx.sid);
        const tp = sub && e.ctx.tid ? topicById(sub, e.ctx.tid) : null;
        return (sub ? sub.title : '') + (tp ? ' · ' + tp.title : '');
      })() : '';
      body = '<div class="dt-hero" style="--sc:var(--accent)"><h2 class="dt-title" dir="auto">' + esc(pl.text || 'ملاحظة') + '</h2>'
        + '<div class="dt-when"><b>' + esc(pl.createdAt ? fmtDay(new Date(pl.createdAt)) : '') + '</b></div></div>'
        + (where ? '<div class="dt-chips"><span class="dt-chip">' + esc(where) + '</span></div>' : '')
        + imgs;
    } else if (e.type === 'subject') {
      const tops = Array.isArray(pl.topics) ? pl.topics : [];
      const files = tops.filter(function (t) { return t && (t.path || t.srcKey); });
      body = '<div class="dt-hero" style="--sc:' + esc(subjectColor(pl.title)) + '"><h2 class="dt-title">' + esc(pl.title || '') + '</h2>'
        + '<div class="dt-when"><b>' + tops.length + ' عنصر</b><span>' + files.length + ' ملف</span></div></div>'
        + (files.length ? '<div class="dt-files-card"><div class="dt-files-head"><b>الملفات اللي كانت جواها</b><span class="dt-files-n">' + files.length + '</span></div>'
            + files.slice(0, 20).map(function (f) { return '<div class="sf-row"><span class="sf-name" dir="auto">' + esc(f.title || 'ملف') + '</span></div>'; }).join('') + '</div>' : '');
    } else {
      const kids = Array.isArray(pl.kids) ? pl.kids : [];
      const one = pl.topic || {};
      body = '<div class="dt-hero" style="--sc:var(--accent)"><h2 class="dt-title">' + esc(one.title || e.name) + '</h2>'
        + '<div class="dt-when"><b>' + (kids.length ? kids.length + ' ملف جواه' : 'ملف') + '</b></div></div>'
        + (kids.length ? '<div class="dt-files-card"><div class="dt-files-head"><b>الملفات</b><span class="dt-files-n">' + kids.length + '</span></div>'
            + kids.map(function (k) { return '<div class="sf-row"><span class="sf-name" dir="auto">' + esc(k.title || 'ملف') + '</span></div>'; }).join('') + '</div>' : '');
    }
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="trv-banner"><span class="trv-chip">${esc(TRASH_LABEL[e.type] || 'حاجة')}</span><span>في السلة · فاضل ${left} يوم</span></div>
      ${body}
      <div class="dt-acts dt-acts-one">
        <button type="button" class="btn primary" data-act="trash-restore" data-id="${esc(e.id)}">رجّع</button>
        <button type="button" class="btn ghost dt-del-btn" data-act="trash-del" data-id="${esc(e.id)}">امسح نهائي</button>
      </div>`;
    setTimeout(function () { try { hydrateNoteImages(); } catch (eH) {} }, 30);
    return;
  }
  if (ui.sheet === 'defer') {
    const itD = ui.editingId ? find(ui.editingId) : null;
    if (!itD) { el.sheet.innerHTML = '<div class="sheet-grab"></div><h2>الحاجة مش موجودة</h2><div class="sheet-actions"><button type="button" class="btn ghost" data-act="sheet-close">تمام</button></div>'; return; }
    let nextTxt = '';
    try { const mt = moveTargetFor(itD); nextTxt = fmtDay(mt.date); } catch (eMT) { nextTxt = ''; }
    const todayIso = isoDate(new Date());
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>اتأجل</h2>
      <div class="m-sub" dir="auto">${esc(itD.title)}</div>
      <button type="button" class="btn primary df-week" data-act="defer-week">الأسبوع الجاي${nextTxt ? ' · ' + esc(nextTxt) : ''}</button>
      <div class="df-hint">نفس يوم المادة في الأسبوع اللي بعده — النسخة القديمة بتتعلّم «اتنقلت» والجديدة «منقولة».</div>
      <div class="df-or"><span>أو</span></div>
      <label class="field"><span>تاريخ معين</span><input type="date" id="deferDate" value="${esc(itD.due ? String(itD.due).slice(0, 10) : todayIso)}"></label>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" data-act="defer-pick">أجّلها للتاريخ ده</button>
        <button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>
      </div>`;
    return;
  }
  if (ui.sheet === 'form') {
    const d = ui.draft;
    const it = ui.editingId ? find(ui.editingId) : null;
    const courses = coursesInData();
    if (d.course && courses.indexOf(d.course) < 0) courses.push(d.course);
    const relForForm = it ? relFilesList({ course: d.course, title: d.title, note: d.note }) : [];
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <div class="fm-head">
        <span class="fm-kicker">${it ? 'تعديل' : 'جديدة'}</span>
        <h2>${it ? 'عدّل الحاجة' : 'حاجة جديدة'}</h2>
      </div>
      <label class="field fm-title"><span>الحاجة</span><input id="f-title" value="${esc(d.title)}" placeholder="مثال: تسليم شيت 7" autocomplete="off"></label>
      <div class="fm-row">
        <label class="field fm-grow"><span>المادة</span><select id="f-course">
          ${courses.map(function (c) { return `<option value="${esc(c)}"${d.course === c ? ' selected' : ''}>${esc(c)}</option>`; }).join('')}
        </select></label>
        <div class="field fm-prio"><span>الأولوية</span>
          <div class="seg">${['high', 'normal', 'low'].map(function (p) {
            return `<button type="button" data-act="prio" data-p="${p}" class="${d.priority === p ? 'is-on' : ''}">${PRIOS[p]}</button>`;
          }).join('')}</div>
        </div>
      </div>
      <div class="field fm-kind"><span>النوع</span>
        <div class="seg">
          <button type="button" data-act="fm-kind" data-k="task" class="${(d.kind || 'task') === 'task' ? 'is-on' : ''}">حاجة بعملها</button>
          <button type="button" data-act="fm-kind" data-k="event" class="${(d.kind || 'task') !== 'task' ? 'is-on' : ''}">موعد باحضره</button>
        </div>
      </div>
      <div class="fieldrow fm-dates">
        <label class="field"><span>التاريخ</span><input type="date" id="f-date" readonly value="${esc(d.date)}"></label>
        <label class="field"><span>الساعة</span><input type="time" id="f-time" readonly value="${esc(d.time)}"></label>
      </div>
      <label class="field fm-note"><span>مكان أو ملاحظة</span><textarea id="f-note" rows="2" placeholder="قاعة، أو ملاحظة قصيرة — ينفع تكتب كذا سطر" autocomplete="off">${esc(d.note)}</textarea></label>
      <button type="button" class="fm-voice" data-act="voice-open"><svg viewBox="0 0 24 24" aria-hidden="true" class="vn-ic"><path d="M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>سجّل بالصوت بدل ما تكتب</span></button>
      ${relForForm.length ? '<div class="dt-files-card fm-files">'
        + '<div class="dt-files-head"><span class="dt-fi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h6l2 2h8v9a1 1 0 0 1-1 1H4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></span><b>ملفات ليها علاقة</b><span class="dt-files-n">' + relForForm.length + '</span></div>'
        + relFilesHtml({ course: d.course, title: d.title, note: d.note }) + '</div>' : ''}
      ${it && it.due ? `<button type="button" class="btn ghost mv-btn" data-act="mark-moved" data-id="${esc(it.id)}">اتنقلت لسبب مش في إيدي (كويز / أوفيس آورز)</button>` : ''}
      <button type="button" class="imp-link" data-act="text-import-open">أو إضافة كذا حاجة من نص (لصق من أي مساعد)</button>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="save"${d.title.trim() ? '' : ' disabled'}>${it ? 'احفظ' : 'أضف'}</button>
        <button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>
        ${it ? `<button type="button" class="btn ${ui.confirmDelete ? 'danger' : 'ghost'}" data-act="${ui.confirmDelete ? 'delete-now' : 'delete-ask'}">${ui.confirmDelete ? 'متأكد؟ امسح' : 'امسح'}</button>` : ''}
      </div>`;
    return;
  }
  if (ui.sheet === 'import') {
    const d = ui.pendingImport || emptyStore();
    const n = (d.base || []).length + (d.added || []).length;
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>استرجاع نسخة</h2>
      <div class="note-box"><b>${n} حاجة · ${Object.keys(d.edits || {}).length} تعديل</b>الملف سليم. الاسترجاع هيستبدل البيانات اللي على الجهاز، وهعمل نسخة أمان من الحالي قبلها.</div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="import-now">استرجع</button>
        <button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>
      </div>`;
    return;
  }
  if (ui.sheet === 'filters') {
    const courses = coursesInData();
    const chip = function (group, value, label) {
      const on = ui.filters[group].indexOf(value) >= 0;
      return `<button type="button" class="chip${on ? ' is-on' : ''}" data-act="filter" data-group="${group}" data-value="${esc(value)}">${esc(label)}</button>`;
    };
    el.sheet.innerHTML = `
      <div class="sheet-grab"></div>
      <h2>فلتر</h2>
      <div class="filter-block"><h3>المادة</h3><div class="chip-grid">
        ${courses.map(function (c) { return chip('courses', c, c); }).join('')}
      </div></div>
      <div class="filter-block"><h3>النوع</h3><div class="chip-grid">
        ${Object.keys(KINDS).map(function (k) { return chip('kinds', k, KINDS[k]); }).join('')}
      </div></div>
      <div class="filter-block"><h3>الأولوية</h3><div class="chip-grid">
        ${Object.keys(PRIOS).map(function (p) { return chip('prios', p, PRIOS[p]); }).join('')}
      </div></div>
      <div class="sheet-actions">
        <button type="button" class="btn primary" data-act="sheet-close">تم</button>
        <button type="button" class="btn ghost" data-act="filter-clear">امسح الفلتر</button>
      </div>`;
    return;
  }
}

/* ================= prefs / theme ================= */

const NOTIF_DEFAULTS = {
  eve: '20:00',
  day: '08:00',
  kinds: { event: true, submit: true, exam: true, review: true },
  daily: { on: false, at: '21:00' },
  quiet: { on: false, from: '23:00', to: '07:00' }
};

/* ================= v329: الإشعارات تطفي والموبايل على وشه =================
   بيستخدم حساس الاتجاه اللي المتصفح نفسه بيبعته (deviceorientation).
   بيشتغل بس والتطبيق مفتوح وقاعد قدامه، وبيتوقف أول ما التطبيق يروح في الخلفية
   عشان ماياكلش بطارية. لو الجهاز مايبعتش قراءات، الإعداد بيقول كده بوضوح. */
let faceDownNow = false;
let faceWatchOn = false;
let faceDownTimer = null;
let faceSupported = null;
let faceProbe = null;

function faceMuteOn() { return !!prefs.faceMute; }
function faceMuted() { return faceMuteOn() && faceDownNow; }
function faceSensorOk() { return typeof window.DeviceOrientationEvent !== 'undefined'; }

function faceSubText() {
  if (!faceMuteOn()) return 'مقفول';
  if (faceSupported === false) return 'الجهاز ده مش بيبعت حساس الحركة للمتصفح، فمش هيشتغل هنا';
  return 'شغال — بيشتغل والتطبيق مفتوح بس';
}

function facePaintSub() {
  const s = document.getElementById('faceSub');
  if (s) s.textContent = faceSubText();
}

/* v330/v331: التأكيد بمؤقت مش بحدث تاني — بعض الأجهزة بتبعت قراءة واحدة بس لما
   الوضع يتغير. وبنقرا الاتجاه من حاجتين: ميل الجهاز (beta) وجاذبية الأرض (z)
   عشان لو جهاز بيبلّغ الميل بشكل مختلف، الجاذبية تفضل تقول الحقيقة. */
function faceJudge(down) {
  if (down) {
    if (!faceDownNow && !faceDownTimer) {
      faceDownTimer = setTimeout(function () {
        faceDownTimer = null;
        if (!faceDownNow) { faceDownNow = true; try { notifPaint(); } catch (e) {} }
      }, 700);
    }
  } else {
    if (faceDownTimer) { clearTimeout(faceDownTimer); faceDownTimer = null; }
    if (faceDownNow) { faceDownNow = false; try { notifPaint(); } catch (e) {} }
  }
}

function faceGotReading() {
  if (faceSupported === true) return;
  faceSupported = true;
  if (faceProbe) { clearTimeout(faceProbe); faceProbe = null; }
  facePaintSub();
}

function faceHandler(e) {
  const beta = Number(e && e.beta);
  if (!isFinite(beta)) return;
  faceGotReading();
  faceJudge(Math.abs(beta) > 150);
}

/* الجاذبية: والجهاز على وشه، z سالب (حوالي -9.8) وقاعد مستوي */
function faceMotion(e) {
  const g = (e && (e.accelerationIncludingGravity || e.acceleration)) || null;
  if (!g) return;
  const z = Number(g.z), x = Number(g.x), y = Number(g.y);
  if (!isFinite(z)) return;
  faceGotReading();
  const flat = Math.abs(isFinite(x) ? x : 0) < 3.5 && Math.abs(isFinite(y) ? y : 0) < 3.5;
  faceJudge(flat && z < -6.5);
}

function faceWatchStart() {
  if (faceWatchOn || !faceMuteOn()) return;
  if (document.visibilityState === 'hidden') return;
  if (!faceSensorOk()) { faceSupported = false; facePaintSub(); return; }
  faceWatchOn = true;
  window.addEventListener('deviceorientation', faceHandler, true);
  window.addEventListener('devicemotion', faceMotion, true);
  if (faceProbe) clearTimeout(faceProbe);
  faceProbe = setTimeout(function () {
    faceProbe = null;
    if (faceSupported === null && faceWatchOn) { faceSupported = false; facePaintSub(); }
  }, 4000);
}

function faceWatchStop() {
  if (!faceWatchOn) return;
  faceWatchOn = false;
  window.removeEventListener('deviceorientation', faceHandler, true);
  window.removeEventListener('devicemotion', faceMotion, true);
  if (faceProbe) { clearTimeout(faceProbe); faceProbe = null; }
  if (faceDownTimer) { clearTimeout(faceDownTimer); faceDownTimer = null; }
  if (faceDownNow) { faceDownNow = false; try { notifPaint(); } catch (e) {} }
}

function faceOnVisibility() {
  if (document.visibilityState === 'visible') { faceWatchStart(); try { driveAutoRenew(); } catch (eDR) {} } else faceWatchStop();
}
document.addEventListener('visibilitychange', faceOnVisibility);

let prefs = { theme: 'system', fs: 'md', weekStart: 6, deferDays: 1, notif: null, faceMute: false, trashDays: 15 };
let cfgPromise = Promise.resolve();
/* v448: لو ربط درايف قبل كده والـtoken خلص، بنجدده بهدوء من غير ما يوافق تاني */
/* v540: تجديد توكن درايف بهدوء — قبل كده كان بيحاول بس لما يفتح صفحة درايف،
   والتوكن بيموت بعد ساعة فالنسخ الاحتياطي كان بيقف لوحده. دلوقتي بيحاول من نفسه
   عند فتح التطبيق وعند الرجوع ليه، من غير أي نافذة (لو جوجل طلبت موافقة بيرجع فاضي
   وبنسيبها له يربط بإيده). */
let driveRenewBusy = false;
let driveRenewLast = 0;
let userTouched = false;
function driveAutoRenew(force) {
  try {
    /* v541: ممنوع أي محاولة تلقائية جوه تطبيق أندرويد — بتفتح صفحة جوجل في المتصفح،
       وممنوع قبل ما يلمس الشاشة أول مرة */
    if (isAndroidApp()) return;
    if (!userTouched) return;
    const c = driveCfg();
    /* محتاجين دليل إنه وافق قبل كده (exp من توكن قديم) — من غير كده جوجل هتفتح نافذة
       من غير لمسة منه، وده مش مسموح ولا مفيد */
    if (!c || !c.clientId || !c.at || !c.exp) return;
    if (driveTokenLive()) return;
    if (driveRenewBusy) return;
    if (!force && Date.now() - driveRenewLast < 600000) return;
    driveRenewLast = Date.now();
    if (typeof window.__refreshGoogleToken !== 'function') return;
    driveRenewBusy = true;
    Promise.resolve(window.__refreshGoogleToken()).then(function (t) {
      driveRenewBusy = false;
      if (t) {
        try { if (window.FBSync && window.FBSync.reset) window.FBSync.reset(); } catch (e1) {}
        try { scheduleAutoBackup(); } catch (e2) {}
        try { render(); } catch (e3) {}
      }
    }).catch(function () { driveRenewBusy = false; });
  } catch (e) {}
}

function notifPrefs() {
  if (!prefs.notif || typeof prefs.notif !== 'object') prefs.notif = JSON.parse(JSON.stringify(NOTIF_DEFAULTS));
  const n = prefs.notif;
  if (!n.kinds || typeof n.kinds !== 'object') n.kinds = JSON.parse(JSON.stringify(NOTIF_DEFAULTS.kinds));
  Object.keys(NOTIF_DEFAULTS.kinds).forEach(function (k) { if (typeof n.kinds[k] !== 'boolean') n.kinds[k] = NOTIF_DEFAULTS.kinds[k]; });
  if (!n.daily || typeof n.daily !== 'object') n.daily = JSON.parse(JSON.stringify(NOTIF_DEFAULTS.daily));
  if (typeof n.daily.on !== 'boolean') n.daily.on = false;
  if (!n.daily.at) n.daily.at = '21:00';
  if (!n.quiet || typeof n.quiet !== 'object') n.quiet = JSON.parse(JSON.stringify(NOTIF_DEFAULTS.quiet));
  if (typeof n.quiet.on !== 'boolean') n.quiet.on = false;
  if (!n.quiet.from) n.quiet.from = '23:00';
  if (!n.quiet.to) n.quiet.to = '07:00';
  if (!n.eve) n.eve = '20:00';
  if (!n.day) n.day = '08:00';
  return n;
}

function loadPrefsFast() {
  try {
    const raw = localStorage.getItem(KEY_THEME);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') Object.assign(prefs, p);
    }
  } catch (e) {}
}

function effectiveTheme() {
  if (prefs.theme === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return prefs.theme;
}

function applyPrefs() {
  document.documentElement.setAttribute('data-theme', effectiveTheme());
  document.documentElement.setAttribute('data-fs', prefs.fs || 'md');
}

function savePrefs(patch, opts) {
  Object.assign(prefs, patch || {});
  try { localStorage.setItem(KEY_THEME, JSON.stringify(prefs)); } catch (e) {}
  if (store) { store.prefs = prefs; saveStore(); }
  applyPrefs();
  if (opts && opts.quiet) return;
  render();
}

/* ================= interactions ================= */

function captureDraft() {
  if (!ui.draft) return;
  const t = document.getElementById('f-title');
  const c = document.getElementById('f-course');
  const d = document.getElementById('f-date');
  const tm = document.getElementById('f-time');
  const n = document.getElementById('f-note');
  if (t) ui.draft.title = t.value;
  if (c) ui.draft.course = c.value;
  if (d) ui.draft.date = d.value;
  if (tm) ui.draft.time = tm.value;
  if (n) ui.draft.note = n.value;
}

function saveForm() {
  captureDraft();
  const d = ui.draft;
  if (!d || !d.title.trim()) return;
  let dueDate = d.date;
  if (!dueDate && d.time) {
    const n1 = new Date();
    dueDate = n1.getFullYear() + '-' + pad(n1.getMonth() + 1) + '-' + pad(n1.getDate());
  }
  const due = dueDate ? (d.time ? dueDate + 'T' + d.time : dueDate) : '';
  const editingId = ui.editingId;
  if (editingId) {
    const it = find(editingId);
    if (it) {
      const before = Object.assign({}, it);
      const beforeDue = it.due || '';
      it.title = d.title.trim();
      it.course = d.course;
      it.due = due;
      /* v539: وقت النهاية مابقاش يتمسح لما نعدّل — كان بيضيع من المواعيد */
      it.end = it.end || '';
      it.place = '';
      it.note = d.note.trim();
      it.priority = d.priority;
      it.kind = d.kind || it.kind || 'task';
      if (beforeDue !== due) logMove(it, beforeDue, due);
      persist();
      snack('اتحفظ', function () {
        const cur = find(editingId);
        if (!cur) return;
        Object.assign(cur, before);
        persist();
        render();
      });
    }
  } else {
    const row = {
      id: uid(), title: d.title.trim(), course: d.course, due: due, end: '', place: '',
      note: d.note.trim(), kind: d.kind || 'task', priority: d.priority, done: false
    };
    state.items.push(row);
    persist();
    snack('اتضاف', function () {
      state.items = state.items.filter(function (i) { return i.id !== row.id; });
      persist();
      render();
    });
  }
  closeSheet();
  render(true);
}

function deleteItem(id) {
  const it = find(id);
  if (!it) return;
  const index = state.items.indexOf(it);
  const copy = Object.assign({}, it);
  trashAdd('task', it.title, copy, {});
  state.items.splice(index, 1);
  persist();
  closeSheet();
  render(true);
  snack('اتمسح', function () {
    state.items.splice(Math.min(index, state.items.length), 0, copy);
    persist();
    render();
  });
}

document.addEventListener('click', function (event) {
  const btn = event.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.getAttribute('data-act');
  const id = btn.getAttribute('data-id');
  if (suppressClick && act === 'open') { suppressClick = false; return; }
  if (NOGHOST_ACTS[act] && tapStartAt && Date.now() - tapStartAt < 1500) {
    const moved = tapMoved || Math.abs((window.scrollY || 0) - tapStartScroll) > 12;
    tapMoved = false;
    if (moved) { tapStartAt = 0; return; }
  }

  if (act === 'notif-open-page') { openNotifs(); return; }
  if (act === 'watch-ask') {
    try {
      if (window.Mataloub && window.Mataloub.askNotifications) window.Mataloub.askNotifications();
      setTimeout(function () { try { if (window.Mataloub && window.Mataloub.askBattery) window.Mataloub.askBattery(); } catch (e) {} }, 900);
    } catch (e) {}
    return;
  }
  if (act === 'notif-close-page') { closeNotifs(); return; }
  if (act === 'notif-row') { openNotifRow(id); return; }
  if (act === 'notif-del') { notifDel(id); return; }
  if (act === 'notif-read') {
    /* v346: × بيقفل الشريط بس — الإشعار بيفضل في الجرس، والسويتش بيرجّعه زي ما كان */
    savePrefs({ stripOn: false }, { quiet: true });
    try { notifPaint(); } catch (e) {}
    return;
  }
  if (act === 'rel-ans') {
    const nidR = btn.getAttribute('data-nid');
    const valR = btn.getAttribute('data-val');
    const listR = notifLoad();
    const nR = listR.filter(function (x) { return String(x.id) === String(nidR); })[0];
    if (!nR) { snack(T('الإشعار ده مبقاش موجود', 'That notification is gone'), null); return; }
    nR.relAns = valR === 'no' ? 'no' : 'ok';
    nR.relAnsAt = new Date().toISOString();
    notifSave(listR);
    snack(nR.relAns === 'ok' ? T('تمام، اتسجل إنه شغال', 'Logged: it works') : T('اتسجل إنه مش شغال — هيتصلح', 'Logged: not working'), null);
    try { if (ui.notifPage) paintNotifPage(); } catch (e) {}
    try { render(); } catch (e) {}
    try { if (ui.modal && ui.modal.kind === 'notif-ask') closeModalNow(); } catch (e) {}
    return;
  }
  if (act === 'rel-share') {
    const ansS = notifLoad().filter(isReleaseNote).filter(function (n) { return n.relAns; });
    if (!ansS.length) { snack(T('مفيش ردود تتبعت', 'Nothing to send'), null); return; }
    let txt = T('ملاحظاتي على تحديثات المطلوب مني', 'My feedback on Mataloub updates') + ' (' + BUILD + ')\n';
    ansS.slice(0, 12).forEach(function (n) {
      txt += '• ' + (n.title || '') + ' — ' + (n.relAns === 'ok' ? T('تم', 'Done') : T('لم يتم', 'Not done')) + ' (' + notifWhen(n.relAnsAt || n.ts) + ')\n';
    });
    const link = 'https://wa.me/201554450299?text=' + encodeURIComponent(txt);
    try { if (window.Mataloub && window.Mataloub.openExternal) { window.Mataloub.openExternal(link); return; } } catch (e) {}
    window.open(link, '_blank');
    return;
  }
  if (act === 'notif-snooze') {
    /* v547: الغفوة الحقيقية — التنبيه بيرجع بعد ٣٠ دقيقة، مش بيقفل خلاص */
    const idS = btn.getAttribute('data-id');
    const nS = notifLoad().filter(function (x) { return String(x.id) === String(idS); })[0];
    const kS = nS && String(nS.id).indexOf('rem-') === 0 ? String(nS.id).slice(4) : '';
    if (kS) {
      try {
        if (!store.snoozeUntil) store.snoozeUntil = {};
        store.snoozeUntil[kS] = Date.now() + 30 * 60 * 1000;
        if (store.notified) delete store.notified[kS];
        persist();
      } catch (eSn) {}
    }
    notifMarkRead(idS);
    snack(kS ? T('هيرجع تاني بعد ٣٠ دقيقة', 'Back in 30 minutes') : T('اتأجل', 'Snoozed'), null);
    try { notifPaint(); } catch (eP) {}
    return;
  }
  if (act === 'notif-open-img') {
    const kI = btn.getAttribute('data-key');
    const idI = btn.getAttribute('data-id');
    if (idI) notifMarkRead(idI);
    if (kI) stOpen(kI, true);
    return;
  }
  if (act === 'notif-open-note') {
    const idN = btn.getAttribute('data-id');
    if (idN) notifMarkRead(idN);
    openModal({ kind: 'note-view', sid: btn.getAttribute('data-sid'), tid: btn.getAttribute('data-tid') || null, nid: btn.getAttribute('data-nid2') || null });
    return;
  }
  if (act === 'notif-open-file') {
    const idF = btn.getAttribute('data-id');
    if (idF) notifMarkRead(idF);
    openFileFlow(btn.getAttribute('data-sid'), btn.getAttribute('data-tid') || null);
    return;
  }
  if (act === 'notif-answer') {
    const iid2 = btn.getAttribute('data-iid');
    const nid2 = btn.getAttribute('data-nid');
    const ans = btn.getAttribute('data-ans');
    const cur2 = find(iid2);
    if (!cur2) { snack(T('الحاجة دي مبقاش موجودة', 'That item is gone'), null); return; }
    if (ans === 'done') {
      setDone(iid2, true, true);
    } else {
      try { cur2.answerNoAt = Date.now(); persist(); } catch (e) {}
      snack(T('تمام، سايبها مفتوحة', 'Fine, left it open'), null);
      try { render(); } catch (e) {}
    }
    if (nid2) notifMarkRead(nid2);
    /* v482: الإجابة بتتبعت للسحابة كمان، مش بتتغير على الجهاز وبس */
    try {
      if (window.FBSync && window.FBSync.answer) {
        window.FBSync.answer({ itemId: iid2, notifId: nid2 || '', answer: (ans === 'done' ? 'done' : 'no'), title: (cur2.title || '') }).catch(function () {});
      }
    } catch (eA) {}
    try { if (ui.modal && ui.modal.kind === 'notif-ask') closeModalNow(); } catch (e) {}
    return;
  }
  if (act === 'notif-open-item') {
    const iid3 = btn.getAttribute('data-iid');
    closeModalNow();
    setTimeout(function () { if (find(iid3)) openSheet('form', String(iid3)); }, 220);
    return;
  }
  if (act === 'notif-done') {
    const iid = btn.getAttribute('data-iid');
    const nid = btn.getAttribute('data-nid');
    const cur = find(iid);
    if (!cur) { snack(T('الحاجة دي مبقاش موجودة', 'That item is gone'), null); return; }
    setDone(iid, !(cur && cur.done), true);
    if (nid) notifMarkRead(nid);
    return;
  }
  if (act === 'notif-clear') {
    askConfirm({
      title: T('مسح كل الإشعارات', 'Clear all notifications'),
      text: T('هتمسح كل الإشعارات من السجل. مفيش رجوع.', 'This removes every notification from the list. It cannot be undone.'),
      yes: T('امسح الكل', 'Clear all'), op: 'notif-clear'
    });
    return;
  }
  if (act === 'session-toggle') { toggleSession(btn.getAttribute('data-subject')); return; }
  if (act === 'undo-chunk') { undoLastChunk(btn.getAttribute('data-subject')); return; }
  if (act === 'sheet-close') { closeSheet(); return; }
  if (act === 'modal-close') { closeModal(); return; }
  if (act === 'note-back') {
    openModal({ kind: 'note-view', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'rename-save') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (!s || !t) return;
    const inp = el.modalBody.querySelector('[data-rename-input]');
    const v = inp ? inp.value.trim() : '';
    if (v) t.title = v;
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    return;
  }
  if (act === 'new-topic-add') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    if (!s) return;
    const titleIn = document.getElementById('mNewTitle');
    const kindSel = document.getElementById('mNewKind');
    const parentSel = document.getElementById('mNewParent');
    if (!titleIn || !titleIn.value.trim()) { snack('اكتب اسم الموضوع الأول', null); return; }
    const parentId = parentSel && parentSel.value ? parentSel.value : null;
    s.topics.push({ id: 'tp' + Date.now().toString(36), title: titleIn.value.trim(), kind: kindSel ? kindSel.value : 'chapter', done: false, doneAt: '', again: false, againAt: '', parentId: parentId });
    if (parentId) ui.openTopics[parentId] = true;
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    return;
  }
  if (act === 'fm-kind') { if (ui.draft) { ui.draft.kind = btn.getAttribute('data-k') || 'task'; renderSheet(); } return; }
  if (act === 'save') { saveForm(); return; }
  if (act === 'mark-moved') { markMoved(btn.getAttribute('data-id')); return; }
  if (act === 'delete-ask') { ui.confirmDelete = true; renderSheet(); return; }
  if (act === 'delete-now') { deleteItem(ui.editingId); return; }
  if (act === 'prio') { captureDraft(); ui.draft.priority = btn.getAttribute('data-p'); renderSheet(); return; }
  if (act === 'day-add') {
    const dk = btn.getAttribute('data-key') || '';
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dk)) {
      openSheet('form');
      if (ui.draft) { ui.draft.date = dk; ui.draft.time = ''; renderSheet(); }
    }
    return;
  }
  if (act === 'past-days') { openSheet('past-days'); return; }
  if (act === 'past-open') {
    const pk = btn.getAttribute('data-key') || '';
    closeSheet();
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(pk)) { ui.dayFocus = pk; ui.tab = 'all'; render(); }
    return;
  }
  if (act === 'past-clear') { ui.dayFocus = null; render(); return; }
  if (act === 'filter-open') { openSheet('filters'); return; }
  if (act === 'sort') {
    const i = SORTS.findIndex(function (s) { return s.id === ui.sort; });
    ui.sort = SORTS[(i + 1) % SORTS.length].id;
    render();
    snack('الترتيب: ' + (SORTS.find(function (s2) { return s2.id === ui.sort; }) || SORTS[0]).label);
    return;
  }
  if (act === 'course-all') { ui.filters.courses = []; render(); return; }
  if (act === 'course') {
    const c = btn.getAttribute('data-course');
    const at = ui.filters.courses.indexOf(c);
    if (at >= 0) ui.filters.courses.splice(at, 1); else ui.filters.courses.push(c);
    render();
    return;
  }
  if (act === 'filter') {
    const group = btn.getAttribute('data-group');
    const value = btn.getAttribute('data-value');
    const at = ui.filters[group].indexOf(value);
    if (at >= 0) ui.filters[group].splice(at, 1); else ui.filters[group].push(value);
    renderSheet();
    render();
    return;
  }
  if (act === 'filter-clear') {
    ui.filters = { courses: [], kinds: [], prios: [] };
    renderSheet();
    render();
    return;
  }
  if (act === 'pref-theme') { savePrefs({ theme: btn.getAttribute('data-val') }); return; }
  if (act === 'pref-fs') { savePrefs({ fs: btn.getAttribute('data-val') }); return; }
  if (act === 'pref-week') { savePrefs({ weekStart: Number(btn.getAttribute('data-val')) }); render(true); return; }
  if (act === 'pref-noteopen') { savePrefs({ noteDetails: btn.getAttribute('data-val') || 'show' }); ui.noteExpanded = false; return; }
  if (act === 'data-clear-open') { openModal({ kind: 'data-clear' }); return; }
  if (act === 'data-clear-go') {
    const picked = Array.prototype.slice.call(el.modalBody.querySelectorAll('[data-clear]'))
      .filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-clear'); });
    if (!picked.length) { snack('علّم على حاجة الأول', null); return; }
    closeModal();
    setTimeout(function () {
      deleteDataTypes(picked).then(function (done) {
        snack(done.length ? ('اتمسح: ' + done.join('، ')) : 'مفيش حاجة اتمسحت', null);
      }).catch(function () { snack('مقدرتش أمسح', null); });
    }, 120);
    return;
  }
  if (act === 'review-order') { openModal({ kind: 'review-order' }); return; }
  if (act === 'review-order-reset') {
    const rev0 = reviewState();
    delete rev0.order;
    saveStore();
    try { privateWrite('review', reviewToFileShape()); } catch (e) {}
    closeModal();
    render();
    snack('رجع ترتيب ميعاد الفاينل', null);
    return;
  }
  if (act === 'note-show-details') { ui.noteExpanded = true; renderModal(); return; }
  if (act === 'pref-defer') { savePrefs({ deferDays: Number(btn.getAttribute('data-val')) }); render(true); return; }
  if (act === 'install') { doInstall(); return; }
  if (act === 'install-hide') { ui.installBannerHidden = true; savePrefs({ hideInstall: true }); render(); return; }
  if (act === 'strip-restore') {
    /* v367: بقى سويتش في الاتجاهين — قبل كده كان زرار بيرجّعه بس. */
    const stripNow = prefs.stripOn !== false;
    savePrefs({ stripOn: !stripNow }, { quiet: true });
    try { notifPaint(); } catch (e) {}
    render();
    snack(stripNow ? 'شريط الإشعارات فوق اتقفل' : 'شريط الإشعارات فوق شغال', null);
    return;
  }
  if (act === 'refresh-now') { refreshNow(true); return; }
  if (act === 'about-open') { pushPageHistory(); ui.aboutPage = true; render(); return; }
  if (act === 'about-close') { closePageNow(true); return; }
  if (act === 'apk-download') {
    const url = new URL('./app/Mataloub.apk', location.href).href;
    try { if (window.Mataloub && window.Mataloub.openExternal) { window.Mataloub.openExternal(url); return; } } catch (e) {}
    const a = document.createElement('a');
    a.href = url; a.download = 'Mataloub.apk';
    document.body.appendChild(a); a.click(); a.remove();
    return;
  }
  if (act === 'update-check') { checkUpdate(true); return; }
  if (act === 'update-apply') { applyUpdate(); return; }
  if (act === 'update-dismiss') { updState().dismissed = updState().avail; paintUpdateBar(); if (ui.tab === 'settings') render(); return; }
  if (act === 'review-refresh') {
    loadReview().then(function (res) {
      render();
      if (res.error) snack('مش قادر أجيب ملف المواضيع · ' + res.error, null);
      else snack(res.added ? 'اتضاف ' + res.added + ' عنصر' : 'المواضيع محدثة', null);
    });
    return;
  }
  if (act === 'sug-dismiss') {
    if (!store) store = emptyStore();
    if (!store.dismissedSug) store.dismissedSug = {};
    const sid = btn.getAttribute('data-id');
    const prev = store.dismissedSug[sid];
    store.dismissedSug[sid] = isoDate(new Date());
    saveStore();
    render(true);
    snack('شلت الاقتراح', function () {
      if (prev) store.dismissedSug[sid] = prev; else delete store.dismissedSug[sid];
      saveStore();
      render();
    });
    return;
  }
  if (act === 'notif-kind') {
    const np = notifPrefs();
    const k = btn.getAttribute('data-kind');
    np.kinds[k] = !np.kinds[k];
    btn.classList.toggle('is-on', !!np.kinds[k]);
    savePrefs({}, { quiet: true });
    pushRemindersToApp();
    return;
  }
  if (act === 'notif-daily') {
    const np = notifPrefs();
    np.daily.on = !np.daily.on;
    btn.classList.toggle('is-on', !!np.daily.on);
    btn.setAttribute('aria-checked', np.daily.on ? 'true' : 'false');
    const sub = document.getElementById('dailySub');
    if (sub) sub.textContent = np.daily.on ? 'شغال الساعة ' + np.daily.at : 'مقفول';
    const row = document.getElementById('dailyAtRow');
    if (row) row.hidden = !np.daily.on;
    savePrefs({}, { quiet: true });
    pushRemindersToApp();
    snack(np.daily.on ? 'تنبيه المراجعة شغال' : 'تنبيه المراجعة مقفول', null);
    return;
  }
  if (act === 'notif-quiet') {
    const np = notifPrefs();
    np.quiet.on = !np.quiet.on;
    btn.classList.toggle('is-on', !!np.quiet.on);
    btn.setAttribute('aria-checked', np.quiet.on ? 'true' : 'false');
    const sub2 = document.getElementById('quietSub');
    if (sub2) sub2.textContent = np.quiet.on ? 'مفيش تنبيه من ' + np.quiet.from + ' لـ ' + np.quiet.to : 'مقفولة';
    const row2 = document.getElementById('quietRow');
    if (row2) row2.hidden = !np.quiet.on;
    savePrefs({}, { quiet: true });
    pushRemindersToApp();
    return;
  }
  if (act === 'notif-face') {
    prefs.faceMute = !prefs.faceMute;
    if (prefs.faceMute) faceWatchStart(); else faceWatchStop();
    savePrefs({}, { quiet: true });
    render();
    snack(prefs.faceMute ? 'تمام — الإشعارات هتطفي والموبايل على وشه' : 'قفلتها — الإشعارات هتشتغل عادي', null);
    return;
  }
  if (act === 'count-open') { openMapStats(); return; }
  if (act === 'goal-open') { if (ui.countPop) { ui.countPop = false; countPopPaint(); } openSheet('goal'); return; }
  if (act === 'notif-enable') {
    /* v367: بقى سويتش بيبيّن الحالة. لو مسموح بالفعل، التغيير بيتعمل من إعدادات النظام. */
    if (notifSupport() === 'granted') { snack('التنبيهات مسموحة — تتحكم فيها من إعدادات النظام', null); return; }
    if (notifSupport() === 'unsupported') { snack('المتصفح ده مش بيدعم التنبيهات', null); return; }
    if (isAndroidApp() && window.Mataloub.askNotifications) { window.Mataloub.askNotifications(); snack('فعّلنا التنبيهات جوه التطبيق', null); pushRemindersToApp(); }
    else enableNotifications();
    setTimeout(function () { try { render(); } catch (e) {} }, 900);
    return;
  }
  if (act === 'notif-closed-test') {
    try {
      if (window.Mataloub && window.Mataloub.testClosed) {
        window.Mataloub.testClosed(60);
        snack('هيوصلك تنبيه بعد دقيقة — اقفل التطبيق واستنى', null);
      } else snack('التطبيق اللي عندك أقدم من 1.31 — نزّل النسخة الجديدة', null);
    } catch (eCT) { snack('مقدرتش أجدول التنبيه', null); }
    return;
  }
  if (act === 'notif-test') {
    if (isAndroidApp() && window.Mataloub.notify) {
      try { window.Mataloub.notify('تنبيه تجريبي', 'التنبيهات شغالة من التطبيق'); snack('اتبعت تنبيه تجريبي — استنى ثانية', null); }
      catch (e) { snack('التطبيق مش قادر يبعت التنبيه', null); }
      return;
    }
    testNotification();
    return;
  }
  if (act === 'pick-none') {
    const stN = pickState;
    if (stN && stN.inp) {
      stN.inp.value = '';
      try { stN.inp.dispatchEvent(new Event('input', { bubbles: true })); stN.inp.dispatchEvent(new Event('change', { bubbles: true })); } catch (ePN) {}
    }
    closePicker();
    return;
  }
  if (act === 'pick-cancel') { closePicker(); return; }
  if (act === 'pick-ok') { commitPicker(); return; }
  if (act === 'pick-prev') { if (pickState) { pickState.m--; if (pickState.m < 0) { pickState.m = 11; pickState.y--; } renderPicker(); } return; }
  if (act === 'pick-next') { if (pickState) { pickState.m++; if (pickState.m > 11) { pickState.m = 0; pickState.y++; } renderPicker(); } return; }
  if (act === 'pick-today') { const nn = new Date(); if (pickState) { pickState.y = nn.getFullYear(); pickState.m = nn.getMonth(); pickState.d = nn.getDate(); renderPicker(); } return; }
  if (act === 'pick-day') {
    const dd = parseInt(btn.getAttribute('data-day'), 10);
    const sh = parseInt(btn.getAttribute('data-shift') || '0', 10);
    if (pickState) {
      if (sh === -1) { pickState.m--; if (pickState.m < 0) { pickState.m = 11; pickState.y--; } }
      else if (sh === 1) { pickState.m++; if (pickState.m > 11) { pickState.m = 0; pickState.y++; } }
      pickState.d = dd;
      renderPicker();
    }
    return;
  }
  if (act === 'pick-h') { if (pickState) { pickState.h12 = parseInt(btn.getAttribute('data-h'), 10); renderPicker(); } return; }
  if (act === 'pick-mi') { if (pickState) { pickState.mi = parseInt(btn.getAttribute('data-mi'), 10); renderPicker(); } return; }
  if (act === 'pick-ap') { if (pickState) { pickState.ap = btn.getAttribute('data-ap'); renderPicker(); } return; }
  if (act === 'study-start') {
    const sid5 = btn.getAttribute('data-subject'), tid5 = btn.getAttribute('data-topic');
    const s5 = reviewSubject(sid5), t5 = s5 ? topicById(s5, tid5) : null;
    if (!t5) return;
    const cur = timerState();
    const base = cur && cur.key === localKey(t5) && !cur.running && cur.left ? cur.left : STUDY_MIN * 60;
    timerSave({ key: localKey(t5), sid: sid5, tid: tid5, left: base, running: true, endAt: Date.now() + base * 1000 });
    studyTickStart();
    try { viewerStudyPaint(); } catch (eVS1) {}
    if (ui.sheet === 'subject') renderReviewSheet();
    return;
  }
  if (act === 'study-pause') {
    const cur2 = timerState();
    if (cur2 && cur2.running) { cur2.left = timerLeft(cur2); cur2.running = false; timerSave(cur2); studyTickStop(); }
    try { viewerStudyPaint(); } catch (eVS2) {}
    if (ui.sheet === 'subject') renderReviewSheet();
    return;
  }
  if (act === 'study-reset') {
    timerSave(null);
    studyTickStop();
    try { viewerStudyPaint(); } catch (eVS3) {}
    if (ui.sheet === 'subject') renderReviewSheet();
    return;
  }
  if (act === 'viewer-external') {
    /* v299: نفس الملف في مشغّل التليفون — صفحة معاينة شيربوينت بتتفتح في المتصفح/تطبيق PDF */
    const uExt = srcViewUrl(currentViewerSubject, currentViewerTopic) || srcUrl(currentViewerSubject, currentViewerTopic);
    if (!uExt) { snack('الملف ده مش مربوط برابط خارجي', null); return; }
    try { if (window.Mataloub && window.Mataloub.openExternal) { window.Mataloub.openExternal(uExt); return; } } catch (e) {}
    try { const wE = window.open(uExt, '_blank'); if (!wE) location.href = uExt; } catch (e2) { try { location.href = uExt; } catch (e3) {} }
    return;
  }
  if (act === 'ms-signin' || act === 'viewer-signin') {
    const ss = act === 'viewer-signin' ? currentViewerSubject : reviewSubject(btn.getAttribute('data-subject'));
    const tt = act === 'viewer-signin' ? currentViewerTopic : (ss ? topicById(ss, btn.getAttribute('data-topic')) : null);
    const uu = ss && tt ? (srcViewUrl(ss, tt) || srcUrl(ss, tt)) : '';
    if (!uu) { snack('الملف ده مش مربوط بمسار في شيربوينت', null); return; }
    if (act === 'viewer-signin') closeViewer();
    try { const w = window.open(uu, '_blank'); if (!w) location.href = uu; } catch (e) { try { location.href = uu; } catch (e2) {} }
    snack('سجّل دخول الجامعة، وبعدين ارجع واعمل «جرّب التنزيل تاني»', null);
    return;
  }
  if (act === 'open-in-app-topic') {
    /* v303: المسار الداخلي بقى اختياري — بيتفتح بالقصد من صفحة الملف */
    ui.forceInApp = 1;
    try { openFileFlow(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); } catch (eIA) {}
    setTimeout(function () { ui.forceInApp = 0; }, 8000);
    return;
  }
  if (act === 'open-external-topic') {
    /* v302: مسار مستقل عن محرّك الـPDF — الملف يتفتح في مشغّل التليفون/المتصفح */
    const sX = reviewSubject(btn.getAttribute('data-subject'));
    const tX = sX ? topicById(sX, btn.getAttribute('data-topic')) : null;
    const uX = srcViewUrl(sX, tX) || srcUrl(sX, tX);
    if (!uX) { snack('مفيش رابط خارجي للملف ده', null); return; }
    diagLog('ext', { name: String(baseName(tX && tX.path) || '').slice(0, 20) });
    try { if (window.Mataloub && window.Mataloub.openExternal) { window.Mataloub.openExternal(uX); return; } } catch (eX) {}
    try { const wX = window.open(uX, '_blank'); if (!wX) location.href = uX; } catch (eX2) { try { location.href = uX; } catch (eX3) {} }
    return;
  }
  if (act === 'dl-retry') {
    const s6 = reviewSubject(btn.getAttribute('data-subject'));
    const t6 = s6 ? topicById(s6, btn.getAttribute('data-topic')) : null;
    if (!t6) return;
    ui.saveBlock = null;
    if (ui.sheet === 'subject') renderReviewSheet();
    openFileFlow(s6.id, t6.id);
    return;
  }
  if (act === 'local-del') {
    const s7 = reviewSubject(btn.getAttribute('data-subject'));
    const t7 = s7 ? topicById(s7, btn.getAttribute('data-topic')) : null;
    if (!t7) return;
    askConfirm({ title: 'مسح النسخة', text: 'هتمسح النسخة اللي على الجهاز من «' + (t7.title || '') + '». الأصل في شيربوينت زي ما هو، وتقدر تنزله تاني.', yes: 'امسح النسخة', op: 'do-local-del', key: localKey(t7) });
    return;
  }
  if (act === 'do-local-del') {
    const k7 = btn.getAttribute('data-key') || '';
    closeModal();
    deleteLocalCopy(k7).then(function () {
      if (ui.sheet === 'subject') renderReviewSheet();
      snack('اتمسحت من المكتبة · الأصل في شيربوينت زي ما هو', null);
    });
    return;
  }
  if (act === 'viewer-del') {
    const t8 = currentViewerTopic;
    if (!t8) return;
    const k8 = localKey(t8);
    closeViewer();
    deleteLocalCopy(k8).then(function () {
      if (ui.sheet === 'subject') renderReviewSheet();
      snack('اتمسحت النسخة التالفة · جرّب تنزلها تاني', null);
    });
    return;
  }
  if (act === 'sub-open') { pushPageHistory(); ui.sub = btn.getAttribute('data-id'); render(); return; }
  if (act === 'lang-set') { setLang(btn.getAttribute('data-lang')); return; }
  if (act === 'sub-close') { closePageNow(true); return; }
  if (act === 'tt-day') { ui.ttDay = btn.getAttribute('data-day') || ''; render(); return; }
  if (act === 'sync-open') { openModal({ kind: 'sync-info', payload: syncPayload() }); return; }
  if (act === 'sync-what') { openModal({ kind: 'sync-what' }); return; }
  if (act === 'sync-key-gen') {
    const k = syncKeyGen();
    syncKeySet(k);
    syncKeyPendingSet(k);
    syncTestSet(null);
    snack('المفتاح اتولد — انسخه وحطه في Code.gs', null);
    openModal({ kind: 'sync-info', payload: syncPayload() });
    return;
  }
  if (act === 'sync-key-copy') {
    const k = syncKeyGet();
    const inp = document.getElementById('syncKeyOut');
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(k); } catch (e) {}
    try { if (inp) { inp.removeAttribute('readonly'); inp.select(); document.execCommand('copy'); inp.setAttribute('readonly', 'readonly'); } } catch (e) {}
    snack('المفتاح اتنسخ', null);
    return;
  }
  if (act === 'sync-key-done') {
    syncKeyPendingSet('');
    snack('تمام — المفتاح مش هيظهر تاني', null);
    openModal({ kind: 'sync-info', payload: syncPayload() });
    return;
  }
  if (act === 'sync-url-save') {
    const inpU = document.getElementById('syncUrl');
    const vU = inpU ? String(inpU.value || '').trim() : '';
    if (!syncUrlOk(vU)) { snack('الرابط مش شكله صح — لازم يبدأ بـ https://script.google.com/macros/s/ وينتهي بـ /exec', null); return; }
    syncUrlSet(vU);
    if (inpU) inpU.value = '';
    syncTestSet(null);
    snack('الرابط اتحفظ على الجهاز', null);
    openModal({ kind: 'sync-info', payload: syncPayload() });
    return;
  }
  if (act === 'sync-url-del') {
    syncUrlSet('');
    syncTestSet(null);
    snack('الرابط اتشال من الجهاز', null);
    openModal({ kind: 'sync-info', payload: syncPayload() });
    return;
  }
  if (act === 'sync-cancel') {
    if (ui.sync) { ui.sync.cancel = true; ui.sync.msg = 'بوقف الرفع…'; }
    const mc = document.getElementById('syncUpMsg');
    if (mc) mc.textContent = 'بوقف الرفع…';
    return;
  }
  if (act === 'sync-upload') {
    const msgU = document.getElementById('syncUpMsg');
    if (!syncUrlGet()) { if (msgU) msgU.textContent = 'مفيش رابط متسجل'; return; }
    /* v443: الحالة بتتخزن في ui.sync عشان تفضل باينة لو الشاشة اترسمت تاني */
    ui.sync = { busy: true, cancel: false, msg: 'برفع البيانات…', step: 0, total: 0, at: Date.now() };
    if (msgU) msgU.textContent = ui.sync.msg;
    /* v444: نعيد رسم النافذة عشان زرار «قف» يظهر فعلًا وهو بيرفع */
    try { openModal({ kind: 'sync-info', payload: syncPayload() }); } catch (eRm) {}
    const setSyncMsg = function (t) { if (ui.sync) ui.sync.msg = t; const m = document.getElementById('syncUpMsg'); if (m) m.textContent = t; };
    syncUpload().then(function (r) {
      if (ui.sync && ui.sync.cancel) { ui.sync.busy = false; setSyncMsg('الرفع اتوقف'); snack('الرفع اتوقف', null); return; }
      const stU = document.getElementById('syncLastState');
      if (!r.ok) {
        syncLastSet({ ok: false, at: Date.now(), msg: r.msg || '', size: r.size || 0 });
        if (stU) stU.textContent = syncLastLine();
        if (ui.sync) ui.sync.busy = false;
        const mFail = document.getElementById('syncUpMsg');
        if (mFail) mFail.textContent = 'فشل: ' + (r.msg || '');
        if (ui.sync) ui.sync.msg = 'فشل: ' + (r.msg || '');
        snack('الرفع فشل', null);
        return;
      }
      try { syncSnapSet(syncSnapBuild()); } catch (e) {}
      const m2U = document.getElementById('syncUpMsg');
      if (m2U) m2U.textContent = 'البيانات اترفعت ✓ — برفع الصور…';
      return syncImagesUpload(function (i, n) {
        if (ui.sync) { ui.sync.step = i; ui.sync.total = n; ui.sync.msg = 'برفع الصور ' + i + '/' + n + '…'; }
        const elP = document.getElementById('syncUpMsg');
        if (elP) elP.textContent = 'برفع الصور ' + i + '/' + n + '…';
      }).then(function (im) {
        if (ui.sync) ui.sync.busy = false;
        const extra = im.total
          ? (' · صور: ' + im.done + ' اترفعت' + (im.skipped ? ' · ' + im.skipped + ' موجودة' : '') + (im.failed ? ' · ' + im.failed + ' فشلت' + (im.msg ? ' (' + im.msg + ')' : '') : ''))
          : ' · مفيش صور';
        syncLastSet({ ok: im.failed === 0, at: Date.now(), msg: (r.msg || '') + extra, size: r.size || 0 });
        const st2 = document.getElementById('syncLastState');
        if (st2) st2.textContent = syncLastLine();
        const m3 = document.getElementById('syncUpMsg');
        if (m3) m3.textContent = 'اترفع ✓ ' + (r.msg || '') + extra;
        if (ui.sync) ui.sync.msg = 'اترفع ✓ ' + (r.msg || '') + extra;
        snack(im.failed ? 'فيه صور مرفعتش' : 'اترفع على جوجل درايف', null);
      });
    });
    return;
  }
  if (act === 'sync-url-test') {
    const mEl = document.getElementById('syncUrlMsg');
    if (!syncUrlGet()) { if (mEl) mEl.textContent = 'مفيش رابط متسجل — احفظ الرابط الأول'; return; }
    if (mEl) mEl.textContent = 'بجرب الاتصال…';
    syncPing().then(function (r) {
      syncTestSet({ ok: !!r.ok, at: Date.now(), msg: r.msg || '' });
      const st = document.getElementById('syncUrlState');
      if (st) st.textContent = 'الرابط متسجل ✓ · ' + syncTestLine();
      const m2 = document.getElementById('syncUrlMsg');
      if (m2) m2.textContent = (r.ok ? 'الاتصال شغال ✓ ' : 'مش شغال: ') + (r.msg || '');
      snack(r.ok ? 'الاتصال شغال' : 'الاتصال مش شغال', null);
    });
    return;
  }
  if (act === 'drive-open-page') {
    driveAutoRenew();
    pushPageHistory();
    ui.drivePage = true;
    const stD = drvState();
    stD.stack = [];
    stD.items = null;
    render();
    if (syncUrlGet() && syncKeyGet()) drvLoad();
    return;
  }
  if (act === 'drv-refresh') { drvState().items = null; drvLoad(); return; }
  if (act === 'drv-open') {
    const stO = drvState();
    stO.stack.push({ id: btn.getAttribute('data-id'), name: btn.getAttribute('data-name') || 'مجلد' });
    stO.items = null;
    stO.msg = 'بجيب الملفات…';
    render();
    drvLoad();
    return;
  }
  if (act === 'drv-up') {
    const stU = drvState();
    stU.stack.pop();
    stU.items = null;
    stU.msg = 'بجيب الملفات…';
    render();
    drvLoad();
    return;
  }
  if (act === 'drv-dl') { drvDownload(btn.getAttribute('data-id'), btn.getAttribute('data-name') || 'ملف'); return; }
  if (act === 'drv-pick') { const inpF = document.getElementById('drvFile'); if (inpF) inpF.click(); return; }
  if (act === 'drive-close') { ui.driveRenameId = null; closePageNow(true); return; }
  if (act === 'drive-subj-rule') {
    driveRuleSet(btn.getAttribute('data-subject'), btn.getAttribute('data-val'));
    render();
    return;
  }
  if (act === 'drive-sel-filter') {
    ui.driveSelFilter = btn.getAttribute('data-val') || 'all';
    render();
    return;
  }
  if (act === 'drive-refresh') { driveRefresh(); return; }
  if (act === 'drive-open-file') { const u = btn.getAttribute('data-url'); if (u) window.open(u, '_blank'); return; }
  if (act === 'drive-rename') { ui.driveRenameId = btn.getAttribute('data-id'); render(); return; }
  if (act === 'drive-rename-save') {
    const id0 = btn.getAttribute('data-id');
    const inp = document.getElementById('driveRenameInput');
    const nm = inp ? String(inp.value || '').trim() : '';
    const tok = driveTokenLive();
    if (!id0 || !nm || !tok) { snack('مش قادر أغيّر الاسم', null); return; }
    fetch('https://www.googleapis.com/drive/v3/files/' + id0, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nm })
    }).then(function (r) {
      if (!r.ok) { snack('جوجل رفضت التغيير', null); return; }
      ui.driveRenameId = null;
      driveRefresh();
      snack('الاسم اتغيّر', null);
    }).catch(function () { snack('مامشيش', null); });
    return;
  }
  if (act === 'drive-skip') {
    const k = btn.getAttribute('data-key') || '';
    const willUpload = !driveSkipped()[k];
    driveSetSkip(k, willUpload);
    render();
    return;
  }
  if (act === 'drive-mode') { driveSaveCfg({ mode: btn.getAttribute('data-val') || 'auto' }); scheduleAutoBackup(); render(); return; }
  if (act === 'drive-mode-cycle') {
    const order = ['auto', '15', '60', 'manual'];
    const i0 = order.indexOf(driveMode());
    const next = order[(i0 + 1) % order.length];
    driveSaveCfg({ mode: next });
    scheduleAutoBackup();
    render();
    snack('النسخ التلقائي: ' + driveModeLabel(next), null);
    return;
  }
  if (act === 'settings-close') {
    ui.tab = (ui.lastTab && ui.lastTab !== 'settings') ? ui.lastTab : 'today';
    ui.lastTab = null;
    render(true);
    return;
  }
  if (act === 'drive-save-id') {
    const el = document.getElementById('driveClientId');
    const v = el ? String(el.value || '').trim() : '';
    if (!v) { snack('الصق المعرّف الأول', null); return; }
    driveSaveCfg({ clientId: v });
    render(); snack('المعرّف اتحفظ', null); return;
  }
  if (act === 'drive-connect') { driveConnect(); return; }
  if (act === 'drive-backup') { driveBackup(); return; }
  if (act === 'drive-auto') { driveSaveCfg({ auto: driveCfg().auto === false }); render(); return; }
  if (act === 'ms-save') {
    const el = document.getElementById('msEmail');
    const v = el ? String(el.value || '').trim() : '';
    if (!v) { snack('اكتب إيميل الجامعة', null); return; }
    store.meta = store.meta || {};
    store.meta.msAccount = v;
    saveStore(); render(); snack('اتحفظ', null); return;
  }
  if (act === 'me-save') {
    const el = document.getElementById('meEmail');
    const v = el ? String(el.value || '').trim() : '';
    if (!v) { snack(T('اكتب الإيميل الأول', 'Type the email first'), null); return; }
    store.meta = store.meta || {};
    store.meta.meEmail = v;
    saveStore(); render(); snack(T('اتحفظ', 'Saved'), null); return;
  }
  if (act === 'ms-login') { window.open('https://login.microsoftonline.com/', '_blank'); return; }
  if (act === 'ms-switch') { store.meta = store.meta || {}; store.meta.msAccount = ''; saveStore(); render(); return; }
  if (act === 'storage-open-page') { pushPageHistory(); ui.storagePage = true; render(); if (!storageCache) storageScan().then(function () { if (ui.storagePage) render(); }); return; }
  if (act === 'storage-close') { closePageNow(true); return; }
  if (act === 'mark-open') {
    if (btn.dataset && btn.dataset.dragged === '1') { delete btn.dataset.dragged; return; }
    if (Date.now() < markClickBlock) return;
    const nid0 = btn.getAttribute('data-note') || '';
    const tid0 = btn.getAttribute('data-topic') || '';
    const cnt0 = parseInt(btn.getAttribute('data-count') || '1', 10) || 1;
    if (!currentViewerSubject || !nid0) return;
    if (cnt0 > 1) {
      const pageNo = parseInt(btn.getAttribute('data-page') || '0', 10);
      openModal({ kind: 'page-notes', sid: currentViewerSubject.id, tid: tid0, page: pageNo });
      return;
    }
    openModal({ kind: 'note-view', sid: currentViewerSubject.id, tid: tid0, nid: nid0 });
    return;
  }
  if (act === 'st-open') { stOpen(btn.getAttribute('data-key'), btn.getAttribute('data-img') === '1'); return; }
  if (act === 'st-type') { ui.storageType = btn.getAttribute('data-val') || 'all'; paintStorage(); return; }
  if (act === 'st-size') { ui.storageSize = btn.getAttribute('data-val') || 'all'; paintStorage(); return; }
  if (act === 'st-subj') { ui.storageSubject = btn.getAttribute('data-val') || ''; paintStorage(); return; }
  if (act === 'storage-toggle') { ui.storageOpen = !ui.storageOpen; ui.confirmStorageKey = null; paintStorage(); return; }
  if (act === 'storage-sel') {
    const kk = btn.getAttribute('data-key') || '';
    const sel = stSelected();
    if (sel[kk]) delete sel[kk]; else sel[kk] = true;
    ui.confirmSelDel = false;
    paintStorage();
    return;
  }
  if (act === 'storage-selall') {
    const c0 = storageCache;
    if (c0) {
      const sel = stSelected();
      c0.files.forEach(function (f) { sel[f.key] = true; });
      c0.imgs.forEach(function (f) { sel[f.key] = true; });
    }
    paintStorage();
    return;
  }
  if (act === 'storage-selnone') { ui.stSel = {}; ui.confirmSelDel = false; paintStorage(); return; }
  if (act === 'storage-delsel') {
    const keys0 = stSelKeys();
    if (!keys0.length) return;
    askConfirm({ title: 'مسح المحدد', text: 'هتمسح ' + keys0.length + ' حاجة (' + fmtBytes(stSelSize()) + ') من الجهاز. الأصل في شيربوينت زي ما هو.', yes: 'امسح ' + keys0.length, op: 'do-storage-delsel' });
    return;
  }
  if (act === 'do-storage-delsel') {
    const keys = stSelKeys();
    closeModal();
    ui.stSel = {};
    (async function () {
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].indexOf('note:') === 0) await fileDel(keys[i]);
        else await deleteLocalCopy(keys[i]);
      }
      await dropNoteImages(keys);
      await storageScan();
      paintStorage();
      snack('اتمسح ' + keys.length + ' عنصر', null);
    })();
    return;
  }
  if (act === 'storage-del') {
    const k9 = btn.getAttribute('data-key') || '';
    const nm9 = String(btn.getAttribute('data-name') || '').trim();
    askConfirm({ title: 'مسح من الجهاز', text: 'هتمسح «' + (nm9 || 'الحاجة دي') + '» من النسخة اللي على الجهاز. الأصل في شيربوينت زي ما هو.', yes: 'امسح', op: 'do-storage-del', key: k9 });
    return;
  }
  if (act === 'do-storage-del') {
    const k9 = btn.getAttribute('data-key') || '';
    closeModal();
    deleteLocalCopy(k9).then(function () { return storageScan(); }).then(function () { paintStorage(); snack('اتمسح · المساحة اتفضّت', null); });
    return;
  }
  if (act === 'storage-clear-notes') {
    if (!ui.confirmClearNotes) { ui.confirmClearNotes = true; paintStorage(); return; }
    ui.confirmClearNotes = false;
    clearNoteImages().then(function (n) { return storageScan(); }).then(function () { paintStorage(); snack('اتمسحت صور الملاحظات', null); });
    return;
  }
  if (act === 'storage-clear-cache') {
    askConfirm({ title: 'مسح الكاش', text: 'هتمسح ملفات النسخ القديمة بس، وبياناتك وملاحظاتك مش هتتأثر.', yes: 'امسح الكاش', op: 'do-storage-clear-cache' });
    return;
  }
  if (act === 'do-storage-clear-cache') {
    closeModal();
    clearAppCache().then(function () { return storageScan(); }).then(function () { paintStorage(); snack('الكاش اتمسح', null); });
    return;
  }
  if (act === 'pdf-retry') {
    const vb = document.getElementById('viewerBody');
    if (vb && viewerUrl) renderPdfInto(vb, viewerUrl, currentViewerName, currentViewerTopic);
    return;
  }
  if (act === 'crop-undo') { if (pendingCrop && pendingCrop.strokes && pendingCrop.strokes.length) { pendingCrop.strokes.pop(); pendingCrop.repaint(); } return; }
  if (act === 'crop-clear') { if (pendingCrop && pendingCrop.repaint) { pendingCrop.strokes = []; pendingCrop.repaint(); } return; }
  if (act === 'crop-attach') { attachCropToNote(); return; }
  if (act === 'crop-save') { snippetToNote(); return; }
  if (act === 'crop-share') { shareCrop(); return; }
  if (act === 'file-open') { openFileFlow(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  if (act === 'gr-file-open') { openFileFlow(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  if (act === 'dl-lib') {
    const sid4 = btn.getAttribute('data-subject'), tid4 = btn.getAttribute('data-topic');
    const s4 = reviewSubject(sid4);
    const t4 = s4 ? topicById(s4, tid4) : null;
    const u4 = s4 && t4 ? srcUrl(s4, t4) : '';
    const why4 = s4 && t4 ? libBlockReason(s4, t4) : 'nourl';
    if (why4) { snack(why4 === 'oldapp' ? 'نسخة التطبيق اللي عندك قديمة ومفيهاش التنزيل. نزّل آخر نسخة من نفس اللينك' : (why4 === 'nourl' ? 'الملف ده مش مربوط بمسار في شيربوينت' : 'ده بيشتغل جوه التطبيق بس'), null); return; }
    nativeFetch(u4, baseName(t4.path) || t4.title, '', 'file:' + t4.id);
    snack('بينزل ويستقر في المكتبة…', null);
    return;
  }
  if (act === 'diag-share') { diagShare(); return; }
  if (act === 'diag-clear') { diagLogArr.length = 0; try { localStorage.removeItem('matloub.diag'); } catch (e) {} render(); snack('اتمسح السجل', null); return; }
  if (act === 'backup-json') { backupJson(); return; }
  if (act === 'backup-full') { backupFull(); return; }
  if (act === 'backup-csv') { backupCsv(); return; }
  if (act === 'import-open') { el.importFile.click(); return; }
  if (act === 'import-now') { applyImport(); return; }
  if (act === 'safety-restore') { restoreSafety(); return; }
  if (act === 'reset-ask') {
    askConfirm({ title: 'مسح بيانات الجهاز', text: 'هيمسح التعليم والتعديلات اللي عملتها في التطبيق على الجهاز ده. مش هيلمس الملفات الأصلية ولا ملاحظاتك اللي في شيربوينت.', yes: 'امسح البيانات', op: 'do-reset' });
    return;
  }
  if (act === 'confirm-yes') {
    const m0 = ui.modal || {};
    const op0 = m0.op || '';
    const key0 = m0.key || '';
    closeModal();
    if (op0 === 'notif-clear') {
      notifClearAll();
      snack(T('اتمسحوا كلهم', 'All cleared'), null);
      return;
    }
    if (op0 === 'del-item' && key0) { deleteItem(key0); return; }
    if (op0 === 'trash-drop' && key0) { trashDrop(key0); render(); snack('اتمسح نهائي', null); return; }
    if (op0 === 'do-note-merge' && key0) {
      const bits = key0.split('|');
      const sidM = bits[0], tidM = bits[1] || null, srcM = bits[2], dstM = bits[3];
      const snap = mergeNotes(sidM, tidM, srcM, dstM);
      if (!snap) { snack('مقدرتش أدمجهم', null); return; }
      snack('الملاحظتين بقوا واحدة', function () {
        undoNoteMerge(sidM, tidM, snap);
        snack('رجعتهم ملاحظتين تاني', null);
      });
      return;
    }
    if (op0 === 'do-note-del' && key0) {
      const bits = key0.split('|');
      const s2 = reviewSubject(bits[0]);
      const tid2 = bits[1] || null;
      const nid2 = bits[2];
      if (s2) {
        const list = noteListFor(s2, tid2) || [];
        const i = list.map(function (n) { return String(n.id); }).indexOf(String(nid2));
        if (i >= 0) {
          const goneN = list[i];
          trashAdd('note', (goneN.text || 'ملاحظة'), Object.assign({}, goneN), { sid: s2.id, tid: tid2 });
          list.splice(i, 1);
        }
        notesChanged(s2.id);
      }
      snack('اتمسحت الملاحظة', null);
      return;
    }
    if (op0 === 'mng-del-sub' && key0) {
      const arr = mngSubjects();
      const i = arr.map(function (x) { return x.id; }).indexOf(key0);
      if (i >= 0) {
        const gone = arr[i];
        trashAdd('subject', gone.title, JSON.parse(JSON.stringify(gone)), {});
        (gone.topics || []).forEach(function (t) { try { const k = localKey(t); if (k) fileDel(k); } catch (e) {} });
        arr.splice(i, 1);
        saveStore();
      }
      render();
      snack('المادة اتمسحت', null);
      return;
    }
    if (op0 === 'mng-del-topic' && key0) {
      const bits = key0.split('|');
      const s2 = reviewSubject(bits[0]);
      const t2 = s2 ? topicById(s2, bits[1]) : null;
      if (s2 && t2) {
        const kids = childrenOf(s2, t2.id);
        const all = kids.concat([t2]);
        trashAdd(kids.length ? 'chapter' : 'file', t2.title, { topic: JSON.parse(JSON.stringify(t2)), kids: JSON.parse(JSON.stringify(kids)) }, { sid: s2.id });
        all.forEach(function (x) {
          try { const k = localKey(x); if (k) { fileDel(k); const m2 = localFilesMap(); delete m2[k]; } } catch (e) {}
        });
        s2.topics = (s2.topics || []).filter(function (x) { return all.indexOf(x) === -1; });
        if (store.review && store.review.noteMap) {
          all.forEach(function (x) {
            const k = x.srcKey ? ('t:' + x.srcKey) : '';
            if (k && store.review.noteMap[k]) delete store.review.noteMap[k];
          });
        }
        saveStore();
      }
      render();
      snack('اتمسح', null);
      return;
    }
    if (op0 === 'do-storage-del' && key0) {
      deleteLocalCopy(key0).then(function () { return storageScan(); }).then(function () { paintStorage(); snack('اتمسح · المساحة اتفضّت', null); });
      return;
    }
    if (op0 === 'do-storage-delsel') {
      const keys = stSelKeys();
      ui.stSel = {};
      (async function () {
        for (let i = 0; i < keys.length; i++) {
          if (keys[i].indexOf('note:') === 0) await fileDel(keys[i]);
          else await deleteLocalCopy(keys[i]);
        }
        await dropNoteImages(keys);
        await storageScan();
        paintStorage();
        snack('اتمسح ' + keys.length + ' عنصر', null);
      })();
      return;
    }
    if (op0 === 'do-storage-clear-cache') {
      clearAppCache().then(function () { return storageScan(); }).then(function () { paintStorage(); snack('الكاش اتمسح', null); });
      return;
    }
    if (op0 === 'do-local-del' && key0) {
      deleteLocalCopy(key0).then(function () {
        if (ui.sheet === 'subject') renderReviewSheet();
        snack('اتمسحت من المكتبة · الأصل في شيربوينت زي ما هو', null);
      });
      return;
    }
    if (op0 === 'do-reset') {
      store = null;
      state.items = [];
      ui.confirmReset = false;
      if (db) idbSet(DB_KEY, null).catch(function () {});
      try {
        localStorage.removeItem(KEY);
        localStorage.removeItem(KEY_V1);
      } catch (e) {}
      loadTasks();
      render();
      snack('اتمسحت بيانات الجهاز', null);
      return;
    }
    return;
  }
  if (act === 'tt-extra') { savePrefs({ hideExtra: !prefs.hideExtra }); render(); return; }
  if (act === 'extra-add-open') {
    ui.extraDraft = { day: ui.ttDay || ttDayKey(new Date()), from: '', to: '', s: '', p: '', grp: '' };
    openModal({ kind: 'extra-add' });
    return;
  }
  if (act === 'extra-day') { if (ui.extraDraft) { ui.extraDraft.day = btn.getAttribute('data-day'); renderModal(); } return; }
  if (act === 'extra-save') {
    const gv = function (k) { const n = el.modalBody.querySelector('[data-x="' + k + '"]'); return n ? String(n.value || '').trim() : ''; };
    const nm = gv('s'), fr = gv('from'), to2 = gv('to'), pl = gv('p'), gp = gv('grp');
    if (!nm) { snack('اكتب اسم الحصة', null); return; }
    if (!fr) { snack('حدد وقت البداية', null); return; }
    const arr = (prefs.extraClasses || []).slice();
    const daySel = (ui.extraDraft && ui.extraDraft.day) || ttDayKey(new Date());
    const xid = 'x' + Date.now().toString(36);
    arr.push({ id: xid, day: daySel, from: fr, to: to2, s: nm, p: pl, grp: gp });
    savePrefs({ extraClasses: arr });
    ui.ttDay = daySel;
    ui.extraDraft = null;
    closeModal();
    render();
    /* v287: الحصة الجديدة كانت بتظهر من غير أي حركة — دلوقتي بتنزل في مكانها بحركة قصيرة */
    try {
      const fresh = document.querySelector('.tt-slot[data-xid="' + xid + '"]');
      if (fresh) {
        fresh.classList.add('tt-slot-new');
        setTimeout(function () { try { fresh.classList.remove('tt-slot-new'); } catch (e) {} }, 520);
        try { fresh.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }
    } catch (e) {}
    snack('اتضافت الحصة الإضافية', null);
    return;
  }
  if (act === 'extra-restore') { savePrefs({ extraHidden: [] }); render(); snack('رجعت الحصص الإضافية', null); return; }
  if (act === 'extra-del') {
    const xid = btn.getAttribute('data-id');
    const isBuiltin = TT_EXTRA.some(function (x) { return x.id === xid; });
    if (isBuiltin) savePrefs({ extraHidden: (prefs.extraHidden || []).concat([xid]) });
    else savePrefs({ extraClasses: (prefs.extraClasses || []).filter(function (x) { return x.id !== xid; }) });
    render();
    snack('اتمسحت الحصة الإضافية', null);
    return;
  }
  if (act === 'day-toggle') {
    const key = btn.getAttribute('data-key');
    ui.openDays[key] = !ui.openDays[key];
    render();
    return;
  }
  if (act === 'subject-open') { openSheet('subject', id); return; }
  if (act === 'topic-done') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (s && t) {
      const was = leafPct(t);
      setLeafPct(t, 100);
      saveStore();
      linkItemsDoneFromTopic(s, t, true);
      render(true);
      snack('خلصت: ' + t.title, function () { setLeafPct(t, was); saveStore(); linkItemsDoneFromTopic(s, t, was >= 100); render(); });
    }
    return;
  }
  if (act === 'topic-again') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (s && t) {
      const wasDone = t.done;
      t.again = true;
      t.againAt = isoDate(addDays(new Date(), 1));
      t.done = false;
      t.doneAt = '';
      saveStore();
      linkItemsDoneFromTopic(s, t, false);
      render(true);
      snack('هيرجع بكرة: ' + t.title, function () { t.again = false; t.againAt = ''; t.done = wasDone; saveStore(); linkItemsDoneFromTopic(s, t, wasDone); render(); });
    }
    return;
  }
  if (act === 'subject-start') {
    const sidS = btn.getAttribute('data-id');
    setSubjectStarted(sidS, true);
    /* v477: «ابدأ» بيفتح المادة نفسها، مش بيشغّل العداد وبس */
    try { if (!(ui.sheet === 'subject' && ui.reviewSubject === sidS)) openSheet('subject', sidS); } catch (eSS) {}
    return;
  }
  if (act === 'subject-stop') { setSubjectStarted(btn.getAttribute('data-id'), false); return; }
  if (act === 'est-edit') {
    openModal({ kind: 'est', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') });
    return;
  }
  if (act === 'est-cancel') { closeModal(); return; }
  if (act === 'est-reset') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (!s || !t) return;
    delete estMap()[topicEstKey(s, t)];
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    snack('رجّعت التقدير بتاعنا', null);
    return;
  }
  if (act === 'est-save') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (!s || !t) return;
    const inp = el.modalBody.querySelector('[data-est-input]');
    const v = inp ? parseInt(inp.value, 10) : NaN;
    if (!isFinite(v) || v < 0) { snack('اكتب دقايق صحيحة', null); return; }
    estMap()[topicEstKey(s, t)] = Math.min(v, 60 * 100);
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    snack('الوقت بقى ' + fmtEst(v) + ' (تقديرك)', null);
    return;
  }
  if (act === 'rsheet-edit') {
    openModal({ kind: 'rename', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') });
    return;
  }
  if (act === 'rtopic-toggle') {
    const key = btn.getAttribute('data-topic');
    ui.openTopics[key] = !ui.openTopics[key];
    renderReviewSheet();
    return;
  }
  if (act === 'add-local') { closeModal(); pickLocalFile(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  if (act === 'open-local') { closeModal(); openLocalTopic(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  if (act === 'open-embed') { closeModal(); openEmbedTopic(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  if (act === 'undo') {
    const id = btn.getAttribute('data-id');
    const it = state.items.filter(function (x) { return x.id === id; })[0];
    if (it) { it.done = false; it.doneAt = ''; it.again = false; it.againAt = ''; doneLogRemove(it.id); persist(); render(); snack('رجّعتها للقائمة', null); }
    return;
  }
  if (act === 'del-local-ask') { openModal({ kind: 'del-local', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') }); return; }
  if (act === 'del-local') { closeModal(); deleteLocal(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  /* v372: اللي خلص بقى في نافذة لوحده — الشريحة بتفتحها بدل ما تفتح قايمة جوه الصفحة. */
  if (act === 'day-done') { const k = btn.getAttribute('data-key'); openSheet('done', k); return; }
  if (act === 'item-open') {
    ui.reviewItem = btn.getAttribute('data-topic');
    renderReviewSheet();
    el.sheetWrap.hidden = false;
    el.sheet.scrollTop = 0;
    saveNav();
    if (navTopKind() !== 'item') navPushLayer('item', function () { ui.reviewItem = null; renderReviewSheet(); saveNav(); });
    return;
  }
  if (act === 'item-close') { ui.reviewItem = null; renderReviewSheet(); return; }
  if (act === 'item-open-file') { openEmbedTopic(btn.getAttribute('data-subject'), btn.getAttribute('data-topic')); return; }
  if (act === 'item-pct') {
    const sid2 = btn.getAttribute('data-subject'), tid2 = btn.getAttribute('data-topic');
    const ss = reviewSubject(sid2), tt = ss ? topicById(ss, tid2) : null;
    if (!tt) return;
    const was = leafPct(tt);
    const val = parseInt(btn.getAttribute('data-val'), 10);
    setLeafPct(tt, isFinite(val) ? val : 0);
    saveStore();
    renderReviewSheet();
    render();
    if (leafPct(tt) >= 100) snack('خلصت: ' + tt.title, function () { setLeafPct(tt, was); saveStore(); renderReviewSheet(); render(); });
    else snack('التقدم بقى ' + leafPct(tt) + '%', null);
    return;
  }
  if (act === 'item-toggle') {
    const sid2 = btn.getAttribute('data-subject'), tid2 = btn.getAttribute('data-topic');
    const ss = reviewSubject(sid2), tt = ss ? topicById(ss, tid2) : null;
    if (!tt) return;
    const willDone = leafPct(tt) < 100;
    setLeafPct(tt, willDone ? 100 : 0);
    saveStore();
    linkItemsDoneFromTopic(ss, tt, willDone);
    renderReviewSheet();
    render();
    return;
  }
  if (act === 'item-note') {
    openModal({ kind: 'note-new', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null });
    return;
  }
  if (act === 'chapter-open') {
    openChapterPage(btn.getAttribute('data-topic'));
    return;
  }
  if (act === 'chapter-close') {
    closeChapterPage();
    return;
  }
  if (act === 'chp-note') {
    openModal({ kind: 'note-new', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null });
    return;
  }
  if (act === 'plan-regen') {
    const sP = reviewSubject(btn.getAttribute('data-subject'));
    if (sP) {
      sP.plan = planPasses(sP);
      saveStore();
      try { pushPlan(sP); } catch (ePR) {}
      renderReviewSheet();
      snack('الخطة اتوزّعت من جديد على اللفات', null);
    }
    return;
  }
  if (act === 'plan-pass') {
    openModal({ kind: 'plan-pass', sid: btn.getAttribute('data-subject'), pass: btn.getAttribute('data-pass') });
    return;
  }
  if (act === 'signin-go') { driveConnect(); return; }
  if (act === 'signin-skip') { signinSkip(); return; }
  if (act === 'plan-all') { openModal({ kind: 'plan-all' }); return; }
  if (act === 'plan-days') { openModal({ kind: 'plan-days' }); return; }
  if (act === 'plan-day') { openModal({ kind: 'plan-day', date: btn.getAttribute('data-date') }); return; }
  if (act === 'plan-chapter') {
    const tidP = btn.getAttribute('data-topic');
    try { closeModalNow(); } catch (eMC) {}
    openChapterPage(tidP);
    return;
  }
  if (act === 'pp-toggle') {
    const sT = reviewSubject(btn.getAttribute('data-subject'));
    const tT = sT ? topicById(sT, btn.getAttribute('data-topic')) : null;
    if (!sT || !tT) return;
    const wasDone = leafPct(tT) >= 100;
    setLeafPct(tT, wasDone ? 0 : 100);
    try { topicCascadeDone(sT, tT, !wasDone); } catch (eCT) {}
    saveStore();
    const rowT = btn.closest ? btn.closest('.pp-row') : null;
    if (rowT) rowT.classList.toggle('is-done', !wasDone);
    btn.textContent = wasDone ? '' : '✓';
    try { renderReviewSheet(); } catch (eRS) {}
    return;
  }
  if (act === 'pp-open') {
    const sO = reviewSubject(btn.getAttribute('data-subject'));
    const tO = sO ? topicById(sO, btn.getAttribute('data-topic')) : null;
    if (!sO || !tO) return;
    closeModalNow();
    openFileFlow(sO.id, tO.id);
    return;
  }
  if (act === 'item-diff') {
    const sD = reviewSubject(btn.getAttribute('data-subject'));
    const tD = sD ? topicById(sD, btn.getAttribute('data-topic')) : null;
    if (sD && tD) { setTopicDiff(sD, tD, btn.getAttribute('data-val')); renderReviewSheet(); }
    return;
  }
  if (act === 'rsheet-done') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (!s || !t) return;
    const kids = childrenOf(s, t.id);
    if (kids.length) {
      const next = !kids.every(function (k) { return leafPct(k) >= 100; });
      kids.forEach(function (k) { setLeafPct(k, next ? 100 : 0); });
    } else {
      const wasDone = leafPct(t) >= 100;
      setLeafPct(t, wasDone ? 0 : 100);
      /* v494: الحل مايسبقش الشيت — تعليم واحد بيظبط التاني */
      try { topicCascadeDone(s, t, !wasDone); } catch (eCD) {}
    }
    saveStore();
    renderReviewSheet();
    render();
    return;
  }
  if (act === 'reorder-open') {
    const sidR = btn.getAttribute('data-subject');
    ui.reorder = { sid: sidR, parentId: btn.getAttribute('data-parent') || null };
    /* v485: القائمة تتقفل ووضع الترتيب يفتح — مش طبقتين فوق بعض */
    try { closeModalNow(); } catch (eC) {}
    /* رجوع الأندرويد بيطلع من وضع الترتيب للمادة، مش بره الصفحة */
    try { navPushLayer('reorder', function () { ui.reorder = null; renderReviewSheet(); saveNav(); }); } catch (eNL) {}
    renderReviewSheet();
    return;
  }
  if (act === 'reorder-done') { try { navPop('reorder'); } catch (eND) {} reorderApply(); return; }
  if (act === 'reorder-cancel') { try { navPop('reorder'); } catch (eNP) {} ui.reorder = null; renderReviewSheet(); return; }
  if (act === 'rsheet-up' || act === 'rsheet-down') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (!s || !t) return;
    const sibs = t.parentId ? childrenOf(s, t.parentId) : topTopics(s);
    const idx = sibs.indexOf(t);
    const target = act === 'rsheet-up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= sibs.length) return;
    const other = sibs[target];
    const a = s.topics.indexOf(t), b = s.topics.indexOf(other);
    s.topics[a] = other;
    s.topics[b] = t;
    saveStore();
    renderReviewSheet();
    render();
    return;
  }
  if (act === 'rsheet-del') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const t = s ? topicById(s, btn.getAttribute('data-topic')) : null;
    if (!s || !t) return;
    const kids = childrenOf(s, t.id);
    const gone = reviewRemoved(reviewState());
    if (t.srcKey) {
      if (kids.length) gone.chapters[t.srcKey] = true;
      else gone.items[t.srcKey] = true;
    }
    const removed = [{ t: t, i: s.topics.indexOf(t) }];
    kids.forEach(function (k) { removed.push({ t: k, i: s.topics.indexOf(k) }); });
    s.topics = s.topics.filter(function (x) { return x !== t && kids.indexOf(x) < 0; });
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    snack(kids.length ? 'اتمسح مع ' + kids.length + ' عنصر' : 'اتمسح', function () {
      removed.sort(function (a, b) { return a.i - b.i; }).forEach(function (r) {
        s.topics.splice(Math.min(r.i, s.topics.length), 0, r.t);
      });
      saveStore();
      renderReviewSheet();
      render();
    });
    return;
  }
  if (act === 'rtopic-move') {
    openModal({ kind: 'move', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') });
    return;
  }
  if (act === 'rtopic-move-to') {
    const s = reviewSubject(ui.reviewSubject);
    const tid = btn.getAttribute('data-topic');
    const t = s && (s.topics || []).filter(function (x) { return x.id === tid; })[0];
    if (!s || !t) return;
    const target = btn.getAttribute('data-target');
    let dest = null;
    if (target === '#new') {
      const cur = t.parentId ? (s.topics || []).filter(function (x) { return x.id === t.parentId; })[0] : null;
      dest = { id: 'tp' + Date.now().toString(36), title: 'فصل جديد', kind: 'chapter', done: false, doneAt: '', again: false, againAt: '', parentId: null, anchor: (cur && cur.srcKey) || '' };
      let at = s.topics.length;
      if (cur) {
        at = s.topics.indexOf(cur) + 1;
        for (let i = at; i < s.topics.length; i++) { if (s.topics[i].parentId === cur.id) at = i + 1; else break; }
      }
      s.topics.splice(at, 0, dest);
    } else {
      dest = (s.topics || []).filter(function (x) { return x.id === target; })[0];
    }
    if (!dest) return;
    t.parentId = dest.id;
    if (t.srcKey) reviewMoves(reviewState())[t.srcKey] = dest.srcKey || ('#' + dest.id);
    ui.openTopics[dest.id] = true;
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    snack('اتنقل لـ ' + dest.title, null);
    return;
  }
  if (act === 'rtopic-merge') {
    const s = reviewSubject(ui.reviewSubject);
    const tid = btn.getAttribute('data-topic');
    const targetId = btn.getAttribute('data-target');
    const a = s && (s.topics || []).filter(function (x) { return x.id === tid; })[0];
    const b = s && (s.topics || []).filter(function (x) { return x.id === targetId; })[0];
    if (!s || !a || !b) return;
    (s.topics || []).forEach(function (k) { if (k.parentId === a.id) k.parentId = b.id; });
    if (a.srcKey) reviewMerged(reviewState())[a.srcKey] = b.srcKey || ('#' + b.id);
    s.topics = s.topics.filter(function (k) { return k.id !== a.id; });
    ui.openTopics[b.id] = true;
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    snack('اتدمج في «' + b.title + '»', null);
    return;
  }
  if (act === 'rtopic-split') {
    const s = reviewSubject(ui.reviewSubject);
    const tid = btn.getAttribute('data-topic');
    const a = s && (s.topics || []).filter(function (x) { return x.id === tid; })[0];
    if (!s || !a) return;
    const dest = { id: 'tp' + Date.now().toString(36), title: 'فصل جديد', kind: 'chapter', done: false, doneAt: '', again: false, againAt: '', parentId: null, anchor: a.srcKey || '' };
    let at = s.topics.indexOf(a) + 1;
    for (let i = at; i < s.topics.length; i++) { if (s.topics[i].parentId === a.id) at = i + 1; else break; }
    s.topics.splice(at, 0, dest);
    ui.openTopics[dest.id] = true;
    saveStore();
    closeModal();
    renderReviewSheet();
    render();
    snack('عملت فصل جديد · انقل فيه اللي تحبه', null);
    return;
  }
  if (act === 'rsheet-new-open') {
    openModal({ kind: 'new-topic', sid: btn.getAttribute('data-id') || ui.reviewSubject });
    return;
  }
  if (act === 'rsheet-new-close') { closeModal(); return; }
  if (act === 'rsheet-add') { return; }
  if (act === 'note-noop') { return; }
  if (act === 'topic-menu') {
    const ar = btn.getBoundingClientRect();
    /* v481: قائمة الخيارات بقت شيت سفلي بعرض الشاشة — مش بوب صغير ملزوق في جنب */
    openModal({ kind: 'topic-menu', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') });
    return;
  }
  if (act === 'rtopic-note') {
    openModal({ kind: 'note-new', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null });
    return;
  }
  if (act === 'note-imp') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const n = s ? noteByIdIn(noteListFor(s, btn.getAttribute('data-topic')), btn.getAttribute('data-note')) : null;
    if (!s || !n) return;
    n.imp = !n.imp;
    saveStore();
    render();
    if (ui.sheet === 'subject') renderReviewSheet();
    if (ui.modal && (ui.modal.kind === 'note-view' || ui.modal.kind === 'note-edit')) renderModal();
    snack(n.imp ? 'بقت مهمة' : 'شيلنا علامة المهم', null);
    return;
  }
  if (act === 'note-imp-draft') {
    if (!ui.modal) return;
    /* بنغيّر الزرار في مكانه بس: اللي كتبه مايضيعش والكيبورد مايتقفلش */
    const ti0 = el.modalBody.querySelector('[data-note-input]');
    const td0 = el.modalBody.querySelector('[data-note-detail]');
    if (ti0) ui.modal.text = ti0.value;
    if (td0) ui.modal.detail = td0.value;
    ui.modal.imp = !ui.modal.imp;
    btn.classList.toggle('is-on', !!ui.modal.imp);
    btn.textContent = '★ ' + (ui.modal.imp ? 'مهمة' : 'علّمها مهمة');
    return;
  }
  if (act === 'note-expand') {
    openModal({ kind: 'note-view', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'note-open') {
    ui.noteDraftImgs = [];
    openModal({ kind: 'note-new', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null });
    return;
  }
  if (act === 'note-close') { closeModal(); return; }
  if (act === 'share-local') {
    const ss = reviewSubject(btn.getAttribute('data-subject'));
    const t3 = ss ? topicById(ss, btn.getAttribute('data-topic')) : null;
    if (!t3) return;
    fileGet(localKey(t3)).then(function (b) {
      if (!b) { snack('مفيش نسخة محفوظة على الجهاز', null); return; }
      const m = localMeta(t3) || {};
      const nm = m.name || baseName(t3.path) || t3.title;
      if (hasNativeOut()) {
        nativeOut('share', nm, b.type || m.type || 'application/octet-stream', b);
        return;
      }
      let f = null;
      try { f = new File([b], nm, { type: b.type || m.type || 'application/octet-stream' }); } catch (e) { f = null; }
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f], title: nm }).catch(function () {});
      } else if (navigator.share) {
        navigator.share({ title: nm, text: nm }).catch(function () {});
      } else {
        snack('المشاركة مش مدعومة على المتصفح ده', null);
      }
    });
    return;
  }
  if (act === 'item-download') {
    const sid3 = btn.getAttribute('data-subject'), tid3 = btn.getAttribute('data-topic');
    const ss = reviewSubject(sid3);
    const t3 = ss ? topicById(ss, tid3) : null;
    if (!t3) return;
    fileGet(localKey(t3)).then(function (b) {
      if (!b) { snack('مفيش نسخة على الجهاز', null); return; }
      const m = localMeta(t3) || {};
      const nm = m.name || baseName(t3.path) || t3.title;
      if (hasNativeOut()) {
        nativeOut('save', nm, b.type || m.type || 'application/octet-stream', b);
        notifyFileSaved(nm, 'بيتحفظ في تنزيلات التليفون');
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = nm;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
      notifyFileSaved(nm, 'بينزل في تنزيلات المتصفح');
    });
    return;
  }
  if (act === 'save-all') {
    openModal({ kind: 'chapter-save', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') });
    return;
  }
  if (act === 'chap-save-pick') {
    const sidC = btn.getAttribute('data-subject'), tidC = btn.getAttribute('data-topic');
    closeModal();
    pickManyLocalFiles(sidC, tidC);
    return;
  }
  if (act === 'chap-save-go') {
    const sC = reviewSubject(btn.getAttribute('data-subject'));
    const cC = sC ? topicById(sC, btn.getAttribute('data-topic')) : null;
    if (!sC || !cC) return;
    const boxes = Array.prototype.slice.call(el.modalBody.querySelectorAll('[data-chap-file]'));
    const ids = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.getAttribute('data-chap-file'); });
    if (!ids.length) { snack('علّم على ملف واحد على الأقل', null); return; }
    closeModal();
    if (!isAndroidApp() || !(window.Mataloub && window.Mataloub.fetchIntoLibrary)) {
      snack('من المتصفح بنجيبها من ملفات التليفون', null);
      pickManyLocalFiles(sC.id, cC.id);
      return;
    }
    ui.pendingOpen = null;
    let n = 0;
    ids.forEach(function (id) {
      const k = topicById(sC, id);
      if (!k || hasLocal(k)) return;
      const u = srcUrl(sC, k);
      if (!u) return;
      nativeFetch(u, baseName(k.path) || k.title, '', 'file:' + k.id);
      n++;
    });
    snack(n ? 'بينزل ' + n + ' ملف… هيظهروا في المكتبة أول ما يخلصوا' : 'مفيش حاجة جديدة تتحفظ', null);
    return;
  }
  if (act === 'saved-open') {
    ui.savedPage = true;
    renderReviewSheet();
    el.sheetWrap.hidden = false;
    el.sheet.scrollTop = 0;
    if (navTopKind() !== 'saved') navPushLayer('saved', function () { ui.savedPage = false; renderReviewSheet(); el.sheetWrap.hidden = true; render(); });
    return;
  }
  if (act === 'saved-close') {
    if (navHas('saved')) { navPop('saved'); return; }
    ui.savedPage = false;
    renderReviewSheet();
    el.sheetWrap.hidden = true;
    render();
    return;
  }
  if (act === 'saved-del') {
    const sid2 = btn.getAttribute('data-subject'), tid2 = btn.getAttribute('data-topic');
    const t2 = (function () { const ss = reviewSubject(sid2); return ss ? topicById(ss, tid2) : null; })();
    const nm = (localMeta(t2) || {}).name || (t2 ? t2.title : 'الملف');
    if (window.confirm('تمسح «' + nm + '» من الجهاز؟')) deleteLocal(sid2, tid2);
    return;
  }
  if (act === 'mng-open') {
    const part = settingsParts().filter(function (p) { return p.title.indexOf('المواد') !== -1; })[0];
    if (!part) return;
    ui.sub = part.id;
    pushPageHistory();
    render();
    return;
  }
  if (act === 'notes-filter') {
    ui.notesFilter = btn.getAttribute('data-val') || 'all';
    renderReviewSheet();
    render();
    return;
  }
  if (act === 'mng-chap-toggle') {
    const idC = btn.getAttribute('data-topic');
    if (!ui.mngChap) ui.mngChap = {};
    ui.mngChap[idC] = !ui.mngChap[idC];
    mngPersist();
    render();
    return;
  }
  if (act === 'mng-menu') {
    openModal({
      kind: 'mng-row-menu',
      sid: btn.getAttribute('data-subject') || '',
      tid: btn.getAttribute('data-topic') || '',
      rowKind: btn.getAttribute('data-kind') || ''
    });
    return;
  }
  if (act === 'mng-chap-new') {
    openModal({ kind: 'mng-new-chap', sid: btn.getAttribute('data-subject') || '' });
    return;
  }
  if (act === 'mng-chap-create') {
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    if (!s2) return;
    const inp = el.modalBody.querySelector('[data-chap-input]');
    const v = inp ? inp.value.trim() : '';
    if (!v) { snack('اكتب اسم الفصل الأول', null); if (inp) inp.focus(); return; }
    if (!Array.isArray(s2.topics)) s2.topics = [];
    s2.topics.push({ id: 't' + Date.now().toString(36), title: v, parentId: null, topics: [] });
    saveStore();
    closeModal();
    render();
    snack('اتضاف الفصل: ' + v, null);
    return;
  }
  if (act === 'mng-chap-add') {
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    if (!s2) return;
    const inp = document.getElementById('mngNewChap_' + s2.id);
    const v = inp ? inp.value.trim() : '';
    if (!v) { snack('اكتب اسم الفصل الأول', null); if (inp) inp.focus(); return; }
    if (!Array.isArray(s2.topics)) s2.topics = [];
    s2.topics.push({ id: 't' + Date.now().toString(36), title: v, parentId: null, topics: [] });
    saveStore();
    render();
    snack('اتضاف الفصل: ' + v, null);
    return;
  }
  if (act === 'mng-file-add') {
    pickManyLocalFiles(btn.getAttribute('data-subject'), btn.getAttribute('data-topic'));
    return;
  }
  if (act === 'mng-open-file') {
    openFileFlow(btn.getAttribute('data-subject'), btn.getAttribute('data-topic'));
    return;
  }
  if (act === 'mng-toggle') {
    const sidT = btn.getAttribute('data-subject');
    const setT = mngOpenSet();
    setT[sidT] = !setT[sidT];
    mngPersist();
    render();
    return;
  }
  if (act === 'mng-sub-new') { openSheet('mng-add'); return; }
  if (act === 'mng-sub-add') {
    const inp = document.getElementById('mngNewSub');
    const v = inp ? inp.value.trim() : '';
    if (!v) { snack('اكتب اسم المادة الأول', null); if (inp) inp.focus(); return; }
    if (!store.review) store.review = { seeded: true, subjects: [], noteMap: {} };
    if (!Array.isArray(store.review.subjects)) store.review.subjects = [];
    const dup = store.review.subjects.filter(function (x) { return (x.title || '').trim() === v; })[0];
    if (dup) { snack('فيه مادة بالاسم ده', null); return; }
    store.review.subjects.push({ id: 's' + Date.now().toString(36), title: v, examAt: '', topics: [] });
    saveStore();
    render();
    if (ui.sheet === 'mng-add') closeSheet();
    snack('اتضافت المادة: ' + v, null);
    return;
  }
  if (act === 'mng-sub-ren' || act === 'mng-top-ren') {
    const sid2 = btn.getAttribute('data-subject');
    const s2 = reviewSubject(sid2);
    if (!s2) return;
    if (act === 'mng-sub-ren') {
      openModal({ kind: 'mng-name', sid: s2.id, value: s2.title || '', label: 'اسم المادة', where: 'المادة كلها' });
    } else {
      const t2 = topicById(s2, btn.getAttribute('data-topic'));
      if (!t2) return;
      openModal({ kind: 'mng-name', sid: s2.id, tid: t2.id, value: t2.title || '', label: 'اسم الملف', where: (t2.srcKey || t2.path) ? 'الملف' : 'الفصل' });
    }
    return;
  }
  if (act === 'mng-name-save') {
    const v = (el.modalBody.querySelector('[data-mng-input]') || {}).value || '';
    const name = String(v).trim();
    if (!name) { snack('الاسم ما ينفعش يبقى فاضي', null); return; }
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    if (!s2) return;
    const tid2 = btn.getAttribute('data-topic');
    if (tid2) {
      const t2 = topicById(s2, tid2);
      if (t2) t2.title = name;
    } else {
      s2.title = name;
    }
    saveStore();
    closeModal();
    render();
    snack('الاسم اتغير', null);
    return;
  }
  if (act === 'mng-sub-del') {
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    if (!s2) return;
    askConfirm({
      title: 'امسح المادة؟',
      text: '«' + (s2.title || '') + '» وكل فصولها وملاحظاتها هتتشال من التطبيق. الملفات الأصلية على تيمز مش بتتأثر.',
      yes: 'امسح المادة',
      op: 'mng-del-sub',
      key: s2.id
    });
    return;
  }
  if (act === 'mng-top-del') {
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    const t2 = s2 ? topicById(s2, btn.getAttribute('data-topic')) : null;
    if (!s2 || !t2) return;
    const hasKids = childrenOf(s2, t2.id).length > 0;
    askConfirm({
      title: 'امسح من التطبيق؟',
      text: '«' + (t2.title || '') + '»' + (hasKids ? ' والفصول اللي جواه' : '') + ' هتتشال من التطبيق، والنسخة اللي على الجهاز كمان. الأصل على تيمز مش بيتأثر.',
      yes: 'امسح',
      op: 'mng-del-topic',
      key: s2.id + '|' + t2.id
    });
    return;
  }
  if (act === 'note-at-minute') {
    const vid = document.querySelector('#viewerBody video');
    const sec = vid ? Math.round(vid.currentTime || 0) : Math.round(currentViewerTime || 0);
    ui.noteDraftImgs = (ui.videoShots || []).slice();
    ui.videoShots = [];
    renderVideoShots();
    openModal({ kind: 'note-new', sid: btn.getAttribute('data-subject') || '', tid: btn.getAttribute('data-topic') || null, pos: { t: sec } });
    return;
  }
  if (act === 'vnote-jump') {
    const sidV = btn.getAttribute('data-subject') || (currentViewerSubject ? currentViewerSubject.id : '');
    const tidV = btn.getAttribute('data-topic') || (currentViewerTopic ? currentViewerTopic.id : null);
    const nidV = btn.getAttribute('data-note');
    const sV = reviewSubject(sidV);
    const nV = sV ? noteByIdIn(noteListFor(sV, tidV), nidV) : null;
    if (!sV || !nV) { snack('الملاحظة مش موجودة', null); return; }
    openModal({ kind: 'note-view', sid: sidV, tid: tidV || null, nid: nidV, fromVideo: true });
    return;
  }
  if (act === 'video-shot-open') {
    const iS = parseInt(btn.getAttribute('data-i') || '-1', 10);
    const sh = (ui.videoShots || [])[iS];
    if (!sh || !sh.blob) { snack('اللقطة مش موجودة', null); return; }
    ieOpenBlob(sh.blob, { draftIdx: iS });
    return;
  }
  if (act === 'video-shot') {
    const vid = document.querySelector('#viewerBody video');
    if (!vid || !vid.videoWidth) { snack('الفيديو لسه مفتحش — شغّله ثانية وجرب تاني', null); return; }
    const cv = document.createElement('canvas');
    cv.width = vid.videoWidth; cv.height = vid.videoHeight;
    try { cv.getContext('2d').drawImage(vid, 0, 0, cv.width, cv.height); } catch (e) { snack('مقدرتش آخد اللقطة', null); return; }
    cv.toBlob(function (b) {
      if (!b) { snack('مقدرتش آخد اللقطة', null); return; }
      ui.videoShots = ui.videoShots || [];
      ui.videoShots.push({ blob: b, url: URL.createObjectURL(b), t: Math.round(vid.currentTime || 0) });
      renderVideoShots();
      snack('اللقطة اتاخدت — هتتحفظ مع الملاحظة', null);
    }, 'image/png');
    return;
  }
  if (act === 'video-shot-del') {
    const i0 = parseInt(btn.getAttribute('data-i') || '-1', 10);
    if (ui.videoShots && i0 >= 0) ui.videoShots.splice(i0, 1);
    renderVideoShots();
    return;
  }
  if (act === 'video-save-phone') {
    if (!currentViewerBlob) { snack('الملف مش مفتوح', null); return; }
    const nmV = outName(currentViewerTopic, currentViewerName || 'video.mp4');
    const mV = currentViewerBlob.type || 'video/mp4';
    if (hasNativeOut()) {
      nativeOut('save', nmV, mV, currentViewerBlob);
      notifyFileSaved(nmV, 'بيتحفظ في تنزيلات التليفون — هتلاقيه في تطبيق الفيديوهات');
      return;
    }
    const a = document.createElement('a');
    a.href = viewerUrl || URL.createObjectURL(currentViewerBlob);
    a.download = nmV;
    document.body.appendChild(a); a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
    notifyFileSaved(nmV, 'بينزل في تنزيلات المتصفح');
    return;
  }
  if (act === 'note-jump') {
    const sJ = reviewSubject(btn.getAttribute('data-subject'));
    const tidJ = btn.getAttribute('data-topic') || null;
    const nJ = sJ ? noteByIdIn(noteListFor(sJ, tidJ), btn.getAttribute('data-note')) : null;
    const tJ = (sJ && tidJ) ? topicById(sJ, tidJ) : null;
    if (!sJ || !tJ || !nJ || !nJ.pos || typeof nJ.pos.t !== 'number') return;
    const vidJ = document.querySelector('#viewerBody video');
    const sameVid = !!(vidJ && currentViewerTopic && String(currentViewerTopic.id) === String(tJ.id));
    if (sameVid) {
      closeModal();
      const vv = document.querySelector('#viewerBody video');
      if (vv) {
        try { vv.currentTime = nJ.pos.t; } catch (e) {}
        try { vv.play().catch(function () {}); } catch (e) {}
      }
      const allJ = document.querySelectorAll('.vw-vn');
      for (let i = 0; i < allJ.length; i++) allJ[i].classList.toggle('is-on', allJ[i].getAttribute('data-note') === String(nJ.id));
      snack('راح للدقيقة ' + fmtClock(nJ.pos.t), null);
      return;
    }
    pendingSeek[localKey(tJ)] = nJ.pos.t;
    closeModal();
    openFileFlow(sJ.id, tJ.id);
    return;
  }
  if (act === 'note-img-source') {
    openModal({ kind: 'img-source', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'img-src-camera' || act === 'img-src-gallery' || act === 'img-src-files') {
    const sI = reviewSubject(btn.getAttribute('data-subject'));
    const tidI = btn.getAttribute('data-topic') || null;
    const nI = sI ? noteByIdIn(noteListFor(sI, tidI), btn.getAttribute('data-note')) : null;
    if (!nI) return;
    const inpI = document.createElement('input');
    inpI.type = 'file';
    inpI.accept = 'image/*';
    if (act === 'img-src-camera') inpI.setAttribute('capture', 'environment');
    else inpI.multiple = true;
    inpI.style.position = 'fixed';
    inpI.style.left = '-9999px';
    document.body.appendChild(inpI);
    inpI.addEventListener('change', function () {
      const files = inpI.files ? Array.prototype.slice.call(inpI.files) : [];
      if (inpI.parentNode) inpI.parentNode.removeChild(inpI);
      if (!files.length) return;
      /* v551: نافذة «صورة للملاحظة» بتتقفل أول ما يختار — مش بتستنى حد يقفلها */
      const backS = { kind: 'note-view', sid: sI.id, tid: tidI || null, nid: nI.id };
      try { closeModalNow(); } catch (eX) {}
      addPhotosToNote(sI, tidI, nI, files).then(function () {
        try { openModal(backS); } catch (eY) {}
      });
    });
    inpI.click();
    return;
  }
  if (act === 'note-camera-add') {
    const sC = reviewSubject(btn.getAttribute('data-subject'));
    const tidC = btn.getAttribute('data-topic') || null;
    const nC = sC ? noteByIdIn(noteListFor(sC, tidC), btn.getAttribute('data-note')) : null;
    if (!nC) return;
    const inpC = document.createElement('input');
    inpC.type = 'file';
    inpC.accept = 'image/*';
    inpC.setAttribute('capture', 'environment');
    inpC.style.position = 'fixed';
    inpC.style.left = '-9999px';
    document.body.appendChild(inpC);
    inpC.addEventListener('change', function () {
      const files = inpC.files ? Array.prototype.slice.call(inpC.files) : [];
      if (inpC.parentNode) inpC.parentNode.removeChild(inpC);
      if (!files.length) return;
      const backC = { kind: 'note-view', sid: sC.id, tid: tidC || null, nid: nC.id };
      try { closeModalNow(); } catch (eX2) {}
      addPhotosToNote(sC, tidC, nC, files).then(function () {
        try { openModal(backC); } catch (eY2) {}
      });
    });
    inpC.click();
    return;
  }
  if (act === 'note-add-img') {
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    const tid2 = btn.getAttribute('data-topic') || null;
    const nid2 = btn.getAttribute('data-note');
    const n2 = s2 ? noteByIdIn(noteListFor(s2, tid2), nid2) : null;
    if (!n2) return;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.multiple = true;
    inp.style.position = 'fixed';
    inp.style.left = '-9999px';
    document.body.appendChild(inp);
    inp.addEventListener('change', function () {
      const files = inp.files ? Array.prototype.slice.call(inp.files) : [];
      if (inp.parentNode) inp.parentNode.removeChild(inp);
      if (files.length) addPhotosToNote(s2, tid2, n2, files);
    });
    inp.click();
    return;
  }
  if (act === 'note-open-one') {
    openModal({ kind: 'note-view', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'note-add-snippet') {
    const sS = reviewSubject(btn.getAttribute('data-subject'));
    const tidS = btn.getAttribute('data-topic') || null;
    const nidS = btn.getAttribute('data-note') || '';
    if (!sS || !nidS) return;
    ui.snippetFor = { sid: sS.id, tid: tidS, nid: nidS };
    const nS = noteByIdIn(noteListFor(sS, tidS), nidS);
    closeModal();
    /* v530: الزرار كان بيحطّ وضع المقتطف من غير ما يفتح الملف، فمكانش بيحصل أي حاجة */
    snippetStartCut(sS.id, tidS, nS);
    return;
  }
  if (act === 'note-draft-snip') {
    const sD = reviewSubject(btn.getAttribute('data-subject'));
    if (!sD) return;
    const tInD = el.modalBody.querySelector('[data-note-input]');
    const dInD = el.modalBody.querySelector('[data-note-detail]');
    const tidD = btn.getAttribute('data-topic') || null;
    ui.noteDraft = {
      sid: sD.id, tid: tidD,
      text: tInD ? tInD.value : '',
      detail: dInD ? dInD.value : '',
      imp: !!(ui.modal && ui.modal.imp),
      pos: (ui.modal && ui.modal.pos) || null
    };
    closeModal();
    snippetStartCut(sD.id, tidD, { pos: ui.noteDraft.pos });
    return;
  }
  if (act === 'crop-draft') { cropIntoDraft(); return; }
  if (act === 'page-note-up' || act === 'page-note-down') {
    const sO = reviewSubject(btn.getAttribute('data-subject'));
    const tidO = btn.getAttribute('data-topic') || null;
    const nidO = btn.getAttribute('data-note') || '';
    const pgO = parseInt(btn.getAttribute('data-page') || '0', 10) || 0;
    const arr = sO ? noteListFor(sO, tidO) : null;
    if (!arr) return;
    let iO = -1;
    for (let k = 0; k < arr.length; k++) if (arr[k] && arr[k].id === nidO) { iO = k; break; }
    if (iO < 0) return;
    const dir = act === 'page-note-up' ? -1 : 1;
    let jO = -1;
    for (let k = iO + dir; k >= 0 && k < arr.length; k += dir) {
      const p = arr[k] && arr[k].pos ? Number(arr[k].pos.page) : 0;
      if (p === pgO) { jO = k; break; }
    }
    if (jO < 0) return;
    const tmp = arr[iO]; arr[iO] = arr[jO]; arr[jO] = tmp;
    saveStore();
    notesChanged(sO.id);
    openModal({ kind: 'page-notes', sid: sO.id, tid: tidO, page: pgO });
    return;
  }
  if (act === 'note-move-open') {
    openModal({ kind: 'note-move', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'note-move-save') {
    const s2 = reviewSubject(btn.getAttribute('data-subject'));
    const tid2 = btn.getAttribute('data-topic') || null;
    const n2 = s2 ? noteByIdIn(noteListFor(s2, tid2), btn.getAttribute('data-note')) : null;
    if (!s2 || !n2) return;
    const inp2 = el.modalBody.querySelector('[data-move-input]');
    const pg2 = Math.max(1, parseInt(inp2 ? inp2.value : '1', 10) || 1);
    n2.pos = Object.assign({}, n2.pos || {}, { page: pg2 });
    delete n2.pos.t;
    saveStore();
    closeModal();
    notesChanged(s2.id);
    snack('الملاحظة بقت على صفحة ' + pg2, null);
    return;
  }
  if (act === 'img-edit') {
    const k0 = btn.getAttribute('data-imgkey');
    closeModalNow();
    ieOpen(k0);
    return;
  }
  if (act === 'ie-tool-draw' || act === 'ie-tool-mark' || act === 'ie-tool-text' || act === 'ie-tool-erase') {
    ieTool = act === 'ie-tool-draw' ? 'draw' : act === 'ie-tool-mark' ? 'mark' : act === 'ie-tool-erase' ? 'erase' : 'text';
    renderModal();
    return;
  }
  if (act === 'ie-undo') { ieUndo(); return; }
  if (act === 'ie-redo') { ieRedo(); return; }
  if (act === 'ie-add-text') {
    const ti = document.getElementById('ieText');
    const v = ti ? String(ti.value || '').trim() : '';
    if (!v) { snack('اكتب النص الأول', null); return; }
    if (ieState) {
      ieSnap();
      const cv0 = document.getElementById('ieCanvas');
      const nt2 = { s: v, x: Math.round((cv0 ? cv0.width : 100) / 2), y: Math.round((cv0 ? cv0.height : 100) / 2) };
      ieState.texts.push(nt2);
      (ieState.hist = ieState.hist || []).push({ k: 't', ref: nt2 });
      iePaint();
    }
    if (ti) ti.value = '';
    ieTextDraft = '';
    const cvB = document.getElementById('ieCanvas');
    if (cvB) cvB.classList.remove('ie-tap-text');
    return;
  }
  if (act === 'ie-save-note' || act === 'ie-save-gallery' || act === 'ie-share') {
    const stE = ieState;
    const key0 = stE && stE.key;
    const isDraft = !!(stE && typeof stE.draftIdx === 'number');
    if (!stE || (!key0 && !isDraft)) return;
    ieOutput().then(function (b) {
      if (!b) { snack('مقدرتش أجهز الصورة', null); return; }
      if (act === 'ie-save-note') {
        if (isDraft) {
          const iD = stE.draftIdx;
          const arrD = ui.videoShots || [];
          if (arrD[iD]) {
            try { URL.revokeObjectURL(arrD[iD].url); } catch (e) {}
            arrD[iD].blob = b;
            arrD[iD].url = URL.createObjectURL(b);
          }
          closeModalNow();
          renderVideoShots();
          snack('اللقطة اتعدلت', null);
          return;
        }
        filePut(key0, b).then(function () {
          const ctx0 = lastNoteCtx;
          closeModalNow();
          notesChanged(ctx0 ? ctx0.sid : (currentViewerSubject ? currentViewerSubject.id : (reviewState().subjects[0] || {}).id));
          if (ctx0) openModal({ kind: 'note-view', sid: ctx0.sid, tid: ctx0.tid, nid: ctx0.nid });
          snack('الصورة اتعدلت واتحفظت في الملاحظة', null);
          mtNotify('الصورة اتعدلت', 'التعديل اتحفظ في الملاحظة', 'img:' + key0);
        }, function () { snack('مقدرتش أحفظ التعديل', null); });
        return;
      }
      const nm = 'صورة معدّلة.png';
      const folder = viewerSubjectName();
      closeModalNow();
      if (act === 'ie-share') {
        if (hasNativeOut()) nativeOut('share', nm, 'image/png', b, folder);
        else shareBlobWeb(b, nm);
        return;
      }
      saveImgToGallery(b, nm, folder);
    });
    return;
  }
  if (act === 'dl-pause' || act === 'dl-resume') {
    const idD = btn.getAttribute('data-id');
    if (!idD || !dlState[idD]) return;
    if (act === 'dl-pause') { dlState[idD].state = 'pause'; if (window.Mataloub && window.Mataloub.dlPause) window.Mataloub.dlPause(idD); }
    else { dlState[idD].state = 'run'; if (window.Mataloub && window.Mataloub.dlResume) window.Mataloub.dlResume(idD); }
    dlRender();
    return;
  }
  /* v362: الإلغاء والـ X بيشيلوا الكارت من الشاشة فورًا، من غير ما يستنّوا رد من الشبكة.
     الأول كان الكارت بيفضل «بيلغي…» للأبد على نت ضعيف. */
  if (act === 'dl-dismiss-all') {
    /* v366: الـ X الواحد بيشيل الكارت كله ويلغي اللي بينزل فيه. */
    const allIds = Object.keys(dlState);
    allIds.forEach(function (idA) {
      dlDead[idA] = 1;
      try { if (window.Mataloub && window.Mataloub.dlCancel) window.Mataloub.dlCancel(idA); } catch (eA) {}
    });
    allIds.forEach(function (idA) { delete dlState[idA]; });
    try { ui.pendingOpen = null; } catch (eP2) {}
    dlRender();
    if (allIds.length > 1) snack('اتشالوا ' + allIds.length + ' تنزيلات', null);
    return;
  }
  if (act === 'dl-cancel' || act === 'dl-dismiss') {
    const idD = btn.getAttribute('data-id');
    if (!idD) return;
    dlDead[idD] = 1;
    delete dlState[idD];
    try { if (window.Mataloub && window.Mataloub.dlCancel) window.Mataloub.dlCancel(idD); } catch (eC) {}
    try { ui.pendingOpen = null; } catch (eP) {}
    dlRender();
    if (act === 'dl-cancel') snack('التحميل اتلغى', null);
    return;
  }
  if (act === 'crop-gallery') {
    const cv = document.getElementById('cropCanvas');
    if (!cv || !pendingCrop) return;
    const pg3 = pendingCrop.page || 1;
    const folder3 = viewerSubjectName();
    cv.toBlob(function (b) {
      if (!b) { snack('مقدرتش أجهز المقتطف', null); return; }
      const nm3 = 'مقتطف - صفحة ' + pg3 + '.png';
      closeModalNow();
      saveImgToGallery(b, nm3, folder3);
    }, 'image/png');
    return;
  }
  if (act === 'page-save-gallery') {
    const p0 = parseInt(btn.getAttribute('data-page'), 10) || 0;
    closeModal();
    savePageToGallery(p0);
    return;
  }
  if (act === 'page-share') {
    const p0 = parseInt(btn.getAttribute('data-page'), 10) || 0;
    closeModal();
    sharePageNow(p0);
    return;
  }
  if (act === 'note-camera') {
    const sid2 = btn.getAttribute('data-subject'), tid2 = btn.getAttribute('data-topic') || null;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.setAttribute('capture', 'environment');
    inp.style.position = 'fixed';
    inp.style.left = '-9999px';
    document.body.appendChild(inp);
    inp.addEventListener('change', async function () {
      const files = inp.files ? Array.prototype.slice.call(inp.files) : [];
      if (inp.parentNode) inp.parentNode.removeChild(inp);
      if (!ui.noteDraftImgs) ui.noteDraftImgs = [];
      for (let i = 0; i < files.length; i++) {
        try {
          const blob = await shrinkImage(files[i], 1600);
          ui.noteDraftImgs.push({ blob: blob, url: URL.createObjectURL(blob) });
        } catch (e) {}
      }
      renderModal();
    });
    inp.click();
    return;
  }
  if (act === 'note-photo') {
    const sid2 = btn.getAttribute('data-subject'), tid2 = btn.getAttribute('data-topic') || null;
    closeModal();
    pickNotePhotos(sid2, tid2);
    return;
  }
  if (act === 'note-shot-add') {
    const sN = reviewSubject(btn.getAttribute('data-subject'));
    const tidN = btn.getAttribute('data-topic') || null;
    const nN = sN ? noteByIdIn(noteListFor(sN, tidN), btn.getAttribute('data-note')) : null;
    const vidN = document.querySelector('#viewerBody video');
    if (!sN || !nN) { snack('الملاحظة مش موجودة', null); return; }
    if (!vidN || !vidN.videoWidth) { snack('شغّل الفيديو وجرب تاني', null); return; }
    const secN = Math.round(vidN.currentTime || 0);
    const cvN = document.createElement('canvas');
    cvN.width = vidN.videoWidth; cvN.height = vidN.videoHeight;
    try { cvN.getContext('2d').drawImage(vidN, 0, 0, cvN.width, cvN.height); } catch (e) { snack('مقدرتش آخد اللقطة', null); return; }
    cvN.toBlob(function (b) {
      if (!b) { snack('مقدرتش آخد اللقطة', null); return; }
      nN.images = Array.isArray(nN.images) ? nN.images : [];
      const kN = 'note:' + nN.id + ':' + nN.images.length;
      filePut(kN, b).then(function () {
        nN.images.push(kN);
        nN.imgT = nN.imgT || {};
        nN.imgT[kN] = secN;
        saveStore();
        notesChanged(sN.id);
        openModal({ kind: 'note-view', sid: sN.id, tid: tidN, nid: nN.id, fromVideo: true });
        snack('اللقطة اتضافت للملاحظة · ' + fmtClock(secN), null);
      }, function () { snack('مقدرتش أحفظ اللقطة', null); });
    }, 'image/png');
    return;
  }
  if (act === 'img-dl' || act === 'img-gal' || act === 'img-share') {
    const kI = btn.getAttribute('data-imgkey') || '';
    const ov = document.getElementById('imgLight');
    const im = ov ? ov.querySelector('img') : null;
    const src = im ? (im.getAttribute('data-imgurl') || im.getAttribute('src')) : '';
    if (!src) return;
    const goBlob = function (b) {
      const nm = 'mataloub-' + Date.now() + '.png';
      if (act === 'img-share') {
        openModal({ kind: 'img-share', key: kI, blob: b, name: nm });
        return;
      }
      const kind = act === 'img-gal' ? 'gallery' : 'save';
      if (hasNativeOut()) nativeOut(kind, nm, 'image/png', b, 'المطلوب مني');
      else download(nm, b, 'image/png');
      snack(act === 'img-gal' ? 'بيتحفظ في المعرض' : 'بينزل على تليفونك', null);
    };
    fetch(src).then(function (r) { return r.blob(); }).then(goBlob).catch(function () {
      /* v553: لو الجلب فشل، بنعملها من غير تحويل */
      try {
        const a = document.createElement('a');
        a.href = src; a.download = 'mataloub-' + Date.now() + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        snack('بينزل على تليفونك', null);
      } catch (eD) { snack('مقدرتش أجهز الصورة', null); }
    });
    return;
  }
  if (act === 'img-clean') {
    const kC = btn.getAttribute('data-imgkey') || '';
    const ov = document.getElementById('imgLight');
    const im = ov ? ov.querySelector('img') : null;
    if (!im) return;
    const on = btn.getAttribute('data-on') === '1';
    if (on) {
      const back = im.getAttribute('data-imgfull') || '';
      if (back) im.src = back;
      btn.setAttribute('data-on', '0');
      btn.classList.remove('is-on');
      return;
    }
    const full = im.src;
    im.setAttribute('data-imgfull', full);
    fileGet(imgOrigKey(kC)).then(function (b) {
      if (!b) { snack('مفيش نسخة من غير رسم', null); return; }
      im.src = URL.createObjectURL(b);
      btn.setAttribute('data-on', '1');
      btn.classList.add('is-on');
    }).catch(function () { snack('مفيش نسخة من غير رسم', null); });
    return;
  }
  if (act === 'img-share-go') {
    const m0 = ui.modal || {};
    const withInk = btn.getAttribute('data-with') === '1';
    const keyS = m0.key || '';
    const nm = m0.name || ('mataloub-' + Date.now() + '.png');
    const send = function (b) {
      if (hasNativeOut()) nativeOut('share', nm, 'image/png', b, 'المطلوب مني');
      else shareBlobWeb(b, nm, 'image/png');
      closeModalNow();
    };
    if (!withInk && keyS) {
      fileGet(imgOrigKey(keyS)).then(function (b) { if (b) send(b); else if (m0.blob) send(m0.blob); })
        .catch(function () { if (m0.blob) send(m0.blob); });
      return;
    }
    if (m0.blob) send(m0.blob);
    else snack('الصورة مش جاهزة', null);
    return;
  }
  if (act === 'img-del-ask') {
    const kA = btn.getAttribute('data-imgkey') || '';
    openModal({ kind: 'img-del-ask', key: kA, sid: (ui.modal && ui.modal.sid) || '', tid: (ui.modal && ui.modal.tid) || '', nid: (ui.modal && ui.modal.nid) || '' });
    return;
  }
  if (act === 'img-del-one') {
    const kO = btn.getAttribute('data-imgkey') || '';
    const ref = { sid: btn.getAttribute('data-sid') || '', tid: btn.getAttribute('data-tid') || null, nid: btn.getAttribute('data-nid') || '' };
    imgDetach(kO, ref);
    saveStore(); render(); closeModalNow();
    snack('اتشالت من الملاحظة دي بس', null);
    return;
  }
  if (act === 'img-del-all') {
    const kAll = btn.getAttribute('data-imgkey') || '';
    imgRefs(kAll).forEach(function (r) { imgDetach(kAll, r); });
    try { fileDel(kAll); } catch (eDd) {}
    saveStore(); render(); closeModalNow();
    const ovD = document.getElementById('imgLight');
    if (ovD) ovD.classList.remove('is-on');
    snack('الصورة اتمسحت نهائي', null);
    return;
  }
  if (act === 'img-move') {
    const kM = btn.getAttribute('data-imgkey') || '';
    openModal({ kind: 'img-move', key: kM, sid: (ui.modal && ui.modal.sid) || '', tid: (ui.modal && ui.modal.tid) || '', nid: (ui.modal && ui.modal.nid) || '' });
    return;
  }
  if (act === 'img-move-go') {
    const kG = btn.getAttribute('data-imgkey') || '';
    const from = { sid: btn.getAttribute('data-from-sid') || '', tid: btn.getAttribute('data-from-tid') || null, nid: btn.getAttribute('data-from-nid') || '' };
    const to = { sid: btn.getAttribute('data-sid') || '', tid: btn.getAttribute('data-tid') || null, nid: btn.getAttribute('data-nid') || '' };
    imgAttach(kG, to);
    imgDetach(kG, from);
    saveStore(); render(); closeModalNow();
    snack('اتنقلت', null);
    return;
  }
  if (act === 'img-del-go') {
    const kD = (ui.modal && ui.modal.key) || '';
    try {
      const rev = reviewState();
      rev.subjects.forEach(function (sub) {
        (sub.topics || []).forEach(function (tp) {
          (tp.notes || []).forEach(function (n) {
            if (Array.isArray(n.images)) { const i = n.images.indexOf(kD); if (i >= 0) n.images.splice(i, 1); }
          });
          (tp.items || []).forEach(function (it) {
            (it.notes || []).forEach(function (n) {
              if (Array.isArray(n.images)) { const i = n.images.indexOf(kD); if (i >= 0) n.images.splice(i, 1); }
            });
          });
        });
      });
      try { fileDel(kD); } catch (eD2) {}
      saveStore();
      render();
      const ov2 = document.getElementById('imgLight');
      if (ov2) ov2.classList.remove('is-on');
      closeModalNow();
      snack('الصورة اتشالت', null);
    } catch (eD3) { snack('مقدرتش أمسحها', null); }
    return;
  }
  if (act === 'note-img') {
    if (window.__imgLongFired) { window.__imgLongFired = false; return; }
    /* v549: لو الصورة معروضة قدامه بالفعل، بنفتحها على طول — مش بنروح ندور عليها تاني */
    const im = btn.querySelector('img');
    const src0 = im && im.getAttribute('src');
    const key0 = btn.getAttribute('data-imgkey');
    if (src0 && src0.indexOf('blob:') === 0) { imgLightShow(src0, key0); return; }
    stOpen(key0, true);
    return;
  }
  if (act === 'note-attach') {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.multiple = true;
    inp.style.position = 'fixed';
    inp.style.left = '-9999px';
    document.body.appendChild(inp);
    inp.addEventListener('change', async function () {
      const files = inp.files ? Array.prototype.slice.call(inp.files) : [];
      if (inp.parentNode) inp.parentNode.removeChild(inp);
      if (!ui.noteDraftImgs) ui.noteDraftImgs = [];
      for (let i = 0; i < files.length; i++) {
        try {
          const blob = await shrinkImage(files[i], 1600);
          ui.noteDraftImgs.push({ blob: blob, url: URL.createObjectURL(blob) });
        } catch (e) {}
      }
      renderModal();
    });
    inp.click();
    return;
  }
  if (act === 'note-attach-del') {
    const i = parseInt(btn.getAttribute('data-i'), 10);
    if (ui.noteDraftImgs && !isNaN(i)) ui.noteDraftImgs.splice(i, 1);
    renderModal();
    return;
  }
  if (act === 'note-merge-pick') {
    openModal({ kind: 'note-merge-pick', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'note-merge-go') {
    const sidG = btn.getAttribute('data-subject');
    const tidG = btn.getAttribute('data-topic') || null;
    const srcG = btn.getAttribute('data-src');
    const dstG = btn.getAttribute('data-note');
    const sG = reviewSubject(sidG);
    const arrG = sG ? noteListFor(sG, tidG) : null;
    if (!arrG) return;
    const curG = arrG.filter(function (n) { return n && String(n.id) === String(srcG); })[0];
    const othG = arrG.filter(function (n) { return n && String(n.id) === String(dstG); })[0];
    if (!curG || !othG) return;
    askConfirm({
      title: 'أدمج الملاحظتين؟',
      text: 'هتبقى ملاحظة واحدة فيها: ' + noteMergePreview(othG, curG),
      yes: 'أيوه ادمجهم',
      op: 'do-note-merge',
      key: sidG + '|' + (tidG || '') + '|' + curG.id + '|' + othG.id
    });
    return;
  }
  if (act === 'note-add') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    if (!s) return;
    const tIn = el.modalBody.querySelector('[data-note-input]');
    const dIn = el.modalBody.querySelector('[data-note-detail]');
    const text = tIn ? tIn.value.trim() : '';
    const imgs = (ui.noteDraftImgs || []).slice();
    if (!text && !imgs.length) { snack('اكتب الملاحظة الأول', null); if (tIn) tIn.focus(); return; }
    const tid = btn.getAttribute('data-topic');
    let list;
    if (tid) {
      const tt = topicById(s, tid);
      if (!tt) return;
      list = topicNotesAdd(s, tt);
    } else {
      list = notesOf(s);
    }
    const nid = 'nt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const note = {
      id: nid,
      text: text,
      detail: dIn ? dIn.value.trim() : '',
      images: [],
      createdAt: new Date().toISOString(),
      done: false,
      doneAt: '',
      imp: !!(ui.modal && ui.modal.imp),
      pos: (ui.modal && ui.modal.pos) || null
    };
    for (let i = 0; i < imgs.length; i++) {
      const k = 'note:' + nid + ':' + i;
      try {
        filePut(k, imgs[i].blob).then(null, function () {});
        note.images.push(k);
        if (typeof imgs[i].t === 'number') { note.imgT = note.imgT || {}; note.imgT[k] = Math.round(imgs[i].t); }
      } catch (e) {}
    }
    list.push(note);
    ui.noteDraftImgs = [];
    ui.noteDraft = null;
    closeModal();
    notesChanged(s.id);
    if (currentViewerTopic) { try { renderVideoNotes(currentViewerTopic); } catch (e) {} }
    snack('اتضافت الملاحظة', null);
    return;
  }
  if (act === 'share-new') {
    const sSel = document.getElementById('shSubject');
    const tSel = document.getElementById('shTopic');
    const sidS = sSel ? sSel.value : '';
    const tidS = tSel ? tSel.value : '';
    if (!sidS) return;
    ui.noteDraftImgs = mtShareBlobs().map(function (blob) { return { blob: blob, url: URL.createObjectURL(blob) }; });
    mtShareClear();
    closeModalNow();
    openModal({ kind: 'note-new', sid: sidS, tid: tidS || null, pos: tidS ? { page: 1 } : null });
    return;
  }
  if (act === 'share-existing') {
    const sSel = document.getElementById('shSubject');
    const tSel = document.getElementById('shTopic');
    if (ui.modal) {
      ui.modal.sid = sSel ? sSel.value : ui.modal.sid;
      ui.modal.tid = tSel ? tSel.value : ui.modal.tid;
      ui.modal.pick = true;
    }
    renderModal();
    return;
  }
  if (act === 'share-back') {
    if (ui.modal) ui.modal.pick = false;
    renderModal();
    return;
  }
  if (act === 'share-note') {
    const sS2 = reviewSubject(btn.getAttribute('data-subject'));
    const tidS2 = btn.getAttribute('data-topic') || '';
    const nS = sS2 ? noteByIdIn(noteListFor(sS2, tidS2), btn.getAttribute('data-note')) : null;
    if (!sS2 || !nS) return;
    if (!Array.isArray(nS.images)) nS.images = [];
    mtShareBlobs().forEach(function (blob) {
      const k = 'note:' + nS.id + ':' + nS.images.length;
      try { filePut(k, blob); } catch (e) {}
      nS.images.push(k);
    });
    mtShareClear();
    closeModalNow();
    notesChanged(sS2.id);
    snack('الصورة اتضافت على الملاحظة', null);
    return;
  }
  if (act === 'note-done') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const n = s ? noteByIdIn(noteListFor(s, btn.getAttribute('data-topic')), btn.getAttribute('data-note')) : null;
    if (!s || !n) return;
    n.done = !n.done;
    n.doneAt = n.done ? new Date().toISOString() : '';
    notesChanged(s.id);
    if (ui.modal && ui.modal.kind === 'note-view') renderModal();
    snack(n.done ? 'اتعلمت: ' + n.text : 'رجعت للملاحظات', function () {
      n.done = !n.done;
      n.doneAt = '';
      notesChanged(s.id);
      if (ui.modal && ui.modal.kind === 'note-view') renderModal();
    });
    return;
  }
  if (act === 'note-del') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const tidD = btn.getAttribute('data-topic') || '';
    const n = s ? noteByIdIn(noteListFor(s, tidD || null), btn.getAttribute('data-note')) : null;
    if (!s || !n) return;
    askConfirm({
      title: 'امسح الملاحظة؟',
      text: (n.text || 'ملاحظة') + (n.images && n.images.length ? ' · ومعاها ' + n.images.length + ' صورة' : ''),
      yes: 'امسح الملاحظة',
      op: 'do-note-del',
      key: s.id + '|' + tidD + '|' + n.id
    });
    return;
  }
  if (act === 'note-edit') {
    openModal({ kind: 'note-edit', sid: btn.getAttribute('data-subject'), tid: btn.getAttribute('data-topic') || null, nid: btn.getAttribute('data-note') });
    return;
  }
  if (act === 'note-cancel') { closeModal(); return; }
  if (act === 'note-save') {
    const s = reviewSubject(btn.getAttribute('data-subject'));
    const n = s ? noteByIdIn(noteListFor(s, btn.getAttribute('data-topic')), btn.getAttribute('data-note')) : null;
    if (!s || !n) return;
    const inp = el.modalBody.querySelector('[data-note-edit]');
    const dIn = el.modalBody.querySelector('[data-note-edit-detail]');
    const v = inp ? inp.value.trim() : '';
    if (v) n.text = v;
    n.detail = dIn ? dIn.value.trim() : n.detail;
    notesChanged(s.id);
    mtNotify('الملاحظة اتحفظت', (n.text || '').slice(0, 80) || 'اتعدلت',
      'note:' + s.id + '|' + (btn.getAttribute('data-topic') || '') + '|' + n.id);
    openModal({ kind: 'note-view', sid: s.id, tid: btn.getAttribute('data-topic') || null, nid: n.id });
    return;
  }
  /* v536: دايرة الشيك — دوسة قصيرة تعلّم خلص، ضغطة مطوّلة (520ms) تشيل التعليم */
  if (act === 'check') {
    if (Date.now() - checkLongFired < 900) return;
    const curC = find(id);
    if (!curC) return;
    if (curC.done) { snack('دي متعلمة خلص — دوس مطوّل عشان ترجّعها'); return; }
    setTimeout(function () { try { daySnapTick(); } catch (e) {} }, 260);
    let cardC = null;
    try { cardC = btn.closest('.t-item') || btn.closest('.card'); } catch (eC) {}
    const calmC = document.documentElement.classList.contains('noanim') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (cardC && !calmC && !cardC.classList.contains('is-out')) {
      cardC.classList.add('is-out');
      setTimeout(function () { setDone(id, true, true); }, 150);
      return;
    }
    setDone(id, true, true);
    return;
  }
  if (act === 'toggle') {
    setTimeout(function () { try { daySnapTick(); } catch (e) {} }, 260);
    const cur = find(id);
    const willDone = !(cur && cur.done);
    /* v207: الصف بيطلع بحركة بدل ما يختفي فجأة */
    let card = null;
    try { card = btn.closest('.t-item') || btn.closest('.card'); } catch (e) {}
    const calm = document.documentElement.classList.contains('noanim') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (willDone && card && !calm && !card.classList.contains('is-out')) {
      card.classList.add('is-out');
      setTimeout(function () { setDone(id, true, true); }, 150);
      return;
    }
    setDone(id, !(cur && cur.done), true); return;
  }
  if (act === 'open') { openSheet('detail', id); return; }
  if (act === 'dt-edit') { openSheet('form', ui.editingId); return; }
  if (act === 'whatsnew-open') { openSheet('whatsnew'); return; }
  if (act === 'scale-reset') { store.gradeScale = DEFAULT_SCALE.slice(); saveStore(); render(); snack('رجعت للجدول المبدئي', null); return; }
  if (act === 'grade-open') { ui.grMode = 'detail'; openSheet('subj-grade', btn.getAttribute('data-id')); return; }
  if (act === 'dt-grade') { ui.grMode = 'detail'; openSheet('subj-grade', btn.getAttribute('data-id')); return; }
  if (act === 'gr-comp') {
    const k = btn.getAttribute('data-k');
    if (k === 'sheet') { openSheet('gr-sheets', ui.editingId); return; }
    if (k === 'quiz') { openSheet('gr-quizzes', ui.editingId); return; }
    ui.grMark = k; openSheet('gr-mark', ui.editingId); return;
  }
  if (act === 'gr-sheet-open') { ui.grEdit = false; ui.grSheet = Number(btn.getAttribute('data-i')) || 0; openSheet('gr-sheet-one', ui.editingId); return; }
  if (act === 'gr-quiz-open') { ui.grEdit = false; ui.grQuiz = btn.getAttribute('data-id'); openSheet('gr-quiz-one', ui.editingId); return; }
  if (act === 'gr-edit') { ui.grEdit = true; renderSheet(); return; }
  if (act === 'gr-edit-done') {
    const shE = document.getElementById('sheet');
    const gE = gradeOf(ui.editingId);
    if (shE && gE) {
      const recsE = grEnsureSheetRecs(gE);
      const insE = shE.querySelectorAll('[data-sf]');
      for (let kE = 0; kE < insE.length; kE++) {
        const elE = insE[kE];
        const iE = Number(elE.getAttribute('data-i')) || 0;
        if (!recsE[iE]) recsE[iE] = {};
        recsE[iE][elE.getAttribute('data-sf')] = elE.value;
      }
      saveStore();
    }
    ui.grEdit = false; renderSheet(); return;
  }
  if (act === 'gr-back-subj') { openSheet('subj-grade', ui.editingId); return; }
  if (act === 'gr-back-sheets') { openSheet('gr-sheets', ui.editingId); return; }
  if (act === 'gr-back-quizzes') { openSheet('gr-quizzes', ui.editingId); return; }
  if (act === 'gr-mode') {
    const vM = btn.getAttribute('data-v');
    ui.grMode = (vM === 'sum') ? 'sum' : 'detail';
    renderSheet();
    return;
  }
  if (act === 'gr-back-list') { closeSheet(); return; }
  if (act === 'gr-pick') { ui.grMode = 'detail'; ui.editingId = btn.getAttribute('data-id'); renderSheet(); return; }
  if (act === 'gr-weights') { openSheet('grade-weights', ui.editingId); return; }
  if (act === 'grade-import') {
    openModal({ kind: 'grade-import' });
    return;
  }
  if (act === 'grade-import-apply') {
    const box = document.getElementById('giPaste');
    const n = gradeImportRun(box ? box.value : '');
    if (n < 0) { snack('الكود مش مقروء — اتأكد إنه كامل', null); return; }
    if (!n) { snack('مفيش مادة في الكود اتطابقت مع موادك', null); return; }
    closeModalNow();
    try { render(); } catch (eG) {}
    try { if (ui.sheet === 'subj-grade') renderSheet(); } catch (eS) {}
    snack('الدرجات اتضافت على الجهاز', null);
    return;
  }
  if (act === 'gr-open') {
    const k = btn.getAttribute('data-k');
    const list = el.sheet.querySelector('.gc-list');
    if (!list) return;
    Array.prototype.forEach.call(list.querySelectorAll('.gc-body'), function (b) {
      if (b.parentNode) b.parentNode.removeChild(b);
    });
    Array.prototype.forEach.call(list.querySelectorAll('.gc-acc'), function (b) { b.classList.remove('is-open'); });
    if (btn.classList.contains('is-open')) { btn.classList.remove('is-open'); return; }
    btn.classList.add('is-open');
    const body = document.createElement('div');
    body.className = 'gc-body';
    body.innerHTML = grBodyHtml(ui.editingId, k);
    btn.parentNode.insertBefore(body, btn.nextSibling);
    return;
  }
  if (act === 'gr-quizmode') {
    const gQ = gradeOf(ui.editingId);
    gQ.quizMode = btn.getAttribute('data-v') === 'best' ? 'best' : 'all';
    saveStore();
    const modeBox = btn.parentNode;
    if (modeBox) Array.prototype.forEach.call(modeBox.querySelectorAll('button'), function (b) {
      b.className = b.getAttribute('data-v') === gQ.quizMode ? 'is-on' : '';
    });
    patchGradeNums(); render();
    return;
  }
  if (act === 'gr-quiz-add') {
    const gQ = gradeOf(ui.editingId);
    const nq = { id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), title: '', score: '', max: '' };
    gQ.quizzes.push(nq);
    saveStore();
    const listQ = el.sheet.querySelector('#grQuizList');
    if (listQ) {
      const empty = listQ.querySelector('.mg-empty-line');
      if (empty) empty.parentNode.removeChild(empty);
      const rowQ = document.createElement('div');
      rowQ.className = 'gi-row';
      rowQ.setAttribute('data-qrow', nq.id);
      rowQ.innerHTML = giQuizRowHtml(nq);
      listQ.appendChild(rowQ);
      const firstIn = rowQ.querySelector('.gi-ti');
      if (firstIn) { try { firstIn.focus(); } catch (eF) {} }
    } else renderSheet();
    patchGradeNums();
    return;
  }
  if (act === 'gr-quiz-del') {
    const gQ = gradeOf(ui.editingId);
    const idQ = btn.getAttribute('data-id');
    gQ.quizzes = gQ.quizzes.filter(function (q) { return q.id !== idQ; });
    saveStore();
    const rowQ = el.sheet.querySelector('[data-qrow="' + idQ + '"]');
    if (rowQ) rowQ.parentNode.removeChild(rowQ);
    const listQ = el.sheet.querySelector('#grQuizList');
    if (listQ && !listQ.children.length) listQ.innerHTML = '<div class="mg-empty-line">مفيش كويزات.</div>';
    patchGradeNums();
    render();
    if (ui.sheet === 'gr-quiz-one') { openSheet('gr-quizzes', ui.editingId); return; }
    return;
  }
  if (act === 'gr-sheet-toggle') {
    const gS = gradeOf(ui.editingId);
    const iS = Number(btn.getAttribute('data-i')) || 0;
    if (!Array.isArray(gS.sheets.done)) gS.sheets.done = [];
    gS.sheets.done[iS] = !gS.sheets.done[iS];
    saveStore();
    const onS = !!gS.sheets.done[iS];
    if (btn.classList.contains('rc-band')) {
      btn.className = 'rc-band' + (onS ? ' is-on' : '');
      const bt = btn.querySelector('.rc-band-t');
      if (bt) bt.textContent = onS ? 'متسلّم ✓' : 'لسه متسلّمش';
      patchGradeNums();
      render();
      return;
    }
    if (btn.classList.contains('ss-status')) {
      btn.className = 'ss-status' + (onS ? ' is-on' : '');
      btn.textContent = onS ? 'متسلّم ✓ — دوس تغيّر' : 'لسه متسلّمش — دوس تغيّر';
    } else {
      btn.className = 'sh-chip' + (onS ? ' is-on' : '');
      btn.textContent = 'شيت ' + (iS + 1) + (onS ? ' ✓' : '');
    }
    patchGradeNums();
    render();
    return;
  }

  if (act === 'subj-edit') { openSheet('subj-edit', btn.getAttribute('data-id')); return; }
  if (act === 'subj-edit') { openSheet('subj-edit', btn.getAttribute('data-id')); return; }
  if (act === 'subj-save') {
    const idS = btn.getAttribute('data-id');
    const eS = subjById(idS);
    const nameIn = document.getElementById('subjName');
    const credIn = document.getElementById('subjCred');
    if (!eS) { closeSheet(); return; }
    const newName = nameIn ? nameIn.value.trim() : '';
    if (credIn) subjSetCredits(eS.title, credIn.value);
    if (newName && normTitle(newName) !== normTitle(eS.title)) subjRename(eS.title, newName);
    else saveStore();
    closeSheet();
    render();
    snack('اتحفظت', null);
    return;
  }
  if (act === 'color-open') {
    const me = btn.getAttribute('data-scope') + ':' + btn.getAttribute('data-key');
    ui.clOpen = (ui.clOpen === me) ? '' : me;
    render();
    return;
  }
  if (act === 'color-set') {
    const sc = btn.getAttribute('data-scope');
    const kk = btn.getAttribute('data-key');
    const hx = btn.getAttribute('data-hex');
    ui.clOpen = '';
    if (sc === 'kind') setKindColor(kk, hx);
    else {
      const eC = subjOf(kk);
      subjSetColor(eC ? eC.title : kk, hx);
      if (ui.sheet === 'subj-edit') { renderSheet(); return; }
    }
    return;
  }
  if (act === 'trash-open') { openSheet('trash-view', btn.getAttribute('data-id')); return; }
  if (act === 'trash-restore') {
    const ok = trashRestore(btn.getAttribute('data-id'));
    snack(ok ? 'رجع تاني' : 'مقدرتش أرجّعه — يمكن أصله اتمسح', null);
    if (ui.sheet === 'trash-view') closeSheet();
    render();
    return;
  }
  if (act === 'trash-del') {
    const eid = btn.getAttribute('data-id');
    const e = trashList().filter(function (x) { return x.id === eid; })[0];
    askConfirm({ title: 'امسح نهائي؟', text: '«' + (e ? e.name : '') + '» هتتشال خالص ومش هينفع ترجعها.', yes: 'امسح نهائي', op: 'trash-drop', key: eid });
    return;
  }
  if (act === 'trash-days') { savePrefs({ trashDays: Number(btn.getAttribute('data-v')) || 15 }); render(); return; }
  if (act === 'trash-days-set') {
    const inp = document.getElementById('trashDaysInput');
    const v = inp ? parseInt(inp.value, 10) : NaN;
    if (isNaN(v) || v < 1 || v > 365) { snack('اكتب رقم من 1 لـ365', null); return; }
    savePrefs({ trashDays: v });
    render();
    snack('بقيت ' + v + ' يوم', null);
    return;
  }
  if (act === 'dt-del') {
    const itD0 = find(btn.getAttribute('data-id') || ui.editingId);
    openModal({ kind: 'confirm', title: 'مسح الحاجة', text: (itD0 ? itD0.title : '') + ' — هتتشال من القايمة، وتقدر ترجعها من «تراجع» بعد المسح.', yes: 'امسح', op: 'del-item', key: btn.getAttribute('data-id') || ui.editingId || '' });
    return;
  }
  if (act === 'defer-open') { openSheet('defer', btn.getAttribute('data-id') || ui.editingId); return; }
  if (act === 'defer-week') { markMoved(ui.editingId); return; }
  if (act === 'defer-pick') {
    const inp = document.getElementById('deferDate');
    const v = inp ? inp.value : '';
    if (!v) { snack('اختار تاريخ الأول', null); return; }
    const parts = v.split('-');
    const target = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    deferTo(ui.editingId, target);
    closeSheet();
    return;
  }
  if (act === 'text-import-open') { ui.importText = ''; ui.importSel = {}; openSheet('text-import'); return; }
  if (act === 'imp-toggle') {
    const idI = btn.getAttribute('data-id');
    if (!ui.importSel) ui.importSel = {};
    ui.importSel[idI] = ui.importSel[idI] === false ? true : false;
    impPaintPreview();
    return;
  }
  if (act === 'imp-add') {
    const picked = impSelected();
    if (!picked.length) return;
    const made = [];
    picked.forEach(function (o) {
      if (find(o.id)) return;
      state.items.push({
        id: o.id, title: o.title, course: o.course, due: o.due, end: '', place: '',
        note: o.note, kind: o.kind, priority: o.priority, done: false,
        src: 'assistant', srcAt: new Date().toISOString()
      });
      made.push(o.id);
    });
    if (!made.length) { snack('كلها موجودة أصلاً', null); return; }
    if (!store.meta) store.meta = {};
    store.meta.lastImport = { ids: made, at: new Date().toISOString() };
    persist();
    closeSheet();
    render(true);
    snack(made.length === 1 ? 'اتضافت حاجة من المساعد' : ('اتضافت ' + made.length + ' حاجات من المساعد'), function () {
      impUndoIds(made);
    });
    return;
  }
  if (act === 'signout-ask') { openSheet('signout'); return; }
  if (act === 'acc-sync-now') {
    snack('برفع كل حاجة على حسابك…', null);
    (async function () { try { await privatePushNow(); await pushImages(); } catch (e) {} snack('اتحفظت على حسابك', null); })();
    return;
  }
  if (act === 'signout-now') { accountSignOut('erase'); return; }
  if (act === 'signout-keep') { accountSignOut('keep'); return; }
  if (act === 'exact-ask') {
    try { if (window.Mataloub && window.Mataloub.askExact) { window.Mataloub.askExact(); return; } } catch (e) {}
    snack('افتح إعدادات التطبيق ← المنبّهات والتذكيرات ← اسمح', null);
    return;
  }
  if (act === 'app-settings-open') {
    try { if (window.Mataloub && window.Mataloub.openAppSettings) { window.Mataloub.openAppSettings(); return; } } catch (e) {}
    snack('افتح إعدادات التطبيق من إعدادات التليفون', null);
    return;
  }
  if (act === 'imp-undo') {
    const idsU = (store && store.meta && store.meta.lastImport && store.meta.lastImport.ids) || [];
    const alive = idsU.filter(function (idU) { return !!find(idU); });
    if (!alive.length) { snack('مفيش حاجة أترجع', null); return; }
    impUndoIds(alive);
    snack('ترجع ' + alive.length + ' حاجة', null);
    renderSheet();
    return;
  }
  if (act === 'voice-open') { ui.voiceState = 'idle'; ui.voiceText = ''; ui.voiceErr = ''; openSheet('voice'); return; }
  if (act === 'voice-start') { vnStart(); return; }
  if (act === 'voice-retry') { ui.voiceErr = ''; vnTries = 0; vnRecordStart(); return; }
  if (act === 'voice-settings') {
    try { if (window.Mataloub && window.Mataloub.openAppSettings) { window.Mataloub.openAppSettings(); return; } } catch (e) {}
    snack('افتح إعدادات الموبايل ← التطبيقات ← المطلوب مني ← الأذونات ← الميكروفون', null);
    return;
  }
  if (act === 'voice-play') { vnPlayClip(btn.getAttribute('data-id')); return; }
  if (act === 'voice-send') {
    const ta = document.getElementById('vn-text');
    const t = ((ta ? ta.value : ui.voiceText) || '').trim();
    if (!t) return;
    vnAdd(t);
    ui.voiceState = 'idle'; ui.voiceText = ''; ui.voiceErr = '';
    closeSheet();
    snack(VN_SEND_ON ? 'اتحفظت، وبتتبعت دلوقتي.' : 'اتحفظت على جهازك.');
    vnFlush();
    return;
  }
  if (act === 'task-file') {
    const sidF = btn.getAttribute('data-subject');
    const tidF = btn.getAttribute('data-topic');
    ui.sheet = null;
    try { hideAnimated(el.sheetWrap, 120); } catch (e) {}
    openFileFlow(sidF, tidF);
    return;
  }
});

el.tabbar.addEventListener('click', function (event) {
  const b = event.target.closest('.tab');
  if (!b) return;
  const tab = b.getAttribute('data-tab');
  if (tab === ui.tab) {
    el.view.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const prevTab = ui.tab;
  ui.lastTab = prevTab;
  /* v287: تغيير التاب مابقاش بيدخل التاريخ — كان كل تنقّل بيضيف طبقة،
     فكان لازم يدوس رجوع مرات كتير عشان التطبيق يقفل من الرئيسية. */
  ui.tab = tab;
  ui.confirmReset = false;
  const __nk = scrKey();
  if (!__scrollMem[__nk]) window.scrollTo({ top: 0, behavior: 'smooth' });
  render(true);
});

el.btnSearch.addEventListener('click', function () {
  ui.searchOpen = !ui.searchOpen;
  el.searchbar.hidden = !ui.searchOpen;
  el.btnSearch.classList.toggle('is-on', ui.searchOpen);
  if (ui.searchOpen) setTimeout(function () { el.searchInput.focus(); }, 30);
  else { ui.query = ''; el.searchInput.value = ''; render(); }
});

el.searchInput.addEventListener('input', function () {
  ui.query = el.searchInput.value;
  render();
});

el.searchClear.addEventListener('click', function () {
  el.searchInput.value = '';
  ui.query = '';
  el.searchInput.focus();
  render();
});

el.btnFilter.addEventListener('click', function () { openSheet('filters'); });
/* v213: ضغطة طويلة على + بتفتح التسجيل الصوتي، والضغطة العادية زي ما هي */
let fabHold = null, fabHeld = false;
el.fab.addEventListener('pointerdown', function () {
  fabHeld = false;
  clearTimeout(fabHold);
  fabHold = setTimeout(function () {
    fabHeld = true;
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
    ui.voiceState = 'idle'; ui.voiceText = ''; ui.voiceErr = '';
    openSheet('voice');
  }, 450);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
  el.fab.addEventListener(ev, function () { clearTimeout(fabHold); });
});
el.fab.addEventListener('click', function (e) {
  if (fabHeld) { fabHeld = false; e.preventDefault(); e.stopPropagation(); return; }
  openSheet('form');
});

el.sheet.addEventListener('input', function (event) {
  const t = event.target;
  if (!t || t.id !== 'vn-text') return;
  ui.voiceText = t.value;
  const b = el.sheet.querySelector('[data-act="voice-send"]');
  if (b) b.disabled = !String(t.value || '').trim();
});
el.sheet.addEventListener('change', function (event) {
  const t = event.target;
  const s = reviewSubject(ui.reviewSubject);
  if (!s) return;
  if (t.id === 'rs-exam' || t.id === 'rs-time') {
    const dateEl = document.getElementById('rs-exam');
    const timeEl = document.getElementById('rs-time');
    const date = dateEl ? dateEl.value : '';
    const time = timeEl ? timeEl.value : '';
    s.examAt = date ? (time ? date + 'T' + time : date) : '';
    /* v508: ده تعديل منه بنفسه — بيمنع ملف المراجعة إنه يكتبله تاريخ تاني فوقه، وبيعيد بناء الخطة */
    s.examUser = 1;
    s.planFor = '';
    saveStore();
    try { planOf(s); } catch (ePO) {}
    try { pushPlan(s); } catch (ePP) {}
    renderReviewSheet();
    render();
    return;
  }
});

el.sheet.addEventListener('input', function (event) {
  const t = event.target;
  if (!ui.draft) return;
  if (t.id === 'f-title') {
    ui.draft.title = t.value;
    const save = el.sheet.querySelector('[data-act="save"]');
    if (save) save.disabled = !t.value.trim();
  } else if (t.id === 'f-course') ui.draft.course = t.value;
  else if (t.id === 'f-date') ui.draft.date = t.value;
  else if (t.id === 'f-time') ui.draft.time = t.value;
  else if (t.id === 'f-note') ui.draft.note = t.value;
});

/* v243: الكروت اللي بقت كلها قابلة للضغط بتفتح بالكيبورد كمان */
document.addEventListener('keydown', function (event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const t = event.target;
  if (!t || !t.getAttribute) return;
  if (t.getAttribute('role') !== 'button' || !t.hasAttribute('data-act')) return;
  event.preventDefault();
  t.click();
});

document.addEventListener('keydown', function (event) {
  if (event.key !== 'Enter') return;
  const t = event.target;
  if (!t || !t.hasAttribute) return;
  const inModal = !!(t.closest && t.closest('#modalBody'));
  if (!inModal) return;
  let act = '';
  if (t.hasAttribute('data-note-input')) act = 'note-add';
  else if (t.hasAttribute('data-note-edit')) act = 'note-save';
  else if (t.hasAttribute('data-est-input')) act = 'est-save';
  else if (t.hasAttribute('data-rename-input')) act = 'rename-save';
  else if (t.id === 'mNewTitle') act = 'new-topic-add';
  if (!act) return;
  event.preventDefault();
  const go = el.modalBody.querySelector('[data-act="' + act + '"]');
  if (go) go.click();
});

document.addEventListener('change', function (event) {
  const t = event.target;
  if (!t || !t.getAttribute) return;
  const key = t.getAttribute('data-notif');
  if (!key) return;
  const np = notifPrefs();
  if (key === 'eve' && t.value) np.eve = t.value;
  else if (key === 'day' && t.value) np.day = t.value;
  else if (key === 'daily-at' && t.value) np.daily.at = t.value;
  else if (key === 'quiet-from' && t.value) np.quiet.from = t.value;
  else if (key === 'quiet-to' && t.value) np.quiet.to = t.value;
  savePrefs({});
  snack('اتحفظ', null);
});

/* ---------- pull to refresh ---------- */

let pull = null;

/* السحب لتحت (pull to refresh) بيشتغل في القايمة الرئيسية بس.
   أي صفحة ليها سكرول خاص بيها (الإعدادات وصفحاتها، الملف، الشيت، النوافذ) لازم تسيب السحب لفوق يشتغل عادي،
   وإلا preventDefault هنا كان بيمنع التمرير لفوق جوه الإعدادات. */
function pullAllowed(target) {
  if (ui.modal) return false;
  if (ui.tab === 'settings') return false;
  if (ui.storagePage || ui.drivePage || ui.aboutPage || ui.sub) return false;
  if (el.sheetWrap && !el.sheetWrap.hidden) return false;
  if (el.viewerWrap && !el.viewerWrap.hidden) return false;
  if (target && target.closest && target.closest('.sp-body, .settings-page, .viewer-body, #sheet, #modalWrap, .img-light')) return false;
  return true;
}
document.addEventListener('touchstart', function (e) {
  if (window.scrollY > 0 || e.touches.length !== 1) return;
  if (!el.pullInd) return;
  if (!pullAllowed(e.target)) return;
  pull = { y: e.touches[0].clientY, dy: 0 };
}, { passive: true });

document.addEventListener('touchmove', function (e) {
  if (!pull) return;
  const dy = e.touches[0].clientY - pull.y;
  pull.dy = dy;
  if (dy <= 0) return;
  if (dy > 10 && e.cancelable) e.preventDefault();
  const shift = Math.min(80, dy * 0.5);
  el.pullInd.style.transform = 'translateY(' + shift + 'px)';
  el.pullInd.classList.add('is-visible');
  el.pullInd.classList.toggle('is-ready', dy > 120);
}, { passive: false });

document.addEventListener('touchend', function () {
  if (!pull) return;
  const dy = pull.dy;
  pull = null;
  if (el.pullInd) {
    el.pullInd.style.transform = '';
    el.pullInd.classList.remove('is-visible', 'is-ready');
  }
  if (dy > 120) refreshNow(true);
});

window.addEventListener('scroll', function () {
  el.topbar.classList.toggle('is-scrolled', window.scrollY > 4);
}, { passive: true });

el.importFile.addEventListener('change', function () {
  const f = el.importFile.files && el.importFile.files[0];
  el.importFile.value = '';
  if (f) readImportFile(f);
});

/* ---------- swipe ---------- */

el.view.addEventListener('pointerdown', function (e) {
  const card = e.target.closest('.card');
  if (!card || e.target.closest('.check')) return;
  drag = { card: card, wrap: card.closest('.card-wrap'), id: card.getAttribute('data-id'), x: e.clientX, y: e.clientY, dx: 0, active: false, fixed: isFixed(find(card.getAttribute('data-id'))) };
});

el.view.addEventListener('pointermove', function (e) {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.active) {
    if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
    if (Math.abs(dx) < 10) return;
    drag.active = true;
    drag.card.classList.add('is-dragging');
  }
  drag.dx = dx;
  /* v539: الموعد الثابت مابيتسحبش للتأجيل — الاتجاه الشمال مقفول */
  const minX = (drag.fixed ? 0 : -130);
  const x = Math.max(minX, Math.min(130, dx));
  drag.card.style.transform = 'translateX(' + x + 'px)';
  drag.wrap.classList.toggle('drag-complete', x > 20);
  drag.wrap.classList.toggle('drag-defer', x < -20);
});

function endDrag() {
  if (!drag) return;
  const d = drag;
  drag = null;
  d.card.classList.remove('is-dragging');
  d.wrap.classList.remove('drag-complete', 'drag-defer');
  d.card.style.transform = '';
  if (!d.active) return;
  suppressClick = true;
  setTimeout(function () { suppressClick = false; }, 350);
  if (d.dx > 88) { setDone(d.id, true, true); return; }
  if (d.dx < -88 && !d.fixed) {
    deferTo(d.id, addDays(new Date(), prefs.deferDays || 1));
  }
}
el.view.addEventListener('pointerup', endDrag);
el.view.addEventListener('pointercancel', endDrag);

/* ---------- theme follow ---------- */
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = function () { if (prefs.theme === 'system') applyPrefs(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
}

/* ================= boot ================= */

/* v173: قاموس نصوص الإعدادات — بالظبط زي ما هي مكتوبة، وأي حاجة مش في القاموس تفضل زي ما هي */
const EN_MAP = {
  /* v179: كلمات أساسية بتتكرر في كل الشاشات */
  /* v182: لافتة التثبيت + شيبس المساحة + الأولويات */
  /* v184: شاشة كل المهام والحالات الفاضية */
  /* v185: شاشة الإحصائيات وأنواع العناصر */
  'نظرة سريعة': 'At a glance', 'خلصت الأسبوع ده': 'Done this week', 'أيام ورا بعض': 'Days in a row',
  'مفتوح': 'Open', 'حسب المادة': 'By subject', 'الفاينالات الجاية': 'Upcoming finals',
  'مفيش فاينالات جاية مسجلة.': 'No upcoming finals saved.', 'لسه مفيش بيانات.': 'No data yet.',
  'حاجة': 'tasks', 'يوم': 'days',
  'الأرقام دي على الجهاز ده': 'These numbers are on this device',
  'بتتحسب من اللي علّمته خلص هنا. أي تعديل على الكالندر مش بيوصل للتطبيق لوحده.': 'Counted from what you marked done here. A calendar change does not reach the app by itself.',
  'تسليم': 'Submission', 'فصل': 'Chapter', 'شيت': 'Sheet', 'تسجيل': 'Recording',
  'مفيش نتايج': 'No results',
  'جرّب تشيل الفلتر أو تغيّر كلمة البحث.': 'Try clearing the filter or changing the search.',
  'لسه مفيش حاجات': 'Nothing here yet',
  'اضغط + وابدأ ضيف اللي عليك.': 'Tap + and start adding what you have to do.',
  'خلصت': 'Done',
  'مفيش حاجة مستحقة النهاردة': 'Nothing due today',
  'مفيش حاجة ميعادها النهاردة. الاقتراحات تحت لو حبيت تبدأ بحاجة.': 'Nothing is due today. The suggestions below are there if you want to start something.',
  'جرّب تاني': 'Try again', 'مقدرتش أجهز الصفحة': 'Could not prepare the page',
  'بجيب الملفات…': 'Fetching files…', 'مفيش رابط متسجل': 'No link saved',
  'شلت الاقتراح': 'Suggestion removed',
  'شيل الاقتراح': 'Remove suggestion',
  'ثبّت التطبيق على الشاشة': 'Add the app to your screen',
  'افتح اللينك في كروم مش المتصفح اللي جوه واتساب، وبعدين اختار «إضافة إلى الشاشة الرئيسية».': 'Open the link in Chrome, not the browser inside WhatsApp, then choose «Add to Home screen».',
  'عالية': 'High', 'عادية': 'Normal', 'منخفضة': 'Low',
  'الكل': 'All', 'صور': 'Images', 'أي حجم': 'Any size', 'أكبر من 5 ميجا': 'Over 5 MB', 'أقل من ميجا': 'Under 1 MB',
  'كل المواد': 'All subjects', 'حدد الكل': 'Select all', 'إلغاء التحديد': 'Clear selection',
  'مفيش حاجة محفوظة على الجهاز': 'Nothing saved on this device',
  'دوّر على مادة أو ملف…': 'Search a subject or file…',
  'امسح المحدد': 'Delete selected', 'متأكد؟ امسح': 'Sure? Delete',
  'كاش التطبيق': 'App cache',
  'ملفات النسخ القديمة — بتمسح من غير ما تلمس بياناتك': 'Old copy files - cleared without touching your data',
  'الحذف بيمسح النسخة اللي على الجهاز بس. الملف الأصلي في شيربوينت زي ما هو، وتقدر تنزله تاني في أي وقت.': 'Delete removes only the copy on this device. The original in SharePoint stays as it is, and you can download it again anytime.',
  'النهاردة': 'Today', 'بكرة': 'Tomorrow', 'امسح': 'Delete', 'متأكد؟': 'Sure?', 'أيوه': 'Yes',
  'تأكيد': 'Confirm', 'إلغاء': 'Cancel', 'خيارات': 'Options', 'ملاحظة': 'Note', 'ملاحظات': 'Notes',
  'ملف': 'File', 'الملف': 'File', 'ملفات': 'Files', 'الملفات': 'Files', 'محاضرة': 'Lecture', 'محاضرات': 'Lectures',
  'سكشن': 'Section', 'سكشنات': 'Sections', 'لاب': 'Lab', 'كويز': 'Quiz', 'كويزات': 'Quizzes',
  'مهمة': 'Task', 'مهام': 'Tasks', 'فاينل': 'Final', 'المادة': 'Subject', 'المواد': 'Subjects', 'مادة': 'Subject',
  'خلص': 'Done', 'اتحفظ': 'Saved', 'اتمسح': 'Deleted', 'مقفولة': 'Off', 'شغّلها': 'Turn on',
  'فصل جديد': 'New chapter', 'تغيير الاسم': 'Rename', 'المطلوب مني': 'My tasks',
  'الأحد': 'Sunday', 'الاثنين': 'Monday', 'الثلاثاء': 'Tuesday', 'الأربعاء': 'Wednesday',
  'الخميس': 'Thursday', 'الجمعة': 'Friday', 'السبت': 'Saturday',
  'يناير': 'January', 'فبراير': 'February', 'مارس': 'March', 'أبريل': 'April', 'مايو': 'May', 'يونيو': 'June',
  'يوليو': 'July', 'أغسطس': 'August', 'سبتمبر': 'September', 'أكتوبر': 'October', 'نوفمبر': 'November', 'ديسمبر': 'December',
  'من غير مادة': 'No subject', 'من غير ميعاد': 'No time', 'امتحان': 'Exam', 'متأخر': 'Late',
  'مفيش رابط متسجل': 'No link saved', 'الملف ده مش مربوط بمسار في شيربوينت': 'This file has no SharePoint path',
  'لسه مرفعتش حاجة من الجهاز ده': 'Nothing uploaded from this device yet',
  'التنبيهات': 'Alerts', 'تنبيهات من التطبيق': 'App notifications', 'لسه متفعّلتش': 'Not enabled yet',
  'فعّل': 'Enable', 'تنبيه قبل اليوم': 'Reminder the day before', 'تنبيه يوم التسليم': 'Reminder on the due day',
  'إيه اللي ينبهك': 'What to remind me about', 'مواعيد': 'Classes', 'تسليمات': 'Deadlines', 'امتحانات': 'Exams',
  'مراجعة': 'Review', 'تنبيه مراجعة يومي': 'Daily review reminder', 'مقفول': 'Off', 'شغّله': 'Turn on',
  'ساعات الهدوء': 'Quiet hours', 'مقفولة': 'Off', 'شغّلها': 'Turn on', 'جرّب تنبيه': 'Test a notification',
  'الشكل': 'Appearance', 'الثيم': 'Theme', 'بيتبع النظام إلا لو اخترت بنفسك': 'Follows the system unless you pick',
  'النظام': 'System', 'فاتح': 'Light', 'غامق': 'Dark', 'حجم الخط': 'Text size', 'على الجهاز ده': 'On this device',
  'صغير': 'Small', 'عادي': 'Normal', 'كبير': 'Large',
  'التخطيط': 'Planning', 'بداية الأسبوع': 'Week starts on', 'بتحدد حساب «الأسبوع ده» في الإحصائيات': 'Used for "this week" in stats',
  'السبت': 'Saturday', 'الأحد': 'Sunday', 'الاثنين': 'Monday', 'التأجيل الافتراضي': 'Default snooze',
  'لما تسحب السطر ناحية الشمال': 'When you swipe a row to the left', 'يوم': '1 day', 'يومين': '2 days', 'أسبوع': '1 week',
  'أضف مادة': 'Add subject', 'عنصر': 'items',
  'النسخ والمزامنة': 'Sync', 'النسخ على جوجل درايف': 'Sync to Google Drive',
  'لسه مرفعتش حاجة من الجهاز ده': 'Nothing uploaded from this device yet', 'افتح': 'Open', 'شوف': 'View',
  'حالة الرفع': 'Upload status', 'كل ملاحظة وصورة: اترفعت ولا لسه': 'Every note and image: uploaded or still waiting',
  'درايف': 'Drive', 'ملفاتك على درايف': 'Your files on Drive',
  'تشوف وتنزّل وترفع، والنسخ بيتم من هنا': 'Browse, download and upload; sync happens from here',
  'إدارة التخزين': 'Storage', 'المكتبة على الموبايل': 'Library on this phone',
  'النسخ الاحتياطي': 'Backup', 'آخر نسخة': 'Last backup', 'لسه معمولتش نسخة': 'No backup yet',
  'نزّل نسخة (JSON)': 'Download a copy (JSON)', 'نزّل جدول (CSV)': 'Download a table (CSV)',
  'استرجع من ملف': 'Restore from a file', 'نسخة أمان تلقائية': 'Automatic safety copy',
  'بتتعمل لوحدها قبل أي استرجاع': 'Made by itself before any restore',
  'البيانات': 'Data', 'مسح بيانات الجهاز': 'Erase device data',
  'التطبيق': 'App', 'الحساب الجامعي': 'University account', 'الإصدار': 'Version', 'الإصدار والتحديث': 'Version & update',
  'كاش التطبيق': 'App cache', 'متأكد؟': 'Sure?',
  'الإعدادات': 'Settings', 'إدارة الملفات والصور': 'Files & images', 'بيتحسب…': 'Calculating…',
  'لسه معملتش نسخة': 'No backup yet', 'التعليم والتعديلات اللي عملتها هنا': 'Your marks and edits on this device',
  'التطبيق ده نسخة من القائمة': 'This app runs from your list',
  'الحاجات الجديدة بتنزل لوحدها من القائمة الأساسية. تعليمك وتعديلاتك بتفضل على الجهاز ده، وبتتقفل في أي وقت بنسخة احتياطية.': 'New items come down on their own from the main list. Your marks and edits stay on this device, and can be backed up any time.',
  'ثبّت التطبيق': 'Install the app', 'أيقونة على الشاشة الرئيسية': 'An icon on your home screen', 'ثبّت': 'Install',
  'افتح اللينك في كروم مش المتصفح اللي جوه واتساب، وبعدين من القائمة اختار «إضافة إلى الشاشة الرئيسية».': 'Open the link in Chrome, not the browser inside WhatsApp, then choose «Add to Home screen» from the menu.',
  'حساب الجامعة (تيمز)': 'University account (Teams)', 'مش محفوظ': 'Not saved', 'احفظ الحساب': 'Save the account',
  /* v188: مراجعة + الجدول + شيت الحاجة الجديدة + الفلتر + أدوات الصور */
  'اسحب للتحديث': 'Pull to refresh', 'الأقرب أولاً': 'Nearest first', 'اقتراحات مني': 'From me',
  'رجّع': 'Undo', 'مقتطف': 'Excerpt', 'شارك': 'Share', 'نزّل': 'Download',
  'قلم': 'Pen', 'تظليل': 'Highlight', 'نص': 'Text', 'ممحاة': 'Eraser', 'تراجع': 'Undo',
  'امسح الصفحة': 'Clear page', 'إدارة': 'Manage', 'اللي خلص': 'Done',
  'تحديث المواضيع': 'Update topics', 'لسه مبدأناش': 'Not started yet',
  'اختار مادة تبدأ بيها، والباقي بيفضل هنا لحد ما تجيله.': 'Pick a subject to start with. The rest stays here until you get to it.',
  'ابدأ': 'Start', 'جدول الجامعة': 'University timetable', 'مطلوب في اليوم ده': 'Due that day',
  'ميعاد الفاينل': 'Final date', 'الساعة': 'Time', 'ابدأ المادة': 'Start subject',
  'ابدأ جلسة': 'Start session', 'المواضيع': 'Topics', 'المواد العامة': 'General subjects',
  'ملاحظات': 'Notes', '+ أضف ملاحظة': 'Add note', 'مفيش ملاحظات لسه': 'No notes yet',
  'حاجة جديدة': 'New item', 'الحاجة': 'Item', 'المادة': 'Subject', 'التاريخ': 'Date',
  'الأولوية': 'Priority', 'مكان أو ملاحظة': 'Place or note', 'أضف': 'Add', 'إلغاء': 'Cancel',
  /* v191: صفحة الفصل وصفحة العنصر */
  'حفظ ملفات الفصل': 'Save chapter files', 'اللي جوه الفصل': 'Inside this chapter',
  'ملاحظات الفصل': 'Chapter notes', '+ أضف ملاحظة على الفصل': '+ Add a note on this chapter',
  'مفيش ملاحظات على الفصل ده لسه': 'No notes on this chapter yet',
  'اضغط على أي عنصر يفتح صفحته، ومن هناك تحفظ الملف في مكتبة التطبيق مرة واحدة ويفتح بعدها من غير نت.': 'Tap any item to open its page. There you save the file into the app library once, and it opens offline after that.',
  'رجوع للفصول': 'Back to chapters', 'افتح الملف جوه التطبيق': 'Open the file inside the app',
  'محاضرة': 'Lecture', 'تسجيل': 'Recording', 'تيمز': 'Teams',
  'افتح الملف': 'Open file', 'بيفتح جوه التطبيق بعد ما تحفظه مرة': 'Opens in the app once you save it',
  'افتح الأصل في شيربوينت': 'Open the original in SharePoint', 'عشان تتأكد إن الملف اتغير': 'To check the file has changed',
  'التقدم في الملف': 'File progress', 'مؤقت مذاكرة': 'Study timer', '25 دقيقة مركزة': '25 focused minutes',
  'ابدأ 25 دقيقة': 'Start 25 minutes', 'ملاحظات على الملف ده': 'Notes on this file',
  'مفيش ملاحظات على الملف ده لسه': 'No notes on this file yet',
  'الملفات اللي بتحفظها بتتخزن في مكتبة التطبيق على تليفونه، وبتفتح بعد كده من غير نت ومن غير تسجيل دخول. والباقي بيفتح في تاب بحساب الجامعة عشان مايسألكش كل مرة.': 'Files you save go into the app library on your phone and open offline afterwards, with no sign-in. Everything else opens in a tab with your university account so it does not ask every time.',
  'وقت المراجعة': 'Review time', 'من': 'From', 'لـ': 'To', 'تعديل': 'Edit', 'احفظ': 'Save',
  'اسم مادة جديدة': 'New subject name',
  'أندرويد بيشغّلها في الخلفية كل فترة مش في وقت محدد، والآيفون مش بيدعمها من غير سيرفر. وبتتأكد كمان كل مرة تفتح التطبيق. واتساب تفضل الأساس.': 'Android runs them in the background every so often, not at a fixed time, and iPhone does not support them without a server. They also check every time you open the app. WhatsApp stays the main channel.',
  'موادك، وتحت كل مادة الفصول والملفات اللي فيها. «+» تضيف فصل، و«⋯» تغيّر الاسم أو تمسح.': 'Your subjects, and under each subject its chapters and files. «+» adds a chapter, and «⋯» renames or deletes.',
  'النوع': 'Type', 'موضوع +': 'Topic +', 'امتحان:': 'Exam:', 'كويز:': 'Quiz:', 'تسليم:': 'Submission:', 'مهمة:': 'Task:', 'امسح الفلتر': 'Clear filter', 'امتحان': 'Exam', 'كويز': 'Quiz', 'مهمة': 'Task',
  'حدّث القائمة من النت': 'Refresh the list from the internet', 'الإشعارات': 'Notifications',
  'بحث': 'Search', 'فلتر': 'Filter', 'مسح البحث': 'Clear search', 'قفل': 'Lock',
  'علّم خلص': 'Mark done', 'خلص': 'Done', 'شيل الاقتراح': 'Remove suggestion',
  'أضف حاجة': 'Add item', 'اقفل': 'Close', 'أحمر': 'Red', 'أسود': 'Black', 'أزرق': 'Blue',
  'رجوع': 'Back', 'شيل التعليم': 'Remove mark', 'خيارات': 'Options',
  'دوّر على حاجة…': 'Search for something…',
  'اكتب النص وبعدين المس مكانه في الصفحة': 'Type the text, then tap where it goes on the page',
  'مثال: تسليم شيت 7': 'Example: submit sheet 7',
  'قاعة، أو ملاحظة قصيرة': 'Room, or a short note',
  'افتح تسجيل الدخول': 'Open sign-in',
  'تسجيل الدخول بيحصل عند مايكروسوفت في المتصفح، والتطبيق مابيشوفش باسوردك. ربط الجلسة جوه التطبيق محتاج تسجيل تطبيق في Azure من حساب الجامعة، وده الخطوة الجاية.': 'Sign-in happens at Microsoft in the browser; the app never sees your password. Signing in inside the app needs an Azure app registration on your university account, which is the next step.'
};
const EN_PAT = [
  [/^(.+) · محاضرة$/, '$1 · Lecture'],
  [/^(.+) · تسجيل$/, '$1 · Recording'],
  [/^(.+) · شيت$/, '$1 · Sheet'],
  [/^(.+) · مهمة$/, '$1 · Task'],
  [/^شابتر (\d+) من (\d+) · (.+)$/, 'Chapter $1 of $2 · $3'],
  [/^تسجيل المحاضرة (\d+)$/, 'Recording $1'],
  [/^المحاضرة (\d+)$/, 'Lecture $1'],
  [/^حل شيت (\d+)$/, 'Sheet $1 answers'],
  [/^شيت (\d+)$/, 'Sheet $1'],
  [/^ابدأ (\d+) دقيقة$/, 'Start $1 minutes'],
  [/^(\d+) دقيقة مركزة$/, '$1 focused minutes'],
  [/^شابتر (\d+)$/, 'Chapter $1'],
  [/^(\d+) من (\d+)$/, '$1 of $2'],
  [/^فاضل (\d+) يوم$/, '$1 days left'],
  [/^فاضل (\d+) أيام$/, '$1 days left'],
  [/^فاضل (\d+) ساعة$/, '$1 hours left'],
  [/^(\d+) دقيقة$/, '$1 min'],
  [/^(· )?(\d+)\/(\d+) عنصر$/, '$1$2/$3 items'],
  [/^امتحان: (.+)$/, 'Exam: $1'],
  [/^كويز: (.+)$/, 'Quiz: $1'],
  [/^تسليم: (.+)$/, 'Submission: $1'],
  [/^سكشن · (.+)$/, 'Section · $1'],
  [/^لاب · (.+)$/, 'Lab · $1'],
  [/^محاضرة · (.+)$/, 'Lecture · $1'],
  [/^آخر تحديث: (.+?) · (\d+) عنصر$/, 'Last updated: $1 · $2 items'],
  [/^آخر تحديث: (.+)$/, 'Last updated: $1'],
  [/^النهاردة · (.+)$/, 'Today · $1'],
  [/^بكرة · (.+)$/, 'Tomorrow · $1'],
  [/^امبارح · (.+)$/, 'Yesterday · $1'],
  [/^بعد بكرة · (.+)$/, 'In two days · $1'],
  [/^الجاي:$/, 'Next:'],
  [/^(\d+) عنصر$/, '$1 items']
];
function trText(k) {
  if (!k) return null;
  if (EN_MAP[k]) return EN_MAP[k];
  for (let i = 0; i < EN_PAT.length; i++) if (EN_PAT[i][0].test(k)) return k.replace(EN_PAT[i][0], EN_PAT[i][1]);
  return null;
}
function trNode(n) {
  if (!n || n.nodeType !== 3) return;
  const raw = n.nodeValue || '';
  const k = raw.trim();
  const tr = trText(k);
  if (tr) {
    const at = raw.indexOf(k);
    n.nodeValue = raw.slice(0, at) + tr + raw.slice(at + k.length);
  }
}
let trObs = null;
function startTrObs() {
  if (LANG !== 'en' || trObs || !window.MutationObserver) return;
  try {
    trObs = new MutationObserver(function (muts) {
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.type === 'characterData') trNode(m.target);
        else if (m.type === 'childList') {
          for (let j = 0; j < m.addedNodes.length; j++) {
            const nd = m.addedNodes[j];
            if (nd.nodeType === 1) trDom(nd);
            else if (nd.nodeType === 3) trNode(nd);
          }
        }
      }
    });
    trObs.observe(document.body, { childList: true, subtree: true, characterData: true });
  } catch (e) { trObs = null; }
}
function stopTrObs() { if (trObs) { try { trObs.disconnect(); } catch (e) {} trObs = null; } }
function trDom(root) {
  if (LANG !== 'en' || !root) return;
  try {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(trNode);
    Array.prototype.forEach.call(root.querySelectorAll('[placeholder],[aria-label],[title]'), function (el) {
      ['placeholder', 'aria-label', 'title'].forEach(function (a) {
        const k = String(el.getAttribute(a) || '').trim();
        const tr = trText(k);
        if (tr) el.setAttribute(a, tr);
      });
    });
  } catch (e) {}
}
function applyLangToPage() {
  if (LANG === 'en') startTrObs(); else stopTrObs();
  try {
    document.documentElement.lang = LANG === 'en' ? 'en' : 'ar';
    document.documentElement.dir = LANG === 'en' ? 'ltr' : 'rtl';
  } catch (e) {}
  const labels = {
    today: ['النهاردة', 'Today'], all: ['كله', 'All'], review: ['مراجعة', 'Review'],
    timetable: ['الجدول', 'Timetable'], stats: ['إحصائيات', 'Stats'], settings: ['إعدادات', 'Settings']
  };
  Object.keys(labels).forEach(function (k) {
    const b = document.querySelector('.tab[data-tab="' + k + '"] span');
    if (b) b.textContent = LANG === 'en' ? labels[k][1] : labels[k][0];
  });
}
function setLang(l) {
  LANG = (l === 'en') ? 'en' : 'ar';
  try { localStorage.setItem(LANG_KEY, LANG); } catch (e) {}
  applyLangToPage();
  /* v274: من غير render قبل الريلود — الريلود لوحده بيرسم كل حاجة باللغة الجديدة،
     والرندر اللي كان قبله كان بيخلي حركة الدخول تتلعب مرتين */
  try { sessionStorage.setItem('matloub.langReloadAt', String(Date.now())); } catch (e) {}
  try { setTimeout(function () { location.reload(); }, 40); } catch (e) {}
}
function u2del(name) {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has(name)) return;
    u.searchParams.delete(name);
    history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  } catch (e) {}
}
/* v509: استيراد درجات من لينك خاص (?g=…) — الأرقام بتتحفظ على الجهاز،
   ومش بتتكتب في أي ملف عام. اللينك بيتشال من العنوان بعد ما يتطبّق. */
function gradeImportDecode(raw) {
  const b = String(raw || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = b.length % 4 ? '='.repeat(4 - (b.length % 4)) : '';
  const bin = atob(b + pad);
  let json = bin;
  try { json = decodeURIComponent(escape(bin)); } catch (e) {}
  return JSON.parse(json);
}
function gradeImportApply(data) {
  const list = (data && (data.c || data.courses)) || [];
  if (!Array.isArray(list)) return 0;
  let n = 0;
  list.forEach(function (c) {
    const want = (c.m || c.match || []).map(normTitle).filter(Boolean);
    const reg = subjReg() || [];
    const e = reg.filter(function (x) {
      const keys = [normTitle(x.title)].concat((x.aliases || []).map(normTitle));
      return want.some(function (w) { return keys.some(function (k) { return k.indexOf(w) >= 0; }); });
    })[0];
    if (!e) return;
    const g = gradeOf(e.id);
    const w = c.w || c.weights;
    if (w) Object.keys(w).forEach(function (k) {
      /* v518: رقم الميدتيرم في الكشف (20) هو الدرجة الخام، ومساهمته في المجموع بتتقفل عند 12 */
      g.weights[k] = (k === 'mid') ? MID_CAP : (Number(w[k]) || 0);
    });
    const lb = c.l || c.labels;
    if (lb) { if (!g.labels) g.labels = {}; Object.keys(lb).forEach(function (k) { g.labels[k] = String(lb[k]); }); }
    const sh = c.s || c.sheets;
    if (sh) { g.sheets = { count: Number(sh.count) || 0, done: (sh.done || []).map(function (v) { return !!Number(v); }) }; }
    const qz = c.q || c.quizzes;
    if (Array.isArray(qz)) g.quizzes = qz.map(function (q, i) { return { id: q.id || ('q' + Date.now().toString(36) + i), title: String(q.title || 'كويز'), score: Number(q.score) || 0, max: Number(q.max) || 0 }; });
    const mk = c.k || c.marks;
    if (mk) Object.keys(mk).forEach(function (k) {
      const v = mk[k];
      const sc0 = Array.isArray(v) ? (Number(v[0]) || 0) : (Number(v && v.score) || 0);
      const mx0 = Array.isArray(v) ? (Number(v[1]) || 0) : (Number(v && v.max) || 0);
      g.marks[k] = { score: sc0, max: mx0, noMax: (mx0 <= 0 && sc0 > 0) };
    });
    if (c.quizMode || c.qm) g.quizMode = c.quizMode || c.qm;
    n++;
  });
  if (n) { try { saveStore(); } catch (eS) {} try { render(); } catch (eR) {} }
  return n;
}
/* v512: الاستيراد بقى محلي بالكامل — كود بيتلصق أو ملف بيتختار جوه التطبيق.
   مفيش أي بيانات شخصية في لينك، ومفيش حاجة بتتكتب في العنوان أو الهيستوري. */
/* v520: صندوق الوارد بيقبل بنود كمان، مش الدرجات بس — عشان الإضافة توصله من غير أي لينك. */
function inboxAddItems(text) {
  const raw = String(text || '').trim();
  if (!raw) return 0;
  let data = null;
  try { data = raw.charAt(0) === '{' ? JSON.parse(raw) : gradeImportDecode(raw); } catch (e) { return 0; }
  const list = (data && (data.items || data.i)) || [];
  if (!Array.isArray(list)) return 0;
  const okKind = ['exam', 'quiz', 'sheet', 'project', 'mid', 'final', 'submit', 'task'];
  let n = 0;
  list.forEach(function (o) {
    if (!o || !o.title) return;
    const id = String(o.id || ('in' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)));
    if (find(id)) return;
    const kd = okKind.indexOf(String(o.kind || 'task')) >= 0 ? String(o.kind) : 'task';
    state.items.push({
      id: id, title: String(o.title), course: String(o.course || ''), due: String(o.due || ''),
      end: String(o.end || ''), place: String(o.place || ''), note: String(o.note || ''),
      kind: kd, priority: Number(o.priority) || 0, done: false,
      src: 'assistant', srcAt: new Date().toISOString()
    });
    n++;
  });
  if (n) { try { persist(); } catch (eP) {} try { render(); } catch (eR) {} }
  return n;
}
function gradeImportRun(text) {
  const raw = String(text || '').trim();
  if (!raw) return -1;
  let data = null;
  try {
    data = raw.charAt(0) === '{' ? JSON.parse(raw) : gradeImportDecode(raw);
  } catch (e) { return -1; }
  let n = 0;
  try { n = gradeImportApply(data); } catch (e2) { return -1; }
  return n;
}
/* v515: صندوق الوارد — الأيجنت بيحط البيانات في صندوق المستخدم، والتطبيق بيقراه أول ما يفتح.
   الكتابة من ناحية الأيجنت بس، والقراءة لهوية صاحب الجهاز بس (قواعد Firestore). */
const FB_BASE = 'https://firestore.googleapis.com/v1/projects/mataloub/databases/(default)/documents/';
async function inboxSync() {
  try {
    if (!window.FBSync || !window.FBSync.tok) return 0;
    const t = await window.FBSync.tok();
    if (!t || !t.uid || !t.idToken) return 0;
    const h = { Authorization: 'Bearer ' + t.idToken, 'Content-Type': 'application/json' };
    /* سطر تعريفي: الـuid والنسخة بس — عشان الأيجنت يعرف يبعت لمين، من غير أي بيانات شخصية */
    try {
      await fetch(FB_BASE + 'agent-link/' + t.uid, {
        method: 'PATCH', headers: h,
        body: JSON.stringify({ fields: { at: { integerValue: String(Date.now()) }, build: { stringValue: String(BUILD || '') } } })
      });
    } catch (eL) {}
    const r = await fetch(FB_BASE + 'users/' + t.uid + '/inbox', { headers: h });
    if (!r.ok) return 0;
    const j = await r.json().catch(function () { return {}; });
    const docs = j.documents || [];
    let n = 0;
    const said = [];
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      const id = String(d.name || '').split('/').pop();
      const f = d.fields || {};
      const kind = f.kind ? f.kind.stringValue : '';
      const payload = f.payload ? f.payload.stringValue : '';
      if (kind === 'grades' && payload) { try { if (gradeImportRun(payload) > 0) { n++; said.push('الدرجات وصلت'); } } catch (eG) {} }
      if (kind === 'items' && payload) { try { const ni = inboxAddItems(payload); if (ni > 0) { n++; said.push(ni === 1 ? 'وصلت حاجة جديدة' : ('وصلوا ' + ni + ' حاجات جديدة')); } } catch (eI) {} }
      try { await fetch(FB_BASE + 'users/' + t.uid + '/inbox/' + id, { method: 'DELETE', headers: h }); } catch (eD) {}
    }
    if (n) { try { render(); } catch (eR) {} snack(said.join(' · ') || 'وصل جديد', null); }
    return n;
  } catch (e) { return 0; }
}
function gradeImportWire() {
  const box = document.getElementById('giPaste');
  const file = document.getElementById('giFile');
  if (file && !file.__wired) {
    file.__wired = 1;
    file.addEventListener('change', function () {
      const f = file.files && file.files[0];
      if (!f) return;
      const nm = document.getElementById('giFname');
      if (nm) nm.textContent = f.name;
      const r = new FileReader();
      r.onload = function () { if (box) box.value = String(r.result || ''); };
      r.readAsText(f);
    });
  }
}
function applyUrlParams() {
  try {
    const p = new URLSearchParams(location.search);
    const t = p.get('theme');
    if (t === 'light' || t === 'dark' || t === 'system') prefs.theme = t;
    const f = p.get('fs');
    if (f === 'sm' || f === 'md' || f === 'lg') prefs.fs = f;
    const lg = p.get('lang');
    if (lg === 'en' || lg === 'ar') {
      LANG = lg;
      /* الرابط يحدد اللغة مرة واحدة وبتتخزن — بعد كده اختياره من الإعدادات هو اللي يمشي */
      try { localStorage.setItem(LANG_KEY, LANG); } catch (e) {}
      u2del('lang');
    }
    const tab = p.get('tab');
    if (['today', 'all', 'review', 'timetable', 'stats', 'settings'].indexOf(tab) >= 0) ui.tab = tab;
    if (p.get('noanim') === '1') document.documentElement.classList.add('noanim');
  } catch (e) {}
}

async function boot() {
  /* v333: config.json مابيعطّلش فتح التطبيق — بيروح في الخلفية وبيحط الإعداد لما يوصل */
  cfgPromise = fetch('./config.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { if (j && typeof j === 'object') window.__cfg = j; return window.__cfg || null; })
    .catch(function () { return null; });
  try { seedLocalExams(); } catch (eSE) {}
  try { const bB = document.getElementById('buildBadge'); if (bB) bB.textContent = BUILD; } catch (eB) {}
  stripBust();
  loadPrefsFast();
  applyUrlParams();
  applyPrefs();
  try { if (faceMuteOn()) faceWatchStart(); } catch (eFM) {}
  applyLangToPage();
  try { db = await openDB(); } catch (e) { db = null; }
  if (!db) { try { db = await openDB(); } catch (e) { db = null; } }
  /* v289: داتابيز قديمة أو بايظة ممكن تفتح من غير ما يكون فيها ستور الملفات،
     وده كان بيخلي كل ملف يتنزّل ومش بيفتح ولا بيقول حاجة. بنصلّحها من غير ما نمسح أي بيانات. */
  try { db = await repairDbStores(db); } catch (e) {}
  let saved = null;
  try { saved = await idbGet(DB_KEY); } catch (e) {}
  if (!saved) saved = legacyStore();
  store = normalizeStore(saved);
  if (store && store.prefs) Object.assign(prefs, store.prefs);
  /* v457: بعد ما الحالة تتحمّل بنكتب صورة يوم النهاردة (الأيام اللي فاتت مش بتتلمس) */
  setTimeout(function () { try { daySnapTick(); } catch (eDS) {} }, 1200);
  /* v540: محاولة تجديد توكن درايف بهدوء بعد ما التطبيق يقوم */
  setTimeout(function () { try { driveAutoRenew(); } catch (eDR0) {} }, 4000);
  /* v544: لو التوكن شغال دلوقتي ومفيش جلسة محفوظة، بناخد الجلسة على طول —
     عشان الدخول يبقى مرة واحدة على الجهاز ومش يطلب تاني بعد ما التوكن يخلص. */
  setTimeout(function () {
    try {
      if (!driveTokenLive()) return;
      if (window.FBSync && FBSync.googleSaved && FBSync.googleSaved()) return;
      if (window.FBSync && FBSync.tok) { Promise.resolve(FBSync.tok()).catch(function () {}); }
    } catch (eCap) {}
  }, 2500);
  applyUrlParams();
  applyPrefs();
  try { if (faceMuteOn()) faceWatchStart(); } catch (eFM2) {}
  try {
    const s = await idbGet(DB_SAFETY);
    if (s && s.savedAt) safetyInfo = { savedAt: s.savedAt };
  } catch (e) {}
  if (!store) store = emptyStore();
  /* v530: الجدول المحفوظ على الجهاز يظهر فورًا قبل أي شبكة */
  try { ttCacheApply(); } catch (eTT0) {}
  if (store && store.base.length) state.items = mergeItems(store.base);
  try { trashPurge(); } catch (eTP) {}
  try { localStorage.removeItem(NAV_KEY); } catch (e) {}
  const navRaw = navStoreGet(NAV_KEY);
  const hasNav = !!navRaw;
  /* لو كان واقف على شاشة معينة، منرسمش الرئيسية الأول عشان ما تلمعش في وشه. */
  if (!hasNav) render();
  /* v333: الشاشة بتظهر من المخزون المحلي فورًا — الشبكة بتيجي بعدها */
  try { document.documentElement.classList.remove('is-booting'); } catch (e) {}
  /* v531: مسار التنبيه بيتقرأ بدري عشان الشاشة تفتح على الحاجة الصح */
  try { routeBoot(); } catch (eRT0) {}
  try { applySwActions(); } catch (eSW2) {}
  netBootGuess();
  loadTasks().then(function () {
    try { subjRegBuild(); } catch (eSR) {}
    loadReview().then(function () {
      try { subjMergePass(); } catch (eMR) {}
      try { subjCleanupPass(); } catch (eCR) {}
      try { creditsSeedPass(); } catch (eCS) {}
      try { gradeSeedPass(); } catch (eGS) {}
      try { inboxSync(); } catch (eIB) {}
      /* v527: إعادة محاولة قراءة نسخته الخاصة بعد ما الهوية تبقى جاهزة */
      setTimeout(function () {
        try {
          if (!(state.items || []).length) {
            loadTasks().then(function () { try { render(); } catch (e) {} }).catch(function () {});
          }
          if (!((reviewState().subjects || []).length)) {
            loadReview().then(function () { try { render(); } catch (e) {} }).catch(function () {});
          }
        } catch (eR) {}
      }, 4000);
      /* v521: الجدول من القناة الخاصة، وبعدها رفع نسخة من اللي على الجهاز */
      try { loadPrivateExtras(); } catch (ePE) {}
      /* v530: إعادة محاولة للجدول والمواد والدرجات بعد ما الهوية تجهز */
      setTimeout(function () { try { loadPrivateExtras(); } catch (e1) {} }, 4500);
      setTimeout(function () {
        try {
          if (!TT_GRID || !Object.keys(TT_GRID || {}).length) { loadTimetablePrivate(); }
          if (!store || !store.grades || !Object.keys(store.grades || {}).length) { loadGradesPrivate().then(function () { try { render(); } catch (e) {} }); }
        } catch (e2) {}
      }, 12000);
      setTimeout(function () { try { privatePushAll(); } catch (ePP) {} }, 4000);
      try { routeBoot(); } catch (eRT) {}
      reconcileSessions(); startTicker();
      if (hasNav) restoreNavWhenReady(navRaw, 0);
      else render();
      try { document.documentElement.classList.remove('is-booting'); } catch (e) {}
      /* v333: درايف في الخلفية بعد ما الشاشة اترسمت — مابيعطّلش حاجة */
      if (driveTokenLive()) {
        psLoadOnBoot().then(function (ok) { if (ok) { try { render(); } catch (e) {} } }).catch(function () {});
      }
      checkUpdate(false).then(function (av) { if (av) maybeAutoUpdate(); });
    });
  });
  setTimeout(function () {
    try { document.documentElement.classList.remove('is-booting'); } catch (e) {}
    try { if (el.view && !el.view.innerHTML.length) render(); } catch (e) {}
  }, 900);
  try { sessionStorage.removeItem('swAuto'); } catch (e) {}
  setTimeout(function () { checkReminders(false); }, 2500);
}

/* v247: فحص النسخة على حدة، مش جوه try واحدة مع باقي الشغل — لو أي حاجة وقعت هناك
   كان الفحص نفسه بيتبلع ومابيحصلش */
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible') return;
  autoUpdTick();
  /* v516: الصندوق بيتفحص كمان لما يرجع للتطبيق، مش بس عند الفتح — عشان اللي يتبعت يوصله بسرعة */
  try {
    const now = Date.now();
    if (!window.__inboxAt || now - window.__inboxAt > 120000) { window.__inboxAt = now; inboxSync(); }
  } catch (eIB2) {}
});
window.addEventListener('focus', function () { autoUpdTick(); });
window.addEventListener('pageshow', function () { setTimeout(autoUpdTick, 1500); });
setTimeout(function () {
  autoUpdTick();
  setInterval(autoUpdTick, 60000);
}, 20000);
/* أول ما الشيت أو المودال يتقفل، ولو كان في تحديث مستني، نكمّل */
try {
  const watchClose = function () {
    if (!autoUpdPending) return;
    setTimeout(function () { if (!autoUpdBusy()) autoUpdTick(true); }, 800);
  };
  ['.sheet-wrap', '.modal-wrap'].forEach(function (sel) {
    const n = document.querySelector(sel);
    if (!n) return;
    new MutationObserver(watchClose).observe(n, { attributes: true, attributeFilter: ['hidden'] });
  });
} catch (e) {}

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') {
    try { reviewState().subjects.forEach(sessionBeat); } catch (e) {}
    return;
  }
  try {
    if (reconcileSessions()) {
      render();
      if (ui.sheet === 'subject') renderReviewSheet();
    }
    startTicker();
    if (Date.now() - updState().checkedAt > 60000) checkUpdate(false).then(function (av) { if (av) maybeAutoUpdate(); });
  } catch (e) {}
});
window.addEventListener('pagehide', function () {
  try { reviewState().subjects.forEach(sessionBeat); } catch (e) {}
});

/* ---------- منتقي التاريخ والوقت بتاعنا (بدل منتقي المتصفح) ---------- */
const PICK_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const PICK_DOW = ['أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة', 'سبت'];
const PICK_MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PICK_DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
let pickState = null;

function pickFromIso(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  if (!m) return null;
  return { y: +m[1], m: +m[2] - 1, d: +m[3] };
}

function openPicker(inp) {
  const kind = inp && inp.type === 'time' ? 'time' : 'date';
  const st = { inp: inp, kind: kind };
  if (kind === 'date') {
    const p = pickFromIso(inp.value);
    const now = new Date();
    st.y = p ? p.y : now.getFullYear();
    st.m = p ? p.m : now.getMonth();
    st.d = p ? p.d : now.getDate();
  } else {
    const parts = String(inp.value || '09:00').split(':');
    let h = parseInt(parts[0], 10);
    if (isNaN(h)) h = 9;
    let mi = parseInt(parts[1], 10);
    if (isNaN(mi)) mi = 0;
    st.h24 = Math.max(0, Math.min(23, h));
    st.mi = Math.max(0, Math.min(55, Math.round(mi / 5) * 5));
    st.h12 = st.h24 % 12 || 12;
    st.ap = st.h24 < 12 ? 'ص' : 'م';
  }
  pickState = st;
  renderPicker();
  const w = document.getElementById('pickWrap');
  if (w) w.hidden = false;
}

function closePicker() {
  const w = document.getElementById('pickWrap');
  if (w) w.hidden = true;
  pickState = null;
}

function renderPicker() {
  const card = document.getElementById('pickCard');
  const st = pickState;
  if (!card || !st) return;
  let html = '';
  if (st.kind === 'date') {
    const first = new Date(st.y, st.m, 1);
    const startDow = first.getDay();
    const daysInMonth = new Date(st.y, st.m + 1, 0).getDate();
    const prevDays = new Date(st.y, st.m, 0).getDate();
    const today = new Date();
    html += '<div class="pick-head"><button type="button" class="pick-nav" data-act="pick-prev" aria-label="الشهر اللي فات">‹</button>'
      + '<div class="pick-title">' + (LANG === 'en' ? PICK_MONTHS_EN : PICK_MONTHS)[st.m] + ' ' + st.y + '</div>'
      + '<button type="button" class="pick-nav" data-act="pick-next" aria-label="الشهر الجاي">›</button></div>';
    html += '<div class="pick-dow">' + (LANG === 'en' ? PICK_DOW_EN : PICK_DOW).map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>';
    html += '<div class="pick-grid">';
    for (let i = 0; i < startDow; i++) {
      const dd = prevDays - startDow + i + 1;
      html += '<button type="button" class="pick-day is-out" data-act="pick-day" data-day="' + dd + '" data-shift="-1">' + dd + '</button>';
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isOn = d === st.d;
      const isToday = today.getFullYear() === st.y && today.getMonth() === st.m && today.getDate() === d;
      html += '<button type="button" class="pick-day' + (isOn ? ' is-on' : '') + (isToday ? ' is-today' : '') + '" data-act="pick-day" data-day="' + d + '">' + d + '</button>';
    }
    const used = startDow + daysInMonth;
    const rest = (7 - (used % 7)) % 7;
    for (let i = 1; i <= rest; i++) html += '<button type="button" class="pick-day is-out" data-act="pick-day" data-day="' + i + '" data-shift="1">' + i + '</button>';
    html += '</div>';
  } else {
    /* v222: منتقي وقت بعجلات — أرقام كبيرة، سنتر، تأكيد وإلغاء واضحين */
    html += '<div class="pick-head"><div class="pick-title">' + T('اختيار الوقت', 'Pick time') + '</div></div>';
    html += '<div class="pick-big" id="pickBig">' + pickBigLabel(st) + '</div>';
    html += '<div class="pick-wheels">';
    html += '<div class="pick-wcol"><div class="pick-wlab">' + T('الساعة', 'Hour') + '</div><div class="pick-wheel" id="pickH"><div class="pick-pad"></div>';
    for (let h = 1; h <= 12; h++) html += '<button type="button" class="pick-cell' + (h === st.h12 ? ' is-on' : '') + '" data-act="pick-h" data-h="' + h + '">' + h + '</button>';
    html += '<div class="pick-pad"></div></div></div>';
    html += '<div class="pick-wcol"><div class="pick-wlab">' + T('الدقيقة', 'Minute') + '</div><div class="pick-wheel" id="pickM"><div class="pick-pad"></div>';
    for (let m = 0; m < 60; m += 5) html += '<button type="button" class="pick-cell' + (m === st.mi ? ' is-on' : '') + '" data-act="pick-mi" data-mi="' + m + '">' + pad(m) + '</button>';
    html += '<div class="pick-pad"></div></div></div>';
    html += '</div>';
    html += '<div class="pick-ap"><button type="button" class="' + (st.ap === 'ص' ? 'is-on' : '') + '" data-act="pick-ap" data-ap="ص">' + T('ص', 'AM') + '</button>'
      + '<button type="button" class="' + (st.ap === 'م' ? 'is-on' : '') + '" data-act="pick-ap" data-ap="م">' + T('م', 'PM') + '</button></div>';
  }
  html += '<div class="pick-actions">'
    + (st.kind === 'date' ? '<button type="button" class="btn ghost" data-act="pick-today">' + T('النهاردة', 'Today') + '</button>' : '')
    + '<button type="button" class="btn ghost" data-act="pick-none">' + (st.kind === 'date' ? 'بدون تاريخ' : 'بدون وقت') + '</button>'
    + '<button type="button" class="btn primary" data-act="pick-ok">' + T('تم', 'Done') + '</button>'
    + '<button type="button" class="btn ghost" data-act="pick-cancel">' + T('إلغاء', 'Cancel') + '</button></div>';
  card.innerHTML = html;
  if (st.kind === 'time') pickWheelInit();
}

function pickBigLabel(st) {
  return st.h12 + ':' + String(st.mi).padStart(2, '0') + ' ' + (st.ap === 'ص' ? T('ص', 'AM') : T('م', 'PM'));
}
function pickSyncBig() {
  const b = document.getElementById('pickBig');
  if (b && pickState && pickState.kind === 'time') b.textContent = pickBigLabel(pickState);
}
function pickWheelInit() {
  const st = pickState;
  if (!st || st.kind !== 'time') return;
  const H = 46;
  const wh = document.getElementById('pickH');
  const wm = document.getElementById('pickM');
  if (!wh || !wm) return;
  /* السنترة لازم تحصل بعد ما المتصفح يحسب الأبعاد، مش في نفس اللحظة */
  const center = function () {
    try { wh.scrollTop = (st.h12 - 1) * H; } catch (e) {}
    try { wm.scrollTop = Math.round(st.mi / 5) * H; } catch (e) {}
  };
  center();
  requestAnimationFrame(function () { center(); setTimeout(center, 60); });
  const wire = function (w, kind) {
    let t = null;
    const settle = function () {
      const cells = w.querySelectorAll('.pick-cell');
      if (!cells.length) return;
      const i = Math.max(0, Math.min(cells.length - 1, Math.round(w.scrollTop / H)));
      if (kind === 'h') st.h12 = i + 1;
      else st.mi = i * 5;
      for (let k = 0; k < cells.length; k++) cells[k].classList.toggle('is-on', k === i);
      pickSyncBig();
    };
    w.addEventListener('scroll', function () { clearTimeout(t); t = setTimeout(settle, 90); }, { passive: true });
  };
  wire(wh, 'h');
  wire(wm, 'm');
}

function commitPicker() {
  const st = pickState;
  if (!st) return;
  const inp = st.inp;
  if (st.kind === 'date') inp.value = st.y + '-' + pad(st.m + 1) + '-' + pad(st.d);
  else {
    const h = st.ap === 'ص' ? (st.h12 % 12) : (st.h12 % 12 + 12);
    inp.value = pad(h) + ':' + pad(st.mi);
    /* لو الوقت اتحدد من غير تاريخ، التاريخ بياخد النهاردة بدل ما الوقت يضيع */
    try {
      const dInp = document.getElementById('f-date');
      if (dInp && !dInp.value) {
        const n0 = new Date();
        dInp.value = n0.getFullYear() + '-' + pad(n0.getMonth() + 1) + '-' + pad(n0.getDate());
        dInp.dispatchEvent(new Event('input', { bubbles: true }));
        dInp.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } catch (e) {}
  }
  closePicker();
  try {
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (e) {}
}

/* ================= v536: الضغطة المطوّلة على دايرة الشيك تشيل التعليم =================
   دوسة قصيرة = علّم خلص، ضغطة مطوّلة (520ms) = رجّعها. نفس الزرار، إيماءتين. */
let checkLongFired = 0;
let checkPressTimer = null;
/* v541: أول لمسة على الشاشة بتفتح الباب لتجديد توكن درايف بهدوء (مش قبلها) */
document.addEventListener('pointerdown', function () { userTouched = true; }, { passive: true, capture: true });

(function installLongPressUndone() {
  const stop = function () { if (checkPressTimer) { clearTimeout(checkPressTimer); checkPressTimer = null; } };
  document.addEventListener('pointerdown', function (e) {
    const b = e.target && e.target.closest ? e.target.closest('.check[data-act="check"]') : null;
    if (!b) return;
    const id = b.getAttribute('data-id');
    stop();
    checkPressTimer = setTimeout(function () {
      checkPressTimer = null;
      checkLongFired = Date.now();
      try { if (navigator.vibrate) navigator.vibrate(22); } catch (eV) {}
      const it = find(id);
      if (it && it.done) setDone(id, false, false);
      else snack('دي مش متعلمة أصلاً — دوسة قصيرة تعلّمها خلص');
    }, 520);
  }, { passive: true });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    document.addEventListener(ev, stop, { passive: true });
  });
  document.addEventListener('scroll', stop, { passive: true, capture: true });
  document.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.closest && e.target.closest('.check')) e.preventDefault();
  });
})();

document.addEventListener('click', function (e) {
  const inp = e.target && e.target.closest ? e.target.closest('input[type="date"],input[type="time"]') : null;
  if (!inp || inp.disabled) return;
  e.preventDefault();
  e.stopPropagation();
  openPicker(inp);
}, true);

/* سحب الشيت أو النافذة لتحت يقفلها. لو جوه في تمرير، السحب بيمسك بس لما تكون في الأول،
   عشان الإصبع ما يتخانقش مع التمرير جوه الشيت. */
(function installDragDismiss() {
  let card = null, scroller = null, startY = 0, dy = 0, t0 = 0, dragging = false, mouseOn = false;

  function pick(target) {
    if (!target || !target.closest) return null;
    const mw = el.modalWrap, sw = el.sheetWrap;
    let c = null;
    if (mw && !mw.hidden) c = target.closest('.modal');
    if (!c && sw && !sw.hidden) c = target.closest('.sheet');
    return c;
  }

  function backdropOf(c) {
    const p = c && c.parentNode;
    return p ? p.querySelector('.sheet-backdrop, .modal-backdrop') : null;
  }

  function begin(target, y) {
    const c = pick(target);
    if (!c) return false;
    card = c;
    scroller = c.classList.contains('sheet') ? c : c.querySelector('.modal-body');
    startY = y; dy = 0; t0 = Date.now(); dragging = true;
    card.style.transition = 'none';
    return true;
  }

  function move(y) {
    if (!dragging || !card) return false;
    dy = y - startY;
    if (dy <= 0) { card.style.transform = ''; return false; }
    if (scroller && scroller.scrollTop > 0) {
      card.style.transform = '';
      dragging = false; card = null; scroller = null;
      return false;
    }
    /* فوق السقف: مقاومة بسيطة بدل ما الشيت يطلع لفوق */
    const shift = dy < 0 ? Math.max(-26, dy * 0.25) : dy;
    card.style.transform = 'translateY(' + shift + 'px)';
    const bd = backdropOf(card);
    if (bd) bd.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / 320));
    return dy > 0;
  }

  function end(e) {
    if (!dragging || !card) { dragging = false; card = null; return; }
    const c = card, bd = backdropOf(c);
    const ms = Math.max(1, Date.now() - t0);
    const vel = dy / ms;
    const shut = dy > 110 || (vel > 0.55 && dy > 34);
    const isSheet = c.classList.contains('sheet');
    /* v169: أي سحب حقيقي بيمنع الدوسة اللي المتصفح بيبعتها بعد ما الصباع يتشال،
       وهي اللي كانت بتفتح الشيت تاني بعد ما يتقفل */
    if (Math.abs(dy) > 6) {
      try { if (e && e.cancelable) e.preventDefault(); } catch (er) {}
      window.__dragGuardUntil = Date.now() + 500;
    }
    dragging = false; card = null; scroller = null;
    if (shut) {
      /* بنقفل الحالة فورًا، والحركة بقت على العنصر نفسه: مفيش إعادة رسم تقدر تفتحه تاني */
      c.style.transition = 'none';
      c.style.transform = 'translateY(110%)';
      if (bd) bd.style.opacity = '0';
      try { if (isSheet) closeSheet(); else closeModal(); } catch (er) {}
      setTimeout(function () {
        c.style.transition = ''; c.style.transform = '';
        if (bd) bd.style.opacity = '';
      }, 230);
    } else {
      c.style.transition = 'transform .24s cubic-bezier(.2,1.25,.35,1)';
      c.style.transform = '';
      if (bd) bd.style.opacity = '';
      setTimeout(function () { c.style.transition = ''; }, 200);
    }
    dy = 0;
  }

  document.addEventListener('touchstart', function (e) {
    if (!e.touches || e.touches.length !== 1) return;
    begin(e.target, e.touches[0].clientY);
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    if (!dragging || !card || !e.touches || !e.touches.length) return;
    if (move(e.touches[0].clientY) && e.cancelable) e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);

  // نفس الحركة بالماوس، من المقبض أو راس النافذة بس، عشان ما يتخانقش مع تحديد النص
  document.addEventListener('mousedown', function (e) {
    if (e.button !== 0 || !e.target || !e.target.closest) return;
    if (!e.target.closest('.sheet-grab, .modal-head')) return;
    mouseOn = begin(e.target, e.clientY);
  });
  document.addEventListener('mousemove', function (e) { if (mouseOn) move(e.clientY); });
  document.addEventListener('mouseup', function () { if (mouseOn) { mouseOn = false; end(); } });
})();

/* ===== صورة جاية من تطبيق تاني (مشاركة أندرويد) =====
   التطبيق بيبعت الصورة على أجزاء، وهنا بنجمعها ونفتح نافذة نختار منها المادة والفصل والملاحظة. */
let mtShareQ = [];
let mtShareBuf = {};
function mtShareCount() { return mtShareQ.length; }
function mtShareThumbs() {
  return mtShareQ.map(function (f) { return '<img src="' + f.url + '" alt="">'; }).join('');
}
function mtShareBlobs() { return mtShareQ.map(function (f) { return f.blob; }); }
function mtShareClear() {
  mtShareQ.forEach(function (f) { try { URL.revokeObjectURL(f.url); } catch (e) {} });
  mtShareQ = [];
}
window.mtShareFile = function (id, name, mime) {
  mtShareBuf[id] = { name: name || 'صورة', mime: mime || 'image/jpeg', parts: [] };
};
window.mtShareChunk = function (id, b64) {
  const b = mtShareBuf[id];
  if (b && b64) b.parts.push(b64);
};
window.mtShareDone = function (id) {
  const b = mtShareBuf[id];
  if (!b) return;
  delete mtShareBuf[id];
  try {
    const bytes = b64ToBytes(b.parts.join(''));
    const blob = new Blob([bytes], { type: b.mime || 'image/jpeg' });
    mtShareQ.push({ name: b.name, mime: b.mime, blob: blob, url: URL.createObjectURL(blob) });
    if (ui.modal && ui.modal.kind === 'share-in') renderModal();
    else if (mtShareQ.length === 1) openModal({ kind: 'share-in' });
  } catch (e) {}
};

document.addEventListener('change', function (e) {
  const t = e.target;
  if (!t || !t.id || !ui.modal || ui.modal.kind !== 'share-in') return;
  if (t.id === 'shSubject') { ui.modal.sid = t.value; ui.modal.tid = ''; renderModal(); }
  else if (t.id === 'shTopic') { ui.modal.tid = t.value; renderModal(); }
});

/* ===== تعديل صورة داخل الملاحظة: تظليل ونص، وحفظ في الملاحظة أو المعرض ===== */
/* v550: تاريخ المحرر — لقطة قبل كل تعديل، عشان «تراجع» و«رجّع» يشتغلوا بجد */
function ieSnap() {
  if (!ieState) return;
  ieState.uStack = ieState.uStack || [];
  ieState.uStack.push({ s: (ieState.strokes || []).map(function (x) { return Object.assign({}, x); }),
                        t: (ieState.texts || []).map(function (x) { return Object.assign({}, x); }) });
  if (ieState.uStack.length > 40) ieState.uStack.shift();
  ieState.rStack = [];
}
function ieUndo() {
  if (!ieState || !(ieState.uStack || []).length) { snack('مفيش حاجة أترجع', null); return; }
  ieState.rStack = ieState.rStack || [];
  ieState.rStack.push({ s: (ieState.strokes || []).map(function (x) { return Object.assign({}, x); }),
                        t: (ieState.texts || []).map(function (x) { return Object.assign({}, x); }) });
  const prev = ieState.uStack.pop();
  ieState.strokes = prev.s;
  ieState.texts = prev.t;
  iePaint();
}
function ieRedo() {
  if (!ieState || !(ieState.rStack || []).length) { snack('مفيش حاجة ترجع تاني', null); return; }
  ieState.uStack = ieState.uStack || [];
  ieState.uStack.push({ s: (ieState.strokes || []).map(function (x) { return Object.assign({}, x); }),
                        t: (ieState.texts || []).map(function (x) { return Object.assign({}, x); }) });
  const nx = ieState.rStack.pop();
  ieState.strokes = nx.s;
  ieState.texts = nx.t;
  iePaint();
}
let ieState = null;   /* { key, img, scale, strokes: [], texts: [] } */
let ieTextDraft = '';  /* النص اللي بيتكتب في المحرر — بيفضل موجود لو غيّر الأداة */
let lastNoteCtx = null;   /* آخر ملاحظة اتفتحت — عشان نرجع لها بعد تعديل صورتها */
let ieTool = 'mark';

/* v550: أدوات المحرر بقت أيقونات — مفيش زرار بنص */
const IE_ICONS = {
  draw: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 10-10-3-3L5 16z"></path><path d="M14 6l3 3"></path></svg>',
  mark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l9-9 3 3-9 9H4z"></path><path d="M14 5l5 5"></path><path d="M3 21h18"></path></svg>',
  text: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14"></path><path d="M12 6v13"></path></svg>',
  erase: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17h13"></path><path d="M4 13l6-6 7 7-5 5H8z"></path></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L4 12l5 5"></path><path d="M4 12h9a6 6 0 0 1 0 12"></path></svg>',
  redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 7l5 5-5 5"></path><path d="M20 12h-9a6 6 0 0 0 0 12"></path></svg>'
};
function ieToolsHtml() {
  const b = function (act, ic, on, lbl) {
    return '<button type="button" class="ie-ic' + (on ? ' is-on' : '') + '" data-act="' + act + '" aria-label="' + lbl + '" title="' + lbl + '">' + ic + '</button>';
  };
  return '<div class="ie-tools">'
    + b('ie-tool-draw', IE_ICONS.draw, ieTool === 'draw', 'رسم')
    + b('ie-tool-mark', IE_ICONS.mark, ieTool === 'mark', 'تظليل')
    + b('ie-tool-text', IE_ICONS.text, ieTool === 'text', 'نص')
    + b('ie-tool-erase', IE_ICONS.erase, ieTool === 'erase', 'ممحاة')
    + b('ie-undo', IE_ICONS.undo, false, 'تراجع')
    + b('ie-redo', IE_ICONS.redo, false, 'رجّع')
    + '</div>';
}
function ieBodyHtml() {
  return '<div class="ie-wrap"><canvas id="ieCanvas"></canvas></div>'
    + ieToolsHtml()
    + '<input class="m-input" id="ieText" type="text" placeholder="اكتب النص، وبعدين دوس على الصورة في المكان اللي عايزه" autocomplete="off">'
    + '<div class="m-sub">دوس على الصورة تحط النص في المكان اللي تختاره — أو استعمل الزرار اللي تحت تحطه في الوسط.</div>'
    + '<div class="ie-actions">'
    + '<button type="button" class="btn ghost" data-act="ie-add-text">وسط الصورة</button>'
    + '<button type="button" class="btn primary" data-act="ie-save-note">' + (ieState && typeof ieState.draftIdx === 'number' ? 'احفظ في اللقطة' : 'احفظ في الملاحظة') + '</button>'
    + '<button type="button" class="btn ghost" data-act="ie-save-gallery">المعرض</button>'
    + '<button type="button" class="btn ghost" data-act="ie-share">شارك</button>'
    + '</div>';
}

function imgOrigKey(key) { return String(key || '') + '~orig'; }
function imgOrigHas(key) { return !!key && !!imgOrigCache[key]; }
let imgOrigCache = {};
function ieOpen(key) {
  if (!key) return;
  fileGet(key).then(function (b) {
    if (!b) { snack('الصورة مش موجودة على الجهاز', null); return; }
    /* v550: بنحفظ نسخة من غير رسم — عشان يقدر يشوف الصورة النضيفة ويشاركها */
    try {
      fileGet(imgOrigKey(key)).then(function (o) {
        if (!o) { filePut(imgOrigKey(key), b).catch(function () {}); }
        imgOrigCache[key] = 1;
      }).catch(function () { imgOrigCache[key] = 1; });
    } catch (eO) {}
    ieOpenBlob(b, { key: key });
  });
}
function ieOpenBlob(blob, opts) {
  if (!blob) { snack('الصورة مش موجودة', null); return; }
  const o = opts || {};
  const u = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = function () {
    const maxW = Math.min(360, (window.innerWidth || 360) - 60);
    const scale = Math.min(1, maxW / (img.naturalWidth || 1));
    ieState = { key: o.key || null, draftIdx: (typeof o.draftIdx === 'number' ? o.draftIdx : null), img: img, scale: scale, strokes: [], texts: [], hist: [] };
    ieTextDraft = '';
    ieTool = 'draw';
    const ov = document.getElementById('imgLight');
    if (ov) ov.classList.remove('is-on');
    openModal({ kind: 'img-edit', key: o.key || '' });
  };
  img.onerror = function () { snack('مقدرتش أفتح الصورة', null); };
  img.src = u;
}
function iePaint() {
  const cv = document.getElementById('ieCanvas');
  if (!cv || !ieState) return;
  const img = ieState.img, sc = ieState.scale;
  cv.width = Math.max(1, Math.round(img.naturalWidth * sc));
  cv.height = Math.max(1, Math.round(img.naturalHeight * sc));
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ieState.strokes.forEach(function (st) {
    const hl0 = st.k === 'hl';
    ctx.globalAlpha = hl0 ? 0.35 : 1;
    ctx.strokeStyle = st.color || (hl0 ? '#f5c542' : '#e11d48');
    ctx.lineWidth = st.w || 14;
    ctx.beginPath();
    st.pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
    ctx.stroke();
    ctx.globalAlpha = 1;
  });
  ieState.texts.forEach(function (t) {
    ctx.font = 'bold ' + Math.round(16 * Math.max(0.7, sc)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b91c1c';
    ctx.fillText(t.s, t.x, t.y);
  });
  if (!cv.dataset.wired) {
    cv.dataset.wired = '1';
    let drawing = null, erasing = false;
    const pos = function (e) {
      const r = cv.getBoundingClientRect();
      return [Math.round((e.clientX - r.left) * (cv.width / r.width)), Math.round((e.clientY - r.top) * (cv.height / r.height))];
    };
    const ieEraseAt = function (p) {
      const R = Math.max(18, 22 * (ieState.scale || 1));
      const keepS = ieState.strokes.filter(function (st) {
        if (!st.pts || !st.pts.length) return true;
        if (st.pts.length === 1) return Math.hypot(st.pts[0][0] - p[0], st.pts[0][1] - p[1]) >= R;
        for (let i = 1; i < st.pts.length; i++) {
          if (segDist(p[0], p[1], st.pts[i - 1][0], st.pts[i - 1][1], st.pts[i][0], st.pts[i][1]) < R) return false;
        }
        return true;
      });
      const keepT = ieState.texts.filter(function (t) { return Math.hypot(t.x - p[0], t.y - p[1]) >= R * 2.2; });
      if (keepS.length !== ieState.strokes.length || keepT.length !== ieState.texts.length) {
        ieState.strokes = keepS;
        ieState.texts = keepT;
        iePaint();
      }
    };
    cv.addEventListener('pointerdown', function (e) {
      if (!ieState) return;
      const tiA = document.getElementById('ieText');
      const txtA = tiA ? String(tiA.value || '').trim() : '';
      if (txtA) {
        /* النص بيتحط في المكان اللي بيدوس عليه، بأي أداة كانت مفتوحة */
        e.preventDefault();
        const pA = pos(e);
        const ntA = { s: txtA, x: pA[0], y: pA[1] };
        ieState.texts.push(ntA);
        (ieState.hist = ieState.hist || []).push({ k: 't', ref: ntA });
        if (tiA) tiA.value = '';
        ieTextDraft = '';
        cv.classList.remove('ie-tap-text');
        iePaint();
        return;
      }
      if (ieTool === 'text') {
        e.preventDefault();
        snack('اكتب النص الأول في الخانة', null);
        return;
      }
      if (ieTool === 'erase') { ieSnap(); erasing = true; ieEraseAt(pos(e)); return; }
      if (ieTool !== 'mark' && ieTool !== 'draw') return;
      e.preventDefault();
      ieSnap();
      const hl = ieTool === 'mark';
      drawing = {
        k: hl ? 'hl' : 'pen',
        color: hl ? '#f5c542' : '#e11d48',
        w: Math.max(hl ? 10 : 3, Math.round((hl ? 14 : 4) * ieState.scale * 2)),
        pts: [pos(e)]
      };
      ieState.strokes.push(drawing);
      (ieState.hist = ieState.hist || []).push({ k: 's', ref: drawing });
      iePaint();
    });
    cv.addEventListener('pointermove', function (e) {
      if (erasing) { e.preventDefault(); ieEraseAt(pos(e)); return; }
      if (!drawing) return;
      e.preventDefault();
      drawing.pts.push(pos(e));
      iePaint();
    });
    const stop = function () { drawing = null; erasing = false; };
    cv.addEventListener('pointerup', stop);
    cv.addEventListener('pointercancel', stop);
    /* خانة النص: بتفضل زي ما هي لما يغيّر الأداة، والمؤشر بيتحول لعلامة تحط نص */
    const tiW = document.getElementById('ieText');
    if (tiW && !tiW.dataset.wired) {
      tiW.dataset.wired = '1';
      tiW.value = ieTextDraft || '';
      const syncTxt = function () {
        ieTextDraft = String(tiW.value || '');
        const cvW = document.getElementById('ieCanvas');
        if (cvW) cvW.classList.toggle('ie-tap-text', !!ieTextDraft.trim());
      };
      tiW.addEventListener('input', syncTxt);
      syncTxt();
    }
  }
}

function ieOutput() {
  const st = ieState;
  if (!st) return Promise.resolve(null);
  const out = document.createElement('canvas');
  out.width = st.img.naturalWidth;
  out.height = st.img.naturalHeight;
  const ctx = out.getContext('2d');
  ctx.drawImage(st.img, 0, 0);
  const k = 1 / (st.scale || 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  st.strokes.forEach(function (s2) {
    const hl2 = s2.k === 'hl';
    ctx.globalAlpha = hl2 ? 0.35 : 1;
    ctx.strokeStyle = s2.color || (hl2 ? '#f5c542' : '#e11d48');
    ctx.lineWidth = (s2.w || 14) * k;
    ctx.beginPath();
    s2.pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0] * k, p[1] * k); else ctx.lineTo(p[0] * k, p[1] * k); });
    ctx.stroke();
    ctx.globalAlpha = 1;
  });
  st.texts.forEach(function (t) {
    ctx.font = 'bold ' + Math.round(16 * Math.max(0.7, 1)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b91c1c';
    ctx.fillText(t.s, t.x * k, t.y * k);
  });
  return new Promise(function (res) { out.toBlob(function (b) { res(b); }, 'image/png'); });
}

/* ===== التنزيلات: شريط تقدّم مع وقف مؤقت وإلغاء ===== */
const dlState = {};
/* v362: أي تنزيل اتلغى أو اتشال بالـ X بنسجّل الـ id بتاعه، عشان لو التطبيق بعت
   تحديث تاني بعدها (نت ضعيف = الرد بيتأخر) الكارت مايرجعش يظهر من جديد. */
const dlDead = Object.create(null);
function dlRender() {
  let panel = document.getElementById('dlPanel');
  const ids = Object.keys(dlState);
  if (!ids.length) {
    if (panel) panel.hidden = true;
    try { document.body.classList.remove('has-dl'); document.body.style.removeProperty('--dl-pad'); } catch (eC) {}
    return;
  }
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'dlPanel';
    panel.className = 'dl-panel';
    document.body.appendChild(panel);
  }
  panel.hidden = false;
  /* v366: الـ X بقى واحد للكارت كله بدل واحد لكل ملف — الملف نفسه لسه فيه إلغاء. */
  panel.innerHTML = '<div class="dl-head"><span class="dl-title">' + (ids.length > 1 ? 'التنزيلات · ' + ids.length : 'التنزيل') + '</span>'
    + '<button type="button" class="dl-x" data-act="dl-dismiss-all" aria-label="شيل الكارت">✕</button></div>'
    + ids.map(function (id) {
    const d = dlState[id];
    const pct = d.total > 0 ? Math.min(100, Math.round(d.got * 100 / d.total)) : 0;
    const mb = Math.round(d.got / 104857.6) / 10;
    const tot = d.total > 0 ? ' من ' + (Math.round(d.total / 104857.6) / 10) : '';
    const label = d.state === 'pause' ? 'واقف مؤقت' : (d.state === 'cancel' ? 'بيلغي…' : 'بينزل');
    return '<div class="dl-row">'
      + '<div class="dl-top"><span class="dl-name">' + esc(d.name || 'ملف') + '</span><span class="dl-pct">' + (d.total > 0 ? pct + '%' : '') + '</span></div>'
      + '<div class="dl-bar"><i style="width:' + (d.total > 0 ? Math.max(2, pct) : 8) + '%"></i></div>'
      + '<div class="dl-meta">' + label + ' · ' + mb + ' ميجا' + tot + '</div>'
      + '<div class="dl-acts">'
      + (d.state === 'run'
        ? '<button type="button" class="btn small ghost" data-act="dl-pause" data-id="' + esc(id) + '">وقف مؤقت</button>'
        : '<button type="button" class="btn small primary" data-act="dl-resume" data-id="' + esc(id) + '">كمّل</button>')
      + '<button type="button" class="btn small ghost" data-act="dl-cancel" data-id="' + esc(id) + '">إلغاء</button>'
      + '</div></div>';
  }).join('');
  /* v365: الكارت عايم فوق المحتوى، فلازم نسيب مساحة تحته عشان اللي تحت القايمة
     (ومنه الملاحظات) يفضل ممكن توصله بالسكرول بدل ما يختفي وراه. */
  try {
    const h = panel.offsetHeight || 0;
    document.body.style.setProperty('--dl-pad', (h + 96) + 'px');
    document.body.classList.add('has-dl');
  } catch (eH) {}
}
window.mtDl = function (id, name, got, total, state) {
  if (!id) return;
  if (dlDead[id]) return;   /* v362: اتلغى أو اتشال — مش بنرجّعه تاني */
  if (state === 'done' || state === 'fail' || state === 'cancel') {
    delete dlState[id];
    dlRender();
    if (state === 'done') snack('الملف اتحمّل: ' + (name || ''), null);
    else if (state === 'fail') {
      /* v287: التنزيل بيوقف من غير ما الصفحة تعرف (جلسة الجامعة خلصت = 403 من شيربوينت).
         قبل كده كان بيطلع توست بيعدّي وخلاص، والملف مش بيفتح ومفيش أي حاجة على الشاشة.
         دلوقتي بنعرض كارت الحل على صفحة الملف: سجّل دخول الجامعة أو جرّب التنزيل تاني. */
      const pend = ui.pendingOpen;
      ui.pendingOpen = null;
      if (pend && pend.sid && pend.tid) {
        markSaveBlock(pend.sid, pend.tid, 'login');
        if (ui.sheet === 'subject') renderReviewSheet();
        snack('الملف مانزلش — سجّل دخول الجامعة وجرّب تاني', null);
      } else snack('التحميل وقف', null);
    }
    else snack('التحميل اتلغى', null);
    return;
  }
  dlState[id] = { name: name || '', got: Number(got) || 0, total: Number(total) || -1, state: state === 'pause' ? 'pause' : 'run' };
  dlRender();
};

/* التطبيق بيقولنا الملف اتكتب فين فعلاً، وبنوريه على الشاشة */
window.mtSavedOut = function (kind, name, path, uri, size) {
  /* بنسجّل مكان الحفظ بس (بيبان في «عن التطبيق») — التطبيق نفسه بيطلع توست قصير */
  try { noteOut(kind, name, size, path || ''); } catch (e) {}
};

boot();
/* v467: لو فيه توكن جوجل شغال، بنعمل فحص اتصال واحد بفايربيز في الخلفية (مش بيوقف الفتح) */
try { setTimeout(fbProbeOnce, 6000); } catch (eFP) {}
try { setTimeout(function () { if (!meProfile().picture) fetchGoogleProfile().then(function (ok) { if (ok) render(); }); }, 4000); } catch (ePR) {}

/* تحميل محرّك الـPDF في الخلفية بعد ما التطبيق يفتح،
   عشان أول ملف يتفتح بعد التحديث ما يستناش التحميل. */
(function warmPdfEngine() {
  const go = function () { try { ensurePdfjs().catch(function () {}); } catch (e) {} };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 6000 });
  else setTimeout(go, 3500);
})();

/* v162: من غير قوائم المتصفح ولا تحديد نص ولا سحب ملفات */
(function () {
  const isField = function (t) {
    try { return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')); } catch (e) { return false; }
  };
  document.addEventListener('contextmenu', function (e) { if (!isField(e.target)) e.preventDefault(); }, true);
  document.addEventListener('selectstart', function (e) { if (!isField(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', function (e) { e.preventDefault(); });
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) { e.preventDefault(); });
})();

/* v169: الدوسة اللي بتيجي بعد سحب الإغلاق مش بتعمل حاجة */
(function () {
  const block = function (e) {
    if (Date.now() >= (window.__dragGuardUntil || 0)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('click', block, true);
  document.addEventListener('pointerup', function () {}, true);
})();

/* v462: الضغط على الكارت كله — مش على كلمة «شابتر ١» بس. أي ضغطة جوه رأس
   المادة أو الفصل أو صف الملف ومالهاش زرار خاص بتروح للصف نفسه. */
document.addEventListener('click', function (ev) {
  const t = ev.target;
  if (!t || !t.closest) return;
  if (t.closest('[data-act]')) return;
  const head = t.closest('.mg-sub-head, .mg-chap-head');
  if (head) {
    const row = head.querySelector('.mg-row');
    if (row) { row.click(); return; }
  }
  const frow = t.closest('.mg-file-row');
  if (frow) {
    const f = frow.querySelector('.mg-file');
    if (f) f.click();
  }
}, false);

/* ---------- v493: الشيتات اللي مش محتاجة طول الشاشة بتقصر على قد محتواها ---------- */
(function () {
  const sh = el.sheet;
  if (!sh || sh.__fitObs) return;
  sh.__fitObs = true;
  let t = 0;
  function check() {
    if (!sh.classList.contains('is-page')) { sh.classList.remove('is-fit'); return; }
    sh.classList.remove('is-fit');
    const kids = [].slice.call(sh.children);
    const last = kids[kids.length - 1];
    if (!last) return;
    const sr = sh.getBoundingClientRect(), lr = last.getBoundingClientRect();
    if (sr.bottom - lr.bottom > 96 && sh.scrollHeight <= sh.clientHeight + 4) sh.classList.add('is-fit');
  }
  try {
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(check, 70); }).observe(sh, { childList: true, subtree: true });
  } catch (eO) {}
  window.__fitPageSheet = check;
})();
