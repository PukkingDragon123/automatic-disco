// Particles for the asteroid base (V9 juice): rock dust and chips where a tile is dug, sparks where a machine is raised,
// a puff when a heap is set down, frost when ice breaks. Two pools of square pixel points (pixel art: hard edges, a few
// alpha steps): dust and chips blend over the scene, sparks add light (and bloom). Both write an empty G-buffer normal
// so they never disturb the outlines. CPU-simulated: a few hundred live points at most.
import * as THREE from 'three';
import { GN_DECL } from '../../gfx/gbuf';

const V = `attribute vec3 aCol; attribute float aSize; attribute float aA; uniform float uScale; varying vec3 vCol; varying float vA;
void main(){ vCol = aCol; vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 40.0); gl_Position = projectionMatrix * mv; }`;
const F_ALPHA = `varying vec3 vCol; varying float vA;
void main(){ vec2 d = abs(gl_PointCoord - 0.5); if (max(d.x, d.y) > 0.5) discard; float a = floor(vA * 5.0 + 0.5) / 5.0; if (a <= 0.0) discard; gl_FragColor = vec4(vCol, a * 0.72); gNormal = vec4(0.0); }`;
const F_ADD = `varying vec3 vCol; varying float vA;
void main(){ vec2 d = abs(gl_PointCoord - 0.5); float r = max(d.x, d.y); if (r > 0.5) discard; float a = floor(vA * 4.0 + 0.5) / 4.0 * (r < 0.25 ? 1.0 : 0.5); gl_FragColor = vec4(vCol * a * 2.2, 0.0); gNormal = vec4(0.0); }`;

class Pool {
  readonly pts: THREE.Points;
  private n = 0;
  private P: Float32Array; private Vv: Float32Array; private C: Float32Array; private S: Float32Array; private A: Float32Array;
  private life: Float32Array; private age: Float32Array; private grav: Float32Array; private grow: Float32Array; private s0: Float32Array;
  private geo = new THREE.BufferGeometry();
  readonly u = { uScale: { value: 600 } };
  constructor(readonly cap: number, additive: boolean) {
    this.P = new Float32Array(cap * 3); this.Vv = new Float32Array(cap * 3); this.C = new Float32Array(cap * 3);
    this.S = new Float32Array(cap); this.A = new Float32Array(cap); this.life = new Float32Array(cap); this.age = new Float32Array(cap);
    this.grav = new Float32Array(cap); this.grow = new Float32Array(cap); this.s0 = new Float32Array(cap);
    const g = this.geo;
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.C, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.S, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.A, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: GN_DECL + (additive ? F_ADD : F_ALPHA), uniforms: this.u, transparent: true, depthWrite: false });
    if (additive) Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    (m as unknown as { __gb: boolean }).__gb = true;
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 6;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, col: THREE.Color, size: number, life: number, grav: number, grow = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.P.set([x, y, z], i * 3); this.Vv.set([vx, vy, vz], i * 3); this.C.set([col.r, col.g, col.b], i * 3);
    this.S[i] = size; this.s0[i] = size; this.A[i] = 1; this.life[i] = life; this.age[i] = 0; this.grav[i] = grav; this.grow[i] = grow;
  }
  update(dt: number, floor: (x: number, z: number) => number) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      const age = this.age[i] + dt; if (age >= this.life[i]) continue;
      const k = age / this.life[i], i3 = i * 3;
      let vx = this.Vv[i3], vy = this.Vv[i3 + 1], vz = this.Vv[i3 + 2];
      vy -= this.grav[i] * dt;
      const drag = this.grav[i] > 1 ? 0.995 : 0.94;
      vx *= drag; vz *= drag; if (this.grav[i] <= 1) vy *= drag;
      let x = this.P[i3] + vx * dt, y = this.P[i3 + 1] + vy * dt, z = this.P[i3 + 2] + vz * dt;
      const fl = floor(x, z);
      if (y < fl) { y = fl; vy = -vy * 0.35; vx *= 0.6; vz *= 0.6; }
      const o = w * 3;
      this.P[o] = x; this.P[o + 1] = y; this.P[o + 2] = z; this.Vv[o] = vx; this.Vv[o + 1] = vy; this.Vv[o + 2] = vz;
      this.C[o] = this.C[i3]; this.C[o + 1] = this.C[i3 + 1]; this.C[o + 2] = this.C[i3 + 2];
      this.life[w] = this.life[i]; this.age[w] = age; this.grav[w] = this.grav[i]; this.grow[w] = this.grow[i]; this.s0[w] = this.s0[i];
      this.S[w] = this.s0[i] * (1 + this.grow[i] * k);
      this.A[w] = k < 0.15 ? 1 : 1 - (k - 0.15) / 0.85;
      w++;
    }
    this.n = w;
    const g = this.geo; g.setDrawRange(0, w);
    for (const a of ['position', 'aCol', 'aSize', 'aA']) (g.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
  }
  get live() { return this.n; }
  dispose() { this.geo.dispose(); (this.pts.material as THREE.Material).dispose(); }
}

const MAT_COL: Record<string, number[]> = {
  rock: [0x6a645e, 0x524f4f, 0x898278, 0x3f3d3f],
  ore: [0x9d643b, 0x7f4b2c, 0x6a645e, 0xb8703a],
  ice: [0xcfd3cb, 0xa8c4db, 0xe3e6df, 0x96a0a8],
  carbon: [0x2f2e31, 0x222225, 0x3f3d3f, 0x524f4f],
  deck: [0x8e9190, 0x6e7373, 0x54595c],
};
const SPARK = [0xffe2a0, 0xffb02a, 0xfff4d0, 0xff8a30];
const _c = new THREE.Color();

export class Fx {
  readonly group = new THREE.Group();
  private soft = new Pool(700, false);
  private hot = new Pool(300, true);
  constructor(readonly floor: (x: number, z: number) => number) {
    this.group.add(this.soft.pts, this.hot.pts);
  }
  private col(set: number[]) { return _c.setHex(set[Math.floor(Math.random() * set.length)]); }
  /** a tile face being dug: a puff of dust and a few chips flying off toward the digger */
  dig(x: number, y: number, z: number, mat: string, toward?: { x: number; z: number }, k = 1) {
    const set = MAT_COL[mat] ?? MAT_COL.rock;
    const dx = toward ? toward.x - x : 0, dz = toward ? toward.z - z : 0, l = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < Math.round(3 * k); i++) this.soft.add(x + (Math.random() - 0.5) * 0.8, y + Math.random() * 0.6, z + (Math.random() - 0.5) * 0.8,
      (Math.random() - 0.5) * 0.8 + (dx / l) * 0.5, 0.2 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8 + (dz / l) * 0.5, this.col(set), 0.13 + Math.random() * 0.12, 0.9 + Math.random() * 0.5, 0.05, 1.0);
    for (let i = 0; i < Math.round(4 * k); i++) this.soft.add(x + (Math.random() - 0.5) * 0.5, y + 0.3 + Math.random() * 0.6, z + (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 2 + (dx / l) * 1.5, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2 + (dz / l) * 1.5, this.col(set), 0.1 + Math.random() * 0.08, 0.9 + Math.random() * 0.5, 9);
  }
  /** a tile broke through: a big cloud and a shower of chips */
  breakTile(x: number, z: number, mat: string) {
    const set = MAT_COL[mat] ?? MAT_COL.rock;
    for (let i = 0; i < 22; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 1.1; this.soft.add(x + Math.cos(a) * r, 0.2 + Math.random() * 1.4, z + Math.sin(a) * r, Math.cos(a) * 0.9, 0.3 + Math.random() * 0.6, Math.sin(a) * 0.9, this.col(set), 0.32 + Math.random() * 0.3, 1.4 + Math.random() * 1.0, 0.04, 1.5); }
    for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2; this.soft.add(x, 0.6 + Math.random(), z, Math.cos(a) * (1 + Math.random() * 2.5), 2 + Math.random() * 3, Math.sin(a) * (1 + Math.random() * 2.5), this.col(set), 0.12 + Math.random() * 0.1, 1.2 + Math.random() * 0.6, 9); }
    if (mat === 'ice') for (let i = 0; i < 8; i++) this.hot.add(x + (Math.random() - 0.5), 0.5 + Math.random(), z + (Math.random() - 0.5), (Math.random() - 0.5), 0.6, (Math.random() - 0.5), _c.setHex(0x6f99c5), 0.12, 0.8, 0.5);
  }
  /** welding at a site: sparks spraying and bouncing, a little smoke */
  sparks(x: number, y: number, z: number, k = 1) {
    for (let i = 0; i < Math.round(7 * k); i++) { const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3; this.hot.add(x, y, z, Math.cos(a) * s, 1 + Math.random() * 3, Math.sin(a) * s, this.col(SPARK), 0.09 + Math.random() * 0.06, 0.4 + Math.random() * 0.5, 9.8); }
    if (Math.random() < 0.5 * k) this.soft.add(x, y + 0.2, z, (Math.random() - 0.5) * 0.3, 0.5, (Math.random() - 0.5) * 0.3, _c.setHex(0x54595c), 0.3, 1.4, 0, 2);
  }
  /** a finished machine: a ring of dust and a burst of sparks */
  finish(x: number, z: number, r: number) {
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; this.soft.add(x + Math.cos(a) * r, 0.15, z + Math.sin(a) * r, Math.cos(a) * 1.4, 0.25, Math.sin(a) * 1.4, this.col(MAT_COL.rock), 0.45 + Math.random() * 0.3, 1.1 + Math.random() * 0.6, 0.02, 2); }
    this.sparks(x, 1.2, z, 2.5);
  }
  /** a heap set down or picked up */
  puff(x: number, z: number, mat: string) {
    const set = MAT_COL[mat] ?? MAT_COL.rock;
    for (let i = 0; i < 7; i++) { const a = Math.random() * Math.PI * 2; this.soft.add(x + Math.cos(a) * 0.3, 0.15, z + Math.sin(a) * 0.3, Math.cos(a) * 0.8, 0.3, Math.sin(a) * 0.8, this.col(set), 0.3 + Math.random() * 0.2, 0.8 + Math.random() * 0.4, 0.02, 1.6); }
  }
  /** a crew member gasping: breath fog */
  breath(x: number, y: number, z: number) { this.soft.add(x, y, z, (Math.random() - 0.5) * 0.2, 0.3, (Math.random() - 0.5) * 0.2, _c.setHex(0xb4bbbc), 0.18, 0.9, 0, 1.5); }
  update(dt: number, h: number) {
    this.soft.u.uScale.value = h * 1.15; this.hot.u.uScale.value = h * 1.15;
    this.soft.update(dt, this.floor); this.hot.update(dt, this.floor);
  }
  get live() { return this.soft.live + this.hot.live; }
  dispose() { this.soft.dispose(); this.hot.dispose(); }
}
