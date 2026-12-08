// MERIDIAN's base simulation (V9 section 3, first playable): the crew of three picked on the pick screen live in tunnels
// they dig into a 64 x 64 asteroid. Pure state and rules (no three.js, deterministic for a seed), stepped in fixed
// 0.1 s ticks so a QA run can fast-forward ten minutes in one call (`run(600)`).
//
//   LIFE     O2 is air on the floor tiles (grid.o2), breathed by each crew member from their tile, made by electrolyzers
//            (water -> O2) and hydroponics, topped up from the lander's bottle; WATER (L) is melted from mined ice;
//            POWER (kJ) is stored in the lander cell and battery banks, charged by solar wings (sun cycle) and RTGs and
//            drawn by every running machine (brownout when the store is dry); FOOD (meals) comes from the lander's
//            rations, then hydroponic racks a crew member tends.
//   BUILD    dig marks (rock -> a heap of ore / ice / carbon on the floor), heaps hauled to storage (the lander, racks),
//            machines and furniture placed on dug floor (paid at placement, raised by crew work), rooms drawn round
//            furniture (deck plating; a room works with its furniture inside and its tunnels closed by bulkheads),
//            drones ordered at a drone bay (parts printed, then assembled by a crew member).
//   CREW     agents.ts: needs (air, hunger, rest, health, morale) and the job picker; drones too.
//   GOALS    data/goals.ts: one ordered list; each goal done unlocks build entries.
//   LOSE     every crew member dead, or the air gone (floor O2 plus the lander bottle under 1 m3).
// Events (this.events) tell the view what to animate (dust, sparks, placement bounce, deaths, toasts).
import { Grid, generate, N, K, HARD, YIELD, DIGGABLE, rng } from './grid';
import { BUILD, ROOMS, DRONES, PARTS, type BuildId, type RoomType, type DroneKind, type PartId } from '../data/build';
import { GOALS, START_UNLOCKS, FLEET_PROGRESS, type Goal } from '../data/goals';
import { CREW_SHEET, TRAIT, type TraitK } from '../data/crew';
import type { CrewId } from '../crew/roster';
import type { Mat, Cost } from '../data/res';
import { thinkCrew, stepCrew, thinkDrone, stepDrone, BREATH, HUNGER, MEAL, type Task } from './agents';

export const DT = 0.1;
export const DAY = 150;
export const SAVE_FMT = 1;

export interface Building {
  id: number; def: BuildId | 'pod'; x: number; y: number; rot: number; w: number; h: number;
  /** work done (s) toward def.work; done when >= */
  prog: number; done: boolean;
  /** last run fraction 0..1 (lamps, fans, overlays) */
  run: number;
  /** hydroponics: how well tended 0..1 */
  tend: number;
  /** drone bay: the drone in production */
  order: DroneOrder | null;
  /** hydroponics: the last tender's green-fingers multiplier */
  growK: number;
  /** base time when it was placed / finished (the view's bounce) */
  at: number;
}
export interface DroneOrder { kind: DroneKind; parts: { id: PartId; t: number }[]; stage: 'print' | 'assemble'; work: number }
export interface Room { id: number; type: RoomType; x: number; y: number; w: number; h: number; prog: number; done: boolean }
export interface Pile { mat: Mat; n: number }
export interface Crew {
  id: CrewId; x: number; y: number; path: number[]; task: Task | null; facing: number;
  hunger: number; energy: number; health: number; mood: number;
  alive: boolean; carry: Pile | null; act: string; died: number; cause: string; idleT: number;
  /** seconds since the last decision (rethink cadence) */
  think: number;
}
export interface Drone { id: number; kind: DroneKind; bay: number; x: number; y: number; path: number[]; task: Task | null; facing: number; battery: number; carry: Pile | null; act: string; think: number }
export type BaseEvent =
  | { k: 'dug'; i: number; mat: Mat } | { k: 'work'; i: number; what: 'dig' | 'build' | 'tend' | 'haul' }
  | { k: 'placed'; b: number } | { k: 'built'; b: number } | { k: 'room'; r: number } | { k: 'drone'; d: number }
  | { k: 'death'; crew: CrewId; cause: string } | { k: 'goal'; goal: string } | { k: 'alert'; text: string; level: 'info' | 'warn' | 'bad' }
  | { k: 'lose'; why: string } | { k: 'part'; b: number };
export type Stock = { water: number; power: number; food: number; ore: number; ice: number; carbon: number; o2tank: number; data: number };

const sheet = (id: CrewId) => CREW_SHEET[id];
export function traitK(id: CrewId, k: keyof TraitK): number { let v = 0; for (const t of sheet(id).traits) v += TRAIT[t].k[k] ?? 0; return v; }

export class Base {
  readonly grid: Grid;
  readonly seed: number;
  cx = 32; cy = 20;
  t = 0;
  res: Stock = { water: 30, power: 400, food: 10, ore: 40, ice: 0, carbon: 16, o2tank: 30, data: 0 };
  buildings: Building[] = [];
  rooms: Room[] = [];
  piles = new Map<number, Pile>();
  crew: Crew[] = [];
  drones: Drone[] = [];
  goal = 0;
  unlocked = new Set<string>(START_UNLOCKS);
  dugTotal = 0;
  events: BaseEvent[] = [];
  lost: string | null = null;
  /** who holds a job target ('d:<tile>', 'b:<id>', 'p:<tile>', ...) */
  claims = new Map<string, string>();
  /** history of totals every 2 s (trend arrows): [t, o2, water, power, food, ore, ice, carbon] */
  hist: number[][] = [];
  /** per-second flows of the last tick (HUD tooltips) */
  flow = { gen: 0, use: 0, eff: 1, o2make: 0, o2use: 0, waterMake: 0, waterUse: 0, foodMake: 0, foodUse: 0 };
  private nextId = 1;
  private acc = 0;
  private histT = 0;
  readonly R: () => number;

  constructor(seed: number, picked: CrewId[] | null) {
    this.seed = seed;
    const g = generate(seed);
    this.grid = g.grid; this.cx = g.cx; this.cy = g.cy;
    this.R = rng(seed ^ 0x5bd1e995);
    if (picked) {
      // the lander stands in the cave (2 x 2 tiles left of centre); the crew step out round it
      this.addBuilding('pod', this.cx - 1, this.cy - 1, 0, true);
      picked.forEach((id, k) => this.crew.push(this.newCrew(id, this.cx + 1.5 + (k % 2), this.cy - 0.5 + k)));
    }
  }
  private newCrew(id: CrewId, x: number, y: number): Crew {
    return { id, x, y, path: [], task: null, facing: 0, hunger: 20 + 10 * this.crew.length, energy: 92 - 8 * this.crew.length, health: 100, mood: 70, alive: true, carry: null, act: '', died: 0, cause: '', idleT: 0, think: 9 };
  }

  // ------------------------------------------------------------------ queries
  private byId = new Map<number, Building>();
  bld(id: number) { return this.byId.get(id); }
  podB() { return this.buildings.find((b) => b.def === 'pod')!; }
  def(b: Building) { return b.def === 'pod' ? null : BUILD[b.def]; }
  count(id: BuildId, done = true) { return this.buildings.filter((b) => b.def === id && (!done || b.done)).length; }
  living() { return this.crew.filter((c) => c.alive); }
  /** a tile agents can stand on and walk through */
  walkable(i: number): boolean {
    if (this.grid.kind[i] !== K.FLOOR) return false;
    const o = this.grid.occ[i];
    if (o < 0) return true;
    const b = this.bld(o);
    return !!b && b.def === 'door';
  }
  /** the footprint tiles of a building */
  tiles(b: { x: number; y: number; w: number; h: number }): number[] {
    const out: number[] = [];
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) out.push(y * N + x);
    return out;
  }
  /** walkable tiles next to a footprint (where a worker stands) */
  access(b: { x: number; y: number; w: number; h: number }): number[] {
    const out: number[] = [], g = this.grid, nb: number[] = [];
    const set = new Set(this.tiles(b));
    for (const i of set) for (const j of g.nb4(i, nb)) if (!set.has(j) && this.walkable(j) && !out.includes(j)) out.push(j);
    return out;
  }
  sun() { return Math.max(0, Math.min(1, Math.sin((this.t / DAY) * Math.PI * 2 + 0.6) * 1.5 + 0.15)); }
  caps() {
    const racks = this.count('storage_rack'), cargo = this.roomWorking('cargo') ? 1.5 : 1;
    const mat = 160 + racks * 120 * cargo;
    return { water: 60 + this.count('water_tank') * 240, power: 600 + this.count('battery') * 900, food: 60, ore: mat, ice: mat, carbon: mat, o2tank: 30 };
  }
  airTotal() { let s = 0; const g = this.grid; for (let i = 0; i < N * N; i++) if (g.kind[i] === K.FLOOR) s += g.o2[i]; return s; }
  /** O2 for the HUD: the air in the tunnels plus the lander's bottle (m3) */
  o2Total() { return this.airTotal() + this.res.o2tank; }
  floorCount() { let n = 0; const g = this.grid; for (let i = 0; i < N * N; i++) if (g.kind[i] === K.FLOOR) n++; return n; }
  /** average air on the floor the crew live on (the gauge) */
  airAvg() { const n = this.floorCount(); return n ? this.airTotal() / n : 0; }
  roomOf(i: number) { const r = this.grid.room[i]; return r >= 0 ? this.rooms.find((q) => q.id === r) ?? null : null; }
  roomFurniture(r: Room): Building[] { return this.buildings.filter((b) => b.done && b.def !== 'pod' && b.def !== 'door' && b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h); }
  /** the room's checklist: [label, ok][] */
  roomCheck(r: Room): [string, boolean][] {
    const d = ROOMS[r.type], f = this.roomFurniture(r);
    const out: [string, boolean][] = [[`DECK LAID`, r.done], [`${r.w * r.h} TILES (MIN ${d.min})`, r.w * r.h >= d.min]];
    for (const n of d.needs) out.push([`${n.n} x ${BUILD[n.id].name}`, f.filter((b) => b.def === n.id).length >= n.n]);
    out.push(['CLOSED OFF (ROCK OR BULKHEADS)', this.enclosed(r)]);
    return out;
  }
  roomWorks(r: Room) { return this.roomCheck(r).every(([, ok]) => ok); }
  roomWorking(t: RoomType) { return this.rooms.some((r) => r.type === t && this.roomWorks(r)); }
  /** every open tile round the room's edge is a bulkhead */
  enclosed(r: Room) {
    const g = this.grid;
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
      const inside = x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h, corner = (x === r.x - 1 || x === r.x + r.w) && (y === r.y - 1 || y === r.y + r.h);
      if (inside || corner || !g.inb(x, y)) continue;
      const i = g.idx(x, y);
      if (g.kind[i] !== K.FLOOR) continue;
      const o = g.occ[i], b = o >= 0 ? this.bld(o) : null;
      if (b && b.def === 'door' && b.done) continue;
      if (b && b.def !== 'door') continue;
      if (g.room[i] === r.id) continue;
      return false;
    }
    return true;
  }
  goalNow(): Goal | null { return GOALS[this.goal] ?? null; }
  goalProgress(gl: Goal): [number, number] {
    const c = gl.check;
    if (c.k === 'dug') return [Math.min(c.n, this.dugTotal), c.n];
    if (c.k === 'built') return [Math.min(c.n ?? 1, this.count(c.id)), c.n ?? 1];
    if (c.k === 'room') return [this.rooms.some((r) => r.type === c.id && this.roomWorks(r)) ? 1 : 0, 1];
    if (c.k === 'drone') return [this.drones.some((d) => d.kind === c.kind) ? 1 : 0, 1];
    if (c.k === 'research') return [Math.min(c.n, Math.floor(this.res.data)), c.n];
    if (c.k === 'fleet') return [Math.min(c.n, FLEET_PROGRESS.get(c.what)), c.n];
    return [Math.min(c.n, Math.floor(this.res[c.res])), c.n];
  }

  // ------------------------------------------------------------------ commands (the player, the bot)
  canAfford(c: Cost) { return (c.ore ?? 0) <= this.res.ore && (c.ice ?? 0) <= this.res.ice && (c.carbon ?? 0) <= this.res.carbon; }
  pay(c: Cost) { if (!this.canAfford(c)) return false; this.res.ore -= c.ore ?? 0; this.res.ice -= c.ice ?? 0; this.res.carbon -= c.carbon ?? 0; return true; }
  refund(c: Cost) { this.res.ore += c.ore ?? 0; this.res.ice += c.ice ?? 0; this.res.carbon += c.carbon ?? 0; }
  markDig(i: number, on: boolean) {
    const g = this.grid;
    if (!DIGGABLE(g.kind[i])) return false;
    if (g.mark[i] === (on ? 1 : 0)) return false;
    g.mark[i] = on ? 1 : 0; g.version++;
    return true;
  }
  markRect(x0: number, y0: number, x1: number, y1: number, on = true) {
    let n = 0;
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (this.grid.inb(x, y) && this.markDig(this.grid.idx(x, y), on)) n++;
    return n;
  }
  size(id: BuildId, rot: number) { const d = BUILD[id]; return rot % 2 ? { w: d.h, h: d.w } : { w: d.w, h: d.h }; }
  /** why a building cannot go here ('' = it can) */
  canPlace(id: BuildId, x: number, y: number, rot: number): string {
    const d = BUILD[id], { w, h } = this.size(id, rot), g = this.grid;
    if (!this.unlocked.has(id)) return 'NOT YET UNLOCKED';
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (!g.inb(xx, yy)) return 'OUTSIDE THE ROCK';
      const i = g.idx(xx, yy);
      if (d.onCrust) { if (g.kind[i] !== K.CRUST) return 'MOUNTS ON THE CRUST'; }
      else if (g.kind[i] !== K.FLOOR) return 'NEEDS DUG FLOOR';
      if (g.occ[i] >= 0) return 'SOMETHING IS THERE';
      if (this.piles.has(i)) return 'CLEAR THE HEAP FIRST';
      if (id === 'door' && g.room[i] >= 0) return 'BULKHEADS GO IN THE TUNNEL MOUTH';
    }
    if (!this.access({ x, y, w, h }).length && id !== 'door') return 'NO WAY TO REACH IT';
    if (!this.canAfford(d.cost)) return 'NOT ENOUGH MATERIAL';
    return '';
  }
  place(id: BuildId, x: number, y: number, rot = 0): number {
    if (this.canPlace(id, x, y, rot)) return -1;
    this.pay(BUILD[id].cost);
    const b = this.addBuilding(id, x, y, rot, false);
    this.events.push({ k: 'placed', b: b.id });
    return b.id;
  }
  private addBuilding(def: BuildId | 'pod', x: number, y: number, rot: number, done: boolean): Building {
    const sz = def === 'pod' ? { w: 2, h: 2 } : this.size(def, rot);
    const b: Building = { id: this.nextId++, def, x, y, rot, w: sz.w, h: sz.h, prog: 0, done, run: 0, tend: 0.6, order: null, growK: 1, at: this.t };
    this.buildings.push(b); this.byId.set(b.id, b);
    for (const i of this.tiles(b)) this.grid.occ[i] = b.id;
    this.grid.version++;
    return b;
  }
  /** take a building back: an unfinished site refunds in full, a finished one half */
  deconstruct(id: number) {
    const b = this.bld(id); if (!b || b.def === 'pod') return false;
    const c = BUILD[b.def].cost, k = b.done ? 0.5 : 1;
    this.refund({ ore: Math.floor((c.ore ?? 0) * k), ice: Math.floor((c.ice ?? 0) * k), carbon: Math.floor((c.carbon ?? 0) * k) });
    for (const i of this.tiles(b)) this.grid.occ[i] = -1;
    this.buildings = this.buildings.filter((q) => q !== b); this.byId.delete(id);
    for (const k2 of [...this.claims.keys()]) if (k2.endsWith(':' + id) && !k2.startsWith('d:') && !k2.startsWith('p:')) this.claims.delete(k2);
    this.grid.version++;
    return true;
  }
  canRoom(type: RoomType, x0: number, y0: number, x1: number, y1: number): string {
    if (!this.unlocked.has('room:' + type)) return 'NOT YET UNLOCKED';
    const x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0) + 1, h = Math.abs(y1 - y0) + 1;
    if (w < 2 || h < 2) return 'AT LEAST 2 x 2 TILES';
    if (w > 6 || h > 6) return 'AT MOST 6 x 6 TILES';
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = this.grid.idx(xx, yy);
      if (this.grid.kind[i] !== K.FLOOR) return 'ONLY ON DUG FLOOR';
      if (this.grid.room[i] >= 0) return 'OVERLAPS A ROOM';
      const o = this.grid.occ[i]; if (o >= 0 && this.bld(o)?.def === 'door') return 'A BULKHEAD IS IN THE WAY';
    }
    if (!this.canAfford({ ore: w * h })) return 'NOT ENOUGH ORE (1 PER TILE)';
    return '';
  }
  drawRoom(type: RoomType, x0: number, y0: number, x1: number, y1: number): number {
    if (this.canRoom(type, x0, y0, x1, y1)) return -1;
    const x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0) + 1, h = Math.abs(y1 - y0) + 1;
    this.pay({ ore: w * h });
    const r: Room = { id: this.nextId++, type, x, y, w, h, prog: 0, done: false };
    this.rooms.push(r);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.grid.room[this.grid.idx(xx, yy)] = r.id;
    this.grid.version++;
    return r.id;
  }
  removeRoom(id: number) {
    const r = this.rooms.find((q) => q.id === id); if (!r) return;
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) this.grid.room[this.grid.idx(xx, yy)] = -1;
    this.rooms = this.rooms.filter((q) => q !== r);
    this.grid.version++;
  }
  /** order a drone at a finished bay (pays for every part now) */
  orderDrone(bay: number, kind: DroneKind): string {
    const b = this.bld(bay);
    if (!b || b.def !== 'drone_bay' || !b.done) return 'NEEDS A FINISHED DRONE BAY';
    if (!this.unlocked.has('drone:' + kind)) return 'NOT YET UNLOCKED';
    if (b.order) return 'THE BAY IS BUSY';
    const cost = this.droneCost(kind);
    if (!this.pay(cost)) return 'NOT ENOUGH MATERIAL';
    b.order = { kind, parts: DRONES[kind].parts.map((id) => ({ id, t: 0 })), stage: 'print', work: 0 };
    return '';
  }
  droneCost(kind: DroneKind): Cost { const c: Cost = {}; for (const p of DRONES[kind].parts) for (const [k, v] of Object.entries(PARTS[p].cost)) c[k as Mat] = (c[k as Mat] ?? 0) + (v ?? 0); return c; }

  // ------------------------------------------------------------------ the clock
  /** advance by real dt (seconds of base time), in fixed ticks */
  update(dt: number) {
    if (this.lost) return;
    this.acc += Math.min(dt, 30);
    let n = 0;
    while (this.acc >= DT && n < 4000) { this.acc -= DT; this.tick(DT); n++; if (this.lost) break; }
  }
  /** fast-forward (QA, evals): seconds of base time */
  run(sec: number, each?: (b: Base) => void) { const n = Math.round(sec / DT); for (let k = 0; k < n && !this.lost; k++) { this.tick(DT); if (each && k % 10 === 0) each(this); } }

  tick(dt: number) {
    this.t += dt;
    const g = this.grid;
    this.power(dt);
    this.machines(dt);
    // the lander's regulator bleeds its bottle into the cave when the air thins
    const pod = this.podB();
    if (pod && this.res.o2tank > 0) for (const i of this.access(pod)) if (g.o2[i] < 0.85) { const f = Math.min(this.res.o2tank, 0.05 * dt); g.o2[i] += f; this.res.o2tank -= f; }
    g.diffuse(dt, () => true); g.diffuse(dt, () => true);
    for (const c of this.crew) if (c.alive) { c.think += dt; if (!c.task || c.think > 6) thinkCrew(this, c); stepCrew(this, c, dt); }
    for (const d of this.drones) { d.think += dt; if (!d.task || d.think > 8) thinkDrone(this, d); stepDrone(this, d, dt); }
    const alive = this.living().length;
    this.flow.o2use = alive * BREATH; this.flow.foodUse = (alive * HUNGER) / MEAL;
    if (this.events.length > 400) this.events.splice(0, this.events.length - 400);
    this.goals();
    this.histT += dt;
    if (this.histT >= 2) { this.histT = 0; this.hist.push(this.snapshot()); if (this.hist.length > 90) this.hist.shift(); }
    if (!this.living().length) this.lose('THE WHOLE CREW IS DEAD');
    else if (this.o2Total() < 1) this.lose('THE AIR RAN OUT');
  }
  snapshot() { return [this.t, this.o2Total(), this.res.water, this.res.power, this.res.food, this.res.ore, this.res.ice, this.res.carbon]; }
  /** change per minute over the last ~20 s for a resource column of the history (1 o2 .. 7 carbon) */
  trend(col: number) {
    const h = this.hist; if (h.length < 3) return 0;
    const a = h[Math.max(0, h.length - 11)], b = h[h.length - 1], dt = b[0] - a[0];
    return dt > 0 ? ((b[col] - a[col]) / dt) * 60 : 0;
  }
  private lose(why: string) { if (this.lost) return; this.lost = why; this.events.push({ k: 'lose', why }); }

  private power(dt: number) {
    const sun = this.sun();
    let gen = 0.6, use = 0;
    for (const b of this.buildings) {
      if (!b.done || b.def === 'pod') continue;
      const d = BUILD[b.def];
      if (b.def === 'solar') { gen += d.kw * sun; b.run = sun; }
      else if (b.def === 'rtg') { gen += d.kw; b.run = 1; }
      else if (d.kw < 0 && this.wants(b)) use += -d.kw;
      if (b.def === 'drone_bay' && b.order?.stage === 'print') use += 1.0;
    }
    for (const dr of this.drones) if (dr.task?.k === 'charge' && dr.task.phase === 'work') use += 0.5;
    const cap = this.caps().power;
    let eff = 1;
    const net = gen - use;
    if (net >= 0) this.res.power = Math.min(cap, this.res.power + net * dt);
    else if (this.res.power > 0) this.res.power = Math.max(0, this.res.power + net * dt);
    else eff = use > 0 ? Math.max(0, gen / use) : 1;
    this.flow.gen = gen; this.flow.use = use; this.flow.eff = eff;
  }
  /** a machine has something to do (inputs present, outputs wanted) */
  private wants(b: Building): boolean {
    const g = this.grid, cap = this.caps();
    switch (b.def) {
      case 'ice_melter': return this.res.ice >= 0.05 && this.res.water < cap.water - 1;
      case 'electrolyzer': { if (this.res.water < 0.2) return false; const a = this.access(b); return a.some((i) => g.o2[i] < 1.1); }
      case 'hydroponics': return this.res.water >= 0.1;
      case 'lab_bench': return this.crew.some((c) => c.alive && c.task?.k === 'research' && c.task.b === b.id && c.task.phase === 'work');
      case 'drone_bay': case 'med_bed': case 'fabricator': return true;
      default: return false;
    }
  }
  private machines(dt: number) {
    const g = this.grid, cap = this.caps(), eff = this.flow.eff;
    const fl = this.flow; fl.o2make = 0; fl.waterMake = 0; fl.waterUse = 0; fl.foodMake = 0;
    const fab = this.count('fabricator') > 0 ? 1 / 0.6 : 1;
    for (const b of this.buildings) {
      if (b.def === 'pod' || !b.done) continue;
      const d = BUILD[b.def];
      if (d.kw >= 0 && b.def !== 'solar' && b.def !== 'rtg') b.run = 0;
      if (!(d.kw < 0)) continue;
      const on = this.wants(b);
      b.run = on ? eff : 0;
      if (!on || eff <= 0) continue;
      const k = eff * dt;
      if (b.def === 'ice_melter') {
        const ice = Math.min(this.res.ice, (d.use!.ice ?? 0) * k);
        this.res.ice -= ice; const w = Math.min(cap.water - this.res.water, ice * 10); this.res.water += w; fl.waterMake += w / dt;
      } else if (b.def === 'electrolyzer') {
        const w = Math.min(this.res.water, (d.use!.water ?? 0) * k);
        this.res.water -= w; fl.waterUse += w / dt;
        const o = (w / (d.use!.water ?? 1)) * (d.make!.o2 ?? 0);
        const a = this.access(b).filter((i) => g.o2[i] < 1.1);
        for (const i of a) g.o2[i] += o / a.length;
        fl.o2make += o / dt;
      } else if (b.def === 'hydroponics') {
        b.tend = Math.max(0, b.tend - dt / 150);
        const w = Math.min(this.res.water, (d.use!.water ?? 0) * k);
        this.res.water -= w; fl.waterUse += w / dt;
        const f = (d.make!.food ?? 0) * k * (b.tend > 0.05 ? b.growK : 0.25);
        this.res.food = Math.min(cap.food, this.res.food + f); fl.foodMake += f / dt;
        const a = this.access(b); const o = (d.make!.o2 ?? 0) * k;
        for (const i of a) g.o2[i] += o / Math.max(1, a.length);
        fl.o2make += o / dt;
      } else if (b.def === 'drone_bay' && b.order?.stage === 'print') {
        const p = b.order.parts.find((q) => q.t < PARTS[q.id].print);
        if (p) { p.t += k * fab; if (p.t >= PARTS[p.id].print) this.events.push({ k: 'part', b: b.id }); }
        else b.order.stage = 'assemble';
      }
    }
  }
  /** a crew member or drone finished digging tile i */
  finishDig(i: number) {
    const g = this.grid, y = YIELD[g.kind[i]];
    if (!y) return;
    g.dig(i);
    this.dugTotal++;
    const p = this.piles.get(i);
    if (p && p.mat === y.mat) p.n += y.n; else this.piles.set(i, { mat: y.mat, n: y.n });
    this.events.push({ k: 'dug', i, mat: y.mat });
  }
  /** work on a building site; returns true when finished */
  workBuild(b: Building, amt: number) {
    if (b.done || b.def === 'pod') return true;
    b.prog += amt;
    if (b.prog >= BUILD[b.def].work) {
      b.done = true; b.at = this.t;
      this.events.push({ k: 'built', b: b.id });
      return true;
    }
    return false;
  }
  workRoom(r: Room, amt: number) {
    if (r.done) return true;
    r.prog += amt;
    if (r.prog >= r.w * r.h * 1.2) { r.done = true; this.grid.version++; this.events.push({ k: 'room', r: r.id }); return true; }
    return false;
  }
  /** store a carried heap (returns what did not fit) */
  store(p: Pile): number {
    const cap = this.caps()[p.mat], room = Math.max(0, cap - this.res[p.mat]), n = Math.min(room, p.n);
    this.res[p.mat] += n;
    return p.n - n;
  }
  /** a drone came off the bay */
  finishDrone(b: Building) {
    const o = b.order; if (!o) return;
    const a = this.access(b)[0] ?? b.y * N + b.x;
    const d: Drone = { id: this.nextId++, kind: o.kind, bay: b.id, x: (a % N) + 0.5, y: Math.floor(a / N) + 0.5, path: [], task: null, facing: 0, battery: 1, carry: null, act: '', think: 9 };
    this.drones.push(d);
    b.order = null;
    this.events.push({ k: 'drone', d: d.id });
  }
  private goals() {
    const gl = GOALS[this.goal]; if (!gl) return;
    const [a, b] = this.goalProgress(gl);
    if (a >= b) {
      for (const u of gl.unlock) this.unlocked.add(u);
      this.goal++;
      this.events.push({ k: 'goal', goal: gl.id });
    }
  }
  kill(c: Crew, cause: string) {
    if (!c.alive) return;
    c.alive = false; c.died = this.t; c.cause = cause; c.task = null; c.path = [];
    for (const [k, v] of [...this.claims]) if (v === 'c:' + c.id) this.claims.delete(k);
    this.events.push({ k: 'death', crew: c.id, cause });
  }

  // ------------------------------------------------------------------ save
  save(): BaseSave {
    const g = this.grid;
    return {
      fmt: SAVE_FMT, seed: this.seed, t: this.t, cx: this.cx, cy: this.cy,
      kind: b64(g.kind), mark: b64(g.mark), o2: b64(Uint8Array.from(g.o2, (v) => Math.max(0, Math.min(255, Math.round(v * 100))))),
      res: { ...this.res }, buildings: this.buildings.map((b) => ({ ...b, order: b.order ? { ...b.order, parts: b.order.parts.map((p) => ({ ...p })) } : null })),
      rooms: this.rooms.map((r) => ({ ...r })), piles: [...this.piles].map(([i, p]) => [i, p.mat, p.n] as [number, Mat, number]),
      crew: this.crew.map((c) => ({ id: c.id, x: c.x, y: c.y, hunger: c.hunger, energy: c.energy, health: c.health, mood: c.mood, alive: c.alive, died: c.died, cause: c.cause })),
      drones: this.drones.map((d) => ({ id: d.id, kind: d.kind, bay: d.bay, x: d.x, y: d.y, battery: d.battery })),
      goal: this.goal, unlocked: [...this.unlocked], dug: this.dugTotal, nextId: this.nextId, lost: this.lost,
    };
  }
  static load(s: BaseSave): Base | null {
    if (!s || s.fmt !== SAVE_FMT) return null;
    const b = new Base(s.seed, null), g = b.grid;
    g.kind.set(unb64(s.kind)); g.mark.set(unb64(s.mark));
    const o = unb64(s.o2); for (let i = 0; i < N * N; i++) g.o2[i] = o[i] / 100;
    b.t = s.t; b.cx = s.cx; b.cy = s.cy; b.res = { ...b.res, ...s.res };
    b.buildings = s.buildings.map((q) => ({ ...q, growK: q.growK ?? 1 }));
    for (const q of b.buildings) { b.byId.set(q.id, q); for (const i of b.tiles(q)) g.occ[i] = q.id; }
    b.rooms = s.rooms.map((r) => ({ ...r }));
    for (const r of b.rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g.room[g.idx(x, y)] = r.id;
    for (const [i, mat, n] of s.piles) b.piles.set(i, { mat, n });
    b.crew = s.crew.map((c) => ({ ...b.newCrewPublic(c.id, c.x, c.y), hunger: c.hunger, energy: c.energy, health: c.health, mood: c.mood, alive: c.alive, died: c.died, cause: c.cause }));
    b.drones = s.drones.map((d) => ({ id: d.id, kind: d.kind, bay: d.bay, x: d.x, y: d.y, path: [], task: null, facing: 0, battery: d.battery, carry: null, act: '', think: 9 }));
    b.goal = s.goal; b.unlocked = new Set(s.unlocked); b.dugTotal = s.dug; b.nextId = s.nextId; b.lost = s.lost;
    g.version++;
    return b;
  }
  newCrewPublic(id: CrewId, x: number, y: number) { return this.newCrew(id, x, y); }
}

export interface BaseSave {
  fmt: number; seed: number; t: number; cx: number; cy: number; kind: string; mark: string; o2: string;
  res: Stock; buildings: Building[]; rooms: Room[]; piles: [number, Mat, number][];
  crew: { id: CrewId; x: number; y: number; hunger: number; energy: number; health: number; mood: number; alive: boolean; died: number; cause: string }[];
  drones: { id: number; kind: DroneKind; bay: number; x: number; y: number; battery: number }[];
  goal: number; unlocked: string[]; dug: number; nextId: number; lost: string | null;
}
function b64(a: Uint8Array) { let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s: string) { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
export { HARD };
