/* Doodle Studio: Duo core. Two tablets, one picture, one crayon each.
   This file has no network code and the app does not load it yet (plan step D1). It only says what a
   drawing message is, which messages are accepted, and how two sheets end up with the same picture.

   How the picture stays the same on both sides:
   - A stroke is sent while it is drawn: begin, points, end. Until it is numbered it is only a preview.
   - One side, the host, numbers every finished stroke for both (commit). Both sides paint numbered
     strokes in that order, so where two colors cross, both show the same one on top.
   - Messages can arrive twice, late, or not at all. Doubles are ignored, and a missing piece is asked
     for again. Anything unknown, invalid or over the limits is refused and never drawn.

   Messages (JSON text). id is the author's letter plus a counter: "h12" or "g7".
     {t:'b', id, c:'#rrggbb', w, x, y}   begin a stroke. r:1 means "start this one again from here"
     {t:'p', id, i, d:[x,y,x,y,...]}     more points; i is how many points came before
     {t:'e', id, k}                      end; k is how many points the whole stroke has
     {t:'c', id, n}                      host only: stroke id is number n in the picture
     {t:'n', id}                         "send stroke id again"
     {t:'q', n}                          guest only: "which stroke is number n?"
*/
(function () {
  const W = 1200, H = 900;                       // the paper, in the same units as the app's canvas
  const LIMITS = {
    widths: [6, 14, 28, 52],                     // the app's four sizes
    message: 2000,                               // characters in one message
    pointsPerMessage: 40,
    pointsPerStroke: 3000,
    openStrokes: 4,                              // unfinished strokes from the other side at once
    waiting: 60,                                 // finished strokes of one author not numbered yet
    strokes: 5000,                               // numbered strokes in one picture
    strokesPer10s: 60,                           // how fast the other side may start strokes
    askAgainMs: 400,
  };
  const COLOR = /^#[0-9a-f]{6}$/;
  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const onPaper = (x, y) => typeof x === 'number' && typeof y === 'number' && x >= 0 && x <= W && y >= 0 && y <= H;
  const r1 = v => Math.round(v * 10) / 10;

  /* Paint one stroke. The same code runs on both tablets, with a fixed width and the app's smoothing. */
  function drawStroke(ctx, s) {
    const p = s.pts, n = p.length / 2;
    if (!n) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = s.c; ctx.lineWidth = s.w;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    if (n === 1) ctx.lineTo(p[0] + 0.01, p[1]);
    for (let i = 1; i < n; i++) {
      const ax = p[i * 2 - 2], ay = p[i * 2 - 1], bx = p[i * 2], by = p[i * 2 + 1];
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    if (n > 1) ctx.lineTo(p[n * 2 - 2], p[n * 2 - 1]);
    ctx.stroke();
    ctx.restore();
  }

  /* One side of a Duo session. role: 'host' or 'guest'. send(text) hands a message to the link.
     onChange() is called when the picture or the previews changed. now() is a clock, for tests. */
  function createSession({ role, send, onChange = () => {}, now = () => Date.now() }) {
    const me = role === 'host' ? 'h' : 'g', them = me === 'h' ? 'g' : 'h', host = me === 'h';
    const strokes = new Map();                   // id -> { id, c, w, pts, k (points when ended), done, n, mine }
    const order = [];                            // order[n] = id, for numbered strokes; may have holes on the guest
    const placeOf = new Map();                   // id -> n, kept even while the stroke itself has not arrived
    const starts = [];                           // when the other side began its recent strokes
    const asked = new Map();                     // what was asked for again, and when
    let painted = 0;                             // strokes order[0..painted-1] are in the picture
    let nextN = 0, counter = 0, current = null, open = true;
    const stats = { refused: 0, doubles: 0, askedAgain: 0 };

    const out = m => { if (open) send(JSON.stringify(m)); };
    const refuse = () => { stats.refused++; return false; };
    const ask = (key, m) => {
      const t = now();
      if (t - (asked.get(key) || -1e9) < LIMITS.askAgainMs) return;
      asked.set(key, t); stats.askedAgain++; out(m);
    };
    const complete = s => s && s.done && s.pts.length / 2 === s.k;
    const waitingOf = letter => { let c = 0; for (const s of strokes.values()) if (s.id[0] === letter && s.done && s.n === undefined) c++; return c; };
    const openOf = letter => { let c = 0; for (const s of strokes.values()) if (s.id[0] === letter && !s.done) c++; return c; };

    // move numbered strokes into the picture, in order, as far as they are whole
    function advance() {
      let moved = false;
      while (painted < order.length && order[painted] !== undefined && complete(strokes.get(order[painted]))) { painted++; moved = true; }
      if (painted < order.length) { // something numbered is missing or unfinished: ask for it
        const id = order[painted];
        if (id === undefined) ask('q' + painted, { t: 'q', n: painted });
        else if (!complete(strokes.get(id)) && id[0] === them) ask('n' + id, { t: 'n', id });
      }
      return moved;
    }
    function number(s) { // host: give a finished stroke its place in the picture
      if (!host || s.n !== undefined || !complete(s) || nextN >= LIMITS.strokes) return;
      s.n = nextN++; order[s.n] = s.id; placeOf.set(s.id, s.n);
      out({ t: 'c', id: s.id, n: s.n });
    }
    function resend(s) { // send one of my strokes again, whole
      out({ t: 'b', id: s.id, c: s.c, w: s.w, x: s.pts[0], y: s.pts[1], r: 1 });
      for (let i = 1; i < s.pts.length / 2; i += LIMITS.pointsPerMessage)
        out({ t: 'p', id: s.id, i, d: s.pts.slice(i * 2, (i + LIMITS.pointsPerMessage) * 2) });
      if (s.done) out({ t: 'e', id: s.id, k: s.k });
      if (host && s.n !== undefined) out({ t: 'c', id: s.id, n: s.n });
    }

    /* ---- my own crayon ---- */
    let unsent = [];
    function flush() {
      if (!current || !unsent.length) return;
      out({ t: 'p', id: current.id, i: current.pts.length / 2 - unsent.length / 2, d: unsent });
      unsent = [];
    }
    function begin(color, width, x, y) {
      if (!open || current || !COLOR.test(color) || !LIMITS.widths.includes(width) || !onPaper(x, y)) return false;
      if (waitingOf(me) >= LIMITS.waiting) return false; // the link is behind: wait before drawing more
      current = { id: me + (counter++), c: color, w: width, pts: [r1(x), r1(y)], mine: true };
      strokes.set(current.id, current);
      out({ t: 'b', id: current.id, c: color, w: width, x: current.pts[0], y: current.pts[1] });
      onChange(); return true;
    }
    function point(x, y) {
      if (!current || current.pts.length / 2 >= LIMITS.pointsPerStroke) return;
      x = r1(Math.max(0, Math.min(W, x))); y = r1(Math.max(0, Math.min(H, y)));
      current.pts.push(x, y); unsent.push(x, y);
      if (unsent.length / 2 >= LIMITS.pointsPerMessage) flush();
      onChange();
    }
    function end() {
      if (!current) return;
      flush();
      const s = current; current = null;
      s.done = true; s.k = s.pts.length / 2; s.at = now();
      out({ t: 'e', id: s.id, k: s.k });
      number(s); advance(); onChange();
    }

    /* ---- messages from the other side ---- */
    function receive(text) {
      if (!open) return false;
      if (typeof text !== 'string' || text.length > LIMITS.message) return refuse();
      let m; try { m = JSON.parse(text); } catch { return refuse(); }
      if (!m || typeof m !== 'object' || Array.isArray(m)) return refuse();
      const ok = handle(m);
      if (ok) { if (advance() || m.t !== 'q') onChange(); }
      return ok;
    }
    const theirId = id => typeof id === 'string' && /^[hg]\d{1,7}$/.test(id) && id[0] === them;
    function handle(m) {
      if (m.t === 'b') {
        if (!theirId(m.id) || !COLOR.test(m.c) || !LIMITS.widths.includes(m.w) || !onPaper(m.x, m.y)) return refuse();
        const had = strokes.get(m.id);
        if (had && (m.r !== 1 || complete(had))) { stats.doubles++; return true; }
        if (!had) {
          const t = now();
          while (starts.length && t - starts[0] > 10000) starts.shift();
          if (starts.length >= LIMITS.strokesPer10s || openOf(them) >= LIMITS.openStrokes || waitingOf(them) >= LIMITS.waiting) return refuse();
          starts.push(t);
        }
        const s = { id: m.id, c: m.c, w: m.w, pts: [m.x, m.y] };
        if (placeOf.has(m.id)) s.n = placeOf.get(m.id); // its number may have arrived first, or it is being sent again
        if (had && had.k) { s.k = had.k; s.done = true; }
        strokes.set(m.id, s);
        return true;
      }
      if (m.t === 'p') {
        const s = strokes.get(m.id);
        if (!theirId(m.id) || !isInt(m.i, 1, LIMITS.pointsPerStroke) || !Array.isArray(m.d) || !m.d.length || m.d.length % 2 ||
            m.d.length / 2 > LIMITS.pointsPerMessage || m.i + m.d.length / 2 > LIMITS.pointsPerStroke) return refuse();
        for (let i = 0; i < m.d.length; i += 2) if (!onPaper(m.d[i], m.d[i + 1])) return refuse();
        if (!s) { ask('n' + m.id, { t: 'n', id: m.id }); return true; }        // its beginning never arrived
        const have = s.pts.length / 2;
        if (m.i < have || complete(s)) { stats.doubles++; return true; }
        if (m.i > have) { ask('n' + m.id, { t: 'n', id: m.id }); return true; } // a piece in between is missing
        if (s.k && have + m.d.length / 2 > s.k) return refuse();
        s.pts.push(...m.d);
        if (host && complete(s)) number(s);
        return true;
      }
      if (m.t === 'e') {
        const s = strokes.get(m.id);
        if (!theirId(m.id) || !isInt(m.k, 1, LIMITS.pointsPerStroke)) return refuse();
        if (!s) { ask('n' + m.id, { t: 'n', id: m.id }); return true; }
        if (s.done) { stats.doubles++; return true; }
        if (s.pts.length / 2 > m.k) return refuse();
        s.done = true; s.k = m.k;
        if (!complete(s)) ask('n' + m.id, { t: 'n', id: m.id }); else number(s);
        return true;
      }
      if (m.t === 'c') { // only the host numbers strokes
        if (host || typeof m.id !== 'string' || !/^[hg]\d{1,7}$/.test(m.id) || !isInt(m.n, 0, LIMITS.strokes - 1)) return refuse();
        if (order[m.n] !== undefined) { if (order[m.n] !== m.id) return refuse(); stats.doubles++; return true; }
        const s = strokes.get(m.id);
        if (placeOf.has(m.id)) return refuse();               // one stroke, one place, even if the stroke is not here yet
        if (m.id[0] === me && !s) return refuse();            // a stroke of mine that I never drew
        order[m.n] = m.id; placeOf.set(m.id, m.n);
        if (s) s.n = m.n; else ask('n' + m.id, { t: 'n', id: m.id });
        return true;
      }
      if (m.t === 'n') { // they want one of my strokes again
        if (typeof m.id !== 'string' || !/^[hg]\d{1,7}$/.test(m.id) || m.id[0] !== me) return refuse();
        const s = strokes.get(m.id);
        if (!s) return refuse();
        if (s === current) flush();
        resend(s);
        return true;
      }
      if (m.t === 'q') { // guest asks which stroke has number n
        if (!host || !isInt(m.n, 0, LIMITS.strokes - 1)) return refuse();
        const id = order[m.n];
        if (id === undefined) return true;                    // not numbered yet: nothing to say
        const s = strokes.get(id);
        if (s.mine) resend(s); else out({ t: 'c', id, n: m.n });
        return true;
      }
      return refuse(); // unknown kind of message: never drawn
    }

    /* ---- painting ---- */
    // the agreed picture so far
    function paintPicture(ctx) { for (let n = 0; n < painted; n++) drawStroke(ctx, strokes.get(order[n])); }
    // on top of it, on this tablet only: strokes still waiting for their number, and unfinished ones.
    // mineOnly leaves out the other side's, for saving.
    function paintPreviews(ctx, mineOnly = false) {
      for (let n = painted; n < order.length; n++) { // numbered but waiting behind a gap: keep their order
        const s = order[n] !== undefined && strokes.get(order[n]);
        if (s && (s.mine || !mineOnly && complete(s))) drawStroke(ctx, s);
      }
      for (const s of strokes.values()) if (s.n === undefined && (s.mine || !mineOnly)) drawStroke(ctx, s);
    }
    // what Save keeps on this tablet: the agreed picture plus my own strokes that are still waiting
    function paintForSave(ctx) { paintPicture(ctx); paintPreviews(ctx, true); }

    return {
      role, begin, point, end, receive,
      paintPicture, paintPreviews, paintForSave,
      // call several times a second: sends waiting points, and asks again for anything still missing,
      // also when the last messages were lost
      tick() {
        if (!open) return;
        flush(); // points wait at most one tick, so the other side sees a stroke while it is drawn
        if (!host) {
          const t = now();
          for (const s of strokes.values()) // a stroke of mine the host never numbered: send it again
            if (s.mine && s.done && s.n === undefined && t - s.at > LIMITS.askAgainMs * 3 && t - (asked.get('r' + s.id) || -1e9) > LIMITS.askAgainMs * 3) { asked.set('r' + s.id, t); resend(s); }
          if (t - (asked.get('next') || -1e9) > LIMITS.askAgainMs * 5) { asked.set('next', t); out({ t: 'q', n: order.length }); } // "is there a stroke I haven't heard of?"
        }
        if (advance()) onChange();
      },
      // the link is gone or Stop was pressed: nothing more is sent or accepted. The other side's
      // unfinished strokes are dropped; everything of mine stays, so it can still be saved.
      close() {
        if (current) { current.done = true; current.k = current.pts.length / 2; current = null; }
        open = false;
        for (const [id, s] of strokes) if (!s.mine && s.n === undefined) strokes.delete(id);
        onChange();
      },
      get isOpen() { return open; },
      get numbered() { return order.slice(0, painted); },      // ids in the picture, in order
      get stats() { return { ...stats, painted, known: strokes.size }; },
    };
  }

  window.DoodleDuo = { W, H, LIMITS, createSession, drawStroke };
})();
