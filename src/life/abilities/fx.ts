// How the weird abilities look: particles (game/fx.ts pools), ground decals (the gore layer's splats), physics spray
// bodies (src/physics: droplets that fly on Rapier and splat where they land, quills that stick, a writhing dropped
// tail, a burst body's remnant) and a few small modelled pieces (a barbed quill, a droplet, a tail). Everything is
// sized in metres off the user's body and coloured from the ability's own colours or the user's species.
import * as THREE from 'three';
import { gbuf } from '../../gfx/gbuf';
import type { Creature } from '../../game/creature';
import type { PhysicsWorld, PBody } from '../../physics/world';
import { G as PG } from '../../physics/world';
import type { FaunaHost } from './host';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ------------------------------------------------------------------------------------------------ sockets
/** where an ability comes out of the body, in world space. Models built from the creature standard have named sockets
 *  (anatomy/real/types.ts SOCKETS: eyeL, eyeR, mouth, tailTip, back, head, chest, hips; each a rest point riding its
 *  bone), used first; older models fall back on their rig's bones. */
const STD: Record<string, readonly string[]> = { eyes: ['eyeR', 'eyeL'], mouth: ['mouth'], tail: ['tailTip'], back: ['back'], head: ['head'], body: ['chest'], hips: ['hips'] };
type StdModel = { real?: { sockets: Partial<Record<string, { bone: number; at: [number, number, number] }>> }; restWorld?: [number, number, number][] };
export function socketPos(c: Creature, s: string, out = new THREE.Vector3(), side = 0): THREE.Vector3 {
  const M = c.sp.model as unknown as StdModel, std = STD[s];
  if (M.real && M.restWorld && std) {
    const k = M.real.sockets[std[std.length > 1 && side > 0 ? 1 : 0]];
    const bone = k ? c.anim.bones[k.bone] : null;
    if (k && bone) {
      const r = M.restWorld[k.bone];
      bone.updateWorldMatrix(true, false);
      return out.set(k.at[0] - r[0], k.at[1] - r[1], k.at[2] - r[2]).applyMatrix4(bone.matrixWorld);
    }
  }
  const m = c.mesh as THREE.Object3D & { userData: { sockets?: Record<string, THREE.Object3D> } };
  m.updateMatrixWorld(true);
  const named = m.userData.sockets?.[s] ?? (m.getObjectByName('socket_' + s) as THREE.Object3D | undefined);
  if (named) return named.getWorldPosition(out);
  const rig = c.anim.rig, B = c.anim.bones, h = c.sp.pheno.height * c.growth, L = c.size;
  const bonePos = (i: number) => (i >= 0 && B[i] ? B[i].getWorldPosition(out) : null);
  const fwd = _w.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
  switch (s) {
    case 'eyes': {
      const e = rig.eyes.length ? rig.eyes[side > 0 ? Math.min(1, rig.eyes.length - 1) : 0] : null;
      if (e && bonePos(e.bone)) return out;
      if (bonePos(rig.head)) return out.addScaledVector(fwd, L * 0.08).add(_v.set(0, h * 0.05, 0));
      break;
    }
    case 'mouth': {
      if (rig.jaw >= 0 && bonePos(rig.jaw)) return out.addScaledVector(fwd, L * 0.06);
      if (bonePos(rig.head)) return out.addScaledVector(fwd, L * 0.12);
      break;
    }
    case 'head': if (bonePos(rig.head)) return out.add(_v.set(0, h * 0.12, 0)); break;
    case 'tail': {
      if (rig.tail.length && bonePos(rig.tail[rig.tail.length - 1])) return out;
      return out.set(c.x, c.y + c.air + h * 0.45, c.z).addScaledVector(fwd, -L * 0.5);
    }
    case 'back': {
      const sp = rig.spine.length ? rig.spine[Math.floor(rig.spine.length / 2)] : -1;
      if (bonePos(sp)) return out.add(_v.set(0, h * 0.18, 0));
      break;
    }
    case 'feet': return out.set(c.x, c.y + 0.05, c.z).addScaledVector(fwd, L * 0.25);
  }
  return out.set(c.x, c.y + c.air + h * 0.5, c.z);
}
/** the creature's centre (chest height) */
export const centre = (c: Creature, out = new THREE.Vector3()) => out.set(c.x, c.y + c.air + c.sp.pheno.height * c.growth * 0.5, c.z);

// ------------------------------------------------------------------------------------------------ small models
let quillGeo: THREE.BufferGeometry | null = null, dropGeo: THREE.BufferGeometry | null = null;
const MATS = new Map<string, THREE.Material>();
function mat(key: string, make: () => THREE.Material) { let m = MATS.get(key); if (!m) { m = make(); MATS.set(key, m); } return m; }
/** a porcupine quill: a long tapered shaft, banded cream and near-black, a barbed point (vertex colours) */
function quillGeometry() {
  if (quillGeo) return quillGeo;
  const seg = 6, rings = [0, 0.04, 0.14, 0.2, 0.3, 0.36, 0.44, 0.47], L = 0.42;
  const rad = (t: number) => (t < 0.06 ? 0.004 + t * 0.12 : 0.011 * (1 - Math.pow(Math.max(0, t - 0.3) / 0.7, 1.4)) + 0.0006);
  const band = (t: number) => (t > 0.86 ? 0x2a2018 : t > 0.62 && t < 0.74 ? 0x2a2018 : t > 0.34 && t < 0.42 ? 0x3a2e22 : 0xe4dcc0);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const ts = [...rings.map((r) => r / 0.47 * 0.3), 0.36, 0.46, 0.58, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.97, 1];
  ts.forEach((t) => { const r = rad(t); _c.set(band(t)); for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, t * L); col.push(_c.r, _c.g, _c.b); } });
  for (let i = 0; i < ts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg, c2 = a + seg, d = b + seg; idx.push(a, c2, b, b, c2, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.translate(0, 0, -L * 0.6);
  return (quillGeo = g);
}
function dropGeometry() { return (dropGeo ??= new THREE.IcosahedronGeometry(1, 0)); }
const litMat = (key: string, o: THREE.MeshLambertMaterialParameters) => mat(key, () => gbuf(new THREE.MeshLambertMaterial(o), 1));

// ------------------------------------------------------------------------------------------------ physics droplets
/** a spray body: a glob of blood, venom, oil or glue flying on Rapier; it splats a decal where it lands */
export interface Glob { body: PBody | null; p: THREE.Vector3; v: THREE.Vector3; col: number; size: number; t: number; mesh: THREE.Mesh | null; done: boolean }
export class Sprays {
  globs: Glob[] = [];
  private offs: (() => void)[] = [];
  constructor(readonly host: FaunaHost) {}
  /** launch a glob from p with velocity v; physics when the world is up, a ballistic step otherwise */
  glob(p: THREE.Vector3, v: THREE.Vector3, col: number, size: number) {
    if (this.globs.length > 90) { const g = this.globs.shift()!; this.end(g, false); }
    const mesh = new THREE.Mesh(dropGeometry(), litMat('drop' + col, { color: col, flatShading: true }));
    mesh.scale.setScalar(size); mesh.castShadow = false;
    const P = this.host.physics();
    const g: Glob = { body: null, p: p.clone(), v: v.clone(), col, size, t: 0, mesh, done: false };
    if (P) {
      g.body = P.addBody({ kind: 'fauna-glob', pos: p, vel: v, shapes: [{ shape: { t: 'ball', r: Math.max(0.02, size) }, density: 1000 }], obj: mesh,
        group: PG.CHIP, collide: PG.TERRAIN | PG.STATIC | PG.TRUNK | PG.DEBRIS, events: true, budget: false, settle: false, data: g, damping: [0.15, 0.5] });
      this.ensureContact(P);
    } else { this.host.world.scene.add(mesh); mesh.position.copy(p); }
    this.globs.push(g);
  }
  private hooked = new WeakSet<PhysicsWorld>();
  private ensureContact(P: PhysicsWorld) {
    if (this.hooked.has(P)) return;
    this.hooked.add(P);
    this.offs.push(P.onContact('fauna-glob', (k) => { if (!k.started || !k.self) return; const g = k.self.data as Glob; if (g && !g.done) this.end(g, true); }));
  }
  private end(g: Glob, splat: boolean) {
    if (g.done) return; g.done = true;
    const at = g.body ? g.body.pos : g.p;
    if (splat) this.host.gore()?.splat(at.x, at.z, 0.12 + g.size * 4, g.col, { cell: 4 + Math.floor(Math.random() * 4), rot: Math.atan2(g.v.z, g.v.x), stretch: 1.4 });
    const P = this.host.physics();
    if (g.body && P && !g.body.removed) P.remove(g.body);
    g.mesh?.removeFromParent();
  }
  update(dt: number) {
    const R = this.host.world.region;
    for (const g of this.globs) {
      if (g.done) continue;
      g.t += dt;
      if (!g.body) {
        g.v.y -= 9.8 * dt; g.p.addScaledVector(g.v, dt); g.mesh?.position.copy(g.p);
        if (g.p.y <= R.heightAt(g.p.x, g.p.z)) { g.p.y = R.heightAt(g.p.x, g.p.z); this.end(g, true); }
      } else if (g.body.removed) g.done = true;
      else if (g.body.pos.y < R.heightAt(g.body.pos.x, g.body.pos.z) + 0.05 || g.t > 3) this.end(g, true);
    }
    this.globs = this.globs.filter((g) => !g.done);
  }
  dispose() { for (const g of this.globs) this.end(g, false); for (const f of this.offs) f(); this.offs = []; }
}

// ------------------------------------------------------------------------------------------------ quills
export interface Quill { body: PBody | null; mesh: THREE.Mesh; p: THREE.Vector3; v: THREE.Vector3; t: number; by: Creature; dmg: number; stuck: Creature | null; life: number; done: boolean }
export class Quills {
  list: Quill[] = [];
  constructor(readonly host: FaunaHost) {}
  fire(by: Creature, from: THREE.Vector3, v: THREE.Vector3, dmg: number) {
    if (this.list.length > 60) this.drop(this.list.shift()!);
    const mesh = new THREE.Mesh(quillGeometry(), litMat('quill', { vertexColors: true }));
    mesh.castShadow = true;
    const q: Quill = { body: null, mesh, p: from.clone(), v: v.clone(), t: 0, by, dmg, stuck: null, life: 26, done: false };
    this.host.world.scene.add(mesh);
    this.list.push(q);
    return q;
  }
  private drop(q: Quill) { q.done = true; q.mesh.removeFromParent(); const P = this.host.physics(); if (q.body && P && !q.body.removed) P.remove(q.body); }
  /** flight: a swept test against creatures each step (they are not physics bodies), the terrain stops it point-first */
  update(dt: number, onHit: (q: Quill, c: Creature) => void) {
    const W = this.host.world, R = W.region;
    for (const q of this.list) {
      if (q.done) continue;
      q.t += dt;
      if (q.t > q.life) { this.drop(q); continue; }
      if (q.stuck) {
        // stuck in a hide: rides along with the body until it is shaken loose or the body is gone
        const c = q.stuck;
        if (c.dead && c.rot > 30 || !c.mesh.parent) { this.drop(q); continue; }
        continue;
      }
      if (q.v.lengthSq() < 0.01) continue;
      const steps = 3;
      for (let s = 0; s < steps && !q.stuck && q.v.lengthSq() > 0.01; s++) {
        const h = dt / steps;
        q.v.y -= 9.8 * h; q.p.addScaledVector(q.v, h);
        let hit: Creature | null = null;
        W.near(q.p.x, q.p.z, 2, (o) => {
          if (hit || o === q.by || o.dead) return;
          const cy = o.y + o.air + o.sp.pheno.height * o.growth * 0.5, r = o.radius + 0.1, rh = o.sp.pheno.height * o.growth * 0.6;
          if ((o.x - q.p.x) ** 2 + (o.z - q.p.z) ** 2 < r * r && Math.abs(q.p.y - cy) < rh) hit = o;
        });
        if (hit) {
          const c = hit as Creature;
          q.stuck = c;
          // into the hide, point first, a third of its length in
          c.mesh.updateMatrixWorld(true);
          const local = c.mesh.worldToLocal(q.p.clone().addScaledVector(q.v.clone().normalize(), 0.08));
          q.mesh.removeFromParent(); c.mesh.add(q.mesh);
          q.mesh.position.copy(local);
          const dirL = q.v.clone().normalize().applyQuaternion(c.mesh.getWorldQuaternion(new THREE.Quaternion()).invert());
          q.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirL);
          q.mesh.scale.setScalar(1 / Math.max(0.2, c.mesh.scale.x));
          q.life = q.t + 40;
          onHit(q, c);
          break;
        }
        const gy = R.heightAt(q.p.x, q.p.z);
        if (q.p.y <= gy + 0.02) {
          // into the ground, point first, at the angle it came in
          q.p.y = gy + 0.04; q.mesh.position.copy(q.p);
          q.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), q.v.clone().normalize());
          q.v.set(0, 0, 0);
          this.host.fx.burst(q.p.x, gy + 0.03, q.p.z, 3, 0x8a7458, { speed: 0.6, up: 0.8, size: 1.6, life: 0.4, grav: 8 });
          break;
        }
      }
      if (!q.stuck && q.v.lengthSq() > 0.01) { q.mesh.position.copy(q.p); q.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v.copy(q.v).normalize()); }
    }
    this.list = this.list.filter((q) => !q.done);
  }
  dispose() { for (const q of this.list) this.drop(q); this.list = []; }
}

// ------------------------------------------------------------------------------------------------ the dropped tail
/** a shed tail: a tapered, banded chain in the owner's colours that thrashes on the ground (and a physics body when
 *  the world is up, so a blast or a passing foot kicks it); predators go for it */
export interface Decoy { group: THREE.Group; segs: THREE.Mesh[]; body: PBody | null; x: number; z: number; t: number; life: number; owner: Creature; done: boolean; ph: number }
export function makeTail(host: FaunaHost, c: Creature, at: THREE.Vector3, dir: THREE.Vector3): Decoy {
  // the girth from the body's length, held to a tail's proportion of the body (the real models' phenotype lengths run
  // in other units: unclamped, a Woolpuff's dropped tail came out metres thick, a black disc over the beast)
  const col = c.sp.design.colors, L = Math.max(0.25, Math.min(1.4, c.size * 0.45)), n = 7;
  const r0 = Math.max(0.025, Math.min((c.sp.pheno.length || 1) * 0.05 * c.growth, Math.max(0.035, Math.min(L * 0.14, c.radius * 0.16))));
  const group = new THREE.Group(), segs: THREE.Mesh[] = [];
  let parent: THREE.Object3D = group;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, ra = r0 * (1 - t0 * 0.85), rb = r0 * (1 - t1 * 0.85), len = L / n;
    const geo = new THREE.CylinderGeometry(rb, ra, len, 7, 1);
    geo.rotateX(Math.PI / 2); geo.translate(0, 0, len / 2);
    const band = i % 2 ? col.pattern : col.base;
    const m = new THREE.Mesh(geo, litMat('tail' + band, { color: band, flatShading: true }));
    m.castShadow = true;
    if (i === 0) {
      // the raw end: flesh and a white bone stub
      const stump = new THREE.Mesh(new THREE.CircleGeometry(ra * 0.95, 8), litMat('stump', { color: 0xb04848, side: THREE.DoubleSide }));
      stump.rotation.y = Math.PI; m.add(stump);
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(ra * 0.25, ra * 0.25, ra * 0.6, 5), litMat('bone', { color: 0xe6dcc4 }));
      bone.rotation.x = Math.PI / 2; bone.position.z = -ra * 0.2; m.add(bone);
    }
    if (i > 0) m.position.z = L / n;
    parent.add(m); segs.push(m); parent = m;
  }
  group.position.copy(at); group.rotation.y = Math.atan2(dir.x, dir.z) + Math.PI;
  host.world.scene.add(group);
  const P = host.physics();
  let body: PBody | null = null;
  if (P) {
    const holder = new THREE.Group(); holder.add(group); group.position.set(0, 0, -L / 2); group.rotation.set(0, 0, 0);
    body = P.addBody({ kind: 'fauna-tail', pos: at, vel: { x: -dir.x * 1.5, y: 1.2, z: -dir.z * 1.5 }, spin: { x: 0, y: rnd(-6, 6), z: 0 },
      rot: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(dir.x, dir.z) + Math.PI),
      shapes: [{ shape: { t: 'capsule', hh: L * 0.4, r: r0 }, rot: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), density: 900 }],
      obj: holder, group: PG.DEBRIS, collide: PG.TERRAIN | PG.STATIC | PG.TRUNK | PG.DEBRIS, budget: true, expire: 'remove', damping: [0.6, 1.2] });
  }
  return { group, segs, body, x: at.x, z: at.z, t: 0, life: 14, owner: c, done: false, ph: Math.random() * 6 };
}
/** the tail thrashes: a travelling wave down the chain that dies away over its life */
export function wriggle(d: Decoy, dt: number) {
  d.t += dt;
  const k = Math.max(0, 1 - d.t / d.life);
  d.segs.forEach((m, i) => { if (i === 0) return; m.rotation.y = Math.sin(d.t * 13 - i * 0.9 + d.ph) * 0.55 * k * (0.4 + i * 0.12); m.rotation.x = Math.sin(d.t * 7 + i) * 0.12 * k; });
  if (d.body && !d.body.removed) { d.x = d.body.pos.x; d.z = d.body.pos.z; } else { d.x = d.group.getWorldPosition(_v).x; d.z = _v.z; }
}

// ------------------------------------------------------------------------------------------------ particle looks
/** a stream of fluid along a ballistic arc: a dense core of small drops and a fringe of fine mist */
export function jet(host: FaunaHost, from: THREE.Vector3, dir: THREE.Vector3, speed: number, n: number, col: number, col2: number, o: { cone?: number; size?: number } = {}) {
  const fx = host.fx, cone = o.cone ?? 0.06, sz = o.size ?? 1.6;
  fx.spray(from.x, from.y, from.z, dir.x, dir.y, dir.z, n, col, { speed, cone, size: sz, life: 0.9, grav: 9.8, drag: 0.2, jitter: 0.02 });
  fx.spray(from.x, from.y, from.z, dir.x, dir.y, dir.z, Math.ceil(n * 0.45), col2, { speed: speed * 0.85, cone: cone * 2.2, size: sz * 0.7, life: 0.6, grav: 9.8, drag: 0.6, jitter: 0.03 });
}
/** a cloud that hangs and spreads (ink, spores): many slow, long-lived particles with drag */
export function cloud(host: FaunaHost, x: number, y: number, z: number, r: number, n: number, col: number, col2: number, glow = false) {
  const fx = host.fx;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.5;
    fx.spray(x + Math.cos(a) * d, y + Math.random() * r * 0.4, z + Math.sin(a) * d, Math.cos(a), 0.25, Math.sin(a), 1, i % 3 ? col : col2,
      { speed: r * 0.6, cone: 0.6, size: rnd(4, 7.5), life: rnd(4, 8), grav: glow ? -0.05 : 0.05, drag: 1.6, glow });
  }
}
/** a shock ring running out along the ground (a snap, a stomp, a burst) */
export function ring(host: FaunaHost, x: number, y: number, z: number, r: number, col: number, n = 42, glow = false, size = 2.6) {
  const fx = host.fx;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
    fx.spray(x + Math.cos(a) * 0.2, y + 0.06, z + Math.sin(a) * 0.2, Math.cos(a), 0.04, Math.sin(a), 1, col, { speed: r * 2.2, cone: 0.02, size, life: 0.45, grav: 0.5, drag: 2.4, glow });
  }
}
/** dust kicked up off the ground round a point */
export function dust(host: FaunaHost, x: number, z: number, r: number, n = 24) {
  const R = host.world.region, y = R.heightAt(x, z), col = R.pal.soil;
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, d = Math.random() * r; host.fx.spray(x + Math.cos(a) * d, y + 0.05, z + Math.sin(a) * d, Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4, 1, col, { speed: rnd(0.8, 2.2), cone: 0.4, size: rnd(3.5, 6), life: rnd(1, 2.2), grav: 0.4, drag: 1.8 }); }
}
/** the ground's colour under a point (camouflage takes it) */
export function groundColour(host: FaunaHost, x: number, z: number): number {
  const R = host.world.region, P = R.pal, i = Math.floor(z) * R.N + Math.floor(x), b = R.b[i];
  return [P.grass, P.grassDry, P.soil, P.rock, P.sand, P.mud, P.clay, P.snow, P.basalt, P.rock, P.crystal, P.soil, P.rock, P.basalt][b] ?? P.grass;
}
