// Tree's Company: forest test (2026-12-04). A zoomed-out map: the tree stands at the edge (bottom on a phone held
// upright, left on a wide screen), the logging company walks in from the far side, and every tap on the beat plants
// something where you tap. Only the songs and the beat clock come from the main game (js/audio.js, rig/music.js).
//
// World coordinates: u runs across the map (0..WU), v runs from the logging company (0) to the tree (WV).
(function () {
  'use strict';
  const INK = '#23264D', PAPER = '#FBFAF4', GREEN = '#3F7A3A', LEAF = '#7DAE5A', LEAF2 = '#5E9246', GOLD = '#FFC24A', RED = '#D9483B', VEST = '#F08A24';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const $ = (id) => document.getElementById(id);

  // ---- rhythm: the main game's clock (what the player hears now) ----
  const M = window.RigMusic;
  let syncOffset = 0;
  try { syncOffset = (+localStorage.getItem('sitin_sync') || 0) / 1000; } catch (e) { /* none */ }
  const RT = () => { try { return M.now() - M.latency() - syncOffset; } catch (e) { return performance.now() / 1000; } };
  const BL = () => { try { return M.beatLen(); } catch (e) { return 0.5; } };
  const PERFECT = 0.09, GOOD = 0.17; // seconds either side of the beat

  // ---- tuning ----
    const MAX_PLANTS = 30;
  const YARD = 52; // the logging company's yard (above the dashed line): nothing grows there
  const TYPES = {
    intern: { hp: 1, speed: 23, chop: 1, saw: 0.6, h: 7 },
    doug: { hp: 6, speed: 12, chop: 3, saw: 2, h: 9.5 },
    harvester: { hp: 60, speed: 6.5, chop: 99, saw: 8, h: 14 }
  };
  const SAP = { range: [0, 40, 50, 62], shots: [0, 1, 1, 2], hp: [0, 4, 6, 9] };
  const SHRUB_HP = [0, 10, 16, 24];

  // ---- screen ----
  const cv = $('c'); const cx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, S = 1, land = false, WU = 360, WV = 640, offA = 0, offL = 0;
  let paper = null;
  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    land = W > H * 1.1;
    const across = land ? H : W, along = land ? W : H;
    WU = 360; S = across / WU; WV = clamp(along / S, 560, 820); S = Math.min(across / WU, along / WV);
    offA = (across - WU * S) / 2; offL = (along - WV * S) / 2;
    makePaper();
  }
  function sx(u, v) { return land ? offL + (WV - v) * S : offA + u * S; }
  function sy(u, v) { return land ? offA + u * S : offL + v * S; }
  function toWorld(x, y) { return land ? { u: (y - offA) / S, v: WV - (x - offL) / S } : { u: (x - offA) / S, v: (y - offL) / S }; }

  // the paper, the road the company comes in on, and its site office (drawn once per resize)
  function makePaper() {
    paper = document.createElement('canvas'); paper.width = cv.width; paper.height = cv.height;
    const p = paper.getContext('2d'); p.scale(dpr, dpr);
    p.fillStyle = PAPER; p.fillRect(0, 0, W, H);
    p.strokeStyle = 'rgba(35,38,77,0.07)'; p.lineWidth = 1;
    for (let i = 0; i < 260; i++) { // pencil grass
      const u = rand(0, WU), v = rand(30, WV - 20), x = sx(u, v), y = sy(u, v);
      p.beginPath(); p.moveTo(x, y); p.lineTo(x + rand(-1.5, 1.5) * S, y - rand(2, 4) * S); p.moveTo(x + 1.5 * S, y); p.lineTo(x + rand(0, 3) * S, y - rand(1.5, 3) * S); p.stroke();
    }
    // the company's side: a gravel strip, a site office, a lorry
    p.strokeStyle = 'rgba(35,38,77,0.22)'; p.setLineDash([3, 4]);
    p.beginPath(); p.moveTo(sx(0, YARD), sy(0, YARD)); p.lineTo(sx(WU, YARD), sy(WU, YARD)); p.stroke(); p.setLineDash([]);
    const box = (u, v, w, h, label) => { // drawn upright on screen whichever way the map runs
      const x = sx(u + w / 2, v + h / 2), y = sy(u + w / 2, v + h / 2), bw = w * S, bh = h * S;
      p.fillStyle = '#fff'; p.strokeStyle = INK; p.lineWidth = 1.2;
      p.beginPath(); p.rect(x - bw / 2, y - bh / 2, bw, bh); p.fill(); p.stroke();
      if (label) { p.fillStyle = INK; p.font = `600 ${Math.max(7, 6 * S)}px 'Shantell Sans', sans-serif`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(label, x, y); }
    };
    box(14, 30, 70, 16, 'SITE OFFICE');
    box(WU - 92, 32, 52, 13, 'TIMBER CO.');
  }

  // ---- state ----
  let G = null;
  const ORIGIN = () => ({ u: WU / 2, v: WV - 62 });
  function newGame() {
    G = {
      state: 'play', wave: 0, t: 0, tree: { hp: 100, max: 100, hitT: 0 },
      loggers: [], plants: [], shots: [], fx: [], words: [], spawns: [], waveT: 0, breakT: 0,
      lastPh: null, beatN: 0, pulse: 0, notes: [], chartEnd: null, gold: null, streak: 0, best: 0, kos: 0, planted: 0
    };
    nextWave();
  }
  function nextWave() {
    G.wave++; G.waveT = 0; G.spawns = planWave(G.wave); G.state = 'play';
    banner(`Wave ${G.wave}`, G.wave === 1 ? 'tap on the beat to plant' : G.spawns.some((s) => s.type === 'harvester') ? 'they brought a machine' : '');
    try { const boss = G.spawns.some((s) => s.type === 'harvester'); if (!M.playing() || (M.kind() === 'boss') !== boss) M.start(boss ? 'boss' : 'combat'); } catch (e) { /* no music */ }
    $('hud-wave').textContent = `Wave ${G.wave}`;
  }
  function planWave(n) {
    const out = [];
    let left = 60 + n * 55, t = 1.5;
    const gap = Math.max(0.35, 1.2 - n * 0.12);
    while (left > 0) { // groups walk in together from one spot
      const g = Math.min(left, Math.floor(rand(8, 14 + n * 3)));
      const u = rand(24, WU - 24);
      for (let i = 0; i < g; i++) out.push({ t: t + rand(0, 1.4), type: 'intern', u: clamp(u + rand(-16, 16), 6, WU - 6) });
      left -= g; t += rand(gap * 0.6, gap * 1.4);
    }
    for (let i = 0; i < (n >= 2 ? n * 2 - 1 : 0); i++) out.push({ t: rand(3, t), type: 'doug', u: rand(20, WU - 20) });
    if (n >= 4 && n % 2 === 0) for (let i = 0; i < Math.floor(n / 4); i++) out.push({ t: t * (0.4 + i * 0.3), type: 'harvester', u: rand(60, WU - 60) });
    return out.sort((a, b) => a.t - b.t);
  }
  function spawn(s) {
    const d = TYPES[s.type];
    G.loggers.push({ type: s.type, d, u: s.u, v: rand(-10, 40), hp: d.hp, aim: rand(-60, 60), walk: rand(0, TAU), state: 'walk', dead: false, deadT: 0, kx: 0, kv: 0, flip: Math.random() < 0.5 ? -1 : 1, saw: 0 });
  }

  // ---- a grid of loggers for "who is near" questions ----
  const CELL = 24; let grid = new Map();
  function buildGrid() {
    grid = new Map();
    for (const e of G.loggers) { if (e.dead) continue; const k = ((e.u / CELL) | 0) + ((((e.v + 40) / CELL) | 0) << 10); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(e); }
  }
  function near(u, v, r, fn) {
    const c0 = Math.floor((u - r) / CELL), c1 = Math.floor((u + r) / CELL), r0 = Math.floor((v + 40 - r) / CELL), r1 = Math.floor((v + 40 + r) / CELL);
    for (let cy = r0; cy <= r1; cy++) for (let cx2 = c0; cx2 <= c1; cx2++) { const a = grid.get(cx2 + (cy << 10)); if (a) for (const e of a) { const du = e.u - u, dv = e.v - v; if (du * du + dv * dv <= r * r) fn(e, du, dv); } }
  }
  function nearest(u, v, r) { let best = null, bd = 1e9; near(u, v, r, (e, du, dv) => { const d = du * du + dv * dv; if (!e.dead && !e.marked && d < bd) { bd = d; best = e; } }); return best; }

  // ---- the chart: what to tap, bar by bar (like the main game's) ----
  // 8 slots a bar (half beats): x = a note, . = a rest. The rows get busier with the waves.
  const CHART = [
    ['x.x.x.x.', 'x.x.x...', 'x...x.x.', 'x.x...x.', 'x.x.x.x.'],
    ['x.x.xxx.', 'x.xxx.x.', 'x.x.x.xx', 'xx..x.x.', 'x...xxx.', 'x.x...x.'],
    ['xxx.x.x.', 'x.xxx.xx', 'xx.xx.x.', 'x.xxxxx.', 'xxx.xxx.', 'x...xxxx']
  ];
  const chartRow = () => (G.wave <= 1 ? 0 : G.wave <= 3 ? 1 : 2);
  function fillChart(rt) {
    const bl = BL(); let song = ''; try { song = M.track(); } catch (e) { /* none */ }
    if (G.chartEnd == null || G.chartSong !== song) { // the start, or a new song: two beats of room, then bar one
      let ph = 0; try { ph = M.phaseAt(rt); } catch (e) { /* none */ }
      G.notes = G.notes.filter((n) => n.done);
      G.chartEnd = rt + (1 - ph) * bl + bl * 2; G.chartSong = song; G.barN = 0; G.gold = null;
    }
    while (G.chartEnd < rt + bl * 6) {
      const row = CHART[chartRow()];
      const pat = G.barN === 0 ? 'x.x.x.x.' : row[Math.floor(Math.random() * row.length)];
      const half = bl >= 0.42; // quick double beats only where half a beat is long enough to tap
      for (let i = 0; i < 8; i++) if (pat[i] === 'x' && (i % 2 === 0 || half)) G.notes.push({ at: G.chartEnd + (i * bl) / 2, half: i % 2 === 1, done: false });
      G.chartEnd += bl * 4; G.barN++;
    }
    if (!G.gold && G.state === 'play' && rt - (G.goldT || -9) > bl * 6) goldSoon(rt, bl);
    G.notes = G.notes.filter((n) => n.at > rt - 2);
  }
  // a gold seed spot: in front of the group closest to the tree, landing on a whole beat about four beats away,
  // with the three-dot count-in. Tap it on that beat for an oak and a big knock-down.
  function goldSoon(rt, bl) {
    const o = ORIGIN(); let lead = null, bd = 1e9;
    for (const e of G.loggers) if (!e.dead && e.v > YARD) { const d = (e.u - o.u) ** 2 + (e.v - o.v) ** 2; if (d < bd) { bd = d; lead = e; } }
    if (!lead) return;
    const n = G.notes.find((q) => !q.done && !q.half && q.at > rt + bl * 3.5);
    if (!n) return;
    const dist = Math.sqrt(bd) || 1, ahead = Math.min(dist - 20, lead.d.speed * (n.at - rt) * 0.8);
    const u = lead.u + ((o.u - lead.u) / dist) * ahead, v = lead.v + ((o.v - lead.v) / dist) * ahead;
    n.gold = true; G.goldsShown = (G.goldsShown || 0) + 1; G.gold = { u: clamp(u, 12, WU - 12), v: clamp(v, YARD + 12, WV - 30), note: n }; G.goldT = rt;
  }
  if (M) M.onClockShift = (sh) => { if (!G) return; G.notes.forEach((n) => { n.at += sh; }); if (G.chartEnd != null) G.chartEnd += sh; if (G.stumble) G.stumble += sh; if (G.goldT) G.goldT += sh; };

  // ---- taps ----
  function tap(x, y) {
    if (!G || G.state === 'over') return;
    const rt = RT(), bl = BL();
    // the plant stands a little below the finger, so its leaves sit right where you tapped
    let w = toWorld(x, y + 4 * S);
    w.u = clamp(w.u, 4, WU - 4); w.v = clamp(w.v, YARD, WV - 6);
    if (rt < (G.stumble || 0)) return; // still stumbling
    let n = null, nd = 1e9;
    for (const q of G.notes) if (!q.done) { const d = Math.abs(rt - q.at); if (d < nd) { nd = d; n = q; } }
    // no note here (a rest, or too early or late): you stumble, and the next note is lost too. Mashing gets nothing.
    if (!n || nd > GOOD) {
      const nx = G.notes.find((q) => !q.done && q.at > rt);
      if (nx) { nx.done = true; nx.lost = true; G.stumble = nx.at + 0.1; if (nx.gold) loseGold(); } else G.stumble = rt + bl;
      G.streak = 0; streakUi();
      word(w, n && nd < bl * 0.45 ? (rt < n.at ? 'EARLY' : 'LATE') : 'REST', '#8A8FA8');
      G.fx.push({ kind: 'ring', u: w.u, v: w.v, t: 0, life: 0.3, r: 6, col: '#8A8FA8' });
      return;
    }
    n.done = true; n.hit = true;
    const perfect = nd <= PERFECT;
    G.streak = perfect ? G.streak + 1 : 0; G.best = Math.max(G.best, G.streak);
    streakUi();
    try { if (!M.hit(rt, perfect, G.streak)) window.MM.Audio.SFX[perfect ? 'pickup' : 'click'](); } catch (e) { /* no audio */ }
    // the gold spot, on its beat
    if (n.gold && G.gold) {
      const g = G.gold;
      if ((g.u - w.u) ** 2 + (g.v - w.v) ** 2 <= 26 * 26) {
        G.gold = null;
        if (G.plants.length >= MAX_PLANTS) fell(G.plants[0]);
        plant(g.u, g.v, 'sap', 3); burst(g.u, g.v, true, true); word(g, 'GOLD!', GOLD); G.golds = (G.golds || 0) + 1;
        return;
      }
      loseGold();
    }
    // tap on a plant: it grows a step instead
    const on = G.plants.find((p) => (p.u - w.u) ** 2 + (p.v - w.v) ** 2 < 81);
    if (on) { if (on.lvl < 3) { on.lvl++; on.hp = Math.min(on.hp + 3, maxHp(on)); on.grow = 1; } burst(on.u, on.v, perfect); word(on, perfect ? 'PERFECT' : 'GOOD', perfect ? GOLD : GREEN); return; }
    // a full forest: the oldest plant gives way
    if (G.plants.length >= MAX_PLANTS) fell(G.plants[0]);
    plant(w.u, w.v, perfect ? 'sap' : 'shrub', perfect && G.streak > 0 && G.streak % 8 === 0 ? 3 : 1);
    burst(w.u, w.v, perfect);
    word(w, perfect ? (G.streak % 8 === 0 ? 'OAK!' : 'PERFECT') : 'GOOD', perfect ? GOLD : GREEN);
  }
  function loseGold() { if (G.gold) { G.fx.push({ kind: 'ring', u: G.gold.u, v: G.gold.v, t: 0, life: 0.4, r: 20, col: '#C9B68A' }); G.gold = null; } }
  const maxHp = (p) => (p.kind === 'sap' ? SAP.hp[p.lvl] : SHRUB_HP[p.lvl]);
  function plant(u, v, kind, lvl) {
    const p = { u, v, kind, lvl, hp: 0, born: G.t, grow: 1, beats: 0, sway: rand(0, TAU) };
    p.hp = maxHp(p);
    G.plants.push(p); G.planted++;
  }
  // the seed lands hard: people right there go over, the rest get pushed back
  function burst(u, v, perfect, big) {
    const r = big ? 32 : perfect ? 17 : 12;
    let downs = 0; // a perfect seed knocks over the three nearest; everyone else round it gets shoved
    const hit = [];
    near(u, v, r, (e, du, dv) => { if (!e.dead) hit.push([du * du + dv * dv, e, du, dv]); });
    hit.sort((a, b) => a[0] - b[0]);
    hit.forEach(([, e, du, dv]) => {
      const d = Math.hypot(du, dv) || 1;
      if (perfect && downs < (big ? 12 : 3)) { downs++; hurt(e, e.type === 'intern' ? 1 : 2, du / d, dv / d); }
      e.kx += (du / d) * (perfect ? 60 : 40); e.kv += (dv / d) * (perfect ? 60 : 40);
      if (e.state === 'chop') e.state = 'walk';
    });
    G.fx.push({ kind: 'ring', u, v, t: 0, life: big ? 0.55 : 0.35, r, col: perfect ? GOLD : GREEN });
    if (big) G.fx.push({ kind: 'ring', u, v, t: 0, life: 0.4, r: r * 0.6, col: INK });
    G.pulse = Math.max(G.pulse, perfect ? 1 : 0.6);
  }
  function hurt(e, dmg, nu, nv) {
    e.hp -= dmg;
    if (e.hp <= 0 && !e.dead) {
      e.dead = true; e.deadT = 0; e.fall = nu >= 0 ? 1 : -1; G.kos++;
      if (e.type !== 'intern') G.fx.push({ kind: 'ring', u: e.u, v: e.v, t: 0, life: 0.4, r: e.type === 'harvester' ? 40 : 12, col: INK });
      if (e.type === 'harvester') banner('Machine stopped', 'someone has to fill in a form');
    }
  }

  // ---- the beat: saplings and the tree throw ----
  function onBeat() {
    G.beatN++;
    let threw = false;
    const shoot = (u, v, range, n, dmg) => {
      for (let k = 0; k < n; k++) {
        const e = nearest(u, v, range); if (!e) return;
        G.shots.push({ u0: u, v0: v - 4, e, t: 0, dur: 0.22, dmg });
        if (e.type === 'intern') e.marked = true; // next one picks someone else
        threw = true;
      }
    };
    shoot(ORIGIN().u, ORIGIN().v - 10, 70, 1, 1); // the protester
    for (const p of G.plants) {
      p.beats++;
      if (p.kind === 'sap' && (p.beats % 2 === 0)) shoot(p.u, p.v, SAP.range[p.lvl], SAP.shots[p.lvl], 1); // every other beat
      if (p.beats % 8 === 0 && p.lvl < 3) { p.lvl++; p.hp = Math.min(p.hp + 3, maxHp(p)); p.grow = 1; } // grows every two bars it survives
    }
    G.loggers.forEach((e) => { e.marked = false; });
    if (threw) { try { M.tick('pluck'); } catch (e) { /* fine */ } }
  }

  // ---- update ----
  function update(dt) {
    if (!G) return;
    G.t += dt;
    G.pulse = Math.max(0, G.pulse - dt * 4);
    // beats
    const rt = RT(); let ph; try { ph = M.phaseAt(rt); } catch (e) { ph = 0; }
    if (G.lastPh != null && ph < G.lastPh - 0.5 && G.state !== 'over') { onBeat(); G.beatPulse = 1; }
    G.lastPh = ph; G.beatPulse = Math.max(0, (G.beatPulse || 0) - dt * 5);
    if (G.state === 'over') { stepBodies(dt); return; }
    // the chart: keep it filled ahead, and notes that went by untapped are misses
    fillChart(rt);
    for (const n of G.notes) if (!n.done && rt > n.at + GOOD) { n.done = true; n.missed = true; if (G.streak) { G.streak = 0; streakUi(); } if (n.gold) loseGold(); }
    // waves
    G.waveT += dt;
    while (G.spawns.length && G.spawns[0].t <= G.waveT) spawn(G.spawns.shift());
    if (G.state === 'play' && !G.spawns.length && !G.loggers.some((e) => !e.dead)) { G.state = 'break'; G.breakT = 4.5; banner(`Wave ${G.wave} done`, `${G.kos} knocked over so far`); G.plants.forEach((p) => { if (p.lvl < 3) { p.lvl++; p.grow = 1; p.hp = maxHp(p); } }); }
    if (G.state === 'break') { G.breakT -= dt; if (G.breakT <= 0) nextWave(); }
    buildGrid();
    const o = ORIGIN();
    for (const e of G.loggers) {
      if (e.dead) continue;
      const d = e.d;
      // knock-back
      if (e.kx || e.kv) { e.u += e.kx * dt; e.v += e.kv * dt; e.kx *= Math.pow(0.02, dt); e.kv *= Math.pow(0.02, dt); if (Math.abs(e.kx) + Math.abs(e.kv) < 2) { e.kx = 0; e.kv = 0; } }
      e.u = clamp(e.u, 2, WU - 2);
      if (e.state === 'saw') { G.tree.hp -= d.saw * dt; G.tree.hitT = 0.15; e.walk += dt * 10; continue; }
      if (e.state === 'chop') {
        const p = e.target;
        if (!p || p.hp <= 0 || !G.plants.includes(p)) { e.state = 'walk'; e.target = null; }
        else { p.hp -= d.chop * dt; e.walk += dt * 9; if (p.hp <= 0) fell(p); continue; }
      }
      // walk toward the tree (spread out at first, then closing in)
      const tu = o.u + e.aim * clamp((o.v - e.v) / o.v, 0, 1), tv = o.v;
      let du = tu - e.u, dv = tv - e.v; const dist = Math.hypot(du, dv) || 1;
      if (dist < 16 + d.h) { e.state = 'saw'; continue; }
      const sp = d.speed * (e.type === 'intern' ? 1 + Math.sin(e.walk * 0.3) * 0.08 : 1);
      e.u += (du / dist) * sp * dt; e.v += (dv / dist) * sp * dt; e.walk += dt * sp * 0.55;
      // a plant in the way
      for (const p of G.plants) {
        const pr = p.kind === 'shrub' ? 7 + p.lvl : 5;
        const qu = p.u - e.u, qv = p.v - e.v;
        if (qu * qu + qv * qv < pr * pr) {
          if (e.type === 'harvester') { fell(p); continue; }
          e.state = 'chop'; e.target = p; e.flip = qu < 0 ? -1 : 1; break;
        }
      }
    }
    // keep people from standing on each other (cheap: neighbours in the grid)
    for (const a of grid.values()) for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j]; const du = q.u - p.u, dv = q.v - p.v; const d2 = du * du + dv * dv;
      if (d2 < 16 && d2 > 0.0001) { const d = Math.sqrt(d2), k = (4 - d) / d * 0.5; p.u -= du * k; p.v -= dv * k; q.u += du * k; q.v += dv * k; }
    }
    // acorns
    for (const s of G.shots) { s.t += dt; if (s.t >= s.dur && !s.done) { s.done = true; if (!s.e.dead) { hurt(s.e, s.dmg, 0, -1); s.e.kv -= 14; } G.fx.push({ kind: 'pop', u: s.e.u, v: s.e.v, t: 0, life: 0.2 }); } }
    G.shots = G.shots.filter((s) => !s.done);
    stepBodies(dt);
    for (const p of G.plants) p.grow = Math.max(0, p.grow - dt * 3);
    G.fx = G.fx.filter((f) => (f.t += dt) < f.life);
    G.words = G.words.filter((w) => (w.t += dt) < 0.7);
    G.tree.hitT = Math.max(0, G.tree.hitT - dt);
    if (G.tree.hp <= 0 && G.state !== 'over') gameOver();
    treeUi();
  }
  function stepBodies(dt) {
    for (const e of G.loggers) if (e.dead) e.deadT += dt;
    if (G.loggers.some((e) => e.dead && e.deadT >= 2.2)) G.loggers = G.loggers.filter((e) => !e.dead || e.deadT < 2.2);
  }
  function fell(p) {
    const i = G.plants.indexOf(p); if (i >= 0) G.plants.splice(i, 1);
    G.fx.push({ kind: 'leaves', u: p.u, v: p.v, t: 0, life: 0.6 });
  }
  function gameOver() {
    G.state = 'over'; G.tree.hp = 0;
    setTimeout(() => {
      $('over-p').textContent = `Wave ${G.wave}. ${G.kos} people knocked over, ${G.planted} things planted, ${G.golds || 0} of ${G.goldsShown || 0} gold spots, best streak ${G.best}.`;
      $('over').classList.remove('hidden');
    }, 1400);
  }

  // ---- drawing ----
  function render() {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.drawImage(paper, 0, 0, W, H);
    if (!G) { drawTree(); return; }
    const bp = G.beatPulse || 0;
    drawPlants(bp);
    drawTree();
    drawLoggers();
    drawGold(); // over the plants and people, so its count-in dots always show
    // acorns in flight
    cx.fillStyle = '#8B5A2B'; cx.beginPath();
    for (const s of G.shots) {
      const k = clamp(s.t / s.dur, 0, 1); const u = s.u0 + (s.e.u - s.u0) * k, v = s.v0 + (s.e.v - s.v0) * k - Math.sin(k * Math.PI) * 10;
      const x = sx(u, v), y = sy(u, v); cx.moveTo(x + 1.6 * S, y); cx.arc(x, y, 1.6 * S, 0, TAU);
    }
    cx.fill();
    drawFx();
    drawLane(bp);
  }
  function drawPlants(bp) {
    // trunks
    cx.strokeStyle = INK; cx.lineWidth = Math.max(1, 0.9 * S); cx.lineCap = 'round'; cx.beginPath();
    for (const p of G.plants) if (p.kind === 'sap') { const x = sx(p.u, p.v), y = sy(p.u, p.v); const h = (3 + p.lvl * 2.2) * S; cx.moveTo(x, y); cx.lineTo(x + Math.sin(p.sway + G.t) * 0.4 * S, y - h); }
    cx.stroke();
    // canopies and hedges: one fill and one outline for all
    const blobs = [];
    for (const p of G.plants) {
      const x = sx(p.u, p.v), y = sy(p.u, p.v);
      const g = 1 + p.grow * 0.35 + bp * 0.08;
      if (p.kind === 'sap') { const h = (3 + p.lvl * 2.2) * S; blobs.push([x + Math.sin(p.sway + G.t) * 0.6 * S, y - h, (2.2 + p.lvl * 1.4) * S * g, p]); }
      else { const r = (3.2 + p.lvl * 1.1) * S * g; blobs.push([x - r * 0.55, y - r * 0.5, r * 0.7, p], [x + r * 0.5, y - r * 0.55, r * 0.75, p], [x, y - r * 0.95, r * 0.8, p]); }
    }
    cx.fillStyle = LEAF; cx.beginPath(); for (const b of blobs) if (b[3].kind === 'sap') { cx.moveTo(b[0] + b[2], b[1]); cx.arc(b[0], b[1], b[2], 0, TAU); } cx.fill();
    cx.fillStyle = LEAF2; cx.beginPath(); for (const b of blobs) if (b[3].kind !== 'sap') { cx.moveTo(b[0] + b[2], b[1]); cx.arc(b[0], b[1], b[2], 0, TAU); } cx.fill();
    cx.lineWidth = Math.max(0.8, 0.7 * S); cx.beginPath(); for (const b of blobs) { cx.moveTo(b[0] + b[2], b[1]); cx.arc(b[0], b[1], b[2], 0, TAU); } cx.stroke();
    // hurt plants: a little red nick
    cx.strokeStyle = RED; cx.beginPath();
    for (const p of G.plants) if (p.hp < maxHp(p) * 0.6) { const x = sx(p.u, p.v), y = sy(p.u, p.v); cx.moveTo(x - 2 * S, y - 1 * S); cx.lineTo(x + 2 * S, y - 2.5 * S); }
    cx.stroke();
  }
  function drawTree() {
    const o = ORIGIN(); const x = sx(o.u, o.v), y = sy(o.u, o.v); const k = S;
    const shake = G && G.tree.hitT > 0 ? rand(-0.8, 0.8) * k : 0;
    cx.save(); cx.translate(x + shake, y);
    cx.strokeStyle = INK; cx.lineWidth = Math.max(1.2, 1.3 * k); cx.lineJoin = 'round';
    cx.fillStyle = '#C9A27A'; cx.beginPath(); cx.moveTo(-5 * k, 6 * k); cx.lineTo(-3 * k, -26 * k); cx.lineTo(3 * k, -26 * k); cx.lineTo(5 * k, 6 * k); cx.closePath(); cx.fill(); cx.stroke();
    const blobs = [[-11, -30, 11], [10, -31, 11], [0, -40, 13], [-4, -26, 9], [6, -24, 8]];
    cx.fillStyle = LEAF; cx.beginPath(); blobs.forEach(([a, b, r]) => { cx.moveTo((a + r) * k, b * k); cx.arc(a * k, b * k, r * k, 0, TAU); }); cx.fill(); cx.stroke();
    // the platform and the protester
    cx.fillStyle = '#fff'; cx.beginPath(); cx.rect(-9 * k, -22 * k, 18 * k, 3 * k); cx.fill(); cx.stroke();
    cx.beginPath(); cx.arc(2 * k, -29 * k, 2.4 * k, 0, TAU); cx.fillStyle = '#fff'; cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(2 * k, -26.6 * k); cx.lineTo(2 * k, -23 * k); cx.moveTo(2 * k, -25.5 * k); cx.lineTo((5 + (G ? G.beatPulse || 0 : 0) * 1.5) * k, (-28 - (G ? G.beatPulse || 0 : 0) * 2) * k); cx.moveTo(2 * k, -25.5 * k); cx.lineTo(-1 * k, -24 * k); cx.stroke();
    cx.restore();
  }
  function drawLoggers() {
    const lw = Math.max(0.8, 0.75 * S);
    const live = [], dead = [];
    for (const e of G.loggers) (e.dead ? dead : live).push(e);
    // fallen people, faded
    cx.globalAlpha = 0.45; cx.strokeStyle = INK; cx.lineWidth = lw; cx.beginPath();
    for (const e of dead) {
      if (e.type === 'harvester') continue;
      const x = sx(e.u, e.v), y = sy(e.u, e.v), h = e.d.h * S, f = clamp(e.deadT / 0.25, 0, 1), dir = e.fall || 1;
      const ang = f * Math.PI / 2 * dir, ca = Math.cos(ang), sa = Math.sin(ang);
      const P = (a, b) => [x + a * ca - b * sa, y + a * sa + b * ca]; // a across, b up (negative)
      let q = P(0, -h * 0.35); cx.moveTo(q[0], q[1]); q = P(0, -h * 0.78); cx.lineTo(q[0], q[1]);
      q = P(0, -h * 0.35); cx.moveTo(q[0], q[1]); q = P(-h * 0.2, 0); cx.lineTo(q[0], q[1]); q = P(0, -h * 0.35); cx.moveTo(q[0], q[1]); q = P(h * 0.2, 0); cx.lineTo(q[0], q[1]);
      q = P(0, -h * 0.92); cx.moveTo(q[0] + h * 0.14, q[1]); cx.arc(q[0], q[1], h * 0.14, 0, TAU);
    }
    cx.stroke(); cx.globalAlpha = 1;
    // machines
    for (const e of G.loggers) if (e.type === 'harvester') drawHarvester(e);
    // vests (interns orange, Doug red check)
    for (const [type, col] of [['intern', VEST], ['doug', RED]]) {
      cx.fillStyle = col; cx.beginPath();
      for (const e of live) if (e.type === type) { const x = sx(e.u, e.v), y = sy(e.u, e.v), h = e.d.h * S; cx.rect(x - h * 0.13, y - h * 0.78, h * 0.26, h * 0.4); }
      cx.fill();
    }
    // bodies, legs, arms, heads: one path
    cx.strokeStyle = INK; cx.lineWidth = lw; cx.lineCap = 'round'; cx.beginPath();
    for (const e of live) {
      if (e.type === 'harvester') continue;
      const x = sx(e.u, e.v), y = sy(e.u, e.v), h = e.d.h * S;
      const sw = e.state === 'walk' ? Math.sin(e.walk) * h * 0.18 : 0;
      cx.moveTo(x, y - h * 0.38); cx.lineTo(x, y - h * 0.8);
      cx.moveTo(x, y - h * 0.38); cx.lineTo(x - h * 0.12 + sw, y); cx.moveTo(x, y - h * 0.38); cx.lineTo(x + h * 0.12 - sw, y);
      if (e.state === 'walk') { cx.moveTo(x, y - h * 0.68); cx.lineTo(x - sw * 0.8, y - h * 0.42); }
      else { const sv = Math.sin(e.walk * 2) * 0.5 + 0.5; cx.moveTo(x, y - h * 0.68); cx.lineTo(x + e.flip * h * 0.3, y - h * (0.5 + sv * 0.35)); } // the saw / axe arm
      cx.moveTo(x + h * 0.14, y - h * 0.94); cx.arc(x, y - h * 0.94, h * 0.14, 0, TAU);
    }
    cx.stroke();
    // hard hats
    cx.fillStyle = GOLD; cx.beginPath();
    for (const e of live) if (e.type === 'doug') { const x = sx(e.u, e.v), y = sy(e.u, e.v), h = e.d.h * S; cx.moveTo(x + h * 0.17, y - h * 1.0); cx.arc(x, y - h * 1.0, h * 0.17, Math.PI, TAU); }
    cx.fill();
  }
  function drawHarvester(e) {
    const x = sx(e.u, e.v), y = sy(e.u, e.v), k = S;
    cx.save(); cx.translate(x, y); if (e.dead) cx.globalAlpha = clamp(1 - e.deadT / 2, 0, 1) * 0.6;
    cx.strokeStyle = INK; cx.lineWidth = Math.max(1, 1 * k); cx.fillStyle = GOLD;
    cx.beginPath(); cx.rect(-10 * k, -14 * k, 20 * k, 10 * k); cx.fill(); cx.stroke();
    cx.fillStyle = '#fff'; cx.beginPath(); cx.rect(-2 * k, -20 * k, 9 * k, 6 * k); cx.fill(); cx.stroke();
    cx.beginPath(); cx.arc(-6 * k, -3 * k, 3 * k, 0, TAU); cx.moveTo(9 * k, -3 * k); cx.arc(6 * k, -3 * k, 3 * k, 0, TAU); cx.stroke();
    // the saw at the front, spinning
    const a = G.t * 12; cx.beginPath();
    for (let i = 0; i < 8; i++) { const t = a + i * TAU / 8; cx.moveTo(0, 2 * k); cx.lineTo(Math.cos(t) * 5 * k, 2 * k + Math.sin(t) * 2 * k); }
    cx.stroke();
    if (!e.dead) { cx.fillStyle = RED; cx.fillRect(-10 * k, -24 * k, 20 * k * (e.hp / e.d.hp), 2 * k); }
    cx.restore();
  }
  function drawFx() {
    for (const f of G.fx) {
      const x = sx(f.u, f.v), y = sy(f.u, f.v), k = f.t / f.life;
      if (f.kind === 'ring') { cx.strokeStyle = f.col; cx.globalAlpha = 1 - k; cx.lineWidth = Math.max(1, 2 * S * (1 - k)); cx.beginPath(); cx.arc(x, y, f.r * S * (0.4 + k * 0.8), 0, TAU); cx.stroke(); }
      else if (f.kind === 'pop') { cx.strokeStyle = INK; cx.globalAlpha = 1 - k; cx.lineWidth = 1; cx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.6; cx.moveTo(x + Math.cos(a) * 2 * S, y - 4 * S + Math.sin(a) * 2 * S); cx.lineTo(x + Math.cos(a) * (3 + k * 3) * S, y - 4 * S + Math.sin(a) * (3 + k * 3) * S); } cx.stroke(); }
      else if (f.kind === 'leaves') { cx.fillStyle = LEAF2; cx.globalAlpha = 1 - k; cx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.7; const r = (2 + k * 8) * S; cx.moveTo(x + Math.cos(a) * r + 1.4 * S, y - 3 * S + Math.sin(a) * r + k * 6 * S); cx.arc(x + Math.cos(a) * r, y - 3 * S + Math.sin(a) * r + k * 6 * S, 1.4 * S, 0, TAU); } cx.fill(); }
    }
    cx.globalAlpha = 1;
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const w of G.words) {
      const k = w.t / 0.7; const x = sx(w.u, w.v), y = sy(w.u, w.v) - 14 - k * 16;
      cx.globalAlpha = 1 - k * k; cx.font = `800 ${w.s === 'OAK!' ? 17 : 13}px 'Shantell Sans', sans-serif`;
      cx.lineWidth = 3; cx.strokeStyle = PAPER; cx.strokeText(w.s, x, y); cx.fillStyle = w.col === GOLD ? '#B07A00' : w.col; cx.fillText(w.s, x, y);
    }
    cx.globalAlpha = 1;
  }
  // the chart, where you can't miss it: notes slide along a lane under the tree into a ring, and a faint frame
  // round the page thumps on every beat. Grey ticks are the beats, so the rests show as gaps.
  function drawLane(bp) {
    const rt = RT(), bl = BL();
    const lw = Math.min(320, W - 40), x0 = (W - lw) / 2, hitX = x0 + 22, y = H - 30;
    const span = bl * 3.3, pps = (lw - 30) / span;
    cx.fillStyle = 'rgba(251,250,244,0.88)'; cx.strokeStyle = 'rgba(35,38,77,0.35)'; cx.lineWidth = 1.2;
    cx.beginPath(); if (cx.roundRect) cx.roundRect(x0, y - 15, lw, 30, 15); else cx.rect(x0, y - 15, lw, 30); cx.fill(); cx.stroke();
    let ph = 0; try { ph = M.phaseAt(rt); } catch (e) { /* none */ }
    cx.strokeStyle = 'rgba(35,38,77,0.22)'; cx.beginPath();
    for (let t = rt - ph * bl; t < rt + span; t += bl) { const x = hitX + (t - rt) * pps; if (x > x0 + 4) { cx.moveTo(x, y - 7); cx.lineTo(x, y + 7); } }
    cx.stroke();
    cx.strokeStyle = INK; cx.lineWidth = 2; cx.beginPath(); cx.arc(hitX, y, 9 + bp * 3, 0, TAU); cx.stroke();
    for (const n of G.notes) {
      const dt = n.at - rt; if (dt > span || dt < -0.3 || n.hit) continue;
      const x = hitX + dt * pps; if (x < x0 + 3) continue;
      const r = n.half ? 4.2 : 6.2;
      cx.beginPath(); cx.arc(x, y, r, 0, TAU);
      if (n.lost || dt < -GOOD) { cx.globalAlpha = 0.35; cx.fillStyle = '#C8CBB4'; cx.fill(); cx.globalAlpha = 1; continue; }
      cx.fillStyle = n.gold ? GOLD : '#fff'; cx.fill(); cx.strokeStyle = INK; cx.lineWidth = 1.5; cx.stroke();
    }
    if (bp > 0.01) { cx.strokeStyle = `rgba(63,122,58,${0.18 * bp})`; cx.lineWidth = 6; cx.strokeRect(3, 3, W - 6, H - 6); }
  }
  // the gold seed spot on the map: a ring closing in, and three dots that light one per beat before its beat
  function drawGold() {
    const g = G.gold; if (!g) return;
    const rt = RT(), bl = BL(); const k = (g.note.at - rt) / bl; // beats to go
    const x = sx(g.u, g.v), y = sy(g.u, g.v);
    const r = (14 + Math.max(0, k) * 7) * S;
    cx.fillStyle = 'rgba(255,194,74,0.22)'; cx.beginPath(); cx.arc(x, y, 14 * S, 0, TAU); cx.fill();
    cx.strokeStyle = '#E0A21E'; cx.lineWidth = 2; cx.setLineDash([4, 3]); cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.stroke(); cx.setLineDash([]);
    cx.lineWidth = 2.5; cx.beginPath(); cx.arc(x, y, 14 * S, 0, TAU); cx.stroke();
    const lit = (k <= 3 ? 1 : 0) + (k <= 2 ? 1 : 0) + (k <= 1 ? 1 : 0);
    for (let i = 0; i < 3; i++) {
      cx.beginPath(); cx.arc(x + (i - 1) * 11, y - 14 * S - 10, i < lit ? 4.2 : 3.2, 0, TAU);
      cx.fillStyle = i < lit ? GOLD : '#fff'; cx.fill(); cx.strokeStyle = INK; cx.lineWidth = 1.3; cx.stroke();
    }
  }

  // ---- UI ----
  let bannerTimer = 0;
  function banner(h, sub) {
    const el = $('banner'); el.innerHTML = `${h}${sub ? `<small>${sub}</small>` : ''}`;
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.classList.add('hidden'), 2200);
  }
  function word(p, s, col) { G.words.push({ u: p.u, v: p.v, s, col, t: 0 }); }
  function streakUi() { const el = $('streak'); el.textContent = G.streak >= 3 ? `${G.streak} in a row · an oak at ${Math.floor(G.streak / 8) * 8 + 8}` : ''; el.classList.toggle('on', G.streak >= 3); }
  let lastTreeHp = -1;
  function treeUi() {
    const hp = Math.max(0, Math.round(G.tree.hp)); if (hp === lastTreeHp) return; lastTreeHp = hp;
    $('tree-fill').style.width = hp + '%'; $('hud-tree').classList.toggle('low', hp < 30);
  }

  // ---- loop and input ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (window.FOREST_BOT) bot();
    update(dt); render();
    requestAnimationFrame(frame);
  }
  function start() {
    try { window.MM.Audio.unlock(); } catch (e) { /* no audio */ }
    $('title').classList.add('hidden'); $('over').classList.add('hidden');
    lastTreeHp = -1; newGame();
  }
  cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); tap(ev.clientX, ev.clientY); });
  window.addEventListener('keydown', (ev) => { if (ev.key === ' ' && G && G.state !== 'over') { ev.preventDefault(); tap(lastPointer.x, lastPointer.y); } });
  const lastPointer = { x: 0, y: 0 };
  cv.addEventListener('pointermove', (ev) => { lastPointer.x = ev.clientX; lastPointer.y = ev.clientY; });
  $('btn-go').onclick = start;
  $('btn-again').onclick = start;
  addEventListener('resize', resize);
  resize();
  lastPointer.x = W / 2; lastPointer.y = H / 2;
  requestAnimationFrame(frame);

  // a test player (?bot=1 in the link, or FOREST_BOT = true): plays the chart (a little loose), takes the gold
  // spots, and otherwise taps the group closest to the tree
  let botNote = null, botAim = 0, botSkip = false;
  function bot() {
    if (!G || G.state === 'over') return;
    const rt = RT();
    const n = G.notes.find((q) => !q.done && q.at > rt - 0.15);
    if (!n) return;
    if (n !== botNote) { botNote = n; botAim = (Math.random() - 0.5) * 2 * (window.FOREST_BOT_SLOP || 0.11); botSkip = Math.random() > (window.FOREST_BOT_SKILL || 0.85); }
    if (botSkip || rt < n.at + botAim) return;
    let u, v;
    if (n.gold && G.gold) { u = G.gold.u; v = G.gold.v; } else {
      const o = ORIGIN(); let tgt = null, bd = 1e9;
      for (const e of G.loggers) if (!e.dead) { const d = (e.u - o.u) ** 2 + (e.v - o.v) ** 2; if (d < bd) { bd = d; tgt = e; } }
      u = tgt ? tgt.u : o.u + rand(-80, 80); v = tgt ? tgt.v : o.v - 60;
    }
    botSkip = true; // one tap per note
    tap(sx(u, v), sy(u, v) - 4 * S);
  }
  if (/[?&]bot=1/.test(location.search)) window.FOREST_BOT = true;
  window.FOREST = { get G() { return G; }, spawn: (type, u) => spawn({ type, u }), start, update, render, tap, sx, sy, get S() { return S; } };
})();
