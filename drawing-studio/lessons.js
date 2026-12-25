/*
  Doodle Studio: the drawing lessons
  ==================================
  YOU (the grown-up) control what's in here. Every lesson is also a coloring page.

  How a lesson works
  - Every drawing sits on a sheet 1000 wide x 750 tall (0,0 is the top-left corner).
  - A lesson is a list of steps. Each step has:
      say:   the sentence shown (and read aloud) for that step
      paths: the lines to draw in that step, as SVG path strings, or helpers below
  - routes: optional. A second way to do the lesson, "Let me try", where help fades:
      try:   steps with fewer hints. Their paths are only examples. They are never
             saved, never stop the paint, and never appear on the coloring page.
      again: the prompt for another go on blank paper after saving
    Each step in a route can have:
      follow: true   the example is shown and stays, to draw over
      dots: true     only two dots show, where the line starts and ends
      attempt: true  offers "Watch once" if she moves on without drawing
      look: '...'    a question to ask after she has tried
      clean: true    no example lines are left on the paper
      (none of these: just the words. The Help button always plays the example.)
  - level: 1 = easy, 2 = medium, 3 = tricky (shown as stars)

  Helpers (so you don't have to write raw SVG paths):
    H.circle(cx, cy, r)            H.ellipse(cx, cy, rx, ry)     H.dot(x, y)
    H.line(x1, y1, x2, y2)         H.rect(x, y, w, h)            H.star(cx, cy, r)
    H.rays(cx, cy, r1, r2, count)  H.petals(cx, cy, count, inner, outer, width, startDeg)
    H.spiral(cx, cy, r0, r1, turns)
    H.mirror(path)  -> the same path flipped left/right around the middle (x = 500)

  Easiest way to add a new one: copy a lesson below, change the id/title, and
  adjust the numbers. Draw your idea on paper over a 1000 x 750 grid first.
  You can also hide lessons from the grown-ups screen in the app (no editing needed).
*/
(function () {
  const r1 = n => Math.round(n * 10) / 10;
  const P = (cx, cy, deg, along, side) => {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    return `${r1(cx + dx * along - dy * side)} ${r1(cy + dy * along + dx * side)}`;
  };

  const H = {
    line: (x1, y1, x2, y2) => `M ${x1} ${y1} L ${x2} ${y2}`,
    rect: (x, y, w, h) => `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`,
    circle: (cx, cy, r) => `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy}`,
    ellipse: (cx, cy, rx, ry) => `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`,
    dot: (x, y) => H.circle(x, y, 5),
    star(cx, cy, r, points = 5, inner = 0.45) {
      const pts = [];
      for (let i = 0; i < points * 2; i++) pts.push(P(cx, cy, -90 + i * 180 / points, i % 2 ? r * inner : r, 0));
      return `M ${pts.join(' L ')} Z`;
    },
    rays(cx, cy, ra, rb, count, startDeg = 0) {
      const out = [];
      for (let i = 0; i < count; i++) {
        const deg = startDeg + i * 360 / count;
        out.push(`M ${P(cx, cy, deg, ra, 0)} L ${P(cx, cy, deg, rb, 0)}`);
      }
      return out;
    },
    petals(cx, cy, count, inner, outer, w, startDeg = -90) {
      const out = [], L = outer - inner;
      for (let i = 0; i < count; i++) {
        const d = startDeg + i * 360 / count;
        out.push(`M ${P(cx, cy, d, inner, -w * 0.35)} C ${P(cx, cy, d, inner + L * 0.5, -w * 1.4)} ${P(cx, cy, d, outer + L * 0.15, -w * 0.9)} ${P(cx, cy, d, outer, 0)}` +
          ` C ${P(cx, cy, d, outer + L * 0.15, w * 0.9)} ${P(cx, cy, d, inner + L * 0.5, w * 1.4)} ${P(cx, cy, d, inner, w * 0.35)}`);
      }
      return out;
    },
    spiral(cx, cy, ra, rb, turns, startDeg = 0) {
      const n = Math.round(turns * 48), pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        pts.push(P(cx, cy, startDeg + t * turns * 360, ra + (rb - ra) * t, 0));
      }
      return `M ${pts.join(' L ')}`;
    },
    mirror(d, axis = 500) {
      const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+/g);
      let cmd = '', i = 0;
      return toks.map(t => {
        if (/[a-zA-Z]/.test(t)) { cmd = t; i = 0; return t; }
        let v = parseFloat(t);
        const up = cmd === cmd.toUpperCase(), c = cmd.toUpperCase();
        if (c === 'A') {
          const k = i % 7;
          if (k === 2) v = -v; else if (k === 4) v = 1 - v; else if (k === 5) v = up ? 2 * axis - v : -v;
        } else if (c === 'H') v = up ? 2 * axis - v : -v;
        else if (c !== 'V' && i % 2 === 0) v = up ? 2 * axis - v : -v;
        i++;
        return r1(v);
      }).join(' ');
    },
  };
  const both = d => [d, H.mirror(d)];

  // Butterfly parts, shared by the guided lesson and the "Let me try" route.
  const FLY = {
    body: [H.ellipse(500, 390, 24, 120), H.circle(500, 245, 26)],
    topWings: both('M 482 320 C 420 180 240 170 260 290 C 275 370 420 380 480 360'),
    lowWings: both('M 480 385 C 380 380 300 450 345 515 C 390 575 465 510 485 440'),
    antennae: [...both('M 490 222 Q 470 160 432 146'), ...both(H.circle(422, 142, 10))],
    pattern: [H.circle(355, 285, 35), H.circle(645, 285, 35), H.circle(400, 482, 20), H.circle(600, 482, 20), H.line(479, 340, 521, 340), H.line(477, 390, 523, 390), H.line(479, 440, 521, 440)],
  };

  window.DOODLE_LESSONS = [
    {
      id: 'sun', title: 'Sunny Sun', level: 1,
      steps: [
        { say: 'Draw a big round circle.', paths: [H.circle(500, 375, 130)] },
        { say: 'Add sunny rays all the way around.', paths: [H.rays(500, 375, 165, 225, 12)] },
        { say: 'Draw two happy, sleepy eyes.', paths: both('M 435 352 Q 455 325 475 352') },
        { say: 'Give it a big smile and rosy cheeks.', paths: ['M 440 405 Q 500 465 560 405', H.circle(410, 395, 16), H.circle(590, 395, 16)] },
      ],
    },
    {
      id: 'rainbow', title: 'Rainbow', level: 1,
      steps: [
        { say: 'Draw a big rainbow bridge.', paths: ['M 245 469.2 A 260 260 0 0 1 755 469.2'] },
        { say: 'Draw a smaller bridge inside it.', paths: ['M 294.5 456.8 A 215 215 0 0 1 705.5 456.8'] },
        { say: 'And another one inside that!', paths: ['M 339.2 464.7 A 170 170 0 0 1 660.8 464.7', 'M 383.8 473.8 A 125 125 0 0 1 616.2 473.8'] },
        { say: 'Put a fluffy cloud at each end.', paths: both('M 195 565 Q 165 510 215 500 Q 222 450 275 462 Q 310 430 350 462 Q 400 452 405 500 Q 450 512 425 565 Z') },
      ],
    },
    {
      id: 'fish', title: 'Little Fish', level: 1,
      steps: [
        { say: 'Draw a big lemon shape for the body.', paths: ['M 280 375 C 350 245 560 245 650 375 C 560 505 350 505 280 375 Z'] },
        { say: 'Add a tail at the back.', paths: ['M 645 375 L 770 280 Q 735 375 770 470 Z'] },
        { say: 'Give your fish an eye and a little smile.', paths: [H.circle(370, 350, 22), H.dot(375, 350), 'M 305 392 Q 322 404 338 390'] },
        { say: 'Draw a fin on top and a curvy line for the gills.', paths: ['M 410 290 Q 470 190 550 298', 'M 430 277 Q 400 375 430 473'] },
        { say: 'Add stripes and some bubbles!', paths: ['M 520 283 Q 495 375 520 467', 'M 590 314 Q 570 375 590 436', H.circle(220, 300, 14), H.circle(190, 240, 20), H.circle(228, 178, 12)] },
      ],
    },
    {
      id: 'house', title: 'Cozy House', level: 2,
      steps: [
        { say: 'Draw a big box for the walls.', paths: [H.rect(330, 330, 340, 270)] },
        { say: 'Put a pointy roof on top.', paths: ['M 300 330 L 500 160 L 700 330 Z'] },
        { say: 'Draw a door with a round top, and a knob.', paths: ['M 455 600 L 455 490 Q 500 440 545 490 L 545 600', H.dot(528, 548)] },
        { say: 'Add two windows.', paths: [H.rect(365, 380, 70, 60), H.line(400, 380, 400, 440), H.line(365, 410, 435, 410), H.rect(565, 380, 70, 60), H.line(600, 380, 600, 440), H.line(565, 410, 635, 410)] },
        { say: 'Draw a chimney with curly smoke.', paths: ['M 590 237 L 590 170 L 640 170 L 640 279', 'M 615 150 Q 640 130 615 110 Q 590 90 615 70'] },
        { say: 'Finish with some grass.', paths: [H.line(200, 600, 330, 600), H.line(670, 600, 800, 600), 'M 225 600 L 235 572 L 245 600', 'M 755 600 L 765 572 L 775 600'] },
      ],
    },
    {
      id: 'flower', title: 'Flower Pot', level: 2,
      steps: [
        { say: 'Draw a circle for the middle of the flower.', paths: [H.circle(500, 270, 50)] },
        { say: 'Add five round petals around it.', paths: [H.petals(500, 270, 5, 50, 155, 46)] },
        { say: 'Draw a long wavy stem.', paths: ['M 500 320 Q 475 460 500 600'] },
        { say: 'Add two leaves on the stem.', paths: ['M 493 480 Q 410 410 370 470 Q 430 525 493 480', 'M 497 540 Q 590 475 630 530 Q 560 585 497 540'] },
        { say: 'Draw a flower pot.', paths: [H.rect(395, 600, 210, 40), 'M 415 640 L 438 725 L 562 725 L 585 640'] },
      ],
    },
    {
      id: 'cat', title: 'Kitty Cat', level: 2,
      steps: [
        { say: 'Draw a big round head.', paths: ['M 320 410 C 320 240 680 240 680 410 C 680 580 320 580 320 410 Z'] },
        { say: 'Add two pointy ears.', paths: [...both('M 351 339 L 362 175 L 476 289'), ...both('M 377 292 L 382 215 L 428 260')] },
        { say: 'Draw two big eyes.', paths: [H.ellipse(430, 385, 30, 36), H.ellipse(570, 385, 30, 36), H.line(430, 370, 430, 400), H.line(570, 370, 570, 400)] },
        { say: 'Draw a little nose and a mouth.', paths: ['M 482 445 L 518 445 L 500 465 Z', ...both('M 500 465 Q 498 495 468 492')] },
        { say: 'Add long whiskers.', paths: [...both('M 440 455 L 320 432'), ...both('M 440 470 L 315 476'), ...both('M 440 485 L 325 518')] },
      ],
    },
    {
      id: 'butterfly', title: 'Butterfly', level: 3,
      steps: [
        { say: 'Draw a long body and a round head.', paths: FLY.body },
        { say: 'Add two big wings on top.', paths: FLY.topWings },
        { say: 'Add two smaller wings below.', paths: FLY.lowWings },
        { say: 'Draw two curly antennae.', paths: FLY.antennae },
        { say: 'Decorate the wings with spots and the body with stripes.', paths: FLY.pattern },
      ],
      routes: {
        try: {
          steps: [
            { say: 'Draw a long body and a round head.', paths: FLY.body, follow: true },
            { say: 'Watch this wing, then draw it.', paths: FLY.topWings[0], follow: true },
            { say: 'Your turn! Draw the other wing, from one dot to the other.', paths: FLY.topWings[1], dots: true, attempt: true,
              look: 'Look at both wings. What would you change?' },
            { say: 'Add two smaller wings below.', paths: FLY.lowWings },
            { say: 'Give your butterfly two antennae.', paths: FLY.antennae },
            { say: 'Invent a pattern! Moons, eyes, stripes, anything you like.', paths: FLY.pattern, clean: true },
          ],
          done: 'Can you make it look like night? Tap Save when you like it.',
        },
        again: {
          steps: [{ say: 'Blank paper! Draw a different butterfly, any way you like.', paths: [FLY.body, FLY.topWings, FLY.lowWings, FLY.antennae], clean: true }],
          done: 'Where is this butterfly going? Color it in, then tap Save.',
        },
      },
    },
    {
      id: 'snail', title: 'Slow Snail', level: 3,
      steps: [
        { say: 'Draw a big circle for the shell.', paths: [H.circle(450, 385, 125)] },
        { say: 'Draw a swirl inside the shell.', paths: [H.spiral(455, 390, 8, 95, 2.2)] },
        { say: 'Draw a long squishy body.', paths: ['M 560 444 L 615 444 L 615 360 Q 615 300 665 300 Q 715 300 715 360 L 715 520 Q 715 545 690 545 L 320 545 Q 285 545 290 515 L 340 444'] },
        { say: 'Add two eye stalks with eyes on top.', paths: ['M 645 304 L 625 226', 'M 690 302 L 712 226', H.circle(622, 212, 14), H.circle(715, 212, 14), H.dot(622, 212), H.dot(715, 212)] },
        { say: 'Give your snail a big smile.', paths: ['M 645 362 Q 668 388 692 362'] },
      ],
    },
    {
      id: 'rocket', title: 'Rocket Ship', level: 3,
      steps: [
        { say: 'Draw a tall pointy rocket.', paths: ['M 500 120 C 590 200 595 340 580 520 L 420 520 C 405 340 410 200 500 120 Z'] },
        { say: 'Add a round window.', paths: [H.circle(500, 300, 45), H.circle(500, 300, 28)] },
        { say: 'Draw a fin on each side.', paths: both('M 415 400 L 335 540 L 421 520') },
        { say: 'Add fiery flames at the bottom.', paths: ['M 440 520 Q 445 590 470 575 Q 480 645 500 595 Q 520 645 530 575 Q 555 590 560 520'] },
        { say: 'Draw a stripe and some twinkly stars.', paths: [H.line(420, 450, 580, 450), H.star(230, 200, 40), H.star(780, 260, 30), H.star(760, 600, 24), H.star(240, 560, 28)] },
      ],
    },
  ];
})();
