// Butter Bars (Tree's Company until 2026-12-14): what carries over between runs (2026-12-08; the user picked "ranks and records" and "seeds and
// upgrades" from a list of ways to add progression, skill and replayability). Everything is kept on this device
// (localStorage 'forest_progress'); there are no accounts.
//
//  - RANKS: every song gets a rank from how well its crates were hit (on the beat counts most), plus a
//    Full Combo (no misses) and All Perfect badge.
//  - RECORDS, per lesson: the best score, the longest streak, and the best rank on each level, shown under the lesson.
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
  const sceneSvg = (d) => svg(`<rect x="1.5" y="1" width="41" height="26" rx="3" fill="#FBFAF4" stroke="none"/>${d}<rect x="1.5" y="1" width="41" height="26" rx="3"/>`);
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
      { id: 'shark', name: 'Shark nose', cost: 25, pic: planeSvg('#B9BDB0', '<path d="M-35 1 Q-26 2 -19 -1 Q-21 6 -29 6 Q-34 6 -35 1 Z" fill="#D9483B"/><circle cx="-28" cy="-3.4" r="1.9" fill="#fff"/>') }] },
    // (v48) what stands behind the LT. free: always yours. need: earned by playing, never for sale
    { kind: 'scene', name: 'Backdrops', items: [
      { id: 'lesson', name: "The lesson's own", cost: 0, pic: sceneSvg('<path d="M9 22 V12 M15 22 V12 M29 22 V12 M35 22 V12 M6 23 H38 M6 11 H38 L22 3 Z"/>') },
      { id: 'mix', name: 'Mix it up', cost: 0, pic: sceneSvg('<path d="M9 9 H15 L28 20 H35 M9 20 H15 L28 9 H35 M31 5.5 L35 9 L31 12.5 M31 16.5 L35 20 L31 23.5"/>') },
      { id: 'beach', name: 'Beach', cost: 10, pic: sceneSvg('<path d="M2 17 H42 V26 H2 Z" fill="#F0E2BC"/><path d="M2 12 H42 V17 Q32 19 22 17 T2 17 Z" fill="#BFE0EE"/><path d="M12 22 Q15 14 13 8 M13 8 Q8 4 5 9 M13 8 Q18 3 22 8 M13 8 Q12 3 17 3"/><circle cx="34" cy="7" r="3.2" fill="#FFC24A"/>') },
      { id: 'wedding', name: 'Wedding', cost: 15, pic: sceneSvg('<path d="M13 25 V18 H31 V25 Z M16 18 V12.5 H28 V18 Z M19 12.5 V8 H25 V12.5 Z" fill="#fff"/><path d="M2 5 Q12 11 22 5 Q32 11 42 5"/><circle cx="22" cy="5.8" r="1.6" fill="#FF8F7A"/>') },
      { id: 'rooftop', name: 'Rooftop', cost: 20, pic: sceneSvg('<path d="M4 26 V13 H11 V26 M11 26 V6 H19 V26 M19 26 V15 H27 V26 M27 26 V4 H34 V26 M34 26 V12 H40 V26" fill="#D9E6F2"/><path d="M14 10 V12 M14 16 V18 M30 8 V10 M30 14 V16 M23 18 V20" stroke="#E29A1E" stroke-width="2.4"/>') },
      { id: 'moon', name: 'The Moon', need: (s) => Object.values(s.songs).some((q) => q.ranks && q.ranks[4]), how: 'Finish a song on Expert', pic: sceneSvg('<path d="M2 21 Q14 13 26 19 Q34 22 42 17 V26 H2 Z" fill="#EDEBE0"/><circle cx="33" cy="8" r="4.6" fill="#8FB9E3"/><path d="M14 16.5 V7 L21 8.6 L14 11.4" fill="#FF8F7A"/><path d="M6 6 v2.4 M4.8 7.2 h2.4 M24 4 v2.4 M22.8 5.2 h2.4"/>') },
      { id: 'stadium', name: 'Stadium', need: (s) => Object.values(s.rec).some((q) => q.streak >= 100), how: 'Hit 100 in a row', pic: sceneSvg('<path d="M2 15 Q22 21 42 15 V26 H2 Z" fill="#DDE0CB"/><path d="M8 16 V6 M36 16 V6"/><rect x="4" y="3" width="8" height="5" rx="1" fill="#FFC24A"/><rect x="32" y="3" width="8" height="5" rx="1" fill="#FFC24A"/><path d="M8 20.5 h1 M14 21.5 h1 M20 22 h1 M26 22 h1 M32 21.5 h1" stroke-width="2.6"/>') }] }
  ];
  // is this one yours? bought, free, or earned
  const has = (kind, it) => !!st.own[`${kind}:${it.id}`] || it.cost === 0 || !!(it.need && it.need(st));
  const item = (key) => { const [kind, id] = key.split(':'), g = SHOP.find((q) => q.kind === kind), it = g && g.items.find((q) => q.id === id); return it && { kind, id, ...it }; };

  let st = null;
  function load() {
    if (st) return st;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
    if (!st || typeof st !== 'object') st = {};
    // whatever is in the saved data, only plain numbers, known ranks and known looks come out of here (v51): some of it is
    // written into the page, and damaged data must never stop the game from starting
    const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {}), num = (n) => { n = Math.round(+n); return n > 0 && n < 1e12 ? n : 0; };
    const recs = (all) => { const out = {}; for (const [id, r0] of Object.entries(obj(all))) { const r = obj(r0), ranks = {}, fc = {}; for (const lv in LEVEL_NAMES) { if (typeof obj(r.ranks)[lv] === 'string' && /^[SABCD]$/.test(r.ranks[lv])) ranks[lv] = r.ranks[lv]; if (obj(r.fc)[lv] === 'FC' || obj(r.fc)[lv] === 'AP') fc[lv] = r.fc[lv]; } if (/^[a-z]+$/.test(id)) out[id] = { score: num(r.score), streak: num(r.streak), ranks, fc }; } return out; };
    st = obj(st); st.seeds = num(st.seeds); st.refund = num(st.refund); st.rec = recs(st.rec); st.songs = recs(st.songs);
    st.own = obj(st.own); st.wear = obj(st.wear); st.told = obj(st.told);
    if (st.up) { // upgrades bought before v44: hand every seed back, once
      let back = 0; for (const id in OLD_UPGRADES) for (let i = 0; i < (st.up[id] || 0); i++) back += OLD_UPGRADES[id][i] || 0;
      st.seeds += back; if (back) st.refund = back; delete st.up; delete st.looks; delete st.look; save();
    }
    return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode: this run only */ } }
  const better = (a, b) => !b || RANKS.indexOf(a) < RANKS.indexOf(b);
  const recFor = (song) => (load().rec[song] = load().rec[song] || { score: 0, streak: 0, ranks: {}, fc: {} });

  // the rank for one song: s = { p, g, q, m } counts of perfect, good, quick and missed crates
  function rank(s) {
    const n = s.p + s.g + s.q + s.m;
    const acc = n ? (s.p * WORTH.p + s.g * WORTH.g + s.q * WORTH.q) / n : 0;
    const letter = (CUT.find(([a]) => acc >= a) || [0, 'D'])[1];
    const clean = n > 0 && s.m === 0 && !s.drop; // (a hold let go early breaks the streak, so it's no Full Combo either, v49)
    return { letter, acc, fc: clean, ap: clean && s.p === n };
  }
  // a song was finished: rank it, pay its seeds, keep any record. Returns what to show.
  function finishPlay(song, level, s) {
    load();
    const r = rank(s), rec = recFor(song);
    const seeds = SEEDS[r.letter] + (r.fc ? 2 : 0) + (r.ap ? 2 : 0);
    st.seeds += seeds;
    const newRank = better(r.letter, rec.ranks[level]);
    if (newRank) rec.ranks[level] = r.letter;
    if (r.fc && !rec.fc[level]) rec.fc[level] = r.ap ? 'AP' : 'FC'; else if (r.ap) rec.fc[level] = 'AP';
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
  const look = (kind) => { const id = load().wear[kind], l = SHOP.find((g) => g.kind === kind).items, it = l.find((q) => q.id === id); return it && has(kind, it) ? id : l[0].id; };
  // the backdrop for this play: the one worn, or with Mix it up any you have, the lesson's own among them
  function backdrop(lesson, last) {
    const w = look('scene'); if (w === 'lesson') return lesson; if (w !== 'mix') return w;
    const l = SHOP.find((g) => g.kind === 'scene').items.filter((q) => q.id !== 'mix' && has('scene', q)).map((q) => (q.id === 'lesson' ? lesson : q.id)), fresh = l.filter((q) => q !== last);
    return (fresh.length ? fresh : l)[Math.floor(Math.random() * (fresh.length || l.length))];
  }
  // looks earned since the last time anyone asked: told once, on the end card
  function newlyEarned() {
    load(); const out = []; st.told = st.told || {};
    for (const g of SHOP) for (const it of g.items) if (it.need && it.need(st) && !st.told[`${g.kind}:${it.id}`]) { st.told[`${g.kind}:${it.id}`] = 1; out.push(it.name); }
    if (out.length) save(); return out;
  }
  function buy(key) { // buying it puts it on
    const it = item(key); load();
    if (!it || it.need || st.own[key] || st.seeds < it.cost) return false;
    st.seeds -= it.cost; st.own[key] = 1; st.wear[it.kind] = it.id; save(); return true;
  }
  function wear(key) { const it = item(key); load(); if (it && has(it.kind, it)) { st.wear[it.kind] = it.id; save(); } }
  function refundSeen() { if (load().refund) { delete st.refund; save(); } }

  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  // the records line for a song, under the song choice
  function recordsHtml(song) {
    const rec = load().rec[song];
    if (!rec || !rec.score) return '<div class="recs"><small>No records on this lesson yet</small></div>';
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
      const key = `${g.kind}:${it.id}`, have = has(g.kind, it), on = look(g.kind) === it.id;
      return `<button ${have ? 'data-wear' : 'data-buy'}="${key}" class="${on ? 'on' : have ? 'have' : ''}" ${!have && (it.need || st.seeds < it.cost) ? 'disabled' : ''} aria-pressed="${on}">${it.pic}<b>${it.name}</b><small>${on ? 'On' : have ? 'Yours' : it.need ? it.how : `${it.cost} ${ACORN}`}</small></button>`;
    }).join('') + '</div>').join('');
    return `<p class="seeds">${fmt(st.seeds)} ${ACORN} seeds</p>` + (st.refund ? `<p class="refund">Upgrades are gone, so here are your ${st.refund} seeds back.</p>` : '') + rows;
  }

  function addSeeds(n) { load(); st.seeds += n; save(); }
  window.ForestProgress = { backdrop, newlyEarned, songRec, songDone, songScore, addSeeds, load, rank, finishPlay, finishRun, look, buy, wear, refundSeen, recordsHtml, groveHtml, seeds: () => load().seeds, fmt, LEVEL_NAMES };
})();
