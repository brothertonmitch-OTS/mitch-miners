// ============================================================================
// TREE'S COMPANY — the game engine (it started as Salvage Rig's; code names still say rig, ore, hull, parts).
// The tree ("rig") in the centre throws by itself; each thing ("part") on a branch covers a cone around it.
// The tree turns and aims by itself; the player taps gold targets, the tree-beat ring, 1-2-3-4 numbers,
// hard hats, clingers and pickups. Between waves: a fork, then the acorn stall (the first run teaches all of it by doing, one thing at a time).
// Drawings come from rig/stick.js, names and words from rig/themes/sitin.js; sounds are the shared arcade set (js/audio.js).
// ============================================================================
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const RW = '#23264D'; // Sit-In: rhythm rings and labels in ink, so they show on paper
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const $ = (id) => document.getElementById(id);
  // effects sit under the music (the music carries the rhythm), and the same sound can't stack up faster than ~12/s
  try { window.MM.Audio.setSfxMix(0.5); } catch (e) { /* older audio.js */ }
  const sfxLast = {};
  const SFX_GAP = 0.085;
  // automatic sounds that play along with the song instead (see RigMusic.tick); the player's own taps stay instant
  const ON_BEAT = { shoot: 'pluck', shotgun: 'pluck', railgun: 'pluck', cryo: 'pluck', zap: 'block', explode: 'thud', hit: 'tap' };
  // GROOVE (build #5 rhythm core): targets follow a chart on the song's bars, count in, and your taps drive the tree.
  // ?groove=0 brings back the old random targets (kept for comparison; saved in sitin_groove).
  const GROOVE = (() => { try { const q = new URLSearchParams(location.search).get('groove'); if (q === '0' || q === '1') localStorage.setItem('sitin_groove', q); return localStorage.getItem('sitin_groove') !== '0'; } catch (e) { return true; } })();
  let skipping = false; // practice: the waves before the chosen one are being played in fast-forward (silent, nothing saved)
  const SFX = (name, ...args) => {
    if (skipping) return;
    if (ON_BEAT[name]) { try { if (window.RigMusic.tick(ON_BEAT[name])) return; } catch (e) { /* plain sound */ } }
    const t = performance.now() / 1000;
    if (sfxLast[name] && t - sfxLast[name] < SFX_GAP) return;
    sfxLast[name] = t;
    try { window.MM.Audio.SFX[name](...args); } catch (e) { /* audio optional */ }
  };
  // combat/boss waves play a random track from rig/music.js (beat-synced); menus use the classic menu tune
  const music = (mode) => {
    if (skipping) return;
    try {
      if (window.RigMusic && (mode === 'combat' || mode === 'boss')) { if (window.RigMusic.playing() && window.RigMusic.kind() === mode) return; window.RigMusic.start(mode); } // same kind of wave: carry on with the same song
      else if (window.RigMusic) window.RigMusic.stop(mode);
      else window.MM.Audio.setMusicMode(mode);
    } catch (e) { /* optional */ }
  };
  // RHYTHM CLOCK: the music's own audio clock, minus the sound delay, so "now" is the moment the player HEARS.
  // Every rhythm target is timed, drawn and judged on it, so hit-stop, slow-mo and lag frames can't move a beat.
  // (Works with the music muted too: the beat grid keeps running.)
  let syncOffset = 0; // the player's own correction from the sync check, in seconds (+ = they hear/tap later)
  try { syncOffset = (+localStorage.getItem('sitin_sync') || 0) / 1000; } catch (e) { /* none */ }
  const LAT = () => { try { return window.RigMusic.latency() + syncOffset; } catch (e) { return syncOffset; } };
  const RT = () => { try { return window.RigMusic.now() - LAT(); } catch (e) { return performance.now() / 1000; } };
  let tapRT = null; // when the finger actually landed (from the event's timestamp), while a tap is handled
  const tapT = () => (tapRT != null ? tapRT : RT());
  // the event's own timestamp says how long ago the finger landed. Some Windows touchscreens (Surface) report touch
  // timestamps on a different clock, which made every tap look early, so anything outside 0-100 ms is ignored.
  const stampTap = (ev) => { const lag = ev && ev.timeStamp ? (performance.now() - ev.timeStamp) / 1000 : 0; tapRT = RT() - (lag >= 0 && lag <= 0.1 ? lag : 0); };
  const halfBeats = () => { try { return window.RigMusic.beatLen() > 0.56; } catch (e) { return false; } }; // slow tracks use half-beats
  const beatLenS = () => { try { return window.RigMusic.beatLen(); } catch (e) { return 0.5; } }; // the song's real beat
  const beatLenG = () => { try { const bl = window.RigMusic.beatLen(); return halfBeats() ? bl / 2 : bl; } catch (e) { return 0.5; } };
  // the rhythm-clock time of the first beat at least `lead` seconds away
  // always a real beat of the song (slow songs used to land targets on the off-beat "and", which felt off)
  const beatAt = (lead) => { try { return window.RigMusic.now() + window.RigMusic.toBeat(lead - LAT(), 1); } catch (e) { return RT() + lead; } };
  const beatIn = (lead) => beatAt(lead) - RT(); // seconds from now until that beat
  const barAt = (lead) => { try { return window.RigMusic.now() + window.RigMusic.toBeat(lead - LAT(), 4); } catch (e) { return beatAt(lead); } }; // next bar start
  const heardPhase = () => window.RigMusic.phaseAt(window.RigMusic.now() - LAT());
  const beatPulse = () => { try { return window.RigMusic.playing() ? Math.pow(1 - heardPhase(), 3) : 0; } catch (e) { return 0; } };

  const P = {
    bg: '#B89A6E', line: '#1E1A17', soft: 'rgba(30,26,23,0.35)', faint: 'rgba(30,26,23,0.12)', cone: 'rgba(30,26,23,',
    hull: '#9A9D96', hullD: '#6C6F6A', danger: '#C9433A', gold: '#E0AE35', good: '#6FA84F', cool: '#3E8A80',
    label: '#FFF2DC', outline: '#1E1A17', shadow: 'rgba(30,26,23,0.35)', shot: '#FFE07A', lw: 3.2
  };

  // the active theme (rig/theme.js) and what it plugs in; applied by applyTheme() once every table below exists
  const THEME = window.RIG_THEME || {};
  const DRAW = { enemy: {}, part: {} }; // custom draw functions from the theme

  // ---- Rig ------------------------------------------------------------------------
  const HULL_R = 64;
  const SLOT_R = 92;
  // 8 slots around the hull (N/E/S/W open at the start, diagonals unlock early), plus 4 OUTRIGGER slots on long
  // booms between them (indices 8-11) that open later in the run
  const OUT_R = 152;
  const SLOT_ANGS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => -Math.PI / 2 + (k * Math.PI) / 4).concat([0, 2, 4, 6].map((k) => -Math.PI / 2 + ((k + 0.5) * Math.PI) / 4));
  const SLOT_RS = SLOT_ANGS.map((a, i) => (i < 8 ? SLOT_R : OUT_R));
  const START_OPEN = [0, 2, 4, 6];
  const UNLOCK_AFTER = { 1: 1, 2: 5, 4: 3, 5: 7, 7: 8, 9: 10, 11: 9, 13: 11 }; // after wave N, open slot index (so a new part always has room)
  // who sits next to whom: the inner ring links round, and each outrigger links to the two inner slots it sits between
  // (outrigger 8 sits between inner 0 and 1, 9 between 2 and 3, and so on)
  const NEIGH = SLOT_ANGS.map((a, i) => (i < 8 ? [(i + 7) % 8, (i + 1) % 8, 8 + Math.floor(i / 2)] : [(i - 8) * 2, (i - 8) * 2 + 1]));
  const PAIRS = [];
  NEIGH.forEach((ns, i) => ns.forEach((j) => { if (j > i) PAIRS.push([i, j]); }));
  const nb = (i) => NEIGH[i] || [];
  const DIRS = [
    { name: 'NORTH', ang: -Math.PI / 2 }, { name: 'NORTH-EAST', ang: -Math.PI / 4 }, { name: 'EAST', ang: 0 }, { name: 'SOUTH-EAST', ang: Math.PI / 4 },
    { name: 'SOUTH', ang: Math.PI / 2 }, { name: 'SOUTH-WEST', ang: (3 * Math.PI) / 4 }, { name: 'WEST', ang: Math.PI }, { name: 'NORTH-WEST', ang: (-3 * Math.PI) / 4 }
  ];

  // ---- Parts ------------------------------------------------------------------------
  // `unlock`: first wave it can be offered. `short`: one plain sentence for the cards.
  const PARTS = {
    cannon: { name: 'Cannon', unlock: 0, arc: 1.05, range: 380, cd: 0.5, dmg: 13,
      short: 'Shoots the closest enemy in its cone. Good all-rounder.' },
    shield: { name: 'Shield', unlock: 0, arc: Math.PI / 4, range: 150, cd: 2.6, dmg: 10,
      short: 'Blocks enemy shots from its direction and pushes off anything clinging there.' },
    repair: { name: 'Repair Bay', unlock: 1, arc: 0, range: 0, cd: 2.5, dmg: 0,
      short: 'Slowly repairs your rig, even during waves.' },
    mortar: { name: 'Mortar', unlock: 1, arc: 1.25, range: 560, min: 150, cd: 2.3, dmg: 26, aoe: 72,
      short: 'Lobs explosive shells at far-away groups. Big splash, slow.' },
    zapper: { name: 'Zapper', unlock: 2, arc: 1.5, range: 230, cd: 0.95, dmg: 11, chain: 3,
      short: 'Zaps up to 3 nearby enemies at once. Short range, very wide.' },
    laser: { name: 'Laser', unlock: 3, arc: 0.6, range: 600, cd: 2.8, dmg: 48,
      short: 'Fires a beam through a whole line of enemies. Slow but huge.' },
    // blueprint parts: unlocked by playing (see BLUEPRINTS)
    flak: { name: 'Flak Cannon', unlock: 1, bp: true, arc: 0.9, range: 280, cd: 1.1, dmg: 7, pellets: 6,
      short: 'Blasts a spray of pellets. Brutal up close.' },
    magnet: { name: 'Ore Magnet', unlock: 1, bp: true, arc: 0, range: 0, cd: 1, dmg: 0,
      short: 'Doesn’t shoot. Kills drop extra ore, so Overdrive fills faster.' },
    frost: { name: 'Frost Vent', unlock: 2, bp: true, arc: 0.8, range: 210, cd: 0.3, dmg: 3,
      short: 'Sprays frost that slows everything in its cone.' },
    drone: { name: 'Drone Bay', unlock: 2, bp: true, arc: 0, range: 0, cd: 0.5, dmg: 12,
      short: 'Launches a drone that circles the rig and shoots in any direction.' },
    saw: { name: 'Saw Arm', unlock: 1, bp: true, arc: Math.PI / 4 + 0.15, range: 130, cd: 0.25, dmg: 7,
      short: 'A spinning blade that shreds anything close. Great against clingers.' },
    quake: { name: 'Shockwave Emitter', unlock: 2, bp: true, arc: 0, range: 0, cd: 2.6, dmg: 22,
      short: 'Slams the ground: hurts and shoves back everything near the rig, in every direction.' },
    booster: { name: 'Booster Coil', unlock: 2, bp: true, arc: 0, range: 0, cd: 1, dmg: 0,
      short: 'Doesn’t shoot. The two parts next to it fire 30% faster.' },
    // field defenses: placed anywhere in the dig site instead of on the rig
    sentry: { name: 'Sentry Post', unlock: 0, field: true, arc: TAU, range: 240, cd: 0.55, dmg: 12,
      short: 'Place it anywhere in the field. Shoots enemies near it in every direction.' },
    mine: { name: 'Proximity Mine', unlock: 1, field: true, arc: 0, range: 0, cd: 3.5, dmg: 60, aoe: 75,
      short: 'Place it in an enemy lane. Explodes when enemies get close, then re-arms.' },
    barricade: { name: 'Barricade', unlock: 1, bp: true, field: true, arc: 0, range: 0, cd: 1, dmg: 0, hp: 400,
      short: 'A wall in the field. Enemies in that lane must chew through it. Rebuilt every wave.' },
    rocket: { name: 'Rocket Pod', unlock: 3, bp: true, arc: 1.2, range: 520, cd: 1.6, dmg: 20, aoe: 45,
      short: 'Fires homing rockets that chase enemies and explode.' },
    grav: { name: 'Gravity Well', unlock: 2, bp: true, arc: 0.7, range: 330, cd: 1.0, dmg: 8,
      short: 'Pulls enemies in its cone into a tight cluster and crushes them. Great with splash weapons.' },
    flame: { name: 'Flamethrower', unlock: 2, bp: true, arc: 0.5, range: 290, cd: 0.15, dmg: 6,
      short: 'Sprays fire that sets enemies burning for a few seconds. Melts crowds up close.' },
    // 2026-11-29 batch: six more parts for run variety (no blueprint needed)
    boomer: { name: 'Boomerang', unlock: 1, arc: 1.0, range: 300, cd: 1.4, dmg: 15,
      short: 'Throws a blade that flies out and comes back, cutting everything on the way both times.' },
    reso: { name: 'Resonator', unlock: 1, arc: 0, range: 0, cd: 1, dmg: 30,
      short: 'Doesn’t aim. Every PERFECT tap sends a shockwave out from it.' },
    ricochet: { name: 'Ricochet Gun', unlock: 2, arc: 1.0, range: 330, cd: 0.85, dmg: 11, bounces: 3,
      short: 'Its shot bounces between 3 more enemies, hitting harder with every bounce.' },
    acid: { name: 'Acid Sprayer', unlock: 2, arc: 0.6, range: 240, cd: 0.6, dmg: 4,
      short: 'Sprays acid. Soaked enemies take 25% more damage from everything for 4 seconds.' },
    metro: { name: 'Metronome', unlock: 3, arc: 0, range: 0, cd: 1, dmg: 0,
      short: 'Doesn’t shoot. On every beat of the music, the parts next to it reload faster.' },
    rail: { name: 'Railgun', unlock: 4, arc: 0.9, range: 700, cd: 3.2, dmg: 70,
      short: 'Shoots the toughest enemy in its cone, piercing everything in the line. Double damage to bosses and elites.' },
    pylon: { name: 'Tesla Pylon', unlock: 1, bp: true, field: true, arc: TAU, range: 200, cd: 0.9, dmg: 14, chain: 3,
      short: 'Place it in the field. Zaps nearby enemies, and lightning arcs link it to your other Pylons.' }
  };
  // blueprint parts every player starts with, so even the first run has a real choice
  const STARTER_BP = ['flak', 'frost', 'saw'];
  // Mixed Rig: different part types on the rig pay off, not only stacking copies to evolve (field defenses don't count)
  const MIX = [
    { n: 4, dmg: 1.1, rate: 1, ico: '◆', name: 'Mixed Rig', txt: '+10% damage' },
    { n: 6, dmg: 1.2, rate: 1.1, ico: '◆◆', name: 'Full Toolkit', txt: '+20% damage, +10% fire rate' }
  ];
  const LVL_DMG = [0, 1, 1.7, 2.6];
  const LVL_CD = [0, 1, 0.85, 0.72];
  // Level 3 = EVOLVED: a new named part with its own look and behaviour
  // card text: one short line per part (the full text stays in the part inspector)
  const CARD_TXT = {
    cannon: 'Shoots the closest enemy.', shield: 'Blocks shots from its side.', repair: 'Slowly repairs the rig.',
    mortar: 'Lobs shells at far groups.', zapper: 'Zaps 3 nearby enemies.', laser: 'A beam through a whole line.',
    flak: 'Pellet spray. Brutal up close.', magnet: 'More ore from kills.', frost: 'Slows everything in its cone.',
    drone: 'A drone circles and shoots.', saw: 'Shreds anything close.', quake: 'Slams back everything near.',
    booster: 'Neighbours fire 30% faster.', sentry: 'A gun tower in the field.', mine: 'Blows up when enemies near.',
    barricade: 'A wall that blocks a lane.', rocket: 'Homing rockets.', grav: 'Pulls enemies into a clump.',
    flame: 'Sets enemies burning.', boomer: 'A blade that flies out and back.', reso: 'Every PERFECT sends a blast.',
    ricochet: 'Shots bounce to 3 more enemies.', acid: 'Soaked enemies take +25% damage.', metro: 'Neighbours reload on the beat.',
    rail: 'Pierces a line. 2× vs bosses.', pylon: 'Zaps enemies near it in the field.'
  };
  const EVO_CARD_TXT = {
    shield: 'Bounces shots back.', magnet: 'More ore. Ore repairs the hull.', frost: 'Freezes. Frozen enemies shatter.',
    saw: 'Twin blades plus saw discs.', quake: 'A huge slam that stuns.', barricade: 'Tougher, with spikes.',
    grav: 'A black hole that crushes packs.', flame: 'Fire spreads between enemies.', reso: 'A bigger blast that stuns.',
    acid: '+40% damage, and acid splashes.', metro: 'Faster beats. Fever boosts all.', pylon: 'Arcs reach 6 enemies, far.'
  };
  const EVO = {
    cannon: { name: 'Gatling Rig', short: 'Spins up a non-stop stream of bullets.', st: { dmg: 10, cd: 0.1, range: 430, arc: 1.2 } },
    shield: { name: 'Bulwark', short: 'Bounces enemy shots back at them and shoves twice as hard.', st: { dmg: 30, cd: 1.6 } },
    repair: { name: 'Nanoforge', short: 'Repairs the rig fast, even mid-fight.', st: { cd: 1.2 } },
    mortar: { name: 'Carpet Bomber', short: 'Drops a line of 5 shells at once.', st: { dmg: 34, cd: 2.2, range: 600, arc: 1.4 } },
    zapper: { name: 'Storm Coil', short: 'Lightning jumps between up to 8 enemies.', st: { dmg: 17, cd: 0.7, range: 300, arc: 1.9 } },
    laser: { name: 'Sun Lance', short: 'A huge beam that sweeps across its whole cone.', st: { dmg: 80, cd: 2.4, range: 650, arc: 0.8 } },
    flak: { name: 'Hailstorm', short: '12 pellets per blast that knock enemies back.', st: { dmg: 9, cd: 0.8, range: 340, arc: 1.1 } },
    magnet: { name: 'Ore Siphon', short: 'Even more ore, ore repairs the hull, and Overdrive lasts 30% longer.', st: {} },
    frost: { name: 'Cryo Storm', short: 'Nearly freezes enemies. Frozen ones shatter and hurt their friends.', st: { dmg: 6, arc: 1.3, range: 280 } },
    drone: { name: 'Drone Hive', short: 'Three drones guard every side of the rig.', st: { dmg: 14, cd: 0.4 } },
    saw: { name: 'Buzzsaw Ring', short: 'Twin giant blades, and it hurls piercing saw discs at far enemies.', st: { dmg: 14, range: 175, arc: Math.PI / 4 + 0.35 } },
    quake: { name: 'Seismic Hammer', short: 'A huge slam that reaches far and stuns everything it hits.', st: { dmg: 45, cd: 2.4 } },
    booster: { name: 'Reactor Core', short: 'Neighbours fire 60% faster and hit 25% harder.', st: {} },
    sentry: { name: 'Watchtower', short: 'A tall twin-barrel tower with long range.', st: { dmg: 18, cd: 0.3, range: 320 } },
    mine: { name: 'Cluster Mine', short: 'A huge blast that re-arms fast.', st: { dmg: 95, cd: 2.2 } },
    barricade: { name: 'Spiked Wall', short: 'Twice as tough, and spikes hurt anything chewing on it.', st: {} },
    rocket: { name: 'Swarm Battery', short: 'Five homing rockets per volley.', st: { dmg: 17, cd: 1.5, range: 560 } },
    grav: { name: 'Singularity', short: 'A black-hole pull that holds whole packs in place and crushes them hard.', st: { dmg: 22, cd: 0.7, range: 380, arc: 0.85 } },
    flame: { name: 'Inferno', short: 'Longer, hotter flames. Burning enemies spread fire to their neighbours.', st: { dmg: 13, cd: 0.12, range: 410, arc: 0.65 } },
    boomer: { name: 'Twin Glaive', short: 'Throws two blades in a V, and they hit harder.', st: { dmg: 24, cd: 1.2, range: 340 } },
    reso: { name: 'Harmonic Core', short: 'A bigger shockwave that stuns, and it also pulses on every other beat during Fever.', st: { dmg: 55 } },
    ricochet: { name: 'Pinball', short: 'Bounces between 6 more enemies.', st: { dmg: 15, cd: 0.65, range: 380 } },
    acid: { name: 'Corroder', short: 'Soaked enemies take 40% more damage, and acid splashes onto nearby enemies.', st: { dmg: 6, range: 300, arc: 0.75 } },
    metro: { name: 'Conductor', short: 'Neighbours reload much faster on the beat, and during Fever every part does.', st: {} },
    rail: { name: 'Gauss Lance', short: 'A huge shot that stuns everything it pierces.', st: { dmg: 130, cd: 2.6, range: 760 } },
    pylon: { name: 'Arc Tower', short: 'Lightning jumps between 6 enemies, and its arcs to other Pylons reach much further.', st: { dmg: 22, cd: 0.65, range: 260 } }
  };
  // Neighbour links: two parts in side-by-side slots work together. Bonuses ADD like the Booster's.
  const LINKS = {
    'frost+zapper': { name: 'Superconductor', fx: { zapper: { dmg: 0.35 } }, txt: 'Zapper hits 35% harder' },
    'frost+laser': { name: 'Thermal Shock', fx: { laser: { dmg: 0.3 } }, txt: 'Laser hits 30% harder' },
    'saw+shield': { name: 'Spiked Guard', fx: { saw: { dmg: 0.3 }, shield: { rate: 0.2 } }, txt: 'Saw hits 30% harder, Shield shoves 20% faster' },
    'repair+shield': { name: 'Fortify', fx: { repair: { rate: 0.3 } }, txt: 'Repair Bay works 30% faster' },
    'mortar+rocket': { name: 'Artillery', fx: { mortar: { rate: 0.15 }, rocket: { rate: 0.15 } }, txt: 'both fire 15% faster' },
    'cannon+flak': { name: 'Bullet Hose', fx: { cannon: { rate: 0.12 }, flak: { rate: 0.12 } }, txt: 'both fire 12% faster' },
    'quake+saw': { name: 'Grinder', fx: { quake: { dmg: 0.2 }, saw: { dmg: 0.2 } }, txt: 'both hit 20% harder' },
    'drone+magnet': { name: 'Collector', fx: { drone: { rate: 0.25 } }, txt: 'Drones fire 25% faster' },
    'laser+zapper': { name: 'Overcharge', fx: { laser: { dmg: 0.15 }, zapper: { dmg: 0.15 } }, txt: 'both hit 15% harder' },
    'cannon+laser': { name: 'Spotter', fx: { cannon: { dmg: 0.2 } }, txt: 'Cannon hits 20% harder' },
    'flak+frost': { name: 'Cold Snap', fx: { flak: { dmg: 0.25 } }, txt: 'Flak hits 25% harder' },
    'grav+mortar': { name: 'Gravity Bomb', fx: { mortar: { dmg: 0.25 } }, txt: 'Mortar hits 25% harder' },
    'flak+grav': { name: 'Vacuum', fx: { flak: { dmg: 0.25 } }, txt: 'Flak hits 25% harder' },
    'grav+rocket': { name: 'Homing Field', fx: { rocket: { dmg: 0.2 }, grav: { rate: 0.15 } }, txt: 'Rockets hit 20% harder, the Well crushes 15% faster' },
    'flame+zapper': { name: 'Plasma', fx: { flame: { dmg: 0.25 }, zapper: { dmg: 0.15 } }, txt: 'Flamethrower hits 25% harder, Zapper 15%' },
    'flame+grav': { name: 'Furnace', fx: { flame: { dmg: 0.3 } }, txt: 'Flamethrower hits 30% harder' },
    'acid+rail': { name: 'Etch', fx: { rail: { dmg: 0.25 } }, txt: 'Railgun hits 25% harder' },
    'acid+flame': { name: 'Napalm', fx: { flame: { dmg: 0.25 }, acid: { rate: 0.2 } }, txt: 'Flamethrower hits 25% harder, Acid sprays 20% faster' },
    'boomer+saw': { name: 'Blade Dance', fx: { boomer: { dmg: 0.2 }, saw: { dmg: 0.2 } }, txt: 'both hit 20% harder' },
    'ricochet+zapper': { name: 'Arc Bounce', fx: { ricochet: { dmg: 0.25 } }, txt: 'Ricochet Gun hits 25% harder' },
    'metro+reso': { name: 'Rhythm Section', fx: { reso: { dmg: 0.5 } }, txt: 'Resonator hits 50% harder' },
    'cannon+ricochet': { name: 'Trick Shot', fx: { cannon: { rate: 0.12 }, ricochet: { rate: 0.12 } }, txt: 'both fire 12% faster' },
    'mortar+quake': { name: 'Aftershock', fx: { mortar: { dmg: 0.2 }, quake: { rate: 0.15 } }, txt: 'Mortar hits 20% harder, Shockwave 15% faster' }
  };
  const NO_TWIN = ['magnet', 'booster', 'reso', 'metro'];
  function linkOf(a, b) {
    if (!a || !b || PARTS[a].field || PARTS[b].field) return null;
    if (a === b) return NO_TWIN.includes(a) ? null : { name: 'Twin', fx: { [a]: { rate: 0.1 } }, txt: 'both fire 10% faster' };
    return LINKS[[a, b].sort().join('+')] || null;
  }
  const EVO_ORDER = ['cannon', 'shield', 'repair', 'mortar', 'zapper', 'laser', 'flak', 'magnet', 'frost', 'drone', 'saw', 'quake', 'booster', 'rocket', 'grav', 'flame', 'boomer', 'reso', 'ricochet', 'acid', 'metro', 'rail', 'sentry', 'mine', 'barricade', 'pylon'];
  // ---- Between-run progress: everything is earned by playing, nothing happens while you're away
  const BLUEPRINTS = { flak: 'Clear wave 2', magnet: 'Clear wave 3', frost: 'Beat the first boss', drone: 'Evolve any part',
    saw: 'Destroy 250 enemies (all runs)', quake: 'Clear a wave without hull damage', booster: 'Fill 8 slots in one run', rocket: 'Clear wave 10', barricade: 'Place 3 field defenses in one run', grav: 'Catch a Loot Goblin', flame: 'Reach a ×25 combo', pylon: 'Place 5 field defenses in one run' };
  const RIGS = {
    prospector: { name: 'Prospector', icon: ['cannon', 1], hp: 500, start: ['cannon'], blurb: 'The all-rounder. Mix lots of different parts.' },
    bastion: { name: 'Bastion', icon: ['shield', 2], hp: 650, heal: 0.4, start: ['cannon', null, 'shield'], how: 'Clear wave 6', blurb: 'The fortress. Shields that hit back, and a thick hull that patches up more between waves.' },
    overclocker: { name: 'Overclocker', icon: ['magnet', 1], hp: 480, odMul: 0.7, start: ['cannon'], how: 'Clear wave 8', blurb: 'Lives on Overdrive. Thin hull, fast charge.' },
    tinker: { name: 'Tinker', icon: ['zapper', 1], hp: 540, cards: 4, start: ['zapper'], how: 'Find 3 evolutions', blurb: 'The gadgeteer. More choice, faster upgrades, drones and gravity.' },
    conductor: { name: 'Conductor', icon: ['metro', 2], hp: 480, start: ['cannon', null, 'metro'], how: 'Start Fever 3 times in one run', blurb: 'The band leader. Lives for PERFECTs and Fever.' },
    alchemist: { name: 'Alchemist', icon: ['acid', 2], hp: 470, start: ['cannon', null, 'acid'], how: 'Evolve Acid, Flame or Frost', blurb: 'The chemist. Soak, burn and freeze them, then watch them melt.' },
    storm: { name: 'Stormcaller', icon: ['zapper', 2], hp: 460, start: ['cannon', null, 'zapper'], how: 'Evolve a Zapper', blurb: 'The weather maker. Kills call down lightning.' },
    golden: { name: 'Golden Rig', icon: ['cannon', 3], hp: 430, start: [['cannon', 3]], how: 'Win a run', blurb: 'The show-off. Starts with a Gatling Rig already evolved.' },
    navigator: { name: 'Navigator', icon: ['cannon', 2], hp: 480, readMul: 2, start: [['cannon', 2]], how: 'Get 25 Perfects in one run', blurb: 'The sniper. Hits harder up front, and every PERFECT tap pays extra ore.' },
    trapper: { name: 'Trapper', icon: ['mine', 1], hp: 540, fieldCap: 2, fieldDmg: 1.3, start: ['cannon'], field: [['sentry', -Math.PI / 2, 240], ['mine', Math.PI / 2, 250]], how: 'Place 10 field defenses (all runs)', blurb: 'The field engineer. Turrets, mines and pylons out in the dig site.' }
  };
  RIGS.contractor = { name: 'Contractor', icon: ['mortar', 1], hp: 520, contracts: 2, start: ['cannon'], how: 'Complete 5 contracts (all runs)', blurb: 'The risk taker. Contracts every wave and big explosions.' };
  RIGS.pulsar = { name: 'Pulsar', icon: ['quake', 2], hp: 410, pulseCd: 0.55, start: ['quake'], how: 'Hit 6 enemies with one Repulse', blurb: 'The bruiser. Repulse is its main weapon.' };
  // Tree's Company: four more trees, each with its own trick (all available from the start)
  RIGS.sequoia = { name: 'Sequoia', icon: ['rail', 1], hp: 800, turn: 0.55, start: ['cannon', null, 'rail'], blurb: 'Enormous bark. Turns very slowly.' };
  RIGS.apple = { name: 'Apple Tree', icon: ['cannon', 1], hp: 480, start: ['cannon'], blurb: 'Every PERFECT drops an apple on the nearest person.' };
  RIGS.cactus = { name: 'Cactus', icon: ['saw', 1], hp: 520, spikes: true, start: ['saw', null, 'cannon'], blurb: 'Technically not a tree. Anyone clinging takes triple damage.' };
  RIGS.xmas = { name: 'Christmas Tree', icon: ['shield', 1], hp: 400, randomStart: 3, start: [], blurb: 'Already decorated: starts with three random things. Thin bark.' };
  RIGS.daredevil = { name: 'Daredevil', icon: ['saw', 2], hp: 360, comboWin: 2.3, comboCap: 100, start: ['saw', null, 'cannon'], how: 'Reach a ×50 combo', blurb: 'Glass cannon. Close-range parts and huge combos.' };
  // ---- Rig identities: every rig has a signature trait, specialty parts (offered more often, with a twist only
  // that rig gets) and two rig-only boss perks (see PERKS, `rig:`), so each one pushes toward its own kind of build
  const IDENT = {
    prospector: { plan: 'Mix lots of different parts for Mix bonuses.', trait: ['Steady', 'One free restock at every stall. Mixes need one fewer kind.'],
      spec: { cannon: { txt: 'shots pierce one extra enemy', pierce: 1 }, magnet: { txt: 'its ore bonus is doubled', magnet2: 1 } } },
    bastion: { plan: 'Build a wall of Shields and Repair Bays and outlast everything.', trait: ['Mirror Bark', 'Signs bounce shots back. A bake sale every break, mending 50%.'],
      spec: { shield: { txt: 'bounces shots back from level 1, +40 hull', reflect: 1 }, repair: { txt: 'repairs 40% faster', rate: 0.4 } } },
    overclocker: { plan: 'Stack fast throwers and keep the bark up.', trait: ['Growth Spurt', 'Everything on it throws 20% faster.'],
      spec: { booster: { txt: 'neighbours also hit 15% harder', boostDmg: 0.15 }, zapper: { txt: 'fires 25% faster', rate: 0.25 } } },
    tinker: { plan: 'Let Drones and Gravity Wells do the work.', trait: ['All Branches', 'One extra stall item. Every 4th thing arrives a level up.'],
      spec: { drone: { txt: 'launches one extra drone', drones: 1 }, grav: { txt: 'pulls 40% harder over a wider area', pull: 1.4 } } },
    navigator: { plan: 'Hit PERFECTs; put Lasers and Rockets up front.', trait: ['Spotlight', 'Gold targets hit 30% harder. PERFECT gives +2 acorns.'],
      spec: { laser: { txt: 'charges and fires 30% faster', rate: 0.3, charge: 0.6 }, rocket: { txt: 'fires one extra rocket', rockets: 1 } } },
    trapper: { plan: 'Build out into the field with Sentries, Mines and Pylons.', trait: ['Fieldcraft', 'Starts with two field things. Field things hit harder, cost 30% less.'],
      spec: { sentry: { txt: 'reaches 25% further', range: 0.25 }, mine: { txt: 'blasts set enemies on fire', burn: 1 }, pylon: { txt: 'arcs reach 30% further', range: 0.3 } } },
    contractor: { plan: 'Take every contract; Mortars and Flak for big booms.', trait: ['Reputation', 'Double dares every wave, each +6% damage. Tough crowds always offered.'],
      spec: { mortar: { txt: 'blasts are 30% bigger', blast: 0.3 }, flak: { txt: 'fires 3 extra pellets', pellets: 3 } } },
    pulsar: { plan: 'Let them close in, then Repulse. Shockwave and Frost hold them.', trait: ['Nova', 'Shoo recharges twice as fast and hits harder.'],
      spec: { quake: { txt: 'reaches 20% further', qr: 0.2 }, frost: { txt: 'slows 15% more', slow: 0.15 } } },
    daredevil: { plan: 'Fight up close and keep the combo alive.', trait: ['Adrenaline', 'Combos make things throw faster. Stall 20% cheaper. Tiny bark.'],
      spec: { saw: { txt: 'hurls saw discs from level 2', disc: 1 }, flame: { txt: 'burns last 50% longer', burnT: 0.5 } } },
    conductor: { plan: 'Hit every beat, stack rhythm parts and live in Fever.', trait: ['Showtime', 'Groove needs 3 fewer PERFECTs and lasts 3s longer.'],
      spec: { reso: { txt: 'hits 40% harder', dmg: 0.4 }, ricochet: { txt: 'fires 25% faster', rate: 0.25 } } },
    alchemist: { plan: 'Mix Acid, Flame and Frost: each one makes the others hurt more.', trait: ['Catalyst', 'Stung, chipped or slowed people take 25% more damage.'],
      spec: { acid: { txt: 'sprays 30% faster', rate: 0.3 }, flame: { txt: 'hits 25% harder', dmg: 0.25 }, frost: { txt: 'reaches 25% further', range: 0.25 } } },
    storm: { plan: 'Kill fast and often: every 10th kill brings a lightning strike. Zappers and Pylons.', trait: ['Thunderhead', 'Every 10th knock-out calls lightning on the toughest person.'],
      spec: { zapper: { txt: 'fires 25% faster', rate: 0.25 }, pylon: { txt: 'arcs reach 30% further', range: 0.3 }, ricochet: { txt: 'hits 20% harder', dmg: 0.2 } } },
    sequoia: { plan: 'Soak everything up and line up long shots. Turn early.', trait: ['Old Growth', 'Huge bark, but swings round to aim at half speed.'],
      spec: { rail: { txt: 'hits 25% harder', dmg: 0.25 }, mortar: { txt: 'blasts are 25% bigger', blast: 0.25 } } },
    apple: { plan: 'Hit PERFECTs: each one drops an apple on someone.', trait: ['Windfall', 'Every PERFECT drops an apple on the nearest person.'],
      spec: { cannon: { txt: 'fires 20% faster', rate: 0.2 }, flak: { txt: 'fires 3 extra acorns', pellets: 3 } } },
    cactus: { plan: 'Let them cling, then let the spines and brambles work.', trait: ['Spines', 'Anyone clinging takes triple damage.'],
      spec: { saw: { txt: 'hurls thorns from level 2', disc: 1 }, quake: { txt: 'reaches 20% further', qr: 0.2 } } },
    xmas: { plan: 'Make the most of whatever you unwrapped.', trait: ['Pre-Decorated', 'Starts with three random things. A present at every break.'],
      spec: { booster: { txt: 'neighbours also hit 15% harder', boostDmg: 0.15 }, magnet: { txt: 'its acorn bonus is doubled', magnet2: 1 } } },
    golden: { plan: 'Evolve parts fast: every evolution heals.', trait: ['Gold Standard', 'Evolving costs 25% less, and every evolution mends 25% bark.'],
      spec: { cannon: { txt: 'hits 20% harder', dmg: 0.2 }, laser: { txt: 'hits 20% harder', dmg: 0.2 } } }
  };
  const specOf = (type) => (G && G.rigId && IDENT[G.rigId] && IDENT[G.rigId].spec[type]) || null;
  const specVal = (type, k) => { const sp = specOf(type); return (sp && sp[k]) || 0; };
  const isRig = (id) => !!(G && G.rigId === id);
  // explosions: Contractor's Demolition perk and Mortar specialty make them bigger
  const blastMul = (type) => (hasPerk('demo') ? 1.35 : 1) * (1 + specVal(type, 'blast'));
  const RIG_ORDER = ['prospector', 'sequoia', 'apple', 'cactus', 'xmas', 'bastion', 'overclocker', 'tinker', 'navigator', 'trapper', 'contractor', 'pulsar', 'daredevil', 'conductor', 'alchemist', 'storm', 'golden'];
  // ---- Dig sites: each has its own look, its own wave scripts to learn and a small twist
  const SITES = {
    quarry: { name: 'Copper Quarry', seed: 0, bosses: ['boss_excavator', 'boss_pyroclast'], twist: 'The classic dig. No surprises.',
      ink: {} },
    frost: { name: 'Frost Shelf', seed: 1000, native: 'cryo_beetle', spd: 0.9, bosses: ['boss_dreadnought', 'boss_pyroclast'], extraPack: 1, how: 'Clear wave 6', twist: 'Slower enemies, but an extra pack each wave.',
      ink: { ground: '#C8D3D6', ground2: '#AEBFC6', groundL: '#E6EEF0', rock: '#8FA6B2', rockD: '#647D8A', rockL: '#D2E3EA', crystal: '#8FD8F0', crystalD: '#4F9DBA' }, snow: true },
    magma: { name: 'Magma Vents', seed: 2000, native: 'magma_slime', vents: true, bosses: ['boss_excavator', 'boss_quantum'], how: 'Win a run', twist: 'Lava vents burn enemies on them.',
      ink: { ground: '#5A443C', ground2: '#45332D', groundL: '#6E5850', rock: '#3E3432', rockD: '#26201F', rockL: '#66575A', crystal: '#FF8A3A', crystalD: '#C24E1E' }, lava: true },
    crystal: { name: 'Crystal Caverns', seed: 3000, native: 'void_weaver', oreMul: 1.5, bosses: ['boss_dreadnought', 'boss_quantum'], how: 'Win twice', twist: 'Enemies drop 50% more ore.',
      ink: { ground: '#6E5E86', ground2: '#594A70', groundL: '#8676A0', rock: '#5A4C6E', rockD: '#3E3250', rockL: '#8A7AA6', crystal: '#E58BE5', crystalD: '#9A3FA0' }, gems: true }
  };
  SITES.shaft = { name: 'Deep Shaft', seed: 4000, dark: true, native: 'vortex_wisp', bosses: ['boss_excavator', 'boss_quantum'], how: 'Win on Crystal Caverns',
    twist: 'Pitch dark. Only your lights show the way.',
    ink: { ground: '#4A4038', ground2: '#3A322C', groundL: '#5A4E44', rock: '#3A3430', rockD: '#211D1A', rockL: '#5E5550', crystal: '#7FE0C8', crystalD: '#3A9C84' } };
  SITES.gold = { name: 'Gold Rush', seed: 5000, native: 'shellback', oreMul: 2, hp: 1.25, goldDust: true, bosses: ['boss_brood', 'boss_storm'], how: 'Reach wave 10',
    twist: 'Double ore, but tougher enemies.',
    ink: { ground: '#D9B872', ground2: '#C4A15C', groundL: '#E8CD8E', rock: '#A88A55', rockD: '#7A6238', rockL: '#CDB080', crystal: '#F2C230', crystalD: '#B98614' } };
  const SITE_ORDER = ['quarry', 'frost', 'magma', 'crystal', 'shaft', 'gold'];
  // ---- Hazard levels: each one stacks on top of the ones before it. Win a level to unlock the next.
  const HAZ = [
    { name: 'Normal', desc: 'The standard dig.' },
    // levels 1-4 only stack up to Challenge now; players pick Normal or Challenge
    // Tree's Company: retuned 2026-11-30 for no permanent upgrades (bot wins Challenge ~1 in 3, was 0 in 12)
    { name: 'Hard', desc: 'Tougher enemies.', hp: 1.15 },
    { name: 'Hard', desc: 'Faster enemies, later warnings.', spd: 1.04, warn: 0.2 },
    { name: 'Hard', desc: 'Elites. Enemies hit harder.', elite: 0.08, dmg: 1.12, hp: 1.05 },
    { name: 'Very hard', desc: 'Extra packs, less repair.', heal: -0.06, spd: 1.03, hp: 1.04, packs: 1 },
    { name: 'Challenge', desc: 'Tougher, faster, harder-hitting people, elites, an extra group each wave, less repair and bigger bosses.', boss: 1.2, dmg: 1.15, hp: 1.22, weak: 0.45 } // build #7: more gold targets (up to 6) made Challenge easy again (bot 7/8): weak 0.6 -> 0.45, hp 1.15 -> 1.22. // 2026-12-04: the busier rhythm (about a third more taps) made Challenge easy again (bot 12/16 vs 8/16): weak 0.78 → 0.6, hp 1.1 → 1.15, dmg 1.1 → 1.15. 2026-12-01: more gold targets made Challenge easy; their hits do 22% less here (hp alone didn't bite: they hit for a share of health) (2026-12-01): more gold targets had made Challenge too easy
  ];
  function hazardMods(level) {
    // Normal is a little gentle (enemies at 85% health); Hazard 1 brings them back up
    const m = { hp: 0.85, spd: 1, warn: 0, elite: 0, heal: 0, boss: 1, dmg: 1, packs: 0, level };
    for (let k = 1; k <= level; k++) {
      const h = HAZ[k];
      if (h.hp) m.hp *= h.hp;
      if (h.spd) m.spd *= h.spd;
      if (h.weak) m.weak = (m.weak || 1) * h.weak; // gold-target damage
      if (h.warn) m.warn += h.warn;
      if (h.elite) m.elite = Math.max(m.elite, h.elite);
      if (h.heal) m.heal += h.heal;
      if (h.boss) m.boss *= h.boss;
      if (h.dmg) m.dmg *= h.dmg;
      if (h.packs) m.packs += h.packs;
    }
    return m;
  }
  // run-wide modifiers (the run twist now, boss perks later all multiply these)
  const baseMods = () => ({ dmg: 1, rate: 1, ore: 1, hull: 1, range: 1, spd: 1, hp: 1, elite: 0, cards: 0, freeReroll: 0, packs: 0 });
  // Run draw: every normal run rolls a twist, a hot part and an out-of-stock part, so no two runs play the same
  // (wave directions stay fixed on purpose: learning them is part of the game)
  const RUN_TWISTS = [
    { name: 'Ore Rush', desc: 'Enemies drop 60% more ore.', fx: { ore: 1.6 } },
    { name: 'Glass Rig', desc: '40% less hull, but your parts hit 35% harder.', fx: { hull: 0.6, dmg: 1.35 } },
    { name: 'Elite Hunt', desc: 'Lots of elites (double ore, triple score), more as the waves go on.', fx: { elite: 0.18 } },
    { name: 'Overclocked', desc: 'Your parts fire 25% faster, but enemies are 15% faster.', fx: { rate: 1.25, spd: 1.15 } },
    { name: 'Heavy Metal', desc: 'Enemies have 40% more health, but you see an extra card every pick.', fx: { hp: 1.4, cards: 1 } },
    { name: 'Lucky Dig', desc: 'A free card reroll after every wave.', fx: { freeReroll: 1 } },
    { name: 'Long Shot', desc: 'Every part reaches 25% further.', fx: { range: 1.25 } },
    { name: 'Iron Hull', desc: '+50% hull, but parts fire 15% slower.', fx: { hull: 1.5, rate: 0.85 } },
    { name: 'Sharpshooter', desc: 'Parts reach 30% further and hit 10% harder, but fire 10% slower.', fx: { range: 1.3, dmg: 1.1, rate: 0.9 } },
    { name: 'Fragile Foes', desc: 'Enemies have 30% less health but move 20% faster.', fx: { hp: 0.7, spd: 1.2 } },
    { name: 'Swarm Season', desc: 'An extra pack every wave, but enemies have 15% less health.', fx: { packs: 1, hp: 0.85 } },
    { name: 'Big Spender', desc: 'An extra card every pick, but 20% less ore.', fx: { cards: 1, ore: 0.8 } },
    { name: 'Bounty Season', desc: 'More elites, and all ore drops are 25% bigger.', fx: { elite: 0.12, ore: 1.25 } },
    { name: 'Brawler', desc: 'Parts hit 25% harder but reach 15% less far.', fx: { dmg: 1.25, range: 0.85 } },
    { name: 'Steady Rig', desc: 'Parts reach 15% further and fire 10% faster, enemies have 15% more health.', fx: { range: 1.15, rate: 1.1, hp: 1.15 } },
    { name: 'Thin Ranks', desc: 'One extra pack every wave, but each enemy is 25% weaker.', fx: { packs: 1, hp: 0.75 } },
    { name: 'Reinforced', desc: '+30% hull, but 15% less ore.', fx: { hull: 1.3, ore: 0.85 } },
    // event seasons: one wave event turns up far more often
    { name: 'Gold Fever', desc: '✦ Gold Veins come often.', fx: { ev: 'gold' } },
    { name: 'Land of Giants', desc: '⬣ Giant waves come often.', fx: { ev: 'giants' } },
    { name: 'Drum Season', desc: '♫ Rhythm Rushes come often.', fx: { ev: 'rush' } }
  ];
  const HOT_DMG = 1.25;
  function rollRunDraw(sv) {
    const R = Math.random;
    const rp = (a) => a[Math.floor(R() * a.length)];
    const pool = Object.keys(PARTS).filter((k) => !PARTS[k].field && (!PARTS[k].bp || sv.bp.includes(k)));
    const start = new Set(G.slots.filter((q) => q.part).map((q) => q.part.type));
    G.hot = rp(pool.filter((k) => !start.has(k) && PARTS[k].unlock <= 3 && !['shield', 'repair', 'magnet', 'booster', 'reso', 'metro'].includes(k)));
    G.banned = rp(pool.filter((k) => k !== G.hot && !start.has(k) && k !== 'cannon' && k !== 'shield'));
    const tw = rp(RUN_TWISTS);
    G.twist = tw;
    Object.entries(tw.fx).forEach(([k, v]) => { if (k === 'ev') return; if (['elite', 'cards', 'freeReroll', 'packs'].includes(k)) G.mods[k] += v; else G.mods[k] *= v; });
    if (tw.fx.hull) { G.rig.maxHp = Math.round(G.rig.maxHp * tw.fx.hull); G.rig.hp = G.rig.maxHp; }
    if (tw.fx.freeReroll) G.rerolls += tw.fx.freeReroll;
  }
  // the run's draw in two short lines: the twist, then the hot part and the missing part as icon chips
  const runDrawHtml = () => `<div class="draw"><p><b>${G.twist.name}.</b> ${G.twist.desc}</p>`
    + `<div class="draw-chips"><span class="hot"><img src="${partIcon(G.hot, 1)}" alt="">${PARTS[G.hot].name} <b>+25%</b></span>`
    + `<span class="miss"><img src="${partIcon(G.banned, 1)}" alt=""><s>${PARTS[G.banned].name}</s></span></div></div>`;
  // Pilot level ("protester level"): every run earns XP (score / 40). Each level pays 30 scrap.
  const xpToNext = (lvl) => 150 + 100 * lvl;
  // Rig mastery: each rig levels up from its own runs (score / 60). Small permanent perks for that rig.
  const MASTERY = [0, 250, 700, 1500, 2800];
  const MASTERY_PERKS = ['', '', '+5% hull', '+1 reroll each run', 'start with 15 ore', '+5% damage'];
  function masteryLevel(xp) { let l = 1; MASTERY.forEach((t, k) => { if (xp >= t) l = k + 1; }); return l; }
  function pilotLevel(xp) { let lvl = 1; let rest = xp; while (rest >= xpToNext(lvl)) { rest -= xpToNext(lvl); lvl++; } return { lvl, rest, need: xpToNext(lvl) }; }
  // Site medals: a long-term collection per dig site
  const MEDALS = [
    { id: 'b', ico: '🥉', name: 'Bronze', how: 'Win a run here' },
    { id: 's', ico: '🥈', name: 'Silver', how: 'Win here on Challenge' },
    { id: 'g', ico: '🥇', name: 'Gold', how: 'Score 25,000 in one run here' },
    { id: 'e', ico: '💎', name: 'Diamond', how: 'Reach Endless wave 20 here' }
  ];
  const GOLD_SCORE = 25000;
  // Feats: one-time achievements, each pays 50 scrap. Checked at the end of a run (r = run facts, sv = save).
  const FEATS = [
    { id: 'win', ico: '🏆', name: 'Drill Holds', desc: 'Win a run', ok: (r) => r.won },
    { id: 'combo', ico: '🔥', name: 'Combo King', desc: 'Reach a ×100 combo', ok: (r) => r.combo >= 100 },
    { id: 'reads', ico: '🎯', name: 'Mind Reader', desc: '40 Perfects in one run', ok: (r) => r.reads >= 40 },
    { id: 'flaw', ico: '✨', name: 'Untouchable', desc: '3 flawless waves in one run', ok: (r) => r.flawless >= 3 },
    { id: 'evo', ico: '⭐', name: 'Evolutionist', desc: '3 evolutions in one run', ok: (r) => r.evolved >= 3 },
    { id: 'links', ico: '⛓', name: 'Chain Gang', desc: '4 neighbour links active at once', ok: (r) => r.links >= 4 },
    { id: 'contracts', ico: '📜', name: 'Contract Killer', desc: '3 contracts in one run', ok: (r) => r.contracts >= 3 },
    { id: 'goblin', ico: '💰', name: 'Goblin Hunter', desc: 'Catch 5 Loot Goblins (all runs)', ok: (r, sv) => sv.rec.goblins >= 5 },
    { id: 'deep', ico: '∞', name: 'Deep Diver', desc: 'Reach Endless wave 20', ok: (r) => r.endless && r.wave >= 20 },
    { id: 'dark', ico: '🔦', name: 'Lights Out', desc: 'Win in the Deep Shaft', ok: (r) => r.won && r.site === 'shaft' },
    { id: 'hz5', ico: '☠', name: 'Challenger', desc: 'Win on Challenge', ok: (r) => r.won && r.hz >= 5 },
    { id: 'glass', ico: '✧', name: 'Glass Jaw', desc: 'Win with the Glass Cannon perk', ok: (r) => r.won && r.perks.includes('glass') },
    { id: 'score', ico: '💯', name: 'High Roller', desc: 'Score 50,000 in one run', ok: (r) => r.score >= 50000 },
    { id: 'pilot', ico: '🎖', name: 'Veteran', desc: 'Reach pilot level 10', ok: (r, sv) => pilotLevel(sv.xp).lvl >= 10 }
  ];
  // Contracts: an optional risk for the next wave, paid out if you clear it
  const CONTRACTS = {
    swarm: { name: 'Swarm Contract', risk: '2 extra packs', reward: '+1 part pick' },
    bounty: { name: 'Bounty Contract', risk: 'lots of elites', reward: '+30 ore, +500' },
    rush: { name: 'Rush Contract', risk: '25% faster', reward: '×1.5 score' },
    clean: { name: 'Clean Job', risk: 'no hull damage', reward: '+1 reroll, +800' }
  };
  // Boss perks: after every boss you pick 1 of 3 run-wide upgrades
  const PERKS = {
    hair: { name: 'Hair Trigger', ico: '⚡', desc: 'All parts fire 15% faster.', apply: (G) => { G.mods.rate *= 1.15; } },
    heavy: { name: 'Heavy Rounds', ico: '⬢', desc: 'All parts hit 20% harder.', apply: (G) => { G.mods.dmg *= 1.2; } },
    barrels: { name: 'Long Barrels', ico: '➹', desc: 'All parts reach 15% further.', apply: (G) => { G.mods.range *= 1.15; } },
    plating: { name: 'Armor Plating', ico: '▣', desc: '+150 max hull. Full repair now.', apply: (G) => { G.rig.maxHp += 150; G.rig.hp = G.rig.maxHp; } },
    hound: { name: 'Ore Hound', ico: '◆', desc: 'Enemies drop 40% more ore.', apply: (G) => { G.mods.ore *= 1.4; } },
    drill: { name: 'Salvage Drill', ico: '✚', desc: 'Every kill repairs 1 hull.' },
    chain: { name: 'Chain Reaction', ico: '✸', desc: 'Kills explode and hurt nearby enemies.' },
    capacitor: { name: 'Big Capacitor', ico: '◉', desc: 'Overdrive lasts 40% longer. +20 ore each wave.' },
    linkage: { name: 'Linkage', ico: '⛓', desc: 'Neighbour link bonuses are doubled.' },
    lucky: { name: 'Lucky Shots', ico: '✦', desc: '12% of hits deal double damage.' },
    oracle: { name: 'Fortune Teller', ico: '☉', desc: 'Every PERFECT: +2 ore, +100 score.' },
    choice: { name: 'Wide Selection', ico: '❖', desc: 'See one extra card every pick.', apply: (G) => { G.mods.cards += 1; } },
    spikes: { name: 'Spiked Hull', ico: '✶', desc: 'Clingers take triple damage.' },
    wind: { name: 'Second Wind', ico: '❤', desc: 'Once per run, survive a killing hit.' },
    pulse2: { name: 'Repulse Mk II', ico: '◎', desc: 'Repulse recharges 40% faster, reaches further and hits twice as hard.' },
    glass: { name: 'Glass Cannon', ico: '✧', desc: 'Parts hit 40% harder. Max hull −25%.', apply: (G) => { G.mods.dmg *= 1.4; G.rig.maxHp = Math.round(G.rig.maxHp * 0.75); G.rig.hp = Math.min(G.rig.hp, G.rig.maxHp); } },
    engineer: { name: 'Field Engineer', ico: '⚒', desc: 'Field defenses hit 35% harder. +2 field spots.' },
    hands: { name: 'Quick Hands', ico: '↻', desc: 'Get a free card reroll after every wave.', apply: (G) => { G.mods.freeReroll += 1; G.rerolls += 1; } },
    // rig-only perks: only offered to that rig, and every boss offers at least one of them while any are left
    motherlode: { rig: 'prospector', name: 'Mother Lode', ico: '⛏', desc: 'Every 8th kill drops a gold nugget.' },
    jack: { rig: 'prospector', name: 'Jack of All Trades', ico: '✪', desc: '+6% damage per different part type.' },
    fortress: { rig: 'bastion', name: 'Fortress', ico: '♜', desc: '+10% damage per Shield and Repair Bay.' },
    mirror: { rig: 'bastion', name: 'Mirror Finish', ico: '◈', desc: 'Tougher Shields. Bounced shots hit 3× and pierce.' },
    proto: { rig: 'tinker', name: 'Prototype Lab', ico: '⚗', desc: 'Evolved parts hit 30% harder.' },
    workbench: { rig: 'tinker', name: 'Workbench', ico: '⚙', desc: 'One extra part pick after every wave.' },
    lockon: { rig: 'navigator', name: 'Lock-On', ico: '⌖', desc: 'Every PERFECT: +30% damage for 4s.' },
    longsight: { rig: 'navigator', name: 'Long Sight', ico: '👁', desc: 'Earlier warnings. Wider PERFECT windows.' },
    killzone: { rig: 'trapper', name: 'Killzone', ico: '◎', desc: 'Enemies near field defenses take +30% damage.' },
    airdrop: { rig: 'trapper', name: 'Air Drop', ico: '🪂', desc: 'A free Sentry Post after every wave.' },
    hazardpay: { rig: 'contractor', name: 'Hazard Pay', ico: '💼', desc: 'Contracts also give a part pick and 15% hull.' },
    demo: { rig: 'contractor', name: 'Demolition', ico: '💥', desc: 'Every explosion is 35% bigger.' },
    echo: { rig: 'pulsar', name: 'Echo Pulse', ico: '◉', desc: 'Repulse fires twice.' },
    static: { rig: 'pulsar', name: 'Static Charge', ico: 'ϟ', desc: 'Repulse fires itself when 3+ enemies cling.' },
    bloodrush: { rig: 'daredevil', name: 'Bloodrush', ico: '♥', desc: 'Every 10 combo repairs 8 hull.' },
    closecall: { rig: 'daredevil', name: 'Close Call', ico: '⚠', desc: 'Enemies close to the rig take 30% more damage.' },
    midas: { rig: 'golden', name: 'Midas Touch', ico: '♛', desc: 'Kills score 50% more, and elites burst into 10 extra ore.' },
    gilded: { rig: 'golden', name: 'Gilded', ico: '✺', desc: 'All parts hit 12% harder for every evolved part on the rig.' }
  };
  const hasPerk = (id) => !!(G && G.perks && G.perks.includes(id));
  // MODS: one-off upgrades that turn up in part hands (about half of them). Each can be taken once per run.
  const MODS = {
    hollow: { name: 'Hollow Points', ico: '◎', desc: 'Gold targets hit 50% harder.' },
    fevchip: { name: 'Fever Chip', ico: '♫', desc: 'Fever needs 2 fewer PERFECTs in a row.' },
    longfever: { name: 'Long Fever', ico: '♪', desc: 'Fever lasts 3 seconds longer.' },
    plating: { name: 'Scrap Plating', ico: '▣', desc: '+100 max hull, and repairs 100 now.', apply: (G) => { G.rig.maxHp += 100; G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 100); } },
    gloves: { name: 'Magnet Gloves', ico: '✋', desc: 'Pickups last longer. Vaults need 1 tap less.' },
    spring: { name: 'Flick Spring', ico: '➶', desc: 'Flicked clingers take triple damage.' },
    encore: { name: 'Encore', ico: '❺', desc: '5-note sequences. Bigger FULL COMBO.' },
    goldrush: { name: 'Gold Rush', ico: '✦', desc: 'Gold targets turn up 30% more often.' },
    fork: { name: 'Tuning Fork', ico: 'Ψ', desc: 'Every PERFECT window is 20% wider.' },
    funnel: { name: 'Ore Funnel', ico: '⛛', desc: '+1 ore from every tap that pays ore.' },
    chain2: { name: 'Chain Bolts', ico: 'ϟ', desc: 'PERFECT gold targets chain 2 more.' },
    hotstreak: { name: 'Hot Streak', ico: '🔥', desc: 'During Fever, all parts hit 20% harder.' },
    shrapnel: { name: 'Shrapnel Hull', ico: '✶', desc: 'Clingers take a burst of damage.' },
    bounty: { name: 'Bounty Board', ico: '✪', desc: 'Elites drop a pickup when they die.' },
    reload: { name: 'Quick Reload', ico: '↻', desc: 'All parts fire 8% faster.', apply: (G) => { G.mods.rate *= 1.08; } },
    caliber: { name: 'Heavy Caliber', ico: '⬢', desc: 'All parts hit 10% harder.', apply: (G) => { G.mods.dmg *= 1.1; } },
    map: { name: 'Prospector’s Map', ico: '✧', desc: 'Wave events happen twice as often.' },
    slayer: { name: 'Giant Slayer', ico: '⚒', desc: 'Giants, elites and bosses take +30% damage.' },
    nova: { name: 'Star Burst', ico: '✷', desc: 'Every PERFECT blasts enemies near it.' },
    medic: { name: 'Field Medic', ico: '✚', desc: 'Every PERFECT repairs 3 hull.' },
    finale: { name: 'Grand Finale', ico: '✺', desc: 'Fever ends with a big chain blast.' },
    geode: { name: 'Geode Shells', ico: '❂', desc: 'Cracked shells explode. Tapped ones explode bigger.', need: (G) => ((G.roster || ROSTER)[WAVES] || []).includes('shellback') }
  };
  const hasMod = (id) => !!(G && G.modsHave && G.modsHave.includes(id));
  const isMod = (k) => typeof k === 'string' && k.startsWith('mod:');
  // endless: enemies keep getting faster and tougher past wave 6
  const spdMul = (w) => (w <= WAVES ? SPD_MUL[w] : Math.min(1.9, SPD_MUL[WAVES] + (w - WAVES) * 0.06));
  const ALL_BOSSES = ['boss_excavator', 'boss_dreadnought', 'boss_brood', 'boss_worm', 'boss_bulldozer', 'boss_mascot', 'boss_pyroclast', 'boss_quantum', 'boss_storm', 'boss_phalanx', 'boss_shareholders', 'boss_mayor', 'boss_colossus'];
  function loadSave() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem('sitin_save') || 'null'); } catch (e) { /* fresh */ }
    s = s || {};
    s.bp = s.bp || [];
    STARTER_BP.forEach((k) => { if (!s.bp.includes(k)) s.bp.push(k); });
    s.kills = s.kills || 0;
    s.hz = s.hz || 0;
    s.hzWin = s.hzWin || {};
    s.hazard = Math.min(s.hazard || 0, s.hz);
    s.scrap = s.scrap || 0;
    s.sites = s.sites || ['quarry'];
    s.site = SITES[s.site] && s.sites.includes(s.site) ? s.site : 'quarry';
    s.fieldPlaced = s.fieldPlaced || 0;
    s.rigs = s.rigs || ['prospector'];
    ['sequoia', 'apple', 'cactus', 'xmas'].forEach((id) => { if (!s.rigs.includes(id)) s.rigs.push(id); });
    s.best = s.best || {};
    s.xp = s.xp || 0;
    s.contractsDone = s.contractsDone || 0;
    s.rec = Object.assign({ runs: 0, wins: 0, combo: 0, flawless: 0, goblins: 0, bossKills: 0, bestStreak: 0, time: 0 }, s.rec || {});
    s.medals = s.medals || {};
    s.feats = s.feats || [];
    s.mastery = s.mastery || {};
    s.pace = s.pace || {};
    s.seen = s.seen || [];
    s.bestReads = s.bestReads || 0;
    // two difficulties now: Normal (hazard 0, for learning) and Challenge (hazard 5, everything stacked).
    // Easy and Hazards 1-4 are gone: old Hazard 3+ picks become Challenge, everything else Normal.
    s.hz = HAZ.length - 1;
    s.hazard = s.hazard >= 3 ? HAZ.length - 1 : 0;
    s.choice = RIGS[s.choice] && s.rigs.includes(s.choice) ? s.choice : 'prospector';
    return s;
  }
  function writeSave(s) { if (G && G.practice) return; try { localStorage.setItem('sitin_save', JSON.stringify(s)); } catch (e) { /* fine */ } } // practice runs save nothing

  // ---- Enemies -----------------------------------------------------------------------
  const ENEMIES = {
    scrap_mite: { hp: 22, spd: 74, dmg: 3, bite: 2, r: 14, kind: 'melee' },
    geode_brute: { hp: 95, spd: 40, dmg: 7, bite: 4, r: 22, kind: 'melee', armor: 1 },
    acid_pod: { hp: 40, spd: 46, dmg: 8, r: 16, kind: 'spit', stop: 270 },
    bore_charger: { hp: 58, spd: 52, dmg: 14, bite: 3, r: 18, kind: 'charge' },
    mortar_crab: { hp: 65, spd: 36, dmg: 10, r: 19, kind: 'mortar', stop: 400 },
    shield_drone: { hp: 48, spd: 92, dmg: 4, bite: 3, r: 16, kind: 'melee' },
    laser_sentinel: { hp: 75, spd: 34, dmg: 18, r: 19, kind: 'beam', stop: 360 },
    vortex_wisp: { hp: 26, spd: 82, dmg: 3, bite: 2, r: 13, kind: 'melee', weave: true },
    swarm_brooder: { hp: 110, spd: 34, dmg: 6, bite: 4, r: 22, kind: 'melee', split: 3 },
    shellback: { hp: 80, spd: 32, dmg: 6, bite: 4, r: 21, kind: 'melee', shell: true },
    shield_golem: { hp: 140, spd: 30, dmg: 8, bite: 5, r: 24, kind: 'melee', armor: 2, aura: 120 },
    quantum_stalker: { hp: 60, spd: 46, dmg: 5, bite: 4, r: 17, kind: 'melee', blink: 150 },
    fuse_tick: { hp: 70, spd: 50, dmg: 0, bite: 0, r: 19, kind: 'melee', bomb: 38 },
    // Tree's Company additions
    mower: { hp: 40, spd: 78, dmg: 3, bite: 2, r: 15, kind: 'melee', weave: true },
    rival: { hp: 46, spd: 44, dmg: 7, r: 16, kind: 'spit', stop: 290 },
    juggler: { hp: 72, spd: 50, dmg: 13, bite: 3, r: 18, kind: 'charge' },
    // site natives (from wave 2 on their own dig site) and the rare Loot Goblin
    cryo_beetle: { hp: 50, spd: 48, dmg: 4, bite: 3, r: 16, kind: 'melee', freeze: true },
    magma_slime: { hp: 72, spd: 40, dmg: 6, bite: 4, r: 19, kind: 'melee', split: 2, splitInto: 'mini_cinder' },
    mini_cinder: { hp: 14, spd: 105, dmg: 2, bite: 2, r: 11, kind: 'melee' },
    void_weaver: { hp: 55, spd: 44, dmg: 6, r: 17, kind: 'spit', stop: 300, drain: 6 },
    loot_goblin: { hp: 80, spd: 125, dmg: 0, r: 15, kind: 'runner', loot: true },
    supply_crate: { hp: 60, spd: 0, dmg: 0, r: 18, kind: 'crate', crate: true },
    brood_egg: { hp: 34, spd: 0, dmg: 0, r: 15, kind: 'egg', egg: true },
    boss_excavator: { hp: 750, spd: 24, dmg: 9, bite: 8, r: 40, kind: 'melee', summon: true, boss: true, tier: 1, name: 'MK-IX CORE EXCAVATOR', tip: 'Grinds the hull. Tap the rig to Repulse it!' },
    boss_dreadnought: { hp: 820, spd: 22, dmg: 8, bite: 7, r: 40, kind: 'melee', armor: 2, barrage: true, boss: true, tier: 1, name: 'IRON DREADNOUGHT', tip: 'Shell barrages. Kill it fast!' },
    boss_pyroclast: { hp: 2000, spd: 20, dmg: 12, r: 44, kind: 'boss_fan', stop: 330, boss: true, tier: 2, name: 'PYROCLAST MATRIARCH', tip: 'Fireball fans. Swat them!' },
    boss_quantum: { hp: 1850, spd: 26, dmg: 11, r: 42, kind: 'boss_warp', stop: 340, boss: true, tier: 2, name: 'QUANTUM HERALD', tip: 'Warps and fires beams. Tap the warnings!' },
    boss_brood: { hp: 820, spd: 24, dmg: 6, r: 42, kind: 'boss_brood', stop: 330, orbit: 0.16, boss: true, tier: 1, name: 'THE BROOD QUEEN', tip: 'Shoot the eggs!' },
    boss_worm: { hp: 780, spd: 34, dmg: 16, bite: 7, r: 40, kind: 'charge', burrow: true, boss: true, tier: 1, name: 'BEDROCK WYRM', tip: 'Burrows, then charges. Watch the red line!' },
    boss_storm: { hp: 1850, spd: 24, dmg: 9, r: 44, kind: 'boss_storm', stop: 340, orbit: 0.22, boss: true, tier: 2, name: 'STORM TITAN', tip: 'Lightning! Tap the blue circles.' },
    boss_phalanx: { hp: 2000, spd: 22, dmg: 12, r: 44, kind: 'boss_phalanx', stop: 300, armor: 2, phalanx: true, boss: true, tier: 2, name: 'BULWARK PHALANX', tip: 'Hit it when the shield swings away!' },
    boss_bulldozer: { hp: 880, spd: 30, dmg: 15, bite: 7, r: 42, kind: 'charge', armor: 2, boss: true, tier: 1, name: 'BRENDA', tip: 'She charges. Watch the red line and turn!' },
    boss_mascot: { hp: 760, spd: 34, dmg: 8, bite: 7, r: 40, kind: 'melee', summon: true, boss: true, tier: 1, name: 'TIMBER THE BEAVER', tip: 'Calls interns. Tap the tree to shoo him!' },
    boss_shareholders: { hp: 1900, spd: 24, dmg: 10, r: 44, kind: 'boss_fan', stop: 320, orbit: 0.2, boss: true, tier: 2, name: 'THE SHAREHOLDERS', tip: 'They circle and fire projections. Swat them!' },
    boss_mayor: { hp: 1850, spd: 26, dmg: 11, r: 42, kind: 'boss_warp', stop: 330, boss: true, tier: 2, name: 'THE MAYOR', tip: 'Turns up anywhere for a ribbon-cutting. Tap the warnings!' },
    boss_colossus: { hp: 4200, spd: 18, dmg: 12, r: 54, kind: 'boss_colossus', stop: 330, boss: true, tier: 3, name: 'THE CORE COLOSSUS', tip: 'Every trick at once. Save Overdrive!' }
  };
  // per run: enemies join in a shuffled order inside their tier (easy ones early, nasty ones late),
  // and one late enemy sits the run out, so the waves don't unfold the same way twice
  function rollRoster(R) {
    const sh = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const early = sh(['geode_brute', 'acid_pod', 'bore_charger', 'vortex_wisp', 'mower']);
    const mid = sh(['mortar_crab', 'shield_drone', 'swarm_brooder', 'shellback', 'rival']);
    const late = sh(['laser_sentinel', 'shield_golem', 'quantum_stalker', 'fuse_tick', 'juggler']);
    return rosterFrom(early, mid, late);
  }
  // 15 waves: a new enemy joins most waves (none on boss waves), and one late enemy sits the run out
  function rosterFrom(early, mid, late) {
    const adds = [[], ['scrap_mite'], [early[0]], [early[1]], [early[2]], [early[3]], [], [mid[0]], [mid[1]], [], [mid[2]], [late[0]], [], [late[1]], [], []];
    const out = [null];
    for (let w = 1; w <= WAVES; w++) out.push((out[w - 1] || []).concat(adds[w]));
    return out;
  }
  // per run: five bosses (waves 3, 6, 9, 12, 15). The first of each tier is the dig site's own boss half the time;
  // the second is a different one from the same tier; wave 15 is always the Core Colossus.
  const BOSS_T1 = ['boss_excavator', 'boss_dreadnought', 'boss_brood', 'boss_worm', 'boss_bulldozer', 'boss_mascot'];
  const BOSS_T2 = ['boss_pyroclast', 'boss_quantum', 'boss_storm', 'boss_phalanx', 'boss_shareholders', 'boss_mayor'];
  function rollBosses(site, R) {
    const sb = site.bosses || ['boss_excavator', 'boss_pyroclast'];
    const two = (own, pool) => {
      const a = R() < 0.5 ? own : pool[Math.floor(R() * pool.length)];
      const rest = pool.filter((b) => b !== a);
      return [a, rest[Math.floor(R() * rest.length)]];
    };
    return [...two(sb[0], BOSS_T1), ...two(sb[1], BOSS_T2), 'boss_colossus'];
  }
  // boss HP by wave: the second boss of each tier comes back tougher
  const BOSS_MUL = { 3: 1, 6: 1.6, 9: 1.1, 12: 1.55, 15: 1.3 };
  const NICE = { scrap_mite: 'Scrap Mites', geode_brute: 'Geode Brutes', acid_pod: 'Acid Pods (they shoot)', bore_charger: 'Bore Chargers (they charge)',
    mortar_crab: 'Mortar Crabs (they lob shells)', shield_drone: 'Shield Drones (fast)', laser_sentinel: 'Laser Sentinels (they fire beams)',
    vortex_wisp: 'Vortex Wisps (they zigzag)', shellback: 'Shellbacks (tap to crack their shells)', swarm_brooder: 'Swarm Brooders (they burst into mites)', shield_golem: 'Shield Golems (they protect their friends)', quantum_stalker: 'Quantum Stalkers (they teleport closer)', fuse_tick: 'Fuse Ticks (tap to set them off early)',
    cryo_beetle: 'Cryo Beetles (clinging ones freeze your turning)', mower: 'Mowers (they weave)', rival: 'Rivals (they throw from range)', juggler: 'Jugglers (they charge)', magma_slime: 'Magma Slimes (they split into cinders)', void_weaver: 'Void Weavers (their shots drain ore)' };
  // field guide text for every enemy (shown on the title once met)
  const GUIDE = {
    scrap_mite: ['Scrap Mite', 'Small and quick. Clings to the hull and chews.'],
    geode_brute: ['Geode Brute', 'Slow and tough, with light armour.'],
    acid_pod: ['Acid Pod', 'Stops at range and spits acid. Shields soak it.'],
    bore_charger: ['Bore Charger', 'Flashes a red line, then dashes at the hull.'],
    mortar_crab: ['Mortar Crab', 'Sits far out and lobs shells onto red circles.'],
    shield_drone: ['Shield Drone', 'Very fast. Gets in close quickly.'],
    laser_sentinel: ['Laser Sentinel', 'Shows a red line, then fires a beam from range.'],
    vortex_wisp: ['Vortex Wisp', 'Zigzags across its lane to slip past narrow guns.'],
    swarm_brooder: ['Swarm Brooder', 'Bursts into three Scrap Mites when destroyed.'],
    shellback: ['Shellback', 'Crystal shell blocks most damage. Tap it to crack it!'],
    shield_golem: ['Shield Golem', 'Enemies inside its bubble take 40% less damage. Kill it first.'],
    quantum_stalker: ['Quantum Stalker', 'Marks a spot closer in, then teleports there.'],
    fuse_tick: ['Fuse Tick', 'A walking bomb. Tap it to blow it up on its friends!'],
    cryo_beetle: ['Cryo Beetle', 'Frost Shelf. Freezes the hull while clinging.'],
    magma_slime: ['Magma Slime', 'Magma Vents. Splits into two fast Mini Cinders.'],
    mini_cinder: ['Mini Cinder', 'Tiny and fast.'],
    void_weaver: ['Void Weaver', 'Visitor Centre. Its purple shots take your acorns.'],
    loot_goblin: ['Loot Goblin', 'Circles the rig, then runs off. Catch it for a pile of ore.'],
    supply_crate: ['Supply Drop', 'Shoot it open before it vanishes for a random reward.'],
    boss_excavator: ['MK-IX Core Excavator', 'Boss. Grinds into the hull and calls Scrap Mites.'],
    boss_dreadnought: ['Iron Dreadnought', 'Boss. Armoured, drops shell barrages.'],
    boss_pyroclast: ['Pyroclast Matriarch', 'Boss. Fires fans of fireballs from range.'],
    boss_quantum: ['Quantum Herald', 'Boss. Warps around the rig and fires twin beams.'],
    brood_egg: ['Brood Egg', 'Laid by the Brood Queen. Hatches into three mites unless you pop it.'],
    boss_brood: ['The Brood Queen', 'Boss. Circles at range and lays eggs that hatch into mites.'],
    boss_worm: ['Bedrock Wyrm', 'Boss. Burrows under the rig, surfaces on a new side and charges.'],
    boss_storm: ['Storm Titan', 'Boss. Circles the rig and calls lightning onto the hull.'],
    boss_phalanx: ['Bulwark Phalanx', 'Boss. A swinging gold shield blocks hits from the front.'],
    boss_colossus: ['The Core Colossus', 'Final boss. Fireballs, barrages, beams and escorts, in turn.']
  };
  const WAVES = 15;
  // STAGE: how hard a wave is. A 15-wave run climbs a little each wave (wave 15 sits a bit past where the old
  // 6-wave run ended, since you have more parts by then). Endless keeps climbing a full step per wave.
  const STAGE_K = 0.55;
  const STAGE_MAX = 1 + (WAVES - 1) * STAGE_K;
  const stageOf = (w) => 1 + (Math.min(w, WAVES) - 1) * STAGE_K + Math.max(0, w - WAVES);
  const ST = () => stageOf((G && G.wave) || 1);
  // Challenge is tougher across the board: the rig aims itself, so your taps have to carry it
  // HP ramps from ×hp at wave 1 to ×(hp + ramp) at wave 15 (late waves are where an auto-aiming rig is strongest)
  let CHALLENGE = { hp: 1.25, ramp: 1.0, dmg: 1.6 };
  // enemies get clearly faster every wave
  const SPD_MUL = [1].concat(Array.from({ length: WAVES }, (_, k) => +(0.63 + k * 0.05).toFixed(3)));
  const ROSTER = rosterFrom(['geode_brute', 'acid_pod', 'bore_charger', 'vortex_wisp'], ['mortar_crab', 'shield_drone', 'swarm_brooder'], ['laser_sentinel', 'shield_golem', 'quantum_stalker']);

  // ---- Canvas & view --------------------------------------------------------------------
  const cv = $('game');
  let ctx = cv.getContext('2d');
  const cvCtx = ctx; // the real screen (the 3D page test swaps ctx to off-screen canvases while it draws)
  let W = 800;
  let H = 600;
  let dpr = 1;
  let S = 1;
  let S0 = 1; // the classic zoom; S is S0 pulled back by the View setting
  let spawnR = 600;
  let viewR = 600; // how far from the rig the screen corners reach, in world units
  // View setting: pull the camera back to see more of the dig site. Enemies still spawn at the classic
  // distance (so wave pacing is unchanged) and walk in out of a fog ring at the arena edge.
  const VIEWS = { normal: { z: 1, name: 'Close' }, wide: { z: 0.8, name: 'Wide' }, widest: { z: 0.64, name: 'Widest' } };
  const viewMode = 'normal'; // one zoom level: the old "Close" view, so rhythm targets are big enough to tap
  function resize() {
    // phones: use the area actually visible (the browser toolbar can hide part of 100vh)
    const vv = window.visualViewport;
    W = Math.round(vv ? vv.width : window.innerWidth);
    H = Math.round(vv ? vv.height : window.innerHeight);
    cv.style.width = `${W}px`;
    cv.style.height = `${H}px`;
    // phones: 1.5× pixels is sharp enough and ~45% less to paint than 2× (runs cooler)
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
    cv.width = Math.floor(W * dpr);
    cv.height = Math.floor(H * dpr);
    S0 = clamp(Math.min(W / 820, H / 760), 0.4, 1.6);
    S = S0 * VIEWS[viewMode].z;
    spawnR = Math.hypot(W, H) / 2 / S0 + 50;
    viewR = Math.hypot(W, H) / 2 / S + 60;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize();
  let G = null;
  // in the reward screen the rig sits a little higher so the cards don't cover it
  let rewardTop = 0;
  let rewardLeft = 0;
  let rewardCoach = 0; // top of a tip line sitting right on the card (the tutorial's "Pick where the break goes"), else 0
  function viewTarget() {
    if (!G || G.state === 'title') return W >= 900 ? { x: W * 0.7, y: H / 2 } : { x: W / 2, y: H * 0.6 };
    const up = G && (G.state === 'reward') ? Math.min(140, H * 0.16) : 0;
    if (up && rewardTop > 0 && rewardTop < H / 2 + 150) {
      // a wide screen with a tall card (the stall) has no room above it: the tree sits in the open paper beside it
      const need = (HULL_R + 70) * VS() * 2; // the tree, its ring of things and a caption
      if (rewardTop - hudBottom(60) < need && rewardLeft > need) return { x: rewardLeft / 2, y: H / 2 };
      if (rewardCoach > 0) return { x: W / 2, y: Math.max(H * 0.12, (60 + rewardCoach) / 2) }; // above a tip line that sits on the cards
      return { x: W / 2, y: Math.max(H * 0.2, (hudBottom(60) + rewardTop) / 2 + 6) }; // between a tip line at the top and the cards
    }
    return { x: W / 2, y: (H > W * 1.3 && !up ? H * 0.56 : H / 2) - up };
  }
  // the view glides (updateCam eases vc towards viewTarget), so the tree slides up for the stall and back down for the wave
  let vc = null;
  const viewCenter = () => (vc && performance.now() - camT < 250 ? vc : viewTarget()); // no frames lately (hidden tab, bot runs): no glide
  // in-world text keeps a readable size when the view is zoomed out (phones)
  // camZ: phones (portrait) get a closer camera, so the tree and the people are bigger (the user asked, build #6).
  // It eases back out, never past the old view, to keep the nearest person and everyone wearing a gold target on
  // screen, so a tap target never sits off the edge. Out quickly, back in slowly after a second's calm.
  let camZ = 1;
  let camT = 0;
  let vcW = 0, vcH = 0;
  let zoomHold = 0;
  const VS = () => S * camZ;
  const zoomIn = () => (W < 1100 && H > W * 1.2 ? 1.4 : 1); // portrait phones and upright tablets (iPad)
  function camWant() {
    const zi = zoomIn();
    if (zi === 1 || !G || G.state === 'title') return 1;
    if (G.state !== 'playing' || !G.enemies) return zi;
    const c = viewTarget();
    const fit = (x, y, m) => { // the most zoom that still shows (x, y) with m px to spare
      let z = zi;
      if (x) z = Math.min(z, (W / 2 - m) / (Math.abs(x) * S));
      if (y < 0) z = Math.min(z, (c.y - m) / (-y * S)); else if (y > 0) z = Math.min(z, (H - c.y - m) / (y * S));
      return z;
    };
    let z = zi; let near = null; let nd = Infinity;
    G.enemies.forEach((e) => { if (e.hp <= 0 || e.under || e.d.egg) return; const d = Math.hypot(e.x, e.y); if (d < nd) { nd = d; near = e; } });
    if (near && fit(near.x, near.y, 20) >= 1) z = Math.min(z, fit(near.x, near.y, 60)); // (only someone the old view would show)
    (G.weak || []).forEach((w) => { if (w.e && w.e.hp > 0) z = Math.min(z, fit(w.e.x, w.e.y, 50)); });
    return clamp(z, 1, zi);
  }
  function stepZoom(dt) { // in game time, so bot runs see the same camera a player does
    const want = camWant();
    if (want < camZ - 0.005) { camZ += (want - camZ) * Math.min(1, dt * 4); zoomHold = 1; }
    else { zoomHold = Math.max(0, zoomHold - dt); if (zoomHold <= 0) camZ += (want - camZ) * Math.min(1, dt * 1.2); }
    if (Math.abs(want - camZ) < 0.002) camZ = want;
  }
  function updateCam() {
    const now = performance.now();
    const dt = Math.min(0.05, camT ? (now - camT) / 1000 : 0);
    const stale = !camT || now - camT > 250;
    camT = now;
    if (!G || G.state === 'title') camZ = 1; // (the zoom itself steps with the game, in stepZoom)
    const tg = viewTarget();
    if (!vc || stale || !G || G.state === 'title' || vcW !== W || vcH !== H) { vc = tg; vcW = W; vcH = H; return; }
    const k = 1 - Math.exp(-dt * 7);
    vc = { x: vc.x + (tg.x - vc.x) * k, y: vc.y + (tg.y - vc.y) * k };
    if (Math.abs(tg.x - vc.x) + Math.abs(tg.y - vc.y) < 0.3) vc = tg;
  }
  const wtx = () => Math.max(1, 0.95 / VS());
  const toScreen = (x, y) => { const c = viewCenter(); return { x: c.x + x * VS(), y: c.y + y * VS() }; };
  // Tree's Company: "3D page" test (rig/diorama.js, three.js; only loaded when switched on in settings).
  // The world is still drawn in 2D, into off-screen canvases that the 3D scene lays on a desk and stands up.
  let dioW = null, dioT = null, dioR = null; // the page, the rhythm layer on top of it, the raised canopy
  // the 3D page used to raise the tree's canopy on a trunk; the user didn't like the 3D tree (build #6), so it lies flat
  // on the page like everything else. The people still stand up. Set TREE_UP back to true for the raised tree.
  const TREE_UP = false;
  const DIO_LIFT = () => !TREE_UP ? 0 : 105 * Math.tan((window.DIO && (innerHeight > innerWidth * 1.3 ? window.DIO.tiltTall : window.DIO.tilt)) || 0.6);
  let dioDeskCol = null;
  const dioLive = () => !!(window.SITIN_3D && window.DIO && window.DIO.ready && G && G.state !== 'title');
  // a phone that struggles with the 3D page first gets a lighter one (fewer pixels, a smaller shadow map) before
  // it falls back to flat (watchDio). dioLite is for this visit only.
  let dioLite = /[?&]lite=1/.test(location.search); // ?lite=1 starts with the lighter page (for testing)
  function dioCanvas(c) {
    if (!c) c = document.createElement('canvas');
    const w = Math.floor(W * dpr), h = Math.floor(H * dpr); // (render() lowers dpr while the 3D page draws, when lite)
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return c;
  }
  function dioEv(ev, pageOnly) { // a tap on the tilted page, turned back into the flat-screen spot the tap code expects
    const p = window.DIO.unproject(ev.clientX, ev.clientY, pageOnly); // pageOnly: the page under the raised canopy
    return { clientX: p.x, clientY: p.y, rawX: ev.clientX, rawY: ev.clientY, pointerId: ev.pointerId, pointerType: ev.pointerType, button: ev.button, timeStamp: ev.timeStamp, preventDefault: () => ev.preventDefault() };
  }
  // where the raised canopy shows, as a spot on the flat page (world offset from the tree + scale), so page-layer
  // drawings like the tree's gold ring sit exactly over it. Uses last frame's camera (one frame late is invisible).
  function canopyOnPage(c) {
    const D = window.DIO; const v = VS(); const R = HULL_R * v;
    try {
      const g = D.canopy && D.canopy();
      if (!g || !g.on) throw 0;
      const fx = g.cx + W / 2, fy = H / 2 - g.cy; // the canopy plane is level with the page, raised to g.cz
      const a = D.project(fx, fy, g.cz), b = D.project(fx + R, fy, g.cz);
      const pa = D.unproject(a.x, a.y, true), pb = D.unproject(b.x, b.y, true);
      if (!pa || !pb) throw 0;
      const s = Math.hypot(pb.x - pa.x, pb.y - pa.y) / R;
      if (!(s > 0.3 && s < 3)) throw 0;
      return { x: (pa.x - c.x) / v, y: (pa.y - c.y) / v, s };
    } catch (e) { return { x: 0, y: -DIO_LIFT(), s: 1 }; }
  }
  function drawRigDio() { // the tree goes on its own canvas, which floats over the page on a trunk (the lamp casts its shadow)
    const R = 215, k = S * zoomIn() * dpr, px = Math.ceil(R * 2 * k); // sized for the closest zoom, so it isn't re-made as the camera eases
    if (!dioR) dioR = document.createElement('canvas');
    if (dioR.width !== px) { dioR.width = px; dioR.height = px; }
    const g = dioR.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
    g.setTransform(k, 0, 0, k, px / 2, px / 2);
    const keep = ctx; ctx = g;
    try { drawTree(); } finally { ctx = keep; } // the tree's gold ring goes on the rhythm layer instead (no lamp shadow; see render)
  }


  // ---- State --------------------------------------------------------------------------------
  function newPart(type, lvl = 1) {
    return { type, lvl, cd: rand(0, PARTS[type].cd), anim: 0, fireT: 0, flash: 0, charge: 0, aim: null, aimA: null, aimT: 0, dispA: null, spin: 0, evoT: 0 };
  }
  // The first run teaches by doing (G.tut). It shows to anyone without sitin_tut2_done whose save has never played
  // (anyone with runs or knock-outs already knows the game). "Replay tutorial" on the title screen forces it once.
  let tutReplay = false;
  function wantTutorial(sv) {
    if (tutReplay) return true;
    try { if (localStorage.getItem('sitin_tut2_done') === '1') return false; } catch (e) { return false; }
    return !((sv.rec && sv.rec.runs > 0) || sv.kills > 0);
  }
  function newField(type, x, y, lvl = 1) {
    const p = newPart(type, lvl);
    p.x = x; p.y = y;
    p.maxHp = (PARTS[type].hp || 0) * (lvl >= 3 ? 2 : 1 + (lvl - 1) * 0.4);
    p.hp = p.maxHp;
    p.dispA = Math.atan2(-y, -x);
    return p;
  }
  function newGame(opt) {
    const slots = SLOT_ANGS.map((ang, i) => ({ ang, r: SLOT_RS[i], part: null, open: START_OPEN.includes(i), unlockAnim: 0 }));
    const sv = loadSave();
    const rigId = sv.choice;
    const siteId = sv.site;
    const def = RIGS[rigId];
    START_OPEN.forEach((i, k) => { const s = def.start[k]; if (!s) return; const [t, l] = Array.isArray(s) ? s : [s, 1]; slots[i].part = newPart(t, l); });
    if (def.randomStart) { // the Christmas Tree comes pre-decorated
      const pool = Object.keys(PARTS).filter((t) => !PARTS[t].field);
      START_OPEN.slice(0, def.randomStart).forEach((i) => { slots[i].part = newPart(pool.splice(Math.floor(Math.random() * pool.length), 1)[0], 1); });
    }
    applySite(siteId);
    const hz = hazardMods(sv.hazard);
    const mods = baseMods();
    // Tree's Company: no permanent power from repeat runs. Every run starts equal: no Workshop levels,
    // no starting kits and no mastery perks (mastery still counts up as a badge).
    const hull = Math.round(def.hp * mods.hull);
    G = {
      seenBefore: new Set(sv.seen || []),
      ghost: (sv.pace || {})[`v15:${siteId}:${hz.level}`] || null,
      state: 'playing', wave: 0, t: 0,
      rig: { angle: 0, vel: 0, hp: hull, maxHp: hull, hurtT: 0 },
      hz, rerolls: 0, mods, rng: Math.random,
      contract: null, contractOffer: null, bonusPick: 0, pulseCd: 0,
      paceKey: `v15:${siteId}:${hz.level}`, pace: [],
      perks: [], modsHave: [], endless: false, combo: 0, comboT: 0, bestCombo: 0, comboPop: 0, hitStop: 0, paid: { cleared: 0, kills: 0 },
      score: 0, scoreMul: 1 + hz.level * 0.25, bossKills: 0, manualT: -9,
      rigId, rigDef: def, newUnlocks: [], siteId, site: SITES[siteId],
      slots, enemies: [], shots: [], eshots: [], shells: [], beams: [], zaps: [], marks: [], fx: [], texts: [], rings: [], decals: [], ore: [], sweeps: [], rockets: [], reads: 0, readStreak: 0, field: [], ventT: 5, ventI: 0, fieldPlaced: 0,
      plan: null, waveT: 0, waveLen: 1, shake: 0, uid: 1, kills: 0, dmgTaken: 0, bossBar: null,
      acorns: 35, slowT: 0, evolved: 0,
      dirSeed: Math.floor(Math.random() * 1e9),
      offer: null, placing: null, tut: !(opt && opt.noTut) && wantTutorial(sv) ? { step: 0, wait: 0 } : null
    };
    tutReplay = false;
    // the first (guided) run stays as it is
    G.slots.forEach((q) => { if (q.part && q.part.type === 'shield') shieldHull(); });
    if (!G.tut) rollRunDraw(sv);
    if (!G.tut) G.roster = rollRoster(G.rng);
    G.bosses = rollBosses(G.site, G.rng || Math.random);
  }

  // ---- Slots ----------------------------------------------------------------------------------
  function slotWorld(i) {
    const a = G.rig.angle + G.slots[i].ang;
    const r = G.slots[i].r || SLOT_R;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, a, r };
  }
  const rigTypes = () => new Set(G.slots.filter((s) => s.part).map((s) => s.part.type));
  function refreshMix(announce) {
    const n = rigTypes().size + (isRig('prospector') ? 1 : 0);
    const before = G.mix;
    G.mix = null;
    MIX.forEach((m) => { if (n >= m.n) G.mix = m; });
    if (announce && G.mix && G.mix !== before) {
      /* (no words: the variety bonus shows in the corner badge) */
      SFX('crit');
    }
  }
  function stats(p) {
    const d = PARTS[p.type];
    let s = { dmg: d.dmg * LVL_DMG[p.lvl], cd: d.cd * LVL_CD[p.lvl], range: d.range * (1 + (p.lvl - 1) * 0.08), arc: d.arc };
    if (p.lvl >= 3) s = { ...s, ...EVO[p.type].st };
    if (p._bd) s.dmg *= p._bd;
    if (G && G.mods) { s.dmg *= G.mods.dmg; s.range *= G.mods.range; }
    if (G && G.mix) s.dmg *= G.mix.dmg;
    if (G && G.hot === p.type) s.dmg *= HOT_DMG;
    const sp = specOf(p.type);
    if (sp) { if (sp.dmg) s.dmg *= 1 + sp.dmg; if (sp.range) s.range *= 1 + sp.range; }
    if (G && G.idDmg) s.dmg *= G.idDmg;
    if (G && G.fever > 0 && hasMod('hotstreak')) s.dmg *= 1.2;
    if (G && G.lockT > 0) s.dmg *= 1.3;
    if (p.lvl >= 3 && hasPerk('proto')) s.dmg *= 1.3;
    return s;
  }
  // rig identity multipliers, worked out once per frame (traits and rig-only perks)
  function rigFrame() {
    const parts = G.slots.filter((s) => s.part).map((s) => s.part);
    let m = 1 + 0.06 * (G.repN || 0);
    if (hasPerk('jack')) m *= 1 + 0.06 * new Set(parts.map((q) => q.type)).size;
    if (hasPerk('fortress')) m *= 1 + 0.1 * parts.filter((q) => q.type === 'shield' || q.type === 'repair').length;
    if (hasPerk('gilded')) m *= 1 + 0.12 * parts.filter((q) => q.lvl >= 3).length;
    G.idDmg = m;
    let r = 1;
    if (isRig('overclocker')) r *= 1.2;
    if (isRig('daredevil') && G.comboT > 0) r *= 1 + Math.min(0.4, G.combo * 0.01);
    if (G.surgeT > 0) r *= 1.4;
    G.idRate = r;
  }
  // Bastion: every Shield on the rig adds hull
  function shieldHull(n = 1) {
    if (!specVal('shield', 'reflect')) return;
    G.rig.maxHp += 40 * n;
    G.rig.hp += 40 * n;
  }
  // is a local hull angle covered by a shield?
  function shieldAt(la) {
    let best = null;
    G.slots.forEach((s) => { if (s.part && s.part.type === 'shield' && Math.abs(angDiff(la, s.ang)) <= Math.PI / 4) best = s.part; });
    return best;
  }

  // ---- Waves ------------------------------------------------------------------------------------
  function planWave(w) {
    const rosterFor = (k) => {
      if (k < 1) return [];
      const r = ((G && G.roster) || ROSTER)[Math.min(k, WAVES)].slice();
      const nat = G && G.site && G.site.native;
      if (nat && k >= 2) r.push(nat);
      return r;
    };
    const roster = rosterFor(w);
    const prev = w > WAVES ? roster : rosterFor(w - 1);
    const fresh = roster.filter((t) => !prev.includes(t));
    const pushes = [];
    const st = stageOf(w);
    // longer waves (user: "rounds are too short"): more packs, a bit further apart, each a little smaller
    const n = 5 + Math.round(st * 1.2) + ((G && G.site && G.site.extraPack) || 0) + ((G && G.mods && G.mods.packs) || 0) + ((G && G.hz && G.hz.packs) || 0);
    const gap = Math.max(2.8, 5 - st * 0.35);
    const pool = w <= 2 ? DIRS.filter((d, i) => i % 2 === 0) : DIRS;
    // directions are shuffled per run.
    // The pick screen previews the next wave's order, so you can still plan, just not memorize.
    const script = seeded(((G && G.dirSeed) || 4242) + ((G && G.site && G.site.seed) || 0) + w * 7919);
    const spick = (arr) => arr[Math.floor(script() * arr.length)];
    let lastDir = null;
    for (let k = 0; k < n; k++) {
      let dir = spick(pool);
      if (dir === lastDir) dir = spick(pool.filter((d) => d !== lastDir));
      lastDir = dir;
      const R = (G && G.rng) || Math.random;
      const count = 1 + Math.ceil(st * 0.75) + Math.floor(R() * 2);
      const types = [];
      for (let c = 0; c < count; c++) {
        if (fresh.length && c === 0 && k % 2 === 0) types.push(fresh[(k / 2) % fresh.length]);
        else types.push(R() < 0.45 ? roster[0] : roster[Math.floor(R() * roster.length)]);
      }
      pushes.push({ t: 2 + k * gap, dir, types, announced: false, spawned: 0, done: false });
    }
    let boss = null;
    const sb = (G && G.bosses) || (G && G.site && G.site.bosses) || ['boss_excavator', 'boss_pyroclast'];
    if (w <= WAVES && w % 3 === 0) boss = sb.length >= 5 ? sb[w / 3 - 1] : (w === WAVES ? 'boss_colossus' : w <= 6 ? sb[0] : sb[1]);
    if (w > WAVES && w % 3 === 0) boss = ALL_BOSSES[(w / 3) % ALL_BOSSES.length];
    if (boss) pushes.splice(2, 0, { t: pushes[Math.min(2, pushes.length - 1)].t + gap / 2, dir: spick(DIRS), types: [boss], boss: true, announced: false, spawned: 0, done: false });
    pushes.sort((a, b) => a.t - b.t);
    return { w, pushes, fresh, boss, len: pushes[pushes.length - 1].t + 4, dirs: [...new Set(pushes.map((p) => p.dir.name))] };
  }
  // warnings get a little shorter each wave (directions can't be memorized any more, so they stay readable)
  const warnLead = () => Math.max(1.1, 2.4 - ST() * 0.18 - G.hz.warn) + (hasPerk('longsight') ? 0.6 : 0);
  // PERFECTS: every PERFECT tap (gold target, tree beat, 1-2-3-4) counts. Navigator and some perks build on them.
  // a good tap's drum hit lands ON the beat it was aimed at (an early tap waits for it; a late one plays at once), with
  // a small instant tick under the finger. The camera thumps when the drum lands (G.lands, run in updateSkill).
  function tapLand(at, x, y, perfect) {
    if (at == null || GROOVE) at = RT(); // GROOVE: the drum plays the moment you tap (waiting for the beat felt laggy)
    (G.lands = G.lands || []).push({ at: Math.max(at, RT()), x, y, perfect });
    try { return window.RigMusic.hit(at, perfect, G.fstreak || 0); } catch (e) { return false; }
  }
  function updateLands() {
    if (!G.lands || !G.lands.length) return;
    const rn = RT();
    G.lands = G.lands.filter((l) => {
      if (rn < l.at) return true;
      G.zoomPunch = Math.max(G.zoomPunch || 0, l.perfect ? 0.03 : 0.018);
      G.shake = Math.max(G.shake || 0, l.perfect ? 3.5 : 2);
      G.rings.push({ x: l.x, y: l.y, r: 12, maxR: l.perfect ? 64 : 44, life: 0.28, max: 0.28, col: GFX.ink });
      G.lastBeatHit = G.t;
      return false;
    });
  }
  function perfectTap(x, y) {
    if (G) { G.lastPerfect = G.t; G.zoomPunch = Math.max(G.zoomPunch || 0, 0.018 + Math.min(4, G.fstreak || 0) * 0.004); } // bigger as the streak grows
    if (G && G.rigDef && G.rigDef === RIGS.apple && G.state === 'playing') { // Windfall: an apple drops on the nearest person
      let best = null; let bd = 1e9;
      G.enemies.forEach((e) => { if (e.hp <= 0 || e.d.crate || e.d.egg || e.under) return; const dd = Math.hypot(e.x, e.y); if (dd < bd) { bd = dd; best = e; } });
      if (best) {
        hitEnemy(best, 26 + G.wave * 5);
        G.rings.push({ x: best.x, y: best.y, r: 6, maxR: 40, life: 0.3, max: 0.3, col: '#D9483B' });
        G.fx.push({ x: best.x, y: best.y - 40, vx: 0, vy: 260, life: 0.18, max: 0.18, kind: 'spark', col: '#D9483B' });
        addText(best.x, best.y - 30, 'BONK', '#D9483B', 14);
      }
    }
    if (x !== undefined) { // a gold starburst: PERFECT should look different from a plain hit
      G.fx.push({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, kind: 'star', size: 58 });
      G.rings.push({ x, y, r: 10, maxR: 96, life: 0.36, max: 0.36, col: P.gold });
      if (!calmFx) for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU + rand(-0.15, 0.15); const v = rand(300, 460); G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.26, max: 0.26, col: k % 2 ? '#FFFFFF' : P.gold, kind: 'spark' }); }
    }
    if (x !== undefined && hasMod('nova')) G.enemies.forEach((o) => { if (o.hp > 0 && !o.under && Math.hypot(o.x - x, o.y - y) < 110) hitEnemy(o, rhythmDmg(0.6)); });
    if (hasMod('medic') && G.rig.hp < G.rig.maxHp) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 3); }
    G.reads = (G.reads || 0) + 1;
    G.perfects = (G.perfects || 0) + 1;
    resoBlast(1); // (its chime now plays with the drum hit, on the beat: tapLand)
    if (hasPerk('lockon')) G.lockT = 4;
    const bonus = Math.round(((G.rigDef.readMul || 1) - 1) * 2 + (hasPerk('oracle') ? 2 : 0));
    if (bonus) skillOre(bonus);
    if (hasPerk('oracle')) addScore(100);
    if (G.reads >= 25) unlock('rig', 'navigator');
    // FEVER: a run of PERFECTs in a row (any miss resets it)
    if (!(G.fever > 0) && !G.tut) {
      G.fstreak = (G.fstreak || 0) + 1;
      if (G.fstreak >= SK.feverNeed()) startFever();
    }
  }
  function feverMiss() { G.wMiss = (G.wMiss || 0) + 1; if (!(G.fever > 0)) G.fstreak = 0; if (GROOVE) G.drive = Math.max(0, (G.drive || 0) - 0.08); }
  // RHYTHM GRADE: every judged tap this wave counts (PERFECT = 1, good = 0.5, miss = 0); shown when the wave clears
  function rhGrade(perfect) { if (perfect) G.wP = (G.wP || 0) + 1; else G.wG = (G.wG || 0) + 1; }
  // AUTO SYNC: quietly learns the player's timing. Every beat-judged hit gives a signed offset (+ = late);
  // when the recent median leans one way, half of it moves into the sync offset, so phones with audio delay
  // (or Bluetooth) drift onto PERFECT without a sync check. Small and slow so one sloppy run can't wreck it.
  const syncLog = [];
  function learnTiming(off) {
    if (!(Math.abs(off) <= RH.ok())) return;
    try { if (!window.RigMusic.playing()) return; } catch (e) { return; }
    syncLog.push(off);
    if (syncLog.length < 12) return;
    const m = syncLog.slice().sort((a, b) => a - b)[6];
    syncLog.length = 0;
    if (Math.abs(m) < 0.025) return;
    syncOffset = clamp(syncOffset + clamp(m * 0.5, -0.06, 0.06), -0.25, 0.4);
    try { localStorage.setItem('sitin_sync', String(Math.round(syncOffset * 1000))); } catch (e) { /* fine */ }
    try { syncLabel(); } catch (e) { /* menu not built yet */ }
  }
  function waveGrade() {
    const n = (G.wP || 0) + (G.wG || 0) + (G.wMiss || 0);
    if (n < 3) return null;
    const acc = ((G.wP || 0) + 0.5 * (G.wG || 0)) / n;
    return acc >= 0.9 ? 'S' : acc >= 0.75 ? 'A' : acc >= 0.55 ? 'B' : 'C';
  }
  const gradeHtml = () => { const g = waveGrade(); return g ? ` <span class="grade g-${g}" title="${G.wP || 0} PERFECT · ${G.wMiss || 0} missed">${g}</span><span class="grade-sub">${G.gradeBonus ? '+1 reroll' : `${G.wP || 0} PERFECT`}</span>` : ''; };
  function startFever() {
    G.fever = G.feverMax = SK.feverLen + (hasMod('longfever') ? 3 : 0) + (isRig('conductor') ? 3 : 0);
    G.fevers = (G.fevers || 0) + 1;
    if (G.fevers >= 3) unlock('rig', 'conductor');
    G.fstreak = 0;
    G.fevers = (G.fevers || 0) + 1;
    banner('FEVER!', 'good');
    for (let k = 0; k < 3; k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 260 + k * 60, life: 0.4 + k * 0.12, max: 0.4 + k * 0.12, col: P.gold });
    G.zoomPunch = Math.max(G.zoomPunch || 0, 0.04);
    SFX('ultReady');
    try { window.RigMusic.setFever(true); } catch (e) { /* fine */ }
    teachOnce('sitin_fever_taught', '<b>FEVER!</b> Faster guns, double ore.');
  }
  // streak pips bottom-left (above the acorn purse); in Fever they drain and the screen edges glow gold
  function drawFever() {
    if (G.state !== 'playing' || G.tut || !G.weak) return;
    const o = odPos();
    const need = SK.feverNeed();
    const on = G.fever > 0;
    const fill = on ? Math.ceil((G.fever / (G.feverMax || SK.feverLen)) * need) : (G.fstreak || 0);
    ctx.save();
    if (on && !calmFx) {
      const a = 0.18 + beatPulse() * 0.22;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
      vg.addColorStop(0, 'rgba(255,214,107,0)'); vg.addColorStop(1, `rgba(255,190,60,${a})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    const gap = Math.min(15, (o.r * 2 + 10) / need);
    const x0 = o.x - (gap * (need - 1)) / 2;
    const y = o.y - o.r - 16;
    for (let k = 0; k < need; k++) {
      const got = k < fill;
      const x = x0 + k * gap;
      const sz = got ? 5.5 + (on ? beatPulse() * 1.5 : 0) : 4;
      ctx.beginPath(); ctx.moveTo(x, y - sz); ctx.lineTo(x + sz, y); ctx.lineTo(x, y + sz); ctx.lineTo(x - sz, y); ctx.closePath();
      ctx.fillStyle = got ? (on ? '#FFF1B8' : P.gold) : 'rgba(0,0,0,0.35)';
      ctx.strokeStyle = got ? GFX.ink : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
      ctx.fill(); ctx.stroke();
    }
    if (on) {
      ctx.font = "700 15px 'Big Shoulders Stencil Display', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4; ctx.strokeStyle = GFX.ink; ctx.strokeText('FEVER', o.x, y - 9); ctx.fillStyle = P.gold; ctx.fillText('FEVER', o.x, y - 9);
    }
    ctx.restore();
  }
  const incoming = (p) => p.announced && G.waveT < p.t + p.types.length * 0.22 + 4;
  // Wave events: about a third of normal waves (from wave 2) get a twist, so no two runs feel the same
  const WAVE_EVENTS = {
    gold: { name: 'GOLD VEIN', ico: '✦' },     // every kill drops double ore
    swarm: { name: 'SWARM', ico: '⁂' },        // extra Scrap Mites in every pack
    giants: { name: 'GIANTS', ico: '⬣' },      // half as many enemies, twice the size and health, double ore
    rush: { name: 'RHYTHM RUSH', ico: '♫' }    // rhythm specials come twice as often
  };
  function rollEvent() {
    G.event = null;
    if (G.tut || G.plan.boss || G.wave < 2) return;
    const R = G.rng || Math.random;
    const season = G.twist && G.twist.fx.ev;
    if (R() >= (hasMod('map') ? 0.66 : 0.33) + (season ? 0.27 : 0) && !G.forceEv) return;
    const keys = Object.keys(WAVE_EVENTS).filter((k) => k !== G.lastEvent);
    const pick = season && R() < 0.75 ? season : keys[Math.floor(R() * keys.length)];
    G.event = G.lastEvent = G.forceEv || pick;
    if (G.event === 'swarm') G.plan.pushes.forEach((p) => { p.types = p.types.concat(['scrap_mite', 'scrap_mite', 'scrap_mite']); });
    if (G.event === 'giants') G.plan.pushes.forEach((p) => { if (p.types.length > 1) p.types = p.types.filter((t, i) => i % 2 === 0); });
    if (G.event === 'rush') G.rhT = 3;
  }
  function startWave() {
    if (G.wave === 0 && G.rigDef.field && !G.field.length) G.rigDef.field.forEach(([t, a, r]) => G.field.push(newField(t, Math.cos(a) * r, Math.sin(a) * r)));
    G.wave++;
    refreshMix(false);
    if (G.wave === 1 && G.twist) { const g0 = G; setTimeout(() => { if (G === g0 && G.state === 'playing') { G.tipWave = G.wave; coach(runDrawHtml(), 5); } }, 1900); } // after the wave stamp
    G.plan = G.plan && G.plan.w === G.wave ? G.plan : planWave(G.wave);
    G.waveT = 0;
    G.waveLen = G.plan.len;
    G.waveDmgStart = G.dmgTaken;
    G.wP = 0; G.wG = 0; G.wMiss = 0;
    G.contractOffer = null;
    G.stallTold = false;
    if (G.contract) startContract();
    // Tree's Company fork effects for this wave
    G.forkDone = false; G.stallDisc = 1; G.stallExtra = 0;
    if (G.toughAdd) G.mods.elite -= G.toughAdd; if (G.fastAdd) G.mods.spd /= G.fastAdd; // never stack (normally undone at the wave clear)
    G.toughAdd = 0; G.fastAdd = 0; G.oddNow = !!G.oddBeat; G.oddBeat = false;
    if (G.toughNext) { G.toughNext = false; G.toughAdd = 0.3; G.mods.elite += 0.3; setTimeout(() => { if (G && G.state === 'playing') banner('TOUGH CROWD', 'danger'); }, 900); }
    if (G.fastNext) { G.fastNext = false; G.fastAdd = 1.15; G.mods.spd *= 1.15; }
    if (G.slowNext) { G.slowNext = false; G.fastAdd = (G.fastAdd || 1) * 0.9; G.mods.spd *= 0.9; }
    G.goblinAt = G.wave >= 2 && Math.random() < 0.45 ? rand(5, Math.max(6, G.plan.len * 0.6)) : null;
    G.crateAt = G.wave >= 2 && !G.tut && Math.random() < 0.5 ? rand(4, Math.max(5, G.plan.len * 0.7)) : null;
    startDrops();
    startSkill();
    rollEvent();
    if (hasPerk('capacitor')) gainOre(20);
    G.state = 'playing';
    G.slots.forEach((s) => { if (s.part) s.part.cd = rand(0.2, 0.8); });
    G.field.forEach((f) => { if (f.type === 'barricade') f.hp = f.maxHp; });
    showUI();
    const ev = G.event && WAVE_EVENTS[G.event];
    music(G.plan.boss ? 'boss' : 'combat');
    if (G.tut) $('hud-banner').classList.add('hidden');
    else waveStamp(`WAVE ${G.wave}`, G.plan.boss ? 'BOSS' : ev ? `${ev.ico} ${ev.name}` : !G.endless && G.wave === WAVES ? 'LAST ONE' : '', G.plan.boss ? 'danger' : ev ? 'good' : '');
    if (G.tut) startTut();
  }
  // REPULSE: tap the rig (or R) to blast clinging enemies off and stun everything close. 12s cooldown.
  const PULSE_CD = 12;
  const PULSE_R = 230;
  let pulseTaught = false;
  try { pulseTaught = localStorage.getItem('sitin_pulse_taught') === '1'; } catch (e) { /* teach */ }
  function repulse() {
    if (!G || G.state !== 'playing') return false;
    if (G.pulseCd > 0) { SFX('click'); return false; }
    const mk2 = hasPerk('pulse2');
    G.pulseCd = PULSE_CD * (mk2 ? 0.6 : 1) * (G.rigDef.pulseCd || 1);
    G.pulseMax = G.pulseCd;
    if (hasPerk('echo')) G.echoT = 0.6;
    pulseBlast();
    if (G.tut && G.tut.shoo) { G.tut.shoo = false; G.tut.shooed = true; hideCoach(); }
    if (!pulseTaught) { pulseTaught = true; try { localStorage.setItem('sitin_pulse_taught', '1'); } catch (e) { /* fine */ } }
    return true;
  }
  function pulseBlast() {
    const mk2 = hasPerk('pulse2');
    const pr = PULSE_R * (mk2 ? 1.3 : 1);
    let hits = 0;
    // Pulsar: Repulse also sets off every Shockwave Emitter
    if (isRig('pulsar')) G.slots.forEach((s) => { if (s.part && s.part.type === 'quake') s.part.cd = 0; });
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.d.loot || e.d.crate) return;
      const d = Math.hypot(e.x, e.y);
      if (d > pr + e.d.r && !e.latched) return;
      const a = Math.atan2(e.y, e.x);
      const out = e.d.boss ? 30 : e.latched ? 110 : 70;
      e.latched = false;
      e.x = Math.cos(a) * (d + out); e.y = Math.sin(a) * (d + out);
      if (!e.d.boss) { e.state = 'stun'; e.stateT = 0.8; }
      hitEnemy(e, (15 + ST() * 3) * (mk2 ? 2 : 1) * (isRig('pulsar') ? 1.5 : 1));
      hits++;
    });
    if (hits >= 6) unlock('rig', 'pulsar');
    for (let k = 0; k < 3; k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: pr + k * 40, life: 0.35 + k * 0.1, max: 0.35 + k * 0.1, col: P.cool });
    sparks(0, 0, 18, P.cool);
    G.shake = Math.max(G.shake, 7);
    G.zoomPunch = Math.max(G.zoomPunch || 0, 0.035);
    SFX('seismic');
  }
  function startContract() {
    const c = G.contract;
    G.contractSave = { elite: G.mods.elite, spd: G.mods.spd, scoreMul: G.scoreMul };
    if (c === 'swarm') {
      const src = G.plan.pushes.filter((p) => !p.boss);
      const lastT = G.plan.pushes[G.plan.pushes.length - 1].t;
      for (let k = 0; k < 2; k++) {
        const o = src[k % src.length];
        G.plan.pushes.push({ t: lastT + 2.4 * (k + 1), dir: o.dir, types: o.types.slice(), announced: false, spawned: 0, done: false });
      }
      G.plan.len = G.plan.pushes[G.plan.pushes.length - 1].t + 4;
      G.waveLen = G.plan.len;
    }
    if (c === 'bounty') G.mods.elite += 0.3;
    if (c === 'rush') { G.mods.spd *= 1.25; G.scoreMul *= 1.5; }
    setTimeout(() => { if (G && G.contract === c) banner(`CONTRACT: ${CONTRACTS[c].risk}`, 'danger'); }, 1600);
  }
  function endContract(success) {
    const c = G.contract;
    if (!c) return;
    Object.assign(G.mods, { elite: G.contractSave.elite, spd: G.contractSave.spd });
    G.scoreMul = G.contractSave.scoreMul;
    G.contract = null;
    if (!success) return;
    const m = G.rigDef.contracts || 1;
    G.contractsDone = (G.contractsDone || 0) + 1;
    if (loadSave().contractsDone + G.contractsDone >= 5) unlock('rig', 'contractor');
    if (c === 'swarm') G.bonusPick = Math.round(m);
    if (c === 'bounty') { gainOre(Math.round(30 * m)); addScore(500 * m); }
    if (c === 'rush') addScore(300 * m);
    if (c === 'clean') { G.rerolls += Math.round(m); addScore(800 * m); }
    addText(0, overTree(), 'DARE DONE', P.good, 18);
    if (isRig('contractor')) G.repN = (G.repN || 0) + 1;
    if (hasPerk('hazardpay')) { G.bonusPick += 1; G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * 0.15); }
    SFX('buy');
  }
  function spawnEnemy(type, ang) {
    const d = ENEMIES[type];
    const elite = !d.boss && !d.crate && !d.loot && !d.egg && Math.random() < G.hz.elite + G.mods.elite * Math.min(1, (G.wave - 1) / 3) + Math.max(0, G.wave - WAVES) * 0.03;
    const deep = Math.max(0, G.wave - WAVES);
    const hpMul = (d.boss ? G.hz.boss * (BOSS_MUL[G.wave] || 1) * (1 + deep * 0.18) : (1 + (Math.min(ST(), STAGE_MAX) - 1) * 0.13) * Math.pow(1.065, Math.min(G.wave, WAVES) - 1) * G.hz.hp * (G.site.hp || 1) * Math.pow(1.16, deep)) * (elite ? 2 : 1) * G.mods.hp * (d.crate || d.egg ? 1 : CHALLENGE.hp + CHALLENGE.ramp * Math.min(1, (G.wave - 1) / (WAVES - 1)));
    const a = ang + rand(-0.32, 0.32);
    const r = spawnR + rand(0, 90);
    const e = { id: G.uid++, type, d, x: Math.cos(a) * r, y: Math.sin(a) * r, hp: d.hp * hpMul, maxHp: d.hp * hpMul, spd: d.spd * (d.boss ? 1 : spdMul(G.wave)) * G.hz.spd * (G.site.spd || 1) * G.mods.spd, elite,
      latched: false, la: 0, ld: 0, chewT: rand(0, 0.5), grindT: 0.5, atkT: rand(1, 2.5), state: 'move', stateT: 0,
      flash: 0, spawnT: 0, bob: rand(0, TAU), dmgText: null, tdir: Math.random() < 0.5 ? -1 : 1 };
    // elite affixes: from Hazard 3 (and in Endless) elites roll a trait you can read from its icon
    if (elite && (G.hz.level >= 3 || G.endless)) {
      const af = ['swift', 'armored', 'regen', 'splitter'][Math.floor(Math.random() * 4)];
      e.affix = af;
      if (af === 'swift') e.spd *= 1.4;
    }
    if (d.shell) { e.shell = true; e.shellHp = e.maxHp * 1.1; } // the shell also breaks on its own after enough hits
    if (G.tut) e.spd *= 0.8; // the first run is gentle
    if (G.event === 'giants' && !d.boss && !d.crate && !d.loot && !d.egg) { e.giant = true; e.hp *= 2.2; e.maxHp *= 2.2; e.spd *= 0.85; }
    G.enemies.push(e);
    G.seen = G.seen || {};
    // first time EVER meeting this enemy: a short tip from the field guide
    if (!G.seen[type] && G.seenBefore && !G.seenBefore.has(type) && !G.tut && GUIDE[type] && type !== 'scrap_mite' && !d.boss && tipOk()) {
      G.seenBefore.add(type);
      setTimeout(() => { if (G && G.state === 'playing') coach(`<b>New enemy: ${GUIDE[type][0]}</b>. ${GUIDE[type][1]}`, 5); }, 600);
    }
    G.seen[type] = 1;
    if (d.boss) { G.bossBar = e; G.bossIntro = { t: 2.2, max: 2.2, name: d.name, tip: d.tip, ang: Math.atan2(e.y, e.x), type: e.type, e }; G.slowT = Math.max(G.slowT, 0.9); SFX('bossWarn'); G.shake = Math.max(G.shake, 10); }
    return e;
  }

  // ---- Damage ------------------------------------------------------------------------------------
  function hitEnemy(e, dmg, crit = false) {
    if (e.hp <= 0 || e.under) return;
    if (G.tut && G.tut.w && G.tut.w.e === e && G.weak.includes(G.tut.w)) dmg = Math.min(dmg, Math.max(0, e.hp - 1)); // the first run: the lesson's person waits for your tap
    if (e.d.phalanx && e.shA !== undefined && Math.abs(angDiff(Math.atan2(-e.y, -e.x), e.shA)) < 1.0) { dmg *= 0.15; e.blockT = 0.15; }
    if (e.shell) { e.shellHp -= dmg; dmg *= 0.25; e.shellHit = 0.1; if (e.shellHp <= 0) crackShell(e, false); }
    if (e.acidUntil > G.t) dmg *= 1 + (e.acidAmp || 0.25);
    if (isRig('alchemist') && (e.burnT > 0 || e.acidUntil > G.t || e.slowT > 0)) dmg *= 1.25;
    if ((e.giant || e.elite || e.d.boss) && hasMod('slayer')) dmg *= 1.3;
    if (hasPerk('lucky') && Math.random() < 0.12) { dmg *= 2; crit = true; }
    if (hasPerk('closecall') && e.x * e.x + e.y * e.y < 230 * 230) dmg *= 1.3;
    if (hasPerk('killzone') && G.field.some((f) => (f.x - e.x) ** 2 + (f.y - e.y) ** 2 < 150 * 150)) dmg *= 1.3;
    if (!e.d.aura && G.golems) { for (const g of G.golems) if (g.hp > 0 && Math.hypot(g.x - e.x, g.y - e.y) < g.d.aura) { dmg *= 0.6; e.guardT = 0.25; break; } }
    const final = Math.max(1, Math.round(dmg - (e.d.armor || 0) - (e.affix === 'armored' ? 4 : 0)));
    e.hp -= final;
    e.flash = 0.12;
    e.hurtT = 2; // Regen elites stop healing for a moment after each hit
    if (!e.latched && !e.d.boss) { const ka = Math.atan2(e.y, e.x); e.kx = Math.cos(ka) * 4; e.ky = Math.sin(ka) * 4; }
    damageNumber(e, final, crit);
    if (e.hp > 0 && (crit || final >= e.maxHp * 0.15)) inkTick(e, crit);
    if (e.d.boss && !e.enraged && e.hp > 0 && e.hp < e.maxHp * 0.5) enrage(e);
    if (e.hp <= 0) killEnemy(e);
  }
  // SHELLBACK: tap the crystal shell to crack it (it also breaks after enough hits)
  function crackShell(e, tapped) {
    if (!e.shell) return;
    e.shell = false;
    for (let k = 0; k < 14; k++) {
      const a = rand(0, TAU); const v = rand(120, 300);
      G.fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.35, 0.6), max: 0.6, col: k % 3 ? '#8FE3FF' : '#FFFFFF', size: rand(3, 6), kind: 'chip' });
    }
    G.rings.push({ x: e.x, y: e.y, r: e.d.r, maxR: e.d.r * 3.2, life: 0.35, max: 0.35, col: '#8FE3FF' });
    SFX(tapped ? 'crit' : 'hit');
    if (tapped) {
      addText(e.x, e.y - e.d.r - 18, 'CRACK!', '#8FE3FF', 18);
      addScore(40);
      G.hitStop = Math.max(G.hitStop || 0, 0.04);
      hitEnemy(e, e.maxHp * 0.2);
    }
    if (hasMod('geode')) { // the shell bursts outward in a ring of crystal shards
      const R = tapped ? 150 : 110;
      G.rings.push({ x: e.x, y: e.y, r: e.d.r, maxR: R, life: 0.4, max: 0.4, col: '#FFFFFF' });
      G.fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.18, max: 0.18, kind: 'flash', size: R * 0.8 });
      for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; G.fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 0.26, max: 0.28, col: '#BFF2FF', size: 2, kind: 'spark' }); }
      G.enemies.forEach((o) => { if (o !== e && o.hp > 0 && !o.under && Math.hypot(o.x - e.x, o.y - e.y) < R + o.d.r) hitEnemy(o, rhythmDmg(tapped ? 1.4 : 0.8)); });
      G.shake = Math.max(G.shake, 5);
    }
  }
  // Stormcaller: a bolt from the sky onto the toughest enemy in view
  function thunder() {
    const pool = G.enemies.filter((o) => o.hp > 0 && !o.under && Math.hypot(o.x, o.y) < viewR * 0.85);
    if (!pool.length) return;
    const t = pool.reduce((a, b) => (b.hp > a.hp ? b : a));
    const pts = [{ x: t.x + rand(-60, 60), y: t.y - 420 }];
    for (let k = 1; k < 6; k++) pts.push({ x: t.x + rand(-26, 26) * (1 - k / 6), y: t.y - 420 + (420 * k) / 6 });
    pts.push({ x: t.x, y: t.y });
    G.zaps.push({ pts, life: 0.3, max: 0.3, col: '#A8ECFF', jag: true, w: 5 });
    G.fx.push({ x: t.x, y: t.y, vx: 0, vy: 0, life: 0.2, max: 0.2, kind: 'flash', size: 90 });
    G.rings.push({ x: t.x, y: t.y, r: 8, maxR: 90, life: 0.35, max: 0.35, col: '#A8ECFF' });
    sparks(t.x, t.y, 12, '#E6FAFF');
    G.enemies.forEach((o) => { if (o.hp > 0 && !o.under && Math.hypot(o.x - t.x, o.y - t.y) < 70 + o.d.r) hitEnemy(o, rhythmDmg(o === t ? 2.2 : 0.8)); });
    G.shake = Math.max(G.shake, 4);
    SFX('zap');
  }
  // Fuse Tick blast: hits everything nearby (other ticks go off too, so packs chain)
  function tickBlast(e, R, k) {
    G.fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.2, max: 0.2, kind: 'flash', size: R * 1.1 });
    G.rings.push({ x: e.x, y: e.y, r: 8, maxR: R, life: 0.35, max: 0.35, col: '#FF9A4A' });
    for (let q = 0; q < 6; q++) fire(e.x + rand(-R, R) * 0.3, e.y + rand(-R, R) * 0.3, rand(R * 0.18, R * 0.3));
    burst(e.x, e.y, 10, GFX.metalL || P.line, 220);
    smoke(e.x, e.y, 4);
    decal(e.x, e.y, R * 0.6, 'scorch');
    SFX('barrel');
    if (k > 0) G.enemies.forEach((o) => { if (o !== e && o.hp > 0 && !o.under && Math.hypot(o.x - e.x, o.y - e.y) < R + o.d.r) hitEnemy(o, rhythmDmg(k) * (o.d.boss ? 0.5 : 1)); });
  }
  function shellAtScreen(sx, sy) {
    let best = null; let bd = Infinity;
    G.enemies.forEach((e) => {
      if (!e.shell || e.hp <= 0 || e.spawnT < 0.4) return;
      const p = toScreen(e.x, e.y); const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(46, e.d.r * VS() + 24) && d < bd) { bd = d; best = e; }
    });
    return best;
  }
  function addScore(n) { G.score += Math.round(n * G.scoreMul); }
  // COMBO: kills less than 1.6s apart chain up. The chain multiplies kill score (up to ×2) and pays ore at milestones.
  function bumpCombo() {
    G.combo = G.comboT > 0 ? G.combo + 1 : 1;
    G.comboT = G.rigDef.comboWin || 1.6;
    if (G.combo >= 50) unlock('rig', 'daredevil');
    if (G.combo >= 25) unlock('bp', 'flame');
    G.comboPop = 1;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    if (hasPerk('bloodrush') && G.combo % 10 === 0 && G.rig.hp < G.rig.maxHp) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 8); }
    if (G.combo % 25 === 0) {
      const ore = Math.min(15, G.combo / 5);
      gainOre(ore);
      addScore(G.combo * 4);

      SFX('crit');
    }
  }
  // boss phase 2: at half health it gets faster, attacks more often and calls escorts
  function enrage(e) {
    e.enraged = true;
    e.spd *= 1.3;
    G.shake = Math.max(G.shake, 10);
    G.zoomPunch = Math.max(G.zoomPunch || 0, 0.04);
    G.rings.push({ x: e.x, y: e.y, r: e.d.r, maxR: e.d.r * 4, life: 0.5, max: 0.5, col: P.danger });
    banner(`${e.d.name} ENRAGED`, 'danger');
    SFX('bossWarn');
    const ang = Math.atan2(e.y, e.x);
    const esc = (G.roster || ROSTER)[Math.min(G.wave, WAVES)];
    for (let k = 0; k < 3 + Math.floor(ST() / 3); k++) spawnEnemy(esc[Math.floor(Math.random() * esc.length)], ang + rand(-0.5, 0.5));
  }
  // Tree's Company: now and then a person says one quiet word as they fall over (one bubble at a time)
  function koQuip(e) {
    const Q = THEME.quips;
    if (!Q || G.state !== 'playing' || e.d.loot || G.t - (G.quipT || -9) < 3.2 || Math.random() > 0.22) return null;
    if (G.flops.some((f) => f.say && f.t < 1.4) || !onScreen(e, 50)) return null; // nobody talks off the edge of the page
    G.quipT = G.t;
    const own = Q.koType && Q.koType[e.type];
    const pool = own && Math.random() < 0.5 ? own : Q.ko;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function killEnemy(e) {
    if (!e.d.boss && !e.d.crate && !e.d.egg && G.flops) G.flops.push({ type: e.type, x: e.x + (e.kx || 0), y: e.y + (e.ky || 0), id: e.id, d: e.d, giant: e.giant, t: 0, face: e.x > 0 ? -1 : 1, spin: Math.random() < 0.5 ? 1 : -1, say: koQuip(e), ka: Math.atan2(e.y, e.x) });
    if (e.elite && hasMod('bounty') && G.drops && G.state === 'playing') { try { spawnDrop(pickDrop()); } catch (err) { /* fine */ } }
    G.kills++;
    bumpCombo();
    if (e.d.boss) G.hitStop = 0.22; else if (e.elite) G.hitStop = Math.max(G.hitStop, 0.04);
    if (hasPerk('drill')) G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 1);
    if (hasPerk('chain') && !e.d.boss) {
      G.rings.push({ x: e.x, y: e.y, r: 6, maxR: 60, life: 0.25, max: 0.25, col: P.gold });
      G.enemies.forEach((o) => { if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 60 + o.d.r) hitEnemy(o, 14 + ST() * 2); });
    }
    addScore((e.d.boss ? 500 : e.elite ? 30 : 10) * (1 + Math.min(G.rigDef.comboCap || 50, G.combo) / 50) * (hasPerk('midas') ? 1.5 : 1));
    if (hasPerk('midas') && e.elite) gainOre(10);
    if (hasPerk('motherlode') && G.kills % 8 === 0) {
      gainOre(8);
      addScore(150);

      sparks(e.x, e.y, 8, P.gold);
    }
    if (e.d.boss) G.bossKills++;
    if (isRig('storm') && G.kills % 10 === 0) thunder();
    if (e.d.bomb && !e.popped) { e.popped = true; tickBlast(e, 85, 0.6); }
    dropOre(e);
    if (G.kills % 10 === 0 && loadSave().kills + G.kills >= 250) unlock('bp', 'saw');
    SFX(e.d.boss ? 'barrel' : 'explode');
    burst(e.x, e.y, e.d.boss ? 40 : 9, e.d.boss ? P.gold : P.line, e.d.boss ? 260 : 140);
    burst(e.x, e.y, e.d.boss ? 16 : 4, GFX.rock, e.d.boss ? 200 : 110);
    if (e.d.boss) G.fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.16, max: 0.16, kind: 'flash', size: e.d.r * 2.2 });
    else inkPow(e.x, e.y - e.d.r * 0.4, e.d.r * (e.giant ? 2.2 : 1.7), 0.22);
    if (e.d.boss) { for (let k = 0; k < 6; k++) fire(e.x + rand(-30, 30), e.y + rand(-30, 30), rand(14, 22)); startWreck(e); }
    decal(e.x, e.y, e.d.r * 1.3, 'splat');
    G.rings.push({ x: e.x, y: e.y, r: 6, maxR: e.d.r * 2.4, life: 0.32, max: 0.32, col: P.line });
    if (e.d.boss) { G.bossBar = null; G.shake = Math.max(G.shake, 8); }
    if (e.d.tier === 1) unlock('bp', 'frost');
    if (e.d.crate) {
      const roll = Math.floor(Math.random() * 4);
      let msg;
      if (roll === 0) { gainOre(25); msg = '+25 ore'; }
      else if (roll === 1) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * 0.15); msg = 'hull repaired 15%'; }
      else if (roll === 2) { G.rerolls++; msg = '+1 reroll'; }
      else { addScore(400); msg = '+400 score'; }
      addText(e.x, e.y - 30, msg, P.gold, 15);
      G.rings.push({ x: e.x, y: e.y, r: 8, maxR: 80, life: 0.4, max: 0.4, col: P.gold });
      SFX('buy');
    }
    if (e.d.loot) {
      G.goblins = (G.goblins || 0) + 1;
      unlock('bp', 'grav');
      for (let k = 0; k < 14; k++) { const a = rand(0, TAU); const v = rand(80, 220); G.ore.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, rot: rand(0, TAU) }); }
      addScore(300);
      banner('CAUGHT THE THIEF', 'good');
      G.zoomPunch = 0.05;
      SFX('levelUp');
    }
    // Swarm Brooder (and Splitter elites) burst into mites
    if (e.d.split || e.affix === 'splitter') {
      for (let k = 0; k < (e.d.split || 3); k++) {
        const m = spawnEnemy(e.d.splitInto || 'scrap_mite', Math.atan2(e.y, e.x));
        const a = rand(0, TAU);
        m.x = e.x + Math.cos(a) * 18; m.y = e.y + Math.sin(a) * 18; m.spawnT = 0.25;
      }
      sparks(e.x, e.y, 10, P.danger);
    }
    // Cryo Storm: frozen enemies shatter into the crowd
    if (e.frozen && e.slowT > 0) {
      G.rings.push({ x: e.x, y: e.y, r: 6, maxR: 70, life: 0.3, max: 0.3, col: P.cool });
      sparks(e.x, e.y, 8, P.cool);
      G.enemies.forEach((o) => { if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 70 + o.d.r) hitEnemy(o, 30); });
    }
  }
  let dmgSrc = '?';
  function damageHull(dmg) {
    G.dmgBy = G.dmgBy || {};
    G.dmgBy[dmgSrc] = (G.dmgBy[dmgSrc] || 0) + dmg;
    dmg *= 1 + Math.max(0, G.wave - WAVES) * 0.14; // endless: enemies hit harder every wave
    dmg *= G.hz.dmg || 1;
    dmg *= CHALLENGE.dmg;
    if (G.contract === 'clean' && G.state === 'playing') { endContract(false); banner('CONTRACT FAILED', 'danger'); }
    if (dmg >= 14) G.hitStop = Math.max(G.hitStop, 0.05);
    G.rig.hp -= dmg;
    G.rig.hurtT = 0.2;
    G.dmgTaken += dmg;
    G.shake = Math.max(G.shake, Math.min(8, 2 + dmg * 0.25));
    if (G.rig.hp <= 0 && hasPerk('wind') && !G.windUsed) {
      G.windUsed = true;
      G.rig.hp = G.rig.maxHp * 0.3;
      G.slowT = 0.8; G.hitStop = 0.15; G.zoomPunch = 0.08;
      for (let k = 0; k < 3; k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 200 + k * 80, life: 0.5, max: 0.5, col: P.good });
      banner('SECOND WIND', 'good');
      SFX('levelUp');
      return;
    }
    if (G.rig.hp <= 0) { G.rig.hp = 0; endRun(false); }
  }
  // a shot or bite lands on the hull at a local angle; a shield there blocks shots and halves bites
  function impactAt(la, dmg, isShot) {
    if (G.barrier > 0) {
      G.barrier--;
      const a = G.rig.angle + la;
      G.rings.push({ x: Math.cos(a) * (SLOT_R + 10), y: Math.sin(a) * (SLOT_R + 10), r: 8, maxR: 44, life: 0.3, max: 0.3, col: '#8FE3FF' });
      SFX('deploy');
      return;
    }
    const sh = shieldAt(la);
    if (sh && isShot) {
      const a = G.rig.angle + la;
      sparks(Math.cos(a) * SLOT_R, Math.sin(a) * SLOT_R, 6, P.cool);
      G.rings.push({ x: Math.cos(a) * (SLOT_R + 20), y: Math.sin(a) * (SLOT_R + 20), r: 8, maxR: 30, life: 0.2, max: 0.2, col: P.cool });
      const soak = Math.min(0.95, (sh.lvl >= 3 ? 0.85 : 0.6 + (sh.lvl - 1) * 0.1) + (hasPerk('mirror') ? 0.15 : 0));
      damageHull(dmg * (1 - soak));
      if (sh.lvl >= 3 || specVal('shield', 'reflect')) {
        const mir = hasPerk('mirror');
        const rd = (sh.lvl >= 3 ? 30 : 14 + sh.lvl * 6 + ST() * 2) * (mir ? 3 : 1) * (G.idDmg || 1);
        G.shots.push({ x: Math.cos(a) * (SLOT_R + 24), y: Math.sin(a) * (SLOT_R + 24), vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, dmg: rd, life: 1.1, r: mir ? 8 : 6, pierce: mir ? 3 : 0, hit: mir ? new Set() : undefined });
      }
      SFX('deploy');
      return;
    }
    damageHull(sh ? dmg * 0.5 : dmg);
    SFX('hit');
  }

  // ---- Parts ---------------------------------------------------------------------------------------
  function findTarget(pos, facing, st, minR, slotAng) {
    let best = null;
    let bd = Infinity;
    for (const e of G.enemies) {
      if (e.hp <= 0 || e.spawnT < 0.3 || e.under) continue;
      const dx = e.x - pos.x;
      const dy = e.y - pos.y;
      const d = Math.hypot(dx, dy);
      // anything clinging right next to this part is always in reach
      if (e.latched && !minR && Math.abs(angDiff(e.la, slotAng)) <= Math.PI / 4 + 0.05) {
        if (d - 1000 < bd) { bd = d - 1000; best = e; }
        continue;
      }
      if (d > st.range + e.d.r || d < minR) continue;
      if (Math.abs(angDiff(Math.atan2(dy, dx), facing)) > st.arc) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function updateParts(dt) {
    rigFrame();
    // Booster Coils speed up (and Reactor Cores strengthen) the two neighbouring parts
    G.slots.forEach((s) => { if (s.part) { s.part._br = 1; s.part._bd = 1; } });
    G.slots.forEach((s, i) => {
      const p = s.part;
      if (!p || p.type !== 'booster') return;
      const r = p.lvl >= 3 ? 1.6 : 1.3 + (p.lvl - 1) * 0.1;
      const dm = (p.lvl >= 3 ? 1.25 : 1) + specVal('booster', 'boostDmg');
      nb(i).forEach((j) => { const q = G.slots[j] && G.slots[j].part; if (q && q.type !== 'booster') { q._br += r - 1; q._bd += dm - 1; } });
    });
    // neighbour links
    PAIRS.forEach(([i, j]) => {
      const a = G.slots[i] && G.slots[i].part;
      const b = G.slots[j] && G.slots[j].part;
      const ln = a && b && linkOf(a.type, b.type);
      if (!ln) return;
      const lk = hasPerk('linkage') ? 2 : 1;
      [a, b].forEach((q) => { const f = ln.fx[q.type]; if (f) { q._br += (f.rate || 0) * lk; q._bd += (f.dmg || 0) * lk; } });
    });
    G.slots.forEach((slot, i) => {
      const p = slot.part;
      if (!p) return;
      p.anim = Math.min(1, p.anim + dt * 2.2);
      p.flash = Math.max(0, p.flash - dt);
      p.fireT = Math.max(0, p.fireT - dt);
      const st = stats(p);
      const pos = slotWorld(i);
      const d = PARTS[p.type];
      aimTurret(p, pos, i, dt);
      p.cd -= dt * heatRate(p) * (p._br || 1) * G.mods.rate * (G.mix ? G.mix.rate : 1) * (G.idRate || 1) * (1 + specVal(p.type, 'rate'));
      if (p.type === 'magnet' || p.type === 'booster' || p.type === 'reso' || p.type === 'metro') return;
      if (p.type === 'acid') { fireAcid(p, pos, st, slot); return; }
      if (p.type === 'saw' && (p.lvl >= 3 || (p.lvl >= 2 && specVal('saw', 'disc')))) {
        p.discT = (p.discT || 0) - dt * (p._br || 1);
        if (p.discT <= 0) {
          let tg = null;
          let bd = 480;
          G.enemies.forEach((e) => { if (e.hp > 0 && e.spawnT > 0.3) { const dd = Math.hypot(e.x - pos.x, e.y - pos.y); if (dd < bd && dd > 120 && Math.abs(angDiff(Math.atan2(e.y - pos.y, e.x - pos.x), pos.a)) < 1.3) { bd = dd; tg = e; } } });
          p.discT = tg ? 0.65 : 0.2;
          if (tg) {
            const a = Math.atan2(tg.y - pos.y, tg.x - pos.x);
            G.shots.push({ x: pos.x, y: pos.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, dmg: (p.lvl >= 3 ? 45 : 30) * (p._bd || 1) * (G.idDmg || 1), life: 1.0, r: 9, disc: true, pierce: 3, hit: new Set() });
            SFX('dash');
          }
        }
      }
      if (p.type === 'flame') {
        if (p.cd > 0) return;
        const evo = p.lvl >= 3;
        let any = false;
        G.enemies.forEach((e) => {
          if (e.hp <= 0 || e.spawnT < 0.3 || e.d.crate) return;
          const dx = e.x - pos.x;
          const dy = e.y - pos.y;
          const dd = Math.hypot(dx, dy);
          const clinging = e.latched && Math.abs(angDiff(e.la, slot.ang)) <= Math.PI / 4 + 0.05;
          if (!clinging && (dd > st.range + e.d.r || Math.abs(angDiff(Math.atan2(dy, dx), pos.a)) > st.arc)) return;
          any = true;
          hitEnemy(e, st.dmg);
          e.burnT = (evo ? 3.5 : 2.5) * (1 + specVal('flame', 'burnT'));
          e.burnDps = Math.max(e.burnDps || 0, st.dmg * (evo ? 2.6 : 2.0));
          e.burnSpread = evo;
        });
        p.cd = any ? st.cd : 0.1;
        if (any) {
          p.fireT = 0.15;
          // a jet of flame particles along the cone
          for (let k = 0; k < (evo ? 3 : 2); k++) {
            const a = pos.a + rand(-st.arc, st.arc) * 0.7;
            const r = rand(20, st.range * 0.9);
            fire(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r, rand(6, evo ? 14 : 10));
          }
          if (Math.random() < 0.15) SFX('cryo');
        }
        return;
      }
      if (p.type === 'grav') {
        const evo = p.lvl >= 3;
        const focusD = evo ? 250 : 215;
        const fx = pos.x + Math.cos(pos.a) * focusD;
        const fy = pos.y + Math.sin(pos.a) * focusD;
        p.focus = { x: fx, y: fy };
        const pull = (evo ? 115 : 55 + (p.lvl - 1) * 25) * (specVal('grav', 'pull') || 1);
        G.enemies.forEach((e) => {
          if (e.hp <= 0 || e.latched || e.d.boss || e.spawnT < 0.3) return;
          const dx = e.x - pos.x;
          const dy = e.y - pos.y;
          if (Math.hypot(dx, dy) > st.range + e.d.r) return;
          if (Math.abs(angDiff(Math.atan2(dy, dx), pos.a)) > st.arc) return;
          const tx = fx - e.x;
          const ty = fy - e.y;
          const td = Math.hypot(tx, ty) || 1;
          if (td > 10) { const k = Math.min(td, pull * dt) / td; e.x += tx * k; e.y += ty * k; }
          e.slowT = Math.max(e.slowT || 0, 0.15);
          e.slowAmt = Math.max(e.slowAmt || 0, evo ? 0.4 : 0.2);
        });
        if (p.cd > 0) return;
        p.cd = st.cd;
        const R = (evo ? 95 : 70) * (specVal('grav', 'pull') ? 1.2 : 1);
        let n = 0;
        G.enemies.forEach((e) => { if (e.hp > 0 && Math.hypot(e.x - fx, e.y - fy) < R + e.d.r) { hitEnemy(e, st.dmg); n++; } });
        if (n) { p.fireT = 0.3; G.rings.push({ x: fx, y: fy, r: R, maxR: 8, life: 0.3, max: 0.3, col: '#B79CFF' }); if (Math.random() < 0.3) SFX('cryo'); }
        return;
      }
      if (p.type === 'quake') {
        if (p.cd > 0) return;
        const R = (p.lvl >= 3 ? 380 : 230 + (p.lvl - 1) * 25) * (1 + specVal('quake', 'qr'));
        if (!G.enemies.some((e) => e.hp > 0 && Math.hypot(e.x, e.y) < R + e.d.r)) { p.cd = 0.2; return; }
        p.cd = st.cd;
        p.fireT = 0.4;
        const stun = p.lvl >= 3 ? 1.0 : 0.4;
        G.enemies.forEach((e) => {
          if (e.hp <= 0) return;
          const dd = Math.hypot(e.x, e.y);
          if (dd > R + e.d.r) return;
          hitEnemy(e, st.dmg);
          if (e.hp <= 0 || e.d.boss) return;
          e.latched = false;
          e.state = 'stun';
          e.stateT = stun;
          const a = Math.atan2(e.y, e.x);
          e.x += Math.cos(a) * 40; e.y += Math.sin(a) * 40;
        });
        for (let k = 0; k < (p.lvl >= 3 ? 3 : 2); k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: R * (0.7 + k * 0.3), life: 0.35 + k * 0.12, max: 0.35 + k * 0.12, col: P.gold });
        G.fx.push({ x: pos.x, y: pos.y, vx: 0, vy: 0, life: 0.15, max: 0.15, kind: 'flash', size: 50 });
        G.shake = Math.max(G.shake, p.lvl >= 3 ? 9 : 5);
        SFX('seismic');
        return;
      }
      if (p.type === 'drone') { updateDrones(p, i, st, dt); return; }
      if (p.type === 'shield') {
        if (p.cd <= 0) {
          p.cd = st.cd;
          let shoved = 0;
          G.enemies.forEach((e) => {
            if (!e.latched || e.hp <= 0 || Math.abs(angDiff(e.la, slot.ang)) > Math.PI / 4) return;
            e.latched = false;
            e.state = 'stun';
            e.stateT = 0.7;
            const a = G.rig.angle + e.la;
            e.x += Math.cos(a) * 60; e.y += Math.sin(a) * 60;
            hitEnemy(e, st.dmg);
            shoved++;
          });
          if (shoved) { G.rings.push({ x: pos.x, y: pos.y, r: 10, maxR: 70, life: 0.3, max: 0.3, col: P.cool }); SFX('seismic'); p.fireT = 0.3; }
        }
        return;
      }
      if (p.type === 'repair') {
        if (p.cd <= 0) {
          p.cd = st.cd;
          if (G.rig.hp < G.rig.maxHp) {
            const heal = p.lvl >= 3 ? 12 : 5 * p.lvl;
            G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + heal);
            p.fireT = 0.3;

            G.zaps.push({ pts: [{ x: pos.x, y: pos.y }, { x: 0, y: 0 }], life: 0.3, max: 0.3, col: P.good, w: 3 });
          }
        }
        return;
      }
      if (p.type === 'laser' && p.charge > 0) {
        p.charge -= dt;
        if (p.charge <= 0 && p.aim !== null && p.lvl >= 3) {
          G.sweeps.push({ slot: i, a0: p.aim - st.arc * 0.9, a1: p.aim + st.arc * 0.9, t: 0, dur: 0.55, range: st.range, dmg: st.dmg, hit: new Set(), w: 16 });
          SFX('railgun');
          G.shake = Math.max(G.shake, 5);
          p.fireT = 0.6;
          p.aim = null;
          return;
        }
        if (p.charge <= 0 && p.aim !== null) {
          const a = p.aim;
          const x2 = pos.x + Math.cos(a) * st.range;
          const y2 = pos.y + Math.sin(a) * st.range;
          G.beams.push({ x1: pos.x, y1: pos.y, x2, y2, life: 0.25, max: 0.25, w: 10 + p.lvl * 2 });
          G.enemies.forEach((e) => { if (e.hp > 0 && segDist(e.x, e.y, pos.x, pos.y, x2, y2) < e.d.r + 8) hitEnemy(e, st.dmg, true); });
          SFX('railgun');
          G.shake = Math.max(G.shake, 4);
          p.fireT = 0.3;
          p.aim = null;
        }
        return;
      }
      if (p.cd > 0) return;
      const tgt = findTarget(pos, pos.a, st, d.min || 0, slot.ang);
      if (!tgt) { p.cd = 0.15; return; }
      p.cd = st.cd;
      p.fireT = 0.2;
      const ta = Math.atan2(tgt.y - pos.y, tgt.x - pos.x);
      p.aimA = ta;
      p.aimT = p.type === 'laser' ? 1.0 : 0.7;
      if (p.type === 'boomer') { throwBoomer(p, pos, ta, st); return; }
      if (p.type === 'ricochet') { fireRicochet(p, pos, tgt, st); return; }
      if (p.type === 'rail') { fireRail(p, pos, st); return; }
      if (p.type === 'cannon') {
        const spread = p.lvl >= 3 ? rand(-0.07, 0.07) : 0;
        const pc = specVal('cannon', 'pierce');
        G.shots.push({ x: pos.x, y: pos.y, vx: Math.cos(ta + spread) * 700, vy: Math.sin(ta + spread) * 700, dmg: st.dmg, life: 1.0, r: p.lvl >= 3 ? 4 : 5, pierce: pc, hit: pc ? new Set() : undefined });
        if (p.lvl >= 3) { p.spin += 0.9; p.fireT = 0.08; }
        muzzle(pos.x + Math.cos(ta) * (p.lvl >= 3 ? 32 : 26), pos.y + Math.sin(ta) * (p.lvl >= 3 ? 32 : 26), ta);
        G.fx.push({ x: pos.x, y: pos.y, vx: Math.cos(ta + Math.PI / 2) * rand(60, 110), vy: Math.sin(ta + Math.PI / 2) * rand(60, 110), life: 0.5, max: 0.5, kind: 'casing', rot: rand(0, TAU), size: 3 });
        p.shotN = (p.shotN || 0) + 1;
        if (p.lvl < 3 || p.shotN % 3 === 0) SFX('shoot');
      } else if (p.type === 'mortar') {
        const aoe = (p.lvl >= 3 ? 62 : d.aoe * (1 + (p.lvl - 1) * 0.15)) * blastMul('mortar');
        const n = p.lvl >= 3 ? 5 : 1;
        for (let k = 0; k < n; k++) {
          const off = (k - (n - 1) / 2) * 52;
          const x1 = tgt.x + Math.cos(ta) * off;
          const y1 = tgt.y + Math.sin(ta) * off;
          const dur = 0.95 + k * 0.09;
          G.shells.push({ x0: pos.x, y0: pos.y, x1, y1, t: 0, dur, dmg: st.dmg, aoe });
          G.marks.push({ x: x1, y: y1, r: aoe, life: dur, max: dur, col: P.gold });
        }
        muzzle(pos.x, pos.y, ta);
        SFX('shotgun');
      } else if (p.type === 'flak') {
        const n = (p.lvl >= 3 ? 12 : d.pellets + (p.lvl - 1) * 2) + specVal('flak', 'pellets');
        for (let k = 0; k < n; k++) {
          const s = ta + rand(-0.33, 0.33);
          const v = rand(480, 620);
          G.shots.push({ x: pos.x, y: pos.y, vx: Math.cos(s) * v, vy: Math.sin(s) * v, dmg: st.dmg, life: (st.range + 20) / v, r: 3.5, knock: p.lvl >= 3 ? 14 : 0 });
        }
        muzzle(pos.x + Math.cos(ta) * 24, pos.y + Math.sin(ta) * 24, ta);
        G.fx.push({ x: pos.x + Math.cos(ta) * 26, y: pos.y + Math.sin(ta) * 26, vx: 0, vy: 0, life: 0.1, max: 0.1, kind: 'flash', size: 30 });
        smoke(pos.x + Math.cos(ta) * 28, pos.y + Math.sin(ta) * 28, 1);
        SFX('shotgun');
      } else if (p.type === 'saw') {
        let n = 0;
        G.enemies.forEach((e) => {
          if (e.hp <= 0) return;
          const dx = e.x - pos.x;
          const dy = e.y - pos.y;
          const near = e.latched && Math.abs(angDiff(e.la, slot.ang)) <= Math.PI / 4 + 0.05;
          if (!near && (Math.hypot(dx, dy) > st.range + e.d.r || Math.abs(angDiff(Math.atan2(dy, dx), pos.a)) > st.arc)) return;
          hitEnemy(e, st.dmg);
          n++;
          if (Math.random() < 0.5) sparks(e.x, e.y, 2, P.gold);
        });
        if (n && Math.random() < 0.15) SFX('dash');
      } else if (p.type === 'rocket') {
        const n = (p.lvl >= 3 ? 5 : 1 + p.lvl) + specVal('rocket', 'rockets');
        for (let k = 0; k < n; k++) G.rockets.push({ x: pos.x, y: pos.y, a: ta + (k - (n - 1) / 2) * 0.28, sp: 160, tgt, dmg: st.dmg, aoe: d.aoe * blastMul('rocket'), life: 2.4 });
        G.fx.push({ x: pos.x + Math.cos(ta) * 18, y: pos.y + Math.sin(ta) * 18, vx: 0, vy: 0, life: 0.1, max: 0.1, kind: 'flash', size: 24 });
        SFX('shotgun');
      } else if (p.type === 'frost') {
        const evo = p.lvl >= 3;
        G.enemies.forEach((e) => {
          if (e.hp <= 0) return;
          const dx = e.x - pos.x;
          const dy = e.y - pos.y;
          const near = e.latched && Math.abs(angDiff(e.la, slot.ang)) <= Math.PI / 4 + 0.05;
          if (!near && (Math.hypot(dx, dy) > st.range + e.d.r || Math.abs(angDiff(Math.atan2(dy, dx), pos.a)) > st.arc)) return;
          e.slowT = 1.0;
          e.slowAmt = (evo ? 0.62 : (p.lvl === 2 ? 0.55 : 0.45)) + specVal('frost', 'slow');
          e.frozen = evo;
          hitEnemy(e, st.dmg);
        });
        for (let k = 0; k < (evo ? 5 : 3); k++) {
          const s = pos.a + rand(-st.arc, st.arc) * 0.8;
          const v = rand(140, 260);
          G.fx.push({ x: pos.x, y: pos.y, vx: Math.cos(s) * v, vy: Math.sin(s) * v, life: 0.7, max: 0.7, kind: 'frost', size: rand(6, 12) });
        }
        p.fireT = 0.3;
        if (Math.random() < 0.2) SFX('cryo');
      } else if (p.type === 'zapper') {
        const pts = [{ x: pos.x, y: pos.y }];
        const hit = new Set();
        let cur = tgt;
        const chainN = p.lvl >= 3 ? 8 : d.chain + (p.lvl - 1);
        const jump = p.lvl >= 3 ? 220 : 150;
        for (let c = 0; c < chainN && cur; c++) {
          pts.push({ x: cur.x, y: cur.y });
          hit.add(cur.id);
          hitEnemy(cur, st.dmg * Math.max(0.4, 1 - c * 0.1));
          let nx = null;
          let nd = jump;
          G.enemies.forEach((e) => { if (e.hp > 0 && !hit.has(e.id)) { const dd = Math.hypot(e.x - cur.x, e.y - cur.y); if (dd < nd) { nd = dd; nx = e; } } });
          cur = nx;
        }
        G.zaps.push({ pts, life: 0.22, max: 0.22, col: P.cool, w: p.lvl >= 3 ? 5 : 3, jag: true });
        SFX('zap');
      } else if (p.type === 'laser') {
        p.charge = 0.55 * (specVal('laser', 'charge') || 1);
        p.aim = ta;
      }
    });
  }
  // ---- Field defenses ------------------------------------------------------------------------------------
  function updateField(dt) {
    const rate = G.idRate || 1;
    G.field.forEach((f) => {
      f.anim = Math.min(1, f.anim + dt * 2.2);
      f.fireT = Math.max(0, f.fireT - dt);
      f.hitT = Math.max(0, (f.hitT || 0) - dt);
      f.evoT = Math.max(0, (f.evoT || 0) - dt);
      const st = stats(f);
      st.dmg *= (G.rigDef.fieldDmg || 1) * (hasPerk('engineer') ? 1.35 : 1);
      if (f.type === 'sentry') {
        f.cd -= dt * rate;
        if (f.cd > 0) return;
        let tg = null;
        let bd = st.range;
        G.enemies.forEach((e) => { if (e.hp > 0 && e.spawnT > 0.3) { const dd = Math.hypot(e.x - f.x, e.y - f.y) - e.d.r; if (dd < bd) { bd = dd; tg = e; } } });
        if (!tg) { f.cd = 0.15; return; }
        f.cd = st.cd;
        const a = Math.atan2(tg.y - f.y, tg.x - f.x);
        f.dispA = a;
        f.fireT = 0.12;
        const n = f.lvl >= 3 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const off = (k - (n - 1) / 2) * 7;
          G.shots.push({ x: f.x - Math.sin(a) * off, y: f.y + Math.cos(a) * off, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, dmg: st.dmg, life: 0.7, r: 4 });
        }
        muzzle(f.x + Math.cos(a) * 18, f.y + Math.sin(a) * 18, a);
        if (Math.random() < 0.4) SFX('shoot');
      } else if (f.type === 'mine') {
        if (f.cd > 0) { f.cd -= dt * rate; return; }
        const trig = G.enemies.some((e) => e.hp > 0 && Math.hypot(e.x - f.x, e.y - f.y) < 34 + e.d.r);
        if (!trig) return;
        const aoe = (f.lvl >= 3 ? 105 : PARTS.mine.aoe + (f.lvl - 1) * 12) * blastMul('mine');
        const burn = specVal('mine', 'burn');
        f.cd = st.cd;
        boom(f.x, f.y, aoe);
        G.enemies.forEach((e) => {
          if (e.hp <= 0 || Math.hypot(e.x - f.x, e.y - f.y) >= aoe + e.d.r) return;
          hitEnemy(e, st.dmg);
          if (burn && !e.d.crate) { e.burnT = 3; e.burnDps = Math.max(e.burnDps || 0, st.dmg * 0.3); }
        });
        G.shake = Math.max(G.shake, 5);
        SFX('explode');
      } else if (f.type === 'pylon') {
        const evo = f.lvl >= 3;
        // lightning arcs between Pylons hurt anything standing on the line (each pair once)
        f.arcT = (f.arcT || 0) - dt * rate;
        if (f.arcT <= 0) {
          f.arcT = 0.5;
          const reach = pylonReach(f);
          const me = G.field.indexOf(f);
          G.field.forEach((o, j) => {
            if (j <= me || o.type !== 'pylon' || Math.hypot(o.x - f.x, o.y - f.y) > Math.max(reach, pylonReach(o))) return;
            let any = false;
            G.enemies.forEach((e) => { if (e.hp > 0 && e.spawnT > 0.3 && segDist(e.x, e.y, f.x, f.y, o.x, o.y) < e.d.r + 10) { hitEnemy(e, st.dmg * 0.8); any = true; } });
            G.zaps.push({ pts: [{ x: f.x, y: f.y }, { x: o.x, y: o.y }], life: 0.2, max: 0.2, col: P.cool, w: any ? 4 : 2, jag: true });
            if (any && Math.random() < 0.3) SFX('zap');
          });
        }
        f.cd -= dt * rate;
        if (f.cd > 0) return;
        let cur = null;
        let bd = st.range;
        G.enemies.forEach((e) => { if (e.hp > 0 && e.spawnT > 0.3) { const dd = Math.hypot(e.x - f.x, e.y - f.y) - e.d.r; if (dd < bd) { bd = dd; cur = e; } } });
        if (!cur) { f.cd = 0.15; return; }
        f.cd = st.cd;
        f.fireT = 0.18;
        f.dispA = Math.atan2(cur.y - f.y, cur.x - f.x);
        const pts = [{ x: f.x, y: f.y - 14 }];
        const hit = new Set();
        const chainN = evo ? 6 : PARTS.pylon.chain + (f.lvl - 1);
        for (let c = 0; c < chainN && cur; c++) {
          pts.push({ x: cur.x, y: cur.y });
          hit.add(cur.id);
          hitEnemy(cur, st.dmg * Math.max(0.4, 1 - c * 0.12));
          let nx = null;
          let nd = evo ? 170 : 135;
          G.enemies.forEach((e) => { if (e.hp > 0 && !hit.has(e.id)) { const dd = Math.hypot(e.x - cur.x, e.y - cur.y); if (dd < nd) { nd = dd; nx = e; } } });
          cur = nx;
        }
        G.zaps.push({ pts, life: 0.22, max: 0.22, col: P.cool, w: evo ? 5 : 3, jag: true });
        if (Math.random() < 0.5) SFX('zap');
      }
    });
  }
  // how far a Pylon's arcs reach to link up with another Pylon
  const pylonReach = (f) => (f.lvl >= 3 ? 380 : 280) * (1 + specVal('pylon', 'range'));
  // what tapping a spot in the field would do while placing a field defense
  function fieldCap() { return 4 + (G.rigDef.fieldCap || 0) + (hasPerk('engineer') ? 2 : 0); }
  function fieldTarget(wx, wy) {
    let near = null;
    let nd = 40;
    G.field.forEach((f) => { const d = Math.hypot(f.x - wx, f.y - wy); if (d < nd) { nd = d; near = f; } });
    if (near) {
      if (near.type === G.placing && near.lvl < 3) return { act: 'upgrade', f: near };
      if (G.field.length >= fieldCap()) return { act: 'replace', f: near };
      return null;
    }
    const r = Math.hypot(wx, wy);
    if (r < SLOT_R + 50 || r > FIELD_MAX_R) return null;
    if (G.field.length >= fieldCap()) return null;
    return { act: 'add' };
  }
  const FIELD_MAX_R = 430;
  function fieldPlace(wx, wy) {
    const t = fieldTarget(wx, wy);
    if (!t) return false;
    let evolved = false;
    if (t.act === 'upgrade') {
      const f = t.f;
      f.lvl++;
      f.anim = 0;
      f.maxHp = (PARTS[f.type].hp || 0) * (f.lvl >= 3 ? 2 : 1 + (f.lvl - 1) * 0.4);
      f.hp = f.maxHp;
      if (f.lvl >= 3) { evolved = true; evolvePart(f, { x: f.x, y: f.y }); } else {
        SFX('merge');
        G.rings.push({ x: f.x, y: f.y, r: 10, maxR: 60, life: 0.45, max: 0.45, col: P.gold });

      }
    } else {
      if (t.act === 'replace') G.field.splice(G.field.indexOf(t.f), 1);
      const x = t.act === 'replace' ? t.f.x : wx;
      const y = t.act === 'replace' ? t.f.y : wy;
      G.field.push(newField(G.placing, x, y));
      SFX('deploy');
      G.rings.push({ x, y, r: 6, maxR: 50, life: 0.35, max: 0.35, col: P.line });
      sparks(x, y, 10, P.gold);
      G.fieldPlaced++;
      const sv = loadSave();
      sv.fieldPlaced++;
      writeSave(sv);
      if (G.fieldPlaced >= 3) unlock('bp', 'barricade');
      if (G.fieldPlaced >= 5) unlock('bp', 'pylon');
      if (sv.fieldPlaced >= 10) unlock('rig', 'trapper');
    }
    finishPlacement(evolved);
    return true;
  }
  // Magma Vents: lava vents erupt in turn, burning enemies on top of them
  function ventSpots() {
    if (!G.vents) {
      const r = seeded(777 + G.site.seed);
      G.vents = [0, 1, 2, 3].map((k) => { const a = (k / 4) * TAU + r() * 1.2; const d = 230 + r() * 140; return { x: Math.cos(a) * d, y: Math.sin(a) * d }; });
    }
    return G.vents;
  }
  function updateVents(dt) {
    G.ventT -= dt;
    if (G.ventT > 0) return;
    G.ventT = 5.5;
    const v = ventSpots()[G.ventI++ % 4];
    G.marks.push({ x: v.x, y: v.y, r: 75, life: 1.2, max: 1.2, col: '#FF7A2E',
      onDone: () => {
        if (!G) return;
        G.fx.push({ x: v.x, y: v.y, vx: 0, vy: 0, life: 0.25, max: 0.25, kind: 'flash', size: 110 });
        for (let k = 0; k < 10; k++) fire(v.x + rand(-40, 40), v.y + rand(-40, 40), rand(14, 24));
        G.rings.push({ x: v.x, y: v.y, r: 10, maxR: 90, life: 0.4, max: 0.4, col: '#FF7A2E' });
        G.enemies.forEach((e) => { if (e.hp > 0 && Math.hypot(e.x - v.x, e.y - v.y) < 75 + e.d.r) hitEnemy(e, 40 + ST() * 8); });
        decal(v.x, v.y, 50, 'scorch');
        G.shake = Math.max(G.shake, 3);
        SFX('explode');
      } });
  }
  // drones circle the rig and shoot whatever is closest to them
  function dronePos(i, k, n) {
    const a = G.t * 0.9 + (k * TAU) / n + i * 0.8;
    const r = 150 + Math.sin(G.t * 1.7 + k) * 14;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, a };
  }
  function updateDrones(p, i, st, dt) {
    const n = (p.lvl >= 3 ? 3 : 1) + specVal('drone', 'drones');
    if (!p.drones || p.drones.length !== n) p.drones = Array.from({ length: n }, (_, k) => ({ k, cd: rand(0, 0.5), fireT: 0, aim: 0 }));
    const rate = p._br || 1;
    p.drones.forEach((dr) => {
      const q = dronePos(i, dr.k, n);
      dr.fireT = Math.max(0, dr.fireT - dt);
      dr.cd -= dt * rate;
      if (dr.cd > 0) return;
      let best = null;
      let bd = 330;
      G.enemies.forEach((e) => { if (e.hp > 0 && e.spawnT > 0.3) { const d = Math.hypot(e.x - q.x, e.y - q.y); if (d < bd) { bd = d; best = e; } } });
      if (!best) { dr.cd = 0.15; return; }
      dr.cd = st.cd;
      dr.aim = Math.atan2(best.y - q.y, best.x - q.x);
      dr.fireT = 0.1;
      G.shots.push({ x: q.x, y: q.y, vx: Math.cos(dr.aim) * 620, vy: Math.sin(dr.aim) * 620, dmg: st.dmg, life: 0.6, r: 3.5 });
      if (Math.random() < 0.3) SFX('shoot');
    });
  }
  // turrets swivel toward what they shot at, and idly sweep their cone otherwise
  function aimTurret(p, pos, i, dt) {
    p.aimT = Math.max(0, p.aimT - dt);
    let want = pos.a;
    if (p.aimT > 0 && p.aimA !== null) want = p.aimA;
    else if (p.type !== 'shield' && p.type !== 'repair') want = pos.a + Math.sin(G.t * 0.7 + i * 1.3) * stats(p).arc * 0.35;
    if (p.dispA === null) p.dispA = pos.a;
    p.dispA += angDiff(want, p.dispA) * Math.min(1, dt * 14);
  }
  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // ---- Enemies --------------------------------------------------------------------------------------
  function updateEnemies(dt) {
    const rig = G.rig;
    G.golems = G.enemies.filter((o) => o.d.aura && o.hp > 0);
    const frozen = G.enemies.filter((o) => o.d.freeze && o.latched && o.hp > 0).length;
    if (frozen && !G.frozenHull && !G.frozenTold) { G.frozenTold = true; banner('HULL FROZEN', 'danger'); }
    G.frozenHull = frozen;
    for (const e of G.enemies) {
      if (e.hp <= 0) continue;
      e.spawnT += dt;
      e.guardT = Math.max(0, (e.guardT || 0) - dt);
      e.hurtT = Math.max(0, (e.hurtT || 0) - dt);
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.burnTick = (e.burnTick || 0) - dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.33;
          hitEnemy(e, e.burnDps * 0.33);
          if (Math.random() < 0.6) fire(e.x + rand(-6, 6), e.y + rand(-8, 4), rand(5, 9));
          // Inferno: fire spreads to neighbours
          if (e.burnSpread) G.enemies.forEach((o) => { if (o !== e && o.hp > 0 && !(o.burnT > 0) && Math.hypot(o.x - e.x, o.y - e.y) < 45 + o.d.r) { o.burnT = 1.5; o.burnDps = e.burnDps * 0.6; } });
        }
        if (e.hp <= 0) continue;
      }
      if (e.affix === 'regen' && e.hp < e.maxHp && !e.hurtT) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.025 * dt);
      e.flash = Math.max(0, e.flash - dt);
      if (e.kx) { const kd = Math.pow(0.0005, dt); e.kx *= kd; e.ky *= kd; }
      e.bob += dt * 6;
      e.slowT = Math.max(0, (e.slowT || 0) - dt);
      const slowMul = e.slowT > 0 ? 1 - e.slowAmt : 1;
      const d = e.d;
      // Iron Dreadnought: lobs a barrage of shells at the hull every few seconds, even while clinging
      if (d.barrage && e.spawnT > 1.5 && (e.barT = (e.barT === undefined ? 3 : e.barT) - dt * slowMul) <= 0) {
        e.barT = e.enraged ? 3.6 : 5.5;
        const base = angDiff(Math.atan2(e.y, e.x), rig.angle);
        for (let k = -1; k <= 1; k++) {
          const la = base + k * 0.55;
          const a = rig.angle + la;
          const mx = Math.cos(a) * SLOT_R;
          const my = Math.sin(a) * SLOT_R;
          G.marks.push({ hit: e, x: mx, y: my, r: 40, life: 1.4 + (k + 1) * 0.2, max: 1.4 + (k + 1) * 0.2, col: P.danger,
            onDone: () => { if (!G) return; dmgSrc = 'barrage'; impactAt(angDiff(Math.atan2(my, mx), G.rig.angle), 9, true); boom(mx, my, 40); } });
        }
      }
      if (e.latched) {
        const a = rig.angle + e.la;
        e.x = Math.cos(a) * e.ld;
        e.y = Math.sin(a) * e.ld;
        e.grindT -= dt;
        e.latchT = (e.latchT || 0) + dt;
        // grinding gets harsher the longer something clings, so no clinger can stall a wave forever
        if (e.grindT <= 0) { e.grindT = 0.5; hitEnemy(e, (4 + ST() * 0.5) * (hasPerk('spikes') || G.rigDef.spikes ? 3 : 1) * (1 + e.latchT / 8)); }
        if (e.hp <= 0) continue;
        e.chewT -= dt * slowMul;
        if (e.chewT <= 0) {
          e.chewT = 1.0;
          dmgSrc = 'chew:' + e.type;
          impactAt(e.la, d.bite || d.dmg, false); // clinging bites are smaller than rams/shots
          sparks(e.x * 0.85, e.y * 0.85, 3, P.danger);
        }
        if (d.summon && (e.atkT -= dt) <= 0) {
          e.atkT = 6;
          for (let k = 0; k < 3; k++) spawnEnemy('scrap_mite', Math.atan2(e.y, e.x) + rand(-0.6, 0.6));
        }
        if (d.burrow && e.latchT > (e.enraged ? 3.2 : 4.5)) wyrmDive(e);
        continue;
      }
      const dist = Math.hypot(e.x, e.y);
      const ang = Math.atan2(e.y, e.x);
      const ux = -e.x / (dist || 1);
      const uy = -e.y / (dist || 1);
      if (e.state === 'stun') { e.stateT -= dt; if (e.stateT <= 0) e.state = 'move'; continue; }
      // Loot Goblin: dashes in, circles the rig at a distance, then runs off with its loot
      if (d.kind === 'crate') {
        e.drop = Math.max(0, (e.drop || 0) - dt * 1.6); // parachute descent
        e.life = (e.life || 0) + dt;
        if (e.life > 12) { e.hp = 0; sparks(e.x, e.y, 6, P.soft); }
        continue;
      }
      if (d.kind === 'runner') {
        e.life = (e.life || 0) + dt;
        const leaving = e.life > 7.5;
        const targetR = leaving ? spawnR + 120 : 330;
        const step = e.spd * slowMul * dt;
        const rr = dist + clamp(targetR - dist, -step, step);
        const a2 = ang + ((e.tdir || 1) * step * 0.9) / Math.max(dist, 1);
        e.x = Math.cos(a2) * rr; e.y = Math.sin(a2) * rr;
        if (Math.random() < 0.3) sparks(e.x, e.y, 1, P.gold);
        if (leaving && dist >= spawnR) { e.hp = 0; banner('THE THIEF GOT AWAY', ''); }
        continue;
      }
      // Quantum Stalker: marks a spot closer in, then teleports there
      if (d.blink && dist > SLOT_R + d.blink + 30 && dist < 520 && !e.blinking && (e.blinkT = (e.blinkT === undefined ? rand(1, 2.5) : e.blinkT) - dt) <= 0) {
        e.blinkT = 3.2;
        e.blinking = true;
        const tx = e.x + ux * d.blink;
        const ty = e.y + uy * d.blink;
        G.marks.push({ ring: true, x: tx, y: ty, r: 26, life: 0.6, max: 0.6, col: P.cool,
          onDone: () => { if (!G || e.hp <= 0) return; e.blinking = false; if (e.latched) return; sparks(e.x, e.y, 6, P.cool); e.x = tx; e.y = ty; sparks(tx, ty, 8, P.cool); SFX('dash'); } });
      }
      // Brood egg: sits where it landed and hatches into mites unless it is popped first
      if (d.kind === 'egg') {
        e.life = (e.life || 0) + dt * slowMul;
        if (e.life > 3.2) {
          e.hp = 0;
          burst(e.x, e.y, 10, '#F5D676', 140);
          for (let k = 0; k < 3; k++) { const m = spawnEnemy('scrap_mite', ang); m.x = e.x + rand(-14, 14); m.y = e.y + rand(-14, 14); m.spawnT = 0.3; }
          SFX('pet');
        }
        continue;
      }
      if (d.phalanx) e.shA = (e.shA === undefined ? ang + Math.PI : e.shA) + (e.enraged ? 1.35 : 0.9) * dt * slowMul;
      // Bedrock Wyrm: dives underground, tunnels round to another side, then bursts up and charges
      if (d.burrow) {
        if (e.under && e.state !== 'under') e.under = false;
        if (e.state === 'move' && dist < 470 && !e.dug) { e.dug = true; wyrmDive(e); }
        if (e.state === 'under') {
          e.stateT -= dt * slowMul;
          const na = ang + e.tdir * (e.enraged ? 1.5 : 1.15) * dt * slowMul;
          const nr = dist + clamp(290 - dist, -140 * dt, 140 * dt);
          e.x = Math.cos(na) * nr; e.y = Math.sin(na) * nr;
          if (Math.random() < 0.6) smoke(e.x + rand(-10, 10), e.y + rand(-10, 10), 1);
          if (e.stateT <= 0) {
            e.under = false;
            e.state = 'windup'; e.stateT = 0.9;
            const u2 = Math.hypot(e.x, e.y) || 1;
            burst(e.x, e.y, 18, GFX.metalL, 200); smoke(e.x, e.y, 6);
            G.rings.push({ x: e.x, y: e.y, r: 10, maxR: 90, life: 0.4, max: 0.4, col: P.danger });
            G.shake = Math.max(G.shake, 7); SFX('seismic');
            G.marks.push({ line: true, x: e.x, y: e.y, x2: (-e.x / u2) * (SLOT_R + 10), y2: (-e.y / u2) * (SLOT_R + 10), life: e.stateT, max: e.stateT, col: P.danger });
          }
          continue;
        }
      }
      if (d.kind === 'charge') {
        if (e.state === 'move') {
          const far = dist > 480 ? 2 : 1;
          e.x += ux * e.spd * far * slowMul * dt; e.y += uy * e.spd * far * slowMul * dt;
          if (dist < 330 && dist > 150) {
            e.state = 'windup'; e.stateT = 0.75;
            G.marks.push({ line: true, x: e.x, y: e.y, x2: ux * (SLOT_R + 10), y2: uy * (SLOT_R + 10), life: 0.75, max: 0.75, col: P.danger });
          }
        } else if (e.state === 'windup') {
          e.stateT -= dt;
          if (e.stateT <= 0) e.state = 'dash';
        } else if (e.state === 'dash') {
          e.x += ux * 330 * slowMul * dt; e.y += uy * 330 * slowMul * dt;
          if (Math.random() < 0.4) smoke(e.x, e.y, 1);
        }
      } else if (d.stop && dist <= stopFor(e)) {
        const sw = d.orbit ? d.orbit * dist * (e.enraged ? 1.5 : 1) * slowMul * (e.tdir || 1) : 10;
        e.x += -uy * sw * dt; e.y += ux * sw * dt;
        // shoved in too close by the crowd: back off to firing range (never sit inside the rig's guns)
        if (dist < stopFor(e) - 50) { const back = Math.max(e.spd, (SLOT_R + 60 - dist) * 4) * dt; e.x -= ux * back; e.y -= uy * back; }
        e.atkT -= dt * slowMul;
        if (e.atkT <= 0) { rangedAttack(e, ang); if (e.enraged) e.atkT *= 0.7; }
      } else {
        const spd = e.spd * slowMul * (e.spawnT < 0.4 ? 0.4 : 1) * (dist > 480 ? (d.boss ? 1.6 : 2) : 1);
        e.x += ux * spd * dt; e.y += uy * spd * dt;
        // Vortex Wisp: zigzags across its lane, so cones with gaps miss it
        if (d.weave && dist > SLOT_R + 40) { const sw = Math.cos(e.bob * 0.45 + e.id) * 120 * slowMul * dt; e.x += -uy * sw; e.y += ux * sw; }
      }
      // stragglers circle for an opening once a wave drags on, so they drift past the rig's other guns
      // (all in the same direction, so they don't jam into each other; bosses at half speed)
      if (!e.latched && G.plan && G.plan.pushes.every((pp) => pp.done) && G.waveT > G.waveLen + 18 && dist < 520) {
        const cdir = G.wave % 2 ? 1 : -1;
        const cs = (d.boss ? 17 : 34) * dt;
        e.x += -uy * cs * cdir; e.y += ux * cs * cdir;
      }
      for (const b of G.field) {
        if (b.type !== 'barricade' || b.hp <= 0) continue;
        const bx = e.x - b.x;
        const by = e.y - b.y;
        const bd = Math.hypot(bx, by);
        const minD = 44 + d.r;
        if (bd >= minD) continue;
        // pushed back along its own path: it is stuck at the wall until the wall breaks
        const out = (minD - bd) * 0.9 + 0.5;
        const rr = Math.hypot(e.x, e.y) || 1;
        e.x += (e.x / rr) * out; e.y += (e.y / rr) * out;
        b.hp -= (d.bite || d.dmg * 0.4) * (d.boss ? 5 : 1.6) * dt * slowMul;
        b.hitT = 0.12;
        if (e.state === 'dash') { b.hp -= d.dmg * 3; e.state = 'move'; G.shake = Math.max(G.shake, 4); }
        if (b.lvl >= 3) { e.thornT = (e.thornT || 0) - dt; if (e.thornT <= 0) { e.thornT = 0.5; hitEnemy(e, 10); } }
        if (b.hp <= 0) { burst(b.x, b.y, 14, GFX.metalL, 160); smoke(b.x, b.y, 4); SFX('barrel'); addText(b.x, b.y - 30, 'WALL DOWN', P.danger, 14); }
      }
      if (e.hp <= 0) continue;
      if (dist <= SLOT_R + d.r * 0.45 && (d.kind === 'melee' || d.kind === 'charge')) {
        const la = angDiff(ang, rig.angle);
        if (d.bomb) { // a Fuse Tick reached the hull: it goes off
          dmgSrc = 'bomb'; impactAt(la, d.bomb, false);
          e.popped = true; tickBlast(e, 70, 0); e.hp = 0;
          G.shake = Math.max(G.shake, 9);
          continue;
        }
        // only 3 can cling to each quarter of the hull; the rest crowd just outside
        const near = G.enemies.filter((o) => o.latched && o.hp > 0 && Math.abs(angDiff(o.la, la)) < Math.PI / 4).length;
        if (near >= 3 && !d.boss) {
          const hold = SLOT_R + d.r + 16;
          e.x = Math.cos(ang) * hold; e.y = Math.sin(ang) * hold;
          if (e.state === 'dash') e.state = 'move';
          continue;
        }
        e.latched = true;
        if (hasMod('shrapnel')) { hitEnemy(e, 20 + ST() * 4); sparks(e.x, e.y, 5, P.gold); }
        e.la = la;
        e.ld = SLOT_R + d.r * 0.45;
        if (e.state === 'dash') { dmgSrc = 'ram'; impactAt(e.la, d.dmg, false); G.shake = Math.max(G.shake, 6); SFX('seismic'); }
        e.state = 'move';
      }
    }
    for (let i = 0; i < G.enemies.length; i++) {
      const a = G.enemies[i];
      if (a.latched || a.hp <= 0) continue;
      for (let j = i + 1; j < G.enemies.length; j++) {
        const b = G.enemies[j];
        if (b.latched || b.hp <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = (a.d.r + b.d.r) * 0.8;
        const dd = dx * dx + dy * dy;
        if (dd < min * min && dd > 0.01) {
          const dl = Math.sqrt(dd);
          const push = (min - dl) * 0.5;
          a.x -= (dx / dl) * push; a.y -= (dy / dl) * push;
          b.x += (dx / dl) * push; b.y += (dy / dl) * push;
        }
      }
    }
    G.enemies = G.enemies.filter((e) => e.hp > 0);
  }
  // Safety net against stalemates: once every pack has arrived and the wave drags on,
  // ranged enemies creep in, so even a short-range build can always finish the wave.
  function stopFor(e) {
    const d = e.d;
    if (!G.plan) return d.stop;
    const lastT = G.plan.pushes.length ? G.plan.pushes[G.plan.pushes.length - 1].t : 0;
    const late = G.plan.pushes.every((p) => p.done) ? Math.max(0, G.waveT - lastT - 8) : 0;
    // bosses creep in too (slower, and never closer than 200) so short-range builds can always reach them
    if (d.boss) return Math.max(235, d.stop - late * 6);
    return Math.max(235, d.stop - late * 14); // 235: in front of every slot cone (closer is a blind ring beside the slots)
  }
  function rangedAttack(e, ang) {
    const d = e.d;
    if (d.boss && G.weak) addWeak(e, 1.6);
    if (d.kind === 'spit') {
      e.atkT = 2.6;
      const a = ang + Math.PI;
      G.marks.push({ line: true, x: e.x, y: e.y, x2: e.x + Math.cos(a) * 70, y2: e.y + Math.sin(a) * 70, life: 0.45, max: 0.45, col: P.danger, thin: true,
        onDone: () => { if (G && e.hp > 0) { G.eshots.push({ x: e.x, y: e.y, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, dmg: d.dmg, r: 7, col: d.drain ? '#C77DFF' : P.danger, drain: d.drain || 0 }); SFX('pet'); } } });
    } else if (d.kind === 'mortar') {
      e.atkT = 3.4;
      const la = angDiff(ang, G.rig.angle) + rand(-0.25, 0.25);
      const a = G.rig.angle + la;
      const mx = Math.cos(a) * SLOT_R;
      const my = Math.sin(a) * SLOT_R;
      G.marks.push({ hit: e, x: mx, y: my, r: 40, life: 1.3, max: 1.3, col: P.danger,
        onDone: () => { if (!G) return; dmgSrc = 'mortar'; impactAt(angDiff(Math.atan2(my, mx), G.rig.angle), d.dmg, true); boom(mx, my, 40); } });
    } else if (d.kind === 'beam') {
      e.atkT = 3.6;
      G.marks.push({ hit: e, line: true, x: e.x, y: e.y, x2: Math.cos(ang) * SLOT_R, y2: Math.sin(ang) * SLOT_R, life: 1.0, max: 1.0, col: P.danger,
        onDone: () => {
          if (!G || e.hp <= 0) return;
          G.beams.push({ x1: e.x, y1: e.y, x2: Math.cos(ang) * SLOT_R, y2: Math.sin(ang) * SLOT_R, life: 0.2, max: 0.2, w: 7, enemy: true });
          dmgSrc = 'beam';
          impactAt(angDiff(ang, G.rig.angle), d.dmg, true);
          SFX('zap');
        } });
    } else if (d.kind === 'boss_warp') {
      // Quantum Herald: two beams at the hull, and every third attack it warps to another side
      e.atkT = 2.9;
      e.warpN = (e.warpN || 0) + 1;
      if (e.warpN % 3 === 0) {
        const na = ang + (Math.random() < 0.5 ? -1 : 1) * rand(1.6, 2.4);
        const dd = Math.hypot(e.x, e.y);
        const tx = Math.cos(na) * dd;
        const ty = Math.sin(na) * dd;
        e.atkT = 2.2;
        G.marks.push({ ring: true, x: tx, y: ty, r: 60, life: 1.0, max: 1.0, col: P.cool,
          onDone: () => {
            if (!G || e.hp <= 0) return;
            burst(e.x, e.y, 14, P.cool, 180);
            e.x = tx; e.y = ty;
            burst(tx, ty, 14, P.cool, 180);
            G.rings.push({ x: tx, y: ty, r: 10, maxR: 110, life: 0.45, max: 0.45, col: P.cool });
            G.shake = Math.max(G.shake, 6);
            SFX('dash');
            for (let k = 0; k < 2; k++) spawnEnemy('vortex_wisp', na + rand(-0.3, 0.3));
          } });
        return;
      }
      [-0.22, 0.22].forEach((off, k) => {
        const ba = ang + off;
        G.marks.push({ hit: e, line: true, x: e.x, y: e.y, x2: Math.cos(ba) * SLOT_R, y2: Math.sin(ba) * SLOT_R, life: 1.0 + k * 0.25, max: 1.0 + k * 0.25, col: P.danger,
          onDone: () => {
            if (!G || e.hp <= 0) return;
            G.beams.push({ x1: e.x, y1: e.y, x2: Math.cos(ba) * SLOT_R, y2: Math.sin(ba) * SLOT_R, life: 0.2, max: 0.2, w: 9, enemy: true });
            dmgSrc = 'herald';
            impactAt(angDiff(ba, G.rig.angle), d.dmg, true);
            SFX('zap');
          } });
      });
    } else if (d.kind === 'boss_fan') {
      e.atkT = 3.2;
      bossFan(e, 3);
    } else if (d.kind === 'boss_brood') {
      // The Brood Queen: lobs eggs between herself and the rig
      e.atkT = e.enraged ? 3.4 : 4.6;
      const n = e.enraged ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const a = ang + (k - (n - 1) / 2) * 0.55 + rand(-0.12, 0.12);
        const rr = rand(200, 250);
        const tx = Math.cos(a) * rr;
        const ty = Math.sin(a) * rr;
        G.marks.push({ ring: true, x: tx, y: ty, r: 22, life: 0.55 + k * 0.12, max: 0.55 + k * 0.12, col: '#F5D676',
          onDone: () => { if (!G || e.hp <= 0) return; const egg = spawnEnemy('brood_egg', a); egg.x = tx; egg.y = ty; sparks(tx, ty, 6, '#F5D676'); SFX('deploy'); } });
      }
    } else if (d.kind === 'boss_storm') {
      // Storm Titan: a sweep of lightning strikes along the hull, each one marked first
      e.atkT = e.enraged ? 2.1 : 2.8;
      stormStrikes(e, ang, e.enraged ? 4 : 3);
    } else if (d.kind === 'boss_phalanx') {
      // Bulwark Phalanx: two heavy shells either side of where it stands
      e.atkT = e.enraged ? 2.6 : 3.4;
      bossBarrage(e, [-0.35, 0.35], 44);
    } else if (d.kind === 'boss_colossus') {
      // The Core Colossus: cycles through the other bosses' tricks
      e.atkT = e.enraged ? 2.2 : 2.9;
      e.cyc = ((e.cyc === undefined ? -1 : e.cyc) + 1) % 4;
      if (e.cyc === 0) bossFan(e, 4);
      else if (e.cyc === 1) bossBarrage(e, e.enraged ? [-0.7, -0.23, 0.23, 0.7] : [-0.5, 0, 0.5], 40);
      else if (e.cyc === 2) stormStrikes(e, ang, e.enraged ? 5 : 4);
      else {
        // calls escorts and shifts to another side
        const esc = (G.roster || ROSTER)[Math.min(G.wave, WAVES)];
        for (let k = 0; k < 3; k++) spawnEnemy(esc[Math.floor(Math.random() * esc.length)], ang + rand(-0.5, 0.5));
        const na = ang + (Math.random() < 0.5 ? -1 : 1) * rand(1.4, 2.2);
        const dd = Math.hypot(e.x, e.y);
        const tx = Math.cos(na) * dd;
        const ty = Math.sin(na) * dd;
        G.marks.push({ ring: true, x: tx, y: ty, r: 70, life: 1.1, max: 1.1, col: P.cool,
          onDone: () => {
            if (!G || e.hp <= 0) return;
            burst(e.x, e.y, 16, P.danger, 200); e.x = tx; e.y = ty; burst(tx, ty, 16, P.danger, 200);
            G.rings.push({ x: tx, y: ty, r: 10, maxR: 130, life: 0.5, max: 0.5, col: P.danger });
            G.shake = Math.max(G.shake, 8); SFX('dash');
          } });
      }
    }
  }
  // a fan of fireballs at the rig (Pyroclast, Colossus); half-width k gives 2k+1 shots
  function bossFan(e, k) {
    G.marks.push({ ring: true, x: e.x, y: e.y, r: 70, life: 0.7, max: 0.7, col: P.danger,
      onDone: () => {
        if (!G || e.hp <= 0) return;
        const base = Math.atan2(-e.y, -e.x);
        for (let j = -k; j <= k; j++) {
          const a = base + j * (k > 3 ? 0.13 : 0.16);
          G.eshots.push({ x: e.x, y: e.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, dmg: e.d.dmg, r: 9, col: P.danger });
        }
        SFX('explode');
      } });
  }
  // shells onto red circles on the hull, offsets relative to the side facing the boss
  function bossBarrage(e, offs, r) {
    const base = angDiff(Math.atan2(e.y, e.x), G.rig.angle);
    offs.forEach((off, k) => {
      const a = G.rig.angle + base + off + rand(-0.08, 0.08);
      const mx = Math.cos(a) * SLOT_R;
      const my = Math.sin(a) * SLOT_R;
      const life = 1.25 + k * 0.18;
      G.marks.push({ hit: e, x: mx, y: my, r, life, max: life, col: P.danger,
        onDone: () => { if (!G) return; dmgSrc = e.d.kind === 'boss_colossus' ? 'colossus' : 'phalanx'; impactAt(angDiff(Math.atan2(my, mx), G.rig.angle), e.d.dmg, true); boom(mx, my, r); } });
    });
  }
  // lightning strikes swept along the hull (blue circles first)
  function stormStrikes(e, ang, n) {
    const base = angDiff(ang, G.rig.angle);
    const dir = e.tdir || 1;
    for (let k = 0; k < n; k++) {
      const a = G.rig.angle + base + dir * (k - (n - 1) / 2) * 0.48;
      const mx = Math.cos(a) * SLOT_R;
      const my = Math.sin(a) * SLOT_R;
      const life = 0.95 + k * 0.22;
      G.marks.push({ hit: e, x: mx, y: my, r: 34, life, max: life, col: P.cool,
        onDone: () => {
          if (!G || e.hp <= 0) return;
          G.beams.push({ x1: e.x, y1: e.y, x2: mx, y2: my, life: 0.18, max: 0.18, w: 6, enemy: true });
          G.rings.push({ x: mx, y: my, r: 6, maxR: 40, life: 0.25, max: 0.25, col: P.cool });
          dmgSrc = e.d.kind === 'boss_colossus' ? 'colossus' : 'storm';
          impactAt(angDiff(Math.atan2(my, mx), G.rig.angle), e.d.dmg, true);
          SFX('zap');
        } });
    }
  }
  // Bedrock Wyrm goes underground (it can't be hit while it tunnels)
  function wyrmDive(e) {
    e.latched = false; e.latchT = 0;
    e.state = 'under'; e.under = true;
    e.stateT = e.enraged ? 1.4 : 1.8;
    e.tdir = Math.random() < 0.5 ? -1 : 1;
    smoke(e.x, e.y, 8); burst(e.x, e.y, 12, GFX.metalL, 160);
    G.shake = Math.max(G.shake, 5); SFX('seismic');
  }

  // ---- Projectiles & effects --------------------------------------------------------------------------
  function updateProjectiles(dt) {
    G.shots.forEach((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      for (const e of G.enemies) {
        if (e.hp > 0 && (e.x - s.x) ** 2 + (e.y - s.y) ** 2 < (e.d.r + s.r) ** 2) {
          if (s.hit) { if (s.hit.has(e.id)) continue; s.hit.add(e.id); }
          hitEnemy(e, s.dmg);
          if (s.knock && !e.latched && !e.d.boss) { const ka = Math.atan2(e.y, e.x); e.x += Math.cos(ka) * s.knock; e.y += Math.sin(ka) * s.knock; }
          sparks(s.x, s.y, 3, P.shot);
          if (s.pierce > 0) { s.pierce--; continue; }
          s.life = 0;
          break;
        }
      }
    });
    G.shots = G.shots.filter((s) => s.life > 0);
    let rocketSfx = false;
    G.rockets.forEach((r) => {
      r.life -= dt;
      if (!r.tgt || r.tgt.hp <= 0) {
        let bd = 320;
        r.tgt = null;
        G.enemies.forEach((e) => { if (e.hp > 0) { const dd = Math.hypot(e.x - r.x, e.y - r.y); if (dd < bd) { bd = dd; r.tgt = e; } } });
      }
      if (r.tgt) r.a += clamp(angDiff(Math.atan2(r.tgt.y - r.y, r.tgt.x - r.x), r.a), -6 * dt, 6 * dt);
      r.sp = Math.min(540, r.sp + 700 * dt);
      r.x += Math.cos(r.a) * r.sp * dt;
      r.y += Math.sin(r.a) * r.sp * dt;
      if (Math.random() < 0.35) smoke(r.x - Math.cos(r.a) * 8, r.y - Math.sin(r.a) * 8, 1);
      let hit = r.life <= 0;
      if (!hit) for (const e of G.enemies) { if (e.hp > 0 && (e.x - r.x) ** 2 + (e.y - r.y) ** 2 < (e.d.r + 6) ** 2) { hit = true; break; } }
      if (!hit) return;
      r.dead = true;
      G.rings.push({ x: r.x, y: r.y, r: 4, maxR: r.aoe, life: 0.25, max: 0.25, col: P.gold });
      G.fx.push({ x: r.x, y: r.y, vx: 0, vy: 0, life: 0.14, max: 0.14, kind: 'flash', size: r.aoe * 1.1 });
      for (let k = 0; k < 3; k++) fire(r.x + rand(-10, 10), r.y + rand(-10, 10), rand(8, 13));
      G.enemies.forEach((e) => { if (e.hp > 0 && Math.hypot(e.x - r.x, e.y - r.y) < r.aoe + e.d.r) hitEnemy(e, r.dmg); });
      rocketSfx = true;
    });
    if (rocketSfx) SFX('explode');
    G.rockets = G.rockets.filter((r) => !r.dead);
    G.shells.forEach((s) => {
      s.t += dt;
      if (s.t >= s.dur) {
        boom(s.x1, s.y1, s.aoe);
        G.enemies.forEach((e) => { if (e.hp > 0 && Math.hypot(e.x - s.x1, e.y - s.y1) < s.aoe + e.d.r) hitEnemy(e, s.dmg); });
        SFX('explode');
        G.shake = Math.max(G.shake, 3);
      }
    });
    G.shells = G.shells.filter((s) => s.t < s.dur);
    G.sweeps.forEach((sw) => {
      sw.t += dt;
      const u = Math.min(1, sw.t / sw.dur);
      const a = sw.a0 + (sw.a1 - sw.a0) * u;
      const pos = slotWorld(sw.slot);
      const x2 = pos.x + Math.cos(a) * sw.range;
      const y2 = pos.y + Math.sin(a) * sw.range;
      G.beams.push({ x1: pos.x, y1: pos.y, x2, y2, life: 0.12, max: 0.12, w: sw.w });
      G.enemies.forEach((e) => { if (e.hp > 0 && !sw.hit.has(e.id) && segDist(e.x, e.y, pos.x, pos.y, x2, y2) < e.d.r + 10) { sw.hit.add(e.id); hitEnemy(e, sw.dmg, true); } });
    });
    G.sweeps = G.sweeps.filter((sw) => sw.t < sw.dur);
    updateOre(dt);
    G.eshots.forEach((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.hypot(s.x, s.y) <= SLOT_R + 6) {
        s.dead = true; dmgSrc = 'shot'; impactAt(angDiff(Math.atan2(s.y, s.x), G.rig.angle), s.dmg, true);
        if (s.drain && G.acorns > 0) { G.acorns = Math.max(0, G.acorns - s.drain); addText(s.x, s.y - 14, `-${s.drain} acorns`, '#C77DFF', 13); }
      }
    });
    G.eshots = G.eshots.filter((s) => !s.dead && Math.hypot(s.x, s.y) < spawnR + 200);
    G.marks.forEach((m) => { m.life -= m.rt ? (G.rdt || dt) : dt; if (m.life <= 0 && m.onDone) { const f = m.onDone; m.onDone = null; f(); } });
    G.marks = G.marks.filter((m) => m.life > 0);
    ['beams', 'zaps', 'rings'].forEach((k) => { G[k].forEach((b) => { b.life -= dt; }); G[k] = G[k].filter((b) => b.life > 0); });
    G.fx.forEach((f) => { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.9; f.vy *= 0.9; f.life -= dt; if (f.kind === 'smoke') f.vy -= 20 * dt; });
    G.fx = G.fx.filter((f) => f.life > 0);
    if (G.fx.length > 320) G.fx.splice(0, G.fx.length - 320); // busy moments: drop the oldest particles (phones run cooler)
    G.decals.forEach((dc) => { dc.life -= dt; });
    if (G.decals.length && G.decals[0].life <= 0) G.decals = G.decals.filter((dc) => dc.life > 0);
    G.texts.forEach((t) => { t.y -= (t.hand ? 9 : 26) * dt; t.life -= dt; });
    G.texts = G.texts.filter((t) => t.life > 0);
  }
  // ---- Acorns ------------------------------------------------------------------------------------
  // Tree's Company: no Photosynthesis. Acorns go in a wallet (G.acorns) and are spent at the stall between waves.
  function gainOre(n) {
    G.acorns = (G.acorns || 0) + Math.max(0, Math.round(n)); G.acornPop = 1;
  }
  const hasSiphon = () => G.slots.some((s) => s.part && s.part.type === 'magnet' && s.part.lvl >= 3);
  // ---- Salvage drops: glowing pickups pop up during waves, tap them before they fade for a bonus.
  // Grabbing several in a row builds a grab streak. The rare Scrap Shower rains coins to tap as fast as you can.
  const DROPS = {
    surge: { name: 'SURGE', txt: 'parts fire 40% faster', col: '#FFE070', rgb: '255,224,112', w: 3 },
    strike: { name: 'AIRSTRIKE', txt: '', col: '#FF8A5A', rgb: '255,138,90', w: 3 },
    freeze: { name: 'FREEZE', txt: 'everything stops', col: '#A8ECFF', rgb: '168,236,255', w: 2 },
    repair: { name: 'REPAIR', txt: '+12% hull', col: '#8FE3A8', rgb: '143,227,168', w: 2 },
    ore: { name: 'ORE', txt: '+12 ore', col: '#F7A8FF', rgb: '247,168,255', w: 3 },
    slowmo: { name: 'SLOW-MO', txt: '', col: '#C9B8FF', rgb: '201,184,255', w: 1 },
    jackpot: { name: 'JACKPOT', txt: '+1500 and +10 combo', col: '#FFD66B', rgb: '255,214,107', w: 0.6 },
    barrier: { name: 'BARRIER', txt: 'blocks the next 4 hits', col: '#8FE3FF', rgb: '143,227,255', w: 2 },
    chain: { name: 'CHAIN BOLT', txt: '', col: '#D8F6FF', rgb: '216,246,255', w: 2 },
    coolant: { name: 'COOLANT', txt: 'parts vented and boosted', col: '#7FD8FF', rgb: '127,216,255', w: 1.5 },
    vault: { name: 'VAULT', txt: '+15 ore and a bonus', col: '#FFC24B', rgb: '255,194,75', w: 1, taps: 3 },
    cache: { name: 'CACHE', txt: '+20 ore', col: '#FF9AE0', rgb: '255,154,224', w: 1, seq: 3 }
  };
  const SHOWER_N = 8;
  const dropR = () => 24 * wtx();
  function pickDrop() {
    const tot = Object.values(DROPS).reduce((a, d) => a + d.w, 0);
    let r = Math.random() * tot;
    for (const k of Object.keys(DROPS)) { r -= DROPS[k].w; if (r <= 0) return k; }
    return 'ore';
  }
  function spawnDrop(type, coin) {
    const a = rand(0, TAU);
    const r = coin ? rand(140, 320) : rand(170, 310);
    const D = DROPS[type] || {};
    const life = (coin ? 2.2 : type === 'jackpot' ? 2.4 : D.seq ? 4 : D.taps ? 3.8 : 3.4) * 1.2 * (hasMod('gloves') ? 1.5 : 1);
    if (D.seq) { // CACHE: three orbs, tap them in order 1, 2, 3
      const grp = G.uid++;
      for (let k = 0; k < D.seq; k++) {
        const ak = a + (k - 1) * rand(0.35, 0.6);
        const rk = r + rand(-50, 50);
        G.drops.push({ type, grp, seq: k + 1, x: Math.cos(ak) * rk, y: Math.sin(ak) * rk, t: 0, life, ph: rand(0, TAU) });
      }
      return;
    }
    const d = { type, coin: !!coin, x: Math.cos(a) * r, y: Math.sin(a) * r, t: 0, life, ph: rand(0, TAU), taps: D.taps ? Math.max(1, D.taps - (hasMod('gloves') ? 1 : 0)) : 0 };
    // some pickups drift round the rig, so you have to chase them
    if (!coin && !D.taps && Math.random() < 0.35) { d.mv = (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 0.6); d.life *= 1.15; }
    G.drops.push(d);
  }
  function startDrops() {
    G.drops = [];
    G.dropT = rand(4, 7);
    G.shower = null;
    G.showerAt = G.wave >= 2 && !G.tut && Math.random() < 0.3 ? rand(6, Math.max(7, G.plan.len * 0.6)) : null;
  }
  function updateDrops(dt) {
    if (G.tut) return;
    G.surgeT = Math.max(0, (G.surgeT || 0) - dt);
    G.drops.forEach((d) => {
      d.t += dt;
      d.hitT = Math.max(0, (d.hitT || 0) - dt);
      if (d.mv) { const rr = Math.hypot(d.x, d.y); const aa = Math.atan2(d.y, d.x) + d.mv * dt; d.x = Math.cos(aa) * rr; d.y = Math.sin(aa) * rr; }
    });
    G.drops = G.drops.filter((d) => {
      if (d.t < d.life) return true;
      sparks(d.x, d.y, 4, d.coin ? P.gold : DROPS[d.type].col);
      return false;
    });
    G.dropT -= dt;
    if (G.dropT <= 0) {
      G.dropT = rand(5.5, 8.5);
      if (G.drops.filter((d) => !d.coin && !d.seq).length < 2 && !G.drops.some((d) => d.seq)) {
        spawnDrop(pickDrop());
        SFX('ultReady');
        teachOnce('sitin_drop_taught', '<b>Tap the pickup</b> before it fades.');
      }
    }
    // Scrap Shower: coins rain in one after another, catch as many as you can
    if (G.showerAt && G.waveT >= G.showerAt) {
      G.showerAt = null;
      G.shower = { left: SHOWER_N, next: 0.4, caught: 0, done: false };
      banner('TAP THE COINS!', 'good');
      SFX('levelUp');
    }
    const sh = G.shower;
    if (sh && !sh.done) {
      if (sh.left > 0 && (sh.next -= dt) <= 0) { sh.left--; sh.next = 0.32; spawnDrop('coin', true); SFX('pickup'); }
      if (sh.left === 0 && !G.drops.some((d) => d.coin)) {
        sh.done = true;
        if (sh.caught >= SHOWER_N) {
          gainOre(Math.round(40 * (G.rigDef.odMul || 1)));
          addScore(1500);
          banner('PERFECT SHOWER!', 'good');
          G.zoomPunch = 0.05;
          SFX('levelUp');
        } else banner(`SHOWER ${sh.caught} / ${SHOWER_N}`, sh.caught >= SHOWER_N / 2 ? 'good' : '');
      }
    }
  }
  // tap test in screen space: generous radius so it's easy on phones
  function dropAtScreen(sx, sy) {
    let best = null;
    let bd = Infinity;
    (G.drops || []).forEach((d) => {
      const p = toScreen(d.x, d.y);
      const dd = Math.hypot(p.x - sx, p.y - sy);
      if (dd < Math.max(34, dropR() * VS() + 16) && dd < bd) { bd = dd; best = d; }
    });
    return best;
  }
  function grabDrop(d) {
    let i = G.drops.indexOf(d);
    if (i < 0) return false;
    // VAULT: tap it a few times to crack it open
    if (d.taps > 1) { d.taps--; d.hitT = 0.15; sparks(d.x, d.y, 6, DROPS[d.type].col); addText(d.x, d.y - 30, `${d.taps}`, DROPS[d.type].col, 16); SFX('hit'); return true; }
    // CACHE: only the next number in order can be taken
    if (d.seq) {
      const grp = G.drops.filter((o) => o.grp === d.grp).sort((a, b) => a.seq - b.seq);
      if (grp[0] !== d) { d.hitT = 0.25; SFX('click'); return true; }
      if (grp.length > 1) { G.drops.splice(i, 1); sparks(d.x, d.y, 8, DROPS.cache.col); addText(d.x, d.y - 24, `${d.seq}`, DROPS.cache.col, 18); SFX('pickup'); return true; }
    }
    i = G.drops.indexOf(d);
    G.drops.splice(i, 1);
    G.grabStreak = G.t - (G.lastGrab || -99) < 7 ? (G.grabStreak || 0) + 1 : 1;
    G.lastGrab = G.t;
    G.grabs = (G.grabs || 0) + 1;
    const k = Math.min(5, G.grabStreak);
    G.rings.push({ x: d.x, y: d.y, r: 8, maxR: 60, life: 0.35, max: 0.35, col: d.coin ? P.gold : DROPS[d.type].col });
    sparks(d.x, d.y, 12, d.coin ? P.gold : DROPS[d.type].col);
    if (d.coin) {
      G.shower.caught++;
      gainOre(2);
      addScore(60 * k);
      addText(d.x, d.y - 22, `+${G.shower.caught}`, P.gold, 16);
      SFX('pickup');
      return true;
    }
    addScore(100 * k);
    const D = DROPS[d.type];
    const w = G.wave;
    const grabEffect = (type, d, w) => {
    if (type === 'surge') G.surgeT = 5;
    else if (type === 'repair') G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * 0.12);
    else if (type === 'ore') gainOre(12);
    else if (type === 'slowmo') G.slowT = Math.max(G.slowT, 2.2);
    else if (type === 'barrier') G.barrier = 4;
    else if (type === 'coolant') G.slots.forEach((s) => { if (s.part) s.part.ventT = 4; });
    else if (type === 'cache') { gainOre(20); addScore(1000); }
    else if (type === 'chain') {
      let last = { x: d.x, y: d.y };
      const hitSet = new Set();
      for (let q = 0; q < 8; q++) {
        let nx = null;
        let bd = 420;
        G.enemies.forEach((e) => { if (e.hp > 0 && !hitSet.has(e) && !e.under) { const dd = Math.hypot(e.x - last.x, e.y - last.y); if (dd < bd) { bd = dd; nx = e; } } });
        if (!nx) break;
        hitSet.add(nx);
        G.beams.push({ x1: last.x, y1: last.y, x2: nx.x, y2: nx.y, life: 0.25, max: 0.25, w: 4 });
        hitEnemy(nx, 60 + ST() * 14);
        last = nx;
      }
      SFX('zap');
    } else if (type === 'vault') {
      gainOre(15);
      const bonus = ['surge', 'strike', 'freeze', 'repair', 'barrier'][Math.floor(Math.random() * 5)];
      addText(d.x, d.y - 44, `+ ${DROPS[bonus].name}`, DROPS[bonus].col, 15);
      grabEffect(bonus, d, w);
    }
    else if (type === 'jackpot') { addScore(1500); G.combo += 10; G.comboT = G.rigDef.comboWin || 1.6; G.comboPop = 1; G.zoomPunch = 0.05; }
    else if (type === 'freeze') {
      G.enemies.forEach((e) => {
        if (e.hp <= 0 || e.d.crate) return;
        e.slowT = 2.5; e.slowAmt = e.d.boss ? 0.5 : 0.95; e.frozen = true;
      });
      for (let q = 0; q < 2; q++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 420 + q * 120, life: 0.5, max: 0.5, col: P.cool });
    } else if (type === 'strike') {
      // bombs land on the thickest cluster of enemies
      let tgt = null;
      let bn = -1;
      G.enemies.forEach((e) => {
        if (e.hp <= 0 || e.spawnT < 0.3) return;
        const n = G.enemies.filter((o) => o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 110).length;
        if (n > bn) { bn = n; tgt = e; }
      });
      const cx = tgt ? tgt.x : d.x;
      const cy = tgt ? tgt.y : d.y;
      for (let q = 0; q < 6; q++) {
        const bx = cx + rand(-70, 70);
        const by = cy + rand(-70, 70);
        const life = 0.5 + q * 0.12;
        G.marks.push({ x: bx, y: by, r: 62, life, max: life, col: P.danger,
          onDone: () => { if (!G) return; boom(bx, by, 62); G.enemies.forEach((e) => { if (e.hp > 0 && Math.hypot(e.x - bx, e.y - by) < 62 + e.d.r) hitEnemy(e, 50 + w * 14); }); G.shake = Math.max(G.shake, 5); SFX('explode'); } });
      }
    }
    };
    grabEffect(d.type, d, w);
    addText(d.x, d.y - 26, `${D.name}${G.grabStreak > 1 ? `  ×${G.grabStreak}` : ''}`, D.col, 17);

    SFX(d.type === 'jackpot' ? 'levelUp' : 'buy');
    return true;
  }
  // ---- Skill actions (tap during the run) ----------------------------------------------------------
  // The rig turns itself; your hands are free for:
  //  - GOLD TARGETS (weak spots): a gold reticle locks onto an enemy and shrinks. Tap it for a crit; tap when the rings meet for PERFECT.
  //  - the TREE BEAT ring, 1-2-3-4 sequences, hard hats, clingers and pickups.
  const SK = {
    weakEvery: () => rand(0.9, 1.6) * (G.fever > 0 ? 0.5 : 1) * (hasMod('goldrush') ? 0.7 : 1),
    feverNeed: () => 8 - (hasMod('fevchip') ? 2 : 0) - (isRig('conductor') ? 3 : 0),
    feverLen: 7,
    weakLife: () => Math.max(1.2, 1.7 - ST() * 0.03),
    parryPerfect: () => 0.75 - (hasPerk('longsight') ? 0.1 : 0) - (hasMod('fork') ? 0.05 : 0),
    weakPerfect: () => (hasPerk('longsight') ? 0.5 : 0.62) - (hasMod('fork') ? 0.06 : 0),
    treeEvery: () => rand(7, 10), // gap between tree-beat rings
    treeLead: () => 1.5, // about how long the ring takes to close
    boostLen: (perfect) => (perfect ? 5 : 3) // seconds everything throws faster
  };
  function startSkill() {
    G.weak = [];
    G.seq = null; G.rhT = 8; G.boomers = [];
    G.fever = 0;
    try { window.RigMusic.setFever(false); } catch (e) { /* fine */ }
    G.weakT = 3;
    G.slots.forEach((s) => { if (s.part) s.part.ventT = 0; });
    G.tb = null; G.tbT = 5; G.boostT = 0;
    G.chart = null; G.drive = GROOVE ? 0.3 : 0; G.lands = [];
  }
  // TREE BEAT: now and then the tree glows with a closing gold ring. Tap the tree when the rings meet (on the beat)
  // and every thing in it throws faster for a few seconds. A tap at any other time is the usual shoo.
  function updateTreeBeat(dt) {
    G.boostT = Math.max(0, (G.boostT || 0) - dt);
    if (G.tb) {
      if (RT() > G.tb.at + RH.ok()) { G.tb = null; G.tbT = SK.treeEvery(); } // missed: no penalty, it comes round again
      return;
    }
    G.tbT = (G.tbT === undefined ? 5 : G.tbT) - dt;
    if (GROOVE && !(G.tut && !G.tut.free)) return; // the chart brings the tree's rings (the first run still uses this timer)
    if (G.tbT > 0 || G.seq || G.state !== 'playing' || !G.slots.some((s) => s.part) || (G.tut && !G.tut.free)) return;
    const at = freeBeat(beatAt(SK.treeLead()));
    G.tb = { t0: RT(), at };
    teachOnce('sitin_treebeat_taught', '<b>Tree glowing? Tap the tree</b> when the rings meet.');
  }
  // a tap on the tree: judged against the ring if one is closing, otherwise null (the caller shoos)
  function treeTap() {
    const tb = G.tb;
    if (!tb) return false;
    const off = tapT() - tb.at;
    if (off < -RH.ok()) return false; // far too early: treat it as a shoo, the ring stays
    learnTiming(off);
    const perfect = Math.abs(off) <= weakWin();
    rhGrade(perfect);
    if (G.tut && G.tut.step === 2) G.tut.done = true;
    G.tb = null; G.tbT = SK.treeEvery();
    G.boostT = Math.max(G.boostT || 0, SK.boostLen(perfect));
    G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: perfect ? 190 : 140, life: 0.4, max: 0.4, col: P.gold });
    sparks(0, 0, perfect ? 18 : 10, P.gold);
    addScore(perfect ? 150 : 70);
    skillOre(perfect ? 2 : 1, 0, -HULL_R, perfect ? 'PERFECT' : 'GOOD', P.gold);
    if (perfect) { if (!GROOVE) G.hitStop = Math.max(G.hitStop || 0, 0.05); perfectTap(0, 0); } else if (!GROOVE) feverMiss();
    driveTap(perfect);
    if (!tapLand(tb.at, 0, 0, perfect)) SFX(perfect ? 'crit' : 'deploy');
    return true;
  }
  function drawTreeBeat() {
    if (!G || !G.slots || G.state !== 'playing') return;
    const k = wtx();
    const r0 = HULL_R + 10;
    if (G.boostT > 0) { // boosted: a gold halo that breathes with the beat
      const a = Math.min(1, G.boostT / 0.6);
      ctx.save(); ctx.globalAlpha = 0.55 * a; ctx.strokeStyle = P.gold; ctx.lineWidth = 5 * k; ctx.setLineDash([10 * k, 8 * k]); ctx.lineDashOffset = -G.t * 60;
      ctx.beginPath(); ctx.arc(0, 0, r0 + 6 + beatPulse() * 6, 0, TAU); ctx.stroke(); ctx.restore();
    }
    if (GROOVE && !G.tut) { // the drive meter: 14 leaves round the canopy turn gold as your taps wind the tree up
      const n = 14; const lit = (G.drive || 0) * n; const rr = r0 + 20;
      ctx.save(); ctx.lineWidth = 1.4 * k; ctx.strokeStyle = GFX.ink;
      for (let j = 0; j < n; j++) {
        const a = -Math.PI / 2 + (j / n) * TAU; const on = clamp(lit - j, 0, 1);
        ctx.save(); ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr); ctx.rotate(a + Math.PI / 2);
        ctx.globalAlpha = 0.35 + 0.65 * on;
        ctx.beginPath(); ctx.ellipse(0, 0, 3.2 * k * (1 + 0.25 * on), 6 * k * (1 + 0.25 * on), 0, 0, TAU);
        ctx.fillStyle = on > 0.5 ? P.gold : '#FFFDF6'; ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    const tb = G.tb;
    const fing = G.tut && ((G.tut.step === 2 && tb) || G.tut.shoo); // the first run: a finger on the tree
    if (!tb) { if (fing) drawFinger(0, -6); return; }
    const now = RT();
    const u = clamp((now - tb.t0) / Math.max(0.3, tb.at - tb.t0), 0, 1);
    const hot = Math.abs(now - tb.at) <= weakWin();
    const ro = r0 * (1 + 1.3 * (1 - u));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; glow(0, 0, r0 * 2, '255,214,107', hot ? 0.55 : 0.3); ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 8 * k; ctx.beginPath(); ctx.arc(0, 0, r0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hot ? RW : P.gold; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(0, 0, r0, 0, TAU); ctx.stroke();
    if (!hot) { ctx.lineWidth = 3.5 * k; ctx.strokeStyle = P.gold; ctx.beginPath(); ctx.arc(0, 0, ro, 0, TAU); ctx.stroke(); }
    ctx.restore();
    tapCue(0, 0, r0, P.gold, hot, true);
    if (fing) drawFinger(0, -6);
  }
  function skillOre(n, x, y, label, col) {
    if (hasMod('funnel') && n > 0) n += 1;
    if (G.oddNow && n > 1) n += 1;
    if (G.fever > 0) n *= 2;
    gainOre(n);
    if (label) addText(x, y - 24, label, col || P.gold, 16);
  }
  // is this person actually on the screen (a margin inside the edges)? Gold targets never go to someone you can't see
  function onScreen(e, m = 30) { const p = toScreen(e.x, e.y); return p.x > m && p.x < W - m && p.y > m && p.y < H - m; }
  function onScreenZ(e, m, z) { const c = viewTarget(); const v = S * z; const x = c.x + e.x * v, y = c.y + e.y * v; return x > m && x < W - m && y > m && y < H - m; } // on screen at zoom z
  // one thing per beat: a new gold target or tree ring moves on to the next beat nobody else is landing on
  // (the user: "impossible to hit everything right because multiple things appear")
  function freeBeat(at) {
    const bl = beatLenS(); const gap = bl * Math.max(1, Math.ceil(0.4 / bl - 1e-6)); // whole beats of the song (half-beats landed on the off-beat "and")
    const taken = (t) => G.weak.some((w) => w.at != null && Math.abs(w.at - t) < gap * 0.9) || (G.tb && Math.abs(G.tb.at - t) < gap * 0.9) || (G.chart && G.chart.q.some((n) => Math.abs(n.at - t) < gap * 0.9));
    for (let k = 0; k < 8 && taken(at); k++) at += gap;
    return at;
  }
  function addWeak(e, life) {
    if (!e || !onScreen(e)) return;
    if (!e || e.hp <= 0 || G.weak.some((w) => w.e === e)) return;
    const a = rand(0, TAU);
    // rhythm: the rings meet exactly on a beat (at wp of the life); PERFECT is a short window around that moment
    const base = life || SK.weakLife();
    const wp = SK.weakPerfect();
    const at = freeBeat(beatAt(base * wp * 0.85)); // music-clock time of the beat the rings meet on (never one already taken)
    const L = Math.max(0.3, at - RT()) / wp;
    G.weak.push({ e, t: 0, t0: at - L * wp, at, life: L, ox: Math.cos(a) * e.d.r * 0.35, oy: Math.sin(a) * e.d.r * 0.35 });
  }
  // THE CHART: two bars at a time, from patterns of 8 beats ('x' a gold target, 'T' the tree, '.' rest), busier in
  // later waves. Every note is a whole beat of the song (fast songs: every other beat). Each target appears 3 beats
  // early and counts in (drawSkill's dots), so you can feel where the tap goes.
  const CHART = [
    // (the user, build #6: "make more tapping" twice; build #7: "I want more yellow circles": fewer tree-ring notes, fuller rows)
    ['x.x.x.x.', 'x.xxx.x.', 'xx.x.xx.', 'x.x.xxx.'],
    ['x.xxx.x.', 'xx.xxxT.', 'x.xxxxx.', 'xxx.x.xx'],
    ['xxx.xxx.', 'x.xxxxx.', 'xx.xxxx.', 'xxxx.xxT'],
    ['xxxxxxx.', 'xx.xxxxx', 'xxxxx.xx', 'xxx.xxxx']
  ];
  // how far into the late waves the run is: 0 up to wave 7, 1 by the last wave. Late waves ask for more tapping and
  // pay it back: busier phrases, a 4th target allowed, and the tree leans harder on drive (slower untapped, faster tapped).
  const lateT = () => clamp((Math.min(G.wave, WAVES) - 7) / (WAVES - 7), 0, 1);
  const chartUnit = () => { const bl = beatLenS(); return bl * Math.max(1, Math.ceil(0.4 / bl - 1e-6)); };
  const chartLead = () => Math.max(1.1, chartUnit() * 3);
  function chartPool(withTargets) {
    const all = G.enemies.filter((e) => e.hp > 0 && e.spawnT > 0.5 && !e.d.egg && !e.d.crate && !e.under && Math.hypot(e.x, e.y) < viewR * 0.8 && Math.hypot(e.x, e.y) > HULL_R + 30 && onScreen(e) && (withTargets || !G.weak.some((w) => w.e === e)));
    // phones zoom in: targets go to people inside the close view first, so the camera isn't pulled back to far-off ones
    // (only when nobody is that close does a target go further out, and the camera pulls back to show it)
    const zi = zoomIn(); if (zi === 1) return all;
    const close = all.filter((e) => onScreenZ(e, 40, zi));
    return close.length ? close : all;
  }
  function updateChart() {
    if (G.tut && !G.tut.free) return;
    const c = G.chart || (G.chart = { next: 0, q: [] });
    const rn = RT(); const u = chartUnit();
    if (!c.next || c.next < rn) c.next = barAt(chartLead() + 0.2);
    // plan the next phrase in time for its first count-in (none while a 1-2-3-4 is up or about to start)
    if (rn >= c.next - chartLead() - 0.3) {
      const soon = G.seq || (G.rhT !== undefined && G.rhT < u * 8); // a near-quiet phrase (two beats, then rest) lets the 1-2-3-4 in
      const lv = clamp((G.wave >= 7 ? 3 : G.wave >= 4 ? 2 : G.wave >= 2 ? 1 : 0) + (G.hz && G.hz.level ? 1 : 0), 0, 3);
      const pool = CHART.slice(0, lv + 1).flat();
      const pat = soon ? 'x.x.....' : pool[Math.floor(Math.random() * pool.length)];
      // rapid fire: in the busiest phrases a slow song's half-beats are used too (never closer than 0.28 s), every other phrase
      const half = beatLenS() / 2; const uu = !soon && lv >= 2 && half >= 0.28 && half < u && (c.rapid = !c.rapid) ? half : u;
      for (let i = 0; i < 8; i++) if (pat[i] !== '.') c.q.push({ at: c.next + i * uu, tree: pat[i] === 'T' });
      c.next += 8 * uu;
    }
    // bring each note in when its count-in starts; drop it if nobody is there to take it
    c.q = c.q.filter((n) => {
      if (rn < n.at - chartLead()) return true;
      if (n.at - rn < 0.45 || G.seq) return false;
      const treeNote = () => { if (!G.tb && G.slots.some((q) => q.part)) G.tb = { t0: rn, at: n.at }; return false; };
      if (n.tree) return treeNote();
      if (G.weak.length >= (G.wave >= 3 ? 6 : 4)) return false; // build #7: more gold targets on screen at once (was 4 / 3)
      let pool = chartPool();
      // build #7 ("more yellow circles"): everyone near already has a target, so one of them takes a second on another beat
      let second = false;
      if (!pool.length) { pool = chartPool(true).filter((e) => G.weak.filter((w) => w.e === e).length === 1 && G.weak.every((w) => w.e !== e || Math.abs(w.at - n.at) > 0.3)); second = pool.length > 0; }
      if (!pool.length) return treeNote(); // nobody in reach: the beat goes to the tree, so the rhythm never drops out
      // every now and again a target sits out on the person instead of the ring: reach out and tap them (the user asked
      // for tapping people back). At most one at a time, a few seconds apart, never in the first run's lessons.
      const far = !second && (G.reachT || 0) < rn && !G.weak.some((w) => w.reach) && Math.random() < 0.6 ? pool.filter((e) => Math.hypot(e.x, e.y) > TARGET_R + 40 && onScreen(e, 60)) : [];
      if (far.length) { G.reachT = rn + rand(2, 4); addWeakAt(far[Math.floor(Math.random() * far.length)], n.at, true); teachOnce('sitin_reach_taught', '<b>Some targets sit on the person.</b> Reach out and tap them.'); }
      else { pool.sort((a, b) => b.hp - a.hp); addWeakAt(pool[Math.floor(Math.random() * Math.min(pool.length, 4))], n.at, false, second); teachOnce('sitin_weak_taught', '<b>Tap the gold target</b> on the beat. The dots count you in.'); }
      return false;
    });
  }
  function addWeakAt(e, at, reach, second) {
    if (!e || e.hp <= 0 || (!second && G.weak.some((w) => w.e === e))) return;
    const a = rand(0, TAU); const wp = SK.weakPerfect();
    const L = Math.max(0.3, at - RT()) / wp;
    G.weak.push({ e, t: 0, t0: at - L * wp, at, life: L, end: at + RH.ok() + 0.08, chart: true, reach: !!reach, ox: Math.cos(a) * e.d.r * 0.35, oy: Math.sin(a) * e.d.r * 0.35 });
  }
  // DRIVE: good taps wind the tree up. It throws at 95% with nobody tapping and up to 150% at full drive (85% and 190%
  // by the last wave: lateT); every good
  // tap also sets off a volley from everything that throws. A meter of leaves round the canopy shows it.
  const driveRate = () => (GROOVE ? 0.95 - 0.1 * lateT() + (0.55 + 0.45 * lateT()) * (G.drive || 0) : 1);
  function driveTap(perfect) {
    if (!GROOVE) return;
    G.drive = Math.min(1, (G.drive || 0) + (perfect ? 0.16 : 0.1));
    // the volley: at most one every half second (the rhythm got busier, and a volley on every tap made Challenge easy)
    if (G.t - (G.volleyT || -9) < 0.5) return;
    G.volleyT = G.t;
    G.slots.forEach((s) => { const p = s.part; const d = p && PARTS[p.type]; if (d && d.dmg > 0 && d.range > 160) p.cd = Math.min(p.cd, rand(0, 0.07)); });
  }
  function updateSkill(dt) {
    if (!G.weak) return;
    if (GROOVE) { G.drive = Math.max(0, (G.drive || 0) - dt * 0.05); if (G.state === 'playing') updateChart(); }
    // weak spots
    const rn = RT();
    G.weak.forEach((w) => { w.t = w.t0 != null ? Math.max(0, rn - w.t0) : w.t + G.rdt; if (!w.buzzed && w.t / w.life >= SK.weakPerfect()) { w.buzzed = true; buzz(12); } });
    G.marks.forEach((m) => {
      if (!m.hit || !m.onDone || m.synced) return;
      m.synced = true; m.rt = true;
      const ub = (SK.parryPerfect() + 1) / 2;
      const tPerf = m.life - (1 - ub) * m.max;
      const tb = beatIn(Math.max(0.3, tPerf - beatLenS() / 2));
      m.life += tb - tPerf;
      if (m.life > m.max) m.max = m.life;
    });
    G.marks.forEach((m) => { if (m.hit && m.onDone && !m.buzzed && 1 - m.life / m.max >= SK.parryPerfect()) { m.buzzed = true; buzz(12); } });
    G.weak = G.weak.filter((w) => {
      if (w.e.hp > 0 && !w.e.under && w.t < w.life && !(w.end && rn > w.end)) return true;
      if (w.e.hp > 0 && w.t >= w.life) { G.weakStreak = 0; feverMiss(); }
      return false;
    });
    if (G.fever > 0) {
      G.fever -= dt;
      if (G.fever <= 0) {
        G.fever = 0; try { window.RigMusic.setFever(false); } catch (e) { /* fine */ }
        if (hasMod('finale')) { chainBlast(0, 0, 8, rhythmDmg(1.4)); for (let k = 0; k < 2; k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 320 + k * 120, life: 0.45 + k * 0.15, max: 0.45 + k * 0.15, col: P.gold }); G.shake = Math.max(G.shake, 6); }
      }
    }
    G.weakT -= dt;
    if (!GROOVE && G.weakT <= 0 && (!G.tut || G.tut.free)) { // the first run's lessons bring their own targets (GROOVE: the chart does this)
      G.weakT = SK.weakEvery();
      if (G.weak.length < 2 && !specialBusy()) { // up to 2 at once (spread round the ring by weakPos, each on its own beat), none during a special
        const pool = G.enemies.filter((e) => e.hp > 0 && e.spawnT > 0.5 && !e.d.egg && !e.d.crate && !e.under && Math.hypot(e.x, e.y) < viewR * 0.8 && Math.hypot(e.x, e.y) > HULL_R + 30 && onScreen(e));
        if (pool.length) {
          // prefer tougher enemies (they're worth it)
          pool.sort((a, b) => b.hp - a.hp);
          addWeak(pool[Math.floor(Math.random() * Math.min(pool.length, 4))]);
          teachOnce('sitin_weak_taught', '<b>Tap the gold target.</b> Rings meet = PERFECT.');
        }
      }
    }
    updateTreeBeat(dt);
    updateLands();
    G.slots.forEach((s) => { if (s.part) s.part.ventT = Math.max(0, (s.part.ventT || 0) - dt); }); // COOLANT boost
  }
  // fire-rate factor (COOLANT pickup, tree-beat boost, groove), used where parts count down their cooldown
  const heatRate = (p) => (p.ventT > 0 || G.boostT > 0 ? 1.5 : 1) * (G.fever > 0 ? 1.25 : 1) * driveRate();
  // Tree's Company: a gold target sits on a ring close around the tree, on the side its person is coming from (a dotted
  // line points at them), so one thumb near the middle reaches every target and your hand doesn't cover the fight.
  // If the person is already closer than the ring, the target sits on them. Targets on the same side are spread apart.
  const TARGET_R = 170;
  function weakPos(w) {
    const e = w.e;
    const d = Math.hypot(e.x, e.y);
    if (w.reach || d <= TARGET_R + 10) return { x: e.x + w.ox * 0.5, y: e.y + w.oy * 0.5 };
    let a = Math.atan2(e.y, e.x);
    const i = G.weak.indexOf(w);
    for (let j = 0; j < i; j++) { // keep a little gap between neighbouring targets
      const o = G.weak[j]; if (o.reach || Math.hypot(o.e.x, o.e.y) <= TARGET_R + 10) continue;
      const b = o._a === undefined ? Math.atan2(o.e.y, o.e.x) : o._a;
      const df = angDiff(a, b); if (Math.abs(df) < 0.5) a = b + (df >= 0 ? 0.5 : -0.5);
    }
    w._a = a;
    return { x: Math.cos(a) * TARGET_R, y: Math.sin(a) * TARGET_R };
  }
  function weakAtScreen(sx, sy) {
    let best = null;
    let bd = Infinity;
    (G.weak || []).forEach((w) => {
      const q = weakPos(w); const p = toScreen(q.x, q.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < 50 && d < bd) { bd = d; best = w; } // a generous, fixed-size hit area: the badge is the same size for everyone
    });
    return best;
  }
  // a PERFECT weak-spot hit chains a fresh target onto a nearby enemy
  function chainWeak(from) {
    if (G.weak.length >= 3) return;
    if (GROOVE && Math.random() < 0.5) return; // the chart is the main source now
    let best = null;
    let bd = 260;
    G.enemies.forEach((e) => {
      if (e === from || e.hp <= 0 || e.d.egg || e.d.crate || e.under || e.spawnT <= 0.5 || G.weak.some((w) => w.e === e)) return;
      const d = Math.hypot(e.x - from.x, e.y - from.y);
      if (d < bd && Math.hypot(e.x, e.y) < viewR * 0.85 && onScreen(e)) { bd = d; best = e; }
    });
    if (!best) return;
    if (GROOVE) addWeakAt(best, freeBeat(beatAt(chartLead()))); else addWeak(best, SK.weakLife() * 0.9);
    G.beams.push({ x1: from.x, y1: from.y, x2: best.x, y2: best.y, life: 0.18, max: 0.18, w: 3 });
  }
  // FLICK: tap a clinging enemy to knock it off the hull
  function clingerAtScreen(sx, sy) {
    let best = null;
    let bd = Infinity;
    G.enemies.forEach((e) => {
      if (!e.latched || e.hp <= 0 || e.d.boss) return;
      const p = toScreen(e.x, e.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(26, e.d.r * VS() + 14) && d < bd) { bd = d; best = e; }
    });
    return best;
  }
  function flickClinger(e) {
    const a = Math.atan2(e.y, e.x);
    const d = Math.hypot(e.x, e.y);
    e.latched = false;
    e.x = Math.cos(a) * (d + 120); e.y = Math.sin(a) * (d + 120);
    e.state = 'stun'; e.stateT = 1;
    G.rings.push({ x: e.x, y: e.y, r: 6, maxR: 40, life: 0.3, max: 0.3, col: P.cool });
    sparks(e.x, e.y, 8, P.cool);
    hitEnemy(e, (20 + ST() * 5) * (hasMod('spring') ? 3 : 1), true);
    G.flicks = (G.flicks || 0) + 1;
    addScore(40);
    if (G.flicks % 2 === 0) skillOre(1, e.x, e.y, 'FLICK! +1', P.cool);
    else addText(e.x, e.y - 20, 'FLICK!', P.cool, 15);
    SFX('deploy');
  }
  // TAP CUE: a bobbing arrow above a target, plus ripples when its PERFECT window is open
  // arrows that would sit on top of each other are drawn once per frame (the ripples still show)
  let cueAt = -1;
  const cueArrows = [];
  function tapCue(x, y, r, col, hot, arrow) {
    const k = wtx();
    if (G.tut && !G.tut.free) arrow = false; // the first run's finger points instead
    if (cueAt !== G.t) { cueAt = G.t; cueArrows.length = 0; }
    if (arrow) {
      const near = 46 / VS();
      if (cueArrows.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < near)) arrow = false;
      else cueArrows.push([x, y]);
    }
    ctx.save();
    if (hot) {
      for (let j = 0; j < 2; j++) {
        const ph = (G.t * 2.2 + j * 0.5) % 1;
        ctx.globalAlpha = (1 - ph) * 0.9;
        ctx.strokeStyle = col; ctx.lineWidth = 3 * k * (1 - ph * 0.5);
        ctx.beginPath(); ctx.arc(x, y, r * (1.05 + ph * 0.9), 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (arrow) {
      const bob = Math.abs(Math.sin(G.t * 7)) * 8 * k;
      const ay = y - r - 8 * k - bob;
      const s2 = 12 * k;
      ctx.beginPath(); ctx.moveTo(x - s2, ay - s2 * 1.1); ctx.lineTo(x + s2, ay - s2 * 1.1); ctx.lineTo(x, ay); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 4 * k; ctx.strokeStyle = GFX.ink; ctx.stroke();
      ctx.fillStyle = hot ? RW : col; ctx.fill();
    }
    ctx.restore();
  }
  // phone buzz when a PERFECT window opens (Android; ignored elsewhere)
  function buzz(ms) { if (calmFx || !navigator.vibrate || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; try { navigator.vibrate(ms); } catch (e) { /* fine */ } }


  function throwBoomer(p, pos, ta, st) {
    const evo = p.lvl >= 3;
    const angs = evo ? [ta - 0.22, ta + 0.22] : [ta];
    angs.forEach((a) => G.boomers.push({ ox: pos.x, oy: pos.y, a, R: st.range, t: 0, dur: 0.9, dmg: st.dmg, hitOut: new Set(), hitBack: new Set(), x: pos.x, y: pos.y, spin: 0 }));
    p.fireT = 0.3;
    SFX('dash');
  }
  function updateBoomers(dt) {
    if (!G.boomers || !G.boomers.length) return;
    G.boomers.forEach((b) => {
      b.t += dt;
      b.spin += dt * 22;
      const u = Math.min(1, b.t / b.dur);
      const out = u < 0.5;
      const k = Math.sin(u * Math.PI); // 0 → 1 → 0
      const side = Math.sin(u * TAU) * 0.18; // a slight curve
      const a = b.a + side;
      b.x = b.ox + Math.cos(a) * b.R * k;
      b.y = b.oy + Math.sin(a) * b.R * k;
      const set = out ? b.hitOut : b.hitBack;
      G.enemies.forEach((e) => {
        if (e.hp <= 0 || e.under || set.has(e)) return;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.d.r + 16) { set.add(e); hitEnemy(e, b.dmg); sparks(e.x, e.y, 3, '#FFFFFF'); }
      });
    });
    G.boomers = G.boomers.filter((b) => b.t < b.dur);
  }
  function drawBoomers() {
    (G.boomers || []).forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);
      ctx.beginPath(); ctx.moveTo(-14, -4); ctx.quadraticCurveTo(0, -12, 14, -4); ctx.lineTo(10, 1); ctx.quadraticCurveTo(0, -5, -10, 1); ctx.closePath();
      ctx.fillStyle = '#E8EEF6'; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    });
  }
  function fireRicochet(p, pos, tgt, st) {
    const evo = p.lvl >= 3;
    const n = (evo ? 6 : PARTS.ricochet.bounces) + 1;
    const hit = new Set();
    let cur = tgt;
    let px = pos.x;
    let py = pos.y;
    let dmg = st.dmg;
    const pts = [{ x: px, y: py }];
    for (let k = 0; k < n && cur; k++) {
      hit.add(cur);
      pts.push({ x: cur.x, y: cur.y });
      hitEnemy(cur, dmg);
      sparks(cur.x, cur.y, 3, '#FFE08A');
      dmg *= 1.25;
      px = cur.x; py = cur.y;
      let nx = null;
      let bd = 170;
      G.enemies.forEach((e) => { if (e.hp > 0 && !hit.has(e) && !e.under && !e.d.crate) { const d = Math.hypot(e.x - px, e.y - py); if (d < bd) { bd = d; nx = e; } } });
      cur = nx;
    }
    G.zaps.push({ pts, life: 0.18, max: 0.18, col: '#FFE08A', w: evo ? 4 : 3 });
    p.fireT = 0.15;
    muzzle(pos.x + Math.cos(pos.a) * 22, pos.y + Math.sin(pos.a) * 22, Math.atan2(tgt.y - pos.y, tgt.x - pos.x));
    SFX('shoot');
  }
  function fireRail(p, pos, st) {
    // the toughest enemy in the cone (not the closest)
    let best = null;
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.under || e.spawnT < 0.3 || e.d.crate) return;
      const dx = e.x - pos.x;
      const dy = e.y - pos.y;
      if (Math.hypot(dx, dy) > st.range + e.d.r || Math.abs(angDiff(Math.atan2(dy, dx), pos.a)) > st.arc) return;
      if (!best || e.hp > best.hp) best = e;
    });
    if (!best) { p.cd = 0.15; return; }
    const a = Math.atan2(best.y - pos.y, best.x - pos.x);
    p.aimA = a; p.aimT = 1;
    const x2 = pos.x + Math.cos(a) * st.range;
    const y2 = pos.y + Math.sin(a) * st.range;
    const evo = p.lvl >= 3;
    G.beams.push({ x1: pos.x, y1: pos.y, x2, y2, life: 0.3, max: 0.3, w: evo ? 14 : 8 });
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.under || segDist(e.x, e.y, pos.x, pos.y, x2, y2) > e.d.r + 8) return;
      if (evo && !e.d.boss && e.hp > st.dmg) { e.state = 'stun'; e.stateT = 0.6; }
      hitEnemy(e, st.dmg * (e.d.boss || e.elite ? 2 : 1), true);
    });
    G.shake = Math.max(G.shake, evo ? 5 : 3);
    p.fireT = 0.45;
    SFX('railgun');
  }
  function fireAcid(p, pos, st, slot) {
    if (p.cd > 0) return;
    const evo = p.lvl >= 3;
    let any = false;
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.spawnT < 0.3 || e.d.crate || e.under) return;
      const dx = e.x - pos.x;
      const dy = e.y - pos.y;
      const clinging = e.latched && Math.abs(angDiff(e.la, slot.ang)) <= Math.PI / 4 + 0.05;
      if (!clinging && (Math.hypot(dx, dy) > st.range + e.d.r || Math.abs(angDiff(Math.atan2(dy, dx), pos.a)) > st.arc)) return;
      any = true;
      e.acidUntil = G.t + 4;
      e.acidAmp = Math.max(e.acidAmp || 0, evo ? 0.4 : 0.25);
      hitEnemy(e, st.dmg);
      if (evo) G.enemies.forEach((o) => { if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 70 && !(o.acidUntil > G.t)) { o.acidUntil = G.t + 2.5; o.acidAmp = 0.25; } });
    });
    p.cd = any ? st.cd : 0.12;
    if (any) {
      p.fireT = 0.2;
      for (let k = 0; k < 3; k++) {
        const a = pos.a + rand(-st.arc, st.arc) * 0.7;
        const r = rand(20, st.range * 0.9);
        G.fx.push({ x: pos.x + Math.cos(a) * r, y: pos.y + Math.sin(a) * r, vx: 0, vy: 0, life: 0.35, max: 0.35, kind: 'flash', size: rand(10, 18), acid: true });
      }
    }
  }
  // RESONATOR: every PERFECT tap pulses a shockwave out of every Resonator
  function resoBlast(scale) {
    G.slots.forEach((s, i) => {
      const p = s.part;
      if (!p || p.type !== 'reso') return;
      const evo = p.lvl >= 3;
      const pos = slotWorld(i);
      const R = evo ? 280 : 200;
      const dmg = stats(p).dmg * (scale || 1);
      G.rings.push({ x: pos.x, y: pos.y, r: 12, maxR: R, life: 0.35, max: 0.35, col: '#C9A8FF' });
      G.enemies.forEach((e) => {
        if (e.hp <= 0 || e.under || Math.hypot(e.x - pos.x, e.y - pos.y) > R + e.d.r) return;
        if (evo && !e.d.boss && e.hp > dmg) { e.state = 'stun'; e.stateT = 0.4; }
        hitEnemy(e, dmg);
      });
      p.fireT = 0.3;
    });
  }
  // METRONOME: on every beat, its neighbours' reload ticks down extra (Conductor: everyone during Fever)
  function onBeat() {
    G.beatN = (G.beatN || 0) + 1;
    G.slots.forEach((s, i) => {
      const p = s.part;
      if (!p) return;
      if (p.type === 'reso' && p.lvl >= 3 && G.fever > 0 && G.beatN % 2 === 0) resoBlast(0.5);
      if (p.type !== 'metro') return;
      const evo = p.lvl >= 3;
      const cut = evo ? 0.45 : 0.15 + 0.07 * p.lvl;
      p.fireT = 0.15;
      nb(i).forEach((j) => { const q = G.slots[j] && G.slots[j].part; if (q && q.type !== 'metro' && q.cd > 0) { q.cd = Math.max(0, q.cd - cut * (q.cd > 1.5 ? 1.5 : 1)); q.flash = 0.12; } });
      if (evo && G.fever > 0) G.slots.forEach((o) => { if (o.part && o.part.type !== 'metro' && o.part.cd > 0) o.part.cd = Math.max(0, o.part.cd - 0.15); });
    });
  }
  function watchBeat() {
    if (!G.slots.some((s) => s.part && (s.part.type === 'metro' || s.part.type === 'reso'))) { G.lastPh = undefined; return; }
    let ph = 0;
    try { ph = heardPhase(); } catch (e) { return; }
    if (G.lastPh !== undefined && ph < G.lastPh - 0.5) onBeat();
    G.lastPh = ph;
  }
  // acid-soaked enemies get a green ring
  function drawAcid() {
    G.enemies.forEach((e) => {
      if (!(e.acidUntil > G.t) || e.hp <= 0 || e.under) return;
      ctx.save(); ctx.globalAlpha = 0.7; ctx.strokeStyle = '#9BE15D'; ctx.lineWidth = 2.5 * Math.min(2, wtx()); ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.d.r + 5, G.t * 2, G.t * 2 + TAU); ctx.stroke(); ctx.restore();
    });
  }
  // ---- Rhythm specials: tap sequences ------------------------------------------
  // One at a time, now and then (more taps, less 1-2-3-4: gold targets do most of the work). All judge against the beat clock.
  const RH = {
    every: () => (G.hz && G.hz.level ? rand(11, 16) : rand(14, 20)), // the Drum Season twist ('rush') halves it
    win: () => 0.17 * (hasPerk('longsight') ? 1.25 : 1) * (hasMod('fork') ? 1.2 : 1), // PERFECT: within this of the beat (was 0.14; the user wanted more forgiveness)
    ok: () => 0.36 // still a hit (was 0.3)
  };
  function specialBusy() { return !!G.seq; }
  function rhythmDmg(k) { return (25 + ST() * 10) * k; }
  function zapNearest(x, y, dmg, col) {
    let best = null;
    let bd = 1e9;
    G.enemies.forEach((e) => { if (e.hp > 0 && !e.under && !e.d.crate) { const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; best = e; } } });
    if (!best) return null;
    G.beams.push({ x1: x, y1: y, x2: best.x, y2: best.y, life: 0.16, max: 0.16, w: 5, col });
    sparks(best.x, best.y, 6, col || P.gold);
    hitEnemy(best, dmg, true);
    return best;
  }
  function chainBlast(x, y, n, dmg) {
    const hit = new Set();
    let cx = x;
    let cy = y;
    for (let k = 0; k < n; k++) {
      let best = null;
      let bd = 1e9;
      G.enemies.forEach((e) => { if (e.hp > 0 && !hit.has(e) && !e.under && !e.d.crate) { const d = Math.hypot(e.x - cx, e.y - cy); if (d < bd) { bd = d; best = e; } } });
      if (!best) break;
      hit.add(best);
      G.beams.push({ x1: cx, y1: cy, x2: best.x, y2: best.y, life: 0.22, max: 0.22, w: 6 });
      hitEnemy(best, dmg, true);
      sparks(best.x, best.y, 8, P.gold);
      cx = best.x; cy = best.y;
    }
  }
  function updateRhythm(dt) {
    if (!G.weak) return;
    G.rhT = (G.rhT === undefined ? 6 : G.rhT) - dt;
    if (G.rhT <= 0 && !specialBusy() && (!G.tut || G.tut.free) && !(GROOVE && (G.weak.length || G.tb || (G.chart && G.chart.q.length)))) {
      G.rhT = RH.every() * (G.event === 'rush' ? 0.5 : 1);
      startSeq(); // Tree's Company: 1-2-3-4 only (user, build #3: the other specials made the screen hard to read)
    }
    // tap sequence: notes that pass their beat untapped are misses
    if (G.seq) {
      const sq = G.seq;
      const n = sq.notes[sq.i];
      if (n && RT() > n.at + RH.ok()) { n.res = 'miss'; feverMiss(); sq.i++; sq.clean = false; }
      if (sq.i >= sq.notes.length) {
        if (sq.clean) { addText(0, overTree(), 'FULL COMBO!', P.gold, 20); chainBlast(0, 0, hasMod('encore') ? 10 : 6, rhythmDmg(1.6)); addScore(400); SFX('crit'); G.shake = Math.max(G.shake, 5); }
        G.seq = null;
      }
    }
  }
  // TAP SEQUENCE: 4 notes on an arc, one per beat
  function startSeq() {
    G.rhFlash = 1; try { window.RigMusic.fill(); } catch (e) { /* no music */ }
    const n = hasMod('encore') ? 5 : 4;
    const bl = beatLenG();
    const step = bl < 0.36 ? bl * 2 : bl; // fast tracks: every other beat
    const first = barAt(1.2); // the 1-2-3-4 starts on the first beat of a bar, like the song's phrases
    const a0 = rand(0, TAU);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const R = TARGET_R; // the same ring as the gold targets, within thumb reach of the tree
    const notes = [];
    for (let k = 0; k < n; k++) {
      const a = a0 + dir * k * 0.85;
      notes.push({ x: Math.cos(a) * R, y: Math.sin(a) * R, at: first + k * step, lead: step * 2, res: null });
    }
    G.seq = { notes, i: 0, clean: true };
    SFX('ultReady');
    teachOnce('sitin_seq_taught', '<b>Tap the numbers in order</b>, on the beat.');
  }
  function seqAtScreen(sx, sy) {
    if (!G.seq) return null;
    const n = G.seq.notes[G.seq.i];
    if (!n || RT() < n.at - n.lead) return null;
    const p = toScreen(n.x, n.y);
    return Math.hypot(p.x - sx, p.y - sy) < Math.max(50, 32 * wtx() * VS() + 22) ? n : null;
  }
  function hitSeq(n) {
    const sq = G.seq;
    const off = Math.abs(tapT() - n.at);
    learnTiming(tapT() - n.at);
    sq.i++;
    if (off > RH.ok()) { // way off the beat: counts as a miss
      n.res = 'miss'; sq.clean = false; feverMiss();
      addText(n.x, n.y - 16, tapT() < n.at ? 'EARLY' : 'LATE', P.danger, 13); SFX('click');
      return true;
    }
    const perfect = off <= RH.win();
    rhGrade(perfect);
    if (G.tut) G.tut.hits = (G.tut.hits || 0) + 1;
    n.res = perfect ? 'perfect' : 'hit';
    if (!perfect) sq.clean = false;
    G.rings.push({ x: n.x, y: n.y, r: 8, maxR: perfect ? 70 : 46, life: 0.3, max: 0.3, col: perfect ? P.gold : RW });
    sparks(n.x, n.y, perfect ? 12 : 6, P.gold);
    zapNearest(n.x, n.y, rhythmDmg(perfect ? 1.5 : 1), P.gold);
    addScore(perfect ? 100 : 40);
    skillOre(perfect ? 2 : 1, n.x, n.y, perfect ? 'PERFECT' : 'GOOD', perfect ? P.gold : RW); // near enough is GOOD (auto sync learns which way you lean)
    if (perfect) perfectTap(n.x, n.y);
    driveTap(perfect);
    if (!tapLand(n.at, n.x, n.y, perfect)) SFX(perfect ? 'crit' : 'hit');
    return true;
  }
  // a gold glow sweeps in from the screen edges when a rhythm special starts, so it's never missed
  function drawRhFlash() {
    if (!(G.rhFlash > 0)) return;
    G.rhFlash = Math.max(0, G.rhFlash - 1 / 40);
    const a = Math.sin(G.rhFlash * Math.PI) * (calmFx ? 0.25 : 0.45);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, 'rgba(255,214,107,0)'); g.addColorStop(1, `rgba(255,214,107,${a})`);
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function drawRhythm() {
    if (!G.weak) return;
    drawBoomers();
    drawAcid();
    if (G.tut && G.state === 'playing') { // the first run: a finger on the thing to tap
      const t = G.tut; const r = 24 * wtx();
      if (t.step === 1 && t.w && G.weak.includes(t.w)) { const p = weakPos(t.w); if (p.y > 0) drawFinger(p.x, p.y + r + 4, true); else drawFinger(p.x, p.y - r - 4); } // below the tree: point up from underneath, so the hand doesn't cover the tree
      const n = t.step === 3 && G.seq && G.seq.notes[G.seq.i];
      if (n && RT() > n.at - n.lead - 0.6) drawFinger(n.x, n.y - r * 1.25 - 4);
    }
    const k = wtx() * 1.25; // rhythm targets are drawn big so they're easy to see and hit
    // tap sequence
    if (G.seq) {
      const sq = G.seq;
      sq.notes.forEach((n, i) => {
        if (n.res === 'miss' || n.res === 'perfect' || n.res === 'hit') return;
        const until = n.at - RT();
        if (until > n.lead + 0.6) return;
        const active = i === sq.i;
        const r = 24 * k;
        const u = clamp(1 - until / n.lead, 0, 1);
        ctx.save();
        ctx.globalAlpha = active ? 1 : 0.45;
        ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, TAU); ctx.fillStyle = '#2A2420'; ctx.fill();
        ctx.lineWidth = 3.5 * k; ctx.strokeStyle = P.gold; ctx.stroke();
        ctx.font = `700 ${Math.round(r * 1.3)}px 'Big Shoulders Stencil Display', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = r * 0.15; ctx.strokeStyle = GFX.ink; ctx.strokeText(String(i + 1), n.x, n.y + 2); ctx.fillStyle = P.gold; ctx.fillText(String(i + 1), n.x, n.y + 2);
        if (active && until > -0.05) { // approach ring lands on the beat
          ctx.globalAlpha = 0.9; ctx.lineWidth = 3 * k; ctx.strokeStyle = RW;
          ctx.beginPath(); ctx.arc(n.x, n.y, r * (1 + 1.8 * (1 - u)), 0, TAU); ctx.stroke();
        }
        ctx.restore();
        if (i + 1 < sq.notes.length && i >= sq.i) { // dotted path to the next note
          const m = sq.notes[i + 1];
          ctx.save(); ctx.setLineDash([4 * k, 6 * k]); ctx.strokeStyle = 'rgba(255,214,107,0.5)'; ctx.lineWidth = 2 * k;
          ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke(); ctx.restore();
        }
        if (active) tapCue(n.x, n.y, r, P.gold, Math.abs(until) <= RH.win() * 1.5, true);
      });
    }
  }
  const weakWin = () => Math.max(0.19, RH.win() * 1.3); // ± seconds around the beat that count as PERFECT (0.22 s)
  function hitWeak(w) {
    const i = G.weak.indexOf(w);
    if (i < 0) return false;
    G.weak.splice(i, 1);
    if (G.tut && G.tut.step === 1) G.tut.done = true;
    const e = w.e;
    const off = w.at != null ? tapT() - w.at : w.t - SK.weakPerfect() * w.life; // seconds from the beat the rings meet on
    learnTiming(off);
    const perfect = Math.abs(off) <= weakWin();
    rhGrade(perfect);
    G.weakStreak = (G.weakStreak || 0) + 1;
    G.weakHits = (G.weakHits || 0) + 1;
    const dmg = (e.d.boss ? e.maxHp * (perfect ? 0.08 : 0.04) * (GROOVE ? 1.3 : 1) : Math.max(30, e.maxHp * (perfect ? 0.9 : 0.65))) * (hasMod('hollow') ? 1.5 : 1) * (G.hz.weak || 1) * (isRig('navigator') ? 1.3 : 1); // the Redwood's gold targets hit 30% harder
    const wp0 = weakPos(w); const x = wp0.x; const y = wp0.y;
    G.rings.push({ x, y, r: 6, maxR: perfect ? 80 : 50, life: 0.35, max: 0.35, col: P.gold });
    if (Math.hypot(e.x - x, e.y - y) > 20) G.zaps.push({ pts: [{ x, y }, { x: e.x, y: e.y }], life: 0.18, max: 0.18, col: P.gold, w: perfect ? 3 : 2 }); // the hit flies out to its person
    sparks(x, y, perfect ? 16 : 9, P.gold);
    if (!e.d.boss && e.hp > dmg) { e.state = 'stun'; e.stateT = perfect ? 0.8 : 0.4; }
    hitEnemy(e, dmg, true);
    addScore((perfect ? 120 : 60) * Math.min(5, G.weakStreak));
    skillOre((perfect ? 3 : 1) + (w.reach ? 1 : 0), x, y, perfect ? 'PERFECT' : 'GOOD', P.gold);
    if (perfect) { if (!GROOVE) G.hitStop = Math.max(G.hitStop, 0.05); perfectTap(x, y); chainWeak(e); if (hasMod('chain2')) chainWeak(e); }
    driveTap(perfect);
    if (!tapLand(w.at, x, y, perfect)) SFX(perfect ? 'crit' : 'hit');
    return true;
  }
  function drawSkill() {
    if (!G.weak) return;
    const bp = G.state === 'playing' ? beatPulse() : 0;
    if (bp > 0.02 && !calmFx) { // the rig breathes with the beat
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, HULL_R * 1.9, G.fever > 0 ? '255,214,107' : '143,227,255', 0.16 * bp);
      ctx.restore();
    }
    if (G.barrier > 0) { // BARRIER pickup: a dashed bubble, one segment per hit left
      ctx.save();
      ctx.strokeStyle = '#8FE3FF'; ctx.lineWidth = 4; ctx.globalAlpha = 0.75;
      for (let k = 0; k < G.barrier; k++) { const a0 = G.t * 0.8 + (k / 4) * TAU; ctx.beginPath(); ctx.arc(0, 0, SLOT_R + 38, a0, a0 + TAU / 4 - 0.25); ctx.stroke(); }
      ctx.restore();
    }
    // weak-spot reticles: an outer ring closes in on the inner one; when they meet it's PERFECT
    G.weak.forEach((w) => {
      const e = w.e;
      const wq = weakPos(w); const x = wq.x; const y = wq.y;
      const u = w.t / w.life;
      const k = wtx();
      const r0 = 24 * k * (1 + 0.1 * bp);
      if (Math.hypot(e.x - x, e.y - y) > 30) { // a dotted line out to the person this target is for
        ctx.save(); ctx.strokeStyle = 'rgba(201,140,20,0.55)'; ctx.lineWidth = 2 * k; ctx.setLineDash([3 * k, 6 * k]);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(e.x, e.y); ctx.stroke(); ctx.restore();
        ctx.save(); ctx.strokeStyle = P.gold; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.arc(e.x, e.y, e.d.r * 1.1, 0, TAU); ctx.stroke(); ctx.restore();
      }
      const wp = SK.weakPerfect();
      const ro = r0 * (1 + 1.6 * Math.max(0, 1 - u / wp));
      const hot = Math.abs(w.t - wp * w.life) <= weakWin(); // white = PERFECT right now (rings meet on the beat)
      const late = w.t - wp * w.life > weakWin();
      if (late) ctx.globalAlpha = 0.55;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(x, y, r0 * 2.2, '255,214,107', hot ? 0.55 : 0.3);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 7 * k;
      ctx.beginPath(); ctx.arc(x, y, r0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = hot ? RW : P.gold; ctx.lineWidth = 3.5 * k;
      ctx.beginPath(); ctx.arc(x, y, r0, 0, TAU); ctx.stroke();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + G.t * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0 * 0.4, y + Math.sin(a) * r0 * 0.4); ctx.lineTo(x + Math.cos(a) * r0 * 0.85, y + Math.sin(a) * r0 * 0.85); ctx.stroke(); }
      if (!hot) { ctx.globalAlpha = 0.9; ctx.lineWidth = 3 * k; ctx.strokeStyle = P.gold; ctx.beginPath(); ctx.arc(x, y, ro, 0, TAU); ctx.stroke(); }
      ctx.restore();
      tapCue(x, y, r0, P.gold, hot, true);
      if (w.chart) { // count-in: three dots light up one per beat; the beat after the third is the tap
        const left = (w.at - RT()) / chartUnit();
        const dr = 4.2 * k; const gap2 = 12 * k; const dy = y - r0 - 13 * k;
        ctx.save(); ctx.lineWidth = 1.8 * k; ctx.strokeStyle = GFX.ink;
        for (let j = 0; j < 3; j++) {
          const lit = left <= 3 - j; const fresh = lit && left > 2 - j; // the dot that just lit swells for a moment
          const pop = fresh ? 1 + 0.5 * clamp(1 - (3 - j - left) * 4, 0, 1) : 1;
          ctx.beginPath(); ctx.arc(x + (j - 1) * gap2, dy, dr * pop, 0, TAU);
          ctx.fillStyle = lit ? (hot ? GFX.ink : P.gold) : '#FFFDF6'; ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    });
  }
  function dropOre(e) {
    let n = (e.d.boss ? 14 : (e.d.r >= 19 ? 2 : 1)) * (e.elite ? 2 : 1) * 0.5 * (G.event === 'gold' || e.giant ? 2 : 1);
    n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    const om = (G.site.oreMul || 1) * G.mods.ore;
    if (om !== 1) n = Math.floor(n * om + (Math.random() < (n * om) % 1 ? 1 : 0));
    let bonus = 0;
    G.slots.forEach((s) => { if (s.part && s.part.type === 'magnet') bonus += ((s.part.lvl >= 3 ? 0.6 : s.part.lvl * 0.2) * (specVal('magnet', 'magnet2') ? 1.5 : 1)); }); // Tree's Company: acorns are money now, so the jar pays less
    n += Math.floor(bonus) + (Math.random() < bonus % 1 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = rand(0, TAU);
      const v = rand(60, 170);
      G.ore.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, rot: rand(0, TAU) });
    }
  }
  let oreSfxT = 0;
  function updateOre(dt) {
    oreSfxT -= dt;
    G.ore.forEach((o) => {
      o.t += dt;
      o.rot += dt * 6;
      if (o.t < 0.45) { o.x += o.vx * dt; o.y += o.vy * dt; const k = Math.pow(0.02, dt); o.vx *= k; o.vy *= k; return; }
      const d = Math.hypot(o.x, o.y) || 1;
      const sp = 220 + (o.t - 0.45) * 1400;
      if (d < 40 || sp * dt >= d) { o.dead = true; collectOre(); return; }
      o.x -= (o.x / d) * sp * dt;
      o.y -= (o.y / d) * sp * dt;
    });
    G.ore = G.ore.filter((o) => !o.dead);
  }
  function collectOre() {
    gainOre(1); if (hasSiphon()) G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 0.6); if (oreSfxT <= 0) { SFX('pickup'); oreSfxT = 0.05; }
  }
  // boss death throes: the wreck shudders and pops with chain blasts, then goes up in one big gold blast
  function startWreck(e) {
    const w = Object.assign({}, e, { latched: false, kx: 0, ky: 0, flash: 0 });
    G.wreck = { e: w, t: 0, dur: calmFx ? 1.0 : 1.5, popT: 0.05 };
    G.slowT = Math.max(G.slowT, 0.6);
  }
  function updateWreck(dt) {
    const k = G.wreck; if (!k) return;
    const e = k.e; const r = e.d.r;
    k.t += dt;
    const u = k.t / k.dur;
    const j = (2 + u * 6) * (calmFx ? 0.4 : 1);
    e.kx = rand(-j, j); e.ky = rand(-j, j);
    e.flash = Math.max(0, (e.flash || 0) - dt);
    k.popT -= dt;
    if (k.popT <= 0) { // the pops come faster as it falls apart
      k.popT = 0.2 - u * 0.13;
      const a = rand(0, TAU); const d = rand(0.2, 0.95) * r;
      const x = e.x + Math.cos(a) * d; const y = e.y + Math.sin(a) * d;
      G.fx.push({ x, y, vx: 0, vy: 0, life: 0.14, max: 0.14, kind: 'flash', size: r * rand(0.7, 1.1) });
      for (let q = 0; q < 3; q++) fire(x + rand(-8, 8), y + rand(-8, 8), rand(r * 0.25, r * 0.42));
      sparks(x, y, 6, P.gold);
      burst(x, y, 4, GFX.rock, 160);
      smoke(x, y, 2);
      e.flash = 0.06;
      G.shake = Math.max(G.shake, 4 + u * 5);
      SFX('explode');
    }
    if (k.t >= k.dur) { // the big one
      G.wreck = null;
      const x = e.x; const y = e.y;
      G.fx.push({ x, y, vx: 0, vy: 0, life: 0.35, max: 0.35, kind: 'flash', size: r * 5 });
      G.fx.push({ x, y, vx: 0, vy: 0, life: 1.1, max: 1.1, kind: 'rays', size: r * 6, a0: rand(0, TAU) });
      G.rings.push({ x, y, r: r, maxR: r * 7, life: 0.55, max: 0.55, col: '#FFFFFF' });
      G.rings.push({ x, y, r: r * 0.5, maxR: r * 4.5, life: 0.8, max: 0.8, col: P.gold });
      for (let q = 0; q < 16; q++) fire(x + rand(-r, r) * 0.8, y + rand(-r, r) * 0.8, rand(r * 0.35, r * 0.65));
      burst(x, y, 46, P.gold, 320);
      burst(x, y, 22, GFX.rock, 240);
      sparks(x, y, 24, '#FFF6D2');
      smoke(x, y, 10);
      decal(x, y, r * 2.2, 'scorch');
      G.shake = Math.max(G.shake, 18); G.zoomPunch = 0.1; G.hitStop = 0.12;
      SFX('barrel');
      banner('BOSS DOWN', 'good');
      const line = THEME.quips && THEME.quips.boss && THEME.quips.boss[e.type];
      if (line) noteText(0, HULL_R + 125, line, 2.6);
      G.cheerUntil = G.t + 1.4;
      try { window.RigMusic.cheer('boss'); } catch (err) { /* no music */ }
    }
  }
  function burst(x, y, n, col, sp = 140) {
    for (let k = 0; k < n; k++) {
      const a = rand(0, TAU);
      const v = rand(sp * 0.3, sp);
      G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.55), max: 0.55, col, size: rand(2, 4.5), kind: 'chip' });
    }
  }
  // Tree's Company: ink impact marks (drawn with normal blending, so they read on white paper). At most 14 at once.
  const inkCount = () => { let n = 0; for (const f of G.fx) if (f.kind === 'pow' || f.kind === 'tick') n++; return n; };
  function inkPow(x, y, size, life) { // a spiky hand-drawn star that pops out and fades (knock-outs)
    if (inkCount() >= 14) return;
    G.fx.push({ x, y, vx: 0, vy: 0, life, max: life, kind: 'pow', size, rot: rand(0, TAU) });
  }
  function inkTick(e, big) { // three short strokes on the side the hit came from
    if (inkCount() >= 14) return;
    const a = Math.atan2(-e.y, -e.x); // towards the tree
    G.fx.push({ x: e.x + Math.cos(a) * e.d.r * 0.7, y: e.y + Math.sin(a) * e.d.r * 0.7 - e.d.r * 0.4, vx: 0, vy: 0, life: 0.14, max: 0.14, kind: 'tick', size: e.d.r * (big ? 1.25 : 0.9), rot: a });
  }
  function sparks(x, y, n, col) {
    for (let k = 0; k < n; k++) {
      const a = rand(0, TAU);
      G.fx.push({ x, y, vx: Math.cos(a) * rand(60, 200), vy: Math.sin(a) * rand(60, 200), life: rand(0.12, 0.28), max: 0.28, col, size: 2, kind: 'spark' });
    }
  }
  function smoke(x, y, n) {
    for (let k = 0; k < n; k++) G.fx.push({ x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-20, 20), vy: rand(-30, -5), life: rand(0.5, 1), max: 1, col: '#D8D4C8', size: rand(6, 12), kind: 'smoke' });
  }
  function boom(x, y, r) {
    G.rings.push({ x, y, r: 6, maxR: r, life: 0.35, max: 0.35, col: P.gold });
    G.fx.push({ x, y, vx: 0, vy: 0, life: 0.2, max: 0.2, kind: 'flash', size: r * 1.3 });
    for (let k = 0; k < 7; k++) fire(x + rand(-r, r) * 0.35, y + rand(-r, r) * 0.35, rand(r * 0.18, r * 0.32));
    burst(x, y, 12, P.gold, 180);
    smoke(x, y, 5);
    decal(x, y, r * 0.7, 'scorch');
  }
  function fire(x, y, size) { G.fx.push({ x, y, vx: rand(-40, 40), vy: rand(-60, 10), life: rand(0.3, 0.55), max: 0.55, kind: 'fire', size }); }
  function decal(x, y, r, kind) {
    G.decals.push({ x, y, r, kind, rot: rand(0, TAU), life: 6, max: 6 });
    if (G.decals.length > 80) G.decals.shift();
  }
  function muzzle(x, y, a) {
    G.fx.push({ x, y, vx: 0, vy: 0, life: 0.07, max: 0.07, kind: 'flash', size: 16 });
    for (let k = 0; k < 3; k++) {
      const s = a + rand(-0.3, 0.3);
      G.fx.push({ x, y, vx: Math.cos(s) * rand(120, 240), vy: Math.sin(s) * rand(120, 240), life: 0.12, max: 0.12, col: P.shot, size: 2.4, kind: 'spark' });
    }
  }
  const overTree = () => -Math.max(HULL_R + 125, 110 / VS()); // a spot clear above the canopy (on a zoomed-out phone the 3D canopy covers a lot more)
  function addText(x, y, text, col, size = 13, life = 1.0) { G.texts.push({ x, y, text, col, size, life, max: life, rot: rand(-0.05, 0.05) }); }
  function damageNumber(e, n, crit) {
    return; // Tree's Company: no damage numbers (fewer words on screen); the hit squash and flash say it // calm pass (PC build #8): only big hits get a number; the rest was a cloud of digits around the rig
    const t = e.dmgText;
    if (t && t.life > 0.5 && G.texts.includes(t)) {
      t.val += n; t.crit = t.crit || crit; t.text = `${t.val}${t.crit ? '!' : ''}`; t.life = 0.8; t.x = e.x; t.y = e.y - e.d.r - 8;
      t.size = Math.min(20, 12 + Math.log2(1 + t.val / 20));
      return;
    }
    const nt = { x: e.x, y: e.y - e.d.r - 8, text: `${n}${crit ? '!' : ''}`, col: crit ? P.gold : P.label, size: 12, life: 0.8, max: 0.8, val: n, crit, dmg: true };
    G.texts.push(nt);
    e.dmgText = nt;
    // fewer damage numbers at once on small screens, so tap targets stay easy to see
    const cap = innerWidth < 640 ? 3 : 8;
    if (G.texts.filter((q) => q.dmg).length > cap) G.texts.splice(G.texts.findIndex((q) => q.dmg), 1);
    if (G.texts.length > 40) G.texts.shift();
  }

  // ---- Coach (guided first run) --------------------------------------------------------------------------
  let coachTimer = null;
  function coach(html, secs = 0, tut = false) {
    const el = $('coach');
    el.innerHTML = tut ? `<span class="tut-line">${html}</span><button class="tut-skip" type="button">Skip</button>` : html;
    el.classList.toggle('tut', tut);
    el.classList.remove('hidden');
    clearTimeout(bannerTimer); $('hud-banner').classList.add('hidden');
    // during the reward / placing screens the bottom is busy, so tips sit at the top
    el.classList.toggle('top', !!G && G.state === 'reward');
    stackCoach();
    void el.offsetWidth;
    clearTimeout(coachTimer);
    if (secs) coachTimer = setTimeout(() => el.classList.add('hidden'), secs * 1000);
  }
  // a tip at the top never sits on an unlock pop-up: it moves just below it
  function stackCoach() {
    const el = $('coach'); const t = $('toast');
    if (el.classList.contains('top') && !t.classList.contains('hidden')) el.style.top = `${Math.round(t.getBoundingClientRect().bottom + 8)}px`;
    else el.style.top = '';
  }
  function hideCoach() { clearTimeout(coachTimer); $('coach').classList.add('hidden'); }
  // ---- The first run (G.tut): one thing at a time, learnt by doing, very few words -----------------------
  // Steps: 0 the tree throws by itself · 1 one gold target · 2 the tree's own ring · 3 one 1-2-3-4 · 4 free play
  // (with a shoo prompt if someone clings on). Each step waits until the player has done it; the wave can't end
  // before step 4. Then the first break: the fork (only the stall can be picked) and enough acorns for one thing.
  // A pointing ink finger (drawFinger) bobs on the beat over whatever to tap. "Skip" sits in the prompt.
  const TUT_SAY = {
    throws: 'The tree throws by itself.',
    target: 'Tap when the rings meet.',
    tree: 'Tap the tree on the beat.',
    seq: 'Tap 1, 2, 3, 4 on the beat.',
    free: 'That’s the job.',
    shoo: 'Tap the tree to shoo them.',
    fork: 'Pick where the break goes.',
    stall: 'Tap a thing to buy it.',
    go: 'Now tap Next wave.'
  };
  function tutSay(k) {
    if (!G || !G.tut) return;
    G.tut.said = k; coach(TUT_SAY[k], 0, true);
    tutPlace();
  }
  // during the break the prompt sits just above the notebook page (render calls this while the page settles)
  function tutPlace() {
    const rp = G && G.tut && G.state === 'reward' && document.querySelector('#reward:not(.hidden) .reward-panel');
    const el = $('coach');
    if (!rp || el.classList.contains('hidden')) return;
    const top = `${Math.max(56, Math.round(rp.getBoundingClientRect().top - el.offsetHeight - 14))}px`;
    if (el.style.top !== top) el.style.top = top;
  }
  function tutQuiet() { if (G && G.tut) G.tut.said = null; hideCoach(); }
  function startTut() {
    // a short, gentle first wave: five small packs, further apart (the lessons keep the wave open until they're done)
    G.plan.pushes = G.plan.pushes.slice(0, 5).map((p, k) => Object.assign(p, { t: 2 + k * 5.5, types: p.types.slice(0, 2) }));
    G.waveLen = G.plan.len = G.plan.pushes[G.plan.pushes.length - 1].t + 4;
    Object.assign(G.tut, { step: 0, wait: 0, done: false, armed: false, said: null, free: false });
  }
  function tutNext(step, wait) {
    Object.assign(G.tut, { step, wait, done: false, armed: false, tries: 0, hits: 0, w: null });
    tutQuiet();
  }
  // someone on screen to put the lesson's gold target on (the furthest, so there's time); nobody about: send one in
  function tutPerson() {
    const pool = G.enemies.filter((e) => e.hp > 0 && e.spawnT > 0.5 && !e.d.egg && !e.d.crate && !e.under && !e.latched && Math.hypot(e.x, e.y) > HULL_R + 30 && onScreen(e));
    const t = G.tut;
    if (pool.length) { t.lookSince = 0; return pool.sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))[0]; }
    if (!t.lookSince) t.lookSince = G.t;
    if (G.t - t.lookSince > 1.2 && (t.sent || 0) <= G.t) { // nobody in view (a narrow phone sees little sideways): one walks in from above or below
      t.sent = G.t + 4;
      const a = (Math.random() < 0.5 ? -1 : 1) * Math.PI / 2 + rand(-0.3, 0.3);
      const r = clamp((H * 0.36) / VS(), HULL_R + 120, 380);
      const e = spawnEnemy(((G.roster || ROSTER)[1] || ['scrap_mite'])[0], a);
      e.x = Math.cos(a) * r; e.y = Math.sin(a) * r;
    }
    return null;
  }
  function updateTut(dt) {
    const t = G.tut;
    if (!t.free && G.rig.hp < G.rig.maxHp * 0.5) G.rig.hp = G.rig.maxHp * 0.5; // nobody loses the tree while learning
    if (t.said && $('coach').classList.contains('hidden')) coach(TUT_SAY[t.said], 0, true); // back after a pause
    t.wait -= dt;
    if (t.step === 0) {
      if (!t.said && G.waveT > 1.6) tutSay('throws'); // after the WAVE 1 banner
      if (G.waveT > 6.5 && (G.kills > 0 || G.waveT > 10)) tutNext(1, 0.6);
      return;
    }
    if (t.wait > 0) return;
    if (t.step === 1) { // a gold target on the ring by the tree, for someone on screen
      if (t.done) { G.weak = []; tutNext(2, 1.3); return; }
      if (t.w && G.weak.includes(t.w)) return;
      if (t.w) { t.w = null; t.wait = 0.5; return; } // missed, or its person went down: another one
      const e = tutPerson();
      if (!e) return;
      addWeak(e, 2.6);
      t.w = G.weak.find((w) => w.e === e) || null;
      if (t.w && t.said !== 'target') tutSay('target');
      return;
    }
    if (t.step === 2) { // the tree's own gold ring
      if (t.done) { tutNext(3, 1.3); return; }
      if (G.tb) return;
      if (t.armed) { t.armed = false; t.wait = 0.6; return; } // missed: it comes round again
      G.tb = { t0: RT(), at: beatAt(2.2) }; t.armed = true;
      if (t.said !== 'tree') tutSay('tree');
      return;
    }
    if (t.step === 3) { // one 1-2-3-4 on the same ring
      if (G.seq) return;
      if (t.armed) {
        t.armed = false; t.tries = (t.tries || 0) + 1;
        if ((t.hits || 0) >= 2 || t.tries >= 3) tutNext(4, 0.4); else t.wait = 0.8;
        return;
      }
      t.hits = 0; t.armed = true;
      startSeq();
      if (t.said !== 'seq') tutSay('seq');
      return;
    }
    // step 4: the lessons are done. Normal targets for the rest of the wave; a shoo prompt if anyone clings on
    if (!t.free) { t.free = true; G.weakT = 2.5; G.rhT = 8; G.tbT = 6; tutSay('free'); t.quietAt = G.t + 2.4; return; }
    if (t.quietAt && G.t > t.quietAt) { t.quietAt = 0; if (t.said === 'free') tutQuiet(); }
    const cl = G.enemies.some((e) => e.latched && e.hp > 0);
    if (cl && !t.shooed && !t.shoo && !(G.pulseCd > 0) && !t.quietAt) { t.shoo = true; tutSay('shoo'); }
    else if (t.shoo && !cl) { t.shoo = false; t.shooed = true; tutQuiet(); } // once is enough
  }
  // the first break: the fork can only go to the stall, which has enough acorns for one thing
  function tutFork() {
    document.querySelectorAll('#reward-cards .reward-card').forEach((el) => el.classList.add(G.fork[+el.dataset.i] === 'stall' ? 'tut-pick' : 'tut-off'));
    tutSay('fork');
  }
  function tutAcorns() {
    if (G.tut.topped) return;
    G.tut.topped = true;
    const m = Math.min(...G.stall.items.filter((it) => stallRoom(it.k)).map((it) => stallPrice(it.k, it)));
    if (Number.isFinite(m) && (G.acorns || 0) < m) G.acorns = m;
  }
  function tutStall() {
    $('btn-reroll').classList.add('hidden');
    $('reward-contract').classList.add('hidden');
    if (!G.tut.bought) {
      document.querySelectorAll('#reward-cards .reward-card').forEach((el) => { if (!el.classList.contains('poor') && !el.classList.contains('sold')) el.classList.add('tut-pick'); });
      tutSay('stall');
    } else { $('btn-pass').classList.add('tut-pick'); tutSay('go'); }
  }
  // learnt = played it through (the tips it taught are marked as seen); a skip leaves the normal tips to teach
  function finishTutorial(learnt) {
    if (!G || !G.tut) return;
    G.tut = null;
    if (!G.roster) G.roster = rollRoster(G.rng);
    try {
      localStorage.setItem('sitin_tut2_done', '1');
      if (learnt) ['sitin_weak_taught', 'sitin_treebeat_taught', 'sitin_seq_taught', 'sitin_fork_taught', 'sitin_stall_taught'].forEach((k) => localStorage.setItem(k, '1'));
    } catch (e) { /* fine */ }
    document.querySelectorAll('.tut-pick, .tut-off').forEach((el) => el.classList.remove('tut-pick', 'tut-off'));
    hideCoach();
  }
  function skipTutorial() {
    if (!G || !G.tut) return;
    SFX('click');
    finishTutorial(false);
    if (G.state === 'reward') { if (G.fork) openFork(); else if (G.stall) openStall(true); }
  }
  // an ink hand pointing down, its fingertip at (x, y), tapping down on every beat
  function drawFinger(x, y, fromBelow) {
    let ph;
    try { ph = window.RigMusic.playing() ? heardPhase() : (G.t * 1.6) % 1; } catch (e) { ph = (G.t * 1.6) % 1; }
    const k = wtx() * 1.1;
    const lift = (4 + 14 * Math.sin(ph * Math.PI)) * k;
    ctx.save();
    ctx.translate(x, fromBelow ? y + lift : y - lift);
    ctx.rotate(fromBelow ? Math.PI - 0.32 : -0.32);
    ctx.scale(k, k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = GFX.ink; ctx.fillStyle = '#FFFFFF'; ctx.lineWidth = 2.6;
    roundRect(ctx, -10, -66, 36, 11, 3); ctx.fill(); ctx.stroke(); // cuff
    roundRect(ctx, -8, -56, 32, 26, 9); ctx.fill(); ctx.stroke(); // fist
    roundRect(ctx, -5.5, -40, 11, 41, 5.5); ctx.fill(); ctx.stroke(); // pointing finger
    ctx.lineWidth = 2;
    for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(9 + j * 5, -31); ctx.lineTo(9 + j * 5, -38); ctx.stroke(); } // curled fingers
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.quadraticCurveTo(-13, -40, -6, -36); ctx.stroke(); // thumb
    ctx.beginPath(); ctx.moveTo(-2.5, -6); ctx.lineTo(2.5, -6); ctx.stroke(); // nail
    ctx.restore();
  }

  // ---- Main update ------------------------------------------------------------------------------------------
  const keys = {};
  // Effects: 'calm' turns off hit-stop and camera punch and softens shake (also the default with reduced motion)
  let calmFx = false;
  try { const v = localStorage.getItem('sitin_fx'); calmFx = v ? v === 'calm' : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* full */ }
  function update(dt) {
    if (!G || (G.state === 'playing' && !G.plan)) return; // a run that hasn't started its first wave yet
    stepZoom(dt);
    if (G.bossIntro) { G.bossIntro.t -= dt; if (G.bossIntro.t <= 0) G.bossIntro = null; }
    // hit-stop: the whole fight freezes for a beat on big moments
    tapRT = null;
    if (G.hitStop > 0) { G.hitStop -= dt; if (!calmFx) return; }
    { const rn = RT(); G.rdt = G.lastRT == null ? dt : clamp(rn - G.lastRT, 0, 0.25); G.lastRT = rn; } // real time for rhythm countdowns
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    G.comboPop = Math.max(0, (G.comboPop || 0) - dt * 4);
    const rig = G.rig;
    if (G.slowT > 0) { G.slowT -= dt; dt *= 0.3; }
    G.t += dt;
    if (G.wreck) updateWreck(dt);
    rig.hurtT = Math.max(0, rig.hurtT - dt);
    G.shake = Math.max(0, G.shake - dt * 30);
    G.zoomPunch = Math.max(0, (G.zoomPunch || 0) - dt * 0.25);
    G.slots.forEach((s) => { s.unlockAnim = Math.max(0, s.unlockAnim - dt); if (s.part && s.part.evoT) s.part.evoT = Math.max(0, s.part.evoT - dt); });
    const fm = (G.rigDef.turn || 1) / (1 + 0.45 * (G.frozenHull || 0)); // Cryo Beetles stiffen the turning; the Sequoia is just slow
    if (G.state === 'playing') autoTurn(); // the rig always aims itself
    if (!drag && rig.target != null) { // smooth turn toward a tapped direction
      const df = angDiff(rig.target, rig.angle);
      const step = clamp(df, -7 * dt * fm, 7 * dt * fm);
      rig.angle += step;
      rig.vel = 0;
      if (Math.abs(df) < 0.01) rig.target = null;
    }
    if (!drag) {
      rig.angle += rig.vel * dt;
      rig.vel *= Math.pow(0.02, dt);
      rig.vel = clamp(rig.vel, -3.2 * fm, 3.2 * fm);
    }
    if (G.state === 'playing') {
      G.waveT += dt;
      G.plan.pushes.forEach((p) => {
        if (!p.announced && G.waveT >= p.t - warnLead()) {
          p.announced = true;
          if (!p.boss) {
            // no banner here: the red lane + INCOMING arrow already say it, and new enemies get their own tip
            SFX('ultReady');
          }
        }
        if (G.waveT >= p.t && !p.done) {

          const due = Math.min(p.types.length, Math.floor((G.waveT - p.t) / 0.22) + 1);
          while (p.spawned < due) spawnEnemy(p.types[p.spawned++], p.dir.ang);
          if (p.spawned >= p.types.length) p.done = true;
        }
      });
      updateDrops(dt);
      updateSkill(dt);
      updateRhythm(dt);
      if (G.tut) updateTut(dt);
      if (G.crateAt && G.waveT >= G.crateAt) {
        G.crateAt = null;
        const a = rand(0, TAU);
        const cr = spawnEnemy('supply_crate', a);
        const rr = rand(260, 380);
        cr.x = Math.cos(a) * rr; cr.y = Math.sin(a) * rr; cr.drop = 1; cr.life = 0; cr.hp = cr.maxHp = 60 + ST() * 15;
        banner('SUPPLY DROP', 'good');
        SFX('deploy');
      }
      if (G.goblinAt && G.waveT >= G.goblinAt) {
        G.goblinAt = null;
        const gb = spawnEnemy('loot_goblin', rand(0, TAU));
        gb.tdir = Math.random() < 0.5 ? -1 : 1;
        banner('ACORN THIEF!', 'good');
        SFX('ultReady');
      }
      G.pulseCd = Math.max(0, G.pulseCd - dt);
      const clingers = G.enemies.filter((e) => e.latched && e.hp > 0).length;
      if (G.lockT > 0) G.lockT -= dt;
      if (G.echoT > 0 && (G.echoT -= dt) <= 0) pulseBlast();
      if (!G.pulseCd && clingers >= 3) {
        if (hasPerk('static')) repulse();
        else if (!pulseTaught && !G.pulseHint && !G.tut) { G.pulseHint = true; coach('<b>Tap the tree</b> to shoo them.', 4); }
      }
      watchBeat();
      updateParts(dt);
      updateBoomers(dt);
      updateField(dt);
      if (G.site.vents) updateVents(dt);
      updateEnemies(dt);
      const hpPct = rig.hp / rig.maxHp;
      if (hpPct < 0.25 && !G.lowWarned) {
        G.lowWarned = true;
        banner('TAP THE TREE!', 'danger');
      } else if (hpPct > 0.5) G.lowWarned = false;
      if (hpPct < 0.4 && Math.random() < dt * (hpPct < 0.2 ? 14 : 6)) {
        const a = rand(0, TAU);
        smoke(Math.cos(a) * 40, Math.sin(a) * 40, 1);
        if (Math.random() < 0.4) sparks(Math.cos(a) * 52, Math.sin(a) * 52, 2, P.gold);
      }
      updateProjectiles(dt);
      // last resort: a wave can never hang. Long after the last pack, emergency charges chip everything left.
      if (G.plan.pushes.every((p) => p.done) && G.waveT > G.waveLen + 75 && G.enemies.length) {
        G.stallT = (G.stallT || 0) - dt;
        if (G.stallT <= 0) {
          G.stallT = 1;
          if (!G.stallTold) { G.stallTold = true; banner('MOPPING UP', ''); }
          G.enemies.forEach((e) => { if (e.hp > 0) { hitEnemy(e, e.maxHp * 0.08 + 5); sparks(e.x, e.y, 4, P.gold); } });
        }
      }
      if (G.cheerHold > 0) { // Tree's Company: a short breath to enjoy the clear before the cards come up
        G.cheerHold -= dt;
        if (G.cheerHold <= 0) {
          G.cheerHold = 0;
          G.seq = null; G.tb = null; if (G.weak) G.weak = [];
          betweenWaves(G.cheerBoss);
        }
      } else if (G.plan.pushes.every((p) => p.done) && G.enemies.length === 0 && !G.wreck && G.state === 'playing' && !(G.tut && !G.tut.free)) {
        G.clearT = (G.clearT || 0) + dt;
        if (G.clearT > 0.6) { G.clearT = 0; waveCleared(); }
      }
    } else {
      updateProjectiles(dt);
      G.slots.forEach((s) => { if (s.part) { s.part.anim = Math.min(1, s.part.anim + dt * 2.2); s.part.fireT = Math.max(0, s.part.fireT - dt); } });
    }
    syncHud();
  }
  // the rig faces the next pack (or the closest threat) by itself; any manual turn takes over for a moment
  function autoTurn() {
    let dir = null;
    const up = G.plan.pushes.filter((p) => !p.done && p.t - G.waveT < 2.2).sort((a, b) => a.t - b.t)[0];
    if (up) dir = up.dir.ang;
    else {
      let bd = 520;
      G.enemies.forEach((e) => { if (e.hp > 0) { const d = Math.hypot(e.x, e.y) - (e.d.boss ? 120 : 0); if (d < bd) { bd = d; dir = Math.atan2(e.y, e.x); } } });
    }
    if (dir === null) return;
    // face the threat with the longest-reaching weapon (not just the gold notch)
    let best = null;
    G.slots.forEach((sl) => { const p = sl.part; if (!p || ['magnet', 'booster', 'repair', 'shield', 'reso', 'metro'].includes(p.type)) return; const r = stats(p).range || 0; if (!best || r > best.r) best = { r, ang: sl.ang }; });
    const want = best ? dir - best.ang : dir + Math.PI / 2;
    if (Math.abs(angDiff(want, G.rig.angle)) > 0.06) G.rig.target = want;
  }
  function waveCleared() {
    if (G.toughAdd) { G.mods.elite -= G.toughAdd; G.toughAdd = 0; } // undo this wave's fork effects (before any dare restores its own copy)
    if (G.fastAdd) { G.mods.spd /= G.fastAdd; G.fastAdd = 0; }
    G.oddNow = false;
    { const g = waveGrade(); G.grades = G.grades || {}; if (g) G.grades[g] = (G.grades[g] || 0) + 1; G.gradeBonus = g === 'S' && !G.tut; if (G.gradeBonus) G.rerolls++; } // an S wave earns a free reroll
    G.event = null;
    G.seq = null; G.weak = G.weak ? [] : G.weak; G.boomers = [];
    addScore(100 * G.wave);
    // ghost pace: compare with the best run's score at the end of this same wave
    G.pace[G.wave - 1] = G.score;
    if (G.ghost && G.ghost[G.wave - 1] !== undefined) {
      const dlt = G.score - G.ghost[G.wave - 1];
      G.paceDelta = dlt;

    }
    // celebration: a gold shock ring and sparks from the rig
    for (let k = 0; k < 2; k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 380 + k * 200, life: 0.6 + k * 0.2, max: 0.6 + k * 0.2, col: P.gold });
    sparks(0, 0, 24, P.gold);
    // a golden radar sweep circles the field once: the area is clear
    if (!calmFx) G.fx.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1.1, max: 1.1, kind: 'sweep', size: 1400, a0: G.rig.angle });
    // FLAWLESS: no hull damage the whole wave
    if (G.dmgTaken === G.waveDmgStart) {
      G.flawless = (G.flawless || 0) + 1;
      addScore(60 * G.wave);
      addText(0, overTree(), 'FLAWLESS', P.gold, 20);
      SFX('crit');
    }
    G.rerolls += G.mods.freeReroll;
    const wasBoss = G.plan && G.plan.boss;
    if (G.contract) endContract(G.contract !== 'clean' || G.dmgTaken === G.waveDmgStart);
    if (G.wave >= WAVES && !G.endless) { endRun(true); return; }
    G.cheerHold = 1.35; G.cheerBoss = wasBoss; G.cheerUntil = G.t + 1.25; // a short breath to enjoy the clear (update() then calls betweenWaves)
    let played = false;
    if (!wasBoss) {
      try { played = window.RigMusic.cheer('wave'); } catch (e) { /* no music */ }
      const Q = THEME.quips && THEME.quips.wave;
      if (Q && Q.length && !G.tut) noteText(0, HULL_R + 125, Q[(G.wave - 1 + (G.quipShift === undefined ? (G.quipShift = Math.floor(Math.random() * Q.length)) : G.quipShift)) % Q.length], 2.2);
    }
    if (!played) SFX('waveClear');
  }
  // a handwritten line on the page (deadpan captions): slower to rise, longer to read
  function noteText(x, y, text, life = 2) { // one handwritten note per spot: a newer one replaces it
    for (let i = G.texts.length - 1; i >= 0; i--) { const q = G.texts[i]; if (q.hand && q.x === x && q.y === y) G.texts.splice(i, 1); }
    G.texts.push({ x, y, text, col: P.label, size: 13, life, max: life, hand: true, rot: rand(-0.03, 0.03) }); }
  function betweenWaves(wasBoss) {
    G.contract = null;
    G.contractOffer = (G.wave >= 2 || G.rigDef.contracts) && !G.tut ? Object.keys(CONTRACTS)[Math.floor((G.rng || Math.random)() * 4)] : null;
    // the crew patches the hull between waves
    G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * Math.max(0.05, (G.rigDef.heal || 0.35) + G.hz.heal));
    if (G.wave >= 2) unlock('bp', 'flak');
    if (G.wave >= 3) unlock('bp', 'magnet');
    if (G.wave >= 6) unlock('rig', 'bastion');
    if (G.wave >= 8) unlock('rig', 'overclocker'); // Tree's Company: Bamboo (no Photosynthesis to unlock it with)
    if (G.wave >= 6) unlock('site', 'frost');
    if (G.wave >= 10) unlock('site', 'gold');
    if (G.wave >= 10) unlock('bp', 'rocket');
    if (G.wave >= 2 && G.dmgTaken === G.waveDmgStart) unlock('bp', 'quake');
    if (UNLOCK_AFTER[G.wave] !== undefined) { const s = G.slots[UNLOCK_AFTER[G.wave]]; s.open = true; s.unlockAnim = 1.2; }
    G.plan = planWave(G.wave + 1);
    if (hasPerk('airdrop')) airDrop();
    G.bonusPick = 0;
    // the song keeps playing through the break (the stall can take a while; silence there felt like the music broke)
    if (wasBoss) openPerks(); else openReward();
  }
  // Trapper's Air Drop perk: a free Sentry Post (or a field defense levels up when the field is full)
  function airDrop() {
    if (G.field.length < fieldCap()) {
      let x = 0; let y = 0;
      for (let k = 0; k < 12; k++) {
        const a = rand(0, TAU); const r = rand(200, 360);
        x = Math.cos(a) * r; y = Math.sin(a) * r;
        if (!G.field.some((f) => Math.hypot(f.x - x, f.y - y) < 70)) break;
      }
      G.field.push(newField('sentry', x, y));
      G.rings.push({ x, y, r: 6, maxR: 60, life: 0.5, max: 0.5, col: P.gold });
      addText(x, y - 30, 'AIR DROP: SENTRY', P.gold, 15);
      return;
    }
    const f = G.field.filter((q) => q.lvl < 3).sort((a, b) => a.lvl - b.lvl)[0];
    if (!f) return;
    f.lvl++;
    f.maxHp = (PARTS[f.type].hp || 0) * (f.lvl >= 3 ? 2 : 1 + (f.lvl - 1) * 0.4);
    f.hp = f.maxHp;
    addText(f.x, f.y - 30, 'AIR DROP: LEVEL UP', P.gold, 15);
  }
  function keepDigging() {
    G.endless = true;
    G.paid = { cleared: G.wave, kills: G.kills, score: G.score };
    G.state = 'reward';
    betweenWaves(true);
  }
  function renderContract() {
    const el = $('reward-contract');
    const id = G.contractOffer;
    if (!id) { el.innerHTML = ''; el.classList.add('hidden'); return; }
    const c = CONTRACTS[id];
    const on = G.contract === id;
    el.classList.remove('hidden');
    el.classList.toggle('on', on);
    el.innerHTML = `<div class="ct-text"><b>📜 ${c.name}</b> <span>${c.risk} → <em>${c.reward}</em></span></div><button class="btn small${on ? ' primary' : ''}" id="btn-contract">${on ? 'Signed ✓' : 'Sign it'}</button>`;
    teachOnce('sitin_contract_taught', 'Optional <b>contract</b>: take a risk for a reward.');
    $('btn-contract').onclick = () => { G.contract = on ? null : id; SFX(on ? 'click' : 'buy'); renderContract(); };
  }
  // At most one tip per wave while playing (none in the tutorial wave). A tip that misses its turn is
  // not marked as seen, so it comes back the next time its moment happens.
  function tipOk() {
    if (!G || G.state !== 'playing') return true;
    if (G.tut || G.tipWave === G.wave) return false;
    G.tipWave = G.wave;
    return true;
  }
  function teachOnce(key, html) {
    if (G && G.tut) return; // the first run teaches these itself
    if (skipping) return;
    let done = false;
    try { done = localStorage.getItem(key) === '1'; } catch (e) { done = true; }
    if (done || !tipOk()) return;
    try { localStorage.setItem(key, '1'); } catch (e) { /* fine */ }
    coach(html, 5);
  }
  function openPerks() {
    $('reward-contract').classList.add('hidden');
    $('reward').classList.remove('stall');
    G.state = 'reward';
    const R = G.rng || Math.random;
    const pool = Object.keys(PERKS).filter((k) => !G.perks.includes(k) && (!PERKS[k].rig || PERKS[k].rig === G.rigId));
    const offer = [];
    // one rig-only perk leads the hand while there are any left
    const own = pool.filter((k) => PERKS[k].rig);
    if (own.length) { const k = own[Math.floor(R() * own.length)]; offer.push(k); pool.splice(pool.indexOf(k), 1); }
    while (offer.length < 3 && pool.length) offer.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
    G.perkOffer = offer;
    teachOnce('sitin_perk_taught', '<b>Perks</b> last the whole run.');
    $('reward-kicker').innerHTML = `THEY LEFT · WAVE ${G.wave}${gradeHtml()}`;
    $('reward-title').textContent = 'Pick a perk';
    $('btn-reroll').classList.add('hidden');
    $('btn-pass').classList.add('hidden');
    $('reward-next').innerHTML = G.perks.length ? `<b>Your perks:</b> ${G.perks.map((k) => PERKS[k].name).join(' · ')}` : '';
    $('reward-cards').innerHTML = offer.map((k, i) => `<button class="reward-card perk dealt" data-k="${k}" style="--d:${(0.12 + i * 0.2).toFixed(2)}s"><span class="card-back" aria-hidden="true"></span>${PERKS[k].rig ? `<span class="tag perk rigp">${RIGS[G.rigId].name.toUpperCase()} ONLY</span>` : '<span class="tag perk">PERK</span>'}<div class="ico perk-ico">${PERKS[k].ico}</div><div><div class="nm">${PERKS[k].name}</div><div class="ds">${PERKS[k].desc}</div></div></button>`).join('');
    $('reward-cards').querySelectorAll('.reward-card').forEach((el, k) => {
      el.onclick = () => {
        const id = el.dataset.k;
        G.perks.push(id);
        if (PERKS[id].apply) PERKS[id].apply(G);
        SFX('levelUp');
        G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 260, life: 0.5, max: 0.5, col: P.gold });

        openReward();
      };
      setTimeout(() => { if (G && G.state === 'reward') SFX('click'); }, (0.34 + k * 0.2) * 1000);
    });
    showUI();
  }
  function endRun(won) {
    G.state = won ? 'won' : 'over';
    music('menu');
    SFX(won ? 'levelUp' : 'gameOver');
    hideCoach();
    $('end-kicker').textContent = (G.practice ? `PRACTICE FROM WAVE ${G.practice} · ` : '') + (won ? `ALL ${WAVES} WAVES CLEARED` : `${G.endless ? 'ENDLESS · ' : ''}CUT DOWN ON WAVE ${G.wave}`);
    const cleared = won ? WAVES : G.wave - 1;
    $('btn-endless').classList.toggle('hidden', !won);
    try { if (!G.practice && cleared > (+localStorage.getItem('sitin_best') || 0)) localStorage.setItem('sitin_best', String(cleared)); } catch (e) { /* fine */ }
    $('end-title').textContent = won ? 'THE TREE IS STILL UP' : G.endless ? `STILL UP AT WAVE ${G.wave}` : 'THE TREE CAME DOWN';
    if (won) { unlock('rig', 'golden'); unlock('site', 'magma'); if (G.hz.level >= 1 || loadSave().rec.wins >= 1) unlock('site', 'crystal'); if (G.siteId === 'crystal') unlock('site', 'shaft'); }
    if (won) addScore(1000 + 500 * (G.rig.hp / G.rig.maxHp));
    const svk = loadSave();
    svk.kills += G.kills - G.paid.kills;
    if (G.endless) svk.endlessBest = Math.max(svk.endlessBest || 0, G.wave);
    svk.bestReads = Math.max(svk.bestReads, G.reads || 0);
    svk.contractsDone += G.contractsDone || 0;
    Object.keys(G.seen || {}).forEach((t) => { if (!svk.seen.includes(t)) svk.seen.push(t); });
    const rc = svk.rec;
    if (!G.paid.cleared) rc.runs++;
    if (won) rc.wins++;
    rc.combo = Math.max(rc.combo, G.bestCombo || 0);
    // count only what happened since the last time this run was recorded (endless records twice)
    const prevRec = G.recorded || { flawless: 0, goblins: 0, bossKills: 0, t: 0 };
    rc.flawless += (G.flawless || 0) - prevRec.flawless;
    rc.goblins += (G.goblins || 0) - prevRec.goblins;
    rc.bossKills += (G.bossKills || 0) - prevRec.bossKills;
    rc.time += Math.round(G.t - prevRec.t);
    G.recorded = { flawless: G.flawless || 0, goblins: G.goblins || 0, bossKills: G.bossKills || 0, t: G.t };
    const hzl = G.hz.level;
    const scrap = Math.round(((cleared - G.paid.cleared) * 4 + (G.kills - G.paid.kills) / 12 + (won ? 60 : 0)) * (1 + hzl * 0.3));
    svk.scrap += scrap;
    // best scores: per dig site and difficulty
    const bkey = `${G.siteId}:${hzl}`;
    const prevBest = svk.best[bkey] || 0;
    const newBest = G.score > prevBest;
    if (newBest) svk.best[bkey] = G.score;
    if (newBest) { svk.pace[G.paceKey] = G.pace.slice(0, 30); const pk = Object.keys(svk.pace); if (pk.length > 40) delete svk.pace[pk[0]]; }
    G.endInfo = { newBest, prevBest };
    {
      const m = (svk.medals[G.siteId] = svk.medals[G.siteId] || {});
      const earn = (id) => { if (m[id]) return; m[id] = 1; const md = MEDALS.find((q) => q.id === id); G.newUnlocks.push(`${md.ico} ${md.name} medal · ${G.site.name}`); };
      if (won || G.endless) earn('b');
      if ((won || G.endless) && hzl >= 3) earn('s');
      if (G.score >= GOLD_SCORE) earn('g');
      if (G.endless && G.wave >= 20) earn('e');
    }
    // feats
    let links = 0;
    PAIRS.forEach(([i, j]) => { const a = G.slots[i].part; const b = G.slots[j].part; if (a && b && linkOf(a.type, b.type)) links++; });
    const run = { won, combo: G.bestCombo || 0, reads: G.reads || 0, flawless: G.flawless || 0, evolved: G.evolved || 0, links, contracts: G.contractsDone || 0,
      endless: G.endless, wave: G.wave, site: G.siteId, hz: hzl, perks: G.perks, score: G.score };
    FEATS.forEach((f) => {
      if (svk.feats.includes(f.id) || !f.ok(run, svk)) return;
      svk.feats.push(f.id);
      svk.scrap += 50;
      G.newUnlocks.push(`${f.ico} Feat: ${f.name} (+50 scrap)`);
    });
    // pilot XP
    const xpGain = Math.max(10, Math.round(((G.score - (G.paid.score || 0)) / 40)));
    const before = pilotLevel(svk.xp);
    svk.xp += xpGain;
    const after = pilotLevel(svk.xp);
    const rewards = [];
    for (let L = before.lvl + 1; L <= after.lvl; L++) { svk.scrap += 30; rewards.push('+30 scrap'); }
    G.xpInfo = { gain: xpGain, before, after, rewards };
    const mb = masteryLevel(svk.mastery[G.rigId] || 0);
    svk.mastery[G.rigId] = (svk.mastery[G.rigId] || 0) + Math.round((G.score - (G.paid.score || 0)) / 60);
    const ma = masteryLevel(svk.mastery[G.rigId]);
    G.xpInfo.mastery = { from: mb, to: ma, xp: svk.mastery[G.rigId] };
    if (ma > mb) G.newUnlocks.push(`${G.rigDef.name} mastery Lv ${ma}`);
    let hzNote = '';
    if (won) {
      svk.hzWin[G.rigId] = Math.max(svk.hzWin[G.rigId] === undefined ? -1 : svk.hzWin[G.rigId], hzl);
      if (hzl + 1 < HAZ.length && svk.hz < hzl + 1) { svk.hz = hzl + 1; hzNote = `${HAZ[hzl + 1].name} unlocked`; G.newUnlocks.push(`Difficulty: ${HAZ[hzl + 1].name}`); }
    }
    writeSave(svk);
    $('end-score').innerHTML = `<div class="kicker">${'SCORE'}</div><b class="score-n">${G.score.toLocaleString()}</b>${newBest ? '<span class="new-best">★ NEW BEST!</span>' : `<span class="prev-best">Best: ${prevBest.toLocaleString()}</span>`}${''}`;
    if (newBest && prevBest > 0) setTimeout(() => SFX('levelUp'), 700);
    // confetti for wins and new bests
    const conf = $('confetti');
    conf.innerHTML = '';
    if (won || (newBest && prevBest > 0)) {
      const cols = ['#9CC27A', '#6E9A50', '#BFD99F', '#D9A21F', '#C98A4B', '#86B77F']; // Tree's Company: it rains leaves
      for (let k = 0; k < (won ? 70 : 36); k++) {
        const el = document.createElement('i');
        el.style.cssText = `left:${Math.random() * 100}%;background:${cols[k % cols.length]};animation-delay:${(Math.random() * 0.9).toFixed(2)}s;animation-duration:${(2.2 + Math.random() * 1.6).toFixed(2)}s;--dx:${Math.round((Math.random() - 0.5) * 160)}px;--rot:${Math.round(Math.random() * 720 - 360)}deg;width:${6 + Math.random() * 6 | 0}px;height:${8 + Math.random() * 8 | 0}px`;
        conf.appendChild(el);
      }
    }
    const svg = loadSave();
    $('end-goals').innerHTML = (won ? '' : damageReport()) + renderGoals(svg);
    const xi = G.xpInfo;
    const lvUp = xi.after.lvl > xi.before.lvl;
    $('end-xp').innerHTML = `<div class="xp-row"><b>PILOT LV ${xi.after.lvl}</b><span>+${xi.gain} XP</span></div><i class="xp-bar"><b style="--from:${lvUp ? 0 : Math.round((xi.before.rest / xi.before.need) * 100)}%;width:${Math.round((xi.after.rest / xi.after.need) * 100)}%"></b></i>${lvUp ? `<div class="lvl-up">★ LEVEL UP! ${xi.rewards.join(' · ')}</div>` : `<div class="xp-next">${xi.after.need - xi.after.rest} XP to Lv ${xi.after.lvl + 1}</div>`}`;
    if (xi.mastery) {
      const m = xi.mastery;
      const next = MASTERY[m.to];
      $('end-xp').innerHTML += `<div class="xp-next">${G.rigDef.name} mastery <b>Lv ${m.to}</b>${next !== undefined ? ` · ${m.xp} / ${next}` : ' · MAX'}</div>`;
    }
    if (lvUp) setTimeout(() => SFX('levelUp'), 1100);
    $('btn-again').textContent = '▶ Go again';
    if (hzNote) toast(`<div><small>UNLOCKED</small><b>${hzNote}</b><span>Pick it on the title screen</span></div>`);
    $('end-unlocks').innerHTML = G.newUnlocks.length ? `<div class="kicker">UNLOCKED THIS RUN</div>${G.newUnlocks.map((u) => `<div class="unlock-line">★ ${u}</div>`).join('')}` : '';
    $('end-stats').innerHTML = [['Waves', `${G.endless ? G.wave - 1 : cleared}`], ['Kills', G.kills], ['Perfects', G.reads || 0], ['Best combo', `×${G.bestCombo || 0}`], ['Flawless', G.flawless || 0]]
      .map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('') + (G.grades && Object.keys(G.grades).length ? `<p class="end-perks">Rhythm: ${['S', 'A', 'B', 'C'].filter((g) => G.grades[g]).map((g) => `<b class="g-${g}">${g}</b> ×${G.grades[g]}`).join(' · ')}</p>` : '') + (G.modsHave.length ? `<p class="end-perks">Mods: ${G.modsHave.map((k) => `${MODS[k].ico} ${MODS[k].name}`).join(' · ')}</p>` : '') + (G.perks.length ? `<p class="end-perks">Perks: ${G.perks.map((k) => `${PERKS[k].ico} ${PERKS[k].name}`).join(' · ')}</p>` : '')
      + (G.twist ? `<p class="end-perks">This run: ${G.twist.name}, hot ${PARTS[G.hot].name}, no ${PARTS[G.banned].name}</p>` : '');
    setTimeout(showUI, won ? 400 : 1100);
  }

  // ---- Reward & placing --------------------------------------------------------------------------------------
  function offerFor(w) {
    const sv = loadSave();
    const avail = Object.keys(PARTS).filter((k) => PARTS[k].unlock <= w && (!PARTS[k].bp || sv.bp.includes(k) || (k === 'pylon' && isRig('trapper'))) && k !== G.banned);
    const fresh = avail.filter((k) => PARTS[k].unlock === w);
    const owned = G.slots.filter((s) => s.part && s.part.lvl < 3).map((s) => s.part.type);
    const R = G.rng || Math.random;
    const rp = (arr) => arr[Math.floor(R() * arr.length)];
    const n = Math.min(((G.rigDef && G.rigDef.cards) || 3) + (G.mods ? G.mods.cards : 0), avail.length);
    // one newly unlocked part (picked at random if several) leads the hand
    const recent = G.recentOffer || [];
    const freshNew = fresh.filter((k) => !recent.includes(k));
    const out = fresh.length ? [rp(freshNew.length ? freshNew : fresh)] : [];
    // the run's hot part turns up often
    if (G.hot && avail.includes(G.hot) && !out.includes(G.hot) && out.length < n && R() < 0.4) out.push(G.hot);
    // the rig's specialty parts turn up often
    const specs = avail.filter((k) => specOf(k) && !out.includes(k));
    if (specs.length && out.length < n && R() < 0.5) out.push(rp(specs));
    const have = new Set(G.slots.filter((s) => s.part).map((s) => s.part.type));
    // parts seen in recent hands are less likely to come back, so every run sees more of the catalogue
    while (out.length < n) {
      const fieldIn = out.some((k) => PARTS[k].field);
      let pool = avail.filter((k) => !out.includes(k) && !(fieldIn && PARTS[k].field)); // max 1 field defense per hand
      if (!pool.length) pool = avail.filter((k) => !out.includes(k));
      const ownedPool = pool.filter((k) => owned.includes(k));
      const newPool = pool.filter((k) => !have.has(k));
      // one card (usually) upgrades something you own so evolutions stay reachable; the rest favour parts you don't have
      if (ownedPool.length && !out.some((k) => owned.includes(k)) && R() < 0.7) pool = ownedPool;
      else if (newPool.length) pool = newPool;
      const fresher = pool.filter((k) => !recent.includes(k));
      if (fresher.length && R() < 0.75) pool = fresher;
      out.push(rp(pool));
    }
    // Trapper: every hand has a field defense
    if (isRig('trapper') && !out.some((k) => PARTS[k].field)) {
      const fl = avail.filter((k) => PARTS[k].field);
      if (fl.length) out[out.length - 1] = rp(fl);
    }
    // about half the hands (not on the very first pick) swap one card for a MOD
    const modPool = Object.keys(MODS).filter((k) => !(G.modsHave || []).includes(k) && (!MODS[k].need || MODS[k].need(G)));
    if (!G.tut && G.wave >= 2 && modPool.length && out.length >= 2 && R() < 0.5) {
      // never replaces a brand-new part or the Trapper's field card
      const slots = out.map((k, i) => i).filter((i) => i > 0 && PARTS[out[i]].unlock !== w && !(isRig('trapper') && PARTS[out[i]].field));
      if (slots.length) out[slots[slots.length - 1]] = `mod:${rp(modPool)}`;
    }
    G.recentOffer = out.filter((k) => !isMod(k));
    return out;
  }
  function flushToasts() {
    const q = (G && G.heldToasts) || [];
    if (!q.length) return;
    G.heldToasts = [];
    q.forEach((h, i) => setTimeout(() => toast(h), 500 + i * 2200));
  }
  // ---- Tree's Company: THE STALL. Instead of free picks, acorns buy things between waves. Prices grow with the wave
  // (so does income), stock is limited, and whatever you buy hangs itself on the best branch.
  const stallUnit = () => (16 + 15 * G.wave) * (1 + 0.03 * ((G.hz && G.hz.level) || 0)); // Challenge (level 5) prices are 15% higher
  function stallLevel(k) { // the level of the copy a purchase would upgrade (0 = it would be new)
    const d = PARTS[k];
    if (!d) return 0;
    const list = d.field ? G.field : G.slots.filter((s2) => s2.part).map((s2) => s2.part);
    return list.filter((p) => p.type === k && p.lvl < 3).reduce((m, p) => Math.max(m, p.lvl), 0);
  }
  // a tree's own price break on this item (Willow: field things; Ginkgo: evolving), as a multiplier
  function sigDisc(k) {
    if (isMod(k) || !PARTS[k]) return 1;
    if (isRig('trapper') && PARTS[k].field) return 0.7;
    if (isRig('golden') && stallLevel(k) === 2) return 0.75;
    return 1;
  }
  function stallPrice(k, it, noSig) {
    const u = stallUnit();
    const disc = (G.stallDisc || 1) * (it && it.special ? 0.6 : 1) * (isRig('daredevil') ? 0.8 : 1) * (noSig ? 1 : sigDisc(k)); // the Bonsai's stall is 20% cheaper
    if (isMod(k)) return Math.round(u * 0.9 * disc);
    const lv = stallLevel(k);
    return Math.round(u * (lv === 2 ? 1.25 : lv === 1 ? 0.8 : 1) * disc);
  }
  function stallRoom(k) { // can it be bought right now? (a new thing needs a free branch or field spot)
    if (isMod(k)) return !hasMod(k.slice(4));
    const d = PARTS[k];
    if (stallLevel(k)) return true;
    return d.field ? G.field.length < fieldCap() : G.slots.some((s2) => s2.open && !s2.part);
  }
  const oakFree = () => isRig('prospector') && !!G.stall && !G.stall.oakUsed; // the Oak: the first restock at every stall is free
  const restockPrice = () => (G.rerolls > 0 || oakFree() ? 0 : Math.round(stallUnit() * 0.3) + 4 * (G.stall ? G.stall.restocks : 0));
  function newStall(restocks) {
    const items = [];
    const cap = 5 + (G.stallExtra || 0) + (G.mods.cards || 0) + Math.max(0, ((G.rigDef && G.rigDef.cards) || 3) - 3); // Browsing, Window Shopping, Big Lunch and the Banyan add stock
    for (let k = 0; k < 4 && items.length < cap; k++) offerFor(G.wave).forEach((x) => { if (items.length < cap && !items.includes(x) && !(isMod(x) && items.some(isMod))) items.push(x); });
    const pick = items.map((k, i) => i).filter((i) => !isMod(items[i]));
    const sp = pick.length && Math.random() < 0.6 ? pick[Math.floor(Math.random() * pick.length)] : -1; // most stalls have a special
    G.stall = { items: items.map((k, i) => ({ k, sold: false, special: i === sp })), restocks: restocks || 0, dealt: false };
  }
  function openStall(keep) {
    if (!keep || !G.stall) newStall();
    if (G.tut) tutAcorns();
    G.offer = G.stall.items.map((it) => it.k);
    stallCards();
    const deal = !G.stall.dealt; G.stall.dealt = true;
    if (deal) pageTurn();
    if (deal) setTimeout(() => { if (G && G.stall) teachOnce('sitin_stall_taught', '<b>Tap a thing to buy it.</b> It hangs itself on the tree. Acorns you don\'t spend are kept.'); }, 500);
    $('reward').classList.add('stall');
    $('reward-title').innerHTML = `The stall <span class="purse-n">${G.acorns || 0} acorns</span>`;
    const rp = restockPrice();
    $('btn-reroll').classList.remove('hidden');
    $('btn-reroll').innerHTML = rp ? `Restock · ${rp}` : oakFree() ? `Restock · free <span class="sig">★ ${RIGS[G.rigId].name}</span>` : `Restock (free ×${G.rerolls})`;
    if (isRig('daredevil')) $('reward-title').insertAdjacentHTML('beforeend', ` <span class="sig">★ ${RIGS[G.rigId].name} −20%</span>`);
    $('btn-reroll').classList.toggle('poor', rp > (G.acorns || 0));
    $('btn-pass').classList.remove('hidden');
    $('btn-pass').textContent = 'Next wave →';
    $('reward-cards').querySelectorAll('.reward-card').forEach((el) => {
      const it = G.stall.items[+el.dataset.i];
      if (!deal) el.classList.remove('dealt');
      const pr = stallPrice(it.k, it);
      const room = stallRoom(it.k);
      if (it.special && !it.sold) el.insertAdjacentHTML('afterbegin', '<span class="tag special">TODAY ONLY</span>');
      const was = sigDisc(it.k) < 1 ? stallPrice(it.k, it, true) : 0; // Willow / Ginkgo: show the price it would have been
      el.insertAdjacentHTML('beforeend', `<span class="price">${it.sold ? 'SOLD' : room ? `${was ? `<s>${was}</s> ` : ''}${pr} acorns` : 'no room'}</span>`);
      el.classList.toggle('sold', it.sold);
      el.classList.toggle('poor', !it.sold && (pr > (G.acorns || 0) || !room));
      el.onclick = () => buyStall(+el.dataset.i);
    });
    if (G.tut) tutStall();
  }
  function buyStall(i) {
    if (!G || G.state !== 'reward' || !G.stall) return false;
    const it = G.stall.items[i];
    if (!it || it.sold) return false;
    const pr = stallPrice(it.k, it);
    if (pr > (G.acorns || 0) || !stallRoom(it.k)) { SFX('click'); const el = $('reward-cards').querySelector(`[data-i="${i}"]`); if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); } return false; }
    let ok = true;
    const cardEl = $('reward-cards').querySelector(`[data-i="${i}"] .ico`);
    const from = cardEl && cardEl.getBoundingClientRect();
    const img = cardEl && cardEl.querySelector('img');
    const was = G.slots.map((s) => s.part);
    const wasLv = G.slots.map((s) => s.part && s.part.lvl);
    const wasF = G.field.map((f) => f.lvl);
    G.stallBuy = true;
    try {
      if (isMod(it.k)) {
        const id = it.k.slice(4);
        G.modsHave.push(id);
        if (MODS[id].apply) MODS[id].apply(G);

      } else ok = autoPlace(it.k);
    } finally { G.stallBuy = false; G.placing = null; G.state = 'reward'; }
    if (!ok) return false;
    // the bought thing flies off its card and lands where it went (a branch, the field, or the trunk for a mod)
    if (from && !skipping) {
      const si = G.slots.findIndex((s, j) => s.part && (s.part !== was[j] || s.part.lvl !== wasLv[j]));
      const fi = G.field.findIndex((f, j) => j >= wasF.length || f.lvl !== wasF[j]);
      const fresh = si >= 0 ? G.slots[si].part !== was[si] && G.slots[si].part : fi >= wasF.length ? G.field[fi] : null;
      const at = si >= 0 ? Object.assign(slotWorld(si), { up: true, slot: si }) : fi >= 0 ? { x: G.field[fi].x, y: G.field[fi].y, field: fi } : { x: 0, y: 0, up: true };
      flyToTree(img ? img.src : null, from, at, fresh, isMod(it.k) ? MODS[it.k.slice(4)].ico : '');
    }
    G.acorns -= pr;
    it.sold = true;
    if (G.tut) G.tut.bought = true;
    G.bought = (G.bought || 0) + 1;
    SFX('buy');
    openStall(true);
    return true;
  }
  // where a world spot shows on screen (up: on the raised canopy of the 3D page)
  function worldToClient(x, y, up) {
    const s = toScreen(x, y);
    if (dioLive() && window.DIO.project) return window.DIO.project(s.x, s.y, up && TREE_UP ? 105 * VS() : 0);
    return s;
  }
  // a bought thing's icon arcs from its card to where it went; a new thing stays hidden on its branch until it lands
  const FLY_T = 0.55;
  function flyToTree(src, from, at, fresh, glyph) {
    const to = worldToClient(at.x, at.y, at.up);
    const el = document.createElement('div');
    el.className = 'fly-thing';
    el.innerHTML = src ? `<img src="${src}" alt="">` : `<span>${glyph || '✱'}</span>`;
    const w = from.width || 40;
    el.style.cssText = `left:${from.left}px;top:${from.top}px;width:${w}px;height:${w}px`;
    document.body.appendChild(el);
    // anim counts up at 2.2/s and drives the pop; below 0 it waits for the landing (a new thing isn't drawn until then)
    const tgt = fresh || (at.slot !== undefined && G.slots[at.slot].part) || (at.field !== undefined && G.field[at.field]);
    if (tgt) { tgt.anim = -FLY_T * 2.2; tgt.flyNew = !!fresh; }
    let dx = to.x - (from.left + w / 2), dy = to.y - (from.top + w / 2);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) { dx = 0; dy = 0; } // no screen spot yet (3D page not drawn): just pop in place
    const lift = Math.min(160, 60 + Math.abs(dx) * 0.4); // arc up and over, like a lob
    const end = Math.max(0.35, 30 / w);
    const kf = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      kf.push({ transform: `translate(${(dx * u).toFixed(1)}px,${(dy * u - lift * 4 * u * (1 - u)).toFixed(1)}px) rotate(${(u * (dx < 0 ? -200 : 200)).toFixed(0)}deg) scale(${(1 + 0.25 * Math.sin(u * Math.PI) - (1 - end) * u).toFixed(3)})`, offset: u });
    }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = el.animate(kf, { duration: reduce ? 1 : FLY_T * 1000, easing: 'cubic-bezier(.45,.05,.7,1)', fill: 'forwards' });
    const g0 = G;
    const land = () => {
      if (!el.isConnected) return;
      el.remove();
      if (G !== g0) return;
      if (tgt) { tgt.anim = Math.max(0, tgt.anim); tgt.flyNew = false; }
      G.rings.push({ x: at.x, y: at.y, r: 6, maxR: 52, life: 0.4, max: 0.4, col: P.gold });
      sparks(at.x, at.y, 8, P.line);
    };
    anim.onfinish = land;
    setTimeout(() => { if (el.isConnected) land(); }, FLY_T * 1000 + 400); // hidden tabs may not finish animations
  }
  // hang a bought thing on the best branch: an upgrade goes on the copy you own; a new one goes where it links the most
  function autoPlace(k) {
    G.placing = k;
    const d = PARTS[k];
    if (d.field) {
      const own = G.field.filter((f) => f.type === k && f.lvl < 3).sort((a, b) => b.lvl - a.lvl)[0];
      if (own) return fieldPlace(own.x, own.y) !== false;
      if (G.field.length >= fieldCap()) return false;
      const push = G.plan && G.plan.pushes && G.plan.pushes[0];
      const a0 = push ? push.dir.ang : Math.random() * TAU;
      for (let t = 0; t < 16; t++) {
        const a = a0 + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.35; const r = 240 + (t % 3) * 30;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (G.field.some((f) => Math.hypot(f.x - x, f.y - y) < 80)) continue;
        const ft = fieldTarget(x, y);
        if (ft && ft.act === 'add') { fieldPlace(x, y); return true; }
      }
      return false;
    }
    let idx = -1; let score = -1;
    for (let i = 0; i < G.slots.length; i++) {
      const act = placeAction(i);
      if (!act || act === 'replace') continue;
      let sc = act === 'upgrade' ? 100 + G.slots[i].part.lvl : 10;
      if (act === 'add') nb(i).forEach((j) => { const q = G.slots[j] && G.slots[j].part; if (q && linkOf(k, q.type)) sc += 5; });
      if (sc > score) { score = sc; idx = i; }
    }
    if (idx < 0) return false;
    placeAt(idx);
    return true;
  }
  function stallDone() {
    if (!G || G.state !== 'reward' || !G.stall) return;
    nextWave();
  }
  function stallRestock() {
    if (!G || G.state !== 'reward' || !G.stall) return;
    const rp = restockPrice();
    if (rp > (G.acorns || 0)) { SFX('click'); return; }
    const oak = oakFree();
    if (oak) { /* the Oak's free one */ } else if (G.rerolls > 0) G.rerolls--; else G.acorns -= rp;
    const used = oak || G.stall.oakUsed;
    SFX('click');
    newStall(G.stall.restocks + 1);
    G.stall.oakUsed = used;
    openStall(true);
  }
  // ---- Tree's Company: THE FORK. After each wave (and its perk, after bosses) you choose where the break goes:
  // the stall, a tough crowd (cheaper, bigger stall; more elites next wave), a bake sale (heal + acorns, no stall),
  // an odd event (a deadpan choice with a trade-off, no stall) or the workshop (sell things back, then the stall).
  const FORKS = {
    stall: { ico: '⌂', name: 'The stall', desc: 'Spend acorns on things for the tree.' },
    tough: { ico: '‼', name: 'Tough crowd', desc: 'Stall is 30% cheaper with an extra item. Next wave brings more elites.' },
    bake: { ico: '◒', name: 'Bake sale', desc: 'No stall. Mend 35% bark and take some acorns.' },
    present: { ico: '✱', name: 'Unwrap a present', desc: 'Something for the tree, then the stall. The tag just says “tree”.' },
    event: { ico: '?', name: 'Something odd', desc: 'No stall. Someone wants something.' },
    shop: { ico: '⚒', name: 'Workshop', desc: 'Sell things back for acorns, then the stall.' }
  };
  const EVENTS = [
    { q: 'Doug offers you a sandwich. It is egg.', a: [
      { name: 'Eat the sandwich', desc: '+30% bark. Doug comes back next wave, with friends.', fx: () => { heal(0.3); G.toughNext = true; } },
      { name: 'Politely decline', desc: 'A free restock at the next stall.', fx: () => { G.rerolls++; } }] },
    { q: 'A journalist would like a quote.', a: [
      { name: 'Give a long quote', desc: '+2 stalls’ worth of acorns. Next wave is 15% faster (they saw it on the news).', fx: () => { gainOre(Math.round(stallUnit() * 2)); G.fastNext = true; } },
      { name: 'Read out a poem', desc: '+15% bark. Nobody prints it.', fx: () => heal(0.15) }] },
    { q: 'The council has sent a form. It is eleven pages.', a: [
      { name: 'Fill it in', desc: 'A random thing goes up a level. Lose 15% bark to paper cuts.', fx: () => { levelRandom(); G.rig.hp = Math.max(1, G.rig.hp - G.rig.maxHp * 0.15); } },
      { name: 'Fold it into a hat', desc: 'A free restock. It’s a good hat.', fx: () => { G.rerolls++; } }] },
    { q: 'Gary has found something shiny.', a: [
      { name: 'Let him keep it', desc: 'A random thing goes up a level.', fx: () => levelRandom() },
      { name: 'Trade it in', desc: '+1.5 stalls’ worth of acorns. Gary will remember.', fx: () => gainOre(Math.round(stallUnit() * 1.5)) }] },
    { q: 'A man asks if you’ve considered a smaller tree.', a: [
      { name: 'Consider it', desc: '-10% max bark. +2.5 stalls’ worth of acorns.', fx: () => { G.rig.maxHp = Math.round(G.rig.maxHp * 0.9); G.rig.hp = Math.min(G.rig.hp, G.rig.maxHp); gainOre(Math.round(stallUnit() * 2.5)); } },
      { name: 'Don’t', desc: '+10% bark.', fx: () => heal(0.1) }] },
    { q: 'A neighbour asks if the drumming could be a bit quieter.', a: [
      { name: 'Play quieter', desc: 'Next wave, people are 10% slower. They lean in to listen.', fx: () => { G.slowNext = true; } },
      { name: 'Play louder', desc: '+1 stall\u2019s worth of acorns in the tip jar. Next wave is 15% faster.', fx: () => { gainOre(Math.round(stallUnit())); G.fastNext = true; } }] },
    { q: 'A man from the logging company asks to use your toilet.', a: [
      { name: 'Let him', desc: 'He tips: +1.5 stalls\u2019 worth of acorns. He leaves the door open. Next wave brings more elites.', fx: () => { gainOre(Math.round(stallUnit() * 1.5)); G.toughNext = true; } },
      { name: 'It\u2019s a tree', desc: '+10% bark. He goes away.', fx: () => heal(0.1) }] },
    { q: 'A child asks what you\u2019re doing up there.', a: [
      { name: 'Explain everything', desc: 'A random thing goes up a level. The child is inspired.', fx: () => levelRandom() },
      { name: 'Say \u201creading\u201d', desc: 'A free restock at the next stall.', fx: () => { G.rerolls++; } }] },
    { q: 'It starts to rain a little.', a: [
      { name: 'Put up the tarp', desc: '+20% bark.', fx: () => heal(0.2) },
      { name: 'Sell it as artisanal', desc: '+1.2 stalls\u2019 worth of acorns.', fx: () => gainOre(Math.round(stallUnit() * 1.2)) }] },
    { q: 'Gary has brought a friend. The friend is also called Gary.', a: [
      { name: 'Welcome Gary', desc: 'If you have Gary, he goes up a level. If not, +1 stall\u2019s worth of acorns.', fx: () => { const g = G.slots.find((s2) => s2.part && s2.part.type === 'zapper' && s2.part.lvl < 3); if (g) { G.stallBuy = true; try { autoPlace('zapper'); } finally { G.stallBuy = false; G.placing = null; G.state = 'reward'; } } else gainOre(Math.round(stallUnit())); } },
      { name: 'One Gary is plenty', desc: 'A free restock at the next stall.', fx: () => { G.rerolls++; } }] },
    { q: 'A surveyor offers to re-measure the tree. He says it will only take a moment.', a: [
      { name: 'Let him measure', desc: '+12% max bark. It\u2019s officially bigger. Next wave brings more elites.', fx: () => { G.rig.maxHp = Math.round(G.rig.maxHp * 1.12); heal(0.12); G.toughNext = true; } },
      { name: 'Decline', desc: '+15% bark. He measures from a distance anyway.', fx: () => heal(0.15) }] },
    { q: 'The drum circle would like to try something in 7/8.', a: [
      { name: 'Let them', desc: 'Next wave, every PERFECT pays 1 more acorn. People find it hard to walk to.', fx: () => { G.oddBeat = true; } },
      { name: 'Ask for 4/4', desc: '+1 stall’s worth of acorns from the tip jar.', fx: () => gainOre(Math.round(stallUnit())) }] }
  ];
  function heal(f) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * f); }
  function levelRandom() {
    const own = G.slots.filter((s2) => s2.part && s2.part.lvl < 3);
    if (!own.length) { gainOre(Math.round(stallUnit())); return; }
    const k = own[Math.floor(Math.random() * own.length)].part.type;
    G.stallBuy = true;
    try { autoPlace(k); } finally { G.stallBuy = false; G.placing = null; G.state = 'reward'; }
  }
  // the break screens turn over like a notebook page (CSS .turn in sitin.css)
  function pageTurn() { if (G && G.noTurn) { G.noTurn = false; return; } const el = document.querySelector('#reward .reward-panel'); if (!el) return; el.classList.remove('turn'); void el.offsetWidth; el.classList.add('turn'); }
  function choiceScreen(kicker, title, cards, pick, note) {
    G.state = 'reward';
    pageTurn();
    $('reward').classList.add('stall');
    $('reward-contract').classList.add('hidden');
    $('reward-kicker').innerHTML = kicker;
    $('reward-title').innerHTML = title;
    $('btn-reroll').classList.add('hidden');
    $('btn-pass').classList.add('hidden');
    $('reward-next').innerHTML = note || '';
    $('reward-cards').innerHTML = cards.map((c, i) => `<button class="reward-card perk-like fork dealt" data-i="${i}" style="--d:${(0.08 + i * 0.14).toFixed(2)}s"><span class="card-back" aria-hidden="true"></span>${c.tag ? `<span class="tag">${c.tag}</span>` : ''}${c.sig ? `<span class="tag pick">★ ${c.sig}</span>` : ''}${c.img ? `<div class="ico"><img src="${c.img}" alt=""></div>` : c.ico ? `<div class="ico perk-ico">${c.ico}</div>` : ''}<div><div class="nm">${c.name}</div><div class="ds">${c.desc}</div></div></button>`).join('');
    $('reward-cards').querySelectorAll('.reward-card').forEach((el) => { el.onclick = () => { SFX('click'); pick(+el.dataset.i); }; });
    showUI();
  }
  function openFork() {
    const bossNext = G.plan && G.plan.boss;
    if (!G.fork) {
      const things = G.slots.filter((s2) => s2.part).length;
      const pool = ['tough', 'bake', 'event', 'shop'].filter((k) => !(bossNext && k === 'tough') && !(k === 'shop' && things < 3));
      // some trees always get one signpost of their own: Baobab a bake sale, Eucalyptus a tough crowd, Christmas Tree a present
      const own = forkSig();
      const two = own ? [own] : [];
      if (own && pool.includes(own)) pool.splice(pool.indexOf(own), 1);
      while (two.length < 2 && pool.length) two.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      G.fork = ['stall'].concat(two);
    }
    const pct = Math.round((G.rig.hp / G.rig.maxHp) * 100);
    setTimeout(() => { if (G && G.fork) teachOnce('sitin_fork_taught', '<b>Where to?</b> Pick how this break goes. The stall is always one of them.'); }, 500);
    choiceScreen(`WAVE ${G.wave} CLEARED${gradeHtml()}`, `Where to? <span class="purse-n">${G.acorns || 0} acorns</span>`,
      G.fork.map((k) => Object.assign({}, FORKS[k], { tag: k === 'bake' && pct < 60 ? 'BARK ' + pct + '%' : '', sig: k === forkSig() ? RIGS[G.rigId].name : '' },
        k === 'bake' && isRig('bastion') ? { desc: 'No stall. Mend 50% bark and take some acorns.' } : {})), (i) => forkPick(G.fork[i]),
      bossNext ? '<span class="boss-dir">BOSS NEXT</span>' : '');
    if (G.tut) tutFork();
  }
  function forkPick(k) {
    if (!G || G.state !== 'reward' || !G.fork || !G.fork.includes(k)) return false;
    if (G.tut && k !== 'stall') return false; // the first break always goes to the stall
    G.fork = null; G.forkDone = true;
    if (k === 'stall') { openStall(); return true; }
    if (k === 'tough') { G.toughNext = true; G.stallDisc = 0.7; G.stallExtra = 1; openStall(); return true; }
    if (k === 'shop') { openWorkshop(); return true; }
    if (k === 'bake') {
      const n = Math.round(stallUnit() * 0.7);
      const hf = isRig('bastion') ? 0.5 : 0.35; // the Baobab's bake sales go further
      heal(hf); gainOre(n);
      G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 220, life: 0.5, max: 0.5, col: P.good });
      noteText(0, HULL_R + 125, `Lemon drizzle. +${Math.round(hf * 100)}% bark, +${n} acorns.`, 2.4);
      SFX('buy');
      nextWave();
      return true;
    }
    if (k === 'event') { openEvent(); return true; }
    if (k === 'present') { unwrapPresent(); openStall(); return true; }
    return false;
  }
  function forkSig() {
    if (isRig('bastion')) return 'bake';
    if (isRig('contractor') && !(G.plan && G.plan.boss)) return 'tough';
    if (isRig('xmas')) return 'present';
    return null;
  }
  // the Christmas Tree's present: a random thing (a new one if there's room) hangs itself on the tree for free
  function unwrapPresent() {
    const pool = [];
    for (let k = 0; k < 3; k++) offerFor(G.wave).forEach((x) => { if (!isMod(x) && !pool.includes(x) && stallRoom(x)) pool.push(x); });
    const fresh = pool.filter((x) => !stallLevel(x));
    const pick = fresh.length && Math.random() < 0.7 ? fresh : pool;
    if (!pick.length) { levelRandom(); noteText(0, HULL_R + 125, 'It’s a voucher. Something goes up a level.', 2.4); SFX('buy'); return; }
    const k = pick[Math.floor(Math.random() * pick.length)];
    const lv = stallLevel(k);
    G.stallBuy = true;
    try { autoPlace(k); } finally { G.stallBuy = false; G.placing = null; G.state = 'reward'; }
    const nm = PARTS[k].name;
    noteText(0, HULL_R + 125, lv ? `Inside: ${nm}, again. It goes up a level.` : `Inside: ${nm}. It fits.`, 2.4);
    SFX('buy');
  }
  function openEvent() {
    const pool = EVENTS.filter((e) => e !== G.lastEvent);
    const ev = G.event2 = pool[Math.floor(Math.random() * pool.length)];
    G.lastEvent = ev;
    choiceScreen(`WAVE ${G.wave} CLEARED`, ev.q, ev.a.map((a) => ({ name: a.name, desc: a.desc })), (i) => eventPick(i));
  }
  function eventPick(i) {
    const ev = G && G.event2;
    if (!ev || G.state !== 'reward' || !ev.a[i]) return false;
    G.event2 = null;
    ev.a[i].fx();
    SFX('buy');
    nextWave();
    return true;
  }
  const sellPrice = (p) => Math.round(stallUnit() * 0.45 * (p.lvl >= 3 ? 3 : p.lvl));
  function openWorkshop() {
    G.workshop = true;
    const own = G.slots.map((s2, i) => ({ s2, i })).filter((o) => o.s2.part);
    if (!own.length) { G.workshop = false; openStall(); return; }
    choiceScreen(`WAVE ${G.wave} CLEARED · WORKSHOP`, `Sell something? <span class="purse-n">${G.acorns || 0} acorns</span>`,
      own.map(({ s2 }) => { const p = s2.part; const evo = p.lvl >= 3; return { img: partIcon(p.type, p.lvl), name: evo ? EVO[p.type].name : PARTS[p.type].name, desc: `${evo ? 'Evolved' : 'Level ' + p.lvl}. Sells for ${sellPrice(p)} acorns.`, tag: 'SELL' }; }),
      (j) => workshopSell(own[j].i));
    $('btn-pass').classList.remove('hidden');
    $('btn-pass').textContent = 'To the stall →';
  }
  function workshopSell(i) {
    const s2 = G.slots[i];
    if (!G.workshop || !s2 || !s2.part) return false;
    const n = sellPrice(s2.part);
    const w = slotWorld(i);
    if (s2.part.type === 'shield' && specVal('shield', 'reflect')) { G.rig.maxHp -= 40; G.rig.hp = Math.min(G.rig.hp, G.rig.maxHp); }
    s2.part = null;
    gainOre(n);
    refreshMix(true);
    addText(w.x, w.y - 20, `SOLD +${n}`, P.gold, 15);
    SFX('buy');
    G.noTurn = true; // selling doesn't turn the page
    openWorkshop();
    return true;
  }
  function workshopDone() { if (!G || !G.workshop) return; G.workshop = false; openStall(); }
  function nextWave() {
    G.stall = null; G.fork = null; G.event2 = null; G.workshop = false;
    if (G.tut) finishTutorial(true);
    hideCoach();
    G.state = 'placing-done';
    showUI();
    startWave();
  }
  function openReward(keep) { return G.forkDone ? openStall(keep) : openFork(); }
  // the stall's cards (openStall adds the prices and what a tap does)
  function stallCards() {
    G.state = 'reward';
    flushToasts();
    $('reward-kicker').innerHTML = `WAVE ${G.wave} CLEARED${gradeHtml()}`;
    const next = G.plan;
    // the rig aims itself, so the next wave's direction order isn't shown as text (the edge arrows number the packs)
    $('reward-next').innerHTML = next.boss ? '<span class="boss-dir">BOSS NEXT</span>' : '';
    const owned = G.slots.filter((s) => s.part).map((s) => s.part);
    $('reward-cards').innerHTML = G.offer.map((type, i) => {
      if (isMod(type)) {
        const m = MODS[type.slice(4)];
        return `<button class="reward-card cat-mod dealt" data-i="${i}" data-cat="MOD" style="--d:${(0.12 + i * 0.2).toFixed(2)}s"><span class="card-back" aria-hidden="true"></span><span class="tag mod">MOD</span><div class="ico mod-ico"><span>${m.ico}</span></div><div><div class="nm">${m.name}</div><div class="ds">${m.desc}</div></div></button>`;
      }
      const d = PARTS[type];
      const evo = EVO[type];
      const isNew = d.unlock === G.wave;
      const lv = owned.filter((p) => p.type === type && p.lvl < 3).reduce((m, p) => Math.max(m, p.lvl), 0);
      let tag = isNew ? '<span class="tag">NEW</span>' : '';
      let icon = partIcon(type, 1);
      let nm = d.name;
      let ds = CARD_TXT[type] || d.short;
      let path = '';
      let cls = '';
      if (lv === 2) {
        tag = '<span class="tag evo">★ EVOLVES!</span>';
        icon = partIcon(type, 3);
        nm = `${d.name} → ${evo.name}`;
        ds = EVO_CARD_TXT[type] || evo.short;
        cls = ' evo';
      } else if (lv === 1) {
        tag = '<span class="tag up">LV 2</span>';
      }
      if (d.field) tag += '<span class="tag field">FIELD</span>';
      const seen = new Set();
      const links = owned.map((q) => ({ q, ln: linkOf(type, q.type) })).filter(({ ln }) => ln && !seen.has(ln.name) && seen.add(ln.name));
      // only for cards you'd place as a new part (an upgrade stays where it is)
      // at most one extra line per card, most useful first, so the cards stay short
      const types = rigTypes();
      const mixHit = !d.field && !types.has(type) && MIX.find((m) => m.n === types.size + 1 + (isRig('prospector') ? 1 : 0));
      let linkHtml = '';
      const sp = specOf(type);
      if (sp && !d.field || sp && isRig('trapper')) { tag += `<span class="tag pick">★ ${RIGS[G.rigId].name}</span>`; cls += ' spec-pick'; }
      if (type === G.hot) linkHtml = '<div class="link hot">🔥 Hot: +25% damage</div>';
      else if (sp) linkHtml = `<div class="link spec">★ ${sp.txt[0].toUpperCase() + sp.txt.slice(1)}</div>`;
      else if (mixHit) linkHtml = `<div class="link mix">◆ ${mixHit.txt}</div>`;
      else if (!lv && links.length) linkHtml = `<div class="link">⛓ ${links[0].ln.name}</div>`;
      const cat = d.field ? 'field' : ['zapper', 'frost', 'acid'].includes(type) ? 'elem' : ['shield', 'repair', 'quake', 'saw'].includes(type) ? 'def' : ['magnet', 'booster', 'drone', 'grav', 'reso', 'metro'].includes(type) ? 'sup' : 'wpn';
      const catName = { field: 'FIELD', elem: 'ELEMENTAL', def: 'DEFENSE', sup: 'SUPPORT', wpn: 'WEAPON' }[cat];
      return `<button class="reward-card${cls} cat-${cat} dealt" data-i="${i}" data-cat="${catName}" style="--d:${(0.12 + i * 0.2).toFixed(2)}s"><span class="card-back" aria-hidden="true"></span>${tag}<div class="ico"><img src="${icon}" alt=""></div><div><div class="nm">${nm}</div><div class="ds">${ds}</div>${path}${linkHtml}</div></button>`;
    }).join('');
    const dealId = (G.dealId = (G.dealId || 0) + 1);
    $('reward-cards').querySelectorAll('.reward-card').forEach((el, k) => {
      // each card flips over in turn; evolution cards land with a flourish
      setTimeout(() => { if (G && G.dealId === dealId && G.state === 'reward') SFX(el.classList.contains('evo') ? 'merge' : 'click'); }, (0.12 + k * 0.2 + 0.22) * 1000);
    });
    renderContract();
    showUI();
  }
  // what happens if the current part is placed on slot i
  function placeAction(i) {
    if (G.placing && PARTS[G.placing] && PARTS[G.placing].field) return null;
    const s = G.slots[i];
    if (!s.open) return null;
    if (!s.part) return 'add';
    if (s.part.type === G.placing && s.part.lvl < 3) return 'upgrade';
    const anyEmpty = G.slots.some((o) => o.open && !o.part);
    const anyMatch = G.slots.some((o) => o.part && o.part.type === G.placing && o.part.lvl < 3);
    return anyEmpty || anyMatch ? null : 'replace';
  }
  function placeAt(i) {
    const act = placeAction(i);
    if (!act) return false;
    const s = G.slots[i];
    const w = slotWorld(i);
    let evolved = false;
    // Tinker: every 4th part placed arrives one level higher
    const tinkered = tinkerNext();
    G.placeN = (G.placeN || 0) + 1;
    if (tinkered) setTimeout(() => { if (G) { addText(w.x, w.y - 54, 'TINKERED: +1 LEVEL', P.cool, 15); sparks(w.x, w.y, 12, P.cool); } }, 200);
    if (act === 'upgrade') {
      s.part.lvl = Math.min(3, s.part.lvl + (tinkered ? 2 : 1));
      s.part.anim = 0;
      if (s.part.lvl >= 3) {
        evolved = true;
        evolvePart(s.part, w);
      } else {
        SFX('merge');
        G.rings.push({ x: w.x, y: w.y, r: 10, maxR: 60, life: 0.45, max: 0.45, col: P.gold });

      }
    } else {
      if (s.part && s.part.type === 'shield' && specVal('shield', 'reflect')) { G.rig.maxHp -= 40; G.rig.hp = Math.min(G.rig.hp, G.rig.maxHp); }
      s.part = newPart(G.placing, tinkered ? 2 : 1);
      if (G.placing === 'shield') shieldHull();
      SFX('deploy');
      G.rings.push({ x: w.x, y: w.y, r: 6, maxR: 44, life: 0.35, max: 0.35, col: P.line });
    }
    if (G.slots.filter((o) => o.part).length >= 8) unlock('bp', 'booster');
    refreshMix(true);
    if (act !== 'upgrade') announceLinks(i);
    finishPlacement(evolved);
    return true;
  }
  const tinkerNext = () => isRig('tinker') && ((G.placeN || 0) + 1) % 4 === 0;
  function linksAt(i) {
    const out = [];
    const p = G.slots[i].part;
    if (!p) return out;
    nb(i).forEach((j) => { const q = G.slots[j].part; const ln = q && linkOf(p.type, q.type); if (ln) out.push({ j, ln }); });
    return out;
  }
  function announceLinks(i) {
    linksAt(i).forEach(({ j, ln }, k) => {
      const a = slotWorld(i);
      const b = slotWorld(j);
      const mx = (a.x + b.x) / 2 * 1.35;
      const my = (a.y + b.y) / 2 * 1.35;
      setTimeout(() => {
        if (!G) return;

        G.rings.push({ x: mx, y: my, r: 6, maxR: 50, life: 0.4, max: 0.4, col: P.cool });
        sparks(mx, my, 10, P.cool);
        SFX('crit');
      }, 120 + k * 350);
    });
  }
  // everything is placed by autoPlace (stall buys, events), which keeps the stall open and clears G.placing itself
  function finishPlacement() { if (!G.stallBuy) G.placing = null; }

  function evolvePart(p, w) {
    const evo = EVO[p.type];
    SFX('levelUp');
    SFX('merge');
    for (let k = 0; k < 3; k++) G.rings.push({ x: w.x, y: w.y, r: 10 + k * 8, maxR: 90 + k * 55, life: 0.5 + k * 0.2, max: 0.5 + k * 0.2, col: P.gold });
    G.fx.push({ x: w.x, y: w.y, vx: 0, vy: 0, life: 0.35, max: 0.35, kind: 'flash', size: 130 });
    sparks(w.x, w.y, 26, P.gold);
    G.shake = Math.max(G.shake, 8);
    addText(w.x, w.y - 38, `${evo.name.toUpperCase()}!`, P.gold, 19);
    G.evolved = (G.evolved || 0) + 1;
    p.evoT = 1.6;
    if (['acid', 'flame', 'frost'].includes(p.type)) unlock('rig', 'alchemist');
    if (p.type === 'zapper') unlock('rig', 'storm');
    if (isRig('golden')) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * 0.25); addScore(300); }
    G.zoomPunch = 0.07;
    G.cheerUntil = G.t + 1.0; try { window.RigMusic.cheer('evo'); } catch (e) { /* no music */ }

    let foundN = 0;
    try {
      const found = JSON.parse(localStorage.getItem('sitin_evos') || '[]');
      if (!found.includes(p.type)) { found.push(p.type); localStorage.setItem('sitin_evos', JSON.stringify(found)); }
      foundN = found.length;
    } catch (e) { /* fine */ }
    unlock('bp', 'drone');
    if (foundN >= 3) unlock('rig', 'tinker');
  }

  // ---- Drawing ---------------------------------------------------------------------------------------------
  // Extra palette for the world drawing (rig/themes/sitin.js recolours it to paper and navy ink).
  const GFX = {
    ground: '#B89A6E', ground2: '#9E7E54', groundL: '#CDB289', rock: '#857565', rockD: '#5C4F44', rockL: '#A8978A',
    metal: '#9A9D96', metalD: '#6C6F6A', metalDD: '#4C4E4B', metalL: '#C9CCC5', deck: '#83867F', hazard: '#E8B52E', ink: '#1E1A17',
    crystal: '#4FC7C0', crystalD: '#2A8580', core: '#FFB347', glow: 'rgba(255,170,80,', light: 'rgba(255,214,150,', vig: 'rgba(40,24,10,', lineW: 2.4
  };
  // ---- Theme layer ------------------------------------------------------------------------------------------
  // Tree's Company's names, words, drawings and colours come from rig/themes/sitin.js (window.RIG_THEME): it can rename
  // and re-describe anything, swap any picture, replace how an enemy or part is drawn, recolour the world and the menus,
  // and swap sounds. Nothing here changes how the game plays.
  const TEXT_KEYS = ['name', 'short', 'desc', 'blurb', 'twist', 'how', 'tip', 'txt', 'label', 'title', 'risk', 'reward', 'per', 'trait', 'about'];
  let wordRx = null;
  let wordMap = null;
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  // words: { ore: 'gems' } swaps whole words anywhere players read them (keeps UPPER / Capital case);
  // say: { 'BOSS DOWN': 'BOSS BUSTED' } swaps one exact line
  function swapWords(s) {
    if (typeof s !== 'string' || !s) return s;
    const say = THEME.say;
    if (say) { const tr = s.trim(); if (tr && say[tr] !== undefined) return s.replace(tr, say[tr]); }
    if (!wordRx) return s;
    return s.replace(wordRx, (m) => {
      const to = wordMap[m.toLowerCase()];
      if (m.length > 1 && m === m.toUpperCase() && m !== m.toLowerCase()) return to.toUpperCase();
      if (m[0] !== m[0].toLowerCase()) return to[0].toUpperCase() + to.slice(1);
      return to;
    });
  }
  function deepMerge(dst, src) {
    Object.keys(src).forEach((k) => { if (isObj(src[k]) && isObj(dst[k])) deepMerge(dst[k], src[k]); else dst[k] = src[k]; });
    return dst;
  }
  // merge a theme's entries into a content table: objects by id, arrays by `id` (or `name`, or index)
  function mergeTable(table, over) {
    if (!over) return;
    Object.keys(over).forEach((id) => {
      const dst = Array.isArray(table) ? (table.find((x) => x && (x.id === id || x.name === id)) || table[+id]) : table[id];
      if (dst && isObj(over[id])) deepMerge(dst, over[id]);
      else if (!dst && !Array.isArray(table)) table[id] = over[id];
    });
  }
  function swapTableText(o, seen) {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    Object.keys(o).forEach((k) => {
      const v = o[k];
      if (typeof v === 'string' && TEXT_KEYS.includes(k)) o[k] = swapWords(v);
      else if (Array.isArray(v) && TEXT_KEYS.includes(k)) o[k] = v.map((x) => (typeof x === 'string' ? swapWords(x) : x));
      else if (v && typeof v === 'object') swapTableText(v, seen);
    });
  }
  // a menu portrait for an enemy the theme draws itself
  function drawnPortrait(type, px = 96) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const keep = ctx; ctx = c.getContext('2d');
    try { ctx.translate(px / 2, px / 2); DRAW.enemy[type](ctx, { type, d: ENEMIES[type], hp: 1, maxHp: 1, x: 0, y: 0 }, { size: px * 0.8, t: 0, flash: 0, face: 1, colors: P, world: GFX }); } catch (e) { /* theme draw failed */ }
    ctx = keep;
    return c.toDataURL();
  }
  function themeEnemies(over) {
    Object.keys(over || {}).forEach((id) => {
      const d = ENEMIES[id];
      if (!d) return;
      const o = Object.assign({}, over[id]);
      if (o.name) { GUIDE[id] = [o.name, (GUIDE[id] || [])[1] || '']; if (d.boss) d.name = o.name.toUpperCase(); }
      if (o.about) GUIDE[id] = [(GUIDE[id] || [id])[0], o.about];
      if (NICE[id] && (o.name || o.plural || o.hint !== undefined)) {
        const m = /^(.*?)(\s*\(.*\))?$/.exec(NICE[id]);
        const hint = o.hint !== undefined ? (o.hint ? ` (${o.hint})` : '') : m[2] || '';
        NICE[id] = (o.plural || (o.name ? `${o.name}s` : m[1])) + hint;
      }
      if (o.tip) d.tip = o.tip;
      if (o.draw) DRAW.enemy[id] = o.draw;
      ['name', 'plural', 'hint', 'about', 'tip', 'sprite', 'draw'].forEach((k) => delete o[k]);
      deepMerge(d, o);
    });
  }
  function themeParts(over) {
    Object.keys(over || {}).forEach((id) => {
      const p = PARTS[id];
      if (!p) return;
      const o = Object.assign({}, over[id]);
      if (o.card) CARD_TXT[id] = o.card;
      if (o.evo) {
        const ev = Object.assign({}, o.evo);
        if (ev.card) EVO_CARD_TXT[id] = ev.card;
        ['card', 'sprite'].forEach((k) => delete ev[k]);
        if (EVO[id]) deepMerge(EVO[id], ev);
      }
      if (o.draw) DRAW.part[id] = o.draw;
      ['card', 'evo', 'sprite', 'draw'].forEach((k) => delete o[k]);
      deepMerge(p, o);
    });
  }
  function applyTheme() {
    const T = THEME;
    const pick = (o) => (o ? Object.assign({}, o.all || {}, o.ink || {}) : {}); // a theme's `all` and `ink` colours
    // words first, so a theme's own new text is never swapped twice
    if (T.words && Object.keys(T.words).length) {
      wordMap = {};
      Object.keys(T.words).forEach((k) => { wordMap[k.toLowerCase()] = T.words[k]; });
      const keys = Object.keys(wordMap).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      wordRx = new RegExp(`\\b(?:${keys.join('|')})\\b`, 'gi');
    }
    if (wordRx || T.say) {
      const seen = new Set();
      [PARTS, EVO, RIGS, IDENT, SITES, ENEMIES, MODS, PERKS, WAVE_EVENTS, DROPS, CONTRACTS, FEATS, MEDALS, HAZ, RUN_TWISTS, MIX].forEach((t) => swapTableText(t, seen));
      [NICE, CARD_TXT, EVO_CARD_TXT, BLUEPRINTS].forEach((t) => Object.keys(t).forEach((k) => { t[k] = swapWords(t[k]); }));
      Object.keys(GUIDE).forEach((k) => { GUIDE[k] = GUIDE[k].map(swapWords); });
      MASTERY_PERKS.forEach((s, i) => { MASTERY_PERKS[i] = swapWords(s); });
    }
    themeEnemies(T.enemies);
    themeParts(T.parts);
    mergeTable(RIGS, T.rigs);
    const sites = T.sites || {};
    Object.keys(sites).forEach((id) => { const o = Object.assign({}, sites[id]); mergeTable(SITES, { [id]: o }); });
    mergeTable(MODS, T.mods); mergeTable(PERKS, T.perks); mergeTable(WAVE_EVENTS, T.events); mergeTable(DROPS, T.drops);
    mergeTable(CONTRACTS, T.contracts); mergeTable(FEATS, T.feats);
    mergeTable(MEDALS, T.medals); mergeTable(HAZ, T.hazards);
    mergeTable(RUN_TWISTS, T.twists);
    // colours: `colors` = UI-on-canvas palette (P), `world` = ground/metal/rock palette (GFX), `css` = menu CSS variables
    deepMerge(P, pick(T.colors));
    deepMerge(GFX, pick(T.world));
    const css = pick(T.css);
    Object.keys(css).forEach((k) => document.documentElement.style.setProperty(k, css[k]));
    // ui: { 'css selector': 'new html' } for the fixed page text (logo, title, buttons)
    // (an element that holds game controls, anything with an id inside it, is left alone so the menus keep working)
    Object.keys(T.ui || {}).forEach((sel) => {
      try { document.querySelectorAll(sel).forEach((el) => { if (el.querySelector('[id]')) console.warn(`theme ui: "${sel}" holds game controls, skipped`); else el.innerHTML = T.ui[sel]; }); } catch (e) { console.warn(`theme ui: bad selector "${sel}"`); }
    });
    if (wordRx || T.say) watchWords();
  }
  // words/say on everything else: page text as it changes, and text drawn on the canvas
  function watchWords() {
    const done = new WeakMap();
    const fix = (n) => {
      if (n.nodeType === 1) { if (!/^(SCRIPT|STYLE|CANVAS)$/.test(n.tagName)) n.childNodes.forEach(fix); return; }
      if (n.nodeType !== 3 || done.get(n) === n.data) return;
      if (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) return; // never rewrite code (it turned 'rig/' paths into 'tree/')
      const out = swapWords(n.data);
      if (out !== n.data) n.data = out;
      done.set(n, n.data);
    };
    fix(document.body);
    document.title = swapWords(document.title);
    new MutationObserver((ms) => ms.forEach((m) => { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); }))
      .observe(document.body, { subtree: true, childList: true, characterData: true });
    const cache = new Map();
    const sw = (s) => { if (typeof s !== 'string') return s; let o = cache.get(s); if (o === undefined) { o = swapWords(s); if (cache.size < 4000) cache.set(s, o); } return o; };
    const C2 = CanvasRenderingContext2D.prototype;
    const fill = C2.fillText; const stroke = C2.strokeText; const meas = C2.measureText;
    C2.fillText = function (s, ...a) { return fill.call(this, sw(s), ...a); };
    C2.strokeText = function (s, ...a) { return stroke.call(this, sw(s), ...a); };
    C2.measureText = function (s) { return meas.call(this, sw(s)); };
  }
  applyTheme();
  const GFX_BASE = Object.assign({}, GFX);
  let siteNow = null;
  function applySite(id) {
    if (siteNow === id) return;
    siteNow = id;
    Object.assign(GFX, GFX_BASE, (SITES[id] || SITES.quarry).ink);
    groundCache = null;
  }
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // The terrain is painted once per screen size: a drilled crater around the rig,
  // rubble on its rim, cracks radiating out, rock outcrops and ore crystals.
  let groundCache = null;
  // Sit-In: a sheet of paper with doodles for whichever place the tree is in
  // Tree's Company: the afternoon wears on (the light warms wave by wave) and some runs get a breeze or a drizzle.
  // Screen space, drawn over the page; nothing here is tappable. Not on the 3 A.M. site.
  let sky = []; let skyT = 0;
  function drawSky() {
    if (!G || G.siteId === 'shaft' || G.state === 'title') return;
    if (G.weather === undefined) G.weather = ['clear', 'clear', 'breeze', 'breeze', 'drizzle'][Math.floor(Math.random() * 5)];
    const u = clamp((G.wave - 1) / Math.max(1, WAVES - 1), 0, 1);
    if (u > 0.02) { // late-afternoon light
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(255,${Math.round(214 - 40 * u)},${Math.round(170 - 60 * u)},${(0.05 + 0.2 * u).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    const dt = clamp(G.t - skyT, 0, 0.1); skyT = G.t;
    const want = G.weather === 'breeze' ? 7 : G.weather === 'drizzle' ? (W < 640 ? 34 : 60) : 0;
    while (sky.length < want) sky.push({ x: Math.random() * W, y: Math.random() * H, s: 0.7 + Math.random() * 0.6, ph: Math.random() * TAU });
    if (sky.length > want) sky.length = want;
    if (!want) return;
    ctx.save();
    sky.forEach((q) => {
      if (G.weather === 'breeze') {
        q.x += (60 + 40 * q.s) * dt; q.y += Math.sin(G.t * 1.7 + q.ph) * 22 * dt + 8 * dt; q.ph += dt;
        if (q.x > W + 20) { q.x = -20; q.y = Math.random() * H; }
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.sin(G.t * 3 + q.ph) * 0.9); ctx.globalAlpha = 0.6;
        const L = 8 * q.s; // a pointed green leaf with a vein, so it never looks like an acorn
        ctx.fillStyle = q.s > 1 ? '#BFD99F' : '#9CC27A'; ctx.strokeStyle = 'rgba(35,38,77,0.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(0, -L * 0.55, L, 0); ctx.quadraticCurveTo(0, L * 0.55, -L, 0); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-L * 0.8, 0); ctx.lineTo(L * 0.8, 0); ctx.stroke();
        ctx.restore();
      } else {
        q.x -= 70 * dt; q.y += 420 * q.s * dt;
        if (q.y > H + 10) { q.y = -10; q.x = Math.random() * (W + 60); }
        ctx.strokeStyle = 'rgba(59,127,184,0.28)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - 3, q.y + 10 * q.s); ctx.stroke();
      }
    });
    ctx.restore();
  }
  function paperGround(g, R, rnd, site) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    // faint ruled lines, like a notebook
    g.strokeStyle = 'rgba(80,120,200,0.10)'; g.lineWidth = 1.5;
    for (let y = -R; y < R; y += 34) { g.beginPath(); g.moveTo(-R, y); g.lineTo(R, y); g.stroke(); }
    g.strokeStyle = 'rgba(217,72,59,0.12)'; g.beginPath(); g.moveTo(-R * 0.86, -R); g.lineTo(-R * 0.86, R); g.stroke();
    const id = siteNow;
    const tuft = (x, y, s) => { g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.6, y - s * 1.6, x - s * 0.2, y - s * 2); g.moveTo(x, y); g.lineTo(x + s * 0.1, y - s * 2.4); g.moveTo(x + s, y); g.quadraticCurveTo(x + s * 0.6, y - s * 1.4, x + s * 0.4, y - s * 2); g.stroke(); };
    g.strokeStyle = 'rgba(35,38,77,0.22)'; g.lineWidth = 2;
    // the place, in doodles
    if (id === 'frost') { // the 18th hole: fairway stripes, a flag, bunkers
      g.fillStyle = 'rgba(156,194,122,0.16)';
      for (let k = -6; k < 6; k++) { g.save(); g.rotate(0.5); g.fillRect(k * 120, -R * 1.5, 60, R * 3); g.restore(); }
      for (let k = 0; k < 6; k++) { const a = rnd() * TAU; const r = 260 + rnd() * 500; g.fillStyle = 'rgba(233,196,106,0.25)'; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 50 + rnd() * 40, 24 + rnd() * 20, rnd() * 3, 0, TAU); g.fill(); g.stroke(); }
      g.save(); g.translate(R * 0.45, -R * 0.4); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -70); g.stroke(); g.fillStyle = 'rgba(217,72,59,0.5)'; g.beginPath(); g.moveTo(0, -70); g.lineTo(34, -60); g.lineTo(0, -50); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, 0, 14, 5, 0, 0, TAU); g.stroke(); g.restore();
    } else if (id === 'magma') { // the car park: bays, arrows, a trolley bay
      g.strokeStyle = 'rgba(35,38,77,0.18)'; g.lineWidth = 3;
      for (let x = -R; x < R; x += 90) for (let y = -R; y < R; y += 260) { if (Math.hypot(x, y) < 240) continue; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 120); g.stroke(); }
      g.fillStyle = 'rgba(35,38,77,0.08)'; g.font = "700 60px 'Shantell Sans', sans-serif"; g.textAlign = 'center';
      g.fillText('P', -R * 0.5, -R * 0.5); g.fillText('→', R * 0.4, R * 0.55); g.fillText('SLOW', -R * 0.4, R * 0.6);
    } else if (id === 'crystal') { // the visitor centre: path, benches, an information board
      g.strokeStyle = 'rgba(35,38,77,0.2)'; g.setLineDash([2, 10]); g.lineWidth = 3;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, 300 + k * 220, 0, TAU); g.stroke(); }
      g.setLineDash([]);
      for (let k = 0; k < 5; k++) { const a = rnd() * TAU; const r = 340 + rnd() * 400; g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.strokeRect(-26, -6, 52, 12); g.restore(); }
      g.save(); g.translate(-R * 0.45, R * 0.4); g.strokeRect(-50, -60, 100, 60); g.fillStyle = 'rgba(35,38,77,0.2)'; g.font = "600 16px 'Shantell Sans', sans-serif"; g.textAlign = 'center'; g.fillText('PLEASE DO NOT', 0, -36); g.fillText('CLIMB THE TREE', 0, -16); g.restore();
    } else if (id === 'gold') { // the fundraiser lawn: bunting and marquees
      for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.4; const r = 420 + rnd() * 300; g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.beginPath(); g.moveTo(-60, 30); g.lineTo(-60, -20); g.lineTo(0, -50); g.lineTo(60, -20); g.lineTo(60, 30); g.stroke(); g.restore(); }
      g.lineWidth = 1.5; for (let k = 0; k < 3; k++) { const y = -R * 0.7 + k * R * 0.7; g.beginPath(); g.moveTo(-R, y); g.quadraticCurveTo(0, y + 60, R, y); g.stroke(); for (let x = -R; x < R; x += 40) { const yy = y + 60 * (1 - Math.pow(x / R, 2)) * 0.5; g.fillStyle = ['rgba(217,72,59,0.3)', 'rgba(242,217,78,0.4)', 'rgba(74,123,209,0.3)'][Math.abs(Math.round(x / 40)) % 3]; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + 10, yy + 18); g.lineTo(x + 20, yy); g.fill(); } }
    } else { // the cul-de-sac (and 3 A.M.): kerbs, a turning circle, a wheelie bin
      g.strokeStyle = 'rgba(35,38,77,0.18)'; g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, 330, 0, TAU); g.stroke();
      g.setLineDash([24, 18]); g.beginPath(); g.arc(0, 0, 520, 0, TAU); g.stroke(); g.setLineDash([]);
      g.save(); g.translate(R * 0.55, R * 0.35); g.strokeRect(-14, -30, 28, 40); g.beginPath(); g.arc(-8, 12, 5, 0, TAU); g.stroke(); g.restore();
      g.fillStyle = 'rgba(35,38,77,0.07)'; g.font = "700 44px 'Shantell Sans', sans-serif"; g.textAlign = 'center'; g.fillText('NO TURNING', -R * 0.45, -R * 0.55);
    }
    // Tree's Company: bigger doodles out towards the edges, so each place reads as somewhere
    {
      const ink = 'rgba(35,38,77,0.26)';
      const spots = (n, r0) => { const out = []; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rnd() * 0.6; const r = r0 + rnd() * (R * 0.85 - r0); out.push([Math.cos(a) * r, Math.sin(a) * r, 0.9 + rnd() * 0.4]); } return out; };
      const house = (x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(-40, -30, 80, 56); g.beginPath(); g.moveTo(-48, -28); g.lineTo(0, -64); g.lineTo(48, -28); g.stroke(); g.strokeRect(-10, 4, 20, 22); g.strokeRect(-32, -18, 16, 14); g.strokeRect(16, -18, 16, 14); g.restore(); };
      const car = (x, y, k, rot) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.strokeStyle = ink; g.lineWidth = 2.5; g.beginPath(); if (g.roundRect) g.roundRect(-34, -16, 68, 32, 8); else g.rect(-34, -16, 68, 32); g.stroke(); g.strokeRect(-14, -12, 26, 24); g.restore(); };
      const cart = (x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(-26, -14, 52, 28); g.beginPath(); g.moveTo(-26, -14); g.lineTo(-18, -34); g.lineTo(22, -34); g.lineTo(26, -14); g.stroke(); g.beginPath(); g.arc(-16, 16, 6, 0, TAU); g.arc(16, 16, 6, 0, TAU); g.stroke(); g.restore(); };
      const hut = (x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(-36, -24, 72, 48); g.beginPath(); g.moveTo(-44, -22); g.lineTo(44, -22); g.lineTo(30, -40); g.lineTo(-30, -40); g.closePath(); g.stroke(); g.fillStyle = ink; g.font = "600 13px 'Shantell Sans', sans-serif"; g.textAlign = 'center'; g.fillText('i', 0, 6); g.restore(); };
      const castle = (x, y, k) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-44, 24); g.lineTo(-44, -20); for (let q = 0; q < 4; q++) { g.lineTo(-44 + q * 22 + 6, -20); g.lineTo(-44 + q * 22 + 6, -30); g.lineTo(-44 + q * 22 + 16, -30); g.lineTo(-44 + q * 22 + 16, -20); } g.lineTo(44, -20); g.lineTo(44, 24); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 24, 14, Math.PI, 0); g.stroke(); g.restore(); };
      if (id === 'frost') spots(3, 520).forEach(([x, y, k]) => cart(x, y, k));
      else if (id === 'magma') spots(6, 460).forEach(([x, y, k], q) => car(x, y, k, q % 2 ? Math.PI / 2 : 0));
      else if (id === 'crystal') spots(2, 520).forEach(([x, y, k]) => hut(x, y, k));
      else if (id === 'gold') spots(2, 520).forEach(([x, y, k]) => castle(x, y, k));
      else if (id !== 'shaft') spots(5, 520).forEach(([x, y, k]) => house(x, y, k));
    }
    // grass tufts and little scribbles everywhere (kept away from the tree, where people crowd)
    g.strokeStyle = 'rgba(63,122,58,0.35)'; g.lineWidth = 1.6;
    for (let i = 0; i < 140; i++) { const a = rnd() * TAU; const r = 180 + rnd() * R; tuft(Math.cos(a) * r, Math.sin(a) * r, 3 + rnd() * 3); }
    g.fillStyle = 'rgba(35,38,77,0.18)';
    for (let i = 0; i < 160; i++) { const a = rnd() * TAU; const r = 160 + rnd() * R; g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1.6, 1.6); }
    // the tree's own shadow and a ring of fallen leaves
    const cg = g.createRadialGradient(0, 0, 40, 0, 0, 170);
    cg.addColorStop(0, 'rgba(35,38,77,0.10)'); cg.addColorStop(1, 'rgba(35,38,77,0)');
    g.fillStyle = cg; g.beginPath(); g.arc(0, 0, 170, 0, TAU); g.fill();
    for (let i = 0; i < 40; i++) { const a = rnd() * TAU; const r = 90 + rnd() * 70; g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(rnd() * TAU); g.fillStyle = rnd() < 0.5 ? 'rgba(156,194,122,0.55)' : 'rgba(217,170,80,0.45)'; g.beginPath(); g.ellipse(0, 0, 5, 2.4, 0, 0, TAU); g.fill(); g.restore(); }
  }
  function groundTexture() {
    const key = `${Math.round(spawnR)}|${S.toFixed(3)}|${zoomIn()}|${siteNow}`;
    const site = SITES[siteNow] || SITES.quarry;
    if (groundCache && groundCache.key === key) return groundCache;
    const R = Math.ceil(Math.max(spawnR, viewR));
    const px = Math.min(2800, Math.ceil(2 * R * S * zoomIn())); // sharp at the closest zoom
    const k = px / (2 * R);
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, R * k, R * k);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const rnd = seeded(20261128 + site.seed);
    g.fillStyle = GFX.ground;
    g.fillRect(-R, -R, 2 * R, 2 * R);
    paperGround(g, R, rnd, site); groundCache = { key, c, R }; return groundCache;
  }
  function drawDecals() {
    G.decals.forEach((d) => {
      const a = clamp(d.life / d.max, 0, 1);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = a * (d.kind === 'scorch' ? 0.55 : 0.4);
      // Tree's Company: a few quick pencil marks, not a burn (the paper stays clean)
      ctx.globalAlpha = a * 0.22;
      ctx.strokeStyle = '#23264D'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) { const aa = k * 1.26; ctx.beginPath(); ctx.moveTo(Math.cos(aa) * d.r * 0.35, Math.sin(aa) * d.r * 0.35); ctx.lineTo(Math.cos(aa + 0.15) * d.r * 0.7, Math.sin(aa + 0.15) * d.r * 0.7); ctx.stroke(); }
      ctx.restore();
    });
  }
  // red "INCOMING" lanes show where packs will come from (live during waves; the next wave on the reward screen)
  const DANGER_RGB = '201,52,42';
  function dangerList() {
    if (G.state === 'playing') return G.plan.pushes.filter(incoming).map((p) => ({ dir: p.dir, live: true, boss: p.boss, fade: G.waveT < p.t ? 1 : clamp(1 - (G.waveT - p.t) / (p.types.length * 0.22 + 4), 0, 1) }));
    if (G.state === 'reward' && G.plan) return G.plan.dirs.map((n) => ({ dir: DIRS.find((d) => d.name === n), live: false }));
    return [];
  }
  function drawDangerWedges() {
    if (!SHOW_LANES) return; // the rig aims itself now, so incoming-pack lanes are off (user request, PC build #8)
    dangerList().forEach((w) => {
      const a = w.dir.ang;
      const half = 0.38;
      const r0 = SLOT_R + 40;
      // kept light so enemies inside the lane stay readable; once the pack has arrived the lane eases out
      const fd = w.fade === undefined ? 1 : w.fade;
      if (fd <= 0) return;
      const alpha = (w.live ? 0.15 + Math.sin(G.t * 5) * 0.03 : 0.1) * fd;
      const wg = ctx.createRadialGradient(0, 0, r0, 0, 0, spawnR);
      wg.addColorStop(0, `rgba(${DANGER_RGB},${alpha * 0.35})`);
      wg.addColorStop(1, `rgba(${DANGER_RGB},${alpha})`);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.arc(0, 0, spawnR, a - half, a + half);
      ctx.closePath();
      ctx.fillStyle = wg;
      ctx.fill();
      // hazard-striped edges
      ctx.save();
      ctx.strokeStyle = `rgba(${DANGER_RGB},${(w.live ? 0.85 : 0.6) * fd})`;
      ctx.lineWidth = w.live ? 3.5 : 3;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -G.t * 60;
      [a - half, a + half].forEach((e) => { ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(e) * spawnR, Math.sin(e) * spawnR); ctx.stroke(); });
      ctx.restore();
      // chevrons marching toward the rig
      ctx.strokeStyle = `rgba(${DANGER_RGB},${(w.live ? 0.5 : 0.35) * fd})`;
      ctx.lineWidth = w.live ? 4.5 : 3.5;
      ctx.lineCap = 'round';
      const sp = w.live ? 140 : 45;
      for (let k = 0; k < 5; k++) {
        const r = SLOT_R + 80 + ((k * 80 - G.t * sp) % 400 + 400) % 400;
        const cx = Math.cos(a) * r;
        const cy = Math.sin(a) * r;
        const px = -Math.sin(a) * 18;
        const py = Math.cos(a) * 18;
        ctx.beginPath(); ctx.moveTo(cx + px + Math.cos(a) * 14, cy + py + Math.sin(a) * 14); ctx.lineTo(cx, cy); ctx.lineTo(cx - px + Math.cos(a) * 14, cy - py + Math.sin(a) * 14); ctx.stroke();
      }
      ctx.lineCap = 'butt';
    });
  }
  // each part's coverage: a short soft fan (shields: a shimmering energy arc)
  function drawCones() {
    G.slots.forEach((slot, i) => {
      const p = slot.part;
      if (!p || !PARTS[p.type].range) return;
      const st = stats(p);
      const pos = slotWorld(i);
      if (p.type === 'shield') {
        const a0 = pos.a - Math.PI / 4 + 0.06;
        const a1 = pos.a + Math.PI / 4 - 0.06;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) {
          ctx.strokeStyle = `rgba(62,138,128,${0.35 - k * 0.1})`;
          ctx.lineWidth = 10 - k * 3;
          ctx.beginPath(); ctx.arc(0, 0, SLOT_R + 26 + k * 2 + Math.sin(G.t * 4 + k) * 1.5, a0, a1); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = P.cool; ctx.lineWidth = 2;
        ctx.setLineDash([3, 5]);
        ctx.beginPath(); ctx.arc(0, 0, SLOT_R + 34, a0, a1); ctx.stroke();
        ctx.setLineDash([]);
        return;
      }
      const r = Math.min(st.range, 230);
      const g = ctx.createRadialGradient(pos.x, pos.y, 10, pos.x, pos.y, r);
      const cc = p.type === 'frost' ? 'rgba(168,236,255,' : P.cone;
      g.addColorStop(0, `${cc}${((p.type === 'frost' ? 0.22 : 0.14) + p.fireT * 0.3) * 0.6})`);
      g.addColorStop(1, `${cc}0)`);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.arc(pos.x, pos.y, r, pos.a - st.arc, pos.a + st.arc);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = p.type === 'frost' ? 'rgba(168,236,255,0.55)' : 'rgba(35,38,77,0.14)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.restore();
    });
  }
  function bolt(x, y, r = 2.2) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = GFX.metalL; ctx.fill();
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1; ctx.stroke();
  }
  // ---- Tree's Company: every tree has its own canopy, seen from above, in the same ink. Drawn every frame, so each
  // look is a handful of cheap paths: lumps (most trees), stalks (Bamboo), pads (Bonsai), strands (Willow), tufts (Monkey Puzzle).
  // fill/alt: leaf colours; N/R/lr: how many lumps, how far out, how big; deco: what sits on the lumps; bark: a ring of
  // trunk showing round the platform; shadow: [dx, dy, size] of the ground shadow (tall trees cast longer ones).
  const LOOKS = {
    prospector: { deco: 'acorns' },
    sequoia: { fill: '#A9CC86', alt: '#93BD72', big: 1.12, N: 20, deco: 'needles', bark: ['#B4643F', 'fibre'], shadow: [16, 24, 1.12] },
    apple: { deco: 'apples' },
    cactus: { fill: '#B9D99A', alt: '#A3CB80', deco: 'spines' },
    xmas: { fill: '#86B77F', alt: '#73A86C', deco: 'baubles', tinsel: 1 },
    bastion: { kind: 'baobab', shadow: [12, 16, 1.06] },
    overclocker: { kind: 'bamboo' },
    tinker: { fill: '#B5D395', alt: '#A2C682', roots: 1, shadow: [10, 16, 1.1] },
    navigator: { fill: '#8FB879', alt: '#7DA968', N: 26, R: 55, lr: 14, big: 1.04, bark: ['#A0522D', 'fibre'], shadow: [26, 34, 1] },
    trapper: { kind: 'willow', fill: '#D5E6A6', alt: '#C6DC92', N: 14, R: 42, lr: 15 },
    contractor: { fill: '#BCD0C9', alt: '#A7BFB8', deco: 'gum', bark: ['#E8E1CF', 'patches'] },
    pulsar: { kind: 'tufts' },
    daredevil: { kind: 'bonsai', shadow: [8, 12, 0.8] },
    conductor: { fill: '#D3C3EA', alt: '#BFA9E0', deco: 'blossom', petals: 1 },
    alchemist: { fill: '#5E7F57', alt: '#4C6B46', deco: 'berries' },
    storm: { fill: '#C6D4AB', alt: '#B1C293', scorch: 0.9 },
    golden: { fill: '#F2DC86', alt: '#E8C85C', deco: 'fans' }
  };
  const lookOf = (id) => LOOKS[id] || LOOKS.prospector;
  const HURT_LEAF = '#F2C9BF';
  const bareRank = (k, N) => (k * 11) % N; // which lumps go bare first as the bark drops (spread round the ring)
  function twig(K, x, y, a) { K.pen(ctx, 2, K.INK); K.ln(ctx, x * 0.6, y * 0.6, x * 1.15, y * 1.15, 0.8); K.ln(ctx, x, y, x + Math.cos(a + 0.8) * 10, y + Math.sin(a + 0.8) * 10, 0.4); }
  function lumpDeco(K, L, k, x, y, lr, a) {
    const d = L.deco;
    if (d === 'acorns') { if (k % 2 === 1) K.acorn(ctx, x + Math.cos(a) * 4, y + Math.sin(a) * 4, 8, a + 1.2); }
    else if (d === 'apples') { if (k % 2 === 0) { K.dot(ctx, x + 6, y - 2, 4.2, '#D9483B'); K.dot(ctx, x + 7.5, y - 3.5, 1.2, '#FFFFFF'); } }
    else if (d === 'spines') { K.pen(ctx, 1.2, K.INK); for (let j = 0; j < 3; j++) { const sa = a + (j - 1) * 0.5; K.ln(ctx, x + Math.cos(sa) * lr * 0.9, y + Math.sin(sa) * lr * 0.9, x + Math.cos(sa) * (lr + 6), y + Math.sin(sa) * (lr + 6), 0); } }
    else if (d === 'baubles') { if (k % 2 === 1) { K.pen(ctx, 1.2, K.INK); K.circ(ctx, x + 4, y + 4, 3.6, ['#D9483B', '#E9B634', '#4A7BD1'][k % 3]); } }
    else if (d === 'needles') { K.pen(ctx, 1, 'rgba(35,38,77,0.45)'); for (let j = -1; j <= 1; j++) { const sa = a + j * 0.55; K.ln(ctx, x, y, x + Math.cos(sa) * lr * 0.7, y + Math.sin(sa) * lr * 0.7, 0); } }
    else if (d === 'gum') { K.pen(ctx, 1, K.INK); K.oval(ctx, x + Math.cos(a + 1) * 5, y + Math.sin(a + 1) * 5, 8, 2.2, a + 0.5, '#93ADA6'); if (k % 2) K.oval(ctx, x - Math.cos(a + 1) * 6, y - Math.sin(a + 1) * 6, 7, 2, a - 0.4, '#DCE7E2'); }
    else if (d === 'blossom') { for (let j = 0; j < 3; j++) { const sa = k * 2.1 + j * 2.1; K.dot(ctx, x + Math.cos(sa) * lr * 0.5, y + Math.sin(sa) * lr * 0.5, 2.6, j ? '#9B6FD0' : '#7C4FB8'); } K.dot(ctx, x + 2, y - 1, 1.3, '#FFFFFF'); }
    else if (d === 'berries') { if (k % 2 === 0) { K.dot(ctx, x + 5, y + 2, 3, '#D3352E'); K.dot(ctx, x - 3, y + 6, 2.6, '#D3352E'); K.dot(ctx, x + 5.8, y + 1.2, 0.9, '#FFFFFF'); } }
    else if (d === 'fans') { // ginkgo leaves: little gold fans
      K.pen(ctx, 0.9, K.INK);
      for (let j = 0; j < 2; j++) { const fa = a + (j ? 2.4 : -0.8) + k; const fx = x + Math.cos(fa) * lr * 0.45, fy = y + Math.sin(fa) * lr * 0.45; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.arc(fx, fy, 6.5, fa - 0.7, fa + 0.7); ctx.closePath(); ctx.fillStyle = j ? '#FFF0B8' : '#E3B23C'; ctx.fill(); ctx.stroke(); }
    }
  }
  // the usual canopy: a lumpy ring of leaves; lumps go bare (twigs) as the bark drops
  function canopyLumps(K, L, pct, t, hurt) {
    const N = L.N || 18, R0 = L.R || 50, LR = L.lr || 19;
    const leafy = Math.ceil(N * (0.35 + pct * 0.65));
    const fill = L.fill || K.LEAF, alt = L.alt || '#BFD99F';
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU + 0.1;
      const r = R0 + Math.sin(k * 2.3) * 4;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const scar = L.scorch !== undefined && Math.abs(angDiff(a, L.scorch)) < 0.42; // the Elm's lightning split stays bare
      if (scar || bareRank(k, N) >= leafy) { twig(K, x, y, a); continue; }
      const lr = LR + Math.sin(k * 1.7) * 3 + Math.sin(t * 2 + k) * 0.8;
      K.pen(ctx, 2.2, K.INK);
      K.circ(ctx, x, y, lr, hurt ? HURT_LEAF : k % 3 ? fill : alt);
      if (!hurt && L.deco) decoQ.push([k, x, y, lr, a]);
    }
    ctx.fillStyle = hurt ? HURT_LEAF : fill; ctx.beginPath(); ctx.arc(0, 0, R0, 0, TAU); ctx.fill(); // the middle, so the lumps read as one canopy
    for (let i = 0; i < decoQ.length; i++) { const q = decoQ[i]; lumpDeco(K, L, q[0], q[1], q[2], q[3], q[4]); } // apples, baubles etc. sit on top
    decoQ.length = 0;
  }
  const decoQ = [];
  function drawCanopy(K, id, pct, t, hurt) {
    const L = lookOf(id);
    const kind = L.kind;
    if (kind === 'bamboo') { // segmented green stalks, fanning out; bare ones yellow and stubby
      const M = 16; const leafy = Math.ceil(M * (0.35 + pct * 0.65));
      ctx.fillStyle = hurt ? HURT_LEAF : '#C9DFA6'; ctx.beginPath(); ctx.arc(0, 0, 38, 0, TAU); ctx.fill();
      for (let k = 0; k < M; k++) {
        const a = (k / M) * TAU + Math.sin(k * 3.1) * 0.12 + Math.sin(t * 0.9 + k) * 0.012;
        const bare = bareRank(k, M) >= leafy;
        const len = bare ? 50 : 70 + Math.sin(k * 1.9) * 9;
        const c = Math.cos(a), s = Math.sin(a);
        K.pen(ctx, 7.5, K.INK); K.ln(ctx, c * 28, s * 28, c * len, s * len, 0.25);
        K.pen(ctx, 4.6, hurt ? HURT_LEAF : bare ? '#D9CF8F' : k % 3 ? '#9CC66C' : '#86B65A'); K.ln(ctx, c * 28, s * 28, c * len, s * len, 0.25);
        K.pen(ctx, 1.3, K.INK); // the rings on the stalk
        for (let d = 40; d < len - 4; d += 13) K.ln(ctx, c * d - s * 3.6, s * d + c * 3.6, c * d + s * 3.6, s * d - c * 3.6, 0);
        if (!bare) { K.pen(ctx, 1, K.INK); K.oval(ctx, c * (len + 4) - s * 5, s * (len + 4) + c * 5, 9, 2.4, a + 0.7, '#7FB45A'); K.oval(ctx, c * (len + 2) + s * 5, s * (len + 2) - c * 5, 8, 2.2, a - 0.7, '#A8D07C'); }
      }
      return;
    }
    if (kind === 'baobab') { // a fat, pale trunk with a flat, sparse crown of small leaf clumps on stubby branches
      K.pen(ctx, 2.4, K.INK); K.circ(ctx, 0, 0, 52, hurt ? '#F1D3C8' : '#DCCAB2');
      K.pen(ctx, 1.1, 'rgba(35,38,77,0.4)'); for (let k = 0; k < 7; k++) { const a = k * 0.9; ctx.beginPath(); ctx.arc(0, 0, 41 + (k % 3) * 3.5, a, a + 0.7); ctx.stroke(); }
      const M = 9; const leafy = Math.ceil(M * (0.35 + pct * 0.65));
      for (let k = 0; k < M; k++) {
        const a = (k / M) * TAU + 0.3; const c = Math.cos(a), s = Math.sin(a);
        K.pen(ctx, 5, K.INK); K.ln(ctx, c * 48, s * 48, c * 64, s * 64, 0.5); K.pen(ctx, 3, '#C9B497'); K.ln(ctx, c * 48, s * 48, c * 64, s * 64, 0.5);
        if (bareRank(k, M) >= leafy) continue;
        K.pen(ctx, 1.8, K.INK); K.oval(ctx, c * 68, s * 68, 13 + Math.sin(k * 1.3) * 2, 9, a + Math.PI / 2, hurt ? HURT_LEAF : k % 2 ? '#B9CF8C' : '#A9C27A');
      }
      return;
    }
    if (kind === 'bonsai') { // a small tree of round cloud pads on twisty little branches
      const pads = [[0.5, 50, 17], [1.75, 54, 15], [2.9, 48, 16], [4.1, 55, 15], [5.3, 50, 17]];
      const leafy = Math.ceil(pads.length * (0.35 + pct * 0.65));
      ctx.fillStyle = hurt ? HURT_LEAF : '#C9DFA6'; ctx.beginPath(); ctx.arc(0, 0, 37, 0, TAU); ctx.fill();
      pads.forEach(([a, r, pr], k) => {
        const c = Math.cos(a), s = Math.sin(a); const x = c * r, y = s * r;
        K.pen(ctx, 5, K.INK); K.ln(ctx, c * 28, s * 28, x, y, 2); K.pen(ctx, 3, '#A27852'); K.ln(ctx, c * 28, s * 28, x, y, 2);
        if (bareRank(k, pads.length) >= leafy) { twig(K, x, y, a); return; }
        K.pen(ctx, 2.2, K.INK); K.circ(ctx, x, y, pr, hurt ? HURT_LEAF : '#9EC47B');
        K.pen(ctx, 1.4, K.INK); K.circ(ctx, x - c * 3, y - s * 3, pr * 0.62, hurt ? HURT_LEAF : '#B7D594');
        K.pen(ctx, 1, 'rgba(35,38,77,0.5)'); ctx.beginPath(); ctx.arc(x, y, pr * 0.35, a + 2, a + 3.6); ctx.stroke();
      });
      return;
    }
    if (kind === 'tufts') { // Monkey Puzzle: layers of spiky, dark tufts
      const layer = (N, R0, lr, off, f1, f2) => {
        const leafy = Math.ceil(N * (0.35 + pct * 0.65));
        for (let k = 0; k < N; k++) {
          const a = (k / N) * TAU + off; const x = Math.cos(a) * R0, y = Math.sin(a) * R0;
          if (bareRank(k, N) >= leafy) { twig(K, x, y, a); continue; }
          ctx.beginPath();
          for (let j = 0; j <= 18; j++) { const sa = a + k + (j / 18) * TAU; const rr = j % 2 ? lr * 0.5 : lr + 3 + K.jit(j, k) * 2; ctx[j ? 'lineTo' : 'moveTo'](x + Math.cos(sa) * rr, y + Math.sin(sa) * rr); }
          ctx.closePath(); ctx.fillStyle = hurt ? HURT_LEAF : k % 2 ? f1 : f2; ctx.fill(); K.pen(ctx, 1.6, K.INK); ctx.stroke();
        }
      };
      ctx.fillStyle = hurt ? HURT_LEAF : '#94BA7C'; ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.fill();
      layer(14, 60, 14, 0.1, '#7FA86A', '#6F9A5C');
      layer(11, 44, 13, 0.35, '#9CC283', '#8BB575');
      return;
    }
    if (kind === 'willow') { // long strands hanging out past the edge, swaying; then a softer crown on top
      const S = 30; const leafy = Math.ceil(S * (0.35 + pct * 0.65));
      for (let k = 0; k < S; k++) {
        if (bareRank(k, S) >= leafy) continue;
        const a = (k / S) * TAU + Math.sin(k * 2.7) * 0.06; const c = Math.cos(a), s = Math.sin(a);
        const len = 84 + Math.sin(k * 2.7) * 9; const sw = Math.sin(t * 1.1 + k * 0.7) * 4;
        const ex = c * len - s * sw, ey = s * len + c * sw, mx = c * len * 0.7 - s * sw * 0.4 + s * 5, my = s * len * 0.7 + c * sw * 0.4 - c * 5;
        K.pen(ctx, 2.6, K.INK); ctx.beginPath(); ctx.moveTo(c * 44, s * 44); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        K.pen(ctx, 1.4, hurt ? HURT_LEAF : k % 2 ? '#A9CC6E' : '#C3DC8A'); ctx.stroke();
        K.pen(ctx, 1.1, '#7FA650'); for (let j = 1; j <= 2; j++) { const q = 0.55 + j * 0.15; const lx = c * len * q - s * sw * q, ly = s * len * q + c * sw * q; K.ln(ctx, lx, ly, lx + Math.cos(a + 0.6) * 5, ly + Math.sin(a + 0.6) * 5, 0); }
      }
      canopyLumps(K, L, pct, t, hurt);
      return;
    }
    // everyone else: lumps, plus their own extras
    if (L.roots) { // Banyan: roots dropped from the branches have become little trunks of their own
      [0.4, 1.6, 2.7, 3.9, 5.1].forEach((a, k) => { K.pen(ctx, 1.8, K.INK); K.circ(ctx, Math.cos(a) * 82, Math.sin(a) * 82, 5 + (k % 2), hurt ? '#F1D3C8' : '#C9A27A'); });
    }
    if (L.petals) { // Jacaranda: blossom on the ground round the tree
      for (let k = 0; k < 14; k++) { const a = k * 2.39; const r = 78 + (k * 7) % 22; K.pen(ctx, 0.8, 'rgba(35,38,77,0.5)'); K.oval(ctx, Math.cos(a) * r, Math.sin(a) * r, 2.6, 1.6, a * 3, '#C2A6EA'); }
    }
    canopyLumps(K, L, pct, t, hurt);
    if (L.roots) { // the aerial roots hanging from the edge
      K.pen(ctx, 1.4, '#7A5236');
      for (let k = 0; k < 22; k++) { const a = (k / 22) * TAU + 0.2; const c = Math.cos(a), s = Math.sin(a); const r2 = 76 + (k % 3) * 5 + Math.sin(t * 0.8 + k) * 0.8; K.ln(ctx, c * 62, s * 62, c * r2 + s * 2, s * r2 - c * 2, 0.6); K.dot(ctx, c * r2 + s * 2, s * r2 - c * 2, 1.4, '#7A5236'); }
    }
    if (L.tinsel) { // Christmas Tree: a loop of gold tinsel
      ctx.save(); ctx.setLineDash([5, 4]); K.pen(ctx, 2.2, '#E9B634');
      ctx.beginPath(); for (let k = 0; k <= 48; k++) { const a = (k / 48) * TAU; const r = 58 + Math.sin(a * 9) * 4; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } ctx.stroke();
      ctx.restore();
    }
    if (L.scorch !== undefined) { // Lightning-Struck Elm: a charred split from the middle out, with a burnt edge
      const a = L.scorch; const c = Math.cos(a), s = Math.sin(a);
      ctx.fillStyle = 'rgba(60,58,70,0.18)'; ctx.beginPath(); ctx.ellipse(c * 55, s * 55, 30, 16, a, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(c * 30 - s * 5, s * 30 + c * 5);
      const zz = [[44, -3], [52, 5], [62, -4], [72, 3], [82, 0]];
      zz.forEach(([d, w]) => ctx.lineTo(c * d - s * w, s * d + c * w));
      zz.slice().reverse().forEach(([d, w]) => ctx.lineTo(c * (d - 4) - s * (w - 4), s * (d - 4) + c * (w - 4)));
      ctx.lineTo(c * 30 + s * 5, s * 30 - c * 5); ctx.closePath();
      ctx.fillStyle = '#3D3B4A'; ctx.fill(); K.pen(ctx, 1.4, K.INK); ctx.stroke();
    }
  }
  // a band of trunk showing round the platform (Redwood: red fibrous bark; Eucalyptus: peeling patches)
  function drawBarkBand(K, id, hurt) {
    const L = lookOf(id);
    if (!L.bark) return;
    K.pen(ctx, 2, K.INK); K.circ(ctx, 0, 0, 41, hurt ? '#F1D3C8' : L.bark[0]);
    if (L.bark[1] === 'fibre') { K.pen(ctx, 1.1, 'rgba(35,38,77,0.55)'); for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; K.ln(ctx, Math.cos(a) * 34, Math.sin(a) * 34, Math.cos(a + 0.05) * 40, Math.sin(a + 0.05) * 40, 0); } }
    else { [['#B8C2A6', 0.3], ['#D9A982', 1.5], ['#9FAFA0', 2.6], ['#E3C9A8', 3.9], ['#B8C2A6', 5.1]].forEach(([col, a]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 40, a, a + 0.55); ctx.arc(0, 0, 34, a + 0.5, a + 0.05, true); ctx.closePath(); ctx.fill(); }); }
  }
  // Sit-In: the tree (seen from above), with the protester on a plank platform and the drum circle at the base
  const treeChips = [];
  let treeHurtSeen = 0;
  function drawTree() {
    const K = window.STICK;
    const rig = G.rig;
    const t = G.t;
    K.setBoil(t);
    const pct = clamp(rig.hp / rig.maxHp, 0, 1);
    const hurt = rig.hurtT > 0;
    // bark chips fly off when the tree gets hit
    if (hurt && t - treeHurtSeen > 0.12 && !calmFx) {
      treeHurtSeen = t;
      for (let k = 0; k < 3; k++) { const a = rand(0, TAU); treeChips.push({ x: Math.cos(a) * 50, y: Math.sin(a) * 50, vx: Math.cos(a) * rand(80, 160), vy: Math.sin(a) * rand(80, 160) - 60, r: rand(0, 6), vr: rand(-12, 12), life: 0.8 }); }
    }
    // the trunk's shadow
    { const sh = lookOf(G.rigId).shadow || [10, 16, 1]; ctx.fillStyle = 'rgba(35,38,77,0.12)'; ctx.beginPath(); ctx.ellipse(sh[0], sh[1], 112 * sh[2], 100 * sh[2], 0, 0, TAU); ctx.fill(); }
    // the lower the bark, the more the whole tree leans
    const lean = (1 - pct) * 9;
    const sway = Math.sin(t * 1.3) * 1.5 + beatPulse() * 1.2;
    ctx.save();
    ctx.translate(lean + sway, lean * 0.6);
    if (hurt) ctx.translate(rand(-2, 2), rand(-2, 2));
    // branches out to every open slot (they turn with the protester)
    ctx.save();
    ctx.rotate(rig.angle);
    G.slots.forEach((s2) => {
      if (!s2.open) return;
      ctx.save(); ctx.rotate(s2.ang);
      const SR = s2.r || SLOT_R;
      K.pen(ctx, 9, K.INK); K.ln(ctx, 16, 0, SR - 10, 0, 1.4);
      K.pen(ctx, 6, '#B08860'); K.ln(ctx, 16, 0, SR - 10, 0, 1.4);
      K.pen(ctx, 1.6, K.INK); K.ln(ctx, SR * 0.55, 0, SR * 0.7, -10, 0.5);
      ctx.fillStyle = K.LEAF; ctx.beginPath(); ctx.ellipse(SR * 0.7 + 3, -12, 6, 3, -0.6, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
    // the canopy: each tree has its own (see LOOKS); it breathes on the beat
    const pump = G.state === 'playing' ? beatPulse() * (G.fever > 0 ? 0.05 : 0.022) : 0;
    const bloom = (lookOf(G.rigId).big || 1) * (G.rigId === 'daredevil' ? 0.86 : 1) * (1 + pump);
    ctx.save(); ctx.scale(bloom, bloom);
    drawCanopy(K, G.rigId, pct, t, hurt);
    ctx.restore();
    drawBarkBand(K, G.rigId, hurt);
    // the plank platform
    K.pen(ctx, 2.2, K.INK);
    K.circ(ctx, 0, 0, 33, K.WOOD);
    K.pen(ctx, 1.2, 'rgba(35,38,77,0.55)');
    for (let y = -24; y <= 24; y += 9.5) { const w = Math.sqrt(Math.max(0, 33 * 33 - y * y)) - 2; K.ln(ctx, -w, y, w, y, 0.3); }
    // the drum circle: three friends with bongos, who nod on every PERFECT
    const nod = G.lastPerfect && t - G.lastPerfect < 0.35 ? Math.sin(((t - G.lastPerfect) / 0.35) * Math.PI) : 0;
    const party = G.cheerUntil > t; // a wave just cleared or something evolved: they play double time
    // the more PERFECTs in a row, the harder they play (groove: as hard as they can)
    const keen = G.fever > 0 ? 1.6 : 1 + Math.min(4, G.fstreak || 0) * 0.12;
    const hit = party ? Math.abs(Math.sin(t * 22)) : Math.min(1.6, beatPulse() * keen);
    [[-20, 18, 0], [20, 18, 1], [0, 27, 2]].forEach(([x, y, k]) => {
      ctx.save(); ctx.translate(x, y); if (x > 0) ctx.scale(-1, 1);
      const f = K.figure(ctx, { u: 0.36, sit: true, t, seed: k + 5, mood: nod > 0.2 || party || G.fever > 0 ? 'grin' : 'smile', lean: nod * 0.4,
        hat: k === 0 ? K.beanie('#C0392B') : k === 1 ? K.tuft : null, hair: k === 2 ? K.bun : null,
        armR: [0.2 + hit * 0.7, 0.9 + hit * 0.5], armL: [0.6 + hit * 0.5, 1.1] });
      K.pen(ctx, 1, K.INK); K.oval(ctx, 7, 2, 3.4, 2.4, 0, '#F6EBD3');
      ctx.restore();
    });
    // the protester: stands in the middle, faces the way the tree is turned
    const fa = rig.angle - Math.PI / 2;
    const facing = Math.cos(fa) >= 0 ? 1 : -1;
    const turning = Math.abs(angDiff(rig.angle, G.prevRigA === undefined ? rig.angle : G.prevRigA)) > 0.002;
    G.prevRigA = rig.angle;
    ctx.save(); ctx.translate(0, -8); ctx.scale(facing, 1);
    const cheer = (G.lastPerfect && t - G.lastPerfect < 0.4) || G.cheerUntil > t;
    if (G.cheerUntil > t) ctx.translate(0, -Math.abs(Math.sin((G.cheerUntil - t) * 9)) * 6); // little hops
    K.figure(ctx, { u: 0.62, walk: turning ? t * 14 : 0, amp: turning ? 0.9 : 0, t, seed: 1,
      mood: pct < 0.3 ? 'worried' : hurt ? 'shock' : cheer ? 'grin' : 'smile', flash: hurt,
      hat: K.beanie('#3F7A3A'), hair: (c, h) => { K.pen(c, 1.2, K.INK); c.fillStyle = '#8A5A3B'; c.beginPath(); c.moveTo(h.x - h.r * 0.9, h.y); c.quadraticCurveTo(h.x - h.r * 1.4, h.y + h.r * 1.4, h.x - h.r * 0.3, h.y + h.r * 1.2); c.lineTo(h.x - h.r * 0.5, h.y + h.r * 0.2); c.fill(); c.stroke(); },
      armR: cheer ? [-1.4, -1.6] : pct < 0.3 ? [-0.2, 2.6] : [-0.9 + Math.sin(t * 3) * 0.1, -1.4], armL: [Math.PI / 2 + 0.4, Math.PI / 2] });
    ctx.restore();
    ctx.restore(); // end lean
    // facing pointer + gold notch (so the front of the tree is always readable)
    ctx.save(); ctx.rotate(rig.angle);
    if (G.state === 'playing') {
      ctx.save();
      ctx.strokeStyle = P.gold; ctx.globalAlpha = 0.55; ctx.lineWidth = 2.5 * wtx(); ctx.setLineDash([6, 7]); ctx.lineDashOffset = -G.t * 30;
      ctx.beginPath(); ctx.moveTo(0, -HULL_R - 34); ctx.lineTo(0, -HULL_R - 150); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 0.65; ctx.fillStyle = P.gold;
      ctx.beginPath(); ctx.moveTo(0, -HULL_R - 164); ctx.lineTo(-7, -HULL_R - 148); ctx.lineTo(7, -HULL_R - 148); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.moveTo(0, -HULL_R - 6); ctx.lineTo(-9, -HULL_R + 8); ctx.lineTo(9, -HULL_R + 8); ctx.closePath();
    ctx.fillStyle = P.gold; ctx.fill(); ctx.strokeStyle = K.INK; ctx.lineWidth = 1.8; ctx.stroke();
    if (G.state === 'playing' || G.state === 'paused') { // shoo charge
      const ready = !G.pulseCd;
      ctx.lineWidth = 3; ctx.strokeStyle = ready ? `rgba(59,127,184,${0.6 + Math.sin(t * 6) * 0.3})` : 'rgba(59,127,184,0.3)';
      ctx.beginPath(); ctx.arc(0, 0, 38, -Math.PI / 2 - rig.angle, -Math.PI / 2 - rig.angle + TAU * (1 - G.pulseCd / (G.pulseMax || PULSE_CD))); ctx.stroke();
    }
    if (G.frozenHull) { // a Club Member is talking to you: little speech marks round the trunk
      ctx.strokeStyle = 'rgba(59,127,184,0.7)'; ctx.lineWidth = 3; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.arc(0, 0, HULL_R + 2, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
    // bark chips
    const dt = 1 / 60;
    for (let k = treeChips.length - 1; k >= 0; k--) {
      const c = treeChips[k]; c.life -= dt; if (c.life <= 0) { treeChips.splice(k, 1); continue; }
      c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 300 * dt; c.r += c.vr * dt;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.globalAlpha = Math.min(1, c.life * 2);
      K.pen(ctx, 1.2, K.INK); ctx.fillStyle = '#8A5A3B'; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(4, -3); ctx.lineTo(3, 3); ctx.lineTo(-3, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // bark ring (health)
    ctx.lineCap = 'round'; ctx.lineWidth = 6;
    ctx.strokeStyle = P.faint; ctx.beginPath(); ctx.arc(0, 0, HULL_R + 9, 0, TAU); ctx.stroke();
    ctx.strokeStyle = G.thumbTint || (pct > 0.6 ? P.good : (pct > 0.3 ? P.gold : P.danger));
    if (G.thumbTint) ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(0, 0, HULL_R + 9, -Math.PI / 2, -Math.PI / 2 + TAU * pct); ctx.stroke();
    ctx.lineCap = 'butt';
    drawBoostLinks();
    drawPartLinks();
    G.slots.forEach((s, i) => drawSlot(i));
  }
  function drawRig() {
    drawTree(); if (G && G.tb !== undefined) drawTreeBeat();
  }
  // turret heads, drawn pointing along +x (rotated to their aim)
  function drawTurretHead(p) { // every part is drawn by rig/stick.js
    DRAW.part[p.type](ctx, p, { lvl: p.lvl, t: G ? G.t : 0, recoil: p.fireT > 0 ? -p.fireT * 30 : 0, firing: p.fireT > 0, colors: P, world: GFX });
  }
  function drawSawBlade(x, y, r, rot, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; const rr = k % 2 ? r * 0.78 : r; const fn = k ? 'lineTo' : 'moveTo'; ctx[fn](Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TAU); ctx.fillStyle = GFX.metalDD; ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function glow(x, y, r, rgb, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function drawVents() {
    if (!G.site || !G.site.vents) return;
    ventSpots().forEach((v, k) => {
      // how close this vent is to erupting (its warning mark fills up)
      const mk = G.marks.find((m) => m.col === '#FF7A2E' && m.x === v.x && m.y === v.y);
      const heat = mk ? 1 - mk.life / mk.max : 0;
      const t = G.t + k * 1.7;
      ctx.save();
      ctx.translate(v.x, v.y);
      // rocky crater rim
      ctx.fillStyle = '#4A403A';
      ctx.beginPath();
      for (let j = 0; j < 14; j++) { const a = (j / 14) * TAU; const rr = 31 + Math.sin(j * 2.7 + k) * 3; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr * 0.72); }
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2; ctx.stroke();
      // the lava pool: brighter and wobblier as it builds to an eruption
      const lg = ctx.createRadialGradient(-3, -2, 2, 0, 0, 24);
      lg.addColorStop(0, `rgba(255,${Math.round(225 + heat * 30)},${Math.round(130 + heat * 100)},1)`);
      lg.addColorStop(0.45, 'rgba(255,140,50,1)'); lg.addColorStop(1, 'rgba(170,40,20,1)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.ellipse(0, 0, 22 + Math.sin(t * 2) * 1.2, 14.5 + Math.cos(t * 2.3) * 1, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(90,20,10,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
      // a dark crust drifting on the surface
      ctx.fillStyle = 'rgba(90,30,20,0.55)';
      ctx.beginPath(); ctx.ellipse(Math.sin(t * 0.5) * 7, Math.cos(t * 0.4) * 3, 6, 3, 0.4, 0, TAU); ctx.fill();
      // bubbles that swell and pop
      for (let b = 0; b < 3; b++) {
        const ph = (t * (0.9 + heat * 2) + b * 0.37) % 1;
        const bx = Math.sin(b * 2.1 + k) * 12; const by = Math.cos(b * 1.7 + k) * 6;
        ctx.strokeStyle = `rgba(255,235,170,${(1 - ph) * 0.9})`; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(bx, by, 1 + ph * 4, 0, TAU); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, 34 + heat * 30, '255,120,40', 0.3 + Math.sin(t * 3) * 0.1 + heat * 0.5);
      ctx.restore();
      // embers drift up, faster just before it blows
      if (G.state === 'playing' && !(G.hitStop > 0) && Math.random() < 0.06 + heat * 0.5) G.fx.push({ x: v.x + rand(-14, 14), y: v.y - 4, vx: rand(-15, 15), vy: rand(-90, -40), life: 0.5, max: 0.6, col: '#FFB060', size: 2, kind: 'spark' });
    });
  }
  // the field defense itself (also used for card icons): drawn pointing along +x
  function drawFieldShape(p) {
    const gold = P.gold;
    const evo = p.lvl >= 3;
    const L = GFX.lineW;
    const shape = (fn, fill) => { ctx.beginPath(); fn(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = L; ctx.stroke(); };
    if (p.type === 'sentry') {
      const rec = p.fireT > 0 ? -p.fireT * 30 : 0;
      ctx.save(); ctx.rotate(-(p.dispA || 0));
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 3;
      [0.6, 2.7, 4.8].forEach((a) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); ctx.stroke(); });
      if (evo) shape(() => ctx.rect(-11, -11, 22, 22), GFX.metalD);
      ctx.restore();
      const ys = evo ? [-3.5, 3.5] : [0];
      ys.forEach((y) => shape(() => ctx.rect(2 + rec, y - 2.5, evo ? 22 : 18, 5), GFX.metalL));
      shape(() => ctx.arc(0, 0, evo ? 9 : 8, 0, TAU), evo ? gold : GFX.metal);
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fillStyle = P.danger; ctx.fill();
    } else if (p.type === 'mine') {
      const armed = !(p.cd > 0);
      shape(() => ctx.arc(0, 0, evo ? 15 : 12, 0, TAU), evo ? gold : GFX.metal);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; bolt(Math.cos(a) * (evo ? 10 : 8), Math.sin(a) * (evo ? 10 : 8), 1.5); }
      if (evo) for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; shape(() => ctx.arc(Math.cos(a) * 19, Math.sin(a) * 19, 5, 0, TAU), GFX.metalD); }
      const blink = armed ? (Math.sin(G.t * 8) > 0 ? 1 : 0.35) : 0.15;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 12, '255,70,60', 0.8 * blink); ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fillStyle = armed ? '#FF4A3A' : GFX.metalDD; ctx.fill();
      if (!armed) { ctx.strokeStyle = P.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.cd / stats(p).cd)); ctx.stroke(); }
    } else if (p.type === 'barricade') {
      // a curved wall of plates, drawn across the lane
      ctx.save(); ctx.rotate(Math.PI / 2);
      const n = 5;
      for (let k = 0; k < n; k++) {
        const a = -0.55 + (k / (n - 1)) * 1.1;
        ctx.save(); ctx.rotate(a); ctx.translate(0, -50);
        shape(() => ctx.rect(-11, -7, 22, 14), k % 2 ? GFX.metal : GFX.metalL);
        ctx.fillStyle = evo ? gold : GFX.hazard; ctx.fillRect(-11, -7, 22, 3);
        if (evo) { ctx.fillStyle = GFX.ink; for (let j = -8; j <= 8; j += 8) { ctx.beginPath(); ctx.moveTo(j - 3, -7); ctx.lineTo(j, -14); ctx.lineTo(j + 3, -7); ctx.fill(); } }
        ctx.restore();
      }
      ctx.restore();
    } else if (p.type === 'pylon') {
      const t = (G && G.t) || 0;
      ctx.save(); ctx.rotate(-(p.dispA || 0));
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 3;
      [0.5, 2.6, 4.7].forEach((a) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); ctx.stroke(); });
      [0.5, 2.6, 4.7].forEach((a) => bolt(Math.cos(a) * 17, Math.sin(a) * 17, 2));
      shape(() => ctx.rect(-6, -6, 12, 12), GFX.metalD);
      // coil rings
      [evo ? 14 : 12, evo ? 9.5 : 8].forEach((r, k) => shape(() => ctx.arc(0, 0, r, 0, TAU), k ? GFX.metalL : (evo ? P.gold : GFX.metal)));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, evo ? 24 : 18, '168,236,255', 0.55 + 0.25 * Math.sin(t * 9) + (p.fireT > 0 ? 0.4 : 0));
      ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, evo ? 5 : 4, 0, TAU); ctx.fillStyle = '#E8FBFF'; ctx.fill();
      if (evo) for (let k = 0; k < 3; k++) { const a = t * 3 + (k / 3) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * 18, Math.sin(a) * 18, 2.2, 0, TAU); ctx.fillStyle = P.cool; ctx.fill(); }
      ctx.restore();
    }
  }
  function drawField() {
    // linked Pylons: a faint humming line shows where the lightning fence runs
    const pyl = G.field.filter((f) => f.type === 'pylon');
    if (pyl.length > 1) {
      ctx.save();
      const hum = 0.5 + 0.2 * Math.sin(G.t * 6);
      pyl.forEach((a, i) => pyl.slice(i + 1).forEach((b) => {
        if (Math.hypot(a.x - b.x, a.y - b.y) > Math.max(pylonReach(a), pylonReach(b))) return;
        ctx.setLineDash([]); ctx.globalAlpha = hum * 0.35; ctx.strokeStyle = P.cool; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.setLineDash([6, 9]); ctx.lineDashOffset = -G.t * 40; ctx.globalAlpha = hum; ctx.strokeStyle = '#E8FBFF'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }));
      ctx.restore();
    }
    G.field.forEach((f) => {
      const down = f.type === 'barricade' && f.hp <= 0;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = P.shadow;
      ctx.beginPath(); ctx.ellipse(4, 8, f.type === 'barricade' ? 40 : 16, f.type === 'barricade' ? 12 : 6, 0, 0, TAU); ctx.fill();
      if (f.lvl >= 3) evoAura(f);
      const pop = f.anim < 0 ? (f.flyNew ? 0 : 1) : f.anim < 1 ? 0.6 + Math.sin(f.anim * Math.PI) * 0.5 + f.anim * 0.4 : 1;
      ctx.scale(pop, pop);
      if (down) ctx.globalAlpha = 0.3;
      const face = f.type === 'barricade' ? Math.atan2(-f.y, -f.x) + Math.PI : (f.dispA || 0);
      ctx.rotate(face);
      drawFieldShape(f);
      ctx.restore();
      if (f.type === 'barricade' && !down && f.hp < f.maxHp) {
        ctx.fillStyle = 'rgba(30,26,23,0.5)'; ctx.fillRect(f.x - 26, f.y + 24, 52, 5);
        ctx.fillStyle = f.hitT > 0 ? P.danger : P.good; ctx.fillRect(f.x - 26, f.y + 24, 52 * (f.hp / f.maxHp), 5);
      }
      if (f.lvl >= 3) drawStar(f.x, f.y - 26, 6);
      else if (f.lvl === 2) { [-3, 3].forEach((dx) => { ctx.beginPath(); ctx.arc(f.x + dx, f.y - 24, 2.6, 0, TAU); ctx.fillStyle = P.gold; ctx.fill(); }); }
    });
  }
  function drawRockets() {
    G.shots.forEach((s) => { if (s.disc) drawSawBlade(s.x, s.y, 9, G.t * 30, P.gold); });
    if (!G.rockets || !G.rockets.length) return;
    G.rockets.forEach((r) => {
      ctx.save();
      ctx.translate(r.x, r.y + (dioLive() ? -DIO_LIFT() * Math.max(0, 1 - Math.hypot(r.x, r.y) / 320) : 0));
      ctx.rotate(r.a);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(-9, 0, 11, '255,170,70', 0.85); ctx.restore();
      ctx.beginPath(); ctx.rect(-7, -2.4, 11, 4.8); ctx.fillStyle = GFX.metalL; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, -2.4); ctx.lineTo(9, 0); ctx.lineTo(4, 2.4); ctx.closePath(); ctx.fillStyle = P.danger; ctx.fill(); ctx.stroke();
      ctx.restore();
    });
  }
  // glowing power lines from each Booster Coil to the parts it boosts
  function drawBoostLinks() {
    G.slots.forEach((s, i) => {
      if (!s.part || s.part.type !== 'booster') return;
      const evo = s.part.lvl >= 3;
      nb(i).forEach((j) => {
        if (!G.slots[j] || !G.slots[j].part) return;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = evo ? 'rgba(255,200,90,0.8)' : 'rgba(255,170,80,0.55)';
        ctx.lineWidth = evo ? 5 : 3.5;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -G.t * 40;
        linkStroke(i, j, SLOT_R, 0.2);
        ctx.restore();
      });
    });
  }
  // Gravity Well: a swirling purple vortex where it gathers enemies
  function drawGravWells() {
    if (G.state !== 'playing' && G.state !== 'paused') return;
    G.slots.forEach((s) => {
      const p = s.part;
      if (!p || p.type !== 'grav' || !p.focus) return;
      const evo = p.lvl >= 3;
      const R = evo ? 95 : 70;
      ctx.save();
      ctx.translate(p.focus.x, p.focus.y);
      ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, R * 1.1, '150,110,255', evo ? 0.42 : 0.3);
      ctx.lineCap = 'round';
      for (let k = 0; k < (evo ? 4 : 3); k++) {
        const a0 = G.t * (evo ? 3.2 : 2.4) + (k * TAU) / (evo ? 4 : 3);
        ctx.strokeStyle = `rgba(210,190,255,${0.8 - k * 0.1})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, R * (0.45 + k * 0.15), a0, a0 + 1.6); ctx.stroke();
      }
      if (evo) { ctx.globalCompositeOperation = 'source-over'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fillStyle = '#0A0614'; ctx.fill(); ctx.strokeStyle = '#E2D4FF'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    });
  }
  // path between two neighbouring slots: an arc for inner-ring pairs, a straight run out to an outrigger.
  // Strokes it and returns the midpoint (world) and its angle.
  function linkStroke(i, j, R, pad) {
    if (i < 8 && j < 8) {
      let a0 = G.slots[i].ang + G.rig.angle;
      let a1 = a0 + angDiff(G.slots[j].ang, G.slots[i].ang);
      if (a1 < a0) [a0, a1] = [a1, a0];
      ctx.beginPath(); ctx.arc(0, 0, R, a0 + pad, a1 - pad); ctx.stroke();
      const am = (a0 + a1) / 2;
      return { x: Math.cos(am) * R, y: Math.sin(am) * R, a: am };
    }
    const p = slotWorld(i);
    const q = slotWorld(j);
    const L = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const k = Math.min(0.45, 26 / L);
    ctx.beginPath(); ctx.moveTo(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k); ctx.lineTo(q.x - (q.x - p.x) * k, q.y - (q.y - p.y) * k); ctx.stroke();
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, a: Math.atan2((p.y + q.y) / 2, (p.x + q.x) / 2) };
  }
  // neighbour links: a teal chain arc just outside the two linked slots (a straight chain out to an outrigger)
  function drawPartLinks() {
    PAIRS.forEach(([i, j]) => {
      const a = G.slots[i] && G.slots[i].part;
      const b = G.slots[j] && G.slots[j].part;
      if (!a || !b || !linkOf(a.type, b.type)) return;
      const R = SLOT_R + 30;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = GFX.ink; ctx.globalAlpha = 0.55; ctx.lineWidth = 7;
      linkStroke(i, j, R, 0.22);
      ctx.strokeStyle = P.cool; ctx.globalAlpha = 0.95; ctx.lineWidth = 3.5;
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -G.t * 18;
      const mid = linkStroke(i, j, R, 0.22);
      const am = mid.a;
      ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.fillStyle = P.cool; ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2;
      ctx.translate(mid.x, mid.y); ctx.rotate(am);
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(7, 0); ctx.lineTo(0, 7); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
  }
  function drawDrones() {
    G.slots.forEach((s, i) => {
      const p = s.part;
      if (!p || p.type !== 'drone') return;
      const n = p.lvl >= 3 ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const q = dronePos(i, k, n);
        const dr = p.drones && p.drones[k];
        ctx.fillStyle = P.shadow;
        ctx.beginPath(); ctx.ellipse(q.x + 4, q.y + 14, 11, 4, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.a + Math.PI / 2);
        ctx.strokeStyle = GFX.ink; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); ctx.moveTo(9, -9); ctx.lineTo(-9, 9); ctx.stroke();
        [[-9, -9], [9, -9], [-9, 9], [9, 9]].forEach(([x, y], j) => {
          ctx.beginPath(); ctx.ellipse(x, y, 6, 2, G.t * 40 + j, 0, TAU);
          ctx.fillStyle = 'rgba(30,26,23,0.35)'; ctx.fill();
        });
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fillStyle = p.lvl >= 3 ? P.gold : GFX.metalL; ctx.fill();
        ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
        if (dr) {
          ctx.save();
          ctx.translate(q.x, q.y);
          ctx.rotate(dr.aim);
          ctx.fillStyle = GFX.metalD; ctx.fillRect(3, -1.5, 9, 3);
          ctx.restore();
          if (dr.fireT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(q.x + Math.cos(dr.aim) * 12, q.y + Math.sin(dr.aim) * 12, 9, '255,220,140', 0.9); ctx.restore(); }
        }
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(q.x, q.y, 9, p.lvl >= 3 ? '255,200,90' : '168,236,255', 0.35 + Math.sin(G.t * 8 + k) * 0.15); ctx.restore();
      }
    });
  }
  function drawMount() {
    const K = window.STICK; K.pen(ctx, 1.6, K.INK); K.circ(ctx, 0, 0, 7, '#B08860'); K.circ(ctx, 0, 0, 3, '#8A5A3B');
  }
  function evoAura(p) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const burstT = p.evoT || 0;
    glow(0, 0, 30 + Math.sin(G.t * 3) * 2 + burstT * 34, '255,200,90', 0.32 + burstT * 0.3);
    ctx.restore();
  }
  function drawStar(x, y, r) {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5; const rr = k % 2 ? r * 0.45 : r; const fn = k ? 'lineTo' : 'moveTo'; ctx[fn](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath();
    ctx.fillStyle = P.gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // small images of parts for the cards and the title screen (drawn with the same code as the game)
  const iconCache = {};
  function partIcon(type, lvl, px = 112) {
    const key = `${type}|${lvl}`;
    if (iconCache[key]) return iconCache[key];
    return (iconCache[key] = stickPartIcon(type, lvl, px));
  }
  // Tree's Company: the part drawn big and upright (no metal mount), trimmed to its own outline and fitted to the card,
  // on a wobbly ink circle of paper; evolved parts get a little gold star
  function stickPartIcon(type, lvl, px) {
    const K = window.STICK;
    const S = 320;
    const big = document.createElement('canvas');
    big.width = S; big.height = S;
    const keepCtx = ctx; const keepG = G;
    ctx = big.getContext('2d'); G = demoRig;
    ctx.lineJoin = 'round';
    ctx.translate(S / 2, S / 2); ctx.scale(4, 4); ctx.rotate(-Math.PI / 2);
    try { drawTurretHead({ type, lvl, fireT: 0, charge: 0, spin: 0.4, evoT: 0 }); } catch (e) { /* draw what we can */ }
    ctx = keepCtx; G = keepG;
    // trim to the drawn pixels
    const d = big.getContext('2d').getImageData(0, 0, S, S).data;
    let x0 = S, y0 = S, x1 = 0, y1 = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const c = document.createElement('canvas');
    c.width = px; c.height = px;
    const g = c.getContext('2d');
    g.save(); g.translate(px / 2, px / 2); g.scale(px / 64, px / 64);
    K.pen(g, 1.4, K.INK); K.circ(g, 0, 0, 29, lvl >= 3 ? '#FFF6D8' : '#FFFFFF');
    g.restore();
    if (x1 > x0) {
      const w = x1 - x0 + 1; const h = y1 - y0 + 1;
      const fit = Math.min((px * 0.7) / w, (px * 0.7) / h, 1.4);
      g.drawImage(big, x0, y0, w, h, px / 2 - (w * fit) / 2, px / 2 - (h * fit) / 2, w * fit, h * fit);
    }
    if (lvl >= 3) { g.save(); g.translate(px * 0.82, px * 0.18); g.scale(px / 64, px / 64); g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5; const rr = k % 2 ? 3.2 : 7; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fillStyle = K.GOLD; g.fill(); K.pen(g, 1.2, K.INK); g.stroke(); g.restore(); }
    return c.toDataURL();
  }
  function drawOreGem(x, y, rot, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, -1); ctx.lineTo(0, 7); ctx.lineTo(-5, -1); ctx.closePath();
    ctx.fillStyle = GFX.crystal; ctx.fill();
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4 / s + 0.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, -1); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
    ctx.restore();
  }
  function oreIcon(px = 112) {
    if (iconCache.ore) return iconCache.ore;
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const keepCtx = ctx;
    ctx = c.getContext('2d');
    ctx.translate(px / 2, px / 2);
    ctx.scale(px / 64, px / 64);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 30, '255,200,90', 0.45); ctx.restore();
    drawOreGem(-10, 6, -0.4, 2.2);
    drawOreGem(12, -4, 0.35, 1.8);
    drawOreGem(2, 14, 0.1, 1.2);
    ctx = keepCtx;
    iconCache.ore = c.toDataURL();
    return iconCache.ore;
  }
  // pickups: a glowing badge with its own icon, a countdown ring, and a blink before it fades
  function dropIcon(type, r) {
    ctx.lineWidth = r * 0.16; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    if (type === 'surge') { ctx.moveTo(r * 0.15, -r * 0.6); ctx.lineTo(-r * 0.3, r * 0.08); ctx.lineTo(r * 0.05, r * 0.08); ctx.lineTo(-r * 0.15, r * 0.6); ctx.lineTo(r * 0.32, -r * 0.1); ctx.lineTo(-r * 0.02, -r * 0.1); ctx.closePath(); ctx.fill(); }
    else if (type === 'strike') { for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; const rr = k % 2 ? r * 0.28 : r * 0.62; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
    else if (type === 'freeze') { for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI; ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); ctx.lineTo(-Math.cos(a) * r * 0.6, -Math.sin(a) * r * 0.6); } ctx.stroke(); }
    else if (type === 'repair') { ctx.rect(-r * 0.14, -r * 0.55, r * 0.28, r * 1.1); ctx.rect(-r * 0.55, -r * 0.14, r * 1.1, r * 0.28); ctx.fill(); }
    else if (type === 'ore') { ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.45, 0); ctx.lineTo(0, r * 0.6); ctx.lineTo(-r * 0.45, 0); ctx.closePath(); ctx.fill(); }
    else if (type === 'slowmo') { ctx.arc(0, 0, r * 0.5, 0, TAU); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.35); ctx.moveTo(0, 0); ctx.lineTo(r * 0.25, r * 0.1); ctx.stroke(); }
    else if (type === 'barrier') { ctx.arc(0, r * 0.25, r * 0.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.beginPath(); ctx.arc(0, r * 0.25, r * 0.3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (type === 'chain') { ctx.moveTo(-r * 0.5, -r * 0.45); ctx.lineTo(r * 0.1, -r * 0.1); ctx.lineTo(-r * 0.15, r * 0.1); ctx.lineTo(r * 0.5, r * 0.5); ctx.stroke(); }
    else if (type === 'coolant') { ctx.moveTo(0, -r * 0.6); ctx.quadraticCurveTo(r * 0.5, 0, 0, r * 0.5); ctx.quadraticCurveTo(-r * 0.5, 0, 0, -r * 0.6); ctx.fill(); }
    else if (type === 'vault') { ctx.rect(-r * 0.5, -r * 0.4, r, r * 0.8); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, TAU); ctx.fill(); }
    else { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k / 10) * TAU; const rr = k % 2 ? r * 0.27 : r * 0.62; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
  }
  function drawDrops() {
    if (!G.drops || !G.drops.length) return;
    const R0 = dropR();
    G.drops.forEach((d) => {
      const left = d.life - d.t;
      if (left < 0.8 && Math.sin(G.t * 28) < 0) return; // blink before it fades
      const pop = d.t < 0.25 ? 0.4 + (d.t / 0.25) * 0.75 : 1 + Math.sin(G.t * 5 + d.ph) * 0.05;
      const r = (d.coin ? R0 * 0.8 : R0) * Math.min(1.15, pop);
      const col = d.coin ? P.gold : DROPS[d.type].col;
      const rgb = d.coin ? '255,214,107' : DROPS[d.type].rgb;
      const y = d.y + Math.sin(G.t * 3 + d.ph) * 3;
      ctx.save();
      ctx.translate(d.x + (d.hitT > 0 ? Math.sin(G.t * 90) * 4 : 0), y);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, r * 2.4, rgb, 0.5 + Math.sin(G.t * 8 + d.ph) * 0.15); ctx.restore();
      if (d.coin) {
        ctx.scale(Math.max(0.25, Math.abs(Math.cos(G.t * 5 + d.ph))), 1);
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#F4C64E'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = P.outline; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.strokeStyle = '#FFF1B8'; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#2A2420'; ctx.fill();
        ctx.lineWidth = 3.5; ctx.strokeStyle = col; ctx.stroke();
        // countdown ring
        ctx.beginPath(); ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, left / d.life));
        ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = col; ctx.strokeStyle = col;
        if (d.seq) {
          const nextUp = G.drops.filter((o) => o.grp === d.grp).sort((a, b) => a.seq - b.seq)[0] === d;
          ctx.font = `700 ${Math.round(r * 1.45)}px 'Big Shoulders Stencil Display', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.globalAlpha = nextUp ? 1 : 0.45; ctx.lineWidth = r * 0.16; ctx.strokeStyle = GFX.ink; ctx.strokeText(String(d.seq), 0, 2); ctx.fillText(String(d.seq), 0, 2); ctx.globalAlpha = 1;
        } else dropIcon(d.type, r);
        if (d.taps > 1) for (let k = 0; k < d.taps; k++) { ctx.beginPath(); ctx.arc((k - (d.taps - 1) / 2) * r * 0.5, r * 1.6, r * 0.16, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    });
  }
  function drawOre() {
    if (!G.ore.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    G.ore.forEach((o) => glow(o.x, o.y, 12, '120,230,220', 0.55));
    ctx.restore();
    G.ore.forEach((o) => drawOreGem(o.x, o.y, o.rot, 1));
  }
  function odPos() { const r = W < 640 ? 46 : 52; return { x: r + 24, y: H - r - 38, r }; }
  // Tree's Company: a small acorn purse in the corner instead of the Photosynthesis button
  function drawPurse() {
    const K = window.STICK;
    const x = 22, y = H - 30;
    const pop = 1 + (G.acornPop || 0) * 0.25;
    G.acornPop = Math.max(0, (G.acornPop || 0) - 1 / 15);
    ctx.save();
    ctx.translate(x + 12, y); ctx.scale(pop, pop);
    K.pen(ctx, 1.6, K.INK);
    K.oval(ctx, 0, 2, 7, 8, 0, '#C98A4B');
    ctx.fillStyle = '#8A5A3B'; ctx.beginPath(); ctx.ellipse(0, -5, 8.5, 4.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
    K.ln(ctx, 0, -9, 1.5, -13, 0.3);
    ctx.restore();
    ctx.save();
    ctx.font = "600 17px 'Shantell Sans', 'Comic Sans MS', sans-serif"; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = P.outline; ctx.lineJoin = 'round';
    const t = `${G.acorns || 0}`;
    ctx.strokeText(t, x + 28, y + 1); ctx.fillStyle = K.INK; ctx.fillText(t, x + 28, y + 1);
    ctx.restore();
  }
  function drawSlot(i) {
    const s = G.slots[i];
    const pos = slotWorld(i);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (!s.open) {
      if (G.state === 'playing') { ctx.restore(); return; } // Tree's Company: locks only between waves
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fillStyle = GFX.metalDD; ctx.fill();
      ctx.strokeStyle = P.soft; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, -2, 3.5, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = GFX.ink; ctx.fillRect(-4.5, -2, 9, 7);
      ctx.restore();
      return;
    }
    if (s.unlockAnim > 0) {
      ctx.strokeStyle = P.gold; ctx.lineWidth = 3; ctx.globalAlpha = s.unlockAnim / 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 20 + (1.2 - s.unlockAnim) * 30, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (s.part && s.part.lvl >= 3) evoAura(s.part);
    ctx.save();
    ctx.rotate(pos.a);
    drawMount();
    ctx.restore();
    const p = s.part;
    if (!p) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = P.soft; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    if (p.anim < 0 && p.flyNew) { ctx.restore(); return; } // still flying in from the stall
    const pop = p.anim < 0 ? 1 : p.anim < 1 ? 0.6 + Math.sin(p.anim * Math.PI) * 0.5 + p.anim * 0.4 : 1;
    ctx.save();
    ctx.scale(pop, pop);
    ctx.rotate(p.dispA === null || p.dispA === undefined ? pos.a : p.dispA);
    drawTurretHead(p);
    ctx.restore();
    // level pips
    if (p.lvl >= 3) drawStar(0, -26, 6.5);
    else for (let k = 0; k < p.lvl; k++) { ctx.beginPath(); ctx.arc(-3 * (p.lvl - 1) + k * 6, -24, 2.6, 0, TAU); ctx.fillStyle = P.gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
  }
  function drawEnemies() {
    // phones zoom the world way out, so enemy art is drawn up to 30% bigger there (hit sizes don't change)
    const vk = clamp(0.62 / VS(), 1, 1.45); // Tree's Company: people read bigger on phones
    drawFlops(vk);
    if (G.wreck) { // a dark smoky glow under the dying boss
      const w = G.wreck.e; const u = G.wreck.t / G.wreck.dur;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(w.x, w.y, w.d.r * (2 + u * 1.5), '255,150,60', 0.25 + u * 0.35);
      ctx.restore();
    }
    (G.wreck ? G.enemies.concat([G.wreck.e]) : G.enemies).forEach((e) => {
      const d = e.d;
      if (e.under) { // tunnelling: a rolling mound of dirt
        ctx.save(); ctx.translate(e.x, e.y);
        ctx.fillStyle = P.shadow; ctx.beginPath(); ctx.ellipse(0, 8, d.r * 1.1, d.r * 0.4, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#8A5A35';
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + G.t * 3; ctx.beginPath(); ctx.arc(Math.cos(a) * d.r * 0.45, Math.sin(a) * d.r * 0.25, d.r * 0.32, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = P.danger; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.lineDashOffset = -G.t * 30;
        ctx.beginPath(); ctx.arc(0, 0, d.r * 0.9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
        return;
      }
      if (d.phalanx && e.shA !== undefined && e.spawnT > 0.3) { // its swinging tower shield
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = GFX.ink; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.arc(e.x, e.y, d.r * 1.45, e.shA - 1.0, e.shA + 1.0); ctx.stroke();
        ctx.strokeStyle = e.blockT > 0 ? '#FFFFFF' : P.gold; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(e.x, e.y, d.r * 1.45, e.shA - 1.0, e.shA + 1.0); ctx.stroke();
        ctx.restore();
        e.blockT = Math.max(0, (e.blockT || 0) - 1 / 60);
      }
      const size = d.r * (d.boss ? 2.8 : 3.15) * (d.boss ? 1 : vk) * (e.giant ? 1.35 : 1);
      const walk = e.latched ? 0 : Math.sin(e.bob * 1.6);
      const squash = (1 + walk * 0.06) * (e.flash > 0 ? 1 - Math.min(1, e.flash / 0.12) * (d.boss ? 0.06 : 0.16) : 1); // a hit squashes them flat for a moment
      const face = e.x > 0 ? -1 : 1; // they always head for the rig
      let ox = e.kx || 0;
      let oy = (e.ky || 0) - Math.abs(walk) * 2.5;
      if (e.latched) { // bite lunge toward the hull
        const lunge = Math.max(0, Math.sin((1 - e.chewT) * Math.PI)) * 5;
        const a = Math.atan2(e.y, e.x);
        ox -= Math.cos(a) * lunge; oy -= Math.sin(a) * lunge;
      }
      if (d.aura && e.spawnT > 0.3) { // Shield Golem's protective bubble
        ctx.save();
        ctx.fillStyle = 'rgba(120,200,255,0.07)';
        ctx.beginPath(); ctx.arc(e.x, e.y, d.aura, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(140,215,255,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.t * 20;
        ctx.beginPath(); ctx.arc(e.x, e.y, d.aura, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(e.x + ox, e.y + oy);
      ctx.fillStyle = P.shadow;
      ctx.beginPath(); ctx.ellipse(0, d.r * 0.85 - oy, d.r * 0.95, d.r * 0.32, 0, 0, TAU); ctx.fill();

      if (e.elite || d.loot) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        glow(0, 0, d.r * 1.9, '255,200,70', 0.45 + Math.sin(G.t * 6 + e.id) * 0.12);
        ctx.restore();
        ctx.strokeStyle = P.gold; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, d.r * 1.15, 0, TAU); ctx.stroke();
      }
      if (e.affix) {
        const ico = { swift: '⚡', armored: '⛨', regen: '✚', splitter: '✦' }[e.affix];
        const col = { swift: '#FFE070', armored: '#C9D6E8', regen: '#8FE3A8', splitter: '#FF9AE0' }[e.affix];
        ctx.save();
        ctx.font = "700 15px 'Big Shoulders Stencil Display', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(30,26,23,0.8)';
        ctx.beginPath(); ctx.arc(0, -d.r - 14, 9, 0, TAU); ctx.fill();
        ctx.fillStyle = col; ctx.fillText(ico, 0, -d.r - 13);
        ctx.restore();
      }
      if (d.boss) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const bg = ctx.createRadialGradient(0, 0, d.r * 0.5, 0, 0, d.r * 2.2);
        bg.addColorStop(0, e.enraged ? `rgba(255,60,40,${0.5 + Math.sin(G.t * 12) * 0.2})` : `rgba(255,110,90,${0.25 + Math.sin(G.t * 5) * 0.1})`); bg.addColorStop(1, 'rgba(255,110,90,0)');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, d.r * 2.2, 0, TAU); ctx.fill(); ctx.restore();
      }
      const rise = Math.min(1, e.spawnT * 3);
      const dc = !d.crate && dioLive() ? window.DIO.cell(!!d.boss) : null;
      if (dc) { // 3D page: draw this person into the shared atlas and stand them up on the page
        const half = size * 0.85, kk = (dc.s - 4) / (2 * half), g = dc.g;
        g.save(); g.beginPath(); g.rect(dc.x + 2, dc.y + 2, dc.s - 4, dc.s - 4); g.clip();
        g.translate(dc.x + dc.s / 2, dc.y + dc.s / 2); g.scale(kk, kk); g.translate(ox, oy); g.scale(face / squash, squash);
        DRAW.enemy[e.type](g, e, { size: size * rise, t: G.t, flash: e.flash > 0 ? 1 : 0, face, colors: P, world: GFX });
        g.restore();
        const f = toScreen(e.x, e.y + d.r * 0.85);
        window.DIO.standee(dc, f.x, f.y, 2 * half * VS(), d.r * 0.85 * VS());
      } else {
      ctx.scale(face / squash, squash);
      DRAW.enemy[e.type](ctx, e, { size: size * rise, t: G.t, flash: e.flash > 0 ? 1 : 0, face, colors: P, world: GFX });
      }
      ctx.restore();
      if (e.shell && rise >= 1) drawShell(e, size);
      if (d.bomb && rise >= 1) drawFuse(e, size, face);
      if (e.slowT > 0) {
        ctx.fillStyle = `rgba(190,235,255,${e.frozen ? 0.4 : 0.22})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, d.r * 0.95, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(220,245,255,0.85)'; ctx.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + e.id; ctx.beginPath(); ctx.moveTo(e.x + Math.cos(a) * d.r * 0.4, e.y + Math.sin(a) * d.r * 0.4); ctx.lineTo(e.x + Math.cos(a) * d.r, e.y + Math.sin(a) * d.r); ctx.stroke(); }
      }
      if (e.burnT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(e.x, e.y, d.r * 1.3, '255,120,40', 0.35); ctx.restore(); }
      if (e.guardT > 0) { // shielded by a golem: hits do less
        ctx.strokeStyle = `rgba(150,220,255,${0.4 + e.guardT * 2})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, d.r * 1.1, 0, TAU); ctx.stroke();
      }
      if (e.state === 'windup') {
        ctx.strokeStyle = P.danger; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, d.r + 6 + Math.sin(G.t * 30) * 3, 0, TAU); ctx.stroke();
      }
      if (!d.boss && e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(30,26,23,0.5)'; ctx.fillRect(e.x - d.r, e.y - d.r - 10, d.r * 2, 4);
        ctx.fillStyle = P.danger; ctx.fillRect(e.x - d.r, e.y - d.r - 10, d.r * 2 * (e.hp / e.maxHp), 4);
      }
    });
  }
  // Sit-In: knocked-out people fall over (X eyes, a little hop, a tumble), lie there a moment, then fade
  // a small wobbly speech bubble, in ink, that pops up and fades (u = age in seconds, life = how long it stays)
  function drawQuip(x, y, text, u, life) {
    if (u > life) return;
    const k = wtx();
    const pop = u < 0.12 ? 0.6 + (u / 0.12) * 0.5 : u < 0.2 ? 1.1 - ((u - 0.12) / 0.08) * 0.1 : 1;
    ctx.save();
    ctx.globalAlpha = u > life - 0.3 ? Math.max(0, (life - u) / 0.3) : 1;
    ctx.translate(x, y - u * 10 * k); ctx.scale(pop, pop); ctx.rotate(-0.04);
    ctx.font = `600 ${Math.round(12 * k)}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
    const w = ctx.measureText(text).width + 14 * k; const h = 20 * k;
    // keep the bubble on the page: slide it sideways (the tail stays on the person) when they're near the edge
    const m = ctx.getTransform(); const sx = Math.hypot(m.a, m.b) || 1; const cw = ctx.canvas.width; const pad = 8 * sx;
    const bx = clamp(Math.max(0, (pad - (m.e - (sx * w) / 2)) / sx) - Math.max(0, (m.e + (sx * w) / 2 - (cw - pad)) / sx), -(w / 2 - 12 * k), w / 2 - 12 * k);
    const K = window.STICK;
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = K ? K.INK : P.line; ctx.lineWidth = 1.6 * k; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx - w / 2, -h - 8 * k, w, h, 8 * k); else ctx.rect(bx - w / 2, -h - 8 * k, w, h);
    ctx.moveTo(-4 * k, -8 * k - 0.5); ctx.lineTo(-7 * k, 0); ctx.lineTo(3 * k, -8 * k - 0.5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-3 * k, -9.5 * k, 5.5 * k, 2.5 * k); // hide the join where the tail meets the bubble
    ctx.fillStyle = K ? K.INK : P.line; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, bx, -h / 2 - 8 * k + 0.5);
    ctx.restore();
  }
  function drawFlops(vk) {
    if (!G.flops) G.flops = [];
    const now = performance.now(); // real frame time (a fixed 1/60 ran twice as fast on 120 Hz phones)
    const dt = G.state === 'playing' && !(G.hitStop > 0) ? clamp((now - (G.flopT || now)) / 1000, 0, 0.05) : 0;
    G.flopT = now;
    G.flops = G.flops.filter((f) => (f.t += dt) < 1.5);
    if (G.flops.length > 40) G.flops.splice(0, G.flops.length - 40);
    G.flops.forEach((f) => {
      const fn = DRAW.enemy[f.type];
      if (!fn) return;
      const size = f.d.r * 3.15 * vk * (f.giant ? 1.35 : 1);
      const k = Math.min(1, f.t / 0.35);
      const hop = Math.sin(Math.min(1, f.t / 0.45) * Math.PI) * size * 0.35;
      const sq = f.t > 0.35 && f.t < 0.5 ? 1 - Math.sin(((f.t - 0.35) / 0.15) * Math.PI) * 0.18 : 1;
      const slide = f.ka === undefined ? 0 : (1 - Math.pow(1 - Math.min(1, f.t / 0.4), 3)) * size * 0.3; // knocked back, away from the tree
      const fx = f.x + (slide && Math.cos(f.ka) * slide), fy = f.y + (slide && Math.sin(f.ka) * slide);
      ctx.save();
      ctx.globalAlpha = f.t > 1 ? Math.max(0, 1 - (f.t - 1) / 0.5) : 1;
      ctx.translate(fx, fy - hop + size * 0.25 * k);
      ctx.scale(f.face, sq);
      ctx.rotate(-f.spin * (Math.PI / 2) * (1 - Math.pow(1 - k, 3)));
      fn(ctx, { type: f.type, d: f.d, id: f.id, hp: 0, maxHp: 1, state: 'stun', latched: false, bob: 0, x: f.x, y: f.y }, { size, t: G.t, flash: 0, face: f.face, colors: P, world: GFX });
      ctx.restore();
      if (f.t < 0.6 && f.t > 0.3) { ctx.save(); ctx.globalAlpha = 0.7 * (1 - (f.t - 0.3) / 0.3); window.STICK.puff(ctx, fx, fy + size * 0.3, size * 0.12); ctx.restore(); }
      if (f.t > 0.45 && f.t < 1.4 && !f.say) { // three little stars go round over them
        const u = (f.t - 0.45) / 0.95; const hx = fx + f.spin * f.face * size * 0.28, hy = fy + size * 0.12; const rr = size * 0.2;
        ctx.save(); ctx.globalAlpha = Math.min(1, u * 5, (1 - u) * 4) * 0.85; ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4 * Math.min(1.6, vk); ctx.lineCap = 'round';
        ctx.beginPath();
        for (let j = 0; j < 3; j++) {
          const aa = f.t * 5 + (j / 3) * TAU; const sx = hx + Math.cos(aa) * rr, sy = hy - size * 0.12 + Math.sin(aa) * rr * 0.35; const sr = size * 0.045;
          ctx.moveTo(sx - sr, sy); ctx.lineTo(sx + sr, sy); ctx.moveTo(sx, sy - sr); ctx.lineTo(sx, sy + sr);
        }
        ctx.stroke(); ctx.restore();
      }
      if (f.say && f.t > 0.25) drawQuip(fx, fy - size * 0.25, f.say, f.t - 0.25, 1.25);
    });
  }
  // Fuse Tick: a spark fizzing on the fuse, faster and hotter as it nears the hull
  function drawFuse(e, size, face) {
    const near = 1 - clamp((Math.hypot(e.x, e.y) - HULL_R) / 320, 0, 1);
    const fx = e.x + (e.kx || 0) + face * (14 / 96) * size; const fy = e.y + (e.ky || 0) - (44 / 96) * size;
    const fl = 0.7 + Math.sin(G.t * (18 + near * 30) + e.id) * 0.3;
    const r = size * (0.07 + near * 0.05) * fl;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    glow(fx, fy, r * 4, '255,170,70', 0.5 + near * 0.4);
    if (near > 0.5) glow(e.x, e.y, size * 0.55, '255,90,40', (near - 0.5) * (0.4 + Math.sin(G.t * 20) * 0.2));
    ctx.fillStyle = '#FFF6D2';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) { const rr = k % 2 ? r * 0.35 : r * 1.6; const aa = (k / 8) * TAU + G.t * 6; ctx[k ? 'lineTo' : 'moveTo'](fx + Math.cos(aa) * rr, fy + Math.sin(aa) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.restore();
    if (G.state === 'playing' && !(G.hitStop > 0) && Math.random() < 0.25 + near * 0.4) G.fx.push({ x: fx, y: fy, vx: rand(-60, 60), vy: rand(-90, -10), life: 0.2, max: 0.25, col: '#FFC860', size: 2, kind: 'spark' });

  }
  // Shellback armour: a faceted crystal dome over the shell, with a tap ripple
  function drawShell(e, size) {
    const r = size * 0.4; const hit = (e.shellHit = Math.max(0, (e.shellHit || 0) - 1 / 60)) > 0;
    const worn = 1 - clamp(e.shellHp / (e.maxHp * 1.1), 0, 1);
    ctx.save(); ctx.translate(e.x, e.y - r * 0.12);
    ctx.globalCompositeOperation = 'lighter';
    glow(0, 0, r * 1.5, '120,220,255', 0.22 + Math.sin(G.t * 4 + e.id) * 0.06);
    ctx.globalCompositeOperation = 'source-over';
    const pts = 7;
    ctx.beginPath();
    for (let k = 0; k < pts; k++) { const a = -Math.PI / 2 + (k / pts) * TAU; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.82); }
    ctx.closePath();
    ctx.fillStyle = hit ? 'rgba(235,250,255,0.75)' : 'rgba(150,225,255,0.42)'; ctx.fill();
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(235,250,255,0.85)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let k = 0; k < pts; k++) { const a = -Math.PI / 2 + (k / pts) * TAU; ctx.moveTo(0, -r * 0.1); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.82); }
    ctx.stroke();
    if (worn > 0.35) { ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.3); ctx.lineTo(-r * 0.1, r * 0.05); ctx.lineTo(-r * 0.3, r * 0.45); if (worn > 0.7) { ctx.moveTo(r * 0.55, -r * 0.2); ctx.lineTo(r * 0.15, r * 0.15); ctx.lineTo(r * 0.4, r * 0.5); } ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.16, r * 0.07, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
    if (G.state === 'playing') tapCue(e.x, e.y, size * 0.45, '#8FE3FF', true, false);
  }
  function drawEffects() {
    // telegraphs
    G.marks.forEach((m) => {
      const u = 1 - m.life / m.max;
      ctx.save();
      ctx.strokeStyle = m.col;
      if (m.line) {
        ctx.globalAlpha = 0.4 + u * 0.5; ctx.setLineDash([8, 6]); ctx.lineWidth = m.thin ? 2 : 3.5;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x2, m.y2); ctx.stroke();
      } else if (m.ring) {
        ctx.globalAlpha = 0.3 + u * 0.6; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r * (1.4 - u * 0.8), 0, TAU); ctx.stroke();
      } else {
        ctx.globalAlpha = 0.18; ctx.fillStyle = m.col; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.9; ctx.setLineDash([6, 5]); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * u, 0, TAU); ctx.fill();
      }
      ctx.restore();
    });
    // smoke and debris (normal blending)
    G.fx.forEach((f) => {
      if (f.kind === 'flash' || f.kind === 'fire' || f.kind === 'spark' || f.kind === 'frost' || f.kind === 'star' || f.kind === 'sweep' || f.kind === 'rays') return;
      const a = clamp(f.life / f.max, 0, 1);
      if (f.kind === 'smoke') {
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (1.8 - a), 0, TAU); ctx.fill();
      } else if (f.kind === 'pow' || f.kind === 'tick') {
        const u = 1 - a; const k = wtx();
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
        ctx.strokeStyle = GFX.ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.globalAlpha = a < 0.5 ? a * 2 : 1;
        if (f.kind === 'pow') {
          const r = f.size * (0.55 + 0.45 * (1 - (1 - u) * (1 - u))) * Math.min(1.6, k);
          ctx.lineWidth = 2.2 * Math.min(1.6, k);
          ctx.fillStyle = '#FFFDF6';
          ctx.beginPath();
          for (let j = 0; j < 14; j++) { const rr = j % 2 ? r * 0.5 : r * (j % 4 ? 0.85 : 1); const aa = (j / 14) * TAU; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(aa) * rr, Math.sin(aa) * rr); }
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
          const L = f.size * Math.min(1.6, k); ctx.lineWidth = 2 * Math.min(1.6, k);
          ctx.beginPath();
          for (let j = -1; j <= 1; j++) { const aa = j * 0.55; const r0 = L * (0.25 + u * 0.35); const r1 = L * (0.7 + u * 0.35) * (j ? 0.8 : 1); ctx.moveTo(Math.cos(aa) * r0, Math.sin(aa) * r0); ctx.lineTo(Math.cos(aa) * r1, Math.sin(aa) * r1); }
          ctx.stroke();
        }
        ctx.restore();
      } else if (f.kind === 'casing') {
        ctx.globalAlpha = a;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot + G.t * 14);
        ctx.fillStyle = P.gold; ctx.fillRect(-2.5, -1.2, 5, 2.4); ctx.restore();
      } else {
        ctx.globalAlpha = a;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate((f.rot || 0) + (1 - a) * 6);
        ctx.fillStyle = f.col; ctx.fillRect(-f.size / 2, -f.size / 2, f.size, f.size);
        ctx.strokeStyle = GFX.ink; ctx.lineWidth = 0.8; ctx.strokeRect(-f.size / 2, -f.size / 2, f.size, f.size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    });
    // mortar shells (arc, with a ground shadow)
    G.shells.forEach((s) => {
      const u = s.t / s.dur;
      const x = s.x0 + (s.x1 - s.x0) * u;
      const y = s.y0 + (s.y1 - s.y0) * u;
      const h = Math.sin(u * Math.PI) * 90;
      ctx.fillStyle = P.shadow; ctx.beginPath(); ctx.ellipse(x, y, 7, 3, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - h, 6.5, 0, TAU); ctx.fillStyle = GFX.metalL; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - 2, y - h - 2, 2, 0, TAU); ctx.fillStyle = P.gold; ctx.fill();
    });
    // Tree's Company: shots, beams and bites in ink (glowing streaks vanish on white paper). On the 3D page they're
    // lifted near the tree, so they leave from the raised branches instead of from under the canopy.
    {
      const lift = (x, y) => (dioLive() ? -DIO_LIFT() * Math.max(0, 1 - Math.hypot(x, y) / 320) : 0);
      ctx.save(); ctx.lineCap = 'round';
      G.shots.forEach((s) => {
        if (s.disc) return;
        const sp = Math.hypot(s.vx, s.vy) || 1;
        const hx = s.x, hy = s.y + lift(s.x, s.y);
        const tx = s.x - (s.vx / sp) * 20, ty = s.y - (s.vy / sp) * 20; const tly = ty + lift(tx, ty);
        ctx.strokeStyle = 'rgba(35,38,77,0.22)'; ctx.lineWidth = Math.max(1.5, s.r * 0.9);
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, tly); ctx.stroke();
        const r = Math.max(3.2, s.r * 1.05);
        ctx.fillStyle = '#B9814A'; ctx.strokeStyle = '#23264D'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(hx, hy, r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#7A5634'; ctx.beginPath(); ctx.arc(hx - (s.vx / sp) * r * 0.5, hy - (s.vy / sp) * r * 0.5, r * 0.55, 0, TAU); ctx.fill();
      });
      G.beams.forEach((b) => {
        const a = b.life / b.max;
        const y1 = b.y1 + lift(b.x1, b.y1);
        ctx.strokeStyle = b.enemy ? `rgba(217,72,59,${0.22 * a})` : `rgba(217,162,31,${0.3 * a})`; ctx.lineWidth = b.w * 2;
        ctx.beginPath(); ctx.moveTo(b.x1, y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.strokeStyle = b.enemy ? `rgba(217,72,59,${0.9 * a})` : `rgba(201,140,20,${0.9 * a})`; ctx.lineWidth = Math.max(2, b.w * 0.4);
        ctx.beginPath(); ctx.moveTo(b.x1, y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      });
      G.zaps.forEach((z) => {
        const a = z.life / z.max;
        ctx.strokeStyle = z.col === P.good ? `rgba(63,122,58,${0.85 * a})` : `rgba(59,127,184,${0.85 * a})`; ctx.lineWidth = Math.max(1.6, z.w * 0.8);
        ctx.beginPath();
        z.pts.forEach((p, k) => {
          const py = p.y + (k === 0 ? lift(p.x, p.y) : 0);
          if (k === 0) { ctx.moveTo(p.x, py); return; }
          const q = z.pts[k - 1]; const qy = q.y + (k === 1 ? lift(q.x, q.y) : 0);
          if (z.jag) for (let j = 1; j < 5; j++) { const t = j / 5; ctx.lineTo(q.x + (p.x - q.x) * t + rand(-7, 7), qy + (py - qy) * t + rand(-7, 7)); }
          ctx.lineTo(p.x, py);
        });
        ctx.stroke();
      });
      ctx.restore();
    }
    // glowing layer: flashes, fire, sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    G.fx.forEach((f) => {
      const a = clamp(f.life / f.max, 0, 1);
      ctx.globalCompositeOperation = f.kind === 'spark' ? 'source-over' : 'lighter'; // on paper, light adds nothing: sparks are ink
      if (f.kind === 'flash') {
        const fg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size);
        if (f.acid) { fg.addColorStop(0, `rgba(220,255,190,${a})`); fg.addColorStop(0.4, `rgba(140,225,90,${a * 0.6})`); fg.addColorStop(1, 'rgba(90,180,60,0)'); } else { fg.addColorStop(0, `rgba(255,248,220,${a})`); fg.addColorStop(0.4, `rgba(255,190,90,${a * 0.6})`); fg.addColorStop(1, 'rgba(255,150,60,0)'); }
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, TAU); ctx.fill();
      } else if (f.kind === 'fire') {
        const r = f.size * (0.6 + (1 - a) * 0.9);
        ctx.fillStyle = a > 0.6 ? `rgba(255,236,170,${a * 0.8})` : `rgba(255,${Math.round(120 + a * 100)},60,${a * 0.7})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill();
      } else if (f.kind === 'frost') {
        glow(f.x, f.y, f.size * (2 - a), '190,235,255', a * 0.45);
      } else if (f.kind === 'sweep') { // wave clear: a soft gold beam circles the rig once
        const u = 1 - a; const e = 1 - (1 - u) * (1 - u); // ease out
        const head = f.a0 - Math.PI / 2 + e * TAU;
        const fade = Math.min(1, a * 2.2);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const N = 12; const span = 1.1;
        for (let j = 0; j < N; j++) {
          const t0 = head - (j / N) * span; const t1 = head - ((j + 1) / N) * span;
          ctx.fillStyle = `rgba(255,214,107,${0.3 * fade * (1 - j / N) * (1 - j / N)})`;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, f.size, t1, t0); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = `rgba(255,246,210,${0.55 * fade})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(Math.cos(head) * HULL_R, Math.sin(head) * HULL_R); ctx.lineTo(Math.cos(head) * f.size, Math.sin(head) * f.size); ctx.stroke();
        ctx.restore();
      } else if (f.kind === 'rays') { // boss blast: tapered gold light beams that grow and slowly turn
        const u = 1 - a; const L = f.size * (0.35 + 0.65 * (1 - (1 - u) * (1 - u)));
        const fade = Math.min(1, a * 1.6);
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a0 + u * 0.35);
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 12; k++) {
          const aa = (k / 12) * TAU; const len = L * (k % 2 ? 0.62 : 1); const wd = k % 2 ? 0.05 : 0.085;
          const g = ctx.createLinearGradient(0, 0, Math.cos(aa) * len, Math.sin(aa) * len);
          g.addColorStop(0, `rgba(255,246,210,${0.55 * fade})`); g.addColorStop(1, 'rgba(255,190,90,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, len, aa - wd, aa + wd); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      } else if (f.kind === 'star') { // four-point twinkle that swells and fades
        const u = 1 - a;
        const r = f.size * (0.5 + u * 0.9);
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(u * 0.8);
        ctx.globalCompositeOperation = 'lighter';
        glow(0, 0, r * 1.3, '255,214,107', a * 0.8);
        ctx.globalCompositeOperation = 'source-over'; // a gold star with an ink edge, so it shows on paper
        ctx.globalAlpha = Math.min(1, a * 1.6);
        ctx.fillStyle = P.gold; ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) { const rr = k % 2 ? r * 0.2 : r; const aa = (k / 8) * TAU; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(aa) * rr, Math.sin(aa) * rr); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (f.kind === 'spark') {
        ctx.strokeStyle = f.col; ctx.globalAlpha = a; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.04, f.y - f.vy * 0.04); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });
    ctx.globalCompositeOperation = 'source-over'; // rings in ink and gold (they were added light, invisible on white paper)
    G.rings.forEach((r) => {
      const u = 1 - r.life / r.max;
      ctx.globalAlpha = (1 - u) * 0.9; ctx.strokeStyle = r.col; ctx.lineWidth = 4 * (1 - u) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * u, 0, TAU); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    // enemy shots: hot red cores with a glow
    const shk = Math.min(1.8, wtx()); // shots stay big enough to see (and swat) on phones
    G.eshots.forEach((s) => {
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const sr = s.r * shk;
      const eg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, sr * 3);
      eg.addColorStop(0, 'rgba(255,140,120,0.7)'); eg.addColorStop(1, 'rgba(255,90,70,0)');
      ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(s.x, s.y, sr * 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,100,0.45)'; ctx.lineWidth = sr * 1.4;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - (s.vx / sp) * 26 * shk, s.y - (s.vy / sp) * 26 * shk); ctx.stroke();
    });
    ctx.restore();
    G.eshots.forEach((s) => {
      const sr = s.r * shk;
      ctx.beginPath(); ctx.arc(s.x, s.y, sr + 2 * shk, 0, TAU); ctx.fillStyle = P.outline; ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, s.y, sr, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, s.y, sr * 0.6, 0, TAU); ctx.fillStyle = s.col; ctx.fill();
    });
    // floating numbers
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    G.texts.forEach((t) => {
      ctx.globalAlpha = clamp((t.life / t.max) * 2, 0, 1);
      const k = t.dmg ? Math.sqrt(wtx()) : wtx();
      ctx.font = t.hand ? `600 ${Math.round((t.size + 2) * k)}px 'Shantell Sans', 'Comic Sans MS', sans-serif` : `700 ${Math.round((t.size + 1) * k)}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
      ctx.lineWidth = 4 * k; ctx.strokeStyle = P.outline; ctx.lineJoin = 'round';
      if (t.hand) { // long captions shrink to fit a phone screen
        const m = ctx.getTransform(); const px = ctx.measureText(t.text).width * Math.hypot(m.a, m.b); const lim = ctx.canvas.width * 0.88;
        if (px > lim) ctx.font = `600 ${Math.max(8, Math.floor((t.size + 2) * k * lim / px))}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
      }
      // Tree's Company: words land like a rubber stamp (big, then settle with a tiny tilt) instead of just appearing
      const age = t.max - t.life;
      if (age < 0.18) {
        const u = age / 0.18; const sc = 1 + (1 - u) * (1 - u) * (t.dmg ? 0.5 : 0.7);
        ctx.save(); ctx.translate(t.x, t.y); ctx.scale(sc, sc); ctx.rotate(t.rot || 0);
        ctx.strokeText(t.text, 0, 0); ctx.fillStyle = t.col; ctx.fillText(t.text, 0, 0);
        ctx.restore();
      } else if (t.rot) {
        ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.rot);
        ctx.strokeText(t.text, 0, 0); ctx.fillStyle = t.col; ctx.fillText(t.text, 0, 0);
        ctx.restore();
      } else { ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.col; ctx.fillText(t.text, t.x, t.y); }
      ctx.globalAlpha = 1;
    });
  }
  const SHOW_LANES = false;
  function drawEdgeArrows() {
    if (!SHOW_LANES) return;
    let list = [];
    if (G.state === 'playing') list = G.plan.pushes.filter(incoming).map((p) => ({ a: p.dir.ang, label: p.boss ? 'BOSS' : '', big: p.boss }));
    else if (G.state === 'reward' && G.plan) {
      G.plan.dirs.forEach((n) => {
        const d = DIRS.find((q) => q.name === n);
        const order = G.plan.pushes.map((p, k) => (p.dir.name === n ? (p.boss ? 'B' : String(k + 1)) : null)).filter(Boolean);
        list.push({ a: d.ang, label: order.map((n) => (n === 'B' ? 'BOSS' : n)).join(' · '), big: false, calm: true });
      });
    }
    if (!list.length) return;
    const c = viewCenter();
    let bottomPad = G.state === 'reward' ? 300 : 48;
    if (G.state === 'reward') { // keep the arrows above the card panel (it is taller on phones)
      const top = rewardTop;
      if (top > 0 && top < H) bottomPad = clamp(H - top + 34, 120, H - c.y - 50);
    }
    list.forEach((w) => {
      const dx = Math.cos(w.a);
      const dy = Math.sin(w.a);
      const m = 52;
      const tx = dx > 0 ? (W - m - c.x) / dx : dx < 0 ? (m - c.x) / dx : Infinity;
      const ty = dy > 0 ? (H - bottomPad - c.y) / dy : dy < 0 ? (m + 40 - c.y) / dy : Infinity;
      const t = Math.min(tx, ty);
      const x = c.x + dx * t;
      const y = c.y + dy * t;
      const pulse = w.calm ? 1 : 1 + Math.sin(G.t * 12) * 0.12;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(pulse * (w.big ? 1.3 : 1), pulse * (w.big ? 1.3 : 1));
      ctx.rotate(w.a + Math.PI);
      ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-9, -18); ctx.lineTo(-2, 0); ctx.lineTo(-9, 18); ctx.closePath();
      ctx.fillStyle = `rgb(${DANGER_RGB})`; ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
      // label sits just inside the arrow (only bosses and the pick-screen pack order get one)
      if (!w.label) return;
      const lx = x - dx * 42;
      const ly = y - dy * 30;
      ctx.font = "700 16px 'Big Shoulders Stencil Display', sans-serif";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(w.label).width + 14;
      ctx.fillStyle = `rgba(${DANGER_RGB},0.92)`;
      ctx.beginPath(); ctx.roundRect(lx - tw / 2, ly - 11, tw, 22, 6); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(w.label, lx, ly + 1);
    });
  }
  // boss entrance: letterbox bars slide in, the name slams onto the screen, then it all slides away
  function drawBossIntro() {
    const bi = G.bossIntro;
    if (!bi) return;
    drawBossIntroStick(bi); return;
  }
  // Tree's Company boss entrance: a ruled index card drops in with a big drawing of the boss, its name and a tip
  function drawBossIntroStick(bi) {
    const K = window.STICK;
    const u = 1 - bi.t / bi.max;
    const k = Math.min(1, u / 0.15, bi.t / 0.35);
    const drop = 1 - Math.min(1, u / 0.16); // 1 → 0 as it lands
    K.setBoil(G.t);
    ctx.save();
    // the card: a small strip near the top, so the fight stays in view (the user: the boss text covered the screen)
    const cw = Math.min(W * 0.8, 400);
    const ch = Math.min(H * 0.16, cw * 0.3);
    let top = 14; // just under the stats box / pause button if the card would overlap them (phones)
    document.querySelectorAll('.hud-left, .hud-right').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && r.right > (W - cw) / 2 && r.left < (W + cw) / 2) top = Math.max(top, r.bottom + 14); });
    const cy = top + ch / 2 - drop * (top + ch * 1.2);
    ctx.translate(W / 2, cy);
    ctx.rotate(-0.035 + drop * 0.2);
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.fillStyle = 'rgba(35,38,77,0.16)'; ctx.fillRect(-cw / 2 + 6, -ch / 2 + 7, cw, ch); // shadow
    K.pen(ctx, 2.4, K.INK); K.box(ctx, -cw / 2, -ch / 2, cw, ch, '#FFFFFF');
    ctx.save(); ctx.globalAlpha *= 0.5; K.pen(ctx, 1, '#7FB2E5');
    for (let y = -ch / 2 + ch * 0.3; y < ch / 2 - 4; y += ch * 0.14) K.ln(ctx, -cw / 2 + 4, y, cw / 2 - 4, y, 0.3);
    K.pen(ctx, 1.2, K.RED); K.ln(ctx, -cw / 2 + 4, -ch / 2 + ch * 0.2, cw / 2 - 4, -ch / 2 + ch * 0.2, 0.3);
    ctx.restore();
    // a piece of tape on top
    ctx.save(); ctx.rotate(0.06); ctx.fillStyle = 'rgba(242,217,78,0.55)'; ctx.fillRect(-28, -ch / 2 - 9, 56, 18); ctx.restore();
    // the boss, big, on the left
    const pw = ch * 0.95;
    ctx.save(); ctx.translate(-cw / 2 + pw * 0.62, -ch * 0.02);
    try { const e = bi.e || { type: bi.type, d: ENEMIES[bi.type], hp: 1, maxHp: 1, x: 0, y: 0 }; DRAW.enemy[bi.type](ctx, Object.assign({}, e, { x: 0, y: 0, flash: 0 }), { size: pw * 0.92, t: G.t, flash: 0, face: 1, colors: P, world: GFX }); } catch (err) { /* draw what we can */ }
    ctx.restore();
    // words on the right
    const tx = -cw / 2 + pw * 1.2; const tw = cw / 2 - tx - 14; const mid = tx + tw / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fs = Math.min(40, ch * 0.24);
    ctx.font = `700 ${Math.round(fs * 0.38)}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
    ctx.fillStyle = K.RED; ctx.fillText('SOMEONE IMPORTANT IS COMING', mid, -ch / 2 + ch * 0.11, tw);
    ctx.font = `800 ${Math.round(fs)}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
    ctx.fillStyle = K.INK; ctx.fillText(String(bi.name).toUpperCase(), mid, -ch * 0.06, tw);
    if (bi.tip) {
      ctx.font = `600 ${Math.round(Math.max(12, fs * 0.42))}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
      ctx.fillStyle = 'rgba(35,38,77,0.8)'; ctx.fillText(bi.tip, mid, ch * 0.26, tw);
    }
    ctx.restore();
  }
  // the top of the free space under the stats box / pause button / a coach line, in the middle column (re-measured twice a second)
  let hudLow = { y: 14, at: -1, w: 0 };
  function hudBottom(half) {
    const now = performance.now();
    if (now - hudLow.at > 500 || hudLow.w !== half) {
      let top = 14;
      document.querySelectorAll('.hud-left, .hud-right, .coach:not(.hidden)').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && r.bottom < H / 2 && r.right > W / 2 - half && r.left < W / 2 + half) top = Math.max(top, r.bottom); });
      hudLow = { y: top, at: now, w: half };
    }
    return hudLow.y;
  }
  function drawCombo() {
    if (!G || G.combo < 5 || !G.comboT || G.bossIntro) return;
    // a fixed spot near the top of the screen, clear of the tree and its PERFECTs (it used to sit over the canopy on phones)
    const x = W / 2;
    const y = hudBottom(90) + 30;
    const k = G.combo;
    const pop = 1 + G.comboPop * 0.25;
    const fade = Math.min(1, G.comboT / 0.4);
    const col = k >= 50 ? '#D9483B' : k >= 25 ? '#C9741F' : '#D9A21F';
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${k >= 25 ? 26 : 22}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
    ctx.lineWidth = 6; ctx.strokeStyle = P.outline;
    ctx.strokeText(`×${k} COMBO`, 0, 0);
    ctx.fillStyle = col; ctx.fillText(`×${k} COMBO`, 0, 0);
    // timer bar: keep killing before it runs out
    const w = 90;
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-w / 2, 20, w, 4);
    ctx.fillStyle = col; ctx.fillRect(-w / 2, 20, w * (G.comboT / (G.rigDef.comboWin || 1.6)), 4);
    ctx.restore();
  }
  function drawBossBar() {
    const b = G.bossBar;
    if (!b || b.hp <= 0 || G.state === 'over' || G.state === 'won') return; // not under the end-of-run page
    // a slim strip on the bottom edge (it used to be a big box over the field): name + thin bar
    const narrow = W < 640;
    const x = narrow ? 150 : (W - Math.min(420, W - 300)) / 2;
    const w = narrow ? W - x - 16 : Math.min(420, W - 300);
    const y = H - 14;
    ctx.save();
    // ink on paper: a faint track, the red fill eased toward the real health so hits slide instead of jump
    b.shown = b.shown == null ? b.hp : b.shown + (b.hp - b.shown) * 0.2;
    ctx.fillStyle = P.faint; ctx.fillRect(x, y, w, 6);
    ctx.fillStyle = P.danger; ctx.fillRect(x, y, w * clamp(b.shown / b.maxHp, 0, 1), 6);
    ctx.font = "700 14px 'Big Shoulders Stencil Display', sans-serif"; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = P.label; ctx.fillText(b.d.name, x, y - 5);
    ctx.restore();
  }
  // screen-space lighting: vignette, a light pool around the rig, danger pulses
  function drawLighting() {
    const c = viewCenter();
    const R = Math.hypot(W, H) * 0.62;
    const vg = ctx.createRadialGradient(c.x, c.y, 160 * VS(), c.x, c.y, R);
    vg.addColorStop(0, `${GFX.vig}0)`);
    vg.addColorStop(1, `${GFX.vig}0.1)`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    const low = G.rig.hp / G.rig.maxHp < 0.3 && G.state === 'playing';
    if ((G.bossBar && G.bossBar.hp > 0) || low) {
      const p = (0.18 + Math.sin(G.t * (low ? 7 : 3)) * 0.1) * 0.45;
      const rg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
      rg.addColorStop(0, 'rgba(255,60,40,0)');
      rg.addColorStop(1, `rgba(255,60,40,${p})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }
  }
  // Deep Shaft: a darkness layer with light holes cut out around the rig, its searchlight, shots and blasts
  let darkCv = null;
  // wide views see past the spawn ring: fade it into fog so enemies walk out of it instead of popping in
  function drawArenaFog() {
    if (viewR < spawnR - 80) return;
    const r0 = Math.max(0, spawnR - 110);
    const r1 = spawnR + 10;
    const col = '251,250,244';
    const g = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
    g.addColorStop(0, `rgba(${col},0)`);
    g.addColorStop(0.6, `rgba(${col},0.55)`);
    g.addColorStop(1, `rgba(${col},0.94)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, viewR + 200, 0, TAU);
    ctx.arc(0, 0, r0, 0, TAU, true);
    ctx.fill();
  }
  function drawDarkness() {
    if (!G || !G.site || !G.site.dark) return;
    if (!darkCv) darkCv = document.createElement('canvas');
    if (darkCv.width !== cv.width || darkCv.height !== cv.height) { darkCv.width = cv.width; darkCv.height = cv.height; }
    const d = darkCv.getContext('2d');
    d.setTransform(dpr, 0, 0, dpr, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, W, H);
    d.fillStyle = 'rgba(18,12,8,0.88)';
    d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const c = viewCenter();
    const z = VS() * (1 + (G.zoomPunch || 0));
    const hole = (x, y, r, a) => {
      const sx = c.x + x * z;
      const sy = c.y + y * z;
      const sr = Math.max(4, r * z);
      const g = d.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); d.arc(sx, sy, sr, 0, TAU); d.fill();
    };
    hole(0, 0, 290, 1);
    // searchlight along the gold notch
    const fa = G.rig.angle - Math.PI / 2;
    [[200, 120], [320, 150], [450, 180]].forEach(([dd, r]) => hole(Math.cos(fa) * dd, Math.sin(fa) * dd, r, 0.75));
    G.fx.forEach((f) => { const a = clamp(f.life / f.max, 0, 1); if (f.kind === 'flash') hole(f.x, f.y, f.size * 1.8, 0.95 * a); else if (f.kind === 'fire') hole(f.x, f.y, f.size * 2.4, 0.5 * a); });
    G.shots.forEach((q) => hole(q.x, q.y, 50, 0.55));
    G.eshots.forEach((q) => hole(q.x, q.y, 45, 0.7)); // enemy shots stay visible so they can be dodged by turning shields
    (G.rockets || []).forEach((q) => hole(q.x, q.y, 60, 0.6));
    G.rings.forEach((q) => hole(q.x, q.y, q.r + 50, 0.4 * (q.life / q.max)));
    G.beams.forEach((b) => { for (let k = 0; k <= 4; k++) hole(b.x1 + (b.x2 - b.x1) * (k / 4), b.y1 + (b.y2 - b.y1) * (k / 4), 70, 0.6 * (b.life / b.max)); });
    G.ore.forEach((o) => hole(o.x, o.y, 24, 0.45));
    G.field.forEach((f) => hole(f.x, f.y, 120, 0.75));
    if (G.site.vents) (G.vents || []).forEach((v) => hole(v.x, v.y, 60, 0.4));
    ctx.drawImage(darkCv, 0, 0, W, H);
    // warnings must stay readable in the dark: redraw the danger lanes on top, softer
    ctx.save();
    ctx.translate(c.x, c.y); ctx.scale(z, z);
    ctx.globalAlpha = 0.55;
    drawDangerWedges();
    ctx.restore();
    // glowing eyes in the dark
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.d.crate) return;
      const sx = c.x + e.x * z;
      const sy = c.y + e.y * z;
      const r = e.d.r * z;
      const col = e.elite || e.d.loot ? '255,210,90' : e.d.boss ? '255,80,60' : '255,70,70';
      const blink = Math.sin(G.t * 1.7 + e.id * 2.1) > 0.96 ? 0.15 : 1;
      [-1, 1].forEach((k) => {
        const g = ctx.createRadialGradient(sx + k * r * 0.28, sy - r * 0.15, 0, sx + k * r * 0.28, sy - r * 0.15, r * 0.45);
        g.addColorStop(0, `rgba(${col},${0.95 * blink})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx + k * r * 0.28, sy - r * 0.15, r * 0.45, 0, TAU); ctx.fill();
      });
    });
    ctx.restore();
  }
  // drifting ambient particles, one kind per dig site (screen space, gentle parallax-free drift)
  const motes = [];
  let moteT = 0;
  // wave events tint the whole screen a little, so you can feel which one is on without reading
  let evMood = 0; let evMoodKind = null; let evMoodT = 0;
  function drawEventMood() {
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, evMoodT ? now - evMoodT : 0); evMoodT = now;
    const on = G && G.state === 'playing' && G.event;
    if (on) evMoodKind = G.event;
    evMood = clamp(evMood + (on ? dt / 0.8 : -dt / 0.6), 0, 1);
    if (evMood <= 0 || !evMoodKind) return;
    const k = evMood * (calmFx ? 0.6 : 1);
    const vign = (rgb, a, inner = 0.42) => {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * inner, W / 2, H / 2, Math.hypot(W, H) / 2);
      g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    ctx.save();
    if (evMoodKind === 'gold') {
      ctx.globalCompositeOperation = 'lighter';
      vign('255,200,80', 0.14 * k);
      for (let i = 0; i < Math.min(40, motes.length); i++) { // gold glitter riding on the dust
        const m = motes[i]; const tw = Math.max(0, Math.sin(now * 2.6 + m.ph * 7));
        if (tw < 0.2) continue;
        const r = 1 + m.z * 1.4;
        ctx.fillStyle = `rgba(255,214,107,${tw * 0.8 * k})`;
        ctx.beginPath(); ctx.arc(m.x + 14, m.y - 9, r, 0, TAU); ctx.fill();
        if (tw > 0.9) { ctx.fillRect(m.x + 14 - r * 3, m.y - 9.5, r * 6, 1); ctx.fillRect(m.x + 13.5, m.y - 9 - r * 3, 1, r * 6); }
      }
    } else if (evMoodKind === 'swarm') {
      vign('200,40,40', (0.16 + Math.sin(now * 3) * 0.04) * k);
    } else if (evMoodKind === 'giants') {
      vign('60,30,20', 0.32 * k, 0.36);
    } else if (evMoodKind === 'rush') {
      const b = Math.max(beatPulse(), (G && G.fever > 0) ? 0.3 : 0);
      ctx.globalCompositeOperation = 'lighter';
      vign('200,90,255', (0.08 + b * 0.16) * k, 0.4);
    }
    ctx.restore();
  }
  function drawMotes() {
    const site = SITES[siteNow] || SITES.quarry;
    const kind = site.snow ? 'snow' : site.lava ? 'ember' : site.gems ? 'gem' : site.goldDust ? 'goldd' : 'dust';
    const n = Math.round((kind === 'snow' ? 110 : kind === 'dust' ? 45 : 60) * Math.min(1.4, (W * H) / (1280 * 800)));
    while (motes.length < n) motes.push({ x: Math.random() * W, y: Math.random() * H, z: 0.4 + Math.random() * 0.9, ph: Math.random() * TAU });
    motes.length = n;
    const t = performance.now() / 1000;
    const dt = Math.min(0.05, moteT ? t - moteT : 0);
    moteT = t;
    ctx.save();
    if (kind !== 'snow' && kind !== 'dust') ctx.globalCompositeOperation = 'lighter';
    for (const m of motes) {
      let vx;
      let vy;
      if (kind === 'snow') { vx = 16 + Math.sin(t * 0.7 + m.ph) * 12; vy = 30 * m.z; }
      else if (kind === 'ember') { vx = Math.sin(t * 1.3 + m.ph) * 10; vy = -26 * m.z; }
      else { vx = 7 * m.z + Math.sin(t * 0.5 + m.ph) * 5; vy = Math.cos(t * 0.4 + m.ph) * 5 - 2; }
      m.x += vx * dt; m.y += vy * dt;
      if (m.x < -10) m.x += W + 20; else if (m.x > W + 10) m.x -= W + 20;
      if (m.y < -10) m.y += H + 20; else if (m.y > H + 10) m.y -= H + 20;
      const r = (kind === 'snow' ? 1.3 : 1) * (0.8 + m.z * 1.6);
      if (kind === 'snow') ctx.fillStyle = `rgba(255,255,255,${0.35 + m.z * 0.35})`;
      else if (kind === 'ember') { const fl = 0.5 + 0.5 * Math.sin(t * 6 + m.ph * 3); ctx.fillStyle = `rgba(255,${120 + fl * 80 | 0},50,${0.35 + fl * 0.45})`; }
      else if (kind === 'gem' || kind === 'goldd') { const tw = Math.max(0, Math.sin(t * 2.2 + m.ph * 5)); ctx.fillStyle = kind === 'gem' ? `rgba(255,190,255,${tw * 0.8})` : `rgba(255,214,107,${tw * 0.85})`; if (tw > 0.85) { ctx.fillRect(m.x - r * 2.5, m.y - 0.5, r * 5, 1); ctx.fillRect(m.x - 0.5, m.y - r * 2.5, 1, r * 5); } }
      else ctx.fillStyle = `rgba(90,70,50,${0.12 + m.z * 0.12})`;
      ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function render() {
    // where the card panel starts (phones stack the cards tall, so the rig moves up into the space above them)
    rewardTop = 0; rewardLeft = 0;
    if (G && G.state === 'reward') { const rp = document.querySelector('#reward:not(.hidden) .reward-panel'); if (rp) { const rr = rp.getBoundingClientRect(); rewardTop = rr.top; rewardLeft = rr.left; } }
    rewardCoach = 0;
    if (rewardTop > 0) { const co = document.querySelector('.coach:not(.hidden)'); if (co) { const cr = co.getBoundingClientRect(); if (cr.width && cr.bottom > rewardTop - 80 && cr.top < rewardTop) rewardCoach = cr.top; } }
    ctx = cvCtx; // if a frame ever stopped part-way, never keep drawing into an off-screen canvas
    const live = dioLive();
    if (window.DIO && window.DIO.ready) window.DIO.show(live);
    if (live && window.DIO.desk && dioDeskCol !== GFX.ground) { // the paper around the page is the same paper as the page
      dioDeskCol = GFX.ground; const h = parseInt(String(GFX.ground).slice(1), 16);
      if (h >= 0) window.DIO.desk.material.color.setRGB(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
    }
    const screenCtx = ctx;
    const realDpr = dpr;
    if (live && dioLite) { dpr = 1; window.DIO.shadow = 1024; } // lighter 3D page: everything drawn for it at 1× (the screen overlays stay sharp)
    if (live) { dioW = dioCanvas(dioW); dioT = dioCanvas(dioT); ctx = dioW.getContext('2d'); window.DIO.begin(VS() * dpr > 1.2 ? 128 : 96); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = GFX.ground;
    ctx.fillRect(0, 0, W, H);
    updateCam();
    const c = viewCenter();
    const gt = groundTexture();
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(VS(), VS());
    ctx.drawImage(gt.c, -gt.R, -gt.R, gt.R * 2, gt.R * 2);
    ctx.restore();
    if (!G) { dpr = realDpr; drawTitleRig(); return; }
    ctx.save(); ctx.globalAlpha = 0.36; ctx.fillStyle = GFX.ground; ctx.fillRect(0, 0, W, H); ctx.restore();
    const sh = G.shake * (calmFx ? 0.25 : 1);
    const zp = 1 + (calmFx ? 0 : (G.zoomPunch || 0));
    ctx.save();
    ctx.translate(c.x + rand(-sh, sh) * 0.5, c.y + rand(-sh, sh) * 0.5);
    ctx.scale(VS() * zp, VS() * zp);
    drawDecals();
    drawDangerWedges();
    drawVents();
    drawCones();
    drawField();
    drawGravWells();
    drawEnemies();
    drawOre();
    drawDrops();
    if (live && TREE_UP) drawRigDio(); else drawRig();
    drawSkill();
    drawDrones();
    drawEffects();
    drawRockets();
    drawArenaFog();
    const pageCtx = ctx;
    if (live) { const m = ctx.getTransform(); ctx = dioT.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, dioT.width, dioT.height); ctx.setTransform(m); }
    drawRhythm(); // rhythm notes sit on top of everything in the world, so they're never hidden
    if (live && TREE_UP && G.tb !== undefined) { const ov = canopyOnPage(c); ctx.save(); ctx.translate(ov.x, ov.y); ctx.scale(ov.s, ov.s); drawTreeBeat(); ctx.restore(); } // over the raised canopy, but casts no shadow
    drawKeyCaps();
    ctx = pageCtx;
    ctx.restore();
    const pageDpr = dpr; dpr = realDpr;
    if (live) {
      ctx = screenCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      window.DIO.render({ W, H, dpr: pageDpr, cx: c.x, cy: c.y, t: G.t, ground: dioW, top: dioT, rig: !TREE_UP ? null : { canvas: dioR, x: c.x, y: c.y, size: 430 * VS(), lift: 105 * VS(), trunkW: 60 * VS(), hitR: (OUT_R + 34) * VS() } });
    }
    drawDarkness();
    drawMotes();
    drawLighting();
    drawSky();
    drawEventMood();
    drawRhFlash();
    drawEdgeArrows();
    drawBossBar();
    if (G.state === 'playing') drawCombo();
    drawBossIntro();
    if (G.state === 'playing') drawPurse();
    if (G.tut && G.state === 'reward') tutPlace();
    drawFever();
    ghostHud();
    if (live) { // test readout, so the phone's frame rate can be reported back
      ctx.save(); ctx.font = "600 12px 'Shantell Sans', sans-serif"; ctx.fillStyle = 'rgba(35,38,77,0.7)'; ctx.textAlign = 'left';
      if (/[?&]fps=1/.test(location.search)) ctx.fillText(`3D${dioLite ? ' lite' : ''} · ${window.DIO.fps} fps`, 10, H - 10); ctx.restore(); // ?fps=1 shows the frame rate
    }
  }
  // Tree's Company: anything in a corner (stats, pause, banners) fades to see-through
  // while an enemy is behind it, and lets taps through to the game, so nothing is ever hidden on a small phone
  let ghostEls = null;
  function ghostHud() {
    if (!ghostEls) ghostEls = ['.hud-left', '.hud-right', '#hud-banner', '#coach', '#toast'].map((q) => document.querySelector(q)).filter(Boolean);
    const play = G && G.state === 'playing';
    const pts = play ? G.enemies.filter((e) => e.hp > 0 && !e.under).map((e) => { const q = toScreen(e.x, e.y); return [q.x, q.y, e.d.r * VS() + 10]; }) : [];
    ghostEls.forEach((el) => {
      let hit = false;
      if (pts.length && !el.classList.contains('hidden')) {
        const r = el.getBoundingClientRect();
        if (r.width) hit = pts.some(([x, y, rr]) => x > r.left - rr && x < r.right + rr && y > r.top - rr && y < r.bottom + rr);
      }
      el.classList.toggle('hud-ghost', hit);
    });
  }
  // behind the title card: the title scene (the tree side-on, the protester, Gary and the drum circle)
  function drawTitleRig() {
    const keep = G;
    G = demoRig;
    G.t += 1 / 60;
    drawTitleScene(); drawMotes(); G = keep;
  }
  // Tree's Company: the title shows the tree from the side (protester, sign, Gary, the drum circle, a logger who is early),
  // big beside the card on wide screens, in the small emblem beside the logo on phones. The drummers play to the music.
  let titleBeatN = 0; let titleLastPh = 0;
  // the title tree wears the chosen tree's colours and bits (stick.js titleScene `look`)
  const TITLE_LOOK = {
    prospector: { deco: 'acorns' },
    sequoia: { leaf: '#A9CC86', leafD: '#7FA862', trunk: '#C27A55', w: 1.35, deco: 'needles' },
    apple: { deco: 'apples' },
    cactus: { leaf: '#B9D99A', leafD: '#86AE66', deco: 'spines' },
    xmas: { leaf: '#86B77F', leafD: '#5E8F58', deco: 'baubles' },
    bastion: { leaf: '#B9CF8C', leafD: '#8EA862', trunk: '#DCCAB2', w: 1.9, deco: 'flat' },
    overclocker: { leaf: '#B9DA8C', leafD: '#7FB45A', trunk: '#A8CF7A', w: 0.75, deco: 'bamboo' },
    tinker: { leaf: '#B5D395', leafD: '#86AE66', deco: 'roots' },
    navigator: { leaf: '#8FB879', leafD: '#64905A', trunk: '#B0603E', w: 1.1, deco: 'needles' },
    trapper: { leaf: '#D5E6A6', leafD: '#8DB35E', deco: 'strands' },
    contractor: { leaf: '#BCD0C9', leafD: '#839F98', trunk: '#E8E1CF', deco: 'patches' },
    pulsar: { leaf: '#8DB577', leafD: '#5E8A4C', deco: 'tufts' },
    daredevil: { leaf: '#A9CC86', leafD: '#7FA862', trunk: '#A27852', w: 0.8, small: 1 },
    conductor: { leaf: '#D3C3EA', leafD: '#9B7FC9', deco: 'blossom' },
    alchemist: { leaf: '#5E7F57', leafD: '#3F5C3A', trunk: '#A0705A', deco: 'berries' },
    storm: { leaf: '#C6D4AB', leafD: '#8FA270', trunk: '#C9B79C', deco: 'scorch' },
    golden: { leaf: '#F2DC86', leafD: '#C9A33C', deco: 'fans' }
  };
  let titleTree = null; // the chosen tree's id (kept up to date by renderRigPicker)
  function drawTitleScene() {
    if (titleTree === null) { try { titleTree = loadSave().choice || 'prospector'; } catch (e) { titleTree = 'prospector'; } }
    const look = TITLE_LOOK[titleTree];
    let ph;
    try { ph = window.RigMusic.playing() ? heardPhase() : (G.t / 0.6) % 1; } catch (e) { ph = (G.t / 0.6) % 1; }
    if (ph < titleLastPh - 0.5) titleBeatN++;
    titleLastPh = ph;
    const bt = titleBeatN + ph;
    const K = window.STICK;
    if (W >= 900) {
      const c = viewCenter();
      const k = Math.min(H * 0.8 / 400, W * 0.5 / 440);
      ctx.save(); ctx.translate(c.x + k * 30, c.y + k * 10); ctx.scale(k, k);
      try { K.titleScene(ctx, G.t, bt, look); } finally { ctx.restore(); }
      return;
    }
    const el = document.getElementById('title-emblem');
    if (!el || !el.offsetParent) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sz = el.clientWidth;
    if (el.width !== Math.round(sz * dpr)) { el.width = el.height = Math.round(sz * dpr); emblemCtx = null; }
    if (!emblemCtx) emblemCtx = el.getContext('2d');
    const e = emblemCtx;
    e.setTransform(1, 0, 0, 1, 0, 0); e.clearRect(0, 0, el.width, el.height);
    const k = (sz * dpr) / 420;
    e.translate(el.width / 2, el.height / 2 + 4 * k); e.scale(k, k);
    try { K.titleScene(e, G.t, bt, look); } finally { e.setTransform(1, 0, 0, 1, 0, 0); }
  }
  let emblemCtx = null;
  // the stand-in game state for the title scene, part icons and tree thumbnails
  const demoRig = { state: 'title', t: 0, rig: { angle: 0, vel: 0, hp: 500, maxHp: 500, hurtT: 0 }, slots: [], decals: [], enemies: [], fx: [], ore: [], plan: null, tut: null, bossBar: null };

  // ---- UI ----------------------------------------------------------------------------------------------------
  let bannerTimer = null;
  function banner(text, kind = '') {
    // one message at a time: a tip on screen beats routine news, but warnings replace the tip
    const c = $('coach');
    if (!c.classList.contains('hidden')) { if (kind !== 'danger') return; hideCoach(); }
    const b = $('hud-banner');
    b.textContent = text;
    b.className = `banner ${kind}`;
    void b.offsetWidth;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.add('hidden'), 2600);
  }
  // Tree's Company: a wave starts with an index card that drops in and gets a red rubber stamp, landing on a beat
  let stampTimer = null;
  function waveStamp(text, sub, kind) {
    if (skipping) return;
    let el = $('wave-stamp');
    if (!el) { el = document.createElement('div'); el.id = 'wave-stamp'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    const LAND = 0.5; // seconds into the animation when the stamp hits the card (30% of 1.7 s, see sitin.css)
    let wait = 0;
    try { if (window.RigMusic && RigMusic.playing()) wait = Math.max(0, Math.min(0.9, RigMusic.toBeat(LAND) - LAND)); } catch (e) { /* no music clock */ }
    el.className = 'hidden';
    clearTimeout(stampTimer);
    stampTimer = setTimeout(() => {
      el.innerHTML = `<div class="ws-card"><div class="ws-ink ${kind}">${text}</div>${sub ? `<div class="ws-sub ${kind}">${sub}</div>` : ''}</div>`;
      el.className = '';
      void el.offsetWidth;
      el.className = 'go';
      stampTimer = setTimeout(() => {
        if (window.RigMusic && RigMusic.tick) RigMusic.tick('thud');
        if (G) G.zoomPunch = Math.max(G.zoomPunch || 0, 0.012);
        stampTimer = setTimeout(() => { el.className = 'hidden'; }, 1300);
      }, LAND * 1000 - 40);
    }, wait * 1000);
  }
  let toastTimer = null;
  function toast(html) {
    // mid-wave pop-ups cover the field: hold them for the next break between waves
    if (G && G.state === 'playing') { (G.heldToasts = G.heldToasts || []).push(html); return; }
    // the end screen already lists everything unlocked this run, so no pop-up on top of it
    if (G && (G.state === 'over' || G.state === 'won')) return;
    const t = $('toast');
    t.innerHTML = html;
    t.classList.remove('hidden');
    void t.offsetWidth;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.classList.add('hidden'); stackCoach(); }, 4200);
    stackCoach();
  }
  function unlock(kind, id) {
    if (G && G.practice) return; // practice runs unlock nothing
    const sv = loadSave();
    const list = kind === 'bp' ? sv.bp : kind === 'site' ? sv.sites : sv.rigs;
    if (list.includes(id)) return;
    list.push(id);
    writeSave(sv);
    const label = kind === 'bp' ? `New part: ${PARTS[id].name}` : kind === 'site' ? `New dig site: ${SITES[id].name}` : `New rig: ${RIGS[id].name}`;
    if (G && G.newUnlocks) G.newUnlocks.push(label);
    if (kind === 'site') { toast(`<img src="${oreIcon()}" alt=""><div><small>UNLOCKED</small><b>${SITES[id].name}</b><span>New dig site, pick it on the title screen</span></div>`); SFX('buy'); return; }
    const icon = kind === 'bp' ? partIcon(id, 1) : partIcon(RIGS[id].icon[0], RIGS[id].icon[1]);
    toast(`<img src="${icon}" alt=""><div><small>UNLOCKED</small><b>${kind === 'bp' ? PARTS[id].name : RIGS[id].name}</b><span>${kind === 'bp' ? 'New part, offered from now on' : 'New rig, pick it on the title screen'}</span></div>`);
    SFX('buy');
  }
  // after a loss: what hurt the most, and one tip for it (so every death teaches something)
  function damageReport() {
    const by = G.dmgBy || {};
    const groups = {};
    Object.entries(by).forEach(([k, v]) => { const g = k.startsWith('chew:') ? 'chew' : k; groups[g] = (groups[g] || 0) + v; });
    const total = Object.values(groups).reduce((a, b) => a + b, 0);
    if (!total) return '';
    const [top, val] = Object.entries(groups).sort((a, b) => b[1] - a[1])[0];
    const info = {
      chew: ['people hanging on', 'Tap the tree to shoo them.'],
      shot: ['things being thrown', 'A Protest Sign blocks throws from its side.'],
      mortar: ['Phil from Accounts', 'Long-reach things get him.'],
      beam: ['Surveyors', 'Long-reach things get them.'],
      barrage: ['the Harvester', 'Keep the groove going when bosses come.'],
      storm: ['the Press Pool', 'Tap the blue circles.'],
      phalanx: ['Legal', 'Hit him when the injunction swings away.'],
      colossus: ['The Permit', 'Have something evolved by wave 15.'],
      herald: ['the Consultant', 'Cover every side.'],
      ram: ['Woodchippers', 'Tap their gold targets.'],
      bomb: ['Ribbon-Cutting Guys', 'Tap them before they reach you.']
    }[top] || ['people', 'Tap the gold targets.'];
    return `<div class="dmg-report"><b>Hurt most by ${info[0]}</b> · ${info[1]}</div>`;
  }
  // the closest locked goals, as progress bars: a reason for one more run
  function renderGoals(sv) {
    let best = 0;
    let evos = 0;
    try { best = +localStorage.getItem('sitin_best') || 0; evos = JSON.parse(localStorage.getItem('sitin_evos') || '[]').length; } catch (e) { /* fresh */ }
    const g = [];
    const add = (label, cur, max) => { if (cur < max) g.push({ label, cur, max }); };
    if (!sv.bp.includes('saw')) add(`${PARTS.saw.name} · knock out 250 people`, sv.kills, 250);
    if (!sv.rigs.includes('navigator')) add('Navigator rig · 25 Perfects in one run', sv.bestReads, 25);
    if (!sv.rigs.includes('trapper')) add('Trapper rig · place 10 field defenses', sv.fieldPlaced, 10);
    if (!sv.rigs.includes('tinker')) add('Tinker rig · find 3 evolutions', evos, 3);
    if (!sv.rigs.includes('bastion')) add('Bastion rig · clear wave 6', best, 6);
    if (!sv.bp.includes('rocket')) add('Rocket Pod · clear wave 10', best, 10);
    if (!sv.rigs.includes('golden')) add('Golden Rig · win a run', best, WAVES);
    if (!sv.rigs.includes('contractor')) add('Contractor rig · complete 5 contracts', sv.contractsDone, 5);
    add('Evolutions found', evos, EVO_ORDER.length);
    const site = sv.site;
    const sm = sv.medals[site] || {};
    if (!sm.g) { const top = Math.max(0, ...Object.keys(sv.best).filter((k) => k.startsWith(`${site}:`)).map((k) => sv.best[k])); add(`🥇 ${SITES[site].name} · score ${GOLD_SCORE.toLocaleString()}`, top, GOLD_SCORE); }
    const top = g.sort((a, b) => b.cur / b.max - a.cur / a.max).slice(0, 2);
    if (!top.length) return '';
    return `<div class="kicker">SO CLOSE</div>${top.map((q) => `<div class="goal"><span>${q.label}</span><i><b style="width:${Math.round((q.cur / q.max) * 100)}%"></b></i><em>${q.cur} / ${q.max}</em></div>`).join('')}`;
  }
  // screens leave with a short exit (.leaving in sitin.css) instead of vanishing; taps pass through while they go
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function showScreen(id, on) {
    const el = $(id);
    if (on) { clearTimeout(el._outT); el.classList.remove('leaving', 'hidden'); return; }
    if (el.classList.contains('hidden') || el.classList.contains('leaving')) return;
    if (calm() || document.hidden) { el.classList.add('hidden'); return; }
    el.classList.add('leaving');
    el._outT = setTimeout(() => { el.classList.remove('leaving'); el.classList.add('hidden'); }, 230);
  }
  function showUI() {
    const st = G ? G.state : 'title';
    showScreen('title', st === 'title');
    if (st === 'title') renderTitleMeta();
    $('hud').classList.toggle('hidden', !(st === 'playing' || st === 'placing-done'));
    document.body.classList.toggle('in-play', st === 'playing' || st === 'placing-done');
    showScreen('reward', st === 'reward');
    showScreen('endscreen', st === 'over' || st === 'won');
    showScreen('pause', st === 'paused');
    $('btn-menu-mid').classList.toggle('hidden', st !== 'reward');
  }
  // tree-picker portraits: each chip shows that tree from above (cached per tree)
  // each rig's signature colour (matches its trim); a theme can set RIGS.<id>.tint instead
  const RIG_TINT = { prospector: '#62D68A', bastion: '#C9D3E0', overclocker: '#FF8A3C', tinker: '#5ED1C0', golden: '#FFD24A', navigator: '#7FB2FF', trapper: '#D9A35B', contractor: '#FFE14A', pulsar: '#5FE3FF', daredevil: '#FF5A3C', conductor: '#B9A2FF', storm: '#7C8CFF', alchemist: '#B5E05D' };
  const rigThumbs = {};
  function rigThumb(id) {
    const key = id;
    if (rigThumbs[key]) return rigThumbs[key];
    const def = RIGS[id];
    const slots = []; // just the hull: the trim is what tells rigs apart
    const keepG = G; const keepCtx = ctx;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    try {
      G = Object.assign({}, demoRig, { thumbTint: def.tint || RIG_TINT[id] || P.good, rigId: id, t: 1.3, slots, rig: { angle: -Math.PI / 2, vel: 0, hp: def.hp, maxHp: def.hp, hurtT: 0 }, drones: [] });
      ctx = c.getContext('2d');
      ctx.translate(64, 64); ctx.scale(0.78, 0.78); ctx.beginPath(); ctx.arc(0, 0, 81, 0, TAU); ctx.clip();
      drawRig();
      rigThumbs[key] = c.toDataURL();
    } catch (e) {
      rigThumbs[key] = partIcon(def.icon[0], def.icon[1]);
    } finally { G = keepG; ctx = keepCtx; }
    return rigThumbs[key];
  }
  function renderSites() {
    const sv = loadSave();
    const keepX = $('site-list').scrollLeft;
    $('site-list').innerHTML = SITE_ORDER.map((id) => {
      const st = SITES[id];
      const got = sv.sites.includes(id);
      const col = Object.assign({}, GFX_BASE, st.ink);
      return `<button class="site-chip${got ? '' : ' locked'}${sv.site === id ? ' on' : ''}" data-site="${id}" ${got ? '' : 'disabled'}><i style="background:linear-gradient(135deg, ${col.groundL}, ${col.ground} 55%, ${col.rockD})"></i><b>${got ? st.name : '???'}</b><span>${got ? MEDALS.map((q) => ((sv.medals[id] || {})[q.id] ? q.ico : '<i class="medal-off">●</i>')).join('') : st.how}</span></button>`;
    }).join('');
    const sm = sv.medals[sv.site] || {};
    const nextMedal = MEDALS.find((q) => !sm[q.id]);
    $('site-desc').innerHTML = `<b>${SITES[sv.site].name}:</b> ${SITES[sv.site].twist}${nextMedal ? ` <span class="medal-next">Next medal ${nextMedal.ico}: ${nextMedal.how}.</span>` : ' <span class="medal-next">All medals won here!</span>'}`;
    $('site-list').querySelectorAll('.site-chip:not(.locked)').forEach((el) => {
      el.onclick = () => { const s = loadSave(); s.site = el.dataset.site; writeSave(s); SFX('click'); renderSites(); };
    });
    keepRow($('site-list'), keepX);
    applySite(sv.site);
  }
  function renderHazards() {
    const sv = loadSave();
    // two difficulties: Normal to learn on, Challenge for the real test (open from the start)
    const top = HAZ.length - 1;
    $('hz-list').innerHTML = [[0, 'Normal'], [top, 'Challenge']].map(([k, nm]) => `<button class="hz-chip${k === top ? ' hard' : ''}${sv.hazard === k ? ' on' : ''}" data-hz="${k}">${nm}</button>`).join('');
    $('hz-desc').innerHTML = sv.hazard ? `<b>Challenge:</b> ${HAZ[top].desc} `
      : '<b>Normal:</b> the place to learn. Tap on the beat, spend your acorns well.';
    $('hz-list').querySelectorAll('.hz-chip').forEach((el) => {
      el.onclick = () => { const s2 = loadSave(); s2.hazard = +el.dataset.hz; writeSave(s2); SFX('click'); renderHazards(); };
    });
  }
  function identHtml(id) {
    const d = IDENT[id];
    if (!d) return '';
    return `<span class="rig-ident"><span><i>★ ${d.trait[0]}</i> ${d.trait[1]}</span>`
      + `<span class="ri-best"><i>BEST THINGS</i>${Object.entries(d.spec).map(([k, v]) => `<span class="ri-part"><img src="${partIcon(k, 1)}" alt=""><b>${PARTS[k].name}</b><em>${v.txt}</em></span>`).join('')}</span></span>`;
  }
  // phones show chip lists as one swipeable row: keep where it was, and on first show bring the chosen chip into view
  function keepRow(list, keepX) {
    const on = list.querySelector('.on');
    if (keepX) list.scrollLeft = keepX;
    else if (on && list.scrollWidth > list.clientWidth + 4) list.scrollLeft = Math.max(0, on.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - on.offsetWidth) / 2);
  }
  function renderRigPicker() {
    const sv = loadSave();
    const keepX = $('rig-list').scrollLeft;
    $('rig-list').innerHTML = RIG_ORDER.map((id) => {
      const r = RIGS[id];
      const got = sv.rigs.includes(id);
      return `<button class="rig-chip${got ? '' : ' locked'}${sv.choice === id ? ' on' : ''}" data-rig="${id}"><img class="rig-thumb" src="${rigThumb(id)}" alt=""><b>${got ? r.name : '🔒'}</b><span>${got ? `${r.hp} hull` : 'locked'}</span>${got && sv.hzWin[id] !== undefined ? `<i class="stars" title="${sv.hzWin[id] >= 5 ? 'Won on Challenge' : 'Won'}">${sv.hzWin[id] >= 5 ? '★★' : '★'}</i>` : ''}${got && masteryLevel(sv.mastery[id] || 0) > 1 ? `<em class="mastery">M${masteryLevel(sv.mastery[id] || 0)}</em>` : ''}</button>`;
    }).join('');
    const cur = RIGS[sv.choice];
    titleTree = sv.choice;
    $('rig-blurb').innerHTML = `<b>${cur.name}:</b> ${cur.blurb}${identHtml(sv.choice)}`;
    $('rig-list').querySelectorAll('.rig-chip:not(.locked)').forEach((el) => {
      el.onclick = () => { const s = loadSave(); s.choice = el.dataset.rig; writeSave(s); SFX('click'); renderRigPicker(); };
    });
    $('rig-list').querySelectorAll('.rig-chip.locked').forEach((el) => {
      el.onclick = () => { const r2 = RIGS[el.dataset.rig]; SFX('click'); $('rig-blurb').innerHTML = `<b>🔒 ${r2.name}:</b> ${r2.blurb}${identHtml(el.dataset.rig)} <span class="unlock-how">To unlock: ${r2.how}.</span>`; };
    });
    keepRow($('rig-list'), keepX);
  }
  const NEWS_VER = 'tc-2026-12-04-tap';
  function renderNews() {
    let seen = '';
    try { seen = localStorage.getItem('sitin_news') || ''; } catch (e) { /* show */ }
    const el = $('news');
    let fresh = true;
    try { fresh = !localStorage.getItem('sitin_save'); } catch (e) { /* no storage: skip the box */ }
    if (seen === NEWS_VER || fresh) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = `<div class="news-head"><b>WHAT'S NEW</b><button class="btn small" id="btn-news">Got it</button></div>
      <ul><li><b>More tapping, later on.</b> The deeper you get, the busier the beat.</li><li><b>The music stays on</b> and is louder.</li><li><b>Phones get a closer view.</b> It pulls back when someone needs seeing to.</li></ul>`;
    $('btn-news').onclick = () => { try { localStorage.setItem('sitin_news', NEWS_VER); } catch (e) { /* fine */ } SFX('click'); el.classList.add('hidden'); };
  }
  function renderRecords() {
    const sv = loadSave();
    const r = sv.rec;
    const mins = Math.round(r.time / 60);
    const bestOf = (site) => Math.max(0, ...Object.keys(sv.best).filter((k) => k.startsWith(`${site}:`)).map((k) => sv.best[k]));
    const cells = [['Runs', r.runs], ['Wins', r.wins], ['People sent home', sv.kills.toLocaleString()], ['Bosses sent home', r.bossKills],
      ['Best combo', `×${r.combo}`], ['Flawless waves', r.flawless], ['Acorn thieves caught', r.goblins], ['Dares done', sv.contractsDone],
      ['Endless best', sv.endlessBest ? `wave ${sv.endlessBest}` : '-'], ['Time in the tree', `${mins} min`], ['Protester level', pilotLevel(sv.xp).lvl]];
    // feats: a compact badge wall (earned first); tapping a badge shows its name and goal in one line
    const fOrd = FEATS.slice().sort((x, y) => sv.feats.includes(y.id) - sv.feats.includes(x.id));
    const nextF = FEATS.find((f) => !sv.feats.includes(f.id));
    const featCap = (f, got) => `<b>${f.ico} ${f.name}</b> · ${f.desc}${got ? ' <em>✓</em>' : ''}`;
    const featHtml = `<div class="kicker" style="margin-top:10px">FEATS · ${sv.feats.length} / ${FEATS.length}</div><div class="feat-wall">${fOrd.map((f) => `<button class="fw${sv.feats.includes(f.id) ? ' got' : ''}" data-feat="${f.id}" title="${f.name}: ${f.desc}" aria-label="${f.name}: ${f.desc}">${f.ico}</button>`).join('')}</div><p class="feat-cap" id="feat-cap">${nextF ? `Next: ${featCap(nextF, false)}` : 'Every feat earned!'}</p>`;
    $('records').innerHTML = `<div class="rec-grid">${cells.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('')}</div>
      <div class="kicker" style="margin-top:10px">BEST SCORES</div><div class="rec-sites">${SITE_ORDER.filter((id) => sv.sites.includes(id)).map((id) => `<div><span>${SITES[id].name}</span><b>${bestOf(id).toLocaleString()}</b><i>${MEDALS.map((q) => ((sv.medals[id] || {})[q.id] ? q.ico : '·')).join('')}</i></div>`).join('')}</div>${featHtml}`;
  }
  document.addEventListener('click', (ev) => {
    const gb = ev.target.closest && ev.target.closest('.gw[data-guide]');
    if (gb && $('guide-cap')) {
      const t = gb.dataset.guide;
      $('guide-cap').innerHTML = GUIDE[t] ? `<b>${GUIDE[t][0]}</b> · ${GUIDE[t][1]}` : '<b>???</b> · Not met yet.';
      document.querySelectorAll('.gw.on').forEach((q) => q.classList.remove('on')); gb.classList.add('on');
      SFX('click');
    }
  });
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest && ev.target.closest('.fw[data-feat]');
    if (!btn) return;
    const f = FEATS.find((q) => q.id === btn.dataset.feat); const cap = $('feat-cap');
    if (!f || !cap) return;
    const got = btn.classList.contains('got');
    cap.innerHTML = `<b>${f.ico} ${f.name}</b> · ${f.desc}${got ? ' <em>✓</em>' : ''}`;
    document.querySelectorAll('.fw.on').forEach((q) => q.classList.remove('on')); btn.classList.add('on');
    SFX('click');
  });
  // New players see only what they need; each section appears once it means something
  function revealTitle() {
    const sv = loadSave();
    const played = sv.rec.runs > 0 || sv.kills > 0;
    const show = (id, on) => { const el = $(id); if (el) el.classList.toggle('hidden', !on); };
    show('sec-rig', played || sv.rigs.length > 1);
    show('sec-site', sv.sites.length > 1);
    show('hz-wrap', true);
    show('sec-records', played);
    show('sec-shelves', played);
    $('title-best').classList.toggle('hidden', !played);
  }
  function renderGuide() {
    const sv = loadSave();
    const met = Object.keys(GUIDE).filter((t) => sv.seen.includes(t));
    const el = $('enemy-guide');
    if (!met.length) { el.innerHTML = ''; return; }
    // a portrait wall of every enemy (unmet ones are dark "?" tiles); tap one to read about it
    const all = Object.keys(GUIDE);
    const newest = sv.seen.slice().reverse().find((t) => GUIDE[t]) || met[0];
    el.innerHTML = `<div class="how-k">PEOPLE YOU'VE MET · ${met.length} / ${all.length}</div><div class="guide-wall">${all.map((t) => {
      if (!met.includes(t)) return '<button class="gw" data-guide="?" aria-label="Not met yet">?</button>';
      let src = '';
      try { src = drawnPortrait(t); } catch (e) { /* no icon */ }
      return `<button class="gw met${t === newest ? ' on' : ''}${/^boss_/.test(t) ? ' boss' : ''}" data-guide="${t}" aria-label="${GUIDE[t][0]}">${src ? `<img src="${src}" alt="">` : '<i>📦</i>'}</button>`;
    }).join('')}</div><p class="feat-cap" id="guide-cap"><b>${GUIDE[newest][0]}</b> · ${GUIDE[newest][1]}</p>`;
  }
  function renderTitleMeta() {
    revealTitle();
    renderGuide();
    renderNews();
    renderRecords();
    renderRigPicker();
    renderSites();
    renderHazards();
    const svp = loadSave();
    const partIds = Object.keys(PARTS);
    $('bp-count').textContent = `${partIds.filter((k) => !PARTS[k].bp || svp.bp.includes(k)).length} / ${partIds.length}`;
    $('bp-list').innerHTML = partIds.map((k) => {
      const got = !PARTS[k].bp || svp.bp.includes(k);
      return `<div class="evo${got ? '' : ' locked'}" title="${got ? PARTS[k].short : BLUEPRINTS[k]}"><img src="${partIcon(k, 1)}" alt=""><span>${got ? PARTS[k].name : BLUEPRINTS[k]}</span></div>`;
    }).join('');
    let found = [];
    let best = 0;
    try { found = JSON.parse(localStorage.getItem('sitin_evos') || '[]'); best = +localStorage.getItem('sitin_best') || 0; } catch (e) { /* fresh */ }
    $('evo-count').textContent = `${found.length} / ${EVO_ORDER.length}`;
    $('evo-list').innerHTML = EVO_ORDER.map((t) => {
      const got = found.includes(t);
      return `<div class="evo${got ? '' : ' locked'}" title="${got ? EVO[t].short : `Evolve the ${PARTS[t].name}`}"><img src="${partIcon(t, 3)}" alt=""><span>${got ? EVO[t].name : '???'}</span></div>`;
    }).join('');
    $('title-best').innerHTML = svp.endlessBest ? `<b>∞ Wave ${svp.endlessBest}</b>endless best` : best >= WAVES ? '<b>★ Victory</b>best run' : `<b>${best} / ${WAVES}</b>best run`;
    $('how').open = !best;
    document.querySelectorAll('[data-icon]').forEach((el) => {
      const k = el.dataset.icon;
      el.src = k === 'ore' ? oreIcon() : partIcon(k.split(':')[0], +k.split(':')[1]);
    });
    syncSoundBtn();
  }
  function soundOn() { try { return window.MM.Audio.isSfxEnabled(); } catch (e) { return true; } }
  function syncSoundBtn() { $('btn-sound').textContent = `Sound: ${soundOn() ? 'On' : 'Off'}`; }
  function syncHud() {
    if (!G || G.state !== 'playing') return;
    $('hud-wave').textContent = (G.endless ? `WAVE ${G.wave} · ENDLESS` : `WAVE ${G.wave} / ${WAVES}`) + (G.event && G.state === 'playing' ? ` ${WAVE_EVENTS[G.event].ico}` : '');
    $('hud-score').innerHTML = G.score.toLocaleString() + (G.paceDelta !== undefined ? ` <small class="${G.paceDelta >= 0 ? 'ahead' : 'behind'}">${G.paceDelta >= 0 ? '▲' : '▼'}${Math.abs(G.paceDelta).toLocaleString()}</small>` : '');
    const pk = G.perks.join(',') + (G.contract || '') + (G.mix ? G.mix.n : '') + (G.twist ? G.twist.name : '');
    if (pk !== G.hudPerks) {
      G.hudPerks = pk;
      $('hud-perks').innerHTML = (G.twist ? '<span data-k="draw" class="chip" title="This run\'s twist, hot part and missing part">RUN</span>' : '') + (G.mix ? `<span data-k="mix" title="${G.mix.name}: ${G.mix.txt}">${G.mix.ico}</span>` : '') + G.perks.map((k) => `<span data-k="${k}" title="${PERKS[k].name}: ${PERKS[k].desc}">${PERKS[k].ico}</span>`).join('');
    }
    $('hud-speed').textContent = `Enemy speed ${Math.round(spdMul(G.wave) * G.hz.spd * G.mods.spd * 100)}%${G.hz.level ? ` · ${HAZ[G.hz.level].name}` : ''}${G.contract ? ` · 📜 ${CONTRACTS[G.contract].name}` : ''}`;
    const hp = G.rig.hp / G.rig.maxHp;
    $('hud-hull-fill').style.width = `${clamp(hp, 0, 1) * 100}%`;
    $('hud-hull-txt').textContent = `${Math.ceil(G.rig.hp)} / ${G.rig.maxHp}`;
    $('hud-hull').className = `hud-hull${hp < 0.3 ? ' low' : hp < 0.6 ? ' mid' : ''}`;
    $('hud-wave-fill').style.width = `${clamp(G.waveT / G.waveLen, 0, 1) * 100}%`;
    syncWaveTicks();
  }
  // Wave bar pack ticks: one notch per incoming pack at its spawn time; it lights up once that pack has arrived (boss = red).
  function syncWaveTicks() {
    const box = $('hud-ticks');
    if (!box || !G.plan) return;
    const ps = G.plan.pushes;
    const key = `${G.wave}:${ps.length}:${G.waveLen}`;
    if (box.dataset.k !== key) {
      box.dataset.k = key;
      box.innerHTML = ps.map((p) => `<i class="${p.boss ? 'boss' : ''}" style="left:${clamp(p.t / G.waveLen, 0, 1) * 100}%"></i>`).join('');
    }
    const kids = box.children;
    for (let i = 0; i < kids.length && i < ps.length; i++) {
      const on = ps[i].spawned > 0 || ps[i].done;
      if (kids[i].classList.contains('on') !== on) kids[i].classList.toggle('on', on);
    }
  }


  // ---- Keyboard rhythm mode (computers). The mouse still works for everything in this mode.
  let rhythmKeys = false;
  let inputChosen = false; // true once the player has picked Keys or Tap in settings
  try {
    const v = localStorage.getItem('sitin_input');
    inputChosen = !!v;
    // a guess: computers with a mouse/trackpad and no touch screen get keys. Touch-screen laptops (Surface) can look
    // like that too, so the first real finger tap switches to tap mode (see pointerdown) unless the player chose keys.
    rhythmKeys = v ? v === 'keys' : !!(window.matchMedia && matchMedia('(pointer: fine)').matches && !('ontouchstart' in window) && !(navigator.maxTouchPoints > 0));
  } catch (e) { /* tap */ }
  // live targets a key can hit: [{ o, kind, x, y }] (positions in world space, for the keycap)
  function keyTargets() {
    const out = [];
    if (!G || G.state !== 'playing') return out;
    (G.weak || []).forEach((w) => { const q = weakPos(w); out.push({ o: w, kind: 'weak', x: q.x, y: q.y, r: 24 }); });
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.spawnT < 0.4) return;
      if (e.shell) out.push({ o: e, kind: 'shell', x: e.x, y: e.y, r: e.d.r });
    });
    return out;
  }
  // Keyboard mode = three things (user, PC build #8): SPACE hits the gold targets (whichever is closest to its perfect
  // moment), the NUMBER keys play tap sequences, and the MOUSE clicks everything else (hard hats, pickups).
  const RHYTHM_KEYS = [' '];
  let keysTaught = false;
  // how long (seconds) until a target's perfect moment: 0 = now. null = pressing now would only waste it.
  function keyWait(t, now) {
    const o = t.o;
    switch (t.kind) {
      case 'seq': return null; // number keys
      case 'weak': return Math.abs(SK.weakPerfect() * o.life - o.t);
      case 'shell': return null; // mouse
      default: return null;
    }
  }
  function keyPick() {
    const live = keyTargets();
    const now = RT();
    let best = null; let bw = Infinity;
    live.forEach((t) => { const w = keyWait(t, now); if (w !== null && w < bw) { bw = w; best = t; } });
    return best;
  }
  function keyHit(t, ev) {
    stampTap(ev);
    const o = t.o;
    if (t.kind === 'seq') hitSeq(o);
    else if (t.kind === 'weak') hitWeak(o);
    else if (t.kind === 'shell') crackShell(o, true);
  }
  function rhythmKeyDown(ev, k) {
    if (!rhythmKeys || !G || G.state !== 'playing' || ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    if (/^[1-9]$/.test(k)) { // tap sequence: press the glowing note's number on its beat
      const sq = G.seq; const n = sq && sq.notes[sq.i];
      if (!ev.repeat && n && +k === sq.i + 1 && RT() >= n.at - n.lead) { stampTap(ev); hitSeq(n); }
      return !!n;
    }
    if (!RHYTHM_KEYS.includes(k)) return false;
    if (ev.repeat) return true; // a held key is a hold, not a stream of taps
    const t = keyPick();
    if (t) keyHit(t, ev);
    return true;
  }
  // one small tag over the target the next press will hit (world space, drawn after the rhythm layer)
  function drawKeyCaps() {
    if (!rhythmKeys || !G || G.state !== 'playing') return;
    let t = keyPick();
    if (!t) return;
    if (!keysTaught) { keysTaught = true; teachOnce('sitin_keys2_taught', '<b>Space</b> on the beat · <b>1 2 3 4</b> for numbers · <b>click</b> the rest.'); }
    const k = Math.max(1.1, wtx() * 1.6);
    const label = 'SPACE';
    const bob = beatPulse();
    ctx.save();
    ctx.font = `800 ${Math.round(12 * k)}px 'Big Shoulders Stencil Display', sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width + 14 * k; const h = 18 * k;
    const x = t.x; const y = t.y - (t.r || 20) - 22 * k - bob * 2 * k;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = t.kind === 'held' ? P.gold : '#FFF6E0'; roundRect(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.lineWidth = 2 * k; ctx.strokeStyle = '#1E1A17'; ctx.stroke();
    ctx.fillStyle = '#1E1A17'; ctx.fillText(label, x, y + 0.5 * k);
    ctx.restore();
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  // ---- Input -------------------------------------------------------------------------------------------------
  let drag = null;
  let audioUnlocked = false;
  function unlockAudio() { if (!audioUnlocked) { audioUnlocked = true; try { window.MM.Audio.unlock(); } catch (e) { /* optional */ } } }
  function slotUnderScreen(sx, sy) {
    let best = -1;
    let bd = 36;
    G.slots.forEach((s, i) => {
      const w = slotWorld(i);
      const p = toScreen(w.x, w.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  // Taps on the field. Most browsers send pointer events; some Windows touchscreens (the user's Surface) only deliver
  // touch or mouse events to the page, so all three feed the same handler, and a tap is only handled once.
  let lastTapAt = -1e9, lastTapKind = '';
  const tapLog = /[?&]touchlog=1/.test(location.search) ? [] : null; // ?touchlog=1: show what the screen receives
  function logTap(kind, ev, used) {
    if (!tapLog) return;
    tapLog.unshift(`${kind}${ev.pointerType ? ':' + ev.pointerType : ''} ${used ? 'USED' : 'skip'} ${Math.round(ev.clientX)},${Math.round(ev.clientY)}`);
    tapLog.length = Math.min(tapLog.length, 8);
    let el = document.getElementById('touchlog');
    if (!el) { el = document.createElement('pre'); el.id = 'touchlog'; el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;margin:0;padding:6px 8px;background:rgba(255,255,255,0.9);border:1px solid #23264D;font:11px monospace;color:#23264D;pointer-events:none'; document.body.appendChild(el); }
    el.textContent = tapLog.join(String.fromCharCode(10));
  }
  function fieldTap(kind, ev) {
    const now = performance.now();
    const used = !(kind !== lastTapKind && now - lastTapAt < 80); // the same finger arriving again as another kind of event
    logTap(kind, ev, used);
    if (!used) return;
    lastTapAt = now; lastTapKind = kind;
    try { onFieldTap(ev); } catch (err) { if (tapLog) { tapLog.unshift('ERROR ' + String(err).slice(0, 60)); logTap('err', ev, false); } throw err; }
  }
  cv.addEventListener('pointerdown', (ev) => fieldTap('pointer', ev));
  cv.addEventListener('touchstart', (ev) => {
    const t = ev.changedTouches && ev.changedTouches[0];
    if (!t) return;
    if (ev.cancelable) ev.preventDefault(); // no copy as a mouse event afterwards
    fieldTap('touch', { clientX: t.clientX, clientY: t.clientY, pointerType: 'touch', pointerId: t.identifier, button: 0, timeStamp: ev.timeStamp, preventDefault: () => {} });
  }, { passive: false });
  cv.addEventListener('mousedown', (ev) => fieldTap('mouse', ev));
  function onFieldTap(ev) {
    stampTap(ev);
    unlockAudio();
    if (ev.pointerType === 'touch' && rhythmKeys && !inputChosen) { rhythmKeys = false; try { syncInputBtn(); } catch (e) { /* menu not built yet */ } }
    if (!G) return;
    let pev = ev; // 3D: rhythm targets are drawn on top of the raised canopy, so they're looked for on the page first
    if (dioLive()) { pev = dioEv(ev, true); ev = dioEv(ev); }
    if (G.state === 'reward') { // inspect a part on the rig
      const i = slotUnderScreen(ev.clientX, ev.clientY);
      const p = i >= 0 && G.slots[i].part;
      if (p) {
        const evo = p.lvl >= 3;
        const name = evo ? EVO[p.type].name : PARTS[p.type].name;
        const desc = evo ? EVO[p.type].short : PARTS[p.type].short;
        const lk = linksAt(i).map(({ ln }) => `${ln.name} (${ln.txt})`);
        coach(`<b>${name}</b>, ${evo ? 'evolved' : `level ${p.lvl}`}<br>${desc}${lk.length ? `<br>${lk.join('. ')}` : ''}`, 5);
        SFX('click');
      }
      return;
    }
    if (G.state !== 'playing') return;
    const sqn = seqAtScreen(pev.clientX, pev.clientY) || seqAtScreen(ev.clientX, ev.clientY);
    if (sqn) { hitSeq(sqn); return; }
    const pick = dropAtScreen(pev.clientX, pev.clientY) || dropAtScreen(ev.clientX, ev.clientY);
    if (pick) { grabDrop(pick); return; }
    const wk = weakAtScreen(pev.clientX, pev.clientY) || weakAtScreen(ev.clientX, ev.clientY);
    if (wk) { hitWeak(wk); return; }
    const shb = shellAtScreen(ev.clientX, ev.clientY);
    if (shb) { crackShell(shb, true); return; }
    const cl = clingerAtScreen(ev.clientX, ev.clientY);
    if (cl) { flickClinger(cl); return; }
    const c = viewCenter();
    const onTree = Math.hypot(ev.clientX - c.x, ev.clientY - c.y) < (HULL_R + (G.tb ? 30 : 8)) * VS();
    if (onTree && treeTap()) return;
    if (onTree) repulse();
  }
  const pointerEnd = (ev) => { stampTap(ev); };
  window.addEventListener('pointerup', pointerEnd);
  window.addEventListener('pointercancel', pointerEnd);
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    keys[k] = true;
    if (rhythmKeyDown(ev, k)) { ev.preventDefault(); return; }
    if ((k === 'p' || k === 'escape') && G) togglePause();
    if ((k === 'e' || (k === ' ' && !rhythmKeys)) && G && G.state === 'playing') ev.preventDefault(); // (was Overdrive)
    if (k === 'r' && G && G.state === 'playing') repulse();
    if (k === 'enter' && G && (G.state === 'over' || G.state === 'won') && !$('endscreen').classList.contains('hidden')) { ev.preventDefault(); $('btn-again').click(); }
  });
  window.addEventListener('keyup', (ev) => { const k = ev.key.toLowerCase(); keys[k] = false; });
  window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); if (G && G.state === 'playing') togglePause(); });
  function pauseInfo() {
    const links = [];
    PAIRS.forEach(([i, j]) => { const a = G.slots[i].part; const b = G.slots[j].part; const ln = a && b && linkOf(a.type, b.type); if (ln && !links.includes(ln.name)) links.push(ln.name); });
    const rows = [
      ['Score', G.score.toLocaleString()],
      ['Wave', G.endless ? `${G.wave} (endless)` : `${G.wave} / ${WAVES}`],
      ['Difficulty', HAZ[G.hz.level].name],
      ...(G.twist ? [['Twist', G.twist.name], ['Hot', PARTS[G.hot].name], ['Missing', PARTS[G.banned].name]] : []),
      ['Mods', G.modsHave.map((k) => `${MODS[k].ico} ${MODS[k].name}`).join(', ')],
      ['Perks', G.perks.map((k) => `${PERKS[k].ico} ${PERKS[k].name}`).join(', ')],
      ['Links', links.join(', ')]
    ].filter(([, v]) => v);
    if (G.contract) rows.push(['Contract', `${CONTRACTS[G.contract].name}: ${CONTRACTS[G.contract].risk}`]);
    const guide = document.querySelector('#how .features');
    if (guide && !$('pause-how').children.length) $('pause-how').appendChild(guide.cloneNode(true));
    $('pause-info').innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  }
  // after a pause, push live rhythm targets later by whole beats, so they still land on the beat
  function shiftRhythm(d) {
    G.lastRT = null;
    if (!(d > 0)) return;
    const bar = beatLenS() * 4; // whole bars, so sequences still start on beat 1 and holds still fill on beat 1 or 3
    moveRhythm(Math.ceil(d / bar) * bar);
  }
  // move every live rhythm time by `sh` seconds (pause catch-up, or the music clock switching when phone audio wakes)
  function moveRhythm(sh) {
    if (!G) return;
    G.lastRT = null;
    if (G.seq) G.seq.notes.forEach((n) => { n.at += sh; });
    if (G.weak) G.weak.forEach((w) => { if (w.at != null) { w.at += sh; w.t0 += sh; } });
    if (G.pauseRT) G.pauseRT += sh;
  }
  try { window.RigMusic.onClockShift = moveRhythm; } catch (e) { /* no music */ }
  function togglePause() {
    // the menu opens mid-wave and between waves (card pick / placing); Resume goes back to the same screen
    if (G.state === 'playing' || G.state === 'reward') { G.prePause = G.state; G.state = 'paused'; G.pauseRT = RT(); hideCoach(); pauseInfo(); showUI(); } else if (G.state === 'paused') { G.state = G.prePause || 'playing'; G.prePause = null; if (G.state === 'playing') shiftRhythm(RT() - (G.pauseRT || RT())); showUI(); }
  }

  // ---- Buttons -----------------------------------------------------------------------------------------------
  // Share: a short spoiler-free summary
  function shareText() {
    const won = G.state === 'won';
    const head = `Mitch's Miners · ${G.site.name}${G.hz.level ? ` · ${HAZ[G.hz.level].name}` : ''}`;
    const n = Math.max(WAVES, G.wave);
    let row = '';
    for (let w = 1; w <= n; w++) {
      const boss = w % 3 === 0;
      const cleared = won ? w <= WAVES : w < G.wave;
      row += cleared ? (boss ? '👑' : '🟩') : (w === G.wave && !won ? '💥' : '⬛');
      if (w === WAVES && n > WAVES) row += ' ∞ ';
    }
    const extra = [`Combo ×${G.bestCombo || 0}`, `Perfects ${G.reads || 0}`];
    
    return `${head}\n${G.score.toLocaleString()} pts · ${won ? 'Victory!' : G.endless ? `Endless wave ${G.wave}` : `Wave ${G.wave}`}\n${row}\n${extra.join(' · ')}\nhttps://brothertonmitch-ots.github.io/mitch-miners/`;
  }
  // a 1200x630 result card: score, mode, wave strip and a snapshot of the rig from the game canvas
  function shareCard() {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 630;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 1200, 630);
    bg.addColorStop(0, '#3A2A22'); bg.addColorStop(1, '#1E1A17');
    g.fillStyle = bg; g.fillRect(0, 0, 1200, 630);
    g.strokeStyle = 'rgba(234,242,255,0.06)'; g.lineWidth = 1;
    for (let x = 0; x < 1200; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 630); g.stroke(); }
    for (let y = 0; y < 630; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(1200, y); g.stroke(); }
    // rig snapshot from the live canvas (centre crop)
    const vc = viewCenter();
    const crop = Math.min(W, H, 420 * S);
    try {
      g.save(); g.beginPath(); g.arc(900, 315, 260, 0, TAU); g.clip();
      g.drawImage(cv, (vc.x - crop / 2) * dpr, (vc.y - crop / 2) * dpr, crop * dpr, crop * dpr, 640, 55, 520, 520);
      g.restore();
      g.strokeStyle = '#FFD66B'; g.lineWidth = 6; g.beginPath(); g.arc(900, 315, 260, 0, TAU); g.stroke();
    } catch (e) { /* no snapshot */ }
    const F = "'Big Shoulders Stencil Display', sans-serif";
    g.fillStyle = '#EAF2FF'; g.font = `700 34px ${F}`; g.fillText("MITCH'S MINERS", 60, 90);
    g.fillStyle = '#FFD66B'; g.font = `800 96px ${F}`; g.fillText('SALVAGE RIG', 56, 180);
    const won = G.state === 'won';
    const mode = `${G.site.name.toUpperCase()}${G.hz.level ? ` · ${HAZ[G.hz.level].name.toUpperCase()}` : ''}`;
    g.fillStyle = '#A8ECFF'; g.font = `700 30px ${F}`; g.fillText(mode, 60, 240);
    g.fillStyle = '#FFFFFF'; g.font = `800 120px ${F}`; g.fillText(G.score.toLocaleString(), 56, 370);
    g.fillStyle = won ? '#8FE3A8' : '#FF8A7A'; g.font = `700 40px ${F}`;
    g.fillText(won ? 'VICTORY!' : G.endless ? `ENDLESS · WAVE ${G.wave}` : `RIG DOWN · WAVE ${G.wave}`, 60, 430);
    // wave strip
    const n = Math.max(WAVES, G.wave);
    const sz = Math.min(44, 520 / n);
    for (let w = 1; w <= n; w++) {
      const boss = w % 3 === 0;
      const cleared = won ? w <= WAVES : w < G.wave;
      g.fillStyle = cleared ? (boss ? '#FFD66B' : '#8FE3A8') : (w === G.wave && !won ? '#FF6A5A' : 'rgba(255,255,255,0.15)');
      g.fillRect(60 + (w - 1) * (sz + 6), 470, sz, sz);
    }
    g.fillStyle = '#C9D6E8'; g.font = `600 28px ${F}`;
    g.fillText(`COMBO ×${G.bestCombo || 0}  ·  PERFECTS ${G.reads || 0}  ·  KILLS ${G.kills}`, 60, 580);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }
  $('btn-share').onclick = async () => {
    if (!G) return;
    const text = shareText();
    SFX('click');
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
        try {
          const blob = await shareCard();
          const file = blob && new File([blob], 'salvage-rig.png', { type: 'image/png' });
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ text, files: [file] }); return; }
        } catch (e) { if (e && e.name === 'AbortError') return; }
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      $('btn-share').textContent = 'Copied ✓';
      setTimeout(() => { $('btn-share').textContent = 'Share'; }, 1800);
    } catch (e) { /* cancelled or blocked */ }
  };
  // ---- Beat sync check: tap along to a click track; the median lateness becomes the player's own offset
  let syncTaps = null;
  const SYNC_N = 12;
  function syncLabel() { const ms = Math.round(syncOffset * 1000); $('btn-sync').textContent = `Beat sync: ${ms ? `${ms > 0 ? '+' : ''}${ms} ms` : 'auto'}`; }
  function syncDots() { $('sync-dots').innerHTML = Array.from({ length: SYNC_N }, (_, i) => `<i class="${syncTaps && i < syncTaps.length ? 'on' : ''}"></i>`).join(''); }
  function openSync() {
    unlockAudio();
    syncTaps = [];
    $('sync').classList.remove('hidden');
    $('sync-out').textContent = MM.Audio.isMusicEnabled() ? 'Tap the circle on every click.' : 'Turn the music on to hear the clicks.';
    syncDots();
    try { window.RigMusic.start('calib'); } catch (e) { /* no audio */ }
    const pad = $('sync-pad');
    const loop = () => { if ($('sync').classList.contains('hidden')) return; pad.style.setProperty('--b', beatPulse().toFixed(3)); requestAnimationFrame(loop); };
    loop();
  }
  function closeSync() {
    $('sync').classList.add('hidden');
    syncTaps = null;
    try { window.RigMusic.stop('menu'); } catch (e) { /* fine */ }
    SFX('click');
  }
  $('sync-pad').addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    if (!syncTaps) return;
    const RM = window.RigMusic;
    const bl = RM.beatLen();
    // when the player heard it, ignoring any old offset: audio clock minus the device delay, minus input lag
    const t = RM.now() - RM.latency() - Math.max(0, Math.min(0.2, (performance.now() - ev.timeStamp) / 1000));
    let d = RM.phaseAt(t) * bl;
    if (d > bl / 2) d -= bl; // + = tapped after the click
    syncTaps.push(d);
    const pad = $('sync-pad'); pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
    syncDots();
    if (syncTaps.length < SYNC_N) return;
    const use = syncTaps.slice(2).sort((a, b) => a - b); // the first two taps are warm-up
    const med = use[Math.floor(use.length / 2)];
    if (use[use.length - 2] - use[1] > 0.17) { $('sync-out').textContent = 'A bit uneven. Try again!'; syncTaps = []; syncDots(); return; }
    syncOffset = clamp(med, -0.25, 0.4);
    const ms = Math.round(syncOffset * 1000);
    try { localStorage.setItem('sitin_sync', String(ms)); } catch (e) { /* fine */ }
    $('sync-out').innerHTML = `<b>Synced${ms ? ` (${ms > 0 ? '+' : ''}${ms} ms)` : ''}.</b> Tap again to redo.`;
    syncTaps = [];
    syncLabel();
    SFX('buy');
  });
  $('btn-sync').onclick = () => { SFX('click'); openSync(); };
  const syncInputBtn = () => { $('btn-input').textContent = `Rhythm: ${rhythmKeys ? 'Keys' : 'Tap'}`; };
  syncInputBtn();
  $('btn-input').onclick = () => { rhythmKeys = !rhythmKeys; inputChosen = true; try { localStorage.setItem('sitin_input', rhythmKeys ? 'keys' : 'tap'); } catch (e) { /* fine */ } SFX('click'); syncInputBtn(); };
  $('btn-sync-done').onclick = closeSync;
  $('btn-sync-reset').onclick = () => { syncOffset = 0; try { localStorage.removeItem('sitin_sync'); } catch (e) { /* fine */ } syncLabel(); $('sync-out').textContent = 'Back to auto.'; SFX('click'); };
  syncLabel();
  const syncFxBtn = () => { $('btn-fx').textContent = `Effects: ${calmFx ? 'Calm' : 'Full'}`; };
  syncFxBtn();
  $('btn-fx').onclick = () => { calmFx = !calmFx; try { localStorage.setItem('sitin_fx', calmFx ? 'calm' : 'full'); } catch (e) { /* fine */ } SFX('click'); syncFxBtn(); };
  $('btn-sound').onclick = () => {
    try {
      const A = window.MM.Audio;
      const on = !A.isSfxEnabled();
      if (A.isSfxEnabled() !== on) A.toggleSfx();
      if (A.isMusicEnabled() !== on) A.toggleMusic();
      if (on) { unlockAudio(); SFX('click'); }
    } catch (e) { /* no audio */ }
    syncSoundBtn();
  };
  // ---- Tree's Company: PRACTICE (start at a later wave). The waves before it are played in fast-forward by a stand-in
  // who plays like a fair human (lets 1 in 5 targets go, taps the rest near the beat, takes the stall every break, shops
  // evolutions > level-ups > new things), so the tree arrives built up about right. Then you take over with full bark.
  // Nothing from a practice run is saved (writeSave and the best wave skip it).
  const startWaveOf = () => { try { return clamp(+localStorage.getItem('sitin_startwave') || 1, 1, WAVES); } catch (e) { return 1; } };
  function renderStartWave() {
    const w = startWaveOf();
    $('sw-n').textContent = `Wave ${w}`;
    $('sw-desc').innerHTML = w > 1 ? `<b>Practice:</b> the tree plays waves 1–${w - 1} by itself and shops as it goes. Nothing is saved.` : 'From the start, as normal.';
    $('btn-start').textContent = w > 1 ? `▶ Start at wave ${w}` : '▶ Start run';
  }
  function setStartWave(d) { try { localStorage.setItem('sitin_startwave', String(clamp(startWaveOf() + d, 1, WAVES))); } catch (e) { /* fine */ } SFX('click'); renderStartWave(); }
  $('sw-down').onclick = () => setStartWave(-1);
  $('sw-up').onclick = () => setStartWave(1);
  renderStartWave();
  const gaussR = () => { let u = 0; for (let k = 0; k < 6; k++) u += Math.random(); return (u - 3) / 0.7071; };
  function practiceRun(to, done) {
    newGame({ noTut: true });
    G.tut = null; G.practice = to;
    const g0 = G;
    const M = window.RigMusic; const keepNow = M && M.now; const keepTo = M && M.toBeat;
    let simT = 1000;
    if (M) { M.now = () => simT; M.toBeat = (lead, every) => { const bl = M.beatLen() * (every || 1); const n = simT + (lead || 0); return Math.ceil(n / bl) * bl - simT; }; }
    skipping = true;
    const card = $('skip-card');
    card.classList.remove('hidden');
    $('skip-title').textContent = `Skipping to wave ${to}`;
    $('skip-sub').textContent = `The tree is doing waves 1–${to - 1} without you.`;
    startWave();
    const aim = (o, at) => { if (o._bt === undefined) o._bt = Math.random() < 0.8 ? at + gaussR() * 0.12 : null; return o._bt !== null && simT >= o._bt; };
    const step = () => { // one 30th of a second of the stand-in playing
      if (G.plan) { // faces each pack as it comes, and otherwise whoever is closest, like a player would
        const up = G.plan.pushes.find((p) => !p.done && p.t - G.waveT < 1.8);
        if (up) { G.rig.target = up.dir.ang + Math.PI / 2; G.manualT = G.t; }
        else { const e = G.enemies.filter((q) => q.hp > 0).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]; if (e) G.rig.target = Math.atan2(e.y, e.x) + Math.PI / 2; }
      }
      if (G.drops && G.drops.length && Math.random() < 0.04) grabDrop(G.drops[0]); // and picks up acorns now and then
      G.weak.slice().forEach((w) => { if (w.at != null && aim(w, w.at)) hitWeak(w); });
      if (G.tb && Math.random() < 0.03) { tapRT = null; G.tb.at = RT(); treeTap(); }
      if (G.seq) { const n = G.seq.notes[G.seq.i]; if (n && aim(n, n.at)) hitSeq(n); }
      if (G.rig.hp < G.rig.maxHp * 0.3) G.rig.hp = G.rig.maxHp * 0.3; // the stand-in never loses your run
      update(1 / 30); simT += 1 / 30;
    };
    const shop = () => {
      const rank = (k) => { if (isMod(k)) return Math.random() < 0.35 ? 1 : 0; const lv = G.slots.map((q) => q.part).filter((q) => q && q.type === k && q.lvl < 3).reduce((m, q) => Math.max(m, q.lvl), 0); return lv === 2 ? 4 : lv === 1 ? 3 : PARTS[k] && PARTS[k].field ? 1.5 : 2; };
      for (let guard = 0; guard < 10; guard++) {
        const o = G.stall.items.map((it, i) => ({ it, i, r: rank(it.k) })).filter((q) => !q.it.sold && q.r > 0 && stallRoom(q.it.k) && stallPrice(q.it.k, q.it) <= G.acorns).sort((a, b) => b.r - a.r)[0];
        if (!o || !buyStall(o.i)) break;
      }
    };
    const finish = () => {
      skipping = false;
      if (M) { M.now = keepNow; M.toBeat = keepTo; }
      document.querySelectorAll('.fly-thing').forEach((el) => el.remove());
      card.classList.add('hidden');
      if (G !== g0) return;
      hideCoach(); flushToasts();
      G.weak = []; G.tb = null; G.seq = null; G.lastRT = null; G.drops = []; G.fever = 0;
      G.flops = []; G.fx = []; G.rings = []; G.texts = []; G.decals = []; G.beams = []; G.zaps = []; G.eshots = []; // a clean page for wave `to`
      G.rig.hp = G.rig.maxHp;
      G.slots.forEach((q) => { if (q.part) { q.part.anim = 1; q.part.flyNew = false; } });
      G.field.forEach((f) => { f.anim = 1; f.flyNew = false; });
      nextWave();
      if (done) done();
    };
    const chunk = () => {
      if (G !== g0) { skipping = false; if (M) { M.now = keepNow; M.toBeat = keepTo; } card.classList.add('hidden'); return; }
      const t0 = performance.now();
      while (performance.now() - t0 < 40) { // ~40 ms at a time, so the page stays alive and the card can count up
        if (G.state === 'playing' || G.state === 'placing-done') { step(); continue; }
        if (G.state === 'reward') {
          G.rig.hp = G.rig.maxHp;
          const perks = [...document.querySelectorAll('#reward-cards .reward-card.perk')];
          if (perks.length) { perks[Math.floor(Math.random() * perks.length)].click(); continue; }
          if (G.fork) { forkPick('stall'); continue; }
          if (G.event2) { eventPick(Math.floor(Math.random() * G.event2.a.length)); continue; }
          if (G.workshop) { workshopDone(); continue; }
          if (G.stall) {
            shop();
            if (restockPrice() === 0 && !G.stall.restocks) { stallRestock(); shop(); }
            if (G.wave >= to - 1) { finish(); return; }
            stallDone();
            continue;
          }
          update(1 / 30); simT += 1 / 30; continue;
        }
        finish(); return; // anything else (shouldn't happen): hand over as it is
      }
      $('skip-fill').style.width = `${Math.round(clamp((G.wave - 1 + Math.min(1, G.waveT / Math.max(1, G.waveLen || 30))) / (to - 1), 0, 1) * 100)}%`;
      setTimeout(chunk, 0);
    };
    setTimeout(chunk, 30);
  }
  $('btn-start').onclick = () => { unlockAudio(); SFX('click'); const w = startWaveOf(); if (w > 1) { practiceRun(w); return; } newGame(); startWave(); };
  $('btn-again').onclick = () => { SFX('click'); newGame(); startWave(); };
  $('btn-endless').onclick = () => { SFX('click'); if (G && G.state === 'won') keepDigging(); };
  // "Next wave →" at the stall, "To the stall →" in the workshop
  $('btn-pass').onclick = () => {
    if (G && G.workshop) { SFX('click'); workshopDone(); return; }
    if (G && G.stall) { SFX('click'); stallDone(); }
  };
  // the first run: "Skip" in the prompt, and "Replay tutorial" in How to play
  $('coach').addEventListener('click', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('.tut-skip')) skipTutorial(); });
  $('btn-tut').onclick = () => { unlockAudio(); SFX('click'); tutReplay = true; newGame(); startWave(); };
  $('btn-pause').onclick = () => { SFX('click'); togglePause(); };
  $('btn-menu-mid').onclick = () => { SFX('click'); togglePause(); };
  $('btn-resume').onclick = () => { SFX('click'); togglePause(); };
  // iPhones can lose a page's sound mid-game; this starts the audio fresh (inside the tap, so iOS allows it) and the song carries on
  $('btn-fixsound').onclick = () => { try { window.MM.Audio.rebuild('button'); } catch (e) { /* no audio */ } setTimeout(() => SFX('click'), 60); const b = $('btn-fixsound'); b.textContent = '🔊 Sound restarted'; setTimeout(() => { b.textContent = '🔊 Sound stuck? Restart it'; }, 2000); };
  $('hud-perks').addEventListener('pointerdown', (ev) => {
    const k = ev.target && ev.target.dataset && ev.target.dataset.k;
    if (k === 'draw' && G && G.twist) { ev.stopPropagation(); coach(runDrawHtml(), 7); return; }
    if (k === 'mix' && G && G.mix) {
      ev.stopPropagation();
      const nx = MIX.find((m) => m.n > G.mix.n);
      coach(`<b>${G.mix.name}</b>: ${rigTypes().size} different kinds of part, ${G.mix.txt}.${nx ? ` Get to ${nx.n} for more.` : ''}`, 4);
      return;
    }
    if (!k || !PERKS[k]) return;
    ev.stopPropagation();
    coach(`<b>${PERKS[k].ico} ${PERKS[k].name}</b>: ${PERKS[k].desc}`, 4);
  });
  $('btn-restart').onclick = () => { SFX('click'); hideCoach(); newGame(); startWave(); };
  $('btn-quit').onclick = () => { SFX('click'); music('menu'); G = null; hideCoach(); showUI(); };
  $('btn-menu').onclick = () => { SFX('click'); G = null; hideCoach(); showUI(); };
  $('btn-reroll').onclick = () => { if (G && G.stall) { stallRestock(); return; } if (!G || G.state !== 'reward' || G.rerolls <= 0) return; G.rerolls--; SFX('click'); openReward(); };

  // ---- Loop -------------------------------------------------------------------------------------------------
  let last = performance.now();
  const MIN_FRAME = 1000 / 61; // cap at ~60 fps: 120 Hz phones were drawing twice as often for no gain (and running hot)
  // 3D page watchdog: over the first few hundred frames of play, if most frames take longer than 1/40 s, this phone
  // can't keep up with the 3D page, so the game quietly goes flat for the rest of this visit.
  const dioWatch = { n: 0, slow: 0, done: false };
  function watchDio(ms) {
    if (dioWatch.done || !window.SITIN_3D || !dioLive() || G.state !== 'playing' || document.visibilityState !== 'visible' || ms > 250) return;
    dioWatch.n++; if (ms > 1000 / 40) dioWatch.slow++;
    if (dioWatch.n < 240) return;
    const slow = dioWatch.slow / dioWatch.n >= 0.5;
    if (slow && !dioLite) { // first try a lighter 3D page, quietly, and watch again
      dioLite = true; dioWatch.n = dioWatch.slow = 0; return;
    }
    dioWatch.done = true;
    if (!slow) return;
    window.SITIN_3D = false; // this session only (Low Power Mode caps iPhones at 30 fps, so try 3D again next time)
    try { $('btn-3d').textContent = '3D page: Off'; } catch (e) { /* fine */ }
    coach('This phone was working hard on the <b>3D page</b>, so it\'s flat for now. It will try 3D again next time.', 6);
  }
  function frame(now) {
    if (now - last < MIN_FRAME - 1.5) { requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    if (G) watchDio(now - last);
    last = now;
    if (G && !skipping && G.state !== 'paused' && G.state !== 'over' && G.state !== 'won') {
      update(dt);
    }
    render();
    requestAnimationFrame(frame);
  }
  showUI();
  requestAnimationFrame(frame);

  // test hook for automated checks (harmless in play)
  window.RIG = { get G() { return G; }, setCamZ: (z) => { camZ = z; camT = performance.now(); }, botTreeTap: () => { tapRT = null; if (!G || !G.tb) return false; G.tb.at = RT(); return treeTap(); }, WAVE_EVENTS, hitEnemy, stallBuy: buyStall, stallDone, forkPick, eventPick, workshopSell, workshopDone, stallPrice, stallRoom, stallRestock, restockPrice, LOOKS, forceEvent: (k) => { G.forceEv = k; }, MODS, startSeq, hitSeq, startFever, setChallenge: (o) => Object.assign(CHALLENGE, o), hitWeak, SK, WAVES, nb, PAIRS, stageOf, grabDrop, toScreen, spawnDrop, DROPS, fieldPlace, fieldTarget, SITES, applySite, HAZ, hazardMods, EVO, RIGS, loadSave, writeSave, newGame, startWave, update, render, placeAt, openReward, placeAction, skipTutorial, PARTS, shareText, shareCard, repulse, linkOf, LINKS, ENEMIES, spawnEnemy, planWave, renderGoals, openPerks, PERKS, THEME };
})();
