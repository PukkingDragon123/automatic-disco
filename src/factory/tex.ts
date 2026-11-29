// Surfaces of the Corps' machines: one layer per material in a texture array. MODELS v8: every surface comes from the
// MATERIAL LIBRARY (src/gfx/mat, matPixels at HD 2 = 64 px/m): each layer is a 2 m tile (128 texels) holding whole
// repeats of its library material (enamel paint, machined and brushed steel, firebrick, concrete, belt rubber, copper
// pipe, crate planks, tread plate, hazard paint...), so the machines carry the same real-material grain as the rest of
// the world. The geometry's uvs are metres; the shader halves them (labels keep 0..1). Name plates are stencilled on a
// library enamel ground. Alpha below 255 marks lit pixels (lamps, furnace glass, reactor glass): the shader adds them
// as light.
import * as THREE from 'three';
import { Pix, poly, RA } from './paint';
import { text, textW } from '../ui/machine';
import { gbuf, type GFlag } from '../gfx/gbuf';
import { matPixels } from '../gfx/mat';

/** texels per layer side: a 2 m tile at the library's HD x2 density (64 px/m) */
export const TS = 128;
/** label plates are drawn at 64 and scaled up */
const LS = 64;
export const L = {
  OLIVE: 0, GUN: 1, STEEL: 2, HAZARD: 3, GRILLE: 4, BRICK: 5, CONCRETE: 6, BELT: 7, COPPER: 8, GLASS: 9, RUST: 10,
  CREAM: 11, RED: 12, WOOD: 13, LAMP: 14, TEAL: 15, TREAD: 16, COAL: 17, CUORE: 18, MOSS: 19, INK: 20, BRASS: 21,
  /** MODELS v8: clear window glazing (unlit) */
  PANE: 22, LABEL0: 23,
} as const;
/** name plates, in this order, from layer LABEL0 */
export const LABELS = ['CORE UPLINK', 'MINER', 'WATER PUMP', 'EXCAVATOR', 'SMELTER', 'FOUNDRY', 'CONSTRUCTOR', 'ASSEMBLER', 'MANUFACTURER', 'REFINERY',
  'GROW SHED', 'STORAGE', 'SILO', 'BOILER', 'STEAM GEN.', 'ATOMIC PILE', 'RESEARCH', 'ROBOT WORKS', 'BARRACKS', 'TURRET', 'SPLITTER', 'MERGER', 'LIFT', 'SEED DRILL', 'BREEDING PEN', 'SLUICE'];
export const labelLayer = (name: string) => L.LABEL0 + Math.max(0, LABELS.indexOf(name));

const H = (x: number, y: number, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** the library material behind each surface layer (HD 2), with an optional multiply tint */
export const LAYER_MATS: Record<number, { name: string; tint?: number; band?: number }> = {
  [L.OLIVE]: { name: 'enamel_olive' }, [L.GUN]: { name: 'metal_dark' }, [L.STEEL]: { name: 'metal_machined' },
  [L.HAZARD]: { name: 'hv_haz', band: 2 }, [L.GRILLE]: { name: 'v_grille' }, [L.BRICK]: { name: 'p_brick_fire' }, [L.CONCRETE]: { name: 'concrete' },
  [L.BELT]: { name: 'ix_belt' }, [L.COPPER]: { name: 'metal_brushed', tint: 0xe09a6a }, [L.RUST]: { name: 'metal_rusty' }, [L.CREAM]: { name: 'enamel_cream' },
  [L.RED]: { name: 'enamel_red' }, [L.WOOD]: { name: 'wood_crate' }, [L.TREAD]: { name: 'deck_plate' }, [L.COAL]: { name: 'q_rock_dark' },
  [L.CUORE]: { name: 'q_rock' }, [L.MOSS]: { name: 'ec_moss' }, [L.INK]: { name: 'rubber_black' }, [L.BRASS]: { name: 'hv_brass', tint: 0xb89870 }, [L.PANE]: { name: 'glass_dark' },
};
/** a layer filled with whole repeats of a library material (wrapping), optionally tinted; alpha forced opaque */
function libLayer(name: string, tint?: number, band = 0): Pix {
  const p = new Pix(TS, TS), d = p.d;
  let src = matPixels(name, 2);
  // a library BAND painting (hazard tape: dark rows top and bottom) made a continuous field: each edge row takes the
  // pixel one diagonal step inside, so the 45 degree stripes run on across the seam instead of boxing into a checker
  if (band > 0) {
    const w = src.w, h = src.h, out = new Uint8ClampedArray(src.data);
    for (let y = 0; y < h; y++) {
      const k = y < band ? band - y : y >= h - band ? -(y - (h - band - 1)) : 0;
      if (!k) continue;
      for (let x = 0; x < w; x++) { const sx = ((x - k) % w + w) % w, sy = y + k, si = (sy * w + sx) * 4, di = (y * w + x) * 4; for (let c = 0; c < 4; c++) out[di + c] = src.data[si + c]; }
    }
    src = { ...src, data: out };
  }
  const tr = tint !== undefined ? ((tint >> 16) & 255) / 255 : 1, tg = tint !== undefined ? ((tint >> 8) & 255) / 255 : 1, tb = tint !== undefined ? (tint & 255) / 255 : 1;
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const si = ((y % src.h) * src.w + (x % src.w)) * 4, di = (y * TS + x) * 4;
    d[di] = src.data[si] * tr; d[di + 1] = src.data[si + 1] * tg; d[di + 2] = src.data[si + 2] * tb; d[di + 3] = 255;
  }
  return p;
}
/** a lit layer: a library glass tinted toward a glow colour, alpha below 255 where it shines */
function litLayer(name: string, col: number, a0: number, a1: number): Pix {
  const p = new Pix(TS, TS), src = matPixels(name, 2), d = p.d;
  const cr = (col >> 16) & 255, cg = (col >> 8) & 255, cb = col & 255;
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const si = ((y % src.h) * src.w + (x % src.w)) * 4, di = (y * TS + x) * 4;
    const l = (src.data[si] * 0.3 + src.data[si + 1] * 0.55 + src.data[si + 2] * 0.15) / 255;
    const k = 0.55 + l * 0.6;
    d[di] = Math.min(255, cr * k); d[di + 1] = Math.min(255, cg * k); d[di + 2] = Math.min(255, cb * k);
    d[di + 3] = Math.round(a1 + (a0 - a1) * l);
  }
  return p;
}
/** a 64 px plate scaled up 2x into a layer (labels) */
function up2(src: Pix): Pix { const p = new Pix(TS, TS); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const si = ((y >> 1) * LS + (x >> 1)) * 4, di = (y * TS + x) * 4; for (let k = 0; k < 4; k++) p.d[di + k] = src.d[si + k]; } return p; }

function layers(): Pix[] {
  const out: Pix[] = [];
  const S = RA.steel, O = RA.olive;
  for (let k = 0; k < L.LABEL0; k++) {
    if (k === L.GLASS) { out.push(litLayer('glass', RA.glowAmber[3], 160, 70)); continue; }       // furnace porthole, lit
    if (k === L.LAMP) { out.push(litLayer('glass', 0xe4cd98, 110, 40)); continue; }               // lamp lens (status colour)
    if (k === L.TEAL) { out.push(litLayer('glass', RA.glowTeal[2], 170, 90)); continue; }         // reactor glass, lit
    const m = LAYER_MATS[k]; out.push(libLayer(m?.name ?? 'metal_grey', m?.tint, m?.band));
  }
  // name plates: stencilled cream on library olive enamel, a serial and the Corps mark
  const ground = matPixels('enamel_olive', 1);
  LABELS.forEach((name, k) => {
    const p = new Pix(LS, LS);
    for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) { const si = ((y % ground.h) * ground.w + (x % ground.w)) * 4; p.set(x, y, (ground.data[si] * 0.8 << 16) | (ground.data[si + 1] * 0.8 << 8) | (ground.data[si + 2] * 0.8)); }
    for (let i = 0; i < LS; i++) { p.set(i, 0, O[4]); p.set(0, i, O[4]); p.set(i, LS - 1, O[0]); p.set(LS - 1, i, O[0]); }
    const words = name.split(' ');
    let y = 10;
    const lines = words.length > 1 && textW(name) > 56 ? words : [name];
    for (const ln of lines) { const w = textW(ln); text(p, ln, Math.max(2, Math.round((LS - w) / 2)), y, RA.paper[5]); y += 8; }
    p.hl(6, LS - 7, y + 2, RA.paper[3]);
    const ser = `USPC ${57}-${String(100 + k * 7).padStart(3, '0')}`;
    text(p, ser, Math.round((LS - textW(ser)) / 2), y + 6, RA.paper[3]);
    text(p, 'NO.' + (k + 1), Math.round((LS - textW('NO.' + (k + 1))) / 2), y + 14, RA.glowAmber[3]);
    for (const [x, yy] of [[3, 3], [LS - 5, 3], [3, LS - 5], [LS - 5, LS - 5]]) { p.set(x, yy, S[5]); p.set(x + 1, yy + 1, S[1]); }
    out.push(up2(p));
  });
  void H;
  return out;
}

let ARR: THREE.DataArrayTexture | null = null;
export function machineTexture(): THREE.DataArrayTexture {
  if (ARR) return ARR;
  const L2 = layers(), n = L2.length, data = new Uint8Array(TS * TS * 4 * n);
  L2.forEach((p, k) => {
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const si = (y * TS + x) * 4, di = k * TS * TS * 4 + ((TS - 1 - y) * TS + x) * 4;
      data[di] = p.d[si]; data[di + 1] = p.d[si + 1]; data[di + 2] = p.d[si + 2]; data[di + 3] = p.d[si + 3] || 255;
    }
  });
  const t = new THREE.DataArrayTexture(data, TS, TS, n);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  ARR = t;
  return t;
}

/** shared uniforms: time (belt scroll, lamp blink) */
export const MU = { uTime: { value: 0 } };

/**
 * The machine material: Lambert lighting over the texture array. Geometry carries aLayer (texture layer) and
 * aGlow (0 none, 1 lit when working, 2 the status lamp); instances carry aState = (lamp rgb, work 0..1) and aBelt
 * (belt scroll speed for belt layers). Non-instanced meshes (ghost, selection copy) default both to zero.
 */
export function machineMaterial(flag: GFlag | number = 1, opts: { ghost?: boolean } = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ transparent: !!opts.ghost, opacity: opts.ghost ? 0.55 : 1, depthWrite: !opts.ghost });
  const U = { uMach: { value: machineTexture() }, uGhost: { value: new THREE.Color(0x9fb4c2) }, uGhostK: { value: opts.ghost ? 1 : 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, MU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aLayer; attribute float aGlow;
#ifdef USE_INSTANCING
attribute vec4 aState; attribute float aBelt;
#endif
uniform float uTime;
varying vec3 vUvl; varying float vGlow; varying vec4 vState;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec2 tuv = aLayer > ${L.LABEL0}.0 - 0.5 ? uv : uv * 0.5;
#ifdef USE_INSTANCING
vState = aState;
if (abs(aLayer - ${L.BELT}.0) < 0.5) tuv.y -= uTime * aBelt * 0.5;
#else
vState = vec4(0.85, 0.7, 0.35, 0.0);
#endif
vUvl = vec3(tuv, aLayer); vGlow = aGlow;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2DArray uMach; uniform vec3 uGhost; uniform float uGhostK, uTime;
varying vec3 vUvl; varying float vGlow; varying vec4 vState;`)
      .replace('#include <map_fragment>', `vec4 mt = texture(uMach, vUvl, -0.4);
diffuseColor.rgb *= mix(mt.rgb, uGhost * (0.55 + 0.45 * dot(mt.rgb, vec3(0.33))), uGhostK);
float lit = 1.0 - mt.a;
float glowK = vGlow > 1.5 ? 1.0 : vGlow > 0.5 ? vState.a : 0.0;
vec3 glowCol = vGlow > 1.5 ? vState.rgb : mt.rgb;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += glowCol * lit * glowK * 2.2 * (1.0 - uGhostK);`);
  };
  m.customProgramCacheKey = () => 'fac-machine' + (opts.ghost ? '-g' : '');
  return opts.ghost ? gbuf(m, 0) : gbuf(m, flag);
}
