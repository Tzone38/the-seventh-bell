/**
 * Plays the whole demo's battles thousands of times with three kinds of player and prints win rates and length.
 * Usage: npm run balance
 */
import { advanceToNextActor, createInitialBattleState, executeEnemyTurn, executeItem, executeGuard, executeSkill, extractParty, skillBlockedReason, tickStartOfTurn, triggerResonance } from '../src/game/battle/engine';
import type { BattleState, CombatantState, EncounterId, TimingGrade } from '../src/game/battle/types';
import { createParty, restParty } from '../src/game/party';
import { SKILLS } from '../src/data/skills';

interface Player { name: string; hit: () => TimingGrade; smart: boolean; rest: boolean; shop: boolean }
const roll = (p: number, g: number): TimingGrade => { const r = Math.random(); return r < p ? 'perfect' : r < p + g ? 'good' : 'miss'; };
const PLAYERS: Player[] = [
  { name: 'newcomer (misses, mashes attack)', hit: () => roll(0.05, 0.3), smart: false, rest: false, shop: false },
  { name: 'typical', hit: () => roll(0.25, 0.45), smart: true, rest: true, shop: true },
  { name: 'timed hits off', hit: () => 'good', smart: true, rest: true, shop: false },
  { name: 'expert', hit: () => roll(0.7, 0.25), smart: true, rest: true, shop: true },
];
const ROUTE: EncounterId[] = ['moths', 'hound_moth', 'mire_hound', 'carillon', 'belfry', 'boss'];

function act(st: BattleState, me: CombatantState, p: Player): void {
  const grades = (id: string) => Array.from({ length: SKILLS[id].timedHits }, p.hit);
  const foes = st.enemies.filter((e) => e.alive).sort((a, b) => a.hp - b.hp);
  const down = st.allies.find((a) => !a.alive);
  const weakest = st.allies.filter((a) => a.alive).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const can = (id: string) => skillBlockedReason(st, me, SKILLS[id]) === null;
  if (down && st.inventory.amber_draught > 0) return void executeItem(st, me.id, 'amber_draught', down.id);
  if (weakest.hp / weakest.maxHp < (p.smart ? 0.4 : 0.25)) {
    if (p.smart && me.templateId === 'rowan' && can('resonance_mend')) return void executeSkill(st, me.id, 'resonance_mend', null);
    if (st.inventory.amber_draught > 0) return void executeItem(st, me.id, 'amber_draught', weakest.id);
  }
  if (me.resonance >= 100 && !me.transformed) triggerResonance(st, me.id);
  const charging = foes[0].chargingTelegraph;
  const basic = me.templateId === 'rowan' ? 'ringing_cut' : 'lance_thrust';
  let pick = basic;
  if (me.transformed && me.resonanceTurns === 1) pick = me.templateId === 'rowan' ? 'sovereign_peal' : Object.values(SKILLS).find((s) => s.owner === 'tamsin' && s.resonanceOnly)!.id;
  else if (p.smart) {
    if (charging && me.templateId === 'rowan') pick = can('bellstep') ? 'bellstep' : basic;
    else if (charging && me.templateId === 'tamsin' && me.sp < 20) return void executeGuard(st, me.id);
    else if (me.templateId === 'rowan' && me.sp > 34 && foes[0].weaknesses.includes('bell') && can('toll_of_iron')) pick = 'toll_of_iron';
    else if (me.templateId === 'tamsin' && foes.length > 1 && can('ashveil_sweep')) pick = 'ashveil_sweep';
    else if (me.templateId === 'tamsin' && can('pinning_lunge')) pick = 'pinning_lunge';
  } else if (Math.random() < 0.3) pick = me.templateId === 'rowan' ? 'toll_of_iron' : 'pinning_lunge';
  if (!executeSkill(st, me.id, pick, foes[0].id, grades(pick))) executeSkill(st, me.id, basic, foes[0].id, grades(basic));
}

const N = 1500;
for (const p of PLAYERS) {
  const wins: Record<string, number> = {}; const tries: Record<string, number> = {}; const turns: Record<string, number> = {}; const hpLeft: Record<string, number> = {};
  const levels: number[] = []; let draughts = 0;
  for (let n = 0; n < N; n++) {
    let party = createParty(1);
    let inv: Record<string, number> = { amber_draught: 3 + 1 + (p.shop ? 2 : 0), resin_tonic: 2, tuning_fork: 1 };
    for (const id of ROUTE) {
      if (id === 'boss') { restParty(party); levels.push(party.rowan.level); }        // the Quiet Moment rests the party
      else if (p.rest && id === 'mire_hound') restParty(party);
      const st = createInitialBattleState({ encounterId: id, party, inventory: inv });
      tries[id] = (tries[id] ?? 0) + 1;
      let guard = 0; let low = 1;
      while (st.phase !== 'victory' && st.phase !== 'defeat' && guard++ < 400) {
        const c = [...st.allies, ...st.enemies].find((x) => x.id === st.activeActorId)!;
        const broken = c.broken;
        tickStartOfTurn(st, c);
        if (!broken) { if (c.side === 'ally') act(st, c, p); else { executeEnemyTurn(st, c.id, p.hit()); low = Math.min(low, st.allies.reduce((a, x) => a + x.hp / x.maxHp, 0) / 2); } turns[id] = (turns[id] ?? 0) + 1; }
        if ((st.phase as string) !== 'victory') advanceToNextActor(st);
      }
      if (st.phase === 'victory') {
        wins[id] = (wins[id] ?? 0) + 1; party = extractParty(st); inv = st.inventory;
        hpLeft[id] = (hpLeft[id] ?? 0) + low;
      } else { restParty(party); }
    }
    draughts += inv.amber_draught;
  }
  console.log(`\n${p.name}  (draughts left ${(draughts / N).toFixed(1)}, level at boss ${(levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1)})`);
  for (const id of ROUTE) console.log(`  ${id.padEnd(11)} win ${((100 * (wins[id] ?? 0)) / tries[id]).toFixed(0).padStart(3)}%  turns ${(turns[id] / tries[id]).toFixed(1).padStart(5)}  lowest party hp ${((100 * (hpLeft[id] ?? 0)) / (wins[id] || 1)).toFixed(0)}%`);
}
