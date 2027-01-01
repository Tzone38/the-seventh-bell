import { NAMES } from '../config/names';
import type { CharacterData, EnemyData, HeroId, PortraitExpression } from '../game/types';
import { ENEMY_TEMPLATES } from './encounters';

/** Path to a hero's dialogue portrait. */
export function portrait(hero: HeroId, expression: PortraitExpression): string {
  return `./assets/sprites/${hero}/portraits/${expression}.png`;
}

const EXPRESSIONS: PortraitExpression[] = ['neutral', 'happy', 'determined', 'worried', 'hurt', 'surprised'];

function heroData(id: HeroId): CharacterData {
  return {
    id,
    name: NAMES.heroes[id].full,
    shortName: NAMES.heroes[id].short,
    role: NAMES.heroes[id].role,
    fieldAtlasUrl: `/assets/sprites/${id}/field.json`,
    battleAtlasUrl: `/assets/sprites/${id}/battle.json`,
    portraits: Object.fromEntries(EXPRESSIONS.map((e) => [e, portrait(id, e)])) as CharacterData['portraits'],
  };
}

export const ROWAN_DATA = heroData('rowan');
export const TAMSIN_DATA = heroData('tamsin');

/** Every enemy atlas, for the sprite viewer. */
export const ENEMY_DATA: EnemyData[] = Object.values(ENEMY_TEMPLATES)
  .filter((t) => t.id !== 'mire_clapper_elite')
  .flatMap((t) => {
    const base = { id: t.id, name: t.name, battleAtlasUrl: t.atlasUrl, maxHp: t.maxHp, speed: t.speed, guardMax: t.guardMax };
    if (!t.phase2AtlasUrl) return [base];
    return [
      { ...base, name: `${t.name} (Phase I)` },
      { ...base, id: `${t.id}_phase2`, name: `${t.name} (Phase II)`, battleAtlasUrl: t.phase2AtlasUrl },
    ];
  });
