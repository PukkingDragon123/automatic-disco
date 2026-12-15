// The shared creature skeleton (tools/blender/creatures/extant/anatomy.py BONES): 41 joints with identity rest rotations,
// so a pose is a local rotation per bone and the rest is just joint positions. Leg chains, IK and the small vector maths
// the motion system runs on, all in model space (+z forward, +y up, +x the animal's left).
import * as THREE from 'three';
import { BONES, PARENT } from './roster.gen';
import type { Family } from './roster.gen';

export const NB = BONES.length;
export const bi = (n: string) => (BONES as readonly string[]).indexOf(n);
export const BI = {
  root: bi('root'), hips: bi('hips'), spine1: bi('spine1'), spine2: bi('spine2'), chest: bi('chest'), head: bi('head'), jaw: bi('jaw'),
  eyeL: bi('eye_L'), eyeR: bi('eye_R'), crest: bi('crest'), sac: bi('sac'), mane: bi('mane'),
  neck: [1, 2, 3, 4, 5].map((i) => bi('neck' + i)), tail: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => bi('tail' + i)),
  thigh: [bi('thigh_L'), bi('thigh_R')], shin: [bi('shin_L'), bi('shin_R')], foot: [bi('foot_L'), bi('foot_R')], toe: [bi('toe_L'), bi('toe_R')],
  uarm: [bi('upperarm_L'), bi('upperarm_R')], farm: [bi('forearm_L'), bi('forearm_R')], hand: [bi('hand_L'), bi('hand_R')], finger: [bi('finger_L'), bi('finger_R')],
};
export { PARENT };

export const UP = new THREE.Vector3(0, 1, 0);
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

const _M0 = new THREE.Matrix4(), _M1 = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
function basis(d: THREE.Vector3, s: THREE.Vector3, M: THREE.Matrix4) {
  _x.copy(d).normalize();
  _z.copy(s).addScaledVector(_x, -s.dot(_x));
  if (_z.lengthSq() < 1e-10) _z.set(Math.abs(_x.y) < 0.9 ? 0 : 1, Math.abs(_x.y) < 0.9 ? 1 : 0, 0).cross(_x);
  _z.normalize();
  _y.crossVectors(_z, _x);
  return M.makeBasis(_x, _y, _z);
}
/** the rotation that takes direction d0 (side axis s0) onto d1 (side axis s1) */
export function aim(d0: THREE.Vector3, s0: THREE.Vector3, d1: THREE.Vector3, s1: THREE.Vector3, out: THREE.Quaternion) {
  basis(d0, s0, _M0); basis(d1, s1, _M1);
  return out.setFromRotationMatrix(_M1.multiply(_M0.transpose()));
}
/** a critically damped spring step (x, v) toward t at angular frequency w */
export function spr(s: { x: number; v: number }, t: number, w: number, dt: number) {
  s.v += (w * w * (t - s.x) - 2 * w * s.v) * dt; s.x += s.v * dt; return s.x;
}
export const S = (x = 0) => ({ x, v: 0 });

export interface LegDef {
  name: 'legHL' | 'legHR' | 'legFL' | 'legFR';
  /** upper, lower, foot (metatarsus / metacarpus), toe */
  b: [number, number, number, number];
  side: number; front: boolean; offset: number;
  /** rest directions of the four segments and the leg plane's side axis */
  d: THREE.Vector3[]; s0: THREE.Vector3; pole0: THREE.Vector3;
  /** rest pitch (down from horizontal) of the foot and toe segments; rest height of the ball above the ground */
  metaPitch: number; toePitch: number; pad: number;
  /** where the ball of the foot stands at rest (model space) */
  ball: THREE.Vector3;
}

/** rest joints, tips and girths of one body (a species or a hybrid) and its leg chains */
export class Rig {
  readonly rest: THREE.Vector3[]; readonly off: THREE.Vector3[]; readonly tip: THREE.Vector3[]; readonly rad: number[];
  readonly legs: LegDef[] = [];
  /** +1 when the _L bones lie on +x */
  readonly sideL: number;
  readonly hipH: number; readonly length: number; readonly legLen: number;
  constructor(pos: ArrayLike<number>[], tip: ArrayLike<number>[], rad: number[], readonly fam: Family) {
    this.rest = pos.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.tip = tip.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.rad = rad.slice();
    this.off = this.rest.map((p, i) => (PARENT[i] < 0 ? p.clone() : p.clone().sub(this.rest[PARENT[i]])));
    this.sideL = this.rest[BI.thigh[0]].x >= 0 ? 1 : -1;
    this.hipH = this.rest[BI.hips].y;
    let zmin = Infinity, zmax = -Infinity;
    for (const p of [...this.rest, ...this.tip]) { zmin = Math.min(zmin, p.z); zmax = Math.max(zmax, p.z); }
    this.length = zmax - zmin;
    const quad = fam !== 'theropod';
    const mk = (name: LegDef['name'], b: [number, number, number, number], side: number, front: boolean, offset: number) => {
      const R = this.rest, A = R[b[0]], K = R[b[1]], T = R[b[2]], Bl = R[b[3]], tp = this.tip[b[3]];
      const d = [K.clone().sub(A).normalize(), T.clone().sub(K).normalize(), Bl.clone().sub(T).normalize(), tp.clone().sub(Bl).normalize()];
      const u = T.clone().sub(A).normalize(), v = K.clone().sub(A); v.addScaledVector(u, -v.dot(u));
      if (v.lengthSq() < 1e-8) v.set(0, 0, front ? -1 : 1);
      v.normalize();
      const s0 = v.clone().cross(u).normalize();
      const pitch = (q: THREE.Vector3) => Math.atan2(-q.y, Math.hypot(q.x, q.z));
      this.legs.push({ name, b, side, front, offset, d, s0, pole0: v, metaPitch: pitch(d[2]), toePitch: pitch(d[3]), pad: Math.max(0.005, Bl.y), ball: Bl.clone() });
    };
    for (let s = 0; s < 2; s++) {
      const L = s === 0;
      mk(L === (this.sideL > 0) ? 'legHL' : 'legHR', [BI.thigh[s], BI.shin[s], BI.foot[s], BI.toe[s]], L ? this.sideL : -this.sideL, false, s * 0.5);
    }
    // name by side: _L is the animal's left whatever side of x it was modelled on
    this.legs[0].name = 'legHL'; this.legs[1].name = 'legHR';
    if (quad) {
      for (let s = 0; s < 2; s++) mk(s === 0 ? 'legFL' : 'legFR', [BI.uarm[s], BI.farm[s], BI.hand[s], BI.finger[s]], s === 0 ? this.sideL : -this.sideL, true, 0.25 + s * 0.5);
    }
    const h = this.legs[0];
    this.legLen = this.off[h.b[1]].length() + this.off[h.b[2]].length() + this.off[h.b[3]].length();
  }
}

const _u = new THREE.Vector3(), _v = new THREE.Vector3();
/** two-bone IK: hip A to target T with segment lengths l1, l2, the knee toward `pole`; writes the knee and the reached
 *  ankle and returns the leg plane's side axis */
export function ik2(A: THREE.Vector3, T: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, K: THREE.Vector3, Tr: THREE.Vector3, side: THREE.Vector3) {
  _u.copy(T).sub(A);
  let L = _u.length();
  if (L < 1e-6) { _u.set(0, -1, 0); L = 1e-6; } else _u.multiplyScalar(1 / L);
  L = clamp(L, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995);
  const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
  _v.copy(pole).addScaledVector(_u, -pole.dot(_u));
  if (_v.lengthSq() < 1e-10) _v.set(0, 0, 1).addScaledVector(_u, -_u.z);
  _v.normalize();
  K.copy(A).addScaledVector(_u, l1 * ca).addScaledVector(_v, l1 * sa);
  Tr.copy(A).addScaledVector(_u, L);
  return side.copy(_v).cross(_u).normalize();
}
