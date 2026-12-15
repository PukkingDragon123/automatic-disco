// DECO · the layer every deco piece goes into: one merged mesh per 16 m chunk, per size tier, per material (the
// LIMBOPHOBIA items share the material library's atlas, the Poly Haven models and pictures the deco atlas), so a
// packed room is two or three draw calls. LOD: tiny things (under 0.3 m) show only with the camera in close and near
// the view's centre, hand-sized ones (under 1 m) at mid zoom, the rest out to the draw distance. Pieces are pure
// dressing (no collision): the placers keep them off paths, doors and work spots.
//   const L = new DecoLayer(scene)
//   L.add({ kind: 'lp:hammer' | 'ph:Barrel_01' | 'pic:mars', x, y, z, ry, tag, pick }) -> id   (L.flush() rebuilds)
//   L.removeTag(tag)  L.remove(id)  L.flush()  L.update(cam)  L.count  L.near(x, z, r, filter)
//   L.lift(id) -> a standalone mesh at the piece's spot (the piece is gone from the merged mesh: salvage flies it home)
import * as THREE from 'three';
import { lpGeometry, lpInfo, lpMaterial } from './lp/index';
import { loadPh, phReady, phSize, loadPic, picSize } from './ph';
import { decoAtlas } from './atlas';

export const CHUNK = 16;
export interface Pick { name: string; item: string; n: number; icon?: string }
export interface DecoPut {
  kind: string; x: number; y: number; z: number; ry?: number; rx?: number; rz?: number; s?: number; tag?: string; pick?: Pick;
  /** hung on a wall whose outward normal is this (0 +x, 1 -x, 2 +z, 3 -z): hidden while the camera is outside that wall
   *  (the room's cutaway drops the walls on the camera's side; behind a standing wall it is unseen anyway) */
  wall?: number;
  /** the size tier to cull by (default from the model's size): 0 small, 1 medium, 2 big */
  lod?: number;
  /** a non-uniform scale (a conduit stretched along a wall, a line between two poles) */
  sv?: [number, number, number];
}
interface Piece extends DecoPut { id: number; m: THREE.Matrix4; ck: string; tier: number; r: number }
interface Chunk { key: string; ids: Set<number>; meshes: THREE.Mesh[]; dirty: boolean; cx: number; cz: number }

/** outward normals of the wall directions */
export const WALL_N: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ATTRS: [string, number][] = [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aAtlas', 4], ['aFx', 2]];
/** the size [w, h, d] of a deco kind (known before its model loads) */
export function kindSize(kind: string): [number, number, number] | null {
  const [src, k] = kind.split(':');
  if (src === 'lp') return lpInfo(k)?.size ?? null;
  if (src === 'ph') return phSize(k);
  if (src === 'pic') { const [w, h] = picSize(k); return [w, h, 0.01]; }
  return null;
}
/** [w, h, d, cx, cz]: the size and the footprint centre's offset from the model origin */
export function kindBox(kind: string): [number, number, number, number, number] | null {
  const [src, k] = kind.split(':');
  if (src === 'lp') { const i = lpInfo(k); return i ? [i.size[0], i.size[1], i.size[2], i.off[0], i.off[1]] : null; }
  const s = kindSize(kind);
  return s ? [s[0], s[1], s[2], 0, 0] : null;
}
const tierOf = (s: [number, number, number] | null) => { const L = s ? Math.max(s[0], s[1], s[2]) : 1; return L < 0.3 ? 0 : L < 1 ? 1 : 2; };
/** sync geometry for a kind, or null while it loads (the load is started) */
function geoOf(kind: string, onLoad: () => void): THREE.BufferGeometry | null | undefined {
  const [src, k] = kind.split(':');
  if (src === 'lp') return lpGeometry(k);
  if (src === 'ph') { const g = phReady(k); if (g) return g; void loadPh(k).then(onLoad); return undefined; }
  if (src === 'pic') { if (picCache.has(k)) return picCache.get(k); void loadPic(k).then((g) => { picCache.set(k, g); onLoad(); }); return undefined; }
  return null;
}
const picCache = new Map<string, THREE.BufferGeometry | null>();

/** merge (geometry, matrix) pairs into one indexed geometry carrying the deco attributes */
function merge(list: [THREE.BufferGeometry, THREE.Matrix4][]): THREE.BufferGeometry | null {
  let nv = 0, ni = 0;
  for (const [g] of list) { nv += g.getAttribute('position').count; ni += g.index ? g.index.count : g.getAttribute('position').count; }
  if (!nv) return null;
  const out: Record<string, Float32Array> = {};
  for (const [k, n] of ATTRS) out[k] = new Float32Array(nv * n);
  const idx = new Uint32Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  for (const [g, m] of list) {
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), c = P.count;
    nm.getNormalMatrix(m);
    for (let i = 0; i < c; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); out.position.set([v.x, v.y, v.z], (vo + i) * 3);
      if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); out.normal.set([v.x, v.y, v.z], (vo + i) * 3); }
    }
    for (const [k, n] of ATTRS.slice(2)) {
      const a = g.getAttribute(k) as THREE.BufferAttribute | undefined;
      if (a) out[k].set((a.array as Float32Array).subarray(0, c * n), vo * n);
      else if (k === 'color') out[k].fill(1, vo * 3, (vo + c) * 3);
    }
    if (g.index) { const I = g.index; for (let i = 0; i < I.count; i++) idx[io + i] = I.getX(i) + vo; io += I.count; }
    else { for (let i = 0; i < c; i++) idx[io + i] = vo + i; io += c; }
    vo += c;
  }
  const g = new THREE.BufferGeometry();
  for (const [k, n] of ATTRS) g.setAttribute(k, new THREE.BufferAttribute(out[k], n));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

export class DecoLayer {
  readonly root = new THREE.Group();
  private chunks = new Map<string, Chunk>();
  private pieces = new Map<number, Piece>();
  private nextId = 1;
  private pendingFlush = false;
  /** visibility: tier -> [max camera distance, max chunk distance from the view centre] */
  lod: [number, number][] = [[50, 42], [88, 80], [999, 150]];
  constructor(parent: THREE.Object3D) { this.root.name = 'deco'; parent.add(this.root); }
  get count() { return this.pieces.size; }

  add(p: DecoPut): number {
    const id = this.nextId++;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ')), p.sv ? new THREE.Vector3(...p.sv) : new THREE.Vector3().setScalar(p.s ?? 1));
    const cx = Math.floor(p.x / CHUNK), cz = Math.floor(p.z / CHUNK), ck = cx + ',' + cz;
    const sz = kindSize(p.kind);
    const piece: Piece = { ...p, id, m, ck, tier: p.lod ?? tierOf(sz), r: sz ? Math.max(sz[0], sz[2]) * 0.5 * (p.s ?? 1) : 0.3 };
    this.pieces.set(id, piece);
    let c = this.chunks.get(ck);
    if (!c) { c = { key: ck, ids: new Set(), meshes: [], dirty: true, cx: (cx + 0.5) * CHUNK, cz: (cz + 0.5) * CHUNK }; this.chunks.set(ck, c); }
    c.ids.add(id); c.dirty = true;
    return id;
  }
  remove(id: number) {
    const p = this.pieces.get(id); if (!p) return;
    this.pieces.delete(id);
    const c = this.chunks.get(p.ck); if (c) { c.ids.delete(id); c.dirty = true; }
  }
  removeTag(tag: string) { for (const p of [...this.pieces.values()]) if (p.tag === tag) this.remove(p.id); }
  has(id: number) { return this.pieces.has(id); }
  piece(id: number): Readonly<DecoPut> | null { return this.pieces.get(id) ?? null; }
  /** every piece (its footprint radius r in metres) */
  each(fn: (p: Readonly<DecoPut> & { readonly r: number }) => void) { for (const p of this.pieces.values()) fn(p); }
  /** pieces within r of (x, z), nearest first */
  near(x: number, z: number, r: number, f?: (p: Readonly<DecoPut>) => boolean): { id: number; d: number; p: Readonly<DecoPut> }[] {
    const out: { id: number; d: number; p: Readonly<DecoPut> }[] = [];
    const c0x = Math.floor((x - r) / CHUNK), c1x = Math.floor((x + r) / CHUNK), c0z = Math.floor((z - r) / CHUNK), c1z = Math.floor((z + r) / CHUNK);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const c = this.chunks.get(cx + ',' + cz); if (!c) continue;
      for (const id of c.ids) { const p = this.pieces.get(id)!; const d = Math.hypot(p.x - x, p.z - z); if (d <= r + p.r && (!f || f(p))) out.push({ id, d, p }); }
    }
    return out.sort((a, b) => a.d - b.d);
  }
  /** take a piece out of the merged mesh as its own mesh, at its spot in world space (it does not pop: it flies) */
  lift(id: number): THREE.Mesh | null {
    const p = this.pieces.get(id); if (!p) return null;
    const g = geoOf(p.kind, () => {});
    this.remove(id); this.flush();
    if (!g) return null;
    const mesh = new THREE.Mesh(g, p.kind.startsWith('lp:') ? lpMaterial() : decoAtlas().material);
    p.m.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = true;
    return mesh;
  }

  /** rebuild the chunks that changed (pieces whose model is still loading join when it arrives) */
  flush() {
    for (const c of this.chunks.values()) if (c.dirty) this.build(c);
  }
  private waiting = new Set<string>();
  /** a model arrived: rebuild the chunks that wait for one, once, a moment later */
  private later = () => {
    if (this.pendingFlush) return;
    this.pendingFlush = true;
    setTimeout(() => { this.pendingFlush = false; const ks = [...this.waiting]; this.waiting.clear(); for (const k of ks) { const c = this.chunks.get(k); if (c) this.build(c); } }, 80);
  };
  private build(c: Chunk) {
    c.dirty = false;
    for (const m of c.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    c.meshes.length = 0;
    const groups = new Map<string, [THREE.BufferGeometry, THREE.Matrix4][]>();
    for (const id of c.ids) {
      const p = this.pieces.get(id)!;
      const g = geoOf(p.kind, () => { this.waiting.add(c.key); this.later(); });
      if (g === undefined) { this.waiting.add(c.key); continue; }
      if (!g) continue;
      const key = (p.kind.startsWith('lp:') ? 'lp' : 'dx') + (p.wall !== undefined ? 'w' + p.wall : '') + p.tier;
      let l = groups.get(key); if (!l) groups.set(key, (l = []));
      l.push([g, p.m]);
    }
    for (const [key, list] of groups) {
      const g = merge(list); if (!g) continue;
      const mesh = new THREE.Mesh(g, key.startsWith('lp') ? lpMaterial() : decoAtlas().material);
      mesh.name = `deco:${c.key}:${key}`;
      mesh.castShadow = key.endsWith('2') || key.endsWith('1'); mesh.receiveShadow = true;
      mesh.userData.tier = +key.slice(-1);
      const w = /w(\d)/.exec(key); if (w) mesh.userData.wall = WALL_N[+w[1]];
      this.root.add(mesh); c.meshes.push(mesh);
    }
    if (this.lastCam) this.vis(c, this.lastCam);
  }
  private lastCam: { x: number; z: number; d: number; cx: number; cz: number } | null = null;
  private vis(c: Chunk, v: { x: number; z: number; d: number; cx: number; cz: number }) {
    const cd = Math.max(0, Math.hypot(c.cx - v.x, c.cz - v.z) - CHUNK * 0.7);
    for (const m of c.meshes) {
      const [dmax, cmax] = this.lod[m.userData.tier as number], n = m.userData.wall as [number, number] | undefined;
      let on = v.d <= dmax && cd <= cmax;
      if (on && n) { const s = m.geometry.boundingSphere!.center; on = n[0] * (v.cx - s.x) + n[1] * (v.cz - s.z) < 0; }
      m.visible = on;
    }
  }
  /** LOD: the camera's zoom and the view's centre decide which tiers of which chunks draw; wall hangings hide on the
   *  walls the camera is outside of */
  update(target: THREE.Vector3, dist: number, cam?: THREE.Vector3) {
    const v = { x: target.x, z: target.z, d: dist, cx: cam?.x ?? target.x, cz: cam?.z ?? target.z };
    const L = this.lastCam;
    if (L && Math.abs(L.x - v.x) < 1 && Math.abs(L.z - v.z) < 1 && Math.abs(L.d - v.d) < 1 && Math.abs(L.cx - v.cx) < 0.5 && Math.abs(L.cz - v.cz) < 0.5) return;
    this.lastCam = v;
    for (const c of this.chunks.values()) this.vis(c, v);
  }
  dispose() { for (const c of this.chunks.values()) for (const m of c.meshes) { m.removeFromParent(); m.geometry.dispose(); } this.chunks.clear(); this.pieces.clear(); this.root.removeFromParent(); }
}
