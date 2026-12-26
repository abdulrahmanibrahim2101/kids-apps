/* Doodle Studio: Atelier, a prototype painting studio for older children and grown-ups.
   Everything happens on this device: no network, no accounts, nothing sent anywhere.

   How the paint works
   - Pigment mixing. A color is turned into how much light it reflects in eight bands of the rainbow.
     Wet paints are mixed there the way pigments mix (Kubelka-Munk), so blue and yellow make green
     and opposites make greys, instead of the pale averages a screen normally gives.
   - Wet and dry. Every spot of the canvas has two coats: dry paint underneath and wet paint on top.
     A brush only ever stirs the wet coat: dragged through it, it picks some up, carries it along and
     mixes into what it meets, while still feeding its own paint. The dry coat underneath is never
     disturbed, only covered. The wet coat dries by itself and then joins the dry one; "Dry" does it at once.
   - Thickness. Every spot also knows how thick its paint is. The picture is lit from the upper left,
     so ridges left by the bristles catch the light, and wet paint shines a little.
   - Inside the lines. On a coloring page, a stroke can be kept inside the shape it started in.
   - Layers. Up to four sheets of paint lie over each other. The brush works on one of them and never
     disturbs the others, so a background can be finished before the things in front of it are begun.
     Each sheet has its own wet and dry paint. The outline of a coloring page is a sheet of its own on top.
*/
(function () {
  'use strict';
  const W = 1200, H = 900, N = W * H;
  const $ = s => document.querySelector(s);

  /* ---------- pigment mixing ---------- */
  const BANDS = 8;
  const SB = [.86, .93, .80, .46, .20, .04, .01, .00], SG = [.00, .03, .19, .52, .76, .46, .09, .02], SR = [.14, .04, .01, .02, .04, .50, .90, .98];
  const DR = new Float32Array(BANDS), DG = new Float32Array(BANDS), DB = new Float32Array(BANDS);
  { // the way back from eight bands to red, green, blue: exact for any color that was not mixed
    const S = [SR, SG, SB], M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < BANDS; k++) M[i][j] += S[i][k] * S[j][k];
    const [a, b, c] = M[0], [d, e, f] = M[1], [g, h, i] = M[2], det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    const inv = [[(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det], [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det], [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]];
    for (let k = 0; k < BANDS; k++) {
      DR[k] = inv[0][0] * SR[k] + inv[0][1] * SG[k] + inv[0][2] * SB[k];
      DG[k] = inv[1][0] * SR[k] + inv[1][1] * SG[k] + inv[1][2] * SB[k];
      DB[k] = inv[2][0] * SR[k] + inv[2][1] * SG[k] + inv[2][2] * SB[k];
    }
  }
  // how strongly a paint asserts itself in a mix: whites and pale tints more, blacks less
  const strength = (r, g, b) => 0.4 + 0.6 * Math.sqrt(Math.max(r, g, b, 0)) + 3 * Math.min(r, g, b) ** 2;
  const absorb = new Float32Array(BANDS); let brushStrength = 1; // the brush's paint, ready to be mixed
  function loadBrushPaint(r, g, b) {
    for (let k = 0; k < BANDS; k++) { let v = r * SR[k] + g * SG[k] + b * SB[k]; v = v < .012 ? .012 : v > 1 ? 1 : v; absorb[k] = (1 - v) * (1 - v) / (2 * v); }
    brushStrength = strength(r, g, b);
  }
  const out3 = new Float32Array(3);
  // mix canvas color (r,g,b) with the brush's paint; t = share of brush paint. Result in out3.
  function mixWithBrush(r, g, b, t) {
    const sa = strength(r, g, b); t = t * brushStrength / ((1 - t) * sa + t * brushStrength);
    let R = 0, G = 0, B = 0;
    for (let k = 0; k < BANDS; k++) {
      let v = r * SR[k] + g * SG[k] + b * SB[k]; v = v < .012 ? .012 : v > 1 ? 1 : v;
      const A = (1 - v) * (1 - v) / (2 * v) * (1 - t) + absorb[k] * t, m = 1 + A - Math.sqrt(A * A + 2 * A);
      R += DR[k] * m; G += DG[k] * m; B += DB[k] * m;
    }
    out3[0] = R < 0 ? 0 : R > 1 ? 1 : R; out3[1] = G < 0 ? 0 : G > 1 ? 1 : G; out3[2] = B < 0 ? 0 : B > 1 ? 1 : B;
  }
  // several paints at once, each with its parts: all are mixed as pigments together, and only the result is turned back
  // into a color, so the same paints in the same proportions give the same mix whatever order they were added in
  function mixMany(dabs) {
    let total = 0; const A = new Float32Array(BANDS);
    for (const [c, parts] of dabs) total += parts * strength(c[0], c[1], c[2]);
    for (const [c, parts] of dabs) {
      const w = parts * strength(c[0], c[1], c[2]) / total;
      for (let k = 0; k < BANDS; k++) { let v = c[0] * SR[k] + c[1] * SG[k] + c[2] * SB[k]; v = v < .012 ? .012 : v > 1 ? 1 : v; A[k] += w * (1 - v) * (1 - v) / (2 * v); }
    }
    let R = 0, G = 0, B = 0;
    for (let k = 0; k < BANDS; k++) { const m = 1 + A[k] - Math.sqrt(A[k] * A[k] + 2 * A[k]); R += DR[k] * m; G += DG[k] * m; B += DB[k] * m; }
    return [R, G, B].map(v => v < 0 ? 0 : v > 1 ? 1 : v);
  }
  function mixColors(a, b, t) { loadBrushPaint(b[0], b[1], b[2]); mixWithBrush(a[0], a[1], a[2], t); return [out3[0], out3[1], out3[2]]; }
  const toLin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  const hexLin = h => [1, 3, 5].map(i => toLin(parseInt(h.slice(i, i + 2), 16)));
  const SRGB = new Uint8Array(2049); for (let i = 0; i <= 2048; i++) { const v = i / 2048; SRGB[i] = Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)); }
  const linHex = c => '#' + c.map(v => SRGB[Math.max(0, Math.min(2048, Math.round(v * 2048)))].toString(16).padStart(2, '0')).join('');

  /* ---------- the canvas ----------
     dcol, dcov: the dry coat, its color and how much it covers the canvas.
     wcol, wamt: the wet coat on top. wet: how workable it still is, 1 fresh to 0 dry. hgt: how thick the paint stands. */
  /* Layers: each is one such set of sheets. The names dcol ... hgt below always point at the sheets of the
     layer being painted on, so the brush code reads the same with one layer or four. */
  const MAX_LAYERS = 4, layers = [];
  let cur = 0, layerNo = 0, dcol, dcov, wcol, wamt, wet, hgt, LAYERS;
  function makeLayer() {
    return { name: 'Layer ' + (++layerNo), visible: true, opacity: 1, box: null, dcol: new Float32Array(N * 3), dcov: new Float32Array(N), wcol: new Float32Array(N * 3), wamt: new Float32Array(N), wet: new Float32Array(N), hgt: new Float32Array(N) };
  }
  // box: the part of a layer that has ever been painted on, [x0, y0, x1, y1]. Outside it the layer is known to be empty,
  // so drawing and drying can pass it by. It only ever grows, until the layer is merged away or the sheet is cleared.
  function grow(l, x0, y0, x1, y1) { const b = l.box; if (!b) l.box = [x0, y0, x1, y1]; else { if (x0 < b[0]) b[0] = x0; if (y0 < b[1]) b[1] = y0; if (x1 > b[2]) b[2] = x1; if (y1 > b[3]) b[3] = y1; } }
  function bind(l) { ({ dcol, dcov, wcol, wamt, wet, hgt } = l); LAYERS = [[dcol, 3], [dcov, 1], [wcol, 3], [wamt, 1], [wet, 1], [hgt, 1]]; }
  const eachLayer = f => { for (const l of layers) { bind(l); f(l); } bind(layers[cur]); }; // do something to every layer in turn
  layers.push(makeLayer()); bind(layers[0]);
  const grain = new Float32Array(N), region = new Uint8Array(N), barrier = new Uint8Array(N);
  const PAPER = hexLin('#f4efe2');
  // The surface under the paint. Thin paint lets it show, and dry media catch on it.
  //   canvas: an even weave. linen: a finer, less regular weave. smooth: hot-pressed paper, nearly flat. rough: cold-pressed paper, pitted.
  const SURFACES = { canvas: 'Canvas', linen: 'Linen', smooth: 'Smooth paper', rough: 'Rough paper' };
  function makeSurface(kind) {
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const cell = kind === 'rough' ? 5 : 8, gw = (W / cell | 0) + 2, gh = (H / cell | 0) + 2, g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = x / cell, fy = y / cell, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const n = (g[y0 * gw + x0] * (1 - tx) + g[y0 * gw + x0 + 1] * tx) * (1 - ty) + (g[(y0 + 1) * gw + x0] * (1 - tx) + g[(y0 + 1) * gw + x0 + 1] * tx) * ty;
      let v;
      if (kind === 'linen') v = 0.5 + 0.2 * Math.sin(x * 1.7 + 2.5 * n) * Math.sin(y * 1.45) + 0.12 * Math.sin((x + y) * 0.23) + 0.35 * (n - .5);
      else if (kind === 'smooth') v = 0.5 + 0.22 * (n - .5);
      else if (kind === 'rough') v = 0.5 + 1.25 * (n - .5);
      else v = 0.55 * (0.5 + 0.25 * Math.sin(x * 1.05) * Math.sin(y * 1.05) + 0.25 * Math.sin((x + y) * 0.37) * Math.sin((x - y) * 0.41)) + 0.45 * n;
      grain[y * W + x] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
  }
  makeSurface('canvas');
  const blobs = new Float32Array(N); // smooth blotches, for the sponge
  { let seed = 99; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const gw = (W / 7 | 0) + 2, gh = (H / 7 | 0) + 2, g = new Float32Array(gw * gh); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = x / 7, fy = y / 7, x0 = fx | 0, y0 = fy | 0; let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      blobs[y * W + x] = (g[y0 * gw + x0] * (1 - tx) + g[y0 * gw + x0 + 1] * tx) * (1 - ty) + (g[(y0 + 1) * gw + x0] * (1 - tx) + g[(y0 + 1) * gw + x0 + 1] * tx) * ty;
    } }
  const view = $('#paint'), vctx = view.getContext('2d', { alpha: false });
  const lines = $('#lines'), lctx = lines.getContext('2d');
  for (const c of [view, lines]) { c.width = W; c.height = H; }
  const img = vctx.createImageData(W, H), px = img.data;
  let dirty = null; // the part of the picture that needs to be drawn again: [x0, y0, x1, y1]
  const touch = (x0, y0, x1, y1) => { dirty = dirty ? [Math.min(dirty[0], x0), Math.min(dirty[1], y0), Math.max(dirty[2], x1), Math.max(dirty[3], y1)] : [x0, y0, x1, y1]; };

  // light from the upper left; H is the direction half-way between light and eye
  // The light. look.light is where it comes from, in degrees clockwise from straight above the sheet; 315 is the upper left.
  // look.depth is how strongly thick paint shows, look.finish how much it shines (0 matte, 1 satin, 2 glossy).
  const look = { light: 315, depth: 1, finish: 1, surface: 'canvas' };
  let LX = 0, LY = 0, HX = 0, HY = 0, DEPTH = 2, SHINE = 1; const HZ = 0.92;
  function setLook(next = {}) {
    if (next.surface !== undefined && SURFACES[next.surface] && next.surface !== look.surface) { look.surface = next.surface; makeSurface(look.surface); }
    if (Number.isFinite(next.light)) look.light = ((next.light % 360) + 360) % 360;
    if (Number.isFinite(next.depth)) look.depth = Math.max(0, Math.min(2, next.depth));
    if ([0, 1, 2].includes(next.finish)) look.finish = next.finish;
    const a = look.light * Math.PI / 180; LX = 0.8 * Math.sin(a); LY = -0.8 * Math.cos(a); HX = LX * 0.42; HY = LY * 0.42;
    DEPTH = 2 * look.depth; SHINE = [0, 1, 2.2][look.finish];
    touch(0, 0, W - 1, H - 1);
  }
  const GLINT = new Float32Array(1025); for (let i = 0; i <= 1024; i++) GLINT[i] = Math.pow(i / 1024, 40); // how sharply a highlight falls off
  function render() {
    if (!dirty) return;
    const x0 = Math.max(0, dirty[0] - 2), y0 = Math.max(0, dirty[1] - 2), x1 = Math.min(W - 1, dirty[2] + 2), y1 = Math.min(H - 1, dirty[3] + 2);
    dirty = null;
    if (x1 < x0 || y1 < y0) return;
    const shown = layers.filter(l => l.visible && l.opacity > 0 && l.box), vis = [];
    for (let y = y0; y <= y1; y++) {
      // only layers with paint on or beside this row matter here
      vis.length = 0; let lo = W, hi = -1;
      for (const l of shown) if (y >= l.box[1] - 1 && y <= l.box[3] + 1) { vis.push(l); if (l.box[0] - 1 < lo) lo = l.box[0] - 1; if (l.box[2] + 1 > hi) hi = l.box[2] + 1; }
      const nv = vis.length;
      for (let x = x0, i = y * W + x; x <= x1; x++, i++) {
        const tex = grain[i], pt = 0.965 + 0.035 * tex, j = i * 3, o = i * 4;
        const il = x > 0 ? i - 1 : i, ir = x < W - 1 ? i + 1 : i, iu = y > 0 ? i - W : i, id = y < H - 1 ? i + W : i; // at the edge of the sheet a spot stands in for its missing neighbour
        let r = PAPER[0] * pt, g = PAPER[1] * pt, b = PAPER[2] * pt;
        if (x < lo || x > hi) { // bare sheet, nowhere near paint: only the weave catches the light
          let shade = 1 + ((grain[il] - grain[ir]) * LX + (grain[iu] - grain[id]) * LY) * 0.05 * DEPTH; shade = shade < .55 ? .55 : shade > 1.45 ? 1.45 : shade;
          r *= shade; g *= shade; b *= shade;
        } else {
          // from the bottom layer up: color over color, and the thicknesses add
          let bare = 1, w = 0, hl = 0, hr = 0, hu = 0, hd = 0;
          for (let v = 0; v < nv; v++) {
            const l = vis[v], op = l.opacity, d = l.dcov[i], a = l.wamt[i], hg = l.hgt;
            if (d > 0 || a > 0) { // the layer's own two coats first, wet over dry; then the whole layer is as solid as it is set
              const cl = a + (1 - a) * d, k = cl * op, fd = (1 - a) * d / cl, fa = a / cl, dc = l.dcol, wc = l.wcol;
              r += (dc[j] * fd + wc[j] * fa - r) * k; g += (dc[j + 1] * fd + wc[j + 1] * fa - g) * k; b += (dc[j + 2] * fd + wc[j + 2] * fa - b) * k;
              bare *= 1 - k; const lw = l.wet[i] * a * op; if (lw > w) w = lw;
            }
            hl += hg[il] * op; hr += hg[ir] * op; hu += hg[iu] * op; hd += hg[id] * op;
          }
          const c = 1 - bare, lift = 0.05 * (1 - 0.7 * c); // the weave of the canvas shows where paint is thin
          hl += grain[il] * lift; hr += grain[ir] * lift; hu += grain[iu] * lift; hd += grain[id] * lift;
          const gx = (hl - hr) * DEPTH, gy = (hu - hd) * DEPTH;
          let shade = 1 + (gx * LX + gy * LY); shade = shade < .55 ? .55 : shade > 1.45 ? 1.45 : shade;
          let shine = 0;
          if (c > 0 && SHINE) { // only paint shines; glossy paint even when dry
            const nh = (gx * HX + gy * HY + HZ) / Math.sqrt(gx * gx + gy * gy + 1);
            if (nh > 0) shine = GLINT[nh >= 1 ? 1024 : (nh * 1024) | 0] * c * ((0.05 + 0.32 * w) * SHINE + (SHINE > 1 ? 0.1 : 0));
          }
          const dim = (1 - 0.05 * w) * shade;
          r = r * dim + shine; g = g * dim + shine; b = b * dim + shine;
        }
        px[o] = SRGB[r <= 0 ? 0 : r >= 1 ? 2048 : (r * 2048) | 0]; px[o + 1] = SRGB[g <= 0 ? 0 : g >= 1 ? 2048 : (g * 2048) | 0]; px[o + 2] = SRGB[b <= 0 ? 0 : b >= 1 ? 2048 : (b * 2048) | 0]; px[o + 3] = 255;
      }
    }
    vctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }
  (function frame() { render(); requestAnimationFrame(frame); })();

  /* ---------- brushes ---------- */
  // kind: 'paint' lays a wet coat that mixes; 'dry' marks the dry coat directly; 'glaze' stains it with see-through color.
  // flow: how much paint a touch leaves. wet: how wet that paint is. pickup: how much wet paint the brush lifts
  // and carries. thick: how much it builds up. hard: how sharp the edge is. texture: how much the canvas shows through.
  // gaps: the share of a fan brush's width where no tuft touches.
  // More: flat: a blade or flat brush, this wide for its length. thin: a finer tip. speckle: the share of spots a spray reaches
  // at each touch. blob: how much of a sponge misses the sheet. group: where it is listed.
  const BRUSHES = {
    oil:      { name: 'Oil brush', group: 'Paint', kind: 'paint', flow: .8, wet: 1, pickup: .30, thick: .9, hard: .55, bristles: .6, texture: .1, runsOut: .00035 },
    flat:     { name: 'Flat brush', group: 'Paint', kind: 'paint', flow: .8, wet: 1, pickup: .30, thick: .7, hard: .8, bristles: .7, texture: .1, runsOut: .0005, flat: .32 },
    fan:      { name: 'Fan brush', group: 'Paint', kind: 'paint', flow: .75, wet: 1, pickup: .20, thick: .4, hard: .7, bristles: .5, texture: .15, runsOut: .0012, flat: .16, gaps: .55 },
    detail:   { name: 'Detail brush', group: 'Paint', kind: 'paint', flow: .9, wet: 1, pickup: .15, thick: .5, hard: .7, bristles: .2, texture: 0, runsOut: .0002, thin: .3 },
    knife:    { name: 'Palette knife', group: 'Paint', kind: 'paint', flow: 1, wet: 1, pickup: .55, thick: 1.5, hard: .9, bristles: .10, texture: 0, runsOut: .0012, flat: .45, blade: true },
    sponge:   { name: 'Sponge', group: 'Paint', kind: 'paint', flow: .7, wet: .8, pickup: .10, thick: .35, hard: .5, bristles: 0, texture: .2, runsOut: .0015, blob: .5 },
    water:    { name: 'Watercolor', group: 'Thin color', kind: 'glaze', flow: .16, wet: .9, pickup: .10, thick: 0, hard: .15, bristles: 0, texture: .05, runsOut: 0 },
    glaze:    { name: 'Glaze', group: 'Thin color', kind: 'glaze', flow: .10, wet: 0, pickup: 0, thick: 0, hard: .5, bristles: .15, texture: 0, runsOut: 0 },
    marker:   { name: 'Marker', group: 'Thin color', kind: 'glaze', flow: .45, wet: 0, pickup: 0, thick: 0, hard: .9, bristles: 0, texture: 0, runsOut: 0, flat: .5, thin: .6 },
    spray:    { name: 'Spray', group: 'Thin color', kind: 'dry', flow: .35, wet: 0, pickup: 0, thick: 0, hard: 0, bristles: 0, texture: 0, runsOut: 0, speckle: .14 },
    pastel:   { name: 'Soft pastel', group: 'Dry', kind: 'dry', flow: .6, wet: 0, pickup: 0, thick: .1, hard: .45, bristles: 0, texture: .9, runsOut: 0 },
    charcoal: { name: 'Charcoal', group: 'Dry', kind: 'dry', flow: .5, wet: 0, pickup: 0, thick: .05, hard: .3, bristles: 0, texture: .8, runsOut: 0, flat: .4, thin: .5 },
    pencil:   { name: 'Pencil', group: 'Dry', kind: 'dry', flow: .55, wet: 0, pickup: 0, thick: 0, hard: .5, bristles: 0, texture: .65, runsOut: 0, thin: .12 },
    ink:      { name: 'Ink pen', group: 'Dry', kind: 'dry', flow: 1, wet: 0, pickup: 0, thick: .04, hard: .85, bristles: 0, texture: 0, runsOut: 0, thin: .22 },
    blend:    { name: 'Blender', group: 'Tools', kind: 'blend', flow: .5, wet: 0, pickup: .6, thick: 0, hard: .25, bristles: .5, texture: 0, runsOut: 0 },
    scrape:   { name: 'Scraper', group: 'Tools', kind: 'erase', flow: .8, wet: 0, pickup: 0, thick: 0, hard: .6, bristles: .3, texture: .2, runsOut: 0 },
  };
  const st = { brush: 'oil', color: hexLin('#2a3fb0'), size: 34, paint: .8, water: .8, inside: true, drying: 'slow', picking: false, page: '', showLines: true };
  const streak = new Float32Array(32);
  let paintC = [0, 0, 0], load = 1, masked = false, undoNow = null, last = null, lastAngle = 0, carry = 0;
  // rev counts every change to the painting, Undo included. The painting is unsaved while rev differs from savedRev.
  let rev = 0, savedRev = 0, painted = false, strokes = 0, dried = 0, dryLog = 0;
  const unsaved = () => rev !== savedRev;

  /* undo: before a stroke changes a 100 x 100 tile for the first time, the tile is kept */
  const TILE = 100, TW = Math.ceil(W / TILE), undo = [];
  function keepTile(tx, ty) {
    const key = ty * TW + tx; if (undoNow.has(key)) return;
    const x0 = tx * TILE, y0 = ty * TILE, w = Math.min(TILE, W - x0), h = Math.min(TILE, H - y0);
    const t = { x0, y0, w, h, data: LAYERS.map(([arr, n]) => { const keep = new Float32Array(w * h * n); for (let y = 0; y < h; y++) { const a = ((y0 + y) * W + x0) * n; keep.set(arr.subarray(a, a + w * n), y * w * n); } return keep; }) };
    undoNow.set(key, t);
  }
  function undoLast() {
    if (active !== null) return;
    const tiles = undo.pop(); if (!tiles) return;
    bind(tiles.layer); // a stroke is taken back on the layer it was made on, whichever layer is being painted now
    // The sheet has gone on drying since this stroke was made. What comes back must be as dry as the paint
    // around it, or one stripe would end up half wet and half dry.
    const fade = Math.exp(dryLog - tiles.dryLog), all = tiles.dried !== dried;
    for (const t of tiles.values()) {
      LAYERS.forEach(([arr, n], li) => { for (let y = 0; y < t.h; y++) arr.set(t.data[li].subarray(y * t.w * n, (y + 1) * t.w * n), ((t.y0 + y) * W + t.x0) * n); });
      if (all || fade < 1) for (let y = t.y0; y < t.y0 + t.h; y++) for (let i = y * W + t.x0, e = i + t.w; i < e; i++) { if (all || wet[i] * fade < .05) { if (wet[i] > 0 || wamt[i] > 0) settle(i); } else wet[i] *= fade; }
      touch(t.x0, t.y0, t.x0 + t.w, t.y0 + t.h);
    }
    bind(layers[cur]); rev++; $('#undo').disabled = !undo.length;
  }

  // a brush piles paint up to a height of 3. Paint already higher than that (merged layers can be) is left as high as it is
  const pile = (h, add) => h >= 3 ? h : Math.min(3, h + add);

  /* one touch of the brush at (cx, cy) */
  let dabs = 0;
  function dab(cx, cy, pressure, angle) {
    dabs++;
    const B = BRUSHES[st.brush], r = Math.max(1.5, st.size * (B.thin || 1) * (0.55 + 0.6 * pressure) / 2);
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    if (x1 < x0 || y1 < y0) return;
    for (let ty = (y0 / TILE) | 0; ty <= (y1 / TILE) | 0; ty++) for (let tx = (x0 / TILE) | 0; tx <= (x1 / TILE) | 0; tx++) keepTile(tx, ty);
    const sn = Math.sin(angle), cs = Math.cos(angle), flow = B.flow * st.paint * (0.45 + 0.75 * pressure) * load;
    const wetness = B.wet * st.water, [br, bg, bb] = paintC;
    loadBrushPaint(br, bg, bb);
    let pr = 0, pg = 0, pb = 0, pw = 0, area = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0, i = y * W + x; x <= x1; x++, i++) {
      if (masked && !region[i]) continue;
      const dx = x - cx, dy = y - cy;
      let d = Math.sqrt(dx * dx + dy * dy) / r;
      if (B.flat) d = Math.max(Math.abs(dx * cs + dy * sn) / (r * B.flat), Math.abs(-dx * sn + dy * cs) / r); // a blade or a flat brush, not a disc
      if (d >= 1) continue;
      let m = d <= B.hard ? 1 : (1 - d) / (1 - B.hard); m = m * m * (3 - 2 * m);
      const across = (-dx * sn + dy * cs) / r, s = streak[((across + 1) * 15.5) | 0];
      if (B.gaps && s < B.gaps) continue; // a fan brush touches the sheet only where its tufts are
      if (B.bristles) m *= 1 - B.bristles * (1 - s);
      if (B.blob) { // a sponge reaches the sheet in soft-edged blobs, in different places on every stroke
        const n = blobs[(i + strokes * 7919 * 131) % N]; if (n < B.blob - .06) continue; if (n < B.blob + .06) m *= (n - B.blob + .06) / .12;
      } else if (B.speckle) { // a spray reaches it in fine dots, different at every touch
        let h = ((x * 73856093) ^ (y * 19349663) ^ (dabs * 2654435761)) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; if ((h >>> 8) / 16777216 > B.speckle) continue;
      }
      if (B.texture) { const t = (grain[i] + pressure * 0.3 - 0.42) / 0.3; m *= 1 - B.texture * (t <= 0 ? 1 : t >= 1 ? 0 : 1 - t); } // dry media skip the hollows of the canvas
      if (m <= .003) continue;
      area += m;
      const j = i * 3, wa = wamt[i], w = wet[i], a = Math.min(1, m * flow);
      if (wa > .02 && w > .02) { const k = m * w * wa; pr += wcol[j] * k; pg += wcol[j + 1] * k; pb += wcol[j + 2] * k; pw += k; }
      if (B.kind === 'erase') { wamt[i] = wa * (1 - a); dcov[i] *= 1 - a; hgt[i] *= 1 - a; continue; }
      if (B.kind === 'blend') { // stirs the wet coat only; dry paint does not move. Its first touch only picks paint up: it brings no color of its own
        if (carry && wa > .02 && w > .02) { mixWithBrush(wcol[j], wcol[j + 1], wcol[j + 2], a * w); wcol[j] = out3[0]; wcol[j + 1] = out3[1]; wcol[j + 2] = out3[2]; hgt[i] *= 1 - 0.3 * a * w; }
        continue;
      }
      if (B.kind === 'glaze') { // thin, see-through color that stains the dry coat; fresh washes run into each other
        if (wa > .02) { // over wet body color the wash runs into it, on top, where it can be seen
          mixWithBrush(wcol[j], wcol[j + 1], wcol[j + 2], a * 1.6 > 1 ? 1 : a * 1.6); wcol[j] = out3[0]; wcol[j + 1] = out3[1]; wcol[j + 2] = out3[2];
          continue;
        }
        const d = dcov[i];
        if (d < .02) { dcol[j] = br; dcol[j + 1] = bg; dcol[j + 2] = bb; }
        else if (w > .05 && wa < .02) { mixWithBrush(dcol[j], dcol[j + 1], dcol[j + 2], a * 1.6 > 1 ? 1 : a * 1.6); dcol[j] = out3[0]; dcol[j + 1] = out3[1]; dcol[j + 2] = out3[2]; }
        else { const t = a * 1.4 > 1 ? 1 : a * 1.4; dcol[j] *= 1 - t + t * br; dcol[j + 1] *= 1 - t + t * bg; dcol[j + 2] *= 1 - t + t * bb; }
        const edge = Math.sqrt(dx * dx + dy * dy) / r;
        dcov[i] = d + (1 - d) * a * (0.55 + 0.45 * edge * edge); // a little more color gathers at the edge of a wash
        if (wa < .02) wet[i] = Math.min(1, w + wetness * a * 3);
        continue;
      }
      if (B.kind === 'dry') { // chalk and ink cover what is there. On dry paint they stay put; on wet paint they sit in the wet coat, on top
        if (wa > .02) {
          wcol[j] += (br - wcol[j]) * a; wcol[j + 1] += (bg - wcol[j + 1]) * a; wcol[j + 2] += (bb - wcol[j + 2]) * a;
          wamt[i] = wa + (1 - wa) * a; hgt[i] = pile(hgt[i], a * B.thick * 0.2);
          continue;
        }
        const d = dcov[i];
        if (d < .02) { dcol[j] = br; dcol[j + 1] = bg; dcol[j + 2] = bb; } else { dcol[j] += (br - dcol[j]) * a; dcol[j + 1] += (bg - dcol[j + 1]) * a; dcol[j + 2] += (bb - dcol[j + 2]) * a; }
        dcov[i] = d + (1 - d) * a; hgt[i] = pile(hgt[i], a * B.thick * 0.2);
        continue;
      }
      // body color: a wet coat. It mixes with wet paint already there, and simply lies over dry paint.
      if (wa < .02) { wcol[j] = br; wcol[j + 1] = bg; wcol[j + 2] = bb; }
      else { mixWithBrush(wcol[j], wcol[j + 1], wcol[j + 2], w > .05 ? a : 1 - (1 - a) * (1 - a)); wcol[j] = out3[0]; wcol[j + 1] = out3[1]; wcol[j + 2] = out3[2]; }
      wamt[i] = wa + (1 - wa) * a;
      wet[i] = Math.min(1, w + (1 - w) * (0.4 + 0.6 * wetness) * (a > .5 ? 1 : a * 2));
      if (B.thick) { const add = a * B.thick * (0.35 + 0.65 * s) * 0.5; hgt[i] = B.blade ? hgt[i] * (1 - a * .6) + add * 1.2 : pile(hgt[i], add * 0.6); }
    }
    // wet paint under the brush climbs into the bristles and travels on
    if (pw > 0 && B.pickup) {
      const rate = Math.min(.8, B.pickup * Math.min(1, pw / Math.max(area, 1) * 2.5));
      if (B.kind === 'blend' && !carry) { paintC = [pr / pw, pg / pw, pb / pw]; carry = 1; }
      else paintC = mixColors(paintC, [pr / pw, pg / pw, pb / pw], rate);
    }
    // ...while the brush keeps feeding its own paint from higher up the bristles, as long as it has some
    if (B.kind === 'paint') paintC = mixColors(paintC, st.color, 0.10 * load);
    grow(layers[cur], x0, y0, x1, y1); touch(x0, y0, x1, y1);
  }

  function stroke(x, y, pressure) {
    const B = BRUSHES[st.brush];
    if (!last) { last = { x, y }; dab(x, y, pressure, lastAngle); return; }
    const dx = x - last.x, dy = y - last.y, dist = Math.hypot(dx, dy), step = Math.max(1, st.size * (B.thin || 1) * 0.11 * (B.flat ? Math.min(1, B.flat * 2.2) : 1)); // a thin blade needs its touches closer together
    if (dist < step) return;
    lastAngle = Math.atan2(dy, dx);
    for (let t = step; t <= dist; t += step) {
      dab(last.x + dx * t / dist, last.y + dy * t / dist, pressure, lastAngle);
      if (B.runsOut) load = Math.max(.3, load - B.runsOut * step); // the brush slowly runs out of paint
    }
    const done = Math.floor(dist / step) * step; last = { x: last.x + dx * done / dist, y: last.y + dy * done / dist };
  }

  /* inside the lines: the shape the stroke starts in, found by spreading out until the outlines stop it */
  function findRegion(sx, sy) {
    region.fill(0);
    let p0 = sy * W + sx;
    if (barrier[p0]) { // the stroke began right on an outline: take the nearest spot that is not a line
      let best = -1, bd = 1e9;
      for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const x = sx + dx, y = sy + dy; if (x >= 0 && y >= 0 && x < W && y < H && !barrier[y * W + x] && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = y * W + x; } }
      if (best < 0) return false;
      p0 = best;
    }
    const stack = [p0];
    while (stack.length) {
      let q = stack.pop(), x = q % W; const y = (q - x) / W;
      while (x > 0 && !region[q - 1] && !barrier[q - 1]) { x--; q--; }
      let up = false, down = false;
      while (x < W && !region[q] && !barrier[q]) {
        region[q] = 1;
        if (y > 0) { const u = q - W; if (!region[u] && !barrier[u]) { if (!up) { stack.push(u); up = true; } } else up = false; }
        if (y < H - 1) { const v = q + W; if (!region[v] && !barrier[v]) { if (!down) { stack.push(v); down = true; } } else down = false; }
        x++; q++;
      }
    }
    for (let pass = 0; pass < 3; pass++) { // let the paint tuck a little under the outline
      const add = [];
      for (let i = W; i < N - W; i++) if (!region[i] && barrier[i] && (region[i - 1] || region[i + 1] || region[i - W] || region[i + W])) add.push(i);
      for (const i of add) region[i] = 1;
    }
    return true;
  }

  /* ---------- pointer ----------
     One finger, a mouse or the pen paints. Two fingers zoom and move the sheet, and never paint.
     While the pen is on or near the glass, and for a moment after, touches are ignored: that is the resting hand.
     The rules, in one place:
       - A stroke begins on the sheet. From then on its moves and its end are followed anywhere on the page,
         so nothing is lost when a finger slides off the sheet.
       - Exactly two fingers zoom. Whenever the number of fingers changes, zooming starts afresh from where
         they are now, so a third finger or a lifted one cannot make the sheet jump.
       - Once two fingers have been down, no finger paints or picks until all are lifted.
       - The pen always wins: a mark the hand began is taken back the moment the pen touches or comes near.
       - Picking a color with a finger happens when the finger lifts, so a pinch never picks. */
  let active = null, opening = false, penDown = null, lastPen = -1e9, zoom = 1, panX = 0, panY = 0, pinch = null, afterPinch = false, pickWith = null;
  const fingers = new Map(); // touches now on the sheet: id -> {x, y}
  const pos = e => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height, p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.6 }; };
  const stage = $('#stage'), easel = stage.parentElement;
  function place() { // keep the sheet on the easel: it may be moved only as far as it is enlarged
    zoom = Math.max(1, Math.min(8, zoom));
    const mx = (zoom - 1) * stage.offsetWidth / 2, my = (zoom - 1) * stage.offsetHeight / 2;
    panX = Math.max(-mx, Math.min(mx, panX)); panY = Math.max(-my, Math.min(my, panY));
    stage.style.transform = zoom === 1 ? '' : `translate(${panX}px,${panY}px) scale(${zoom})`;
    $('#fit').hidden = zoom === 1;
  }
  // enlarge to z while the spot of the sheet that was under (fx, fy) ends up under (tx, ty)
  function zoomAbout(z, fx, fy, tx, ty, z0 = zoom, px0 = panX, py0 = panY) {
    const r = easel.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    z = Math.max(1, Math.min(8, z));
    panX = tx - cx - z * (fx - cx - px0) / z0; panY = ty - cy - z * (fy - cy - py0) / z0; zoom = z; place();
  }
  let strokeColor = null;
  function dropStroke() { // a stroke that turns out to be the start of a two-finger move is taken back as if it never began
    if (active === null) return;
    active = null; strokeColor = null;
    if (undoNow) for (const t of undoNow.values()) {
      LAYERS.forEach(([arr, n], li) => { for (let y = 0; y < t.h; y++) arr.set(t.data[li].subarray(y * t.w * n, (y + 1) * t.w * n), ((t.y0 + y) * W + t.x0) * n); });
      touch(t.x0, t.y0, t.x0 + t.w, t.y0 + t.h);
    }
    undoNow = null;
  }
  const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const rebase = () => { pinch = fingers.size === 2 ? { ...spread(), zoom, panX, panY } : null; }; // zooming starts afresh from the fingers as they are now
  const handResting = () => penDown !== null || performance.now() - lastPen < 800;
  const inSheet = p => p.x >= 0 && p.y >= 0 && p.x < W && p.y < H;
  function begin(e, p) {
    active = e.pointerId;
    undoNow = new Map(); last = null; load = 1; carry = 0;
    paintC = st.color.slice(); strokeColor = BRUSHES[st.brush].kind !== 'erase' && BRUSHES[st.brush].kind !== 'blend' ? st.color.slice() : null; // listed under "Used" only if this stroke is kept
    strokes++; let seed = (strokes * 2654435761) >>> 0; // each stroke has its own bristles, the same on every run
    for (let i = 0; i < 32; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; streak[i] = 0.25 + 0.75 * seed / 4294967296; }
    masked = st.inside && !!st.page && findRegion(Math.max(0, Math.min(W - 1, p.x | 0)), Math.max(0, Math.min(H - 1, p.y | 0)));
    stroke(p.x, p.y, p.p);
  }
  stage.addEventListener('pointerdown', e => {
    if (e.button > 0 || opening) return; // nothing is taken in while a saved painting is still opening
    const pen = e.pointerType === 'pen', finger = e.pointerType === 'touch';
    if (pen) { lastPen = performance.now(); penDown = e.pointerId; dropStroke(); fingers.clear(); pinch = null; afterPinch = false; pickWith = null; } // the pen wins over whatever the hand was doing
    if (finger) {
      if (handResting()) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size >= 2) { dropStroke(); pickWith = null; afterPinch = true; rebase(); e.preventDefault(); return; }
      if (afterPinch) return;
    }
    if (active !== null) return;
    e.preventDefault();
    const p = pos(e);
    if (st.picking) { if (finger) pickWith = e.pointerId; else if (inSheet(p)) pick(p.x | 0, p.y | 0); return; }
    if (!layers[cur].visible) { say('This layer is hidden. Show it, or choose another, to paint.'); return; }
    begin(e, p);
  });
  // moves and endings are followed on the whole page, so a finger that leaves the sheet is never lost track of
  addEventListener('pointermove', e => {
    if (e.pointerType === 'pen') { // the pen is near: whatever the hand had begun is taken back, a stroke, a zoom or a pick
      lastPen = performance.now(); if (active !== null && active !== e.pointerId) dropStroke();
      if (fingers.size || pickWith !== null) { fingers.clear(); pinch = null; afterPinch = false; pickWith = null; }
    }
    if (fingers.has(e.pointerId)) {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && fingers.size === 2) { const g = spread(); zoomAbout(pinch.zoom * g.d / pinch.d, pinch.x, pinch.y, g.x, g.y, pinch.zoom, pinch.panX, pinch.panY); return; }
    }
    if (e.pointerId !== active) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (list.length ? list : [e])) { const p = pos(ev); stroke(p.x, p.y, p.p); }
  });
  const UNDO_STEPS = 30, UNDO_BYTES = 120e6; // how far back Undo goes: thirty strokes, or less when they were very large
  const lift = e => {
    if (e.pointerType === 'pen') { lastPen = performance.now(); if (penDown === e.pointerId) penDown = null; }
    if (fingers.delete(e.pointerId)) { rebase(); if (!fingers.size) afterPinch = false; }
    if (pickWith === e.pointerId) { pickWith = null; const p = pos(e); if (e.type === 'pointerup' && st.picking && inSheet(p)) pick(p.x | 0, p.y | 0); }
    if (e.pointerId !== active) return;
    active = null;
    if (undoNow && undoNow.size) {
      undoNow.dried = dried; undoNow.dryLog = dryLog; undoNow.layer = layers[cur]; undoNow.bytes = 0; for (const t of undoNow.values()) undoNow.bytes += t.w * t.h * 40;
      undo.push(undoNow); let sum = 0; for (const u of undo) sum += u.bytes;
      while (undo.length > 1 && (undo.length > UNDO_STEPS || sum > UNDO_BYTES)) sum -= undo.shift().bytes;
      $('#undo').disabled = false; rev++; painted = true;
      if (strokeColor) usedColor(strokeColor);
    }
    undoNow = null; strokeColor = null;
  };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  // if the page loses the pointers altogether (another app, a system gesture), nothing is left half-held
  addEventListener('blur', () => { fingers.clear(); pinch = null; afterPinch = false; pickWith = null; penDown = null; if (active !== null) lift({ pointerId: active, pointerType: 'mouse', type: 'pointercancel' }); });
  // a mouse wheel, or two fingers on a trackpad, zooms about the pointer
  easel.addEventListener('wheel', e => { e.preventDefault(); zoomAbout(zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY, e.clientX, e.clientY); }, { passive: false });
  $('#fit').addEventListener('click', () => { zoom = 1; panX = panY = 0; place(); });
  addEventListener('resize', place);
  stage.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- drying ---------- */
  let anyWet = false;
  // a wet coat that has dried joins the dry coat underneath, and from then on is only ever covered
  function settle(i) {
    const a = wamt[i]; if (a > 0) { const j = i * 3, d = dcov[i], c = a + (1 - a) * d; if (c > 0) { const k = a / c; dcol[j] += (wcol[j] - dcol[j]) * k; dcol[j + 1] += (wcol[j + 1] - dcol[j + 1]) * k; dcol[j + 2] += (wcol[j + 2] - dcol[j + 2]) * k; } dcov[i] = c; wamt[i] = 0; }
    wet[i] = 0;
  }
  setInterval(() => {
    if (st.drying === 'wet' || active !== null) return;
    const k = st.drying === 'fast' ? 0.80 : 0.955; let some = false;
    let wx0 = W, wy0 = H, wx1 = -1, wy1 = -1; // the part of the sheet where anything was still wet
    eachLayer(l => { if (!l.box) return; const [bx0, by0, bx1, by1] = l.box;
      for (let y = by0; y <= by1; y++) { let any = false;
        for (let x = bx0, i = y * W + bx0; x <= bx1; x++, i++) { const w = wet[i]; if (w > 0) { if (w < .05) settle(i); else wet[i] = w * k; any = true; if (x < wx0) wx0 = x; if (x > wx1) wx1 = x; } }
        if (any) { some = true; if (y < wy0) wy0 = y; if (y > wy1) wy1 = y; } } });
    if (some) dryLog += Math.log(k);
    if (some) touch(wx0, wy0, wx1, wy1);
    anyWet = some;
  }, 1500);
  function dryAll() {
    eachLayer(l => { if (!l.box) return; const [bx0, by0, bx1, by1] = l.box;
      for (let y = by0; y <= by1; y++) for (let x = bx0, i = y * W + bx0; x <= bx1; x++, i++) if (wet[i] > 0 || wamt[i] > 0) settle(i);
      touch(bx0, by0, bx1, by1); });
    dried++;
  }

  /* ---------- coloring pages ---------- */
  // coloring pages a grown-up has switched off in the app stay off here too
  const hiddenPages = (() => { try { return (JSON.parse(localStorage.getItem('doodle.settings')) || {}).hideColor || []; } catch { return []; } })();
  const LESSONS = (window.DOODLE_LESSONS || []).filter(l => !hiddenPages.includes(l.id));
  const PAGES = (window.ATELIER_PAGES || []).filter(g => g && typeof g.id === 'string' && Array.isArray(g.paths));
  function setPage(id) {
    st.page = id; st.showLines = true; lctx.clearRect(0, 0, W, H); barrier.fill(0); // a newly chosen page always shows its outline: an unseen outline would still stop the paint
    const fine = PAGES.find(g => g.id === id), lesson = fine || LESSONS.find(l => l.id === id);
    if (lesson) {
      lctx.save(); lctx.scale(W / 1000, W / 1000); lctx.lineCap = lctx.lineJoin = 'round'; lctx.strokeStyle = '#26232e'; lctx.lineWidth = fine ? 3.2 : 6; // the intricate pages have finer lines
      for (const d of fine ? fine.paths : lesson.steps.map(s => s.paths).flat(Infinity)) {
        const path = new Path2D(d);
        if (fine && fine.overlap) { lctx.globalCompositeOperation = 'destination-out'; lctx.fill(path); lctx.globalCompositeOperation = 'source-over'; } // each shape hides the lines behind it, like scales
        lctx.stroke(path);
      }
      lctx.restore();
      const a = lctx.getImageData(0, 0, W, H).data; for (let i = 0; i < N; i++) barrier[i] = a[i * 4 + 3] > 90 ? 1 : 0;
    }
    $('#insideRow').hidden = !lesson; showLayers();
  }

  /* ---------- colors ---------- */
  const PIGMENTS = [['Titanium white', '#f7f4ea'], ['Lemon yellow', '#f6dc3a'], ['Cadmium yellow', '#f6b915'], ['Yellow ochre', '#c98f2b'], ['Cadmium red', '#d9261c'], ['Alizarin crimson', '#a3162e'],
    ['Rose', '#e0558a'], ['Ultramarine', '#2a3fb0'], ['Cerulean', '#2f86c9'], ['Viridian', '#1f8a6a'], ['Sap green', '#5a7d2a'], ['Burnt sienna', '#8a4a26'], ['Burnt umber', '#4a3220'], ['Payne\'s grey', '#3a4350'], ['Ivory black', '#17151a']];
  function setColor(lin, name = '') {
    st.color = lin; st.picking = false; $('#pick').classList.remove('on');
    $('#chip').style.background = linHex(lin); $('#chipName').textContent = name || 'Mixed color'; $('#any').value = linHex(lin);
    document.querySelectorAll('.pigment').forEach(b => b.classList.toggle('sel', b.dataset.name === name));
  }
  function seen(i) { // the color the eye sees at one spot through all the layers that are shown, without light and shadow
    const j = i * 3, c = PAPER.slice(); let bare = 1;
    for (const l of layers) if (l.visible) {
      const d = l.dcov[i], a = l.wamt[i]; if (!(d > 0 || a > 0)) continue;
      const cl = a + (1 - a) * d, k = cl * l.opacity, fd = (1 - a) * d / cl, fa = a / cl;
      for (let n = 0; n < 3; n++) c[n] += (l.dcol[j + n] * fd + l.wcol[j + n] * fa - c[n]) * k;
      bare *= 1 - k;
    }
    return { color: c, cover: 1 - bare };
  }
  function pick(x, y) { setColor(seen(y * W + x).color); }
  $('#pigments').innerHTML = PIGMENTS.map(([n, h]) => `<button class="pigment" data-name="${n}" data-hex="${h}" style="background:${h}" title="${n}" aria-label="${n}"></button>`).join('');
  document.querySelectorAll('.pigment').forEach(b => b.addEventListener('click', () => setColor(hexLin(b.dataset.hex), b.dataset.name)));
  $('#pick').addEventListener('click', () => { st.picking = !st.picking; $('#pick').classList.toggle('on', st.picking); });

  /* The mixing tray: paint is added a dab at a time and mixes there the way it would on a palette.
     Recent colors are the last ones painted with. Kept colors stay on this device until taken off. */
  const tray = []; // the dabs in it: [color, parts]
  const sw = (c, attrs) => `<button class="swatch" ${attrs} style="background:${linHex(c)}"></button>`;
  const trayMix = () => tray.length ? (tray.length === 1 ? tray[0][0].slice() : mixMany(tray)) : null; // every dab weighs the same, whichever order they went in
  function showTray() {
    const mix = trayMix();
    $('#trayMix').style.background = mix ? linHex(mix) : 'transparent'; $('#trayMix').disabled = !mix; $('#trayEmpty').disabled = !mix;
    $('#trayDabs').innerHTML = tray.map(([c, n]) => `<i style="background:${linHex(c)};flex:${n}"></i>`).join('');
    $('#trayHint').hidden = !!mix;
  }
  $('#trayAdd').addEventListener('click', () => {
    const c = st.color, same = tray.find(d => linHex(d[0]) === linHex(c));
    if (same) same[1]++; else if (tray.length < 8) tray.push([c.slice(), 1]); else return say('The tray is full. Use the mix, or empty it.');
    showTray();
  });
  $('#trayMix').addEventListener('click', () => { const m = trayMix(); if (m) setColor(m); });
  $('#trayEmpty').addEventListener('click', () => { tray.length = 0; showTray(); });
  const recent = [];
  function usedColor(c) { // called when a stroke begins
    const h = linHex(c), at = recent.findIndex(r => linHex(r) === h);
    if (at === 0) return; if (at > 0) recent.splice(at, 1);
    recent.unshift(c.slice()); recent.length = Math.min(recent.length, 8);
    $('#recentRow').hidden = false;
    $('#recent').innerHTML = recent.map((r, n) => sw(r, `data-recent="${n}" aria-label="A color used before"`)).join('');
  }
  $('#recent').addEventListener('click', e => { const b = e.target.closest('[data-recent]'); if (b) setColor(recent[+b.dataset.recent].slice()); });
  // Kept colors: only colors, six letters and digits each, in this browser's own storage. Showing them never writes.
  // Every change starts from what is stored at that moment, so another open window's colors are not lost, and the
  // list on screen changes only once the change has really been stored.
  const readKept = () => { try { const v = JSON.parse(localStorage.getItem('doodle.paint.kept')); return (Array.isArray(v) ? v : []).filter(h => typeof h === 'string' && /^#[0-9a-f]{6}$/.test(h)).slice(0, 12); } catch { return []; } };
  let keptColors = readKept(), taking = false;
  function changeKept(change) { // change(list) returns the new list, or a message when there is nothing to do
    const next = change(readKept()); if (typeof next === 'string') { keptColors = readKept(); showKept(); return say(next); }
    try { localStorage.setItem('doodle.paint.kept', JSON.stringify(next)); } catch { keptColors = readKept(); showKept(); return say('That could not be kept on this device just now.'); }
    keptColors = readKept(); if (!keptColors.length) taking = false; showKept();
  }
  function showKept() {
    $('#kept').innerHTML = keptColors.map(h => `<button class="swatch${taking ? ' off' : ''}" data-kept="${h}" style="background:${h}" aria-label="${taking ? 'Take this kept color off' : 'A color you kept'}"></button>`).join('');
    $('#keptNone').hidden = keptColors.length > 0; $('#keptEdit').hidden = !keptColors.length; $('#keptEdit').textContent = taking ? 'Done' : 'Take off'; $('#keptEdit').classList.toggle('on', taking);
  }
  $('#keep').addEventListener('click', () => {
    const h = linHex(st.color); taking = false;
    changeKept(list => list.includes(h) ? 'That color is already kept.' : list.length >= 12 ? 'Twelve kept colors is the most. Take one off first.' : [...list, h]);
  });
  $('#keptEdit').addEventListener('click', () => { taking = !taking; keptColors = readKept(); showKept(); });
  $('#kept').addEventListener('click', e => {
    const b = e.target.closest('[data-kept]'); if (!b) return; const h = b.dataset.kept;
    if (taking) changeKept(list => list.filter(x => x !== h)); else setColor(hexLin(h));
  });
  addEventListener('storage', e => { if (e.key === 'doodle.paint.kept' || e.key === null) { keptColors = readKept(); if (!keptColors.length) taking = false; showKept(); } }); // another window changed them
  // any color at all, through the device's own color chooser
  $('#any').addEventListener('input', e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) setColor(hexLin(e.target.value.toLowerCase())); });
  showTray(); showKept();

  /* ---------- controls ---------- */
  { let group = '', html = '';
    for (const [id, b] of Object.entries(BRUSHES)) {
      if (b.group !== group) { group = b.group; html += `<h3 class="bgroup">${group}</h3>`; }
      html += `<button class="brush" data-id="${id}" title="${b.name}" aria-label="${b.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#b-${id}"/></svg><span>${b.name}</span></button>`;
    }
    $('#brushes').innerHTML = html; }
  function setBrush(id) { st.brush = id; document.querySelectorAll('.brush').forEach(b => b.classList.toggle('sel', b.dataset.id === id)); const B = BRUSHES[id]; $('#waterRow').hidden = !B.wet; $('#paintRow').hidden = B.kind === 'blend'; }
  document.querySelectorAll('.brush').forEach(b => b.addEventListener('click', () => setBrush(b.dataset.id)));
  for (const [id, k] of [['size', 'size'], ['amount', 'paint'], ['water', 'water']]) $('#' + id).addEventListener('input', e => { st[k] = k === 'size' ? +e.target.value : e.target.value / 100; });
  $('#inside').addEventListener('change', e => { st.inside = e.target.checked; });
  $('#drying').addEventListener('change', e => { st.drying = e.target.value; });
  $('#page').innerHTML = '<option value="">Blank sheet</option>' + (PAGES.length ? '<optgroup label="Intricate">' + PAGES.map(g => `<option value="${g.id}">${g.title}</option>`).join('') + '</optgroup>' : '') + '<optgroup label="Simple">' + LESSONS.map(l => `<option value="${l.id}">${l.title}</option>`).join('') + '</optgroup>';
  // the outline is part of the saved picture, so on a sheet that has paint, changing it is a change to the painting
  $('#page').addEventListener('change', e => { setPage(e.target.value); if (painted) rev++; });
  $('#undo').addEventListener('click', undoLast);
  $('#dry').addEventListener('click', dryAll);
  $('#clear').addEventListener('click', () => {
    if (active !== null) return;
    if (unsaved() && !confirm('Start a fresh canvas? This painting has changes that are not saved.')) return;
    layers.length = 0; layerNo = 0; cur = 0; layers.push(makeLayer()); bind(layers[0]); showLayers(); setLook({ surface: 'canvas', light: 315, depth: 1, finish: 1 }); showLook(); undo.length = 0; $('#undo').disabled = true; rev++; savedRev = rev; painted = false; touch(0, 0, W - 1, H - 1);
  });

  /* ---------- layers ---------- */
  const hasPaint = l => { if (!l.box) return false; for (let i = 0; i < N; i++) if (l.dcov[i] > 0 || l.wamt[i] > 0) return true; return false; };
  const forget = l => { for (let n = undo.length - 1; n >= 0; n--) if (undo[n].layer === l) undo.splice(n, 1); $('#undo').disabled = !undo.length; }; // strokes on a layer that is gone or changed cannot be taken back
  const changedLook = () => { if (painted) rev++; touch(0, 0, W - 1, H - 1); showLayers(); };
  function layerOp(op, arg) {
    if (active !== null) return; // not while a stroke is being made: the stroke and its undo belong to one layer
    const l = layers[cur];
    if (op === 'add') {
      if (layers.length >= MAX_LAYERS) return say('Four layers is the most. Merge two to make room.');
      let fresh; try { fresh = makeLayer(); } catch { layerNo--; return say('This device has no room for another layer.'); }
      layers.splice(cur + 1, 0, fresh); cur++; bind(layers[cur]); showLayers(); return;
    }
    if (op === 'select') { cur = arg; bind(layers[cur]); showLayers(); return; }
    if (op === 'show') { layers[arg].visible = !layers[arg].visible; return changedLook(); }
    if (op === 'opacity') { l.opacity = arg; if (painted) rev++; touch(0, 0, W - 1, H - 1); return; }
    if (op === 'up' || op === 'down') {
      const to = cur + (op === 'up' ? 1 : -1); if (to < 0 || to >= layers.length) return;
      [layers[cur], layers[to]] = [layers[to], layers[cur]]; cur = to; bind(layers[cur]); return changedLook();
    }
    if (op === 'delete') {
      if (layers.length < 2) return say('A painting needs at least one layer.');
      if (hasPaint(l) && !confirm('Delete "' + l.name + '" and the paint on it? This cannot be undone.')) return;
      forget(l); layers.splice(cur, 1); cur = Math.min(cur, layers.length - 1); bind(layers[cur]); return changedLook();
    }
    if (op === 'merge') { // this layer is laid onto the one below, and the two become one
      if (cur === 0) return say('There is no layer below this one.');
      const under = layers[cur - 1], top = l, op1 = top.opacity;
      if (!top.visible || !under.visible) return say('Show both layers before merging them.'); // merging keeps what is seen; hidden paint must not appear or vanish
      if (op1 < 1) { bind(top); for (let i = 0; i < N; i++) if (wet[i] > 0 || wamt[i] > 0) settle(i); } // a faded layer goes down as one dry coat, so its look is kept exactly
      bind(under); for (let i = 0; i < N; i++) if (wet[i] > 0 || wamt[i] > 0) settle(i); // what lies underneath is dry by the time more is laid on it
      const op0 = under.opacity; // a see-through lower layer keeps its look: its paint is thinned to match, and the merged layer is solid
      for (let i = 0, j = 0; i < N; i++, j += 3) {
        const c0 = under.dcov[i] * op0, c1 = top.dcov[i] * op1, c = c1 + (1 - c1) * c0;
        if (c1 > 0) { const k = c1 / c; under.dcol[j] += (top.dcol[j] - under.dcol[j]) * k; under.dcol[j + 1] += (top.dcol[j + 1] - under.dcol[j + 1]) * k; under.dcol[j + 2] += (top.dcol[j + 2] - under.dcol[j + 2]) * k; }
        under.dcov[i] = c;
        const a = top.wamt[i] * op1;
        if (a > 0) { under.wcol[j] = top.wcol[j]; under.wcol[j + 1] = top.wcol[j + 1]; under.wcol[j + 2] = top.wcol[j + 2]; under.wamt[i] = a; under.wet[i] = top.wet[i]; }
        under.hgt[i] = under.hgt[i] * op0 + top.hgt[i] * op1; // the full sum, so ridges and shadows stay exactly as they were
      }
      under.opacity = 1; if (top.box) grow(under, ...top.box);
      forget(top); forget(under); layers.splice(cur, 1); cur--; bind(layers[cur]); return changedLook();
    }
  }
  function showLayers() {
    const rows = layers.map((l, n) => `<div class="layer${n === cur ? ' sel' : ''}"><button class="eye${l.visible ? '' : ' off'}" data-show="${n}" aria-label="${l.visible ? 'Hide' : 'Show'} ${l.name}" aria-pressed="${l.visible}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-eye"/></svg></button><button class="pick" data-pick="${n}" aria-pressed="${n === cur}">${l.name}</button></div>`).reverse();
    if (st.page) rows.unshift(`<div class="layer fixed"><button class="eye${st.showLines ? '' : ' off'}" data-lines aria-label="${st.showLines ? 'Hide' : 'Show'} the outline" aria-pressed="${st.showLines}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-eye"/></svg></button><span>Outline</span></div>`);
    $('#layerList').innerHTML = rows.join('');
    $('#opacity').value = Math.round(layers[cur].opacity * 100);
    $('#layerAdd').disabled = layers.length >= MAX_LAYERS; $('#layerMerge').disabled = cur === 0 || !layers[cur].visible || !layers[cur - 1].visible; $('#layerDel').disabled = layers.length < 2;
    $('#layerUp').disabled = cur >= layers.length - 1; $('#layerDown').disabled = cur === 0;
    lines.style.visibility = st.showLines ? '' : 'hidden';
  }
  $('#layerList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.show !== undefined) layerOp('show', +b.dataset.show);
    else if (b.dataset.pick !== undefined) layerOp('select', +b.dataset.pick);
    else if (b.dataset.lines !== undefined) { st.showLines = !st.showLines; if (painted) rev++; showLayers(); }
  });
  for (const [id, op] of [['layerAdd', 'add'], ['layerUp', 'up'], ['layerDown', 'down'], ['layerMerge', 'merge'], ['layerDel', 'delete']]) $('#' + id).addEventListener('click', () => layerOp(op));
  $('#opacity').addEventListener('input', e => layerOp('opacity', e.target.value / 100));

  /* ---------- light and surface ---------- */
  $('#surface').innerHTML = Object.entries(SURFACES).map(([id, n]) => `<option value="${id}">${n}</option>`).join('');
  function showLook() { $('#light').value = look.light; $('#depth').value = Math.round(look.depth * 100); $('#finish').value = look.finish; $('#surface').value = look.surface; $('#sun').style.transform = `rotate(${look.light}deg)`; }
  const lookChanged = next => { if (active !== null) return showLook(); setLook(next); if (painted) rev++; showLook(); }; // how the painting is lit is part of the picture that is saved
  $('#light').addEventListener('input', e => lookChanged({ light: +e.target.value }));
  $('#depth').addEventListener('input', e => lookChanged({ depth: e.target.value / 100 }));
  $('#finish').addEventListener('change', e => lookChanged({ finish: +e.target.value }));
  $('#surface').addEventListener('change', e => lookChanged({ surface: e.target.value }));
  setLook(); showLook();

  /* ---------- the panel's sections fold away, and stay as they were left ---------- */
  { const boxes = [...document.querySelectorAll('details.group[id]')], known = new Set(boxes.map(b => b.id));
    let open = null; try { const v = JSON.parse(localStorage.getItem('doodle.paint.sections')); if (Array.isArray(v)) open = v.filter(id => known.has(id)); } catch {}
    if (open) for (const b of boxes) b.open = open.includes(b.id);
    for (const b of boxes) b.addEventListener('toggle', () => { try { localStorage.setItem('doodle.paint.sections', JSON.stringify(boxes.filter(x => x.open).map(x => x.id))); } catch {} }); }

  // leaving with unsaved work asks first
  document.querySelector('.back').addEventListener('click', e => { if (unsaved() && !confirm('Leave the Atelier? This painting has changes that are not saved.')) e.preventDefault(); });
  window.addEventListener('beforeunload', e => { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- save into My Pictures, in the same form the rest of the app uses ---------- */
  function say(t) { const e = $('#note'); e.textContent = t; e.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { e.hidden = true; }, 2600); }
  // A picture is only ever added, never written over another: if its number is taken, the next one is tried.
  function addArt(db, rec, tries = 50) {
    return new Promise((res, rej) => {
      const tx = db.transaction('art', 'readwrite'), rq = tx.objectStore('art').add(rec);
      let taken = false;
      rq.onerror = e => { if (rq.error && rq.error.name === 'ConstraintError') { taken = true; e.preventDefault(); e.stopPropagation(); } };
      tx.oncomplete = () => { if (!taken) res(rec.id); else if (tries > 1) addArt(db, { ...rec, id: rec.id + 1 }, tries - 1).then(res, rej); else rej(new Error('no free number')); };
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  }
  /* The painting itself, with its layers, is kept beside the flat picture so it can be opened again and worked on.
     It lives in a store of its own ('doodle-paintings'), under the same number as the picture in My Pictures.
     Each layer is packed small: eleven bytes a spot, then squeezed, so an ordinary painting takes well under a megabyte. */
  const BYTES = 9; // per spot: two colors, two covers and the wetness in a byte each; the thickness is kept exactly, beside them
  function pack(l) {
    const u = new Uint8Array(N * BYTES), q = v => SRGB[v <= 0 ? 0 : v >= 1 ? 2048 : (v * 2048) | 0], b = v => v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
    for (let i = 0, j = 0, o = 0; i < N; i++, j += 3, o += BYTES) {
      u[o] = q(l.dcol[j]); u[o + 1] = q(l.dcol[j + 1]); u[o + 2] = q(l.dcol[j + 2]); u[o + 3] = b(l.dcov[i]);
      u[o + 4] = q(l.wcol[j]); u[o + 5] = q(l.wcol[j + 1]); u[o + 6] = q(l.wcol[j + 2]); u[o + 7] = b(l.wamt[i]); u[o + 8] = b(l.wet[i]);
    }
    return [u, new Uint8Array(l.hgt.slice().buffer)];
  }
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) LIN[i] = toLin(i);
  function unpack(u, l) {
    if (u.length !== N * BYTES + N * 4) throw new Error('not a layer');
    for (let i = 0, j = 0, o = 0; i < N; i++, j += 3, o += BYTES) {
      l.dcol[j] = LIN[u[o]]; l.dcol[j + 1] = LIN[u[o + 1]]; l.dcol[j + 2] = LIN[u[o + 2]]; l.dcov[i] = u[o + 3] / 255;
      l.wcol[j] = LIN[u[o + 4]]; l.wcol[j + 1] = LIN[u[o + 5]]; l.wcol[j + 2] = LIN[u[o + 6]]; l.wamt[i] = u[o + 7] / 255; l.wet[i] = u[o + 8] / 255;
    }
    const h = new Float32Array(u.buffer.slice(u.byteOffset + N * BYTES, u.byteOffset + N * BYTES + N * 4));
    for (let i = 0; i < N; i++) l.hgt[i] = h[i] >= 0 ? h[i] : 0;
    l.box = null; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (l.dcov[i] > 0 || l.wamt[i] > 0 || l.hgt[i] > 0) grow(l, x, y, x, y);
  }
  const squeeze = async parts => typeof CompressionStream === 'function' ? { gz: true, data: await new Response(new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))).blob() } : { gz: false, data: new Blob(parts) };
  const unsqueeze = async r => new Uint8Array(await (r.gz ? new Response(r.data.stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(r.data)).arrayBuffer());
  const paintingsDb = () => new Promise((res, rej) => { const r = indexedDB.open('doodle-paintings', 1); r.onupgradeneeded = () => r.result.createObjectStore('layers', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function keepLayers(id, snap) {
    const rec = { id, v: 1, page: snap.page, showLines: snap.showLines, cur: snap.cur, look: snap.look, layers: [] };
    for (const l of snap.layers) rec.layers.push({ name: l.name, visible: l.visible, opacity: l.opacity, ...await squeeze(l.packed) });
    const db = await paintingsDb();
    try { await new Promise((res, rej) => { const tx = db.transaction('layers', 'readwrite'); tx.objectStore('layers').put(rec); tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); }); } finally { db.close(); }
  }
  async function openPainting(id) {
    const db = await paintingsDb(); let rec;
    try { rec = await new Promise((res, rej) => { const q = db.transaction('layers').objectStore('layers').get(id); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } finally { db.close(); }
    if (!rec || rec.v !== 1 || !Array.isArray(rec.layers) || !rec.layers.length || rec.layers.length > MAX_LAYERS) return false;
    const made = []; layerNo = 0;
    for (const r of rec.layers) { const l = makeLayer(); unpack(await unsqueeze(r), l); l.name = String(r.name).slice(0, 20); l.visible = r.visible !== false; l.opacity = Math.max(0.1, Math.min(1, +r.opacity || 1)); made.push(l); }
    layers.length = 0; layers.push(...made); cur = Math.max(0, Math.min(layers.length - 1, rec.cur | 0)); bind(layers[cur]);
    $('#page').value = LESSONS.some(l => l.id === rec.page) || PAGES.some(g => g.id === rec.page) ? rec.page : ''; setPage($('#page').value); st.showLines = rec.showLines !== false;
    if (rec.look && typeof rec.look === 'object') { setLook({ surface: String(rec.look.surface), light: +rec.look.light, depth: +rec.look.depth, finish: +rec.look.finish }); showLook(); } // a painting saved before these existed keeps the look it had
    undo.length = 0; $('#undo').disabled = true; painted = true; rev++; savedRev = rev; showLayers(); touch(0, 0, W - 1, H - 1);
    return true;
  }

  let saving = false;
  $('#save').addEventListener('click', async () => {
    if (saving) return;
    if (active !== null) return say('Finish the stroke first, then save.'); // a stroke still being made could yet be taken back
    saving = true;
    const at = rev; // what is saved is the painting as it is now; strokes made while saving stay unsaved
    touch(0, 0, W - 1, H - 1); render();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(view, 0, 0); if (st.showLines) x.drawImage(lines, 0, 0); // a hidden outline, like a hidden layer, is not in the picture
    const t = document.createElement('canvas'); t.width = 360; t.height = 270; t.getContext('2d').drawImage(c, 0, 0, 360, 270);
    let snap = null; try { snap = { page: st.page, showLines: st.showLines, cur, look: { ...look }, layers: layers.map(l => ({ name: l.name, visible: l.visible, opacity: l.opacity, packed: pack(l) })) }; } catch {} // every layer, hidden ones too, as they are at this moment
    let stored = false;
    try {
      const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) throw 0;
      const db = await new Promise((res, rej) => { const r = indexedDB.open('doodle-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('art', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      let id; try { id = await addArt(db, { id: Date.now(), title: 'Painting', blob, thumb: t.toDataURL('image/jpeg', 0.8) }); } finally { db.close(); }
      stored = true;
      if (!snap) throw 0;
      await keepLayers(id, snap);
      savedRev = at; say('Saved in My Pictures');
    } catch {
      // The painting counts as saved only when its layers are kept too. Otherwise it stays unsaved, and she is asked before it is wiped.
      say(stored ? 'The picture is in My Pictures, but its layers could not be kept. Your painting is still here.' : 'This could not be saved yet. Your painting is still here.');
    }
    saving = false;
  });

  setBrush('oil'); setColor(hexLin('#2a3fb0'), 'Ultramarine'); setPage(''); touch(0, 0, W - 1, H - 1);
  // "Keep painting" in My Pictures leaves the picture's number here. It is read once and forgotten.
  { let id = null; try { id = sessionStorage.getItem('doodle.paint.open'); sessionStorage.removeItem('doodle.paint.open'); } catch {}
    if (id && /^\d{1,16}$/.test(id)) {
      // Until the painting is fully open nothing can be touched: a stroke made meanwhile would vanish when it arrives.
      opening = true; document.body.inert = true; $('#wait').hidden = false;
      openPainting(+id).then(ok => ok, () => false).then(ok => { opening = false; document.body.inert = false; $('#wait').hidden = true; if (!ok) say('That painting could not be opened with its layers.'); });
    } }
  // for the tests: paint without a hand
  window.ATELIER = { st, unsaved, look, setLook, trayMix: () => { const m = trayMix(); return m && linHex(m); }, openPainting, opening: () => opening, raise: (x, y, h) => { hgt[y * W + x] = h; grow(layers[cur], x, y, x, y); }, sound: () => { for (const l of layers) for (const arr of [l.dcol, l.dcov, l.wcol, l.wamt, l.wet, l.hgt]) for (let i = 0; i < arr.length; i++) if (!(arr[i] >= 0)) return false; for (let i = 0; i < N; i++) if (!(grain[i] >= 0 && grain[i] <= 1)) return false; return true; }, setBrush, setColor, setPage, hexLin, mixColors, linHex, dryAll, undoLast, view: () => ({ zoom, panX, panY }), undoDepth: () => undo.length, layers: () => layers.map((l, n) => ({ name: l.name, visible: l.visible, opacity: l.opacity, current: n === cur })), layerOp, sample: (x, y) => { const i = y * W + x, v = seen(i); return { color: linHex(v.color), cover: v.cover, wetCoat: wamt[i], wet: wet[i], thick: hgt[i] }; } };
})();
