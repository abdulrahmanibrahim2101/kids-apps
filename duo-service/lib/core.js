/* Duo pairing service: the rules. It introduces two tablets to each other and nothing else.
   It never receives a drawing. It keeps no log: there is no logging call anywhere in this service.

   One pairing, step by step. Every request is a POST with a JSON body; nothing is ever put in a web address.
     invite   host   {commit}                -> {code, token}     commit hides the host's link key for now
     claim    joiner {code, key}             -> {token, commit}   only the first claim of a code succeeds
     reveal   host   {token, key, nonce}                          must match the commit made before the claim
     poll     either {token}                 -> what this side may know so far
     approve  either {token}                                      the adult has compared the check words
     offer    either {token, sdp}                                 accepted only after both have approved
     done     either {token}                                      "I have the other side's description"
     cancel   either {token}                                      wipes the pairing at once

   The check words are worked out on the tablets from the code and both link keys. Because the host is
   bound to its key before it learns the joiner's, this service cannot pick keys that give matching words.

   What is kept, and for how long (seconds):
     a waiting invitation      WAIT  from invite
     a claimed pairing         TALK  from the claim, whatever happens
     everything is deleted at once on cancel, and as soon as both sides have said "done". Until then
     a description can be fetched again, so a lost answer does not strand a tablet. Whatever is left
     simply expires.
     Rate-limit counters hold a salted hash (of the caller's address, or of a token) for one window,
     apart from pairings. The per-token ones are deleted together with the pairing.
     After a cancel the 6-digit code stays reserved until its time runs out. It points at nothing by then.

   Two requests can arrive at the same moment. The record "commit" is what makes a pairing exist:
   cancel deletes it first, and every writer checks it again after writing and takes its own records
   back if the pairing has gone meanwhile. So nothing written by a request in flight outlives a cancel.
*/
'use strict';
const crypto = require('crypto');

const WAIT = 600, TALK = 120;
const LIMITS = {
  body: 12000,                                   // characters in one request
  sdp: 10000,
  createPerSource: [5, 600],                     // invitations per source in 10 minutes
  createOverall: [60, 600],                      // and for everyone together: also caps open invitations
  guessPerSource: [10, 600],                     // claims per source
  guessOverall: [120, 60],
  pollPerToken: [150, 60],
  requestsPerSource: [600, 60],                  // everything else, per source
};
const KEY = /^sha-256 ([0-9A-F]{2}:){31}[0-9A-F]{2}$/;   // a WebRTC certificate fingerprint
const HEX64 = /^[0-9a-f]{64}$/, HEX32 = /^[0-9a-f]{32}$/, CODE = /^\d{6}$/;
const PARTS = ['commit', 'htok', 'claim', 'keyj', 'reveal', 'okh', 'okj', 'sdph', 'sdpj', 'goth', 'gotj'];
// A connection description is plain text lines starting with "v=0". Anything else is not one.
const SDP = /^v=0\r?\n[\x20-\x7e\r\n]*$/;
// every field must be text of exactly the expected shape: a list or an object that merely prints like it is refused
const is = (v, re) => typeof v === 'string' && re.test(v);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const NO = { status: 404, body: { error: 'no' } };          // the one answer for anything that can't be used
const BUSY = { status: 429, body: { error: 'slow' } };
const DOWN = { status: 503, body: { error: 'later' } };
const ok = (body = {}) => ({ status: 200, body: { ok: true, ...body } });

/* store: an object with async cmd(...args) that runs one Redis command and returns its reply, and
   async multi([[...], [...]]) that runs several as one transaction and returns their replies.
   salt: a secret from the environment, so stored counters never hold a readable address. */
function createCore({ store, salt, random = n => crypto.randomBytes(n) }) {
  // Records are named after a random pairing id, never after the code. The code only points at the id,
  // so cleaning up one pairing can never touch another that was later given the same code.
  const k = (id, part) => `duo:inv:${id}:${part}`;
  const codeKey = code => 'duo:code:' + code;
  const get = (id, part) => store.cmd('GET', k(id, part));
  const alive = async id => !!await get(id, 'commit');
  // an approval is stored as a mark of the claim it was given for, and counts for no other
  const pairMark = claim => claim ? sha('pair|' + claim).slice(0, 16) : '';
  const bothApproved = async id => { const [c, a, b] = await Promise.all([get(id, 'claim'), get(id, 'okh'), get(id, 'okj')]); const m = pairMark(c); return !!m && a === m && b === m; };
  const pollKey = token => 'duo:rl:poll:' + sha(salt + '|' + token).slice(0, 24); // never the token itself
  // write one record of a pairing; if the pairing was cancelled meanwhile, take it back. extra: more keys to take back
  async function put(id, part, value, { nx = false, extra = [] } = {}) {
    const ttl = Math.max(1, await store.cmd('TTL', k(id, 'commit')));
    const args = ['SET', k(id, part), value]; if (nx) args.push('NX'); args.push('EX', ttl);
    if (await store.cmd(...args) !== 'OK') return false;
    try {
      if (await alive(id)) return true;
      await store.cmd('DEL', k(id, part), ...extra);
      return false;
    } catch (e) { // could not find out whether the pairing still exists: do not leave the record behind
      try { await store.cmd('DEL', k(id, part), ...extra); } catch {}
      throw e;
    }
  }
  // Delete every record of one pairing, both private tokens and their poll counters. The code itself is
  // left to run out: it now points at nothing, and stays reserved meanwhile so no new invitation gets it.
  const wipe = async id => {
    await store.cmd('DEL', k(id, 'commit')); // first: from here on the pairing does not exist for anyone
    const tokens = (await Promise.all([get(id, 'htok'), get(id, 'claim')])).filter(Boolean);
    await store.cmd('DEL', ...PARTS.map(p => k(id, p)), ...tokens.flatMap(t => ['duo:tok:' + t, pollKey(t)]));
  };

  // count one use; false when over the limit. Counters live apart from pairings and expire by themselves.
  // Counting and setting the expiry happen in one transaction, so a counter can never be left without an end.
  async function allow(key, [max, window]) {
    const [n] = await store.multi([['INCR', key], ['EXPIRE', key, window, 'NX']]);
    return n <= max;
  }
  const rl = (name, id) => `duo:rl:${name}:${id}`;
  async function who(token) { // -> { id, role } or null
    if (!is(token, HEX32)) return null;
    const v = await store.cmd('GET', 'duo:tok:' + token);
    if (!v) return null;
    const [id, role] = v.split('|');
    return { id, role };
  }

  const actions = {
    async invite(m, src) {
      if (!is(m.commit, HEX64)) return NO;
      if (!await allow(rl('create', src), LIMITS.createPerSource) || !await allow(rl('create', 'all'), LIMITS.createOverall)) return BUSY;
      const token = random(16).toString('hex'), id = random(12).toString('hex');
      for (let tries = 0; tries < 8; tries++) {
        const code = String(random(4).readUInt32BE() % 1000000).padStart(6, '0');
        // NX: a code that is in use, or still running out, is never handed out twice
        if (await store.cmd('SET', codeKey(code), id, 'NX', 'EX', WAIT) !== 'OK') continue;
        try {
          await store.cmd('SET', k(id, 'commit'), m.commit, 'EX', WAIT);
          await store.cmd('SET', 'duo:tok:' + token, `${id}|h`, 'EX', WAIT);
          if (!await put(id, 'htok', token, { extra: ['duo:tok:' + token] })) return NO;
        } catch { // the store failed halfway: leave no invitation that nobody holds
          try { await store.cmd('DEL', 'duo:tok:' + token, ...PARTS.map(p => k(id, p))); } catch {}
          return DOWN;
        }
        return ok({ code, token, wait: WAIT });
      }
      return BUSY;
    },
    async claim(m, src) {
      // counted before anything is looked up, so guessing costs the same whether a code exists or not
      if (!await allow(rl('guess', src), LIMITS.guessPerSource) || !await allow(rl('guess', 'all'), LIMITS.guessOverall)) return BUSY;
      if (!is(m.code, CODE) || !is(m.key, KEY)) return NO;
      const id = await store.cmd('GET', codeKey(m.code));
      const commit = id && await get(id, 'commit');
      if (!commit) return NO;
      const token = random(16).toString('hex');
      // NX: of two claims at the same moment exactly one wins; the other gets the same "no" as a wrong code
      // It is reserved for the longest an invitation can live, and shortened only after the pairing itself
      // has been shortened, so the reservation can never run out while the pairing is still usable.
      if (await store.cmd('SET', k(id, 'claim'), token, 'NX', 'EX', WAIT) !== 'OK') return NO;
      try {
      // from the claim on, the whole pairing has TALK seconds, however long the invitation had left
      const host = await get(id, 'htok');
      await store.cmd('EXPIRE', codeKey(m.code), TALK);
      // Each of these answers 1 only if the record was still there. An invitation claimed in its last
      // moment may have lost its host token already; a pairing the host cannot take part in is refused.
      const kept = [
        await store.cmd('EXPIRE', k(id, 'commit'), TALK),
        await store.cmd('EXPIRE', k(id, 'claim'), TALK), // after commit, so it ends no earlier
        await store.cmd('EXPIRE', k(id, 'htok'), TALK),
        host ? await store.cmd('EXPIRE', 'duo:tok:' + host, TALK) : 0,
      ];
      if (kept.some(n => n !== 1)) { await wipe(id); return NO; }
      await store.cmd('SET', k(id, 'keyj'), m.key, 'EX', TALK);
      await store.cmd('SET', 'duo:tok:' + token, `${id}|j`, 'EX', TALK);
      // cancelled while this claim was on its way: take back everything it wrote, and answer like any dead code
      if (!await alive(id)) { await store.cmd('DEL', k(id, 'claim'), k(id, 'keyj'), 'duo:tok:' + token); return NO; }
      } catch {
        // The store failed after the claim was reserved. A half-made claim would block everyone for two
        // minutes with nobody holding its token, so the whole pairing is taken down; the host invites again.
        try { await store.cmd('DEL', 'duo:tok:' + token, pollKey(token)); } catch {} // wipe may no longer find it
        try { await wipe(id); } catch {}
        return DOWN;
      }
      return ok({ token, commit, talk: TALK });
    },
    async reveal(m, src, me) {
      if (!me || me.role !== 'h' || !is(m.key, KEY) || !is(m.nonce, HEX32)) return NO;
      const commit = await get(me.id, 'commit');
      // only once the claim is complete: the reservation and the joiner's key are both there
      if (!commit || !await get(me.id, 'claim') || !await get(me.id, 'keyj') || sha(m.key + '|' + m.nonce) !== commit) return NO;
      if (!await put(me.id, 'reveal', m.key + '|' + m.nonce, { nx: true })) return NO;
      return ok();
    },
    async approve(m, src, me) {
      if (!me) return NO;
      const { id, role } = me;
      if (!await get(id, 'reveal')) return NO; // nothing to approve before both keys are known
      const mark = pairMark(await get(id, 'claim'));
      if (!mark || !await put(id, role === 'h' ? 'okh' : 'okj', mark)) return NO;
      return ok();
    },
    async offer(m, src, me) {
      if (!me || typeof m.sdp !== 'string' || m.sdp.length > LIMITS.sdp || !SDP.test(m.sdp)) return NO;
      const { id, role } = me;
      // connection details are taken in only once both adults have approved this exact pair
      if (!await bothApproved(id)) return NO;
      if (!await put(id, role === 'h' ? 'sdph' : 'sdpj', m.sdp, { nx: true })) return NO;
      return ok();
    },
    // "I have the other side's description." When both have said so, nothing is left to keep.
    async done(m, src, me) {
      if (!me) return NO;
      const { id, role } = me, host = role === 'h';
      if (!await get(id, host ? 'sdpj' : 'sdph')) return NO;
      if (!await put(id, host ? 'goth' : 'gotj', '1')) return NO;
      if (await get(id, host ? 'gotj' : 'goth')) await wipe(id);
      return ok();
    },
    async cancel(m, src, me) {
      if (!me) return NO;
      await wipe(me.id); // the other side then finds nothing left and gets "no"
      return ok();
    },
    async poll(m, src, me) {
      if (!me) return NO;
      // the counter never outlives the pairing it belongs to, even when nobody cleans up
      const ttl = await store.cmd('TTL', k(me.id, 'commit'));
      if (ttl <= 0) return NO;
      if (!await allow(pollKey(m.token), [LIMITS.pollPerToken[0], Math.min(LIMITS.pollPerToken[1], ttl)])) return BUSY;
      const { id, role } = me, host = role === 'h';
      const [commit, claim, keyj, reveal, okh, okj, sdph, sdpj] = await Promise.all(['commit', 'claim', 'keyj', 'reveal', 'okh', 'okj', 'sdph', 'sdpj'].map(p => get(id, p)));
      if (!commit) { await store.cmd('DEL', pollKey(m.token)); return NO; } // cancelled, finished or expired: this poll's own counter goes too
      const out = { state: 'waiting' };
      // a claim counts only when it is complete; until the joiner's key is stored the host keeps waiting
      if (claim && keyj) { out.state = 'claimed'; if (host) out.key = keyj; }
      if (claim && keyj && reveal) {
        out.state = 'check';
        if (!host) { const [key, nonce] = reveal.split('|'); out.key = key; out.nonce = nonce; }
        const mark = pairMark(claim);
        out.mine = (host ? okh : okj) === mark; out.theirs = (host ? okj : okh) === mark;
      }
      if (claim && keyj && reveal && okh === pairMark(claim) && okj === pairMark(claim)) {
        out.state = 'approved';
        const theirs = host ? sdpj : sdph;
        if (theirs) { out.state = 'ready'; out.sdp = theirs; } // can be fetched again until this side says "done"
      }
      return ok(out);
    },
  };

  /* One request. text: the raw body. source: the caller's network address, used only for limits. */
  async function handle(text, source) {
    try {
      if (typeof text !== 'string' || text.length > LIMITS.body) return NO;
      let m; try { m = JSON.parse(text); } catch { return NO; }
      if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.do !== 'string' || !Object.prototype.hasOwnProperty.call(actions, m.do)) return NO;
      const src = sha(salt + '|' + source).slice(0, 24);
      if (!await allow(rl('all', src), LIMITS.requestsPerSource)) return BUSY;
      const me = m.do === 'invite' || m.do === 'claim' ? null : await who(m.token);
      return await actions[m.do](m, src, me);
    } catch {
      return DOWN; // the store or the limiter failed: refuse, never guess
    }
  }
  return { handle };
}

module.exports = { createCore, LIMITS, WAIT, TALK, sha };
