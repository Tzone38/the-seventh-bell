import { NAMES } from '../config/names';
import { assetUrl } from '../config/paths';
import type { SpriteAtlasMeta } from '../game/types';

interface AtlasOption {
  id: string;
  label: string;
  metaUrl: string;
  note?: string;
}

const ATLAS_OPTIONS: AtlasOption[] = [
  {
    id: 'rowan_field',
    label: `${NAMES.heroes.rowan.short} — Field (96×128)`,
    metaUrl: '/assets/sprites/rowan/field.json',
    note: '4 dirs: idle, walk (6f), run (6f), interact',
  },
  {
    id: 'rowan_battle',
    label: `${NAMES.heroes.rowan.short} — Battle (256×256)`,
    metaUrl: '/assets/sprites/rowan/battle.json',
    note: 'KO, victory & Resonance pending image-gen quota',
  },
  {
    id: 'tamsin_battle',
    label: `${NAMES.heroes.tamsin.short} — Battle (stand-in)`,
    metaUrl: '/assets/sprites/tamsin/battle.json',
    note: 'HSV stand-in until unique lance sheets generate',
  },
  {
    id: 'mire_clapper_battle',
    label: `${NAMES.enemies.mireClapper} (256×256)`,
    metaUrl: '/assets/sprites/mire_clapper/battle.json',
    note: 'Idle packed; attack/hurt/defeat pending image-gen quota',
  },
];

type BgMode = 'dark' | 'light' | 'ingame' | 'alpha';

interface LoadedAtlas {
  meta: SpriteAtlasMeta;
  image: HTMLImageElement;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadAtlas(url: string): Promise<LoadedAtlas> {
  const res = await fetch(assetUrl(url));
  if (!res.ok) throw new Error(`Failed to load atlas metadata: ${url}`);
  const meta = (await res.json()) as SpriteAtlasMeta;
  const image = await loadImage(assetUrl(meta.sheet));
  return { meta, image };
}

export async function mountViewer(container: HTMLElement): Promise<void> {
  const loaded = new Map<string, LoadedAtlas>();
  await Promise.all(
    ATLAS_OPTIONS.map(async (opt) => {
      loaded.set(opt.id, await loadAtlas(opt.metaUrl));
    }),
  );

  let selectedAtlasId = ATLAS_OPTIONS[0].id;
  let selectedAnim = Object.keys(loaded.get(selectedAtlasId)!.meta.animations)[0];
  let bgMode: BgMode = 'ingame';
  let zoom = 3;
  let speed = 1;
  let playing = true;
  let showGrid = false;
  let showAnchor = true;
  let onionSkin = false;
  let frameIndex = 0;
  let accumMs = 0;
  let rafId = 0;
  let lastTs = performance.now();

  container.innerHTML = `
    <div class="viewer-shell">
      <header class="viewer-header">
        <div class="viewer-brand">
          <h1>${NAMES.game.title} — Sprite Viewer</h1>
          <span>QA Gate: check foot anchor, halos, flicker, outfit consistency &amp; loops</span>
        </div>
        <div style="display:flex; gap:8px;">
          <a href="#/battle" class="btn">⚔ Battle</a>
          <a href="#/" class="btn btn-primary">← Back to Town</a>
        </div>
      </header>

      <aside class="viewer-sidebar">
        <div>
          <div class="viewer-section-title">Character / Atlas</div>
          <div class="viewer-list" id="atlas-list"></div>
        </div>

        <div>
          <div class="viewer-section-title">Animations</div>
          <div class="viewer-list" id="anim-list"></div>
        </div>

        <div>
          <div class="viewer-section-title">${NAMES.heroes.rowan.short} Portrait</div>
          <div class="viewer-portrait-box">
            <img src="./assets/sprites/rowan/portraits/neutral.png" alt="Rowan neutral portrait" />
            <div class="viewer-note">
              <strong>neutral</strong> (256×256)<br />
              5 other expressions pending image-gen quota
            </div>
          </div>
        </div>
      </aside>

      <main class="viewer-main">
        <div class="viewer-toolbar">
          <div class="toolbar-group">
            <span class="toolbar-label">BG</span>
            <button class="btn" data-bg="ingame">In-Game</button>
            <button class="btn" data-bg="dark">Dark</button>
            <button class="btn" data-bg="light">Light</button>
            <button class="btn" data-bg="alpha">Alpha</button>
          </div>
          <div class="toolbar-group">
            <span class="toolbar-label">Zoom</span>
            <button class="btn" data-zoom="1">1×</button>
            <button class="btn" data-zoom="2">2×</button>
            <button class="btn" data-zoom="3">3×</button>
            <button class="btn" data-zoom="4">4×</button>
          </div>
          <div class="toolbar-group">
            <span class="toolbar-label">Speed</span>
            <button class="btn" data-speed="0.25">0.25×</button>
            <button class="btn" data-speed="0.5">0.5×</button>
            <button class="btn" data-speed="1">1×</button>
            <button class="btn" data-speed="2">2×</button>
          </div>
          <div class="toolbar-group">
            <button class="btn" id="btn-prev">◀</button>
            <button class="btn active" id="btn-play">Pause</button>
            <button class="btn" id="btn-next">▶</button>
            <button class="btn active" id="btn-anchor">Anchor</button>
            <button class="btn" id="btn-grid">Grid</button>
            <button class="btn" id="btn-onion">Onion</button>
          </div>
        </div>

        <div class="viewer-stage bg-ingame" id="viewer-stage">
          <div class="viewer-stage-meta" id="stage-meta"></div>
          <canvas id="stage-canvas"></canvas>
        </div>

        <div class="viewer-filmstrip" id="filmstrip"></div>
      </main>
    </div>
  `;

  const atlasListEl = container.querySelector('#atlas-list')!;
  const animListEl = container.querySelector('#anim-list')!;
  const stageEl = container.querySelector('#viewer-stage') as HTMLElement;
  const stageCanvas = container.querySelector('#stage-canvas') as HTMLCanvasElement;
  const stageCtx = stageCanvas.getContext('2d')!;
  const stageMetaEl = container.querySelector('#stage-meta')!;
  const filmstripEl = container.querySelector('#filmstrip')!;
  const btnPlay = container.querySelector('#btn-play') as HTMLButtonElement;
  const btnAnchor = container.querySelector('#btn-anchor') as HTMLButtonElement;
  const btnGrid = container.querySelector('#btn-grid') as HTMLButtonElement;
  const btnOnion = container.querySelector('#btn-onion') as HTMLButtonElement;

  function renderAtlasButtons(): void {
    atlasListEl.innerHTML = '';
    for (const opt of ATLAS_OPTIONS) {
      const btn = document.createElement('button');
      btn.className = `viewer-item${opt.id === selectedAtlasId ? ' active' : ''}`;
      btn.innerHTML = `<span>${opt.label}</span>`;
      btn.onclick = () => {
        selectedAtlasId = opt.id;
        const anims = Object.keys(loaded.get(selectedAtlasId)!.meta.animations);
        selectedAnim = anims[0];
        frameIndex = 0;
        accumMs = 0;
        zoom = loaded.get(selectedAtlasId)!.meta.cellWidth <= 128 ? 3 : 2;
        syncToolbarActive();
        renderAtlasButtons();
        renderAnimButtons();
        renderFilmstrip();
        drawStage();
      };
      atlasListEl.appendChild(btn);
    }
  }

  function renderAnimButtons(): void {
    const atlas = loaded.get(selectedAtlasId)!;
    animListEl.innerHTML = '';
    for (const [name, anim] of Object.entries(atlas.meta.animations)) {
      const btn = document.createElement('button');
      btn.className = `viewer-item${name === selectedAnim ? ' active' : ''}`;
      btn.innerHTML = `
        <span>${name}</span>
        <span class="viewer-badge">${anim.frames.length}f · ${anim.fps}fps</span>
      `;
      btn.onclick = () => {
        selectedAnim = name;
        frameIndex = 0;
        accumMs = 0;
        renderAnimButtons();
        renderFilmstrip();
        drawStage();
      };
      animListEl.appendChild(btn);
    }
  }

  function renderFilmstrip(): void {
    const atlas = loaded.get(selectedAtlasId)!;
    const anim = atlas.meta.animations[selectedAnim];
    filmstripEl.innerHTML = '';
    const thumbScale = atlas.meta.cellWidth <= 128 ? 0.65 : 0.32;
    const tw = Math.round(atlas.meta.cellWidth * thumbScale);
    const th = Math.round(atlas.meta.cellHeight * thumbScale);

    anim.frames.forEach((fr, idx) => {
      const wrap = document.createElement('button');
      wrap.className = `film-frame${idx === frameIndex ? ' active' : ''}`;
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(atlas.image, fr.x, fr.y, fr.w, fr.h, 0, 0, tw, th);
      const lbl = document.createElement('span');
      lbl.textContent = `#${idx + 1}`;
      wrap.appendChild(c);
      wrap.appendChild(lbl);
      wrap.onclick = () => {
        playing = false;
        btnPlay.textContent = 'Play';
        btnPlay.classList.remove('active');
        frameIndex = idx;
        updateFilmstripHighlight();
        drawStage();
      };
      filmstripEl.appendChild(wrap);
    });
  }

  function updateFilmstripHighlight(): void {
    const children = Array.from(filmstripEl.children);
    children.forEach((el, idx) => {
      el.classList.toggle('active', idx === frameIndex);
    });
  }

  function syncToolbarActive(): void {
    stageEl.className = `viewer-stage bg-${bgMode}`;
    container.querySelectorAll('[data-bg]').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.bg === bgMode);
    });
    container.querySelectorAll('[data-zoom]').forEach((el) => {
      el.classList.toggle('active', Number((el as HTMLElement).dataset.zoom) === zoom);
    });
    container.querySelectorAll('[data-speed]').forEach((el) => {
      el.classList.toggle('active', Number((el as HTMLElement).dataset.speed) === speed);
    });
    btnAnchor.classList.toggle('active', showAnchor);
    btnGrid.classList.toggle('active', showGrid);
    btnOnion.classList.toggle('active', onionSkin);
  }

  function drawStage(): void {
    const atlas = loaded.get(selectedAtlasId)!;
    const anim = atlas.meta.animations[selectedAnim];
    const cw = atlas.meta.cellWidth;
    const ch = atlas.meta.cellHeight;
    const w = cw * zoom;
    const h = ch * zoom;
    if (stageCanvas.width !== w || stageCanvas.height !== h) {
      stageCanvas.width = w;
      stageCanvas.height = h;
    }

    stageCtx.clearRect(0, 0, w, h);
    stageCtx.imageSmoothingEnabled = false;

    // Optional pixel grid
    if (showGrid && zoom >= 2) {
      stageCtx.strokeStyle = bgMode === 'light' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
      stageCtx.lineWidth = 1;
      for (let x = 0; x <= w; x += zoom * 8) {
        stageCtx.beginPath();
        stageCtx.moveTo(x + 0.5, 0);
        stageCtx.lineTo(x + 0.5, h);
        stageCtx.stroke();
      }
      for (let y = 0; y <= h; y += zoom * 8) {
        stageCtx.beginPath();
        stageCtx.moveTo(0, y + 0.5);
        stageCtx.lineTo(w, y + 0.5);
        stageCtx.stroke();
      }
    }

    // Optional foot anchor / baseline guide
    if (showAnchor) {
      const ax = atlas.meta.anchorX * zoom;
      const ay = atlas.meta.anchorY * zoom;
      stageCtx.strokeStyle = 'rgba(224, 150, 56, 0.72)';
      stageCtx.lineWidth = 1;
      stageCtx.setLineDash([4, 4]);
      stageCtx.beginPath();
      stageCtx.moveTo(0, ay + 0.5);
      stageCtx.lineTo(w, ay + 0.5);
      stageCtx.stroke();
      stageCtx.beginPath();
      stageCtx.moveTo(ax + 0.5, 0);
      stageCtx.lineTo(ax + 0.5, h);
      stageCtx.stroke();
      stageCtx.setLineDash([]);
    }

    // Optional onion skin (previous frame)
    if (onionSkin && anim.frames.length > 1) {
      const prevIdx = (frameIndex - 1 + anim.frames.length) % anim.frames.length;
      const prev = anim.frames[prevIdx];
      stageCtx.save();
      stageCtx.globalAlpha = 0.28;
      stageCtx.drawImage(atlas.image, prev.x, prev.y, prev.w, prev.h, 0, 0, w, h);
      stageCtx.restore();
    }

    const fr = anim.frames[frameIndex];
    stageCtx.drawImage(atlas.image, fr.x, fr.y, fr.w, fr.h, 0, 0, w, h);

    stageMetaEl.textContent = `${atlas.meta.id} · ${selectedAnim} · ${cw}×${ch} · frame ${frameIndex + 1}/${anim.frames.length} · anchor (${atlas.meta.anchorX},${atlas.meta.anchorY})`;
  }

  // Wire toolbar events
  container.querySelectorAll('[data-bg]').forEach((el) => {
    el.addEventListener('click', () => {
      bgMode = (el as HTMLElement).dataset.bg as BgMode;
      syncToolbarActive();
      drawStage();
    });
  });

  container.querySelectorAll('[data-zoom]').forEach((el) => {
    el.addEventListener('click', () => {
      zoom = Number((el as HTMLElement).dataset.zoom);
      syncToolbarActive();
      drawStage();
    });
  });

  container.querySelectorAll('[data-speed]').forEach((el) => {
    el.addEventListener('click', () => {
      speed = Number((el as HTMLElement).dataset.speed);
      syncToolbarActive();
    });
  });

  btnPlay.addEventListener('click', () => {
    playing = !playing;
    btnPlay.textContent = playing ? 'Pause' : 'Play';
    btnPlay.classList.toggle('active', playing);
  });

  container.querySelector('#btn-prev')!.addEventListener('click', () => {
    playing = false;
    btnPlay.textContent = 'Play';
    btnPlay.classList.remove('active');
    const len = loaded.get(selectedAtlasId)!.meta.animations[selectedAnim].frames.length;
    frameIndex = (frameIndex - 1 + len) % len;
    updateFilmstripHighlight();
    drawStage();
  });

  container.querySelector('#btn-next')!.addEventListener('click', () => {
    playing = false;
    btnPlay.textContent = 'Play';
    btnPlay.classList.remove('active');
    const len = loaded.get(selectedAtlasId)!.meta.animations[selectedAnim].frames.length;
    frameIndex = (frameIndex + 1) % len;
    updateFilmstripHighlight();
    drawStage();
  });

  btnAnchor.addEventListener('click', () => {
    showAnchor = !showAnchor;
    syncToolbarActive();
    drawStage();
  });

  btnGrid.addEventListener('click', () => {
    showGrid = !showGrid;
    syncToolbarActive();
    drawStage();
  });

  btnOnion.addEventListener('click', () => {
    onionSkin = !onionSkin;
    syncToolbarActive();
    drawStage();
  });

  renderAtlasButtons();
  renderAnimButtons();
  renderFilmstrip();
  syncToolbarActive();
  drawStage();

  function tick(ts: number): void {
    const dt = Math.min(100, ts - lastTs);
    lastTs = ts;
    if (playing) {
      const anim = loaded.get(selectedAtlasId)!.meta.animations[selectedAnim];
      const dur = anim.frames[frameIndex].durationMs / speed;
      accumMs += dt;
      if (accumMs >= dur) {
        accumMs %= dur;
        frameIndex = (frameIndex + 1) % anim.frames.length;
        updateFilmstripHighlight();
        drawStage();
      }
    }
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  window.addEventListener(
    'beforeunload',
    () => {
      cancelAnimationFrame(rafId);
    },
    { once: true },
  );
}
