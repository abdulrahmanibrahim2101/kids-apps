# Plan: teach independent drawing

Approved by the owner on 2026-12-24. The full brief, with the build notes and "Done when" checks for each milestone, is [issue #2](https://github.com/abdulrahmanibrahim2101/kids-apps/issues/2). That brief decides if the two differ. One milestone per pull request. Only the owner merges.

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

Proposed on 2026-12-25 after the owner asked for it, and revised the same day after the owner passed on Astra's review. The review asked for mutual adult verification, clear privacy guarantees, a consistent picture when both draw at once, personal drawings kept apart from Duo, and smaller milestones. Merging this file is the owner's approval. Nothing here is built yet. One milestone per pull request, in the order below unless the owner changes it.

## Duo: two people draw one picture from two tablets

Two devices, in the same home or in different places. Each person's lines appear on the other's screen as they are drawn, in that person's own color. Either side can save the picture to their own tablet.

### Rules for every Duo milestone

**A grown-up on each side, and they check each other.**

- Duo is switched off on a tablet until a grown-up turns it on in Grown-ups. It can be turned off again there at any time.
- Starting or joining needs the grown-ups question on that tablet, every time. A child alone cannot start or join.
- A code works once, for two devices, and expires after 10 minutes.
- After the tablets connect and before any drawing is sent, both show the same three check words, worked out from the encrypted link itself. Each grown-up confirms with the other, by voice or in person, that the words match, and taps to confirm. If either side does not confirm, nothing is sent and the link closes. This stops a stranger who guessed a code, and it means the pairing service cannot sit in the middle unnoticed.
- A dropped link is not rejoined silently. Pairing and the check words are done again.
- A visible "Duo is on" marker and a Stop button stay on screen for the whole session.

**What is shared, and what is not.**

- Sent to the other tablet, over the direct encrypted link (WebRTC data channel): drawing messages only. That is the tool, color, size and points of each line, and erasing. No names, no text, no photos, no device details, no chat.
- Seen by the pairing service: the code and the connection handshake, which includes both tablets' network addresses. It keeps them for at most 10 minutes, deletes them as soon as the two are paired, and keeps no log of them. It never receives a drawing message.
- Seen by the public address-lookup (STUN) server: each tablet's network address, and nothing else.
- No paid relay at first, so nothing passes through a third server. On some mobile networks a direct link is not possible, and Duo says so plainly.
- No accounts, no tracking, no analytics, in the app or in the service. The service accepts requests only from the app's own address and limits how fast codes can be tried.
- Before the first Duo session on a tablet, the grown-up is shown this list in plain words and must agree.

**One picture, even when both draw at once.**

- Every line is a message with its author and a number. Both tablets put all messages in the same order by one fixed rule, so where two lines cross, both tablets show the same line on top.
- A line shows at once on the tablet that draws it. If a message from the other side belongs before it, the tablet redraws from the agreed order when the line ends.
- The tablets regularly compare a short fingerprint of their message lists. If they differ, the lists are exchanged and both redraw.
- "The same picture" means the same messages in the same order. Soft edges may differ by a shade between different devices.
- The paint bucket is left out of the first Duo version. Its result depends on single pixels, which differ between devices, so two tablets could end with different pictures.
- Undo in Duo takes back only your own last line.

**Her own drawings stay her own.**

- Duo has its own blank sheet. Both sides always start blank. An existing picture is never sent to the other tablet, and My Pictures is never shared.
- The unfinished picture she was making before Duo is untouched, and is offered back as usual afterwards. Duo never opens on top of it.
- Only the Duo sheet is connected to the link. Leaving the Duo sheet closes the link first. Nothing drawn in Free Draw, Coloring or Learn is ever sent.
- A Duo picture reaches My Pictures on a tablet only when someone taps Save on that tablet. It is saved like any other picture.

### Milestones

| # | Milestone | What changes | Status |
|---|---|---|---|
| D1 | Lines as messages | In Free Draw, crayon, rainbow and eraser lines are also recorded as small messages. Replaying the messages on blank paper gives the same picture. No network. Nothing the child notices | Not started |
| D2 | Two authors, one order | The ordering rule, redraw, own-line Undo and the fingerprint check, proven with two pretend authors inside the tests. No network, nothing visible | Not started |
| D3 | The Duo sheet | A separate sheet with its own tools and its own storage, kept apart from her pictures and the unfinished picture. Reachable only through Grown-ups, and off by default. Still one tablet only | Not started |
| D4 | Pairing service | The small service in `duo-service/`: codes, the handshake, deletion, request limits, no logs. Tested on its own. Created on the owner's Vercel account only when the owner says so | Not started |
| D5 | Connect and check | Two tablets pair with a code and both grown-ups confirm the check words. The screen shows "connected" and nothing else is sent | Not started |
| D6 | Draw together | Lines travel over the link. Fingerprint check and repair, the Stop button, and a plain message when the other side leaves or the internet drops | Not started |
| D7 | Real-tablet trial | The owner tries two real devices in two places and says what happened. Decide then whether a relay is needed | Not started |

### Done when

D1 and D2:

- [ ] A drawing made of many lines, replayed from its messages onto blank paper, matches the original
- [ ] Two pretend authors drawing crossing lines at the same moment, with messages delivered late and out of order, end with the same message list and the same picture on both sides
- [ ] Undo removes only your own last line and leaves the other author's lines alone
- [ ] Free Draw feels the same as before, and saved pictures and the unfinished picture still work

D3:

- [ ] With Duo switched off in Grown-ups, no Duo button is visible anywhere
- [ ] Opening the Duo sheet with an unfinished picture waiting leaves that picture untouched and offered back afterwards
- [ ] The Duo sheet never shows, loads or lists her other pictures

D4 and D5:

- [ ] A wrong, used or expired code is refused with a plain message, and a third device cannot join
- [ ] After pairing, the service holds nothing about that code
- [ ] Nothing at all is sent on the link until both sides have confirmed the check words; if one side refuses, the link closes
- [ ] Neither side can start or join without the grown-ups question, and not at all when Duo is switched off

D6:

- [ ] Two browser windows show each other's lines within a moment, and both end with the same message list
- [ ] The messages sent contain only tool, color, size, points, author and number
- [ ] While the link is open, drawing in Free Draw, Coloring or Learn sends nothing, because leaving the Duo sheet has already closed the link
- [ ] If one side closes the app or loses the internet, the other keeps its picture, is told, and can save
- [ ] With the internet off, the rest of the app works and Duo explains why it can't start

D7:

- [ ] The owner has tried it on two real devices in two places and says what happened

### Still open

1. Which small store the pairing service uses for codes on Vercel. It must delete on pairing and after 10 minutes, and keep no log.
2. Whether a session should end by itself after a set time.
3. Whether the paint bucket can join Duo later, for example by sending the painted area instead of the tap.

## Tools the owner likes in PENUP

Ideas only. No artwork, lessons or look is copied from any other app.

| # | Milestone | What the child notices | Status |
|---|---|---|---|
| T1 | Draw on a photo | A grown-up picks a photo from the tablet. She traces or decorates it. The photo stays on the tablet, and is never available in Duo | Not started |
| T2 | Three more brushes | A marker, a soft pastel and a spray, next to the crayon and rainbow | Not started |
| T3 | Drawing ideas | A fresh idea to draw when she opens Free Draw, such as "a cat on a skateboard". Works offline. Overlaps milestone 6 | Not started |

Left out on purpose: posting drawings, comments, followers and any other social feature. Full layers and moving parts of a drawing stay out for now, as the first brief decided.
