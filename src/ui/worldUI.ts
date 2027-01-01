import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { SHOP_CATALOG } from '../data/worldData';
import { portrait } from '../data/entities';
import { ITEMS, SKILLS } from '../data/skills';
import { XP_PER_LEVEL, restParty, statsForLevel } from '../game/party';
import { loadSettings, saveSettings } from '../game/settings';
import type { GraphicsPreset } from '../game/types';
import type { BellSwitchDef, ChestDef, DialogueLine, NpcDef, PatrolEnemyDef, ZoneDef } from '../game/world/types';
import { formatPlayTime, listSaveSlots, loadFromSlot, loadWorldState, saveToSlot, saveWorldState } from '../game/world/worldState';
import { WorldScene } from '../render/worldScene';
import { ZONES } from '../data/worldData';
import { icon } from './icons';
import { attachMenuNav } from './menuNav';
import { attachTouchStick } from './touchStick';

export interface WorldMountOptions {
  signal: AbortSignal;
  cutscene?: DialogueLine[];
  onCutsceneDone?: () => void;
  onEnterBattle: (enemy: PatrolEnemyDef, firstStrike: boolean) => void;
  onEnterBoss: () => void;
  onLoadedSave: () => void;
  onQuitToTitle: () => void;
}

/** Milliseconds per character for the dialogue typewriter. */
const TEXT_SPEED_MS = { slow: 42, normal: 22, fast: 8 } as const;

export async function mountWorldScreen(
  container: HTMLElement,
  opts: WorldMountOptions,
): Promise<void> {
  const { signal } = opts;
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
          <span class="coin-readout" id="coin-readout">${icon('coin')}${state.coins}</span>
          <button class="btn" id="btn-open-menu">${icon('menu')}<span>Menu</span></button>
          <span class="hud-fps${settings.showFps ? '' : ' hidden'}" id="fps-readout">-- FPS</span>
        </div>
      </div>

      <div class="tutorial-toast hidden" id="tutorial-toast"></div>
      <button class="interact-prompt hidden" id="interact-prompt"></button>

      <!-- Dialogue Box -->
      <div class="dialogue-box hidden" id="dialogue-box">
        <img class="dialogue-portrait hidden" id="dialogue-portrait" alt="" />
        <div class="dialogue-content">
          <div class="dialogue-speaker" id="dialogue-speaker"></div>
          <div class="dialogue-text" id="dialogue-text" aria-live="polite"></div>
          <div class="dialogue-actions" id="dialogue-actions"></div>
        </div>
      </div>

      <!-- Shop Modal -->
      <div class="battle-result-overlay hidden" id="shop-overlay">
        <div class="result-modal sheet">
          <div class="sheet-head">
            <h2>${NAMES.places.interiorShop}</h2>
            <span class="coin-readout" id="shop-coins"></span>
            <button class="btn" id="shop-close">Leave</button>
          </div>
          <div class="skill-list sheet-body" id="shop-list"></div>
        </div>
      </div>

      <!-- Menu Modal (Items / Save / Settings) -->
      <div class="battle-result-overlay hidden" id="menu-overlay">
        <div class="result-modal sheet">
          <div class="sheet-head">
            <div class="tab-row">
              <button class="btn" data-tab="party">Party</button>
              <button class="btn" data-tab="items">Items</button>
              <button class="btn" data-tab="save">Save</button>
              <button class="btn" data-tab="settings">Settings</button>
            </div>
            <button class="btn" id="menu-close">Close</button>
          </div>
          <div id="menu-body" class="skill-list sheet-body"></div>
        </div>
      </div>

      <div class="hud-bottom-left">
        <span><span class="kbd">WASD</span> Move</span>
        <span><span class="kbd">Shift</span> Run</span>
        <span><span class="kbd">E</span> Interact</span>
        <span><span class="kbd">M</span> Menu</span>
      </div>

      <div class="touch-zone" id="touch-zone" aria-hidden="true">
        <div class="touch-stick" id="touch-stick"><div class="touch-nub" id="touch-nub"></div></div>
      </div>

      <div class="hud-bottom-right">
        <div class="portrait-card" id="party-card"></div>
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

  const partyCardEl = container.querySelector('#party-card') as HTMLElement;

  let activeLines: DialogueLine[] = [];
  let typed = 0;
  let typeTimer = 0;
  let lineIndex = 0;
  let onDialogueDone: (() => void) | null = null;
  let tutorialTimer: number | null = null;
  let pendingToast: string | null = null;

  function showTutorial(key: string, message: string): void {
    if (state.tutorialsShown.includes(key)) return;
    state.tutorialsShown.push(key);
    saveWorldState(state);
    toast(message);
  }

  function toast(message: string): void {
    // Wait for any open conversation to finish rather than covering it
    if (!dlgBox.classList.contains('hidden')) {
      pendingToast = message;
      return;
    }
    tutorialEl.textContent = message;
    tutorialEl.style.top = '';
    tutorialEl.classList.remove('hidden');
    const hud = container.querySelector('.hud-top-left')!.getBoundingClientRect();
    const box = tutorialEl.getBoundingClientRect();
    if (box.left < hud.right + 8 && box.top < hud.bottom + 6) tutorialEl.style.top = `${Math.round(hud.bottom + 8)}px`;
    if (tutorialTimer) window.clearTimeout(tutorialTimer);
    tutorialTimer = window.setTimeout(() => tutorialEl.classList.add('hidden'), 6500);
  }

  function currentObjective(): string {
    if (state.bossDefeated) return 'The Seventh Bell is ringing. Say hello to the town.';
    if (!state.metTamsin) return `Ask around, then meet ${NAMES.heroes.tamsin.short} at ${NAMES.places.interiorInn}`;
    if (!state.hasBelfryKey) return `Find the ${NAMES.quests.belfryKey} on ${NAMES.places.forest}`;
    if (!state.puzzleSolved) return state.zone === 'dungeon' ? 'Wake the three bells' : `Unlock ${NAMES.places.dungeon}, between the shop and the inn`;
    return 'Climb through the Summit Arch';
  }

  function sideQuest(): string {
    if (state.questStage === 'started') return `${NAMES.quests.missingClapper}: search the east end of the path`;
    if (state.questStage === 'has_clapper') return `${NAMES.quests.missingClapper}: return it to ${NAMES.npcs.harrow}`;
    return '';
  }

  function updateHudMeta(): void {
    coinEl.innerHTML = `${icon('coin')}${state.coins}`;
    shopCoinsEl.innerHTML = `${icon('coin')}${state.coins}`;
    const side = sideQuest();
    questPillEl.innerHTML = `<div>${currentObjective()}</div>${side ? `<div class="quest-side">${side}</div>` : ''}`;
    const heroes = state.metTamsin ? (['rowan', 'tamsin'] as const) : (['rowan'] as const);
    partyCardEl.innerHTML = heroes
      .map((id) => {
        const h = state.party[id];
        const max = statsForLevel(id, h.level).maxHp;
        return `<div class="party-mini"><img src="${portrait(id, h.hp < max * 0.4 ? 'hurt' : 'neutral')}" alt="" />
          <div class="portrait-meta"><span class="portrait-name">${NAMES.heroes[id].short}</span>
          <div class="bar-track"><div class="bar-fill hp" style="width:${(h.hp / max) * 100}%"></div></div></div></div>`;
      })
      .join('');
  }

  function renderDialogueLine(): void {
    const line = activeLines[lineIndex];
    if (!line) return;
    dlgBox.classList.remove('hidden');
    dlgSpeaker.textContent = line.speaker;
    startTyping(line.text);
    if (line.portrait) {
      dlgPortrait.src = line.portrait;
      dlgPortrait.classList.remove('hidden');
    } else {
      dlgPortrait.classList.add('hidden');
    }
    const isLast = lineIndex + 1 >= activeLines.length;
    dlgActions.innerHTML = `
      ${activeLines.length > 2 ? `<button class="btn" id="dlg-skip">Skip</button>` : ''}
      <button class="btn btn-primary" id="dlg-next">${isLast ? 'Done' : 'Next'}</button>
    `;
    dlgActions.querySelector('#dlg-skip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      finishTyping();
      lineIndex = activeLines.length;
      advanceDialogue();
    });
  }

  function startTyping(text: string): void {
    window.clearInterval(typeTimer);
    typed = 0;
    // Lay out the full line up front (invisible), so the box never reflows while typing
    const shown = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'untyped';
    rest.textContent = text;
    dlgText.replaceChildren(shown, rest);
    typeTimer = window.setInterval(() => {
      typed++;
      shown.textContent = text.slice(0, typed);
      rest.textContent = text.slice(typed);
      if (typed >= text.length) finishTyping();
    }, TEXT_SPEED_MS[settings.textSpeed]);
  }

  /** Returns true if it cut a line short, false if the line was already complete. */
  function finishTyping(): boolean {
    window.clearInterval(typeTimer);
    const line = activeLines[lineIndex];
    if (!line || typed >= line.text.length) return false;
    typed = line.text.length;
    dlgText.textContent = line.text;
    return true;
  }

  function openDialogue(lines: DialogueLine[], done?: () => void): void {
    activeLines = lines;
    lineIndex = 0;
    onDialogueDone = done ?? null;
    scene.setModalOpen(true);
    promptBtn.classList.add('hidden');
    if (!tutorialEl.classList.contains('hidden')) {
      pendingToast = tutorialEl.textContent;
      tutorialEl.classList.add('hidden');
    }
    renderDialogueLine();
  }

  function advanceDialogue(): void {
    if (finishTyping()) return;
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
      if (pendingToast && dlgBox.classList.contains('hidden')) {
        const text = pendingToast;
        pendingToast = null;
        toast(text);
      }
    }
  }

  // === TABBED MENU MODAL (Items / 3 Save Slots / Settings) ===
  const menuOverlay = container.querySelector('#menu-overlay') as HTMLElement;
  const menuBody = container.querySelector('#menu-body') as HTMLElement;
  let menuTab: 'party' | 'items' | 'save' | 'settings' = 'party';

  function renderMenuBody(): void {
    menuOverlay.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('active', (b as HTMLElement).dataset.tab === menuTab);
    });
    menuBody.innerHTML = '';

    if (menuTab === 'party') {
      for (const id of state.metTamsin ? (['rowan', 'tamsin'] as const) : (['rowan'] as const)) {
        const h = state.party[id];
        const st = statsForLevel(id, h.level);
        const skills = Object.values(SKILLS).filter((k) => k.owner === id && !k.resonanceOnly && k.spCost > 0);
        const row = document.createElement('div');
        row.className = 'party-row';
        row.innerHTML = `
          <img src="${portrait(id, 'neutral')}" alt="" />
          <div>
            <strong>${NAMES.heroes[id].full}</strong> <span class="skill-desc">${NAMES.heroes[id].role} · Lv.${h.level} · ${h.xp}/${XP_PER_LEVEL} XP</span>
            <div class="party-stats"><span>HP ${h.hp}/${st.maxHp}</span><span>SP ${h.sp}/${st.maxSp}</span><span>ATK ${st.atk}</span><span>DEF ${st.def}</span><span>SPD ${st.speed}</span></div>
            <div class="skill-desc">${skills.map((k) => k.name).join(' · ')}</div>
          </div>`;
        menuBody.appendChild(row);
      }
      return;
    }

    if (menuTab === 'items') {
      for (const item of Object.values(ITEMS)) {
        const count = state.inventory[item.id] ?? 0;
        const row = document.createElement('div');
        row.className = 'skill-row';
        row.innerHTML = `<div><strong>${item.name}</strong><div class="skill-desc">${item.description}</div></div><span class="skill-cost">×${count}</span>`;
        if (item.healHp || item.healSp) {
          const use = document.createElement('div');
          use.className = 'row-actions';
          for (const id of state.metTamsin ? (['rowan', 'tamsin'] as const) : (['rowan'] as const)) {
            const h = state.party[id];
            const st = statsForLevel(id, h.level);
            const full = item.healHp ? h.hp >= st.maxHp : h.sp >= st.maxSp;
            const btn = document.createElement('button');
            btn.className = 'btn';
            btn.textContent = NAMES.heroes[id].short;
            btn.disabled = count <= 0 || full;
            btn.onclick = () => {
              state.inventory[item.id] = count - 1;
              h.hp = Math.min(st.maxHp, h.hp + (item.healHp ?? 0));
              h.sp = Math.min(st.maxSp, h.sp + (item.healSp ?? 0));
              saveWorldState(state);
              soundEngine.playHeal();
              updateHudMeta();
              renderMenuBody();
            };
            use.appendChild(btn);
          }
          row.appendChild(use);
        }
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
            <div class="skill-desc">${s.exists ? `${ZONES[s.zone as keyof typeof ZONES]?.name ?? ''} · ${s.coins} coins · ${formatPlayTime(s.playSeconds ?? 0)}` : 'Empty slot'}</div>
          </div>
          <div class="row-actions">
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
            opts.onLoadedSave();
          }
        });
        menuBody.appendChild(row);
      }
      const quit = document.createElement('button');
      quit.className = 'btn btn-lg';
      quit.textContent = 'Save and quit to title';
      quit.onclick = () => {
        saveWorldState(state);
        opts.onQuitToTitle();
      };
      menuBody.appendChild(quit);
      return;
    }

    // Settings tab
    const slider = (key: 'masterVol' | 'musicVol' | 'sfxVol', label: string) =>
      `<label class="setting-row"><span>${label}</span><input type="range" data-vol="${key}" min="0" max="1" step="0.05" value="${settings[key]}" /></label>`;
    const choices = (key: string, label: string, options: Array<[string, string]>, value: string) =>
      `<div class="setting-row"><span>${label}</span><div class="row-actions">${options
        .map(([v, text]) => `<button class="btn ${v === value ? 'active' : ''}" data-set="${key}" data-value="${v}">${text}</button>`)
        .join('')}</div></div>`;
    const onOff: Array<[string, string]> = [['on', 'On'], ['off', 'Off']];
    menuBody.innerHTML = `
      ${slider('masterVol', 'Master volume')}
      ${slider('musicVol', 'Music')}
      ${slider('sfxVol', 'Sound effects')}
      ${choices('textSpeed', 'Text speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], settings.textSpeed)}
      ${choices('timingEnabled', 'Timed hits', onOff, settings.timingEnabled ? 'on' : 'off')}
      ${choices('reduceShake', 'Reduce shake and flashing', onOff, settings.reduceShake ? 'on' : 'off')}
      ${choices('graphicsPreset', 'Graphics', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], settings.graphicsPreset)}
      ${choices('showFps', 'Show FPS', onOff, settings.showFps ? 'on' : 'off')}
    `;
    menuBody.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((input) => {
      input.addEventListener('input', () => {
        settings[input.dataset.vol as 'masterVol' | 'musicVol' | 'sfxVol'] = Number(input.value);
        saveSettings(settings);
      });
    });
    menuBody.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.value!;
        switch (btn.dataset.set) {
          case 'textSpeed': settings.textSpeed = v as typeof settings.textSpeed; break;
          case 'timingEnabled': settings.timingEnabled = v === 'on'; break;
          case 'reduceShake': settings.reduceShake = v === 'on'; break;
          case 'showFps':
            settings.showFps = v === 'on';
            fpsEl.classList.toggle('hidden', !settings.showFps);
            break;
          case 'graphicsPreset':
            settings.graphicsPreset = v as GraphicsPreset;
            scene.setPreset(settings.graphicsPreset);
            break;
        }
        saveSettings(settings);
        soundEngine.playMenuClick();
        const focused = [btn.dataset.set, v];
        renderMenuBody();
        menuBody.querySelector<HTMLElement>(`[data-set="${focused[0]}"][data-value="${focused[1]}"]`)?.focus();
      });
    });
  }

  function setMenuOpen(open: boolean): void {
    soundEngine.playMenuClick();
    menuOverlay.classList.toggle('hidden', !open);
    scene.setModalOpen(open);
    if (open) {
      renderMenuBody();
      menuNav.focusFirst();
    }
  }
  container.querySelector('#btn-open-menu')?.addEventListener('click', () => setMenuOpen(true));
  container.querySelector('#menu-close')?.addEventListener('click', () => setMenuOpen(false));
  menuOverlay.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      menuTab = (b as HTMLElement).dataset.tab as typeof menuTab;
      soundEngine.playMenuClick();
      renderMenuBody();
    });
  });

  function openShop(): void {
    scene.setModalOpen(true);
    shopOverlay.classList.remove('hidden');
    shopListEl.innerHTML = '';
    shopCoinsEl.innerHTML = `${icon('coin')}${state.coins}`;
    for (const item of SHOP_CATALOG) {
      const owned = state.inventory[item.id] ?? 0;
      const row = document.createElement('div');
      row.className = 'skill-row';
      row.innerHTML = `
        <div>
          <strong>${item.name}</strong> <span class="skill-desc">You have ${owned}</span>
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
        shopListEl.querySelectorAll<HTMLElement>('button')[SHOP_CATALOG.indexOf(item)]?.focus();
      });
      shopListEl.appendChild(row);
    }
  }

  function closeShop(): void {
    soundEngine.playMenuClick();
    shopOverlay.classList.add('hidden');
    scene.setModalOpen(false);
  }
  shopCloseBtn.onclick = closeShop;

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
        showTutorial('town_intro', `The glowing rings are doors. ${NAMES.npcs.harrow}'s shop is the middle house, ${NAMES.places.interiorInn} is just east of it.`);
      } else if (zone.id === 'forest') {
        showTutorial('forest_stealth', 'Patrols can be avoided. Touch one from behind and you strike first.');
      } else if (zone.id === 'dungeon') {
        showTutorial('belfry_puzzle', 'Three silent bells and a sealed arch. Listen to each voice, or read the plaque by the door.');
      }
      saveWorldState(state);
      updateHudMeta();
    },
    onPrompt: (label) => {
      if (label) {
        promptBtn.innerHTML = `<span class="kbd">E</span> ${label}`;
        promptBtn.classList.remove('hidden');
      } else {
        promptBtn.classList.add('hidden');
      }
    },
    onTalkNpc: (npc: NpcDef) => {
      if (npc.joinsParty) {
        openDialogue(npc.lines, () => {
          state.metTamsin = true;
          saveWorldState(state);
          soundEngine.playHeal();
          scene.refreshParty();
          updateHudMeta();
          toast(`${NAMES.heroes.tamsin.full} joined the party!`);
        });
        return;
      }

      if (state.bossDefeated && npc.postBossLines) {
        openDialogue(npc.postBossLines, npc.isShop ? () => openShop() : undefined);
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
          openDialogue(npc.questDoneLines ?? npc.lines, () => openShop());
        }
        return;
      }

      if (npc.isInn) {
        openDialogue(npc.lines, () => {
          soundEngine.playHeal();
          restParty(state.party);
          saveWorldState(state);
          updateHudMeta();
          toast('You rest by the hearth. HP and SP fully restored.');
        });
        return;
      }

      openDialogue(npc.lines);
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
            { speaker: NAMES.places.dungeon, text: 'Three notes lock into harmony. Above you, the Summit Arch blazes gold.' },
          ]);
        } else {
          toast(`The ${bell.label} holds its note. ${state.bellSequence.length} of 3.`);
        }
      } else {
        state.bellSequence = [];
        soundEngine.playGuardClang();
        scene.updatePuzzleGlow();
        toast('The notes clash and fall silent. Lowest voice first, then climb.');
      }
    },
    onSummit: () => {
      if (state.puzzleSolved) {
        saveWorldState(state);
        soundEngine.playBreakShatter();
        opts.onEnterBoss();
      } else {
        openDialogue([
          { speaker: 'Sealed Arch', text: 'Three silent notches bar the stair. The bells in this room are waiting for a song that climbs.' },
        ]);
      }
    },
    onLockedPortal: (portal) => {
      if (portal.lockedLines) openDialogue(portal.lockedLines);
    },
    onEncounter: (enemy: PatrolEnemyDef, firstStrike: boolean) => {
      saveWorldState(state);
      soundEngine.playBreakShatter();
      opts.onEnterBattle(enemy, firstStrike);
    },
    onFps: (fps) => {
      fpsEl.textContent = `${fps} FPS`;
    },
  });

  // Lets scripts/playthrough.cjs see where Rowan is; stripped from production builds
  if (import.meta.env.DEV) Object.assign(window, { __world: scene, __worldState: state });

  promptBtn.onclick = () => scene.triggerInteract();

  window.addEventListener(
    'keydown',
    (e) => {
      const key = e.key.toLowerCase();
      const talking = !dlgBox.classList.contains('hidden');
      if (key === 'm' || (key === 'escape' && menuOverlay.classList.contains('hidden'))) {
        if (!talking && shopOverlay.classList.contains('hidden')) {
          e.stopImmediatePropagation();
          setMenuOpen(menuOverlay.classList.contains('hidden'));
        }
        return;
      }
      if (talking && !e.repeat && [' ', 'e', 'enter'].includes(key)) {
        e.preventDefault();
        advanceDialogue();
      }
    },
    { signal },
  );
  // Tap anywhere on the box to continue
  dlgBox.addEventListener('click', () => advanceDialogue());

  const menuNav = attachMenuNav({
    getRoot: () =>
      !menuOverlay.classList.contains('hidden')
        ? menuOverlay
        : !shopOverlay.classList.contains('hidden')
          ? shopOverlay
          : !dlgBox.classList.contains('hidden')
            ? dlgBox
            : null,
    onBack: () => {
      if (!menuOverlay.classList.contains('hidden')) setMenuOpen(false);
      else if (!shopOverlay.classList.contains('hidden')) closeShop();
    },
    onConfirm: undefined,
    signal,
  });

  attachTouchStick(
    container.querySelector('#touch-zone') as HTMLElement,
    container.querySelector('#touch-stick') as HTMLElement,
    container.querySelector('#touch-nub') as HTMLElement,
    (x, y) => scene.setTouchVector(x, y),
  );

  updateHudMeta();
  scene.setPreset(settings.graphicsPreset);
  signal.addEventListener('abort', () => {
    window.clearInterval(typeTimer);
    if (tutorialTimer) window.clearTimeout(tutorialTimer);
    scene.dispose();
  });
  await scene.init();
  if (signal.aborted) return;

  if (opts.cutscene) openDialogue(opts.cutscene, opts.onCutsceneDone);
}
