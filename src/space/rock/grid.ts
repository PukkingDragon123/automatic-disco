// The asteroid as a 64 x 64 tile grid (V9 section 3: a top-down ONI-style base carved into the rock). Each tile is
// 2 m square: void (space), rock, ore, ice, carbon, the unminable outer crust, or dug floor. Floor tiles carry air
// (o2: 1 = a full, comfortable atmosphere; freshly dug rock holds none) that diffuses between open neighbours.
// generate(seed) shapes the rock (a noisy disc with a crust rind), seeds the veins and carves the landing cave with an
// ice pocket west of it, an ore vein east, carbon south and the crust a short tunnel north (so a first solar wing is
// reachable). Pure data and maths: no three.js.
export const N = 64;
export const TILE = 2;
export const K = { VOID: 0, ROCK: 1, ORE: 2, ICE: 3, CARBON: 4, CRUST: 5, FLOOR: 6 } as const;
export type Kind = typeof K[keyof typeof K];
export const KIND_NAME = ['VOID', 'ROCK', 'ORE VEIN', 'ICE', 'CARBON SEAM', 'CRUST', 'TUNNEL'];
/** seconds to dig a tile at dig speed 1 */
export const HARD: Record<number, number> = { [K.ROCK]: 5, [K.ORE]: 7, [K.ICE]: 4, [K.CARBON]: 6 };
/** what a dug tile drops */
export const YIELD: Record<number, { mat: 'ore' | 'ice' | 'carbon'; n: number }> = {
  [K.ROCK]: { mat: 'ore', n: 2 }, [K.ORE]: { mat: 'ore', n: 9 }, [K.ICE]: { mat: 'ice', n: 8 }, [K.CARBON]: { mat: 'carbon', n: 7 },
};
export const DIGGABLE = (k: number) => k === K.ROCK || k === K.ORE || k === K.ICE || k === K.CARBON;

export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x: number, y: number, s: number) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x: number, y: number, s: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const h00 = hash2(i, j, s), h10 = hash2(i + 1, j, s), h01 = hash2(i, j + 1, s), h11 = hash2(i + 1, j + 1, s);
  return (h00 * (1 - a) + h10 * a) * (1 - b) + (h01 * (1 - a) + h11 * a) * b;
}
const fbm = (x: number, y: number, s: number) => (vnoise(x, y, s) * 0.6 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.1);

export class Grid {
  readonly kind = new Uint8Array(N * N);
  readonly o2 = new Float32Array(N * N);
  /** 1 = marked for digging */
  readonly mark = new Uint8Array(N * N);
  /** building id standing on the tile (-1 none) */
  readonly occ = new Int32Array(N * N).fill(-1);
  /** room id (-1 none) */
  readonly room = new Int32Array(N * N).fill(-1);
  /** a visual variant per tile (0..255) */
  readonly vari = new Uint8Array(N * N);
  /** bumped on every change the renderer must see */
  version = 0;
  private tmp = new Float32Array(N * N);

  idx(x: number, y: number) { return y * N + x; }
  inb(x: number, y: number) { return x >= 0 && y >= 0 && x < N && y < N; }
  k(x: number, y: number) { return this.inb(x, y) ? this.kind[y * N + x] : K.VOID; }
  isFloor(i: number) { return this.kind[i] === K.FLOOR; }
  /** neighbours (4-way) of a tile index */
  nb4(i: number, out: number[] = []): number[] {
    out.length = 0;
    const x = i % N, y = (i / N) | 0;
    if (x > 0) out.push(i - 1); if (x < N - 1) out.push(i + 1); if (y > 0) out.push(i - N); if (y < N - 1) out.push(i + N);
    return out;
  }
  /** a rock tile shows craggy sides when any neighbour is open (floor or void) */
  exposed(i: number) {
    const x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = this.k(x + dx, y + dy); if (k === K.FLOOR || k === K.VOID) return true; }
    return false;
  }
  /** air diffusion over floor tiles (o2 flows to open neighbours), dt seconds */
  diffuse(dt: number, walk: (i: number) => boolean) {
    const o = this.o2, t = this.tmp, kk = Math.min(0.24, 0.9 * dt);
    t.set(o);
    for (let i = 0; i < N * N; i++) {
      if (this.kind[i] !== K.FLOOR || !walk(i)) continue;
      const x = i % N;
      // east and south neighbours only (each pair once)
      if (x < N - 1) { const j = i + 1; if (this.kind[j] === K.FLOOR && walk(j)) { const f = (o[i] - o[j]) * kk * 0.5; t[i] -= f; t[j] += f; } }
      if (i + N < N * N) { const j = i + N; if (this.kind[j] === K.FLOOR && walk(j)) { const f = (o[i] - o[j]) * kk * 0.5; t[i] -= f; t[j] += f; } }
    }
    o.set(t);
  }
  dig(i: number) { this.kind[i] = K.FLOOR; this.mark[i] = 0; this.o2[i] = 0; this.version++; }
}

export interface GenOut { grid: Grid; cx: number; cy: number }
export function generate(seed: number): GenOut {
  const g = new Grid(), R = rng(seed), s = Math.floor(R() * 1e6);
  const C = N / 2 - 0.5, rad = 28.5;
  // the shape: a noisy disc, the angle noise wrapped so the outline closes
  const shape = (x: number, y: number) => {
    const a = Math.atan2(y - C, x - C), d = Math.hypot(x - C, y - C);
    const w = vnoise(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, s) * 4.2 + vnoise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9, s + 3) * 1.6;
    return d < rad - 4 + w;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = g.idx(x, y);
    if (!shape(x, y)) { g.kind[i] = K.VOID; continue; }
    const fi = fbm(x * 0.16, y * 0.16, s + 11), fo = fbm(x * 0.18, y * 0.18, s + 23), fc = fbm(x * 0.15, y * 0.15, s + 37);
    g.kind[i] = fi > 0.66 ? K.ICE : fo > 0.67 ? K.ORE : fc > 0.68 ? K.CARBON : K.ROCK;
    g.vari[i] = Math.floor(hash2(x, y, s) * 256);
  }
  // the rind: inside tiles touching space become crust, two deep where the noise says
  const crust: number[] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = g.idx(x, y); if (g.kind[i] === K.VOID) continue;
    let edge = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (g.k(x + dx, y + dy) === K.VOID) edge = true;
    if (edge) crust.push(i);
  }
  for (const i of crust) g.kind[i] = K.CRUST;
  // the landing cave: below the north crust at the middle column, 5 tiles of rock between
  let top = 0;
  for (let y = 0; y < N; y++) if (g.kind[g.idx(32, y)] === K.CRUST) { top = y; break; }
  const cx = 32, cy = Math.min(top + 7, 26);
  const put = (x0: number, y0: number, x1: number, y1: number, k: Kind) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.inb(x, y) && g.k(x, y) !== K.VOID && g.k(x, y) !== K.CRUST) g.kind[g.idx(x, y)] = k; };
  put(cx - 8, cy - 1, cx - 4, cy + 1, K.ICE);
  put(cx - 6, cy - 2, cx - 5, cy - 2, K.ICE);
  put(cx + 4, cy - 2, cx + 7, cy, K.ORE);
  put(cx + 5, cy + 1, cx + 6, cy + 2, K.ORE);
  put(cx - 1, cy + 3, cx + 2, cy + 5, K.CARBON);
  // rock (not ice / ore) between the cave and the crust, so the first tunnel north is plain digging
  put(cx - 3, top + 1, cx + 3, cy - 3, K.ROCK);
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 3; x <= cx + 3; x++) { const i = g.idx(x, y); g.kind[i] = K.FLOOR; g.o2[i] = 1; }
  g.version++;
  return { grid: g, cx, cy };
}
