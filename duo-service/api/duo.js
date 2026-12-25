/* The one address of the Duo pairing service. POST only, JSON body only, answers are never cached.
   Only the app's own origin may call it. Nothing is logged here. */
'use strict';
const { createCore, LIMITS } = require('../lib/core');
const { createStore } = require('../lib/redis');

const ORIGIN = process.env.DUO_ALLOWED_ORIGIN || 'https://abdulrahmanibrahim2101.github.io';
let core = null;

function readBody(req) {
  if (typeof req.body === 'string') return Promise.resolve(req.body);
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(JSON.stringify(req.body));
  if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.toString('utf8'));
  return new Promise(resolve => {
    let size = 0; const parts = [];
    req.on('data', c => { size += c.length; if (size <= LIMITS.body * 4) parts.push(c); });
    req.on('end', () => resolve(size > LIMITS.body * 4 ? null : Buffer.concat(parts).toString('utf8')));
    req.on('error', () => resolve(null));
  });
}

module.exports = async function handler(req, res, made = null) {
  const send = (status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('vary', 'origin');
  const origin = req.headers.origin;
  if (origin !== ORIGIN) return send(403, { error: 'no' }); // browsers always send it on these requests; anything else is not the app
  res.setHeader('access-control-allow-origin', ORIGIN);
  if (req.method === 'OPTIONS') {
    res.setHeader('access-control-allow-methods', 'POST');
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('access-control-max-age', '600');
    res.statusCode = 204; return res.end();
  }
  if (req.method !== 'POST' || (req.url || '').includes('?')) return send(405, { error: 'no' }); // nothing ever travels in the address
  if (!process.env.DUO_SALT && !made) return send(503, { error: 'later' });
  core = made || core || createCore({ store: createStore(), salt: process.env.DUO_SALT });
  const source = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const out = await core.handle(await readBody(req), source);
  send(out.status, out.body);
};
