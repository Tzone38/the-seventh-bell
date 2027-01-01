import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { ZONES } from '../data/worldData';
import { attachMenuNav } from './menuNav';
import { formatPlayTime, hasAutosave, listSaveSlots, loadFromSlot } from '../game/world/worldState';

export interface TitleActions {
  onNewGame: () => void;
  onContinue: () => void;
  onOpenBoss: () => void;
  signal: AbortSignal;
}

export function mountTitleScreen(container: HTMLElement, actions: TitleActions): void {
  const canContinue = hasAutosave();
  const slots = listSaveSlots();

  container.innerHTML = `
    <div class="title-root">
      <div class="title-bg-layer title-sky"></div>
      <div class="title-belfry">
        <div class="belfry-spire"></div>
        <div class="belfry-body"><div class="belfry-slit"></div></div>
      </div>
      <div class="title-canal">
        <div class="canal-shimmer"></div>
        <div class="canal-shimmer s2"></div>
      </div>
      <div class="title-rain" id="title-rain"></div>
      <div class="title-vignette"></div>

      <div class="title-card">
        <div class="title-eyebrow">ORIGINAL JRPG TECH DEMO</div>
        <h1 class="title-heading">${NAMES.game.title}</h1>
        <p class="title-tagline">Six great bells keep the tide and memory steady. <br />The Seventh has gone silent.</p>

        <div class="title-menu">
          ${canContinue ? `<button class="btn btn-primary title-btn" id="btn-continue">Continue</button>` : ''}
          <button class="btn ${canContinue ? '' : 'btn-primary'} title-btn" id="btn-new-game">New Game</button>
          <button class="btn title-btn" id="btn-load-slots">Load Game</button>
          <button class="btn title-btn" id="btn-boss-rush">Boss Battle</button>
          <div class="title-sub-links">
            <a href="#/viewer" class="btn">Sprite Viewer</a>
          </div>
        </div>

        <div class="title-slots hidden" id="title-slots">
          
          ${slots
            .map(
              (s) => `
            <button class="skill-row" data-slot="${s.slot}" ${!s.exists ? 'disabled' : ''}>
              <div>
                <strong>Slot ${s.slot}</strong>
                <div class="skill-desc">${s.exists ? `${ZONES[s.zone as keyof typeof ZONES]?.name ?? ''} · ${s.coins} coins · ${formatPlayTime(s.playSeconds ?? 0)}${s.bossDefeated ? ' · Dawn' : ''}` : 'Empty'}</div>
              </div>
              <span class="skill-cost">${s.exists ? 'LOAD' : '—'}</span>
            </button>`,
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  // Populate animated rain streaks
  const rainEl = container.querySelector('#title-rain')!;
  for (let i = 0; i < 42; i++) {
    const drop = document.createElement('span');
    drop.className = 'rain-drop';
    drop.style.left = `${Math.random() * 100}%`;
    drop.style.animationDuration = `${0.65 + Math.random() * 0.55}s`;
    drop.style.animationDelay = `${Math.random() * 1.4}s`;
    drop.style.opacity = `${0.2 + Math.random() * 0.35}`;
    rainEl.appendChild(drop);
  }

  const unlockMusic = () => {
    soundEngine.playTheme('title');
  };
  window.addEventListener('pointerdown', unlockMusic, { once: true, signal: actions.signal });
  window.addEventListener('keydown', unlockMusic, { once: true, signal: actions.signal });
  attachMenuNav({
    getRoot: () => container.querySelector('.title-card'),
    onBack: () => slotsBox.classList.add('hidden'),
    signal: actions.signal,
  });

  container.querySelector('#btn-new-game')?.addEventListener('click', () => {
    soundEngine.playBellNote(440, 0.9);
    actions.onNewGame();
  });

  container.querySelector('#btn-continue')?.addEventListener('click', () => {
    soundEngine.playMenuClick();
    actions.onContinue();
  });

  const slotsBox = container.querySelector('#title-slots') as HTMLElement;
  container.querySelector('#btn-load-slots')?.addEventListener('click', () => {
    soundEngine.playMenuClick();
    slotsBox.classList.toggle('hidden');
  });

  slotsBox.querySelectorAll('[data-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = Number((btn as HTMLElement).dataset.slot) as 1 | 2 | 3;
      if (loadFromSlot(slot)) {
        soundEngine.playMenuClick();
        actions.onContinue();
      }
    });
  });

  container.querySelector('#btn-boss-rush')?.addEventListener('click', () => {
    soundEngine.playBreakShatter();
    actions.onOpenBoss();
  });
}
