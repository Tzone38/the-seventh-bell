import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import { attachMenuNav } from './menuNav';
import type { WorldState } from '../game/world/types';
import { formatPlayTime } from '../game/world/worldState';

export interface EndActions {
  onExploreDawnTown: () => void;
  onReplay: () => void;
  onTitle: () => void;
  signal: AbortSignal;
}

export function mountEndScreen(container: HTMLElement, state: WorldState, actions: EndActions): void {
  soundEngine.playTheme('dawn');

  container.innerHTML = `
    <div class="title-root end-dawn">
      <div class="title-vignette"></div>
      <div class="result-modal" id="end-modal">
        <div class="title-eyebrow">DEMO COMPLETE</div>
        <h2>${NAMES.game.title}</h2>
        <p>
          The Seventh Bell rings clear across <strong>${NAMES.places.town}</strong>.<br />
          Rain breaks into copper dawn—and across the sea, six other bells answer.
        </p>

        <div class="end-stats-grid">
          <div class="end-stat">
            <span>PLAY TIME</span>
            <strong>${formatPlayTime(state.playSeconds)}</strong>
          </div>
          <div class="end-stat">
            <span>COINS</span>
            <strong>${state.coins}</strong>
          </div>
          <div class="end-stat">
            <span>SIDE QUEST</span>
            <strong>${state.questStage === 'completed' ? 'Complete' : state.questStage === 'has_clapper' ? 'Found' : 'Open'}</strong>
          </div>
          <div class="end-stat">
            <span>SECRET AREA</span>
            <strong>${state.discoveredHiddenGrove ? 'Found' : 'Not found'}</strong>
          </div>
        </div>

        <div class="result-actions">
          <button class="btn btn-primary" id="btn-dawn-town">Visit Dawn ${NAMES.places.town}</button>
          <button class="btn" id="btn-replay-demo">Play Again</button>
          <button class="btn" id="btn-title">Title Screen</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#btn-title')?.addEventListener('click', () => actions.onTitle());
  attachMenuNav({ getRoot: () => container.querySelector('#end-modal'), signal: actions.signal }).focusFirst();

  container.querySelector('#btn-dawn-town')?.addEventListener('click', () => {
    soundEngine.playBellNote(523.25, 1.0);
    actions.onExploreDawnTown();
  });

  container.querySelector('#btn-replay-demo')?.addEventListener('click', () => {
    soundEngine.playMenuClick();
    actions.onReplay();
  });
}
