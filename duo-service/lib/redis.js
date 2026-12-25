/* The store: managed Redis over HTTPS (Upstash REST, as provided through the Vercel Marketplace).
   One command per request. The address and the secret come from the environment, never from the code.
   Any failure throws, and the caller then refuses the request. */
'use strict';
function createStore(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return {
    async cmd(...args) {
      if (!url || !token) throw new Error('store not set up');
      const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(args.map(String)), signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error('store refused');
      const j = await r.json();
      if (j.error) throw new Error('store error');
      return j.result;
    },
  };
}
module.exports = { createStore };
