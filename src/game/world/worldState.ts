import type { WorldState } from './types';

const SAVE_KEY = 'the_seventh_bell_autosave_v1';

export function createDefaultWorldState(): WorldState {
  return {
    zone: 'town',
    playerX: -0.2,
    playerZ: 1.45,
    coins: 65,
    inventory: {
      amber_draught: 3,
      resin_tonic: 2,
      tuning_fork: 1,
    },
    questStage: 'not_started',
    openedChests: [],
    defeatedEnemies: [],
    discoveredHiddenGrove: false,
    metTamsin: false,
    bellSequence: [],
    puzzleSolved: false,
    tutorialsShown: [],
    bossDefeated: false,
    playSeconds: 0,
  };
}

let cachedState: WorldState | null = null;

export function loadWorldState(): WorldState {
  if (cachedState) return cachedState;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorldState>;
      cachedState = { ...createDefaultWorldState(), ...parsed };
      return cachedState;
    }
  } catch {
    // ignore storage errors
  }
  cachedState = createDefaultWorldState();
  return cachedState;
}

export function saveWorldState(state: WorldState): void {
  cachedState = state;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function resetWorldState(): WorldState {
  cachedState = createDefaultWorldState();
  saveWorldState(cachedState);
  return cachedState;
}
