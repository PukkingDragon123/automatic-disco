// GORE · WOUNDS ON THE SCULPTED BODY. A struck creature's own material (each instance has a clone: life/creatureMesh
// makeInstance) is extended in place, the first time it is hurt, with:
//   WOUNDS    up to 6 spots in the creature's rest space (vRest: the same space the sculpt and its paint live in, so a
//             wound rides the skin through every pose): a torn core of raw flesh and fat, a ring of blood-matted coat,
//             runs of blood down the body from it; wet and glinting at first (a GGX lobe from the sun), drying darker
//             over minutes.
//   CUTS      bones whose region is gone (a severed limb, the head, the tail): every fragment skinned mostly to them is
//             discarded, so the body ends where the piece (gore/pieces.ts) begins, along the same interpolated weights.
//   CRATERS   spheres torn out of the body (a gib flew from there): discarded the same way, matching the gib's edge.
//   INSIDE    any back face seen through a cut or a crater is raw, wet flesh instead of painted skin.
// The shadow pass gets the same discards (a per-instance depth material). Programs are shared by every wounded
// creature (one cache key), uniforms are per instance. Rest-space points come from world points through the nearest
// bone (rest rotations are identity in both rig standards, so a bone's local frame is rest space translated).
import * as THREE from 'three';
import type { Creature } from '../game/creature';
import type { Fluid } from './fluids';

export const MAXW = 6, MAXC = 3, BONES4 = 32;

/** the same noise both the body and its pieces use, so a crater's ragged rim matches its gib exactly */
export const GORE_NOISE = /* glsl */`
float gHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x), mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x), mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
/** how far inside a crater (>0 inside): the radius ragged by noise on the rest-space point */
float gCrater(vec3 p, vec4 c) { return c.w * (0.82 + 0.36 * gNoise(p * 26.0)) - distance(p, c.xyz); }
/** raw flesh at a rest-space point: deep red muscle with fascia streaks, fat, darker where it is deep */
vec3 gFlesh(vec3 p, vec3 flesh, vec3 fat, vec3 fascia, float deep) {
  float n = gNoise(p * 40.0), s = gNoise(vec3(p.x * 90.0, p.y * 14.0, p.z * 90.0));
  vec3 c = flesh * (0.6 + 0.6 * n);
  c = mix(c, fascia, smoothstep(0.72, 0.9, s) * 0.5);
  c = mix(c, fat, smoothstep(0.78, 0.95, gNoise(p * 55.0 + 3.1)) * 0.75);
  return c * mix(1.0, 0.35, deep);
}
`;
/** wet glint from the scene's sun on a fragment (Lambert materials: inside the emissive section) */
export const GORE_GLINT = /* glsl */`
#if NUM_DIR_LIGHTS > 0
{
  vec3 gn = normalize(normal), gv = normalize(vViewPosition), gl = directionalLights[0].direction, gh = normalize(gl + gv);
  float a2 = 0.022, nh = max(dot(gn, gh), 0.0), nl = max(dot(gn, gl), 0.0), dd = nh * nh * (a2 - 1.0) + 1.0;
  float Fs = 0.03 + 0.97 * pow(1.0 - max(dot(gv, gh), 0.0), 5.0);
  totalEmissiveRadiance += directionalLights[0].color * (a2 / (3.14159 * dd * dd)) * Fs * nl * 0.2 * gWetK;
}
#endif
`;

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class WoundSkin {
  readonly U = {
    uWound: { value: Array.from({ length: MAXW }, () => new THREE.Vector4(0, -99, 0, 0)) },
    uWoundT: { value: new Float32Array(MAXW) },
    uCrater: { value: Array.from({ length: MAXC }, () => new THREE.Vector4(0, -99, 0, 0)) },
    uCut4: { value: Array.from({ length: BONES4 }, () => new THREE.Vector4()) },
    uGTime: { value: 0 },
    uGFlesh: { value: new THREE.Color() }, uGFat: { value: new THREE.Color() }, uGFascia: { value: new THREE.Color() },
    uGWet: { value: new THREE.Color() }, uGDry: { value: new THREE.Color() },
  };
  private nw = 0; private nc = 0;
  readonly cut = new Set<number>();
  private depth: THREE.MeshDepthMaterial | null = null;
  constructor(readonly c: Creature, readonly f: Fluid) {
    const U = this.U;
    U.uGFlesh.value.setHex(f.flesh); U.uGFat.value.setHex(f.fat); U.uGFascia.value.setHex(f.fascia); U.uGWet.value.setHex(f.wet); U.uGDry.value.setHex(f.dry);
    const mat = c.mesh.material as THREE.MeshLambertMaterial;
    const prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uCut4[${BONES4}];\nvarying float vCut;`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
#ifdef USE_SKINNING
{ ivec4 si = ivec4(skinIndex);
  vCut = uCut4[si.x / 4][si.x % 4] * skinWeight.x + uCut4[si.y / 4][si.y % 4] * skinWeight.y + uCut4[si.z / 4][si.z % 4] * skinWeight.z + uCut4[si.w / 4][si.w % 4] * skinWeight.w; }
#else
vCut = 0.0;
#endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec4 uWound[${MAXW}]; uniform float uWoundT[${MAXW}]; uniform vec4 uCrater[${MAXC}]; uniform float uGTime;
uniform vec3 uGFlesh, uGFat, uGFascia, uGWet, uGDry;
varying float vCut;
float gWetK = 0.0;
${GORE_NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
if (vCut > 0.5) discard;
for (int i = 0; i < ${MAXC}; i++) if (uCrater[i].w > 0.0 && gCrater(vRest, uCrater[i]) > 0.0) discard;
if (!gl_FrontFacing) {
  // seen through a cut: the inside of the body
  diffuseColor.rgb = gFlesh(vRest, uGFlesh, uGFat, uGFascia, 0.35);
  gWetK = 1.0;
} else {
  for (int i = 0; i < ${MAXW}; i++) {
    vec4 w = uWound[i]; if (w.w <= 0.0) continue;
    float wet = 1.0 - smoothstep(40.0, 420.0, uGTime - uWoundT[i]);
    vec3 bl = mix(uGDry, uGWet, wet);
    vec3 d3 = vRest - w.xyz;
    float d = length(d3) / w.w + (gNoise(vRest * 19.0) - 0.5) * 0.55;
    if (d < 0.42) {
      diffuseColor.rgb = mix(gFlesh(vRest, uGFlesh, uGFat, uGFascia, 1.0 - d / 0.42), bl * 0.8, 0.25 * (1.0 - wet));
      gWetK = max(gWetK, 0.4 + 0.6 * wet);
    } else if (d < 1.05) {
      float k = 1.0 - smoothstep(0.42, 1.05, d);
      diffuseColor.rgb = mix(diffuseColor.rgb, bl * (0.75 + 0.5 * gNoise(vRest * 60.0)), 0.55 + 0.4 * k);
      gWetK = max(gWetK, k * wet);
    }
    // runs of blood down the body below it
    float dn = -d3.y / w.w;
    if (dn > 0.2 && dn < 3.4) {
      float lat = length(d3.xz) / w.w;
      float st = gNoise(vec3(vRest.x * 70.0, vRest.y * 4.0, vRest.z * 70.0));
      if (lat < 0.75 * (1.0 - dn / 3.6) && st > 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, bl, 0.8); gWetK = max(gWetK, 0.7 * wet); }
    }
  }
}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GORE_GLINT}`);
    };
    mat.customProgramCacheKey = () => k0 + '|gore';
    mat.needsUpdate = true;
    // the shadow keeps the same holes; the LOD switch puts the shared depth material back, so it is re-asserted
    const mesh = c.mesh, r0 = mesh.onBeforeRender;
    mesh.onBeforeRender = (...a: Parameters<THREE.Object3D['onBeforeRender']>) => { r0.apply(mesh, a); if (this.depth) mesh.customDepthMaterial = this.depth; };
  }
  get wounds() { return this.nw; }
  /** a world point on (or by) the body to rest space, through the nearest bone; also that bone */
  rest(world: THREE.Vector3, out: THREE.Vector3): number {
    const bones = this.c.anim.bones, rw = this.c.sp.model.restWorld;
    let best = 0, bd = Infinity;
    for (let i = 0; i < bones.length; i++) { if (this.cut.has(i)) continue; bones[i].getWorldPosition(_w); const d = _w.distanceToSquared(world); if (d < bd) { bd = d; best = i; } }
    bones[best].worldToLocal(_v.copy(world));
    const r = rw[best];
    out.set(r[0] + _v.x, r[1] + _v.y, r[2] + _v.z);
    return best;
  }
  /** a wound at a rest-space point, r in rest units */
  wound(p: THREE.Vector3, r0: number, now: number, flay = false) {
    // never wider than half the trunk's girth, however often it is struck: a wound, not a body painted raw (only the
    // butcher's flaying takes the hide off whole)
    const max = flay ? Infinity : Math.max(0.04, this.c.anim.rig.width * 0.45), r = Math.min(r0, max * 0.8);
    // a new one near an old one deepens it instead of stacking
    const W = this.U.uWound.value;
    for (let i = 0; i < MAXW; i++) if (W[i].w > 0 && _v.set(W[i].x, W[i].y, W[i].z).distanceTo(p) < Math.max(W[i].w, r) * 0.6) { W[i].w = Math.min(W[i].w * 1.25, Math.max(W[i].w, r) * 1.6, max); this.U.uWoundT.value[i] = now; return; }
    const i = this.nw++ % MAXW;
    W[i].set(p.x, p.y, p.z, r); this.U.uWoundT.value[i] = now;
  }
  crater(p: THREE.Vector3, r: number) {
    const i = this.nc++ % MAXC;
    this.U.uCrater.value[i].set(p.x, p.y, p.z, r);
    this.ensureDepth();
  }
  /** cut a bone's whole subtree off the body */
  cutBone(b: number) {
    const bones = this.c.anim.rig.bones, sub = subtree(bones, b);
    for (const i of sub) { this.cut.add(i); if (i < BONES4 * 4) this.U.uCut4.value[i >> 2].setComponent(i & 3, 1); }
    this.ensureDepth();
    return sub;
  }
  private ensureDepth() {
    if (this.depth) return;
    const base = this.c.sp.model.depthMat, U = this.U;
    const d = new THREE.MeshDepthMaterial({ map: base.map, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    d.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uCut4: U.uCut4, uCrater: U.uCrater });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uCut4[${BONES4}];\nvarying float vCut; varying vec3 vRestD;`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
vRestD = position;
#ifdef USE_SKINNING
{ ivec4 si = ivec4(skinIndex);
  vCut = uCut4[si.x / 4][si.x % 4] * skinWeight.x + uCut4[si.y / 4][si.y % 4] * skinWeight.y + uCut4[si.z / 4][si.z % 4] * skinWeight.z + uCut4[si.w / 4][si.w % 4] * skinWeight.w; }
#else
vCut = 0.0;
#endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uCrater[${MAXC}];\nvarying float vCut; varying vec3 vRestD;\n${GORE_NOISE}`)
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\nif (vCut > 0.5) discard;\nfor (int i = 0; i < ${MAXC}; i++) if (uCrater[i].w > 0.0 && gCrater(vRestD, uCrater[i]) > 0.0) discard;`);
    };
    d.customProgramCacheKey = () => 'gore-depth';
    this.depth = d;
    this.c.mesh.customDepthMaterial = d;
  }
  update(now: number) { this.U.uGTime.value = now; }
  dispose() { this.depth?.dispose(); }
}

/** a bone and every bone under it */
export function subtree(bones: { parent: number }[], b: number): number[] {
  const out = [b];
  for (let k = 0; k < out.length; k++) for (let i = 0; i < bones.length; i++) if (bones[i].parent === out[k]) out.push(i);
  return out;
}
