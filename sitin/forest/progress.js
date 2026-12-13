// Tree's Company: what carries over between runs (2026-12-08; the user picked "ranks and records" and "seeds and
// upgrades" from a list of ways to add progression, skill and replayability). Everything is kept on this device
// (localStorage 'forest_progress'); there are no accounts.
//
//  - RANKS: every day-and-night gets a rank from how well its acorns were hit (on the beat counts most), plus a
//    Full Combo (no misses) and All Perfect badge.
//  - RECORDS, per song: the furthest night cleared, the best run score, the longest streak, and the best rank on each
//    level (Beginner to Expert), shown under the song choice.
//  - SEEDS, earned every song by its rank (and by lesson-check answers), buy LOOKS in the shop.
//  - LOOKS ONLY (v44, 2026-12-13; the user: "upgrades would be cosmetic only ... remove upgrades that make it easier").
//    Nothing in here may change how hard the game is. The five old upgrades (thick skin, head start, extra HESCO,
//    steady hands, second wind) are gone, and what they cost comes back as seeds the first time the game loads (load).
(function () {
  'use strict';
  const ACORN = '<svg class="acorn" viewBox="0 0 16 18" aria-hidden="true"><path d="M3 8 C3 14 6 17 8 17 C10 17 13 14 13 8 Z" fill="#C98A4B" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M1.8 8.2 C2 4.5 5 3.2 8 3.2 C11 3.2 14 4.5 14.2 8.2 Z" fill="#7A5230" stroke="#23264D" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 3.2 C8 2 8.6 1.2 9.6 0.9" fill="none" stroke="#23264D" stroke-width="1.4" stroke-linecap="round"/></svg>'; // the seed, inked (2026-12-10; was the chestnut emoji)
  const KEY = 'forest_progress';
  const LEVEL_NAMES = { 0: 'Beginner', 4: 'Expert' }; // keyed as saved records are (three levels between them are gone)
  const RANKS = 'SABCD';
  // what each acorn is worth towards the rank: on the beat counts most, a quick tap still counts
  const WORTH = { p: 1, g: 0.85, q: 0.6 };
  const CUT = [[0.95, 'S'], [0.88, 'A'], [0.78, 'B'], [0.65, 'C']]; // else D
  const SEEDS = { S: 6, A: 4, B: 3, C: 2, D: 1 };
  const OLD_UPGRADES = { roots: [8, 20, 40], band: [12, 35], lucky: [25], steady: [30], wind: [45] }; // what they cost, for the refund
  const INK = '#23264D';
  const svg = (d, box) => `<svg viewBox="${box || '0 0 44 30'}" aria-hidden="true" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
  const chuteSvg = (inner) => svg(`<path d="M8 17 L19 27 H25 L36 17" /><path d="M8 17 C8 -1 36 -1 36 17 Q31 14 26.7 17 Q22 14 17.3 17 Q13 14 8 17 Z" fill="#fff"/>${inner}<path d="M8 17 C8 -1 36 -1 36 17 Q31 14 26.7 17 Q22 14 17.3 17 Q13 14 8 17 Z"/>`);
  const inDome = (id, d) => `<clipPath id="${id}"><path d="M8 17 C8 -1 36 -1 36 17 Q31 14 26.7 17 Q22 14 17.3 17 Q13 14 8 17 Z"/></clipPath><g clip-path="url(#${id})" stroke="none">${d}</g>`;
  const padSvg = (cols) => svg(cols.map((c, i) => `<rect x="${2 + i * 14}" y="8" width="12" height="14" rx="2.5" fill="${c}"/>`).join(''));
  const hatSvg = (d) => svg(`<circle cx="0" cy="8" r="9" fill="#fff"/><circle cx="-3" cy="7" r="0.9" fill="${INK}"/><circle cx="3" cy="7" r="0.9" fill="${INK}"/><path d="M-2.6 10.6 Q0 12.8 2.6 10.6"/>${d}`, '-22 -15 44 33');
  const planeSvg = (body, d) => svg(`<path d="M-34 2 Q-36 -6 -26 -7 H22 L34 -20 H40 L38 -4 Q36 5 24 5 L-28 6 Q-34 6 -34 2 Z" fill="${body}"/>${d}<path d="M-8 -3 H14 L10 12 H-4 Z" fill="${body}"/>`, '-40 -24 84 40');
  const SHOP = [
    { kind: 'hat', name: "Your LT's hat", items: [
      { id: 'none', name: 'No hat', cost: 0, pic: hatSvg('') },
      { id: 'patrol', name: 'Patrol cap', cost: 8, pic: hatSvg('<path d="M-9 1 L-8.5 -7 Q0 -9.5 8.5 -7 L9 1 Q0 -1.5 -9 1 Z" fill="#A9AE86"/><path d="M-9 1 Q0 -1.5 9 1 Q10 4 8 4.5 Q0 1.5 -8 4.5 Q-10 4 -9 1 Z" fill="#8C9269"/>') },
      { id: 'flight', name: 'Flight cap', cost: 8, pic: hatSvg('<path d="M-10 1 Q-7 -9 3 -10 Q9 -7 10 1 Q0 -2 -10 1 Z" fill="#35457F"/><path d="M-8 -2.6 Q0 -5 8.6 -2.6" stroke="#DDE2EC"/>') },
      { id: 'cowboy', name: 'Cowboy hat', cost: 20, pic: hatSvg('<path d="M-7 -1 Q-8 -12 -3 -12 Q0 -9.5 3 -12 Q8 -12 7 -1 Z" fill="#A8713F"/><path d="M-17 -4 Q-9 2 0 0 Q9 2 17 -4 Q12 5 0 4 Q-12 5 -17 -4 Z" fill="#A8713F"/>') },
      { id: 'crown', name: 'Crown', cost: 40, pic: hatSvg('<path d="M-9 1 L-10 -11 L-4.5 -5.5 L0 -13 L4.5 -5.5 L10 -11 L9 1 Q0 -1.5 -9 1 Z" fill="#FFC24A"/>') }] },
    { kind: 'chute', name: 'Parachutes', items: [
      { id: 'plain', name: 'White', cost: 0, pic: chuteSvg('') },
      { id: 'stripes', name: 'Striped', cost: 10, pic: chuteSvg(inDome('cpS', '<path d="M8 0h5.6v20H8zM19.2 0h5.6v20h-5.6zM30.4 0H36v20h-5.6z" fill="#6FA3DA"/>')) },
      { id: 'camo', name: 'Camo', cost: 15, pic: chuteSvg(inDome('cpC', '<path d="M0 0h44v20H0z" fill="#B5BD8E"/><ellipse cx="14" cy="12" rx="5" ry="2.4" fill="#7E8C5A"/><ellipse cx="23" cy="8" rx="5" ry="2" fill="#8A7350"/><ellipse cx="30" cy="13" rx="4.6" ry="2.2" fill="#7E8C5A"/>')) },
      { id: 'check', name: 'Checkered', cost: 20, pic: chuteSvg(inDome('cpK', [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [0, 1, 2, 3, 4].filter((j) => (i + j) % 2).map((j) => `<rect x="${8 + i * 3.5}" y="${1 + j * 3.5}" width="3.5" height="3.5" fill="#4A4F73"/>`)).join(''))) }] },
    { kind: 'pads', name: 'Pad colors', items: [
      { id: 'bright', name: 'Bright', cost: 0, pic: padSvg(['#5FC8B8', '#FFC24A', '#FF8F7A']) },
      { id: 'ocean', name: 'Ocean', cost: 10, pic: padSvg(['#63C7D6', '#6C9ADB', '#A6E0D0']) },
      { id: 'desert', name: 'Desert', cost: 10, pic: padSvg(['#E3B066', '#C8714A', '#EBD9A0']) },
      { id: 'berry', name: 'Berry', cost: 15, pic: padSvg(['#CF86C0', '#9C8BDC', '#EBA6C0']) }] },
    { kind: 'plane', name: 'The C-130', items: [
      { id: 'grey', name: 'Grey', cost: 0, pic: planeSvg('#B9BDB0', '') },
      { id: 'vip', name: 'Blue and white', cost: 12, pic: planeSvg('#fff', '<path d="M-34 2 L37 1 Q34 5 24 5 L-28 6 Q-34 6 -34 2 Z M26 -11.5 L34 -20 H40 L39 -11.5 Z" fill="#6FA3DA"/>') },
      { id: 'shark', name: 'Shark nose', cost: 25, pic: planeSvg('#B9BDB0', '<path d="M-35 1 Q-26 2 -19 -1 Q-21 6 -29 6 Q-34 6 -35 1 Z" fill="#D9483B"/><circle cx="-28" cy="-3.4" r="1.9" fill="#fff"/>') }] }
  ];
  const item = (key) => { const [kind, id] = key.split(':'), g = SHOP.find((q) => q.kind === kind), it = g && g.items.find((q) => q.id === id); return it && { kind, id, ...it }; };

  let st = null;
  function load() {
    if (st) return st;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
    if (!st || typeof st !== 'object') st = {};
    st.seeds = +st.seeds || 0; st.rec = st.rec || {}; st.songs = st.songs || {};
    st.own = st.own || {}; st.wear = st.wear || {};
    if (st.up) { // upgrades bought before v44: hand every seed back, once
      let back = 0; for (const id in OLD_UPGRADES) for (let i = 0; i < (st.up[id] || 0); i++) back += OLD_UPGRADES[id][i] || 0;
      st.seeds += back; if (back) st.refund = back; delete st.up; delete st.looks; delete st.look; save();
    }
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
  // a night was cleared: rank it, pay its seeds, keep any record. Returns what to show.
  function finishNight(song, level, night, s) {
    load();
    const r = rank(s), rec = recFor(song);
    const seeds = SEEDS[r.letter] + (r.fc ? 2 : 0) + (r.ap ? 2 : 0);
    st.seeds += seeds;
    const newRank = better(r.letter, rec.ranks[level]);
    if (newRank) rec.ranks[level] = r.letter;
    if (r.fc && !rec.fc[level]) rec.fc[level] = r.ap ? 'AP' : 'FC'; else if (r.ap) rec.fc[level] = 'AP';
    if (night > rec.night) rec.night = night;
    save();
    return { ...r, seeds, newRank: newRank && LEVEL_NAMES[level] };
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
  // a score on its own: the lesson check's points added on, or a run that was lost (v45)
  function songScore(id, score) { load(); const r = (st.songs[id] = st.songs[id] || { ranks: {}, fc: {}, score: 0 }); if (score > r.score) { r.score = score; save(); } }
  // what the player has on, by kind; worn again from the first item if it was never bought
  const look = (kind) => { const id = load().wear[kind]; return id && st.own[`${kind}:${id}`] ? id : SHOP.find((g) => g.kind === kind).items[0].id; };
  function buy(key) { // buying it puts it on
    const it = item(key); load();
    if (!it || st.own[key] || st.seeds < it.cost) return false;
    st.seeds -= it.cost; st.own[key] = 1; st.wear[it.kind] = it.id; save(); return true;
  }
  function wear(key) { const it = item(key); load(); if (it && (!it.cost || st.own[key])) { st.wear[it.kind] = it.id; save(); } }
  function refundSeen() { if (load().refund) { delete st.refund; save(); } }

  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  // the records line for a song, under the song choice
  function recordsHtml(song) {
    const rec = load().rec[song];
    if (!rec || (!rec.night && !rec.score)) return '<div class="recs"><small>No records on this lesson yet</small></div>';
    const chips = Object.entries(LEVEL_NAMES).map(([i, name]) => {
      const r = rec.ranks[i], fc = rec.fc[i];
      return `<i class="${r ? 'r' + r : 'none'}" title="${name}">${name}<b>${r || '–'}</b>${fc ? `<em>${fc}</em>` : ''}</i>`;
    }).join('');
    return `<div class="recs"><small>Best: ${fmt(rec.score)} points · ${rec.streak} in a row</small><div class="chips">${chips}</div></div>`;
  }
  // the shop: every look by kind, with its price, or what you have on
  function groveHtml() {
    load();
    const rows = SHOP.map((g) => `<h2>${g.name}</h2><div class="wares n${g.items.length}">` + g.items.map((it) => {
      const key = `${g.kind}:${it.id}`, have = !it.cost || st.own[key], on = look(g.kind) === it.id;
      return `<button ${have ? 'data-wear' : 'data-buy'}="${key}" class="${on ? 'on' : have ? 'have' : ''}" ${!have && st.seeds < it.cost ? 'disabled' : ''} aria-pressed="${on}">${it.pic}<b>${it.name}</b><small>${on ? 'On' : have ? 'Yours' : `${it.cost} ${ACORN}`}</small></button>`;
    }).join('') + '</div>').join('');
    return `<p class="seeds">${fmt(st.seeds)} ${ACORN} seeds</p>` + (st.refund ? `<p class="refund">Upgrades are gone, so here are your ${st.refund} seeds back.</p>` : '') + rows;
  }

  function addSeeds(n) { load(); st.seeds += n; save(); }
  window.ForestProgress = { songRec, songDone, songScore, addSeeds, load, rank, finishNight, finishRun, look, buy, wear, refundSeen, recordsHtml, groveHtml, seeds: () => load().seeds, fmt, LEVEL_NAMES };
})();
