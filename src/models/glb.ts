// MODELS v9: the runtime side of the Blender pipeline (tools/blender; src/game/V7.md "MODELS v9"). Every v9 model is
// a .glb in public/models/v9 (one pixel-art atlas, nearest filtered) listed in the generated manifest (v9.gen.ts:
// bounds, triangles, named nodes, anchors, screens), so code can lay things out before a file has arrived.
//
//   loadGlb(name)            -> Promise<GlbAsset | null>   fetched once, cached; materials made game-ready
//   glbReady(name)           -> GlbAsset | null            the asset if it has already arrived (sync)
//   cloneGlb(name)           -> THREE.Group | null         a clone that shares geometry and materials (sync)
//   placeGlb(parent, name, at) -> THREE.Group              a holder placed now, the model added when it arrives;
//                                                          holder.userData.ready resolves to the clone
//   preloadGlb(names)        -> Promise<void>
//   glbInfo(name)            -> GlbInfo | undefined        the manifest record (bounds, nodes, anchors...)
//   new GlbInstances(asset, parent, cap)                   one InstancedMesh per mesh node: many copies, few draws
//
// Materials, by the name the exporter gave them: 'body' lit Lambert, 'emit' unlit and blooming (F_EMIT), 'glass'
// alpha blended, 'screen' a dark face where a live screen texture goes. All go through gbuf (the G-buffer contract,
// src/gfx/gbuf.ts). The atlas is sampled nearest up close (crisp texels) and mipmapped with anisotropy far off, so a
// machine across the map does not sparkle (gfx/texSample.ts).
// Models stand on y = 0, face +z, metres. Animated parts are nodes named in the model script (e.g. 'part0', 'lamp').
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { gbuf, F_EMIT, type GFlag } from '../gfx/gbuf';
import { pixelArtSampling } from '../gfx/texSample';
import { V9 } from './v9.gen';

export interface GlbNode { at: [number, number, number]; parent: string | null; kind: 'part' | 'anchor' | 'screen' }
export interface GlbInfo {
  name: string; file: string; bytes: number; tris: number; atlas: number; density: number;
  min: [number, number, number]; max: [number, number, number];
  nodes: Record<string, GlbNode>; screens: Record<string, { w: number; h: number }>; notes?: string;
}
export interface GlbAsset {
  name: string; info: GlbInfo | undefined;
  /** the loaded scene (a template: clone it, do not add it) */
  scene: THREE.Group;
  mats: { body?: THREE.Material; emit?: THREE.Material; glass?: THREE.Material; screen?: THREE.Material };
  /** every mesh with its matrix relative to the model root and the node it belongs to */
  meshes: { node: string; mesh: THREE.Mesh; matrix: THREE.Matrix4 }[];
}

export const glbInfo = (name: string): GlbInfo | undefined => V9[name];
export const GLB_NAMES = (): string[] => Object.keys(V9);
/** emit brightness (bloom): texels painted with the glow ramps read as lamps */
export const GLB_EMIT_K = 1.7;

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const cache = new Map<string, Promise<GlbAsset | null>>();
const ready = new Map<string, GlbAsset>();
let loader: GLTFLoader | null = null;

function crisp(t: THREE.Texture | null) {
  if (!t) return;
  t.colorSpace = THREE.SRGBColorSpace;
  pixelArtSampling(t);
}
/** turn the exporter's materials into the game's (shared by every clone of this model) */
function convert(name: string, src: THREE.Material): THREE.Material {
  const s = src as THREE.MeshStandardMaterial, map = s.map ?? null;
  crisp(map);
  let m: THREE.Material;
  if (s.name === 'emit') m = gbuf(new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1, 1, 1).multiplyScalar(GLB_EMIT_K) }), F_EMIT);
  else if (s.name === 'glass') m = gbuf(new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 0);
  else if (s.name === 'screen') m = gbuf(new THREE.MeshBasicMaterial({ color: 0x0a120c }), F_EMIT);
  else { m = gbuf(new THREE.MeshLambertMaterial({ map }), 1); m.userData.gloss = 0.25; }
  m.name = `${name}:${s.name || 'body'}`;
  src.dispose();
  return m;
}

export function loadGlb(name: string): Promise<GlbAsset | null> {
  let p = cache.get(name);
  if (p) return p;
  const info = V9[name], url = BASE + (info?.file ?? `models/v9/${name}.glb`);
  loader ??= new GLTFLoader();
  p = loader.loadAsync(url).then((gl) => {
    const scene = gl.scene, mats: GlbAsset['mats'] = {}, done = new Map<THREE.Material, THREE.Material>();
    scene.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      const conv = (x: THREE.Material) => { let c = done.get(x); if (!c) { c = convert(name, x); done.set(x, c); (mats as Record<string, THREE.Material>)[x.name || 'body'] = c; } return c; };
      me.material = Array.isArray(me.material) ? me.material.map(conv) : conv(me.material);
      me.castShadow = !(me.material as THREE.Material).transparent; me.receiveShadow = true;
    });
    scene.updateMatrixWorld(true);
    const meshes: GlbAsset['meshes'] = [], nodes = V9[name]?.nodes ?? {};
    // the node a mesh belongs to: itself or the nearest named ancestor (a node with several materials becomes a group
    // of one mesh per material)
    const nodeOf = (o: THREE.Object3D): string => { for (let n: THREE.Object3D | null = o; n && n !== scene; n = n.parent) if (n.name === 'body' || nodes[n.name]) return n.name; return 'body'; };
    scene.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) meshes.push({ node: nodeOf(me), mesh: me, matrix: me.matrixWorld.clone() }); });
    const a: GlbAsset = { name, info, scene, mats, meshes };
    ready.set(name, a);
    return a;
  }).catch((e) => { console.warn('glb', name, e); return null; });
  cache.set(name, p);
  return p;
}
export const glbReady = (name: string): GlbAsset | null => ready.get(name) ?? null;
export function preloadGlb(names: string[]) { return Promise.all(names.map(loadGlb)).then(() => undefined); }

/** a clone sharing geometry and materials (null until loaded) */
export function cloneGlb(name: string): THREE.Group | null {
  const a = ready.get(name); if (!a) return null;
  const c = a.scene.clone(true) as THREE.Group; c.name = 'glb:' + name;
  return c;
}
export interface GlbPlace { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number }
/** a holder placed now; the model is added when it arrives (holder.userData.ready resolves to the clone) */
export function placeGlb(parent: THREE.Object3D, name: string, at: GlbPlace = {}): THREE.Group {
  const g = new THREE.Group(); g.name = 'v9:' + name;
  g.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0); g.rotation.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0); g.scale.setScalar(at.s ?? 1);
  parent.add(g);
  g.userData.ready = loadGlb(name).then(() => { const c = cloneGlb(name); if (c && g.parent) g.add(c); return c; });
  return g;
}

/**
 * Many copies of one model, one InstancedMesh per mesh (a few draw calls whatever the count). Static meshes take
 * the instance's matrix; a mesh under a named part node takes the matrix x that part's pose about its pivot, given
 * per instance to set() (so moving parts animate per copy). Tinted nodes take a per-instance colour (status lamps).
 * Materials are shared with the asset unless tinted or flagged (then copied once per set).
 */
export class GlbInstances {
  readonly meshes: { node: string; im: THREE.InstancedMesh; rel: THREE.Matrix4; pivot: THREE.Vector3 }[] = [];
  count = 0;
  private cap: number;
  private _m = new THREE.Matrix4(); private _t = new THREE.Matrix4();
  private tinted: string[]; private flag: GFlag | null;
  /** opts.tinted: part nodes that take a per-instance colour (setColor); opts.flag: a G-buffer flag object shared by
   *  every material of this set (a selection / hover rim drawn on its own copy) */
  constructor(readonly asset: GlbAsset, readonly parent: THREE.Object3D, cap = 16, opts: { tinted?: string[]; flag?: GFlag } = {}) {
    this.cap = cap; this.tinted = opts.tinted ?? []; this.flag = opts.flag ?? null;
    this.build();
  }
  private build() {
    this.dispose();
    for (const { node, mesh, matrix } of this.asset.meshes) {
      let mat = mesh.material as THREE.Material;
      if (this.flag) mat = gbuf(mat.clone(), this.flag);
      else if (this.tinted.includes(node)) mat = gbuf(mat.clone(), (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial ? F_EMIT : 1);
      const im = new THREE.InstancedMesh(mesh.geometry, mat, this.cap);
      im.count = this.count; im.frustumCulled = false; im.castShadow = mesh.castShadow; im.receiveShadow = true;
      im.name = `${this.asset.name}:${node}`;
      if (this.tinted.includes(node)) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      const info = this.asset.info?.nodes?.[node];
      const pivot = new THREE.Vector3(...(info?.at ?? [0, 0, 0]));
      this.parent.add(im);
      this.meshes.push({ node, im, rel: matrix.clone(), pivot });
    }
  }
  ensure(n: number) {
    if (n <= this.cap) return;
    while (this.cap < n) this.cap *= 2;
    this.build();
  }
  /** instance i: the model's matrix, and optionally a pose per part node (relative to its pivot) */
  set(i: number, m: THREE.Matrix4, pose?: (node: string) => THREE.Matrix4 | null) {
    for (const x of this.meshes) {
      const p = pose?.(x.node) ?? null;
      if (p) {
        // world = instance * T(pivot) * pose * T(-pivot) * rel
        this._t.makeTranslation(x.pivot.x, x.pivot.y, x.pivot.z).multiply(p).multiply(this._m.makeTranslation(-x.pivot.x, -x.pivot.y, -x.pivot.z)).premultiply(m).multiply(x.rel);
        x.im.setMatrixAt(i, this._t);
      } else x.im.setMatrixAt(i, this._m.multiplyMatrices(m, x.rel));
    }
  }
  setColor(i: number, node: string, c: THREE.Color) { for (const x of this.meshes) if (x.node === node && x.im.instanceColor) x.im.setColorAt(i, c); }
  commit(n: number) {
    this.count = n;
    for (const x of this.meshes) { x.im.count = n; x.im.instanceMatrix.needsUpdate = true; if (x.im.instanceColor) x.im.instanceColor.needsUpdate = true; }
  }
  dispose() {
    for (const x of this.meshes) { x.im.removeFromParent(); x.im.dispose(); if (this.flag || this.tinted.includes(x.node)) (x.im.material as THREE.Material).dispose(); }
    this.meshes.length = 0;
  }
}
