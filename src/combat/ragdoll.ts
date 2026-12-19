// COMBAT · RAGDOLLS. A beast that dies in view goes limp for real: its skeleton (life/anatomy: hips, chest, neck and
// head, each leg's upper and lower segment, the tail) becomes a chain of capsules on limited hinges (the spine bends
// up and down, the knees fold, the head drops) and a ball at the tail root, posed exactly as the body stood when the
// blow landed and kicked by it. Each frame the bodies drive the bones they stand for (rest rotations are identity in
// both rig standards, so a bone's world rotation is its body's rotation since the start applied to its own) and the
// creature (its x, z and mesh) follows the hips, so the corpse lies where it came down. Once it is still the bodies
// go and the pose is kept as it fell (the animator stands down for that corpse).
// Budget: at most MAX_ACTIVE moving ragdolls (the oldest is frozen where it is to make room), only within RANGE of
// the camera and in view; a far or unseen death keeps the animator's own fall. A severed region gets no bodies.
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import { G, type PhysicsWorld, type Ragdoll, type RagdollPart, type RagdollJoint, type V3 } from '../physics/world';

export const MAX_ACTIVE = 10, RANGE = 75, SETTLE_MAX = 7;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();

interface Drive { part: string; bone: number; qb0i: THREE.Quaternion; qw0: THREE.Quaternion }
export interface RagRec {
  c: Creature; rd: Ragdoll | null; drives: Drive[];
  /** the root bone's offset in the hips body's frame */
  rootOff: THREE.Vector3;
  /** bones in parent-first order, and their world rotations this frame */
  order: number[]; wq: THREE.Quaternion[];
  t: number; settled: boolean; quietT: number;
  /** the torso's fall speed last step (a hard landing makes a thud and dust) and when it last landed */
  vy: number; landT: number;
  /** frozen pose (after settling): each bone's local rotation, the root's local position */
  pose: THREE.Quaternion[] | null; rootPos: THREE.Vector3 | null;
}

const vOf = (v: THREE.Vector3): V3 => ({ x: v.x, y: v.y, z: v.z });

export class Ragdolls {
  readonly list: RagRec[] = [];
  readonly stats = { made: 0, active: 0, bodies: 0, frozen: 0, torn: 0 };
  /** the neck welded to the chest instead of hinged (QA comparison) */
  neckFixed = false;
  /** why the last make() gave none (QA) */
  why = '';
  /** a ragdoll's torso hit the ground hard (combat.ts: the thud, the dust, a heavy one shakes the view) */
  onLand: ((c: Creature, y: number, speed: number) => void) | null = null;
  constructor(readonly g: Game, readonly P: PhysicsWorld) {}
  of(c: Creature) { return this.list.find((r) => r.c === c) ?? null; }

  /** a capsule-like part from a to b (world) of radius r: a convex hull of two rings and two tips, laid along the
   *  segment inside a body that starts unrotated. Every part of a chain starts with the same rotation, so a hinge's
   *  axis (the physics world gives the joint one axis in both bodies' local frames) means the same line in each; a
   *  rotated capsule would be wrenched round to line its frame up with its neighbour's the moment it is jointed. */
  private cap(name: string, a: THREE.Vector3, b: THREE.Vector3, r: number, density = 950): RagdollPart {
    const d = _c.copy(b).sub(a), L = Math.max(0.02, d.length());
    const ax = d.multiplyScalar(1 / L).clone();
    const u = Math.abs(ax.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(ax).normalize() : new THREE.Vector3(1, 0, 0).cross(ax).normalize();
    const v = ax.clone().cross(u);
    const hh = Math.max(0.01, L / 2 - r * 0.5), pts: number[] = [];
    for (const s of [-1, 1]) {
      for (let k = 0; k < 8; k++) { const t = (k / 8) * Math.PI * 2, c = Math.cos(t) * r, sn = Math.sin(t) * r; pts.push(ax.x * hh * s + u.x * c + v.x * sn, ax.y * hh * s + u.y * c + v.y * sn, ax.z * hh * s + u.z * c + v.z * sn); }
      for (let k = 0; k < 4; k++) { const t = (k / 4) * Math.PI * 2 + 0.4, c = Math.cos(t) * r * 0.7, sn = Math.sin(t) * r * 0.7, e = hh + r * 0.7; pts.push(ax.x * e * s + u.x * c + v.x * sn, ax.y * e * s + u.y * c + v.y * sn, ax.z * e * s + u.z * c + v.z * sn); }
      pts.push(ax.x * (hh + r) * s, ax.y * (hh + r) * s, ax.z * (hh + r) * s);
    }
    const mid = a.clone().add(b).multiplyScalar(0.5);
    this.dims.set(name, { r, hh });
    return { name, shape: { t: 'hull', pts: new Float32Array(pts) }, pos: vOf(mid), rot: { x: 0, y: 0, z: 0, w: 1 }, density, friction: 0.9 };
  }
  /** the parts' capsule sizes (the hull keeps none) for the lift and the mass balance */
  private dims = new Map<string, { r: number; hh: number }>();

  /** make c a ragdoll now; vel the body's velocity with the blow's kick in it; cut: bones already gone */
  make(c: Creature, vel: THREE.Vector3, kick: { part: 'hips' | 'chest' | 'neck'; imp: THREE.Vector3 } | null, cut: Set<number>): RagRec | null {
    if (this.of(c)) { this.why = 'already one'; return null; }
    const cam = this.g.cam.cam.position;
    if (!c.mesh.visible || Math.hypot(c.x - cam.x, c.z - cam.z) > RANGE) { this.why = c.mesh.visible ? 'out of range' : 'not in view'; return null; }
    const rig = c.anim.rig, bones = c.anim.bones;
    if (!bones.length || rig.plan === 'serpent' || rig.plan === 'gastropod' || c.canFly) { this.why = `no chain for a ${rig.plan}${c.canFly ? ' flyer' : ''}`; return null; }
    this.why = ''; this.dims.clear();
    // room for it: the oldest moving one freezes where it is
    const act = this.list.filter((r) => !r.settled);
    if (act.length >= MAX_ACTIVE) this.settle(act[0]);
    c.mesh.updateMatrixWorld(true);
    const s = c.mesh.scale.x, W = Math.max(0.08, rig.width * s), Lb = Math.max(0.2, rig.length * s);
    const wp = (i: number) => bones[i].getWorldPosition(new THREE.Vector3());
    const yaw = c.yaw, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), lat = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const root = rig.root, chestB = rig.spine.length > 1 ? rig.spine[rig.spine.length - 1] : -1;
    const hipsP = wp(root), chestP = chestB >= 0 ? wp(chestB) : hipsP.clone().addScaledVector(fwd, Lb * 0.45);
    const mid = hipsP.clone().lerp(chestP, 0.5);
    const tr = W * 0.42;
    const parts: RagdollPart[] = [], joints: RagdollJoint[] = [], drives: { part: string; bone: number }[] = [];
    parts.push(this.cap('hips', hipsP.clone().addScaledVector(fwd, -tr * 0.4), mid, tr)); drives.push({ part: 'hips', bone: root });
    parts.push(this.cap('chest', mid, chestP.clone().addScaledVector(fwd, tr * 0.5), tr * 1.05)); if (chestB >= 0) drives.push({ part: 'chest', bone: chestB });
    joints.push({ a: 'hips', b: 'chest', at: vOf(mid), type: 'hinge', axis: vOf(lat), limits: [-0.35, 0.35] });
    // the neck and head
    const nb = rig.neck.length ? rig.neck[0] : rig.head;
    if (nb > 0 && rig.head > 0 && !cut.has(nb) && !cut.has(rig.head)) {
      const n0 = wp(nb), hd = wp(rig.head), dir = hd.clone().sub(n0); const hl = dir.length() || Lb * 0.2;
      const tip = hd.clone().addScaledVector(dir.normalize(), Math.max(W * 0.3, Lb * 0.12));
      parts.push(this.cap('neck', n0, tip, Math.max(0.04, W * 0.2), 900)); drives.push({ part: 'neck', bone: nb });
      joints.push(this.neckFixed ? { a: 'chest', b: 'neck', at: vOf(n0), type: 'fixed' } : { a: 'chest', b: 'neck', at: vOf(n0), type: 'hinge', axis: vOf(lat), limits: [-0.6, 0.9] });
      void hl;
    }
    // the legs
    rig.legs.forEach((lg, k) => {
      const b0 = lg.bones[0], b1 = lg.bones[1], bl = lg.bones[lg.bones.length - 1];
      if (b0 === undefined || b1 === undefined || cut.has(b0)) return;
      const p0 = wp(b0), p1 = wp(b1), pe = wp(bl);
      // the foot: the last bone's end, one segment on
      const pf = bl === b1 ? p1.clone().addScaledVector(p1.clone().sub(p0).normalize(), lg.lens[1] ?? 0.2) : pe;
      const r = Math.max(0.025, W * 0.09);
      const torso = p0.distanceTo(chestP) < p0.distanceTo(hipsP) ? 'chest' : 'hips';
      parts.push(this.cap(`u${k}`, p0, p1, r, 1000)); drives.push({ part: `u${k}`, bone: b0 });
      joints.push({ a: torso, b: `u${k}`, at: vOf(p0), type: 'hinge', axis: vOf(lat), limits: [-1.1, 1.1] });
      if (!cut.has(b1)) {
        parts.push(this.cap(`l${k}`, p1, pf, r * 0.8, 1000)); drives.push({ part: `l${k}`, bone: b1 });
        joints.push({ a: `u${k}`, b: `l${k}`, at: vOf(p1), type: 'hinge', axis: vOf(lat), limits: [-1.5, 1.5] });
      }
    });
    // the tail
    if (rig.tail.length && !cut.has(rig.tail[0])) {
      const t0 = wp(rig.tail[0]), te = wp(rig.tail[rig.tail.length - 1]);
      if (t0.distanceTo(te) > 0.08) { parts.push(this.cap('tail', t0, te, Math.max(0.025, W * 0.08), 900)); drives.push({ part: 'tail', bone: rig.tail[0] }); joints.push({ a: 'hips', b: 'tail', at: vOf(t0), type: 'ball' }); }
    }
    // the body on the ground: capsules that start below it are lifted clear (a lying corpse, a crouch)
    const gy = (p: V3) => this.P.groundAt(p.x, p.z);
    let lift = 0;
    for (const p of parts) { const r = this.dims.get(p.name)?.r ?? 0.1; lift = Math.max(lift, gy(p.pos) + r * 0.9 - p.pos.y); }
    if (lift > 0) for (const p of parts) p.pos.y += Math.min(lift, 0.6);
    // the chain stays solvable: no limb lighter than an eighth of the torso (a stilt-legged beast's thin shins against
    // its trunk would otherwise jitter the joints apart)
    const vol = (p: RagdollPart) => { const sh = this.dims.get(p.name) ?? { r: 0.1, hh: 0.1 }; return Math.PI * sh.r * sh.r * (2 * sh.hh + (4 / 3) * sh.r); };
    const torsoKg = parts.filter((p) => p.name === 'hips' || p.name === 'chest').reduce((m, p) => m + vol(p) * (p.density ?? 950), 0);
    for (const p of parts) if (p.name !== 'hips' && p.name !== 'chest') p.density = Math.max(p.density ?? 1000, torsoKg / 8 / Math.max(1e-5, vol(p)));
    // its own bodies never touch each other (jointed or not: a leg's capsule inside the trunk's would push the chain
    // apart), nor other corpses' (a heap of ragdolls costs more than it shows)
    const rd = this.P.addRagdoll({ kind: 'ragdoll', parts, joints, vel: vOf(vel), group: G.RAGDOLL, collide: G.TERRAIN | G.STATIC | G.TRUNK | G.DEBRIS | G.ITEM, damping: [0.12, 1.4], data: c });
    if (kick) rd.impulse(kick.part, vOf(kick.imp));
    // the drives: each body's rotation now, each bone's world rotation now
    const Ds: Drive[] = drives.map((d) => ({ part: d.part, bone: d.bone, qb0i: rd.parts[d.part].quat.clone().invert(), qw0: bones[d.bone].getWorldQuaternion(new THREE.Quaternion()) }));
    const hb = rd.parts.hips;
    const rootOff = hb.toLocal(hipsP, new THREE.Vector3());
    // parent-first order
    const order: number[] = [], seen = new Set<number>(), Bd = rig.bones;
    const visit = (i: number) => { if (seen.has(i)) return; const p = Bd[i].parent; if (p >= 0) visit(p); seen.add(i); order.push(i); };
    for (let i = 0; i < Bd.length; i++) visit(i);
    const rec: RagRec = { c, rd, drives: Ds, rootOff, order, wq: Bd.map(() => new THREE.Quaternion()), t: 0, settled: false, quietT: 0, vy: 0, landT: -9, pose: null, rootPos: null };
    this.list.push(rec);
    // the corpse's pose is the ragdoll's from here on
    const an = c.anim as unknown as { update: (...a: unknown[]) => void };
    an.update = () => { if (rec.settled) this.hold(rec); };
    this.stats.made++;
    return rec;
  }

  /** drive the bones from the bodies */
  private drive(r: RagRec) {
    const c = r.c, rd = r.rd!, bones = c.anim.bones, hb = rd.parts.hips;
    // the creature follows the hips
    const P = hb.toWorld(r.rootOff, _a);
    c.x = Math.max(0.6, Math.min(this.g.region.N - 0.6, P.x)); c.z = Math.max(0.6, Math.min(this.g.region.N - 0.6, P.z));
    c.y = this.g.world.surfaceY(c.x, c.z);
    const m = c.mesh;
    m.position.set(c.x, c.y, c.z);
    m.updateMatrixWorld(false);
    const Qm = m.getWorldQuaternion(_q2);
    const dmap = new Map<number, Drive>(); for (const d of r.drives) dmap.set(d.bone, d);
    for (const i of r.order) {
      const p = c.anim.rig.bones[i].parent, pw = p >= 0 ? r.wq[p] : Qm;
      const d = dmap.get(i), b = bones[i];
      if (d) {
        const body = rd.parts[d.part];
        if (body.removed) { r.wq[i].copy(pw).multiply(b.quaternion); continue; }
        r.wq[i].copy(body.quat).multiply(d.qb0i).multiply(d.qw0);
        b.quaternion.copy(_q.copy(pw).invert().multiply(r.wq[i]));
      } else r.wq[i].copy(pw).multiply(b.quaternion);
    }
    // the root bone's position in the mesh's frame
    const root = bones[c.anim.rig.root];
    _m.copy(m.matrixWorld).invert();
    root.position.copy(_b.copy(P).applyMatrix4(_m));
  }
  /** a settled corpse keeps its pose (the animator stands down) */
  private hold(r: RagRec) {
    if (!r.pose) return;
    const bones = r.c.anim.bones;
    for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(r.pose[i]);
    if (r.rootPos) bones[r.c.anim.rig.root].position.copy(r.rootPos);
  }
  /** the chain came apart: a part farther from the hips than the body is long and tall, or one moving at 30 m/s */
  private torn(r: RagRec) {
    // (a part the physics took out, one that fell through the ground, is gone from Rapier: never read it again; a
    // chain that lost its hips has nothing left to hang the body from)
    if (r.rd!.parts.hips.removed) return true;
    const rig = r.c.anim.rig, s = r.c.mesh.scale.x, lim = (rig.length + r.c.sp.pheno.height) * s * 1.5 + 1, h = r.rd!.parts.hips.pos;
    for (const p of Object.values(r.rd!.parts)) {
      if (p.removed) continue;
      if (p.pos.distanceTo(h) > lim) return true;
      const v = p.rb.linvel(); if (v.x * v.x + v.y * v.y + v.z * v.z > 900) return true;
    }
    return false;
  }
  /** stop simulating: keep the pose, free the bodies */
  settle(r: RagRec) {
    if (r.settled) return;
    if (r.rd) { this.drive(r); r.rd.remove(); r.rd = null; }
    const bones = r.c.anim.bones;
    r.pose = bones.map((b) => b.quaternion.clone());
    r.rootPos = bones[r.c.anim.rig.root].position.clone();
    r.settled = true;
    // its bounds follow the pose it came to rest in
    const sm = r.c.mesh as unknown as { boundingSphere: THREE.Sphere | null };
    sm.boundingSphere = null;
    this.stats.frozen++;
  }
  /** kick a moving ragdoll (a blast, a hit on the corpse) */
  impulse(c: Creature, imp: THREE.Vector3) { const r = this.of(c); if (r?.rd) r.rd.impulse('chest', vOf(imp)); }

  update(dt: number) {
    let act = 0, bodies = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      if (!this.g.world.creatures.includes(r.c)) { if (r.rd) r.rd.remove(); this.list.splice(i, 1); continue; }
      if (r.settled) continue;
      act++;
      r.t += dt;
      if (!r.rd) continue;
      // a chain the solver threw apart (a part far from the hips, or flying) stops where its last good pose was
      if (this.torn(r)) { r.rd.remove(); r.rd = null; this.stats.torn++; this.settle(r); continue; }
      this.drive(r);
      const parts = Object.values(r.rd.parts).filter((p) => !p.removed); bodies += parts.length;
      // the landing: the torso was falling and has stopped
      const ch = r.rd.parts.chest, tv = (ch && !ch.removed ? ch : r.rd.parts.hips).rb.linvel().y;
      if (r.vy < -2 && tv > r.vy * 0.4 && r.t - r.landT > 0.5) { r.landT = r.t; this.onLand?.(r.c, r.c.y, -r.vy); }
      r.vy = tv;
      const quiet = parts.every((p) => p.sleeping || p.speed() < 0.12);
      r.quietT = quiet ? r.quietT + dt : 0;
      if (r.quietT > 0.8 || r.t > SETTLE_MAX) this.settle(r);
    }
    this.stats.active = act; this.stats.bodies = bodies;
  }
  dispose() { for (const r of this.list) r.rd?.remove(); this.list.length = 0; }
}
