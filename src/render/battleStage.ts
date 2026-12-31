import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { CombatantState, ElementType } from '../game/battle/types';
import { loadSettings } from '../game/settings';
import { SpriteBillboard, loadSpriteSheet } from './spriteBillboard';
import { createCanalWallTexture, createCobblestoneTexture } from './textures';

interface ActorRig {
  stateId: string;
  side: 'ally' | 'enemy';
  billboard: SpriteBillboard;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
  flashTime: number;
  auraRing: THREE.Mesh;
  selectRing: THREE.Mesh;
  brokenTilt: number;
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
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly rigs = new Map<string, ActorRig>();
  private readonly particles: BurstParticle[] = [];
  private readonly shockwaves: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private readonly lanterns: Array<{ pivot: THREE.Group; light: THREE.PointLight; phase: number }> = [];
  private rainLines!: THREE.LineSegments;
  private rainGeo!: THREE.BufferGeometry;
  private readonly rainCount = 320;

  private rafId = 0;
  private lastTs = performance.now();
  private hitPauseMs = 0;
  private shakeAmp = 0;
  private readonly reduceShake = loadSettings().reduceShake;
  private camFocus = new THREE.Vector3(0, 1.55, 0);
  private camTargetPos = new THREE.Vector3(0.0, 3.55, 9.8);
  private disposed = false;
  private readonly onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene.background = new THREE.Color('#111829');
    this.scene.fog = new THREE.FogExp2('#162035', 0.042);

    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.copy(this.camTargetPos);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.42,
      0.62,
      0.72,
    );
    this.composer.addPass(this.bloomPass);

    this.buildArena();
    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);
  }

  private buildArena(): void {
    // Cool dusk sky fill + upper-left key light per ART_BIBLE
    const hemi = new THREE.HemisphereLight('#6f8bb8', '#2a222d', 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#c4d5f2', 1.45);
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

    // Swaying warm lanterns framing the battle bridge
    const postMat = new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.75 });
    for (const [lx, phase] of [
      [-5.2, 0.2],
      [0.0, 1.7],
      [5.2, 3.1],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.0, 6), postMat);
      post.position.set(lx, 1.5, -3.2);
      post.castShadow = true;
      this.scene.add(post);

      const pivot = new THREE.Group();
      pivot.position.set(lx, 2.95, -2.95);
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.24, 0.18),
        new THREE.MeshBasicMaterial({ color: '#ffd985' }),
      );
      bulb.position.y = -0.2;
      pivot.add(bulb);

      const light = new THREE.PointLight('#f5a642', 5.2, 10, 1.5);
      light.position.y = -0.24;
      pivot.add(light);

      this.scene.add(pivot);
      this.lanterns.push({ pivot, light, phase });
    }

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

    // Rain streaks
    const rainPos = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 22;
      const ry = Math.random() * 12;
      const rz = (Math.random() - 0.5) * 14;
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
    this.rainLines = new THREE.LineSegments(
      this.rainGeo,
      new THREE.LineBasicMaterial({ color: '#9eb6dc', transparent: true, opacity: 0.3 }),
    );
    this.scene.add(this.rainLines);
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

    const addRig = async (c: CombatantState, pos: THREE.Vector3) => {
      const sheet = await loadSpriteSheet(c.atlasUrl);
      const height = c.side === 'ally' ? 2.85 * c.scale : 3.05 * c.scale;
      const bb = new SpriteBillboard(sheet, height);
      bb.group.position.copy(pos);
      if (c.tintHex) {
        bb.material.color.set(c.tintHex);
      }
      this.scene.add(bb.group);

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
        offset: new THREE.Vector3(),
        flashTime: 0,
        auraRing,
        selectRing,
        brokenTilt: 0,
      });
    };

    await Promise.all([
      ...allies.map((a, i) => addRig(a, allyPositions[i] ?? new THREE.Vector3(-3.5, 0, i))),
      ...enemies.map((e, i) => addRig(e, enemyPositions[i] ?? new THREE.Vector3(3.2, 0, i))),
    ]);
  }

  public startLoop(): void {
    const tick = (ts: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      const t = ts * 0.001;

      if (this.hitPauseMs > 0) {
        this.hitPauseMs -= dt * 1000;
        this.composer.render();
        this.rafId = requestAnimationFrame(tick);
        return;
      }

      // Sway lanterns
      for (const l of this.lanterns) {
        l.pivot.rotation.z = Math.sin(t * 1.3 + l.phase) * 0.08;
        l.light.intensity = 5.0 + Math.sin(t * 6.5 + l.phase) * 0.35;
      }

      // Rain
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

      // Update actor rigs
      for (const rig of this.rigs.values()) {
        rig.offset.lerp(new THREE.Vector3(), Math.min(1, dt * 8));
        rig.billboard.group.position.copy(rig.basePos).add(rig.offset);
        rig.billboard.group.rotation.z += (rig.brokenTilt - rig.billboard.group.rotation.z) * Math.min(1, dt * 10);
        rig.billboard.update(dt * 1000);

        if (rig.flashTime > 0) {
          rig.flashTime -= dt;
          rig.billboard.material.emissive.setHex(0xffffff);
          rig.billboard.material.emissiveIntensity = Math.min(0.75, rig.flashTime * 5);
        } else {
          rig.billboard.material.emissive.setHex(0x000000);
          rig.billboard.material.emissiveIntensity = 0;
        }

        rig.auraRing.rotation.z = t * 1.4;
      }

      // Burst particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.scene.remove(p.mesh);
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
        new THREE.Vector3(this.camTargetPos.x + driftX, this.camTargetPos.y, this.camTargetPos.z),
        Math.min(1, dt * 4.2),
      );
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this.camera.lookAt(this.camFocus);

      this.composer.render();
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

      rig.billboard.group.visible = c.alive;
      rig.brokenTilt = c.broken ? -0.14 : 0;

      const auraMat = rig.auraRing.material as THREE.MeshBasicMaterial;
      if (c.isBoss) {
        if (c.chargingTelegraph) {
          auraMat.color.set('#c7d6ee');
          auraMat.opacity = 0.88;
        } else if (c.bossPhase === 2) {
          auraMat.color.set('#ff6b4a');
          auraMat.opacity = 0.72;
        } else {
          auraMat.opacity = 0;
        }
        if (c.tintHex) rig.billboard.material.color.set(c.tintHex);
      } else {
        auraMat.opacity = c.transformed ? 0.72 : 0;
      }

      const selMat = rig.selectRing.material as THREE.MeshBasicMaterial;
      selMat.opacity = c.id === activeActorId || c.id === hoveredTargetId ? 0.85 : 0;
      rig.selectRing.scale.setScalar(c.id === hoveredTargetId ? 1.15 : 1.0);
    }
  }

  public playAnim(id: string, anim: string, force = false): void {
    this.rigs.get(id)?.billboard.play(anim, force);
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
    const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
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

  public projectToScreen(id: string, yOffset = 2.6): { x: number; y: number } {
    const rig = this.rigs.get(id);
    if (!rig) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const v = rig.basePos.clone().add(new THREE.Vector3(0, yOffset, 0));
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  private resize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.dispose();
  }
}
