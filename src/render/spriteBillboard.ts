import * as THREE from 'three';
import { assetUrl } from '../config/paths';
import type { SpriteAtlasMeta } from '../game/types';

export interface LoadedSpriteSheet {
  meta: SpriteAtlasMeta;
  texture: THREE.Texture;
}

export async function loadSpriteSheet(metaUrl: string): Promise<LoadedSpriteSheet> {
  const res = await fetch(assetUrl(metaUrl));
  if (!res.ok) throw new Error(`Failed to fetch sprite atlas: ${metaUrl}`);
  const meta = (await res.json()) as SpriteAtlasMeta;

  const loader = new THREE.TextureLoader();
  const texture = await loader.loadAsync(assetUrl(meta.sheet));
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return { meta, texture };
}

/**
 * Foot-anchored pixel-art billboard mesh for Three.js diorama scenes.
 * Uses nearest-neighbor filtering, alpha cutout for clean shadow casting,
 * and automatic UV slicing from our packed JSON atlases.
 */
export class SpriteBillboard {
  public readonly group = new THREE.Group();
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  private readonly meta: SpriteAtlasMeta;
  private readonly texture: THREE.Texture;
  private currentAnim = '';
  private frameIdx = 0;
  private accumMs = 0;
  private doneOnce = false;

  constructor(sheet: LoadedSpriteSheet, worldHeight = 1.95) {
    this.meta = sheet.meta;
    this.texture = sheet.texture.clone();
    this.texture.needsUpdate = true;

    const aspect = sheet.meta.cellWidth / sheet.meta.cellHeight;
    const planeW = worldHeight * aspect;
    const planeH = worldHeight;

    const geo = new THREE.PlaneGeometry(planeW, planeH);
    // Shift geometry so the exact foot baseline (anchorY) sits at y = 0
    const bottomPadRatio = (sheet.meta.cellHeight - sheet.meta.anchorY) / sheet.meta.cellHeight;
    geo.translate(0, planeH * (0.5 - bottomPadRatio), 0);

    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      transparent: true,
      alphaTest: 0.45,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.group.add(this.mesh);

    // Subtle soft contact shadow disc grounded cleanly beneath the boots
    const shadowGeo = new THREE.CircleGeometry(planeW * 0.28, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0a0d16,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const contact = new THREE.Mesh(shadowGeo, shadowMat);
    contact.position.y = 0.02;
    this.group.add(contact);

    const first = Object.keys(sheet.meta.animations)[0];
    this.play(first, true);
  }

  public play(name: string, force = false): void {
    if (!force && this.currentAnim === name) return;
    if (!this.meta.animations[name]) return;
    this.currentAnim = name;
    this.frameIdx = 0;
    this.accumMs = 0;
    this.doneOnce = false;
    this.applyFrameUV();
  }

  public isFinished(): boolean {
    return this.doneOnce;
  }

  public update(dtMs: number): void {
    const anim = this.meta.animations[this.currentAnim];
    if (!anim || anim.frames.length === 0) return;

    const curFrame = anim.frames[this.frameIdx];
    this.accumMs += dtMs;
    if (this.accumMs >= curFrame.durationMs) {
      this.accumMs -= curFrame.durationMs;
      if (this.frameIdx + 1 < anim.frames.length) {
        this.frameIdx++;
      } else if (anim.loop) {
        this.frameIdx = 0;
      } else {
        this.doneOnce = true;
      }
      this.applyFrameUV();
    }
  }

  private applyFrameUV(): void {
    const anim = this.meta.animations[this.currentAnim];
    if (!anim) return;
    const fr = anim.frames[this.frameIdx];
    const img = this.texture.image as HTMLImageElement | undefined;
    if (!img || !img.width || !img.height) return;

    const uRepeat = fr.w / img.width;
    const vRepeat = fr.h / img.height;
    const uOffset = fr.x / img.width;
    // Flip Y because canvas top-left -> WebGL bottom-left UV space
    const vOffset = 1 - (fr.y + fr.h) / img.height;

    this.texture.repeat.set(uRepeat, vRepeat);
    this.texture.offset.set(uOffset, vOffset);
  }
}
