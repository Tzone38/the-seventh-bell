import { NAMES } from '../config/names';
import type { CharacterData, EnemyData } from '../game/types';

export const ROWAN_DATA: CharacterData = {
  id: 'rowan',
  name: NAMES.heroes.rowan.full,
  shortName: NAMES.heroes.rowan.short,
  role: NAMES.heroes.rowan.role,
  fieldAtlasUrl: '/assets/sprites/rowan/field.json',
  battleAtlasUrl: '/assets/sprites/rowan/battle.json',
  portraits: {
    neutral: '/assets/sprites/rowan/portraits/neutral.png',
    happy: '/assets/sprites/rowan/portraits/happy.png',
    determined: '/assets/sprites/rowan/portraits/determined.png',
    worried: '/assets/sprites/rowan/portraits/worried.png',
    hurt: '/assets/sprites/rowan/portraits/hurt.png',
    surprised: '/assets/sprites/rowan/portraits/surprised.png',
  },
};

export const MIRE_CLAPPER_DATA: EnemyData = {
  id: 'mire_clapper',
  name: NAMES.enemies.mireClapper,
  battleAtlasUrl: '/assets/sprites/mire_clapper/battle.json',
  maxHp: 180,
  speed: 11,
  guardMax: 3,
};

export const ART_TEST_CHARACTERS = [ROWAN_DATA];
export const ART_TEST_ENEMIES = [MIRE_CLAPPER_DATA];
