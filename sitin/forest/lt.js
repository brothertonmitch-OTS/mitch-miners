// Butter Bars (Tree's Company until 2026-12-14): the LT (v47, 2026-12-13; the user: the obstacles are gone, the LT is the show). A big inked stick
// figure who dances to your taps: every hit is the next step of a dance, a new dance comes every couple of bars, and a
// longer streak brings out the bigger ones. Misses rattle the LT (a flinch, sweat, papers on the floor); out of
// composure, the LT walks off. forest.js calls hit, miss, step, end and draw; nothing in here changes the score.
//
// Units of k: feet at 0, hip -32, shoulders -61, head centre -78. A pose is a few joints; knees and elbows are solved.
(function () {
  'use strict';
  const INK = '#23264D', GOLD = '#FFC24A', RED = '#D9483B', TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rand = (a, b) => a + Math.random() * (b - a);
  let cx = null; // the canvas being drawn on
  const path = (k, pts) => { cx.beginPath(); pts.forEach(([a, b], i) => (i ? cx.lineTo(a * k, b * k) : cx.moveTo(a * k, b * k))); cx.closePath(); };
  const box = (k, x, y, w, h) => { cx.fillRect(x * k, y * k, w * k, h * k); cx.strokeRect(x * k, y * k, w * k, h * k); };
  const label = (k, txt, size) => { cx.fillStyle = RED; cx.font = `800 ${size * k}px 'Shantell Sans', sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(txt, 0, 0.2 * k); };

  // WHO (2026-12-09): one is picked at random each game. Each has a job, lines, a star-drop shout, a prop for the right
  // hand (drawn from the hand, up and out; long: it has a stick, so as a guitar the stick is the neck) and maybe a hat.
  // Affectionate, deadpan, nothing about real people. (New lines get shown to the user first.)
  const ROSTER = [
    { id: 'pilot', job: 'Pilot', afsc: '11X', shout: 'I EARNED THESE AVIATORS NONNERS!!',
      lines: ['Is this in the sim? Asking for a friend.', "I'll be in the jet. Mentally.", 'Callsign pending. Suggestions welcome.', 'Copy all. What did you say?', 'This would be easier from 30,000 feet.'],
      prop: (k) => { // a helmet, visor down, by its chin strap
        cx.fillStyle = '#B9BDB0'; cx.beginPath(); cx.arc(6 * k, -9 * k, 10 * k, Math.PI * 0.72, Math.PI * 2.08); cx.lineTo(11 * k, -3 * k); cx.lineTo(9 * k, 1.5 * k); cx.closePath(); cx.fill(); cx.stroke();
        cx.fillStyle = INK; cx.beginPath(); cx.arc(6 * k, -9 * k, 10 * k, -Math.PI * 0.3, Math.PI * 0.08); cx.lineTo(7 * k, -6 * k); cx.quadraticCurveTo(4.6 * k, -11 * k, 7 * k, -14.4 * k); cx.closePath(); cx.fill(); cx.stroke();
        cx.strokeStyle = '#fff'; cx.lineWidth *= 0.8; cx.beginPath(); cx.moveTo(10.5 * k, -13 * k); cx.lineTo(13 * k, -10 * k); cx.stroke(); } },
    { id: 'maint', job: 'Maintenance', afsc: '21A', shout: 'CODE ONE! SHE FLIES, BABY!!',
      lines: ['Have you tried turning the jet off and on?', 'I signed for that. Which one was it?', 'Torque spec? Feelings-tight.', "It's not broken, it's 'awaiting parts'."],
      long: true, prop: (k) => { // a giant wrench
        cx.save(); cx.lineWidth = 5.4 * k; cx.beginPath(); cx.moveTo(0, 5 * k); cx.lineTo(0, -15 * k); cx.stroke(); cx.strokeStyle = '#B9BDB0'; cx.lineWidth = 2.8 * k; cx.beginPath(); cx.moveTo(0, 5 * k); cx.lineTo(0, -15 * k); cx.stroke(); cx.restore();
        cx.fillStyle = '#B9BDB0'; cx.beginPath(); cx.arc(0, -20 * k, 7 * k, -Math.PI * 0.32, Math.PI * 1.32); cx.lineTo(-1.6 * k, -19 * k); cx.lineTo(1.6 * k, -19 * k); cx.closePath(); cx.fill(); cx.stroke(); } },
    { id: 'intel', job: 'Intelligence', afsc: '14N', shout: 'CALLED IT!! ...THAT PART IS CLASSIFIED!!',
      lines: ["I can neither confirm nor deny that I'm lost.", 'This briefing is classified. Even to me.', "I've been tracking that group chat for weeks.", "The enemy's most likely course of action: snacks."],
      prop: (k) => { // a folder stamped SECRET
        cx.fillStyle = '#F2D28B'; box(k, -3, -12, 19, 14); path(k, [[-3, -12], [-1, -14.5], [5, -14.5], [6.5, -12]]); cx.fill(); cx.stroke();
        cx.save(); cx.translate(6.5 * k, -5 * k); cx.rotate(-0.1); cx.strokeStyle = RED; cx.lineWidth = 0.6 * k; cx.strokeRect(-8 * k, -2.9 * k, 16 * k, 5.8 * k); label(k, 'SECRET', 4.1); cx.restore(); } },
    { id: 'wx', job: 'Weather', afsc: '15W', shout: '100% CHANCE OF AWESOME!!',
      lines: ['Forecast: 40% chance of me being right.', "It's not raining. That's tactical moisture.", 'I predicted this. Loosely.', 'Winds are calm. I am not.'],
      long: true, prop: (k) => { // an umbrella
        cx.beginPath(); cx.moveTo(0, -30 * k); cx.lineTo(0, 5 * k); cx.quadraticCurveTo(0, 9 * k, 4 * k, 7.5 * k); cx.stroke();
        cx.fillStyle = '#9FC3E6'; cx.beginPath(); cx.moveTo(-17 * k, -20 * k); cx.quadraticCurveTo(-13 * k, -33 * k, 0, -33 * k); cx.quadraticCurveTo(13 * k, -33 * k, 17 * k, -20 * k);
        for (const a of [11.3, 0, -11.3]) cx.quadraticCurveTo(a * k, -24 * k, (a - 5.65) * k, -20 * k); cx.closePath(); cx.fill(); cx.stroke();
        cx.beginPath(); cx.moveTo(-5.6 * k, -20 * k); cx.quadraticCurveTo(-4 * k, -29 * k, 0, -33 * k); cx.quadraticCurveTo(4 * k, -29 * k, 5.6 * k, -20 * k); cx.stroke(); } },
    { id: 'sf', job: 'Security Forces', afsc: '31P', shout: 'NOBODY GETS PAST THE BERET!!',
      lines: ['Halt! ...Okay, carry on.', 'My beret has seen things.', "Is that a 100% ID check? It's 98%. I'll allow it.", 'Nobody gets past me. Except those guys.'],
      prop: (k) => { // a whistle on its cord
        cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(-1 * k, 8 * k, 4 * k, 9 * k); cx.stroke();
        cx.fillStyle = '#B9BDB0'; cx.beginPath(); cx.arc(5 * k, -4 * k, 6 * k, -Math.PI * 0.5, Math.PI * 1.1); cx.lineTo(-1 * k, -10 * k); cx.lineTo(16 * k, -10 * k); cx.lineTo(16 * k, -5.4 * k); cx.lineTo(10.6 * k, -5.4 * k); cx.fill(); cx.stroke();
        cx.fillStyle = INK; cx.beginPath(); cx.arc(5 * k, -4 * k, 2 * k, 0, TAU); cx.fill(); },
      head: (k) => { // the beret, pulled to one side
        cx.fillStyle = '#2E3A6E'; cx.beginPath(); cx.moveTo(-10.5 * k, -5 * k); cx.quadraticCurveTo(-14 * k, -14 * k, -3 * k, -14.5 * k); cx.quadraticCurveTo(8 * k, -15 * k, 15 * k, -6.5 * k); cx.quadraticCurveTo(14 * k, -3 * k, 9 * k, -5.5 * k); cx.quadraticCurveTo(0, -8 * k, -10.5 * k, -5 * k); cx.closePath(); cx.fill(); cx.stroke();
        cx.fillStyle = GOLD; cx.fillRect(-7.4 * k, -11 * k, 3 * k, 3.4 * k); cx.strokeRect(-7.4 * k, -11 * k, 3 * k, 3.4 * k); } },
    { id: 'ce', job: 'Civil Engineer', afsc: '32E', shout: 'LOAD-BEARING LEGEND, BABY!!',
      lines: ['I made a PowerPoint about this ditch.', "That's load-bearing. Probably.", 'We can fix it. Fiscal year 2031.', 'Who moved my cones?'],
      long: true, prop: (k) => { // a rolled-up blueprint
        cx.fillStyle = '#9FC3E6'; box(k, -3.4, -21, 6.8, 27); cx.fillStyle = '#DCEAF6'; cx.beginPath(); cx.ellipse(0, -21 * k, 3.4 * k, 1.6 * k, 0, 0, TAU); cx.fill(); cx.stroke();
        cx.lineWidth *= 0.7; cx.beginPath(); cx.moveTo(-3.4 * k, -8 * k); cx.lineTo(3.4 * k, -7 * k); cx.stroke(); },
      head: (k) => { // a hard hat
        cx.fillStyle = GOLD; cx.beginPath(); cx.arc(0, -5 * k, 10.4 * k, Math.PI, TAU); cx.closePath(); cx.fill(); cx.stroke(); cx.beginPath(); cx.moveTo(-13 * k, -5 * k); cx.lineTo(14.5 * k, -5 * k); cx.lineWidth *= 1.5; cx.stroke();
        cx.lineWidth /= 1.5; cx.beginPath(); cx.moveTo(-2.4 * k, -15 * k); cx.lineTo(-2.4 * k, -7 * k); cx.moveTo(2.4 * k, -15 * k); cx.lineTo(2.4 * k, -7 * k); cx.stroke(); } },
    { id: 'cyber', job: 'Cyber', afsc: '17S', shout: "I'M IN!! IN WHAT?? WHO CARES!!",
      lines: ['Have you tried pulling your CAC out and back in?', 'My password is Password1. Was. Was!', "It's a feature, not a vulnerability.", 'I am in. In what, unclear.'],
      prop: (k) => { // a laptop, open
        cx.fillStyle = '#B9BDB0'; path(k, [[-4, 0], [18, 0], [20, 3.4], [-6, 3.4]]); cx.fill(); cx.stroke(); cx.fillStyle = '#35457F'; box(k, -3, -15, 20, 15);
        cx.strokeStyle = '#9FD08A'; cx.beginPath(); for (const [a, b, c] of [[0, -11, 7], [0, -8, 12], [0, -5, 5]]) { cx.moveTo(a * k, b * k); cx.lineTo((a + c) * k, b * k); } cx.stroke(); } },
    { id: 'fin', job: 'Finance', afsc: '65F', shout: 'DOLLA DOLLA DOLLA BILLS BABY!!',
      lines: ['Per diem? I barely know him.', "That's a travel voucher problem.", 'I can approve that. In 6 to 8 weeks.', 'The budget is fine. Do not check.'],
      prop: (k) => { // a calculator
        cx.fillStyle = '#fff'; box(k, -3, -17, 15, 21); cx.fillStyle = '#9FC3E6'; box(k, -0.6, -14.6, 10.2, 5);
        cx.fillStyle = INK; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cx.fillRect((-0.4 + i * 3.8) * k, (-7 + j * 3.3) * k, 2.4 * k, 2 * k); } },
    { id: 'pa', job: 'Public Affairs', afsc: '35P', shout: 'SOMEBODY GET THAT FOR THE SOCIALS!!',
      lines: ["I've made a slide about this. It's mostly clip art.", 'Can we get that hit again for the socials?', 'Smile! Not you. The other one.', "That's not a crisis, that's content."],
      prop: (k) => { // a camera
        cx.fillStyle = INK; box(k, 2, -15.4, 7, 4); box(k, -4, -12, 20, 13); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(6 * k, -5.4 * k, 5 * k, 0, TAU); cx.fill(); cx.stroke(); cx.fillStyle = '#9FC3E6'; cx.beginPath(); cx.arc(6 * k, -5.4 * k, 2.6 * k, 0, TAU); cx.fill(); cx.stroke();
        cx.fillStyle = GOLD; cx.fillRect(12 * k, -10.6 * k, 2.6 * k, 2 * k); } },
    { id: 'space', job: 'Space Operations', afsc: '13S', shout: 'I OUTRANK THE MOON NOW!!',
      lines: ['In space, nobody can hear you brief.', 'Technically, I outrank the moon.', 'Orbit is just falling with confidence.', 'Hold on, my satellite is buffering.'],
      long: true, prop: (k) => { // a little satellite on a stick
        cx.beginPath(); cx.moveTo(0, 5 * k); cx.lineTo(0, -18 * k); cx.stroke(); cx.fillStyle = '#9FC3E6'; box(k, -17, -27, 12, 8); box(k, 5, -27, 12, 8);
        cx.beginPath(); for (const a of [-13, -9, 9, 13]) { cx.moveTo(a * k, -27 * k); cx.lineTo(a * k, -19 * k); } cx.stroke(); cx.fillStyle = '#B9BDB0'; box(k, -5, -28, 10, 10); cx.beginPath(); cx.moveTo(0, -28 * k); cx.lineTo(0, -32 * k); cx.stroke(); } },
    { id: 'fss', job: 'Force Support', afsc: '38F', shout: 'CLOSED MONDAY THRU FRIDAY, 0800-1500 FOR LUNCH!!',
      lines: ['Take a number. We are now serving number 4.', 'Have you checked the website? It is also closed.', 'That is the wrong form. Here is the right form. Also wrong.', 'The gym is open 24/7. Except right now.'],
      long: true, prop: (k) => { // a CLOSED sign on a stick
        cx.beginPath(); cx.moveTo(0, 5 * k); cx.lineTo(0, -16 * k); cx.stroke(); cx.fillStyle = '#fff'; box(k, -15, -29, 30, 13); cx.save(); cx.translate(0, -22.3 * k); label(k, 'CLOSED', 6.4); cx.restore(); } }
  ];

  // THE DANCES. Hands are measured from the shoulders, feet from the ground under the middle.
  const P_ = (hx, hy, ln, ht, lh, rh, lf, rf, o) => Object.assign({ hx, hy, ln, ht, lhx: lh[0], lhy: lh[1], rhx: rh[0], rhy: rh[1], lfx: lf[0], lfy: lf[1], rfx: rf[0], rfy: rf[1], pr: 0, le: 1, re: -1, lk: 1, rk: -1, al: 0 }, o || {});
  const IDLE = P_(0, 0, 0, 0, [-13, 19], [13, 17], [-8, 0], [8, 0]);
  // a dance is a few poses; every tap plays the next one. Drawn leaning left: pads on the right play it mirrored, the
  // middle one swaps sides. t = mood (0 calm, 1 into it, 2 show-off); f = faces. fx on a pose: spin (turns on the spot),
  // toss (the prop goes up), cart (a cartwheel)
  const MOVES = [
    { n: 'Foot Tap', t: 0, f: ['smile'], p: [P_(-3, 1.5, -0.05, -0.14, [-17, 12], [12, 16], [-10, 0], [8, 0]), P_(-4, 2, -0.08, -0.2, [-9, 20], [15, 9], [-9, 0], [12, -4])] },
    { n: 'Finger Snaps', t: 0, tick: 1, f: ['wink', 'smile'], p: [P_(-6, 2, -0.14, 0.2, [-23, -7], [11, 18], [-13, 0], [6, 0]), P_(3, 4, 0.12, -0.16, [-10, 20], [17, 9], [-7, 0], [11, 0])] },
    { n: 'Shoulder Bop', t: 0, f: ['happy', 'happy'], p: [P_(-5, 6, -0.26, 0.34, [-15, 13], [8, 20], [-12, 0], [10, 0], { le: 1 }), P_(1, 2, 0.22, -0.3, [-8, 20], [16, 11], [-12, 0], [10, 0], { re: -1 })] },
    { n: 'Folder Fan', t: 0, f: ['happy', 'smile'], p: [P_(-3, 2, -0.12, -0.14, [-9, 14], [13, -4], [-13, 0], [5, 0], { pr: -1, le: -1, al: 0.5 }), P_(-3, 3, -0.14, -0.1, [-9, 14], [18, -1], [-13, 0], [5, 0], { pr: 0.5, le: -1, al: 0.5 })] },
    { n: 'Two Step', t: 0, p: [P_(-11, 3, -0.16, -0.06, [-23, 4], [-2, 17], [-21, 0], [2, -3], { re: 1 }), P_(-7, 1, 0.12, 0.1, [3, 17], [21, 6], [-13, 0], [-3, 0], { le: -1 })] },

    { n: 'Side Step', t: 1, f: ['grin', 'wink'], p: [P_(-8, 4, -0.2, -0.2, [-23, -15], [13, 13], [-18, 0], [8, 0]), P_(-7, 6, 0.14, -0.15, [-26, 2], [17, -13], [-17, 0], [11, -5], { pr: 0.3 })] },
    { n: 'Raise the Roof', t: 1, f: ['grin', 'happy'], p: [P_(-4, 7, -0.06, 0, [-17, -10], [17, -10], [-13, 0], [12, 0], { le: 1, re: -1 }), P_(-4, -3, -0.06, 0.12, [-15, -23], [15, -23], [-10, 0], [9, -3], { le: 1, re: -1 })] },
    { n: 'Running Man', t: 1, f: ['grin'], p: [P_(-2, 2, 0.16, -0.1, [-14, -6], [13, 17], [-11, -19], [10, 0], { lk: 1, le: 1, re: 1 }), P_(-2, 6, 0.12, 0.1, [-13, 17], [13, -8], [-14, 0], [15, 0], { le: -1, re: -1 }), P_(2, 2, -0.16, 0.1, [-13, 17], [14, -6], [-10, 0], [11, -19], { re: -1, le: -1 })] },
    { n: 'Disco Point', t: 1, f: ['grin', 'wink'], p: [P_(-6, 3, 0.3, -0.34, [-19, -22], [10, 10], [-18, 0], [11, 0], { re: -1, al: 0.8 }), P_(-1, 8, -0.2, 0.2, [15, 22], [11, 8], [-15, 0], [11, 0], { le: -1, re: -1 })] },
    { n: 'Chicken Wings', t: 1, f: ['ooh', 'grin'], p: [P_(-3, 11, 0, -0.26, [-7, 6], [7, 6], [-16, 0], [16, 0], { le: 1, re: -1, al: 1, pr: -0.5 }), P_(-3, 4, 0, 0.26, [-7, 13], [7, 13], [-10, 0], [10, 0], { le: 1, re: -1, al: 1, pr: 0.3 })] },
    { n: 'Lawnmower', t: 1, f: ['ooh', 'grin'], p: [P_(-4, 8, -0.5, 0.2, [-12, 25], [12, 14], [-18, 0], [11, 0], { re: 1 }), P_(2, 4, 0.22, -0.2, [13, 3], [14, 14], [-14, 0], [14, 0], { le: -1, re: 1 })] },
    { n: 'Sprinkler', t: 1, f: ['happy'], p: [P_(-5, 4, -0.1, -0.2, [-27, 1], [9, -15], [-13, 0], [12, 0], { re: -1, pr: -0.6 }), P_(-2, 6, 0.02, 0, [-21, 11], [9, -15], [-12, 0], [12, 0], { re: -1, pr: -0.6 }), P_(1, 4, 0.12, 0.2, [-6, 18], [9, -15], [-11, 0], [13, 0], { le: 1, re: -1, pr: -0.6 })] },
    { n: 'Surf', t: 1, f: ['ooh', 'grin'], p: [P_(-3, 12, -0.18, 0.06, [-26, -5], [24, 5], [-20, 0], [18, 0], { lk: 1, rk: -1 }), P_(2, 9, 0.22, -0.1, [-24, 8], [25, -9], [-20, 0], [18, 0])] },
    { n: 'Walk Like an Egyptian', t: 1, f: ['ooh', 'ooh'], p: [P_(-6, 3, 0, 0, [-14, -14], [14, 14], [-16, 0], [4, -3], { le: -1, re: -1, al: 1, pr: 0 }), P_(0, 3, 0, 0, [-14, 14], [14, -14], [-6, -3], [14, 0], { le: 1, re: 1, al: 1, pr: 0 })] },

    { n: 'Big Finish', t: 2, p: [P_(-11, 9, 0.34, 0.1, [-22, 17], [20, -19], [-26, 0], [13, 0], { pr: 0.3 }), P_(-5, -6, -0.3, -0.3, [-24, -12], [22, 12], [-7, 0], [22, -17], { pr: 1 }), P_(-10, 13, -0.12, -0.2, [-27, -4], [8, 5], [-15, 0], [20, 0], { re: 1 })] },
    { n: 'Star Jump', t: 2, p: [P_(0, -16, 0, 0, [-21, -18], [21, -18], [-19, -19], [19, -19], { pr: 0.3 }), P_(0, 14, 0, 0.1, [-12, 15], [12, 15], [-15, 0], [15, 0], { pr: 0.6 })] },
    { n: 'High Kick', t: 2, p: [P_(3, -1, 0.26, 0.1, [-25, 3], [23, -8], [-27, -37], [8, 0], { lk: 1, air: 1 }), P_(0, 8, -0.08, 0, [-11, 13], [13, 12], [-9, 0], [10, 0], { le: 1, re: -1 }), P_(-3, -1, -0.26, -0.1, [-23, -8], [25, 3], [-8, 0], [27, -37], { air: 1 })] },
    { n: 'The Robot', t: 2, stiff: 1, f: ['flat'], p: [P_(-3, 0, 0, -0.3, [-14, -14], [14, 14], [-8, 0], [8, 0], { le: -1, re: -1, al: 1, pr: 0 }), P_(3, 0, 0, 0.3, [-14, 14], [14, -14], [-8, 0], [8, 0], { le: 1, re: 1, al: 1, pr: 0 }), P_(0, 4, 0, 0, [-14, -14], [14, -14], [-10, 0], [10, 0], { le: -1, re: 1, al: 1, pr: 0 }), P_(0, 4, 0, 0, [-14, 14], [14, 14], [-10, 0], [10, 0], { le: 1, re: -1, al: 1, pr: 0 })] },
    { n: 'Folder Guitar', t: 2, f: ['tongue', 'grin'], p: [P_(-4, 9, 0.3, 0.24, [-24, -7], [7, 17], [-20, 0], [14, 0], { le: 1, re: -1, gt: 1 }), P_(-2, 3, 0.1, -0.3, [-21, 1], [9, 25], [-17, 0], [15, -8], { le: 1, re: -1, gt: 1 })] },
    { n: 'The Spin', t: 2, f: ['grin'], p: [P_(0, -3, 0, 0, [-9, -2], [9, -2], [-4, 0], [5, -8], { le: 1, re: -1, fx: 'spin' }), P_(-4, 8, -0.14, -0.1, [-25, -11], [20, 15], [-18, 0], [13, 0])] },
    { n: 'Folder Toss', t: 2, f: ['ooh', 'grin'], p: [P_(-3, -2, -0.04, -0.2, [-19, 8], [8, -25], [-11, 0], [11, -2], { fx: 'toss' }), P_(-5, 9, 0.1, -0.16, [-20, -15], [14, 2], [-16, 0], [12, 0], { re: -1 })] },
    { n: 'Cartwheel', t: 2, f: ['ooh', 'grin'], p: [P_(0, 0, 0, 0, [-20, -19], [20, -19], [-17, 0], [17, 0], { fx: 'cart' }), P_(-3, 5, -0.1, 0, [-21, -18], [21, -18], [-12, 0], [12, 0], { pr: 0.3 })] },
    { n: 'Drop Low', t: 2, f: ['ooh', 'tongue'], p: [P_(-3, 19, 0.06, -0.1, [-26, -2], [25, -6], [-33, 0], [9, 0], { pr: 1 }), P_(0, -4, 0, 0.14, [-9, -25], [16, 13], [-8, 0], [9, 0], { re: 1 })] }
  ];
  // the same pose facing the other way
  const mir = (q) => Object.assign({}, q, { hx: -q.hx, ln: -q.ln, ht: -q.ht, lhx: -q.rhx, lhy: q.rhy, rhx: -q.lhx, rhy: q.lhy, lfx: -q.rfx, lfy: q.rfy, rfx: -q.lfx, rfy: q.lfy, le: -q.re, re: -q.le, lk: -q.rk, rk: -q.lk });
  const OWN = { bigwave: 'Surf', kevin: 'The Robot' }; // a song's own dance comes first of its mood
  const FLINCH = [P_(-3, 9, 0.2, 0.22, [-5, -12], [7, -10], [-7, 0], [8, 0], { le: -1, re: 1, lk: -1, rk: 1, pr: -0.8 }), P_(3, 10, -0.2, -0.22, [-8, -9], [5, -13], [-8, 0], [7, 0], { le: -1, re: 1, lk: -1, rk: 1, pr: 0.8 })];
  const HOLD = P_(0, 4, 0, 0, [-19, -20], [19, -20], [-16, 0], [16, 0], { pr: 0.2 });
  const GROOVE = [P_(-2, 2.5, -0.05, -0.1, [-13, 16], [12, 18], [-9, 0], [8, 0]), P_(2, 2.5, 0.05, 0.1, [-12, 18], [13, 16], [-8, 0], [9, 0])];
  const CHEER = MOVES.find((m) => m.n === 'Raise the Roof').p;
  // walking off to the left, head down, the prop hanging
  const WALK = [P_(0, 0, -0.2, -0.5, [-9, 20], [7, 22], [-15, 0], [11, -2], { lk: 1, rk: 1, pr: 1.5 }), P_(0, -1.5, -0.2, -0.5, [2, 22], [-4, 23], [3, -4], [-1, 0], { lk: 1, rk: 1, pr: 1.5 }), P_(0, 0, -0.2, -0.5, [7, 22], [-9, 20], [11, -2], [-15, 0], { lk: 1, rk: 1, pr: 1.5 }), P_(0, -1.5, -0.2, -0.5, [-4, 23], [2, 22], [-1, 0], [3, -4], { lk: 1, rk: 1, pr: 1.5 })];
  const JOINTS = Object.keys(IDLE), BENDS = ['le', 're', 'lk', 'rk'];
  const REST = 1.1; // seconds without a hit before the dance settles into a groove

  let L = null; // the LT on stage
  function reset(who, song) {
    L = { who, song: song || '', t: 0, p: Object.assign({}, IDLE), v: {}, to: IDLE, last: -9, hurt: 0, flinch: 0, tier: 0, face: null, tick: false, dir: 1, sq: 0, sv: 0, shade: who.id === 'pilot' ? 1 : 0, gt: 0,
      spin: 1, toss: 1, cart: 1, ring: 9, papers: [], move: null, step: 0, beat: 0, bag: [[], [], []], own: false, ended: '', endT: 0 };
    for (const q of JOINTS) L.v[q] = 0;
  }
  // every dance of a mood once, in a random order, before any comes round again
  function nextMove(tier, beat) {
    const bag = L.bag[tier];
    if (!bag.length) { const all = MOVES.filter((m) => m.t === tier && m !== L.move); while (all.length) bag.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]); }
    if (!L.own) { const i = bag.findIndex((m) => m.n === OWN[L.song]); if (i >= 0) { bag.push(bag.splice(i, 1)[0]); L.own = true; } }
    L.move = bag.pop(); L.step = 0; L.beat = beat; return L.move;
  }
  // a crate hit. side: -1, 0 or 1, where its pad is; beat: beats so far in the song
  function hit(side, streak, beat) {
    if (!L || L.ended || L.hurt > 0.35) return; // still rattled
    if (L.t - L.last < 0.06) return; // the second of two at once
    L.hurt = 0; L.tier = streak >= 22 ? 2 : streak >= 9 ? 1 : 0;
    let m = L.move; if (!m || m.t !== L.tier || (beat - L.beat >= 8 && L.step % m.p.length === 0)) m = nextMove(L.tier, beat);
    const i = L.step++, q = m.p[i % m.p.length], flip = side > 0 || (side === 0 && Math.floor(i / m.p.length) % 2 === 1), off = side * 3;
    L.to = Object.assign({}, flip ? mir(q) : q); L.to.hx += off; L.to.lfx += off; L.to.rfx += off; L.dir = flip ? -1 : 1;
    if (q.fx) L[q.fx] = 0;
    L.face = m.f ? m.f[(i % m.p.length) % m.f.length] : null; L.tick = !!m.tick; L.last = L.t; L.sv += 3 + L.tier * 1.3; L.ring = 0;
  }
  function miss() {
    if (!L || L.ended) return;
    L.to = FLINCH[L.flinch++ % 2]; L.last = L.t; L.sv -= 5;
    if (L.hurt < 0.6) for (let i = 0; i < 3; i++) L.papers.push({ x: 18 + rand(-5, 5), y: -48, vx: rand(-34, 42), vy: rand(-70, -35), a: rand(0, 6), w: rand(-7, 7), t: 0 });
    L.hurt = 1.05;
  }
  function end(how) { if (L) { L.ended = how; L.endT = 0; if (how === 'off') L.hurt = Math.min(L.hurt, 0.2); } } // 'won' or 'off' (walks off)
  // held: a hold crate is being held down; beat: which beat of the song it is (odd or even, for the groove)
  function step(dt, held, beat) {
    if (!L) return;
    L.t += dt; L.hurt = Math.max(0, L.hurt - dt); L.ring += dt; if (L.ended) L.endT += dt;
    if (held && L.hurt <= 0) { L.to = HOLD; L.last = L.t; }
    const resting = L.t - L.last > REST, walking = L.ended === 'off' && L.endT > 0.35;
    const to = walking ? WALK[Math.floor((L.endT - 0.35) / 0.17) % 4] : L.ended === 'won' ? CHEER[Math.floor(L.endT / 0.26) % 2] : resting ? GROOVE[(beat || 0) % 2] : L.to;
    const stiff = L.move && L.move.stiff && L.hurt <= 0 && !resting && !L.ended;
    L.spin = Math.min(1, L.spin + dt / 0.34); L.cart = Math.min(1, L.cart + dt / 0.46); L.toss = Math.min(1, L.toss + dt / 0.62); L.gt += ((to.gt ? 1 : 0) - L.gt) * Math.min(1, dt * 18);
    // pose to pose: a stiff spring, so it snaps in about 5 frames, runs past the pose a little and settles
    const K = L.hurt > 0 ? 420 : stiff ? 2600 : 760, D = L.hurt > 0 ? 24 : stiff ? 100 : 31, h = dt / 4;
    for (let s = 0; s < 4; s++) {
      for (const q of JOINTS) {
        if (BENDS.includes(q)) { L.p[q] += (to[q] - L.p[q]) * Math.min(1, h * 40); continue; }
        L.v[q] += ((to[q] - L.p[q]) * K - L.v[q] * D) * h; L.p[q] += L.v[q] * h;
      }
      L.sv += (-L.sq * 520 - L.sv * 20) * h; L.sq += L.sv * h;
    }
    const cool = !walking && L.hurt <= 0 && (L.who.id === 'pilot' || L.ended === 'won' || (L.tier === 2 && !resting)); // a pilot's aviators never come off for long
    L.shade += ((cool ? 1 : 0) - L.shade) * Math.min(1, dt * (L.hurt > 0 ? 16 : 9));
    for (const q of L.papers) { q.t += dt; q.vy = Math.min(q.vy + 150 * dt, 46); q.vx *= 1 - 1.5 * dt; q.x += (q.vx + Math.sin(q.t * 7 + q.a) * 22) * dt; q.y = Math.min(-1, q.y + q.vy * dt); if (q.y < -1) q.a += q.w * dt; }
    if (L.papers.length) L.papers = L.papers.filter((q) => q.t < 2.4);
  }

  function bone2(ax, ay, bx, by, l, side) { // the middle joint of two equal bones from a to b
    let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 0.01; const m = l * 1.995; if (d > m) { bx = ax + (dx / d) * m; by = ay + (dy / d) * m; dx = bx - ax; dy = by - ay; d = m; }
    const h = Math.sqrt(Math.max(0, l * l - (d * d) / 4)) * side; return [ax + dx / 2 - (dy / d) * h, ay + dy / 2 + (dx / d) * h, bx, by];
  }
  const limb = (k, p) => { cx.beginPath(); cx.moveTo(p[0] * k, p[1] * k); cx.lineTo(p[2] * k, p[3] * k); cx.lineTo(p[4] * k, p[5] * k); cx.stroke(); };
  // draw the LT with its feet at (x, y), k pixels a unit. bp: the beat's pulse (1 to 0); wear(k): draws a bought hat, in
  // the head's own coordinates
  function draw(ctx, x, y, k, bp, wear) {
    if (!L) return; cx = ctx;
    const p = L.p, hurt = L.hurt > 0, off = L.ended === 'off' ? -Math.max(0, L.endT - 0.35) * 68 : 0;
    cx.save(); cx.translate(x + off * k, y); cx.lineJoin = 'round'; cx.lineCap = 'round'; cx.strokeStyle = INK;
    const air = Math.max(0, -Math.max(p.lfy, p.rfy)); // the shadow, smaller in a jump
    cx.fillStyle = `rgba(35,38,77,${0.15 - air * 0.003})`; cx.beginPath(); cx.ellipse(p.hx * 0.5 * k, 2 * k, (24 - air * 0.4) * k, 3.6 * k, 0, 0, TAU); cx.fill();
    cx.scale(1 - L.sq * 0.09, 1 + L.sq * 0.09); // squash and stretch about the feet
    const ez = (u) => u * u * (3 - 2 * u), turn = ez(L.spin) * TAU, back = Math.cos(turn) < 0;
    if (L.cart < 1) { const u = ez(L.cart); cx.translate(0, -(40 + Math.sin(u * Math.PI) * 9) * k); cx.rotate(u * TAU * L.dir); cx.translate(0, 40 * k); }
    if (L.spin < 1) cx.scale(Math.max(0.12, Math.abs(Math.cos(turn))) * (back ? -1 : 1), 1);
    const shake = L.hurt > 0.6 ? Math.sin(L.hurt * 70) * 1.1 : 0, T = 29, W1 = Math.max(2, 2.1 * k);
    const hip = [p.hx + shake, -32 + p.hy + bp * 0.8], up = (d) => [hip[0] + Math.sin(p.ln) * d, hip[1] - Math.cos(p.ln) * d];
    const sh = up(T), neck = up(T + 6), ha = p.ln * 0.6 + p.ht, hd = [neck[0] + Math.sin(ha) * 10, neck[1] - Math.cos(ha) * 10];
    // legs, with boots
    for (const [fx, fy, side, dir] of [[p.lfx, p.lfy, p.lk, -1], [p.rfx, p.rfy, p.rk, off ? -1 : 1]]) {
      const dl = Math.hypot(fx - hip[0], fy - 2 - hip[1]), [jx, jy, ex, ey] = bone2(hip[0], hip[1], fx, fy - 2, Math.min(18, dl / 2 + clamp((34 - dl) * 0.22, 0.12, 5)), side);
      cx.lineWidth = W1; limb(k, [hip[0], hip[1], jx, jy, ex, ey]);
      cx.save(); cx.translate(ex * k, ey * k); cx.rotate(fy < -1 ? Math.atan2(ey - jy, ex - jx) - Math.PI / 2 : 0);
      cx.fillStyle = INK; cx.beginPath(); cx.moveTo(-2.6 * dir * k, 2.2 * k); cx.lineTo(-2.4 * dir * k, -2.4 * k); cx.lineTo(1.8 * dir * k, -2.4 * k); cx.quadraticCurveTo(6.6 * dir * k, -0.6 * k, 6.4 * dir * k, 2.2 * k); cx.closePath(); cx.fill(); cx.restore();
    }
    // the back, bowed a little by the lean
    cx.lineWidth = W1; cx.beginPath(); cx.moveTo(hip[0] * k, hip[1] * k); cx.quadraticCurveTo((hip[0] + Math.sin(p.ln) * T * 0.3) * k, (hip[1] - T * 0.6) * k, neck[0] * k, neck[1] * k); cx.stroke();
    // arms (al 1 = full length, so square elbows)
    const arm = (hx, hy, side) => { const d = Math.hypot(hx, hy), l = Math.min(14, d / 2 + clamp((29 - d) * 0.17, 0.1, 5)); return bone2(sh[0], sh[1], sh[0] + hx, sh[1] + hy, l + (14 - l) * clamp(p.al, 0, 1), side); };
    const A = arm(p.lhx, p.lhy, p.le), R = arm(p.rhx, p.rhy, p.re);
    // the prop, under the right hand; at the hip and strummed for the guitar; up in the air for the toss
    const g = L.gt, high = L.toss < 1 ? Math.sin(L.toss * Math.PI) * 46 : 0, long = L.who.long;
    cx.save(); cx.translate((R[2] + (hip[0] + (long ? 14 : 5) - R[2]) * g) * k, (R[3] + (hip[1] + (long ? 2 : -2) - R[3]) * g - high) * k);
    cx.rotate((long ? p.pr * 0.6 + 0.42 + p.ln : p.pr + p.ln) * (1 - g) + g * (long ? -1.3 : 0.5) + (L.toss < 1 ? L.toss * TAU * 2 * L.dir : 0));
    if (g > 0.5 && !long) { cx.lineWidth = 2.4 * k; cx.beginPath(); cx.moveTo(-2 * k, -6 * k); cx.lineTo(-30 * k, -10 * k); cx.stroke(); }
    cx.lineWidth = 1.25 * k; L.who.prop(k); cx.restore();
    cx.lineWidth = W1; limb(k, [sh[0], sh[1], A[0], A[1], A[2], A[3]]); limb(k, [sh[0], sh[1], R[0], R[1], R[2], R[3]]);
    cx.fillStyle = '#fff'; cx.lineWidth = 1.35 * k; for (const q of [A, R]) { cx.beginPath(); cx.arc(q[2] * k, q[3] * k, 2.5 * k, 0, TAU); cx.fill(); cx.stroke(); }
    // a gold bar on the chest: a second lieutenant
    cx.save(); cx.translate(sh[0] * k, sh[1] * k); cx.rotate(p.ln); cx.lineWidth = 0.9 * k; cx.fillStyle = GOLD; box(k, -7, 2, 5.4, 2.4); cx.restore();
    // the head, the face, the hats
    cx.save(); cx.translate(hd[0] * k, hd[1] * k); cx.rotate(ha); cx.fillStyle = '#fff'; cx.lineWidth = W1; cx.beginPath(); cx.arc(0, 0, 10 * k, 0, TAU); cx.fill(); cx.stroke();
    if (off) cx.translate(-3 * k, 0.5 * k); // looking where it's going
    if (hurt || !back) face(k, hurt);
    if (off) cx.translate(3 * k, -0.5 * k);
    if (L.shade > 0.03 && !back) glasses(k);
    cx.lineWidth = 1.3 * k; if (L.who.head) L.who.head(k);
    if (wear) wear(k);
    cx.restore();
    if (hurt) { // sweat
      cx.fillStyle = '#9FC3E6'; cx.lineWidth = 0.9 * k; const u = 1.05 - L.hurt; cx.globalAlpha = clamp(L.hurt * 2.5, 0, 1);
      for (const [a, s] of [[-2.5, 1], [-0.7, 1.15], [-1.9, 1.25]]) { const r = (13 + u * 13) * s, dx = hd[0] + Math.cos(a) * r, dy = hd[1] + Math.sin(a) * r + u * u * 12; cx.beginPath(); cx.moveTo(dx * k, (dy - 3) * k); cx.quadraticCurveTo((dx + 2.6) * k, (dy + 1) * k, dx * k, (dy + 1.8) * k); cx.quadraticCurveTo((dx - 2.6) * k, (dy + 1) * k, dx * k, (dy - 3) * k); cx.fill(); cx.stroke(); }
      cx.globalAlpha = 1;
    }
    if (L.ring < 0.16 && (L.tier > 0 || L.tick) && !hurt && !L.ended) { // ink ticks off a raised hand on a hit
      cx.lineWidth = 1.5 * k; cx.strokeStyle = L.tier === 2 ? '#E0A21E' : INK; const r0 = 6 + L.ring * 40, r1 = r0 + 4.5 * (1 - L.ring / 0.16) + 0.5; cx.beginPath();
      for (const q of [A, R]) if (q[3] < sh[1] - 4) for (const a of [-2.2, -1.57, -0.94]) { cx.moveTo((q[2] + Math.cos(a) * r0) * k, (q[3] + Math.sin(a) * r0) * k); cx.lineTo((q[2] + Math.cos(a) * r1) * k, (q[3] + Math.sin(a) * r1) * k); }
      cx.stroke();
    }
    cx.restore();
    for (const q of L.papers) { // paperwork on its way to the floor
      cx.save(); cx.translate(x + q.x * k, y + q.y * k); cx.globalAlpha = clamp((2.4 - q.t) * 2, 0, 1); cx.strokeStyle = INK; cx.fillStyle = '#fff'; cx.lineWidth = k;
      const fly = q.y < -1; cx.rotate(fly ? q.a : 0.2); cx.scale(1, fly ? 0.45 + 0.55 * Math.abs(Math.cos(q.t * 6 + q.a)) : 0.35); box(k, -4, -5, 8, 10);
      cx.lineWidth = 0.6 * k; cx.beginPath(); for (const l of [-2.4, 0, 2.4]) { cx.moveTo(-2.4 * k, l * k); cx.lineTo(2.4 * k, l * k); } cx.stroke(); cx.restore();
    }
  }
  function face(k, hurt) {
    cx.lineWidth = 1.5 * k; cx.fillStyle = INK; cx.strokeStyle = INK;
    if (hurt) { // eyes screwed shut, a wobbly mouth
      cx.beginPath(); for (const e of [-1, 1]) { cx.moveTo(e * 5.8 * k, -3.6 * k); cx.lineTo(e * 3.4 * k, -1.9 * k); cx.lineTo(e * 5.8 * k, -0.2 * k); }
      cx.moveTo(-4 * k, 5 * k); for (let i = 1; i <= 4; i++) cx.lineTo((-4 + i * 2) * k, (5 + (i % 2 ? -1.6 : 0)) * k); cx.stroke(); return;
    }
    const f = L.ended === 'off' ? 'sad' : L.ended === 'won' ? 'grin' : L.face && L.t - L.last < REST ? L.face : L.tier ? 'grin' : 'smile', w = L.tier === 2 ? 5 : 4;
    if (L.shade < 0.9) for (const e of [-1, 1]) {
      cx.beginPath();
      if (f === 'happy' || (f === 'wink' && e > 0)) { cx.arc(e * 3.7 * k, -k, 2.1 * k, Math.PI * 1.12, Math.PI * 1.88); cx.stroke(); }
      else { cx.ellipse(e * 3.6 * k, -2 * k, 1.25 * k, (f === 'ooh' ? 2 : 1.5) * k, 0, 0, TAU); cx.fill(); }
    }
    cx.beginPath();
    if (f === 'sad') { cx.arc(0, 8.4 * k, 4 * k, Math.PI * 1.22, Math.PI * 1.78); cx.stroke(); }
    else if (f === 'flat') { cx.lineWidth = k; cx.rect(-3.6 * k, 3 * k, 7.2 * k, 2.6 * k); cx.moveTo(-1.2 * k, 3 * k); cx.lineTo(-1.2 * k, 5.6 * k); cx.moveTo(1.2 * k, 3 * k); cx.lineTo(1.2 * k, 5.6 * k); cx.stroke(); } // gritted teeth
    else if (f === 'ooh') { cx.ellipse(0, 4.6 * k, 2 * k, 2.5 * k, 0, 0, TAU); cx.fill(); }
    else if (f === 'smile' || (L.tier === 0 && !L.ended)) { cx.arc(0, k, 4 * k, Math.PI * 0.2, Math.PI * 0.8); cx.stroke(); }
    else {
      cx.moveTo(-w * k, 2.2 * k); cx.quadraticCurveTo(0, 3.2 * k, w * k, 2.2 * k); cx.quadraticCurveTo(0, (w === 5 ? 11.4 : 9) * k, -w * k, 2.2 * k); cx.closePath(); cx.fill(); cx.stroke();
      if (f === 'tongue') { cx.fillStyle = RED; cx.lineWidth = 0.9 * k; cx.beginPath(); cx.moveTo(-0.4 * k, 5 * k); cx.lineTo(-0.2 * k, 8 * k); cx.quadraticCurveTo(1.9 * k, 10.6 * k, 3.4 * k, 7.6 * k); cx.lineTo(3 * k, 4.6 * k); cx.closePath(); cx.fill(); cx.stroke(); }
    }
  }
  function glasses(k) { // sunglasses slide down for the show-off dances
    const y = -2 - (1 - L.shade) * 26; cx.globalAlpha = clamp(L.shade * 2, 0, 1); cx.fillStyle = INK; cx.strokeStyle = INK; cx.lineWidth = 1.3 * k;
    cx.beginPath(); cx.moveTo(-9.4 * k, (y - 1.6) * k); cx.lineTo(9.4 * k, (y - 1.6) * k); cx.stroke();
    for (const e of [-1, 1]) { path(k, [[e * 0.9, y - 2], [e * 8, y - 2], [e * 7, y + 2.4], [e * 2.4, y + 2.4]]); cx.fill(); cx.stroke(); }
    cx.strokeStyle = '#fff'; cx.lineWidth = 0.8 * k; cx.beginPath(); for (const e of [-5.6, 3]) { cx.moveTo(e * k, (y + 1.2) * k); cx.lineTo((e + 1.8) * k, (y - 0.9) * k); } cx.stroke(); cx.strokeStyle = INK; cx.globalAlpha = 1;
  }

  window.ForestLT = { ROSTER, MOVES, reset, hit, miss, end, step, draw, get state() { return L; } };
})();
