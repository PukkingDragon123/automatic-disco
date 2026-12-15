// Flora species and their sprite atlas. Each species is grown (plantStyle) into a few variant structures; each is
// drawn as hand-made pixel art at 32 px/m from the master palette (the far LOD) and kept for the 3D mesher. The
// ground cover, seen at the camera's feet, lands on the atlas four times finer (Scale2x twice: 128 texels a metre).
import * as THREE from 'three';
import { PixelCanvas, makeRamp, mixHex, scaleHex, toRGB } from '../limbo/gfx/pixel';
import { Rand, clamp } from '../core/rand';
import type { Palette } from './palette';
import type { BiomeKey } from './region';
import { PAINT as STYLE, ANIM, GROW, FLAT, type Plant } from './plantStyle';
import { paintGround, type GroundSprite } from './groundArt';
import { HERO_FLAT } from './heroArt';
import { RAMPS, type RampName } from '../art/palette';
import { scale2x } from './floraTex';
import { calibrateRGBA, type AlbedoCtx } from './albedo';

export type Arch = 'tuft' | 'reed' | 'fern' | 'shrub' | 'broadleaf' | 'umbrella' | 'palm' | 'weeper' | 'spike' | 'rosette' | 'coral' | 'fungus' | 'bulb' | 'barrel' | 'crystalbloom' | 'lily' | 'eyeflower' | 'fiddle' | 'snaptrap' | 'pitcher' | 'sundew' | 'sail' | 'lure' | 'bloom' | 'crust';
export const PX = 32;

export interface Sprite { u0: number; v0: number; du: number; dv: number; w: number; h: number; /** px */ pw: number; ph: number; ax: number }
export interface PlantSpecies {
  id: number; name: string; arch: Arch;
  /** world height range (m) */
  hmin: number; hmax: number;
  leaf: number; accent: number; trunk: number;
  /** habitat */
  fert: number; wetMin: number; wetMax: number; shore: boolean; water: boolean;
  weight: number; cluster: number;
  /** biomass per plant when eaten / absorbed, regrowth s (from a nub: 5 min for ground cover, 9 for a tree, V9 pacing round 3) */
  food: number; regrow: number; glow: boolean;
  /** blocks movement / casts big shadows */
  tree: boolean;
  /** 0 sway, 1 breathe, 2 bob, 3 shiver, 4 coil */
  anim: number;
  sprites: Sprite[];
  /** per sprite variant: the grown 3D structure it was drawn from (null for the flat-painted kinds) and its height */
  forms?: (Plant | null)[]; heights?: number[];
  /** the master ramp its bioluminescent tissue glows in (Blender families, floraGlb), and a second accent colour */
  glowRamp?: string; accent2?: number;
}

type Painter = (sp: PlantSpecies, h: number, r: Rand, pal: Palette) => PixelCanvas;
const ci = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : Math.round(v));

const PAINT = STYLE as unknown as Record<Arch, Painter>;

// ---------------------------------------------------------------- species generation
const SYL_A = ['vel', 'mor', 'ath', 'sil', 'qua', 'ren', 'dor', 'ixi', 'pha', 'ul', 'zer', 'cly', 'ob', 'tam', 'ny', 'ker', 'lio', 'sap'];
const SYL_B = ['ora', 'ithe', 'ana', 'ulus', 'ia', 'ex', 'opsis', 'ella', 'antha', 'odon', 'aria', 'ium', 'ens', 'ifer'];
export function binomial(r: Rand) {
  const g = r.pick(SYL_A) + r.pick(['', r.pick(SYL_A)]) + r.pick(SYL_B);
  const s = r.pick(SYL_A) + r.pick(SYL_B);
  return g[0].toUpperCase() + g.slice(1) + ' ' + s;
}

interface ArchSpec { arch: Arch; h: [number, number]; fert: number; wet: [number, number]; shore?: boolean; water?: boolean; weight: number; cluster: number; food: number; tree?: boolean }
const ARCHS: ArchSpec[] = [
  { arch: 'tuft', h: [0.3, 0.55], fert: 0.2, wet: [0, 1], weight: 6, cluster: 0.4, food: 4 },
  { arch: 'reed', h: [0.9, 1.5], fert: 0.3, wet: [0.4, 1], shore: true, weight: 2, cluster: 0.8, food: 6 },
  { arch: 'fern', h: [0.8, 1.4], fert: 0.45, wet: [0.45, 1], weight: 3, cluster: 0.6, food: 8 },
  { arch: 'shrub', h: [1.0, 2.0], fert: 0.35, wet: [0.2, 1], weight: 3, cluster: 0.5, food: 14 },
  { arch: 'broadleaf', h: [3.4, 4.8], fert: 0.55, wet: [0.45, 1], weight: 1.2, cluster: 0.85, food: 40, tree: true },
  { arch: 'umbrella', h: [3.6, 5], fert: 0.35, wet: [0.1, 0.65], weight: 0.7, cluster: 0.3, food: 40, tree: true },
  { arch: 'palm', h: [3.4, 4.8], fert: 0.4, wet: [0.35, 1], weight: 0.8, cluster: 0.6, food: 34, tree: true },
  { arch: 'weeper', h: [3.4, 4.6], fert: 0.5, wet: [0.6, 1], shore: true, weight: 0.6, cluster: 0.5, food: 38, tree: true },
  { arch: 'spike', h: [0.9, 1.6], fert: 0.35, wet: [0.2, 0.9], weight: 2.5, cluster: 0.75, food: 7 },
  { arch: 'rosette', h: [0.6, 1.1], fert: 0.15, wet: [0, 0.5], weight: 2, cluster: 0.4, food: 9 },
  { arch: 'coral', h: [0.8, 1.5], fert: 0.3, wet: [0.2, 0.9], weight: 1.6, cluster: 0.6, food: 10 },
  { arch: 'fungus', h: [0.3, 0.8], fert: 0.4, wet: [0.5, 1], weight: 1.5, cluster: 0.85, food: 8 },
  { arch: 'bulb', h: [0.7, 1.2], fert: 0.35, wet: [0.3, 1], weight: 1.4, cluster: 0.6, food: 10 },
  { arch: 'barrel', h: [0.7, 1.6], fert: 0.05, wet: [0, 0.35], weight: 1.4, cluster: 0.3, food: 16 },
  { arch: 'crystalbloom', h: [0.5, 1], fert: 0.05, wet: [0, 1], weight: 0.6, cluster: 0.7, food: 6 },
  { arch: 'lily', h: [0.6, 1], fert: 0, wet: [0, 1], water: true, weight: 1.2, cluster: 0.8, food: 6 },
  { arch: 'eyeflower', h: [0.9, 1.5], fert: 0.3, wet: [0.25, 1], weight: 1.4, cluster: 0.7, food: 9 },
  { arch: 'fiddle', h: [0.8, 1.4], fert: 0.35, wet: [0.4, 1], weight: 1.4, cluster: 0.7, food: 8 },
  { arch: 'snaptrap', h: [0.45, 0.8], fert: 0.3, wet: [0.5, 1], weight: 1.3, cluster: 0.8, food: 6 },
  { arch: 'pitcher', h: [0.6, 1.1], fert: 0.25, wet: [0.55, 1], weight: 1.1, cluster: 0.75, food: 7 },
  { arch: 'sundew', h: [0.2, 0.38], fert: 0.2, wet: [0.6, 1], weight: 1.4, cluster: 0.9, food: 3 },
  { arch: 'sail', h: [1.2, 2.2], fert: 0.2, wet: [0.05, 0.8], weight: 0.9, cluster: 0.5, food: 10 },
  { arch: 'lure', h: [0.8, 1.5], fert: 0.3, wet: [0.3, 1], weight: 1.0, cluster: 0.6, food: 8 },
  { arch: 'bloom', h: [0.5, 1.0], fert: 0.4, wet: [0.2, 0.9], weight: 1.3, cluster: 0.85, food: 6 },
  { arch: 'crust', h: [0.5, 0.8], fert: 0, wet: [0, 1], weight: 0, cluster: 0, food: 2 },
];

const BIOME_ARCH: Partial<Record<BiomeKey, Arch[]>> = {
  desert: ['tuft', 'rosette', 'barrel', 'barrel', 'shrub', 'umbrella', 'spike', 'crystalbloom', 'sail', 'bloom'],
  tundra: ['tuft', 'fern', 'shrub', 'rosette', 'coral', 'fungus', 'weeper', 'broadleaf', 'sundew', 'bloom'],
  crystal: ['tuft', 'crystalbloom', 'crystalbloom', 'coral', 'rosette', 'shrub', 'fungus', 'umbrella', 'sail', 'lure'],
  ashland: ['tuft', 'fungus', 'fungus', 'barrel', 'rosette', 'coral', 'umbrella', 'shrub', 'sail', 'lure'],
  savanna: ['tuft', 'tuft', 'umbrella', 'umbrella', 'shrub', 'spike', 'rosette', 'barrel', 'bulb', 'bloom', 'sail'],
  marsh: ['reed', 'reed', 'lily', 'weeper', 'fern', 'fungus', 'bulb', 'tuft', 'palm', 'fiddle', 'snaptrap', 'pitcher', 'sundew', 'bloom'],
  jungle: ['fern', 'palm', 'palm', 'broadleaf', 'broadleaf', 'bulb', 'coral', 'fungus', 'shrub', 'lily', 'weeper', 'eyeflower', 'pitcher', 'snaptrap', 'lure', 'bloom'],
};
const DEFAULT_ARCH: Arch[] = ['tuft', 'fern', 'shrub', 'broadleaf', 'umbrella', 'palm', 'rosette', 'coral', 'fungus', 'bulb', 'reed', 'lily', 'weeper', 'fiddle', 'bloom', 'snaptrap', 'pitcher', 'lure'];

export function makeFlora(pal: Palette, biome: BiomeKey, seed: number): PlantSpecies[] {
  const r = new Rand(seed ^ 0x5eed);
  const pool = BIOME_ARCH[biome] ?? DEFAULT_ARCH;
  const want = Math.min(pool.length + 3, 15);
  const archs = r.shuffle([...pool, ...r.shuffle([...pool]).slice(0, 3)]).slice(0, want);
  if (!archs.includes('tuft')) archs[0] = 'tuft';
  const out: PlantSpecies[] = [];
  // colours: one harmonious scheme per world (schemeFor): most growth in the dominant foliage hue, some in its
  // secondary, a little in a third; accents (flowers, fruit, caps) from two or three accent ramps; bioluminescence in
  // one glow ramp. Variety comes from value (each species a step lighter or darker) and silhouette, not from dealing
  // every hue at full strength.
  const sc = schemeFor(pal, biome);
  let fi = 0, ai = 0;
  const pickLeaf = (a: Arch) => {
    const k = fi++;
    // the dominant hue carries the land: trees, and the kinds that carpet the ground (ferns, tufts, rosettes, reeds),
    // never take the secondary, or a whole floor turns one loud colour; the secondary is kept for the small alien
    // kinds and the odd feature tree (the weeper), so it reads as an accent among the greens
    const alien = a === 'coral' || a === 'fiddle' || a === 'eyeflower' || a === 'lure' || a === 'sail' || a === 'bloom';
    const carpet = a === 'fern' || a === 'tuft' || a === 'rosette' || a === 'reed' || a === 'spike' || a === 'fungus';
    const pool = alien ? [sc.sec, sc.sec, sc.third] : a === 'weeper' ? [sc.sec, sc.dom] : carpet ? [sc.dom, sc.third, sc.dom] : [sc.dom, sc.dom, sc.third, sc.dom];
    return pool[k % pool.length];
  };
  const nextF = () => RAMPS[sc.dom][3];
  const nextB = () => RAMPS[sc.acc[ai++ % sc.acc.length]][4];
  // look3: only the first two flowering kinds keep a bright bloom; the others carry a leaf-kin accent (their own leaf
  // colour drawn a little toward it), so the accents stay accents and the floor does not turn to confetti
  const FLOWERING = new Set<Arch>(['bloom', 'spike', 'bulb', 'rosette', 'eyeflower', 'lure', 'sundew', 'shrub']);
  let nBright = 0;
  archs.forEach((a, i) => {
    const s = ARCHS.find((x) => x.arch === a)!;
    const glow = a === 'crystalbloom' || a === 'lure' || (a === 'fungus' && r.chance(0.3)) || (a === 'bulb' && r.chance(0.04));
    // flowering kinds often carry their bloom colour into the leaf (coral and magenta shrubs, golden puffballs,
    // red-orange spikes), always rooted in a foliage hue so it reads as a plant rather than paint
    const leafR = pickLeaf(a), tone = r.pick([2, 3, 3, 4]);
    const foliage = RAMPS[leafR][Math.min(RAMPS[leafR].length - 2, tone)], accent = nextB();
    const bright = (FLOWERING.has(a) && nBright < 2) || a === 'fungus' || a === 'crystalbloom' || glow;
    if (bright && FLOWERING.has(a)) nBright++;
    const kin = (c: number) => (bright ? c : mixHex(foliage, c, 0.35));
    out.push({
      id: i, name: binomial(r), arch: a, hmin: s.h[0], hmax: s.h[1],
      leaf: a === 'lily' ? RAMPS[sc.sec][3] : foliage, accent: a === 'fungus' ? r.pick([RAMPS.bone[4], RAMPS[sc.acc[0]][4], accent]) : a === 'crystalbloom' ? pal.crystal : kin(accent), trunk: RAMPS[r.pick(sc.bark)][3],
      glowRamp: i % 2 === 0 ? sc.glow : sc.glow2, accent2: kin(RAMPS[sc.acc2][4]),
      fert: s.fert, wetMin: s.wet[0], wetMax: s.wet[1], shore: !!s.shore, water: !!s.water,
      weight: s.weight, cluster: s.cluster, food: s.food, regrow: s.tree ? 540 : 300, glow, tree: !!s.tree, anim: ANIM[a] ?? 0, sprites: [],
    });
  });
  // mineral-crust algae: placed only round hot springs (flora.ts), never by the normal roll (weight 0)
  { const s = ARCHS.find((x) => x.arch === 'crust')!; out.push({ id: out.length, name: binomial(r), arch: 'crust', hmin: s.h[0], hmax: s.h[1], leaf: 0x7a9a3a, accent: 0xc8782a, trunk: 0xd8d0b8, fert: 0, wetMin: 0, wetMax: 1, shore: false, water: false, weight: 0, cluster: 0, food: s.food, regrow: 90, glow: false, tree: false, anim: 0, sprites: [] }); }
  if (!out.some((p) => p.tree) && biome !== 'desert') {
    const s = ARCHS.find((x) => x.arch === 'broadleaf')!;
    out.push({ id: out.length, name: binomial(r), arch: 'broadleaf', hmin: s.h[0], hmax: s.h[1], leaf: nextF(), accent: nextB(), trunk: RAMPS[sc.bark[0]][3], glowRamp: sc.glow, fert: s.fert, wetMin: s.wet[0], wetMax: s.wet[1], shore: false, water: false, weight: s.weight, cluster: s.cluster, food: s.food, regrow: 240, glow: false, tree: true, anim: 0, sprites: [] });
  }
  return out;
}

/** a world's plant colours: dominant, secondary and third foliage ramps, accent ramps, a second accent, bark ramps and
 *  the glow ramp (master palette names). The planet's palette sets the mood, the biome shifts it. */
export interface FloraScheme { dom: RampName; sec: RampName; third: RampName; acc: RampName[]; acc2: RampName; bark: RampName[]; glow: RampName; glow2: RampName }
const PLANET_SCHEME: Record<string, FloraScheme> = {
  amber: { dom: 'moss', sec: 'sage', third: 'olive', acc: ['coral', 'ochre', 'rust'], acc2: 'ochre', bark: ['fur', 'soil', 'hide'], glow: 'glowTeal', glow2: 'glowTeal' },
  violet: { dom: 'teal', sec: 'violet', third: 'sage', acc: ['ochre', 'coral', 'plum'], acc2: 'straw', bark: ['hide', 'soil', 'basalt'], glow: 'amethyst', glow2: 'glowTeal' },
  cyan: { dom: 'sage', sec: 'teal', third: 'moss', acc: ['ochre', 'rust', 'coral'], acc2: 'straw', bark: ['stone', 'soil', 'fur'], glow: 'glowTeal', glow2: 'glowTeal' },
  crimson: { dom: 'teal', sec: 'olive', third: 'sage', acc: ['rust', 'ochre', 'coral'], acc2: 'ochre', bark: ['hide', 'soil', 'clay'], glow: 'glowAmber', glow2: 'glowAmber' },
  gold: { dom: 'olive', sec: 'sage', third: 'moss', acc: ['rust', 'coral', 'ochre'], acc2: 'straw', bark: ['fur', 'clay', 'soil'], glow: 'glowAmber', glow2: 'glowAmber' },
};
export function schemeFor(pal: Palette, biome: BiomeKey): FloraScheme {
  const b = { ...(PLANET_SCHEME[pal.key] ?? PLANET_SCHEME.amber) };
  // the biome's own light: steppe and desert growth dries toward olive and straw, the jungle deepens and glows more,
  // marsh greens go grey-green, crystal fields cool, ashlands scorch
  if (biome === 'savanna' || biome === 'desert') { b.third = b.dom; b.dom = 'olive'; b.sec = b.sec === 'olive' ? 'straw' : b.sec; }
  else if (biome === 'jungle') { b.third = b.sec; b.sec = b.dom === 'moss' ? 'teal' : 'moss'; }
  else if (biome === 'marsh') { b.third = b.dom; b.dom = 'sage'; b.sec = b.sec === 'sage' ? 'teal' : b.sec; }
  else if (biome === 'tundra' || biome === 'highland') { b.third = b.dom; b.dom = 'sage'; b.sec = 'teal'; }
  else if (biome === 'crystal') { b.dom = 'teal'; b.sec = 'violet'; b.glow = 'amethyst'; }
  else if (biome === 'ashland') { b.dom = 'olive'; b.sec = 'rust'; b.glow = 'glowAmber'; }
  // the night's two glow hues, kept related (species alternate between them): teal and violet under the jungle
  // canopy, teal and green-gold over the marsh, cyan in the meadows, amber on the dry plains (violet in the desert),
  // ice blue up high, violet and blue in the crystal fields
  const GLOW2: Partial<Record<BiomeKey, [RampName, RampName]>> = {
    jungle: ['glowTeal', 'amethyst'], marsh: ['glowTeal', 'malachite'], meadow: ['glowTeal', 'sapphire'],
    savanna: ['glowAmber', 'glowAmber'], desert: ['glowAmber', 'amethyst'], ashland: ['glowAmber', 'glowAmber'],
    tundra: ['sapphire', 'glowTeal'], highland: ['sapphire', 'glowTeal'], crystal: ['amethyst', 'sapphire'],
  };
  const g2 = GLOW2[biome];
  if (g2) [b.glow, b.glow2] = g2;
  return b;
}

// ---------------------------------------------------------------- atlas
export interface FloraAtlas { tex: THREE.DataTexture; size: number; detail: Sprite[]; detailInfo: GroundSprite[] }

/** paint every species' variants (plus ground-cover detail sprites) into one mipmapped atlas */
export function buildFloraAtlas(species: PlantSpecies[], pal: Palette, seed: number, variants = 3, biome?: string): FloraAtlas {
  const S = 2048;
  const data = new Uint8ClampedArray(S * S * 4);
  let sx = 1, sy = 1, rowH = 0;
  /** where a w x h image would go (the next place on the row, else the start of the next row), or null when full */
  const spot = (w: number, h: number) => sx + w + 1 <= S ? (sy + h + 1 <= S ? { x: sx, y: sy, wrap: false } : null) : (sy + rowH + 2 + h + 1 <= S ? { x: 1, y: sy + rowH + 2, wrap: true } : null);
  /** pc on the atlas, after up Scale2x passes while there is room (its size in metres stays the drawing's), its
   *  colours calibrated to real-world albedo (albedo.ts: a plant's, or the ground's for the detail sprites) */
  const place = (pc: PixelCanvas, hm: number, up = 0, ctx: AlbedoCtx = 'plant'): Sprite => {
    let px = new Uint32Array(new Uint8Array(pc.data).buffer), w = pc.w, h = pc.h;
    for (let k = 0; k < up && spot(w * 2, h * 2); k++) { px = scale2x(px, w, h); w *= 2; h *= 2; }
    const at = spot(w, h);
    if (!at) throw new Error('flora atlas full');
    if (at.wrap) { sy = at.y; rowH = 0; }
    sx = at.x;
    const b8 = new Uint8Array(px.buffer);
    calibrateRGBA(b8, ctx);
    for (let y = 0; y < h; y++) data.set(b8.subarray(y * w * 4, (y + 1) * w * 4), ((sy + y) * S + sx) * 4);
    const sp: Sprite = { u0: sx / S, v0: sy / S, du: w / S, dv: h / S, w: pc.w / PX, h: pc.h / PX, pw: w, ph: h, ax: 0.5 };
    sx += w + 2; rowH = Math.max(rowH, h);
    void hm;
    return sp;
  };
  const r = new Rand(seed ^ 0xf10a);
  // tall first: better shelf packing
  const jobs: { sp: PlantSpecies; h: number; r: Rand }[] = [];
  for (const sp of species) for (let v = 0; v < variants; v++) jobs.push({ sp, h: sp.hmin + (sp.hmax - sp.hmin) * (v / Math.max(1, variants - 1)) * r.range(0.85, 1), r: r.fork(sp.id * 31 + v) });
  jobs.sort((a, b) => b.h - a.h);
  for (const j of jobs) {
    const g = GROW[j.sp.arch], sp = j.sp;
    sp.forms ??= []; sp.heights ??= [];
    if (g) { const P = g(sp, j.h, j.r, pal).normalize(); sp.sprites.push(place(P.raster(), j.h)); sp.forms.push(P); }
    else { sp.sprites.push(place((FLAT[sp.arch] ?? HERO_FLAT[sp.arch] ?? PAINT[sp.arch])(sp, j.h, j.r, pal), j.h)); sp.forms.push(null); }
    sp.heights.push(j.h);
  }
  // ground cover: tussocks, clover, flowers, young ferns, mushrooms, sedges, pebbles, litter and twig decals
  const detail: Sprite[] = [], detailInfo: GroundSprite[] = [];
  for (const g of paintGround(pal, seed, biome)) { detail.push(place(g.pc, 0.2, 2, g.kind === 'flower' ? 'plant' : 'ground')); detailInfo.push(g); }
  const tex = new THREE.DataTexture(new Uint8Array(data.buffer), S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.mipmaps = mipChain(new Uint8Array(data.buffer), S);
  tex.generateMipmaps = false;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  return { tex, size: S, detail, detailInfo };
}
function pebbleish(pc: PixelCanvas, K: number[]) { for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) if (!((x === 0 || x === 4) && (y === 0 || y === 2))) pc.set(x, y + 1, K[ci(3 - x * 0.4 - y * 0.6, 1, 4)]); }

/** coverage-preserving mip chain: a coarse texel is opaque if at least half its children are */
function mipChain(base: Uint8Array, S: number) {
  const levels: { data: Uint8Array; width: number; height: number }[] = [{ data: base, width: S, height: S }];
  let src = base, s = S;
  while (s > 1) {
    const d = s >> 1, out = new Uint8Array(d * d * 4);
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let k = 0; k < 4; k++) {
        const i = ((y * 2 + (k >> 1)) * s + x * 2 + (k & 1)) * 4;
        if (src[i + 3] > 0) { r += src[i]; g += src[i + 1]; b += src[i + 2]; n++; }
      }
      const o = (y * d + x) * 4;
      if (n >= 2) { out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255; }
    }
    levels.push({ data: out, width: d, height: d });
    src = out; s = d;
  }
  return levels;
}
void toRGB; void clamp;
