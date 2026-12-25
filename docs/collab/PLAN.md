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

Proposed on 2026-12-25 after the owner asked for it. Merging this file is the owner's approval. Nothing here is built yet. These run alongside milestones 4 to 6 above, one per pull request, in the order the owner picks.

## Duo: two people draw one picture from two tablets

Two devices, in the same home or in different places. Each person's lines appear on the other's screen as they are drawn, in that person's own color. Either side can save the picture to their own tablet.

| # | Milestone | What changes | Status |
|---|---|---|---|
| D1 | Strokes as messages | Every line, paint fill and erase becomes a small message that can be replayed on another canvas and gives the same picture. No network yet. Nothing the child notices | Not started |
| D2 | Pairing service | A tiny service on the owner's Vercel account, kept in `duo-service/`. It hands out a 6-digit code and passes the connection handshake between two tablets. It never receives a drawing | Not started |
| D3 | Duo in the app | A grown-up starts Duo on one tablet and gets a code. A grown-up enters it on the other. Then both draw together in Free Draw | Not started |

Agreed limits for Duo:

- Both tablets open Duo behind the grown-ups question. A child alone cannot start or join.
- A code works once, for two devices, and expires after 10 minutes.
- The tablets talk directly to each other, encrypted (WebRTC data channel). The pairing service sees the code and the two network addresses for about a minute, and stores nothing afterwards.
- Only drawing messages are sent: no names, no text, no pictures of people, no chat.
- To find each other across the internet, each tablet asks a public address-lookup (STUN) server for its own address. That server learns the address and nothing else.
- No paid relay at first. On some mobile networks a direct link is not possible, and Duo will say so plainly. A relay is added only if the owner hits this and asks.
- Everything else in the app still works offline. Only Duo needs the internet.
- First version: Free Draw only, two people only. Undo in Duo is decided in D1 (see the open questions).

Done when, for D3:

- [ ] Two browser windows paired with a code show each other's lines within a moment, and both end with the same picture
- [ ] A wrong, used or expired code is refused with a plain message, and a third device cannot join
- [ ] If one side closes the app or loses the internet, the other keeps its picture, is told, and can save
- [ ] With the internet off, the rest of the app works and Duo explains why it can't start
- [ ] Nothing is sent before a grown-up has answered the grown-ups question on that tablet
- [ ] The owner has tried it on two real devices in two places and says what happened

Open questions for review:

1. Undo in Duo: hide it, or let each person take back only their own last line?
2. What should happen to the picture on the joining tablet: start blank, or receive the picture so far?
3. Is polling the pairing service every second for a minute acceptable, or is a different handshake better on Vercel?
4. Which storage should the pairing service use for codes, and how is abuse limited without accounts?

## Tools the owner likes in PENUP

Ideas only. No artwork, lessons or look is copied from any other app.

| # | Milestone | What the child notices | Status |
|---|---|---|---|
| T1 | Draw on a photo | A grown-up picks a photo from the tablet. She traces or decorates it. The photo stays on the tablet | Not started |
| T2 | Three more brushes | A marker, a soft pastel and a spray, next to the crayon and rainbow | Not started |
| T3 | Drawing ideas | A fresh idea to draw when she opens Free Draw, such as "a cat on a skateboard". Works offline. Overlaps milestone 6 | Not started |

Left out on purpose: posting drawings, comments, followers and any other social feature. Full layers and moving parts of a drawing stay out for now, as the first brief decided.
