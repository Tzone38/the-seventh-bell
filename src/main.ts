import './styles/main.css';
import { mountCanalTownArtTest } from './render/canalTownArtTest';
import { mountViewer } from './ui/viewer';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

const isViewerRoute = window.location.pathname.startsWith('/viewer');

const boot = isViewerRoute ? mountViewer(app) : mountCanalTownArtTest(app);

boot.catch((err) => {
  console.error(err);
  app.innerHTML = `
    <div style="padding:32px; color:#eae3d2; font-family:monospace;">
      <h2 style="color:#c94d3b;">Startup Error</h2>
      <pre style="margin-top:12px; white-space:pre-wrap;">${String(err)}</pre>
    </div>
  `;
});
