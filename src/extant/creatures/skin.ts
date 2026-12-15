// The hide: the baked albedo, normal and AO/roughness/glow maps on a standard material, with what changes per animal at
// runtime layered on in the shader: the genome's palette (recoloured through the baked layer masks), the display skin
// flushing, a glowing throat sac, wet skin after a swim, the pale young and the scarred old, genome-sized parts
// (crest, quills, horns... grown about their anchors), and the carcass: torn craters and regions stripped to the bone.
import * as THREE from 'three';
import { GORE_NOISE } from '../../gore/wounds';
import { BLOOD } from '../../gore/fluids';
import { inkless } from '../game/look';
import type { Tex } from './assets';
import { NB } from './rig';

export const MAXCR = 16;
/** genome part genes in sim/genome.ts PARTS order (index + 1 = the baked aGene) */
export const GENES = ['crest', 'sickle', 'feathers', 'horns', 'plates', 'club', 'frill', 'membranes', 'sail', 'tusks', 'jaws'] as const;

/** uniforms one body shares across its meshes */
export function bodyUniforms() {
  return {
    uFlush: { value: 0 }, uGlow: { value: 0 }, uGlowCol: { value: new THREE.Color(1, 0.45, 0.12) }, uElder: { value: 0 }, uYoung: { value: 0 }, uWet: { value: 0 },
    uCr: { value: Array.from({ length: MAXCR }, () => new THREE.Vector4()) }, uNCr: { value: 0 },
    uFlay: { value: new Array(8).fill(0) }, uGene: { value: new Array(12).fill(1) },
    uBoneA: { value: Array.from({ length: NB }, () => new THREE.Vector3()) }, uBoneB: { value: Array.from({ length: NB }, () => new THREE.Vector3()) },
    uGFlesh: { value: new THREE.Color(BLOOD.flesh) }, uGFat: { value: new THREE.Color(BLOOD.fat) }, uGFascia: { value: new THREE.Color(BLOOD.fascia) },
    uGBone: { value: new THREE.Color(BLOOD.bone) }, uGWet: { value: new THREE.Color(BLOOD.wet) },
  };
}
export type BodyU = ReturnType<typeof bodyUniforms>;

const V_DECL = /* glsl */`
attribute vec3 aAnchor; attribute float aGene;
uniform float uGene[12];`;
const V_GENE = /* glsl */`
if (aGene > 0.5) transformed = aAnchor + (transformed - aAnchor) * uGene[int(aGene + 0.5)];`;

const VERT_DECL = V_DECL + /* glsl */`
attribute float aReg;
uniform float uFlay[8]; uniform vec3 uBoneA[${NB}]; uniform vec3 uBoneB[${NB}]; uniform vec4 uCr[${MAXCR}]; uniform int uNCr;
varying vec3 vRest; varying float vReg;`;
const VERT_MAIN = V_GENE + /* glsl */`
vRest = transformed; vReg = aReg;
for (int i = 0; i < ${MAXCR}; i++) { if (i >= uNCr) break;
  float d = distance(transformed, uCr[i].xyz);
  transformed -= normal * (1.0 - smoothstep(uCr[i].w * 0.3, uCr[i].w * 1.05, d)) * uCr[i].w * 0.5; }
float exF = uFlay[int(aReg + 0.5)];
if (exF > 0.0) {
  int b = int(skinIndex.x); vec3 A = uBoneA[b], ab = uBoneB[b] - A;
  float t = clamp(dot(transformed - A, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  transformed = mix(transformed, A + ab * t, exF * 0.45); }`;

const FRAG_DECL = /* glsl */`
uniform sampler2D uZ; uniform vec3 uRat[4];
uniform float uFlush, uGlow, uElder, uYoung, uWet; uniform vec3 uGlowCol;
uniform vec4 uCr[${MAXCR}]; uniform int uNCr; uniform float uFlay[8];
uniform vec3 uGFlesh, uGFat, uGFascia, uGBone, uGWet;
varying vec3 vRest; varying float vReg;
${GORE_NOISE}`;
const FRAG_COLOR = /* glsl */`
vec4 exZ = texture2D(uZ, vMapUv);
float exHide = exZ.a;
vec3 exR = mix(uRat[0], uRat[1], exZ.r);
exR = mix(exR, uRat[2], exZ.g);
exR = mix(exR, uRat[3], exZ.b);
diffuseColor.rgb *= mix(vec3(1.0), exR, exHide);
float exDisp = exZ.b * exHide;
diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(1.0), pow(diffuseColor.rgb, vec3(0.85)) * 1.35), exDisp * uFlush);
float exL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(exL), diffuseColor.rgb, 0.8) * 1.12 + 0.02, uYoung * 0.55 * exHide);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(exL) * vec3(1.0, 0.97, 0.93), uElder * 0.18 * exHide);
float exScar = smoothstep(0.972, 0.99, 1.0 - abs(gNoise(vRest * vec3(2.6, 7.0, 2.6)) * 2.0 - 1.0)) * smoothstep(0.5, 0.66, gNoise(vRest * 1.7 + 4.0));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.64, 0.53, 0.48), exScar * uElder * 0.55 * exHide);
diffuseColor.rgb *= mix(1.0, 0.62, uWet * exHide);
float exGore = 0.0, exRim = 0.0;
for (int i = 0; i < ${MAXCR}; i++) { if (i >= uNCr) break;
  float e = gCrater(vRest, uCr[i]);
  exGore = max(exGore, smoothstep(-0.002, 0.004, e));
  exRim = max(exRim, 1.0 - smoothstep(0.0, uCr[i].w * 0.5, -e)); }
float exFl = uFlay[int(vReg + 0.5)];
if (exFl > 0.0) exGore = max(exGore, smoothstep(-0.06, 0.06, exFl * 1.2 - 0.1 - gNoise(vRest * 7.0)));
if (exGore + exRim > 0.0) {
  vec3 fc = gFlesh(vRest, uGFlesh, uGFat, uGFascia, 0.25 + 0.5 * exFl);
  fc = mix(fc, uGBone * (0.75 + 0.3 * gNoise(vRest * 33.0)), smoothstep(0.55, 0.95, exFl) * smoothstep(0.45, 0.7, gNoise(vRest * 5.0 + 9.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, uGWet * (0.7 + 0.4 * gNoise(vRest * 60.0)), exRim * (1.0 - exGore) * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, fc, exGore);
}`;
const FRAG_ROUGH = /* glsl */`
roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.45, uWet * exHide);
roughnessFactor = mix(roughnessFactor, 0.28, max(exGore, exRim * 0.7));`;
const FRAG_NORMAL = /* glsl */`
normal = normalize(mix(normal, nonPerturbedNormal, exGore * 0.85));`;
const FRAG_EMIT = /* glsl */`
totalEmissiveRadiance += uGlowCol * texture2D(roughnessMap, vRoughnessMapUv).b * uGlow + diffuseColor.rgb * exDisp * uFlush * 0.3;`;

const rep = (src: string, key: string, add: string, before = false) => {
  if (!src.includes(key)) throw new Error('[creatures] shader chunk missing: ' + key);
  return src.replace(key, before ? add + '\n' + key : key + '\n' + add);
};

/** the hide material for one donor's atlas; `rat` are the palette ratios (back, belly, pattern, display) */
export function hideMaterial(t: Tex, U: BodyU, rat: THREE.Vector3[]): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: t.c, normalMap: t.n, roughnessMap: t.m, aoMap: t.m, aoMapIntensity: 0.65, roughness: 1, metalness: 0, envMapIntensity: 0.85 });
  const own = { uZ: { value: t.z }, uRat: { value: rat } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = rep(rep(sh.vertexShader, '#include <common>', VERT_DECL), '#include <morphtarget_vertex>', VERT_MAIN);
    let f = rep(sh.fragmentShader, '#include <common>', FRAG_DECL);
    f = rep(f, '#include <map_fragment>', FRAG_COLOR);
    f = rep(f, '#include <roughnessmap_fragment>', FRAG_ROUGH);
    f = rep(f, '#include <normal_fragment_maps>', FRAG_NORMAL);
    f = rep(f, '#include <emissivemap_fragment>', FRAG_EMIT);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'extant-hide-1';
  m.userData.exU = own;
  // ODDWORLD's look: the hide is outlined in ink (G-buffer flag 1); noInk() keeps the flag it finds in __exFlag
  (m as unknown as { __exFlag: number }).__exFlag = 1;
  return inkless(m, 1);
}

/** shadows follow the genome-sized parts (an absent crest casts none) */
export function depthMaterial(U: BodyU): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGene = U.uGene;
    sh.vertexShader = rep(rep(sh.vertexShader, '#include <common>', V_DECL), '#include <morphtarget_vertex>', V_GENE);
  };
  m.customProgramCacheKey = () => 'extant-depth-1';
  return m;
}

const lin = (c: number[]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
/** palette ratios that recolour a donor's baked hide toward a target paint */
export function ratios(from: { back: number[]; belly: number[]; pattern: number[]; display: number[] }, to: typeof from, jitter = 0): THREE.Vector3[] {
  return (['back', 'belly', 'pattern', 'display'] as const).map((k, i) => {
    const a = lin(from[k]), b = lin(to[k]), j = 1 + jitter * (i === 3 ? 0.5 : 1);
    const r = (x: number, y: number) => Math.min(5, Math.max(0.2, (y + 0.004) / (x + 0.004))) * j;
    return new THREE.Vector3(r(a.r, b.r), r(a.g, b.g), r(a.b, b.b));
  });
}
