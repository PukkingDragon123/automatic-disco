// A bird's model and pose (fauna): the species' .glb (tools/blender/creatures/bird_make.py) loaded once and cloned
// per bird with its own skeleton, drawn like the creatures (Lambert, alpha-tested feather cards, the G-buffer flag),
// and posed procedurally each frame on the standard bird skeleton (identity rest rotations, wings spread at rest):
// wingbeats (downstroke with the hand lagging, the upstroke's flexed wrist), gliding, the fold morph (wings wrapped
// on the flanks, tail closed), legs tucked in flight, walking and hopping, pecking, preening, calls with the bill
// open, the flare morph and crest for displays.
//
//   loadBird(id) -> Promise<boolean>, birdReady(id)
//   makeBirdMesh(id) -> BirdMesh | null (null until loaded)
//   poseBird(m, p)   apply a BirdPose
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gbuf } from '../../gfx/gbuf';
import { BIRD_MODELS } from './birds.gen';

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
let loader: GLTFLoader | null = null;
const src = new Map<string, Promise<boolean>>();
const proto = new Map<string, THREE.Object3D>();
const mats = new Map<string, THREE.MeshLambertMaterial>();

export function loadBird(id: string): Promise<boolean> {
  let p = src.get(id);
  if (p) return p;
  const rec = BIRD_MODELS[id];
  if (!rec) return Promise.resolve(false);
  loader ??= new GLTFLoader();
  p = loader.loadAsync(BASE + rec.file).then((g) => {
    const root = g.scene;
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const map = (m.material as THREE.MeshStandardMaterial).map;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true; }
      let mat = mats.get(id);
      if (!mat) { mat = gbuf(new THREE.MeshLambertMaterial({ map: map ?? null, alphaTest: 0.5, side: THREE.DoubleSide }), 1); mats.set(id, mat); }
      m.material = mat;
      m.castShadow = true; m.receiveShadow = true;
    });
    proto.set(id, root);
    return true;
  }).catch((e) => { console.warn('bird model', id, e); return false; });
  src.set(id, p);
  return p;
}
export const birdReady = (id: string) => proto.has(id);

export interface BirdMesh {
  root: THREE.Group; mesh: THREE.SkinnedMesh;
  bone: Record<string, THREE.Bone | undefined>;
  /** morph indices (-1 none) */
  iFold: number; iFlare: number;
  /** the rest pitch of the body (radians, nose up): flight levels it */
  pitch0: number;
}
export function makeBirdMesh(id: string): BirdMesh | null {
  const p = proto.get(id);
  if (!p) return null;
  const c = skClone(p) as THREE.Object3D;
  let mesh: THREE.SkinnedMesh | null = null;
  const bone: Record<string, THREE.Bone> = {};
  c.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; if ((o as THREE.Bone).isBone) bone[o.name] = o as THREE.Bone; });
  if (!mesh) return null;
  const sm = mesh as THREE.SkinnedMesh;
  sm.frustumCulled = false;
  const dict = sm.morphTargetDictionary ?? {};
  const root = new THREE.Group();
  root.add(c);
  const hips = bone.hips?.position, chest = bone.chest?.position;
  const pitch0 = hips && chest ? Math.atan2(chest.y, Math.max(1e-3, chest.z)) : 0;
  return { root, mesh: sm, bone, iFold: dict.fold ?? -1, iFlare: dict.flare ?? -1, pitch0 };
}

/** what a bird is doing this frame */
export interface BirdPose {
  /** wingbeat phase (radians) and amplitude 0..1; glide holds the wings out (0..1) */
  flap: number; amp: number; glide: number;
  /** wings folded (0 spread .. 1 folded on the flanks: perched, walking) */
  fold: number;
  /** legs tucked back (flight) */
  tuck: number;
  /** the body levelled for flight (0 standing pitch .. 1 horizontal) */
  level: number;
  /** head: turn (radians), down (0..1: peck, drink, bow), bill open 0..1 */
  look: number; down: number; bill: number;
  /** walking: stride phase and amount; hop height (m) */
  step: number; walk: number;
  /** tail raised (+) or lowered (-), radians */
  tail: number;
  /** display: flare morph and crest 0..1, wings half-raised (mantling, the dance) 0..1 */
  flare: number; mantle: number;
  /** preening (the head turned back into the shoulder) 0..1 */
  preen: number;
}
export const restPose = (): BirdPose => ({ flap: 0, amp: 0, glide: 0, fold: 1, tuck: 0, level: 0, look: 0, down: 0, bill: 0, step: 0, walk: 0, tail: 0, flare: 0, mantle: 0, preen: 0 });

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function rot(b: THREE.Bone | undefined, x: number, y: number, z: number) {
  if (!b) return;
  b.quaternion.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ')));
}
export function poseBird(m: BirdMesh, p: BirdPose) {
  const B = m.bone;
  for (const k in B) B[k]!.quaternion.identity();
  const inf = m.mesh.morphTargetInfluences;
  // the fold morph assumes the wing bones at rest: a folded wing only mantles a little
  const fold = Math.min(1, Math.max(0, p.fold));
  if (inf) { if (m.iFold >= 0) inf[m.iFold] = fold; if (m.iFlare >= 0) inf[m.iFlare] = p.flare; }
  const open = 1 - fold;
  // the body: levelled in flight (the hips carry everything)
  rot(B.hips, m.pitch0 * p.level, 0, 0);
  // wings: downstroke (raised -> lowered), the hand lags; the upstroke flexes the wrist and sweeps the hand back
  const s = Math.sin(p.flap), c = Math.cos(p.flap);
  const beat = p.amp * open;
  const dihedral = 0.12 * p.glide * open;
  const up = s * 0.95 * beat + dihedral + p.mantle * 0.5;
  const hand = Math.sin(p.flap - 0.7) * 0.6 * beat;
  const flex = Math.max(0, c) * 0.55 * beat + p.mantle * 0.3; // the upstroke (rising): wrist flexed
  for (const sg of [1, -1]) {
    // (about +y a positive turn sweeps the left wing back; about +z it raises it; the right wing mirrors)
    rot(B['wing' + sg], 0, sg * flex * 0.3, sg * up);
    rot(B['wingb' + sg], 0, -sg * flex * 0.7, sg * hand * 0.4);
    rot(B['wingc' + sg], 0, sg * flex * 1.0, sg * hand);
  }
  // legs: tucked back in flight; walking strides alternate; on the ground they take the body's pitch back
  for (const sg of [1, -1]) {
    const ph = p.step + (sg > 0 ? 0 : Math.PI);
    const st = p.walk * Math.sin(ph) * 0.45;
    const lift = p.walk * Math.max(0, Math.cos(ph)) * 0.5;
    rot(B['leg' + sg], p.tuck * 1.25 + st - m.pitch0 * p.level * (1 - p.tuck), 0, 0);
    rot(B['legb' + sg], -p.tuck * 0.6 - lift * 0.6, 0, 0);
    rot(B['legc' + sg], p.tuck * 1.2 + lift, 0, 0);
    rot(B['foot' + sg], p.tuck * 0.9 + lift * 0.4, 0, 0);
  }
  // neck and head: level the head against the body's pitch, then look, peck, preen
  const lv = -m.pitch0 * p.level;
  rot(B.neck0, lv * 0.5 + p.down * 0.55, p.look * 0.3 + p.preen * 0.6, 0);
  rot(B.neck1, lv * 0.5 + p.down * 0.6, p.look * 0.4 + p.preen * 0.9, 0);
  rot(B.head, p.down * 0.35 - p.flare * 0.15, p.look * 0.4 + p.preen * 0.9, 0);
  rot(B.jaw, p.bill * 0.45, 0, 0);
  rot(B.tail0, p.tail + p.flare * 0.25, 0, 0);
  rot(B.crest, -p.flare * 0.3, 0, 0);
  rot(B.train, p.flare * 0.15, 0, 0);
}
