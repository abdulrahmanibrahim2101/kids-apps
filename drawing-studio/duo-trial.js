/* The grown-ups' connection test (plan step D2b). It pairs two devices, lets both grown-ups compare
   the check words, opens the direct link, measures it, and stops. No drawing is ever sent from here.
   Nothing at all is sent before a grown-up taps Start or Join.

   Who can start it: the published app carries no service address, and this page does not read one from
   the app's settings. The owner types the address of the test service on each device, every time. It is
   kept only while the page is open. Without it there is nothing to start. The in-app Duo PIN comes with
   plan step D3b; until then the address stays unpublished. */
(function () {
  const $ = id => document.getElementById(id), cfg = window.DOODLE_DUO || {};
  const WHY = {
    'bad-code': 'That code did not work. Codes work once and for ten minutes. Ask for a new one.',
    busy: 'Too many tries. Wait a few minutes, then start again.',
    service: 'The pairing service could not be reached. Check the internet on this device.',
    gone: 'The other side stopped, or the time ran out.',
    timeout: 'The time ran out before both sides finished.',
    mismatch: 'Stopped: the two devices did not match. No drawing was sent and no direct link was opened. Start again with a new code.',
    cancelled: 'Stopped. No drawing was sent. The pairing service was asked to delete this pairing.',
    left: 'Stopped because this page went to the background. Start again when you are both ready.',
    'no-direct-link': 'These two networks could not connect directly. Drawing together will not work between them as things are. Ordinary drawing is not affected.',
    stopped: 'Stopped. The link is closed.',
    closed: 'The link was closed from the other side, or the connection dropped.',
  };
  let link = null, pingTimer = 0;
  $('stunName').textContent = (cfg.stun || []).map(u => u.replace(/^stuns?:/, '').replace(/:\d+$/, '')).join(', ') || 'none';
  // https only; plain http is allowed for a service on this same device, which is how the tests run
  const address = () => { const v = $('svc').value.trim(), u = /^https?:\/\//.test(v) ? v : 'https://' + v; let a; try { a = new URL(u); } catch { return ''; } return a.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(a.hostname) ? (a.hostname.includes('.') || a.hostname === 'localhost' ? a.href : '') : ''; };
  const ready = () => { $('choose').hidden = !($('agree').checked && address()); };
  $('agree').addEventListener('change', ready); $('svc').addEventListener('input', ready);

  function reset() {
    clearInterval(pingTimer); link = null;
    $('run').hidden = true; $('intro').hidden = false; ready();
    $('codeShow').hidden = $('check').hidden = $('again').hidden = true; $('stop').hidden = false;
    $('run').classList.remove('on'); $('result').textContent = ''; $('code').value = '';
  }
  function begin(role, code) {
    const service = address(); if (!service || !$('agree').checked) return;
    $('intro').hidden = $('choose').hidden = true; $('run').hidden = false;
    link = DoodleDuoLink.start({ role, code, service, stun: cfg.stun || [], onState: show });
  }
  function show(s) {
    $('check').hidden = s.name !== 'check';
    if (s.name === 'starting') $('status').textContent = 'Getting ready…';
    if (s.name === 'code') { $('status').textContent = 'Tell the other grown-up this code. It works once, for ten minutes.'; $('codeShow').textContent = s.code; $('codeShow').hidden = false; }
    if (s.name === 'lastlook') { $('codeShow').hidden = true; $('status').textContent = 'The code has run out. Checking one last time whether anyone joined…'; }
    if (s.name === 'waiting') $('status').textContent = 'Joined. Waiting for the other device…';
    if (s.name === 'check') { $('codeShow').hidden = true; $('status').textContent = 'Check with the other grown-up:'; $('words').textContent = s.words.join('  ·  '); }
    if (s.name === 'approved') $('status').textContent = s.theirs ? 'Both approved. Connecting…' : 'You approved. Waiting for the other grown-up to approve…';
    if (s.name === 'connecting') $('status').textContent = 'Connecting the two devices…';
    if (s.name === 'connected') {
      $('run').classList.add('on');
      $('status').textContent = 'Connected. The two devices can reach each other directly.';
      $('result').textContent = `Time to connect: ${(s.ms / 1000).toFixed(1)} s. Measuring the delay…`;
      measure(s.channel, s.ms);
    }
    if (s.name === 'ended') {
      clearInterval(pingTimer);
      $('run').classList.remove('on'); $('codeShow').hidden = true;
      $('status').textContent = WHY[s.why] || 'Stopped.';
      $('stop').hidden = true; $('again').hidden = false;
    }
  }
  // The only thing ever sent on the link here: tiny numbered pings, to measure the delay. No drawing.
  function measure(ch, ms) {
    const sent = {}, got = [];
    ch.onmessage = e => {
      if (typeof e.data !== 'string' || e.data.length > 40) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (!m || !Number.isInteger(m.n) || m.n < 0 || m.n > 9) return;
      if (m.t === 'ping') ch.send(JSON.stringify({ t: 'pong', n: m.n }));
      if (m.t === 'pong' && sent[m.n] !== undefined) {
        got.push(performance.now() - sent[m.n]); delete sent[m.n];
        const sorted = [...got].sort((a, b) => a - b);
        $('result').textContent = `Time to connect: ${(ms / 1000).toFixed(1)} s. Delay there and back: about ${Math.round(sorted[sorted.length >> 1])} ms (${got.length} of 10 pings answered).`;
      }
    };
    let n = 0;
    pingTimer = setInterval(() => {
      if (n >= 10 || ch.readyState !== 'open') return clearInterval(pingTimer);
      sent[n] = performance.now(); ch.send(JSON.stringify({ t: 'ping', n })); n++;
    }, 500);
  }
  $('host').addEventListener('click', () => begin('host'));
  $('join').addEventListener('click', () => { const c = $('code').value.trim(); if (/^\d{6}$/.test(c)) begin('join', c); else $('code').focus(); });
  $('same').addEventListener('click', () => link && link.approve());
  $('differ').addEventListener('click', () => link && link.cancel());
  $('stop').addEventListener('click', () => { if (!link) return; if ($('run').classList.contains('on')) link.stop(); else link.cancel(); });
  $('again').addEventListener('click', reset);
})();
