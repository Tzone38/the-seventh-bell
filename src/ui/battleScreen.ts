import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { ITEMS, getHeroSkills } from '../data/skills';
import { loadSettings } from '../game/settings';
import {
  advanceToNextActor,
  createInitialBattleState,
  executeEnemyTurn,
  executeGuard,
  executeItem,
  executeSkill,
  getCombatant,
  predictTurnOrder,
  tickStartOfTurn,
  triggerResonance,
} from '../game/battle/engine';
import type { BattleActionResult, BattleState, ElementType, TimingGrade } from '../game/battle/types';
import { BattleStage } from '../render/battleStage';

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

export interface BattleMountOptions {
  firstStrikeBonus?: boolean;
  isBoss?: boolean;
  onExit?: (victory: boolean) => void;
}

export async function mountBattleScreen(
  container: HTMLElement,
  options: BattleMountOptions = {},
): Promise<void> {
  const savedSettings = loadSettings();
  const state: BattleState = createInitialBattleState(Boolean(options.firstStrikeBonus), Boolean(options.isBoss));
  state.timingEnabled = savedSettings.timingEnabled;

  container.innerHTML = `
    <div class="battle-root">
      <canvas class="scene-canvas" id="battle-canvas"></canvas>

      <div class="battle-top-bar">
        <div class="timeline-strip" id="timeline-strip"></div>
        <div class="battle-controls-top">
          <button class="btn" id="btn-timing">Timed: ON</button>
          <button class="btn" id="btn-speed">1×</button>
          <button class="btn" id="btn-mute">Audio: ON</button>
          <a href="#/" class="btn">← Town</a>
        </div>
      </div>

      <div class="battle-banner" id="battle-banner"></div>
      <div class="battle-float-layer" id="float-layer"></div>
      <div class="enemy-plates-layer" id="enemy-plates"></div>

      <!-- Timed Attack Chain / Guard Ring Overlay -->
      <div class="timing-overlay hidden" id="timing-overlay">
        <div class="timing-label" id="timing-label">PRESS SPACE / TAP</div>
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
  const stage = new BattleStage(canvas);
  await stage.populateCombatants(state.allies, state.enemies);
  stage.startLoop();

  // Start music on first user gesture (browser policy)
  const unlockAudio = () => {
    soundEngine.playTheme(options.isBoss ? 'boss' : 'battle');
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  // Elements
  const timelineEl = container.querySelector('#timeline-strip')!;
  const enemyPlatesEl = container.querySelector('#enemy-plates')!;
  const partyPanelEl = container.querySelector('#party-panel')!;
  const cmdPanelEl = container.querySelector('#command-panel')!;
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

  let subMenu: 'root' | 'skills' | 'items' = 'root';
  let selectedTargetId: string | null = state.enemies[0]?.id ?? null;
  let hoveredDelay = 0;

  btnTiming.textContent = `Timed: ${state.timingEnabled ? 'ON' : 'OFF'}`;
  btnTiming.classList.toggle('active', state.timingEnabled);
  btnTiming.onclick = () => {
    state.timingEnabled = !state.timingEnabled;
    btnTiming.textContent = `Timed: ${state.timingEnabled ? 'ON' : 'OFF'}`;
    btnTiming.classList.toggle('active', state.timingEnabled);
    soundEngine.playMenuClick();
  };

  btnSpeed.onclick = () => {
    state.speedMultiplier = state.speedMultiplier === 1 ? 2 : 1;
    btnSpeed.textContent = `${state.speedMultiplier}×`;
    btnSpeed.classList.toggle('active', state.speedMultiplier === 2);
    soundEngine.playMenuClick();
  };

  btnMute.onclick = () => {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    btnMute.textContent = `Audio: ${next ? 'OFF' : 'ON'}`;
  };

  function scaledMs(ms: number): number {
    return Math.round(ms / state.speedMultiplier);
  }

  function wait(ms: number): Promise<void> {
    return new Promise((r) => window.setTimeout(r, scaledMs(ms)));
  }

  function showBanner(text: string, tone: 'neutral' | 'resonance' | 'break' | 'warn' = 'neutral'): void {
    bannerEl.textContent = text;
    bannerEl.className = `battle-banner visible tone-${tone}`;
  }

  function hideBanner(): void {
    bannerEl.className = 'battle-banner';
  }

  function spawnFloatText(targetId: string, text: string, kind: string): void {
    const pt = stage.projectToScreen(targetId, kind === 'break' ? 2.9 : 2.35);
    const el = document.createElement('div');
    el.className = `dmg-float dmg-${kind}`;
    el.textContent = text;
    el.style.left = `${pt.x + (Math.random() - 0.5) * 34}px`;
    el.style.top = `${pt.y}px`;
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

  function renderEnemyPlates(): void {
    enemyPlatesEl.innerHTML = '';
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const pt = stage.projectToScreen(e.id, e.isBoss ? 4.45 : 3.05);
      const plate = document.createElement('div');
      plate.className = `enemy-plate${e.id === selectedTargetId ? ' selected' : ''}${e.broken ? ' is-broken' : ''}`;
      plate.style.left = `${pt.x}px`;
      plate.style.top = `${pt.y}px`;
      const pct = Math.max(0, (e.hp / e.maxHp) * 100);
      const weakHtml = e.weaknesses
        .map((w) => {
          const rev = e.revealedWeaknesses.includes(w);
          return `<span class="weak-pip ${rev ? 'revealed' : ''}" style="${rev ? `border-color:${ELEMENT_COLOR[w]};color:${ELEMENT_COLOR[w]}` : ''}">${rev ? ELEMENT_LABEL[w] : '?'}</span>`;
        })
        .join('');
      const phaseTag = e.isBoss && e.bossPhase === 2 ? ' <span class="broken-tag" style="color:#ffb8ac;background:rgba(201,77,59,0.35);">PHASE II</span>' : '';
      const chargeTag = e.chargingTelegraph ? ' <span class="broken-tag" style="color:#c7d6ee;background:rgba(120,160,220,0.3);">⚠ HUSH</span>' : '';
      plate.innerHTML = `
        <div class="enemy-plate-name">${e.name}${phaseTag}${chargeTag} ${e.broken ? '<span class="broken-tag">BROKEN</span>' : ''}</div>
        <div class="enemy-hp-bar"><div class="enemy-hp-fill" style="width:${pct}%"></div></div>
        <div class="enemy-meta-row">
          <span class="guard-badge">🛡 ${e.guard}/${e.guardMax}</span>
          <div class="weak-list">${weakHtml}</div>
        </div>
      `;
      plate.onclick = () => {
        selectedTargetId = e.id;
        soundEngine.playMenuClick();
        renderAll();
      };
      enemyPlatesEl.appendChild(plate);
    }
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
        <img src="./${a.portraitUrl.replace(/^\//, '')}" alt="${a.name}" class="hero-portrait" />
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
    const actor = getCombatant(state, state.activeActorId);
    if (state.phase !== 'command' || !actor || actor.side !== 'ally') {
      cmdPanelEl.innerHTML = `<div class="cmd-wait">Acting…</div>`;
      return;
    }

    if (subMenu === 'root') {
      const canRes = actor.resonance >= 100 && !actor.transformed;
      const basicSkill = actor.templateId === 'rowan' ? 'ringing_cut' : 'lance_thrust';
      cmdPanelEl.innerHTML = `
        <div class="cmd-header">${actor.name} — Choose Action</div>
        <div class="cmd-grid">
          <button class="cmd-btn primary" data-cmd="attack">⚔ Attack Chain</button>
          <button class="cmd-btn" data-cmd="skills">✦ Skills</button>
          <button class="cmd-btn" data-cmd="guard">🛡 Guard (+SP)</button>
          <button class="cmd-btn" data-cmd="items">❖ Items</button>
          ${canRes ? `<button class="cmd-btn resonance" data-cmd="resonance">★ RESONANCE!</button>` : ''}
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
      return;
    }

    if (subMenu === 'skills') {
      const skills = getHeroSkills(actor.templateId, actor.transformed);
      const header = document.createElement('div');
      header.className = 'cmd-header';
      header.innerHTML = `<span>${actor.name} — Skills</span><button class="btn" id="btn-back">Back</button>`;
      cmdPanelEl.appendChild(header);
      header.querySelector('#btn-back')!.addEventListener('click', () => {
        soundEngine.playMenuClick();
        subMenu = 'root';
        hoveredDelay = 0;
        renderTimeline();
        renderCommands();
      });

      const list = document.createElement('div');
      list.className = 'skill-list';
      for (const s of skills) {
        const disabled = actor.sp < s.spCost;
        const btn = document.createElement('button');
        btn.className = `skill-row${s.isCombined ? ' combined' : ''}${s.resonanceOnly ? ' finisher' : ''}`;
        btn.disabled = disabled;
        btn.innerHTML = `
          <div>
            <strong>${s.name}</strong>
            <span class="skill-el" style="color:${ELEMENT_COLOR[s.element]}">${ELEMENT_LABEL[s.element]}</span>
            <div class="skill-desc">${s.description}</div>
          </div>
          <span class="skill-cost">${s.spCost > 0 ? `${s.spCost} SP` : 'FREE'}</span>
        `;
        btn.onmouseenter = () => {
          hoveredDelay = s.delayEnemy ?? 0;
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
      return;
    }

    if (subMenu === 'items') {
      const header = document.createElement('div');
      header.className = 'cmd-header';
      header.innerHTML = `<span>Battle Items</span><button class="btn" id="btn-back">Back</button>`;
      cmdPanelEl.appendChild(header);
      header.querySelector('#btn-back')!.addEventListener('click', () => {
        soundEngine.playMenuClick();
        subMenu = 'root';
        renderCommands();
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
          void runPlayerItem(item.id, actor.id);
        };
        list.appendChild(btn);
      }
      cmdPanelEl.appendChild(list);
    }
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
  async function runTimingPrompt(label: string, beats: number, mode: 'attack' | 'guard'): Promise<TimingGrade[]> {
    if (!state.timingEnabled || beats <= 0) return [];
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
          if (e instanceof KeyboardEvent && ![' ', 'Enter'].includes(e.key)) return;
          if (resolved) return;
          const p = (performance.now() - start) / duration;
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
          window.removeEventListener('keydown', onInput);
          timingOverlay.removeEventListener('pointerdown', onInput);
          cancelAnimationFrame(animId);
        };

        window.addEventListener('keydown', onInput);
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
    showBanner(res.actionName, res.didBreak ? 'break' : res.didResonance ? 'resonance' : res.tone === 'warn' ? 'warn' : 'neutral');

    for (const ev of res.events) {
      if (ev.kind === 'break') {
        soundEngine.playBreakShatter();
        stage.spawnBurst(ev.targetId, 'break');
        stage.flashHit(ev.targetId, 110, 0.45);
        spawnFloatText(ev.targetId, 'BREAK!', 'break');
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
        stage.flashHit(ev.targetId, ev.kind === 'weak' ? 75 : 48, ev.kind === 'weak' ? 0.28 : 0.16);
        const tag = ev.label ? ` ${ev.label}` : '';
        spawnFloatText(ev.targetId, `${ev.amount}${tag}`, ev.kind === 'weak' ? 'weak' : 'damage');
      }
    }
  }

  async function finishTurnAndAdvance(): Promise<void> {
    await wait(520);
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
    stage.playAnim(actorId, 'cast', true);
    stage.spawnBurst(actorId, 'resonance');
    const res = triggerResonance(state, actorId);
    if (res) applyResultVisuals(res);
    await wait(1150);
    hideBanner();
    stage.focusCamera('wide');
    stage.playAnim(actorId, 'ready');
    state.phase = 'command';
    renderAll();
  }

  async function runPlayerSkill(skillId: string): Promise<void> {
    const actor = getCombatant(state, state.activeActorId);
    if (!actor) return;
    state.phase = 'animating';
    renderCommands();
    ensureValidTarget();

    const grades = await runTimingPrompt('TIMED STRIKE — SPACE / TAP', skillId === 'bronze_guard' || skillId === 'resonance_mend' || skillId === 'vanguard_rally' ? 0 : 2, 'attack');
    stage.focusCamera('enemy');
    stage.lungeActor(actor.id, 1, 1.5);
    stage.playAnim(actor.id, skillId === 'bronze_guard' || skillId === 'resonance_mend' ? 'cast' : 'attack_chain', true);

    const res = executeSkill(state, actor.id, skillId, selectedTargetId, grades);
    if (res) applyResultVisuals(res);
    renderAll();
    await wait(650);
    stage.playAnim(actor.id, actor.hp < actor.maxHp * 0.3 ? 'low_health' : 'idle');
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
    await finishTurnAndAdvance();
  }

  async function runEnemyTurn(enemyId: string): Promise<void> {
    const enemy = getCombatant(state, enemyId);
    if (!enemy) return;
    showBanner(`${enemy.name} winds up!`, 'warn');
    stage.focusCamera('hero');
    stage.lungeActor(enemy.id, -1, 1.45);
    await wait(320);

    const guardGrades = await runTimingPrompt('GUARD — SPACE / TAP', 1, 'guard');
    const grade = guardGrades[0] ?? 'miss';
    const res = executeEnemyTurn(state, enemy.id, grade);
    if (res) {
      applyResultVisuals(res);
      const hitEv = res.events[0];
      if (hitEv) {
        stage.playAnim(hitEv.targetId, grade !== 'miss' ? 'guard' : 'hurt', true);
      }
    }
    renderAll();
    await finishTurnAndAdvance();
  }

  function renderResultOverlay(): void {
    resultOverlayEl.classList.remove('hidden');
    if (state.phase === 'victory') {
      soundEngine.playVictory();
      const lvHtml = state.levelUps
        .map(
          (l) => `
        <div class="levelup-card">
          <strong>${l.heroName} → Lv.${l.newLevel}!</strong>
          <span>HP +${l.hpGain} · SP +${l.spGain} · ATK +${l.atkGain} · DEF +${l.defGain} · SPD +${l.spdGain}</span>
        </div>`,
        )
        .join('');
      resultOverlayEl.innerHTML = `
        <div class="result-modal">
          <h2>Victory</h2>
          <p>The Hush retreats from the canal quay. Gained <strong>${state.xpEarned} XP</strong>.</p>
          ${lvHtml}
          <div class="result-actions">
            <button class="btn btn-primary" id="btn-replay">Fight Again</button>
            <a href="#/" class="btn">Return to Town</a>
          </div>
        </div>
      `;
    } else {
      resultOverlayEl.innerHTML = `
        <div class="result-modal defeat">
          <h2>Silenced</h2>
          <p>The Seventh Bell stayed quiet…</p>
          <div class="result-actions">
            <button class="btn btn-primary" id="btn-replay">Retry Battle</button>
            <a href="#/" class="btn">Return to Town</a>
          </div>
        </div>
      `;
    }

    resultOverlayEl.querySelector('#btn-replay')?.addEventListener('click', () => {
      stage.dispose();
      soundEngine.stopMusic();
      void mountBattleScreen(container, options);
    });

    if (options.onExit) {
      const returnLink = resultOverlayEl.querySelector('a[href="#/"]');
      if (returnLink) {
        returnLink.textContent = state.phase === 'victory' ? 'Continue Exploring' : 'Retreat to Town';
        returnLink.addEventListener('click', (e) => {
          e.preventDefault();
          stage.dispose();
          soundEngine.stopMusic();
          options.onExit!(state.phase === 'victory');
        });
      }
    }
  }

  // Keep enemy nameplates anchored smoothly while camera breathes
  let plateRaf = 0;
  const syncPlates = () => {
    renderEnemyPlates();
    plateRaf = requestAnimationFrame(syncPlates);
  };
  renderAll();
  plateRaf = requestAnimationFrame(syncPlates);

  window.addEventListener(
    'beforeunload',
    () => {
      cancelAnimationFrame(plateRaf);
      soundEngine.stopMusic();
      stage.dispose();
    },
    { once: true },
  );
}
