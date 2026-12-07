// COSMETIC DEBRIS (pooled): the chips a saw throws, the bark a falling trunk sheds, the grit and clods a blast or a
// crash kicks up, metal flakes off a torn wall. They are not Rapier bodies: each kind is one instanced mesh of small
// real pieces (the resource models' painted materials, so they are outlined and lit like everything else) flying on
// a cheap ballistic step with spin, bouncing off the ground and lying a moment before they shrink away. Every kind
// keeps at most CAP pieces in flight: a new spray takes the oldest slots, so a storm of debris never grows the cost.
//
//   chips.spray(kind, at, n, { dir?, speed?, spread?, up?, size?, life? })
import * as THREE from 'three';
import { Mesher } from '../world/resources3d/mesh';
import { worldMat } from '../world/resources3d/mats';
import type { V3 } from './world';

export type ChipKind = 'wood' | 'bark' | 'stone' | 'dirt' | 'metal';
/** pieces per kind in flight at once */
const CAP = 96;
interface Piece { x: number; y: number; z: number; vx: number; vy: number; vz: number; ax: number; ay: number; az: number; w: number; ang: number; s: number; t: number; life: number; rest: number }
export interface SprayOpts {
  /** the main direction (default straight up) and how far round it pieces scatter (0 a jet .. 1 everywhere) */
  dir?: V3; spread?: number;
  /** launch speed (m/s), extra upward speed */
  speed?: number; up?: number;
  /** size multiplier, seconds lying before they go */
  size?: number; life?: number;
}

// each kind: a few small pieces of its own material (resource3d painted tiles), one of them picked per instance mesh
function pieceGeo(kind: ChipKind, seed: number): { mat: string; geo: THREE.BufferGeometry } {
  const M = new Mesher(), r = mulberry(seed);
  const j = (a: number) => (r() - 0.5) * 2 * a;
  let mat = 'wood';
  if (kind === 'wood' || kind === 'bark' || kind === 'metal') {
    // a sliver: a flat, ragged eight-cornered plate
    const [hx, hy, hz] = kind === 'wood' ? [0.034, 0.005, 0.014] : kind === 'bark' ? [0.03, 0.008, 0.022] : [0.03, 0.003, 0.02];
    const pts: THREE.Vector3[] = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(new THREE.Vector3(sx * hx * (0.6 + r() * 0.5), sy * hy * (0.7 + r() * 0.5) + j(hy * 0.4), sz * hz * (0.5 + r() * 0.6) + sx * j(hz * 0.3)));
    mat = kind === 'wood' ? 'wood' : kind === 'bark' ? 'bark' : 'steel';
    M.hull(mat, pts);
  } else {
    mat = kind === 'stone' ? 'granite' : 'dirt';
    M.rock(mat, 0.026, 0.02, 0.024, seed, { n: 8, jag: 0.35 });
  }
  const parts = M.build();
  return parts[0] ?? { mat, geo: new THREE.BoxGeometry(0.04, 0.01, 0.02) };
}
function mulberry(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Pool {
  readonly mesh: THREE.InstancedMesh;
  private p: Piece[] = [];
  private next = 0;
  constructor(kind: ChipKind, parent: THREE.Object3D) {
    const { mat, geo } = pieceGeo(kind, 7 + kind.length * 13);
    this.mesh = new THREE.InstancedMesh(geo, worldMat(mat), CAP);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    this.mesh.name = 'chips:' + kind;
    parent.add(this.mesh);
  }
  add(q: Piece) {
    if (this.p.length < CAP) this.p.push(q);
    else { this.p[this.next] = q; this.next = (this.next + 1) % CAP; }
  }
  get n() { return this.p.length; }
  step(dt: number, gy: (x: number, z: number) => number) {
    const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i];
      q.t += dt;
      if (q.rest < 0) {
        q.vy -= 9.81 * dt;
        const k = 1 - Math.min(1, dt * 0.6); q.vx *= k; q.vz *= k;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.ang += q.w * dt;
        const g = gy(q.x, q.z) + 0.006 * q.s;
        if (q.y < g) {
          q.y = g;
          if (q.vy < -1.2) { q.vy *= -0.28; q.vx *= 0.55; q.vz *= 0.55; q.w *= 0.5; }
          else { q.rest = 0; q.vx = q.vy = q.vz = 0; q.w = 0; }
        }
        if (q.t > 6) q.rest = Math.max(q.rest, 0);
      } else q.rest += dt;
      if (q.rest > q.life + 0.6) { P[i] = P[P.length - 1]; P.pop(); if (this.next >= P.length) this.next = 0; }
    }
  }
  write() {
    const P = this.p, m = this.mesh;
    for (let i = 0; i < P.length; i++) {
      const q = P[i], shrink = q.rest > q.life ? Math.max(0.001, 1 - (q.rest - q.life) / 0.6) : 1;
      _ax.set(q.ax, q.ay, q.az); _q.setFromAxisAngle(_ax, q.ang);
      _m.compose(_p.set(q.x, q.y, q.z), _q, _s.setScalar(q.s * shrink));
      m.setMatrixAt(i, _m);
    }
    m.count = P.length;
    m.instanceMatrix.needsUpdate = true;
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3();

export class Chips {
  private pools = new Map<ChipKind, Pool>();
  constructor(readonly parent: THREE.Object3D, readonly gy: (x: number, z: number) => number) {}
  private pool(k: ChipKind) { let p = this.pools.get(k); if (!p) { p = new Pool(k, this.parent); this.pools.set(k, p); } return p; }
  /** throw n pieces of a kind from `at` */
  spray(kind: ChipKind, at: V3, n: number, o: SprayOpts = {}) {
    const pool = this.pool(kind), dir = _d.set(o.dir?.x ?? 0, o.dir?.y ?? 1, o.dir?.z ?? 0).normalize(), spread = o.spread ?? 0.5;
    const sp = o.speed ?? 3, up = o.up ?? 1, size = o.size ?? 1, life = o.life ?? 2.5;
    for (let i = 0; i < n; i++) {
      // a direction round `dir`, scattered by `spread`
      _t.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(spread * 1.6).add(dir).normalize();
      const v = sp * (0.45 + Math.random() * 0.75);
      const ax = Math.random() - 0.5, ay = Math.random() - 0.5, az = Math.random() - 0.5, al = Math.hypot(ax, ay, az) || 1;
      pool.add({
        x: at.x + (Math.random() - 0.5) * 0.08, y: at.y + (Math.random() - 0.5) * 0.08, z: at.z + (Math.random() - 0.5) * 0.08,
        vx: _t.x * v, vy: _t.y * v + up * (0.5 + Math.random()), vz: _t.z * v,
        ax: ax / al, ay: ay / al, az: az / al, w: (Math.random() - 0.5) * 30, ang: Math.random() * 6.28,
        s: size * (0.6 + Math.random() * 0.8), t: 0, life: life * (0.6 + Math.random() * 0.8), rest: -1,
      });
    }
  }
  /** pieces in flight or lying, all kinds */
  get count() { let n = 0; for (const p of this.pools.values()) n += p.n; return n; }
  update(dt: number) {
    for (const p of this.pools.values()) { if (dt > 0) p.step(dt, this.gy); p.write(); }
  }
  dispose() { for (const p of this.pools.values()) { p.mesh.removeFromParent(); p.mesh.dispose(); } this.pools.clear(); }
}
