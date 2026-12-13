// Tree's Company: what stands behind the LT (v47, 2026-12-13). One still pencil drawing per lesson, faint enough for the
// crates to read over it; nothing in it moves or needs reading. forest.js draws it once per lesson and screen size.
// Map units: 0..360 across, V the map's height; scenes stand on the floor line and are measured up from it.
(function () {
  'use strict';
  const TAU = Math.PI * 2, INK = 'rgba(35,38,77,0.30)';
  let g = null, rnd = null, F = 0; // the canvas, the wobble (the same every time), the floor
  const at = (h) => F - h;
  // a line gone over twice by hand: pts are [across, height above the floor]
  function ln(pts, w = 1.5) { for (let q = 0; q < 2; q++) { g.lineWidth = w * (q ? 0.6 : 1); g.beginPath(); pts.forEach(([a, h], i) => { const A = a + rnd(0.9), B = at(h) + rnd(0.9); if (i) g.lineTo(A, B); else g.moveTo(A, B); }); g.stroke(); } }
  const shut = (pts) => pts.concat([pts[0]]);
  function fill(pts, col) { g.fillStyle = col; g.beginPath(); pts.forEach(([a, h], i) => (i ? g.lineTo(a, at(h)) : g.moveTo(a, at(h)))); g.closePath(); g.fill(); }
  const shape = (pts, col, w) => { fill(pts, col); ln(shut(pts), w); };
  const rect = (x, h, w, tall, col, lw) => shape([[x, h], [x + w, h], [x + w, h + tall], [x, h + tall]], col, lw);
  const curve = (f, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const ring = (x, h, r, w, col) => { const p = curve((t) => [x + Math.cos(t * TAU) * r, h + Math.sin(t * TAU) * r], 22); if (col) fill(p, col); ln(p, w); };
  const text = (t, x, h, size, tilt) => { g.save(); g.translate(x, at(h)); g.rotate(tilt || 0); g.fillStyle = 'rgba(35,38,77,0.34)'; g.font = `800 ${size}px 'Shantell Sans', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
  const WHITE = 'rgba(255,255,255,0.7)', OLIVE = 'rgba(169,174,134,0.2)', SAND = 'rgba(216,199,154,0.28)', BLUE = 'rgba(111,163,218,0.16)', RED = 'rgba(217,72,59,0.3)', GOLD = 'rgba(255,194,74,0.26)', GREY = 'rgba(120,124,150,0.12)';

  const SCENES = {
    // Seven Steps: a planning tent, with a plan whose arrows go nowhere and a map with pins
    sevensteps() {
      const top = F - 74, eave = Math.min(top - 120, 330);
      fill([[180, top], [-10, eave], [-10, top + 20], [370, top + 20], [370, eave]], OLIVE);
      ln([[180, top], [-6, eave + 2]], 2.2); ln([[180, top], [366, eave + 2]], 2.2); ln([[14, eave + 14], [14, 0]], 2); ln([[346, eave + 14], [346, 0]], 2);
      ln([[180, top], [180, top - 42]], 1.2); shape([[166, top - 56], [174, top - 44], [186, top - 44], [194, top - 56]], GOLD, 1.4);
      rect(24, 60, 112, 84, WHITE, 2); ln([[44, 60], [34, 0]]); ln([[118, 60], [128, 0]]);
      ln(shut([[36, 126], [62, 126], [62, 110], [36, 110]]), 1.2); ln(shut([[90, 132], [120, 132], [120, 114], [90, 114]]), 1.2); ln([[62, 118], [88, 123]], 1.2); ln([[82, 127], [88, 123], [83, 118]], 1.2); ln([[104, 112], [102, 88], [56, 86], [50, 106]], 1.2); ln([[46, 100], [50, 107], [55, 101]], 1.2); text('THE PLAN', 80, 69, 11);
      rect(224, 58, 112, 90, WHITE, 2); ln([[234, 76], [250, 104], [272, 96], [290, 128], [326, 136]], 1.2); ln([[238, 130], [260, 124], [268, 138]], 1); ln([[296, 68], [302, 94], [328, 102]], 1);
      for (const [a, b] of [[252, 114], [294, 110], [316, 122]]) { g.fillStyle = 'rgba(217,72,59,0.45)'; g.beginPath(); g.arc(a, at(b), 3.4, 0, TAU); g.fill(); ln([[a, b - 3], [a, b - 9]], 1); }
    },
    // Team Building: the team obstacle course: a wall with a rope, a cargo net, a plank on drums
    teambuilding() {
      rect(12, 0, 98, 196, SAND, 2); for (let i = 1; i < 7; i++) ln([[12, i * 28], [110, i * 28 + rnd(2)]], 1); for (const [a, h] of [[46, 0], [78, 28], [36, 56], [84, 84], [52, 112], [74, 140], [40, 168]]) ln([[a, h], [a, h + 28]], 0.9);
      ln([[88, 197], [90, 150], [86, 100], [89, 52]], 2.4); for (const h of [154, 116, 78]) ring(88, h, 3.4, 1.2, SAND);
      ln([[246, 0], [246, 226]], 2.6); ln([[346, 0], [346, 226]], 2.6); ln([[238, 222], [354, 222]], 2.6);
      for (let i = 0; i <= 5; i++) ln(curve((t) => [250 + i * 18.4 + Math.sin(t * 5 + i) * 1.6, 222 - t * 190], 8), 0.9); for (let j = 1; j <= 8; j++) ln(curve((t) => [248 + t * 96, 222 - j * 22 - Math.sin(t * Math.PI) * 5], 8), 0.9);
      ln([[10, 286], [34, 296], [62, 288]], 1); ln([[300, 306], [326, 314], [350, 304]], 1);
    },
    // What is War?: hills going off into the fog, an old cannon, and a signpost that doesn't help
    herrclausewitz() {
      for (const [f, w] of [[(t) => 150 + Math.sin(t * 9) * 26 + Math.sin(t * 21) * 7, 1.2], [(t) => 84 + Math.sin(t * 7 + 2) * 17, 1.5]]) { const ridge = curve((t) => [-6 + t * 372, f(t)], 40); fill([...ridge, [372, 0], [-6, 0]], GREY); ln(ridge, w); }
      for (const [x, h, w] of [[-4, 196, 130], [196, 224, 150], [60, 118, 120], [214, 108, 140], [20, 262, 96]]) { fill(curve((t) => [x + t * w, h + Math.sin(t * Math.PI) * 13], 14), 'rgba(251,250,244,0.85)'); ln(curve((t) => [x + t * w, h + Math.abs(Math.sin(t * Math.PI * 3)) * 9], 24), 1.1); ln([[x + 8, h - 3], [x + w * 0.8, h - 3]], 0.9); }
      ln([[310, 0], [310, 168]], 3); for (const [h, t, dir] of [[140, 'FOG', -1], [112, 'FRICTION', 1], [84, 'CHANCE', -1]]) { const a = dir < 0 ? 262 : 278, b = dir < 0 ? 338 : 350; shape(dir < 0 ? [[a, h + 10], [a + 8, h + 20], [b, h + 20], [b, h], [a + 8, h]] : [[a, h], [a, h + 20], [b - 8, h + 20], [b, h + 10], [b - 8, h]], WHITE, 1.5); text(t, (a + b) / 2 + dir * -3, h + 9.6, 10); }
      shape([[26, 34], [32, 48], [104, 66], [108, 56]], GREY, 1.8); ln([[44, 40], [4, 2]], 2.4); ring(54, 23, 22, 2, WHITE); ring(54, 23, 4, 1.4); for (let i = 0; i < 8; i++) ln([[54 + Math.cos(i * TAU / 8) * 4, 23 + Math.sin(i * TAU / 8) * 4], [54 + Math.cos(i * TAU / 8) * 21, 23 + Math.sin(i * TAU / 8) * 21]], 1);
    },
    // National Security Strategy: a capital held up by D, I, M and E
    instruments() {
      ln([[2, 6], [358, 6]], 1.4); ln([[10, 14], [350, 14]], 1.4); ln([[18, 22], [342, 22]], 1.4);
      ['D', 'I', 'M', 'E'].forEach((t, i) => { const x = [26, 86, 236, 296][i]; rect(x - 4, 22, 46, 9, WHITE, 1.4); rect(x, 31, 38, 158, WHITE, 1.8); rect(x - 4, 189, 46, 9, WHITE, 1.4); for (const a of [9, 29]) ln([[x + a, 36], [x + a, 88]], 0.9), ln([[x + a, 134], [x + a, 184]], 0.9); text(t, x + 19, 110, 32); });
      rect(14, 198, 332, 20, BLUE, 1.8); shape([[8, 218], [352, 218], [180, 284]], WHITE, 2); ln([[46, 225], [314, 225], [180, 274], [46, 225]], 1); ring(180, 241, 10, 1.2, GOLD);
      ln([[180, 284], [180, 334]], 1.6); fill([[181, 334], [222, 328], [220, 306], [181, 310]], RED); ln([[181, 334], [202, 337], [222, 328], [220, 306], [200, 314], [181, 310]], 1.2);
    },
    // AFFORGEN: the four-phase wheel, a calendar nearly crossed off, a bag that's already packed
    knowyourwindow() {
      const x = 282, h = 168, r = 62; ring(x, h, r, 2, WHITE); fill([[x, h]].concat(curve((t) => [x + Math.sin(t * TAU / 4) * r, h + Math.cos(t * TAU / 4) * r], 10)), GOLD); ln([[x - r, h], [x + r, h]], 1.3); ln([[x, h - r], [x, h + r]], 1.3);
      for (const [t, a, b] of [['RESET', 26, 22], ['PREPARE', 27, -20], ['READY', -27, -20], ['COMMIT', -27, 22]]) text(t, x + a, h + b, 9.5);
      ln(curve((t) => [x + Math.sin(-0.5 + t * 1.3) * (r + 11), h + Math.cos(-0.5 + t * 1.3) * (r + 11)], 12), 1.8); ln([[x + 46, h + r - 1], [x + 53, h + r - 11], [x + 41, h + r - 12]].map(([a, b]) => [a, b + 2]), 1.8); ln([[x, h - r], [x, 0]], 2); ln([[x - 24, 0], [x, 16], [x + 24, 0]], 1.8);
      rect(14, 94, 112, 124, WHITE, 2); fill([[14, 196], [126, 196], [126, 218], [14, 218]], RED); ln([[14, 196], [126, 196]], 1.4); for (let i = 1; i < 5; i++) ln([[14 + i * 22.4, 94], [14 + i * 22.4, 196]], 0.8); for (let j = 1; j < 4; j++) ln([[14, 94 + j * 25.5], [126, 94 + j * 25.5]], 0.8);
      for (let i = 0; i < 13; i++) { const a = 18 + (i % 5) * 22.4, b = 190 - Math.floor(i / 5) * 25.5; ln([[a, b], [a + 14, b - 16]], 1.3); ln([[a + 14, b], [a, b - 16]], 1.3); } for (const a of [38, 102]) ln([[a, 212], [a, 226]], 2);
      shape([[10, 2], [4, 18], [12, 34], [104, 34], [114, 18], [106, 2]], OLIVE, 2); ln([[40, 34], [42, 46], [72, 46], [74, 34]], 2); for (const a of [32, 84]) ln([[a, 2], [a, 34]], 1.4);
    },
    // What the DAF Brings: the flight line, from the hangar and the tower up to orbit
    fivecore() {
      fill([[206, 0], [206, 84]].concat(curve((t) => [206 + t * 166, 84 + Math.sin(t * Math.PI) * 62], 18), [[372, 0]]), SAND); ln([[206, 0], [206, 84]], 2); ln(curve((t) => [206 + t * 166, 84 + Math.sin(t * Math.PI) * 62], 18), 2.2); ln([[206, 84], [372, 84]], 1.2); rect(228, 0, 122, 74, WHITE, 1.6); for (const a of [258, 289, 320]) ln([[a, 0], [a, 74]], 1);
      ln([[289, 34], [289, 58]], 2.2); ln([[276, 54], [302, 54]], 1.6); shape([[281, 27], [234, 21], [234, 18], [281, 18]], GREY, 1.3); shape([[297, 27], [344, 21], [344, 18], [297, 18]], GREY, 1.3); ring(289, 25, 10, 1.6, WHITE); ln([[283, 29], [295, 29]], 1.2); for (const a of [281, 289, 297]) ln([[a, 14], [a, 1]], 1.4); // a jet, nose on
      shape([[38, 0], [46, 168], [78, 168], [86, 0]], WHITE, 2); for (const h of [44, 88, 132]) rect(56, h, 12, 14, BLUE, 1); shape([[28, 172], [20, 208], [104, 208], [96, 172]], BLUE, 2); for (const a of [42, 62, 82]) ln([[a, 172], [a, 208]], 1.1); rect(26, 208, 72, 8, WHITE, 1.5); ln([[62, 216], [62, 256]], 1.6); ln([[52, 240], [72, 240]], 1.2); ring(62, 259, 3, 1.2, RED);
      const sy = Math.min(F - 96, 356); rect(286, sy, 22, 22, WHITE, 1.5); for (const a of [248, 314]) { rect(a, sy + 5, 32, 12, BLUE, 1.2); ln([[a + 11, sy + 5], [a + 11, sy + 17]], 0.8); ln([[a + 21, sy + 5], [a + 21, sy + 17]], 0.8); } for (const r of [10, 17, 24]) ln(curve((t) => [297 + Math.sin(-0.6 + t * 1.2) * r, sy - 4 - Math.cos(-0.6 + t * 1.2) * r], 6), 1);
    },
    // the warm-up tunes: a little stage, with speakers
    medley() {
      const top = F - 60; for (const s of [0, 1]) { const X = (a) => (s ? 360 - a : a); fill([[-6, top - 30], [58, top - 30], [44, top * 0.62], [26, top * 0.45], [30, 0], [-6, 0]].map(([a, h]) => [X(a), h]), RED); ln([[58, top], [44, top * 0.62], [26, top * 0.45], [30, 0]].map(([a, h]) => [X(a), h]), 1.8); for (const a of [10, 22]) ln([[a + 10, top], [a, top * 0.5], [a, 0]].map(([q, h]) => [X(q), h]), 0.9); }
      const hem = curve((t) => [t * 360, top - 22 - Math.abs(Math.sin(t * Math.PI * 6)) * 14], 48); fill([[0, top + 10], ...hem, [360, top + 10]], RED); ln(hem, 1.8);
      for (const x of [48, 254]) { rect(x, 0, 58, 108, GREY, 2); ring(x + 29, 34, 21, 1.6, WHITE); ring(x + 29, 34, 8, 1.2); ring(x + 29, 80, 13, 1.5, WHITE); ring(x + 29, 80, 4, 1.1); }
    }
  };
  // ctx is already scaled to map units
  function draw(ctx, lesson, V) {
    g = ctx; let seed = 5; rnd = (a) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2 * a; }; F = V - 150;
    g.save(); g.beginPath(); g.rect(0, 0, 360, V); g.clip(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK;
    (SCENES[lesson] || SCENES.medley)(); ln([[-4, 0], [364, 0]], 1.6); g.restore();
  }
  window.ForestScenes = { draw, SCENES };
})();
