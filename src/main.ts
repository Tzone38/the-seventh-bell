import './styles/main.css';
import { soundEngine } from './audio/soundEngine';
import { getCurrentRoute } from './config/paths';
import { CLOSING_SCENE, OPENING_SCENE, QUIET_MOMENT_SCENE } from './data/storyScenes';
import type { EncounterId } from './game/battle/types';
import { createParty, restParty } from './game/party';
import { createDefaultWorldState, loadWorldState, resetWorldState, saveWorldState } from './game/world/worldState';
import type { DialogueLine, PatrolEnemyDef, WorldState } from './game/world/types';
import { mountBattleScreen, type BattleOutcome } from './ui/battleScreen';
import { mountEndScreen } from './ui/endScreen';
import { mountTitleScreen } from './ui/titleScreen';
import { mountViewer } from './ui/viewer';
import { mountWorldScreen } from './ui/worldUI';

const app = document.getElementById('app')!;

let current: AbortController | null = null;

/** Tear down whatever is on screen (render loops, listeners, GPU memory) and mount the next screen. */
function show(mount: (signal: AbortSignal) => void | Promise<void>): void {
  current?.abort();
  const controller = new AbortController();
  current = controller;
  Promise.resolve()
    .then(() => mount(controller.signal))
    .catch((err) => {
      if (!controller.signal.aborted) showBootError(err);
    });
}

function showBootError(err: unknown): void {
  console.error(err);
  app.innerHTML = `
    <div class="boot-error">
      <h2>Something went wrong</h2>
      <pre></pre>
      <button class="btn btn-primary btn-lg">Reload</button>
    </div>
  `;
  app.querySelector('pre')!.textContent = String(err);
  app.querySelector('button')!.onclick = () => window.location.reload();
}

/** Write a finished battle's party, items and elapsed time back into the save. */
function applyOutcome(ws: WorldState, outcome: BattleOutcome): void {
  ws.playSeconds += outcome.seconds;
  if (outcome.result === 'defeat') return;
  ws.party = outcome.party;
  ws.inventory = outcome.inventory;
}

function sendHome(ws: WorldState): void {
  const { zone, playerX, playerZ } = createDefaultWorldState();
  Object.assign(ws, { zone, playerX, playerZ });
  restParty(ws.party);
}

function launchBattle(encounterId: EncounterId, firstStrike: boolean, patrol: PatrolEnemyDef | null): void {
  const ws = loadWorldState();
  show((signal) =>
    mountBattleScreen(app, {
      encounterId,
      party: ws.party,
      inventory: ws.inventory,
      firstStrikeBonus: firstStrike,
      setting: ws.zone === 'dungeon' ? 'belfry' : ws.zone === 'forest' ? 'forest' : 'bridge',
      signal,
      onRetry: () => launchBattle(encounterId, firstStrike, patrol),
      onExit: (outcome) => {
        applyOutcome(ws, outcome);
        if (outcome.result === 'victory' && patrol) {
          ws.defeatedEnemies.push(patrol.id);
          ws.coins += patrol.rewardCoins;
          if (patrol.dropsKey) ws.hasBelfryKey = true;
        } else if (outcome.result === 'defeat') {
          sendHome(ws);
        } else if (outcome.result === 'fled') {
          // Step back toward the way in, out of the patrol's reach
          ws.playerX = Math.max(-9.2, ws.playerX - 2.6);
        }
        saveWorldState(ws);
        launchWorld();
      },
    }),
  );
}

function launchBoss(standalone = false): void {
  // Opened from the title menu, the boss uses a prepared party and leaves the save alone
  const ws = standalone ? { ...createDefaultWorldState(), party: createParty(4) } : loadWorldState();
  show((signal) =>
    mountBattleScreen(app, {
      encounterId: 'boss',
      party: ws.party,
      inventory: ws.inventory,
      signal,
      exitLabel: standalone ? 'Back to Title' : 'Ring the Bell',
      onRetry: () => launchBoss(standalone),
      onExit: (outcome) => {
        if (standalone) {
          launchTitle();
          return;
        }
        applyOutcome(ws, outcome);
        sendHome(ws);
        if (outcome.result === 'victory') ws.bossDefeated = true;
        saveWorldState(ws);
        if (outcome.result === 'victory') launchWorld(CLOSING_SCENE, launchEnd);
        else launchWorld();
      },
    }),
  );
}

function launchWorld(cutscene?: DialogueLine[], onCutsceneDone?: () => void): void {
  show((signal) =>
    mountWorldScreen(app, {
      signal,
      cutscene,
      onCutsceneDone,
      onEnterBattle: (patrol, firstStrike) => launchBattle(patrol.encounter, firstStrike, patrol),
      onEnterBoss: () => launchWorld(QUIET_MOMENT_SCENE, () => launchBoss()),
      onLoadedSave: () => launchWorld(),
      onQuitToTitle: launchTitle,
    }),
  );
}

function launchEnd(): void {
  show((signal) =>
    mountEndScreen(app, loadWorldState(), {
      signal,
      onExploreDawnTown: () => launchWorld(),
      onReplay: startNewGame,
      onTitle: launchTitle,
    }),
  );
}

function startNewGame(): void {
  resetWorldState();
  launchWorld(OPENING_SCENE);
}

function launchTitle(): void {
  soundEngine.playTheme('title');
  show((signal) =>
    mountTitleScreen(app, {
      signal,
      onNewGame: startNewGame,
      onContinue: () => launchWorld(),
      onOpenBoss: () => launchBoss(true),
    }),
  );
}

function renderRoute(): void {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const route = hash || window.location.pathname.split('/').pop() || '';
  if (route.startsWith('boss')) launchBoss(true);
  else if (route.startsWith('end')) launchEnd();
  else if (route.startsWith('town')) launchWorld();
  else if (getCurrentRoute() === 'viewer') show((signal) => mountViewer(app, signal));
  else if (getCurrentRoute() === 'battle') launchBattle('carillon', false, null);
  else launchTitle();
}

renderRoute();
window.addEventListener('hashchange', renderRoute);
