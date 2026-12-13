// Tree's Company: forest test (2026-12-04). A zoomed-out map: the tree stands at the edge (bottom on a phone held
// upright, left on a wide screen), the logging company walks in from the far side, and every tap on the beat plants
// something where you tap. Only the songs and the beat clock come from the main game (js/audio.js, rig/music.js).
//
// World coordinates: u runs across the map (0..WU), v runs from the logging company (0) to the tree (WV).
(function () {
  'use strict';
  const ACORN = '<svg class="acorn" viewBox="0 0 16 18" aria-hidden="true"><path d="M3 8 C3 14 6 17 8 17 C10 17 13 14 13 8 Z" fill="#C98A4B" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M1.8 8.2 C2 4.5 5 3.2 8 3.2 C11 3.2 14 4.5 14.2 8.2 Z" fill="#7A5230" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 3.2 C8 2 8.6 1.2 9.6 0.9" fill="none" stroke="#23264D" stroke-width="1.4" stroke-linecap="round"/></svg>'; // the seed, inked (2026-12-10; was the chestnut emoji)
  const INK = '#23264D', PAPER = '#FBFAF4', GREEN = '#3F7A3A', LEAF = '#7DAE5A', LEAF2 = '#5E9246', GOLD = '#FFC24A', RED = '#D9483B', VEST = '#F08A24';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const $ = (id) => document.getElementById(id);

  // ---- rhythm: the main game's clock (what the player hears now) ----
  // M is whichever player the song choice uses: the main game's (the medley of tunes) or the recording player
  // (forest/record.js: the user's own songs). Both answer the same questions, so the rest of the game doesn't care.
  const MUSIC = window.RigMusic, REC = window.ForestRec;
  const PG = window.ForestProgress; // ranks, records, seeds and the looks they buy (forest/progress.js)
  let M = MUSIC;
  let syncOffset = 0;
  try { syncOffset = (+localStorage.getItem('sitin_sync') || 0) / 1000; } catch (e) { /* none */ }
  // A SMOOTH CLOCK (2026-12-09; the user: What is War "is still jumping" on the iPhone). Safari moves the audio clock
  // in steps (one audio buffer at a time) and keeps changing its idea of the output latency, so the crates, which are
  // placed by that clock, stuttered and jumped. Now the game runs on the frame clock (performance.now) tied to the
  // audio clock by an offset that only eases toward it, never steps back, and snaps only on a real break (start,
  // pause, a seek: off by more than 0.25 s). Taps are judged on the same clock, so what you see is what counts.
  // TIMING SET BY HAND (v44, for Bluetooth headphones, which play everything a beat-fraction late and often don't tell
  // the browser): handOffset is in the song clock itself, so the crates, the lyrics and the judging all move together.
  // The learned syncOffset above still rides on top of it and only judges.
  let handOffset = 0;
  try { handOffset = clamp((+localStorage.getItem('forest_timing') || 0) / 1000, -0.2, 0.5); } catch (e) { /* none */ }
  let smo = null;
  function songClock() {
    const raw = M.now() - M.latency() - handOffset, p = performance.now() / 1000, want = raw - p;
    if (!smo || Math.abs(want - smo.off) > 0.25) { smo = { off: want, last: raw }; return raw; }
    smo.off += (want - smo.off) * 0.04;
    const v = Math.max(smo.last, smo.off + p); smo.last = v; return v;
  }
  const RT = () => { try { return songClock() - syncOffset; } catch (e) { return performance.now() / 1000; } };
  // WHAT YOU SEE (2026-12-09; the user, on iPhone: the hit place "keeps skipping up the screen", still after three
  // fixes). The learned timing (syncOffset, from your taps every 12 hits) used to move every crate at once by up to
  // 60 ms, about 18 px, and up when you tap a bit late. Now the crates are drawn on the plain song clock and never
  // move for it; the learned offset only decides how a tap is judged.
  const VT = () => { try { return songClock(); } catch (e) { return performance.now() / 1000; } };
  // SONG TIME (v43): seconds into THIS song. The audio clock runs on from song to song (and through the first download), so
  // anything timed from the song's start (intro, lyrics, solos, the star drop) must be read against the song's own zero.
  const songZero = () => { try { if (M.songStart) return M.songStart(); } catch (e) { /* fine */ } return (G && G.zero) || 0; };
  const songT = () => RT() - songZero();
  const BL = () => { try { return M.beatLen(); } catch (e) { return 0.5; } };
  const PERFECT = 0.12, GOOD = 0.2; // seconds either side of the beat (a circle stays up until GOOD after its beat)

  // ---- tuning ----
  const MAX_PLANTS = 18; // the oldest plant gives way past this (was 30: a full forest of throwers made it easy)
  const SAW_SLOTS = 8; // people sawing the tree at once
  const YARD = 52; // the logging company's yard (above the dashed line): nothing grows there
  const TYPES = {
    intern: { hp: 1, speed: 32, chop: 1, saw: 0.22, h: 7 },
    doug: { hp: 8, speed: 15, chop: 3, saw: 1, h: 9.5 },
    harvester: { hp: 60, speed: 8, chop: 99, saw: 2.5, h: 14 }
  };
  const SAP = { range: [0, 34, 42, 52], shots: [0, 1, 1, 2], hp: [0, 4, 6, 9] };
  const SHRUB_HP = [0, 10, 16, 24];

  // ---- screen ----
  const cv = $('c'); const cx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, S = 1, land = false, WU = 360, WV = 640, offA = 0, offL = 0;
  let paper = null;
  // STEADY LAYOUT (2026-12-09; the user: "on mobile the place where the user hits the notes keeps skipping up the
  // screen"). On iPhone Safari a tap near the bottom brings the toolbar back, the page gets shorter, a resize fires and
  // the whole map (pads included) used to be laid out again, higher up. Now the map is laid out for the SHORTEST
  // height seen at this width (toolbar showing), so it never moves when the toolbar comes and goes; when the toolbar
  // hides there is just a little more paper under the pads. A new width (turning the phone) starts afresh. The
  // home-indicator strip is kept clear too, so the pads are not under it.
  let layW = 0, layH = 0;
  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const STANDALONE = navigator.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
  const safeBottom = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom);width:1px;visibility:hidden'; document.body.appendChild(d); const h = d.offsetHeight || 0; d.remove(); return Math.min(h, 40); };
  // FIXED TO THE SMALLEST SCREEN (v43): Safari says up front how tall the page is with its toolbar showing (100svh) and
  // hidden (100lvh). Neither moves as the toolbar comes and goes. The map is laid out for the first and the paper is
  // painted for the second, so on a phone the toolbar can do what it likes: nothing is laid out or painted again.
  // (Before, the first time the toolbar popped up in a song the height shrank and everything jumped up.)
  const ruler = document.createElement('div'); ruler.style.cssText = 'position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none'; document.body.appendChild(ruler);
  const tall = (unit) => { ruler.style.height = '0'; ruler.style.height = '100' + unit; return ruler.offsetHeight || 0; };
  let laid = '';
  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    const small = TOUCH ? tall('svh') : 0, big = small ? tall('lvh') : 0;
    if (small) H = Math.max(H, big);
    // v42 (2026-12-11; the user: "the glitch where the screen goes up and down"): on a phone the pads sat on the very
    // bottom edge, and a tap there makes iPhone Safari pop its toolbar out and back, shoving the whole page. Touch
    // screens keep a strip clear under the pads (bigger in Safari than full screen from the Home Screen).
    const gap = TOUCH ? (STANDALONE ? 10 : 30) : 0;
    if (small) { layW = W; layH = small - (STANDALONE ? safeBottom() : 0) - gap; } // the toolbar covers the home strip in Safari
    else if (W !== layW || !layH) { layW = W; layH = H - safeBottom() - gap; } else layH = Math.min(layH, H - safeBottom() - gap);
    const now = [W, H, layH, dpr].join('|'); if (now === laid) return; laid = now; // nothing changed: don't repaint
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    // UPRIGHT EVERYWHERE (2026-12-07): on a wide screen the map used to turn sideways (tree on the left), which stacked
    // the logs down the left edge, so the keys ran top to bottom. Now it stands upright in the middle of the screen,
    // logs along the bottom as on a phone, and the keys run left to right like the logs (the user picked this).
    land = false;
    const across = land ? layH : W, along = land ? W : layH;
    WU = 360; S = across / WU; WV = clamp(along / S, 560, 820); S = Math.min(across / WU, along / WV);
    offA = (across - WU * S) / 2; offL = (along - WV * S) / 2;
    makePaper();
    if (typeof sidesLayout === 'function' && G) sidesLayout();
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
    // on a wide screen, the map is a tall strip in the middle: shade the sides and rule its edges
    if (offA > 8) {
      p.fillStyle = 'rgba(35,38,77,0.05)'; p.fillRect(0, 0, offA, H); p.fillRect(offA + WU * S, 0, W - offA - WU * S, H);
      p.strokeStyle = 'rgba(35,38,77,0.25)'; p.lineWidth = 1.5; p.beginPath();
      p.moveTo(offA, 0); p.lineTo(offA, H); p.moveTo(offA + WU * S, 0); p.lineTo(offA + WU * S, H); p.stroke();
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
  }

  // ---- state ----
  let G = null;
  const ORIGIN = () => ({ u: WU / 2, v: WV - 116 }); // the tree, above the row of logs (was WV - 62)
  const FRONT = () => YARD + (ORIGIN().v - YARD) * 0.55; // circles land only below this line
  // (the night picker is gone: one long level per song, just Beginner or Expert; the user, 2026-12-09)
  // THE SONG (2026-12-08): the medley of tunes you know, or one of the user's own recordings (forest/songs), picked on
  // the title and game-over cards. A recording plays through from night to night at its own tempo.
  let songPick = 'medley';
  try { songPick = localStorage.getItem('forest_song') || 'teambuilding'; } catch (e) { songPick = 'teambuilding'; }
  if (songPick === 'banana') songPick = 'teambuilding'; // the lesson song took Banana's place (2026-12-09)
  const ownSongs = () => { try { return REC ? REC.songs() : []; } catch (e) { return []; } };
  // SEVERAL SONGS PER LESSON (2026-12-09; the user: "multiple songs for each choice so the user never knows what they
  // will get"). A song file names its lesson with group (its first song's id; a lesson's first song has none). You
  // pick the LESSON (songPick is the group); each game plays one of its songs at random, never the one it played
  // last time. Records, ranks and the lesson's obstacles go by the lesson.
  const groupOf = (q) => q.group || q.id;
  const lessons = () => { const out = []; for (const q of ownSongs()) if (!out.some((l) => l.id === groupOf(q))) out.push({ id: groupOf(q), name: q.lesson || q.name }); return out; };
  if (songPick !== 'medley' && !lessons().some((q) => q.id === songPick)) songPick = 'medley';
  const isRec = () => songPick !== 'medley';
  const chosen = {}; // lesson -> the song picked for its next game (picked early so it can download while you read)
  function playId() {
    const g = songPick; if (chosen[g]) return chosen[g];
    const all = ownSongs().filter((q) => groupOf(q) === g).map((q) => q.id);
    let last = ''; try { last = localStorage.getItem('forest_last_' + g) || ''; } catch (e) { /* fine */ }
    if (window.FOREST_SONG_ID && all.includes(window.FOREST_SONG_ID)) return (chosen[g] = window.FOREST_SONG_ID); // tests: one song
    const want = songChoice(g); if (want !== 'random' && all.includes(want)) return (chosen[g] = want); // picked from the list
    const pool = all.length > 1 ? all.filter((id) => id !== last) : all;
    return (chosen[g] = pool[Math.floor(Math.random() * pool.length)] || g);
  }
  function played(g, id) { delete chosen[g]; try { localStorage.setItem('forest_last_' + g, id); } catch (e) { /* fine */ } }
  // PICK A SONG, OR LET IT SURPRISE YOU (2026-12-10; the user: "pick a song from a list OR just click a lesson and it
  // randomize which song"). Under the lessons, the picked lesson's songs: "🎲 Surprise me" (the default: random, never
  // the last one twice) or one song by name. Kept per lesson (forest_songpick_<lesson>).
  // a song's best rank on the picked level, as a small graded circle on its button (nothing until it's been played)
  function songBadge(id) {
    if (id === 'random') return ''; const r = PG.songRec(id); const L = r && r.ranks[pickedLevel()]; if (!L) return '';
    const fc = r.fc[pickedLevel()]; return `<b class="grade r${L}" title="best rank">${L}</b>${fc ? `<em class="fcb">${fc}</em>` : ''}`;
  }
  function songChoice(g) { try { return localStorage.getItem('forest_songpick_' + g) || 'random'; } catch (e) { return 'random'; } }
  // THE PICKER (v41, 2026-12-11; the user: "nothing is in line, it looks cluttered and silly, you can only pick a few
  // songs"): one tidy list of lessons, each with how many songs it has; the picked one opens to list all its songs
  // (Surprise me first), each with its solo tag and best rank. The warm-up medley sits last. The game-over card uses it too.
  const SOLO_TAG = { guitar: 'guitar solo', bass: 'bass solo', sax: 'sax solo', banjo: 'banjo duel', rap: 'rap solo' };
  function songButtons() {
    const all = ownSongs(), pickNow = songChoice(songPick);
    const list = lessons().map((l) => ({ ...l, songs: all.filter((q) => groupOf(q) === l.id) })).concat([{ id: 'medley', name: 'Warm-up: tunes you know', songs: [], warm: true }]);
    const songRow = (q) => `<button data-song="${q.id}" class="srow${q.id === pickNow ? ' on' : ''}"><span class="nm">${q.name}</span>` +
      `<span class="tags">${q.solo ? `<i class="stamp">${SOLO_TAG[q.solo.parts[0][2]] || 'solo'}</i>` : ''}${songBadge(q.id)}</span></button>`;
    const html = '<span class="lbl">Pick a lesson</span><div class="lessons">' + list.map((l) => {
      const on = l.id === songPick, n = l.songs.length;
      let body = '';
      if (on && n > 1) body = `<div class="picks"><button data-song="random" class="srow dice${pickNow === 'random' ? ' on' : ''}"><span class="nm">Surprise me</span><span class="tags"><small>any of the ${n}</small></span></button>` + l.songs.map(songRow).join('') + '</div>';
      if (on && l.id !== 'medley') body += PG.recordsHtml(songPick);
      return `<div class="lesson${on ? ' on' : ''}${l.warm ? ' warm' : ''}"><button data-id="${l.id}" class="lrow${on ? ' on' : ''}"><span class="nm">${l.name}</span>` +
        `<small>${l.warm ? 'no lesson' : n === 1 ? '1 song' : n + ' songs'}</small></button>${body}</div>`;
    }).join('') + '</div>';
    for (const row of document.querySelectorAll('.songs')) {
      row.innerHTML = html;
      row.onclick = (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        const sid = b.dataset.song;
        if (sid) { try { localStorage.setItem('forest_songpick_' + songPick, sid); } catch (e) { /* fine */ } delete chosen[songPick]; REC.preload(playId()); songButtons(); return; }
        const id = b.dataset.id; if (!id) return;
        songPick = id; try { localStorage.setItem('forest_song', id); } catch (e) { /* fine */ }
        if (isRec()) REC.preload(playId()); // start downloading its song now, so Start waits less
        songButtons();
        const open = row.querySelector('.lesson.on'); if (open && open.scrollIntoView) open.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
    }
  }
  function newGame() {
    // switch players: stop the other one, and start a recording from the top
    try { (isRec() ? MUSIC : REC).stop('external'); } catch (e) { /* fine */ }
    try { if (isRec()) REC.stop('external'); } catch (e) { /* fine */ }
    M = isRec() ? REC : MUSIC;
    G = {
      state: 'play', wave: 0, t: 0, tree: { hp: 100, max: 100, hitT: 0 }, lt: { who: (titleLT = G ? pickLT() : titleLT), say: '', sayT: 0, next: rand(10, 16), hurtSaid: false },
      loggers: [], plants: [], shots: [], fx: [], words: [], spawns: [], waveT: 0,
      lastPh: null, beatN: 0, pulse: 0, notes: [], chartStep: null, streak: 0, best: 0, kos: 0, planted: 0, night: 0, dayT: 0,
      towers: [], toPlace: 0, buildT: 0, lvHit: 0, lvMiss: 0, logs: LEVELS[pickedLevel()].logs || 3, kick: [], holds: [],
      score: 0, seeds: 0, ranks: [], lv: newStats(), pick: songPick, card: false, playId: isRec() ? playId() : ''
    };
    if (isRec()) played(songPick, G.playId);
    rolled = 0; shownScore = -1; sideKey = ''; sidesLayout();
    G.lyrics = lyricsFor(G.playId); G.lyrLit = [];
    { const sr = isRec() ? PG.songRec(G.playId) : null; G.best0 = (sr && sr.score) || 0; G.bestSaid = false; G.stamp = null; G.intro = null; }
    G.bl = isRec() ? medianBeat(G.playId) : 0;
    G.soloParts = soloFor(G.playId); G.soloOn = null; G.soloT = 0;
    G.gold = goldPlan(); G.shout = null;
    scoreUi();
    startDay();
  }
  // one day and night's acorns, for its rank: perfect, good, quick, missed, and its longest streak
  const newStats = () => ({ p: 0, g: 0, q: 0, m: 0, best: 0 });
  function startButtons() {
    for (const row of document.querySelectorAll('.starts')) {
      row.innerHTML = '<span>Level</span><div class="seg">' + LEVEL_PICKS.map((q) => `<button class="lvl${q.id === levelPick ? ' on' : ''}" data-lv="${q.id}">${LEVELS[q.i].name}</button>`).join('') +
        '</div>';
      row.onclick = (ev) => {
        const lv = ev.target.dataset && ev.target.dataset.lv;
        if (lv) { levelPick = lv; try { localStorage.setItem('forest_level', lv); } catch (e) { /* fine */ } startButtons(); songButtons(); return; } // (the rank badges are per level)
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
  // A MEDLEY (the user: "the beat gets so repetitive"): a song used to play all day and night, its 4-8 bars round and
  // round. Now each song plays about 16 bars and the next takes over on the same beat (M.queue), with its name shown.
  function nextSong() {
    if (!G.folk || !G.folk.length) { G.folk = []; try { G.folk = M.FOLK.map((t) => t.id).filter((id) => id !== G.lastSong).sort(() => Math.random() - 0.5); } catch (e) { /* none */ } }
    return (G.lastSong = G.folk.shift());
  }
  function queueNext() {
    try { M.queue(nextSong(), Math.max(1, Math.round(256 / M.songSteps()))); } catch (e) { /* no music */ }
  }
  function startDay() {
    if (isRec()) { try { M.start('forest', { id: G.playId }); } catch (e) { /* no music */ } } // keeps playing from yesterday
    else { try { M.start('forest', { solo: true, bpm: TEMPO(), id: nextSong() }); } catch (e) { /* no music */ } }
    if (G.zero == null) G.zero = RT();
    try { G.song = M.track(); } catch (e) { G.song = ''; }
    if (!isRec()) queueNext();
    G.notes = []; G.holds = []; G.holdEnd = 0; G.chartStep = null; G.lastPh = null; G.lvHit = 0; G.lvMiss = 0; G.lv = newStats(); G.level = levelFor(G.wave + 1);
    G.state = 'day'; G.dayT = (DAY_BEATS() + 4) * BL(); // + the bar of drums that counts the tune in
    const song = G.song;
    if (isRec() && G.wave === 0) { startIntro(); return; }
    banner(`Day ${G.wave + 1}`, `${song ? `♪ ${song} · ` : ''}${LV().name}${G.wave === 0 ? (isRec() ? ' · tap a pad as its crate lands' : ' · tap a pad as its crate lands: you play the song') : isRec() ? '' : ` · ${TEMPO()} beats a minute`}`);
    $('hud-wave').textContent = `Day ${G.wave + 1} · ${LV().name}`;
  }
  const EXPERT = () => levelPick === 'expert';
  function nextWave() {
    const first = G.state !== 'play';
    G.wave++; G.waveT = 0; G.spawns = planWave(G.wave + (EXPERT() ? 2 : 0)); G.state = 'play';
    if (first) banner(`Here come ${foes().crowd}`, G.song ? `♪ ${G.song}` : '');
    else if (G.spawns.some((s) => s.type === 'harvester')) banner('More coming', 'with a machine');
    if (Math.random() < 0.5) setTimeout(() => ltSay(), 2600); // after the banner
    $('hud-wave').textContent = `Wave ${G.wave} · ${LV().name}`;
  }
  function planWave(n) {
    const out = [];
    // harder after the user played to wave 5 and found it "pretty easy": more people, closer together, Dougs from
    // wave 1, a machine from wave 3
    // (was 50 + 90n + 10n², then 50 + 80n + 6n² when circles moved onto a keyboard line; now gentler early and
    // steeper late, like the levels: the first nights should feel easy)
    // (then 40 + 50n + 14n²; from 2026-12-07 bigger early and flatter late: with more acorns and combo power the early
    // nights were too easy, and night 8 (1336 people) beat a player on a 215 streak)
    let left = (60 + n * 80 + n * n * 6) * LV().crowd, t = 1.5; // 146, 244, 354, 476, 610, 756, 914, 1084...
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
  // THE OBSTACLES (2026-12-09; the user: the enemies are "things that change" with each lesson). The crowd still
  // walks and saws the same way, but the bigger ones (Dougs) and the machines hold up a sign naming one of the
  // lesson's obstacles, the yard's sign says whose HQ they come from, and the night banner names them. Keyed by song;
  // the tunes you know get everyday red tape.
  const FOES = {
    medley: { sign: 'RED TAPE INC.', crowd: 'the red tape', labels: ['Reply-all', 'Expired CAC', 'Bad Wi-Fi', 'Could be an email', 'Lost voucher', 'Mandatory fun'] },
    teambuilding: { sign: 'STORMING HQ', crowd: 'the storming', labels: ['Resisting collaboration', 'Arguing about team actions', 'Impatience', 'Who goes where?', 'Unclear roles', 'Group chat, 47 unread'] },
    herrclausewitz: { sign: 'FRICTION CO.', crowd: 'fog, friction and chance', labels: ['Fog', 'Friction', 'Chance', "Murphy's Law", 'Opposing will', 'Dumb luck'] },
    instruments: { sign: 'ADVERSARY LLC', crowd: 'the threats', labels: ['Disinformation', 'Propaganda', 'Rival coalition', 'Sanctions dodger', 'Trade war', "Uncle's memes"] },
    knowyourwindow: { sign: 'NOT-READY CO.', crowd: 'the readiness gaps', labels: ['Expired PHA', 'Overdue PT test', 'Ad hoc tasking', 'Leave Tuesday?!', 'Affairs not in order', 'Missed window'] },
    // the two lessons that got their first song with the rhythm-game songs (2026-12-09)
    fivecore: { sign: 'CONTESTED AIR LLC', crowd: 'the contested sky', labels: ['Air parity', 'Contested air', 'Operational surprise', 'First-mover advantage', 'Space debris', 'Outpaced'] },
    sevensteps: { sign: 'NO-PLAN CO.', crowd: 'the planning gaps', labels: ['No problem statement', 'Vague intent', 'Unfeasible COA', 'No PACE plan', 'Skipped wargame', 'Out of time'] }
  };
  // how each lesson's obstacles LOOK (2026-12-09; the user picked "each lesson's ideas as creatures"): the swarm is a
  // small thing, the sign-carriers a bigger thing picked by their sign, the machine a giant one. Drawn in drawLoggers.
  FOES.medley.look = 'memo'; FOES.teambuilding.look = 'chat'; FOES.herrclausewitz.look = 'fog'; FOES.instruments.look = 'paper'; FOES.knowyourwindow.look = 'forms'; FOES.fivecore.look = 'fog'; FOES.sevensteps.look = 'forms';
  const foes = () => FOES[(G && G.pick) || songPick] || FOES.medley;
  function spawn(s) {
    const d = TYPES[s.type], L = foes().labels;
    G.loggers.push({ label: s.type === 'intern' ? '' : L[Math.floor(Math.random() * L.length)], type: s.type, d, u: s.u, v: rand(-10, 40), hp: d.hp, aim: rand(-60, 60), walk: rand(0, TAU), state: 'walk', dead: false, deadT: 0, kx: 0, kv: 0, flip: Math.random() < 0.5 ? -1 : 1, saw: 0 });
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

  // ---- the chart: the song's own tune, as acorns falling onto the logs (they were circles on the map) ----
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
  //   dbl: every this many 16ths, a tune acorn on the beat comes with a second one on a far log (the band's chord and
  //   bass), both thumbs at once; 0 = never
  // HARDER, MORE TAPS (2026-12-07; the user: "I think it can be harder and the user can tap more"): smaller gaps from
  // Easy on, doubles from Medium, and Expert from song 9. MIN_GAP's tempo floor is a 16th (it was 0.45 of a beat, which
  // quietly held Medium and Hard to the same density).
  // FASTER NOTES, FEWER DOUBLES (2026-12-08; the user: "tone down number of double holds... I'd value faster notes
  // over so many double holds", for every song). Doubles came every bar on Medium, every half bar on Hard and every
  // beat on Expert (77 a minute on Hard at 141 bpm), while at a quick tempo the gaps kept Easy and Medium to one acorn
  // a beat. Now Medium has none, Hard one every two bars, Expert one a bar, and the gaps let eighths through from
  // Medium on (an eighth at 141 bpm is 0.21 s) and sixteenths through on Hard and Expert at the medley's tempos.
  // RHYTHM, NOT A METRONOME (2026-12-08; the user asked to look over every song's timing and difficulty). Measured
  // over every song: from Easy up, the fillers plugged every gap in the tune on the half beat, so all of them tapped an
  // even stream of eighths (2 a beat, Easy to Expert alike, only faster), up to 66% of it filler, and nothing faster
  // than an eighth anywhere but one bar of The Entertainer. Now:
  //   fill: the filler pulse in 16ths. Easy fills a beat at a time, so the tune's own quicker notes stand out from it.
  //   pick: a GALLOP: every this many 16ths, the 16th just before a beat gets a quick pickup acorn where the tune rests
  //   (eighth, sixteenth, sixteenth: the "faster notes" the user asked for). Hard every other beat, Expert every beat.
  // Doubles cut again, to one every four bars (Hard) or two (Expert).
  const LEVELS = [
    { name: 'Beginner', grid: 4, gap: 0.3, power: 1.25, dbl: 0, fill: 4, pick: 0, crowd: 1, dmg: 0.7, miss: 0 },
    { name: 'Easy', grid: 2, gap: 0.24, power: 1.05, dbl: 0, fill: 4, pick: 0, crowd: 1, dmg: 1, miss: 0 },
    { name: 'Medium', grid: 1, gap: 0.2, power: 0.95, dbl: 0, fill: 2, pick: 0, crowd: 1, dmg: 1, miss: 0 },
    { name: 'Hard', grid: 1, gap: 0.16, power: 0.9, dbl: 64, fill: 2, pick: 8, crowd: 1, dmg: 1, miss: 0 },
    { name: 'Expert', grid: 1, gap: 0.2, power: 0.7, dbl: 16, fill: 2, pick: 4, logs: 5, crowd: 1, dmg: 0.3, miss: 0.5 }
  ];
  // JUST BEGINNER AND EXPERT (2026-12-09; the user: "just beginner and expert levels. expert should be difficult").
  // The level no longer climbs with the days: you pick one on the title card and it holds for the whole game.
  // Expert was made harder: every acorn the gap allows (eighths at the lesson songs' tempos), a two-log chord every
  // bar (was every two), all 5 logs from the first day, and each hit knocks over less (0.7, was 0.85). Still never two
  // acorns under 0.15 s apart. Easy, Medium and Hard stay in the table, unused.
  // EXPERT GAP 0.2 s (2026-12-09; the user: the new What is War? song "is too fast for tapping"). Three Truths is
  // 100 bpm, the only lesson song slow enough that 16ths (0.15 s) passed the 0.15 gap, so it alone threw double-taps.
  // 0.2 keeps every eighth on all the lesson songs (0.236 s and up) and drops the 16ths.
  // FAIR WITH NO UPGRADES (v44, 2026-12-13; the user: upgrades are cosmetic only, and yes, a very accurate player should
  // finish Expert). crowd: how many come. dmg: how fast the ones at the LT wear it down. miss: LT health (of 100) lost per
  // missed crate. Before this a machine that slipped through decided the run by luck (95% accuracy did no better than 85%).
  // The warm-up medley on Beginner takes half (slow tunes, few crates: it was beating 70% players every time).
  // Measured over all 19 lesson songs by simulated players; the numbers are in NOTES.md under v44.
  const LEVEL_PICKS = [{ id: 'beginner', i: 0 }, { id: 'expert', i: 4 }];
  let levelPick = 'beginner';
  try { levelPick = localStorage.getItem('forest_level') === 'expert' ? 'expert' : 'beginner'; } catch (e) { /* none */ }
  const pickedLevel = () => (LEVEL_PICKS.find((q) => q.id === levelPick) || LEVEL_PICKS[0]).i;
  // NO TWO ACORNS UNDER 0.15 s (2026-12-08; the user, on Banana in My Pocket night 9: "The notes right next to each
  // other are not just too hard, they are impossible"). Expert's gap was 0.1 s, so at 141 bpm a gallop put acorns
  // 0.106 s apart, two in a row. Hard 0.16 / Expert 0.15 keep gallops only for songs slow enough to tap them (16ths
  // 0.15 s or more: up to about 100 bpm); at the medley's Hard and Expert tempos and on Banana they drop out, and the
  // eighths (0.21 s and up) stay.
  const LV = () => LEVELS[G.level || 0];
  const levelFor = () => pickedLevel();
  // (less a millisecond: a gallop's 16th could miss it by a rounding hair and drop the tune note after it)
  const MIN_GAP = () => Math.max(LV().gap, BL() * 0.25) - 0.001;
  // the filler pulse, in 16ths: never finer than the level's grid, and a beat once half a beat is closer than its gap
  const PULSE = () => Math.max(LV().grid, LV().fill || 2, BL() * 0.5 >= LV().gap ? 2 : 4);
  // an acorn turns live this long before its note and goes GOOD after it: tapping as soon as it lights up lands about on
  // the beat (the user: "people want to tap as soon as they see a yellow circle"). An early tap still plays its note on time.
  // STEADY FALL (2026-12-10; the user: crates "would fall fast, then slow down, then fall fast again"): how fast a
  // crate falls used to follow the beat it was on, so any uneven beat in a recording changed its speed mid-fall. Now
  // it follows the song's usual beat (the median, G.bl), which never changes during a song.
  const SBL = () => (G && G.bl) || BL();
  const LEAD = () => Math.min(0.42, SBL() * 0.8);
  const isLive = (n, rt) => n.shown && !n.done && rt >= n.at - LEAD();
  const NOTE_R = 15; // an acorn's size, world units (a little smaller between beats); was 13
  // ---- THE LOG XYLOPHONE (2026-12-05) ----
  // The user liked how phone rhythm games tap in fixed places ("I do like the idea of predictable locations but I want
  // to put a spin on it to make it our own") and picked this over roots, band pads and two thumbs. Before, circles
  // landed on the crowd, a keyboard that slid about the map, so eyes jumped and fingers covered the next one.
  //  - A row of cut logs lies along the bottom, under the tree, low notes left to high notes right, like a xylophone:
  //    the melody walks up and down the logs. Each log is a lane, its whole strip of the screen counts as a tap on it.
  //  - Acorns fall from the canopy line down each lane and land on the log on their note. Tap that lane as one lands.
  //  - The hit bounces off the log and flies up its lane at the person nearest the tree there (or, if the lane is
  //    empty, the nearest one beside it), so where the tune goes still decides where you hit. By day, it plants there.
  //  - You start with 3 logs and earn more (up to 5) by hitting 80% of a night's acorns: more logs, finer tune shape.
  const LOG_TOP = () => WV - 56, LOG_BOT = () => WV - 8, LOG_V = () => WV - 32; // the logs; acorns land on LOG_V
  const LOGS_MAX = 5, LOG_EARN = 0.8;
  const LANE_W = () => WU / G.logs;
  const laneU = (k) => (k + 0.5) * LANE_W();
  const laneAt = (u) => clamp(Math.floor(u / LANE_W()), 0, G.logs - 1);
  const TOP_V = () => YARD; // where acorns start falling: the canopy line along the company's yard
  // seconds from the top to its log: long enough to read what's coming (was 3 beats, 1.2-1.9 s: the user found the
  // incoming notes hard to see; a longer fall spreads them out, so the gaps between them show the rhythm)
  const FALL = () => clamp(SBL() * 4, 1.6, 2.2);
  function fillChart(rt) {
    const bl = BL();
    if (G.chartStep == null) { G.chartStep = Math.max(0, Math.ceil(M.stepAt(rt + FALL()))); G.lastAt = -9; G.lastNote = null; G.range = M.tuneRange(); }
    while (M.stepTime(G.chartStep) < rt + FALL() + bl * 2) {
      const s = G.chartStep++, at = M.stepTime(s), gap = at - G.lastAt, onGrid = s % LV().grid === 0;
      if (at < (G.holdEnd || 0) - 0.01) continue; // a hold crate's tail: nothing else lands while it's held
      if (M.melody(s)) {
        if (onGrid && gap >= MIN_GAP()) { const n = addNote(s, at, 'tune', gap); if (LV().dbl && s % LV().dbl === 0 && !n.hold && !n.swipe) addDouble(n); }
        else if (G.lastNote) G.lastNote.carry.push(s);
      } else if (s % PULSE() === 0 && gap >= PULSE() * M.stepLen() * 0.99 && (LV().grid > 1 || !M.melody(s + 1))) {
        // where the tune rests: the chord, climbing root, third, fifth, third across the logs (it used to sit on the
        // root's log, the same tap over and over)
        addNote(s, at, 'chord', gap, [0, 2, 4, 2][Math.floor(s / PULSE()) % 4]);
      } else if (LV().pick && s % LV().pick === LV().pick - 1 && gap >= MIN_GAP() && !M.melody(s - 1) && !M.melody(s - 2)) {
        // a gallop pickup into the next beat: a step above the chord note that beat brings, so it runs into it
        addNote(s, at, 'chord', gap, [0, 2, 4, 2][Math.floor((s + 1) / PULSE()) % 4] + 1);
      }
    }
    for (const n of G.notes) if (!n.shown && !n.done && rt >= n.at - FALL()) {
      n.shown = true;
      if (n.gold && !G.gold.said) { G.gold.said = true; if (!banner('STAR DROP!', 'hit all four PERFECT')) ltSay('Star crates! Hit them PERFECT. Please.'); }
    }
    G.notes = G.notes.filter((n) => n.at > rt - 1.5);
  }
  function addNote(s, at, kind, gap, arp) {
    const m = M.melody(s);
    const n = { s, at, kind, l: m ? m.l : null, arp, carry: [], half: gap < BL() * 0.75, done: false, shown: false };
    n.lane = laneOf(n); n.u = laneU(n.lane); n.v = LOG_V();
    // HOLD CRATES (2026-12-09, the user picked hold and swipe notes): a sung note that lasts 2 beats or more comes with
    // a tail up its lane; keep your finger down until the tail's end reaches the pad. It ends a 16th before the next
    // syllable, so there is time to lift.
    if (m && m.hold && kind === 'tune') { n.hold = true; n.endAt = M.stepTime(s + 2 * (m.hold + 1) - 1); G.holdEnd = n.endAt; }
    // SWIPE CRATES: 7 a song (record.js picks them), an arrow on the crate pointing toward the middle; swipe that way
    else if (m && m.swipe && kind === 'tune') { const mid = (G.logs - 1) / 2; n.swipe = n.lane < mid ? 1 : n.lane > mid ? -1 : (G.swipeN = (G.swipeN || 0) + 1) % 2 ? 1 : -1; }
    const gd = G.gold; if (gd && gd.left > 0 && !gd.failed && kind === 'tune' && !n.hold && !n.swipe && at - songZero() >= gd.at && gap >= BL() * 0.45) { n.gold = true; gd.left--; }
    G.notes.push(n); G.lastAt = at; G.lastNote = n;
    return n;
  }
  // a second acorn with a tune note: the band's chord and bass, on the log farthest from it
  function addDouble(t) {
    const lane = t.lane < G.logs / 2 ? G.logs - 1 : 0;
    const n = { s: t.s, at: t.at, kind: 'chord', l: null, carry: [], half: false, done: false, shown: false, lane, pair: t };
    n.u = laneU(lane); n.v = LOG_V(); t.pair = n;
    G.notes.push(n);
  }
  // its log, by pitch: the tune's lowest note on the left log, its highest on the right (a chord acorn: its root)
  function laneOf(n) {
    let r = G.range || { lo: 0, hi: 7 }; try { r = M.tuneRange(n.s); } catch (e) { /* none */ } // its own song's range
    let d = n.l;
    if (d == null) { d = M.chordAt(n.s) + (n.arp || 0); while (d < r.lo) d += 7; while (d > r.hi && d - 7 >= r.lo) d -= 7; }
    if (M.laneFor) return M.laneFor(d, G.logs); // a recording splits its logs by how often each note comes up
    const k = r.hi > r.lo ? clamp((d - r.lo) / (r.hi - r.lo), 0, 1) : 0.5;
    return clamp(Math.round(k * (G.logs - 1)), 0, G.logs - 1);
  }
  // who a hit on this log flies at: the person nearest the tree in its strip (a quarter of a log either side). Nobody
  // there and it plants a sapling at the front of the strip instead. (It used to fly at whoever was nearest the tree
  // anywhere: the test bots then won every night with the tree untouched, and the logs didn't matter.)
  function targetFor(lane) {
    const o = ORIGIN(), lu = laneU(lane), reach = LANE_W() * 0.75; let best = null;
    for (const e of G.loggers) if (!e.dead && e.type === 'harvester' && e.state === 'saw') return e; // a machine at the LT: every hit goes to it (v44)
    for (const e of G.loggers) if (!e.dead && e.v > YARD - 10 && Math.abs(e.u - lu) < reach && (!best || e.v > best.v)) best = e;
    return best && o.v - best.v > -40 ? best : null;
  }
  const clockShift = (sh) => { if (!G) return; if (G.zero != null) G.zero += sh; G.notes.forEach((n) => { n.at += sh; if (n.endAt) n.endAt += sh; }); G.holds.forEach((h) => { h.endAt += sh; }); if (G.lastAt != null) G.lastAt += sh; if (G.holdEnd) G.holdEnd += sh; };
  for (const p of [MUSIC, REC]) if (p) p.onClockShift = clockShift;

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
    word(p, kind === 'pine' ? 'TOWER!' : 'LOUDSPEAKER!', GREEN);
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
    const log = acc >= LOG_EARN && G.logs < LOGS_MAX;
    if (log) G.logs++;
    G.notes = []; G.state = 'build'; G.toPlace = earn; G.buildT = earn ? 0 : 1.5;
    // the results card: its rank, seeds and any record; drummers are placed once it is closed
    const r = PG.finishNight(G.pick, G.level || 0, G.wave, G.lv);
    G.ranks.push(r.letter); G.seeds += r.seeds;
    const badge = r.ap ? 'ALL PERFECT' : r.fc ? 'FULL COMBO' : '';
    $('res-h').textContent = `Night ${G.wave} cleared`;
    $('res-rank').textContent = r.letter; $('res-rank').className = 'rank r' + r.letter;
    $('res-badge').textContent = badge; $('res-badge').classList.toggle('hidden', !badge);
    const lv = G.lv;
    $('res-p').innerHTML = statsHtml(lv, r.acc);
    const news = [`<b>+${r.seeds} ${ACORN} seeds</b>`];
    if (r.newRank) news.push(`best rank on ${r.newRank}!`);
    if (r.newNight) news.push(`furthest night on this lesson!`);
    if (log) news.push('a new drop zone!');
    news.push(earn ? `${earn} drummer${earn > 1 ? 's' : ''} to place` : `${pct}% hit · 65% earns a drummer`);
    $('res-news').innerHTML = news.join('<br>');
    G.card = true; $('results').classList.remove('hidden');
    promptUi();
  }
  // the results' numbers as a row of four little boxes (2026-12-10; one long wrapped line before)
  function statsHtml(lv, acc) {
    const cell = (n, l, c) => `<span class="st${c ? ' ' + c : ''}"><b>${n}</b>${l}</span>`;
    return `<span class="res-lv">${LV().name} · ${Math.round(acc * 100)}% accuracy</span><span class="stats">` +
      cell(lv.p, 'perfect', 'p') + cell(lv.g + lv.q, 'good') + cell(lv.m, 'missed', lv.m ? 'm' : '') + cell(lv.best, 'in a row', 'r') + '</span>';
  }
  // THE SONG IS OVER: a lesson song ends when it reaches its end (it no longer loops); Tunes you know after 3 minutes
  const MEDLEY_LEN = 180;
  function songOver() {
    if (isRec()) { try { return M.stepAt(RT()) >= M.songSteps() - 1; } catch (e) { return false; } }
    return G.t >= MEDLEY_LEN + 8;
  }
  function finishSong() {
    G.state = 'over'; G.won = true;
    try { M.stop('external'); } catch (e) { /* no music */ }
    for (const e of G.loggers) if (!e.dead) { e.dead = true; e.deadT = 0; e.fall = Math.random() < 0.5 ? -1 : 1; } // they all give up
    G.notes = []; promptUi(); ltSay('We did it! I mean, I did it. You helped.');
    const r = PG.finishNight(G.pick, G.level || 0, G.wave, G.lv);
    G.ranks.push(r.letter); G.seeds += r.seeds;
    const badge = r.ap ? 'ALL PERFECT' : r.fc ? 'FULL COMBO' : '';
    let name = 'Tunes you know'; try { const sg = (window.FOREST_SONGS || []).find((q) => q.id === (G.playId || G.pick)); if (sg) name = sg.name; } catch (e) { /* fine */ }
    $('res-h').innerHTML = `Song done!<small>${name}</small>`;
    const sr = PG.songDone(G.playId || G.pick, pickedLevel(), r.letter, Math.round(G.score), r.fc, r.ap);
    G.stamp = { t0: performance.now(), txt: r.ap ? 'ALL PERFECT' : r.fc ? 'FULL COMBO' : 'SONG CLEAR', gold: r.fc, sub: sr.newBest && G.best0 ? 'new best score' : '' };
    try { M.tick('tap'); } catch (e) { /* fine */ }
    $('res-rank').textContent = r.letter; $('res-rank').className = 'rank r' + r.letter;
    $('res-badge').textContent = badge; $('res-badge').classList.toggle('hidden', !badge);
    const lv = G.lv;
    $('res-p').innerHTML = statsHtml(lv, r.acc);
    const news = [`<b>+${r.seeds} ${ACORN} seeds</b>`];
    if (r.newRank) news.push(`best rank on ${r.newRank}!`);
    $('res-news').innerHTML = news.join('<br>');
    const run = G;
    setTimeout(() => lessonCheck(run, (line) => {
      if (G !== run || !G.won) return;
      if (line) $('res-news').innerHTML = line + '<br>' + $('res-news').innerHTML;
      G.card = true; $('results').classList.remove('hidden'); countUp($('res-score'), G.score);
    }), 1600);
  }
  // THE LESSON CHECK (2026-12-10, forest/lessoncheck.js): after a lesson song, won or lost, three random questions on
  // the lesson; each right answer is +1000 points and a seed. done(line) gets a line for the results card.
  function lessonCheck(run, done) {
    const CK = window.ForestCheck;
    if (!CK || !run.pick || run.pick === 'medley' || !CK.has(run.pick) || run.checked) { done(''); return; }
    run.checked = true;
    CK.run(run.pick, (r) => {
      run.check = r;
      if (r.right) { run.score += r.right * CK.BONUS; run.seeds += r.right; PG.addSeeds(r.right); scoreUi(); }
      done(r.of ? `Lesson check <b>${r.right}/${r.of}</b>${r.right ? ` · +${PG.fmt(r.right * CK.BONUS)} points, +${r.right} ${ACORN}` : ''}` : '');
    });
  }
  // a number on a card counting up from zero (the results' score)
  function countUp(el, to) {
    const t0 = performance.now(), dur = 900;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = PG.fmt(Math.round(to * e)) + ' points'; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function closeResults() {
    if (!G || !G.card) return;
    G.card = false; $('results').classList.add('hidden');
    if (G.won) { showEnd('Song complete!'); return; }
    try { document.activeElement.blur(); } catch (e) { /* fine */ }
    promptUi();
  }
  function placeTower(w) {
    if (w.v < YARD + 12 || w.v > LOG_TOP() - 8) return; // not on the logs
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
    const el = $('prompt'), on = G && G.state === 'build' && G.toPlace > 0 && !G.card;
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
  function tap(x, y, pid) {
    if (!G || G.state === 'over' || G.card) return;
    const w = toWorld(x, y);
    if (G.state === 'build') { if (G.toPlace > 0) placeTower(w); return; }
    hitLane(laneAt(w.u), pid == null ? 'p' : pid);
  }
  // pid: the finger (pointer id, or 'k'+key) that pressed, so a hold crate knows which lift lets it go
  function hitLane(lane, pid) {
    if (!G || G.state === 'over' || G.state === 'build' || lane < 0 || lane >= G.logs) return;
    const rt = RT();
    G.kick[lane] = 1;
    // the acorn coming down this log's lane (the one due soonest if two are up)
    let n = null;
    for (const q of G.notes) if (q.lane === lane && isLive(q, rt) && (!n || q.at < n.at)) n = q;
    // a swipe crate waits for the swipe (a keyboard press counts as one). With nothing due on this pad, a press
    // anywhere can start the swipe for a swipe crate that is live.
    if (!n || n.swipe) {
      const w = n || G.notes.find((q) => q.swipe && isLive(q, rt));
      if (w && pid != null && !String(pid).startsWith('k')) { swipeFrom[pid] = { n: w, t: rt, u: null }; return; }
      if (w && pid != null) { strike(w, w.lane, rt, true); return; }
      if (!n) { try { M.tick('tap'); } catch (e) { /* fine */ } return; } // a dull knock on the log: nothing due
    }
    strike(n, lane, rt, false, pid);
  }
  const swipeFrom = {}; // pointer id -> the swipe crate it pressed for, when, and where (u)
  function strike(n, lane, rt, swiped, pid) {
    n.done = true; n.hit = true;
    if (n.hold) G.holds.push({ n, lane, pid, endAt: n.endAt, t0: rt });
    // any time the acorn is lit counts (the user: "click them immediately when they appear to reward speed").
    // Quick taps plant a sapling at once; a tap on the beat (the rings meet) is PERFECT: a bigger sapling and a bigger
    // knock-down. Every 8 in a row (none left to fall) grows an oak.
    const off = rt - n.at;
    const perfect = Math.abs(off) <= PERFECT, onBeat = Math.abs(off) <= GOOD;
    if (onBeat) learnTiming(off);
    if (n.gold) { if (perfect) goldHit(n); else goldFail(n); }
    G.streak++; G.best = Math.max(G.best, G.streak); G.lvHit++;
    if (STREAK_MARKS.includes(G.streak) || (G.streak > 100 && G.streak % 50 === 0)) streakMark();
    G.lv[perfect ? 'p' : onBeat ? 'g' : 'q']++; G.lv.best = Math.max(G.lv.best, G.streak);
    // SCORE: 300 on the beat, 200 near it, 100 for a quick tap, times the streak's power (up to 3x)
    G.score += ((perfect ? 300 : onBeat ? 200 : 100) + (swiped ? 300 : 0)) * COMBO();
    streakUi();
    // its note of the tune (or the band's chord), on its place in the song, and the quick notes that ride along with it
    let sounded = false;
    try {
      sounded = n.kind === 'tune' ? M.note(n.s, perfect, true) : M.stab(n.s, perfect, n.arp);
      const late = M.now() - 0.03; for (const s of n.carry) if (M.stepTime(s) > late) M.note(s, perfect, false);
    } catch (e) { /* no music */ }
    if (!sounded) { try { window.MM.Audio.SFX[perfect ? 'pickup' : 'click'](); } catch (e) { /* no audio */ } }
    // where it flies: at night the person nearest the tree up this lane; by day (or nobody about) a garden row in it
    const e = G.state === 'play' ? targetFor(lane) : null;
    let tu, tv;
    if (e) { tu = e.u; tv = e.v; }
    else if (G.state === 'play') { tu = clamp(laneU(lane) + rand(-0.25, 0.25) * LANE_W(), 14, WU - 14); tv = FRONT() + rand(0, 40); }
    else {
      const o = ORIGIN(), top = FRONT() - 20, bottom = o.v - 45, row = Math.floor(n.s / 16) % 3;
      tu = clamp(laneU(lane) + rand(-0.3, 0.3) * LANE_W(), 14, WU - 14); tv = top + (row * (bottom - top)) / 2 + rand(-6, 6);
    }
    G.fx.push({ kind: 'wave', u: n.u, v: LOG_TOP(), u1: tu, v1: tv, t: 0, life: 0.22, col: perfect ? GOLD : LEAF });
    // IMPACT (2026-12-09; the user: "hitting the notes just doesn't feel impactful. there is no feedback"): the pad
    // flashes and punches down, the crate bursts into flying planks with a shock ring, the word pops in big, and the
    // phone gives a tiny tap where it can (buzz)
    G.fx.push({ kind: 'crack', lane, u: n.u, v: LOG_V(), t: 0, life: perfect ? 0.5 : 0.4, perfect, spin: rand(0, TAU) });
    // POLISH (2026-12-10, for the demo): a column of light up the lane, gold sparks on a PERFECT, the combo pops
    G.fx.push({ kind: 'beam', lane, u: n.u, v: LOG_V(), t: 0, life: perfect ? 0.32 : 0.24, perfect });
    if (perfect) G.fx.push({ kind: 'stars', u: n.u, v: LOG_V() - 6, t: 0, life: 0.55, spin: rand(0, TAU) });
    G.comboPop = 1;
    G.kick[lane] = perfect ? 1.6 : 1.1;
    buzz();
    // a plant already there grows a step; otherwise a new one (the oldest gives way when the forest is full)
    const oak = G.streak % 8 === 0;
    const lvl = oak ? 3 : perfect ? 2 : 1;
    const on = G.plants.find((p) => (p.u - tu) ** 2 + (p.v - tv) ** 2 < 100);
    if (on) { if (on.kind === 'sap' && on.lvl < 3) { on.lvl = Math.min(3, Math.max(on.lvl + 1, lvl)); on.grow = 1; } on.hp = Math.min(on.hp + 3, maxHp(on)); }
    else { if (G.plants.length >= MAX_PLANTS) fell(G.plants.find((q) => q.kind === 'sap') || G.plants[0]); plant(tu, Math.min(tv + 4, ORIGIN().v - 20), 'sap', lvl); }
    burst(tu, tv, perfect, oak);
    word(n, oak ? 'HESCO!' : swiped ? 'SWIPE!' : perfect ? 'PERFECT' : onBeat ? 'GOOD' : 'QUICK', perfect || oak || swiped ? GOLD : GREEN, true);
  }
  // ---- STAR DROPS (2026-12-10, v40; the user: "hitting special notes makes the character say something silly and
  // flashes a neat animation ... just once a song the notes come and the user has to hit them perfectly"): once a song,
  // four star crates (red canopy, a star on the crate) in a row. All four PERFECT and the LT bellows their catchphrase
  // while their job's own show fills the field (Finance: it rains money), the crowd is blown over and the LT patched
  // up. One that's late or missed, and it's gone for this song: no decisions, just play them clean.
  const LT_SHOUT = {
    fin: 'DOLLA DOLLA DOLLA BILLS BABY!!', pilot: 'I EARNED THESE AVIATORS NONNERS!!', maint: 'CODE ONE! SHE FLIES, BABY!!',
    intel: 'CALLED IT!! ...THAT PART IS CLASSIFIED!!', wx: '100% CHANCE OF AWESOME!!', sf: 'NOBODY GETS PAST THE BERET!!',
    ce: 'LOAD-BEARING LEGEND, BABY!!', cyber: "I'M IN!! IN WHAT?? WHO CARES!!", pa: 'SOMEBODY GET THAT FOR THE SOCIALS!!',
    space: 'I OUTRANK THE MOON NOW!!', fss: 'CLOSED MONDAY THRU FRIDAY, 0800-1500 FOR LUNCH!!',
  };
  function goldPlan() {
    let at = 26, len = 0;
    const sg = isRec() && (window.FOREST_SONGS || []).find((q) => q.id === G.playId);
    if (sg) { const b = sg.beats.split(','); len = +b[b.length - 1]; at = len * 0.42; }
    for (const [a, b] of G.soloParts || []) if (at > a - 4 && at < b + 2) at = b + 3; // never in a solo
    if (len && at > len - 15) at = len * 0.28;
    return { at, left: 4, got: 0, failed: false, fired: false, said: false };
  }
  function goldHit(n) {
    const gd = G.gold; if (!gd || gd.failed || gd.fired) return;
    gd.got++; word({ u: n.u, v: LOG_V() - 52 }, `${gd.got} / 4`, RED, true);
    if (gd.got >= 4) goldFire();
  }
  function goldFail(n) {
    const gd = G.gold; if (!gd || gd.failed || gd.fired) return;
    gd.failed = true; for (const q of G.notes) q.gold = false;
    word({ u: n.u, v: LOG_V() - 52 }, 'SO CLOSE', RED, true);
    ltSay(['Next time. I believe in us. Mostly.', "That's fine. I didn't want to shout anyway.", 'We do not talk about that.'][Math.floor(Math.random() * 3)]);
  }
  function goldFire() {
    const gd = G.gold; gd.fired = true;
    const who = G.lt ? G.lt.who : titleLT;
    G.shout = { t0: performance.now(), id: who.id, txt: LT_SHOUT[who.id] || 'HOOAH, BABY!!' };
    if (G.lt) G.lt.sayT = 0;
    G.score += 3000 * COMBO(); scoreUi();
    G.tree.hp = Math.min(G.tree.max, G.tree.hp + G.tree.max * 0.25); // the LT is patched up
    for (const e of G.loggers) if (!e.dead) { const du = e.u - WU / 2, dv = e.v - ORIGIN().v, d = Math.hypot(du, dv) || 1; hurt(e, 99, du / d, dv / d); }
    G.kick = G.kick.map(() => 1.6); buzz();
  }
  // a miss or a let-go: the streak ends; a big one drops off the middle of the field
  function breakStreak() {
    if (!G.streak) return;
    if (G.streak >= 10) G.comboBreak = { n: G.streak, t: 0 };
    G.streak = 0; streakUi();
  }
  // THE STAGE REACTS (2026-12-10; the user picked it): a streak warms the whole stage (a gold glow rising from the
  // pads, sparks, the LT dancing on the beat), each milestone gets a big call-out, and a miss greys it out for a moment
  // and makes the LT wobble. Looks only: no rule changes.
  const STREAK_MARKS = [10, 25, 50, 75, 100];
  const MARK_LINES = ['Is this what teamwork feels like?', 'Write this down for my OPB.', 'I am choosing to believe this was my plan.', 'Somebody tell my flight commander.', 'Okay. Okay okay okay.', 'I have never been this hydrated.'];
  function streakMark() {
    const o = ORIGIN(), big = G.streak >= 50;
    G.mark = { n: G.streak, t: 0 };
    G.fx.push({ kind: 'ring', u: o.u, v: o.v - 40, t: 0, life: 0.7, r: big ? 90 : 60, col: GOLD });
    for (let k = 0; k < G.logs; k++) G.kick[k] = Math.max(G.kick[k] || 0, 1.2);
    if (big || Math.random() < 0.4) ltSay(MARK_LINES[Math.floor(Math.random() * MARK_LINES.length)]);
  }
  // a finger moved: a swipe far enough the crate's way hits it (judged on when the finger went down)
  function swipeMove(pid, x, y) {
    const sw = swipeFrom[pid]; if (!sw) return;
    const u = toWorld(x, y).u;
    if (sw.u == null) { sw.u = u; return; }
    if (sw.n.done) { delete swipeFrom[pid]; return; }
    if ((u - sw.u) * sw.n.swipe > SWIPE_U) { delete swipeFrom[pid]; strike(sw.n, sw.n.lane, sw.t, true); }
  }
  const SWIPE_U = 16; // world units, about a third of a pad
  // a finger lifted: a hold crate let go before its end loses its tail (the singer drops out, the streak breaks)
  function release(pid) {
    delete swipeFrom[pid];
    if (!G) return;
    for (const h of G.holds) if (h.pid === pid && !h.over) endHold(h, RT() >= h.endAt - HOLD_SLACK);
  }
  const HOLD_SLACK = 0.15; // let go this close to the end and it still counts as held all the way
  function endHold(h, full) {
    h.over = true;
    if (full) {
      const eighths = Math.max(1, Math.round((h.endAt - h.n.at) / (BL() / 2)));
      G.score += 100 * eighths * COMBO(); scoreUi();
      G.fx.push({ kind: 'crack', lane: h.lane, u: h.n.u, v: LOG_V(), t: 0, life: 0.45, perfect: true, spin: rand(0, TAU) });
      G.kick[h.lane] = 1.6; buzz();
      word({ u: h.n.u, v: LOG_V() - 30 }, 'HELD!', GOLD, true);
    } else {
      G.fx.push({ kind: 'ring', u: h.n.u, v: LOG_V(), t: 0, life: 0.3, r: 12, col: RED });
      word({ u: h.n.u, v: LOG_V() - 30 }, 'LET GO', RED, false);
      try { if (M.missed) M.missed(h.n.s); } catch (e) { /* fine */ }
      breakStreak();
    }
    G.holds = G.holds.filter((q) => q !== h);
  }
  const maxHp = (p) => (p.kind === 'sap' ? SAP.hp[p.lvl] : BRANCH[p.kind] ? BRANCH[p.kind].hp : SHRUB_HP[p.lvl]);
  function plant(u, v, kind, lvl) {
    const p = { u, v, kind, lvl, hp: 0, born: G.t, grow: 1, beats: 0, sway: rand(0, TAU) };
    p.hp = maxHp(p);
    G.plants.push(p); G.planted++;
  }
  // the seed lands hard: people right there go over, the rest get pushed back
  // COMBO POWER (the user: "I got 215 in a row on wave 8 and still lost"): a streak makes every hit stronger, up to 3x
  // the knock-downs at 100 in a row (and a bit more reach), so playing well wins
  const COMBO = () => 1 + Math.min(G.streak, 100) / 50;
  function burst(u, v, perfect, big) {
    const pw = LV().power * COMBO();
    const r = (big ? 34 : perfect ? 26 : 20) * Math.sqrt(LV().power) * Math.min(1.5, Math.sqrt(COMBO())); // at least the circle's own size (NOTE_R), so a hit lands on what you saw
    let downs = 0; // the nearest few go over; everyone else round it gets shoved
    const hit = [];
    near(u, v, r, (e, du, dv) => { if (!e.dead) hit.push([du * du + dv * dv, e, du, dv]); });
    hit.sort((a, b) => a[0] - b[0]);
    hit.forEach(([, e, du, dv]) => {
      const d = Math.hypot(du, dv) || 1;
      // quick taps knock over the two nearest, perfect ones three, an oak ten (times the level's power; fewer since the
      // logs: a hit up a lane always finds the front of the crowd there)
      if (downs < Math.round((big ? 10 : perfect ? 3 : 2) * pw)) { downs++; hurt(e, e.type === 'intern' ? 1 : 2 * COMBO(), du / d, dv / d); }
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
    const hot = G.state === 'over' ? 0 : clamp(G.streak / 40, 0, 1);
    G.heat = (G.heat || 0) + (hot - (G.heat || 0)) * Math.min(1, dt * (hot > (G.heat || 0) ? 1.5 : 6));
    G.chill = Math.max(0, (G.chill || 0) - dt * 2.2);
    if (G.mark && (G.mark.t += dt) > 1.6) G.mark = null;
    G.comboPop = Math.max(0, (G.comboPop || 0) - dt * 7);
    if (G.comboBreak && (G.comboBreak.t += dt) > 0.8) G.comboBreak = null;
    sparkStep(dt); soloStep(dt);
    if (G.state === 'over') { stepBodies(dt); return; }
    // the chart: keep it filled ahead, and notes that went by untapped are misses
    if (G.state !== 'build') fillChart(rt);
    for (const n of G.notes) if (!n.done && rt > n.at + GOOD) {
      n.done = true;
      if (n.shown) {
        n.missed = true; G.lvMiss++; G.lv.m++; G.tree.hp = Math.max(0, G.tree.hp - LV().miss); G.chill = G.streak >= 5 ? 1 : 0.45; // a broken streak greys more
        G.fx.push({ kind: 'ring', u: n.u, v: LOG_V(), t: 0, life: 0.3, r: 12, col: RED });
        try { if (M.missed) M.missed(n.s); } catch (e) { /* fine */ } // a song with a vocal stem: the singer drops out
        breakStreak();
        if (n.gold) goldFail(n);
      }
    }
    for (const h of G.holds.slice()) { if (rt >= h.endAt) endHold(h, true); else G.kick[h.lane] = Math.max(G.kick[h.lane] || 0, 0.8); }
    if (G.state === 'build' && !G.card && G.toPlace <= 0 && (G.buildT -= dt) <= 0) startDay();
    if (G.state === 'play' || G.state === 'day') { // the medley moved on: name the new song, queue the one after
      let song = ''; try { song = M.track(); } catch (e) { /* none */ }
      if (song && song !== G.song) { G.song = song; banner(`♪ ${song}`, 'next song'); queueNext(); }
    }
    for (let k = 0; k < G.logs; k++) G.kick[k] = Math.max(0, (G.kick[k] || 0) - dt * 7);
    for (const t of G.towers) { t.grow = Math.max(0, t.grow - dt * 3); t.hitT = Math.max(0, (t.hitT || 0) - dt * 4); }
    // waves
    if (G.state === 'play') { G.waveT += dt; while (G.spawns.length && G.spawns[0].t <= G.waveT) spawn(G.spawns.shift()); }
    // ONE LONG LEVEL (2026-12-09; the user: "my goal would be one long level for each song"): no break between nights.
    // When a wave has all walked in and the field is nearly clear, the next, bigger one follows straight on, until
    // the song ends (finishSong). Expert starts two waves further on and doesn't wait for the field to clear.
    if (G.state === 'play' && !G.spawns.length) {
      let alive = 0; for (const e of G.loggers) if (!e.dead) alive++;
      if (alive <= (EXPERT() ? 25 : 2)) nextWave();
    }
    if ((G.state === 'play' || G.state === 'day') && songOver()) finishSong();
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
      if (e.state === 'saw') { G.tree.hp -= d.saw * LV().dmg * (isRec() || EXPERT() ? 1 : 0.5) * dt; G.tree.hitT = 0.15; e.walk += dt * 10; continue; }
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
    ltStep(dt); muffleStep();
    if (G.tree.hp <= 0 && G.state !== 'over') {
      gameOver();
    }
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
    // the song fades out with your LT (the user: "the song keeps playing if i lose and lock my phone")
    try { M.stop('external'); } catch (e) { /* no music */ }
    const run = G;
    G.stamp = { t0: performance.now(), txt: 'LT DOWN', gold: false, sub: G.best0 && G.score > G.best0 ? 'new best score' : '' };
    setTimeout(() => lessonCheck(run, () => { if (G === run) showEnd('Your LT is down'); }), 1400);
  }
  function showEnd(head) {
    const run = G, rec = PG.finishRun(run.pick, Math.round(run.score), run.best);
    {
      $('over-h').textContent = rec.score && run.score > 0 ? 'New best score!' : head;
      // (2026-12-10, for the demo: just what matters, no leftovers from the forest days: drummers, nights, plants)
      $('over-p').innerHTML = `<span class="end-score">${PG.fmt(run.score)} points</span>` +
        `<span class="end-line">Best streak <b>${run.best}</b>${rec.streak && run.best ? ' · a record!' : ''}${run.ranks.length ? ` · rank <b>${run.ranks[run.ranks.length - 1]}</b>` : ''}</span>` +
        (run.check && run.check.of ? `<span class="end-line">Lesson check <b>${run.check.right}/${run.check.of}</b></span>` : '') +
        (run.seeds ? `<span class="end-line">+${run.seeds} ${ACORN} seeds</span>` : '');
      songButtons(); groveButtons();
      try { if (isRec()) REC.preload(playId()); } catch (e) { /* fine */ } // the next game's song
      $('over').classList.remove('hidden');
    }
  }

  // ---- drawing ----
  let duskG = null;
  function render() {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.drawImage(paper, 0, 0, W, H);
    drawFoeSign();
    if (!G) { drawTree(); return; }
    // nightfall: a dusk that is deepest at the top (where the crowd comes from) and clears toward the pads, so the
    // play area stays bright (2026-12-10; it was one flat grey-blue wash over everything)
    if (G.night > 0.01) {
      if (!duskG || duskG.h !== H) { duskG = cx.createLinearGradient(0, 0, 0, H); duskG.addColorStop(0, 'rgba(32,38,84,0.16)'); duskG.addColorStop(0.6, 'rgba(32,38,84,0.05)'); duskG.addColorStop(1, 'rgba(32,38,84,0)'); duskG.h = H; }
      cx.globalAlpha = G.night; cx.fillStyle = duskG; cx.fillRect(0, 0, W, H); cx.globalAlpha = 1;
    }
    const bp = G.beatPulse || 0;
    drawLanes();
    drawHeat(bp);
    drawPlants(bp);
    drawTowers(bp);
    drawTree();
    drawLoggers();
    drawLogs(bp);
    drawHealth(bp);
    drawSpot();
    drawCombo();
    if (!G.soloOn || G.soloOn[2] === 'rap') drawLyrics();
    drawPlane(); // under the crates, which matter more
    drawCrates(); // over the plants and people, so they always show
    // acorns in flight
    cx.fillStyle = '#8B5A2B'; cx.beginPath();
    for (const s of G.shots) {
      const k = clamp(s.t / s.dur, 0, 1); const u = s.u0 + (s.e.u - s.u0) * k, v = s.v0 + (s.e.v - s.v0) * k - Math.sin(k * Math.PI) * 10;
      const x = sx(u, v), y = sy(u, v); cx.moveTo(x + 1.6 * S, y); cx.arc(x, y, 1.6 * S, 0, TAU);
    }
    cx.fill();
    drawFx();
    drawDanger(bp);
    if (G.chill > 0.01) { cx.fillStyle = `rgba(150,150,158,${0.13 * G.chill})`; cx.fillRect(0, 0, W, H); }
    drawMark();
    drawIntro();
    drawShout();
    drawStamp();
  }
  function starPath(x, y, ro, ri, pts = 5) {
    cx.beginPath(); for (let i = 0; i < pts * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / pts, r = i % 2 ? ri : ro; cx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } cx.closePath();
  }
  // THE SHOW (star drops): each job's own 3.2 s of chaos over the field, then the catchphrase in a jagged shout bubble
  function drawShout() {
    const sh = G.shout; if (!sh) return; const t = (performance.now() - sh.t0) / 1000; if (t > 3.4) { G.shout = null; return; }
    const fade = t > 2.9 ? 1 - (t - 2.9) / 0.5 : 1;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const o = ORIGIN(), lx = sx(o.u, o.v), ly = sy(o.u, o.v) - 50 * S;
    cx.save(); cx.globalAlpha = fade; cx.lineJoin = 'round'; cx.lineCap = 'round'; cx.strokeStyle = INK;
    const fall = (n, speed, fn) => { for (let i = 0; i < n; i++) { const x0 = rnd() * W, d = rnd() * 1.2, sp = speed * (0.7 + rnd() * 0.6), ph = rnd() * TAU; const y = -40 + (t - d) * sp; if (t > d && y < H + 40) fn(x0, y, ph, i); } };
    const burstOut = (n, fn) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, sp = 160 + rnd() * 260, d = rnd() * 0.3, k = Math.max(0, t - d); fn(lx + Math.cos(a) * sp * k, ly + Math.sin(a) * sp * k + 140 * k * k, a + k * 9, i); } };
    const id = sh.id;
    if (id === 'fin') fall(34, 260, (x, y, ph) => { // money: green bills fluttering down
      cx.save(); cx.translate(x + Math.sin(t * 4 + ph) * 18, y); cx.rotate(Math.sin(t * 5 + ph) * 0.8); cx.scale(Math.cos(t * 6 + ph), 1);
      cx.fillStyle = '#9BCB7A'; cx.lineWidth = 1.5; cx.fillRect(-15, -8, 30, 16); cx.strokeRect(-15, -8, 30, 16);
      cx.fillStyle = '#3F7A3A'; cx.font = `900 12px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('$', 0, 1); cx.restore(); });
    else if (id === 'pilot') { // a fighter screams across with a contrail, boom rings behind it, aviators raining
      const k = clamp(t / 1.1, 0, 1), jx = -80 + (W + 160) * k, jy = H * 0.3 - Math.sin(k * Math.PI) * 30;
      cx.strokeStyle = 'rgba(255,255,255,0.9)'; cx.lineWidth = 10; cx.beginPath(); cx.moveTo(-80, H * 0.3); cx.quadraticCurveTo(jx / 2, H * 0.3 - 40 * k, jx - 20, jy); cx.stroke();
      cx.strokeStyle = INK; cx.lineWidth = 1.5; for (let i = 1; i <= 3; i++) { const rr = (t - i * 0.25) * 220; if (rr > 0) { cx.globalAlpha = fade * clamp(1 - rr / 400, 0, 1); cx.beginPath(); cx.arc(W / 2, H * 0.3, rr, 0, TAU); cx.stroke(); } }
      cx.globalAlpha = fade; cx.save(); cx.translate(jx, jy); cx.fillStyle = '#B9BDB0'; cx.lineWidth = 1.8; cx.beginPath();
      cx.moveTo(34, 0); cx.lineTo(6, -5); cx.lineTo(-10, -22); cx.lineTo(-16, -22); cx.lineTo(-8, -5); cx.lineTo(-26, -4); cx.lineTo(-32, -13); cx.lineTo(-36, -13); cx.lineTo(-33, 0);
      cx.lineTo(-36, 8); cx.lineTo(-30, 8); cx.lineTo(-24, 4); cx.lineTo(-8, 5); cx.lineTo(-14, 20); cx.lineTo(-8, 20); cx.lineTo(8, 5); cx.closePath(); cx.fill(); cx.stroke(); cx.restore();
      fall(14, 240, (x, y, ph) => { cx.save(); cx.translate(x, y); cx.rotate(Math.sin(t * 3 + ph) * 0.5); cx.fillStyle = INK; cx.lineWidth = 2;
        cx.beginPath(); cx.ellipse(-9, 0, 8, 6, 0, 0, TAU); cx.ellipse(9, 0, 8, 6, 0, 0, TAU); cx.fill(); cx.beginPath(); cx.moveTo(-2, -2); cx.lineTo(2, -2); cx.moveTo(-17, -2); cx.lineTo(-22, -4); cx.moveTo(17, -2); cx.lineTo(22, -4); cx.stroke(); cx.restore(); });
    } else if (id === 'maint') burstOut(26, (x, y, a, i) => { // wrenches and bolts flung out
      cx.save(); cx.translate(x, y); cx.rotate(a); cx.fillStyle = '#B9BDB0'; cx.lineWidth = 1.5;
      if (i % 2) { cx.fillRect(-2.5, -12, 5, 18); cx.strokeRect(-2.5, -12, 5, 18); cx.beginPath(); cx.arc(0, -14, 6, Math.PI * 0.3, Math.PI * 1.9); cx.lineTo(0, -14); cx.closePath(); cx.fill(); cx.stroke(); }
      else { starPath(0, 0, 7, 6, 6); cx.fill(); cx.stroke(); cx.fillStyle = PAPER; cx.beginPath(); cx.arc(0, 0, 2.5, 0, TAU); cx.fill(); cx.stroke(); }
      cx.restore(); });
    else if (id === 'intel') { // redaction bars slam across the field, SECRET stamps land
      for (let i = 0; i < 7; i++) { const d = i * 0.14, k = clamp((t - d) / 0.18, 0, 1); if (!k) continue; const y = H * (0.12 + i * 0.11), w = W * (0.5 + rnd() * 0.4) * k, x = rnd() * (W - w);
        cx.fillStyle = INK; cx.fillRect(x, y, w, 14); }
      for (let i = 0; i < 4; i++) { const d = 0.3 + i * 0.35; if (t < d) continue; const x = W * (0.2 + rnd() * 0.6), y = H * (0.15 + rnd() * 0.55), sc = 1 + Math.max(0, 0.12 - (t - d)) * 8;
        cx.save(); cx.translate(x, y); cx.rotate(-0.2 + rnd() * 0.4); cx.scale(sc, sc); cx.strokeStyle = RED; cx.lineWidth = 3; cx.strokeRect(-48, -14, 96, 28); cx.fillStyle = RED;
        cx.font = `900 18px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('SECRET', 0, 1); cx.restore(); }
    } else if (id === 'wx') { // a downpour, two lightning strikes, then the sun breaks through
      cx.strokeStyle = 'rgba(70,110,170,0.6)'; cx.lineWidth = 2; cx.beginPath(); fall(60, 900, (x, y) => { cx.moveTo(x, y); cx.lineTo(x - 4, y + 16); }); cx.stroke();
      for (const [d, bx] of [[0.25, 0.3], [0.7, 0.72]]) { const k = t - d; if (k < 0 || k > 0.25) continue; cx.fillStyle = `rgba(255,255,255,${0.5 * (1 - k / 0.25)})`; cx.fillRect(0, 0, W, H);
        cx.fillStyle = GOLD; cx.lineWidth = 2; cx.beginPath(); const X = W * bx; cx.moveTo(X, 0); cx.lineTo(X - 18, H * 0.25); cx.lineTo(X + 4, H * 0.25); cx.lineTo(X - 14, H * 0.5); cx.lineTo(X + 26, H * 0.2); cx.lineTo(X + 4, H * 0.2); cx.lineTo(X + 18, 0); cx.closePath(); cx.fill(); cx.stroke(); }
      if (t > 1.2) { const k = easeOut((t - 1.2) / 0.6), X = W * 0.8, Y = H * 0.14; cx.save(); cx.translate(X, Y); cx.rotate(t); cx.fillStyle = GOLD; cx.lineWidth = 2;
        starPath(0, 0, 46 * k, 30 * k, 12); cx.fill(); cx.stroke(); cx.restore(); cx.fillStyle = '#FFE08A'; cx.beginPath(); cx.arc(X, Y, 24 * k, 0, TAU); cx.fill(); cx.stroke(); }
    } else if (id === 'sf') { // the blues and twos: red and blue washing in from the edges, in turn
      const on = Math.floor(t * 6) % 2, g = cx.createLinearGradient(on ? 0 : W, 0, on ? W * 0.45 : W * 0.55, 0);
      g.addColorStop(0, on ? 'rgba(217,72,59,0.45)' : 'rgba(60,90,200,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      fall(10, 200, (x, y, ph) => { cx.save(); cx.translate(x, y); cx.rotate(ph); cx.fillStyle = '#2E3A6E'; cx.lineWidth = 1.5; cx.beginPath(); cx.ellipse(0, 0, 16, 6, 0, 0, TAU); cx.fill(); cx.stroke(); cx.restore(); });
    } else if (id === 'ce') fall(22, 520, (x, y, ph, i) => { // traffic cones drop in and bounce on the pads
      const floor = sy(0, LOG_TOP()) - 14, yy = Math.min(y, floor - Math.abs(Math.sin((y - floor) / 60)) * 26 * (y > floor ? 1 : 0)); cx.save(); cx.translate(x, Math.min(yy, floor)); cx.rotate(Math.sin(ph + t * 2) * 0.2);
      cx.fillStyle = VEST; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(-10, 12); cx.lineTo(-3, -14); cx.lineTo(3, -14); cx.lineTo(10, 12); cx.closePath(); cx.fill(); cx.stroke();
      cx.fillStyle = '#fff'; cx.fillRect(-6, -2, 12, 4); cx.fillStyle = VEST; cx.fillRect(-14, 12, 28, 4); cx.strokeRect(-14, 12, 28, 4); cx.restore(); });
    else if (id === 'cyber') { // code rain
      cx.font = `800 14px 'Shantell Sans', sans-serif`; cx.textAlign = 'center';
      for (let c = 0; c < W / 18; c++) { const sp = 300 + rnd() * 300, d = rnd() * 0.6, head = (t - d) * sp; for (let j = 0; j < 9; j++) { const y = head - j * 16; if (y < 0 || y > H) continue;
        cx.fillStyle = j ? `rgba(63,122,58,${0.7 - j * 0.07})` : '#2E7D5B'; cx.fillText((c * 7 + j + Math.floor(t * 12)) % 3 ? '1' : '0', c * 18 + 9, y); } }
    } else if (id === 'pa') { // camera flashes popping all over, hearts floating up
      for (let i = 0; i < 9; i++) { const d = i * 0.28, k = t - d; if (k < 0 || k > 0.3) continue; const x = W * (0.1 + rnd() * 0.8), y = H * (0.1 + rnd() * 0.6), r = 30 + k * 160;
        cx.fillStyle = `rgba(255,255,255,${0.9 * (1 - k / 0.3)})`; starPath(x, y, r, r * 0.25, 8); cx.fill(); }
      for (let i = 0; i < 16; i++) { const x = W * rnd(), d = rnd(), k = t - d; if (k < 0) continue; const y = H * 0.85 - k * 220, s2 = 9;
        cx.save(); cx.translate(x + Math.sin(k * 5 + i) * 10, y); cx.fillStyle = '#F2675A'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(0, s2);
        cx.bezierCurveTo(-s2 * 1.6, -s2 * 0.2, -s2 * 0.6, -s2 * 1.4, 0, -s2 * 0.4); cx.bezierCurveTo(s2 * 0.6, -s2 * 1.4, s2 * 1.6, -s2 * 0.2, 0, s2); cx.fill(); cx.stroke(); cx.restore(); }
    } else if (id === 'fss') { // a big CLOSED sign swings down on its chains, lunch rains around it
      fall(22, 300, (x, y, ph, i) => { cx.save(); cx.translate(x, y); cx.rotate(Math.sin(t * 3 + ph) * 0.6); cx.lineWidth = 1.5;
        if (i % 2) { cx.fillStyle = '#E9C27A'; cx.beginPath(); cx.moveTo(-14, 6); cx.lineTo(14, 6); cx.lineTo(0, -12); cx.closePath(); cx.fill(); cx.stroke(); cx.strokeStyle = LEAF2; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(-10, 3); cx.lineTo(10, 3); cx.stroke(); }
        else { cx.fillStyle = '#fff'; cx.beginPath(); cx.moveTo(-7, -10); cx.lineTo(7, -10); cx.lineTo(5, 10); cx.lineTo(-5, 10); cx.closePath(); cx.fill(); cx.stroke(); cx.fillStyle = '#8B5A2B'; cx.fillRect(-6, -10, 12, 4); }
        cx.restore(); });
      const k = clamp(t / 0.5, 0, 1), sw = Math.sin(t * 5) * 0.12 * Math.exp(-t), y0 = -120 + (H * 0.2 + 120) * (1 - Math.pow(1 - k, 2) * Math.cos(k * 6));
      cx.save(); cx.translate(W / 2, y0); cx.rotate(sw); cx.strokeStyle = INK; cx.lineWidth = 2; cx.setLineDash([4, 3]);
      cx.beginPath(); cx.moveTo(-70, -30); cx.lineTo(-90, -400); cx.moveTo(70, -30); cx.lineTo(90, -400); cx.stroke(); cx.setLineDash([]);
      cx.fillStyle = '#FFFDF2'; cx.lineWidth = 3; rrect(-110, -32, 220, 64, 8); cx.fill(); cx.stroke();
      cx.strokeStyle = RED; cx.lineWidth = 2; rrect(-102, -24, 204, 48, 5); cx.stroke();
      cx.fillStyle = RED; cx.font = `900 34px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('CLOSED', 0, 2); cx.restore();
    } else if (id === 'space') { // a rocket lifts off past the LT through twinkling stars
      cx.fillStyle = 'rgba(35,38,77,0.18)'; cx.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { const x = rnd() * W, y = rnd() * H * 0.8, tw = 0.5 + 0.5 * Math.sin(t * 8 + i); cx.fillStyle = `rgba(255,236,170,${tw})`; starPath(x, y, 5, 1.6, 4); cx.fill(); }
      const k = clamp((t - 0.2) / 2.2, 0, 1), rx = W * 0.5 + 40, ry = H + 60 - (H + 200) * k * k;
      cx.save(); cx.translate(rx, ry); cx.fillStyle = VEST; cx.beginPath(); cx.moveTo(-9, 26); cx.quadraticCurveTo(0, 60 + Math.random() * 20, 9, 26); cx.fill();
      cx.fillStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(0, -36); cx.quadraticCurveTo(14, -16, 12, 26); cx.lineTo(-12, 26); cx.quadraticCurveTo(-14, -16, 0, -36); cx.fill(); cx.stroke();
      cx.fillStyle = RED; cx.beginPath(); cx.moveTo(-12, 12); cx.lineTo(-22, 30); cx.lineTo(-12, 26); cx.moveTo(12, 12); cx.lineTo(22, 30); cx.lineTo(12, 26); cx.fill(); cx.stroke();
      cx.fillStyle = '#9FC3E6'; cx.beginPath(); cx.arc(0, -8, 5, 0, TAU); cx.fill(); cx.stroke(); cx.restore();
    }
    cx.restore();
    // the shout: a jagged white burst over the LT, wobbling, the words in red ink
    const pk = easeOut(t / 0.22), sc = (0.4 + 0.6 * pk) * (1 + 0.04 * Math.sin(t * 20)) * (t < 0.22 ? 1 + 0.25 * (1 - pk) : 1);
    const fw = sx(WU, 0) - sx(0, 0), fs = Math.round(clamp(fw * 0.075, 18, 30));
    cx.save(); cx.font = `900 ${fs}px 'Shantell Sans', sans-serif`; const lines = wrapText(cx, sh.txt, Math.min(fw * 0.66, W * 0.66, 320));
    const tw = Math.max(...lines.map((l) => cx.measureText(l).width)), bw = Math.min(tw / 2 + fs * 1.3, W * 0.44), bh = (lines.length * fs * 1.1) / 2 + fs * 1.0;
    const bx = sx(WU / 2, 0), by = clamp(ly - 70 * S - bh, bh + 50, H - bh - 40);
    cx.translate(bx, by); cx.rotate(-0.05 + 0.03 * Math.sin(t * 7)); cx.scale(sc, sc); cx.globalAlpha = fade;
    const spikes = 18; cx.beginPath();
    for (let i = 0; i < spikes * 2; i++) { const a = (i * Math.PI) / spikes, j = i % 2 ? 0.86 : 1.06 + ((i * 37) % 7) * 0.02; cx.lineTo(Math.cos(a) * bw * j, Math.sin(a) * bh * j); }
    cx.closePath(); cx.fillStyle = 'rgba(35,38,77,0.25)'; cx.save(); cx.translate(5, 6); cx.fill(); cx.restore();
    cx.fillStyle = '#FFFDF2'; cx.strokeStyle = INK; cx.lineWidth = 2.5; cx.fill(); cx.stroke();
    cx.fillStyle = RED; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    lines.forEach((l, i) => cx.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.1));
    cx.restore();
  }
  // THE LYRICS (2026-12-10; the user picked "lyrics on screen, tied to your taps"): the line being sung sits just
  // above the pads, karaoke style. Each word lights as it is sung if the singer is with you (you're hitting), or
  // greys out with a line through it if you lost them (a miss). The next line shows faintly just before its turn.
  // song.lyrics: [[start, end, 'the line', [each word's start]]], timed from the vocal stem (songs/tools/lyrics.py).
  // SOLO PARTS (2026-12-10): a song's solo windows [[start, end, kind]] (kind: guitar, bass, sax, banjo, rap...).
  // In one, a banner calls it, the lyrics step aside and a spotlight falls on the pads: your taps play the solo.
  const SOLO_NAME = { guitar: 'GUITAR SOLO!', bass: 'BASS SOLO!', sax: 'SAX SOLO!', banjo: 'BANJO vs FIDDLE!', fiddle: 'FIDDLE SOLO!', rap: 'RAP SOLO!', drums: 'DRUM BREAK!' };
  function soloFor(id) { const sg = (window.FOREST_SONGS || []).find((q) => q.id === id); return (sg && sg.solo && sg.solo.parts) || null; }
  function soloStep(dt) {
    G.soloT = Math.max(0, (G.soloT || 0) + (G.soloOn ? dt : -dt) * 2.5); if (G.soloT > 1) G.soloT = 1;
    if (!G.soloParts || (G.state !== 'play' && G.state !== 'day')) { G.soloOn = null; return; }
    const rt = songT(), on = G.soloParts.find(([a, b]) => rt >= a - 0.05 && rt < b) || null;
    if (on && on !== G.soloOn) banner(SOLO_NAME[on[2]] || 'SOLO!', on[2] === 'rap' ? 'keep the bars coming' : on[2] === 'drums' ? 'hit every drum' : 'every hit plays the solo', true);
    if (!on && G.soloOn && G.state !== 'over') banner('Solo over!', 'back to the band', true);
    G.soloOn = on;
  }
  // the spotlight: two soft beams from the top onto the pads, and the rest of the field dimmed a little
  function drawSpot() {
    const k = G.soloT || 0; if (k < 0.01) return;
    cx.save(); cx.globalAlpha = k;
    cx.fillStyle = 'rgba(35,38,77,0.07)'; cx.fillRect(0, 0, W, H);
    const yT = sy(0, TOP_V()), yB = sy(0, LOG_BOT()), xm = sx(WU / 2, 0), half = (WU / 2) * S;
    const g = cx.createLinearGradient(0, yT, 0, yB); g.addColorStop(0, 'rgba(255,240,190,0)'); g.addColorStop(1, 'rgba(255,240,190,0.55)');
    cx.fillStyle = g; cx.beginPath(); cx.moveTo(xm - half * 0.2, yT); cx.lineTo(xm + half * 0.2, yT); cx.lineTo(xm + half, yB); cx.lineTo(xm - half, yB); cx.closePath(); cx.fill();
    // the beam's edges, inked in short dashes like the rest of the drawing
    cx.strokeStyle = 'rgba(35,38,77,0.28)'; cx.lineWidth = 1.4; cx.setLineDash([6, 9]); cx.beginPath();
    cx.moveTo(xm - half * 0.2, yT); cx.lineTo(xm - half, yB); cx.moveTo(xm + half * 0.2, yT); cx.lineTo(xm + half, yB); cx.stroke(); cx.setLineDash([]);
    cx.restore();
  }
  function medianBeat(id) {
    const sg = (window.FOREST_SONGS || []).find((q) => q.id === id); if (!sg || !sg.beats) return 0;
    const b = sg.beats.split(',').map(Number), d = b.slice(1).map((x, i) => x - b[i]).sort((x, y) => x - y);
    return d[d.length >> 1] || 0;
  }
  function lyricsFor(id) {
    const sg = (window.FOREST_SONGS || []).find((q) => q.id === id);
    if (!sg || !sg.lyrics) return null;
    // a line leaves 3 s after its last word at most (some stayed up through long instrumental bits)
    return sg.lyrics.map(([t, e, line, ws]) => ({ t, e: Math.min(e, (ws[ws.length - 1] || t) + 3), words: line.split(' ').map((w, i) => ({ w, at: ws[i] != null ? ws[i] : t })) }));
  }
  function drawLyrics() {
    const L = G.lyrics; if (!L || G.state === 'over' || G.state === 'build') return;
    const rt = VT() - songZero();
    let i = -1; for (let k = 0; k < L.length; k++) { if (L[k].t <= rt + 0.12) i = k; else break; }
    let line = i >= 0 && rt < L[i].e + 0.5 ? L[i] : null, ahead = false;
    if (!line && i + 1 < L.length && L[i + 1].t - rt < 1.4) { line = L[i + 1]; ahead = true; } // coming up
    if (!line) return;
    const li = L.indexOf(line), lit = G.lyrLit[li] || (G.lyrLit[li] = []);
    let on = true; try { on = M.vocalsOn ? M.vocalsOn() : true; } catch (e) { /* fine */ }
    const maxW = WU * S - 20;
    let fs = Math.round(Math.max(14, 13 * S));
    cx.font = `800 ${fs}px 'Shantell Sans', sans-serif`;
    const space = () => cx.measureText(' ').width;
    let total = line.words.reduce((a, x) => a + cx.measureText(x.w).width, 0) + space() * (line.words.length - 1);
    if (total > maxW) { fs = Math.max(10, Math.floor(fs * maxW / total)); cx.font = `800 ${fs}px 'Shantell Sans', sans-serif`; total = line.words.reduce((a, x) => a + cx.measureText(x.w).width, 0) + space() * (line.words.length - 1); }
    const fade = ahead ? clamp(1 - (line.t - rt) / 1.4, 0, 1) * 0.5 : rt > line.e ? clamp(1 - (rt - line.e) / 0.5, 0, 1) : 1;
    const y = sy(0, LOG_TOP()) - 26 - 2 * S;
    let x = sx(WU / 2, 0) - total / 2;
    cx.save(); cx.globalAlpha = fade; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
    line.words.forEach((wd, k) => {
      const w = cx.measureText(wd.w).width;
      if (!ahead && wd.at <= rt && lit[k] == null) lit[k] = on; // decided once, as it is sung
      const st = lit[k];
      if (st === true) { // sung with you: a gold marker behind it, a little hop as it lights
        const age = rt - wd.at, hop = age < 0.15 ? Math.sin((age / 0.15) * Math.PI) * 3 : 0;
        cx.fillStyle = 'rgba(255,194,74,0.75)'; rrect(x - 2, y - fs * 0.42 - hop, w + 4, fs * 0.84, 5); cx.fill();
        cx.lineWidth = 4; cx.strokeStyle = PAPER; cx.strokeText(wd.w, x, y - hop); cx.fillStyle = INK; cx.fillText(wd.w, x, y - hop);
      } else if (st === false) { // lost: grey, struck through
        cx.fillStyle = 'rgba(35,38,77,0.3)'; cx.fillText(wd.w, x, y);
        cx.strokeStyle = 'rgba(217,72,59,0.55)'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + w, y); cx.stroke();
      } else { // still to come
        cx.lineWidth = 4; cx.strokeStyle = PAPER; cx.strokeText(wd.w, x, y); cx.fillStyle = 'rgba(35,38,77,0.55)'; cx.fillText(wd.w, x, y);
      }
      x += w + space();
    });
    cx.restore();
  }
  // the streak's warmth: a gold glow up from the pads (stronger on the beat) and sparks drifting up once it's hot
  const sparks = [];
  function sparkStep(dt) {
    const h = G.heat || 0;
    if (h > 0.45 && sparks.length < 40 && Math.random() < dt * 30 * (h - 0.4)) sparks.push({ u: rand(4, WU - 4), v: LOG_TOP() - rand(0, 10), vv: rand(30, 70), du: rand(-6, 6), t: 0, life: rand(1, 1.8) });
    for (const p of sparks) { p.t += dt; p.v -= p.vv * dt; p.u += p.du * dt; }
    for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t >= sparks[i].life) sparks.splice(i, 1);
  }
  function drawHeat(bp) {
    const h = G.heat || 0; if (h < 0.02) return;
    const y1 = sy(0, LOG_BOT()), y0 = sy(0, LOG_TOP() - 260 * (0.4 + 0.6 * h)), x0 = sx(0, 0), x1 = sx(WU, 0);
    const g = cx.createLinearGradient(0, y1, 0, y0);
    g.addColorStop(0, `rgba(255,194,74,${(0.38 + 0.14 * bp) * h})`); g.addColorStop(1, 'rgba(255,194,74,0)');
    cx.fillStyle = g; cx.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (!sparks.length) return;
    cx.fillStyle = GOLD; cx.beginPath();
    for (const p of sparks) { const r = 2.2 * S * (1 - p.t / p.life), x = sx(p.u, p.v), y = sy(p.u, p.v); cx.moveTo(x + r, y); cx.arc(x, y, r, 0, TAU); }
    cx.fill();
  }
  // THE BIG COMBO (2026-12-10, for the demo): the streak, large and faint in the middle of the field, where your eyes
  // already are; it pops on every hit, warms with the streak, and when it breaks it drops and fades away
  // ---- THE SONG'S INTRO (2026-12-10, v39): instead of a "Day 1" strip, a paper card names the song, its lesson and
  // level (and its solo, if it has one), then a 3 · 2 · 1 · GO! count stamps in on the song's own beats, landing GO
  // on its first sung note. Times come from the song file (its first sung eighth), so it never drifts off the music.
  function startIntro() {
    const sg = (window.FOREST_SONGS || []).find((q) => q.id === G.playId); if (!sg) return;
    const beats = sg.beats.split(',').map(Number), e = sg.hit.indexOf('1'); if (e < 0) return;
    const first = e % 2 ? (beats[e >> 1] + beats[(e >> 1) + 1]) / 2 : beats[e >> 1];
    const kinds = { guitar: 'a guitar solo', bass: 'a bass solo', sax: 'a sax solo', banjo: 'a banjo vs fiddle duel', rap: 'a rap solo' };
    G.intro = { name: sg.name, lesson: sg.lesson || '', lv: LV().name, first, beat: G.bl || (beats[1] - beats[0]) || 0.5, t0: songT(), solo: sg.solo ? kinds[sg.solo.parts[0][2]] || 'a solo' : '' };
    $('hud-wave').textContent = LV().name;
  }
  const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
  function wrapText(g, txt, maxW) {
    const out = []; let line = '';
    for (const w of txt.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line); return out;
  }
  function drawIntro() {
    const I = G.intro; if (!I) return;
    // the count lands GO on the first crate the game really drops (the band's notes can come before the first sung
    // word): taken from the first note as soon as it spawns, which is well over three beats before it lands
    if (!I.fixed) { let m = Infinity; for (const q of G.notes) if (q.at < m) m = q.at; if (m < Infinity) { I.first = Math.min(I.first, m - songZero()); I.fixed = true; } }
    const rt = songT(), cStart = I.fixed ? I.first - 3 * I.beat : Infinity;
    if (rt > I.first + I.beat) { G.intro = null; return; }
    const fw = sx(WU, 0) - sx(0, 0), x = sx(WU / 2, 0), y = sy(0, YARD + (LOG_TOP() - YARD) * 0.32);
    const inK = easeOut((rt - I.t0) / 0.4), outK = clamp((cStart - rt) / 0.3, 0, 1), a = Math.min(inK, outK);
    if (a > 0.01) {
      const w = Math.min(fw - 36, 320), pad = 16;
      cx.save(); cx.translate(x, y); cx.rotate(-0.03); const sc = 1 + 0.2 * (1 - inK); cx.scale(sc, sc); cx.globalAlpha = a;
      cx.font = `800 24px 'Shantell Sans', sans-serif`; const lines = wrapText(cx, I.name, w - pad * 2);
      const h = 30 + lines.length * 28 + 26 + (I.solo ? 22 : 0) + 8;
      cx.fillStyle = 'rgba(35,38,77,0.22)'; rrect(-w / 2 + 4, -h / 2 + 5, w, h, 12); cx.fill();
      cx.fillStyle = '#FFF8E4'; cx.strokeStyle = INK; cx.lineWidth = 2; rrect(-w / 2, -h / 2, w, h, 12); cx.fill(); cx.stroke();
      cx.textAlign = 'center'; cx.textBaseline = 'top'; let ty = -h / 2 + 12;
      cx.fillStyle = '#3F7A3A'; cx.font = `800 11px 'Shantell Sans', sans-serif`; cx.fillText('N O W   P L A Y I N G', 0, ty); ty += 20;
      cx.fillStyle = INK; cx.font = `800 24px 'Shantell Sans', sans-serif`; for (const l of lines) { cx.fillText(l, 0, ty); ty += 28; }
      cx.fillStyle = '#5A5D86'; cx.font = `600 13px 'Shantell Sans', sans-serif`; cx.fillText(`${I.lesson} · ${I.lv}`, 0, ty + 2); ty += 22;
      if (I.solo) { cx.fillStyle = '#C0392B'; cx.font = `800 12px 'Shantell Sans', sans-serif`; cx.fillText(`with ${I.solo}`.toUpperCase(), 0, ty + 2); }
      cx.restore();
    }
    // the count: 3, 2, 1 on the three beats before the first sung note, then GO!
    const fs = Math.round(Math.min(fw * 0.26, 110));
    for (let k = 3; k >= 0; k--) {
      const tk = I.first - k * I.beat; if (rt < tk || rt >= tk + I.beat || tk < I.t0 + 0.5) continue;
      const p = (rt - tk) / I.beat, img = stickerImg(k ? String(k) : 'GO!', k ? fs : Math.round(fs * 0.8), k ? '#FFC24A' : '#7FCB6E');
      const sc = 1.45 - 0.45 * easeOut(p * 3.5);
      cx.save(); cx.translate(x, y); cx.rotate(k % 2 ? -0.06 : 0.05); cx.scale(sc, sc); cx.globalAlpha = 1 - clamp((p - 0.55) / 0.45, 0, 1);
      cx.drawImage(img, -img.width / 2, -img.height / 2); cx.restore();
    }
  }
  // ---- THE CLEAR STAMP (v39): the song's last note is in, a rubber stamp slams onto the field: SONG CLEAR, FULL COMBO or
  // ALL PERFECT, before the lesson check comes up
  function drawStamp() {
    const st = G.stamp; if (!st) return; const t = (performance.now() - st.t0) / 1000; if (t > 2.4) return;
    const fw = sx(WU, 0) - sx(0, 0), x = sx(WU / 2, 0), y = sy(0, YARD + (LOG_TOP() - YARD) * 0.5);
    const sc = t < 0.13 ? 2.4 - 1.4 * (t / 0.13) : 1 + 0.03 * Math.max(0, 1 - (t - 0.13) * 6), a = t > 2 ? 1 - (t - 2) / 0.4 : clamp(t / 0.06, 0, 1);
    const col = st.gold ? '#2E7D5B' : '#C0392B', fs = Math.round(Math.min(fw * 0.12, 44));
    cx.save(); cx.translate(x, y); cx.rotate(-0.13); cx.scale(sc, sc); cx.globalAlpha = a;
    cx.font = `900 ${fs}px 'Shantell Sans', sans-serif`; const tw = cx.measureText(st.txt).width, w = tw + fs * 0.9, h = fs * (st.sub ? 2.05 : 1.6);
    cx.strokeStyle = col; cx.lineWidth = Math.max(3, fs * 0.09); rrect(-w / 2, -h / 2, w, h, fs * 0.18); cx.stroke();
    cx.lineWidth = Math.max(1.2, fs * 0.035); rrect(-w / 2 + fs * 0.16, -h / 2 + fs * 0.16, w - fs * 0.32, h - fs * 0.32, fs * 0.1); cx.stroke();
    cx.fillStyle = col; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(st.txt, 0, st.sub ? -fs * 0.22 : 0);
    if (st.sub) { cx.font = `800 ${Math.round(fs * 0.36)}px 'Shantell Sans', sans-serif`; cx.fillText(st.sub.toUpperCase(), 0, fs * 0.5); }
    // worn rubber: specks of paper where the ink didn't take (the same specks every time)
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    cx.fillStyle = PAPER; for (let i = 0; i < 26; i++) { cx.beginPath(); cx.arc((rnd() - 0.5) * w, (rnd() - 0.5) * h, rnd() * fs * 0.05 + 0.6, 0, TAU); cx.fill(); }
    cx.restore();
  }
  // stickers (count-in digits): like the combo number, ink stroke under a fill, drawn once each
  const stickers = new Map();
  function stickerImg(txt, fs, fill) {
    const key = txt + '|' + fs + '|' + fill; if (stickers.has(key)) return stickers.get(key);
    const c = document.createElement('canvas'), g = c.getContext('2d'), lw = Math.max(3, fs * 0.075);
    g.font = `800 ${fs}px 'Shantell Sans', sans-serif`; const w = Math.ceil(g.measureText(txt).width + lw * 2 + 8);
    c.width = w; c.height = Math.ceil(fs * 1.3 + lw * 2);
    g.font = `800 ${fs}px 'Shantell Sans', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = lw * 2; g.strokeStyle = INK; g.strokeText(txt, w / 2, c.height / 2); g.fillStyle = fill; g.fillText(txt, w / 2, c.height / 2);
    if (stickers.size > 24) stickers.clear(); stickers.set(key, c); return c;
  }
  // the combo number, drawn once per value on its own canvas: a thick ink stroke, then the fill on top (so the font's
  // overlapping strokes inside a glyph never show), then the whole thing laid on the field at partial opacity
  const comboCache = { key: '', c: null };
  function comboImg(txt, fs, fill) {
    const key = txt + '|' + fs + '|' + fill; if (comboCache.key === key) return comboCache.c;
    const c = comboCache.c || document.createElement('canvas'), g = c.getContext('2d'), lw = Math.max(3, fs * 0.075);
    g.font = `800 ${fs}px 'Shantell Sans', sans-serif`; const w = Math.ceil(g.measureText(txt).width + lw * 2 + 6);
    c.width = w; c.height = Math.ceil(fs * 1.3 + lw * 2);
    g.font = `800 ${fs}px 'Shantell Sans', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = lw * 2; g.strokeStyle = INK; g.strokeText(txt, w / 2, c.height / 2);
    g.fillStyle = fill; g.fillText(txt, w / 2, c.height / 2);
    comboCache.key = key; comboCache.c = c; return c;
  }
  function drawCombo() {
    if (G.state === 'over' || G.state === 'build') return;
    const x = sx(WU / 2, 0), y = sy(0, YARD + (LOG_TOP() - YARD) * 0.36), h = G.heat || 0;
    cx.save(); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    if (G.streak >= 5) {
      const fs = Math.round((46 + 14 * h) * S * (1 + 0.16 * G.comboPop));
      // hand-lettered: a light fill with a crisp ink outline, tilted a touch, so it reads sharp but stays behind the play
      cx.font = `800 ${fs}px 'Shantell Sans', sans-serif`; cx.lineJoin = 'round';
      const img = comboImg(String(G.streak), fs, h > 0.6 ? '#FFD675' : '#C9C4F5');
      cx.save(); cx.translate(x, y); cx.rotate(-0.04); cx.globalAlpha = 0.42 + 0.25 * h + 0.3 * G.comboPop;
      cx.drawImage(img, -img.width / 2, -img.height / 2); cx.restore(); cx.globalAlpha = 0.3 + 0.2 * h;
      cx.font = `800 ${Math.round(11 * S)}px 'Shantell Sans', sans-serif`; cx.fillStyle = INK;
      cx.fillText(`IN A ROW · ×${COMBO().toFixed(1)}`, x, y + fs * 0.55);
    }
    const b = G.comboBreak;
    if (b) {
      {
        cx.globalAlpha = 0.5 * (1 - b.t / 0.8); cx.fillStyle = RED;
        cx.font = `800 ${Math.round(46 * S)}px 'Shantell Sans', sans-serif`;
        cx.translate(x, y + b.t * b.t * 120 * S); cx.rotate(b.t * 0.5); cx.fillText(String(b.n), 0, 0);
      }
    }
    cx.restore();
  }
  // a streak milestone: "25 IN A ROW!" stamps in over the LT and fades
  function drawMark() {
    const m = G.mark; if (!m) return;
    const o = ORIGIN(), x = sx(o.u, o.v), y = sy(o.u, o.v - 150);
    const pop = m.t < 0.18 ? 1.6 - (m.t / 0.18) * 0.6 : 1, a = m.t > 1.2 ? 1 - (m.t - 1.2) / 0.4 : 1;
    const fs = Math.round(Math.max(22, 20 * S) * pop);
    cx.save(); cx.globalAlpha = clamp(a, 0, 1); cx.translate(x, y); cx.rotate(-0.06);
    cx.font = `800 ${fs}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.lineJoin = 'round'; cx.lineWidth = 6; cx.strokeStyle = INK; cx.strokeText(`${m.n} IN A ROW!`, 0, 0);
    cx.fillStyle = m.n >= 50 ? GOLD : '#fff'; cx.fillText(`${m.n} IN A ROW!`, 0, 0);
    cx.restore();
  }
  // THE DEFENCES (2026-12-09; the user picked "barriers from the crates"): what the hits build is drawn as kit off
  // the crates, not trees. Same pieces and rules underneath: a sapling (sap) is sandbags at level 1, a jersey
  // barrier at 2 (PERFECT), a HESCO wall at 3 (every 8 in a row); a hedge (shrub) is concertina wire; the pine is an
  // overwatch tower (long shots); the willow a loudspeaker (blasts everyone back).
  const SAND = '#D8C79A', CONC = '#CFCCC2', MESH = '#BFA878';
  function drawPlants(bp) {
    cx.strokeStyle = INK; cx.lineJoin = 'round'; cx.lineCap = 'round'; cx.lineWidth = Math.max(0.8, 0.75 * S);
    const g = (p) => (1 + p.grow * 0.35 + bp * 0.06) * S;
    // sandbags: two bags with one on top
    cx.fillStyle = SAND; cx.beginPath();
    for (const p of G.plants) if (p.kind === 'sap' && p.lvl === 1) {
      const x = sx(p.u, p.v), y = sy(p.u, p.v), k = g(p);
      for (const [a, b] of [[-2.6, -1.6], [2.6, -1.6], [0, -4.4]]) { cx.moveTo(x + (a + 3) * k, y + b * k); cx.ellipse(x + a * k, y + b * k, 3 * k, 1.5 * k, 0, 0, TAU); }
    }
    cx.fill(); cx.stroke();
    // jersey barriers: the concrete profile, wide at the foot
    cx.fillStyle = CONC; cx.beginPath();
    for (const p of G.plants) if (p.kind === 'sap' && p.lvl === 2) {
      const x = sx(p.u, p.v), y = sy(p.u, p.v), k = g(p);
      cx.moveTo(x - 7 * k, y); cx.lineTo(x - 5.5 * k, y - 2.5 * k); cx.lineTo(x - 3.5 * k, y - 7.5 * k); cx.lineTo(x + 3.5 * k, y - 7.5 * k); cx.lineTo(x + 5.5 * k, y - 2.5 * k); cx.lineTo(x + 7 * k, y); cx.closePath();
    }
    cx.fill(); cx.stroke();
    // HESCO: a big mesh box of earth
    cx.fillStyle = MESH; cx.beginPath();
    for (const p of G.plants) if (p.kind === 'sap' && p.lvl >= 3) { const x = sx(p.u, p.v), y = sy(p.u, p.v), k = g(p); cx.rect(x - 7 * k, y - 11 * k, 14 * k, 11 * k); }
    cx.fill(); cx.stroke();
    cx.strokeStyle = 'rgba(35,38,77,0.45)'; cx.beginPath();
    for (const p of G.plants) if (p.kind === 'sap' && p.lvl >= 3) {
      const x = sx(p.u, p.v), y = sy(p.u, p.v), k = g(p);
      for (let i = 1; i < 4; i++) { cx.moveTo(x - 7 * k + i * 3.5 * k, y - 11 * k); cx.lineTo(x - 7 * k + i * 3.5 * k, y); }
      for (let j = 1; j < 3; j++) { cx.moveTo(x - 7 * k, y - j * 3.7 * k); cx.lineTo(x + 7 * k, y - j * 3.7 * k); }
    }
    cx.stroke(); cx.strokeStyle = INK;
    // concertina wire: a row of loops
    cx.strokeStyle = '#6B6F7E'; cx.beginPath();
    for (const p of G.plants) if (p.kind === 'shrub') {
      const x = sx(p.u, p.v), y = sy(p.u, p.v), k = g(p), n = 2 + p.lvl, r = 2.6 * k;
      for (let i = 0; i < n; i++) { const cxp = x + (i - (n - 1) / 2) * r * 1.3; cx.moveTo(cxp + r, y - r); cx.arc(cxp, y - r, r, 0, TAU); }
    }
    cx.stroke(); cx.strokeStyle = INK;
    // overwatch towers and loudspeakers
    for (const p of G.plants) {
      if (p.kind !== 'pine' && p.kind !== 'willow') continue;
      const x = sx(p.u, p.v), y = sy(p.u, p.v), k = g(p);
      cx.beginPath();
      if (p.kind === 'pine') {
        cx.moveTo(x - 5 * k, y); cx.lineTo(x - 3.5 * k, y - 14 * k); cx.moveTo(x + 5 * k, y); cx.lineTo(x + 3.5 * k, y - 14 * k);
        cx.moveTo(x - 4.5 * k, y - 5 * k); cx.lineTo(x + 4.2 * k, y - 10 * k); cx.stroke();
        cx.fillStyle = CONC; cx.beginPath(); cx.rect(x - 5.5 * k, y - 20 * k, 11 * k, 6 * k); cx.fill(); cx.stroke();
        cx.fillStyle = INK; cx.fillRect(x - 3.5 * k, y - 18.5 * k, 7 * k, 2 * k);
      } else {
        cx.moveTo(x, y); cx.lineTo(x, y - 14 * k); cx.stroke();
        cx.fillStyle = CONC; cx.beginPath(); cx.moveTo(x - 1 * k, y - 15 * k); cx.lineTo(x + 6 * k, y - 18.5 * k); cx.lineTo(x + 6 * k, y - 10.5 * k); cx.lineTo(x - 1 * k, y - 13.5 * k); cx.closePath(); cx.fill(); cx.stroke();
        cx.strokeStyle = 'rgba(35,38,77,0.5)'; cx.beginPath(); const w = 1 + bp * 2;
        for (let i = 1; i <= 2; i++) cx.arc(x + 6 * k, y - 14.5 * k, (3 + i * 3 + w) * k, -0.6, 0.6); cx.stroke(); cx.strokeStyle = INK;
      }
    }
    // damaged kit: a little red crack
    cx.strokeStyle = RED; cx.beginPath();
    for (const p of G.plants) if (p.hp < maxHp(p) * 0.6) { const x = sx(p.u, p.v), y = sy(p.u, p.v); cx.moveTo(x - 2 * S, y - 2 * S); cx.lineTo(x, y - 3.5 * S); cx.lineTo(x + 2 * S, y - 2 * S); }
    cx.stroke(); cx.strokeStyle = INK;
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
  // THE GIANT LT (2026-12-09; the user: "instead of a tree there are giant stick figures that represent an AFSC. The
  // stick figure would occasionally make a ridiculous comment only an LT would make", "randomly pick one of them").
  // Takes the tree's place and job: the crowd comes for it, its health is the bar at the top, it throws at whoever is
  // closest. One is picked at random each game (and one for the title card). Each has a prop and a hat, drawn in its
  // own little function in the figure's coordinates (units of k, feet at 0, head at -78), and a handful of lines.
  // Affectionate, deadpan, nothing about real people.
  const LT_ROSTER = [
    { id: 'pilot', job: 'Pilot', afsc: '11X', lines: ['Is this in the sim? Asking for a friend.', "I'll be in the jet. Mentally.", 'Callsign pending. Suggestions welcome.', 'Copy all. What did you say?', 'This would be easier from 30,000 feet.'],
      kit: (k) => { // aviators, and a helmet under the arm
        cx.fillStyle = INK; for (const ex of [-4, 4]) { cx.beginPath(); cx.ellipse(ex * k, -79 * k, 3.4 * k, 2.4 * k, 0, 0, TAU); cx.fill(); }
        cx.beginPath(); cx.moveTo(-1 * k, -79.5 * k); cx.lineTo(1 * k, -79.5 * k); cx.stroke();
        cx.fillStyle = '#B9BDB0'; cx.beginPath(); cx.arc(-20 * k, -46 * k, 7 * k, Math.PI * 0.85, Math.PI * 2.2); cx.closePath(); cx.fill(); cx.stroke();
        cx.fillStyle = INK; cx.fillRect(-25 * k, -49 * k, 6 * k, 3 * k); } },
    { id: 'maint', job: 'Maintenance', afsc: '21A', lines: ['Have you tried turning the jet off and on?', 'I signed for that. Which one was it?', 'Torque spec? Feelings-tight.', "It's not broken, it's 'awaiting parts'."],
      kit: (k) => { // a giant wrench
        cx.lineWidth = 3.5 * k; cx.beginPath(); cx.moveTo(17 * k, -44 * k); cx.lineTo(27 * k, -66 * k); cx.stroke(); cx.lineWidth = Math.max(1.6, 1.8 * k);
        cx.fillStyle = '#B9BDB0'; cx.beginPath(); cx.arc(28 * k, -70 * k, 6 * k, Math.PI * 0.3, Math.PI * 1.9); cx.lineTo(28 * k, -70 * k); cx.closePath(); cx.fill(); cx.stroke(); } },
    { id: 'intel', job: 'Intelligence', afsc: '14N', lines: ["I can neither confirm nor deny that I'm lost.", 'This briefing is classified. Even to me.', "I've been tracking that group chat for weeks.", "The enemy's most likely course of action: snacks."],
      kit: (k) => { // a folder stamped SECRET
        cx.fillStyle = '#F2D28B'; cx.fillRect(14 * k, -58 * k, 18 * k, 14 * k); cx.strokeRect(14 * k, -58 * k, 18 * k, 14 * k);
        cx.fillStyle = RED; cx.font = `800 ${Math.round(4.5 * k)}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('SECRET', 23 * k, -51 * k); } },
    { id: 'wx', job: 'Weather', afsc: '15W', lines: ['Forecast: 40% chance of me being right.', "It's not raining. That's tactical moisture.", 'I predicted this. Loosely.', 'Winds are calm. I am not.'],
      kit: (k) => { // an umbrella
        cx.beginPath(); cx.moveTo(18 * k, -44 * k); cx.lineTo(18 * k, -84 * k); cx.stroke();
        cx.fillStyle = '#9FC3E6'; cx.beginPath(); cx.moveTo(4 * k, -82 * k); cx.quadraticCurveTo(18 * k, -100 * k, 32 * k, -82 * k); cx.closePath(); cx.fill(); cx.stroke(); } },
    { id: 'sf', job: 'Security Forces', afsc: '31P', lines: ['Halt! ...Okay, carry on.', 'My beret has seen things.', "Is that a 100% ID check? It's 98%. I'll allow it.", 'Nobody gets past me. Except those guys.'],
      kit: (k) => { // a beret and a whistle
        cx.fillStyle = '#2E3A6E'; cx.beginPath(); cx.ellipse(-2 * k, -88 * k, 11 * k, 4 * k, -0.2, 0, TAU); cx.fill(); cx.stroke();
        cx.fillStyle = '#B9BDB0'; cx.fillRect(16 * k, -48 * k, 7 * k, 4 * k); cx.strokeRect(16 * k, -48 * k, 7 * k, 4 * k); } },
    { id: 'ce', job: 'Civil Engineer', afsc: '32E', lines: ['I made a PowerPoint about this ditch.', "That's load-bearing. Probably.", 'We can fix it. Fiscal year 2031.', 'Who moved my cones?'],
      kit: (k) => { // a hard hat and a blueprint roll
        cx.fillStyle = GOLD; cx.beginPath(); cx.arc(0, -84 * k, 10 * k, Math.PI, TAU); cx.closePath(); cx.fill(); cx.stroke();
        cx.fillStyle = '#9FC3E6'; cx.save(); cx.translate(22 * k, -50 * k); cx.rotate(-0.6); cx.fillRect(-3 * k, -11 * k, 6 * k, 22 * k); cx.strokeRect(-3 * k, -11 * k, 6 * k, 22 * k); cx.restore(); } },
    { id: 'cyber', job: 'Cyber', afsc: '17S', lines: ['Have you tried pulling your CAC out and back in?', 'My password is Password1. Was. Was!', "It's a feature, not a vulnerability.", 'I am in. In what, unclear.'],
      kit: (k) => { // a laptop
        cx.fillStyle = '#B9BDB0'; cx.save(); cx.translate(22 * k, -46 * k); cx.fillRect(-9 * k, -1 * k, 18 * k, 3 * k); cx.strokeRect(-9 * k, -1 * k, 18 * k, 3 * k);
        cx.fillStyle = '#9FC3E6'; cx.fillRect(-8 * k, -13 * k, 16 * k, 12 * k); cx.strokeRect(-8 * k, -13 * k, 16 * k, 12 * k); cx.restore(); } },
    { id: 'fin', job: 'Finance', afsc: '65F', lines: ['Per diem? I barely know him.', "That's a travel voucher problem.", 'I can approve that. In 6 to 8 weeks.', 'The budget is fine. Do not check.'],
      kit: (k) => { // a calculator
        cx.fillStyle = '#fff'; cx.fillRect(16 * k, -60 * k, 12 * k, 17 * k); cx.strokeRect(16 * k, -60 * k, 12 * k, 17 * k);
        cx.fillStyle = '#9FC3E6'; cx.fillRect(18 * k, -58 * k, 8 * k, 4 * k);
        cx.fillStyle = INK; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cx.fillRect((18.5 + i * 2.8) * k, (-52 + j * 2.8) * k, 1.6 * k, 1.6 * k); } },
    { id: 'pa', job: 'Public Affairs', afsc: '35P', lines: ["I've made a slide about this. It's mostly clip art.", 'Can we get that hit again for the socials?', 'Smile! Not you. The other one.', "That's not a crisis, that's content."],
      kit: (k) => { // a camera
        cx.fillStyle = INK; cx.fillRect(15 * k, -56 * k, 15 * k, 10 * k);
        cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(22.5 * k, -51 * k, 3.2 * k, 0, TAU); cx.fill(); cx.stroke(); } },
    { id: 'space', job: 'Space Operations', afsc: '13S', lines: ['In space, nobody can hear you brief.', 'Technically, I outrank the moon.', 'Orbit is just falling with confidence.', 'Hold on, my satellite is buffering.'],
      kit: (k) => { // a little satellite on a stick
        cx.beginPath(); cx.moveTo(18 * k, -44 * k); cx.lineTo(22 * k, -72 * k); cx.stroke();
        cx.fillStyle = '#9FC3E6'; cx.fillRect(12 * k, -79 * k, 7 * k, 5 * k); cx.strokeRect(12 * k, -79 * k, 7 * k, 5 * k); cx.fillRect(26 * k, -79 * k, 7 * k, 5 * k); cx.strokeRect(26 * k, -79 * k, 7 * k, 5 * k);
        cx.fillStyle = '#B9BDB0'; cx.fillRect(19 * k, -80 * k, 7 * k, 7 * k); cx.strokeRect(19 * k, -80 * k, 7 * k, 7 * k); } },
    // FSS (2026-12-10, the user asked for it, with its shout)
    { id: 'fss', job: 'Force Support', afsc: '38F', lines: ['Take a number. We are now serving number 4.', 'Have you checked the website? It is also closed.', 'That is the wrong form. Here is the right form. Also wrong.', 'The gym is open 24/7. Except right now.'],
      kit: (k) => { // a CLOSED sign on a stick
        cx.beginPath(); cx.moveTo(18 * k, -44 * k); cx.lineTo(22 * k, -70 * k); cx.stroke();
        cx.save(); cx.translate(22 * k, -76 * k); cx.rotate(0.08); cx.fillStyle = '#fff'; cx.fillRect(-11 * k, -6 * k, 22 * k, 11 * k); cx.strokeRect(-11 * k, -6 * k, 22 * k, 11 * k);
        cx.fillStyle = RED; cx.font = `800 ${Math.round(5 * k)}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('CLOSED', 0, 0); cx.restore(); } }
  ];
  // things any LT says when it gets rough (health under a third), whatever the job
  const LT_HURT = ['I would like to file a complaint.', 'This was not in the OPORD.', 'Should I call someone? Who do I call?', 'Totally fine. Thriving, actually.', 'Is now a good time to mention I have leave?'];
  const pickLT = () => LT_ROSTER[Math.floor(Math.random() * LT_ROSTER.length)];
  let titleLT = pickLT();
  function ltSay(line) { if (!G || !G.lt) return; G.lt.say = line || G.lt.who.lines[Math.floor(Math.random() * G.lt.who.lines.length)]; G.lt.sayT = 4.2; }
  function ltStep(dt) { // a line every 18-30 s in play; a hurt line once when it drops under a third
    const L = G.lt; if (!L) return;
    L.sayT = Math.max(0, (L.sayT || 0) - dt);
    if (G.state === 'play') { L.next -= dt; if (L.next <= 0) { ltSay(); L.next = rand(18, 30); } }
    if (!L.hurtSaid && G.tree.hp < G.tree.max / 3) { L.hurtSaid = true; ltSay(LT_HURT[Math.floor(Math.random() * LT_HURT.length)]); }
  }
  // (v44) the hat the player bought. On top of a job's own hat (the beret, the hard hat) it just sits higher.
  function drawHat(k, job) {
    const hat = PG.look('hat'); if (hat === 'none') return;
    cx.save(); cx.translate(0, (job === 'ce' ? -94 : job === 'sf' ? -90 : -85) * k); cx.scale(k, k); cx.lineWidth = 1.4; cx.strokeStyle = INK;
    const shape = (fill, d) => { const q = new Path2D(d); cx.fillStyle = fill; cx.fill(q); cx.stroke(q); };
    if (hat === 'patrol') {
      shape('#A9AE86', 'M-9 1 L-8.5 -7 Q0 -9.5 8.5 -7 L9 1 Q0 -1.5 -9 1 Z'); shape('#8C9269', 'M-9 1 Q0 -1.5 9 1 Q10 4 8 4.5 Q0 1.5 -8 4.5 Q-10 4 -9 1 Z');
      cx.fillStyle = '#7A6A4C'; for (const [a, b, c] of [[-5, -5, 2], [1, -3.4, 2.4], [5.5, -5.4, 1.5]]) { cx.beginPath(); cx.ellipse(a, b, c, c * 0.55, 0.3, 0, TAU); cx.fill(); }
    } else if (hat === 'flight') {
      shape('#35457F', 'M-10 1 Q-7 -9 3 -10 Q9 -7 10 1 Q0 -2 -10 1 Z'); cx.strokeStyle = '#DDE2EC'; cx.beginPath(); cx.moveTo(-8, -2.6); cx.quadraticCurveTo(0, -5, 8.6, -2.6); cx.stroke();
    } else if (hat === 'cowboy') {
      shape('#A8713F', 'M-7 -1 Q-8 -12 -3 -12 Q0 -9.5 3 -12 Q8 -12 7 -1 Z'); shape('#A8713F', 'M-17 -4 Q-9 2 0 0 Q9 2 17 -4 Q12 5 0 4 Q-12 5 -17 -4 Z'); cx.fillStyle = '#5E3C1E'; cx.fillRect(-6.8, -3.4, 13.6, 2.4);
    } else if (hat === 'crown') {
      shape(GOLD, 'M-9 1 L-10 -11 L-4.5 -5.5 L0 -13 L4.5 -5.5 L10 -11 L9 1 Q0 -1.5 -9 1 Z'); cx.fillStyle = RED; for (const a of [-5, 0, 5]) { cx.beginPath(); cx.arc(a, -2.4, 1.1, 0, TAU); cx.fill(); }
    }
    cx.restore();
  }
  function drawTree() {
    const who = G && G.lt ? G.lt.who : titleLT;
    const o = ORIGIN(); const x = sx(o.u, o.v), y = sy(o.u, o.v); const k = S * 1.05;
    const bp = G ? G.beatPulse || 0 : 0, hurt = G && G.tree.hitT > 0;
    const heat = G ? G.heat || 0 : 0, chill = G ? G.chill || 0 : 0, side = G && G.beatN % 2 ? 1 : -1;
    const shake = hurt ? rand(-1, 1) * k : 0, bob = bp * (1.5 + 3 * heat) * k;
    cx.save(); cx.translate(x + shake, y);
    // dancing: a sway to the beat's side, arms up; a miss: a wobble
    const lean = heat * 0.09 * side * (0.4 + 0.6 * bp) + Math.sin((G ? G.t : 0) * 22) * 0.07 * chill;
    cx.strokeStyle = INK; cx.lineWidth = Math.max(1.6, 1.8 * k); cx.lineJoin = 'round'; cx.lineCap = 'round';
    cx.fillStyle = 'rgba(35,38,77,0.12)'; cx.beginPath(); cx.ellipse(0, 1 * k, 16 * k, 3 * k, 0, 0, TAU); cx.fill(); // its shadow
    cx.translate(0, bob * 0.3);
    cx.beginPath();
    cx.moveTo(0, -32 * k); cx.lineTo(-10 * k, 0); cx.moveTo(0, -32 * k); cx.lineTo(10 * k, 0); // legs
    cx.stroke(); cx.translate(0, -32 * k); cx.rotate(lean); cx.translate(0, 32 * k); cx.beginPath(); // the rest leans
    cx.moveTo(0, -32 * k); cx.lineTo(0, -69 * k); // body
    const up = heat > 0.5 ? (heat - 0.5) * 2 * (0.5 + 0.5 * bp) : 0; // hot: the free arm punches the air on the beat
    cx.moveTo(0, -62 * k); cx.lineTo(-17 * k, (-45 + bob / k - 40 * up) * k); // left arm, the beat in its elbow
    cx.moveTo(0, -62 * k); cx.lineTo(17 * k, -45 * k - bob); // right arm, holding the prop
    cx.stroke();
    cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, -78 * k, 9 * k, 0, TAU); cx.fill(); cx.stroke(); // head
    cx.beginPath(); if (hurt) { cx.arc(0, -72.5 * k, 3 * k, Math.PI * 1.15, Math.PI * 1.85); } else { cx.arc(0, -76 * k, 3.2 * k, Math.PI * 0.2, Math.PI * 0.8); } cx.stroke(); // mouth
    if (who.id !== 'pilot') { cx.fillStyle = INK; for (const ex of [-3, 3]) { cx.beginPath(); cx.arc(ex * k, -80 * k, 1.1 * k, 0, TAU); cx.fill(); } }
    // a gold bar on the chest: a second lieutenant
    cx.fillStyle = GOLD; cx.fillRect(-6 * k, -63 * k, 5 * k, 2 * k); cx.strokeRect(-6 * k, -63 * k, 5 * k, 2 * k);
    cx.lineWidth = Math.max(1.2, 1.3 * k); who.kit(k); drawHat(k, who.id);
    cx.restore();
    // its job, small, under its feet
    cx.fillStyle = 'rgba(35,38,77,0.6)'; cx.textAlign = 'center'; cx.textBaseline = 'top';
    cx.font = `700 ${Math.round(8 * S)}px 'Shantell Sans', sans-serif`; cx.fillText(`Lt · ${who.job} · ${who.afsc}`, x, y + 4 * k);
    if (G && G.lt && G.lt.sayT > 0) drawBubble(G.lt.say, x, y - 101 * k, G.lt.sayT);
  }
  // a speech bubble above the LT's head, kept on screen, wrapped to a few words a line
  function drawBubble(text, hx, hy, t) {
    const fs = Math.round(Math.max(12, 10 * S)); cx.font = `600 ${fs}px 'Shantell Sans', sans-serif`;
    const maxW = Math.min(W * 0.62, 230), words = text.split(' '), lines = []; let cur = '';
    for (const w of words) { const tryL = cur ? cur + ' ' + w : w; if (cx.measureText(tryL).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tryL; }
    if (cur) lines.push(cur);
    const lh = fs * 1.2, pad = 8, bw = Math.max(...lines.map((l) => cx.measureText(l).width)) + pad * 2, bh = lines.length * lh + pad * 2;
    const bx = clamp(hx - bw * 0.35, 6, W - bw - 6), by = hy - bh;
    cx.globalAlpha = clamp(t / 0.3, 0, 1);
    cx.fillStyle = '#fff'; cx.strokeStyle = INK; cx.lineWidth = 2;
    rrect(bx, by, bw, bh, 10); cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(clamp(hx - 6, bx + 10, bx + bw - 20), by + bh - 1); cx.lineTo(hx, by + bh + 9); cx.lineTo(clamp(hx + 6, bx + 16, bx + bw - 10), by + bh - 1); cx.fill(); cx.stroke();
    cx.fillStyle = '#fff'; cx.fillRect(clamp(hx - 5, bx + 11, bx + bw - 19), by + bh - 3, 10, 3); // hide the seam under the tail
    cx.fillStyle = INK; cx.textAlign = 'left'; cx.textBaseline = 'top';
    lines.forEach((l, i) => cx.fillText(l, bx + pad, by + pad + i * lh));
    cx.globalAlpha = 1;
  }
  // THE CROWD, as each lesson's creatures (they walk, chop and saw exactly as the loggers did). Small: drawn in one
  // batch (there can be hundreds). Big ones: each drawn on its own, with eyes and cross brows, under its sign.
  const SMALL = { // path only, feet at (x, y), size h
    fog: (x, y, h) => { for (const [a, b, r] of [[-0.3, -0.42, 0.3], [0.3, -0.42, 0.3], [0, -0.62, 0.36]]) { cx.moveTo(x + (a + r) * h, y + b * h); cx.arc(x + a * h, y + b * h, r * h, 0, TAU); } },
    paper: (x, y, h) => { cx.moveTo(x - 0.6 * h, y - 0.35 * h); cx.lineTo(x + 0.6 * h, y - 0.7 * h); cx.lineTo(x - 0.25 * h, y - 0.95 * h); cx.closePath(); cx.moveTo(x - 0.25 * h, y - 0.95 * h); cx.lineTo(x - 0.05 * h, y - 0.5 * h); },
    forms: (x, y, h) => { cx.rect(x - 0.35 * h, y - h, 0.7 * h, 0.95 * h); for (let i = 1; i <= 3; i++) { cx.moveTo(x - 0.22 * h, y - h + i * 0.22 * h); cx.lineTo(x + 0.22 * h, y - h + i * 0.22 * h); } },
    chat: (x, y, h) => { cx.moveTo(x + 0.55 * h, y - 0.62 * h); cx.ellipse(x, y - 0.62 * h, 0.55 * h, 0.36 * h, 0, 0, TAU); cx.moveTo(x - 0.25 * h, y - 0.32 * h); cx.lineTo(x - 0.4 * h, y - 0.08 * h); cx.lineTo(x - 0.02 * h, y - 0.3 * h); },
    memo: (x, y, h) => { cx.rect(x - 0.48 * h, y - 0.8 * h, 0.96 * h, 0.62 * h); cx.moveTo(x - 0.48 * h, y - 0.8 * h); cx.lineTo(x, y - 0.45 * h); cx.lineTo(x + 0.48 * h, y - 0.8 * h); }
  };
  const SMALL_FILL = { fog: '#C3C7D3', paper: '#fff', forms: '#fff', chat: '#fff', memo: '#F2E6C4' };
  // which big shape a sign-carrier is, by look and its sign
  function bigKind(look, label) {
    if (look === 'fog') return /Friction|Murphy/.test(label) ? 'gear' : /Chance|luck/.test(label) ? 'die' : 'cloud';
    if (look === 'paper') return /Propaganda|Disinformation|memes/.test(label) ? 'megaphone' : 'flag';
    if (look === 'forms') return /PT|Out of time/.test(label) ? 'stopwatch' : 'calendar';
    if (look === 'chat') return 'angry';
    return 'cabinet';
  }
  const BOSS = { fog: 'cloud', paper: 'megaphone', forms: 'calendar', chat: 'angry', memo: 'copier' };
  // a big shape centred on (x, y) with half-size r; eyes and brows after
  function drawBig(kind, x, y, r, t) {
    cx.strokeStyle = INK; cx.lineWidth = Math.max(1, r * 0.09); cx.lineJoin = 'round'; cx.beginPath();
    let eyeY = y - r * 0.1, eyeX = r * 0.28;
    if (kind === 'gear') {
      for (let i = 0; i < 8; i++) { const a = t * 1.5 + i * TAU / 8; cx.moveTo(x + Math.cos(a - 0.18) * r * 0.78, y + Math.sin(a - 0.18) * r * 0.78); cx.lineTo(x + Math.cos(a - 0.14) * r, y + Math.sin(a - 0.14) * r); cx.lineTo(x + Math.cos(a + 0.14) * r, y + Math.sin(a + 0.14) * r); cx.lineTo(x + Math.cos(a + 0.18) * r * 0.78, y + Math.sin(a + 0.18) * r * 0.78); }
      cx.moveTo(x + r * 0.8, y); cx.arc(x, y, r * 0.8, 0, TAU); cx.fillStyle = '#9AA0AE';
    } else if (kind === 'die') { rrect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6, r * 0.25); cx.fillStyle = '#fff'; }
    else if (kind === 'cloud') { for (const [a, b, q] of [[-0.45, 0.1, 0.5], [0.45, 0.1, 0.5], [0, -0.25, 0.6]]) { cx.moveTo(x + (a + q) * r, y + b * r); cx.arc(x + a * r, y + b * r, q * r, 0, TAU); } cx.fillStyle = '#A9AEBC'; }
    else if (kind === 'megaphone') { cx.moveTo(x - r * 0.8, y - r * 0.3); cx.lineTo(x + r * 0.7, y - r * 0.85); cx.lineTo(x + r * 0.7, y + r * 0.55); cx.lineTo(x - r * 0.8, y + r * 0.2); cx.closePath(); cx.fillStyle = RED; eyeX = r * 0.22; }
    else if (kind === 'flag') { cx.moveTo(x - r * 0.6, y + r); cx.lineTo(x - r * 0.6, y - r); cx.lineTo(x + r * 0.8, y - r * 0.6); cx.lineTo(x - r * 0.6, y - r * 0.1); cx.fillStyle = '#8E5A9E'; eyeY = y - r * 0.55; eyeX = r * 0.16; }
    else if (kind === 'stopwatch') { cx.moveTo(x + r * 0.8, y + r * 0.1); cx.arc(x, y + r * 0.1, r * 0.8, 0, TAU); cx.rect(x - r * 0.15, y - r * 0.95, r * 0.3, r * 0.2); cx.fillStyle = '#fff'; }
    else if (kind === 'calendar') { cx.rect(x - r * 0.75, y - r * 0.8, r * 1.5, r * 1.6); cx.fillStyle = '#fff'; eyeY = y + r * 0.15; }
    else if (kind === 'angry') { cx.moveTo(x + r * 0.9, y - r * 0.1); cx.ellipse(x, y - r * 0.1, r * 0.9, r * 0.65, 0, 0, TAU); cx.moveTo(x - r * 0.35, y + r * 0.45); cx.lineTo(x - r * 0.55, y + r * 0.95); cx.lineTo(x, y + r * 0.5); cx.fillStyle = '#F3B3A8'; }
    else if (kind === 'copier') { cx.rect(x - r * 0.9, y - r * 0.5, r * 1.8, r * 1.2); cx.rect(x - r * 0.7, y - r * 0.8, r * 1.4, r * 0.3); cx.fillStyle = CONC; eyeY = y; }
    else { cx.rect(x - r * 0.6, y - r, r * 1.2, r * 2); cx.moveTo(x - r * 0.6, y - r * 0.33); cx.lineTo(x + r * 0.6, y - r * 0.33); cx.moveTo(x - r * 0.6, y + r * 0.33); cx.lineTo(x + r * 0.6, y + r * 0.33); cx.fillStyle = CONC; eyeY = y - r * 0.66; eyeX = r * 0.22; } // cabinet
    cx.fill(); cx.stroke();
    if (kind === 'die') { cx.fillStyle = INK; for (const [a, b] of [[-0.45, 0.45], [0.45, 0.45], [0, 0.45]]) { cx.beginPath(); cx.arc(x + a * r, y + b * r, r * 0.1, 0, TAU); cx.fill(); } }
    if (kind === 'calendar') { cx.fillStyle = RED; cx.fillRect(x - r * 0.75, y - r * 0.8, r * 1.5, r * 0.4); cx.strokeRect(x - r * 0.75, y - r * 0.8, r * 1.5, r * 0.4); }
    if (kind === 'stopwatch') { cx.beginPath(); const a = t * 4; cx.moveTo(x, y + r * 0.1); cx.lineTo(x + Math.cos(a) * r * 0.6, y + r * 0.1 + Math.sin(a) * r * 0.6); cx.stroke(); }
    if (kind === 'angry') { cx.fillStyle = INK; cx.font = `800 ${Math.round(r * 0.55)}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('#%!', x, y + r * 0.12); eyeY = y - r * 0.35; }
    // eyes and cross brows
    cx.fillStyle = INK; for (const d of [-1, 1]) { cx.beginPath(); cx.arc(x + d * eyeX, eyeY, Math.max(1, r * 0.09), 0, TAU); cx.fill(); }
    cx.beginPath(); for (const d of [-1, 1]) { cx.moveTo(x + d * eyeX * 1.6, eyeY - r * 0.26); cx.lineTo(x + d * eyeX * 0.4, eyeY - r * 0.14); } cx.stroke();
  }
  function drawLoggers() {
    const look = foes().look || 'memo', small = SMALL[look], lw = Math.max(0.8, 0.75 * S);
    const live = [], dead = [];
    for (const e of G.loggers) (e.dead ? dead : live).push(e);
    const bob = (e) => (e.state === 'walk' ? Math.abs(Math.sin(e.walk)) * 0.18 : 0); // a hop as they go
    const shake = (e) => (e.state !== 'walk' ? Math.sin(e.walk * 3) * 0.12 : 0); // shaking as they chew on your kit / LT
    // the fallen: faded, sinking
    cx.globalAlpha = 0.3; cx.fillStyle = SMALL_FILL[look]; cx.strokeStyle = INK; cx.lineWidth = lw; cx.beginPath();
    for (const e of dead) { if (e.type === 'harvester') continue; const f = clamp(e.deadT / 0.4, 0, 1); small(sx(e.u, e.v), sy(e.u, e.v), e.d.h * S * (1 - f * 0.35)); }
    cx.fill(); cx.stroke(); cx.globalAlpha = 1;
    // the bosses
    for (const e of G.loggers) if (e.type === 'harvester') drawHarvester(e);
    // the swarm, in one go, then their eyes
    cx.fillStyle = SMALL_FILL[look]; cx.strokeStyle = INK; cx.lineWidth = lw; cx.lineJoin = 'round'; cx.beginPath();
    for (const e of live) if (e.type === 'intern') { const h = e.d.h * S * 1.3; small(sx(e.u, e.v) + shake(e) * h, sy(e.u, e.v) - bob(e) * h, h); }
    cx.fill(); cx.stroke();
    cx.fillStyle = INK; cx.beginPath();
    for (const e of live) if (e.type === 'intern') { const h = e.d.h * S * 1.3, x = sx(e.u, e.v) + shake(e) * h, y = sy(e.u, e.v) - bob(e) * h - 0.62 * h, r = Math.max(0.7, 0.07 * h); for (const d of [-1, 1]) { cx.moveTo(x + d * 0.14 * h + r, y); cx.arc(x + d * 0.14 * h, y, r, 0, TAU); } }
    cx.fill();
    // the sign-carriers
    for (const e of live) if (e.type === 'doug') { const h = e.d.h * S; e.kind = e.kind || bigKind(look, e.label || ''); drawBig(e.kind, sx(e.u, e.v) + shake(e) * h, sy(e.u, e.v) - bob(e) * h - h * 0.95, h * 0.95, G.t + e.walk); }
    // their signs: a placard held up over the head, naming the obstacle (Dougs and machines)
    cx.font = `700 ${Math.round(Math.max(9, 7 * S))}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const e of G.loggers) {
      if (e.dead || !e.label) continue;
      // over the creature's head now (a big one's top is 1.2 h up, the boss's 2 r = 26 px up)
      const x = sx(e.u, e.v), y = sy(e.u, e.v), top = e.type === 'harvester' ? 35 * S : e.d.h * S * 2;
      const tw = cx.measureText(e.label).width + 8, th = Math.max(12, 9 * S), py = y - top - 6 * S - th;
      cx.strokeStyle = INK; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(x, y - top); cx.lineTo(x, py + th); cx.stroke(); // the stick
      cx.fillStyle = '#fff'; cx.strokeStyle = e.type === 'harvester' ? RED : INK; cx.lineWidth = 1.2;
      cx.beginPath(); cx.rect(x - tw / 2, py, tw, th); cx.fill(); cx.stroke();
      cx.fillStyle = INK; cx.fillText(e.label, x, py + th / 2 + 0.5);
    }
  }
  // the yard's sign: whose HQ the obstacles come from (it was TIMBER CO., painted on the paper)
  function drawFoeSign() {
    const u = WU - 92 + 26, v = 32 + 6.5, x = sx(u, v), y = sy(u, v);
    cx.font = `600 ${Math.max(7, 6 * S)}px 'Shantell Sans', sans-serif`;
    const label = foes().sign, bw = Math.max(52 * S, cx.measureText(label).width + 10), bh = 13 * S;
    cx.fillStyle = '#fff'; cx.strokeStyle = INK; cx.lineWidth = 1.2;
    cx.beginPath(); cx.rect(Math.min(x - bw / 2, W - bw - 4), y - bh / 2, bw, bh); cx.fill(); cx.stroke();
    cx.fillStyle = INK; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(label, Math.min(x, W - bw / 2 - 4), y);
  }
  function drawHarvester(e) { // the lesson's giant one, with its health bar
    const x = sx(e.u, e.v), y = sy(e.u, e.v), r = 15 * S;
    cx.save(); if (e.dead) cx.globalAlpha = clamp(1 - e.deadT / 2, 0, 1) * 0.6;
    drawBig(BOSS[foes().look] || 'copier', x + (e.state !== 'walk' ? Math.sin(G.t * 20) * S : 0), y - r, r, G.t);
    if (!e.dead) { cx.fillStyle = RED; cx.fillRect(x - 10 * S, y - r * 2 - 5 * S, 20 * S * (e.hp / e.d.hp), 2 * S); }
    cx.restore();
  }

  function drawFx() {
    for (const f of G.fx) {
      const x = sx(f.u, f.v), y = sy(f.u, f.v), k = f.t / f.life;
      if (f.kind === 'ring') { cx.strokeStyle = f.col; cx.globalAlpha = 1 - k; cx.lineWidth = Math.max(1, 2 * S * (1 - k)); cx.beginPath(); cx.arc(x, y, f.r * S * (0.4 + k * 0.8), 0, TAU); cx.stroke(); }
      else if (f.kind === 'pop') { cx.strokeStyle = INK; cx.globalAlpha = 1 - k; cx.lineWidth = 1; cx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.6; cx.moveTo(x + Math.cos(a) * 2 * S, y - 4 * S + Math.sin(a) * 2 * S); cx.lineTo(x + Math.cos(a) * (3 + k * 3) * S, y - 4 * S + Math.sin(a) * (3 + k * 3) * S); } cx.stroke(); }
      else if (f.kind === 'wave') { // a hit flying up its lane from the log
        const h = clamp(k * 1.6, 0, 1), t = clamp(k * 1.6 - 0.45, 0, 1), U = (q) => f.u + (f.u1 - f.u) * q, V = (q) => f.v + (f.v1 - f.v) * q;
        cx.globalAlpha = 1 - k * 0.6; cx.strokeStyle = f.col; cx.lineWidth = 3 * S; cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(sx(U(t), V(t)), sy(U(t), V(t))); cx.lineTo(sx(U(h), V(h)), sy(U(h), V(h))); cx.stroke();
      }
      else if (f.kind === 'crack') { // the pad flashes, a shock ring, the crate's planks fly
        const lw = LANE_W(), N = G.logs, fl = N > 1 ? f.lane / (N - 1) : 0.5, inset = 4 + fl * 6;
        const [rx, ry, rw, rh] = wrect(f.lane * lw + inset, LOG_TOP() + fl * 12, (f.lane + 1) * lw - inset, LOG_BOT() - fl * 4);
        cx.globalAlpha = Math.max(0, 1 - k * 2.2) * 0.85; cx.fillStyle = f.perfect ? '#FFF4C9' : '#fff'; rrect(rx, ry, rw, rh, 8); cx.fill();
        cx.globalAlpha = 1 - k; cx.strokeStyle = f.perfect ? GOLD : LEAF; cx.lineWidth = Math.max(1.5, (f.perfect ? 4 : 3) * S * (1 - k));
        cx.beginPath(); cx.arc(x, y, (8 + k * (f.perfect ? 38 : 28)) * S, 0, TAU); cx.stroke();
        cx.fillStyle = f.perfect ? GOLD : '#C9BF8E'; cx.strokeStyle = INK; cx.lineWidth = 1;
        for (let i = 0; i < 6; i++) { // planks: out and up, then falling, spinning
          const a = f.spin + i * TAU / 6, d = (6 + k * 30) * S, px = x + Math.cos(a) * d, py = y - 8 * S + Math.sin(a) * d * 0.7 + k * k * 30 * S;
          cx.save(); cx.translate(px, py); cx.rotate(a + k * 7); cx.fillRect(-5 * S, -1.6 * S, 10 * S, 3.2 * S); cx.strokeRect(-5 * S, -1.6 * S, 10 * S, 3.2 * S); cx.restore();
        }
      }
      else if (f.kind === 'beam') { // the lane lights up from the pad, a short flare that fades upward
        const lw = LANE_W(), top = LOG_TOP() - (f.perfect ? 230 : 170) * (0.6 + 0.4 * k);
        const [bx, by, bw, bh] = wrect(f.lane * lw + lw * 0.18, top, (f.lane + 1) * lw - lw * 0.18, LOG_TOP());
        const g = cx.createLinearGradient(0, by + bh, 0, by);
        const c = f.perfect ? '255,206,92' : '160,214,130';
        g.addColorStop(0, `rgba(${c},${0.55 * (1 - k)})`); g.addColorStop(1, `rgba(${c},0)`);
        cx.globalAlpha = 1; cx.fillStyle = g; cx.fillRect(bx, by, bw, bh);
      }
      else if (f.kind === 'stars') { // gold four-point stars bursting up off a PERFECT
        cx.globalAlpha = 1 - k * k; cx.fillStyle = GOLD; cx.strokeStyle = INK; cx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
          const a = f.spin + i * TAU / 5, d = (10 + k * 34) * S, px = x + Math.cos(a) * d * 0.9, py = y - (12 + k * 46) * S + Math.sin(a) * d * 0.5 + k * k * 18 * S;
          const r = (4.5 - k * 2.5) * S;
          cx.beginPath(); for (let j = 0; j < 8; j++) { const q = j * Math.PI / 4 + k * 3, rr = j % 2 ? r * 0.38 : r; cx.lineTo(px + Math.cos(q) * rr, py + Math.sin(q) * rr); } cx.closePath(); cx.fill(); cx.stroke();
        }
      }
      else if (f.kind === 'leaves') { cx.fillStyle = '#B9A77C'; cx.globalAlpha = 1 - k; cx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.7; const r = (2 + k * 8) * S; cx.moveTo(x + Math.cos(a) * r + 1.4 * S, y - 3 * S + Math.sin(a) * r + k * 6 * S); cx.arc(x + Math.cos(a) * r, y - 3 * S + Math.sin(a) * r + k * 6 * S, 1.4 * S, 0, TAU); } cx.fill(); }
    }
    cx.globalAlpha = 1;
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const w of G.words) {
      const k = w.t / 0.7; const x = sx(w.u, w.v), y = sy(w.u, w.v) - 14 - k * 16;
      const big = w.pop ? (w.s === 'PERFECT' || w.s === 'HESCO!' ? 19 : 16) * (1 + 0.45 * Math.max(0, 1 - k * 6)) : 0; // starts big, settles
      cx.globalAlpha = 1 - k * k; cx.font = `800 ${Math.round(big || (w.s === 'HESCO!' ? 17 : 13))}px 'Shantell Sans', sans-serif`;
      cx.lineWidth = 3; cx.strokeStyle = PAPER; cx.strokeText(w.s, x, y); cx.fillStyle = w.col === GOLD ? '#B07A00' : w.col; cx.fillText(w.s, x, y);
    }
    cx.globalAlpha = 1;
  }
  // ---- the logs and the acorns ----
  // a world rectangle on screen (the map runs down a phone and across a wide screen)
  function wrect(u0, v0, u1, v1) {
    const xa = sx(u0, v0), xb = sx(u1, v1), ya = sy(u0, v0), yb = sy(u1, v1);
    return [Math.min(xa, xb), Math.min(ya, yb), Math.abs(xb - xa), Math.abs(yb - ya)];
  }
  function rrect(x, y, w, h, r) { cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, r); else cx.rect(x, y, w, h); }
  // the row of logs: low notes on the long thick log at the left, high on the thin one at the right, like a
  // xylophone's bars. A log glows while an acorn is about to land on it and dips when you tap it.
  // THE LT'S HEALTH WHERE YOUR EYES ARE (2026-12-09; the user: "i honestly cannot even look to check the health of my
  // main guy"): a strip right above the pads, so every hit shows it at the edge of sight. Green, then gold under
  // half, red under a quarter (pulsing on the beat); a hit takes a bite out of it in white first, then it slides down.
  function drawHealth(bp) {
    const f = clamp(G.tree.hp / G.tree.max, 0, 1);
    G.hpShown = G.hpShown == null ? f : Math.max(f, G.hpShown - 0.004);
    const x0 = sx(6, 0), x1 = sx(WU - 6, 0), y = sy(0, LOG_TOP()) - 13, h = Math.max(5, 4 * S), w = x1 - x0;
    cx.fillStyle = 'rgba(35,38,77,0.12)'; rrect(x0, y, w, h, h / 2); cx.fill();
    if (G.hpShown > f) { cx.fillStyle = 'rgba(255,255,255,0.9)'; rrect(x0, y, w * G.hpShown, h, h / 2); cx.fill(); }
    const low = f < 0.25, mid = f < 0.5;
    cx.globalAlpha = low ? 0.75 + bp * 0.25 : 1;
    cx.fillStyle = low ? RED : mid ? GOLD : '#3F7A3A'; if (f > 0) { rrect(x0, y, Math.max(h, w * f), h, h / 2); cx.fill(); }
    cx.globalAlpha = 1;
    cx.strokeStyle = INK; cx.lineWidth = 1.2; rrect(x0, y, w, h, h / 2); cx.stroke();
  }
  // 2. THE EDGES GLOW RED when the LT is under half, stronger as it drops, and beating with the song under a quarter
  function drawDanger(bp) {
    const f = clamp(G.tree.hp / G.tree.max, 0, 1); if (f >= 0.5 || G.state === 'over') return;
    const k = (0.5 - f) / 0.5, a = 0.18 + k * 0.32 + (f < 0.25 ? bp * 0.2 : 0);
    const g = cx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(216,64,48,0)'); g.addColorStop(1, `rgba(216,64,48,${a.toFixed(3)})`);
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  }
  // 3. the song goes muffled as the LT gets hurt (lesson songs: their player has the filter): clear above half
  function muffleStep() {
    const f = clamp(G.tree.hp / G.tree.max, 0, 1);
    try { if (M.muffle) M.muffle(G.state === 'over' ? 0 : clamp((0.5 - f) / 0.4, 0, 1) * 0.85); } catch (e) { /* fine */ }
  }
  // BRIGHTER (2026-12-10; the user: "really refine the graphics and make them brighter"): each pad has its own bright
  // colour, like a rhythm game's lanes, and its lane is a faint stripe of it all the way up the field
  const LANE_COLS = { 3: ['#5FC8B8', '#FFC24A', '#FF8F7A'], 4: ['#5FC8B8', '#9C95EE', '#FFC24A', '#FF8F7A'], 5: ['#5FC8B8', '#9C95EE', '#FFC24A', '#FF8F7A', '#7FCB6E'] };
  // (v44) bought looks: the pads' colours, one per pad from the left
  const PAD_COLS = { ocean: ['#63C7D6', '#6C9ADB', '#A6E0D0', '#4FB0B6', '#8FB4EE'], desert: ['#E3B066', '#C8714A', '#EBD9A0', '#9BA567', '#D69A86'], berry: ['#CF86C0', '#9C8BDC', '#EBA6C0', '#BC6CA6', '#CDB0EA'] };
  const laneCol = (k) => (PAD_COLS[PG.look('pads')] || [])[k] || (LANE_COLS[G.logs] || LANE_COLS[5])[k] || '#D9D6CC';
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
  // v38 (2026-12-10, the user: nothing that could look like "AI slop"): the lanes are pencil-hatched in their colour
  // instead of smooth digital gradients: diagonal strokes, a little uneven, thickest near the pads and thinning out up
  // the field. Drawn once per screen size onto its own canvas.
  const laneLayer = { key: '', c: null };
  function drawLanes() {
    const lw = LANE_W(), key = [W, H, G.logs, S.toFixed(3), PG.look('pads')].join('|');
    if (laneLayer.key !== key) {
      const c = laneLayer.c || document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; g.clearRect(0, 0, W, H);
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < G.logs; k++) {
        const [x, y, w, h] = wrect(k * lw + 3, TOP_V(), (k + 1) * lw - 3, LOG_TOP());
        g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
        const step = Math.max(5, 7 * S); g.lineCap = 'round';
        for (let d = -h; d < w + h; d += step) {
          // each stroke runs from the pads up; its opacity fades with height, broken into short dabs like a pencil
          for (let t = 0; t < 1; t += 0.08) {
            const y0 = y + h - t * h, a = 0.34 * Math.pow(1 - t, 1.6) * (0.75 + 0.5 * rnd()); if (a < 0.02) break;
            g.strokeStyle = rgba(laneCol(k), a); g.lineWidth = 1 + 0.5 * rnd();
            const x0 = x + d + t * h * 0.55, len = h * 0.08;
            g.beginPath(); g.moveTo(x0 + rnd() * 1.5, y0); g.lineTo(x0 + len * 0.55, y0 - len); g.stroke();
          }
        }
        // a soft wash under the hatching, so the colour still reads at a glance
        const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, rgba(laneCol(k), 0)); gr.addColorStop(1, rgba(laneCol(k), 0.08));
        g.fillStyle = gr; g.fillRect(x, y, w, h); g.restore();
      }
      laneLayer.c = c; laneLayer.key = key;
    }
    cx.drawImage(laneLayer.c, 0, 0);
  }
  function drawLogs(bp) {
    const N = G.logs, lw = LANE_W(), rt = VT();
    // each lane's track: a faint dotted line the acorns fall along
    cx.lineWidth = 2; cx.setLineDash([2, 7]);
    for (let k = 0; k < N; k++) { const u = laneU(k); cx.strokeStyle = rgba(laneCol(k), 0.55); cx.beginPath(); cx.moveTo(sx(u, TOP_V()), sy(u, TOP_V())); cx.lineTo(sx(u, LOG_TOP()), sy(u, LOG_TOP())); cx.stroke(); }
    cx.setLineDash([]);
    for (let k = 0; k < N; k++) {
      const f = N > 1 ? k / (N - 1) : 0.5, kick = G.kick[k] || 0;
      const inset = 4 + f * 6; // higher notes, shorter bars
      const v0 = LOG_TOP() + f * 12 + kick * 3, v1 = LOG_BOT() - f * 4 + kick * 3;
      let [x, y, w, h] = wrect(k * lw + inset, v0, (k + 1) * lw - inset, v1);
      let due = 0; for (const n of G.notes) if (n.lane === k && isLive(n, rt)) due = Math.max(due, clamp(1 - (n.at - rt) / LEAD(), 0, 1));
      const rad = Math.min(w, h) * 0.45;
      if (due > 0) { cx.strokeStyle = `rgba(255,194,74,${0.35 + due * 0.5})`; cx.lineWidth = 3 + due * 5; rrect(x, y, w, h, rad); cx.stroke(); } // the glow
      // DROP ZONES (2026-12-09, with the airdrops): each log is now a concrete pad on the flight line with a painted
      // orange corner mark at each end. Same size and place, so taps don't move.
      const pc = laneCol(k); // its colour; a tap flashes it toward white
      // v39: a pad is a chunky button standing 3 px proud of an inked base; a tap pushes it down onto the base and it
      // springs back as the flash fades, so every hit has a physical click to it
      const depth = Math.max(2, 3 * S), press = clamp(kick, 0, 1) * depth;
      cx.fillStyle = INK; rrect(x, y + depth, w, h, Math.min(w, h) * 0.18); cx.fill();
      y += press - depth * 0.15;
      if (kick > 0.05) { const q = clamp(kick * 0.45, 0, 0.7), c = [1, 3, 5].map((i) => parseInt(pc.slice(i, i + 2), 16)); cx.fillStyle = `rgb(${c.map((v) => Math.round(v + (255 - v) * q)).join(',')})`; } else cx.fillStyle = pc;
      cx.strokeStyle = INK; cx.lineWidth = Math.max(1.2, 1.3 * S) + bp * 1.2; // the pads breathe on the beat
      rrect(x, y, w, h, Math.min(w, h) * 0.18); cx.fill(); cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,0.85)'; cx.lineWidth = Math.max(2, 2.2 * S); cx.lineCap = 'butt'; cx.beginPath();
      const m = Math.min(w, h) * 0.16, L = Math.min(w, h) * 0.32;
      cx.moveTo(x + m, y + m + L); cx.lineTo(x + m, y + m); cx.lineTo(x + m + L, y + m); // top-left corner mark
      cx.moveTo(x + w - m, y + h - m - L); cx.lineTo(x + w - m, y + h - m); cx.lineTo(x + w - m - L, y + h - m); // bottom-right
      cx.stroke();
      // where the acorn lands
      const lu = laneU(k), mx = sx(lu, LOG_V()), my = sy(lu, LOG_V());
      cx.strokeStyle = `rgba(35,38,77,${0.35 + due * 0.4})`; cx.lineWidth = 1.5; cx.setLineDash([3, 3]); // where the crate lands
      cx.beginPath(); cx.arc(mx, my, NOTE_R * S, 0, TAU); cx.stroke(); cx.setLineDash([]);
      if (keysShown) { // its key, in the landing ring (an acorn landing covers it)
        const key = (KEYMAP[N] || KEYMAP[5])[k], label = key === ' ' ? 'space' : key.toUpperCase();
        cx.fillStyle = `rgba(35,38,77,${0.55 + kick * 0.45})`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.font = `800 ${Math.round((key === ' ' ? 7 : 11) * S)}px 'Shantell Sans', sans-serif`; cx.fillText(label, mx, my + 0.5);
      }
    }
  }
  // the acorns: they fall at a steady speed down their lane (steady, so how far up one is tells you how long until it
  // lands). Easier to see (the user: "it needs to be a little easier to see the incoming notes"): solid from the top
  // (they used to start faint), bigger, a pale halo so they stand out over the crowd, a soft beam down the lane once
  // one is close, and a bar joining two that land together.
  // (v44) the bought canopy patterns, painted inside the canopy: x -1..1, y 0 (hem) up to -0.8
  function chutePattern(id) {
    if (id === 'stripes') { cx.fillStyle = '#6FA3DA'; for (const a of [-1, -0.2, 0.6]) cx.fillRect(a, -1, 0.4, 1.2); }
    else if (id === 'check') { cx.fillStyle = '#4A4F73'; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) cx.fillRect(-1 + i * 0.25, -1 + j * 0.25, 0.25, 0.25); }
    else if (id === 'camo') {
      cx.fillStyle = '#B5BD8E'; cx.fillRect(-1, -1, 2, 1.2);
      for (const [c, a, b, q, w] of [['#7E8C5A', -0.55, -0.3, 0.34, 0.16], ['#8A7350', 0.05, -0.55, 0.32, 0.13], ['#7E8C5A', 0.55, -0.22, 0.3, 0.15], ['#8A7350', -0.1, -0.1, 0.28, 0.1]]) { cx.fillStyle = c; cx.beginPath(); cx.ellipse(a, b, q, w, -0.25, 0, TAU); cx.fill(); }
    }
  }
  function drawCrates() {
    const chute = PG.look('chute');
    const rt = VT(), lead = LEAD(), fall = FALL(), top = TOP_V(), land = LOG_V();
    const posV = (n) => top + (land - top) * clamp(1 - (n.at - rt) / fall, 0, 1);
    const up = G.notes.filter((n) => n.shown && !n.done);
    // beams: the lane lights up under an acorn about to land
    for (const n of up) {
      const k = (n.at - rt) / lead; if (k > 1 || k < 0) continue;
      const [x, y, w, h] = wrect(n.u - LANE_W() * 0.3, posV(n), n.u + LANE_W() * 0.3, LOG_TOP());
      cx.fillStyle = `rgba(255,194,74,${0.1 + (1 - k) * 0.14})`; cx.fillRect(x, y, w, h);
    }
    // HOLD TAILS: a thick rope up the lane from the crate to where the note ends; once you're holding it, it runs from
    // the pad and shrinks into it, glowing
    const tail = (u, v0, v1, held) => {
      if (v1 >= v0 - 1) return;
      const w = NOTE_R * S * 0.9;
      cx.lineCap = 'round';
      cx.strokeStyle = INK; cx.lineWidth = w + 3; cx.beginPath(); cx.moveTo(sx(u, v0), sy(u, v0)); cx.lineTo(sx(u, v1), sy(u, v1)); cx.stroke();
      cx.strokeStyle = held ? '#FFD45A' : '#E8C66A'; cx.lineWidth = w; cx.beginPath(); cx.moveTo(sx(u, v0), sy(u, v0)); cx.lineTo(sx(u, v1), sy(u, v1)); cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,0.55)'; cx.lineWidth = w * 0.25; cx.setLineDash([4 * S, 5 * S]); cx.beginPath(); cx.moveTo(sx(u, v0), sy(u, v0)); cx.lineTo(sx(u, v1), sy(u, v1)); cx.stroke(); cx.setLineDash([]);
    };
    const atV = (t) => top + (land - top) * clamp(1 - (t - rt) / fall, 0, 1);
    for (const n of up) if (n.hold) tail(n.u, posV(n), atV(n.endAt), false);
    for (const h of G.holds) {
      tail(h.n.u, land, atV(h.endAt), true);
      const x = sx(h.n.u, land), y = sy(h.n.u, land), p = 0.5 + 0.5 * Math.sin(rt * 18);
      cx.strokeStyle = `rgba(255,212,90,${0.5 + p * 0.4})`; cx.lineWidth = 3 + p * 3; cx.beginPath(); cx.arc(x, y, NOTE_R * S * (1.1 + p * 0.15), 0, TAU); cx.stroke();
    }
    // two at once: a bar between them
    cx.strokeStyle = '#B07A00'; cx.lineWidth = 4 * S; cx.lineCap = 'round'; cx.globalAlpha = 0.7; cx.beginPath();
    for (const n of up) if (n.pair && n.pair.lane > n.lane && !n.pair.done) { const v = posV(n); cx.moveTo(sx(n.u, v), sy(n.u, v)); cx.lineTo(sx(n.pair.u, v), sy(n.pair.u, v)); }
    cx.stroke(); cx.globalAlpha = 1;
    // which way is up on screen, so the cap sits on top
    const ang = Math.atan2(sy(0, 0) - sy(0, 1), sx(0, 0) - sx(0, 1)) + Math.PI / 2;
    for (const n of up) {
      const left = n.at - rt, p = 1 - left / fall, k = left / lead; // k: 1 when it lights up, 0 on its beat
      const v = posV(n), x = sx(n.u, v), y = sy(n.u, v);
      const live = k <= 1, fade = k < 0 ? clamp(1 + (k * lead) / GOOD, 0, 1) : 1;
      const r = NOTE_R * S * (n.half ? 0.85 : 1) * (live ? 1 + clamp(1 - Math.abs(k) * 3, 0, 1) * 0.15 : 0.92);
      if (live && k > 0) { // the ring closing onto the log
        cx.globalAlpha = 1; cx.strokeStyle = '#E0A21E'; cx.lineWidth = 2.5;
        cx.beginPath(); cx.arc(sx(n.u, land), sy(n.u, land), r + k * 22 * S, 0, TAU); cx.stroke();
      }
      cx.globalAlpha = live ? fade : clamp(0.75 + p * 0.25, 0.75, 1);
      cx.save(); cx.translate(x, y); cx.rotate(ang);
      // AIRDROPS (2026-12-09; the user picked them over coins, paperwork or falling words for the OTS theme): a supply
      // crate under a parachute instead of an acorn. Same size, same place, same timing; the crate is where you aim.
      // The canopy shrinks as it nears the pad (k from 1 to 0), so the crate reads first when it matters.
      const cw = r * 0.95, chh = r * 0.8, sway = Math.sin((n.at + rt) * 2.3) * r * 0.06 * clamp(k, 0, 1);
      const cr = r * (1.15 - 0.25 * clamp(1 - k, 0, 1)), cy = -r * 1.55;
      cx.fillStyle = 'rgba(251,250,244,0.85)'; cx.beginPath(); cx.arc(0, -r * 0.35, r * 1.3, 0, TAU); cx.fill(); // the halo
      cx.strokeStyle = INK; cx.lineWidth = 1;
      cx.beginPath(); // the lines from the canopy's rim to the crate's top corners
      cx.moveTo(-cr + sway, cy); cx.lineTo(-cw * 0.9, -chh * 0.9); cx.moveTo(cr + sway, cy); cx.lineTo(cw * 0.9, -chh * 0.9);
      cx.moveTo(-cr * 0.35 + sway, cy); cx.lineTo(-cw * 0.3, -chh * 0.9); cx.moveTo(cr * 0.35 + sway, cy); cx.lineTo(cw * 0.3, -chh * 0.9);
      cx.stroke();
      cx.lineWidth = 1.8; cx.fillStyle = n.gold ? (live ? '#F2675A' : '#E08C80') : live ? '#FFFFFF' : '#F1EEE2';
      const dome = () => { // the canopy: a dome with a scalloped hem
        cx.beginPath(); cx.moveTo(-cr + sway, cy); cx.bezierCurveTo(-cr + sway, cy - cr * 1.05, cr + sway, cy - cr * 1.05, cr + sway, cy);
        for (let i = 3; i >= 1; i--) { const xa = sway + cr - (2 * cr * (4 - i)) / 3, xb = xa + (2 * cr) / 3; cx.quadraticCurveTo((xa + xb) / 2, cy - cr * 0.18, xa, cy); }
        cx.closePath();
      };
      dome(); cx.fill();
      if (!n.gold && chute !== 'plain') { // a bought pattern (v44); never on a star crate, whose red canopy means something
        cx.save(); cx.clip(); cx.translate(sway, cy); cx.scale(cr, cr); if (!live) cx.globalAlpha *= 0.55; chutePattern(chute); cx.restore(); dome();
      }
      cx.stroke();
      cx.beginPath(); cx.moveTo(-cr * 0.33 + sway, cy); cx.quadraticCurveTo(-cr * 0.2 + sway, cy - cr * 0.6, sway, cy - cr * 0.78);
      cx.moveTo(cr * 0.33 + sway, cy); cx.quadraticCurveTo(cr * 0.2 + sway, cy - cr * 0.6, sway, cy - cr * 0.78); cx.stroke(); // its panels
      cx.fillStyle = n.swipe ? (live ? VEST : '#D9A07A') : live ? GOLD : '#C9BF8E'; cx.lineWidth = 2; // the crate: gold once it's live (a swipe crate: orange)
      rrect(-cw, -chh, cw * 2, chh * 2, 2.5 * S); cx.fill(); cx.stroke();
      if (n.swipe) { // a swipe crate: a fat white arrow the way to swipe (local x is the lane's +u both ways up)
        const d = n.swipe, a = cw * 0.8, b = chh * 0.75;
        cx.fillStyle = '#FFFFFF'; cx.strokeStyle = INK; cx.lineWidth = 1.6; cx.lineJoin = 'round';
        cx.beginPath(); cx.moveTo(d * a, 0); cx.lineTo(d * a * 0.05, -b); cx.lineTo(d * a * 0.05, -b * 0.42); cx.lineTo(-d * a, -b * 0.42);
        cx.lineTo(-d * a, b * 0.42); cx.lineTo(d * a * 0.05, b * 0.42); cx.lineTo(d * a * 0.05, b); cx.closePath(); cx.fill(); cx.stroke();
      } else if (n.gold) { // a star crate: a white five-point star on it, and a glint turning round it
        cx.fillStyle = '#FFFFFF'; cx.lineWidth = 1.4; starPath(0, 0, chh * 0.92, chh * 0.4); cx.fill(); cx.stroke();
        const a = rt * 4 + n.s; cx.fillStyle = '#FFFFFF'; starPath(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.9 - r * 0.3, r * 0.28, r * 0.07, 4); cx.fill();
      } else { cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(-cw, -chh); cx.lineTo(cw, chh); cx.moveTo(cw, -chh); cx.lineTo(-cw, chh); cx.stroke(); } // its cross-bracing
      cx.restore();
    }
    cx.globalAlpha = 1;
    const bp = G.beatPulse || 0;
    if (bp > 0.01) { cx.strokeStyle = `rgba(63,122,58,${0.18 * bp})`; cx.lineWidth = 6; cx.strokeRect(3, 3, W - 6, H - 6); }
  }

  // THE C-130 (with the airdrops): a hand-drawn cargo plane crosses the top of the field every few bars, right to left,
  // as if it's the one dropping the crates. Scenery only: it doesn't time anything.
  function drawPlane() {
    if (!G || G.state === 'over') return;
    const period = 16, t = ((performance.now() / 1000) % period) / period; // one pass every 16 s, half of it on screen
    if (t > 0.5) return;
    const k = t / 0.5, x = W * (1.15 - 1.3 * k), y = sy(WU / 2, TOP_V()) + 34 + Math.sin(k * 6) * 2; // just under the HUD
    const s = Math.max(1, S * 1.25);
    cx.save(); cx.translate(x, y); cx.scale(s, s);
    const paint = PG.look('plane'); // (v44)
    cx.fillStyle = paint === 'vip' ? '#FFFFFF' : '#B9BDB0'; cx.strokeStyle = INK; cx.lineWidth = 1.6; cx.lineJoin = 'round';
    cx.beginPath(); // the body, nose left, tail up on the right
    cx.moveTo(-34, 2); cx.quadraticCurveTo(-36, -6, -26, -7); cx.lineTo(22, -7); cx.lineTo(34, -20); cx.lineTo(40, -20);
    cx.lineTo(38, -4); cx.quadraticCurveTo(36, 5, 24, 5); cx.lineTo(-28, 6); cx.quadraticCurveTo(-34, 6, -34, 2); cx.closePath();
    cx.fill(); cx.stroke();
    if (paint === 'vip') { // blue below, a blue tail
      cx.fillStyle = '#6FA3DA'; cx.beginPath(); cx.moveTo(-34, 2); cx.lineTo(37, 1); cx.quadraticCurveTo(34, 5, 24, 5); cx.lineTo(-28, 6); cx.quadraticCurveTo(-34, 6, -34, 2); cx.closePath(); cx.fill(); cx.stroke();
      cx.beginPath(); cx.moveTo(26, -11.5); cx.lineTo(34, -20); cx.lineTo(40, -20); cx.lineTo(39, -11.5); cx.closePath(); cx.fill(); cx.stroke(); cx.fillStyle = '#FFFFFF';
    } else if (paint === 'shark') { // teeth and an eye on the nose
      cx.fillStyle = RED; cx.beginPath(); cx.moveTo(-35, 1); cx.quadraticCurveTo(-26, 2, -19, -1); cx.quadraticCurveTo(-21, 6, -29, 6); cx.quadraticCurveTo(-34, 6, -35, 1); cx.closePath(); cx.fill(); cx.stroke();
      cx.fillStyle = '#FFFFFF'; cx.beginPath(); for (const a of [-32, -28, -24]) { cx.moveTo(a - 1.8, 1.2); cx.lineTo(a, 4.2); cx.lineTo(a + 1.8, 0.8); } cx.fill();
      cx.beginPath(); cx.arc(-28, -3.4, 1.9, 0, TAU); cx.fill(); cx.stroke(); cx.fillStyle = INK; cx.beginPath(); cx.arc(-28.4, -3.2, 0.8, 0, TAU); cx.fill(); cx.fillStyle = '#B9BDB0';
    }
    cx.beginPath(); cx.moveTo(-8, -3); cx.lineTo(14, -3); cx.lineTo(10, 12); cx.lineTo(-4, 12); cx.closePath(); cx.fill(); cx.stroke(); // the near wing
    cx.fillStyle = INK; for (const ex of [-6, 8]) { cx.beginPath(); cx.ellipse(ex, -2, 2.6, 2, 0, 0, TAU); cx.fill(); } // engines
    cx.fillStyle = PAPER; for (let i = paint === 'shark' ? 1 : 0; i < 4; i++) { cx.beginPath(); cx.arc(-20 + i * 7, -2, 1.3, 0, TAU); cx.fill(); } // windows
    cx.restore();
  }

  // ---- UI ----
  let bannerTimer = 0;
  let soloBannerUntil = 0;
  function banner(h, sub, solo) {
    // a solo's banner holds the stage for 2.5 s: other banners (obstacles) wait their turn (2026-12-10)
    if (!solo && performance.now() < soloBannerUntil) return false;
    if (!solo && G && G.intro && songT() < G.intro.first + 0.8) return false;
    if (!solo && G && G.shout) return false; // a star-drop show owns the stage // the song's intro and count-in own the stage
    if (solo) soloBannerUntil = performance.now() + 2500;
    const el = $('banner'); el.innerHTML = `${h}${sub ? `<small>${sub}</small>` : ''}`;
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.classList.add('hidden'), 2200);
    return true;
  }
  function word(p, s, col, pop) { G.words.push({ u: p.u, v: p.v, s, col, t: 0, pop: !!pop }); }
  // THE HAPTIC TAP. Android: navigator.vibrate. iPhone Safari (iOS 18+) has no vibrate, but ticking its built-in
  // "switch" checkbox gives the system's light tap; a hidden one is clicked on each hit (taps are user gestures).
  let hapticEl = null;
  function buzz() {
    try { if (navigator.vibrate) { navigator.vibrate(8); return; } } catch (e) { /* fine */ }
    try {
      if (!hapticEl) {
        const lab = document.createElement('label'), inp = document.createElement('input');
        inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.tabIndex = -1; lab.appendChild(inp);
        lab.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
        lab.setAttribute('aria-hidden', 'true'); document.body.appendChild(lab); hapticEl = lab;
      }
      hapticEl.click();
    } catch (e) { /* no haptics */ }
  }
  function streakUi() { const el = $('streak'); el.textContent = G.streak >= 3 ? `${G.streak} in a row · power ×${COMBO().toFixed(1)}` : ''; el.classList.toggle('on', G.streak >= 3); scoreUi(); }
  // the score rolls up to its new value (frame: rollScore), and bumps when a hit lands
  let shownScore = -1, rolled = 0;
  function scoreUi() {
    if (!G) return;
    if (G.score < rolled) rolled = G.score; // a new game
    if (G.score <= (G.bumped || 0)) return; G.bumped = G.score;
    const el = $('score'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  function rollScore(dt) {
    if (!G) return;
    rolled += (G.score - rolled) * Math.min(1, dt * 12); if (G.score - rolled < 1) rolled = G.score;
    const s = Math.round(rolled); if (s === shownScore) return; shownScore = s;
    $('score').innerHTML = PG.fmt(s) + (G.best0 ? `<small class="${s > G.best0 ? 'beat' : ''}">${s > G.best0 ? 'new best!' : 'best ' + PG.fmt(G.best0)}</small>` : '');
    if (G.best0 && s > G.best0 && !G.bestSaid && banner('NEW BEST!', 'past your best on this song')) G.bestSaid = true;
    if (wide) $('sr-score').textContent = PG.fmt(s);
  }
  // WIDE SCREENS (2026-12-10, for a demo on a laptop or projector): the map is a strip in the middle, so the sides
  // carry the lesson and song on the left and the score, streak and accuracy big on the right
  let wide = false, sideKey = '';
  function sidesLayout() {
    wide = offA >= 190 && !!G;
    for (const id of ['side-l', 'side-r']) { const el = $(id); el.classList.toggle('hidden', !wide); el.style.width = Math.round(offA - 24) + 'px'; }
    document.body.classList.toggle('wide', wide);
  }
  function sidesUi() {
    if (!G) return;
    if ((offA >= 190) !== wide || $('side-l').classList.contains('hidden') === wide) sidesLayout();
    if (!wide) return;
    const tot = G.lvHit + G.lvMiss, acc = tot ? Math.round((G.lvHit / tot) * 100) : 100;
    const key = `${G.streak}|${acc}|${G.best}|${G.playId}|${G.pick}|${G.level}`;
    if (key === sideKey) return; sideKey = key;
    let song = 'Tunes you know', lesson = ''; try { const sg = (window.FOREST_SONGS || []).find((q) => q.id === G.playId); if (sg) { song = sg.name; lesson = sg.lesson || ''; } } catch (e) { /* fine */ }
    $('sl-lesson').textContent = lesson || 'Warm-up'; $('sl-song').textContent = '♪ ' + (G.song && !isRec() ? G.song : song); $('sl-level').textContent = LV().name;
    $('sr-streak').textContent = G.streak; $('sr-mult').textContent = '×' + COMBO().toFixed(1); $('sr-acc').textContent = acc + '%'; $('sr-best').textContent = G.best;
    $('side-r').classList.toggle('hot', (G.heat || 0) > 0.6);
  }
  let lastTreeHp = -1;
  function treeUi() {
    const hp = Math.max(0, Math.round((G.tree.hp / G.tree.max) * 100)); if (hp === lastTreeHp) return; lastTreeHp = hp;
    $('tree-fill').style.width = hp + '%'; $('hud-tree').classList.toggle('low', hp < 30);
  }

  // ---- loop and input ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) { if (window.FOREST_BOT) bot(); update(dt); }
    rollScore(dt); sidesUi();
    render();
    requestAnimationFrame(frame);
  }
  // PAUSE (2026-12-08; the user: "Need a pause button and... it keeps playing even when I switch out of the browser").
  // Everything stops: the song's clock (RigMusic / ForestRec hold) and the audio itself (MM.Audio.hold suspends it,
  // and keeps the phone-audio health check from waking it under the pause screen), so the acorns, the loggers and the
  // music wait together and carry on exactly where they were. Leaving the page or the window pauses too; coming back
  // waits for Resume (a tap, which phones need to start sound again).
  let paused = false;
  const canPause = () => !!G && G.state !== 'over' && !paused && $('title').classList.contains('hidden');
  function pause(why) {
    if (!canPause()) return;
    paused = true;
    if (G && G.holds) for (const h of G.holds.slice()) endHold(h, true); // a finger lifts to pause: no penalty
    try { M.hold(true); } catch (e) { /* no music */ }
    try { window.MM.Audio.hold(true); } catch (e) { /* no audio */ }
    $('paused-p').textContent = why || 'The airdrop, the crowd and the song all wait for you.';
    $('paused').classList.remove('hidden');
  }
  function letGo() {
    try { window.MM.Audio.hold(false); } catch (e) { /* no audio */ } // first: inside the tap, so phones allow it
    try { M.hold(false); } catch (e) { /* no music */ }
    paused = false; last = performance.now();
    $('paused').classList.add('hidden');
    try { document.activeElement.blur(); } catch (e) { /* fine */ }
  }
  function resume() { if (paused) letGo(); }
  function quit() {
    if (paused) letGo();
    try { M.stop('external'); } catch (e) { /* fine */ }
    G = null; $('over').classList.add('hidden'); $('results').classList.add('hidden'); $('title').classList.remove('hidden'); sidesLayout();
    $('score').innerHTML = ''; $('streak').classList.remove('on'); $('banner').classList.add('hidden'); promptUi();
    startButtons(); songButtons(); groveButtons();
  }
  // THE SHOP (was the grove; v44, the user: upgrades are cosmetic only): seeds buy looks (forest/progress.js keeps them)
  function groveButtons() {
    for (const b of document.querySelectorAll('.btn-grove')) b.innerHTML = `Shop · ${PG.fmt(PG.seeds())} ${ACORN}`;
  }
  function openGrove(from) {
    $('grove').dataset.from = from;
    $('grove-body').innerHTML = PG.groveHtml(); PG.refundSeen();
    $(from).classList.add('hidden'); $('grove').classList.remove('hidden');
  }
  $('grove-body').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.buy && PG.buy(b.dataset.buy)) { try { window.MM.Audio.SFX.pickup(); } catch (e) { /* no audio */ } }
    if (b.dataset.wear) PG.wear(b.dataset.wear);
    $('grove-body').innerHTML = PG.groveHtml();
  };
  $('btn-grove-done').onclick = () => { $('grove').classList.add('hidden'); $($('grove').dataset.from || 'title').classList.remove('hidden'); groveButtons(); };
  for (const b of document.querySelectorAll('.btn-grove')) b.onclick = () => openGrove(b.closest('.screen').id);
  // THE TIMING CARD (v44): tap along with a plain click track, ears only (nothing on screen moves with it), and the
  // middle of your taps says how late the sound reaches you. Nudge it by hand too. Moves handOffset, above.
  const TAPS = 12; let tapsIn = null;
  const keepTiming = (sec) => {
    handOffset = clamp(Math.round(sec * 100) / 100, -0.2, 0.5); smo = null;
    syncOffset = 0; syncLog.length = 0; // what it had learned was about the old setting
    try { localStorage.setItem('forest_timing', String(Math.round(handOffset * 1000))); localStorage.removeItem('sitin_sync'); } catch (e) { /* fine */ }
    timingUi();
  };
  function timingUi(say) {
    const ms = Math.round(handOffset * 1000);
    $('tm-ms').textContent = ms ? `${ms > 0 ? '+' : '−'}${Math.abs(ms)} ms` : '0 ms';
    $('tm-dots').innerHTML = Array.from({ length: TAPS }, (_, i) => `<i class="${tapsIn && i < tapsIn.length ? 'on' : ''}"></i>`).join('');
    if (say) $('tm-say').textContent = say;
  }
  function openTiming() {
    try { window.MM.Audio.setMusicMode('external'); window.MM.Audio.unlock(); } catch (e) { /* no audio */ }
    $('title').classList.add('hidden'); $('timing').classList.remove('hidden'); tapsIn = [];
    let on = true; try { on = window.MM.Audio.isMusicEnabled(); MUSIC.start('calib'); } catch (e) { /* no audio */ }
    timingUi(on ? 'Tap the pad on every click you hear.' : 'Turn the sound on to hear the clicks.');
  }
  function closeTiming() {
    if (!tapsIn) return;
    tapsIn = null; try { MUSIC.stop('external'); } catch (e) { /* fine */ }
    $('timing').classList.add('hidden'); $('title').classList.remove('hidden');
  }
  function timingTap(ev) {
    if (!tapsIn) return; ev.preventDefault();
    const bl = MUSIC.beatLen(), t = MUSIC.now() - MUSIC.latency() - clamp((performance.now() - ev.timeStamp) / 1000, 0, 0.2);
    let d = MUSIC.phaseAt(t) * bl; if (d > 0.45) d -= bl; // up to 0.45 s late reads as late (headphones); past that, an early tap
    tapsIn.push(d); const pad = $('tm-pad'); pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
    if (tapsIn.length < TAPS) { timingUi(); return; }
    const use = tapsIn.slice(3).sort((a, b) => a - b); tapsIn = []; // the first three are for finding the beat
    if (use[use.length - 2] - use[1] > 0.16) { timingUi('Those were uneven. Try once more.'); return; }
    keepTiming(use[Math.floor(use.length / 2)]); timingUi('Set. Play a song and see how it feels.');
  }
  $('tm-pad').addEventListener('pointerdown', timingTap);
  addEventListener('keydown', (ev) => { if (!tapsIn) return; if (ev.key === 'Escape') closeTiming(); else if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat && !(ev.target.closest && ev.target.closest('button:not(#tm-pad)'))) timingTap(ev); });
  $('tm-less').onclick = () => { keepTiming(handOffset - 0.01); }; $('tm-more').onclick = () => { keepTiming(handOffset + 0.01); };
  $('tm-reset').onclick = () => { tapsIn = []; keepTiming(0); timingUi('Back to automatic.'); };
  $('tm-done').onclick = closeTiming; $('btn-timing').onclick = openTiming;
  // away from the page (phone locked, another app): pause a game in play; on any other screen (game over, results,
  // the title) still silence everything, and let it back when you return
  let awayHeld = false;
  function goneAway() { pause('Paused while you were away.'); if (!paused && !awayHeld) { awayHeld = true; try { window.MM.Audio.hold(true); } catch (e) { /* no audio */ } } }
  function cameBack() { if (awayHeld && !paused) { awayHeld = false; try { window.MM.Audio.hold(false); } catch (e) { /* no audio */ } } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) goneAway(); else cameBack(); });
  addEventListener('pageshow', cameBack); addEventListener('focus', cameBack);
  addEventListener('blur', () => pause('Paused while you were away.'));
  addEventListener('pagehide', goneAway);
  let starting = false;
  function start(ev) {
    // inside the tap, so phones allow sound ('external' first, or the old game's menu tune plays while a song downloads)
    try { window.MM.Audio.setMusicMode('external'); window.MM.Audio.unlock(); } catch (e) { /* no audio */ }
    // the user's own song: wait for it to arrive (it is a few MB), saying so on the button
    if (isRec() && !REC.ready(playId())) {
      if (starting) return;
      starting = true;
      const btn = ev && ev.target, label = btn && btn.textContent;
      if (btn) btn.textContent = 'Loading the song…';
      REC.load(playId()).then((ok) => {
        starting = false; if (btn) btn.textContent = label;
        if ($('title').classList.contains('hidden') && $('over').classList.contains('hidden')) return; // off in the shop by now
        if (!ok) { songPick = 'medley'; songButtons(); } // couldn't load it: play the medley instead, and say why
        start();
        if (!ok) setTimeout(() => banner("Your song didn't load", `${REC.why() || 'no connection?'} · playing the tunes you know`), 2400);
      });
      return;
    }
    for (const id of ['title', 'over', 'results', 'grove']) $(id).classList.add('hidden');
    try { document.activeElement.blur(); } catch (e) { /* fine */ } // so Space plays a log instead of pressing Start again
    lastTreeHp = -1; newGame();
  }
  cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* fine */ } tap(ev.clientX, ev.clientY, ev.pointerId); swipeMove(ev.pointerId, ev.clientX, ev.clientY); });
  cv.addEventListener('pointermove', (ev) => swipeMove(ev.pointerId, ev.clientX, ev.clientY));
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (ev) => release(ev.pointerId));
  // iPhone Safari scrolls the page a hair when a tap drags, which slides the toolbar and the whole view about: nothing
  // outside the cards' own scrolling may move the page (2026-12-09, "still doing it")
  document.addEventListener('touchmove', (ev) => { if (!ev.target.closest || !ev.target.closest('.screen')) ev.preventDefault(); }, { passive: false });
  // on a keyboard: A S D F G (or 1 to 5) are the logs from left to right
  // KEYS (the user asked how PC rhythm games do it, then picked this): two hands on the home row, as in osu!mania,
  // with the middle log on Space when there is one; the arrow keys too (StepMania's order: left, down, up, right; with
  // 5 logs they skip the middle one); 1 to 5 still work. Each log shows its key once a keyboard is in use.
  const KEYMAP = { 3: ['f', ' ', 'j'], 4: ['d', 'f', 'j', 'k'], 5: ['d', 'f', ' ', 'j', 'k'] };
  const ARROWS = { 3: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ArrowRight: 2 }, 4: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 }, 5: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 3, ArrowRight: 4 } };
  let keysShown = false; try { keysShown = matchMedia('(pointer: fine)').matches; } catch (e) { /* touch */ }
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P' || (paused && (ev.key === ' ' || ev.key === 'Enter'))) {
      if (paused) { ev.preventDefault(); resume(); return; }
      if (canPause()) { ev.preventDefault(); pause(); return; }
    }
    if (G && G.card && !paused && (ev.key === ' ' || ev.key === 'Enter')) { ev.preventDefault(); closeResults(); return; }
    if (paused || !G || G.state === 'over' || G.card || !$('title').classList.contains('hidden')) return;
    const map = KEYMAP[G.logs] || KEYMAP[5];
    let k = map.indexOf(ev.key.toLowerCase());
    if (k < 0) k = (ARROWS[G.logs] || ARROWS[5])[ev.key] ?? -1;
    if (k < 0) k = '12345'.indexOf(ev.key);
    if (k < 0 || k >= G.logs) return;
    ev.preventDefault(); // Space must not scroll or press a button
    keysShown = true;
    if (!ev.repeat) hitLane(k, 'k' + k);
  });
  window.addEventListener('keyup', (ev) => {
    if (!G) return;
    const map = KEYMAP[G.logs] || KEYMAP[5];
    let k = map.indexOf(ev.key.toLowerCase());
    if (k < 0) k = (ARROWS[G.logs] || ARROWS[5])[ev.key] ?? -1;
    if (k < 0) k = '12345'.indexOf(ev.key);
    if (k >= 0) release('k' + k);
  });
  startButtons(); songButtons(); groveButtons();
  $('btn-next').onclick = closeResults;
  if (isRec()) REC.preload(playId()); // download only: decoding needs the sound, which only a tap may start
  $('btn-go').onclick = start;
  $('btn-pause').onclick = () => pause();
  $('btn-resume').onclick = resume;
  $('btn-quit').onclick = (ev) => { ev.preventDefault(); quit(); };
  $('btn-again').onclick = start;
  $('btn-title').onclick = (ev) => { ev.preventDefault(); quit(); };
  addEventListener('resize', resize);
  addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); }); // the page itself never scrolls (v43)
  resize();
  requestAnimationFrame(frame);

  // a test player (?bot=1 in the link, or FOREST_BOT = true): taps each circle on its beat (a little loose), or soon
  // after it shows up with FOREST_BOT_FAST, and skips some
  const botPlan = new Map();
  function bot() {
    if (!G || G.state === 'over') return;
    if (G.card) { if (Math.random() < 0.02) closeResults(); return; }
    if (G.state === 'build') { if (G.toPlace > 0 && window.FOREST_BOT_NODRUM) G.toPlace = 0; if (G.toPlace > 0 && Math.random() < 0.05) { const u = rand(30, WU - 30), v = rand(FRONT(), ORIGIN().v - 30); tap(sx(u, v), sy(u, v)); } return; }
    const rt = RT();
    for (const n of G.notes) {
      if (!isLive(n, rt)) continue;
      // FOREST_BOT_FAST: taps each circle a moment after it shows up; otherwise waits for its beat
      if (!botPlan.has(n)) botPlan.set(n, { d: window.FOREST_BOT_FAST ? rt + rand(0.18, 0.4) - n.at : (Math.random() - 0.5) * 2 * (window.FOREST_BOT_SLOP || 0.11) + (window.FOREST_BOT_LATE || 0), skip: Math.random() > (window.FOREST_BOT_SKILL || 0.85) });
      const b = botPlan.get(n);
      if (b.skip || rt < n.at + b.d) continue;
      hitLane(n.lane, 'kb' + n.lane); // as a key: a swipe crate counts as swiped, a hold crate is held to its end
    }
    if (botPlan.size > 200) botPlan.clear();
  }
  if (/[?&]bot=1/.test(location.search)) window.FOREST_BOT = true;
  window.FOREST = { get G() { return G; }, pause, closeResults, resume, get paused() { return paused; }, spawn: (type, u) => spawn({ type, u }), start, update, render, tap, hitLane, sx, sy, get S() { return S; }, LT_ROSTER, ltSay, RT, VT, swipeMove, release };
})();
