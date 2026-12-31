export type ElementType = 'steel' | 'pierce' | 'bell' | 'fire';
export type TargetScope = 'enemy_single' | 'enemy_all' | 'ally_single' | 'ally_all' | 'self';
export type StatusId = 'echo' | 'hasted' | 'braced' | 'rallied' | 'stunned';

export interface ActiveStatus {
  id: StatusId;
  turns: number;
  value?: number;
}

export interface SkillDef {
  id: string;
  name: string;
  description: string;
  owner: 'rowan' | 'tamsin' | 'twin';
  element: ElementType;
  spCost: number;
  power: number;
  breakPower: number;
  target: TargetScope;
  timedHits: number; // 0 = no rhythm bar, 1..3 = timed attack chain hits
  delayEnemy?: number; // pushes target turn back (0..100 ATB/timeline units)
  speedAlly?: number; // pulls ally turn forward
  healHp?: number;
  resonanceGain?: number;
  resonanceOnly?: boolean; // unlocked while in Resonance transform
  isCombined?: boolean;
  applyStatus?: {
    id: StatusId;
    turns: number;
    toTarget: boolean;
    value?: number;
  };
  cleanseDebuffs?: boolean;
}

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  target: TargetScope;
  healHp?: number;
  healSp?: number;
  resonanceGain?: number;
  cleanse?: boolean;
  initialCount: number;
}

export interface CombatantState {
  id: string;
  templateId: string;
  name: string;
  side: 'ally' | 'enemy';
  level: number;
  xp: number;
  maxHp: number;
  hp: number;
  maxSp: number;
  sp: number;
  atk: number;
  def: number;
  speed: number;
  resonance: number; // 0..100 (allies)
  resonanceTurns: number; // remaining transformed turns
  transformed: boolean;
  guardMax: number;
  guard: number;
  broken: boolean;
  weaknesses: ElementType[];
  revealedWeaknesses: ElementType[];
  timelinePos: number; // lower = acts sooner (0 = ready)
  statuses: ActiveStatus[];
  alive: boolean;
  // Presentation hints
  portraitUrl: string;
  atlasUrl: string;
  scale: number;
  tintHex?: string;
  isBoss?: boolean;
  bossPhase?: 1 | 2;
  chargingTelegraph?: boolean;
}

export interface BattleLogEntry {
  id: number;
  text: string;
  tone: 'neutral' | 'good' | 'warn' | 'break' | 'resonance' | 'heal';
}

export type TimingGrade = 'miss' | 'good' | 'perfect';

export interface DamageEvent {
  targetId: string;
  amount: number;
  kind: 'damage' | 'heal' | 'sp' | 'status' | 'break' | 'resist' | 'weak';
  label?: string;
  grade?: TimingGrade;
}

export interface BattleActionResult {
  actorId: string;
  actionName: string;
  element: ElementType | 'item' | 'resonance';
  events: DamageEvent[];
  logText: string;
  tone: BattleLogEntry['tone'];
  didBreak: boolean;
  didResonance: boolean;
  isCombined: boolean;
  victory: boolean;
  defeat: boolean;
  phaseChanged?: boolean;
  interrupted?: boolean;
}

export interface LevelUpGain {
  heroId: string;
  heroName: string;
  newLevel: number;
  hpGain: number;
  spGain: number;
  atkGain: number;
  defGain: number;
  spdGain: number;
}

export interface BattleState {
  phase: 'command' | 'animating' | 'victory' | 'defeat';
  turnNumber: number;
  allies: CombatantState[];
  enemies: CombatantState[];
  activeActorId: string | null;
  inventory: Record<string, number>;
  log: BattleLogEntry[];
  nextLogId: number;
  timingEnabled: boolean;
  speedMultiplier: 1 | 2;
  xpEarned: number;
  levelUps: LevelUpGain[];
  firstStrikeBonus: boolean;
}
