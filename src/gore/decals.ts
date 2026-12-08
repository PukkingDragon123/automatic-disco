// GORE · BLOOD ON THE GROUND AND THE WALLS. One instanced layer of decals (a ring of CAP, oldest replaced first) that
// lie on the terrain's slope or flat on a wall where a droplet struck. The shapes are painted procedurally into a
// pixel atlas (64 px cells, nearest-filtered like every texture in the game): pools with a lobed rim and satellite
// drops, directional spatter with tails and a cone of fine droplets, scattered specks, a drag smear, and a wall
// splash with runs down it. R holds the film's thickness, G a clotting variation, A the coverage.
// The material is the lit standard material, so blood sits in the scene's own light and shadow. Per instance its
// birth time drives it in the shader (nothing is updated per frame): a new pool spreads over its first seconds, glossy
// and wet (low roughness, a meniscus highlight from the thickness gradient, the sky mirrored at grazing angles), then
// over a few minutes it turns tacky and dries into a matt brown-black crust.
import * as THREE from 'three';
import { gbuf } from '../gfx/gbuf';
import type { Fluid } from './fluids';

export const CAP = 900;
export const enum Cell { POOL_A, POOL_B, SPATTER_A, SPATTER_B, SPATTER_C, SPECKS, SMEAR, WALL }
const S = 64, CELLS = 8;

// ------------------------------------------------------------------------------------------------ the atlas
const h1 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const h2 = (a: number, b: number, s: number) => h1(a * 17.13 + b * 91.7 + s * 7.31);
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const fbm = (x: number, y: number, s: number) => vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 3) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 7) * 0.15;

type Blob = { x: number; y: number; rx: number; ry: number; a: number; t: number };
function paint(cell: number): { th: Float32Array; cv: Float32Array } {
  const th = new Float32Array(S * S), seed = cell * 13 + 5, R = (k: number) => h1(seed * 31 + k * 7.7);
  const blobs: Blob[] = [];
  const C = S / 2;
  if (cell <= Cell.POOL_B) {
    // a pool: a lobed rim (radius modulated by noise round the angle), thickest just inside the rim (the meniscus)
    const R0 = 17 + R(1) * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - C, dy = y + 0.5 - C, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const r = R0 * (0.82 + 0.34 * fbm(Math.cos(a) * 1.6 + 4, Math.sin(a) * 1.6 + 4, seed)) + (fbm(x * 0.15, y * 0.15, seed + 1) - 0.5) * 3;
      if (d < r) { const e = (r - d) / r; th[y * S + x] = Math.max(th[y * S + x], 0.62 + 0.25 * Math.exp(-((e - 0.06) ** 2) / 0.004) + 0.18 * e); }
    }
    const n = 7 + Math.floor(R(2) * 8);
    for (let i = 0; i < n; i++) { const a = R(10 + i) * 6.283, d = R0 * (1.05 + R(20 + i) * 0.5); blobs.push({ x: C + Math.cos(a) * d, y: C + Math.sin(a) * d, rx: 0.8 + R(30 + i) * 2.2, ry: 0, a, t: 0.75 }); }
  } else if (cell <= Cell.SPATTER_C) {
    // directional spatter along +x: a heavy drop, its tail, satellites in a cone, a mist of specks
    const k = cell - Cell.SPATTER_A, mx = 14 + k * 3, my = C + (R(1) - 0.5) * 6;
    blobs.push({ x: mx, y: my, rx: 7 + R(2) * 3, ry: 5 + R(3) * 2, a: 0, t: 0.95 });
    for (let i = 0; i < 9; i++) { const t = i / 8; blobs.push({ x: mx + 4 + t * 34, y: my + Math.sin(t * 4 + k) * 1.2, rx: 3.4 * (1 - t) + 0.9, ry: 2.6 * (1 - t) + 0.7, a: 0, t: 0.8 - t * 0.2 }); }
    const n = 22 + Math.floor(R(4) * 18);
    for (let i = 0; i < n; i++) {
      const d = 8 + R(40 + i) ** 0.7 * 44, a = (R(80 + i) - 0.5) * (0.9 - d / 120);
      const r = Math.max(0.6, (2.6 - d / 22) * (0.4 + R(120 + i)));
      blobs.push({ x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d, rx: r * (1 + d / 40), ry: r, a, t: 0.7 });
    }
  } else if (cell === Cell.SPECKS) {
    for (let i = 0; i < 60; i++) { const g = (R(200 + i) + R(300 + i) + R(400 + i)) / 3 - 0.5, a = R(500 + i) * 6.283, d = Math.abs(g) * 2 * 30; const r = 0.6 + R(600 + i) ** 3 * 3.2; blobs.push({ x: C + Math.cos(a) * d, y: C + Math.sin(a) * d, rx: r, ry: r * (0.7 + R(700 + i) * 0.3), a: R(800 + i) * 3, t: 0.7 }); }
  } else if (cell === Cell.SMEAR) {
    // a drag smear: a broad streak, streaked along its length, ragged at the ends
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S, w = 11 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + (fbm(x * 0.1, y * 0.05, seed) - 0.5) * 6;
      const dy = Math.abs(y + 0.5 - C);
      if (dy < w && u > 0.04 + fbm(0, y * 0.2, seed) * 0.12) { const streak = fbm(x * 0.05, y * 0.9, seed + 2); th[y * S + x] = 0.35 + streak * 0.55 * (1 - dy / Math.max(1, w)); }
    }
  } else {
    // a wall splash: a burst near the top, runs dribbling down (texture y down = down the wall)
    blobs.push({ x: C, y: 14, rx: 9, ry: 7, a: 0, t: 0.9 });
    for (let i = 0; i < 16; i++) { const a = R(900 + i) * 6.283, d = 10 + R(950 + i) * 12; blobs.push({ x: C + Math.cos(a) * d, y: 14 + Math.sin(a) * d * 0.7, rx: 0.8 + R(990 + i) * 1.8, ry: 0, a, t: 0.7 }); }
    const runs = 5 + Math.floor(R(5) * 3);
    for (let i = 0; i < runs; i++) {
      const x0 = C + (R(1000 + i) - 0.5) * 16, len = 18 + R(1100 + i) * 30, w = 0.8 + R(1200 + i) * 1.1;
      for (let y = 14; y < Math.min(S - 2, 14 + len); y++) { const xx = x0 + Math.sin(y * 0.3 + i) * 0.6; for (let x = Math.floor(xx - w); x <= Math.ceil(xx + w); x++) if (x >= 0 && x < S && Math.abs(x + 0.5 - xx) < w) th[y * S + x] = Math.max(th[y * S + x], 0.55); }
      blobs.push({ x: x0, y: Math.min(S - 3, 14 + len), rx: w * 1.6, ry: w * 1.9, a: 0, t: 0.85 });
    }
  }
  for (const b of blobs) {
    const ry = b.ry || b.rx, ca = Math.cos(b.a), sa = Math.sin(b.a), m = Math.ceil(Math.max(b.rx, ry)) + 1;
    for (let y = Math.floor(b.y - m); y <= b.y + m; y++) for (let x = Math.floor(b.x - m); x <= b.x + m; x++) {
      if (x < 0 || y < 0 || x >= S || y >= S) continue;
      const dx = x + 0.5 - b.x, dy = y + 0.5 - b.y, u = (dx * ca + dy * sa) / b.rx, v = (-dx * sa + dy * ca) / ry, q = u * u + v * v;
      if (q < 1) th[y * S + x] = Math.max(th[y * S + x], b.t * (0.75 + 0.25 * (1 - q)));
    }
  }
  const cv = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) cv[i] = th[i] > 0.05 ? 1 : 0;
  return { th, cv };
}

function atlas(): THREE.DataTexture {
  const W = S * CELLS, d = new Uint8Array(W * S * 4);
  for (let c = 0; c < CELLS; c++) {
    const { th, cv } = paint(c);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = (y * W + c * S + x) * 4;
      d[o] = Math.round(Math.min(1, th[i]) * 255);
      d[o + 1] = Math.round(fbm(x * 0.21, y * 0.21, c + 40) * 255);
      d[o + 2] = 0;
      d[o + 3] = cv[i] ? 255 : 0;
    }
  }
  const t = new THREE.DataTexture(d, W, S, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------------------------------------ the layer
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export interface DecalOpts {
  cell?: number;
  /** yaw about the surface normal (spatter points along +x of its cell) */
  rot?: number;
  /** length over width (spatter thrown fast) */
  stretch?: number;
  /** seconds to spread to full size (a pool) */
  grow?: number;
  /** a different look for paint-like fluids (venom, oil): its own wet and dry colours */
  wet?: number; dry?: number; deep?: number;
}

export class BloodDecals {
  readonly mesh: THREE.InstancedMesh;
  readonly U = { uTime: { value: 0 }, uAtlas: { value: atlas() } };
  private next = 0;
  private dirty = false;
  private aCell: THREE.InstancedBufferAttribute; private aBirth: THREE.InstancedBufferAttribute; private aGrow: THREE.InstancedBufferAttribute;
  private aWet: THREE.InstancedBufferAttribute; private aDeep: THREE.InstancedBufferAttribute; private aDry: THREE.InstancedBufferAttribute;
  /** where each slot lies (QA counts, corpses ask what is under them) */
  readonly at = new Float32Array(CAP * 4);
  count = 0;
  constructor(parent: THREE.Object3D) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mk = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n);
    this.aCell = mk(1); this.aBirth = mk(1); this.aGrow = mk(1); this.aWet = mk(3); this.aDeep = mk(3); this.aDry = mk(3);
    geo.setAttribute('aCell', this.aCell); geo.setAttribute('aBirth', this.aBirth); geo.setAttribute('aGrow', this.aGrow);
    geo.setAttribute('aWet', this.aWet); geo.setAttribute('aDeep', this.aDeep); geo.setAttribute('aDry', this.aDry);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const U = this.U;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aCell, aBirth, aGrow; attribute vec3 aWet, aDeep, aDry;
uniform float uTime;
varying vec2 vDUv; varying float vAge; varying vec3 vWetC, vDeepC, vDryC; varying vec3 vTanV, vBitV;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vAge = max(0.0, uTime - aBirth);
float gk = aGrow > 0.0 ? clamp(vAge / aGrow, 0.0, 1.0) : 1.0;
gk = 0.3 + 0.7 * (1.0 - (1.0 - gk) * (1.0 - gk));
transformed.xz *= gk;
vDUv = vec2((aCell + uv.x) / ${CELLS}.0, uv.y);
vWetC = aWet; vDeepC = aDeep; vDryC = aDry;
vTanV = normalize(normalMatrix * mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0));
vBitV = normalize(normalMatrix * mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0));`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uAtlas;
varying vec2 vDUv; varying float vAge; varying vec3 vWetC, vDeepC, vDryC; varying vec3 vTanV, vBitV;
float dWet = 0.0, dTh = 0.0;`)
        .replace('#include <map_fragment>', `
vec4 dT = texture2D(uAtlas, vDUv);
if (dT.a < 0.5) discard;
dTh = dT.r;
// wet for the first half minute, tacky for a few minutes, then a dry crust
dWet = 1.0 - smoothstep(20.0, 240.0, vAge);
float clot = dT.g;
vec3 fresh = mix(vWetC, vDeepC, smoothstep(0.55, 0.95, dTh) * 0.85 + clot * 0.15);
vec3 crust = vDryC * (0.7 + 0.5 * clot) * mix(1.0, 0.75, dTh);
diffuseColor.rgb = mix(crust, fresh, dWet);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.88, mix(0.32, 0.1, dTh), dWet);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // the film's relief from its thickness: a meniscus round the rim, beads on the specks
  float px = 1.0 / ${S * CELLS}.0, py = 1.0 / ${S}.0;
  float gx = texture2D(uAtlas, vDUv + vec2(px, 0.0)).r - texture2D(uAtlas, vDUv - vec2(px, 0.0)).r;
  float gy = texture2D(uAtlas, vDUv + vec2(0.0, py)).r - texture2D(uAtlas, vDUv - vec2(0.0, py)).r;
  normal = normalize(normal - (vTanV * gx - vBitV * gy) * (0.9 + 1.4 * dWet));
}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // the sky in a wet film (there is no environment map): Fresnel by the view angle
  vec3 vv = normalize(vViewPosition), nn = normalize(normal);
  float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 5.0);
#if NUM_HEMI_LIGHTS > 0
  vec3 sky = hemisphereLights[0].skyColor;
#else
  vec3 sky = vec3(0.5, 0.55, 0.6);
#endif
  totalEmissiveRadiance += sky * fr * dWet * 0.35;
}`);
    };
    mat.customProgramCacheKey = () => 'gore-decal';
    gbuf(mat, 0);
    this.mesh = new THREE.InstancedMesh(geo, mat, CAP);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    this.mesh.renderOrder = 1;
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < CAP; i++) this.mesh.setMatrixAt(i, _m);
    this.mesh.name = 'gore-decals';
    parent.add(this.mesh);
  }

  /** lay a decal at p on a surface with normal n (null: flat ground), `size` metres across */
  add(p: THREE.Vector3, n: THREE.Vector3 | null, size: number, f: Fluid, o: DecalOpts = {}, now = this.U.uTime.value): number {
    const i = this.next; this.next = (this.next + 1) % CAP; this.count = Math.min(CAP, this.count + 1);
    const cell = o.cell ?? Cell.POOL_A;
    _q.setFromUnitVectors(UP, n ?? UP);
    let rot = o.rot ?? Math.random() * Math.PI * 2;
    if (cell === Cell.WALL && n && Math.abs(n.y) < 0.9) {
      // the runs go down the wall: the cell's texture-down (local -z) turned onto the wall's own down
      _p.set(0, 0, -1).applyQuaternion(_q);
      const dn = _p2.set(0, -1, 0).addScaledVector(n, n.y).normalize();
      rot = Math.atan2(_p3.crossVectors(_p, dn).dot(n), _p.dot(dn));
    }
    _q2.setFromAxisAngle(UP, rot);
    _q.multiply(_q2);
    const st = o.stretch ?? 1;
    _s.set(size * Math.sqrt(st), 1, size / Math.sqrt(st));
    _p.copy(p).addScaledVector(n ?? UP, 0.012 + (i % 7) * 0.0012);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(i, _m);
    this.aCell.setX(i, cell); this.aBirth.setX(i, now); this.aGrow.setX(i, o.grow ?? 0);
    _c.setHex(o.wet ?? f.wet); this.aWet.setXYZ(i, _c.r, _c.g, _c.b);
    _c.setHex(o.deep ?? f.deep); this.aDeep.setXYZ(i, _c.r, _c.g, _c.b);
    _c.setHex(o.dry ?? f.dry); this.aDry.setXYZ(i, _c.r, _c.g, _c.b);
    this.at[i * 4] = p.x; this.at[i * 4 + 1] = p.y; this.at[i * 4 + 2] = p.z; this.at[i * 4 + 3] = size;
    this.dirty = true;
    return i;
  }
  /** decals within r of (x, z) */
  near(x: number, z: number, r: number) { let n = 0; for (let i = 0; i < CAP; i++) { const s = this.at[i * 4 + 3]; if (s > 0 && (this.at[i * 4] - x) ** 2 + (this.at[i * 4 + 2] - z) ** 2 < r * r) n++; } return n; }
  /** clear everything (the gore setting turned off) */
  clear() { _m.makeScale(0, 0, 0); for (let i = 0; i < CAP; i++) this.mesh.setMatrixAt(i, _m); this.at.fill(0); this.count = 0; this.dirty = true; }
  update(now: number) {
    this.U.uTime.value = now;
    if (!this.dirty) return;
    this.dirty = false;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const a of [this.aCell, this.aBirth, this.aGrow, this.aWet, this.aDeep, this.aDry]) a.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.U.uAtlas.value.dispose(); }
}
