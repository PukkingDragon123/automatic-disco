// Shell kits: how each material's pieces look. A kit turns the plan's pieces (rooms/shell.ts) into members (a stud,
// a board, a sheet) written into per-material geometry buffers; each member is a SUB-PIECE the view slides up on its
// own as the piece's share of delivered units is laid. These are the R1 stand-ins (library pixel textures on real
// construction: footings, studs, plates, lapped boards with nails, rafters, battens); art-structures' Blender wall
// kits replace them by calling registerShellKit(mat, kit) (a kit may write a .glb mesh's triangles with GeoBuf.mesh).
import * as THREE from 'three';
import { GeoBuf, type FaceOpts, type TriSoup } from './geo';
import type { Plan, Piece, RoofSpec, OpeningKind } from '../shell';
import type { Seg, Rect } from '../grid';
import type { ShellMatId } from '../materials';
import { matInfo } from '../../gfx/mat';
import { hashi } from '../../core/rand';

/** a material slot of a kit: a library texture (matMaterial at the geometry's metre uvs) or a ready material */
export interface KitMat {
  tex?: string; hd?: 1 | 2 | 4; color?: number; transparent?: boolean; opacity?: number; flag?: number; material?: THREE.Material; shadow?: boolean;
  /** a fixed v offset (metres): a single-board texture centred on every member, so its edges land on the member's edges */
  vOff?: number;
}

export interface Sub { piece: number; k: number; key: string; ranges: { key: string; a: number; b: number }[]; slide: number; seed: number }
/** a door leaf: its own meshes on a hinge (it swings), shown once its piece is laid. `M` is the hinge frame in room
 *  space (the leaf turns about its local y), the soups are in that frame */
export interface Leaf { piece: number; M: THREE.Matrix4; soups: { key: string; tri: TriSoup }[]; /** the side it opens to (+1 inward) */ swing: number }

/** what a kit writes into: one GeoBuf per material slot, members grouped into sub-pieces */
export class Build {
  bufs = new Map<string, GeoBuf>();
  subs: Sub[] = [];
  leaves: Leaf[] = [];
  private cur: Sub | null = null;
  private marks = new Map<string, number>();
  constructor(readonly mats: Record<string, KitMat>) {}
  /** start a new member of `piece` (slides up by `slide` metres when it appears) */
  begin(piece: number, slide = 0.45) {
    this.close();
    const k = this.subs.filter((s) => s.piece === piece).length;
    this.cur = { piece, k, key: `${piece}:${k}`, ranges: [], slide, seed: hashi(piece, k, 77) };
    this.subs.push(this.cur);
    this.marks.clear();
    for (const [key, b] of this.bufs) this.marks.set(key, b.count);
  }
  /** the buffer of a material slot (registers the open member's range) */
  g(key: string): GeoBuf {
    let b = this.bufs.get(key);
    if (!b) { b = new GeoBuf(); this.bufs.set(key, b); }
    if (this.cur && !this.marks.has(key)) this.marks.set(key, b.count);
    return b;
  }
  /** close the open member: record what it wrote */
  close() {
    if (!this.cur) return;
    for (const [key, a] of this.marks) { const b = this.bufs.get(key)!.count; if (b > a) this.cur.ranges.push({ key, a, b }); }
    this.cur = null; this.marks.clear();
  }
  /** texture repeat (metres) of a slot, for FaceOpts.rep */
  rep(key: string): [number, number] {
    const m = this.mats[key];
    const i = m?.tex ? matInfo(m.tex) : null;
    return i ? [i.mw, i.mh] : [1, 1];
  }
  /** FaceOpts for a slot with a tint and a grain */
  o(key: string, grain: FaceOpts['grain'] = 'x', tint: FaceOpts['tint'] = 1, off: [number, number] = [0, 0], faces?: string): FaceOpts {
    const v = this.mats[key]?.vOff;
    return { rep: this.rep(key), grain, tint, off: v === undefined ? off : [off[0], v], faces };
  }
}

/** a deterministic random stream for a member */
export class R {
  private s: number;
  constructor(...k: number[]) { this.s = hashi(k[0] ?? 0, k[1] ?? 0, k[2] ?? 0) || 1; }
  next() { this.s = (Math.imul(this.s ^ (this.s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return this.s / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
}

/** everything a kit needs about the room */
export interface KitCtx {
  plan: Plan; y: number; mat: ShellMatId;
  /** the opening on a segment (by index), if any */
  openingOn(seg: number): OpeningKind | null;
}

/** a wall segment's frame: x along the wall (0..1), y up from the room floor level, z INWARD (the outside face is z < 0) */
export function segMatrix(s: Seg, y: number): THREE.Matrix4 {
  const U = new THREE.Vector3(s.dx, 0, s.dz), Y = new THREE.Vector3(0, 1, 0), W = new THREE.Vector3().crossVectors(U, Y);
  return new THREE.Matrix4().makeBasis(U, Y, W).setPosition(s.x0, y, s.z0);
}
const _t = new THREE.Matrix4();
/** a box from local ranges in a frame (a0..a1 along, y0..y1, z0..z1) */
export function sbox(buf: GeoBuf, F: THREE.Matrix4, a0: number, a1: number, y0: number, y1: number, z0: number, z1: number, o: FaceOpts, abs = false) {
  const c: [number, number, number] = [(a0 + a1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  _t.makeTranslation(c[0], c[1], c[2]);
  buf.box(a1 - a0, y1 - y0, z1 - z0, new THREE.Matrix4().multiplyMatrices(F, _t), abs ? { ...o, abs: c } : o);
}
/** a frame times a local transform */
export const at = (F: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().multiplyMatrices(F, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')), new THREE.Vector3(1, 1, 1)));

/** the hole an opening cuts in its 1 m segment (local along a, height y) */
export const HOLES: Record<OpeningKind, { a0: number; a1: number; y0: number; y1: number }> = {
  door: { a0: 0.1, a1: 0.9, y0: 0.15, y1: 2.2 },
  window: { a0: 0.15, a1: 0.85, y0: 1.0, y1: 2.0 },
  port: { a0: 0.15, a1: 0.85, y0: 0.15, y1: 0.95 },
};

/** the wall's length adjustments at its corners, so members meet without overlapping (see plank.ts) */
export function plateEnds(s: Seg, depth: number): [number, number] {
  // a convex end is covered by the next wall's start; a concave end reaches past the vertex to close the inside corner
  const a1 = s.corner1 === 'convex' ? 1 - depth : s.corner1 === 'concave' ? 1 + depth : 1;
  return [0, a1];
}

/** the roof geometry of one rect: pitch, ridge height, how far the eaves and gables overhang */
export interface RoofGeo { rf: RoofSpec; r: Rect; pitch: number; tan: number; cos: number; rise: number; eave: number; gableOh: number; wallH: number }
export function roofGeo(rf: RoofSpec, r: Rect, pitchDeg = 30, wallH = 3): RoofGeo {
  const pitch = (pitchDeg * Math.PI) / 180, tan = Math.tan(pitch);
  return { rf, r, pitch, tan, cos: Math.cos(pitch), rise: (rf.span / 2) * tan, eave: 0.3, gableOh: 0.22, wallH };
}
/**
 * A roof slope's frame: origin on the ridge line at the middle of strip `strip` (along-ridge metres from the rect's
 * start), on the rafters' underside plane; +z runs down the slope outward, +y is the roof normal (up), x along the
 * ridge. `xs` is +1 when local +x points toward increasing strips, -1 when it points back. side 0 = the low eave.
 */
export function slopeMatrix(g: RoofGeo, side: 0 | 1, strip: number, y: number): { M: THREE.Matrix4; xs: number } {
  const { rf, r } = g;
  const yR = y + g.wallH + g.rise, s = side === 1 ? 1 : -1;
  const along = rf.axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const out = rf.axis === 'x' ? new THREE.Vector3(0, 0, s) : new THREE.Vector3(s, 0, 0);
  const Z = out.clone().multiplyScalar(g.cos).add(new THREE.Vector3(0, -Math.sin(g.pitch), 0));
  const N = out.clone().multiplyScalar(Math.sin(g.pitch)).add(new THREE.Vector3(0, g.cos, 0));
  const X = new THREE.Vector3().crossVectors(N, Z);
  const P = rf.axis === 'x' ? new THREE.Vector3(r.x + strip + 0.5, yR, r.z + r.d / 2) : new THREE.Vector3(r.x + r.w / 2, yR, r.z + strip + 0.5);
  return { M: new THREE.Matrix4().makeBasis(X, N, Z).setPosition(P), xs: Math.sign(X.dot(along)) };
}
/** the gable end wall's frame: x across the span (0 at the low-coordinate eave), y up, z inward (outside z < 0) */
export function gableMatrix(g: RoofGeo, end: 0 | 1, y: number): THREE.Matrix4 {
  const { rf, r } = g;
  const U = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3();
  if (rf.axis === 'x') {
    // the west end (end 0) faces -x; walking along it with the inside (+x) on the right is south -> north
    if (end === 0) { U.set(0, 0, -1); P.set(r.x, y, r.z + r.d); } else { U.set(0, 0, 1); P.set(r.x + r.w, y, r.z); }
  } else if (end === 0) { U.set(1, 0, 0); P.set(r.x, y, r.z); } else { U.set(-1, 0, 0); P.set(r.x + r.w, y, r.z + r.d); }
  const W = new THREE.Vector3().crossVectors(U, Y);
  return new THREE.Matrix4().makeBasis(U, Y, W).setPosition(P);
}

/** a kit: one function per piece kind; `p` is the plan piece being built */
export interface ShellKit {
  mats: Record<string, KitMat>;
  /** stakes and string while the site is only staked out (piece -1) */
  site(b: Build, c: KitCtx): void;
  /** the scaffold round the walls while the frame, cladding and roof go up (piece -2) */
  scaffold?(b: Build, c: KitCtx): void;
  footing(b: Build, c: KitCtx, p: Piece, s: Seg): void;
  frame(b: Build, c: KitCtx, p: Piece, s: Seg): void;
  clad(b: Build, c: KitCtx, p: Piece, s: Seg): void;
  roof(b: Build, c: KitCtx, p: Piece, g: RoofGeo): void;
  floor(b: Build, c: KitCtx, p: Piece, r: Rect): void;
  opening(b: Build, c: KitCtx, p: Piece, s: Seg, kind: OpeningKind): void;
}
const KITS = new Map<ShellMatId, ShellKit>();
export function registerShellKit(mat: ShellMatId, kit: ShellKit) { KITS.set(mat, kit); }
export const shellKit = (mat: ShellMatId): ShellKit | null => KITS.get(mat) ?? KITS.get('plank') ?? null;
