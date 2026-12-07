// The Blender shell kits (art-structures; V9.md 2.7 and 4): every room member comes from a .glb built by
// tools/blender/models/shell_<mat>.py. A shell model is a box of MODULES (one wall metre of one stage, a roof tile,
// a gable panel, a floor tile), each made of MEMBER nodes `<module>__<k>` in the order the builders lay them; this
// file reads each member's triangles once (module frame: x along the metre, y up, z inward; see _shell.py) and
// writes them into the room's merged buffers through the segment's frame, one Build member per .glb member, so a
// wall metre still goes up board by board, course by course, sheet by sheet. Roof and gable tiles are clipped where
// the roof's eave, ridge and gable lines cut them. Doors are their own leaf meshes on a hinge (view.ts swings them).
// Until a model has arrived (or if it fails) the stand-in kit draws that room: glbRev bumps when one lands, and
// view.ts rebuilds its rooms.
//
//   glbShellKit(look, fallback)      a ShellKit for one material (view.ts registers them)
//   glbMods(name)                    the modules of a shell model once loaded (null before), loads it on first ask
//   glbRev                           bumps each time a model arrives
import * as THREE from 'three';
import { loadGlb, GLB_EMIT_K, type GlbAsset } from '../../models/glb';
import { gbuf, F_EMIT } from '../../gfx/gbuf';
import { hashi } from '../../core/rand';
import { segMatrix, slopeMatrix, gableMatrix, R, type ShellKit, type Build, type KitCtx, type RoofGeo } from './kit';
import { KIT_MATS, WALL_H } from './common';
import type { TriSoup } from './geo';
import type { Seg, Rect } from '../grid';
import type { Piece, OpeningKind } from '../shell';
import type { FloorId } from '../materials';

export interface Member { slots: { key: string; tri: TriSoup }[] }
export class GlbMods {
  readonly mods = new Map<string, Member[]>();
  /** each module's origin in the model (a member's node pivot: the hinge of a door leaf) */
  private piv = new Map<string, THREE.Vector3>();
  constructor(readonly name: string, a: GlbAsset) {
    const body = /body=(\w+)/.exec(a.info?.notes ?? '')?.[1] ?? 'body';
    a.scene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4(), L = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
    const keyOf = (mat: THREE.Material) => {
      const slot = (mat.name.split(':').pop() || 'body');
      return slot === 'body' ? `glb:${name}` : `glb:${name}:${slot}`;
    };
    const acc = new Map<string, Map<string, { pos: number[]; nor: number[]; uv: number[] }>>();
    for (const { node, mesh } of a.meshes) {
      const [mod, ks] = node === 'body' ? [body, '0'] : node.includes('__') ? node.split('__') : [node, '0'];
      const id = `${mod}__${ks}`;
      const nodeObj = node === 'body' ? null : a.scene.getObjectByName(node);
      inv.copy(nodeObj ? nodeObj.matrixWorld : a.scene.matrixWorld).invert();
      if (!this.piv.has(mod)) this.piv.set(mod, nodeObj ? new THREE.Vector3().setFromMatrixPosition(nodeObj.matrixWorld) : new THREE.Vector3());
      L.multiplyMatrices(inv, mesh.matrixWorld);
      nm.getNormalMatrix(L);
      const g = mesh.geometry, idx = g.index, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
      if (!pa || !na || !ua) continue;
      const key = keyOf(Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
      let slots = acc.get(id);
      if (!slots) acc.set(id, (slots = new Map()));
      let s = slots.get(key);
      if (!s) slots.set(key, (s = { pos: [], nor: [], uv: [] }));
      const cnt = idx ? idx.count : pa.count;
      for (let i = 0; i < cnt; i++) {
        const j = idx ? idx.getX(i) : i;
        v.fromBufferAttribute(pa as THREE.BufferAttribute, j).applyMatrix4(L);
        n.fromBufferAttribute(na as THREE.BufferAttribute, j).applyMatrix3(nm).normalize();
        s.pos.push(v.x, v.y, v.z); s.nor.push(n.x, n.y, n.z); s.uv.push(ua.getX(j), ua.getY(j));
      }
    }
    for (const [id, slots] of acc) {
      const [mod, ks] = id.split('__'), k = Number(ks);
      let l = this.mods.get(mod);
      if (!l) this.mods.set(mod, (l = []));
      l[k] = { slots: [...slots].map(([key, s]) => ({ key, tri: { pos: new Float32Array(s.pos), nor: new Float32Array(s.nor), uv: new Float32Array(s.uv) } })) };
    }
    for (const [m, l] of this.mods) this.mods.set(m, l.filter(Boolean));
    // the materials: the model's atlas, lit (or glass, or glowing), with the members' tints in vertex colours
    const map = (a.mats.body as THREE.MeshLambertMaterial | undefined)?.map ?? null;
    const lit = gbuf(new THREE.MeshLambertMaterial({ map, vertexColors: true }), 1); lit.userData.gloss = 0.25;
    KIT_MATS[`glb:${name}`] = { material: lit };
    const gm = (a.mats.glass as THREE.MeshLambertMaterial | undefined)?.map ?? map;
    KIT_MATS[`glb:${name}:glass`] = { material: gbuf(new THREE.MeshLambertMaterial({ map: gm, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 0), shadow: false };
    const em = (a.mats.emit as THREE.MeshBasicMaterial | undefined)?.map ?? map;
    KIT_MATS[`glb:${name}:emit`] = { material: gbuf(new THREE.MeshBasicMaterial({ map: em, vertexColors: true, color: new THREE.Color(1, 1, 1).multiplyScalar(GLB_EMIT_K) }), F_EMIT), shadow: false };
  }
  pivot(mod: string) { return this.piv.get(mod) ?? new THREE.Vector3(); }
  has(mod: string) { return (this.mods.get(mod)?.length ?? 0) > 0; }
  get(mod: string): Member[] { return this.mods.get(mod) ?? []; }
}

const LIB = new Map<string, GlbMods | null | 'loading'>();
export let glbRev = 0;
/** the modules of a model once it has arrived (starts the load on first ask) */
export function glbMods(name: string): GlbMods | null {
  const x = LIB.get(name);
  if (x === undefined) {
    LIB.set(name, 'loading');
    loadGlb(name).then((a) => {
      try { LIB.set(name, a ? new GlbMods(name, a) : null); } catch (e) { console.warn('rooms: glb kit', name, e); LIB.set(name, null); }
      glbRev++;
    });
    return null;
  }
  return x === 'loading' ? null : x;
}

// ------------------------------------------------------------------ writing members
const _t = new THREE.Matrix4();
/** a frame times a translation (and an optional x scale about the origin) */
const tr = (F: THREE.Matrix4, x: number, y: number, z: number, sx = 1, sz = 1) => new THREE.Matrix4().multiplyMatrices(F, _t.makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(sx, 1, sz)));
/** module x 0..1 onto [a0, a1] along the wall */
const span = (F: THREE.Matrix4, a0: number, a1: number) => tr(F, a0, 0, 0, a1 - a0);

/** write every member of a module (each its own Build member), or one member k */
function put(b: Build, L: GlbMods, mod: string, piece: number, M: THREE.Matrix4 | THREE.Matrix4[], o: { slide?: number; r?: R; clip?: number[][] | ((i: number) => number[][] | undefined); tint?: [number, number] } = {}) {
  const Ms = Array.isArray(M) ? M : [M];
  const mem = L.get(mod);
  for (const m of mem) {
    b.begin(piece, o.slide ?? 0.4);
    const t = o.r ? o.r.range(o.tint?.[0] ?? 0.9, o.tint?.[1] ?? 1.04) : 1;
    Ms.forEach((Mi, i) => {
      const clip = typeof o.clip === 'function' ? o.clip(i) : o.clip;
      for (const s of m.slots) b.g(s.key).tris(s.tri, Mi, t, clip);
    });
  }
  return mem.length;
}

// ------------------------------------------------------------------ the looks
/** a fitting model, how far out of the wall line it sits (z) and the modules the wall's own frame makes needless */
export interface Fit { model: string; z: number; skip?: string[] }
export interface Look {
  model: string;
  /** where a stage's module runs along the metre [a0, a1] (corners: covered by one wall, the other stops short) */
  foot(s: Seg): [number, number]; frame(s: Seg): [number, number]; clad(s: Seg): [number, number];
  /** a pier module under this metre's start */
  pier?(s: Seg): boolean;
  /** a start post (st0) on a metre with no corner */
  post(s: Seg): boolean;
  /** the plain frame module for this metre (fr, or frb with a brace) */
  frameMod?(s: Seg): string;
  /** the fittings: the door leaf, window and port models and how far out of the wall line they sit (z) */
  door: Fit; window: Fit; port: Fit;
  roof: 'gable' | 'slab';
}
const ends = (outer: number, inner: number) => (s: Seg): [number, number] => [
  s.corner0 === 'convex' ? -outer : s.corner0 === 'concave' ? outer : 0,
  s.corner1 === 'convex' ? 1 - inner : s.corner1 === 'concave' ? 1 + inner : 1,
];
const plateEnds = (d: number) => (s: Seg): [number, number] => [0, s.corner1 === 'convex' ? 1 - d : s.corner1 === 'concave' ? 1 + d : 1];
export const LOOKS: Record<string, Look> = {
  plank: {
    model: 'shell_plank', foot: plateEnds(0.1), frame: plateEnds(0.1),
    clad: (s) => [s.corner0 === 'concave' ? 0.036 : 0, 1],
    pier: (s) => !!s.corner0 || s.along % 2 === 0 || s.along === s.sideLen - 1,
    post: () => true, frameMod: (s) => (s.along === 0 && s.sideLen >= 2 ? 'frb' : 'fr'),
    door: { model: 'door_wood', z: -0.04, skip: ['lining'] }, window: { model: 'window_wood', z: 0.0 }, port: { model: 'door_port', z: 0 }, roof: 'gable',
  },
  brick: {
    model: 'shell_brick', foot: ends(0.18, 0.16), frame: ends(0.12, 0.1), clad: ends(0.12, 0.1), post: () => false,
    door: { model: 'door_wood', z: -0.03 }, window: { model: 'window_wood', z: -0.05 }, port: { model: 'door_port', z: 0 }, roof: 'gable',
  },
  sheet_iron: {
    model: 'shell_sheet', foot: ends(0.08, 0.08), frame: (s) => [s.corner0 === 'concave' ? 0.04 : 0, 1],
    clad: (s) => [s.corner0 === 'convex' ? -0.04 : s.corner0 === 'concave' ? 0.064 : 0, 1],
    pier: (s) => !!s.corner0 || s.along % 2 === 0, post: () => true,
    door: { model: 'door_steel', z: -0.06, skip: ['lining'] }, window: { model: 'window_steel', z: -0.02 }, port: { model: 'door_port', z: 0 }, roof: 'gable',
  },
  concrete: {
    model: 'shell_concrete', foot: ends(0.18, 0.2), frame: ends(0, 0.06), clad: ends(0.1, 0.12), post: () => false,
    door: { model: 'door_steel', z: -0.04 }, window: { model: 'window_steel', z: -0.04 }, port: { model: 'door_port', z: 0 }, roof: 'slab',
  },
  steel: {
    model: 'shell_steel', foot: ends(0.1, 0.12), frame: (s) => [s.corner0 === 'concave' ? 0.04 : 0, 1],
    clad: (s) => [s.corner0 === 'convex' ? -0.046 : s.corner0 === 'concave' ? 0.046 : 0, 1],
    pier: (s) => !!s.corner0 || s.along % 2 === 0, post: (s) => s.along % 2 === 0,
    door: { model: 'door_steel', z: -0.07, skip: ['lining'] }, window: { model: 'window_steel', z: -0.02 }, port: { model: 'door_port', z: 0 }, roof: 'gable',
  },
};
const FLOOR_MOD: Record<FloorId, string> = { plank: 'fl_plank', brick: 'fl_brick', sheet: 'fl_sheet', concrete: 'fl_concrete', steel: 'fl_steel' };

/** how far a wing's roof runs on into the main rect (common.ts wingInto) */
function wingInto(c: KitCtx, g: RoofGeo) {
  if (!g.rf.open[0] && !g.rf.open[1]) return 0;
  const m = c.plan.outline.rects[0];
  return Math.max(0, Math.min(g.rf.span / 2 + 0.1, (g.rf.axis === 'x' ? m.w : m.d) - 0.1));
}
function wingOnSide(c: KitCtx, g: RoofGeo, side: 0 | 1, s0: number, s1: number) {
  if (g.rf.rect !== 0) return false;
  const r = g.r, ax = g.rf.axis;
  return c.plan.outline.rects.slice(1).some((w) => ax === 'x'
    ? (side === 0 ? w.z + w.d === r.z : w.z === r.z + r.d) && w.x < s1 && w.x + w.w > s0
    : (side === 0 ? w.x + w.w === r.x : w.x === r.x + r.w) && w.z < s1 && w.z + w.d > s0);
}

/** integer tile offsets covering [a, b] for tiles spanning [o + t0, o + t1] */
function tiles(a: number, b: number, t0: number, t1: number): number[] {
  const out: number[] = [];
  for (let o = Math.floor(a - t1 + 1e-6); o + t0 < b - 1e-6; o++) if (o + t1 > a + 1e-6) out.push(o);
  return out;
}

export function glbShellKit(look: Look, fb: ShellKit): ShellKit {
  const lib = () => glbMods(look.model);
  const kit: ShellKit = {
    mats: KIT_MATS,
    site: fb.site,
    scaffold(b, c) {
      const S = glbMods('scaffold_bay');
      if (!S) return;
      // bays outside each straight run: 2 m bays, a 1 m bay to finish an odd run
      const segs = c.plan.segs, r = new R(c.plan.segs.length, 5);
      for (const s of segs) {
        if (s.along % 2 !== 0) continue;
        const left = s.sideLen - s.along, F = segMatrix(s, c.y);
        const mod = left >= 2 ? 'bay2' : 'bay1';
        // not into the other wing at a concave corner
        const end = segs.find((q) => q.side === s.side && q.along === Math.min(s.sideLen - 1, s.along + (left >= 2 ? 1 : 0)));
        if ((s.along === 0 && s.corner0 === 'concave') || end?.corner1 === 'concave' || !S.has(mod)) continue;
        put(b, S, mod, -2, F, { slide: 0, r, tint: [0.92, 1.04] });
        // the standards that close the run
        const len = left >= 2 ? 2 : 1;
        if (s.along + len >= s.sideLen && S.has('bay_end')) put(b, S, 'bay_end', -2, tr(F, len, 0, 0), { slide: 0, r, tint: [0.92, 1.04] });
      }
    },
    footing(b, c, p, s) {
      const L = lib();
      if (!L || !L.has('ft')) return fb.footing(b, c, p, s);
      const F = segMatrix(s, c.y), r = new R(p.i, 3);
      if (look.pier?.(s) && L.has('pier')) put(b, L, 'pier', p.i, F, { slide: 0.25, r });
      const [a0, a1] = look.foot(s);
      put(b, L, 'ft', p.i, span(F, a0, a1), { slide: 0.3, r });
    },
    frame(b, c, p, s) {
      const L = lib();
      if (!L || !L.has('fr')) return fb.frame(b, c, p, s);
      const F = segMatrix(s, c.y), r = new R(p.i, 4), op = c.openingOn(s.i);
      const post = s.corner0 === 'convex' ? 'vex' : s.corner0 === 'concave' ? 'cave' : look.post(s) ? 'st0' : null;
      if (post && L.has(post)) put(b, L, post, p.i, F, { slide: 0.5, r });
      const [a0, a1] = look.frame(s);
      const mod = op ? 'fr_' + op : look.frameMod?.(s) ?? 'fr';
      put(b, L, L.has(mod) ? mod : 'fr', p.i, span(F, a0, a1), { slide: 0.45, r });
    },
    clad(b, c, p, s) {
      const L = lib();
      if (!L || !L.has('cl_a')) return fb.clad(b, c, p, s);
      const F = segMatrix(s, c.y), r = new R(p.i, 5), op = c.openingOn(s.i);
      const [a0, a1] = look.clad(s);
      const mod = op ? 'cl_' + op : (hashi(s.i, Math.round(s.x0), Math.round(s.z0)) & 1) && L.has('cl_b') ? 'cl_b' : 'cl_a';
      put(b, L, L.has(mod) ? mod : 'cl_a', p.i, span(F, a0, a1), { slide: 0.4, r, tint: [0.86, 1.06] });
      const corner = s.corner0 === 'convex' ? 'cvex' : s.corner0 === 'concave' ? 'ccave' : null;
      if (corner && L.has(corner)) put(b, L, corner, p.i, F, { slide: 0.35, r });
    },
    roof(b, c, p, g) {
      const L = lib();
      if (look.roof === 'slab') { if (!L || !L.has('slab')) return fb.roof(b, c, p, g); return slab(b, c, p, g, L); }
      if (!L || !L.has('rf_deck')) return fb.roof(b, c, p, g);
      gableRoof(b, c, p, g, L);
    },
    floor(b, c, p, r) {
      const L = glbMods('shell_floor'), mod = FLOOR_MOD[c.plan.floor ?? 'plank'];
      if (!L || !L.has(mod)) return fb.floor(b, c, p, r);
      floorStrip(b, c, p, r, L, mod);
    },
    opening(b, c, p, s, kind) {
      const fit = look[kind], L = glbMods(fit.model);
      if (!L) return fb.opening(b, c, p, s, kind);
      fitting(b, c, p, s, kind, L, fit);
    },
  };
  return kit;
}

// ------------------------------------------------------------------ roofs
function gableRoof(b: Build, c: KitCtx, p: Piece, g: RoofGeo, L: GlbMods) {
  const k = p.strip!, last = k === g.rf.len - 1, y = c.y, r = new R(p.i, 31);
  const Ls = (g.rf.span / 2 + g.eave) / g.cos;
  const gab = p.gable ?? [];
  const into = wingInto(c, g);
  const u0 = -0.5 - (gab.includes(0) ? g.gableOh : 0) - (k === 0 && g.rf.open[0] ? into : 0);
  const u1 = 0.5 + (gab.includes(1) ? g.gableOh : 0) + (last && g.rf.open[1] ? into : 0);
  const frames = ([0, 1] as const).map((sd) => slopeMatrix(g, sd, k, y));
  const ridge = (oz: number) => [0, -g.tan, -1, 0.002 + oz];
  const tileSets = frames.map((F) => {
    const xa = Math.min(F.xs * u0, F.xs * u1), xb = Math.max(F.xs * u0, F.xs * u1);
    const Ms: THREE.Matrix4[] = [], clips: number[][][] = [];
    for (const ox of tiles(xa, xb, -0.5, 0.5)) for (let oz = 0; oz < Ls - 1e-6; oz++) {
      Ms.push(tr(F.M, ox, 0, oz));
      clips.push([[1, 0, 0, xb - ox], [-1, 0, 0, -(xa - ox)], [0, 0, 1, Ls - oz], ridge(oz)]);
    }
    return { Ms, clips, xa, xb, F };
  });
  const tiled = (mod: string, slide: number) => {
    if (!L.has(mod)) return;
    for (const T of tileSets) put(b, L, mod, p.i, T.Ms, { slide, r, clip: (i) => T.clips[i], tint: [0.88, 1.04] });
  };
  tiled('rf_frame', 0.3);
  tiled('rf_deck', 0.25);
  for (const T of tileSets) {
    // the eave (fascia and gutter) and the ridge cap, a metre at a time along the strip
    const row = (mod: string, z: number) => {
      if (!L.has(mod)) return;
      const os = tiles(T.xa, T.xb, -0.5, 0.5);
      put(b, L, mod, p.i, os.map((ox) => tr(T.F.M, ox, 0, z)), { slide: 0.2, r, clip: (i) => [[1, 0, 0, T.xb - os[i]], [-1, 0, 0, -(T.xa - os[i])], ...(z === 0 ? [ridge(0)] : [])] });
    };
    row('rf_eave', Ls);
    row('rf_ridge', 0);
    // barge boards down the gable edges (the module's outer face is its -x side: mirrored at the +x edge)
    if (L.has('rf_barge')) for (const e of gab) {
      const u = e === 0 ? u0 : u1, x = T.F.xs * u, out = Math.sign(x) || 1;
      const Ms: THREE.Matrix4[] = [], clips: number[][][] = [];
      for (let oz = 0; oz < Ls - 1e-6; oz++) { Ms.push(tr(T.F.M, x, 0, oz, out > 0 ? -1 : 1)); clips.push([[0, 0, 1, Ls - oz], ridge(oz)]); }
      put(b, L, 'rf_barge', p.i, Ms, { slide: 0.2, r, clip: (i) => clips[i] });
    }
  }
  // gable infill on the closed ends: wall panels clipped to the roof line
  if (L.has('gable')) for (const e of gab) {
    const G = gableMatrix(g, e as 0 | 1, c.y), sp = g.rf.span, t = g.tan;
    const Ms: THREE.Matrix4[] = [], clips: number[][][] = [];
    for (let a = 0; a < sp; a++) { Ms.push(tr(G, a, WALL_H, 0)); clips.push([[-t, 1, 0, a * t], [t, 1, 0, (sp - a) * t]]); }
    put(b, L, 'gable', p.i, Ms, { slide: 0.2, r: new R(p.i, e, 9), clip: (i) => clips[i] });
  }
}

/** a flat slab strip with its parapets (concrete) */
function slab(b: Build, c: KitCtx, p: Piece, g: RoofGeo, L: GlbMods) {
  const r0 = g.r, k = p.strip!, y = c.y + WALL_H, ax = g.rf.axis, R0 = new R(p.i, 7);
  const s0 = (ax === 'x' ? r0.x : r0.z) + k, s1 = s0 + 1;
  const c0 = (ax === 'x' ? r0.z : r0.x) - 0.15, c1 = (ax === 'x' ? r0.z + r0.d : r0.x + r0.w) + 0.15;
  const last = k === g.rf.len - 1;
  const ext0 = (p.gable ?? []).includes(0) ? 0.15 : k === 0 && g.rf.open[0] ? -0.15 : 0;
  const ext1 = (p.gable ?? []).includes(1) ? 0.15 : last && g.rf.open[1] ? -0.15 : 0;
  // a frame whose local x runs along the ridge axis and z across it (y up)
  const frame = (s: number, cc: number, flipZ = false) => {
    const X = ax === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), Z = ax === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    if (flipZ) Z.negate();
    const P = ax === 'x' ? new THREE.Vector3(s, y, cc) : new THREE.Vector3(cc, y, s);
    return new THREE.Matrix4().makeBasis(X, new THREE.Vector3(0, 1, 0), Z).setPosition(P);
  };
  const sa = s0 - ext0, sb = s1 + ext1;
  {
    const Ms: THREE.Matrix4[] = [], clips: number[][][] = [];
    for (const os of tiles(sa, sb, 0, 1)) for (const oc of tiles(c0, c1, 0, 1)) { Ms.push(frame(os, oc)); clips.push([[1, 0, 0, sb - os], [-1, 0, 0, -(sa - os)], [0, 0, 1, c1 - oc], [0, 0, -1, -(c0 - oc)]]); }
    put(b, L, 'slab', p.i, Ms, { slide: 0.25, r: R0, clip: (i) => clips[i], tint: [0.92, 1.03] });
  }
  if (!L.has('parapet')) return;
  const run = (a: number, bb: number, F: (o: number) => THREE.Matrix4) => {
    const os = tiles(a, bb, 0, 1);
    put(b, L, 'parapet', p.i, os.map(F), { slide: 0.2, r: R0, clip: (i) => [[1, 0, 0, bb - os[i]], [-1, 0, 0, -(a - os[i])]] });
  };
  if (!wingOnSide(c, g, 0, s0, s1)) run(sa, sb, (o) => frame(o, c0));
  if (!wingOnSide(c, g, 1, s0, s1)) run(sa, sb, (o) => frame(o, c1, true));
  // closed ends: a parapet across the strip's end, its outside facing out along the ridge axis
  const across = (sEnd: number, dir: 1 | -1) => {
    const X = ax === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), Z = (ax === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).multiplyScalar(dir);
    const os = tiles(c0, c1, 0, 1);
    const M = (o: number) => { const P = ax === 'x' ? new THREE.Vector3(sEnd, y, o) : new THREE.Vector3(o, y, sEnd); return new THREE.Matrix4().makeBasis(X, new THREE.Vector3(0, 1, 0), Z).setPosition(P); };
    put(b, L, 'parapet', p.i, os.map(M), { slide: 0.2, r: R0, clip: (i) => [[1, 0, 0, c1 - os[i]], [-1, 0, 0, -(c0 - os[i])]] });
  };
  if (ext0 > 0) across(sa, 1);
  if (ext1 > 0) across(sb, -1);
  if (k === 0 && L.has('scupper')) put(b, L, 'scupper', p.i, frame(s0 + 0.5, c1, true), { slide: 0.2, r: R0 });
}

// ------------------------------------------------------------------ floors
function floorStrip(b: Build, c: KitCtx, p: Piece, r: Rect, L: GlbMods, mod: string) {
  const z0 = r.z + p.strip!, Ms: THREE.Matrix4[] = [];
  for (let x = r.x; x < r.x + r.w - 1e-3; x++) Ms.push(new THREE.Matrix4().makeTranslation(x, c.y, z0));
  put(b, L, mod, p.i, Ms, { slide: 0.15, r: new R(p.i, 13), tint: [0.9, 1.04] });
}

// ------------------------------------------------------------------ fittings
/** a window or port is written into the buffers; a door's fixed parts too, its leaf goes on a hinge (Build.leaves) */
function fitting(b: Build, c: KitCtx, p: Piece, s: Seg, kind: OpeningKind, L: GlbMods, fit: Fit) {
  const F = segMatrix(s, c.y), M = tr(F, 0, 0, fit.z), r = new R(p.i, 21);
  for (const [mod] of L.mods) {
    if (mod === 'leaf' || fit.skip?.includes(mod)) continue;
    put(b, L, mod, p.i, M, { slide: kind === 'door' ? 0.15 : 0.25, r, tint: [0.94, 1.03] });
  }
  if (kind === 'door' && L.has('leaf')) {
    // the leaf's member is in the hinge frame already (its node's pivot is the hinge): place that frame
    const piv = L.pivot('leaf');
    const H = tr(M, piv.x, piv.y, piv.z);
    for (const m of L.get('leaf')) b.leaves.push({ piece: p.i, M: H, soups: m.slots, swing: 1 });
  }
}
void ({} as Piece);
