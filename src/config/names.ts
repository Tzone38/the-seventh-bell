/**
 * Single source of truth for all proper names in The Seventh Bell.
 * Keep every character, place, enemy, item, and skill name here so
 * working titles can be renamed effortlessly later.
 */
export const NAMES = {
  game: {
    title: 'The Seventh Bell',
    subtitle: 'An original JRPG tech demo',
  },
  heroes: {
    rowan: {
      full: 'Rowan Hale',
      short: 'Rowan',
      role: "Bellmaker's Apprentice",
      resonanceTitle: 'Bronzeheart Accord',
    },
    tamsin: {
      full: 'Tamsin Vey',
      short: 'Tamsin',
      role: 'Deserter Lancer',
      resonanceTitle: 'Ashveil Vanguard',
    },
  },
  places: {
    town: 'Vellbridge',
    vanishedVillage: 'Alderfen',
    forest: 'Lanternhollow Path',
    hiddenGrove: 'The Sunken Foundry',
    dungeon: 'The Seventh Belfry',
    interiorShop: "Harrow's Brass & Sundries",
    interiorInn: 'The Quiet Oar',
  },
  npcs: {
    harrow: 'Old Harrow',
    maren: 'Maren the Ferrywoman',
    tobias: 'Tobias Finch',
    brenna: 'Brenna Quill',
    edric: 'Watchman Edric',
    nora: 'Little Nora',
    gideon: 'Father Gideon',
    sela: 'Sela the Netmaker',
    osric: 'Osric the Lamplighter',
    innkeeper: 'Pip at the Bar',
  },
  quests: {
    missingClapper: 'The Missing Clapper',
    clapperItem: 'Silver-Tongued Clapper',
    belfryKey: 'Belfry Key',
  },
  enemies: {
    mireClapper: 'Mire Clapper',
    mireClapperElite: 'Drowned Carillon',
    lanternMoth: 'Gloom-Moth',
    hushHound: 'Silenced Hound',
    boss: 'Vesper, The Unrung',
  },
  enemyMoves: {
    bronzeSlam: 'Bronze Slam',
    crackedToll: 'Cracked Toll',
    dustVeil: 'Gloomdust Veil',
    wingCut: 'Ashwing Cut',
    hushBite: 'Hush Bite',
    muteRush: 'Muted Rush',
    spireLash: 'Spire Lash',
    hollowKnell: 'Hollow Knell',
    greatHush: 'GREAT HUSH',
  },
  skills: {
    // Rowan
    ringingCut: 'Ringing Cut',
    bellstep: 'Bellstep',
    bronzeGuard: 'Bronze Guard',
    tollOfIron: 'Toll of Iron',
    resonanceMend: 'Resonance Mend',
    rowanFinisher: 'Sovereign Peal',
    // Tamsin
    lanceThrust: 'Lance Thrust',
    ashveilSweep: 'Ashveil Sweep',
    pinningLunge: 'Pinning Lunge',
    lanternFlare: 'Lantern Flare',
    vanguardRally: 'Vanguard Rally',
    tamsinFinisher: 'Ashen Break',
    // Combined
    twinChime: 'Twin Chime',
  },
  items: {
    amberDraught: 'Amber Draught',
    resinTonic: 'Resin Tonic',
    tuningFork: 'Tuning Fork',
  },
  statuses: {
    echo: 'Echo',
    hasted: 'Hasted',
    braced: 'Braced',
    rallied: 'Rallied',
    stunned: 'Broken',
  },
  concepts: {
    silence: 'The Hush',
    meter: 'Resonance',
  },
} as const;
