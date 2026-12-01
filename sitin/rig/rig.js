// ============================================================================
// SALVAGE RIG — Mitch's Miners prototype (v2, simplified)
// The rig in the centre shoots by itself. Each part covers a cone around it.
// The rig turns and aims by itself; the player taps (weak spots, parries, vents, pickups, shots, clingers).
// After each wave: pick 1 of 2 parts, tap a slot to place it. A part placed
// on a matching part upgrades it. That's the whole game.
// Reuses the main game's art kit (Blueprint / Ink styles) and arcade sounds.
// ============================================================================
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const RW = window.STICK ? '#23264D' : '#FFFFFF'; // Sit-In: rhythm rings and labels in ink, so they show on paper
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const $ = (id) => document.getElementById(id);
  // effects sit under the music (the music carries the rhythm), and the same sound can't stack up faster than ~12/s
  try { window.MM.Audio.setSfxMix(0.5); } catch (e) { /* older audio.js */ }
  const sfxLast = {};
  const SFX_GAP = 0.085;
  const SFX = (name, ...args) => {
    const t = performance.now() / 1000;
    if (sfxLast[name] && t - sfxLast[name] < SFX_GAP) return;
    sfxLast[name] = t;
    try { if (themeSound(name)) return; window.MM.Audio.SFX[name](...args); } catch (e) { /* audio optional */ }
  };
  // combat/boss waves play a random track from rig/music.js (beat-synced); menus use the classic menu tune
  const music = (mode) => {
    try {
      if (window.RigMusic && (mode === 'combat' || mode === 'boss')) window.RigMusic.start(mode);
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
  const halfBarAt = (lead) => { try { return window.RigMusic.now() + window.RigMusic.toBeat(lead - LAT(), 2); } catch (e) { return beatAt(lead); } }; // next beat 1 or 3
  const barAt = (lead) => { try { return window.RigMusic.now() + window.RigMusic.toBeat(lead - LAT(), 4); } catch (e) { return beatAt(lead); } }; // next bar start
  // how far (seconds) a rhythm-clock time is from the nearest beat
  // signed: + = after the nearest beat (late), − = before it (early)
  const beatSigned = (t) => { try { const p = window.RigMusic.phaseAt(t); return (p < 0.5 ? p : p - 1) * beatLenS(); } catch (e) { return 0; } };
  const heardPhase = () => window.RigMusic.phaseAt(window.RigMusic.now() - LAT());
  const gridPulse = () => { try { if (!window.RigMusic.playing()) return 0; return Math.pow(1 - heardPhase(), 4); } catch (e) { return 0; } };
  const beatPulse = () => { try { return window.RigMusic.playing() ? Math.pow(1 - heardPhase(), 3) : 0; } catch (e) { return 0; } };

  // ---- Theme ------------------------------------------------------------------
  const INK_STYLE = window.MM_ART_STYLE === 'ink';
  const P = INK_STYLE ? {
    bg: '#B89A6E', line: '#1E1A17', soft: 'rgba(30,26,23,0.35)', faint: 'rgba(30,26,23,0.12)', cone: 'rgba(30,26,23,',
    hull: '#9A9D96', hullD: '#6C6F6A', danger: '#C9433A', gold: '#E0AE35', good: '#6FA84F', cool: '#3E8A80',
    label: '#FFF2DC', outline: '#1E1A17', shadow: 'rgba(30,26,23,0.35)', shot: '#FFE07A', lw: 3.2
  } : {
    bg: '#1F4E8C', line: '#EAF2FF', soft: 'rgba(234,242,255,0.35)', faint: 'rgba(234,242,255,0.10)', cone: 'rgba(234,242,255,',
    hull: '#1A4680', hullD: '#123665', danger: '#FF8A7A', gold: '#FFE28A', good: '#8FE3A8', cool: '#A8ECFF',
    label: '#EAF2FF', outline: '#0B2547', shadow: 'rgba(6,22,46,0.55)', shot: '#FFE28A', lw: 2.2
  };

  // the active theme (rig/theme.js) and what it plugs in; applied by applyTheme() once every table below exists
  const THEME = window.RIG_THEME || {};
  const DRAW = { enemy: {}, part: {} }; // custom draw functions from the theme
  const THEME_IMG = {}; // sprite key -> theme image (or animated strip)
  const THEME_SFX = {};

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
    cannon: { name: 'Cannon', sprite: 'tool:gear_turret', unlock: 0, arc: 1.05, range: 380, cd: 0.5, dmg: 13,
      short: 'Shoots the closest enemy in its cone. Good all-rounder.' },
    shield: { name: 'Shield', sprite: 'icon:shield', unlock: 0, arc: Math.PI / 4, range: 150, cd: 2.6, dmg: 10,
      short: 'Blocks enemy shots from its direction and pushes off anything clinging there.' },
    repair: { name: 'Repair Bay', sprite: 'tool:repair_sentinel', unlock: 1, arc: 0, range: 0, cd: 2.5, dmg: 0,
      short: 'Slowly repairs your rig, even during waves.' },
    mortar: { name: 'Mortar', sprite: 'tool:meteor_mortar', unlock: 1, arc: 1.25, range: 560, min: 150, cd: 2.3, dmg: 26, aoe: 72,
      short: 'Lobs explosive shells at far-away groups. Big splash, slow.' },
    zapper: { name: 'Zapper', sprite: 'tool:tesla_pylon', unlock: 2, arc: 1.5, range: 230, cd: 0.95, dmg: 11, chain: 3,
      short: 'Zaps up to 3 nearby enemies at once. Short range, very wide.' },
    laser: { name: 'Laser', sprite: 'tool:laser_post', unlock: 3, arc: 0.6, range: 600, cd: 2.8, dmg: 48,
      short: 'Fires a beam through a whole line of enemies. Slow but huge.' },
    // blueprint parts: unlocked by playing (see BLUEPRINTS)
    flak: { name: 'Flak Cannon', sprite: 'tool:gear_turret', unlock: 1, bp: true, arc: 0.9, range: 280, cd: 1.1, dmg: 7, pellets: 6,
      short: 'Blasts a spray of pellets. Brutal up close.' },
    magnet: { name: 'Ore Magnet', sprite: 'tool:gear_turret', unlock: 1, bp: true, arc: 0, range: 0, cd: 1, dmg: 0,
      short: 'Doesn’t shoot. Kills drop extra ore, so Overdrive fills faster.' },
    frost: { name: 'Frost Vent', sprite: 'tool:gear_turret', unlock: 2, bp: true, arc: 0.8, range: 210, cd: 0.3, dmg: 3,
      short: 'Sprays frost that slows everything in its cone.' },
    drone: { name: 'Drone Bay', sprite: 'tool:gear_turret', unlock: 2, bp: true, arc: 0, range: 0, cd: 0.5, dmg: 12,
      short: 'Launches a drone that circles the rig and shoots in any direction.' },
    saw: { name: 'Saw Arm', sprite: 'tool:gear_turret', unlock: 1, bp: true, arc: Math.PI / 4 + 0.15, range: 130, cd: 0.25, dmg: 7,
      short: 'A spinning blade that shreds anything close. Great against clingers.' },
    quake: { name: 'Shockwave Emitter', sprite: 'tool:gear_turret', unlock: 2, bp: true, arc: 0, range: 0, cd: 2.6, dmg: 22,
      short: 'Slams the ground: hurts and shoves back everything near the rig, in every direction.' },
    booster: { name: 'Booster Coil', sprite: 'tool:gear_turret', unlock: 2, bp: true, arc: 0, range: 0, cd: 1, dmg: 0,
      short: 'Doesn’t shoot. The two parts next to it fire 30% faster.' },
    // field defenses: placed anywhere in the dig site instead of on the rig
    sentry: { name: 'Sentry Post', sprite: 'tool:gear_turret', unlock: 0, field: true, arc: TAU, range: 240, cd: 0.55, dmg: 12,
      short: 'Place it anywhere in the field. Shoots enemies near it in every direction.' },
    mine: { name: 'Proximity Mine', sprite: 'tool:gear_turret', unlock: 1, field: true, arc: 0, range: 0, cd: 3.5, dmg: 60, aoe: 75,
      short: 'Place it in an enemy lane. Explodes when enemies get close, then re-arms.' },
    barricade: { name: 'Barricade', sprite: 'tool:gear_turret', unlock: 1, bp: true, field: true, arc: 0, range: 0, cd: 1, dmg: 0, hp: 400,
      short: 'A wall in the field. Enemies in that lane must chew through it. Rebuilt every wave.' },
    rocket: { name: 'Rocket Pod', sprite: 'tool:gear_turret', unlock: 3, bp: true, arc: 1.2, range: 520, cd: 1.6, dmg: 20, aoe: 45,
      short: 'Fires homing rockets that chase enemies and explode.' },
    grav: { name: 'Gravity Well', sprite: 'tool:gear_turret', unlock: 2, bp: true, arc: 0.7, range: 330, cd: 1.0, dmg: 8,
      short: 'Pulls enemies in its cone into a tight cluster and crushes them. Great with splash weapons.' },
    flame: { name: 'Flamethrower', sprite: 'tool:gear_turret', unlock: 2, bp: true, arc: 0.5, range: 290, cd: 0.15, dmg: 6,
      short: 'Sprays fire that sets enemies burning for a few seconds. Melts crowds up close.' },
    // 2026-11-29 batch: six more parts for run variety (no blueprint needed)
    boomer: { name: 'Boomerang', sprite: 'tool:gear_turret', unlock: 1, arc: 1.0, range: 300, cd: 1.4, dmg: 15,
      short: 'Throws a blade that flies out and comes back, cutting everything on the way both times.' },
    reso: { name: 'Resonator', sprite: 'tool:gear_turret', unlock: 1, arc: 0, range: 0, cd: 1, dmg: 30,
      short: 'Doesn’t aim. Every PERFECT tap sends a shockwave out from it.' },
    ricochet: { name: 'Ricochet Gun', sprite: 'tool:gear_turret', unlock: 2, arc: 1.0, range: 330, cd: 0.85, dmg: 11, bounces: 3,
      short: 'Its shot bounces between 3 more enemies, hitting harder with every bounce.' },
    acid: { name: 'Acid Sprayer', sprite: 'tool:gear_turret', unlock: 2, arc: 0.6, range: 240, cd: 0.6, dmg: 4,
      short: 'Sprays acid. Soaked enemies take 25% more damage from everything for 4 seconds.' },
    metro: { name: 'Metronome', sprite: 'tool:gear_turret', unlock: 3, arc: 0, range: 0, cd: 1, dmg: 0,
      short: 'Doesn’t shoot. On every beat of the music, the parts next to it reload faster.' },
    rail: { name: 'Railgun', sprite: 'tool:gear_turret', unlock: 4, arc: 0.9, range: 700, cd: 3.2, dmg: 70,
      short: 'Shoots the toughest enemy in its cone, piercing everything in the line. Double damage to bosses and elites.' },
    pylon: { name: 'Tesla Pylon', sprite: 'tool:gear_turret', unlock: 1, bp: true, field: true, arc: TAU, range: 200, cd: 0.9, dmg: 14, chain: 3,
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
  const BLUEPRINTS = { flak: 'Clear wave 2', magnet: 'Use Overdrive once', frost: 'Beat the first boss', drone: 'Evolve any part',
    saw: 'Destroy 250 enemies (all runs)', quake: 'Clear a wave without hull damage', booster: 'Fill 8 slots in one run', rocket: 'Clear wave 10', barricade: 'Place 3 field defenses in one run', grav: 'Catch a Loot Goblin', flame: 'Reach a ×25 combo', pylon: 'Place 5 field defenses in one run' };
  const RIGS = {
    prospector: { name: 'Prospector', icon: ['cannon', 1], hp: 500, start: ['cannon'], blurb: 'The all-rounder. Mix lots of different parts.' },
    bastion: { name: 'Bastion', icon: ['shield', 2], hp: 650, heal: 0.4, start: ['cannon', null, 'shield'], how: 'Clear wave 6', blurb: 'The fortress. Shields that hit back, and a thick hull that patches up more between waves.' },
    overclocker: { name: 'Overclocker', icon: ['magnet', 1], hp: 400, odMul: 0.7, start: ['cannon'], how: 'Fire a Meltdown', blurb: 'Lives on Overdrive. Thin hull, fast charge.' },
    tinker: { name: 'Tinker', icon: ['zapper', 1], hp: 540, cards: 4, start: ['zapper'], how: 'Find 3 evolutions', blurb: 'The gadgeteer. More choice, faster upgrades, drones and gravity.' },
    conductor: { name: 'Conductor', icon: ['metro', 2], hp: 480, start: ['cannon', null, 'metro'], how: 'Start Fever 3 times in one run', blurb: 'The band leader. Lives for PERFECTs and Fever.' },
    alchemist: { name: 'Alchemist', icon: ['acid', 2], hp: 470, start: ['cannon', null, 'acid'], how: 'Evolve Acid, Flame or Frost', blurb: 'The chemist. Soak, burn and freeze them, then watch them melt.' },
    storm: { name: 'Stormcaller', icon: ['zapper', 2], hp: 460, start: ['cannon', null, 'zapper'], how: 'Evolve a Zapper', blurb: 'The weather maker. Kills call down lightning.' },
    golden: { name: 'Golden Rig', icon: ['cannon', 3], hp: 430, start: [['cannon', 3]], how: 'Win a run', blurb: 'The show-off. Starts with a Gatling Rig already evolved.' },
    navigator: { name: 'Navigator', icon: ['cannon', 2], hp: 480, readMul: 2, start: [['cannon', 2]], how: 'Get 25 Perfects in one run', blurb: 'The sniper. Hits harder up front, and every PERFECT tap pays extra ore.' },
    trapper: { name: 'Trapper', icon: ['mine', 1], hp: 540, fieldCap: 2, fieldDmg: 1.3, start: ['cannon'], field: [['sentry', -Math.PI / 2, 240], ['mine', Math.PI / 2, 250]], how: 'Place 10 field defenses (all runs)', blurb: 'The field engineer. Turrets, mines and pylons out in the dig site.' }
  };
  RIGS.contractor = { name: 'Contractor', icon: ['mortar', 1], hp: 520, contracts: 2, start: ['cannon'], how: 'Complete 5 contracts (all runs)', blurb: 'The risk taker. Contracts every wave and big explosions.' };
  RIGS.pulsar = { name: 'Pulsar', icon: ['quake', 2], hp: 500, pulseCd: 0.55, start: ['quake'], how: 'Hit 6 enemies with one Repulse', blurb: 'The bruiser. Repulse is its main weapon.' };
  // Tree's Company: four more trees, each with its own trick (all available from the start)
  RIGS.sequoia = { name: 'Sequoia', icon: ['rail', 1], hp: 900, turn: 0.55, start: ['cannon', null, 'rail'], blurb: 'Enormous bark. Turns very slowly.' };
  RIGS.apple = { name: 'Apple Tree', icon: ['cannon', 1], hp: 480, start: ['cannon'], blurb: 'Every PERFECT drops an apple on the nearest person.' };
  RIGS.cactus = { name: 'Cactus', icon: ['saw', 1], hp: 520, spikes: true, start: ['saw', null, 'cannon'], blurb: 'Technically not a tree. Anyone clinging takes triple damage.' };
  RIGS.xmas = { name: 'Christmas Tree', icon: ['shield', 1], hp: 400, randomStart: 3, start: [], blurb: 'Already decorated: starts with three random things. Thin bark.' };
  RIGS.daredevil = { name: 'Daredevil', icon: ['saw', 2], hp: 360, comboWin: 2.3, comboCap: 100, start: ['saw', null, 'cannon'], how: 'Reach a ×50 combo', blurb: 'Glass cannon. Close-range parts and huge combos.' };
  // ---- Rig identities: every rig has a signature trait, specialty parts (offered more often, with a twist only
  // that rig gets) and two rig-only boss perks (see PERKS, `rig:`), so each one pushes toward its own kind of build
  const IDENT = {
    prospector: { plan: 'Mix lots of different parts for Mix bonuses.', trait: ['Prospector’s Eye', 'Mix bonuses need one fewer part type.'],
      spec: { cannon: { txt: 'shots pierce one extra enemy', pierce: 1 }, magnet: { txt: 'its ore bonus is doubled', magnet2: 1 } } },
    bastion: { plan: 'Build a wall of Shields and Repair Bays and outlast everything.', trait: ['Mirror Plating', 'Shields bounce shots back. +40 hull each.'],
      spec: { shield: { txt: 'bounces shots back from level 1, +40 hull', reflect: 1 }, repair: { txt: 'repairs 40% faster', rate: 0.4 } } },
    overclocker: { plan: 'Hoard ore and fire Overdrive often.', trait: ['Redline', 'Overdrive needs 30% less ore. Charged = fire faster.'],
      spec: { booster: { txt: 'neighbours also hit 15% harder', boostDmg: 0.15 }, zapper: { txt: 'fires 25% faster', rate: 0.25 } } },
    tinker: { plan: 'Let Drones and Gravity Wells do the work.', trait: ['Tinkerer', '4 cards to pick from. Every 4th part arrives a level up.'],
      spec: { drone: { txt: 'launches one extra drone', drones: 1 }, grav: { txt: 'pulls 40% harder over a wider area', pull: 1.4 } } },
    navigator: { plan: 'Hit PERFECTs; put Lasers and Rockets up front.', trait: ['Spotlight', 'Front slots hit 25% harder. PERFECT gives +2 ore.'],
      spec: { laser: { txt: 'charges and fires 30% faster', rate: 0.3, charge: 0.6 }, rocket: { txt: 'fires one extra rocket', rockets: 1 } } },
    trapper: { plan: 'Build out into the field with Sentries, Mines and Pylons.', trait: ['Fieldcraft', 'Starts with a Sentry and Mine. Stronger field defenses.'],
      spec: { sentry: { txt: 'reaches 25% further', range: 0.25 }, mine: { txt: 'blasts set enemies on fire', burn: 1 }, pylon: { txt: 'arcs reach 30% further', range: 0.3 } } },
    contractor: { plan: 'Take every contract; Mortars and Flak for big booms.', trait: ['Reputation', 'A contract every wave, paying double. Each one done: +6% damage.'],
      spec: { mortar: { txt: 'blasts are 30% bigger', blast: 0.3 }, flak: { txt: 'fires 3 extra pellets', pellets: 3 } } },
    pulsar: { plan: 'Let them close in, then Repulse. Shockwave and Frost hold them.', trait: ['Nova', 'Repulse recharges 2× faster and hits harder.'],
      spec: { quake: { txt: 'reaches 20% further', qr: 0.2 }, frost: { txt: 'slows 15% more', slow: 0.15 } } },
    daredevil: { plan: 'Fight up close and keep the combo alive.', trait: ['Adrenaline', 'Combo makes parts fire faster (up to +40%).'],
      spec: { saw: { txt: 'hurls saw discs from level 2', disc: 1 }, flame: { txt: 'burns last 50% longer', burnT: 0.5 } } },
    conductor: { plan: 'Hit every beat, stack rhythm parts and live in Fever.', trait: ['Showtime', 'Fever needs 3 fewer PERFECTs and lasts 3s longer.'],
      spec: { reso: { txt: 'hits 40% harder', dmg: 0.4 }, ricochet: { txt: 'fires 25% faster', rate: 0.25 } } },
    alchemist: { plan: 'Mix Acid, Flame and Frost: each one makes the others hurt more.', trait: ['Catalyst', 'Burning, soaked or slowed enemies take 25% more damage.'],
      spec: { acid: { txt: 'sprays 30% faster', rate: 0.3 }, flame: { txt: 'hits 25% harder', dmg: 0.25 }, frost: { txt: 'reaches 25% further', range: 0.25 } } },
    storm: { plan: 'Kill fast and often: every 10th kill brings a lightning strike. Zappers and Pylons.', trait: ['Thunderhead', 'Every 10th kill calls lightning on the toughest enemy.'],
      spec: { zapper: { txt: 'fires 25% faster', rate: 0.25 }, pylon: { txt: 'arcs reach 30% further', range: 0.3 }, ricochet: { txt: 'hits 20% harder', dmg: 0.2 } } },
    sequoia: { plan: 'Soak everything up and line up long shots. Turn early.', trait: ['Old Growth', 'Huge bark, but turns at half speed.'],
      spec: { rail: { txt: 'hits 25% harder', dmg: 0.25 }, mortar: { txt: 'blasts are 25% bigger', blast: 0.25 } } },
    apple: { plan: 'Hit PERFECTs: each one drops an apple on someone.', trait: ['Windfall', 'Every PERFECT drops an apple on the nearest person.'],
      spec: { cannon: { txt: 'fires 20% faster', rate: 0.2 }, flak: { txt: 'fires 3 extra acorns', pellets: 3 } } },
    cactus: { plan: 'Let them cling, then let the spines and brambles work.', trait: ['Spines', 'Anyone clinging takes triple damage.'],
      spec: { saw: { txt: 'hurls thorns from level 2', disc: 1 }, quake: { txt: 'reaches 20% further', qr: 0.2 } } },
    xmas: { plan: 'Make the most of whatever you unwrapped.', trait: ['Pre-Decorated', 'Starts with three random things on its branches.'],
      spec: { booster: { txt: 'neighbours also hit 15% harder', boostDmg: 0.15 }, magnet: { txt: 'its acorn bonus is doubled', magnet2: 1 } } },
    golden: { plan: 'Evolve parts fast: every evolution heals.', trait: ['Gold Standard', 'Every evolution repairs 25% hull.'],
      spec: { cannon: { txt: 'hits 20% harder', dmg: 0.2 }, laser: { txt: 'hits 20% harder', dmg: 0.2 } } }
  };
  const specOf = (type) => (G && G.rigId && IDENT[G.rigId] && IDENT[G.rigId].spec[type]) || null;
  const specVal = (type, k) => { const sp = specOf(type); return (sp && sp[k]) || 0; };
  const isRig = (id) => !!(G && G.rigId === id);
  // explosions: Contractor's Demolition perk and Mortar specialty make them bigger
  const blastMul = (type) => (hasPerk('demo') ? 1.35 : 1) * (1 + specVal(type, 'blast'));
  if (window.STICK) { RIGS.overclocker.how = 'Clear wave 8'; IDENT.overclocker.plan = 'Stack fast throwers and keep the bark up.'; IDENT.overclocker.trait = ['Growth Spurt', 'Everything on it throws 15% faster.']; }
  const RIG_ORDER = ['prospector', 'sequoia', 'apple', 'cactus', 'xmas', 'bastion', 'overclocker', 'tinker', 'navigator', 'trapper', 'contractor', 'pulsar', 'daredevil', 'conductor', 'alchemist', 'storm', 'golden'];
  const DAILY_RIGS = ['prospector', 'bastion', 'overclocker', 'tinker', 'navigator', 'trapper', 'contractor', 'pulsar', 'daredevil', 'golden']; // Daily/Weekly keep their original pool so a day's seed never changes
  // ---- Dig sites: each has its own look, its own wave scripts to learn and a small twist
  const SITES = {
    quarry: { name: 'Copper Quarry', seed: 0, bosses: ['boss_excavator', 'boss_pyroclast'], twist: 'The classic dig. No surprises.',
      ink: {}, bp: {} },
    frost: { name: 'Frost Shelf', seed: 1000, native: 'cryo_beetle', spd: 0.9, bosses: ['boss_dreadnought', 'boss_pyroclast'], extraPack: 1, how: 'Clear wave 6', twist: 'Slower enemies, but an extra pack each wave.',
      ink: { ground: '#C8D3D6', ground2: '#AEBFC6', groundL: '#E6EEF0', rock: '#8FA6B2', rockD: '#647D8A', rockL: '#D2E3EA', crystal: '#8FD8F0', crystalD: '#4F9DBA' },
      bp: { ground: '#1D6478', ground2: '#165266', groundL: '#2A7A90', rock: '#1F6A80', rockD: '#134C5E', rockL: '#3A8EA6', crystal: '#C8F4FF' }, snow: true },
    magma: { name: 'Magma Vents', seed: 2000, native: 'magma_slime', vents: true, bosses: ['boss_excavator', 'boss_quantum'], how: 'Win a run', twist: 'Lava vents burn enemies on them.',
      ink: { ground: '#5A443C', ground2: '#45332D', groundL: '#6E5850', rock: '#3E3432', rockD: '#26201F', rockL: '#66575A', crystal: '#FF8A3A', crystalD: '#C24E1E' },
      bp: { ground: '#3B2A5C', ground2: '#2E2148', groundL: '#4A3870', rock: '#40306A', rockD: '#281C46', rockL: '#5A4890', crystal: '#FFB070' }, lava: true },
    crystal: { name: 'Crystal Caverns', seed: 3000, native: 'void_weaver', oreMul: 1.5, bosses: ['boss_dreadnought', 'boss_quantum'], how: 'Win twice', twist: 'Enemies drop 50% more ore.',
      ink: { ground: '#6E5E86', ground2: '#594A70', groundL: '#8676A0', rock: '#5A4C6E', rockD: '#3E3250', rockL: '#8A7AA6', crystal: '#E58BE5', crystalD: '#9A3FA0' },
      bp: { ground: '#33307A', ground2: '#28255F', groundL: '#433F94', rock: '#363385', rockD: '#24215C', rockL: '#504CAA', crystal: '#F7A8FF' }, gems: true }
  };
  SITES.shaft = { name: 'Deep Shaft', seed: 4000, dark: true, native: 'vortex_wisp', bosses: ['boss_excavator', 'boss_quantum'], how: 'Win on Crystal Caverns',
    twist: 'Pitch dark. Only your lights show the way.',
    ink: { ground: '#4A4038', ground2: '#3A322C', groundL: '#5A4E44', rock: '#3A3430', rockD: '#211D1A', rockL: '#5E5550', crystal: '#7FE0C8', crystalD: '#3A9C84' },
    bp: { ground: '#14284A', ground2: '#0F1F3A', groundL: '#1C3459', rock: '#18305A', rockD: '#0C1830', rockL: '#2A4878', crystal: '#9FF5E0' } };
  SITES.gold = { name: 'Gold Rush', seed: 5000, native: 'shellback', oreMul: 2, hp: 1.25, goldDust: true, bosses: ['boss_brood', 'boss_storm'], how: 'Reach wave 10',
    twist: 'Double ore, but tougher enemies.',
    ink: { ground: '#D9B872', ground2: '#C4A15C', groundL: '#E8CD8E', rock: '#A88A55', rockD: '#7A6238', rockL: '#CDB080', crystal: '#F2C230', crystalD: '#B98614' },
    bp: { ground: '#6A4513', ground2: '#56380F', groundL: '#80561C', rock: '#74501E', rockD: '#47300E', rockL: '#9C7434', crystal: '#FFD66B' } };
  const SITE_ORDER = ['quarry', 'frost', 'magma', 'crystal', 'shaft', 'gold'];
  const DAILY_SITES = ['quarry', 'frost', 'magma', 'crystal', 'shaft']; // Daily/Weekly keep their original pool so a day's seed never changes
  // ---- Hazard levels: each one stacks on top of the ones before it. Win a level to unlock the next.
  const HAZ = [
    { name: 'Normal', desc: 'The standard dig.' },
    // levels 1-4 only stack up to Challenge now (Daily uses 1, Weekly 3); players pick Normal or Challenge
    // Tree's Company: retuned 2026-11-30 for no permanent upgrades (bot wins Challenge ~1 in 3, was 0 in 12)
    { name: 'Hard', desc: 'Tougher enemies.', hp: 1.15 },
    { name: 'Hard', desc: 'Faster enemies, later warnings.', spd: 1.04, warn: 0.2 },
    { name: 'Hard', desc: 'Elites. Enemies hit harder.', elite: 0.08, dmg: 1.12, hp: 1.05 },
    { name: 'Very hard', desc: 'Extra packs, less repair.', heal: -0.06, spd: 1.03, hp: 1.04, packs: 1 },
    { name: 'Challenge', desc: 'Tougher, faster, harder-hitting people, elites, an extra group each wave, less repair and bigger bosses.', boss: 1.2, dmg: 1.06 }
  ];
  function hazardMods(level) {
    // Normal is a little gentle (enemies at 85% health); Hazard 1 brings them back up
    const m = { hp: 0.85, spd: 1, warn: 0, elite: 0, heal: 0, boss: 1, dmg: 1, packs: 0, level };
    for (let k = 1; k <= level; k++) {
      const h = HAZ[k];
      if (h.hp) m.hp *= h.hp;
      if (h.spd) m.spd *= h.spd;
      if (h.warn) m.warn += h.warn;
      if (h.elite) m.elite = Math.max(m.elite, h.elite);
      if (h.heal) m.heal += h.heal;
      if (h.boss) m.boss *= h.boss;
      if (h.dmg) m.dmg *= h.dmg;
      if (h.packs) m.packs += h.packs;
    }
    return m;
  }
  // Chill mode: gentler enemies, longer warnings, more repair, and the rig turns itself. Half score, less scrap.
  const CHILL = { hp: 0.85 * 0.65, spd: 0.85, warn: -0.6, elite: 0, heal: 0.25, boss: 0.7, level: 0, chill: true };
  // run-wide modifiers (Daily Dig twists now, boss perks later all multiply these)
  const baseMods = () => ({ dmg: 1, rate: 1, ore: 1, hull: 1, range: 1, spd: 1, hp: 1, elite: 0, cards: 0, freeReroll: 0, packs: 0 });
  // Daily Dig: one seeded run per day (same rig, site, twist and cards for everyone)
  const DAILY_MODS = [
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
    { name: 'Hair Trigger Day', desc: 'Parts fire 35% faster, but the hull is 25% thinner.', fx: { rate: 1.35, hull: 0.75 } }
  ];
  // Run draw: every normal run rolls a twist, a hot part and an out-of-stock part, so no two runs play the same
  // (wave directions stay fixed on purpose: learning them is part of the game)
  const RUN_TWISTS = DAILY_MODS.filter((m) => !/Day$/.test(m.name)).concat([
    { name: 'Big Spender', desc: 'An extra card every pick, but 20% less ore.', fx: { cards: 1, ore: 0.8 } },
    { name: 'Bounty Season', desc: 'More elites, and all ore drops are 25% bigger.', fx: { elite: 0.12, ore: 1.25 } },
    { name: 'Brawler', desc: 'Parts hit 25% harder but reach 15% less far.', fx: { dmg: 1.25, range: 0.85 } },
    { name: 'Steady Rig', desc: 'Parts reach 15% further and fire 10% faster, enemies have 15% more health.', fx: { range: 1.15, rate: 1.1, hp: 1.15 } },
    { name: 'Thin Ranks', desc: 'One extra pack every wave, but each enemy is 25% weaker.', fx: { packs: 1, hp: 0.75 } },
    { name: 'Reinforced', desc: '+30% hull, but 15% less ore.', fx: { hull: 1.3, ore: 0.85 } },
    // event seasons: one wave event turns up far more often
    ...(window.STICK ? [] : [{ name: 'Meteor Season', desc: '☄ Meteor Showers come often.', fx: { ev: 'meteor' } }]), // no falling-branch taps in Tree's Company
    { name: 'Gold Fever', desc: '✦ Gold Veins come often.', fx: { ev: 'gold' } },
    { name: 'Land of Giants', desc: '⬣ Giant waves come often.', fx: { ev: 'giants' } },
    { name: 'Drum Season', desc: '♫ Rhythm Rushes come often.', fx: { ev: 'rush' } }
  ]);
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
  // Pilot level: every run earns XP (score / 40). Levels unlock rig paint jobs; the others pay scrap.
  const PAINTS = [
    { id: 'factory', name: 'Factory', lvl: 1 },
    { id: 'ember', name: 'Ember', lvl: 2, a: '#B94A34', b: '#E07A5F', stripe: '#FFD66B' },
    { id: 'glacier', name: 'Glacier', lvl: 3, a: '#4C93BF', b: '#8FD3F0', stripe: '#FFFFFF' },
    { id: 'jungle', name: 'Jungle', lvl: 5, a: '#46703A', b: '#7FAE5A', stripe: '#F2C14E' },
    { id: 'royal', name: 'Royal', lvl: 7, a: '#553A86', b: '#8A6BC4', stripe: '#FFD66B' },
    { id: 'hazard', name: 'Hazard', lvl: 9, a: '#D69A1E', b: '#F2C94C', stripe: '#1E1A17' },
    { id: 'midnight', name: 'Midnight', lvl: 12, a: '#23263A', b: '#3E4363', stripe: '#FF4F6A' },
    { id: 'chrome', name: 'Chrome', lvl: 15, a: '#A9B4BF', b: '#E6EDF2', stripe: '#3E8AFF' },
    { id: 'gold', name: 'Solid Gold', lvl: 20, a: '#C08A22', b: '#F4D27A', stripe: '#FFFFFF' }
  ];
  const xpToNext = (lvl) => 150 + 100 * lvl;
  // Starting kits: picked once on the title (like paint), unlocked by pilot level. Not used in Daily/Weekly.
  const KITS = [
    { id: 'none', name: 'No kit', lvl: 1, desc: 'Start with nothing extra.' },
    { id: 'ore', name: 'Ore Cache', lvl: 3, desc: 'Start each run with 25 ore.' },
    { id: 'spare', name: 'Spare Parts', lvl: 6, desc: 'One extra part pick after wave 1.' },
    { id: 'scout', name: 'Scout Drone', lvl: 8, desc: 'Pack warnings come 0.4s earlier.' },
    { id: 'plate', name: 'Plating', lvl: 11, desc: '+60 max hull.' }
  ];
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
    { id: 'melt', ico: '☢', name: 'Triple Meltdown', desc: '3 Meltdowns in one run', ok: (r) => r.meltdowns >= 3 },
    { id: 'goblin', ico: '💰', name: 'Goblin Hunter', desc: 'Catch 5 Loot Goblins (all runs)', ok: (r, sv) => sv.rec.goblins >= 5 },
    { id: 'deep', ico: '∞', name: 'Deep Diver', desc: 'Reach Endless wave 20', ok: (r) => r.endless && r.wave >= 20 },
    { id: 'dark', ico: '🔦', name: 'Lights Out', desc: 'Win in the Deep Shaft', ok: (r) => r.won && r.site === 'shaft' },
    { id: 'hz5', ico: '☠', name: 'Challenger', desc: 'Win on Challenge', ok: (r) => r.won && r.hz >= 5 },
    { id: 'glass', ico: '✧', name: 'Glass Jaw', desc: 'Win with the Glass Cannon perk', ok: (r) => r.won && r.perks.includes('glass') },
    { id: 'score', ico: '💯', name: 'High Roller', desc: 'Score 50,000 in one run', ok: (r) => r.score >= 50000 },
    { id: 'pilot', ico: '🎖', name: 'Veteran', desc: 'Reach pilot level 10', ok: (r, sv) => pilotLevel(sv.xp).lvl >= 10 }
  ];
  if (window.STICK) { const mi = FEATS.findIndex((f) => f.id === 'melt'); if (mi >= 0) FEATS.splice(mi, 1); } // Tree's Company: no Photosynthesis, so no full blooms to count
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
    feedback: { rig: 'overclocker', name: 'Feedback Loop', ico: '∞', desc: 'Kills during Overdrive extend it.' },
    surge: { rig: 'overclocker', name: 'Surge', ico: '☄', desc: 'Overdrive blasts back nearby enemies.' },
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
  // Tree's Company: mods for things that are gone (overheating, swatting, slash lines, hold targets) are never offered
  const CUT_MODS = ['cool', 'swatter', 'edge', 'drillbit'];
  const MODS = {
    cool: { name: 'Coolant Lines', ico: '❄', desc: 'Guns heat up 35% slower.' },
    hollow: { name: 'Hollow Points', ico: '◎', desc: 'Gold targets hit 50% harder.' },
    fevchip: { name: 'Fever Chip', ico: '♫', desc: 'Fever needs 2 fewer PERFECTs in a row.' },
    longfever: { name: 'Long Fever', ico: '♪', desc: 'Fever lasts 3 seconds longer.' },
    plating: { name: 'Scrap Plating', ico: '▣', desc: '+100 max hull, and repairs 100 now.', apply: (G) => { G.rig.maxHp += 100; G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 100); } },
    gloves: { name: 'Magnet Gloves', ico: '✋', desc: 'Pickups last longer. Vaults need 1 tap less.' },
    swatter: { name: 'Return Swat', ico: '↩', desc: 'Swatted shots fly back at enemies.' },
    spring: { name: 'Flick Spring', ico: '➶', desc: 'Flicked clingers take triple damage.' },
    encore: { name: 'Encore', ico: '❺', desc: '5-note sequences. Bigger FULL COMBO.' },
    edge: { name: 'Sharp Edge', ico: '⚔', desc: 'Slash lines hit twice as hard.' },
    drillbit: { name: 'Diamond Bit', ico: '◆', desc: 'Hold targets fill faster and hit 30% harder.' },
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
  function todayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function dailyInfo(key = todayKey()) {
    let h = 7;
    for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const r = seeded(h);
    return { key, seed: h, rig: DAILY_RIGS[Math.floor(r() * DAILY_RIGS.length)], site: DAILY_SITES[Math.floor(r() * DAILY_SITES.length)], hz: 1, mod: DAILY_MODS[Math.floor(r() * DAILY_MODS.length)], label: 'Daily Dig', weekly: false };
  }
  // Weekly Gauntlet: one seeded run per week (Monday to Sunday) on Hazard 3 with TWO twists stacked
  function weekKey(d = new Date()) { const m = new Date(d); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return `W${todayKey(m)}`; }
  function weeklyInfo(key = weekKey()) {
    let h = 11;
    for (const c of key) h = (h * 37 + c.charCodeAt(0)) >>> 0;
    const r = seeded(h);
    const rig = DAILY_RIGS[Math.floor(r() * DAILY_RIGS.length)];
    const site = DAILY_SITES[Math.floor(r() * DAILY_SITES.length)];
    const i1 = Math.floor(r() * DAILY_MODS.length);
    let i2 = Math.floor(r() * (DAILY_MODS.length - 1));
    if (i2 >= i1) i2++;
    const m1 = DAILY_MODS[i1];
    const m2 = DAILY_MODS[i2];
    const fx = {};
    [m1, m2].forEach((m) => Object.entries(m.fx).forEach(([k, v]) => { if (['elite', 'cards', 'freeReroll', 'packs'].includes(k)) fx[k] = (fx[k] || 0) + v; else fx[k] = (fx[k] || 1) * v; }));
    return { key, seed: h, rig, site, hz: 3, weekly: true, label: 'Weekly Gauntlet', mod: { name: `${m1.name} + ${m2.name}`, desc: `${m1.desc} ${m2.desc}`, fx } };
  }
  // ---- Workshop: permanent upgrades bought with scrap earned by playing (never while away)
  const WORKSHOP = [
    { id: 'hull', name: 'Reinforced Hull', per: '+25 max hull', costs: [40, 80, 140] },
    { id: 'ore', name: 'Ore Pouch', per: '+10 starting ore', costs: [40, 80, 140] },
    { id: 'reroll', name: 'Reroll Tokens', per: '+1 reroll per run', costs: [60, 120, 200] },
    { id: 'patch', name: 'Quick Patch', per: '+4% repair between waves', costs: [40, 80, 140] },
    { id: 'cap', name: 'Overdrive Capacitor', per: 'Overdrive lasts 8% longer', costs: [50, 100, 160] },
    { id: 'sense', name: 'Scrap Sense', per: '+15% scrap from runs', costs: [30, 70, 120] },
    { id: 'field', name: 'Field Kit', per: '+1 field defense spot', costs: [120, 240] },
    { id: 'pulse', name: 'Pulse Capacitor', per: 'Repulse recharges 10% faster', costs: [80, 160, 260] },
    { id: 'insight', name: 'Perk Insight', per: '4 perk choices instead of 3', costs: [300] },
    { id: 'lawyer', name: 'Contract Lawyer', per: '+25% contract payouts', costs: [100, 200] }
  ];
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
    s.ws = Object.assign({ hull: 0, ore: 0, reroll: 0, patch: 0, cap: 0, sense: 0, field: 0, pulse: 0, insight: 0, lawyer: 0 }, s.ws || {});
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
    s.kit = KITS.some((k) => k.id === s.kit) ? s.kit : 'none';
    s.paint = PAINTS.some((q) => q.id === s.paint) ? s.paint : 'factory';
    s.bestReads = s.bestReads || 0;
    // two difficulties now: Normal (hazard 0, for learning) and Challenge (hazard 5, everything stacked).
    // Easy and Hazards 1-4 are gone: old Hazard 3+ picks become Challenge, everything else Normal.
    s.chill = false;
    s.hz = HAZ.length - 1;
    s.hazard = s.hazard >= 3 ? HAZ.length - 1 : 0;
    s.daily = Object.assign({ last: '', streak: 0, best: {} }, s.daily || {});
    s.choice = RIGS[s.choice] && s.rigs.includes(s.choice) ? s.choice : 'prospector';
    return s;
  }
  function writeSave(s) { try { localStorage.setItem('sitin_save', JSON.stringify(s)); } catch (e) { /* fine */ } }
  // Overdrive: ore fills a 3-step gauge. Spending it uses ALL of it, so waiting buys a bigger blast.
  const OD_TIERS = [0, 40, 120, 300];
  const OD = [null,
    { name: 'OVERDRIVE', short: 'OVERDRIVE', dur: 4, rate: 2, dmg: 1 },
    { name: 'SUPERCHARGE', short: 'SUPER', dur: 7, rate: 2.6, dmg: 1.6, heal: 0.2 },
    { name: 'MELTDOWN', short: 'MELTDOWN', dur: 10, rate: 3, dmg: 2.2, heal: 0.3, nuke: 400 }];
  const OD_COL = [null, '#FFD66B', '#FF9A3C', '#FF4F6A'];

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
  // which sprite each enemy uses (most share their own name)
  const ENEMY_SPRITE = { boss_dreadnought: 'elite_dreadnought' };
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
    void_weaver: ['Void Weaver', 'Crystal Caverns. Its purple shots drain Overdrive ore.'],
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
  const PICK2_UNTIL = 3; // waves 2..3 give two picks, later waves one
  // Challenge (not Chill) is tougher across the board: the rig aims itself, so your taps have to carry it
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
  function viewCenter() {
    if (!G || G.state === 'title') return W >= 900 ? { x: W * 0.7, y: H / 2 } : { x: W / 2, y: H * 0.6 };
    const up = G && (G.state === 'reward') ? Math.min(140, H * 0.16) : 0;
    if (up && rewardTop > 0 && rewardTop < H / 2 + 150) return { x: W / 2, y: Math.max(H * 0.2, rewardTop / 2 + 12) };
    return { x: W / 2, y: H / 2 - up };
  }
  // in-world text keeps a readable size when the view is zoomed out (phones)
  // camZ: the camera zooms in on the rig while you place a part (phones get big, easy slot targets)
  let camZ = 1;
  let camT = 0;
  const VS = () => S * camZ;
  function updateCam() {
    const now = performance.now();
    const dt = Math.min(0.05, camT ? (now - camT) / 1000 : 0);
    camT = now;
    const placingRig = G && G.state === 'placing' && G.placing && PARTS[G.placing] && !PARTS[G.placing].field;
    // pull back a little once an outrigger slot is open, so the long booms still fit on a phone
    const want = placingRig ? clamp((G.slots.some((s, i) => i >= 8 && s.open) ? 0.8 : 0.95) / S, 1, 3.4) : 1;
    camZ += (want - camZ) * Math.min(1, dt * 7);
    if (Math.abs(want - camZ) < 0.002) camZ = want;
  }
  const wtx = () => Math.max(1, 0.95 / VS());
  const toScreen = (x, y) => { const c = viewCenter(); return { x: c.x + x * VS(), y: c.y + y * VS() }; };
  // Tree's Company: "3D page" test (rig/diorama.js, three.js; only loaded when switched on in settings).
  // The world is still drawn in 2D, into off-screen canvases that the 3D scene lays on a desk and stands up.
  let dioW = null, dioT = null, dioR = null; // the page, the rhythm layer on top of it, the raised canopy
  const dioLive = () => !!(window.SITIN_3D && window.DIO && window.DIO.ready && G && G.state !== 'title');
  function dioCanvas(c) {
    if (!c) c = document.createElement('canvas');
    if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; }
    return c;
  }
  function dioEv(ev) { // a tap on the tilted page, turned back into the flat-screen spot the tap code expects
    const p = window.DIO.unproject(ev.clientX, ev.clientY);
    return { clientX: p.x, clientY: p.y, rawX: ev.clientX, rawY: ev.clientY, pointerId: ev.pointerId, pointerType: ev.pointerType, button: ev.button, timeStamp: ev.timeStamp, preventDefault: () => ev.preventDefault() };
  }
  function drawRigDio() { // the tree goes on its own canvas, which floats over the page on a trunk (the lamp casts its shadow)
    const R = 215, k = VS() * dpr, px = Math.ceil(R * 2 * k);
    if (!dioR) dioR = document.createElement('canvas');
    if (dioR.width !== px) { dioR.width = px; dioR.height = px; }
    const g = dioR.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
    g.setTransform(k, 0, 0, k, px / 2, px / 2);
    const keep = ctx; ctx = g;
    try { drawRig(); } finally { ctx = keep; }
  }
  // the rotate dial (screen space, bottom-right)
  function dialPos() { const r = W < 640 ? 40 : 52; return { x: W - r - 24, y: H - r - 38, r }; }

  function sprite(key, x, y, size, rot = 0, flash = 0, alpha = 1) {
    if (THEME_IMG[key]) return drawThemeImage(THEME_IMG[key], x, y, size, rot, flash, alpha);
    const e = window.MM.SVGs.getSprite(key);
    if (!e || !e.ready) return false;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(e.canvas, -size / 2, -size / 2, size, size);
    if (flash > 0) { ctx.globalAlpha = alpha * flash; ctx.drawImage(e.flashCanvas, -size / 2, -size / 2, size, size); }
    ctx.restore();
    return true;
  }

  // ---- State --------------------------------------------------------------------------------
  function newPart(type, lvl = 1) {
    return { type, lvl, cd: rand(0, PARTS[type].cd), anim: 0, fireT: 0, flash: 0, charge: 0, aim: null, aimA: null, aimT: 0, dispA: null, spin: 0, evoT: 0 };
  }
  let tutorial = true;
  // Sit-In: anyone who already finished the main game's tutorial (same site) skips it here, so the rhythm targets start from wave 1
  try { tutorial = localStorage.getItem('sitin_tutorial_done') !== '1' && localStorage.getItem('rig' + '_tutorial_done') !== '1'; } catch (e) { /* default on */ }
  function newField(type, x, y, lvl = 1) {
    const p = newPart(type, lvl);
    p.x = x; p.y = y;
    p.maxHp = (PARTS[type].hp || 0) * (lvl >= 3 ? 2 : 1 + (lvl - 1) * 0.4);
    p.hp = p.maxHp;
    p.dispA = Math.atan2(-y, -x);
    return p;
  }
  function newGame(opts = {}) {
    const slots = SLOT_ANGS.map((ang, i) => ({ ang, r: SLOT_RS[i], part: null, open: START_OPEN.includes(i), unlockAnim: 0 }));
    const sv = loadSave();
    const daily = opts.daily ? dailyInfo() : opts.weekly ? weeklyInfo() : null;
    const rigId = daily ? daily.rig : sv.choice;
    const siteId = daily ? daily.site : sv.site;
    const chill = !daily && sv.chill;
    const def = RIGS[rigId];
    START_OPEN.forEach((i, k) => { const s = def.start[k]; if (!s) return; const [t, l] = Array.isArray(s) ? s : [s, 1]; slots[i].part = newPart(t, l); });
    if (def.randomStart) { // the Christmas Tree comes pre-decorated
      const pool = Object.keys(PARTS).filter((t) => !PARTS[t].field);
      START_OPEN.slice(0, def.randomStart).forEach((i) => { slots[i].part = newPart(pool.splice(Math.floor(Math.random() * pool.length), 1)[0], 1); });
    }
    applySite(siteId);
    const hz = chill ? Object.assign({}, CHILL) : hazardMods(daily ? daily.hz : sv.hazard);
    const mods = Object.assign(baseMods(), daily ? daily.mod.fx : {});
    // Tree's Company: no permanent power from repeat runs. Every run starts equal: no Workshop levels,
    // no starting kits and no mastery perks (mastery still counts up as a badge).
    const mlv = 1;
    const kit = 'none';
    const wsNone = {}; WORKSHOP.forEach((w) => { wsNone[w.id] = 0; });
    if (kit === 'scout') hz.warn -= 0.4;
    const hull = Math.round((def.hp + wsNone.hull * 25 + (kit === 'plate' ? 60 : 0)) * mods.hull * (mlv >= 2 ? 1.05 : 1));
    G = {
      seenBefore: new Set(sv.seen || []),
      ghost: (sv.pace || {})[daily ? daily.key : `v15:${siteId}:${chill ? 'chill' : hz.level}`] || null,
      state: 'playing', wave: 0, t: 0,
      rig: { angle: 0, vel: 0, hp: hull, maxHp: hull, drill: 0, hurtT: 0 },
      hz, ws: wsNone, rerolls: wsNone.reroll + (mlv >= 3 ? 1 : 0), mods, mlv, daily, chill, rng: daily ? seeded(daily.seed ^ 0x5bd1e995) : Math.random,
      paint: PAINTS.find((q) => q.id === sv.paint),
      contract: null, contractOffer: null, bonusPick: kit === 'spare' ? 1 : 0, pulseCd: 0,
      paceKey: daily ? daily.key : `v15:${siteId}:${chill ? 'chill' : hz.level}`, pace: [],
      perks: [], modsHave: [], endless: false, combo: 0, comboT: 0, bestCombo: 0, comboPop: 0, hitStop: 0, paid: { cleared: 0, kills: 0 },
      score: 0, scoreMul: (1 + hz.level * 0.25) * (chill ? 0.5 : 1), bossKills: 0, manualT: -9,
      rigId, rigDef: def, newUnlocks: [], siteId, site: SITES[siteId],
      slots, enemies: [], shots: [], eshots: [], shells: [], beams: [], zaps: [], marks: [], fx: [], texts: [], rings: [], decals: [], ore: [], sweeps: [], rockets: [], reads: 0, readStreak: 0, field: [], picksLeft: 1, ventT: 5, ventI: 0, fieldPlaced: 0,
      plan: null, waveT: 0, waveLen: 1, shake: 0, uid: 1, kills: 0, dmgTaken: 0, bossBar: null,
      acorns: window.STICK ? 35 : 0, od: { charge: wsNone.ore * 10 + (mlv >= 4 ? 15 : 0) + (kit === 'ore' ? 25 : 0), active: 0, max: 1, tier: 0, rate: 1, dmg: 1, name: '', pulse: 0 }, slowT: 0, evolved: 0,
      dirSeed: daily ? (daily.seed ^ 0x2c1b3c6d) >>> 0 : Math.floor(Math.random() * 1e9),
      offer: null, placing: null, tut: tutorial ? { step: 0, t: 0, rotated: 0 } : null
    };
    // the first (guided) run and the seeded Daily / Weekly stay as they are
    G.slots.forEach((q) => { if (q.part && q.part.type === 'shield') shieldHull(); });
    if (!daily && !G.tut) rollRunDraw(sv);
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
      addText(0, -HULL_R - 56, `${G.mix.ico} ${G.mix.name.toUpperCase()}: ${G.mix.txt}`, P.gold, 16);
      SFX('crit');
    }
  }
  function stats(p) {
    const d = PARTS[p.type];
    let s = { dmg: d.dmg * LVL_DMG[p.lvl], cd: d.cd * LVL_CD[p.lvl], range: d.range * (1 + (p.lvl - 1) * 0.08), arc: d.arc };
    if (p.lvl >= 3) s = { ...s, ...EVO[p.type].st };
    if (G && G.od && G.od.active > 0) s.dmg *= G.od.dmg;
    if (p._bd) s.dmg *= p._bd;
    if (G && G.mods) { s.dmg *= G.mods.dmg; s.range *= G.mods.range; }
    if (G && G.mix) s.dmg *= G.mix.dmg;
    if (G && G.hot === p.type) s.dmg *= HOT_DMG;
    const sp = specOf(p.type);
    if (sp) { if (sp.dmg) s.dmg *= 1 + sp.dmg; if (sp.range) s.range *= 1 + sp.range; }
    if (G && G.idDmg) s.dmg *= G.idDmg;
    if (G && G.fever > 0 && hasMod('hotstreak')) s.dmg *= 1.2;
    if (p._spot) s.dmg *= 1.25;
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
    if (isRig('overclocker') && (window.STICK || odTier() >= 1 || G.od.active > 0)) r *= 1.15;
    if (isRig('daredevil') && G.comboT > 0) r *= 1 + Math.min(0.4, G.combo * 0.01);
    if (G.surgeT > 0) r *= 1.4;
    G.idRate = r;
    G.slots.forEach((s, i) => { if (s.part) s.part._spot = isRig('navigator') && (i === 0 || i === 1 || i === 7 || i === 8 || i === 11); });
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
    // directions are shuffled per run (Daily/Weekly: per challenge, so everyone faces the same ones).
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
  const SHORT_DIR = { NORTH: 'N', 'NORTH-EAST': 'NE', EAST: 'E', 'SOUTH-EAST': 'SE', SOUTH: 'S', 'SOUTH-WEST': 'SW', WEST: 'W', 'NORTH-WEST': 'NW' };
  // PERFECTS: every PERFECT tap (weak spot, parry, vent) counts. Navigator and some perks build on them.
  function perfectTap(x, y) {
    if (G) G.lastPerfect = G.t;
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
    if (hasMod('medic') && G.rig.hp < G.rig.maxHp) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 3); addText(0, -HULL_R - 22, '+3', P.good, 13); }
    G.reads = (G.reads || 0) + 1;
    G.perfects = (G.perfects || 0) + 1;
    try { window.RigMusic.chime(G.fstreak || 0); } catch (e) { /* no music */ }
    resoBlast(1);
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
  function feverMiss() { G.wMiss = (G.wMiss || 0) + 1; if (!(G.fever > 0)) G.fstreak = 0; }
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
  // streak pips above the Overdrive button; in Fever they drain and the screen edges glow gold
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
    rush: { name: 'RHYTHM RUSH', ico: '♫' },   // rhythm specials come twice as often
    meteor: { name: 'METEOR SHOWER', ico: '☄' } // meteors smash enemies; tap a landing ring for a bigger blast + ore
  };
  function rollEvent() {
    G.event = null;
    if (G.tut || G.plan.boss || G.wave < 2) return;
    const R = G.rng || Math.random;
    const season = G.twist && G.twist.fx.ev;
    if (R() >= (hasMod('map') ? 0.66 : 0.33) + (season ? 0.27 : 0) && !G.forceEv) return;
    const keys = Object.keys(WAVE_EVENTS).filter((k) => k !== G.lastEvent && !(window.STICK && k === 'meteor')); // Tree's Company: no falling branches to tap (user, build #3)
    const pick = season && R() < 0.75 ? season : keys[Math.floor(R() * keys.length)];
    G.event = G.lastEvent = G.forceEv || pick;
    if (G.event === 'swarm') G.plan.pushes.forEach((p) => { p.types = p.types.concat(['scrap_mite', 'scrap_mite', 'scrap_mite']); });
    if (G.event === 'giants') G.plan.pushes.forEach((p) => { if (p.types.length > 1) p.types = p.types.filter((t, i) => i % 2 === 0); });
    if (G.event === 'rush') G.rhT = 3;
    G.meteors = []; G.metT = 2;
  }
  function startWave() {
    if (G.wave === 0 && G.rigDef.field && !G.field.length) G.rigDef.field.forEach(([t, a, r]) => G.field.push(newField(t, Math.cos(a) * r, Math.sin(a) * r)));
    G.wave++;
    refreshMix(false);
    if (G.wave === 1 && G.twist) { const g0 = G; setTimeout(() => { if (G === g0 && G.state === 'playing') { G.tipWave = G.wave; coach(runDrawHtml(), 5); } }, 400); }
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
    G.toughAdd = 0; G.fastAdd = 0; G.oddNow = !!G.oddBeat; G.oddBeat = false;
    if (G.toughNext) { G.toughNext = false; G.toughAdd = 0.3; G.mods.elite += 0.3; setTimeout(() => { if (G && G.state === 'playing') banner('TOUGH CROWD', 'danger'); }, 900); }
    if (G.fastNext) { G.fastNext = false; G.fastAdd = 1.15; G.mods.spd *= 1.15; }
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
    banner(G.plan.boss ? `WAVE ${G.wave} · BOSS` : ev ? `${ev.ico} ${ev.name}` : `WAVE ${G.wave}`, G.plan.boss ? 'danger' : ev ? 'good' : '');
    music(G.plan.boss ? 'boss' : 'combat');
    if (G.tut && G.wave === 1) coach('Your rig <b>shoots on its own.</b>', 4);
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
    G.pulseCd = PULSE_CD * (mk2 ? 0.6 : 1) * (G.rigDef.pulseCd || 1) * (1 - 0.1 * (G.ws.pulse || 0));
    G.pulseMax = G.pulseCd;
    if (hasPerk('echo')) G.echoT = 0.6;
    pulseBlast();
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
    const m = (G.rigDef.contracts || 1) * (1 + 0.25 * (G.ws.lawyer || 0));
    G.contractsDone = (G.contractsDone || 0) + 1;
    if (loadSave().contractsDone + G.contractsDone >= 5) unlock('rig', 'contractor');
    if (c === 'swarm') G.bonusPick = Math.round(m);
    if (c === 'bounty') { gainOre(Math.round(30 * m)); addScore(500 * m); }
    if (c === 'rush') addScore(300 * m);
    if (c === 'clean') { G.rerolls += Math.round(m); addScore(800 * m); }
    addText(0, -HULL_R - 70, `CONTRACT PAID: ${CONTRACTS[c].reward}`, P.good, 18);
    if (isRig('contractor')) { G.repN = (G.repN || 0) + 1; addText(0, -HULL_R - 92, `REPUTATION ${G.repN}: parts +${G.repN * 6}% damage`, P.gold, 15); }
    if (hasPerk('hazardpay')) { G.bonusPick += 1; G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * 0.15); }
    SFX('buy');
  }
  function spawnEnemy(type, ang) {
    const d = ENEMIES[type];
    const elite = !d.boss && !d.crate && !d.loot && !d.egg && Math.random() < G.hz.elite + G.mods.elite * Math.min(1, (G.wave - 1) / 3) + Math.max(0, G.wave - WAVES) * 0.03;
    const deep = Math.max(0, G.wave - WAVES);
    const hpMul = (d.boss ? G.hz.boss * (BOSS_MUL[G.wave] || 1) * (1 + deep * 0.18) : (1 + (Math.min(ST(), STAGE_MAX) - 1) * 0.13) * Math.pow(1.065, Math.min(G.wave, WAVES) - 1) * G.hz.hp * (G.site.hp || 1) * Math.pow(1.16, deep)) * (elite ? 2 : 1) * G.mods.hp * (G.chill || d.crate || d.egg ? 1 : CHALLENGE.hp + CHALLENGE.ramp * Math.min(1, (G.wave - 1) / (WAVES - 1)));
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
    if (G.event === 'giants' && !d.boss && !d.crate && !d.loot && !d.egg) { e.giant = true; e.hp *= 2.2; e.maxHp *= 2.2; e.spd *= 0.85; }
    G.enemies.push(e);
    G.seen = G.seen || {};
    // first time EVER meeting this enemy: a short tip from the field guide
    if (!G.seen[type] && G.seenBefore && !G.seenBefore.has(type) && !G.tut && GUIDE[type] && type !== 'scrap_mite' && !d.boss && tipOk()) {
      G.seenBefore.add(type);
      setTimeout(() => { if (G && G.state === 'playing') coach(`<b>New enemy: ${GUIDE[type][0]}</b>. ${GUIDE[type][1]}`, 5); }, 600);
    }
    G.seen[type] = 1;
    if (d.boss) { G.bossBar = e; G.bossIntro = { t: 2.6, max: 2.6, name: d.name, tip: d.tip, ang: Math.atan2(e.y, e.x), type: e.type, e }; G.slowT = Math.max(G.slowT, 0.9); SFX('bossWarn'); G.shake = Math.max(G.shake, 10); }
    return e;
  }

  // ---- Damage ------------------------------------------------------------------------------------
  function hitEnemy(e, dmg, crit = false) {
    if (e.hp <= 0 || e.under) return;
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
  function popTick(e) {
    e.popped = true;
    tickBlast(e, 150, 1.6);
    addText(e.x, e.y - e.d.r - 18, 'BOOM!', '#FF9A4A', 20);
    addScore(60);
    G.shake = Math.max(G.shake, 7);
    G.hitStop = Math.max(G.hitStop || 0, 0.05);
    hitEnemy(e, e.hp + 999);
  }
  function tickAtScreen(sx, sy) {
    if (window.STICK) return null; // Tree's Company: no popping ticks (user, build #3)
    let best = null; let bd = Infinity;
    G.enemies.forEach((e) => {
      if (!e.d.bomb || e.hp <= 0 || e.spawnT < 0.4) return;
      const p = toScreen(e.x, e.y); const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(46, e.d.r * VS() + 24) && d < bd) { bd = d; best = e; }
    });
    return best;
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
    if (hasPerk('bloodrush') && G.combo % 10 === 0 && G.rig.hp < G.rig.maxHp) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 8); addText(0, -HULL_R - 22, '+8', P.good, 13); }
    if (G.combo % 25 === 0) {
      const ore = Math.min(15, G.combo / 5);
      gainOre(ore);
      addScore(G.combo * 4);
      addText(0, -HULL_R - 70, `×${G.combo}  +${ore} ore`, P.gold, 18);
      SFX('crit');
    }
  }
  // boss phase 2: at half health it gets faster, attacks more often and calls escorts
  function enrage(e) {
    e.enraged = true;
    e.spd *= G.chill ? 1.1 : 1.3;
    G.shake = Math.max(G.shake, 10);
    G.zoomPunch = Math.max(G.zoomPunch || 0, 0.04);
    G.rings.push({ x: e.x, y: e.y, r: e.d.r, maxR: e.d.r * 4, life: 0.5, max: 0.5, col: P.danger });
    banner(`${e.d.name} ENRAGED`, 'danger');
    SFX('bossWarn');
    const ang = Math.atan2(e.y, e.x);
    const esc = (G.roster || ROSTER)[Math.min(G.wave, WAVES)];
    if (!G.chill) for (let k = 0; k < 3 + Math.floor(ST() / 3); k++) spawnEnemy(esc[Math.floor(Math.random() * esc.length)], ang + rand(-0.5, 0.5));
  }
  // Tree's Company: now and then a person says one quiet word as they fall over (one bubble at a time)
  function koQuip(e) {
    const Q = THEME.quips;
    if (!Q || G.state !== 'playing' || e.d.loot || G.t - (G.quipT || -9) < 3.2 || Math.random() > 0.22) return null;
    if (G.flops.some((f) => f.say && f.t < 1.4)) return null;
    G.quipT = G.t;
    const own = Q.koType && Q.koType[e.type];
    const pool = own && Math.random() < 0.5 ? own : Q.ko;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function killEnemy(e) {
    if (window.STICK && !e.d.boss && !e.d.crate && !e.d.egg && G.flops) G.flops.push({ type: e.type, x: e.x + (e.kx || 0), y: e.y + (e.ky || 0), id: e.id, d: e.d, giant: e.giant, t: 0, face: e.x > 0 ? -1 : 1, spin: Math.random() < 0.5 ? 1 : -1, say: koQuip(e) });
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
    if (hasPerk('feedback') && G.od.active > 0) G.od.active = Math.min(G.od.max, G.od.active + 0.25);
    if (hasPerk('motherlode') && G.kills % 8 === 0) {
      gainOre(8);
      addScore(150);
      addText(e.x, e.y - 24, '⛏ NUGGET +8 ore', P.gold, 14);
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
    G.fx.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.16, max: 0.16, kind: 'flash', size: e.d.r * 2.2 });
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
      addText(e.x, e.y - 30, `📦 ${msg}`, P.gold, 17);
      G.rings.push({ x: e.x, y: e.y, r: 8, maxR: 80, life: 0.4, max: 0.4, col: P.gold });
      SFX('buy');
    }
    if (e.d.loot) {
      G.goblins = (G.goblins || 0) + 1;
      unlock('bp', 'grav');
      for (let k = 0; k < 14; k++) { const a = rand(0, TAU); const v = rand(80, 220); G.ore.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, rot: rand(0, TAU) }); }
      addScore(300);
      banner('GOBLIN CAUGHT +14 ORE', 'good');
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
    if (!G.chill) dmg *= CHALLENGE.dmg;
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
      p.cd -= dt * heatRate(p) * (G.od.active > 0 ? G.od.rate : 1) * (p._br || 1) * G.mods.rate * (G.mix ? G.mix.rate : 1) * (G.idRate || 1) * (1 + specVal(p.type, 'rate'));
      if (p.type === 'magnet' || p.type === 'booster' || p.type === 'reso' || p.type === 'metro') return;
      if (p.type === 'acid') { fireAcid(p, pos, st, slot); return; }
      if (p.type === 'saw' && (p.lvl >= 3 || (p.lvl >= 2 && specVal('saw', 'disc')))) {
        p.discT = (p.discT || 0) - dt * (G.od.active > 0 ? G.od.rate : 1) * (p._br || 1);
        if (p.discT <= 0) {
          let tg = null;
          let bd = 480;
          G.enemies.forEach((e) => { if (e.hp > 0 && e.spawnT > 0.3) { const dd = Math.hypot(e.x - pos.x, e.y - pos.y); if (dd < bd && dd > 120 && Math.abs(angDiff(Math.atan2(e.y - pos.y, e.x - pos.x), pos.a)) < 1.3) { bd = dd; tg = e; } } });
          p.discT = tg ? 0.65 : 0.2;
          if (tg) {
            const a = Math.atan2(tg.y - pos.y, tg.x - pos.x);
            G.shots.push({ x: pos.x, y: pos.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, dmg: (p.lvl >= 3 ? 45 : 30) * (p._bd || 1) * (G.od.active > 0 ? G.od.dmg : 1) * (G.idDmg || 1), life: 1.0, r: 9, disc: true, pierce: 3, hit: new Set() });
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
        const pull = (evo ? 115 : 55 + (p.lvl - 1) * 25) * (G.od.active > 0 ? 1.4 : 1) * (specVal('grav', 'pull') || 1);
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
            addText(0, -HULL_R - 22, `+${heal}`, P.good, 13);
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
    const rate = (G.od.active > 0 ? G.od.rate : 1) * (G.idRate || 1);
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
  function fieldCap() { return 4 + (G.rigDef.fieldCap || 0) + (hasPerk('engineer') ? 2 : 0) + (G.ws.field || 0); }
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
        addText(f.x, f.y - 30, 'UPGRADED  ●●', P.gold, 15);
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
    const rate = (G.od.active > 0 ? G.od.rate : 1) * (p._br || 1);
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
        if (leaving && dist >= spawnR) { e.hp = 0; banner('GOBLIN ESCAPED', ''); }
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
        if (e.life > (G.chill ? 4.2 : 3.2)) {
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
            e.state = 'windup'; e.stateT = G.chill ? 1.2 : 0.9;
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
        if (e.atkT <= 0) { rangedAttack(e, ang); if (e.enraged && !G.chill) e.atkT *= 0.7; }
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
    if (d.boss && G.weak) addWeak(e, G.chill ? 2.2 : 1.6);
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
        if (!G.chill) for (let k = 0; k < 3; k++) spawnEnemy(esc[Math.floor(Math.random() * esc.length)], ang + rand(-0.5, 0.5));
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
      const life = (G.chill ? 1.2 : 0.95) + k * 0.22;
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
    e.stateT = G.chill ? 2.2 : e.enraged ? 1.4 : 1.8;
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
        if (s.drain && window.STICK && G.acorns > 0) { G.acorns = Math.max(0, G.acorns - s.drain); addText(s.x, s.y - 14, `-${s.drain} acorns`, '#C77DFF', 13); }
        else if (s.drain && !window.STICK && G.od.charge > 0) { G.od.charge = Math.max(0, G.od.charge - s.drain); addText(s.x, s.y - 14, `-${s.drain} ore`, '#C77DFF', 13); }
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
  // ---- Ore & Overdrive ------------------------------------------------------------------------------------
  function odT(k) { return Math.round(OD_TIERS[k] * ((G && G.rigDef && G.rigDef.odMul) || 1)); }
  // Tree's Company: no Photosynthesis. Acorns go in a wallet (G.acorns) and are spent at the stall between waves.
  function gainOre(n) {
    if (window.STICK) { G.acorns = (G.acorns || 0) + Math.max(0, Math.round(n)); G.acornPop = 1; return; }
    G.od.charge = Math.min(odT(3), G.od.charge + n);
  }
  function odTier() { let t = 0; for (let k = 1; k <= 3; k++) if (G.od.charge >= odT(k)) t = k; return t; }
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
    coolant: { name: 'COOLANT', txt: 'parts vented and boosted', col: '#7FD8FF', rgb: '127,216,255', w: 1.5, noChill: true },
    vault: { name: 'VAULT', txt: '+15 ore and a bonus', col: '#FFC24B', rgb: '255,194,75', w: 1, taps: 3 },
    cache: { name: 'CACHE', txt: '+20 ore', col: '#FF9AE0', rgb: '255,154,224', w: 1, seq: 3 }
  };
  const SHOWER_N = 8;
  const dropR = () => 24 * wtx();
  function pickDrop() {
    const tot = Object.values(DROPS).reduce((a, d) => a + d.w, 0);
    let r = Math.random() * tot;
    for (const k of Object.keys(DROPS)) { r -= DROPS[k].w; if (r <= 0) return DROPS[k].noChill && G.chill ? 'ore' : k; }
    return 'ore';
  }
  function spawnDrop(type, coin) {
    const a = rand(0, TAU);
    const r = coin ? rand(140, 320) : rand(170, 310);
    const D = DROPS[type] || {};
    const life = (coin ? 2.2 : type === 'jackpot' ? 2.4 : D.seq ? 4 : D.taps ? 3.8 : 3.4) * 1.2 * (G.chill ? 1.4 : 1) * (hasMod('gloves') ? 1.5 : 1);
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
      G.dropT = G.chill ? rand(6, 9) : rand(5.5, 8.5);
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
          gainOre(odT(1));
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
    else if (type === 'coolant') G.slots.forEach((s) => { if (s.part) { s.part.heat = 0; s.part.hot = false; s.part.ventT = 4; } });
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
    if (D.txt) addText(d.x, d.y - 8, D.txt, P.label, 12);
    SFX(d.type === 'jackpot' ? 'levelUp' : 'buy');
    return true;
  }
  // ---- Skill actions (tap during the run) ----------------------------------------------------------
  // The rig turns itself; your hands are free for three things:
  //  1. WEAK SPOTS: a gold reticle locks onto an enemy and shrinks. Tap it for a crit; tap when the rings meet for PERFECT.
  //  2. PARRY: tap a red/blue warning circle (or the hull end of a beam line) just before it lands to block it.
  //     Tapping in the last moment is PERFECT and reflects it at the shooter. Tap too early and that one can't be parried.
  //  3. VENT: weapons heat up as they fire and slow down when overheated. Tap a hot part to vent it;
  //     venting in the gold zone is PERFECT (a burst of fire rate). Chill mode has no heat.
  // Skill (not kills) is now the main way to charge Overdrive.
  const SK = {
    weakEvery: () => (G.chill ? rand(2.8, 4.0) : rand(1.5, 2.5)) * (G.fever > 0 ? 0.5 : 1) * (hasMod('goldrush') ? 0.7 : 1),
    feverNeed: () => (G.chill ? 6 : 8) - (hasMod('fevchip') ? 2 : 0) - (isRig('conductor') ? 3 : 0),
    feverLen: 7,
    weakLife: () => (G.chill ? 2.3 : Math.max(1.2, 1.7 - ST() * 0.03)),
    parryOpen: () => (G.chill ? 0.25 : 0.4), // fraction of the warning after which a tap parries
    parryPerfect: () => (G.chill ? 0.62 : 0.75) - (hasPerk('longsight') ? 0.1 : 0) - (hasMod('fork') ? 0.05 : 0),
    weakPerfect: () => (hasPerk('longsight') ? 0.5 : 0.62) - (hasMod('fork') ? 0.06 : 0),
    heatOn: () => false, // Tree's Company: nothing overheats any more (user, build #3). Tap the tree on the beat instead.
    treeEvery: () => (G.chill ? rand(10, 14) : rand(7, 10)), // gap between tree-beat rings
    treeLead: () => (G.chill ? 1.9 : 1.5), // about how long the ring takes to close
    boostLen: (perfect) => (perfect ? 5 : 3), // seconds everything throws faster
    ventSweet: 0.55
  };
  const HEATLESS = ['magnet', 'booster', 'repair', 'shield', 'grav', 'reso', 'metro'];
  function startSkill() {
    G.weak = [];
    G.seq = null; G.hold = null; G.slash = null; G.roll = null; G.echo = null; G.rhT = 6; G.boomers = [];
    G.fever = 0;
    try { window.RigMusic.setFever(false); } catch (e) { /* fine */ }
    G.weakT = 3;
    G.slots.forEach((s) => { if (s.part) { s.part.heat = 0; s.part.hot = false; s.part.ventT = 0; } });
    G.tb = null; G.tbT = 5; G.boostT = 0;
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
    if (G.tbT > 0 || G.seq || G.state !== 'playing' || !G.slots.some((s) => s.part)) return;
    const at = beatAt(SK.treeLead());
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
    G.tb = null; G.tbT = SK.treeEvery();
    G.boostT = Math.max(G.boostT || 0, SK.boostLen(perfect));
    G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: perfect ? 190 : 140, life: 0.4, max: 0.4, col: P.gold });
    sparks(0, 0, perfect ? 18 : 10, P.gold);
    addScore(perfect ? 150 : 70);
    skillOre(perfect ? 2 : 1, 0, -HULL_R, perfect ? 'PERFECT! THROWING FASTER' : off < 0 ? 'EARLY, BUT FASTER' : 'LATE, BUT FASTER', P.gold);
    if (perfect) { G.hitStop = Math.max(G.hitStop || 0, 0.05); perfectTap(0, 0); } else feverMiss();
    SFX(perfect ? 'crit' : 'deploy');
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
    const tb = G.tb;
    if (!tb) return;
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
  }
  function skillOre(n, x, y, label, col) {
    if (hasMod('funnel') && n > 0) n += 1;
    if (G.oddNow && n > 1) n += 1;
    if (G.fever > 0) n *= 2;
    const before = odTier();
    gainOre(n);
    if (odTier() > before) SFX('ultReady');
    if (label) addText(x, y - 24, label, col || P.gold, 16);
  }
  function addWeak(e, life) {
    if (!e || e.hp <= 0 || G.weak.some((w) => w.e === e)) return;
    const a = rand(0, TAU);
    // rhythm: the rings meet exactly on a beat (at wp of the life); PERFECT is a short window around that moment
    const base = life || SK.weakLife();
    const wp = SK.weakPerfect();
    const at = beatAt(base * wp * 0.85); // music-clock time of the beat the rings meet on
    const L = Math.max(0.3, at - RT()) / wp;
    G.weak.push({ e, t: 0, t0: at - L * wp, at, life: L, ox: Math.cos(a) * e.d.r * 0.35, oy: Math.sin(a) * e.d.r * 0.35 });
  }
  function updateSkill(dt) {
    if (G.tut || !G.weak) return;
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
    G.marks.forEach((m) => { if (m.hit && m.onDone && !m.fumbled && !m.buzzed && 1 - m.life / m.max >= SK.parryPerfect()) { m.buzzed = true; buzz(12); } });
    G.weak = G.weak.filter((w) => {
      if (w.e.hp > 0 && !w.e.under && w.t < w.life) return true;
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
    if (G.weakT <= 0) {
      G.weakT = SK.weakEvery();
      if (G.weak.length < 2 && !specialBusy()) { // calm pass: 2 at most, and none start during a special
        const pool = G.enemies.filter((e) => e.hp > 0 && e.spawnT > 0.5 && !e.d.egg && !e.d.crate && !e.under && Math.hypot(e.x, e.y) < viewR * 0.8 && Math.hypot(e.x, e.y) > HULL_R + 30);
        if (pool.length) {
          // prefer tougher enemies (they're worth it)
          pool.sort((a, b) => b.hp - a.hp);
          addWeak(pool[Math.floor(Math.random() * Math.min(pool.length, 4))]);
          teachOnce('sitin_weak_taught', '<b>Tap the gold target.</b> Rings meet = PERFECT.');
        }
      }
    }
    if (false && !G.parryTold && G.marks.some((m) => m.hit && m.onDone)) { // parry is off (user, build #3)
      G.parryTold = true;
      teachOnce('sitin_parry_taught', '<b>Tap the circle</b> just before it lands.');
    }
    updateTreeBeat(dt);
    // heat (off in Tree's Company: SK.heatOn is false)
    const heatOn = SK.heatOn();
    G.slots.forEach((s) => {
      const p = s.part;
      if (!p) return;
      p.ventT = Math.max(0, (p.ventT || 0) - dt);
      if (!heatOn || HEATLESS.includes(p.type)) { p.heat = 0; p.hot = false; return; }
      if (p.fireT > (p._ft || 0) + 0.05) p.heat = Math.min(1, (p.heat || 0) + Math.max(0.035, stats(p).cd * 0.13) * (p.ventT > 0 ? 0.4 : 1) * (hasMod('cool') ? 0.65 : 1));
      p._ft = p.fireT;
      p.heat = Math.max(0, (p.heat || 0) - dt * (p.hot ? 0.11 : 0.025));
      if (!p.hot && p.heat >= 1) {
        p.hot = true;
        const w = slotWorld(G.slots.indexOf(s));
        addText(w.x, w.y - 30, 'OVERHEAT', P.danger, 15);
        smoke(w.x, w.y, 4);
        SFX('hit');
      }
      if (p.hot && p.heat <= 0.3) p.hot = false;
      if (p.hot || p.heat >= SK.ventSweet) teachOnce('sitin_vent_taught2', '<b>Arrow over something? Tap it</b> to cool it off.');
    });
  }
  // fire-rate factor from heat (used where parts count down their cooldown)
  const heatRate = (p) => (p.hot ? 0.4 : 1) * (p.ventT > 0 || G.boostT > 0 ? 1.5 : 1) * (G.fever > 0 ? 1.25 : 1);
  function weakAtScreen(sx, sy) {
    let best = null;
    let bd = Infinity;
    (G.weak || []).forEach((w) => {
      const p = toScreen(w.e.x + w.ox, w.e.y + w.oy);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(46, w.e.d.r * VS() + 22) && d < bd) { bd = d; best = w; }
    });
    return best;
  }
  // a PERFECT weak-spot hit chains a fresh target onto a nearby enemy
  function chainWeak(from) {
    if (G.weak.length >= 3) return;
    let best = null;
    let bd = 260;
    G.enemies.forEach((e) => {
      if (e === from || e.hp <= 0 || e.d.egg || e.d.crate || e.under || e.spawnT <= 0.5 || G.weak.some((w) => w.e === e)) return;
      const d = Math.hypot(e.x - from.x, e.y - from.y);
      if (d < bd && Math.hypot(e.x, e.y) < viewR * 0.85) { bd = d; best = e; }
    });
    if (!best) return;
    addWeak(best, SK.weakLife() * 0.9);
    G.beams.push({ x1: from.x, y1: from.y, x2: best.x, y2: best.y, life: 0.18, max: 0.18, w: 3 });
  }
  // SWAT: tap an enemy shot in flight to pop it
  function shotAtScreen(sx, sy) {
    if (window.STICK) return null; // Tree's Company: no swatting (user, build #3)
    let best = null;
    let bd = Infinity;
    G.eshots.forEach((s) => {
      if (s.dead) return;
      const p = toScreen(s.x, s.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(32, s.r * VS() + 22) && d < bd) { bd = d; best = s; }
    });
    return best;
  }
  function swatShot(s) {
    s.dead = true;
    G.swats = (G.swats || 0) + 1;
    G.rings.push({ x: s.x, y: s.y, r: 4, maxR: 34, life: 0.25, max: 0.25, col: '#FFFFFF' });
    sparks(s.x, s.y, 8, '#FFB49C');
    addScore(30);
    if (hasMod('swatter')) zapNearest(s.x, s.y, 30 + ST() * 6, '#FFB49C');
    if (G.swats % 3 === 0) skillOre(1, s.x, s.y, 'SWAT! +1', '#FFFFFF');
    else addText(s.x, s.y - 18, 'SWAT!', '#FFFFFF', 14);
    SFX('hit');
    teachOnce('sitin_swat_taught', '<b>Tap enemy shots</b> to swat them.');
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
  // a part is worth venting now (overheated, or in the gold zone)
  function ventReady(i) {
    const p = G.slots[i] && G.slots[i].part;
    return !!(p && SK.heatOn() && !HEATLESS.includes(p.type) && (p.hot || (p.heat || 0) >= SK.ventSweet));
  }
  // TAP CUE: a bobbing arrow above a target, plus ripples when its PERFECT window is open
  // arrows that would sit on top of each other are drawn once per frame (the ripples still show)
  let cueAt = -1;
  const cueArrows = [];
  function tapCue(x, y, r, col, hot, arrow) {
    const k = wtx();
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


  // ---- New parts (2026-11-29): Boomerang, Resonator, Ricochet Gun, Acid Sprayer, Metronome, Railgun -------------
  const NEW_PARTS = ['boomer', 'reso', 'ricochet', 'acid', 'metro', 'rail'];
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
  // heads for the new parts (evolved: bigger, with gold trim)
  function drawNewHead(p, rec, shape, evo) {
    const t = p.type;
    const trim = evo ? P.gold : GFX.ink;
    const bp = beatPulse();
    if (evo) ctx.scale(1.15, 1.15);
    if (t === 'boomer') {
      shape(() => ctx.arc(-3, 0, 10, 0, TAU), GFX.metal);
      const n = evo ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const off = n === 2 ? (k ? 5 : -5) : 0;
        ctx.save(); ctx.translate(8 + rec * 0.3, off); ctx.rotate(p.fireT > 0 ? 0 : Math.sin(G.t * 3) * 0.2);
        shape(() => { ctx.moveTo(-6, -9); ctx.quadraticCurveTo(10, -6, 12, 0); ctx.quadraticCurveTo(10, 6, -6, 9); ctx.quadraticCurveTo(4, 0, -6, -9); }, '#E8EEF6');
        ctx.restore();
      }
    } else if (t === 'reso') {
      shape(() => ctx.arc(0, 0, 12, 0, TAU), GFX.metal);
      ctx.strokeStyle = '#C9A8FF'; ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, 3 + k * 3 + bp * 1.5, 0, TAU); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    } else if (t === 'ricochet') {
      shape(() => ctx.rect(2 + rec, -3.5, 18, 7), GFX.metalL);
      shape(() => ctx.arc(-2, 0, 10, 0, TAU), GFX.metal);
      ctx.strokeStyle = '#FFE08A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-2, 0, 5, 0.3, TAU - 0.3); ctx.stroke();
      ctx.beginPath(); ctx.arc(20 + rec, 0, 3, 0, TAU); ctx.fillStyle = '#FFE08A'; ctx.fill();
    } else if (t === 'acid') {
      shape(() => ctx.rect(4 + rec, -3, 16, 6), GFX.metalL);
      shape(() => ctx.arc(-4, 0, 11, 0, TAU), '#4E8A2E');
      ctx.beginPath(); ctx.arc(-6, -3, 3.5, 0, TAU); ctx.fillStyle = '#9BE15D'; ctx.fill();
      ctx.beginPath(); ctx.arc(-1, 3, 2.2, 0, TAU); ctx.fill();
    } else if (t === 'metro') {
      shape(() => { ctx.moveTo(-10, 10); ctx.lineTo(10, 10); ctx.lineTo(3, -11); ctx.lineTo(-3, -11); ctx.closePath(); }, GFX.metal);
      let ph = 0;
      try { ph = heardPhase(); } catch (e) { /* still */ }
      const sw = Math.sin((Math.floor((G.beatN || 0)) % 2 ? 1 : -1) * 0 + ph * Math.PI) * 0.6 * ((G.beatN || 0) % 2 ? 1 : -1);
      ctx.save(); ctx.translate(0, 8); ctx.rotate(sw);
      ctx.strokeStyle = trim === GFX.ink ? '#EAF2FF' : P.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -17); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -12, 3, 0, TAU); ctx.fillStyle = P.gold; ctx.fill();
      ctx.restore();
    } else if (t === 'rail') {
      shape(() => ctx.rect(-10, -8, 16, 16), GFX.metal);
      shape(() => ctx.rect(4 + rec, -6, 30, 3.5), GFX.metalL);
      shape(() => ctx.rect(4 + rec, 2.5, 30, 3.5), GFX.metalL);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(143,227,255,${0.5 + Math.sin(G.t * 9) * 0.3})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(6 + rec, 0); ctx.lineTo(32 + rec, 0); ctx.stroke();
      ctx.restore();
    }
    if (evo) { ctx.strokeStyle = P.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 14, -0.6, 0.6); ctx.stroke(); }
  }
  // acid-soaked enemies get a green ring
  function drawAcid() {
    G.enemies.forEach((e) => {
      if (!(e.acidUntil > G.t) || e.hp <= 0 || e.under) return;
      ctx.save(); ctx.globalAlpha = 0.7; ctx.strokeStyle = '#9BE15D'; ctx.lineWidth = 2.5 * Math.min(2, wtx()); ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.d.r + 5, G.t * 2, G.t * 2 + TAU); ctx.stroke(); ctx.restore();
    });
  }
  // ---- Rhythm specials: tap sequences, hold targets, slash lines ------------------------------------------
  // One at a time, every 5-8s. All of them judge against the beat clock (game seconds).
  const RH = {
    every: () => (G.chill ? rand(8, 11) : G.hz && G.hz.level ? rand(4.5, 7) : rand(6, 9)), // Normal leaves room to breathe between specials
    win: () => (G.chill ? 0.2 : 0.14) * (hasPerk('longsight') ? 1.25 : 1) * (hasMod('fork') ? 1.2 : 1), // PERFECT: within this of the beat
    ok: () => 0.3 // still a hit
  };
  function specialBusy() { return !!(G.seq || G.hold || G.slash || G.roll || G.echo); }
  // DRUM ROLL: a drum on an enemy; tap it as fast as you can before the ring runs out
  const ROLL_GOOD = () => (G.chill ? 8 : 12);
  // big tap targets go on enemies well inside the screen (clear of the HUD, edge arrows and Overdrive button)
  function inSafeView(e) { const p = toScreen(e.x, e.y); return p.x > 70 && p.x < innerWidth - 70 && p.y > 170 && p.y < innerHeight - 180; }
  function startRoll() {
    G.rhFlash = 1; try { window.RigMusic.fill(); } catch (e) { /* no music */ }
    const pool = G.enemies.filter((e) => e.hp > 0 && !e.under && !e.d.crate && !e.d.egg && e.spawnT > 0.5 && inSafeView(e));
    if (!pool.length) return;
    pool.sort((a, b) => b.maxHp - a.maxHp);
    const life = Math.max(2.4, beatLenG() * 6);
    G.roll = { e: pool[0], x: pool[0].x, y: pool[0].y, t: 0, life, taps: 0, kick: 0 };
    teachOnce('sitin_roll_taught', '<b>Tap the drum fast!</b>');
  }
  function rollAtScreen(sx, sy) {
    const rl = G.roll;
    if (!rl) return null;
    const p = toScreen(rl.x, rl.y);
    return Math.hypot(p.x - sx, p.y - sy) < Math.max(56, rl.e.d.r * VS() + 30) ? rl : null;
  }
  function rollTap(rl) {
    rl.taps++;
    rl.kick = 1;
    if (rl.e.hp > 0) hitEnemy(rl.e, rhythmDmg(0.14));
    sparks(rl.x + rand(-10, 10), rl.y + rand(-10, 10), 3, rl.taps >= ROLL_GOOD() ? P.gold : '#FFB070');
    SFX('click');
  }
  function endRoll() {
    const rl = G.roll;
    G.roll = null;
    if (!rl) return;
    if (rl.taps >= ROLL_GOOD()) {
      addText(rl.x, rl.y - 34, `DRUM ROLL ×${rl.taps}`, P.gold, 18);
      perfectTap(rl.x, rl.y);
      G.enemies.forEach((o) => { if (o.hp > 0 && !o.under && Math.hypot(o.x - rl.x, o.y - rl.y) < 120) hitEnemy(o, rhythmDmg(0.9), true); });
      addScore(40 * rl.taps); SFX('crit'); G.shake = Math.max(G.shake, 4);
    } else if (rl.taps) { addText(rl.x, rl.y - 30, `×${rl.taps}`, P.soft, 14); addScore(20 * rl.taps); }
    else { addText(rl.x, rl.y - 30, 'MISS', P.soft, 13); feverMiss(); }
  }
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
    if (G.tut || !G.weak) return;
    G.rhT = (G.rhT === undefined ? 6 : G.rhT) - dt;
    if (G.rhT <= 0 && !specialBusy()) {
      G.rhT = RH.every() * (G.event === 'rush' ? 0.5 : 1);
      const kinds = ['seq']; // Tree's Company: 1-2-3-4 only (user, build #3: the other specials made the screen hard to read)
      if (false && G.enemies.some((e) => e.hp > 0 && !e.under && e.spawnT > 0.5 && (e.maxHp >= 90 || e.d.boss) && Math.hypot(e.x, e.y) < viewR * 0.8)) kinds.push('hold');
      if (false && slashPick()) kinds.push('slash');
      // the player's favourites (holds, drum rolls, slashes) come up twice as often as tap sequences.
      // Echo is off: too much going on to hear a call and answer it (user, PC build #8). startEcho still works.
      if (kinds.includes('hold')) kinds.push('hold');
      if (kinds.includes('slash')) kinds.push('slash');
      const k = pick(kinds);
      if (k === 'seq') startSeq();
      else if (k === 'echo') startEcho();
      else if (k === 'roll') startRoll();
      else if (k === 'hold') startHold();
      else startSlash();
    }
    // tap sequence: notes that pass their beat untapped are misses
    if (G.seq) {
      const sq = G.seq;
      const n = sq.notes[sq.i];
      if (n && RT() > n.at + RH.ok()) { n.res = 'miss'; feverMiss(); sq.i++; sq.clean = false; addText(n.x, n.y - 16, 'MISS', P.soft, 13); }
      if (sq.i >= sq.notes.length) {
        if (sq.clean) { addText(0, -HULL_R - 70, 'FULL COMBO!', P.gold, 20); chainBlast(0, 0, hasMod('encore') ? 10 : 6, rhythmDmg(1.6)); addScore(400); SFX('crit'); G.shake = Math.max(G.shake, 5); }
        G.seq = null;
      }
    }
    if (G.echo) updateEcho(dt);
    // hold target: lives until pressed (or its enemy dies); once pressed it fills toward a beat
    if (G.hold) {
      const h = G.hold;
      h.t += dt;
      if (h.e.hp <= 0 || h.e.under || (!h.down && h.t > h.life)) { G.hold = null; }
      else if (h.down && RT() > h.fullAt + RH.ok() * 2) holdRelease(false); // held too long: it fizzles
    }
    // drum roll: follows its enemy (stays put if it dies) and ends when the ring runs out
    if (G.roll) {
      const rl = G.roll;
      rl.t += dt;
      rl.kick = Math.max(0, rl.kick - dt * 8);
      if (rl.e.hp > 0) { rl.x = rl.e.x; rl.y = rl.e.y; }
      if (rl.t >= rl.life || (rl.e.hp <= 0 && rl.t > 0.4 && !rl.taps)) endRoll();
    }
    // slash line: follows its two anchor enemies
    if (G.slash) {
      const sl = G.slash;
      sl.t += dt;
      if (sl.a.hp > 0) { sl.ax = sl.a.x; sl.ay = sl.a.y; }
      if (sl.b.hp > 0) { sl.bx = sl.b.x; sl.by = sl.b.y; }
      if (sl.t > sl.life) G.slash = null;
    }
  }
  // ECHO: call and response. The rig plays a short rhythm on a teal pad (woodblock + flashes), then you tap it back
  // on the next bar. A mini 4-count timeline under the pad shows the pattern. Normal adds an approach ring; Challenge is by ear.
  const ECHO_PATS = [[0, 1, 2, 3], [0, 1, 2], [0, 2, 3], [0, 1, 3], [0, 1.5, 2], [0, 0.5, 1, 2], [0, 1, 1.5, 2], [0, 2, 2.5, 3], [0, 1.5, 3]];
  const ECHO_COL = '#5FE3FF';
  function startEcho() {
    G.rhFlash = 1; try { window.RigMusic.fill(); } catch (e) { /* no music */ }
    let bl = 0.5; try { bl = window.RigMusic.beatLen(); } catch (e) { /* default */ }
    const unit = bl < 0.36 ? 2 : 1; // fast songs: count in half time
    const cnt = bl * unit; // one count of the 4-count phrase
    const hard = !!(G.hz && G.hz.level);
    // Normal: whole counts only and simpler shapes; Challenge: everything (off-beats when the tempo allows)
    const pats = ECHO_PATS.filter((pt) => (hard ? cnt >= 0.42 : pt.length <= 3) || pt.every((v) => v % 1 === 0)).filter((pt) => hard || pt.every((v) => v % 1 === 0));
    const pat = pick(pats);
    const call0 = barAt(1.0);
    const resp0 = call0 + 4 * cnt;
    const R = Math.min(viewR * 0.6, 270);
    let x = R * 0.8; let y = 0;
    for (let k = 0; k < 14; k++) {
      const a = rand(0, TAU); const p = toScreen(Math.cos(a) * R, Math.sin(a) * R);
      if (p.x > 90 && p.x < innerWidth - 90 && p.y > 200 && p.y < innerHeight - 220) { x = Math.cos(a) * R; y = Math.sin(a) * R; break; }
    }
    G.echo = { x, y, pat, cnt, call0, resp0, calls: pat.map((v) => call0 + v * cnt), ci: 0, sched: 0, notes: pat.map((v) => ({ at: resp0 + v * cnt, v, res: null })), clean: true, flash: 0, kick: 0 };
    teachOnce('sitin_echo_taught', '<b>Listen, then tap it back.</b>');
  }
  function updateEcho(dt) {
    const ec = G.echo;
    ec.flash = Math.max(0, ec.flash - dt * 4);
    ec.kick = Math.max(0, ec.kick - dt * 8);
    let mnow = RT(); try { mnow = window.RigMusic.now(); } catch (e) { /* no clock */ }
    while (ec.sched < ec.calls.length && ec.calls[ec.sched] - mnow < 0.15) { try { window.RigMusic.block(ec.calls[ec.sched], ec.pat[ec.sched] === 0); } catch (e) { /* silent */ } ec.sched++; }
    while (ec.ci < ec.calls.length && RT() >= ec.calls[ec.ci]) {
      ec.ci++; ec.flash = 1;
      G.rings.push({ x: ec.x, y: ec.y, r: 20, maxR: 64, life: 0.35, max: 0.35, col: ECHO_COL });
    }
    ec.notes.forEach((n) => {
      if (!n.res && RT() > n.at + RH.ok() * 1.3) { n.res = 'miss'; ec.clean = false; feverMiss(); addText(ec.x, ec.y - 40, 'MISS', P.soft, 13); }
    });
    if (ec.notes.every((n) => n.res)) {
      if (ec.clean) {
        addText(ec.x, ec.y - 48, 'ECHO!', ECHO_COL, 22);
        chainBlast(ec.x, ec.y, 5 + ec.notes.length, rhythmDmg(1.5));
        G.rings.push({ x: ec.x, y: ec.y, r: 20, maxR: 150, life: 0.5, max: 0.5, col: ECHO_COL });
        addScore(120 * ec.notes.length); SFX('crit'); G.shake = Math.max(G.shake, 5);
      }
      G.echo = null;
    }
  }
  function echoAtScreen(sx, sy) {
    const ec = G.echo;
    if (!ec) return null;
    const p = toScreen(ec.x, ec.y);
    return Math.hypot(p.x - sx, p.y - sy) < Math.max(56, 34 * wtx() * VS() + 26) ? ec : null;
  }
  function hitEcho(ec) {
    const t = tapT();
    ec.kick = 1;
    if (t < ec.resp0 - RH.ok()) { SFX('click'); return true; } // still the rig's turn: listen
    let best = null; let bo = 1e9;
    ec.notes.forEach((n) => { if (!n.res && Math.abs(t - n.at) < bo) { bo = Math.abs(t - n.at); best = n; } });
    const easy = !(G.hz && G.hz.level);
    if (!best || bo > RH.ok() * (easy ? 1.3 : 1)) { SFX('click'); return true; } // stray taps don't count against you
    const perfect = bo <= RH.win() * (easy ? 1.5 : 1.2);
    rhGrade(perfect);
    best.res = perfect ? 'perfect' : 'hit';
    if (!perfect) ec.clean = false;
    G.rings.push({ x: ec.x, y: ec.y, r: 10, maxR: perfect ? 80 : 50, life: 0.3, max: 0.3, col: perfect ? P.gold : RW });
    sparks(ec.x, ec.y, perfect ? 12 : 6, ECHO_COL);
    zapNearest(ec.x, ec.y, rhythmDmg(perfect ? 1.4 : 0.9), ECHO_COL);
    addScore(perfect ? 100 : 40);
    skillOre(perfect ? 2 : 1, ec.x, ec.y, perfect ? 'PERFECT!' : 'HIT', perfect ? P.gold : RW);
    if (perfect) perfectTap(ec.x, ec.y);
    SFX(perfect ? 'crit' : 'hit');
    return true;
  }
  function drawEcho(k) {
    const ec = G.echo;
    if (!ec) return;
    const now = RT();
    const resp = now >= ec.resp0 - ec.cnt * 0.5;
    const r = 30 * k * (1 + ec.kick * 0.1 + ec.flash * 0.12);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ec.x, ec.y, r * 2, '95,227,255', 0.25 + ec.flash * 0.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath(); ctx.arc(ec.x, ec.y, r, 0, TAU);
    ctx.fillStyle = ec.flash > 0.05 ? `rgba(95,227,255,${0.25 + ec.flash * 0.6})` : (INK_STYLE ? '#2A2420' : '#0B2547'); ctx.fill();
    ctx.lineWidth = 4 * k; ctx.strokeStyle = ECHO_COL; ctx.stroke();
    // inside: sound waves while listening, a solid tap dot when it's your turn
    ctx.strokeStyle = resp ? P.gold : ECHO_COL; ctx.fillStyle = resp ? P.gold : ECHO_COL; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
    if (!resp) {
      for (let j = 1; j <= 3; j++) { ctx.globalAlpha = 0.4 + 0.2 * j * (0.5 + ec.flash * 0.5); ctx.beginPath(); ctx.arc(ec.x - r * 0.35, ec.y, r * 0.2 * j, -0.7, 0.7); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(ec.x - r * 0.42, ec.y, r * 0.1, 0, TAU); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(ec.x, ec.y, r * 0.32, 0, TAU); ctx.fill(); }
    // the 4-count timeline under the pad: ticks on each count, a dot per note, and a playhead
    const w = 110 * k; const x0 = ec.x - w / 2; const ty = ec.y + r + 16 * k;
    const ph0 = resp ? ec.resp0 : ec.call0;
    const head = clamp((now - ph0) / (4 * ec.cnt), 0, 1);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = 'rgba(234,242,255,0.55)'; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.moveTo(x0, ty); ctx.lineTo(x0 + w, ty); ctx.stroke();
    for (let c = 0; c <= 4; c++) { ctx.beginPath(); ctx.moveTo(x0 + (w * c) / 4, ty - (c % 4 ? 4 : 7) * k); ctx.lineTo(x0 + (w * c) / 4, ty + (c % 4 ? 4 : 7) * k); ctx.stroke(); }
    ec.pat.forEach((v, i) => {
      const nx = x0 + (w * v) / 4;
      const n = ec.notes[i];
      const lit = resp ? !!n.res : i < ec.ci;
      ctx.beginPath(); ctx.arc(nx, ty, (lit ? 6 : 5) * k, 0, TAU);
      ctx.fillStyle = !lit ? 'rgba(11,37,71,0.9)' : n.res === 'miss' ? P.danger : resp ? P.gold : ECHO_COL;
      ctx.fill(); ctx.lineWidth = 2 * k; ctx.strokeStyle = resp ? P.gold : ECHO_COL; ctx.stroke();
    });
    if (now >= ph0) { ctx.strokeStyle = RW; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(x0 + w * head, ty - 10 * k); ctx.lineTo(x0 + w * head, ty + 10 * k); ctx.stroke(); }
    // Normal: an approach ring for the next note (Challenge plays it by ear and the timeline)
    if (resp && !(G.hz && G.hz.level)) {
      const n = ec.notes.find((q) => !q.res);
      if (n) {
        const until = n.at - now; const lead = ec.cnt * 1.2;
        if (until < lead && until > -0.05) { const u = clamp(1 - until / lead, 0, 1); ctx.globalAlpha = 0.85; ctx.strokeStyle = RW; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(ec.x, ec.y, r * (1 + 1.6 * (1 - u)), 0, TAU); ctx.stroke(); }
      }
    }
    ctx.restore();
    if (resp) tapCue(ec.x, ec.y, r, P.gold, ec.notes.some((n) => !n.res && Math.abs(n.at - now) <= RH.win() * 1.5), true);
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
    const R = Math.min(viewR * 0.55, 250);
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
      addText(n.x, n.y - 16, tapT() < n.at ? 'TOO EARLY' : 'LATE', P.danger, 13); SFX('click');
      return true;
    }
    const perfect = off <= RH.win();
    rhGrade(perfect);
    n.res = perfect ? 'perfect' : 'hit';
    if (!perfect) sq.clean = false;
    G.rings.push({ x: n.x, y: n.y, r: 8, maxR: perfect ? 70 : 46, life: 0.3, max: 0.3, col: perfect ? P.gold : RW });
    sparks(n.x, n.y, perfect ? 12 : 6, P.gold);
    zapNearest(n.x, n.y, rhythmDmg(perfect ? 1.5 : 1), P.gold);
    addScore(perfect ? 100 : 40);
    skillOre(perfect ? 2 : 1, n.x, n.y, perfect ? 'PERFECT!' : tapT() < n.at ? 'EARLY' : 'LATE', perfect ? P.gold : RW); // tells you which way to adjust
    if (perfect) perfectTap(n.x, n.y);
    SFX(perfect ? 'crit' : 'hit');
    return true;
  }
  // HOLD TARGET: press, keep holding while the ring fills, let go on the beat when it's full
  function startHold() {
    G.rhFlash = 1; try { window.RigMusic.fill(); } catch (e) { /* no music */ }
    const pool = G.enemies.filter((e) => e.hp > 0 && !e.under && e.spawnT > 0.5 && (e.maxHp >= 90 || e.d.boss) && Math.hypot(e.x, e.y) < viewR * 0.8 && inSafeView(e));
    if (!pool.length) return;
    pool.sort((a, b) => b.maxHp - a.maxHp);
    G.hold = { e: pool[0], t: 0, life: G.chill ? 5.5 : 4.5, down: false, at0: 0, fullAt: 0 };
    teachOnce('sitin_hold_taught', '<b>Hold the blue ring.</b> Let go when full.');
  }
  function holdAtScreen(sx, sy) {
    const h = G.hold;
    if (!h || h.down) return null;
    const p = toScreen(h.e.x, h.e.y);
    return Math.hypot(p.x - sx, p.y - sy) < Math.max(48, h.e.d.r * VS() + 24) ? h : null;
  }
  function holdPress(h) {
    h.down = true;
    h.at0 = tapT();
    // full on a strong beat (1 or 3 of the bar) about two beats from now; Drill Bit keeps the quick next beat
    h.fullAt = hasMod('drillbit') ? beatAt(beatLenG() * 0.9) : halfBarAt(beatLenG() * 1.6);
    SFX('deploy');
  }
  function holdRelease(fizzle) {
    const h = G.hold;
    if (!h || !h.down) return;
    G.hold = null;
    const e = h.e;
    if (fizzle || e.hp <= 0) { addText(e.x, e.y - 20, 'FIZZLE', P.soft, 13); feverMiss(); SFX('click'); return; }
    const off = tapT() - h.fullAt;
    const fill = (tapT() - h.at0) / Math.max(0.01, h.fullAt - h.at0);
    if (fill < 0.6) { addText(e.x, e.y - 20, 'TOO SOON', P.soft, 13); feverMiss(); SFX('click'); return; }
    learnTiming(off);
    const perfect = Math.abs(off) <= RH.win() * 1.2;
    rhGrade(perfect);
    const good = perfect || Math.abs(off) <= RH.ok() || fill >= 0.85;
    const k = (perfect ? 1 : good ? 0.6 : 0.3) * (hasMod('drillbit') ? 1.3 : 1);
    const dmg = e.d.boss ? e.maxHp * (perfect ? 0.1 : 0.05) * k : Math.max(rhythmDmg(3) * k, e.maxHp * 1.2 * k);
    G.beams.push({ x1: 0, y1: 0, x2: e.x, y2: e.y, life: 0.3, max: 0.3, w: perfect ? 14 : 9, col: '#8FE3FF' });
    G.rings.push({ x: e.x, y: e.y, r: 10, maxR: perfect ? 110 : 70, life: 0.4, max: 0.4, col: perfect ? P.gold : '#8FE3FF' });
    sparks(e.x, e.y, perfect ? 22 : 12, '#8FE3FF');
    if (!e.d.boss && e.hp > dmg) { e.state = 'stun'; e.stateT = 1; }
    hitEnemy(e, dmg, true);
    G.shake = Math.max(G.shake, perfect ? 8 : 4);
    G.hitStop = Math.max(G.hitStop, perfect ? 0.07 : 0.03);
    addScore(perfect ? 250 : 100);
    skillOre(perfect ? 4 : 2, e.x, e.y, perfect ? 'PERFECT DRILL!' : off < 0 ? 'DRILL! · EARLY' : 'DRILL! · LATE', perfect ? P.gold : '#8FE3FF');
    if (perfect) perfectTap(e.x, e.y);
    SFX(perfect ? 'crit' : 'explode');
  }
  // SLASH LINE: a dotted line through a group of enemies; swipe across it
  function slashPick() {
    const need = G.chill ? 2 : 3;
    const live = G.enemies.filter((e) => e.hp > 0 && !e.under && !e.latched && !e.d.crate && !e.d.boss && e.spawnT > 0.5 && Math.hypot(e.x, e.y) < viewR * 0.8 && Math.hypot(e.x, e.y) > HULL_R + 60);
    let best = null;
    live.forEach((e0) => {
      const grp = live.filter((o) => Math.hypot(o.x - e0.x, o.y - e0.y) < 170);
      if (grp.length < need) return;
      let pair = null;
      let pd = 0;
      grp.forEach((a) => grp.forEach((b) => { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > pd) { pd = d; pair = [a, b]; } }));
      if (pair && pd > 50 && (!best || grp.length > best.n)) best = { n: grp.length, a: pair[0], b: pair[1] };
    });
    return best;
  }
  function startSlash() {
    G.rhFlash = 1; try { window.RigMusic.fill(); } catch (e) { /* no music */ }
    const b = slashPick();
    if (!b) return;
    G.slash = { a: b.a, b: b.b, ax: b.a.x, ay: b.a.y, bx: b.b.x, by: b.b.y, t: 0, life: G.chill ? 5.5 : 4.5 };
    teachOnce('sitin_slash_taught', '<b>Swipe across the line.</b>');
  }
  function slashEnds() {
    const sl = G.slash;
    const dx = sl.bx - sl.ax;
    const dy = sl.by - sl.ay;
    const L = Math.hypot(dx, dy) || 1;
    const ext = Math.max(80, (200 / VS() - L) / 2); // at least ~200px long on screen, easy to swipe across
    const ex = (dx / L) * ext;
    const ey = (dy / L) * ext;
    return [sl.ax - ex, sl.ay - ey, sl.bx + ex, sl.by + ey];
  }
  const segX = (a, b, c, d) => { // do segments ab and cd cross?
    const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  function trySlash(path) {
    const sl = G.slash;
    if (!sl || path.length < 2) return false;
    const [x1, y1, x2, y2] = slashEnds();
    const A = toScreen(x1, y1);
    const B = toScreen(x2, y2);
    let crossed = false;
    for (let k = 1; k < path.length && !crossed; k++) crossed = segX(A, B, path[k - 1], path[k]);
    if (!crossed) return false;
    G.slash = null;
    // judged on the song's real beats (half-beats on slow songs left no room to miss: the window was wider than the gap)
    const sOff = beatSigned(tapT());
    const off = Math.abs(sOff);
    const perfect = off <= RH.win() * 1.1;
    rhGrade(perfect);
    if (off < beatLenS() * 0.3) learnTiming(sOff); // far from any beat could be either side, so it doesn't teach
    let n = 0;
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.under) return;
      if (segDist(e.x, e.y, x1, y1, x2, y2) > e.d.r + 24) return;
      n++;
      const dmg = (e.d.boss ? e.maxHp * 0.03 : Math.max(rhythmDmg(1.2), e.maxHp * (perfect ? 1 : 0.6))) * (hasMod('edge') ? 2 : 1);
      hitEnemy(e, dmg, true);
      sparks(e.x, e.y, 8, '#FFFFFF');
    });
    G.beams.push({ x1, y1, x2, y2, life: 0.25, max: 0.25, w: perfect ? 10 : 6, col: RW });
    G.shake = Math.max(G.shake, 5);
    addScore((perfect ? 80 : 40) * n);
    skillOre(perfect ? 3 : 1, (x1 + x2) / 2, (y1 + y2) / 2, perfect ? `PERFECT SLASH ×${n}` : `SLASH ×${n} · ${sOff < 0 ? 'EARLY' : 'LATE'}`, perfect ? P.gold : RW);
    if (perfect) perfectTap((x1 + x2) / 2, (y1 + y2) / 2);
    SFX(perfect ? 'crit' : 'explode');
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
        ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, TAU); ctx.fillStyle = INK_STYLE ? '#2A2420' : '#0B2547'; ctx.fill();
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
    drawEcho(k);
    // drum roll: an orange drum with a shrinking time ring and the tap count
    if (G.roll) {
      const rl = G.roll;
      const good = rl.taps >= ROLL_GOOD();
      const r = Math.max(30, rl.e.d.r * 1.1) * k * (1 + rl.kick * 0.12);
      const left = clamp(1 - rl.t / rl.life, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(rl.x, rl.y, r * 1.9, good ? '255,214,107' : '255,150,70', 0.35 + rl.kick * 0.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath(); ctx.arc(rl.x, rl.y, r, 0, TAU);
      ctx.fillStyle = INK_STYLE ? 'rgba(250,236,214,0.95)' : 'rgba(20,32,60,0.94)'; ctx.fill();
      ctx.lineWidth = 9 * k; ctx.strokeStyle = GFX.ink; ctx.stroke();
      ctx.lineWidth = 5 * k; ctx.strokeStyle = good ? P.gold : '#FF9A4A';
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(rl.x, rl.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * left); ctx.stroke();
      // drum skin: two crossed sticks, then the count
      ctx.lineWidth = 3 * k; ctx.strokeStyle = good ? 'rgba(255,214,107,0.45)' : 'rgba(255,176,112,0.45)';
      [-1, 1].forEach((sd) => { ctx.beginPath(); ctx.moveTo(rl.x - r * 0.55 * sd, rl.y - r * 0.55); ctx.lineTo(rl.x + r * 0.35 * sd, rl.y + r * 0.35); ctx.stroke(); });
      ctx.font = `700 ${Math.round((rl.taps ? 20 : 15) * k)}px 'Big Shoulders Stencil Display', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4 * k; ctx.strokeStyle = GFX.ink;
      const lbl = rl.taps ? String(rl.taps) : 'TAP!';
      ctx.strokeText(lbl, rl.x, rl.y + 1); ctx.fillStyle = good ? P.gold : '#FFFFFF'; ctx.fillText(lbl, rl.x, rl.y + 1);
      ctx.restore();
      tapCue(rl.x, rl.y, r, good ? P.gold : '#FF9A4A', true, !rl.taps);
    }
    // hold target
    if (G.hold) {
      const h = G.hold;
      const e = h.e;
      const r = Math.max(26, e.d.r * 1.05) * k;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 9 * k; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(143,227,255,0.45)'; ctx.lineWidth = 5 * k; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, TAU); ctx.stroke();
      if (h.down) {
        const fill = clamp((RT() - h.at0) / Math.max(0.01, h.fullAt - h.at0), 0, 1.2);
        const full = fill >= 1;
        ctx.strokeStyle = full ? P.gold : '#8FE3FF'; ctx.lineWidth = 6 * k;
        ctx.beginPath(); ctx.arc(e.x, e.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, fill)); ctx.stroke();
        if (full) { ctx.globalCompositeOperation = 'lighter'; glow(e.x, e.y, r * 2, '255,214,107', 0.5); }
        ctx.restore();
        tapCue(e.x, e.y, r, P.gold, Math.abs(RT() - h.fullAt) <= RH.win() * 1.5, false);
      } else {
        ctx.fillStyle = '#8FE3FF';
        ctx.font = `700 ${Math.round(13 * k)}px 'Big Shoulders Stencil Display', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3 * k; ctx.strokeStyle = GFX.ink; ctx.strokeText('HOLD', e.x, e.y + r + 14 * k); ctx.fillText('HOLD', e.x, e.y + r + 14 * k);
        ctx.restore();
        tapCue(e.x, e.y, r, '#8FE3FF', true, true);
      }
    }
    // slash line
    if (G.slash) {
      const [x1, y1, x2, y2] = slashEnds();
      const blink = G.slash.life - G.slash.t < 0.8 && Math.sin(G.t * 28) < 0;
      if (!blink) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = GFX.ink; ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([10 * k, 8 * k]); ctx.lineDashOffset = -G.t * 60;
        ctx.strokeStyle = RW; ctx.lineWidth = 3.5 * k * (1 + 0.25 * beatPulse()); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
        // the line flashes gold on every beat: swipe on the flash for PERFECT
        const gp = gridPulse();
        if (gp > 0.05) { ctx.globalAlpha = gp; ctx.strokeStyle = P.gold; ctx.lineWidth = 5 * k; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1; }
        // scissor ends
        [[x1, y1], [x2, y2]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 6 * k, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2 * k; ctx.stroke(); });
        ctx.restore();
      }
    }
  }
  const weakWin = () => Math.max(0.16, RH.win() * 1.4); // ± seconds around the beat that count as PERFECT
  function hitWeak(w) {
    const i = G.weak.indexOf(w);
    if (i < 0) return false;
    G.weak.splice(i, 1);
    const e = w.e;
    const off = w.at != null ? tapT() - w.at : w.t - SK.weakPerfect() * w.life; // seconds from the beat the rings meet on
    learnTiming(off);
    const perfect = Math.abs(off) <= weakWin();
    rhGrade(perfect);
    G.weakStreak = (G.weakStreak || 0) + 1;
    G.weakHits = (G.weakHits || 0) + 1;
    const dmg = (e.d.boss ? e.maxHp * (perfect ? 0.08 : 0.04) : Math.max(30, e.maxHp * (perfect ? 0.9 : 0.5))) * (hasMod('hollow') ? 1.5 : 1);
    const x = e.x + w.ox;
    const y = e.y + w.oy;
    G.rings.push({ x, y, r: 6, maxR: perfect ? 80 : 50, life: 0.35, max: 0.35, col: P.gold });
    sparks(x, y, perfect ? 16 : 9, P.gold);
    if (!e.d.boss && e.hp > dmg) { e.state = 'stun'; e.stateT = perfect ? 0.8 : 0.4; }
    hitEnemy(e, dmg, true);
    addScore((perfect ? 120 : 60) * Math.min(5, G.weakStreak));
    skillOre(perfect ? 3 : 1, x, y, perfect ? `PERFECT!${G.weakStreak > 1 ? ` ×${G.weakStreak}` : ''}` : off < 0 ? 'EARLY' : 'LATE', P.gold);
    if (perfect) { G.hitStop = Math.max(G.hitStop, 0.05); perfectTap(x, y); chainWeak(e); if (hasMod('chain2')) chainWeak(e); }
    SFX(perfect ? 'crit' : 'hit');
    return true;
  }
  // ---- Meteor Shower (wave event) ----
  const MET_FALL = 1.5; // seconds from the ring appearing to impact
  function updateMeteors(dt) {
    if (G.event === 'meteor') {
      G.metT -= dt;
      if (G.metT <= 0) {
        G.metT = rand(1.3, 2.2);
        const live = G.enemies.filter((e) => e.hp > 0 && !e.under && !e.d.crate && Math.hypot(e.x, e.y) < viewR * 0.7 && Math.hypot(e.x, e.y) > HULL_R + 60);
        let x; let y;
        if (live.length) { const e = live[Math.floor(Math.random() * live.length)]; x = e.x + rand(-30, 30); y = e.y + rand(-30, 30); }
        else { const a = rand(0, TAU); const r = rand(200, 360); x = Math.cos(a) * r; y = Math.sin(a) * r; }
        G.meteors.push({ x, y, t: MET_FALL, id: G.uid++ });
        teachOnce('sitin_meteor_taught', '<b>Tap a meteor ring</b> for a big blast.');
      }
    }
    G.meteors.forEach((m) => { m.t -= dt; if (m.t <= 0 && !m.done) meteorImpact(m, false); });
    G.meteors = G.meteors.filter((m) => !m.done);
  }
  function meteorImpact(m, tapped) {
    m.done = true;
    const R = tapped ? 135 : 95;
    const dmg = rhythmDmg(tapped ? 1.6 : 1);
    G.enemies.forEach((e) => { if (e.hp > 0 && !e.under && Math.hypot(e.x - m.x, e.y - m.y) < R + e.d.r) hitEnemy(e, dmg, tapped); });
    G.fx.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.3, max: 0.3, kind: 'flash', size: R * 1.2 });
    G.rings.push({ x: m.x, y: m.y, r: 10, maxR: R, life: 0.35, max: 0.35, col: tapped ? P.gold : '#FF9A3C' });
    sparks(m.x, m.y, tapped ? 18 : 10, tapped ? P.gold : '#FF9A3C');
    smoke(m.x, m.y, 4);
    G.shake = Math.max(G.shake, tapped ? 7 : 4);
    SFX(tapped ? 'crit' : 'hit');
    if (tapped) {
      gainOre(3);
      addScore(50);
      addText(m.x, m.y - 30, 'SMASH! +3 ore', P.gold, 17);
      G.hitStop = Math.max(G.hitStop || 0, 0.05);
    }
  }
  function meteorAtScreen(sx, sy) {
    let best = null; let bd = Infinity;
    (G.meteors || []).forEach((m) => {
      if (m.done || m.t > MET_FALL - 0.25) return; // a short grace period so a brand-new ring can't be hit by accident
      const p = toScreen(m.x, m.y); const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(48, 70 * VS()) && d < bd) { bd = d; best = m; }
    });
    return best;
  }
  function drawMeteors() {
    const k = wtx();
    G.meteors.forEach((m) => {
      const u = 1 - m.t / MET_FALL; // 0 -> 1 as it falls
      // landing ring: dashed and closing in, with a filling core
      ctx.save();
      ctx.strokeStyle = '#FF9A3C'; ctx.lineWidth = 2.5 * k; ctx.setLineDash([8 * k, 6 * k]); ctx.lineDashOffset = -G.t * 40;
      ctx.globalAlpha = 0.5 + u * 0.5;
      ctx.beginPath(); ctx.arc(m.x, m.y, 95 * (1.25 - u * 0.25), 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,154,60,0.16)'; ctx.beginPath(); ctx.arc(m.x, m.y, 95 * u, 0, TAU); ctx.fill();
      ctx.restore();
      if (G.state === 'playing' && m.t < MET_FALL - 0.25) tapCue(m.x, m.y, 30, P.gold, u > 0.55, false);
      // the meteor streaks in from the top-right with a glowing tail
      const far = (1 - u) * 620;
      const hx = m.x + 0.53 * far; const hy = m.y - 0.85 * far;
      const tl = 140;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(hx, hy, hx + 0.53 * tl, hy - 0.85 * tl);
      g.addColorStop(0, 'rgba(255,220,140,0.9)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.strokeStyle = g; ctx.lineCap = 'round'; ctx.lineWidth = 12 * k;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 0.53 * tl, hy - 0.85 * tl); ctx.stroke();
      glow(hx, hy, 34 * k, '255,170,80', 0.7);
      ctx.restore();
      ctx.fillStyle = '#5C3A21'; ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(hx, hy, 11 * k, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFB060'; ctx.beginPath(); ctx.arc(hx - 3 * k, hy + 3 * k, 5 * k, 0, TAU); ctx.fill();
    });
  }
  function markAtScreen(sx, sy) {
    if (window.STICK) return null; // Tree's Company: no parrying (user, build #3)
    let best = null;
    let bd = Infinity;
    G.marks.forEach((m) => {
      if (!m.hit || !m.onDone || m.fumbled) return;
      const mx = m.line ? m.x2 : m.x;
      const my = m.line ? m.y2 : m.y;
      const p = toScreen(mx, my);
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(44, (m.r || 30) * VS() + 18) && d < bd) { bd = d; best = m; }
    });
    return best;
  }
  function parry(m) {
    const u = 1 - m.life / m.max;
    const mx = m.line ? m.x2 : m.x;
    const my = m.line ? m.y2 : m.y;
    if (u < SK.parryOpen()) { // too early: this one can't be parried now
      m.fumbled = true;
      feverMiss();
      addText(mx, my - 18, 'TOO EARLY', P.danger, 14);
      SFX('click');
      return true;
    }
    const perfect = u >= SK.parryPerfect();
    rhGrade(perfect);
    if (perfect) perfectTap(mx, my);
    m.onDone = null;
    m.life = 0;
    G.parries = (G.parries || 0) + 1;
    G.rings.push({ x: mx, y: my, r: 8, maxR: perfect ? 90 : 60, life: 0.35, max: 0.35, col: perfect ? P.gold : P.cool });
    sparks(mx, my, 12, perfect ? P.gold : P.cool);
    const src = m.hit;
    if (perfect && src && src.hp > 0) {
      G.beams.push({ x1: mx, y1: my, x2: src.x, y2: src.y, life: 0.2, max: 0.2, w: 7 });
      hitEnemy(src, src.d.boss ? src.maxHp * 0.03 : Math.max(40, src.maxHp * 0.6), true);
    }
    addScore(perfect ? 150 : 60);
    skillOre(perfect ? 4 : 2, mx, my, perfect ? 'PERFECT PARRY!' : 'BLOCKED', perfect ? P.gold : P.cool);
    SFX(perfect ? 'crit' : 'deploy');
    return true;
  }
  function ventAt(i) {
    const p = G.slots[i] && G.slots[i].part;
    if (!p || !SK.heatOn() || HEATLESS.includes(p.type)) return false;
    const w = slotWorld(i);
    if (p.hot) { p.heat = 0; p.hot = false; addText(w.x, w.y - 26, 'VENTED', P.cool, 14); smoke(w.x, w.y, 5); SFX('deploy'); return true; }
    if ((p.heat || 0) >= SK.ventSweet) {
      p.heat = 0; p.ventT = 4;
      perfectTap(w.x, w.y);
      G.rings.push({ x: w.x, y: w.y, r: 8, maxR: 60, life: 0.35, max: 0.35, col: P.gold });
      skillOre(1, w.x, w.y, 'PERFECT VENT!', P.gold);
      addScore(80);
      SFX('crit');
      return true;
    }
    return false; // not ready yet: the tap falls through (no penalty)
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
    // guns ready to vent: the same arrow + ripples as every other target (drawn upright, in world space)
    G.slots.forEach((sl, i) => {
      if (!ventReady(i)) return;
      const w = slotWorld(i);
      tapCue(w.x, w.y, 30, sl.part.hot ? P.danger : P.gold, true, true);
    });
    // weak-spot reticles: an outer ring closes in on the inner one; when they meet it's PERFECT
    G.weak.forEach((w) => {
      const e = w.e;
      const x = e.x + w.ox;
      const y = e.y + w.oy;
      const u = w.t / w.life;
      const k = wtx();
      const r0 = Math.max(24, e.d.r * 0.95) * k * (1 + 0.1 * bp);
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
      ctx.globalAlpha = 1;
    });
    // parry windows on warnings: a white ring when a tap will block, gold when it will be PERFECT
    G.marks.forEach((m) => {
      if (!m.hit || !m.onDone || window.STICK) return; // Tree's Company: no parry windows
      const u = 1 - m.life / m.max;
      const mx = m.line ? m.x2 : m.x;
      const my = m.line ? m.y2 : m.y;
      const k = wtx();
      const r = Math.max((m.r || 26) * 0.8, 20 * k);
      ctx.save();
      if (m.fumbled) { ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(mx - r * 0.5, my - r * 0.5); ctx.lineTo(mx + r * 0.5, my + r * 0.5); ctx.moveTo(mx + r * 0.5, my - r * 0.5); ctx.lineTo(mx - r * 0.5, my + r * 0.5); ctx.stroke(); ctx.restore(); return; }
      if (u >= SK.parryOpen()) {
        const perfect = u >= SK.parryPerfect();
        ctx.strokeStyle = perfect ? P.gold : RW;
        ctx.lineWidth = (perfect ? 4.5 : 3) * k;
        ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.stroke();
        if (perfect) { ctx.globalCompositeOperation = 'lighter'; glow(mx, my, r * 1.6, '255,214,107', 0.4); }
      }
      ctx.restore();
      if (!window.STICK && u >= SK.parryOpen()) tapCue(mx, my, r, u >= SK.parryPerfect() ? P.gold : RW, u >= SK.parryPerfect(), true);
    });
  }
  // heat gauge around each weapon (drawn in slot space by drawSlot)
  function drawHeat(p) {
    if (!SK.heatOn() || HEATLESS.includes(p.type) || !(p.heat > 0.05 || p.hot)) return;
    // the gauge fits between neighbouring slots; line widths keep a readable size on phones
    const k = Math.min(2.2, wtx());
    const R = 31;
    const a0 = Math.PI * 0.75;
    const span = Math.PI * 1.5;
    const h = p.hot ? 1 : p.heat;
    const ready = p.hot || h >= SK.ventSweet;
    ctx.save();
    ctx.lineCap = 'round';
    if (ready) { // tap me: a pulsing ring and glow, gold when a PERFECT vent is ready, red when overheated
      const pulse = 0.5 + Math.sin(G.t * 10) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, R * 1.5 + 6 * k, p.hot ? '255,90,70' : '255,214,107', 0.35 + pulse * 0.3);
      ctx.restore();
      ctx.strokeStyle = p.hot ? P.danger : P.gold; ctx.lineWidth = 2.5 * k; ctx.globalAlpha = 0.5 + pulse * 0.5;
      ctx.beginPath(); ctx.arc(0, 0, R + 4 * k + pulse * 3 * k, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 5.5 * k;
    ctx.beginPath(); ctx.arc(0, 0, R, a0, a0 + span); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,107,0.6)'; ctx.lineWidth = 5.5 * k; // the gold vent zone
    ctx.beginPath(); ctx.arc(0, 0, R, a0 + span * SK.ventSweet, a0 + span); ctx.stroke();
    ctx.strokeStyle = p.hot ? (Math.sin(G.t * 16) > 0 ? P.danger : '#FFFFFF') : h >= SK.ventSweet ? '#FFFFFF' : h > 0.4 ? '#FF9A3C' : '#8FE3A8';
    ctx.lineWidth = 3.2 * k;
    ctx.beginPath(); ctx.arc(0, 0, R, a0, a0 + span * h); ctx.stroke();
    if (p.ventT > 0) { ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 34, '143,227,255', 0.3); }
    ctx.restore();
  }
  function dropOre(e) {
    let n = (e.d.boss ? 14 : (e.d.r >= 19 ? 2 : 1)) * (e.elite ? 2 : 1) * 0.5 * (G.event === 'gold' || e.giant ? 2 : 1);
    n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    const om = (G.site.oreMul || 1) * G.mods.ore;
    if (om !== 1) n = Math.floor(n * om + (Math.random() < (n * om) % 1 ? 1 : 0));
    let bonus = 0;
    G.slots.forEach((s) => { if (s.part && s.part.type === 'magnet') bonus += (window.STICK ? (s.part.lvl >= 3 ? 0.6 : s.part.lvl * 0.2) * (specVal('magnet', 'magnet2') ? 1.5 : 1) : (s.part.lvl >= 3 ? 1.5 : s.part.lvl * 0.5) * (specVal('magnet', 'magnet2') ? 2 : 1)); }); // Tree's Company: acorns are money now, so the jar pays less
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
    G.od.pulse = Math.max(0, G.od.pulse - dt);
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
  let odTaught = false;
  try { odTaught = localStorage.getItem('sitin_od_taught') === '1'; } catch (e) { /* show tip */ }
  function collectOre() {
    if (window.STICK) { gainOre(1); if (hasSiphon()) G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 0.6); if (oreSfxT <= 0) { SFX('pickup'); oreSfxT = 0.05; } return; }
    const before = odTier();
    gainOre(1);
    if (hasSiphon()) G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + 0.6);
    G.od.pulse = 0.2;
    if (oreSfxT <= 0) { SFX('pickup'); oreSfxT = 0.05; }
    const after = odTier();
    if (after > before && !(G.od.active > 0)) {
      SFX('ultReady');
      if (G.state === 'playing' && after === 3) banner('MELTDOWN READY', 'good');
      if (!odTaught) {
        odTaught = true;
        try { localStorage.setItem('sitin_od_taught', '1'); } catch (e) { /* fine */ }
        coach('<b>Overdrive ready.</b> Tap the round button, or save up.', 5);
      }
    }
  }
  function activateOverdrive() {
    if (window.STICK) return false; // Tree's Company has no Photosynthesis
    if (!G || G.state !== 'playing' || G.od.active > 0) return false;
    const tier = odTier();
    if (!tier) { SFX('click'); return false; }
    const o = OD[tier];
    const dur = o.dur * (hasSiphon() ? 1.3 : 1) * (1 + G.ws.cap * 0.08) * (hasPerk('capacitor') ? 1.4 : 1);
    Object.assign(G.od, { charge: 0, active: dur, max: dur, tier, rate: o.rate, dmg: o.dmg, name: o.name });
    if (o.heal) G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * o.heal);
    for (let k = 0; k < tier; k++) G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 300 + k * 160, life: 0.5 + k * 0.15, max: 0.5 + k * 0.15, col: OD_COL[tier] });
    G.fx.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0.3, max: 0.3, kind: 'flash', size: 160 + tier * 80 });
    G.zoomPunch = 0.03 + tier * 0.025;
    if (o.nuke) {
      G.slowT = 0.9;
      G.hitStop = 0.12;
      G.enemies.forEach((e) => { if (e.hp > 0) { hitEnemy(e, o.nuke, true); fire(e.x, e.y, 18); } });
    }
    if (hasPerk('surge')) {
      G.enemies.forEach((e) => {
        if (e.hp <= 0 || Math.hypot(e.x, e.y) > 320 + e.d.r) return;
        hitEnemy(e, 50 + ST() * 15);
        if (e.hp <= 0 || e.d.boss) return;
        e.latched = false; e.state = 'stun'; e.stateT = 0.6;
        const a = Math.atan2(e.y, e.x); e.x += Math.cos(a) * 70; e.y += Math.sin(a) * 70;
      });
      G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 320, life: 0.4, max: 0.4, col: P.gold });
    }
    G.shake = Math.max(G.shake, 6 + tier * 4);
    SFX('ultimate');
    if (tier === 3) SFX('barrel');
    unlock('bp', 'magnet');
    if (tier === 3) { unlock('rig', 'overclocker'); G.meltdowns = (G.meltdowns || 0) + 1; }
    banner(`${o.name}${o.heal ? ', HULL REPAIRED' : ''}`, 'good');
    return true;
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
      if (window.STICK) {
        const line = THEME.quips && THEME.quips.boss && THEME.quips.boss[e.type];
        if (line) noteText(0, HULL_R + 125, line, 2.6);
        G.cheerUntil = G.t + 1.4;
        try { window.RigMusic.cheer('boss'); } catch (err) { /* no music */ }
      }
    }
  }
  function burst(x, y, n, col, sp = 140) {
    for (let k = 0; k < n; k++) {
      const a = rand(0, TAU);
      const v = rand(sp * 0.3, sp);
      G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.55), max: 0.55, col, size: rand(2, 4.5), kind: 'chip' });
    }
  }
  function sparks(x, y, n, col) {
    for (let k = 0; k < n; k++) {
      const a = rand(0, TAU);
      G.fx.push({ x, y, vx: Math.cos(a) * rand(60, 200), vy: Math.sin(a) * rand(60, 200), life: rand(0.12, 0.28), max: 0.28, col, size: 2, kind: 'spark' });
    }
  }
  function smoke(x, y, n) {
    for (let k = 0; k < n; k++) G.fx.push({ x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-20, 20), vy: rand(-30, -5), life: rand(0.5, 1), max: 1, col: window.STICK ? '#D8D4C8' : INK_STYLE ? '#5C534B' : '#9FB8D8', size: rand(6, 12), kind: 'smoke' });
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
    G.decals.push({ x, y, r, kind, rot: rand(0, TAU), life: window.STICK ? 6 : 20, max: window.STICK ? 6 : 20 });
    if (G.decals.length > 80) G.decals.shift();
  }
  function muzzle(x, y, a) {
    G.fx.push({ x, y, vx: 0, vy: 0, life: 0.07, max: 0.07, kind: 'flash', size: 16 });
    for (let k = 0; k < 3; k++) {
      const s = a + rand(-0.3, 0.3);
      G.fx.push({ x, y, vx: Math.cos(s) * rand(120, 240), vy: Math.sin(s) * rand(120, 240), life: 0.12, max: 0.12, col: P.shot, size: 2.4, kind: 'spark' });
    }
  }
  function addText(x, y, text, col, size = 13, life = 1.0) { G.texts.push({ x, y, text, col, size, life, max: life, rot: window.STICK ? rand(-0.05, 0.05) : 0 }); }
  function damageNumber(e, n, crit) {
    if (!crit) return; // calm pass (PC build #8): only big hits get a number; the rest was a cloud of digits around the rig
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
  function coach(html, secs = 0) {
    const el = $('coach');
    el.innerHTML = html;
    el.classList.remove('hidden');
    clearTimeout(bannerTimer); $('hud-banner').classList.add('hidden');
    // during the reward / placing screens the bottom is busy, so tips sit at the top
    el.classList.toggle('top', !!G && (G.state === 'reward' || G.state === 'placing'));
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
  function finishTutorial() {
    if (!G.tut) return;
    G.tut = null;
    tutorial = false;
    try { localStorage.setItem('sitin_tutorial_done', '1'); } catch (e) { /* fine */ }
  }

  // ---- Main update ------------------------------------------------------------------------------------------
  const keys = {};
  // Effects: 'calm' turns off hit-stop and camera punch and softens shake (also the default with reduced motion)
  let calmFx = false;
  try { const v = localStorage.getItem('sitin_fx'); calmFx = v ? v === 'calm' : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* full */ }
  function update(dt) {
    if (!G || (G.state === 'playing' && !G.plan)) return; // a run that hasn't started its first wave yet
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
    rig.drill += dt * (G.state === 'playing' ? (G.od.active > 0 ? 28 : 9) : 2);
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
      noteRotate(Math.abs(step));
      if (Math.abs(df) < 0.01) rig.target = null;
    }
    if (!drag) {
      rig.angle += rig.vel * dt;
      rig.vel *= Math.pow(0.02, dt);
      rig.vel = clamp(rig.vel, -3.2 * fm, 3.2 * fm);
    }
    if (G.state === 'playing') {
      G.waveT += dt;
      if (G.od.active > 0) {
        G.od.active = Math.max(0, G.od.active - dt);
        if (!G.od.active) { G.od.rate = 1; G.od.dmg = 1; }
      }
      G.plan.pushes.forEach((p) => {
        if (!p.announced && G.waveT >= p.t - warnLead()) {
          p.announced = true;
          if (!p.boss) {
            // no banner here: the red lane + INCOMING arrow already say it, and new enemies get their own tip
            SFX('ultReady');
            if (G.tut && G.tut.step === 0 && G.wave === 1 && G.waveT > 6) {
              G.tut.step = 1;
              coach('The rig aims itself. <b>Your job: tap.</b>', 4);
            }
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
      if (G.event === 'meteor' || (G.meteors && G.meteors.length)) updateMeteors(dt);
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
        banner(window.STICK ? 'ACORN THIEF!' : 'LOOT GOBLIN!', 'good');
        SFX('ultReady');
      }
      G.pulseCd = Math.max(0, G.pulseCd - dt);
      const clingers = G.enemies.filter((e) => e.latched && e.hp > 0).length;
      if (G.lockT > 0) G.lockT -= dt;
      if (G.echoT > 0 && (G.echoT -= dt) <= 0) pulseBlast();
      if (!G.pulseCd && clingers >= 3) {
        if (G.chill || hasPerk('static')) repulse();
        else if (!pulseTaught && !G.pulseHint) { G.pulseHint = true; coach('Stuck enemies? <b>Tap the rig.</b>', 4); }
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
        banner(odTier() >= 2 && !(G.od.active > 0) ? 'HULL LOW: use Overdrive to repair' : 'HULL LOW: tap the rig to knock them off', 'danger');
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
          G.seq = null; G.hold = null; G.slash = null; G.roll = null; G.echo = null; G.tb = null; if (G.weak) G.weak = [];
          betweenWaves(G.cheerBoss);
        }
      } else if (G.plan.pushes.every((p) => p.done) && G.enemies.length === 0 && !G.wreck && G.state === 'playing') {
        G.clearT = (G.clearT || 0) + dt;
        if (G.clearT > 0.6) { G.clearT = 0; waveCleared(); }
      }
    } else {
      updateProjectiles(dt);
      G.slots.forEach((s) => { if (s.part) { s.part.anim = Math.min(1, s.part.anim + dt * 2.2); s.part.fireT = Math.max(0, s.part.fireT - dt); } });
    }
    syncHud();
  }
  // Chill mode: the rig faces the next pack (or the closest threat) by itself; any manual turn takes over for a moment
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
  function noteRotate(amount) { if (G && G.tut) G.tut.rotated += amount; }
  function waveCleared() {
    if (G.toughAdd) { G.mods.elite -= G.toughAdd; G.toughAdd = 0; } // undo this wave's fork effects (before any dare restores its own copy)
    if (G.fastAdd) { G.mods.spd /= G.fastAdd; G.fastAdd = 0; }
    G.oddNow = false;
    { const g = waveGrade(); G.grades = G.grades || {}; if (g) G.grades[g] = (G.grades[g] || 0) + 1; G.gradeBonus = g === 'S' && !G.tut; if (G.gradeBonus) G.rerolls++; } // an S wave earns a free reroll
    G.event = null; G.meteors = [];
    G.seq = null; G.hold = null; G.slash = null; G.roll = null; G.echo = null; G.weak = G.weak ? [] : G.weak; G.boomers = [];
    if (!window.STICK || G.tut) SFX('waveClear'); // Tree's Company plays its own drum-circle sting a moment later
    addScore(100 * G.wave);
    // ghost pace: compare with the best run's score at the end of this same wave
    G.pace[G.wave - 1] = G.score;
    if (G.ghost && G.ghost[G.wave - 1] !== undefined) {
      const dlt = G.score - G.ghost[G.wave - 1];
      G.paceDelta = dlt;
      addText(0, HULL_R + 70, `${dlt >= 0 ? '▲' : '▼'} ${Math.abs(dlt).toLocaleString()} ${dlt >= 0 ? 'ahead of' : 'behind'} your best`, dlt >= 0 ? P.good : P.danger, 16);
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
      addText(0, -HULL_R - 40, `FLAWLESS! +${Math.round(60 * G.wave * G.scoreMul)}`, P.gold, 22);
      SFX('crit');
    }
    G.rerolls += G.mods.freeReroll;
    const wasBoss = G.plan && G.plan.boss;
    if (G.contract) endContract(G.contract !== 'clean' || G.dmgTaken === G.waveDmgStart);
    if (G.wave >= WAVES && !G.endless) { endRun(true); return; }
    if (window.STICK && !G.tut) {
      G.cheerHold = 1.35; G.cheerBoss = wasBoss; G.cheerUntil = G.t + 1.25;
      let played = false;
      if (!wasBoss) {
        try { played = window.RigMusic.cheer('wave'); } catch (e) { /* no music */ }
        const Q = THEME.quips && THEME.quips.wave;
        if (Q && Q.length) noteText(0, HULL_R + 125, Q[(G.wave - 1 + (G.quipShift === undefined ? (G.quipShift = Math.floor(Math.random() * Q.length)) : G.quipShift)) % Q.length], 2.2);
      }
      if (!played) SFX('waveClear');
      return;
    }
    betweenWaves(wasBoss);
  }
  // a handwritten line on the page (deadpan captions): slower to rise, longer to read
  function noteText(x, y, text, life = 2) { G.texts.push({ x, y, text, col: P.label, size: 13, life, max: life, hand: true, rot: rand(-0.03, 0.03) }); }
  function betweenWaves(wasBoss) {
    G.contract = null;
    G.contractOffer = (G.wave >= 2 || G.rigDef.contracts) && !G.tut ? Object.keys(CONTRACTS)[Math.floor((G.rng || Math.random)() * 4)] : null;
    // the crew patches the hull between waves
    G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * Math.max(0.05, (G.rigDef.heal || 0.35) + G.hz.heal + G.ws.patch * 0.04));
    if (G.wave >= 2) unlock('bp', 'flak');
    if (G.wave >= 6) unlock('rig', 'bastion');
    if (window.STICK && G.wave >= 8) unlock('rig', 'overclocker'); // Tree's Company: Bamboo (no Photosynthesis to unlock it with)
    if (G.wave >= 6) unlock('site', 'frost');
    if (G.wave >= 10) unlock('site', 'gold');
    if (G.wave >= 10) unlock('bp', 'rocket');
    if (G.wave >= 2 && G.dmgTaken === G.waveDmgStart) unlock('bp', 'quake');
    if (UNLOCK_AFTER[G.wave] !== undefined) { const s = G.slots[UNLOCK_AFTER[G.wave]]; s.open = true; s.unlockAnim = 1.2; }
    G.plan = planWave(G.wave + 1);
    G.picksLeft = (G.wave === 1 ? 3 : G.wave <= PICK2_UNTIL ? 2 : 1) + G.bonusPick + (hasPerk('workbench') ? 1 : 0);
    if (hasPerk('airdrop')) airDrop();
    G.bonusPick = 0;
    music('menu');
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
    const pool = Object.keys(PERKS).filter((k) => !G.perks.includes(k) && (!PERKS[k].rig || PERKS[k].rig === G.rigId) && !(window.STICK && ['feedback', 'surge'].includes(k)));
    const offer = [];
    // one rig-only perk leads the hand while there are any left
    const own = pool.filter((k) => PERKS[k].rig);
    if (own.length) { const k = own[Math.floor(R() * own.length)]; offer.push(k); pool.splice(pool.indexOf(k), 1); }
    while (offer.length < 3 + (G.ws.insight ? 1 : 0) && pool.length) offer.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
    G.perkOffer = offer;
    teachOnce('sitin_perk_taught', '<b>Perks</b> last the whole run.');
    $('reward-kicker').innerHTML = `${window.STICK ? 'THEY LEFT' : 'BOSS DOWN'} · WAVE ${G.wave}${gradeHtml()}`;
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
        banner(`PERK: ${PERKS[id].name.toUpperCase()}`, 'good');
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
    $('end-kicker').textContent = won ? `ALL ${WAVES} WAVES CLEARED` : window.STICK ? `${G.endless ? 'ENDLESS · ' : ''}CUT DOWN ON WAVE ${G.wave}` : G.endless ? `ENDLESS · RIG DESTROYED ON WAVE ${G.wave}` : `RIG DESTROYED ON WAVE ${G.wave}`;
    const cleared = won ? WAVES : G.wave - 1;
    $('btn-endless').classList.toggle('hidden', !won);
    try { if (cleared > (+localStorage.getItem('sitin_best') || 0)) localStorage.setItem('sitin_best', String(cleared)); } catch (e) { /* fine */ }
    $('end-title').textContent = window.STICK ? (won ? 'THE TREE IS STILL UP' : G.endless ? `STILL UP AT WAVE ${G.wave}` : 'THE TREE CAME DOWN') : won ? 'THE DRILL HOLDS!' : G.endless ? `DUG TO WAVE ${G.wave}` : 'RIG DOWN';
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
    const scrap = Math.round(((cleared - G.paid.cleared) * 4 + (G.kills - G.paid.kills) / 12 + (won ? 60 : 0)) * (1 + hzl * 0.3) * (1 + svk.ws.sense * 0.15) * (G.chill ? 0.6 : 1));
    svk.scrap += scrap;
    // best scores: per dig site and difficulty, and per day for the Daily Dig
    const bkey = G.daily ? null : `${G.siteId}:${G.chill ? 'chill' : hzl}`;
    const prevBest = G.daily ? (svk.daily.best[G.daily.key] || 0) : (svk.best[bkey] || 0);
    const newBest = G.score > prevBest;
    if (G.daily) {
      const yest = todayKey(new Date(Date.now() - 864e5));
      if (!G.daily.weekly) {
        if (svk.daily.last !== G.daily.key) svk.daily.streak = svk.daily.last === yest ? svk.daily.streak + 1 : 1;
        svk.daily.last = G.daily.key;
      }
      if (newBest) svk.daily.best[G.daily.key] = G.score;
      svk.rec.bestStreak = Math.max(svk.rec.bestStreak, svk.daily.streak);
      const keys = Object.keys(svk.daily.best).sort();
      while (keys.length > 30) delete svk.daily.best[keys.shift()];
    } else if (newBest) svk.best[bkey] = G.score;
    if (newBest) { svk.pace[G.paceKey] = G.pace.slice(0, 30); const pk = Object.keys(svk.pace); if (pk.length > 40) delete svk.pace[pk[0]]; }
    G.endInfo = { newBest, prevBest };
    if (!G.daily) {
      const m = (svk.medals[G.siteId] = svk.medals[G.siteId] || {});
      const earn = (id) => { if (m[id]) return; m[id] = 1; const md = MEDALS.find((q) => q.id === id); G.newUnlocks.push(`${md.ico} ${md.name} medal · ${G.site.name}`); };
      if (won || G.endless) earn('b');
      if ((won || G.endless) && !G.chill && hzl >= 3) earn('s');
      if (G.score >= GOLD_SCORE) earn('g');
      if (G.endless && G.wave >= 20) earn('e');
    }
    // feats
    let links = 0;
    PAIRS.forEach(([i, j]) => { const a = G.slots[i].part; const b = G.slots[j].part; if (a && b && linkOf(a.type, b.type)) links++; });
    const run = { won, combo: G.bestCombo || 0, reads: G.reads || 0, flawless: G.flawless || 0, evolved: G.evolved || 0, links, contracts: G.contractsDone || 0,
      meltdowns: G.meltdowns || 0, endless: G.endless, wave: G.wave, site: G.siteId, hz: G.chill ? 0 : hzl, perks: G.perks, score: G.score };
    FEATS.forEach((f) => {
      if (svk.feats.includes(f.id) || !f.ok(run, svk)) return;
      svk.feats.push(f.id);
      svk.scrap += 50;
      G.newUnlocks.push(`${f.ico} Feat: ${f.name} (+50 scrap)`);
    });
    // pilot XP
    const xpGain = Math.max(10, Math.round(((G.score - (G.paid.score || 0)) / 40) * (G.daily ? 1.5 : 1)));
    const before = pilotLevel(svk.xp);
    svk.xp += xpGain;
    const after = pilotLevel(svk.xp);
    const rewards = [];
    for (let L = before.lvl + 1; L <= after.lvl; L++) {
      const pt = PAINTS.find((q) => q.lvl === L);
      const kt = KITS.find((q) => q.lvl === L && q.id !== 'none');
      if (pt) rewards.push(`New paint: <b>${pt.name}</b>`);
      if (kt) rewards.push(`New starting kit: <b>${kt.name}</b>`);
      if (!pt && !kt) { svk.scrap += 30; rewards.push('+30 scrap'); }
    }
    G.xpInfo = { gain: xpGain, before, after, rewards };
    if (!G.daily) {
      const mb = masteryLevel(svk.mastery[G.rigId] || 0);
      svk.mastery[G.rigId] = (svk.mastery[G.rigId] || 0) + Math.round((G.score - (G.paid.score || 0)) / 60);
      const ma = masteryLevel(svk.mastery[G.rigId]);
      G.xpInfo.mastery = { from: mb, to: ma, xp: svk.mastery[G.rigId] };
      if (ma > mb) G.newUnlocks.push(`${G.rigDef.name} mastery Lv ${ma}`);
    }
    let hzNote = '';
    if (won && !G.chill && !G.daily) {
      svk.hzWin[G.rigId] = Math.max(svk.hzWin[G.rigId] === undefined ? -1 : svk.hzWin[G.rigId], hzl);
      if (hzl + 1 < HAZ.length && svk.hz < hzl + 1) { svk.hz = hzl + 1; hzNote = `${HAZ[hzl + 1].name} unlocked`; G.newUnlocks.push(`Difficulty: ${HAZ[hzl + 1].name}`); }
    }
    writeSave(svk);
    $('end-scrap').innerHTML = `<b>+${scrap}</b> scrap <span>${hzl ? `(${HAZ[hzl].name} bonus ×${(1 + hzl * 0.3).toFixed(1)})` : ''}${G.chill ? '(Easy)' : ''}</span>`;
    $('end-score').innerHTML = `<div class="kicker">${G.daily ? `${G.daily.label.toUpperCase()} · ${G.daily.mod.name.toUpperCase()}` : 'SCORE'}</div><b class="score-n">${G.score.toLocaleString()}</b>${newBest ? '<span class="new-best">★ NEW BEST!</span>' : `<span class="prev-best">Best: ${prevBest.toLocaleString()}</span>`}${G.daily && !G.daily.weekly ? `<span class="streak">🔥 ${svk.daily.streak}-day streak</span>` : ''}`;
    if (newBest && prevBest > 0) setTimeout(() => SFX('levelUp'), 700);
    // confetti for wins and new bests
    const conf = $('confetti');
    conf.innerHTML = '';
    if (won || (newBest && prevBest > 0)) {
      const cols = window.STICK ? ['#9CC27A', '#6E9A50', '#BFD99F', '#D9A21F', '#C98A4B', '#86B77F'] : ['#FFD66B', '#FF9A3C', '#FF4F6A', '#8FE3A8', '#A8ECFF', '#F7A8FF']; // Tree's Company: it rains leaves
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
    $('end-xp').innerHTML = `<div class="xp-row"><b>PILOT LV ${xi.after.lvl}</b><span>+${xi.gain} XP</span></div><i class="xp-bar"><b style="--from:${lvUp ? 0 : Math.round((xi.before.rest / xi.before.need) * 100)}%;width:${Math.round((xi.after.rest / xi.after.need) * 100)}%"></b></i>${lvUp ? `<div class="lvl-up">★ LEVEL UP! ${xi.rewards.join(' · ')}</div>` : `<div class="xp-next">${xi.after.need - xi.after.rest} XP to Lv ${xi.after.lvl + 1}${(() => { const np = PAINTS.find((q) => q.lvl > xi.after.lvl); return np && np.lvl === xi.after.lvl + 1 ? ` · unlocks ${np.name} paint` : ''; })()}</div>`}`;
    if (xi.mastery) {
      const m = xi.mastery;
      const next = MASTERY[m.to];
      $('end-xp').innerHTML += `<div class="xp-next">${G.rigDef.name} mastery <b>Lv ${m.to}</b>${next !== undefined ? ` · ${m.xp} / ${next}` : ' · MAX'}</div>`;
    }
    if (lvUp) setTimeout(() => SFX('levelUp'), 1100);
    $('btn-again').textContent = G.daily ? (G.daily.weekly ? '↻ Retry the Gauntlet' : '↻ Retry the Daily') : '▶ Go again';
    if (hzNote) toast(`<div><small>UNLOCKED</small><b>${hzNote}</b><span>Pick it on the title screen</span></div>`);
    $('end-unlocks').innerHTML = G.newUnlocks.length ? `<div class="kicker">UNLOCKED THIS RUN</div>${G.newUnlocks.map((u) => `<div class="unlock-line">★ ${u}</div>`).join('')}` : '';
    const best = G.slots.reduce((m, s) => (s.part && s.part.lvl > m ? s.part.lvl : m), 0);
    $('end-stats').innerHTML = [['Waves', `${G.endless ? G.wave - 1 : cleared}`], ['Kills', G.kills], ['Perfects', G.reads || 0], ['Best combo', `×${G.bestCombo || 0}`], ['Flawless', G.flawless || 0]]
      .map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('') + (G.grades && Object.keys(G.grades).length ? `<p class="end-perks">Rhythm: ${['S', 'A', 'B', 'C'].filter((g) => G.grades[g]).map((g) => `<b class="g-${g}">${g}</b>×${G.grades[g]}`).join(' · ')}</p>` : '') + (G.modsHave.length ? `<p class="end-perks">Mods: ${G.modsHave.map((k) => `${MODS[k].ico} ${MODS[k].name}`).join(' · ')}</p>` : '') + (G.perks.length ? `<p class="end-perks">Perks: ${G.perks.map((k) => `${PERKS[k].ico} ${PERKS[k].name}`).join(' · ')}</p>` : '')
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
    const modPool = Object.keys(MODS).filter((k) => !(G.modsHave || []).includes(k) && (!MODS[k].need || MODS[k].need(G)) && !(window.STICK && CUT_MODS.includes(k)));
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
  function stallPrice(k) {
    const u = stallUnit();
    const disc = G.stallDisc || 1;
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
  const restockPrice = () => (G.rerolls > 0 ? 0 : Math.round(stallUnit() * 0.3) + 4 * (G.stall ? G.stall.restocks : 0));
  function newStall(restocks) {
    const items = [];
    const cap = 5 + (G.stallExtra || 0);
    for (let k = 0; k < 4 && items.length < cap; k++) offerFor(G.wave).forEach((x) => { if (items.length < cap && !items.includes(x) && !(isMod(x) && items.some(isMod))) items.push(x); });
    G.stall = { items: items.map((k) => ({ k, sold: false })), restocks: restocks || 0, dealt: false };
  }
  function openStall(keep) {
    if (!keep || !G.stall) newStall();
    G.offer = G.stall.items.map((it) => it.k);
    openRewardCards(true);
    const deal = !G.stall.dealt; G.stall.dealt = true;
    if (deal) pageTurn();
    $('reward').classList.add('stall');
    $('reward-title').innerHTML = `The stall <span class="purse-n">${G.acorns || 0} acorns</span>`;
    const rp = restockPrice();
    $('btn-reroll').classList.remove('hidden');
    $('btn-reroll').textContent = rp ? `Restock · ${rp}` : `Restock (free ×${G.rerolls})`;
    $('btn-reroll').classList.toggle('poor', rp > (G.acorns || 0));
    $('btn-pass').classList.remove('hidden');
    $('btn-pass').textContent = 'Next wave →';
    $('reward-cards').querySelectorAll('.reward-card').forEach((el) => {
      const it = G.stall.items[+el.dataset.i];
      if (!deal) el.classList.remove('dealt');
      const pr = stallPrice(it.k);
      const room = stallRoom(it.k);
      el.insertAdjacentHTML('beforeend', `<span class="price">${it.sold ? 'SOLD' : room ? `${pr} acorns` : 'no room'}</span>`);
      el.classList.toggle('sold', it.sold);
      el.classList.toggle('poor', !it.sold && (pr > (G.acorns || 0) || !room));
      el.onclick = () => buyStall(+el.dataset.i);
    });
  }
  function buyStall(i) {
    if (!G || G.state !== 'reward' || !G.stall) return false;
    const it = G.stall.items[i];
    if (!it || it.sold) return false;
    const pr = stallPrice(it.k);
    if (pr > (G.acorns || 0) || !stallRoom(it.k)) { SFX('click'); const el = $('reward-cards').querySelector(`[data-i="${i}"]`); if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); } return false; }
    let ok = true;
    G.stallBuy = true;
    try {
      if (isMod(it.k)) {
        const id = it.k.slice(4);
        G.modsHave.push(id);
        if (MODS[id].apply) MODS[id].apply(G);
        banner(`${MODS[id].ico} ${MODS[id].name}`, 'good');
      } else ok = autoPlace(it.k);
    } finally { G.stallBuy = false; G.placing = null; G.state = 'reward'; }
    if (!ok) return false;
    G.acorns -= pr;
    it.sold = true;
    G.bought = (G.bought || 0) + 1;
    SFX('buy');
    openStall(true);
    return true;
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
    if (G.rerolls > 0) G.rerolls--; else G.acorns -= rp;
    SFX('click');
    newStall(G.stall.restocks + 1);
    openStall(true);
  }
  // ---- Tree's Company: THE FORK. After each wave (and its perk, after bosses) you choose where the break goes:
  // the stall, a tough crowd (cheaper, bigger stall; more elites next wave), a bake sale (heal + acorns, no stall),
  // an odd event (a deadpan choice with a trade-off, no stall) or the workshop (sell things back, then the stall).
  const FORKS = {
    stall: { ico: '⌂', name: 'The stall', desc: 'Spend acorns on things for the tree.' },
    tough: { ico: '‼', name: 'Tough crowd', desc: 'Stall is 30% cheaper with an extra item. Next wave brings more elites.' },
    bake: { ico: '◒', name: 'Bake sale', desc: 'No stall. Mend 35% bark and take some acorns.' },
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
    $('reward-cards').innerHTML = cards.map((c, i) => `<button class="reward-card perk-like fork dealt" data-i="${i}" style="--d:${(0.08 + i * 0.14).toFixed(2)}s"><span class="card-back" aria-hidden="true"></span>${c.tag ? `<span class="tag">${c.tag}</span>` : ''}${c.img ? `<div class="ico"><img src="${c.img}" alt=""></div>` : c.ico ? `<div class="ico perk-ico">${c.ico}</div>` : ''}<div><div class="nm">${c.name}</div><div class="ds">${c.desc}</div></div></button>`).join('');
    $('reward-cards').querySelectorAll('.reward-card').forEach((el) => { el.onclick = () => { SFX('click'); pick(+el.dataset.i); }; });
    showUI();
  }
  function openFork() {
    const bossNext = G.plan && G.plan.boss;
    if (!G.fork) {
      const things = G.slots.filter((s2) => s2.part).length;
      const pool = ['tough', 'bake', 'event', 'shop'].filter((k) => !(bossNext && k === 'tough') && !(k === 'shop' && things < 3));
      const two = [];
      while (two.length < 2 && pool.length) two.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      G.fork = ['stall'].concat(two);
    }
    const pct = Math.round((G.rig.hp / G.rig.maxHp) * 100);
    choiceScreen(`WAVE ${G.wave} CLEARED${gradeHtml()}`, `Where to? <span class="purse-n">${G.acorns || 0} acorns</span>`,
      G.fork.map((k) => Object.assign({}, FORKS[k], { tag: k === 'bake' && pct < 60 ? 'BARK ' + pct + '%' : '' })), (i) => forkPick(G.fork[i]),
      bossNext ? '<span class="boss-dir">BOSS NEXT</span>' : '');
  }
  function forkPick(k) {
    if (!G || G.state !== 'reward' || !G.fork || !G.fork.includes(k)) return false;
    G.fork = null; G.forkDone = true;
    if (k === 'stall') { openStall(); return true; }
    if (k === 'tough') { G.toughNext = true; G.stallDisc = 0.7; G.stallExtra = 1; openStall(); return true; }
    if (k === 'shop') { openWorkshop(); return true; }
    if (k === 'bake') {
      const n = Math.round(stallUnit() * 0.7);
      heal(0.35); gainOre(n);
      G.rings.push({ x: 0, y: 0, r: HULL_R, maxR: 220, life: 0.5, max: 0.5, col: P.good });
      noteText(0, HULL_R + 125, `Lemon drizzle. +35% bark, +${n} acorns.`, 2.4);
      SFX('buy');
      nextWave();
      return true;
    }
    if (k === 'event') { openEvent(); return true; }
    return false;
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
    G.picksLeft = 0;
    hideCoach();
    G.state = 'placing-done';
    showUI();
    startWave();
  }
  function openReward(keep) {
    if (window.STICK && !G.tut) return G.forkDone ? openStall(keep) : openFork();
    openRewardCards(keep);
  }
  function openRewardCards(keep) {
    G.state = 'reward';
    $('reward').classList.remove('stall');
    flushToasts();
    if (!keep || !G.offer) G.offer = offerFor(G.wave);
    $('reward-title').textContent = (G.picksLeft > 1 ? `Pick a part (${G.picksLeft} left)` : 'Pick a part') + (tinkerNext() ? ' · +1 level' : '');
    $('btn-reroll').classList.toggle('hidden', !G.rerolls);
    $('btn-reroll').textContent = `Reroll (${G.rerolls})`;
    $('btn-pass').classList.toggle('hidden', !!G.tut);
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
      el.onclick = () => { const k = G.offer[+el.dataset.i]; if (isMod(k)) { takeMod(k.slice(4)); return; } SFX('click'); beginPlacing(k); };
      // each card flips over in turn; evolution cards land with a flourish
      setTimeout(() => { if (G && G.dealId === dealId && G.state === 'reward') SFX(el.classList.contains('evo') ? 'merge' : 'click'); }, (0.12 + k * 0.2 + 0.22) * 1000);
    });
    renderContract();
    showUI();
    if (G.tut && G.wave === 1) hideCoach();
  }
  function beginPlacing(type) {
    G.state = 'placing';
    G.placing = type;
    const d = PARTS[type];
    $('place-ico').innerHTML = `<img src="${partIcon(type, 1)}" alt="">`;
    $('place-name').textContent = d.name;
    if (d.field) {
      const same = G.field.some((f) => f.type === type && f.lvl < 3);
      const full = G.field.length >= fieldCap();
      $('place-help').textContent = full
        ? (same ? `Field full. Tap your ${d.name} to upgrade, or another to replace.` : 'Field full. Tap one to replace it.')
        : same ? `Tap the glowing ring, or your ${d.name} to upgrade.` : 'Tap inside the glowing ring.';
      showUI();
      return;
    }
    const hasMatch = G.slots.some((s) => s.part && s.part.type === type && s.part.lvl < 3);
    const hasEmpty = G.slots.some((s) => s.open && !s.part);
    const evoReady = G.slots.some((s) => s.part && s.part.type === type && s.part.lvl === 2);
    $('place-help').textContent = evoReady ? `Tap your glowing ${d.name} to EVOLVE!`
      : hasEmpty && hasMatch ? 'Tap a slot, or a match to upgrade.'
      : hasEmpty ? 'Tap a glowing slot.'
      : hasMatch ? 'Tap a match to upgrade.' : 'Full: tap a part to replace it.';
    showUI();
    if (G.tut && G.wave === 1) hideCoach();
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
        addText(w.x, w.y - 30, 'UPGRADED  ●●', P.gold, 15);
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
        addText(mx, my - 8, `LINK: ${ln.name.toUpperCase()}!`, P.cool, 15);
        G.rings.push({ x: mx, y: my, r: 6, maxR: 50, life: 0.4, max: 0.4, col: P.cool });
        sparks(mx, my, 10, P.cool);
        SFX('crit');
      }, 120 + k * 350);
    });
  }
  function takeMod(id) {
    if (!G || G.state !== 'reward' || !MODS[id] || hasMod(id)) return false;
    G.modsHave.push(id);
    if (MODS[id].apply) MODS[id].apply(G);
    SFX('buy');
    banner(`${MODS[id].ico} ${MODS[id].name}`, 'good');
    finishPlacement(false);
    return true;
  }
  function finishPlacement(evolved) {
    if (G.stallBuy) return; // bought at the stall: the stall stays open
    G.placing = null;
    G.picksLeft = Math.max(0, (G.picksLeft || 1) - 1);
    G.state = 'placing-done';
    showUI();
    if (G.picksLeft > 0) {
      setTimeout(() => { if (G && G.state === 'placing-done') openReward(); }, evolved ? 1500 : 380);
      return;
    }
    if (G.tut && G.wave === 1) { coach('Good. <b>Next wave incoming.</b>', 3); finishTutorial(); } else hideCoach();
    setTimeout(() => { if (G && G.state === 'placing-done') startWave(); }, evolved ? 1700 : 450);
  }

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
    if (isRig('golden')) { G.rig.hp = Math.min(G.rig.maxHp, G.rig.hp + G.rig.maxHp * 0.25); addScore(300); addText(0, -HULL_R - 22, 'GOLD STANDARD: +25% hull', P.good, 14); }
    G.zoomPunch = 0.07;
    if (window.STICK) { G.cheerUntil = G.t + 1.0; try { window.RigMusic.cheer('evo'); } catch (e) { /* no music */ } }
    setTimeout(() => { if (G) banner(`EVOLVED: ${evo.name.toUpperCase()}`, 'good'); }, 30);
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
  // Extra palette for the detailed art (both styles). In Blueprint the "ink"
  // lines are white pencil on blue; in Ink & Grit they are warm black ink.
  const GFX = INK_STYLE ? {
    ground: '#B89A6E', ground2: '#9E7E54', groundL: '#CDB289', rock: '#857565', rockD: '#5C4F44', rockL: '#A8978A',
    metal: '#9A9D96', metalD: '#6C6F6A', metalDD: '#4C4E4B', metalL: '#C9CCC5', deck: '#83867F', hazard: '#E8B52E', ink: '#1E1A17',
    crystal: '#4FC7C0', crystalD: '#2A8580', core: '#FFB347', glow: 'rgba(255,170,80,', light: 'rgba(255,214,150,', vig: 'rgba(40,24,10,', lineW: 2.4
  } : {
    ground: '#1F4E8C', ground2: '#17406F', groundL: '#2A5C9A', rock: '#22558F', rockD: '#173F70', rockL: '#3A70AE',
    metal: '#2A5C9A', metalD: '#1D4C86', metalDD: '#123665', metalL: '#4682C4', deck: '#21538F', hazard: '#FFE28A', ink: '#EAF2FF',
    crystal: '#FFE28A', crystalD: '#C9A84E', core: '#A8ECFF', glow: 'rgba(168,236,255,', light: 'rgba(190,225,255,', vig: 'rgba(6,20,44,', lineW: 1.5
  };
  // ---- Theme layer ------------------------------------------------------------------------------------------
  // A theme (rig/theme.js, or rig/themes/<name>.js loaded with ?theme=<name>) can rename and re-describe anything,
  // swap any picture for an image or an animated strip, replace how an enemy or part is drawn, recolour the world
  // and the menus, and swap sounds. Nothing here changes how the game plays. How to write one: THEMING.md.
  const TEXT_KEYS = ['name', 'short', 'desc', 'blurb', 'twist', 'how', 'tip', 'txt', 'label', 'title', 'risk', 'reward', 'per', 'trait', 'about'];
  let wordRx = null;
  let wordMap = null;
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const isImageSpec = (s) => isObj(s) || (typeof s === 'string' && /[./]/.test(s));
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
  function themeImage(spec) {
    const s = typeof spec === 'string' ? { src: spec } : spec;
    const img = new Image();
    img.src = s.src;
    return { img, src: s.src, frames: s.frames || 1, fps: s.fps || 8 };
  }
  // draw a theme image (or one frame of an animated strip: frames side by side, left to right) like a sprite
  function drawThemeImage(ti, x, y, size, rot, flash, alpha) {
    const im = ti.img;
    if (!im.complete || !im.naturalWidth) return false;
    const fw = im.naturalWidth / ti.frames;
    const t = G ? G.t : performance.now() / 1000;
    const f = ti.frames > 1 ? Math.floor(t * ti.fps) % ti.frames : 0;
    const h = size * (im.naturalHeight / fw);
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(im, f * fw, 0, fw, im.naturalHeight, -size / 2, -h / 2, size, h);
    if (flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * flash * 0.7; ctx.drawImage(im, f * fw, 0, fw, im.naturalHeight, -size / 2, -h / 2, size, h); }
    ctx.restore();
    return true;
  }
  // a still picture of a sprite key as an <img> src (for menus); null while it isn't ready
  function spriteURL(key, px = 96) {
    const ti = THEME_IMG[key];
    if (ti) {
      if (!ti.img.complete || !ti.img.naturalWidth) return null;
      if (ti.frames === 1) return ti.src;
      const c = document.createElement('canvas'); c.width = c.height = px;
      const fw = ti.img.naturalWidth / ti.frames; const h = px * (ti.img.naturalHeight / fw);
      c.getContext('2d').drawImage(ti.img, 0, 0, fw, ti.img.naturalHeight, 0, (px - h) / 2, px, h);
      return c.toDataURL();
    }
    const sp = window.MM.SVGs.getSprite(key);
    return sp && sp.ready ? sp.canvas.toDataURL() : null;
  }
  // a menu portrait for an enemy the theme draws itself
  function drawnPortrait(type, px = 96) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const keep = ctx; ctx = c.getContext('2d');
    try { ctx.translate(px / 2, px / 2); DRAW.enemy[type](ctx, { type, d: ENEMIES[type], hp: 1, maxHp: 1, x: 0, y: 0 }, { size: px * 0.8, t: 0, flash: 0, face: 1, colors: P, world: GFX }); } catch (e) { /* theme draw failed */ }
    ctx = keep;
    return c.toDataURL();
  }
  function themeSound(name) {
    const src = THEME.sfx && THEME.sfx[name];
    if (!src) return false;
    const A = window.MM.Audio;
    if (A.isSfxEnabled && !A.isSfxEnabled()) return true;
    const base = THEME_SFX[name] || (THEME_SFX[name] = new Audio(src));
    const a = base.cloneNode();
    a.volume = Math.min(1, A.getSfxVolume ? A.getSfxVolume() : 0.8);
    a.play().catch(() => { /* not allowed yet */ });
    return true;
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
      if (o.sprite) { if (isImageSpec(o.sprite)) { THEME_IMG[`enemy:${id}`] = themeImage(o.sprite); delete ENEMY_SPRITE[id]; } else ENEMY_SPRITE[id] = String(o.sprite).replace(/^enemy:/, ''); }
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
        if (ev.sprite) THEME_IMG[`part:${id}:evo`] = themeImage(ev.sprite);
        ['card', 'sprite'].forEach((k) => delete ev[k]);
        if (EVO[id]) deepMerge(EVO[id], ev);
      }
      if (o.sprite) THEME_IMG[`part:${id}`] = themeImage(o.sprite);
      if (o.draw) DRAW.part[id] = o.draw;
      ['card', 'evo', 'sprite', 'draw'].forEach((k) => delete o[k]);
      deepMerge(p, o);
    });
  }
  function applyTheme() {
    const T = THEME;
    const style = INK_STYLE ? 'ink' : 'blueprint';
    const pick = (o) => (o ? Object.assign({}, o.all || {}, o[style] || {}) : {});
    // words first, so a theme's own new text is never swapped twice
    if (T.words && Object.keys(T.words).length) {
      wordMap = {};
      Object.keys(T.words).forEach((k) => { wordMap[k.toLowerCase()] = T.words[k]; });
      const keys = Object.keys(wordMap).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      wordRx = new RegExp(`\\b(?:${keys.join('|')})\\b`, 'gi');
    }
    if (wordRx || T.say) {
      const seen = new Set();
      [PARTS, EVO, RIGS, IDENT, SITES, ENEMIES, MODS, PERKS, WAVE_EVENTS, DROPS, CONTRACTS, FEATS, KITS, PAINTS, MEDALS, WORKSHOP, HAZ, DAILY_MODS, RUN_TWISTS, MIX, OD].forEach((t) => swapTableText(t, seen));
      [NICE, CARD_TXT, EVO_CARD_TXT, BLUEPRINTS].forEach((t) => Object.keys(t).forEach((k) => { t[k] = swapWords(t[k]); }));
      Object.keys(GUIDE).forEach((k) => { GUIDE[k] = GUIDE[k].map(swapWords); });
      MASTERY_PERKS.forEach((s, i) => { MASTERY_PERKS[i] = swapWords(s); });
    }
    themeEnemies(T.enemies);
    themeParts(T.parts);
    mergeTable(RIGS, T.rigs);
    const sites = T.sites || {};
    Object.keys(sites).forEach((id) => { const o = Object.assign({}, sites[id]); if (o.blueprint) { o.bp = o.blueprint; delete o.blueprint; } mergeTable(SITES, { [id]: o }); });
    mergeTable(MODS, T.mods); mergeTable(PERKS, T.perks); mergeTable(WAVE_EVENTS, T.events); mergeTable(DROPS, T.drops);
    mergeTable(CONTRACTS, T.contracts); mergeTable(FEATS, T.feats); mergeTable(KITS, T.kits); mergeTable(PAINTS, T.paints);
    mergeTable(MEDALS, T.medals); mergeTable(WORKSHOP, T.workshop); mergeTable(HAZ, T.hazards);
    mergeTable(DAILY_MODS, T.twists); mergeTable(RUN_TWISTS, T.twists);
    // colours: `colors` = UI-on-canvas palette (P), `world` = ground/metal/rock palette (GFX), `css` = menu CSS variables
    deepMerge(P, pick(T.colors));
    deepMerge(GFX, pick(T.world));
    const css = pick(T.css);
    Object.keys(css).forEach((k) => document.documentElement.style.setProperty(k, css[k]));
    Object.keys(T.sprites || {}).forEach((k) => { THEME_IMG[k] = themeImage(T.sprites[k]); });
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
  // a ready-to-edit theme file with every current name and line of text (RIG.themeTemplate() in the console)
  function themeTemplate() {
    const pickT = (o, keys) => { const r = {}; keys.forEach((k) => { if (o[k] !== undefined && typeof o[k] !== 'function') r[k] = o[k]; }); return r; };
    const t = { name: 'My theme', words: {}, say: {}, ui: {}, enemies: {}, parts: {}, rigs: {}, sites: {}, events: {}, mods: {}, perks: {}, drops: {}, feats: {}, sfx: {}, sprites: {} };
    Object.keys(GUIDE).forEach((id) => {
      if (!ENEMIES[id]) return;
      const m = NICE[id] ? /^(.*?)(?:\s*\((.*)\))?$/.exec(NICE[id]) : null;
      t.enemies[id] = Object.assign({ name: GUIDE[id][0], about: GUIDE[id][1] }, m ? { plural: m[1], hint: m[2] || '' } : {}, ENEMIES[id].tip ? { tip: ENEMIES[id].tip } : {});
    });
    Object.keys(PARTS).forEach((id) => {
      t.parts[id] = Object.assign(pickT(PARTS[id], ['name', 'short']), CARD_TXT[id] ? { card: CARD_TXT[id] } : {});
      if (EVO[id]) t.parts[id].evo = Object.assign(pickT(EVO[id], ['name', 'short']), EVO_CARD_TXT[id] ? { card: EVO_CARD_TXT[id] } : {});
    });
    Object.keys(RIGS).forEach((id) => { t.rigs[id] = pickT(RIGS[id], ['name', 'blurb', 'how']); });
    Object.keys(SITES).forEach((id) => { t.sites[id] = pickT(SITES[id], ['name', 'twist', 'how']); });
    Object.keys(WAVE_EVENTS).forEach((id) => { t.events[id] = pickT(WAVE_EVENTS[id], ['name', 'ico']); });
    Object.keys(MODS).forEach((id) => { t.mods[id] = pickT(MODS[id], ['name', 'ico', 'desc']); });
    Object.keys(PERKS).forEach((id) => { t.perks[id] = pickT(PERKS[id], ['name', 'ico', 'desc']); });
    Object.keys(DROPS).forEach((id) => { t.drops[id] = pickT(DROPS[id], ['name', 'ico', 'txt', 'label']); });
    FEATS.forEach((f) => { t.feats[f.id] = pickT(f, ['name', 'ico', 'desc']); });
    return `// Theme file for Salvage Rig. Edit any value, delete what you don't change. Guide: THEMING.md\nwindow.RIG_THEME = ${JSON.stringify(t, null, 2)};\n`;
  }
  applyTheme();
  const GFX_BASE = Object.assign({}, GFX);
  let siteNow = null;
  function applySite(id) {
    if (siteNow === id) return;
    siteNow = id;
    Object.assign(GFX, GFX_BASE, (SITES[id] || SITES.quarry)[INK_STYLE ? 'ink' : 'bp']);
    groundCache = null;
  }
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // smooth lumpy blob path
  function blob(g, x, y, r, rnd, n = 8, wob = 0.28, sharp = false) {
    const pts = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + rnd() * 0.3;
      const rr = r * (1 - wob / 2 + rnd() * wob);
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * (Math.sin(a) > 0 ? 0.62 : 0.9)]);
    }
    g.beginPath();
    if (sharp) { // faceted rock silhouette
      pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.closePath();
      return;
    }
    for (let k = 0; k <= n; k++) {
      const p0 = pts[k % n];
      const p1 = pts[(k + 1) % n];
      const mx = (p0[0] + p1[0]) / 2;
      const my = (p0[1] + p1[1]) / 2;
      if (k === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p0[0], p0[1], mx, my);
    }
    g.closePath();
  }
  function rock(g, x, y, r, seed) {
    const shape = () => blob(g, x, y, r, seeded(seed), 7, 0.5, true);
    shape();
    g.fillStyle = GFX.rock; g.fill();
    // faceted planes: lit top, shaded side (pen-hatched)
    const rr = seeded(seed + 7);
    const cx = x + (rr() - 0.5) * r * 0.3;
    const cy = y - r * 0.05 + (rr() - 0.5) * r * 0.2;
    g.save(); shape(); g.clip();
    g.fillStyle = GFX.rockL;
    g.beginPath(); g.moveTo(x - r * 1.2, y - r * 0.15); g.lineTo(cx, cy); g.lineTo(x + r * 0.5, y - r * 1.2); g.lineTo(x - r * 1.2, y - r * 1.2); g.closePath(); g.fill();
    g.fillStyle = GFX.rockD;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(x + r * 1.2, y - r * 0.4); g.lineTo(x + r * 1.2, y + r * 1.2); g.lineTo(x - r * 0.5, y + r * 1.2); g.closePath(); g.fill();
    g.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.4)' : 'rgba(234,242,255,0.22)'; g.lineWidth = INK_STYLE ? 1 : 0.8;
    g.beginPath(); for (let k = 0; k < r * 2.4; k += 3.2) { g.moveTo(cx + k * 0.3, cy + k * 0.6); g.lineTo(cx + k * 0.3 + r, cy + k * 0.6 - r * 0.5); } g.stroke();
    g.strokeStyle = GFX.ink; g.lineWidth = Math.min(GFX.lineW, 0.6 + r * 0.06);
    g.beginPath(); g.moveTo(x - r * 1.2, y - r * 0.15); g.lineTo(cx, cy); g.lineTo(x + r * 0.5, y - r * 1.2); g.moveTo(cx, cy); g.lineTo(x + r * 0.2, y + r); g.stroke();
    g.restore();
    shape();
    g.lineWidth = Math.min(GFX.lineW, 0.8 + r * 0.12); g.strokeStyle = GFX.ink; g.stroke();
  }
  function crystal(g, x, y, s, rnd) {
    [[-0.55, 0.75, -0.3], [0, 1.15, 0], [0.55, 0.85, 0.32]].forEach(([dx, h, tilt]) => {
      g.save();
      g.translate(x + dx * 10 * s, y);
      g.rotate(tilt);
      g.beginPath(); g.moveTo(-5 * s, 0); g.lineTo(-4 * s, -18 * h * s); g.lineTo(0, -26 * h * s); g.lineTo(4 * s, -18 * h * s); g.lineTo(5 * s, 0); g.closePath();
      g.fillStyle = INK_STYLE ? GFX.crystal : 'rgba(255,226,138,0.22)'; g.fill();
      g.beginPath(); g.moveTo(0, -26 * h * s); g.lineTo(4 * s, -18 * h * s); g.lineTo(5 * s, 0); g.lineTo(0.5 * s, 0); g.closePath();
      g.fillStyle = INK_STYLE ? GFX.crystalD : 'rgba(255,226,138,0.1)'; g.fill();
      g.beginPath(); g.moveTo(-5 * s, 0); g.lineTo(-4 * s, -18 * h * s); g.lineTo(0, -26 * h * s); g.lineTo(4 * s, -18 * h * s); g.lineTo(5 * s, 0); g.closePath();
      g.strokeStyle = INK_STYLE ? GFX.ink : GFX.crystal; g.lineWidth = GFX.lineW * 0.8; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-2.5 * s, -3 * s); g.lineTo(-2 * s, -16 * h * s); g.stroke();
      g.restore();
    });
  }
  // The terrain is painted once per screen size: a drilled crater around the rig,
  // rubble on its rim, cracks radiating out, rock outcrops and ore crystals.
  let groundCache = null;
  // Sit-In: a sheet of paper with doodles for whichever place the tree is in
  // Tree's Company: the afternoon wears on (the light warms wave by wave) and some runs get a breeze or a drizzle.
  // Screen space, drawn over the page; nothing here is tappable. Not on the 3 A.M. site.
  let sky = []; let skyT = 0;
  function drawSky() {
    if (!window.STICK || !G || G.siteId === 'shaft' || G.state === 'title') return;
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
    const K = window.STICK;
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
    const key = `${Math.round(spawnR)}|${S.toFixed(3)}|${siteNow}`;
    const site = SITES[siteNow] || SITES.quarry;
    if (groundCache && groundCache.key === key) return groundCache;
    const R = Math.ceil(Math.max(spawnR, viewR));
    const px = Math.min(2800, Math.ceil(2 * R * S));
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
    if (window.STICK) { paperGround(g, R, rnd, site); groundCache = { key, c, R }; return groundCache; }
    // soft blotches of lighter / darker ground
    for (let i = 0; i < 46; i++) {
      g.globalAlpha = INK_STYLE ? rand(0.18, 0.35) : rand(0.25, 0.45);
      g.fillStyle = rnd() < 0.5 ? GFX.ground2 : GFX.groundL;
      blob(g, (rnd() * 2 - 1) * R, (rnd() * 2 - 1) * R, 60 + rnd() * 200, rnd, 9, 0.4);
      g.fill();
    }
    g.globalAlpha = 1;
    // sediment streaks
    g.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.12)' : 'rgba(234,242,255,0.07)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 36; i++) {
      const x = (rnd() * 2 - 1) * R;
      const y = (rnd() * 2 - 1) * R;
      const L = 60 + rnd() * 160;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y + (rnd() - 0.5) * 30, x + L, y + (rnd() - 0.5) * 20); g.stroke();
    }
    // pebbles & grit
    for (let i = 0; i < 520; i++) {
      g.fillStyle = rnd() < 0.6 ? (INK_STYLE ? 'rgba(30,26,23,0.22)' : 'rgba(234,242,255,0.12)') : (INK_STYLE ? 'rgba(255,240,215,0.22)' : 'rgba(10,30,60,0.35)');
      const s = 1 + rnd() * 2.6;
      g.fillRect((rnd() * 2 - 1) * R, (rnd() * 2 - 1) * R, s, s);
    }
    // the drilled crater
    const cg = g.createRadialGradient(0, 0, 60, 0, 0, 220);
    cg.addColorStop(0, INK_STYLE ? 'rgba(70,48,28,0.55)' : 'rgba(8,26,52,0.55)');
    cg.addColorStop(0.7, INK_STYLE ? 'rgba(70,48,28,0.25)' : 'rgba(8,26,52,0.25)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = cg;
    g.beginPath(); g.arc(0, 0, 220, 0, TAU); g.fill();
    g.setLineDash([2, 7]);
    g.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.3)' : 'rgba(234,242,255,0.25)';
    g.lineWidth = 1.5;
    [150, 178].forEach((r) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); });
    g.setLineDash([]);
    // radiating cracks from the drilling
    for (let i = 0; i < 14; i++) {
      let a = (i / 14) * TAU + rnd() * 0.3;
      let r = 112;
      let x = Math.cos(a) * r;
      let y = Math.sin(a) * r;
      const len = 120 + rnd() * 240;
      g.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.6)' : 'rgba(234,242,255,0.45)';
      g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < len; s += 18) {
        a += (rnd() - 0.5) * 0.35;
        r += 18;
        x = Math.cos(a) * r + (rnd() - 0.5) * 6;
        y = Math.sin(a) * r + (rnd() - 0.5) * 6;
        g.lineTo(x, y);
        g.lineWidth = Math.max(0.8, 2.4 - s / 120);
      }
      if (site.lava) { // glowing lava in the cracks
        g.save();
        g.strokeStyle = 'rgba(255,110,40,0.35)'; g.lineWidth = 9; g.stroke();
        g.strokeStyle = 'rgba(255,190,90,0.95)'; g.lineWidth = 2.6; g.stroke();
        g.restore();
      } else g.stroke();
    }
    // rubble ring (kept sparse and soft: this is where enemies crowd, so they must read clearly)
    g.globalAlpha = 0.6;
    for (let i = 0; i < 34; i++) {
      const a = rnd() * TAU;
      const r = 162 + rnd() * 48;
      rock(g, Math.cos(a) * r, Math.sin(a) * r, 3 + rnd() * 7, (rnd() * 1e9) | 0);
    }
    g.globalAlpha = 1;
    // outcrops and ore further out
    for (let i = 0; i < 22; i++) {
      const a = rnd() * TAU;
      const r = 320 + rnd() * (R - 360);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      rock(g, x, y, 20 + rnd() * 34, (rnd() * 1e9) | 0);
      if (rnd() < 0.6) rock(g, x + (rnd() - 0.5) * 60, y + 18 + rnd() * 16, 8 + rnd() * 12, (rnd() * 1e9) | 0);
    }
    for (let i = 0; i < (site.gems ? 46 : site.goldDust ? 34 : 12); i++) {
      const a = rnd() * TAU;
      const r = (site.gems ? 200 : 260) + rnd() * (R - 300);
      crystal(g, Math.cos(a) * r, Math.sin(a) * r, (site.gems ? 0.9 : 0.8) + rnd() * (site.gems ? 1.1 : 0.7), rnd);
    }
    if (siteNow === 'quarry') { // Copper Quarry: copper veins in the rock, and survey stakes with little flags
      for (let i = 0; i < 7; i++) {
        let a = rnd() * TAU; let r = 280 + rnd() * (R - 360);
        let x = Math.cos(a) * r; let y = Math.sin(a) * r;
        const dir = rnd() * TAU; const pts = [[x, y]];
        for (let s2 = 0; s2 < 6 + rnd() * 5; s2++) { x += Math.cos(dir + (rnd() - 0.5) * 1.1) * 16; y += Math.sin(dir + (rnd() - 0.5) * 1.1) * 16; pts.push([x, y]); }
        const line = () => { g.beginPath(); pts.forEach(([px2, py2], j) => g[j ? 'lineTo' : 'moveTo'](px2, py2)); };
        g.strokeStyle = INK_STYLE ? 'rgba(120,64,30,0.55)' : 'rgba(255,150,90,0.18)'; g.lineWidth = 8; line(); g.stroke();
        g.strokeStyle = INK_STYLE ? '#D9692B' : 'rgba(255,170,110,0.7)'; g.lineWidth = 2.6; line(); g.stroke();
        pts.forEach(([px2, py2], j) => { // glints and green patina flecks along the vein
          if (j % 2) { g.fillStyle = INK_STYLE ? 'rgba(255,220,170,0.95)' : 'rgba(255,225,190,0.9)'; g.fillRect(px2 - 1.2, py2 - 1.2, 2.4, 2.4); }
          if (rnd() < 0.35) { g.fillStyle = INK_STYLE ? 'rgba(92,192,154,0.8)' : 'rgba(120,230,190,0.45)'; g.beginPath(); g.arc(px2 + (rnd() - 0.5) * 12, py2 + (rnd() - 0.5) * 12, 2 + rnd() * 1.5, 0, TAU); g.fill(); }
        });
      }
      for (let i = 0; i < 8; i++) { // survey stakes ring
        const a = (i / 8) * TAU + rnd() * 0.4; const r = 250 + rnd() * 30;
        const x = Math.cos(a) * r; const y = Math.sin(a) * r;
        g.strokeStyle = INK_STYLE ? '#5C3A21' : 'rgba(234,242,255,0.55)'; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 25); g.stroke();
        g.fillStyle = INK_STYLE ? '#D9692B' : 'rgba(255,154,74,0.85)';
        g.beginPath(); g.moveTo(x, y - 25); g.lineTo(x + 14, y - 20); g.lineTo(x, y - 15); g.closePath(); g.fill();
        if (INK_STYLE) { g.strokeStyle = '#1E1A17'; g.lineWidth = 1; g.stroke(); }
        g.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.25)' : 'rgba(4,14,32,0.3)'; g.beginPath(); g.ellipse(x + 2, y + 1, 4, 1.6, 0, 0, TAU); g.fill();
      }
    }
    if (site.goldDust) { // Gold Rush: old mine-cart tracks running in from the dark, carts full of gold, nugget piles
      const tieC = INK_STYLE ? 'rgba(92,58,33,0.8)' : 'rgba(234,242,255,0.26)';
      const railC = INK_STYLE ? 'rgba(30,26,23,0.85)' : 'rgba(234,242,255,0.62)';
      const nug = (x, y, s) => { // a little gold nugget with a shine
        g.fillStyle = INK_STYLE ? '#E0AE35' : 'rgba(255,214,107,0.85)';
        blob(g, x, y, s, rnd, 6, 0.35); g.fill();
        g.strokeStyle = INK_STYLE ? '#1E1A17' : 'rgba(255,240,200,0.7)'; g.lineWidth = INK_STYLE ? 1.4 : 1; g.stroke();
        g.fillStyle = 'rgba(255,250,225,0.8)'; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.3, s * 0.22, 0, TAU); g.fill();
      };
      const a0 = rnd() * TAU;
      for (let t = 0; t < 2; t++) {
        const a = a0 + t * (2.4 + rnd() * 1.2);
        const bend = (rnd() < 0.5 ? -1 : 1) * (0.18 + rnd() * 0.15);
        const r0 = R * 0.98; const r1 = 330 + rnd() * 50;
        const at = (u) => { const r = r0 + (r1 - r0) * u; const aa = a + Math.sin(u * Math.PI * 0.9) * bend; return [Math.cos(aa) * r, Math.sin(aa) * r]; };
        const N = Math.ceil((r0 - r1) / 15);
        const rails = [[], []];
        for (let i = 0; i <= N; i++) {
          const u = i / N; const [x, y] = at(u); const [x2, y2] = at(Math.min(1, u + 0.01)); const [x1, y1] = at(Math.max(0, u - 0.01));
          const dx = x2 - x1; const dy = y2 - y1; const dl = Math.hypot(dx, dy) || 1; const nx = -dy / dl; const ny = dx / dl;
          if (rnd() > 0.12) { g.strokeStyle = tieC; g.lineWidth = 6; g.beginPath(); g.moveTo(x - nx * 15, y - ny * 15); g.lineTo(x + nx * 15, y + ny * 15); g.stroke(); }
          rails[0].push([x - nx * 9, y - ny * 9]); rails[1].push([x + nx * 9, y + ny * 9]);
        }
        g.strokeStyle = railC; g.lineWidth = 2.6;
        rails.forEach((rl) => { g.beginPath(); rl.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); });
        // the cart at the end of the line, heaped with nuggets
        const [cx, cy] = at(0.93); const [ex, ey] = at(1);
        const ca = Math.atan2(ey - cy, ex - cx);
        g.save(); g.translate(cx, cy); g.rotate(ca); g.scale(1.5, 1.5);
        g.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.25)' : 'rgba(4,14,32,0.35)'; g.fillRect(-15, -13, 34, 30);
        g.fillStyle = INK_STYLE ? '#6C6F6A' : 'rgba(20,48,88,0.95)'; g.strokeStyle = INK_STYLE ? '#1E1A17' : 'rgba(234,242,255,0.6)'; g.lineWidth = 2;
        g.beginPath(); g.rect(-17, -14, 34, 28); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-17, -4); g.lineTo(17, -4); g.moveTo(-17, 6); g.lineTo(17, 6); g.lineWidth = 1; g.stroke();
        g.restore();
        for (let q = 0; q < 8; q++) nug(cx + (rnd() - 0.5) * 32, cy + (rnd() - 0.5) * 24, 5 + rnd() * 3.5);
        // buffer stop
        g.strokeStyle = railC; g.lineWidth = 3;
        const nx = -Math.sin(ca); const ny = Math.cos(ca);
        g.beginPath(); g.moveTo(ex - nx * 16, ey - ny * 16); g.lineTo(ex + nx * 16, ey + ny * 16); g.stroke();
      }
      // loose nugget piles further out
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU; const r = 300 + rnd() * (R - 340);
        const x = Math.cos(a) * r; const y = Math.sin(a) * r;
        for (let q = 0; q < 3 + Math.floor(rnd() * 3); q++) nug(x + (rnd() - 0.5) * 26, y + (rnd() - 0.5) * 18, 4 + rnd() * 3.5);
      }
    }
    if (site.snow) { // drifts and frost sparkle
      for (let i = 0; i < 26; i++) {
        g.globalAlpha = INK_STYLE ? 0.55 : 0.18;
        g.fillStyle = '#FFFFFF';
        blob(g, (rnd() * 2 - 1) * R, (rnd() * 2 - 1) * R, 30 + rnd() * 90, rnd, 9, 0.5);
        g.fill();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect((rnd() * 2 - 1) * R, (rnd() * 2 - 1) * R, 1.6, 1.6); }
    }
    if (site.lava) { // lava pools
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU;
        const r = 300 + rnd() * (R - 330);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        const lg = g.createRadialGradient(x, y, 2, x, y, 46);
        lg.addColorStop(0, 'rgba(255,210,120,0.95)'); lg.addColorStop(0.5, 'rgba(255,110,40,0.8)'); lg.addColorStop(1, 'rgba(120,30,10,0)');
        g.fillStyle = lg;
        blob(g, x, y, 24 + rnd() * 26, rnd, 8, 0.5);
        g.fill();
      }
    }
    // blueprint: drafting grid and range annotations on top
    if (!INK_STYLE) {
      g.lineWidth = 1;
      for (let x = -R - (-R % 40); x <= R; x += 40) {
        g.strokeStyle = Math.round(x) % 200 === 0 ? 'rgba(234,242,255,0.11)' : 'rgba(234,242,255,0.045)';
        g.beginPath(); g.moveTo(x, -R); g.lineTo(x, R); g.stroke();
      }
      for (let y = -R - (-R % 40); y <= R; y += 40) {
        g.strokeStyle = Math.round(y) % 200 === 0 ? 'rgba(234,242,255,0.11)' : 'rgba(234,242,255,0.045)';
        g.beginPath(); g.moveTo(-R, y); g.lineTo(R, y); g.stroke();
      }
      g.fillStyle = 'rgba(234,242,255,0.4)';
      g.font = "500 11px 'Shantell Sans', sans-serif";
      [[230, 'R 230 · CRATER'], [420, 'R 420'], [620, 'R 620']].forEach(([r, t]) => {
        g.setLineDash([10, 8]); g.strokeStyle = 'rgba(234,242,255,0.12)';
        g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.setLineDash([]);
      });
    }
    groundCache = { key, c, R };
    return groundCache;
  }
  function drawDecals() {
    G.decals.forEach((d) => {
      const a = clamp(d.life / d.max, 0, 1);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = a * (d.kind === 'scorch' ? 0.55 : 0.4);
      if (window.STICK) { // Tree's Company: a few quick pencil marks, not a burn (the paper stays clean)
        ctx.globalAlpha = a * 0.22;
        ctx.strokeStyle = '#23264D'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        for (let k = 0; k < 5; k++) { const aa = k * 1.26; ctx.beginPath(); ctx.moveTo(Math.cos(aa) * d.r * 0.35, Math.sin(aa) * d.r * 0.35); ctx.lineTo(Math.cos(aa + 0.15) * d.r * 0.7, Math.sin(aa + 0.15) * d.r * 0.7); ctx.stroke(); }
      } else if (d.kind === 'scorch') {
        const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, d.r);
        sg.addColorStop(0, INK_STYLE ? 'rgba(30,22,16,0.9)' : 'rgba(5,15,32,0.85)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(0, 0, d.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.6)' : 'rgba(234,242,255,0.35)';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 6; k++) { const aa = k * 1.05; ctx.beginPath(); ctx.moveTo(Math.cos(aa) * d.r * 0.3, Math.sin(aa) * d.r * 0.3); ctx.lineTo(Math.cos(aa + 0.2) * d.r * 0.9, Math.sin(aa + 0.2) * d.r * 0.9); ctx.stroke(); }
      } else {
        ctx.fillStyle = INK_STYLE ? '#5C4F44' : 'rgba(255,138,122,0.5)';
        for (let k = 0; k < 7; k++) { const aa = k * 0.9; const rr = d.r * (0.4 + (k % 3) * 0.25); ctx.beginPath(); ctx.ellipse(Math.cos(aa) * rr, Math.sin(aa) * rr, d.r * 0.22, d.r * 0.14, aa, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    });
  }
  // red "INCOMING" lanes show where packs will come from (live during waves; the next wave on the reward screen)
  const DANGER_RGB = INK_STYLE ? '201,52,42' : '255,72,72';
  function dangerList() {
    if (G.state === 'playing') return G.plan.pushes.filter(incoming).map((p) => ({ dir: p.dir, live: true, boss: p.boss, fade: G.waveT < p.t ? 1 : clamp(1 - (G.waveT - p.t) / (p.types.length * 0.22 + 4), 0, 1) }));
    if ((G.state === 'reward' || G.state === 'placing') && G.plan) return G.plan.dirs.map((n) => ({ dir: DIRS.find((d) => d.name === n), live: false }));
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
  // while placing: a gold ghost of the new part's cone at every slot it could go, so you see what each choice covers
  function drawGhostCones() {
    if (G.state !== 'placing' || !G.placing) return;
    const d = PARTS[G.placing];
    if (!d || d.field || !d.range || !d.arc || G.placing === 'shield') return;
    const st = stats({ type: G.placing, lvl: 1 });
    const r = Math.min(st.range, 230);
    const pulse = 0.5 + Math.sin(G.t * 4) * 0.2;
    G.slots.forEach((slot, i) => {
      const act = placeAction(i);
      if (act !== 'add' && act !== 'replace') return;
      const pos = slotWorld(i);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.arc(pos.x, pos.y, r, pos.a - st.arc, pos.a + st.arc);
      ctx.closePath();
      ctx.fillStyle = `rgba(255,214,107,${0.07 * pulse})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,214,107,${0.55 * pulse})`;
      ctx.lineWidth = 2 * wtx();
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.restore();
    });
  }
  function drawCones() {
    drawGhostCones();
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
          ctx.strokeStyle = INK_STYLE ? `rgba(62,138,128,${0.35 - k * 0.1})` : `rgba(168,236,255,${0.45 - k * 0.12})`;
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
      g.addColorStop(0, `${cc}${((p.type === 'frost' ? 0.22 : 0.14) + p.fireT * 0.3) * (window.STICK ? 0.6 : 1)})`);
      g.addColorStop(1, `${cc}0)`);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.arc(pos.x, pos.y, r, pos.a - st.arc, pos.a + st.arc);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = p.type === 'frost' ? 'rgba(168,236,255,0.55)' : window.STICK ? 'rgba(35,38,77,0.14)' : (INK_STYLE ? 'rgba(30,26,23,0.35)' : 'rgba(234,242,255,0.4)');
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.restore();
    });
  }
  // annular sector helper (hull armour plates)
  function sector(r0, r1, a0, a1) {
    ctx.beginPath();
    ctx.arc(0, 0, r1, a0, a1);
    ctx.arc(0, 0, r0, a1, a0, true);
    ctx.closePath();
  }
  function bolt(x, y, r = 2.2) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = GFX.metalL; ctx.fill();
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1; ctx.stroke();
  }
  // every rig wears its own trim on the hull rim, so you can tell them apart at a glance.
  // Details sit between the slot arms (at 22.5° offsets) so they never hide a part.
  function drawRigTrim(id, t) {
    if (!id || id === 'prospector') return;
    const gaps = Array.from({ length: 8 }, (_, k) => (k / 8) * TAU + TAU / 16)
      .filter((a) => !G.slots.some((sl) => sl.open && (sl.r || SLOT_R) > SLOT_R && Math.abs(angDiff(sl.ang, a)) < 0.1)); // skip open outrigger booms
    const ink = GFX.ink;
    const R0 = 56; // on the armour plates, inside the hull health ring
    ctx.save();
    const nub = (a, r0, r1, w, fill) => { // a little block standing off the rim
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(r0, -w); ctx.lineTo(r1, -w * 0.7); ctx.lineTo(r1, w * 0.7); ctx.lineTo(r0, w); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    };
    if (id === 'bastion') { // heavy riveted armour blocks
      gaps.forEach((a) => { nub(a, R0 - 4, R0 + 9, 9, GFX.metalL); bolt(Math.cos(a) * (R0 + 3), Math.sin(a) * (R0 + 3), 1.8); });
      ctx.beginPath(); ctx.arc(0, 0, R0 + 2.5, 0, TAU); ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (id === 'overclocker') { // glowing heat fins that pulse
      const hot = 0.5 + Math.sin(t * 4) * 0.3;
      gaps.forEach((a) => {
        for (let j = -1; j <= 1; j++) nub(a + j * 0.09, R0 - 2, R0 + 7, 2.2, GFX.metalD);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(Math.cos(a) * (R0 + 3), Math.sin(a) * (R0 + 3), 11, '255,130,50', hot * 0.6); ctx.restore();
      });
    } else if (id === 'tinker') { // tiny gears and an antenna
      gaps.forEach((a, k) => {
        const x = Math.cos(a) * (R0 + 3); const y = Math.sin(a) * (R0 + 3);
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * (k % 2 ? 1.5 : -1.5));
        ctx.beginPath();
        for (let j = 0; j < 12; j++) { const aa = (j / 12) * TAU; const rr = j % 2 ? 4.2 : 6; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(aa) * rr, Math.sin(aa) * rr); }
        ctx.closePath(); ctx.fillStyle = k % 2 ? GFX.metalL : GFX.hazard; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.restore();
      });
      ctx.save(); ctx.rotate(gaps[7]); ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(R0 + 6, 0); ctx.lineTo(R0 + 18, 0); ctx.stroke();
      ctx.fillStyle = (t * 2) % 1 < 0.5 ? P.good : P.danger; ctx.beginPath(); ctx.arc(R0 + 19, 0, 2.8, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (id === 'golden') { // gilded rim with a sliding shine
      ctx.lineWidth = 4.5; ctx.strokeStyle = P.gold; ctx.beginPath(); ctx.arc(0, 0, R0 + 2, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.2; ctx.strokeStyle = ink; ctx.beginPath(); ctx.arc(0, 0, R0 + 4.5, 0, TAU); ctx.stroke();
      const sh = (t * 0.9) % TAU;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,250,220,0.75)';
      ctx.beginPath(); ctx.arc(0, 0, R0 + 2, sh, sh + 0.5); ctx.stroke(); ctx.restore();
      gaps.forEach((a) => { const x = Math.cos(a) * (R0 + 2); const y = Math.sin(a) * (R0 + 2); ctx.fillStyle = P.gold; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 3, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 3, y); ctx.closePath(); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke(); });
    } else if (id === 'navigator') { // range-finder ticks around the rim
      ctx.strokeStyle = INK_STYLE ? ink : '#BFE6FF'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let k = 0; k < 48; k++) { const a = (k / 48) * TAU; const r1 = R0 + (k % 6 === 0 ? 9 : 4); ctx.moveTo(Math.cos(a) * (R0 + 1), Math.sin(a) * (R0 + 1)); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); }
      ctx.stroke();
    } else if (id === 'trapper') { // hazard chevrons
      gaps.forEach((a) => { ctx.save(); ctx.rotate(a); ctx.fillStyle = GFX.hazard; ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(R0 - 1, -6); ctx.lineTo(R0 + 8, 0); ctx.lineTo(R0 - 1, 6); ctx.lineTo(R0 + 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); });
    } else if (id === 'contractor') { // yellow-and-black caution band
      ctx.lineWidth = 5; ctx.strokeStyle = '#FFD24A'; ctx.beginPath(); ctx.arc(0, 0, R0 + 2.5, 0, TAU); ctx.stroke();
      ctx.setLineDash([5, 5]); ctx.strokeStyle = '#1E1A17'; ctx.beginPath(); ctx.arc(0, 0, R0 + 2.5, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 1.2; ctx.strokeStyle = ink; ctx.beginPath(); ctx.arc(0, 0, R0 + 5, 0, TAU); ctx.stroke();
    } else if (id === 'pulsar') { // cyan emitter nodes that ripple outward in turn
      gaps.forEach((a, k) => {
        const x = Math.cos(a) * (R0 + 3); const y = Math.sin(a) * (R0 + 3);
        const ph = (t * 1.2 + k / 8) % 1;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(x, y, 9 + ph * 5, '140,220,255', 0.55 * (1 - ph)); ctx.restore();
        ctx.fillStyle = '#8FE3FF'; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, TAU); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.stroke();
      });
    } else if (id === 'daredevil') { // red flame decals licking off the rim
      gaps.forEach((a) => { ctx.save(); ctx.rotate(a); const f = 1 + Math.sin(t * 9 + a * 3) * 0.12;
        ctx.beginPath(); ctx.moveTo(R0 - 2, -6); ctx.quadraticCurveTo(R0 + 6 * f, -5, R0 + 12 * f, 0); ctx.quadraticCurveTo(R0 + 5 * f, 1, R0 + 7 * f, 5); ctx.quadraticCurveTo(R0 + 2, 4, R0 - 2, 6); ctx.closePath();
        ctx.fillStyle = '#FF5A3C'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(R0, -2); ctx.quadraticCurveTo(R0 + 5 * f, -1, R0 + 7 * f, 1); ctx.quadraticCurveTo(R0 + 3, 2, R0, 2); ctx.fillStyle = '#FFC34A'; ctx.fill(); ctx.restore(); });
    } else if (id === 'conductor') { // music notes on the rim that hop on the beat
      const bp = beatPulse();
      gaps.forEach((a, k) => { ctx.save(); ctx.rotate(a); ctx.translate(R0 + 4, 0); ctx.rotate(-a + Math.PI / 2 * 0); ctx.rotate(a + Math.PI / 2);
        const s2 = 1 + (k % 2 ? bp : 1 - bp) * 0.25;
        ctx.scale(s2, s2);
        ctx.fillStyle = k % 2 ? P.gold : '#B9A2FF'; ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(-2, 3, 3.4, 2.6, -0.4, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(1.2, 2.5); ctx.lineTo(1.2, -6); ctx.lineTo(5, -4.5); ctx.stroke();
        ctx.restore(); });
    } else if (id === 'storm') { // little lightning bolts that flicker on and off
      gaps.forEach((a, k) => { if (Math.sin(t * 7 + k * 2.1) < -0.2) return; ctx.save(); ctx.rotate(a); ctx.translate(R0 + 2, 0);
        ctx.beginPath(); ctx.moveTo(-1, -6); ctx.lineTo(3, -1); ctx.lineTo(0, 0); ctx.lineTo(4, 6); ctx.lineTo(-2, 1); ctx.lineTo(1, 0); ctx.closePath();
        ctx.fillStyle = '#A8ECFF'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke(); ctx.restore(); });
    } else if (id === 'alchemist') { // glowing vials: acid green, flame orange, frost blue
      const cols = ['#9BE15D', '#FF8A3C', '#8FE3FF'];
      gaps.forEach((a, k) => { const x = Math.cos(a) * (R0 + 3); const y = Math.sin(a) * (R0 + 3); const c = cols[k % 3];
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(x, y, 9, c === '#9BE15D' ? '155,225,93' : c === '#FF8A3C' ? '255,138,60' : '143,227,255', 0.35 + Math.sin(t * 3 + k) * 0.15); ctx.restore();
        ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = c; ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 1.5, 3.6, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = GFX.metalL; ctx.fillRect(-1.3, -5, 2.6, 3.5); ctx.strokeRect(-1.3, -5, 2.6, 3.5);
        ctx.restore(); });
    }
    ctx.restore();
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
    const od = G.od && G.od.active > 0;
    const hurt = rig.hurtT > 0;
    // bark chips fly off when the tree gets hit
    if (hurt && t - treeHurtSeen > 0.12 && !calmFx) {
      treeHurtSeen = t;
      for (let k = 0; k < 3; k++) { const a = rand(0, TAU); treeChips.push({ x: Math.cos(a) * 50, y: Math.sin(a) * 50, vx: Math.cos(a) * rand(80, 160), vy: Math.sin(a) * rand(80, 160) - 60, r: rand(0, 6), vr: rand(-12, 12), life: 0.8 }); }
    }
    // the trunk's shadow
    ctx.fillStyle = 'rgba(35,38,77,0.12)';
    ctx.beginPath(); ctx.ellipse(10, 16, 112, 100, 0, 0, TAU); ctx.fill();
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
    // the canopy: a lumpy ring of leaves. Lumps go bare as the bark drops.
    const N = 18;
    const leafy = Math.ceil(N * (0.35 + pct * 0.65));
    const order = [0, 9, 4, 13, 2, 11, 6, 15, 1, 10, 5, 14, 3, 12, 7, 16, 8, 17];
    const bare = new Set(order.slice(leafy));
    const TS = { sequoia: { fill: '#A9CC86', alt: '#93BD72', big: 1.1 }, apple: { apples: 1 }, cactus: { fill: '#B9D99A', alt: '#A3CB80', spines: 1 }, xmas: { fill: '#86B77F', alt: '#73A86C', baubles: 1 } }[G.rigId] || {};
    const pump = G.state === 'playing' ? beatPulse() * (G.fever > 0 ? 0.05 : 0.022) : 0; // the canopy breathes on the beat
    const bloom = (od ? 1.12 + Math.sin(t * 10) * 0.03 : 1) * (TS.big || 1) * (1 + pump);
    ctx.save(); ctx.scale(bloom, bloom);
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU + 0.1;
      const r = 50 + Math.sin(k * 2.3) * 4;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const lr = 19 + Math.sin(k * 1.7) * 3 + Math.sin(t * 2 + k) * 0.8;
      if (bare.has(k)) { // a bare twig instead
        K.pen(ctx, 2, K.INK); K.ln(ctx, x * 0.6, y * 0.6, x * 1.15, y * 1.15, 0.8); K.ln(ctx, x, y, x + Math.cos(a + 0.8) * 10, y + Math.sin(a + 0.8) * 10, 0.4);
        continue;
      }
      K.pen(ctx, 2.2, K.INK);
      K.circ(ctx, x, y, lr, hurt ? '#F2C9BF' : (k % 3 ? TS.fill || K.LEAF : TS.alt || '#BFD99F'));
      if (TS.apples && k % 2 === 0) { K.dot(ctx, x + 6, y - 2, 4.2, '#D9483B'); K.dot(ctx, x + 7.5, y - 3.5, 1.2, '#FFFFFF'); }
      if (TS.spines) { K.pen(ctx, 1.2, K.INK); for (let j = 0; j < 3; j++) { const sa = a + (j - 1) * 0.5; K.ln(ctx, x + Math.cos(sa) * lr * 0.9, y + Math.sin(sa) * lr * 0.9, x + Math.cos(sa) * (lr + 6), y + Math.sin(sa) * (lr + 6), 0); } }
      if (TS.baubles && k % 2 === 1) { K.pen(ctx, 1.2, K.INK); K.circ(ctx, x + 4, y + 4, 3.6, ['#D9483B', '#E9B634', '#4A7BD1'][k % 3]); }
      if (od && k % 2 === 0) { K.dot(ctx, x + 5, y - 4, 3.2, '#F4A6C0'); K.dot(ctx, x - 6, y + 3, 2.6, '#FFFFFF'); }
    }
    // fill the middle so the lumps read as one canopy
    ctx.fillStyle = hurt ? '#F2C9BF' : TS.fill || K.LEAF; ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.fill();
    ctx.restore();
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
    if (window.STICK) { drawTree(); if (G && G.tb !== undefined) drawTreeBeat(); return; }
    const rig = G.rig;
    const t = G.t;
    // contact shadow under the whole platform
    ctx.fillStyle = INK_STYLE ? 'rgba(30,20,10,0.35)' : 'rgba(4,14,30,0.45)';
    ctx.beginPath(); ctx.ellipse(6, 12, 124, 112, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.rotate(rig.angle);
    // mount arms out to each open slot
    G.slots.forEach((s) => {
      if (!s.open) return;
      ctx.save();
      ctx.rotate(s.ang);
      const SR = s.r || SLOT_R;
      if (SR > SLOT_R) { // outrigger boom: a long braced truss
        ctx.beginPath(); ctx.moveTo(HULL_R - 6, -7); ctx.lineTo(SR - 12, -5); ctx.lineTo(SR - 12, 5); ctx.lineTo(HULL_R - 6, 7); ctx.closePath();
        ctx.fillStyle = GFX.metalD; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = GFX.lineW; ctx.stroke();
        ctx.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.55)' : 'rgba(234,242,255,0.45)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let x = HULL_R; x < SR - 20; x += 14) { ctx.moveTo(x, -5); ctx.lineTo(x + 7, 5); ctx.lineTo(x + 14, -5); }
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.beginPath(); ctx.moveTo(HULL_R - 6, -9); ctx.lineTo(SLOT_R - 12, -6); ctx.lineTo(SLOT_R - 12, 6); ctx.lineTo(HULL_R - 6, 9); ctx.closePath();
      ctx.fillStyle = GFX.metalD; ctx.fill();
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = GFX.lineW; ctx.stroke();
      ctx.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.5)' : 'rgba(234,242,255,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(HULL_R, 0); ctx.lineTo(SLOT_R - 14, 0); ctx.stroke();
      // hydraulic line
      ctx.strokeStyle = GFX.hazard; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(HULL_R, 5); ctx.quadraticCurveTo((HULL_R + SLOT_R) / 2, 9, SLOT_R - 14, 4); ctx.stroke();
      ctx.restore();
    });
    // outer armour: 16 plates, alternating tone
    for (let k = 0; k < 16; k++) {
      const a0 = (k / 16) * TAU + 0.02;
      const a1 = ((k + 1) / 16) * TAU - 0.02;
      sector(50, HULL_R, a0, a1);
      const pj = G.paint && G.paint.a ? G.paint : null;
      ctx.fillStyle = rig.hurtT > 0 ? P.danger : pj ? (k % 2 ? pj.a : pj.b) : (k % 2 ? GFX.metal : GFX.metalL);
      ctx.fill();
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = GFX.lineW * 0.8; ctx.stroke();
      const am = (a0 + a1) / 2;
      bolt(Math.cos(am) * 58, Math.sin(am) * 58, 1.8);
    }
    ctx.beginPath(); ctx.arc(0, 0, HULL_R, 0, TAU); ctx.strokeStyle = GFX.ink; ctx.lineWidth = GFX.lineW + 1.2; ctx.stroke();
    drawRigTrim(G.rigId, t);
    // hazard-striped collar
    ctx.lineWidth = 7;
    ctx.strokeStyle = G.paint && G.paint.stripe ? G.paint.stripe : GFX.hazard;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.stroke();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = INK_STYLE ? '#1E1A17' : '#0B2547';
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = GFX.lineW; ctx.strokeStyle = GFX.ink;
    ctx.beginPath(); ctx.arc(0, 0, 49.5, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 42.5, 0, TAU); ctx.stroke();
    // inner deck with vents
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fillStyle = GFX.deck; ctx.fill();
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + (k * Math.PI) / 2);
      ctx.translate(31, 0);
      ctx.fillStyle = GFX.metalDD; ctx.fillRect(-5, -7, 10, 14);
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.2; ctx.strokeRect(-5, -7, 10, 14);
      ctx.beginPath(); for (let j = -4; j <= 4; j += 3) { ctx.moveTo(-4, j); ctx.lineTo(4, j); } ctx.stroke();
      ctx.restore();
    }
    // facing pointer: a faint gold line from the notch, so where the front points is always readable
    if (G.state === 'playing') {
      ctx.save();
      ctx.strokeStyle = P.gold; ctx.globalAlpha = 0.45; ctx.lineWidth = 2.5 * wtx(); ctx.setLineDash([6, 7]); ctx.lineDashOffset = -G.t * 30;
      ctx.beginPath(); ctx.moveTo(0, -HULL_R - 34); ctx.lineTo(0, -HULL_R - 150); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 0.55; ctx.fillStyle = P.gold;
      ctx.beginPath(); ctx.moveTo(0, -HULL_R - 164); ctx.lineTo(-7, -HULL_R - 148); ctx.lineTo(7, -HULL_R - 148); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // gold notch marks the rig's front so turning is easy to read
    ctx.beginPath(); ctx.moveTo(0, -HULL_R - 4); ctx.lineTo(-8, -HULL_R + 9); ctx.lineTo(8, -HULL_R + 9); ctx.closePath();
    ctx.fillStyle = P.gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.5; ctx.stroke();
    if (G.state === 'playing' || G.state === 'paused') { // Repulse charge: a cyan ring on the deck, glowing when ready
      const ready = !G.pulseCd;
      ctx.lineWidth = 3;
      ctx.strokeStyle = ready ? `rgba(168,236,255,${0.6 + Math.sin(t * 6) * 0.3})` : 'rgba(168,236,255,0.35)';
      ctx.beginPath(); ctx.arc(0, 0, 38, -Math.PI / 2 - rig.angle, -Math.PI / 2 - rig.angle + TAU * (1 - G.pulseCd / (G.pulseMax || PULSE_CD))); ctx.stroke();
    }
    if (G.frozenHull) { // frozen by Cryo Beetles
      ctx.strokeStyle = `rgba(190,235,255,${0.55 + Math.sin(t * 5) * 0.15})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, HULL_R + 1, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 10; k++) { const a = k * 0.63; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (HULL_R - 6), Math.sin(a) * (HULL_R - 6)); ctx.lineTo(Math.cos(a + 0.08) * (HULL_R + 6), Math.sin(a + 0.08) * (HULL_R + 6)); ctx.stroke(); }
    }
    // damage: cracks appear as the hull weakens
    const pct = rig.hp / rig.maxHp;
    if (pct < 0.66) {
      const cr = seeded(99);
      ctx.strokeStyle = INK_STYLE ? '#1E1A17' : '#FF8A7A';
      ctx.lineWidth = 1.6;
      const n = pct < 0.33 ? 9 : 5;
      for (let k = 0; k < n; k++) {
        let a = cr() * TAU;
        let r = 50 + cr() * 10;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        for (let j = 0; j < 3; j++) { a += (cr() - 0.5) * 0.25; r += 4 + cr() * 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.stroke();
      }
    }
    ctx.restore();
    // drill head: toothed gear + auger blades, spinning on its own
    ctx.save();
    ctx.rotate(rig.drill);
    ctx.beginPath();
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * TAU;
      const r = k % 2 ? 36 : 39.5;
      if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = GFX.metalDD; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4; ctx.stroke();
    for (let k = 0; k < 3; k++) {
      ctx.rotate(TAU / 3);
      ctx.beginPath(); ctx.moveTo(6, -4); ctx.quadraticCurveTo(22, -14, 33, -6); ctx.lineTo(31, 2); ctx.quadraticCurveTo(20, -4, 6, 4); ctx.closePath();
      ctx.fillStyle = GFX.metalL; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.strokeStyle = INK_STYLE ? 'rgba(30,26,23,0.4)' : 'rgba(234,242,255,0.4)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(12, -3); ctx.quadraticCurveTo(22, -9, 30, -3); ctx.stroke();
    }
    ctx.restore();
    // glowing core
    const odOn = G.od && G.od.active > 0;
    const pulse = odOn ? 1.4 + Math.sin(t * 18) * 0.3 : 0.75 + Math.sin(t * 5) * 0.25;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cgl = ctx.createRadialGradient(0, 0, 2, 0, 0, odOn ? 70 : 30);
    cgl.addColorStop(0, `${GFX.glow}${0.55 * pulse})`);
    cgl.addColorStop(1, `${GFX.glow}0)`);
    ctx.fillStyle = cgl;
    ctx.beginPath(); ctx.arc(0, 0, odOn ? 70 : 30, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fillStyle = GFX.core; ctx.fill();
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(-3, -3, 3, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    // hull health ring
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = P.faint;
    ctx.beginPath(); ctx.arc(0, 0, HULL_R + 9, 0, TAU); ctx.stroke();
    ctx.strokeStyle = G.thumbTint || (pct > 0.6 ? P.good : (pct > 0.3 ? P.gold : P.danger)); // picker thumbnails: the rig's colour
    if (G.thumbTint) ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(0, 0, HULL_R + 9, -Math.PI / 2, -Math.PI / 2 + TAU * pct); ctx.stroke();
    if (G.thumbTint && G.rigId === 'contractor') { ctx.setLineDash([7, 7]); ctx.lineCap = 'butt'; ctx.strokeStyle = '#1E1A17'; ctx.stroke(); ctx.setLineDash([]); }
    ctx.lineCap = 'butt';
    drawBoostLinks();
    drawPartLinks();
    G.slots.forEach((s, i) => drawSlot(i));
  }
  // turret heads, drawn pointing along +x (rotated to their aim)
  function drawTurretHead(p) {
    const lvl = p.lvl;
    const rec = p.fireT > 0 ? -p.fireT * 30 : 0;
    const trim = lvl >= 3 ? P.gold : GFX.ink;
    const L = GFX.lineW;
    const shape = (fn, fill) => { ctx.beginPath(); fn(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = L; ctx.stroke(); };
    if (DRAW.part[p.type]) { DRAW.part[p.type](ctx, p, { lvl, t: G ? G.t : 0, recoil: rec, firing: p.fireT > 0, colors: P, world: GFX }); return; }
    const pimg = lvl >= 3 && THEME_IMG[`part:${p.type}:evo`] ? `part:${p.type}:evo` : `part:${p.type}`;
    if (THEME_IMG[pimg]) { sprite(pimg, rec * 0.3, 0, 44, Math.PI / 2); return; } // theme pictures face up; parts point along +x
    if (PARTS[p.type] && PARTS[p.type].field) { drawFieldShape(p); return; }
    if (NEW_PARTS.includes(p.type)) { drawNewHead(p, rec, shape, lvl >= 3); return; }
    if (lvl >= 3) { drawEvoHead(p, rec, shape); return; }
    if (p.type === 'cannon') {
      const ys = lvl >= 2 ? [-4.5, 4.5] : [0];
      ys.forEach((y) => {
        shape(() => ctx.rect(4 + rec, y - 3, 22, 6), GFX.metalL);
        ctx.fillStyle = GFX.ink; ctx.fillRect(24 + rec, y - 3.5, 3, 7);
      });
      shape(() => { ctx.moveTo(-10, -9); ctx.lineTo(8, -8); ctx.lineTo(10, 0); ctx.lineTo(8, 8); ctx.lineTo(-10, 9); ctx.closePath(); }, GFX.metal);
      ctx.fillStyle = GFX.metalD; ctx.fillRect(-8, -6, 7, 12);
      if (lvl >= 3) { ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, -9); ctx.lineTo(8, -8); ctx.stroke(); }
    } else if (p.type === 'mortar') {
      shape(() => ctx.arc(-4, 0, 11, 0, TAU), GFX.metal);
      shape(() => ctx.rect(0 + rec * 0.5, -7, 18, 14), GFX.metalL);
      ctx.beginPath(); ctx.ellipse(18 + rec * 0.5, 0, 3, 7, 0, 0, TAU); ctx.fillStyle = INK_STYLE ? '#1E1A17' : '#0B2547'; ctx.fill();
      for (let k = 0; k < lvl + 1; k++) { ctx.beginPath(); ctx.arc(-12, -8 + k * 6, 2.6, 0, TAU); ctx.fillStyle = P.gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1; ctx.stroke(); }
    } else if (p.type === 'zapper') {
      shape(() => ctx.arc(0, 0, 12, 0, TAU), GFX.metal);
      ctx.strokeStyle = GFX.hazard; ctx.lineWidth = 2;
      for (let k = 0; k < 2 + lvl; k++) { ctx.beginPath(); ctx.arc(0, 0, 4 + k * 2.4, 0, TAU); ctx.stroke(); }
      const gl = 0.6 + Math.sin(G.t * 12) * 0.4;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const zg = ctx.createRadialGradient(0, 0, 0, 0, 0, 16); zg.addColorStop(0, `rgba(168,236,255,${0.7 * gl})`); zg.addColorStop(1, 'rgba(168,236,255,0)');
      ctx.fillStyle = zg; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill(); ctx.restore();
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    } else if (p.type === 'laser') {
      shape(() => ctx.rect(-10, -7, 16, 14), GFX.metal);
      shape(() => ctx.rect(4 + rec, -3.5, 26, 7), GFX.metalL);
      const ch = p.charge > 0 ? 1 - p.charge / 0.55 : 0;
      ctx.beginPath(); ctx.arc(31 + rec, 0, 5, 0, TAU); ctx.fillStyle = ch > 0 ? P.danger : GFX.core; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4; ctx.stroke();
      if (ch > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createRadialGradient(31, 0, 0, 31, 0, 10 + ch * 16); lg.addColorStop(0, `rgba(255,120,100,${0.8 * ch})`); lg.addColorStop(1, 'rgba(255,120,100,0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(31, 0, 10 + ch * 16, 0, TAU); ctx.fill(); ctx.restore();
      }
      if (lvl >= 3) { ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.strokeRect(-10, -7, 16, 14); }
    } else if (p.type === 'shield') {
      shape(() => { ctx.arc(-2, 0, 13, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-6, 13); ctx.arc(-6, 0, 13, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); }, GFX.metal);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(168,236,255,${0.5 + Math.sin(G.t * 6) * 0.2})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(-2, 0, 16, -1.2, 1.2); ctx.stroke(); ctx.restore();
      for (let k = 0; k < lvl; k++) bolt(-8, -6 + k * 6, 1.6);
    } else if (p.type === 'repair') {
      shape(() => ctx.rect(-9, -9, 18, 18), GFX.metal);
      const gl = 0.6 + Math.sin(G.t * 4) * 0.4;
      ctx.fillStyle = P.good;
      ctx.globalAlpha = 0.6 + gl * 0.4;
      ctx.fillRect(-2.5, -7, 5, 14); ctx.fillRect(-7, -2.5, 14, 5);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(18, -5); ctx.lineTo(22, 2); ctx.stroke();
      for (let k = 0; k < lvl; k++) bolt(-6 + k * 6, 11, 1.5);
    } else if (p.type === 'flak') {
      shape(() => { ctx.moveTo(4 + rec, -5); ctx.lineTo(22 + rec, -8.5); ctx.lineTo(22 + rec, 8.5); ctx.lineTo(4 + rec, 5); ctx.closePath(); }, GFX.metalL);
      ctx.beginPath(); ctx.ellipse(22 + rec, 0, 2.5, 7.5, 0, 0, TAU); ctx.fillStyle = INK_STYLE ? '#1E1A17' : '#0B2547'; ctx.fill();
      shape(() => ctx.rect(-10, -9, 15, 18), GFX.metal);
      for (let k = 0; k < lvl; k++) bolt(-6, -4 + k * 8, 1.6);
    } else if (p.type === 'frost') {
      shape(() => ctx.rect(4 + rec * 0.4, -3.5, 16, 7), GFX.metalL);
      [8, 13, 18].forEach((x) => { ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + rec * 0.4, -6); ctx.lineTo(x + rec * 0.4, 6); ctx.stroke(); });
      shape(() => ctx.arc(-3, 0, 11, 0, TAU), INK_STYLE ? '#9ED3E0' : 'rgba(168,236,255,0.35)');
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; ctx.beginPath(); ctx.moveTo(-3 + Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(-3 - Math.cos(a) * 6, -Math.sin(a) * 6); ctx.stroke(); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(21 + rec * 0.4, 0, 10 + p.fireT * 20, '190,235,255', 0.5); ctx.restore();
    } else if (p.type === 'drone') {
      shape(() => ctx.rect(-12, -12, 24, 24), GFX.metal);
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.strokeStyle = GFX.hazard; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-3.5, -4.5); ctx.lineTo(-3.5, 4.5); ctx.moveTo(3.5, -4.5); ctx.lineTo(3.5, 4.5); ctx.moveTo(-3.5, 0); ctx.lineTo(3.5, 0); ctx.stroke();
      for (let k = 0; k < lvl; k++) bolt(-8 + k * 5, -9, 1.4);
    } else if (p.type === 'magnet') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 2; k++) { const r = 12 + ((G.t * 14 + k * 9) % 18); ctx.strokeStyle = `rgba(255,214,110,${0.5 * (1 - (r - 12) / 18)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(4, 0, r, -1, 1); ctx.stroke(); }
      ctx.restore();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(-2, 0, 9, Math.PI / 2, -Math.PI / 2); ctx.lineTo(10, -9); ctx.moveTo(-2, 9); ctx.lineTo(10, 9); ctx.stroke();
      ctx.strokeStyle = GFX.metalL; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(-2, 0, 9, Math.PI / 2, -Math.PI / 2); ctx.lineTo(10, -9); ctx.moveTo(-2, 9); ctx.lineTo(10, 9); ctx.stroke();
      ctx.fillStyle = P.danger; ctx.fillRect(7, -12.5, 5, 7);
      ctx.fillStyle = P.cool; ctx.fillRect(7, 5.5, 5, 7);
    } else if (p.type === 'saw') {
      shape(() => ctx.rect(-8, -4, 22, 8), GFX.metal);
      drawSawBlade(20, 0, 10, G.t * 22, GFX.metalL);
      bolt(-3, 0, 2);
    } else if (p.type === 'rocket') {
      shape(() => ctx.rect(-9, -11, 22, 22), GFX.metal);
      const holes = lvl + 1;
      for (let k = 0; k < 4; k++) {
        const x = 4 + (k % 2) * 7;
        const y = -5 + Math.floor(k / 2) * 10;
        ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fillStyle = k < holes ? P.danger : (INK_STYLE ? '#1E1A17' : '#0B2547'); ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.fillStyle = GFX.hazard; ctx.fillRect(-9, -11, 4, 22);
    } else if (p.type === 'quake') {
      const pump = p.fireT > 0 ? -p.fireT * 16 : 0;
      shape(() => ctx.arc(-3, 0, 12, 0, TAU), GFX.metal);
      shape(() => ctx.rect(2 + pump, -3, 12, 6), GFX.metalL);
      shape(() => ctx.rect(12 + pump, -8, 7, 16), GFX.metalD);
      ctx.strokeStyle = GFX.hazard; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-3, 0, 7, 0, TAU); ctx.stroke();
    } else if (p.type === 'flame') {
      shape(() => ctx.arc(-6, 0, 10, 0, TAU), '#C8553D');
      ctx.fillStyle = GFX.hazard; ctx.fillRect(-10, -2, 8, 4);
      shape(() => ctx.rect(2 + rec, -3.5, 16, 7), GFX.metalL);
      shape(() => { ctx.moveTo(17 + rec, -5); ctx.lineTo(23 + rec, -6.5); ctx.lineTo(23 + rec, 6.5); ctx.lineTo(17 + rec, 5); ctx.closePath(); }, GFX.metalD);
      if (p.fireT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(28, 0, 12, '255,150,60', 0.8); ctx.restore(); }
    } else if (p.type === 'grav') {
      shape(() => ctx.arc(-4, 0, 11, 0, TAU), GFX.metal);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(16, 0, 14, '183,156,255', 0.45 + Math.sin(G.t * 5) * 0.15); ctx.restore();
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(6 + k * 5, 0, 2.6, 10 - k * 2.2, 0, 0, TAU); ctx.fillStyle = GFX.metalL; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(-4, 0, 4, 0, TAU); ctx.fillStyle = '#B79CFF'; ctx.fill();
    } else if (p.type === 'booster') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 20, '255,170,80', 0.4 + Math.sin(G.t * 6) * 0.15); ctx.restore();
      shape(() => ctx.rect(-9, -11, 18, 22), GFX.metal);
      ctx.strokeStyle = GFX.hazard; ctx.lineWidth = 2;
      for (let k = -8; k <= 8; k += 4) { ctx.beginPath(); ctx.moveTo(-9, k - 2); ctx.lineTo(9, k + 2); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fillStyle = '#FFD28A'; ctx.fill();
    }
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
  // evolved turret heads: bigger, gold-trimmed, each with its own silhouette
  function drawEvoHead(p, rec, shape) {
    const t = G.t;
    const gold = P.gold;
    const dark = INK_STYLE ? '#1E1A17' : '#0B2547';
    if (p.type === 'cannon') { // Gatling Rig: 4 spinning barrels
      const sp = p.spin || 0;
      const bars = [0, 1, 2, 3].map((k) => ({ y: Math.sin(sp + (k * Math.PI) / 2) * 6, z: Math.cos(sp + (k * Math.PI) / 2) })).sort((a, b) => a.z - b.z);
      bars.forEach((b) => shape(() => ctx.rect(4 + rec * 0.3, b.y - 2.3, 28, 4.6), b.z > 0 ? GFX.metalL : GFX.metalD));
      shape(() => ctx.rect(9 + rec * 0.3, -9, 4, 18), gold);
      shape(() => ctx.rect(27 + rec * 0.3, -9, 4, 18), gold);
      shape(() => { ctx.moveTo(-13, -12); ctx.lineTo(8, -10); ctx.lineTo(10, 0); ctx.lineTo(8, 10); ctx.lineTo(-13, 12); ctx.closePath(); }, GFX.metal);
      shape(() => ctx.arc(-5, 0, 6.5, 0, TAU), gold);
      shape(() => ctx.arc(-5, 0, 2.4, 0, TAU), GFX.metalDD);
    } else if (p.type === 'mortar') { // Carpet Bomber: triple tubes
      shape(() => ctx.rect(-13, -16, 17, 32), GFX.metal);
      [-10, 0, 10].forEach((y, k) => {
        const r2 = rec * (k === 1 ? 0.5 : 0.3);
        shape(() => ctx.rect(r2, y - 4, 20, 8), GFX.metalL);
        ctx.beginPath(); ctx.ellipse(20 + r2, y, 2.4, 4, 0, 0, TAU); ctx.fillStyle = dark; ctx.fill();
      });
      ctx.strokeStyle = gold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, -15); ctx.lineTo(9, 15); ctx.stroke();
      for (let k = 0; k < 3; k++) bolt(-8, -10 + k * 10, 1.9);
    } else if (p.type === 'zapper') { // Storm Coil: orbiting charge balls
      shape(() => ctx.arc(0, 0, 14, 0, TAU), GFX.metal);
      ctx.strokeStyle = gold; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(0, 0, 4 + k * 2.6, 0, TAU); ctx.stroke(); }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, 24, '168,236,255', 0.55 + Math.sin(t * 13) * 0.25);
      for (let k = 0; k < 3; k++) {
        const a = t * 5 + (k * TAU) / 3;
        const ox = Math.cos(a) * 18;
        const oy = Math.sin(a) * 18;
        glow(ox, oy, 8, '168,236,255', 0.9);
        if (Math.random() < 0.3) {
          ctx.strokeStyle = 'rgba(200,245,255,0.8)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ox * 0.5 + rand(-4, 4), oy * 0.5 + rand(-4, 4)); ctx.lineTo(ox, oy); ctx.stroke();
        }
      }
      ctx.restore();
      for (let k = 0; k < 3; k++) { const a = t * 5 + (k * TAU) / 3; ctx.beginPath(); ctx.arc(Math.cos(a) * 18, Math.sin(a) * 18, 2.8, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.fillStyle = '#FFFFFF'; ctx.fill();
    } else if (p.type === 'shield') { // Bulwark: big dome with twin energy arcs
      shape(() => { ctx.arc(-4, 0, 17, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-10, 17); ctx.arc(-10, 0, 17, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); }, GFX.metal);
      ctx.strokeStyle = gold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(-4, 0, 17, -Math.PI / 2 + 0.25, Math.PI / 2 - 0.25); ctx.stroke();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      [21, 27].forEach((r, k) => {
        ctx.strokeStyle = `rgba(168,236,255,${0.6 - k * 0.2 + Math.sin(t * 6 + k) * 0.15})`; ctx.lineWidth = 3.5 - k;
        ctx.beginPath(); ctx.arc(-4, 0, r, -1.25, 1.25); ctx.stroke();
      });
      ctx.restore();
      for (let k = 0; k < 3; k++) bolt(-11, -8 + k * 8, 1.7);
    } else if (p.type === 'laser') { // Sun Lance: forked barrel with a plasma ball
      shape(() => { for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; const fn = k ? 'lineTo' : 'moveTo'; ctx[fn](-4 + Math.cos(a) * 11, Math.sin(a) * 11); } ctx.closePath(); }, GFX.metal);
      shape(() => ctx.rect(5 + rec, -9, 28, 4.5), GFX.metalL);
      shape(() => ctx.rect(5 + rec, 4.5, 28, 4.5), GFX.metalL);
      shape(() => ctx.rect(29 + rec, -10, 5, 6.5), gold);
      shape(() => ctx.rect(29 + rec, 3.5, 5, 6.5), gold);
      const ch = p.charge > 0 ? 1 - p.charge / 0.55 : 0.35 + Math.sin(t * 6) * 0.15;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(22 + rec, 0, 10 + ch * 16, '255,190,90', 0.9);
      ctx.restore();
      ctx.beginPath(); ctx.arc(22 + rec, 0, 3 + ch * 2.5, 0, TAU); ctx.fillStyle = '#FFF6D8'; ctx.fill();
    } else if (p.type === 'repair') { // Nanoforge: twin arms + pulsing green field
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, 26, '143,227,168', 0.35 + Math.sin(t * 4) * 0.15);
      ctx.restore();
      shape(() => ctx.rect(-12, -12, 24, 24), GFX.metal);
      ctx.fillStyle = P.good;
      ctx.fillRect(-3.5, -9, 7, 18); ctx.fillRect(-9, -3.5, 18, 7);
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2;
      [-1, 1].forEach((s) => { ctx.beginPath(); ctx.moveTo(10, s * 6); ctx.lineTo(19, s * 11); ctx.lineTo(24, s * 4); ctx.stroke(); });
      [[-12, -12], [12, -12], [-12, 12], [12, 12]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fillStyle = gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1; ctx.stroke(); });
    } else if (p.type === 'flak') { // Hailstorm: three flared barrels in a fan
      [-0.32, 0.32, 0].forEach((a) => {
        ctx.save(); ctx.rotate(a);
        shape(() => { ctx.moveTo(4 + rec, -4); ctx.lineTo(24 + rec, -7.5); ctx.lineTo(24 + rec, 7.5); ctx.lineTo(4 + rec, 4); ctx.closePath(); }, GFX.metalL);
        ctx.beginPath(); ctx.ellipse(24 + rec, 0, 2.2, 6.5, 0, 0, TAU); ctx.fillStyle = dark; ctx.fill();
        ctx.restore();
      });
      shape(() => ctx.rect(-12, -12, 17, 24), GFX.metal);
      ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(5, -12); ctx.lineTo(5, 12); ctx.stroke();
      for (let k = 0; k < 3; k++) bolt(-7, -8 + k * 8, 1.8);
    } else if (p.type === 'magnet') { // Ore Siphon: double gold magnet with a swirl of ore
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(6, 0, 26, '255,210,110', 0.4 + Math.sin(t * 5) * 0.12); ctx.restore();
      [[11, 12], [6, 8]].forEach(([r, w], k) => {
        ctx.strokeStyle = GFX.ink; ctx.lineWidth = w + 3;
        ctx.beginPath(); ctx.arc(-2, 0, r, Math.PI / 2, -Math.PI / 2); ctx.lineTo(12, -r); ctx.moveTo(-2, r); ctx.lineTo(12, r); ctx.stroke();
        ctx.strokeStyle = k ? GFX.metalL : gold; ctx.lineWidth = w;
        ctx.beginPath(); ctx.arc(-2, 0, r, Math.PI / 2, -Math.PI / 2); ctx.lineTo(12, -r); ctx.moveTo(-2, r); ctx.lineTo(12, r); ctx.stroke();
      });
      for (let k = 0; k < 3; k++) { const a = t * 4 + (k * TAU) / 3; drawOreGem(18 + Math.cos(a) * 6, Math.sin(a) * 10, a, 0.55); }
    } else if (p.type === 'frost') { // Cryo Storm: twin tanks and a big ice crystal
      shape(() => ctx.rect(6 + rec * 0.4, -4.5, 18, 9), GFX.metalL);
      [-8, 8].forEach((y) => shape(() => ctx.arc(-4, y, 8, 0, TAU), INK_STYLE ? '#9ED3E0' : 'rgba(168,236,255,0.35)'));
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(25 + rec * 0.4, 0, 16 + p.fireT * 20, '190,235,255', 0.7); ctx.restore();
      ctx.save(); ctx.translate(25 + rec * 0.4, 0); ctx.rotate(t * 1.5);
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); ctx.lineTo(-Math.cos(a) * 7, -Math.sin(a) * 7); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = gold; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(6, 6); ctx.stroke();
    } else if (p.type === 'drone') { // Drone Hive: hexagonal hive with three bay lights
      shape(() => { for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + Math.PI / 6; const fn = k ? 'lineTo' : 'moveTo'; ctx[fn](Math.cos(a) * 14, Math.sin(a) * 14); } ctx.closePath(); }, GFX.metal);
      ctx.strokeStyle = gold; ctx.lineWidth = 2.5; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + Math.PI / 6; const fn = k ? 'lineTo' : 'moveTo'; ctx[fn](Math.cos(a) * 9, Math.sin(a) * 9); } ctx.closePath(); ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const a = (k * TAU) / 3 + t;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(Math.cos(a) * 5, Math.sin(a) * 5, 6, '255,210,110', 0.8); ctx.restore();
      }
    } else if (p.type === 'saw') { // Buzzsaw Ring: twin big blades
      shape(() => { ctx.moveTo(-10, -5); ctx.lineTo(16, -12); ctx.lineTo(16, 12); ctx.lineTo(-10, 5); ctx.closePath(); }, GFX.metal);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(20, 0, 26, '255,200,90', 0.3); ctx.restore();
      drawSawBlade(20, -10, 11, t * 26, gold);
      drawSawBlade(20, 10, 11, -t * 26, gold);
      bolt(-4, 0, 2.2);
    } else if (p.type === 'quake') { // Seismic Hammer
      const pump = p.fireT > 0 ? -p.fireT * 20 : 0;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 26 + p.fireT * 30, '255,190,80', 0.35 + p.fireT); ctx.restore();
      shape(() => ctx.arc(-4, 0, 14, 0, TAU), GFX.metal);
      shape(() => ctx.rect(2 + pump, -4, 14, 8), GFX.metalL);
      shape(() => ctx.rect(14 + pump, -12, 10, 24), gold);
      ctx.strokeStyle = GFX.hazard; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(-4, 0, 8, 0, TAU); ctx.stroke();
    } else if (p.type === 'flame') { // Inferno: twin gold tanks and a wide nozzle
      shape(() => ctx.arc(-8, -6, 7, 0, TAU), gold);
      shape(() => ctx.arc(-8, 6, 7, 0, TAU), gold);
      shape(() => ctx.rect(-2, -4.5, 20, 9), GFX.metalL);
      shape(() => { ctx.moveTo(17, -6); ctx.lineTo(26, -9); ctx.lineTo(26, 9); ctx.lineTo(17, 6); ctx.closePath(); }, GFX.metalD);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(30, 0, 18, '255,120,40', 0.5 + (p.fireT > 0 ? 0.4 : 0) + Math.sin(t * 9) * 0.1); ctx.restore();
    } else if (p.type === 'grav') { // Singularity: gold coils around a black-hole core
      shape(() => ctx.arc(-4, 0, 13, 0, TAU), GFX.metal);
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(7 + k * 6, 0, 3, 13 - k * 2.5, 0, 0, TAU); ctx.fillStyle = gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(24, 0, 22, '183,156,255', 0.6 + Math.sin(t * 6) * 0.2); ctx.restore();
      ctx.beginPath(); ctx.arc(24, 0, 5, 0, TAU); ctx.fillStyle = '#0A0614'; ctx.fill(); ctx.strokeStyle = '#E2D4FF'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (p.type === 'booster') { // Reactor Core: spinning fins around a hot core
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 28, '255,180,80', 0.55 + Math.sin(t * 8) * 0.15); ctx.restore();
      shape(() => ctx.arc(0, 0, 13, 0, TAU), GFX.metal);
      for (let k = 0; k < 3; k++) {
        const a = t * 3 + (k * TAU) / 3;
        ctx.save(); ctx.rotate(a);
        shape(() => { ctx.moveTo(5, -3); ctx.lineTo(16, -5); ctx.lineTo(16, 5); ctx.lineTo(5, 3); ctx.closePath(); }, gold);
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, TAU); ctx.fillStyle = '#FFF2C8'; ctx.fill();
    } else if (p.type === 'rocket') { // Swarm Battery: 3x2 tubes in a gold frame
      shape(() => ctx.rect(-10, -14, 26, 28), GFX.metal);
      for (let k = 0; k < 6; k++) {
        const x = 0 + (k % 2) * 9;
        const y = -9 + Math.floor(k / 2) * 9;
        ctx.beginPath(); ctx.arc(x, y, 3.3, 0, TAU); ctx.fillStyle = P.danger; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.strokeStyle = gold; ctx.lineWidth = 3; ctx.strokeRect(-10, -14, 26, 28);
    }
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
      ctx.fillStyle = INK_STYLE ? '#4A403A' : 'rgba(40,22,40,0.85)';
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
    const placingField = G.state === 'placing' && PARTS[G.placing] && PARTS[G.placing].field;
    if (placingField) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,214,110,0.08)';
      ctx.beginPath(); ctx.arc(0, 0, FIELD_MAX_R, 0, TAU); ctx.arc(0, 0, SLOT_R + 50, 0, TAU, true); ctx.fill('evenodd');
      ctx.strokeStyle = P.gold; ctx.lineWidth = 2.5; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.t * 30;
      [SLOT_R + 50, FIELD_MAX_R].forEach((r) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); });
      ctx.restore();
    }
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
      if (placingField && f.type === G.placing && f.lvl < 3) {
        ctx.strokeStyle = P.good; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(G.t * 7) * 4, 0, TAU); ctx.stroke();
      }
      if (f.lvl >= 3) evoAura(f);
      const pop = f.anim < 1 ? 0.6 + Math.sin(f.anim * Math.PI) * 0.5 + f.anim * 0.4 : 1;
      ctx.scale(pop, pop);
      if (down) ctx.globalAlpha = 0.3;
      const face = f.type === 'barricade' ? Math.atan2(-f.y, -f.x) + Math.PI : (f.dispA || 0);
      ctx.rotate(face);
      drawFieldShape(f);
      ctx.restore();
      if (f.type === 'barricade' && !down && f.hp < f.maxHp) {
        ctx.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.5)' : 'rgba(6,20,44,0.6)'; ctx.fillRect(f.x - 26, f.y + 24, 52, 5);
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
      ctx.translate(r.x, r.y);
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
          ctx.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.35)' : 'rgba(234,242,255,0.4)'; ctx.fill();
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
    if (window.STICK) { const K = window.STICK; K.pen(ctx, 1.6, K.INK); K.circ(ctx, 0, 0, 7, '#B08860'); K.circ(ctx, 0, 0, 3, '#8A5A3B'); return; }
    ctx.beginPath();
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + Math.PI / 8; const fn = k ? 'lineTo' : 'moveTo'; ctx[fn](Math.cos(a) * 17, Math.sin(a) * 17); }
    ctx.closePath();
    ctx.fillStyle = GFX.metalDD; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = GFX.lineW; ctx.stroke();
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; bolt(Math.cos(a) * 12, Math.sin(a) * 12, 1.6); }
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
    if (window.STICK) return (iconCache[key] = stickPartIcon(type, lvl, px));
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const keepCtx = ctx;
    const keepG = G;
    ctx = c.getContext('2d');
    G = demoRig;
    ctx.lineJoin = 'round';
    ctx.translate(px / 2, px / 2);
    ctx.scale(px / 64, px / 64);
    const part = { type, lvl, fireT: 0, charge: 0, spin: 0.4, evoT: 0 };
    if (lvl >= 3) evoAura(part);
    ctx.rotate(-Math.PI / 4);
    drawMount();
    ctx.translate(-4, 0);
    drawTurretHead(part);
    ctx = keepCtx;
    G = keepG;
    iconCache[key] = c.toDataURL();
    return iconCache[key];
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
    ctx.fillStyle = INK_STYLE ? GFX.crystal : '#FFE28A'; ctx.fill();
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
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = INK_STYLE ? '#2A2420' : '#0B2547'; ctx.fill();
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
    G.ore.forEach((o) => glow(o.x, o.y, 12, INK_STYLE ? '120,230,220' : '255,226,138', 0.55));
    ctx.restore();
    G.ore.forEach((o) => drawOreGem(o.x, o.y, o.rot, 1));
  }
  function odPos() { const r = W < 640 ? 46 : 52; return { x: r + 24, y: H - r - 38, r }; }
  // the Overdrive button: three gauge segments; spending empties all of them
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
  function drawOverdrive() {
    if (window.STICK) { if (G.state === 'playing') drawPurse(); return; }
    if (G.state !== 'playing') return;
    const o = odPos();
    const od = G.od;
    const tier = odTier();
    ctx.save();
    if (G.odGhost && !tier) ctx.globalAlpha = 0.3; // an enemy is behind the button: let it show through
    ctx.translate(o.x, o.y);
    if (tier && !(od.active > 0)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(0, 0, o.r + 26 + Math.sin(G.t * 6) * 6, tier === 3 ? '255,90,110' : '255,190,80', 0.5);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(4, 5, o.r, 0, TAU); ctx.fill();
    const dg = ctx.createRadialGradient(-o.r * 0.3, -o.r * 0.3, 4, 0, 0, o.r);
    dg.addColorStop(0, INK_STYLE ? '#6B5A4C' : '#2A62A3'); dg.addColorStop(1, INK_STYLE ? '#3A2A22' : '#123665');
    ctx.beginPath(); ctx.arc(0, 0, o.r, 0, TAU); ctx.fillStyle = dg; ctx.fill();
    const fg = INK_STYLE ? '#FFF2DC' : '#EAF2FF';
    ctx.strokeStyle = tier ? OD_COL[tier] : fg; ctx.lineWidth = tier ? 3.5 : 2.5; ctx.stroke();
    ctx.lineCap = 'round';
    for (let k = 1; k <= 3; k++) {
      const a0 = -Math.PI / 2 + ((k - 1) * TAU) / 3 + 0.1;
      const a1 = -Math.PI / 2 + (k * TAU) / 3 - 0.1;
      const f = clamp((od.charge - odT(k - 1)) / (odT(k) - odT(k - 1)), 0, 1);
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath(); ctx.arc(0, 0, o.r - 10, a0, a1); ctx.stroke();
      if (f > 0) {
        ctx.strokeStyle = OD_COL[k];
        ctx.lineWidth = 8 + (od.pulse > 0 && f < 1 ? 2 : 0);
        ctx.beginPath(); ctx.arc(0, 0, o.r - 10, a0, a0 + (a1 - a0) * f); ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (od.active > 0) {
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, o.r - 20, -Math.PI / 2, -Math.PI / 2 + TAU * (od.active / od.max)); ctx.stroke();
      ctx.fillStyle = OD_COL[od.tier]; ctx.font = "700 14px 'Big Shoulders Stencil Display', sans-serif";
      ctx.fillText(OD[od.tier].short, 0, -6);
      ctx.fillStyle = fg; ctx.font = "700 19px 'Big Shoulders Stencil Display', sans-serif";
      ctx.fillText(`${Math.ceil(od.active)}s`, 0, 10);
    } else if (tier) {
      ctx.fillStyle = OD_COL[tier]; ctx.font = "700 15px 'Big Shoulders Stencil Display', sans-serif";
      ctx.fillText(OD[tier].short, 0, -6);
      ctx.fillStyle = fg; ctx.font = "700 14px 'Big Shoulders Stencil Display', sans-serif";
      ctx.fillText(tier < 3 ? 'TAP · or save' : 'TAP!', 0, 10);
    } else {
      ctx.fillStyle = fg; ctx.globalAlpha = 0.75; ctx.font = "700 13px 'Big Shoulders Stencil Display', sans-serif";
      ctx.fillText('OVERDRIVE', 0, -6);
      ctx.font = "500 10px 'Shantell Sans', sans-serif";
      ctx.fillText(`ore ${od.charge}/${odT(1)}`, 0, 9);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  function drawSlot(i) {
    const s = G.slots[i];
    const pos = slotWorld(i);
    const act = G.state === 'placing' ? placeAction(i) : null;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (!s.open) {
      if (window.STICK && G.state === 'playing') { ctx.restore(); return; } // Tree's Company: locks only between waves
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
    if (act) {
      const pulse = 25 + Math.sin(G.t * 7) * 4;
      ctx.beginPath(); ctx.arc(0, 0, pulse, 0, TAU);
      ctx.fillStyle = act === 'upgrade' ? 'rgba(143,227,168,0.28)' : 'rgba(255,226,138,0.28)'; ctx.fill();
      ctx.strokeStyle = act === 'upgrade' ? P.good : P.gold; ctx.lineWidth = 3; ctx.stroke();
    }
    if (s.part && s.part.lvl >= 3) evoAura(s.part);
    if (s.part && G.od && G.od.active > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(0, 0, 30, '255,150,60', 0.35 + Math.sin(G.t * 20) * 0.1); ctx.restore(); }
    ctx.save();
    ctx.rotate(pos.a);
    drawMount();
    ctx.restore();
    const p = s.part;
    if (!p) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = act ? P.gold : P.soft; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (act) { ctx.fillStyle = P.gold; ctx.font = "700 21px 'Big Shoulders Stencil Display', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', 0, 1); }
      // placing preview: would this slot form a neighbour link?
      if (act === 'add') {
        const names = [];
        nb(i).forEach((j) => { const q = G.slots[j].part; const ln = q && linkOf(G.placing, q.type); if (ln && !names.includes(ln.name)) names.push(ln.name); });
        if (names.length) {
          const ox = Math.cos(pos.a) * 44;
          const oy = Math.sin(pos.a) * 44;
          ctx.font = `700 ${Math.round(13 * wtx())}px 'Big Shoulders Stencil Display', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const label = `LINK · ${names.join(' + ')}`;
          const w = ctx.measureText(label).width + 12;
          const bh = 20 * wtx();
          ctx.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.85)' : 'rgba(6,20,44,0.85)';
          ctx.fillRect(ox - w / 2, oy - bh / 2, w, bh);
          ctx.strokeStyle = P.cool; ctx.lineWidth = 1.5; ctx.strokeRect(ox - w / 2, oy - bh / 2, w, bh);
          ctx.fillStyle = P.cool; ctx.fillText(label, ox, oy + 1);
        }
      }
      ctx.restore();
      return;
    }
    const pop = p.anim < 1 ? 0.6 + Math.sin(p.anim * Math.PI) * 0.5 + p.anim * 0.4 : 1;
    ctx.save();
    ctx.scale(pop, pop);
    ctx.rotate(p.dispA === null || p.dispA === undefined ? pos.a : p.dispA);
    drawTurretHead(p);
    ctx.restore();
    if (G.state === 'playing' || G.state === 'paused') drawHeat(p);
    // level pips
    if (p.lvl >= 3) drawStar(0, -26, 6.5);
    else for (let k = 0; k < p.lvl; k++) { ctx.beginPath(); ctx.arc(-3 * (p.lvl - 1) + k * 6, -24, 2.6, 0, TAU); ctx.fillStyle = P.gold; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1; ctx.stroke(); }
    if (act) {
      ctx.font = `700 ${Math.round(14 * wtx())}px 'Big Shoulders Stencil Display', sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = P.outline;
      const label = act === 'upgrade' ? (p.lvl === 2 ? '★ EVOLVE' : 'UPGRADE') : 'REPLACE';
      ctx.strokeText(label, 0, 38); ctx.fillStyle = act === 'upgrade' ? P.good : P.gold; ctx.fillText(label, 0, 38);
    }
    ctx.restore();
  }
  // enemy silhouettes: a two-tone sticker outline (dark rim, warm fill) baked once per sprite,
  // so enemies read clearly against the terrain in both art styles
  const outlineCache = {};
  function enemyOutline(key) {
    if (outlineCache[key] !== undefined) return outlineCache[key];
    if (THEME_IMG[key]) return (outlineCache[key] = null); // theme pictures bring their own outline
    const sp = window.MM.SVGs.getSprite(key);
    if (!sp || !sp.ready) return null;
    const src = sp.canvas;
    const w = src.width;
    const h = src.height;
    const pad = Math.ceil(w * 0.075);
    const c = document.createElement('canvas');
    c.width = w + pad * 2; c.height = h + pad * 2;
    const x = c.getContext('2d');
    const tmp = document.createElement('canvas');
    tmp.width = c.width; tmp.height = c.height;
    const t = tmp.getContext('2d');
    const stamp = (r, col) => {
      t.globalCompositeOperation = 'source-over';
      t.clearRect(0, 0, tmp.width, tmp.height);
      for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; t.drawImage(src, pad + Math.cos(a) * r, pad + Math.sin(a) * r); }
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = col;
      t.fillRect(0, 0, tmp.width, tmp.height);
      x.drawImage(tmp, 0, 0);
    };
    stamp(pad, INK_STYLE ? '#1E1A17' : '#061630');
    stamp(pad * 0.6, INK_STYLE ? '#FFF2DC' : '#FF7A66');
    outlineCache[key] = { c, k: c.width / w };
    return outlineCache[key];
  }
  function drawEnemies() {
    // phones zoom the world way out, so enemy art is drawn up to 30% bigger there (hit sizes don't change)
    const vk = window.STICK ? clamp(0.62 / VS(), 1, 1.45) : clamp(0.5 / VS(), 1, 1.3); // Tree's Company: people read bigger on phones
    if (window.STICK) drawFlops(vk);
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
        ctx.fillStyle = INK_STYLE ? '#8A5A35' : '#4A6E9E';
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + G.t * 3; ctx.beginPath(); ctx.arc(Math.cos(a) * d.r * 0.45, Math.sin(a) * d.r * 0.25, d.r * 0.32, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = P.danger; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.lineDashOffset = -G.t * 30;
        ctx.beginPath(); ctx.arc(0, 0, d.r * 0.9, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
        return;
      }
      if (d.egg && !DRAW.enemy[e.type]) { // Brood egg: a glowing sac that pulses faster as it gets ready to hatch
        const k = Math.min(1, (e.life || 0) / 3.2);
        const pulse = 1 + Math.sin(G.t * (6 + k * 14)) * 0.06 * (1 + k);
        ctx.save(); ctx.translate(e.x, e.y); ctx.scale(pulse, pulse);
        ctx.globalCompositeOperation = 'lighter'; glow(0, 0, d.r * 2, '255,200,90', 0.25 + k * 0.3); ctx.globalCompositeOperation = 'source-over';
        ctx.beginPath(); ctx.ellipse(0, 0, d.r * 0.85, d.r, 0, 0, TAU);
        ctx.fillStyle = e.flash > 0 ? '#FFFFFF' : '#F0C9E0'; ctx.fill(); ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-3, -4, d.r * 0.3, d.r * 0.4, -0.4, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
        ctx.strokeStyle = '#AE5470'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-6, 6); ctx.quadraticCurveTo(0, 0, 5, 8); ctx.stroke();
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
      const squash = (1 + walk * 0.06) * (window.STICK && e.flash > 0 ? 1 - Math.min(1, e.flash / 0.12) * (d.boss ? 0.06 : 0.16) : 1); // a hit squashes them flat for a moment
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
      if (!window.STICK && !e.elite && !d.boss && !d.loot && !d.crate) { // a warm underglow so enemies pop off the line-art terrain (gold in a Gold Vein wave)
        const gv = G.event === 'gold';
        // Ink & Grit: multiply darkens, which hides gold on sand, so the Gold Vein glow paints normally there
        ctx.save(); ctx.globalCompositeOperation = INK_STYLE ? (gv ? 'source-over' : 'multiply') : 'lighter';
        glow(0, 0, d.r * (gv ? 2 : 1.7) * (e.giant ? 1.35 : 1), gv ? (INK_STYLE ? '255,190,40' : '255,205,80') : INK_STYLE ? '200,80,60' : '255,95,75', gv ? (INK_STYLE ? 0.5 : 0.32) : INK_STYLE ? 0.22 : 0.2);
        ctx.restore();
      }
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
        ctx.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.8)' : 'rgba(6,20,44,0.8)';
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
      const dc = DRAW.enemy[e.type] && !d.crate && dioLive() ? window.DIO.cell(!!d.boss) : null;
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
      if (DRAW.enemy[e.type]) DRAW.enemy[e.type](ctx, e, { size: size * rise, t: G.t, flash: e.flash > 0 ? 1 : 0, face, colors: P, world: GFX });
      else if (d.crate) drawCrate(e, size);
      else if (DRAW.enemy[e.type]) DRAW.enemy[e.type](ctx, e, { size: size * rise, t: G.t, flash: e.flash > 0 ? 1 : 0, face, colors: P, world: GFX });
      else {
        const key = 'enemy:' + (ENEMY_SPRITE[e.type] || e.type);
        const ol = enemyOutline(key);
        if (ol) { const s2 = size * rise * ol.k; ctx.drawImage(ol.c, -s2 / 2, -s2 / 2, s2, s2); }
        sprite(key, 0, 0, size * rise, 0, e.flash > 0 ? 0.85 : 0);
      }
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
        ctx.fillStyle = INK_STYLE ? 'rgba(30,26,23,0.5)' : 'rgba(6,20,44,0.6)'; ctx.fillRect(e.x - d.r, e.y - d.r - 10, d.r * 2, 4);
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
    const K = window.STICK;
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = K ? K.INK : P.line; ctx.lineWidth = 1.6 * k; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-w / 2, -h - 8 * k, w, h, 8 * k); else ctx.rect(-w / 2, -h - 8 * k, w, h);
    ctx.moveTo(-4 * k, -8 * k - 0.5); ctx.lineTo(-7 * k, 0); ctx.lineTo(3 * k, -8 * k - 0.5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-3 * k, -9.5 * k, 5.5 * k, 2.5 * k); // hide the join where the tail meets the bubble
    ctx.fillStyle = K ? K.INK : P.line; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, -h / 2 - 8 * k + 0.5);
    ctx.restore();
  }
  function drawFlops(vk) {
    if (!G.flops) G.flops = [];
    const dt = G.state === 'playing' ? 1 / 60 : 0;
    G.flops = G.flops.filter((f) => (f.t += dt) < 1.5);
    if (G.flops.length > 40) G.flops.splice(0, G.flops.length - 40);
    G.flops.forEach((f) => {
      const fn = DRAW.enemy[f.type];
      if (!fn) return;
      const size = f.d.r * 3.15 * vk * (f.giant ? 1.35 : 1);
      const k = Math.min(1, f.t / 0.35);
      const hop = Math.sin(Math.min(1, f.t / 0.45) * Math.PI) * size * 0.35;
      const sq = f.t > 0.35 && f.t < 0.5 ? 1 - Math.sin(((f.t - 0.35) / 0.15) * Math.PI) * 0.18 : 1;
      ctx.save();
      ctx.globalAlpha = f.t > 1 ? Math.max(0, 1 - (f.t - 1) / 0.5) : 1;
      ctx.translate(f.x, f.y - hop + size * 0.25 * k);
      ctx.scale(f.face, sq);
      ctx.rotate(-f.spin * (Math.PI / 2) * (1 - Math.pow(1 - k, 3)));
      fn(ctx, { type: f.type, d: f.d, id: f.id, hp: 0, maxHp: 1, state: 'stun', latched: false, bob: 0, x: f.x, y: f.y }, { size, t: G.t, flash: 0, face: f.face, colors: P, world: GFX });
      ctx.restore();
      if (f.t < 0.6 && f.t > 0.3) { ctx.save(); ctx.globalAlpha = 0.7 * (1 - (f.t - 0.3) / 0.3); window.STICK.puff(ctx, f.x, f.y + size * 0.3, size * 0.12); ctx.restore(); }
      if (f.say && f.t > 0.25) drawQuip(f.x, f.y - size * 0.25, f.say, f.t - 0.25, 1.25);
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
    if (!window.STICK && G.state === 'playing' && near > 0.15) tapCue(e.x, e.y, size * 0.45, '#FF9A4A', near > 0.5, near > 0.4);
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
  // supply crate: a hazard-striped box under a parachute, blinking as it is about to vanish
  function drawCrate(e, size) {
    const h = (e.drop || 0) * 60;
    const s2 = size * 0.42;
    const blink = e.life > 9 && Math.sin(G.t * 20) > 0 ? 0.4 : 1;
    ctx.save();
    ctx.globalAlpha *= blink;
    ctx.translate(0, -h);
    if (e.drop > 0.02) {
      ctx.strokeStyle = GFX.ink; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-s2, -s2); ctx.lineTo(-s2 * 1.6, -s2 * 2.6); ctx.moveTo(s2, -s2); ctx.lineTo(s2 * 1.6, -s2 * 2.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -s2 * 2.6, s2 * 1.7, Math.PI, 0); ctx.fillStyle = '#FF9A3C'; ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = GFX.metalL; ctx.fillRect(-s2, -s2, s2 * 2, s2 * 2);
    ctx.fillStyle = GFX.hazard;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-s2 + (k + 2) * s2 * 0.5, -s2); ctx.lineTo(-s2 + (k + 2) * s2 * 0.5 + s2 * 0.25, -s2); ctx.lineTo(-s2, -s2 + (k + 2) * s2 * 0.5 + s2 * 0.25); ctx.lineTo(-s2, -s2 + (k + 2) * s2 * 0.5); ctx.fill(); }
    ctx.strokeStyle = GFX.ink; ctx.lineWidth = 2; ctx.strokeRect(-s2, -s2, s2 * 2, s2 * 2);
    ctx.beginPath(); ctx.moveTo(-s2, 0); ctx.lineTo(s2, 0); ctx.moveTo(0, -s2); ctx.lineTo(0, s2); ctx.stroke();
    if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-s2, -s2, s2 * 2, s2 * 2); }
    ctx.restore();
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
    // glowing layer: tracers, beams, zaps, flashes, fire, sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    G.shots.forEach((s) => {
      if (s.disc) return;
      const sp = Math.hypot(s.vx, s.vy);
      const tx = s.x - (s.vx / sp) * 22;
      const ty = s.y - (s.vy / sp) * 22;
      ctx.strokeStyle = INK_STYLE ? 'rgba(255,190,80,0.35)' : 'rgba(255,226,138,0.35)'; ctx.lineWidth = s.r * 2.4;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.strokeStyle = '#FFF6D8'; ctx.lineWidth = s.r * 0.8;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx * 0.4 + s.x * 0.6, ty * 0.4 + s.y * 0.6); ctx.stroke();
    });
    G.beams.forEach((b) => {
      const a = b.life / b.max;
      const flick = 0.85 + Math.random() * 0.15;
      [[b.w * 2.6, 0.18], [b.w * 1.3, 0.45], [b.w * 0.45, 0.95]].forEach(([w, al], k) => {
        ctx.strokeStyle = k === 2 ? `rgba(255,255,255,${al * a})` : (b.enemy ? `rgba(255,110,90,${al * a * flick})` : `rgba(255,214,110,${al * a * flick})`);
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      });
    });
    G.zaps.forEach((z) => {
      const a = z.life / z.max;
      [[z.w * 3.2, 0.25], [z.w, 0.95]].forEach(([w, al]) => {
        ctx.strokeStyle = z.col === P.good ? `rgba(143,227,168,${al * a})` : `rgba(168,236,255,${al * a})`;
        ctx.lineWidth = w;
        ctx.beginPath();
        z.pts.forEach((p, k) => {
          if (k === 0) { ctx.moveTo(p.x, p.y); return; }
          const q = z.pts[k - 1];
          if (z.jag) for (let j = 1; j < 5; j++) { const t = j / 5; ctx.lineTo(q.x + (p.x - q.x) * t + rand(-9, 9), q.y + (p.y - q.y) * t + rand(-9, 9)); }
          ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      });
    });
    G.fx.forEach((f) => {
      const a = clamp(f.life / f.max, 0, 1);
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
        ctx.fillStyle = `rgba(255,246,210,${a})`;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) { const rr = k % 2 ? r * 0.16 : r; const aa = (k / 8) * TAU; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(aa) * rr, Math.sin(aa) * rr); }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (f.kind === 'spark') {
        ctx.strokeStyle = f.col; ctx.globalAlpha = a; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.04, f.y - f.vy * 0.04); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });
    G.rings.forEach((r) => {
      const u = 1 - r.life / r.max;
      ctx.globalAlpha = (1 - u) * 0.9; ctx.strokeStyle = r.col; ctx.lineWidth = 4 * (1 - u) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * u, 0, TAU); ctx.stroke();
    });
    ctx.globalAlpha = 1;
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
      ctx.font = t.hand ? `600 ${Math.round((t.size + 2) * k)}px 'Shantell Sans', 'Comic Sans MS', sans-serif` : window.STICK ? `700 ${Math.round((t.size + 1) * k)}px 'Shantell Sans', 'Comic Sans MS', sans-serif` : `700 ${Math.round((t.size + 3) * k)}px 'Big Shoulders Stencil Display', sans-serif`;
      ctx.lineWidth = 4 * k; ctx.strokeStyle = P.outline; ctx.lineJoin = 'round';
      if (t.hand) { // long captions shrink to fit a phone screen
        const m = ctx.getTransform(); const px = ctx.measureText(t.text).width * Math.hypot(m.a, m.b); const lim = ctx.canvas.width * 0.88;
        if (px > lim) ctx.font = `600 ${Math.max(8, Math.floor((t.size + 2) * k * lim / px))}px 'Shantell Sans', 'Comic Sans MS', sans-serif`;
      }
      // Tree's Company: words land like a rubber stamp (big, then settle with a tiny tilt) instead of just appearing
      const age = t.max - t.life;
      if (window.STICK && age < 0.18) {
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
    else if ((G.state === 'reward' || G.state === 'placing') && G.plan) {
      G.plan.dirs.forEach((n) => {
        const d = DIRS.find((q) => q.name === n);
        const order = G.plan.pushes.map((p, k) => (p.dir.name === n ? (p.boss ? 'B' : String(k + 1)) : null)).filter(Boolean);
        list.push({ a: d.ang, label: order.map((n) => (n === 'B' ? 'BOSS' : n)).join(' · '), big: false, calm: true });
      });
    }
    if (!list.length) return;
    const c = viewCenter();
    let bottomPad = G.state === 'reward' ? 300 : (G.state === 'placing' ? 110 : 48);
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
  function drawDial() {
    if (G.state !== 'playing') return;
    const d = dialPos();
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(4, 5, d.r, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, d.r, 0, TAU);
    const dg = ctx.createRadialGradient(-d.r * 0.3, -d.r * 0.3, 4, 0, 0, d.r);
    dg.addColorStop(0, INK_STYLE ? '#6B5A4C' : '#2A62A3'); dg.addColorStop(1, INK_STYLE ? '#3A2A22' : '#123665');
    ctx.fillStyle = dg; ctx.fill();
    const fg = INK_STYLE ? '#FFF2DC' : '#EAF2FF';
    ctx.strokeStyle = fg; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.lineWidth = 2;
    for (let k = 0; k < 24; k++) {
      const a = G.rig.angle + (k * TAU) / 24;
      const r0 = k % 2 ? d.r - 8 : d.r - 13;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * (d.r - 4), Math.sin(a) * (d.r - 4)); ctx.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.stroke();
    }
    const a = G.rig.angle - Math.PI / 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * (d.r - 22), Math.sin(a) * (d.r - 22), 9, 0, TAU); ctx.fillStyle = P.gold; ctx.fill();
    ctx.strokeStyle = INK_STYLE ? '#1E1A17' : '#0B2547'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = fg; ctx.font = "700 15px 'Big Shoulders Stencil Display', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TURN', 0, 2);
    if (G.tut && G.tut.step === 1) { ctx.strokeStyle = P.gold; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, d.r + 8 + Math.sin(G.t * 6) * 4, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  // boss entrance: letterbox bars slide in, the name slams onto the screen, then it all slides away
  function drawBossIntro() {
    const bi = G.bossIntro;
    if (!bi) return;
    if (window.STICK && bi.type && DRAW.enemy[bi.type]) { drawBossIntroStick(bi); return; }
    const u = 1 - bi.t / bi.max; // 0 → 1
    const inn = Math.min(1, u / 0.15);
    const out = Math.min(1, bi.t / 0.35);
    const k = Math.min(inn, out);
    const bar = Math.round(Math.min(90, H * 0.11) * k);
    ctx.save();
    ctx.fillStyle = 'rgba(8,6,10,0.88)';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    // hazard stripes along the bar edges
    ctx.globalAlpha = k;
    ctx.fillStyle = '#FF4F6A';
    for (let x = -40 + ((G.t * 120) % 40); x < W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, bar); ctx.lineTo(x + 20, bar); ctx.lineTo(x + 14, bar + 6); ctx.lineTo(x - 6, bar + 6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, H - bar); ctx.lineTo(x + 20, H - bar); ctx.lineTo(x + 26, H - bar - 6); ctx.lineTo(x + 6, H - bar - 6); ctx.fill();
    }
    // the name card
    const slam = 1 + Math.max(0, 1 - u / 0.22) * 0.6;
    const y = H * 0.3;
    ctx.translate(W / 2, y);
    ctx.scale(slam, slam);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const size = Math.min(54, W / 13);
    ctx.font = `800 ${Math.round(size * 0.42)}px 'Big Shoulders Stencil Display', sans-serif`;
    ctx.fillStyle = '#FF8A7A';
    ctx.fillText('⚠  BOSS INCOMING  ⚠', 0, -size * 0.75);
    ctx.font = `800 ${Math.round(size)}px 'Big Shoulders Stencil Display', sans-serif`;
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(8,6,10,0.9)';
    ctx.strokeText(bi.name, 0, 0);
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(bi.name, 0, 0);
    if (bi.tip) {
      ctx.font = `600 ${Math.round(Math.max(13, size * 0.32))}px 'Shantell Sans', sans-serif`;
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,6,10,0.9)';
      ctx.strokeText(bi.tip, 0, size * 0.75, W * 0.92 / slam);
      ctx.fillStyle = '#FFD66B'; ctx.fillText(bi.tip, 0, size * 0.75, W * 0.92 / slam);
    }
    ctx.restore();
  }
  // Tree's Company boss entrance: a ruled index card drops in with a big drawing of the boss, its name and a tip
  function drawBossIntroStick(bi) {
    const K = window.STICK;
    const u = 1 - bi.t / bi.max;
    const k = Math.min(1, u / 0.15, bi.t / 0.35);
    const drop = 1 - Math.min(1, u / 0.16); // 1 → 0 as it lands
    K.setBoil(G.t);
    ctx.save();
    // paper bars top and bottom
    const bar = Math.round(Math.min(70, H * 0.08) * k);
    ctx.fillStyle = 'rgba(251,250,244,0.92)';
    ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    ctx.globalAlpha = k; K.pen(ctx, 2, K.INK); K.ln(ctx, 0, bar, W, bar, 2); K.ln(ctx, 0, H - bar, W, H - bar, 2);
    // the card
    const cw = Math.min(W * 0.92, 520);
    const ch = Math.min(H * 0.3, cw * 0.46);
    const cy = H * 0.3 - drop * H * 0.45;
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
  function drawCombo() {
    if (!G || G.combo < 5 || !G.comboT) return;
    const c = viewCenter();
    const x = c.x;
    const y = Math.max(70, c.y - 190 * VS());
    const k = G.combo;
    const pop = 1 + G.comboPop * 0.25;
    const fade = Math.min(1, G.comboT / 0.4);
    const col = window.STICK ? (k >= 50 ? '#D9483B' : k >= 25 ? '#C9741F' : '#D9A21F') : k >= 50 ? '#FF6A4A' : k >= 25 ? '#FF9A3C' : '#FFD66B';
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = window.STICK ? `700 ${k >= 25 ? 26 : 22}px 'Shantell Sans', 'Comic Sans MS', sans-serif` : `800 ${k >= 25 ? 34 : 28}px 'Big Shoulders Stencil Display', sans-serif`;
    ctx.lineWidth = 6; ctx.strokeStyle = window.STICK ? P.outline : INK_STYLE ? 'rgba(30,26,23,0.85)' : 'rgba(6,20,44,0.85)';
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
    if (!b || b.hp <= 0) return;
    // a slim strip on the bottom edge (it used to be a big box over the field): name + thin bar
    const narrow = W < 640;
    const x = narrow ? 150 : (W - Math.min(420, W - 300)) / 2;
    const w = narrow ? W - x - 16 : Math.min(420, W - 300);
    const y = H - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, y, w, 6);
    ctx.fillStyle = P.danger; ctx.fillRect(x, y, w * clamp(b.hp / b.maxHp, 0, 1), 6);
    ctx.font = "700 13px 'Big Shoulders Stencil Display', sans-serif"; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.strokeText(b.d.name, x, y - 4);
    ctx.fillStyle = '#FFB3B0'; ctx.fillText(b.d.name, x, y - 4);
    ctx.restore();
  }
  // screen-space lighting: vignette, a light pool around the rig, danger pulses
  // the light changes over a run: cool start, warm dusk by the last wave, deep night in Endless
  function drawMood() {
    if (!G || !G.wave || G.site.dark || window.STICK) return;
    const w = G.wave;
    let rgb;
    let a;
    if (w <= WAVES) { const u = (w - 1) / (WAVES - 1); rgb = '255,150,70'; a = u * (INK_STYLE ? 0.16 : 0.13); }
    else { rgb = '40,20,90'; a = Math.min(0.32, 0.12 + (w - WAVES) * 0.02); }
    if (a <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = w <= WAVES ? 'soft-light' : 'multiply';
    ctx.fillStyle = `rgba(${rgb},${w <= WAVES ? a * 3 : a})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function drawLighting() {
    drawMood();
    const c = viewCenter();
    const R = Math.hypot(W, H) * 0.62;
    const vg = ctx.createRadialGradient(c.x, c.y, 160 * VS(), c.x, c.y, R);
    vg.addColorStop(0, `${GFX.vig}0)`);
    vg.addColorStop(1, `${GFX.vig}${window.STICK ? 0.1 : INK_STYLE ? 0.55 : 0.6})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    if (!window.STICK) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 300 * VS());
    lg.addColorStop(0, `${GFX.light}${INK_STYLE ? 0.16 : 0.1})`);
    lg.addColorStop(1, `${GFX.light}0)`);
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    }
    if (G.od && G.od.active > 0) {
      const p = (0.2 + Math.sin(G.t * 12) * 0.06 + (G.od.tier - 1) * 0.06) * Math.min(1, G.od.active / 0.6);
      const rgb = ['', '255,214,107', '255,154,60', '255,79,106'][G.od.tier] || '255,150,40';
      const og = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
      og.addColorStop(0, `rgba(${rgb},0)`);
      og.addColorStop(1, `rgba(${rgb},${p})`);
      ctx.fillStyle = og;
      ctx.fillRect(0, 0, W, H);
    }
    const low = G.rig.hp / G.rig.maxHp < 0.3 && G.state === 'playing';
    if ((G.bossBar && G.bossBar.hp > 0) || low) {
      const p = (0.18 + Math.sin(G.t * (low ? 7 : 3)) * 0.1) * (window.STICK ? 0.45 : 1);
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
    const col = window.STICK ? '251,250,244' : INK_STYLE ? '22,15,10' : '6,14,32';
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
    d.fillStyle = INK_STYLE ? 'rgba(18,12,8,0.88)' : 'rgba(2,6,16,0.88)';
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
    const boost = G.od.active > 0 ? 1.45 : 1;
    hole(0, 0, 290 * boost, 1);
    // searchlight along the gold notch
    const fa = G.rig.angle - Math.PI / 2;
    [[200, 120], [320, 150], [450, 180]].forEach(([dd, r]) => hole(Math.cos(fa) * dd, Math.sin(fa) * dd, r * boost, 0.75));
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
      vign(INK_STYLE ? '60,30,20' : '10,5,30', 0.32 * k, 0.36);
    } else if (evMoodKind === 'rush') {
      const b = Math.max(beatPulse(), (G && G.fever > 0) ? 0.3 : 0);
      ctx.globalCompositeOperation = 'lighter';
      vign('200,90,255', (0.08 + b * 0.16) * k, 0.4);
    } else if (evMoodKind === 'meteor') {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(W, 0, 0, W, 0, Math.hypot(W, H) * 0.7);
      g.addColorStop(0, `rgba(255,150,60,${0.2 * k})`); g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // far-off shooting stars streak across the sky now and then
      for (let i = 0; i < 3; i++) {
        const per = 2.6 + i * 0.9; const u = ((now + i * 1.7) % per) / per;
        if (u > 0.35) continue;
        const sx = W * (0.35 + 0.25 * i) + u * 900 * 0.53 * -1 + 300; const sy = -40 + u * 900 * 0.85;
        const a = Math.sin((u / 0.35) * Math.PI) * 0.5 * k;
        const gg = ctx.createLinearGradient(sx, sy, sx + 70, sy - 110);
        gg.addColorStop(0, `rgba(255,230,180,${a})`); gg.addColorStop(1, 'rgba(255,160,80,0)');
        ctx.strokeStyle = gg; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 70, sy - 110); ctx.stroke();
      }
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
      else ctx.fillStyle = INK_STYLE ? `rgba(90,70,50,${0.12 + m.z * 0.12})` : `rgba(234,242,255,${0.1 + m.z * 0.14})`;
      ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function render() {
    // where the card panel starts (phones stack the cards tall, so the rig moves up into the space above them)
    rewardTop = 0;
    if (G && G.state === 'reward') { const rp = document.querySelector('#reward:not(.hidden) .reward-panel'); if (rp) rewardTop = rp.getBoundingClientRect().top; }
    ctx = cvCtx; // if a frame ever stopped part-way, never keep drawing into an off-screen canvas
    const live = dioLive();
    if (window.DIO && window.DIO.ready) window.DIO.show(live);
    const screenCtx = ctx;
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
    if (!G) { drawTitleRig(); return; }
    ctx.save(); ctx.globalAlpha = INK_STYLE ? 0.36 : 0.52; ctx.fillStyle = GFX.ground; ctx.fillRect(0, 0, W, H); ctx.restore();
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
    if (live) drawRigDio(); else drawRig();
    drawSkill();
    drawDrones();
    drawEffects();
    drawRockets();
    drawArenaFog();
    if (G.meteors && G.meteors.length) drawMeteors();
    const pageCtx = ctx;
    if (live) { const m = ctx.getTransform(); ctx = dioT.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, dioT.width, dioT.height); ctx.setTransform(m); }
    drawRhythm(); // rhythm notes sit on top of everything in the world, so they're never hidden
    drawKeyCaps();
    ctx = pageCtx;
    ctx.restore();
    if (live) {
      ctx = screenCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      window.DIO.render({ W, H, dpr, cx: c.x, cy: c.y, t: G.t, ground: dioW, top: dioT, rig: { canvas: dioR, x: c.x, y: c.y, size: 430 * VS(), lift: 105 * VS(), trunkW: 60 * VS(), hitR: (OUT_R + 34) * VS() } });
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
    drawOverdrive();
    drawFever();
    ghostHud();
    if (live) { // test readout, so the phone's frame rate can be reported back
      ctx.save(); ctx.font = "600 12px 'Shantell Sans', sans-serif"; ctx.fillStyle = 'rgba(35,38,77,0.7)'; ctx.textAlign = 'left';
      ctx.fillText(`3D page test · ${window.DIO.fps} fps`, 10, H - 10); ctx.restore();
    }
  }
  // Tree's Company: anything in a corner (stats, pause, banners, the photosynthesis button) fades to see-through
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
    if (play) { const o = odPos(); G.odGhost = pts.some(([x, y, rr]) => Math.hypot(x - o.x, y - o.y) < o.r + rr + 6); }
  }
  // behind the title card: a rig (with evolved parts) turning and test-firing
  let titleRigAt = -1;
  function drawTitleRig() {
    const keep = G;
    G = demoRig;
    if (G.t - titleRigAt > 0.5 || titleRigAt < 0) { titleRigAt = G.t; try { G.rigId = loadSave().choice || 'prospector'; } catch (e) { /* default */ } }
    G.t += 1 / 60;
    G.rig.angle += 0.003;
    G.rig.drill += 0.05;
    G.slots.forEach((s, i) => {
      const p = s.part;
      if (!p) return;
      const pos = slotWorld(i);
      p.dispA = pos.a + Math.sin(G.t * 0.8 + i * 1.7) * 0.4;
      p.fireT = Math.max(0, p.fireT - 1 / 60);
      if (p.type === 'cannon' && p.lvl >= 3) p.spin += 0.25;
      if (Math.random() < 0.012 && p.type !== 'shield' && p.type !== 'repair') p.fireT = 0.2;
    });
    if (window.STICK && window.STICK.titleScene) { drawTitleScene(); drawMotes(); G = keep; return; }
    if (W >= 900) {
      const c = viewCenter();
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(S0 * 1.35, S0 * 1.35);
      drawCones();
      drawRig();
      drawDrones();
      ctx.restore();
    } else drawEmblem(); // phones: the card fills the screen, so the rig spins in a small canvas beside the logo
    drawMotes();
    drawLighting();
    G = keep;
  }
  // Tree's Company: the title shows the tree from the side (protester, sign, Gary, the drum circle, a logger who is early),
  // big beside the card on wide screens, in the small emblem beside the logo on phones. The drummers play to the music.
  let titleBeatN = 0; let titleLastPh = 0;
  function drawTitleScene() {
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
      try { K.titleScene(ctx, G.t, bt); } finally { ctx.restore(); }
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
    try { K.titleScene(e, G.t, bt); } finally { e.setTransform(1, 0, 0, 1, 0, 0); }
  }
  let emblemCtx = null;
  function drawEmblem() {
    const el = document.getElementById('title-emblem');
    if (!el || !el.offsetParent) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sz = el.clientWidth;
    if (el.width !== Math.round(sz * dpr)) { el.width = el.height = Math.round(sz * dpr); emblemCtx = null; }
    if (!emblemCtx) emblemCtx = el.getContext('2d');
    const keepCtx = ctx; ctx = emblemCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height);
    const k = (sz * dpr) / 300;
    ctx.translate(el.width / 2, el.height / 2); ctx.scale(k, k);
    try { drawRig(); drawDrones(); } finally { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx = keepCtx; }
  }
  const demoRig = (() => {
    const slots = SLOT_ANGS.slice(0, 8).map((ang) => ({ ang, r: SLOT_R, part: null, open: true, unlockAnim: 0 }));
    [['cannon', 3], ['shield', 2], ['cannon', 1], ['zapper', 3], ['cannon', 2], ['mortar', 3], ['repair', 1], ['laser', 3]].forEach(([t, l], i) => {
      slots[i].part = { type: t, lvl: l, cd: 0, anim: 1, fireT: 0, flash: 0, charge: 0, aim: null, aimA: null, aimT: 0, dispA: null, spin: 0, evoT: 0 };
    });
    return { state: 'title', t: 0, rig: { angle: 0, vel: 0, hp: 500, maxHp: 500, drill: 0, hurtT: 0 }, slots, decals: [], enemies: [], fx: [], ore: [], plan: null, tut: null, bossBar: null, od: null };
  })();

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
      chew: ['clingers', 'Tap them off.'],
      shot: ['enemy shots', 'Tap shots to swat them.'],
      mortar: ['Mortar Crabs', 'Long-range parts reach them.'],
      beam: ['Laser Sentinels', 'Long-range parts reach them.'],
      barrage: ['the Dreadnought', 'Save Overdrive for bosses.'],
      storm: ['the Storm Titan', 'Tap the blue circles.'],
      phalanx: ['the Phalanx', 'Overdrive when its shield swings away.'],
      colossus: ['the Core Colossus', 'Save Overdrive for wave 15.'],
      herald: ['the Quantum Herald', 'Cover every side.'],
      ram: ['Bore Chargers', 'Tap their gold targets.'],
      bomb: ['Fuse Ticks', 'Tap them before they reach you.']
    }[top] || ['enemy attacks', 'Tap the gold targets.'];
    return `<div class="dmg-report"><b>Hurt most by ${info[0]}</b> · ${info[1]}</div>`;
  }
  // the closest locked goals, as progress bars: a reason for one more run
  function renderGoals(sv) {
    let best = 0;
    let evos = 0;
    try { best = +localStorage.getItem('sitin_best') || 0; evos = JSON.parse(localStorage.getItem('sitin_evos') || '[]').length; } catch (e) { /* fresh */ }
    const g = [];
    const add = (label, cur, max) => { if (cur < max) g.push({ label, cur, max }); };
    if (!sv.bp.includes('saw')) add('Saw Arm · destroy 250 enemies', sv.kills, 250);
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
    const ws = WORKSHOP.filter((w) => sv.ws[w.id] < w.costs.length).map((w) => ({ w, cost: w.costs[sv.ws[w.id]] })).sort((a, b) => a.cost - b.cost)[0];
    // (Tree's Company has no Workshop)
    const top = g.sort((a, b) => b.cur / b.max - a.cur / a.max).slice(0, 2);
    if (!top.length) return '';
    return `<div class="kicker">SO CLOSE</div>${top.map((q) => `<div class="goal"><span>${q.label}</span><i><b style="width:${Math.round((q.cur / q.max) * 100)}%"></b></i><em>${q.cur} / ${q.max}</em></div>`).join('')}`;
  }
  function showUI() {
    const st = G ? G.state : 'title';
    $('title').classList.toggle('hidden', st !== 'title');
    if (st === 'title') renderTitleMeta();
    $('hud').classList.toggle('hidden', !(st === 'playing' || st === 'placing-done'));
    document.body.classList.toggle('in-play', st === 'playing' || st === 'placing-done');
    $('reward').classList.toggle('hidden', st !== 'reward');
    $('place').classList.toggle('hidden', st !== 'placing');
    $('endscreen').classList.toggle('hidden', st !== 'over' && st !== 'won');
    $('pause').classList.toggle('hidden', st !== 'paused');
    $('btn-menu-mid').classList.toggle('hidden', st !== 'reward' && st !== 'placing');
  }
  // rig-picker portraits: each chip shows that rig's own hull and trim (cached per rig + art style)
  // each rig's signature colour (matches its trim); a theme can set RIGS.<id>.tint instead
  const RIG_TINT = { prospector: '#62D68A', bastion: '#C9D3E0', overclocker: '#FF8A3C', tinker: '#5ED1C0', golden: '#FFD24A', navigator: '#7FB2FF', trapper: '#D9A35B', contractor: '#FFE14A', pulsar: '#5FE3FF', daredevil: '#FF5A3C', conductor: '#B9A2FF', storm: '#7C8CFF', alchemist: '#B5E05D' };
  const rigThumbs = {};
  function rigThumb(id) {
    const key = `${id}:${INK_STYLE ? 'i' : 'b'}`;
    if (rigThumbs[key]) return rigThumbs[key];
    const def = RIGS[id];
    const slots = []; // just the hull: the trim is what tells rigs apart
    const keepG = G; const keepCtx = ctx;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    try {
      G = Object.assign({}, demoRig, { thumbTint: def.tint || RIG_TINT[id] || P.good, rigId: id, t: 1.3, slots, rig: { angle: -Math.PI / 2, vel: 0, hp: def.hp, maxHp: def.hp, drill: 0.6, hurtT: 0 }, paint: null, drones: [] });
      ctx = c.getContext('2d');
      ctx.translate(64, 64); ctx.scale(0.78, 0.78); ctx.beginPath(); ctx.arc(0, 0, 81, 0, TAU); ctx.clip();
      drawRig();
      rigThumbs[key] = c.toDataURL();
    } catch (e) {
      rigThumbs[key] = partIcon(def.icon[0], def.icon[1]);
    } finally { G = keepG; ctx = keepCtx; }
    return rigThumbs[key];
  }
  function setDemoLoadout(def) {
    // the title rig is a trophy case: the rig's own start parts, then every evolution found, then basics
    const mk = (t, l) => ({ type: t, lvl: l, cd: 0, anim: 1, fireT: 0, flash: 0, charge: 0, aim: null, aimA: null, aimT: 0, dispA: null, spin: 0, evoT: 0 });
    demoRig.slots.forEach((s) => { s.part = null; s.open = true; });
    START_OPEN.forEach((i, k) => {
      const st = def.start[k];
      if (!st) return;
      const [t, l] = Array.isArray(st) ? st : [st, 1];
      demoRig.slots[i].part = mk(t, l);
    });
    let found = [];
    try { found = JSON.parse(localStorage.getItem('sitin_evos') || '[]').filter((t) => PARTS[t] && !PARTS[t].field); } catch (e) { /* none */ }
    const fill = found.map((t) => [t, 3]).concat(['cannon', 'shield', 'mortar', 'zapper', 'laser', 'repair', 'flak', 'rocket'].map((t) => [t, 1]));
    const order = [0, 4, 2, 6, 1, 5, 3, 7];
    order.forEach((i) => { if (demoRig.slots[i].part || !fill.length) return; const [t, l] = fill.shift(); demoRig.slots[i].part = mk(t, l); });
    demoRig.rig.maxHp = def.hp;
    demoRig.rig.hp = def.hp;
  }
  function renderSites() {
    const sv = loadSave();
    const keepX = $('site-list').scrollLeft;
    $('site-list').innerHTML = SITE_ORDER.map((id) => {
      const st = SITES[id];
      const got = sv.sites.includes(id);
      const col = Object.assign({}, GFX_BASE, st[INK_STYLE ? 'ink' : 'bp']);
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
  function renderMode() {
    const sv = loadSave();
    // (there is no separate mode any more: Easy is the first step of the difficulty row, see renderHazards)
    const d = dailyInfo();
    const db = sv.daily.best[d.key];
    const wk = weeklyInfo();
    const wb = sv.daily.best[wk.key];
    $('weekly-sub').innerHTML = `${RIGS[wk.rig].name} · ${SITES[wk.site].name} · Hard · <b>${wk.mod.name}</b>${wb ? ` · this week's best ${wb.toLocaleString()}` : ''}`;
    $('daily-sub').innerHTML = `${RIGS[d.rig].name} · ${SITES[d.site].name} · <b>${d.mod.name}</b>${db ? ` · today's best ${db.toLocaleString()}` : ''}${sv.daily.streak && (sv.daily.last === d.key || sv.daily.last === todayKey(new Date(Date.now() - 864e5))) ? ` · 🔥 ${sv.daily.streak}-day streak` : ''}`;
  }
  function renderKits() {
    const sv = loadSave();
    const pl = pilotLevel(sv.xp);
    $('kit-list').innerHTML = KITS.map((k) => {
      const got = pl.lvl >= k.lvl;
      return `<button class="mode-chip kit-chip${sv.kit === k.id ? ' on' : ''}${got ? '' : ' locked'}" data-kit="${k.id}" ${got ? '' : 'disabled'} title="${got ? k.desc : `Reach pilot level ${k.lvl}`}">${got ? k.name : `🔒 Lv ${k.lvl}`}</button>`;
    }).join('');
    const cur = KITS.find((k) => k.id === sv.kit);
    $('kit-desc').innerHTML = `<b>${cur.name}:</b> ${cur.desc}`;
    const pt = PAINTS.find((q) => q.id === sv.paint) || PAINTS[0];
    $('look-sum').textContent = `${pt.name} · ${cur.name}`;
    $('kit-list').querySelectorAll('.kit-chip:not(.locked)').forEach((el) => {
      el.onclick = () => { const s2 = loadSave(); s2.kit = el.dataset.kit; writeSave(s2); SFX('click'); renderKits(); };
    });
  }
  function renderPaints() {
    renderKits();
    const sv = loadSave();
    const pl = pilotLevel(sv.xp);
    $('pilot-lv').textContent = `PILOT LV ${pl.lvl} · ${pl.rest} / ${pl.need} XP`;
    $('paint-list').innerHTML = PAINTS.map((q) => {
      const got = pl.lvl >= q.lvl;
      const sw = q.a ? `background:linear-gradient(135deg, ${q.b} 0 50%, ${q.a} 50%);box-shadow: inset 0 0 0 3px ${q.stripe}` : 'background:linear-gradient(135deg,#C9CCC4 0 50%,#9A9D96 50%);box-shadow: inset 0 0 0 3px #E0AE35';
      return `<button class="paint-chip${got ? '' : ' locked'}${sv.paint === q.id ? ' on' : ''}" data-paint="${q.id}" ${got ? '' : 'disabled'} title="${got ? q.name : `Reach pilot level ${q.lvl}`}"><i style="${sw}"></i><span>${got ? q.name : `Lv ${q.lvl}`}</span></button>`;
    }).join('');
    $('paint-list').querySelectorAll('.paint-chip:not(.locked)').forEach((el) => {
      el.onclick = () => { const s = loadSave(); s.paint = el.dataset.paint; writeSave(s); SFX('click'); renderPaints(); demoRig.paint = PAINTS.find((q) => q.id === s.paint); };
    });
    demoRig.paint = PAINTS.find((q) => q.id === sv.paint);
  }
  function renderHazards() {
    const sv = loadSave();
    // two difficulties: Normal to learn on, Challenge for the real test (open from the start)
    const top = HAZ.length - 1;
    $('hz-list').innerHTML = [[0, 'Normal'], [top, 'Challenge']].map(([k, nm]) => `<button class="hz-chip${k === top ? ' hard' : ''}${sv.hazard === k ? ' on' : ''}" data-hz="${k}">${nm}</button>`).join('');
    $('hz-desc').innerHTML = sv.hazard ? `<b>Challenge:</b> ${HAZ[top].desc} <span class="hz-bonus">Scrap ×${(1 + top * 0.3).toFixed(1)}</span>`
      : '<b>Normal:</b> the place to learn. Things overheat, so cool them off.';
    $('hz-list').querySelectorAll('.hz-chip').forEach((el) => {
      el.onclick = () => { const s2 = loadSave(); s2.chill = false; s2.hazard = +el.dataset.hz; writeSave(s2); SFX('click'); renderHazards(); };
    });
    $('scrap-n').textContent = sv.scrap;
  }
  function renderWorkshop() {
    const sv = loadSave();
    $('ws-scrap').textContent = sv.scrap;
    $('ws-list').innerHTML = WORKSHOP.map((w) => {
      const lvl = sv.ws[w.id];
      const max = lvl >= w.costs.length;
      const cost = max ? 0 : w.costs[lvl];
      return `<div class="ws-row"><div class="ws-info"><b>${w.name}</b><span>${w.per[0].toUpperCase() + w.per.slice(1)}</span><i>${'●'.repeat(lvl)}${'○'.repeat(w.costs.length - lvl)}</i></div>
        <button class="btn small${max ? '' : ' primary'}" data-ws="${w.id}" ${max || sv.scrap < cost ? 'disabled' : ''}>${max ? 'MAX' : `Buy · ${cost}`}</button></div>`;
    }).join('');
    $('ws-list').querySelectorAll('[data-ws]').forEach((el) => {
      el.onclick = () => {
        const s = loadSave();
        const w = WORKSHOP.find((q) => q.id === el.dataset.ws);
        const lvl = s.ws[w.id];
        if (lvl >= w.costs.length || s.scrap < w.costs[lvl]) return;
        s.scrap -= w.costs[lvl];
        s.ws[w.id]++;
        writeSave(s);
        SFX('buy');
        renderWorkshop();
        renderHazards();
      };
    });
  }
  function identHtml(id) {
    const d = IDENT[id];
    if (!d) return '';
    return `<span class="rig-ident"><span><i>★ ${d.trait[0]}</i> ${d.trait[1]}</span>`
      + (d.plan ? `<span class="ri-plan">${d.plan}</span>` : '')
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
    $('rig-blurb').innerHTML = `<b>${cur.name}:</b> ${cur.blurb}${identHtml(sv.choice)}`;
    $('rig-list').querySelectorAll('.rig-chip:not(.locked)').forEach((el) => {
      el.onclick = () => { const s = loadSave(); s.choice = el.dataset.rig; writeSave(s); SFX('click'); renderRigPicker(); };
    });
    $('rig-list').querySelectorAll('.rig-chip.locked').forEach((el) => {
      el.onclick = () => { const r2 = RIGS[el.dataset.rig]; SFX('click'); $('rig-blurb').innerHTML = `<b>🔒 ${r2.name}:</b> ${r2.blurb}${identHtml(el.dataset.rig)} <span class="unlock-how">To unlock: ${r2.how}.</span>`; };
    });
    keepRow($('rig-list'), keepX);
    setDemoLoadout(cur);
  }
  const NEWS_VER = 'tc-2026-12-07';
  function renderNews() {
    let seen = '';
    try { seen = localStorage.getItem('sitin_news') || ''; } catch (e) { /* show */ }
    const el = $('news');
    let fresh = true;
    try { fresh = !localStorage.getItem('sitin_save'); } catch (e) { /* no storage: skip the box */ }
    if (seen === NEWS_VER || fresh) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = `<div class="news-head"><b>WHAT'S NEW</b><button class="btn small" id="btn-news">Got it</button></div>
      <ul><li><b>A notebook.</b> The breaks between waves are taped pages that turn over.</li><li><b>Easier to see:</b> bigger people on phones, lighter marks on the paper, and no locks around the tree mid-wave.</li><li><b>The afternoon goes on.</b> The light gets warmer wave by wave. Some days there's a breeze, or a drizzle. Each place has more drawn in it.</li><li><b>Where to?</b> After each wave: the stall, a tough crowd, a bake sale, something odd, or the workshop.</li></ul>`;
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
    show('sec-look', pilotLevel(sv.xp).lvl >= 2);
    show('sec-site', sv.sites.length > 1);
    show('hz-wrap', true);
    show('sec-records', played);
    show('sec-shelves', played);
    show('btn-workshop', played || sv.scrap > 0);
    document.querySelector('.challenge-row').classList.toggle('hidden', !played);
    $('title-best').classList.toggle('hidden', !played);
  }
  let guideTries = 0;
  function renderGuide() {
    const sv = loadSave();
    let missing = false;
    const met = Object.keys(GUIDE).filter((t) => sv.seen.includes(t));
    const el = $('enemy-guide');
    if (!met.length) { el.innerHTML = ''; return; }
    // a portrait wall of every enemy (unmet ones are dark "?" tiles); tap one to read about it
    const all = Object.keys(GUIDE);
    const newest = sv.seen.slice().reverse().find((t) => GUIDE[t]) || met[0];
    el.innerHTML = `<div class="how-k">PEOPLE YOU'VE MET · ${met.length} / ${all.length}</div><div class="guide-wall">${all.map((t) => {
      if (!met.includes(t)) return '<button class="gw" data-guide="?" aria-label="Not met yet">?</button>';
      let src = '';
      try { src = DRAW.enemy[t] ? drawnPortrait(t) : spriteURL('enemy:' + (ENEMY_SPRITE[t] || t)) || ''; if (!src && t !== 'supply_crate') missing = true; } catch (e) { /* no icon */ }
      return `<button class="gw met${t === newest ? ' on' : ''}${/^boss_/.test(t) ? ' boss' : ''}" data-guide="${t}" aria-label="${GUIDE[t][0]}">${src ? `<img src="${src}" alt="">` : '<i>📦</i>'}</button>`;
    }).join('')}</div><p class="feat-cap" id="guide-cap"><b>${GUIDE[newest][0]}</b> · ${GUIDE[newest][1]}</p>`;
    // sprites bake lazily: try again shortly so the real pictures appear
    if (missing && guideTries++ < 8) setTimeout(() => { if (!G) renderGuide(); }, 400);
  }
  function renderTitleMeta() {
    revealTitle();
    renderGuide();
    renderNews();
    renderRecords();
    renderRigPicker();
    renderSites();
    renderMode();
    renderPaints();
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
    $('hud-speed').textContent = `Enemy speed ${Math.round(spdMul(G.wave) * G.hz.spd * G.mods.spd * 100)}%${G.daily ? ` · ${G.daily.weekly ? 'Weekly' : 'Daily'}: ${G.daily.mod.name}` : G.chill ? ' · Easy' : G.hz.level ? ` · ${HAZ[G.hz.level].name}` : ''}${G.contract ? ` · 📜 ${CONTRACTS[G.contract].name}` : ''}`;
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
    (G.weak || []).forEach((w) => out.push({ o: w, kind: 'weak', x: w.e.x + w.ox, y: w.e.y + w.oy, r: w.e.d.r }));
    (G.marks || []).forEach((m) => { if (m.hit && m.onDone && !m.fumbled) out.push({ o: m, kind: 'parry', x: m.line ? m.x2 : m.x, y: m.line ? m.y2 : m.y, r: m.r || 30 }); });
    if (G.hold) out.push({ o: G.hold, kind: 'hold', x: G.hold.e.x, y: G.hold.e.y, r: G.hold.e.d.r });
    if (G.slash) { const [x1, y1, x2, y2] = slashEnds(); out.push({ o: G.slash, kind: 'slash', x: (x1 + x2) / 2, y: (y1 + y2) / 2, r: 20 }); }
    if (G.roll) out.push({ o: G.roll, kind: 'roll', x: G.roll.x, y: G.roll.y, r: 34 });
    if (G.echo && RT() >= G.echo.resp0 - G.echo.cnt) out.push({ o: G.echo, kind: 'echo', x: G.echo.x, y: G.echo.y, r: 34 });
    (G.meteors || []).forEach((m) => { if (m.t < MET_FALL - 0.25) out.push({ o: m, kind: 'meteor', x: m.x, y: m.y, r: 30 }); });
    G.enemies.forEach((e) => {
      if (e.hp <= 0 || e.spawnT < 0.4) return;
      if (e.shell) out.push({ o: e, kind: 'shell', x: e.x, y: e.y, r: e.d.r });
      else if (e.d.bomb && Math.hypot(e.x, e.y) < HULL_R + 330) out.push({ o: e, kind: 'tick', x: e.x, y: e.y, r: e.d.r });
    });
    return out;
  }
  // Keyboard mode = three things (user, PC build #8): SPACE hits the beat targets (gold spots, parries, holds, slashes,
  // drum rolls: whichever is closest to its perfect moment; hold it for holds, mash it for drums), the NUMBER keys play
  // tap sequences, and the MOUSE clicks everything else (meteors, shells, fuse ticks, pickups). E is Overdrive.
  const RHYTHM_KEYS = [' '];
  let keysTaught = false;
  // how long (seconds) until a target's perfect moment: 0 = now. null = pressing now would only waste it.
  function keyWait(t, now) {
    const o = t.o;
    switch (t.kind) {
      case 'roll': return -1; // mash
      case 'seq': return null; // number keys
      case 'hold': return o.down ? null : 0.12;
      case 'parry': { const u = 1 - o.life / o.max; return u < SK.parryOpen() ? null : Math.max(0, (SK.parryPerfect() - u) * o.max); }
      case 'weak': return Math.abs(SK.weakPerfect() * o.life - o.t);
      case 'slash': return Math.abs(beatSigned(now));
      case 'echo': { const n = o.notes.find((q) => !q.res); return n ? Math.abs(n.at - now) : null; }
      case 'tick': case 'meteor': case 'shell': return null; // mouse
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
    else if (t.kind === 'parry') parry(o);
    else if (t.kind === 'hold') { if (!o.down) holdPress(o); }
    else if (t.kind === 'slash') { // a key press counts as a swipe straight across the line
      const [x1, y1, x2, y2] = slashEnds();
      const A = toScreen(x1, y1); const B = toScreen(x2, y2);
      const mx = (A.x + B.x) / 2; const my = (A.y + B.y) / 2; const dx = B.x - A.x; const dy = B.y - A.y; const L = Math.hypot(dx, dy) || 1;
      trySlash([{ x: mx - (dy / L) * 40, y: my + (dx / L) * 40 }, { x: mx + (dy / L) * 40, y: my - (dx / L) * 40 }]);
    } else if (t.kind === 'roll') rollTap(o);
    else if (t.kind === 'echo') hitEcho(o);
    else if (t.kind === 'meteor') meteorImpact(o, true);
    else if (t.kind === 'shell') crackShell(o, true);
    else if (t.kind === 'tick') popTick(o);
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
  function rhythmKeyUp(ev, k) {
    if (!rhythmKeys || !G || !G.hold || !G.hold.down || !RHYTHM_KEYS.includes(k)) return;
    stampTap(ev); holdRelease(false);
  }
  // one small tag over the target the next press will hit (world space, drawn after the rhythm layer)
  function drawKeyCaps() {
    if (!rhythmKeys || !G || G.state !== 'playing') return;
    let t = keyPick();
    if (!t && G.hold && G.hold.down) t = { x: G.hold.e.x, y: G.hold.e.y, r: G.hold.e.d.r, kind: 'held' };
    if (!t) return;
    if (!keysTaught) { keysTaught = true; teachOnce('sitin_keys2_taught', '<b>Space</b> on the beat · <b>1 2 3 4</b> for numbers · <b>click</b> the rest. <b>E</b> = Overdrive.'); }
    const k = Math.max(1.1, wtx() * 1.6);
    const label = t.kind === 'held' ? 'LET GO ON THE BEAT' : t.kind === 'roll' ? 'MASH' : 'SPACE';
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
    if (dioLive()) ev = dioEv(ev);
    if (G.state === 'placing' && PARTS[G.placing].field) {
      const c = viewCenter();
      if (!fieldPlace((ev.clientX - c.x) / VS(), (ev.clientY - c.y) / VS())) SFX('click');
      return;
    }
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
    if (G.state === 'placing') {
      const i = slotUnderScreen(ev.clientX, ev.clientY);
      if (i >= 0 && !placeAt(i)) SFX('click');
      return;
    }
    if (G.state !== 'playing') return;
    const od = odPos();
    if (!window.STICK && Math.hypot((ev.rawX ?? ev.clientX) - od.x, (ev.rawY ?? ev.clientY) - od.y) < od.r + 10 && !(G.odGhost && !odTier())) { activateOverdrive(); return; } // see-through button: the tap goes to the enemy behind it
    const sqn = seqAtScreen(ev.clientX, ev.clientY);
    if (sqn) { hitSeq(sqn); return; }
    const ech = echoAtScreen(ev.clientX, ev.clientY);
    if (ech) { hitEcho(ech); return; }
    const hd = holdAtScreen(ev.clientX, ev.clientY);
    if (hd) { holdPress(hd); swipe = null; return; }
    const rl = rollAtScreen(ev.clientX, ev.clientY);
    if (rl) { rollTap(rl); return; }
    swipe = G.slash ? { pts: [{ x: ev.clientX, y: ev.clientY }] } : null;
    const pick = dropAtScreen(ev.clientX, ev.clientY);
    if (pick) { grabDrop(pick); return; }
    const wk = weakAtScreen(ev.clientX, ev.clientY);
    if (wk) { hitWeak(wk); return; }
    const mt = meteorAtScreen(ev.clientX, ev.clientY);
    if (mt) { meteorImpact(mt, true); return; }
    const shb = shellAtScreen(ev.clientX, ev.clientY);
    if (shb) { crackShell(shb, true); return; }
    const tk = tickAtScreen(ev.clientX, ev.clientY);
    if (tk) { popTick(tk); return; }
    const mk = markAtScreen(ev.clientX, ev.clientY);
    if (mk) { parry(mk); return; }
    const sh = shotAtScreen(ev.clientX, ev.clientY);
    if (sh) { swatShot(sh); return; }
    const si = slotUnderScreen(ev.clientX, ev.clientY);
    if (si >= 0 && ventReady(si) && ventAt(si)) return;
    const cl = clingerAtScreen(ev.clientX, ev.clientY);
    if (cl) { flickClinger(cl); return; }
    if (si >= 0 && ventAt(si)) return;
    const c = viewCenter();
    const onTree = Math.hypot(ev.clientX - c.x, ev.clientY - c.y) < (HULL_R + (G.tb ? 30 : 8)) * VS();
    if (onTree && treeTap()) return;
    if (onTree) repulse();
  }
  let swipe = null; // pointer path while a slash line is up
  window.addEventListener('pointermove', (ev) => {
    if (!swipe || !G || !G.slash) return;
    const sp = dioLive() ? window.DIO.unproject(ev.clientX, ev.clientY) : { x: ev.clientX, y: ev.clientY };
    swipe.pts.push(sp);
    stampTap(ev); // judge the slash when the finger actually crossed the line
    if (trySlash(swipe.pts)) swipe = null;
  });
  const pointerEnd = (ev) => { stampTap(ev); if (G && G.hold && G.hold.down && G.state === 'playing') holdRelease(false); swipe = null; };
  window.addEventListener('pointerup', pointerEnd);
  window.addEventListener('pointercancel', pointerEnd);
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    keys[k] = true;
    if (rhythmKeyDown(ev, k)) { ev.preventDefault(); return; }
    if ((k === 'p' || k === 'escape') && G) togglePause();
    if ((k === 'e' || (k === ' ' && !rhythmKeys)) && G && G.state === 'playing') { ev.preventDefault(); activateOverdrive(); }
    if (k === 'r' && G && G.state === 'playing') repulse();
    if (k === 'enter' && G && (G.state === 'over' || G.state === 'won') && !$('endscreen').classList.contains('hidden')) { ev.preventDefault(); $('btn-again').click(); }
  });
  window.addEventListener('keyup', (ev) => { const k = ev.key.toLowerCase(); keys[k] = false; rhythmKeyUp(ev, k); });
  window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); if (G && G.state === 'playing') togglePause(); });
  function pauseInfo() {
    const links = [];
    PAIRS.forEach(([i, j]) => { const a = G.slots[i].part; const b = G.slots[j].part; const ln = a && b && linkOf(a.type, b.type); if (ln && !links.includes(ln.name)) links.push(ln.name); });
    const rows = [
      ['Score', G.score.toLocaleString()],
      ['Wave', G.endless ? `${G.wave} (endless)` : `${G.wave} / ${WAVES}`],
      ['Difficulty', G.daily ? `${G.daily.label} · ${G.daily.mod.name}` : G.chill ? 'Easy' : HAZ[G.hz.level].name],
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
    if (G.echo) { const ec = G.echo; ec.call0 += sh; ec.resp0 += sh; ec.calls = ec.calls.map((c) => c + sh); ec.notes.forEach((n) => { n.at += sh; }); }
    if (G.hold && G.hold.down) { G.hold.at0 += sh; G.hold.fullAt += sh; }
    if (G.weak) G.weak.forEach((w) => { if (w.at != null) { w.at += sh; w.t0 += sh; } });
    if (G.pauseRT) G.pauseRT += sh;
  }
  try { window.RigMusic.onClockShift = moveRhythm; } catch (e) { /* no music */ }
  function togglePause() {
    // the menu opens mid-wave and between waves (card pick / placing); Resume goes back to the same screen
    if (G.state === 'playing' || G.state === 'reward' || G.state === 'placing') { G.prePause = G.state; G.state = 'paused'; G.pauseRT = RT(); hideCoach(); pauseInfo(); showUI(); } else if (G.state === 'paused') { G.state = G.prePause || 'playing'; G.prePause = null; if (G.state === 'playing') shiftRhythm(RT() - (G.pauseRT || RT())); showUI(); }
  }

  // ---- Buttons -----------------------------------------------------------------------------------------------
  // Share: a short spoiler-free summary (great for comparing Daily Digs)
  function shareText() {
    const won = G.state === 'won';
    const head = G.daily ? `Mitch's Miners · ${G.daily.label} ${G.daily.weekly ? `week of ${G.daily.key.slice(1)}` : G.daily.key} (${G.daily.mod.name})` : `Mitch's Miners · ${G.site.name}${G.chill ? ' · Easy' : G.hz.level ? ` · ${HAZ[G.hz.level].name}` : ''}`;
    const n = Math.max(WAVES, G.wave);
    let row = '';
    for (let w = 1; w <= n; w++) {
      const boss = w % 3 === 0;
      const cleared = won ? w <= WAVES : w < G.wave;
      row += cleared ? (boss ? '👑' : '🟩') : (w === G.wave && !won ? '💥' : '⬛');
      if (w === WAVES && n > WAVES) row += ' ∞ ';
    }
    const extra = [`Combo ×${G.bestCombo || 0}`, `Perfects ${G.reads || 0}`];
    if (G.daily && !G.daily.weekly) { const sv = loadSave(); if (sv.daily.streak) extra.push(`🔥${sv.daily.streak}`); }
    return `${head}\n${G.score.toLocaleString()} pts · ${won ? 'Victory!' : G.endless ? `Endless wave ${G.wave}` : `Wave ${G.wave}`}\n${row}\n${extra.join(' · ')}\nhttps://brothertonmitch-ots.github.io/mitch-miners/`;
  }
  // a 1200x630 result card: score, mode, wave strip and a snapshot of the rig from the game canvas
  function shareCard() {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 630;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 1200, 630);
    bg.addColorStop(0, INK_STYLE ? '#3A2A22' : '#123665'); bg.addColorStop(1, INK_STYLE ? '#1E1A17' : '#0A2142');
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
    const mode = G.daily ? `${G.daily.label.toUpperCase()} · ${G.daily.mod.name.toUpperCase()}` : `${G.site.name.toUpperCase()}${G.chill ? ' · CHILL' : G.hz.level ? ` · ${HAZ[G.hz.level].name.toUpperCase()}` : ''}`;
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
  $('btn-art').textContent = `Art: ${INK_STYLE ? 'Ink & Grit' : 'Blueprint'}`;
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
  $('btn-art').onclick = () => { try { localStorage.setItem('sitin_art_style', INK_STYLE ? 'blueprint' : 'ink'); } catch (e) { /* stays */ } location.reload(); };
  $('btn-start').onclick = () => { unlockAudio(); SFX('click'); newGame(); startWave(); };
  const sameChallenge = () => ({ daily: !!(G && G.daily && !G.daily.weekly), weekly: !!(G && G.daily && G.daily.weekly) });
  $('btn-again').onclick = () => { SFX('click'); newGame(sameChallenge()); startWave(); };
  $('btn-weekly').onclick = () => { unlockAudio(); SFX('click'); newGame({ weekly: true }); startWave(); };
  $('btn-endless').onclick = () => { SFX('click'); if (G && G.state === 'won') keepDigging(); };
  $('btn-daily').onclick = () => { unlockAudio(); SFX('click'); newGame({ daily: true }); startWave(); };
  // Back: return to the same cards (the pick is NOT used up)
  $('btn-skip').onclick = () => { if (!G || G.state !== 'placing') return; SFX('click'); G.placing = null; openReward(true); };
  // Skip on the card screen: pass on this pick for a little ore
  $('btn-pass').onclick = () => {
    if (window.STICK && G && G.workshop) { SFX('click'); workshopDone(); return; }
    if (window.STICK && G && G.stall) { SFX('click'); stallDone(); return; }
    if (!G || G.state !== 'reward' || G.tut) return;
    SFX('buy');
    gainOre(15);
    addText(0, -HULL_R - 40, '+15 ORE', P.gold, 18);
    finishPlacement(false);
  };
  $('btn-pause').onclick = () => { SFX('click'); togglePause(); };
  $('btn-menu-mid').onclick = () => { SFX('click'); togglePause(); };
  $('btn-resume').onclick = () => { SFX('click'); togglePause(); };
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
  $('btn-restart').onclick = () => { SFX('click'); const same = sameChallenge(); hideCoach(); newGame(same); startWave(); };
  $('btn-quit').onclick = () => { SFX('click'); G = null; hideCoach(); showUI(); };
  $('btn-menu').onclick = () => { SFX('click'); G = null; hideCoach(); showUI(); };
  $('btn-workshop').onclick = () => { SFX('click'); renderWorkshop(); $('workshop').classList.remove('hidden'); };
  $('btn-ws-close').onclick = () => { SFX('click'); $('workshop').classList.add('hidden'); renderTitleMeta(); };
  $('btn-reroll').onclick = () => { if (window.STICK && G && G.stall) { stallRestock(); return; } if (!G || G.state !== 'reward' || G.rerolls <= 0) return; G.rerolls--; SFX('click'); openReward(); };

  // ---- Loop -------------------------------------------------------------------------------------------------
  let last = performance.now();
  const MIN_FRAME = 1000 / 61; // cap at ~60 fps: 120 Hz phones were drawing twice as often for no gain (and running hot)
  function frame(now) {
    if (now - last < MIN_FRAME - 1.5) { requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (G && G.state !== 'paused' && G.state !== 'over' && G.state !== 'won') {
      update(dt);
    }
    render();
    requestAnimationFrame(frame);
  }
  try { window.MM.SVGs.preloadAll(); } catch (e) { /* sprites bake lazily */ }
  showUI();
  requestAnimationFrame(frame);

  // test hook for automated checks (harmless in play)
  window.RIG = { get G() { return G; }, botTreeTap: () => { tapRT = null; if (!G || !G.tb) return false; G.tb.at = RT(); return treeTap(); }, WAVE_EVENTS, hitEnemy, stallBuy: buyStall, stallDone, forkPick, eventPick, workshopSell, workshopDone, stallPrice, stallRoom, startRoll, rollTap, forceEvent: (k) => { G.forceEv = k; }, takeMod, MODS, startSeq, startEcho, hitEcho, startHold, startSlash, hitSeq, holdPress, holdRelease, trySlash, slashEnds, startFever, setChallenge: (o) => Object.assign(CHALLENGE, o), hitWeak, parry, ventAt, HEATLESS, SK, WAVES, nb, PAIRS, stageOf, grabDrop, toScreen, spawnDrop, DROPS, fieldPlace, fieldTarget, SITES, applySite, HAZ, hazardMods, WORKSHOP, activateOverdrive, EVO, OD_TIERS, odT, RIGS, loadSave, writeSave, newGame, startWave, update, render, placeAt, beginPlacing, openReward, placeAction, PARTS, shareText, shareCard, repulse, weeklyInfo, linkOf, LINKS, ENEMIES, spawnEnemy, planWave, dailyInfo, renderGoals, openPerks, PERKS, THEME, themeTemplate };
})();
