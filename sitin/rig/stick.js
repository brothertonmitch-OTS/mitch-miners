// Sit-In: the stick-figure art kit. Every enemy, boss and part is drawn here with code, in navy ink on paper.
// rig/themes/sitin.js holds the names and text; this file plugs a draw() into each of them.
// Figures face RIGHT and are centred on 0,0. Parts point along +x from their branch.
(function () {
  'use strict';
  var INK = '#23264D';
  var PAPER = '#FBFAF4';
  var TAU = Math.PI * 2;
  var HIVIS = '#F2D94E';
  var RED = '#D9483B';
  var LEAF = '#CFE3B4';
  var LEAFD = '#9CC27A';
  var WOOD = '#D9B98C';
  var GOLD = '#E9B634';

  // ---- hand-drawn line helpers ------------------------------------------------------------------------
  // "boil": every line wobbles a little, re-drawn 8 times a second, like a flip-book
  var boilF = 0;
  function setBoil(t) { boilF = Math.floor(t * 8); }
  function jit(a, b) { var s = Math.sin(a * 12.9898 + b * 78.233 + boilF * 37.719) * 43758.5453; return (s - Math.floor(s)) - 0.5; }
  function pen(ctx, w, col) { ctx.strokeStyle = col || INK; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
  // a slightly bowed, wobbling line
  function ln(ctx, x1, y1, x2, y2, wob) {
    var w = wob === undefined ? 1 : wob;
    var mx = (x1 + x2) / 2 + jit(x1, y2) * 2.2 * w;
    var my = (y1 + y2) / 2 + jit(y1, x2) * 2.2 * w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
  }
  // a two-segment limb through a bent joint; returns the end point
  function limb(ctx, x, y, a1, l1, a2, l2) {
    var kx = x + Math.cos(a1) * l1, ky = y + Math.sin(a1) * l1;
    var ex = kx + Math.cos(a2) * l2, ey = ky + Math.sin(a2) * l2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(kx + jit(x, ky) * 1.5, ky + jit(kx, y) * 1.5, kx, ky); ctx.lineTo(ex, ey); ctx.stroke();
    return { x: ex, y: ey, kx: kx, ky: ky };
  }
  function circ(ctx, x, y, r, fill) {
    ctx.beginPath();
    for (var k = 0; k <= 14; k++) { var a = (k / 14) * TAU; var rr = r * (1 + jit(k, r) * 0.05); ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.stroke();
  }
  function oval(ctx, x, y, rx, ry, rot, fill) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.stroke();
  }
  function box(ctx, x, y, w, h, fill) {
    ctx.beginPath(); ctx.moveTo(x + jit(x, y), y); ctx.lineTo(x + w, y + jit(w, y)); ctx.lineTo(x + w + jit(h, x), y + h); ctx.lineTo(x, y + h + jit(y, h)); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.stroke();
  }
  function dot(ctx, x, y, r, col) { ctx.fillStyle = col || INK; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function txt(ctx, s, x, y, px, col, rot) {
    ctx.save(); ctx.translate(x, y);
    var m = ctx.getTransform(); if (m.a * m.d - m.b * m.c < 0) ctx.scale(-1, 1); // never draw words mirrored when someone faces left
    if (rot) ctx.rotate(rot);
    ctx.font = '600 ' + px + "px 'Shantell Sans', 'Comic Sans MS', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = col || INK; ctx.fillText(s, 0, 0); ctx.restore();
  }

  // ---- faces ----------------------------------------------------------------------------------------------
  // a face drawn three-quarter on, looking right. mood: smile, grin, o, flat, frown, worried, angry, sad, dead, shock, smug, sleepy
  function face(ctx, x, y, r, mood, t, seed) {
    var blink = ((t + (seed || 0) * 0.37) % 3.3) < 0.12;
    var ex1 = x + r * 0.05, ex2 = x + r * 0.5, ey = y - r * 0.15;
    var er = Math.max(1, r * 0.11);
    ctx.save(); pen(ctx, Math.max(1.2, r * 0.12));
    if (mood === 'dead') {
      [ex1, ex2].forEach(function (ex) { ln(ctx, ex - er * 1.4, ey - er * 1.4, ex + er * 1.4, ey + er * 1.4, 0.2); ln(ctx, ex - er * 1.4, ey + er * 1.4, ex + er * 1.4, ey - er * 1.4, 0.2); });
      ctx.beginPath(); ctx.moveTo(x + r * 0.05, y + r * 0.42); ctx.lineTo(x + r * 0.5, y + r * 0.42); ctx.stroke();
      ctx.restore(); return;
    }
    if (mood === 'sleepy' || blink) {
      [ex1, ex2].forEach(function (ex) { ctx.beginPath(); ctx.moveTo(ex - er * 1.3, ey); ctx.lineTo(ex + er * 1.3, ey); ctx.stroke(); });
    } else if (mood === 'shock') {
      [ex1, ex2].forEach(function (ex) { ctx.beginPath(); ctx.arc(ex, ey, er * 1.6, 0, TAU); ctx.stroke(); dot(ctx, ex + er * 0.3, ey, er * 0.7); });
    } else {
      dot(ctx, ex1, ey, er); dot(ctx, ex2, ey, er);
    }
    if (mood === 'angry') { ln(ctx, ex1 - er * 2, ey - er * 3.4, ex1 + er * 1.5, ey - er * 2, 0.2); ln(ctx, ex2 - er * 1.5, ey - er * 2, ex2 + er * 2, ey - er * 3.4, 0.2); }
    if (mood === 'worried' || mood === 'sad') { ln(ctx, ex1 - er * 2, ey - er * 2.2, ex1 + er * 1.5, ey - er * 3.4, 0.2); ln(ctx, ex2 - er * 1.5, ey - er * 3.4, ex2 + er * 2, ey - er * 2.2, 0.2); }
    var mx = x + r * 0.3, my = y + r * 0.38, mw = r * 0.28;
    ctx.beginPath();
    if (mood === 'smile' || mood === 'smug') ctx.arc(mx, my - mw * 0.6, mw, 0.35, Math.PI - 0.35);
    else if (mood === 'grin') { ctx.moveTo(mx - mw, my - mw * 0.2); ctx.quadraticCurveTo(mx, my + mw * 1.3, mx + mw, my - mw * 0.2); ctx.closePath(); ctx.fillStyle = INK; ctx.fill(); }
    else if (mood === 'o' || mood === 'shock') ctx.ellipse(mx, my, mw * 0.45, mw * 0.6, 0, 0, TAU);
    else if (mood === 'frown' || mood === 'sad' || mood === 'angry') ctx.arc(mx, my + mw * 0.7, mw, Math.PI + 0.45, TAU - 0.45);
    else if (mood === 'worried') { ctx.moveTo(mx - mw, my + 1); ctx.quadraticCurveTo(mx - mw / 2, my - 2, mx, my + 1); ctx.quadraticCurveTo(mx + mw / 2, my + 3, mx + mw, my); }
    else { ctx.moveTo(mx - mw * 0.8, my); ctx.lineTo(mx + mw * 0.8, my); }
    ctx.stroke();
    if (mood === 'smug') { ln(ctx, ex1 - er * 1.6, ey - er * 2.2, ex1 + er * 1.6, ey - er * 2.2, 0.1); }
    if (mood === 'sad') dot(ctx, ex2 + er, ey + er * 3, er * 0.8, '#7FB2E5');
    ctx.restore();
  }

  // ---- the stick figure -----------------------------------------------------------------------------------
  // o: { u: unit (figure is ~48u tall, feet at y = +22u), walk: phase, amp: 0..1, lean, bean: body width (0 = stick),
  //      armL / armR: [shoulderAngle, elbowAngle] (0 = right, PI/2 = down), mood, t, seed, headR, body fill, tie, vest }
  // returns { hand: front hand, hand2: back hand, head: {x,y,r} }
  function figure(ctx, o) {
    var u = o.u;
    var t = o.t || 0;
    var ph = o.walk || 0;
    var amp = o.amp === undefined ? 1 : o.amp;
    var bob = -Math.abs(Math.sin(ph)) * 1.6 * u * amp;
    var lean = o.lean || 0;
    var hr = (o.headR || 8) * u;
    var hip = { x: lean * 2 * u, y: 8 * u + bob };
    var neck = { x: lean * 6 * u, y: -5 * u + bob };
    var head = { x: lean * 8 * u, y: -5 * u - hr + bob + 1.5 * u, r: hr };
    ctx.save();
    pen(ctx, Math.max(1.8, 2.3 * u));
    // legs
    var legL = 8 * u, sw = Math.sin(ph) * 0.55 * amp;
    var legs = o.sit ? [[0.3, 1.5], [0.15, 1.45]] : [[Math.PI / 2 + sw, Math.PI / 2 + sw - Math.max(0, Math.sin(ph)) * 0.6 * amp], [Math.PI / 2 - sw, Math.PI / 2 - sw - Math.max(0, -Math.sin(ph)) * 0.6 * amp]];
    if (o.legs) legs = o.legs;
    legs.forEach(function (lg, i) {
      var f = limb(ctx, hip.x + (i ? -1 : 1) * (o.bean ? o.bean * 0.35 : 0) * u, hip.y, lg[0], legL, lg[1], legL * 0.95);
      oval(ctx, f.x + 1.6 * u, f.y, 2.4 * u, 1.3 * u, 0, PAPER);
    });
    // back arm (drawn under the body)
    var aL = o.armL || [Math.PI / 2 + 0.5 + Math.sin(ph) * 0.4 * amp, Math.PI / 2 + 0.2];
    var aR = o.armR || [Math.PI / 2 - 0.5 - Math.sin(ph) * 0.4 * amp, Math.PI / 2 - 0.2];
    var sh = { x: neck.x * 0.8 + lean * u, y: neck.y + 3 * u };
    var hand2 = limb(ctx, sh.x - (o.bean ? o.bean * 0.3 * u : 0), sh.y, aL[0], 7 * u, aL[1], 7 * u);
    // body
    if (o.bean) {
      var bw = o.bean * u;
      ctx.beginPath();
      ctx.moveTo(neck.x - bw * 0.35, neck.y + 1 * u);
      ctx.bezierCurveTo(neck.x - bw * 0.7, neck.y + 6 * u, hip.x - bw * 0.85, hip.y + 2 * u, hip.x - bw * 0.2, hip.y + 2.5 * u);
      ctx.lineTo(hip.x + bw * 0.25, hip.y + 2.5 * u);
      ctx.bezierCurveTo(hip.x + bw * 0.85, hip.y + 2 * u, neck.x + bw * 0.7, neck.y + 6 * u, neck.x + bw * 0.35, neck.y + 1 * u);
      ctx.closePath();
      ctx.fillStyle = o.body || PAPER; ctx.fill(); ctx.stroke();
    } else {
      ln(ctx, neck.x, neck.y, hip.x, hip.y, 0.6);
      if (o.body) { ctx.save(); pen(ctx, 4.5 * u, o.body); ctx.globalAlpha = 0.85; ln(ctx, neck.x, neck.y + 2 * u, hip.x, hip.y - 1 * u, 0.3); ctx.restore(); }
    }
    if (o.vest) { // hi-vis vest stripes
      ctx.save(); pen(ctx, 3 * u, HIVIS); ln(ctx, neck.x - 1.5 * u, neck.y + 2 * u, hip.x - 1.5 * u, hip.y - 1 * u, 0.2); pen(ctx, 1 * u, INK); ln(ctx, neck.x - 3 * u, neck.y + 5 * u, neck.x + 3 * u, neck.y + 5 * u, 0.1); ctx.restore();
    }
    if (o.tie) { ctx.save(); ctx.fillStyle = o.tie; ctx.beginPath(); ctx.moveTo(neck.x + 1.2 * u, neck.y + 0.5 * u); ctx.lineTo(neck.x + 2.6 * u, neck.y + 6 * u); ctx.lineTo(neck.x + 1.2 * u, neck.y + 8 * u); ctx.lineTo(neck.x - 0.2 * u, neck.y + 6 * u); ctx.closePath(); ctx.fill(); pen(ctx, 0.9 * u); ctx.stroke(); ctx.restore(); }
    if (o.lanyard) { ctx.save(); pen(ctx, 0.9 * u, o.lanyard); ctx.beginPath(); ctx.moveTo(neck.x - 1.5 * u, neck.y); ctx.lineTo(neck.x + 1 * u, neck.y + 6 * u); ctx.lineTo(neck.x + 2.5 * u, neck.y); ctx.stroke(); pen(ctx, 0.9 * u); box(ctx, neck.x - 0.3 * u, neck.y + 5.5 * u, 3 * u, 3.5 * u, '#FFFFFF'); ctx.restore(); }
    // head
    pen(ctx, Math.max(1.8, 2.3 * u));
    circ(ctx, head.x, head.y, hr, o.flash ? '#FFE3DE' : PAPER);
    if (o.hair) o.hair(ctx, head, u);
    face(ctx, head.x + hr * 0.05, head.y, hr, o.mood || 'flat', t, o.seed);
    if (o.hat) o.hat(ctx, head, u);
    // front arm
    pen(ctx, Math.max(1.8, 2.3 * u));
    var hand = limb(ctx, sh.x + (o.bean ? o.bean * 0.3 * u : 0), sh.y, aR[0], 7 * u, aR[1], 7 * u);
    ctx.restore();
    return { hand: hand, hand2: hand2, head: head, neck: neck, hip: hip, bob: bob };
  }

  // hats and hair
  function hardHat(col) { return function (ctx, h, u) { ctx.save(); pen(ctx, 1.4 * u); ctx.beginPath(); ctx.arc(h.x, h.y - h.r * 0.25, h.r * 0.95, Math.PI, 0); ctx.closePath(); ctx.fillStyle = col || HIVIS; ctx.fill(); ctx.stroke(); ln(ctx, h.x - h.r * 1.15, h.y - h.r * 0.25, h.x + h.r * 1.25, h.y - h.r * 0.25, 0.2); ctx.restore(); }; }
  function cap(col) { return function (ctx, h, u) { ctx.save(); pen(ctx, 1.3 * u); ctx.beginPath(); ctx.arc(h.x, h.y - h.r * 0.3, h.r * 0.9, Math.PI, 0); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.stroke(); ln(ctx, h.x + h.r * 0.6, h.y - h.r * 0.3, h.x + h.r * 1.5, h.y - h.r * 0.15, 0.2); ctx.restore(); }; }
  function beanie(col) { return function (ctx, h, u) { ctx.save(); pen(ctx, 1.3 * u); ctx.beginPath(); ctx.arc(h.x, h.y - h.r * 0.2, h.r * 0.98, Math.PI + 0.1, -0.1); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.stroke(); circ(ctx, h.x, h.y - h.r * 1.2, h.r * 0.22, col); ctx.restore(); }; }
  function beard(ctx, h, u) { ctx.save(); pen(ctx, 1.1 * u); ctx.fillStyle = '#8A5A3B'; ctx.beginPath(); ctx.moveTo(h.x - h.r * 0.5, h.y + h.r * 0.1); ctx.quadraticCurveTo(h.x + h.r * 0.1, h.y + h.r * 1.9, h.x + h.r * 0.95, h.y + h.r * 0.15); ctx.quadraticCurveTo(h.x + h.r * 0.3, h.y + h.r * 0.75, h.x - h.r * 0.5, h.y + h.r * 0.1); ctx.fill(); ctx.stroke(); ctx.restore(); }
  function tuft(ctx, h, u) { ctx.save(); pen(ctx, 1.2 * u); for (var k = -1; k <= 1; k++) ln(ctx, h.x + k * h.r * 0.3, h.y - h.r * 0.95, h.x + k * h.r * 0.45 + h.r * 0.15, h.y - h.r * 1.4, 0.5); ctx.restore(); }
  function bun(ctx, h, u) { ctx.save(); pen(ctx, 1.3 * u); circ(ctx, h.x - h.r * 0.6, h.y - h.r * 0.85, h.r * 0.4, '#7A5236'); ctx.restore(); }
  function sideParting(ctx, h, u) { ctx.save(); pen(ctx, 1.2 * u); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, Math.PI * 1.05, Math.PI * 1.85); ctx.quadraticCurveTo(h.x, h.y - h.r * 0.6, h.x - h.r * 0.95, h.y - h.r * 0.1); ctx.fill(); ctx.restore(); }
  function shades(ctx, h, u) { ctx.save(); ctx.fillStyle = INK; ctx.fillRect(h.x - h.r * 0.1, h.y - h.r * 0.32, h.r * 0.95, h.r * 0.3); ctx.restore(); }

  // ---- props ----------------------------------------------------------------------------------------------
  function handSaw(ctx, x, y, a, u) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); pen(ctx, 1.2 * u);
    box(ctx, -2 * u, -2 * u, 4 * u, 4 * u, WOOD);
    ctx.beginPath(); ctx.moveTo(2 * u, -2 * u); ctx.lineTo(15 * u, -1 * u); ctx.lineTo(15 * u, 1.5 * u);
    for (var k = 15; k > 2; k -= 2) ctx.lineTo(k * u - u, 2.6 * u), ctx.lineTo(k * u - 2 * u, 1.6 * u);
    ctx.closePath(); ctx.fillStyle = '#DDE3EA'; ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function axe(ctx, x, y, a, u) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); pen(ctx, 1.4 * u);
    ln(ctx, -3 * u, 0, 18 * u, 0, 0.3);
    ctx.beginPath(); ctx.moveTo(14 * u, -1 * u); ctx.lineTo(19 * u, -6 * u); ctx.quadraticCurveTo(22 * u, 0, 19 * u, 5 * u); ctx.lineTo(14 * u, 1 * u); ctx.closePath(); ctx.fillStyle = '#C9D2DC'; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function phone(ctx, x, y, u) { ctx.save(); pen(ctx, 1 * u); box(ctx, x - 1.5 * u, y - 3 * u, 3 * u, 6 * u, '#3A3F6B'); ctx.restore(); }
  function clipboard(ctx, x, y, u, rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); pen(ctx, 1 * u); box(ctx, -4 * u, -5 * u, 8 * u, 10 * u, WOOD); box(ctx, -3 * u, -3.5 * u, 6 * u, 7.5 * u, '#FFFFFF'); for (var k = 0; k < 3; k++) ln(ctx, -2 * u, (-2 + k * 2) * u, 2 * u, (-2 + k * 2) * u, 0.1); ctx.restore(); }
  function acorn(ctx, x, y, s, rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); pen(ctx, Math.max(0.8, s * 0.25)); oval(ctx, 0, s * 0.25, s * 0.55, s * 0.7, 0, '#C98B4E'); ctx.beginPath(); ctx.ellipse(0, -s * 0.25, s * 0.7, s * 0.38, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#8A5A3B'; ctx.fill(); ctx.stroke(); ln(ctx, 0, -s * 0.6, s * 0.2, -s * 0.9, 0.1); ctx.restore(); }
  function squirrel(ctx, x, y, s, t, pose, col) { // a small sitting squirrel, facing right. pose: 0 = sit, 1 = leap
    ctx.save(); ctx.translate(x, y); pen(ctx, Math.max(1, s * 0.09));
    var c = col || '#B97A4A';
    var tw = Math.sin(t * 6) * 0.15;
    ctx.save(); ctx.rotate(tw); ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.3); ctx.bezierCurveTo(-s * 1.4, s * 0.2, -s * 1.3, -s * 1.3, -s * 0.5, -s * 1.1); ctx.bezierCurveTo(-s * 0.9, -s * 0.6, -s * 0.8, 0, -s * 0.1, s * 0.05); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.stroke(); ctx.restore();
    if (pose) ctx.rotate(-0.35);
    oval(ctx, 0, s * 0.1, s * 0.42, s * 0.5, 0.2, c);
    circ(ctx, s * 0.32, -s * 0.45, s * 0.3, c);
    ctx.beginPath(); ctx.moveTo(s * 0.2, -s * 0.7); ctx.lineTo(s * 0.25, -s * 0.95); ctx.lineTo(s * 0.38, -s * 0.72); ctx.fillStyle = c; ctx.fill(); ctx.stroke();
    dot(ctx, s * 0.42, -s * 0.5, s * 0.06);
    dot(ctx, s * 0.62, -s * 0.42, s * 0.05);
    ln(ctx, s * 0.25, s * 0.0, s * 0.55, pose ? -s * 0.2 : s * 0.1, 0.1);
    ctx.restore();
  }
  function wheel(ctx, x, y, r, rot) { ctx.save(); circ(ctx, x, y, r, '#5A5F7E'); circ(ctx, x, y, r * 0.4, PAPER); ln(ctx, x + Math.cos(rot) * r * 0.4, y + Math.sin(rot) * r * 0.4, x - Math.cos(rot) * r * 0.4, y - Math.sin(rot) * r * 0.4, 0); ctx.restore(); }
  function puff(ctx, x, y, r, a) { ctx.save(); ctx.globalAlpha = a === undefined ? 0.8 : a; pen(ctx, 1.2); for (var k = 0; k < 3; k++) circ(ctx, x + (k - 1) * r * 0.7, y + (k % 2 ? -r * 0.3 : 0), r * (0.6 + (k % 2) * 0.2), PAPER); ctx.restore(); }
  function speedLines(ctx, x, y, n, len, u) { ctx.save(); pen(ctx, 1 * u); ctx.globalAlpha = 0.6; for (var k = 0; k < n; k++) { var yy = y + (k - (n - 1) / 2) * 5 * u; ln(ctx, x - len * u - jit(k, 1) * 6 * u, yy, x - 2 * u, yy, 0.2); } ctx.restore(); }

  // walking helpers from the game's enemy object
  function W(e, info) { return (e.bob || 0) * 1.6 + (e.id || 0); }
  function moving(e) { return !e.latched && e.state !== 'stun' && !(e.d && e.d.stop && e.stopped); }
  function moodOf(e, base) { if (e.state === 'stun') return 'dead'; if (e.flash > 0) return 'shock'; if (e.hp < e.maxHp * 0.35) return 'worried'; return base; }
  function atkPhase(e) { var a = e.atkT === undefined ? 9 : e.atkT; return a < 0.45 ? 1 - a / 0.45 : 0; } // 0..1 wind-up before a shot

  // ---- enemies ---------------------------------------------------------------------------------------------
  var E = {};
  E.scrap_mite = function (ctx, e, i) { // Intern with a hand saw
    var u = i.size / 50; var ph = W(e); var lat = e.latched;
    var saw = lat ? Math.sin(i.t * 18 + e.id) * 0.5 : 0;
    var f = figure(ctx, { u: u, walk: ph * 1.6, amp: lat ? 0 : 1, lean: lat ? 0.5 : 0.25, mood: moodOf(e, lat ? 'angry' : 'worried'), t: i.t, seed: e.id, lanyard: '#4A7BD1', flash: i.flash, hair: tuft,
      armR: [lat ? -0.2 + saw : 0.2, lat ? 0.1 + saw : -0.1], legs: lat ? [[1.9, 1.3], [1.2, 1.7]] : null });
    handSaw(ctx, f.hand.x, f.hand.y, lat ? saw * 0.5 : -0.2, u);
  };
  E.mini_cinder = function (ctx, e, i) { // a loose shopping trolley, rolling on its own
    var u = i.size / 46; var r = (e.bob || 0) * 4;
    ctx.save(); pen(ctx, 1.5 * u); ctx.rotate(Math.sin(i.t * 9 + e.id) * 0.05);
    ctx.beginPath(); ctx.moveTo(-14 * u, -10 * u); ctx.lineTo(12 * u, -10 * u); ctx.lineTo(9 * u, 4 * u); ctx.lineTo(-11 * u, 4 * u); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill(); ctx.stroke();
    for (var k = -10; k <= 8; k += 4.5) ln(ctx, k * u, -10 * u, (k - 0.6) * u, 4 * u, 0.1);
    ln(ctx, -14 * u, -10 * u, -19 * u, -16 * u, 0.2); ln(ctx, -21 * u, -16 * u, -17 * u, -16 * u, 0);
    ln(ctx, -10 * u, 4 * u, -10 * u, 10 * u, 0.1); ln(ctx, 8 * u, 4 * u, 8 * u, 10 * u, 0.1);
    wheel(ctx, -10 * u, 12 * u, 2.6 * u, r); wheel(ctx, 8 * u, 12 * u, 2.6 * u, r);
    speedLines(ctx, -22 * u, -3 * u, 3, 8, u);
    ctx.restore();
  };
  E.geode_brute = function (ctx, e, i) { // Doug, a large lumberjack
    var u = i.size / 52; var lat = e.latched; var ph = W(e);
    var chop = lat ? Math.sin(i.t * 7 + e.id) : 0;
    var f = figure(ctx, { u: u, walk: ph * 1.2, amp: lat ? 0 : 0.8, bean: 13, body: '#D9534A', mood: moodOf(e, lat ? 'angry' : 'flat'), t: i.t, seed: e.id, flash: i.flash, hat: beanie('#C0392B'), hair: beard,
      armR: lat ? [-1.2 + chop * 1.1, -1.0 + chop * 1.4] : [-0.9, -1.6], headR: 7.5 });
    axe(ctx, f.hand.x, f.hand.y, lat ? -1.2 + chop * 1.6 : -2.7, u);
    // plaid lines on the shirt
    ctx.save(); pen(ctx, 0.8 * u, '#7E2A22'); ln(ctx, -6 * u, f.neck.y + 6 * u, 6 * u, f.neck.y + 6 * u, 0.2); ln(ctx, -7 * u, f.neck.y + 10 * u, 7 * u, f.neck.y + 10 * u, 0.2); ln(ctx, 0, f.neck.y + 2 * u, 0, f.hip.y, 0.2); ctx.restore();
  };
  E.acid_pod = function (ctx, e, i) { // man with a leaf blower
    var u = i.size / 50; var ph = W(e); var a = atkPhase(e); var fired = e.atkT !== undefined && e.atkT > 2.1;
    var f = figure(ctx, { u: u, walk: ph * 1.5, amp: moving(e) ? 1 : 0, lean: -0.1 - a * 0.3, mood: moodOf(e, fired ? 'grin' : 'flat'), t: i.t, seed: e.id, flash: i.flash, hat: cap('#6FA84F'),
      armR: [0.1, 0.0], armL: [0.6, 0.2] });
    // backpack engine
    ctx.save(); pen(ctx, 1.3 * u); box(ctx, -12 * u, f.neck.y - 1 * u, 7 * u, 10 * u, '#E07A3F'); circ(ctx, -8.5 * u, f.neck.y + 3 * u, 1.8 * u, PAPER);
    // the blower tube
    ctx.beginPath(); ctx.moveTo(-6 * u, f.neck.y + 7 * u); ctx.quadraticCurveTo(0, f.hip.y + 4 * u, f.hand.x, f.hand.y); ctx.lineTo(f.hand.x + 12 * u, f.hand.y - 1 * u); ctx.stroke();
    if (fired || a > 0) { ctx.globalAlpha = 0.7; for (var k = 0; k < 3; k++) { var x0 = f.hand.x + 14 * u + ((i.t * 60 + k * 9) % 22) * u; ln(ctx, x0, f.hand.y - 3 * u + k * 3 * u, x0 + 6 * u, f.hand.y - 3 * u + k * 3 * u, 0.6); } }
    ctx.restore();
  };
  E.bore_charger = function (ctx, e, i) { // a woodchipper on wheels, pushed by a man who has made a decision
    var u = i.size / 56; var wind = e.state === 'windup'; var dash = e.state === 'dash';
    var sh = wind ? Math.sin(i.t * 60) * 1.2 * u : 0;
    ctx.save(); ctx.translate(sh, 0);
    var f = figure(ctx, { u: u * 0.8, walk: W(e) * 2, amp: dash ? 1.4 : 0.8, lean: 0.7, mood: moodOf(e, dash ? 'shock' : wind ? 'angry' : 'flat'), t: i.t, seed: e.id, flash: i.flash, hat: hardHat(), vest: true, armR: [0.1, 0.1], armL: [0.2, 0.1] });
    ctx.translate(14 * u, 0); pen(ctx, 1.6 * u);
    box(ctx, -6 * u, -8 * u, 20 * u, 15 * u, '#7FA35C');
    ctx.beginPath(); ctx.moveTo(10 * u, -8 * u); ctx.lineTo(18 * u, -20 * u); ctx.lineTo(24 * u, -16 * u); ctx.lineTo(14 * u, -8 * u); ctx.closePath(); ctx.fillStyle = '#6C8E4C'; ctx.fill(); ctx.stroke();
    ln(ctx, -6 * u, -2 * u, -11 * u, -2 * u, 0.1);
    txt(ctx, 'CHIP', 4 * u, -0.5 * u, Math.max(6, 5.5 * u));
    wheel(ctx, -1 * u, 10 * u, 4 * u, (e.bob || 0) * 3); wheel(ctx, 10 * u, 10 * u, 4 * u, (e.bob || 0) * 3);
    if (dash) speedLines(ctx, -30 * u, -2 * u, 4, 12, u);
    if (wind) { ctx.globalAlpha = 0.8; puff(ctx, 20 * u, -24 * u + Math.sin(i.t * 20) * 2, 3 * u); }
    ctx.restore();
  };
  E.mortar_crab = function (ctx, e, i) { // Phil from Accounts, lobbing branded stress balls
    var u = i.size / 50; var a = atkPhase(e); var thrown = e.atkT !== undefined && e.atkT > 2.3;
    var f = figure(ctx, { u: u, walk: W(e) * 1.4, amp: moving(e) ? 1 : 0, bean: 11, body: '#B9C7E8', tie: RED, mood: moodOf(e, thrown ? 'smug' : 'flat'), t: i.t, seed: e.id, flash: i.flash, hair: sideParting,
      armR: thrown ? [-0.9, -0.7] : [Math.PI / 2 + 1.6 * a + 0.3, Math.PI / 2 + 1.9 * a], lean: -0.2 * a });
    if (!thrown) { ctx.save(); pen(ctx, 1 * u); circ(ctx, f.hand.x, f.hand.y, 2.6 * u, '#F08A5D'); ctx.restore(); }
    if (moving(e)) { ctx.save(); pen(ctx, 1 * u); box(ctx, f.hand2.x - 2 * u, f.hand2.y - 1 * u, 7 * u, 6 * u, '#E9DDC5'); ctx.restore(); } // the box of stress balls
  };
  E.shield_drone = function (ctx, e, i) { // drone filming the sustainability video
    var u = i.size / 48; var hov = Math.sin(i.t * 7 + e.id) * 2 * u;
    ctx.save(); ctx.translate(0, hov - 6 * u); pen(ctx, 1.5 * u);
    ln(ctx, -14 * u, -4 * u, 14 * u, -4 * u, 0.1);
    [-14, 14].forEach(function (x) { ln(ctx, x * u, -4 * u, x * u, -8 * u, 0); var sp = Math.abs(Math.sin(i.t * 50 + x)); ln(ctx, (x - 7 * sp) * u, -9 * u, (x + 7 * sp) * u, -9 * u, 0); });
    box(ctx, -7 * u, -5 * u, 14 * u, 7 * u, '#DDE3EA');
    circ(ctx, 2 * u, 5 * u, 3.5 * u, '#3A3F6B'); dot(ctx, 3 * u, 5 * u, 1.3 * u, '#9FD4FF');
    if (Math.floor(i.t * 2) % 2) dot(ctx, -4 * u, -1.5 * u, 1.4 * u, RED);
    ctx.globalAlpha = 0.25; ln(ctx, 0, 10 * u, 0, 22 * u - hov, 0.4);
    ctx.restore();
  };
  E.laser_sentinel = function (ctx, e, i) { // Surveyor: tape measure, then a laser level
    var u = i.size / 52; var a = atkPhase(e); var aiming = a > 0;
    var f = figure(ctx, { u: u, walk: W(e) * 1.3, amp: moving(e) ? 1 : 0, vest: true, mood: moodOf(e, aiming ? 'flat' : 'smile'), t: i.t, seed: e.id, flash: i.flash, hat: hardHat('#FFFFFF'), lean: aiming ? 0.4 : 0,
      armR: aiming ? [0.4, 0.2] : [1.0, -0.3] });
    // tripod and laser level
    ctx.save(); pen(ctx, 1.2 * u); var tx = 13 * u, ty = 0;
    ln(ctx, tx, ty, tx - 5 * u, 22 * u, 0.1); ln(ctx, tx, ty, tx + 5 * u, 22 * u, 0.1); ln(ctx, tx, ty, tx + 1 * u, 22 * u, 0.1);
    box(ctx, tx - 4 * u, ty - 5 * u, 9 * u, 5 * u, HIVIS);
    if (aiming) { ctx.globalAlpha = 0.5 + a * 0.5; pen(ctx, 1.4 * u, RED); ln(ctx, tx + 5 * u, ty - 2.5 * u, tx + 30 * u, ty - 2.5 * u, 0); }
    ctx.restore();
  };
  E.vortex_wisp = function (ctx, e, i) { // intern on an e-scooter, weaving
    var u = i.size / 48; var lean = Math.sin(i.t * 5 + e.id) * 0.25;
    ctx.save(); ctx.rotate(lean * 0.3); pen(ctx, 1.5 * u);
    ln(ctx, -12 * u, 18 * u, 12 * u, 18 * u, 0.1); ln(ctx, 10 * u, 18 * u, 8 * u, -6 * u, 0.1); ln(ctx, 5 * u, -6 * u, 11 * u, -6 * u, 0);
    wheel(ctx, -11 * u, 21 * u, 3 * u, i.t * 10); wheel(ctx, 11 * u, 21 * u, 3 * u, i.t * 10);
    figure(ctx, { u: u * 0.85, amp: 0, lean: 0.3, mood: moodOf(e, 'o'), t: i.t, seed: e.id, flash: i.flash, lanyard: '#4A7BD1', hat: cap('#4A7BD1'), legs: [[1.65, 1.55], [1.4, 1.6]], armR: [-0.1, -0.3], armL: [0.1, -0.4] });
    speedLines(ctx, -18 * u, 4 * u, 3, 8, u);
    ctx.restore();
  };
  E.swarm_brooder = function (ctx, e, i) { // the company van, full of interns
    var u = i.size / 60; var b = Math.sin(i.t * 12 + e.id) * 0.6 * u;
    ctx.save(); ctx.translate(0, b); pen(ctx, 1.6 * u);
    ctx.beginPath(); ctx.moveTo(-24 * u, 8 * u); ctx.lineTo(-24 * u, -12 * u); ctx.lineTo(10 * u, -12 * u); ctx.lineTo(20 * u, -2 * u); ctx.lineTo(24 * u, 0); ctx.lineTo(24 * u, 8 * u); ctx.closePath(); ctx.fillStyle = i.flash ? '#FFE3DE' : '#FFFFFF'; ctx.fill(); ctx.stroke();
    box(ctx, 9 * u, -10 * u, 9 * u, 7 * u, '#CFE6F5');
    // faces in the windows
    for (var k = 0; k < 3; k++) { var wx = -20 * u + k * 9 * u; box(ctx, wx, -10 * u, 7 * u, 7 * u, '#CFE6F5'); circ(ctx, wx + 3.5 * u, -5.5 * u + Math.sin(i.t * 6 + k) * 0.6 * u, 2.4 * u, PAPER); dot(ctx, wx + 3.8 * u, -6 * u, 0.5 * u); dot(ctx, wx + 5 * u, -6 * u, 0.5 * u); }
    txt(ctx, 'GREENLEAF', -6 * u, 3 * u, Math.max(5, 5 * u), '#3F7A3A');
    txt(ctx, 'timber solutions', -6 * u, 6.6 * u, Math.max(3, 2.8 * u), '#3F7A3A');
    wheel(ctx, -14 * u, 9 * u, 4.5 * u, (e.bob || 0) * 3); wheel(ctx, 14 * u, 9 * u, 4.5 * u, (e.bob || 0) * 3);
    if (moving(e)) puff(ctx, -28 * u, 6 * u, 2.5 * u, 0.5);
    ctx.restore();
  };
  E.shellback = function (ctx, e, i) { // Safety Officer: an enormous hard hat. Tap it off.
    var u = i.size / 52; var hat = e.shell;
    var f = figure(ctx, { u: u, walk: W(e) * 1.2, amp: moving(e) ? 0.8 : 0, bean: 10, body: HIVIS, vest: false, mood: moodOf(e, hat ? 'smug' : 'shock'), t: i.t, seed: e.id, flash: i.flash,
      armR: [0.6, -0.6], hat: hat ? function (ctx2, h) { ctx2.save(); pen(ctx2, 1.6 * u); ctx2.beginPath(); ctx2.arc(h.x, h.y - h.r * 0.2, h.r * 1.55, Math.PI, 0); ctx2.closePath(); ctx2.fillStyle = HIVIS; ctx2.fill(); ctx2.stroke(); ln(ctx2, h.x - h.r * 1.9, h.y - h.r * 0.2, h.x + h.r * 2.1, h.y - h.r * 0.2, 0.2); ln(ctx2, h.x, h.y - h.r * 1.7, h.x, h.y - h.r * 0.3, 0.1); ctx2.restore(); } : null });
    clipboard(ctx, f.hand.x + 2 * u, f.hand.y - 2 * u, u, 0.2);
    if (!hat) { ctx.save(); pen(ctx, 1 * u); ln(ctx, f.head.x - 3 * u, f.head.y - f.head.r - 2 * u, f.head.x - 5 * u, f.head.y - f.head.r - 6 * u, 0.3); ln(ctx, f.head.x + 3 * u, f.head.y - f.head.r - 2 * u, f.head.x + 5 * u, f.head.y - f.head.r - 6 * u, 0.3); ctx.restore(); }
  };
  E.shield_golem = function (ctx, e, i) { // HR rep: everyone near her feels supported
    var u = i.size / 54; var wave = Math.sin(i.t * 4 + e.id);
    var f = figure(ctx, { u: u, walk: W(e) * 1.1, amp: moving(e) ? 0.7 : 0, bean: 14, body: '#E9B6C8', lanyard: '#8E5BC4', mood: moodOf(e, 'smile'), t: i.t, seed: e.id, flash: i.flash, hair: bun,
      armR: [-0.9 + wave * 0.25, -1.3 + wave * 0.3], armL: [Math.PI / 2 + 0.2, 0.2] });
    // mug
    ctx.save(); pen(ctx, 1.1 * u); box(ctx, f.hand2.x - 2 * u, f.hand2.y - 4 * u, 5 * u, 5.5 * u, '#FFFFFF'); ctx.beginPath(); ctx.arc(f.hand2.x + 3.5 * u, f.hand2.y - 1.3 * u, 1.6 * u, -1.4, 1.4); ctx.stroke();
    // a little heart over her head when someone is inside her bubble
    if (Math.floor(i.t * 1.2 + e.id) % 3 === 0) { ctx.fillStyle = '#E2607E'; var hx = f.head.x + 10 * u, hy = f.head.y - 12 * u - (i.t % 0.83) * 6 * u; ctx.beginPath(); ctx.moveTo(hx, hy + 2 * u); ctx.bezierCurveTo(hx - 3 * u, hy - 1 * u, hx - 1 * u, hy - 3.5 * u, hx, hy - 1.5 * u); ctx.bezierCurveTo(hx + 1 * u, hy - 3.5 * u, hx + 3 * u, hy - 1 * u, hx, hy + 2 * u); ctx.fill(); }
    ctx.restore();
  };
  E.quantum_stalker = function (ctx, e, i) { // a man "just taking a call", who keeps turning up closer
    var u = i.size / 50; var talk = Math.sin(i.t * 3 + e.id);
    if (e.blinking || e.blinkT > 0) { ctx.save(); ctx.globalAlpha = 0.6; puff(ctx, 0, 0, 7 * u, 0.9); ctx.restore(); }
    var f = figure(ctx, { u: u, walk: W(e) * 0.9, amp: moving(e) ? 0.6 : 0, body: '#3A3F6B', tie: '#4A7BD1', mood: moodOf(e, talk > 0 ? 'o' : 'flat'), t: i.t, seed: e.id, flash: i.flash, hair: sideParting,
      armL: [-1.6, 2.3], armR: [0.4 + talk * 0.4, -0.4 + talk * 0.6] });
    phone(ctx, f.head.x - 1 * u, f.head.y + 1 * u, u);
    if (talk > 0.6) txt(ctx, 'mm.', f.head.x + 12 * u, f.head.y - 9 * u, Math.max(6, 5 * u));
  };
  E.fuse_tick = function (ctx, e, i) { // carrying a crate of fireworks for the ribbon-cutting
    var u = i.size / 50; var near = e.hp < e.maxHp;
    var f = figure(ctx, { u: u, walk: W(e) * 1.5, amp: 1, mood: moodOf(e, 'worried'), t: i.t, seed: e.id, flash: i.flash, hat: cap('#C0392B'), armR: [-0.7, -1.9], armL: [-0.9, -2.1] });
    ctx.save(); pen(ctx, 1.3 * u);
    var bx = 4 * u, by = -26 * u;
    [-3, 0, 3, 6].forEach(function (k, j) { ln(ctx, bx + k * u, by, bx + (k + 0.5) * u, by - (8 + j * 2) * u, 0.1); ctx.fillStyle = [RED, '#4A7BD1', GOLD, '#6FA84F'][j]; ctx.beginPath(); ctx.moveTo(bx + (k + 0.5) * u, by - (11 + j * 2) * u); ctx.lineTo(bx + (k - 1) * u, by - (8 + j * 2) * u); ctx.lineTo(bx + (k + 2) * u, by - (8 + j * 2) * u); ctx.closePath(); ctx.fill(); ctx.stroke(); });
    box(ctx, bx - 8 * u, by, 18 * u, 10 * u, WOOD);
    txt(ctx, 'FRAGILE', bx + 1 * u, by + 5 * u, Math.max(4, 3.6 * u), RED);
    ctx.restore();
  };
  E.cryo_beetle = function (ctx, e, i) { // Club Member: sits against the trunk and starts a conversation
    var u = i.size / 50; var lat = e.latched;
    var f = figure(ctx, { u: u, walk: W(e) * 1.2, amp: lat ? 0 : 0.8, sit: lat, bean: 10, body: '#F3C6C6', mood: moodOf(e, lat ? 'smile' : 'smug'), t: i.t, seed: e.id, flash: i.flash, hat: cap('#FFFFFF'),
      armR: lat ? [-0.3, -1.2] : [1.1, 0.9], armL: lat ? [0.9, 0.2] : null });
    ctx.save(); pen(ctx, 1.4 * u);
    if (!lat) { ln(ctx, f.hand.x, f.hand.y, f.hand.x + 2 * u, f.hand.y + 14 * u, 0.1); ln(ctx, f.hand.x + 2 * u, f.hand.y + 14 * u, f.hand.x + 6 * u, f.hand.y + 14 * u, 0); }
    else { var tk = Math.floor(i.t * 1.5) % 3; txt(ctx, ['so anyway', 'my handicap', 'lovely tree'][tk], f.head.x + 6 * u, f.head.y - 13 * u, Math.max(6, 4.6 * u)); }
    ctx.restore();
  };
  E.magma_slime = function (ctx, e, i) { // a train of shopping trolleys pushed by one tired attendant
    var u = i.size / 58;
    ctx.save(); ctx.translate(6 * u, 0); E.mini_cinder(ctx, e, { size: i.size * 0.55, t: i.t, flash: i.flash }); ctx.translate(-9 * u, -1 * u); E.mini_cinder(ctx, e, { size: i.size * 0.55, t: i.t + 0.1, flash: 0 }); ctx.restore();
    ctx.save(); ctx.translate(-20 * u, 0);
    figure(ctx, { u: u * 0.85, walk: W(e) * 1.2, amp: 0.7, lean: 0.6, vest: true, mood: moodOf(e, 'sleepy'), t: i.t, seed: e.id, flash: i.flash, armR: [0.15, 0], armL: [0.3, 0] });
    ctx.restore();
  };
  E.void_weaver = function (ctx, e, i) { // Gift Shop Volunteer: her coupons cost you acorns
    var u = i.size / 50; var a = atkPhase(e); var thrown = e.atkT !== undefined && e.atkT > 2.2;
    var f = figure(ctx, { u: u, walk: W(e) * 1.2, amp: moving(e) ? 0.8 : 0, bean: 10, body: '#9B7BD1', mood: moodOf(e, 'smile'), t: i.t, seed: e.id, flash: i.flash, hair: function (c, h) { c.save(); pen(c, 1.2 * u); c.fillStyle = '#D8D8D8'; c.beginPath(); c.arc(h.x - h.r * 0.2, h.y - h.r * 0.2, h.r * 1.08, Math.PI * 0.85, Math.PI * 2.05); c.fill(); c.stroke(); c.restore(); },
      armR: thrown ? [-0.6, -0.4] : [Math.PI / 2 - 0.3 + a * 1.5, Math.PI / 2 - 0.6 + a * 1.8] });
    ctx.save(); pen(ctx, 0.9 * u);
    for (var k = 0; k < 3; k++) { ctx.save(); ctx.translate(f.hand.x, f.hand.y); ctx.rotate(-0.5 + k * 0.3); box(ctx, 0, -1.5 * u, 7 * u, 3.5 * u, k === 1 ? '#F4D35E' : '#FFFFFF'); ctx.restore(); }
    ctx.restore();
  };
  E.loot_goblin = function (ctx, e, i) { // Acorn Thief: a different squirrel. Not Gary.
    var u = i.size / 40; var hop = Math.abs(Math.sin(i.t * 12 + e.id)) * 5 * u;
    ctx.save(); ctx.translate(0, -hop);
    squirrel(ctx, 0, 4 * u, 16 * u, i.t, 1, '#8C6B52');
    ctx.save(); pen(ctx, 1.2 * u); ctx.beginPath(); ctx.ellipse(-4 * u, -10 * u, 6 * u, 7 * u, 0.3, 0, TAU); ctx.fillStyle = '#E9DDC5'; ctx.fill(); ctx.stroke(); txt(ctx, '$', -4 * u, -9.5 * u, Math.max(6, 6 * u)); ctx.restore();
    shades(ctx, { x: 6 * u, y: -3 * u, r: 5 * u }, u);
    ctx.restore();
  };
  E.supply_crate = function (ctx, e, i) { // a care package from supporters, on a little parachute
    var u = i.size / 44; var sw = Math.sin(i.t * 2 + e.id) * 0.12;
    ctx.save(); ctx.rotate(sw); pen(ctx, 1.6 * u);
    ctx.beginPath(); ctx.arc(0, -16 * u, 13 * u, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.stroke();
    ln(ctx, -13 * u, -16 * u, -7 * u, -2 * u, 0.2); ln(ctx, 13 * u, -16 * u, 7 * u, -2 * u, 0.2);
    box(ctx, -8 * u, -2 * u, 16 * u, 12 * u, i.flash ? '#FFE3DE' : '#E9C46A');
    ln(ctx, 0, -2 * u, 0, 10 * u, 0.1); txt(ctx, '♥', 0, 4 * u, Math.max(7, 7 * u), RED);
    ctx.restore();
  };
  // ---- bosses ----
  E.boss_excavator = function (ctx, e, i) { // The Foreman, whose chainsaw is too big for him
    var u = i.size / 60; var lat = e.latched; var rev = Math.sin(i.t * 40);
    var f = figure(ctx, { u: u, walk: W(e) * 1.0, amp: lat ? 0 : 0.6, bean: 14, body: '#E07A3F', vest: true, mood: moodOf(e, e.enraged ? 'angry' : 'grin'), t: i.t, seed: e.id, flash: i.flash, hat: hardHat(), hair: function (c, h) { c.save(); pen(c, 1.4 * u); c.beginPath(); c.moveTo(h.x + h.r * 0.05, h.y + h.r * 0.28); c.quadraticCurveTo(h.x + h.r * 0.35, h.y + h.r * 0.05, h.x + h.r * 0.75, h.y + h.r * 0.28); c.stroke(); c.restore(); },
      armR: [0.3, 0.05], armL: [0.45, 0.1], lean: 0.2 });
    // the chainsaw: longer than he is tall
    ctx.save(); ctx.translate(f.hand.x, f.hand.y + rev * 0.6 * u); ctx.rotate(lat ? 0.25 + rev * 0.04 : -0.15 + rev * 0.02); pen(ctx, 1.6 * u);
    box(ctx, -6 * u, -5 * u, 12 * u, 9 * u, '#E07A3F');
    ctx.beginPath(); ctx.moveTo(6 * u, -3 * u); ctx.lineTo(44 * u, -3 * u); ctx.arc(44 * u, 0, 3 * u, -Math.PI / 2, Math.PI / 2); ctx.lineTo(6 * u, 3 * u); ctx.closePath(); ctx.fillStyle = '#DDE3EA'; ctx.fill(); ctx.stroke();
    ctx.setLineDash([2 * u, 2 * u]); ctx.lineDashOffset = -i.t * 120; ctx.beginPath(); ctx.moveTo(6 * u, -4.5 * u); ctx.lineTo(45 * u, -4.5 * u); ctx.moveTo(6 * u, 4.5 * u); ctx.lineTo(45 * u, 4.5 * u); ctx.stroke(); ctx.setLineDash([]);
    if (Math.floor(i.t * 6) % 2) puff(ctx, -9 * u, -7 * u, 2.5 * u, 0.6);
    ctx.restore();
  };
  E.boss_dreadnought = function (ctx, e, i) { // a forestry harvester with a driver who seems sad about it
    var u = i.size / 64; var arm = Math.sin(i.t * 1.5 + e.id) * 0.25;
    ctx.save(); pen(ctx, 1.8 * u);
    // tracks
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-26 * u, 8 * u, 46 * u, 12 * u, 6 * u) : ctx.rect(-26 * u, 8 * u, 46 * u, 12 * u); ctx.fillStyle = '#5A5F7E'; ctx.fill(); ctx.stroke();
    for (var k = 0; k < 6; k++) circ(ctx, -20 * u + k * 7 * u, 14 * u, 2.2 * u, PAPER);
    box(ctx, -24 * u, -6 * u, 40 * u, 14 * u, i.flash ? '#FFE3DE' : '#F2C14E');
    // cab
    box(ctx, -18 * u, -26 * u, 18 * u, 20 * u, '#F2C14E'); box(ctx, -15 * u, -23 * u, 12 * u, 10 * u, '#CFE6F5');
    circ(ctx, -9 * u, -17 * u, 3.6 * u, PAPER); face(ctx, -9 * u, -17 * u, 3.6 * u, e.enraged ? 'worried' : 'sad', i.t, e.id);
    // boom arm and saw head
    ctx.save(); ctx.translate(12 * u, -4 * u); ctx.rotate(-0.6 + arm); ln(ctx, 0, 0, 26 * u, 0, 0.3); ln(ctx, 0, 3 * u, 26 * u, 3 * u, 0.3); ctx.translate(28 * u, 2 * u); ctx.rotate(0.9 - arm);
    box(ctx, -4 * u, -4 * u, 10 * u, 12 * u, '#E07A3F'); ctx.save(); ctx.rotate(i.t * 12); circ(ctx, 1 * u, 12 * u, 5 * u, '#DDE3EA'); for (var j = 0; j < 8; j++) { var aa = j * TAU / 8; ln(ctx, 1 * u + Math.cos(aa) * 5 * u, 12 * u + Math.sin(aa) * 5 * u, 1 * u + Math.cos(aa + 0.3) * 7 * u, 12 * u + Math.sin(aa + 0.3) * 7 * u, 0); } ctx.restore();
    ctx.restore();
    txt(ctx, 'GREENLEAF', -4 * u, 1 * u, Math.max(6, 5 * u), '#3F7A3A');
    ctx.restore();
  };
  E.boss_pyroclast = function (ctx, e, i) { // the CEO, by helicopter, for a listening session
    var u = i.size / 64; var hov = Math.sin(i.t * 2.2) * 3 * u;
    ctx.save(); ctx.translate(0, hov - 8 * u); pen(ctx, 1.8 * u);
    var sp = Math.abs(Math.sin(i.t * 30)); ln(ctx, -34 * u * sp, -24 * u, 34 * u * sp, -24 * u, 0); ln(ctx, 0, -24 * u, 0, -16 * u, 0);
    ctx.beginPath(); ctx.ellipse(0, -4 * u, 20 * u, 13 * u, 0, 0, TAU); ctx.fillStyle = i.flash ? '#FFE3DE' : '#FFFFFF'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18 * u, -6 * u); ctx.lineTo(-44 * u, -8 * u); ctx.lineTo(-46 * u, -16 * u); ctx.lineTo(-41 * u, -16 * u); ctx.lineTo(-36 * u, -10 * u); ctx.lineTo(-18 * u, 0); ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.stroke();
    ln(ctx, -12 * u, 12 * u, 14 * u, 12 * u, 0.1); ln(ctx, -8 * u, 8 * u, -8 * u, 12 * u, 0); ln(ctx, 8 * u, 8 * u, 8 * u, 12 * u, 0);
    box(ctx, 2 * u, -12 * u, 14 * u, 10 * u, '#CFE6F5');
    // the CEO leaning out with a megaphone
    circ(ctx, 10 * u, -7 * u, 5 * u, PAPER); sideParting(ctx, { x: 10 * u, y: -7 * u, r: 5 * u }, u); face(ctx, 10 * u, -7 * u, 5 * u, e.enraged ? 'angry' : 'smile', i.t, 3);
    ctx.save(); ctx.translate(17 * u, -4 * u); ctx.rotate(-0.2); ctx.beginPath(); ctx.moveTo(0, -2 * u); ctx.lineTo(10 * u, -6 * u); ctx.lineTo(10 * u, 6 * u); ctx.lineTo(0, 2 * u); ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.stroke(); ctx.restore();
    var lines = ['synergy', 'we hear you', 'circle back', 'net zero*'];
    if (atkPhase(e) > 0 || (e.atkT > 2.6)) txt(ctx, lines[Math.floor(i.t / 1.4) % 4], 40 * u, -18 * u, Math.max(7, 6 * u));
    txt(ctx, 'GREENLEAF', -2 * u, 4 * u, Math.max(6, 4.4 * u), '#3F7A3A');
    ctx.restore();
  };
  E.boss_quantum = function (ctx, e, i) { // The Consultant: appears, points two laser pointers, invoices
    var u = i.size / 60; var aim = atkPhase(e);
    if (e.blinking || e.blinkT > 0) puff(ctx, 0, 0, 10 * u, 0.7);
    var f = figure(ctx, { u: u, walk: W(e), amp: moving(e) ? 0.6 : 0, bean: 12, body: '#2E3354', tie: '#8E5BC4', mood: moodOf(e, e.enraged ? 'angry' : 'smug'), t: i.t, seed: e.id, flash: i.flash, hair: sideParting, hat: function (c, h) { shades(c, h, u); },
      armR: [-0.1 - aim * 0.2, -0.1], armL: [0.2, 0.0] });
    ctx.save(); pen(ctx, 1.2 * u);
    [f.hand, f.hand2].forEach(function (h, k) { box(ctx, h.x, h.y - 1 * u, 6 * u, 2 * u, '#DDE3EA'); if (aim > 0) { ctx.save(); ctx.globalAlpha = aim; pen(ctx, 1.4 * u, RED); ln(ctx, h.x + 6 * u, h.y, h.x + 40 * u, h.y + (k ? 6 : -6) * u, 0); ctx.restore(); } });
    txt(ctx, '$' + (1200 + Math.floor(i.t) * 300 % 9000) + '/hr', f.head.x, f.head.y - 16 * u, Math.max(7, 5 * u), '#3F7A3A');
    ctx.restore();
  };
  E.boss_brood = function (ctx, e, i) { // Head of Onboarding, laying orientation packets
    var u = i.size / 60;
    var f = figure(ctx, { u: u, walk: W(e) * 0.9, amp: moving(e) ? 0.6 : 0, bean: 16, body: '#7FB2E5', lanyard: '#4A7BD1', mood: moodOf(e, e.enraged ? 'angry' : 'grin'), t: i.t, seed: e.id, flash: i.flash, hair: bun,
      armR: [-0.4, -1.2], armL: [-0.2, -1.4] });
    ctx.save(); pen(ctx, 1.1 * u);
    for (var k = 0; k < 4; k++) box(ctx, f.hand.x - 6 * u + k * 0.6 * u, f.hand.y - 4 * u - k * 3 * u, 12 * u, 3 * u, k % 2 ? '#FFFFFF' : '#F4D35E');
    txt(ctx, 'WELCOME!', f.head.x + 4 * u, f.head.y - 15 * u, Math.max(7, 5.4 * u), '#4A7BD1');
    ctx.restore();
  };
  E.brood_egg = function (ctx, e, i) { // an orientation packet, about to hatch interns
    var u = i.size / 40; var k = Math.min(1, (e.life || 0) / 3.2); var sh = Math.sin(i.t * (8 + k * 30)) * k * 2 * u;
    ctx.save(); ctx.translate(sh, 0); pen(ctx, 1.4 * u); ctx.rotate(-0.1);
    box(ctx, -10 * u, -8 * u, 20 * u, 16 * u, '#F4D35E'); box(ctx, -7 * u, -5 * u, 14 * u, 4 * u, '#FFFFFF');
    txt(ctx, 'ORIENTATION', 0, 4 * u, Math.max(4, 2.6 * u)); ln(ctx, -10 * u, -8 * u, 0, 0, 0.1); ln(ctx, 10 * u, -8 * u, 0, 0, 0.1);
    ctx.restore();
  };
  E.boss_worm = function (ctx, e, i) { // the Stump Grinder: digs under, comes up somewhere else
    var u = i.size / 60;
    ctx.save(); pen(ctx, 1.8 * u);
    box(ctx, -20 * u, -8 * u, 28 * u, 16 * u, i.flash ? '#FFE3DE' : '#E07A3F');
    ctx.save(); ctx.translate(16 * u, 0); ctx.rotate(i.t * 14); circ(ctx, 0, 0, 10 * u, '#DDE3EA'); for (var j = 0; j < 10; j++) { var a = j * TAU / 10; ln(ctx, Math.cos(a) * 10 * u, Math.sin(a) * 10 * u, Math.cos(a + 0.25) * 13 * u, Math.sin(a + 0.25) * 13 * u, 0); } ctx.restore();
    wheel(ctx, -14 * u, 11 * u, 4 * u, i.t * 4); wheel(ctx, 2 * u, 11 * u, 4 * u, i.t * 4);
    ln(ctx, -20 * u, -6 * u, -30 * u, -14 * u, 0.2);
    ctx.restore();
    ctx.save(); ctx.translate(-34 * u, -2 * u);
    figure(ctx, { u: u * 0.8, walk: W(e), amp: 0.6, lean: 0.4, vest: true, mood: moodOf(e, e.enraged ? 'angry' : 'flat'), t: i.t, seed: e.id, hat: hardHat(), armR: [-0.5, -0.4] });
    ctx.restore();
    if (Math.floor(i.t * 10) % 2) { ctx.save(); ctx.globalAlpha = 0.6; for (var k = 0; k < 4; k++) dot(ctx, 22 * u + k * 4 * u, -6 * u + Math.sin(i.t * 20 + k) * 6 * u, 1.4 * u, '#8A5A3B'); ctx.restore(); }
  };
  E.boss_storm = function (ctx, e, i) { // the Press Pool: three photographers, all flash
    var u = i.size / 64;
    [-18, 0, 18].forEach(function (x, k) {
      ctx.save(); ctx.translate(x * u, (k === 1 ? -6 : 4) * u);
      var f = figure(ctx, { u: u * 0.75, walk: W(e) + k, amp: moving(e) ? 0.7 : 0, mood: moodOf(e, k === 1 ? 'o' : 'flat'), t: i.t, seed: e.id + k, flash: i.flash, hat: k === 0 ? cap('#3A3F6B') : null, hair: k === 2 ? tuft : null, armR: [-0.3, -0.9], armL: [-0.2, -1.1] });
      ctx.save(); pen(ctx, 1.2 * u); box(ctx, f.hand.x - 3 * u, f.hand.y - 4 * u, 8 * u, 6 * u, '#3A3F6B'); circ(ctx, f.hand.x + 1 * u, f.hand.y - 1 * u, 1.8 * u, '#9FD4FF');
      if ((Math.floor(i.t * 5 + k * 1.7) % 4) === 0) { ctx.fillStyle = 'rgba(255,240,140,0.9)'; ctx.beginPath(); for (var j = 0; j < 10; j++) { var a = j * TAU / 10; var r = (j % 2 ? 3 : 8) * u; ctx[j ? 'lineTo' : 'moveTo'](f.hand.x + 6 * u + Math.cos(a) * r, f.hand.y - 4 * u + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.restore(); ctx.restore();
    });
  };
  E.boss_phalanx = function (ctx, e, i) { // Legal, behind an enormous injunction
    var u = i.size / 60;
    var f = figure(ctx, { u: u, walk: W(e), amp: moving(e) ? 0.5 : 0, bean: 12, body: '#2E3354', tie: '#9C1F1F', mood: moodOf(e, e.enraged ? 'angry' : 'flat'), t: i.t, seed: e.id, flash: i.flash, hair: sideParting, armR: [0.8, 0.6], armL: [0.6, 0.4] });
    ctx.save(); pen(ctx, 1.3 * u); box(ctx, f.hand.x - 2 * u, f.hand.y, 12 * u, 9 * u, '#7A5236'); ln(ctx, f.hand.x + 2 * u, f.hand.y, f.hand.x + 6 * u, f.hand.y - 2 * u, 0.1); ctx.restore();
    txt(ctx, 'with respect,', f.head.x + 6 * u, f.head.y - 14 * u, Math.max(7, 5 * u));
  };
  E.boss_colossus = function (ctx, e, i) { // The Permit: a single sheet of paper that keeps getting approved
    var u = i.size / 70; var ph = W(e); var sway = Math.sin(i.t * 2) * 0.05;
    ctx.save(); ctx.rotate(sway); pen(ctx, 2 * u);
    // legs and arms
    var sw = Math.sin(ph) * 0.5;
    limb(ctx, -8 * u, 26 * u, Math.PI / 2 + sw, 9 * u, Math.PI / 2 + sw, 9 * u); limb(ctx, 8 * u, 26 * u, Math.PI / 2 - sw, 9 * u, Math.PI / 2 - sw, 9 * u);
    limb(ctx, -20 * u, 0, Math.PI - 0.6 + Math.sin(i.t * 3) * 0.3, 9 * u, Math.PI - 0.2, 9 * u); limb(ctx, 20 * u, 0, -0.6 - Math.sin(i.t * 3) * 0.3, 9 * u, -0.2, 9 * u);
    // the sheet, gently curling
    ctx.beginPath(); ctx.moveTo(-20 * u, -30 * u); ctx.lineTo(14 * u, -30 * u); ctx.lineTo(20 * u, -24 * u); ctx.lineTo(20 * u, 28 * u); ctx.quadraticCurveTo(0, 24 * u + Math.sin(i.t * 4) * 2 * u, -20 * u, 28 * u); ctx.closePath(); ctx.fillStyle = i.flash ? '#FFE3DE' : '#FFFFFF'; ctx.fill(); ctx.stroke();
    ln(ctx, 14 * u, -30 * u, 14 * u, -24 * u, 0); ln(ctx, 14 * u, -24 * u, 20 * u, -24 * u, 0);
    txt(ctx, 'PERMIT', 0, -22 * u, Math.max(8, 7 * u));
    ctx.save(); pen(ctx, 0.8 * u); for (var k = 0; k < 4; k++) ln(ctx, -15 * u, (-14 + k * 4) * u, (10 - (k % 2) * 6) * u, (-14 + k * 4) * u, 0.1); ctx.restore();
    face(ctx, -4 * u, 4 * u, 9 * u, e.enraged ? 'angry' : 'smug', i.t, e.id);
    // APPROVED stamps, more every second
    var n = 1 + Math.floor((i.t % 6) * 1.3);
    for (var s = 0; s < n; s++) { ctx.save(); ctx.translate((jit(s, 1) * 24) * u, (14 + jit(1, s) * 18) * u); ctx.rotate(-0.3 + jit(s, s) * 0.5); ctx.globalAlpha = 0.85; pen(ctx, 1.2 * u, RED); box(ctx, -12 * u, -3.5 * u, 24 * u, 7 * u); txt(ctx, 'APPROVED', 0, 0, Math.max(5, 4.6 * u), RED); ctx.restore(); }
    ctx.restore();
  };

  // ---- Tree's Company additions ----
  E.mower = function (ctx, e, i) { // Lawn Mower Guy: mowing in zigzags, nowhere near any grass that needs it
    var u = i.size / 50; var ph = W(e);
    ctx.save(); pen(ctx, 1.5 * u);
    box(ctx, 6 * u, 10 * u, 16 * u, 8 * u, '#D9483B'); circ(ctx, 10 * u, 19 * u, 2.6 * u, '#5A5F7E'); circ(ctx, 19 * u, 19 * u, 2.6 * u, '#5A5F7E');
    ln(ctx, 7 * u, 10 * u, -2 * u, -4 * u, 0.2);
    if (Math.floor(i.t * 8) % 2) { pen(ctx, 1 * u, '#3F7A3A'); for (var k = 0; k < 3; k++) ln(ctx, 22 * u, (12 + k * 2) * u, (27 + k * 2) * u, (8 + k * 3) * u, 0.5); }
    ctx.restore();
    figure(ctx, { u: u * 0.9, walk: ph * 1.8, amp: 1, lean: 0.35, mood: moodOf(e, 'flat'), t: i.t, seed: e.id, flash: i.flash, hat: cap('#6FA84F'), armR: [0.35, -0.2], armL: [0.45, -0.1] });
  };
  E.rival = function (ctx, e, i) { // Rival Protester: here for a different cause, throws leaflets about it
    var u = i.size / 50; var a = atkPhase(e); var thrown = e.atkT !== undefined && e.atkT > 2.2;
    var f = figure(ctx, { u: u, walk: W(e) * 1.2, amp: moving(e) ? 0.8 : 0, mood: moodOf(e, 'angry'), t: i.t, seed: e.id, flash: i.flash, hat: beanie('#8E5BC4'),
      armL: [-1.4, -1.6], armR: thrown ? [-0.5, -0.3] : [Math.PI / 2 - 0.2 + a * 1.4, Math.PI / 2 - 0.4 + a * 1.6] });
    ctx.save(); pen(ctx, 1.3 * u); ln(ctx, f.hand2.x, f.hand2.y, f.hand2.x, f.hand2.y - 14 * u, 0.1);
    box(ctx, f.hand2.x - 11 * u, f.hand2.y - 26 * u, 22 * u, 12 * u, '#FFFFFF');
    txt(ctx, 'SAVE THE', f.hand2.x, f.hand2.y - 22.5 * u, Math.max(4, 3.6 * u)); txt(ctx, 'CAR PARK', f.hand2.x, f.hand2.y - 18 * u, Math.max(4, 3.6 * u), RED);
    if (!thrown) box(ctx, f.hand.x - 1 * u, f.hand.y - 2 * u, 5 * u, 4 * u, '#F4D35E');
    ctx.restore();
  };
  E.juggler = function (ctx, e, i) { // Chainsaw Juggler: a team-building exercise that got out of hand
    var u = i.size / 52; var wind = e.state === 'windup'; var dash = e.state === 'dash';
    var f = figure(ctx, { u: u, walk: W(e) * (dash ? 2.4 : 1.3), amp: dash ? 1.4 : 0.8, lean: dash ? 0.6 : 0, mood: moodOf(e, dash ? 'shock' : 'grin'), t: i.t, seed: e.id, flash: i.flash, tie: '#4A7BD1', hair: sideParting,
      armR: [-1.0 + Math.sin(i.t * 8) * 0.4, -1.6], armL: [-2.1 - Math.sin(i.t * 8) * 0.4, -1.5] });
    ctx.save(); pen(ctx, 1.1 * u);
    for (var k = 0; k < 3; k++) {
      var a = i.t * (wind ? 14 : 6) + k * TAU / 3; var cx = f.head.x + Math.cos(a) * 12 * u; var cy = f.head.y - 14 * u + Math.sin(a) * 6 * u;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a * 2); box(ctx, -3 * u, -2 * u, 5 * u, 4 * u, '#E07A3F'); box(ctx, 2 * u, -1 * u, 7 * u, 2 * u, '#DDE3EA'); ctx.restore();
    }
    if (dash) speedLines(ctx, -10 * u, 0, 4, 12, u);
    ctx.restore();
  };
  E.boss_bulldozer = function (ctx, e, i) { // Brenda, a bulldozer. Someone has painted her name on.
    var u = i.size / 64; var wind = e.state === 'windup'; var dash = e.state === 'dash'; var sh = wind ? Math.sin(i.t * 50) * 1.4 * u : 0;
    ctx.save(); ctx.translate(sh, 0); pen(ctx, 1.8 * u);
    ctx.beginPath(); ctx.rect(-26 * u, 8 * u, 44 * u, 12 * u); ctx.fillStyle = '#5A5F7E'; ctx.fill(); ctx.stroke();
    for (var k = 0; k < 6; k++) circ(ctx, -21 * u + k * 7.5 * u, 14 * u, 2.2 * u, PAPER);
    box(ctx, -22 * u, -8 * u, 34 * u, 16 * u, i.flash ? '#FFE3DE' : '#F2C14E');
    box(ctx, -18 * u, -26 * u, 16 * u, 18 * u, '#F2C14E'); box(ctx, -15 * u, -23 * u, 10 * u, 9 * u, '#CFE6F5');
    circ(ctx, -10 * u, -18 * u, 3.4 * u, PAPER); hardHat()(ctx, { x: -10 * u, y: -18 * u, r: 3.4 * u }, u * 0.5); face(ctx, -10 * u, -18 * u, 3.4 * u, e.enraged ? 'angry' : 'smug', i.t, e.id);
    // the blade
    ctx.beginPath(); ctx.moveTo(16 * u, -14 * u); ctx.quadraticCurveTo(28 * u, 0, 18 * u, 20 * u); ctx.lineTo(24 * u, 20 * u); ctx.quadraticCurveTo(34 * u, 0, 22 * u, -14 * u); ctx.closePath(); ctx.fillStyle = '#B0B7C3'; ctx.fill(); ctx.stroke();
    ln(ctx, 12 * u, 0, 19 * u, 2 * u, 0.1);
    txt(ctx, 'BRENDA', -6 * u, 1 * u, Math.max(7, 6 * u), '#7A5236');
    if (dash) speedLines(ctx, -30 * u, 0, 5, 16, u);
    if (wind) puff(ctx, -22 * u, -30 * u + Math.sin(i.t * 20) * 2 * u, 4 * u, 0.7);
    ctx.restore();
  };
  E.boss_mascot = function (ctx, e, i) { // Timber the Beaver, the company mascot. There is a man inside.
    var u = i.size / 62; var dance = Math.sin(i.t * 6 + e.id);
    ctx.save(); pen(ctx, 1.8 * u); ctx.rotate(dance * 0.08);
    // tail
    ctx.save(); ctx.rotate(Math.sin(i.t * 4) * 0.2); oval(ctx, -20 * u, 14 * u, 12 * u, 5 * u, -0.4, '#6B4A2E'); for (var k = -2; k <= 2; k++) ln(ctx, (-24 + k * 3) * u, 11 * u, (-22 + k * 3) * u, 17 * u, 0); ctx.restore();
    // legs
    var sw = moving(e) ? Math.sin(W(e)) * 0.4 : 0;
    limb(ctx, -5 * u, 18 * u, Math.PI / 2 + sw, 6 * u, Math.PI / 2 + sw, 6 * u); limb(ctx, 6 * u, 18 * u, Math.PI / 2 - sw, 6 * u, Math.PI / 2 - sw, 6 * u);
    oval(ctx, 0, 6 * u, 15 * u, 16 * u, 0, i.flash ? '#FFE3DE' : '#A87545');
    oval(ctx, 2 * u, 9 * u, 9 * u, 10 * u, 0, '#E9C9A0');
    // arms waving
    limb(ctx, 12 * u, 0, -0.6 + dance * 0.5, 9 * u, -1.2 + dance * 0.6, 7 * u); limb(ctx, -12 * u, 0, Math.PI + 0.6 - dance * 0.5, 9 * u, Math.PI + 1.0, 7 * u);
    // the costume head, with a real face in the mouth hole
    circ(ctx, 2 * u, -18 * u, 13 * u, '#A87545'); circ(ctx, -8 * u, -29 * u, 3.5 * u, '#A87545'); circ(ctx, 12 * u, -29 * u, 3.5 * u, '#A87545');
    dot(ctx, -3 * u, -22 * u, 2.4 * u); dot(ctx, 8 * u, -22 * u, 2.4 * u); dot(ctx, -2.4 * u, -22.6 * u, 0.8 * u, '#FFFFFF'); dot(ctx, 8.6 * u, -22.6 * u, 0.8 * u, '#FFFFFF');
    box(ctx, 0, -14 * u, 3 * u, 4 * u, '#FFFFFF'); box(ctx, 3 * u, -14 * u, 3 * u, 4 * u, '#FFFFFF');
    oval(ctx, 3 * u, -8 * u, 5 * u, 3.4 * u, 0, PAPER); face(ctx, 2 * u, -8.4 * u, 3 * u, e.enraged ? 'angry' : 'sad', i.t, e.id);
    txt(ctx, 'Timber!', 2 * u, 8 * u, Math.max(6, 5 * u), '#3F7A3A');
    ctx.restore();
  };
  E.boss_shareholders = function (ctx, e, i) { // The Shareholders: they circle, and fire projections
    var u = i.size / 66;
    [-20, 0, 20].forEach(function (x, k) {
      ctx.save(); ctx.translate(x * u, (k === 1 ? -4 : 3) * u);
      var f = figure(ctx, { u: u * 0.78, walk: W(e) + k * 2, amp: moving(e) ? 0.6 : 0, bean: 12, body: ['#2E3354', '#3A3F6B', '#2E3354'][k], tie: [GOLD, RED, '#4A7BD1'][k], mood: moodOf(e, e.enraged ? 'angry' : k === 1 ? 'smug' : 'flat'), t: i.t, seed: e.id + k, flash: i.flash, hair: k === 2 ? null : sideParting,
        armR: k === 1 ? [-1.2, -1.5] : [0.8, 0.6] });
      ctx.save(); pen(ctx, 1.1 * u); if (k !== 1) box(ctx, f.hand.x - 2 * u, f.hand.y, 9 * u, 7 * u, '#7A5236'); else { pen(ctx, 1.6 * u, '#3F7A3A'); ctx.beginPath(); ctx.moveTo(f.hand.x - 4 * u, f.hand.y - 2 * u); ctx.lineTo(f.hand.x, f.hand.y - 6 * u); ctx.lineTo(f.hand.x + 3 * u, f.hand.y - 3 * u); ctx.lineTo(f.hand.x + 8 * u, f.hand.y - 12 * u); ctx.stroke(); } ctx.restore();
      ctx.restore();
    });
    txt(ctx, 'Q' + (1 + Math.floor(i.t / 3) % 4) + ' looks strong', 0, -30 * u, Math.max(7, 5 * u), '#3F7A3A');
  };
  E.boss_mayor = function (ctx, e, i) { // The Mayor: turns up anywhere there's a ribbon to cut
    var u = i.size / 62; var aim = atkPhase(e); var snip = Math.abs(Math.sin(i.t * 4));
    if (e.blinking || e.blinkT > 0) puff(ctx, 0, 0, 10 * u, 0.7);
    var f = figure(ctx, { u: u, walk: W(e), amp: moving(e) ? 0.6 : 0, bean: 14, body: '#2E3354', mood: moodOf(e, e.enraged ? 'angry' : 'grin'), t: i.t, seed: e.id, flash: i.flash,
      hat: function (c, h) { c.save(); pen(c, 1.3 * u); box(c, h.x - h.r * 0.7, h.y - h.r * 2.1, h.r * 1.4, h.r * 1.3, INK); ln(c, h.x - h.r * 1.1, h.y - h.r * 0.8, h.x + h.r * 1.1, h.y - h.r * 0.8, 0); c.restore(); },
      armR: [0.1 - aim * 0.3, -0.2], armL: [0.9, 0.6] });
    // the sash
    ctx.save(); pen(ctx, 3 * u, '#D9483B'); ln(ctx, f.neck.x - 5 * u, f.neck.y + 2 * u, f.hip.x + 5 * u, f.hip.y - 2 * u, 0.1); ctx.restore();
    txt(ctx, 'MAYOR', f.hip.x, f.hip.y - 6 * u, Math.max(5, 3.4 * u), '#FFFFFF', -0.6);
    // giant ceremonial scissors
    ctx.save(); ctx.translate(f.hand.x, f.hand.y); pen(ctx, 1.6 * u, GOLD);
    ln(ctx, 0, 0, 30 * u, -4 * u - snip * 4 * u, 0); ln(ctx, 0, 0, 30 * u, 4 * u + snip * 4 * u, 0);
    pen(ctx, 1.6 * u); circ(ctx, -3 * u, -2 * u, 3 * u); circ(ctx, -3 * u, 3 * u, 3 * u);
    if (aim > 0) { ctx.globalAlpha = aim; pen(ctx, 1.4 * u, RED); ln(ctx, 30 * u, 0, 60 * u, 0, 0); }
    ctx.restore();
    txt(ctx, 'a few words', f.head.x + 8 * u, f.head.y - 16 * u, Math.max(7, 5 * u));
  };
  // ---- parts (on the branches) -------------------------------------------------------------------------------
  // drawn at the slot, pointing along +x. info.lvl 1-3 (3 = evolved), info.recoil (negative just after a shot), info.firing
  var Pt = {};
  function trimCol(i) { return i.lvl >= 3 ? GOLD : INK; }
  Pt.cannon = function (ctx, p, i) { // acorn slingshot
    var pull = -i.recoil * 0.6; ctx.save(); pen(ctx, 2, trimCol(i));
    ln(ctx, -8, 0, 4, 0, 0.2); ln(ctx, 4, 0, 14, -8, 0.2); ln(ctx, 4, 0, 14, 8, 0.2);
    pen(ctx, 1.2, '#7A5236'); ctx.beginPath(); ctx.moveTo(14, -8); ctx.quadraticCurveTo(6 - pull, 0, 14, 8); ctx.stroke();
    if (!i.firing) acorn(ctx, 9 - pull, 0, 3.5, Math.PI / 2);
    if (i.lvl >= 2) { acorn(ctx, -4, -6, 2.6, 0.3); }
    if (i.lvl >= 3) { squirrel(ctx, -10, 4, 7, i.t, i.firing ? 1 : 0); }
    ctx.restore();
  };
  Pt.shield = function (ctx, p, i) { // a protest sign
    ctx.save(); pen(ctx, 1.8, trimCol(i)); ln(ctx, -6, 0, 10, 0, 0.1);
    ctx.save(); ctx.translate(12, 0); box(ctx, -3, -16, 6, 32, i.lvl >= 3 ? '#FFF4C2' : '#FFFFFF');
    txt(ctx, 'NO', 0, -7, 7, RED, Math.PI / 2); txt(ctx, ':(', 0, 7, 7, INK, Math.PI / 2); ctx.restore();
    ctx.restore();
  };
  Pt.repair = function (ctx, p, i) { // tree sap, collected in a bucket
    ctx.save(); pen(ctx, 1.6, trimCol(i)); box(ctx, -4, -7, 12, 14, '#E9C46A'); ln(ctx, 8, -2, 13, -2, 0);
    var d = (i.t * 1.2) % 1; ctx.fillStyle = '#E2A33B'; ctx.beginPath(); ctx.arc(14 + d * 6, -2, 1.6 + d, 0, TAU); ctx.fill();
    if (i.lvl >= 2) { pen(ctx, 1.2); ln(ctx, -4, 0, 8, 0, 0.1); }
    if (i.lvl >= 3) txt(ctx, '♥', 2, 0, 9, RED);
    ctx.restore();
  };
  Pt.mortar = function (ctx, p, i) { // a bucket of compost, ready to throw
    ctx.save(); pen(ctx, 1.6, trimCol(i)); ctx.rotate(i.firing ? -0.4 : 0);
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(10, -10); ctx.lineTo(8, 10); ctx.lineTo(-4, 8); ctx.closePath(); ctx.fillStyle = '#B0B7C3'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6B4A2E'; ctx.beginPath(); ctx.ellipse(2, -9, 8, 2.5, -0.1, 0, TAU); ctx.fill();
    if (i.lvl >= 3) { pen(ctx, 1.2); for (var k = 0; k < 3; k++) circ(ctx, 2 + k * 4, -12 - k, 1.6, '#6B4A2E'); }
    ctx.restore();
  };
  Pt.zapper = function (ctx, p, i) { // Gary, a squirrel who has agreed to nothing
    ctx.save(); squirrel(ctx, 4, 2, i.lvl >= 3 ? 12 : 10, i.t, i.firing ? 1 : 0);
    if (i.lvl >= 3) { squirrel(ctx, -8, -8, 7, i.t + 1, 0, '#9C6B44'); squirrel(ctx, -8, 10, 7, i.t + 2, 0, '#A9784F'); }
    if (i.firing) { ctx.save(); pen(ctx, 1, INK); txt(ctx, '!', 14, -14, 9); ctx.restore(); }
    ctx.restore();
  };
  Pt.laser = function (ctx, p, i) { // a magnifying glass, angled at the sun
    ctx.save(); pen(ctx, 1.8, trimCol(i)); ln(ctx, -8, 0, 6, 0, 0.1); circ(ctx, 14, 0, i.lvl >= 3 ? 11 : 8, 'rgba(200,230,255,0.6)');
    if (i.firing) { ctx.fillStyle = 'rgba(255,230,120,0.9)'; ctx.beginPath(); ctx.arc(14, 0, 3, 0, TAU); ctx.fill(); }
    ctx.restore();
  };
  Pt.flak = function (ctx, p, i) { // a bag of acorns, thrown by the handful
    ctx.save(); pen(ctx, 1.6, trimCol(i)); ctx.beginPath(); ctx.moveTo(-6, -8); ctx.quadraticCurveTo(-10, 8, 2, 9); ctx.quadraticCurveTo(10, 8, 8, -6); ctx.closePath(); ctx.fillStyle = '#E9DDC5'; ctx.fill(); ctx.stroke();
    for (var k = 0; k < (i.lvl >= 3 ? 5 : 3); k++) acorn(ctx, 9 + k * 3 - i.recoil * 0.2, -6 + k * 3, 2.4, k);
    ctx.restore();
  };
  Pt.magnet = function (ctx, p, i) { // a donation jar
    ctx.save(); pen(ctx, 1.6, trimCol(i)); box(ctx, -6, -8, 14, 16, 'rgba(220,240,255,0.7)'); box(ctx, -7, -10, 16, 3, '#B0B7C3');
    for (var k = 0; k < 3; k++) circ(ctx, -2 + k * 4, 4 - (k % 2) * 3, 1.8, GOLD);
    txt(ctx, 'TIPS', 1, -2, 5); if (i.lvl >= 3) txt(ctx, '★', 13, -10, 8, GOLD);
    ctx.restore();
  };
  Pt.frost = function (ctx, p, i) { // wind chimes (they find them unbearable)
    ctx.save(); pen(ctx, 1.4, trimCol(i)); ln(ctx, -6, 0, 4, 0, 0.1); ln(ctx, 4, -10, 4, 10, 0.1);
    for (var k = 0; k < (i.lvl >= 3 ? 5 : 4); k++) { var y = -8 + k * 5; var sw = Math.sin(i.t * 6 + k) * 2; ln(ctx, 4, y, 9 + sw, y, 0); box(ctx, 9 + sw, y - 1.2, 6 + k, 2.4, '#C8D6E5'); }
    if (i.firing) { ctx.save(); ctx.globalAlpha = 0.7; txt(ctx, '♪', 22, -6, 8); txt(ctx, '♫', 24, 6, 7); ctx.restore(); }
    ctx.restore();
  };
  Pt.drone = function (ctx, p, i) { // a pigeon nest
    ctx.save(); pen(ctx, 1.3, trimCol(i)); oval(ctx, 0, 4, 10, 4, 0, '#B08860'); for (var k = -8; k <= 8; k += 4) ln(ctx, k, 2, k + 3, 7, 0.4);
    oval(ctx, 2, -2, 5, 4, 0, '#C8CCD8'); circ(ctx, 6, -6, 2.6, '#C8CCD8'); dot(ctx, 7, -6.5, 0.6); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(8.5, -6); ctx.lineTo(11, -5.5); ctx.lineTo(8.5, -5); ctx.fill();
    ctx.restore();
  };
  Pt.saw = function (ctx, p, i) { // a bramble that whirls on its stalk
    ctx.save(); pen(ctx, 1.4, '#3F7A3A'); ln(ctx, -6, 0, 8, 0, 0.3); ctx.translate(12, 0); ctx.rotate(i.t * 8);
    var R = i.lvl >= 3 ? 12 : 9; circ(ctx, 0, 0, R * 0.6, '#9CC27A');
    for (var k = 0; k < 9; k++) { var a = k * TAU / 9; ln(ctx, Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, Math.cos(a + 0.2) * R, Math.sin(a + 0.2) * R, 0); }
    dot(ctx, R * 0.2, -R * 0.1, 1.8, RED);
    ctx.restore();
  };
  Pt.quake = function (ctx, p, i) { // a megaphone
    ctx.save(); pen(ctx, 1.8, trimCol(i)); ctx.translate(i.recoil * 0.2, 0);
    ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(10, -9); ctx.lineTo(10, 9); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.stroke();
    box(ctx, -10, -3, 5, 6, RED);
    if (i.firing) { ctx.save(); ctx.globalAlpha = 0.8; for (var k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(10, 0, k * 5, -0.6, 0.6); ctx.stroke(); } ctx.restore(); }
    ctx.restore();
  };
  Pt.booster = function (ctx, p, i) { // a thermos of coffee
    ctx.save(); pen(ctx, 1.6, trimCol(i)); ctx.rotate(Math.PI / 2); box(ctx, -5, -10, 10, 18, i.lvl >= 3 ? '#C0392B' : '#3F7A3A'); box(ctx, -4, -13, 8, 3, '#B0B7C3');
    ctx.globalAlpha = 0.6; for (var k = 0; k < 2; k++) ln(ctx, -2 + k * 4, -15, -1 + k * 4 + Math.sin(i.t * 5 + k) * 2, -22, 0.8);
    ctx.restore();
  };
  Pt.sentry = function (ctx, p, i) { // a friend in a deckchair with a slingshot (out in the field)
    ctx.save(); ctx.rotate(-Math.atan2(0, 1)); pen(ctx, 1.4);
    ctx.save(); ctx.rotate(Math.PI / 2); // stand them upright-ish on the ground
    ctx.restore();
    ctx.fillStyle = '#E07A3F'; ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(-4, -4); ctx.lineTo(6, 10); ctx.closePath(); ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke();
    figure(ctx, { u: 0.55, sit: true, mood: i.firing ? 'grin' : 'flat', t: i.t, armR: [0, -0.2], hat: i.lvl >= 3 ? cap(GOLD) : beanie('#4A7BD1') });
    ln(ctx, 10, -4, 16, -8, 0.2); ln(ctx, 10, -4, 16, 0, 0.2);
    ctx.restore();
  };
  Pt.mine = function (ctx, p, i) { // a wasp nest in the grass
    ctx.save(); pen(ctx, 1.4); oval(ctx, 0, 0, 8, 10, 0, '#D8C9A3'); for (var k = -6; k <= 6; k += 4) ln(ctx, -7, k, 7, k, 0.3);
    dot(ctx, 0, 4, 1.8);
    for (var j = 0; j < (i.lvl >= 3 ? 4 : 2); j++) { var a = i.t * 4 + j * 2; dot(ctx, Math.cos(a) * 13, Math.sin(a * 1.3) * 10, 1.6, GOLD); }
    ctx.restore();
  };
  Pt.barricade = function (ctx, p, i) { // a hammock strung across the path
    ctx.save(); pen(ctx, 1.8); ln(ctx, 0, -18, 0, -24, 0); ln(ctx, 0, 18, 0, 24, 0);
    circ(ctx, 0, -24, 3, '#8A5A3B'); circ(ctx, 0, 24, 3, '#8A5A3B');
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(9 + Math.sin(i.t * 2) * 2, 0, 0, 18); ctx.fillStyle = '#E9C46A'; ctx.fill(); ctx.stroke();
    if (i.lvl >= 3) for (var k = -12; k <= 12; k += 6) ln(ctx, 5, k, 10, k, 0);
    ctx.restore();
  };
  Pt.rocket = function (ctx, p, i) { // a pinecone trebuchet
    var sw = i.firing ? -1.1 : 0.6;
    ctx.save(); pen(ctx, 1.6, trimCol(i)); box(ctx, -8, -6, 16, 12, WOOD); ln(ctx, 0, -6, 0, -14, 0.1);
    ctx.save(); ctx.translate(0, -12); ctx.rotate(sw); ln(ctx, -10, 0, 14, 0, 0.1); if (!i.firing) { ctx.fillStyle = '#7A5236'; oval(ctx, 16, 0, 3, 4.5, 0, '#7A5236'); } ctx.restore();
    if (i.lvl >= 3) txt(ctx, '×5', 10, 8, 7, GOLD);
    ctx.restore();
  };
  Pt.grav = function (ctx, p, i) { // a very persuasive pamphlet
    ctx.save(); pen(ctx, 1.4, trimCol(i)); ln(ctx, -6, 0, 4, 0, 0.1);
    ctx.save(); ctx.translate(12, 0); ctx.rotate(Math.sin(i.t * 2) * 0.1);
    box(ctx, -6, -9, 6, 18, '#FFFFFF'); box(ctx, 0, -9, 6, 18, '#DDEFD0'); txt(ctx, '?', -3, 0, 8); txt(ctx, '!', 3, 0, 8, '#3F7A3A');
    if (i.lvl >= 3) box(ctx, 6, -9, 6, 18, '#FFFFFF');
    ctx.restore(); ctx.restore();
  };
  Pt.flame = function (ctx, p, i) { // a beehive (the bees are on side)
    ctx.save(); pen(ctx, 1.4, trimCol(i));
    for (var k = 0; k < 4; k++) oval(ctx, 4, -6 + k * 4, 10 - Math.abs(k - 1.5) * 2, 2.6, 0, '#E9C46A');
    dot(ctx, 12, 2, 1.8);
    var n = i.firing ? (i.lvl >= 3 ? 6 : 4) : 2;
    for (var j = 0; j < n; j++) { var a = i.t * 5 + j * 1.7; var r = 16 + Math.sin(i.t * 7 + j) * 5 + (i.firing ? 8 : 0); dot(ctx, Math.cos(a * 0.5) * 4 + r, Math.sin(a) * 9, 1.7, '#2D2A1F'); dot(ctx, Math.cos(a * 0.5) * 4 + r - 1, Math.sin(a) * 9 - 1, 0.9, GOLD); }
    ctx.restore();
  };
  Pt.boomer = function (ctx, p, i) { // a frisbee, held up and ready
    ctx.save(); pen(ctx, 1.6, trimCol(i)); ln(ctx, -6, 0, 6, 0, 0.1); oval(ctx, 12, 0, 6, 9, 0, i.lvl >= 3 ? GOLD : '#E2607E'); oval(ctx, 12, 0, 2.5, 4, 0); ctx.restore();
  };
  Pt.reso = function (ctx, p, i) { // a bongo that goes off on every PERFECT
    ctx.save(); pen(ctx, 1.6, trimCol(i)); var pu = i.firing ? 1.2 : 1;
    oval(ctx, 0, 0, 8 * pu, 8 * pu, 0, WOOD); circ(ctx, 0, 0, 6 * pu, '#F6EBD3'); if (i.lvl >= 3) { oval(ctx, 12, 6, 6, 6, 0, WOOD); circ(ctx, 12, 6, 4.4, '#F6EBD3'); }
    ctx.restore();
  };
  Pt.ricochet = function (ctx, p, i) { // a bouncy ball
    var b = Math.abs(Math.sin(i.t * 6)) * 5; ctx.save(); pen(ctx, 1.6, trimCol(i)); ln(ctx, -6, 0, 6, 0, 0.1); circ(ctx, 12 + b, 0, 5, i.lvl >= 3 ? GOLD : '#4AB3D1'); ln(ctx, 9 + b, -2, 15 + b, 2, 0.3); ctx.restore();
  };
  Pt.acid = function (ctx, p, i) { // a bag of chips. The gulls do the rest.
    ctx.save(); pen(ctx, 1.4, trimCol(i)); box(ctx, -4, -8, 12, 16, '#F4D35E'); txt(ctx, 'CHIPS', 2, 0, 4.5, RED, Math.PI / 2);
    var gx = 16 + Math.sin(i.t * 3) * 4; pen(ctx, 1.4); ctx.beginPath(); ctx.moveTo(gx - 6, -2); ctx.quadraticCurveTo(gx - 3, -6, gx, -2); ctx.quadraticCurveTo(gx + 3, -6, gx + 6, -2); ctx.stroke();
    ctx.restore();
  };
  Pt.metro = function (ctx, p, i) { // a tambourine
    ctx.save(); pen(ctx, 1.6, trimCol(i)); var j = i.firing ? 2 : 0; circ(ctx, 6, 0, 9, '#F6EBD3'); for (var k = 0; k < 6; k++) { var a = k * TAU / 6 + j * 0.1; circ(ctx, 6 + Math.cos(a) * 9, Math.sin(a) * 9, 1.8, GOLD); } ctx.restore();
  };
  Pt.rail = function (ctx, p, i) { // a long pointy stick
    ctx.save(); pen(ctx, 2, trimCol(i)); ln(ctx, -8 + i.recoil * 0.3, 0, 22 + i.recoil * 0.3, 0, 0.2); ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(26 + i.recoil * 0.3, 0); ctx.lineTo(20 + i.recoil * 0.3, -3); ctx.lineTo(20 + i.recoil * 0.3, 3); ctx.closePath(); ctx.fill();
    if (i.lvl >= 3) { pen(ctx, 1, GOLD); ln(ctx, -4, -3, 2, -3, 0); ln(ctx, -4, 3, 2, 3, 0); }
    ctx.restore();
  };
  Pt.pylon = function (ctx, p, i) { // a small wind turbine (in the field)
    ctx.save(); pen(ctx, 1.6, trimCol(i)); ln(ctx, 0, 12, 0, -8, 0.1); ctx.translate(0, -8); ctx.rotate(i.t * (i.firing ? 9 : 3));
    for (var k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.ellipse(7, 0, 7, 1.8, 0, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.stroke(); }
    dot(ctx, 0, 0, 1.8);
    ctx.restore();
  };

  // ---- plug into the theme ---------------------------------------------------------------------------------
  var TH = window.RIG_THEME = window.RIG_THEME || {};
  TH.enemies = TH.enemies || {}; TH.parts = TH.parts || {};
  function wrapE(fn) { return function (ctx, e, info) { setBoil(info.t || 0); try { fn(ctx, e, info); } catch (err) { /* keep the game running */ } }; }
  function wrapP(fn) { return function (ctx, p, info) { setBoil(info.t || 0); try { fn(ctx, p, info); } catch (err) { /* keep the game running */ } }; }
  Object.keys(E).forEach(function (id) { TH.enemies[id] = TH.enemies[id] || {}; TH.enemies[id].draw = wrapE(E[id]); });
  Object.keys(Pt).forEach(function (id) { TH.parts[id] = TH.parts[id] || {}; TH.parts[id].draw = wrapP(Pt[id]); });

  // ---- the title screen: the tree from the side ----------------------------------------------------------
  // About 420 wide and 380 tall, centred on 0,0 with the ground at y = +150. bt = beats since start (fractional).
  // look (optional, the chosen tree): { leaf, leafD, trunk, w (trunk width), deco, small } (see TITLE_LOOK in rig.js)
  function titleScene(ctx, t, bt, look) {
    setBoil(t);
    var L = look || {};
    var leafC = L.leaf || LEAF, leafDC = L.leafD || LEAFD, trunkC = L.trunk || WOOD, tw = L.w || 1;
    var beat = bt % 1, onBeat = Math.max(0, 1 - beat * 4); // 1 right on the beat, fading fast
    var GY = 112;
    ctx.save();
    // ground and grass
    pen(ctx, 2.2); ln(ctx, -210, GY, 210, GY + 2, 2);
    [-180, -140, 120, 175, -60, 55].forEach(function (x, i) { pen(ctx, 1.4); ln(ctx, x, GY, x - 3, GY - 7 - (i % 2) * 3, 0.2); ln(ctx, x + 3, GY, x + 5, GY - 8, 0.2); });
    // trunk
    pen(ctx, 2.6);
    ctx.beginPath(); ctx.moveTo(-24 * tw, GY + 1); ctx.quadraticCurveTo((-12 + jit(1, 2) * 3) * tw, 50, -14 * tw, -30); ctx.lineTo(14 * tw, -30); ctx.quadraticCurveTo((12 + jit(3, 4) * 3) * tw, 50, 26 * tw, GY + 1); ctx.closePath();
    ctx.fillStyle = trunkC; ctx.fill(); ctx.stroke();
    if (L.deco === 'bamboo') { pen(ctx, 1.6); [88, 58, 28, -2].forEach(function (y) { ln(ctx, -15 * tw, y, 15 * tw, y + 1, 0.3); }); } // segments
    else {
      pen(ctx, 1.3); ln(ctx, -6, 95, -4, 60, 1); ln(ctx, 6, 40, 5, 0, 1); ln(ctx, -3, 20, -5, -10, 1);
      ctx.beginPath(); ctx.ellipse(4, 72, 4, 6, 0, 0, TAU); ctx.stroke(); // a knot
    }
    if (L.deco === 'patches') { [[-8, 80, '#B8C2A6'], [7, 50, '#D9A982'], [-6, 10, '#9FAFA0']].forEach(function (q) { pen(ctx, 1); oval(ctx, q[0] * tw, q[1], 6, 10, 0.2, q[2]); }); }
    if (L.deco === 'scorch') { pen(ctx, 2.2); ctx.beginPath(); ctx.moveTo(2, -26); ctx.lineTo(-6, 0); ctx.lineTo(4, 22); ctx.lineTo(-4, 50); ctx.lineTo(3, 70); ctx.lineTo(-2, 70); ctx.lineTo(-9, 50); ctx.lineTo(-1, 22); ctx.lineTo(-11, 0); ctx.lineTo(-3, -26); ctx.closePath(); ctx.fillStyle = '#3D3B4A'; ctx.fill(); ctx.stroke(); }
    // branches
    pen(ctx, 6, INK); ln(ctx, -4, -10, -78, -62, 1); ln(ctx, 4, -16, 84, -70, 1);
    pen(ctx, 3.6, WOOD); ln(ctx, -4, -10, -78, -62, 1); ln(ctx, 4, -16, 84, -70, 1);
    // canopy: outlines first, then fills, so it reads as one cloud of leaves
    var blobs = L.small ? [[-60, -96, 34], [62, -104, 32], [0, -150, 38], [-28, -70, 26], [34, -72, 24]] // the Bonsai: separate cloud pads
      : L.deco === 'flat' ? [[0, -112, 54], [-70, -100, 40], [72, -104, 40], [-120, -94, 26], [122, -96, 26]] // the Baobab: a flat, sparse top
        : [[0, -120, 72], [-66, -92, 50], [68, -100, 52], [-34, -168, 48], [38, -166, 46], [0, -66, 40], [-92, -128, 34], [96, -138, 32]];
    var sway = Math.sin(t * 0.9) * 2;
    if (L.deco === 'strands' || L.deco === 'roots') { // the Willow's strands and the Banyan's roots hang down behind the leaves
      for (var s = 0; s < 15; s++) {
        var sx = -126 + s * 18 + sway, sy = -96 + Math.abs(s - 7) * 3;
        if (L.deco === 'roots') { if (s % 2) continue; pen(ctx, 1.6, '#7A5236'); ln(ctx, sx, sy, sx + jit(s, 1) * 4, s % 4 ? sy + 70 + (s % 3) * 20 : GY, 0.5); }
        else { var sw = Math.sin(t * 1.1 + s * 0.7) * 5; pen(ctx, 2.8); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + sw * 0.4, sy + 50, sx + sw, sy + 92 + (s % 3) * 12); ctx.stroke(); pen(ctx, 1.6, leafDC); ctx.stroke(); }
      }
    }
    pen(ctx, 5); blobs.forEach(function (b) { circ(ctx, b[0] + sway, b[1], b[2]); });
    ctx.lineWidth = 0.01; blobs.forEach(function (b) { ctx.beginPath(); ctx.arc(b[0] + sway, b[1], b[2] * 0.985, 0, TAU); ctx.fillStyle = leafC; ctx.fill(); });
    var spots = [[-40, -130], [20, -110], [-10, -175], [55, -150], [-70, -95], [70, -95], [0, -80]];
    if (L.small || L.deco === 'flat') spots = blobs.map(function (b) { return [b[0], b[1]]; });
    pen(ctx, 1.4, leafDC); spots.forEach(function (p, i) { ctx.beginPath(); ctx.arc(p[0] + sway, p[1], 9, 0.3 + i, 2.2 + i); ctx.stroke(); });
    titleDeco(ctx, L.deco, spots, sway, t);
    // the platform, hung from the branches
    pen(ctx, 1.4); ln(ctx, -46, -30, -40, -78, 0.5); ln(ctx, 46, -30, 42, -82, 0.5);
    pen(ctx, 2.2); box(ctx, -50, -32, 100, 8, WOOD);
    pen(ctx, 1); [-25, 0, 25].forEach(function (x) { ln(ctx, x, -32, x, -24, 0.1); });
    // the protester, nodding on the beat, holding a sign
    var nod = onBeat * 0.08;
    var u = 1.45;
    ctx.save(); ctx.translate(-6, -32 - 22 * u - onBeat * 1.5);
    var f = figure(ctx, { u: u, amp: 0, lean: nod, mood: 'flat', t: t, seed: 3, hat: beanie('#3F7A3A'), armR: [-Math.PI / 2 + 0.35, -Math.PI / 2 - 0.05], armL: [Math.PI / 2 + 0.6, Math.PI / 2 + 0.3] });
    // the sign
    pen(ctx, 2); ln(ctx, f.hand.x, f.hand.y + 6, f.hand.x + 1, f.hand.y - 30, 0.2);
    ctx.save(); ctx.translate(f.hand.x + 1, f.hand.y - 42); ctx.rotate(-0.05 + Math.sin(t * 1.3) * 0.03);
    pen(ctx, 2); box(ctx, -30, -14, 60, 26, '#FFFFFF');
    txt(ctx, 'NO THANK', 0, -6, 9.5, INK); txt(ctx, 'YOU', 0, 5, 9.5, RED);
    ctx.restore();
    ctx.restore();
    // Gary, on the right branch, unimpressed
    squirrel(ctx, 78, -80, 13, t, 0);
    // the drum circle at the foot of the tree: three friends, sitting, playing along
    [[-128, 1, 0], [-72, 1, 1], [84, -1, 2]].forEach(function (d) {
      var x = d[0], dir = d[1], k = d[2];
      var hit = (Math.floor(bt) + k) % 2 === 0 ? onBeat : 0;
      ctx.save(); ctx.translate(x, GY - 22 * 1.3 + 12); ctx.scale(dir * 1.3, 1.3);
      var hats = [beanie('#D9A21F'), cap('#3B7FB8'), null];
      var fr = figure(ctx, { u: 0.95, amp: 0, sit: true, lean: onBeat * 0.1, mood: k === 1 ? 'smile' : 'flat', t: t, seed: k * 5 + 1, hat: hats[k] || undefined, hair: k === 2 ? bun : undefined,
        armR: [0.55 - hit * 0.5, 1.2 - hit * 0.6], armL: [0.75 + (onBeat - hit) * 0.4, 1.3] });
      pen(ctx, 1.6); oval(ctx, 16, 6, 7, 9, 0, '#C98B4E'); oval(ctx, 16, -2.5, 7, 2.4, 0, '#F4E6C8');
      if (hit > 0.5) { pen(ctx, 1.1); ln(ctx, 10, -12, 7, -17, 0.1); ln(ctx, 16, -14, 16, -20, 0.1); ln(ctx, 22, -12, 25, -17, 0.1); }
      void fr;
      ctx.restore();
    });
    // a logger at the edge with a clipboard, early, waiting for the afternoon
    ctx.save(); ctx.translate(178, GY - 22 * 1.45); ctx.scale(-1, 1);
    var lg = figure(ctx, { u: 1.45, amp: 0, bean: 9, body: '#D9483B', mood: 'flat', t: t, seed: 9, hat: hardHat(), hair: beard,
      armR: [0.9, -0.6], armL: [Math.PI / 2 + 0.2, Math.PI / 2] });
    pen(ctx, 1.4); box(ctx, lg.hand.x - 2, lg.hand.y - 12, 11, 14, '#FFFFFF'); ln(ctx, lg.hand.x, lg.hand.y - 7, lg.hand.x + 7, lg.hand.y - 7, 0.1); ln(ctx, lg.hand.x, lg.hand.y - 3, lg.hand.x + 6, lg.hand.y - 3, 0.1);
    ctx.restore();
    // a falling leaf now and then
    var lf = (t * 0.25) % 1;
    ctx.save(); ctx.translate(-120 + lf * 150 + Math.sin(t * 2) * 14, -60 + lf * 200); ctx.rotate(Math.sin(t * 3) * 0.8);
    pen(ctx, 1.2); oval(ctx, 0, 0, 5, 2.6, 0, LEAFD); ctx.restore();
    ctx.restore();
  }

  // the chosen tree's own bits on the title canopy (apples, baubles, blossom...): a few marks, drawn after the leaves
  function titleDeco(ctx, d, spots, sway, t) {
    if (!d) return;
    spots.forEach(function (p, i) {
      var x = p[0] + sway + 14, y = p[1] + 8;
      if (d === 'acorns') { if (i % 2 === 0) acorn(ctx, x, y, 8, 0.3); }
      else if (d === 'apples') { pen(ctx, 1.3); circ(ctx, x, y, 7, RED); dot(ctx, x + 2, y - 2, 1.8, '#FFFFFF'); }
      else if (d === 'baubles') { pen(ctx, 1.3); circ(ctx, x, y, 6.5, [RED, GOLD, '#4A7BD1'][i % 3]); ln(ctx, x, y - 6.5, x, y - 11, 0.1); }
      else if (d === 'blossom') { for (var k = 0; k < 4; k++) dot(ctx, x + Math.cos(k * 1.7 + i) * 7, y + Math.sin(k * 1.7 + i) * 6, 3.2, k ? '#9B6FD0' : '#7C4FB8'); }
      else if (d === 'berries') { dot(ctx, x, y, 3.8, '#D3352E'); dot(ctx, x + 7, y + 4, 3.2, '#D3352E'); dot(ctx, x + 1, y - 1, 1.1, '#FFFFFF'); }
      else if (d === 'fans') { pen(ctx, 1); for (var j = 0; j < 2; j++) { var fx = x + j * 9, fa = -1.2 + j; ctx.beginPath(); ctx.moveTo(fx, y); ctx.arc(fx, y, 9, fa - 0.7, fa + 0.7); ctx.closePath(); ctx.fillStyle = j ? '#FFF0B8' : '#E3B23C'; ctx.fill(); ctx.stroke(); } }
      else if (d === 'spines' || d === 'tufts') { pen(ctx, 1.4); for (var q = 0; q < 4; q++) { var a = q * 1.6 + i; ln(ctx, x + Math.cos(a) * 6, y + Math.sin(a) * 6, x + Math.cos(a) * 13, y + Math.sin(a) * 13, 0); } }
      else if (d === 'needles' || d === 'gum') { pen(ctx, 1.2); ln(ctx, x - 8, y + 4, x + 8, y - 4, 0.3); ln(ctx, x - 6, y - 5, x + 6, y + 5, 0.3); }
      else if (d === 'bamboo') { pen(ctx, 1); oval(ctx, x, y, 12, 3, -0.5, '#7FB45A'); }
    });
    if (d === 'baubles') { ctx.save(); ctx.setLineDash([6, 5]); pen(ctx, 2.4, GOLD); ctx.beginPath(); ctx.moveTo(-90 + sway, -110); ctx.quadraticCurveTo(0 + sway, -70, 90 + sway, -120); ctx.stroke(); ctx.restore(); }
    if (d === 'blossom') { for (var b = 0; b < 9; b++) { var ph = (t * 0.18 + b * 0.11) % 1; pen(ctx, 0.8, 'rgba(35,38,77,0.5)'); oval(ctx, -150 + b * 37 + Math.sin(t + b) * 6, -60 + ph * 170, 3, 1.8, t + b, '#C2A6EA'); } } // blossom drifting down
    if (d === 'scorch') { pen(ctx, 2.2); ln(ctx, 40 + sway, -200, 58 + sway, -228, 0.6); ln(ctx, 50 + sway, -214, 66 + sway, -212, 0.3); ln(ctx, -50 + sway, -196, -70 + sway, -222, 0.6); }
  }

  // shared kit for the tree, the protester, the drum circle and the paper world (used from rig.js)
  window.STICK = { titleScene: titleScene, INK: INK, PAPER: PAPER, LEAF: LEAF, LEAFD: LEAFD, WOOD: WOOD, GOLD: GOLD, RED: RED, HIVIS: HIVIS,
    setBoil: setBoil, jit: jit, pen: pen, ln: ln, limb: limb, circ: circ, oval: oval, box: box, dot: dot, txt: txt, face: face, figure: figure,
    squirrel: squirrel, acorn: acorn, puff: puff, beanie: beanie, cap: cap, tuft: tuft, bun: bun, hardHat: hardHat, E: E };
})();
