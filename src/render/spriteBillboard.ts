import * as THREE from 'three';
import { assetUrl } from '../config/paths';
import type { SpriteAtlasMeta } from '../game/types';

export interface LoadedSpriteSheet {
  meta: SpriteAtlasMeta;
  texture: THREE.Texture;
}

const sheetCache = new Map<string, Promise<ImageSheet>>();

interface ImageSheet {
  meta: SpriteAtlasMeta;
  image: HTMLImageElement;
}

/** Atlas JSON + image are cached for the session; each caller gets its own GPU texture. */
export async function loadSpriteSheet(metaUrl: string): Promise<LoadedSpriteSheet> {
  let pending = sheetCache.get(metaUrl);
  if (!pending) {
    pending = fetchSheet(metaUrl);
    sheetCache.set(metaUrl, pending);
    pending.catch(() => sheetCache.delete(metaUrl));
  }
  const { meta, image } = await pending;
  return { meta, texture: configure(new THREE.Texture(image)) };
}

function configure(texture: THREE.Texture): THREE.Texture {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

async function fetchSheet(metaUrl: string): Promise<ImageSheet> {
  const res = await fetch(assetUrl(metaUrl));
  // A single-page host answers a missing file with index.html and status 200
  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) throw new Error(`Failed to fetch sprite atlas: ${metaUrl}`);
  const meta = (await res.json()) as SpriteAtlasMeta;

  const image = await new THREE.ImageLoader().loadAsync(assetUrl(meta.sheet));
  return { meta, image };
}

/** Share of its own colour a sprite shows regardless of scene light. */
export const SPRITE_SELF_LIGHT = 0.34;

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
  private nextAnim: string | null = null;
  private readonly contactMat: THREE.MeshBasicMaterial;

  constructor(sheet: LoadedSpriteSheet, worldHeight = 1.95) {
    this.meta = sheet.meta;
    this.texture = sheet.texture.clone();
    this.texture.needsUpdate = true;

    const aspect = sheet.meta.cellWidth / sheet.meta.cellHeight;
    // Sheets with roomier cells (wide weapon swings) keep their scale through unitHeight
    const planeH = (worldHeight * sheet.meta.cellHeight) / (sheet.meta.unitHeight ?? sheet.meta.cellHeight);
    const planeW = planeH * aspect;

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

    // Lift sprites slightly out of the scene lighting so faces stay readable at night
    this.material.emissiveMap = this.texture;
    this.setFlash(0);

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.group.add(this.mesh);

    // Subtle soft contact shadow disc grounded cleanly beneath the boots
    const shadowGeo = new THREE.CircleGeometry(Math.min(planeW, worldHeight) * 0.28, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0a0d16,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const contact = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactMat = shadowMat;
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
    this.nextAnim = null;
    this.applyFrameUV();
  }

  public has(name: string): boolean {
    return Boolean(this.meta.animations[name]);
  }

  public current(): string {
    return this.currentAnim;
  }

  /** Play a one-shot animation, then settle into `next`. */
  public playOnce(name: string, next: string): void {
    if (!this.has(name)) return;
    this.play(name, true);
    this.nextAnim = next;
  }

  /** 0 = normal, 1 = full white-hot hit flash. */
  public setFlash(amount: number): void {
    this.material.emissive.setScalar(1);
    this.material.emissiveIntensity = SPRITE_SELF_LIGHT + amount * 2.2;
  }

  /** Fade the sprite and its contact shadow together. */
  public setOpacity(o: number): void {
    this.material.opacity = o;
    this.material.alphaTest = 0.45 * o;
    this.contactMat.opacity = 0.42 * o;
  }

  public dispose(): void {
    this.texture.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
    this.contactMat.dispose();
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
        if (this.nextAnim) {
          this.play(this.nextAnim, true);
          return;
        }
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
