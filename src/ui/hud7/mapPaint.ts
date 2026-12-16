// HUD v7 · THE MAP PAINTER (survey remake). The region as a realistic aerial survey drawn in crisp pixels: the
// ground in the colours the world really renders (the planet's palette through the world's albedo calibration,
// src/world/albedo.ts, lifted to a print's exposure), relief-shaded from the north-west in a few hard planar steps
// with valley occlusion, steep ground turning to bare rock, snow on the high flats, thin contours every 4 m (an index
// line every 20 m); water by depth with a wet bank and a shallow lip; forests as lumpy lit tree crowns, each casting a
// shadow to the south-east, in the foliage the trees really have. No dither, no speckle, no rainbow. The landmarks are
// found and named for the map; the fog of war is a calm slate cloud with a stepped soft edge.
//   paintTerrain(region, pal, K) -> { px, marks }      K = art px per metre (2 for the big map, 0.8 for the minimap)
//   paintFog(region, seen, K, prev?) -> Px            the unexplored cloud
import type { Region } from '../../world/region';
import type { Palette } from '../../world/palette';
import { Px, hash, mixHex } from '../kit/px';
import { type MarkKind } from './glyphs';
import { albedo } from '../../world/albedo';
import { BLOCKS } from '../../world/blockTex';

export interface Landmark { kind: MarkKind; x: number; z: number; name: string; key: string; big?: boolean }

export function landmarksOf(R: Region): Landmark[] {
  const out: Landmark[] = [];
  R.falls.forEach((f, i) => out.push({ kind: 'fall', x: f.x, z: f.z, name: 'WATERFALL', key: 'fall' + i }));
  R.springs.forEach((s, i) => out.push({ kind: s.kind === 'geyser' ? 'geyser' : 'spring', x: s.x, z: s.z, name: s.kind === 'geyser' ? 'GEYSER' : s.kind === 'hot' ? 'HOT SPRING' : 'MINERAL SPRING', key: 'spr' + i }));
  R.caves.forEach((c, i) => out.push({ kind: 'cave', x: c.x, z: c.z, name: 'CAVE', key: 'cave' + i }));
  R.passes.forEach((p, i) => out.push({ kind: 'pass', x: p.x, z: p.z, name: 'PASS', key: 'pass' + i }));
  // vents: only the strongest few, spaced out
  const vs = [...R.vents].sort((a, b) => b.k - a.k);
  for (const v of vs) { if (out.filter((o) => o.kind === 'vent').length >= 4) break; if (out.some((o) => o.kind === 'vent' && Math.hypot(o.x - v.x, o.z - v.z) < 18)) continue; out.push({ kind: 'vent', x: v.x, z: v.z, name: 'STEAM VENT', key: 'vent' + out.length }); }
  R.deposits.forEach((d, i) => { if (d.hidden || d.amount <= 0) return; const name = d.kind === 'crystal' ? 'CRYSTAL SEAM' : ((d.ore ?? 'ore') + ' seam').replace(/_/g, ' ').toUpperCase(); out.push({ kind: d.kind === 'crystal' ? 'crystal' : 'ore', x: d.x, z: d.z, name, key: 'dep' + i }); });
  // peaks: the high points of each ridge, at least 22 m apart
  const N = R.N, peaks: { x: number; z: number; h: number }[] = [];
  let lo = 1e9, hi = -1e9; for (let i = 0; i < N * N; i++) { lo = Math.min(lo, R.h[i]); hi = Math.max(hi, R.h[i]); }
  const th = lo + (hi - lo) * 0.62;
  for (let z = 4; z < N - 4; z += 3) for (let x = 4; x < N - 4; x += 3) {
    const h = R.h[z * N + x]; if (h < th) continue;
    let top = true;
    for (let dz = -5; dz <= 5 && top; dz += 1) for (let dx = -5; dx <= 5; dx += 1) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; if (R.h[Z * N + X] > h) { top = false; break; } }
    if (top) peaks.push({ x, z, h });
  }
  peaks.sort((a, b) => b.h - a.h);
  const kept: typeof peaks = [];
  for (const p of peaks) { if (kept.length >= 6) break; if (kept.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 22)) continue; kept.push(p); }
  kept.forEach((p, i) => out.push({ kind: 'peak', x: p.x + 0.5, z: p.z + 0.5, name: `PEAK  ${Math.round(p.h - R.water)} M`, key: 'peak' + i, big: i === 0 }));
  R.lakes.forEach((l, i) => { if ((l.cells ?? l.r * l.r * 3) > 60) out.push({ kind: 'lake', x: l.x, z: l.z, name: l.kind === 'marsh' ? 'MARSH' : l.tarn ? 'TARN' : 'LAKE', key: 'lake' + i }); });
  R.dangers.slice(0, 6).forEach((d, i) => out.push({ kind: 'danger', x: d.x, z: d.z, name: (d.why ?? d.kind).toUpperCase().slice(0, 22), key: 'dng' + i }));
  // one icon per place: drop a mark of the same kind within 12 m of one already kept
  const kept2: Landmark[] = [];
  for (const m of out) if (!kept2.some((q) => q.kind === m.kind && Math.hypot(q.x - m.x, q.z - m.z) < 12)) kept2.push(m);
  return kept2;
}


// ---- colour in linear light (shading is done there, then written back as sRGB)
type V3 = [number, number, number];
const toLin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toS = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
const lin = (c: number): V3 => [toLin((c >> 16) & 255), toLin((c >> 8) & 255), toLin(c & 255)];
const hexOf = (v: V3) => (toS(v[0]) << 16) | (toS(v[1]) << 8) | toS(v[2]);
const mixV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mulV = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
/** a world albedo lifted to the survey print's exposure: the map is read unlit, so it is printed about as bright as
 *  the land looks under a clear noon sky (a soft shoulder keeps pale ground from blowing out) */
const EXPO = 1.6;
const expose = (v: V3): V3 => v.map((x) => { const y = x * EXPO; return y < 0.4 ? y : 0.4 + (y - 0.4) / (1 + (y - 0.4) * 1.8); }) as V3;
function print(c: number, ctx: 'plant' | 'ground' | 'rock'): V3 { return expose(lin(albedo(c, ctx))); }
/** hard planar steps: a value snapped to n levels over [lo, hi] */
const step = (v: number, lo: number, hi: number, n: number) => lo + Math.round(((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (n - 1)) / (n - 1) * (hi - lo);

/** smooth value noise (0..1) and three octaves of it */
function vn(x: number, y: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}
function fbm(x: number, y: number, seed: number) { return vn(x, y, seed) * 0.55 + vn(x * 2.1, y * 2.1, seed + 7) * 0.3 + vn(x * 4.3, y * 4.3, seed + 13) * 0.15; }
/** a separable box blur of a S x S field (radius r, clamped edges) */
function blur(src: Float32Array, S: number, r: number): Float32Array {
  const t = new Float32Array(S * S), o = new Float32Array(S * S), n = 2 * r + 1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let q = -r; q <= r; q++) s += src[y * S + Math.max(0, Math.min(S - 1, x + q))]; t[y * S + x] = s / n; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let q = -r; q <= r; q++) s += t[Math.max(0, Math.min(S - 1, y + q)) * S + x]; o[y * S + x] = s / n; }
  return o;
}

const terrainCache = new Map<string, { px: Px; marks: Landmark[] }>();
/** the region painted at K art px per metre */
export function paintTerrain(R: Region, pal: Palette, K = 2): { px: Px; marks: Landmark[] } {
  const ck = `${R.seed}|${R.biome.key}|${K}`;
  const hit = terrainCache.get(ck); if (hit) return hit;
  const N = R.N, S = Math.round(N * K), p = new Px(S, S);
  // ground materials (region.b) as printed colours
  const G = (c: number) => print(c, 'ground'), Rk = (c: number) => print(c, 'rock');
  const mat: Record<number, V3> = {
    0: G(pal.grass), 1: G(pal.grassDry), 2: G(pal.soil), 3: Rk(pal.rock), 4: G(pal.sand), 5: G(pal.mud), 6: G(pal.clay),
    7: Rk(pal.snow), 8: Rk(pal.basalt), 9: Rk(pal.ore), 10: Rk(pal.crystal), 11: G(mixHex(pal.soil, pal.grass, 0.4)), 12: Rk(mixHex(pal.rock, pal.sand, 0.4)), 13: Rk(pal.basalt),
  };
  // the world's own painted ground, when the terrain has been built: each block's top layers averaged
  const avg = (R as unknown as { groundAvg?: number[] }).groundAvg;
  if (avg) for (const [b, def] of Object.entries(BLOCKS)) { const cs = def.top.map((l) => avg[l]).filter((c) => c !== undefined).map(lin); if (cs.length) mat[Number(b)] = expose(mulV(cs.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]] as V3, [0, 0, 0] as V3), 1 / cs.length)); }
  // the forest floor is in the crowns' shade: litter darker than the open ground's own colour
  mat[11] = mulV(mat[11], 0.62);
  const rock = mat[3], snow = Rk(pal.snow), shallow = mixV(mulV(Rk(pal.water), 0.55), mat[2], 0.25), deep = mulV(Rk(pal.waterDeep), 0.6);
  // heights and water at the print's resolution
  let lo = 1e9, hi = -1e9; for (let i = 0; i < N * N; i++) { lo = Math.min(lo, R.h[i]); hi = Math.max(hi, R.h[i]); }
  const H = new Float32Array(S * S), wet = new Uint8Array(S * S), depth = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const wx = (x + 0.5) / K, wz = (y + 0.5) / K, i = y * S + x, h = R.heightAt(wx, wz);
    H[i] = h; if (R.isWater(wx, wz)) { wet[i] = 1; depth[i] = Math.max(0, R.water - h, (R.riverAt(wx, wz) || 0) - h); }
  }
  const hA = (x: number, y: number) => H[Math.max(0, Math.min(S - 1, y)) * S + Math.max(0, Math.min(S - 1, x))];
  // valley occlusion: how far a point sits below the land round it (about 6 m)
  const Hb = blur(H, S, Math.max(2, Math.round(6 * K)));
  const snowLine = lo + (hi - lo) * 0.8;
  // relief light from the north-west, 42 degrees up
  const Lx = -0.52, Lz = -0.52, Ly = 0.68, flat = Ly;
  const col = new Array<V3>(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, h = H[i];
    // slope in metres per metre (central differences over 1 px = 1/K m)
    const gx = (hA(x + 1, y) - hA(x - 1, y)) * K / 2, gz = (hA(x, y + 1) - hA(x, y - 1)) * K / 2;
    const nl = 1 / Math.hypot(gx, 1, gz), lambert = (-gx * Lx + Ly - gz * Lz) * nl;
    let sh = step(lambert / flat, 0.45, 1.3, 7);
    const occ = Math.max(0, Math.min(1, (Hb[i] - h) / 2.5));
    sh *= 1 - step(occ, 0, 1, 4) * 0.28;
    if (wet[i]) {
      const k = step(Math.min(1, depth[i] / 2.4), 0, 1, 4);
      col[i] = mulV(mixV(shallow, deep, k), 0.92 + 0.08 * sh);
      continue;
    }
    const ci = Math.min(N - 1, Math.floor(y / K)) * N + Math.min(N - 1, Math.floor(x / K));
    let base = mat[R.b[ci]] ?? mat[0];
    const slope = Math.hypot(gx, gz);
    if (slope > 0.9) base = mixV(base, rock, step(Math.min(1, (slope - 0.9) / 0.8), 0, 1, 3));
    if (h > snowLine && slope < 0.9) base = snow;
    // a breath of height: the uplands a touch paler and cooler, the lowlands a touch warmer
    const kh = (h - lo) / Math.max(0.01, hi - lo);
    base = mixV(base, mulV(base, 1.12), step(kh, 0, 1, 4) * 0.6);
    let c = mulV(base, sh);
    // contours: every 4 m, an index line every 20 m
    const c4 = Math.floor(h / 4), r4 = Math.floor(hA(x + 1, y) / 4), d4 = Math.floor(hA(x, y + 1) / 4);
    if (c4 !== r4 || c4 !== d4) { const idx = (c4 !== r4 ? Math.max(c4, r4) : Math.max(c4, d4)) % 5 === 0; c = mulV(c, idx ? 0.78 : 0.88); }
    col[i] = c;
  }
  // the banks: wet dark ground on the land side, a pale shallow lip on the water side
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x, nb = wet[i - 1] + wet[i + 1] + wet[i - S] + wet[i + S];
    if (!wet[i] && nb > 0) col[i] = mulV(col[i], 0.7);
    else if (wet[i] && nb < 4) col[i] = mixV(col[i], mulV(shallow, 1.25), 0.45);
  }
  // FORESTS: tree crowns on a jittered grid where the forest is, each a lumpy dome (its radius wobbles round it)
  // in its species' foliage; crowns are lit from the north-west in hard steps, and cast a shadow to the south-east
  const fol = (pal.foliage.length ? pal.foliage : [pal.grass]).map((f) => mulV(print(mixHex(f, 0x3e7a34, 0.55), 'plant'), 0.5));
  const sp = Math.max(3, Math.round(2.0 * K)), crownH = new Float32Array(S * S), crownC = new Int32Array(S * S).fill(-1);
  const crowns: { x: number; y: number; r: number; c: V3; a: number }[] = [];
  for (let y = 0; y < S; y += sp) for (let x = 0; x < S; x += sp) {
    const jx = x + Math.floor(hash(x, y, 11) * sp), jy = y + Math.floor(hash(x, y, 12) * sp);
    if (jx >= S || jy >= S || wet[jy * S + jx]) continue;
    const ci = Math.min(N - 1, Math.floor(jy / K)) * N + Math.min(N - 1, Math.floor(jx / K)), f = R.forest[ci] ?? 0;
    if (f < 0.22 || hash(jx, jy, 13) > f * 1.8) continue;
    // species by stand (one foliage per ~9 m patch), a little lighter or darker tree by tree
    const base = fol[Math.floor(hash(Math.floor(jx / (9 * K)), Math.floor(jy / (9 * K)), 14) * fol.length)];
    crowns.push({ x: jx, y: jy, r: K * (1.1 + hash(jx, jy, 15) * 0.9), c: mulV(base, 0.9 + hash(jx, jy, 16) * 0.2), a: hash(jx, jy, 17) * 6.28 });
  }
  crowns.forEach((t, n) => {
    const Rm = Math.ceil(t.r * 1.3) + 1;
    for (let dy = -Rm; dy <= Rm; dy++) for (let dx = -Rm; dx <= Rm; dx++) {
      const X = t.x + dx, Y = t.y + dy; if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
      const ang = Math.atan2(dy, dx), rr = t.r * (1 + 0.16 * Math.sin(ang * 3 + t.a) + 0.08 * Math.sin(ang * 5 - t.a * 1.7));
      const d = Math.hypot(dx, dy) / rr; if (d >= 1) continue;
      const hgt = Math.sqrt(1 - d * d) * t.r + t.r * 0.6;
      const i = Y * S + X; if (hgt > crownH[i]) { crownH[i] = hgt; crownC[i] = n; }
    }
  });
  // cast shadows first (on the ground and on lower crowns), then the crowns over them
  const shx = Math.max(1, Math.round(K * 0.9)), shy = shx;
  const lit = new Float32Array(S * S).fill(1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = x - shx, Y = y - shy; if (X < 0 || Y < 0) continue; const caster = crownH[Y * S + X]; if (caster > 0 && caster > crownH[y * S + x] + K * 0.4) lit[y * S + x] = crownH[y * S + x] > 0 ? 0.72 : 0.6; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, n = crownC[i];
    if (n < 0) { if (lit[i] < 1 && !wet[i]) col[i] = mulV(col[i], lit[i]); continue; }
    const t = crowns[n];
    // the crown's own relief: the dome's slope toward the light, in four hard steps; the gap between two crowns dark
    const hx = (crownC[i + 1] === n ? crownH[i + 1] : crownH[i]) - (crownC[i - 1] === n ? crownH[i - 1] : crownH[i]);
    const hy = (crownC[i + S] === n ? crownH[i + S] : crownH[i]) - (crownC[i - S] === n ? crownH[i - S] : crownH[i]);
    const l = step(0.95 - (hx + hy) * 0.55, 0.55, 1.35, 5);
    const rim = crownC[i - 1] !== n || crownC[i - S] !== n || crownC[i + 1] !== n || crownC[i + S] !== n;
    const edgeDark = rim && (crownC[i + 1] !== n || crownC[i + S] !== n) ? 0.78 : 1;
    col[i] = mulV(t.c, l * lit[i] * edgeDark);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, hexOf(col[y * S + x]));
  const out = { px: p, marks: landmarksOf(R) };
  terrainCache.set(ck, out);
  return out;
}

/**
 * the fog of war: a calm slate cloud over every unseen column (the land's shapes still faintly through it), slow
 * billows lit a step lighter on top, its edge in a few soft hard-edged steps of cover (no dither, no rim)
 */
export function paintFog(R: Region, seen: Uint8Array | null, K = 2): Px {
  const N = R.N, S = Math.round(N * K), p = new Px(S, S);
  if (!seen) return p;
  const m = new Float32Array(N * N), B = 3;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let s = 0, n = 0;
    for (let dz = -B; dz <= B; dz++) for (let dx = -B; dx <= B; dx++) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; s += seen[Z * N + X] ? 1 : 0; n++; }
    m[z * N + x] = s / n;
  }
  const at = (x: number, y: number) => { const wx = Math.max(0, Math.min(N - 1.001, x / K - 0.5)), wz = Math.max(0, Math.min(N - 1.001, y / K - 0.5)); const x0 = Math.floor(wx), z0 = Math.floor(wz), fx = wx - x0, fz = wz - z0; return (m[z0 * N + x0] * (1 - fx) + m[z0 * N + x0 + 1] * fx) * (1 - fz) + (m[(z0 + 1) * N + x0] * (1 - fx) + m[(z0 + 1) * N + x0 + 1] * fx) * fz; };
  const sc = 1 / (30 * K / 2), cs = 1 / (22 * K / 2);
  const TONE = [0x1b2029, 0x232a35, 0x2c3440, 0x37404c];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const f = (1 - at(x, y)) * 1.25 + (fbm(x * sc, y * sc, 31) - 0.5) * 0.5 - 0.3;
    if (f < 0.45) continue;
    // cover in four hard steps from the edge inward
    const a = f < 0.52 ? 120 : f < 0.6 ? 180 : f < 0.7 ? 225 : 245;
    const c = fbm(x * cs, y * cs, 53), up = fbm(x * cs, (y - 2 * K) * cs, 53);
    let t = c > 0.6 ? 2 : c > 0.45 ? 1 : 0;
    if (c > 0.5 && c - up > 0.03) t += 1;
    p.set(x, y, TONE[Math.min(3, t)], a);
  }
  return p;
}
