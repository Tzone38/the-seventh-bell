/**
 * Single source of truth for all proper names in The Seventh Bell.
 * Keep every character, place, enemy, item, and skill name here so
 * working titles can be renamed effortlessly later.
 */
export const NAMES = {
  game: {
    title: 'The Seventh Bell',
    subtitle: 'Tech Demo — Vertical Slice',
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
  enemies: {
    mireClapper: 'Mire Clapper',
    lanternMoth: 'Gloom-Moth',
    hushHound: 'Silenced Hound',
    boss: 'Vesper, The Unrung',
  },
  concepts: {
    silence: 'The Hush',
    meter: 'Resonance',
  },
} as const;
