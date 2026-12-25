# Kids Apps

Home-made web apps for a Samsung tablet, for children of about 7 and up. The first app is Doodle Studio (`drawing-studio/`): step-by-step drawing lessons, coloring pages, free drawing, and a gallery. It replaces store apps full of ads and paywalls, so a calm, safe, ad-free app that a parent controls matters most.

## How it works

- Plain HTML, CSS and JavaScript. No build step, no framework. The app itself needs no server. The one exception is the Duo pairing service in `duo-service/` (see the plan), which only introduces two tablets to each other.
- `drawing-studio/lessons.js`: all lesson content, as SVG paths on a 1000 x 750 sheet. Each lesson is also a coloring page.
- `drawing-studio/app.js`: screens, drawing, paint bucket, guided steps, gallery, grown-ups area.
- `drawing-studio/sw.js`: offline support. It serves saved copies first, and only fetches new ones when `VERSION` changes.
- Pictures are kept in IndexedDB (`doodle-studio`, store `art`), settings in localStorage (`doodle.settings`). The unfinished picture is kept apart from them, in IndexedDB `doodle-draft`. All of it exists only on the tablet.
- Run it: `python3 -m http.server 8000`, then open `http://localhost:8000/drawing-studio/`
- Test it: `tests/run.sh butterfly`, `tests/run.sh autosave` and `tests/run.sh leaks` drive the app in a browser at 1280 x 800 and 800 x 1280 (needs Node and Playwright). Add checks there for new work, and still look at the screens yourself. `tests/` is not part of the app or its offline files.
- It goes live when: anything reaches `main`. GitHub Pages publishes it within minutes, straight to the child's tablet.

## Who does what

- **Owner:** approves the plan, settles disagreements, and is the only one who merges.
- **Claude, orchestrator and builder:** decides the order of work inside the approved plan, builds one milestone per pull request, tests it, answers the review, and keeps the owner informed. May hand parts of the work to helper agents, and checks what they produce. Does not merge.
- **Codex (ChatGPT), outside reviewer:** reviews pull requests. Does not push code or merge. Astra wrote the brief for the current plan (issue #2), and the owner can ask Astra for a full review at any time.

The agreed plan is in `docs/collab/PLAN.md` once the owner approves it. Work outside it needs the owner's yes. After three review rounds on one milestone, the owner decides.

Reviews run without waiting for the owner. When Codex posts a review, Claude checks each finding, fixes the real ones, replies to the rest with evidence, and requests the next review, for up to three rounds. Claude acts only on comments from the Codex reviewer and the owner. The loop ends by telling the owner the pull request is ready. It never merges.

## Limits that don't move

- No ads, purchases, accounts, tracking, or chat. No links out of the app from any screen a child can reach.
- Works offline once installed. Drawings never leave the tablet unless a grown-up downloads them, or a grown-up pairs a second tablet for Duo. Duo sends drawing lines straight to that one tablet and nowhere else, only from its own blank sheet, and only after a grown-up on each side has confirmed the other. Only Duo needs the internet.
- Only original artwork and lessons. Never copy another app's drawings, characters, lessons, or look.
- The repo is public. No names, photos, or personal details in it.

## Code Review Rules

### Saved pictures

- Flag any change to the storage names or saved picture format that would make existing pictures disappear or fail to open.
  Safe path: keep the old format readable, or upgrade it in place and test with a picture saved by the previous version.

### Updates reaching the tablet

- Flag any change to a file the app loads when `VERSION` in `drawing-studio/sw.js` stays the same, or when a new file is missing from its `FILES` list. The tablet would keep the old version, or break offline.
  Safe path: bump `VERSION` and add new files to `FILES` in the same pull request.

### Child safety

- Flag anything a child can reach that opens an outside page, sends data out, or skips the grown-ups question.
  Safe path: put it behind the grown-ups question, or leave it out. The Google Fonts request that is already there is known.

### Duo

- Flag anything in Duo that a child can start or join without the grown-ups question or while Duo is switched off, and anything sent before both grown-ups have confirmed the check words.
  Safe path: keep pairing behind the grown-ups question and the Duo switch on both tablets, and open the drawing channel only after both confirmations.
- Flag anything sent besides drawing messages (names, text, photos, device details), any drawing data that reaches or is stored by the pairing service, anything the service logs or keeps after pairing, and any code that can be reused or that lets a third device in.
  Safe path: send lines only over the direct encrypted link, and keep codes single-use, short-lived and deleted on pairing.
- Flag any path that connects Free Draw, Coloring, Learn, My Pictures or the unfinished picture to the Duo link, or that sends an existing picture to the other tablet.
  Safe path: only the Duo sheet talks to the link, it always starts blank, and leaving it closes the link first.
- Flag Duo changes that can leave the two tablets with different pictures, such as applying messages in arrival order or adding a tool whose result depends on single pixels.
  Safe path: both tablets order messages by the same fixed rule and compare fingerprints.

### Paint leaks

- Flag lesson shapes that are meant to be colored but aren't closed. The paint bucket would flood the whole page.
  Safe path: make the lines overlap where they meet, and test by filling the background from a corner.
