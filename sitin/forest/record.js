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

  // ---- what the chart reads: a "tune" acorn on every eighth with a clear hit, its log from the note sounding there ----
  function melody(s) {
    if (s % 2) return null;
    const e = eighth(s); if (e < 0 || hit[e] !== '1') return null;
    return { l: +deg[e], hold: 0, bar: Math.floor(s / 16) % 4 };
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

  // ---- loading: fetch and decode the recording (about 3 MB), once ----
  // Decoded on an OFFLINE context of its own, never the game's live one (2026-12-08: on an iPhone the song never
  // played). Decoding on the live context made it before any tap, so it sat asleep; the first tap then found it "would
  // not wake" and js/audio.js rebuilt it, closing the context the song was decoded on. An offline context needs no tap,
  // and the buffer it makes plays on whatever live context there is, rebuilt or not.
  const diary = (m) => { try { audio().note('song: ' + m); } catch (e) { /* no diary */ } };
  let why = ''; // the last reason the song couldn't load or play, for the game to show
  function decode(ab) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return Promise.reject(new Error('no offline audio'));
    const oc = new OAC(2, 1, 44100);
    return new Promise((res, rej) => {
      const pr = oc.decodeAudioData(ab, res, rej); // older Safari: callbacks only
      if (pr && pr.then) pr.then(res, rej);
    });
  }
  function load(id) {
    const s = pick(id); if (!s) return Promise.resolve(false);
    if (buf && bufFor === s) return Promise.resolve(true);
    if (loading && loading.for === s) return loading.p;
    diary('loading');
    const p = fetch(new URL(s.src, BASE).href)
      .then((r) => { if (!r.ok) throw new Error('download failed (' + r.status + ')'); return r.arrayBuffer(); })
      .then(decode)
      .then((decoded) => {
        if (song === s) { buf = decoded; bufFor = s; }
        diary('ready, ' + Math.round(decoded.duration) + ' s'); why = ''; return true;
      })
      .catch((e) => { why = (e && e.message) || 'could not load'; diary('failed: ' + why); loading = null; return false; });
    loading = { for: s, p };
    return p;
  }

  // ---- playing ----
  // start the recording sounding on the audio clock, at the place the game's timeline (t0) says it should be now
  function sound() {
    const b = bus(); if (!b || !buf || bufFor !== song) return false;
    const c = b.ctx;
    silence(0);
    src = c.createBufferSource(); src.buffer = buf;
    src.loop = true; src.loopStart = beats[loopA]; src.loopEnd = beats[loopB];
    srcGain = c.createGain(); srcGain.gain.value = 0.9;
    src.connect(srcGain); srcGain.connect(b.out);
    const when = Math.max(c.currentTime + 0.03, t0); // the song's top may still be ahead (a fresh start)
    let off = when - t0;
    if (off >= beats[loopB]) off = beats[loopA] + ((off - beats[loopA]) % loopLen);
    try { src.start(when, off); } catch (e) { why = 'could not play: ' + e.message; diary(why); src = null; failT = performance.now(); return false; }
    diary('playing at ' + Math.round(off) + ' s (audio ' + c.state + ')');
    return true;
  }
  function silence(fade) {
    if (!src) return;
    const s = src, g = srcGain; src = null; srcGain = null;
    try {
      const c = g.context, t = c.currentTime;
      g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade);
      s.stop(t + fade + 0.02);
    } catch (e) { /* already stopped */ }
  }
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
    if (useCtx) { seenCt = now(); seenPerf = performance.now() / 1000; }
    const ok = running() && buf && bufFor === song;
    if (ok && !useCtx) setClock(true);
    else if (!ok && useCtx) { silence(0); setClock(false); }
    else if (ok && useCtx && !src && performance.now() - failT > 2000) sound();
    if (!running()) { try { audio().resume(); } catch (e) { /* needs a tap */ } }
  }
  // a fresh audio context (js/audio.js health check): carry on in wall time from where the old one was, until pump
  // moves the song onto the new one
  try {
    audio().onRebuild(() => {
      src = null; srcGain = null;
      if (started && useCtx) { useCtx = false; perf0 = performance.now() / 1000 - (seenCt + (performance.now() / 1000 - seenPerf)); }
    });
  } catch (e) { /* no mixer */ }

  // the game calls start each day: the first call begins the song (one beat from now), later ones leave it playing
  function start(kind, how) {
    pick(how && how.id);
    if (started) return song;
    try { audio().setMusicMode('external'); } catch (e) { /* fine */ }
    started = true;
    useCtx = !!(running() && buf && bufFor === song);
    if (!useCtx) perf0 = performance.now() / 1000;
    t0 = now() + 0.1;
    if (useCtx) sound();
    if (!timer) timer = setInterval(pump, 100);
    return song;
  }
  function stop(mode) {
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
  function note(s, perfect) {
    const m = melody(s); if (!audible() || !m) return false;
    knock(at(s), degMidi(m.l), perfect ? 0.42 : 0.32, perfect);
    return true;
  }
  // a filler acorn: a note of the chord around the song's note there
  function stab(s, perfect, arp) {
    if (!audible() || !song) return false;
    knock(at(s), degMidi(chordAt(s) + (arp || 0)), perfect ? 0.38 : 0.28, perfect);
    return true;
  }
  // the battle's own sounds, on the next 16th: drummers thud low, throwers knock high, an empty log gives a dull tap
  const tickLast = {};
  function tick(kind) {
    if (!audible() || !song) return false;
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
    load, start, stop, now, laneFor, latency, melody, note, stab, tick, stepTime, stepAt, tuneRange, chordAt, phaseAt,
    beatLen, stepLen: () => beatLen() / 4,
    playing: () => started,
    status: () => ({ loaded: !!buf, sounding: !!src, clock: useCtx ? 'audio' : 'wall', why }),
    why: () => why,
    track: () => (started && song ? song.name : ''),
    ready: (id) => { const s = SONGS().find((q) => q.id === id); return !!(s && buf && bufFor === s); },
    queue: () => -1, // no medley: one recording
    songSteps: () => loopK * 4,
    songs: () => SONGS().map((s) => ({ id: s.id, name: s.name })),
    FOLK: [],
    onClockShift: null
  };
  window.ForestRec = api;
})();
