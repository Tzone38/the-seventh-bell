import type { HeroId, HeroProgress, PartyState } from './types';

/** Level-1 stats and per-level growth. The single source of truth for hero numbers. */
interface HeroGrowth {
  base: { hp: number; sp: number; atk: number; def: number; speed: number; resonance: number };
  gain: { hp: number; sp: number; atk: number; def: number; speed: number };
}

export const HERO_GROWTH: Record<HeroId, HeroGrowth> = {
  rowan: {
    base: { hp: 240, sp: 65, atk: 34, def: 16, speed: 18, resonance: 40 },
    gain: { hp: 32, sp: 10, atk: 5, def: 3, speed: 1 },
  },
  tamsin: {
    base: { hp: 215, sp: 70, atk: 38, def: 14, speed: 21, resonance: 35 },
    gain: { hp: 26, sp: 10, atk: 6, def: 2, speed: 1 },
  },
};

export const XP_PER_LEVEL = 100;

export interface HeroStats {
  maxHp: number;
  maxSp: number;
  atk: number;
  def: number;
  speed: number;
}

export function statsForLevel(hero: HeroId, level: number): HeroStats {
  const { base, gain } = HERO_GROWTH[hero];
  const n = Math.max(0, level - 1);
  return {
    maxHp: base.hp + gain.hp * n,
    maxSp: base.sp + gain.sp * n,
    atk: base.atk + gain.atk * n,
    def: base.def + gain.def * n,
    speed: base.speed + gain.speed * n,
  };
}

function freshHero(hero: HeroId, level: number): HeroProgress {
  const s = statsForLevel(hero, level);
  return { level, xp: 0, hp: s.maxHp, sp: s.maxSp, resonance: HERO_GROWTH[hero].base.resonance };
}

export function createParty(level = 1): PartyState {
  return { rowan: freshHero('rowan', level), tamsin: freshHero('tamsin', level) };
}

/** Full HP/SP restore (inn rest, or regrouping in town after a defeat). */
export function restParty(party: PartyState): void {
  for (const id of ['rowan', 'tamsin'] as const) {
    const s = statsForLevel(id, party[id].level);
    party[id].hp = s.maxHp;
    party[id].sp = s.maxSp;
  }
}
