# Plan: teach independent drawing

Approved by the owner on 2026-12-24. The full brief, with the build notes and "Done when" checks for each milestone, is [issue #2](https://github.com/abdulrahmanibrahim2101/kids-apps/issues/2). That brief decides if the two differ. One milestone per pull request. Who merges is set in `AGENTS.md`, and only there.

| # | Milestone | What the child notices | Status |
|---|---|---|---|
| 1 | "Let me try" on Butterfly | She draws a wing herself and invents a butterfly nobody else has | Merged. Waiting for the owner to watch it used on the tablet |
| 2 | Trustworthy Save, one unfinished picture | She can stop halfway and come back | Merged |
| 3 | Bucket and saved picture agree | Ears, rainbow bands and stripes take their own colors, and the saved picture matches the screen | Merged |
| 4 | Two cat poses | A familiar cat can look sleepy or ready to spring | Not started |
| 5 | Moonlit garden scene | She makes a picture with a story | Not started |
| 6 | Progress through her own pictures | She sees earlier attempts and tries a new idea | Not started |

## Before milestone 4

The owner tries milestone 1 on the real tablet with the child, without coaching, and says what happened. That decides how quickly help fades in the new lessons.

## Assumptions until the owner says otherwise

- She can draw simple shapes and faces from memory.
- Favorite subjects are animals and little stories.
- She uses both finger and S Pen.
- She likes a mix of inventing and careful coloring.
- New pictures stay switched off in Grown-ups until the owner enables them.

# Plan: Duo, and tools the owner likes in other drawing apps

This paragraph is history: it records how the plan came about. For where things stand, read the table under "Order of work".

Proposed on 2026-12-25 at the owner's request. Astra reviewed the first version and asked for changes (verdict: changes needed). This version follows that review: who is verified and how, a precise privacy exception, one agreed order for marks, Duo kept apart from personal artwork, a connection trial on the real networks early, and smaller pull requests. Merging this file is the owner's approval. Nothing here is built yet.

## Order of work

Lessons come first for learning: milestone 4 (cat poses), then 5 (garden scene), then 6 together with T3 (offline drawing ideas). Duo runs alongside in the small steps below, starting with the pieces that prove two homes can connect at all.

## Duo: two family members draw one picture from two tablets

The first version is deliberately small: one blank sheet and one crayon each.

### The rule that changes

`AGENTS.md` gets this exception, and nothing wider:

> Only an explicitly authorized Duo session may share new Free Draw strokes with one verified tablet. Only the setup data necessary to connect the pair may reach the approved pairing and address lookup services. Disclose which services and peers see connection metadata, and how long it may persist. Never include drawings, photos, drafts, gallery items, profile data or free text in setup requests. Allow only validated drawing operations and the minimum session controls on the direct link. No background pairing, saved connections, remote imports or relay fallback. Adding a relay needs a separate decision.

### Who is on the other side

- The multiplication question only deters a child. It does not prove an adult. Duo therefore has its own lock: a Duo PIN that a grown-up sets in Grown-ups on that tablet. Limit: a child who learns the PIN can start Duo, so the PIN is asked fresh for every session and can be changed.
- Duo is off on a tablet until a grown-up switches it on, and stays hidden from the child while it is being tested.
- The 6-digit code only finds a waiting invitation. It does not admit anyone. The first device to claim a code may be the wrong one.
- When a device claims the code, both tablets show the same check words before any connection details are shared with the other side. The words come from both tablets' link keys, exchanged so that the pairing service cannot forge a match. The two adults compare the words over the call or conversation they already trust, and each approves.
- Each approval is a small setup message to the pairing service, tied to that exact pair. The service releases the connection details only once it holds both approvals, so each tablet learns of the other's approval from the service and no direct link exists before then. The link must then prove the same keys, or it closes. No drawing is sent, accepted or shown until both have approved. A mismatch, a refusal or an abandoned approval closes everything.
- An invitation can produce at most one verified pair. Even a valid stroke can spell a message, which is why the person is verified and not only the device count.
- A visible "Drawing together" marker and a one-tap Stop button stay on both tablets. Stop closes the link and clears anything waiting to be sent. Rejoining needs a new invitation. Reload, sleep and going back to solo drawing never restart sharing.

### What is shared, with whom, for how long

| Who | What they see | How long |
|---|---|---|
| The other, verified tablet | New crayon strokes on the Duo sheet, the few session controls, and this tablet's network address (a direct link reveals it) | During the session |
| The pairing service (owner's Vercel account) and its store | The code, the link keys, and the connection description, which contains network addresses | Until pairing succeeds, fails, is cancelled or expires. Each case has a written cleanup rule |
| Vercel and the store provider | Their own request records, such as time, address and path | Whatever their settings keep. This is checked and written down in D2a before any promise is made |
| The address lookup (STUN) server | The tablet's network address and protocol details | Outside our control. Named to the grown-up |

- Setup requests never contain drawings, photos, drafts, gallery items, names or free text.
- Codes, session tokens and connection descriptions go in HTTPS request bodies only: never in web addresses, caches or app logs. Responses are not cached and bodies are not logged.
- Service credentials stay on the service, never in the published app.
- No Duo request, address lookup or connection attempt happens before a grown-up's explicit action. The service worker's offline fallback must not answer or cache Duo requests.
- No relay. If two networks cannot connect directly, Duo says so and ordinary drawing carries on. A relay would change who carries the traffic and needs a separate decision by the owner.
- The grown-up is shown this list in plain words before the first session.

### One picture when both draw at once

- One tablet, the host, numbers every finished stroke for both. A stroke shows at once as a preview on the tablet that draws it, and both tablets render finished strokes in the host's order. Where two colors cross, both tablets show the same one on top.
- Strokes use fixed paper coordinates and state their color and width outright.
- The rules cover duplicates, gaps in the numbering, a stroke interrupted halfway, and previews still waiting when someone saves.
- Limits on message size, points per stroke, coordinate range, allowed tools, drawing rate and queued data. Anything unknown, invalid or too large is rejected without being drawn, and cannot freeze the app.
- First version: opaque crayon only. Paint bucket, eraser, Start over, rainbow and any textured brush stay out of Duo until each is tested separately. Solo tools are unchanged.
- Undo is hidden in the first Duo trial, because today's Undo restores the whole sheet and would remove the partner's marks. Taking back only your own stroke comes later, by replaying the agreed history.

### Kept apart from her own artwork

- Duo has its own blank sheet and its own storage. Both sides start blank after both have approved. Neither side can start from a photo, a gallery picture, a lesson or an existing draft.
- The app has one slot for the unfinished picture. Duo must not use or disturb it: a solo draft survives entering and leaving Duo and stays on its own tablet.
- Each side can save its own copy. There is no shared delete, and nothing drawn later in solo mode is ever sent. A new session never sends old marks.
- If the link drops, each side keeps and can save what it has.

### Milestones

| # | Milestone | What it is | Status |
|---|---|---|---|
| D1 | Two sheets, one order | A local prototype inside the tests: two canvases exchanging Free Draw crayon strokes, with the host's numbering. Tests for crossed strokes, order and duplicates. Solo drawing, saving and Undo stay exactly as they are. No network | Merged |
| D2a | Pairing service | The service in `duo-service/` with a managed Redis store from the Vercel Marketplace: single atomic claim of an invitation, expiry, quotas, cleanup and a check of what is logged. It handles no drawing data. Created on the owner's Vercel account only when the owner says so | Merged. Deployed on 2026-12-25, with the owner's yes, as the project `doodle-duo` on the owner's Vercel account, from the reviewed code (the build checks the files against their hashes). It has no store yet, so it refuses every pairing |
| D2b | Connection-only trial | Adults only: pair, compare check words, approve, see "connected", cancel and time out, on the two real networks. No drawing. This comes before D1 is taken any further, because two windows on one computer do not show that the two homes can connect | In review. The test page is built and works between two browser windows. The test page is merged. The service is deployed (see D2a) and must not be deployed again. One setup step remains, and only the owner can do it: connect an Upstash Redis store to the `doodle-duo` project in the Vercel dashboard. After that Claude redeploys, tests a pairing against it, and checks what Vercel and Upstash log. Then the trial on the two real networks can be run. Until the Duo PIN exists (D3b), no service address is published: the owner types it into the test page on each device, each time, and it is not kept |
| D3a | Draw together | Two blank sheets, a crayon each at the same time, the connection marker, Stop, losing the link, and saving a local copy. Still hidden from the child | Not started |
| D3b | Release | The Duo switch and PIN in Grown-ups, and the real-device checks. Switched on for the child only after the owner accepts the result. Other tools arrive later, one tested change at a time | Not started |

### Decisions taken from the review

1. **Undo:** hidden in the first Duo trial.
2. **Joining:** both start blank after mutual approval. A solo draft is kept separately.
3. **Polling:** yes, while pairing only. It starts at one second and slows while waiting, with one request at a time per tablet, and stops on cancel, success, timeout or when the app goes to the background. The handshake timer starts when a partner claims the invitation, and is two minutes, not one, so that two adults have time to compare the check words aloud, and the host's waiting screen agrees with the invitation's expiry.
4. **Storage:** managed Redis through the Vercel Marketplace, such as Upstash. Short-lived records, one atomic claim per invitation, and separate private credentials for host and joiner after pairing. Limits on creating, guessing and polling, per invitation, per source and overall. A cap on rooms and on payload size. The same plain refusal for every unusable code. If the limiter or the store fails, new joins are refused. Rate-limit records are kept apart from session records.

### Done when

- [ ] No Duo request, address lookup or connection attempt before a grown-up's explicit action. Checked in lessons, the gallery and offline startup, apart from the existing font request
- [ ] A wrong first claimant, a cancelled approval, mismatched check words, two claimants at once and old session credentials all lead to no drawing being exchanged. One invitation gives at most one verified pair
- [ ] No code or session data in web addresses, caches or app logs. The providers' retention and the expiry of abandoned records are checked and written down
- [ ] Two tablets on the intended separate networks connect, and a failed direct connection is also tried. Recorded: the outcome, the time to connect and the delay of remote marks. For the pilot, of 20 strokes in each direction at least 19 appear on the other tablet within half a second
- [ ] Crossing colors drawn at the same moment, duplicate messages, an interrupted stroke and a disconnect during Save: both sides agree on finished strokes and overlap colors once in step, each keeps and can save its own work, and a fresh session never sends old marks
- [ ] Stop works at once on either side. Reload, sleep and returning to solo drawing do not restart sharing. Invalid or oversized messages never draw and never freeze the app
- [ ] An existing solo draft survives entering and leaving Duo, stays local, and never reaches the other tablet or the pairing service. Saved pictures still open offline

## Tools the owner likes in PENUP

Ideas only. No artwork, lessons or look is copied from any other app.

| # | Milestone | What the child notices | Status |
|---|---|---|---|
| T3 | Drawing ideas | Built together with milestone 6: an offline idea to try, and redraw challenges such as "draw this cat jumping the other way" | Not started |
| T2 | New brushes, one at a time | First a marker, or a pastel for shadows. Each brush is its own small change | Not started |
| T1 | Draw on a photo | Put off for now, as is the spray brush. If it returns: the photo is chosen behind the grown-up lock, the owner decides whether the photo itself is kept in saved pictures and drafts, and photos never enter Duo | Deferred |

Left out on purpose: posting drawings, comments, followers and any other social feature. Full layers and moving parts of a drawing stay out for now, as the first brief decided.

# Plan: the Atelier, a painting studio for older children and grown-ups

Proposed on 2026-12-25 at the owner's request: real brushes, layers, painting inside an outline or freely, colors that mix like paint, wet paint that blends and dry paint that doesn't, the depth of thick paint, and a calmer, grown-up look. Merging this file is the owner's approval of the direction. The child's studio stays as it is, beside it.

## What already exists (step A0, a prototype)

`drawing-studio/atelier.html`, not linked from the child's app. It works offline in the sense that it fetches nothing, but it is not yet in the offline cache.

- **Pigment mixing.** Wet colors mix the way pigments do: blue and yellow make green, red and white make pink, opposites make greys.
- **Wet and dry.** Every spot has a dry coat and a wet coat. A brush stirs only the wet coat, picks paint up and carries it. Dry paint is only covered. Paint dries slowly, quickly, or stays wet; "Dry" dries it at once.
- **Thick paint.** Brushes leave ridges, lit from the upper left, and wet paint shines.
- **Seven tools:** oil brush, palette knife, watercolor, soft pastel, ink pen, blender, scraper.
- **Inside the lines.** On any coloring page a stroke can be kept inside the shape it starts in, or painted freely.
- Fifteen named pigments, picking a mixed color back off the canvas, undo, saving into My Pictures.

Still true after A1 to A7: the paint is worked out on the processor, and speed and feel on the real tablet, with the S Pen and a resting hand, are untested. Measured in a browser slowed four times, a redraw of the whole sheet takes about 140 ms.

## Milestones

| # | Milestone | What the painter notices | Status |
|---|---|---|---|
| A0 | Prototype paint engine | Everything listed above | Merged |
| A1 | Layers | Up to four sheets of paint: add, hide, reorder, fade, merge, delete. The brush works on one and never disturbs the others; each has its own wet and dry paint. The outline is its own layer and can be hidden. A saved painting keeps its layers, hidden ones too, and "Keep painting" in My Pictures opens it again as it was. Pictures saved before this open as before | Merged |
| A2 | Comfort | Two fingers zoom and move the sheet and never paint; Fit brings it back. The pen's pressure sets how much paint. A hand resting on the glass while the pen is in use is ignored. Undo keeps up to thirty strokes, fewer when they were very large (a 120 MB budget). Not yet: pen tilt, and speed on the real tablet (moving the paint to the graphics chip if needed), which needs a trial on the tablet first | Merged |
| A3 | Color | A mixing tray where dabs mix like paint and the mix can be painted with; the last eight colors used; up to twelve kept colors that stay on the device; any color through the device's own chooser. Thin see-through glazes move to A4 with the other brushes | Merged |
| A4 | More brushes | Sixteen in four groups. New: flat, fan and detail brushes, a sponge, a see-through glaze, a marker, a spray, charcoal and a pencil. Not yet: settings for each brush beyond size, paint and wetness, and watercolor that runs and blooms on wet paper | Merged |
| A5 | Light and surface | Where the light comes from, how strongly thick paint shows, matte, satin or glossy, and canvas, linen, smooth or rough paper. They are part of the painting: saved with it and restored when it is opened | Merged |
| A6 | Pages for grown-ups | Four intricate pages for the Paint Studio only, each drawn by this project's own rules: a mandala, star tiles, a leafy branch and waves. Not yet: more pages, and a reference photo beside the canvas that never leaves the device | Merged |
| A7 | A place in the app | A calm entry to the Atelier from the home screen, open to the child too, the Atelier in the offline cache, a way back that a child can find, and words a seven-year-old can read. A grown-up can switch the card off, and coloring pages they hid stay hidden there | Merged |
| A8 | Keepsakes | Replay a painting stroke by stroke, and export it at full size | Not started |

## Decided by the owner (2026-12-25)

1. **Beside, not instead.** The child's bright studio stays as it is, and the Atelier sits beside it, for now.
2. **She may use it too.** The Atelier is open from the home screen, not behind the grown-ups question. So everything in it must keep to the limits for screens a child can reach: nothing leaves the tablet, and no links out.
3. **Brainstorm with the reviewer.** The questions in `docs/collab/ASTRA_BRAINSTORM_ATELIER.md` are put to Codex on the pull request, and the answers shape the order below.

The order taken was A7, A1, A2, A3, A4, A5, A6, each reviewed by Codex and merged by Claude under the owner's standing permission of 2026-12-25. That permission is now paused; `AGENTS.md` says who merges.

## Rules that stay

Nothing in the Atelier is sent anywhere. No accounts, no sharing, no purchases. Only original pages and brushes: ideas may come from other painting apps, artwork and look may not. Saved pictures already on the tablet must keep opening. Duo stays on its own sheet with a crayon, and is not connected to the Atelier.

## Waiting for the owner (as of 2026-12-26)

- **Try the Paint Studio on the real tablet and phone.** Everything in it has been checked only in a desktop browser at tablet and phone sizes. What to look for: whether the brush keeps up with a finger and the S Pen; whether a resting hand leaves marks; whether two-finger zoom feels right; whether the pen coming near while two fingers are on the glass stops the zoom; and whether the pen coming near while a finger is down to pick a color cancels the pick. The last two were wrong on main until pull request #27 and are only checked with made-up pointer events.
- **Add the database for the pairing service.** This is the one remaining setup step. The service is already deployed as `doodle-duo` on the owner's Vercel account; do not create it again. It refuses all pairing until an Upstash Redis store is connected to that project in the Vercel dashboard (Storage, Create Database, Upstash for Redis, connect to `doodle-duo`). Until then the Duo connection trial (D2b) cannot be run.
- **The brainstorm with Astra.** Codex on GitHub only reviews; it will not answer `docs/collab/ASTRA_BRAINSTORM_ATELIER.md` from a comment. It needs a Codex task started by the owner.
- **The child with "Let me try".** Milestone 4 still waits for what the owner sees.

## Next, without the owner

First, already in review: pull request #27, which makes deleting a picture and its layers coordinated and recoverable (the picture first, an honest answer if that fails, and a sweep for layers left without a picture), with tests for both failures. No further gallery work before it is merged.

Then: A8 (replaying a painting stroke by stroke), the rest of A4 (settings for each brush, watercolor that runs on wet paper), the rest of A6 (more pages, a reference photo beside the sheet). Exporting a painting at full size belongs behind the grown-ups question, like the app's existing download.
