const CACHE = 'matloub-v549';
/* v335: رقم النسخة بيتاخد من اسم الكاش — عشان الملفات المحفوظة دايمًا تبقى بنفس نسخة الصفحة */
const BUILD_NUM = CACHE.replace('matloub-v', '');
const ASSETS = [
  './',
  './index.html',
  './app.js?v=' + BUILD_NUM,
  './style.css?v=' + BUILD_NUM,
  './fonts.css?v=' + BUILD_NUM,
  './manifest.json',
  './tasks.json',
  './review.json',
  './fonts/plex-400-arabic.woff2',
  './fonts/plex-400-latin.woff2',
  './fonts/plex-500-arabic.woff2',
  './fonts/plex-500-latin.woff2',
  './fonts/plex-600-arabic.woff2',
  './fonts/plex-600-latin.woff2',
  './fonts/plex-700-arabic.woff2',
  './fonts/plex-700-latin.woff2',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

const SHELL_TIMEOUT = 6000;
/* v334: فتح التطبيق مايستناش شبكة ضعيفة أكتر من كده — بعدها بيفتح من المحفوظ فورًا
   والتحديث بيكمّل في الخلفية (لو الشبكة سريعة، الصفحة الجديدة بتيجي عادي زي الأول). */
const NAV_TIMEOUT = 1200;

// محرّك عرض الـPDF مش بيتغير مع كل نسخة، فبيتخزن في كاش لوحده ومش بيتمسح مع التحديث:
// كده مش بينزل تاني ٣ ميجا كل مرة على نت ضعيف.
const ENGINE_CACHE = 'matloub-engine-v3';
const ENGINE = [
  './pdf.min.mjs',
  './pdf.worker.min.mjs',
  './pdf.legacy-110.min.js',
  './pdf.worker.legacy-110.min.js',
  './standard_fonts/LiberationSans-Regular.ttf',
  './standard_fonts/FoxitSerif.pfb'
];
function cacheEngine() {
  return caches.open(ENGINE_CACHE).then(function (cache) {
    return cache.keys().then(function (keys) {
      const have = {};
      keys.forEach(function (r) { have[new URL(r.url).pathname] = 1; });
      return Promise.all(ENGINE.map(function (u) {
        if (have[new URL(u, self.location.href).pathname]) return null;
        return fetch(new Request(u, { cache: 'reload' })).then(function (res) {
          if (res && (res.ok || res.type === 'opaque')) return cache.put(u, res);
        }).catch(function () {});
      }));
    });
  }).catch(function () {});
}

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    const t = setTimeout(function () { reject(new Error('timeout')); }, ms);
    promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
  });
}

function isShellRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const p = url.pathname;
  return /\/index\.html$/.test(p) || /\/app\.js$/.test(p) || /\/style\.css$/.test(p) || /\/fonts\.css$/.test(p) || /\/$/.test(p);
}

// network-first: a reload always gets the current build when there is a network,
// and the cache is only the offline fallback.
function shellFetch(request, url) {
  const nav = (request.mode === 'navigate');
  /* v335: ملفات الهيكل المربوطة بنسخة (?v=) بتتخدم من الكاش فورًا — رقم النسخة في الرابط
     بيضمن إنها مابتبقاش قديمة. الصفحة نفسها: الشبكة الأول بمهلة قصيرة وبعدها الكاش،
     عشان الفتح مايستناش شبكة ضعيفة. */
  if (!nav) {
    return caches.open(CACHE).then(function (cache) {
      return cache.match(request).then(function (hit) {
        if (hit) {
          fetch(request, { cache: 'no-store' }).then(function (res) {
            if (res && res.ok) cache.put(request, res.clone());
          }).catch(function () {});
          return hit;
        }
        return fetch(request, { cache: 'no-store' }).then(function (res) {
          if (res && res.ok) cache.put(request, res.clone());
          return res;
        }).catch(function () {
          return cache.match(request).then(function (c2) {
            return c2 || new Response('', { status: 504, statusText: 'offline' });
          });
        });
      });
    });
  }
  const key = new Request(url.origin + url.pathname);
  return caches.open(CACHE).then(function (cache) {
    return withTimeout(fetch(request, { cache: 'no-store' }), NAV_TIMEOUT).then(function (res) {
      if (res && res.ok) cache.put(key, res.clone());
      /* v364: 5xx من GitHub Pages مش صفحة — بدل ما كروم يعرض شاشة خطأ،
         بنخدم النسخة المحفوظة ونسيب الشبكة تحاول تاني في الفتحة اللي بعدها. */
      if (res && (res.status >= 500 || res.status === 429)) {
        return cache.match(key, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          return cache.match('./index.html', { ignoreSearch: true }).then(function (idx) {
            return idx || res;
          });
        });
      }
      return res;
    }).catch(function () {
      return cache.match(key, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        return cache.match('./index.html', { ignoreSearch: true }).then(function (idx) {
          return idx || new Response('', { status: 504, statusText: 'offline' });
        });
      });
    });
  });
}

/* v454: تنزيل تفاضلي — بنطلب الملف بعنوانه من غير ?v= بـno-cache، فالسيرفر بيرد 304
   لو الملف مااتغيرش (صفر بايت)، والملف اللي اتغير بس هو اللي بينزل. الملف بيتخزن
   تحت المفتاح المربوط بالنسخة عشان الصفحة تلاقيه. */
function bareUrl(u) {
  try { return new URL(u, self.location.href).href.split('?')[0]; } catch (e) { return u; }
}
function cacheAssets(cacheName) {
  return caches.open(cacheName).then(function (cache) {
    return Promise.all(ASSETS.map(function (url) {
      const bare = bareUrl(url);
      return fetch(new Request(bare, { cache: 'no-cache' })).then(function (res) {
        if (res && (res.ok || res.type === 'opaque')) return cache.put(url, res);
        /* 304 مش بييجي هنا — المتصفح بيرجّع النسخة المخزنة لو ETag مطابق */
      }).catch(function () {});
    }));
  });
}
self.addEventListener('install', function (event) {
  event.waitUntil(
    cacheAssets(CACHE).then(cacheEngine).then(function () {
      return self.skipWaiting();
    })
  );
});

/* التحميل في الخلفية: الصفحة بتقول للسيرفس-وركر «فيه نسخة جديدة» فينزّلها بهدوء،
   فلما يدوس «حدّث» التطبيق يبقى جاهز على الجهاز ومحتاجش ينزّل وقت الضغط. */
self.addEventListener('message', function (event) {
  const d = event.data || {};
  if (d.type === 'prefetch' && d.build) {
    const name = 'matloub-v' + String(d.build).replace(/^v/, '');
    if (name === CACHE) return;
    event.waitUntil(cacheAssets(name).then(function () {
      try { event.source && event.source.postMessage({ type: 'prefetched', build: d.build }); } catch (e) {}
    }).catch(function () {}));
  }
  if (d.type === 'activate-build' && d.build) {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== ENGINE_CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    }).then(function () {
      return self.clients.matchAll({ type: 'window' }).then(function (list) {
        list.forEach(function (client) {
          try { client.postMessage({ type: 'app-updated', cache: CACHE }); } catch (e) {}
        });
      });
    })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.slice(-13) === '/version.json') {
    event.respondWith(
      fetch(new Request(url.href, { cache: 'no-store' })).catch(function () {
        return new Response('{"build":""}', { headers: { 'Content-Type': 'application/json' } });
      })
    );
    return;
  }

  if (url.pathname.slice(-11) === '/tasks.json' || url.pathname.slice(-12) === '/review.json') {
    const key = new Request(url.origin + url.pathname);
    event.respondWith(
      fetch(request, { cache: 'no-store' }).then(function (response) {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(key, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match(key, { ignoreSearch: true }).then(function (cached) {
          if (cached) return cached;
          return new Response('{"items":[]}', { headers: { 'Content-Type': 'application/json' } });
        });
      })
    );
    return;
  }

  if (isShellRequest(request, url)) {
    event.respondWith(shellFetch(request, url));
    return;
  }

  /* v299: محرّك الـPDF كان بيتخدم من الكاش للأبد، فأي نسخة غلط كانت بتفضل على التليفون
     حتى بعد التحديث. دلوقتي الشبكة الأول والكاش احتياطي بس. */
  if (/\.(m?js)$/.test(url.pathname) && /pdf/.test(url.pathname)) {
    event.respondWith(
      fetch(new Request(url.href, { cache: 'no-store' })).then(function (res) {
        if (res && res.ok) { const copy = res.clone(); caches.open(ENGINE_CACHE).then(function (c) { c.put(request, copy); }); }
        return res;
      }).catch(function () { return caches.match(request); })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        return response;
      }).catch(function () {
        if (request.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});

/* ---------- reminders ---------- */

const DB_NAME = 'matloub';
const DB_STORE = 'kv';
const DB_KEY = 'state';

function openDb() {
  return new Promise(function (resolve) {
    if (!self.indexedDB) { resolve(null); return; }
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = function () {
      const d = req.result;
      if (!d.objectStoreNames.contains(DB_STORE)) d.createObjectStore(DB_STORE);
      if (!d.objectStoreNames.contains('files')) d.createObjectStore('files');
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { resolve(null); };
  });
}

function readState(db) {
  return new Promise(function (resolve) {
    if (!db) { resolve(null); return; }
    try {
      const tx = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(DB_KEY);
      tx.onsuccess = function () { resolve(tx.result || null); };
      tx.onerror = function () { resolve(null); };
    } catch (e) { resolve(null); }
  });
}

function writeState(db, value) {
  return new Promise(function (resolve) {
    if (!db) { resolve(false); return; }
    try {
      const tx = db.transaction(DB_STORE, 'readwrite').objectStore(DB_STORE).put(value, DB_KEY);
      tx.onsuccess = function () { resolve(true); };
      tx.onerror = function () { resolve(false); };
    } catch (e) { resolve(false); }
  });
}

function parseDue(v) {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(v);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4] ? Number(m[4]) : 0, m[5] ? Number(m[5]) : 0);
}

function pad(n) { return String(n).padStart(2, '0'); }
function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function hasTime(v) { return !!v && /T\d{2}:\d{2}/.test(v); }

function whenText(it) {
  const d = parseDue(it.due);
  if (!d) return '';
  const today = startOfDay(new Date());
  const diff = Math.round((startOfDay(d) - today) / 86400000);
  let label;
  if (diff === 0) label = 'النهاردة';
  else if (diff === 1) label = 'بكرة';
  else if (diff === -1) label = 'امبارح';
  else label = d.getDate() + '/' + (d.getMonth() + 1);
  return label + (hasTime(it.due) ? ' · ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : '');
}

async function runReminders() {
  try {
    if (!self.Notification || Notification.permission !== 'granted') return;
    const res = await fetch('./tasks.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const doc = await res.json();
    const items = doc && Array.isArray(doc.items) ? doc.items : [];
    const db = await openDb();
    const state = await readState(db);
    const edits = (state && state.edits) || {};
    const notified = (state && state.notified) || {};
    const now = new Date();
    const due = [];
    items.forEach(function (it) {
      const e = edits[it.id] || {};
      const done = e.done != null ? e.done : it.done;
      if (done) return;
      const d = parseDue(it.due);
      if (!d) return;
      const day = startOfDay(d);
      const stamp = isoDate(day);
      const eve = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 20, 0);
      const morn = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8, 0);
      const tail = whenText(it) + (it.place ? ' · ' + it.place : '');
      if (now >= eve && now < day) due.push({ key: it.id + '|eve|' + stamp, title: 'بكرة: ' + it.title, body: tail });
      if (now >= morn && now < addDays(day, 1)) due.push({ key: it.id + '|morn|' + stamp, title: 'النهاردة: ' + it.title, body: tail });
    });
    let sent = 0;
    for (let i = 0; i < due.length; i++) {
      const r = due[i];
      if (notified[r.key]) continue;
      try {
        await self.registration.showNotification(r.title, {
          body: r.body,
          icon: './icon-192.png',
          badge: './icon-192.png',
          tag: r.key,
          dir: 'rtl',
          lang: 'ar',
          /* v531: أزرار + مسار — الدوسة على التنبيه بتفتح الحاجة اللي هو عنها */
          actions: [
            { action: 'done', title: 'تم' },
            { action: 'snooze', title: 'غفوة ٣٠ دقيقة' }
          ],
          data: { url: './', route: r.route || '', key: r.key || '', at: Date.now() }
        });
        notified[r.key] = Date.now();
        sent++;
      } catch (e) {}
      if (sent >= 4) break;
    }
    if (sent && state) {
      state.notified = notified;
      await writeState(db, state);
    }
  } catch (e) {}
}

self.addEventListener('periodicsync', function (event) {
  if (event.tag === 'reminders') event.waitUntil(runReminders());
});

self.addEventListener('sync', function (event) {
  if (event.tag === 'reminders') event.waitUntil(runReminders());
});

/* v531: دوسة على التنبيه = افتح الحاجة اللي هو عنها.
   «تم» بتعلّم الحاجة خلصت، و«غفوة» بتعيد نفس التنبيه بعد نص ساعة. */
self.addEventListener('notificationclick', function (event) {
  const n = event.notification;
  const d = (n && n.data) || {};
  const route = String(d.route || '');
  const act = String(event.action || '');
  n.close();
  event.waitUntil((async function () {
    let target = './';
    if (act === 'done') {
      if (route) {
        const db = await openDb();
        const state = await readState(db) || {};
        const r0 = route.replace(/^item:/, '');
        state.edits = state.edits || {};
        state.edits[r0] = Object.assign({}, state.edits[r0] || {}, { done: true, doneAt: new Date().toISOString() });
        state.pendingDone = state.pendingDone || {};
        state.pendingDone[r0] = Date.now();
        await writeState(db, state);
      }
      return;
    }
    if (act === 'snooze') {
      const db = await openDb();
      const state = await readState(db) || {};
      state.snooze = state.snooze || {};
      state.snooze[d.key || route] = Date.now() + 30 * 60000;
      if (d.key) delete (state.notified || {})[d.key];
      await writeState(db, state);
      return;
    }
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      try {
        if (c.url && c.url.indexOf(self.registration.scope) === 0) {
          if (route && c.postMessage) c.postMessage({ mt: 'route', route: route });
          if ('focus' in c) return c.focus();
        }
      } catch (e) {}
    }
    if (route) target = './#r=' + encodeURIComponent(route);
    if (self.clients.openWindow) return self.clients.openWindow(target);
  })());
});
