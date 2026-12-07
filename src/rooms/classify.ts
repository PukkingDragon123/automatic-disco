// Room types from their contents (V9.md 2.7). A room's type is never picked: it is read from what stands inside and
// how the room is built. The tooltip is a checklist ("Pen: trough ✓ straw bed ✗ space ✓ 2/3") and every room has a
// 0-100 score of five parts of 20: area fit, material beauty, light, decor, cleanliness. Beast comfort takes half of it.
//
//   CONTENT_TAGS / registerContent(defId, tags)   what a placed thing counts as (trough, bed, crafting machine, ...)
//   ROOM_TYPES                                    the table: needs as checks, the bonus as data
//   classify(room)                                the type (or the best candidate), its checklist and text
//   scoreRoom(room) / predictScore(outline, mat)  the 0-100 score and its parts; the drag readout's prediction
import { areaOf, type Outline } from './grid';
import { SHELL_MATS, FLOORS, type ShellMatId, type FloorId } from './materials';
import type { Opening } from './shell';

/** a thing placed in a room (a machine, a bed, a poster); w x d footprint in metres, centred on x, z */
export interface Content { defId: string; x: number; z: number; w?: number; d?: number; rot?: number; id?: number }
/** who uses the room and how it is kept */
export interface RoomUse { beastsSmall: number; beastsLarge: number; /** 0 clean .. 1 fouled (a Dungbull's room) */ dirt: number }
/** what the classifier and the score read (a Room, or a planned one) */
export interface RoomLike { outline: Outline; mat: ShellMatId; floor: FloorId | null; openings: Opening[]; contents: Content[]; use: RoomUse; enclosed: boolean }

export type Tag = 'crafting' | 'smelting' | 'trough' | 'bed' | 'nest' | 'lamp' | 'poster' | 'decor' | 'sequencer' | 'splice_rig' | 'sampler'
  | 'implant_table' | 'desk' | 'shelf' | 'crate' | 'grave';

/** what each placeable counts as (def id -> tags); teammates add theirs with registerContent */
export const CONTENT_TAGS = new Map<string, Tag[]>();
const TAG_TABLE: [Tag[], string[]][] = [
  // crafting machines (Workshop)
  [['crafting'], ['field_bench', 'constructor', 'assembler', 'manufacturer', 'sawbench', 'loom', 'feed_mixer', 'implant_fab', 'robotfab', 'crusher', 'feedvat']],
  // heat (Smelthouse)
  [['smelting'], ['smelter', 'foundry', 'kiln', 'campfire_forge']],
  // beasts
  [['trough'], ['trough']], [['bed'], ['straw_bed', 'bed']], [['nest'], ['nest']],
  // the bio and research line
  [['sequencer'], ['sequencer']], [['splice_rig'], ['splice_rig']], [['sampler'], ['sampler']], [['implant_table'], ['implant_table']],
  [['desk'], ['research_desk', 'desk', 'lab']], [['shelf'], ['shelf']], [['crate'], ['crate']],
  // light and decor
  [['lamp'], ['lamp']], [['poster'], ['poster']], [['decor'], ['plant_pot', 'rug', 'trophy']], [['grave'], ['teo_grave', 'grave']],
];
for (const [tags, ids] of TAG_TABLE) for (const id of ids) CONTENT_TAGS.set(id, [...tags]);
export function registerContent(defId: string, tags: Tag[]) { CONTENT_TAGS.set(defId, [...new Set([...(CONTENT_TAGS.get(defId) ?? []), ...tags])]); }
export const tagsOf = (defId: string): Tag[] => CONTENT_TAGS.get(defId) ?? (/^poster/.test(defId) ? ['poster'] : []);

export type RoomTypeId = 'workshop' | 'smelthouse' | 'pen' | 'barn' | 'breeding_pen' | 'gene_lab' | 'clinic' | 'research_room' | 'storeroom' | 'memorial' | 'bunkhouse' | 'messhall';
export interface Check { label: string; ok: boolean; /** the count when it matters (beds 1/2) */ have?: number; need?: number }
export interface RoomTypeDef {
  id: RoomTypeId; name: string; bonus: string;
  /** machine-readable bonus for the systems that apply it */
  effect: Record<string, number>;
  /** a room is a candidate for this type when it holds one of these */
  keys: Tag[];
  checks(r: Facts): Check[];
  /** ideal floor area (m²) for the area-fit part of the score */
  areaNeed(r: Facts): number;
}

/** what the checks read, worked out once per room */
export interface Facts {
  n: Record<Tag, number>; area: number; windows: number; doors: number; beasts: number; beastArea: number;
  mat: ShellMatId; floor: FloorId | null; footprint: number;
}
function facts(r: RoomLike): Facts {
  const n = {} as Record<Tag, number>;
  let footprint = 0;
  for (const c of r.contents) { for (const t of tagsOf(c.defId)) n[t] = (n[t] ?? 0) + 1; footprint += (c.w ?? 1) * (c.d ?? 1); }
  const beasts = r.use.beastsSmall + r.use.beastsLarge;
  return {
    n: new Proxy(n, { get: (o, k: string) => (o as Record<string, number>)[k] ?? 0 }), area: areaOf(r.outline),
    windows: r.openings.filter((o) => o.kind === 'window').length, doors: r.openings.filter((o) => o.kind === 'door').length,
    beasts, beastArea: r.use.beastsSmall * 6 + r.use.beastsLarge * 12, mat: r.mat, floor: r.floor, footprint,
  };
}
const has = (label: string, k: number, need = 1): Check => ({ label, ok: k >= need, have: k, need });
const penChecks = (f: Facts): Check[] => [
  has('trough', f.n.trough),
  has('straw bed', f.n.bed, Math.max(1, Math.ceil(f.beasts / 2))),
  { label: 'space', ok: f.area >= Math.max(6, f.beastArea), have: f.area, need: Math.max(6, f.beastArea) },
];
const machineArea = (f: Facts) => Math.max(9, f.footprint * 2.5);

export const ROOM_TYPES: RoomTypeDef[] = [
  { id: 'memorial', name: 'Memorial', bonus: 'colony comfort +3', effect: { colonyComfort: 3 }, keys: ['grave'], checks: (f) => [has("Teo's grave", f.n.grave), has('poster', f.n.poster)], areaNeed: () => 9 },
  { id: 'barn', name: 'Barn', bonus: 'comfort +15', effect: { comfort: 15 }, keys: ['trough', 'bed'],
    checks: (f) => [...penChecks(f), has('window', f.windows), has('bed each', f.n.bed, Math.max(1, f.beasts)), has('lamp', f.n.lamp)], areaNeed: (f) => Math.max(6, f.beastArea) },
  { id: 'breeding_pen', name: 'Breeding Pen', bonus: 'breeding, gestation -20%', effect: { gestation: -0.2 }, keys: ['nest'],
    checks: (f) => [has('nest', f.n.nest), has('trough', f.n.trough), has('2 beds', f.n.bed, 2)], areaNeed: (f) => Math.max(12, f.beastArea + 6) },
  { id: 'gene_lab', name: 'Gene Lab', bonus: 'splice +10%', effect: { splice: 0.1 }, keys: ['sequencer', 'splice_rig'],
    checks: (f) => [has('sequencer', f.n.sequencer), has('splice rig', f.n.splice_rig), { label: 'tile/concrete floor', ok: !!f.floor && FLOORS[f.floor].hard }], areaNeed: machineArea },
  { id: 'clinic', name: 'Clinic', bonus: 'install -30%, recovery -50%', effect: { install: -0.3, recovery: -0.5 }, keys: ['implant_table'],
    checks: (f) => [has('implant table', f.n.implant_table), has('lamp', f.n.lamp), { label: 'floor', ok: !!f.floor }], areaNeed: machineArea },
  { id: 'smelthouse', name: 'Smelthouse', bonus: '+15% fuel', effect: { fuel: 0.15 }, keys: ['smelting'],
    checks: (f) => [has('smelter/foundry/kiln', f.n.smelting), { label: 'non-wood walls', ok: !SHELL_MATS[f.mat].wood }], areaNeed: machineArea },
  { id: 'research_room', name: 'Research Room', bonus: '+25% RP', effect: { rp: 0.25 }, keys: ['desk'], checks: (f) => [has('desk', f.n.desk), has('shelf', f.n.shelf)], areaNeed: machineArea },
  { id: 'pen', name: 'Pen', bonus: 'rest +25%', effect: { rest: 0.25 }, keys: ['trough', 'bed'], checks: penChecks, areaNeed: (f) => Math.max(6, f.beastArea) },
  // V9 2.7: the premade bunkhouse and mess hall are room types now (the beasts' dormitory and feeding hall)
  { id: 'bunkhouse', name: 'Bunkhouse', bonus: 'rest +15%, sleepers -10 stress', effect: { rest: 0.15, stress: -10 }, keys: ['bed'],
    checks: (f) => [has('3+ beds', f.n.bed, 3), has('lamp', f.n.lamp)], areaNeed: (f) => Math.max(9, f.n.bed * 3) },
  { id: 'messhall', name: 'Mess Hall', bonus: 'fodder -20%, mood +5', effect: { fodder: -0.2, mood: 5 }, keys: ['trough'],
    checks: (f) => [has('2+ troughs', f.n.trough, 2), has('feed store (crate/shelf)', f.n.crate + f.n.shelf)], areaNeed: (f) => Math.max(9, f.n.trough * 4) },
  { id: 'workshop', name: 'Workshop', bonus: '+10% speed', effect: { speed: 0.1 }, keys: ['crafting'], checks: (f) => [has('crafting machine', f.n.crafting)], areaNeed: machineArea },
  { id: 'storeroom', name: 'Storeroom', bonus: 'haul priority, no decay', effect: { haulPriority: 1, decay: -1 }, keys: ['crate', 'shelf'],
    checks: (f) => [has('2+ crates/shelves', f.n.crate + f.n.shelf, 2)], areaNeed: (f) => Math.max(6, f.footprint * 2) },
];
export const ROOM_TYPE: Record<RoomTypeId, RoomTypeDef> = Object.fromEntries(ROOM_TYPES.map((t) => [t.id, t])) as Record<RoomTypeId, RoomTypeDef>;

export interface Classified {
  /** the room's type when every check is met (and the room is enclosed), else null */
  type: RoomTypeId | null;
  /** the type the checklist is about: the complete one, or the closest candidate */
  best: RoomTypeId | null;
  checks: Check[]; met: number; total: number;
  /** "Pen: trough ✓ straw bed ✗ space ✓ 2/3" */
  text: string;
  /** the shell's own checklist while it is not a room yet */
  shell: Check[];
}
const line = (name: string, cs: Check[]) => `${name}: ${cs.map((c) => `${c.label}${c.need && c.need > 1 && !c.ok ? ` ${c.have}/${c.need}` : ''} ${c.ok ? '✓' : '✗'}`).join(' ')} ${cs.filter((c) => c.ok).length}/${cs.length}`;

/** the room's type from its contents; complete types first in table order (most specific first), else the closest */
export function classify(r: RoomLike, shell?: { walls: boolean; roof: boolean; door: boolean }): Classified {
  const f = facts(r);
  const sh: Check[] = shell ? [{ label: 'walls', ok: shell.walls }, { label: 'roof', ok: shell.roof }, { label: 'door', ok: shell.door }] : [];
  let best: { t: RoomTypeDef; cs: Check[]; met: number } | null = null;
  for (const t of ROOM_TYPES) {
    if (!t.keys.some((k) => f.n[k] > 0)) continue;
    const cs = t.checks(f), met = cs.filter((c) => c.ok).length;
    const full = met === cs.length;
    if (full) { best = { t, cs, met }; break; }
    if (!best || met / cs.length > best.met / best.cs.length + 1e-9) best = { t, cs, met };
  }
  if (!best) {
    const text = r.enclosed ? 'Empty room: add machines, beds or crates' : line('Not a room yet', sh);
    return { type: null, best: null, checks: [], met: 0, total: 0, text, shell: sh };
  }
  const complete = best.met === best.cs.length;
  let text = line(best.t.name, best.cs);
  if (!r.enclosed && sh.length) text += ` (${line('shell', sh).replace(/^shell: /, '')})`;
  return { type: complete && r.enclosed ? best.t.id : null, best: best.t.id, checks: best.cs, met: best.met, total: best.cs.length, text, shell: sh };
}

export interface Score { total: number; area: number; beauty: number; light: number; decor: number; clean: number; /** what the room adds to a beast's comfort (half the score) */ comfort: number }
/** the room score, 0-100 (five parts of 20) */
export function scoreRoom(r: RoomLike, type?: RoomTypeId | null): Score {
  const f = facts(r);
  const t = type !== undefined ? (type ? ROOM_TYPE[type] : null) : (() => { const c = classify(r); return c.best ? ROOM_TYPE[c.best] : null; })();
  // area fit: cramped falls off linearly, roomy is fine up to 2.5x, then the space is wasted (heat, cleaning)
  const need = t ? t.areaNeed(f) : 9, k = f.area / need;
  const area = k < 1 ? 20 * k : k <= 2.5 ? 20 : Math.max(8, 20 - (k - 2.5) * 4);
  // beauty: the walls' material, a laid floor, decor pieces
  const beauty = 4 + 4 * SHELL_MATS[r.mat].beauty + (r.floor ? FLOORS[r.floor].beauty : 0) + f.n.decor;
  // light: windows and lamps (a doorway lets a little in), per 12 m²
  const lum = f.doors * 2 + f.windows * 7 + f.n.lamp * 8;
  const light = lum * Math.max(0.4, Math.min(1.3, 12 / Math.max(1, f.area)));
  // decor: posters +5 (two count), other decor +3
  const decor = 5 * Math.min(2, f.n.poster) + 3 * f.n.decor;
  // cleanliness: a dirt floor never quite comes clean
  const clean = 20 * (1 - Math.max(0, Math.min(1, r.use.dirt))) * (r.floor ? 1 : 0.8);
  const parts = [area, beauty, light, decor, clean].map((v) => Math.round(Math.max(0, Math.min(20, v))));
  const total = parts.reduce((a, b) => a + b, 0);
  return { total, area: parts[0], beauty: parts[1], light: parts[2], decor: parts[3], clean: parts[4], comfort: Math.round(total / 2) };
}
/** the drag readout's predicted score: the finished shell with one door and nothing inside yet */
export function predictScore(o: Outline, mat: ShellMatId, floor: FloorId | null = null, openings: Opening[] = [{ kind: 'door', seg: '' }]): Score {
  return scoreRoom({ outline: o, mat, floor, openings, contents: [], use: { beastsSmall: 0, beastsLarge: 0, dirt: 0 }, enclosed: true }, null);
}
