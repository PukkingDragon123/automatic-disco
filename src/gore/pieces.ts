// GORE · PIECES OF THE BODY. A severed limb, head or tail and the gibs a heavy blow tears out are cut from the
// creature's own sculpted mesh as it is posed at that moment (CPU-skinned), carrying its paint, its UVs and its
// rest-space positions. The cut follows the same rule the body's wound shader discards by (gore/wounds.ts):
//   LIMB   every triangle with a vertex skinned more than half to the cut bones; fragments under half are dropped, so
//          the piece's edge is the body's stump edge, interpolated the same way
//   GIB    the triangles round a rest-space point; fragments outside the noisy crater sphere are dropped, so the gib is
//          exactly the hole it leaves
// The open end shows the inside: back faces are raw, wet flesh. Each piece is a rigid body (a convex hull of its own
// vertices) that tumbles, bleeds from the cut while it moves and lands with a splat.
import * as THREE from 'three';
import type { Creature } from '../game/creature';
import { gbuf } from '../gfx/gbuf';
import type { Fluid } from './fluids';
import { GORE_NOISE, GORE_GLINT } from './wounds';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _r = new THREE.Vector3();

export interface Piece {
  mesh: THREE.Mesh;
  /** the piece's origin in the world (its vertices are relative to it) */
  at: THREE.Vector3;
  /** convex hull points (local), approximate size (m), mass estimate (kg) */
  hull: Float32Array; size: number; mass: number;
  /** where it bleeds from (local): the cut end */
  cutAt: THREE.Vector3;
  mat: THREE.MeshLambertMaterial;
}

const mats = new Map<THREE.Texture, THREE.MeshLambertMaterial>();
/** the shared piece material per species texture; each piece clones it for its own crater uniform */
function baseMat(tex: THREE.Texture, f: Fluid): THREE.MeshLambertMaterial {
  let m = mats.get(tex);
  if (m) return m;
  m = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: 0.5 });
  m.userData.fluid = f;
  mats.set(tex, m);
  return m;
}
function pieceMat(tex: THREE.Texture, f: Fluid, crater: THREE.Vector4 | null, now: { value: number }): THREE.MeshLambertMaterial {
  const m = baseMat(tex, f).clone();
  const U = {
    uPC: { value: crater ?? new THREE.Vector4(0, 0, 0, 0) }, uPMode: { value: crater ? 1 : 0 }, uGTime: now, uPBorn: { value: now.value },
    uGFlesh: { value: new THREE.Color(f.flesh) }, uGFat: { value: new THREE.Color(f.fat) }, uGFascia: { value: new THREE.Color(f.fascia) }, uGWet: { value: new THREE.Color(f.wet) }, uGDry: { value: new THREE.Color(f.dry) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKeep; attribute vec3 aRest;\nvarying float vKeep; varying vec3 vRestP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKeep = aKeep; vRestP = aRest;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec4 uPC; uniform float uPMode, uGTime, uPBorn; uniform vec3 uGFlesh, uGFat, uGFascia, uGWet, uGDry;
varying float vKeep; varying vec3 vRestP;
float gWetK = 0.0;
${GORE_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float edge = uPMode > 0.5 ? gCrater(vRestP, uPC) : vKeep - 0.5;
if (edge < 0.0) discard;
float wet = 1.0 - smoothstep(60.0, 600.0, uGTime - uPBorn);
if (!gl_FrontFacing) { diffuseColor.rgb = gFlesh(vRestP, uGFlesh, uGFat, uGFascia, 0.3); gWetK = wet; }
else {
  // the torn rim soaked in blood
  float rim = uPMode > 0.5 ? edge / max(0.001, uPC.w) : edge * 2.0;
  float k = 1.0 - smoothstep(0.0, 0.35 + 0.2 * gNoise(vRestP * 30.0), rim);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uGDry, uGWet, wet) * (0.7 + 0.5 * gNoise(vRestP * 70.0)), k * 0.9);
  gWetK = k * wet;
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GORE_GLINT}`);
  };
  m.customProgramCacheKey = () => 'gore-piece';
  gbuf(m, 1);
  return m;
}

/**
 * Cut a piece off creature c as it is posed now: `bones` (a severed region) or `crater` (a rest-space sphere torn
 * out). Returns null when the model has nothing there (not loaded yet, a cut region already gone).
 */
export function cutPiece(c: Creature, f: Fluid, cut: { bones: Set<number> } | { crater: THREE.Vector4 }, now: { value: number }, cutJoint?: THREE.Vector3): Piece | null {
  const sm = c.mesh, model = c.sp.model, geo = model.geo;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined, uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const si = geo.getAttribute('skinIndex') as THREE.BufferAttribute | undefined, sw = geo.getAttribute('skinWeight') as THREE.BufferAttribute | undefined;
  const idx = geo.index;
  if (!pos || !uv || !si || !sw || !idx || pos.count < 8) return null;
  const nv = pos.count;
  // what each vertex keeps: its weight on the cut bones, or how far inside the crater (with the shader's margin)
  const keep = new Float32Array(nv);
  const bones = 'bones' in cut ? cut.bones : null, cr = 'crater' in cut ? cut.crater : null;
  for (let i = 0; i < nv; i++) {
    if (bones) { let w = 0; for (let k = 0; k < 4; k++) if (bones.has(si.getComponent(i, k))) w += sw.getComponent(i, k); keep[i] = w; }
    else { _v.fromBufferAttribute(pos, i); keep[i] = cr!.w * 1.18 - _v.distanceTo(_r.set(cr!.x, cr!.y, cr!.z)); }
  }
  const thr = bones ? 0.5 : 0;
  const tri: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), cc = idx.getX(t + 2);
    if (Math.max(keep[a], keep[b], keep[cc]) > thr) tri.push(a, b, cc);
  }
  if (tri.length < 9) return null;
  // the pose now: skin the vertices it uses
  sm.updateMatrixWorld(true);
  const remap = new Map<number, number>(), P: number[] = [], UV: number[] = [], K: number[] = [], RP: number[] = [];
  // (skinned against the near model even while the far level of detail is drawn: the indices are the near model's)
  const g0 = sm.geometry; sm.geometry = geo;
  try {
    for (const i of tri) {
      if (remap.has(i)) continue;
      remap.set(i, remap.size);
      sm.getVertexPosition(i, _v); _v.applyMatrix4(sm.matrixWorld);
      P.push(_v.x, _v.y, _v.z); UV.push(uv.getX(i), uv.getY(i)); K.push(bones ? keep[i] : 1); RP.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
  } finally { sm.geometry = g0; }
  const n = remap.size;
  // its origin: the cut joint for a limb, else the middle of what it keeps
  const at = new THREE.Vector3();
  if (cutJoint) at.copy(cutJoint);
  else { let m = 0; for (let i = 0; i < n; i++) { at.x += P[i * 3]; at.y += P[i * 3 + 1]; at.z += P[i * 3 + 2]; m++; } at.multiplyScalar(1 / Math.max(1, m)); }
  const box = new THREE.Box3();
  for (let i = 0; i < n; i++) { P[i * 3] -= at.x; P[i * 3 + 1] -= at.y; P[i * 3 + 2] -= at.z; box.expandByPoint(_w.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('aKeep', new THREE.Float32BufferAttribute(K, 1));
  g.setAttribute('aRest', new THREE.Float32BufferAttribute(RP, 3));
  g.setIndex(tri.map((i) => remap.get(i)!));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  // the hull: kept vertices (a spread of at most 48), in the piece's frame
  const kept: number[] = [];
  for (let i = 0; i < n; i++) if (K[i] > (bones ? 0.5 : 0) || !bones) kept.push(i);
  const step = Math.max(1, Math.floor(kept.length / 48)), H: number[] = [];
  for (let k = 0; k < kept.length; k += step) { const i = kept[k]; H.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
  const tex = ((sm.material as THREE.MeshLambertMaterial).map ?? model.tex) as THREE.Texture;
  const mat = pieceMat(tex, f, cr, now);
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = bones ? 'gore-limb' : 'gore-gib';
  const sz = box.getSize(_w), size = Math.max(sz.x, sz.y, sz.z);
  const mass = Math.max(0.05, sz.x * sz.y * sz.z * 1000 * 0.45);
  // the cut end: for a limb its joint (the origin), for a gib the side facing the body's centre
  const cutAt = new THREE.Vector3();
  if (!cutJoint) { c.mesh.getWorldPosition(_r); _r.y += c.sp.pheno.height * c.growth * 0.5; cutAt.copy(_r).sub(at).normalize().multiplyScalar(size * 0.3); }
  return { mesh, at, hull: new Float32Array(H), size, mass, cutAt, mat };
}

export function disposePiece(p: Piece) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); p.mat.dispose(); }
