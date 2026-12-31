export type ZoneId = 'town' | 'interior_shop' | 'interior_inn' | 'forest' | 'hidden_grove' | 'dungeon';

export interface DialogueLine {
  speaker: string;
  text: string;
  portrait?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  coatColor: string;
  accentColor: string;
  hairColor: string;
  portrait?: string;
  isShop?: boolean;
  isInn?: boolean;
  isQuestGiver?: boolean;
  lines: DialogueLine[];
  questActiveLines?: DialogueLine[];
  questCompleteLines?: DialogueLine[];
  postBossLines?: DialogueLine[];
}

export interface PortalDef {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  targetZone: ZoneId;
  spawnX: number;
  spawnZ: number;
  hidden?: boolean;
  requiresPuzzle?: boolean;
}

export interface ChestDef {
  id: string;
  x: number;
  z: number;
  label: string;
  coins?: number;
  itemId?: string;
  itemCount?: number;
  questItem?: 'clapper';
  dialogue: string;
}

export interface PatrolEnemyDef {
  id: string;
  name: string;
  x: number;
  z: number;
  patrolAxis: 'x' | 'z';
  patrolRange: number;
  speed: number;
  tintHex?: string;
  scale?: number;
  rewardCoins: number;
}

export interface BellSwitchDef {
  id: 'low' | 'mid' | 'high';
  label: string;
  x: number;
  z: number;
  freqHz: number;
  color: string;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  width: number;
  depth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  spawnX: number;
  spawnZ: number;
  bgColor: string;
  fogColor: string;
  fogDensity: number;
  weather: 'rain' | 'forest_night' | 'dungeon' | 'interior';
  npcs: NpcDef[];
  portals: PortalDef[];
  chests: ChestDef[];
  enemies: PatrolEnemyDef[];
  bellSwitches?: BellSwitchDef[];
}

export interface WorldState {
  zone: ZoneId;
  playerX: number;
  playerZ: number;
  coins: number;
  inventory: Record<string, number>;
  questStage: 'not_started' | 'started' | 'has_clapper' | 'completed';
  openedChests: string[];
  defeatedEnemies: string[];
  discoveredHiddenGrove: boolean;
  metTamsin: boolean;
  bellSequence: Array<'low' | 'mid' | 'high'>;
  puzzleSolved: boolean;
  tutorialsShown: string[];
  bossDefeated: boolean;
  playSeconds: number;
}
