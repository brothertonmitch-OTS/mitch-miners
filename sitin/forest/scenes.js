// Tree's Company: what stands behind the LT (v47, 2026-12-13). One still pencil drawing per lesson, faint enough for the
// crates to read over it; nothing in it moves or needs reading. forest.js draws it once per lesson and screen size.
// Map units: 0..360 across, V the map's height; scenes stand on the floor line and are measured up from it.
// v48 (the user: "switching the background up randomly or as an unlock with perks"): two things change it. A SKY is
// rolled every play (clear, sunset, night, rain, snow, fair day), and the shop has BACKDROPS that can stand in for the
// lesson's own: three bought with seeds, two earned by playing (progress.js). All of them are looks, nothing else.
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
      fill([[180, top], [-10, eave], [-10, F + 150], [370, F + 150], [370, eave]], OLIVE);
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
    },

    // ---- the shop's backdrops: any of these can stand in for a lesson's own ----
    // the beach: a palm that has seen some weather, a sandcastle with a flag, one boat
    beach() {
      fill([[-4, 46], [364, 46], [364, 112], [-4, 112]], BLUE); fill(curve((t) => [-4 + t * 368, 46 + Math.sin(t * 8) * 5], 30).concat([[364, 0], [-4, 0]]), SAND);
      ln([[-4, 112], [364, 112]], 1.5); ln(curve((t) => [-4 + t * 368, 46 + Math.sin(t * 8) * 5], 30), 1.6); for (const [x, h, n] of [[96, 94, 3], [214, 84, 2], [30, 72, 2], [300, 68, 3], [160, 62, 2]]) ln(curve((t) => [x + t * n * 14, h + Math.abs(Math.sin(t * Math.PI * n)) * 4], n * 6), 1);
      shape([[222, 118], [230, 110], [258, 110], [268, 118]], WHITE, 1.6); ln([[244, 118], [244, 158]], 1.5); shape([[246, 122], [246, 156], [264, 124]], RED, 1.3); shape([[242, 124], [242, 148], [230, 124]], WHITE, 1.2);
      const tr = (t, w) => [34 + Math.sin(t * 1.7) * 34 + w, t * 218]; fill([...curve((t) => tr(t, -8 + t * 4), 12), ...curve((t) => tr(1 - t, 8 - (1 - t) * 4), 12)], SAND); ln(curve((t) => tr(t, -8 + t * 4), 12), 1.8); ln(curve((t) => tr(t, 8 - t * 4), 12), 1.8); for (let i = 1; i < 10; i++) { const [a, h] = tr(i / 10, 0); ln([[a - 6, h], [a, h - 3], [a + 6, h]], 0.9); }
      const [tx, th] = tr(1, 0); for (const [dx, dh, up] of [[58, -34, 30], [44, 18, 24], [-46, -38, 28], [-40, 14, 22], [8, -56, -16]]) { const a = curve((t) => [tx + dx * t, th + dh * t + Math.sin(t * Math.PI) * up], 12), z = curve((t) => [tx + dx * (1 - t), th + dh * (1 - t) + Math.sin((1 - t) * Math.PI) * (up - 15)], 12); shape(a.concat(z), OLIVE, 1.4); } ring(tx - 5, th - 7, 5, 1.3, SAND); ring(tx + 6, th - 8, 5, 1.3, SAND);
      rect(276, 4, 66, 26, SAND, 1.7); rect(270, 4, 16, 44, SAND, 1.7); rect(332, 4, 16, 44, SAND, 1.7); for (const a of [270, 332]) for (let i = 0; i < 3; i++) rect(a + i * 6, 48, 4, 5, SAND, 1); ln([[302, 4], [302, 14], [309, 20], [316, 14], [316, 4]], 1.4); ln([[309, 30], [309, 54]], 1.3); shape([[309, 54], [326, 49], [309, 43]], RED, 1.2);
    },
    // a wedding reception: bunting, a mirror ball, a cake somebody has already started on
    wedding() {
      const top = F - 84, hang = Math.min(top - 26, 400); ln([[180, F], [180, hang + 30]], 1.2);
      ring(180, hang, 30, 2, WHITE); for (const q of [-18, -6, 6, 18]) { const w = Math.sqrt(900 - q * q); ln([[180 - w, hang + q], [180 + w, hang + q]], 0.8); ln(curve((t) => [180 + q * 1.35 * Math.sin(t * Math.PI), hang + 30 - t * 60], 10), 0.8); } fill([[168, hang + 18], [177, hang + 18], [177, hang + 7], [165, hang + 7]], GOLD); fill([[184, hang - 6], [193, hang - 6], [192, hang - 17], [184, hang - 17]], BLUE);
      for (const [a, b, c] of [[20, 40, GOLD], [92, 112, BLUE], [248, 268, GOLD], [322, 342, BLUE]]) { const f = a < 180 ? -1 : 1; fill([[180 + f * 24, hang - 16], [180 + f * 14, hang - 26], [a, 0], [b + 20, 0]], c.replace(/[\d.]+\)$/, '0.11)')); }
      for (const [x0, x1, h, d] of [[-6, 150, hang - 14, 34], [210, 366, hang - 14, 34]]) { const p = (t) => [x0 + (x1 - x0) * t, h + (x0 < 0 ? 24 * (1 - t) : 24 * t) - Math.sin(t * Math.PI) * d]; ln(curve(p, 16), 1.3); for (let i = 1; i < 8; i++) { const [a, b] = p(i / 8); shape([[a - 7, b], [a + 7, b], [a, b - 15]], [RED, WHITE, GOLD, BLUE][i % 4], 1.1); } }
      rect(252, 0, 96, 44, WHITE, 1.8); ln(curve((t) => [252 + t * 96, 34 - Math.abs(Math.sin(t * Math.PI * 4)) * 7], 24), 1); rect(268, 44, 64, 26, SAND, 1.7); rect(278, 70, 44, 22, WHITE, 1.6); rect(287, 92, 26, 18, SAND, 1.5); for (const [a, b, h] of [[268, 332, 68], [278, 322, 90]]) ln(curve((t) => [a + (b - a) * t, h - Math.abs(Math.sin(t * Math.PI * 5)) * 5], 24), 1); fill([[318, 43], [334, 43], [334, 72], [324, 72]], 'rgba(251,250,244,0.95)'); ln([[318, 45], [324, 70]], 1.3);
      for (const a of [295, 305]) { ring(a, 124, 3.6, 1.2, WHITE); ln([[a, 120], [a, 111]], 1.4); } ln([[295, 117], [305, 117]], 1.1);
      for (const [x, h, c] of [[34, 190, RED], [62, 208, GOLD], [84, 180, BLUE]]) { fill(curve((t) => [x + Math.cos(t * TAU) * 15, h + Math.sin(t * TAU) * 19], 20), c); ln(curve((t) => [x + Math.cos(t * TAU) * 15, h + Math.sin(t * TAU) * 19], 20), 1.5); ln(curve((t) => [x + (58 - x) * t + Math.sin(t * 5) * 3, h - 20 - t * (h - 40)], 10), 1); } rect(44, 0, 28, 22, WHITE, 1.6); ln([[58, 22], [58, 0]], 1); ln([[44, 12], [72, 12]], 1);
    },
    // a rooftop in the city: lit windows, a water tower, a string of bulbs
    rooftop() {
      const hs = [[-6, 48, 206, BLUE], [42, 40, 152, GREY], [82, 46, 236, WHITE], [128, 34, 172, BLUE], [162, 44, 138, GREY], [206, 36, 214, GREY], [242, 50, 168, WHITE], [292, 34, 252, BLUE], [326, 44, 186, GREY]];
      for (const [x, w, tall, c] of hs) { rect(x, 30, w, tall, c, 1.6); for (let j = 0; 52 + j * 24 < tall + 18; j++) for (let i = 0; i < Math.floor(w / 13); i++) { const lit = (x * 3 + j * 7 + i * 5) % 4 === 1, a = x + 5 + i * 13, b = 44 + j * 24; if (lit) fill([[a, b], [a + 6, b], [a + 6, b + 10], [a, b + 10]], 'rgba(255,194,74,0.55)'); ln(shut([[a, b], [a + 6, b], [a + 6, b + 10], [a, b + 10]]), 0.7); } }
      ln([[309, 282], [309, 322]], 1.5); ln([[303, 304], [315, 304]], 1); shape([[92, 290], [92, 316], [118, 316], [118, 290]], SAND, 1.6); shape([[89, 316], [105, 330], [121, 316]], SAND, 1.6); for (const a of [95, 115]) ln([[a, 290], [a, 266]], 1.5); ln([[95, 268], [115, 288]], 0.9);
      fill([[-4, 0], [364, 0], [364, 34], [-4, 34]], 'rgba(244,241,230,0.95)'); rect(-6, 28, 372, 9, SAND, 1.8); for (let j = 0; j < 2; j++) { ln([[-4, 14 + j * 14], [364, 14 + j * 14]], 0.8); for (let i = 0; i < 12; i++) ln([[i * 32 + j * 16, j * 14], [i * 32 + j * 16, 14 + j * 14]], 0.8); }
      for (const a of [12, 348]) ln([[a, 36], [a, 140]], 2.2); const p = (t) => [12 + t * 336, 138 - Math.sin(t * Math.PI) * 34]; ln(curve(p, 24), 1.2); for (let i = 1; i < 12; i++) { const [a, h] = p(i / 12); ln([[a, h], [a, h - 5]], 1); ring(a, h - 9, 4, 1.1, 'rgba(255,194,74,0.6)'); }
    },
    // earned: the Moon (finish any song on Expert)
    moon() {
      fill([[-4, 0], [364, 0], [364, F], [-4, F]], 'rgba(60,68,120,0.14)'); for (let i = 0; i < 34; i++) { const a = ((i * 0.75488 + 0.2) % 1) * 352 + 4, h = 150 + ((i * 0.5698 + 0.1) % 1) * Math.max(60, F - 160), z = 1.6 + (i % 3) * 1.1; ln([[a - z, h], [a + z, h]], 0.9); ln([[a, h - z], [a, h + z]], 0.9); }
      const ridge = curve((t) => [-6 + t * 372, 74 + Math.sin(t * 6.5 + 1) * 22 + Math.sin(t * 17) * 4], 40); fill([...ridge, [372, 0], [-6, 0]], 'rgba(240,238,228,0.95)'); ln(ridge, 1.8);
      for (const [x, h, w, d] of [[70, 34, 46, 9], [300, 24, 40, 8], [196, 52, 30, 6], [26, 12, 26, 5], [250, 8, 22, 4]]) { const c = curve((t) => [x + Math.cos(t * TAU) * w / 2, h + Math.sin(t * TAU) * d], 20); fill(c, GREY); ln(c, 1.4); ln(curve((t) => [x - w / 2 + 4 + t * (w - 8), h + d * 0.4 + Math.sin(t * Math.PI) * d * 0.4], 8), 0.8); }
      const ex = 292, ey = Math.min(F - 120, 330); ring(ex, ey, 36, 2, 'rgba(111,163,218,0.42)'); shape([[ex - 27, ey + 14], [ex - 10, ey + 24], [ex + 6, ey + 16], [ex - 2, ey + 3], [ex - 16, ey - 2]], 'rgba(127,170,110,0.5)', 1); shape([[ex + 8, ey - 8], [ex + 24, ey - 3], [ex + 26, ey - 16], [ex + 12, ey - 25]], 'rgba(127,170,110,0.5)', 1);
      ln([[328, 78], [328, 156]], 2); shape([[328, 156], [358, 152], [358, 130], [328, 134]], RED, 1.5); ln([[328, 145], [358, 141]], 0.9);
      shape([[34, 112], [42, 138], [74, 138], [82, 112]], WHITE, 1.8); rect(40, 92, 36, 20, GOLD, 1.6); ring(58, 125, 7, 1.4, BLUE); for (const [a, b] of [[40, 22], [76, 94]]) { ln([[a, 98], [b, 72]], 1.9); ln([[b - 6, 71], [b + 6, 71]], 2); } ln([[58, 138], [58, 154]], 1.2); ring(58, 157, 3, 1.1, RED);
    },
    // earned: the stadium (100 in a row): floodlights, a packed house and a big screen
    stadium() {
      const top = Math.min(F - 70, 340); for (let j = 0; j < 5; j++) { const h = 40 + j * 30, sag = 16; ln(curve((t) => [-4 + t * 368, h + Math.pow(t * 2 - 1, 2) * sag], 24), 1.1); for (let i = 0; i < 21; i++) { const t = (i + 0.5 + (j % 2) * 0.5) / 21.5, a = -4 + t * 368, b = h + Math.pow(t * 2 - 1, 2) * sag + 6, k = (i * 7 + j * 5) % 6; ln(curve((q) => [a + Math.cos(q * TAU) * 4.6, b + 6 + Math.sin(q * TAU) * 4.8], 9), 0.8); if (!k) ln([[a - 4, b], [a - 8, b + 15]], 0.9); if (k < 2) ln([[a + 4, b], [a + 8, b + 15]], 0.9); } }
      fill([[-4, 0], [364, 0], [364, 38], [-4, 38]], 'rgba(169,174,134,0.32)'); ln([[-4, 38], [364, 38]], 2); for (let i = 0; i < 9; i++) ln([[i * 46 - 4, 38], [i * 46 - 4, 24]], 1.3); ln([[-4, 24], [364, 24]], 1.1);
      rect(104, 222, 152, 74, WHITE, 2.2); rect(110, 228, 140, 62, BLUE, 1); text('ENCORE!', 180, 259, 26); for (const a of [124, 236]) ln([[a, 222], [a, 190]], 2);
      for (const [x, f] of [[34, 1], [326, -1]]) { ln([[x - 5, 176], [x - 3, top]], 1.8); ln([[x + 5, 176], [x + 3, top]], 1.8); for (let h = 184; h < top - 12; h += 24) { ln([[x - 5, h], [x + 4, h + 22]], 0.9); } rect(x - 24, top, 48, 34, WHITE, 1.8); for (let i = 0; i < 6; i++) ring(x - 15 + (i % 3) * 15, top + 9 + Math.floor(i / 3) * 16, 5.4, 1.1, 'rgba(255,194,74,0.6)'); fill([[x + f * 24, top + 30], [x + f * 24, top + 2], [x + f * 118, 60], [x + f * 168, 130]], 'rgba(255,194,74,0.10)'); }
    }
  };

  // ---- the sky, one rolled for every play ----
  // OUT: the scene is outdoors. 'tent': only the sky above the roof shows. Indoors the same roll turns the lights instead.
  const OUT = { teambuilding: 1, herrclausewitz: 1, instruments: 1, knowyourwindow: 1, fivecore: 1, beach: 1, rooftop: 1, stadium: 1, sevensteps: 'tent' };
  const all = (col) => fill([[-4, -150], [364, -150], [364, F + 4], [-4, F + 4]], col);
  const cloud = (x, h, w) => { const c = curve((t) => [x + t * w, h + Math.abs(Math.sin(t * Math.PI * 3)) * w * 0.15 + Math.sin(t * Math.PI) * w * 0.12], 24); fill(c, 'rgba(120,124,150,0.16)'); ln(c, 1.4); ln([[x, h], [x + w, h]], 1.3); };
  const SKIES = {
    clear() {},
    sunset() { [['255,143,122', 0.1], ['255,170,110', 0.13], ['255,194,74', 0.15], ['255,143,122', 0.16]].forEach(([c, a], i, l) => { const n = F / l.length, edge = (q) => curve((t) => [-4 + t * 368, q + Math.sin(t * 7 + i) * 5], 16); fill([...edge(F - i * n + 4), ...edge(F - (i + 1) * n).reverse()], `rgba(${c},${a})`); }); const h = Math.min(250, F - 150); ring(300, h, 34, 1.6, 'rgba(255,143,122,0.34)'); for (const q of [-8, -18]) ln([[262, h + q], [338, h + q]], 1); },
    night() { all('rgba(60,68,130,0.17)'); for (let i = 0; i < 26; i++) { const a = ((i * 0.75488 + 0.1) % 1) * 350 + 5, h = F - 10 - ((i * 0.5698 + 0.3) % 1) * Math.max(90, F * 0.48), z = 1.5 + (i % 3); ln([[a - z, h], [a + z, h]], 0.9); ln([[a, h - z], [a, h + z]], 0.9); } const x = 78, h = F - 62; fill([...curve((t) => [x + Math.cos(1 + t * 4.3) * 22, h + Math.sin(1 + t * 4.3) * 22], 18), ...curve((t) => [x + 10 + Math.cos(4.9 - t * 3.5) * 17, h + 3 + Math.sin(4.9 - t * 3.5) * 17], 14)], 'rgba(255,230,160,0.8)'); ln([...curve((t) => [x + Math.cos(1 + t * 4.3) * 22, h + Math.sin(1 + t * 4.3) * 22], 18), ...curve((t) => [x + 10 + Math.cos(4.9 - t * 3.5) * 17, h + 3 + Math.sin(4.9 - t * 3.5) * 17], 14)], 1.5); },
    rain() { all('rgba(90,110,150,0.10)'); cloud(-10, F - 66, 130); cloud(116, F - 48, 110); cloud(232, F - 72, 138); for (let i = 0; i < 46; i++) { const a = ((i * 0.75488 + 0.4) % 1) * 372, h = ((i * 0.5698) % 1) * Math.max(60, F - 100) + 14; ln([[a, h + 13], [a - 4, h]], 1); } },
    snow() { all('rgba(111,163,218,0.10)'); for (let i = 0; i < 40; i++) { const a = ((i * 0.75488 + 0.6) % 1) * 360, h = ((i * 0.5698 + 0.5) % 1) * F, z = 2 + (i % 3); for (let q = 0; q < 3; q++) ln([[a - Math.cos(q * 1.05) * z, h - Math.sin(q * 1.05) * z], [a + Math.cos(q * 1.05) * z, h + Math.sin(q * 1.05) * z]], 0.9); } },
    fair() { const h = F - 78; ring(52, h, 19, 1.6, 'rgba(255,194,74,0.45)'); for (let i = 0; i < 10; i++) { const a = i * TAU / 10; ln([[52 + Math.cos(a) * 25, h + Math.sin(a) * 25], [52 + Math.cos(a) * 33, h + Math.sin(a) * 33]], 1.4); }
      const x = 306, b = F - 92; fill(curve((t) => [x + Math.cos(t * TAU) * 24, b + Math.sin(t * TAU) * 27], 22), RED); ln(curve((t) => [x + Math.cos(t * TAU) * 24, b + Math.sin(t * TAU) * 27], 22), 1.6); for (const q of [-9, 9]) ln(curve((t) => [x + q * 1.3 * Math.sin(t * Math.PI), b + 27 - t * 54], 10), 1); ln([[x - 14, b - 22], [x - 6, b - 44]], 1); ln([[x + 14, b - 22], [x + 6, b - 44]], 1); rect(x - 7, b - 55, 14, 11, SAND, 1.4);
      for (const [a, q] of [[150, F - 60], [176, F - 74], [132, F - 82]]) ln([[a - 9, q + 5], [a - 4, q + 7], [a, q], [a + 4, q + 7], [a + 9, q + 5]], 1.3); }
  };
  // indoors: the roll colors the spotlights instead of the sky
  const LAMPS = { clear: null, sunset: ['255,143,122', '255,194,74'], night: ['108,120,219', '207,134,192'], rain: ['111,163,218', '95,200,184'], snow: ['111,163,218', '207,134,192'], fair: ['255,194,74', '95,200,184'] };
  const lamps = (c) => [[30, 120, 0], [330, 240, 1], [110, 250, 1], [250, 110, 0]].forEach(([a, b, i]) => fill([[a - 8, F], [a + 8, F], [b + 46, 0], [b - 46, 0]], `rgba(${c[i]},0.13)`));
  // ctx is already scaled to map units. id: a lesson or a shop backdrop. sky: one of SKIES (left out: clear)
  function draw(ctx, id, V, sky) {
    if (!SCENES[id]) id = 'medley'; if (!SKIES[sky]) sky = 'clear';
    g = ctx; let seed = 5; rnd = (a) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2 * a; }; F = V - 150;
    g.save(); g.beginPath(); g.rect(0, 0, 360, V); g.clip(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK;
    if (OUT[id] === 'tent') { const top = F - 74, eave = Math.min(top - 120, 330); g.save(); g.beginPath(); [[-10, F + 10], [370, F + 10], [370, eave], [180, top], [-10, eave]].forEach(([a, h], i) => (i ? g.lineTo(a, at(h)) : g.moveTo(a, at(h)))); g.closePath(); g.clip(); SKIES[sky](); g.restore(); } else if (OUT[id]) SKIES[sky](); else if (id !== 'moon' && LAMPS[sky]) lamps(LAMPS[sky]);
    SCENES[id](); ln([[-4, 0], [364, 0]], 1.6);
    if (sky === 'snow' && OUT[id] && id !== 'sevensteps') { const p = curve((t) => [-4 + t * 368, 5 + Math.sin(t * 13) * 3], 30); fill([...p, [364, -150], [-4, -150]], 'rgba(255,255,255,0.9)'); ln(p, 1.2); }
    g.restore();
  }
  window.ForestScenes = { draw, SCENES, SKIES: Object.keys(SKIES) };
})();
