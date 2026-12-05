'use strict';

const WEEKDAYS = ['الأحد', 'الاثنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const COURSES = ['ميكاترونكس', 'دوائر', 'رسم', 'ماث', 'تصنيع', 'أخلاقيات', 'ألماني'];
const KINDS = { exam: 'امتحان', quiz: 'كويز', submit: 'تسليم', task: 'مهمة' };
const PRIOS = { high: 'عالية', normal: 'عادية', low: 'منخفضة' };
const KEY = 'matloub.v1';

const SEED = [
  { id: 'od-prod', title: 'شيت الإنتاج', course: 'تصنيع', due: '2026-12-03', end: '', place: '', note: 'اتنقل للخميس 3 ديسمبر ولسه محتاج تأكيد إنه اتسلّم', kind: 'submit', priority: 'normal', done: false },
  { id: 'od-intro', title: 'شيت الإنترو', course: 'ميكاترونكس', due: '2026-12-03', end: '', place: '', note: 'اتنقل للخميس 3 ديسمبر ولسه محتاج تأكيد إنه اتسلّم', kind: 'submit', priority: 'normal', done: false },
  { id: 'td-quiz2', title: 'كويز 2 ميكاترونكس', course: 'ميكاترونكس', due: '2026-12-05T11:00', end: '2026-12-05T11:45', place: 'E422', note: '', kind: 'quiz', priority: 'high', done: false },
  { id: 'td-arduino', title: 'تسليم وعرض مشروع الأردوينو', course: 'ميكاترونكس', due: '2026-12-05T11:00', end: '2026-12-05T11:45', place: 'E422', note: 'عرض 6 دقايق', kind: 'submit', priority: 'high', done: false },
  { id: 'td-fidic', title: 'تسليم بحث FIDIC', course: 'أخلاقيات', due: '2026-12-08T23:59', end: '', place: '', note: 'اتسلّم 3 ديسمبر، 5:10 صباحًا · آخر ميعاد للتسليم 8 ديسمبر 11:59 بالليل', kind: 'submit', priority: 'high', done: true },
  { id: 'td-idea', title: 'اختيار فكرة مشروع MET 452 وتسجيلها', course: 'ميكاترونكس', due: '2026-12-05', end: '', place: '', note: 'الفكرة لسه مااتحطتش في الفورم', kind: 'task', priority: 'high', done: false },
  { id: 'wk-cswa', title: 'اسأل عن كود امتحان CSWA', course: 'رسم', due: '2026-12-06T09:00', end: '', place: '', note: 'كررها في كل سكشن رسم: الأحد 6، التلات 8، الأربع 9', kind: 'task', priority: 'low', done: false },
  { id: 'wk-lab', title: 'امتحان معمل الدوائر 1', course: 'دوائر', due: '2026-12-07T09:30', end: '2026-12-07T10:30', place: '', note: '', kind: 'exam', priority: 'high', done: false },
  { id: 'wk-sheet6', title: 'شيت 6 دوائر', course: 'دوائر', due: '2026-12-08', end: '', place: '', note: '', kind: 'submit', priority: 'normal', done: false },
  { id: 'wk-mathquiz', title: 'كويز ماث 3', course: 'ماث', due: '2026-12-08T12:45', end: '', place: '', note: 'المعيد بيأجله كتير، ممكن يتنقل تاني', kind: 'quiz', priority: 'high', done: false },
  { id: 'wk-sw', title: 'تسليم مشروع الرسم SolidWorks', course: 'رسم', due: '2026-12-09T11:00', end: '2026-12-09T12:30', place: 'E204', note: 'مجسم مجمّع + شيت 2D لكل جزء + رسم تجميع + سي دي + نسخة مطبوعة. ينفع طالبين لو الأجزاء أكتر من 5', kind: 'submit', priority: 'high', done: false },
  { id: 'wk-tol', title: 'كويز الرسم (التفاوتات)', course: 'رسم', due: '2026-12-09T11:00', end: '2026-12-09T12:30', place: 'E204', note: 'نفس سلوت تسليم المشروع', kind: 'quiz', priority: 'high', done: false },
  { id: 'wk-retake', title: 'إعادة ميدتيرم الرسم', course: 'رسم', due: '2026-12-10', end: '', place: '', note: 'الوقت والمكان لسه مش معروفين', kind: 'exam', priority: 'high', done: false },
  { id: 'wk-circuits', title: 'تسليم ومناقشة مشروع الدوائر', course: 'دوائر', due: '2026-12-13', end: '', place: '', note: 'التسليم في شكل Brochure', kind: 'submit', priority: 'normal', done: false },
  { id: 'lt-circuits', title: 'فاينل الدوائر الكهربية', course: 'دوائر', due: '2026-12-26T13:00', end: '2026-12-26T15:00', place: '', note: '', kind: 'exam', priority: 'normal', done: false },
  { id: 'lt-manuf', title: 'فاينل التصنيع', course: 'تصنيع', due: '2026-12-28T13:00', end: '2026-12-28T15:00', place: '', note: '', kind: 'exam', priority: 'normal', done: false },
  { id: 'lt-drawing', title: 'فاينل الرسم والتجميع', course: 'رسم', due: '2027-01-02T13:00', end: '2027-01-02T15:00', place: '', note: '', kind: 'exam', priority: 'normal', done: false },
  { id: 'lt-german', title: 'فاينل ألماني', course: 'ألماني', due: '2027-01-12T13:00', end: '2027-01-12T14:00', place: '', note: '', kind: 'exam', priority: 'normal', done: false },
  { id: 'lt-math', title: 'فاينل ماث 3', course: 'ماث', due: '2027-01-14T13:00', end: '2027-01-14T15:00', place: '', note: '', kind: 'exam', priority: 'normal', done: false },
  { id: 'nd-ethics', title: 'مراجعة الأخلاقيات والألماني من الأول', course: 'أخلاقيات / ألماني', due: '', end: '', place: '', note: 'لسه مفتحتهمش خالص', kind: 'task', priority: 'high', done: false },
  { id: 'lt-met', title: 'فاينل ميكاترونكس', course: 'ميكاترونكس', due: '2027-01-17T10:00', end: '2027-01-17T12:00', place: '', note: '', kind: 'exam', priority: 'normal', done: false }
];

const app = document.getElementById('app');
let ui = { tab: 'today', course: 'الكل', editing: null, adding: false, draft: null, toast: null, confirmDelete: false, snapshot: null };
let toastTimer = null;
let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.v === 1 && Array.isArray(parsed.items)) return parsed;
    }
  } catch (e) {}
  return { v: 1, items: SEED.map(function (r) { return Object.assign({}, r); }) };
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {}
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

function parseDue(v) {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0);
  return isNaN(d.getTime()) ? null : d;
}

function hasTime(v) { return !!v && /T\d{2}:\d{2}/.test(v); }

function pad(n) { return String(n).padStart(2, '0'); }

function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

function fmtDay(d) { return WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }

function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

function isoDue(d, withTime) { return withTime ? isoDate(d) + 'T' + hhmm(d) : isoDate(d); }

function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

function endOfWeekDate(from) {
  const d = startOfDay(from);
  const delta = (4 - d.getDay() + 7) % 7;
  const add = delta === 0 ? 7 : delta;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);
}

function whenText(it) {
  const d = parseDue(it.due);
  if (!d) return 'من غير ميعاد';
  if (!hasTime(it.due)) return fmtDay(d);
  const e = parseDue(it.end);
  return fmtDay(d) + '، ' + hhmm(d) + (e ? ' لـ ' + hhmm(e) : '');
}

function isLate(it, today) {
  const d = parseDue(it.due);
  return !!d && !it.done && d < today;
}

function isToday(it, today) {
  const d = parseDue(it.due);
  return !!d && sameDay(d, today);
}

function sortRows(a, b) {
  const da = parseDue(a.due);
  const db = parseDue(b.due);
  if (da && db && da.getTime() !== db.getTime()) return da.getTime() - db.getTime();
  if (da && !db) return -1;
  if (!da && db) return 1;
  const rank = { high: 0, normal: 1, low: 2 };
  return (rank[a.priority || 'normal'] || 1) - (rank[b.priority || 'normal'] || 1);
}

function find(id) {
  for (let i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
  return null;
}

function uid() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function showToast(msg, undo) {
  ui.toast = { msg: msg, undo: undo };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { ui.toast = null; render(); }, 6000);
}

function draftFrom(it) {
  const d = parseDue(it && it.due);
  return {
    title: it ? it.title || '' : '',
    course: it ? it.course || COURSES[0] : COURSES[0],
    date: d ? isoDate(d) : '',
    time: d && hasTime(it.due) ? hhmm(d) : '',
    note: it ? [it.place, it.note].filter(Boolean).join(' · ') : '',
    priority: it ? it.priority || 'normal' : 'normal'
  };
}

function rowHtml(it, today) {
  const late = isLate(it, today);
  return '<div class="row' + (it.done ? ' is-done' : '') + '" dir="rtl">' +
    '<button class="check" data-act="toggle" data-id="' + it.id + '" aria-pressed="' + (it.done ? 'true' : 'false') + '" aria-label="' + (it.done ? 'شيل التعليم' : 'علّم خلص') + '">' + (it.done ? '✓' : '') + '</button>' +
    '<div class="body">' +
      '<button class="titlebtn" data-act="edit" data-id="' + it.id + '">' +
        '<span class="title">' + esc(it.title) + '</span>' +
        '<span class="when">' + esc(whenText(it)) + (it.place ? ' · ' + esc(it.place) : '') + '</span>' +
      '</button>' +
      (it.note ? '<div class="note">' + esc(it.note) + '</div>' : '') +
      '<div class="tags">' +
        (it.course ? '<span class="tag">' + esc(it.course) + '</span>' : '') +
        (it.kind ? '<span class="tag is-kind">' + esc(KINDS[it.kind] || it.kind) + '</span>' : '') +
        '<span class="pri is-' + (it.priority || 'normal') + '">' + PRIOS[it.priority || 'normal'] + '</span>' +
        (late ? '<span class="late">متأخر</span>' : '') +
      '</div>' +
      (!it.done && ui.editing !== it.id ?
        '<div class="actions">' +
          '<button type="button" data-act="defer-tomorrow" data-id="' + it.id + '">بكرة</button>' +
          '<button type="button" data-act="defer-week" data-id="' + it.id + '">آخر الأسبوع</button>' +
          '<label class="datebtn">تاريخ<input type="date" data-act="defer-date" data-id="' + it.id + '"></label>' +
        '</div>' : '') +
      (ui.editing === it.id ? formHtml(it) : '') +
    '</div>' +
  '</div>';
}

function formHtml(it) {
  const d = ui.draft || draftFrom(it);
  return '<form class="form" dir="rtl" onsubmit="return false">' +
    '<label class="field"><span>الحاجة</span><input id="f-title" value="' + esc(d.title) + '" placeholder="مثال: تسليم شيت 7" autocomplete="off"></label>' +
    '<label class="field"><span>المادة</span><select id="f-course">' +
      COURSES.map(function (c) { return '<option value="' + c + '"' + (d.course === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
    '</select></label>' +
    '<div class="fieldrow">' +
      '<label class="field"><span>التاريخ</span><input type="date" id="f-date" value="' + d.date + '"></label>' +
      '<label class="field"><span>الساعة</span><input type="time" id="f-time" value="' + d.time + '"></label>' +
    '</div>' +
    '<div class="field"><span>الأولوية</span><div class="seg">' +
      ['high', 'normal', 'low'].map(function (p) {
        return '<button type="button" data-act="prio" data-p="' + p + '" class="' + (d.priority === p ? 'is-on' : '') + '">' + PRIOS[p] + '</button>';
      }).join('') +
    '</div></div>' +
    '<label class="field"><span>مكان أو ملاحظة</span><input id="f-note" value="' + esc(d.note) + '" placeholder="قاعة، أو ملاحظة قصيرة" autocomplete="off"></label>' +
    '<div class="formactions">' +
      '<button type="button" class="primary" data-act="save"' + (d.title.trim() ? '' : ' disabled') + '>' + (it ? 'احفظ' : 'أضف') + '</button>' +
      '<button type="button" class="ghost" data-act="cancel">إلغاء</button>' +
      (it ? '<button type="button" class="' + (ui.confirmDelete ? 'danger' : 'ghost') + '" data-act="' + (ui.confirmDelete ? 'delete-now' : 'delete-ask') + '" data-id="' + it.id + '">' + (ui.confirmDelete ? 'متأكد؟ امسح' : 'امسح') + '</button>' : '') +
    '</div>' +
  '</form>';
}

function render() {
  const items = state.items;
  const today = startOfDay(new Date());
  const doneCount = items.filter(function (i) { return i.done; }).length;
  const total = items.length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  const byCourse = items.filter(function (i) { return ui.course === 'الكل' || i.course === ui.course; });
  const openList = byCourse.filter(function (i) { return !i.done; }).sort(sortRows);
  const doneList = byCourse.filter(function (i) { return i.done; }).sort(sortRows);
  const todayList = openList.filter(function (i) { return isToday(i, today) || isLate(i, today); });
  const weekEnd = endOfWeekDate(today);
  const weekLimit = new Date(weekEnd.getFullYear(), weekEnd.getMonth(), weekEnd.getDate(), 23, 59, 59);

  const groups = [
    { label: 'متأخر', rows: openList.filter(function (i) { return isLate(i, today); }) },
    { label: 'النهاردة', rows: openList.filter(function (i) { return isToday(i, today); }) },
    { label: 'الأسبوع ده', rows: openList.filter(function (i) { const d = parseDue(i.due); return !!d && d > today && !sameDay(d, today) && d <= weekLimit; }) },
    { label: 'بعد كده', rows: openList.filter(function (i) { const d = parseDue(i.due); return !!d && d > weekLimit; }) },
    { label: 'من غير ميعاد', rows: openList.filter(function (i) { return !parseDue(i.due); }) }
  ].filter(function (g) { return g.rows.length > 0; });

  let html = '<h1>المطلوب مني</h1>' +
    '<p class="intro">اضغط على أي سطر تفتحه وتعدّله. علّم اللي خلص، وأجّل أي حاجة بضغطة.</p>' +
    '<div class="progress"><div class="progress-top"><span class="progress-label">خلصت ' + doneCount + ' من ' + total + '</span><span class="progress-pct">' + pct + '%</span></div>' +
    '<div class="bar"><div class="bar-fill" style="width:' + pct + '%"></div></div></div>' +
    '<div class="tabs" role="tablist">' +
      '<button type="button" data-act="tab" data-tab="today" class="' + (ui.tab === 'today' ? 'is-on' : '') + '">النهاردة <span class="count">' + todayList.length + '</span></button>' +
      '<button type="button" data-act="tab" data-tab="all" class="' + (ui.tab === 'all' ? 'is-on' : '') + '">كله <span class="count">' + openList.length + '</span></button>' +
      '<button type="button" data-act="tab" data-tab="done" class="' + (ui.tab === 'done' ? 'is-on' : '') + '">خلصت <span class="count">' + doneList.length + '</span></button>' +
    '</div>' +
    '<div class="chips">' + ['الكل'].concat(COURSES).map(function (c) {
      return '<button type="button" class="chip' + (ui.course === c ? ' is-on' : '') + '" data-act="chip" data-course="' + c + '">' + c + '</button>';
    }).join('') + '</div>';

  if (ui.toast) {
    html += '<div class="toast" role="status"><span>' + esc(ui.toast.msg) + '</span>' +
      (ui.toast.undo ? '<button type="button" data-act="undo">تراجع</button>' : '') + '</div>';
  }

  html += '<div class="list">';
  if (ui.tab === 'today') {
    if (!todayList.length) html += '<div class="empty">مفيش حاجة مستحقة النهاردة. شوف تاب «كله».</div>';
    html += todayList.map(function (it) { return rowHtml(it, today); }).join('');
  } else if (ui.tab === 'all') {
    if (!groups.length) html += '<div class="empty">مفيش حاجة مفتوحة.</div>';
    html += groups.map(function (g) {
      return '<div class="group"><div class="group-label">' + g.label + ' <span class="count">' + g.rows.length + '</span></div>' +
        g.rows.map(function (it) { return rowHtml(it, today); }).join('') + '</div>';
    }).join('');
    html += '<div class="note-box"><b>جدول الفاينالات مقترح</b>الكالندر مكتوب عليه إن الجدول مقترح ومش نهائي، فراجعه قبل ما تخطط.</div>';
  } else {
    if (!doneList.length) html += '<div class="empty">لسه مفيش حاجة خلصت.</div>';
    html += doneList.map(function (it) { return rowHtml(it, today); }).join('');
  }
  html += '</div>';

  if (ui.adding) {
    html += formHtml(null);
  } else {
    html += '<button type="button" class="add" data-act="add-open">+ أضف حاجة</button>';
  }

  html += '<div class="closing">الجدول مبني على الكالندر وبوستات تيمز لحد السبت 5 ديسمبر. التعديلات بتتحفظ على الجهاز ده لوحده.</div>';

  app.innerHTML = html;
}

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

function deferTo(it, target, label) {
  const before = it.due || '';
  const withTime = hasTime(it.due);
  const old = parseDue(it.due);
  const nd = startOfDay(target);
  if (withTime && old) nd.setHours(old.getHours(), old.getMinutes(), 0, 0);
  it.due = isoDue(nd, withTime);
  it.end = '';
  persist();
  showToast('اتأجل لـ ' + label, function () { it.due = before; persist(); render(); });
  render();
}

function saveForm() {
  captureDraft();
  const d = ui.draft;
  if (!d || !d.title.trim()) return;
  const due = d.date ? (d.time ? d.date + 'T' + d.time : d.date) : '';
  const editingId = ui.editing;
  if (editingId) {
    const it = find(editingId);
    if (it) {
      const before = Object.assign({}, it);
      it.title = d.title.trim();
      it.course = d.course;
      it.due = due;
      it.end = '';
      it.place = '';
      it.note = d.note.trim();
      it.priority = d.priority;
      persist();
      showToast('اتحفظ', function () { Object.assign(it, before); persist(); render(); });
    }
  } else {
    const row = { id: uid(), title: d.title.trim(), course: d.course, due: due, end: '', place: '', note: d.note.trim(), kind: 'task', priority: d.priority, done: false };
    state.items.push(row);
    persist();
    showToast('اتضاف', function () {
      state.items = state.items.filter(function (i) { return i.id !== row.id; });
      persist();
      render();
    });
  }
  ui.editing = null;
  ui.adding = false;
  ui.draft = null;
  ui.confirmDelete = false;
  render();
}

app.addEventListener('click', function (event) {
  const btn = event.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.getAttribute('data-act');
  const id = btn.getAttribute('data-id');
  const today = startOfDay(new Date());

  if (act === 'tab') { ui.tab = btn.getAttribute('data-tab'); ui.editing = null; ui.draft = null; render(); return; }
  if (act === 'chip') { ui.course = btn.getAttribute('data-course'); render(); return; }
  if (act === 'add-open') { ui.adding = true; ui.editing = null; ui.draft = draftFrom(null); render(); return; }
  if (act === 'cancel') { ui.adding = false; ui.editing = null; ui.draft = null; ui.confirmDelete = false; render(); return; }
  if (act === 'save') { saveForm(); return; }
  if (act === 'prio') { captureDraft(); if (ui.draft) ui.draft.priority = btn.getAttribute('data-p'); render(); return; }
  if (act === 'undo') { const fn = ui.toast && ui.toast.undo; ui.toast = null; if (fn) fn(); render(); return; }

  const it = id ? find(id) : null;
  if (!it) return;

  if (act === 'toggle') {
    const before = !!it.done;
    it.done = !before;
    persist();
    showToast(before ? 'رجع للجدول' : 'اتعلم خلص', function () { it.done = before; persist(); render(); });
    render();
    return;
  }
  if (act === 'edit') {
    if (ui.editing === id) { ui.editing = null; ui.draft = null; ui.confirmDelete = false; }
    else { ui.editing = id; ui.adding = false; ui.draft = draftFrom(it); ui.confirmDelete = false; }
    render();
    return;
  }
  if (act === 'defer-tomorrow') { deferTo(it, new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1), fmtDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1))); return; }
  if (act === 'defer-week') { const w = endOfWeekDate(today); deferTo(it, w, fmtDay(w)); return; }
  if (act === 'delete-ask') { ui.confirmDelete = true; render(); return; }
  if (act === 'delete-now') {
    const index = state.items.indexOf(it);
    const copy = Object.assign({}, it);
    state.items.splice(index, 1);
    persist();
    ui.editing = null;
    ui.draft = null;
    ui.confirmDelete = false;
    showToast('اتمسح', function () { state.items.splice(index, 0, copy); persist(); render(); });
    render();
    return;
  }
});

app.addEventListener('change', function (event) {
  const el = event.target;
  if (!el || el.getAttribute('data-act') !== 'defer-date') return;
  const id = el.getAttribute('data-id');
  const it = id ? find(id) : null;
  const d = parseDue(el.value);
  if (it && d) deferTo(it, d, fmtDay(d));
});

app.addEventListener('input', function (event) {
  const el = event.target;
  if (!el || !ui.draft) return;
  if (el.id === 'f-title') { ui.draft.title = el.value; const save = app.querySelector('[data-act="save"]'); if (save) save.disabled = !el.value.trim(); }
  else if (el.id === 'f-course') ui.draft.course = el.value;
  else if (el.id === 'f-date') ui.draft.date = el.value;
  else if (el.id === 'f-time') ui.draft.time = el.value;
  else if (el.id === 'f-note') ui.draft.note = el.value;
});

render();
