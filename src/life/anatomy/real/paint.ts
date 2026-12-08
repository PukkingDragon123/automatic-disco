// Colourise a creature's zone/tone map (types.ts PAINT) with one design's colours: each zone takes a palette ramp and a
// base step (the design's base, belly, pattern, accent and eye colours; the species' own skin, keratin, nose... from
// the manifest), the tone moves along the ramp, the design's coat pattern recolours the coat texels its bit marks, and
// glow texels take the species' bioluminescent colour (GLOW_OF: one vivid hue per species, as a deep-sea animal's
// photophores are one hue), blended into the hide on the halo levels, with the glow level in alpha (the shader's
// emission strength, lit by fx.glow). The cornea and wet noses carry the specular codes the shader reads (253 glassy,
// 252 moist). The lid margin ('rim') is the face's own coat a step darker, never an ink outline.
// The map's mip chain is built here (creatureTexture), not by the GPU: the alpha codes (glow levels, the cornea's
// and nose's specular codes, the alpha-cut hair) are kept exact per level, and a glowing mark keeps its light at a
// distance (a level's glow is the marks' total light over the texel, not averaged away into the hide), so a herd's
// photophores and lateral lines still read at the strategy camera at night.
import * as THREE from 'three';
import { RAMPS, type RampName } from '../../../art/palette';
import { rs } from '../../species/util';
import type { Design } from '../../design';
import { ZONE, PATTERN_BITS, type CreatureRec } from './types';

const DEF: Record<string, [RampName, number]> = {
  skin: ['hide', 2], keratin: ['basalt', 2], sclera: ['hide', 4], pupil: ['ink', 0], mouth: ['flesh', 2], teeth: ['bone', 4],
  inner: ['hide', 3], nose: ['basalt', 1], rim: ['basalt', 1], pad: ['basalt', 2], scar: ['hide', 4], horn: ['bone', 3], dark: ['basalt', 1],
};
const CORNEA = new Set<number>([ZONE.iris, ZONE.pupil, ZONE.sclera]);

/** bioluminescence: vivid light ramps (dark -> light; cores take the light end, halos the saturated middle) */
export const GLOW_RAMPS = {
  cyan: [0x123a44, 0x1f7488, 0x3cb6d2, 0x86e6f6, 0xd4fbff],
  teal: [0x12403a, 0x1f8068, 0x38c49a, 0x84f0c6, 0xd2fff0],
  blue: [0x162252, 0x2a4c9c, 0x4a84ec, 0x92bcff, 0xdce8ff],
  violet: [0x2c1650, 0x5a2ea0, 0x9c5cf0, 0xcfa0ff, 0xf0e2ff],
  magenta: [0x40123a, 0x8a2478, 0xe04cc0, 0xfc94e4, 0xffdcf6],
  green: [0x143c1c, 0x23803a, 0x4cd068, 0xa0f6a8, 0xe2ffe0],
  lime: [0x2a3c0c, 0x5a8a14, 0x9ad428, 0xd2f670, 0xf4ffd0],
  amber: [0x4a2c0a, 0x9a5e12, 0xf0a02a, 0xffd06c, 0xfff2cc],
  red: [0x4a0e0c, 0x9a2018, 0xf04a30, 0xff9272, 0xffd6c8],
} as const;
export type GlowHue = keyof typeof GLOW_RAMPS;
/** each species' hue (the manifest's glow ramp by name, else the species' own entry here) */
const GLOW_OF: Record<string, GlowHue> = {
  stiltwool: 'cyan', woolpuff: 'violet', mossback: 'green', scaleback: 'magenta', gapejaw: 'amber', knuckler: 'red',
  spiracle: 'amber', lancehorn: 'blue', gallowneck: 'violet', shellhunter: 'red', fanfin: 'teal', gillnewt: 'cyan',
  reedneck: 'lime', ribbon: 'amber', duskwing: 'teal', grovebacker: 'green', mirewalker: 'cyan', cragstrider: 'amber',
  cervid: 'cyan', cervid6: 'teal', suid: 'amber', ursid: 'teal', felid: 'violet', varanid: 'green', testudo: 'amber',
  ankylo: 'teal', ankylo6: 'cyan', frog: 'lime', newt: 'red', theropod: 'magenta',
};
const speciesOf = (rec: CreatureRec) => /([^/]+)\.glb$/.exec(rec.file)?.[1] ?? '';
/** a species' glow ramp */
export function glowRamp(rec: CreatureRec): readonly number[] {
  return GLOW_RAMPS[GLOW_OF[speciesOf(rec)] ?? 'cyan'];
}

export interface ZoneTable { ramp: (readonly number[])[]; step: number[] }

export function zoneTable(d: Design, rec: CreatureRec, over: Partial<Record<keyof typeof ZONE, [RampName, number]>> = {}): ZoneTable {
  const ramp: (readonly number[])[] = [], step: number[] = [];
  const set = (z: number, r: [RampName, number]) => { ramp[z] = RAMPS[r[0]] ?? RAMPS.stone; step[z] = r[1]; };
  const c = d.colors;
  for (const [name, z] of Object.entries(ZONE)) {
    const o = over[name as keyof typeof ZONE];
    if (o) { set(z, o); continue; }
    if (name === 'base') set(z, rs(c.base));
    else if (name === 'belly') set(z, rs(c.belly));
    else if (name === 'pattern') set(z, rs(c.pattern));
    else if (name === 'accent') set(z, rs(c.accent));
    // an 'ink' eye is a real animal's near-black iris: the darkest browns, so its fibres and limbus still read
    else if (name === 'iris') { const e = rs(c.eye); set(z, e[0] === 'ink' ? ['fur', 1] : e); }
    // the lid margin: the face's own coat a step darker (a soft lid line, never an ink ring)
    else if (name === 'rim') { const b = rs(c.base); set(z, [b[0], Math.max(0, b[1] - 1)]); }
    // a black sclera (the dark eye of a fish, frog or horse) is the iris' own hue shaded down, so the eye's edge is a
    // limbus fading out of the iris, never a black ring round it
    else if (name === 'sclera') {
      const sc = rec.zones.sclera as [RampName, number] | undefined, e = rs(c.eye), ir: [RampName, number] = e[0] === 'ink' ? ['fur', 1] : e;
      set(z, !sc || sc[0] === 'basalt' || sc[0] === 'ink' ? [ir[0], Math.max(0, ir[1] - 2)] : sc);
    }
    else set(z, (rec.zones[name] as [RampName, number]) ?? DEF[name] ?? ['stone', 3]);
  }
  return { ramp, step };
}

/** the design's colour map from the species' paint map; `src` RGBA bytes (row 0 at the top), into `out` */
export function colourise(d: Design, rec: CreatureRec, src: Uint8ClampedArray, out: Uint8Array, zt = zoneTable(d, rec), patOn = true) {
  const bit = patOn && d.pattern !== 'plain' ? 1 << PATTERN_BITS.indexOf(d.pattern as never) : 0;
  const GR = glowRamp(rec);
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    let z = r & 31;
    const g = r >> 5;
    if (z === 0) { out[i] = out[i + 1] = out[i + 2] = 0; out[i + 3] = 255; continue; }
    if (bit && z === ZONE.base && src[i + 2] & bit) z = ZONE.pattern;
    const R = zt.ramp[z] ?? RAMPS.stone, t = (src[i + 1] - 128) >> 4;
    let col = R[Math.max(0, Math.min(R.length - 1, zt.step[z] + t))];
    if (g) {
      // a mark's core burns at the glow's light end (pearly by day, white-hot at night under the bloom), the lesser
      // marks the light middle, the halo levels the saturated middle blended into the hide
      const gc = GR[g >= 7 ? 4 : g >= 5 ? 3 : 2], k = Math.min(1, g / 3);
      col = (Math.round(((col >> 16) & 255) * (1 - k) + ((gc >> 16) & 255) * k) << 16) | (Math.round(((col >> 8) & 255) * (1 - k) + ((gc >> 8) & 255) * k) << 8) | Math.round((col & 255) * (1 - k) + (gc & 255) * k);
    }
    out[i] = (col >> 16) & 255; out[i + 1] = (col >> 8) & 255; out[i + 2] = col & 255;
    // glow texels carry the emission strength (alpha 144..224 for levels 1..6, 192 = 1, a core 246 = 1.84); the cornea
    // and wet noses the specular codes
    out[i + 3] = g ? (g >= 7 ? 246 : 128 + g * 16) : CORNEA.has(z) ? 253 : z === ZONE.nose ? 252 : 255;
  }
}

export function creatureTexture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  // crisp texels up close; mip-mapped when minified (the chain built here keeps the alpha codes exact: nearest within
  // a level, so a glow level or the cornea's code is never blended into a neighbour's), so a herd at strategy
  // distance reads as its coat, not as shimmering per-texel noise
  t.magFilter = THREE.NearestFilter;
  t.mipmaps = mipChain(data, w, h) as unknown as ImageData[];
  t.minFilter = THREE.NearestMipmapNearestFilter; t.generateMipmaps = false;
  // the map's row 0 is the image's top row: glTF uvs (v down) read it as is
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

const isGlow = (a: number) => a > 128 && a < 250;
const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
/** the mip chain (level 0 the map itself): each texel of a level is its 2x2 block's colour; the alpha keeps the
 *  codes: a block with glowing texels glows with their summed light (its intensity raised as far as the block's
 *  colour is diluted by the hide round them), a cut-out block is cut when most of it is, the cornea's and nose's
 *  specular codes go to the block when most of it carries them */
function mipChain(d0: Uint8Array, w0: number, h0: number): { data: Uint8Array; width: number; height: number }[] {
  const out = [{ data: d0, width: w0, height: h0 }];
  let src = d0, w = w0, h = h0;
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), dst = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, n = 0, gr = 0, gg = 0, gb = 0, gn = 0, gI = 0, cut = 0, c253 = 0, c252 = 0, tot = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(w - 1, x * 2 + dx), sy = Math.min(h - 1, y * 2 + dy), i = (sy * w + sx) * 4, a = src[i + 3];
        tot++;
        if (a < 128) { cut++; continue; }
        r += src[i]; g += src[i + 1]; b += src[i + 2]; n++;
        if (isGlow(a)) { gr += src[i]; gg += src[i + 1]; gb += src[i + 2]; gn++; gI += (a - 128) / 64; }
        else if (a === 253) c253++; else if (a === 252) c252++;
      }
      const o = (y * nw + x) * 4;
      if (n === 0 || cut * 2 > tot) { dst[o + 3] = 0; if (n) { dst[o] = r / n; dst[o + 1] = g / n; dst[o + 2] = b / n; } continue; }
      r /= n; g /= n; b /= n;
      let a = 255;
      if (gn) {
        gr /= gn; gg /= gn; gb /= gn;
        // the block leans to the glow's colour, and its light is the marks' total over the block, lifted a little at
        // each level (a photophore is a point of light: at the strategy camera it still reads under the bloom, not
        // spread thin over the hide round it)
        r = r * 0.35 + gr * 0.65; g = g * 0.35 + gg * 0.65; b = b * 0.35 + gb * 0.65;
        const k = Math.min(4, lum(gr, gg, gb) / Math.max(12, lum(r, g, b)));
        const I = Math.min(1.85, (gI / tot) * k * 1.5);
        a = Math.max(129, Math.min(246, Math.round(128 + I * 64)));
      } else if (c253 * 2 >= n) a = 253; else if (c252 * 2 >= n) a = 252;
      dst[o] = r; dst[o + 1] = g; dst[o + 2] = b; dst[o + 3] = a;
    }
    out.push({ data: dst, width: nw, height: nh });
    src = dst; w = nw; h = nh;
  }
  return out;
}
