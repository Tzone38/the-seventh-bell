import * as THREE from 'three';

/**
 * Generates crisp nearest-neighbor pixel-art NPC sprites (48×64 native canvas)
 * with coats, lapels, scarves/aprons, boots, layered hair, readable eyes, and
 * 1px dark indigo outline — honoring ART_BIBLE.md without colored boxes.
 */
export function createNpcSpriteGroup(
  coatColor: string,
  accentColor: string,
  hairColor: string,
  worldHeight = 1.92,
): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const outline = '#141824';
  const skin = '#e6c09e';
  const skinShade = '#c69a77';
  const boot = '#2b2421';

  // Helper pixel rect
  const r = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Silhouette outline pass
  r(16, 6, 16, 17, outline); // head
  r(12, 22, 24, 24, outline); // torso/coat
  r(14, 46, 8, 13, outline); // left leg
  r(26, 46, 8, 13, outline); // right leg

  // Boots
  r(15, 52, 6, 6, boot);
  r(27, 52, 6, 6, boot);
  r(15, 57, 6, 1, '#4a3d36');
  r(27, 57, 6, 1, '#4a3d36');

  // Legs / trousers
  r(15, 45, 6, 7, '#2d2931');
  r(27, 45, 6, 7, '#2d2931');

  // Coat & folds
  r(13, 23, 22, 23, coatColor);
  // Subtle right-side shadow per ART_BIBLE upper-left key light
  ctx.fillStyle = 'rgba(10, 14, 26, 0.25)';
  ctx.fillRect(28, 23, 7, 23);
  // Subtle top-left highlight
  ctx.fillStyle = 'rgba(255, 245, 225, 0.14)';
  ctx.fillRect(13, 23, 6, 14);

  // Coat slit & seam
  r(23, 36, 2, 10, outline);
  // Scarf / collar / apron accent
  r(17, 22, 14, 5, accentColor);
  r(20, 27, 8, 8, accentColor);
  // Belt + brass buckle
  r(13, 35, 22, 3, '#2b2019');
  r(22, 35, 4, 3, '#d9b56c');

  // Arms & hands
  r(10, 25, 4, 15, coatColor);
  r(34, 25, 4, 15, coatColor);
  r(10, 39, 4, 4, skin);
  r(34, 39, 4, 4, skin);

  // Head & readable face
  r(17, 10, 14, 12, skin);
  r(26, 10, 5, 12, skinShade);
  // Eyes
  r(19, 15, 2, 3, outline);
  r(26, 15, 2, 3, outline);
  r(19, 15, 1, 1, '#fff5e6');
  r(26, 15, 1, 1, '#fff5e6');
  // Subtle mouth
  r(22, 19, 3, 1, '#7a5241');

  // Layered hair cap
  r(16, 6, 16, 7, hairColor);
  r(15, 9, 3, 8, hairColor);
  r(30, 9, 3, 8, hairColor);
  r(18, 12, 3, 2, hairColor);
  r(25, 12, 3, 2, hairColor);
  ctx.fillStyle = 'rgba(255, 240, 210, 0.16)';
  ctx.fillRect(17, 7, 8, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const group = new THREE.Group();
  const aspect = 48 / 64;
  const planeW = worldHeight * aspect;
  const geo = new THREE.PlaneGeometry(planeW, worldHeight);
  geo.translate(0, worldHeight * 0.5, 0);

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.45,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  group.add(mesh);

  // Soft grounded contact shadow
  const shGeo = new THREE.CircleGeometry(planeW * 0.34, 16);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({ color: 0x0a0d16, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  sh.position.y = 0.02;
  group.add(sh);

  return group;
}
