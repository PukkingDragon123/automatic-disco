// Rig -> sculpted, painted skinned mesh (sculpt.ts). One geometry + texture per species; each creature gets its own skeleton and a cheap material clone carrying
// per-instance effects (selection flags, hit flash, decay, moss overgrowth while digested, dissolve).
import * as THREE from 'three';
import { buildRig, type Rig, type V3 } from './morph';
import type { Design } from './design';
import { gbuf, type GFlag } from '../gfx/gbuf';
import { VEYR } from '../world/palette';
import { sculpt } from './sculpt';
import { growGrove, isAnatomy, anatomyModel, TITAN_BUILD } from './titans';
import type { Upgradable } from './titans/async';
import { realModel, type RealModel } from './anatomy/real/model';
import { daylight } from '../game/daylight';

export interface SpeciesModel {
  rig: Rig; geo: THREE.BufferGeometry; tex: THREE.DataTexture; inverses: THREE.Matrix4[];
  depthMat: THREE.MeshDepthMaterial; restWorld: V3[];
  /** the far level of detail (anatomy models: the quick build's cages in flat stepped colours) */
  far?: { geo: THREE.BufferGeometry; tex: THREE.DataTexture; depthMat: THREE.MeshDepthMaterial };
  /** built from the creature standard (anatomy/real): species, proportions, sockets */
  real?: RealModel['real'];
}

export function buildSpeciesModel(d: Design): SpeciesModel {
  // the realistic Blender-built species (and splices hosted on them): anatomy/real/types.ts THE CREATURE STANDARD
  const rm = realModel(d);
  if (rm) return rm as SpeciesModel;
  const rig = buildRig(d);
  const restWorld: V3[] = rig.bones.map(() => [0, 0, 0]);
  rig.bones.forEach((bn, i) => { const p = bn.parent >= 0 ? restWorld[bn.parent] : [0, 0, 0] as V3; restWorld[i] = [p[0] + bn.pos[0], p[1] + bn.pos[1], p[2] + bn.pos[2]]; });
  // anatomy models (titans, recipe species) build their full model in a worker: a placeholder now, upgraded in place
  // when it lands, the placeholder kept as the far LOD
  let model: SpeciesModel | null = null;
  const anat = isAnatomy(d);
  const built = anat ? anatomyModel(d, rig, restWorld, () => model as unknown as Upgradable) : sculpt(d, rig, restWorld);
  const { geo, tex } = built;
  const inverses = restWorld.map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
  const depthMat = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  model = { rig, geo, tex, inverses, depthMat, restWorld, far: (built as { far?: SpeciesModel['far'] }).far };
  if (anat && TITAN_BUILD.mode === 'async') (model as unknown as Upgradable).live = new Set();
  return model;
}

// --------------------------------------------------------------------------------------------- instances
/** below this many pixels tall on screen an instance draws its far model */
export const FAR_PX = 40;
const _w = new THREE.Vector3(), _c = new THREE.Vector3(), _v2 = new THREE.Vector2();

export interface CreatureFx {
  flag: GFlag; flash: { value: number }; flashCol: { value: THREE.Color }; decay: { value: number }; moss: { value: number }; dissolve: { value: number };
  /** emissive pattern intensity (bioluminescent markings; set it to drive a display pulse). With glowAuto the markings
   *  follow the night (glowBase by day, rising after dusk) and `glow` is overwritten each frame */
  glow: { value: number }; glowAuto: boolean; glowBase: number;
  /** the display morph 0..1 (coat on end, crests and frills spread: morph target 0 of standard models) */
  flare: { value: number };
}

export function makeInstance(m: SpeciesModel): { mesh: THREE.SkinnedMesh; bones: THREE.Bone[]; fx: CreatureFx } {
  const bones = m.rig.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.set(b.pos[0], b.pos[1], b.pos[2]); return o; });
  m.rig.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  const fx: CreatureFx = { flag: { value: 1 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(1, 1, 1) }, decay: { value: 0 }, moss: { value: 0 }, dissolve: { value: 0 }, glow: { value: 1 }, glowAuto: !!m.real, glowBase: 0.06, flare: { value: 0 } };
  const mat = new THREE.MeshLambertMaterial({ map: m.tex, alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false });
  // small creatures carry a soft sheen on their silhouettes and a touch more value so they read against the foliage
  const rim = { value: THREE.MathUtils.clamp((1.1 - m.rig.length) / 0.8, 0, 1) * 0.55 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlash = fx.flash; sh.uniforms.uFlashCol = fx.flashCol; sh.uniforms.uDecay = fx.decay; sh.uniforms.uMossC = fx.moss; sh.uniforms.uDissolve = fx.dissolve; sh.uniforms.uGlowK = fx.glow; sh.uniforms.uRim = rim;
    sh.uniforms.uMossA = { value: new THREE.Color(VEYR.mossDark) }; sh.uniforms.uMossB = { value: new THREE.Color(VEYR.moss) }; sh.uniforms.uMossL = { value: new THREE.Color(VEYR.mossLight) }; sh.uniforms.uVein = { value: new THREE.Color(VEYR.vein) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nattribute float scar;\nvarying float vScar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vScar = scar;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRest;
varying float vScar;
uniform float uFlash, uDecay, uMossC, uDissolve, uGlowK, uRim; uniform vec3 uFlashCol, uMossA, uMossB, uMossL, uVein;
float cEmit = 0.0;
float ch(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ch(i), ch(i + vec3(1,0,0)), f.x), mix(ch(i + vec3(0,1,0)), ch(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(ch(i + vec3(0,0,1)), ch(i + vec3(1,0,1)), f.x), mix(ch(i + vec3(0,1,1)), ch(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
vec3 cpx = floor(vRest * 32.0);
// a splice's graft seam: a healed scar, pinker and puckered, with a row of darker suture marks
if (vScar > 0.05) {
  float st = step(0.62, fract(dot(vRest, vec3(9.0, 13.0, 11.0)) * 2.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.62, 0.58) + vec3(0.05, 0.01, 0.0), clamp(vScar, 0.0, 1.0) * 0.75);
  diffuseColor.rgb *= 1.0 - st * smoothstep(0.6, 1.0, vScar) * 0.35;
}
float dissN = ch(cpx + 3.7);
if (dissN < uDissolve) discard;
// glow is marked by alpha (144..246); every creature map's mip chain keeps its alpha codes exact (nearest within a
// level, never averaged: anatomy/real/paint.ts, kit.ts pixelMips), so the level sampled carries a mark's light at any
// distance and a cut hair's edge never glows
float glowA = sampledDiffuseColor.a;
vec3 glowC = sampledDiffuseColor.rgb;
float lumC = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lumC) * vec3(0.78, 0.7, 0.62), uDecay * 0.7) * (1.0 - uDecay * 0.35);
float mossM = 0.0;
if (uMossC > 0.0) {
  float mn = vn3(vRest * 7.0) * 0.6 + ch(cpx) * 0.4 + max(0.0, vRest.y) * 0.25;
  if (mn < uMossC * 1.15) {
    float t = ch(cpx + 1.3);
    diffuseColor.rgb = t < 0.33 ? uMossA : t < 0.8 ? uMossB : uMossL;
    mossM = 1.0;
  }
}`)
      .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < 0.5) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uRim > 0.0) {
  float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.2);
  totalEmissiveRadiance += diffuseColor.rgb * (rimF * 1.1 + 0.12) * uRim * (1.0 - uDecay);
}
// bioluminescent marks: alpha carries the glow level (144..240, 192 = full); bright ones are emitters (bloom)
if (glowA > 0.5 && glowA < 0.98) {
  float glowI = (glowA * 255.0 - 128.0) / 64.0;
  totalEmissiveRadiance += glowC * 1.1 * glowI * uGlowK * (1.0 - uDecay);
  if (glowI * uGlowK > 0.9) cEmit = 32.0;
}
#if NUM_DIR_LIGHTS > 0
// wet surfaces: the cornea (texels marked 253) and moist noses (252) shine by their material, never by paint: a GGX
// lobe from the sun (glassy on the cornea, broad on a nose) with Schlick Fresnel, and the sky mirrored in the dome
if (glowA > 0.986 && glowA < 0.997) {
  float al = glowA > 0.990 ? 0.055 : 0.28, a2 = al * al;
  vec3 nn = normalize(normal), vv = normalize(vViewPosition), ll = directionalLights[0].direction, hv = normalize(ll + vv);
  float nh = max(dot(nn, hv), 0.0), nl = max(dot(nn, ll), 0.0), nv = max(dot(nn, vv), 0.0), vh = max(dot(vv, hv), 0.0);
  float dd = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (3.14159 * dd * dd);
  float Fs = 0.025 + 0.975 * pow(1.0 - vh, 5.0);
  totalEmissiveRadiance += directionalLights[0].color * D * Fs * nl * 0.25 / max(vh * vh, 0.2) * (1.0 - uDecay);
  if (glowA > 0.990) {
    vec3 rw = inverseTransformDirection(reflect(-vv, nn), viewMatrix);
    float Fv = 0.025 + 0.975 * pow(1.0 - nv, 5.0);
#if NUM_HEMI_LIGHTS > 0
    vec3 sky = hemisphereLights[0].skyColor, gnd = hemisphereLights[0].groundColor;
#else
    vec3 sky = vec3(0.6, 0.66, 0.72), gnd = vec3(0.12, 0.11, 0.1);
#endif
    totalEmissiveRadiance += mix(gnd * 0.4, sky, smoothstep(-0.05, 0.3, rw.y)) * Fv * 0.55 * (1.0 - uDecay);
  }
}
#endif
if (mossM > 0.5 && ch(cpx + 7.7) > 0.93) totalEmissiveRadiance += uVein * 1.4;
totalEmissiveRadiance += uFlashCol * uFlash * 0.9;`);
  };
  mat.customProgramCacheKey = () => 'oddworld-creature';
  gbuf(mat, fx.flag);
  // lit bioluminescent marks flag themselves as emitters in the G-buffer (post.ts blooms them)
  const gbPatch = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { gbPatch.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace(', uGFlag);', ', uGFlag + cEmit);'); };
  const mesh = new THREE.SkinnedMesh(m.geo, mat);
  // the animator reads the hit flash off the mesh to flinch
  mesh.userData.fx = fx;
  mesh.add(bones[0]);
  mesh.bind(new THREE.Skeleton(bones, m.inverses), new THREE.Matrix4());
  // a titan that carries a grove grows the region's own plants on its back (titans/index.ts); while its full model is
  // still building, the instance waits on the model's live list and is upgraded in place
  const grow = () => { if (m.geo.userData.grove) growGrove(bones, m.geo, { seed: m.rig.bones.length }); };
  const live = (m as unknown as Upgradable).live;
  if (live) live.add({ mesh, bones, grow }); else grow();
  if (m.real) mesh.updateMorphTargets();
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.customDepthMaterial = m.depthMat;
  mesh.frustumCulled = true;
  // level of detail: once the model has a far version, an instance smaller than FAR_PX on screen draws it instead
  // (switched for the next frame, with a little hysteresis)
  let isFar = false;
  mesh.onBeforeRender = (r, _s, cam) => {
    if (m.real) {
      // the per-instance display hooks: the flare morph and the night glow of the markings
      const inf = mesh.morphTargetInfluences; if (inf && inf.length) inf[0] = fx.flare.value;
      // the markings light at dusk, and blaze with a display (the flare lights them even by day)
      if (fx.glowAuto) fx.glow.value = fx.glowBase + Math.max(0, 0.75 - daylight.k) * 0.9 + fx.flare.value * 0.9;
    }
    const far = m.far; if (!far) return;
    const e = cam.projectionMatrix.elements, persp = e[15] === 0;
    _w.setFromMatrixPosition(mesh.matrixWorld);
    const dist = persp ? Math.max(0.01, _w.distanceTo(_c.setFromMatrixPosition(cam.matrixWorld))) : 1;
    const px = (Math.max(m.rig.height, m.rig.length * 0.6) * e[5] * 0.5 * r.getDrawingBufferSize(_v2).y) / dist;
    const want = isFar ? px < FAR_PX * 1.15 : px < FAR_PX;
    if (want === isFar) return;
    isFar = want;
    mesh.geometry = want ? far.geo : m.geo;
    mat.map = want ? far.tex : m.tex;
    mesh.customDepthMaterial = want ? far.depthMat : m.depthMat;
  };
  return { mesh, bones, fx };
}
