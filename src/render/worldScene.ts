import * as THREE from 'three';
import { soundEngine } from '../audio/soundEngine';
import { ZONES } from '../data/worldData';
import { pollGamepad } from '../game/gamepad';
import type { Direction, GraphicsPreset } from '../game/types';
import type {
  BellSwitchDef,
  ChestDef,
  NpcDef,
  PatrolEnemyDef,
  PortalDef,
  WorldState,
  ZoneDef,
  ZoneId,
} from '../game/world/types';
import { PostPipeline, disposeTree } from './postfx';
import { SpriteBillboard, loadSpriteSheet } from './spriteBillboard';
import {
  createCanalWallTexture,
  createCobblestoneTexture,
  createForestFloorTexture,
  createPlankTexture,
  createPlasterTimberTexture,
  createSlateRoofTexture,
  createSoftEdgeTexture,
  createWarmWindowTexture,
} from './textures';

export interface WorldCallbacks {
  onZoneChanged: (zone: ZoneDef) => void;
  onPrompt: (label: string | null) => void;
  onTalkNpc: (npc: NpcDef) => void;
  onChestOpen: (chest: ChestDef) => void;
  onBellRing: (bell: BellSwitchDef) => void;
  onSummit: () => void;
  onLockedPortal: (portal: PortalDef) => void;
  onEncounter: (enemy: PatrolEnemyDef, firstStrike: boolean) => void;
  onFps: (fps: number) => void;
}

interface PatrolRig {
  def: PatrolEnemyDef;
  billboard: SpriteBillboard;
  dir: number;
  baseX: number;
  baseZ: number;
  facingVec: THREE.Vector2;
}

interface BellRig {
  def: BellSwitchDef;
  pivot: THREE.Group;
  swingAmp: number;
  glowMat: THREE.MeshBasicMaterial;
}

type Interactable =
  | { kind: 'npc'; def: NpcDef; x: number; z: number; label: string }
  | { kind: 'portal'; def: PortalDef; x: number; z: number; label: string }
  | { kind: 'chest'; def: ChestDef; x: number; z: number; label: string }
  | { kind: 'bell'; def: BellSwitchDef; x: number; z: number; label: string };

/** A real bell profile: crown, shoulder, waist and flared lip. Centred on y = 0. */
function createBellGeometry(radius: number, height: number): THREE.LatheGeometry {
  const profile: Array<[number, number]> = [
    [0.0, 1.0], [0.16, 1.0], [0.18, 0.94], [0.42, 0.9], [0.54, 0.8], [0.58, 0.62],
    [0.64, 0.4], [0.76, 0.2], [0.94, 0.07], [1.0, 0.0], [0.9, 0.0], [0.72, 0.16],
  ];
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * radius, (y - 0.5) * height)), 20);
}

function interiorWall(): THREE.CanvasTexture {
  const tex = createPlasterTimberTexture();
  tex.repeat.set(3, 1);
  return tex;
}

export class WorldScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly post: PostPipeline;
  private readonly worldGroup = new THREE.Group();

  private rowan!: SpriteBillboard;
  private tamsin!: SpriteBillboard;
  private tamsinFacing: Direction = 'down';
  /** Rowan's recent positions; Tamsin walks the same line a few steps behind. */
  private trail: THREE.Vector2[] = [];
  private zoneTime = 0;
  private loadToken = 0;
  private currentZone: ZoneDef;
  private facing: Direction = 'down';
  private interacting = false;
  private modalOpen = false;
  private disposed = false;
  private rafId = 0;
  private lastTs = performance.now();
  private fpsFrames = 0;
  private fpsAccum = 0;

  private readonly keys = new Set<string>();
  private readonly touchVec = new THREE.Vector2();
  private activeInteractable: Interactable | null = null;
  private lastPrompt: string | null = null;

  private lanterns: Array<{ pivot: THREE.Group; light: THREE.PointLight; phase: number; base: number }> = [];
  private winMats: THREE.MeshStandardMaterial[] = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainGeo: THREE.BufferGeometry | null = null;
  private fireflies: THREE.Points | null = null;
  private fireflyGeo: THREE.BufferGeometry | null = null;
  private swayTrees: THREE.Group[] = [];
  private ripples: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private smokePuffs: Array<{ mesh: THREE.Mesh; age: number; maxAge: number; driftX: number }> = [];
  private patrols: PatrolRig[] = [];
  private bellRigs: BellRig[] = [];
  private chestMeshes = new Map<string, THREE.Object3D>();
  private folk: Array<{ def: NpcDef; billboard: SpriteBillboard }> = [];
  private animatedProps: SpriteBillboard[] = [];
  private summitGlow: THREE.MeshBasicMaterial | null = null;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onResizeBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly state: WorldState,
    private readonly cb: WorldCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120);
    this.post = new PostPipeline(this.renderer, this.scene, this.camera, true);
    this.post.setSize(window.innerWidth, window.innerHeight);

    this.scene.add(this.worldGroup);
    this.currentZone = ZONES[state.zone];

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.keys.delete(e.key.toLowerCase());
    this.onResizeBound = () => this.resize();
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('resize', this.onResizeBound);
  }

  public async init(): Promise<void> {
    const [rowanSheet, tamsinSheet] = await Promise.all([
      loadSpriteSheet('/assets/sprites/rowan/field.json'),
      loadSpriteSheet('/assets/sprites/tamsin/field.json'),
    ]);
    if (this.disposed) return;
    this.tamsin = new SpriteBillboard(tamsinSheet, 2.0);
    this.scene.add(this.tamsin.group);
    this.rowan = new SpriteBillboard(rowanSheet, 2.02);
    this.scene.add(this.rowan.group);
    await this.loadZone(this.state.zone, this.state.playerX, this.state.playerZ);
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.keys.clear();
      this.touchVec.set(0, 0);
      this.lastPrompt = null;
    }
  }

  /** Analog stick input, each axis -1..1. Pushing to the rim runs. */
  public setTouchVector(x: number, y: number): void {
    this.touchVec.set(x, y);
  }

  /** Bring Tamsin in behind Rowan when she joins mid-scene. */
  public refreshParty(): void {
    void this.loadZone(this.state.zone, this.state.playerX, this.state.playerZ);
  }

  public triggerInteract(): void {
    if (this.modalOpen) return;
    this.interacting = true;
    this.rowan.play(`interact_${this.facing}`, true);

    const it = this.activeInteractable;
    if (!it) return;

    if (it.kind === 'npc') {
      soundEngine.playMenuClick();
      this.cb.onTalkNpc(it.def);
    } else if (it.kind === 'portal') {
      if (it.def.requiresPuzzle) {
        if (!this.state.puzzleSolved) soundEngine.playGuardClang();
        this.cb.onSummit();
      } else if (!this.isPortalOpen(it.def)) {
        soundEngine.playGuardClang();
        this.cb.onLockedPortal(it.def);
      } else {
        soundEngine.playMenuClick();
        void this.loadZone(it.def.targetZone, it.def.spawnX, it.def.spawnZ);
      }
    } else if (it.kind === 'chest') {
      if (!this.state.openedChests.includes(it.def.id)) {
        soundEngine.playHeal();
        const lid = this.chestMeshes.get(it.def.id);
        if (lid) lid.rotation.x = -1.15;
        this.cb.onChestOpen(it.def);
      }
    } else if (it.kind === 'bell') {
      soundEngine.playBellNote(it.def.freqHz, 1.45);
      const rig = this.bellRigs.find((b) => b.def.id === it.def.id);
      if (rig) rig.swingAmp = 0.42;
      this.cb.onBellRing(it.def);
    }
  }

  private isPortalOpen(p: PortalDef): boolean {
    if (p.requires === 'tamsin') return this.state.metTamsin;
    if (p.requires === 'belfry_key') return this.state.hasBelfryKey || this.state.bossDefeated;
    return true;
  }

  public setPreset(p: GraphicsPreset): void {
    this.post.setPreset(p);
  }

  public updatePuzzleGlow(): void {
    for (const b of this.bellRigs) {
      const lit = this.state.puzzleSolved || this.state.bellSequence.includes(b.def.id);
      b.glowMat.opacity = lit ? 0.85 : 0.22;
    }
    if (this.summitGlow) {
      this.summitGlow.opacity = this.state.puzzleSolved ? 0.85 : 0.14;
      this.summitGlow.color.set(this.state.puzzleSolved ? '#f4c86a' : '#4a556e');
    }
  }

  public async loadZone(zoneId: ZoneId, spawnX?: number, spawnZ?: number): Promise<void> {
    const token = ++this.loadToken;
    const def = ZONES[zoneId];
    this.currentZone = def;
    this.activeInteractable = null;
    this.lastPrompt = null;
    this.cb.onPrompt(null);
    this.zoneTime = 0;
    this.state.zone = zoneId;
    this.state.playerX = spawnX ?? def.spawnX;
    this.state.playerZ = spawnZ ?? def.spawnZ;
    this.rowan.group.position.set(this.state.playerX, 0, this.state.playerZ);

    this.tamsin.group.visible = this.state.metTamsin;
    this.tamsin.group.position.set(this.state.playerX - 0.75, 0, this.state.playerZ - 0.3);
    this.tamsinFacing = this.facing;
    this.trail = [];

    // Clear previous zone geometry & rigs
    disposeTree(this.worldGroup);
    this.worldGroup.clear();
    this.lanterns = [];
    this.winMats = [];
    this.rainLines = null;
    this.rainGeo = null;
    this.fireflies = null;
    this.fireflyGeo = null;
    this.swayTrees = [];
    this.ripples = [];
    this.smokePuffs = [];
    this.patrols = [];
    this.bellRigs = [];
    this.chestMeshes.clear();
    this.folk = [];
    this.animatedProps = [];
    this.summitGlow = null;

    const isDawnTown = zoneId === 'town' && this.state.bossDefeated;
    this.scene.background = new THREE.Color(isDawnTown ? '#6b6d82' : def.bgColor);
    this.scene.fog = new THREE.FogExp2(isDawnTown ? '#b58870' : def.fogColor, isDawnTown ? 0.022 : def.fogDensity);

    // Shared zone lighting
    const isInterior = def.weather === 'interior';
    const hemi = new THREE.HemisphereLight(
      isDawnTown ? '#f4c898' : isInterior ? '#d8b488' : def.weather === 'forest_night' ? '#6f9aa4' : '#7c97c4',
      isDawnTown ? '#5e4338' : '#241e26',
      isDawnTown ? 1.5 : isInterior ? 1.5 : def.weather === 'forest_night' ? 1.9 : 1.6,
    );
    this.worldGroup.add(hemi);

    const key = new THREE.DirectionalLight(
      isDawnTown ? '#ffe0b2' : isInterior ? '#f4cf98' : def.weather === 'forest_night' ? '#9bc2d4' : '#b7c9e8',
      isDawnTown ? 2.0 : isInterior ? 1.3 : 1.9,
    );
    key.position.set(-9, 12, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -15;
    key.shadow.camera.right = 15;
    key.shadow.camera.top = 15;
    key.shadow.camera.bottom = -15;
    this.worldGroup.add(key);

    if (zoneId === 'town') this.buildTown(def);
    else if (zoneId === 'interior_shop') this.buildShopInterior(def);
    else if (zoneId === 'interior_inn') this.buildInnInterior(def);
    else if (zoneId === 'forest') this.buildForest(def);
    else if (zoneId === 'hidden_grove') this.buildHiddenGrove(def);
    else if (zoneId === 'dungeon') this.buildDungeon(def);

    // Subtle glowing floor markers for portals
    for (const p of def.portals) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.56, 20),
        new THREE.MeshBasicMaterial({
          color: p.hidden ? '#6fe6b8' : p.requiresPuzzle ? '#f4c86a' : '#b39356',
          transparent: true,
          opacity: p.hidden ? 0.35 : 0.62,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.03, p.z);
      this.worldGroup.add(ring);
    }

    // Populate chests
    for (const ch of def.chests) {
      const { group, lid } = this.buildChest();
      group.position.set(ch.x, 0, ch.z);
      if (this.state.openedChests.includes(ch.id)) lid.rotation.x = -1.15;
      this.worldGroup.add(group);
      this.chestMeshes.set(ch.id, lid);
    }

    // Reset camera smoothly & apply preset
    this.camera.position.set(this.state.playerX * 0.35, isInterior ? 4.8 : 5.4, isInterior ? 9.2 : 14.0);
    this.cb.onZoneChanged(def);
    await Promise.all([this.spawnFolk(def, token), this.spawnPatrols(def, token)]);
  }

  private async spawnFolk(def: ZoneDef, token: number): Promise<void> {
    await Promise.all(
      def.npcs.map(async (npc) => {
        if (npc.joinsParty && this.state.metTamsin) return;
        const url = npc.spriteUrl ?? `/assets/sprites/folk/${npc.id}.json`;
        const sheet = await loadSpriteSheet(url);
        if (token !== this.loadToken || this.disposed) return;
        const bb = new SpriteBillboard(sheet, npc.height ?? 2.0);
        bb.play(bb.has('idle_down') ? 'idle_down' : 'idle', true);
        bb.group.position.set(npc.x, 0, npc.z);
        this.worldGroup.add(bb.group);
        this.folk.push({ def: npc, billboard: bb });
      }),
    );
  }

  /** Sculpted set dressing. `pivot` receives the sprite so callers can sway it. */
  private addProp(name: string, x: number, z: number, height: number, opts: { flip?: boolean; tint?: string; sway?: boolean } = {}): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    this.worldGroup.add(pivot);
    if (opts.sway) this.swayTrees.push(pivot);
    const token = this.loadToken;
    void loadSpriteSheet(`/assets/sprites/props/${name}.json`)
      .then((sheet) => {
        if (token !== this.loadToken || this.disposed) return;
        const bb = new SpriteBillboard(sheet, height);
        if (opts.flip) bb.mesh.scale.x = -1;
        if (opts.tint) bb.material.color.set(opts.tint);
        pivot.add(bb.group);
        if (sheet.meta.animations.idle.frames.length > 1) this.animatedProps.push(bb);
      })
      .catch((err) => console.error(`Prop ${name} failed to load`, err));
    return pivot;
  }

  /** A brass-bound chest: planked body, barrel lid hinged at the back. */
  private buildChest(): { group: THREE.Group; lid: THREE.Group } {
    const wood = new THREE.MeshStandardMaterial({ map: createPlankTexture(1, 1), color: '#c79a6a', roughness: 0.8 });
    const brass = new THREE.MeshStandardMaterial({ color: '#d9a94e', roughness: 0.38, metalness: 0.5, emissive: '#3a2810' });
    const dark = new THREE.MeshStandardMaterial({ color: '#15101a', roughness: 1 });
    const group = new THREE.Group();
    const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    part(group, new THREE.BoxGeometry(0.92, 0.42, 0.56), wood, 0, 0.23, 0);
    part(group, new THREE.BoxGeometry(0.84, 0.02, 0.48), dark, 0, 0.445, 0);
    part(group, new THREE.BoxGeometry(0.96, 0.06, 0.6), brass, 0, 0.05, 0);

    const lid = new THREE.Group();
    lid.position.set(0, 0.45, -0.28);
    const barrel = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    part(lid, barrel(0.28, 0.92), wood, 0, 0, 0.28);
    for (const x of [-0.36, 0.36]) {
      part(lid, barrel(0.3, 0.09), brass, x, 0, 0.28);
      part(group, new THREE.BoxGeometry(0.09, 0.42, 0.6), brass, x, 0.23, 0);
    }
    part(lid, new THREE.BoxGeometry(0.16, 0.18, 0.05), brass, 0, -0.01, 0.585);
    part(lid, new THREE.BoxGeometry(0.035, 0.07, 0.02), dark, 0, -0.02, 0.615);
    group.add(lid);
    return { group, lid };
  }

  private addLantern(x: number, y: number, z: number, intensity = 5.5, phase = 0, color = '#f5a642', hung = false): void {
    const postMat = new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.75 });
    if (hung) {
      // Indoors: a thin chain from the rafters
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 4, 4), postMat);
      chain.position.set(x + 0.32, y + 1.95, z);
      this.worldGroup.add(chain);
    } else {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, y, 6), postMat);
      pole.position.set(x, y * 0.5, z);
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 5), postMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(x + 0.17, y - 0.02, z);
      this.worldGroup.add(pole, arm);
    }

    const pivot = new THREE.Group();
    pivot.position.set(x + 0.32, y - 0.02, z);
    const bulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.07, 0.2, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe39c' }),
    );
    bulb.position.y = -0.24;
    pivot.add(bulb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.13, 6), postMat);
    cap.position.y = -0.08;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 6), postMat);
    foot.position.y = -0.365;
    pivot.add(cap, foot);
    for (let i = 0; i < 6; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.24, 4), postMat);
      bar.position.set(Math.cos((i * Math.PI) / 3) * 0.1, -0.24, Math.sin((i * Math.PI) / 3) * 0.1);
      pivot.add(bar);
    }
    // Halo in the damp air, and the pool it throws on the ground
    const soft = createSoftEdgeTexture();
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: soft, color, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    halo.scale.setScalar(2.4);
    halo.position.y = -0.24;
    pivot.add(halo);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 3.2),
      new THREE.MeshBasicMaterial({ map: soft, color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + 0.3, 0.025, z);
    this.worldGroup.add(pool);
    const light = new THREE.PointLight(color, intensity, 10.5, 1.5);
    light.position.y = -0.26;
    pivot.add(light);
    this.worldGroup.add(pivot);
    this.lanterns.push({ pivot, light, phase, base: intensity });
  }

  private addRain(spreadX = 28): void {
    const count = 420;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * spreadX;
      const ry = Math.random() * 14;
      const rz = (Math.random() - 0.5) * 18 + 2;
      const idx = i * 6;
      pos[idx] = rx;
      pos[idx + 1] = ry;
      pos[idx + 2] = rz;
      pos[idx + 3] = rx - 0.14;
      pos[idx + 4] = ry - 0.72;
      pos[idx + 5] = rz;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainLines = new THREE.LineSegments(
      this.rainGeo,
      new THREE.LineBasicMaterial({ color: '#9db4d8', transparent: true, opacity: 0.32 }),
    );
    this.worldGroup.add(this.rainLines);
  }

  private buildTown(def: ZoneDef): void {
    const cobble = createCobblestoneTexture(8, 3);
    const wallTex = createCanalWallTexture(10, 1);
    const plasterTex = createPlasterTimberTexture();
    const roofTex = createSlateRoofTexture(3, 2);
    const windowTex = createWarmWindowTexture();

    const quay = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 1.4, def.depth),
      new THREE.MeshStandardMaterial({ map: cobble.map, roughnessMap: cobble.roughnessMap, roughness: 0.78 }),
    );
    quay.position.set(0, -0.7, 0.2);
    quay.receiveShadow = true;
    this.worldGroup.add(quay);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 1.6, 0.35),
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }),
    );
    wall.position.set(0, -0.78, 4.3);
    this.worldGroup.add(wall);

    // Canal water + ripples
    const canal = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 12),
      new THREE.MeshStandardMaterial({ color: '#112030', roughness: 0.16, metalness: 0.75 }),
    );
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(0, -1.15, 9.8);
    this.worldGroup.add(canal);

    const rGeo = new THREE.RingGeometry(0.08, 0.12, 20);
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(
        rGeo,
        new THREE.MeshBasicMaterial({ color: '#7da0c4', transparent: true, opacity: 0.4, depthWrite: false }),
      );
      mesh.position.set((Math.random() - 0.5) * 20, -1.12, 4.9 + Math.random() * 4.5);
      this.worldGroup.add(mesh);
      this.ripples.push({ mesh, age: Math.random() * 1.4, maxAge: 1.1 + Math.random() * 0.6 });
    }

    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.58 });
    const makeBuilding = (x: number, w: number, h: number, tint = '#ffffff') => {
      const g = new THREE.Group();
      g.position.set(x, 0, -2.7);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 3.0),
        new THREE.MeshStandardMaterial({ map: plasterTex, color: tint, roughness: 0.88 }),
      );
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.76, 2.2, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.02, 1, 0.6);
      roof.position.y = h + 1.05;
      roof.castShadow = true;
      g.add(roof);

      for (const wx of [-w * 0.25, w * 0.25]) {
        const wm = new THREE.MeshStandardMaterial({
          map: windowTex,
          emissive: '#e09638',
          emissiveMap: windowTex,
          emissiveIntensity: 0.95,
        });
        this.winMats.push(wm);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.18), wm);
        win.position.set(wx, Math.min(2.6, h * 0.62), 1.52);
        g.add(win);
      }
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 2.0, 0.14),
        new THREE.MeshStandardMaterial({ color: '#332018', roughness: 0.85 }),
      );
      door.position.set(0, 1.0, 1.48);
      g.add(door);
      this.worldGroup.add(g);
    };

    makeBuilding(-8.2, 4.6, 4.2, '#a3adb8');
    makeBuilding(-2.2, 6.2, 4.7, '#d8d2c7'); // Harrow's shop
    makeBuilding(4.8, 5.4, 4.6, '#b7b9c4');  // The Quiet Oar inn

    // Chimney + smoke on Harrow's shop
    const chim = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 2.2, 0.7),
      new THREE.MeshStandardMaterial({ color: '#393238', roughness: 0.9 }),
    );
    chim.position.set(-0.2, 6.0, -3.1);
    this.worldGroup.add(chim);
    const sGeo = new THREE.DodecahedronGeometry(0.28, 0);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(
        sGeo,
        new THREE.MeshBasicMaterial({ color: '#556278', transparent: true, opacity: 0.25, depthWrite: false }),
      );
      this.worldGroup.add(m);
      this.smokePuffs.push({ mesh: m, age: (i / 9) * 4.2, maxAge: 4.2, driftX: 0.4 + Math.random() * 0.3 });
    }

    // Swaying lanterns
    this.addLantern(-8.5, 3.0, 3.5, 5.5, 0.2);
    this.addLantern(-4.2, 3.0, 3.5, 6.0, 1.1);
    this.addLantern(0.3, 3.0, 3.5, 6.2, 2.4);
    this.addLantern(4.8, 3.0, 3.5, 5.6, 3.3);
    this.addLantern(8.8, 3.0, 3.5, 5.2, 4.5);

    this.addProp('barrel', -5.4, -0.75, 1.45);
    this.addProp('barrel', 8.1, -0.7, 1.5, { flip: true });
    this.addProp('cat', 2.1, -0.75, 0.72);
    this.addProp('cat', -6.6, 3.55, 0.68, { flip: true });

    // Distant Seventh Belfry towering above town
    const tMat = new THREE.MeshStandardMaterial({ color: '#1b2438', roughness: 0.96 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 18, 4.6), tMat);
    tower.position.set(1.5, 8.2, -20);
    this.worldGroup.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.6, 6.6, 4), tMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(1.5, 20.5, -20);
    this.worldGroup.add(spire);
    const slit = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 2.3),
      new THREE.MeshBasicMaterial({ color: '#c7d6ee', transparent: true, opacity: 0.55 }),
    );
    slit.position.set(1.5, 14.0, -17.65);
    this.worldGroup.add(slit);

    if (!this.state.bossDefeated) {
      this.addRain(30);
    }
  }

  private buildShopInterior(def: ZoneDef): void {
    const wood = new THREE.MeshStandardMaterial({ map: createPlankTexture(1, 1), roughness: 0.88 });
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 0.6, def.depth),
      new THREE.MeshStandardMaterial({ map: createPlankTexture(3, 2), roughness: 0.84 }),
    );
    floor.position.set(0, -0.3, 0.6);
    floor.receiveShadow = true;
    this.worldGroup.add(floor);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 4.4, 0.4),
      new THREE.MeshStandardMaterial({ map: interiorWall(), color: '#d8b48e', roughness: 0.9 }),
    );
    wall.position.set(0, 2.2, -2.1);
    this.worldGroup.add(wall);

    // Display shelf with gleaming brass bells
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 0.7), wood);
    shelf.position.set(1.8, 1.85, -1.65);
    this.worldGroup.add(shelf);
    const brass = new THREE.MeshStandardMaterial({ color: '#d4b468', roughness: 0.3, metalness: 0.82 });
    for (const bx of [0.5, 1.4, 2.3, 3.2]) {
      const bell = new THREE.Mesh(createBellGeometry(0.2, 0.36), brass);
      bell.position.set(bx, 2.12, -1.62);
      this.worldGroup.add(bell);
    }

    this.addProp('barrel', 3.6, -0.9, 1.5);

    // Merchant counter
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.85), wood);
    counter.position.set(-1.2, 0.48, 0.25);
    counter.castShadow = true;
    this.worldGroup.add(counter);

    this.addLantern(-3.4, 2.6, -1.2, 7.5, 0.4, '#ffc973', true);
    this.addLantern(4.15, 2.6, -1.2, 7.0, 2.1, '#ffc973', true);
  }

  private buildInnInterior(def: ZoneDef): void {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 0.6, def.depth),
      new THREE.MeshStandardMaterial({ map: createPlankTexture(3, 2), roughness: 0.86 }),
    );
    floor.position.set(0, -0.3, 0.6);
    floor.receiveShadow = true;
    this.worldGroup.add(floor);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 4.4, 0.4),
      new THREE.MeshStandardMaterial({ map: interiorWall(), color: '#c8a68c', roughness: 0.92 }),
    );
    wall.position.set(0, 2.2, -2.1);
    this.worldGroup.add(wall);

    // The hearth: everything warm in Vellbridge starts here
    this.addProp('hearth', 0, -1.72, 3.3);
    const fire = new THREE.PointLight('#ff9a46', 9, 8, 1.4);
    fire.position.set(0, 0.8, -0.7);
    this.worldGroup.add(fire);
    this.addProp('cat', 1.5, -0.85, 0.72);
    this.addProp('barrel', -3.5, -1.2, 1.5);

    // Tavern tables
    const tblMat = new THREE.MeshStandardMaterial({ map: createPlankTexture(1, 1), color: '#e6c4a0', roughness: 0.82 });
    const mugMat = new THREE.MeshStandardMaterial({ color: '#8a7a5a', roughness: 0.4, metalness: 0.5 });
    for (const tx of [-2.8, 2.8]) {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 1.1), tblMat);
      tbl.position.set(tx, 0.78, 0.85);
      tbl.castShadow = true;
      this.worldGroup.add(tbl);
      for (const [lx, lz] of [[-0.66, -0.4], [0.66, -0.4], [-0.66, 0.4], [0.66, 0.4]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.74, 6), tblMat);
        leg.position.set(tx + lx, 0.37, 0.85 + lz);
        this.worldGroup.add(leg);
      }
      for (const mx of [-0.34, 0.22]) {
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.17, 8), mugMat);
        mug.position.set(tx + mx, 0.93, 0.8 + mx * 0.5);
        this.worldGroup.add(mug);
      }
    }

    this.addLantern(-3.8, 2.5, -1.0, 6.8, 0.0, '#ffb961', true);
    this.addLantern(3.8, 2.5, -1.0, 6.8, 1.9, '#ffb961', true);
  }

  private buildForest(def: ZoneDef): void {
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 1.0, def.depth + 4),
      new THREE.MeshStandardMaterial({ map: createForestFloorTexture(false, 7, 4), roughness: 0.96 }),
    );
    ground.position.set(0, -0.5, 0);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Cobble-dirt trail
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(def.width, 2.8),
      new THREE.MeshStandardMaterial({ map: createForestFloorTexture(true, 7, 1), roughness: 0.94 }),
    );
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0.01, 0.9);
    path.receiveShadow = true;
    this.worldGroup.add(path);

    // Tree line: near boughs frame the trail, paler ranks fall away into the mist
    const near: Array<[string, number, number, number]> = [
      ['pine_a', -9.1, -3.3, 5.6], ['oldtree', -6.0, -3.5, 4.6], ['pine_b', -3.3, -3.4, 5.9], ['pine_a', 3.9, -3.5, 5.4], ['pine_b', 6.7, -3.3, 6.1], ['oldtree', 9.5, -3.5, 4.8],
    ];
    near.forEach(([n, x, z, h], i) => this.addProp(n, x, z, h, { sway: true, flip: i % 2 === 1 }));
    for (let i = 0; i < 13; i++) {
      this.addProp(i % 2 ? 'pine_a' : 'pine_b', -12.5 + i * 2.1 + Math.sin(i * 5) * 0.5, -5.2 - (i % 3) * 1.1, 6.2 + Math.sin(i * 3) * 0.8, { sway: true, flip: i % 3 === 0, tint: '#7f97a6' });
    }
    const ferns: Array<[number, number]> = [[-8.2, -2.0], [-4.7, -2.2], [-1.4, -2.5], [2.6, -2.3], [5.3, -2.1], [8.4, -2.2], [-9.2, 3.6], [-5.5, 3.8], [-0.6, 3.9], [3.1, 3.7], [6.9, 3.8]];
    ferns.forEach(([x, z], i) => this.addProp(i % 2 ? 'fern_a' : 'fern_b', x, z, 1.05 + (i % 3) * 0.16, { flip: i % 2 === 0 }));

    // Glowing fireflies
    const count = 90;
    const fPos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      fPos[i * 3] = (Math.random() - 0.5) * 22;
      fPos[i * 3 + 1] = 0.6 + Math.random() * 4.2;
      fPos[i * 3 + 2] = (Math.random() - 0.5) * 8;
    }
    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    this.fireflies = new THREE.Points(
      this.fireflyGeo,
      new THREE.PointsMaterial({ color: '#d8f29e', size: 0.14, transparent: true, opacity: 0.78 }),
    );
    this.worldGroup.add(this.fireflies);

    this.addLantern(-7.4, 2.8, -1.2, 5.2, 0.5, '#ffd985');
    this.addLantern(1.8, 2.8, -1.5, 4.2, 2.0, '#7ce0c3'); // hints at hidden path!
    this.addLantern(8.2, 2.8, -1.1, 5.2, 3.1, '#ffd985');
  }

  /** Visible patrolling enemies, minus any already defeated. */
  private async spawnPatrols(def: ZoneDef, token: number): Promise<void> {
    if (this.state.bossDefeated) return;
    for (const e of def.enemies) {
      if (this.state.defeatedEnemies.includes(e.id)) continue;
      const sheet = await loadSpriteSheet(e.atlasUrl);
      if (token !== this.loadToken || this.disposed) return;
      const bb = new SpriteBillboard(sheet, 2.5 * (e.scale ?? 1));
      bb.group.position.set(e.x, 0, e.z);
      if (e.tintHex) bb.material.color.set(e.tintHex);
      this.worldGroup.add(bb.group);
      this.patrols.push({
        def: e,
        billboard: bb,
        dir: 1,
        baseX: e.x,
        baseZ: e.z,
        facingVec: e.patrolAxis === 'x' ? new THREE.Vector2(1, 0) : new THREE.Vector2(0, 1),
      });
    }
  }

  private buildHiddenGrove(def: ZoneDef): void {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 0.8, def.depth),
      new THREE.MeshStandardMaterial({ map: createForestFloorTexture(false, 4, 3), roughness: 0.94 }),
    );
    floor.position.set(0, -0.4, 0);
    floor.receiveShadow = true;
    this.worldGroup.add(floor);

    [-5.4, -3.6, -1.6, 0.9, 3.0, 5.2].forEach((x, i) =>
      this.addProp(i % 3 === 1 ? 'oldtree' : i % 2 ? 'pine_a' : 'pine_b', x, -3.0 - (i % 2) * 0.7, 5.4 + (i % 3) * 0.4, { sway: true, flip: i % 2 === 0 }),
    );
    [[-3.6, -1.6], [-1.0, -2.3], [2.7, -1.8], [4.3, 1.7], [-4.4, 1.9]].forEach(([x, z], i) => this.addProp(i % 2 ? 'fern_a' : 'fern_b', x, z, 1.1));

    const mouldMat = new THREE.MeshStandardMaterial({ color: '#3b4a4b', roughness: 0.8 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.28, 10, 28), mouldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.14, -0.4);
    this.worldGroup.add(ring);

    const count = 70;
    const fPos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      fPos[i * 3] = (Math.random() - 0.5) * 10;
      fPos[i * 3 + 1] = 0.5 + Math.random() * 3.8;
      fPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    this.fireflies = new THREE.Points(
      this.fireflyGeo,
      new THREE.PointsMaterial({ color: '#7ce0c3', size: 0.15, transparent: true, opacity: 0.82 }),
    );
    this.worldGroup.add(this.fireflies);
    this.addLantern(0, 2.7, -1.6, 5.5, 0, '#7ce0c3');
  }

  private buildDungeon(def: ZoneDef): void {
    const cobble = createCobblestoneTexture(5, 4);
    const wallTex = createCanalWallTexture(6, 2);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 0.8, def.depth),
      new THREE.MeshStandardMaterial({ map: cobble.map, roughness: 0.78 }),
    );
    floor.position.set(0, -0.4, 0.4);
    floor.receiveShadow = true;
    this.worldGroup.add(floor);

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, 6.2, 0.5),
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }),
    );
    backWall.position.set(0, 3.0, -3.1);
    this.worldGroup.add(backWall);

    // Summit glowing arch (unlocks when 3-bell puzzle solved!)
    this.summitGlow = new THREE.MeshBasicMaterial({
      color: this.state.puzzleSolved ? '#f4c86a' : '#4a556e',
      transparent: true,
      opacity: this.state.puzzleSolved ? 0.85 : 0.14,
    });
    // Pointed doorway: light inside, carved stone frame around it
    const doorway = (w: number, h: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(-w, 0);
      shape.lineTo(-w, h * 0.58);
      shape.quadraticCurveTo(-w, h * 0.84, 0, h);
      shape.quadraticCurveTo(w, h * 0.84, w, h * 0.58);
      shape.lineTo(w, 0);
      shape.closePath();
      return shape;
    };
    const frame = doorway(1.4, 3.9);
    frame.holes.push(doorway(1.02, 3.35));
    const frameMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(frame, { depth: 0.34, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }),
      new THREE.MeshStandardMaterial({ color: '#8b93ad', roughness: 0.85 }),
    );
    frameMesh.position.set(0, 0, -2.86);
    frameMesh.castShadow = true;
    const dark = new THREE.Mesh(new THREE.ShapeGeometry(doorway(1.04, 3.38)), new THREE.MeshBasicMaterial({ color: '#0b0e18' }));
    dark.position.set(0, 0, -2.84);
    this.worldGroup.add(frameMesh, dark);
    this.summitGlow.map = createSoftEdgeTexture();
    this.summitGlow.blending = THREE.AdditiveBlending;
    this.summitGlow.depthWrite = false;
    const light = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 6.4), this.summitGlow);
    light.position.set(0, 1.5, -2.4);
    this.worldGroup.add(light);
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(1.9 - i * 0.12, 0.16, 0.24),
        new THREE.MeshStandardMaterial({ color: '#6d748f', roughness: 0.9 }),
      );
      step.position.set(0, 0.08 + i * 0.16, -2.3 - i * 0.16);
      this.worldGroup.add(step);
    }

    // 3 interactive hanging Resonance Bells
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2b2220', roughness: 0.75 });
    for (const b of def.bellSwitches ?? []) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.9, 6), frameMat);
      stand.position.set(b.x, 1.45, b.z - 0.35);
      this.worldGroup.add(stand);

      const pivot = new THREE.Group();
      pivot.position.set(b.x, 2.75, b.z);
      const bellMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.28, metalness: 0.84 });
      const bellMesh = new THREE.Mesh(createBellGeometry(0.44, 0.82), bellMat);
      bellMesh.position.y = -0.58;
      bellMesh.castShadow = true;
      pivot.add(bellMesh);

      const glowMat = new THREE.MeshBasicMaterial({
        color: b.color,
        transparent: true,
        opacity: this.state.puzzleSolved || this.state.bellSequence.includes(b.id) ? 0.85 : 0.22,
        side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 24), glowMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(b.x, 0.04, b.z);
      this.worldGroup.add(halo);
      this.worldGroup.add(pivot);
      this.bellRigs.push({ def: b, pivot, swingAmp: 0, glowMat });
    }

    this.addLantern(-5.0, 2.9, 1.2, 5.2, 0.4, '#c7d6ee');
    this.addLantern(5.0, 2.9, 1.2, 5.2, 2.0, '#c7d6ee');
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    if (this.modalOpen) return;
    this.keys.add(k);
    if (!e.repeat && (k === 'e' || k === ' ' || k === 'enter')) {
      // Stop here, or the dialogue this opens would treat the same key press as "next line"
      e.stopImmediatePropagation();
      this.triggerInteract();
    }
  }

  private findNearestInteractable(): Interactable | null {
    const px = this.rowan.group.position.x;
    const pz = this.rowan.group.position.z;
    let best: Interactable | null = null;
    let bestDist = Infinity;

    const consider = (item: Interactable, radius: number) => {
      const dist = Math.hypot(item.x - px, item.z - pz);
      if (dist < radius && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    };

    for (const n of this.currentZone.npcs) {
      if (n.joinsParty && this.state.metTamsin) continue;
      consider({ kind: 'npc', def: n, x: n.x, z: n.z, label: `Talk: ${n.name}` }, n.isShop || n.isQuestGiver ? 2.6 : 1.85); // shopkeepers hear you across the counter
    }
    for (const p of this.currentZone.portals) {
      consider({ kind: 'portal', def: p, x: p.x, z: p.z, label: p.label }, p.radius);
    }
    for (const ch of this.currentZone.chests) {
      if (!this.state.openedChests.includes(ch.id)) {
        consider({ kind: 'chest', def: ch, x: ch.x, z: ch.z, label: `Open: ${ch.label}` }, 1.55);
      }
    }
    for (const b of this.currentZone.bellSwitches ?? []) {
      if (this.state.puzzleSolved) break;
      consider({ kind: 'bell', def: b, x: b.x, z: b.z, label: `Ring: ${b.label}` }, 1.75);
    }
    return best;
  }

  private updateFollower(dt: number, running: boolean): void {
    if (!this.tamsin.group.visible) return;
    const lead = this.rowan.group.position;
    const me = this.tamsin.group.position;
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - lead.x, last.y - lead.z) > 0.15) {
      this.trail.push(new THREE.Vector2(lead.x, lead.z));
      if (this.trail.length > 40) this.trail.shift();
    }
    const gap = Math.hypot(lead.x - me.x, lead.z - me.z);
    let moving = false;
    if (gap > 1.05 && this.trail.length > 0) {
      const target = this.trail[0];
      const dx = target.x - me.x;
      const dz = target.y - me.z;
      const d = Math.hypot(dx, dz);
      const step = (running ? 4.8 : 2.9) * (gap > 1.6 ? 1.25 : 1) * dt;
      if (d <= Math.max(step, 0.12)) this.trail.shift();
      if (d > 0.001) {
        me.x += (dx / d) * Math.min(step, d);
        me.z += (dz / d) * Math.min(step, d);
        this.tamsinFacing = Math.abs(dx) >= Math.abs(dz) ? (dx < 0 ? 'left' : 'right') : dz < 0 ? 'up' : 'down';
      }
      moving = true;
    }
    this.tamsin.play(`${moving ? (running ? 'run' : 'walk') : 'idle'}_${this.tamsinFacing}`);
    this.tamsin.update(dt * 1000);
  }

  private tick(ts: number): void {
    if (this.disposed) return;
    const realDt = (ts - this.lastTs) / 1000;
    const dt = Math.min(0.05, realDt);
    const t = ts * 0.001;
    this.lastTs = ts;
    this.state.playSeconds += dt;
    this.zoneTime += dt;

    // FPS readout
    this.fpsFrames++;
    this.fpsAccum += realDt;
    if (this.fpsAccum >= 0.4) {
      this.cb.onFps(Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // Player movement
    let vx = 0;
    let vz = 0;
    let gpRun = false;
    if (!this.modalOpen) {
      const gp = pollGamepad();
      if (this.keys.has('a') || this.keys.has('arrowleft')) vx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) vx += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) vz -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) vz += 1;
      vx += this.touchVec.x;
      vz += this.touchVec.y;
      if (gp.x !== 0 || gp.y !== 0) {
        vx += gp.x;
        vz += gp.y;
        gpRun = Math.hypot(gp.x, gp.y) > 0.9;
      }
      if (gp.confirmPressed) {
        this.triggerInteract();
      }
    }

    const moving = vx !== 0 || vz !== 0;
    const running = moving && (this.keys.has('shift') || this.touchVec.length() > 0.85 || gpRun);
    if (this.interacting && (this.rowan.isFinished() || moving)) this.interacting = false;

    if (moving) {
      const len = Math.hypot(vx, vz);
      vx /= len;
      vz /= len;
      const spd = running ? 4.8 : 2.9;
      this.rowan.group.position.x = THREE.MathUtils.clamp(
        this.rowan.group.position.x + vx * spd * dt,
        this.currentZone.minX,
        this.currentZone.maxX,
      );
      this.rowan.group.position.z = THREE.MathUtils.clamp(
        this.rowan.group.position.z + vz * spd * dt,
        this.currentZone.minZ,
        this.currentZone.maxZ,
      );
      this.state.playerX = this.rowan.group.position.x;
      this.state.playerZ = this.rowan.group.position.z;

      this.facing = Math.abs(vx) >= Math.abs(vz) ? (vx < 0 ? 'left' : 'right') : vz < 0 ? 'up' : 'down';
      this.rowan.play(`${running ? 'run' : 'walk'}_${this.facing}`);
    } else if (!this.interacting) {
      this.rowan.play(`idle_${this.facing}`);
    }
    this.rowan.update(dt * 1000);
    this.updateFollower(dt, running);

    // Townsfolk look up and talk with their hands when you stop beside them
    for (const f of this.folk) {
      const near = Math.hypot(f.def.x - this.state.playerX, f.def.z - this.state.playerZ) < 1.85;
      if (f.billboard.has('talk')) f.billboard.play(near ? 'talk' : 'idle');
      f.billboard.update(dt * 1000);
    }
    for (const p of this.animatedProps) p.update(dt * 1000);

    // Swaying lanterns
    for (const l of this.lanterns) {
      l.pivot.rotation.z = Math.sin(t * 1.35 + l.phase) * 0.08;
      l.light.intensity = l.base * (1 + Math.sin(t * 6.8 + l.phase * 2) * 0.05);
    }

    this.winMats.forEach((wm, i) => {
      wm.emissiveIntensity = 0.88 + Math.sin(t * 2.6 + i * 1.4) * 0.08;
    });

    // Bell swings
    for (const b of this.bellRigs) {
      if (b.swingAmp > 0.005) {
        b.pivot.rotation.z = Math.sin(t * 12) * b.swingAmp;
        b.swingAmp *= Math.pow(0.25, dt);
      } else {
        b.pivot.rotation.z = Math.sin(t * 1.2) * 0.025;
      }
    }

    // Trees swaying gently in night breeze
    this.swayTrees.forEach((tg, i) => {
      tg.rotation.z = Math.sin(t * 0.9 + i * 0.8) * 0.03;
    });

    // Rain / Fireflies / Ripples / Smoke
    if (this.rainLines && this.rainGeo && this.rainLines.visible) {
      const pos = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count / 2; i++) {
        const idx = i * 6;
        let x = pos.array[idx] - 2.3 * dt;
        let y = pos.array[idx + 1] - 13.5 * dt;
        if (y < -1.1) {
          y = 12.5 + Math.random() * 2;
          x = (Math.random() - 0.5) * 30;
        }
        pos.array[idx] = x;
        pos.array[idx + 1] = y;
        pos.array[idx + 3] = x - 0.14;
        pos.array[idx + 4] = y - 0.72;
      }
      pos.needsUpdate = true;
    }

    if (this.fireflies && this.fireflyGeo && this.fireflies.visible) {
      const pos = this.fireflyGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.array[i * 3 + 1] += Math.sin(t * 1.4 + i) * 0.004;
      }
      pos.needsUpdate = true;
    }

    for (const r of this.ripples) {
      r.age += dt;
      if (r.age >= r.maxAge) r.age = 0;
      const p = r.age / r.maxAge;
      r.mesh.scale.set(0.4 + p * 3.8, 1, 0.4 + p * 3.8);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.4;
    }

    for (const sp of this.smokePuffs) {
      sp.age += dt;
      if (sp.age >= sp.maxAge) sp.age = 0;
      const p = sp.age / sp.maxAge;
      sp.mesh.position.set(-0.2 + p * sp.driftX * 3.0, 7.2 + p * 4.4, -3.1 - p * 0.5);
      const sc = 0.5 + p * 2.0;
      sp.mesh.scale.set(sc, sc * 0.85, sc);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.24;
    }

    // Forest patrols + back-attack check!
    if (!this.modalOpen) {
      for (const p of this.patrols) {
        p.billboard.update(dt * 1000);
        const offset = Math.sin(t * p.def.speed) * p.def.patrolRange;
        const prevX = p.billboard.group.position.x;
        const prevZ = p.billboard.group.position.z;
        if (p.def.patrolAxis === 'x') p.billboard.group.position.x = p.baseX + offset;
        else p.billboard.group.position.z = p.baseZ + offset;
        const dx = p.billboard.group.position.x - prevX;
        const dz = p.billboard.group.position.z - prevZ;
        if (Math.hypot(dx, dz) > 0.0005) p.facingVec.set(dx, dz).normalize();
        // Enemy art faces left by default; mirror it when walking right
        if (Math.abs(p.facingVec.x) > 0.5) p.billboard.mesh.scale.x = p.facingVec.x > 0 ? -1 : 1;

        const dist = Math.hypot(
          p.billboard.group.position.x - this.rowan.group.position.x,
          p.billboard.group.position.z - this.rowan.group.position.z,
        );
        // Short grace period so a patrol can't ambush you on the doorstep
        if (dist < 1.1 && this.zoneTime > 1.2) {
          // Dot product: if player approaches from BEHIND enemy's facing vector -> FIRST TURN!
          const toPlayer = new THREE.Vector2(
            this.rowan.group.position.x - p.billboard.group.position.x,
            this.rowan.group.position.z - p.billboard.group.position.z,
          ).normalize();
          const firstStrike = toPlayer.dot(p.facingVec) < -0.2;
          this.modalOpen = true;
          this.cb.onEncounter(p.def, firstStrike);
          return;
        }
      }
    }

    // Check interactable proximity prompt
    if (!this.modalOpen) {
      this.activeInteractable = this.findNearestInteractable();
      const prompt = this.activeInteractable?.label ?? null;
      if (prompt !== this.lastPrompt) {
        this.lastPrompt = prompt;
        this.cb.onPrompt(prompt);
      }
    }

    // Camera follow
    const isInterior = this.currentZone.weather === 'interior';
    const targetX = this.rowan.group.position.x * (isInterior ? 0.25 : 0.42);
    const targetZ = (isInterior ? 9.2 : 14.0) + this.rowan.group.position.z * 0.14;
    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * 4.5);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * 4.5);
    this.camera.lookAt(this.rowan.group.position.x * 0.3, isInterior ? 1.55 : 2.1, -0.7);

    this.post.render();

    this.rafId = requestAnimationFrame((nextTs) => this.tick(nextTs));
  }

  private resize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.post.setSize(window.innerWidth, window.innerHeight);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('resize', this.onResizeBound);
    disposeTree(this.scene);
    this.post.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
