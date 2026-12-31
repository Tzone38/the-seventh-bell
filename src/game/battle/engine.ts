import { NAMES } from '../../config/names';
import { ITEMS, SKILLS } from '../../data/skills';
import type {
  ActiveStatus,
  BattleActionResult,
  BattleState,
  CombatantState,
  DamageEvent,
  LevelUpGain,
  SkillDef,
  StatusId,
  TimingGrade,
} from './types';

const TURN_THRESHOLD = 100;

export function createInitialBattleState(firstStrikeBonus = false, isBoss = false): BattleState {
  const rowan: CombatantState = {
    id: 'rowan',
    templateId: 'rowan',
    name: NAMES.heroes.rowan.full,
    side: 'ally',
    level: isBoss ? 3 : 1,
    xp: 0,
    maxHp: isBoss ? 310 : 240,
    hp: isBoss ? 310 : 240,
    maxSp: isBoss ? 85 : 65,
    sp: isBoss ? 85 : 65,
    atk: isBoss ? 46 : 34,
    def: isBoss ? 20 : 16,
    speed: 18,
    resonance: isBoss ? 60 : 40,
    resonanceTurns: 0,
    transformed: false,
    guardMax: 0,
    guard: 0,
    broken: false,
    weaknesses: [],
    revealedWeaknesses: [],
    timelinePos: firstStrikeBonus ? 0 : 28,
    statuses: [],
    alive: true,
    portraitUrl: '/assets/sprites/rowan/portraits/neutral.png',
    atlasUrl: '/assets/sprites/rowan/battle.json',
    scale: 1.0,
  };

  const tamsin: CombatantState = {
    id: 'tamsin',
    templateId: 'tamsin',
    name: NAMES.heroes.tamsin.full,
    side: 'ally',
    level: isBoss ? 3 : 1,
    xp: 0,
    maxHp: isBoss ? 280 : 215,
    hp: isBoss ? 280 : 215,
    maxSp: isBoss ? 90 : 70,
    sp: isBoss ? 90 : 70,
    atk: isBoss ? 50 : 38,
    def: isBoss ? 18 : 14,
    speed: 21,
    resonance: isBoss ? 55 : 35,
    resonanceTurns: 0,
    transformed: false,
    guardMax: 0,
    guard: 0,
    broken: false,
    weaknesses: [],
    revealedWeaknesses: [],
    timelinePos: firstStrikeBonus ? 14 : 18,
    statuses: [],
    alive: true,
    portraitUrl: '/assets/sprites/tamsin/portraits/neutral.png',
    atlasUrl: '/assets/sprites/tamsin/battle.json',
    scale: 1.0,
  };

  const enemies: CombatantState[] = isBoss
    ? [
        {
          id: 'boss_vesper',
          templateId: 'boss_vesper',
          name: NAMES.enemies.boss,
          side: 'enemy',
          level: 5,
          xp: 0,
          maxHp: 920,
          hp: 920,
          maxSp: 0,
          sp: 0,
          atk: 42,
          def: 15,
          speed: 14,
          resonance: 0,
          resonanceTurns: 0,
          transformed: false,
          guardMax: 4,
          guard: 4,
          broken: false,
          weaknesses: ['bell', 'pierce'],
          revealedWeaknesses: [],
          timelinePos: 62,
          statuses: [],
          alive: true,
          portraitUrl: '/assets/sprites/mire_clapper/battle.png',
          atlasUrl: '/assets/sprites/mire_clapper/battle.json',
          scale: 1.56,
          tintHex: '#b8c4e0',
          isBoss: true,
          bossPhase: 1,
          chargingTelegraph: false,
        },
      ]
    : [
        {
          id: 'enemy_mire_1',
          templateId: 'mire_clapper',
          name: NAMES.enemies.mireClapper,
          side: 'enemy',
          level: 1,
          xp: 0,
          maxHp: 210,
          hp: 210,
          maxSp: 0,
          sp: 0,
          atk: 30,
          def: 10,
          speed: 13,
          resonance: 0,
          resonanceTurns: 0,
          transformed: false,
          guardMax: 3,
          guard: 3,
          broken: false,
          weaknesses: ['bell', 'fire'],
          revealedWeaknesses: [],
          timelinePos: firstStrikeBonus ? 78 : 54,
          statuses: [],
          alive: true,
          portraitUrl: '/assets/sprites/mire_clapper/battle.png',
          atlasUrl: '/assets/sprites/mire_clapper/battle.json',
          scale: 1.0,
        },
        {
          id: 'enemy_mire_2',
          templateId: 'mire_clapper_elite',
          name: NAMES.enemies.mireClapperElite,
          side: 'enemy',
          level: 2,
          xp: 0,
          maxHp: 265,
          hp: 265,
          maxSp: 0,
          sp: 0,
          atk: 34,
          def: 12,
          speed: 11,
          resonance: 0,
          resonanceTurns: 0,
          transformed: false,
          guardMax: 4,
          guard: 4,
          broken: false,
          weaknesses: ['pierce', 'bell'],
          revealedWeaknesses: [],
          timelinePos: firstStrikeBonus ? 96 : 68,
          statuses: [],
          alive: true,
          portraitUrl: '/assets/sprites/mire_clapper/battle.png',
          atlasUrl: '/assets/sprites/mire_clapper/battle.json',
          scale: 1.12,
          tintHex: '#a6b9e0',
        },
      ];

  const inventory: Record<string, number> = {};
  for (const item of Object.values(ITEMS)) {
    inventory[item.id] = isBoss ? item.initialCount + 2 : item.initialCount;
  }

  const state: BattleState = {
    phase: 'command',
    turnNumber: 1,
    allies: [rowan, tamsin],
    enemies,
    activeActorId: null,
    inventory,
    log: [
      {
        id: 1,
        text: isBoss
          ? `${NAMES.enemies.boss} descends from the cracked spire! Watch for its Silence charge.`
          : firstStrikeBonus
            ? `Pre-emptive strike! ${rowan.name} & ${tamsin.name} seize the first turn.`
            : `The Hush thickens over ${NAMES.places.town}. Two bell-constructs bar the quay!`,
        tone: isBoss ? 'warn' : firstStrikeBonus ? 'good' : 'neutral',
      },
    ],
    nextLogId: 2,
    timingEnabled: true,
    speedMultiplier: 1,
    xpEarned: 0,
    levelUps: [],
    firstStrikeBonus,
  };

  advanceToNextActor(state);
  return state;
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
  if (actor.sp < skill.spCost) return null;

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
    if (t.alive && !t.broken && breakDelta > 0) {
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
      t.atk += 12;
      t.speed += 3;
      t.guardMax = 5;
      t.guard = 5;
      t.broken = false;
      t.weaknesses = ['bell', 'fire'];
      t.revealedWeaknesses = [];
      t.tintHex = '#f08070';
      phaseChanged = true;
      events.push({ targetId: t.id, amount: 0, kind: 'status', label: 'PHASE II!' });
      pushLog(state, `⚠ ${t.name} fractures into Phase II — Embers bleed through the bronze!`, 'break');
    }

    if (skill.delayEnemy && t.alive) {
      t.timelinePos += skill.delayEnemy;
    }

    if (skill.applyStatus && skill.applyStatus.toTarget && t.alive) {
      addStatus(t, { id: skill.applyStatus.id, turns: skill.applyStatus.turns, value: skill.applyStatus.value });
      events.push({ targetId: t.id, amount: 0, kind: 'status', label: NAMES.statuses[skill.applyStatus.id] });
    }

    if (t.hp <= 0) {
      t.alive = false;
      t.hp = 0;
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

  state.inventory[itemId] -= 1;
  const events: DamageEvent[] = [];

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
      events.push({ targetId: target.id, amount: dmg, kind: 'damage', label: 'GREAT HUSH!', grade: guardGrade });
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
      actionName: 'GREAT HUSH',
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

  if (enemy.isBoss && !enemy.broken && state.turnNumber % 3 === 0) {
    enemy.chargingTelegraph = true;
    const logText = `⚠ ${enemy.name} gathers the Silence! Hit with Bell or Fire to INTERRUPT!`;
    pushLog(state, logText, 'warn');
    enemy.timelinePos += TURN_THRESHOLD * (16 / effectiveSpeed(enemy));
    state.turnNumber++;
    return {
      actorId: enemy.id,
      actionName: '⚠ Charging GREAT HUSH (Bell/Fire interrupts!)',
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

  const isHeavy = state.turnNumber % 3 === 0;
  const target = livingAllies[Math.floor(Math.random() * livingAllies.length)];
  const bracedMult = hasStatus(target, 'braced') ? 0.65 : 1.0;
  const timedGuardMult = guardGrade === 'perfect' ? 0.35 : guardGrade === 'good' ? 0.6 : 1.0;

  const raw = (enemy.atk * (isHeavy ? 1.28 : 1.0) - target.def * 0.5) * bracedMult * timedGuardMult;
  const dmg = Math.max(6, Math.round(raw * (0.94 + Math.random() * 0.12)));

  target.hp = Math.max(0, target.hp - dmg);
  if (target.hp <= 0) {
    target.alive = false;
    target.hp = 0;
  }

  // Reward timed guarding with Resonance!
  if (guardGrade === 'perfect') gainResonance(target, 22);
  else if (guardGrade === 'good') gainResonance(target, 12);
  else gainResonance(target, 8);

  const label =
    guardGrade === 'perfect' ? 'PARRY!' : guardGrade === 'good' ? 'GUARD!' : isHeavy ? 'TOLL SLAM' : undefined;
  const logText = `${enemy.name} strikes ${target.name} for ${dmg}${guardGrade !== 'miss' ? ` (${label})` : ''}!`;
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
    actionName: isHeavy ? 'Cracked Clapper' : 'Bronze Slam',
    element: 'bell',
    events: [{ targetId: target.id, amount: dmg, kind: 'damage', label, grade: guardGrade }],
    logText,
    tone: guardGrade === 'perfect' ? 'good' : 'warn',
    didBreak: false,
    didResonance: false,
    isCombined: false,
    victory: false,
    defeat,
  };
}

function grantVictoryRewards(state: BattleState): void {
  const xp = 120;
  state.xpEarned = xp;
  state.levelUps = [];
  for (const hero of state.allies) {
    hero.xp += xp;
    if (hero.xp >= 100) {
      hero.xp -= 100;
      hero.level += 1;
      const gain: LevelUpGain = {
        heroId: hero.id,
        heroName: hero.name,
        newLevel: hero.level,
        hpGain: hero.templateId === 'rowan' ? 32 : 26,
        spGain: 10,
        atkGain: hero.templateId === 'rowan' ? 5 : 6,
        defGain: hero.templateId === 'rowan' ? 4 : 3,
        spdGain: 2,
      };
      hero.maxHp += gain.hpGain;
      hero.hp = hero.maxHp;
      hero.maxSp += gain.spGain;
      hero.sp = hero.maxSp;
      hero.atk += gain.atkGain;
      hero.def += gain.defGain;
      hero.speed += gain.spdGain;
      state.levelUps.push(gain);
    }
  }
  pushLog(state, `Victory! Gained ${xp} XP.`, 'good');
}
