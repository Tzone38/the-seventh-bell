import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GraphicsPreset } from '../game/types';

/**
 * Tilt-shift depth of field. Blurs only the extreme top and bottom of the frame
 * (far skyline, near foreground), so characters in the middle band stay crisp.
 */
const TiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 resolution; varying vec2 vUv;
    void main() {
      float far = smoothstep(0.74, 1.0, vUv.y);
      float near = smoothstep(0.14, 0.0, vUv.y);
      float r = max(far, near) * resolution.y / 240.0;
      vec4 base = texture2D(tDiffuse, vUv);
      if (r < 0.15) { gl_FragColor = base; return; }
      vec2 px = r / resolution;
      vec4 c = base * 2.0;
      c += texture2D(tDiffuse, vUv + px * vec2( 1.0, 0.0)) + texture2D(tDiffuse, vUv + px * vec2(-1.0, 0.0));
      c += texture2D(tDiffuse, vUv + px * vec2( 0.0, 1.0)) + texture2D(tDiffuse, vUv + px * vec2( 0.0,-1.0));
      c += texture2D(tDiffuse, vUv + px * vec2( 0.7, 0.7)) + texture2D(tDiffuse, vUv + px * vec2(-0.7, 0.7));
      c += texture2D(tDiffuse, vUv + px * vec2( 0.7,-0.7)) + texture2D(tDiffuse, vUv + px * vec2(-0.7,-0.7));
      gl_FragColor = c / 10.0;
    }`,
};

/**
 * Shared render pipeline for the world and battle scenes, so presets look and behave the same in both.
 * - low: direct render, no shadows, 1x pixels
 * - medium: bloom + shadows, up to 1.5x pixels
 * - high: bloom + shadows + 4x MSAA + optional tilt-shift, up to 2x pixels
 */
export class PostPipeline {
  private composer: EffectComposer | null = null;
  private preset: GraphicsPreset = 'high';
  private width = 1;
  private height = 1;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
    private readonly tiltShift: boolean,
  ) {}

  public setPreset(preset: GraphicsPreset): void {
    this.preset = preset;
    this.renderer.shadowMap.enabled = preset !== 'low';
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) mat.needsUpdate = true;
    });
    this.rebuild();
  }

  public setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.rebuild();
  }

  public render(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private rebuild(): void {
    this.disposeComposer();
    const maxRatio = this.preset === 'low' ? 1 : this.preset === 'medium' ? 1.5 : 2;
    const ratio = Math.min(window.devicePixelRatio, maxRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height);
    if (this.preset === 'low') return;

    const w = Math.max(1, Math.round(this.width * ratio));
    const h = Math.max(1, Math.round(this.height * ratio));
    const target = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.preset === 'high' ? 4 : 0,
    });
    const composer = new EffectComposer(this.renderer, target);
    composer.setPixelRatio(ratio);
    composer.setSize(this.width, this.height);
    composer.addPass(new RenderPass(this.scene, this.camera));
    // Bloom runs at half resolution: it is a blur, and this is the most expensive pass
    const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), this.preset === 'high' ? 0.34 : 0.26, 0.55, 0.82);
    composer.addPass(bloom);
    bloom.setSize(w / 2, h / 2);
    if (this.preset === 'high' && this.tiltShift) {
      const tilt = new ShaderPass(TiltShiftShader);
      tilt.uniforms.resolution.value.set(w, h);
      composer.addPass(tilt);
    }
    // Tone mapping + sRGB conversion. Without this the composer shows raw linear colour (near-black scenes).
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  private disposeComposer(): void {
    if (!this.composer) return;
    for (const p of this.composer.passes) p.dispose();
    this.composer.dispose();
    this.composer = null;
  }

  public dispose(): void {
    this.disposeComposer();
  }
}

/** Free every geometry, material and texture under a node. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      std.map?.dispose();
      std.roughnessMap?.dispose();
      std.emissiveMap?.dispose();
      m.dispose();
    }
  });
}
