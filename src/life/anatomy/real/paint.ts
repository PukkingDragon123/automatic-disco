// Colourise a creature's zone/tone map (types.ts PAINT) with one design's colours: each zone takes a palette ramp and a
// base step (the design's base, belly, pattern, accent and eye colours; the species' own skin, keratin, nose... from
// the manifest), the tone moves along the ramp, the design's coat pattern recolours the coat texels its bit marks, and
// glow texels get the shader's glow alpha (lit by fx.glow). Eyes and nose leather are marked wet (the sun's glint).
import * as THREE from 'three';
import { RAMPS, type RampName } from '../../../art/palette';
import { rs } from '../../species/util';
import type { Design } from '../../design';
import { ZONE, PATTERN_BITS, type CreatureRec } from './types';

const DEF: Record<string, [RampName, number]> = {
  skin: ['hide', 2], keratin: ['basalt', 2], sclera: ['hide', 4], pupil: ['ink', 0], mouth: ['flesh', 2], teeth: ['bone', 4],
  inner: ['hide', 3], nose: ['basalt', 1], rim: ['basalt', 1], pad: ['basalt', 2], scar: ['hide', 4], horn: ['bone', 3], dark: ['basalt', 1],
};
const WET = new Set<number>([ZONE.iris, ZONE.pupil, ZONE.sclera, ZONE.nose]);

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
    else if (name === 'iris') set(z, rs(c.eye));
    else set(z, (rec.zones[name] as [RampName, number]) ?? DEF[name] ?? ['stone', 3]);
  }
  return { ramp, step };
}

/** the design's colour map from the species' paint map; `src` RGBA bytes (row 0 at the top), into `out` */
export function colourise(d: Design, rec: CreatureRec, src: Uint8ClampedArray, out: Uint8Array, zt = zoneTable(d, rec), patOn = true) {
  const bit = patOn && d.pattern !== 'plain' ? 1 << PATTERN_BITS.indexOf(d.pattern as never) : 0;
  const glowRamp = zt.ramp[ZONE.accent];
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    let z = r & 31;
    const g = r >> 5;
    if (z === 0) { out[i] = out[i + 1] = out[i + 2] = 0; out[i + 3] = 255; continue; }
    if (bit && z === ZONE.base && src[i + 2] & bit) z = ZONE.pattern;
    const R = zt.ramp[z] ?? RAMPS.stone, t = (src[i + 1] - 128) >> 4;
    let s = zt.step[z] + t;
    if (g) s = Math.max(s, R.length - 2) + (g > 4 ? 1 : 0);
    const col = (g ? glowRamp : R)[Math.max(0, Math.min((g ? glowRamp : R).length - 1, s))];
    out[i] = (col >> 16) & 255; out[i + 1] = (col >> 8) & 255; out[i + 2] = col & 255;
    // glow texels carry the shader's glow alpha (~0.75); eyes and wet noses the specular mark (253)
    out[i + 3] = g ? 191 : WET.has(z) ? 253 : 255;
  }
}

export function creatureTexture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  // the map's row 0 is the image's top row: glTF uvs (v down) read it as is
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
