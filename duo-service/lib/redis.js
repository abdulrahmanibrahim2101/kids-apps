/* The store: managed Redis over HTTPS (Upstash REST, as provided through the Vercel Marketplace).
   One command, or one transaction, per request. The address and the secret come from the environment, never from the code.
   Any failure throws, and the caller then refuses the request. */
'use strict';
function createStore(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  async function call(path, body) {
    if (!url || !token) throw new Error('store not set up');
    const r = await fetch(url.replace(/\/$/, '') + path, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error('store refused');
    return r.json();
  }
  return {
    async cmd(...args) {
      const j = await call('', args.map(String));
      if (j.error) throw new Error('store error');
      return j.result;
    },
    // several commands as one transaction: all of them happen, or none
    async multi(cmds) {
      const j = await call('/multi-exec', cmds.map(c => c.map(String)));
      if (!Array.isArray(j) || j.some(x => x.error)) throw new Error('store error');
      return j.map(x => x.result);
    },
  };
}
module.exports = { createStore };
