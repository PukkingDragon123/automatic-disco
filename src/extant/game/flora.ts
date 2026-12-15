// Hollow River's plants (DESIGN.md 5, 13): floodplain grass patches that shrink when grazed and regrow by season,
// browse shrubs whose foliage visibly thins bite by bite, cycads with seed cones to pick (or knock down), ground ferns
// and tree ferns on the forest edge. Procedural meshes with painted canvas textures (linear-filtered), wind sway, all
// instanced; the environment team's Blender plants replace the geometry, not the data.
import * as THREE from 'three';
import { Rand, clamp } from '../../core/rand';
import type { HollowRiver } from './world';
import { inkless } from './look';

export interface GrassPatch { kind: 'grass'; x: number; z: number; r: number; amt: number; first: number; n: number; dirty: boolean }
export interface Shrub { kind: 'leaf'; x: number; z: number; s: number; leaf: number; first: number; n: number; dirty: boolean; stripped: boolean }
export interface Cycad { kind: 'fruit'; x: number; z: number; h: number; cones: number; max: number; first: number; regrow: number }
export type Plant = GrassPatch | Shrub | Cycad;
const CL = 9, CONES = 4;

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, r: Rand) => void, seed: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; draw(g, new Rand(seed));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.smooth = true; t.anisotropy = 4;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}
const hsl = (h: number, s: number, l: number) => `hsl(${h},${s}%,${l}%)`;
/** a pinnate frond: rachis and paired leaflets angled to the tip (u across, v along) */
const frondTex = (seed: number, hue: number) => canvasTex(64, 256, (g, r) => {
  g.clearRect(0, 0, 64, 256);
  for (let y = 250; y > 8; y -= 5) {
    const t = y / 256, len = 28 * Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.95) + 2;
    for (const s of [-1, 1]) {
      g.fillStyle = hsl(hue + r.range(-6, 6), r.range(32, 44), r.range(28, 40) + (1 - t) * 6);
      g.beginPath(); g.ellipse(32 + s * len * 0.5, y - len * 0.28, len * 0.5, 2.1, s * -0.5, 0, Math.PI * 2); g.fill();
    }
  }
  g.strokeStyle = hsl(hue - 20, 28, 30); g.lineWidth = 2.2; g.beginPath(); g.moveTo(32, 256); g.lineTo(32, 4); g.stroke();
}, seed);
/** a clump of broad leaves for the shrubs */
const leafTex = (seed: number) => canvasTex(256, 256, (g, r) => {
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 150; i++) {
    const a = r.range(0, Math.PI * 2), d = Math.sqrt(r.next()) * 100, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const lw = r.range(9, 15), l = 18 + (1 - d / 100) * 6;
    g.save(); g.translate(x, y); g.rotate(r.range(0, Math.PI * 2));
    g.fillStyle = hsl(r.range(78, 104), r.range(28, 45), r.range(l - 6, l + 6));
    g.beginPath(); g.ellipse(0, 0, lw, lw * 0.45, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = hsl(90, 25, l - 9); g.lineWidth = 1; g.beginPath(); g.moveTo(-lw, 0); g.lineTo(lw, 0); g.stroke();
    g.restore();
  }
}, seed);

/** a strip along +y bent forward (arch), w wide, with sway weights; for fronds and blades */
function strip(out: { p: number[]; n: number[]; uv: number[]; sw: number[]; c: number[]; i: number[] }, base: THREE.Vector3, yaw: number, len: number, w: number, arch: number, pitch: number, segs: number, col: THREE.Color, tipCol: THREE.Color, uv0 = 0) {
  const s0 = out.p.length / 3, dir = new THREE.Vector3(), side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), c = new THREE.Color();
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, a = pitch - arch * t * t;
    dir.set(Math.sin(yaw) * Math.cos(a), Math.sin(a), Math.cos(yaw) * Math.cos(a));
    const along = base.clone();
    // integrate the curve
    for (let q = 0; q < k; q++) { const tq = q / segs, aq = pitch - arch * tq * tq; along.x += Math.sin(yaw) * Math.cos(aq) * len / segs; along.y += Math.sin(aq) * len / segs; along.z += Math.cos(yaw) * Math.cos(aq) * len / segs; }
    const ww = w * (1 - t * 0.55);
    const nrm = new THREE.Vector3().crossVectors(side, dir).normalize();
    if (nrm.y < 0) nrm.negate();
    nrm.lerp(new THREE.Vector3(0, 1, 0), 0.45).normalize();
    c.copy(col).lerp(tipCol, t);
    for (const s of [-1, 1]) {
      out.p.push(along.x + side.x * ww * s * 0.5, along.y, along.z + side.z * ww * s * 0.5);
      out.n.push(nrm.x, nrm.y, nrm.z); out.uv.push(uv0 + (s + 1) / 2, t); out.sw.push(t * t + (base.y > 0.5 ? 0.15 : 0)); out.c.push(c.r, c.g, c.b);
    }
    if (k < segs) { const a0 = s0 + k * 2; out.i.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  }
}
function geo(o: { p: number[]; n: number[]; uv: number[]; sw: number[]; c: number[]; i: number[] }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(o.sw, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
  g.setIndex(o.i); return g;
}
const B = () => ({ p: [] as number[], n: [] as number[], uv: [] as number[], sw: [] as number[], c: [] as number[], i: [] as number[] });

export class Flora {
  readonly grass: GrassPatch[] = []; readonly shrubs: Shrub[] = []; readonly cycads: Cycad[] = [];
  readonly group = new THREE.Group();
  readonly U = { uTime: { value: 0 }, uDry: { value: 0 } };
  private gMesh!: THREE.InstancedMesh; private sMesh!: THREE.InstancedMesh; private coneMesh!: THREE.InstancedMesh;
  private gBase: THREE.Matrix4[] = []; private sBase: THREE.Matrix4[] = []; private cBase: THREE.Matrix4[] = [];
  constructor(readonly W: HollowRiver, seed: number) {
    const r = new Rand(seed ^ 0xf10a);
    // ---- where things grow
    for (let i = 0; i < 4000 && this.grass.length < 340; i++) {
      const x = r.range(8, 592), z = r.range(8, 592), d = W.riverDist(x, z), w = W.halfW(z);
      if (d < w + 5 || d > 125 || W.isWallow(x, z) || W.inOutcrop(x, z) || W.forestK(x, z) > 0.5 || W.levelAt(x, z) > W.height(x, z) - 0.3) continue;
      this.grass.push({ kind: 'grass', x, z, r: r.range(2.6, 4.8), amt: r.range(0.7, 1), first: 0, n: CL, dirty: true });
    }
    for (let i = 0; i < 4000 && this.shrubs.length < 130; i++) {
      const x = r.range(8, 592), z = r.range(8, 592), d = W.riverDist(x, z), w = W.halfW(z);
      if (d < w + 8 || d > 200 || W.inOutcrop(x, z) || W.levelAt(x, z) > W.height(x, z) - 0.3) continue;
      if (!(W.forestK(x, z) > 0.15 || r.chance(0.18))) continue;
      this.shrubs.push({ kind: 'leaf', x, z, s: r.range(0.8, 1.5), leaf: 1, first: 0, n: 8, dirty: true, stripped: false });
    }
    const cyc: Cycad[] = [], ferns: [number, number, number][] = [], tree: [number, number, number][] = [];
    for (let i = 0; i < 9000; i++) {
      const x = r.range(6, 594), z = r.range(6, 594), f = W.forestK(x, z);
      if (f < 0.12 || W.inOutcrop(x, z) || W.levelAt(x, z) > W.height(x, z) - 0.2) continue;
      const u = r.next();
      if (u < 0.08 * f && cyc.length < 170) cyc.push({ kind: 'fruit', x, z, h: r.range(0.8, 2.4), cones: r.int(1, CONES), max: CONES, first: 0, regrow: 0 });
      else if (u < 0.13 * f && tree.length < 110 && f > 0.4) tree.push([x, z, r.range(2.4, 4.4)]);
      else if (u < 0.7 * f && ferns.length < 900) ferns.push([x, z, r.range(0.7, 1.4)]);
    }
    this.cycads.push(...cyc);
    this.build(r, ferns, tree);
  }

  private mat(map: THREE.Texture | null, o: { alpha?: boolean; rough?: number } = {}) {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: o.rough ?? 0.82, metalness: 0, side: THREE.DoubleSide, alphaTest: o.alpha ? 0.45 : 0 });
    const U = this.U;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uDry = U.uDry;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
#else
float ph = 0.0;
#endif
transformed.x += (sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 3.7 + ph * 2.3) * 0.25) * aSway * 0.09;
transformed.z += cos(uTime * 1.3 + ph * 1.4) * aSway * 0.05;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDry;')
        .replace('#include <color_fragment>', `#include <color_fragment>
{ float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum * 1.25, lum * 1.05, lum * 0.55), uDry * 0.55); }`);
    };
    return inkless(m);
  }
  private build(r: Rand, ferns: [number, number, number][], tree: [number, number, number][]) {
    const W = this.W, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const frond = frondTex(7, 100), frondDark = frondTex(11, 88), leaves = leafTex(5);
    // ---- grass clump: blades bent outward
    const gb = B();
    for (let k = 0; k < 11; k++) {
      const a = r.range(0, 6.28), d = r.range(0, 0.18);
      strip(gb, new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d), a, r.range(0.35, 0.7), 0.045, r.range(0.5, 1.1), r.range(1.1, 1.4), 3, new THREE.Color(0.13, 0.17, 0.05), new THREE.Color(0.4, 0.45, 0.2));
    }
    const gGeo = geo(gb);
    const nG = this.grass.length * CL;
    this.gMesh = new THREE.InstancedMesh(gGeo, this.mat(null, { rough: 0.9 }), nG);
    let gi = 0;
    for (const p of this.grass) {
      p.first = gi;
      for (let k = 0; k < CL; k++) {
        const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * p.r, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
        e.set(0, r.range(0, 6.28), 0); q.setFromEuler(e); const k2 = r.range(0.8, 1.5);
        m4.compose(v.set(x, W.height(x, z) - 0.03, z), q, s.set(k2, k2, k2)); this.gBase.push(m4.clone()); this.gMesh.setMatrixAt(gi++, m4);
      }
    }
    // ---- shrub foliage clumps: leaf cards round a sphere, lit as a sphere
    const sb = B();
    for (let k = 0; k < 14; k++) {
      const n = new THREE.Vector3(r.range(-1, 1), r.range(-0.2, 1), r.range(-1, 1)).normalize(), c = n.clone().multiplyScalar(0.55);
      const t1 = new THREE.Vector3(0, 1, 0).cross(n).normalize(); if (t1.lengthSq() < 0.1) t1.set(1, 0, 0);
      const t2 = n.clone().cross(t1).normalize(), sz = r.range(0.55, 0.8), i0 = sb.p.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        sb.p.push(c.x + (t1.x * a + t2.x * b) * sz, c.y + (t1.y * a + t2.y * b) * sz, c.z + (t1.z * a + t2.z * b) * sz);
        const nn = c.clone().add(t1.clone().multiplyScalar(a * sz * 0.5)).normalize(); sb.n.push(nn.x, nn.y, nn.z);
        sb.uv.push((a + 1) / 2, (b + 1) / 2); sb.sw.push(0.5 + n.y * 0.3); const sh = 0.7 + Math.max(0, n.y) * 0.4; sb.c.push(sh, sh, sh);
      }
      sb.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    const nS = this.shrubs.length * 8;
    this.sMesh = new THREE.InstancedMesh(geo(sb), this.mat(leaves, { alpha: true, rough: 0.78 }), nS);
    let si = 0;
    for (const p of this.shrubs) {
      p.first = si;
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * 6.28 + r.range(-0.3, 0.3), d = k === 0 ? 0 : r.range(0.25, 0.75) * p.s, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
        const k2 = p.s * r.range(0.6, 0.95) * (k === 0 ? 1.15 : 1);
        e.set(0, r.range(0, 6.28), 0); q.setFromEuler(e);
        m4.compose(v.set(x, W.height(x, z) + k2 * (k === 0 ? 0.75 : 0.45), z), q, s.set(k2, k2 * 0.85, k2)); this.sBase.push(m4.clone()); this.sMesh.setMatrixAt(si++, m4);
      }
    }
    // ---- cycads: a scaly trunk, a crown of stiff fronds, seed cones in the crown
    const tb = new THREE.CylinderGeometry(0.2, 0.27, 1, 9, 6, true);
    { const p = tb.attributes.position as THREE.BufferAttribute, col: number[] = [], sw: number[] = [];
      for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5, ang = Math.atan2(p.getZ(i), p.getX(i)); const bump = 1 + 0.08 * Math.sin(y * 40 + ang * 3); p.setX(i, p.getX(i) * bump); p.setZ(i, p.getZ(i) * bump); p.setY(i, y); const c = 0.22 + 0.06 * Math.sin(y * 40 + ang * 3); col.push(c * 1.1, c * 0.95, c * 0.7); sw.push(y * 0.15); }
      tb.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tb.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1)); tb.computeVertexNormals(); }
    const cb = B();
    for (let k = 0; k < 14; k++) strip(cb, new THREE.Vector3(0, 0, 0), k / 14 * 6.28 + r.range(-0.15, 0.15), r.range(1.1, 1.5), 0.42, r.range(0.5, 0.9), r.range(0.6, 1.1), 5, new THREE.Color(0.75, 0.82, 0.62), new THREE.Color(1, 1, 0.85));
    const crownGeo = geo(cb);
    const trunks = new THREE.InstancedMesh(tb, this.mat(null, { rough: 0.95 }), this.cycads.length + tree.length);
    const crowns = new THREE.InstancedMesh(crownGeo, this.mat(frondDark, { alpha: true }), this.cycads.length + tree.length);
    const coneGeo = new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1.5, 1);
    { const col: number[] = [], sw: number[] = []; const p = coneGeo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = 0.85 + 0.15 * Math.sin(p.getY(i) * 60 + Math.atan2(p.getZ(i), p.getX(i)) * 5); col.push(0.62 * k, 0.34 * k, 0.12 * k); sw.push(0.1); } coneGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); coneGeo.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1)); }
    this.coneMesh = new THREE.InstancedMesh(coneGeo, this.mat(null, { rough: 0.6 }), this.cycads.length * CONES);
    let ti = 0, ci = 0;
    const plant = (x: number, z: number, h: number, crownK: number) => {
      const y = W.height(x, z);
      e.set(r.range(-0.06, 0.06), r.range(0, 6.28), r.range(-0.06, 0.06)); q.setFromEuler(e);
      m4.compose(v.set(x, y - 0.1, z), q, s.set(1 + h * 0.08, h + 0.1, 1 + h * 0.08)); trunks.setMatrixAt(ti, m4);
      e.set(0, r.range(0, 6.28), 0); q.setFromEuler(e);
      m4.compose(v.set(x, y + h, z), q, s.set(crownK, crownK, crownK)); crowns.setMatrixAt(ti, m4); ti++;
      return y + h;
    };
    for (const c of this.cycads) {
      const top = plant(c.x, c.z, c.h, r.range(0.9, 1.25));
      c.first = ci;
      for (let k = 0; k < CONES; k++) { const a = k / CONES * 6.28; m4.compose(v.set(c.x + Math.sin(a) * 0.12, top + 0.08, c.z + Math.cos(a) * 0.12), q.identity(), s.set(1, 1, 1)); this.cBase.push(m4.clone()); this.coneMesh.setMatrixAt(ci++, m4); }
    }
    for (const [x, z, h] of tree) plant(x, z, h, r.range(1.7, 2.3));
    trunks.count = ti; crowns.count = ti;
    // ---- ground ferns: arched fronds in a rosette
    const fb = B();
    for (let k = 0; k < 9; k++) strip(fb, new THREE.Vector3(0, 0.02, 0), k / 9 * 6.28 + r.range(-0.2, 0.2), r.range(0.8, 1.1), 0.36, r.range(0.9, 1.3), r.range(0.7, 1.0), 5, new THREE.Color(0.8, 0.85, 0.7), new THREE.Color(1, 1, 0.9));
    const fernM = new THREE.InstancedMesh(geo(fb), this.mat(frond, { alpha: true }), ferns.length);
    ferns.forEach(([x, z, k2], i) => { e.set(0, r.range(0, 6.28), 0); q.setFromEuler(e); m4.compose(v.set(x, W.height(x, z), z), q, s.set(k2, k2 * r.range(0.8, 1.1), k2)); fernM.setMatrixAt(i, m4); });
    for (const im of [this.gMesh, this.sMesh, this.coneMesh, trunks, crowns, fernM]) { im.castShadow = im !== this.gMesh; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.frustumCulled = false; this.group.add(im); }
    this.group.name = 'flora';
    this.refresh(true);
  }
  /** regrowth (grow: the season's multiplier) and instance updates for what changed */
  update(dt: number, grow: number) {
    for (const p of this.grass) { const a = p.amt; p.amt = Math.min(1, p.amt + dt * 0.004 * grow); if (Math.abs(p.amt - a) > 0 && Math.floor(a * 20) !== Math.floor(p.amt * 20)) p.dirty = true; }
    for (const p of this.shrubs) { const a = p.leaf; p.leaf = Math.min(1, p.leaf + dt * 0.0012 * grow); if (Math.floor(a * 8) !== Math.floor(p.leaf * 8)) p.dirty = true; }
    for (const c of this.cycads) if (c.cones < c.max) { c.regrow += dt * grow; if (c.regrow > 140) { c.regrow = 0; c.cones++; this.coneDirty = true; } }
    this.refresh(false);
  }
  private coneDirty = true;
  private refresh(all: boolean) {
    const m4 = new THREE.Matrix4(), sc = new THREE.Matrix4();
    let g = false, s = false;
    for (const p of this.grass) if (p.dirty || all) {
      p.dirty = false; g = true;
      for (let k = 0; k < p.n; k++) { const vis = p.amt > k / p.n * 0.6; const h = vis ? 0.15 + 0.85 * p.amt : 0; sc.makeScale(vis ? 1 : 0, h, vis ? 1 : 0); m4.copy(this.gBase[p.first + k]).multiply(sc); this.gMesh.setMatrixAt(p.first + k, m4); }
    }
    for (const p of this.shrubs) if (p.dirty || all) {
      p.dirty = false; s = true;
      const keep = Math.ceil(p.leaf * p.n - 0.01);
      for (let k = 0; k < p.n; k++) { const vis = k < keep ? 1 : 0; sc.makeScale(vis, vis, vis); m4.copy(this.sBase[p.first + k]).multiply(sc); this.sMesh.setMatrixAt(p.first + k, m4); }
    }
    if (this.coneDirty || all) {
      this.coneDirty = false;
      for (const c of this.cycads) for (let k = 0; k < CONES; k++) { const vis = k < c.cones ? 1 : 0; sc.makeScale(vis, vis, vis); m4.copy(this.cBase[c.first + k]).multiply(sc); this.coneMesh.setMatrixAt(c.first + k, m4); }
      this.coneMesh.instanceMatrix.needsUpdate = true;
    }
    if (g) this.gMesh.instanceMatrix.needsUpdate = true;
    if (s) this.sMesh.instanceMatrix.needsUpdate = true;
  }
  /** the nearest plant food of a kind within r with something left */
  nearest(x: number, z: number, kind: 'grass' | 'leaf' | 'fruit', r: number): Plant | null {
    const list: Plant[] = kind === 'grass' ? this.grass : kind === 'leaf' ? this.shrubs : this.cycads;
    let best: Plant | null = null, bd = r * r;
    for (const p of list) {
      if ((p.kind === 'grass' && p.amt < 0.15) || (p.kind === 'leaf' && p.leaf < 0.1) || (p.kind === 'fruit' && p.cones < 1)) continue;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  /** take up to `kg` from a plant; returns the kilograms bitten off (food kind: grass, leaf, fruit) */
  take(p: Plant, kg: number): number {
    if (p.kind === 'grass') { const have = p.amt * p.r * p.r * 1.6; const t = Math.min(kg, have); p.amt = clamp(p.amt - t / (p.r * p.r * 1.6), 0, 1); p.dirty = true; return t; }
    if (p.kind === 'leaf') { const have = p.leaf * p.s * 14; const t = Math.min(kg, have); p.leaf = clamp(p.leaf - t / (p.s * 14), 0, 1); p.dirty = true; return t; }
    if (p.cones < 1) return 0;
    p.cones--; this.coneDirty = true; return 1.2;
  }
}
