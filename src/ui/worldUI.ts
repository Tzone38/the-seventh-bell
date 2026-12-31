import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { SHOP_CATALOG } from '../data/worldData';
import type { GraphicsPreset } from '../game/types';
import type { BellSwitchDef, ChestDef, DialogueLine, NpcDef, PatrolEnemyDef, ZoneDef } from '../game/world/types';
import { loadWorldState, saveWorldState } from '../game/world/worldState';
import { WorldScene } from '../render/worldScene';

export async function mountWorldScreen(
  container: HTMLElement,
  onEnterBattle: (firstStrike: boolean, enemyId: string, rewardCoins: number) => void,
): Promise<void> {
  const state = loadWorldState();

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
          <span class="toolbar-label" style="margin:0 2px;">GFX</span>
          <button class="btn" data-gfx="low">Low</button>
          <button class="btn" data-gfx="medium">Med</button>
          <button class="btn active" data-gfx="high">High</button>
          <span class="hud-fps" id="fps-readout">-- FPS</span>
        </div>
        <div style="display:flex; gap:6px; justify-content:flex-end;">
          <a href="#/battle" class="btn btn-primary">⚔ Quick Battle</a>
          <a href="#/viewer" class="btn">Sprite Viewer</a>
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

      <div class="hud-bottom-left">
        <span><span class="kbd">WASD</span> Move</span>
        <span><span class="kbd">Shift</span> Run</span>
        <span><span class="kbd">E</span> / <span class="kbd">Space</span> Interact</span>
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
    dlgActions.innerHTML = `<button class="btn btn-primary" id="dlg-next">${isLast ? 'Close [E]' : 'Next [E] →'}</button>`;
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
      zoneTitleEl.textContent = zone.name;
      zoneSubEl.textContent = zone.subtitle;
      if (zone.id === 'hidden_grove' && !state.discoveredHiddenGrove) {
        state.discoveredHiddenGrove = true;
        saveWorldState(state);
        openDialogue([
          { speaker: 'Secret Discovered!', text: `You found ${NAMES.places.hiddenGrove} beneath the mossy pines.` },
        ]);
      } else if (zone.id === 'town') {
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
        openDialogue([{ speaker: bell.label, text: 'The bell hums warmly in tune. The Summit Arch above is open.' }]);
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
            { speaker: NAMES.places.dungeon, text: 'Three notes answer in harmony! The Summit Arch blazes gold—Vesper’s chamber awaits in Step 5.' },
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
        openDialogue([
          { speaker: 'Belfry Summit', text: 'The golden seal stands open! (Step 5 adds the 2-phase boss fight: Vesper, The Unrung.)' },
        ]);
      } else {
        openDialogue([
          { speaker: 'Sealed Arch', text: 'Three silent notches bar the stair. Ring the bells in ascending pitch: Low → Mid → High.' },
        ]);
      }
    },
    onEncounter: (enemy: PatrolEnemyDef, firstStrike: boolean) => {
      saveWorldState(state);
      soundEngine.playBreakShatter();
      onEnterBattle(firstStrike, enemy.id, enemy.rewardCoins);
    },
    onFps: (fps) => {
      fpsEl.textContent = `${fps} FPS`;
    },
  });

  promptBtn.onclick = () => scene.triggerInteract();

  // Advance dialogue via keyboard
  const onDlgKey = (e: KeyboardEvent) => {
    if (dlgBox.classList.contains('hidden')) return;
    if ([' ', 'e', 'Enter'].includes(e.key) || e.key.toLowerCase() === 'e') {
      e.preventDefault();
      advanceDialogue();
    }
  };
  window.addEventListener('keydown', onDlgKey);

  // Graphics preset selector
  container.querySelectorAll('[data-gfx]').forEach((el) => {
    el.addEventListener('click', () => {
      const p = (el as HTMLElement).dataset.gfx as GraphicsPreset;
      container.querySelectorAll('[data-gfx]').forEach((b) => b.classList.toggle('active', b === el));
      scene.setPreset(p);
    });
  });

  updateHudMeta();
  await scene.init();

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
