// The shell: what a room costs, the order it goes up in, and how far it has got (V9.md 2.7).
//
// COST: walls are 3 m high at 1 unit per metre of perimeter, the roof 0.5 unit/m², an optional floor 0.5 unit/m² of
// its own item (dirt is free). Openings come on top: a door is 2 units + 1 iron rod, a window 1 unit + 1 glass, a wall
// port (belts pass through) 1 unit. A 3 x 4 plank shed is 14 + 6 = 20 planks: 20 s for a builder beast (1 unit/s),
// 30 s for the pod's drones and arms (1.5 s per unit; V9: Unit 07 is the pod and works through them).
//
// STAGES, in order, each made of PIECES that need their share of the delivered units:
//   1 footings   one per wall segment (0.15 unit each)
//   2 frame      one per segment (0.35): studs, plates, braces; door / window / port framing
//   3 cladding   one per segment (0.5): the boards, courses or sheets
//   4 roof       one strip per metre along each ridge (the gable ends with the end strips)
//   5 finish     the floor strips, then the openings (door leaf, glazing, port collar) in the order they were added
// A piece is laid only as far as the units delivered to the site allow (Shell.cap), at the builder's rate.
import { segments, areaOf, perimeterOf, cellsOf, boundsOf, segByKey, type Outline, type Rect, type Seg } from './grid';
import { SHELL_MATS, FLOORS, BUILDERS, type ShellMatId, type FloorId, type BuilderKind } from './materials';

export type Cost = Record<string, number>;
export type OpeningKind = 'door' | 'window' | 'port';
export interface Opening { kind: OpeningKind; /** the wall segment's key (grid.Seg.key) */ seg: string }
export const OPENINGS: Record<OpeningKind, { name: string; units: number; extra: Cost; /** clear height of the hole (m) */ h: number; /** sill height (m) */ y: number }> = {
  door: { name: 'Door', units: 2, extra: { iron_rod: 1 }, h: 2.1, y: 0 },
  window: { name: 'Window', units: 1, extra: { glass: 1 }, h: 1.0, y: 1.0 },
  port: { name: 'Wall port', units: 1, extra: {}, h: 0.9, y: 0 },
};

export type StageName = 'footings' | 'frame' | 'cladding' | 'roof' | 'finish';
export const STAGES: readonly StageName[] = ['footings', 'frame', 'cladding', 'roof', 'finish'];
export const STAGE_LABEL: Record<StageName | 'site' | 'done', string> = { site: 'Staked out', footings: 'Footings', frame: 'Frame', cladding: 'Cladding', roof: 'Roof', finish: 'Door and floor', done: 'Finished' };
/** share of each wall metre's unit spent per stage */
export const WALL_SPLIT = { footing: 0.15, frame: 0.35, clad: 0.5 } as const;

export type PieceKind = 'footing' | 'frame' | 'clad' | 'roof' | 'door' | 'window' | 'port' | 'floor';
export interface Piece {
  i: number; stage: StageName; kind: PieceKind;
  /** wall pieces and openings: the segment index (grid.segments order) */
  seg?: number;
  /** roof and floor strips: which rect of the outline, and which strip along it */
  rect?: number; strip?: number;
  /** roof strips: this strip closes a gable end (0 = the start end, 1 = the far end) */
  gable?: (0 | 1)[];
  /** items this piece consumes (fractions of a unit for wall pieces) */
  items: Cost;
  /** work-seconds for a builder beast */
  work: number;
  /** where it starts and ends on the plan's work line (work-seconds) */
  w0: number; w1: number;
}
/** each rect's roof: a gable along `axis` ('x': the ridge runs east-west) */
export interface RoofSpec { rect: number; axis: 'x' | 'z'; span: number; len: number; /** the ends that are open (no gable: they run into the other wing) */ open: [boolean, boolean] }
export interface Plan {
  outline: Outline; mat: ShellMatId; floor: FloorId | null; openings: Opening[];
  segs: Seg[]; roofs: RoofSpec[]; pieces: Piece[];
  /** total items */
  cost: Cost;
  /** units of the shell material: walls + roof (the readout's headline), and openings on top */
  walls: number; roof: number; floorUnits: number; openingUnits: number;
  /** work-seconds at a builder beast's rate */
  work: number;
}

const addCost = (c: Cost, id: string, n: number) => { if (n) c[id] = (c[id] ?? 0) + n; };

/** each rect's roof: the first along its long side, a wing's ridge runs out from the main room (a cross gable) */
export function roofSpecs(o: Outline): RoofSpec[] {
  const out: RoofSpec[] = [];
  const main = o.rects[0];
  o.rects.forEach((r, k) => {
    let axis: 'x' | 'z' = r.w >= r.d ? 'x' : 'z';
    const open: [boolean, boolean] = [false, false];
    if (k > 0) {
      // the wing touches main on its west/east (ridge along x) or north/south (along z) side
      if (r.x === main.x + main.w) { axis = 'x'; open[0] = true; }
      else if (r.x + r.w === main.x) { axis = 'x'; open[1] = true; }
      else if (r.z === main.z + main.d) { axis = 'z'; open[0] = true; }
      else { axis = 'z'; open[1] = true; }
    }
    out.push({ rect: k, axis, span: axis === 'x' ? r.d : r.w, len: axis === 'x' ? r.w : r.d, open });
  });
  return out;
}

/** why an opening cannot go on a segment (null: it can) */
export function openingWhy(o: Outline, openings: Opening[], kind: OpeningKind, segKey: string): string | null {
  const s = segByKey(o, segKey);
  if (!s) return 'Not on this wall';
  if (s.corner0 || s.corner1) return 'Too close to a corner';
  if (openings.some((p) => p.seg === segKey)) return 'One opening per metre of wall';
  if (kind === 'door' && openings.filter((p) => p.kind === 'door').length >= 4) return 'Four doors at most';
  void OPENINGS[kind];
  return null;
}

/** the build plan of a room shell */
export function shellPlan(o: Outline, mat: ShellMatId, opts: { floor?: FloorId | null; openings?: Opening[] } = {}): Plan {
  const M = SHELL_MATS[mat], segs = segments(o), floor = opts.floor ?? null;
  const openings = (opts.openings ?? []).filter((p) => segs.some((s) => s.key === p.seg));
  const pieces: Piece[] = [];
  const push = (p: Omit<Piece, 'i' | 'w0' | 'w1'>) => { pieces.push({ ...p, i: pieces.length, w0: 0, w1: 0 }); };
  const unitWork = (items: Cost, sPer: number) => Object.values(items).reduce((a, b) => a + b, 0) * sPer;
  // walls
  for (const [stage, kind, share] of [['footings', 'footing', WALL_SPLIT.footing], ['frame', 'frame', WALL_SPLIT.frame], ['cladding', 'clad', WALL_SPLIT.clad]] as const) {
    for (const s of segs) { const items = { [M.item]: share }; push({ stage, kind, seg: s.i, items, work: unitWork(items, M.sPerUnit) }); }
  }
  // roof: strips of 1 m along each ridge, sharing ceil(0.5 / m²) units by their area
  const roofs = roofSpecs(o), area = areaOf(o);
  const roofUnits = Math.ceil(area * 0.5);
  const strips: { rect: number; strip: number; a: number; gable: (0 | 1)[] }[] = [];
  for (const rf of roofs) for (let k = 0; k < rf.len; k++) {
    const gable: (0 | 1)[] = [];
    if (k === 0 && !rf.open[0]) gable.push(0);
    if (k === rf.len - 1 && !rf.open[1]) gable.push(1);
    strips.push({ rect: rf.rect, strip: k, a: rf.span, gable });
  }
  const aSum = strips.reduce((a, s) => a + s.a, 0);
  for (const s of strips) { const items = { [M.item]: (s.a / aSum) * roofUnits }; push({ stage: 'roof', kind: 'roof', rect: s.rect, strip: s.strip, gable: s.gable, items, work: unitWork(items, M.sPerUnit) }); }
  // finish: the floor, then the openings in the order they were added (adding one later only appends to the plan)
  let floorUnits = 0;
  if (floor) {
    const F = FLOORS[floor];
    floorUnits = Math.ceil(area * 0.5);
    // rows of 1 m across each rect (z rows), sharing the units by area
    const rows: { rect: number; strip: number; a: number }[] = [];
    o.rects.forEach((r, k) => { for (let z = 0; z < r.d; z++) rows.push({ rect: k, strip: z, a: r.w }); });
    const fa = rows.reduce((a, r) => a + r.a, 0);
    for (const r of rows) { const items = { [F.item]: (r.a / fa) * floorUnits }; push({ stage: 'finish', kind: 'floor', rect: r.rect, strip: r.strip, items, work: unitWork(items, F.sPerUnit) }); }
  }
  let openingUnits = 0;
  for (const op of openings) {
    const s = segs.find((q) => q.key === op.seg)!;
    const O = OPENINGS[op.kind], items: Cost = { [M.item]: O.units, ...O.extra };
    openingUnits += O.units;
    push({ stage: 'finish', kind: op.kind, seg: s.i, items, work: unitWork(items, M.sPerUnit) });
  }
  // the work line
  let w = 0;
  for (const p of pieces) { p.w0 = w; w += p.work; p.w1 = w; }
  const cost: Cost = {};
  for (const p of pieces) for (const [id, n] of Object.entries(p.items)) addCost(cost, id, n);
  for (const id of Object.keys(cost)) cost[id] = Math.round(cost[id] * 1000) / 1000;
  return { outline: o, mat, floor, openings, segs, roofs, pieces, cost, walls: perimeterOf(o), roof: roofUnits, floorUnits, openingUnits, work: w };
}

/** the readout: units, items and build time of a room before it is placed */
export interface Quote {
  size: string; area: number; perimeter: number;
  /** shell units (walls + roof) in the material's item, then the full bill */
  shellUnits: number; cost: Cost;
  /** build time after delivery: a builder beast, the pod's drones and arms (robot) */
  seconds: Record<BuilderKind, number>;
  /** wall HP when finished */
  hp: number;
}
export function quote(o: Outline, mat: ShellMatId, opts: { floor?: FloorId | null; openings?: Opening[] } = {}): Quote {
  const p = shellPlan(o, mat, opts), b = boundsOf(o);
  const seconds = {} as Record<BuilderKind, number>;
  for (const k of Object.keys(BUILDERS) as BuilderKind[]) seconds[k] = Math.round(p.work * BUILDERS[k] * 10) / 10;
  return { size: o.shape === 'rect' ? `${b.w} x ${b.d}` : `${o.shape} ${b.w} x ${b.d}`, area: cellsOf(o).size, perimeter: p.walls, shellUnits: p.walls + p.roof, cost: p.cost, seconds, hp: p.walls * SHELL_MATS[mat].hpPerM };
}
export const costText = (c: Cost) => Object.entries(c).filter(([, n]) => n > 0).map(([id, n]) => `${Math.round(n * 100) / 100} ${id}`).join(' + ');

const EPS = 1e-6;
/**
 * A room shell under construction. Items are DELIVERED to the site stockpile (deliver); a builder LAYS them along the
 * plan (work), never further than the deliveries allow (cap). Everything the renderer and the classifier need is read
 * from here: piece progress, the stage, what is still missing, the enclosure.
 */
export class Shell {
  /** items on site (delivered, laid or not) */
  got: Cost = {};
  /** how far along the plan's work line the builders have got (work-seconds) */
  laid = 0;
  /** wall segments knocked out (physics: src/physics/shells.ts): their frame, cladding and fittings read as not laid */
  broken = new Set<number>();
  constructor(public plan: Plan) {}
  /** the full bill */
  get need(): Cost { return this.plan.cost; }
  /** still to deliver */
  missing(): Cost { const o: Cost = {}; for (const [id, n] of Object.entries(this.need)) { const m = Math.ceil(n - (this.got[id] ?? 0) - EPS); if (m > 0) o[id] = m; } return o; }
  /** hand items to the site; returns how many it took (never more than the bill) */
  deliver(id: string, n: number): number {
    const want = Math.ceil((this.need[id] ?? 0) - (this.got[id] ?? 0) - EPS);
    const k = Math.max(0, Math.min(Math.floor(n), want));
    if (k > 0) this.got[id] = (this.got[id] ?? 0) + k;
    return k;
  }
  /** the furthest point on the work line the deliveries allow */
  cap(): number {
    const used: Cost = {};
    for (const p of this.plan.pieces) {
      let f = 1;
      for (const [id, n] of Object.entries(p.items)) if (n > 0) f = Math.min(f, ((this.got[id] ?? 0) - (used[id] ?? 0)) / n);
      if (f < 1 - EPS) return p.w0 + Math.max(0, f) * p.work;
      for (const [id, n] of Object.entries(p.items)) used[id] = (used[id] ?? 0) + n;
    }
    return this.plan.work;
  }
  /** a builder works `sec` seconds; returns the work-seconds laid (0: waiting for deliveries, or done) */
  work(sec: number, builder: BuilderKind = 'beast'): number {
    const to = Math.min(this.cap(), this.laid + sec / BUILDERS[builder]);
    const d = Math.max(0, to - this.laid);
    this.laid += d;
    return d;
  }
  /** lay everything delivered at once (tests, debug, a finished room loaded from an older save) */
  layAll() { this.laid = this.cap(); }
  /** 0..1 of a piece */
  progress(i: number): number { const p = this.plan.pieces[i]; if (this.broken.size && p.seg !== undefined && p.kind !== 'footing' && this.broken.has(p.seg)) return 0; return p.work <= 0 ? (this.laid >= p.w0 ? 1 : 0) : Math.max(0, Math.min(1, (this.laid - p.w0) / p.work)); }
  get done() { return this.laid >= this.plan.work - EPS; }
  /** 0 staked out, 1..5 the stage being built (STAGES[k - 1]), 6 finished */
  stageIndex(): number {
    if (this.done) return 6;
    if (this.laid <= EPS) return 0;
    const p = this.plan.pieces.find((q) => this.laid < q.w1 - EPS)!;
    return STAGES.indexOf(p.stage) + 1;
  }
  stageName(): StageName | 'site' | 'done' { const k = this.stageIndex(); return k === 0 ? 'site' : k === 6 ? 'done' : STAGES[k - 1]; }
  /** 0..1 of a whole stage */
  stageProgress(stage: StageName): number {
    let a = 0, b = 0;
    for (const p of this.plan.pieces) if (p.stage === stage) { a += p.work * this.progress(p.i); b += p.work; }
    return b > 0 ? a / b : 1;
  }
  /** share of the bill delivered (by item count) */
  deliveredFrac(): number { let a = 0, b = 0; for (const [id, n] of Object.entries(this.need)) { b += Math.ceil(n - EPS); a += Math.min(this.got[id] ?? 0, Math.ceil(n - EPS)); } return b > 0 ? a / b : 1; }
  builtFrac() { return this.plan.work > 0 ? this.laid / this.plan.work : 1; }
  /** items laid into the shell so far */
  consumed(): Cost {
    const o: Cost = {};
    for (const p of this.plan.pieces) { const f = this.progress(p.i); if (f > 0) for (const [id, n] of Object.entries(p.items)) addCost(o, id, n * f); }
    return o;
  }
  /** delivered but not yet laid (the stockpile on site) */
  stock(): Cost { const c = this.consumed(), o: Cost = {}; for (const [id, n] of Object.entries(this.got)) { const k = Math.floor(n - (c[id] ?? 0) + EPS); if (k > 0) o[id] = k; } return o; }
  /** what demolishing gives back: 75% of what was laid (whole items), plus the unlaid stock in full */
  refund(): Cost {
    const c = this.consumed(), s = this.stock(), o: Cost = {};
    for (const [id, n] of Object.entries(c)) { const k = Math.floor(n * 0.75 + EPS); if (k > 0) o[id] = k; }
    for (const [id, n] of Object.entries(s)) addCost(o, id, n);
    return o;
  }
  /** walls, roof and door all finished (a room needs all three) */
  enclosure() {
    let walls = true, roof = true, door = false;
    for (const p of this.plan.pieces) {
      const f = this.progress(p.i);
      if (p.stage === 'footings' || p.stage === 'frame' || p.stage === 'cladding') walls &&= f >= 1;
      else if (p.kind === 'roof') roof &&= f >= 1;
      else if (p.kind === 'door' && f >= 1) door = true;
    }
    // every opening other than doors must be fitted too (an empty window hole is not enclosed)
    const holes = this.plan.pieces.every((p) => (p.kind !== 'window' && p.kind !== 'port') || this.progress(p.i) >= 1);
    return { walls: walls && holes, roof, door, enclosed: walls && holes && roof && door };
  }
  /** wall hit points now */
  hp(): number { const M = SHELL_MATS[this.plan.mat]; let k = 0; for (const p of this.plan.pieces) if (p.kind === 'clad' || p.kind === 'frame') k += (p.kind === 'clad' ? 0.6 : 0.4) * this.progress(p.i); return Math.round(k * M.hpPerM); }
  /** a new plan (openings or floor changed): keep the deliveries, keep what is laid where the plans agree */
  replan(plan: Plan) {
    const old = this.plan;
    let keep = 0;
    for (let i = 0; i < Math.min(old.pieces.length, plan.pieces.length); i++) {
      const a = old.pieces[i], b = plan.pieces[i];
      if (a.kind !== b.kind || a.seg !== b.seg || a.strip !== b.strip || a.rect !== b.rect) break;
      keep = b.w0 + Math.max(0, Math.min(1, (this.laid - a.w0) / (a.work || 1))) * b.work;
      if (this.laid < a.w1 - EPS) break;
    }
    this.plan = plan; this.laid = Math.min(keep, this.cap());
  }
}

/** for a renderer: the wall segment's rect-local helpers */
export const segOf = (plan: Plan, p: Piece): Seg | null => (p.seg !== undefined ? plan.segs[p.seg] : null);
export const rectOf = (plan: Plan, p: Piece): Rect | null => (p.rect !== undefined ? plan.outline.rects[p.rect] : null);
