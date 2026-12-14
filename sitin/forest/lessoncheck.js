// THE LESSON CHECK (2026-12-10; the user picked "a quick check after each song", "make sure the check is random
// questions though and not always the exact same"). After a lesson song (won or lost), three quick questions on
// that lesson, from the words the songs sing. Each check picks 3 from the lesson's bank at random, skipping the ones
// asked in the last two checks (forest_asked_<lesson>), and shuffles the answers, so it is rarely the same twice.
// Each question: q, a (the right answer), w (wrong answers; two are picked at random). Lessons by their group id.
(function () {
  'use strict';
  const BANK = {
    herrclausewitz: [ // What is War?
      { q: 'Clausewitz: war is a duel on an ___ scale.', a: 'Extensive', w: ['Intimate', 'Unlimited', 'Economic'] },
      { q: 'War is an act of violence to…', a: 'Compel our opponent to do our will', w: ['Destroy every enemy soldier', 'Win as many battles as possible', 'Defend our borders'] },
      { q: 'Which part of war NEVER changes?', a: 'Its nature', w: ['Its character', 'Its weapons', 'Its tactics'] },
      { q: 'Muskets to drones: what changed?', a: 'The character of war', w: ['The nature of war', 'The purpose of war', 'Nothing at all'] },
      { q: 'Fog of war means…', a: 'Uncertainty about battlefield conditions', w: ['Random events and fortune', 'Simple plans are hard', 'Bad weather on the objective'] },
      { q: 'Friction means…', a: 'Even simple plans are hard', w: ['Uncertainty about battlefield conditions', 'Random events and fortune', 'Arguments between services'] },
      { q: 'Chance means…', a: 'Random events and fortune', w: ['Even simple plans are hard', 'Uncertainty about battlefield conditions', 'A 50/50 plan'] },
      { q: 'Success in war is measured by…', a: 'Political objectives achieved', w: ['Battles won', 'Enemy losses', 'Ground taken'] },
      { q: 'Who defines the ends, ways and means of war?', a: 'Policy leaders', w: ['Armed forces', 'The enemy', 'Clausewitz'] },
      { q: 'War is an instrument of…', a: 'Policy', w: ['Economics', 'Chance', 'Friction'] },
      { q: '"A violent struggle for legitimacy and influence" is…', a: 'Irregular warfare', w: ['Traditional warfare', 'Hybrid warfare', 'Information warfare'] },
      { q: 'Force on force, clearly defined: which kind of war?', a: 'Traditional', w: ['Irregular', 'Hybrid', 'Cold'] },
      { q: 'A mix of traditional and irregular war is…', a: 'Hybrid', w: ['Total', 'Limited', 'Asymmetric'] },
      { q: 'Which is NOT one of fog, friction and chance?', a: 'Firepower', w: ['Fog', 'Friction', 'Chance'] }
    ],
    fivecore: [ // What the DAF Brings to the Fight
      { q: 'Attack without being attacked: which core function?', a: 'Air Superiority', w: ['Global Precision Attack', 'Rapid Global Mobility', 'Global ISR'] },
      { q: 'Any target, any time: which core function?', a: 'Global Precision Attack', w: ['Air Superiority', 'Command and Control', 'Global ISR'] },
      { q: 'Move people and things anywhere: which core function?', a: 'Rapid Global Mobility', w: ['Global Precision Attack', 'Air Superiority', 'Space Access'] },
      { q: 'Watch anything, anytime, anywhere: which core function?', a: 'Global ISR', w: ['Air Superiority', 'Command and Control', 'Rapid Global Mobility'] },
      { q: 'Which core function integrates all the others?', a: 'Command and Control', w: ['Global ISR', 'Air Superiority', 'Global Precision Attack'] },
      { q: 'How many Air Force core functions are there?', a: 'Five', w: ['Three', 'Seven', 'Four'] },
      { q: 'Airpower can bypass the fielded forces and strike…', a: 'Centers of gravity', w: ['Only fielded forces', 'Supply lines only', 'Naval targets'] },
      { q: 'Vigilance means…', a: 'Gaining awareness', w: ['Projecting anywhere', 'Holding any target at risk', 'Moving people'] },
      { q: 'Reach means…', a: 'Projecting anywhere', w: ['Gaining awareness', 'Holding any target at risk', 'Air superiority'] },
      { q: 'Power means…', a: 'Holding any target at risk', w: ['Projecting anywhere', 'Gaining awareness', 'Controlling space'] },
      { q: 'Contest and control the space domain: which Space Force function?', a: 'Space Control', w: ['Space Access', 'Global Mission Operations', 'Enterprise Functions'] },
      { q: 'Spacelift and setting the space theater: which Space Force function?', a: 'Space Access', w: ['Space Control', 'Enterprise Functions', 'Global Mission Operations'] },
      { q: 'Doctrine is…', a: 'Codified best practice, not directive', w: ['Policy you must follow', 'A list of weapons', 'The commander\'s orders'] },
      { q: 'Doctrine is built from theory, experience and…', a: 'Technology', w: ['Policy', 'Opinion', 'Budget'] },
      { q: 'Airmen think in terms of…', a: 'Effects, not platforms', w: ['Platforms, not effects', 'Aircraft counts', 'Bases, not missions'] }
    ],
    sevensteps: [ // Military Planning Fundamentals
      { q: 'How many steps are in the Joint Planning Process?', a: 'Seven', w: ['Five', 'Four', 'Nine'] },
      { q: 'Step one of the Joint Planning Process is…', a: 'Planning Initiation', w: ['Mission Analysis', 'COA Development', 'COA Approval'] },
      { q: 'Where do you write the mission statement?', a: 'Mission Analysis', w: ['Planning Initiation', 'COA Comparison', 'Plan or Order Development'] },
      { q: 'Wargaming is step…', a: 'Four', w: ['Two', 'Six', 'Seven'] },
      { q: 'Step six of the Joint Planning Process is…', a: 'COA Approval', w: ['COA Comparison', 'COA Analysis and Wargaming', 'Mission Analysis'] },
      { q: 'The last step produces…', a: 'An executable plan or order', w: ['A mission statement', 'A wargame', 'A problem statement'] },
      { q: 'Which is NOT a COA attribute?', a: 'Affordable', w: ['Adequate', 'Feasible', 'Distinguishable'] },
      { q: 'A good COA is adequate, feasible, acceptable, distinguishable and…', a: 'Complete', w: ['Cheap', 'Fast', 'Secret'] },
      { q: 'Pairwise comparison happens in which step?', a: 'COA Comparison', w: ['COA Development', 'Mission Analysis', 'COA Approval'] },
      { q: 'Red teaming is a way to…', a: 'Wargame a COA', w: ['Write the mission statement', 'Approve a COA', 'Start planning'] },
      { q: 'In a five-paragraph order, paragraph 1 is…', a: 'Situation', w: ['Mission', 'Execution', 'Command and Signal'] },
      { q: 'The five paragraphs end with…', a: 'Command and Signal', w: ['Force Sustainment', 'Execution', 'Situation'] },
      { q: 'PACE stands for Primary, Alternate, Contingency and…', a: 'Emergency', w: ['Execution', 'Extra', 'Escalation'] },
      { q: 'Constraints and restraints are found in…', a: 'Mission Analysis', w: ['COA Approval', 'Planning Initiation', 'Plan or Order Development'] },
      { q: 'Why use a formal planning process?', a: 'Efficient resource use and proactive problem solving', w: ['It keeps the commander out of it', 'It skips the wargame', 'It needs no team'] }
    ],
    instruments: [ // National Security Strategy
      { q: 'DIME stands for Diplomatic, Informational, Military and…', a: 'Economic', w: ['Executive', 'Electronic', 'Energy'] },
      { q: 'The lead agency for the Diplomatic instrument is…', a: 'The Department of State', w: ['The Department of Defense', 'The Treasury', 'The NSC'] },
      { q: 'Which instrument has no single lead agency?', a: 'Economic', w: ['Diplomatic', 'Military', 'Informational'] },
      { q: 'Sanctions, embargoes and tariffs belong to which instrument?', a: 'Economic', w: ['Diplomatic', 'Informational', 'Military'] },
      { q: 'Strategic messaging and countering disinformation is…', a: 'Informational', w: ['Diplomatic', 'Military', 'Economic'] },
      { q: 'Coalitions, alliances and negotiation are…', a: 'Diplomatic', w: ['Informational', 'Economic', 'Military'] },
      { q: 'The Military instrument is usually…', a: 'The last resort', w: ['The first choice', 'Never used', 'Led by State'] },
      { q: 'Coercion through force or the credible threat of force is…', a: 'Military', w: ['Economic', 'Diplomatic', 'Informational'] },
      { q: 'Who signs the National Security Strategy?', a: 'The President', w: ['The Secretary of Defense', 'The Chairman of the Joint Chiefs', 'Congress'] },
      { q: 'The National Defense Strategy comes from…', a: 'The Secretary of Defense', w: ['The President', 'The Chairman of the Joint Chiefs', 'The Secretary of State'] },
      { q: 'The National Military Strategy comes from…', a: 'The Chairman of the Joint Chiefs', w: ['The Secretary of Defense', 'The President', 'The Air Force Chief of Staff'] },
      { q: 'Which law required a National Security Strategy?', a: 'Goldwater-Nichols, 1986', w: ['The National Security Act, 1947', 'The War Powers Act, 1973', 'The Patriot Act, 2001'] },
      { q: 'The NSS gives the Ends; the NDS gives the…', a: 'Ways', w: ['Means', 'Ends', 'DIME'] },
      { q: 'Freezing assets and banking restrictions are…', a: 'Economic', w: ['Military', 'Informational', 'Diplomatic'] },
      { q: 'Surrogates and proxies fall under which instrument?', a: 'Diplomatic', w: ['Economic', 'Informational', 'Military'] }
    ],
    knowyourwindow: [ // How the DAF Deploys
      { q: 'AFFORGEN stands for…', a: 'Air Force Force Generation', w: ['Air Force Forward Generation', 'Air Force Forces General', 'Allied Force Generation'] },
      { q: 'The four AFFORGEN phases in order:', a: 'Reset, Prepare, Ready, Commit', w: ['Prepare, Ready, Commit, Reset', 'Ready, Set, Deploy, Reset', 'Train, Certify, Deploy, Return'] },
      { q: 'Which phase comes right after Reset?', a: 'Prepare', w: ['Ready', 'Commit', 'Deploy'] },
      { q: 'In which phase are forces made available to deploy?', a: 'Commit', w: ['Ready', 'Prepare', 'Reset'] },
      { q: 'AFFORGEN makes deployments…', a: 'Predictable, not ad hoc', w: ['Ad hoc and surprising', 'Shorter every year', 'Volunteer only'] },
      { q: 'Which is NOT an AFFORGEN principle?', a: 'Flexibility', w: ['Readiness', 'Predictability', 'Sustainability'] },
      { q: 'Units train, certify and deploy…', a: 'As a team', w: ['As individuals', 'Only on volunteers', 'After they deploy'] },
      { q: 'ACE stands for…', a: 'Agile Combat Employment', w: ['Air Combat Element', 'AFFORGEN Cycle Event', 'Allied Combat Engagement'] },
      { q: 'Is ACE the same as AFFORGEN?', a: 'No: AFFORGEN provides forces, ACE is how they operate', w: ['Yes, two names for one thing', 'No: ACE provides the forces', 'Yes, ACE replaced it'] },
      { q: 'ACE is about operating in…', a: 'Contested environments', w: ['Home station only', 'Peacetime exercises', 'Training pipelines'] },
      { q: 'The Space Force\'s version of AFFORGEN is…', a: 'SPAFORGEN', w: ['SPACEGEN', 'GUARDGEN', 'ORBITGEN'] },
      { q: 'Guardians are often employed…', a: 'In place, 24/7', w: ['Only overseas', 'Only in Commit', 'Once a year'] },
      { q: 'Senior leaders see the whole fight through…', a: 'Global Force Management', w: ['The unit deployment manager', 'AFPC', 'The wing exec'] },
      { q: 'Readiness is…', a: 'The ability to fulfill the requirements of the mission', w: ['Being in the Commit phase', 'Having a passport', 'Passing a PT test'] },
      { q: 'Knowing your window lets you…', a: 'Know when you\'re eligible and plan your life', w: ['Skip deployments', 'Pick your base', 'Avoid training'] }
    ],
    teambuilding: [ // Team Building
      { q: 'The four team phases in order:', a: 'Forming, Storming, Norming, Performing', w: ['Storming, Forming, Norming, Performing', 'Forming, Norming, Storming, Performing', 'Norming, Forming, Performing, Storming'] },
      { q: 'Everybody is new and finding their place: which phase?', a: 'Forming', w: ['Storming', 'Norming', 'Performing'] },
      { q: 'Impatience and arguing about team actions: which phase?', a: 'Storming', w: ['Forming', 'Norming', 'Performing'] },
      { q: 'Cohesive, committed, less conflict: which phase?', a: 'Norming', w: ['Storming', 'Performing', 'Forming'] },
      { q: 'Proficient, settled relationships, solving problems: which phase?', a: 'Performing', w: ['Norming', 'Forming', 'Storming'] },
      { q: 'The leader in Forming is the…', a: 'Director', w: ['Coach', 'Collaborator', 'Visionary'] },
      { q: 'The leader in Storming is the…', a: 'Coach', w: ['Director', 'Collaborator', 'Visionary'] },
      { q: 'The leader in Norming is the…', a: 'Collaborator', w: ['Coach', 'Visionary', 'Director'] },
      { q: 'The leader in Performing is the…', a: 'Visionary', w: ['Collaborator', 'Director', 'Coach'] },
      { q: 'The Director…', a: 'Outlines the mission and identifies the roles', w: ['Facilitates conflict resolution', 'Delegates to strengths', 'Plans for the future'] },
      { q: 'The Coach…', a: 'Facilitates conflict resolution and open discussion', w: ['Outlines the mission', 'Shifts focus outward', 'Delegates to strengths'] },
      { q: 'The Collaborator…', a: 'Delegates to maximize strengths', w: ['Outlines the mission', 'Facilitates conflict resolution', 'Cultivates future leaders'] },
      { q: 'The Visionary shifts the team\'s focus…', a: 'From inward to outward', w: ['From outward to inward', 'From the mission to the people', 'From the future to now'] },
      { q: 'Resisting collaboration is a sign of…', a: 'Storming', w: ['Norming', 'Performing', 'Forming'] },
      { q: 'Cultivating leadership talent and fostering new ideas is the job of the…', a: 'Visionary', w: ['Director', 'Coach', 'Collaborator'] }
    ]
  };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const N = 3, BONUS = 1000;
  const has = (lesson) => !!BANK[lesson];
  // pick n questions, avoiding the ones asked in the last two checks when the bank allows
  function pick(lesson, n) {
    const bank = BANK[lesson] || []; let recent = [];
    try { recent = JSON.parse(localStorage.getItem('forest_asked_' + lesson) || '[]'); } catch (e) { /* none */ }
    if (!Array.isArray(recent)) recent = [];
    let pool = bank.map((x, i) => i).filter((i) => !recent.includes(i));
    if (pool.length < n) pool = bank.map((x, i) => i);
    const got = shuffle(pool).slice(0, n);
    try { localStorage.setItem('forest_asked_' + lesson, JSON.stringify(got.concat(recent).slice(0, n * 2))); } catch (e) { /* fine */ }
    return got.map((i) => {
      const x = bank[i];
      // two wrong answers at random (in a "which is NOT" question every wrong answer is a true item)
      const wrong = shuffle(x.w.slice()).slice(0, 2);
      return { q: x.q, a: x.a, opts: shuffle([x.a].concat(wrong)) };
    });
  }
  // run a check in the #check card; done({ right, of }) when it closes
  function run(lesson, done) {
    const qs = pick(lesson, N), el = document.getElementById('check');
    if (!qs.length || !el) { done({ right: 0, of: 0 }); return; }
    let i = 0, right = 0, locked = false;
    const qEl = el.querySelector('.q'), oEl = el.querySelector('.opts'), nEl = el.querySelector('.num'), dots = el.querySelector('.dots');
    function show() {
      locked = false;
      const x = qs[i];
      nEl.textContent = `Question ${i + 1} of ${qs.length}`;
      dots.innerHTML = qs.map((_, k) => `<i class="${k < i ? (qs[k].ok ? 'ok' : 'no') : k === i ? 'now' : ''}"></i>`).join('');
      qEl.textContent = x.q;
      oEl.innerHTML = x.opts.map((o, k) => `<button data-k="${k}">${o.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</button>`).join('');
      el.querySelector('.card').classList.remove('pop'); void el.offsetWidth; el.querySelector('.card').classList.add('pop');
    }
    oEl.onclick = (ev) => {
      const b = ev.target.closest('button'); if (!b || locked) return;
      locked = true;
      const x = qs[i], ok = x.opts[+b.dataset.k] === x.a; x.ok = ok; if (ok) right++;
      for (const bt of oEl.querySelectorAll('button')) { const isA = x.opts[+bt.dataset.k] === x.a; bt.classList.add(isA ? 'right' : bt === b ? 'wrong' : 'dim'); bt.disabled = true; }
      nEl.textContent = ok ? 'Correct! +' + BONUS : 'Not quite';
      nEl.className = 'num ' + (ok ? 'ok' : 'no');
      setTimeout(() => {
        nEl.className = 'num';
        i++;
        if (i < qs.length) show();
        else { el.classList.add('hidden'); oEl.onclick = null; done({ right, of: qs.length }); }
      }, ok ? 900 : 1700);
    };
    el.classList.remove('hidden');
    show();
    // on a keyboard: 1, 2, 3 (or A, B, C) answer
    const key = (ev) => {
      if (el.classList.contains('hidden')) { removeEventListener('keydown', key, true); return; }
      const k = '123'.indexOf(ev.key) >= 0 ? '123'.indexOf(ev.key) : 'abc'.indexOf(ev.key.toLowerCase());
      const b = k >= 0 && oEl.querySelectorAll('button')[k];
      if (b) { ev.preventDefault(); ev.stopImmediatePropagation(); b.click(); }
    };
    addEventListener('keydown', key, true);
  }
  window.ForestCheck = { has, run, pick, BONUS, BANK };
})();
