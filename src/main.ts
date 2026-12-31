import './styles/main.css';
import { getCurrentRoute } from './config/paths';
import { loadWorldState, saveWorldState } from './game/world/worldState';
import { mountBattleScreen } from './ui/battleScreen';
import { mountViewer } from './ui/viewer';
import { mountWorldScreen } from './ui/worldUI';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

function showBootError(err: unknown): void {
  console.error(err);
  if (!app) return;
  app.innerHTML = `
    <div style="padding:32px; color:#eae3d2; font-family:monospace;">
      <h2 style="color:#c94d3b;">Startup Error</h2>
      <pre style="margin-top:12px; white-space:pre-wrap;">${String(err)}</pre>
    </div>
  `;
}

function launchWorld(): void {
  if (!app) return;
  mountWorldScreen(app, (firstStrike, enemyId, rewardCoins) => {
    mountBattleScreen(app, {
      firstStrikeBonus: firstStrike,
      onExit: (victory) => {
        const ws = loadWorldState();
        if (victory) {
          if (!ws.defeatedEnemies.includes(enemyId)) {
            ws.defeatedEnemies.push(enemyId);
          }
          ws.coins += rewardCoins;
          saveWorldState(ws);
        } else {
          // Return gently to Vellbridge if defeated
          ws.zone = 'town';
          ws.playerX = -0.2;
          ws.playerZ = 1.45;
          saveWorldState(ws);
        }
        launchWorld();
      },
    }).catch(showBootError);
  }).catch(showBootError);
}

function renderRoute(): void {
  if (!app) return;
  const route = getCurrentRoute();
  if (route === 'viewer') {
    mountViewer(app).catch(showBootError);
  } else if (route === 'battle') {
    mountBattleScreen(app).catch(showBootError);
  } else {
    launchWorld();
  }
}

renderRoute();

window.addEventListener('hashchange', () => {
  window.location.reload();
});
