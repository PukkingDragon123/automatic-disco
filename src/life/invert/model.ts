// An invertebrate's model and material (fauna): the species' .glb (tools/blender/creatures/bug_make.py) loaded once.
// SWARM species are drawn instanced (one InstancedMesh per swarm): their shader beats the wings about the species'
// hinge (vertex attribute _wing: +-1 forewing, +-2 hindwing), walks the legs in tripods (_leg: group times the
// distance down the leg) and lights the glowing texels (alpha ~0.75, the creature standard) per instance; the
// instance attribute iAnim = (phase, flight 0..1, glow 0..1, gait rate). GIANTS are skinned clones posed
// procedurally, with the creature standard's night glow on their glowing texels and the wet glint on eyes.
//
//   loadBug(id) -> Promise<boolean>, bugReady(id)
//   makeSwarmMesh(id, n) -> SwarmMesh | null    (n instances; write iAnim and the matrices, then mark them)
//   makeGiantMesh(id) -> GiantMesh | null
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gbuf } from '../../gfx/gbuf';
import { daylight } from '../../game/daylight';
import { BUG_MODELS } from './bugs.gen';

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
let loader: GLTFLoader | null = null;
const src = new Map<string, Promise<boolean>>();
const proto = new Map<string, { scene: THREE.Object3D; geo: THREE.BufferGeometry; map: THREE.Texture | null }>();

export function loadBug(id: string): Promise<boolean> {
  let p = src.get(id);
  if (p) return p;
  const rec = BUG_MODELS[id];
  if (!rec) return Promise.resolve(false);
  loader ??= new GLTFLoader();
  p = loader.loadAsync(BASE + rec.file).then((g) => {
    let geo: THREE.BufferGeometry | null = null, map: THREE.Texture | null = null;
    g.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      geo = m.geometry;
      map = (m.material as THREE.MeshStandardMaterial).map ?? null;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true; }
    });
    if (!geo) return false;
    proto.set(id, { scene: g.scene, geo, map });
    return true;
  }).catch((e) => { console.warn('bug model', id, e); return false; });
  src.set(id, p);
  return p;
}
export const bugReady = (id: string) => proto.has(id);

// ------------------------------------------------------------------------------------------------ shared shader bits
const GLOW_FRAG = /* glsl */`
// glowing texels are marked by alpha ~0.75 at full resolution (read there, so mip-blended edges never glow)
float glowA = textureLod(map, vMapUv, 0.0).a;
if (glowA > 0.5 && glowA < 0.98) totalEmissiveRadiance += sampledDiffuseColor.rgb * 1.8 * uGlowK;
#if NUM_DIR_LIGHTS > 0
// wet facets (texels marked 253): the one turned to the sun's half-vector glints
if (glowA > 0.985 && glowA < 0.997) {
  vec3 hv = normalize(directionalLights[0].direction + normalize(vViewPosition));
  totalEmissiveRadiance += directionalLights[0].color * step(0.97, dot(normalize(normal), hv)) * 0.4;
}
#endif
totalEmissiveRadiance += uFlashC * uFlash;`;

/** the night's share of a glow (the creature standard: a little by day, rising after dusk) */
export const nightGlow = () => 0.06 + Math.max(0, 0.75 - daylight.k) * 0.9;

// ------------------------------------------------------------------------------------------------ swarms
export interface SwarmMesh {
  mesh: THREE.InstancedMesh;
  /** per instance (phase, flight 0..1, glow 0..1, gait rate) */
  anim: THREE.InstancedBufferAttribute;
  u: { uTime: { value: number }; uGlowK: { value: number } };
}
/** how a species' wings move: beats a second, the stroke (radians), its centre, where the wings rest when it is not
 *  flying (a butterfly closes them over its back, a dragonfly holds them out flat), the hindwing's lag; the legs' gait */
export interface SwarmLook { hz: number; amp: number; bias: number; rest: number; lag: number; stride: number; lift: number; step: number }
export function makeSwarmMesh(id: string, n: number, look: SwarmLook): SwarmMesh | null {
  const p = proto.get(id), rec = BUG_MODELS[id];
  if (!p || !rec) return null;
  const geo = p.geo.clone();
  for (const a of ['skinIndex', 'skinWeight']) geo.deleteAttribute(a);
  if (!geo.getAttribute('_wing')) geo.setAttribute('_wing', new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count), 1));
  if (!geo.getAttribute('_leg')) geo.setAttribute('_leg', new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count), 1));
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  anim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iAnim', anim);
  const u = { uTime: { value: 0 }, uGlowK: { value: 1 } };
  const h = rec.hinge ?? [0, 0];
  const mat = new THREE.MeshLambertMaterial({ map: p.map, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, {
      uHinge: { value: new THREE.Vector2(h[0], h[1]) }, uWing: { value: new THREE.Vector4(look.hz * Math.PI * 2, look.amp, look.bias, look.rest) },
      uLeg: { value: new THREE.Vector4(look.stride, look.lift, look.step * Math.PI * 2, look.lag) }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(0, 0, 0) },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float _wing; attribute float _leg; attribute vec4 iAnim;
uniform float uTime; uniform vec2 uHinge; uniform vec4 uWing; uniform vec4 uLeg;
varying float vGlow;
// the wing's angle: beating in flight (the hindwing lagging), at rest when perched
float wingAng(float w) {
  float hind = step(1.5, abs(w));
  float beat = uWing.z + uWing.y * sin(uTime * uWing.x + iAnim.x + hind * uLeg.w);
  return mix(uWing.w, beat, iAnim.y);
}
vec3 wingRot(vec3 p, float w, bool isPos) {
  float sd = sign(w), a = sd * wingAng(w), c = cos(a), s = sin(a);
  vec2 d = isPos ? vec2(p.x - sd * uHinge.x, p.y - uHinge.y) : p.xy;
  vec2 r = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  return isPos ? vec3(r.x + sd * uHinge.x, r.y + uHinge.y, p.z) : vec3(r, p.z);
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
if (abs(_wing) > 0.5) objectNormal = wingRot(objectNormal, _wing, false);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = iAnim.z;
if (abs(_wing) > 0.5) transformed = wingRot(transformed, _wing, true);
if (abs(_leg) > 0.001 && iAnim.w > 0.0) {
  // tripods: one group swings forward (lifted) while the other pushes back
  float ph = uTime * uLeg.z * iAnim.w + iAnim.x + (_leg > 0.0 ? 0.0 : 3.14159);
  float k = abs(_leg);
  transformed.z += sin(ph) * uLeg.x * k;
  transformed.y += max(0.0, cos(ph)) * uLeg.y * k * k;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlowK, uFlash; uniform vec3 uFlashC; varying float vGlow;')
      .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < 0.5) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GLOW_FRAG.replace('uGlowK;', 'uGlowK * vGlow;'));
  };
  mat.customProgramCacheKey = () => 'oddworld-bug-swarm';
  gbuf(mat, 1);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = rec.length > 0.08;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return { mesh, anim, u };
}

// ------------------------------------------------------------------------------------------------ giants
export interface GiantMesh {
  root: THREE.Group; mesh: THREE.SkinnedMesh;
  bone: Record<string, THREE.Bone | undefined>;
  /** the flare morph's index (-1 none) and weight; the glow level (overwritten each frame by the night unless held);
   *  a flash (display, hit) colour and level */
  iFlare: number; flare: { value: number };
  glow: { value: number }; glowHold: boolean; flash: { value: number }; flashC: { value: THREE.Color };
}
const giantMats = new Map<string, THREE.MeshLambertMaterial>();
export function makeGiantMesh(id: string): GiantMesh | null {
  const p = proto.get(id);
  if (!p) return null;
  const c = skClone(p.scene) as THREE.Object3D;
  let mesh: THREE.SkinnedMesh | null = null;
  const bone: Record<string, THREE.Bone> = {};
  c.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; if ((o as THREE.Bone).isBone) bone[o.name] = o as THREE.Bone; });
  if (!mesh) return null;
  const sm = mesh as THREE.SkinnedMesh;
  const G: GiantMesh = { root: new THREE.Group(), mesh: sm, bone, iFlare: sm.morphTargetDictionary?.flare ?? -1, flare: { value: 0 },
    glow: { value: 0.1 }, glowHold: false, flash: { value: 0 }, flashC: { value: new THREE.Color(1, 1, 1) } };
  // one program for every giant; each instance carries its own glow and flash uniforms (set before it draws)
  let base = giantMats.get(id);
  if (!base) {
    base = new THREE.MeshLambertMaterial({ map: p.map, alphaTest: 0.5, side: THREE.DoubleSide });
    giantMats.set(id, base);
  }
  const mat = base.clone();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlowK = G.glow; sh.uniforms.uFlash = G.flash; sh.uniforms.uFlashC = G.flashC;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlowK, uFlash; uniform vec3 uFlashC;')
      .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < 0.5) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GLOW_FRAG);
  };
  mat.customProgramCacheKey = () => 'oddworld-bug-giant';
  gbuf(mat, 1);
  sm.material = mat;
  sm.castShadow = true; sm.receiveShadow = true;
  sm.frustumCulled = false;
  sm.onBeforeRender = () => {
    if (!G.glowHold) G.glow.value = nightGlow();
    const inf = sm.morphTargetInfluences;
    if (inf && G.iFlare >= 0) inf[G.iFlare] = G.flare.value;
  };
  G.root.add(c);
  return G;
}
