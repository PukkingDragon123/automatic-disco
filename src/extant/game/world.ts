// HOLLOW RIVER (DESIGN.md 13): the M1 valley, 600 × 600 m. The river runs north (z = 0) to south between grassy
// floodplains, with fords, deep pools and an oxbow lake in the south-east; mud wallows dot the plain, rock outcrops
// stand on the slopes (the biggest is the Kharvos's ground), ferns and cycads crowd the forest edge on the hills.
// Heights live in a 1 m grid (the physics heightfield), the mesh is drawn at 2 m. Water falls in the dry season.
// The world data (river line, pools, fords, lake, wallows, outcrops, zones) are plain tables: the environment team's
// Blender assets replace the meshes, not the layout.
import * as THREE from 'three';
import { Rand, clamp, smooth } from '../../core/rand';
import { Noise } from '../../core/noise';
import { inkless } from './look';
import { envAssets } from '../env/assets';
import { GroundField, groundMaterial } from '../env/ground';
import { waterMesh as valleyWater } from '../env/water';

export const SIZE = 600;
const N = SIZE, V = N + 1;
export interface Outcrop { x: number; z: number; r: number; h: number }
export interface Wallow { x: number; z: number; r: number }

export class HollowRiver {
  readonly H = new Float32Array(V * V);
  readonly seed: number;
  /** river centre line by z, channel half-width, bed depth (pools deep, fords shallow) */
  private phi: number[];
  readonly pools: number[] = []; readonly fords: number[] = [];
  readonly lake: { x: number; z: number; rx: number; rz: number; level: number };
  readonly wallows: Wallow[] = [];
  readonly outcrops: Outcrop[] = [];
  readonly noise: Noise;
  /** the mesh group (terrain, water, rocks) */
  readonly group = new THREE.Group();
  waterObj: THREE.Mesh | null = null;
  terrainMat: THREE.MeshStandardMaterial | null = null;
  readonly U = { uDry: { value: 0 }, uDrop: { value: 0 }, uTime: { value: 0 }, uSky: { value: new THREE.Color(0x9ab4c8) },
    // the light the valley's materials see (env/valley.ts sets them each frame)
    uDay: { value: 1 }, uSunC: { value: new THREE.Color(1, 0.95, 0.85) }, uSkyZ: { value: new THREE.Color(0.35, 0.5, 0.75) }, uSkyH: { value: new THREE.Color(0.6, 0.68, 0.75) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() }, uWind: { value: new THREE.Vector2(0.35, 0.12) } };
  /** the ground's layers and water levels on the 2 m grid (the environment's terrain; null without its assets) */
  field: GroundField | null = null;
  /** each wallow's wet-season surface: under the lowest point of its rim, so its water stays in the bowl */
  private wl: number[] = [];

  constructor(seed: number) {
    this.seed = seed;
    const r = new Rand(seed);
    this.noise = new Noise(seed);
    this.phi = [r.range(0, 6.28), r.range(0, 6.28), r.range(0, 6.28)];
    this.pools.push(95 + r.range(-15, 15), 235 + r.range(-15, 15), 385 + r.range(-15, 15), 540);
    this.fords.push(165 + r.range(-10, 10), 310 + r.range(-10, 10), 455 + r.range(-10, 10));
    const lz = 455 + r.range(-20, 20), side = this.riverX(lz) < 300 ? 1 : -1;
    this.lake = { x: this.riverX(lz) + side * 105, z: lz, rx: 70, rz: 52, level: this.base(lz) - 0.35 };
    for (let i = 0; i < 6; i++) {
      const z = 60 + i * 90 + r.range(-20, 20), s = r.sign();
      this.wallows.push({ x: this.riverX(z) + s * r.range(28, 55), z, r: r.range(6, 9) });
    }
    // outcrops on the slopes; the first and biggest is the apex's ground
    const oc: [number, number, number, number][] = [[150, -150, 30, 15], [80, 150, 18, 9], [300, 165, 20, 10], [420, -140, 22, 11], [520, 170, 16, 8], [230, -200, 14, 7]];
    for (const [z, dx, rr, h] of oc) this.outcrops.push({ x: clamp(this.riverX(z) + dx + r.range(-15, 15), 40, 560), z: z + r.range(-12, 12), r: rr, h: h * r.range(0.85, 1.2) });
    this.build();
    for (const w of this.wallows) {
      let rim = Infinity;
      for (let a = 0; a < 32; a++) { const t = (a / 32) * Math.PI * 2; rim = Math.min(rim, this.height(w.x + Math.sin(t) * w.r, w.z + Math.cos(t) * w.r)); }
      this.wl.push(Math.min(this.height(w.x, w.z) + 0.45, rim - 0.1));
    }
  }
  riverX(z: number) { const t = z / SIZE * Math.PI * 2; return 300 + 72 * Math.sin(t * 0.9 + this.phi[0]) + 22 * Math.sin(t * 2.3 + this.phi[1]); }
  /** valley floor height (the river's banks), falling to the south */
  base(z: number) { return 6.5 - z * 0.009; }
  halfW(z: number) { let w = 8 + 2.5 * Math.sin(z * 0.021 + this.phi[2]); for (const p of this.pools) w += 7 * Math.exp(-((z - p) ** 2) / 500); for (const f of this.fords) w += 3 * Math.exp(-((z - f) ** 2) / 300); return w; }
  bedDepth(z: number) { let d = 1.35; for (const p of this.pools) d += 1.9 * Math.exp(-((z - p) ** 2) / 450); for (const f of this.fords) d -= 0.95 * Math.exp(-((z - f) ** 2) / 260); return Math.max(0.4, d); }
  /** the river's wet-season surface */
  riverLevel(z: number) { return this.base(z) - 0.25; }

  private raw(x: number, z: number): number {
    const nz = this.noise, rx = this.riverX(z), d = Math.abs(x - rx), b = this.base(z);
    const fbm = (s: number, o: number) => nz.n2(x * s, z * s) + 0.5 * nz.n2(x * s * 2.1 + o, z * s * 2.1 - o) + 0.25 * nz.n2(x * s * 4.3 - o, z * s * 4.3 + o);
    // the valley walls
    let h = b + Math.pow(smooth(62, 270, d), 1.35) * 32 + fbm(0.008, 17) * 3.2 * smooth(40, 160, d) + fbm(0.05, 3) * 0.25;
    // the channel
    const w = this.halfW(z), dep = this.bedDepth(z);
    if (d < w + 4) { const t = d / (w + 4); h = Math.min(h, b - dep * (1 - t * t) + 0.12); }
    // the oxbow lake
    const L = this.lake, ld = Math.hypot((x - L.x) / L.rx, (z - L.z) / L.rz);
    if (ld < 1.5) h = Math.min(h, ld < 1 ? L.level - 2.6 * (1 - ld * ld) : L.level + (ld - 1) * 6);
    // mud wallows
    for (const wl of this.wallows) { const q = Math.hypot(x - wl.x, z - wl.z) / wl.r; if (q < 1.4) h -= 0.7 * Math.max(0, 1 - q * q) ; }
    // rock outcrops: steep, cracked domes
    for (const o of this.outcrops) {
      const q = Math.hypot(x - o.x, z - o.z) / o.r;
      if (q < 1.25) h += o.h * Math.pow(Math.max(0, 1 - q * q * 0.8), 1.6) * (0.75 + 0.35 * Math.abs(nz.n2(x * 0.09, z * 0.09)));
    }
    return h;
  }
  private build() {
    const H = this.H;
    for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) H[z * V + x] = this.raw(x, z);
  }
  /** ground height (bilinear on the 1 m grid) */
  height = (x: number, z: number): number => {
    const fx = clamp(x, 0, N - 1e-4), fz = clamp(z, 0, N - 1e-4), X = fx | 0, Z = fz | 0, u = fx - X, v = fz - Z, H = this.H, i = Z * V + X;
    return (H[i] * (1 - u) + H[i + 1] * u) * (1 - v) + (H[i + V] * (1 - u) + H[i + V + 1] * u) * v;
  };
  /** the wet-season water surface at (x, z), or -Infinity where there is none */
  levelAt(x: number, z: number): number {
    const L = this.lake;
    if (Math.hypot((x - L.x) / L.rx, (z - L.z) / L.rz) < 1.3) return L.level;
    if (Math.abs(x - this.riverX(z)) < this.halfW(z) + 5) return this.riverLevel(z);
    for (let i = 0; i < this.wallows.length; i++) { const w = this.wallows[i]; if (Math.hypot(x - w.x, z - w.z) < w.r * 1.15) return this.wl[i]; }
    return -Infinity;
  }
  /** the nearest body of water and its wet-season level (the river's at this z when nothing is nearer); real when
   *  the point is within that body's reach (the shoreline itself is per pixel, from the heights) */
  waterNear(x: number, z: number): { level: number; wallow: boolean; lake: boolean; real: boolean } {
    const lq = this.lakeQ(x, z);
    if (lq < 1.6) return { level: this.lake.level, wallow: false, lake: true, real: lq < 1.4 };
    let bi = -1, bq = Infinity;
    for (let i = 0; i < this.wallows.length; i++) { const w = this.wallows[i], q = Math.hypot(x - w.x, z - w.z) / w.r; if (q < bq) { bq = q; bi = i; } }
    if (bq < 1.7) return { level: this.wl[bi], wallow: true, lake: false, real: bq < 1.2 };
    return { level: this.riverLevel(z), wallow: false, lake: false, real: this.riverDist(x, z) < this.halfW(z) + 12 };
  }
  /** distance from the lake's centre in its radii */
  lakeQ(x: number, z: number) { const L = this.lake; return Math.hypot((x - L.x) / L.rx, (z - L.z) / L.rz); }
  /** distance to the nearest outcrop's centre in its radii */
  outcropQ(x: number, z: number) { let q = Infinity; for (const o of this.outcrops) q = Math.min(q, Math.hypot(x - o.x, z - o.z) / o.r); return q; }
  /** the water surface now (the dry season lowers it; wallows dry out faster) */
  water = (x: number, z: number): number => {
    const l = this.levelAt(x, z); if (l === -Infinity) return l;
    const wl = this.isWallow(x, z), s = l - this.U.uDrop.value * (wl ? 1.6 : 1);
    return s > this.height(x, z) ? s : -Infinity;
  };
  depth(x: number, z: number) { const w = this.water(x, z); return w === -Infinity ? 0 : Math.max(0, w - this.height(x, z)); }
  /** distance to the nearest wallow's centre in its radii */
  wallowQ(x: number, z: number) { let q = Infinity; for (const w of this.wallows) q = Math.min(q, Math.hypot(x - w.x, z - w.z) / w.r); return q; }
  isWallow(x: number, z: number) { for (const w of this.wallows) if (Math.hypot(x - w.x, z - w.z) < w.r * 1.2) return true; return false; }
  normalAt(x: number, z: number, out = new THREE.Vector3()) { const e = 1; return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  /** distance from the river's centre line */
  riverDist(x: number, z: number) { return Math.abs(x - this.riverX(z)); }
  /** forest edge: ferns and cycads on the lower slopes */
  forestK(x: number, z: number) { const d = this.riverDist(x, z); return smooth(80, 120, d) * (1 - smooth(230, 290, d)) * smooth(-0.35, 0.25, this.noise.n2(x * 0.012 + 40, z * 0.012)); }
  inOutcrop(x: number, z: number) { for (const o of this.outcrops) if (Math.hypot(x - o.x, z - o.z) < o.r * 1.1) return o; return null; }
  /** the nearest point at the water's edge (drinking) within r */
  nearestShore(x: number, z: number, r = 120): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null, bd = r;
    for (let a = 0; a < 24; a++) for (let s = 4; s < r; s += 6) {
      const px = x + Math.sin(a / 24 * Math.PI * 2) * s, pz = z + Math.cos(a / 24 * Math.PI * 2) * s;
      if (this.water(px, pz) !== -Infinity) { if (s < bd) { bd = s; const k = Math.max(0, s - 2.5) / s; best = new THREE.Vector3(x + (px - x) * k, 0, z + (pz - z) * k); } break; }
    }
    return best;
  }
  /** the physics heightfield (1 m columns, PhysicsWorld's Ground) */
  ground() { const h = new Float32Array(N * N); for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) h[z * N + x] = this.height(x + 0.5, z + 0.5); return { N, h }; }

  // ------------------------------------------------------------------------------------------------ meshes
  meshes() {
    const A = envAssets, rocks = this.rockMesh(!A);
    if (A) {
      // the environment's ground and water (env/ground.ts, env/water.ts); the boulders are the flora's (env/plants.ts)
      this.field = new GroundField(this, 2, N);
      this.group.add(this.groundMesh(this.field, A), valleyWater(this, A, this.U, this.heightTex()));
      // (?ab=1: the placeholder ground and water too, hidden, so ab() can compare the two in one page)
      if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('ab') === '1') {
        const plain = new THREE.Group(); plain.name = 'plain'; plain.visible = false;
        plain.add(this.terrainMesh(), this.waterMesh());
        this.group.add(plain);
      }
    } else this.group.add(this.terrainMesh(), this.waterMesh());
    if (rocks) this.group.add(rocks);
    return this.group;
  }
  /** QA: show the placeholder ground and water (built with ?ab=1) instead of the environment's */
  ab(plain: boolean) {
    for (const o of this.group.children) {
      if (o.name === 'plain') o.visible = plain;
      else if (o.name === 'terrain' || o.name === 'water') o.visible = !plain;
    }
  }
  private hTex: THREE.DataTexture | null = null;
  /** the heights as a float texture (1 m texels, read with texelFetch) */
  heightTex() {
    if (this.hTex) return this.hTex;
    const t = (this.hTex = new THREE.DataTexture(this.H, V, V, THREE.RedFormat, THREE.FloatType));
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  }
  private groundMesh(F: GroundField, A: NonNullable<typeof envAssets>) {
    const S = 2, M = N / S, VV = M + 1, pos = new Float32Array(VV * VV * 3);
    for (let j = 0; j < VV; j++) for (let i = 0; i < VV; i++) { const k = (j * VV + i) * 3; pos[k] = i * S; pos[k + 1] = this.H[j * S * V + i * S]; pos[k + 2] = j * S; }
    const idx = new Uint32Array(M * M * 6);
    let p = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * VV + i, b = a + 1, c = a + VV, d = c + 1; idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    F.attributes(g);
    const m = groundMaterial(A, this.U);
    this.terrainMat = m;
    const mesh = new THREE.Mesh(g, inkless(m));
    mesh.receiveShadow = true; mesh.name = 'terrain'; mesh.userData.noBlur = true;
    return mesh;
  }
  private terrainMesh() {
    const S = 2, M = N / S, VV = M + 1, pos = new Float32Array(VV * VV * 3), col = new Float32Array(VV * VV * 3), grass = new Float32Array(VV * VV), wet = new Float32Array(VV * VV);
    const c = new THREE.Color(), soil = new THREE.Color(0x5b4a35), mud = new THREE.Color(0x2e241a), sand = new THREE.Color(0x8c8068), rock = new THREE.Color(0x6e6a62), litter = new THREE.Color(0x4a3c28);
    const nrm = new THREE.Vector3();
    for (let j = 0; j < VV; j++) for (let i = 0; i < VV; i++) {
      const x = i * S, z = j * S, h = this.H[z * V + x], k = j * VV + i;
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      this.normalAt(x, z, nrm);
      const slope = 1 - nrm.y, d = this.riverDist(x, z), w = this.halfW(z), lvl = this.levelAt(x, z);
      const above = lvl === -Infinity ? 9 : h - lvl;
      const n1 = this.noise.n2(x * 0.03, z * 0.03), n2 = this.noise.n2(x * 0.11 + 9, z * 0.11 - 4);
      c.copy(soil).lerp(litter, this.forestK(x, z));
      // gravel and sand bars on the river's banks, mud round the wallows and at the waterline
      if (above < 0.6 && d < w + 10) c.lerp(sand, smooth(0.6, -0.2, above) * (0.6 + 0.4 * n2));
      const wq = this.wallowQ(x, z) + n2 * 0.1, mk = Math.max(smooth(1.25, 0.9, wq), d > w + 2 ? smooth(0.35, 0.05, above) : 0);
      if (mk > 0) c.lerp(mud, 0.85 * mk);
      const rk = smooth(0.32, 0.55, slope + n2 * 0.08) + (this.inOutcrop(x, z) ? 0.6 : 0);
      c.lerp(rock, clamp(rk, 0, 1));
      c.multiplyScalar(0.9 + n1 * 0.1);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      grass[k] = clamp((1 - rk) * smooth(0.25, 1.2, above) * (1 - this.forestK(x, z) * 0.75) * (0.75 + 0.35 * n1) * smooth(1.0, 1.3, wq), 0, 1);
      wet[k] = clamp(smooth(1.4, 0.1, above), 0, 1);
    }
    const idx = new Uint32Array(M * M * 6);
    let p = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * VV + i, b = a + 1, c2 = a + VV, d = c2 + 1; idx[p++] = a; idx[p++] = c2; idx[p++] = b; idx[p++] = b; idx[p++] = c2; idx[p++] = d; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aGrass', new THREE.BufferAttribute(grass, 1)); g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
    const U = this.U;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDry = U.uDry;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGrass; attribute float aWet; varying float vGrass; varying float vWet; varying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrass = aGrass; vWet = aWet; vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uDry; varying float vGrass; varying float vWet; varying vec3 vWP;
float th(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(th(i), th(i + vec2(1, 0)), f.x), mix(th(i + vec2(0, 1)), th(i + vec2(1, 1)), f.x), f.y); }
float tf(vec2 p) { return tn(p) * 0.5 + tn(p * 2.03 + 7.1) * 0.25 + tn(p * 4.1 - 3.7) * 0.125 + tn(p * 8.3 + 1.3) * 0.0625; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 q = vWP.xz;
  float n1 = tf(q * 0.35), n2 = tf(q * 2.2), n3 = tn(q * 9.0);
  // grass: tufts and bare patches, green in the wet season, straw in the dry (patchily)
  float gm = smoothstep(0.25, 0.75, vGrass + (n1 - 0.5) * 0.7);
  vec3 wetG = mix(vec3(0.16, 0.22, 0.07), vec3(0.27, 0.33, 0.12), n2);
  vec3 dryG = mix(vec3(0.42, 0.36, 0.2), vec3(0.55, 0.47, 0.29), n2);
  vec3 gc = mix(wetG, dryG, clamp(uDry * (0.75 + n1 * 0.6), 0.0, 1.0));
  gc *= 0.82 + n3 * 0.3;
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + n2 * 0.24 + (n3 - 0.5) * 0.1), gc, gm);
  // damp ground by the water: darker and a little glossier
  diffuseColor.rgb *= 1.0 - vWet * 0.32;
}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, vWet * 0.6);');
    };
    this.terrainMat = m;
    const mesh = new THREE.Mesh(g, inkless(m));
    mesh.receiveShadow = true; mesh.name = 'terrain';
    return mesh;
  }
  private waterMesh() {
    const S = 2, M = N / S, VV = M + 1, pos: number[] = [], dep: number[] = [], dk: number[] = [], map = new Int32Array(VV * VV).fill(-1), idx: number[] = [];
    const vert = (i: number, j: number) => {
      const k = j * VV + i; if (map[k] >= 0) return map[k];
      const x = i * S, z = j * S, l = this.levelAt(x, z), h = this.H[z * V + x];
      const lv = l === -Infinity ? h : l;
      map[k] = pos.length / 3; pos.push(x, lv, z); dep.push(lv - h); dk.push(this.isWallow(x, z) ? 1.6 : 1);
      return map[k];
    };
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      let any = false;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = (i + a) * S, z = (j + b) * S, l = this.levelAt(x, z); if (l !== -Infinity && l > this.H[z * V + x] - 0.05) any = true; }
      if (!any) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1)); g.setAttribute('aDropK', new THREE.Float32BufferAttribute(dk, 1));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false });
    const U = this.U, hTex = new THREE.DataTexture(this.H, V, V, THREE.RedFormat, THREE.FloatType);
    hTex.minFilter = hTex.magFilter = THREE.NearestFilter; hTex.generateMipmaps = false; hTex.needsUpdate = true;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uDrop: U.uDrop, uTime: U.uTime, uSky: U.uSky, uHeight: { value: hTex } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDepth; attribute float aDropK; uniform float uDrop; varying float vDepth; varying vec3 vWP; varying float vWal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= uDrop * aDropK; vDepth = aDepth - uDrop * aDropK; vWal = step(1.3, aDropK); vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime; uniform vec3 uSky; uniform sampler2D uHeight; varying float vDepth; varying vec3 vWP; varying float vWal;
float terrH(vec2 p) {
  vec2 q = clamp(p, vec2(0.0), vec2(${N}.0 - 0.001)); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i);
  float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1, 0), 0).r, c = texelFetch(uHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float wh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.7); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{
  // wind ripples and the current's drift
  vec2 q = vWP.xz * 0.9 + vec2(0.0, uTime * 0.35);
  float e = 0.15, h0 = wn(q) + wn(q * 2.7 + 3.0) * 0.5, hx = wn(q + vec2(e, 0.0)) + wn((q + vec2(e, 0.0)) * 2.7 + 3.0) * 0.5, hz = wn(q + vec2(0.0, e)) + wn((q + vec2(0.0, e)) * 2.7 + 3.0) * 0.5;
  vec3 wn3 = normalize(vec3((h0 - hx) * 0.35, 1.0, (h0 - hz) * 0.35));
  normal = normalize((viewMatrix * vec4(wn3, 0.0)).xyz);
}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
// depth per pixel from the height field (a smooth shoreline, not the water grid's); silty olive over the river's
// shallows, dark green where it is deep, opaque brown in the wallows
float wD = vWP.y - terrH(vWP.xz);
diffuseColor.rgb = mix(mix(vec3(0.060, 0.056, 0.030), vec3(0.006, 0.020, 0.017), smoothstep(0.05, 2.4, wD)), vec3(0.020, 0.015, 0.008), vWal);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // the sky mirrored, more at grazing angles (Schlick)
  float fr = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
  totalEmissiveRadiance += uSky * (fr * mix(0.55, 0.4, vWal) + mix(0.035, 0.008, vWal) * smoothstep(0.05, 0.6, wD));
}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.a = smoothstep(0.0, mix(0.12, 0.07, vWal), wD) * mix(mix(0.5, 0.92, smoothstep(0.1, 1.8, wD)), 0.88, vWal);`);
    };
    const mesh = new THREE.Mesh(g, inkless(m));
    mesh.renderOrder = 2; mesh.name = 'water';
    this.waterObj = mesh;
    return mesh;
  }
  /** boulders: noise-displaced stones, clustered on the outcrops, strewn on the slopes and in the riverbed */
  private rockMesh(draw: boolean) {
    const r = new Rand(this.seed ^ 0x5eed), grp = new THREE.Group(), geos: THREE.BufferGeometry[] = [];
    if (!draw) {
      // the same draws as the drawn stones' shapes take, so the boulders stand where they always did
      for (let v = 0; v < 5; v++) { r.range(0.8, 1.3); r.range(0.45, 0.8); r.range(0.8, 1.2); }
      this.placeRocks(r);
      return null;
    }
    for (let v = 0; v < 5; v++) {
      const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position as THREE.BufferAttribute, col: number[] = [];
      const nz = new Noise(this.seed + v * 31), q = new THREE.Vector3(), sq = [r.range(0.8, 1.3), r.range(0.45, 0.8), r.range(0.8, 1.2)];
      for (let i = 0; i < p.count; i++) {
        q.fromBufferAttribute(p, i);
        const d = 1 + nz.n2(q.x * 1.6 + q.y, q.z * 1.6) * 0.22 + nz.n2(q.x * 4 - q.z, q.y * 4) * 0.07;
        q.multiplyScalar(d); q.x *= sq[0]; q.y *= sq[1]; q.z *= sq[2];
        if (q.y < -0.25) q.y = -0.25 + (q.y + 0.25) * 0.3;
        p.setXYZ(i, q.x, q.y, q.z);
        const lich = Math.max(0, nz.n2(q.x * 3, q.z * 3 + q.y) - 0.35) * 1.6 * Math.max(0, q.y + 0.3);
        const c = new THREE.Color(0.42, 0.4, 0.37).multiplyScalar(0.8 + nz.n2(q.x * 7, q.y * 7) * 0.15).lerp(new THREE.Color(0.48, 0.47, 0.3), Math.min(0.7, lich));
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      geos.push(g);
    }
    const mat = inkless(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 }));
    const place = this.placeRocks(r);
    const counts = [0, 0, 0, 0, 0];
    const meshes = geos.map((g, v) => { const im = new THREE.InstancedMesh(g, mat, place.length); im.castShadow = true; im.receiveShadow = true; im.count = 0; counts[v] = 0; return im; });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    place.forEach(([x, z, s], i) => {
      const v = i % 5, im = meshes[v];
      e.set(r.range(-0.2, 0.2), r.range(0, 6.28), r.range(-0.2, 0.2)); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, this.height(x, z) - s * 0.18, z), q, new THREE.Vector3(s, s, s));
      im.setMatrixAt(im.count++, m);
    });
    for (const im of meshes) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); grp.add(im); }
    grp.name = 'rocks';
    return grp;
  }
  /** where the boulders lie: clustered on the outcrops, strewn on the slopes and in the riverbed */
  private placeRocks(r: Rand) {
    const place: [number, number, number][] = [];
    for (const o of this.outcrops) {
      const n = Math.round(o.r / 2.2);
      for (let i = 0; i < n; i++) { const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * o.r * 0.95; place.push([o.x + Math.sin(a) * d, o.z + Math.cos(a) * d, r.range(1.8, 4.5) * (1 - d / o.r * 0.5)]); }
    }
    for (let i = 0; i < 140; i++) {
      const x = r.range(10, 590), z = r.range(10, 590), d = this.riverDist(x, z), w = this.halfW(z);
      if (d < w + 1 ? r.chance(0.6) : d > 110 ? r.chance(0.55) : r.chance(0.15)) place.push([x, z, d < w + 1 ? r.range(0.4, 1.1) : r.range(0.5, 2.2)]);
    }
    this.rocks = place;
    return place;
  }
  /** boulder positions and radii (physics colliders, AI obstacles) */
  rocks: [number, number, number][] = [];
}
