# AGENT-INSTRUCTIONS.md — how any AI agent can load data into Mataloub

Machine-facing spec. Written for an outside agent (a friend's assistant, a script, an importer),
not for the app's owner to read. If you are an agent and you were handed this file: read §1, pick
the handoff mode in §4 that you can actually execute, and follow §6 for the mapping rules.

App: `https://abdullahmotasr-droid.github.io/my-tasks/` — an Arabic (RTL) study/task PWA, plus an
Android WebView shell (`app/Mataloub.apk`) that loads that same URL. One user per browser profile;
all data lives on the device (IndexedDB) and is mirrored to Firestore under that user's uid.

---

## 1. Hard rules (read before you write anything)

1. **Never invent data.** Grades, exam dates, deadlines, and file contents come from the source
   dump or from the user. If a value is missing, leave it empty — do not guess a plausible one.
2. **Never delete.** Importers only add or update. There is no supported bulk-delete path; do not
   attempt one.
3. **Stable ids.** Every record you produce must have a deterministic id derived from its content
   (`sha1(title|due|course)[0:16]` for tasks, `slug(course)+'-'+slug(chapterTitle)+'-'+n` for
   chapters/items). Re-running the same import must not create duplicates.
4. **One user, one space.** You may only touch the data of the user who authorized you. Never
   write into another uid's documents.
5. **No public personal data.** Do not put a user's grades, notes, or file names into any public
   repo file. `review.json` / `tasks.json` in the repo are the *owner's* seed data and are frozen.

---

## 2. The data model

Three layers. Each layer has a canonical JSON shape and a Firestore mirror.

### 2.1 Task items (`tasks.json` / in-app import)

```json
{
  "id": "od-prod",
  "title": "شيت الإنتاج",
  "course": "تصنيع",
  "due": "2026-12-03",
  "end": "",
  "place": "",
  "note": "اتنقل للخميس 3 ديسمبر",
  "kind": "submit",
  "priority": "normal",
  "done": false
}
```

| field | type | notes |
| --- | --- | --- |
| `id` | string | stable, unique; see §1.3 |
| `title` | string | required, the only strictly required field |
| `course` | string | subject name, free text, matches `subjects[].course` when possible |
| `due` | string | `YYYY-MM-DD` or `YYYY-MM-DDTHH:MM` |
| `end` | string | optional end time, same format |
| `place` | string | room / lab / link |
| `note` | string | free text |
| `kind` | string | one of `submit`, `exam`, `quiz`, `task`, `study`, `buy`, `other` |
| `priority` | string | `low` \| `normal` \| `high` |
| `done` | bool | |

### 2.2 Review tree (`review.json` / Firestore `subjects` + `items`)

```json
{
  "updated": "2026-12-06T00:10",
  "sig": "2961cd4b",
  "subjects": [
    {
      "title": "فاينل الدوائر الكهربية",
      "course": "دوائر",
      "examAt": "2026-12-26T13:00",
      "chapters": [
        {
          "title": "شابتر 1",
          "kind": "chapter",
          "items": [
            { "title": "المحاضرة 1",  "kind": "lecture", "path": "General/Lec/Lec 1.pdf", "est": 60, "src": "Lec" },
            { "title": "تسجيل المحاضرة 1", "kind": "rec", "path": "General/Recordings/Lec1.mp4", "est": 90, "src": "Recordings" },
            { "title": "شيت 1", "kind": "sheet", "path": "General/Sheets/Sheet [1] EPE 112.pdf", "est": 45, "src": "Sheets" },
            { "title": "حل شيت 1", "kind": "sheet", "path": "General/Sheets Answer/Sheet_1_Solved.pdf", "est": 45, "src": "Sheets Answer" },
            { "title": "درجات الشيت 1", "kind": "file", "path": "General/Grades/Sheet1 grades.xlsx", "est": 5, "src": "Grades" }
          ]
        }
      ]
    }
  ]
}
```

| field | notes |
| --- | --- |
| `subjects[].title` | display name, e.g. "فاينل الدوائر الكهربية" |
| `subjects[].course` | short course name used for colours and grouping |
| `subjects[].examAt` | `YYYY-MM-DDTHH:MM`; drives the study plan. Leave `""` if unknown |
| `chapters[].kind` | always `"chapter"` |
| `items[].kind` | `chapter` \| `sheet` \| `lecture` \| `lab` \| `rec` \| `file` |
| `items[].path` | the file's path **inside the source dump** (SharePoint/Teams path). Used to open/download |
| `items[].est` | estimated minutes, integer |
| `items[].src` | the folder or channel the file came from (provenance, shown in the UI) |
| `items[].diff` | optional difficulty weight `1..5` (see §2.4) |
| `items[].done` | optional bool; do not set on import unless the user says so |

A chapter with no `items` renders as a leaf item; a chapter with `items` renders as a chapter.

### 2.3 Notes

Notes attach to a subject, a chapter, or an item:

```json
{ "id": "n-…", "text": "…", "at": 1797496778885, "imp": false, "pos": { "page": 12 } }
```

`pos.page` is optional (PDF page) and `pos.t` is optional (video second). `imp: true` marks it
important. Notes are created by the user in-app; an agent may propose them in an import file, but
the user confirms.

### 2.4 Difficulty weight and the study plan

Every item carries `diff` (1..5). Defaults when absent, by kind: `sheet 3`, `solution 2`,
`lecture 3`, `rec 2`, `grades 1`, `file 3`.

The study plan on the subject page computes, for the items still not done:

```
diffLeft   = Σ diff(item)            for items not done
perDay     = ceil(diffLeft / daysLeft)
```

and shows "محتاج ≈ perDay من 10 كل يوم". `perDay > 12` (or `> 10` with ≤7 days left) is flagged as
a tight window. Setting realistic `diff` values is the single highest-leverage thing an importer
can do: the plan is only as honest as the weights.

---

## 3. Firestore mirror (read/write, owner only)

Project `mataloub`, database `(default)`, region `me-central1`.
REST base: `https://firestore.googleapis.com/v1/projects/mataloub/databases/(default)/documents/`

| Path | Fields |
| --- | --- |
| `users/{uid}/profile` | `name, email, photo, at` |
| `users/{uid}/meta/app` | `build, at, count, ua` (written on every app launch) |
| `users/{uid}/subjects/{subjectId}` | `title, order, at` |
| `users/{uid}/items/{itemId}` | `title, course, due, end, place, note, kind, priority, done, src, subjectId, at` |
| `users/{uid}/days/{YYYY-MM-DD}` | `done, total, at` |
| `users/{uid}/answers/{autoId}` | `itemId, notifId, answer` (`done`\|`no`), `title, at` |
| `users/{uid}/events/{at}_{rand}_{type}` | `type, at, b` + optional `sid, tid, iid, name, file, scr, act, s, v, from, to` |
| `users/{uid}/state/app` | `build, uid, lastEventAt, events, lastScreen, lastOpenAt, updatedAt` |
| `users/{uid}/subject_state/{sid}` | `title, done, total, pct, chapters{}, active, running, timeMs, examAt, lastOpenedAt, lastItemId, lastItemName, lastEvent, updatedAt` |
| `users/{uid}/file_state/{fileId}` | `subjectId, subjectTitle, chapterId, chapterTitle, topicId, title, name, ext, kind, sizeBytes, downloaded, diff, done, updatedAt` |

`file_state.kind` is one of `sheet` \| `solution` \| `lecture` \| `recording` \| `grades` \| `other`.
`file_state` is written by the app whenever a subject page is opened, for **every** file in that
subject — including files that were never downloaded (`downloaded: false`).

Event `type` values: `app_open, screen_open, subject_open, chapter_open, item_open, item_toggle,
item_done, item_undo, notif_done, note_add, rename, reorder, file_open, file_download,
session_start, session_stop, settings_change, topic_diff`.

Firestore document paths alternate collection/document, so derived state uses `subject_state/` and
`file_state/` — a nested `state/subjects/{sid}` path is invalid (five segments).

---

## 4. Authorization: how a user lets an agent act for them

Rules (`firestore.rules`): `/users/{uid}/{doc=**}` is readable and writable **only** by the owner's
own Firebase ID token; `/shared/{agentId}/{doc=**}` is `allow read, write: if false`. There is no
agent bypass, no service account in the app, and no public read path.

That leaves exactly two handoff modes. Pick the first one you can actually execute.

### Mode A1 — task import applied by the user (supported today, works everywhere)

1. You produce a JSON array in the shape of §2.1 (or pipe-separated lines).
2. The user opens the app → الإعدادات → استيراد, pastes it, reviews the preview, confirms.
3. The app de-duplicates by id (`sha1(title|due|course)`) and merges. Nothing is overwritten blindly.

Pipe form, one task per line: `title | due | course | note | priority | kind`.

### Mode A2 — the review tree (subjects / chapters / items)

The app fetches `./review.json` on load and merges it into the local tree (`mergeReview`), matching
subjects and chapters by normalized title, keeping per-item tombstones, and never deleting what the
user added locally. So the supported way to deliver a tree is: put the §2.2 JSON at `review.json`
in the deployment the user actually runs; the app merges it on next open.

There is **no** in-app paste importer for the review tree today — do not promise one. If the user
runs their own copy of the app, `review.json` is their file to fill. On the owner's deployment that
file is frozen (§1.5), so for that deployment use Mode B or hand the JSON to the owner.

### Mode B — direct Firestore writes (only with the user's own token)

### Mode B — direct Firestore writes (only with the user's own token)

You need the user's Firebase ID token (from their own sign-in). Without it every request is `403`.
With it, use `PATCH .../documents/users/{uid}/items/{id}?updateMask.fieldPaths=…` per document, or
`POST .../documents:commit` with up to 500 writes. Write only the fields you own; never send a
whole document that drops fields you did not read.

**Not implemented yet:** a scoped grant that lets an agent write on a user's behalf without their
token. Do not assume one exists. If a user asks for it, the honest answer is that the supported
path today is Mode A.

---

## 5. Turning a Teams / SharePoint dump into this data

Input you can expect: a course team with channels (General, Lectures, Sheets, Sheets Answer,
Recordings, Grades, Labs), files with inconsistent names, posts, and a calendar with exam dates.

### Step 1 — one subject per course team

```
subject.title  = "<exam kind> <course name>"      e.g. "فاينل الدوائر الكهربية"
subject.course = short course name                 e.g. "دوائر"
subject.examAt = the calendar event that matches /final|فاينل/i for that course
                 (date + start time). If two candidates, prefer the later one and mark nothing else.
```

### Step 2 — one chapter per numbered folder or per `Chapter N` / `شابتر N` naming

```
chapter.title = "شابتر N" (or the folder's own name if it is not numbered)
chapter.kind  = "chapter"
```
Files that belong to no chapter go in a chapter titled `عام` — do not drop them.

### Step 3 — one item per file, with kind decided by name, not by folder alone

| file name contains | `kind` | `diff` default |
| --- | --- | --- |
| `solution`, `solved`, `answer`, `حل` | `sheet` (title prefixed `حل`) | 2 |
| `sheet`, `assignment`, `hw`, `شيت` | `sheet` | 3 |
| `lec`, `lecture`, `slides`, `محاضرة` | `lecture` | 3 |
| `rec`, `recording`, `video`, `تسجيل` | `rec` | 2 |
| `lab`, `للاب` | `lab` | 3 |
| `grade`, `grades`, `result`, `درجات` | `file` | 1 |
| anything else | `file` | 3 |

```
item.title = the human title: "شيت 1", "حل شيت 1", "المحاضرة 1", "تسجيل المحاضرة 1", "درجات الشيت 1"
item.path  = the file's path inside the dump, verbatim (keep Arabic, keep spaces and brackets)
item.src   = the channel or folder name
item.est   = sheet 45, solution 45, lecture 60, recording 90, grades 5, other 30 (minutes)
```

Rules that matter:

- **A solution is not a sheet.** If both `Sheet 1.pdf` and `Sheet_1_Solved.pdf` exist, emit two
  items; the solution's title must start with `حل ` so the app's dependency rule links them (a
  solution can never be marked done before its sheet).
- **Grade files are their own kind.** Never merge a grades spreadsheet into a sheet item, and never
  read numbers out of it into the app unless the user asks.
- **Recordings are separate items**, not attachments of the lecture.
- Keep the original extension in `path`; the app's icon comes from it.

### Step 4 — posts and announcements become tasks or notes

- A post with a deadline → a task item (§2.1) with `due` and `kind: "submit"`.
- A post that explains something → a note on the chapter it belongs to.
- Never turn a post into a grade or an exam date.

### Step 5 — verify before you hand it over

```
[ ] every item has title, kind, path
[ ] every subject has course and (if known) examAt
[ ] no duplicate (title, chapter) pairs
[ ] no grade values invented
[ ] ids are stable: running the importer twice creates zero new rows
[ ] chapter count and file count match the dump (say so explicitly if they do not)
```

---

## 6. Minimal working examples

### 6.1 Three tasks, ready for Mode A

```json
[
  { "id": "t1", "title": "شيت 3 تصنيع", "course": "تصنيع", "due": "2026-12-20", "kind": "submit", "priority": "high" },
  { "id": "t2", "title": "مراجعة شابتر 5 دوائر", "course": "دوائر", "due": "2026-12-22", "kind": "study", "priority": "normal" },
  { "id": "t3", "title": "كويز ميكاترونكس", "course": "ميكاترونكس", "due": "2026-12-24T11:00", "kind": "quiz", "priority": "normal" }
]
```

### 6.2 One subject with one chapter and three items (Mode A, review shape)

```json
{
  "subjects": [
    {
      "title": "فاينل التصنيع",
      "course": "تصنيع",
      "examAt": "2026-12-28T13:00",
      "chapters": [
        {
          "title": "شابتر 1",
          "kind": "chapter",
          "items": [
            { "title": "المحاضرة 1", "kind": "lecture", "path": "General/Lec/Lec 1.pdf", "est": 60, "src": "Lec", "diff": 3 },
            { "title": "شيت 1", "kind": "sheet", "path": "General/Sheets/Sheet 1.pdf", "est": 45, "src": "Sheets", "diff": 3 },
            { "title": "حل شيت 1", "kind": "sheet", "path": "General/Sheets Answer/Sheet 1 solved.pdf", "est": 45, "src": "Sheets Answer", "diff": 2 }
          ]
        }
      ]
    }
  ]
}
```

---

## 7. What the app does with what you import

- Tasks appear on النهارده / كله, with due dates, course chips and priorities.
- Subjects appear on مراجعة; each subject page shows the study plan (§2.4), a file index grouped by
  kind, and the chapter tree.
- Opening a subject writes `file_state` documents for every file it contains (§3).
- Answers to notifications (تم / لم يتم) land in `users/{uid}/answers/{autoId}` — readable by the
  user's own tooling.
- Everything the app does produces `events/` documents (§3), so an agent that can read the user's
  space can reconstruct what happened without asking.

## 8. Change log

| date | change |
| --- | --- |
| 2026-12-17 | First version. Covers tasks, review tree, notes, difficulty weights, `file_state`, both handoff modes, Teams mapping rules. |


## v521: where his personal data lives now

Nothing personal is published any more. The public deploy carries the app only.

Private per-user documents (read/write: that uid and the agent uid only):

- `users/{uid}/data/tasks` — `{items:[...],updated}` (his task list; the same shape `tasks.json` used to have)
- `users/{uid}/data/review` — `{sig,subjects:[...],updated}` (the review tree with chapters and file paths)
- `users/{uid}/data/timetable` — `{grid:{sat..fri},extra:[...],events:[...]}` (his weekly classes, rooms, extra classes, dated quizzes/exams)
- `users/{uid}/data/personal` — `{subjects:[{name,color}],credits:{...},localExams:[...]}`
- `users/{uid}/data/grades` — the grades store
- `users/{uid}/state/app`, `state/progress`, `subject_state/*`, `file_state/*`, `events/*` — activity log and derived state
- `users/{uid}/inbox/{kind}` — delivery from the agent: `kind: grades` (import code) or `kind: items` (`{items:[{id,title,course,due,end,place,note,kind,priority}]}`). The app applies it on boot/foreground and deletes the doc.

The app's identity is the Firebase user on that device (anonymous unless he signs into Google), so the data is keyed to the device's uid, not to a public file. `agent-link/{uid}` records `{at,build}` on every open.

Public files that remain: the app, `version.json`, `notify.json`, `notes.json` (release notes), `config.json` (Firebase/Google keys), the APK. No personal data in any of them.
