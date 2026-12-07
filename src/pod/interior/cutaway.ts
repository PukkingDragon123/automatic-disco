// The CUTAWAY shared by the pod's cabin and the colony's rooms (V9 2.7: "the roof fades to 15% and near walls cut to
// 1 m"). The pod's screen (screen.ts) lowers one world clipping plane through the whole cabin; a room is a few merged
// meshes in the lit world, so its cut is done per fragment instead: every vertex carries what it is (aCut: 0 kept,
// 1 roof, 2 wall with its outward normal in yz), and a cut variant of the room's materials stipples the roof to 15%
// with the 4x4 Bayer matrix (no sorting, no blending: it stays in the G-buffer like everything else) and drops the
// camera-side walls above the cut height. One CutState drives one room's variants (eased 0..1).
//
//   const cs = new CutState(); cs.centre.set(x, z); cs.floor = y
//   const m2 = cutMaterial(m, cs)          the variant (shares the base material's textures and uniforms)
//   cs.goal = 1; cs.update(dt)             fade in / out
//   CUT_ROOF / CUT_WALL                    the aCut kinds; cutAttr(count) makes a zeroed attribute
import * as THREE from 'three';

export const CUT_KEEP = 0, CUT_ROOF = 1, CUT_WALL = 2;
/** the roof's opacity when cut, and the walls' height (metres above the floor) */
export const ROOF_KEEP = 0.15, WALL_KEEP = 1.0;

export class CutState {
  /** 0 whole .. 1 cut (eased toward goal) */
  k = 0; goal = 0;
  /** the room's floor level and its centre (the near walls are those facing the camera from here) */
  floor = 0; readonly centre = new THREE.Vector2();
  /** how tall the walls stand (the cut eases down from the top) */
  top = 3.6;
  readonly U = { uCutK: { value: 0 }, uCutY: { value: 1 }, uCutTop: { value: 4 }, uCutC: { value: new THREE.Vector2() }, uCutRoof: { value: ROOF_KEEP } };
  update(dt: number) {
    const d = this.goal - this.k;
    this.k = Math.abs(d) < 0.002 ? this.goal : this.k + d * Math.min(1, dt * 7);
    const U = this.U;
    U.uCutK.value = this.k; U.uCutY.value = this.floor + WALL_KEEP; U.uCutTop.value = this.floor + this.top; U.uCutC.value.copy(this.centre);
    return this.k > 0.001;
  }
}

const VERT_DECL = 'attribute vec3 aCut;\nvarying vec3 vCut;\nvarying vec3 vCutW;';
const VERT_MAIN = 'vCut = aCut; vCutW = (modelMatrix * vec4(transformed, 1.0)).xyz;';
const FRAG_DECL = `varying vec3 vCut;
varying vec3 vCutW;
uniform float uCutK; uniform float uCutY; uniform float uCutTop; uniform vec2 uCutC; uniform float uCutRoof;
float cutB2(vec2 q) { return mod(2.0 * q.x + 3.0 * q.y, 4.0); }
float cutBayer(vec2 p) {
  vec2 q = floor(mod(p, 4.0));
  return (4.0 * cutB2(mod(q, 2.0)) + cutB2(floor(q / 2.0)) + 0.5) / 16.0;
}`;
const FRAG_MAIN = `if (uCutK > 0.001) {
  if (vCut.x > 0.5 && vCut.x < 1.5) {
    if (cutBayer(gl_FragCoord.xy) >= mix(1.0, uCutRoof, uCutK)) discard;
  } else if (vCut.x > 1.5) {
    vec2 toCam = cameraPosition.xz - uCutC;
    float L = length(toCam);
    // the camera's side of the room (straight overhead: all four walls)
    bool nearW = L < 2.5 || dot(vCut.yz, toCam / L) > -0.25;
    if (nearW && vCutW.y > mix(uCutTop, uCutY, uCutK)) discard;
  }
}`;

/** the cut variant of a material: the base's shader with the cut on top (its textures, uniforms and G-buffer flag) */
export function cutMaterial<T extends THREE.Material>(base: T, cs: CutState): T {
  const m = base.clone() as T;
  const prev = base.onBeforeCompile, key = base.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    prev.call(base, sh, r);
    Object.assign(sh.uniforms, cs.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DECL)
      .replace('void main() {', 'void main() {\n' + FRAG_MAIN);
  };
  m.customProgramCacheKey = () => key + '|cut';
  // keep what the G-buffer pass and the soft lights read off the base
  for (const k of ['__gb', '__gbFlag', '__area', '__aGloss']) { const v = (base as unknown as Record<string, unknown>)[k]; if (v !== undefined) (m as unknown as Record<string, unknown>)[k] = v; }
  m.userData = { ...base.userData, cutOf: base };
  return m;
}
/** a zeroed aCut attribute for a geometry of `count` vertices */
export const cutAttr = (count: number) => new THREE.BufferAttribute(new Float32Array(count * 3), 3);
