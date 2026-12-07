// Colourise a creature's zone/tone map (types.ts PAINT) with one design's colours: each zone takes a palette ramp and a
// base step (the design's base, belly, pattern, accent and eye colours; the species' own skin, keratin, nose... from
// the manifest), the tone moves along the ramp, the design's coat pattern recolours the coat texels its bit marks, and
// glow texels take the species' glow colour (manifest zones.glow, else the accent's light end), blended into the hide
// on the halo levels, with the glow level in alpha (the shader's emission strength, lit by fx.glow). The cornea and
// wet noses carry the specular codes the shader reads (253 glassy, 252 moist).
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
    else set(z, (rec.zones[name] as [RampName, number]) ?? DEF[name] ?? ['stone', 3]);
  }
  return { ramp, step };
}

/** the design's colour map from the species' paint map; `src` RGBA bytes (row 0 at the top), into `out` */
export function colourise(d: Design, rec: CreatureRec, src: Uint8ClampedArray, out: Uint8Array, zt = zoneTable(d, rec), patOn = true) {
  const bit = patOn && d.pattern !== 'plain' ? 1 << PATTERN_BITS.indexOf(d.pattern as never) : 0;
  const gz = rec.zones.glow as [RampName, number] | undefined;
  const GR = gz ? RAMPS[gz[0]] ?? zt.ramp[ZONE.accent] : zt.ramp[ZONE.accent], gs = gz ? gz[1] : GR.length - 2;
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    let z = r & 31;
    const g = r >> 5;
    if (z === 0) { out[i] = out[i + 1] = out[i + 2] = 0; out[i + 3] = 255; continue; }
    if (bit && z === ZONE.base && src[i + 2] & bit) z = ZONE.pattern;
    const R = zt.ramp[z] ?? RAMPS.stone, t = (src[i + 1] - 128) >> 4;
    let col = R[Math.max(0, Math.min(R.length - 1, zt.step[z] + t))];
    if (g) {
      // a mark's core takes the glow colour (pearly by day, lit at night); its halo levels blend into the hide
      const gc = GR[Math.max(0, Math.min(GR.length - 1, gs + (g >= 6 ? 1 : 0)))], k = Math.min(1, g / 4);
      col = (Math.round(((col >> 16) & 255) * (1 - k) + ((gc >> 16) & 255) * k) << 16) | (Math.round(((col >> 8) & 255) * (1 - k) + ((gc >> 8) & 255) * k) << 8) | Math.round((col & 255) * (1 - k) + (gc & 255) * k);
    }
    out[i] = (col >> 16) & 255; out[i + 1] = (col >> 8) & 255; out[i + 2] = col & 255;
    // glow texels carry the emission strength (alpha 144..240 for levels 1..7, 192 = 1); the cornea and wet noses the
    // specular codes
    out[i + 3] = g ? Math.min(240, 128 + g * 16) : CORNEA.has(z) ? 253 : z === ZONE.nose ? 252 : 255;
  }
}

export function creatureTexture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  // crisp texels up close; mip-mapped when minified, so a herd at strategy distance reads as its coat, not as
  // shimmering per-texel noise (the shader reads the alpha codes at full resolution)
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  // the map's row 0 is the image's top row: glTF uvs (v down) read it as is
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
