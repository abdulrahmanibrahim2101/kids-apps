/* Doodle Studio: intricate coloring pages for the Paint Studio.
   They are drawn here from a few rules, on the same 1000 x 750 sheet as the lessons, so every line of them
   is this project's own. Each shape is closed, so painting "inside the lines" has edges to stop at.
   The child's Coloring screen does not use these: they are too fine for the paint bucket and a small finger. */
(function () {
  'use strict';
  const f = n => Math.round(n * 10) / 10, P = (x, y) => f(x) + ' ' + f(y), TAU = Math.PI * 2;
  const circle = (cx, cy, r) => `M ${P(cx - r, cy)} A ${f(r)} ${f(r)} 0 1 0 ${P(cx + r, cy)} A ${f(r)} ${f(r)} 0 1 0 ${P(cx - r, cy)} Z`;
  const polar = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

  function mandala() {
    const cx = 500, cy = 375, out = [];
    // a petal from the ring at r0 out to a point at r1, and back
    const petal = (r0, r1, a, half, bulge) => {
      const [ax, ay] = polar(cx, cy, r0, a - half), [bx, by] = polar(cx, cy, r0, a + half), [tx, ty] = polar(cx, cy, r1, a);
      const [c1x, c1y] = polar(cx, cy, r0 + (r1 - r0) * bulge, a - half * 1.15), [c2x, c2y] = polar(cx, cy, r0 + (r1 - r0) * bulge, a + half * 1.15);
      return `M ${P(ax, ay)} Q ${P(c1x, c1y)} ${P(tx, ty)} Q ${P(c2x, c2y)} ${P(bx, by)}`;
    };
    out.push(circle(cx, cy, 26), circle(cx, cy, 62), circle(cx, cy, 128), circle(cx, cy, 208), circle(cx, cy, 300), circle(cx, cy, 350));
    for (let i = 0; i < 8; i++) out.push(petal(26, 62, i * TAU / 8, TAU / 16, .55));
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; out.push(petal(62, 128, a, TAU / 24, .6)); const [x, y] = polar(cx, cy, 96, a); out.push(circle(x, y, 7)); }
    for (let i = 0; i < 16; i++) { const a = (i + .5) * TAU / 16; out.push(petal(128, 208, a, TAU / 32, .5), petal(128, 176, a, TAU / 80, .6)); }
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24, [x, y] = polar(cx, cy, 254, a); out.push(petal(208, 300, a, TAU / 48, .45), circle(x, y, 11)); }
    for (let i = 0; i < 36; i++) { const a = (i + .5) * TAU / 36, [x0, y0] = polar(cx, cy, 300, a), [x1, y1] = polar(cx, cy, 350, a); out.push(`M ${P(x0, y0)} L ${P(x1, y1)}`); }
    return out;
  }

  function stars() { // eight-pointed stars on a square grid, with the crosses that fall between them
    const out = [], sx = 142, sy = 150, R = 62, r = 34; // seven columns from x = 74 to 926: every tip stays inside the frame
    for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 7; gx++) {
      const cx = 74 + gx * sx, cy = 75 + gy * sy; let d = '';
      for (let k = 0; k < 16; k++) { const [x, y] = polar(cx, cy, k % 2 ? r : R, k * TAU / 16 - Math.PI / 2); d += (k ? ' L ' : 'M ') + P(x, y); }
      out.push(d + ' Z', circle(cx, cy, 16));
    }
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 6; gx++) { const cx = 145 + gx * sx, cy = 150 + gy * sy; out.push(circle(cx, cy, 26), `M ${P(cx - 26, cy)} L ${P(cx - 44, cy)} M ${P(cx + 26, cy)} L ${P(cx + 44, cy)} M ${P(cx, cy - 26)} L ${P(cx, cy - 44)} M ${P(cx, cy + 26)} L ${P(cx, cy + 44)}`); }
    out.push('M 6 6 L 994 6 L 994 744 L 6 744 Z');
    return out;
  }

  function branch() { // a curving stem with leaves to either side, each with a midrib, and berries at the joints
    const out = [], stem = t => [90 + 820 * t, 610 - 430 * t + 90 * Math.sin(t * 5.2)];
    let d = ''; for (let i = 0; i <= 40; i++) { const [x, y] = stem(i / 40); d += (i ? ' L ' : 'M ') + P(x, y); } out.push(d);
    for (let i = 1; i <= 11; i++) {
      const t = i / 12, [x, y] = stem(t), [x2, y2] = stem(t + .01), dir = Math.atan2(y2 - y, x2 - x), side = i % 2 ? 1 : -1;
      const a = dir + side * 1.05, len = 150 - Math.abs(i - 6) * 9, wid = len * .3;
      const [tx, ty] = [x + len * Math.cos(a), y + len * Math.sin(a)], [mx, my] = [x + len * .5 * Math.cos(a), y + len * .5 * Math.sin(a)];
      const nx = -Math.sin(a) * wid, ny = Math.cos(a) * wid;
      out.push(`M ${P(x, y)} Q ${P(mx + nx, my + ny)} ${P(tx, ty)} Q ${P(mx - nx, my - ny)} ${P(x, y)} Z`, `M ${P(x, y)} L ${P(x + len * .82 * Math.cos(a), y + len * .82 * Math.sin(a))}`);
      out.push(circle(x - side * 16 * Math.sin(dir), y + side * 16 * Math.cos(dir), 9));
    }
    out.push('M 6 6 L 994 6 L 994 744 L 6 744 Z');
    return out;
  }

  function waves() { // rows of arches like scales: each row lies over the one above, and every arch has two more inside it
    const out = [], R = 70;
    for (let row = 0; row < 12; row++) {
      const cy = 40 + row * R * .9, off = row % 2 ? R : 0;
      for (let cx = off - R; cx <= 1000 + R; cx += 2 * R) for (const r of [R, R * .66, R * .33]) out.push(`M ${P(cx - r, cy)} A ${f(r)} ${f(r)} 0 0 1 ${P(cx + r, cy)} Z`); // closed along its foot, so each band is a shape of its own
    }
    return out;
  }

  window.ATELIER_PAGES = [
    { id: 'p-mandala', title: 'Mandala', paths: mandala() },
    { id: 'p-stars', title: 'Star tiles', paths: stars() },
    { id: 'p-branch', title: 'Leafy branch', paths: branch() },
    { id: 'p-waves', title: 'Waves', paths: waves(), overlap: true },
  ];
})();
