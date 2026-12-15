// DECO · the dresser: the placing toolkit the room and site rules share. Seeded (the same seed lays the same clutter),
// an occupancy grid at 0.25 m so pieces never overlap and keep-out zones (doors, walkways, work spots, ports) stay
// clear, support surfaces (PH_TOPS: shelf boards, table and cart tops, crate lids) filled edge to edge so shelves look
// full and nothing floats, and tidy wall runs.
//   const D = new Dresser(layer, tag, seed)
//   D.keep(x0, z0, x1, z1) / D.keepDisc(x, z, r)      keep-outs          D.free(x0, z0, x1, z1) / D.take(...)
//   D.put(kind, x, y, z, yaw, o?) -> id               the footprint centre lands on (x, z) whatever the model's origin
//   D.fill(kind, at, top, clearance, picks)           line a support surface with things from `picks`
//   D.pick(list) / D.chance(p) / D.r(a, b)            the seeded choices
import { PH_TOPS } from './ph.gen';
import { kindBox, type DecoLayer, type DecoPut } from './layer';
import { LP_GROUPS, LP_KEYS, type LpGroup } from './lp/index';

export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 1; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
}
const HAVE = new Set(LP_KEYS);
/** the LIMBOPHOBIA keys of some groups, as 'lp:<key>' kinds */
export const lpKinds = (...groups: LpGroup[]) => groups.flatMap((g) => LP_GROUPS[g]).filter((k) => HAVE.has(k)).map((k) => 'lp:' + k);
export const ph = (...ids: string[]) => ids.map((i) => 'ph:' + i);
export const pics = (...names: string[]) => names.map((n) => 'pic:' + n);

/** a placed piece's frame: position, yaw (multiples of a quarter turn for furniture) */
export interface At { x: number; y: number; z: number; ry: number }

export class Dresser {
  readonly rng: Rng;
  private occ = new Set<string>();
  readonly ids: number[] = [];
  constructor(readonly L: DecoLayer, readonly tag: string, seed: number, readonly cell = 0.25) { this.rng = new Rng(seed); }
  r(a = 0, b = 1) { return a + (b - a) * this.rng.next(); }
  chance(p: number) { return this.rng.next() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rng.next() * list.length) % list.length]; }
  /** weighted pick from [item, weight] pairs */
  wpick<T>(list: readonly (readonly [T, number])[]): T { let t = this.r(0, list.reduce((s, q) => s + q[1], 0)); for (const [v, w] of list) { t -= w; if (t <= 0) return v; } return list[list.length - 1][0]; }
  private cells(x0: number, z0: number, x1: number, z1: number, fn: (k: string) => boolean | void) {
    const c = this.cell, e = 1e-4;
    for (let i = Math.floor((x0 + e) / c); i <= Math.floor((x1 - e) / c); i++) for (let j = Math.floor((z0 + e) / c); j <= Math.floor((z1 - e) / c); j++) if (fn(i + ',' + j) === false) return false;
    return true;
  }
  free(x0: number, z0: number, x1: number, z1: number) { return this.cells(x0, z0, x1, z1, (k) => !this.occ.has(k)) !== false; }
  take(x0: number, z0: number, x1: number, z1: number) { this.cells(x0, z0, x1, z1, (k) => { this.occ.add(k); }); }
  keep(x0: number, z0: number, x1: number, z1: number) { this.take(x0, z0, x1, z1); }
  keepDisc(x: number, z: number, r: number) { const c = this.cell; for (let a = x - r; a <= x + r; a += c) for (let b = z - r; b <= z + r; b += c) if (Math.hypot(a - x, b - z) <= r) this.take(a, b, a + 1e-3, b + 1e-3); }
  /** a corridor of width w from (ax, az) to (bx, bz) */
  keepPath(ax: number, az: number, bx: number, bz: number, w: number) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (this.cell * 0.8)));
    for (let i = 0; i <= n; i++) { const t = i / n; this.keepDisc(ax + (bx - ax) * t, az + (bz - az) * t, w / 2); }
  }
  /** the world footprint of a kind at yaw (an axis-aligned box: furniture turns by quarter turns) */
  foot(kind: string, x: number, z: number, ry: number, pad = 0): [number, number, number, number] | null {
    const b = kindBox(kind); if (!b) return null;
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    const hw = (b[0] * c + b[2] * s) / 2 + pad, hd = (b[0] * s + b[2] * c) / 2 + pad;
    return [x - hw, z - hd, x + hw, z + hd];
  }
  /** place a kind with its footprint centre at (x, z), its base at y */
  put(kind: string, x: number, y: number, z: number, ry = 0, o: Partial<DecoPut> = {}): number {
    const b = kindBox(kind), ox = b ? b[3] : 0, oz = b ? b[4] : 0, c = Math.cos(ry), s = Math.sin(ry);
    const id = this.L.add({ kind, x: x - (ox * c + oz * s), y, z: z - (-ox * s + oz * c), ry, tag: this.tag, ...o });
    this.ids.push(id);
    return id;
  }
  /** place on the floor if its footprint is free (and inside `ok`), taking the cells; the id or 0 */
  floor(kind: string, x: number, y: number, z: number, ry = 0, ok?: (x: number, z: number) => boolean, o: Partial<DecoPut> = {}): number {
    const f = this.foot(kind, x, z, ry, 0.02); if (!f) return 0;
    if (!this.free(...f)) return 0;
    if (ok && !(ok(f[0], f[1]) && ok(f[2], f[1]) && ok(f[0], f[3]) && ok(f[2], f[3]))) return 0;
    this.take(...f);
    return this.put(kind, x, y, z, ry, o);
  }
  /** the support surfaces of a placed PH model in world space (its frame `at`) */
  tops(kind: string, at: At): { y: number; x0: number; z0: number; x1: number; z1: number; len: number; dep: number; along: number }[] {
    const t = kind.startsWith('ph:') ? PH_TOPS[kind.slice(3)] : undefined;
    const b = kindBox(kind);
    const list = t ?? (b && kind.startsWith('ph:') && b[1] < 0.95 ? [[b[1], -b[0] / 2 + 0.03, -b[2] / 2 + 0.03, b[0] / 2 - 0.03, b[2] / 2 - 0.03] as [number, number, number, number, number]] : []);
    return list.map(([y, x0, z0, x1, z1]) => ({ y: at.y + y, x0, z0, x1, z1, len: x1 - x0, dep: z1 - z0, along: 0 }));
  }
  /**
   * line a support surface (model space rect of a piece placed at `at`) with things from picks, left to right with
   * small gaps; a thing must fit the depth and the clearance under the next board. Flat things (books, rags,
   * magazines) stack two or three high. `tidy`: shelf order (square to the board); else a little askew.
   */
  fill(at: At, top: { y: number; x0: number; z0: number; x1: number; z1: number }, clearance: number, picks: readonly string[], o: { tidy?: boolean; gap?: [number, number]; o?: Partial<DecoPut>; density?: number; lpS?: number; rows?: boolean } = {}) {
    const dep0 = top.z1 - top.z0;
    // a deep top (a bench, a table) is laid in rows: clusters front and back, not one line
    if (o.rows && dep0 > 0.4) {
      const n = Math.min(3, Math.floor(dep0 / 0.2));
      for (let i = 0; i < n; i++) this.fill(at, { ...top, z0: top.z0 + (dep0 * i) / n, z1: top.z0 + (dep0 * (i + 1)) / n }, clearance, picks, { ...o, rows: false, density: (o.density ?? 1) * (i === 0 ? 1 : 0.8) });
      return;
    }
    // a board deeper than it is long (a display case seen end on) is lined along its depth: turn the frame a quarter
    if (dep0 > (top.x1 - top.x0) * 1.3) { this.fill({ ...at, ry: at.ry + Math.PI / 2 }, { y: top.y, x0: -top.z1, x1: -top.z0, z0: top.x0, z1: top.x1 }, clearance, picks, o); return; }
    const c = Math.cos(at.ry), s = Math.sin(at.ry), dep = dep0;
    const toW = (lx: number, lz: number): [number, number] => [at.x + lx * c + lz * s, at.z - lx * s + lz * c];
    const sc = (k: string) => (k.startsWith('lp:') ? o.lpS ?? 1 : 1);
    // only what fits this board (depth and the clearance under the next): no tries wasted on the rest
    const fits = (k: string, q: number) => { const b = kindBox(k); return !!b && b[1] * q < clearance - 0.025 && Math.min(b[0], b[2]) * q <= dep * 1.02; };
    let fit = picks.filter((k) => fits(k, sc(k)));
    // a low board takes the flat things at their own size rather than standing empty
    if (!fit.length && o.lpS) { fit = picks.filter((k) => k.startsWith('lp:') && fits(k, 1)); o = { ...o, lpS: 1 }; }
    if (!fit.length && !o.tidy) return;
    // a shelf holds four to eight things a board: each thing turned narrow side along the board and sized (a little smaller
    // if need be) so that the board's count fits, under the next board and within its depth
    const len = top.x1 - top.x0;
    let qOf = sc;
    if (o.tidy) {
      const n = Math.max(4, Math.min(8, Math.floor(len / 0.11))), wmax = (len - 0.03) / n - (o.gap ?? [0, 0.05])[1], qs = new Map<string, number>();
      for (const k of picks) {
        const b = kindBox(k); if (!b) continue;
        const q = Math.min(sc(k), wmax / Math.min(b[0], b[2]), (clearance - 0.025) / b[1], (dep * 1.02) / Math.max(b[0], b[2]));
        if (q >= (k.startsWith('lp:') ? 0.85 : 0.7)) qs.set(k, q);
      }
      if (qs.size) { fit = [...qs.keys()]; qOf = (k) => qs.get(k)!; }
    }
    let placed = 0;
    let cur = top.x0 + this.r(0.005, 0.03), miss = 0;
    const [g0, g1] = o.gap ?? [0.006, 0.05];
    while (cur < top.x1 - 0.03 && miss < 14 && !(o.tidy && placed >= 8)) {
      const kind = this.pick(fit), b = kindBox(kind)!, q = qOf(kind);
      let w = b[0] * q, d = b[2] * q, yl = 0;
      if (o.tidy ? w > d && w <= dep * 1.02 : d > w && w < dep * 0.95) { [w, d] = [d, w]; yl = Math.PI / 2; }
      if (d > dep * 1.02 || cur + w > top.x1) { miss++; continue; }
      if (o.density !== undefined && !this.chance(o.density)) { cur += w + this.r(g0, g1); continue; }
      const lz = top.z0 + dep / 2 + (dep - d) / 2 * this.r(-0.7, 0.7) * (o.tidy ? 0.4 : 1);
      const [wx, wz] = toW(cur + w / 2, lz);
      const yaw = at.ry + yl + (this.chance(0.5) ? Math.PI : 0) + (o.tidy ? this.r(-0.04, 0.04) : this.r(-0.25, 0.25));
      const po = q !== 1 ? { ...o.o, s: q } : o.o;
      this.put(kind, wx, top.y, wz, yaw, po); placed++;
      // flat things stack
      const h = b[1] * q;
      if (h < 0.06 && this.chance(0.55)) { const n = 1 + Math.floor(this.r(0, 2.4)); for (let k = 1; k <= n && h * (k + 1) < clearance - 0.03; k++) this.put(kind, wx + this.r(-0.01, 0.01), top.y + h * k, wz + this.r(-0.01, 0.01), yaw + this.r(-0.15, 0.15), po); }
      cur += w + this.r(g0, g1);
      miss = 0;
    }
  }
}
