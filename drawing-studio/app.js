/* Doodle Studio: app logic. No network calls, no ads, no tracking. */
{
'use strict';

/* ---------- basics ---------- */
const W = 1200, H = 900, K = W / 1000;          // canvas pixels; lessons use a 1000 x 750 sheet
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
// flatten helpers and split multi-part paths so each line animates on its own
const readSteps = steps => steps.map(s => ({ ...s, paths: [s.paths].flat(Infinity).flatMap(d => d.split(/(?=M)/).map(x => x.trim()).filter(Boolean)) }));
const LESSONS = (window.DOODLE_LESSONS || []).map(l => ({
  ...l,
  steps: readSteps(l.steps),
  routes: Object.fromEntries(Object.entries(l.routes || {}).map(([k, r]) => [k, { ...r, steps: readSteps(r.steps) }])),
}));
const COLORS = ['#e63946', '#ff7b9c', '#ff9f1c', '#ffd23f', '#9bd34a', '#2a9d4f', '#38c6d9', '#3a86ff', '#5e4ae3',
  '#a463f2', '#f2c9a0', '#d08c60', '#8d5a3b', '#5c3a21', '#ffffff', '#9aa0a6', '#2b2840', '#000000'];
const SIZES = [6, 14, 28, 52];

const store = {
  get(k, d) { try { const v = localStorage.getItem('doodle.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('doodle.' + k, JSON.stringify(v)); } catch {} },
};
const settings = Object.assign({ hideLearn: [], hideColor: [], speak: true, sounds: true, atelier: true }, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);

/* ---------- gallery storage (IndexedDB) ---------- */
// A picture made in the Paint Studio also has its layers kept, in a store of their own, under the picture's number.
// This app only needs to know whether they exist, and to delete them together with the picture.
const paintings = (() => {
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('doodle-paintings', 1); r.onupgradeneeded = () => r.result.createObjectStore('layers', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const run = async (mode, fn) => { const d = await open(); try { return await new Promise((res, rej) => { const t = d.transaction('layers', mode), q = fn(t.objectStore('layers')); t.oncomplete = () => res(q.result); t.onerror = t.onabort = () => rej(t.error); }); } finally { d.close(); } };
  return {
    async has(id) { try { return (await run('readonly', s => s.count(id))) > 0; } catch { return false; } },
    async forget(id) { try { await run('readwrite', s => id === undefined ? s.clear() : s.delete(id)); return true; } catch { return false; } },
    // Layers whose picture is gone are of no use to anyone and must not linger. Each one is checked against the pictures
    // as they are at that moment, not against a list read earlier: a painting saved in another window meanwhile has its
    // picture stored before its layers, so layers that exist without a picture really have lost it.
    async sweep(pictureExists) {
      let n = 0;
      try { for (const id of await run('readonly', s => s.getAllKeys())) if (await pictureExists(id) === false) { await run('readwrite', s => s.delete(id)); n++; } } catch {}
      return n;
    },
  };
})();
const gallery = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('doodle-studio', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('art', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('art', mode), req = fn(t.objectStore('art'));
      t.oncomplete = () => res(req.result); t.onerror = t.onabort = () => rej(t.error || req.error); // the reason, when the tablet gives one
    });
  };
  const byNew = a => a.sort((x, y) => y.id - x.id);
  return {
    // true only once the tablet has really stored it. A picture that isn't stored is never shown as saved.
    // A picture is only ever added, never written over another one: if its number is already taken, the next is tried.
    async add(it) {
      for (let tries = 0; tries < 50; tries++) {
        try { await run('readwrite', s => s.add(it)); return true; }
        catch (e) { if (!e || e.name !== 'ConstraintError') return false; it = { ...it, id: it.id + 1 }; }
      }
      return false;
    },
    async all() { let a = [], read = false; try { a = await run('readonly', s => s.getAll()); read = true; } catch {} if (read) paintings.sweep(this.has); return byNew(a); }, // only when the list could be read at all
    // Deleting: the picture goes first. If that fails nothing else is touched, and the answer is false, so it is never
    // reported as deleted while it is still there, and never left without its layers. Its layers go next; should that
    // fail, they are swept away the next time the pictures are listed.
    // true or false when it could be found out, null when it could not: only a clear "no" lets layers be swept
    async has(id) { try { return (await run('readonly', s => s.count(id))) > 0; } catch { return null; } },
    // The layers are never removed blindly, not even after "Delete all": only those whose picture is, at that moment,
    // really gone. A painting saved in another window in between has its picture, and so keeps its layers.
    async del(id) { try { await run('readwrite', s => s.delete(id)); } catch { return false; } await paintings.sweep(this.has); return true; },
    async clear() { try { await run('readwrite', s => s.clear()); } catch { return false; } await paintings.sweep(this.has); return true; },
  };
})();

/* ---------- unfinished picture (its own database, so saved pictures are never touched) ---------- */
const drafts = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('doodle-draft', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('draft');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  }));
  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('draft', mode), req = fn(t.objectStore('draft'));
      t.oncomplete = () => res(req.result); t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    async get() { try { return await run('readonly', s => s.get('current')); } catch { return undefined; } },
    // stillWanted is checked at the last moment, so a slow write can't bring back a discarded picture
    async put(it, stillWanted) { try { await db(); if (stillWanted()) await run('readwrite', s => s.put(it, 'current')); return true; } catch { return false; } },
    async clear() { try { await run('readwrite', s => s.delete('current')); } catch {} },
  };
})();

/* ---------- sound + voice ---------- */
let actx = null;
function tone(seq) {
  if (!settings.sounds) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = actx.currentTime + 0.02;
    for (const [f, dt, dur] of seq) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + dt);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + dur);
      o.connect(g).connect(actx.destination); o.start(t0 + dt); o.stop(t0 + dt + dur + 0.05);
    }
  } catch {}
}
const sfx = {
  pop: () => tone([[660, 0, 0.12], [990, 0.08, 0.14]]),
  step: () => tone([[523, 0, 0.12], [784, 0.09, 0.16]]),
  yay: () => tone([[523, 0, 0.18], [659, 0.12, 0.18], [784, 0.24, 0.18], [1047, 0.36, 0.4]]),
};
function speak(text, force) {
  if (!settings.speak && !force) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.9; u.pitch = 1.15; u.lang = 'en-US';
    speechSynthesis.speak(u);
  } catch {}
}
const hush = () => { try { speechSynthesis.cancel(); } catch {} };

/* ---------- small UI helpers ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200);
}
function ask(title, text, buttons, picture = '') {
  return new Promise(resolve => {
    $('#askImg').hidden = !picture;
    if (picture) $('#askImg').src = picture; else $('#askImg').removeAttribute('src');
    $('#askTitle').textContent = title; $('#askText').textContent = text;
    const row = $('#askBtns'); row.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
      el.onclick = () => { $('#ask').hidden = true; resolve(b.value); };
      row.append(el);
    }
    $('#ask').hidden = false;
  });
}
const lessonSvg = (l, sw = 12) => `<svg viewBox="0 0 1000 750" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${
  l.steps.flatMap(s => s.paths).map(d => `<path d="${d}"/>`).join('')}</g></svg>`;

/* ---------- screens ---------- */
function show(id) {
  for (const s of $$('.screen')) s.hidden = s.id !== id;
  if (id !== 'studio') { cancelAnimationFrame(raf); hush(); }
  if (id === 'studio') fitPaper();
}
$$('[data-home]').forEach(b => b.addEventListener('click', () => show('home')));
$$('[data-go]').forEach(b => b.addEventListener('click', () => {
  const g = b.dataset.go;
  if (g === 'free') openStudio('free');
  else if (g === 'gallery') renderGallery();
  else renderPicker(g);
}));

function renderPicker(kind) {
  const hide = kind === 'learn' ? settings.hideLearn : settings.hideColor;
  const list = LESSONS.filter(l => !hide.includes(l.id));
  $('#pickerTitle').textContent = kind === 'learn' ? 'Learn to Draw' : 'Coloring Pages';
  $('#pickerGrid').innerHTML = list.length ? list.map(l =>
    `<button class="lesson" data-id="${l.id}">${lessonSvg(l)}<b>${l.title}</b><span class="stars" aria-label="Level ${l.level}">${
      [1, 2, 3].map(n => `<i class="${n <= l.level ? '' : 'off'}"></i>`).join('')}</span></button>`).join('')
    : '<p class="empty">Nothing here yet. Ask a grown-up!</p>';
  $$('#pickerGrid .lesson').forEach(b => b.addEventListener('click', () =>
    openLesson(kind, LESSONS.find(l => l.id === b.dataset.id))));
  pickerKind = kind;
  show('picker');
}
let pickerKind = 'learn';

/* lessons with a second route ask how to start */
let chosen = null;
function openLesson(kind, lesson) {
  if (kind !== 'learn' || !lesson.routes.try) { openStudio(kind, lesson); return; }
  chosen = lesson;
  $('#routeTitle').textContent = lesson.title;
  $('#routes').hidden = false;
}
$$('#routes [data-route]').forEach(b => b.addEventListener('click', () => {
  $('#routes').hidden = true;
  if (b.dataset.route) openStudio('learn', chosen, null, b.dataset.route);
}));

/* ---------- studio state ---------- */
// route: 'show' is the guided lesson; the others come from lesson.routes and only offer hints.
// visit/tries: drawing strokes made since this step was opened. tip: advice after paint spills.
// finish (guided lesson): '' not chosen yet, 'outlines' keeps the example as dark outlines in the picture,
// 'mine' keeps only her own lines. Asked before the first paint that the example would hold in.
const st = { route: 'show', visit: 0, tries: 0, looked: false, tip: '', session: 0, finish: '',
  mode: 'free', lesson: null, step: 0, done: false, guide: true, tool: 'pencil', color: COLORS[0], size: SIZES[1], dirty: false, undo: [] };
const onOwn = () => st.mode === 'learn' && st.route !== 'show';
const stepsNow = () => onOwn() ? st.lesson.routes[st.route].steps : st.lesson.steps;
const stepNow = () => stepsNow()[st.step];
const outlined = () => st.mode === 'learn' && !onOwn() && st.finish === 'outlines';
// how many steps of the example are fixed outlines: the finished steps, never the one still being shown
const outlineUpto = () => outlined() ? (st.done ? st.lesson.steps.length : st.step) : 0;
const paper = $('#paper'), wrap = $('#paperWrap');
const guideC = $('#guideC'), drawC = $('#drawC'), lineC = $('#lineC');
for (const c of [guideC, drawC, lineC]) { c.width = W; c.height = H; }
const gctx = guideC.getContext('2d');
const dctx = drawC.getContext('2d', { willReadFrequently: true });
const lctx = lineC.getContext('2d');
const barrierC = document.createElement('canvas'); barrierC.width = W; barrierC.height = H;
const bctx = barrierC.getContext('2d', { willReadFrequently: true });

const pathCache = new Map(), lenCache = new Map(), measure = $('#measurePath');
const P2D = d => pathCache.get(d) || (pathCache.set(d, new Path2D(d)), pathCache.get(d));
const lenOf = d => { if (!lenCache.has(d)) { measure.setAttribute('d', d); lenCache.set(d, measure.getTotalLength() || 1); } return lenCache.get(d); };

function fitPaper() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h) return;
  const s = Math.min(w, h * 4 / 3);
  paper.style.width = Math.floor(s) + 'px'; paper.style.height = Math.floor(s * 3 / 4) + 'px';
}
const fitRO = new ResizeObserver(fitPaper); fitRO.observe(wrap);

/* tools, sizes, palette */
$('#sizes').innerHTML = SIZES.map(s => `<button class="size" data-size="${s}" aria-label="Size ${s}"><i style="width:${Math.max(12, s * 0.8) / 16}rem;height:${Math.max(12, s * 0.8) / 16}rem"></i></button>`).join('');
$('#palette').innerHTML = COLORS.map(c => `<button class="swatch" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('') +
  '<label class="swatch custom" aria-label="More colors"><input type="color" id="customColor" value="#ff5d73"></label>';
function selectTool(t) {
  st.tool = t;
  $$('.tool').forEach(b => b.classList.toggle('sel', b.dataset.tool === t));
}
function selectColor(c) {
  st.color = c; document.documentElement.style.setProperty('--cur', c);
  $$('.swatch').forEach(b => b.classList.toggle('sel', b.dataset.color === c));
  if (st.tool === 'eraser' || st.tool === 'rainbow') selectTool('pencil');
}
function selectSize(s) { st.size = s; $$('.size').forEach(b => b.classList.toggle('sel', +b.dataset.size === s)); }
$$('.tool').forEach(b => b.addEventListener('click', () => selectTool(b.dataset.tool)));
$$('.size').forEach(b => b.addEventListener('click', () => selectSize(+b.dataset.size)));
$$('.swatch[data-color]').forEach(b => b.addEventListener('click', () => selectColor(b.dataset.color)));
$('#customColor').addEventListener('input', e => selectColor(e.target.value));
selectColor(st.color); selectSize(st.size); selectTool('pencil');

/* ---------- open / leave ---------- */
function drawLineArt(ctx, lesson, upto = lesson.steps.length) {
  ctx.save(); ctx.scale(K, K); ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2b2840'; ctx.lineWidth = 8;
  for (const s of lesson.steps.slice(0, upto)) for (const d of s.paths) ctx.stroke(P2D(d));
  ctx.restore();
}
async function openStudio(mode, lesson = null, image = null, route = 'show', resume = null) {
  Object.assign(st, { route, tries: 0, looked: false, tip: '', session: st.session + 1, mode, lesson, step: 0, done: false, guide: true, dirty: false, undo: [],
    finish: (resume && mode === 'learn' && route === 'show' && resume.finish) || '' });
  barrierKey = ''; anim = null;
  $('#undo').classList.remove('nudge');
  $('#stepsBar').classList.toggle('own', onOwn());
  $('#hints').innerHTML = '';
  for (const x of [dctx, gctx, lctx]) x.clearRect(0, 0, W, H);
  $('#studioTitle').textContent = mode === 'free' ? (image ? 'My Picture' : 'Free Draw') : lesson.title;
  $('#stepsBar').hidden = mode !== 'learn';
  if (mode === 'color') {
    drawLineArt(lctx, lesson);
    selectTool('fill');
  } else selectTool('pencil');
  if (image) {
    try { const bmp = await createImageBitmap(image); dctx.drawImage(bmp, 0, 0, W, H); } catch {}
  }
  updUndo();
  show('studio');
  if (mode === 'learn') {
    setGuide(true);
    if (resume && resume.done) showFinished();
    else {
      setStep(resume ? Math.min(resume.step, stepsNow().length - 1) : 0);
      if (resume && resume.tries) { st.tries = resume.tries; updateStepBar(); } // she had already tried this part
    }
  }
  if (resume) st.dirty = true;
}
async function leave() {
  if (st.dirty) {
    const v = await ask('Keep your picture?', 'Do you want to save it in My Pictures first?', [
      { label: 'Keep drawing', value: 'stay' }, { label: 'No thanks', value: 'drop' }, { label: 'Save it!', value: 'save', cls: 'primary' }]);
    if (v === 'stay') return;
    if (v === 'save') { if (!(await save()).stored) return; } // not saved: stay, so the picture isn't lost
    else forgetDraft();
  }
  if (st.mode === 'free') show('home'); else renderPicker(pickerKind);
}
$('#leave').addEventListener('click', leave);

/* ---------- drawing ---------- */
let active = null, last = null, lastMid = null, hue = 0;
// measured on the canvas itself: the paper's border must not shift where the pen lands
const pt = e => { const r = drawC.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
const widthFor = e => {
  const base = st.tool === 'eraser' ? st.size * 1.6 : st.size;
  return e && e.pointerType === 'pen' && e.pressure > 0 ? base * (0.45 + e.pressure * 1.1) : base;
};
function seg(a, c, b, w) {
  dctx.lineWidth = w; dctx.beginPath(); dctx.moveTo(a.x, a.y); dctx.quadraticCurveTo(c.x, c.y, b.x, b.y); dctx.stroke();
}
function beginStroke(p, e) {
  pushUndo();
  dctx.globalCompositeOperation = st.tool === 'eraser' ? 'destination-out' : 'source-over';
  dctx.lineCap = dctx.lineJoin = 'round';
  dctx.strokeStyle = st.tool === 'rainbow' ? `hsl(${hue} 90% 55%)` : st.tool === 'eraser' ? '#000' : st.color;
  last = lastMid = p;
  seg(p, p, { x: p.x + 0.01, y: p.y }, widthFor(e));
  st.dirty = true;
}
function moveStroke(p, e) {
  const dist = Math.hypot(p.x - last.x, p.y - last.y);
  if (dist < 1.5) return;
  if (st.tool === 'rainbow') { hue = (hue + dist * 0.5) % 360; dctx.strokeStyle = `hsl(${hue} 90% 55%)`; }
  const mid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
  seg(lastMid, last, mid, widthFor(e));
  lastMid = mid; last = p;
}
function endStroke() {
  seg(lastMid, last, last, widthFor());
  dctx.globalCompositeOperation = 'source-over';
  touched();
  if (onOwn() && st.tool !== 'eraser') { st.tries++; setTip(''); }
}
paper.addEventListener('pointerdown', e => {
  if (active !== null || e.button > 0) return;
  e.preventDefault();
  const p = pt(e);
  if (st.tool === 'fill') {
    if (needsFinish()) chooseFinish().then(chosen => { if (chosen) fillAt(p); }); else fillAt(p);
    return;
  }
  active = e.pointerId;
  try { paper.setPointerCapture(e.pointerId); } catch {}
  beginStroke(p, e);
});
paper.addEventListener('pointermove', e => {
  if (e.pointerId !== active) return;
  const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const ev of (list.length ? list : [e])) moveStroke(pt(ev), ev);
});
const stop = e => { if (e.pointerId !== active) return; endStroke(); active = null; };
paper.addEventListener('pointerup', stop);
paper.addEventListener('pointercancel', stop);
paper.addEventListener('contextmenu', e => e.preventDefault());

/* undo / clear */
function pushUndo() { st.undo.push({ img: dctx.getImageData(0, 0, W, H), visit: st.visit, tries: st.tries }); if (st.undo.length > 12) st.undo.shift(); updUndo(); }
function updUndo() { $('#undo').disabled = !st.undo.length; }
$('#undo').addEventListener('click', () => {
  const u = st.undo.pop();
  if (u) {
    dctx.putImageData(u.img, 0, 0); touched();
    if (onOwn()) {
      if (u.visit === st.visit) st.tries = u.tries;
      if (!st.tries) st.looked = false;
      setTip(st.tip === SPILLED ? JOIN : st.tip);
    }
  }
  updUndo();
});
$('#clear').addEventListener('click', async () => {
  const v = await ask('Start over?', 'This wipes your drawing. (You can still press Undo.)', [
    { label: 'No', value: false }, { label: 'Yes, wipe it', value: true, cls: 'primary' }]);
  if (!v) return;
  pushUndo(); dctx.clearRect(0, 0, W, H); touched();
  if (onOwn()) { st.tries = 0; st.looked = false; setTip(''); }
});

/* ---------- paint bucket ---------- */
let barrier = null, barrierKey = '';
function guidePaths(upto) { return st.lesson.steps.slice(0, upto).flatMap(s => s.paths); }
function getBarrier() {
  let key = '', paths = null, lw = 8;
  if (st.mode === 'color') { key = 'c:' + st.lesson.id; paths = guidePaths(st.lesson.steps.length); }
  else if (outlined()) { // the fixed outlines hold the paint. Without them, only her own lines do
    const upto = outlineUpto();
    key = `l:${st.lesson.id}:${upto}`; paths = guidePaths(upto); lw = 8;
  }
  if (!key) return null;
  if (key === barrierKey) return barrier;
  bctx.clearRect(0, 0, W, H); bctx.save(); bctx.scale(K, K);
  bctx.lineCap = bctx.lineJoin = 'round'; bctx.strokeStyle = '#000'; bctx.lineWidth = lw;
  for (const d of paths) bctx.stroke(P2D(d));
  bctx.restore();
  const a = bctx.getImageData(0, 0, W, H).data;
  barrier = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const v = a[i * 4 + 3]; barrier[i] = v > 250 ? 2 : v > 110 ? 1 : 0; } // 2: solid line, 1: its soft edge
  barrierKey = key;
  return barrier;
}
function hexRGB(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function fillAt(p) {
  const x0 = Math.max(0, Math.min(W - 1, p.x | 0)), y0 = Math.max(0, Math.min(H - 1, p.y | 0)), p0 = y0 * W + x0;
  const bar = getBarrier();
  if (bar && bar[p0]) return;
  const img = dctx.getImageData(0, 0, W, H), d = img.data;
  const fc = st.tool === 'fill' ? hexRGB(st.color) : [0, 0, 0];
  // compare colors as they look on white paper (so empty paper == white)
  const look = i => { const a = d[i + 3] / 255, w = 255 * (1 - a); return [d[i] * a + w, d[i + 1] * a + w, d[i + 2] * a + w]; };
  const [tr, tg, tb] = look(p0 * 4);
  if (Math.abs(tr - fc[0]) + Math.abs(tg - fc[1]) + Math.abs(tb - fc[2]) < 6) return;
  const TOL = 96;
  const ok = q => {
    if (bar && bar[q]) return false;
    const i = q * 4, a = d[i + 3] / 255, w = 255 * (1 - a);
    return Math.abs(d[i] * a + w - tr) + Math.abs(d[i + 1] * a + w - tg) + Math.abs(d[i + 2] * a + w - tb) < TOL;
  };
  const mask = new Uint8Array(W * H), stack = [p0];
  while (stack.length) {
    let q = stack.pop(), x = q % W;
    const y = (q - x) / W;
    while (x > 0 && !mask[q - 1] && ok(q - 1)) { x--; q--; }
    let up = false, down = false;
    while (x < W && !mask[q] && ok(q)) {
      mask[q] = 1;
      if (y > 0) { const u = q - W; if (!mask[u] && ok(u)) { if (!up) { stack.push(u); up = true; } } else up = false; }
      if (y < H - 1) { const v = q + W; if (!mask[v] && ok(v)) { if (!down) { stack.push(v); down = true; } } else down = false; }
      x++; q++;
    }
  }
  const spilled = onOwn() && spills(mask, x0, y0);
  // grow the fill 2px so it tucks under soft line edges (no white halos)
  // outlines that lie under the paint must stay whole, so there the paint only covers their soft edge
  const under = bar && st.mode === 'learn';
  for (let pass = 2; pass <= 3; pass++) {
    const src = pass - 1;
    for (let q = W; q < W * (H - 1); q++) {
      if (mask[q] || (under && bar[q] === 2)) continue;
      const x = q % W;
      if ((x > 0 && mask[q - 1] && mask[q - 1] <= src) || (x < W - 1 && mask[q + 1] && mask[q + 1] <= src) ||
          (mask[q - W] && mask[q - W] <= src) || (mask[q + W] && mask[q + W] <= src)) mask[q] = pass;
    }
  }
  pushUndo();
  for (let q = 0; q < W * H; q++) {
    const m = mask[q]; if (!m) continue;
    const i = q * 4;
    let full = m === 1;
    if (!full) { // an edge pixel still showing the old color gets fully recolored (no leftover outline)
      const a = d[i + 3] / 255, w = 255 * (1 - a);
      full = Math.abs(d[i] * a + w - tr) + Math.abs(d[i + 1] * a + w - tg) + Math.abs(d[i + 2] * a + w - tb) < TOL;
    }
    if (full) { d[i] = fc[0]; d[i + 1] = fc[1]; d[i + 2] = fc[2]; d[i + 3] = 255; }
    else { // keep the existing pixel on top of the new color
      const a = d[i + 3] / 255;
      d[i] = d[i] * a + fc[0] * (1 - a); d[i + 1] = d[i + 1] * a + fc[1] * (1 - a); d[i + 2] = d[i + 2] * a + fc[2] * (1 - a); d[i + 3] = 255;
    }
  }
  dctx.putImageData(img, 0, 0);
  touched();
  if (onOwn()) { setTip(spilled ? SPILLED : ''); if (spilled) speak(SPILLED); }
}
/* Paint got out of a shape that is nearly closed: it reached the edge of the paper through a gap
   much narrower than the shape it was tapped in. Painting the sky doesn't count, however many
   lines are around the spot, because the sky has no narrow gap between it and the edge. */
const SPILLED = 'The paint slipped out! Tap Undo, join the ends, then try again.', JOIN = 'Join the ends, then try again.';
function spills(mask, x0, y0) {
  let edge = false; // only paint that reached the edge of the paper can have slipped out
  for (let x = 0; x < W && !edge; x++) edge = mask[x] || mask[(H - 1) * W + x];
  for (let y = 0; y < H && !edge; y++) edge = mask[y * W] || mask[y * W + W - 1];
  if (!edge) return false;
  const S = 4, gw = W / S, gh = H / S, n = gw * gh, GAP = 10, FAR = 999; // squares of 4 px; gaps up to 2 * GAP squares count
  // room[c]: how many squares from square c to the nearest line. 0: a line, or paint didn't cover it
  const room = new Int16Array(n).fill(FAR), q = new Int32Array(n);
  let head = 0, tail = 0;
  for (let c = 0; c < n; c++) {
    const px = (c % gw) * S, py = ((c / gw) | 0) * S;
    for (let k = 0; k < S * S; k++) if (mask[(py + (k >> 2)) * W + px + (k & 3)] !== 1) { room[c] = 0; q[tail++] = c; break; }
  }
  if (!tail) return false; // blank paper
  const around = (c, fn) => {
    const x = c % gw, y = (c / gw) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && x + dx >= 0 && x + dx < gw && y + dy >= 0 && y + dy < gh) fn(c + dy * gw + dx);
  };
  while (head < tail) { const c = q[head++]; around(c, b => { if (room[b] === FAR) { room[b] = room[c] + 1; q[tail++] = b; } }); }
  const atEdge = c => c < gw || c >= n - gw || c % gw === 0 || c % gw === gw - 1;
  // start in the painted square nearest the tap
  const cx = Math.min(gw - 1, (x0 / S) | 0), cy = Math.min(gh - 1, (y0 / S) | 0);
  let start = -1, best = 1e9;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const x = cx + dx, y = cy + dy;
    if (x >= 0 && y >= 0 && x < gw && y < gh && room[y * gw + x] && dx * dx + dy * dy < best) { best = dx * dx + dy * dy; start = y * gw + x; }
  }
  if (start < 0) return false; // a sliver too thin to judge
  // walk away from the lines to find the middle of the shape that was tapped
  const seen = new Uint8Array(n), mid = [start];
  let widest = 0, out = false;
  seen[start] = 1;
  for (let i = 0; i < mid.length && !out; i++) {
    const c = mid[i];
    widest = Math.max(widest, room[c]); out = atEdge(c);
    around(c, b => { if (!seen[b] && room[b] >= room[c]) { seen[b] = 1; mid.push(b); } });
  }
  if (out || widest < 3) return false; // open sky, or a shape too small to tell
  // from the middle, can paint reach the edge of the paper without squeezing through a narrow gap?
  const need = Math.min(GAP, Math.ceil(widest / 2)), wide = new Uint8Array(n), go = mid.filter(c => room[c] >= need);
  for (const c of go) wide[c] = 1;
  for (let i = 0; i < go.length; i++) {
    const c = go[i];
    if (atEdge(c)) return false;
    around(c, b => { if (!wide[b] && room[b] >= need) { wide[b] = 1; go.push(b); } });
  }
  return true;
}
function setTip(t) {
  st.tip = t;
  $('#undo').classList.toggle('nudge', t === SPILLED);
  updateStepBar();
}

/* ---------- learn-to-draw guide ---------- */
let raf = 0, anim = null;
const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
// help: play the example once, leave it a moment, then go back to the hints
function startStepAnim(help = false) {
  cancelAnimationFrame(raf);
  if (onOwn() && !stepNow().follow && !help) { anim = null; drawGuide(); return; }
  // at the end of her own route, Help shows the whole example once more
  const paths = st.done ? stepsNow().flatMap(x => x.paths) : stepNow().paths, lens = paths.map(lenOf), total = lens.reduce((a, b) => a + b, 0);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  anim = { t0: performance.now(), dur: reduced ? 1 : Math.min(4200, Math.max(1200, total * 1.7)), paths, lens, total, hold: help ? 2000 : 0 };
  raf = requestAnimationFrame(tick);
}
function tick(now) {
  const k = Math.min(1, (now - anim.t0) / anim.dur);
  drawGuide(k);
  if (now - anim.t0 < anim.dur + anim.hold) raf = requestAnimationFrame(tick);
  else if (anim.hold) { anim = null; drawGuide(); }
}
function drawGuide(k = 1) {
  gctx.clearRect(0, 0, W, H);
  if (st.mode !== 'learn') return;
  lctx.clearRect(0, 0, W, H); // the top sheet is only borrowed while Help plays
  if (outlined()) drawLineArt(gctx, st.lesson, outlineUpto()); // part of the picture: also saved
  else if (!st.guide || (st.finish === 'mine' && st.done)) return; // a finished picture shows only what is saved
  // Help on her own route plays above her drawing, so paint can't hide it. It is never saved and never holds paint.
  const top = onOwn() && anim && anim.hold, g = top ? lctx : gctx;
  const steps = stepsNow(), doneUpto = outlined() || (top && st.done) ? 0 : st.done ? steps.length : st.step;
  g.save(); g.scale(K, K); g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = onOwn() ? '#dcdee8' : '#c3c6d4'; g.lineWidth = 7;
  for (let i = 0; i < doneUpto; i++) {
    // on her own route, keep only the parts she was shown, and nothing once the drawing is hers
    if (onOwn() && !top && (st.done || steps[st.step].clean || !steps[i].follow)) continue;
    for (const d of steps[i].paths) g.stroke(P2D(d));
  }
  if (anim && (!st.done || top)) {
    let left = ease(k) * anim.total, head = null;
    const line = d => { // a white edge keeps the blue readable on any color she has painted
      if (top) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 17; g.stroke(P2D(d)); }
      g.strokeStyle = top ? 'rgb(58,134,255)' : 'rgba(58,134,255,.8)'; g.lineWidth = 10; g.stroke(P2D(d));
    };
    anim.paths.forEach((d, i) => {
      const L = anim.lens[i];
      if (left <= 0) return;
      if (left >= L) { g.setLineDash([]); line(d); }
      else { g.setLineDash([left, L + 20]); line(d); measure.setAttribute('d', d); head = measure.getPointAtLength(left); }
      left -= L;
    });
    g.setLineDash([]);
    if (head) {
      g.fillStyle = '#ff5d73'; g.strokeStyle = '#fff'; g.lineWidth = 5;
      g.beginPath(); g.arc(head.x, head.y, 15, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }
  g.restore();
}
function setGuide(on) {
  st.guide = on; barrierKey = '';
  const lit = st.finish && !onOwn() ? outlined() : on; // once the look is chosen, the eye shows whether outlines are in the picture
  const b = $('#guideToggle'); b.classList.toggle('on', lit); b.setAttribute('aria-pressed', lit);
  drawGuide(1);
}
/* ---------- guided lesson: outlines in the picture, or only her own lines ---------- */
const needsFinish = () => st.mode === 'learn' && !onOwn() && !st.finish && st.guide && (st.done || st.step > 0);
function finishPreview(finish) { // how the saved picture would look
  const c = document.createElement('canvas'); c.width = 480; c.height = 360;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 480, 360);
  if (finish === 'outlines') { x.save(); x.scale(480 / W, 360 / H); drawLineArt(x, st.lesson, st.done ? st.lesson.steps.length : st.step); x.restore(); }
  x.drawImage(drawC, 0, 0, 480, 360);
  return c.toDataURL();
}
function setFinish(f) {
  st.finish = f;
  setGuide(f === 'outlines' ? true : st.guide);
  if (!st.done) startStepAnim();
}
async function chooseFinish() {
  const { session } = st, text = 'With the dark outlines, or only your own lines?';
  speak(text);
  const v = await ask('How should it look?', text, [
    { label: 'My lines only', value: 'mine' }, { label: 'Use outlines', value: 'outlines', cls: 'primary' }], finishPreview('outlines'));
  if (session !== st.session || st.finish) return false;
  setFinish(v);
  if (outlineUpto()) touched(); // the outlines are now part of the picture, even if the tap that follows paints nothing
  return true;
}
// changing the look later can uncover gaps or hide outlines under paint: show it first, and let her say no
async function switchFinish() {
  const { session } = st, other = outlined() ? 'mine' : 'outlines';
  const v = await ask('Change the look?', 'This is how it would look.', [
    { label: 'Keep it like now', value: false }, { label: other === 'mine' ? 'My lines only' : 'Use outlines', value: true, cls: 'primary' }], finishPreview(other));
  if (!v || session !== st.session) return;
  setFinish(other); touched();
}
/* start and end dots sit above the drawing, so her own lines can't cover them; they are never on a canvas */
function drawDots() {
  const paths = onOwn() && !st.done && stepNow().dots ? stepNow().paths : [];
  $('#hints').innerHTML = paths.flatMap(d => {
    const len = lenOf(d); measure.setAttribute('d', d);
    return [measure.getPointAtLength(0), measure.getPointAtLength(len)];
  }).map(q => `<i style="left:${q.x / 10}%;top:${q.y / 7.5}%"></i>`).join('');
}
function stepText() {
  if (onOwn()) return st.tip || (st.done ? st.lesson.routes[st.route].done : st.looked ? stepNow().look : stepNow().say);
  return st.done ? 'You did it! Now color it in, then tap Save.' : stepNow().say;
}
function updateStepBar() {
  const n = stepsNow().length;
  $('#stepDots').innerHTML = stepsNow().map((_, i) =>
    `<i class="${st.done || i < st.step ? 'done' : i === st.step ? 'now' : ''}"></i>`).join('');
  $('#stepText').textContent = stepText();
  $('#prevStep').disabled = !st.done && st.step === 0;
  $('#replayStep').disabled = st.done && !onOwn(); // on her own route, Help stays to the very end
  $('#nextStep').hidden = st.done;
  $('#nextStep span').textContent = st.step === n - 1 ? 'Done!' : st.looked ? 'Keep going' : 'Next';
  $('#stepsBar').classList.toggle('finished', st.done);
}
function setStep(i) {
  const had = outlineUpto();
  st.step = i; st.done = false; barrierKey = '';
  Object.assign(st, { visit: st.visit + 1, tries: 0, looked: false, tip: '' });
  $('#undo').classList.remove('nudge');
  updateStepBar(); drawDots(); startStepAnim(); speak(stepText());
  if (outlineUpto() !== had) touched(); // outlines joined or left the picture: that is a change to keep
  else if (st.dirty) keepDraftSoon();
}
function showFinished() {
  const had = outlineUpto();
  st.done = true; barrierKey = ''; anim = null; cancelAnimationFrame(raf);
  st.looked = false; st.tip = ''; $('#undo').classList.remove('nudge');
  drawGuide(); drawDots(); updateStepBar(); selectTool('fill');
  if (outlineUpto() !== had) touched();
}
function finish() {
  showFinished();
  if (!onOwn() || st.dirty) { sfx.yay(); confetti(); } // on her own route, celebrate her drawing, not the taps
  speak(onOwn() ? stepText() : 'You did it! Now color it in.');
  if (st.dirty) keepDraftSoon();
}
$('#nextStep').addEventListener('click', async () => {
  if (onOwn() && stepNow().attempt) {
    if (!st.tries) {
      const v = await ask('Want to see it first?', 'You can watch how it goes, or skip this part.', [
        { label: 'Skip', value: 'skip' }, { label: 'Watch once', value: 'watch', cls: 'primary' }]);
      if (v === 'watch') { startStepAnim(true); return; }
    } else if (!st.looked) { st.looked = true; setTip(''); speak(stepText()); return; }
  }
  if (st.step < stepsNow().length - 1) { sfx.step(); setStep(st.step + 1); } else finish();
});
$('#prevStep').addEventListener('click', () => { if (st.done) { setStep(stepsNow().length - 1); selectTool('pencil'); } else if (st.step > 0) setStep(st.step - 1); });
$('#replayStep').addEventListener('click', () => { if (!st.guide) setGuide(true); startStepAnim(onOwn() && (st.done || !stepNow().follow)); speak(stepText()); });
$('#speakStep').addEventListener('click', () => speak(stepText(), true));
$('#guideToggle').addEventListener('click', () => {
  if (st.finish && !onOwn()) { switchFinish(); return; }
  setGuide(!st.guide); if (st.guide && !st.done) startStepAnim();
});

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fx = $('#fx');
  for (let i = 0; i < 46; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + '%';
    c.style.background = COLORS[i % 10];
    c.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    c.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
    c.style.animationDelay = Math.random() * 0.4 + 's';
    fx.append(c);
  }
  setTimeout(() => { fx.innerHTML = ''; }, 2600);
}

/* ---------- save ---------- */
const NOT_SAVED = "I couldn't save this yet";
// under: how many steps of the lesson are fixed outlines beneath her drawing (guided lesson with "Use outlines")
async function addToGallery(drawing, mode, lesson, under = 0) {
  try {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    if (under) drawLineArt(x, lesson, under);
    x.drawImage(drawing, 0, 0);
    if (mode === 'color') drawLineArt(x, lesson);
    const t = document.createElement('canvas'); t.width = 360; t.height = 270;
    t.getContext('2d').drawImage(c, 0, 0, 360, 270);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    if (!blob) return false;
    return await gallery.add({ id: Date.now(), title: lesson ? lesson.title : 'My drawing', blob, thumb: t.toDataURL('image/jpeg', 0.8) });
  } catch { return false; }
}
// stored: the tablet really has it. same: nothing was drawn meanwhile, and it is still the picture on screen.
async function save() {
  const { session } = st;
  for (;;) {
    const at = edits, stored = await addToGallery(drawC, st.mode, st.lesson, outlineUpto());
    if (stored) {
      if (edits === at) { st.dirty = false; forgetDraft(); } // nothing new was drawn while saving
      sfx.pop(); toast('Saved in My Pictures!');
      return { stored, same: session === st.session && edits === at };
    }
    // the picture stays on the paper, and in the unfinished-picture store if that still works
    if (session !== st.session || $('#studio').hidden || !$('#ask').hidden) { toast(NOT_SAVED + '.'); return { stored, same: false }; }
    const again = await ask(NOT_SAVED, 'Your picture is still here. Do you want to try again?', [
      { label: 'Keep drawing', value: false }, { label: 'Try again', value: true, cls: 'primary' }]);
    if (!again || session !== st.session) return { stored, same: false };
  }
}
async function saveAndOffer() {
  const r = await save();
  if (!r.stored || !r.same || !onOwn() || !st.done || $('#studio').hidden || !$('#ask').hidden) return;
  const { lesson, session } = st;
  const v = await ask('Saved!', 'Do you want to draw a different one on blank paper?', [
    { label: 'Not now', value: false }, { label: 'Another one!', value: true, cls: 'primary' }]);
  if (v && session === st.session) openStudio('learn', lesson, null, 'again');
}
$('#save').addEventListener('click', saveAndOffer);

/* ---------- unfinished picture: kept while drawing, offered back when the app opens ---------- */
let edits = 0, draftTimer = 0, draftGen = 0, draftWarned = false;
function touched() { edits++; st.dirty = true; keepDraftSoon(); }
function keepDraftSoon() { clearTimeout(draftTimer); draftTimer = setTimeout(keepDraft, 700); }
async function keepDraft(now = false) {
  if (active !== null && !now) { keepDraftSoon(); return; } // not in the middle of a line: it would make the pen stutter
  clearTimeout(draftTimer); draftTimer = 0;
  const gen = ++draftGen, { mode, route, step, done, tries, finish } = st, lessonId = st.lesson ? st.lesson.id : null;
  const px = new Uint32Array(dctx.getImageData(0, 0, W, H).data.buffer);
  if (!outlineUpto() && !px.some(v => v !== 0)) { await drafts.clear(); return; } // blank paper and no outlines: nothing to keep
  // toDataURL, not toBlob: toBlob waits for the browser to be idle (about 1 s), and the app may be closed by then
  const kept = await drafts.put({ mode, lessonId, route, step, done, tries, finish, png: drawC.toDataURL() }, () => gen === draftGen);
  if (!kept && !draftWarned) { draftWarned = true; toast("I can't keep this if the app closes. Tap Save!"); } // say so once
}
function forgetDraft() { clearTimeout(draftTimer); draftTimer = 0; draftGen++; return drafts.clear(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && draftTimer) keepDraft(true); });
addEventListener('pagehide', () => { if (draftTimer) keepDraft(true); });

async function offerDraft() {
  const d = await drafts.get();
  if (!d) return;
  const pic = new Image();
  try { pic.src = d.png; await pic.decode(); } catch { forgetDraft(); return; }
  const lesson = LESSONS.find(l => l.id === d.lessonId) || null, mode = lesson ? d.mode : 'free';
  // a grown-up may have hidden this lesson since: the picture is still hers, but the lesson doesn't come back
  const hidden = lesson && (mode === 'learn' ? settings.hideLearn : settings.hideColor).includes(lesson.id);
  const c = document.createElement('canvas'); c.width = 480; c.height = 360;
  const x = c.getContext('2d');
  // fixed outlines chosen in the guided lesson lie under her drawing; coloring lines lie on top
  const under = mode === 'learn' && d.finish === 'outlines' && (d.route || 'show') === 'show'
    ? (d.done ? lesson.steps.length : Math.min(d.step, lesson.steps.length)) : 0;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 480, 360);
  x.scale(480 / W, 360 / H);
  if (under) drawLineArt(x, lesson, under);
  x.drawImage(pic, 0, 0);
  if (mode === 'color') drawLineArt(x, lesson);
  const small = c.toDataURL();
  let v = await ask('You were making this!', 'Do you want to keep going?', [
    { label: 'Put it in My Pictures', value: 'keep' }, { label: 'Keep going!', value: 'go', cls: 'primary' }], small);
  while (v === 'keep') {
    const at = edits, stored = await addToGallery(pic, mode, lesson, under);
    if (stored) {
      if (edits === at) forgetDraft(); // otherwise a new drawing was started meanwhile, and its draft replaces this one
      sfx.pop(); toast('Saved in My Pictures!');
      return;
    }
    if (edits !== at || $('#home').hidden || !$('#ask').hidden) { toast(NOT_SAVED + '.'); return; }
    v = await ask(NOT_SAVED, 'Your picture is still here. You can try again, or keep going with it.', [
      { label: 'Try again', value: 'keep' }, { label: 'Keep going!', value: 'go', cls: 'primary' }], small);
  }
  if (hidden) { // open it as her own picture, with the coloring lines drawn in
    const full = document.createElement('canvas'); full.width = W; full.height = H;
    const fx = full.getContext('2d');
    if (under) drawLineArt(fx, lesson, under);
    fx.drawImage(pic, 0, 0);
    if (mode === 'color') drawLineArt(fx, lesson);
    await openStudio('free', null, full, 'show', {});
    return;
  }
  if (mode !== 'free') pickerKind = mode;
  // a picture kept by an older version has no route: that was the guided lesson
  await openStudio(mode, lesson, pic, mode === 'learn' && lesson.routes[d.route] ? d.route : 'show', d);
}
offerDraft();

/* ---------- gallery ---------- */
let viewing = null, viewURL = null;
async function renderGallery() {
  const items = await gallery.all();
  $('#galleryGrid').innerHTML = items.length
    ? items.map(it => `<button class="artbtn" data-id="${it.id}" aria-label="Open picture"><img src="${it.thumb}" alt=""></button>`).join('')
    : '<p class="empty">No pictures yet. Draw something and tap Save!</p>';
  $$('#galleryGrid .artbtn').forEach(b => b.addEventListener('click', () => openViewer(items.find(i => i.id === +b.dataset.id))));
  show('gallery');
}
function openViewer(it) {
  viewing = it;
  if (viewURL) URL.revokeObjectURL(viewURL);
  viewURL = URL.createObjectURL(it.blob);
  $('#viewImg').src = viewURL;
  $('#viewPaint').hidden = true; // offered only for a painting whose layers were kept, and only while the Paint Studio is shown
  if (settings.atelier) paintings.has(it.id).then(yes => { if (viewing === it) $('#viewPaint').hidden = !yes; });
  $('#viewer').hidden = false;
}
$('#viewPaint').addEventListener('click', () => { try { sessionStorage.setItem('doodle.paint.open', String(viewing.id)); } catch {} location.href = 'atelier.html'; });
const closeViewer = () => { $('#viewer').hidden = true; };
$('#viewClose').addEventListener('click', closeViewer);
$('#viewDelete').addEventListener('click', async () => {
  const v = await ask('Delete this picture?', 'It will be gone for good.', [{ label: 'Keep it', value: false }, { label: 'Delete', value: true, cls: 'primary' }]);
  if (!v) return;
  if (!await gallery.del(viewing.id)) { toast('That picture could not be deleted. It is still here.'); return; }
  closeViewer(); renderGallery();
});
$('#viewEdit').addEventListener('click', () => { closeViewer(); openStudio('free', null, viewing.blob); });

/* ---------- grown-ups gate + settings ---------- */
let answer = 0, typed = '';
function newQuestion() {
  const a = 6 + Math.floor(Math.random() * 4), b = 12 + Math.floor(Math.random() * 8); // e.g. 7 × 14: easy for adults, hard at 7
  answer = a * b; typed = '';
  $('#gateQ').textContent = `${a} × ${b}`; $('#gateIn').textContent = '';
}
$('#pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, 'OK'].map(k => `<button data-k="${k}">${k}</button>`).join('');
$('#pad').addEventListener('click', e => {
  const k = e.target.dataset && e.target.dataset.k; if (k == null) return;
  if (k === '⌫') typed = typed.slice(0, -1);
  else if (k === 'OK') {
    if (+typed === answer) { $('#gate').hidden = true; renderParent(); return; }
    const box = $('#gateIn'); box.classList.remove('bad'); void box.offsetWidth; box.classList.add('bad');
    setTimeout(newQuestion, 400); return;
  } else if (typed.length < 3) typed += k;
  $('#gateIn').textContent = typed;
});
$('#openParent').addEventListener('click', () => { newQuestion(); $('#gate').hidden = false; });
$('#gateCancel').addEventListener('click', () => { $('#gate').hidden = true; });

async function renderParent() {
  $('#lessonList').innerHTML = LESSONS.map(l => `<div class="lrow">${lessonSvg(l, 16)}<b>${l.title}</b>
    <label>Learn<input type="checkbox" class="sw" data-k="hideLearn" data-id="${l.id}" ${settings.hideLearn.includes(l.id) ? '' : 'checked'}></label>
    <label>Coloring<input type="checkbox" class="sw" data-k="hideColor" data-id="${l.id}" ${settings.hideColor.includes(l.id) ? '' : 'checked'}></label></div>`).join('');
  $$('#lessonList input').forEach(i => i.addEventListener('change', () => {
    const arr = settings[i.dataset.k].filter(x => x !== i.dataset.id);
    if (!i.checked) arr.push(i.dataset.id);
    settings[i.dataset.k] = arr; saveSettings();
  }));
  $('#optSpeak').checked = settings.speak; $('#optSounds').checked = settings.sounds; $('#optAtelier').checked = settings.atelier;
  const n = (await gallery.all()).length;
  $('#galleryCount').textContent = n ? `${n} saved picture${n === 1 ? '' : 's'} on this tablet.` : 'No pictures yet.';
  show('parent');
}
$('#optSpeak').addEventListener('change', e => { settings.speak = e.target.checked; saveSettings(); });
$('#optSounds').addEventListener('change', e => { settings.sounds = e.target.checked; saveSettings(); });
// The Paint Studio is another page of this same app, kept on the tablet like the rest. A grown-up can hide its card.
const showAtelier = () => { $('#openAtelier').hidden = !settings.atelier; $('.cards').classList.toggle('five', settings.atelier); };
$('#optAtelier').addEventListener('change', e => { settings.atelier = e.target.checked; saveSettings(); showAtelier(); });
$('#openAtelier').addEventListener('click', () => { location.href = 'atelier.html'; });
showAtelier();
$('#downloadAll').addEventListener('click', async () => {
  const items = await gallery.all();
  for (const it of items) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(it.blob);
    a.download = `doodle-${new Date(it.id).toLocaleDateString('en-CA')}-${it.id}.png`;
    document.body.append(a); a.click(); a.remove();
    await new Promise(r => setTimeout(r, 350));
  }
});
$('#deleteAll').addEventListener('click', async () => {
  const v = await ask('Delete ALL pictures?', 'Every saved picture on this tablet will be removed.', [
    { label: 'Cancel', value: false }, { label: 'Delete all', value: true, cls: 'primary' }]);
  if (!v) return;
  if (!await gallery.clear()) toast('The pictures could not be deleted. They are still here.');
  renderParent();
});

/* ---------- offline support when installed ---------- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
