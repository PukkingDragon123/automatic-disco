// Night on the planet: the bioluminescence that lives beside the plants rather than on them (the plants' own glowing
// tissue is in floraGL: LUM, VEIN, DEW, GLOW kinds). Three parts, all dark by day and fading in with the night:
//   - glow pools: the light the glowing plants throw on the ground under them, in each species' glow colour, drawn by
//     the terrain shader as stepped pixel-art falloff with a speckle of glowing moss in it (uGlowPool);
//   - spore motes: pixel specks drifting up and wandering over the glowing growth, blooming in the post pass;
//   - footfall: growth that something walks through lights up in the biome's glow colour (the flora field, read by
//     the flora and terrain shaders), so a beast crossing a meadow at night leaves a fading trail of light.
// The glow hues are per biome and kept to two related ones (teal, cyan, violet, amber: plantArt.schemeFor).
//
//   nightLink(region)          the shared uniforms (terrain and flora both bind the same objects)
//   GLOW_K[arch]               how much glowing tissue a family carries (0 none .. 1 a lantern)
//   new FloraNight(...)        builds the pool texture and the motes; update(t, day) each frame
import * as THREE from 'three';
import { GN_DECL } from '../gfx/gbuf';
import { SHADER_NOISE } from './glsl';

export interface NightLink {
  /** rgb: glow colour x intensity, a: intensity (1 texel per metre) */
  uGlowPool: THREE.IUniform<THREE.Texture>;
  /** 0 by day .. 1 deep night */
  uNightK: THREE.IUniform<number>;
  /** the biome's glow colour (linear): footfall and touched growth */
  uNightGlow: THREE.IUniform<THREE.Color>;
  /** the flora's push / trample field (floraField) */
  uFieldN: THREE.IUniform<THREE.Texture>;
}
const tex1 = (r: number, g: number, b: number, a: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
const BLACK = tex1(0, 0, 0, 0), NEUTRAL = tex1(128, 128, 0, 255);
const links = new WeakMap<object, NightLink>();
export function nightLink(region: object): NightLink {
  let l = links.get(region);
  if (!l) links.set(region, (l = { uGlowPool: { value: BLACK }, uNightK: { value: 0 }, uNightGlow: { value: new THREE.Color(0x3fd0b0) }, uFieldN: { value: NEUTRAL } }));
  return l;
}

/** glowing tissue per family: how much light a plant of it throws on the ground and how many motes rise from it */
export const GLOW_K: Record<string, number> = {
  lure: 1, bulb: 0.85, crystalbloom: 0.8, sail: 0.8, weeper: 0.7, pitcher: 0.65, coral: 0.6, fungus: 0.55, eyeflower: 0.55,
  snaptrap: 0.5, lily: 0.5, fiddle: 0.45, crust: 0.4, sundew: 0.35, bloom: 0.35, fern: 0.22,
};

export interface NightPlant { x: number; y: number; z: number; k: number; r: number; h: number; col: number }

/** the light each glow ramp throws (pools, motes, touched growth): its hue at full saturation, not the pale tissue
 *  tone, so the night reads in clear teal, violet, blue, green-gold or amber rather than white */
export const GLOW_HUE: Record<string, number> = { glowTeal: 0x2fd8b8, amethyst: 0x9a68ff, sapphire: 0x4a9cff, malachite: 0x7ad860, glowAmber: 0xffa83a };
export const glowHue = (ramp?: string) => GLOW_HUE[ramp ?? ''] ?? GLOW_HUE.glowTeal;

// ------------------------------------------------------------------------------------------------ motes
const MOTE_VERT = /* glsl */`
attribute vec4 aB; attribute vec4 aC;
uniform float uTime, uNightK, uN; uniform sampler2D uVis;
varying vec3 vCol; varying float vA;
${SHADER_NOISE}
void main() {
  // aB = (x, y, z, phase), aC = (r, g, b, speed): a speck rising from the plant, wandering, fading in and out
  float t = uTime * aC.a + aB.w * 17.0, life = fract(t), cyc = floor(t);
  vec3 p = aB.xyz;
  float seed = aB.w * 61.3 + cyc * 1.37;
  p.x += sin(seed * 3.1 + life * 4.0) * (0.25 + life * 0.6) + (h2(vec2(seed, 1.0)) - 0.5) * 1.2;
  p.z += cos(seed * 2.3 + life * 3.3) * (0.25 + life * 0.6) + (h2(vec2(seed, 7.0)) - 0.5) * 1.2;
  p.y += life * (1.1 + h2(vec2(seed, 3.0)) * 1.4);
  vCol = aC.rgb; vA = uNightK * sin(3.14159 * life);
  vec2 v = texture2D(uVis, p.xz / uN).rg;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = (vA < 0.02 || v.g < 0.5) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
  // whole-pixel squares: 2 px at play range, 3 close by
  gl_PointSize = floor(clamp(95.0 / -mv.z, 1.0, 3.0) + 0.5);
}`;
const MOTE_FRAG = /* glsl */`
${GN_DECL}
varying vec3 vCol; varying float vA;
${SHADER_NOISE}
void main() {
  if (bayer4(gl_FragCoord.xy) > vA) discard;
  gl_FragColor = vec4(vCol * 2.2, 1.0);
  gNormal = vec4(0.5, 1.0, 0.5, 32.0);
}`;

export class FloraNight {
  readonly link: NightLink;
  readonly motes: THREE.Points | null = null;
  private U: { uTime: THREE.IUniform<number>; uNightK: THREE.IUniform<number>; uN: THREE.IUniform<number>; uVis: THREE.IUniform<THREE.Texture> };
  private pool: THREE.DataTexture;

  constructor(region: object, N: number, vis: THREE.Texture, field: THREE.Texture, glow: number, plants: NightPlant[]) {
    const L = (this.link = nightLink(region));
    L.uFieldN.value = field;
    L.uNightGlow.value.setHex(glow).convertSRGBToLinear();
    this.pool = this.makePool(N, plants);
    L.uGlowPool.value = this.pool;
    this.U = { uTime: { value: 0 }, uNightK: L.uNightK, uN: { value: N }, uVis: { value: vis } };
    // motes: about one per unit of glow, up to 2400 (a few dozen in view at play range), drawn from the glowing plants
    const tot = plants.reduce((s, p) => s + p.k, 0), M = Math.min(2400, Math.round(tot));
    if (M > 0) {
      const B = new Float32Array(M * 4), C = new Float32Array(M * 4), col = new THREE.Color();
      let acc = 0, j = 0;
      const step = tot / M;
      let next = step * 0.5;
      for (const p of plants) {
        acc += p.k;
        while (acc >= next && j < M) {
          const h = ((j * 2654435761) >>> 0) / 4294967296;
          B[j * 4] = p.x + (h - 0.5) * p.r; B[j * 4 + 1] = p.y + p.h * (0.2 + h * 0.6); B[j * 4 + 2] = p.z + (((j * 40503) % 97) / 97 - 0.5) * p.r; B[j * 4 + 3] = h;
          col.setHex(p.col).convertSRGBToLinear();
          C[j * 4] = col.r; C[j * 4 + 1] = col.g; C[j * 4 + 2] = col.b; C[j * 4 + 3] = 0.05 + (((j * 7919) % 101) / 101) * 0.07;
          j++; next += step;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(j * 3), 3));
      g.setAttribute('aB', new THREE.BufferAttribute(B.subarray(0, j * 4), 4));
      g.setAttribute('aC', new THREE.BufferAttribute(C.subarray(0, j * 4), 4));
      const m = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG });
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false; pts.name = 'flora-motes'; pts.visible = false;
      (this as { motes: THREE.Points | null }).motes = pts;
    }
  }

  /** the light the glowing plants throw on the ground: each a soft disc of its colour, summed (1 texel per metre) */
  private makePool(N: number, plants: NightPlant[]): THREE.DataTexture {
    const R = new Float32Array(N * N), G = new Float32Array(N * N), B = new Float32Array(N * N), I = new Float32Array(N * N);
    for (const p of plants) {
      const rad = 0.7 + p.r * 0.55 + p.k * 0.6, x0 = Math.max(0, Math.floor(p.x - rad)), x1 = Math.min(N - 1, Math.ceil(p.x + rad));
      const z0 = Math.max(0, Math.floor(p.z - rad)), z1 = Math.min(N - 1, Math.ceil(p.z + rad));
      const cr = ((p.col >> 16) & 255) / 255, cg = ((p.col >> 8) & 255) / 255, cb = (p.col & 255) / 255;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z) / rad;
        if (d >= 1) continue;
        const w = (1 - d) * (1 - d) * p.k, i = z * N + x;
        R[i] += cr * w; G[i] += cg * w; B[i] += cb * w; I[i] += w;
      }
    }
    const d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      const w = I[i];
      if (w <= 0) continue;
      // a soft cap: one lantern plant lights its spot, a crowd of them does not turn the floor into a lamp
      const a = 1 - Math.exp(-w * 0.9), k = a / w;
      d[i * 4] = Math.round(Math.min(1, R[i] * k) * 255); d[i * 4 + 1] = Math.round(Math.min(1, G[i] * k) * 255); d[i * 4 + 2] = Math.round(Math.min(1, B[i] * k) * 255);
      d[i * 4 + 3] = Math.round(a * 255);
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
    return t;
  }

  /** each frame: the clock and how deep the night is (daylight 0..1) */
  update(t: number, day: number) {
    const k = Math.min(1, Math.max(0, (1 - day) * 1.5 - 0.25));
    this.link.uNightK.value = k;
    this.U.uTime.value = t;
    if (this.motes) this.motes.visible = k > 0.02;
  }
  dispose() {
    if (this.link.uGlowPool.value === this.pool) this.link.uGlowPool.value = BLACK;
    this.pool.dispose();
    this.motes?.geometry.dispose(); (this.motes?.material as THREE.Material | undefined)?.dispose();
  }
}
