import { soundEngine } from '../audio/soundEngine';
import { NAMES } from '../config/names';
import type { WorldState } from '../game/world/types';
import { formatPlayTime } from '../game/world/worldState';

export interface EndActions {
  onExploreDawnTown: () => void;
  onReplay: () => void;
}

export function mountEndScreen(container: HTMLElement, state: WorldState, actions: EndActions): void {
  soundEngine.playTheme('dawn');

  container.innerHTML = `
    <div class="title-root end-dawn">
      <div class="title-vignette"></div>
      <div class="result-modal" style="position:relative; z-index:4; width:min(520px, 92vw);">
        <div class="title-eyebrow" style="margin-bottom:6px;">DEMO COMPLETE</div>
        <h2 style="font-size:32px; margin-bottom:10px;">${NAMES.game.title}</h2>
        <p style="font-size:14px; color:var(--text-main); line-height:1.6;">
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
            <strong>🪙 ${state.coins}</strong>
          </div>
          <div class="end-stat">
            <span>SIDE QUEST</span>
            <strong>${state.questStage === 'completed' ? 'Complete' : state.questStage === 'has_clapper' ? 'Found' : 'Open'}</strong>
          </div>
          <div class="end-stat">
            <span>SECRET AREA</span>
            <strong>${state.discoveredHiddenGrove ? 'Found' : 'Hidden'}</strong>
          </div>
        </div>

        <div class="result-actions" style="flex-wrap:wrap;">
          <button class="btn btn-primary" id="btn-dawn-town">Visit Dawn ${NAMES.places.town}</button>
          <button class="btn" id="btn-replay-demo">↻ Replay Demo</button>
          <a href="#/viewer" class="btn">Sprite Viewer</a>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#btn-dawn-town')?.addEventListener('click', () => {
    soundEngine.playBellNote(523.25, 1.0);
    actions.onExploreDawnTown();
  });

  container.querySelector('#btn-replay-demo')?.addEventListener('click', () => {
    soundEngine.playMenuClick();
    actions.onReplay();
  });
}
