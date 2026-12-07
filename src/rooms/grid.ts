// Room outlines on the 1 m grid (V9.md 2.7). An outline is one rectangle, or two after an L or T merge (PATH tier 2).
// Cells are whole metres: a Rect covers cells [x, x + w) x [z, z + d). The walls run along the outline's edges, one
// segment per metre, walked in a fixed order so the shell plan, openings and save data line up.
//
//   validateRect(r, maxSide)       null or why not (min 3 x 3, max per tier: 4, then 8 at CI 1, 12 at CI 3)
//   maxSideFor(ciTier)             the largest side a room may have at that Colony Index tier
//   outline(r) / mergeOutlines(a, b)   a single rectangle / an L or T union (rejects offsets, U and cross shapes)
//   segments(o)                    the wall segments in walk order: ends, direction, outward normal, corners
//   cellsOf(o), areaOf(o), perimeterOf(o), boundsOf(o), inside(o, x, z), insideInset(o, x, z, m)

export interface Rect { x: number; z: number; w: number; d: number }
export type Shape = 'rect' | 'L' | 'T';
export interface Outline { rects: Rect[]; shape: Shape }

/** one metre of wall along the outline */
export interface Seg {
  /** index in walk order */
  i: number;
  /** stable id (survives merges that keep this edge): "x0,z0>x1,z1" */
  key: string;
  x0: number; z0: number; x1: number; z1: number;
  /** the middle of the segment */
  mx: number; mz: number;
  /** unit direction along the walk */
  dx: number; dz: number;
  /** unit outward normal */
  nx: number; nz: number;
  /** the vertex at x0,z0 is a corner of the outline (the walk turns there); convex corners point out */
  corner0: 'convex' | 'concave' | null;
  /** the vertex at x1,z1 is a corner */
  corner1: 'convex' | 'concave' | null;
  /** which straight wall run (side) the segment belongs to, and its index along that run */
  side: number; along: number; sideLen: number;
}

export const ROOM_RULES = {
  minSide: 3,
  /** max side by Colony Index tier (0 = start: 4 x 4; CI 1: 8 x 8; CI 3: 12 x 12) */
  maxSideByCI: [4, 8, 8, 12, 12, 12] as readonly number[],
  /** an L/T wing is clipped to what sticks out of the main room; it must still be this deep and wide */
  minWing: 2,
  wallHeight: 3,
};

export const maxSideFor = (ciTier: number) => ROOM_RULES.maxSideByCI[Math.max(0, Math.min(ROOM_RULES.maxSideByCI.length - 1, Math.floor(ciTier)))];

const isInt = (n: number) => Number.isFinite(n) && Math.floor(n) === n;
export function validateRect(r: Rect, maxSide = ROOM_RULES.maxSideByCI[0]): string | null {
  if (![r.x, r.z, r.w, r.d].every(isInt)) return 'Snap to the 1 m grid';
  if (r.w < ROOM_RULES.minSide || r.d < ROOM_RULES.minSide) return `At least ${ROOM_RULES.minSide} x ${ROOM_RULES.minSide} m`;
  if (r.w > maxSide || r.d > maxSide) return `At most ${maxSide} x ${maxSide} m for now`;
  return null;
}

/** a rectangle from two dragged grid corners (inclusive cells) */
export function rectFromDrag(ax: number, az: number, bx: number, bz: number): Rect {
  const x0 = Math.floor(Math.min(ax, bx)), z0 = Math.floor(Math.min(az, bz)), x1 = Math.floor(Math.max(ax, bx)), z1 = Math.floor(Math.max(az, bz));
  return { x: x0, z: z0, w: x1 - x0 + 1, d: z1 - z0 + 1 };
}

/** a one-rect outline, snapped to the 1 m grid */
export const outline = (r: Rect): Outline => ({ rects: [{ x: Math.round(r.x), z: Math.round(r.z), w: Math.round(r.w), d: Math.round(r.d) }], shape: 'rect' });

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d;
const containsRect = (a: Rect, b: Rect) => b.x >= a.x && b.z >= a.z && b.x + b.w <= a.x + a.w && b.z + b.d <= a.z + a.d;

/**
 * What of `wing` lies outside `main`, if it is one rectangle that touches main along one of its full sides, with that
 * side within main's side: the wing of an L or T. null otherwise.
 */
function wingOf(main: Rect, wing: Rect): { r: Rect; flushA: boolean; flushB: boolean; full: boolean } | null {
  const mx1 = main.x + main.w, mz1 = main.z + main.d, wx1 = wing.x + wing.w, wz1 = wing.z + wing.d;
  const inZ = wing.z >= main.z && wz1 <= mz1, inX = wing.x >= main.x && wx1 <= mx1;
  let r: Rect | null = null, flushA = false, flushB = false;
  // sticks out east or west, its z range within main's
  if (inZ && wx1 > mx1 && wing.x <= mx1) { r = { x: mx1, z: wing.z, w: wx1 - mx1, d: wing.d }; flushA = wing.z === main.z; flushB = wz1 === mz1; }
  else if (inZ && wing.x < main.x && wx1 >= main.x) { r = { x: wing.x, z: wing.z, w: main.x - wing.x, d: wing.d }; flushA = wing.z === main.z; flushB = wz1 === mz1; }
  // sticks out south or north, its x range within main's
  else if (inX && wz1 > mz1 && wing.z <= mz1) { r = { x: wing.x, z: mz1, w: wing.w, d: wz1 - mz1 }; flushA = wing.x === main.x; flushB = wx1 === mx1; }
  else if (inX && wing.z < main.z && wz1 >= main.z) { r = { x: wing.x, z: wing.z, w: wing.w, d: main.z - wing.z }; flushA = wing.x === main.x; flushB = wx1 === mx1; }
  if (!r) return null;
  return { r, flushA, flushB, full: flushA && flushB };
}

/**
 * Merge two outlines into one room (L and T merges, PATH tier 2). Both must be single rectangles that overlap or share
 * an edge; the second's part outside the first must be one rectangle along one side of the first. A wing as wide as
 * that side makes a bigger rectangle; flush with one end, an L; in the middle, a T.
 */
export interface MergeResult { ok: boolean; outline: Outline | null; reason: string | null }
export function mergeOutlines(a: Outline, b: Outline): MergeResult {
  const no = (reason: string): MergeResult => ({ ok: false, outline: null, reason });
  if (a.rects.length !== 1 || b.rects.length !== 1) return no('One merge per room (an L or a T)');
  const A = a.rects[0], B = b.rects[0];
  if (containsRect(A, B) || containsRect(B, A)) return no('Already inside the room');
  const touch = overlaps(A, B) || (A.x <= B.x + B.w && B.x <= A.x + A.w && A.z <= B.z + B.d && B.z <= A.z + A.d);
  if (!touch) return no('Rooms must touch to merge');
  for (const [main, wing] of [[A, B], [B, A]] as const) {
    const wg = wingOf(main, wing);
    if (!wg) continue;
    if (wg.full) {
      // the wing spans main's whole side: one bigger rectangle
      const x = Math.min(main.x, wg.r.x), z = Math.min(main.z, wg.r.z);
      const r = { x, z, w: Math.max(main.x + main.w, wg.r.x + wg.r.w) - x, d: Math.max(main.z + main.d, wg.r.z + wg.r.d) - z };
      return { ok: true, outline: { rects: [r], shape: 'rect' }, reason: null };
    }
    if (wg.r.w < ROOM_RULES.minWing || wg.r.d < ROOM_RULES.minWing) return no(`The wing must stick out at least ${ROOM_RULES.minWing} m`);
    return { ok: true, outline: { rects: [{ ...main }, wg.r], shape: wg.flushA || wg.flushB ? 'L' : 'T' }, reason: null };
  }
  return no('Only L and T shapes merge');
}

export function cellsOf(o: Outline): Set<string> {
  const s = new Set<string>();
  for (const r of o.rects) for (let x = r.x; x < r.x + r.w; x++) for (let z = r.z; z < r.z + r.d; z++) s.add(x + ',' + z);
  return s;
}
export const areaOf = (o: Outline) => cellsOf(o).size;
export function boundsOf(o: Outline) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of o.rects) { x0 = Math.min(x0, r.x); z0 = Math.min(z0, r.z); x1 = Math.max(x1, r.x + r.w); z1 = Math.max(z1, r.z + r.d); }
  return { x0, z0, x1, z1, w: x1 - x0, d: z1 - z0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
}
/** a point in the outline (world metres) */
export function inside(o: Outline, x: number, z: number) { for (const r of o.rects) if (x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d) return true; return false; }
/** a point at least `m` metres inside the walls (interior clearance; walls are centred on the outline) */
export function insideInset(o: Outline, x: number, z: number, m: number) {
  if (!inside(o, x, z)) return false;
  for (const [dx, dz] of [[m, 0], [-m, 0], [0, m], [0, -m], [m, m], [m, -m], [-m, m], [-m, -m]]) if (!inside(o, x + dx, z + dz)) return false;
  return true;
}

const segCache = new WeakMap<Outline, Seg[]>();
/**
 * The wall segments, one per metre, walked with the inside on the right (seen from above, +x east, +z south): north
 * walls run east, east walls south, and so on. The walk starts at the north-west-most corner.
 */
export function segments(o: Outline): Seg[] {
  const hit = segCache.get(o);
  if (hit) return hit;
  const cells = cellsOf(o), has = (x: number, z: number) => cells.has(x + ',' + z);
  const next = new Map<string, [number, number, number, number, number, number]>(); // from vertex -> [x0, z0, x1, z1, nx, nz]
  for (const c of cells) {
    const [x, z] = c.split(',').map(Number);
    if (!has(x, z - 1)) next.set(`${x},${z}`, [x, z, x + 1, z, 0, -1]);
    if (!has(x + 1, z)) next.set(`${x + 1},${z}`, [x + 1, z, x + 1, z + 1, 1, 0]);
    if (!has(x, z + 1)) next.set(`${x + 1},${z + 1}`, [x + 1, z + 1, x, z + 1, 0, 1]);
    if (!has(x - 1, z)) next.set(`${x},${z + 1}`, [x, z + 1, x, z, -1, 0]);
  }
  // start: the smallest z, then x, vertex that begins a north wall
  let start = '';
  let bz = Infinity, bx = Infinity;
  for (const [k, e] of next) if (e[5] === -1 && (e[1] < bz || (e[1] === bz && e[0] < bx))) { bz = e[1]; bx = e[0]; start = k; }
  const out: Seg[] = [];
  let k = start;
  for (let guard = 0; guard < 10000; guard++) {
    const e = next.get(k)!;
    const [x0, z0, x1, z1, nx, nz] = e;
    out.push({ i: out.length, key: `${x0},${z0}>${x1},${z1}`, x0, z0, x1, z1, mx: (x0 + x1) / 2, mz: (z0 + z1) / 2, dx: x1 - x0, dz: z1 - z0, nx, nz, corner0: null, corner1: null, side: 0, along: 0, sideLen: 0 });
    k = `${x1},${z1}`;
    if (k === start) break;
  }
  // corners: where the walk turns (cross > 0: a convex corner with the inside on the right)
  const n = out.length;
  for (let i = 0; i < n; i++) {
    const a = out[i], b = out[(i + 1) % n];
    const cross = a.dx * b.dz - a.dz * b.dx;
    const kind = cross === 0 ? null : cross > 0 ? 'convex' : 'concave';
    a.corner1 = kind; b.corner0 = kind;
  }
  // straight runs: a run starts after a corner (the first segment starts at the start corner)
  let side = -1, along = 0;
  for (const s of out) { if (s.corner0 || side < 0) { side++; along = 0; } s.side = side; s.along = along++; }
  for (const s of out) s.sideLen = out.filter((t) => t.side === s.side).length;
  segCache.set(o, out);
  return out;
}
export const perimeterOf = (o: Outline) => segments(o).length;

/** the segment nearest a point (world metres) within `maxD`, or null */
export function nearestSeg(o: Outline, x: number, z: number, maxD = 1.2): Seg | null {
  let best: Seg | null = null, bd = maxD;
  for (const s of segments(o)) {
    // distance to the segment line, clamped to its ends
    const t = Math.max(0, Math.min(1, (x - s.x0) * s.dx + (z - s.z0) * s.dz));
    const d = Math.hypot(x - (s.x0 + s.dx * t), z - (s.z0 + s.dz * t));
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
export const segByKey = (o: Outline, key: string) => segments(o).find((s) => s.key === key) ?? null;
/** a clean copy (save data, merges) */
export const cloneOutline = (o: Outline): Outline => ({ rects: o.rects.map((r) => ({ ...r })), shape: o.shape });
export const describeOutline = (o: Outline) => {
  const b = boundsOf(o);
  return o.shape === 'rect' ? `${b.w} x ${b.d} m` : `${o.shape} ${b.w} x ${b.d} m (${areaOf(o)} m²)`;
};
