// SCREENS v8 · the skill tree's LAYOUT and WIRE ROUTER (pure geometry, no DOM).
// Three semantic zoom levels (the cards change their detail instead of being scaled, so the Alagard text and the
// rendered icons stay crisp at every level, the way Dyson Sphere Program's and Frostpunk 2's trees step their detail):
//   0 OVERVIEW  icon sockets only            1 COMPACT  icon, name, state, progress
//   2 DETAIL    big icon, name, state, cost chips with item icons, progress (the default)
// Lanes are horizontal swim lanes (one or two rows each) under a pinned header column; columns are the tree's tiers.
// Wires are ORTHOGONAL and ROUTED: they leave a card on its right edge and enter the next on its left, every edge on
// its own port; vertical runs live in the GUTTERS between columns and horizontal runs that would cross a card live in
// the CHANNELS between rows. Every run in a gutter / channel gets its own track (greedy interval colouring), so no two
// wires ever share a line (they only cross).
import { NODES, NODE, LANES, COLS, type PathNode as UnlockNode } from '../path';

export type LevelId = 0 | 1 | 2;
export interface Level {
  id: LevelId; name: string;
  /** card size, gutter (between columns) and gap (between rows) */
  cw: number; ch: number; gx: number; gy: number;
  /** the icon well (square) and its inset in the card */
  icon: number; pad: number;
  /** a lane's padding above / below its rows, the gap between lanes, the pinned header column width */
  lanePad: number; laneGap: number; headW: number;
  /** spacing of ports on a card edge and of tracks in a gutter / channel */
  port: number; track: number;
}
export const LEVELS: Level[] = [
  { id: 0, name: 'OVERVIEW', cw: 72, ch: 80, gx: 48, gy: 16, icon: 56, pad: 8, lanePad: 16, laneGap: 8, headW: 188, port: 8, track: 6 },
  { id: 1, name: 'COMPACT', cw: 208, ch: 72, gx: 64, gy: 24, icon: 52, pad: 10, lanePad: 16, laneGap: 8, headW: 192, port: 10, track: 7 },
  { id: 2, name: 'DETAIL', cw: 272, ch: 112, gx: 80, gy: 32, icon: 88, pad: 12, lanePad: 20, laneGap: 8, headW: 208, port: 12, track: 8 },
];

/** room above the first lane for the tier numbers */
export const TOP = 32;
export interface NodePos { n: UnlockNode; col: number; gr: number; x: number; y: number; cx: number; cy: number }
export interface Edge { f: string; t: string; pts: [number, number][]; len: number }
export interface Band { id: string; name: string; icon: string; col: number; y0: number; y1: number }
export interface Layout { lv: Level; W: number; H: number; X0: number; nodes: Map<string, NodePos>; edges: Edge[]; bands: Band[] }

const cache = new Map<LevelId, Layout>();
export function layoutTree(id: LevelId): Layout {
  const hit = cache.get(id); if (hit) return hit;
  const lv = LEVELS[id];
  // ---------------------------------------------------------------- rows: each lane one row, two when it has a lower row
  const rowTop: number[] = [], laneRow0 = new Map<string, number>(), laneRows = new Map<string, number>(), bands: Band[] = [];
  let y = TOP;
  // lanes ordered by their first tier (a stable sort): the early lanes sit on top, so the opening view is the busy
  // top-left of the tree rather than empty bands
  const minCol = (id: string) => Math.min(...NODES.filter((n) => n.lane === id).map((n) => n.col), 99);
  for (const L of [...LANES].sort((a, b) => minCol(a.id) - minCol(b.id))) {
    const nodes = NODES.filter((n) => n.lane === L.id); if (!nodes.length) continue;
    const rows = nodes.some((n) => (n.row ?? 0) >= 1) ? 2 : 1;
    const y0 = y; y += lv.lanePad;
    laneRow0.set(L.id, rowTop.length); laneRows.set(L.id, rows);
    for (let r = 0; r < rows; r++) { rowTop.push(y); y += lv.ch + (r < rows - 1 ? lv.gy : 0); }
    y += lv.lanePad;
    bands.push({ id: L.id, name: L.name, icon: L.icon, col: L.col, y0, y1: y });
    y += lv.laneGap;
  }
  const H = y + 12, X0 = lv.headW + Math.round(lv.gx * 0.75), step = lv.cw + lv.gx, W = X0 + COLS * step + 24;
  const colX = (c: number) => X0 + c * step;
  // ---------------------------------------------------------------- nodes
  const nodes = new Map<string, NodePos>(), occ = new Map<string, string>();
  for (const n of NODES) {
    const r0 = laneRow0.get(n.lane); if (r0 === undefined) continue;
    const gr = r0 + Math.min((laneRows.get(n.lane) ?? 1) - 1, n.row ?? 0);
    const x = colX(n.col), yy = rowTop[gr];
    nodes.set(n.id, { n, col: n.col, gr, x, y: yy, cx: x + lv.cw / 2, cy: yy + lv.ch / 2 });
    occ.set(gr + ':' + n.col, n.id);
  }
  // ---------------------------------------------------------------- edges: ports, modes, then tracks
  interface R { f: NodePos; t: NodePos; ys: number; yt: number; mode: 'straight' | 'adj' | 'chan'; g?: number; gS?: number; gT?: number; ch?: number; tg?: number; tS?: number; tT?: number; tc?: number }
  const raw: { f: NodePos; t: NodePos }[] = [];
  for (const t of nodes.values()) for (const r of t.n.needs) { const f = nodes.get(r); if (f) raw.push({ f, t }); }
  // ports: a card's outgoing wires spread down its right edge (sorted by where they go), incoming down its left
  const outs = new Map<string, typeof raw>(), ins = new Map<string, typeof raw>();
  for (const e of raw) { (outs.get(e.f.n.id) ?? outs.set(e.f.n.id, []).get(e.f.n.id)!).push(e); (ins.get(e.t.n.id) ?? ins.set(e.t.n.id, []).get(e.t.n.id)!).push(e); }
  const portY = new Map<object, { ys: number; yt: number }>();
  for (const e of raw) portY.set(e, { ys: 0, yt: 0 });
  // out ports sit on the half-step lattice and in ports on the whole steps, so a wire leaving one card can never share
  // a line with a wire entering the next card on the same row
  for (const [, list] of outs) { list.sort((a, b) => a.t.cy - b.t.cy || a.t.cx - b.t.cx); list.forEach((e, i) => { portY.get(e)!.ys = Math.round(e.f.cy + (i - Math.floor(list.length / 2) + 0.5) * lv.port); }); }
  for (const [, list] of ins) { list.sort((a, b) => a.f.cy - b.f.cy || a.f.cx - b.f.cx); list.forEach((e, i) => { portY.get(e)!.yt = Math.round(e.t.cy + (i - Math.floor(list.length / 2)) * lv.port); }); }
  const rowFree = (gr: number, c0: number, c1: number) => { for (let c = c0; c <= c1; c++) if (occ.has(gr + ':' + c)) return false; return true; };
  // channels: chanY(k) is the middle of the gap above global row k (k = rows: below the last row)
  const chanY = (k: number) => {
    if (k <= 0) return rowTop[0] - lv.lanePad / 2;
    if (k >= rowTop.length) return rowTop[rowTop.length - 1] + lv.ch + lv.lanePad / 2;
    return (rowTop[k - 1] + lv.ch + rowTop[k]) / 2;
  };
  const gutX = (g: number) => colX(g) + lv.cw + lv.gx / 2;
  const routes: R[] = raw.map((e) => {
    const { ys, yt } = portY.get(e)!, f = e.f, t = e.t;
    if (t.col === f.col + 1) return ys === yt ? { f, t, ys, yt, mode: 'straight' } : { f, t, ys, yt, mode: 'adj', g: f.col };
    if (t.col > f.col + 1) {
      if (f.gr === t.gr && rowFree(f.gr, f.col + 1, t.col - 1) && ys === yt) return { f, t, ys, yt, mode: 'straight' };
      if (rowFree(f.gr, f.col + 1, t.col - 1)) return { f, t, ys, yt, mode: 'adj', g: t.col - 1 };
      if (rowFree(t.gr, f.col + 1, t.col - 1)) return { f, t, ys, yt, mode: 'adj', g: f.col };
    }
    // through a channel next to the target's row, on the side the source is on
    const ch = t.gr > f.gr ? t.gr : t.gr < f.gr ? t.gr + 1 : t.gr;
    return { f, t, ys, yt, mode: 'chan', gS: f.col, gT: t.col - 1, ch };
  });
  // tracks: greedy interval colouring per gutter and per channel
  type Seg = { r: R; a: number; b: number; key: 'tg' | 'tS' | 'tT' | 'tc' };
  const gut = new Map<number, Seg[]>(), chan = new Map<number, Seg[]>();
  const push = (m: Map<number, Seg[]>, k: number, s: Seg) => { (m.get(k) ?? m.set(k, []).get(k)!).push(s); };
  for (const r of routes) {
    if (r.mode === 'adj') push(gut, r.g!, { r, a: Math.min(r.ys, r.yt), b: Math.max(r.ys, r.yt), key: 'tg' });
    else if (r.mode === 'chan') {
      const cy = chanY(r.ch!);
      push(gut, r.gS!, { r, a: Math.min(r.ys, cy), b: Math.max(r.ys, cy), key: 'tS' });
      push(gut, r.gT!, { r, a: Math.min(r.yt, cy), b: Math.max(r.yt, cy), key: 'tT' });
      push(chan, r.ch!, { r, a: Math.min(gutX(r.gS!), gutX(r.gT!)), b: Math.max(gutX(r.gS!), gutX(r.gT!)), key: 'tc' });
    }
  }
  const assign = (segs: Seg[], room: number, centre: number) => {
    // longer runs first take the outer tracks; then the lowest free track that does not overlap
    segs.sort((p, q) => p.a - q.a || (q.b - q.a) - (p.b - p.a));
    const ends: number[] = [], idx: number[] = [];
    for (const s of segs) {
      let i = ends.findIndex((e) => e + 6 < s.a);
      if (i < 0) { i = ends.length; ends.push(s.b); } else ends[i] = s.b;
      idx.push(i);
    }
    const n = ends.length, sp = n > 1 ? Math.max(4, Math.min(lv.track, Math.floor(room / (n - 1)))) : 0;
    segs.forEach((s, j) => { (s.r as unknown as Record<string, number>)[s.key] = Math.round(centre + (idx[j] - (n - 1) / 2) * sp); });
  };
  for (const [g, segs] of gut) assign(segs, lv.gx - 20, gutX(g));
  for (const [k, segs] of chan) { const room = k <= 0 || k >= rowTop.length ? lv.lanePad - 6 : rowTop[k] - (rowTop[k - 1] + lv.ch) - 8; assign(segs, Math.max(6, room), chanY(k)); }
  // points
  const edges: Edge[] = routes.map((r) => {
    const xs = r.f.x + lv.cw, xt = r.t.x;
    let pts: [number, number][];
    if (r.mode === 'straight') pts = [[xs, r.ys], [xt, r.yt]];
    else if (r.mode === 'adj') pts = [[xs, r.ys], [r.tg!, r.ys], [r.tg!, r.yt], [xt, r.yt]];
    else pts = [[xs, r.ys], [r.tS!, r.ys], [r.tS!, r.tc!], [r.tT!, r.tc!], [r.tT!, r.yt], [xt, r.yt]];
    const clean: [number, number][] = [];
    for (const p of pts) { const q = clean[clean.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) clean.push([Math.round(p[0]), Math.round(p[1])]); }
    let len = 0; for (let i = 1; i < clean.length; i++) len += Math.abs(clean[i][0] - clean[i - 1][0]) + Math.abs(clean[i][1] - clean[i - 1][1]);
    return { f: r.f.n.id, t: r.t.n.id, pts: clean, len };
  });
  const L: Layout = { lv, W, H, X0, nodes, edges, bands };
  cache.set(id, L);
  return L;
}

/** every prerequisite of a node, all the way down (for the lit path to it) */
export function ancestry(id: string): Set<string> {
  const out = new Set<string>(), st = [id];
  while (st.length) { const k = st.pop()!; for (const r of NODE[k]?.needs ?? []) if (!out.has(r)) { out.add(r); st.push(r); } }
  return out;
}
/** the nodes that grow from this one */
export function children(id: string): string[] { return NODES.filter((n) => n.needs.includes(id)).map((n) => n.id); }
