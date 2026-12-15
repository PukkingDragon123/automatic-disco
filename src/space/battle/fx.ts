// Battle particles (V9 juice, pixel art: hard square points, a few alpha steps): fire and sparks add light (and bloom),
// smoke and dust blend over. Sizes are in metres (the camera hangs a few hundred metres up). Explosions are a flash
// of fire, a spray of sparks, a slow smoke ball and an expanding shock ring; hits throw sparks off a hull or a ripple
// of blue off a shield; burning hulls trail smoke and embers; engines and missile motors leave short trails.
// CPU-simulated, no gravity (space): velocities only drag a little.
import * as THREE from 'three';
import { GN_DECL, gbuf, F_EMIT } from '../../gfx/gbuf';

const V = `attribute vec3 aCol; attribute float aSize; attribute float aA; uniform float uScale, uMax; varying vec3 vCol; varying float vA;
void main(){ vCol = aCol; vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, uMax); gl_Position = projectionMatrix * mv; }`;
const F_ALPHA = `varying vec3 vCol; varying float vA;
// smoke and dust as pixel art: a round puff whose cover is dithered on the SCREEN's pixels (4 x 4 Bayer), so a big
// near puff frays at its edge pixel by pixel instead of breaking into a sprite-sized 8 x 8 grid of blocks
float b2(vec2 v) { return mod(2.0 * v.x + 3.0 * v.y, 4.0); }
float bayer4(vec2 p) { vec2 q = mod(floor(p), 4.0); return (4.0 * b2(mod(q, 2.0)) + b2(floor(q / 2.0)) + 0.5) / 16.0; }
void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0; if (r > 1.0) discard;
  float a = vA * 0.72 * (1.0 - r * r * 0.9); if (a < bayer4(gl_FragCoord.xy) * 0.95) discard;
  float sh = floor((1.08 - r * 0.3 - q.y * 0.25) * 4.0 + 0.5) / 4.0;
  gl_FragColor = vec4(vCol * sh, 0.62); gNormal = vec4(0.0); }`;
const F_ADD = `varying vec3 vCol; varying float vA;
void main(){ vec2 d = abs(gl_PointCoord - 0.5); float r = max(d.x, d.y); if (r > 0.5) discard; float a = floor(vA * 4.0 + 0.5) / 4.0 * (r < 0.2 ? 1.0 : 0.3); gl_FragColor = vec4(vCol * a * 1.5, 0.0); gNormal = vec4(0.0); }`;

class Pool {
  readonly pts: THREE.Points;
  private n = 0;
  private P: Float32Array; private Vv: Float32Array; private C: Float32Array; private S: Float32Array; private A: Float32Array;
  private life: Float32Array; private age: Float32Array; private drag: Float32Array; private grow: Float32Array; private s0: Float32Array;
  private geo = new THREE.BufferGeometry();
  readonly u = { uScale: { value: 1100 }, uMax: { value: 72 } };
  constructor(readonly cap: number, additive: boolean) {
    // a block's on-screen cap: fire and sparks stay small pixel squares, smoke may spread wider (and thins)
    this.u.uMax.value = additive ? 18 : 34;
    this.P = new Float32Array(cap * 3); this.Vv = new Float32Array(cap * 3); this.C = new Float32Array(cap * 3);
    this.S = new Float32Array(cap); this.A = new Float32Array(cap); this.life = new Float32Array(cap); this.age = new Float32Array(cap);
    this.drag = new Float32Array(cap); this.grow = new Float32Array(cap); this.s0 = new Float32Array(cap);
    const g = this.geo;
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.C, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.S, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.A, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: GN_DECL + (additive ? F_ADD : F_ALPHA), uniforms: this.u, transparent: true, depthWrite: false });
    if (additive) Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    (m as unknown as { __gb: boolean }).__gb = true;
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 7 : 6;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, col: THREE.Color, size: number, life: number, drag = 0.6, grow = 0) {
    let i: number;
    if (this.n < this.cap) i = this.n++;
    else i = Math.floor(Math.random() * this.cap);
    this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z;
    this.Vv[i * 3] = vx; this.Vv[i * 3 + 1] = vy; this.Vv[i * 3 + 2] = vz;
    this.C[i * 3] = col.r; this.C[i * 3 + 1] = col.g; this.C[i * 3 + 2] = col.b;
    this.S[i] = size; this.s0[i] = size; this.A[i] = 1; this.life[i] = life; this.age[i] = 0; this.drag[i] = drag; this.grow[i] = grow;
  }
  update(dt: number) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      const age = this.age[i] + dt; if (age >= this.life[i]) continue;
      const k = age / this.life[i], i3 = i * 3, dk = Math.exp(-this.drag[i] * dt);
      const vx = this.Vv[i3] * dk, vy = this.Vv[i3 + 1] * dk, vz = this.Vv[i3 + 2] * dk;
      const o = w * 3;
      this.P[o] = this.P[i3] + vx * dt; this.P[o + 1] = this.P[i3 + 1] + vy * dt; this.P[o + 2] = this.P[i3 + 2] + vz * dt;
      this.Vv[o] = vx; this.Vv[o + 1] = vy; this.Vv[o + 2] = vz;
      this.C[o] = this.C[i3]; this.C[o + 1] = this.C[i3 + 1]; this.C[o + 2] = this.C[i3 + 2];
      this.life[w] = this.life[i]; this.age[w] = age; this.drag[w] = this.drag[i]; this.grow[w] = this.grow[i]; this.s0[w] = this.s0[i];
      this.S[w] = this.s0[i] * (1 + this.grow[i] * k);
      this.A[w] = k < 0.12 ? 1 : 1 - (k - 0.12) / 0.88;
      w++;
    }
    this.n = w;
    const g = this.geo; g.setDrawRange(0, w);
    for (const a of ['position', 'aCol', 'aSize', 'aA']) (g.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
  }
  get live() { return this.n; }
  dispose() { this.geo.dispose(); (this.pts.material as THREE.Material).dispose(); }
}

const FIRE = [0xfff4d0, 0xffd27a, 0xffa040, 0xff6a2a, 0xd8401a];
const SPARK = [0xfff4d0, 0xffe2a0, 0xffb02a];
const SMOKE = [0x3a3c40, 0x2c2e32, 0x4a4844, 0x26282a];
const SHIELD = [0x9af8ff, 0x62e8d8, 0x4ab8ff];
const _c = new THREE.Color();
const r = (a: number) => (Math.random() - 0.5) * 2 * a;
const pickc = (a: number[]) => _c.setHex(a[Math.floor(Math.random() * a.length)]);

/** a shock ring: a flat additive annulus that grows and fades */
class Rings {
  readonly group = new THREE.Group();
  private list: { m: THREE.Mesh; t: number; life: number; r: number }[] = [];
  private geo = new THREE.RingGeometry(0.82, 1, 48, 1).rotateX(-Math.PI / 2);
  add(x: number, y: number, z: number, radius: number, col: number, life = 0.7) {
    const mat = gbuf(new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }), F_EMIT);
    const m = new THREE.Mesh(this.geo, mat); m.position.set(x, y, z); m.renderOrder = 7;
    this.group.add(m); this.list.push({ m, t: 0, life, r: radius });
  }
  update(dt: number) {
    for (const q of this.list) {
      q.t += dt; const k = q.t / q.life;
      q.m.scale.setScalar(0.2 * q.r + q.r * (1 - Math.pow(1 - Math.min(1, k), 3)));
      (q.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k) * 0.85;
    }
    for (const q of this.list.filter((x) => x.t >= x.life)) { this.group.remove(q.m); (q.m.material as THREE.Material).dispose(); }
    this.list = this.list.filter((x) => x.t < x.life);
  }
  dispose() { for (const q of this.list) (q.m.material as THREE.Material).dispose(); this.geo.dispose(); }
}

export class BattleFx {
  readonly group = new THREE.Group();
  private hot = new Pool(2600, true);
  private soft = new Pool(1600, false);
  private rings = new Rings();
  constructor() { this.group.add(this.soft.pts, this.hot.pts, this.rings.group); }
  /** keep the point sizes true to metres at this viewport height and field of view */
  scale(h: number, fov: number) { const s = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)); this.hot.u.uScale.value = s; this.soft.u.uScale.value = s; }

  // (explosion blocks were cut about 40 % so the target ship stays readable through its own blast, MERIDIAN QA)
  boom(x: number, y: number, z: number, size: number, vx = 0, vz = 0) {
    const n = Math.round(44 * size);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = r(0.8), sp = (6 + Math.random() * 26) * Math.sqrt(size);
      this.hot.add(x + r(2), y + r(2), z + r(2), vx + Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, vz + Math.sin(a) * Math.cos(e) * sp, pickc(FIRE), (0.7 + Math.random() * 1.0) * Math.sqrt(size), 0.4 + Math.random() * 0.7, 1.8, 0.3);
    }
    for (let i = 0; i < n * 0.6; i++) {
      const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 70;
      this.hot.add(x, y, z, vx + Math.cos(a) * sp, r(20), vz + Math.sin(a) * sp, pickc(SPARK), 0.9 + Math.random() * 0.8, 0.6 + Math.random() * 1.1, 0.7);
    }
    for (let i = 0; i < n * 0.35; i++) {
      const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 10;
      this.soft.add(x + r(3), y + r(3), z + r(3), vx * 0.6 + Math.cos(a) * sp, r(4), vz * 0.6 + Math.sin(a) * sp, pickc(SMOKE), (1.4 + Math.random() * 1.4) * Math.sqrt(size), 2 + Math.random() * 2.4, 0.35, 1.1);
    }
    this.rings.add(x, y, z, 16 * size, 0xffb060, 0.55);
    this.rings.add(x, y, z, 9 * size, 0xfff4d0, 0.3);
  }
  /** a hit: sparks thrown back along the shot (hull) or a blue ripple (shield) */
  hit(x: number, y: number, z: number, dx: number, dz: number, shield: boolean, heavy: boolean) {
    const n = heavy ? 18 : 7;
    for (let i = 0; i < n; i++) {
      const sp = 10 + Math.random() * (heavy ? 40 : 24);
      this.hot.add(x, y, z, -dx * sp + r(12), r(10), -dz * sp + r(12), pickc(shield ? SHIELD : SPARK), shield ? 1.2 : 0.8 + Math.random() * 0.6, 0.25 + Math.random() * 0.35, 1.2);
    }
    if (!shield && heavy) for (let i = 0; i < 4; i++) this.soft.add(x, y, z, r(4) - dx * 3, r(3), r(4) - dz * 3, pickc(SMOKE), 2.5, 1.4 + Math.random(), 0.5, 1.2);
    if (shield && heavy) this.rings.add(x, y, z, 6, 0x62e8d8, 0.3);
  }
  /** the muzzle: a flash and a puff */
  muzzle(x: number, y: number, z: number, a: number, heavy: boolean) {
    const fx = Math.sin(a), fz = Math.cos(a);
    for (let i = 0; i < (heavy ? 7 : 3); i++) { const sp = 12 + Math.random() * 20; this.hot.add(x, y, z, fx * sp + r(5), r(3), fz * sp + r(5), pickc(FIRE), heavy ? 2.4 : 1.3, 0.1 + Math.random() * 0.1, 3); }
    if (heavy) this.soft.add(x, y, z, fx * 6, 0, fz * 6, pickc(SMOKE), 2.2, 0.9, 1, 1.4);
  }
  /** a motor's trail (missiles) */
  trail(x: number, y: number, z: number, vx: number, vz: number) {
    this.hot.add(x + r(0.3), y, z + r(0.3), vx * 0.1 + r(1.5), r(1), vz * 0.1 + r(1.5), pickc(FIRE), 1.1, 0.18 + Math.random() * 0.1, 2);
    if (Math.random() < 0.7) this.soft.add(x, y, z, r(1.5), r(1), r(1.5), _c.setHex(0x8a8a88), 1.2, 1.1 + Math.random() * 0.8, 0.4, 2.2);
  }
  /** a burning hull: smoke and embers from the wound */
  burn(x: number, y: number, z: number, vx: number, vz: number, k: number) {
    if (Math.random() < k) this.soft.add(x + r(2), y + r(1), z + r(2), vx * 0.5 + r(2), 1 + Math.random() * 2, vz * 0.5 + r(2), pickc(SMOKE), 2 + Math.random() * 2, 1.5 + Math.random() * 1.5, 0.4, 1.6);
    if (Math.random() < k * 0.6) this.hot.add(x + r(1.5), y + r(1), z + r(1.5), vx * 0.5 + r(4), r(4), vz * 0.5 + r(4), pickc(FIRE), 1 + Math.random(), 0.3 + Math.random() * 0.3, 1.2);
  }
  /** a part torn away: a ring of sparks and a gout of venting gas */
  tear(x: number, y: number, z: number) {
    for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, sp = 10 + Math.random() * 30; this.hot.add(x, y, z, Math.cos(a) * sp, r(10), Math.sin(a) * sp, pickc(SPARK), 1, 0.4 + Math.random() * 0.5, 1); }
    for (let i = 0; i < 8; i++) this.soft.add(x, y, z, r(8), r(4), r(8), _c.setHex(0xb8bcc0), 2, 0.8 + Math.random() * 0.6, 1, 2.2);
  }
  /** the tractor's sparkle along the beam */
  beam(x: number, y: number, z: number) { this.hot.add(x + r(0.6), y + r(0.6), z + r(0.6), r(1), r(1), r(1), pickc(SHIELD), 0.7, 0.3, 1); }
  update(dt: number) { this.hot.update(dt); this.soft.update(dt); this.rings.update(dt); }
  dispose() { this.hot.dispose(); this.soft.dispose(); this.rings.dispose(); }
}
