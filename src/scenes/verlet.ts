// LIGHT VERLET (src/scenes): hoses and cables that hang and swing. Each rope is a chain of points with fixed segment
// lengths (Jakobsen relaxation), gravity, air drag, a floor, and two ends that follow anchors (a moving arm drags its
// hose; a kick sets the whole span swinging). Drawn as one tube mesh per rope whose vertices are rewritten each frame
// (fixed topology, parallel-transport frames), textured with a pixel-art hose map, inked like the rest of the world.
// Fluid pulses run along a rope as glowing beads (the gene fluid on its way to the rig).
import * as THREE from 'three';
import { gbuf, F_EMIT } from '../gfx/gbuf';

export type Anchor = () => THREE.Vector3;
const SIDES = 6;
const _a = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();

/** a pixel hose map: rubber with ribs, a tint and a printed stripe (nearest filtered) */
function hoseTex(col: number, stripe: number): THREE.DataTexture {
  const W = 8, H = 32, d = new Uint8Array(W * H * 4), c = new THREE.Color(col), s = new THREE.Color(stripe);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const rib = y % 4 === 0 ? 0.62 : y % 4 === 1 ? 1.12 : 1;
    const shade = [0.55, 0.8, 1.05, 1.15, 1.0, 0.72, 0.6, 0.5][x];
    const st = x === 3 && y % 16 < 10;
    const k = rib * shade * (0.92 + ((x * 7 + y * 13) % 5) * 0.03);
    const cc = st ? s : c, i = (y * W + x) * 4;
    d[i] = Math.min(255, cc.r * 255 * k); d[i + 1] = Math.min(255, cc.g * 255 * k); d[i + 2] = Math.min(255, cc.b * 255 * k); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

export class Rope {
  readonly p: THREE.Vector3[]; readonly o: THREE.Vector3[];
  readonly mesh: THREE.Mesh; private geo: THREE.BufferGeometry;
  private beads: { u: number; v: number; m: THREE.Mesh }[] = [];
  private beadMat: THREE.MeshBasicMaterial; private beadGeo: THREE.BufferGeometry;
  seg: number;
  constructor(readonly a: Anchor, readonly b: Anchor | null, readonly n: number, length: number, readonly r = 0.035, col = 0x2a2c2a, stripe = 0xc8a040, readonly drag = 0.985) {
    const A = a(), B = b ? b() : A.clone().add(new THREE.Vector3(0, -length, 0));
    this.seg = length / n;
    this.p = []; this.o = [];
    for (let i = 0; i <= n; i++) { const q = A.clone().lerp(B, i / n); q.y -= Math.sin((i / n) * Math.PI) * length * 0.15; this.p.push(q); this.o.push(q.clone()); }
    // the tube: (n + 1) rings of SIDES + 1 vertices (the seam doubled for the uv)
    const R = n + 1, V = SIDES + 1, pos = new Float32Array(R * V * 3), nrm = new Float32Array(R * V * 3), uv = new Float32Array(R * V * 2), idx: number[] = [];
    for (let i = 0; i < R; i++) for (let j = 0; j < V; j++) { uv[(i * V + j) * 2] = j / SIDES; uv[(i * V + j) * 2 + 1] = (i * this.seg) / (r * 6); }
    for (let i = 0; i < n; i++) for (let j = 0; j < SIDES; j++) { const a0 = i * V + j, a1 = a0 + 1, b0 = a0 + V, b1 = b0 + 1; idx.push(a0, b0, a1, a1, b0, b1); }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = gbuf(new THREE.MeshLambertMaterial({ map: hoseTex(col, stripe) }), 1);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.beadGeo = new THREE.SphereGeometry(r * 1.35, 6, 4);
    this.beadMat = gbuf(new THREE.MeshBasicMaterial({ color: 0x8ff4d8, toneMapped: false }), F_EMIT);
    this.draw();
  }
  /** a sideways shove on the middle of the span (m/s) */
  kick(v: THREE.Vector3) { for (let i = 1; i < this.p.length - 1; i++) { const k = Math.sin((i / this.n) * Math.PI); this.o[i].addScaledVector(v, -k / 60); } }
  /** a pulse of fluid travelling a→b over `dur` s */
  pulse(col = 0x8ff4d8, dur = 1.2) {
    const m = new THREE.Mesh(this.beadGeo, col === 0x8ff4d8 ? this.beadMat : gbuf(new THREE.MeshBasicMaterial({ color: col, toneMapped: false }), F_EMIT));
    this.mesh.parent?.add(m); this.beads.push({ u: 0, v: 1 / dur, m });
  }
  step(dt: number) {
    const A = this.a(), B = this.b?.(), n = this.n, h = Math.min(dt, 1 / 30);
    this.p[0].copy(A); this.o[0].copy(A);
    for (let i = 1; i <= n; i++) {
      if (i === n && B) continue;
      const p = this.p[i], o = this.o[i];
      _a.subVectors(p, o).multiplyScalar(this.drag);
      o.copy(p); p.add(_a); p.y -= 9.8 * h * h;
      if (p.y < this.r) p.y = this.r;
    }
    if (B) { this.p[n].copy(B); this.o[n].copy(B); }
    for (let it = 0; it < 6; it++) for (let i = 0; i < n; i++) {
      const p = this.p[i], q = this.p[i + 1];
      _a.subVectors(q, p); const d = _a.length() || 1e-6, k = (d - this.seg) / d;
      const w0 = i === 0 ? 0 : 0.5, w1 = i + 1 === n && B ? 0 : 0.5, sum = w0 + w1 || 1;
      p.addScaledVector(_a, (k * w0) / sum); q.addScaledVector(_a, (-k * w1) / sum);
    }
    for (let i = this.beads.length - 1; i >= 0; i--) {
      const b = this.beads[i]; b.u += b.v * dt;
      if (b.u >= 1) { b.m.removeFromParent(); this.beads.splice(i, 1); continue; }
      const f = b.u * n, k = Math.min(n - 1, Math.floor(f));
      b.m.position.lerpVectors(this.p[k], this.p[k + 1], f - k); b.m.scale.setScalar(0.8 + Math.sin(b.u * 40) * 0.2);
    }
    this.draw();
  }
  private draw() {
    const pos = this.geo.attributes.position as THREE.BufferAttribute, nrm = this.geo.attributes.normal as THREE.BufferAttribute, V = SIDES + 1;
    _n.set(1, 0, 0);
    for (let i = 0; i <= this.n; i++) {
      const p = this.p[i];
      _t.subVectors(this.p[Math.min(this.n, i + 1)], this.p[Math.max(0, i - 1)]).normalize();
      // parallel transport: keep the normal perpendicular to the tangent
      _n.addScaledVector(_t, -_n.dot(_t)); if (_n.lengthSq() < 1e-6) _n.set(0, 0, 1).addScaledVector(_t, -_t.z); _n.normalize();
      _b.crossVectors(_t, _n);
      for (let j = 0; j < V; j++) {
        const ang = (j / SIDES) * Math.PI * 2, cx = Math.cos(ang), cy = Math.sin(ang);
        const nx = _n.x * cx + _b.x * cy, ny = _n.y * cx + _b.y * cy, nz = _n.z * cx + _b.z * cy, k = i * V + j;
        pos.setXYZ(k, p.x + nx * this.r, p.y + ny * this.r, p.z + nz * this.r); nrm.setXYZ(k, nx, ny, nz);
      }
    }
    pos.needsUpdate = true; nrm.needsUpdate = true;
    void _q;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.MeshLambertMaterial).map?.dispose(); (this.mesh.material as THREE.Material).dispose(); this.beadGeo.dispose(); for (const b of this.beads) b.m.removeFromParent(); }
}

/** a damped spring toward a goal (clamps, slosh, bobbing): x moves, v its speed */
export class Spring1 {
  x: number; v = 0; goal: number;
  constructor(x = 0, readonly k = 120, readonly c = 10) { this.x = x; this.goal = x; }
  step(dt: number) { const h = Math.min(dt, 1 / 30); this.v += (this.k * (this.goal - this.x) - this.c * this.v) * h; this.x += this.v * h; return this.x; }
}
