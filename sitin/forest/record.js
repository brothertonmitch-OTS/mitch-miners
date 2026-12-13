// The forest's RECORDING PLAYER (2026-12-08): plays one of the user's own songs (forest/songs/*.js, made on Suno) and
// keeps the game on its beat. The user asked to add their song "as a beat to use", then picked it as a choice on the
// title screen, with a wood knock on every tap.
//
// It answers the same questions as the built-in song player (rig/music.js: now, stepTime, melody, note ...), so
// forest.js plays either one without caring which. The differences:
//  - Time comes from the recording's own beat map, not a fixed tempo: the song speeds up a little, and step s (a 16th)
//    lands a quarter of the way between two measured beats. Nothing drifts, however long a night runs.
//  - The song carries on from day to day (a night lasts under a minute, so restarting each day would only ever play
//    the quiet intro) and goes round again from the start when it ends.
//  - The tune can't be played note by note (it's already in the recording), so a tap knocks on its log: a short wooden
//    note in the song's key, the log's pitch from the note sounding in the song there.
//  - STEMS (2026-12-09): a song with `vocals` comes as two files, the backing and the singing, played together on the
//    same clock. The singing goes through a gate: it sounds while you hit the acorns, a miss shuts it, and your next
//    hit opens it on that acorn's beat (the way Guitar Hero mutes your part). The taps' knocks go quiet, since the
//    voice is the sound of a hit.
(function () {
  'use strict';
  const SONGS = () => window.FOREST_SONGS || [];
  const BASE = document.currentScript ? document.currentScript.src : location.href; // song files sit beside this one
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  let song = null, beats = [], deg = '', hit = '', buf = null, bufFor = null, loading = null;
  let loopA = 0, loopB = 0, loopLen = 0, loopK = 0; // the song repeats from beat loopA to loopB (whole bars)
  let failT = -1e9; // when the recording last failed to start (pump waits a moment before trying again)
  let cdf = []; // per scale degree: the share of the song's notes below it (see pick)
  let started = false, src = null, srcGain = null, t0 = 0; // t0: the clock time of the recording's start
  let vbuf = null, vsrc = null, vGate = null; // the vocal stem, if the song has one, and its gate
  // SOLOS (2026-12-10): a song may have song.solo = { src: its solo instrument's stem (the whole song), parts:
  // [[start, end, 'guitar']] }. That stem plays always, except inside a part, where it goes through the vocal gate:
  // your hits play the solo, a miss silences it. (A rap solo needs no stem: its part names 'rap' and the voice is
  // already gated.) The backing must then leave that instrument out.
  let sbuf = null, ssrc = null;
  let gateOpen = true, shutT = 0;
  // the singing came out of Flow Music about 4 dB under the backing (measured where someone is singing); brought up to
  // about level with it, and the backing down a touch, so you clearly hear the voice drop out on a miss
  const VOX = 1.5, BACK_STEMS = 0.8;
  let useCtx = false, perf0 = 0, timer = null;

  const audio = () => window.MM && window.MM.Audio;
  function bus() { try { return audio().getMusicBus(); } catch (e) { return null; } }
  const running = () => { const b = bus(); return !!(b && b.ctx.state === 'running'); };
  const audible = () => useCtx && running() && audio().isMusicEnabled() && audio().getMusicVolume() > 0.001;
  // the clock: the audio context's when the song is playing on it, otherwise wall time on the same timeline
  function now() { return useCtx ? bus().ctx.currentTime : performance.now() / 1000 - perf0; }
  let seenCt = 0, seenPerf = 0; // the audio clock as last seen moving (pump), to carry on from if it is torn down

  function pick(id) {
    const s = SONGS().find((q) => q.id === id) || SONGS()[0];
    if (!s || s === song) return s;
    song = s;
    beats = s.beats.split(',').map(Number); deg = s.deg; hit = s.hit;
    // loop on whole bars, stopping short of the last bar's ring-out
    loopA = 0; loopB = Math.floor((beats.length - 2) / 4) * 4;
    loopLen = beats[loopB] - beats[loopA]; loopK = loopB - loopA;
    // how much of the song sits at or below each note (its hits only): the logs split the song's notes evenly
    const cnt = Array(s.scale.length).fill(0); let tot = 0;
    for (let e = 0; e < deg.length; e++) if (hit[e] === '1') { cnt[+deg[e]]++; tot++; }
    let acc = 0; cdf = cnt.map((c) => { const mid = (acc + c / 2) / Math.max(1, tot); acc += c; return mid; });
    // SWIPE CRATES (2026-12-09; the user: "keep the swipe notes relatively rare (5-9 per song)"): 7 a song, spread
    // evenly through it, each on a sung syllable that starts a phrase (2 beats of rest before it) on a beat (so
    // Beginner gets them too) and is not a held note
    swipes = new Set();
    const N = loopB * 2, cand = [];
    // FEWER HOLDS (2026-12-10; the user: "too many long hold notes"): a hold crate only for a syllable sung 2 beats or
    // more, and at most one every 4 bars (was any 1.5-beat note: up to 39 a song, now 2-13)
    holds = new Set(); let lastH = -1e9;
    for (let e = 0; e < N; e += 2) if (hit[e] === '1' && heldFor(e) >= HOLD_MIN && e - lastH >= HOLD_GAP) { holds.add(e); lastH = e; }
    for (let e = 4; e < N; e += 2) if (hit[e] === '1' && heldFor(e) < HOLD_MIN && !/1/.test(hit.slice(e - 4, e))) cand.push(e);
    for (let i = 0; i < SWIPES && cand.length; i++) {
      const want = ((i + 0.5) / SWIPES) * N;
      let bi = 0; for (let j = 1; j < cand.length; j++) if (Math.abs(cand[j] - want) < Math.abs(cand[bi] - want)) bi = j;
      swipes.add(cand.splice(bi, 1)[0]);
    }
    return s;
  }

  // ---- the beat map: a beat number (any real number) <-> seconds into the recording ----
  function beatSec(b) {
    let loops = 0;
    if (b >= loopB) { loops = Math.floor((b - loopA) / loopK); b -= loops * loopK; }
    const i = Math.floor(b);
    if (i < 0) return beats[0] + b * (beats[1] - beats[0]);
    const lenAt = beats[i + 1] - beats[i];
    return beats[i] + (b - i) * lenAt + loops * loopLen;
  }
  function secBeat(sec) {
    let loops = 0;
    if (sec >= beats[loopB]) { loops = Math.floor((sec - beats[loopA]) / loopLen); sec -= loops * loopLen; }
    if (sec < beats[0]) return (sec - beats[0]) / (beats[1] - beats[0]);
    let lo = 0, hi = loopB; // binary search for the beat before sec
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= sec) lo = m; else hi = m; }
    return lo + (sec - beats[lo]) / (beats[lo + 1] - beats[lo]) + loops * loopK;
  }
  const stepTime = (s) => t0 + beatSec(s / 4);
  const stepAt = (t) => secBeat(t - t0) * 4;
  const beatLen = () => { const b = Math.max(0, secBeat(now() - t0)); return beatSec(b + 1) - beatSec(b); };
  // the eighth note a step falls in (wrapped into the loop), or -1 before the song starts
  function eighth(s) {
    let b = s / 4; if (b < 0) return -1;
    if (b >= loopB) b = loopA + ((b - loopA) % loopK);
    return Math.floor(b * 2);
  }

  // HOLD CRATES (2026-12-09): the song file's hold string (songs/tools/holds.js) says how long each sung syllable lasts
  // NO SWIPES (2026-12-10; the user: "i do not like the swipe"): SWIPES 0 (was 7); the swipe code stays in case
  const HOLD_MIN = 4, HOLD_GAP = 32, SWIPES = 0;
  let swipes = new Set(), holds = new Set();
  const heldFor = (e) => (song && song.hold ? +song.hold[e] || 0 : 0);
  // ---- what the chart reads: a "tune" acorn on every eighth with a clear hit, its log from the note sounding there ----
  function melody(s) {
    if (s % 2) return null;
    const e = eighth(s); if (e < 0 || hit[e] !== '1') return null;
    // hold: how many eighths the syllable keeps sounding after it starts (3 or more: a hold crate); swipe: a swipe crate
    const h = heldFor(e);
    return { l: +deg[e], hold: holds.has(e) ? h : 0, swipe: swipes.has(e), bar: Math.floor(s / 16) % 4 };
  }
  const tuneRange = () => ({ lo: 0, hi: 6 });
  // which log a note goes on. The song keeps to a few notes (mostly F and C), so splitting the logs by pitch piled
  // most acorns on the middle log; this splits them by how much of the song each note takes, so every log gets a share,
  // still low notes left and high notes right.
  function laneFor(d, logs) {
    const n = cdf.length || 7, k = ((Math.round(d) % n) + n) % n;
    return Math.min(logs - 1, Math.floor((cdf[k] == null ? k / n : cdf[k]) * logs));
  }
  const chordAt = (s) => { const e = eighth(s - (s % 2)); return e < 0 ? 0 : +deg[e]; };
  function phaseAt(t) { const b = secBeat(t - t0); const p = b % 1; return p < 0 ? p + 1 : p; }

  // ---- loading: download the recording (about 3 MB) early, decode it on the game's live audio after a tap ----
  // (2026-12-08, two tries on an iPhone.) 1: decoding as the page opened made the live audio before any tap; asleep,
  // it was rebuilt on the first tap ("would not wake", js/audio.js), closing what the song was decoded on. 2: decoding
  // on an offline context of its own played in Chrome, but the iPhone stayed silent. So: download as early as you
  // like (preload, no audio needed), and decode on the live audio once Start's tap has made it (load). If the audio is
  // rebuilt mid-game, pump decodes the downloaded copy again on the new one.
  const diary = (m) => { try { audio().note('song: ' + m); } catch (e) { /* no diary */ } };
  let why = ''; // the last reason the song couldn't load or play, for the game to show
  let bytes = null, bytesFor = null, fetching = null, bufCtx = null, decoding = null;
  const liveCtx = () => { try { return audio().ctx(); } catch (e) { return null; } }; // never makes one
  function download(s) {
    if (bytes && bytesFor === s) return Promise.resolve(bytes);
    if (fetching && fetching.for === s) return fetching.p;
    diary('downloading');
    // the recording, and its vocal stem if it has one: bytes is a list, [backing] or [backing, vocals]
    const get = (u) => fetch(new URL(u, BASE).href).then((r) => { if (!r.ok) throw new Error('download failed (' + r.status + ')'); return r.arrayBuffer(); });
    const p = Promise.all([s.src].concat(s.vocals ? [s.vocals] : [], s.solo && s.solo.src ? [s.solo.src] : []).map(get))
      .then((abs) => { bytes = abs; bytesFor = s; diary('downloaded ' + Math.round(abs.reduce((a, x) => a + x.byteLength, 0) / 1024) + ' KB'); return abs; })
      .catch((e) => { fetching = null; throw e; });
    fetching = { for: s, p };
    return p;
  }
  function preload(id) { const s = pick(id); if (s) download(s).catch((e) => { why = e.message; diary('failed: ' + why); }); }
  // decode on the live audio (made by the tap that called unlock): resolves true once the song can play
  function load(id) {
    const s = pick(id); if (!s) return Promise.resolve(false);
    const c = liveCtx(); if (!c) { why = 'no sound on this device'; return Promise.resolve(false); }
    if (buf && bufFor === s && bufCtx === c) return Promise.resolve(true);
    if (decoding && decoding.for === s && decoding.ctx === c) return decoding.p;
    const one = (ab) => new Promise((res, rej) => {
      const pr = c.decodeAudioData(ab.slice(0), res, rej); // a copy: decoding empties it. Older Safari: callbacks only
      if (pr && pr.then) pr.then(res, rej);
    });
    const p = download(s)
      .then((abs) => {
        diary('decoding (audio ' + c.state + ')');
        // one after the other, not both at once: easier on a phone's memory
        return abs.reduce((chain, ab) => chain.then((done) => one(ab).then((d) => done.concat([d]))), Promise.resolve([]));
      })
      .then((decoded) => {
        decoding = null;
        if (song === s) { buf = decoded[0]; vbuf = s.vocals ? decoded[1] || null : null; sbuf = s.solo && s.solo.src ? decoded[decoded.length - 1] : null; bufFor = s; bufCtx = c; }
        diary('ready, ' + Math.round(decoded[0].duration) + ' s' + (decoded[1] ? ' + vocals' : '')); why = ''; return true;
      })
      .catch((e) => { decoding = null; failT = performance.now(); why = (e && e.message) || 'could not decode'; diary('failed: ' + why); return false; });
    decoding = { for: s, ctx: c, p };
    return p;
  }

  // ---- playing ----
  // start the recording sounding on the audio clock, at the place the game's timeline (t0) says it should be now
  // MUFFLE (2026-12-09, the user picked it so they needn't look up to see the LT's health): 0 = clear, 1 = through a
  // wall. Set every frame by the game; eased so it never clicks.
  let muf = null, mufAmt = 0;
  const mufHz = (a) => 20000 * Math.pow(500 / 20000, clamp01(a)); // 20 kHz (open) down to 500 Hz
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  function muffle(a) {
    a = clamp01(a); if (Math.abs(a - mufAmt) < 0.01 && muf) return; mufAmt = a;
    try { if (muf) muf.frequency.setTargetAtTime(mufHz(a), muf.context.currentTime, 0.15); } catch (e) { /* fine */ }
  }
  function sound() {
    const b = bus(); if (!b || !buf || bufFor !== song) return false;
    const c = b.ctx;
    silence(0);
    src = c.createBufferSource(); src.buffer = buf;
    src.loop = true; src.loopStart = beats[loopA]; src.loopEnd = beats[loopB];
    srcGain = c.createGain(); srcGain.gain.value = vbuf && song.vocals ? BACK_STEMS : 0.9;
    // through a low-pass filter: wide open normally, closing in when the LT is hurt (muffle), like the song heard
    // through a wall
    muf = c.createBiquadFilter(); muf.type = 'lowpass'; muf.Q.value = 0.9; muf.frequency.value = mufHz(mufAmt);
    src.connect(srcGain); srcGain.connect(muf); muf.connect(b.out);
    const when = Math.max(c.currentTime + 0.03, t0); // the song's top may still be ahead (a fresh start)
    let off = when - t0;
    if (off >= beats[loopB]) off = beats[loopA] + ((off - beats[loopA]) % loopLen);
    try { src.start(when, off); } catch (e) { why = 'could not play: ' + e.message; diary(why); src = null; failT = performance.now(); return false; }
    if (vbuf && song.vocals) { // the singing, on the same clock and loop, through its gate into the same volume
      vsrc = c.createBufferSource(); vsrc.buffer = vbuf;
      vsrc.loop = true; vsrc.loopStart = beats[loopA]; vsrc.loopEnd = beats[loopB];
      vGate = c.createGain(); vGate.gain.value = gateOpen ? VOX : 0;
      vsrc.connect(vGate); vGate.connect(srcGain);
      try { vsrc.start(when, off); } catch (e) { vsrc = null; vGate = null; }
    }
    if (sbuf && vGate && song.solo) { // the solo instrument: open, or through the vocal gate inside its parts
      ssrc = c.createBufferSource(); ssrc.buffer = sbuf;
      const open = c.createGain(), gated = c.createGain();
      ssrc.connect(open); open.connect(srcGain); ssrc.connect(gated); gated.connect(vGate);
      const at = (x) => when + (x - off); // song time -> audio time, for this pass through the song
      open.gain.setValueAtTime(1, c.currentTime); gated.gain.setValueAtTime(0, c.currentTime);
      for (const [a, b2] of song.solo.parts || []) {
        if (b2 <= off) continue;
        const ta = Math.max(c.currentTime, at(a)), tb = at(b2);
        open.gain.setValueAtTime(0, ta); gated.gain.setValueAtTime(1 / VOX, ta); // through the gate (which adds VOX)
        open.gain.setValueAtTime(1, tb); gated.gain.setValueAtTime(0, tb);
      }
      try { ssrc.start(when, off); } catch (e) { ssrc = null; }
    }
    diary('playing at ' + Math.round(off) + ' s (audio ' + c.state + ')' + (vsrc ? ' + vocals' : ''));
    return true;
  }
  function silence(fade) {
    if (!src) return;
    const s = src, v = vsrc, g = srcGain, so = ssrc; src = null; vsrc = null; vGate = null; srcGain = null; ssrc = null;
    try {
      const c = g.context, t = c.currentTime;
      g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade);
      s.stop(t + fade + 0.02);
      if (v) v.stop(t + fade + 0.02);
      if (so) so.stop(t + fade + 0.02);
    } catch (e) { /* already stopped */ }
  }
  // ---- the vocal gate: open from time t (a hit, on its acorn's beat), or shut now (a miss) ----
  function gate(open, t) {
    if (!open) shutT = performance.now();
    gateOpen = open;
    if (!vGate) return;
    try {
      const g = vGate.gain, c = vGate.context, nowT = c.currentTime;
      if (!open || !(t > nowT + 0.005)) { // now: drop anything waiting, carry on from where the gain is
        g.cancelScheduledValues(0); g.setValueAtTime(g.value, nowT);
        g.setTargetAtTime(open ? VOX : 0, nowT, open ? 0.008 : 0.03);
      } else g.setTargetAtTime(VOX, t, 0.008); // an early tap: the voice comes in on the beat
    } catch (e) { /* no gate */ }
  }
  // a missed acorn: the singer drops out until the next hit
  function missed() { if (song && song.vocals) gate(false); }
  // move the game's clock between wall time and the audio clock without the song's timeline jumping (forest.js shifts
  // its acorns by the same amount through onClockShift)
  function setClock(ctxOn) {
    if (ctxOn === useCtx) return;
    const before = now();
    useCtx = ctxOn;
    if (!useCtx) perf0 = performance.now() / 1000 - before;
    const after = now(); const sh = after - before;
    t0 += sh;
    if (sh && api.onClockShift) { try { api.onClockShift(sh); } catch (e) { /* fine */ } }
    if (useCtx) sound();
  }
  // every so often: follow the audio as it wakes, sleeps or is rebuilt (iPhones suspend it; see js/audio.js)
  function pump() {
    if (!started) return;
    if (performance.now() - releasedT < 600) return; // just let go of a pause: give the audio a moment to wake
    if (useCtx) { seenCt = now(); seenPerf = performance.now() / 1000; }
    const c = liveCtx();
    const ok = running() && buf && bufFor === song && bufCtx === c;
    if (!ok && c && bytes && bytesFor === song && !decoding && performance.now() - failT > 2000) load(song.id); // rebuilt audio: decode the song again on it
    if (ok && !useCtx) setClock(true);
    else if (!ok && useCtx) { silence(0); setClock(false); }
    else if (ok && useCtx && !src && performance.now() - failT > 2000) sound();
    // nothing to hit for a while (between nights, or a long rest): let the singer back in
    if (!gateOpen && performance.now() - shutT > 5000) gate(true);
    if (!running()) { try { audio().resume(); } catch (e) { /* needs a tap */ } }
  }
  // a fresh audio context (js/audio.js health check): carry on in wall time from where the old one was, until pump
  // moves the song onto the new one
  try {
    audio().onRebuild(() => {
      src = null; vsrc = null; vGate = null; srcGain = null; ssrc = null;
      if (started && useCtx) { useCtx = false; perf0 = performance.now() / 1000 - (seenCt + (performance.now() / 1000 - seenPerf)); }
    });
  } catch (e) { /* no mixer */ }

  // v43: lesson songs count as "sound should be coming out" for the iPhone silent-audio check too (js/audio.js checkHealth;
  // only the built-in player told it so, so a lesson song that went silent was never noticed)
  // Not where the backing itself is silent: Herr Clausewitz opens on 6.7 s of talking alone, and with the singer shut off by
  // a miss that is real silence, not broken audio. loud: one flag per quarter second of the backing, made when it decodes.
  let loud = null, loudFor = null;
  function loudNow() {
    if (loudFor !== buf) {
      loudFor = buf; loud = [];
      const x = buf.getChannelData(0), n = Math.floor(buf.sampleRate / 4);
      for (let i = 0; i < x.length; i += n) { let pk = 0; for (let j = i; j < i + n && j < x.length; j += 16) pk = Math.max(pk, Math.abs(x[j])); loud.push(pk > 0.002); }
    }
    let sec = now() - t0; if (sec < 0) return false;
    if (sec >= beats[loopB]) sec = beats[loopA] + ((sec - beats[loopA]) % loopLen);
    return !!loud[Math.floor(sec * 4)];
  }
  try {
    const was = audio().expect;
    audio().expect = () => (started && !heldAt && !!src && audible() && loudNow()) || !!(was && was());
  } catch (e) { /* no mixer */ }

  // the game calls start each day: the first call begins the song (one beat from now), later ones leave it playing
  function start(kind, how) {
    pick(how && how.id);
    if (started) return song;
    try { audio().setMusicMode('external'); } catch (e) { /* fine */ }
    started = true; gateOpen = true;
    useCtx = !!(running() && buf && bufFor === song && bufCtx === liveCtx());
    if (!useCtx) perf0 = performance.now() / 1000;
    t0 = now() + 0.1;
    if (useCtx) sound();
    if (!timer) timer = setInterval(pump, 100);
    return song;
  }
  // a PAUSE (2026-12-08): stop following the audio and let the clock stand (js/audio.js's hold suspends the audio
  // context, which stops its time and the recording with it; on wall time, the time held is taken off on release)
  let heldAt = 0, releasedT = -1e9;
  function hold(on) {
    if (on) { if (heldAt) return; heldAt = performance.now() / 1000; if (timer) { clearInterval(timer); timer = null; } return; }
    if (!heldAt) return;
    if (!useCtx) perf0 += performance.now() / 1000 - heldAt;
    heldAt = 0; releasedT = performance.now(); seenCt = now(); seenPerf = performance.now() / 1000;
    if (started && !timer) timer = setInterval(pump, 100);
  }
  function stop(mode) {
    heldAt = 0;
    started = false; silence(0.4);
    if (timer) { clearInterval(timer); timer = null; }
    try { audio().setMusicMode(mode || 'menu'); } catch (e) { /* fine */ }
  }

  // ---- the wood knock ----
  let noise = null;
  function noiseBuf(c) {
    if (noise && noise.sampleRate === c.sampleRate) return noise;
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.05), c.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  }
  // a short wooden note: a sine body that drops onto its pitch, a ringing partial four times up (how wood bars
  // sound), and a little click of the stick. bright: the PERFECT sparkle.
  function knock(t, midi, vol, bright) {
    const b = bus(); if (!b) return;
    const c = b.ctx, out = b.out, f = hz(midi);
    const env = (g, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); };
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * 1.04, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.025);
    env(g, vol, 0.22); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.25);
    const o2 = c.createOscillator(), g2 = c.createGain();
    o2.type = 'sine'; o2.frequency.value = f * 3.95;
    env(g2, vol * (bright ? 0.35 : 0.18), bright ? 0.12 : 0.06); o2.connect(g2); g2.connect(out); o2.start(t); o2.stop(t + 0.15);
    const n = c.createBufferSource(), bp = c.createBiquadFilter(), gn = c.createGain();
    n.buffer = noiseBuf(c); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.4;
    env(gn, vol * 0.5, 0.02); n.connect(bp); bp.connect(gn); gn.connect(out); n.start(t); n.stop(t + 0.03);
  }
  // a scale degree (any octave) of the song's key as a midi note, around the song's middle register
  const degMidi = (d) => { const sc = song.scale, n = sc.length, o = Math.floor(d / n); return song.tonic + sc[((d % n) + n) % n] + 12 * o; };
  const at = (s) => Math.max(bus().ctx.currentTime + 0.004, stepTime(s));
  // a tap on a tune acorn: its log's note, on its step (an early tap waits for the beat, a late one sounds at once)
  // (with a vocal stem the hit opens the singer, and the knock is only a soft tick under the voice)
  // NO DING ON LESSON SONGS (2026-12-09, the user picked "No ding, just the song"): with a vocal stem a hit only
  // opens the singer; no wooden note, no knocks for drummers, throws or empty taps. A song with no vocal stem keeps them.
  const quiet = () => !!(song && song.vocals);
  const soft = () => (song && song.vocals ? 0.35 : 1);
  // SOFT DRUM TAP (2026-12-09, the user picked it): on lesson songs a hit is a quiet rimshot/woodblock on the beat,
  // no pitch so it never clashes with the singer. PERFECT is a little louder and crisper. Misses stay silent.
  // DEEPER (v30; the user: "too clickey and not enough bass"): now a low tom/kick thump that drops from 170 to 70 Hz,
  // with a quieter octave-up partial so a phone speaker (little below ~150 Hz) still carries the punch, and only a
  // soft, dark tap of the stick. PERFECT hits a little harder.
  function drumTap(t, perfect) {
    const b = bus(); if (!b) return;
    const c = b.ctx, out = b.out, v = perfect ? 0.55 : 0.42;
    const env = (g, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); };
    // the drum's body: a sine that drops in pitch, like a kick or a floor tom
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    env(g, v, 0.2); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.22);
    // the same drop an octave up, quieter: what a phone speaker can play of it
    const o2 = c.createOscillator(), g2 = c.createGain();
    o2.type = 'sine'; o2.frequency.setValueAtTime(340, t); o2.frequency.exponentialRampToValueAtTime(140, t + 0.07);
    env(g2, v * 0.35, 0.1); o2.connect(g2); g2.connect(out); o2.start(t); o2.stop(t + 0.12);
    // the beater: a short, dark thud of noise (lowpassed, so no click)
    const n = c.createBufferSource(), lp = c.createBiquadFilter(), gn = c.createGain();
    n.buffer = noiseBuf(c); lp.type = 'lowpass'; lp.frequency.value = perfect ? 1400 : 900;
    env(gn, v * 0.25, 0.025); n.connect(lp); lp.connect(gn); gn.connect(out); n.start(t); n.stop(t + 0.04);
  }
  // A CLAP, AT THE TAP (2026-12-10; the user: the drum "still sounds off"). Two reasons it did: it waited for the
  // beat, so a tap up to 0.4 s early heard its sound late, and a low thump on the beat fought each song's own kick.
  // Now a hit is a hand clap (three tiny flams of filtered noise and a short room tail, mid-range, above the kick and
  // below the hi-hats) played the moment you tap; the singer still comes in on the beat. drumTap is kept, unused.
  function clap(t, perfect) {
    const b = bus(); if (!b) return;
    const c = b.ctx, out = b.out, v = perfect ? 0.5 : 0.38;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = perfect ? 1500 : 1200; bp.Q.value = 0.9;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    for (const [dt, pk] of [[0, 1], [0.011, 0.8], [0.022, 0.9]]) { // the flams: hands never meet all at once
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.linearRampToValueAtTime(v * pk, t + dt + 0.001); g.gain.exponentialRampToValueAtTime(v * 0.08, t + dt + 0.009);
    }
    g.gain.setValueAtTime(v * 0.5, t + 0.031); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); // the tail
    const n = c.createBufferSource(); n.buffer = clapBuf(c); n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.16);
  }
  let clapNoise = null;
  function clapBuf(c) {
    if (clapNoise && clapNoise.sampleRate === c.sampleRate) return clapNoise;
    clapNoise = c.createBuffer(1, Math.floor(c.sampleRate * 0.17), c.sampleRate);
    const d = clapNoise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return clapNoise;
  }
  const nowT = () => bus().ctx.currentTime + 0.002;
  // lead: the note you tapped (false: a quick note riding along with it). ONE CLAP A TAP (2026-12-10): the riders
  // used to clap too, all at once, so a tap that carried quick notes sounded like a pile of claps
  function note(s, perfect, lead) {
    const m = melody(s); if (!audible() || !m) return false;
    gate(true, at(s));
    if (quiet()) { if (lead !== false) clap(nowT(), perfect); return true; }
    knock(at(s), degMidi(m.l), (perfect ? 0.42 : 0.32) * soft(), perfect);
    return true;
  }
  // a filler acorn: a note of the chord around the song's note there
  function stab(s, perfect, arp) {
    if (!audible() || !song) return false;
    gate(true, at(s));
    if (quiet()) { clap(nowT(), perfect); return true; }
    knock(at(s), degMidi(chordAt(s) + (arp || 0)), (perfect ? 0.38 : 0.28) * soft(), perfect);
    return true;
  }
  // the battle's own sounds, on the next 16th: drummers thud low, throwers knock high, an empty log gives a dull tap
  const tickLast = {};
  function tick(kind) {
    if (!audible() || !song) return false;
    if (quiet()) return true;
    const k = Math.ceil(stepAt(now()) + 0.02);
    if (tickLast[kind] === k) return true;
    tickLast[kind] = k;
    const t = Math.max(bus().ctx.currentTime + 0.002, stepTime(k)), root = chordAt(k);
    if (kind === 'thud') knock(t, degMidi(root) - 12, 0.3, false);
    else if (kind === 'pluck') knock(t, degMidi(root + [0, 2, 4, 7][k % 4]) + 12, 0.1, false);
    else if (kind === 'tap') knock(t, degMidi(root) - 5, 0.12, false);
    return true;
  }
  function latency() {
    if (!audible()) return 0;
    const c = bus().ctx;
    return Math.max(0, Math.min(0.5, (c.outputLatency || 0) + (c.baseLatency || 0)));
  }

  const api = {
    load, start, stop, hold, muffle, now, laneFor, latency, melody, note, stab, tick, stepTime, stepAt, tuneRange, chordAt, phaseAt, missed,
    vocalsOn: () => !!(vsrc && gateOpen),
    beatLen, stepLen: () => beatLen() / 4,
    playing: () => started,
    songStart: () => t0, // the clock time of the song's 0:00 (the clock itself never starts again between songs)
    status: () => ({ loaded: !!buf, vocals: !!vbuf, sounding: !!src, singing: !!vsrc, gate: gateOpen, clock: useCtx ? 'audio' : 'wall', why }),
    why: () => why,
    track: () => (started && song ? song.name : ''),
    ready: (id) => { const s = SONGS().find((q) => q.id === id); return !!(s && buf && bufFor === s && bufCtx && bufCtx === liveCtx()); },
    preload,
    queue: () => -1, // no medley: one recording
    songSteps: () => loopK * 4,
    songs: () => SONGS().map((s) => ({ id: s.id, name: s.name, lesson: s.lesson, group: s.group, solo: s.solo })),
    FOLK: [],
    onClockShift: null
  };
  window.ForestRec = api;
})();
