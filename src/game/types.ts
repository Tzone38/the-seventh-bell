export type Direction = 'down' | 'left' | 'right' | 'up';
export type GraphicsPreset = 'low' | 'medium' | 'high';

export interface SpriteFrameMeta {
  x: number;
  y: number;
  w: number;
  h: number;
  durationMs: number;
}

export interface SpriteAnimationMeta {
  fps: number;
  loop: boolean;
  frames: SpriteFrameMeta[];
}

export interface SpriteAtlasMeta {
  id: string;
  sheet: string;
  cellWidth: number;
  cellHeight: number;
  anchorX: number;
  anchorY: number;
  animations: Record<string, SpriteAnimationMeta>;
}

export type PortraitExpression =
  | 'neutral'
  | 'happy'
  | 'determined'
  | 'worried'
  | 'hurt'
  | 'surprised';

export interface CharacterData {
  id: string;
  name: string;
  shortName: string;
  role: string;
  fieldAtlasUrl: string;
  battleAtlasUrl: string;
  portraits: Record<PortraitExpression, string>;
}

export interface EnemyData {
  id: string;
  name: string;
  battleAtlasUrl: string;
  maxHp: number;
  speed: number;
  guardMax: number;
}
