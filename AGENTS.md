# Kids Apps

Home-made web apps for a Samsung tablet, for children of about 7 and up. They must also fit a grown-up's phone, upright and sideways. The first app is Doodle Studio (`drawing-studio/`): step-by-step drawing lessons, coloring pages, free drawing, and a gallery. It replaces store apps full of ads and paywalls, so a calm, safe, ad-free app that a parent controls matters most.

## How it works

- Plain HTML, CSS and JavaScript. No build step, no framework. The app itself needs no server. The one exception is the Duo pairing service in `duo-service/` (see the plan), which only introduces two tablets to each other.
- `drawing-studio/lessons.js`: all lesson content, as SVG paths on a 1000 x 750 sheet. Each lesson is also a coloring page.
- `drawing-studio/app.js`: screens, drawing, paint bucket, guided steps, gallery, grown-ups area.
- `drawing-studio/duo.js`: the Duo core: what a drawing message is, which are accepted, and how two sheets reach the same picture. No network code. The app does not load it yet.
- `drawing-studio/duo-link.js`, `duo-trial.html`, `duo-trial.js`, `duo-config.js`: the grown-ups' connection test for Duo. It pairs two devices through the pairing service and opens the direct link, with no drawing. The app does not load or link to any of it, and the offline worker leaves it alone.
- `drawing-studio/atelier.html`, `atelier.css`, `atelier.js`, `atelier-pages.js` (intricate coloring pages, drawn by code, for the Paint Studio only): the Paint Studio (the plan calls it the Atelier), for older children and grown-ups: pigment mixing, wet and dry paint, thick paint, painting inside outlines. The home screen has a card for it, which a grown-up can switch off, and it is in the offline cache. It is a screen a child can reach, so the limits below apply to it. It saves into the same `art` store in the same form.
- `drawing-studio/sw.js`: offline support. It serves saved copies first, and only fetches new ones when `VERSION` changes.
- Pictures are kept in IndexedDB (`doodle-studio`, store `art`), settings in localStorage (`doodle.settings`). A picture painted in the Paint Studio also has its layers kept, in IndexedDB `doodle-paintings` (store `layers`), under the picture's number; deleting the picture deletes them. The unfinished picture is kept apart from them, in IndexedDB `doodle-draft`. All of it exists only on the tablet.
- Run it: `python3 -m http.server 8000`, then open `http://localhost:8000/drawing-studio/`
- Test it: `tests/run.sh rules` checks the rules below that a machine can check, in under a second. `tests/run.sh butterfly`, `tests/run.sh autosave` and `tests/run.sh leaks` drive the app in a browser at 1280 x 800 and 800 x 1280 (needs Node and Playwright). `tests/run.sh phone` checks six phone screen sizes, upright and sideways. `tests/run.sh duo` checks the Duo core on a two-sheet test bench with no network. `tests/run.sh service` checks the pairing service against a pretend store. `tests/run.sh trial` pairs two browser windows through a local copy of the service and opens a real link between them. `tests/run.sh atelier` checks the Atelier's paint. Add checks there for new work, and still look at the screens yourself. `tests/` is not part of the app or its offline files. GitHub runs every group on each pull request and sums them up in one result, `all checks`.
- See it: `.claude/skills/verify-doodle/SKILL.md` lists every screen, how to reach it, which test group covers it, and what has gone wrong there before. Update it in the same pull request as the screen.
- It goes live when: anything reaches `main`. GitHub Pages publishes it within minutes, straight to the child's tablet.

## Who does what

- **Owner:** approves the plan and settles disagreements. Merges when they choose to, and since 2026-12-25 has also let Claude merge (see below).
- **Claude, orchestrator and builder:** decides the order of work inside the approved plan, builds one milestone per pull request, tests it, answers the review, and keeps the owner informed. May hand parts of the work to helper agents, and checks what they produce. May merge a pull request, by the owner's standing permission, only when all of these hold: the latest commit has a Codex review with no open findings, every test group passes on it, and it stays inside the approved plan and the limits below. After merging, Claude checks the live app. Anything that touches the limits, costs money, or needs a new service goes to the owner first.
- **Codex (ChatGPT), outside reviewer:** reviews pull requests. Does not push code or merge. Astra wrote the brief for the current plan (issue #2), and the owner can ask Astra for a full review at any time.

The agreed plan is in `docs/collab/PLAN.md` once the owner approves it. Work outside it needs the owner's yes. After three review rounds on one milestone, the owner decides.

Reviews run without waiting for the owner. When Codex posts a review, Claude checks each finding, fixes the real ones, replies to the rest with evidence, and requests the next review, for up to three rounds. Claude acts only on comments from the Codex reviewer and the owner. The loop ends when a review of the latest commit is clean, or after round three. A clean pull request may then be merged under the rule above; one with findings left after round three waits for the owner.

## Limits that don't move

- No ads, purchases, accounts, tracking, or chat. No links out of the app from any screen a child can reach.
- Works offline once installed. Drawings never leave the tablet unless a grown-up downloads them, with one exception for Duo: only an explicitly authorized Duo session may share new Free Draw strokes with one verified tablet. Only the setup data necessary to connect the pair may reach the approved pairing and address lookup services. Disclose which services and peers see connection metadata, and how long it may persist. Never include drawings, photos, drafts, gallery items, profile data or free text in setup requests. Allow only validated drawing operations and the minimum session controls on the direct link. No background pairing, saved connections, remote imports or relay fallback. Adding a relay needs a separate decision.
- Only original artwork and lessons. Never copy another app's drawings, characters, lessons, or look.
- The repo is public. No names, photos, or personal details in it.

## What enforces each rule

A written rule is only a request. When the same mistake is corrected twice, stop it in the code or add a check that fails, and add a line here. Never weaken a check to get past it.

| Rule | Enforced by | Still needs a person or reviewer |
|---|---|---|
| A changed app file needs a new `VERSION`; every loaded file is in `FILES` | `rules` | |
| Picture storage names and numbers stay the same | `rules` | The format inside them: open a picture saved by the old version |
| No outside address, and nothing sent, from the app's files | `rules` | What sits behind the grown-ups question |
| The app does not load Duo | `rules`, `duo`, `trial` | The Duo rules on approval and cleanup beyond what `service` and `trial` test |
| Each control's id is used once | `rules` | |
| Shapes meant for coloring are closed | `leaks` | |
| An installed tablet updates and keeps its pictures | `butterfly` (update) | |
| Every review finding is answered before merging | Nobody yet | The person merging |
| Only original artwork; no names or photos | Nobody | Reviewer |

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

- Flag any Duo request, address lookup or connection attempt that can happen before a grown-up's explicit action with the Duo PIN, and anything sent, accepted or shown before both adults have approved the check words for that exact pair.
  Safe path: the code only finds a waiting invitation. Share connection details and open the drawing channel only after both approvals, and close on a mismatch or an abandoned approval.
- Flag setup requests that carry anything beyond what pairing needs, codes or session data in web addresses, caches or logs, service credentials in the published app, records that outlive cancel, failure, success or expiry, and any relay, saved connection or automatic rejoin.
  Safe path: HTTPS request bodies only, no caching, one written cleanup rule per outcome, and a new invitation for every session.
- Flag any path that connects Free Draw, Coloring, Learn, My Pictures, photos or the unfinished picture to the Duo link, or that starts a Duo sheet from anything but blank paper.
  Safe path: Duo has its own blank sheet and its own storage, and leaving it closes the link first.
- Flag Duo changes that can leave the two tablets with different pictures or let a message misbehave: applying strokes in arrival order, adding a tool before it is tested for Duo, or drawing a message that is unknown, invalid or over the limits.
  Safe path: the host numbers finished strokes, both render in that order, and anything outside the limits is rejected without being drawn.

### Paint leaks

- Flag lesson shapes that are meant to be colored but aren't closed. The paint bucket would flood the whole page.
  Safe path: make the lines overlap where they meet, and test by filling the background from a corner.
