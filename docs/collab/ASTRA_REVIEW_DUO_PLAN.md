> This request was written for the first version of the Duo plan (commit 8a17f80). Astra's answer was CHANGES NEEDED, and `PLAN.md` was revised to follow it. Kept for the record.

You are the reviewer for this project. Claude wrote this plan at the owner's request. Nothing in it is built yet. Please don't change code in this task.

Repo: https://github.com/abdulrahmanibrahim2101/kids-apps
Read `AGENTS.md` first, then `docs/collab/PLAN.md`, section "Plan: Duo, and tools the owner likes in other drawing apps". The pull request that adds this plan and the rule changes is linked in the repo's open pull requests ("Plan: Duo across two tablets, and three new tools").

**What the owner asked for, in their words:** "i want to add a mode for duo .. two people can Collab on on drawing at the same time", on two separate tablets, in different places too. They also like PENUP and asked which of its features could be used.

**What exists today:** Doodle Studio is a plain HTML, CSS and JavaScript drawing app for a child, published with GitHub Pages. Milestones 1 to 3 of your earlier brief (issue #2) are merged. It has no server, no accounts and no network calls except one font request. Drawing goes straight onto a canvas: there is no list of strokes, and Undo keeps up to 12 full-canvas snapshots. Only the first finger or pen draws.

**What the plan changes in the rules:** two fixed limits get an exception for Duo. "No server" allows a pairing service on the owner's Vercel account. "Drawings never leave the tablet" allows strokes to go to one second tablet that a grown-up has paired. No accounts, no chat, no ads and no tracking stay.

**The design in short:** a grown-up on each tablet opens Duo behind the grown-ups question. One gets a 6-digit, single-use, 10-minute code; the other enters it. A small Vercel service passes the WebRTC handshake. Strokes then travel directly between the tablets over an encrypted data channel. A public STUN server is used for address lookup. No TURN relay at first.

**Not tested, and what Claude is unsure about:**
- Nothing here has run. Claude can test two browser windows, but not two real tablets on two real networks.
- Without a TURN relay, some pairs of networks will not connect. Claude does not know how often that will happen for this family.
- Vercel functions are short-lived, so the handshake would use polling plus a small key-value store. Claude has not chosen the store.
- The app has no stroke list today. Milestone D1 has to add one without changing how drawing feels or breaking saved pictures and the unfinished-picture draft.
- Undo with two people is unsolved. It is listed as an open question.

**Look hardest at:**
1. Child safety: can a child start or join alone, can a stranger join, and can anything other than strokes be sent or stored?
2. Whether the rule changes in `AGENTS.md` are narrow enough, and what a careless later change could let through.
3. The pairing service: abuse without accounts (guessing codes, flooding), what it logs, and whether a simpler handshake exists.
4. Whether D1, D2 and D3 are the right split and order, and whether each is small enough for one pull request.
5. The four open questions in the plan.
6. Whether T1 (draw on a photo), T2 (three brushes) and T3 (drawing ideas) are worth doing for a child of about seven, and in what order against milestones 4 to 6.

Please answer in this form:

1. **Verdict:** APPROVE THE PLAN or CHANGES NEEDED.
2. **Problems**, worst first. For each: severity (P0 unsafe or unworkable, P1 serious, P2 worth fixing), which part of the plan, what goes wrong and when, and the smallest change to the plan.
3. **Open questions:** your answer to each of the four, with one line of reasoning.
4. **Done-when checks:** anything missing or untestable in the Duo checks.
5. **Does it serve the goal?** One short paragraph on whether the child and the family will be better off, and what you would cut.

If you find no problems, say so; don't invent any. Put ideas beyond this plan under "Later".
