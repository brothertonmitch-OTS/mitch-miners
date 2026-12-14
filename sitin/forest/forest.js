// Butter Bars (Tree's Company until 2026-12-14) (2026-12-04, an OTS teaching game since 2026-12-09). Crates drop down the lanes in time with a lesson's
// song; tap a pad as its crate lands. Every hit is the next step of the LT's dance (forest/lt.js), and misses wear down
// the LT's composure until they walk off. The lesson songs play through forest/record.js; rig/music.js (the main
// game's player) only clicks for the Timing card. (The warm-up, tunes you know, went in v49.) Words in older notes: a log is a pad, an acorn is a crate, the tree is the LT.
// (Until v46 lesson obstacles came at the LT and the crates built defences. The user, 2026-12-13: scrap that, the LT is
// the show. It's in git at 5039dd8.)
//
// World coordinates: u runs across the map (0..WU), v runs down it, from where the crates start (0) to the pads (WV).
(function () {
  'use strict';
  const ACORN = '<svg class="acorn" viewBox="0 0 16 18" aria-hidden="true"><path d="M3 8 C3 14 6 17 8 17 C10 17 13 14 13 8 Z" fill="#C98A4B" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M1.8 8.2 C2 4.5 5 3.2 8 3.2 C11 3.2 14 4.5 14.2 8.2 Z" fill="#7A5230" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 3.2 C8 2 8.6 1.2 9.6 0.9" fill="none" stroke="#23264D" stroke-width="1.4" stroke-linecap="round"/></svg>'; // the seed, inked (2026-12-10; was the chestnut emoji)
  const INK = '#23264D', PAPER = '#FBFAF4', GREEN = '#3F7A3A', LEAF = '#7DAE5A', LEAF2 = '#5E9246', GOLD = '#FFC24A', RED = '#D9483B', VEST = '#F08A24';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const $ = (id) => document.getElementById(id);

  // ---- rhythm: the main game's clock (what the player hears now) ----
  // M is the recording player (forest/record.js: the lesson songs). MUSIC, the main game's, is the Timing card's click.
  const MUSIC = window.RigMusic, REC = window.ForestRec;
  const LT = window.ForestLT; // the LT: who they are, how they dance (forest/lt.js)
  const PG = window.ForestProgress; // ranks, records, seeds and the looks they buy (forest/progress.js)
  const M = REC;
  let syncOffset = 0;
  try { syncOffset = clamp((+localStorage.getItem('sitin_sync') || 0) / 1000, -0.5, 0.5); } catch (e) { /* none */ }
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
  // PAUSED (v45): the song clock and the clock the scenery runs on (the plane, the star-drop show, banners) both stand
  // still. Before, the crates crept on a little under the pause card and the plane flew on.
  let paused = false, pausedAt = 0, pausedFor = 0;
  const clock = () => (paused ? pausedAt : performance.now()) - pausedFor; // ms, less any time spent paused
  function songClock() {
    if (paused && smo) return smo.last;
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

  const YARD = 52; // where the crates start falling, under the top bar

  // ---- screen ----
  const cv = $('c'); const cx = cv.getContext('2d');
  let W = 0, H = 0, seenH = 0, dpr = 1, S = 1, WU = 360, WV = 640, offA = 0, offL = 0; // seenH: the part above Safari's toolbar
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
    seenH = small || H; if (small) H = Math.max(H, big);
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
    WU = 360; S = W / WU; WV = clamp(layH / S, 560, 820); S = Math.min(W / WU, layH / WV);
    offA = (W - WU * S) / 2; offL = (layH - WV * S) / 2;
    makePaper(); stale = true;
    if (typeof sidesLayout === 'function' && G) sidesLayout();
  }
  const sx = (u) => offA + u * S; // (called with (u, v), like sy)
  const sy = (u, v) => offL + v * S;

  // the paper (drawn once per resize)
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
  }

  // ---- state ----
  let G = null;
  const FEET = () => ({ u: WU / 2, v: WV - 122 }); // where the LT stands, above the row of pads
  // (the night picker is gone: one long level per song, just Beginner or Expert; the user, 2026-12-09)
  // THE SONG (2026-12-08): one of the user's own recordings (forest/songs), picked on the title and game-over cards.
  let songPick = 'teambuilding';
  try { songPick = localStorage.getItem('forest_song') || 'teambuilding'; } catch (e) { songPick = 'teambuilding'; }
  const ownSongs = () => { try { return REC ? REC.songs() : []; } catch (e) { return []; } };
  // SEVERAL SONGS PER LESSON (2026-12-09; the user: "multiple songs for each choice so the user never knows what they
  // will get"). A song file names its lesson with group (its first song's id; a lesson's first song has none). You
  // pick the LESSON (songPick is the group); each game plays one of its songs at random, never the one it played
  // last time. Records, ranks and the backdrop go by the lesson.
  const groupOf = (q) => q.group || q.id;
  const lessons = () => { const out = []; for (const q of ownSongs()) if (!out.some((l) => l.id === groupOf(q))) out.push({ id: groupOf(q), name: q.lesson || q.name }); return out; };
  if (!lessons().some((q) => q.id === songPick)) songPick = lessons()[0].id; // a song that's gone (or the old warm-up)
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
  // (Surprise me first), each with its solo tag and best rank. The game-over card uses it too.
  const SOLO_TAG = { guitar: 'guitar solo', bass: 'bass solo', sax: 'sax solo', banjo: 'banjo duel', rap: 'rap solo' };
  function songButtons() {
    const all = ownSongs(), pickNow = songChoice(songPick);
    const list = lessons().map((l) => ({ ...l, songs: all.filter((q) => groupOf(q) === l.id) }));
    const songRow = (q) => `<button data-song="${q.id}" class="srow${q.id === pickNow ? ' on' : ''}"><span class="nm">${q.name}</span>` +
      `<span class="tags">${q.solo ? `<i class="stamp">${SOLO_TAG[q.solo.parts[0][2]] || 'solo'}</i>` : ''}${songBadge(q.id)}</span></button>`;
    const html = '<span class="lbl">Pick a lesson</span><div class="lessons">' + list.map((l) => {
      const on = l.id === songPick, n = l.songs.length;
      let body = '';
      if (on && n > 1) body = `<div class="picks"><button data-song="random" class="srow dice${pickNow === 'random' ? ' on' : ''}"><span class="nm">Surprise me</span><span class="tags"><small>any of the ${n}</small></span></button>` + l.songs.map(songRow).join('') + '</div>';
      if (on) body += PG.recordsHtml(songPick);
      return `<div class="lesson${on ? ' on' : ''}"><button data-id="${l.id}" class="lrow${on ? ' on' : ''}"><span class="nm">${l.name}</span>` +
        `<small>${n === 1 ? '1 song' : n + ' songs'}</small></button>${body}</div>`;
    }).join('') + '</div>';
    for (const row of document.querySelectorAll('.songs')) {
      row.innerHTML = html;
      row.onclick = (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        const sid = b.dataset.song;
        if (sid) { try { localStorage.setItem('forest_songpick_' + songPick, sid); } catch (e) { /* fine */ } delete chosen[songPick]; REC.preload(playId()); songButtons(); return; }
        const id = b.dataset.id; if (!id) return;
        songPick = id; try { localStorage.setItem('forest_song', id); } catch (e) { /* fine */ }
        REC.preload(playId()); // start downloading its song now, so Start waits less
        songButtons();
        const open = row.querySelector('.lesson.on'); if (open && open.scrollIntoView) open.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
    }
  }
  function newGame() {
    try { MUSIC.stop('external'); } catch (e) { /* fine */ } // the Timing card's clicks
    try { REC.stop('external'); } catch (e) { /* fine */ } // from the top
    smo = null;
    G = {
      state: 'play', t: 0, hp: 100, lt: { who: (titleLT = G ? pickLT() : titleLT), say: '', sayT: 0, next: rand(10, 16), hurtSaid: false },
      fx: [], words: [], lastPh: null, beatN: 0, notes: [], chartStep: null, streak: 0, best: 0,
      lvHit: 0, lvMiss: 0, logs: LEVELS[pickedLevel()].logs, kick: [], holds: [],
      score: 0, seeds: 0, ranks: [], lv: newStats(), pick: songPick, card: false, playId: playId()
    };
    played(songPick, G.playId);
    LT.reset(G.lt.who, G.playId); rollScene();
    rolled = 0; shownScore = -1; sideKey = ''; sidesLayout();
    G.lyrics = lyricsFor(G.playId); G.lyrLit = [];
    { const sr = PG.songRec(G.playId); G.best0 = (sr && sr.score) || 0; G.bestSaid = false; G.stamp = null; G.intro = null; }
    G.bl = medianBeat(G.playId);
    G.soloParts = soloFor(G.playId); G.soloOn = null; G.soloT = 0;
    G.gold = goldPlan(); G.shout = null;
    scoreUi();
    startSong();
  }
  // one song's crates, for its rank: perfect, good, quick, missed, and its longest streak
  const newStats = () => ({ p: 0, g: 0, q: 0, m: 0, best: 0, drop: 0 }); // (drop: holds let go early; no Full Combo with one, v49)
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
  function startSong() {
    try { M.start('forest', { id: G.playId }); } catch (e) { /* no music */ }
    if (G.zero == null) G.zero = RT();
    G.notes = []; G.holds = []; G.holdEnd = 0; G.chartStep = null; G.lastPh = null; G.lvHit = 0; G.lvMiss = 0; G.lv = newStats(); G.level = pickedLevel();
    startIntro();
  }
  // ---- the chart: the song's own tune, as acorns falling onto the logs (they were circles on the map) ----
  // Every note of the tune is a circle that lands on that note's place in the song, so tapping them plays the melody in
  // its real rhythm (the user: "it does not feel like tapping plays the actual song"; it used to play the next note of
  // the tune on every beat, whatever its rhythm). Notes too close together for a finger ride along with the circle
  // before them. NO PAUSES (the user: "it is the best when the user has no pauses between taps"): wherever the tune
  // leaves a gap, circles keep coming on a steady pulse (every half beat, or every beat once half a beat is quicker
  // than 0.3 s) and play the band's chord on the beat or a chord note between beats. Day and night alike, and the
  // count-in bar before the tune too.
  //
  // LEVELS. Every level plays the whole tune; what changes is how many of its notes get their own crate. The rest ride
  // along with the crate before them, so a Beginner still hears every note of the song.
  //   grid: crates only on these 16ths (4 = beats, 1 = any)   gap: the closest two crates get (s)
  //   miss, hit: the LT's composure (of 100) lost on a missed crate and won back on a hit
  //   dbl: every this many 16ths, a tune crate on the beat comes with a second one on a far pad; 0 = never
  //   fill: where the tune rests, crates keep coming this often, in 16ths
  //   pick: a GALLOP: every this many 16ths, the 16th just before a beat gets a quick pickup crate where the tune rests
  // (Keyed 0 and 4 because saved records are: Easy, Medium and Hard sat between them until 2026-12-09.)
  const LEVELS = {
    0: { name: 'Beginner', grid: 4, gap: 0.3, dbl: 0, fill: 4, pick: 0, logs: 3, miss: 1, hit: 1 },
    4: { name: 'Expert', grid: 1, gap: 0.2, dbl: 16, fill: 2, pick: 4, logs: 5, miss: 3.4, hit: 0.6 }
  };
  // JUST BEGINNER AND EXPERT (2026-12-09; the user: "just beginner and expert levels. expert should be difficult").
  // The level no longer climbs with the days: you pick one on the title card and it holds for the whole game.
  // Expert: every crate the gap allows (eighths at the lesson songs' tempos), a two-pad chord every bar, all 5 pads.
  // EXPERT GAP 0.2 s (2026-12-09; the user: the new What is War? song "is too fast for tapping"). Three Truths is
  // 100 bpm, the only lesson song slow enough that 16ths (0.15 s) passed the 0.15 gap, so it alone threw double-taps.
  // 0.2 keeps every eighth on all the lesson songs (0.236 s and up) and drops the 16ths.
  // ONLY YOUR TAPPING DECIDES IT (v47; before, luck with the obstacles could): the LT's composure falls on a miss and
  // comes back on a hit, so you lose only by missing more than about 3 in 20 on Expert, or half on Beginner, for a good
  // while. Nothing bought changes it. Measured over all the lesson songs by simulated players: NOTES.md, v47.
  const LEVEL_PICKS = [{ id: 'beginner', i: 0 }, { id: 'expert', i: 4 }];
  let levelPick = 'beginner';
  try { levelPick = localStorage.getItem('forest_level') === 'expert' ? 'expert' : 'beginner'; } catch (e) { /* none */ }
  const pickedLevel = () => (LEVEL_PICKS.find((q) => q.id === levelPick) || LEVEL_PICKS[0]).i;
  // NO TWO CRATES UNDER 0.15 s (2026-12-08; the user: "not just too hard, they are impossible"): see gap above.
  const LV = () => LEVELS[G.level || 0];
  // (less a millisecond: a gallop's 16th could miss it by a rounding hair and drop the tune note after it)
  const MIN_GAP = () => Math.max(LV().gap, SBL() * 0.25) - 0.001;
  // the filler pulse, in 16ths: never finer than the level's grid, and a beat once half a beat is closer than its gap
  // STEADY (v49): both go by the song's usual beat, not the one being played. At 150 bpm half a beat is right on the gap, so
  // a beat 2 ms short used to drop its crate and flip the pulse back and forth.
  const PULSE = () => Math.max(LV().grid, LV().fill || 2, SBL() * 0.5 >= LV().gap - 0.001 ? 2 : 4);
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
  // landed all over the map, so eyes jumped and fingers covered the next one.
  //  - A row of pads lies along the bottom, under the LT, low notes left to high notes right, like a xylophone: the
  //    melody walks up and down them. Each pad is a lane, its whole strip of the screen counts as a tap on it.
  //  - Crates fall down each lane and land on the pad on their note. Tap that lane as one lands.
  //  - Beginner has 3 pads, Expert 5.
  const LOG_TOP = () => WV - 56, LOG_BOT = () => WV - 8, LOG_V = () => WV - 32; // the logs; acorns land on LOG_V
  const LANE_W = () => WU / G.logs;
  const laneU = (k) => (k + 0.5) * LANE_W();
  const laneAt = (u) => clamp(Math.floor(u / LANE_W()), 0, G.logs - 1);
  const TOP_V = () => YARD; // where crates start falling
  // seconds from the top to its log: long enough to read what's coming (was 3 beats, 1.2-1.9 s: the user found the
  // incoming notes hard to see; a longer fall spreads them out, so the gaps between them show the rhythm)
  const FALL = () => clamp(SBL() * 4, 1.6, 2.2);
  function fillChart(rt) {
    const bl = BL();
    if (G.chartStep == null) { G.chartStep = Math.max(0, Math.ceil(M.stepAt(rt + FALL()))); G.lastAt = -9; G.lastS = -99; G.lastNote = null; G.range = M.tuneRange(); }
    while (M.stepTime(G.chartStep) < rt + FALL() + bl * 2) {
      const s = G.chartStep++, at = M.stepTime(s), gap = at - G.lastAt < 0.14 ? 0 : (s - G.lastS) * SBL() / 4, onGrid = s % LV().grid === 0;
      if (at < (G.holdEnd || 0) - 0.01) continue; // a hold crate's tail: nothing else lands while it's held
      if (M.melody(s)) {
        if (onGrid && gap >= MIN_GAP()) { const n = addNote(s, at, 'tune', gap); if (LV().dbl && s % LV().dbl === 0 && !n.hold) addDouble(n); }
        else if (G.lastNote) G.lastNote.carry.push(s);
      } else if (s % PULSE() === 0 && gap >= PULSE() * SBL() / 4 * 0.99 && (LV().grid > 1 || !M.melody(s + 1))) {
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
    const n = { s, at, kind, l: m ? m.l : null, arp, carry: [], half: gap < SBL() * 0.75, done: false, shown: false };
    n.lane = laneOf(n); n.u = laneU(n.lane); n.v = LOG_V();
    // HOLD CRATES (2026-12-09, the user picked hold and swipe notes): a sung note that lasts 2 beats or more comes with
    // a tail up its lane; keep your finger down until the tail's end reaches the pad. It ends a 16th before the next
    // syllable, so there is time to lift.
    if (m && m.hold && kind === 'tune') { n.hold = true; n.endAt = M.stepTime(s + 2 * (m.hold + 1) - 1); G.holdEnd = n.endAt; }
    const gd = G.gold; if (gd && gd.left > 0 && !gd.failed && kind === 'tune' && !n.hold && at - songZero() >= gd.at && gap >= SBL() * 0.45) { n.gold = true; gd.left--; }
    G.notes.push(n); G.lastAt = at; G.lastS = s; G.lastNote = n;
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
  const clockShift = (sh) => { if (!G) return; if (G.zero != null) G.zero += sh; G.notes.forEach((n) => { n.at += sh; if (n.endAt) n.endAt += sh; }); G.holds.forEach((h) => { h.endAt += sh; }); if (G.lastAt != null) G.lastAt += sh; if (G.holdEnd) G.holdEnd += sh; };
  REC.onClockShift = clockShift;

  // the results' numbers as a row of four little boxes (2026-12-10; one long wrapped line before)
  function statsHtml(lv, acc) {
    const cell = (n, l, c) => `<span class="st${c ? ' ' + c : ''}"><b>${n}</b>${l}</span>`;
    return `<span class="res-lv">${LV().name} · ${Math.round(acc * 100)}% accuracy${lv.drop ? ` · ${lv.drop} hold${lv.drop > 1 ? 's' : ''} let go` : ''}</span><span class="stats">` +
      cell(lv.p, 'perfect', 'p') + cell(lv.g + lv.q, 'good') + cell(lv.m, 'missed', lv.m ? 'm' : '') + cell(lv.best, 'in a row', 'r') + '</span>';
  }
  // THE SONG IS OVER when it reaches its end (it no longer loops)
  const songOver = () => { try { return M.stepAt(RT()) >= M.songSteps() - 1; } catch (e) { return false; } };
  function finishSong() {
    G.state = 'over'; G.won = true;
    try { M.stop('external'); } catch (e) { /* no music */ }
    G.notes = []; LT.end('won'); ltSay('We did it! I mean, I did it. You helped.');
    const r = PG.finishPlay(G.pick, G.level || 0, G.lv);
    G.ranks.push(r.letter); G.seeds += r.seeds;
    const badge = r.ap ? 'ALL PERFECT' : r.fc ? 'FULL COMBO' : '';
    let name = ''; try { const sg = (window.FOREST_SONGS || []).find((q) => q.id === (G.playId || G.pick)); if (sg) name = sg.name; } catch (e) { /* fine */ }
    $('res-h').innerHTML = `Song done!<small>${name}</small>`;
    const sr = PG.songDone(G.playId || G.pick, pickedLevel(), r.letter, Math.round(G.score), r.fc, r.ap);
    G.stamp = { t0: clock(), txt: r.ap ? 'ALL PERFECT' : r.fc ? 'FULL COMBO' : 'SONG CLEAR', gold: r.fc, sub: sr.newBest && G.best0 ? 'new best score' : '' };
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
      PG.songScore(run.playId || run.pick, Math.round(run.score)); // the check's points count too (v45)
      if (line) $('res-news').innerHTML = line + '<br>' + $('res-news').innerHTML;
      G.card = true; $('results').classList.remove('hidden'); countUp($('res-score'), G.score);
    }), 1600);
  }
  // THE LESSON CHECK (2026-12-10, forest/lessoncheck.js): after a lesson song, won or lost, three random questions on
  // the lesson; each right answer is +1000 points and a seed. done(line) gets a line for the results card.
  function lessonCheck(run, done) {
    const CK = window.ForestCheck;
    if (!CK || !run.pick || !CK.has(run.pick) || run.checked) { done(''); return; }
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
    G.card = false; $('results').classList.add('hidden'); showEnd('Song complete!');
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
  // pid: the finger (pointer id, or 'k'+key) that pressed, so a hold crate knows which lift lets it go
  const tap = (x, y, pid) => hitLane(laneAt((x - offA) / S), pid == null ? 'p' : pid);
  function hitLane(lane, pid) {
    if (!G || G.state === 'over' || G.card || lane < 0 || lane >= G.logs) return;
    const rt = RT();
    G.kick[lane] = 1;
    // the crate coming down this pad's lane (the one due soonest if two are up)
    let n = null;
    for (const q of G.notes) if (q.lane === lane && isLive(q, rt) && (!n || q.at < n.at)) n = q;
    if (!n) { try { M.tick('tap'); } catch (e) { /* fine */ } return; } // a dull knock: nothing due
    strike(n, lane, rt, pid);
  }
  function strike(n, lane, rt, pid) {
    n.done = true; n.hit = true;
    if (n.hold) G.holds.push({ n, lane, pid, endAt: n.endAt, t0: rt });
    // any time the crate is lit counts (the user: "click them immediately when they appear to reward speed"); on the beat
    // is PERFECT
    const off = rt - n.at;
    const perfect = Math.abs(off) <= PERFECT, onBeat = Math.abs(off) <= GOOD;
    if (onBeat) learnTiming(off);
    if (n.gold) { if (perfect) goldHit(n); else goldFail(n); }
    G.streak++; G.best = Math.max(G.best, G.streak); G.lvHit++; G.hp = Math.min(100, G.hp + LV().hit);
    LT.hit(Math.sign(lane - (G.logs - 1) / 2), G.streak, G.beatN); // the next step of the dance
    if (STREAK_MARKS.includes(G.streak) || (G.streak > 100 && G.streak % 50 === 0)) streakMark();
    G.lv[perfect ? 'p' : onBeat ? 'g' : 'q']++; G.lv.best = Math.max(G.lv.best, G.streak);
    // SCORE: 300 on the beat, 200 near it, 100 for a quick tap, times the streak's power (up to 3x)
    G.score += (perfect ? 300 : onBeat ? 200 : 100) * COMBO();
    scoreUi();
    // its note of the tune (or the band's chord), on its place in the song, and the quick notes that ride along with it
    let sounded = false;
    try {
      sounded = n.kind === 'tune' ? M.note(n.s, perfect, true) : M.stab(n.s, perfect, n.arp);
      // the quick notes riding along, each on its own time. With late headphones (handOffset) that time may already be
      // past on the audio clock by the time you tap, so those wait by the wall clock and keep their spacing.
      const run = G, soon = M.now() - 0.03;
      for (const s of n.carry) {
        const at = M.stepTime(s), wait = at - rt;
        if (at > soon) M.note(s, perfect, false);
        else if (handOffset > 0 && wait > 0) setTimeout(() => { if (G === run && !paused) try { M.note(s, perfect, false); } catch (e) { /* no music */ } }, wait * 1000);
      }
    } catch (e) { /* no music */ }
    if (!sounded) { try { window.MM.Audio.SFX[perfect ? 'pickup' : 'click'](); } catch (e) { /* no audio */ } }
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
    word(n, perfect ? 'PERFECT' : onBeat ? 'GOOD' : 'QUICK', perfect ? GOLD : GREEN, true);
  }
  // ---- STAR DROPS (2026-12-10, v40; the user: "hitting special notes makes the character say something silly and
  // flashes a neat animation ... just once a song the notes come and the user has to hit them perfectly"): once a song,
  // four star crates (red canopy, a star on the crate) in a row. All four PERFECT and the LT bellows their catchphrase
  // while their job's own show fills the field (Finance: it rains money), and gets a quarter of their composure back. One
  // that's late or missed, and it's gone for this song: no decisions, just play them clean.
  function goldPlan() {
    let at = 26, len = 0;
    const sg = (window.FOREST_SONGS || []).find((q) => q.id === G.playId);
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
    G.shout = { t0: clock(), id: who.id, txt: who.shout };
    if (G.lt) G.lt.sayT = 0;
    G.score += 3000 * COMBO(); scoreUi();
    G.hp = Math.min(100, G.hp + 25);
    G.kick = G.kick.map(() => 1.6); buzz();
  }
  // a miss or a let-go: the streak ends; a big one drops off the middle of the field
  function breakStreak() {
    if (!G.streak) return;
    if (G.streak >= 10) G.comboBreak = { n: G.streak, t: 0 };
    G.streak = 0; scoreUi();
  }
  // THE STAGE REACTS (2026-12-10; the user picked it): a streak warms the whole stage (a gold glow rising from the
  // pads, sparks, the LT dancing on the beat), each milestone gets a big call-out, and a miss greys it out for a moment
  // and makes the LT wobble. Looks only: no rule changes.
  const STREAK_MARKS = [10, 25, 50, 75, 100];
  const MARK_LINES = ['Is this what teamwork feels like?', 'Write this down for my OPB.', 'I am choosing to believe this was my plan.', 'Somebody tell my flight commander.', 'Okay. Okay okay okay.', 'I have never been this hydrated.'];
  function streakMark() {
    const o = FEET(), big = G.streak >= 50;
    G.mark = { n: G.streak, t: 0 };
    G.fx.push({ kind: 'ring', u: o.u, v: o.v - 90, t: 0, life: 0.7, r: big ? 90 : 60, col: GOLD });
    for (let k = 0; k < G.logs; k++) G.kick[k] = Math.max(G.kick[k] || 0, 1.2);
    if (big || Math.random() < 0.4) G.sayNext = MARK_LINES[Math.floor(Math.random() * MARK_LINES.length)]; // once the call-out has gone (v49)
  }
  // a finger lifted: a hold crate let go before its end loses its tail (the singer drops out, the streak breaks)
  function release(pid) {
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
      G.lv.drop++; LT.miss(); breakStreak();
    }
    G.holds = G.holds.filter((q) => q !== h);
  }
  // COMBO: a streak makes every hit score more, up to 3x at 100 in a row
  const COMBO = () => 1 + Math.min(G.streak, 100) / 50;
  // ---- update ----
  function update(dt) {
    G.t += dt;
    // beats
    const rt = RT(); let ph; try { ph = M.phaseAt(rt); } catch (e) { ph = 0; }
    if (G.lastPh != null && ph < G.lastPh - 0.5 && G.state !== 'over') { G.beatN++; G.beatPulse = 1; }
    G.lastPh = ph; G.beatPulse = Math.max(0, (G.beatPulse || 0) - dt * 5);
    const hot = G.state === 'over' ? 0 : clamp(G.streak / 40, 0, 1);
    G.heat = (G.heat || 0) + (hot - (G.heat || 0)) * Math.min(1, dt * (hot > (G.heat || 0) ? 1.5 : 6));
    G.chill = Math.max(0, (G.chill || 0) - dt * 2.2);
    if (G.mark && (G.mark.t += dt) > 1.6) { G.mark = null; if (G.sayNext && G.state === 'play') ltSay(G.sayNext); G.sayNext = ''; }
    G.comboPop = Math.max(0, (G.comboPop || 0) - dt * 7);
    if (G.comboBreak && (G.comboBreak.t += dt) > 0.8) G.comboBreak = null;
    sparkStep(dt); soloStep(dt); LT.step(dt, G.holds.length > 0, G.beatN);
    if (G.state === 'over') return;
    // the chart: keep it filled ahead, and notes that went by untapped are misses
    fillChart(rt);
    for (const n of G.notes) if (!n.done && rt > n.at + GOOD) {
      n.done = true;
      if (n.shown) {
        n.missed = true; G.lvMiss++; G.lv.m++; G.hp = Math.max(0, G.hp - LV().miss); LT.miss(); G.chill = G.streak >= 5 ? 1 : 0.45; // a broken streak greys more
        G.fx.push({ kind: 'ring', u: n.u, v: LOG_V(), t: 0, life: 0.3, r: 12, col: RED });
        try { if (M.missed) M.missed(n.s); } catch (e) { /* fine */ } // a song with a vocal stem: the singer drops out
        breakStreak();
        if (n.gold) goldFail(n);
      }
    }
    for (const h of G.holds.slice()) { if (rt >= h.endAt) endHold(h, true); else G.kick[h.lane] = Math.max(G.kick[h.lane] || 0, 0.8); }
    for (let k = 0; k < G.logs; k++) G.kick[k] = Math.max(0, (G.kick[k] || 0) - dt * 7);
    if (songOver()) { finishSong(); return; }
    G.fx = G.fx.filter((f) => (f.t += dt) < f.life);
    G.words = G.words.filter((w) => (w.t += dt) < 0.7);
    ltStep(dt); muffleStep();
    if (G.hp <= 0) gameOver();
    hpUi();
  }
  function gameOver() {
    G.state = 'over'; G.hp = 0; G.notes = []; G.holds = []; LT.end('off');
    // the song fades out with your LT (the user: "the song keeps playing if i lose and lock my phone")
    try { M.stop('external'); } catch (e) { /* no music */ }
    const run = G;
    G.stamp = { t0: clock(), txt: 'LT WALKED OFF', gold: false, sub: G.best0 && G.score > G.best0 ? 'new best score' : '' };
    setTimeout(() => lessonCheck(run, () => {
      if (G !== run) return;
      PG.songScore(run.playId || run.pick, Math.round(run.score)); // it said "new best score", so keep it (v45; a lost run's wasn't)
      showEnd('Your LT walked off');
    }), 2000);
  }
  function showEnd(head) {
    const run = G, rec = PG.finishRun(run.pick, Math.round(run.score), run.best);
    {
      $('over-h').textContent = rec.score && run.score > 0 ? 'New best score!' : head;
      // (2026-12-10, for the demo: just what matters, no leftovers from the forest days: drummers, nights, plants)
      $('over-p').innerHTML = `<span class="end-score">${PG.fmt(run.score)} points</span>` +
        `<span class="end-line">Best streak <b>${run.best}</b>${rec.streak && run.best ? ' · a record!' : ''}${run.ranks.length ? ` · rank <b>${run.ranks[run.ranks.length - 1]}</b>` : ''}</span>` +
        (run.check && run.check.of ? `<span class="end-line">Lesson check <b>${run.check.right}/${run.check.of}</b></span>` : '') +
        (run.seeds ? `<span class="end-line">+${run.seeds} ${ACORN} seeds</span>` : '') +
        PG.newlyEarned().map((n) => `<span class="end-line end-new">New backdrop: <b>${n}</b>, in the Shop</span>`).join('');
      songButtons(); groveButtons();
      try { REC.preload(playId()); } catch (e) { /* fine */ } // the next game's song
      $('over').classList.remove('hidden');
    }
  }

  // ---- drawing ----
  function render() {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.drawImage(paper, 0, 0, W, H);
    drawScene();
    if (!G) { if (!tv.clientWidth) drawLT(0); return; } // (on a laptop they're on the title card, titleStage)
    const bp = G.beatPulse || 0;
    drawLanes();
    drawHeat(bp);
    drawLT(bp);
    drawLogs(bp);
    drawHealth(bp);
    drawSpot();
    if (!G.shout) { drawCombo(); drawMark(); } // the shout takes their place
    drawSay();
    if (!G.soloOn || G.soloOn[2] === 'rap') drawLyrics();
    drawPlane(); // under the crates, which matter more
    drawCrates(); // over everything, so they always show
    drawFx();
    drawDanger(bp);
    if (G.chill > 0.01) { cx.fillStyle = `rgba(150,150,158,${0.13 * G.chill})`; cx.fillRect(0, 0, W, H); }
    drawIntro();
    drawShout();
    drawStamp();
  }
  function starPath(x, y, ro, ri, pts = 5) {
    cx.beginPath(); for (let i = 0; i < pts * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / pts, r = i % 2 ? ri : ro; cx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } cx.closePath();
  }
  // THE SHOW (star drops): each job's own 3.2 s of chaos over the field, then the catchphrase in a jagged shout bubble
  function drawShout() {
    const sh = G.shout; if (!sh) return; const t = (clock() - sh.t0) / 1000; if (t > 3.4) { G.shout = null; return; }
    const fade = t > 2.9 ? 1 - (t - 2.9) / 0.5 : 1;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const o = FEET(), lx = sx(o.u, o.v), ly = sy(o.u, o.v) - 90 * S; // the LT's middle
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
    const bx = sx(WU / 2, 0), by = clamp(ly - (PG.look('hat') !== 'none' ? 118 : 104) * S - bh * 1.15, bh + 50, H - bh - 40); // its foot just over the LT's head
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
    if (!G.soloParts || G.state !== 'play') { G.soloOn = null; return; }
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
    const L = G.lyrics; if (!L || G.state === 'over') return;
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
    $('hud-level').textContent = LV().name;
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
    const st = G.stamp; if (!st) return; const t = (clock() - st.t0) / 1000; if (t > 2.4) return;
    const fw = sx(WU, 0) - sx(0, 0), x = sx(WU / 2, 0), y = sy(0, YARD + (LOG_TOP() - YARD) * 0.26); // over the LT's head
    const sc = t < 0.13 ? 2.4 - 1.4 * (t / 0.13) : 1 + 0.03 * Math.max(0, 1 - (t - 0.13) * 6), a = t > 2 ? 1 - (t - 2) / 0.4 : clamp(t / 0.06, 0, 1);
    const col = st.gold ? '#2E7D5B' : '#C0392B', fs = Math.round(Math.min(fw * 0.12, fw * 1.28 / st.txt.length, 44)); // long ones smaller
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
  // where the streak number and its call-outs go: a third of the way down, but always clear of the LT's hat (v49: on
  // short screens the two touched), and above the speech bubble if one is up
  const HEAD = () => (PG.look('hat') !== 'none' ? 212 : G.lt.who.head ? 200 : 190); // over the LT's head, hat and all
  const COMBO_V = () => Math.min(YARD + (LOG_TOP() - YARD) * 0.36, FEET().v - HEAD() - 42);
  let sayTop = 0; // the top of the bubble on screen, px (drawBubble)
  function drawCombo() {
    if (G.state === 'over') return;
    const x = sx(WU / 2, 0), y = sy(0, COMBO_V()), h = G.heat || 0;
    cx.save(); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    if (G.streak >= 5 && !G.mark && !(WV < 650 && G.lt.sayT > 0)) { // (on a short screen the speech bubble needs its place)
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
  // a streak milestone: "25 IN A ROW!" stamps in where the number was and fades
  function drawMark() {
    const m = G.mark; if (!m) return;
    const x = sx(WU / 2, 0), y = Math.min(sy(0, COMBO_V()), G.lt.sayT > 0 ? sayTop - 24 * S : 1e9);
    const pop = m.t < 0.18 ? 1.6 - (m.t / 0.18) * 0.6 : 1, a = m.t > 1.2 ? 1 - (m.t - 1.2) / 0.4 : 1;
    const fs = Math.round(Math.max(22, 20 * S) * pop);
    cx.save(); cx.globalAlpha = clamp(a, 0, 1); cx.translate(x, y); cx.rotate(-0.06);
    cx.font = `800 ${fs}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.lineJoin = 'round'; cx.lineWidth = 6; cx.strokeStyle = INK; cx.strokeText(`${m.n} IN A ROW!`, 0, 0);
    cx.fillStyle = m.n >= 50 ? GOLD : '#fff'; cx.fillText(`${m.n} IN A ROW!`, 0, 0);
    cx.restore();
  }
  // ---- the LT ----
  // things any LT says when it gets rough (composure under a third), whatever the job
  const LT_HURT = ['I would like to file a complaint.', 'This was not in the OPORD.', 'Should I call someone? Who do I call?', 'Totally fine. Thriving, actually.', 'Is now a good time to mention I have leave?'];
  // EVERYONE GETS A TURN (v49; the user: "I always get either finance or intel"): the jobs come out of a shuffled bag, kept
  // on this device, so all of them show up before any comes back. (Going back to the title also used to keep the same one.)
  function pickLT() {
    let bag = [], last = ''; try { const k = JSON.parse(localStorage.getItem('forest_lts') || '{}'); bag = Array.isArray(k.bag) ? k.bag : []; last = k.last || ''; } catch (e) { /* a fresh bag */ }
    bag = bag.filter((id) => LT.ROSTER.some((q) => q.id === id));
    if (!bag.length) {
      bag = LT.ROSTER.map((q) => q.id); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag[bag.length - 1] === last) bag.unshift(bag.pop()); // never the same one twice running
    }
    const id = bag.pop(); try { localStorage.setItem('forest_lts', JSON.stringify({ bag, last: id })); } catch (e) { /* this visit only */ }
    return LT.ROSTER.find((q) => q.id === id);
  }
  let titleLT = pickLT(); LT.reset(titleLT);
  function ltSay(line) { if (!G || !G.lt) return; G.lt.say = line || G.lt.who.lines[Math.floor(Math.random() * G.lt.who.lines.length)]; G.lt.sayT = 4.2; }
  function ltStep(dt) { // a line every 18-30 s in play; a hurt line once when it drops under a third
    const L = G.lt; if (!L) return;
    L.sayT = Math.max(0, (L.sayT || 0) - dt);
    if (G.state === 'play') { L.next -= dt; if (L.next <= 0) { ltSay(); L.next = rand(18, 30); } }
    if (!L.hurtSaid && G.hp < 100 / 3) { L.hurtSaid = true; ltSay(LT_HURT[Math.floor(Math.random() * LT_HURT.length)]); }
  }
  // (v44) the hat the player bought. On top of a job's own hat (the beret, the hard hat) it just sits higher.
  const hatPaths = {};
  function drawHat(k, job, on) {
    const hat = PG.look('hat'); if (hat === 'none') return; const cx = on || cv.getContext('2d');
    cx.save(); cx.translate(0, (job === 'ce' ? -14 : job === 'sf' ? -12 : -7.8) * k); cx.scale(k * 1.11, k * 1.11); cx.lineWidth = 1.3; cx.strokeStyle = INK;
    const shape = (fill, d) => { const q = hatPaths[d] || (hatPaths[d] = new Path2D(d)); cx.fillStyle = fill; cx.fill(q); cx.stroke(q); };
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
  const LT_K = 1.995; // how big: map units to each of the figure's own (they stand about 88 tall)
  function drawLT(bp) {
    const who = G ? G.lt.who : titleLT, o = FEET(), x = sx(o.u, o.v), y = sy(o.u, o.v);
    LT.draw(cx, x, y, S * LT_K, bp, (k) => drawHat(k, who.id));
    if (G && G.state === 'over' && !G.won) return; // gone
    cx.fillStyle = 'rgba(35,38,77,0.6)'; cx.textAlign = 'center'; cx.textBaseline = 'top'; // their job, small, under their feet
    cx.font = `700 ${Math.round(8 * S)}px 'Shantell Sans', sans-serif`; cx.fillText(`Lt · ${who.job} · ${who.afsc}`, x, y + 6 * S);
  }
  function drawSay() { // what they're saying, clear of any hat; a star-drop shout drowns it out
    if (!(G.lt.sayT > 0) || G.shout || (G.state === 'over' && !G.won)) return;
    const o = FEET(); drawBubble(G.lt.say, sx(o.u, o.v), sy(o.u, o.v) - HEAD() * S, G.lt.sayT);
  }
  // what's behind the LT (forest/scenes.js), drawn once per play and screen size onto its own canvas. Every play rolls a
  // sky, never the last one again; the place is the lesson's own, or the one put on in the shop (v48)
  const scene = { key: '', c: null, sky: 'clear', at: '' };
  function rollScene() {
    const l = window.ForestScenes.SKIES.filter((q) => q !== scene.sky); scene.sky = window.FOREST_SKY || l[Math.floor(Math.random() * l.length)];
    scene.at = window.FOREST_SCENE || PG.backdrop(G.pick, scene.at);
  }
  function drawScene() {
    const worn = PG.look('scene'), lesson = G ? scene.at : worn === 'lesson' || worn === 'mix' ? songPick : worn, sky = G ? scene.sky : 'clear', key = [lesson, sky, cv.width, cv.height, S.toFixed(3), offL, fontsIn].join('|');
    if (scene.key !== key) {
      const c = scene.c || document.createElement('canvas'), g = c.getContext('2d'); c.width = cv.width; c.height = cv.height;
      g.setTransform(dpr * S, 0, 0, dpr * S, dpr * offA, dpr * offL); window.ForestScenes.draw(g, lesson, WV, sky); scene.c = c; scene.key = key;
    }
    cx.drawImage(scene.c, 0, 0, W, H);
  }
  // THE LT ON THE TITLE (v50; laptops only, the phone card has no room): whoever you get next, dancing in front of the
  // picked lesson's backdrop (or the one worn), in the gap between the rules and the Level switch.
  const tv = $('tc-lt'), tb = document.createElement('canvas'); let tvKey = '', tvNext = 0, tvN = 0;
  function titleStage(now) {
    const w = tv.clientWidth, h = tv.clientHeight; if (!w || h < 110) return; // hidden, or a very short window
    const worn = PG.look('scene'), id = worn === 'lesson' || worn === 'mix' ? songPick : worn, key = [id, w, h, dpr, fontsIn].join('|');
    if (tvKey !== key) { // the backdrop, drawn once
      tvKey = key; for (const c of [tv, tb]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = tb.getContext('2d'), k = w / 360; g.setTransform(dpr * k, 0, 0, dpr * k, 0, dpr * (h - 30 - 490 * k)); window.ForestScenes.draw(g, id, 640, 'clear');
    }
    if (now > tvNext) { tvNext = now + 480; const n = tvN++; LT.hit([-1, 1, 0][n % 3], n % 40, n); } // a step every half second, warming up to the big dances
    const g = tv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.drawImage(tb, 0, 0, w, h);
    LT.draw(g, w / 2, h - 19, Math.min(1.45, (h - 34) / 112), 0, (k) => drawHat(k, titleLT.id, g));
    g.fillStyle = 'rgba(35,38,77,0.6)'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = "700 11px 'Shantell Sans', sans-serif"; g.fillText(`Lt · ${titleLT.job} · ${titleLT.afsc}`, w / 2, h - 5);
  }
  let fontsIn = false; try { document.fonts.ready.then(() => { fontsIn = true; stale = true; }); } catch (e) { /* drawn in whatever font there is */ }
  // a speech bubble above the LT's head, kept on screen, wrapped to a few words a line
  function drawBubble(text, hx, hy, t) {
    const fs = Math.round(Math.max(12, 10 * S)); cx.font = `600 ${fs}px 'Shantell Sans', sans-serif`;
    const maxW = Math.min(W * 0.62, 230), words = text.split(' '), lines = []; let cur = '';
    for (const w of words) { const tryL = cur ? cur + ' ' + w : w; if (cx.measureText(tryL).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tryL; }
    if (cur) lines.push(cur);
    const lh = fs * 1.2, pad = 8, bw = Math.max(...lines.map((l) => cx.measureText(l).width)) + pad * 2, bh = lines.length * lh + pad * 2;
    const bx = clamp(hx - bw * 0.35, 6, W - bw - 6), by = hy - bh; sayTop = by;
    cx.globalAlpha = clamp(t / 0.3, 0, 1);
    cx.fillStyle = '#fff'; cx.strokeStyle = INK; cx.lineWidth = 2;
    rrect(bx, by, bw, bh, 10); cx.fill(); cx.stroke();
    cx.beginPath(); cx.moveTo(clamp(hx - 6, bx + 10, bx + bw - 20), by + bh - 1); cx.lineTo(hx, by + bh + 9); cx.lineTo(clamp(hx + 6, bx + 16, bx + bw - 10), by + bh - 1); cx.fill(); cx.stroke();
    cx.fillStyle = '#fff'; cx.fillRect(clamp(hx - 5, bx + 11, bx + bw - 19), by + bh - 3, 10, 3); // hide the seam under the tail
    cx.fillStyle = INK; cx.textAlign = 'left'; cx.textBaseline = 'top';
    lines.forEach((l, i) => cx.fillText(l, bx + pad, by + pad + i * lh));
    cx.globalAlpha = 1;
  }
  function drawFx() {
    for (const f of G.fx) {
      const x = sx(f.u, f.v), y = sy(f.u, f.v), k = f.t / f.life;
      if (f.kind === 'ring') { cx.strokeStyle = f.col; cx.globalAlpha = 1 - k; cx.lineWidth = Math.max(1, 2 * S * (1 - k)); cx.beginPath(); cx.arc(x, y, f.r * S * (0.4 + k * 0.8), 0, TAU); cx.stroke(); }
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
    }
    cx.globalAlpha = 1;
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const w of G.words) {
      const k = w.t / 0.7; const x = sx(w.u, w.v), y = sy(w.u, w.v) - 14 - k * 16;
      const big = w.pop ? (w.s === 'PERFECT' ? 19 : 16) * (1 + 0.45 * Math.max(0, 1 - k * 6)) : 0; // starts big, settles
      cx.globalAlpha = 1 - k * k; cx.font = `800 ${Math.round(big || 13)}px 'Shantell Sans', sans-serif`;
      cx.lineWidth = 3; cx.strokeStyle = PAPER; cx.strokeText(w.s, x, y); cx.fillStyle = w.col === GOLD ? '#B07A00' : w.col; cx.fillText(w.s, x, y);
    }
    cx.globalAlpha = 1;
  }
  // ---- the logs and the acorns ----
  // a world rectangle on screen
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
    const f = clamp(G.hp / 100, 0, 1);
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
    const f = clamp(G.hp / 100, 0, 1); if (f >= 0.5 || G.state === 'over') return;
    const k = (0.5 - f) / 0.5, a = 0.18 + k * 0.32 + (f < 0.25 ? bp * 0.2 : 0);
    const g = cx.createRadialGradient(W / 2, seenH / 2, Math.min(W, seenH) * 0.35, W / 2, seenH / 2, Math.hypot(W, seenH) / 2);
    g.addColorStop(0, 'rgba(216,64,48,0)'); g.addColorStop(1, `rgba(216,64,48,${a.toFixed(3)})`);
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  }
  // 3. the song goes muffled as the LT gets hurt (lesson songs: their player has the filter): clear above half
  function muffleStep() {
    const f = clamp(G.hp / 100, 0, 1);
    try { if (M.muffle) M.muffle(G.state === 'over' ? 0 : clamp((0.5 - f) / 0.4, 0, 1) * 0.85); } catch (e) { /* fine */ }
  }
  // BRIGHTER (2026-12-10; the user: "really refine the graphics and make them brighter"): each pad has its own bright
  // colour, like a rhythm game's lanes, and its lane is a faint stripe of it all the way up the field
  const LANE_COLS = { 3: ['#5FC8B8', '#FFC24A', '#FF8F7A'], 5: ['#5FC8B8', '#9C95EE', '#FFC24A', '#FF8F7A', '#7FCB6E'] };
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
  // (they used to start faint), bigger, a pale halo so they stand out over the LT, a soft beam down the lane once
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
      cx.save(); cx.translate(x, y);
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
      cx.fillStyle = live ? GOLD : '#C9BF8E'; cx.lineWidth = 2; // the crate: gold once it's live
      rrect(-cw, -chh, cw * 2, chh * 2, 2.5 * S); cx.fill(); cx.stroke();
      if (n.gold) { // a star crate: a white five-point star on it, and a glint turning round it
        cx.fillStyle = '#FFFFFF'; cx.lineWidth = 1.4; starPath(0, 0, chh * 0.92, chh * 0.4); cx.fill(); cx.stroke();
        const a = rt * 4 + n.s; cx.fillStyle = '#FFFFFF'; starPath(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.9 - r * 0.3, r * 0.28, r * 0.07, 4); cx.fill();
      } else { cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(-cw, -chh); cx.lineTo(cw, chh); cx.moveTo(cw, -chh); cx.lineTo(-cw, chh); cx.stroke(); } // its cross-bracing
      cx.restore();
    }
    cx.globalAlpha = 1;
    const bp = G.beatPulse || 0;
    if (bp > 0.01) { cx.strokeStyle = `rgba(63,122,58,${0.18 * bp})`; cx.lineWidth = 6; cx.strokeRect(3, 3, W - 6, seenH - 6); }
  }

  // THE C-130 (with the airdrops): a hand-drawn cargo plane crosses the top of the field every few bars, right to left,
  // as if it's the one dropping the crates. Scenery only: it doesn't time anything.
  function drawPlane() {
    if (!G || G.state === 'over') return;
    const period = 16, t = ((clock() / 1000) % period) / period; // one pass every 16 s, half of it on screen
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
  let bannerEnd = 0, soloBannerUntil = 0; // on clock(), so a pause holds a banner up
  function banner(h, sub, solo) {
    // a solo's banner holds the stage for 2.5 s: other banners wait their turn (2026-12-10)
    if (!solo && clock() < soloBannerUntil) return false;
    if (!solo && G && G.intro && songT() < G.intro.first + 0.8) return false; // the song's intro and count-in own the stage
    if (!solo && G && G.shout) return false; // a star-drop show owns the stage
    if (solo) soloBannerUntil = clock() + 2500;
    const el = $('banner'); el.innerHTML = `${h}${sub ? `<small>${sub}</small>` : ''}`;
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    bannerEnd = clock() + 2200;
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
    let song = '', lesson = ''; try { const sg = (window.FOREST_SONGS || []).find((q) => q.id === G.playId); if (sg) { song = sg.name; lesson = sg.lesson || ''; } } catch (e) { /* fine */ }
    $('sl-lesson').textContent = lesson; $('sl-song').textContent = '♪ ' + song; $('sl-level').textContent = LV().name;
    $('sr-streak').textContent = G.streak; $('sr-mult').textContent = '×' + COMBO().toFixed(1); $('sr-acc').textContent = acc + '%'; $('sr-best').textContent = G.best;
    $('side-r').classList.toggle('hot', (G.heat || 0) > 0.6);
  }
  let lastHp = -1;
  function hpUi() {
    const hp = Math.max(0, Math.round(G.hp)); if (hp === lastHp) return; lastHp = hp;
    $('lt-fill').style.width = hp + '%'; $('hud-lt').classList.toggle('low', hp < 30);
  }

  // ---- loop and input ----
  let last = performance.now(), stale = false; // stale: the picture must be drawn again even though the game is paused
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) { if (window.FOREST_BOT) bot(); if (G) update(dt); else { LT.step(dt, false, Math.floor(now / 600)); titleStage(now); } rollScore(dt); sidesUi(); if (bannerEnd && clock() > bannerEnd) { bannerEnd = 0; $('banner').classList.add('hidden'); } }
    if (!paused || stale) { stale = false; render(); } // paused: the picture stays as it is
    requestAnimationFrame(frame);
  }
  // PAUSE (2026-12-08; the user: "Need a pause button and... it keeps playing even when I switch out of the browser").
  // Everything stops: the song's clock (RigMusic / ForestRec hold) and the audio itself (MM.Audio.hold suspends it,
  // and keeps the phone-audio health check from waking it under the pause screen), so the crates, the LT and the
  // music wait together and carry on exactly where they were. Leaving the page or the window pauses too; coming back
  // waits for Resume (a tap, which phones need to start sound again).
  const canPause = () => !!G && G.state !== 'over' && !paused && $('title').classList.contains('hidden');
  function pause(why) {
    if (!canPause()) return;
    for (const h of G.holds.slice()) endHold(h, true); // a finger lifts to pause: no penalty
    pausedAt = performance.now(); paused = true; stale = true; soundButtons();
    try { M.hold(true); } catch (e) { /* no music */ }
    try { window.MM.Audio.hold(true); } catch (e) { /* no audio */ }
    $('paused-p').textContent = why || 'The airdrop, the song and your LT all wait for you.';
    $('paused').classList.remove('hidden');
  }
  function letGo() {
    try { window.MM.Audio.hold(false); } catch (e) { /* no audio */ } // first: inside the tap, so phones allow it
    try { M.hold(false); } catch (e) { /* no music */ }
    pausedFor += performance.now() - pausedAt; paused = false; smo = null; last = performance.now();
    $('paused').classList.add('hidden');
    try { document.activeElement.blur(); } catch (e) { /* fine */ }
  }
  function resume() { if (paused) letGo(); }
  // SOUND ON / OFF AND RESTART (v45), on the pause card; the title card shows the first one only while the sound is off
  const soundOn = () => { try { return window.MM.Audio.isMusicEnabled(); } catch (e) { return true; } };
  function soundButtons() {
    const on = soundOn();
    for (const b of document.querySelectorAll('.btn-sound')) { b.textContent = on ? 'Sound: on' : 'Sound: off'; b.classList.toggle('hidden', on && !!b.closest('#title')); }
  }
  for (const b of document.querySelectorAll('.btn-sound')) b.onclick = () => {
    try { const A = window.MM.Audio, on = !soundOn(); if (A.isMusicEnabled() !== on) A.toggleMusic(); if (A.isSfxEnabled() !== on) A.toggleSfx(); } catch (e) { /* no audio */ }
    soundButtons();
  };
  let restarted = 0;
  $('btn-fixsound').onclick = () => { // a fresh audio engine, made inside the tap as phones require; still paused until Resume
    try { window.MM.Audio.rebuild('button'); window.MM.Audio.hold(true); if (G) REC.load(G.playId); } catch (e) { /* no audio */ }
    const b = $('btn-fixsound'); b.textContent = 'Sound restarted'; clearTimeout(restarted); restarted = setTimeout(() => { b.textContent = 'Restart sound'; }, 1600);
  };
  function quit() {
    if (paused) letGo();
    try { M.stop('external'); } catch (e) { /* fine */ }
    G = null; titleLT = pickLT(); LT.reset(titleLT); $('over').classList.add('hidden'); $('results').classList.add('hidden'); $('title').classList.remove('hidden'); sidesLayout();
    $('score').innerHTML = ''; $('banner').classList.add('hidden');
    startButtons(); songButtons(); groveButtons(); soundButtons();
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
  // LATE HEADPHONES, NO TAP CLAP (v45): the clap answers your finger, so through headphones that are late it would land
  // after every tap, off the beat. From 80 ms it goes quiet and the song itself is the sound of a hit.
  const LATE = 0.08, clapsUi = () => { if (REC) REC.claps(handOffset < LATE); };
  clapsUi();
  const keepTiming = (sec) => {
    handOffset = clamp(Math.round(sec * 100) / 100, -0.2, 0.5); smo = null; clapsUi();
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
    // how long ago the finger went down; some browsers stamp taps on another clock, so anything odd counts as just now
    let lag = (performance.now() - ev.timeStamp) / 1000; if (!(lag >= 0 && lag <= 0.1)) lag = 0;
    const bl = MUSIC.beatLen(), t = MUSIC.now() - MUSIC.latency() - lag;
    let d = MUSIC.phaseAt(t) * bl; if (d > 0.45) d -= bl; // up to 0.45 s late reads as late (headphones); past that, an early tap
    tapsIn.push(d); const pad = $('tm-pad'); pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
    if (tapsIn.length < TAPS) { timingUi(); return; }
    const use = tapsIn.slice(3).sort((a, b) => a - b); tapsIn = []; // the first three are for finding the beat
    if (use[use.length - 2] - use[1] > 0.16) { timingUi('Those were uneven. Try once more.'); return; }
    keepTiming(use[Math.floor(use.length / 2)]); timingUi(handOffset < LATE ? 'Set. Play a song and see how it feels.' : 'Set. Tap claps are off, as they would sound late.');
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
  let starting = null; // the card Start was pressed on, while its song downloads
  function start(ev) {
    // inside the tap, so phones allow sound ('external' first, or the old game's menu tune plays while a song downloads)
    try { window.MM.Audio.setMusicMode('external'); window.MM.Audio.unlock(); } catch (e) { /* no audio */ }
    // the user's own song: wait for it to arrive (it is a few MB), saying so on the button
    if (!REC.ready(playId())) {
      const btn = ev && ev.target, from = btn && btn.closest('.screen'), label = btn && (btn.dataset.label = btn.dataset.label || btn.textContent);
      if (starting && starting === from) return;
      starting = from;
      if (btn) btn.textContent = 'Loading the song…';
      REC.load(playId()).then((ok) => {
        if (btn) btn.textContent = ok ? label : "Didn't load. Try again"; // (v49: the warm-up tunes used to fill in)
        if (starting !== from) return; // Start was pressed again on another card
        starting = null;
        if (from && from.classList.contains('hidden')) return; // they left that card: in the shop, or back at the title (v49)
        if (ok) start();
      });
      return;
    }
    for (const id of ['title', 'over', 'results', 'grove']) $(id).classList.add('hidden');
    try { document.activeElement.blur(); } catch (e) { /* fine */ } // so Space plays a log instead of pressing Start again
    lastHp = -1; newGame();
  }
  cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* fine */ } tap(ev.clientX, ev.clientY, ev.pointerId); });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (ev) => release(ev.pointerId));
  // iPhone Safari scrolls the page a hair when a tap drags, which slides the toolbar and the whole view about: nothing
  // outside the cards' own scrolling may move the page (2026-12-09, "still doing it")
  cv.addEventListener('touchstart', (ev) => ev.preventDefault(), { passive: false }); // two quick taps must not zoom the page (v45)
  document.addEventListener('touchmove', (ev) => { if (!ev.target.closest || !ev.target.closest('.screen')) ev.preventDefault(); }, { passive: false });
  // KEYS (the user asked how PC rhythm games do it, then picked this): two hands on the home row, as in osu!mania,
  // with the middle pad on Space; the arrow keys too (StepMania's order: left, down, up, right; with 5 pads they skip
  // the middle one); 1 to 5 work as well. Each log shows its key once a keyboard is in use.
  const KEYMAP = { 3: ['f', ' ', 'j'], 5: ['d', 'f', ' ', 'j', 'k'] };
  const ARROWS = { 3: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, ArrowRight: 2 }, 5: { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 3, ArrowRight: 4 } };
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
  try { window.MM.Audio.setMusicMode('external'); } catch (e) { /* no audio */ } // never the old game's menu tune (v49: turning the sound back on here played it)
  startButtons(); songButtons(); groveButtons(); soundButtons();
  $('btn-next').onclick = closeResults;
  REC.preload(playId()); // download only: decoding needs the sound, which only a tap may start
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

  /* @test: everything from here to @end is for testing, and is left out of the website's copy (songs/tools/release.js) */
  // a test player (?bot=1 in the link, or FOREST_BOT = true): taps each circle on its beat (a little loose), or soon
  // after it shows up with FOREST_BOT_FAST, and skips some
  const botPlan = new Map();
  function bot() {
    if (!G || G.state === 'over') return;
    if (G.card) { if (Math.random() < 0.02) closeResults(); return; }
    const rt = RT();
    for (const n of G.notes) {
      if (!isLive(n, rt)) continue;
      // FOREST_BOT_FAST: taps each circle a moment after it shows up; otherwise waits for its beat
      if (!botPlan.has(n)) botPlan.set(n, { d: window.FOREST_BOT_FAST ? rt + rand(0.18, 0.4) - n.at : (Math.random() - 0.5) * 2 * (window.FOREST_BOT_SLOP || 0.11) + (window.FOREST_BOT_LATE || 0), skip: Math.random() > (window.FOREST_BOT_SKILL || 0.85) });
      const b = botPlan.get(n);
      if (b.skip || rt < n.at + b.d) continue;
      hitLane(n.lane, 'kb' + n.lane); // as a key, so a hold crate is held to its end
    }
    if (botPlan.size > 200) botPlan.clear();
  }
  if (/[?&]bot=1/.test(location.search)) window.FOREST_BOT = true;
  window.FOREST = { scene, get G() { return G; }, pause, closeResults, resume, get paused() { return paused; }, start, update, render, tap, hitLane, sx, sy, get S() { return S; }, LT_ROSTER: LT.ROSTER, ltSay, RT, VT, release };
  /* @end */
})();
