import { NAMES } from '../../config/names';
import { ITEMS, SKILLS } from '../../data/skills';
import { ENCOUNTERS, ENEMY_TEMPLATES } from '../../data/encounters';
import { HERO_GROWTH, XP_PER_LEVEL, statsForLevel } from '../party';
import type { HeroId, HeroProgress, PartyState } from '../types';
import type {
  ActiveStatus,
  BattleActionResult,
  BattleState,
  CombatantState,
  DamageEvent,
  EncounterId,
  EnemyMove,
  LevelUpGain,
  SkillDef,
  StatusId,
  TimingGrade,
} from './types';

const TURN_THRESHOLD = 100;
/** Vesper takes this many normal turns between GREAT HUSH charges. */
const BOSS_TURNS_BETWEEN_CHARGES = 2;

const LEVEL_UP_RESTORE = 0.35;

export interface BattleSetup {
  encounterId: EncounterId;
  party: PartyState;
  inventory: Record<string, number>;
  firstStrikeBonus?: boolean;
}

function createHero(id: HeroId, progress: HeroProgress, timelinePos: number): CombatantState {
  const stats = statsForLevel(id, progress.level);
  return {
    id,
    templateId: id,
    name: NAMES.heroes[id].full,
    side: 'ally',
    level: progress.level,
    xp: progress.xp,
    ...stats,
    hp: Math.min(stats.maxHp, Math.max(1, progress.hp)),
    sp: Math.min(stats.maxSp, progress.sp),
    resonance: progress.resonance,
    resonanceTurns: 0,
    transformed: false,
    guardMax: 0,
    guard: 0,
    broken: false,
    weaknesses: [],
    revealedWeaknesses: [],
    timelinePos,
    statuses: [],
    alive: true,
    portraitUrl: `/assets/sprites/${id}/portraits/neutral.png`,
    atlasUrl: `/assets/sprites/${id}/battle.json`,
    scale: 1.0,
  };
}

function createEnemy(templateId: string, index: number, timelinePos: number): CombatantState {
  const t = ENEMY_TEMPLATES[templateId];
  return {
    id: `enemy_${index}_${t.id}`,
    templateId: t.id,
    name: t.name,
    side: 'enemy',
    level: t.level,
    xp: 0,
    maxHp: t.maxHp,
    hp: t.maxHp,
    maxSp: 0,
    sp: 0,
    atk: t.atk,
    def: t.def,
    speed: t.speed,
    resonance: 0,
    resonanceTurns: 0,
    transformed: false,
    guardMax: t.guardMax,
    guard: t.guardMax,
    broken: false,
    weaknesses: [...t.weaknesses],
    revealedWeaknesses: [],
    timelinePos,
    statuses: [],
    alive: true,
    portraitUrl: '',
    atlasUrl: t.atlasUrl,
    phase2AtlasUrl: t.phase2AtlasUrl,
    scale: t.scale,
    tintHex: t.tintHex,
    moves: t.moves,
    isBoss: t.isBoss,
    bossPhase: t.isBoss ? 1 : undefined,
    chargingTelegraph: false,
    turnsSinceCharge: 0,
  };
}

export function createInitialBattleState(setup: BattleSetup): BattleState {
  const first = Boolean(setup.firstStrikeBonus);
  const encounter = ENCOUNTERS[setup.encounterId];
  const allies = [
    createHero('rowan', setup.party.rowan, first ? 0 : 28),
    createHero('tamsin', setup.party.tamsin, first ? 14 : 18),
  ];
  const enemies = encounter.enemies.map((id, i) => createEnemy(id, i, (first ? 84 : 56) + i * 14));

  const state: BattleState = {
    phase: 'command',
    turnNumber: 1,
    allies,
    enemies,
    activeActorId: null,
    inventory: { ...setup.inventory },
    log: [
      {
        id: 1,
        text: first ? 'Pre-emptive strike! You seize the first turns.' : encounter.intro,
        tone: first ? 'good' : enemies[0].isBoss ? 'warn' : 'neutral',
      },
    ],
    nextLogId: 2,
    timingEnabled: true,
    speedMultiplier: 1,
    xpEarned: 0,
    levelUps: [],
    firstStrikeBonus: first,
    encounterId: setup.encounterId,
  };

  advanceToNextActor(state);
  return state;
}

/** Snapshot of the heroes to write back into the world save. Fallen heroes limp on at 25% HP. */
export function extractParty(state: BattleState): PartyState {
  const pick = (id: HeroId): HeroProgress => {
    const c = state.allies.find((a) => a.id === id)!;
    return {
      level: c.level,
      xp: c.xp,
      hp: c.alive ? c.hp : Math.round(c.maxHp * 0.25),
      sp: c.sp,
      resonance: c.transformed ? 0 : c.resonance,
    };
  };
  return { rowan: pick('rowan'), tamsin: pick('tamsin') };
}

/** Why a skill can't be used right now, or null if it can. */
export function skillBlockedReason(state: BattleState, actor: CombatantState, skill: SkillDef): string | null {
  if (actor.sp < skill.spCost) return 'Not enough SP';
  if (skill.isCombined && state.allies.some((a) => !a.alive)) return 'Needs both heroes standing';
  return null;
}

export function getAllCombatants(state: BattleState): CombatantState[] {
  return [...state.allies, ...state.enemies];
}

export function getCombatant(state: BattleState, id: string | null): CombatantState | undefined {
  if (!id) return undefined;
  return getAllCombatants(state).find((c) => c.id === id);
}

export function pushLog(state: BattleState, text: string, tone: BattleActionResult['tone'] = 'neutral'): void {
  state.log.unshift({ id: state.nextLogId++, text, tone });
  if (state.log.length > 24) state.log.pop();
}

function effectiveSpeed(c: CombatantState): number {
  let spd = c.speed;
  if (hasStatus(c, 'hasted')) spd *= 1.3;
  if (c.transformed) spd *= 1.2;
  return Math.max(4, spd);
}

export function hasStatus(c: CombatantState, id: StatusId): boolean {
  return c.statuses.some((s) => s.id === id);
}

export function addStatus(c: CombatantState, status: ActiveStatus): void {
  const existing = c.statuses.find((s) => s.id === status.id);
  if (existing) {
    existing.turns = Math.max(existing.turns, status.turns);
    if (status.value !== undefined) existing.value = status.value;
  } else {
    c.statuses.push({ ...status });
  }
}

/**
 * Predict the next `count` turn IDs for the visible turn-order bar.
 * Optional previewDelay pushes a targeted enemy back so players feel turn manipulation!
 */
export function predictTurnOrder(
  state: BattleState,
  count = 7,
  previewTargetId?: string,
  previewDelay = 0,
): string[] {
  const alive = getAllCombatants(state).filter((c) => c.alive);
  if (alive.length === 0) return [];

  const sim = alive.map((c) => ({
    id: c.id,
    pos: c.id === previewTargetId ? c.timelinePos + previewDelay : c.timelinePos,
    spd: effectiveSpeed(c),
  }));

  const order: string[] = [];
  for (let i = 0; i < count; i++) {
    sim.sort((a, b) => a.pos - b.pos || b.spd - a.spd);
    const next = sim[0];
    order.push(next.id);
    next.pos += TURN_THRESHOLD * (18 / next.spd);
  }
  return order;
}

export function advanceToNextActor(state: BattleState): CombatantState | null {
  const aliveAllies = state.allies.filter((a) => a.alive);
  const aliveEnemies = state.enemies.filter((e) => e.alive);
  if (aliveEnemies.length === 0) {
    state.phase = 'victory';
    state.activeActorId = null;
    grantVictoryRewards(state);
    return null;
  }
  if (aliveAllies.length === 0) {
    state.phase = 'defeat';
    state.activeActorId = null;
    return null;
  }

  const alive = [...aliveAllies, ...aliveEnemies];
  alive.sort((a, b) => a.timelinePos - b.timelinePos || effectiveSpeed(b) - effectiveSpeed(a));
  const next = alive[0];
  const minPos = next.timelinePos;
  for (const c of alive) {
    c.timelinePos = Math.max(0, c.timelinePos - minPos);
  }
  state.activeActorId = next.id;
  state.phase = next.side === 'ally' ? 'command' : 'animating';
  return next;
}

export function tickStartOfTurn(state: BattleState, actor: CombatantState): DamageEvent[] {
  const events: DamageEvent[] = [];
  actor.delaysTaken = 0;

  // Process Echo DoT
  const echo = actor.statuses.find((s) => s.id === 'echo');
  if (echo && actor.alive) {
    const dmg = echo.value ?? 18;
    actor.hp = Math.max(1, actor.hp - dmg);
    events.push({ targetId: actor.id, amount: dmg, kind: 'damage', label: NAMES.statuses.echo });
    pushLog(state, `${actor.name} suffers ${dmg} ${NAMES.statuses.echo} damage.`, 'warn');
  }

  // Decrement status durations
  actor.statuses = actor.statuses
    .map((s) => ({ ...s, turns: s.turns - 1 }))
    .filter((s) => s.turns > 0);

  // Manage Resonance transformed turns
  if (actor.transformed) {
    actor.resonanceTurns -= 1;
    if (actor.resonanceTurns <= 0) {
      actor.transformed = false;
      actor.resonance = 0;
      pushLog(state, `${actor.name}'s Resonance fades back to quiet steel.`, 'neutral');
    }
  }

  // Recovery from Break when the stunned enemy finally gets a turn
  if (actor.broken) {
    actor.broken = false;
    actor.guard = actor.guardMax;
    events.push({ targetId: actor.id, amount: 0, kind: 'status', label: 'RECOVERED' });
    pushLog(state, `${actor.name} shakes off its Break and restores guard!`, 'warn');
    actor.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(actor));
    return events;
  }

  return events;
}

/**
 * How far a delay skill really pushes this target. Each repeat before it acts again bites half as deep and a
 * boss shrugs off some of it, so delays buy time but can never lock an enemy out of the fight.
 */
export function delayFor(target: CombatantState, base: number): number {
  return Math.round((base * (target.isBoss ? 0.6 : 1)) / 2 ** (target.delaysTaken ?? 0));
}

function timingMultiplier(grades: TimingGrade[]): number {
  if (grades.length === 0) return 1.0;
  let bonus = 0;
  for (const g of grades) {
    if (g === 'perfect') bonus += 0.22;
    else if (g === 'good') bonus += 0.12;
  }
  return 1.0 + bonus;
}

function gainResonance(c: CombatantState, amount: number): void {
  if (c.side !== 'ally' || c.transformed) return;
  c.resonance = Math.min(100, Math.max(0, c.resonance + amount));
}

export function triggerResonance(state: BattleState, actorId: string): BattleActionResult | null {
  const actor = getCombatant(state, actorId);
  if (!actor || actor.side !== 'ally' || actor.resonance < 100 || actor.transformed) return null;

  actor.transformed = true;
  actor.resonanceTurns = 3;
  actor.sp = Math.min(actor.maxSp, actor.sp + 20);
  const title =
    actor.templateId === 'rowan'
      ? NAMES.heroes.rowan.resonanceTitle
      : NAMES.heroes.tamsin.resonanceTitle;
  const logText = `${actor.name} awakens ${title}! (3 powered turns + finisher unlocked!)`;
  pushLog(state, logText, 'resonance');

  return {
    actorId: actor.id,
    actionName: title,
    element: 'resonance',
    events: [{ targetId: actor.id, amount: 20, kind: 'sp', label: title }],
    logText,
    tone: 'resonance',
    didBreak: false,
    didResonance: true,
    isCombined: false,
    victory: false,
    defeat: false,
  };
}

export function executeSkill(
  state: BattleState,
  actorId: string,
  skillId: string,
  targetId: string | null,
  timingGrades: TimingGrade[] = [],
): BattleActionResult | null {
  const actor = getCombatant(state, actorId);
  const skill: SkillDef | undefined = SKILLS[skillId];
  if (!actor || !skill || !actor.alive) return null;
  if (skillBlockedReason(state, actor, skill)) return null;

  actor.sp = Math.max(0, actor.sp - skill.spCost);
  const events: DamageEvent[] = [];
  let didBreak = false;

  // Gain base Resonance
  const gradeResBonus = timingGrades.filter((g) => g === 'perfect').length * 6;
  if (skill.resonanceGain && skill.target !== 'ally_all') {
    gainResonance(actor, skill.resonanceGain + gradeResBonus);
  }

  // Ally targets (heal / buff / hasten)
  if (skill.target === 'ally_all' || skill.target === 'ally_single' || skill.target === 'self') {
    const targets =
      skill.target === 'ally_all'
        ? state.allies.filter((a) => a.alive)
        : [getCombatant(state, targetId) ?? actor];

    for (const t of targets) {
      if (skill.healHp) {
        const amt = Math.round(skill.healHp * (actor.transformed ? 1.25 : 1));
        t.hp = Math.min(t.maxHp, t.hp + amt);
        events.push({ targetId: t.id, amount: amt, kind: 'heal' });
      }
      if (skill.cleanseDebuffs) {
        t.statuses = t.statuses.filter((s) => s.id !== 'echo');
      }
      if (skill.applyStatus && skill.applyStatus.toTarget) {
        addStatus(t, { id: skill.applyStatus.id, turns: skill.applyStatus.turns, value: skill.applyStatus.value });
        events.push({
          targetId: t.id,
          amount: 0,
          kind: 'status',
          label: NAMES.statuses[skill.applyStatus.id],
        });
      }
      if (skill.speedAlly) {
        t.timelinePos = Math.max(0, t.timelinePos - skill.speedAlly);
      }
      if (skill.resonanceGain && skill.target === 'ally_all') {
        gainResonance(t, skill.resonanceGain);
      }
    }
    const logText = `${actor.name} uses ${skill.name}!`;
    pushLog(state, logText, skill.healHp ? 'heal' : 'good');
    actor.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(actor));
    state.turnNumber++;
    return {
      actorId: actor.id,
      actionName: skill.name,
      element: skill.element,
      events,
      logText,
      tone: skill.healHp ? 'heal' : 'good',
      didBreak: false,
      didResonance: false,
      isCombined: Boolean(skill.isCombined),
      victory: false,
      defeat: false,
    };
  }

  // Offensive targets
  const targets =
    skill.target === 'enemy_all'
      ? state.enemies.filter((e) => e.alive)
      : [getCombatant(state, targetId) ?? state.enemies.find((e) => e.alive)!].filter(Boolean);

  const mult = timingMultiplier(timingGrades);
  const atkBuff = hasStatus(actor, 'rallied') ? 1.3 : 1.0;
  const resBuff = actor.transformed ? 1.35 : 1.0;
  const twinBonus = skill.isCombined ? 1.25 : 1.0;
  let phaseChanged = false;
  let interrupted = false;

  for (const t of targets) {
    const isWeak = t.weaknesses.includes(skill.element);
    if (isWeak && !t.revealedWeaknesses.includes(skill.element)) {
      t.revealedWeaknesses.push(skill.element);
    }

    const raw =
      (actor.atk * atkBuff * resBuff * twinBonus * skill.power * mult - t.def * 0.48) *
      (isWeak ? 1.35 : 1.0) *
      (t.broken ? 1.5 : 1.0) *
      (0.95 + Math.random() * 0.1);
    const dmg = Math.max(8, Math.round(raw));
    t.hp = Math.max(0, t.hp - dmg);

    events.push({
      targetId: t.id,
      amount: dmg,
      kind: isWeak ? 'weak' : 'damage',
      label: isWeak ? 'WEAK!' : undefined,
      grade: timingGrades[timingGrades.length - 1],
    });

    // Discoverable Boss Trick: Bell or Fire interrupts Vesper's GREAT HUSH charge!
    let extraBreak = 0;
    if (t.isBoss && t.chargingTelegraph && (skill.element === 'bell' || skill.element === 'fire')) {
      t.chargingTelegraph = false;
      interrupted = true;
      extraBreak = 2;
      events.push({ targetId: t.id, amount: 0, kind: 'break', label: 'INTERRUPTED!' });
      pushLog(state, `${actor.name}'s ${skill.name} shatters ${t.name}'s Silence charge!`, 'break');
    }

    // Guard Break check on weakness, heavy break skill, or interrupt
    const breakDelta = (isWeak ? skill.breakPower : 0) + (skill.breakPower >= 2 ? 1 : 0) + extraBreak;
    if (t.hp > 0 && !t.broken && breakDelta > 0) {
      t.guard = Math.max(0, t.guard - breakDelta);
      if (t.guard === 0) {
        t.broken = true;
        t.chargingTelegraph = false;
        t.timelinePos += 62;
        didBreak = true;
        gainResonance(actor, 18);
        events.push({ targetId: t.id, amount: 0, kind: 'break', label: 'BREAK!' });
      }
    }

    // Boss Phase 2 Transformation at <= 50% HP
    if (t.isBoss && t.bossPhase === 1 && t.hp > 0 && t.hp <= t.maxHp * 0.5) {
      t.bossPhase = 2;
      t.atk += 10;
      t.speed += 3;
      t.guardMax = 8;
      t.guard = 8;
      t.broken = false;
      t.chargingTelegraph = false;
      t.turnsSinceCharge = 0;
      t.weaknesses = ['bell', 'fire'];
      t.revealedWeaknesses = [];
      phaseChanged = true;
      events.push({ targetId: t.id, amount: 0, kind: 'status', label: 'PHASE II!' });
      pushLog(state, `${t.name} fractures into Phase II — Embers bleed through the bronze!`, 'break');
    }

    if (skill.delayEnemy && t.hp > 0) {
      t.timelinePos += delayFor(t, skill.delayEnemy);
      t.delaysTaken = (t.delaysTaken ?? 0) + 1;
    }

    if (skill.applyStatus && skill.applyStatus.toTarget && t.hp > 0) {
      addStatus(t, { id: skill.applyStatus.id, turns: skill.applyStatus.turns, value: skill.applyStatus.value });
      events.push({ targetId: t.id, amount: 0, kind: 'status', label: NAMES.statuses[skill.applyStatus.id] });
    }

    if (t.hp <= 0) {
      t.alive = false;
      t.hp = 0;
      t.chargingTelegraph = false;
      events.push({ targetId: t.id, amount: 0, kind: 'status', defeated: true });
    }
  }

  const perfects = timingGrades.filter((g) => g === 'perfect').length;
  const logText = didBreak
    ? `${actor.name} uses ${skill.name} — GUARD BROKEN!`
    : `${actor.name} uses ${skill.name}${perfects > 0 ? ` (${perfects}× Perfect!)` : ''}!`;
  pushLog(state, logText, didBreak ? 'break' : 'good');

  actor.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(actor));
  state.turnNumber++;

  const victory = state.enemies.every((e) => !e.alive);
  if (victory) {
    state.phase = 'victory';
    state.activeActorId = null;
    grantVictoryRewards(state);
  }

  return {
    actorId: actor.id,
    actionName: skill.name,
    element: skill.element,
    events,
    logText,
    tone: didBreak ? 'break' : 'good',
    didBreak,
    didResonance: false,
    isCombined: Boolean(skill.isCombined),
    victory,
    defeat: false,
    phaseChanged,
    interrupted,
  };
}

export function executeItem(
  state: BattleState,
  actorId: string,
  itemId: string,
  targetId: string,
): BattleActionResult | null {
  const actor = getCombatant(state, actorId);
  const target = getCombatant(state, targetId);
  const item = ITEMS[itemId];
  if (!actor || !target || !item) return null;
  if ((state.inventory[itemId] ?? 0) <= 0) return null;
  if (!target.alive && !item.revives) return null;

  state.inventory[itemId] -= 1;
  const events: DamageEvent[] = [];

  if (!target.alive) {
    target.alive = true;
    target.hp = 0;
    target.statuses = [];
    target.timelinePos = TURN_THRESHOLD * 0.5;
    events.push({ targetId: target.id, amount: 0, kind: 'status', label: 'REVIVED' });
  }
  if (item.healHp) {
    target.hp = Math.min(target.maxHp, target.hp + item.healHp);
    events.push({ targetId: target.id, amount: item.healHp, kind: 'heal' });
  }
  if (item.healSp) {
    target.sp = Math.min(target.maxSp, target.sp + item.healSp);
    events.push({ targetId: target.id, amount: item.healSp, kind: 'sp', label: `+${item.healSp} SP` });
  }
  if (item.resonanceGain) {
    gainResonance(target, item.resonanceGain);
    events.push({ targetId: target.id, amount: item.resonanceGain, kind: 'status', label: `+${item.resonanceGain} RES` });
  }
  if (item.cleanse) {
    target.statuses = target.statuses.filter((s) => s.id !== 'echo');
  }

  const logText = `${actor.name} uses ${item.name} on ${target.name}.`;
  pushLog(state, logText, 'heal');
  actor.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(actor));
  state.turnNumber++;

  return {
    actorId: actor.id,
    actionName: item.name,
    element: 'item',
    events,
    logText,
    tone: 'heal',
    didBreak: false,
    didResonance: false,
    isCombined: false,
    victory: false,
    defeat: false,
  };
}

export function executeGuard(state: BattleState, actorId: string): BattleActionResult | null {
  const actor = getCombatant(state, actorId);
  if (!actor) return null;
  addStatus(actor, { id: 'braced', turns: 1 });
  actor.sp = Math.min(actor.maxSp, actor.sp + 12);
  gainResonance(actor, 16);
  const logText = `${actor.name} braces behind steel (+12 SP, +16 Resonance).`;
  pushLog(state, logText, 'neutral');
  actor.timelinePos += TURN_THRESHOLD * (16 / effectiveSpeed(actor));
  state.turnNumber++;
  return {
    actorId: actor.id,
    actionName: 'Guard',
    element: 'steel',
    events: [{ targetId: actor.id, amount: 12, kind: 'sp', label: 'BRACED' }],
    logText,
    tone: 'neutral',
    didBreak: false,
    didResonance: false,
    isCombined: false,
    victory: false,
    defeat: false,
  };
}

export function executeEnemyTurn(
  state: BattleState,
  enemyId: string,
  guardGrade: TimingGrade = 'miss',
): BattleActionResult | null {
  const enemy = getCombatant(state, enemyId);
  if (!enemy || !enemy.alive) return null;

  const livingAllies = state.allies.filter((a) => a.alive);
  if (livingAllies.length === 0) return null;

  // Boss Telegraph Logic: every few turns Vesper charges GREAT HUSH (can be interrupted by Bell/Fire!)
  if (enemy.isBoss && enemy.chargingTelegraph) {
    enemy.chargingTelegraph = false;
    const events: DamageEvent[] = [];
    for (const target of livingAllies) {
      const bracedMult = hasStatus(target, 'braced') ? 0.65 : 1.0;
      const timedGuardMult = guardGrade === 'perfect' ? 0.35 : guardGrade === 'good' ? 0.6 : 1.0;
      const raw = (enemy.atk * 1.48 - target.def * 0.45) * bracedMult * timedGuardMult;
      const dmg = Math.max(10, Math.round(raw));
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp <= 0) {
        target.alive = false;
        target.hp = 0;
      }
      events.push({ targetId: target.id, amount: dmg, kind: 'damage', grade: guardGrade });
      if (!target.alive) events.push({ targetId: target.id, amount: 0, kind: 'status', defeated: true });
    }
    const logText = `${enemy.name} unleashes GREAT HUSH across the belfry!`;
    pushLog(state, logText, 'warn');
    enemy.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(enemy));
    state.turnNumber++;
    const defeat = state.allies.every((a) => !a.alive);
    if (defeat) {
      state.phase = 'defeat';
      state.activeActorId = null;
    }
    return {
      actorId: enemy.id,
      actionName: NAMES.enemyMoves.greatHush,
      element: 'bell',
      events,
      logText,
      tone: 'warn',
      didBreak: false,
      didResonance: false,
      isCombined: false,
      victory: false,
      defeat,
    };
  }

  if (enemy.isBoss && (enemy.turnsSinceCharge ?? 0) >= BOSS_TURNS_BETWEEN_CHARGES) {
    enemy.chargingTelegraph = true;
    enemy.turnsSinceCharge = 0;
    const logText = `${enemy.name} gathers the Silence! Hit with Bell or Fire to INTERRUPT!`;
    pushLog(state, logText, 'warn');
    enemy.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(enemy));
    state.turnNumber++;
    return {
      actorId: enemy.id,
      actionName: `Charging ${NAMES.enemyMoves.greatHush} — Bell or Fire interrupts!`,
      element: 'bell',
      events: [{ targetId: enemy.id, amount: 0, kind: 'status', label: 'CHARGING!' }],
      logText,
      tone: 'warn',
      didBreak: false,
      didResonance: false,
      isCombined: false,
      victory: false,
      defeat: false,
    };
  }
  if (enemy.isBoss) enemy.turnsSinceCharge = (enemy.turnsSinceCharge ?? 0) + 1;

  const move = pickMove(enemy);
  const targets = move.hitsAll ? livingAllies : [livingAllies[Math.floor(Math.random() * livingAllies.length)]];
  const timedGuardMult = guardGrade === 'perfect' ? 0.35 : guardGrade === 'good' ? 0.6 : 1.0;
  const events: DamageEvent[] = [];

  for (const target of targets) {
    const bracedMult = hasStatus(target, 'braced') ? 0.65 : 1.0;
    const raw = (enemy.atk * move.power - target.def * 0.5) * bracedMult * timedGuardMult;
    const dmg = Math.max(6, Math.round(raw * (0.94 + Math.random() * 0.12)));
    target.hp = Math.max(0, target.hp - dmg);
    const label = guardGrade === 'perfect' ? 'PARRY!' : guardGrade === 'good' ? 'GUARD!' : undefined;
    events.push({ targetId: target.id, amount: dmg, kind: 'damage', label, grade: guardGrade });

    if (target.hp <= 0) {
      target.alive = false;
      events.push({ targetId: target.id, amount: 0, kind: 'status', defeated: true });
      continue;
    }
    // Timed guarding feeds Resonance, and a perfect guard shrugs off side effects
    gainResonance(target, guardGrade === 'perfect' ? 22 : guardGrade === 'good' ? 12 : 8);
    if (move.applyStatus && guardGrade !== 'perfect') {
      addStatus(target, { ...move.applyStatus });
      events.push({ targetId: target.id, amount: 0, kind: 'status', label: NAMES.statuses[move.applyStatus.id] });
    }
  }

  const logText = `${enemy.name} uses ${move.name}!`;
  pushLog(state, logText, guardGrade === 'perfect' ? 'good' : 'warn');

  enemy.timelinePos += TURN_THRESHOLD * (18 / effectiveSpeed(enemy));
  state.turnNumber++;

  const defeat = state.allies.every((a) => !a.alive);
  if (defeat) {
    state.phase = 'defeat';
    state.activeActorId = null;
  }

  return {
    actorId: enemy.id,
    actionName: move.name,
    element: 'bell',
    events,
    logText,
    tone: guardGrade === 'perfect' ? 'good' : 'warn',
    didBreak: false,
    didResonance: false,
    isCombined: false,
    victory: false,
    defeat,
  };
}

/** True when this enemy's next turn is a charge-up, which deals no damage and needs no guard prompt. */
export function isChargeTurn(enemy: CombatantState): boolean {
  return Boolean(
    enemy.isBoss && !enemy.chargingTelegraph && (enemy.turnsSinceCharge ?? 0) >= BOSS_TURNS_BETWEEN_CHARGES,
  );
}

function pickMove(enemy: CombatantState): EnemyMove {
  const moves = enemy.moves ?? [];
  const total = moves.reduce((n, m) => n + m.weight, 0);
  let roll = Math.random() * total;
  for (const m of moves) {
    roll -= m.weight;
    if (roll <= 0) return m;
  }
  return moves[moves.length - 1];
}

function grantVictoryRewards(state: BattleState): void {
  const xp = ENCOUNTERS[state.encounterId].xp;
  state.xpEarned = xp;
  state.levelUps = [];
  for (const hero of state.allies) {
    hero.xp += xp;
    while (hero.xp >= XP_PER_LEVEL) {
      hero.xp -= XP_PER_LEVEL;
      hero.level += 1;
      const id = hero.id as HeroId;
      const gain = HERO_GROWTH[id].gain;
      Object.assign(hero, statsForLevel(id, hero.level));
      // A level softens the walk to the next fight without erasing the last one
      hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * LEVEL_UP_RESTORE));
      hero.sp = Math.min(hero.maxSp, hero.sp + Math.round(hero.maxSp * LEVEL_UP_RESTORE));
      hero.alive = true;
      const up: LevelUpGain = {
        heroId: hero.id,
        heroName: hero.name,
        newLevel: hero.level,
        hpGain: gain.hp,
        spGain: gain.sp,
        atkGain: gain.atk,
        defGain: gain.def,
        spdGain: gain.speed,
      };
      state.levelUps.push(up);
    }
  }
  pushLog(state, `Victory! Gained ${xp} XP.`, 'good');
}
