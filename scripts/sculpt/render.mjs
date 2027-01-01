/**
 * Renders a sculpted creature to raw frames with the pre-installed headless Chromium (no downloads, no services).
 * Usage: node scripts/sculpt/render.mjs <creature> <poses.json> <outDir> <size> [supersample]
 * pack.py turns the raw value/normal frames into finished pixel art.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [creature, posesPath, outDir, sizeArg, ssArg = '3'] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, 'common.glsl'), 'utf8') + '\n' + readFileSync(join(here, `${creature}.glsl`), 'utf8');
const spec = JSON.parse(readFileSync(posesPath, 'utf8'));
const res = Number(sizeArg) * Number(ssArg);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
const err = await page.evaluate(({ src, res }) => {
  const c = document.getElementById('c');
  c.width = c.height = res;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
  const sh = (type, text) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : Promise.reject(new Error(gl.getShaderInfoLog(s)));
  };
  return Promise.all([
    sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}'),
    sh(gl.FRAGMENT_SHADER, src),
  ]).then(([v, f]) => {
    const p = gl.createProgram();
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return gl.getProgramInfoLog(p);
    gl.useProgram(p);
    gl.disable(gl.BLEND);
    window.draw = (view, pitch, pose, pass) => {
      const u = (n) => gl.getUniformLocation(p, n);
      gl.viewport(0, 0, res, res);
      gl.uniform2f(u('uRes'), res, res);
      gl.uniform4f(u('uView'), ...view);
      gl.uniform1f(u('uPitch'), pitch);
      gl.uniform1fv(u('P'), new Float32Array(pose));
      gl.uniform1i(u('uPass'), pass);
      // Tiles keep each software-GL draw short
      gl.enable(gl.SCISSOR_TEST);
      const n = 4;
      for (let i = 0; i < n; i++) {
        gl.scissor(0, Math.floor((i * res) / n), res, Math.ceil(res / n));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.finish();
      }
      const px = new Uint8Array(res * res * 4);
      gl.readPixels(0, 0, res, res, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let s = '';
      for (let i = 0; i < px.length; i += 32768) s += String.fromCharCode(...px.subarray(i, i + 32768));
      return btoa(s);
    };
    return null;
  }, (e) => String(e));
}, { src, res });
if (err) {
  console.error(err);
  await browser.close();
  process.exit(1);
}
for (const [anim, { frames, yaw }] of Object.entries(spec.animations)) {
  for (let i = 0; i < frames.length; i++) {
    const pose = new Array(48).fill(0);
    frames[i].forEach((v, k) => (pose[k] = v));
    for (const pass of [0, 1]) {
      const raw = await page.evaluate(([v, pi, po, pa]) => window.draw(v, pi, po, pa), [yaw === undefined ? spec.view : [...spec.view.slice(0, 3), yaw], spec.pitch, pose, pass]);
      writeFileSync(join(outDir, `${anim}_${i}_${pass}.raw`), Buffer.from(raw, 'base64'));
    }
  }
}
await browser.close();
