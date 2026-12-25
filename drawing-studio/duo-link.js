/* Doodle Studio: Duo link. Pairs this tablet with one other and opens a direct, encrypted link to it.
   The app does not load this file. Only the grown-ups' connection test page does (plan step D2b).

   Nothing here runs until start() is called by a grown-up's tap: no request, no address lookup, no
   connection attempt. What then happens, in order:
     1. This tablet makes a fresh link key. The host promises its key to the pairing service without
        showing it (a commitment); the joiner sends the 6-digit code and its key.
     2. Both tablets work out the same three check words from the code and both keys, and show them.
        The service cannot make two different pairs show the same words, because the host was bound to
        its key before it learned the joiner's.
     3. Each grown-up compares the words with the other and approves. Until both have, no connection
        details are exchanged at all.
     4. The tablets swap connection descriptions through the service, and each checks that the other
        side's description carries exactly the key it approved. Then the direct link opens.
   The service never sees anything else. Codes, tokens and descriptions travel only in request bodies.
   Any mismatch, refusal, timeout, or the app going to the background ends the pairing and wipes it.
*/
(function () {
  const WORDS = ('apple bridge candle dolphin eagle feather garden hammer island jacket kettle ladder magnet needle ocean ' +
    'pencil quilt rabbit saddle tiger umbrella violin window yellow zebra anchor basket camel daisy engine ' +
    'forest guitar helmet igloo jungle kitten lemon mirror napkin orange parrot queen river spoon turtle uncle ' +
    'valley wagon acorn balloon carrot donkey elbow flower goose honey insect jelly koala lizard monkey nest ' +
    'olive pillow rocket sailor tunnel unicorn vase whale yogurt zipper almond button castle dragon envelope ' +
    'finger giraffe harbor iceberg jigsaw kiwi lantern meadow noodle otter pebble radio sandal teapot violet ' +
    'walnut yacht arrow blanket cactus dinner earth falcon glove hedge ink juice kite lamp moon nut owl pond ' +
    'rain snow tent van wolf axe bell cloud door egg fox gate hat iron jar key leaf map net oak pear ring star ' +
    'tree urn vine well yarn ant bee cow duck elk frog goat hen ibis jay lark mole newt pig ram seal toad wasp ' +
    'yak bat cat dog eel fly gnu hog kid lamb moth pup rat swan tuna crab deer fawn gull hare lion mule orca ' +
    'puma robin snail trout crow dove emu finch heron lynx mouse panda quail raven shark tapir viper wren zebu ' +
    'bison badger dingo egret ferret gecko horse koi llama moose okapi pony rhino sloth stork tern vole walrus ' +
    'bongo coral poppy fern grass ivy lily moss palm reed rose sage tulip birch cedar elm fig holly maple pine ' +
    'plum willow aspen basil clove dill mint thyme beet corn kale leek pea bean rice oat rye wheat barley comet').split(' ');
  if (WORDS.length !== 256 || new Set(WORDS).size !== 256) throw new Error('check words must be 256 different words');

  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const sha = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const fingerprintOf = sdp => { const m = /^a=fingerprint:sha-256 ([0-9A-Fa-f:]+)\s*$/m.exec(sdp || ''); return m ? 'sha-256 ' + m[1].toUpperCase() : ''; };
  async function checkWords(code, hostKey, joinKey) {
    const h = await sha(`${code}|${hostKey}|${joinKey}`);
    return [0, 2, 4].map(i => WORDS[parseInt(h.slice(i, i + 2), 16)]);
  }

  /* role: 'host' or 'join'. service: the pairing service's address. code: needed to join.
     onState(state) reports progress. States: 'starting', 'code' (host: show state.code), 'waiting',
     'check' (show state.words, then call approve() or cancel()), 'approved', 'connecting',
     'connected' (state.ms, state.channel), 'ended' (state.why). */
  function start({ role, service, code = '', stun = [], onState, pollMs = 1000 }) {
    const host = role === 'host';
    let token = '', pc = null, channel = null, over = false, timer = 0, busy = false, deadline = 0, t0 = 0;
    let myKey = '', theirKey = '', nonce = '', commit = '', approved = false, sentOffer = false, wait = pollMs;
    const say = (name, extra = {}) => { if (!over || name === 'ended') onState({ name, ...extra }); };

    async function call(body) { // one request at a time, body only, never cached
      const r = await fetch(service, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      let j = null; try { j = await r.json(); } catch {}
      return { status: r.status, body: j || {} };
    }
    function end(why, tellService = true) {
      if (over) return;
      over = true; clearTimeout(timer);
      document.removeEventListener('visibilitychange', hidden);
      try { if (channel) channel.close(); } catch {}
      try { if (pc) pc.close(); } catch {}
      if (tellService && token) call({ do: 'cancel', token }).catch(() => {});
      token = '';
      say('ended', { why });
    }
    // going to the background ends pairing; a link that is already open is closed too. Rejoining needs a new invitation.
    function hidden() { if (document.hidden) end('left'); }

    async function gathered() { // wait until this tablet's connection description is complete
      if (pc.iceGatheringState === 'complete') return;
      await new Promise(done => {
        const t = setTimeout(done, 3000); // what has been found by then is enough; waiting longer only delays both grown-ups
        pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
      });
    }
    function watch(ch) {
      channel = ch;
      ch.onopen = () => { clearTimeout(timer); say('connected', { ms: Math.round(performance.now() - t0), channel: ch }); };
      ch.onclose = () => end('closed', false);
      pc.onconnectionstatechange = () => { if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) end(pc.connectionState === 'failed' ? 'no-direct-link' : 'closed', false); };
    }
    async function makeLink(cert) {
      pc = new RTCPeerConnection({ certificates: [cert], iceServers: stun.length ? [{ urls: stun }] : [] });
      t0 = performance.now();
    }

    async function step(cert) {
      if (over || busy) return;
      if (Date.now() > deadline) return end('timeout');
      busy = true;
      try {
        const r = await call({ do: 'poll', token });
        if (over) return;
        if (r.status === 429) { wait = Math.min(wait * 2, 8000); return; }
        if (r.status !== 200) return end(r.status === 404 ? 'gone' : 'service', false);
        const s = r.body;
        if (s.state === 'waiting') { wait = Math.min(wait * 1.3, 4000); return; } // slow down while nobody has joined
        wait = pollMs;
        if (s.state === 'claimed' && host && !theirKey) {
          theirKey = s.key;
          deadline = Date.now() + 120000; // from the claim on, the pairing has two minutes
          const ok = await call({ do: 'reveal', token, key: myKey, nonce });
          if (ok.status !== 200) return end('gone', false);
          return;
        }
        if ((s.state === 'check' || s.state === 'approved' || s.state === 'ready') && !theirKey) {
          if (host) return end('mismatch');
          // the joiner checks that the host really is bound to the key it promised before the claim
          if (await sha(s.key + '|' + s.nonce) !== commit) return end('mismatch');
          theirKey = s.key;
        }
        if (s.state === 'check') {
          if (!approved) say('check', { words: await checkWords(code, host ? myKey : theirKey, host ? theirKey : myKey), theirs: !!s.theirs });
          else say('approved', { theirs: !!s.theirs });
          return;
        }
        if (s.state === 'approved' || s.state === 'ready') {
          if (!approved) return end('mismatch'); // the service says both approved, but this grown-up has not
          if (host && !sentOffer) {
            sentOffer = true; say('connecting');
            await makeLink(cert); watch(pc.createDataChannel('duo', { ordered: true }));
            await pc.setLocalDescription(await pc.createOffer()); await gathered();
            if ((await call({ do: 'offer', token, sdp: pc.localDescription.sdp })).status !== 200) return end('gone', false);
            return;
          }
          if (s.state === 'ready' && !pc?.remoteDescription) {
            // the other side's description must carry exactly the key this grown-up approved
            if (fingerprintOf(s.sdp) !== theirKey) return end('mismatch');
            if (host) await pc.setRemoteDescription({ type: 'answer', sdp: s.sdp });
            else {
              say('connecting'); await makeLink(cert);
              pc.ondatachannel = e => watch(e.channel);
              pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') end('no-direct-link', false); };
              await pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
              await pc.setLocalDescription(await pc.createAnswer()); await gathered();
              if ((await call({ do: 'offer', token, sdp: pc.localDescription.sdp })).status !== 200) return end('gone', false);
            }
            const t = token; token = ''; // pairing is finished: the service is told, and never asked again
            call({ do: 'done', token: t }).catch(() => {});
            deadline = Date.now() + 30000;
            timer = setTimeout(() => end('no-direct-link', false), 30000);
            return 'linked';
          }
        }
      } catch { return end('service', false); }
      finally { busy = false; }
    }
    function loop(cert) {
      if (over) return;
      timer = setTimeout(async () => { if (await step(cert) !== 'linked') loop(cert); }, wait);
    }

    (async () => {
      try {
        say('starting');
        document.addEventListener('visibilitychange', hidden);
        const cert = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' });
        const fp = cert.getFingerprints().find(f => f.algorithm === 'sha-256');
        myKey = 'sha-256 ' + fp.value.toUpperCase();
        if (host) {
          nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
          const r = await call({ do: 'invite', commit: await sha(myKey + '|' + nonce) });
          if (r.status !== 200) return end(r.status === 429 ? 'busy' : 'service', false);
          token = r.body.token; code = r.body.code; deadline = Date.now() + r.body.wait * 1000;
          say('code', { code, seconds: r.body.wait });
        } else {
          const r = await call({ do: 'claim', code, key: myKey });
          if (r.status !== 200) return end(r.status === 404 ? 'bad-code' : r.status === 429 ? 'busy' : 'service', false);
          token = r.body.token; commit = r.body.commit; deadline = Date.now() + r.body.talk * 1000;
          say('waiting');
        }
        loop(cert);
      } catch { end('service', false); }
    })();

    return {
      // the grown-up has compared the words with the other grown-up
      async approve() {
        if (over || approved || !theirKey) return;
        approved = true; say('approved', { theirs: false });
        try { if ((await call({ do: 'approve', token })).status !== 200) end('gone', false); } catch { end('service', false); }
      },
      cancel() { end('cancelled'); },        // before the link is open
      stop() { end('stopped', false); },     // closes an open link at once
    };
  }

  window.DoodleDuoLink = { start, checkWords, fingerprintOf, WORDS };
})();
