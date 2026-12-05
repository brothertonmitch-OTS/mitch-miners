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
  const PERFECT = 0.12, GOOD = 0.2; // seconds either side of the beat (a circle stays up until GOOD after its beat)

  // ---- tuning ----
  const MAX_PLANTS = 18; // the oldest plant gives way past this (was 30: a full forest of throwers made it easy)
  const SAW_SLOTS = 8; // people sawing the tree at once
  const YARD = 52; // the logging company's yard (above the dashed line): nothing grows there
  const TYPES = {
    intern: { hp: 1, speed: 32, chop: 1, saw: 0.22, h: 7 },
    doug: { hp: 8, speed: 15, chop: 3, saw: 1, h: 9.5 },
    harvester: { hp: 60, speed: 8, chop: 99, saw: 5, h: 14 }
  };
  const SAP = { range: [0, 34, 42, 52], shots: [0, 1, 1, 2], hp: [0, 4, 6, 9] };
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
  const FRONT = () => YARD + (ORIGIN().v - YARD) * 0.55; // circles land only below this line
  // START AT ANY NIGHT (the user: "I can only start in wave 1 so it is hard to have to play through each time"): the
  // title and game-over cards have a row of night buttons. Starting later skips the earlier days and nights, and you
  // first place one drummer for each night skipped, so you aren't empty-handed against a big wave.
  const MAX_START = 8;
  let startAt = 1;
  try { startAt = clamp(+localStorage.getItem('forest_start') || 1, 1, MAX_START); } catch (e) { /* none */ }
  function newGame() {
    G = {
      state: 'play', wave: 0, t: 0, tree: { hp: 100, max: 100, hitT: 0 },
      loggers: [], plants: [], shots: [], fx: [], words: [], spawns: [], waveT: 0,
      lastPh: null, beatN: 0, pulse: 0, notes: [], chartStep: null, streak: 0, best: 0, kos: 0, planted: 0, night: 0, dayT: 0,
      towers: [], toPlace: 0, buildT: 0, lvHit: 0, lvMiss: 0
    };
    if (startAt <= 1) { startDay(); return; }
    G.wave = startAt - 1; G.state = 'build'; G.toPlace = startAt - 1; G.buildT = 0;
    $('hud-wave').textContent = `Night ${startAt}`;
    banner(`Starting at night ${startAt}`, `place ${startAt - 1} drummer${startAt > 2 ? 's' : ''} to catch up`);
    promptUi();
  }
  function startButtons() {
    for (const row of document.querySelectorAll('.starts')) {
      row.innerHTML = '<span>Start at night</span>' + Array.from({ length: MAX_START }, (_, i) => `<button data-n="${i + 1}" class="${i + 1 === startAt ? 'on' : ''}">${i + 1}</button>`).join('');
      row.onclick = (ev) => {
        const n = +(ev.target.dataset && ev.target.dataset.n); if (!n) return;
        startAt = n; try { localStorage.setItem('forest_start', String(n)); } catch (e) { /* fine */ }
        startButtons();
      };
    }
  }
  // DAY AND NIGHT (the user picked this from a list inspired by build-by-day, defend-by-night games): by day nobody
  // comes and calm circles land on open ground, so you grow the forest where you want it; at nightfall the page
  // dims and the wave walks in. Clearing the night brings the next day.
  const DAY_BEATS = () => (G.wave === 0 ? 16 : 20);
  // YOU ARE THE BAND (the user: "the background is just a consistent beat to help with timing but the user is actually
  // tapping and making the song... it starts with a slow song then it gets faster and faster"). Each day brings a new
  // song, 6 bpm faster than the last (76, 82, 88 ... up to 124), and it carries on through that night. Only its drums
  // play by themselves; every circle is a note of its tune, so tapping them plays the melody (see the chart below).
  // 6 bpm faster each day (was 9, up to 148: once the levels set the difficulty, a fast song squeezed the tune into
  // fewer circles, so Medium came out sparser than Easy)
  const TEMPO = () => Math.min(124, 76 + G.wave * 6);
  // the old tunes everyone knows (Korobeiniki, Mountain King, The Entertainer) come first each game in a random order,
  // then any song, ours or theirs
  function startDay() {
    if (!G.folk) { G.folk = []; try { G.folk = M.FOLK.map((t) => t.id).sort(() => Math.random() - 0.5); } catch (e) { /* none */ } }
    try { M.start('forest', { solo: true, bpm: TEMPO(), id: G.folk.shift() }); } catch (e) { /* no music */ }
    G.notes = []; G.chartStep = null; G.lastPh = null; G.lvHit = 0; G.lvMiss = 0; G.level = levelFor(G.wave + 1);
    G.state = 'day'; G.dayT = (DAY_BEATS() + 4) * BL(); // + the bar of drums that counts the tune in
    let song = ''; try { song = M.track(); } catch (e) { /* none */ }
    banner(`Day ${G.wave + 1}`, `${song ? `♪ ${song} · ` : ''}${LV().name}${G.wave === 0 ? ' · tap the circles: you play the song' : ` · ${TEMPO()} beats a minute`}`);
    $('hud-wave').textContent = `Day ${G.wave + 1} · ${LV().name}`;
  }
  function nextWave() {
    G.wave++; G.waveT = 0; G.spawns = planWave(G.wave); G.state = 'play';
    banner(`Night ${G.wave}`, G.spawns.some((s) => s.type === 'harvester') ? 'they brought a machine' : 'here they come');
    $('hud-wave').textContent = `Night ${G.wave} · ${LV().name}`;
  }
  function planWave(n) {
    const out = [];
    // harder after the user played to wave 5 and found it "pretty easy": more people, closer together, Dougs from
    // wave 1, a machine from wave 3
    // (was 50 + 90n + 10n², then 50 + 80n + 6n² when circles moved onto a keyboard line; now gentler early and
    // steeper late, like the levels: the first nights should feel easy)
    let left = 40 + n * 50 + n * n * 14, t = 1.5; // 104, 196, 316, 464, 640...
    const gap = Math.max(0.25, 1.0 - n * 0.11);
    while (left > 0) { // groups walk in together from one spot
      const g = Math.min(left, Math.floor(rand(8, 14 + n * 3)));
      const u = rand(24, WU - 24);
      for (let i = 0; i < g; i++) out.push({ t: t + rand(0, 1.4), type: 'intern', u: clamp(u + rand(-16, 16), 6, WU - 6) });
      left -= g; t += rand(gap * 0.6, gap * 1.4);
    }
    for (let i = 0; i < n * 3 - 1; i++) out.push({ t: rand(3, t), type: 'doug', u: rand(20, WU - 20) });
    if (n >= 3) for (let i = 0; i < Math.floor((n - 1) / 2); i++) out.push({ t: t * (0.35 + i * 0.25), type: 'harvester', u: rand(60, WU - 60) });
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

  // ---- the chart: the song's own tune, as yellow circles on the map ----
  // Every note of the tune is a circle that lands on that note's place in the song, so tapping them plays the melody in
  // its real rhythm (the user: "it does not feel like tapping plays the actual song"; it used to play the next note of
  // the tune on every beat, whatever its rhythm). Notes too close together for a finger ride along with the circle
  // before them. NO PAUSES (the user: "it is the best when the user has no pauses between taps"): wherever the tune
  // leaves a gap, circles keep coming on a steady pulse (every half beat, or every beat once half a beat is quicker
  // than 0.3 s) and play the band's chord on the beat or a chord note between beats. Day and night alike, and the
  // count-in bar before the tune too.
  //
  // LEVELS, like Dance Dance Revolution (the user: "the beginning levels are easy but still songs and as the user
  // progresses they get harder"). Every level plays the whole tune; what changes is how many of its notes get their own
  // circle. The rest ride along with the circle before them, so a Beginner still hears every note of the song.
  //   grid: circles only on these 16ths (4 = beats, 2 = half beats, 1 = any)   gap: the closest two circles get (s)
  //   power: how hard each circle hits (fewer circles, so each one knocks over more; Beginner nights were lost without)
  // Each song keeps its level for its day and night: songs 1-2 Beginner, 3-4 Easy, 5-6 Medium, 7+ Hard.
  const LEVELS = [
    { name: 'Beginner', grid: 4, gap: 0.3, power: 2 },
    { name: 'Easy', grid: 2, gap: 0.3, power: 1.5 },
    { name: 'Medium', grid: 1, gap: 0.26, power: 1.15 },
    { name: 'Hard', grid: 1, gap: 0.2, power: 1 }
  ];
  const LV = () => LEVELS[G.level || 0];
  const levelFor = (day) => Math.min(LEVELS.length - 1, Math.floor((day - 1) / 2));
  const MIN_GAP = () => Math.max(LV().gap, BL() * 0.45);
  // the filler pulse, in 16ths: never finer than the level's grid, and a beat once half a beat is closer than its gap
  const PULSE = () => Math.max(LV().grid, BL() * 0.5 >= LV().gap ? 2 : 4);
  // a circle pops up this long before its note and goes GOOD after it: tapping as soon as you see it lands about on the
  // beat (the user: "people want to tap as soon as they see a yellow circle; having them stay for so long messes with
  // the flow"). An early tap still plays its note on time.
  const LEAD = () => Math.min(0.42, BL() * 0.8);
  // before that, it shows as a faint outline for about a beat, so your eye is already there when it pops
  const PREVIEW = () => Math.min(0.7, BL());
  const isLive = (n, rt) => n.shown && !n.done && rt >= n.at - LEAD();
  // circle sizes, world units (half = a quick note between beats). About 1.5x what they were: the user found them too
  // small ("we need to be zoomed in a little more or the beats need to be larger")
  const NOTE_R = 17, NOTE_R_HALF = 14;
  const HIT_R = 36; // how close to a circle a tap must land (world units, about 36-40 px on a phone)
  function fillChart(rt) {
    const bl = BL();
    if (G.chartStep == null) { G.chartStep = Math.max(0, Math.ceil(M.stepAt(rt + LEAD() + PREVIEW()))); G.lastAt = -9; G.lastNote = null; G.range = M.tuneRange(); G.kbU = null; }
    while (M.stepTime(G.chartStep) < rt + LEAD() + PREVIEW() + bl * 2) {
      const s = G.chartStep++, at = M.stepTime(s), gap = at - G.lastAt, onGrid = s % LV().grid === 0;
      if (M.melody(s)) {
        if (onGrid && gap >= MIN_GAP()) addNote(s, at, 'tune', gap);
        else if (G.lastNote) G.lastNote.carry.push(s);
      } else if (s % PULSE() === 0 && gap >= PULSE() * M.stepLen() * 0.99 && (LV().grid > 1 || !M.melody(s + 1))) addNote(s, at, 'chord', gap);
    }
    // each circle finds its spot when it pops up: on the crowd nearest the tree, where they'll be by the beat
    for (const n of G.notes) if (!n.shown && !n.done && rt >= n.at - LEAD() - PREVIEW()) { if (!placeNote(n, rt)) n.done = true; }
    G.notes = G.notes.filter((n) => n.at > rt - 1.5);
  }
  function addNote(s, at, kind, gap) {
    const m = M.melody(s);
    const n = { s, at, kind, l: m ? m.l : null, carry: [], half: gap < BL() * 0.75, done: false, shown: false };
    G.notes.push(n); G.lastAt = at; G.lastNote = n;
  }
  // ---- where circles go: a keyboard on the map ----
  // (the user: "my fingers are covering where to tap because there is no rhyme or reason to where the circles appear".
  // They used to land on random people at the front of the crowd.) Across the map is pitch: low notes left, high notes
  // right, inside a keyboard KEYS wide that slides slowly to follow the front of the crowd. Down the map is the fight
  // line: the front of the crowd at night, a garden row by day (a new row each bar). So a rising tune walks right, a
  // phrase that comes back makes the same shape again, and the next note is a short hop from the last. A circle that
  // would land on one still showing steps UP the map (a circle's width), away from the hand holding the phone.
  const KEYS = () => (G.state === 'day' ? 260 : 170); // narrower at night, so the notes stay on the crowd (wide enough that the bigger circles don't bump)
  function keyU(n) {
    const r = G.range || { lo: 0, hi: 7 };
    let d = n.l;
    if (d == null) { d = M.chordAt(n.s); while (d < r.lo) d += 7; while (d > r.hi && d - 7 >= r.lo) d -= 7; } // a chord circle: its root
    const k = r.hi > r.lo ? clamp((d - r.lo) / (r.hi - r.lo), 0, 1) : 0.5;
    return clamp(G.kbU + (k - 0.5) * KEYS(), 14, WU - 14);
  }
  // where the keyboard should be: [across, down]
  function keyTarget(n, rt) {
    const o = ORIGIN();
    if (G.state === 'day') {
      const top = FRONT() - 20, bottom = o.v - 45, row = Math.floor(n.s / 16) % 3;
      return [WU / 2, top + (row * (bottom - top)) / 2];
    }
    const line = FRONT(), front = [];
    for (const e of G.loggers) if (!e.dead && e.v > line) front.push([(e.u - o.u) ** 2 + (e.v - o.v) ** 2, e]);
    if (!front.length) { // nobody down there yet: just below the line, in front of the leading group
      let lead = null; for (const e of G.loggers) if (!e.dead && (!lead || e.v > lead.v)) lead = e;
      return lead ? [lead.u, line + 25] : [WU / 2, line + 25];
    }
    front.sort((a, b) => a[0] - b[0]);
    // the group nearest the tree (people arrive in groups from different sides; the middle of all of them can be empty)
    const lead = front[0][1];
    const pool = front.filter(([, e]) => Math.abs(e.u - lead.u) < 60 && Math.abs(e.v - lead.v) < 60).slice(0, 12);
    let u = 0, v = 0, sp = 0; for (const [, e] of pool) { u += e.u; v += e.v; sp += e.d.speed; }
    u /= pool.length; v /= pool.length; sp /= pool.length;
    return [u, clamp(v + sp * (n.at - rt) * 0.7, line, o.v - 30)]; // where they'll be by the beat
  }
  const clearOf = (u, v) => !G.notes.some((q) => q.shown && !q.done && (q.u - u) ** 2 + (q.v - v) ** 2 < 30 * 30); // may just touch
  function placeNote(n, rt) {
    if (G.state === 'over') return false;
    const tgt = keyTarget(n, rt);
    if (!tgt) return false;
    if (G.kbU == null) { G.kbU = tgt[0]; G.kbV = tgt[1]; }
    G.kbU += (tgt[0] - G.kbU) * (G.state === 'day' ? 0.3 : 0.12); // slides slowly, so the shapes stay readable
    G.kbV += (tgt[1] - G.kbV) * (G.state === 'day' ? 0.3 : 0.15);
    const u = keyU(n);
    for (const dv of [0, -30, 30, -60]) {
      const v = clamp(G.kbV + dv, YARD + 10, WV - 40);
      if (clearOf(u, v)) { n.u = u; n.v = v; n.shown = true; return true; }
    }
    return false;
  }
  if (M) M.onClockShift = (sh) => { if (!G) return; G.notes.forEach((n) => { n.at += sh; }); if (G.lastAt != null) G.lastAt += sh; };

  // ---- big trees: a fully grown sapling turns into a pine or a willow by itself (whichever there are fewer of) ----
  // (A tap-to-choose version, two circles beside the sapling, was dropped: the user found "there is no time to pick".)
  //  - PINE: a long-range sniper; every other beat it hits the toughest person in range hard (Dougs, machines).
  //  - WILLOW: every other beat it whips everyone round it back and knocks the nearest two over.
  // Only so many big trees at once (`BIG_MAX`), one more each night.
  const BRANCH = { pine: { range: 100, dmg: 3, hp: 14 }, willow: { r: 30, downs: 2, hp: 16 } };
  const BIG_MAX = () => 2 + Math.max(1, G.wave);
  function growUp(p) {
    let pines = 0, willows = 0; for (const q of G.plants) { if (q.kind === 'pine') pines++; else if (q.kind === 'willow') willows++; }
    if (pines + willows >= BIG_MAX()) return;
    const kind = pines <= willows ? 'pine' : 'willow';
    p.kind = kind; p.hp = maxHp(p); p.grow = 1;
    G.fx.push({ kind: 'ring', u: p.u, v: p.v, t: 0, life: 0.6, r: 22, col: kind === 'pine' ? '#2F5E3A' : LEAF });
    word(p, kind === 'pine' ? 'PINE!' : 'WILLOW!', GREEN);
  }

  // ---- drummers: permanent towers, earned by tapping well ----
  // (the user: "at the end of the level the user should get to place permanent towers (not too many, just enough to make
  // them feel like tapping well pays off)"). After each night, the share of that day's and night's circles you hit earns
  // 0 to 3 drummers (65% / 85% / 95%); you place them with no clock running. A drummer is never chopped down. Placing one on a drummer
  // you already have makes it louder (up to level 3: more throws, a little more reach). They play along: every third
  // beat each one throws at the nearest people in reach (every other beat made night 5 a walk for the test bots).
  const DRUM = { range: [0, 58, 66, 74], shots: [0, 1, 2, 3] };
  const EARN = [[0.95, 3], [0.85, 2], [0.65, 1]]; // share of circles hit -> drummers
  function endNight() {
    // the forest clears between levels; only the drummers stay (the user: "I want the trees to clear between levels
    // except the ones placed permanently")
    for (const p of G.plants) G.fx.push({ kind: 'leaves', u: p.u, v: p.v, t: 0, life: 0.6 });
    G.plants = [];
    const total = G.lvHit + G.lvMiss, acc = total ? G.lvHit / total : 0, pct = Math.round(acc * 100);
    const earn = (EARN.find(([a]) => acc >= a) || [0, 0])[1];
    G.notes = []; G.state = 'build'; G.toPlace = earn; G.buildT = earn ? 0 : 3;
    banner(`Night ${G.wave} cleared`, `${pct}% of circles hit` + (earn ? ` · ${earn} drummer${earn > 1 ? 's' : ''} to place` : ' · hit 65% to earn a drummer'));
    promptUi();
  }
  function placeTower(w) {
    if (w.v < YARD + 12 || w.v > WV - 18) return;
    const o = ORIGIN(); if ((w.u - o.u) ** 2 + (w.v - o.v) ** 2 < 22 * 22) return; // not on the tree
    const on = G.towers.find((t) => (t.u - w.u) ** 2 + (t.v - w.v) ** 2 < 16 * 16);
    if (on) {
      if (on.lvl >= 3) { word(on, 'FULL BAND', INK); return; }
      on.lvl++; on.grow = 1; word(on, `LEVEL ${on.lvl}`, GOLD);
    } else {
      const t = { u: clamp(w.u, 10, WU - 10), v: w.v, lvl: 1, grow: 1, beats: 0 };
      G.towers.push(t); word(t, 'DRUMMER!', GOLD);
    }
    const t = on || G.towers[G.towers.length - 1];
    G.fx.push({ kind: 'ring', u: t.u, v: t.v, t: 0, life: 0.5, r: DRUM.range[t.lvl], col: GOLD });
    try { if (!M.stab(Math.ceil(M.stepAt(M.now())), true)) window.MM.Audio.SFX.pickup(); } catch (e) { /* no audio */ }
    G.toPlace--; if (G.toPlace <= 0) G.buildT = 0.8;
    promptUi();
  }
  function promptUi() {
    const el = $('prompt'), on = G && G.state === 'build' && G.toPlace > 0;
    el.classList.toggle('hidden', !on);
    if (on) el.innerHTML = `Tap the map to place a drummer <b>· ${G.toPlace} left</b><small>tap a drummer you have to make it louder</small>`;
  }

  // ---- taps ----
  // AUTO SYNC (as in the main game, and shared with it through sitin_sync): taps aimed at the beat give a signed offset
  // (+ = late). When the median of 12 leans one way, half of it moves into the offset, so a phone's audio delay stops
  // making on-the-beat taps feel off (the user found the beat cue "might be slightly off on the beat").
  const syncLog = [];
  function learnTiming(off) {
    try { if (!M.playing()) return; } catch (e) { return; }
    syncLog.push(off);
    if (syncLog.length < 12) return;
    const m = syncLog.slice().sort((a, b) => a - b)[6];
    syncLog.length = 0;
    if (Math.abs(m) < 0.025) return;
    const sh = clamp(m * 0.5, -0.06, 0.06);
    syncOffset = clamp(syncOffset + sh, -0.25, 0.4);
    try { localStorage.setItem('sitin_sync', String(Math.round(syncOffset * 1000))); } catch (e) { /* fine */ }
  }
  function tap(x, y) {
    if (!G || G.state === 'over') return;
    const rt = RT();
    const w = toWorld(x, y);
    if (G.state === 'build') { if (G.toPlace > 0) placeTower(w); return; }
    // the circle under the finger (the one due soonest if two overlap)
    let n = null;
    for (const q of G.notes) if (isLive(q, rt) && (q.u - w.u) ** 2 + (q.v - w.v) ** 2 <= HIT_R * HIT_R && (!n || q.at < n.at)) n = q;
    if (!n) { G.fx.push({ kind: 'ring', u: w.u, v: w.v, t: 0, life: 0.25, r: 5, col: '#B9BCCB' }); return; } // open ground: nothing
    n.done = true; n.hit = true;
    // any time the circle is up counts (the user: "click them immediately when they appear to reward speed").
    // Quick taps plant a sapling at once; a tap on the beat (the rings meet) is PERFECT: a bigger sapling and a bigger
    // knock-down. Every 8 circles in a row (no circle left to run out) grows an oak.
    const off = rt - n.at;
    const perfect = Math.abs(off) <= PERFECT, onBeat = Math.abs(off) <= GOOD;
    if (onBeat) learnTiming(off);
    G.streak++; G.best = Math.max(G.best, G.streak); G.lvHit++;
    streakUi();
    // its note of the tune (or the band's chord), on its place in the song, and the quick notes that ride along with it
    let sounded = false;
    try {
      sounded = n.kind === 'tune' ? M.note(n.s, perfect, true) : M.stab(n.s, perfect);
      const late = M.now() - 0.03; for (const s of n.carry) if (M.stepTime(s) > late) M.note(s, perfect, false);
    } catch (e) { /* no music */ }
    if (!sounded) { try { window.MM.Audio.SFX[perfect ? 'pickup' : 'click'](); } catch (e) { /* no audio */ } }
    // a plant already there grows a step; otherwise a new one (the oldest gives way when the forest is full)
    const oak = G.streak % 8 === 0;
    const lvl = oak ? 3 : perfect ? 2 : 1;
    const on = G.plants.find((p) => (p.u - n.u) ** 2 + (p.v - n.v) ** 2 < 100);
    if (on) { if (on.kind === 'sap' && on.lvl < 3) { on.lvl = Math.min(3, Math.max(on.lvl + 1, lvl)); on.grow = 1; } on.hp = Math.min(on.hp + 3, maxHp(on)); }
    else { if (G.plants.length >= MAX_PLANTS) fell(G.plants.find((q) => q.kind === 'sap') || G.plants[0]); plant(n.u, n.v + 4, 'sap', lvl); }
    burst(n.u, n.v, perfect, oak);
    word(n, oak ? 'OAK!' : perfect ? 'PERFECT' : onBeat ? 'GOOD' : 'QUICK', perfect || oak ? GOLD : GREEN);
  }
  const maxHp = (p) => (p.kind === 'sap' ? SAP.hp[p.lvl] : BRANCH[p.kind] ? BRANCH[p.kind].hp : SHRUB_HP[p.lvl]);
  function plant(u, v, kind, lvl) {
    const p = { u, v, kind, lvl, hp: 0, born: G.t, grow: 1, beats: 0, sway: rand(0, TAU) };
    p.hp = maxHp(p);
    G.plants.push(p); G.planted++;
  }
  // the seed lands hard: people right there go over, the rest get pushed back
  function burst(u, v, perfect, big) {
    const pw = LV().power;
    const r = (big ? 34 : perfect ? 26 : 20) * Math.sqrt(pw); // at least the circle's own size (NOTE_R), so a hit lands on what you saw
    let downs = 0; // the nearest few go over; everyone else round it gets shoved
    const hit = [];
    near(u, v, r, (e, du, dv) => { if (!e.dead) hit.push([du * du + dv * dv, e, du, dv]); });
    hit.sort((a, b) => a[0] - b[0]);
    hit.forEach(([, e, du, dv]) => {
      const d = Math.hypot(du, dv) || 1;
      // quick taps knock over the three nearest, perfect ones four, an oak twelve (times the level's power)
      if (downs < Math.round((big ? 12 : perfect ? 4 : 3) * pw)) { downs++; hurt(e, e.type === 'intern' ? 1 : 2, du / d, dv / d); }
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
    const shoot = (u, v, range, n, dmg) => { // returns how many it threw
      for (let k = 0; k < n; k++) {
        const e = nearest(u, v, range); if (!e) return k;
        G.shots.push({ u0: u, v0: v - 4, e, t: 0, dur: 0.22, dmg });
        if (e.type === 'intern') e.marked = true; // next one picks someone else
        threw = true;
      }
      return n;
    };
    shoot(ORIGIN().u, ORIGIN().v - 10, 70, 1, 1); // the protester
    let drummed = false;
    for (const t of G.towers) {
      t.beats++;
      if (t.beats % 3 === 0 && shoot(t.u, t.v - 8, DRUM.range[t.lvl], DRUM.shots[t.lvl], 1)) { drummed = true; t.hitT = 1; }
    }
    if (drummed) { try { M.tick('thud'); } catch (e) { /* fine */ } }
    for (const p of G.plants) {
      p.beats++;
      if (p.kind === 'sap' && (p.beats % 3 === 0)) shoot(p.u, p.v, SAP.range[p.lvl], SAP.shots[p.lvl], 1); // every third beat (was every other: too easy)
      if (p.kind === 'pine' && p.beats % 2 === 0) { // the toughest person in range
        let best = null; near(p.u, p.v, BRANCH.pine.range, (e) => { if (!e.dead && (!best || e.hp > best.hp)) best = e; });
        if (best) { G.shots.push({ u0: p.u, v0: p.v - 12, e: best, t: 0, dur: 0.3, dmg: BRANCH.pine.dmg }); threw = true; }
      }
      if (p.kind === 'willow' && p.beats % 2 === 0) { // a whip round it
        const hit = []; near(p.u, p.v, BRANCH.willow.r, (e, du, dv) => { if (!e.dead) hit.push([du * du + dv * dv, e, du, dv]); });
        if (hit.length) {
          hit.sort((a, b) => a[0] - b[0]);
          hit.forEach(([, e, du, dv], i) => { const d = Math.hypot(du, dv) || 1; if (i < BRANCH.willow.downs) hurt(e, 1, du / d, dv / d); e.kx += (du / d) * 50; e.kv += (dv / d) * 50; if (e.state === 'chop') e.state = 'walk'; });
          G.fx.push({ kind: 'ring', u: p.u, v: p.v - 4, t: 0, life: 0.35, r: BRANCH.willow.r, col: LEAF2 }); threw = true;
        }
      }
      if (p.kind === 'sap' && p.lvl >= 3) growUp(p);
      if (p.kind === 'sap' && p.beats % 8 === 0 && p.lvl < 3) { p.lvl++; p.hp = Math.min(p.hp + 3, maxHp(p)); p.grow = 1; } // grows every two bars it survives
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
    if (G.state !== 'build') fillChart(rt);
    for (const n of G.notes) if (!n.done && rt > n.at + GOOD) {
      n.done = true;
      if (n.shown) { n.missed = true; G.lvMiss++; if (G.streak) { G.streak = 0; streakUi(); } }
    }
    if (G.state === 'build' && G.toPlace <= 0 && (G.buildT -= dt) <= 0) startDay();
    for (const t of G.towers) { t.grow = Math.max(0, t.grow - dt * 3); t.hitT = Math.max(0, (t.hitT || 0) - dt * 4); }
    // waves
    if (G.state === 'play') { G.waveT += dt; while (G.spawns.length && G.spawns[0].t <= G.waveT) spawn(G.spawns.shift()); }
    if (G.state === 'play' && !G.spawns.length && !G.loggers.some((e) => !e.dead)) endNight();
    if (G.state === 'day') { G.dayT -= dt; if (G.dayT <= 0) nextWave(); }
    G.night = clamp(G.night + (G.state === 'play' ? dt : -dt) * 0.8, 0, 1);
    buildGrid();
    const o = ORIGIN();
    // only so many fit round the trunk: the rest wait their turn, so the tree wears down steadily instead of melting
    let sawing = 0; for (const e of G.loggers) if (!e.dead && e.state === 'saw') sawing++;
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
      if (dist < 16 + d.h) { if (sawing < SAW_SLOTS) { e.state = 'saw'; sawing++; } continue; }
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
    G.state = 'over'; G.tree.hp = 0; promptUi();
    setTimeout(() => {
      $('over-p').textContent = `Night ${G.wave}. ${G.kos} people knocked over, ${G.planted} things planted, ${G.towers.length} drummer${G.towers.length === 1 ? '' : 's'}, best streak ${G.best}.`;
      $('over').classList.remove('hidden');
    }, 1400);
  }

  // ---- drawing ----
  function render() {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.drawImage(paper, 0, 0, W, H);
    if (!G) { drawTree(); return; }
    if (G.night > 0.01) { cx.fillStyle = `rgba(32,38,84,${0.2 * G.night})`; cx.fillRect(0, 0, W, H); } // nightfall
    const bp = G.beatPulse || 0;
    drawPlants(bp);
    drawTowers(bp);
    drawTree();
    drawLoggers();
    drawNotes(bp); // over the plants and people, so the circles always show
    // acorns in flight
    cx.fillStyle = '#8B5A2B'; cx.beginPath();
    for (const s of G.shots) {
      const k = clamp(s.t / s.dur, 0, 1); const u = s.u0 + (s.e.u - s.u0) * k, v = s.v0 + (s.e.v - s.v0) * k - Math.sin(k * Math.PI) * 10;
      const x = sx(u, v), y = sy(u, v); cx.moveTo(x + 1.6 * S, y); cx.arc(x, y, 1.6 * S, 0, TAU);
    }
    cx.fill();
    drawFx();
  }
  function drawPlants(bp) {
    // trunks
    cx.strokeStyle = INK; cx.lineWidth = Math.max(1, 0.9 * S); cx.lineCap = 'round'; cx.beginPath();
    for (const p of G.plants) if (p.kind !== 'shrub') { const x = sx(p.u, p.v), y = sy(p.u, p.v); const h = (p.kind === 'sap' ? 3 + p.lvl * 2.2 : 6) * S; cx.moveTo(x, y); cx.lineTo(x + Math.sin(p.sway + G.t) * 0.4 * S, y - h); }
    cx.stroke();
    // canopies and hedges: one fill and one outline for all
    const blobs = [];
    for (const p of G.plants) {
      const x = sx(p.u, p.v), y = sy(p.u, p.v);
      const g = 1 + p.grow * 0.35 + bp * 0.08;
      if (p.kind === 'pine' || p.kind === 'willow') continue; // drawn below
      if (p.kind === 'sap') { const h = (3 + p.lvl * 2.2) * S; blobs.push([x + Math.sin(p.sway + G.t) * 0.6 * S, y - h, (2.2 + p.lvl * 1.4) * S * g, p]); }
      else { const r = (3.2 + p.lvl * 1.1) * S * g; blobs.push([x - r * 0.55, y - r * 0.5, r * 0.7, p], [x + r * 0.5, y - r * 0.55, r * 0.75, p], [x, y - r * 0.95, r * 0.8, p]); }
    }
    cx.fillStyle = LEAF; cx.beginPath(); for (const b of blobs) if (b[3].kind === 'sap') { cx.moveTo(b[0] + b[2], b[1]); cx.arc(b[0], b[1], b[2], 0, TAU); } cx.fill();
    cx.fillStyle = LEAF2; cx.beginPath(); for (const b of blobs) if (b[3].kind !== 'sap') { cx.moveTo(b[0] + b[2], b[1]); cx.arc(b[0], b[1], b[2], 0, TAU); } cx.fill();
    cx.lineWidth = Math.max(0.8, 0.7 * S); cx.beginPath(); for (const b of blobs) { cx.moveTo(b[0] + b[2], b[1]); cx.arc(b[0], b[1], b[2], 0, TAU); } cx.stroke();
    // pines: three stacked triangles, dark; willows: a wide dome with hanging strands
    const big = G.plants.filter((p) => p.kind === 'pine' || p.kind === 'willow');
    if (big.length) {
      cx.lineWidth = Math.max(0.8, 0.7 * S); cx.lineJoin = 'round';
      cx.fillStyle = '#3E7444'; cx.beginPath();
      for (const p of big) if (p.kind === 'pine') {
        const x = sx(p.u, p.v), y = sy(p.u, p.v), g = (1 + p.grow * 0.35 + bp * 0.08) * S;
        for (let i = 0; i < 3; i++) { const top = y - (10 + i * 4.5) * g, w = (7 - i * 1.8) * g; cx.moveTo(x, top - 6 * g); cx.lineTo(x + w, top + 2 * g); cx.lineTo(x - w, top + 2 * g); cx.closePath(); }
      }
      cx.fill(); cx.stroke();
      cx.fillStyle = '#93BF6A'; cx.beginPath();
      for (const p of big) if (p.kind === 'willow') { const x = sx(p.u, p.v), y = sy(p.u, p.v) - 9 * S, r = 8 * S * (1 + p.grow * 0.35 + bp * 0.08); cx.moveTo(x + r, y); cx.arc(x, y, r, Math.PI, 0); cx.closePath(); }
      cx.fill(); cx.stroke();
      cx.strokeStyle = LEAF2; cx.beginPath();
      for (const p of big) if (p.kind === 'willow') { const x = sx(p.u, p.v), y = sy(p.u, p.v) - 9 * S, sw = Math.sin(G.t * 2 + p.sway) * 1.2 * S; for (let i = -3; i <= 3; i++) { const a = x + i * 2.4 * S; cx.moveTo(a, y); cx.quadraticCurveTo(a + sw, y + 4 * S, a + sw * 1.5, y + 8 * S); } }
      cx.stroke(); cx.strokeStyle = INK;
    }
    // hurt plants: a little red nick
    cx.strokeStyle = RED; cx.beginPath();
    for (const p of G.plants) if (p.hp < maxHp(p) * 0.6) { const x = sx(p.u, p.v), y = sy(p.u, p.v); cx.moveTo(x - 2 * S, y - 1 * S); cx.lineTo(x + 2 * S, y - 2.5 * S); }
    cx.stroke();
  }
  // a drummer on a stump: a white figure with a gold drum, arms up on the beat; gold dots for its level. While you place
  // them, each one shows its reach.
  function drawTowers(bp) {
    if (!G.towers.length) return;
    const lw = Math.max(0.9, 0.8 * S);
    if (G.state === 'build') {
      cx.strokeStyle = 'rgba(224,162,30,0.45)'; cx.lineWidth = 1; cx.setLineDash([3, 4]); cx.beginPath();
      for (const t of G.towers) { const x = sx(t.u, t.v), y = sy(t.u, t.v), r = DRUM.range[t.lvl] * S; cx.moveTo(x + r, y); cx.arc(x, y, r, 0, TAU); }
      cx.stroke(); cx.setLineDash([]);
    }
    for (const t of G.towers) {
      const x = sx(t.u, t.v), y = sy(t.u, t.v), k = S * (1.5 + t.lvl * 0.1) * (1 + t.grow * 0.3), hit = Math.max(t.hitT || 0, bp * 0.5);
      cx.strokeStyle = INK; cx.lineWidth = lw; cx.lineCap = 'round';
      cx.fillStyle = '#C9A27A'; cx.beginPath(); cx.ellipse(x, y, 7 * k, 2.6 * k, 0, 0, TAU); cx.fill(); cx.stroke(); // stump
      cx.fillStyle = GOLD; cx.beginPath(); cx.rect(x + 1 * k, y - 6.5 * k, 5 * k, 4.5 * k); cx.fill(); cx.stroke(); // drum
      cx.beginPath(); // the drummer
      cx.moveTo(x - 2 * k, y - 1.5 * k); cx.lineTo(x - 2 * k, y - 8 * k);
      cx.moveTo(x - 2 * k, y - 6.5 * k); cx.lineTo(x + 2.5 * k, y - (7.5 + hit * 3) * k);
      cx.moveTo(x - 2 * k, y - 6.5 * k); cx.lineTo(x + 4.5 * k, y - (6.8 + hit * 2) * k);
      cx.stroke();
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x - 2 * k, y - 10 * k, 2 * k, 0, TAU); cx.fill(); cx.stroke();
      cx.fillStyle = GOLD; cx.beginPath();
      for (let i = 0; i < t.lvl; i++) { const dx = x + (i - (t.lvl - 1) / 2) * 4 * S, dy = y + 6.5 * S; cx.moveTo(dx + 1.6 * S, dy); cx.arc(dx, dy, 1.6 * S, 0, TAU); }
      cx.fill(); cx.lineWidth = 0.8; cx.stroke();
    }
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
  // the yellow circles: a gold disc that pops up with a ring closing onto it (closed = the beat), then fades away just
  // after the beat. A faint frame round the page thumps on every beat.
  function drawNotes(bp) {
    const rt = RT(), lead = LEAD(), prev = PREVIEW();
    // a faint path from each circle to the next, so you can see where the tune goes
    const up = G.notes.filter((n) => n.shown && !n.done);
    if (up.length > 1) {
      cx.strokeStyle = 'rgba(224,162,30,0.35)'; cx.lineWidth = 2; cx.setLineDash([2, 5]); cx.beginPath();
      cx.moveTo(sx(up[0].u, up[0].v), sy(up[0].u, up[0].v));
      for (let i = 1; i < up.length; i++) cx.lineTo(sx(up[i].u, up[i].v), sy(up[i].u, up[i].v));
      cx.stroke(); cx.setLineDash([]);
    }
    for (const n of up) {
      const k = (n.at - rt) / lead; // 1 when it goes live, 0 on its beat, below 0 after
      if (k > 1) { // still coming: a faint outline that firms up
        const a = clamp(1 - (k - 1) * lead / prev, 0, 1);
        cx.globalAlpha = 0.15 + a * 0.4; cx.strokeStyle = '#B07A00'; cx.lineWidth = 1.5; cx.setLineDash([3, 3]);
        cx.beginPath(); cx.arc(sx(n.u, n.v), sy(n.u, n.v), (n.half ? NOTE_R_HALF : NOTE_R) * S * 0.8, 0, TAU); cx.stroke(); cx.setLineDash([]);
        continue;
      }
      const x = sx(n.u, n.v), y = sy(n.u, n.v);
      const pop = clamp((1 - k) / 0.18, 0, 1), ease = 1 - (1 - pop) * (1 - pop); // a quick pop-in
      const fade = k < 0 ? clamp(1 + (k * lead) / GOOD, 0, 1) : 1;
      const r = (n.half ? NOTE_R_HALF : NOTE_R) * S * (0.5 + 0.5 * ease) * (1 + clamp(1 - Math.abs(k) * 3, 0, 1) * 0.12);
      cx.globalAlpha = fade;
      cx.fillStyle = `rgba(255,194,74,${0.6 + clamp(1 - Math.abs(k) * 2, 0, 1) * 0.3})`; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill();
      cx.strokeStyle = INK; cx.lineWidth = 2; cx.stroke();
      if (k > 0) { cx.strokeStyle = '#E0A21E'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, y, r + k * 18 * S, 0, TAU); cx.stroke(); }
    }
    cx.globalAlpha = 1;
    if (bp > 0.01) { cx.strokeStyle = `rgba(63,122,58,${0.18 * bp})`; cx.lineWidth = 6; cx.strokeRect(3, 3, W - 6, H - 6); }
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
  startButtons();
  $('btn-go').onclick = start;
  $('btn-again').onclick = start;
  addEventListener('resize', resize);
  resize();
  lastPointer.x = W / 2; lastPointer.y = H / 2;
  requestAnimationFrame(frame);

  // a test player (?bot=1 in the link, or FOREST_BOT = true): taps each circle on its beat (a little loose), or soon
  // after it shows up with FOREST_BOT_FAST, and skips some
  const botPlan = new Map();
  function bot() {
    if (!G || G.state === 'over') return;
    if (G.state === 'build') { if (G.toPlace > 0 && window.FOREST_BOT_NODRUM) G.toPlace = 0; if (G.toPlace > 0 && Math.random() < 0.05) { const u = rand(30, WU - 30), v = rand(FRONT(), ORIGIN().v - 30); tap(sx(u, v), sy(u, v)); } return; }
    const rt = RT();
    for (const n of G.notes) {
      if (!isLive(n, rt)) continue;
      // FOREST_BOT_FAST: taps each circle a moment after it shows up; otherwise waits for its beat
      if (!botPlan.has(n)) botPlan.set(n, { d: window.FOREST_BOT_FAST ? rt + rand(0.18, 0.4) - n.at : (Math.random() - 0.5) * 2 * (window.FOREST_BOT_SLOP || 0.11), skip: Math.random() > (window.FOREST_BOT_SKILL || 0.85) });
      const b = botPlan.get(n);
      if (b.skip || rt < n.at + b.d) continue;
      tap(sx(n.u, n.v), sy(n.u, n.v));
    }
    if (botPlan.size > 200) botPlan.clear();
  }
  if (/[?&]bot=1/.test(location.search)) window.FOREST_BOT = true;
  window.FOREST = { get G() { return G; }, spawn: (type, u) => spawn({ type, u }), start, update, render, tap, sx, sy, get S() { return S; } };
})();
