// Tree's Company: what carries over between runs (2026-12-08; the user picked "ranks and records" and "seeds and
// upgrades" from a list of ways to add progression, skill and replayability). Everything is kept on this device
// (localStorage 'forest_progress'); there are no accounts.
//
//  - RANKS: every day-and-night gets a rank from how well its acorns were hit (on the beat counts most), plus a
//    Full Combo (no misses) and All Perfect badge.
//  - RECORDS, per song: the furthest night cleared, the best run score, the longest streak, and the best rank on each
//    level (Beginner to Expert), shown under the song choice.
//  - SEEDS, earned every night by its rank, buy upgrades in the grove that last for good.
//  - TREE LOOKS, unlocked by milestones (clear night 5, an S rank...), picked in the grove.
(function () {
  'use strict';
  const ACORN = '<svg class="acorn" viewBox="0 0 16 18" aria-hidden="true"><path d="M3 8 C3 14 6 17 8 17 C10 17 13 14 13 8 Z" fill="#C98A4B" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M1.8 8.2 C2 4.5 5 3.2 8 3.2 C11 3.2 14 4.5 14.2 8.2 Z" fill="#7A5230" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 3.2 C8 2 8.6 1.2 9.6 0.9" fill="none" stroke="#23264D" stroke-width="1.4" stroke-linecap="round"/></svg>'; // the seed, inked (2026-12-10; was the chestnut emoji)
  const KEY = 'forest_progress';
  const LEVEL_NAMES = ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert'];
  const RANKS = 'SABCD';
  // what each acorn is worth towards the rank: on the beat counts most, a quick tap still counts
  const WORTH = { p: 1, g: 0.85, q: 0.6 };
  const CUT = [[0.95, 'S'], [0.88, 'A'], [0.78, 'B'], [0.65, 'C']]; // else D
  const SEEDS = { S: 6, A: 4, B: 3, C: 2, D: 1 };
  const UPGRADES = [
    { id: 'roots', name: 'Thick skin', costs: [8, 20, 40], say: (n) => `The LT is ${15 * n}% tougher`, next: (n) => `+15% LT health` },
    { id: 'band', name: 'Head start', costs: [12, 35], say: (n) => `Start with ${n} drummer${n > 1 ? 's' : ''} to place`, next: () => 'one more drummer to place at the start' },
    { id: 'lucky', name: 'Extra HESCO', costs: [25], say: () => 'A HESCO every 6 in a row', next: () => 'a HESCO barrier every 6 in a row instead of 8' },
    { id: 'steady', name: 'Steady hands', costs: [30], say: () => 'A miss halves your streak', next: () => 'a miss halves your streak instead of ending it' },
    { id: 'wind', name: 'Second wind', costs: [45], say: () => 'Once a game, the LT gets back up', next: () => 'once a game, the LT gets back up at 40% instead of going down' }
  ];
  const LOOKS = [
    { id: 'summer', name: 'Summer', leaf: '#7DAE5A', how: 'always' },
    { id: 'autumn', name: 'Autumn', leaf: '#E39B3B', how: 'clear night 5' },
    { id: 'blossom', name: 'Blossom', leaf: '#F2A7C3', how: 'get an S rank' },
    { id: 'golden', name: 'Golden', leaf: '#FFC24A', how: 'a Full Combo on Hard or Expert' },
    { id: 'snow', name: 'Snow', leaf: '#EEF3F7', how: 'clear night 10' }
  ];

  let st = null;
  function load() {
    if (st) return st;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
    if (!st || typeof st !== 'object') st = {};
    st.seeds = +st.seeds || 0; st.up = st.up || {}; st.rec = st.rec || {}; st.songs = st.songs || {}; st.looks = st.looks || ['summer']; st.look = st.look || 'summer';
    return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode: this run only */ } }
  const better = (a, b) => !b || RANKS.indexOf(a) < RANKS.indexOf(b);
  const recFor = (song) => (load().rec[song] = load().rec[song] || { night: 0, score: 0, streak: 0, ranks: {}, fc: {} });

  // the rank for one day and night: s = { p, g, q, m } counts of perfect, good, quick and missed acorns
  function rank(s) {
    const n = s.p + s.g + s.q + s.m;
    const acc = n ? (s.p * WORTH.p + s.g * WORTH.g + s.q * WORTH.q) / n : 0;
    const letter = (CUT.find(([a]) => acc >= a) || [0, 'D'])[1];
    return { letter, acc, fc: n > 0 && s.m === 0, ap: n > 0 && s.p === n };
  }
  function unlock(id, got) { if (!st.looks.includes(id)) { st.looks.push(id); got.push(LOOKS.find((l) => l.id === id).name); } }

  // a night was cleared: rank it, pay its seeds, keep any record, unlock any look. Returns what to show.
  function finishNight(song, level, night, s) {
    load();
    const r = rank(s), rec = recFor(song), got = [];
    const seeds = SEEDS[r.letter] + (r.fc ? 2 : 0) + (r.ap ? 2 : 0);
    st.seeds += seeds;
    const newRank = better(r.letter, rec.ranks[level]);
    if (newRank) rec.ranks[level] = r.letter;
    if (r.fc && !rec.fc[level]) rec.fc[level] = r.ap ? 'AP' : 'FC'; else if (r.ap) rec.fc[level] = 'AP';
    const newNight = night > rec.night; if (newNight) rec.night = night;
    if (night >= 5) unlock('autumn', got);
    if (night >= 10) unlock('snow', got);
    if (r.letter === 'S') unlock('blossom', got);
    if (r.fc && level >= 3) unlock('golden', got);
    save();
    return { ...r, seeds, newRank: newRank && LEVEL_NAMES[level], newNight, unlocked: got };
  }
  // the run is over: keep its score and streak if they are records
  function finishRun(song, score, streak) {
    load();
    const rec = recFor(song), out = { score: score > rec.score, streak: streak > rec.streak };
    if (out.score) rec.score = score; if (out.streak) rec.streak = streak;
    save();
    return out;
  }

  // PER SONG (2026-12-10): the best rank (per level) and best score on each song, so a lesson's songs can be
  // collected one by one. songDone returns whether this play set a new best.
  const songRec = (id) => load().songs[id] || null;
  function songDone(id, level, letter, score, fc, ap) {
    load(); const r = (st.songs[id] = st.songs[id] || { ranks: {}, fc: {}, score: 0 });
    const out = { newBest: score > r.score, newRank: better(letter, r.ranks[level]) };
    if (out.newBest) r.score = score; if (out.newRank) r.ranks[level] = letter;
    if (ap) r.fc[level] = 'AP'; else if (fc && !r.fc[level]) r.fc[level] = 'FC';
    save(); return out;
  }
  const up = (id) => load().up[id] || 0;
  function buy(id) {
    const u = UPGRADES.find((q) => q.id === id), n = up(id), cost = u && u.costs[n];
    if (cost == null || st.seeds < cost) return false;
    st.seeds -= cost; st.up[id] = n + 1; save(); return true;
  }
  const leaf = () => (LOOKS.find((l) => l.id === load().look) || LOOKS[0]).leaf;
  function pickLook(id) { if (load().looks.includes(id)) { st.look = id; save(); } }

  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  // the records line for a song, under the song choice
  function recordsHtml(song) {
    const rec = load().rec[song];
    if (!rec || (!rec.night && !rec.score)) return '<div class="recs"><small>No records on this lesson yet</small></div>';
    // only the two levels the game offers (Beginner 0, Expert 4; 2026-12-10)
    const chips = LEVEL_NAMES.map((name, i) => [name, i]).filter(([, i]) => i === 0 || i === 4).map(([name, i]) => {
      const r = rec.ranks[i], fc = rec.fc[i];
      return `<i class="${r ? 'r' + r : 'none'}" title="${name}">${name}<b>${r || '–'}</b>${fc ? `<em>${fc}</em>` : ''}</i>`;
    }).join('');
    return `<div class="recs"><small>Best: ${fmt(rec.score)} points · ${rec.streak} in a row</small><div class="chips">${chips}</div></div>`;
  }
  // the grove: seeds to spend, upgrades, tree looks
  function groveHtml() {
    load();
    const ups = UPGRADES.map((u) => {
      const n = up(u.id), cost = u.costs[n], max = cost == null;
      return `<div class="up"><div><b>${u.name}</b>${n ? `<small>${u.say(n)}</small>` : ''}${max ? '' : `<small class="next">Next: ${u.next(n)}</small>`}</div>` +
        (max ? '<span class="done">Done</span>' : `<button data-buy="${u.id}" ${st.seeds < cost ? 'disabled' : ''}>${cost} ${ACORN}</button>`) + '</div>';
    }).join('');
    const looks = LOOKS.map((l) => {
      const have = st.looks.includes(l.id);
      return `<button data-look="${l.id}" class="${st.look === l.id ? 'on' : ''}" ${have ? '' : 'disabled'} title="${have ? l.name : 'To unlock: ' + l.how}"><i style="background:${l.leaf}"></i>${l.name}${have ? '' : `<small>${l.how}</small>`}</button>`;
    }).join('');
    return `<p class="seeds">${fmt(st.seeds)} ${ACORN} seeds</p><div class="ups">${ups}</div>`; // (tree looks: hidden 2026-12-10, there is no tree to dress any more)
  }

  function addSeeds(n) { load(); st.seeds += n; save(); }
  window.ForestProgress = { songRec, songDone, addSeeds, load, rank, finishNight, finishRun, up, buy, leaf, pickLook, recordsHtml, groveHtml, seeds: () => load().seeds, fmt, LEVEL_NAMES };
})();
