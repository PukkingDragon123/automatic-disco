// THE PHYSICS WORLD (V9 LEAD DECISIONS, PHYSICS): a real rigid-body engine under the colony sim. Rapier (WASM) steps
// at a fixed 60 Hz; what it moves is drawn at an interpolated pose between the last two steps, so motion is smooth at
// any frame rate and game speed. Bodies sleep when they come to rest (and are nudged to sleep sooner once they barely
// move), collide by groups, land on the region's terrain (a heightfield of the same corner heights the ground mesh
// uses, rebuilt when the ground is dug), and are budgeted: at most MAX_LIVE live dynamic bodies, the oldest asleep
// making room (cosmetic ones are removed, ones that hold items are frozen in place, still solid and still there).
//
// PUBLIC API (system.ts makes one per game: `physicsOf(game)`, or `whenPhysics(game)` for the promise):
//   P.addBody({ kind, pos, rot?, vel?, spin?, shapes: [{ shape, at?, rot?, density? }], obj?, group?, collide?,
//              events?, budget?, expire?, data? })                       -> PBody (obj is drawn at its pose)
//   P.remove(b)                                     take a body out (its obj is detached too)
//   P.impulse(b, imp, at?)                          a kick (N s) at the centre of mass or at a world point
//   P.explode(at, r, power, opts?)                  a radial blast on every body in r (power ~ m/s at the centre);
//                                                   onExplode listeners (felling, shells, flora) hear it too
//   P.raycast(from, dir, max, opts?)                -> { body, point, normal, dist, terrain } | null
//   P.onContact(body | kind | '*', fn)              contact starts/stops with impact speed, point and normal -> off()
//   P.addRagdoll(spec)                              a chain of bodies on ball / hinge (limited) / fixed joints
//   P.chips                                         pooled cosmetic debris (chips.ts): splinters, clods, grit
//   P.update(simDt)                                 step + interpolate (system.ts runs it in game.update$)
// Collision groups: G.TERRAIN, G.STATIC, G.TRUNK, G.DEBRIS, G.ITEM, G.BODY, G.RAGDOLL, G.PROJECTILE, G.CHIP.
import * as THREE from 'three';
import type * as RAPIER from '@dimforge/rapier3d-compat';
import type { Rapier } from './rapier';

/** collision group bits (membership and filter) */
export const G = { TERRAIN: 1, STATIC: 2, TRUNK: 4, DEBRIS: 8, ITEM: 16, BODY: 32, RAGDOLL: 64, PROJECTILE: 128, CHIP: 256, ALL: 0xffff } as const;
/** Rapier interaction groups: membership in the high 16 bits, filter in the low 16 */
export const groups = (member: number, filter: number = G.ALL) => ((member & 0xffff) << 16) | (filter & 0xffff);
/** the live dynamic body cap (V9: max 300 live, pooled debris, oldest asleep removed) */
export const MAX_LIVE = 300;
export const STEP = 1 / 60;

export type V3 = { x: number; y: number; z: number };
export type Q = { x: number; y: number; z: number; w: number };
export type Shape =
  | { t: 'box'; hx: number; hy: number; hz: number }
  | { t: 'ball'; r: number }
  /** along the local y axis: half the straight part, and the radius */
  | { t: 'capsule'; hh: number; r: number }
  | { t: 'cyl'; hh: number; r: number }
  /** a convex hull of points (x, y, z, x, y, z ...) */
  | { t: 'hull'; pts: Float32Array };
export interface ShapeSpec { shape: Shape; at?: V3; rot?: Q; density?: number; friction?: number; restitution?: number; sensor?: boolean }
export interface BodyOpts {
  /** what it is ('debris', 'trunk', 'log', 'crate', 'ragdoll' ...): contact listeners and the budget key off it */
  kind: string;
  type?: 'dynamic' | 'fixed' | 'kinematic';
  pos: V3; rot?: Q; vel?: V3; spin?: V3;
  shapes: ShapeSpec[];
  /** drawn at the body's (interpolated) pose; added to `parent` (the world scene) when it has no parent */
  obj?: THREE.Object3D | null;
  /** membership bits (G.*) and which groups it collides with */
  group?: number; collide?: number;
  density?: number; friction?: number; restitution?: number;
  /** linear and angular damping */
  damping?: [number, number];
  ccd?: boolean;
  /** contact start/stop events for its colliders (onContact) */
  events?: boolean;
  /** counts toward MAX_LIVE (default: dynamic bodies) */
  budget?: boolean;
  /** when the budget needs room: 'remove' (cosmetic) or 'freeze' (holds items: becomes fixed, stays) */
  expire?: 'remove' | 'freeze';
  /** nudge it to sleep once it barely moves (default true) */
  settle?: boolean;
  data?: unknown;
  onRemove?: (b: PBody) => void;
}

let ids = 0;
/** a body in the world: its Rapier rigid body, the object drawn at its pose, the poses it is interpolated between */
export class PBody {
  readonly id = ++ids;
  removed = false;
  frozen = false;
  /** sim seconds it has been nearly still (settling) */
  still = 0;
  /** its object has been put exactly at its resting pose since it fell asleep */
  drawn = false;
  /** made fixed (static scenery: stumps, anchors); not stepped or interpolated */
  fixed = false;
  /** previous and current step pose (interpolation) */
  readonly p0 = new THREE.Vector3(); readonly q0 = new THREE.Quaternion();
  readonly p1 = new THREE.Vector3(); readonly q1 = new THREE.Quaternion();
  /** velocity before the last step (impact speeds) */
  readonly vPrev = new THREE.Vector3();
  constructor(readonly rb: RAPIER.RigidBody, readonly colliders: RAPIER.Collider[], public obj: THREE.Object3D | null, readonly kind: string,
    readonly born: number, public budget: boolean, public expire: 'remove' | 'freeze', public settle: boolean, public data: unknown, public onRemove?: (b: PBody) => void) {}
  /** the current pose (last step) */
  get pos() { return this.p1; }
  /** the centre of mass in the world (the origin of a body built off-centre, such as a wall chunk, is not on it) */
  com(out = new THREE.Vector3()) { if (this.removed) return out.copy(this.p1); const c = this.rb.worldCom(); return out.set(c.x, c.y, c.z); }
  get quat() { return this.q1; }
  get sleeping() { return this.rb.isSleeping(); }
  get dynamic() { return this.rb.isDynamic(); }
  mass() { return this.rb.mass(); }
  /** a local point (the body's frame) in world space at the current pose */
  toWorld(local: V3, out = new THREE.Vector3()) { return out.set(local.x, local.y, local.z).applyQuaternion(this.q1).add(this.p1); }
  /** a world point in the body's frame */
  toLocal(world: V3, out = new THREE.Vector3()) { return out.set(world.x - this.p1.x, world.y - this.p1.y, world.z - this.p1.z).applyQuaternion(_qi.copy(this.q1).invert()); }
  speed() { const v = this.rb.linvel(); return Math.hypot(v.x, v.y, v.z); }
}
const _qi = new THREE.Quaternion();

export interface Contact {
  /** the body the listener asked about (or the first one, for '*') and the other one (null: the terrain or a bare collider) */
  self: PBody | null; other: PBody | null;
  /** what the other side is: a body's kind, or 'terrain' */
  otherKind: string;
  started: boolean;
  /** world contact point and normal (pointing from self to other), when the pair has contacts */
  point: THREE.Vector3; normal: THREE.Vector3;
  /** closing speed along the normal just before the hit (m/s) */
  speed: number;
}
export type ContactFn = (c: Contact) => void;
export interface RayHit { body: PBody | null; point: THREE.Vector3; normal: THREE.Vector3; dist: number; terrain: boolean }
export interface ExplodeOpts { /** extra upward share of the kick (default 0.35) */ up?: number; /** never kick this body */ exclude?: PBody | null; /** only these groups (membership bits) */ only?: number }
export type ExplodeFn = (at: THREE.Vector3, r: number, power: number) => void;

export interface RagdollPart { name: string; shape: Shape; pos: V3; rot?: Q; density?: number; obj?: THREE.Object3D | null; friction?: number }
export interface RagdollJoint {
  a: string; b: string;
  /** the joint's world anchor */
  at: V3;
  /** 'ball' (free), 'hinge' (one axis, optional limits), 'fixed' (welded) */
  type: 'ball' | 'hinge' | 'fixed';
  /** hinge axis (world) */
  axis?: V3;
  /** hinge limits (radians from the pose it was made in) */
  limits?: [number, number];
}
export interface RagdollSpec { kind?: string; parts: RagdollPart[]; joints: RagdollJoint[]; vel?: V3; group?: number; collide?: number; data?: unknown; damping?: [number, number] }
export interface Ragdoll {
  parts: Record<string, PBody>;
  joints: RAPIER.ImpulseJoint[];
  /** kick one part (a hit, a blast) */
  impulse(part: string, imp: V3, at?: V3): void;
  /** cut a joint (a severed limb) */
  sever(a: string, b: string): boolean;
  remove(): void;
}

/** the ground the world stands on: the region's column heights (N x N, 1 m columns) */
export interface Ground { N: number; h: Float32Array }

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3();

export class PhysicsWorld {
  readonly world: RAPIER.World;
  private eq: RAPIER.EventQueue;
  /** every body, by rigid-body handle */
  private bodies = new Map<number, PBody>();
  /** collider handle -> body */
  private byCol = new Map<number, PBody>();
  /** budgeted dynamic bodies, oldest first */
  private live: PBody[] = [];
  private acc = 0;
  /** sim time (s) */
  time = 0;
  /** at most this many steps per frame (a long frame drops time instead of spiralling) */
  maxSteps = 5;
  maxLive = MAX_LIVE;
  readonly stats = { ms: 0, avg: 0, peak: 0, steps: 0, live: 0, awake: 0, bodies: 0, evicted: 0 };
  private terrainCol: RAPIER.Collider | null = null;
  private hSnap: Float32Array;
  /** the heightfield's corner heights (x-major), for the under-the-ground guard */
  private hCorner: Float32Array = new Float32Array(0);
  private hCheckT = 0;
  private listeners = { body: new Map<PBody, ContactFn[]>(), kind: new Map<string, ContactFn[]>(), all: [] as ContactFn[] };
  private explodeFns: ExplodeFn[] = [];
  /** colliders changed since the last step: scene queries refresh before the next raycast */
  private qDirty = true;
  /** cosmetic debris pool (chips.ts sets it) */
  chips: { update(dt: number): void } | null = null;
  /** where bodies' objects go when they have no parent */
  constructor(readonly R: Rapier, readonly ground: Ground, readonly parent: THREE.Object3D | null) {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    // debris and logs do not need a stiff solver: fewer iterations keep 300 live bodies inside the frame budget
    const ip = this.world.integrationParameters;
    ip.numSolverIterations = 2; ip.numAdditionalFrictionIterations = 1;
    this.eq = new R.EventQueue(true);
    this.hSnap = new Float32Array(ground.h.length);
    this.buildTerrain();
  }

  // ------------------------------------------------------------------ the ground
  /** the region's corner heights (the ground mesh's: each corner the mean of the up to four columns meeting there),
   *  as a heightfield centred on the region */
  private buildTerrain() {
    const R = this.R, { N, h } = this.ground, V = N + 1, H = new Float32Array(V * V);
    for (let X = 0; X <= N; X++) for (let Z = 0; Z <= N; Z++) {
      let s = 0, c = 0;
      for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) { const x = X + dx, z = Z + dz; if (x < 0 || z < 0 || x >= N || z >= N) continue; s += h[z * N + x]; c++; }
      // column-major, rows along z (Rapier's heightfield layout)
      H[X * V + Z] = c ? s / c : 0;
    }
    if (this.terrainCol) this.world.removeCollider(this.terrainCol, false);
    const d = R.ColliderDesc.heightfield(N, N, H, { x: N, y: 1, z: N }).setTranslation(N / 2, 0, N / 2)
      .setFriction(0.85).setRestitution(0.05).setCollisionGroups(groups(G.TERRAIN)).setSolverGroups(groups(G.TERRAIN));
    this.terrainCol = this.world.createCollider(d);
    this.hSnap.set(h); this.hCorner = H;
    this.qDirty = true;
  }
  /** the ground was dug or raised: rebuild the heightfield and wake what rests on the changed area */
  private checkTerrain() {
    const h = this.ground.h, s = this.hSnap, N = this.ground.N;
    let x0 = N, z0 = N, x1 = -1, z1 = -1;
    for (let i = 0; i < h.length; i++) if (h[i] !== s[i]) { const x = i % N, z = (i / N) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (x1 < 0) return;
    this.buildTerrain();
    for (const b of this.bodies.values()) { const p = b.p1; if (b.dynamic && p.x > x0 - 2 && p.x < x1 + 3 && p.z > z0 - 2 && p.z < z1 + 3) b.rb.wakeUp(); }
  }

  /** the heightfield's surface at (x, z) (bilinear over its corners) */
  groundAt(x: number, z: number) {
    const N = this.ground.N, V = N + 1, H = this.hCorner;
    const fx = Math.max(0, Math.min(N - 1e-4, x)), fz = Math.max(0, Math.min(N - 1e-4, z)), X = Math.floor(fx), Z = Math.floor(fz), u = fx - X, v = fz - Z;
    const a = H[X * V + Z], b = H[(X + 1) * V + Z], c = H[X * V + Z + 1], d = H[(X + 1) * V + Z + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  /** a body whose middle has got well under the ground (tunnelled through the heightfield in a pile-up) is put back on
   *  top, still: nothing is ever lost under the terrain */
  private unbury() {
    for (const b of this.bodies.values()) {
      if (b.frozen || b.fixed || !b.rb.isDynamic()) continue;
      // its centre of mass, not its origin (a chunk's origin is the middle of the wall it came from)
      const c = b.rb.worldCom(), gy = this.groundAt(c.x, c.z);
      if (c.y > gy - 0.25) continue;
      const lift = gy + 0.35 - c.y, p = b.p1;
      b.rb.setTranslation({ x: p.x, y: p.y + lift, z: p.z }, true); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.p1.y += lift; b.p0.copy(b.p1);
    }
  }

  // ------------------------------------------------------------------ bodies
  addBody(o: BodyOpts): PBody {
    const R = this.R, type = o.type ?? 'dynamic';
    const desc = type === 'fixed' ? R.RigidBodyDesc.fixed() : type === 'kinematic' ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic();
    desc.setTranslation(o.pos.x, o.pos.y, o.pos.z);
    if (o.rot) desc.setRotation({ x: o.rot.x, y: o.rot.y, z: o.rot.z, w: o.rot.w });
    if (o.vel) desc.setLinvel(o.vel.x, o.vel.y, o.vel.z);
    if (o.spin) desc.setAngvel({ x: o.spin.x, y: o.spin.y, z: o.spin.z });
    if (o.damping) { desc.setLinearDamping(o.damping[0]); desc.setAngularDamping(o.damping[1]); }
    if (o.ccd) desc.setCcdEnabled(true);
    const rb = this.world.createRigidBody(desc);
    const member = o.group ?? (type === 'fixed' ? G.STATIC : G.DEBRIS), filt = o.collide ?? G.ALL;
    const cols: RAPIER.Collider[] = [];
    for (const s of o.shapes) {
      const cd = this.colliderDesc(s.shape);
      if (!cd) continue;
      if (s.at) cd.setTranslation(s.at.x, s.at.y, s.at.z);
      if (s.rot) cd.setRotation({ x: s.rot.x, y: s.rot.y, z: s.rot.z, w: s.rot.w });
      cd.setDensity(s.density ?? o.density ?? 600).setFriction(s.friction ?? o.friction ?? 0.7).setRestitution(s.restitution ?? o.restitution ?? 0.1);
      cd.setCollisionGroups(groups(member, filt)).setSolverGroups(groups(member, filt));
      if (s.sensor) cd.setSensor(true);
      if (o.events) cd.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      cols.push(this.world.createCollider(cd, rb));
    }
    const dyn = type === 'dynamic';
    const b = new PBody(rb, cols, o.obj ?? null, o.kind, this.time, o.budget ?? dyn, o.expire ?? 'remove', o.settle ?? true, o.data, o.onRemove);
    b.fixed = type === 'fixed';
    this.readPose(b); b.p0.copy(b.p1); b.q0.copy(b.q1);
    this.bodies.set(rb.handle, b);
    for (const c of cols) this.byCol.set(c.handle, b);
    if (b.obj) { if (!b.obj.parent && this.parent) this.parent.add(b.obj); b.obj.position.copy(b.p1); b.obj.quaternion.copy(b.q1); }
    if (b.budget && dyn) { this.live.push(b); this.enforceBudget(b); }
    this.qDirty = true;
    return b;
  }
  private colliderDesc(s: Shape): RAPIER.ColliderDesc | null {
    const C = this.R.ColliderDesc;
    switch (s.t) {
      case 'box': return C.cuboid(Math.max(0.005, s.hx), Math.max(0.005, s.hy), Math.max(0.005, s.hz));
      case 'ball': return C.ball(Math.max(0.005, s.r));
      case 'capsule': return C.capsule(Math.max(0.001, s.hh), Math.max(0.005, s.r));
      case 'cyl': return C.cylinder(Math.max(0.005, s.hh), Math.max(0.005, s.r));
      case 'hull': return C.convexHull(s.pts) ?? null;
    }
  }
  /** add colliders to an existing body (a trunk re-shaped as it is bucked) */
  setShapes(b: PBody, shapes: ShapeSpec[], o: { group?: number; collide?: number; events?: boolean; density?: number; friction?: number; restitution?: number } = {}) {
    for (const c of b.colliders) { this.byCol.delete(c.handle); this.world.removeCollider(c, false); }
    b.colliders.length = 0;
    const member = o.group ?? G.DEBRIS, filt = o.collide ?? G.ALL;
    for (const s of shapes) {
      const cd = this.colliderDesc(s.shape); if (!cd) continue;
      if (s.at) cd.setTranslation(s.at.x, s.at.y, s.at.z);
      if (s.rot) cd.setRotation({ x: s.rot.x, y: s.rot.y, z: s.rot.z, w: s.rot.w });
      cd.setDensity(s.density ?? o.density ?? 600).setFriction(s.friction ?? o.friction ?? 0.7).setRestitution(s.restitution ?? o.restitution ?? 0.1);
      cd.setCollisionGroups(groups(member, filt)).setSolverGroups(groups(member, filt));
      if (o.events) cd.setActiveEvents(this.R.ActiveEvents.COLLISION_EVENTS);
      const c = this.world.createCollider(cd, b.rb); b.colliders.push(c); this.byCol.set(c.handle, b);
    }
    this.qDirty = true;
  }
  remove(b: PBody) {
    if (b.removed) return;
    b.removed = true;
    for (const c of b.colliders) this.byCol.delete(c.handle);
    this.bodies.delete(b.rb.handle);
    const i = this.live.indexOf(b); if (i >= 0) this.live.splice(i, 1);
    this.listeners.body.delete(b);
    this.world.removeRigidBody(b.rb);
    this.qDirty = true;
    b.obj?.removeFromParent();
    b.onRemove?.(b);
  }
  /** make a body fixed where it lies (out of the live budget; still solid, still drawn) */
  freeze(b: PBody) {
    if (b.removed || b.frozen) return;
    b.frozen = true;
    b.rb.setBodyType(this.R.RigidBodyType.Fixed, false);
    const i = this.live.indexOf(b); if (i >= 0) this.live.splice(i, 1);
    this.readPose(b); b.p0.copy(b.p1); b.q0.copy(b.q1);
    if (b.obj) { b.obj.position.copy(b.p1); b.obj.quaternion.copy(b.q1); }
  }
  /** make a fixed body dynamic again (it is in the budget) */
  thaw(b: PBody) {
    if (b.removed) return;
    b.frozen = false; b.fixed = false;
    b.rb.setBodyType(this.R.RigidBodyType.Dynamic, true);
    if (b.budget && !this.live.includes(b)) { this.live.push(b); this.enforceBudget(b); }
  }
  /** over the cap: the oldest asleep budgeted body goes (removed, or frozen when it holds items); else the oldest */
  private enforceBudget(keep: PBody) {
    while (this.live.length > this.maxLive) {
      let v = this.live.find((b) => b !== keep && b.rb.isSleeping());
      v ??= this.live.find((b) => b !== keep);
      if (!v) return;
      this.stats.evicted++;
      if (v.expire === 'freeze') this.freeze(v); else this.remove(v);
    }
  }
  get liveCount() { return this.live.length; }
  all(): IterableIterator<PBody> { return this.bodies.values(); }
  /** the body a collider belongs to */
  bodyOf(c: RAPIER.Collider | number): PBody | null { return this.byCol.get(typeof c === 'number' ? c : c.handle) ?? null; }

  // ------------------------------------------------------------------ forces and queries
  impulse(b: PBody, imp: V3, at?: V3) {
    if (b.removed || !b.rb.isDynamic()) return;
    if (at) b.rb.applyImpulseAtPoint({ x: imp.x, y: imp.y, z: imp.z }, { x: at.x, y: at.y, z: at.z }, true);
    else b.rb.applyImpulse({ x: imp.x, y: imp.y, z: imp.z }, true);
  }
  /** a radial blast: every dynamic body within r gets a kick away from `at` that falls off with distance (power is the
   *  speed change at the centre, m/s), tumbling it; the onExplode listeners hear it */
  explode(at: V3, r: number, power: number, o: ExplodeOpts = {}): PBody[] {
    const c = _p.set(at.x, at.y, at.z), up = o.up ?? 0.35, hit: PBody[] = [];
    for (const b of this.bodies.values()) {
      if (b === o.exclude || !b.rb.isDynamic()) continue;
      if (o.only && !(this.memberOf(b) & o.only)) continue;
      const d = _v.copy(b.p1).sub(c), dist = d.length();
      if (dist > r) continue;
      const k = (1 - dist / r) ** 2 * power * b.rb.mass();
      if (dist < 1e-3) d.set(0, 1, 0); else d.multiplyScalar(1 / dist);
      d.y = d.y * (1 - up) + up;
      d.normalize().multiplyScalar(k);
      // off the centre of mass a little, so things tumble
      const p = b.rb.translation();
      b.rb.applyImpulseAtPoint({ x: d.x, y: d.y, z: d.z }, { x: p.x + (Math.random() - 0.5) * 0.2, y: p.y + 0.08, z: p.z + (Math.random() - 0.5) * 0.2 }, true);
      hit.push(b);
    }
    for (const f of this.explodeFns) { try { f(c.clone(), r, power); } catch (e) { console.error('explode listener', e); } }
    return hit;
  }
  onExplode(f: ExplodeFn) { this.explodeFns.push(f); return () => { const i = this.explodeFns.indexOf(f); if (i >= 0) this.explodeFns.splice(i, 1); }; }
  private memberOf(b: PBody) { const c = b.colliders[0]; return c ? (c.collisionGroups() >>> 16) & 0xffff : 0; }
  raycast(from: V3, dir: V3, max: number, o: { only?: number; exclude?: PBody | null; solid?: boolean } = {}): RayHit | null {
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    if (this.qDirty) { this.world.updateSceneQueries(); this.qDirty = false; }
    const ray = new this.R.Ray({ x: from.x, y: from.y, z: from.z }, { x: dir.x / len, y: dir.y / len, z: dir.z / len });
    const filt = o.only !== undefined ? groups(G.ALL, o.only) : undefined;
    const h = this.world.castRayAndGetNormal(ray, max, o.solid ?? true, undefined, filt, undefined, o.exclude?.rb);
    if (!h) return null;
    const toi = (h as unknown as { toi?: number; timeOfImpact?: number }).toi ?? (h as unknown as { timeOfImpact: number }).timeOfImpact;
    const body = this.byCol.get(h.collider.handle) ?? null;
    return { body, dist: toi, point: new THREE.Vector3(from.x + (dir.x / len) * toi, from.y + (dir.y / len) * toi, from.z + (dir.z / len) * toi), normal: new THREE.Vector3(h.normal.x, h.normal.y, h.normal.z), terrain: h.collider.handle === this.terrainCol?.handle };
  }

  // ------------------------------------------------------------------ contacts
  /** listen for contacts on a body, on every body of a kind, or on everything ('*'); returns the unsubscribe */
  onContact(target: PBody | string, fn: ContactFn): () => void {
    let list: ContactFn[];
    if (typeof target === 'string') {
      if (target === '*') list = this.listeners.all;
      else { list = this.listeners.kind.get(target) ?? []; this.listeners.kind.set(target, list); }
    } else { list = this.listeners.body.get(target) ?? []; this.listeners.body.set(target, list); }
    list.push(fn);
    return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
  }
  private readonly evBuf: number[] = [];
  private dispatch(h1: number, h2: number, started: boolean) {
    const a = this.byCol.get(h1) ?? null, b = this.byCol.get(h2) ?? null;
    const L = this.listeners;
    const la = a ? [...(L.body.get(a) ?? []), ...(L.kind.get(a.kind) ?? [])] : [];
    const lb = b ? [...(L.body.get(b) ?? []), ...(L.kind.get(b.kind) ?? [])] : [];
    if (!la.length && !lb.length && !L.all.length) return;
    // the contact's normal (from collider 1 to 2) and a point
    const point = new THREE.Vector3(), normal = new THREE.Vector3(0, 1, 0);
    let any = false;
    if (started) {
      const c1 = this.world.getCollider(h1), c2 = this.world.getCollider(h2);
      if (c1 && c2) this.world.contactPair(c1, c2, (m, flipped) => {
        if (any) return;
        const n = m.normal(); normal.set(n.x, n.y, n.z); if (flipped) normal.negate();
        if (m.numSolverContacts() > 0) { const p = m.solverContactPoint(0); if (p) { point.set(p.x, p.y, p.z); any = true; } }
      });
    }
    if (!any) point.copy(a?.p1 ?? b?.p1 ?? point);
    const va = a ? a.vPrev : _n.set(0, 0, 0), vb = b ? b.vPrev : _v.set(0, 0, 0);
    const speed = started ? Math.abs((va.x - vb.x) * normal.x + (va.y - vb.y) * normal.y + (va.z - vb.z) * normal.z) : 0;
    const kindOf = (x: PBody | null, h: number) => (x ? x.kind : h === this.terrainCol?.handle ? 'terrain' : 'static');
    const ca: Contact = { self: a, other: b, otherKind: kindOf(b, h2), started, point, normal, speed };
    for (const f of la) f(ca);
    if (lb.length) { const cb: Contact = { self: b, other: a, otherKind: kindOf(a, h1), started, point, normal: normal.clone().negate(), speed }; for (const f of lb) f(cb); }
    for (const f of L.all) f(ca);
  }

  // ------------------------------------------------------------------ ragdolls
  /** a chain of bodies jointed together (combat: beast skeletons from life/anatomy). Parts are posed in world space;
   *  joints take a world anchor. Jointed neighbours do not collide with each other. */
  addRagdoll(spec: RagdollSpec): Ragdoll {
    const R = this.R, kind = spec.kind ?? 'ragdoll', parts: Record<string, PBody> = {}, joints: RAPIER.ImpulseJoint[] = [];
    for (const p of spec.parts) {
      parts[p.name] = this.addBody({
        kind, pos: p.pos, rot: p.rot, vel: spec.vel, shapes: [{ shape: p.shape, density: p.density ?? 1000, friction: p.friction ?? 0.8 }],
        obj: p.obj ?? null, group: spec.group ?? G.RAGDOLL, collide: spec.collide ?? G.ALL, damping: spec.damping ?? [0.05, 0.6],
        events: true, expire: 'freeze', data: spec.data,
      });
    }
    const pairs = new Map<string, RAPIER.ImpulseJoint>();
    for (const j of spec.joints) {
      const A = parts[j.a], B = parts[j.b]; if (!A || !B) continue;
      const la = A.toLocal(j.at), lb = B.toLocal(j.at);
      let data: RAPIER.JointData;
      if (j.type === 'hinge') {
        const ax = _v.set(j.axis?.x ?? 1, j.axis?.y ?? 0, j.axis?.z ?? 0).normalize().applyQuaternion(_qi.copy(A.q1).invert());
        data = R.JointData.revolute({ x: la.x, y: la.y, z: la.z }, { x: lb.x, y: lb.y, z: lb.z }, { x: ax.x, y: ax.y, z: ax.z });
        if (j.limits) { data.limitsEnabled = true; data.limits = [j.limits[0], j.limits[1]]; }
      } else if (j.type === 'fixed') {
        const qa = _qi.copy(A.q1).invert().multiply(B.q1);
        data = R.JointData.fixed({ x: la.x, y: la.y, z: la.z }, { x: qa.x, y: qa.y, z: qa.z, w: qa.w }, { x: lb.x, y: lb.y, z: lb.z }, { x: 0, y: 0, z: 0, w: 1 });
      } else data = R.JointData.spherical({ x: la.x, y: la.y, z: la.z }, { x: lb.x, y: lb.y, z: lb.z });
      const jt = this.world.createImpulseJoint(data, A.rb, B.rb, true);
      jt.setContactsEnabled(false);
      joints.push(jt); pairs.set(`${j.a}|${j.b}`, jt);
    }
    const self = this;
    return {
      parts, joints,
      impulse(part, imp, at) { const b = parts[part]; if (b) self.impulse(b, imp, at); },
      sever(a, b) {
        const jt = pairs.get(`${a}|${b}`) ?? pairs.get(`${b}|${a}`); if (!jt) return false;
        // (a joint Rapier dropped with one of its bodies is not removed again: its bodies are gone, and waking them panics)
        if (jt.isValid()) self.world.removeImpulseJoint(jt, true); pairs.delete(`${a}|${b}`); pairs.delete(`${b}|${a}`);
        const i = joints.indexOf(jt); if (i >= 0) joints.splice(i, 1);
        return true;
      },
      remove() { for (const jt of joints) if (jt.isValid()) self.world.removeImpulseJoint(jt, false); joints.length = 0; for (const b of Object.values(parts)) self.remove(b); },
    };
  }
  /** a fixed body at the origin with no colliders: what joints to "the world" hang from */
  private anchor: PBody | null = null;
  /** a hinge between two bodies (or a body and the world when `a` is null): local anchors from a world point; limits
   *  in radians from the pose it was made in */
  hinge(a: PBody | null, b: PBody, at: V3, axis: V3, limits?: [number, number]): RAPIER.ImpulseJoint {
    const R = this.R;
    const A = a ?? (this.anchor ??= this.addBody({ kind: 'anchor', type: 'fixed', pos: { x: 0, y: 0, z: 0 }, shapes: [] }));
    const la = A.toLocal(at), lb = b.toLocal(at);
    const ax = _v.set(axis.x, axis.y, axis.z).normalize().applyQuaternion(_qi.copy(A.q1).invert());
    const data = R.JointData.revolute({ x: la.x, y: la.y, z: la.z }, { x: lb.x, y: lb.y, z: lb.z }, { x: ax.x, y: ax.y, z: ax.z });
    if (limits) { data.limitsEnabled = true; data.limits = [limits[0], limits[1]]; }
    const jt = this.world.createImpulseJoint(data, A.rb, b.rb, true);
    jt.setContactsEnabled(false);
    return jt;
  }
  unjoint(j: RAPIER.ImpulseJoint) { try { this.world.removeImpulseJoint(j, true); } catch { /* already gone */ } }

  // ------------------------------------------------------------------ stepping
  private readPose(b: PBody) {
    const t = b.rb.translation(), r = b.rb.rotation();
    b.p1.set(t.x, t.y, t.z); b.q1.set(r.x, r.y, r.z, r.w);
  }
  /** advance by simDt (0 when paused: the last poses hold) and draw every moving body at its interpolated pose */
  update(simDt: number) {
    if (simDt > 0) {
      this.hCheckT -= simDt;
      if (this.hCheckT <= 0) { this.hCheckT = 1; this.checkTerrain(); this.unbury(); }
      this.acc += Math.min(simDt, STEP * this.maxSteps);
      const t0 = performance.now();
      let n = 0;
      while (this.acc >= STEP) { this.acc -= STEP; this.stepOnce(); n++; }
      const ms = performance.now() - t0;
      if (n) { const per = ms / n; this.stats.ms = per; this.stats.avg = this.stats.avg * 0.95 + per * 0.05; this.stats.peak = Math.max(this.stats.peak * 0.995, per); }
      this.chips?.update(simDt);
    }
    // interpolate between the last two steps
    const a = this.acc / STEP;
    for (const b of this.bodies.values()) {
      const o = b.obj; if (!o || b.frozen || b.fixed) continue;
      if (b.rb.isSleeping() && b.p0.equals(b.p1)) { if (!b.drawn) { b.drawn = true; o.position.copy(b.p1); o.quaternion.copy(b.q1); } continue; }
      b.drawn = false;
      o.position.lerpVectors(b.p0, b.p1, a);
      o.quaternion.slerpQuaternions(b.q0, b.q1, a);
    }
  }
  private stepOnce() {
    let awake = 0;
    for (const b of this.bodies.values()) {
      if (b.frozen || b.fixed) continue;
      if (b.rb.isSleeping()) { b.p0.copy(b.p1); b.q0.copy(b.q1); continue; }
      awake++;
      b.p0.copy(b.p1); b.q0.copy(b.q1);
      if (b.rb.isDynamic()) { const v = b.rb.linvel(); b.vPrev.set(v.x, v.y, v.z); }
    }
    this.world.step(this.eq);
    this.qDirty = false;
    this.time += STEP;
    this.stats.steps++;
    for (const b of this.bodies.values()) {
      if (b.frozen || b.fixed || b.rb.isSleeping()) continue;
      this.readPose(b);
      // settling: a body that has barely moved for 0.6 s is put to sleep (Rapier's own thresholds are conservative)
      if (b.settle && b.rb.isDynamic()) {
        const v = b.rb.linvel(), w = b.rb.angvel();
        if (v.x * v.x + v.y * v.y + v.z * v.z < 0.02 && w.x * w.x + w.y * w.y + w.z * w.z < 0.06) { b.still += STEP; if (b.still > 0.6) { b.rb.sleep(); b.still = 0; } }
        else b.still = 0;
      }
      // fell through the world (a blast at the region's edge): gone
      if (b.p1.y < -60) { this.remove(b); continue; }
    }
    // the events are read out first and the listeners run after the drain: a listener that removes a body (a blast, a
    // kill) or asks the world for a contact pair while Rapier still holds the event queue made the wasm panic
    // ('unreachable'), after which every physics call failed ('recursive use of an object') for the rest of the game
    const ev = this.evBuf; ev.length = 0;
    this.eq.drainCollisionEvents((h1, h2, started) => { ev.push(h1, h2, started ? 1 : 0); });
    for (let i = 0; i < ev.length; i += 3) { try { this.dispatch(ev[i], ev[i + 1], ev[i + 2] === 1); } catch (e) { console.error('contact listener', e); } }
    this.stats.live = this.live.length; this.stats.awake = awake; this.stats.bodies = this.bodies.size;
  }
  dispose() {
    for (const b of [...this.bodies.values()]) { b.obj?.removeFromParent(); }
    this.bodies.clear(); this.byCol.clear(); this.live.length = 0;
    try { this.eq.free(); this.world.free(); } catch { /* freed */ }
  }
}
