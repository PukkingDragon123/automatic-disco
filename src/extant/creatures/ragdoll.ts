// The body as physics (Rapier, the pattern of src/combat/ragdoll.ts): capsules on the skeleton's segments, ball joints
// between them, a heightfield patch of the ground under it, each body in a small world of its own. Active ragdoll: a
// hit lands as a real impulse on the segment it struck, the segments are servoed back toward the animated pose (the
// pelvis absolutely, the rest joint by joint) with a strength that drops on the hit and recovers, and the animation
// takes over again. Death: the servos fade to a weak pull toward a limp pose and gravity has it; once it lies still the
// pose is kept and the world freed.
import * as THREE from 'three';
import type * as RAPIER from '@dimforge/rapier3d-compat';
import type { Rapier } from '../../physics/rapier';
import { BI, NB, type Rig } from './rig';

interface Seg { name: string; bones: number[]; end: number; parent: number; r: number }
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _Y = new THREE.Vector3(0, 1, 0);

/** the segments of a skeleton (one capsule each); the first bone of a segment is the one it drives */
export function segments(rig: Rig): Seg[] {
  const S: Seg[] = [], add = (name: string, bones: number[], end: number, parent: string, r: number) => { S.push({ name, bones, end, parent: S.findIndex((s) => s.name === parent), r }); };
  const R = rig.rad, N = BI.neck, T = BI.tail;
  add('pelvis', [BI.hips, BI.spine1], BI.spine2, '', R[BI.hips] * 0.85);
  add('chest', [BI.spine2, BI.chest, BI.mane], N[0], 'pelvis', R[BI.chest] * 0.85);
  add('neckA', [N[0], N[1]], N[2], 'chest', R[N[0]] * 0.8);
  add('neckB', [N[2], N[3], N[4], BI.sac], BI.head, 'neckA', R[N[2]] * 0.8);
  add('head', [BI.head, BI.jaw, BI.eyeL, BI.eyeR, BI.crest], -1, 'neckB', R[BI.head] * 0.7);
  add('tailA', [T[0], T[1]], T[2], 'pelvis', R[T[0]] * 0.8);
  add('tailB', [T[2], T[3], T[4]], T[5], 'tailA', R[T[2]] * 0.8);
  add('tailC', [T[5], T[6], T[7]], -1, 'tailB', R[T[5]] * 0.75);
  for (let s = 0; s < 2; s++) {
    const sd = s ? 'R' : 'L';
    add('thigh' + sd, [BI.thigh[s]], BI.shin[s], 'pelvis', R[BI.thigh[s]] * 0.8);
    add('shin' + sd, [BI.shin[s]], BI.foot[s], 'thigh' + sd, R[BI.shin[s]] * 0.8);
    add('foot' + sd, [BI.foot[s], BI.toe[s]], -1, 'shin' + sd, R[BI.foot[s]] * 0.9);
    if (rig.fam === 'theropod') add('arm' + sd, [BI.uarm[s], BI.farm[s], BI.hand[s], BI.finger[s]], -1, 'chest', R[BI.uarm[s]] * 0.7);
    else {
      add('uarm' + sd, [BI.uarm[s]], BI.farm[s], 'chest', R[BI.uarm[s]] * 0.8);
      add('farm' + sd, [BI.farm[s]], BI.hand[s], 'uarm' + sd, R[BI.farm[s]] * 0.8);
      add('hand' + sd, [BI.hand[s], BI.finger[s]], -1, 'farm' + sd, R[BI.hand[s]] * 0.9);
    }
  }
  return S;
}
/** the segment a hit region lands on */
export function segOfRegion(segs: Seg[], region: string): number {
  const m: Record<string, string> = { head: 'head', neck: 'neckB', torso: 'chest', tail: 'tailB', legHL: 'thighL', legHR: 'thighR', legFL: 'uarmL', legFR: 'uarmR' };
  const i = segs.findIndex((s) => s.name === (m[region] ?? 'chest'));
  return i >= 0 ? i : 1;
}

/** the animated pose, in the world (what the servos follow) */
export interface PoseSrc { gq: THREE.Quaternion[]; gp: THREE.Vector3[]; gs: Float32Array }

export class Rag {
  readonly world: RAPIER.World;
  readonly bodies: RAPIER.RigidBody[] = [];
  readonly segs: Seg[];
  /** each driver bone's world rotation when the bodies were made (the bodies start unrotated) */
  private qw0: THREE.Quaternion[] = [];
  /** the hips joint from the pelvis body's centre, at the start */
  private hipOff = new THREE.Vector3();
  /** influence on the drawn pose (0..1), servo strengths */
  w = 1; sAbs = 0.8; sRel = 0.85;
  t = 0; quiet = 0; settled = false; private acc = 0;
  /** the pose the physics gives (model space): world rotations of the driver bones, the hips joint */
  readonly outQ: THREE.Quaternion[] = Array.from({ length: NB }, () => new THREE.Quaternion());
  readonly driver = new Int16Array(NB).fill(-1);
  readonly outHip = new THREE.Vector3();
  constructor(readonly R: Rapier, rig: Rig, P: PoseSrc, inner: THREE.Object3D, mass: number, ground: (x: number, z: number) => number, readonly dead: boolean) {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    this.segs = segments(rig);
    const M = inner.matrixWorld, sc = inner.scale.x, Qi = inner.getWorldQuaternion(new THREE.Quaternion());
    // the ground under it
    const cen = _a.setFromMatrixPosition(M), Lw = rig.length * sc, N = 14, Sz = Lw * 3 + 2, V = N + 1, H = new Float32Array(V * V), cell = Sz / N;
    for (let X = 0; X <= N; X++) for (let Z = 0; Z <= N; Z++) H[X * V + Z] = ground(cen.x - Sz / 2 + X * cell, cen.z - Sz / 2 + Z * cell);
    this.world.createCollider(R.ColliderDesc.heightfield(N, N, H, { x: Sz, y: 1, z: Sz }).setTranslation(cen.x, 0, cen.z)
      .setFriction(0.9).setCollisionGroups(0x00010002).setSolverGroups(0x00010002));
    // the capsules, unrotated bodies with rotated shapes
    const ends: THREE.Vector3[][] = [];
    let vol = 0;
    const geo = this.segs.map((s) => {
      const A = this.wp(P, s.bones[0], M), B = s.end >= 0 ? this.wp(P, s.end, M) : this.wtip(P, rig, s.bones[s.bones.length - 1], M);
      const r = Math.max(0.01, s.r * sc), L = A.distanceTo(B), hh = Math.max(0.005, L / 2 - r * 0.6);
      vol += Math.PI * r * r * (2 * hh + (4 / 3) * r);
      ends.push([A, B]);
      return { A, B, r, hh };
    });
    const dens = mass / Math.max(1e-6, vol);
    this.segs.forEach((s, i) => {
      const { A, B, r, hh } = geo[i], mid = A.clone().add(B).multiplyScalar(0.5);
      const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(mid.x, mid.y, mid.z).setLinearDamping(0.15).setAngularDamping(1.2));
      _q.setFromUnitVectors(_Y, _b.copy(B).sub(A).normalize());
      this.world.createCollider(R.ColliderDesc.capsule(hh, r).setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w }).setDensity(dens).setFriction(0.85)
        .setCollisionGroups(0x00020001).setSolverGroups(0x00020001), rb);
      this.bodies.push(rb);
      this.qw0.push(Qi.clone().multiply(P.gq[s.bones[0]]));
      this.driver[s.bones[0]] = i;
      if (s.parent >= 0) {
        const pb = this.bodies[s.parent], pc = pb.translation();
        const a1 = { x: A.x - pc.x, y: A.y - pc.y, z: A.z - pc.z }, a2 = { x: A.x - mid.x, y: A.y - mid.y, z: A.z - mid.z };
        this.world.createImpulseJoint(R.JointData.spherical(a1, a2), pb, rb, true);
      }
      if (i === 0) this.hipOff.copy(A).sub(mid);
    });
    if (dead) { this.sAbs = 0; this.sRel = 0.5; }
  }
  private wp(P: PoseSrc, b: number, M: THREE.Matrix4) { return P.gp[b].clone().applyMatrix4(M); }
  private wtip(P: PoseSrc, rig: Rig, b: number, M: THREE.Matrix4) {
    return _c.copy(rig.tip[b]).sub(rig.rest[b]).multiplyScalar(P.gs[b]).applyQuaternion(P.gq[b]).add(P.gp[b]).clone().applyMatrix4(M);
  }
  /** a blow at a world point on a segment: the segment takes `dv` m/s along `dir` (a quarter of it reaches the pelvis) */
  hit(seg: number, point: THREE.Vector3, dir: THREE.Vector3, dv: number) {
    const rb = this.bodies[seg]; if (!rb) return;
    const j = dv * rb.mass();
    rb.applyImpulseAtPoint({ x: dir.x * j, y: dir.y * j, z: dir.z * j }, { x: point.x, y: point.y, z: point.z }, true);
    const pel = this.bodies[0]; if (pel !== rb) { const k = dv * 0.25 * pel.mass(); pel.applyImpulse({ x: dir.x * k, y: dir.y * k, z: dir.z * k }, true); }
    if (!this.dead) { this.sAbs = 0.08; this.sRel = 0.12; this.t = 0; this.w = 1; }
  }
  /** one frame: servo toward the animated pose, step, read the pose back */
  step(dt: number, P: PoseSrc, inner: THREE.Object3D, rig: Rig) {
    this.t += dt;
    if (this.dead) { this.sRel = Math.max(0.05, 0.5 - this.t * 0.8); this.sAbs = 0; }
    else {
      this.sAbs = Math.min(0.8, this.sAbs + dt * 1.6); this.sRel = Math.min(0.85, this.sRel + dt * 1.6);
      this.w = this.t < 0.55 ? 1 : Math.max(0, 1 - (this.t - 0.55) / 0.4);
    }
    const M = inner.matrixWorld, Qi = inner.getWorldQuaternion(_q3);
    this.acc += Math.min(dt, 0.1);
    let steps = 0;
    while (this.acc >= 1 / 60 && steps < 4) {
      this.servo(P, M, Qi, rig);
      this.world.step();
      this.acc -= 1 / 60; steps++;
    }
    if (steps === 4) this.acc = 0;
    // read back
    const Qinv = _q2.copy(Qi).invert(), Minv = new THREE.Matrix4().copy(M).invert();
    let moving = false;
    this.segs.forEach((s, i) => {
      const rb = this.bodies[i], r = rb.rotation();
      _q.set(r.x, r.y, r.z, r.w);
      this.outQ[s.bones[0]].copy(Qinv).multiply(_q).multiply(this.qw0[i]);
      const v = rb.linvel(), a = rb.angvel();
      if (v.x * v.x + v.y * v.y + v.z * v.z > 0.01 || a.x * a.x + a.y * a.y + a.z * a.z > 0.1) moving = true;
    });
    const pr = this.bodies[0].translation(), pq = this.bodies[0].rotation();
    _q.set(pq.x, pq.y, pq.z, pq.w);
    this.outHip.copy(this.hipOff).applyQuaternion(_q).add(_a.set(pr.x, pr.y, pr.z)).applyMatrix4(Minv);
    if (this.dead) { this.quiet = moving ? 0 : this.quiet + dt; if (this.quiet > 0.7 || this.t > 8) this.settled = true; }
  }
  private servo(P: PoseSrc, M: THREE.Matrix4, Qi: THREE.Quaternion, rig: Rig) {
    const tau = 1 / 12;
    this.segs.forEach((s, i) => {
      const rb = this.bodies[i];
      // the animated body rotation: the driver bone's world rotation, relative to the start
      _q.copy(Qi).multiply(P.gq[s.bones[0]]).multiply(_q2.copy(this.qw0[i]).invert());
      const r = rb.rotation(), cur = new THREE.Quaternion(r.x, r.y, r.z, r.w);
      let base = { x: 0, y: 0, z: 0 }, k = this.sAbs;
      if (s.parent >= 0) {
        // keep the joint's animated bend: target = parent now × (parent animated⁻¹ × this animated)
        const ps = this.segs[s.parent], pr = this.bodies[s.parent].rotation(), pc = new THREE.Quaternion(pr.x, pr.y, pr.z, pr.w);
        const pa = new THREE.Quaternion().copy(Qi).multiply(P.gq[ps.bones[0]]).multiply(_q2.copy(this.qw0[s.parent]).invert());
        _q.premultiply(pa.invert()).premultiply(pc);
        base = this.bodies[s.parent].angvel(); k = this.sRel;
      } else if (k > 0.001) {
        const A = this.wp(P, s.bones[0], M), B = s.end >= 0 ? this.wp(P, s.end, M) : this.wtip(P, rig, s.bones[s.bones.length - 1], M);
        const mid = A.add(B).multiplyScalar(0.5), t = rb.translation(), v = rb.linvel();
        rb.setLinvel({ x: v.x + ((mid.x - t.x) / tau - v.x) * k, y: v.y + ((mid.y - t.y) / tau - v.y) * k, z: v.z + ((mid.z - t.z) / tau - v.z) * k }, true);
      }
      if (k < 0.001) return;
      // angular velocity that turns `cur` onto `_q` in tau
      _q2.copy(_q).multiply(cur.invert());
      if (_q2.w < 0) { _q2.x = -_q2.x; _q2.y = -_q2.y; _q2.z = -_q2.z; _q2.w = -_q2.w; }
      const ang = 2 * Math.acos(Math.min(1, _q2.w)), sn = Math.sqrt(Math.max(1e-12, 1 - _q2.w * _q2.w)), f = ang / tau / sn;
      const wx = base.x + _q2.x * f, wy = base.y + _q2.y * f, wz = base.z + _q2.z * f, a = rb.angvel();
      rb.setAngvel({ x: a.x + (wx - a.x) * k, y: a.y + (wy - a.y) * k, z: a.z + (wz - a.z) * k }, true);
    });
  }
  free() { this.world.free(); this.bodies.length = 0; }
}
