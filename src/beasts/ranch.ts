// BEASTS in the game (V9 2.3-2.5): the ranch is the runtime that puts the beasts-core model (beast.ts: genome, needs,
// stress, jobs, implants, age) on real creatures in the world. One Beast record per tame or caught animal; its creature
// is job-driven (`__job = 1`: game/ai.ts leaves it alone) and the ranch walks it between its pen's trough, its bed,
// its work and the lab furniture. Everything the beast does comes from the model's tick (1 s steps):
//   CAPTURE   a baited Cage Trap (2 fodder) lures a medium or smaller wild beast within 14 m and shuts it in: a Beast
//             at stress 60, untamed; robot/lead.ts sends the pod's carrier drone to lead it to a pen. Fed and rested
//             for 2 minutes it is tame.
//   PENS      a beast lives in a room (rooms API): it eats from the room's trough (fodder hauled in), sleeps in a free
//             straw bed (2 min fills rest), and wanders the yard. The room's score is its comfort; a Pen rests 25%
//             faster, a Barn adds 15 comfort.
//   BREEDING  two tame adults in a Breeding Pen with 2 fodder in the trough conceive (crossover, beast.ts conceive):
//             gestation 3:00 (-20% in the pen), growth 6:00, litters of 2 for small bodies, cooldown 4:00. A pairing
//             loaded in the Splice Rig (ui/lab7/rig.ts) goes first and takes its vials.
//   GENES     the Sampler takes a tissue sample (10 s, +10 stress) from a beast or 3 from a carcass (also from the
//             corpse harvest, game/dnaHarvest.ts); the Sequencer reads one slot of a sample into a gene vial (40 s,
//             a reagent). Samples and vials are items in the stores; the bank remembers whose they are.
//   JOBS      the best job is auto-assigned (beast.ts assignJobs); haulers, miners and assemblers work through
//             factory/workers.ts; producers (dung, wool, silk, oil) drop their goods where they stand; the crusher
//             turns crushed ore into pellets; guards hold the pen door; scouts patrol 60 m round the pod.
//   ROGUE     the meter's episodes run in beasts/rogue.ts (Dungbull fouls its room, Bulwark goes berserk; the rest
//             sulk until R5). An untamed or N0 beast without a job escapes instead.
//   IMPLANTS  one beast at a time on the Implant Table: 30 s of surgery with sparks, then 60 s of rest (a Clinic
//             -30% / -50%); removal returns the part with +10% wear (the spares shelf).
// game.beasts = this ranch: all() lists the living beasts (research/path.ts herdOf reads it).
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Creature } from '../game/creature';
import type { FBuilding } from '../factory/factory';
import type { ItemId } from '../factory/items';
import { ITEMS } from '../factory/items';
import { Rand, hashi, clamp } from '../core/rand';
import { sfx } from '../audio/audio';
import { toast } from '../ui/kit';
import { floatText } from '../ui/floatText';
import { roomsOf } from '../rooms/system';
import { boundsOf, insideInset } from '../rooms/grid';
import type { Room } from '../rooms/rooms';
import { ROOM_TYPE, type RoomTypeId } from '../rooms/classify';
import { SPECIES_GENES, speciesName, LARGE } from './species';
import { openSpecies } from './biomes';
import { SLOTS, SLOT_NAME, shown, makeVial, type Slot, type Vial } from './genome';
import { NEEDS } from './needs';
import { JOB, type JobId } from './jobs';
import { AGE, grownOf } from './age';
import { NEURAL, fitOf, type Implant } from './implants';
import { designOf as designOfGenome } from './pheno';
import type { Species } from '../game/species';
import { CYBER } from '../life/cyber/catalog';
import { LineageBook, saveBeasts, loadBeasts } from './save';
import {
  type Beast, catchWild, makeBeast, tick as tickBeast, workMul, canBreed, conceive, deliver, design, body, tier,
  install as installOn, uninstall as uninstallOn, assignJobs, hurt as hurtBeast, fodder as fodderOf, stage, setJob as setJobOn,
} from './beast';
import { archetypeOf } from './archetypes';
import { wildGenome } from './genome';
import { FODDER, SAMPLE, REAGENT, VIAL, itemOr, trapDoor } from './furniture';
import { glbAnchor } from '../factory/glbMachines';
import { RogueRuns, rogueLabel } from './rogue';
import { creatureCall } from '../juice/sounds';
import { kickDust } from '../juice/dust';
import { penCourtship } from '../life/courtship/pen';
import { FaunaCatch, faunaVial, geneLabel, type FaunaTag } from './specimens';

export type Act = 'idle' | 'eat' | 'sleep' | 'work' | 'caged' | 'led' | 'surgery' | 'recover' | 'sample' | 'mate' | 'rogue' | 'sulk' | 'gone';
/** a beast's runtime: its creature and what it is doing */
export interface Rt {
  b: Beast; c: Creature | null;
  act: Act; t: number;
  /** the room it lives in (rooms id) */
  home: number | null;
  bed: FBuilding | null; trough: FBuilding | null;
  /** the trap that holds it (caught, waiting for the lead) */
  trap: FBuilding | null;
  /** seconds toward the next model step, the next producer drop, the next wander */
  acc: number; prod: number; idleT: number;
  /** the job the factory's workers run for it ('' none) */
  wjob: string;
  /** an implant operation in progress */
  op: Op | null;
  /** a sampling in progress */
  sampler: FBuilding | null;
  /** a Wool beast's fleece is grown: the Shearing Post it walks to, and its seconds in the bail */
  shear?: FBuilding | null; shearT?: number;
  /** overjoyed Wool beast: the next fleece is a double coat */
  coat2?: boolean;
  /** the wild plant (flora index) it is cropping on its pasture, when no trough has fodder (-1 / unset: none) */
  graze?: number;
  /** no growth on its pasture: when it looks again (ranch clock, s) */
  pastureT?: number;
}
interface Op { table: FBuilding; part: string; kind: 'install' | 'remove'; phase: 'walk' | 'table' | 'rest'; t: number; dur: number }
/** a tissue sample: which species, and (from a living beast) the alleles it shows, slot by slot; a bird's or a bug's
 *  carries its genes instead (beasts/specimens.ts) */
export interface Sample { sp: string; name: string; from: number | null; shows?: Partial<Record<Slot, { sp: string; v?: string; n?: number }>>; fauna?: FaunaTag }
/** the gene bank: samples and vials by source (the stores hold the items, this the labels); a queued read names the
 *  gene of a fauna sample (two of its genes may land on one slot) */
export interface Bank { samples: Sample[]; vials: Vial[]; queue: { sample: number; slot: Slot; t: number; gene?: string }[] }
/** the Splice Rig's loaded pairing: mother, father, the vials (the rig's slot count) */
export interface Pairing { mother: number; father: number; vials: Vial[] }

interface CX { __job?: number; __beast?: Rt; __lure?: number; __lureT?: number; __lureNo?: number; __speedMul?: number; __armour?: number; __dmgMul?: number }
const X = (c: Creature) => c as unknown as CX;
export { LARGE };
/** a tame fodder-eater's pasture: the wild growth within this of its pen (or its home ground) it may crop when no
 *  trough has fodder; it crops a plant down to CROP_TO, never to the root, so its pasture grows back (V9 pacing round 3) */
const PASTURE_R = 14, CROP_TO = 0.08;
const GUARD_R = 14, TRAP_RANGE = 20, SAMPLE_S = 10, SEQ_S = 40, SURGERY_S = 30, RECOVER_S = 60;
const PEN_TYPES: RoomTypeId[] = ['pen', 'barn', 'breeding_pen'];

export function ranchOf(g: Game): Ranch | null { return (g as unknown as { beasts?: Ranch }).beasts ?? null; }

/** the ranch of the game being played (the family tree reads its lineages) */
let live: Ranch | null = null;
export const liveRanch = () => live;

export class Ranch {
  beasts: Beast[] = [];
  book = new LineageBook();
  nextId = 1;
  readonly rt = new Map<number, Rt>();
  bank: Bank = { samples: [], vials: [], queue: [] };
  /** removed cyber parts, at their wear (reinstalled before new ones are paid for) */
  spares: Implant[] = [];
  rig: Pairing | null = null;
  /** splice tries that missed since one took (the rig's pity, genome.ts BREED.pity: each lifts the next try's odds) */
  pity = 0;
  /** the episodes (rogue.ts) */
  readonly rogue: RogueRuns;
  /** birds and bugs for the gene lab: the trap's giants, the drone's net and jar (specimens.ts) */
  readonly fauna: FaunaCatch;
  /** recent events for the BEASTS screen */
  log: { t: number; text: string }[] = [];
  private r: Rand;
  private saveT = 0;
  private trapT = 0;
  /** species caught so far (PATH: first capture, 2nd species) */
  private caught = new Set<string>();
  /** each beast's species in the run's registry (one per beast and fitted-part set; ui/tree.ts leaves these out of
   *  the species tree and draws the ranch's lineages instead) */
  private sps = new Map<number, { key: string; sp: Species }>();
  constructor(readonly g: Game) {
    this.r = new Rand(hashi(g.world.seed, 0xbea575));
    this.rogue = new RogueRuns(this);
    this.fauna = new FaunaCatch(this);
    live = this;
  }
  get now() { return this.g.world.time; }
  get f() { return this.g.factory; }
  all() { return this.beasts.filter((b) => !b.dead && b.stress.phase !== 'escaped'); }
  /** a beast's design now (its genome, grown, its fitted parts): the bench and the cards draw it */
  designOf(b: Beast) { return design(b); }
  /** the work grid's opt-in priorities (1 first .. 4 last; absent: off), per beast */
  prio = new Map<number, Partial<Record<JobId, number>>>();
  /** set a job's priority (0 off): the beast's jobs follow the order, as many as its tier allows */
  setPrio(b: Beast, j: JobId, p: number) {
    const m = this.prio.get(b.id) ?? {}; if (p > 0) m[j] = p; else delete m[j]; this.prio.set(b.id, m);
    const want = (Object.entries(m) as [JobId, number][]).sort((x, y) => x[1] - y[1]).map(([k]) => k);
    b.jobs = []; b.autoJob = false;
    for (const k of want) setJobOn(b, k, true);
    b.jobs.sort((x, y) => (m[x] ?? 9) - (m[y] ?? 9));
    assignJobs(b);
  }
  byId(id: number) { return this.beasts.find((b) => b.id === id) ?? null; }
  rtOf(b: Beast | number) { return this.rt.get(typeof b === 'number' ? b : b.id) ?? null; }
  /** the ranch beast a creature carries, if any */
  of(c: Creature | null | undefined): Rt | null { return c ? X(c).__beast ?? null : null; }
  note(text: string) { this.log.unshift({ t: this.now, text }); if (this.log.length > 40) this.log.length = 40; }
  emit(ev: string, d: unknown) { try { this.g.emit(ev as never, d as never); } catch { /* listener */ } }
  private path(): { step?(k: string, n?: number): boolean; addCI?(n: number, why: string): void; has?(f: string): boolean } | null {
    return (this.g as unknown as { path?: never }).path ?? null;
  }
  has(feature: string) { const p = this.path(); try { return p?.has ? p.has(feature) : true; } catch { return true; } }

  // ---------------------------------------------------------------------------------------------- creatures
  /** put a beast on a creature (the caught wild one, a newborn, a loaded save) */
  link(b: Beast, c: Creature, home: number | null = null): Rt {
    let rt = this.rt.get(b.id);
    if (!rt) { rt = { b, c, act: 'idle', t: 0, home, bed: null, trough: null, trap: null, acc: 0, prod: this.r.range(0, 20), idleT: 0, wjob: '', op: null, sampler: null }; this.rt.set(b.id, rt); }
    rt.c = c; if (home !== null) rt.home = home;
    X(c).__beast = rt; X(c).__job = 1;
    // off the wild herd's books, onto the colony's
    const herd = this.g.world.herds.get(c.herd); if (herd) { const k = herd.indexOf(c); if (k >= 0) herd.splice(k, 1); }
    c.herd = 0; c.target = 0; c.fleeT = 0; c.order = null; c.mind = 'idle';
    try { this.g.veyr.adopt(c); } catch { c.faction = 'veyr'; }
    c.energy = Math.max(c.energy, 0.8);
    return rt;
  }
  /** a creature for a beast record, from its genome's design (and fitted parts), at x, z */
  spawnFor(b: Beast, x: number, z: number, home: number | null = null): Rt | null {
    // the adult body: a calf is scaled down by the creature's growth, not by its design (it grows into it)
    const key = b.implants.map((i) => i.id).sort().join(',');
    let e = this.sps.get(b.id);
    if (!e || e.key !== key) { e = { key, sp: this.g.run.reg.add(designOfGenome(b.genome, { fit: fitOf(b.implants) }), 'veyr', null, 'beast' as never, this.now) }; this.sps.set(b.id, e); }
    const sp = e.sp;
    const grown = grownOf(b.age), c = this.g.world.spawn(sp, 'veyr', x, z, grown < 1);
    if (!c) return null;
    if (grown < 1) c.growth = 0.35 + 0.65 * grown;
    return this.link(b, c, home);
  }
  /** swap the creature's body for the beast's design now (an implant went in or came out) */
  remesh(rt: Rt) {
    const c = rt.c; if (!c || c.dead) return;
    const x = c.x, z = c.z, yaw = c.yaw, sel = c.selected, growth = c.growth;
    try { this.g.factory?.workers.release(c); } catch { /* none */ }
    X(c).__beast = undefined;
    this.g.world.remove(c);
    const n = this.spawnFor(rt.b, x, z, rt.home);
    if (n?.c) { n.c.yaw = yaw; n.c.growth = growth; if (sel) { n.c.selected = true; this.g.sel = this.g.sel.map((s) => (s === c ? n.c! : s)); } }
  }

  // ---------------------------------------------------------------------------------------------- rooms
  private rooms() { return roomsOf(this.g)?.set ?? null; }
  roomOf(rt: Rt): Room | null { const s = this.rooms(); return s && rt.home !== null ? s.byId(rt.home) : null; }
  roomAt(x: number, z: number): Room | null { return this.rooms()?.at(x, z) ?? null; }
  typeOf(r: Room | null): RoomTypeId | null { try { return (r?.type ?? null) as RoomTypeId | null; } catch { return null; } }
  /** furniture of a kind standing in a room */
  inRoom(r: Room, kind: string): FBuilding[] { return this.f ? this.f.buildings.filter((b) => !b.dead && b.kind === kind && r.contains(b.x, b.z)) : []; }
  /** rooms beasts can live in: a pen-type room, or any room with a trough */
  penRooms(): Room[] { const s = this.rooms(); return s ? s.list.filter((r) => PEN_TYPES.includes(this.typeOf(r) as RoomTypeId) || this.inRoom(r, 'trough').length > 0) : []; }
  /** the pen with the most room for one more beast (beds free first), nearest x, z */
  pickPen(x: number, z: number, prefer?: RoomTypeId): Room | null {
    const pens = this.penRooms(); if (!pens.length) return null;
    const score = (r: Room) => {
      const beds = this.inRoom(r, 'straw_bed').length, live = [...this.rt.values()].filter((q) => q.home === r.id && !q.b.dead).length;
      const b = boundsOf(r.outline);
      return (this.typeOf(r) === prefer ? 50 : 0) + (beds - live) * 10 - live * 2 - Math.hypot(b.cx - x, b.cz - z) * 0.1;
    };
    return pens.sort((a, b) => score(b) - score(a))[0];
  }
  /** a free point inside a room (1 m clear of the walls) */
  spotIn(r: Room, rr = this.r): [number, number] {
    const b = boundsOf(r.outline);
    for (let k = 0; k < 20; k++) { const x = rr.range(b.x0 + 1, b.x1 - 1), z = rr.range(b.z0 + 1, b.z1 - 1); if (insideInset(r.outline, x, z, 0.8)) return [x, z]; }
    return [b.cx, b.cz];
  }
  /** the room's effect value (rooms/classify ROOM_TYPE effect) */
  effect(r: Room | null, key: string) { const t = this.typeOf(r); return t ? ROOM_TYPE[t]?.effect?.[key] ?? 0 : 0; }

  // ---------------------------------------------------------------------------------------------- movement
  /** walk (the yard pace) to x, z; true on arrival */
  walk(c: Creature, x: number, z: number, reach = 0.7): boolean {
    if (Math.hypot(c.x - x, c.z - z) < reach + c.radius * 0.4) { if (c.mind === 'wander' || c.mind === 'order') { c.mind = 'idle'; c.order = null; } return true; }
    if (c.mind !== 'wander' || Math.hypot(c.goalX - x, c.goalZ - z) > 0.3) { c.mind = 'wander'; c.goalX = x; c.goalZ = z; c.path = null; }
    return false;
  }
  /** go at a trot (the order pace) */
  run(c: Creature, x: number, z: number, reach = 0.7): boolean {
    if (Math.hypot(c.x - x, c.z - z) < reach + c.radius * 0.4) { if (c.mind === 'order') { c.mind = 'idle'; c.order = null; } return true; }
    const o = c.order;
    if (!o || o.kind !== 'move' || Math.hypot(o.x - x, o.z - z) > 0.3) { c.order = { kind: 'move', x, z }; c.path = null; }
    c.mind = 'order';
    return false;
  }
  /** the nearest point beside a building's footprint */
  beside(b: FBuilding, c: Creature, side = 0): [number, number] {
    const pad = 0.4 + c.radius * 0.6;
    const pts: [number, number][] = [[b.x, b.cz + b.fd + pad], [b.x, b.cz - pad], [b.cx - pad, b.z], [b.cx + b.fw + pad, b.z]];
    pts.sort((p, q) => Math.hypot(p[0] - c.x, p[1] - c.z) - Math.hypot(q[0] - c.x, q[1] - c.z));
    return pts[side % pts.length];
  }
  face(c: Creature, x: number, z: number) { c.yaw = Math.atan2(x - c.x, z - c.z); }
  emote(c: Creature, e: number, t = 2.6) { c.emote = e as never; c.emoteT = t; }

  // ---------------------------------------------------------------------------------------------- the tick
  update(dt: number) {
    if (dt <= 0) return;
    this.trapT -= dt;
    if (this.trapT <= 0) { this.trapT = 0.5; this.traps(); }
    this.sequencers(dt);
    this.fauna.update(dt);
    this.breedPens();
    for (const rt of [...this.rt.values()]) this.step(rt, dt);
    this.useRooms();
    this.rogue.update(dt);
    this.saveT += dt;
    if (this.saveT > 20) { this.saveT = 0; this.save(); }
  }
  private step(rt: Rt, dt: number) {
    const b = rt.b, c = rt.c;
    if (b.dead || rt.act === 'gone') return;
    if (!c || c.dead) {
      // the creature died in the world (a predator, a fall): the record follows
      if (c?.dead && !b.dead) { hurtBeast(b, 999, 'injury', this.now); this.died(rt); }
      return;
    }
    X(c).__job = 1;
    this.perks(rt, c);
    if (b.age < AGE.grow) c.growth = Math.max(c.growth, 0.35 + 0.65 * grownOf(b.age));
    rt.t += dt; rt.acc += dt;
    // the model, in 1 s steps
    while (rt.acc >= 1) {
      rt.acc -= 1;
      // (the needs model owns its hunger: the world's metabolism, game/world.ts, burnt the creature's own energy with
      // nothing to refill it, and a fed, penned beast died of "injuries" 20 minutes after its catch)
      c.energy = Math.max(c.energy, 0.6);
      // (and its age: beasts/age.ts ages a beast; the world's old-age roll took a Gapejaw 28 minutes after its catch)
      if (c.st?.lifespan) c.age = Math.min(c.age, c.st.lifespan * 0.9);
      const room = this.roomAt(c.x, c.z), home = this.roomOf(rt);
      let score: number | null = null;
      // (out of doors a beast with a home keeps its home's comfort: a hauler on its round lives in its pen; only a
      // room-less beast feels the open)
      const felt = room ?? home;
      if (felt) { try { score = felt.score().comfort + this.effect(felt, 'comfort'); } catch { score = null; } }
      const inBed = rt.act === 'sleep' && !!rt.bed && Math.hypot(c.x - rt.bed.x, c.z - rt.bed.z) < 1.6;
      const working = rt.act === 'work';
      // the trough in front of it: one unit at a time while it is hungry
      let food = 0;
      if (rt.act === 'eat' && rt.trough && Math.hypot(c.x - rt.trough.x, c.z - rt.trough.z) < 2.2 + c.radius) food = this.takeTrough(rt.trough, b);
      if (rt.act === 'caged' && rt.trap) food = this.takeTrough(rt.trap, b);
      if (rt.act === 'eat' && (rt.graze ?? -1) >= 0) food = this.crop(rt);
      const restBefore = b.needs.rest;
      const out = tickBeast(b, { inBed, working, room: score, food, noStarve: this.now < 30 * 60 }, this.now, 1, this.r);
      // a Pen rests 25% faster (on top of the bed or the idle rest)
      const restK = this.effect(home && room === home ? home : room, 'rest');
      if (restK && b.needs.rest > restBefore) b.needs.rest = Math.min(100, b.needs.rest + (b.needs.rest - restBefore) * restK);
      if (out.ate && (rt.trough || (rt.graze ?? -1) >= 0)) { this.emote(c, 9, 1.2); if (this.r.chance(0.5)) kickDust(this.g, c.x + Math.sin(c.yaw) * c.radius, c.y + 0.05, c.z + Math.cos(c.yaw) * c.radius, 3, { rx: 0.2, speed: 0.5, up: 0.4, size: 2.2, life: 0.6 }); }
      for (const e of out.events) this.event(rt, e);
      if (b.dead) return;
      this.produce(rt, 1);
    }
    this.behave(rt, dt);
  }
  /** take fodder from a trough or a trap's bait for a hungry beast (1 unit per step) */
  private takeTrough(t: FBuilding, b: Beast): number {
    const id = FODDER() as ItemId, have = t.inBuf.get(id) ?? 0;
    const per = 100 / (Math.max(0.1, fodderOf(b)) * NEEDS.foodMin);
    if (have < 1 || b.needs.food > 100 - per) return 0;
    t.inBuf.set(id, have - 1);
    return 1;
  }
  /** a bite of the plant it stands at (as big a mouthful as a wild one of its size takes): its forage in fodder
   *  units, a full tuft's worth about one */
  private crop(rt: Rt): number {
    const c = rt.c!, F = this.g.world.flora, i = rt.graze!;
    if (Math.hypot(c.x - F.x[i], c.z - F.z[i]) > 1 + c.radius) return 0;
    const got = F.eat(i, Math.min(0.08 * Math.max(0.4, c.size), F.bio[i] - CROP_TO));
    if (got > 0) this.g.world.eco?.grazed(F.x[i], F.z[i], got);
    return got * 0.25;
  }
  /** the nearest wild growth worth cropping on its pasture: ground cover and shrubs (not trees, not under water, not
   *  a plant another of the herd is at) within PASTURE_R of its pen; -1 when there is none */
  private pasture(rt: Rt): number {
    const c = rt.c!, F = this.g.world.flora, eco = this.g.world.eco, home = this.roomOf(rt), R = this.g.region;
    const hb = home ? boundsOf(home.outline) : null, hx = hb ? hb.cx : c.homeX, hz = hb ? hb.cz : c.homeZ;
    const taken = new Set<number>(); for (const q of this.rt.values()) if (q !== rt && (q.graze ?? -1) >= 0) taken.add(q.graze!);
    let best = -1, bd = Infinity;
    F.near(hx, hz, PASTURE_R, (i: number) => {
      const sp = F.species[F.sp[i]];
      if (F.bio[i] < 0.3 || !sp || sp.tree || !(sp.food > 0) || taken.has(i) || (eco && !eco.plantAlive(i)) || R.isWater(F.x[i], F.z[i])) return;
      const d = Math.hypot(F.x[i] - c.x, F.z[i] - c.z) - F.bio[i] * 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  /** on its pasture: to the plant, a bite a step (crop), done when full or the plant is cropped; still hungry, the next */
  private grazing(rt: Rt) {
    const b = rt.b, c = rt.c!, F = this.g.world.flora, i = rt.graze!;
    const per = 100 / (Math.max(0.1, fodderOf(b)) * NEEDS.foodMin);
    if (b.needs.food > 100 - per || F.bio[i] <= CROP_TO + 0.01 || rt.t > 60) {
      const n = b.needs.food < 80 && rt.t <= 60 ? this.pasture(rt) : -1;
      rt.graze = n; rt.t = 0;
      if (n < 0) this.setAct(rt, 'idle');
      return;
    }
    if (this.walk(c, F.x[i], F.z[i], 0.6)) this.face(c, F.x[i], F.z[i]);
  }
  /** beasts per room (the classifier's area need and the barn's beds read them) */
  private useRooms() {
    const s = this.rooms(); if (!s) return;
    const n = new Map<number, [number, number]>();
    for (const rt of this.rt.values()) if (!rt.b.dead && rt.home !== null && rt.act !== 'gone') { const k = n.get(rt.home) ?? [0, 0]; k[body(rt.b).small ? 0 : 1]++; n.set(rt.home, k); }
    for (const r of s.list) { const k = n.get(r.id) ?? [0, 0]; r.use.beastsSmall = k[0]; r.use.beastsLarge = k[1]; }
  }

  // ---------------------------------------------------------------------------------------------- behaviour
  private behave(rt: Rt, dt: number) {
    const b = rt.b, c = rt.c!;
    if (rt.act === 'gone' || rt.act === 'led') return;
    if (rt.act === 'caged') { if (rt.trap) { c.x += (rt.trap.x - c.x) * Math.min(1, dt * 4); c.z += (rt.trap.z - c.z) * Math.min(1, dt * 4); c.mind = 'idle'; c.order = null; } return; }
    if (rt.act === 'rogue' || rt.act === 'sulk') return; // rogue.ts drives it
    if (rt.op) { this.surgery(rt, dt); return; }
    if (rt.sampler) { this.sampling(rt, dt); return; }
    const home = this.roomOf(rt);
    if (rt.home !== null && !home) rt.home = null;
    if (rt.home === null && b.tamed) { const p = this.pickPen(c.x, c.z); if (p) { rt.home = p.id; this.note(`${b.name} moves into the ${p.label()}`); } }
    // needs first: hungry to the trough, tired to a bed
    const per = 100 / (Math.max(0.1, fodderOf(b)) * NEEDS.foodMin);
    if (rt.act === 'eat') {
      if ((rt.graze ?? -1) >= 0) { this.grazing(rt); return; }
      if (b.needs.food > 100 - per || !rt.trough || rt.trough.dead || (rt.trough.inBuf.get(FODDER() as ItemId) ?? 0) < 1 || rt.t > 40) { rt.trough = null; this.setAct(rt, 'idle'); }
      else { const [x, z] = this.beside(rt.trough, c, b.id); if (this.walk(c, x, z, 0.5)) this.face(c, rt.trough.x, rt.trough.z); }
      return;
    }
    if (rt.act === 'sleep') {
      if (b.needs.rest >= 96 || (b.needs.food < NEEDS.red && rt.t > 20)) { rt.bed = null; this.setAct(rt, 'idle'); return; }
      if (rt.bed && !rt.bed.dead) { if (this.walk(c, rt.bed.x, rt.bed.z, 0.3)) { c.mind = 'sleep'; c.yaw = -(rt.bed.r & 3) * Math.PI / 2; } }   // art-bio: lengthwise in the stall, head to its front
      else if (c.mind !== 'sleep') c.mind = 'sleep';
      return;
    }
    if (b.needs.food < 55 && home) {
      const t = this.inRoom(home, 'trough').find((q) => (q.inBuf.get(FODDER() as ItemId) ?? 0) >= 1);
      if (t) { this.release(rt); rt.trough = t; this.setAct(rt, 'eat'); return; }
    }
    // no fodder in its pen's troughs: a tame fodder-eater crops the wild growth on its pasture (V9 pacing round 3)
    if (b.needs.food < 45 && b.tamed && body(b).diet === 'fodder' && this.now >= (rt.pastureT ?? 0)) {
      const p = this.pasture(rt);
      if (p < 0) rt.pastureT = this.now + 10;
      else { this.release(rt); rt.trough = null; rt.graze = p; this.setAct(rt, 'eat'); return; }
    }
    if (b.needs.rest < 25) {
      this.release(rt);
      rt.bed = home ? this.freeBed(home, rt) : null;
      this.setAct(rt, 'sleep'); this.emote(c, 1, 3);
      return;
    }
    // its pen's door webbed shut (a Silk beast's episode): no work until the drone cuts it; it paces inside
    if (home && this.rogue.isWebbed(home.id) && home.contains(c.x, c.z)) {
      if (rt.act === 'work') { this.release(rt); this.setAct(rt, 'idle'); }
      if (this.r.chance(dt * 0.08)) { this.pop(c, 'WEBBED IN', 'warn'); this.emote(c, 7, 2); }
      this.idle(rt, dt); return;
    }
    // work
    const j = b.jobs[0] as JobId | undefined, mul = workMul(b, this.now);
    if (j && mul > 0 && stage(b) !== 'juvenile') { this.work(rt, j, dt); return; }
    if (rt.act === 'work') { this.release(rt); this.setAct(rt, 'idle'); }
    this.idle(rt, dt);
  }
  setAct(rt: Rt, a: Act) { if (rt.act !== a) { rt.act = a; rt.t = 0; } }
  private freeBed(r: Room, rt: Rt): FBuilding | null {
    const used = new Set([...this.rt.values()].filter((q) => q !== rt && q.act === 'sleep' && q.bed).map((q) => q.bed!.id));
    return this.inRoom(r, 'straw_bed').find((bd) => !used.has(bd.id)) ?? null;
  }
  /** the yard: a slow wander round the pen (or round where it stands) */
  private idle(rt: Rt, dt: number) {
    const c = rt.c!, home = this.roomOf(rt);
    rt.idleT -= dt;
    if (rt.idleT > 0 && c.mind === 'wander') return;
    if (rt.idleT > 0) return;
    rt.idleT = this.r.range(5, 14);
    if (home) { const [x, z] = this.spotIn(home); this.walk(c, x, z); }
    else { const a = this.r.range(0, Math.PI * 2), d = this.r.range(1, 4); this.walk(c, c.homeX + Math.cos(a) * d, c.homeZ + Math.sin(a) * d); }
  }
  /** hand a beast to the factory's workers (haul, mine, operate) */
  private release(rt: Rt) {
    if (rt.wjob && rt.c) { try { this.g.factory?.workers.release(rt.c); } catch { /* gone */ } }
    rt.wjob = '';
    if (rt.c) X(rt.c).__job = 1;
  }
  private work(rt: Rt, j: JobId, dt: number) {
    const c = rt.c!, f = this.f;
    this.setAct(rt, 'work');
    const W = f?.workers;
    switch (j) {
      case 'hauler': case 'miner': case 'assembler': {
        if (!W) break;
        const want = j === 'hauler' ? 'haul' : j === 'miner' ? 'mine' : 'operate';
        const w = W.of(c);
        if (rt.wjob === want && w && w.job !== 'idle') return;
        let target: FBuilding | null = null, seam = -1;
        if (j === 'miner') {
          let best = 1e9;
          f.seams.forEach((s, i) => { if (s.amount > 0 && !s.drill) { const d = Math.hypot(s.x - c.x, s.z - c.z); if (d < best && d < 80) { best = d; seam = i; } } });
          if (seam < 0) { this.idle(rt, dt); return; }
        }
        if (j === 'assembler') {
          target = f.buildings.filter((b) => !b.dead && b.def.station && b.on && (!b.operator || b.operator === c)).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] ?? null;
          if (!target) { this.idle(rt, dt); return; }
          if (tier(rt.b) >= 2) this.path()?.step?.('n2_machine');
        }
        const why = W.assign(c, want as never, target, seam, true);
        if (!why) { rt.wjob = want; if (j === 'hauler') this.path()?.step?.('hauls'); }
        return;
      }
      case 'guard': {
        // the pen's door, or beside the pod
        const home = this.roomOf(rt), pod = this.g.colony?.pod;
        let gx = pod ? pod.x + 3 : c.x, gz = pod ? pod.z + 3 : c.z;
        if (home?.openings?.length) { const o = home.openings[0] as unknown as { x?: number; z?: number }; if (typeof o.x === 'number' && typeof o.z === 'number') { gx = o.x; gz = o.z; } }
        // a hostile thing within 14 m of the post: charged and struck (creature.ts strike, world.ts damage; perks()
        // gives the guard its hide and, overjoyed, the +25%)
        const foe = this.foeNear(gx, gz, GUARD_R, c);
        if (foe) {
          if (c.mind !== 'attack' || c.target !== foe.id) {
            c.mind = 'attack'; c.target = foe.id; c.order = null; c.path = null;
            this.pop(c, 'ENGAGES', 'warn'); this.emote(c, 7, 2); creatureCall(c, 1);
          }
          return;
        }
        if (c.mind === 'attack' && !this.g.world.get(c.target)?.dead) return;
        if (c.mind === 'attack') { c.mind = 'idle'; c.target = 0; }
        if (this.walk(c, gx + ((rt.b.id % 3) - 1) * 1.2, gz + 1.4, 0.8)) { c.mind = 'idle'; if (pod) this.face(c, c.x + (c.x - pod.x), c.z + (c.z - pod.z)); }
        return;
      }
      case 'scout': {
        const pod = this.g.colony?.pod; if (!pod) return;
        rt.idleT -= dt;
        if (rt.idleT <= 0 || c.mind !== 'wander') { rt.idleT = this.r.range(10, 18); const a = (this.now / 40 + rt.b.id) % (Math.PI * 2), d = this.r.range(25, 60); this.walk(c, clamp(pod.x + Math.cos(a) * d, 4, this.g.region.N - 4), clamp(pod.z + Math.sin(a) * d, 4, this.g.region.N - 4)); }
        return;
      }
      default:
        // a grown fleece is clipped at the Shearing Post; producers and the crusher otherwise work where they live
        if (j === 'wool' && rt.shear) { this.shearing(rt, dt); return; }
        this.idle(rt, dt);
    }
  }
  /** the Shearing Post its fleece is clipped on: one in its room, else the nearest within 30 m, not in use */
  private shearPost(rt: Rt): FBuilding | null {
    const f = this.f, c = rt.c; if (!f || !c) return null;
    const home = this.roomOf(rt), busy = new Set([...this.rt.values()].filter((q) => q !== rt && q.shear).map((q) => q.shear));
    let best: FBuilding | null = null, bd = 30;
    for (const p of f.buildings) {
      if (p.dead || p.kind !== 'shearing_post' || busy.has(p)) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z) - (home?.contains(p.x, p.z) ? 100 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  /** walk onto the stand (its 'work' anchor, along x), neck in the bail ('head'), 4 s of clipping; the wool into the
   *  sack ('out') */
  private shearing(rt: Rt, dt: number) {
    const c = rt.c!, p = rt.shear!, f = this.f;
    if (!f || p.dead) { rt.shear = null; return; }
    const w = glbAnchor(p, 'work') ?? { x: p.x, y: p.y, z: p.z };
    // walking up (the seconds count down): a stand it cannot reach in a minute is given up, the fleece shed in place
    if (!this.walk(c, w.x, w.z, 0.45)) { rt.shearT = Math.min(0, rt.shearT ?? 0) - dt; if (rt.shearT > -60) return; }
    else if ((rt.shearT ?? 0) < 0) rt.shearT = 0;
    if ((rt.shearT ?? 0) < 0) { this.clip(rt, c.x, c.z); return; }
    c.x += (w.x - c.x) * Math.min(1, dt * 4); c.z += (w.z - c.z) * Math.min(1, dt * 4); c.mind = 'idle'; c.order = null;
    const h = glbAnchor(p, 'head'); if (h) this.face(c, h.x, h.z);
    rt.shearT = (rt.shearT ?? 0) + dt;
    if (this.r.chance(dt * 5)) this.g.fx.dust(c.x + this.r.range(-0.4, 0.4), c.y + c.size * 0.6, c.z + this.r.range(-0.3, 0.3), 2, 0xe8e0d0, { rx: 0.15, speed: 0.5, up: 0.5, size: 2.8, life: 1, grav: 0.8 });
    if (rt.shearT < 4) return;
    const o = glbAnchor(p, 'out') ?? p;
    this.clip(rt, o.x, o.z);
  }
  /** the fleece off: 4 wool, a double coat 8 (overjoyed now, or since the last clip) at x, z */
  private clip(rt: Rt, x: number, z: number) {
    const f = this.f, c = rt.c, id = itemOr('wool', 'fibre'), n = this.isJoy(rt.b) || rt.coat2 ? 8 : 4;
    rt.coat2 = false;
    const got = f && ITEMS[id as ItemId] ? f.add(id as ItemId, n, x, z) : 0;
    if (got > 0 && c) { this.pop(c, `+${got} ${(ITEMS[id as ItemId]?.name ?? id).toUpperCase()}`, 'good'); sfx('click', 1, 0.5); }
    rt.shear = null; rt.shearT = 0; rt.prod = 0;
  }
  /** passive producers (N0 jobs) and the crusher: per model step */
  private produce(rt: Rt, dt: number) {
    const b = rt.b, c = rt.c, f = this.f, j = b.jobs[0] as JobId | undefined;
    if (!c || !f || !j || rt.act === 'rogue' || rt.act === 'sulk' || rt.act === 'caged' || rt.act === 'led' || rt.op) return;
    const mul = workMul(b, this.now); if (mul <= 0) return;
    const P: Partial<Record<JobId, [string, number, number]>> = {
      fertilizer: [itemOr('dung', 'fertilizer'), 1, 40], wool: [itemOr('wool', 'fibre'), 4, 180], silk: [itemOr('silk'), 1, 60], oil: [itemOr('oil', 'bio_oil'), 1, 90],
    };
    if (j === 'crusher') {
      rt.prod += dt * mul;
      if (rt.prod >= 30) {
        rt.prod = 0;
        const ore = itemOr('crushed_ore'), out = itemOr('iron_pellet');
        if (ITEMS[ore as ItemId] && f.take(ore as ItemId, 1)) {
          f.add(out as ItemId, 2, c.x, c.z);
          // overjoyed: copper too (copper pellets where the item exists; copper ore otherwise)
          const cu = itemOr('copper_pellet', 'copper_ore');
          const extra = this.isJoy(b) && ITEMS[cu as ItemId] ? f.add(cu as ItemId, 1, c.x, c.z) : 0;
          this.pop(c, '+2 ' + (ITEMS[out as ItemId]?.name ?? out).toUpperCase() + (extra ? ` +1 ${(ITEMS[cu as ItemId]?.name ?? cu).toUpperCase()}` : ''), 'good');
          c.atkAnim = 0;
        }
      }
      return;
    }
    const p = P[j]; if (!p || !ITEMS[p[0] as ItemId]) return;
    if (rt.shear) return;
    rt.prod += dt * mul;
    // a grown fleece goes to the Shearing Post when there is one (work: shearing)
    if (j === 'wool' && rt.prod >= p[2]) { const post = this.shearPost(rt); if (post) { rt.shear = post; rt.shearT = 0; return; } }
    if (rt.prod >= p[2]) {
      rt.prod = 0;
      // no Shearing Post: the fleece is shed where it stands (a double coat too)
      const dbl = j === 'wool' && (this.isJoy(b) || rt.coat2); if (j === 'wool') rt.coat2 = false;
      const got = f.add(p[0] as ItemId, p[1] * (dbl ? 2 : 1), c.x, c.z);
      if (got > 0) {
        this.pop(c, `+${got} ${(ITEMS[p[0] as ItemId]?.name ?? p[0]).toUpperCase()}`, 'good');
        if (j === 'fertilizer') kickDust(this.g, c.x - Math.sin(c.yaw) * c.radius, c.y + 0.05, c.z - Math.cos(c.yaw) * c.radius, 5, { rx: 0.3, speed: 0.5, up: 0.3, size: 2.8, life: 0.9 });
        else if (j === 'wool' || j === 'silk') this.g.fx.dust(c.x, c.y + c.size * 0.5, c.z, 5, j === 'wool' ? 0xe8e0d0 : 0xf0f4ff, { rx: 0.25, speed: 0.6, up: 0.7, size: 2.8, life: 0.9, grav: 0.6 });
        else kickDust(this.g, c.x, c.y + 0.05, c.z, 5, { rx: c.size * 0.3, speed: 0.7, up: 0.35, size: 2.6, life: 0.8 });
      }
    }
  }
  isJoy(b: Beast) { return b.stress.joyUntil > this.now; }
  /** the job's standing perks on the creature (game/world.ts reads them): a guard's hide takes a third of each blow
   *  (the table's 3x HP) and, overjoyed, hits 25% harder; an overjoyed hauler walks 50% faster (a rogue run sets its
   *  own pace) */
  private perks(rt: Rt, c: Creature) {
    const x = X(c), b = rt.b, j = b.jobs[0], joy = this.isJoy(b);
    x.__armour = b.jobs.includes('guard') && b.tamed ? 1 / 3 : undefined;
    x.__dmgMul = j === 'guard' && joy ? JOB.guard.joy.mul : undefined;
    if (rt.act !== 'rogue') x.__speedMul = j === 'hauler' && joy ? JOB.hauler.joy.mul : undefined;
  }
  /** a hostile creature within r of (x, z): a wild hunter or a rival, or anything going for a ranch beast or the pod */
  private foeNear(x: number, z: number, r: number, self: Creature): Creature | null {
    let best: Creature | null = null, bd = r;
    this.g.world.near(x, z, r, (o) => {
      if (o === self || o.dead || X(o).__beast || X(o).__lure || o.titan) return;
      if (o.faction !== 'wild' && o.faction !== 'rival') return;
      const t = o.target ? this.g.world.get(o.target) : null;
      const hostile = o.faction === 'rival' || o.diet === 'carn' || ((o.mind === 'attack' || o.mind === 'hunt' || o.mind === 'stalk') && (!t || !!X(t).__beast || t.faction !== 'wild'));
      if (!hostile) return;
      const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; }
    });
    return best;
  }
  /** a station's speed from its beast operator (beasts/system.ts wraps the machine step): the Assembler job's +50%,
   *  2x overjoyed, less when uneasy (net of the factory's own operator bonus, factory.ts speedOf) */
  machineBoost(m: FBuilding): number {
    const op = m.operator; if (!op || op.dead) return 1;
    const rt = this.of(op); if (!rt || !rt.b.jobs.includes('assembler')) return 1;
    const W = this.f?.workers; if (!W || !W.operating(m)) return 1;
    const own = 1 + 0.5 * W.moodOf(op), mul = workMul(rt.b, this.now);
    const want = this.isJoy(rt.b) && rt.b.jobs[0] === 'assembler' ? 2 : 1 + 0.5 * Math.min(1, mul);
    return want / own;
  }
  pop(c: Creature, text: string, kind: 'good' | 'warn' | 'info' = 'info') { try { floatText(this.g, c.x, c.y + c.size * 0.9 + 0.4, c.z, text, kind, { life: 2.2 }); } catch { /* no layer */ } }

  // ---------------------------------------------------------------------------------------------- model events
  private event(rt: Rt, e: import('./beast').BeastEvent) {
    const b = rt.b, c = rt.c;
    switch (e.k) {
      case 'tamed':
        toast(`<b>${b.name}</b> the ${b.lineageName} is tame. ${b.jobs[0] ? `It is suited to <b>${JOB[b.jobs[0]].name}</b>.` : 'It has no job without a neural implant.'}`, 'good', 4200);
        this.note(`${b.name} is tame`); this.emit('beast-tamed', { id: b.id });
        if (c) { this.emote(c, 4, 3); this.g.fx.burst(c.x, c.y + c.size * 0.8, c.z, 10, 0xffd860, { glow: true, speed: 1.2, up: 1.5, size: 2, life: 0.8 }); }
        this.path()?.addCI?.(3, 'a working beast');
        break;
      case 'grown': this.note(`${b.name} is grown`); if (c) c.growth = 1; break;
      case 'uneasy': if (c) this.emote(c, 7, 2.4); break;
      case 'breaking': if (c) { this.emote(c, 7, 4); this.pop(c, 'BREAKING', 'warn'); } this.note(`${b.name} is breaking (${Math.round(b.stress.v)})`); break;
      case 'alert': {
        const j = b.jobs[0], text = j ? JOB[j].rogue.text : 'it will lash out';
        if (!this.rogue.cards) toast(`<b>${b.name}</b> is about to go rogue (${text}) in ${Math.round(e.eta)} s`, 'warn', 4200);
        if (c) { this.emote(c, 7, 5); this.pop(c, 'ABOUT TO GO ROGUE', 'warn'); }
        sfx('qte-tick', 1, 0.7);
        this.emit('beast-alert', { id: b.id, eta: e.eta, kind: this.rogue.kindOf(rt), text, label: rogueLabel(this.rogue.kindOf(rt)) });
        break;
      }
      case 'rogue': this.release(rt); this.rogue.start(rt, e.dur); break;
      case 'rogueEnd': this.rogue.end(rt); break;
      case 'sulk': this.release(rt); this.setAct(rt, 'sulk'); if (c) { this.emote(c, 7, 6); c.mind = 'rest'; } this.note(`${b.name} sulks`); break;
      case 'sulkEnd': this.setAct(rt, 'idle'); break;
      case 'escape': this.escape(rt); break;
      case 'overjoyed': this.overjoyed(rt); break;
      case 'joyEnd': break;
      case 'due': this.birth(rt); break;
      case 'died': this.died(rt); break;
    }
  }
  private escape(rt: Rt) {
    const b = rt.b, c = rt.c;
    this.release(rt);
    b.stress.phase = 'escaped';
    this.setAct(rt, 'gone');
    if (c && !c.dead) {
      X(c).__beast = undefined; X(c).__job = 0;
      this.g.veyr.allies.delete(c);
      c.faction = 'wild'; c.order = null; c.mind = 'flee'; c.fleeT = 8; c.target = 0;
      const pod = this.g.colony?.pod; if (pod) { c.scareX = pod.x; c.scareZ = pod.z; }
      this.pop(c, 'ESCAPED', 'warn');
    }
    if (rt.trap) { rt.trap.status = 'idle'; rt.trap = null; }
    toast(`<b>${b.name}</b> slips out and runs wild. An untamed or job-less N0 beast escapes when its meter fills.`, 'warn', 4800);
    sfx('callL', 1, 0.8);
    this.note(`${b.name} escaped`); this.emit('beast-escaped', { id: b.id });
  }
  private overjoyed(rt: Rt) {
    const b = rt.b, c = rt.c, j = b.jobs[0];
    const what = j ? JOB[j].joy.text : 'a happy beast';
    if (c) { this.g.fx.burst(c.x, c.y + c.size, c.z, 24, 0xffe070, { glow: true, speed: 2.2, up: 2.4, size: 2.4, life: 1.1 }); this.emote(c, 4, 4); this.pop(c, 'OVERJOYED', 'good'); }
    sfx('qte-good', 1, 0.8);
    toast(`<b>${b.name}</b> is overjoyed: ${what}`, 'good', 4000);
    // the instant gifts
    if (j === 'miner' && ITEMS['crystal' as ItemId] && c) this.f?.add('crystal' as ItemId, 1, c.x, c.z);
    if (j === 'scout' && c) this.wildNear(c.x, c.z);
    if (j === 'wool') rt.coat2 = true;
    this.note(`${b.name} is overjoyed`); this.emit('beast-overjoyed', { id: b.id, job: j });
  }
  /** the bio-loop species open now: the first region's, then each biome's at its CI tier (beasts/biomes.ts; no PATH,
   *  as on a QA stage: all of them) */
  openSpecies(): string[] { const p = this.path() as { tier?: number } | null; return openSpecies(p && typeof p.tier === 'number' ? p.tier : 9); }
  /** a scout brings in a capturable beast: a wild one of the species open now that the trap holds walks up near it */
  wildNear(x: number, z: number) {
    const ids = this.openSpecies().filter((s) => SPECIES_GENES[s] && (!LARGE.includes(s) || this.has('capture:large')));
    if (!ids.length) return;
    const sp = this.r.pick(ids);
    // it is driven up to a baited Cage Trap when there is one (inside the trap's lure range), else beside the scout
    const trap = this.f?.buildings.filter((b) => !b.dead && b.kind === 'cage_trap' && (b.inBuf.get(FODDER() as ItemId) ?? 0) >= 2).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    const a = this.r.range(0, Math.PI * 2), d = trap ? this.r.range(6, 9) : this.r.range(3, 6);
    const px = (trap?.x ?? x) + Math.cos(a) * d, pz = (trap?.z ?? z) + Math.sin(a) * d;
    const Rg = (this.g.world as unknown as { region: { pal: never } }).region;
    import('../life/design').then(({ wildDesign }) => {
      const dz = wildDesign(sp, Rg.pal, (this.now * 1000) | 0);
      const s = this.g.run.reg.add(dz, 'wild', null, 'grazer' as never, this.now);
      const c = this.g.world.spawn(s, 'wild', px, pz, false);
      if (c) { c.homeX = px; c.homeZ = pz; this.pop(c, 'BROUGHT IN', 'good'); this.note(`A ${speciesName(sp)} was driven in${trap ? ' to the Cage Trap' : ''}`); }
    }).catch(() => { /* no design */ });
  }
  /** the record is dead (age, hunger, a fight): the creature too, the herd told */
  died(rt: Rt) {
    const b = rt.b, c = rt.c;
    this.release(rt);
    this.setAct(rt, 'gone');
    if (c && !c.dead) this.g.world.kill(c, null);
    if (c) X(c).__beast = undefined;
    const why = b.dead?.cause === 'age' ? 'of old age' : b.dead?.cause === 'starvation' ? 'of hunger' : b.dead?.cause === 'rogue' ? 'put down' : 'of its injuries';
    toast(`<b>${b.name}</b> the ${b.lineageName} died ${why}`, 'warn', 4200);
    this.note(`${b.name} died ${why}`); this.emit('beast-died', { id: b.id, cause: b.dead?.cause });
  }

  // ---------------------------------------------------------------------------------------------- capture
  /** baited traps lure and shut in wild beasts; a caught one waits for the lead */
  private traps() {
    const f = this.f; if (!f) return;
    const traps = f.buildings.filter((b) => !b.dead && b.kind === 'cage_trap');
    for (const t of traps) {
      const held = [...this.rt.values()].find((q) => q.trap === t && q.act === 'caged');
      const giant = this.fauna.holds(t);
      trapDoor(t.id, !!held || giant);
      if (held || giant) { t.status = 'blocked'; continue; }
      const bait = t.inBuf.get(FODDER() as ItemId) ?? 0;
      if (bait < 2) { t.status = 'starved'; continue; }
      t.status = 'working';
      // the lured one walks to the bait
      let lured: Creature | null = null;
      for (const c of this.g.world.creatures) if (!c.dead && X(c).__lure === t.id) { lured = c; break; }
      if (!lured) {
        let best = 1e9;
        this.g.world.near(t.x, t.z, TRAP_RANGE, (c) => {
          if (c.dead || c.faction !== 'wild' || X(c).__lure || (X(c).__lureNo ?? 0) > this.now || !this.catchable(c)) return;
          // (a trap set for some kinds lures only those: `lureSp` on the trap, a list of species ids)
          const only = (t as unknown as { lureSp?: string[] }).lureSp; if (only?.length && !only.includes((c.sp.design as unknown as { beast?: string }).beast ?? '')) return;
          const d = Math.hypot(c.x - t.x, c.z - t.z); if (d < best) { best = d; lured = c; }
        });
        if (lured) { X(lured).__lure = t.id; X(lured).__lureT = this.now; X(lured).__job = 1; this.emote(lured, 10, 3); }
        // no beast comes: a giant bug of trap size may (specimens.ts, the same size rule)
        else this.fauna.lureGiant(t);
        continue;
      }
      const c = lured as Creature;
      // one that bolts, or cannot reach the bait in 45 s (water, a wall, a herd in the way), is let go and left alone
      // a while: a beast stuck far off would otherwise hold the trap for good while others graze beside it
      if (c.mind === 'flee' || this.now - (X(c).__lureT ?? this.now) > 45) {
        if (c.mind !== 'flee') { c.mind = 'idle'; c.goalX = c.x; c.goalZ = c.z; }
        X(c).__lure = 0; X(c).__job = 0; X(c).__lureNo = this.now + 120; continue;
      }
      if (this.walk(c, t.x, t.z, 0.3)) this.shut(t, c);
    }
  }
  /** a wild creature a trap holds: a bio-loop species of medium size or under (large ones need capture:large) */
  catchable(c: Creature): boolean {
    const id = (c.sp.design as unknown as { beast?: string }).beast;
    if (!id || !SPECIES_GENES[id] || c.titan || !c.mature) return false;
    return !LARGE.includes(id) || this.has('capture:large');
  }
  /** the drop door falls: a Beast at stress 60, untamed, in the cage */
  shut(t: FBuilding, c: Creature): Rt {
    const id = (c.sp.design as unknown as { beast: string }).beast;
    X(c).__lure = 0;
    const b = catchWild(this.nextId++, id, hashi(c.id, Math.floor(this.now), 0xca7));
    this.beasts.push(b);
    const lin = this.book.note(b.genome, this.now);
    const rt = this.link(b, c);
    rt.trap = t; this.setAct(rt, 'caged'); trapDoor(t.id, true);
    t.inBuf.set(FODDER() as ItemId, Math.max(0, (t.inBuf.get(FODDER() as ItemId) ?? 0) - 2));
    // bait is the cage's food while it waits
    sfx('crack', 1, 0.8); sfx('callS', c.size, 0.7);
    kickDust(this.g, t.x, t.y + 0.05, t.z, 12, { rx: 1, speed: 1.3, up: 0.45, size: 3, life: 0.9 });
    this.pop(c, 'CAUGHT', 'good');
    toast(`The trap shuts on a <b>${speciesName(id)}</b>. Stress 60: feed it and let it rest 2 minutes to tame it.`, 'good', 4600);
    this.note(`Caught a ${speciesName(id)} (${b.name})`);
    const first = this.caught.size === 0; this.caught.add(id);
    if (first) this.path()?.step?.('capture');
    if (this.caught.size >= 2) this.path()?.step?.('second_species');
    if (lin.isNew) this.path()?.addCI?.(5, 'a new lineage');
    this.emit('beast-caught', { id: b.id, species: id, trap: t.id });
    return rt;
  }
  /** robot/lead.ts: the lead has the beast (out of the cage, on the tether) */
  takeFromCage(rt: Rt) { if (rt.trap) { rt.trap.status = 'idle'; rt.trap = null; } this.setAct(rt, 'led'); }
  /** robot/lead.ts: delivered into a room */
  settle(rt: Rt, room: Room | null) {
    rt.home = room?.id ?? null; this.setAct(rt, 'idle'); rt.idleT = 0;
    if (rt.c) { rt.c.homeX = rt.c.x; rt.c.homeZ = rt.c.z; rt.c.order = null; rt.c.mind = 'idle'; }
    if (room) this.note(`${rt.b.name} is penned in the ${room.label()}`);
  }

  // ---------------------------------------------------------------------------------------------- breeding
  /** the Splice Rig's pairing: queued; it happens in a Breeding Pen (the pair is moved there) */
  pair(motherId: number, fatherId: number, vials: Vial[]): string | null {
    const m = this.byId(motherId), fa = this.byId(fatherId);
    if (!m || !fa) return 'Pick two beasts';
    const why = canBreed(m, fa, this.now); if (why) return why;
    const bp = this.penRooms().find((r) => this.typeOf(r) === 'breeding_pen') ?? null;
    if (!bp) return 'Needs a Breeding Pen (a nest, a trough and two beds in a room)';
    for (const b of [m, fa]) { const rt = this.rtOf(b); if (rt) rt.home = bp.id; }
    this.rig = { mother: m.id, father: fa.id, vials: vials.slice() };
    this.note(`Pairing ${m.name} x ${fa.name}${vials.length ? ` with ${vials.length} vial${vials.length > 1 ? 's' : ''}` : ''}`);
    return null;
  }
  spliceOpts(vials: Vial[] = []) {
    const s = this.rooms();
    const geneLab = !!s?.list.some((r) => this.typeOf(r) === 'gene_lab');
    const labNodes = ['splice_slot3', 'carrier_test', 'clean_bench'].filter((n) => { const p = this.path() as unknown as { owns?(id: string): boolean } | null; try { return !!p?.owns?.(n); } catch { return false; } }).length;
    return { vials, geneLab, labNodes, pity: this.pity };
  }
  /** the rig's slot count (PATH splice:n) */
  rigSlots() { return this.has('splice:4') ? 4 : this.has('splice:3') ? 3 : 2; }
  private breedPens() {
    const s = this.rooms(); if (!s || !this.f) return;
    for (const r of s.list) {
      if (this.typeOf(r) !== 'breeding_pen') continue;
      const here = [...this.rt.values()].filter((q) => q.home === r.id && !q.b.dead && q.c && r.contains(q.c.x, q.c.z) && q.act !== 'rogue' && q.act !== 'sulk');
      const trough = this.inRoom(r, 'trough').find((t) => (t.inBuf.get(FODDER() as ItemId) ?? 0) >= 2);
      if (!trough || here.length < 2) continue;
      // the rig's pairing first, else any two that may
      let pairM: Rt | undefined, pairF: Rt | undefined, vials: Vial[] = [];
      if (this.rig) { pairM = here.find((q) => q.b.id === this.rig!.mother); pairF = here.find((q) => q.b.id === this.rig!.father); }
      if (pairM && pairF && !canBreed(pairM.b, pairF.b, this.now)) vials = this.rig!.vials;
      else {
        pairM = pairF = undefined;
        for (const a of here) { for (const o of here) if (a !== o && !canBreed(a.b, o.b, this.now) && a.b.id !== this.rig?.mother && a.b.id !== this.rig?.father) { pairM = a; pairF = o; break; } if (pairM) break; }
      }
      if (!pairM || !pairF) continue;
      // fauna (life/courtship): the pair court first; a won display lifts the odds, a refusal waits for another try
      const court = penCourtship(this.g.world, pairM.c, pairF.c);
      if (court === 'wait' || court === 'lost') continue;
      // the vials come out of the stores (a vial the stores no longer hold is dropped from the pairing)
      const V = VIAL();
      vials = vials.filter(() => !V || this.f!.take(V as ItemId, 1));
      trough.inBuf.set(FODDER() as ItemId, (trough.inBuf.get(FODDER() as ItemId) ?? 0) - 2);
      const p = conceive(pairM.b, pairF.b, this.now, this.r, { ...this.spliceOpts(vials), vials });
      // gestation -20% in a Breeding Pen
      const k = 1 + this.effect(r, 'gestation');
      p.due = p.conceived + AGE.gestation * k; pairM.b.cooldownUntil = p.due + AGE.cooldown;
      for (const v of vials) { const i = this.bank.vials.findIndex((x) => x.slot === v.slot && x.sp === v.sp); if (i >= 0) this.bank.vials.splice(i, 1); }
      if (this.rig && pairM.b.id === this.rig.mother) this.rig = null;
      for (const q of [pairM, pairF]) if (q.c) { this.emote(q.c, 4, 4); this.g.fx.burst(q.c.x, q.c.y + q.c.size, q.c.z, 8, 0xff8ac0, { glow: true, speed: 0.8, up: 1.4, size: 2, life: 1 }); }
      sfx('callS', 1, 0.6);
      this.note(`${pairM.b.name} carries ${pairF.b.name}'s litter (due in ${Math.round(p.due - this.now)} s)`);
      toast(`<b>${pairM.b.name}</b> and <b>${pairF.b.name}</b> mate. A litter of ${p.litter.length} is due in ${fmt(p.due - this.now)}${vials.length ? `, ${vials.length} vial${vials.length > 1 ? 's' : ''} spliced in` : ''}.`, 'good', 4200);
      this.emit('beast-conceived', { mother: pairM.b.id, father: pairF.b.id, due: p.due });
    }
  }
  /** due: the litter is born at the nest (or where the mother stands) */
  birth(rt: Rt) {
    const m = rt.b, p = m.pregnancy; if (!p) return;
    const fa = this.byId(p.father), c = rt.c, logs = p.logs;
    const kids = deliver(m, fa, Math.max(this.now, p.due), () => this.nextId++);
    const home = this.roomOf(rt), nest = home ? this.inRoom(home, 'nest')[0] : null;
    const x = nest?.x ?? c?.x ?? 0, z = nest?.z ?? c?.z ?? 0;
    kids.forEach((k, i) => {
      this.beasts.push(k);
      const lin = this.book.note(k.genome, this.now);
      const a = (i / Math.max(1, kids.length)) * Math.PI * 2;
      const krt = this.spawnFor(k, x + Math.cos(a) * 0.6, z + Math.sin(a) * 0.6, rt.home);
      if (krt?.c) { kickDust(this.g, krt.c.x, krt.c.y + 0.05, krt.c.z, 10, { rx: 0.5, speed: 1, up: 0.5, size: 2.8, life: 0.9 }); this.pop(krt.c, k.lineageName.toUpperCase(), 'good'); }
      const log = logs[i];
      if (lin.isNew) { this.path()?.addCI?.(5, 'a new lineage'); toast(`A new lineage is born: <b>${k.lineageName}</b>`, 'good', 5000); }
      const arch = archetypeOf(k.genome);
      if (arch?.id === 'dungbull') this.path()?.step?.('dungbull');
      if (arch?.id === 'fourhand') this.path()?.step?.('fourhand');
      this.note(`${k.name} born (${k.lineageName})${log?.spliced.length ? `, spliced ${log.spliced.map((s) => SLOT_NAME[s]).join(', ')}` : ''}${log?.failed.length ? `, failed ${log.failed.map((s) => SLOT_NAME[s]).join(', ')}` : ''}`);
      this.emit('beast-born', { id: k.id, mother: m.id, father: fa?.id ?? null, lineage: k.lineage, log });
    });
    // the rig's pity: a litter with no kid that took every vial lifts the next try's odds; one that took resets it
    if (logs.some((l) => l && (l.spliced.length || l.failed.length))) this.pity = logs.some((l) => l && l.spliced.length && !l.failed.length) ? 0 : this.pity + 1;
    sfx('birth', 1, 0.8);
    if (kids.length) toast(`<b>${m.name}</b> gives birth: ${kids.map((k) => `<b>${k.name}</b> (${k.lineageName})`).join(', ')}. Grown in 6:00.`, 'good', 5000);
  }

  // ---------------------------------------------------------------------------------------------- genes
  /** queue a sampling: the beast walks to the nearest sampler (10 s, +10 stress) */
  sample(id: number): string | null {
    const rt = this.rtOf(id); if (!rt?.c || rt.b.dead) return 'No such beast';
    if (rt.act === 'rogue' || rt.act === 'caged' || rt.act === 'led' || rt.op) return `${rt.b.name} is busy`;
    const s = this.nearestKind('sampler', rt.c.x, rt.c.z); if (!s) return 'Needs a Sampler';
    this.release(rt); rt.sampler = s; this.setAct(rt, 'sample');
    return null;
  }
  private sampling(rt: Rt, dt: number) {
    const s = rt.sampler!, c = rt.c!;
    if (s.dead) { rt.sampler = null; this.setAct(rt, 'idle'); return; }
    const [x, z] = this.beside(s, c);
    if (rt.act !== 'sample' || rt.t < 0) { this.setAct(rt, 'sample'); }
    if (!this.walk(c, x, z, 0.4)) { rt.t = 0; return; }
    this.face(c, s.x, s.z);
    if (rt.t > SAMPLE_S) {
      rt.sampler = null; this.setAct(rt, 'idle');
      rt.b.stress.v = Math.min(100, rt.b.stress.v + 10);
      this.addSample(this.sampleOf(rt.b), 1, c.x, c.z);
      this.emote(c, 7, 2); sfx('squelch', 0.8, 0.6);
      this.pop(c, '+1 TISSUE SAMPLE', 'good');
    } else if (Math.floor(rt.t * 2) !== Math.floor((rt.t - dt) * 2)) this.g.fx.spray(s.x, s.y + 0.8, s.z, 0, 1, 0, 2, 0xd04a4a, { speed: 0.8, size: 1.6, life: 0.4 });
  }
  sampleOf(b: Beast): Sample {
    const sh: Sample['shows'] = {};
    for (const s of SLOTS) { const a = shown(b.genome.slots[s]); sh[s] = { sp: a.sp, v: a.v, n: a.n }; }
    const base = shown(b.genome.slots.torso).sp;
    return { sp: base, name: b.name, from: b.id, shows: sh };
  }
  /** samples into the stores (items) and the bank (labels) */
  addSample(s: Sample, n: number, x?: number, z?: number) {
    const got = this.f?.add(SAMPLE() as ItemId, n, x, z) ?? 0;
    for (let i = 0; i < Math.max(got, this.f ? 0 : n); i++) this.bank.samples.push({ ...s });
    if (got || !this.f) this.emit('beast-sample', { sp: s.sp, n: got || n });
    return got;
  }
  /** a carcass's three samples (the Sampler on a corpse, or the corpse harvest) */
  carcass(spId: string, x?: number, z?: number) {
    if (!SPECIES_GENES[spId]) return 0;
    return this.addSample({ sp: spId, name: speciesName(spId), from: null }, 3, x, z);
  }
  /** queue a vial: sample index, slot, and for a bird's or a bug's sample the gene (the Sequencer works them in order) */
  sequence(sample: number, slot: Slot, gene?: string): string | null {
    if (!this.nearestKind('sequencer', 0, 0)) return 'Needs a Sequencer';
    const s = this.bank.samples[sample]; if (!s) return 'No such sample';
    if (!this.vialOf(s, slot, gene)) return `A ${s.fauna ? s.name : speciesName(s.sp)} has nothing for ${SLOT_NAME[slot]}`;
    this.bank.queue.push({ sample, slot, t: 0, gene });
    return null;
  }
  vialOf(s: Sample, slot: Slot, gene?: string): Vial | null {
    if (s.fauna) return faunaVial(s, slot, gene);
    const a = s.shows?.[slot];
    if (a) { if (slot === 'organ' && !a.v) return null; return { slot, sp: a.sp, v: a.v, n: a.n }; }
    return makeVial(s.sp, slot);
  }
  private sequencers(dt: number) {
    const q = this.bank.queue[0]; if (!q || !this.f) return;
    const seq = this.f.buildings.find((b) => !b.dead && b.kind === 'sequencer' && b.on);
    if (!seq) return;
    const s = this.bank.samples[q.sample];
    if (!s) { this.bank.queue.shift(); return; }
    seq.status = seq.sat > 0.05 ? 'working' : 'nopower';
    q.t += dt * Math.max(0.2, seq.sat);
    seq.work = 1; seq.phase += dt;
    if (q.t < SEQ_S) return;
    const R = REAGENT();
    if (R && !this.f.take(R as ItemId, 1)) { seq.status = 'starved'; q.t = SEQ_S; return; }
    if (!this.f.take(SAMPLE() as ItemId, 1)) { this.bank.queue.shift(); this.bank.samples.splice(q.sample, 1); toast('The sample is gone from the stores (spoiled or used at the desk)', 'warn', 3000); return; }
    this.bank.queue.shift();
    this.bank.samples.splice(q.sample, 1);
    for (const o of this.bank.queue) if (o.sample > q.sample) o.sample--;
    const v = this.vialOf(s, q.slot, q.gene); if (!v) return;
    const V = VIAL(); if (V) this.f.add(V as ItemId, 1, seq.x, seq.z);
    this.bank.vials.push(v);
    seq.status = 'idle';
    sfx('done', 1, 0.6);
    this.g.fx.burst(seq.x, seq.y + 1.2, seq.z, 10, 0x6ad0c0, { glow: true, speed: 0.8, up: 1.2, size: 2, life: 0.8 });
    toast(`Gene vial: <b>${q.gene ? geneLabel(q.gene) : SLOT_NAME[q.slot]}</b> of ${s.from ? s.name : s.fauna ? `a ${s.name}` : `a ${speciesName(s.sp)}`}`, 'good', 3000);
    this.emit('beast-vial', { vial: v });
  }
  nearestKind(kind: string, x: number, z: number): FBuilding | null {
    const f = this.f; if (!f) return null;
    let best: FBuilding | null = null, bd = 1e9;
    for (const b of f.buildings) if (!b.dead && b.kind === kind) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  // ---------------------------------------------------------------------------------------------- implants
  /** what an implant part costs (a neural item from the stores; a cyber part from the spares or its bill) */
  partBill(part: string): Record<string, number> {
    if (NEURAL[part]) return ITEMS[part as ItemId] ? { [part]: 1 } : {};
    if (this.spares.some((s) => s.id === part)) return {};
    return CYBER_IMPLANT(part)?.cost ?? {};
  }
  canPay(bill: Record<string, number>) { return Object.entries(bill).every(([id, n]) => !ITEMS[id as ItemId] || (this.f?.count(id as ItemId) ?? 0) >= n); }
  /** queue an install or a removal at the nearest Implant Table */
  operate(id: number, part: string, kind: 'install' | 'remove'): string | null {
    const rt = this.rtOf(id); if (!rt?.c || rt.b.dead) return 'No such beast';
    if (rt.op) return `${rt.b.name} is already booked for the table`;
    if (!rt.b.tamed) return `${rt.b.name} must be tame first`;
    if ([...this.rt.values()].some((q) => q.op?.phase === 'table' && q !== rt && q.op.table === this.nearestKind('implant_table', rt.c!.x, rt.c!.z))) { /* the table queues: it waits its turn */ }
    const table = this.nearestKind('implant_table', rt.c.x, rt.c.z); if (!table) return 'Needs an Implant Table';
    if (kind === 'install') {
      if (rt.b.implants.some((i) => i.id === part) && NEURAL[part]) return 'Already fitted';
      const bill = this.partBill(part); if (!this.canPay(bill)) return `Needs ${Object.entries(bill).map(([k, n]) => `${n} ${ITEMS[k as ItemId]?.name ?? k}`).join(', ')}`;
    } else if (!rt.b.implants.some((i) => i.id === part)) return 'Not fitted';
    this.release(rt);
    rt.op = { table, part, kind, phase: 'walk', t: 0, dur: 0 };
    this.setAct(rt, 'surgery');
    return null;
  }
  private surgery(rt: Rt, dt: number) {
    const op = rt.op!, c = rt.c!, b = rt.b, t = op.table;
    if (t.dead) { rt.op = null; this.setAct(rt, 'idle'); return; }
    const room = this.roomAt(t.x, t.z);
    if (op.phase === 'walk') {
      // one at a time on the table
      if ([...this.rt.values()].some((q) => q !== rt && q.op?.table === t && q.op.phase === 'table')) { this.walk(c, t.x + 2.4, t.z + 2, 0.8); return; }
      if (!this.walk(c, t.x, t.z, 0.4)) return;
      if (op.kind === 'install') {
        const bill = this.partBill(op.part);
        if (!this.canPay(bill)) { toast(`The ${partName(op.part)} for <b>${b.name}</b> is not in the stores`, 'warn', 3000); rt.op = null; this.setAct(rt, 'idle'); return; }
        for (const [id, n] of Object.entries(bill)) if (ITEMS[id as ItemId]) this.f?.take(id as ItemId, n);
      }
      op.phase = 'table'; op.t = 0; op.dur = SURGERY_S * (1 + this.effect(room, 'install'));
      c.mind = 'sleep'; c.yaw = Math.PI / 2 - (t.r & 3) * Math.PI / 2; t.status = 'working'; t.work = 1;   // art-bio: head into the table's neck yoke (+x)
      sfx('weld' as never, 1, 0.6);
      return;
    }
    op.t += dt;
    if (op.phase === 'table') {
      c.x += (t.x - c.x) * Math.min(1, dt * 6); c.z += (t.z - c.z) * Math.min(1, dt * 6); c.mind = 'sleep';
      t.phase += dt; t.work = 1;
      // the welding arm's sparks and the zap of the neural seat
      if (this.r.chance(dt * 14)) {
        const hx = t.x + this.r.range(-0.4, 0.4), hz = t.z + this.r.range(-0.3, 0.3), hy = t.y + 1.05 + c.size * 0.25;
        this.g.fx.spray(hx, hy, hz, this.r.range(-1, 1), 1.2, this.r.range(-1, 1), 10, 0xffc860, { glow: true, speed: 4, size: 2.6, life: 0.55, grav: 9, cone: 0.9 });
        // the arc's white-hot core where the arm touches
        if (this.r.chance(0.4)) this.g.fx.burst(hx, hy, hz, 4, 0xfff4d8, { glow: true, speed: 0.6, up: 0.2, size: 4, life: 0.18, grav: 0 });
      }
      if (this.r.chance(dt * 0.8)) sfx('zap', 0.6, 0.5);
      if (op.t >= op.dur) {
        if (op.kind === 'install') {
          const spare = this.spares.findIndex((s) => s.id === op.part);
          const r = installOn(b, op.part);
          if (r.ok) {
            if (spare >= 0) { const s = this.spares.splice(spare, 1)[0]; const imp = b.implants.find((i) => i.id === op.part); if (imp) imp.wear = s.wear; }
            if (r.removed && !NEURAL[r.removed.id]) this.spares.push(r.removed);
            else if (r.removed && ITEMS[r.removed.id as ItemId]) this.f?.add(r.removed.id as ItemId, 1, t.x, t.z);
            toast(`<b>${b.name}</b>: ${partName(op.part)} installed. ${b.jobs[0] ? `Job: <b>${JOB[b.jobs[0]].name}</b>.` : ''} It rests ${Math.round(RECOVER_S * (1 + this.effect(room, 'recovery')))} s.`, 'good', 4000);
            this.emit('beast-installed', { id: b.id, part: op.part });
          } else toast(`<b>${b.name}</b>: ${r.reason ?? 'it does not fit'}`, 'warn', 3200);
        } else {
          const imp = uninstallOn(b, op.part);
          if (imp) {
            if (NEURAL[imp.id] && ITEMS[imp.id as ItemId]) this.f?.add(imp.id as ItemId, 1, t.x, t.z);
            else this.spares.push(imp);
            toast(`<b>${b.name}</b>: ${partName(op.part)} removed (${Math.round(imp.wear * 100)}% wear, on the spares shelf)`, 'info', 3600);
            this.emit('beast-uninstalled', { id: b.id, part: op.part, wear: imp.wear });
          }
        }
        this.g.fx.burst(t.x, t.y + 1.2, t.z, 18, 0xffd060, { glow: true, speed: 2, up: 1.6, size: 2, life: 0.6 });
        sfx('done', 1, 0.7);
        op.phase = 'rest'; op.t = 0; op.dur = RECOVER_S * (1 + this.effect(room, 'recovery'));
        t.status = 'idle'; t.work = 0;
        this.remesh(rt);
        const nrt = this.rtOf(b); if (nrt) { nrt.op = op; this.setAct(nrt, 'recover'); nrt.act = 'surgery'; }
      }
      return;
    }
    // rest beside the table (or in its bed)
    if (c.mind !== 'sleep') { const [x, z] = this.beside(t, c, 1); if (this.walk(c, x, z, 0.6)) c.mind = 'sleep'; }
    b.needs.rest = Math.min(100, b.needs.rest + dt * 0.5);
    if (op.t >= op.dur) { rt.op = null; this.setAct(rt, 'idle'); c.mind = 'idle'; this.emote(c, 11, 2); }
  }

  // ---------------------------------------------------------------------------------------------- save
  get saveKey() { return `oddworld.beasts.${this.g.world.seed}`; }
  snapshot() {
    const core = saveBeasts(this.beasts, this.book, this.nextId);
    const pos: Record<number, [number, number, number | null, string]> = {};
    for (const rt of this.rt.values()) if (rt.c && !rt.c.dead) pos[rt.b.id] = [Math.round(rt.c.x * 10) / 10, Math.round(rt.c.z * 10) / 10, rt.home, rt.act === 'caged' ? 'caged' : ''];
    return { core, pos, bank: this.bank, spares: this.spares, rig: this.rig, caught: [...this.caught], pity: this.pity };
  }
  save() { try { localStorage.setItem(this.saveKey, JSON.stringify(this.snapshot())); } catch { /* storage off */ } }
  load(): boolean {
    let raw: string | null = null; try { raw = localStorage.getItem(this.saveKey); } catch { return false; }
    if (!raw) return false;
    try {
      const s = JSON.parse(raw), L = loadBeasts(s.core); if (!L) return false;
      this.beasts = L.beasts; this.book = L.book; this.nextId = L.nextId;
      this.bank = s.bank ?? this.bank; this.spares = s.spares ?? []; this.rig = s.rig ?? null; this.caught = new Set(s.caught ?? []); this.pity = Number(s.pity) || 0;
      for (const b of this.beasts) {
        if (b.dead || b.stress.phase === 'escaped') continue;
        const p = s.pos?.[b.id]; const pod = this.g.colony?.pod;
        const rt = this.spawnFor(b, p?.[0] ?? (pod?.x ?? 0) + 4, p?.[1] ?? (pod?.z ?? 0) + 4, p?.[2] ?? null);
        if (rt && b.stress.phase === 'rogue') { b.stress.phase = 'breaking'; }
      }
      return true;
    } catch (e) { console.warn('beasts: save unreadable', e); return false; }
  }

  // ---------------------------------------------------------------------------------------------- tools (QA, story)
  /** a beast of a genome put straight into the world (QA scenes, story gifts): tame unless told */
  addBeast(genome: import('./genome').Genome, x: number, z: number, o: { tamed?: boolean; age?: number; stress?: number; home?: number | null; implants?: string[] } = {}): Rt | null {
    const b = makeBeast(this.nextId++, genome, { tamed: o.tamed ?? true, age: o.age ?? AGE.grow + 600, stress: o.stress ?? 0 });
    for (const p of o.implants ?? []) installOn(b, p);
    assignJobs(b);
    this.beasts.push(b); this.book.note(b.genome, this.now);
    return this.spawnFor(b, x, z, o.home ?? null);
  }
  /** a wild one of a species (QA) */
  wildGenome(sp: string, seed: number) { return wildGenome(sp, seed); }
}

const CYBER_IMPLANT = (id: string) => CYBER[id] ?? null;
export const fmt = (s: number) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function partName(id: string) { return NEURAL[id]?.name ?? CYBER_IMPLANT(id)?.name ?? id; }
/** where a creature's head is (the implant glow, the rogue mark) */
export function headOf(c: Creature): THREE.Vector3 { return new THREE.Vector3(c.x + Math.sin(c.yaw) * c.radius * 0.9, c.y + c.size * 0.55, c.z + Math.cos(c.yaw) * c.radius * 0.9); }
