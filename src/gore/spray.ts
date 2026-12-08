// GORE · DROPLETS. Blood thrown from a wound flies as real droplets: ballistic, stretched along their speed, shaded
// as tiny wet beads (lit by the sun and the sky, a specular glint), from a fine mist to heavy gouts. Each one that
// reaches the ground (or a wall: one ray per heavy drop against the physics world's walls and trunks) lands there as a
// decal: a speck, a directional splash along its travel, or for a heavy gout a small pool. Pooled (CAP), no garbage.
import * as THREE from 'three';
import { GN_DECL } from '../gfx/gbuf';
import { goreLevel, type Fluid } from './fluids';

export const CAP = 900;
export interface Land { p: THREE.Vector3; v: THREE.Vector3; size: number; f: Fluid; wall: THREE.Vector3 | null }

const VS = /* glsl */`
attribute vec3 iPos; attribute vec3 iVel; attribute float iSize; attribute vec3 iCol;
varying vec2 vUv; varying vec3 vCol; varying float vStr;
void main() {
  vUv = uv; vCol = iCol;
  vec3 camP = cameraPosition, view = normalize(iPos - camP);
  float sp = length(iVel);
  vec3 A = sp > 0.3 ? iVel / sp : normalize(cross(view, vec3(1.0, 0.0, 0.0)));
  vec3 B = normalize(cross(A, view));
  float len = iSize + min(sp * 0.012, iSize * 3.5);
  vStr = len / iSize;
  vec3 p = iPos + A * (uv.x - 0.5) * len + B * (uv.y - 0.5) * iSize;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FS = /* glsl */`
${GN_DECL}
uniform vec3 uSunDir, uSunCol, uAmb;
varying vec2 vUv; varying vec3 vCol; varying float vStr;
void main() {
  // a bead: an ellipse with a rounded body (a fake sphere normal across it)
  vec2 q = vUv * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  vec3 n = normalize(vec3(q.x, q.y, sqrt(max(0.0, 1.0 - r2)) + 0.2));
  // blood is near black in the body of a drop (thick, absorbing), its own red only toward the thin rim, and a hard
  // pin of light where the sun catches it; the light is the sun's colour, never brighter than the fluid itself
  vec3 sc = uSunCol / max(1.0, max(uSunCol.r, max(uSunCol.g, uSunCol.b)));
  vec3 am = uAmb / max(1.0, max(uAmb.r, max(uAmb.g, uAmb.b)));
  float lam = max(0.0, dot(n, normalize(uSunDir)));
  float body = mix(0.35, 1.0, smoothstep(0.35, 1.0, r2));
  vec3 c = vCol * body * (am * 0.45 + sc * lam * 0.55);
  float glint = pow(max(0.0, dot(n, normalize(vec3(-0.35, 0.45, 0.82)))), 40.0);
  gl_FragColor = vec4(c + sc * glint * 0.45, 1.0);
  gNormal = vec4(0.0);
}`;

export class Spray {
  readonly mesh: THREE.Mesh;
  private P = new Float32Array(CAP * 3); private V = new Float32Array(CAP * 3); private Sz = new Float32Array(CAP);
  private T = new Float32Array(CAP); private L = new Float32Array(CAP);
  private F: (Fluid | null)[] = new Array(CAP).fill(null);
  /** a heavy drop's wall hit: the point, its normal, the time it gets there */
  private W: ({ p: THREE.Vector3; n: THREE.Vector3; t: number } | null)[] = new Array(CAP).fill(null);
  private n = 0;
  private iPos: THREE.InstancedBufferAttribute; private iVel: THREE.InstancedBufferAttribute; private iSize: THREE.InstancedBufferAttribute; private iCol: THREE.InstancedBufferAttribute;
  readonly U = { uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.5, 0.5, 0.5) } };
  private geo: THREE.InstancedBufferGeometry;
  /** where a drop lands (the gore layer lays the decal) */
  onLand: ((l: Land) => void) | null = null;
  /** the wall a heavy drop would hit (the physics world's ray), or null */
  wallRay: ((p: THREE.Vector3, v: THREE.Vector3, max: number) => { p: THREE.Vector3; n: THREE.Vector3; dist: number } | null) | null = null;
  constructor(parent: THREE.Object3D, readonly ground: (x: number, z: number) => number) {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'));
    const mk = (k: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.iPos = mk(3); this.iVel = mk(3); this.iSize = mk(1); this.iCol = mk(3);
    g.setAttribute('iPos', this.iPos); g.setAttribute('iVel', this.iVel); g.setAttribute('iSize', this.iSize); g.setAttribute('iCol', this.iCol);
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.U, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.name = 'gore-spray';
    parent.add(this.mesh);
  }
  get live() { return this.n; }
  /** one droplet: position, velocity, size (m), fluid, life (s) */
  emit(px: number, py: number, pz: number, vx: number, vy: number, vz: number, size: number, f: Fluid, life = 3) {
    // gore off: no drop from anywhere (an ability's squirt, a piece's drip, a late fountain)
    if (goreLevel() === 'off') return;
    let i = this.n;
    if (i >= CAP) { i = Math.floor(Math.random() * CAP); } else this.n++;
    this.P[i * 3] = px; this.P[i * 3 + 1] = py; this.P[i * 3 + 2] = pz;
    this.V[i * 3] = vx; this.V[i * 3 + 1] = vy; this.V[i * 3 + 2] = vz;
    this.Sz[i] = size; this.T[i] = 0; this.L[i] = life; this.F[i] = f; this.W[i] = null;
    // a heavy drop thrown fast may meet a wall first
    const sp = Math.hypot(vx, vy, vz);
    if (this.wallRay && size > 0.014 && sp > 2) {
      const h = this.wallRay(_p.set(px, py, pz), _v.set(vx, vy * 0.6, vz), Math.min(6, sp * 0.7));
      if (h && Math.abs(h.n.y) < 0.7) this.W[i] = { p: h.p.clone(), n: h.n.clone(), t: h.dist / Math.max(0.5, Math.hypot(vx, vz)) };
    }
  }
  /** a cone of drops along (dx, dy, dz): n of them, speed, cone width, sizes */
  cone(p: THREE.Vector3, d: THREE.Vector3, n: number, f: Fluid, o: { speed?: number; cone?: number; size?: number; jitter?: number; life?: number } = {}) {
    const sp = o.speed ?? 3, cn = o.cone ?? 0.5, sz = o.size ?? 0.02;
    for (let k = 0; k < n; k++) {
      _a.set(d.x + (Math.random() - 0.5) * cn * 2, d.y + (Math.random() - 0.5) * cn * 2, d.z + (Math.random() - 0.5) * cn * 2).normalize();
      const s = sp * (0.35 + Math.random() * 0.9), size = sz * (0.35 + Math.random() ** 2 * 1.6);
      this.emit(p.x + (Math.random() - 0.5) * (o.jitter ?? 0.04), p.y + (Math.random() - 0.5) * (o.jitter ?? 0.04), p.z + (Math.random() - 0.5) * (o.jitter ?? 0.04), _a.x * s, _a.y * s, _a.z * s, size, f, o.life ?? 3);
    }
  }
  private kill(i: number) {
    const j = --this.n;
    if (i !== j) {
      for (let k = 0; k < 3; k++) { this.P[i * 3 + k] = this.P[j * 3 + k]; this.V[i * 3 + k] = this.V[j * 3 + k]; }
      this.Sz[i] = this.Sz[j]; this.T[i] = this.T[j]; this.L[i] = this.L[j]; this.F[i] = this.F[j]; this.W[i] = this.W[j];
    }
    this.F[j] = null; this.W[j] = null;
  }
  update(dt: number, sun?: { dir: THREE.Vector3; col: THREE.Color; amb: THREE.Color }) {
    if (sun) { this.U.uSunDir.value.copy(sun.dir); this.U.uSunCol.value.copy(sun.col); this.U.uAmb.value.copy(sun.amb); }
    if (dt > 0) for (let i = this.n - 1; i >= 0; i--) {
      const o = i * 3;
      this.T[i] += dt;
      const drag = Math.exp(-dt * (this.Sz[i] < 0.012 ? 2.4 : 0.35));
      this.V[o] *= drag; this.V[o + 2] *= drag; this.V[o + 1] = this.V[o + 1] * drag - 9.8 * dt;
      this.P[o] += this.V[o] * dt; this.P[o + 1] += this.V[o + 1] * dt; this.P[o + 2] += this.V[o + 2] * dt;
      const w = this.W[i];
      if (w && this.T[i] >= w.t) {
        this.onLand?.({ p: w.p, v: _v.set(this.V[o], this.V[o + 1], this.V[o + 2]), size: this.Sz[i], f: this.F[i]!, wall: w.n });
        this.kill(i); continue;
      }
      const gy = this.ground(this.P[o], this.P[o + 2]);
      if (this.P[o + 1] <= gy) {
        // the mist settles unseen; anything bigger marks where it fell
        if (this.Sz[i] >= 0.008) this.onLand?.({ p: _p.set(this.P[o], gy, this.P[o + 2]), v: _v.set(this.V[o], this.V[o + 1], this.V[o + 2]), size: this.Sz[i], f: this.F[i]!, wall: null });
        this.kill(i); continue;
      }
      if (this.T[i] > this.L[i]) this.kill(i);
    }
    const c = new THREE.Color();
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      this.iPos.setXYZ(i, this.P[o], this.P[o + 1], this.P[o + 2]);
      this.iVel.setXYZ(i, this.V[o], this.V[o + 1], this.V[o + 2]);
      this.iSize.setX(i, this.Sz[i]);
      const f = this.F[i]!; c.setHex(this.Sz[i] < 0.012 ? f.mist : f.wet);
      this.iCol.setXYZ(i, c.r, c.g, c.b);
    }
    this.geo.instanceCount = this.n;
    if (this.n) { this.iPos.needsUpdate = true; this.iVel.needsUpdate = true; this.iSize.needsUpdate = true; this.iCol.needsUpdate = true; }
  }
  clear() { this.n = 0; this.geo.instanceCount = 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _a = new THREE.Vector3();
