import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { NAMES } from '../config/names';
import type { Direction, GraphicsPreset } from '../game/types';
import { SpriteBillboard, loadSpriteSheet } from './spriteBillboard';
import {
  createCanalWallTexture,
  createCobblestoneTexture,
  createPlasterTimberTexture,
  createSlateRoofTexture,
  createWarmWindowTexture,
  createWoodCrateTexture,
} from './textures';

interface LanternRig {
  pivot: THREE.Group;
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
  bulbMat: THREE.MeshBasicMaterial;
}

interface RippleRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  driftX: number;
}

export async function mountCanalTownArtTest(container: HTMLElement): Promise<void> {
  container.innerHTML = `
    <div class="scene-root">
      <canvas class="scene-canvas" id="town-canvas"></canvas>

      <div class="hud-top-left">
        <div class="hud-title">${NAMES.game.title}</div>
        <div class="hud-sub">${NAMES.places.town} — Dusk Canal Art Test (Step 2)</div>
      </div>

      <div class="hud-top-right">
        <div class="hud-bar">
          <span class="toolbar-label" style="margin:0 2px;">GFX</span>
          <button class="btn" data-gfx="low">Low</button>
          <button class="btn" data-gfx="medium">Med</button>
          <button class="btn active" data-gfx="high">High</button>
          <span class="hud-fps" id="fps-readout">-- FPS</span>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
          <a href="/battle" class="btn btn-primary">⚔ Play Battle Slice (/battle) →</a>
          <a href="/viewer" class="btn">Sprite Viewer (/viewer)</a>
        </div>
      </div>

      <div class="hud-bottom-left">
        <span><span class="kbd">WASD</span> / <span class="kbd">Arrows</span> Walk</span>
        <span><span class="kbd">Shift</span> Run</span>
        <span><span class="kbd">E</span> / <span class="kbd">Space</span> Ring Bell</span>
      </div>

      <div class="touch-pad" aria-label="Touch directional controls">
        <div></div>
        <button class="touch-btn" data-dir="up">▲</button>
        <div></div>
        <button class="touch-btn" data-dir="left">◀</button>
        <button class="touch-btn" data-dir="action" title="Ring Bell">✦</button>
        <button class="touch-btn" data-dir="right">▶</button>
        <div></div>
        <button class="touch-btn" data-dir="down">▼</button>
        <div></div>
      </div>

      <div class="hud-bottom-right">
        <div class="portrait-card">
          <img src="/assets/sprites/rowan/portraits/neutral.png" alt="${NAMES.heroes.rowan.full}" />
          <div class="portrait-meta">
            <span class="portrait-name">${NAMES.heroes.rowan.full}</span>
            <span class="portrait-role">${NAMES.heroes.rowan.role}</span>
          </div>
        </div>
      </div>
    </div>
  `;

  const canvas = container.querySelector('#town-canvas') as HTMLCanvasElement;
  const fpsEl = container.querySelector('#fps-readout') as HTMLElement;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#131b2c');
  scene.fog = new THREE.FogExp2('#182238', 0.036);

  // Elevated 3/4 oblique diorama camera per ART_BIBLE.md
  // Framed so canal water, ripples, cobblestones, roofs, smoke & distant Belfry all read clearly.
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120);
  camera.position.set(0.0, 5.4, 14.2);

  // Post-processing composer (bloom for warm lanterns & windows only)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.38, // subtle cinematic glow
    0.65,
    0.75,
  );
  composer.addPass(bloomPass);

  // === LIGHTING ===
  // Cool indigo sky fill + subtle warm bounce from damp cobblestones
  const hemiLight = new THREE.HemisphereLight('#6882ad', '#2b2430', 0.92);
  scene.add(hemiLight);

  // Primary key light from upper-left per ART_BIBLE (-35° elev, -45° azimuth)
  const keyLight = new THREE.DirectionalLight('#b7c9e8', 1.35);
  keyLight.position.set(-9, 12, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 36;
  const d = 14;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  // Subtle rim light from behind-right to separate roofs & belfry silhouette
  const rimLight = new THREE.DirectionalLight('#5f7ba8', 0.55);
  rimLight.position.set(8, 7, -12);
  scene.add(rimLight);

  // === TEXTURES ===
  const cobble = createCobblestoneTexture(6, 3);
  const canalWallTex = createCanalWallTexture(8, 1);
  const plasterTex = createPlasterTimberTexture();
  const roofTex = createSlateRoofTexture(3, 2);
  const crateTex = createWoodCrateTexture();
  const windowTex = createWarmWindowTexture();

  // === MIDGROUND: QUAY & COBBLESTONES ===
  const quayGeo = new THREE.BoxGeometry(18, 1.4, 7.6);
  const quayMat = new THREE.MeshStandardMaterial({
    map: cobble.map,
    roughnessMap: cobble.roughnessMap,
    roughness: 0.78,
    metalness: 0.1,
  });
  const quay = new THREE.Mesh(quayGeo, quayMat);
  quay.position.set(0, -0.7, 0.2);
  quay.receiveShadow = true;
  scene.add(quay);

  // Mossy vertical quay wall facing the canal
  const wallGeo = new THREE.BoxGeometry(18, 1.6, 0.35);
  const wallMat = new THREE.MeshStandardMaterial({ map: canalWallTex, roughness: 0.9 });
  const quayFront = new THREE.Mesh(wallGeo, wallMat);
  quayFront.position.set(0, -0.78, 4.0);
  quayFront.receiveShadow = true;
  scene.add(quayFront);

  // Stone curb lip along canal edge
  const curbGeo = new THREE.BoxGeometry(18, 0.18, 0.42);
  const curbMat = new THREE.MeshStandardMaterial({ color: '#45546b', roughness: 0.68, metalness: 0.08 });
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.set(0, 0.08, 3.92);
  curb.castShadow = true;
  curb.receiveShadow = true;
  scene.add(curb);

  // Subtle damp sheen puddles scattered across the quay
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#20364c',
    roughness: 0.26,
    metalness: 0.32,
    transparent: true,
    opacity: 0.42,
  });
  const puddlePositions: Array<[number, number, number, number]> = [
    [-2.4, 1.4, 1.4, 0.75],
    [1.8, 0.6, 1.85, 0.95],
    [4.2, 2.3, 1.2, 0.6],
    [-4.8, 2.4, 1.1, 0.58],
  ];
  for (const [px, pz, rx, rz] of puddlePositions) {
    const pGeo = new THREE.CircleGeometry(1, 18);
    pGeo.rotateX(-Math.PI / 2);
    pGeo.scale(rx, 1, rz);
    const p = new THREE.Mesh(pGeo, puddleMat);
    p.position.set(px, 0.015, pz);
    p.receiveShadow = true;
    scene.add(p);
  }

  // === CANAL WATER ===
  const canalGeo = new THREE.PlaneGeometry(34, 11);
  canalGeo.rotateX(-Math.PI / 2);
  const canalMat = new THREE.MeshStandardMaterial({
    color: '#112030',
    emissive: '#09121c',
    roughness: 0.12,
    metalness: 0.78,
  });
  const canal = new THREE.Mesh(canalGeo, canalMat);
  canal.position.set(0, -1.15, 9.2);
  canal.receiveShadow = true;
  scene.add(canal);

  // Warm painted shimmer streaks on water beneath lanterns
  const shimmerMat = new THREE.MeshBasicMaterial({
    color: '#e69b3a',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const shimmers: THREE.Mesh[] = [];
  for (const sx of [-4.2, 0.3, 4.4]) {
    const sGeo = new THREE.PlaneGeometry(0.95, 2.6);
    sGeo.rotateX(-Math.PI / 2);
    const sm = new THREE.Mesh(sGeo, shimmerMat.clone());
    sm.position.set(sx, -1.13, 5.4);
    scene.add(sm);
    shimmers.push(sm);
  }

  // === SHOP FACADE: HARROW'S BRASS & SUNDRIES ===
  const shopGroup = new THREE.Group();
  shopGroup.position.set(-2.2, 0, -2.55);

  const stoneBase = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.5, 2.8),
    new THREE.MeshStandardMaterial({ map: canalWallTex, roughness: 0.88 }),
  );
  stoneBase.position.y = 0.75;
  stoneBase.castShadow = true;
  stoneBase.receiveShadow = true;
  shopGroup.add(stoneBase);

  const upperBody = new THREE.Mesh(
    new THREE.BoxGeometry(7.1, 3.3, 3.0),
    new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.86 }),
  );
  upperBody.position.y = 3.15;
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  shopGroup.add(upperBody);

  // Pitched slate roof
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.58, metalness: 0.14 });
  const roofGeo = new THREE.ConeGeometry(5.55, 2.3, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(1.05, 1, 0.62);
  roof.position.y = 5.95;
  roof.castShadow = true;
  shopGroup.add(roof);

  // Brick chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 2.4, 0.72),
    new THREE.MeshStandardMaterial({ color: '#393238', roughness: 0.92 }),
  );
  chimney.position.set(2.2, 6.2, -0.4);
  chimney.castShadow = true;
  shopGroup.add(chimney);

  // Warm flickering leaded-glass shop windows
  const winMats: THREE.MeshStandardMaterial[] = [];
  const winCoords: Array<[number, number, number, number]> = [
    [-1.65, 1.35, 1.35, 1.2],
    [1.65, 1.35, 1.35, 1.2],
    [-1.65, 3.35, 0.98, 1.15],
    [1.65, 3.35, 0.98, 1.15],
    [0, 3.35, 0.92, 1.15],
  ];
  for (const [wx, wy, ww, wh] of winCoords) {
    const wm = new THREE.MeshStandardMaterial({
      map: windowTex,
      emissive: '#e09638',
      emissiveMap: windowTex,
      emissiveIntensity: 1.05,
      roughness: 0.25,
    });
    winMats.push(wm);
    const winMesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), wm);
    winMesh.position.set(wx, wy, 1.52);
    shopGroup.add(winMesh);
  }

  // Timber door
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 2.05, 0.14),
    new THREE.MeshStandardMaterial({ color: '#362319', roughness: 0.85 }),
  );
  door.position.set(0, 1.02, 1.42);
  shopGroup.add(door);

  // Small awning over doorway
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.14, 0.95),
    new THREE.MeshStandardMaterial({ color: '#2d4f49', roughness: 0.78 }),
  );
  awning.position.set(0, 2.25, 1.85);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  shopGroup.add(awning);

  scene.add(shopGroup);

  // === ADJACENT TOWNHOUSE (RIGHT) ===
  const houseR = new THREE.Group();
  houseR.position.set(4.8, 0, -2.8);
  const hrBody = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 4.6, 2.9),
    new THREE.MeshStandardMaterial({ map: plasterTex, color: '#a5aab8', roughness: 0.9 }),
  );
  hrBody.position.y = 2.3;
  hrBody.castShadow = true;
  hrBody.receiveShadow = true;
  houseR.add(hrBody);

  const hrRoof = new THREE.Mesh(new THREE.ConeGeometry(4.0, 2.0, 4), roofMat);
  hrRoof.rotation.y = Math.PI / 4;
  hrRoof.scale.set(0.96, 1, 0.65);
  hrRoof.position.y = 5.55;
  hrRoof.castShadow = true;
  houseR.add(hrRoof);

  const hrWin = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.15),
    new THREE.MeshStandardMaterial({
      map: windowTex,
      emissive: '#d68a2e',
      emissiveMap: windowTex,
      emissiveIntensity: 0.85,
    }),
  );
  hrWin.position.set(-0.6, 2.8, 1.47);
  houseR.add(hrWin);
  winMats.push(hrWin.material as THREE.MeshStandardMaterial);
  scene.add(houseR);

  // === PROPS: CRATES, BARRELS, BOLLARDS, BELL-POST & CAT ===
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.86 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), crateMat);
  c1.position.set(-5.3, 0.425, 0.05);
  c1.rotation.y = 0.22;
  c1.castShadow = true;
  c1.receiveShadow = true;
  scene.add(c1);

  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), crateMat);
  c2.position.set(-4.55, 0.31, 0.3);
  c2.rotation.y = -0.35;
  c2.castShadow = true;
  c2.receiveShadow = true;
  scene.add(c2);

  // Mooring bollards along canal quay
  const bollardMat = new THREE.MeshStandardMaterial({ color: '#2b221c', roughness: 0.88 });
  for (const bx of [-5.8, -1.6, 2.6, 6.2]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.68, 8), bollardMat);
    b.position.set(bx, 0.34, 3.62);
    b.castShadow = true;
    scene.add(b);
  }

  // Tiny oxidized bronze bell post (lore focal point!)
  const postMat = new THREE.MeshStandardMaterial({ color: '#292221', roughness: 0.72, metalness: 0.25 });
  const bellPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.9, 8), postMat);
  bellPost.position.set(2.1, 1.45, -0.45);
  bellPost.castShadow = true;
  scene.add(bellPost);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.1), postMat);
  arm.position.set(2.52, 2.78, -0.45);
  arm.castShadow = true;
  scene.add(arm);

  const bellMat = new THREE.MeshStandardMaterial({ color: '#9c814e', roughness: 0.35, metalness: 0.78 });
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 10), bellMat);
  bell.position.set(2.85, 2.5, -0.45);
  bell.castShadow = true;
  scene.add(bell);

  // Resting town cat on the stone curb ledge
  const catGroup = new THREE.Group();
  const catMat = new THREE.MeshStandardMaterial({ color: '#1b1d28', roughness: 0.9 });
  const catBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.18), catMat);
  catBody.position.y = 0.1;
  catGroup.add(catBody);
  const catHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.15), catMat);
  catHead.position.set(0.14, 0.24, 0);
  catGroup.add(catHead);
  const catTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), catMat);
  catTail.position.set(-0.22, 0.12, 0);
  catGroup.add(catTail);
  catGroup.position.set(-1.6, 0.18, 3.85);
  scene.add(catGroup);

  // === SWAYING BRASS LANTERNS WITH REAL DYNAMIC LIGHTS ===
  const lanterns: LanternRig[] = [];
  function addLantern(x: number, y: number, z: number, intensity = 5.5, phase = 0): void {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, y, 6), postMat);
    pole.position.set(x, y * 0.5, z);
    pole.castShadow = true;
    scene.add(pole);

    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), postMat);
    hook.position.set(x + 0.25, y, z);
    scene.add(hook);

    const pivot = new THREE.Group();
    pivot.position.set(x + 0.48, y - 0.02, z);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 6), postMat);
    cap.position.y = -0.18;
    pivot.add(cap);

    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffd985' });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), bulbMat);
    bulb.position.y = -0.34;
    pivot.add(bulb);

    const light = new THREE.PointLight('#f5a642', intensity, 9.5, 1.5);
    light.position.set(0, -0.36, 0);
    pivot.add(light);

    scene.add(pivot);
    lanterns.push({ pivot, light, baseIntensity: intensity, phase, bulbMat });
  }

  addLantern(-4.2, 3.1, 3.3, 6.0, 0.0);
  addLantern(0.3, 3.1, 3.3, 6.4, 1.8);
  addLantern(4.4, 3.0, 3.25, 5.2, 3.4);

  // === FAR BACKGROUND: SEVENTH BELFRY SILHOUETTE & SKYLINE ===
  const bgGroup = new THREE.Group();
  const towerMat = new THREE.MeshStandardMaterial({ color: '#1b2438', roughness: 0.96 });
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(4.4, 18, 4.4), towerMat);
  belfry.position.set(1.5, 8.2, -20);
  bgGroup.add(belfry);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.5, 6.5, 4), towerMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(1.5, 20.4, -20);
  bgGroup.add(spire);

  // Distant faintly glowing belfry slit window
  const belfryGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 2.2),
    new THREE.MeshBasicMaterial({ color: '#c7d6ee', transparent: true, opacity: 0.52 }),
  );
  belfryGlow.position.set(1.5, 14.2, -17.78);
  bgGroup.add(belfryGlow);

  // Distant town roofline blocks
  const skylineSpecs: Array<[number, number, number, number, number]> = [
    [-11, 4.2, -15, 5.5, 6.5],
    [-6.2, 3.0, -14, 4.5, 5.0],
    [8.2, 4.8, -16, 6.0, 7.2],
    [13.5, 3.4, -15, 5.2, 5.5],
  ];
  for (const [sx, sy, sz, sw, sh] of skylineSpecs) {
    const blk = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 3.5), towerMat);
    blk.position.set(sx, sy - 0.5, sz);
    bgGroup.add(blk);
  }
  scene.add(bgGroup);

  // === LIVING RAIN STREAKS ===
  const rainCount = 460;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 24;
    const ry = Math.random() * 14;
    const rz = (Math.random() - 0.5) * 18 + 2;
    const idx = i * 6;
    rainPositions[idx] = rx;
    rainPositions[idx + 1] = ry;
    rainPositions[idx + 2] = rz;
    rainPositions[idx + 3] = rx - 0.14;
    rainPositions[idx + 4] = ry - 0.72;
    rainPositions[idx + 5] = rz;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: '#9db4d8',
    transparent: true,
    opacity: 0.34,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  scene.add(rainLines);

  // === DRIFTING WARM / MIST MOTES ===
  const moteCount = 64;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 16;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 8 + 1;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: '#f4c86a',
    size: 0.08,
    transparent: true,
    opacity: 0.55,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // === CANAL RAIN RIPPLE RINGS ===
  const ripples: RippleRing[] = [];
  const rippleGeo = new THREE.RingGeometry(0.08, 0.12, 20);
  rippleGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 14; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: '#7da0c4',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(rippleGeo, rm);
    rMesh.position.set((Math.random() - 0.5) * 14, -1.12, 4.8 + Math.random() * 4.5);
    scene.add(rMesh);
    ripples.push({ mesh: rMesh, age: Math.random() * 1.4, maxAge: 1.1 + Math.random() * 0.6 });
  }

  // === CHIMNEY SMOKE PUFFS ===
  const smokePuffs: SmokePuff[] = [];
  const smokeGeo = new THREE.DodecahedronGeometry(0.28, 0);
  for (let i = 0; i < 10; i++) {
    const sm = new THREE.MeshBasicMaterial({
      color: '#4f5d75',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const sMesh = new THREE.Mesh(smokeGeo, sm);
    sMesh.position.set(0, 7.6, -2.95);
    scene.add(sMesh);
    smokePuffs.push({ mesh: sMesh, age: (i / 10) * 4.2, maxAge: 4.2, driftX: 0.45 + Math.random() * 0.35 });
  }

  // === PLAYABLE ROWAN HALE SPRITE ===
  const rowanSheet = await loadSpriteSheet('/assets/sprites/rowan/field.json');
  const rowan = new SpriteBillboard(rowanSheet, 2.05);
  rowan.group.position.set(-0.2, 0, 1.45);
  scene.add(rowan.group);

  let facing: Direction = 'down';
  let interacting = false;
  const keys = new Set<string>();
  const touchDirs = new Set<string>();

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    keys.add(k);
    if (k === 'e' || k === ' ') {
      interacting = true;
      rowan.play(`interact_${facing}`, true);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  container.querySelectorAll('.touch-btn').forEach((btn) => {
    const dir = (btn as HTMLElement).dataset.dir!;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (dir === 'action') {
        interacting = true;
        rowan.play(`interact_${facing}`, true);
      } else {
        touchDirs.add(dir);
      }
    });
    const clear = () => touchDirs.delete(dir);
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointerleave', clear);
    btn.addEventListener('pointercancel', clear);
  });

  // === GRAPHICS PRESETS ===
  let preset: GraphicsPreset = 'high';
  function applyPreset(p: GraphicsPreset): void {
    preset = p;
    container.querySelectorAll('[data-gfx]').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.gfx === p);
    });
    if (p === 'low') {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      bloomPass.enabled = false;
      rainLines.visible = false;
      motes.visible = false;
    } else if (p === 'medium') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.shadowMap.enabled = true;
      bloomPass.enabled = true;
      bloomPass.strength = 0.28;
      rainLines.visible = true;
      motes.visible = true;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      bloomPass.enabled = true;
      bloomPass.strength = 0.42;
      rainLines.visible = true;
      motes.visible = true;
    }
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  }

  container.querySelectorAll('[data-gfx]').forEach((el) => {
    el.addEventListener('click', () => applyPreset((el as HTMLElement).dataset.gfx as GraphicsPreset));
  });

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  // === ANIMATION LOOP ===
  let lastTs = performance.now();
  let fpsFrames = 0;
  let fpsAccum = 0;
  let rafId = 0;

  function animate(ts: number): void {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    const dtMs = dt * 1000;
    const t = ts * 0.001;
    lastTs = ts;

    // FPS counter
    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 0.4) {
      fpsEl.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
      fpsFrames = 0;
      fpsAccum = 0;
    }

    // Player movement on cobblestone quay
    let vx = 0;
    let vz = 0;
    if (keys.has('a') || keys.has('arrowleft') || touchDirs.has('left')) vx -= 1;
    if (keys.has('d') || keys.has('arrowright') || touchDirs.has('right')) vx += 1;
    if (keys.has('w') || keys.has('arrowup') || touchDirs.has('up')) vz -= 1;
    if (keys.has('s') || keys.has('arrowdown') || touchDirs.has('down')) vz += 1;

    const moving = vx !== 0 || vz !== 0;
    const running = moving && (keys.has('shift') || keys.has('shiftleft'));

    if (interacting) {
      if (rowan.isFinished() || moving) {
        interacting = false;
      }
    }

    if (moving) {
      const len = Math.hypot(vx, vz);
      vx /= len;
      vz /= len;
      const moveSpeed = running ? 4.4 : 2.55;
      rowan.group.position.x = THREE.MathUtils.clamp(rowan.group.position.x + vx * moveSpeed * dt, -6.4, 6.2);
      rowan.group.position.z = THREE.MathUtils.clamp(rowan.group.position.z + vz * moveSpeed * dt, -0.55, 3.25);

      if (Math.abs(vx) >= Math.abs(vz)) {
        facing = vx < 0 ? 'left' : 'right';
      } else {
        facing = vz < 0 ? 'up' : 'down';
      }
      rowan.play(`${running ? 'run' : 'walk'}_${facing}`);
    } else if (!interacting) {
      rowan.play(`idle_${facing}`);
    }

    rowan.update(dtMs);

    // Subtle bell sway & cat tail flick
    bell.rotation.z = Math.sin(t * 1.4) * 0.08;
    catTail.rotation.y = Math.sin(t * 2.2) * 0.32;

    // Lantern sway + warm flicker
    for (const l of lanterns) {
      l.pivot.rotation.z = Math.sin(t * 1.35 + l.phase) * 0.09;
      l.pivot.rotation.x = Math.cos(t * 1.05 + l.phase) * 0.04;
      const flick = 1 + Math.sin(t * 7.2 + l.phase * 3) * 0.055 + Math.sin(t * 13.7 + l.phase) * 0.025;
      l.light.intensity = l.baseIntensity * flick;
    }

    // Window subtle hearth flicker
    winMats.forEach((wm, i) => {
      wm.emissiveIntensity = 0.88 + Math.sin(t * 2.8 + i * 1.7) * 0.08;
    });

    // Water shimmer gentle breathing
    shimmers.forEach((sm, i) => {
      const mat = sm.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.16 + Math.sin(t * 2.1 + i * 1.5) * 0.06;
      sm.scale.x = 0.92 + Math.sin(t * 1.6 + i) * 0.12;
    });

    // Rain falling loop
    if (rainLines.visible) {
      const pos = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        let x = pos.array[idx] - 2.4 * dt;
        let y = pos.array[idx + 1] - 13.5 * dt;
        if (y < -1.1) {
          y = 12.5 + Math.random() * 2;
          x = (Math.random() - 0.5) * 24;
        }
        pos.array[idx] = x;
        pos.array[idx + 1] = y;
        pos.array[idx + 3] = x - 0.14;
        pos.array[idx + 4] = y - 0.72;
      }
      pos.needsUpdate = true;
    }

    // Warm dust motes drifting
    if (motes.visible) {
      const mAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        mAttr.array[i * 3 + 1] += Math.sin(t * 0.9 + i) * 0.0025;
      }
      mAttr.needsUpdate = true;
    }

    // Expanding rain ripples on canal
    for (const r of ripples) {
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.age = 0;
        r.mesh.position.set((Math.random() - 0.5) * 14, -1.12, 4.8 + Math.random() * 4.5);
      }
      const p = r.age / r.maxAge;
      const sc = 0.4 + p * 3.8;
      r.mesh.scale.set(sc, 1, sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.42;
    }

    // Rising chimney smoke
    for (const sp of smokePuffs) {
      sp.age += dt;
      if (sp.age >= sp.maxAge) sp.age = 0;
      const p = sp.age / sp.maxAge;
      sp.mesh.position.set(0.0 + p * sp.driftX * 3.2, 7.4 + p * 4.6, -2.95 - p * 0.6);
      const sc = 0.55 + p * 2.1;
      sp.mesh.scale.set(sc, sc * 0.85, sc);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.24;
    }

    // Smooth elevated 3/4 camera following Rowan (keeping canal, ripples & belfry framed)
    const targetCamX = rowan.group.position.x * 0.35;
    const targetCamZ = 14.2 + rowan.group.position.z * 0.14;
    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 4.5);
    camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 4.5);
    camera.lookAt(rowan.group.position.x * 0.25, 2.15, -0.6);

    if (preset === 'low') {
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
    rafId = requestAnimationFrame(animate);
  }

  rafId = requestAnimationFrame(animate);

  window.addEventListener(
    'beforeunload',
    () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    },
    { once: true },
  );
}
