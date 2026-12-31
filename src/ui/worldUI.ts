import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { SHOP_CATALOG } from '../data/worldData';
import { ITEMS } from '../data/skills';
import { loadSettings, saveSettings } from '../game/settings';
import type { GraphicsPreset } from '../game/types';
import type { BellSwitchDef, ChestDef, DialogueLine, NpcDef, PatrolEnemyDef, ZoneDef } from '../game/world/types';
import { formatPlayTime, listSaveSlots, loadFromSlot, loadWorldState, saveToSlot, saveWorldState } from '../game/world/worldState';
import { WorldScene } from '../render/worldScene';

export interface WorldMountOptions {
  introCutscene?: DialogueLine[];
  onIntroDone?: () => void;
  onEnterBattle: (firstStrike: boolean, enemyId: string, rewardCoins: number) => void;
  onEnterBoss: () => void;
}

export async function mountWorldScreen(
  container: HTMLElement,
  opts: WorldMountOptions,
): Promise<void> {
  const state = loadWorldState();
  const settings = loadSettings();

  container.innerHTML = `
    <div class="scene-root">
      <canvas class="scene-canvas" id="world-canvas"></canvas>

      <div class="hud-top-left">
        <div class="hud-title" id="zone-title">${NAMES.places.town}</div>
        <div class="hud-sub" id="zone-sub">Canal District</div>
        <div class="quest-pill" id="quest-pill"></div>
      </div>

      <div class="hud-top-right">
        <div class="hud-bar">
          <span class="coin-readout" id="coin-readout">🪙 ${state.coins}</span>
          <button class="btn" id="btn-open-menu">☰ Menu</button>
          <span class="hud-fps" id="fps-readout">-- FPS</span>
        </div>
        <div style="display:flex; gap:6px; justify-content:flex-end;">
          <a href="#/boss" class="btn btn-primary">⚔ Boss</a>
          <a href="#/battle" class="btn">Battle</a>
          <a href="#/viewer" class="btn">Viewer</a>
        </div>
      </div>

      <div class="tutorial-toast hidden" id="tutorial-toast"></div>
      <button class="interact-prompt hidden" id="interact-prompt"></button>

      <!-- Dialogue Box -->
      <div class="dialogue-box hidden" id="dialogue-box">
        <img class="dialogue-portrait hidden" id="dialogue-portrait" alt="" />
        <div class="dialogue-content">
          <div class="dialogue-speaker" id="dialogue-speaker"></div>
          <div class="dialogue-text" id="dialogue-text"></div>
          <div class="dialogue-actions" id="dialogue-actions"></div>
        </div>
      </div>

      <!-- Shop Modal -->
      <div class="battle-result-overlay hidden" id="shop-overlay">
        <div class="result-modal" style="text-align:left; width:min(480px, 92vw);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h2 style="font-size:20px; margin:0;">${NAMES.places.interiorShop}</h2>
            <span class="coin-readout" id="shop-coins">🪙 ${state.coins}</span>
          </div>
          <div class="skill-list" id="shop-list"></div>
          <div style="display:flex; justify-content:flex-end; margin-top:14px;">
            <button class="btn btn-primary" id="shop-close">Close Shop</button>
          </div>
        </div>
      </div>

      <!-- Menu Modal (Items / Save / Settings) -->
      <div class="battle-result-overlay hidden" id="menu-overlay">
        <div class="result-modal" style="text-align:left; width:min(520px, 94vw);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h2 style="font-size:20px; margin:0;">Menu</h2>
            <div style="display:flex; gap:6px;">
              <button class="btn active" data-tab="items">Items</button>
              <button class="btn" data-tab="save">Save</button>
              <button class="btn" data-tab="settings">Settings</button>
              <button class="btn" id="menu-close">✕</button>
            </div>
          </div>
          <div id="menu-body" class="skill-list" style="max-height:280px; overflow-y:auto;"></div>
        </div>
      </div>

      <div class="hud-bottom-left">
        <span><span class="kbd">WASD</span> Move</span>
        <span><span class="kbd">Shift</span> Run</span>
        <span><span class="kbd">E</span> / <span class="kbd">Space</span> Interact</span>
      </div>

      <div class="touch-pad" aria-label="Touch directional controls">
        <div></div>
        <button class="touch-btn" data-dir="up">▲</button>
        <div></div>
        <button class="touch-btn" data-dir="left">◀</button>
        <button class="touch-btn" data-dir="action" title="Interact">E</button>
        <button class="touch-btn" data-dir="right">▶</button>
        <div></div>
        <button class="touch-btn" data-dir="down">▼</button>
        <div></div>
      </div>

      <div class="hud-bottom-right">
        <div class="portrait-card">
          <img src="./assets/sprites/rowan/portraits/neutral.png" alt="${NAMES.heroes.rowan.full}" />
          <div class="portrait-meta">
            <span class="portrait-name">${NAMES.heroes.rowan.full}</span>
            <span class="portrait-role">${state.metTamsin ? '+ Tamsin Vey' : NAMES.heroes.rowan.role}</span>
          </div>
        </div>
      </div>
    </div>
  `;

  const canvas = container.querySelector('#world-canvas') as HTMLCanvasElement;
  const zoneTitleEl = container.querySelector('#zone-title')!;
  const zoneSubEl = container.querySelector('#zone-sub')!;
  const questPillEl = container.querySelector('#quest-pill')!;
  const coinEl = container.querySelector('#coin-readout')!;
  const fpsEl = container.querySelector('#fps-readout')!;
  const promptBtn = container.querySelector('#interact-prompt') as HTMLButtonElement;
  const tutorialEl = container.querySelector('#tutorial-toast') as HTMLElement;

  const dlgBox = container.querySelector('#dialogue-box') as HTMLElement;
  const dlgPortrait = container.querySelector('#dialogue-portrait') as HTMLImageElement;
  const dlgSpeaker = container.querySelector('#dialogue-speaker')!;
  const dlgText = container.querySelector('#dialogue-text')!;
  const dlgActions = container.querySelector('#dialogue-actions')!;

  const shopOverlay = container.querySelector('#shop-overlay') as HTMLElement;
  const shopCoinsEl = container.querySelector('#shop-coins')!;
  const shopListEl = container.querySelector('#shop-list')!;
  const shopCloseBtn = container.querySelector('#shop-close') as HTMLButtonElement;

  let activeLines: DialogueLine[] = [];
  let lineIndex = 0;
  let onDialogueDone: (() => void) | null = null;
  let tutorialTimer: number | null = null;

  function showTutorial(key: string, message: string): void {
    if (state.tutorialsShown.includes(key)) return;
    state.tutorialsShown.push(key);
    saveWorldState(state);
    tutorialEl.textContent = message;
    tutorialEl.classList.remove('hidden');
    if (tutorialTimer) window.clearTimeout(tutorialTimer);
    tutorialTimer = window.setTimeout(() => tutorialEl.classList.add('hidden'), 6500);
  }

  function updateHudMeta(): void {
    coinEl.textContent = `🪙 ${state.coins}`;
    shopCoinsEl.textContent = `🪙 ${state.coins}`;
    let qText = `Explore ${NAMES.places.town} — visit The Quiet Oar`;
    if (state.questStage === 'started') qText = `Quest: Find ${NAMES.quests.clapperItem} in ${NAMES.places.forest}`;
    else if (state.questStage === 'has_clapper') qText = `Quest: Return clapper to ${NAMES.npcs.harrow}`;
    else if (state.questStage === 'completed' && !state.puzzleSolved) qText = `Climb ${NAMES.places.dungeon} & wake the 3 bells`;
    else if (state.puzzleSolved) qText = `Summit Arch unlocked! (Boss in Step 5)`;
    questPillEl.textContent = qText;
  }

  function renderDialogueLine(): void {
    const line = activeLines[lineIndex];
    if (!line) return;
    dlgBox.classList.remove('hidden');
    dlgSpeaker.textContent = line.speaker;
    dlgText.textContent = line.text;
    if (line.portrait) {
      dlgPortrait.src = line.portrait;
      dlgPortrait.classList.remove('hidden');
    } else {
      dlgPortrait.classList.add('hidden');
    }
    const isLast = lineIndex + 1 >= activeLines.length;
    dlgActions.innerHTML = `
      ${activeLines.length > 2 ? `<button class="btn" id="dlg-skip" style="margin-right:auto;">Skip ⏭</button>` : ''}
      <button class="btn btn-primary" id="dlg-next">${isLast ? 'Close [E]' : 'Next [E] →'}</button>
    `;
    dlgActions.querySelector('#dlg-skip')?.addEventListener('click', () => {
      lineIndex = activeLines.length;
      advanceDialogue();
    });
    dlgActions.querySelector('#dlg-next')?.addEventListener('click', () => advanceDialogue());
  }

  function openDialogue(lines: DialogueLine[], done?: () => void): void {
    activeLines = lines;
    lineIndex = 0;
    onDialogueDone = done ?? null;
    scene.setModalOpen(true);
    promptBtn.classList.add('hidden');
    renderDialogueLine();
  }

  function advanceDialogue(): void {
    soundEngine.playMenuClick();
    if (lineIndex + 1 < activeLines.length) {
      lineIndex++;
      renderDialogueLine();
    } else {
      dlgBox.classList.add('hidden');
      const cb = onDialogueDone;
      onDialogueDone = null;
      scene.setModalOpen(false);
      if (cb) cb();
    }
  }

  // === TABBED MENU MODAL (Items / 3 Save Slots / Settings) ===
  const menuOverlay = container.querySelector('#menu-overlay') as HTMLElement;
  const menuBody = container.querySelector('#menu-body') as HTMLElement;
  let menuTab: 'items' | 'save' | 'settings' = 'items';

  function renderMenuBody(): void {
    menuOverlay.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('active', (b as HTMLElement).dataset.tab === menuTab);
    });
    menuBody.innerHTML = '';

    if (menuTab === 'items') {
      for (const item of Object.values(ITEMS)) {
        const count = state.inventory[item.id] ?? 0;
        const row = document.createElement('div');
        row.className = 'skill-row';
        row.innerHTML = `<div><strong>${item.name}</strong><div class="skill-desc">${item.description}</div></div><span class="skill-cost">×${count}</span>`;
        menuBody.appendChild(row);
      }
      return;
    }

    if (menuTab === 'save') {
      const slots = listSaveSlots();
      for (const s of slots) {
        const row = document.createElement('div');
        row.className = 'skill-row';
        row.innerHTML = `
          <div>
            <strong>Slot ${s.slot}</strong>
            <div class="skill-desc">${s.exists ? `${s.zone} · 🪙 ${s.coins} · ${formatPlayTime(s.playSeconds ?? 0)}` : 'Empty slot'}</div>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="btn btn-primary" data-save="${s.slot}">Save</button>
            ${s.exists ? `<button class="btn" data-load="${s.slot}">Load</button>` : ''}
          </div>
        `;
        row.querySelector('[data-save]')?.addEventListener('click', () => {
          saveToSlot(s.slot, state);
          soundEngine.playTimedPerfect();
          renderMenuBody();
        });
        row.querySelector('[data-load]')?.addEventListener('click', () => {
          if (loadFromSlot(s.slot)) {
            soundEngine.playMenuClick();
            window.location.reload();
          }
        });
        menuBody.appendChild(row);
      }
      return;
    }

    // Settings tab
    menuBody.innerHTML = `
      <div class="skill-row" style="flex-direction:column; align-items:stretch; gap:8px;">
        <label style="display:flex; justify-content:space-between; font-size:12px;">Master Volume <input type="range" id="vol-master" min="0" max="1" step="0.05" value="${settings.masterVol}" /></label>
        <label style="display:flex; justify-content:space-between; font-size:12px;">Music Volume <input type="range" id="vol-music" min="0" max="1" step="0.05" value="${settings.musicVol}" /></label>
        <label style="display:flex; justify-content:space-between; font-size:12px;">SFX Volume <input type="range" id="vol-sfx" min="0" max="1" step="0.05" value="${settings.sfxVol}" /></label>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
          <button class="btn ${settings.timingEnabled ? 'active' : ''}" id="set-timing">Timed Hits: ${settings.timingEnabled ? 'ON' : 'OFF'}</button>
          <button class="btn ${settings.reduceShake ? 'active' : ''}" id="set-shake">Reduce Shake: ${settings.reduceShake ? 'ON' : 'OFF'}</button>
        </div>
        <div style="display:flex; gap:6px; align-items:center; margin-top:4px;">
          <span style="font-size:11px; color:var(--text-muted);">Graphics:</span>
          ${(['low', 'medium', 'high'] as GraphicsPreset[])
            .map((p) => `<button class="btn ${settings.graphicsPreset === p ? 'active' : ''}" data-set-gfx="${p}">${p.toUpperCase()}</button>`)
            .join('')}
        </div>
      </div>
    `;
    menuBody.querySelector('#vol-master')?.addEventListener('input', (e) => {
      settings.masterVol = Number((e.target as HTMLInputElement).value);
      saveSettings(settings);
    });
    menuBody.querySelector('#vol-music')?.addEventListener('input', (e) => {
      settings.musicVol = Number((e.target as HTMLInputElement).value);
      saveSettings(settings);
    });
    menuBody.querySelector('#vol-sfx')?.addEventListener('input', (e) => {
      settings.sfxVol = Number((e.target as HTMLInputElement).value);
      saveSettings(settings);
    });
    menuBody.querySelector('#set-timing')?.addEventListener('click', () => {
      settings.timingEnabled = !settings.timingEnabled;
      saveSettings(settings);
      renderMenuBody();
    });
    menuBody.querySelector('#set-shake')?.addEventListener('click', () => {
      settings.reduceShake = !settings.reduceShake;
      saveSettings(settings);
      renderMenuBody();
    });
    menuBody.querySelectorAll('[data-set-gfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = (btn as HTMLElement).dataset.setGfx as GraphicsPreset;
        settings.graphicsPreset = p;
        saveSettings(settings);
        scene.setPreset(p);
        renderMenuBody();
      });
    });
  }

  container.querySelector('#btn-open-menu')?.addEventListener('click', () => {
    soundEngine.playMenuClick();
    scene.setModalOpen(true);
    menuOverlay.classList.remove('hidden');
    renderMenuBody();
  });
  container.querySelector('#menu-close')?.addEventListener('click', () => {
    soundEngine.playMenuClick();
    menuOverlay.classList.add('hidden');
    scene.setModalOpen(false);
  });
  menuOverlay.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      menuTab = (b as HTMLElement).dataset.tab as 'items' | 'save' | 'settings';
      soundEngine.playMenuClick();
      renderMenuBody();
    });
  });

  function openShop(): void {
    scene.setModalOpen(true);
    shopOverlay.classList.remove('hidden');
    shopListEl.innerHTML = '';
    shopCoinsEl.textContent = `🪙 ${state.coins}`;
    for (const item of SHOP_CATALOG) {
      const owned = state.inventory[item.id] ?? 0;
      const row = document.createElement('div');
      row.className = 'skill-row';
      row.innerHTML = `
        <div>
          <strong>${item.name}</strong> <span style="font-size:10px; color:var(--text-muted);">(Own: ${owned})</span>
          <div class="skill-desc">${item.desc}</div>
        </div>
        <button class="btn btn-primary" ${state.coins < item.price ? 'disabled' : ''}>Buy · ${item.price}</button>
      `;
      row.querySelector('button')!.addEventListener('click', () => {
        if (state.coins < item.price) return;
        state.coins -= item.price;
        state.inventory[item.id] = (state.inventory[item.id] ?? 0) + 1;
        saveWorldState(state);
        soundEngine.playTimedPerfect();
        updateHudMeta();
        openShop();
      });
      shopListEl.appendChild(row);
    }
  }

  shopCloseBtn.onclick = () => {
    soundEngine.playMenuClick();
    shopOverlay.classList.add('hidden');
    scene.setModalOpen(false);
  };

  const scene = new WorldScene(canvas, state, {
    onZoneChanged: (zone: ZoneDef) => {
      zoneTitleEl.textContent = zone.id === 'town' && state.bossDefeated ? `${zone.name} — Dawn` : zone.name;
      zoneSubEl.textContent = zone.id === 'town' && state.bossDefeated ? 'Rain stops · The Seventh Bell rings clear' : zone.subtitle;

      if (zone.id === 'town') soundEngine.playTheme(state.bossDefeated ? 'dawn' : 'town');
      else if (zone.id === 'forest' || zone.id === 'hidden_grove') soundEngine.playTheme('forest');
      else if (zone.id === 'dungeon') soundEngine.playTheme('dungeon');
      else soundEngine.playTheme(state.bossDefeated ? 'dawn' : 'town');

      if (zone.id === 'hidden_grove' && !state.discoveredHiddenGrove) {
        state.discoveredHiddenGrove = true;
        saveWorldState(state);
        openDialogue([
          { speaker: 'Secret Discovered!', text: `You found ${NAMES.places.hiddenGrove} beneath the mossy pines.` },
        ]);
      } else if (zone.id === 'town' && !state.bossDefeated) {
        showTutorial('town_intro', 'Tip: Talk to townspeople with [E], visit Harrow’s Shop & The Quiet Oar, then head east to Lanternhollow Path.');
      } else if (zone.id === 'forest') {
        showTutorial('forest_stealth', 'Tip: Touch a patrolling enemy from behind for a First-Turn Pre-emptive Strike!');
      } else if (zone.id === 'dungeon') {
        showTutorial('belfry_puzzle', 'Puzzle: Ring the 3 bells in ascending pitch order — Low Bronze → Mid Silver → High Amber.');
      }
      saveWorldState(state);
      updateHudMeta();
    },
    onPrompt: (label) => {
      if (label) {
        promptBtn.textContent = label;
        promptBtn.classList.remove('hidden');
      } else {
        promptBtn.classList.add('hidden');
      }
    },
    onTalkNpc: (npc: NpcDef) => {
      if (npc.id === 'tamsin_inn' && !state.metTamsin) {
        state.metTamsin = true;
        saveWorldState(state);
      }

      if (state.bossDefeated && npc.postBossLines) {
        openDialogue(npc.postBossLines);
        return;
      }

      if (npc.isQuestGiver) {
        if (state.questStage === 'not_started') {
          openDialogue(npc.lines, () => {
            state.questStage = 'started';
            saveWorldState(state);
            updateHudMeta();
            openShop();
          });
        } else if (state.questStage === 'started') {
          openDialogue(npc.questActiveLines ?? npc.lines, () => openShop());
        } else if (state.questStage === 'has_clapper') {
          openDialogue(npc.questCompleteLines ?? npc.lines, () => {
            state.questStage = 'completed';
            state.coins += 120;
            state.inventory.tuning_fork = (state.inventory.tuning_fork ?? 0) + 1;
            saveWorldState(state);
            soundEngine.playResonanceAwaken();
            updateHudMeta();
            openShop();
          });
        } else {
          openDialogue(npc.lines, () => openShop());
        }
        return;
      }

      if (npc.isInn) {
        openDialogue(npc.lines, () => {
          soundEngine.playHeal();
          showTutorial('rested_' + Date.now(), 'Rested by the warm hearth — Party HP & SP fully restored!');
        });
        return;
      }

      const lines = npc.lines.map((l) => ({
        ...l,
        portrait: l.portrait ?? (npc.id === 'tamsin_inn' ? npc.portrait : undefined),
      }));
      openDialogue(lines);
    },
    onChestOpen: (chest: ChestDef) => {
      state.openedChests.push(chest.id);
      if (chest.coins) state.coins += chest.coins;
      if (chest.itemId) {
        state.inventory[chest.itemId] = (state.inventory[chest.itemId] ?? 0) + (chest.itemCount ?? 1);
      }
      if (chest.questItem === 'clapper') {
        state.questStage = 'has_clapper';
      }
      saveWorldState(state);
      updateHudMeta();
      openDialogue([{ speaker: chest.label, text: chest.dialogue }]);
    },
    onBellRing: (bell: BellSwitchDef) => {
      if (state.puzzleSolved) {
        openDialogue([{ speaker: bell.label, text: 'The bell hums warmly in tune. The Summit Arch above is open — step inside to face Vesper!' }]);
        return;
      }
      const expected: Array<'low' | 'mid' | 'high'> = ['low', 'mid', 'high'];
      const nextStep = state.bellSequence.length;
      if (bell.id === expected[nextStep]) {
        state.bellSequence.push(bell.id);
        scene.updatePuzzleGlow();
        if (state.bellSequence.length === 3) {
          state.puzzleSolved = true;
          saveWorldState(state);
          updateHudMeta();
          soundEngine.playResonanceAwaken();
          scene.updatePuzzleGlow();
          openDialogue([
            { speaker: NAMES.places.dungeon, text: 'Three notes answer in harmony! The Summit Arch blazes gold — step inside to confront Vesper, The Unrung!' },
          ]);
        } else {
          showTutorial(`bell_ok_${nextStep}`, `${bell.label} resonates! (${state.bellSequence.length}/3)`);
        }
      } else {
        state.bellSequence = [];
        soundEngine.playGuardClang();
        scene.updatePuzzleGlow();
        showTutorial(`bell_reset_${Date.now()}`, 'The pitch clashes! Resetting — ring Low Bronze → Mid Silver → High Amber.');
      }
    },
    onLockedSummit: () => {
      if (state.puzzleSolved) {
        saveWorldState(state);
        soundEngine.playBreakShatter();
        opts.onEnterBoss();
      } else {
        openDialogue([
          { speaker: 'Sealed Arch', text: 'Three silent notches bar the stair. Ring the bells in ascending pitch: Low → Mid → High.' },
        ]);
      }
    },
    onEncounter: (enemy: PatrolEnemyDef, firstStrike: boolean) => {
      saveWorldState(state);
      soundEngine.playBreakShatter();
      opts.onEnterBattle(firstStrike, enemy.id, enemy.rewardCoins);
    },
    onFps: (fps) => {
      fpsEl.textContent = `${fps} FPS`;
    },
  });

  promptBtn.onclick = () => scene.triggerInteract();

  const onDlgKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === 'm' && dlgBox.classList.contains('hidden')) {
      menuOverlay.classList.toggle('hidden');
      const open = !menuOverlay.classList.contains('hidden');
      scene.setModalOpen(open);
      if (open) renderMenuBody();
      return;
    }
    if (dlgBox.classList.contains('hidden')) return;
    if ([' ', 'e', 'Enter'].includes(e.key) || e.key.toLowerCase() === 'e') {
      e.preventDefault();
      advanceDialogue();
    }
  };
  window.addEventListener('keydown', onDlgKey);

  container.querySelectorAll('.touch-btn').forEach((btn) => {
    const dir = (btn as HTMLElement).dataset.dir!;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (dir === 'action') scene.triggerInteract();
      else scene.setTouchDir(dir, true);
    });
    const clear = () => scene.setTouchDir(dir, false);
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointerleave', clear);
    btn.addEventListener('pointercancel', clear);
  });

  updateHudMeta();
  scene.setPreset(settings.graphicsPreset);
  await scene.init();

  if (opts.introCutscene && opts.introCutscene.length > 0) {
    openDialogue(opts.introCutscene, opts.onIntroDone);
  }

  window.addEventListener(
    'beforeunload',
    () => {
      window.removeEventListener('keydown', onDlgKey);
      saveWorldState(state);
      scene.dispose();
    },
    { once: true },
  );
}
