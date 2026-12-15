// SALVAGE AND HAND-MINING (V9 2.1): what the pod does with its own hands before it has a single machine.
//   The CLAW (the manipulator arm's 'claw' tool, tools.ts) works whatever is under its tip:
//     a wreck piece (src/models/debris.ts): DISMANTLE_S seconds of tearing, then the piece swings into the hold and
//       its yield goes to the stores (the wreck holds exactly 12 iron plate, 8 copper wire and 1 burner engine);
//     a seam: 1 ore every 2 s (tier 0 seams; harder ones want the drill arm), the seam depletes;
//     a rock: 1 gravel (broken stone) every 2 s (a log or stump gives wood), until nothing loose is left on it;
//     a tree: 1 wood every 2 s, the tree thins out.
//   ARM JOBS: an arm told to strip a piece or to work a spot (right-click, or the salvage queue) reaches there on its
//     own and works until done; a direct-controlled arm works while the left button is held.
//   THE CARRIER DRONE fetches what no arm reaches: it flies out, lowers its winch, cuts the piece free (DISMANTLE_S),
//     flies it home on the hook and drops it into the hold. Steered by hand, its WINCH HOOK tool does the same.
//   THE QUEUE: `all()` (SALVAGE WRECK) queues every piece left; free arms take what they reach, the carrier the rest.
//   PAST THE ARMS' REACH the carrier's winch grab hand-mines too (`droneMineAt`, right-click a seam, rock or tree out of
//     reach): it hovers over the spot, breaks off 1 lump per 2 s until the grab holds DRONE_LOAD, flies the lumps home,
//     and goes back until the source runs out (charging on the pad between runs when its battery is low).
//   WHERE THINGS GO: into a container in the arms' reach that takes them (a crate stood by the pod), else the hold.
//     The claw's lumps and the drone's grab fly straight into that crate; stripped pieces swing into the hold.
// Nothing here makes anything from nothing: every item comes off a piece, a seam, a rock or a tree that is there.
import * as THREE from 'three';
import type { Colony } from './colony';
import { TOUCH_Y, type Arm } from './arms';
import type { Drone } from './drones';
import { DISMANTLE_S, wreckIn, type Wreck, type WreckPiece } from '../models/debris';
import { ITEMS } from '../factory/items';
import { ORES } from '../world/geo/ores';
import type { RockPiece } from '../world/region';
import type { Container } from '../inv/container';
import { ARM_REACH, clawCanReach, type Storage } from '../inv/storage';
import { unitOf } from '../world/resources3d/piles';
import { meshesOf } from '../world/resources3d/mats';
import { gbuf } from '../gfx/gbuf';
import { sfx } from '../audio/audio';
import { vfx2d } from '../game/vfx2d';
import { floatText } from '../ui/floatText';
import { clamp } from '../core/rand';

/** seconds of claw work per ore, stone or log (V9: hand-mines 1 ore per 2 s) */
export const HAND_MINE_S = 2;
/** lumps the carrier's winch grab holds before it flies them home */
export const DRONE_LOAD = 10;
export type ArmJob = { k: 'salvage'; piece: WreckPiece } | { k: 'mine'; x: number; z: number };
export type ClawSource =
  | { k: 'piece'; p: WreckPiece; name: string }
  | { k: 'seam'; i: number; item: string; name: string }
  | { k: 'rock'; rock: RockPiece; item: string; name: string }
  | { k: 'tree'; i: number; item: string; name: string; ext?: ExtClaw }
  | { k: 'ext'; ext: ExtClaw; item: string; name: string };
/** a claw source another system provides (physics felling, src/world/fell.ts: a tree to fell, a felled trunk to buck,
 *  a log to pick up, a crown to strip). One with `tree` stands for that flora plant (its source stays k 'tree'). */
export interface ExtClaw {
  name: string; item: string; tree?: number;
  /** seconds per stroke (default HAND_MINE_S) */
  stroke?: number;
  /** the claw is on it for dt: effects; it may move the unit's job to where the work is */
  work?(dt: number, tip: THREE.Vector3, by: Arm | Drone): void;
  /** a stroke is done: how many lumps of `item` come off (0: the stroke only worked it) and the object that flies
   *  with the first (the piece itself, e.g. a log) */
  done(tip: THREE.Vector3, by: Arm | Drone): number | { n: number; obj?: THREE.Object3D };
}

// rock families (world/region RockMat order): granite, sandstone, basalt, limestone, wood, slate, tuff. The claw breaks
// off broken stone (gravel, what the first Smelter is built of); a wood "rock" is a log
const ROCK_NAME = ['Granite', 'Sandstone', 'Basalt', 'Limestone', 'Log', 'Slate', 'Tuff'];
const itemName = (id: string) => ITEMS[id]?.name ?? id;
const yieldText = (y: Readonly<Record<string, number>>) => Object.entries(y).map(([k, n]) => `${n} ${itemName(k).toUpperCase()}`).join(' · ');
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _ndc = new THREE.Vector2();

/** a flat ring draped on the ground (centre, radius, width, how much of it is drawn): the work marker */
class GroundRing {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  constructor(color: number, readonly N = 40) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array((N + 1) * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const idx: number[] = []; for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const mat = gbuf(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 0);
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
  }
  set(cx: number, cz: number, r: number, w: number, frac: number, gy: (x: number, z: number) => number, phase = 0) {
    const N = this.N, p = this.pos;
    for (let i = 0; i <= N; i++) {
      const a = phase + (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let k = 0; k < 2; k++) { const rr = r + (k ? w : 0), x = cx + c * rr, z = cz + s * rr, o = (i * 2 + k) * 3; p[o] = x; p[o + 1] = gy(x, z) + 0.05; p[o + 2] = z; }
    }
    const g = this.mesh.geometry; (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    g.setDrawRange(0, Math.round(clamp(frac, 0, 1) * N) * 6); g.computeBoundingSphere();
    this.mesh.visible = frac > 0;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
interface Mark { base: GroundRing; prog: GroundRing; used: boolean }
interface Flight { obj: THREE.Object3D; from: THREE.Vector3; t: number; dur: number; spin: number; done: () => void; to?: THREE.Vector3 }
/** where a delivery goes: a container in the arms' reach (null: the pod's hold) and the point things fly to */
interface Dest { c: Container | null; at: THREE.Vector3 }

export class Salvage {
  /** pieces waiting for a free arm or the carrier */
  readonly queue: WreckPiece[] = [];
  /** the piece under the pointer (hover label, ring) */
  hover: WreckPiece | null = null;
  private marks = new Map<object, Mark>();
  private flights: Flight[] = [];
  private chunks = new Map<string, THREE.Object3D>();
  private rockChips = new Map<RockPiece, number>();
  private nearRocks: RockPiece[];
  private assignT = 0; private hoverT = 0; private noteT = 0;
  /** sim seconds an arm on a job has been short of its spot */
  private reachT = new Map<Arm, number>();
  /** pieces no arm's claw could get to (its sector is fouled or the boom falls short): the carrier fetches them */
  private noArm = new Set<WreckPiece>();
  private label: HTMLDivElement;
  private announced = false;
  /** other systems' claw sources, asked before trees and rocks (physics felling) */
  readonly ext: ((x: number, z: number) => ExtClaw | null)[] = [];
  constructor(readonly c: Colony) {
    const R = c.g.region;
    this.nearRocks = R.rocks.filter((r) => r.kind !== 'floater' && r.kind !== 'cave' && Math.hypot(r.x - c.pod.x, r.z - c.pod.z) < 48);
    this.label = document.createElement('div'); this.label.className = 'cs-label';
    css();
    document.body.appendChild(this.label);
  }
  get wreck(): Wreck | null { return wreckIn(this.c.g.world.scene); }
  private gy = (x: number, z: number) => { const N = this.c.g.region.N; return this.c.g.world.surfaceY(clamp(x, 0, N - 0.01), clamp(z, 0, N - 0.01)); };

  // ------------------------------------------------------------------ what is under the claw
  /** what the claw would work at (x, z): a wreck piece, a seam, a tree or a rock; else why there is nothing */
  sourceAt(x: number, z: number): ClawSource | string {
    const p = this.wreck?.at(x, z, 0.3);
    if (p) return { k: 'piece', p, name: p.name };
    // what lies loose on the ground (a log, a felled trunk, wall rubble: the physics hooks) comes before the seam under it
    let ext: ExtClaw | null = null;
    for (const f of this.ext) { ext = f(x, z); if (ext) break; }
    if (ext && ext.tree === undefined) return { k: 'ext', ext, item: ext.item, name: ext.name };
    const R = this.c.g.region, di = R.depositAt(x, z, 0.4);
    if (di >= 0) {
      const d = R.deposits[di], ore = d.ore ? ORES[d.ore] : null;
      if (!d.hidden) {
        if ((d.tier ?? ore?.tier ?? 0) > 0) return 'TOO HARD FOR THE CLAW: A DRILL ARM BORES IT';
        const item = d.item && ITEMS[d.item] ? d.item : d.kind === 'crystal' ? 'crystal' : 'ore';
        return { k: 'seam', i: di, item, name: `${itemName(item)} seam` };
      }
    }
    if (ext && ext.tree !== undefined) return { k: 'tree', i: ext.tree, item: ext.item, name: ext.name, ext };
    const F = this.c.g.world.flora; let tree = -1, bd = 1.3 * 1.3;
    F.near(x, z, 1.3, (i, d2) => { if (d2 < bd && F.bio[i] > 0.35 && F.species[F.sp[i]]?.tree) { bd = d2; tree = i; } });
    if (tree >= 0 && ITEMS['wood']) return { k: 'tree', i: tree, item: 'wood', name: 'Tree' };
    let rock: RockPiece | null = null, rd = Infinity;
    for (const r of this.nearRocks) { const d = Math.hypot(r.x - x, r.z - z); if (d < Math.max(r.sx, r.sz) * 0.85 + 0.25 && d < rd) { rd = d; rock = r; } }
    if (rock) {
      if ((this.rockChips.get(rock) ?? 0) >= this.chipCap(rock)) return 'NOTHING LOOSE LEFT ON THIS ROCK';
      let item = (rock.mat as number) === 4 ? 'wood' : 'gravel';
      if (rock.kind === 'log' || rock.kind === 'stump') item = 'wood';
      else if (rock.kind === 'crystal') item = rock.hue === 'amethyst' && ITEMS['amethyst'] ? 'amethyst' : 'crystal';
      else if (rock.kind === 'node' && rock.oreId) { const o = ORES[rock.oreId]; if (o.tier > 0) return 'TOO HARD FOR THE CLAW: A DRILL ARM BORES IT'; item = o.item; }
      if (!ITEMS[item]) item = 'gravel';
      return { k: 'rock', rock, item, name: rock.kind === 'log' ? 'Fallen log' : rock.kind === 'stump' ? 'Stump' : item === 'gravel' ? `${ROCK_NAME[rock.mat as number] ?? 'Stone'} rock` : `${itemName(item)} rock` };
    }
    return 'NOTHING TO WORK HERE';
  }
  private chipCap(r: RockPiece) { return Math.round(clamp(r.sx * r.sy * r.sz * 5, 4, 60)); }

  // ------------------------------------------------------------------ orders
  private canClaw(a: Arm) { return a.kind === 'manipulator' && a.hp > 0 && this.c.fitOf(a) >= 1; }
  /** a free carrier drone that can fly out (docked or idle, charged, nothing on the hook) */
  private freeCarrier(): Drone | null {
    let best: Drone | null = null;
    for (const d of this.c.drones) {
      if (d.kind !== 'carrier' || d.steering || d.cargo || d.load || d.carrying || d.limping || d.hp <= 0 || this.c.fitOf(d) < 1) continue;
      if (d.order && d.order.k !== 'return') continue;
      if (d.battery < d.def.battery * 0.3) continue;
      if (!best || d.battery > best.battery) best = d;
    }
    return best;
  }
  /** strip piece p: `by` if given and able, else the first free arm in reach, else the carrier. '' or why not */
  order(p: WreckPiece, by?: Arm | Drone | null): string {
    if (p.taken || p.held) return '';
    if (by && 'hpt' in by) {
      const a = by as Arm;
      if (!this.canClaw(a)) return `${a.name} has no claw`;
      if (!a.inReach(p.x, p.z)) return `${p.name.toUpperCase()} IS OUT OF ${a.name}'S REACH`;
      this.noArm.delete(p); this.release(p); this.armJob(a, { k: 'salvage', piece: p }); return '';
    }
    if (by && 'pad' in by) {
      const d = by as Drone;
      if (d.kind !== 'carrier') return `${d.name} has no winch`;
      if (this.c.signalAt(p.x, p.z) < 0.5) return 'Out of signal range';
      this.release(p); this.droneJob(d, p); return '';
    }
    if (!this.queue.includes(p)) this.queue.push(p);
    this.assign();
    if (!p.by && !this.c.arms.some((a) => this.canClaw(a) && a.inReach(p.x, p.z)) && !this.c.drones.some((d) => d.kind === 'carrier'))
      return `${p.name.toUpperCase()}: OUT OF THE ARMS' REACH AND NO CARRIER DRONE`;
    return '';
  }
  /** queue every piece left; returns how many */
  all(): number {
    const w = this.wreck; if (!w) return 0;
    const pod = this.c.pod;
    for (const p of w.left().sort((a, b) => Math.hypot(a.x - pod.x, a.z - pod.z) - Math.hypot(b.x - pod.x, b.z - pod.z))) if (!p.held && !this.queue.includes(p)) this.queue.push(p);
    this.assign();
    return this.queue.length;
  }
  /** an arm works the spot (x, z) with its claw until the source runs out or it is told otherwise. '' or why not */
  mineAt(a: Arm, x: number, z: number): string {
    if (!this.canClaw(a)) return `${a.name} has no claw`;
    if (!a.inReach(x, z)) return 'Out of the arm\'s reach';
    const s = this.sourceAt(x, z);
    if (typeof s === 'string') return s;
    if (s.k === 'piece') return this.order(s.p, a);
    this.armJob(a, { k: 'mine', x, z });
    this.c.alert(`${a.name}: working the ${s.name.toLowerCase()}`, 'info');
    return '';
  }
  /** the carrier works the spot (x, z) with its winch grab, run after run, until the source runs out. '' or why not */
  droneMineAt(d: Drone, x: number, z: number): string {
    if (d.kind !== 'carrier') return `${d.name} has no winch grab`;
    if (d.hp <= 0 || this.c.fitOf(d) < 1) return `${d.name} is not ready`;
    if (this.c.signalAt(x, z) < 0.5) return 'Out of signal range: build a relay mast';
    const s = this.sourceAt(x, z);
    if (typeof s === 'string') return s;
    if (s.k === 'piece') return this.order(s.p, d);
    if (d.order?.k === 'salvage') this.cancel(d);
    d.resume = { x, z }; d.mineAcc = 0;
    // a grab still holding something else goes home with it first; a weak battery charges first
    if (d.load && d.load.item !== s.item) d.order = { k: 'return' };
    else if (d.battery < d.def.battery * 0.35) { d.order = d.docked ? null : { k: 'return' }; this.c.alert(`${d.name}: charging first, then the ${s.name.toLowerCase()}`, 'info', undefined, 'dmine-' + d.id); return ''; }
    else { d.order = { k: 'mine', x, z }; d.docked = false; }
    this.c.alert(`${d.name}: working the ${s.name.toLowerCase()}`, 'info', undefined, 'dmine-' + d.id);
    return '';
  }
  /** a seam, rock or tree past every arm's reach: the selected carrier, else the first free one. '' or why not */
  mineFar(x: number, z: number, by?: Drone | null): string {
    const d = by ?? this.c.drones.filter((q) => q.kind === 'carrier' && q.hp > 0 && !q.steering && !q.cargo && q.order?.k !== 'salvage')
      .sort((a, b) => (a.resume ? 1 : 0) - (b.resume ? 1 : 0) || b.battery - a.battery)[0];
    if (!d) return this.c.drones.some((q) => q.kind === 'carrier') ? 'THE CARRIER DRONE IS BUSY' : 'OUT OF THE ARMS\' REACH AND NO CARRIER DRONE';
    return this.droneMineAt(d, x, z);
  }
  private armJob(a: Arm, j: ArmJob | null) {
    const old = a.job; if (old?.k === 'salvage' && old.piece.by === a && !old.piece.held) old.piece.by = null;
    a.job = j; a.clawAcc = 0; this.reachT.delete(a);
    if (j?.k === 'salvage') j.piece.by = a;
    if (!j) { a.target = null; a.working = false; }
  }
  private droneJob(d: Drone, p: WreckPiece) { d.order = { k: 'salvage', piece: p }; d.docked = false; p.by = d; }
  /** a piece is nobody's any more (back to the queue's pool) */
  private release(p: WreckPiece) {
    const by = p.by as (Arm | Drone | null);
    if (by && 'hpt' in by && (by as Arm).job?.k === 'salvage') this.armJob(by as Arm, null);
    if (by && 'pad' in by) { const d = by as Drone; if (d.order?.k === 'salvage') d.order = { k: 'return' }; }
    p.by = null;
  }
  /** stop a unit's salvage or mining work */
  cancel(u: Arm | Drone) {
    if ('hpt' in u) { this.armJob(u as Arm, null); return; }
    const d = u as Drone; if (d.order?.k === 'salvage') { d.order.piece.by = null; d.order = { k: 'return' }; }
    if (d.order?.k === 'mine') { d.order = { k: 'return' }; d.working = false; }
    d.resume = null; d.mineAcc = 0;
    if (d.winch) { d.winch.by = null; d.winch = null; }
  }
  /** an arm's claw can take piece p (in its sector and not one the boom already failed to get to) */
  private armCan(a: Arm, p: WreckPiece) { return this.canClaw(a) && !this.noArm.has(p) && a.inReach(p.x, p.z); }
  private assign() {
    for (const p of this.queue) {
      if (p.taken || p.held || p.by) continue;
      const arm = this.c.arms.find((a) => this.armCan(a, p) && !a.job && !a.controlled);
      if (arm) { this.armJob(arm, { k: 'salvage', piece: p }); continue; }
      if (this.c.arms.some((a) => this.armCan(a, p))) continue; // its arm is busy: wait
      const d = this.freeCarrier();
      if (d && this.c.signalAt(p.x, p.z) >= 0.5) this.droneJob(d, p);
    }
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].taken) this.queue.splice(i, 1);
  }

  // ------------------------------------------------------------------ work
  /** the claw at an arm's tip works for dt (sim s). `direct`: the player holds the button (notes on misses) */
  claw(a: Arm, dt: number, direct: boolean) {
    const p = a.tip(_v), gy = this.gy(p.x, p.z), j = direct ? null : a.job;
    // an arm on a job has its claw on the job (update() checks it got there): the piece it was told to strip, the spot
    if (j?.k === 'salvage') { this.strip(a, j.piece, dt); return; }
    if (p.y - gy > 1.4) { if (direct) this.note(a, 'CLAW NOT ON THE GROUND'); return; }
    const s = j?.k === 'mine' ? this.sourceAt(j.x, j.z) : this.sourceAt(p.x, p.z);
    if (typeof s === 'string') { if (direct) this.note(a, s); else if (a.job?.k === 'mine') { this.c.alert(`${a.name}: ${s.toLowerCase()}`, 'info', undefined, 'claw-' + a.id); this.armJob(a, null); } return; }
    if (s.k === 'piece') { if (s.p.by && s.p.by !== a) { if (direct) this.note(a, 'ANOTHER UNIT IS ON IT'); return; } this.strip(a, s.p, dt); return; }
    this.mine(a, s, dt, p);
  }
  private note(a: Arm, t: string) { if (this.noteT <= 0) { this.noteT = 1.4; a.float(t, 'warn'); } }
  /** tear at a piece for dt; true when it came free (an arm swings it into the hold; a drone has it on the hook) */
  strip(by: Arm | Drone, p: WreckPiece, dt: number): boolean {
    p.by = by;
    p.work = Math.min(DISMANTLE_S, p.work + dt);
    const t = by.tip(_v2), g = this.c.g;
    if (Math.random() < dt * 14) vfx2d.play('spark', t.x, t.y, t.z, { scale: 0.24, ramp: 'glowAmber' as never, emit: 3, speed: 2.6, vel: [0, 1.2, 0], grav: 7 });
    if (Math.random() < dt * 5) sfx('crack', 1.5 + Math.random() * 0.5, 0.18);
    if (Math.random() < dt * 2.5) sfx('hit', 1.6, 0.12);
    if (Math.random() < dt * 6) vfx2d.play('dust', p.x, p.y + 0.05, p.z, { scale: 0.35, ramp: 'soil' as never });
    // the piece shudders as it is torn loose
    const k = 0.012 + (p.work / DISMANTLE_S) * 0.02; p.obj.position.set(p.x + (Math.random() - 0.5) * k, p.y + (Math.random() - 0.5) * k, p.z + (Math.random() - 0.5) * k);
    if (p.work < DISMANTLE_S) return false;
    p.obj.position.set(p.x, p.y, p.z);
    sfx('hit', 0.9, 0.5);
    if ('hpt' in by) { this.toHold(p, by.name); this.armJob(by as Arm, null); g.cam.shake(0.03, 0.1); }
    return true;
  }
  /** the carrier's winch cuts a piece free (the drone calls this while hovering over it); true when it is on the hook */
  winch(d: Drone, p: WreckPiece, dt: number) {
    if (!this.strip(d, p, dt)) return false;
    p.held = true; p.by = d; d.cargo = p;
    floatText(this.c.g, p.x, p.y + 0.9, p.z, `${p.name.toUpperCase()} ON THE HOOK`, 'info' as never, { life: 1.6 });
    return true;
  }
  /** a carrier is home with a piece on its hook: it goes into the hold */
  unload(d: Drone) { const p = d.cargo; if (!p) return; d.cargo = null; this.toHold(p, d.name); }
  /** a steered carrier lets go of its piece: into the hold near the pod, else set down where it is */
  drop(d: Drone) {
    const p = d.cargo; if (!p) return;
    const pod = this.c.pod;
    if (Math.hypot(d.x - pod.x, d.z - pod.z) < 7.5) { this.unload(d); return; }
    d.cargo = null; const h = d.tip(_v); this.wreck?.setDown(p, h.x, h.z);
    vfx2d.play('dust', h.x, this.gy(h.x, h.z), h.z, { scale: 0.6, ramp: 'soil' as never }); sfx('hit', 0.8, 0.5);
  }
  private mine(a: Arm, s: Exclude<ClawSource, { k: 'piece' }>, dt: number, tip: THREE.Vector3) {
    const g = this.c.g, gy = this.gy(tip.x, tip.z), e = s.k === 'tree' || s.k === 'ext' ? s.ext : undefined, wood = s.k === 'tree' || s.k === 'ext';
    a.clawAcc += dt;
    e?.work?.(dt, tip, a);
    if (Math.random() < dt * 9) vfx2d.play('dust', tip.x, gy + 0.1, tip.z, { scale: 0.45, ramp: (wood ? 'soil' : s.k === 'seam' ? 'rust' : 'soil') as never });
    if (Math.random() < dt * 3) sfx(wood ? 'crack' : 'hit', wood ? 0.9 : 1.7, 0.14);
    if (!wood && Math.random() < dt * 5) a.sparks(2);
    const stroke = e?.stroke ?? HAND_MINE_S;
    if (a.clawAcc < stroke) return;
    a.clawAcc -= stroke;
    if (e) { this.extDone(e, tip, a, gy); return; }
    this.breakOff(s, gy);
    floatText(g, tip.x, gy + 1.3, tip.z, `+1 ${itemName(s.item).toUpperCase()}`, 'good' as never, { life: 1.4 });
    this.chunkTo(s.item, tip, a.name);
    g.emit('hand-mined', { item: s.item, source: s.k, x: tip.x, z: tip.z, by: a.name });
  }
  /** a stroke on another system's source is done: what comes off flies to the crate (the piece itself first) */
  private extDone(e: ExtClaw, tip: THREE.Vector3, by: Arm | Drone, gy: number): number {
    const r = e.done(tip, by), n = typeof r === 'number' ? r : r.n, obj = typeof r === 'number' ? undefined : r.obj;
    if (n <= 0 || !('hpt' in by)) { obj?.removeFromParent(); return n; }
    floatText(this.c.g, tip.x, gy + 1.3, tip.z, `+${n} ${itemName(e.item).toUpperCase()}`, 'good' as never, { life: 1.4 });
    for (let k = 0; k < n; k++) this.chunkTo(e.item, tip, by.name, k === 0 ? obj : undefined);
    this.c.g.emit('hand-mined', { item: e.item, source: e.name, n, x: tip.x, z: tip.z, by: by.name });
    return n;
  }
  /** one lump comes off the source: the seam depletes, the rock loses a chip, the tree thins */
  private breakOff(s: Exclude<ClawSource, { k: 'piece' }>, gy: number) {
    const g = this.c.g, R = g.region;
    if (s.k === 'seam') { const d = R.deposits[s.i]; d.amount = Math.max(0, d.amount - 1); }
    else if (s.k === 'rock') this.rockChips.set(s.rock, (this.rockChips.get(s.rock) ?? 0) + 1);
    else if (s.k === 'tree') { const F = g.world.flora; F.eat(s.i, 0.3); g.fx.burst(F.x[s.i], gy + 0.8, F.z[s.i], 5, 0x6a8a3a, { speed: 1, up: 1.4, size: 2, life: 0.5, grav: 5 }); }
    sfx('crack', 1.1, 0.35);
  }

  // ------------------------------------------------------------------ the carrier's winch grab
  /** the carrier hovers over its spot with the grab down (drones.ts calls this each sim step there); true when it
   *  should fly home: the grab is full, the source is gone, or the battery is low */
  droneMine(d: Drone, o: { x: number; z: number }, dt: number): boolean {
    const g = this.c.g, s = this.sourceAt(o.x, o.z);
    if (typeof s === 'string' || s.k === 'piece') {
      d.resume = null; d.mineAcc = 0;
      this.c.alert(`${d.name}: ${typeof s === 'string' ? s.toLowerCase() : 'a wreck piece lies on it'}${d.load ? ', bringing the grab home' : ''}`, 'info', undefined, 'dmine-' + d.id);
      return true;
    }
    if (d.load && d.load.item !== s.item) { d.resume = { x: o.x, z: o.z }; return true; }
    if (d.battery < d.def.battery * 0.22) {
      d.resume = { x: o.x, z: o.z };
      this.c.alert(`${d.name}: battery low, ${d.load ? 'bringing the grab home and ' : ''}charging`, 'info', undefined, 'dmine-' + d.id);
      return true;
    }
    const tip = d.tip(_v), gy = this.gy(tip.x, tip.z);
    if (Math.random() < dt * 8) vfx2d.play('dust', tip.x, gy + 0.1, tip.z, { scale: 0.5, ramp: (s.k === 'seam' ? 'rust' : 'soil') as never });
    const e = s.k === 'tree' || s.k === 'ext' ? s.ext : undefined, wood = s.k === 'tree' || s.k === 'ext';
    if (Math.random() < dt * 3) sfx(wood ? 'crack' : 'hit', wood ? 0.9 : 1.6, 0.12);
    if (!wood && Math.random() < dt * 6) vfx2d.play('spark', tip.x, gy + 0.15, tip.z, { scale: 0.2, ramp: 'glowAmber' as never, emit: 2, speed: 2, vel: [0, 1, 0], grav: 7 });
    e?.work?.(dt, tip, d);
    d.mineAcc += dt;
    const stroke = e?.stroke ?? HAND_MINE_S;
    if (d.mineAcc < stroke) return false;
    d.mineAcc -= stroke;
    let got = 1;
    if (e) got = this.extDone(e, tip, d, gy); else this.breakOff(s, gy);
    if (got <= 0) return false;
    d.load = { item: s.item, n: (d.load?.n ?? 0) + got };
    this.loadModel(d);
    floatText(g, tip.x, gy + 1.3, tip.z, `+${got} ${itemName(s.item).toUpperCase()} · ${d.load.n}/${DRONE_LOAD}`, 'good' as never, { life: 1.4 });
    g.emit('hand-mined', { item: s.item, source: s.k, n: got, x: tip.x, z: tip.z, by: d.name });
    if (d.load.n < DRONE_LOAD) return false;
    d.resume = { x: o.x, z: o.z };
    return true;
  }
  /** the lumps in the grab, as models hanging under the hook */
  private loadModel(d: Drone) {
    d.loadObj?.removeFromParent(); d.loadObj = null;
    const L = d.load; if (!L) return;
    const grp = new THREE.Group(), proto = this.proto(L.item), k = Math.min(L.n, 7);
    for (let i = 0; i < k; i++) {
      const o = proto.clone(), a = i * 2.39996, r = i ? 0.1 + (i % 3) * 0.035 : 0;
      o.position.set(Math.cos(a) * r, -0.04 * Math.floor(i / 3) - (i ? 0.03 : 0), Math.sin(a) * r);
      o.rotation.set(i * 0.7, a, i * 0.4);
      grp.add(o);
    }
    this.c.g.world.scene.add(grp); d.loadObj = grp;
  }
  /** where a carrier with lumps in its grab flies to drop them: over the crate they go into, else the hatch */
  dropAt(d: Drone): THREE.Vector3 { return d.load ? this.dest(d.load.item).at : this.holdAt(); }
  /** the carrier is over its drop point: the lumps go into the crate (or the hold); it goes back if there is more */
  unloadLoad(d: Drone) {
    const L = d.load; if (!L) return;
    const dst = this.dest(L.item), obj = d.loadObj;
    d.load = null; d.loadObj = null; d.mineAcc = 0;
    const done = () => { obj?.removeFromParent(); this.deliverTo(dst.c, { [L.item]: L.n }, d.name); };
    if (obj) this.flights.push({ obj, from: obj.position.clone(), to: dst.at.clone(), t: 0, dur: 0.45, spin: 0.8, done });
    else done();
    sfx('hit', 0.8, 0.45);
    floatText(this.c.g, dst.at.x, dst.at.y + 1.2, dst.at.z, `+${L.n} ${itemName(L.item).toUpperCase()} · ${dst.c ? dst.c.label.toUpperCase() : 'HOLD'}`, 'good' as never, { life: 2 });
    // more where that came from: straight back while the battery holds, else charge on the pad first (update())
    const r = d.resume;
    if (r && !d.limping && d.battery >= d.def.battery * 0.5) { const s = this.sourceAt(r.x, r.z); if (typeof s !== 'string' && s.k !== 'piece') d.order = { k: 'mine', x: r.x, z: r.z }; else d.resume = null; }
  }

  // ------------------------------------------------------------------ deliveries
  private proto(item: string) {
    let proto = this.chunks.get(item);
    if (!proto) { try { proto = meshesOf(unitOf(item, 0, 0).M.build(), undefined, false); } catch { proto = new THREE.Group(); } this.chunks.set(item, proto); }
    return proto;
  }
  private get storage(): Storage | null { return (this.c.g as unknown as { storage?: Storage }).storage ?? null; }
  /** a container in the arms' reach of the pod that takes the item (a crate), else the hold */
  dest(item: string): Dest {
    const st = this.storage, pod = this.c.pod;
    const ct = st && ITEMS[item] ? st.find(item as never, { x: pod.x, z: pod.z, reach: ARM_REACH, touch: (q) => clawCanReach(this.c.g, q) }) : null;
    const b = ct?.b as unknown as { x: number; z: number; y?: number; def?: { h?: number } } | undefined;
    if (ct && b) return { c: ct, at: new THREE.Vector3(b.x, (b.y ?? this.gy(b.x, b.z)) + Math.max(0.5, b.def?.h ?? 0.8) + 0.15, b.z) };
    return { c: null, at: this.holdAt() };
  }
  /** items into a container (what does not fit there goes to the stores' usual routing, then waits for room) */
  private deliverTo(ct: Container | null, y: Readonly<Record<string, number>>, by: string) {
    const st = this.storage, c = this.c, pod = c.pod;
    for (const [id, n] of Object.entries(y)) {
      let got = ct && st ? st.insert(ct, id as never, n) : 0;
      if (got < n) got += c.stock.put(id, n - got, pod.x, pod.z);
      if (got < n) this.pending[id] = (this.pending[id] ?? 0) + n - got;
    }
    if (Object.keys(this.pending).length) c.alert('THE HOLD IS FULL: place a crate in the arms\' reach', 'warn', undefined, 'hold-full');
    if (ct) c.g.emit('stored-by-hand', { container: ct.label, items: y, by });
  }

  // ------------------------------------------------------------------ into the hold
  private holdAt(out = new THREE.Vector3()) { const pod = this.c.pod; return pod.toWorld(pod.model.door.clone(), out); }
  /** a lump of the item flies from the claw into the crate in reach (or the hold), then counts in the stores */
  private chunkTo(item: string, from: THREE.Vector3, by: string, obj?: THREE.Object3D) {
    const o = obj ?? this.proto(item).clone(), dst = this.dest(item); if (obj) from = obj.getWorldPosition(new THREE.Vector3()); else o.position.copy(from);
    if (o.parent !== this.c.g.world.scene) this.c.g.world.scene.attach(o);
    this.flights.push({ obj: o, from: from.clone(), to: dst.at, t: 0, dur: 0.7, spin: 6, done: () => { o.removeFromParent(); this.deliverTo(dst.c, { [item]: 1 }, by); } });
  }
  /** a stripped piece swings into the hold; its yield lands in the stores when it gets there */
  private toHold(p: WreckPiece, by: string) {
    p.held = true;
    const g = this.c.g, from = p.obj.getWorldPosition(new THREE.Vector3());
    if (p.obj.parent !== g.world.scene) g.world.scene.attach(p.obj);
    this.flights.push({ obj: p.obj, from, t: 0, dur: 0.9 + Math.min(0.6, from.distanceTo(this.holdAt()) * 0.05), spin: 2.5, done: () => {
      this.wreck?.remove(p); p.obj.removeFromParent();
      this.deliver(p.yield, by, true, p);
    } });
    floatText(g, from.x, from.y + 1, from.z, `${p.name.toUpperCase()} FREE`, 'info' as never, { life: 1.2 });
  }
  private pending: Record<string, number> = {};
  private deliver(y: Readonly<Record<string, number>>, by: string, piece: boolean, p?: WreckPiece) {
    const c = this.c, pod = c.pod;
    for (const [id, n] of Object.entries(y)) { const got = c.stock.put(id, n, pod.x, pod.z); if (got < n) this.pending[id] = (this.pending[id] ?? 0) + n - got; }
    if (Object.keys(this.pending).length) c.alert('THE HOLD IS FULL: place a crate in the arms\' reach', 'warn', undefined, 'hold-full');
    if (!piece || !p) return;
    const h = this.holdAt(_v);
    sfx('build', 1.2, 0.5); sfx('done', 1.3, 0.35);
    floatText(c.g, h.x, h.y + 1.4, h.z, `+${yieldText(p.yield)}`, 'good' as never, { life: 2.2 });
    vfx2d.play('dust', h.x, h.y, h.z, { scale: 0.7 });
    const left = this.wreck?.left().length ?? 0;
    c.g.emit('salvaged', { kind: p.kind, name: p.name, yield: p.yield, by, left, x: p.x, z: p.z });
    if (left === 0 && !this.announced) { this.announced = true; c.alert('WRECK STRIPPED: 12 IRON PLATE · 8 COPPER WIRE · 1 BURNER ENGINE', 'good'); c.g.emit('wreck-stripped', {}); }
  }

  // ------------------------------------------------------------------ the frame
  update(dt: number, simDt: number) {
    const c = this.c, g = c.g, w = this.wreck;
    this.noteT -= dt;
    // retry what did not fit
    if (simDt > 0 && Object.keys(this.pending).length && Math.random() < simDt) { const p = this.pending; this.pending = {}; for (const [id, n] of Object.entries(p)) { const got = c.stock.put(id, n, c.pod.x, c.pod.z); if (got < n) this.pending[id] = n - got; } }
    // arm jobs (an arm under direct control is the player's)
    for (const a of c.arms) {
      const j = a.job; if (!j) continue;
      if (a.controlled || a.hp <= 0) { this.armJob(a, null); continue; }
      if (j.k === 'salvage') {
        const p = j.piece;
        if (p.taken || p.held || (p.by && p.by !== a)) { this.armJob(a, null); continue; }
        if (!a.inReach(p.x, p.z)) { this.armJob(a, null); continue; }
        a.target = (a.target ?? new THREE.Vector3()).set(p.x, this.gy(p.x, p.z) + 0.3, p.z);
      } else a.target = (a.target ?? new THREE.Vector3()).set(j.x, this.gy(j.x, j.z) + (a.working ? TOUCH_Y - 0.05 : TOUCH_Y + 0.2), j.z); // the fingertips down on the spot, biting in while they work
      const tip = a.tip(_v), tx = j.k === 'salvage' ? j.piece.x : j.x, tz = j.k === 'salvage' ? j.piece.z : j.z;
      const close = Math.hypot(tip.x - tx, tip.z - tz) < (j.k === 'salvage' ? j.piece.r : 0.3) + 0.35 && tip.y - this.gy(tip.x, tip.z) < 1.2;
      a.working = close && c.vitals.powerOk;
      if (a.working && simDt > 0) this.claw(a, simDt, false);
      // the boom cannot get its claw there (the hull, the slope, another piece in the way): give it up after 6 s
      const st = close ? 0 : (this.reachT.get(a) ?? 0) + simDt; this.reachT.set(a, st);
      if (st > 6 && a.job === j) {
        if (j.k === 'salvage') {
          const p = j.piece; this.noArm.add(p); this.armJob(a, null); p.by = null; this.assignT = 0;
          c.alert(`${a.name} cannot get its claw on the ${p.name.toLowerCase()}: the carrier drone will fetch it`, 'info', undefined, 'claw-' + a.id);
        } else { this.armJob(a, null); c.alert(`${a.name}: cannot get its claw down there`, 'info', undefined, 'claw-' + a.id); }
      }
    }
    // steered carriers winching by hand
    for (const d of c.drones) if (d.winch) {
      const p = d.winch, h = d.tip(_v);
      if (!d.steering || p.taken || p.held || Math.hypot(h.x - p.x, h.z - p.z) > p.r + 0.9) { p.by = null; d.winch = null; d.working = false; continue; }
      d.working = true;
      if (simDt > 0 && this.winch(d, p, simDt)) { d.winch = null; d.working = false; }
    }
    // carriers on a mining run: back to the spot once charged on the pad
    for (const d of c.drones) {
      const r = d.resume; if (!r || d.steering) continue;
      if (d.docked && !d.order && d.battery >= d.def.battery * 0.95) {
        const s = this.sourceAt(r.x, r.z);
        if (typeof s === 'string' || s.k === 'piece') d.resume = null;
        else { d.order = { k: 'mine', x: r.x, z: r.z }; d.docked = false; }
      } else if (!d.order && !d.docked && !d.load) d.order = { k: 'return' };
    }
    // the wreck lies on the growth: what is under a piece stays pressed flat while it is there
    if (w) { const F = g.world.flora; for (const p of w.pieces) if (!p.taken && !p.held) F.push(p.x, p.z, p.r + 0.45, 1); }
    // the queue: hand work to free units four times a second
    this.assignT -= simDt; if (this.assignT <= 0 && this.queue.length) { this.assignT = 0.25; this.assign(); }
    // things in flight to the hold
    if (simDt > 0 || this.flights.length) {
      const H = this.holdAt(_v2);
      for (let i = this.flights.length - 1; i >= 0; i--) {
        const f = this.flights[i]; f.t += Math.max(simDt, 0);
        const k = clamp(f.t / f.dur, 0, 1), e = k * k * (3 - 2 * k);
        const to = f.to ?? H;
        f.obj.position.lerpVectors(f.from, to, e); f.obj.position.y += Math.sin(k * Math.PI) * (Math.min(1.4, 0.3 + f.from.distanceTo(to) * 0.4) + f.from.distanceTo(to) * 0.12);
        f.obj.rotation.y += simDt * f.spin; f.obj.rotation.x += simDt * f.spin * 0.3;
        f.obj.scale.setScalar(k > 0.8 ? 1 - (k - 0.8) * 4.2 : 1);
        if (k >= 1) { this.flights.splice(i, 1); f.done(); }
      }
    }
    // hover: the piece under the pointer (10 Hz), or under a steered arm's claw
    this.hoverT -= dt;
    if (this.hoverT <= 0) {
      this.hoverT = 0.1; this.hover = null;
      const inp = g.input;
      if (w && inp.overCanvas && c.ready) {
        if (c.ctl.k === 'arm') { const s = this.sourceAt(c.target.x, c.target.z); if (typeof s !== 'string' && s.k === 'piece') this.hover = s.p; }
        else if (c.ctl.k === 'rts' || c.ctl.k === 'drone') { _ndc.set((inp.mx / innerWidth) * 2 - 1, -(inp.my / innerHeight) * 2 + 1); this.hover = w.pick(_ndc, g.cam.cam) ?? null; }
      }
    }
    this.paintMarks(w);
    this.paintLabel();
  }
  /** the ground rings: queued pieces dim, pieces being stripped fill up, mining spots, the hovered piece */
  private paintMarks(w: Wreck | null) {
    for (const m of this.marks.values()) m.used = false;
    const mark = (key: object, x: number, z: number, r: number, frac: number, bright: boolean) => {
      let m = this.marks.get(key);
      if (!m) { m = { base: new GroundRing(0x7a6638), prog: new GroundRing(0xf0c050), used: true }; this.c.g.world.scene.add(m.base.mesh, m.prog.mesh); this.marks.set(key, m); }
      m.used = true;
      (m.base.mesh.material as THREE.MeshBasicMaterial).color.setHex(bright ? 0xd8c080 : 0x7a6638);
      m.base.set(x, z, r, 0.05, 1, this.gy);
      m.prog.set(x, z, r + 0.06, 0.08, frac, this.gy, -Math.PI / 2);
    };
    if (w) for (const p of w.pieces) {
      if (p.taken || p.held) continue;
      const worked = !!p.by || p.work > 0, queued = this.queue.includes(p);
      if (worked || queued || p === this.hover) mark(p, p.x, p.z, p.r + 0.12, p.work / DISMANTLE_S, p === this.hover);
    }
    for (const a of this.c.arms) if (a.job?.k === 'mine') mark(a, a.job.x, a.job.z, 0.55, a.clawAcc / HAND_MINE_S, false);
    for (const d of this.c.drones) { const r = d.order?.k === 'mine' ? d.order : d.resume; if (r) mark(d, r.x, r.z, 0.7, d.order?.k === 'mine' && d.working ? d.mineAcc / HAND_MINE_S : 0, false); }
    for (const [k, m] of this.marks) if (!m.used) { m.base.dispose(); m.prog.dispose(); this.marks.delete(k); }
  }
  private labelKey = '';
  private paintLabel() {
    const p = this.hover, L = this.label;
    if (!p || p.taken || p.held) { if (L.style.display !== 'none') L.style.display = 'none'; this.labelKey = ''; return; }
    const [sx, sy, ok] = this.c.g.screenOf(p.x, p.y + 0.9, p.z);
    if (!ok) { L.style.display = 'none'; return; }
    const by = p.by as (Arm | Drone | null), st = p.work > 0 ? `STRIPPING ${Math.round((p.work / DISMANTLE_S) * 100)}%` : by ? `${by.name}: ON ITS WAY` : this.queue.includes(p) ? 'QUEUED' : this.c.arms.some((a) => this.armCan(a, p)) ? 'IN THE ARM\'S REACH' : 'CARRIER DRONE ONLY';
    const ck = this.c.ctl.k, hint = ck === 'arm' ? 'HOLD THE LEFT BUTTON: STRIP' : ck === 'drone' ? 'CLICK OVER IT: WINCH' : 'RIGHT-CLICK: SALVAGE';
    const key = p.id + '|' + st + '|' + ck;
    if (key !== this.labelKey) { this.labelKey = key; L.innerHTML = `<b>${p.name.toUpperCase()}</b><i>${yieldText(p.yield)}</i><s>${st} · ${hint}</s>`; }
    L.style.display = 'block'; L.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
  }
  dispose() {
    for (const m of this.marks.values()) { m.base.dispose(); m.prog.dispose(); }
    this.marks.clear(); this.label.remove();
    for (const f of this.flights) f.obj.removeFromParent(); this.flights.length = 0;
  }
}

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement('style');
  s.textContent = `.cs-label{position:fixed;left:0;top:0;z-index:30;pointer-events:none;display:none;padding:5px 8px 6px;background:rgba(22,19,15,.9);border:2px solid #5b4a33;box-shadow:0 2px 0 #0c0a08;color:#efe3c4;font:16px Body,monospace;line-height:1.25;white-space:nowrap;text-align:center;image-rendering:pixelated}
.cs-label b{display:block;color:#f0c050;font:16px Title,monospace;letter-spacing:1px}.cs-label i{display:block;font-style:normal;color:#cfe0a8}.cs-label s{display:block;text-decoration:none;color:#9a8a6a;font-size:13px}`;
  document.head.appendChild(s);
}
