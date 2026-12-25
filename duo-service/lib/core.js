/* Duo pairing service: the rules. It introduces two tablets to each other and nothing else.
   It never receives a drawing. It keeps no log: there is no logging call anywhere in this service.

   One pairing, step by step. Every request is a POST with a JSON body; nothing is ever put in a web address.
     invite   host   {commit}                -> {code, token}     commit hides the host's link key for now
     claim    joiner {code, key}             -> {token, commit}   only the first claim of a code succeeds
     reveal   host   {token, key, nonce}                          must match the commit made before the claim
     poll     either {token}                 -> what this side may know so far
     approve  either {token}                                      the adult has compared the check words
     offer    either {token, sdp}                                 accepted only after both have approved
     cancel   either {token}                                      wipes the pairing at once

   The check words are worked out on the tablets from the code and both link keys. Because the host is
   bound to its key before it learns the joiner's, this service cannot pick keys that give matching words.

   What is kept, and for how long (seconds):
     a waiting invitation      WAIT  from invite
     a claimed pairing         TALK  from the claim, whatever happens
     everything is deleted at once on cancel, and as soon as both sides have collected the other's
     connection description. Whatever is left simply expires.
     Rate-limit counters hold a salted hash of the caller's address for one window, apart from pairings.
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
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const NO = { status: 404, body: { error: 'no' } };          // the one answer for anything that can't be used
const BUSY = { status: 429, body: { error: 'slow' } };
const DOWN = { status: 503, body: { error: 'later' } };
const ok = (body = {}) => ({ status: 200, body: { ok: true, ...body } });

/* store: an object with async cmd(...args) that runs one Redis command and returns its reply.
   salt: a secret from the environment, so stored counters never hold a readable address. */
function createCore({ store, salt, random = n => crypto.randomBytes(n) }) {
  const k = (code, part) => `duo:inv:${code}:${part}`;
  const get = (code, part) => store.cmd('GET', k(code, part));
  const put = (code, part, value, ttl) => store.cmd('SET', k(code, part), value, 'EX', ttl);
  // delete every record of one pairing, and both private tokens with it
  const wipe = async code => {
    const tokens = (await Promise.all([get(code, 'htok'), get(code, 'claim')])).filter(Boolean);
    await store.cmd('DEL', ...PARTS.map(p => k(code, p)), ...tokens.map(t => 'duo:tok:' + t));
  };
  const left = async code => Math.max(1, await store.cmd('TTL', k(code, 'commit')));

  // count one use; false when over the limit. Counters live apart from pairings and expire by themselves.
  async function allow(name, id, [max, window]) {
    const key = `duo:rl:${name}:${id}`;
    const n = await store.cmd('INCR', key);
    if (n === 1) await store.cmd('EXPIRE', key, window);
    return n <= max;
  }
  async function who(token) { // -> { code, role } or null
    if (typeof token !== 'string' || !HEX32.test(token)) return null;
    const v = await store.cmd('GET', 'duo:tok:' + token);
    if (!v) return null;
    const [code, role] = v.split('|');
    return { code, role };
  }

  const actions = {
    async invite(m, src) {
      if (!HEX64.test(m.commit || '')) return NO;
      if (!await allow('create', src, LIMITS.createPerSource) || !await allow('create', 'all', LIMITS.createOverall)) return BUSY;
      const token = random(16).toString('hex');
      for (let tries = 0; tries < 8; tries++) {
        const code = String(random(4).readUInt32BE() % 1000000).padStart(6, '0');
        // NX: a code that is in use is never handed out twice
        if (await store.cmd('SET', k(code, 'commit'), m.commit, 'NX', 'EX', WAIT) !== 'OK') continue;
        await put(code, 'htok', token, WAIT);
        await store.cmd('SET', 'duo:tok:' + token, `${code}|h`, 'EX', WAIT);
        return ok({ code, token, wait: WAIT });
      }
      return BUSY;
    },
    async claim(m, src) {
      // counted before anything is looked up, so guessing costs the same whether a code exists or not
      if (!await allow('guess', src, LIMITS.guessPerSource) || !await allow('guess', 'all', LIMITS.guessOverall)) return BUSY;
      if (!CODE.test(m.code || '') || !KEY.test(m.key || '')) return NO;
      const commit = await get(m.code, 'commit');
      if (!commit) return NO;
      const token = random(16).toString('hex');
      // NX: of two claims at the same moment exactly one wins; the other gets the same "no" as a wrong code
      if (await store.cmd('SET', k(m.code, 'claim'), token, 'NX', 'EX', TALK) !== 'OK') return NO;
      // from the claim on, the whole pairing has TALK seconds, however long the invitation had left
      const host = await get(m.code, 'htok');
      await store.cmd('EXPIRE', k(m.code, 'commit'), TALK);
      await store.cmd('EXPIRE', k(m.code, 'htok'), TALK);
      if (host) await store.cmd('EXPIRE', 'duo:tok:' + host, TALK);
      await put(m.code, 'keyj', m.key, TALK);
      await store.cmd('SET', 'duo:tok:' + token, `${m.code}|j`, 'EX', TALK);
      return ok({ token, commit, talk: TALK });
    },
    async reveal(m, src, me) {
      if (!me || me.role !== 'h' || !KEY.test(m.key || '') || !HEX32.test(m.nonce || '')) return NO;
      const commit = await get(me.code, 'commit');
      if (!commit || !await get(me.code, 'claim') || sha(m.key + '|' + m.nonce) !== commit) return NO;
      const ttl = await left(me.code);
      if (await store.cmd('SET', k(me.code, 'reveal'), m.key + '|' + m.nonce, 'NX', 'EX', ttl) !== 'OK') return NO;
      return ok();
    },
    async approve(m, src, me) {
      if (!me) return NO;
      const { code, role } = me;
      if (!await get(code, 'reveal')) return NO; // nothing to approve before both keys are known
      await put(code, role === 'h' ? 'okh' : 'okj', '1', await left(code));
      return ok();
    },
    async offer(m, src, me) {
      if (!me || typeof m.sdp !== 'string' || !m.sdp || m.sdp.length > LIMITS.sdp) return NO;
      const { code, role } = me;
      // connection details are taken in only once both adults have approved this exact pair
      if (!await get(code, 'okh') || !await get(code, 'okj')) return NO;
      if (await store.cmd('SET', k(code, role === 'h' ? 'sdph' : 'sdpj'), m.sdp, 'NX', 'EX', await left(code)) !== 'OK') return NO;
      return ok();
    },
    async cancel(m, src, me) {
      if (!me) return NO;
      await wipe(me.code); // the other side then finds nothing left and gets "no"
      return ok();
    },
    async poll(m, src, me) {
      if (!me) return NO;
      if (!await allow('poll', m.token, LIMITS.pollPerToken)) return BUSY;
      const { code, role } = me, host = role === 'h';
      const [commit, claim, keyj, reveal, okh, okj, sdph, sdpj] = await Promise.all(['commit', 'claim', 'keyj', 'reveal', 'okh', 'okj', 'sdph', 'sdpj'].map(p => get(code, p)));
      if (!commit) return NO; // cancelled, finished or expired
      const out = { state: 'waiting' };
      if (claim) { out.state = 'claimed'; if (host) out.key = keyj; }
      if (reveal) {
        out.state = 'check';
        if (!host) { const [key, nonce] = reveal.split('|'); out.key = key; out.nonce = nonce; }
        out.mine = !!(host ? okh : okj); out.theirs = !!(host ? okj : okh);
      }
      if (okh && okj) {
        out.state = 'approved';
        const theirs = host ? sdpj : sdph;
        if (theirs) {
          out.state = 'ready'; out.sdp = theirs;
          await put(code, host ? 'goth' : 'gotj', '1', await left(code));
          // once both have collected the other's description, nothing is left to keep
          if (await get(code, host ? 'gotj' : 'goth')) await wipe(code);
        }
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
      if (!await allow('all', src, LIMITS.requestsPerSource)) return BUSY;
      const me = m.do === 'invite' || m.do === 'claim' ? null : await who(m.token);
      return await actions[m.do](m, src, me);
    } catch {
      return DOWN; // the store or the limiter failed: refuse, never guess
    }
  }
  return { handle };
}

module.exports = { createCore, LIMITS, WAIT, TALK, sha };
