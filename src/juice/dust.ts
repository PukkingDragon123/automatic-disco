// DUST (V9.md 4): the colour of the dust a thing kicks up is the ground's under it - soil off a grassed or leafy
// floor (the turf holds, the earth under it flies), the top itself off sand, gravel, rock, snow or ash - lifted
// toward a pale haze, since airborne dust reads lighter than the ground it came from. From the terrain's own block
// layers (world/blockTex.ts: each layer's mean colour, Terrain.avg), so it is always the palette's.
//   groundDust(g, x, z) -> 0xRRGGBB      the dust colour at a point (cached per block kind)
//   dustRamp(col) -> ramp               five steps dark to light round it, for the kit's pixel dust (placeDust ground)
//   kickDust(g, x, y, z, n, o?)         soft round puffs of that colour (game/fx.ts Fx.dust): o.rx / o.rz is the
//                                       footprint's half sides the dust rolls out from under
import type { Game } from '../game/game';
import { BLOCKS, B } from '../world/blockTex';

const HAZE = 0xdcd2bc;
const VEG = new Set<number>([B.GRASS, B.DRY, B.LITTER, B.MUD]);
const cache = new WeakMap<object, Map<number, number>>();
const mix = (a: number, b: number, k: number) => {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k, gg = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k, bb = (a & 255) + ((b & 255) - (a & 255)) * k;
  return (Math.round(r) << 16) | (Math.round(gg) << 8) | Math.round(bb);
};
const desat = (c: number, k: number) => { const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255, l = r * 0.3 + gg * 0.59 + b * 0.11; return mix(c, (Math.round(l) << 16) | (Math.round(l) << 8) | Math.round(l), k); };

/** the dust colour of the ground at (x, z) */
export function groundDust(g: Game, x: number, z: number): number {
  const R = (g as unknown as { region?: { N: number; b: Uint8Array | number[] } }).region;
  const avg = (g as unknown as { world?: { terrain?: { avg: number[] } } }).world?.terrain?.avg;
  if (!R || !avg) return 0xa89474;
  const N = R.N, b = R.b[Math.max(0, Math.min(N - 1, Math.floor(z))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))];
  let m = cache.get(avg); if (!m) { m = new Map(); cache.set(avg, m); }
  let c = m.get(b);
  if (c === undefined) {
    const d = BLOCKS[b] ?? BLOCKS[B.SOIL], top = avg[d.top[0]] ?? 0xa89474, deep = avg[d.deep] ?? top;
    c = VEG.has(b) ? mix(deep, top, 0.2) : mix(top, avg[d.side] ?? top, 0.2);
    c = mix(desat(c, 0.3), HAZE, 0.22);
    m.set(b, c);
  }
  return c;
}

/** five steps round a dust colour, dark to light (the kit's pixel dust picks its shading from them) */
export function dustRamp(col: number): number[] {
  return [mix(col, 0x14110e, 0.55), mix(col, 0x14110e, 0.3), col, mix(col, HAZE, 0.35), mix(col, 0xf4eee0, 0.55)];
}

/** soft dust puffs at (x, y, z) in the ground's colour (Fx.dust) */
export function kickDust(g: Game, x: number, y: number, z: number, n: number, o: Parameters<Game['fx']['dust']>[5] = {}) {
  g.fx.dust(x, y, z, n, groundDust(g, x, z), o);
}
