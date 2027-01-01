import { soundEngine } from '../audio/soundEngine';
import type { GraphicsPreset } from './types';

export interface GameSettings {
  masterVol: number;
  musicVol: number;
  sfxVol: number;
  textSpeed: 'slow' | 'normal' | 'fast';
  timingEnabled: boolean;
  reduceShake: boolean;
  battleSpeed: 1 | 2;
  showFps: boolean;
  graphicsPreset: GraphicsPreset;
}

const SETTINGS_KEY = 'the_seventh_bell_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  masterVol: 0.78,
  musicVol: 0.36,
  sfxVol: 0.62,
  textSpeed: 'normal',
  timingEnabled: true,
  reduceShake: false,
  battleSpeed: 1,
  showFps: false,
  graphicsPreset: 'high',
};

let cached: GameSettings | null = null;

export function loadSettings(): GameSettings {
  if (cached) return cached;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      cached = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
    } else {
      cached = { ...DEFAULT_SETTINGS };
    }
  } catch {
    cached = { ...DEFAULT_SETTINGS };
  }
  soundEngine.setVolumes(cached.masterVol, cached.musicVol, cached.sfxVol);
  return cached;
}

export function saveSettings(next: GameSettings): void {
  cached = { ...next };
  soundEngine.setVolumes(cached.masterVol, cached.musicVol, cached.sfxVol);
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(cached));
  } catch {
    // ignore storage errors
  }
}
