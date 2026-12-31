import './styles/main.css';
import { getCurrentRoute } from './config/paths';
import { mountCanalTownArtTest } from './render/canalTownArtTest';
import { mountBattleScreen } from './ui/battleScreen';
import { mountViewer } from './ui/viewer';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

function renderRoute(): void {
  if (!app) return;
  const route = getCurrentRoute();
  const boot =
    route === 'viewer'
      ? mountViewer(app)
      : route === 'battle'
        ? mountBattleScreen(app)
        : mountCanalTownArtTest(app);

  boot.catch((err) => {
    console.error(err);
    app.innerHTML = `
      <div style="padding:32px; color:#eae3d2; font-family:monospace;">
        <h2 style="color:#c94d3b;">Startup Error</h2>
        <pre style="margin-top:12px; white-space:pre-wrap;">${String(err)}</pre>
      </div>
    `;
  });
}

renderRoute();

// Support instant hash navigation on GitHub Pages / mobile without full reload glitches
window.addEventListener('hashchange', () => {
  window.location.reload();
});
