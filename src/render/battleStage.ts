import * as THREE from 'three';
import type { CombatantState, ElementType } from '../game/battle/types';
import { loadSettings } from '../game/settings';
import { PostPipeline, disposeTree } from './postfx';
import { SpriteBillboard, loadSpriteSheet } from './spriteBillboard';
import { createCanalWallTexture, createCobblestoneTexture, createForestFloorTexture, createSoftEdgeTexture } from './textures';

/** Where the fight takes place; decides the set, the light and the weather. */
export type BattleSetting = 'bridge' | 'forest' | 'belfry';

interface ActorRig {
  stateId: string;
  side: 'ally' | 'enemy';
  billboard: SpriteBillboard;
  basePos: THREE.Vector3;
  /** Where they stand on a wide screen; portrait screens pull both parties inward. */
  homeX: number;
  offset: THREE.Vector3;
  flashTime: number;
  auraRing: THREE.Mesh;
  selectRing: THREE.Mesh;
  brokenTilt: number;
  worldHeight: number;
  /** Set when defeated: seconds left before the body finishes fading. Heroes stay down instead. */
  fade: number | null;
  downed: boolean;
  phase2: SpriteBillboard | null;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

export class BattleStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly post: PostPipeline;
  private readonly rigs = new Map<string, ActorRig>();
  private readonly particles: BurstParticle[] = [];
  private readonly shockwaves: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private readonly lanterns: Array<{ pivot: THREE.Group; light: THREE.PointLight; phase: number }> = [];
  private rainGeo: THREE.BufferGeometry | null = null;
  private readonly rainCount = 320;

  private rafId = 0;
  private lastTs = performance.now();
  private hitPauseMs = 0;
  private shakeAmp = 0;
  private readonly reduceShake = loadSettings().reduceShake;
  private camFocus = new THREE.Vector3(0, 1.55, 0);
  private camTargetPos = new THREE.Vector3(0.0, 3.55, 9.8);
  private disposed = false;
  private hudBottom = 0;
  private pullBack = 0;
  private readonly tmp = new THREE.Vector3();
  private readonly burstGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  private readonly onResizeBound: () => void;

  private readonly props: SpriteBillboard[] = [];
  private hasBoss = false;

  constructor(canvas: HTMLCanvasElement, private readonly setting: BattleSetting = 'bridge') {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    const [sky, mist] = { bridge: ['#111829', '#162035'], forest: ['#08151a', '#0d2226'], belfry: ['#12131f', '#1b1d30'] }[this.setting];
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.FogExp2(mist, 0.042);

    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.copy(this.camTargetPos);

    this.post = new PostPipeline(this.renderer, this.scene, this.camera, false);
    this.post.setSize(window.innerWidth, window.innerHeight);
    this.post.setPreset(loadSettings().graphicsPreset);

    this.buildArena();
    this.applyView();
    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);
  }

  private buildArena(): void {
    // Cool dusk sky fill + upper-left key light per ART_BIBLE
    const hemi = new THREE.HemisphereLight('#7f9bc8', '#3a3040', 1.7);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#d2def5', 1.9);
    key.position.set(-7, 10, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#6482b0', 0.65);
    rim.position.set(7, 6, -10);
    this.scene.add(rim);

    if (this.setting === 'forest') this.buildForest();
    else if (this.setting === 'belfry') this.buildBelfry();
    else this.buildBridge();
  }

  private buildBridge(): void {
    // Cobblestone stone bridge battle stage
    const cobble = createCobblestoneTexture(7, 4);
    const wallTex = createCanalWallTexture(8, 1);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 1.2, 7.2),
      new THREE.MeshStandardMaterial({
        map: cobble.map,
        roughnessMap: cobble.roughnessMap,
        roughness: 0.72,
        metalness: 0.14,
      }),
    );
    floor.position.set(0, -0.6, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Low stone bridge parapet along back edge
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.78, 0.45),
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 }),
    );
    parapet.position.set(0, 0.39, -3.4);
    parapet.castShadow = true;
    parapet.receiveShadow = true;
    this.scene.add(parapet);

    this.addLanterns([[-5.2, 0.2], [0.0, 1.7], [5.2, 3.1]], -2.95, '#f5a642');

    // Distant Seventh Belfry silhouette rising behind the rain
    const towerMat = new THREE.MeshStandardMaterial({ color: '#1b263d', roughness: 0.96 });
    const belfry = new THREE.Mesh(new THREE.BoxGeometry(4.6, 18, 4.6), towerMat);
    belfry.position.set(0.0, 7.5, -21);
    this.scene.add(belfry);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.6, 7.0, 4), towerMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0.0, 20.0, -21);
    this.scene.add(spire);

    const belfryEye = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 2.2),
      new THREE.MeshBasicMaterial({ color: '#c7d6ee', transparent: true, opacity: 0.5 }),
    );
    belfryEye.position.set(0.0, 12.2, -18.65);
    this.scene.add(belfryEye);
    this.addRain();
  }

  private buildForest(): void {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(26, 1.2, 12),
      new THREE.MeshStandardMaterial({ map: createForestFloorTexture(false, 8, 4), roughness: 0.96 }),
    );
    floor.position.set(0, -0.6, -0.8);
    floor.receiveShadow = true;
    const trail = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 3.4),
      new THREE.MeshStandardMaterial({ map: createForestFloorTexture(true, 8, 1), roughness: 0.94 }),
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.set(0, 0.01, 0.4);
    trail.receiveShadow = true;
    this.scene.add(floor, trail);

    const wood: Array<[string, number, number, number, string?]> = [
      ['pine_a', -7.6, -3.6, 6.0], ['oldtree', -4.1, -3.9, 5.0], ['pine_b', 2.3, -4.0, 6.2], ['oldtree', 7.4, -3.7, 5.2],
      ['pine_b', -9.6, -5.6, 6.6, '#7f97a6'], ['pine_a', -5.9, -5.9, 6.4, '#7f97a6'], ['pine_b', -2.2, -5.7, 6.9, '#7f97a6'],
      ['pine_a', 0.4, -6.3, 6.6, '#7f97a6'], ['pine_b', 4.9, -5.8, 6.7, '#7f97a6'], ['pine_a', 9.4, -5.9, 6.3, '#7f97a6'],
      ['fern_a', -5.9, -2.3, 1.1], ['fern_b', -1.2, -2.7, 1.2], ['fern_a', 3.2, -2.5, 1.1], ['fern_b', 6.3, -2.2, 1.2], ['fern_a', -7.0, 2.9, 1.2], ['fern_b', 7.2, 2.9, 1.2],
    ];
    for (const [name, x, z, h, tint] of wood) this.addProp(name, x, z, h, tint);
    this.addLanterns([[-2.4, 0.4], [5.0, 2.2]], -2.9, '#ffd985');
  }

  private buildBelfry(): void {
    const cobble = createCobblestoneTexture(6, 4);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(18, 1.2, 9),
      new THREE.MeshStandardMaterial({ map: cobble.map, color: '#a9a6c0', roughness: 0.8 }),
    );
    floor.position.set(0, -0.6, -0.6);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Open bell arches: stone piers with the night behind them
    const stone = new THREE.MeshStandardMaterial({ map: createCanalWallTexture(1, 4), color: '#b3b0cc', roughness: 0.9 });
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.7, 0.5),
      new THREE.MeshStandardMaterial({ map: createCanalWallTexture(8, 1), color: '#b3b0cc', roughness: 0.9 }),
    );
    sill.position.set(0, 0.35, -3.9);
    this.scene.add(sill);
    for (const x of [-7.8, -2.6, 2.6, 7.8]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.2, 0.9), stone);
      pier.position.set(x, 3.6, -3.9);
      pier.castShadow = true;
      this.scene.add(pier);
    }
    for (const x of [-5.2, 0, 5.2]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.34, 4, 14, Math.PI), stone);
      arch.position.set(x, 4.1, -3.9);
      this.scene.add(arch);
    }
    const moon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: createSoftEdgeTexture(), color: '#c7d6ee', transparent: true, opacity: 0.5, depthWrite: false, fog: false }),
    );
    moon.scale.setScalar(13);
    moon.position.set(-3.5, 6.0, -16);
    this.scene.add(moon);
    this.addLanterns([[-2.6, 0.4], [2.6, 2.2]], -3.3, '#f4c86a');
    this.addRain(-4.6, -12);
  }

  private addProp(name: string, x: number, z: number, height: number, tint?: string): void {
    void loadSpriteSheet(`/assets/sprites/props/${name}.json`)
      .then((sheet) => {
        if (this.disposed) return;
        const bb = new SpriteBillboard(sheet, height);
        bb.group.position.set(x, 0, z);
        if (tint) bb.material.color.set(tint);
        this.scene.add(bb.group);
        this.props.push(bb);
      })
      .catch((err) => console.error(`Prop ${name} failed to load`, err));
  }

  private addLanterns(spots: Array<[number, number]>, z: number, color: string): void {
    const postMat = new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.75 });
    const soft = createSoftEdgeTexture();
    for (const [lx, phase] of spots) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.0, 6), postMat);
      post.position.set(lx, 1.5, z - 0.25);
      post.castShadow = true;
      this.scene.add(post);

      const pivot = new THREE.Group();
      pivot.position.set(lx, 2.95, z);
      const bulb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.08, 0.24, 6),
        new THREE.MeshBasicMaterial({ color: '#ffe39c' }),
      );
      bulb.position.y = -0.24;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.15, 6), postMat);
      cap.position.y = -0.05;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 6), postMat);
      foot.position.y = -0.38;
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: soft, color, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      halo.scale.setScalar(2.8);
      halo.position.y = -0.24;
      pivot.add(bulb, cap, foot, halo);

      const light = new THREE.PointLight(color, 5.2, 10, 1.5);
      light.position.y = -0.24;
      pivot.add(light);

      this.scene.add(pivot);
      this.lanterns.push({ pivot, light, phase });
    }
  }

  /** Falling rain between two depths (the belfry only sees it through the arches). */
  private addRain(nearZ = 7, farZ = -7): void {
    // Rain streaks
    const rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 22;
      const ry = Math.random() * 12;
      const rz = farZ + Math.random() * (nearZ - farZ);
      const idx = i * 6;
      rainPos[idx] = rx;
      rainPos[idx + 1] = ry;
      rainPos[idx + 2] = rz;
      rainPos[idx + 3] = rx - 0.14;
      rainPos[idx + 4] = ry - 0.68;
      rainPos[idx + 5] = rz;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainLines = new THREE.LineSegments(
      this.rainGeo,
      new THREE.LineBasicMaterial({ color: '#9eb6dc', transparent: true, opacity: 0.3 }),
    );
    this.scene.add(rainLines);
  }

  public async populateCombatants(allies: CombatantState[], enemies: CombatantState[]): Promise<void> {
    const allyPositions = [
      new THREE.Vector3(-2.6, 0, 1.05),
      new THREE.Vector3(-4.65, 0, -0.45),
    ];
    const enemyPositions = [
      new THREE.Vector3(1.9, 0, 0.9),
      new THREE.Vector3(4.55, 0, -0.55),
    ];

    this.hasBoss = enemies.some((e) => e.isBoss);
    this.applyView();

    const addRig = async (c: CombatantState, pos: THREE.Vector3) => {
      const sheet = await loadSpriteSheet(c.atlasUrl);
      const height = c.side === 'ally' ? 2.85 * c.scale : 3.05 * c.scale;
      const bb = new SpriteBillboard(sheet, height);
      bb.group.position.copy(pos);
      if (c.tintHex) {
        bb.material.color.set(c.tintHex);
      }
      if (bb.has('idle')) bb.play('idle', true);
      this.scene.add(bb.group);

      let phase2: SpriteBillboard | null = null;
      if (c.phase2AtlasUrl) {
        phase2 = new SpriteBillboard(await loadSpriteSheet(c.phase2AtlasUrl), height);
        phase2.play('idle', true);
        phase2.group.position.copy(pos);
        phase2.group.visible = false;
        this.scene.add(phase2.group);
      }

      // Resonance aura ring
      const auraGeo = new THREE.RingGeometry(0.82, 1.05, 28);
      auraGeo.rotateX(-Math.PI / 2);
      const auraMat = new THREE.MeshBasicMaterial({
        color: c.templateId === 'rowan' ? '#f4c86a' : '#5ed4b5',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const auraRing = new THREE.Mesh(auraGeo, auraMat);
      auraRing.position.set(pos.x, 0.04, pos.z);
      this.scene.add(auraRing);

      // Active turn / target reticle ring
      const selGeo = new THREE.RingGeometry(0.95, 1.12, 28);
      selGeo.rotateX(-Math.PI / 2);
      const selMat = new THREE.MeshBasicMaterial({
        color: c.side === 'ally' ? '#e0c27d' : '#d65e4c',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const selectRing = new THREE.Mesh(selGeo, selMat);
      selectRing.position.set(pos.x, 0.03, pos.z);
      this.scene.add(selectRing);

      this.rigs.set(c.id, {
        stateId: c.id,
        side: c.side,
        billboard: bb,
        basePos: pos.clone(),
        homeX: pos.x,
        offset: new THREE.Vector3(),
        flashTime: 0,
        auraRing,
        selectRing,
        brokenTilt: 0,
        worldHeight: height,
        fade: null,
        downed: false,
        phase2,
      });
    };

    await Promise.all([
      ...allies.map((a, i) => addRig(a, allyPositions[i] ?? new THREE.Vector3(-3.5, 0, i))),
      ...enemies.map((e, i) => addRig(e, enemyPositions[i] ?? new THREE.Vector3(3.2, 0, i))),
    ]);
    this.applyView();
  }

  public startLoop(): void {
    const tick = (ts: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      const t = ts * 0.001;

      if (this.hitPauseMs > 0) {
        this.hitPauseMs -= dt * 1000;
        this.post.render();
        this.rafId = requestAnimationFrame(tick);
        return;
      }

      // Sway lanterns
      for (const l of this.lanterns) {
        l.pivot.rotation.z = Math.sin(t * 1.3 + l.phase) * 0.08;
        l.light.intensity = 5.0 + Math.sin(t * 6.5 + l.phase) * 0.35;
      }

      // Rain
      if (this.rainGeo) {
        const pos = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < this.rainCount; i++) {
          const idx = i * 6;
          let x = pos.array[idx] - 2.2 * dt;
          let y = pos.array[idx + 1] - 13 * dt;
          if (y < 0) {
            y = 11 + Math.random() * 2;
            x = (Math.random() - 0.5) * 22;
          }
          pos.array[idx] = x;
          pos.array[idx + 1] = y;
          pos.array[idx + 3] = x - 0.14;
          pos.array[idx + 4] = y - 0.68;
        }
        pos.needsUpdate = true;
      }

      // Update actor rigs
      for (const rig of this.rigs.values()) {
        rig.offset.lerp(this.tmp.set(0, 0, 0), Math.min(1, dt * 8));
        rig.billboard.group.position.copy(rig.basePos).add(rig.offset);
        rig.billboard.group.rotation.z += (rig.brokenTilt - rig.billboard.group.rotation.z) * Math.min(1, dt * 10);
        rig.billboard.update(dt * 1000);

        if (rig.flashTime > 0) {
          rig.flashTime -= dt;
          rig.billboard.setFlash(Math.min(this.reduceShake ? 0.2 : 0.8, rig.flashTime * 5));
        } else {
          rig.billboard.setFlash(0);
        }

        rig.auraRing.rotation.y = t * 1.4;

        if (rig.fade !== null && rig.fade > 0) {
          rig.fade -= dt;
          rig.billboard.setOpacity(Math.max(0.01, Math.min(1, rig.fade / 0.7)));
          if (rig.fade <= 0) rig.billboard.group.visible = false;
        }
      }

      // Burst particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.scene.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          this.particles.splice(i, 1);
          continue;
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        p.vel.y -= 7.5 * dt;
        const life = 1 - p.age / p.maxAge;
        p.mesh.scale.setScalar(life);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = life;
      }

      // Shockwave rings
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        if (sw.age >= sw.maxAge) {
          this.scene.remove(sw.mesh);
          disposeTree(sw.mesh);
          this.shockwaves.splice(i, 1);
          continue;
        }
        const pr = sw.age / sw.maxAge;
        sw.mesh.scale.setScalar(0.5 + pr * 4.2);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - pr) * 0.85;
      }

      // Dynamic breathing camera + shake
      const driftX = Math.sin(t * 0.45) * 0.3;
      const sx = this.shakeAmp > 0 ? (Math.random() - 0.5) * this.shakeAmp : 0;
      const sy = this.shakeAmp > 0 ? (Math.random() - 0.5) * this.shakeAmp : 0;
      this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.8);

      this.camera.position.lerp(
        this.tmp.set(this.camTargetPos.x + driftX, this.camTargetPos.y, this.camTargetPos.z + this.pullBack),
        Math.min(1, dt * 4.2),
      );
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this.camera.lookAt(this.camFocus);

      this.post.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public syncStates(
    allies: CombatantState[],
    enemies: CombatantState[],
    activeActorId: string | null,
    hoveredTargetId: string | null,
  ): void {
    const all = [...allies, ...enemies];
    for (const c of all) {
      const rig = this.rigs.get(c.id);
      if (!rig) continue;

      if (c.bossPhase === 2 && rig.phase2) this.enterPhase2(rig);
      if (!c.alive && !rig.downed) {
        rig.downed = true;
        if (c.side === 'ally') {
          rig.billboard.play('knocked_out', true);
        } else {
          rig.billboard.play('defeat', true);
          rig.fade = c.isBoss ? 2.6 : 1.5;
        }
      } else if (c.alive && rig.downed) {
        rig.downed = false;
        rig.billboard.play('idle', true);
      }
      rig.brokenTilt = c.broken ? -0.14 : 0;

      const auraMat = rig.auraRing.material as THREE.MeshBasicMaterial;
      if (c.isBoss) {
        if (c.chargingTelegraph) {
          auraMat.color.set('#c7d6ee');
          auraMat.opacity = 0.88;
        } else if (c.bossPhase === 2) {
          auraMat.color.set('#ff6b4a');
          auraMat.opacity = c.alive ? 0.6 : 0;
        } else {
          auraMat.opacity = 0;
        }
        if (c.tintHex) rig.billboard.material.color.set(c.tintHex);
      } else {
        auraMat.opacity = c.transformed ? 0.72 : 0;
      }

      const selMat = rig.selectRing.material as THREE.MeshBasicMaterial;
      selMat.opacity = c.alive && (c.id === activeActorId || c.id === hoveredTargetId) ? 0.85 : 0;
      rig.selectRing.scale.setScalar(c.id === hoveredTargetId ? 1.15 : 1.0);
    }
  }

  private enterPhase2(rig: ActorRig): void {
    const next = rig.phase2;
    if (!next) return;
    rig.billboard.group.visible = false;
    rig.billboard = next;
    rig.phase2 = null;
    next.group.visible = true;
    if (next.has('transform')) next.playOnce('transform', 'idle');
  }

  /** Loop or hold an animation. Ignored for anyone who is down. */
  public playAnim(id: string, anim: string, force = false): void {
    const rig = this.rigs.get(id);
    if (rig && !rig.downed) rig.billboard.play(anim, force);
  }

  /** Play a one-shot animation, then return to `next`. */
  public playOnce(id: string, anim: string, next = 'idle'): void {
    const rig = this.rigs.get(id);
    if (rig && !rig.downed) rig.billboard.playOnce(anim, next);
  }

  /** Height of the bottom HUD in CSS pixels; the view shifts up so it never covers the fighters. */
  public setHudInset(px: number): void {
    if (Math.abs(px - this.hudBottom) < 2) return;
    this.hudBottom = px;
    this.applyView();
  }

  private applyView(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    // Narrow screens: widen the lens until both parties fit side to side
    const neededH = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(32)) / this.camera.aspect);
    this.camera.fov = Math.min(72, Math.max(38, THREE.MathUtils.radToDeg(neededH)));
    const narrow = THREE.MathUtils.clamp((1 - this.camera.aspect) / 0.5, 0, 1);
    this.pullBack = narrow * 2.6;
    for (const rig of this.rigs.values()) {
      rig.basePos.x = rig.homeX * (1 - narrow * 0.34);
      rig.auraRing.position.x = rig.basePos.x;
      rig.selectRing.position.x = rig.basePos.x;
      rig.phase2?.group.position.setX(rig.basePos.x);
    }
    const covered = this.hudBottom / h;
    // Short screens lose a lot of height to the HUD, so pull the lens back to keep heads in frame
    if (covered > 0.22) this.camera.fov *= 1 + (covered - 0.22) * (this.hasBoss ? 2.9 : 1.9);
    const shift = Math.max(0, covered - 0.16) * h * 0.55;
    this.camera.setViewOffset(w, h, 0, shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** Which living enemy sits under a screen point, if any. */
  public enemyAt(x: number, y: number): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1),
      this.camera,
    );
    const rigs = [...this.rigs.values()].filter((r) => r.side === 'enemy' && !r.downed);
    const hit = ray.intersectObjects(rigs.map((r) => r.billboard.mesh), false)[0];
    return rigs.find((r) => r.billboard.mesh === hit?.object)?.stateId ?? null;
  }

  public lungeActor(id: string, dirX: number, amount = 1.6): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    rig.offset.x = dirX * amount;
  }

  public flashHit(id: string, pauseMs = 55, shake = 0.22): void {
    const rig = this.rigs.get(id);
    if (rig) {
      rig.flashTime = 0.16;
      rig.offset.x = rig.side === 'enemy' ? 0.55 : -0.55;
    }
    this.hitPauseMs = Math.max(this.hitPauseMs, pauseMs);
    this.shakeAmp = Math.max(this.shakeAmp, shake * (this.reduceShake ? 0.18 : 1.0));
  }

  public spawnBurst(id: string, element: ElementType | 'resonance' | 'heal' | 'break'): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    const center = rig.basePos.clone().add(new THREE.Vector3(0, 1.35, 0.2));
    const colorMap: Record<string, string> = {
      steel: '#dce7fa',
      pierce: '#a9e6d8',
      bell: '#f4c86a',
      fire: '#ff8a4c',
      resonance: '#ffe89c',
      heal: '#6fe6b8',
      break: '#ffd166',
    };
    const hex = colorMap[element] ?? '#f4c86a';
    const count = element === 'break' || element === 'resonance' ? 24 : 14;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.burstGeo, mat);
      mesh.position.copy(center);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 4.2;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.8, (Math.random() - 0.5) * 2.5);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, age: 0, maxAge: 0.45 + Math.random() * 0.35 });
    }

    // Expanding shockwave ring for Bell / Break / Resonance
    if (element === 'bell' || element === 'break' || element === 'resonance') {
      const sGeo = new THREE.RingGeometry(0.28, 0.44, 32);
      const sMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const sw = new THREE.Mesh(sGeo, sMat);
      sw.position.copy(center);
      this.scene.add(sw);
      this.shockwaves.push({ mesh: sw, age: 0, maxAge: 0.5 });
    }
  }

  public focusCamera(mode: 'wide' | 'hero' | 'enemy' | 'resonance'): void {
    if (mode === 'wide') {
      this.camTargetPos.set(0.0, 3.55, 9.8);
      this.camFocus.set(0, 1.55, 0);
    } else if (mode === 'hero') {
      this.camTargetPos.set(-2.4, 2.8, 7.6);
      this.camFocus.set(-2.6, 1.55, 0);
    } else if (mode === 'enemy') {
      this.camTargetPos.set(2.0, 2.9, 8.0);
      this.camFocus.set(2.6, 1.55, 0);
    } else {
      this.camTargetPos.set(-1.6, 2.4, 6.2);
      this.camFocus.set(-2.9, 1.65, 0);
    }
  }

  /** Screen position of a fighter; `heightFrac` 0 = feet, 1 = top of the sprite cell. */
  public projectToScreen(id: string, heightFrac: number): { x: number; y: number } {
    const rig = this.rigs.get(id);
    if (!rig) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const v = this.tmp.copy(rig.basePos);
    v.y += rig.worldHeight * heightFrac;
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  private resize(): void {
    this.applyView();
    this.post.setSize(window.innerWidth, window.innerHeight);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    for (const rig of this.rigs.values()) {
      rig.billboard.dispose();
      rig.phase2?.dispose();
    }
    disposeTree(this.scene);
    this.burstGeo.dispose();
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
