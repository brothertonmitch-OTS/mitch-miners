// Sit-In: names and text. The drawings are plugged in by rig/stick.js.
// A stick figure has lived in a tree for 41 days. Today the logging company is coming, and they've booked the whole afternoon.
window.RIG_THEME = {
  name: "Tree's Company",
  words: { ore: 'acorns', hull: 'bark', overdrive: 'photosynthesis', rig: 'tree', rigs: 'trees', scrap: 'goodwill', repulse: 'shoo', fever: 'groove', pilot: 'protester', meltdown: 'full bloom' },
  say: {
    'BOSS DOWN': 'THEY LEFT',
    'PERFECT': 'PERFECT',
    'WAVE CLEAR': 'THEY WENT FOR LUNCH',
    'FLAWLESS': 'NOT A SCRATCH',
    'BOSS INCOMING': 'SOMEONE IMPORTANT IS COMING'
  },
  ui: {
    title: "Tree's Company",
    'h1.logo': "TREE'S<br /><span>COMPANY</span>",
    '.kicker:has(+ h1.logo)': 'DAY 41 · THE LOGGERS ARE HERE'
  },
  css: { all: { '--bg': '#FBFAF4', '--panel': '#FFFFFF', '--line': '#23264D', '--soft': 'rgba(35,38,77,0.55)', '--accent': '#3F7A3A', '--danger': '#D9483B', '--good': '#3F7A3A' } },
  colors: { ink: { bg: '#FBFAF4', line: '#23264D', soft: 'rgba(35,38,77,0.35)', faint: 'rgba(35,38,77,0.10)', cone: 'rgba(35,38,77,', outline: '#FBFAF4', label: '#23264D', shadow: 'rgba(35,38,77,0.14)', gold: '#D9A21F', good: '#3F7A3A', danger: '#D9483B', cool: '#3B7FB8', shot: '#8A5A3B', hull: '#9CC27A', hullD: '#6E9A50' } },
  world: { ink: { ground: '#FBFAF4', ground2: '#F1EFE4', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', metal: '#D9B98C', metalD: '#B89668', metalDD: '#8A6A44', metalL: '#E9D2AE', deck: '#D9B98C', hazard: '#3F7A3A', ink: '#23264D', crystal: '#9CC27A', crystalD: '#6E9A50', core: '#9CC27A', glow: 'rgba(160,210,110,', light: 'rgba(255,250,220,', vig: 'rgba(35,38,77,', lineW: 2 } },

  enemies: {
    scrap_mite: { name: 'Intern', plural: 'Interns', about: 'Has a hand saw and a lanyard. Was told this would be good experience.', hint: 'they saw at the bark' },
    geode_brute: { name: 'Doug', plural: 'Dougs', about: 'A large lumberjack. Slow, tough, has been doing this for thirty years.', hint: 'tough' },
    acid_pod: { name: 'Leaf Blower Guy', plural: 'Leaf Blower Guys', about: 'Stops at a distance and blows leaves at you. Signs block it.', hint: 'they blow from range' },
    bore_charger: { name: 'Woodchipper', plural: 'Woodchippers', about: 'Shudders, then gets pushed at the tree very fast.', hint: 'they charge' },
    mortar_crab: { name: 'Phil from Accounts', plural: 'Phils', about: 'Stands well back and lobs branded stress balls onto red circles.', hint: 'they lob stress balls' },
    shield_drone: { name: 'Camera Drone', plural: 'Camera Drones', about: 'Filming the sustainability video. Very fast.', hint: 'fast' },
    laser_sentinel: { name: 'Surveyor', plural: 'Surveyors', about: 'Marks a red line, then fires a laser level along it.', hint: 'they fire a laser level' },
    vortex_wisp: { name: 'Scooter Intern', plural: 'Scooter Interns', about: 'On an e-scooter. Weaves about so your things miss.', hint: 'they weave' },
    swarm_brooder: { name: 'Company Van', plural: 'Company Vans', about: 'Lets out three Interns when stopped.', hint: 'full of interns' },
    shellback: { name: 'Safety Officer', plural: 'Safety Officers', about: 'His hard hat blocks almost everything. Tap it off him.', hint: 'tap their hard hats off' },
    shield_golem: { name: 'HR Rep', plural: 'HR Reps', about: 'Anyone near her feels supported and takes 40% less damage. Deal with her first.', hint: 'they make others feel supported' },
    quantum_stalker: { name: 'Man on a Call', plural: 'Men on Calls', about: 'Just taking a call. Every time you look up he is somehow closer.', hint: 'they keep turning up closer' },
    fuse_tick: { name: 'Ribbon-Cutting Guy', plural: 'Ribbon-Cutting Guys', about: 'Carrying fireworks for the ceremony. Tap him to set them off early, near his friends.', hint: 'tap to set off their fireworks' },
    cryo_beetle: { name: 'Club Member', plural: 'Club Members', about: '18th Hole. Sits against the trunk and starts a conversation. You turn slower out of politeness.', hint: 'clinging ones slow your turning' },
    magma_slime: { name: 'Trolley Train', plural: 'Trolley Trains', about: 'Car Park. Breaks into two loose trolleys.', hint: 'they split into trolleys' },
    mini_cinder: { name: 'Loose Trolley', plural: 'Loose Trolleys', about: 'Rolling on its own. Nobody is responsible for it.' },
    void_weaver: { name: 'Gift Shop Volunteer', plural: 'Gift Shop Volunteers', about: 'Visitor Centre. Her coupons cost you acorns.', hint: 'their coupons drain acorns' },
    loot_goblin: { name: 'Acorn Thief', about: 'A different squirrel. Not Gary. Circles the tree with a sack, then legs it. Catch it.' },
    supply_crate: { name: 'Care Package', about: 'From supporters. Open it before it blows away.' },
    brood_egg: { name: 'Orientation Packet', about: 'Hatches into three Interns unless you deal with it.' },
    boss_excavator: { name: 'The Foreman', about: 'Boss. His chainsaw is too big for him. Calls Interns.', tip: 'He saws the bark. Tap the tree to shoo him!' },
    boss_dreadnought: { name: 'The Harvester', about: 'Boss. A forestry machine. The driver seems sad about it. Drops log barrages.', tip: 'Log barrages. Be quick!' },
    boss_pyroclast: { name: 'The CEO', about: 'Boss. Arrives by helicopter for a listening session. Fires fans of talking points.', tip: 'Talking points incoming. Swat them!' },
    boss_quantum: { name: 'The Consultant', about: 'Boss. Appears wherever he is least useful and points two laser pointers.', tip: 'He warps about. Tap the warnings!' },
    boss_brood: { name: 'Head of Onboarding', about: 'Boss. Circles at a distance handing out orientation packets.', tip: 'Deal with the packets!' },
    boss_worm: { name: 'The Stump Grinder', about: 'Boss. Goes underground, comes up on another side and charges.', tip: 'It digs, then charges. Watch the red line!' },
    boss_storm: { name: 'The Press Pool', about: 'Boss. Three photographers. Their flashes land on the bark.', tip: 'Flashes! Tap the blue circles.' },
    boss_phalanx: { name: 'Legal', about: 'Boss. Carries an injunction big enough to hide behind.', tip: 'Hit him when the injunction swings away!' },
    boss_colossus: { name: 'The Permit', about: 'Final boss. A single sheet of paper. It keeps getting approved.', tip: 'Everything at once. Save your photosynthesis!' }
  },

  parts: {
    cannon: { name: 'Acorn Slingshot', short: 'Flings acorns at the closest person in its cone.', card: 'Flings acorns at the closest.', evo: { name: 'Squirrel-Fed Slingshot', short: 'A squirrel reloads it. It does not stop.' } },
    shield: { name: 'Protest Sign', short: 'Blocks things thrown from its side and pushes off anyone clinging there.', card: 'Blocks throws from its side.', evo: { name: 'Laminated Sign', short: 'Bounces things back at the thrower and shoves twice as hard.', card: 'Bounces throws back.' } },
    repair: { name: 'Tree Sap', short: 'Slowly heals the bark, even mid-wave.', card: 'Slowly heals the bark.', evo: { name: 'Arborist Friend', short: 'Heals the bark fast. Has a qualification.' } },
    mortar: { name: 'Compost Bucket', short: 'Lobs compost at far-away groups. Big splash, slow.', card: 'Lobs compost at far groups.', evo: { name: 'Compost, Airborne', short: 'Five scoops at once, in a line.' } },
    zapper: { name: 'Gary', short: 'A squirrel who has agreed to nothing. Bites up to 3 nearby people at once.', card: 'Bites 3 nearby people.', evo: { name: "Gary's Cousins", short: 'Up to 8 people get bitten in a chain. Nobody asked the cousins either.' } },
    laser: { name: 'Magnifying Glass', short: 'Focuses the sun through a whole line of people. Slow but huge.', card: 'Sunbeam through a line.', evo: { name: 'Very Large Magnifying Glass', short: 'A huge beam that sweeps its whole cone.' } },
    flak: { name: 'Bag of Acorns', short: 'Throws a whole handful. Brutal up close.', card: 'A handful. Brutal up close.', evo: { name: 'Acorn Hail', short: '12 acorns a throw, and they knock people back.' } },
    magnet: { name: 'Donation Jar', short: "Doesn't attack. Passers-by leave more acorns, so photosynthesis fills faster.", card: 'More acorns from everyone.', evo: { name: 'Crowdfunding Page', short: 'Even more acorns, acorns heal the bark, and photosynthesis lasts 30% longer.', card: 'More acorns. Acorns heal bark.' } },
    frost: { name: 'Wind Chimes', short: 'Everyone in its cone slows down. They find them unbearable.', card: 'Slows everyone in its cone.', evo: { name: 'Out-of-Tune Chimes', short: 'People nearly stop. Frozen ones fall over onto their friends.', card: 'Near-freeze. Frozen ones topple.' } },
    drone: { name: 'Pigeon', short: 'A pigeon circles the tree and drops on people in any direction.', card: 'A pigeon circles and drops.', evo: { name: 'Three Pigeons', short: 'They have unionised. Every side is covered.' } },
    saw: { name: 'Bramble', short: 'A whirling bramble that shreds anyone close. Great against clingers.', card: 'Shreds anyone close.', evo: { name: 'Bramble Thicket', short: 'Twin brambles, and it flings thorny clumps at far people.', card: 'Twin brambles plus thorns.' } },
    quake: { name: 'Megaphone', short: 'A very loud chant: hurts and shoves back everyone near the tree, all around.', card: 'Shoves back everyone near.', evo: { name: 'Feedback Megaphone', short: 'Reaches far, and the feedback stuns everyone it hits.', card: 'A huge shout that stuns.' } },
    booster: { name: 'Thermos', short: "Doesn't attack. The two things next to it go 30% faster.", card: 'Neighbours 30% faster.', evo: { name: 'Espresso Machine', short: 'On an extension cord from somewhere. Neighbours 60% faster and 25% harder.' } },
    sentry: { name: 'Friend in a Deckchair', short: 'Sits anywhere in the field with a slingshot. Hits people near them in every direction.', card: 'A friend in the field.', evo: { name: 'Friend on a Stepladder', short: 'Higher up, two slingshots, long range.' } },
    mine: { name: 'Wasp Nest', short: 'Put it in a path. Goes off when people get close, then settles down again.', card: 'Goes off when people near.', evo: { name: 'Wasp Neighbourhood', short: 'A huge swarm that settles fast.' } },
    barricade: { name: 'Hammock', short: 'Strung across a path. People there have to cut through it. Re-strung every wave.', card: 'Blocks a path.', evo: { name: 'Hammock, Brambled', short: 'Twice as tough, and prickly.', card: 'Tougher, and prickly.' } },
    rocket: { name: 'Pinecone Trebuchet', short: 'Fires pinecones that follow people and burst.', card: 'Homing pinecones.', evo: { name: 'Pinecone Barrage', short: 'Five pinecones a go.' } },
    grav: { name: 'Persuasive Pamphlet', short: 'People in its cone stop to read it and drift into a clump. Great with splash.', card: 'People clump up to read.', evo: { name: 'Very Long Leaflet', short: 'Whole groups stop dead and take real damage reading it.', card: 'Whole groups stop dead.' } },
    flame: { name: 'Beehive', short: 'Sends bees. Stung people keep hurting for a few seconds.', card: 'Stings that keep hurting.', evo: { name: 'Angrier Beehive', short: 'Further, harder, and the bees move on to whoever is next to them.', card: 'Bees spread between people.' } },
    boomer: { name: 'Frisbee', short: 'Flies out and comes back, hitting everyone on the way, twice.', card: 'Out and back. Hits twice.', evo: { name: 'Two Frisbees', short: 'Two at once in a V. Harder.' } },
    reso: { name: 'Bongo', short: "Doesn't aim. Every PERFECT sends a thump out from it.", card: 'Every PERFECT thumps.', evo: { name: 'Djembe', short: 'A bigger thump that stuns, and it plays along during the groove.', card: 'A bigger thump that stuns.' } },
    ricochet: { name: 'Bouncy Ball', short: 'Bounces between 3 more people, harder each bounce.', card: 'Bounces to 3 more.', evo: { name: 'Superball', short: 'Bounces between 6 more.' } },
    acid: { name: 'Bag of Chips', short: 'Gets chips on people. Gulls arrive. They take 25% more from everything for 4 seconds.', card: 'Chipped people take +25%.', evo: { name: 'Family-Size Bag', short: '40% more, and the gulls share.', card: '+40%, and it spreads.' } },
    metro: { name: 'Tambourine', short: "Doesn't attack. On every beat, the things next to it reload faster.", card: 'Neighbours reload on the beat.', evo: { name: "Conductor's Baton", short: 'Much faster on the beat, and in the groove everything is.', card: 'Faster. Groove boosts all.' } },
    rail: { name: 'Pointy Stick', short: 'Pokes the toughest person in its cone, and everyone behind them. Double vs bosses.', card: 'Pierces a line. 2× bosses.', evo: { name: 'Javelin', short: 'A huge throw that stuns everyone it goes through.' } },
    pylon: { name: 'Wind Turbine', short: 'Place it in the field. Zaps people near it, and links up with your other turbines.', card: 'Zaps people near it.', evo: { name: 'Wind Farm', short: 'Zaps 6 people, and links much further.', card: '6 people, long links.' } }
  },

  rigs: {
    prospector: { name: 'Oak', blurb: 'The all-rounder. Hang lots of different things on it.' },
    bastion: { name: 'Baobab', blurb: 'Thick bark that heals between waves, and signs that hit back.' },
    overclocker: { name: 'Bamboo', blurb: 'Photosynthesises fast. Thin bark.' },
    tinker: { name: 'Banyan', blurb: 'All branches. More choice, faster upgrades, pigeons and pamphlets.' },
    golden: { name: 'Ginkgo', blurb: 'The show-off. Starts with a squirrel-fed slingshot.' },
    navigator: { name: 'Redwood', blurb: 'Tall. Hits harder up front, and every PERFECT brings acorns.' },
    trapper: { name: 'Willow', blurb: 'Friends in deckchairs, wasp nests and wind turbines out in the field.' },
    contractor: { name: 'Eucalyptus', blurb: 'Risky. Dares every wave, and things go off big.' },
    pulsar: { name: 'Monkey Puzzle', blurb: 'Prickly. Shooing people off is its main weapon.' },
    daredevil: { name: 'Bonsai', blurb: 'Tiny and fragile. Close-range things and huge combos.' }
  },
  sites: {
    quarry: { name: 'The Cul-de-Sac', twist: 'The tree is in the way of a turning circle. No surprises.', ink: { ground: '#FBFAF4', ground2: '#EEEBDD', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', crystal: '#9CC27A', crystalD: '#6E9A50' } },
    frost: { name: 'The 18th Hole', twist: 'People are slower on the fairway, but there are more of them.', ink: { ground: '#F6F9EE', ground2: '#EEEBDD', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', crystal: '#9CC27A', crystalD: '#6E9A50' } },
    magma: { name: 'The Car Park', twist: 'Hot tarmac hurts anyone standing on the bad bits.', ink: { ground: '#F3F2EE', ground2: '#EEEBDD', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', crystal: '#9CC27A', crystalD: '#6E9A50' } },
    crystal: { name: 'The Visitor Centre', twist: 'Everyone drops 50% more acorns.', ink: { ground: '#FBF7EE', ground2: '#EEEBDD', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', crystal: '#9CC27A', crystalD: '#6E9A50' } },
    shaft: { name: '3 A.M.', twist: 'They came back in the dark with head-torches.', ink: { ground: '#F2F1EA', ground2: '#EEEBDD', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', crystal: '#9CC27A', crystalD: '#6E9A50' } },
    gold: { name: 'The Fundraiser Lawn', twist: 'Double acorns, but the guests are tougher.', ink: { ground: '#FFFBEE', ground2: '#EEEBDD', groundL: '#FFFFFF', rock: '#E6E2D3', rockD: '#CFC9B4', rockL: '#F4F1E6', crystal: '#9CC27A', crystalD: '#6E9A50' } }
  },
  events: {
    gold: { name: 'ACORN YEAR' },
    swarm: { name: 'ALL THE INTERNS' },
    giants: { name: 'LARGE MEN' },
    rush: { name: 'DRUM SOLO' },
    meteor: { name: 'FALLING BRANCHES' }
  },
  drops: {
    surge: { name: 'COFFEE', txt: 'everything 40% faster' },
    strike: { name: 'PIGEON RAID' },
    freeze: { name: 'FIRE DRILL', txt: 'everyone stops' },
    repair: { name: 'SAP', txt: '+12% bark' },
    ore: { name: 'ACORNS', txt: '+12 acorns' },
    slowmo: { name: 'LUNCH BREAK' },
    jackpot: { name: 'GO FUND ME', txt: '+1500 and +10 combo' },
    barrier: { name: 'TARP', txt: 'blocks the next 4 hits' },
    chain: { name: 'GARY' },
    coolant: { name: 'HOSE', txt: 'everything cooled and boosted' },
    vault: { name: 'BAKE SALE', txt: '+15 acorns and a bonus' },
    cache: { name: 'STASH', txt: '+20 acorns' }
  }
};
