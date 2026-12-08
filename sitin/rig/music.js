// Salvage Rig music: a small library of generated tracks with a precise beat clock.
// Notes are scheduled ahead on the AudioContext clock (not setInterval), so the game can line its
// PERFECT moments up with the beat. Plays through the shared mixer in js/audio.js (getMusicBus),
// so the music volume/mute settings still apply. The beat clock keeps running with music muted.
(function () {
  'use strict';
  const MIN = [0, 2, 3, 5, 7, 8, 10]; // natural minor
  const DOR = [0, 2, 3, 5, 7, 9, 10]; // dorian
  const MAJ = [0, 2, 4, 5, 7, 9, 11];
  const PEN = [0, 3, 5, 7, 10, 12, 15]; // minor pentatonic (7 entries so degrees wrap the same way)
  // Track format:
  //   key: MIDI root, scale, prog: chord root per bar (scale degree), 4 bars loop
  //   drums: 16-step strings per voice (x = hit, o = soft hit)
  //   bass: 16 tokens per bar: a scale step above the chord root, 'o' = root an octave up, '.' = rest
  //   lead: 64 tokens (4 bars) of scale degrees from the key (may be negative or above 7), '.' = rest
  //   leadB: optional second phrase (played every other loop)
  //   '~' in a lead holds the note before it for another 16th (so hooks can sing)
  //   a lead degree can end in s (sharp) or f (flat) for notes outside the scale: '3s', '1f'
  const T = (o) => o;
  const TRACKS = [
    T({ id: 'pop', name: 'Pickaxe Pop', bpm: 120, key: 60, scale: MAJ, prog: [0, 4, 5, 3],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '....x.......x...' },
      bass: '0 . 0 o . 0 0 . 0 . 0 o . 0 4 .', bassWave: 'square',
      arp: true,
      lead: '4 . 4 . 5 . 4 . 2 ~ ~ . 0 . 2 . 4 ~ ~ . . . . . 2 . 1 . 0 ~ ~ . 4 . 4 . 5 . 4 . 7 ~ ~ . 6 . 5 . 4 ~ ~ ~ ~ ~ . . . . . . . . . .',
      leadB: '7 . 7 . 9 . 7 . 6 ~ 4 . 6 ~ 7 . 4 ~ ~ ~ . . 2 . 4 . 5 . 4 . 2 . 7 . 7 . 9 . 11 . 9 ~ 7 . 6 ~ 7 . 9 ~ ~ ~ 7 ~ ~ ~ . . . . . . . .',
      leadWave: 'square' }),
    T({ id: 'swing', name: 'Lantern Swing', bpm: 96, key: 57, scale: DOR, prog: [0, 3, 0, 4],
      drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . 0 . 4 o . 0 . . 0 . 3 4 .', bassWave: 'square',
      lead: '0 . 2 3 . 4 . . 7 . 4 . . 3 2 . 0 ~ ~ . . . . . . . 0 . 2 . 3 . 4 . 3 2 . 0 . . -2 . 0 . . 2 3 . 2 ~ ~ ~ ~ . . . . . . . . . . .',
      leadB: '7 . 7 6 . 4 . . 7 . 9 . . 7 6 . 4 ~ ~ . . . . . 3 . 4 . 6 . 7 . 9 . 7 6 . 4 . . 3 . 4 . . 2 0 . 0 ~ ~ ~ ~ ~ . . . . . . . . . .',
      leadWave: 'triangle' }),
    T({ id: 'geyser', name: 'Geyser Bounce', bpm: 132, key: 55, scale: MIN, prog: [0, 5, 3, 6],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '....x.......x...' },
      bass: '0 0 o 0 0 0 o 0 0 0 o 0 0 0 o 0', bassWave: 'sawtooth',
      lead: '7 . 7 . 0 . 7 . 6 . 4 . 3 . 4 . 7 . 7 . 0 . 7 . 9 ~ ~ . 8 . 7 . 7 . 7 . 0 . 7 . 6 . 4 . 3 . 2 . 0 ~ ~ ~ . . . . 4 . 3 . 2 . 1 .',
      leadB: '11 ~ ~ . 10 . 9 . 10 ~ ~ . 9 . 7 . 9 ~ ~ . 8 . 7 . 8 ~ ~ . 7 . 5 . 7 ~ 8 . 9 ~ 10 . 11 . 12 . 11 . 10 . 11 ~ ~ ~ ~ ~ ~ ~ . . . . . . . .',
      leadWave: 'sawtooth' }),
    T({ id: 'starlit', name: 'Starlit Shaft', bpm: 100, key: 54, scale: PEN, prog: [0, 0, 2, 1],
      drums: { k: 'x.......x.x.....', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . . . 0 . 2 . 0 . . . 0 . 1 .', bassWave: 'triangle',
      arp: true, pad: true,
      lead: '2 . 3 . 4 ~ 3 . 2 . 1 . 2 ~ ~ . 1 . 0 . 1 ~ ~ . . . . . . . . . 2 . 3 . 4 ~ 5 . 6 ~ 5 . 4 ~ ~ . 3 ~ ~ ~ ~ ~ ~ . . . . . . . . .',
      leadB: '5 . 5 . 6 ~ 5 . 4 . 3 . 4 ~ ~ . 3 . 2 . 1 ~ ~ . 0 . 1 . 2 . . . 5 . 5 . 6 ~ 7 . 8 ~ 7 . 6 ~ ~ . 5 ~ ~ ~ ~ ~ ~ ~ . . . . . . . .',
      leadWave: 'triangle' }),
    T({ id: 'neon', name: 'Neon Drill', bpm: 110, key: 57, scale: MIN, prog: [0, 5, 2, 6],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 0 o 0 0 0 o 0 0 0 o 0 0 0 o 0', bassWave: 'sawtooth',
      arp: true,
      lead: '4 . . 2 0 . 1 2 . . . . . . . . 5 . . 4 2 . . . . . . . . . . . 6 . 4 . 2 . 3 4 . . . . . . . . 3 . 1 . -1 . 1 . . . . . . . . .',
      leadB: '7 . . 6 4 . 5 6 . . . . . . . . 8 . 7 . 5 . 4 . . . . . . . . . 6 . 7 . 8 . 9 . 8 . 7 . 6 . 4 . 3 . 4 . 3 . 1 . . . 0 . . .',
      leadWave: 'sawtooth' }),
    T({ id: 'rush', name: 'Ore Rush', bpm: 128, key: 62, scale: MAJ, prog: [0, 4, 5, 3],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . 0 o . 0 4 . 0 . 0 o . 0 4 .', bassWave: 'square',
      lead: '7 . 9 . 11 . 9 7 . . 4 . 7 . . . 8 . 7 . 6 . 4 . 6 . . . . . . . 7 . 9 . 10 . 11 . 12 . 11 . 9 . 7 . 6 . 7 . 8 . 6 . 4 . 2 . . . . .',
      leadB: '11 . 11 9 . 7 9 . 11 . . . 7 . . . 10 . 10 8 . 6 8 . 10 . . . . . . . 12 . 11 . 9 . 7 . 8 . 9 . 11 . . . 9 . 7 . 6 . 4 . 7 . . . . . . .',
      leadWave: 'square' }),
    T({ id: 'core', name: 'Deep Core', bpm: 124, key: 50, scale: MIN, prog: [0, 0, 5, 4],
      drums: { k: 'x...x...x...x...', s: '........x.......', h: '..x...x...x...xo', c: '....x.......x...' },
      bass: '0 0 0 0 0 0 0 0 0 0 0 0 0 0 2 1', bassWave: 'sawtooth',
      lead: '. . . . 7 . . . . . 6 . 7 . . . . . . . . . . . 9 . 8 . 7 . . . . . . . 7 . . . . . 6 . 4 . . . . . . . . . . . 3 . 4 . 2 . . .',
      leadWave: 'triangle', pad: true }),
    T({ id: 'funk', name: 'Rust Funk', bpm: 104, key: 52, scale: DOR, prog: [0, 3, 0, 4],
      drums: { k: 'x.....x...x.....', s: '....x.......x..o', h: 'xxxxxxxxxxxxxxxx', c: '' },
      bass: '0 . . 0 . . o . . 0 . 4 . 3 1 .', bassWave: 'square',
      lead: '4 . 4 . . 6 . 7 . . . . . . . . 7 . 6 . 4 . 3 . 4 . . . . . . . 4 . 4 . . 6 . 7 . . 9 . 8 . 7 . 6 . 7 . 6 . 4 . 3 . 4 . . . . .',
      leadWave: 'triangle' }),
    T({ id: 'crystal', name: 'Crystal Run', bpm: 87, key: 54, scale: MIN, prog: [0, 5, 3, 4],
      drums: { k: 'x.........x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '' },
      bass: '0 . . . . . . 0 . . 0 . . . . .', bassWave: 'sine',
      arp: true, pad: true,
      lead: '7 . . . 9 . . . 10 . . . 9 . 7 . 5 . . . 7 . . . 4 . . . . . . . 7 . . . 9 . . . 10 . . . 12 . 11 . 10 . . . 9 . . . 7 . . . . . . .',
      leadWave: 'triangle' }),
    T({ id: 'magma', name: 'Magma Groove', bpm: 116, key: 52, scale: PEN, prog: [0, 0, 2, 1],
      drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: '..x...x...x...x.', c: '', t: '..............xx' },
      bass: '0 . 0 1 . 0 2 . 0 . 0 1 . 3 2 1', bassWave: 'sawtooth',
      lead: '0 . 1 . 2 . 1 0 . . . . . . . . 2 . 3 . 4 . 3 2 . . 1 . 0 . . . 4 . 4 3 . 2 . 1 . . 2 . 3 . 4 . 5 . 4 . 3 . 2 . 1 . 0 . . . . .',
      leadWave: 'square' }),
    // Tree's Company songs
    T({ id: 'drumcircle', name: 'Drum Circle', bpm: 108, key: 57, scale: DOR, prog: [0, 3, 0, 4],
      drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '', t: 'x.x...x.xx..x.x.' },
      bass: '0 . 0 . 4 . 0 o . 0 . 4 3 . 2 .', bassWave: 'square',
      lead: '0 . 2 . 3 . 4 ~ 4 . 3 . 2 . 0 . 2 . 3 . 4 . 6 ~ ~ . 4 . 3 . . . 0 . 2 . 3 . 4 ~ 4 . 6 . 7 ~ 6 . 4 ~ ~ . 3 . 2 . 0 ~ ~ ~ . . . .',
      leadB: '7 . 7 . 6 . 4 . 6 ~ 4 . 3 . 4 . 6 . 4 . 3 . 2 ~ ~ . 0 . 2 . . . 7 . 9 . 7 . 6 . 4 ~ 6 . 7 ~ 9 . 7 ~ ~ ~ 6 . 4 . 3 ~ ~ ~ . . . .',
      leadWave: 'triangle' }),
    T({ id: 'protest', name: 'Protest Song', bpm: 92, key: 55, scale: MAJ, prog: [0, 5, 3, 4],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . 2 .', bassWave: 'triangle', pad: true,
      lead: '4 . 4 . 4 . 5 . 4 ~ ~ . 2 . . . 0 . 2 . 4 . 5 . 4 ~ ~ ~ . . . . 5 . 5 . 5 . 6 . 7 ~ ~ . 5 . 4 . 2 ~ ~ . 1 . 2 . 0 ~ ~ ~ . . . .',
      leadB: '7 . 7 . 7 . 9 . 7 ~ ~ . 4 . . . 4 . 5 . 7 . 9 . 7 ~ ~ ~ . . . . 9 . 9 . 9 . 11 . 9 ~ ~ . 7 . 6 . 4 ~ ~ . 2 . 1 . 0 ~ ~ ~ . . . .',
      leadWave: 'triangle' }),
    T({ id: 'chainsaw', name: 'Chainsaw Shuffle', bpm: 136, key: 52, scale: MIN, prog: [0, 0, 5, 6],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '....x.......x...' },
      bass: '0 0 o 0 0 0 o 0 0 0 o 0 2 1 o 0', bassWave: 'sawtooth',
      lead: '0 . 0 . 3 . 0 . 4 . 3 . 0 ~ ~ . 0 . 0 . 3 . 0 . 6 ~ 5 . 4 . 3 . 7 . 7 . 6 . 7 . 8 . 7 . 6 ~ ~ . 4 . 3 . 2 . 3 . 0 ~ ~ ~ . . . .',
      leadB: '7 ~ ~ . 6 . 7 . 10 ~ ~ . 9 . 7 . 8 ~ ~ . 7 . 6 . 7 ~ ~ ~ . . . . 7 ~ ~ . 6 . 7 . 10 . 11 . 12 ~ ~ . 11 . 10 . 9 . 7 . 7 ~ ~ ~ . . . .',
      leadWave: 'sawtooth' }),
    T({ id: 'bloom', name: 'Photosynthesis', bpm: 90, key: 60, scale: PEN, prog: [0, 0, 2, 1],
      drums: { k: 'x.......x.......', s: '........x.......', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . . . 0 . 2 . . . 1 . . .', bassWave: 'sine',
      arp: true, pad: true,
      lead: '4 . . . 3 . 2 . 3 . . . . . . . 2 . . . 1 . 0 . 1 . . . . . . . 4 . . . 5 . 6 . 5 . 4 . 3 . . . 2 ~ ~ ~ 1 ~ ~ ~ 0 ~ ~ ~ . . . .',
      leadWave: 'triangle' })
  ];
  // Old tunes everyone knows, long out of copyright, in our own arrangements: the forest plays them first (the user
  // asked for well-known songs "like the Tetris theme" and picked these three). Melodies written from memory.
  const FOLK = [
    // Korobeiniki: the Russian folk song the Tetris theme is based on (A minor, oom-pah bass)
    T({ id: 'korobeiniki', name: 'Korobeiniki', bpm: 120, key: 57, scale: MIN, prog: [0, 0, 4, 0],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . o . 0 . o . 0 . o . 0 . o .', bassWave: 'square',
      lead: '4 ~ . . 1 . 2 . 3 ~ . . 2 . 1 . 0 ~ . . 0 . 2 . 4 ~ . . 3 . 2 . 1 ~ ~ ~ ~ . 2 . 3 ~ . . 4 ~ . . 2 ~ . . 0 ~ . . 0 ~ ~ ~ ~ ~ . .',
      leadB: '. . 3 ~ . . 5 . 7 ~ . . 6 . 5 . 4 ~ ~ ~ ~ . 2 . 4 ~ . . 3 . 2 . 1 ~ . . 1 . 2 . 3 ~ . . 4 ~ . . 2 ~ . . 0 ~ . . 0 ~ . . . . . .',
      leadWave: 'square' }),
    // In the Hall of the Mountain King (Grieg): sneaky staccato, then the same up an octave
    T({ id: 'mountainking', name: 'Mountain King', bpm: 120, key: 47, scale: MIN, prog: [0, 4, 0, 2],
      drums: { k: 'x.......x.......', s: '........x.......', h: '..x...x...x...x.', c: '' },
      bass: '0 . . . 0 . . . 0 . . . 0 . . .', bassWave: 'triangle',
      lead: '0 . 1 . 2 . 3 . 4 . 2 . 4 ~ ~ . 3s . 1 . 3s ~ ~ . 3 . 1f . 3 ~ ~ . 0 . 1 . 2 . 3 . 4 . 2 . 4 . 7 . 6 . 4 . 2 . 4 . 6 ~ ~ ~ ~ ~ . .',
      leadB: '7 . 8 . 9 . 10 . 11 . 9 . 11 ~ ~ . 10s . 8 . 10s ~ ~ . 10 . 8f . 10 ~ ~ . 7 . 8 . 9 . 10 . 11 . 9 . 11 . 14 . 13 . 11 . 9 . 11 . 13 ~ ~ ~ ~ ~ . .',
      leadWave: 'square' }),
    // The Entertainer (Scott Joplin): ragtime, oom-pah left hand
    T({ id: 'entertainer', name: 'The Entertainer', bpm: 120, key: 48, scale: MAJ, prog: [0, 0, 1, 4],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . . . o . . . 4 . . . o . . .', bassWave: 'triangle',
      lead: '2 7 ~ 2 7 ~ 2 7 ~ ~ ~ ~ 7 8 8s 9 7 8 9 ~ 6 8 ~ 7 ~ ~ ~ ~ . . 1 1s 2 7 ~ 2 7 ~ 2 7 ~ ~ ~ ~ 5 4 3s 5 7 9 ~ 8 7 5 8 ~ ~ ~ ~ ~ . . 1 1s',
      leadB: '2 7 ~ 2 7 ~ 2 7 ~ ~ ~ ~ 7 8 8s 9 7 8 9 ~ 6 8 ~ 7 ~ ~ ~ ~ 7 8 8s 9 7 8 9 ~ 6 8 ~ 7 ~ ~ ~ ~ ~ ~ . . 7 ~ . . 4 ~ . . 7 ~ . . . . 1 1s',
      leadWave: 'triangle' }),
    // ---- more well-known tunes (2026-12-07; the user: "I did one song and I had no idea what the beat was supposed
    // to be... I want songs either well known or songs that have incredibly catchy beats"). Longer songs: parts A, B ...
    // of 4 bars each (lead + the chord of each bar), played in the order of form, so a song is 8-16 bars, not one
    // 4-bar loop. All long out of copyright; our own arrangements, written from memory.
    // Ode to Joy (Beethoven's 9th)
    T({ id: 'odetojoy', name: 'Ode to Joy', bpm: 110, key: 48, scale: MAJ, form: 'ACBC',
      parts: {
        A: ['2 ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ . 4 ~ ~ . 3 ~ ~ . 2 ~ ~ . 1 ~ ~ . 0 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 ~ ~ . 2 ~ ~ ~ ~ . 1 . 1 ~ ~ ~ ~ ~ ~ .', [0, 4, 0, 4]],
        C: ['2 ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ . 4 ~ ~ . 3 ~ ~ . 2 ~ ~ . 1 ~ ~ . 0 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 ~ ~ . 1 ~ ~ ~ ~ . 0 . 0 ~ ~ ~ ~ ~ ~ .', [0, 4, 0, 0]],
        B: ['1 ~ ~ . 1 ~ ~ . 2 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 . 3 . 2 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 . 3 . 2 ~ ~ . 1 ~ ~ . 0 ~ ~ . 1 ~ ~ . -3 ~ ~ ~ ~ ~ ~ .', [4, 0, 4, 4]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'triangle' }),
    // Jingle Bells (James Lord Pierpont, 1857): the chorus
    T({ id: 'jinglebells', name: 'Jingle Bells', bpm: 120, key: 48, scale: MAJ, form: 'ABAD',
      parts: {
        A: ['2 ~ ~ . 2 ~ ~ . 2 ~ ~ ~ ~ ~ ~ . 2 ~ ~ . 2 ~ ~ . 2 ~ ~ ~ ~ ~ ~ . 2 ~ ~ . 4 ~ ~ . 0 ~ ~ ~ ~ . 1 . 2 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ .', [0, 0, 0, 0]],
        B: ['3 ~ ~ . 3 ~ ~ . 3 ~ ~ ~ ~ . 3 . 3 ~ ~ . 2 ~ ~ . 2 ~ ~ . 2 . 2 . 2 ~ ~ . 1 ~ ~ . 1 ~ ~ . 2 ~ ~ . 1 ~ ~ ~ ~ ~ ~ . 4 ~ ~ ~ ~ ~ ~ .', [3, 0, 4, 4]],
        D: ['3 ~ ~ . 3 ~ ~ . 3 ~ ~ ~ ~ . 3 . 3 ~ ~ . 2 ~ ~ . 2 ~ ~ . 2 . 2 . 4 ~ ~ . 4 ~ ~ . 3 ~ ~ . 1 ~ ~ . 0 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . . . .', [3, 0, 4, 0]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'square' }),
    // When the Saints Go Marching In
    T({ id: 'saints', name: 'When the Saints', bpm: 120, key: 48, scale: MAJ, form: 'ABC',
      parts: {
        A: ['0 ~ ~ . 0 ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . . . . . 0 ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ .', [0, 0, 0, 0]],
        B: ['. . . . 0 ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ . 2 ~ ~ . 0 ~ ~ . 2 ~ ~ . 1 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . . . . . . . . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ .', [0, 0, 4, 4]],
        C: ['0 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . 0 ~ ~ . 2 ~ ~ . 4 ~ ~ . 4 ~ ~ . 3 ~ ~ ~ 3 ~ ~ ~ ~ ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ . 2 ~ ~ . 0 ~ ~ . 1 ~ ~ .', [0, 0, 3, 4]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 2 . . . 4 . . . 2 . . .', bassWave: 'triangle', leadWave: 'triangle' }),
    // Can-Can (Offenbach's Galop infernal)
    T({ id: 'cancan', name: 'Can-Can', bpm: 120, key: 48, scale: MAJ, form: 'AB',
      parts: {
        A: ['0 ~ ~ ~ ~ ~ ~ . 1 . 3 . 2 . 1 . 4 ~ ~ . 4 ~ ~ . 4 . 5 . 2 . 3 . 1 ~ ~ . 1 ~ ~ . 1 . 3 . 2 . 1 . 0 . 7 . 6 . 5 . 4 . 3 . 2 . 1 .', [0, 4, 4, 0]],
        B: ['0 ~ ~ ~ ~ ~ ~ . 1 . 3 . 2 . 1 . 4 ~ ~ . 4 ~ ~ . 4 . 5 . 2 . 3 . 1 ~ ~ . 1 ~ ~ . 1 . 3 . 2 . 1 . 0 . 4 . 1 . 2 . 0 ~ ~ ~ ~ ~ ~ .', [0, 4, 4, 0]]
      },
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . o . 4 . o . 0 . o . 4 . o .', bassWave: 'square', leadWave: 'square' }),
    // Drunken Sailor (sea shanty, D dorian): two verse lines, then the chorus
    T({ id: 'sailor', name: 'Drunken Sailor', bpm: 120, key: 50, scale: DOR, form: 'ABCD',
      parts: {
        A: ['4 ~ ~ . 4 . 4 . 4 ~ ~ . 4 . 4 . 4 ~ ~ . 0 ~ ~ . 2 ~ ~ . 4 ~ ~ . 3 ~ ~ . 3 . 3 . 3 ~ ~ . 3 . 3 . 3 ~ ~ . -1 ~ ~ . 1 ~ ~ . 3 ~ ~ .', [0, 0, 6, 6]],
        B: ['4 ~ ~ . 4 . 4 . 4 ~ ~ . 4 . 4 . 4 ~ ~ . 5 ~ ~ . 6 ~ ~ . 7 ~ ~ . 6 ~ ~ . 4 ~ ~ . 3 ~ ~ . 1 ~ ~ . 0 ~ ~ ~ ~ ~ ~ . 0 ~ ~ ~ ~ ~ ~ .', [0, 0, 6, 0]],
        C: ['4 ~ ~ ~ ~ ~ ~ . 4 ~ ~ . 4 . 4 . 4 ~ ~ . 0 ~ ~ . 2 ~ ~ . 4 ~ ~ . 3 ~ ~ ~ ~ ~ ~ . 3 ~ ~ . 3 . 3 . 3 ~ ~ . -1 ~ ~ . 1 ~ ~ . 3 ~ ~ .', [0, 0, 6, 6]],
        D: ['4 ~ ~ ~ ~ ~ ~ . 4 ~ ~ . 4 . 4 . 4 ~ ~ . 5 ~ ~ . 6 ~ ~ . 7 ~ ~ . 6 ~ ~ . 4 ~ ~ . 3 ~ ~ . 1 ~ ~ . 0 ~ ~ ~ ~ ~ ~ . 0 ~ ~ ~ ~ ~ ~ .', [0, 0, 6, 0]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'square' }),
    // Yankee Doodle
    T({ id: 'yankee', name: 'Yankee Doodle', bpm: 120, key: 48, scale: MAJ, form: 'AA',
      parts: {
        A: ['0 . 0 . 1 . 2 . 0 . 2 . 1 . -3 . 0 . 0 . 1 . 2 . 0 ~ ~ . -1 ~ ~ . 0 . 0 . 1 . 2 . 3 . 2 . 1 . 0 . -1 . -3 . -2 . -1 . 0 ~ ~ . 0 ~ ~ .', [0, 4, 0, 4]]
      },
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . o . 4 . o . 0 . o . 4 . o .', bassWave: 'triangle', leadWave: 'triangle' }),
    // ---- nine more (2026-12-08; the user: "get to adding even more songs to the library"). Tunes nearly everyone can
    // hum, in 4/4, long out of copyright; our own arrangements, written from memory. Bars are 16 sixteenths:
    // 'x ~ ~ .' is a quarter note, 'x .' an eighth, 'x x x .' the William Tell gallop (16th, 16th, 8th).
    // Twinkle Twinkle Little Star
    T({ id: 'twinkle', name: 'Twinkle Twinkle', bpm: 110, key: 48, scale: MAJ, form: 'ABA',
      parts: {
        A: ['0 ~ ~ . 0 ~ ~ . 4 ~ ~ . 4 ~ ~ . 5 ~ ~ . 5 ~ ~ . 4 ~ ~ ~ ~ ~ ~ . 3 ~ ~ . 3 ~ ~ . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ . 1 ~ ~ . 0 ~ ~ ~ ~ ~ ~ .', [0, 3, 3, 4]],
        B: ['4 ~ ~ . 4 ~ ~ . 3 ~ ~ . 3 ~ ~ . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ ~ ~ ~ ~ . 4 ~ ~ . 4 ~ ~ . 3 ~ ~ . 3 ~ ~ . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ ~ ~ ~ ~ .', [0, 4, 0, 4]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'triangle' }),
    // Frère Jacques
    T({ id: 'frere', name: 'Frère Jacques', bpm: 110, key: 48, scale: MAJ, form: 'AB',
      parts: {
        A: ['0 ~ ~ . 1 ~ ~ . 2 ~ ~ . 0 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 ~ ~ . 0 ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ ~ ~ ~ ~ . 2 ~ ~ . 3 ~ ~ . 4 ~ ~ ~ ~ ~ ~ .', [0, 0, 0, 0]],
        B: ['4 . 5 . 4 . 3 . 2 ~ ~ . 0 ~ ~ . 4 . 5 . 4 . 3 . 2 ~ ~ . 0 ~ ~ . 0 ~ ~ . -3 ~ ~ . 0 ~ ~ ~ ~ ~ ~ . 0 ~ ~ . -3 ~ ~ . 0 ~ ~ ~ ~ ~ ~ .', [0, 0, 4, 4]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'square' }),
    // William Tell Overture, the finale's gallop (Rossini)
    T({ id: 'williamtell', name: 'William Tell', bpm: 120, key: 48, scale: MAJ, form: 'AA',
      parts: {
        A: ['4 4 4 . 4 4 4 . 4 4 7 . 8 . 9 . 4 4 4 . 4 4 4 . 4 4 9 . 7 . 4 . 4 4 4 . 4 4 4 . 4 4 7 . 8 . 9 . 4 4 4 . 4 4 9 . 8 . 6 . 7 ~ ~ .', [0, 0, 0, 0]]
      },
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', c: '' },
      bass: '0 . o . 4 . o . 0 . o . 4 . o .', bassWave: 'square', leadWave: 'square' }),
    // Mary Had a Little Lamb
    T({ id: 'mary', name: 'Mary Had a Little Lamb', bpm: 110, key: 48, scale: MAJ, form: 'AB',
      parts: {
        A: ['2 ~ ~ . 1 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 ~ ~ . 2 ~ ~ . 2 ~ ~ ~ ~ ~ ~ . 1 ~ ~ . 1 ~ ~ . 1 ~ ~ ~ ~ ~ ~ . 2 ~ ~ . 4 ~ ~ . 4 ~ ~ ~ ~ ~ ~ .', [0, 0, 4, 0]],
        B: ['2 ~ ~ . 1 ~ ~ . 0 ~ ~ . 1 ~ ~ . 2 ~ ~ . 2 ~ ~ . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ . 1 ~ ~ . 2 ~ ~ . 1 ~ ~ . 0 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ .', [0, 0, 4, 0]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'triangle' }),
    // London Bridge Is Falling Down
    T({ id: 'london', name: 'London Bridge', bpm: 116, key: 48, scale: MAJ, form: 'AA',
      parts: {
        A: ['4 ~ ~ 5 4 . 3 . 2 . 3 . 4 ~ ~ . 1 . 2 . 3 ~ ~ . 2 . 3 . 4 ~ ~ . 4 ~ ~ 5 4 . 3 . 2 . 3 . 4 ~ ~ . 1 ~ ~ . 4 ~ ~ . 2 . 0 ~ ~ ~ ~ .', [0, 4, 0, 0]]
      },
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . o . 4 . o . 0 . o . 4 . o .', bassWave: 'triangle', leadWave: 'square' }),
    // Camptown Races (Stephen Foster): "doo-dah, doo-dah"
    T({ id: 'camptown', name: 'Camptown Races', bpm: 120, key: 48, scale: MAJ, form: 'AA',
      parts: {
        A: ['4 . 4 . 2 . 4 . 5 . 4 . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ . 2 ~ ~ . 1 ~ ~ . 4 . 4 . 2 . 4 . 5 . 4 . 2 ~ ~ . 1 ~ ~ . 2 . 1 . 0 ~ ~ ~ ~ ~ ~ .', [0, 4, 0, 4]]
      },
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . o . 4 . o . 0 . o . 4 . o .', bassWave: 'square', leadWave: 'triangle' }),
    // Auld Lang Syne
    T({ id: 'auldlangsyne', name: 'Auld Lang Syne', bpm: 100, key: 48, scale: MAJ, form: 'AB',
      parts: {
        A: ['0 ~ ~ ~ ~ ~ 0 . 0 ~ ~ . 2 ~ ~ . 1 ~ ~ ~ ~ ~ 0 . 1 ~ ~ . 2 ~ ~ . 0 ~ ~ ~ ~ ~ 0 . 2 ~ ~ . 4 ~ ~ . 5 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . 5 ~ ~ .', [0, 4, 0, 3]],
        B: ['4 ~ ~ ~ ~ ~ 2 . 2 ~ ~ . 0 ~ ~ . 1 ~ ~ ~ ~ ~ 0 . 1 ~ ~ . 2 ~ ~ . 0 ~ ~ ~ ~ ~ -2 . -2 ~ ~ . -3 ~ ~ . 0 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . . . -3 .', [0, 4, 3, 0]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . . . 4 . . . 0 . . . 4 . . .', bassWave: 'triangle', leadWave: 'triangle' }),
    // Eine kleine Nachtmusik (Mozart), the opening (G major)
    T({ id: 'nachtmusik', name: 'Eine kleine Nachtmusik', bpm: 120, key: 55, scale: MAJ, form: 'AA',
      parts: {
        A: ['0 ~ ~ . . . -3 . 0 ~ ~ . . . -3 . 0 . -3 . 0 . 2 . 4 ~ ~ ~ ~ ~ ~ . 3 ~ ~ . . . 1 . 3 ~ ~ . . . 1 . 3 . 1 . -1 . 1 . -3 ~ ~ ~ ~ ~ ~ .', [0, 0, 4, 4]]
      },
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '' },
      bass: '0 . o . 0 . o . 0 . o . 0 . o .', bassWave: 'triangle', leadWave: 'square' }),
    // Old MacDonald Had a Farm, with the "moo-moo here" bit
    T({ id: 'macdonald', name: 'Old MacDonald', bpm: 116, key: 48, scale: MAJ, form: 'ABA',
      parts: {
        A: ['0 ~ ~ . 0 ~ ~ . 0 ~ ~ . -3 ~ ~ . -2 ~ ~ . -2 ~ ~ . -3 ~ ~ ~ ~ ~ ~ . 2 ~ ~ . 2 ~ ~ . 1 ~ ~ . 1 ~ ~ . 0 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ . . . -3 .', [0, 3, 4, 0]],
        B: ['-3 . -3 . 0 ~ ~ . 0 ~ ~ . 0 ~ ~ . -3 . -3 . 0 ~ ~ . 0 ~ ~ . 0 ~ ~ . 0 . 0 . 0 ~ ~ . 0 . 0 . 0 ~ ~ . 0 . 0 . 0 . 0 . 0 ~ ~ . 0 ~ ~ .', [0, 0, 0, 0]]
      },
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', c: '' },
      bass: '0 . o . 4 . o . 0 . o . 4 . o .', bassWave: 'square', leadWave: 'triangle' })

  ];
  const BOSS = [
    T({ id: 'anthem', name: 'Iron Anthem', bpm: 140, key: 52, scale: MIN, prog: [0, 0, 5, 6], boss: true,
      drums: { k: 'x.x.x...x.x.x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', c: '' },
      bass: '0 0 0 0 0 0 0 0 1 1 1 1 0 0 o 0', bassWave: 'sawtooth',
      lead: '0 . 0 . 7 . 0 . 6 . 0 . 4 . 3 . 0 . 0 . 7 . 0 . 8 ~ 7 . 6 . 4 . 0 . 0 . 7 . 0 . 6 . 0 . 9 . 8 . 7 ~ ~ ~ 6 ~ ~ ~ 4 ~ ~ ~ 3 ~ 2 .',
      leadB: '7 ~ 7 . 9 . 10 . 9 ~ 7 . 6 . 7 . 4 ~ ~ ~ 3 . 4 . 6 ~ ~ ~ 7 . . . 7 ~ 7 . 9 . 10 . 12 ~ 11 . 10 . 9 . 10 ~ ~ ~ ~ ~ ~ ~ 7 . . . . . . .',
      leadWave: 'square' }),
    T({ id: 'colossus', name: 'Colossus', bpm: 132, key: 50, scale: MIN, prog: [0, 0, 5, 6], boss: true,
      drums: { k: 'x...x...x...x.x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', c: '' },
      bass: '0 0 o 0 0 0 o 0 1 1 o 1 0 0 o 0', bassWave: 'sawtooth',
      lead: '7 . 7 . 8 . 7 . 5 . 4 . 3 . 4 . 7 . 7 . 8 . 9 . 10 . . . . . . . 10 . 9 . 8 . 7 . 8 . 7 . 5 . 4 . 3 . 4 . 5 . 4 . 3 . 2 . 0 . . .',
      leadWave: 'square' }),
    T({ id: 'alarm', name: 'Warp Alarm', bpm: 138, key: 53, scale: MIN, prog: [0, 6, 5, 4], boss: true,
      drums: { k: 'x...x...x...x...', s: '....x.......x.x.', h: '.x.x.x.x.x.x.x.x', c: '' },
      bass: '0 . 0 0 . 0 0 . 0 . 0 0 . o 0 .', bassWave: 'sawtooth',
      lead: '11 . . . 10 . . . 11 . . . 10 . . . 9 . 8 . 7 . 8 . 9 . . . . . . . 11 . . . 10 . . . 12 . . . 11 . . . 10 . 9 . 8 . 7 . 8 . . . . . . .',
      leadWave: 'sawtooth' }),
    T({ id: 'meeting', name: 'Board Meeting', bpm: 126, key: 50, scale: MIN, prog: [0, 5, 6, 4], boss: true,
      drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', c: '' },
      bass: '0 . 0 0 . 0 o . 0 . 0 0 . 3 2 .', bassWave: 'sawtooth',
      lead: '7 . . 7 . . 6 . 7 . . . 4 . . . 7 . . 7 . . 8 . 7 . 6 . 4 . . . 9 . . 9 . . 8 . 9 . . . 11 . 10 . 9 ~ ~ . 8 . 7 . 6 ~ ~ ~ 4 . . .',
      leadWave: 'square' }),
    T({ id: 'deadline', name: 'Deadline', bpm: 144, key: 53, scale: MIN, prog: [0, 0, 6, 5], boss: true,
      drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x.x.', h: 'xxxxxxxxxxxxxxxx', c: '....x.......x...' },
      bass: '0 0 0 0 o 0 0 0 0 0 0 0 o 0 1 2', bassWave: 'sawtooth',
      lead: '0 . 2 . 3 . 4 . 7 . 4 . 3 . 2 . 0 . 2 . 3 . 4 . 8 ~ 7 . 6 . 4 . 7 . 9 . 10 . 11 . 12 . 11 . 10 . 9 . 7 ~ ~ ~ 6 ~ ~ ~ 4 ~ ~ ~ 3 . 2 .',
      leadWave: 'sawtooth' })
  ];
  // a sharp or flat is stored a quarter step off its degree (deg() turns that into a semitone)
  const tok = (x) => (x === '.' ? null : x === 'o' || x === '~' ? x : /[sf]$/.test(x) ? Number(x.slice(0, -1)) + (x.endsWith('s') ? 0.25 : -0.25) : Number(x));
  const parse = (s, n) => { const a = (s || '').trim().split(/\s+/).map(tok); while (a.length < n) a.push(null); return a; };
  [...TRACKS, ...FOLK, ...BOSS].forEach((t) => {
    t.bassP = parse(t.bass, 16);
    if (t.parts) { // a longer song: its phrases (4 bars each) and their chords, in the order of form
      t.phrases = [...t.form].map((c) => parse(t.parts[c][0], 64)); t.progs = [...t.form].map((c) => t.parts[c][1]);
      t.leadP = t.phrases[0]; t.leadBP = null; t.prog = t.progs[0];
    } else {
      t.leadP = parse(t.lead, 64); t.leadBP = t.leadB ? parse(t.leadB, 64) : null;
      t.phrases = t.leadBP ? [t.leadP, t.leadBP] : [t.leadP]; t.progs = t.phrases.map(() => t.prog);
    }
  });

  const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const deg = (t, d) => {
    const b = Math.round(d), acc = Math.round((d - b) * 4); // acc: +1 sharp, -1 flat
    const n = t.scale.length; const o = Math.floor(b / n); return t.scale[((b % n) + n) % n] + 12 * o + acc;
  };

  let bus = null; // { ctx, out }
  let noiseBuf = null;
  let cur = null;
  let t0 = 0; // clock time of beat 0
  let step = 0; // next 16th step to schedule
  let nextT = 0; // clock time of that step
  let timer = null;
  let fever = false;
  let perf0 = performance.now() / 1000;
  let lastId = null;
  // the forest test's "you are the band" mode (start(kind, { solo: true, bpm })): the song plays only its drums, after
  // one bar of count-in, and the game plays its tune note by note on the song's own grid (melody, note, stab).
  // bpm sets the tempo (0 = the track's own).
  let bpmSet = 0, solo = false, melOff = 0;
  // a MEDLEY (forest, 2026-12-07; the user: "the beat gets so repetitive"): queue(id, plays) has the next song take
  // over, on the same clock and tempo, once the one playing has gone round `plays` times. segOff = the step where the
  // playing song's tune began; nextTr/nextAt = the song queued and the step it starts on. The game reads the tune ahead
  // of time, so everything that takes a step (melody, chords, notes) asks which song that step belongs to.
  let segOff = 0, nextTr = null, nextAt = 0;
  const trAt = (s) => (nextTr && s >= nextAt ? nextTr : cur);
  const offAt = (s) => (nextTr && s >= nextAt ? nextAt : segOff);
  // the chord root (scale degree) on step s of a song with phrases (the count-in plays the first bar's)
  function chordOf(s) {
    const t = trAt(s); if (!t || !t.progs) return 0;
    const i = Math.max(0, s - offAt(s));
    return t.progs[Math.floor(i / 64) % t.progs.length][Math.floor((i % 64) / 16)];
  }
  const BAND = 0.45; // how loud the backing band plays under the player in solo mode
  const BPM = () => bpmSet || (cur ? cur.bpm : 120);

  // a little louder than the shared mixer's default, so the music carries over the pickup jingles
  const BOOST = 1.6;
  let boostNode = null;
  function outNode() {
    if (!boostNode || boostNode.context !== bus.ctx) { boostNode = bus.ctx.createGain(); boostNode.gain.value = BOOST; boostNode.connect(bus.out); }
    return boostNode;
  }
  function getBus() {
    if (bus) return bus;
    try { bus = window.MM && MM.Audio && MM.Audio.getMusicBus && MM.Audio.getMusicBus(); } catch (e) { bus = null; }
    return bus;
  }
  // where the song clock is now, even if the audio clock has stopped (iPhones): the last time it was seen moving,
  // carried on in wall time
  let seenCt = -1, seenPerf = 0, probeCt = -1;
  function clockEst() {
    if (!useCtx) return now();
    const ct = bus.ctx.currentTime;
    if (ct !== seenCt || seenCt < 0) { seenCt = ct; seenPerf = performance.now() / 1000; return ct; }
    return seenCt + (performance.now() / 1000 - seenPerf);
  }
  // leave the audio clock for wall time on the same beat grid (the song goes quiet, the rhythm carries on);
  // pump moves back onto the audio clock as soon as it runs again
  function toWall() {
    const est = clockEst();
    useCtx = false;
    perf0 = performance.now() / 1000 - est;
    seenCt = -1; probeCt = -1;
  }
  // the audio was rebuilt with a fresh context (js/audio.js health check): follow it
  try {
    MM.Audio.onRebuild(() => { if (cur) toWall(); bus = null; noiseBuf = null; boostNode = null; getBus(); });
    MM.Audio.expect = () => !!cur && !cur.calib && audible();
  } catch (e) { /* no shared mixer */ }
  // the clock: AudioContext time when we have one, otherwise wall time
  let useCtx = false; // chosen when a track starts, so the clock never jumps mid-track
  function now() { return useCtx ? bus.ctx.currentTime : performance.now() / 1000 - perf0; }
  const stepLen = () => 60 / BPM() / 4;
  const audible = () => { const b = getBus(); return useCtx && b && b.ctx.state === 'running' && MM.Audio.isMusicEnabled() && MM.Audio.getMusicVolume() > 0.001; };

  function tone(f, type, t, dur, vol, det, slideTo) {
    const c = bus.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    const fl = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (det) o.detune.setValueAtTime(det, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    fl.type = 'lowpass'; fl.frequency.value = type === 'sawtooth' ? (fever ? 2800 : 1900) : 3000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    if (dur > 0.4) g.gain.linearRampToValueAtTime(vol * 0.7, t + dur * 0.55); // long held notes sing, then fade
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(outNode());
    o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(t, dur, vol, freq, q) {
    const c = bus.ctx;
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(outNode());
    s.start(t); s.stop(t + dur + 0.02);
  }
  function kick(t, v) {
    const c = bus.ctx; const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g); g.connect(outNode()); o.start(t); o.stop(t + 0.16);
  }

  // ---- THE FOREST BAND (2026-12-08; the user asked for better-sounding built-in tunes). Only the forest's tunes (FOLK,
  // played in solo mode) use it; the main game's tracks sound as before. Each tune has a STYLE: its drums (with a fill
  // at the end of every phrase and a cymbal at the start), a bass line that walks into the next chord, and the band's
  // chords played the way that style plays them (oom-pah, strummed, broken, held). The tune itself (the player's notes)
  // gets a real instrument per style instead of a bare square wave, and everything sits in a little room (reverb).
  //   comp: 16 steps: x = a short chord, h = a chord held to the next one, a = one note of the broken chord, . = rest
  //   bass: as a track's bass (scale steps above the chord root, o = an octave up), held for `bassLen` 16ths
  //   fill: the snare in the last bar of each 4-bar phrase (o = soft)
  const STYLES = {
    march: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', fill: '....x.......xxxx', comp: 'x...x...x...x...', bass: '0 . . . 4 . . . 0 . . . 4 . . .', walk: true,
      lead: 'brass', chords: 'keys', bassV: 'tuba', bassLen: 3 },
    oompah: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', fill: '....x...x.x.xxxx', comp: '....x.......x...', bass: '0 . . . . . . . 4 . . . . . . .', walk: true,
      lead: 'reed', chords: 'keys', bassV: 'tuba', bassLen: 3 },
    gallop: { k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', fill: '....x...xxxxxxxx', comp: '..x...x...x...x.', bass: '0 . 4 . 0 . 4 . 0 . 4 . 0 . 4 .', walk: true,
      lead: 'brass', chords: 'keys', bassV: 'pluck', bassLen: 2 },
    pop: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xo', fill: '....x.......x.xx', comp: 'h.....x...x.....', bass: '0 . . 0 . . 4 . 0 . . 0 . . 4 .', walk: true,
      lead: 'keys', chords: 'strum', bassV: 'round', bassLen: 2 },
    lullaby: { k: 'o.......o.......', s: '', r: '....x.......x...', sh: 'x.x.x.x.x.x.x.x.', fill: '', comp: 'a.a.a.a.a.a.a.a.', bass: '0 . . . . . . . 4 . . . . . . .', walk: false,
      lead: 'bell', chords: 'harp', bassV: 'round', bassLen: 7 },
    rag: { k: 'x.......x.......', s: '....o.......o...', h: '..x...x...x...x.', fill: '....o.......xoxx', comp: '....x.......x...', bass: '0 . . . . . . . 4 . . . . . . .', walk: true,
      lead: 'keys', chords: 'keys', bassV: 'round', bassLen: 3 },
    spooky: { k: 'x.......x..x....', s: '', r: '....x.......x...', h: '', sh: 'x.x.x.x.x.x.x.x.', fill: '....x...x.x.x.xx', comp: 'x...x...x...x...', bass: '0 . 0 . 0 . 0 . 0 . 0 . 0 . 0 .', walk: false,
      lead: 'pluck', chords: 'pizz', bassV: 'pluck', bassLen: 1 },
    classical: { k: 'o.......o.......', s: '', r: '', h: '', sh: 'x.x.x.x.x.x.x.x.', fill: '', comp: 'a.a.a.a.a.a.a.a.', bass: '0 . . . 4 . . . 0 . . . 4 . . .', walk: false,
      lead: 'flute', chords: 'alberti', bassV: 'round', bassLen: 3 }
  };
  const STYLE_OF = {
    korobeiniki: 'oompah', mountainking: 'spooky', entertainer: 'rag', odetojoy: 'pop', jinglebells: 'gallop', saints: 'march', cancan: 'gallop',
    sailor: 'oompah', yankee: 'march', twinkle: 'lullaby', frere: 'pop', williamtell: 'gallop', mary: 'pop', london: 'pop', camptown: 'oompah',
    auldlangsyne: 'lullaby', nachtmusik: 'classical', macdonald: 'oompah'
  };
  const styleOf = (tr) => (solo && tr && STYLES[STYLE_OF[tr.id]]) || null;
  // a small room: a decaying noise impulse, shared by everything sent to it
  let room = null;
  function roomSend() {
    const c = bus.ctx;
    if (room && room.context === c) return room;
    const len = Math.floor(c.sampleRate * 1.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = c.createConvolver(); conv.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.22;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280; // no boomy bass in the room
    room = c.createGain(); room.connect(hp); hp.connect(conv); conv.connect(wet); wet.connect(outNode());
    return room;
  }
  // one voice of an instrument: an oscillator through a filter and an envelope, optionally into the room
  function voice(t, f, o) {
    const c = bus.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.wave || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.det) osc.detune.setValueAtTime(o.det, t);
    let head = osc;
    if (o.lp) {
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = o.q || 0.7;
      fl.frequency.setValueAtTime(o.lp, t);
      if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + (o.lpT || 0.25));
      osc.connect(fl); head = fl;
    }
    if (o.vib) { // vibrato that fades in on long notes
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * o.vib, t + Math.min(0.35, o.dur * 0.6));
      lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + o.dur + 0.05);
    }
    const a = o.a || 0.006, v = o.v;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
    if (o.sus != null) g.gain.setTargetAtTime(v * o.sus, t + a, o.dec || 0.1); // decay to a sustain level
    g.gain.setTargetAtTime(0.0001, t + Math.max(a, o.dur), o.rel || 0.06); // release
    head.connect(g); g.connect(outNode());
    if (o.room) { const s = c.createGain(); s.gain.value = o.room; g.connect(s); s.connect(roomSend()); }
    osc.start(t); osc.stop(t + o.dur + (o.rel || 0.06) * 6 + 0.05);
  }
  // the instruments, each a few voices: f = pitch, dur = how long it is held, v = loudness
  const INSTR = {
    // the player's tune
    keys: (t, f, dur, v) => { // an electric piano: a round tone with a bright bell on top that dies away fast
      voice(t, f, { wave: 'sine', v: v * 0.9, dur, sus: 0.35, dec: 0.35, rel: 0.12, room: 0.6 });
      voice(t, f * 2, { wave: 'sine', v: v * 0.25, dur: 0.15, sus: 0.1, dec: 0.06, rel: 0.08, room: 0.6 });
      voice(t, f, { wave: 'triangle', v: v * 0.3, dur, sus: 0.3, dec: 0.3, rel: 0.12, det: 6 });
    },
    bell: (t, f, dur, v) => { // a glockenspiel / music box
      voice(t, f, { wave: 'sine', v: v * 0.85, dur: Math.max(dur, 0.5), sus: 0.0001, dec: 0.45, rel: 0.3, room: 0.9 });
      voice(t, f * 2.76, { wave: 'sine', v: v * 0.2, dur: 0.2, sus: 0.0001, dec: 0.08, rel: 0.1, room: 0.9 });
      voice(t, f * 4, { wave: 'sine', v: v * 0.08, dur: 0.1, sus: 0.0001, dec: 0.04, rel: 0.05 });
    },
    brass: (t, f, dur, v) => { // a soft trumpet: a sawtooth whose filter opens as it blows
      voice(t, f, { wave: 'sawtooth', v: v * 0.55, dur, a: 0.02, sus: 0.8, dec: 0.15, rel: 0.07, lp: 700, lpTo: 2600, lpT: 0.08, vib: 0.006, room: 0.45 });
      voice(t, f, { wave: 'triangle', v: v * 0.35, dur, a: 0.02, sus: 0.8, dec: 0.15, rel: 0.07, det: -7 });
    },
    reed: (t, f, dur, v) => { // an accordion: two reeds a little out of tune with each other
      voice(t, f, { wave: 'square', v: v * 0.32, dur, a: 0.015, sus: 0.85, dec: 0.2, rel: 0.06, lp: 1500, det: 7, room: 0.4 });
      voice(t, f, { wave: 'square', v: v * 0.32, dur, a: 0.015, sus: 0.85, dec: 0.2, rel: 0.06, lp: 1500, det: -7 });
      voice(t, f / 2, { wave: 'triangle', v: v * 0.25, dur, a: 0.015, sus: 0.85, dec: 0.2, rel: 0.06 });
    },
    pluck: (t, f, dur, v) => { // a plucked string: bright at first, then mellow
      voice(t, f, { wave: 'sawtooth', v: v * 0.6, dur: Math.min(dur, 0.6), sus: 0.0001, dec: 0.3, rel: 0.15, lp: 3800, lpTo: 500, lpT: 0.35, room: 0.5 });
      voice(t, f, { wave: 'triangle', v: v * 0.4, dur: Math.min(dur, 0.6), sus: 0.0001, dec: 0.35, rel: 0.15 });
    },
    flute: (t, f, dur, v) => { // breathy, with vibrato on long notes
      voice(t, f, { wave: 'sine', v: v * 0.85, dur, a: 0.04, sus: 0.85, dec: 0.2, rel: 0.08, vib: 0.008, room: 0.7 });
      voice(t, f * 2, { wave: 'triangle', v: v * 0.12, dur, a: 0.05, sus: 0.7, dec: 0.2, rel: 0.08 });
      noise(t, 0.08, v * 0.12, Math.min(9000, f * 3), 1.2); // the breath
    }
  };
  // the band's chords (notes: MIDI numbers)
  const CHORDS = {
    keys: (t, notes, dur, v) => notes.forEach((m) => voice(t, midiHz(m), { wave: 'triangle', v, dur, sus: 0.4, dec: 0.25, rel: 0.08, lp: 2200, room: 0.5 })),
    strum: (t, notes, dur, v) => notes.forEach((m, i) => { // a guitar strum: the strings a moment apart
      voice(t + i * 0.014, midiHz(m), { wave: 'sawtooth', v: v * 0.7, dur, sus: 0.25, dec: 0.4, rel: 0.12, lp: 2400, lpTo: 700, lpT: 0.5, room: 0.5 });
    }),
    harp: (t, notes, dur, v) => voice(t, midiHz(notes[0]), { wave: 'triangle', v: v * 1.3, dur: Math.max(dur, 0.4), sus: 0.0001, dec: 0.5, rel: 0.3, room: 1 }),
    pizz: (t, notes, dur, v) => notes.forEach((m) => voice(t, midiHz(m), { wave: 'sawtooth', v: v * 0.6, dur: 0.12, sus: 0.0001, dec: 0.07, rel: 0.05, lp: 1800, lpTo: 400, lpT: 0.1, room: 0.6 }))
  };
  const BASS = {
    tuba: (t, f, dur, v) => { voice(t, f, { wave: 'square', v: v * 0.55, dur, a: 0.015, sus: 0.6, dec: 0.12, rel: 0.05, lp: 420 }); voice(t, f, { wave: 'sine', v: v * 0.6, dur, a: 0.01, sus: 0.6, dec: 0.12, rel: 0.05 }); },
    round: (t, f, dur, v) => { voice(t, f, { wave: 'triangle', v: v * 0.8, dur, sus: 0.5, dec: 0.3, rel: 0.06, lp: 900 }); voice(t, f / 2, { wave: 'sine', v: v * 0.5, dur, sus: 0.5, dec: 0.3, rel: 0.06 }); },
    pluck: (t, f, dur, v) => { voice(t, f, { wave: 'sawtooth', v: v * 0.6, dur, sus: 0.2, dec: 0.12, rel: 0.05, lp: 1400, lpTo: 300, lpT: 0.15 }); voice(t, f, { wave: 'sine', v: v * 0.6, dur, sus: 0.3, dec: 0.15, rel: 0.05 }); }
  };
  // better drums (forest only)
  function hiss(t, dur, vol, hp, room) {
    const c = bus.ctx;
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf; s.loop = dur > 0.45; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(outNode());
    if (room) { const r = c.createGain(); r.gain.value = room; g.connect(r); r.connect(roomSend()); }
    s.start(t); s.stop(t + dur + 0.02);
  }
  const DRUMS = {
    kick: (t, v) => { kick(t, 0.62 * v); hiss(t, 0.012, 0.12 * v, 3000); },
    snare: (t, v) => { hiss(t, 0.14, 0.2 * v, 1400, 0.5); voice(t, 190, { wave: 'triangle', v: 0.2 * v, dur: 0.05, sus: 0.0001, dec: 0.03, rel: 0.03 }); },
    rim: (t, v) => { voice(t, 1700, { wave: 'square', v: 0.035 * v, dur: 0.02, sus: 0.0001, dec: 0.01, rel: 0.01, lp: 3000 }); hiss(t, 0.02, 0.07 * v, 2500, 0.6); },
    hat: (t, v) => hiss(t, 0.035, 0.07 * v, 7500),
    open: (t, v) => hiss(t, 0.22, 0.06 * v, 7000),
    shaker: (t, v) => hiss(t, 0.05, 0.045 * v, 5500),
    crash: (t, v) => hiss(t, 1.3, 0.07 * v, 5000, 0.6)
  };
  // a chord's notes near the middle of the keyboard (so changing chord doesn't jump around): root, third, fifth
  function voicing(tr, ch, base) {
    return [0, 2, 4].map((k) => { let m = tr.key + deg(tr, ch + k); while (m < base) m += 12; while (m >= base + 12) m -= 12; return m; }).sort((a, b) => a - b);
  }
  // MIX: the band sits well under the tune you play (measured: band alone about 6 dB under band + player)
  const BAND_MIX = 0.55;
  function playBand(tr, st, s, t) {
    const i16 = s % 16, sl = stepLen(), bv = BAND * BAND_MIX;
    const ph = Math.max(0, s - offAt(s)), barInPh = Math.floor((ph % 64) / 16);
    const ch = chordOf(s), nextCh = chordOf(s + (16 - i16));
    const at = (str, i) => (str && str[i] && str[i] !== '.' ? (str[i] === 'o' ? 0.55 : 1) : 0);
    const hum = () => 0.88 + Math.random() * 0.12; // a little life in the hands
    let v;
    // drums: the phrase's last bar plays its fill, its first beat a cymbal
    const sn = barInPh === 3 && st.fill ? st.fill : st.s;
    const dv = BAND_MIX * 1.3; // the drums a touch louder than the rest of the band: they keep the time
    if ((v = at(st.k, i16))) DRUMS.kick(t, v * dv);
    if ((v = at(sn, i16))) DRUMS.snare(t, dv * v * hum() * (barInPh === 3 && st.fill ? 0.6 + 0.4 * (i16 / 15) : 1));
    if ((v = at(st.r, i16))) DRUMS.rim(t, v * dv);
    if ((v = at(st.h, i16))) (st.h[i16] === 'o' ? DRUMS.open : DRUMS.hat)(t, dv * v * hum() * (i16 % 4 ? 0.7 : 1));
    if ((v = at(st.sh, i16))) DRUMS.shaker(t, dv * v * hum() * (i16 % 4 ? 0.7 : 1));
    if (i16 === 0 && barInPh === 0 && ph >= 64 && st.fill) DRUMS.crash(t, 0.8 * dv);
    // bass, walking into the next chord on the bar's last 8th
    if (!st.bassP) st.bassP = parse(st.bass, 16);
    const b = st.bassP[i16];
    if (st.walk && i16 === 14 && nextCh !== ch) { // the step below (or above) the next chord's root
      const step = deg(tr, nextCh) > deg(tr, ch) ? -1 : 1;
      BASS[st.bassV](t, midiHz(tr.key - 12 + deg(tr, nextCh + step)), sl * 1.6, 0.42 * bv);
    } else if (b !== null) {
      const m = b === 'o' ? tr.key + deg(tr, ch) : tr.key - 12 + deg(tr, ch + b);
      BASS[st.bassV](t, midiHz(m), sl * st.bassLen, 0.42 * bv);
    }
    // the band's chords
    const c = st.comp[i16];
    if (st.chords === 'alberti' && c === 'a') { // Mozart's left hand: low, high, middle, high
      const vo = voicing(tr, ch, tr.key - 5); const m = vo[[0, 2, 1, 2][(i16 / 2) % 4]];
      CHORDS.keys(t, [m], sl * 2, 0.07 * bv);
    } else if (c === 'a') { // a broken chord climbing and falling
      const vo = voicing(tr, ch, tr.key + 2), up = [vo[0], vo[1], vo[2], vo[0] + 12, vo[2], vo[1], vo[0], vo[1]][(i16 / 2) % 8];
      CHORDS[st.chords](t, [up], sl * 3, 0.08 * bv);
    } else if (c === 'x' || c === 'h') {
      let len = sl * 1.5;
      if (c === 'h') { let k = 1; while (k < 16 && st.comp[(i16 + k) % 16] === '.') k++; len = sl * k; }
      CHORDS[st.chords](t, voicing(tr, ch, tr.key), len, 0.07 * bv);
    }
  }

  function playStep(s, t) {
    const tr = cur;
    if (tr.calib) { // sync check: a plain click track, accent on the first beat of each bar
      if (s % 4 === 0) { kick(t, s % 16 === 0 ? 1 : 0.75); tone(s % 16 === 0 ? 1760 : 1320, 'square', t, 0.035, 0.1); }
      return;
    }
    const i16 = s % 16;
    const bar = solo ? barOf(s) : Math.floor(s / 16) % 4; // in solo mode the chords follow the tune, a bar late
    const loop = Math.floor(s / 64);
    const ch = solo ? chordOf(s) : tr.prog[bar];
    const root = tr.key + deg(tr, ch);
    const st = styleOf(tr);
    if (st) { playBand(tr, st, s, t); return; } // the forest band
    const d = tr.drums;
    const at = (str) => str && str[i16] && str[i16] !== '.' ? (str[i16] === 'o' ? 0.55 : 1) : 0;
    let v;
    if ((v = at(d.k))) kick(t, 0.55 * v);
    if ((v = at(d.s))) { noise(t, 0.1, 0.24 * v, 1800, 0.85); tone(210, 'triangle', t, 0.06, 0.12 * v, 0, 110); }
    if ((v = at(d.c))) noise(t, 0.12, 0.2 * v, 1200, 1.4);
    if ((v = at(d.h)) || (fever && i16 % 2 === 1)) noise(t, 0.035, 0.09 * (v || 0.7), 6800, 2.2);
    if ((v = at(d.t))) tone(midiHz(tr.key - 12 + (i16 % 2 ? 0 : 5)), 'sine', t, 0.18, 0.3 * v, 0, midiHz(tr.key - 24));
    // solo: the player plays the tune (note, stab); the rest of the band plays its bass and chords quietly under it
    // (the user picked this after drums alone made the tune sound like "scattered beeps")
    const bv = solo ? BAND : 1;
    const sl = stepLen();
    const b = tr.bassP[i16];
    if (b !== null) {
      const m = b === 'o' ? root : root - 12 + deg(tr, ch + b) - deg(tr, ch);
      tone(midiHz(m), tr.bassWave, t, sl * 1.4, (tr.bassWave === 'sine' ? 0.4 : 0.22) * bv);
    }
    if (tr.arp && i16 % 2 === 0) {
      const up = [0, 2, 4, 7][(i16 / 2) % 4];
      tone(midiHz(tr.key + 12 + deg(tr, ch + up)), 'triangle', t, sl * 1.3, 0.1 * bv);
    }
    if (tr.pad && i16 === 0) [0, 2, 4].forEach((k) => tone(midiHz(tr.key + deg(tr, ch + k)), 'triangle', t, sl * 15, 0.06 * bv));
    if (solo) return;
    const phrase = tr.leadBP && loop % 2 === 1 ? tr.leadBP : tr.leadP;
    const l = phrase[s % 64];
    if (typeof l === 'number') {
      let hold = 0;
      while (hold < 15 && phrase[(s + 1 + hold) % 64] === '~') hold++;
      const len = sl * (1.8 + hold);
      const f = midiHz(tr.key + 12 + deg(tr, l));
      tone(f, tr.leadWave, t, len, tr.leadWave === 'square' ? 0.12 : 0.15, 5);
      tone(f, 'triangle', t, len, 0.08, -5);
      if (fever) tone(f * 2, 'triangle', t, sl * 1.2, 0.05);
    }
  }
  let wakeT = 0;
  // the song's scheduler (it was also called tick, and the battle's tick(kind) further down replaced it, so from
  // 2026-12-01 the song itself never played: only the tap drums and battle sounds did. Keep the names apart.)
  function pump() {
    if (!cur) return;
    // phones can pause audio mid-song (a notification, Siri, the lock screen): keep asking it to carry on
    if (bus && bus.ctx.state !== 'running' && performance.now() - wakeT > 1000) { wakeT = performance.now(); try { bus.ctx.resume().catch(() => {}); } catch (e) { /* needs a tap */ } }
    // the track started while audio was asleep (phones before a touch, after a call or app switch): it was running on
    // wall time and silent. As soon as audio wakes, move to the audio clock on the same beat grid, and tell the game
    // how far every clock time moved so live rhythm targets stay on the beat.
    // the audio clock stood still for over 0.3 s (an iPhone stalling or interrupting its audio): keep the beat on wall time
    if (useCtx && clockEst() - bus.ctx.currentTime > 0.3) toWall();
    // back onto the audio clock only once it is running and its time is moving again
    let moving = false;
    if (!useCtx && getBus()) { const ct = bus.ctx.currentTime; moving = probeCt >= 0 && ct > probeCt; probeCt = ct; }
    if (!useCtx && moving && bus.ctx.state === 'running') {
      const wall = now();
      useCtx = true;
      const shift = bus.ctx.currentTime - wall;
      t0 += shift; nextT += shift;
      seenCt = -1; probeCt = -1;
      try { if (window.RigMusic.onClockShift) window.RigMusic.onClockShift(shift); } catch (e) { /* game hook optional */ }
    }
    const n = now();
    if (nextT < n - 0.25) { // fell behind (tab hidden): jump ahead on the same grid
      const skip = Math.ceil((n - nextT) / stepLen());
      step += skip; nextT += skip * stepLen();
    }
    const play = audible();
    while (nextT < n + 0.2) { // 0.2 s ahead: a busy phone frame can hold up the timer without a gap in the song
      if (nextTr && step >= nextAt) { cur = nextTr; segOff = nextAt; nextTr = null; lastId = cur.id; }
      if (play) { try { playStep(step, Math.max(nextT, getBus().ctx.currentTime)); } catch (e) { /* audio hiccup */ } }
      step++;
      nextT += stepLen();
    }
  }
  const CALIB = { id: 'calib', name: 'Sync check', bpm: 100, calib: true };
  function start(kind, how) {
    bpmSet = (how && how.bpm) || 0; solo = !!(how && how.solo); melOff = solo ? 16 : 0; segOff = melOff; nextTr = null;
    // kind 'forest': the well-known tunes only (our own songs weren't catchy enough to play along to); how.id picks one
    const pool = kind === 'boss' ? BOSS : kind === 'forest' ? FOLK : TRACKS;
    const opts = pool.filter((t) => t.id !== lastId);
    const named = how && how.id && pool.find((t) => t.id === how.id);
    const tr = kind === 'calib' ? CALIB : named || opts[Math.floor(Math.random() * opts.length)];
    if (!tr.calib) lastId = tr.id;
    getBus();
    try { MM.Audio.setMusicMode('external'); } catch (e) { /* fine */ }
    cur = tr;
    useCtx = !!(bus && bus.ctx.state === 'running');
    seenCt = -1; probeCt = -1;
    const n = now();
    t0 = n + 0.05; step = 0; nextT = t0;
    if (!timer) timer = setInterval(pump, 25);
    pump();
    return tr;
  }
  // "you are the band". The tune as 16th steps of the song clock: melody(s) is the note that starts on step s (its scale
  // degree, how many 16ths it holds, its bar), or null; the second phrase plays every other time round.
  const stepTime = (s) => t0 + s * stepLen();
  const stepAt = (t) => (t - t0) / stepLen();
  function melody(s) {
    const t = trAt(s), i = s - offAt(s);
    if (!t || !t.phrases || i < 0) return null;
    const ph = t.phrases[Math.floor(i / 64) % t.phrases.length];
    const l = ph[i % 64];
    if (typeof l !== 'number') return null;
    let hold = 0; while (hold < 15 && ph[(i + 1 + hold) % 64] === '~') hold++;
    return { l, hold, bar: Math.floor((i % 64) / 16) };
  }
  // the lowest and highest notes of the tune (scale degrees), so a game can lay its notes out like a keyboard
  function tuneRange(s) {
    const t = s == null ? cur : trAt(s);
    if (!t || !t.phrases) return { lo: 0, hi: 7 };
    let lo = 99, hi = -99;
    for (const ph of t.phrases) for (const l of ph) if (typeof l === 'number') { lo = Math.min(lo, l); hi = Math.max(hi, l); }
    return hi < lo ? { lo: 0, hi: 7 } : { lo, hi };
  }
  // the chord's root (scale degree) on step s
  const chordAt = (s) => (solo ? chordOf(s) : cur && cur.prog ? cur.prog[barOf(s)] : 0);
  const barOf = (s) => (((Math.floor((s - melOff) / 16) % 4) + 4) % 4);
  // the note of the tune on step s, played ON that step (an early tap waits for it, so the song keeps its own rhythm;
  // a late one plays at once). lead = the note the circle was for: a tick right away for the finger. PERFECT adds a sparkle an octave up. Returns false when the song can't be heard.
  function note(s, perfect, lead) {
    const m = melody(s), cur = trAt(s); // the song this step belongs to (a medley may have moved on)
    if (!m || !audible()) return false;
    const nowA = getBus().ctx.currentTime + 0.004, t = Math.max(nowA, stepTime(s)), sl = stepLen();
    if (lead && t - nowA > 0.03) noise(nowA, 0.02, 0.05, 3000, 1.5);
    const len = Math.min(sl * (1.8 + m.hold), 60 / BPM() * 2);
    const f = midiHz(cur.key + 12 + deg(cur, m.l));
    const v = perfect ? 1 : 0.8;
    const st = styleOf(cur);
    if (st) { INSTR[st.lead](t, f, len, 0.2 * v); if (perfect) voice(t, f * 2, { wave: 'sine', v: 0.025, dur: 0.12, sus: 0.0001, dec: 0.06, rel: 0.05, room: 1 }); return true; }
    tone(f, cur.leadWave, t, len, (cur.leadWave === 'square' ? 0.13 : 0.16) * v, 5);
    tone(f, 'triangle', t, len, 0.09 * v, -5);
    if (perfect) tone(f * 2, 'sine', t, Math.min(len, 0.25), 0.04);
    return true;
  }
  // a circle where the tune rests: on a beat, the band's chord on step s (root, third, fifth and the bass), short;
  // between beats, one light chord note
  // arp (optional): the chord note (degrees above the root) to play between beats, so a run of them climbs the chord
  function stab(s, perfect, arp) {
    const cur = trAt(s);
    if (!cur || !cur.prog || !audible()) return false;
    const nowA = getBus().ctx.currentTime + 0.004, t = Math.max(nowA, stepTime(s)), sl = stepLen();
    if (t - nowA > 0.03) noise(nowA, 0.02, 0.05, 3000, 1.5);
    const r = chordAt(s), v = perfect ? 1 : 0.8;
    const st = styleOf(cur);
    if (st) { // in the band's own sound: between beats one chord note on the tune's instrument, on a beat the chord and its bass
      if (s % 4) { INSTR[st.lead](t, midiHz(cur.key + 12 + deg(cur, r + (arp != null ? arp : s % 8 < 4 ? 2 : 4))), sl * 1.5, 0.13 * v); return true; }
      CHORDS[st.chords === 'harp' || st.chords === 'pizz' || st.chords === 'alberti' ? 'keys' : st.chords](t, voicing(cur, r, cur.key), sl * 3, 0.09 * v);
      BASS[st.bassV](t, midiHz(cur.key - 12 + deg(cur, r)), sl * 3, 0.22 * v);
      return true;
    }
    if (s % 4) { tone(midiHz(cur.key + 12 + deg(cur, r + (arp != null ? arp : s % 8 < 4 ? 2 : 4))), 'triangle', t, sl * 1.5, 0.09 * v); return true; }
    [0, 2, 4].forEach((k) => tone(midiHz(cur.key + deg(cur, r + k)), 'triangle', t, sl * 3, 0.07 * v));
    tone(midiHz(cur.key - 12 + deg(cur, r)), cur.bassWave === 'sine' ? 'sine' : 'triangle', t, sl * 4, 0.2 * v);
    return true;
  }
  // which chord the music is on at 16th k16 (in solo mode the tune starts a bar late, and the chords with it)
  const barAt = (k16) => barOf(Math.max(melOff, k16));
  // PERFECT taps: a bright note in the song's key and current chord, climbing up the chord with the streak
  function chime(n) {
    if (!cur || !cur.prog || !audible()) return;
    const t = getBus().ctx.currentTime + 0.004;
    const bar = barAt((now() - t0) / stepLen());
    const up = [0, 2, 4, 7, 9, 11, 14][Math.max(0, n) % 7];
    const f = midiHz(cur.key + 24 + deg(cur, cur.prog[bar] + up));
    tone(f, 'triangle', t, 0.4, 0.075); // softer and shorter than before (0.14 / 0.55 s): it was louder than the song
    tone(f * 2, 'sine', t, 0.2, 0.025);
    bongo(t, n % 2, 0.12); // a drummer answers every PERFECT
  }
  // Tree's Company: a good tap's drum hit. A tiny tick right away (so the finger feels it), then a kick, a bongo and a
  // slap ON the beat it was aimed at (at = audio-clock time of that beat; late taps play at once). PERFECT adds a chime
  // note that climbs the chord with the streak. Returns false when the song can't be heard (the game plays its own sound).
  function hit(at, perfect, n) {
    if (!cur || !cur.prog || !audible()) return false;
    const c = getBus().ctx; const nowA = c.currentTime + 0.004;
    const t = Math.max(nowA, at);
    if (t - nowA > 0.03) noise(nowA, 0.025, 0.07, 3000, 1.5); // the finger's tick
    kick(t, perfect ? 1 : 0.7);
    bongo(t, n % 2, perfect ? 0.24 : 0.17);
    noise(t, 0.06, perfect ? 0.2 : 0.13, 1600, 0.8);
    if (perfect) {
      const bar = barAt((now() - t0) / stepLen());
      const up = [0, 2, 4, 7, 9, 11, 14][Math.max(0, n) % 7];
      const f = midiHz(cur.key + 24 + deg(cur, cur.prog[bar] + up));
      tone(f, 'triangle', t, 0.4, 0.075);
      tone(f * 2, 'sine', t, 0.2, 0.025);
    }
    return true;
  }
  // Echo special: a woodblock "call" note at an exact clock time (on the grid, so it lands with the song). hi = the higher block.
  function block(t, hi) {
    if (!cur || !cur.prog || !audible()) return;
    const at = Math.max(t, getBus().ctx.currentTime + 0.002);
    const f = midiHz(cur.key + (hi ? 31 : 24));
    tone(f, 'triangle', at, 0.09, 0.2);
    tone(f * 2.6, 'sine', at, 0.04, 0.07);
    noise(at, 0.02, 0.06, 3200, 2);
  }
  // a snare pickup on the next four 16ths: the "here it comes" cue when a rhythm special starts
  function fill() {
    if (!cur || !audible()) return;
    const sl = stepLen();
    const k = Math.ceil((now() - t0) / sl + 0.05);
    for (let i = 0; i < 4; i++) noise(t0 + (k + i) * sl, 0.07, 0.1 + i * 0.05, 2000 + i * 300, 0.9);
  }
  // Tree's Company: the drum circle, audible. A bongo is a short sine that drops a little in pitch, plus a palm slap.
  function bongo(t, hi, v) {
    const f = hi ? 420 : 300;
    tone(f, 'sine', t, 0.16, v, 0, f * 0.82);
    noise(t, 0.03, v * 0.5, hi ? 2400 : 1600, 1.5);
  }
  // little stings that land on the song's grid. 'wave': the drummers play a pickup and the band hits a chord on the
  // next beat. 'evo': three notes climbing the chord, then the same hit. 'boss': a slower, lower version.
  function cheer(kind) {
    if (!cur || !cur.prog || !audible()) return false;
    const sl = stepLen();
    const k = Math.ceil((now() - t0) / sl + 0.05); // next 16th
    const at = (i) => Math.max(t0 + (k + i) * sl, getBus().ctx.currentTime + 0.002);
    let hitAt = k + 4 - (k % 4) + (k % 4 > 1 ? 4 : 0); // a beat that leaves room for the pickup
    const bar = barAt(hitAt); // the chord playing when the hit lands
    const root = cur.key + 12 + deg(cur, cur.prog[bar]);
    const third = cur.key + 12 + deg(cur, cur.prog[bar] + 2);
    const fifth = cur.key + 12 + deg(cur, cur.prog[bar] + 4);
    if (kind === 'evo') {
      [root, third, fifth].forEach((m, i) => tone(midiHz(m + 12), 'triangle', at(i), 0.2, 0.1));
    } else {
      [1, 0, 1, 1].forEach((hi, i) => { if (k + i < hitAt) bongo(at(i), hi, 0.16 + i * 0.03); });
    }
    if (kind === 'boss') hitAt += 4;
    const h = Math.max(t0 + hitAt * sl, getBus().ctx.currentTime + 0.002);
    [root, third, fifth].forEach((m) => tone(midiHz(m), 'triangle', h, kind === 'boss' ? 0.9 : 0.6, 0.07));
    tone(midiHz(root + 24), 'sine', h, 0.5, 0.05);
    bongo(h, 0, 0.22); kick(h, 0.5);
    return true;
  }
  // Tree's Company: the battle plays along. Automatic sounds (the tree's shots, Gary's bites, knock-outs) are snapped
  // to the next 16th of the song and drawn from its current chord; at most one of each kind per 16th, so a busy
  // fight becomes a little arpeggio instead of a pile of noise. Returns false when the music can't be heard
  // (the game then plays its ordinary sound instead).
  const tickLast = {};
  let pluckN = 0;
  function tick(kind) {
    if (!cur || !cur.prog || !audible()) return false;
    const sl = stepLen();
    const k = Math.ceil((now() - t0) / sl + 0.02);
    if (tickLast[kind] === k) return true;
    tickLast[kind] = k;
    const at = Math.max(t0 + k * sl, getBus().ctx.currentTime + 0.002);
    const bar = barAt(k);
    const root = solo ? chordOf(k) : cur.prog[bar];
    if (kind === 'pluck') { pluckN = (pluckN + 1) % 4; tone(midiHz(cur.key + 24 + deg(cur, root + [0, 2, 4, 7][pluckN])), 'triangle', at, 0.13, 0.045); }
    else if (kind === 'block') { const f = midiHz(cur.key + 19 + deg(cur, root + (k % 2 ? 4 : 0))); tone(f, 'triangle', at, 0.07, 0.07); noise(at, 0.02, 0.04, 3000, 2); }
    else if (kind === 'thud') bongo(at, k % 4 === 2 ? 1 : 0, 0.13);
    else if (kind === 'tap') noise(at, 0.03, 0.05, 2400, 1.2);
    return true;
  }
  // a PAUSE (the forest, 2026-12-08): stop scheduling and let the clock stand. On the audio clock, js/audio.js's hold
  // suspends the context, which stops its time; on wall time, the time held is taken off when it lets go.
  let heldAt = 0;
  function hold(on) {
    if (on) { if (heldAt) return; heldAt = performance.now() / 1000; if (timer) { clearInterval(timer); timer = null; } return; }
    if (!heldAt) return;
    if (!useCtx) perf0 += performance.now() / 1000 - heldAt;
    heldAt = 0; seenCt = -1; probeCt = -1; wakeT = performance.now();
    if (cur && !timer) { timer = setInterval(pump, 25); pump(); }
  }
  function stop(mode) {
    heldAt = 0;
    cur = null; solo = false; bpmSet = 0; melOff = 0; segOff = 0; nextTr = null;
    fever = false;
    if (timer) { clearInterval(timer); timer = null; }
    try { MM.Audio.setMusicMode(mode || 'menu'); } catch (e) { /* fine */ }
  }
  // seconds (real time) until the first beat at least `lead` seconds from now
  function toBeat(lead, every) {
    const bl = 60 / BPM() * (every || 1);
    const n = now() + (lead || 0);
    const k = Math.ceil((n - t0) / bl);
    return t0 + k * bl - now();
  }
  function phase() { return phaseAt(now()); }
  // beat phase (0 = on the beat) at any clock time
  function phaseAt(t) { const bl = 60 / BPM(); const p = ((t - t0) / bl) % 1; return p < 0 ? p + 1 : p; }
  // how long after its clock time a sound actually reaches the ears (what the device reports; 0 when silent)
  function latency() {
    const b = getBus();
    if (!audible() || !b) return 0;
    const c = b.ctx;
    return Math.max(0, Math.min(0.5, (c.outputLatency || 0) + (c.baseLatency || 0)));
  }
  window.RigMusic = {
    start, stop, hold, toBeat, phase, phaseAt, latency, chime, hit, melody, note, stab, stepTime, stepAt, tuneRange, chordAt, fill, block, cheer, tick,
    now: () => now(),
    beatLen: () => 60 / BPM(),
    stepLen: () => stepLen(),
    bpm: () => BPM(),
    playing: () => !!cur,
    kind: () => (!cur ? '' : BOSS.includes(cur) ? 'boss' : cur.calib ? 'calib' : 'combat'),
    track: () => (cur ? cur.name : ''),
    // the medley: the next song takes over once this one has gone round `plays` times; returns its first step
    queue: (id, plays) => {
      const t = FOLK.find((q) => q.id === id); if (!cur || !t || !cur.phrases) return -1;
      nextTr = t; nextAt = segOff + Math.max(1, plays) * cur.phrases.length * 64; return nextAt;
    },
    songSteps: () => (cur && cur.phrases ? cur.phrases.length * 64 : 64),
    setFever: (on) => { fever = !!on; },
    TRACKS, BOSS, FOLK
  };
})();
