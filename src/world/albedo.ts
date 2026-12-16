// ALBEDO CALIBRATION (look3). The world's painters draw from the master palette, whose ramps were picked to read as
// colourful pixel art: lit by real daylight they come out too bright and too saturated (neon leaves, orange litter).
// Every texel the land, its growth and its stones are painted with passes through here once, when the texture is
// built (texel for texel, so the pixel art stays exactly as crisp), and lands in a real-world albedo range:
//   foliage   (moss, sage, teal, olive, malachite)     desaturated olive, sage and blue-green, luminance ~0.03..0.24
//   bark/soil (soil, clay, hide, fur, basalt, mud)      grey-browns
//   litter    (rust, ochre, straw, coral on the ground) muted ochre and brown
//   stone     (stone, slate, quartz, snow, iron)        near-neutral greys
//   accents   (flowers, fruit, markers on the plants)   the only saturated colours left, a little calmer
//   glow      (glowTeal, glowAmber, ...)                untouched (they light the night)
// A master-palette colour is classed by its ramp; any other colour by the ramp nearest it. Context decides what a
// ramp means: rust on a plant is a flower, on the ground it is a dead leaf.
//   albedo(hex, ctx) -> hex            calibrateRGBA(data, ctx, from?, to?)  (in place, RGBA bytes, alpha kept)
import { RAMPS, nearestRamp, type RampName } from '../art/palette';

export type AlbedoCtx = 'plant' | 'ground' | 'rock';
/** chroma kept (k), luminance scale (ys), the soft ceiling it rolls into (ymax), and its knee; warm: how far a
 *  green or teal is turned toward a living yellow-green (olive in the shade steps, sunlit yellow-green in the light) */
interface Cal { k: number; ys: number; ymax: number; knee: number; warm?: number }
const FOLIAGE: Cal = { k: 1.02, ys: 0.86, ymax: 0.27, knee: 0.13, warm: 0.8 };
const ALIEN: Cal = { k: 0.5, ys: 0.8, ymax: 0.22, knee: 0.11 };
const BARK: Cal = { k: 0.7, ys: 0.88, ymax: 0.25, knee: 0.12 };
const SOIL: Cal = { k: 0.82, ys: 0.94, ymax: 0.32, knee: 0.17 };
const SAND: Cal = { k: 0.76, ys: 0.9, ymax: 0.38, knee: 0.21 };
const LITTER: Cal = { k: 0.66, ys: 0.82, ymax: 0.25, knee: 0.12 };
const STONE: Cal = { k: 0.72, ys: 0.95, ymax: 0.45, knee: 0.25 };
const ACCENT: Cal = { k: 0.85, ys: 0.9, ymax: 0.5, knee: 0.28 };
const PALE: Cal = { k: 0.7, ys: 0.9, ymax: 0.55, knee: 0.3 };
const MADE: Cal = { k: 0.8, ys: 0.95, ymax: 0.55, knee: 0.3 };
const NONE: Cal = { k: 1, ys: 1, ymax: 9, knee: 9 };

const FOL = new Set<RampName>(['moss', 'sage', 'teal', 'olive', 'malachite', 'ichor']);
const BRN = new Set<RampName>(['soil', 'clay', 'hide', 'fur', 'basalt', 'flesh', 'blood']);
const DRY = new Set<RampName>(['rust', 'ochre', 'straw', 'coral']);
const STN = new Set<RampName>(['stone', 'slate', 'quartz', 'snow', 'iron', 'water', 'sky']);
const PAL = new Set<RampName>(['bone', 'paper']);
const GLW = new Set<string>(['glowTeal', 'glowAmber', 'stampRed', 'ink']);

function classOf(ramp: RampName, ctx: AlbedoCtx): Cal {
  if (GLW.has(ramp)) return NONE;
  if (FOL.has(ramp)) return FOLIAGE;
  if (ramp === 'violet' || ramp === 'plum') return ctx === 'ground' ? LITTER : ALIEN;
  if (BRN.has(ramp)) return ctx === 'plant' ? BARK : SOIL;
  if (ramp === 'sand') return SAND;
  if (DRY.has(ramp)) return ctx === 'plant' ? ACCENT : LITTER;
  if (STN.has(ramp)) return STONE;
  if (PAL.has(ramp)) return PALE;
  if (ramp === 'steel' || ramp === 'brass' || ramp === 'copper' || ramp === 'gold') return MADE;
  // gems and the machine enamels: accents
  return ACCENT;
}

/** every master-palette colour's ramp (the first ramp that holds it) */
const RAMP_OF = new Map<number, RampName>();
for (const k of Object.keys(RAMPS) as RampName[]) for (const c of RAMPS[k]) if (!RAMP_OF.has(c)) RAMP_OF.set(c, k);

const toLin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toSrgb = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));

/** a green or teal (hue 50..210 deg) turned by w toward yellow-green: ~100 deg for the dark steps, ~70 for the light
 *  ones (value and saturation kept), so a world's foliage keeps its spread of hues but none of it reads cyan */
function warmHue(c: number, w: number): number {
  const R = ((c >> 16) & 255) / 255, G = ((c >> 8) & 255) / 255, B = (c & 255) / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  if (d < 1e-3) return c;
  let h = (mx === R ? ((G - B) / d + 6) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60;
  if (h < 50 || h > 210) return c;
  h += (108 - 38 * mx - h) * w;
  const s = d / mx, f = (n: number) => { const k = (n + h / 60) % 6; return mx - mx * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return (Math.round(f(5) * 255) << 16) | (Math.round(f(3) * 255) << 8) | Math.round(f(1) * 255);
}

function apply(c: number, cal: Cal): number {
  if (cal === NONE) return c;
  if (cal.warm) c = warmHue(c, cal.warm);
  let r = toLin((c >> 16) & 255), g = toLin((c >> 8) & 255), b = toLin(c & 255);
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (Y < 1e-5) return c;
  // chroma toward the colour's own grey (linear light: hue kept)
  r = Y + (r - Y) * cal.k; g = Y + (g - Y) * cal.k; b = Y + (b - Y) * cal.k;
  // luminance scaled, then rolled softly into the class's ceiling
  let y = Y * cal.ys;
  if (y > cal.knee) y = cal.knee + (y - cal.knee) / (1 + (y - cal.knee) / (cal.ymax - cal.knee));
  const s = y / Y;
  return (toSrgb(r * s) << 16) | (toSrgb(g * s) << 8) | toSrgb(b * s);
}

const CACHE: Record<AlbedoCtx, Map<number, number>> = { plant: new Map(), ground: new Map(), rock: new Map() };
/** a colour (0xRRGGBB, sRGB) as the world's albedo in this context */
export function albedo(c: number, ctx: AlbedoCtx): number {
  c &= 0xffffff;
  const m = CACHE[ctx];
  let o = m.get(c);
  if (o === undefined) { o = apply(c, classOf(RAMP_OF.get(c) ?? nearestRamp(c), ctx)); m.set(c, o); }
  return o;
}
/** calibrate RGBA bytes in place (texels from..to, alpha untouched; fully clear texels skipped, and with solidOnly the
 *  part-clear ones too: the terrain flags its glowing pixels that way) */
export function calibrateRGBA(d: Uint8Array | Uint8ClampedArray, ctx: AlbedoCtx, from = 0, to = d.length >> 2, solidOnly = false) {
  let last = -1, out = 0;
  for (let i = from; i < to; i++) {
    const j = i * 4;
    if (d[j + 3] === 0 || (solidOnly && d[j + 3] < 255)) continue;
    const c = (d[j] << 16) | (d[j + 1] << 8) | d[j + 2];
    if (c !== last) { last = c; out = albedo(c, ctx); }
    d[j] = (out >> 16) & 255; d[j + 1] = (out >> 8) & 255; d[j + 2] = out & 255;
  }
}
/** calm a tiling texture's fine speckle (terrain): each texel's value is pulled toward the mean of the 5 x 5 texels
 *  round it (wrapping, as the tile repeats) by `k` of its difference; colour and the broad variation stay, the texel
 *  grid stays crisp; part-clear (glowing) texels are left as drawn. RGBA bytes of a w x h tile, in place. */
export function calmTile(d: Uint8Array | Uint8ClampedArray, w: number, h: number, k: number, off = 0) {
  const n = w * h, L = new Float32Array(n);
  for (let i = 0; i < n; i++) { const j = off + i * 4; L[i] = d[j] * 0.2126 + d[j + 1] * 0.7152 + d[j + 2] * 0.0722; }
  // box mean by rows then columns (wrapping)
  const R = 2, tmp = new Float32Array(n), M = new Float32Array(n), inv = 1 / (2 * R + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let q = -R; q <= R; q++) s += L[y * w + ((x + q + w) % w)]; tmp[y * w + x] = s * inv; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let q = -R; q <= R; q++) s += tmp[((y + q + h) % h) * w + x]; M[y * w + x] = s * inv; }
  for (let i = 0; i < n; i++) {
    const j = off + i * 4; if (d[j + 3] < 255) continue;
    const l = L[i], m = M[i], t = m + (l - m) * (1 - k), f = l > 0.5 ? t / l : 1;
    // (a near-black texel is lifted by adding, not scaling)
    if (l > 0.5) { d[j] = Math.min(255, Math.round(d[j] * f)); d[j + 1] = Math.min(255, Math.round(d[j + 1] * f)); d[j + 2] = Math.min(255, Math.round(d[j + 2] * f)); }
    else { const a = Math.round(t - l); d[j] = Math.min(255, d[j] + a); d[j + 1] = Math.min(255, d[j + 1] + a); d[j + 2] = Math.min(255, d[j + 2] + a); }
  }
}
