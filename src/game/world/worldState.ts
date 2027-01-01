import { createParty } from '../party';
import type { WorldState } from './types';

const SAVE_KEY = 'the_seventh_bell_autosave_v1';
const SLOT_PREFIX = 'the_seventh_bell_slot_';

export interface SaveSlotSummary {
  slot: 1 | 2 | 3;
  exists: boolean;
  zone?: string;
  playSeconds?: number;
  coins?: number;
  bossDefeated?: boolean;
  savedAt?: string;
}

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
    hasBelfryKey: false,
    party: createParty(),
    bellSequence: [],
    puzzleSolved: false,
    tutorialsShown: [],
    bossDefeated: false,
    playSeconds: 0,
  };
}

let cachedState: WorldState | null = null;

export function hasAutosave(): boolean {
  try {
    return Boolean(window.localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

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

export function saveToSlot(slot: 1 | 2 | 3, state: WorldState): void {
  try {
    const payload = {
      state,
      savedAt: new Date().toLocaleString(),
    };
    window.localStorage.setItem(`${SLOT_PREFIX}${slot}`, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

export function loadFromSlot(slot: 1 | 2 | 3): WorldState | null {
  try {
    const raw = window.localStorage.getItem(`${SLOT_PREFIX}${slot}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state: Partial<WorldState> };
    cachedState = { ...createDefaultWorldState(), ...parsed.state };
    saveWorldState(cachedState);
    return cachedState;
  } catch {
    return null;
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  return ([1, 2, 3] as const).map((slot) => {
    try {
      const raw = window.localStorage.getItem(`${SLOT_PREFIX}${slot}`);
      if (!raw) return { slot, exists: false };
      const parsed = JSON.parse(raw) as { state: Partial<WorldState>; savedAt?: string };
      return {
        slot,
        exists: true,
        zone: parsed.state.zone,
        playSeconds: parsed.state.playSeconds ?? 0,
        coins: parsed.state.coins ?? 0,
        bossDefeated: Boolean(parsed.state.bossDefeated),
        savedAt: parsed.savedAt,
      };
    } catch {
      return { slot, exists: false };
    }
  });
}

export function formatPlayTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
