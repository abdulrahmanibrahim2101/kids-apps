# Duo pairing service

Introduces two tablets to each other for Doodle Studio's Duo. It never receives a drawing, and it has no logging call. The rules it follows are in `docs/collab/PLAN.md` and `AGENTS.md`.

Nothing here runs until the owner creates the project on Vercel. The published app does not call it yet.

## What it stores

| Record | Holds | Kept for |
|---|---|---|
| Invitation | the host's commitment to its link key, and the host's private token | 10 minutes, or until claimed |
| Claimed pairing | both link keys, the two approvals, the two connection descriptions (these contain network addresses), the joiner's private token | 2 minutes from the claim |
| Rate-limit counter | a salted hash of the caller's address or of a token, and a count | one window: 1 or 10 minutes. The per-token ones are deleted with the pairing |

A pairing is deleted at once when either side cancels, and as soon as both sides have confirmed they hold the other's connection description. Until then a description can be fetched again, so a lost answer does not strand a tablet. Anything abandoned expires by itself. Records are named after a random id, not the code; after a cancel the 6-digit code alone stays reserved until its time runs out, pointing at nothing. A request that is still on its way when a pairing is cancelled takes back whatever it wrote.

## Before it goes live: checks the owner and Claude do together

These are deliberately not done yet. The plan says no promise about retention is made until they are.

- [ ] Create the Vercel project from the `duo-service/` folder of this repository.
- [ ] Add a Redis store from the Vercel Marketplace (Upstash). It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Choose a region, and note whether the provider keeps backups or request logs, and for how long.
- [ ] Set `DUO_SALT` to a long random value, and `DUO_ALLOWED_ORIGIN` if the app's address ever changes.
- [ ] Look at one request in Vercel's runtime logs. Write down what Vercel records by itself (time, address, path, status) and how long the plan keeps it. Confirm no request body appears.
- [ ] Turn off anything that would add tracking: Web Analytics, Speed Insights, log drains.
- [ ] Put the findings in the table in `docs/collab/PLAN.md`, so the grown-up notice in the app says only what is true.

## After it is live

- [ ] Put the service's address in `drawing-studio/duo-config.js` (a pull request of its own, with a `VERSION` bump).
- [ ] Both grown-ups open `…/drawing-studio/duo-trial.html` on the two real networks and follow it. Write down: connected or not, the time to connect, and the delay.
- [ ] If the two networks cannot connect directly, say so in the plan. A relay is a separate decision for the owner.

## Test it

`tests/run.sh service` runs every rule against a pretend store and clock, with no network.
