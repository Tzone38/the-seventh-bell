import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function finalizePixelTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Seeded PRNG so handcrafted noise patterns stay stable across reloads. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCobblestoneTexture(repeatX = 5, repeatY = 3): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [c, ctx] = makeCanvas(128, 128);
  const [rc, rctx] = makeCanvas(128, 128);
  const rng = mulberry32(1042);

  // Dark damp mortar base
  ctx.fillStyle = '#18212e';
  ctx.fillRect(0, 0, 128, 128);
  rctx.fillStyle = '#383838'; // wet mortar
  rctx.fillRect(0, 0, 128, 128);

  const stoneColors = ['#2e3a4d', '#344257', '#3a4960', '#2b3546', '#404e64'];
  const rowH = 16;
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 12;
    let x = -offset;
    while (x < 128) {
      const w = 18 + Math.floor(rng() * 14);
      const h = rowH - 2;
      const sx = x + 1;
      const sy = row * rowH + 1;
      const col = stoneColors[Math.floor(rng() * stoneColors.length)];
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, w - 2, h);

      // Upper-left crisp highlight bevel per ART_BIBLE
      ctx.fillStyle = '#4e5f78';
      ctx.fillRect(sx, sy, w - 2, 1);
      ctx.fillRect(sx, sy, 1, h - 1);

      // Lower-right shade bevel
      ctx.fillStyle = '#1f2836';
      ctx.fillRect(sx, sy + h - 1, w - 2, 1);
      ctx.fillRect(sx + w - 3, sy, 1, h);

      // Subtle stone wear speckles
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(10,14,22,0.18)';
        ctx.fillRect(sx + 1 + Math.floor(rng() * (w - 4)), sy + 1 + Math.floor(rng() * (h - 3)), 1, 1);
      }

      // Roughness variation (some stones glistening wet)
      const wet = rng() < 0.42;
      const rv = wet ? 45 + Math.floor(rng() * 45) : 120 + Math.floor(rng() * 55);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(sx, sy, w - 2, h);

      x += w;
    }
  }

  // Slight mossy seam tufts
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = '#2d4f49';
    ctx.fillRect(Math.floor(rng() * 126), Math.floor(rng() * 8) * rowH, 2, 2);
  }

  return {
    map: finalizePixelTex(c, repeatX, repeatY),
    roughnessMap: finalizePixelTex(rc, repeatX, repeatY),
  };
}

export function createCanalWallTexture(repeatX = 6, repeatY = 1): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 64);
  const rng = mulberry32(2207);
  ctx.fillStyle = '#161f2b';
  ctx.fillRect(0, 0, 128, 64);

  const colors = ['#2c394b', '#334154', '#263242', '#39475b'];
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) * 16;
    for (let x = -off; x < 128; x += 32) {
      ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
      ctx.fillRect(x + 1, row * 16 + 1, 30, 14);
      ctx.fillStyle = '#485a72';
      ctx.fillRect(x + 1, row * 16 + 1, 30, 1);
      ctx.fillStyle = '#1a2330';
      ctx.fillRect(x + 1, row * 16 + 14, 30, 1);
    }
  }

  // Damp moss & waterline algae on bottom band
  for (let x = 0; x < 128; x += 2) {
    const h = 8 + Math.floor(rng() * 14);
    ctx.fillStyle = rng() > 0.45 ? 'rgba(45, 79, 73, 0.72)' : 'rgba(22, 42, 40, 0.65)';
    ctx.fillRect(x, 64 - h, 2, h);
  }
  return finalizePixelTex(c, repeatX, repeatY);
}

export function createPlasterTimberTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const rng = mulberry32(3391);

  // Muted cool-cream dusk plaster
  ctx.fillStyle = '#7f838a';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(215,220,230,0.06)' : 'rgba(24,30,44,0.09)';
    ctx.fillRect(Math.floor(rng() * 128), Math.floor(rng() * 128), 2, 2);
  }

  // Dark weathered timber beams
  const drawBeam = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#332620';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#4a382e';
    ctx.fillRect(x, y, w, Math.min(2, h));
    ctx.fillStyle = '#1e1612';
    ctx.fillRect(x, y + h - 2, w, 2);
  };

  drawBeam(0, 0, 128, 10);
  drawBeam(0, 58, 128, 10);
  drawBeam(0, 118, 128, 10);
  drawBeam(0, 0, 10, 128);
  drawBeam(59, 0, 10, 128);
  drawBeam(118, 0, 10, 128);

  // Diagonal brace
  ctx.strokeStyle = '#332620';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(10, 58);
  ctx.lineTo(59, 10);
  ctx.stroke();

  return finalizePixelTex(c, 1, 1);
}

export function createSlateRoofTexture(repeatX = 3, repeatY = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const rng = mulberry32(4411);
  ctx.fillStyle = '#182030';
  ctx.fillRect(0, 0, 64, 64);
  const shingles = ['#27344a', '#2e3e56', '#222d40', '#33455f'];
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 8;
    for (let x = -off; x < 64; x += 16) {
      ctx.fillStyle = shingles[Math.floor(rng() * shingles.length)];
      ctx.fillRect(x + 1, row * 8, 14, 7);
      ctx.fillStyle = '#415573';
      ctx.fillRect(x + 1, row * 8, 14, 1);
    }
  }
  return finalizePixelTex(c, repeatX, repeatY);
}

export function createWoodCrateTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#4a3222';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#5c3f2b' : '#533826';
    ctx.fillRect(4, y + 1, 56, 14);
    ctx.fillStyle = '#2d1e14';
    ctx.fillRect(4, y + 14, 56, 2);
  }
  // Frame & cross brace
  ctx.fillStyle = '#3b2619';
  ctx.fillRect(0, 0, 64, 6);
  ctx.fillRect(0, 58, 64, 6);
  ctx.fillRect(0, 0, 6, 64);
  ctx.fillRect(58, 0, 6, 64);
  ctx.strokeStyle = '#3b2619';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.lineTo(60, 60);
  ctx.stroke();
  return finalizePixelTex(c, 1, 1);
}

export function createWarmWindowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 80);
  // Warm amber interior gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 80);
  grad.addColorStop(0, '#fff0be');
  grad.addColorStop(0.55, '#f4c86a');
  grad.addColorStop(1, '#c97828');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 80);

  // Subtle silhouette of shelves/bottle inside shop window
  ctx.fillStyle = 'rgba(72, 42, 20, 0.32)';
  ctx.fillRect(8, 52, 48, 28);
  ctx.fillRect(14, 38, 10, 14);
  ctx.fillRect(36, 42, 12, 10);

  // Leaded wood frame & mullions
  ctx.fillStyle = '#261b17';
  ctx.fillRect(0, 0, 64, 6);
  ctx.fillRect(0, 74, 64, 6);
  ctx.fillRect(0, 0, 6, 80);
  ctx.fillRect(58, 0, 6, 80);
  ctx.fillRect(30, 0, 4, 80);
  ctx.fillRect(0, 26, 64, 4);
  ctx.fillRect(0, 52, 64, 4);
  return finalizePixelTex(c, 1, 1);
}

/** Worn floorboards with staggered joints, nail heads and grain. */
export function createPlankTexture(repeatX = 3, repeatY = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const rng = mulberry32(77);
  const tones = ['#4a3426', '#523a2a', '#432f23', '#573f2e'];
  for (let row = 0; row < 8; row++) {
    let x = -Math.floor(rng() * 60);
    while (x < 128) {
      const w = 52 + Math.floor(rng() * 40);
      const y = row * 16;
      ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
      ctx.fillRect(x, y, w, 16);
      for (let g = 0; g < 9; g++) {
        ctx.fillStyle = rng() < 0.6 ? 'rgba(24,14,14,0.28)' : 'rgba(214,170,120,0.14)';
        ctx.fillRect(x + rng() * w, y + 2 + Math.floor(rng() * 12), 6 + rng() * 22, 1);
      }
      ctx.fillStyle = 'rgba(232,190,140,0.18)';
      ctx.fillRect(x, y, w, 1);
      ctx.fillStyle = '#21161a';
      ctx.fillRect(x, y + 15, w, 1);
      ctx.fillRect(x + w - 1, y, 1, 16);
      ctx.fillRect(x + 3, y + 4, 1, 1);
      ctx.fillRect(x + 3, y + 11, 1, 1);
      x += w;
    }
  }
  return finalizePixelTex(c, repeatX, repeatY);
}

/** Leaf litter and moss over dark loam; `trail` packs it into trodden earth with pebbles. */
export function createForestFloorTexture(trail: boolean, repeatX = 6, repeatY = 3): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const rng = mulberry32(trail ? 311 : 208);
  ctx.fillStyle = trail ? '#3a352f' : '#1f312b';
  ctx.fillRect(0, 0, 128, 128);
  const wrap = (x: number, y: number, w: number, h: number) => {
    for (const ox of [0, -128]) for (const oy of [0, -128]) ctx.fillRect(x + ox, y + oy, w, h);
  };
  const blotch = trail ? ['#322d29', '#453e36', '#2c2826'] : ['#19281f', '#294437', '#243a33', '#31503f'];
  for (let i = 0; i < 210; i++) {
    ctx.fillStyle = blotch[Math.floor(rng() * blotch.length)];
    const w = 3 + Math.floor(rng() * 11);
    wrap(Math.floor(rng() * 128), Math.floor(rng() * 128), w, Math.max(2, w >> 1));
  }
  for (let i = 0; i < (trail ? 60 : 170); i++) {
    const x = Math.floor(rng() * 128);
    const y = Math.floor(rng() * 128);
    if (trail) {
      const s = 2 + Math.floor(rng() * 4);
      ctx.fillStyle = '#241f1f';
      wrap(x, y + 1, s + 1, s);
      ctx.fillStyle = rng() < 0.5 ? '#5d564d' : '#6d675e';
      wrap(x, y, s, s - 1);
    } else if (rng() < 0.62) {
      ctx.fillStyle = rng() < 0.5 ? '#4b7558' : '#3a614a';
      wrap(x, y, 1, 3);
      wrap(x + 1, y + 1, 1, 2);
    } else {
      ctx.fillStyle = rng() < 0.5 ? '#6b4a30' : '#7d5f38';
      wrap(x, y, 3, 1);
      wrap(x + 1, y + 1, 1, 1);
    }
  }
  return finalizePixelTex(c, repeatX, repeatY);
}

/** Soft round alpha falloff, for path edges, glows and light pools. */
export function createSoftEdgeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  // Cubic falloff: a linear ramp leaves a visible disc edge against a dark sky
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${((1 - i / 8) ** 3).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
