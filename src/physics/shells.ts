// BREAKABLE SHELLS (V9 LEAD DECISIONS, PHYSICS): walls take damage and break into debris that settles and can be
// salvaged. A room's wall metre (rooms/shell.ts segment) has its material's hit points per metre; blasts (the physics
// world's explode) and anything calling damage() wear it down, and when it goes the metre is knocked out of the shell
// (Shell.broken: its frame, cladding and fittings read as not laid, so the room is open there and the renderer drops
// those members) and breaks into 4-8 convex chunks (fracture.ts) in the wall's own outside material, with the broken
// faces in its inside material. The chunks fly from the blow, tumble, settle and stay (frozen in place, not removed,
// when the body budget needs room). Half the material comes back: the claw (or the carrier's grab) picks the chunks
// up; the big ones that carry the recoverable half fly into the crate as items, the rest crumble to dust in the claw.
//
// Every standing metre is also a solid wall in the physics world (a fixed box, kind 'wall', data { room, seg }): debris,
// logs and falling trees stop against it, a raycast finds it, and a heavy body striking it does damage by its energy.
//
//   shells.damage(room, segIndex, amount, from?)  -> true when the metre broke
//   shells.hit(body, amount, from?)                the same for a raycast's 'wall' body
//   shells.roomOf(id)                              the room by id
//   shells.blast(at, r, power)                     every wall metre in reach (the world's explode calls it)
//   shells.breakSeg(room, segIndex, from?)         knock a metre out now
// Events: wall-broken { room, seg, x, z, chunks }, chunk-salvaged { item, n }.
import * as THREE from 'three';
import type { Game } from '../game/game';
import { G, type PBody, type PhysicsWorld, type V3 } from './world';
import type { Chips, ChipKind } from './chips';
import { fractureBox } from './fracture';
import type { ExtClaw } from '../colony/salvage';
import { roomsOf } from '../rooms/system';
import type { Room } from '../rooms/rooms';
import { SHELL_MATS, type ShellMatId } from '../rooms/materials';
import { WALL_SPLIT } from '../rooms/shell';
import { matMaterial } from '../gfx/mat';
import { sfx } from '../audio/audio';
import { vfx2d } from '../game/vfx2d';
import { ITEMS } from '../factory/items';
import type { RampName } from '../art/palette';

const WALL_H = 3;
/** per shell material: outside and broken-face textures, wall thickness, density, debris kind, dust */
const LOOK: Record<ShellMatId, { out: string; cut: string; t: number; rho: number; chip: ChipKind; dust: RampName }> = {
  plank: { out: 'plank', cut: 'wood_light', t: 0.16, rho: 520, chip: 'wood', dust: 'soil' },
  brick: { out: 'wall_brick', cut: 'concrete_b', t: 0.24, rho: 1800, chip: 'stone', dust: 'clay' },
  sheet_iron: { out: 'metal_sheet', cut: 'metal_dark', t: 0.1, rho: 1400, chip: 'metal', dust: 'rust' },
  concrete: { out: 'wall_concrete', cut: 'concrete_b', t: 0.25, rho: 2300, chip: 'stone', dust: 'stone' },
  steel: { out: 'q_steel_grey', cut: 'q_steel_dark', t: 0.12, rho: 2000, chip: 'metal', dust: 'steel' },
};
const SAVE_KEY = (seed: number) => `oddworld.shells.${seed}`;
const _c = new THREE.Vector3();

export interface ChunkRec { body: PBody; room: number; seg: number; mat: ShellMatId; item: string; n: number; size: number }

export class Shells {
  readonly chunks: ChunkRec[] = [];
  /** damage taken per wall metre ("room:seg") */
  private dmg = new Map<string, number>();
  private mats = new Map<string, THREE.Material[]>();
  /** broken metres per room id, with their fracture seeds (the save) */
  private broken = new Map<number, Map<number, number>>();
  /** per room: the fraction of an item owed to the next chunks (half of what each broken metre was made of) */
  private carry = new Map<number, number>();
  private dirty = false; private saveT = 7;
  /** the standing metres' colliders ("room:seg") */
  private walls = new Map<string, PBody>();
  private syncT = 0;
  private pending: (() => void)[] = [];
  constructor(readonly g: Game, readonly P: PhysicsWorld, readonly chips: Chips | null) {
    P.onExplode((at, r, power) => this.blast(at, r, power));
    // a heavy body striking a wall: damage by its kinetic energy (a felled trunk breaks a plank wall, a thrown crate
    // dents brick)
    P.onContact('wall', (c) => {
      if (!c.started || !c.other || c.speed < 2.5) return;
      const d = c.self?.data as { room: number; seg: number } | undefined, r = d && this.roomOf(d.room); if (!r) return;
      const m = c.other.dynamic ? c.other.mass() : 0, e = 0.5 * m * c.speed * c.speed;
      // after the step (the world is not changed while its events drain)
      const from = { x: c.point.x - c.normal.x, y: c.point.y, z: c.point.z - c.normal.z };
      if (e > 400) this.pending.push(() => this.damage(r, d.seg, e / 100, from));
    });
    if (g.opts.resumeColony) queueMicrotask(() => this.restore()); else this.clearSave();
  }
  private rooms(): Room[] { return roomsOf(this.g)?.set.list ?? []; }
  roomOf(id: number): Room | null { return this.rooms().find((r) => r.id === id) ?? null; }
  /** damage the wall a raycast or contact found (a body of kind 'wall') */
  hit(b: PBody, amount: number, from?: V3): boolean {
    const d = b.data as { room: number; seg: number } | undefined, r = d && this.roomOf(d.room);
    return r ? this.damage(r, d.seg, amount, from) : false;
  }
  private matsOf(m: ShellMatId): THREE.Material[] {
    let x = this.mats.get(m);
    if (!x) { const L = LOOK[m] ?? LOOK.plank; x = [matMaterial(L.out, { hd: 2 }), matMaterial(L.cut, { hd: 2 })]; this.mats.set(m, x); }
    return x;
  }
  /** a wall metre standing: its cladding laid, not broken */
  private standing(r: Room, seg: number) {
    const sh = r.shell; if (sh.broken.has(seg)) return false;
    // a door or window metre holds (its frame and lintel): blasts take the plain wall round it
    const key = sh.plan.segs[seg]?.key; if (r.openings.some((o) => o.seg === key)) return false;
    const p = sh.plan.pieces.find((q) => q.seg === seg && q.kind === 'clad');
    return !!p && sh.progress(p.i) >= 0.99;
  }
  /** the wall metre's frame: centre, along, up, out (outward normal) */
  private frame(r: Room, seg: number) {
    const s = r.shell.plan.segs[seg];
    return { c: new THREE.Vector3(s.mx, r.y + WALL_H / 2, s.mz), along: new THREE.Vector3(s.dx, 0, s.dz), out: new THREE.Vector3(s.nx, 0, s.nz), len: Math.hypot(s.x1 - s.x0, s.z1 - s.z0) };
  }

  // ------------------------------------------------------------------ damage
  damage(r: Room, seg: number, amount: number, from?: V3): boolean {
    if (!this.standing(r, seg) || amount <= 0) return false;
    const k = `${r.id}:${seg}`, d = (this.dmg.get(k) ?? 0) + amount;
    this.dmg.set(k, d);
    if (d < (SHELL_MATS[r.mat]?.hpPerM ?? 60)) {
      // a dent: grit off the face
      const f = this.frame(r, seg), L = LOOK[r.mat] ?? LOOK.plank;
      this.chips?.spray(L.chip, f.c.clone().addScaledVector(f.out, from && (from.x - f.c.x) * f.out.x + (from.z - f.c.z) * f.out.z < 0 ? -L.t : L.t), 4, { dir: from ? { x: f.c.x - from.x, y: 0.4, z: f.c.z - from.z } : undefined, speed: 2.5, spread: 0.7 });
      return false;
    }
    this.breakSeg(r, seg, from);
    return true;
  }
  /** a blast: every standing wall metre within r takes (1 - d / r)^2 x power x 12 */
  blast(at: THREE.Vector3, r: number, power: number) {
    for (const room of this.rooms()) {
      for (const s of room.shell.plan.segs) {
        const cy = room.y + WALL_H / 2, d = Math.hypot(s.mx - at.x, (cy - at.y) * 0.6, s.mz - at.z);
        if (d > r) continue;
        this.damage(room, s.i, (1 - d / r) ** 2 * power * 12, at);
      }
    }
  }
  /** knock a wall metre out: the shell opens there, the metre flies apart in chunks */
  breakSeg(r: Room, seg: number, from?: V3, seed?: number, quiet = false) {
    const sh = r.shell; if (sh.broken.has(seg) && seed === undefined) return;
    sh.broken.add(seg);
    const wk = `${r.id}:${seg}`, wb = this.walls.get(wk); if (wb) { this.P.remove(wb); this.walls.delete(wk); }
    const sd = seed ?? ((r.id * 7919 + seg * 104729 + Math.floor(this.P.time * 10)) | 0);
    let m = this.broken.get(r.id); if (!m) this.broken.set(r.id, (m = new Map())); m.set(seg, sd);
    this.dirty = true;
    if (quiet) return;
    this.spawn(r, seg, sd, from);
  }
  /** the chunks of a broken metre, flung from the blow */
  private spawn(r: Room, seg: number, sd: number, from?: V3, poses?: number[][]) {
    const f = this.frame(r, seg), L = LOOK[r.mat] ?? LOOK.plank, mats = this.matsOf(r.mat);
    const n = 4 + (Math.abs(sd) % 5);
    // the wall body as the kits build it: on the footing's damp course (6 cm) to just under the plate
    // at a corner the wall round the corner holds the end: the broken body stops short of it
    const sg = r.shell.plan.segs[seg], e0 = sg.corner0 ? L.t / 2 : 0, e1 = sg.corner1 ? L.t / 2 : 0;
    const h = WALL_H - 0.16, parts = fractureBox(f.len - e0 - e1, h, L.t, n, sd);
    // the wall frame as a rotation: x along the wall, y up, z = x cross y (the box is symmetric through the wall)
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.along, up, new THREE.Vector3().crossVectors(f.along, up)));
    const origin = new THREE.Vector3(f.c.x, r.y + 0.06 + h / 2, f.c.z).addScaledVector(f.along, (e0 - e1) / 2);
    // half the metre's material (its frame and cladding; the footing stays in the ground) comes back, carried by the
    // biggest chunks as whole items; the fraction left over rides on to the room's next broken metre
    const item = SHELL_MATS[r.mat]?.item ?? 'plank';
    let units = 0;
    if (!poses) { const owed = (this.carry.get(r.id) ?? 0) + 0.5 * f.len * (WALL_SPLIT.frame + WALL_SPLIT.clad); units = Math.min(parts.length, Math.floor(owed + 1e-6)); this.carry.set(r.id, owed - units); }
    const order = parts.map((p, i) => [p.vol, i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
    const carry = new Set(order.slice(0, units));
    const push = from ? new THREE.Vector3(f.c.x - from.x, 0, f.c.z - from.z) : f.out.clone();
    const pl = push.length(); if (pl > 1e-3) push.multiplyScalar(1 / pl);
    const kick = from ? Math.max(0.5, 6 - pl * 0.8) : 1.2;
    parts.forEach((p, i) => {
      const mesh = new THREE.Mesh(p.geo, mats); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'wall-chunk';
      const P0 = poses?.[i];
      const wc = p.centre.clone().applyQuaternion(q);
      const vel = P0 ? undefined : { x: push.x * kick * (0.6 + Math.random() * 0.6) + (Math.random() - 0.5), y: 1 + Math.random() * 2 + (wc.y > 0 ? 1 : 0), z: push.z * kick * (0.6 + Math.random() * 0.6) + (Math.random() - 0.5) };
      const b = this.P.addBody({
        kind: 'chunk', pos: P0 ? { x: P0[0], y: P0[1], z: P0[2] } : origin, rot: P0 ? { x: P0[3], y: P0[4], z: P0[5], w: P0[6] } : { x: q.x, y: q.y, z: q.z, w: q.w },
        vel, spin: P0 ? undefined : { x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 6 },
        shapes: [{ shape: { t: 'hull', pts: p.hull } }], density: L.rho, friction: 0.8, restitution: 0.12, damping: [0.08, 0.35],
        obj: mesh, group: G.DEBRIS, events: true, expire: 'freeze', ccd: !P0,
      });
      const rec: ChunkRec = { body: b, room: r.id, seg, mat: r.mat, item, n: carry.has(i) ? 1 : 0, size: Math.cbrt(p.vol) };
      b.data = rec;
      this.chunks.push(rec);
      if (P0) b.rb.sleep();
      else this.P.onContact(b, (c) => { if (c.started && c.speed > 2.2) { const v = this.g.audible(c.point.x, c.point.z) * Math.min(1, c.speed / 7); if (v > 0.04) sfx('hit', 0.75 + Math.random() * 0.3, v * 0.35); } });
    });
    if (poses) return;
    // the burst
    const c = f.c, v = this.g.audible(c.x, c.z);
    sfx('crack', 0.7, v); sfx('hit', 0.6, v * 0.8);
    for (let k = 0; k < 3; k++) vfx2d.play('dust', c.x + f.along.x * (k - 1) * 0.4, r.y + 0.4 + k * 0.9, c.z + f.along.z * (k - 1) * 0.4, { scale: 1.6, ramp: L.dust, delay: k * 0.05 });
    this.chips?.spray(L.chip, c, 14, { dir: { x: push.x, y: 0.5, z: push.z }, speed: 4, spread: 0.8 });
    const ct = this.g.cam.target, dd = Math.hypot(c.x - ct.x, c.z - ct.z), sk = Math.max(0, 1 - dd / 40);
    if (sk > 0) this.g.cam.shake(0.06 * sk, 0.35);
    this.g.emit('wall-broken', { room: r.id, seg, x: c.x, z: c.z, chunks: parts.length });
  }

  // ------------------------------------------------------------------ salvage
  provider(x: number, z: number): ExtClaw | null {
    let best: ChunkRec | null = null, bd = Infinity;
    for (const ch of this.chunks) { const p = ch.body.com(_c), d = Math.hypot(p.x - x, p.z - z); if (d < 0.45 + ch.size * 0.6 && d < bd) { bd = d; best = ch; } }
    if (!best) return null;
    const ch = best;
    return {
      name: 'Wall rubble', item: ch.item, stroke: 1.2,
      done: () => this.pick(ch),
    };
  }
  /** a chunk comes up in the claw: one carrying the recoverable material flies to the crate, the rest crumbles */
  private pick(ch: ChunkRec): { n: number; obj?: THREE.Object3D } {
    if (ch.body.removed) return { n: 0 };
    const i = this.chunks.indexOf(ch); if (i >= 0) this.chunks.splice(i, 1);
    const p = ch.body.com(), obj = ch.body.obj;
    this.dirty = true;
    if (ch.n > 0 && ITEMS[ch.item]) {
      // the piece flies to the crate about its own middle: its geometry re-centred there
      if (obj && (obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh, local = m.worldToLocal(p.clone());
        m.geometry.translate(-local.x, -local.y, -local.z);
        m.position.copy(p); m.updateMatrixWorld();
      }
      ch.body.obj = null; this.P.remove(ch.body);
      this.g.emit('chunk-salvaged', { item: ch.item, n: ch.n });
      return { n: ch.n, obj: obj ?? undefined };
    }
    this.P.remove(ch.body);
    const L = LOOK[ch.mat] ?? LOOK.plank;
    vfx2d.play('dust', p.x, p.y, p.z, { scale: 0.9, ramp: L.dust });
    this.chips?.spray(L.chip, p, 5, { speed: 1.5, spread: 1, up: 0.8 });
    return { n: 0 };
  }

  // ------------------------------------------------------------------ the frame and the save
  update(dt: number) {
    if (this.pending.length) { const p = this.pending; this.pending = []; for (const f of p) f(); }
    this.syncT -= dt;
    if (this.syncT <= 0) { this.syncT = 0.5; this.syncWalls(); }
    // a demolished room's rubble stays (it is still material on the ground); its broken record goes
    if (this.broken.size) for (const id of [...this.broken.keys()]) if (!this.rooms().some((r) => r.id === id)) { this.broken.delete(id); this.dirty = true; }
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 10; if (this.dirty) this.save(); }
  }
  /** a fixed box for every standing metre (the frame and cladding laid, not broken), gone when it is not */
  private syncWalls() {
    const live = new Set<string>();
    for (const r of this.rooms()) for (const sg of r.shell.plan.segs) {
      if (!this.standing(r, sg.i)) continue;
      const k = `${r.id}:${sg.i}`; live.add(k);
      if (this.walls.has(k)) continue;
      // the wall body and its footing down into the ground (no slot under it for debris to wedge into)
      const f = this.frame(r, sg.i), L = LOOK[r.mat] ?? LOOK.plank, y0 = r.y - 0.4, y1 = r.y + WALL_H - 0.1, up = new THREE.Vector3(0, 1, 0);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.along, up, new THREE.Vector3().crossVectors(f.along, up)));
      this.walls.set(k, this.P.addBody({ kind: 'wall', type: 'fixed', pos: { x: f.c.x, y: (y0 + y1) / 2, z: f.c.z }, rot: { x: q.x, y: q.y, z: q.z, w: q.w }, shapes: [{ shape: { t: 'box', hx: f.len / 2, hy: (y1 - y0) / 2, hz: L.t / 2 } }], group: G.STATIC, events: true, data: { room: r.id, seg: sg.i } }));
    }
    for (const [k, b] of this.walls) if (!live.has(k)) { this.P.remove(b); this.walls.delete(k); }
  }
  private save() {
    this.dirty = false;
    const out = { v: 1, carry: [...this.carry], broken: [...this.broken].map(([id, m]) => [id, [...m]]), chunks: this.chunks.map((c) => { const p = c.body.pos, q = c.body.quat; return [c.room, c.seg, p.x, p.y, p.z, q.x, q.y, q.z, q.w, c.n]; }) };
    try { localStorage.setItem(SAVE_KEY(this.g.opts.seed), JSON.stringify(out)); } catch { /* storage off */ }
  }
  private restore() {
    let d: { v: number; carry?: [number, number][]; broken: [number, [number, number][]][]; chunks: number[][] } | null = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY(this.g.opts.seed)) ?? 'null'); } catch { d = null; }
    if (!d || d.v !== 1) return;
    for (const [id, k] of d.carry ?? []) this.carry.set(id, k);
    for (const [id, segs] of d.broken) {
      const r = this.rooms().find((q) => q.id === id); if (!r) continue;
      for (const [seg, sd] of segs) {
        this.breakSeg(r, seg, undefined, sd, true);
        // its chunks where they lay (re-made from the same seed, so each is the same piece)
        const lying = d.chunks.filter((c) => c[0] === id && c[1] === seg);
        if (!lying.length) continue;
        const before = this.chunks.length;
        this.spawn(r, seg, sd, undefined, lying.map((c) => c.slice(2, 9)));
        // only the pieces that were still there
        const made = this.chunks.slice(before);
        made.forEach((c, k) => { if (k >= lying.length) { this.P.remove(c.body); this.chunks.splice(this.chunks.indexOf(c), 1); } else c.n = lying[k][9]; });
      }
    }
  }
  private clearSave() { try { localStorage.removeItem(SAVE_KEY(this.g.opts.seed)); } catch { /* storage off */ } }
  dispose() { for (const b of this.walls.values()) this.P.remove(b); this.walls.clear(); for (const m of this.mats.values()) for (const x of m) x.dispose(); this.mats.clear(); }
}
