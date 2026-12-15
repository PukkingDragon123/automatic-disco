// The rooms of a colony: drawn outlines whose shells rise from delivered material (V9.md 2.7). Pure data, no THREE:
// the renderer (render/view.ts) and the game (system.ts) read it.
//
//   const rooms = new RoomSet();
//   rooms.why(outline)                         null or why it cannot go there (overlap)
//   const r = rooms.add(outline, 'plank', { floor: null, openings: [{ kind: 'door', seg }] })
//   r.shell.deliver('plank', 5); r.shell.work(dt, 'robot')      deliveries, then a builder's time
//   r.addOpening('window', x, z)               snaps to the nearest wall metre
//   r.enclosure(), r.classify(), r.score()     walls + roof + door; the type checklist; the 0-100 score
//   rooms.canPlaceInside(defId, pos)           the inside rule: indoor machines need a finished room, 0.5 m clear at ports
//   rooms.remove(id)                           demolish: returns the refund (75% of what was laid)
//   rooms.snapshot() / RoomSet.restore(data)   save / load
import { cloneOutline, inside, insideInset, nearestSeg, segments, cellsOf, boundsOf, type Outline } from './grid';
import { Shell, shellPlan, openingWhy, type Opening, type OpeningKind, type Cost } from './shell';
import { classify, scoreRoom, type Content, type RoomUse, type RoomLike, type Classified, type Score } from './classify';
import { SHELL_MATS, type ShellMatId, type FloorId } from './materials';

export const SAVE_VERSION = 9;

export class Room implements RoomLike {
  contents: Content[] = [];
  use: RoomUse = { beastsSmall: 0, beastsLarge: 0, dirt: 0 };
  shell: Shell;
  /** the ground level the shell stands on (set by the placer; footings reach down to the terrain) */
  y = 0;
  /** bumped whenever the shape, openings or floor change (the renderer rebuilds) */
  rev = 0;
  constructor(public id: number, public outline: Outline, public mat: ShellMatId, public floor: FloorId | null = null, public openings: Opening[] = []) {
    this.shell = new Shell(shellPlan(outline, mat, { floor, openings }));
  }
  get enclosed() { return this.shell.enclosure().enclosed; }
  enclosure() { return this.shell.enclosure(); }
  get done() { return this.shell.done; }
  private replan() { this.shell.replan(shellPlan(this.outline, this.mat, { floor: this.floor, openings: this.openings })); this.rev++; }
  /** snap an opening to the wall metre nearest (x, z); null and why if it cannot go there */
  openingAt(kind: OpeningKind, x: number, z: number): { seg: string | null; why: string | null } {
    const s = nearestSeg(this.outline, x, z);
    if (!s) return { seg: null, why: 'Put it on a wall' };
    return { seg: s.key, why: openingWhy(this.outline, this.openings, kind, s.key) };
  }
  addOpening(kind: OpeningKind, x: number, z: number): string | null {
    const o = this.openingAt(kind, x, z);
    if (o.why || !o.seg) return o.why;
    this.openings.push({ kind, seg: o.seg }); this.replan();
    return null;
  }
  addOpeningOn(kind: OpeningKind, segKey: string): string | null {
    const why = openingWhy(this.outline, this.openings, kind, segKey);
    if (why) return why;
    this.openings.push({ kind, seg: segKey }); this.replan();
    return null;
  }
  removeOpening(segKey: string) { const n = this.openings.length; this.openings = this.openings.filter((o) => o.seg !== segKey); if (this.openings.length !== n) this.replan(); }
  setFloor(f: FloorId | null) { if (f !== this.floor) { this.floor = f; this.replan(); } }
  /** the type checklist ("Pen: trough ✓ straw bed ✗ space ✓ 2/3") */
  classify(): Classified { return classify(this, this.enclosure()); }
  score(): Score { const c = classify(this); return scoreRoom(this, c.best); }
  /** a finished room of a complete type */
  get type() { return this.enclosed ? this.classify().type : null; }
  contains(x: number, z: number) { return inside(this.outline, x, z); }
  label() { const c = this.classify(); return c.type ? c.text.split(':')[0] : SHELL_MATS[this.mat].name + ' room'; }
}

/** placement classes: indoor things need a finished room; outdoor ones are exempt; 'any' goes either way */
export type PlaceClass = 'indoor' | 'outdoor' | 'any';
const PLACE_CLASS = new Map<string, PlaceClass>();
for (const k of ['miner1', 'miner2', 'miner3', 'drill', 'burner_drill', 'pump', 'excavator', 'belt1', 'belt2', 'belt3', 'splitter', 'merger', 'lift', 'pipe', 'dam', 'sluice',
  'pole', 'cage_trap', 'trap', 'wall', 'fence', 'found', 'planter', 'field', 'sprinkler', 'spreader', 'sprayer', 'composter', 'turret', 'depot', 'teo_grave', 'grave']) PLACE_CLASS.set(k, 'outdoor');
for (const k of ['smelter', 'foundry', 'kiln', 'constructor', 'assembler', 'manufacturer', 'refinery', 'field_bench', 'sawbench', 'crusher', 'feedvat', 'feed_mixer', 'loom',
  'implant_fab', 'robotfab', 'lab', 'research_desk', 'desk', 'sequencer', 'splice_rig', 'sampler', 'implant_table', 'trough', 'straw_bed', 'bed', 'nest', 'shelf', 'poster']) PLACE_CLASS.set(k, 'indoor');
for (const k of ['crate', 'silo', 'lamp', 'boiler', 'steamgen', 'reactor', 'barracks', 'campfire_forge']) PLACE_CLASS.set(k, 'any');
export const placeClass = (defId: string): PlaceClass => PLACE_CLASS.get(defId) ?? 'any';
export function setPlaceClass(defId: string, c: PlaceClass) { PLACE_CLASS.set(defId, c); }

/** a footprint: centre, size (metres), and the port points (world) that need 0.5 m clear in front of them */
export interface PlacePos { x: number; z: number; w?: number; d?: number; ports?: { x: number; z: number; nx: number; nz: number }[] }
export interface PlaceCheck { ok: boolean; cls: PlaceClass; room: Room | null; reason: string | null }
/** room geometry: the interior starts this far in from the outline (half a wall) */
export const WALL_INSET = 0.1;
export const PORT_CLEAR = 0.5;

export class RoomSet {
  list: Room[] = [];
  private seq = 1;
  /** fired by tick() when a room's stage changes, when it encloses, when it is removed */
  onStage: ((r: Room, stage: string, prev: string) => void) | null = null;
  onEnclosed: ((r: Room) => void) | null = null;
  onRemoved: ((r: Room, refund: Cost) => void) | null = null;
  private seen = new Map<number, { stage: string; enclosed: boolean }>();

  /** why a new outline cannot go here (overlapping another room); null when it can */
  why(o: Outline, ignore?: Room): string | null {
    const cells = cellsOf(o);
    for (const r of this.list) if (r !== ignore) for (const c of cellsOf(r.outline)) if (cells.has(c)) return 'Overlaps another room';
    return null;
  }
  add(o: Outline, mat: ShellMatId, opts: { floor?: FloorId | null; openings?: Opening[]; y?: number; id?: number } = {}): Room | null {
    if (this.why(o)) return null;
    const id = opts.id ?? this.seq++;
    this.seq = Math.max(this.seq, id + 1);
    const r = new Room(id, cloneOutline(o), mat, opts.floor ?? null, (opts.openings ?? []).map((p) => ({ ...p })));
    r.y = opts.y ?? 0;
    this.list.push(r);
    return r;
  }
  /** demolish: the room goes, 75% of what was laid (and all unlaid stock) comes back as items */
  remove(id: number): Cost | null {
    const r = this.byId(id);
    if (!r) return null;
    const refund = r.shell.refund();
    this.list = this.list.filter((q) => q !== r);
    this.seen.delete(id);
    this.onRemoved?.(r, refund);
    return refund;
  }
  byId(id: number) { return this.list.find((r) => r.id === id) ?? null; }
  /** the room whose outline holds the point */
  at(x: number, z: number): Room | null { for (const r of this.list) if (r.contains(x, z)) return r; return null; }
  /** fire stage / enclosure events (call every frame or tick) */
  tick() {
    for (const r of this.list) {
      const st = r.shell.stageName(), enc = r.enclosed, s = this.seen.get(r.id);
      if (!s) { this.seen.set(r.id, { stage: st, enclosed: enc }); continue; }
      if (s.stage !== st) { const prev = s.stage; s.stage = st; this.onStage?.(r, st, prev); }
      if (enc && !s.enclosed) { s.enclosed = true; this.onEnclosed?.(r); }
      else if (!enc) s.enclosed = false;
    }
  }

  /**
   * The inside rule. Indoor things need a finished (enclosed) room, their whole footprint inside its walls, nothing
   * else in the way, and 0.5 m clear in front of each port. Outdoor things are exempt; 'any' goes either way. Nothing
   * may straddle a wall.
   */
  canPlaceInside(defId: string, pos: PlacePos, ignore?: Content): PlaceCheck {
    const cls = placeClass(defId), w = pos.w ?? 1, d = pos.d ?? 1;
    const x0 = pos.x - w / 2, x1 = pos.x + w / 2, z0 = pos.z - d / 2, z1 = pos.z + d / 2;
    const corners: [number, number][] = [[x0 + 0.01, z0 + 0.01], [x1 - 0.01, z0 + 0.01], [x0 + 0.01, z1 - 0.01], [x1 - 0.01, z1 - 0.01], [pos.x, pos.z]];
    const room = this.at(pos.x, pos.z);
    const res = (ok: boolean, reason: string | null): PlaceCheck => ({ ok, cls, room, reason });
    // straddling a wall: some corners in a room, some not (or in another room)
    const owners = corners.map(([x, z]) => this.at(x, z));
    const straddle = owners.some((o) => o !== owners[0]);
    if (straddle) return res(false, 'Across a wall');
    if (cls === 'outdoor') return res(true, null);
    if (!room) return cls === 'indoor' ? res(false, 'needs a room') : res(true, null);
    if (!room.enclosed) return res(false, cls === 'indoor' ? 'needs a room (not finished)' : 'room not finished');
    // clear of the walls
    const o = room.outline;
    // (flush with the wall's line is fine: the wall's thickness stands on its outer side of the 1 m grid, so a 4 x 4 room
    // has 4 m of floor; a 2 x 3 straw bed and a trough fit the first pen, the 3 x 2 Implant Table the first clinic)
    if (!corners.slice(0, 4).every(([x, z]) => insideInset(o, x + Math.sign(pos.x - x) * WALL_INSET, z + Math.sign(pos.z - z) * WALL_INSET, WALL_INSET))) return res(false, 'Too close to the wall');
    // clear of the other contents
    const hit = (c: Content, ax0: number, az0: number, ax1: number, az1: number) => {
      const cw = (c.w ?? 1) / 2, cd = (c.d ?? 1) / 2;
      return ax0 < c.x + cw && c.x - cw < ax1 && az0 < c.z + cd && c.z - cd < az1;
    };
    for (const c of room.contents) if (c !== ignore && hit(c, x0, z0, x1, z1)) return res(false, 'Something is in the way');
    // the metre inside a door stays clear (a footprint may stand flush with the walls, never across the way in)
    for (const op of room.openings) {
      if (op.kind !== 'door') continue;
      const sg = segments(o).find((q) => q.key === op.seg); if (!sg) continue;
      const cx = sg.mx - sg.nx * 0.5, cz = sg.mz - sg.nz * 0.5;
      if (x0 < cx + 0.45 && cx - 0.45 < x1 && z0 < cz + 0.45 && cz - 0.45 < z1) return res(false, 'Blocks the door');
    }
    // 0.5 m clear in front of each port: inside the room, past nothing
    for (const p of pos.ports ?? []) {
      const ex = p.x + p.nx * PORT_CLEAR, ez = p.z + p.nz * PORT_CLEAR;
      const bx0 = Math.min(p.x, ex) - (p.nx ? 0 : 0.2), bx1 = Math.max(p.x, ex) + (p.nx ? 0 : 0.2), bz0 = Math.min(p.z, ez) - (p.nz ? 0 : 0.2), bz1 = Math.max(p.z, ez) + (p.nz ? 0 : 0.2);
      const portOut = room.openings.some((op) => op.kind === 'port' && (() => { const s = segments(o).find((q) => q.key === op.seg); return !!s && Math.hypot(s.mx - ex, s.mz - ez) < 0.75; })());
      if (!portOut && !insideInset(o, ex, ez, WALL_INSET * 0.5)) return res(false, 'Needs 0.5 m clear at its ports');
      for (const c of room.contents) if (c !== ignore && hit(c, bx0, bz0, bx1, bz1)) return res(false, 'Needs 0.5 m clear at its ports');
    }
    return res(true, null);
  }
  /** put a thing in the room under it (after canPlaceInside said yes, or for 'any' things); returns its room */
  addContent(c: Content): Room | null { const r = this.at(c.x, c.z); if (r) r.contents.push(c); return r; }
  removeContent(c: Content) { for (const r of this.list) r.contents = r.contents.filter((q) => q !== c && (c.id === undefined || q.id !== c.id)); }

  // ------------------------------------------------------------------ save
  snapshot(): RoomsSave {
    return {
      v: SAVE_VERSION, seq: this.seq,
      rooms: this.list.map((r) => ({
        id: r.id, rects: r.outline.rects.map((q) => [q.x, q.z, q.w, q.d] as [number, number, number, number]), shape: r.outline.shape,
        mat: r.mat, floor: r.floor, openings: r.openings.map((o) => [o.kind, o.seg] as [OpeningKind, string]), y: r.y,
        got: { ...r.shell.got }, laid: r.shell.laid, contents: r.contents.map((c) => ({ ...c })), use: { ...r.use },
      })),
    };
  }
  static restore(s: RoomsSave | null | undefined): RoomSet {
    const set = new RoomSet();
    if (!s || s.v !== SAVE_VERSION) return set;
    for (const d of s.rooms) {
      const o: Outline = { rects: d.rects.map(([x, z, w, dd]) => ({ x, z, w, d: dd })), shape: d.shape };
      const r = set.add(o, d.mat, { floor: d.floor, openings: d.openings.map(([kind, seg]) => ({ kind, seg })), y: d.y, id: d.id });
      if (!r) continue;
      r.shell.got = { ...d.got }; r.shell.laid = Math.min(d.laid, r.shell.cap());
      r.contents = d.contents.map((c) => ({ ...c })); r.use = { ...d.use };
    }
    set.seq = Math.max(set.seq, s.seq);
    return set;
  }
  /** load into this set (the system keeps one set per game) */
  load(s: RoomsSave | null | undefined) { const o = RoomSet.restore(s); this.list = o.list; this.seq = o.seq; this.seen.clear(); }
}

export interface RoomsSave {
  v: number; seq: number;
  rooms: {
    id: number; rects: [number, number, number, number][]; shape: Outline['shape']; mat: ShellMatId; floor: FloorId | null;
    openings: [OpeningKind, string][]; y: number; got: Cost; laid: number; contents: Content[]; use: RoomUse;
  }[];
}

/** a room's centre (world metres) */
export const roomCentre = (r: Room) => { const b = boundsOf(r.outline); return { x: b.cx, z: b.cz }; };
