import './styles/main.css';
import { getCurrentRoute } from './config/paths';
import { CLOSING_SCENE, OPENING_SCENE, QUIET_MOMENT_SCENE } from './data/storyScenes';
import { loadWorldState, resetWorldState, saveWorldState } from './game/world/worldState';
import { mountBattleScreen } from './ui/battleScreen';
import { mountEndScreen } from './ui/endScreen';
import { mountTitleScreen } from './ui/titleScreen';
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

function launchBossFlow(): void {
  if (!app) return;
  mountBattleScreen(app, {
    isBoss: true,
    onExit: (victory) => {
      const ws = loadWorldState();
      if (victory) {
        ws.bossDefeated = true;
        ws.zone = 'town';
        ws.playerX = -0.2;
        ws.playerZ = 1.45;
        saveWorldState(ws);
        // Show Closing Scene inside dawn town then transition to End Screen!
        mountWorldScreen(app, {
          introCutscene: CLOSING_SCENE,
          onEnterBattle: (fs, id, coins) => launchBattle(fs, id, coins),
          onEnterBoss: () => launchBossFlow(),
        })
          .then(() => {
            // Also provide direct End Screen view via #/end
            const endBtn = document.createElement('a');
            endBtn.href = '#/end';
            endBtn.className = 'btn btn-primary';
            endBtn.textContent = '★ End Screen';
            endBtn.style.cssText = 'position:absolute; bottom:18px; left:50%; transform:translateX(-50%); z-index:20;';
            app.appendChild(endBtn);
          })
          .catch(showBootError);
      } else {
        launchWorld();
      }
    },
  }).catch(showBootError);
}

function launchBattle(firstStrike: boolean, enemyId: string, rewardCoins: number): void {
  if (!app) return;
  mountBattleScreen(app, {
    firstStrikeBonus: firstStrike,
    onExit: (victory) => {
      const ws = loadWorldState();
      if (victory) {
        if (!ws.defeatedEnemies.includes(enemyId)) ws.defeatedEnemies.push(enemyId);
        ws.coins += rewardCoins;
        saveWorldState(ws);
      } else {
        ws.zone = 'town';
        ws.playerX = -0.2;
        ws.playerZ = 1.45;
        saveWorldState(ws);
      }
      launchWorld();
    },
  }).catch(showBootError);
}

function launchWorld(introCutscene?: typeof OPENING_SCENE): void {
  if (!app) return;
  mountWorldScreen(app, {
    introCutscene,
    onEnterBattle: (fs, id, coins) => launchBattle(fs, id, coins),
    onEnterBoss: () => {
      mountWorldScreen(app, {
        introCutscene: QUIET_MOMENT_SCENE,
        onEnterBattle: (fs, id, coins) => launchBattle(fs, id, coins),
        onEnterBoss: () => launchBossFlow(),
      }).catch(showBootError);
      window.setTimeout(() => launchBossFlow(), 100);
    },
  }).catch(showBootError);
}

function renderRoute(): void {
  if (!app) return;
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/boss')) {
    launchBossFlow();
    return;
  }
  if (hash.startsWith('/end')) {
    mountEndScreen(app, loadWorldState(), {
      onExploreDawnTown: () => {
        const ws = loadWorldState();
        ws.bossDefeated = true;
        ws.zone = 'town';
        saveWorldState(ws);
        launchWorld();
      },
      onReplay: () => {
        resetWorldState();
        launchWorld(OPENING_SCENE);
      },
    });
    return;
  }
  if (hash.startsWith('/town')) {
    launchWorld();
    return;
  }

  const route = getCurrentRoute();
  if (route === 'viewer') {
    mountViewer(app).catch(showBootError);
  } else if (route === 'battle') {
    mountBattleScreen(app).catch(showBootError);
  } else {
    mountTitleScreen(app, {
      onNewGame: () => {
        resetWorldState();
        launchWorld(OPENING_SCENE);
      },
      onContinue: () => launchWorld(),
      onOpenBoss: () => launchBossFlow(),
    });
  }
}

renderRoute();

window.addEventListener('hashchange', () => {
  window.location.reload();
});
