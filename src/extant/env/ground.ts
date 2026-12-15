// Hollow River's ground (DESIGN.md 1, 13): nine photographed layers (floodplain grass, moss and turf, damp soil,
// wallow mud, sand bars, gravel and river stones, leaf litter, outcrop rock, boulder rock) blended per pixel.
//   CPU, per 2 m vertex: each layer's weight from the world's own data (slope, height over the nearest water,
//   distance to the river, the forest, wallows, the lake, outcrops) plus the level of the nearest water.
//   GPU, per pixel: macro patches unsettle the weights, the three strongest layers are sampled and blended by their
//   own height maps (pebbles stand out of the sand, grass grows through the soil), a far scale takes over with
//   distance so no tiling shows, detail normals, the rock triplanar where steep; then the land's state: damp and
//   dark by the water and glossy where just uncovered, the dry season's straw, puddles in the mud, caustics under
//   the shallows.
import * as THREE from 'three';
import { clamp01, smooth } from '../../core/rand';
import type { HollowRiver } from '../game/world';
import { GROUND, LAYER, NLAYER, type EnvAssets } from './assets';

/** per layer: tile (m), uv rotation, normal strength, height-blend weight, dry-season tint */
const LAYERS: [number, number, number, number, number][] = [
  [3.4, 0.0, 0.75, 0.32, 1.0],   // grass
  [3.0, 1.1, 0.8, 0.3, 0.55],    // moss and turf
  [3.2, 2.3, 0.85, 0.22, 0.2],   // damp soil
  [3.6, 0.6, 0.6, 0.18, 0.1],    // wallow mud
  [3.8, 1.7, 0.55, 0.22, 0.0],   // sand
  [2.3, 2.9, 1.0, 0.6, 0.0],     // gravel
  [2.6, 0.35, 0.9, 0.42, 0.25],  // leaf litter
  [7.5, 1.4, 1.0, 0.55, 0.0],    // outcrop rock
  [4.6, 2.0, 1.0, 0.55, 0.0],    // boulder rock
];

/** the ground's per-vertex data on the terrain mesh's grid (also read by the scatter of plants) */
export class GroundField {
  /** layer weights, NLAYER per vertex, 0..255 */
  readonly w: Uint8Array;
  /** the nearest water's wet-season level per vertex */
  readonly lvl: Float32Array;
  /** 1 where that water is a wallow (it falls faster) */
  readonly wal: Uint8Array;
  /** damp ground near a waterline 0..1, and where puddles may stand (the trampled ground round wallows, lake mud) */
  readonly damp: Uint8Array; readonly pud: Uint8Array;
  readonly VV: number;
  constructor(readonly W: HollowRiver, readonly S: number, readonly N: number) {
    const VV = (this.VV = N / S + 1), n = VV * VV;
    this.w = new Uint8Array(n * NLAYER); this.lvl = new Float32Array(n); this.wal = new Uint8Array(n); this.damp = new Uint8Array(n); this.pud = new Uint8Array(n);
    const nv = new THREE.Vector3(), t = new Float32Array(NLAYER);
    for (let j = 0; j < VV; j++) for (let i = 0; i < VV; i++) {
      const x = i * S, z = j * S, k = j * VV + i;
      W.normalAt(x, z, nv);
      const near = W.waterNear(x, z);
      this.lvl[k] = near.level; this.wal[k] = near.wallow ? 1 : 0;
      const h = W.height(x, z);
      weights(W, x, z, h, nv.y, near.level, t);
      this.damp[k] = Math.round(smooth(12, 0, shoreDist(W, x, z)) * 255);
      this.pud[k] = Math.round(clamp01(smooth(2.0, 1.05, W.wallowQ(x, z)) + (1 - smooth(1.0, 1.3, W.lakeQ(x, z))) * 0.6 + t[LAYER.mud] * 0.5) * 255);
      for (let l = 0; l < NLAYER; l++) this.w[k * NLAYER + l] = Math.round(t[l] * 255);
    }
  }
  /** a layer's weight at (x, z), 0..1 (bilinear) */
  at(x: number, z: number, layer: number): number {
    const S = this.S, VV = this.VV, fx = Math.min(Math.max(x / S, 0), VV - 1.001), fz = Math.min(Math.max(z / S, 0), VV - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * VV + i) * NLAYER + layer, w = this.w;
    return ((w[k] * (1 - u) + w[k + NLAYER] * u) * (1 - v) + (w[k + VV * NLAYER] * (1 - u) + w[k + (VV + 1) * NLAYER] * u) * v) / 255;
  }
  /** the vertex attributes for the terrain mesh */
  attributes(g: THREE.BufferGeometry) {
    const n = this.VV * this.VV, a0 = new Uint8Array(n * 4), a1 = new Uint8Array(n * 4), a2 = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) {
      const s = k * NLAYER;
      for (let l = 0; l < 4; l++) { a0[k * 4 + l] = this.w[s + l]; a1[k * 4 + l] = this.w[s + 4 + l]; }
      a2[k * 4] = this.w[s + 8]; a2[k * 4 + 1] = this.wal[k] * 255; a2[k * 4 + 2] = this.damp[k]; a2[k * 4 + 3] = this.pud[k];
    }
    g.setAttribute('aW0', new THREE.BufferAttribute(a0, 4, true));
    g.setAttribute('aW1', new THREE.BufferAttribute(a1, 4, true));
    g.setAttribute('aW2', new THREE.BufferAttribute(a2, 4, true));
    g.setAttribute('aLvl', new THREE.BufferAttribute(this.lvl, 1));
  }
}

/** how far (m) a point lies from the nearest waterline, roughly (the river's channel edge, the lake's, a wallow's) */
export function shoreDist(W: HollowRiver, x: number, z: number) {
  let sd = Math.max(0, W.riverDist(x, z) - W.halfW(z) - 2);
  sd = Math.min(sd, Math.max(0, W.lakeQ(x, z) - 1) * Math.min(W.lake.rx, W.lake.rz));
  for (const w of W.wallows) sd = Math.min(sd, Math.max(0, Math.hypot(x - w.x, z - w.z) - w.r));
  return sd;
}

/** the nine weights (normalised) at a point */
function weights(W: HollowRiver, x: number, z: number, h: number, ny: number, lvl: number, out: Float32Array) {
  const nz = W.noise;
  const n1 = nz.n2(x * 0.021 + 3.1, z * 0.021 - 7.7), n2 = nz.n2(x * 0.09 - 11.3, z * 0.09 + 5.2), n3 = nz.n2(x * 0.31 + 2.7, z * 0.31 + 9.4);
  const d = W.riverDist(x, z), hw = W.halfW(z), above = h - lvl, slope = 1 - ny, sd = shoreDist(W, x, z);
  const fk = W.forestK(x, z), wq = W.wallowQ(x, z), oq = W.outcropQ(x, z), lq = W.lakeQ(x, z);
  let fordK = 0, poolK = 0;
  for (const f of W.fords) fordK += Math.exp(-((z - f) ** 2) / 300);
  for (const p of W.pools) poolK += Math.exp(-((z - p) ** 2) / 450);
  let grass = 0, moss = 0, soil = 0, mud = 0, sand = 0, gravel = 0, litter = 0, outc = 0, rock = 0;
  const under = smooth(0.02, -0.25, above), damp = smooth(9, 0.5, sd) * (1 - under);
  // the river: gravel and sand bars along its edge (gravel at the fords, sand in the pools' slack water), its bed
  const chan = 1 - smooth(hw + 3, hw + 10 + n2 * 3, d);
  const bar = chan * smooth(0.8 + n3 * 0.2, 0.15, above), gk = clamp01(0.45 + n2 * 0.6 + fordK * 0.5 - poolK * 0.45);
  gravel += (bar + chan * under) * gk * 1.2; sand += (bar + chan * under * 0.6) * (1 - gk); soil += chan * under * poolK * 0.4;
  // the lake: muddy margins, a sandy beach on part of its shore, silt below
  const lk = 1 - smooth(1.0, 1.35, lq);
  mud += lk * (damp + under) * (0.6 + 0.3 * n2); sand += lk * damp * smooth(-0.2, 0.5, n1) * 0.9; soil += lk * under * 0.5;
  // wallows: the mud bowl and a trampled ring of bare, puddled soil
  const wm = smooth(1.15, 0.85, wq + n3 * 0.08);
  mud += wm * 2.4; soil += smooth(1.9, 1.1, wq) * (1 - wm) * 1.1;
  // the damp lip of any water: a band of mud where there is no bar
  mud += damp * smooth(0.35, 0.05, above) * (1 - bar) * (0.4 + 0.6 * smooth(-0.3, 0.4, n3)) * 0.9 * (1 - lk);
  // the floodplain's turf, moss in the damp and the shade, bare patches (game trails)
  const open = (1 - under) * (1 - fk);
  grass += open * (1.1 + 0.25 * n1) * (1 - bar) * (1 - wm);
  moss += open * damp * 0.45 * smooth(-0.2, 0.5, n2) + (1 - under) * fk * smooth(0.05, 0.55, n2) * 0.5;
  soil += open * smooth(0.62, 0.86, n2 * 0.6 + n1 * 0.4) * 0.55;
  // the forest floor: leaf litter over soil
  litter += (1 - under) * fk * (1.1 + 0.3 * n2); soil += (1 - under) * fk * 0.2;
  // steep ground is rock; outcrops: slabs on top, scree at their feet
  const steep = smooth(0.22, 0.42, slope + n2 * 0.06);
  rock += steep * 2.2;
  const ok = 1 - smooth(0.85, 1.12, oq + n3 * 0.05);
  outc += ok * 1.7 * (1 - steep * 0.5); gravel += smooth(1.45, 1.05, oq) * (1 - ok) * 0.7;
  // the valley walls: thin soil and rock between the trees
  const wall = smooth(170, 280, d);
  soil += wall * 0.2 * (0.6 + 0.4 * n1); rock += wall * smooth(0.25, 0.65, n2) * 0.45;
  out[LAYER.grass] = grass; out[LAYER.moss] = moss; out[LAYER.soil] = soil; out[LAYER.mud] = mud; out[LAYER.sand] = sand;
  out[LAYER.gravel] = gravel; out[LAYER.litter] = litter; out[LAYER.outcrop] = outc; out[LAYER.rock] = rock;
  let s = 0;
  for (let l = 0; l < NLAYER; l++) s += out[l];
  if (s < 1e-4) { out.fill(0); out[LAYER.grass] = 1; return; }
  for (let l = 0; l < NLAYER; l++) out[l] /= s;
}

/** the uniforms the ground shares with the valley (season, water, time, light) */
export interface GroundU {
  uDry: { value: number }; uDrop: { value: number }; uTime: { value: number };
  uSunC: { value: THREE.Color }; uSkyZ: { value: THREE.Color }; uSkyH: { value: THREE.Color };
}

const PARS = /* glsl */`
uniform highp sampler2DArray tGA;
uniform highp sampler2DArray tGN;
uniform sampler2D tMacro, tWat;
uniform vec4 uL[${NLAYER}];
uniform vec4 uLK[${NLAYER}];
uniform float uDry, uDrop, uTime;
uniform vec3 uSunC, uSkyZ, uSkyH;
varying vec4 vW0, vW1, vW2;
varying float vLvl;
varying vec3 vWP, vNg;
/** a layer's uv: rotated and scaled per layer, so no two layers repeat in step */
vec2 gUV(int i, vec2 p) { vec4 l = uL[i]; return mat2(l.x, l.y, -l.y, l.x) * p * l.z; }
/** a layer's detail normal as a world-space tilt (x, z) */
vec2 gTilt(vec4 n, int i) {
  vec2 t = n.rg * 2.0 - 1.0;
  t.y = -t.y;
  vec4 l = uL[i];
  return vec2(l.x * t.x + l.y * t.y, -l.y * t.x + l.x * t.y) * uLK[i].x;
}
`;

// (five texture reads a pixel: the macro noise, and the detail and colour of the two strongest layers)
const MAIN = /* glsl */`
vec2 gTiltW = vec2(0.0);
float gRough = 0.9;
vec3 gEmit = vec3(0.0);
{
  vec2 xz = vWP.xz;
  vec4 M = texture(tMacro, xz * (1.0 / 53.0));
  // macro patches unsettle the smooth vertex blends (turf thins to soil, moss creeps, bars shift)
  float pm = M.b - 0.5;
  vec4 A = vW0 * vec4(1.0 + pm * 1.2, 1.0 - pm * 1.0, 1.0 - pm * 1.4, 1.0);  // grass, moss, soil, mud
  vec4 B = vW1 * vec4(1.0 - pm * 1.0, 1.0 + pm * 1.1, 1.0 + pm * 0.8, 1.0);  // sand, gravel, litter, outcrop
  float C = vW2.x;                                                           // rock
  // the two strongest layers, found with vector compares (no arrays, no loop)
  const vec4 I4 = vec4(0.0, 1.0, 2.0, 3.0), O4 = vec4(1.0);
  float a0 = max(max(max(A.x, A.y), max(A.z, A.w)), max(max(max(B.x, B.y), max(B.z, B.w)), C));
  vec4 eA = step(a0, A), eB = step(a0, B); float eC = step(a0, C);
  float l0 = eC > 0.5 ? 8.0 : dot(eB, O4) > 0.5 ? 4.0 + dot(eB, I4) / dot(eB, O4) : dot(eA, I4) / max(dot(eA, O4), 1.0);
  A -= eA * 9.0; B -= eB * 9.0; C -= eC * 9.0;
  float a1 = max(max(max(A.x, A.y), max(A.z, A.w)), max(max(max(B.x, B.y), max(B.z, B.w)), C));
  eA = step(a1, A); eB = step(a1, B); eC = step(a1, C);
  float l1 = eC > 0.5 ? 8.0 : dot(eB, O4) > 0.5 ? 4.0 + dot(eB, I4) / dot(eB, O4) : dot(eA, I4) / max(dot(eA, O4), 1.0);
  int i0 = int(l0 + 0.5), i1 = int(l1 + 0.5);
  a1 = max(a1, 0.0);
  vec2 uv0 = gUV(i0, xz), uv1 = gUV(i1, xz);
  vec4 n0 = texture(tGN, vec3(uv0, float(i0))), n1 = texture(tGN, vec3(uv1, float(i1)));
  // height blend: the layer standing higher shows through (pebbles out of the sand, grass through the soil)
  float b0 = a0 + n0.b * uLK[i0].y, b1 = a1 + n1.b * uLK[i1].y;
  float t1 = clamp((b1 - b0) / 0.16 + 0.5, 0.0, 1.0) * step(0.01, a1), t0 = 1.0 - t1;
  vec3 alb = texture(tGA, vec3(uv0, float(i0))).rgb * t0 + texture(tGA, vec3(uv1, float(i1))).rgb * t1;
  gTiltW = gTilt(n0, i0) * t0 + gTilt(n1, i1) * t1;
  gRough = uL[i0].w * t0 + uL[i1].w * t1;
  float veg = (i0 == 0 || i0 == 1 ? t0 : i0 == 6 ? t0 * 0.5 : 0.0) + (i1 == 0 || i1 == 1 ? t1 : i1 == 6 ? t1 * 0.5 : 0.0);
  float wMud = (i0 == 3 ? t0 : i0 == 2 ? t0 * 0.6 : 0.0) + (i1 == 3 ? t1 : i1 == 2 ? t1 * 0.6 : 0.0);
  // macro variation: brightness and hue drift, so no two stretches of turf match
  alb *= 0.84 + 0.32 * M.r;
  alb *= mix(vec3(1.0), mix(vec3(0.9, 1.0, 1.06), vec3(1.1, 1.0, 0.8), M.g), 0.3 + 0.5 * veg);
  // the dry season: the turf cures to straw in patches, the moss browns, bare soil pales
  float dk = uLK[i0].z * t0 + uLK[i1].z * t1;
  float dry = clamp(uDry * (0.65 + 0.7 * M.g), 0.0, 1.0) * dk;
  float lum = dot(alb, vec3(0.3, 0.59, 0.11));
  alb = mix(alb, vec3(lum * 1.5, lum * 1.2, lum * 0.62), dry * 0.85);
  // the water's edge: the nearest water's surface now (the dry season lowers it; wallows faster)
  float above = vWP.y - (vLvl - uDrop * mix(1.0, 1.6, vW2.y));
  // the uncovered bed between the wet-season line and the water now: pale and cracked as it dries
  float bed = smoothstep(0.03, -0.12, vWP.y - vLvl) * smoothstep(0.0, 0.3, above) * smoothstep(0.2, 0.8, uDry);
  alb = mix(alb, alb * vec3(1.3, 1.22, 1.1) + 0.006, bed * (0.6 + 0.4 * M.r));
  gRough = mix(gRough, 0.97, bed);
  // damp near the water (darker), wet at its very lip (darker, glossy); under it, wet and a little green
  float uw = smoothstep(0.0, -0.05, above);
  float wet = max(smoothstep(0.12, 0.0, above) * (1.0 - bed * 0.7), uw);
  alb *= 1.0 - vW2.z * 0.22 * (1.0 - uDry * 0.6);
  alb *= mix(vec3(1.0), vec3(0.6, 0.58, 0.54), wet);
  alb = mix(alb, alb * vec3(0.82, 0.95, 0.92), uw);
  gRough = mix(gRough, 0.35, wet);
  vec2 cu = xz * 0.31, cdx = dFdx(cu), cdy = dFdy(cu);
  if (uw > 0.0) {
    // the ripples' caustics playing on the bed
    float dep = max(0.0, -above);
    float c1 = textureGrad(tWat, cu + vec2(uTime * 0.021, uTime * 0.013), cdx, cdy).b, c2 = textureGrad(tWat, cu * 1.37 + vec2(-uTime * 0.017, uTime * 0.019), cdx * 1.37, cdy * 1.37).b;
    gEmit += alb * uSunC * (min(c1, c2) * 1.6 + c1 * c2 * 1.2) * uw * exp(-dep * 1.1) * smoothstep(0.0, 0.12, dep) * 0.8;
  }
  // puddles in the trampled mud round the wallows and by the lake, fewer as the land dries
  float pth = mix(0.62, 0.9, uDry);
  float pud = smoothstep(pth, pth + 0.03, M.a) * smoothstep(0.3, 0.7, wMud) * vW2.w * step(0.0, above);
  if (pud > 0.0) {
    alb *= mix(1.0, 0.35, pud);
    gRough = mix(gRough, 0.06, pud);
    gTiltW *= 1.0 - pud;
    // the sky in the puddles (a top-down view sees mostly the zenith)
    gEmit += mix(uSkyH, uSkyZ, 0.6) * pud * 0.05;
  }
  diffuseColor.rgb = alb;
}
`;

export function groundMaterial(A: EnvAssets, U: GroundU): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const uL = LAYERS.map(([tile, rot], i) => new THREE.Vector4(Math.cos(rot), Math.sin(rot), 1 / tile, Math.max(0.78, GROUND[i]?.rough ?? 0.9)));
  const uLK = LAYERS.map(([, , n, hb, dk]) => new THREE.Vector4(n, hb, dk, 0));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { tGA: { value: A.groundA }, tGN: { value: A.groundN }, tMacro: { value: A.macro }, tWat: { value: A.water }, uL: { value: uL }, uLK: { value: uLK } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aW0, aW1, aW2; attribute float aLvl;\nvarying vec4 vW0, vW1, vW2; varying float vLvl; varying vec3 vWP, vNg;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW0 = aW0; vW1 = aW1; vW2 = aW2; vLvl = aLvl; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vNg = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <map_fragment>', MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `{
  vec3 Ng = normalize(vNg), T = normalize(vec3(1.0, 0.0, 0.0) - Ng * Ng.x), B = normalize(vec3(0.0, 0.0, 1.0) - Ng * Ng.z);
  normal = normalize((viewMatrix * vec4(normalize(Ng + T * gTiltW.x + B * gTiltW.y), 0.0)).xyz);
}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmit;');
  };
  m.customProgramCacheKey = () => 'extant-ground-3';
  return m;
}
