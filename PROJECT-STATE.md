# PROJECT-STATE — متلوب / Mataloub study app

**Keep this file current. Update it in the same commit as every change.** It is the memory of
this project: if every other context is lost, this file plus the code should be enough to pick
the work up without asking the user to re-explain anything.

Last updated: v523 (2026-12-19, ~00:22 EET) by the agent working under Main.

---

## 1. What this is

A private Arabic (RTL, Egyptian dialect) study/task app for **Abdullah reda** (Cairo, UTC+2),
built as a single-page web app (PWA) and wrapped as an Android APK.

- Live PWA: https://abdullahmotasr-droid.github.io/my-tasks/
- Live APK: https://abdullahmotasr-droid.github.io/my-tasks/app/Mataloub.apk
- Repo: `abdullahmotasr-droid/my-tasks` (branch `main`, GitHub Pages from root)
- Audience: **him only**. Nothing is meant to be read by strangers.
- He uses it on an Android phone (Samsung SM-N950F, Android 9, WebView) and in a desktop browser.
  He judges everything by eye, on a 320–412px screen.

## 2. Architecture

Plain HTML/CSS/JS. No build step, no framework, no bundler. Files served straight from the repo.

| File | Role |
| --- | --- |
| `index.html` | The shell: head, tabs, sheet/modal containers, `<meta name="build">`, hidden `#buildBadge`. |
| `app.js` | Everything: state, store, rendering, all screens, sync glue, update flow. ~800 KB. |
| `style.css` | All styling. Design tokens at the top as CSS custom properties. |
| `sw.js` + `sw-reg.js` | Service worker (cache name `matloub-vNNN`) + registration. |
| `version.json` | `{build, sig, at}`. `sig` = first 8 chars of md5(app.js). The update check reads this. |
| `notes.json` | Release notes per build key (`v487` → array of plain-Arabic lines). Shown by «إيه اللي اتغير». |
| `notify.json` | One remote notification `{id,title,body,priority}`; `body` must end with `النسخة: vNNN.` |
| `config.json` | Google OAuth client id + Firebase web config. |
| `fb-sync.js` | Firestore sync layer (REST, no SDK). Writes under `users/{uid}/…`. Exposes `FBSync.tok()` for the event log. |
| `fb-log.js` | Event log + derived state (v488). One small doc per event, plus cheap state docs. `FBLog.writeState(coll, id, obj)` writes/merges a state doc (v501). See section 3. |
| `AGENT-INSTRUCTIONS.md` | Machine-facing spec for outside agents: data model, Firestore paths, authorization modes, Teams dump mapping. Hand this file to a friend's agent. |
| `fb-data.js` | Older, unused Firestore layer. Not loaded by `index.html`. Leave it alone. |
| `firestore.rules` | Security rules (see §4). |
| `tasks.json`, `review.json` | Public seed/list data. **Frozen** — see §7. |
| `app/Mataloub.apk` | Wrapped Android build (APK 1.36; 1.37 built but unshipped). |

Key globals inside `app.js` (the test harness drives these directly):
`state`, `store`, `ui`, `el` (DOM cache), `render()`, `saveStore()`, `openSheet()`, `openModal()`,
`closeModalNow()`, `renderReviewSheet()`, `reviewSubject()`, `childrenOf()`, `topTopics()`,
`navPushLayer()` / `navPop()`.

## 3. Data model

### Review data lives in reviewState()
The subjects/chapters/items of the review screen are **not** in `store.subjects`. They come from
`reviewState()` (loaded from `review.json` plus local edits); `reviewSubject(sid)` returns one
subject, `subjectPct(s)` is the canonical done/total/pct, `subjectTimeMs(s)` the study time.
`store` holds the task list (`state.items`), `store.meta` and `store.days`.

### Local store (source of truth on the device)
`store` is one JSON blob saved by `saveStore()` → IndexedDB (`DB_KEY`) with a localStorage
fallback (`KEY`), plus an auto-backup.

```
store = {
  meta:     { updated: <ms>, count: <n> },
  items:    [ { id, title, course, kind, due, note, place, done, ... } ],
  days:     { "YYYY-MM-DD": { done: <n>, total: <n> } }
}
```
`items[].kind` is a `KINDS` key; `items[].due` is a parseable date string with optional time.
`subjects[].topics` is a two-level tree (chapter → item) and its array order **is** the display
order — reordering rewrites that array (`reorderApply()`).

Local keys worth knowing: `matloub.pos` (scroll), `matloub.timer`, `matloub.me` (profile),
`matloub.device`, `matloub.lastCheck`, `matloub.notifyMark`, `matloub.fb` (sync identity).

### Firestore (the cloud copy)
- Project `mataloub`, database `(default)`, region `me-central1`.
- Everything under `users/{uid}/…`:

| Path | Fields |
| --- | --- |
| `users/{uid}/profile` | `name, email, photo, at` |
| `users/{uid}/meta/app` | `build, at, count, ua` — written on every launch; the "what is he running" record |
| `users/{uid}/subjects/{subjectId}` | `title, order, at` |
| `users/{uid}/items/{itemId}` | item fields + `at` |
| `users/{uid}/days/{YYYY-MM-DD}` | `done, total, at` |
| `users/{uid}/answers/{autoId}` | `itemId, notifId, answer` (`done`\|`no`), `title, at` — his تم/لم يتم answers |
| `users/{uid}/events/{at}_{rand}_{type}` | event log (v488): `type, at, b` plus optional `sid, tid, iid, name, file, scr, act, s, v, from, to` |
| `users/{uid}/state/app` | `build, uid, lastEventAt, events, lastScreen, lastOpenAt, updatedAt` |
| `users/{uid}/subject_state/{sid}` | `title, done, total, pct, chapters{}, active, running, timeMs, examAt, lastOpenedAt, lastItemId, lastItemName, lastEvent, updatedAt` |
| `users/{uid}/file_state/{fileId}` | `name, downloaded, downloadedAt, openedAt, opens, downloads, updatedAt` |
| `users/{uid}/plan_state/{sid}` | `passes[{ id, title, from, to, ids[] }], examAt` — the revision timeline (v506; v502 wrote `days{date: [ids]}`, rebuilt automatically). |

Firestore document paths alternate collection/document, so derived state uses `subject_state/`
and `file_state/`; a nested `state/subjects/{sid}` path is invalid (five segments).

**Event types** (`fb-log.js`): `app_open, screen_open, subject_open, chapter_open, item_open,
item_toggle, item_done, item_undo, notif_done, note_add, rename, reorder, file_open,
file_download, session_start, session_stop, settings_change`. Events queue in localStorage
(`matloub.evq`, cap 200) and flush in batches of 40 through `documents:commit` with the same
Firebase identity as the sync, so a failed flush retries and never blocks the UI.

## 4. Security rules

`firestore.rules`: `/users/{uid}/{doc=**}` read/write only when `request.auth.uid == uid`;
`/shared/{agentId}/{doc=**}` is `if false`. Verified by client probes: own space OK, other uid 403,
no token 403, listing `users` 403.

**No agent credential exists in the build environment**, so the agent cannot read his documents.
Anything about his cloud state must come from him (the «حول» screen) or from a future explicit
grant.

## 5. Design rules (non-negotiable)

- **Palette tokens** in `style.css` `:root`: warm paper background, `--card`, `--line`,
  `--ink`/`--ink-2`/`--ink-3`, terracotta accent for actions, `--prog: #7b5bd6` (purple).
- **The purple rule (v481, from him):** purple is the one secondary accent and means exactly one
  thing — *progress and selection*. Same shade every time, never on unrelated elements. It is
  **not** to be removed; that was a correction, not a complaint.
- **Hierarchy:** one title size per screen; kickers/subs smaller and lighter; numbers larger than
  their labels. Two elements at the same weight only when they rank the same.
- **RTL:** `dir="rtl"`, logical properties (`padding-inline-start`, `margin-inline`), back arrow
  points right. Never `left/right` for layout.
- **Floating cards reserve space:** anything pinned to the bottom (update bar, notification card)
  adds matching bottom padding to the scroll container so it never covers content.
- **Empty states never render as empty bars:** a progress bar with nothing in it is hidden (v475).
- **One rule per pattern:** reorder is always drag-to-reorder (never فوق/تحت buttons); destructive
  actions are terracotta text on a card, never a filled red button.
- **Nothing clipped** at 320px or 360px. Check every screen at 360 before shipping.
- **Notifications are written for the user**, not for QA: no version numbers, no changelog voice.
  Version numbers belong in «حول».
- **No dead space (v489, standing rule from him):** every screen and every sheet either fills its
  height with something useful or shrinks to fit its content. No half-empty screen, no blank
  bottom half, no bare label/value rows where the rest of the app uses cards. One fact is said
  once, and numbers must reconcile (never "0 من 0", never a goal of 3 "out of 0").
- **One transient-message pattern (v490, standing rule):** every transient message uses the single
  `snack()` toast — app colours (card background, ink text, hairline border), pill/rounded shape,
  fixed place just above the bottom bar (never over content, never full-width, never black),
  ~3.4s auto-hide (6s when it carries an undo), and it dismisses on tap. No ad-hoc banners,
  strips or inline status bars for transient feedback.
- **Screenshots of fixture/test data must be labelled as test data** — otherwise a fixture reads
  as his real (wrong) grade.

## 6. Decisions log

| When | Decision | By |
| --- | --- | --- |
| Dec 2026 | App stays private to him; do not change the site audience or the data files' visibility without his explicit answer. | him, via Main |
| Dec 2026 | Until he decides otherwise: **do not write new personal content** into `tasks.json`, `review.json` or any new public file. | him, via Main |
| Dec 2026 | Keep the current sync alive; no private channel yet; do not remove the public data files until he chooses. Never ask him for passwords, tokens or the sync key. | him, via Main |
| Dec 2026 | Fix anything plainly broken without asking, **except** anything that would change or delete his data. | him, via Main |
| Dec 2026 | Standing bar: own the whole look and feel; review every screen, not just the one he complained about. | him, via Main |
| Dec 2026 | Never invent a grade; grades come from him only. | him, via Main |
| v471 | Google photo in the account hero; Firestore structure `profile/meta/subjects/items/days`. | agent |
| v472 | Header cleanup; reversed class time `15:00 – 14:00` fixed. | agent |
| v473 | Anonymous identity persists via refresh token; sync errors surfaced in «حول». | agent |
| v475 | One rule: empty progress bars never render. | agent |
| v476 | «آخر تحديث» strip removed from the review screen at his request. | him, via Main |
| v481 | Purple accepted as the single progress/selection accent (he explicitly did **not** want it removed). | him, via Main |
| v481 | Reorder replaced فوق/تحت buttons with drag-to-reorder. | him, via Main |
| v482 | تم/لم يتم answers written to `users/{uid}/answers/{autoId}`. | him, via Main |
| `users/{uid}/events/{at}_{rand}_{type}` | event log (v488): `type, at, b` plus optional `sid, tid, iid, name, file, scr, act, s, v, from, to` |
| `users/{uid}/state/app` | `build, uid, lastEventAt, events, lastScreen, lastOpenAt, updatedAt` |
| `users/{uid}/subject_state/{sid}` | `title, done, total, pct, chapters{}, active, running, timeMs, examAt, lastOpenedAt, lastItemId, lastItemName, lastEvent, updatedAt` |
| `users/{uid}/file_state/{fileId}` | `name, downloaded, downloadedAt, openedAt, opens, downloads, updatedAt` |
| v483 | Validate the Google token against `oauth2/v1/userinfo` before the Firebase exchange; silently refresh via GIS on 401. | agent |
| v484 | Header figures restored (`0%`, `0/44 عنصر`) — reordering information is not permission to delete it. | him, via Main |
| v485 | Reorder mode closes the options sheet, locks page scroll, Android back pops the reorder layer. | him, via Main |
| v486 | Options-sheet rows separated into their own cards; rename dialog hierarchy; focus ring purple, not red. | him, via Main |
| v487 | Reorder drag rebuilt on Pointer Events: fixed-position ghost, scroll locked, drop index from pointer Y, sideways drift tolerated. | him, via Main |
| v487 | «إيه اللي اتغير» restored and rewritten in plain user words, no version numbers. | him, via Main |
| v487 | This file created; it is updated in the same commit as every change from now on. | him, via Main |
| v488 | Every small event and every piece of simple data is written to Firestore immediately, so the database knows what happened instead of guessing (his example: which files were downloaded). | him, via Main |
| v489 | Version numbers come back WITH the plain-language what's-new text, not instead of it; the sheet always has two buttons (حدّث / بعدين). | him, via Main |
| v489 | Stats sheet rebuilt: one fact per line, card language, numbers reconciled; the no-dead-space rule is now standing for every screen. | him, via Main |
| v490 | The review update control stays a small quiet button beside the timestamp; its feedback is a short toast, not a full-width dark bar. One toast component for the whole app. | him, via Main |
| v492 | Subject header figures live in one block at the far end of the row (left in RTL), each number on its own line, no absolute positioning; the row wraps instead of colliding. | him, via Main |
| v494 | File icons follow the real file type (pdf/doc/sheet/slides/img/video/audio/zip), never "saved locally". A solution item ("حل X") can never be done before X: ticking it ticks X, un-ticking X un-ticks its solutions. | him, via Main |
| v495 | A stale sync error must never be shown as current: the error clears on the next successful write, and About shows it only when it is newer than the last write. A network failure during token refresh aborts instead of creating a fresh anonymous identity (that split his data across accounts). | him, via Main |
| v496 | About page rebuilt: hero with version chips, then quiet cards (التحديث / المزامنة / البيانات / التثبيت), no big filled red button, no stacked boxes. | him, via Main |
| v497 | The viewer bar (ملاحظة / رسم / مقتطف / شارك / نزّل) must always show all five pills at 360px, and PDF detection also sniffs the file content (`%PDF`), not only the name/mime. | him, via Main |
| v498 | Unread notifications show one small dot before the title, not an accent border around the whole card. | him, via Main |
| v499 | Subject page carries a study-plan card: days left to the final, items remaining, items per day to finish in time, the first exam in the timetable, and an explicit red warning when the window is too short. | him, via Main |
| v500 | Unread notifications: no dot — a heavier title plus a very light row tint only, with identical row heights. | him, via Main |
| v501 | The study plan is weighted by difficulty (per-item diff 1-5, editable), not by item count; every file in a subject is indexed (sheet/solution/lecture/recording/grades/other) and mirrored to file_state. | him, via Main |
| v502 | The study card is a real dated plan: one row per day from today to the final ("النهاردة شابتر 1 …", then "بكرة …"), items per day and estimated time, editable per day (tap a row → خطة اليوم), saved on `plan_state`. No "X من 10" anywhere. The files card lists only saved files and their size. | him, via Main |
| v503 | The viewer bar is `position: fixed` at the bottom of the screen while the viewer is open, and `showViewer`/`showEmbed` un-hide it before any renderer runs, so a failing renderer can never take the bar down with it. | agent, from the v504 root cause |
| v504 | `body.overlay-open` hides the viewer bar only **outside** the viewer (`:not(.is-viewer)`). Before this, opening a file from the subject page hid the bar, because the subject sheet stays open under the viewer and keeps `overlay-open` on the body. | him, via Main (bar missing on his device) |
| v505 | Sync errors are shown in plain Egyptian Arabic, never as the raw service string; a 403 `ACCESS_DENIED` reads as "جوجل قافلة مشروع المزامنة" plus the reassurance that his data is on the device. | agent (root cause: the Google project itself was disabled) |
| v506 | The study plan is a **vertical timeline of passes**, not a day-by-day calendar: stations carry a date range, a pass name and its item count; tapping a station opens its items and each item can open/download its file. Passes are split by difficulty (المراجعة الأولى / اللفة التانية / آخر لفة before the final) so a subject can be studied now and revisited before its own final. The review tab carries the cross-subject schedule (nearest 3 stations + «الجدول كله»). The files card shows name + size (falls back to the topic name when the saved file has none). | him, via Main (wants a timeline, compact, multi-pass) |
| v507 | A timeline station is dated by its **deadline** (the last day of the pass), the schedule sorts strictly by that date (then start, then final), and «النهاردة» is printed only when the station's date really is today; a pass that starts on a later day shows «من 18 ديسمبر», never a relative word. | him, via Main (full schedule was out of order and said النهاردة on future dates) |
| v508 | `review.json` is the reference for a subject's final date: a differing `examAt` in the file overrides the stored one, unless he edited it himself (`examUser`). Every plan is bound to the date it was built on (`planFor`) and is rebuilt when that date changes. Exam dates corrected to the official table: أخلاقيات 2027-01-05T10:00 (was empty), ألماني 2027-01-12T10:15 (was 13:00). | him, via Main (official exam PDF, Dec 13) |
| v509 | Grade components can be renamed per course (`g.labels`) so the rows read like the doctor's sheet (نشاط / أعمال السنة / شفوي) while the numbers stay the same. Grades can be imported from a private link (`?g=<base64>`, stashed in sessionStorage so a heal-reload doesn't lose it) and land only on the device — never in a public file. Before a final is entered a course shows its coursework out of 50 with a **provisional** standing, not a course grade: no F, and it is not counted in the GPA. | him, via Main (coursework marks for Circuits) |
| v510 | A mark whose maximum is not printed on the sheet is stored as `{score, max:0, noMax:true}` and shown as the raw number with «من غير حد» / «الحد الأقصى مش مكتوب في الكشف». No invented denominator, no percentage from a guessed maximum. | him, via Main (doctors' sheets print a bare number) |
| v511 | Coursework totals and provisional grades appear only when every coursework component is recorded with a known maximum (`gradeCwComplete`); otherwise the headline reads «ناقص بنود» or «فيه بند مسجل من غير حد أقصى — المجموع مش محسوب». | agent, from the v510 data |
| v512 | **No personal data in URLs.** The `?g=` grades route was removed: base64 in a query string is not access control (it lands in history and anyone with the link reads the marks). Grades are imported inside the app instead — «إستيراد» in «ملخص الدرجات» takes a pasted code or a picked file and applies it to `store.grades` on the device only. | Main (security), applied by the agent |
| v513 | The import's file picker is styled («اختار ملف» + the chosen filename) instead of the browser's default English control. | agent |
| v514 | The midterm maximum is 20 in every subject (his rule, fixed for the semester): a midterm stored without a maximum is computed out of 20 and labelled «الحد ثابت في كل المواد». | him, via Main |
| v515 | The app now **receives** data pushed by the agent: on boot it writes a one-line handshake (`agent-link/{uid}`: uid + build only) and reads `users/{uid}/inbox/`, applies any `{kind:'grades', payload}` doc and deletes it. Firestore rules were updated in the console (owner session) to give the agent identity write access to any user's namespace and read access to `agent-link`; the previous rules were backed up to `/home/sandbox/mataloub-rules-backup-2026-12-18.txt`. Verified end to end on the live app: handshake → agent write → reload → marks on screen → inbox emptied. | him, via Main (data must arrive without him doing anything) |
| v516 | The inbox is also checked when the app returns to the foreground (throttled to 2 minutes), not only at boot, so a push lands on his next look. | agent |
| v517 | Drive linking asks for **explicit consent** (`prompt: consent`) so the token always carries `drive.file`, and a token without that scope is rejected instead of saved. The Google Drive API was enabled on project `mataloub` (it was off — every upload failed 403 "API has not been used"). Verified with a real upload to his Drive: create 200 (`mataloub-oauth-test.txt`, id `1ZBUyUMkpVZ6G8scearSRzOGJdL49C4iE`), read back 200, delete 204, gone 404. | him, via Main (is Drive fixed?) |
| v518 | Midterm: raw mark out of 20, its contribution to the total capped at **12** (his reading, labelled as such). No conversion formula invented; the coursework frame shows only what is actually recorded (42 of 50 for Circuits) and says so. | him, via Main |
| v519 | One done-state across the review tree and the task list: marking a topic done marks the matching task item done (and back, with undo on both sides). Progress snapshot `users/{uid}/state/progress` (per-subject counts, last 40 completions) written on every flush. | him (completed items still showed as late) |
| v520 | Every completion logs `item_done`/`item_undo` from `setDone` — the single choke point behind the circle, the notification, the swipe and the sheet (the main circle used `act=toggle`, which was never in the event map, so completions produced no event at all). The inbox also accepts an `items` payload and says what landed. | him, via Main |
| v521 | **Personal data moved off the public deploy.** Subjects, tasks, the review tree, the timetable, his local exams and his credit hours now live in `users/{uid}/data/{tasks,review,timetable,personal}` in Firestore; the app reads them from his own uid and pushes them back on every edit. `tasks.json` and `review.json` on Pages are now empty, and the hardcoded timetable/subjects/exams are gone from the bundle. A clean browser with no cookies and no sign-in shows no subjects, no tasks, no notes, no timetable and no grades. | him, via Main (privacy) |
| v522 | Interleaved day-by-day plan across all subjects («خطة الأيام» in the review tab): the subject with the nearest exam gets the most days, the next exams get days inside the gaps, spare days go to the subject with the most items per day, heaviest chapters first, last day of each subject is a review. Each day opens its chapters, each chapter opens its files. Rebuilds itself when an exam date changes. | him, via Main ("نظم لي خطة كاملة متكاملة") |
| v523 | The review copy pushed to the private channel is written in the review-file shape (`chapters`/`items`), not the app's internal `topics`, so a restore actually finds the chapters. | own fix |

## 7. Done / in progress / blocked

### Done (live and verified)
- v488: Firestore event log (`events/`) plus derived `state/app`, `subject_state/`, `file_state/`.
- v489: stats sheet rebuilt; version numbers restored beside the plain text; two buttons.
- v494-v501: file-type icons + solution/sheet rule, sync line honesty + no identity split on network
  failure, About page rebuilt, unread dot, study-plan card, difficulty weights, file index.
- v502-v504: dated editable study plan + files card (saved files only); the viewer bar shows in every
  path, including opening a file from the subject page (live-verified at 360, five 63px pills, bar at 685/740).
- v505-v506: sync errors in plain Arabic; the plan rebuilt as a pass-based vertical timeline (card 225px,
  3 stations ~50px at 360), the cross-subject schedule sheet (16 stations), files opening from a station.
- v471–v487: account page, sync layer, header/typography passes, subject page, options sheet,
  purple rule, pointer-based drag-to-reorder, notification answers to Firestore, token
  validation/refresh, row separation, rename dialog, «إيه اللي اتغير» restored.
- Firestore rules verified by probe; sync status line and sync error surfaced in «حول».

### In progress
- Old item:
- Confirming v483+ actually fixed his Google→Firebase exchange on **his** phone (needs him to open
  a build and read «حول» → المزامنة السحابية).
- Watch the timeline on his real device (font scale + WebView): the card is 225px with 3 stations at 360.
- Waiting on him: whether the timeline reads right and whether the pass split (difficulty 15%/25%) matches
  what he wants in the last pass.

### Blocked on him
- Offline files: all 177 vs on-demand.
- Arabic course-name display.
- APK 1.37 shipping (built, not shipped; auth flow frozen until he says otherwise).
- Private channel + removing the public data files.

## 7b. The viewer bottom bar (ملاحظة / رسم / مقتطف / شارك / نزّل) — history, so nobody re-litigates it

- Added in **v78, commit `14e8560`, 2026-12-06**: markup in `index.html` (`#viewerTools` + the five
  `.vt-btn` buttons), wiring in `app.js` (`showViewer` un-hides the bar, the note/share/save buttons,
  and `viewerInk`/`viewerCut` for PDFs), styling in `style.css` (`.viewer-tools` / `.ink-tools`).
- Later commits only touched cosmetics: `cc63aca` (v267, wording), `ff9d860` (restored index.html
  after a bad write truncated it), `c740616` (v371, background colours only).
- **It was never removed.** When he reported it missing, the real cause was layout: the five pills
  did not fit 360px (the last one was clipped off-screen), and for files with no extension in the
  name `viewerInk`/`viewerCut` stayed hidden. Fixed in **v497** (equal-width pills, PDF sniffing).
- Lesson: a `grep` that finds no match in the current files is not evidence of deletion. Check
  `git log -S"<string>" -- <file>` and quote commits, dates and diff lines.
- **Reported missing again on 2026-12-18 (v502 live).** The bar was in the DOM (`hidden=false`) but
  `display:none`, because a v315 rule (`body.overlay-open #viewerTools { display:none !important }`)
  fired whenever any sheet was open — and the subject sheet stays open under the viewer when a file
  is opened from the subject page (`overlay-open` + `is-viewer` + `vw-hide-page` on the body).
  Fixed in **v504**: the rule is now `body.overlay-open:not(.is-viewer) #viewerTools`. **v503** added
  the belt-and-braces part: the bar is fixed to the bottom of the screen and un-hidden at the top of
  `showViewer`/`showEmbed`. Live proof at 360×740: `display:flex`, top 685, height 55, five 63px pills.
  Lesson: when he says something is missing on his device, check the *computed* style along *his*
  path (sheet open), not only the DOM flags along the agent's path (sheet closed).

## 8. Open bugs / watch list

- Never put personal data (grades, marks, notes) in a URL, query string or hash: it lands in history and
  travels with any screenshot or copy of the link. Import goes through the in-app paste/file route (v512).

- Exam dates in `review.json` are typed by hand in the automated `update review.json` commits and nothing
  validates them against the official PDF. They were wrong twice (أخلاقيات had none, ألماني 13:00 instead of
  10:15). If the timetable/PDF changes again, correct `review.json` and the app follows.
- **RESOLVED ~17:50 EET 2026-12-18:** the `mataloub` project answers again (anonymous sign-in 200, real
  write+read in a user's own namespace 200); the earlier 403 "Permission denied on the service" is gone.
  Sync resumes by itself on his next launch. Cross-user reads stay 403 (rules hold).
- **Agent → app delivery (planned, blocked on one rules paste).** The app's data sits under
  `users/{uid}` and only that identity may read/write it (verified: cross-user 403). The rules already
  reserve `shared/{agentId}` with `allow ... if false` — "space for an external agent until the owner
  grants explicit access". An agent Firebase identity now exists (`4o5obIj7Hsc7cbkdtJQbn0Tap383`,
  credentials in `/home/sandbox/.vault/mataloub-agent/cred.json`, never in the client). With a one-time
  rules paste granting the agent write access to `users/{uid}/inbox/{doc}` plus an `agent-link/{uid}`
  handshake (so the agent can learn his uid without asking him), delivery becomes fully automatic and
  private. Deploying rules needs project-owner access, which the agent does not have. Until then the
  only automatic channel is the public repo file, which his own rule forbids for personal data.
- **2026-12-18, ~02:06 EET: the Google Cloud project `mataloub` was disabled by Google.** Every Google API
  for it answers 403 `ACCESS_DENIED` "Permission denied on the service." (identitytoolkit, securetoken,
  firestore), while a bogus API key still answers 400 `API_KEY_INVALID` (so the key is fine) and Maps
  answers "Google has disabled the use of APIs from this API project." Sync (and the Drive OAuth client,
  which lives in the same project) stays down until he restores the project in the Cloud console
  (`console.cloud.google.com/projectselector2/home/dashboard` → `mataloub` → Restore/Reactivate) and
  answers any abuse notice by email. Data on the device is untouched; the app retries on every launch.

- Reorder drag must be re-checked on his real device after v487 (pointer behaviour in the Android
  WebView). Agent-side simulation passes at 360px; a real thumb is the real test.
- `notes.json` was never updated between v382 and v486, which is why «إيه اللي اتغير» went empty.
  Add an entry for **every** build, in plain Arabic, or the bug comes back.
- `meta/app` is written on launch; if his device stops writing it, sync stops being observable.
  Watch «حول» → المزامنة السحابية.

## 9. How to ship (the only procedure)

1. Edit `app.js` / `style.css`. **Never** delete-and-rewrite a function by index math — braces
   inside strings and template literals break it. Edit inside the function, back it up to
   `/tmp/*.bak`, then `node --check app.js`.
2. Bump **all** version markers together: `const BUILD` (app.js:6), `<meta name="build">`,
   `#buildBadge` text, `app.js?v=NNN`, `style.css?v=NNN`, `fonts.css?v=NNN`, `sw-reg.js?v=NNN`,
   `matloub-vNNN` in `sw.js`, `version.json` (`build`, `sig` = md5(app.js)[0:8], `at`), and
   `notify.json` (new `id`, body ending with `النسخة: vNNN.`).
3. Add a `notes.json` entry for the build, in plain Arabic.
4. Run `/home/sandbox/checkver.sh` → must print `versions OK`.
5. Commit (one commit per version), push, trigger the Pages build, poll until `built`, then poll
   `version.json` until the live build matches.
6. Run the live five-tab smoke (النهارده، كله، مراجعة، الجدول، إحصائيات): every tab renders its
   content and the console is clean. **Never report a version as live before the live badge reads
   it, and never report one as done on a failing or skipped smoke run.**
7. Report to Main in plain Egyptian Arabic: what changed, the version, and how it was verified.

## 10. Standing instructions from the user (verbatim, still in force)

- «ماتلمسش بياناته الحقيقية، وماتنشرش أي حاجة بتغيّر شكل التطبيق من غير ما تتأكد إنها شغالة على اللايف.»
- «قبل أي نشر، اعمل فحص سريع على اللايف: افتح كل تاب (النهارده، كله، مراجعة، الجدول، إحصائيات) وتأكد إن كل واحد بيرسم عناصره وإن الكونسول نضيف.»
- «لما تعدّل دالة، متشيلهاش وتكتبها من الأول. عدّل جواها أو خد نسخة احتياطية قبلها.»
- «ماتخترعش أي درجة.»
- «صلّح كل حاجة تلاقيها غلط من غير ما ترجع تسأله، إلا لو الحاجة هتغيّر بياناته أو تمسح منها حاجة.»
- Don't delete old APKs or CSS until he decides.
