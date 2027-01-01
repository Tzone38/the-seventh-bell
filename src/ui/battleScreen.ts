import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { ITEMS, SKILLS, getHeroSkills } from '../data/skills';
import { ENCOUNTERS } from '../data/encounters';
import { loadSettings, saveSettings } from '../game/settings';
import type { PartyState } from '../game/types';
import {
  advanceToNextActor,
  createInitialBattleState,
  delayFor,
  executeEnemyTurn,
  executeGuard,
  executeItem,
  executeSkill,
  extractParty,
  getCombatant,
  isChargeTurn,
  predictTurnOrder,
  skillBlockedReason,
  tickStartOfTurn,
  triggerResonance,
} from '../game/battle/engine';
import type { BattleActionResult, BattleState, ElementType, EncounterId, TimingGrade } from '../game/battle/types';
import { BattleStage, type BattleSetting } from '../render/battleStage';
import { icon } from './icons';
import { attachMenuNav } from './menuNav';

const ELEMENT_LABEL: Record<ElementType, string> = {
  steel: 'Steel',
  pierce: 'Pierce',
  bell: 'Bell',
  fire: 'Fire',
};

const ELEMENT_COLOR: Record<ElementType, string> = {
  steel: '#cdd9ef',
  pierce: '#7ce0c3',
  bell: '#f4c86a',
  fire: '#ff8a4c',
};

/** What the battle hands back to the world when it ends. */
export interface BattleOutcome {
  result: 'victory' | 'defeat' | 'fled';
  party: PartyState;
  inventory: Record<string, number>;
  seconds: number;
}

export interface BattleMountOptions {
  encounterId: EncounterId;
  party: PartyState;
  inventory: Record<string, number>;
  firstStrikeBonus?: boolean;
  exitLabel?: string;
  setting?: BattleSetting;
  /** Aborted when the app navigates away; the screen tears itself down. */
  signal: AbortSignal;
  onExit: (outcome: BattleOutcome) => void;
  onRetry: () => void;
}

export async function mountBattleScreen(container: HTMLElement, options: BattleMountOptions): Promise<void> {
  const { signal } = options;
  const settings = loadSettings();
  const state: BattleState = createInitialBattleState(options);
  const isBoss = state.enemies.some((e) => e.isBoss);
  const startedAt = performance.now();
  state.timingEnabled = settings.timingEnabled;

  container.innerHTML = `
    <div class="battle-root">
      <canvas class="scene-canvas" id="battle-canvas"></canvas>

      <div class="battle-top-bar">
        <div class="timeline-strip" id="timeline-strip"></div>
        <div class="battle-controls-top">
          <button class="btn btn-icon" id="btn-timing"></button>
          <button class="btn btn-icon" id="btn-speed" aria-label="Battle speed">1×</button>
          <button class="btn btn-icon" id="btn-mute"></button>
          ${isBoss ? '' : `<button class="btn btn-icon" id="btn-flee" aria-label="Flee">${icon('flee')}<span class="btn-text">Flee</span></button>`}
        </div>
      </div>

      <div class="battle-banner" id="battle-banner"></div>
      <div class="battle-float-layer" id="float-layer"></div>
      <div class="enemy-plates-layer" id="enemy-plates"></div>

      <!-- Timed Attack Chain / Guard Ring Overlay -->
      <div class="timing-overlay hidden" id="timing-overlay">
        <div class="timing-label" id="timing-label"></div>
        <div class="timing-ring-wrap">
          <div class="timing-target-ring"></div>
          <div class="timing-shrink-ring" id="timing-shrink-ring"></div>
        </div>
        <div class="timing-hits" id="timing-hits"></div>
      </div>

      <!-- Bottom HUD: Party Cards + Command Drawer -->
      <div class="battle-bottom">
        <div class="party-panel" id="party-panel"></div>
        <div class="command-panel" id="command-panel"></div>
      </div>

      <!-- Victory / Defeat Overlay -->
      <div class="battle-result-overlay hidden" id="result-overlay"></div>
    </div>
  `;

  const canvas = container.querySelector('#battle-canvas') as HTMLCanvasElement;
  const stage = new BattleStage(canvas, options.setting ?? (isBoss ? 'belfry' : 'bridge'));
  signal.addEventListener('abort', () => stage.dispose());
  await stage.populateCombatants(state.allies, state.enemies);
  if (signal.aborted) return;
  stage.startLoop();
  soundEngine.playTheme(isBoss ? 'boss' : 'battle');

  // Elements
  const timelineEl = container.querySelector('#timeline-strip')!;
  const topBarEl = container.querySelector('.battle-top-bar') as HTMLElement;
  const bottomEl = container.querySelector('.battle-bottom') as HTMLElement;
  const enemyPlatesEl = container.querySelector('#enemy-plates')!;
  const partyPanelEl = container.querySelector('#party-panel')!;
  const cmdPanelEl = container.querySelector('#command-panel') as HTMLElement;
  const floatLayerEl = container.querySelector('#float-layer')!;
  const bannerEl = container.querySelector('#battle-banner') as HTMLElement;
  const resultOverlayEl = container.querySelector('#result-overlay') as HTMLElement;
  const timingOverlay = container.querySelector('#timing-overlay') as HTMLElement;
  const timingLabel = container.querySelector('#timing-label') as HTMLElement;
  const timingRing = container.querySelector('#timing-shrink-ring') as HTMLElement;
  const timingHitsEl = container.querySelector('#timing-hits') as HTMLElement;

  const btnTiming = container.querySelector('#btn-timing') as HTMLButtonElement;
  const btnSpeed = container.querySelector('#btn-speed') as HTMLButtonElement;
  const btnMute = container.querySelector('#btn-mute') as HTMLButtonElement;

  let subMenu: 'root' | 'skills' | 'items' | 'target' = 'root';
  let pendingItem: string | null = null;
  let selectedTargetId: string | null = state.enemies[0]?.id ?? null;
  let hoveredDelay = 0;
  const previewDelay = (base = 0) => {
    const target = selectedTargetId ? getCombatant(state, selectedTargetId) : undefined;
    return target && base ? delayFor(target, base) : 0;
  };

  const renderToggles = () => {
    btnTiming.innerHTML = `${icon('timing')}<span class="btn-text">Timed ${state.timingEnabled ? 'on' : 'off'}</span>`;
    btnTiming.classList.toggle('active', state.timingEnabled);
    btnTiming.setAttribute('aria-label', `Timed hits ${state.timingEnabled ? 'on' : 'off'}`);
    btnSpeed.textContent = `${state.speedMultiplier}×`;
    btnSpeed.classList.toggle('active', state.speedMultiplier === 2);
    btnMute.innerHTML = icon(soundEngine.isMuted() ? 'mute' : 'sound');
    btnMute.setAttribute('aria-label', soundEngine.isMuted() ? 'Unmute' : 'Mute');
  };
  state.speedMultiplier = settings.battleSpeed;
  renderToggles();

  btnTiming.onclick = () => {
    state.timingEnabled = !state.timingEnabled;
    settings.timingEnabled = state.timingEnabled;
    saveSettings(settings);
    soundEngine.playMenuClick();
    renderToggles();
  };
  btnSpeed.onclick = () => {
    state.speedMultiplier = state.speedMultiplier === 1 ? 2 : 1;
    settings.battleSpeed = state.speedMultiplier;
    saveSettings(settings);
    soundEngine.playMenuClick();
    renderToggles();
  };
  btnMute.onclick = () => {
    soundEngine.setMuted(!soundEngine.isMuted());
    renderToggles();
  };
  container.querySelector('#btn-flee')?.addEventListener('click', () => {
    if (state.phase !== 'command') return;
    soundEngine.playMenuClick();
    leave('fled');
  });

  function leave(result: BattleOutcome['result']): void {
    options.onExit({
      result,
      party: extractParty(state),
      inventory: { ...state.inventory },
      seconds: (performance.now() - startedAt) / 1000,
    });
  }

  function scaledMs(ms: number): number {
    return Math.round(ms / state.speedMultiplier);
  }

  function wait(ms: number): Promise<void> {
    // Never resolves once the screen is torn down, which stops any turn in progress
    return new Promise((r) => window.setTimeout(() => !signal.aborted && r(), scaledMs(ms)));
  }

  function showBanner(text: string, tone: 'neutral' | 'resonance' | 'break' | 'warn' = 'neutral'): void {
    bannerEl.textContent = text;
    bannerEl.className = `battle-banner visible tone-${tone}`;
  }

  function hideBanner(): void {
    bannerEl.className = 'battle-banner';
  }

  function spawnFloatText(targetId: string, text: string, kind: string): void {
    const pt = stage.projectToScreen(targetId, kind === 'break' ? 0.95 : 0.78);
    const el = document.createElement('div');
    el.className = `dmg-float dmg-${kind}`;
    el.textContent = text;
    el.style.left = `${pt.x + (Math.random() - 0.5) * 34}px`;
    el.style.top = `${Math.max(70, pt.y)}px`;
    floatLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 1100);
  }

  function renderTimeline(): void {
    const order = predictTurnOrder(
      state,
      7,
      hoveredDelay > 0 ? selectedTargetId ?? undefined : undefined,
      hoveredDelay,
    );
    timelineEl.innerHTML = `<span class="timeline-title">TURN ORDER</span>`;
    order.forEach((id, idx) => {
      const c = getCombatant(state, id);
      if (!c) return;
      const chip = document.createElement('div');
      chip.className = `timeline-chip ${c.side}${idx === 0 ? ' current' : ''}${c.broken ? ' broken' : ''}`;
      chip.innerHTML = `<span>${c.name.split(' ')[0].replace(/,$/, '')}</span>`;
      timelineEl.appendChild(chip);
    });
  }

  const plates = new Map<string, HTMLElement>();

  function selectTarget(id: string): void {
    if (id === selectedTargetId) return;
    selectedTargetId = id;
    soundEngine.playMenuClick();
    renderAll();
  }

  function renderEnemyPlates(): void {
    for (const e of state.enemies) {
      let plate = plates.get(e.id);
      if (!e.alive) {
        plate?.remove();
        plates.delete(e.id);
        continue;
      }
      if (!plate) {
        plate = document.createElement('div');
        plate.addEventListener('click', () => selectTarget(e.id));
        enemyPlatesEl.appendChild(plate);
        plates.set(e.id, plate);
      }
      plate.className = `enemy-plate${e.id === selectedTargetId ? ' selected' : ''}${e.broken ? ' is-broken' : ''}${e.isBoss ? ' boss' : ''}`;
      const pct = Math.max(0, (e.hp / e.maxHp) * 100);
      const weakHtml = e.weaknesses
        .map((w) => {
          const rev = e.revealedWeaknesses.includes(w);
          return `<span class="weak-pip ${rev ? 'revealed' : ''}" style="${rev ? `border-color:${ELEMENT_COLOR[w]};color:${ELEMENT_COLOR[w]}` : ''}">${rev ? ELEMENT_LABEL[w] : '?'}</span>`;
        })
        .join('');
      const tags = [
        e.isBoss && e.bossPhase === 2 ? '<span class="plate-tag phase">Phase II</span>' : '',
        e.chargingTelegraph ? '<span class="plate-tag charge">Charging</span>' : '',
        e.broken ? '<span class="plate-tag">Broken</span>' : '',
      ].join('');
      plate.innerHTML = `
        <div class="enemy-plate-name"><span>${e.name}</span>${tags}</div>
        <div class="enemy-hp-bar"><div class="enemy-hp-fill" style="width:${pct}%"></div></div>
        <div class="enemy-meta-row">
          <span class="guard-badge">${icon('shield')}${e.guard}/${e.guardMax}</span>
          <div class="weak-list">${weakHtml}</div>
        </div>
      `;
    }
    positionPlates();
  }

  /** Keep plates above their enemies, inside the screen, and off each other. */
  function positionPlates(): void {
    const top = topBarEl.offsetTop + topBarEl.offsetHeight + 4;
    const placed: Array<{ plate: HTMLElement; left: number; y: number; w: number }> = [];
    for (const [id, plate] of plates) {
      const pt = stage.projectToScreen(id, 0.97);
      const w = plate.offsetWidth;
      if (plate.classList.contains('boss')) {
        // The boss bar sits in the top row when there's room, clear of its head
        const gapL = timelineEl.getBoundingClientRect().right;
        const gapR = btnTiming.getBoundingClientRect().left;
        const fits = gapR - gapL > w + 16;
        const x = fits ? (gapL + gapR - w) / 2 : window.innerWidth - w - 8;
        plate.style.transform = `translate(${Math.round(x)}px, ${fits ? topBarEl.offsetTop : top}px)`;
        continue;
      }
      placed.push({ plate, left: pt.x - w / 2, y: Math.max(top, pt.y - plate.offsetHeight), w });
    }
    // Push overlapping plates right, then pull the row back in from the screen edge
    let edge = 8;
    for (const p of placed) {
      p.left = Math.max(edge, p.left);
      edge = p.left + p.w + 6;
    }
    edge = window.innerWidth - 8;
    for (const p of [...placed].reverse()) {
      p.left = Math.min(edge - p.w, p.left);
      edge = p.left - 6;
      p.plate.style.transform = `translate(${Math.round(p.left)}px, ${Math.round(p.y)}px)`;
    }
  }

  function moodFor(a: BattleState['allies'][number]): string {
    if (state.phase === 'victory') return 'happy';
    if (!a.alive || a.hp < a.maxHp * 0.3) return 'hurt';
    if (a.transformed) return 'determined';
    return a.hp < a.maxHp * 0.55 ? 'worried' : 'neutral';
  }

  function renderParty(): void {
    partyPanelEl.innerHTML = '';
    for (const a of state.allies) {
      const active = a.id === state.activeActorId;
      const hpPct = Math.max(0, (a.hp / a.maxHp) * 100);
      const spPct = Math.max(0, (a.sp / a.maxSp) * 100);
      const resPct = Math.max(0, a.resonance);
      const card = document.createElement('div');
      card.className = `hero-card${active ? ' active' : ''}${a.transformed ? ' transformed' : ''}${!a.alive ? ' ko' : ''}`;
      const statusHtml = a.statuses
        .map((s) => `<span class="status-pill">${NAMES.statuses[s.id]}</span>`)
        .join('');
      card.innerHTML = `
        <img src="./assets/sprites/${a.id}/portraits/${moodFor(a)}.png" alt="${a.name}" class="hero-portrait" />
        <div class="hero-stats">
          <div class="hero-top">
            <span class="hero-name">${a.name}</span>
            <span class="hero-lv">Lv.${a.level}</span>
          </div>
          <div class="stat-bar"><span>HP</span><div class="bar-track"><div class="bar-fill hp" style="width:${hpPct}%"></div></div><strong>${a.hp}</strong></div>
          <div class="stat-bar"><span>SP</span><div class="bar-track"><div class="bar-fill sp" style="width:${spPct}%"></div></div><strong>${a.sp}</strong></div>
          <div class="stat-bar"><span>RS</span><div class="bar-track"><div class="bar-fill res" style="width:${resPct}%"></div></div><strong>${a.transformed ? `${a.resonanceTurns}T` : `${a.resonance}%`}</strong></div>
          ${statusHtml ? `<div class="status-row">${statusHtml}</div>` : ''}
        </div>
      `;
      partyPanelEl.appendChild(card);
    }
  }

  function renderCommands(): void {
    cmdPanelEl.innerHTML = '';
    cmdPanelEl.classList.toggle('is-list', subMenu !== 'root' && state.phase === 'command');
    const actor = getCombatant(state, state.activeActorId);
    if (state.phase !== 'command' || !actor || actor.side !== 'ally') {
      cmdPanelEl.innerHTML = `<div class="cmd-wait">${state.log[0]?.text ?? ''}</div>`;
      return;
    }

    if (subMenu === 'root') {
      const canRes = actor.resonance >= 100 && !actor.transformed;
      const basicSkill = actor.templateId === 'rowan' ? 'ringing_cut' : 'lance_thrust';
      cmdPanelEl.innerHTML = `
        <div class="cmd-header"><span>${actor.name}</span><span class="cmd-hint">${state.log[0]?.text ?? ''}</span></div>
        <div class="cmd-grid">
          <button class="cmd-btn primary" data-cmd="attack">${icon('sword')}Attack</button>
          <button class="cmd-btn" data-cmd="skills">${icon('spark')}Skills</button>
          <button class="cmd-btn" data-cmd="guard">${icon('shield')}Guard</button>
          <button class="cmd-btn" data-cmd="items">${icon('bag')}Items</button>
          ${canRes ? `<button class="cmd-btn resonance" data-cmd="resonance">${icon('bell')}Awaken ${NAMES.concepts.meter}</button>` : ''}
        </div>
      `;
      cmdPanelEl.querySelector('[data-cmd="attack"]')?.addEventListener('click', () => {
        soundEngine.playMenuClick();
        void runPlayerSkill(basicSkill);
      });
      cmdPanelEl.querySelector('[data-cmd="skills"]')?.addEventListener('click', () => {
        soundEngine.playMenuClick();
        subMenu = 'skills';
        renderCommands();
      });
      cmdPanelEl.querySelector('[data-cmd="guard"]')?.addEventListener('click', () => {
        soundEngine.playMenuClick();
        void runPlayerGuard();
      });
      cmdPanelEl.querySelector('[data-cmd="items"]')?.addEventListener('click', () => {
        soundEngine.playMenuClick();
        subMenu = 'items';
        renderCommands();
      });
      cmdPanelEl.querySelector('[data-cmd="resonance"]')?.addEventListener('click', () => {
        void runResonance(actor.id);
      });
      menuNav.focusFirst();
      return;
    }

    if (subMenu === 'skills') {
      const skills = getHeroSkills(actor.templateId, actor.transformed);
      const header = document.createElement('div');
      header.className = 'cmd-header';
      header.innerHTML = `<span>${actor.name} — Skills</span><button class="btn" id="btn-back">Back</button>`;
      cmdPanelEl.appendChild(header);
      header.querySelector('#btn-back')!.addEventListener('click', () => {
        goBack();
      });

      const list = document.createElement('div');
      list.className = 'skill-list';
      for (const s of skills) {
        const blocked = skillBlockedReason(state, actor, s);
        const btn = document.createElement('button');
        btn.className = `skill-row${s.isCombined ? ' combined' : ''}${s.resonanceOnly ? ' finisher' : ''}`;
        btn.disabled = blocked !== null;
        btn.innerHTML = `
          <div>
            <strong>${s.name}</strong>
            <span class="skill-el" style="color:${ELEMENT_COLOR[s.element]}">${ELEMENT_LABEL[s.element]}</span>
            <div class="skill-desc">${blocked ?? s.description}</div>
          </div>
          <span class="skill-cost">${s.spCost > 0 ? `${s.spCost} SP` : 'FREE'}</span>
        `;
        btn.onmouseenter = () => {
          hoveredDelay = previewDelay(s.delayEnemy);
          renderTimeline();
        };
        btn.onfocus = () => {
          hoveredDelay = previewDelay(s.delayEnemy);
          renderTimeline();
        };
        btn.onblur = () => {
          hoveredDelay = 0;
          renderTimeline();
        };
        btn.onmouseleave = () => {
          hoveredDelay = 0;
          renderTimeline();
        };
        btn.onclick = () => {
          hoveredDelay = 0;
          soundEngine.playMenuClick();
          void runPlayerSkill(s.id);
        };
        list.appendChild(btn);
      }
      cmdPanelEl.appendChild(list);
      menuNav.focusFirst();
      return;
    }

    if (subMenu === 'target' && pendingItem) {
      const item = ITEMS[pendingItem];
      cmdPanelEl.innerHTML = `<div class="cmd-header"><span>Use ${item.name} on…</span><button class="btn" id="btn-back">Back</button></div><div class="cmd-grid"></div>`;
      cmdPanelEl.querySelector('#btn-back')!.addEventListener('click', goBack);
      const grid = cmdPanelEl.querySelector('.cmd-grid')!;
      for (const a of state.allies) {
        const btn = document.createElement('button');
        btn.className = 'cmd-btn';
        btn.disabled = !a.alive && !item.revives;
        btn.innerHTML = `${a.name} <span class="cmd-sub">${a.alive ? `${a.hp}/${a.maxHp} HP · ${a.sp} SP` : 'Fallen'}</span>`;
        btn.onclick = () => {
          soundEngine.playMenuClick();
          void runPlayerItem(item.id, a.id);
        };
        grid.appendChild(btn);
      }
      menuNav.focusFirst();
      return;
    }

    if (subMenu === 'items') {
      const header = document.createElement('div');
      header.className = 'cmd-header';
      header.innerHTML = `<span>Battle Items</span><button class="btn" id="btn-back">Back</button>`;
      cmdPanelEl.appendChild(header);
      header.querySelector('#btn-back')!.addEventListener('click', () => {
        goBack();
      });
      const list = document.createElement('div');
      list.className = 'skill-list';
      for (const item of Object.values(ITEMS)) {
        const count = state.inventory[item.id] ?? 0;
        const btn = document.createElement('button');
        btn.className = 'skill-row';
        btn.disabled = count <= 0;
        btn.innerHTML = `
          <div>
            <strong>${item.name}</strong>
            <div class="skill-desc">${item.description}</div>
          </div>
          <span class="skill-cost">×${count}</span>
        `;
        btn.onclick = () => {
          soundEngine.playMenuClick();
          pendingItem = item.id;
          subMenu = 'target';
          renderCommands();
        };
        list.appendChild(btn);
      }
      cmdPanelEl.appendChild(list);
      menuNav.focusFirst();
    }
  }

  function goBack(): void {
    if (state.phase !== 'command' || subMenu === 'root') return;
    soundEngine.playMenuClick();
    subMenu = subMenu === 'target' ? 'items' : 'root';
    hoveredDelay = 0;
    renderTimeline();
    renderCommands();
  }

  function ensureValidTarget(): void {
    const cur = getCombatant(state, selectedTargetId);
    if (!cur || !cur.alive || cur.side !== 'enemy') {
      selectedTargetId = state.enemies.find((e) => e.alive)?.id ?? null;
    }
  }

  function renderAll(): void {
    ensureValidTarget();
    stage.syncStates(state.allies, state.enemies, state.activeActorId, selectedTargetId);
    renderTimeline();
    renderEnemyPlates();
    renderParty();
    renderCommands();
  }

  /**
   * Timed rhythm ring input prompt for attack chains (1..3 presses) or guarding!
   * Works with Space, Enter, Click, Tap, or Gamepad A button.
   */
  let timingPress: (() => void) | null = null;

  async function runTimingPrompt(label: string, beats: number, mode: 'attack' | 'guard'): Promise<TimingGrade[]> {
    // With timed hits off, every beat counts as Good so the difficulty stays fair
    if (beats <= 0) return [];
    if (!state.timingEnabled) return new Array<TimingGrade>(mode === 'guard' ? 1 : beats).fill('good');
    const grades: TimingGrade[] = [];
    timingOverlay.classList.remove('hidden');
    timingLabel.textContent = label;
    timingHitsEl.innerHTML = '';

    for (let b = 0; b < beats; b++) {
      const duration = scaledMs(mode === 'guard' ? 880 : 690);
      const start = performance.now();
      let resolved: TimingGrade | null = null;

      await new Promise<void>((resolve) => {
        const onInput = (e: Event) => {
          if (e instanceof KeyboardEvent && (e.repeat || ![' ', 'Enter', 'e'].includes(e.key))) return;
          e.preventDefault?.();
          if (resolved) return;
          const p = (performance.now() - start) / duration;
          // Ignore the press that opened this prompt
          if (performance.now() - start < 90) return;
          // Sweet spot when ring shrinks onto target ring (~0.70 .. 0.96)
          if (p >= 0.68 && p <= 0.97) {
            resolved = 'perfect';
            soundEngine.playTimedPerfect();
          } else if (p >= 0.45 && p < 0.68) {
            resolved = 'good';
            soundEngine.playGuardClang();
          } else {
            resolved = 'miss';
          }
          cleanup();
          resolve();
        };

        const cleanup = () => {
          timingPress = null;
          window.removeEventListener('keydown', onInput);
          timingOverlay.removeEventListener('pointerdown', onInput);
          cancelAnimationFrame(animId);
        };

        timingPress = () => onInput(new Event('gamepad'));
        window.addEventListener('keydown', onInput, { signal });
        timingOverlay.addEventListener('pointerdown', onInput);

        let animId = 0;
        const step = () => {
          const p = (performance.now() - start) / duration;
          if (p >= 1.0) {
            resolved = 'miss';
            cleanup();
            resolve();
            return;
          }
          const scale = 2.3 - p * 1.45;
          timingRing.style.transform = `scale(${scale.toFixed(3)})`;
          const inSweet = p >= 0.68 && p <= 0.97;
          timingRing.style.borderColor = inSweet ? '#ffe89c' : mode === 'guard' ? '#7ce0c3' : '#e09638';
          animId = requestAnimationFrame(step);
        };
        animId = requestAnimationFrame(step);
      });

      const g: TimingGrade = resolved ?? 'miss';
      grades.push(g);
      const pip = document.createElement('span');
      pip.className = `timing-pip ${g}`;
      pip.textContent = g.toUpperCase();
      timingHitsEl.appendChild(pip);
      await wait(110);
    }

    await wait(150);
    timingOverlay.classList.add('hidden');
    return grades;
  }

  function applyResultVisuals(res: BattleActionResult): void {
    if (res.phaseChanged) {
      soundEngine.playResonanceAwaken();
      stage.focusCamera('enemy');
    }
    showBanner(res.phaseChanged ? 'The bronze splits open. Embers bleed through!' : res.actionName, res.didBreak ? 'break' : res.didResonance ? 'resonance' : res.tone === 'warn' ? 'warn' : 'neutral');

    for (const ev of res.events) {
      if (ev.defeated) continue;
      if (ev.kind === 'break') {
        soundEngine.playBreakShatter();
        stage.spawnBurst(ev.targetId, 'break');
        stage.flashHit(ev.targetId, 110, 0.45);
        spawnFloatText(ev.targetId, ev.label ?? 'BREAK!', 'break');
      } else if (ev.kind === 'heal') {
        soundEngine.playHeal();
        stage.spawnBurst(ev.targetId, 'heal');
        spawnFloatText(ev.targetId, `+${ev.amount}`, 'heal');
      } else if (ev.kind === 'sp') {
        spawnFloatText(ev.targetId, ev.label ?? `+${ev.amount} SP`, 'sp');
      } else if (ev.kind === 'status') {
        spawnFloatText(ev.targetId, ev.label ?? 'STATUS', 'status');
      } else if (ev.kind === 'damage' || ev.kind === 'weak') {
        soundEngine.playSlash();
        stage.spawnBurst(ev.targetId, res.element === 'item' ? 'bell' : res.element);
        if (getCombatant(state, ev.targetId)?.side === 'enemy') stage.playOnce(ev.targetId, 'hurt');
        stage.flashHit(ev.targetId, ev.kind === 'weak' ? 75 : 48, ev.kind === 'weak' ? 0.28 : 0.16);
        const tag = ev.label ? ` ${ev.label}` : '';
        spawnFloatText(ev.targetId, `${ev.amount}${tag}`, ev.kind === 'weak' ? 'weak' : 'damage');
      }
    }
  }

  async function finishTurnAndAdvance(): Promise<void> {
    await wait(520);
    if (state.enemies.some((e) => e.isBoss && !e.alive)) await wait(1700);
    else if (state.phase === 'victory') await wait(800);
    hideBanner();
    stage.focusCamera('wide');

    if (state.phase === 'victory' || state.phase === 'defeat') {
      renderResultOverlay();
      return;
    }

    const next = advanceToNextActor(state);
    if (!next) {
      renderResultOverlay();
      return;
    }

    const startEvents = tickStartOfTurn(state, next);
    for (const ev of startEvents) {
      spawnFloatText(ev.targetId, ev.label ?? `${ev.amount}`, ev.kind);
    }

    // If enemy just recovered from Break, skip straight to the next actor
    if (startEvents.some((e) => e.label === 'RECOVERED')) {
      renderAll();
      await wait(600);
      await finishTurnAndAdvance();
      return;
    }

    subMenu = 'root';
    renderAll();

    if (next.side === 'enemy') {
      await runEnemyTurn(next.id);
    }
  }

  async function runResonance(actorId: string): Promise<void> {
    state.phase = 'animating';
    renderCommands();
    soundEngine.playResonanceAwaken();
    stage.focusCamera('resonance');
    stage.playOnce(actorId, 'special', 'ready');
    stage.spawnBurst(actorId, 'resonance');
    const res = triggerResonance(state, actorId);
    if (res) applyResultVisuals(res);
    await wait(1150);
    hideBanner();
    stage.focusCamera('wide');
    state.phase = 'command';
    renderAll();
  }

  function restAnim(id: string): string {
    const c = getCombatant(state, id);
    return c && c.hp < c.maxHp * 0.3 ? 'low_health' : 'idle';
  }

  async function runPlayerSkill(skillId: string): Promise<void> {
    const actor = getCombatant(state, state.activeActorId);
    if (!actor) return;
    state.phase = 'animating';
    renderCommands();
    ensureValidTarget();

    const skill = SKILLS[skillId];
    const support = skill.target === 'ally_all' || skill.target === 'self';
    stage.playAnim(actor.id, 'ready', true);
    const grades = await runTimingPrompt('Strike when the rings meet', skill.timedHits, 'attack');
    if (support) {
      stage.playAnim(actor.id, 'cast', true);
      await wait(260);
    } else {
      stage.focusCamera('enemy');
      const strikers = skill.isCombined ? state.allies : [actor];
      for (const a of strikers) {
        stage.playOnce(a.id, skill.resonanceOnly ? 'special' : 'attack_chain', restAnim(a.id));
        stage.lungeActor(a.id, 1, 1.5);
      }
      // Land the hit on the swing, not on its first frame
      await wait(skill.resonanceOnly ? 420 : 240);
    }

    const res = executeSkill(state, actor.id, skillId, selectedTargetId, grades);
    if (res) applyResultVisuals(res);
    renderAll();
    await wait(650);
    stage.playAnim(actor.id, restAnim(actor.id));
    await finishTurnAndAdvance();
  }

  async function runPlayerGuard(): Promise<void> {
    const actor = getCombatant(state, state.activeActorId);
    if (!actor) return;
    state.phase = 'animating';
    renderCommands();
    soundEngine.playGuardClang();
    stage.playAnim(actor.id, 'guard', true);
    const res = executeGuard(state, actor.id);
    if (res) applyResultVisuals(res);
    renderAll();
    await finishTurnAndAdvance();
  }

  async function runPlayerItem(itemId: string, targetId: string): Promise<void> {
    const actor = getCombatant(state, state.activeActorId);
    if (!actor) return;
    state.phase = 'animating';
    renderCommands();
    stage.playAnim(actor.id, 'cast', true);
    const res = executeItem(state, actor.id, itemId, targetId);
    if (res) applyResultVisuals(res);
    renderAll();
    await wait(500);
    stage.playAnim(actor.id, restAnim(actor.id));
    await finishTurnAndAdvance();
  }

  async function runEnemyTurn(enemyId: string): Promise<void> {
    const enemy = getCombatant(state, enemyId);
    if (!enemy) return;
    if (isChargeTurn(enemy)) {
      stage.focusCamera('enemy');
      stage.playOnce(enemy.id, 'charge', 'charge');
      const res = executeEnemyTurn(state, enemy.id);
      if (res) applyResultVisuals(res);
      renderAll();
      await wait(900);
      await finishTurnAndAdvance();
      return;
    }

    showBanner(enemy.chargingTelegraph ? `${NAMES.enemyMoves.greatHush}! Brace yourselves!` : `${enemy.name} winds up!`, 'warn');
    stage.focusCamera('hero');
    await wait(320);
    for (const a of state.allies) stage.playAnim(a.id, 'guard', true);
    const guardGrades = await runTimingPrompt('Guard when the rings meet', 1, 'guard');
    const grade = guardGrades[0] ?? 'miss';
    stage.playOnce(enemy.id, 'attack', 'idle');
    stage.lungeActor(enemy.id, -1, 1.45);
    await wait(220);
    const res = executeEnemyTurn(state, enemy.id, grade);
    if (res) {
      applyResultVisuals(res);
      const hit = new Set(res.events.filter((e) => e.kind === 'damage').map((e) => e.targetId));
      for (const a of state.allies) {
        if (!hit.has(a.id)) stage.playAnim(a.id, restAnim(a.id));
        else if (grade === 'miss') stage.playOnce(a.id, 'hurt', restAnim(a.id));
        else stage.playOnce(a.id, 'guard', restAnim(a.id));
      }
    }
    renderAll();
    await finishTurnAndAdvance();
  }

  function renderResultOverlay(): void {
    resultOverlayEl.classList.remove('hidden');
    renderParty();
    const won = state.phase === 'victory';
    if (won) {
      soundEngine.playVictory();
      for (const a of state.allies) stage.playAnim(a.id, 'victory', true);
      const lvHtml = state.levelUps
        .map(
          (l) => `
        <div class="levelup-card">
          <strong>${l.heroName} reached Lv.${l.newLevel}</strong>
          <span>HP +${l.hpGain} · SP +${l.spGain} · ATK +${l.atkGain} · DEF +${l.defGain} · SPD +${l.spdGain}</span>
        </div>`,
        )
        .join('');
      resultOverlayEl.innerHTML = `
        <div class="result-modal">
          <h2>Victory</h2>
          <p>${ENCOUNTERS[state.encounterId].victoryText}<br /><strong>+${state.xpEarned} XP</strong></p>
          ${lvHtml}
          <div class="result-actions"><button class="btn btn-primary btn-lg" id="btn-leave">${options.exitLabel ?? 'Continue'}</button></div>
        </div>
      `;
    } else {
      resultOverlayEl.innerHTML = `
        <div class="result-modal defeat">
          <h2>Silenced</h2>
          <p>The quiet closes over you. It doesn't have to stay that way.</p>
          <div class="result-actions">
            <button class="btn btn-primary btn-lg" id="btn-retry">Try Again</button>
            <button class="btn btn-lg" id="btn-leave">Regroup in Town</button>
          </div>
        </div>
      `;
    }
    resultOverlayEl.querySelector('#btn-retry')?.addEventListener('click', () => options.onRetry());
    resultOverlayEl.querySelector('#btn-leave')?.addEventListener('click', () => leave(won ? 'victory' : 'defeat'));
    menuNav.focusFirst();
  }

  const menuNav = attachMenuNav({
    getRoot: () => {
      if (!resultOverlayEl.classList.contains('hidden')) return resultOverlayEl;
      return state.phase === 'command' ? cmdPanelEl : null;
    },
    onBack: goBack,
    onConfirm: () => {
      if (!timingPress) return false;
      timingPress();
      return true;
    },
    signal,
  });

  // Tab cycles targets; tapping an enemy's sprite selects it too
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Tab' || state.phase !== 'command') return;
      e.preventDefault();
      const alive = state.enemies.filter((x) => x.alive);
      const i = alive.findIndex((x) => x.id === selectedTargetId);
      selectTarget(alive[(i + 1) % alive.length].id);
    },
    { signal },
  );
  canvas.addEventListener('click', (e) => {
    const id = stage.enemyAt(e.clientX, e.clientY);
    if (id) selectTarget(id);
  });

  // Plates follow the camera; the view makes room for the HUD
  let plateRaf = 0;
  const follow = () => {
    // Only the resting HUD counts, so opening a skill list doesn't shove the camera around
    if (!cmdPanelEl.classList.contains('is-list')) stage.setHudInset(window.innerHeight - bottomEl.offsetTop);
    positionPlates();
    plateRaf = requestAnimationFrame(follow);
  };
  signal.addEventListener('abort', () => cancelAnimationFrame(plateRaf));
  renderAll();
  follow();
}
