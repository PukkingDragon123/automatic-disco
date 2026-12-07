// CYBER PARTS ON THE CREATURE STANDARD (art-cyber, V9.md section 4): the machinery of a cyborg worker is modelled in
// Blender (tools/blender/models: cy_*.py one model per catalog part, implant_neural.py the four neural implants,
// cy_spine.py the spine socket with its cable kit and skin staple, cy_stump.py the cuff and socket cup of a cut limb;
// _cyber.py documents the node frames) and fitted here onto a realistic body (anatomy/real/cyber.ts fitCyber), vertex
// by vertex, by the prefix of each node's name:
//   body, w_*  WRAP     laid on the hide (x across, y out of the skin, z along the tube) and skinned with it
//   g_*        GIRTH    a WRAP all the way round (x an angle times GIRTH_R)
//   m_*, mg_*  MOUNT    rigid in the surface frame at its pivot's place on the hide (mg_: the pivot on a GIRTH band)
//   other      RIGID / STRETCH, placed by the rules below (struts and rams between joints, a rack on posts, a foot)
// The hide is read as TUBES (trunk, neck, head, each cut leg): an axis through the body part and a polar table of its
// outermost vertices (radius and skin weights per station and angle), so every part lands on the creature's own surface
// and deforms with it. The named sockets place the parts: back (the spine socket over the withers), hips (the power
// pack), the eyes (head gear, the skull implants behind them), mid (a splice's extra arms take tool arms in place of
// their forearms). Every fitted beast wears the spine socket; every powered part runs an armoured cable over the hide
// to it, clipped down every ~30 cm. A cut limb (hydraulic legs, digging claws, a tool arm on an extra arm) is hidden
// from the cut down and wears the stump's cuff and socket cup. A splice's graft seams are stapled shut. The cy_paint
// zone (alpha 254 in the atlases) takes the worker's role livery (catalog.ts LIVERY); the status lamps (alpha 200) glow
// through the creature shader.
//   cyModels(design) the .glb names a design needs   cyLoad(names) / cyReady(names)   fitParts(FitIn) -> FitOut | null
import * as THREE from 'three';
import { loadGlb, glbReady, glbInfo, type GlbAsset } from '../../models/glb';
import { RAMPS } from '../../art/palette';
import type { Design } from '../design';
import type { Rig } from '../morph';
import { CYBER, LIVERY } from './catalog';
import { workerProfile } from './roles';
import { creatureTexture } from '../anatomy/real/paint';

export type V3 = [number, number, number];
type Wt = { j: number[]; w: number[] };
type Pt = { p: V3; w: Wt };
type Map3 = (q: V3, n: V3) => { p: V3; n: V3; s: Wt };

// the Blender kit's constants (_cyber.py, cy_head.py, cy_legs.py, cy_back.py)
const GIRTH_R = 0.5, STRETCH_L = 0.5, EYE_X = 0.16, FOOT_Y = 0.12, RACK_X = 0.3, RACK_Z = 0.34, TOOL_REACH = 0.37;
const TAU = Math.PI * 2;

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a: V3, f: V3 = [0, 1, 0]): V3 => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : f; };
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrapA = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
/** the part of v square to u (u a unit vector) */
const perp = (v: V3, u: V3): V3 => sub(v, scl(u, dot(v, u)));

// ------------------------------------------------------------------------------------------------ the models
/** a neural implant's model (implants.ts NEURAL ids) */
const NEURAL_MODEL: Record<string, string> = { neural_tab: 'implant_tab', cortex_chip: 'implant_chip', cortex_lattice: 'implant_lattice', mind_crown: 'implant_crown' };
const TOOLS = ['cy_drill', 'cy_saw', 'cy_welder', 'cy_gripper'];
/** a fitted id the sculptor draws: a catalog part or a neural implant */
export const isCyFit = (id: string) => !!CYBER[id] || id in NEURAL_MODEL;

/** the .glb models a design's machinery needs (the spine socket with every fit and on every splice: its staples) */
export function cyModels(d: Design): string[] {
  const fit = (d.fit ?? []).filter(isCyFit), out = new Set<string>();
  if (fit.length || d.splice) out.add('cy_spine');
  for (const id of fit) {
    out.add(NEURAL_MODEL[id] ?? id);
    if (id === 'cy_hydfore' || id === 'cy_hydhind' || id === 'cy_digclaw' || TOOLS.includes(id)) out.add('cy_stump');
  }
  return [...out];
}
const settled = new Set<string>();
/** fetch the models (resolves when every one has arrived or failed) */
export function cyLoad(names: string[]): Promise<void> {
  return Promise.all(names.map((n) => loadGlb(n).then(() => { settled.add(n); }))).then(() => undefined);
}
export const cyReady = (names: string[]) => names.every((n) => settled.has(n) || !!glbReady(n));

interface NodeGeo { P: Float32Array; N: Float32Array; UV: Float32Array; I: Uint32Array }
interface PartSrc { name: string; nodes: Map<string, NodeGeo>; at: Record<string, V3>; img: { data: Uint8ClampedArray; w: number; h: number } }
const SRC = new Map<string, PartSrc | null>();

/** a model's geometry per node (in model space) and its atlas' pixels, read once */
function partSrc(name: string): PartSrc | null {
  if (SRC.has(name)) return SRC.get(name)!;
  const a = glbReady(name);
  if (!a) return null;
  const s = extract(a);
  SRC.set(name, s);
  return s;
}
function extract(a: GlbAsset): PartSrc | null {
  const acc = new Map<string, { P: number[]; N: number[]; UV: number[]; I: number[] }>();
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let img: { width: number; height: number } | null = null;
  for (const { node, mesh, matrix } of a.meshes) {
    const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    if (!pos || !uv) continue;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshLambertMaterial;
    if (!img && mat.map?.image) img = mat.map.image as { width: number; height: number };
    let o = acc.get(node);
    if (!o) acc.set(node, (o = { P: [], N: [], UV: [], I: [] }));
    const base = o.P.length / 3;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(matrix); o.P.push(v.x, v.y, v.z);
      if (nor) { v.fromBufferAttribute(nor as THREE.BufferAttribute, i).applyMatrix3(nm).normalize(); o.N.push(v.x, v.y, v.z); } else o.N.push(0, 1, 0);
      o.UV.push(uv.getX(i), uv.getY(i));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) o.I.push(base + g.index.getX(i));
    else for (let i = 0; i < pos.count; i++) o.I.push(base + i);
  }
  if (!img) return null;
  const px = pixels(img);
  if (!px) return null;
  const nodes = new Map<string, NodeGeo>();
  for (const [k, o] of acc) nodes.set(k, { P: new Float32Array(o.P), N: new Float32Array(o.N), UV: new Float32Array(o.UV), I: new Uint32Array(o.I) });
  const at: Record<string, V3> = {};
  for (const [k, n] of Object.entries(glbInfo(a.name)?.nodes ?? {})) at[k] = n.at;
  return { name: a.name, nodes, at, img: px };
}
function pixels(img: { width: number; height: number }): PartSrc['img'] | null {
  const w = img.width, h = img.height;
  try {
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const cx = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    cx.drawImage(img as CanvasImageSource, 0, 0);
    return { data: cx.getImageData(0, 0, w, h).data, w, h };
  } catch { return null; }
}

// ------------------------------------------------------------------------------------------------ skin weights
const boneW = (b: number): Wt => ({ j: [b, 0, 0, 0], w: [1, 0, 0, 0] });
function mixW(list: [Wt, number][]): Wt {
  const m = new Map<number, number>();
  for (const [x, f] of list) if (f > 1e-6) for (let i = 0; i < 4; i++) if (x.w[i] > 0) m.set(x.j[i], (m.get(x.j[i]) ?? 0) + x.w[i] * f);
  const e = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), t = e.reduce((s, x) => s + x[1], 0) || 1;
  const j = [0, 0, 0, 0], w = [0, 0, 0, 0];
  e.forEach(([b, x], i) => { j[i] = b; w[i] = x / t; });
  if (!e.length) w[0] = 1;
  return { j, w };
}

// ------------------------------------------------------------------------------------------------ the hide as tubes
interface TFrame { o: V3; T: V3; U: V3; X: V3 }
export interface Surf { p: V3; n: V3; ex: V3; ez: V3; w: Wt }
/** a body part read as a tube: stations along an axis (arc length s from its first point), the angle a round it from
 *  U (0) toward X = U x T (+pi/2), each cell the outermost hide vertex's radius and skin */
export class Tube {
  readonly ns: number; readonly na: number; readonly ds: number; readonly s0: number; readonly len: number;
  readonly O: V3[] = []; readonly T: V3[] = []; readonly U: V3[] = []; readonly X: V3[] = [];
  readonly R: Float32Array; readonly WJ: Uint16Array; readonly WW: Float32Array;
  /** the first and last stations that held hide vertices (s) */
  sLo = 0; sHi = 0;
  constructor(axis: V3[], up: (t: V3) => V3, verts: number[], P: ArrayLike<number>, SI: ArrayLike<number>, SW: ArrayLike<number>, o: { ns?: number; na?: number; ext0?: number; ext1?: number; outlier?: number; fallbackR?: number; fallbackW?: Wt; bulge?: { verts: number[]; max: number; cosA: number } } = {}) {
    const ns = (this.ns = o.ns ?? 24), na = (this.na = o.na ?? 32);
    const ax = axis.filter((p, i) => i === 0 || len(sub(p, axis[i - 1])) > 1e-5);
    if (ax.length < 2) ax.push(add(ax[0], [0, 0, 0.01]));
    const cum = [0];
    for (let i = 1; i < ax.length; i++) cum.push(cum[i - 1] + len(sub(ax[i], ax[i - 1])));
    const L = (this.len = cum[cum.length - 1]), e0 = o.ext0 ?? 0, e1 = o.ext1 ?? 0;
    this.s0 = -e0; this.ds = (L + e0 + e1) / (ns - 1);
    const along = (s: number): V3 => {
      if (s <= 0) return mad(ax[0], nrm(sub(ax[1], ax[0])), s);
      if (s >= L) { const n = ax.length; return mad(ax[n - 1], nrm(sub(ax[n - 1], ax[n - 2])), s - L); }
      let i = 1; while (cum[i] < s) i++;
      return lerp(ax[i - 1], ax[i], (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1));
    };
    const raw: V3[] = [];
    for (let i = 0; i < ns; i++) raw.push(along(this.s0 + i * this.ds));
    // the stations a little smoothed, so the frames turn gradually through the joints
    for (let i = 0; i < ns; i++) this.O.push(i === 0 || i === ns - 1 ? raw[i] : scl(add(add(raw[i - 1], raw[i + 1]), scl(raw[i], 2)), 0.25));
    for (let i = 0; i < ns; i++) {
      const T = nrm(sub(this.O[Math.min(ns - 1, i + 1)], this.O[Math.max(0, i - 1)]), [0, 0, 1]), u0 = up(T);
      let U = nrm(perp(u0, T), [0, 1, 0]);
      if (i > 0 && dot(U, this.U[i - 1]) < 0) U = scl(U, -1);
      this.T.push(T); this.U.push(U); this.X.push(crs(U, T));
    }
    // the outermost vertex per cell
    const R = (this.R = new Float32Array(ns * na)), src = new Int32Array(ns * na).fill(-1);
    let lo = ns, hi = -1;
    for (const v of verts) {
      const q = this.proj([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), i = Math.round((q.s - this.s0) / this.ds);
      if (i < 0 || i >= ns) continue;
      const k = ((Math.round((q.a / TAU) * na) % na) + na) % na, c = i * na + k;
      if (q.r > R[c]) { R[c] = q.r; src[c] = v; }
      lo = Math.min(lo, i); hi = Math.max(hi, i);
    }
    this.sLo = this.s0 + Math.max(0, lo) * this.ds; this.sHi = this.s0 + Math.max(0, hi) * this.ds;
    // a part sticking out of the hide (an ear, a horn) does not lift the ring: clamp the cells far past the ring's median
    if (o.outlier) for (let i = 0; i < ns; i++) {
      const rs: number[] = []; for (let k = 0; k < na; k++) if (src[i * na + k] >= 0) rs.push(R[i * na + k]);
      if (rs.length < 4) continue;
      rs.sort((a, b) => a - b); const md = rs[rs.length >> 1] * o.outlier;
      for (let k = 0; k < na; k++) if (R[i * na + k] > md) R[i * na + k] = md;
    }
    // empty cells take their filled neighbours' mean (the skin of the fullest)
    const has = new Uint8Array(ns * na);
    for (let c = 0; c < ns * na; c++) has[c] = src[c] >= 0 ? 1 : 0;
    if (!has.some((x) => x)) { R.fill(o.fallbackR ?? 0.1); }
    else for (let pass = 0; pass < ns + na; pass++) {
      let any = false;
      const nR = R.slice(), nS = src.slice(), nH = has.slice();
      for (let i = 0; i < ns; i++) for (let k = 0; k < na; k++) {
        const c = i * na + k; if (has[c]) continue;
        let sum = 0, n = 0, best = -1, br = -1;
        for (const [di, dk] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const ii = i + di; if (ii < 0 || ii >= ns) continue;
          const cc = ii * na + (((k + dk) % na) + na) % na; if (!has[cc]) continue;
          sum += R[cc]; n++; if (R[cc] > br) { br = R[cc]; best = src[cc]; }
        }
        if (n) { nR[c] = sum / n; nS[c] = best; nH[c] = 1; any = true; }
      }
      R.set(nR); src.set(nS); has.set(nH);
      if (!any) break;
    }
    // the hide that bulges over the tube from outside its own vertices (the scapula and the hip over a leg's root):
    // the upper cells rise to it, so what lies on the trunk lies on it (the skin stays the trunk's)
    if (o.bulge) for (const v of o.bulge.verts) {
      const q = this.proj([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), i = Math.round((q.s - this.s0) / this.ds);
      if (i < 0 || i >= ns || Math.cos(q.a) < o.bulge.cosA) continue;
      const k = ((Math.round((q.a / TAU) * na) % na) + na) % na, c = i * na + k;
      if (q.r > R[c] && q.r < R[c] * o.bulge.max) R[c] = q.r;
    }
    this.WJ = new Uint16Array(ns * na * 4); this.WW = new Float32Array(ns * na * 4);
    const fw = o.fallbackW ?? boneW(0);
    for (let c = 0; c < ns * na; c++) {
      const v = src[c];
      for (let j = 0; j < 4; j++) { this.WJ[c * 4 + j] = v >= 0 ? SI[v * 4 + j] : fw.j[j]; this.WW[c * 4 + j] = v >= 0 ? SW[v * 4 + j] : fw.w[j]; }
    }
  }
  /** the axis frame at s (extrapolated past the ends) */
  frame(s: number): TFrame {
    const ns = this.ns, f = (s - this.s0) / this.ds, fc = clamp(f, 0, ns - 1), i = Math.min(ns - 2, Math.floor(fc)), u = fc - i;
    const T = nrm(lerp(this.T[i], this.T[i + 1], u), [0, 0, 1]), U = nrm(perp(lerp(this.U[i], this.U[i + 1], u), T));
    const o = f < 0 ? mad(this.O[0], this.T[0], f * this.ds) : f > ns - 1 ? mad(this.O[ns - 1], this.T[ns - 1], (f - ns + 1) * this.ds) : lerp(this.O[i], this.O[i + 1], u);
    return { o, T, U, X: crs(U, T) };
  }
  /** a point's station, angle and distance from the axis */
  proj(p: V3): { s: number; a: number; r: number } {
    let best = Infinity, bi = 0, bu = 0;
    for (let i = 0; i + 1 < this.ns; i++) {
      const a = this.O[i], d = sub(this.O[i + 1], a), L2 = dot(d, d) || 1e-9, u = clamp(dot(sub(p, a), d) / L2, 0, 1), q = mad(a, d, u);
      const e = sub(p, q), dd = dot(e, e);
      if (dd < best) { best = dd; bi = i; bu = u; }
    }
    let s = this.s0 + (bi + bu) * this.ds;
    // past the ends the station runs on along the end's tangent
    if (bi === 0 && bu === 0) s += Math.min(0, dot(sub(p, this.O[0]), this.T[0]));
    if (bi === this.ns - 2 && bu === 1) s += Math.max(0, dot(sub(p, this.O[this.ns - 1]), this.T[this.ns - 1]));
    const F = this.frame(s), dp = perp(sub(p, F.o), F.T);
    return { s, a: Math.atan2(dot(dp, F.X), dot(dp, F.U)), r: len(dp) };
  }
  private cell(s: number, a: number) {
    const fi = clamp((s - this.s0) / this.ds, 0, this.ns - 1), i0 = Math.min(this.ns - 2, Math.floor(fi)), u = fi - i0;
    const fk = (wrapA(a) / TAU) * this.na, k0 = Math.floor(fk), v = fk - k0, na = this.na;
    const k1 = (((k0 % na) + na) % na), k2 = (((k0 + 1) % na) + na) % na;
    return [[i0 * na + k1, (1 - u) * (1 - v)], [i0 * na + k2, (1 - u) * v], [(i0 + 1) * na + k1, u * (1 - v)], [(i0 + 1) * na + k2, u * v]] as [number, number][];
  }
  r(s: number, a: number) { let r = 0; for (const [c, f] of this.cell(s, a)) r += this.R[c] * f; return r; }
  pos(s: number, a: number): V3 { const F = this.frame(s), r = this.r(s, a); return add(F.o, add(scl(F.U, r * Math.cos(a)), scl(F.X, r * Math.sin(a)))); }
  wAt(s: number, a: number): Wt {
    return mixW(this.cell(s, a).map(([c, f]) => [{ j: Array.from(this.WJ.subarray(c * 4, c * 4 + 4)), w: Array.from(this.WW.subarray(c * 4, c * 4 + 4)) }, f] as [Wt, number]));
  }
  /** the hide at (s, a): the point, its outward normal, the surface's across (+a) and along (+s) directions, the skin */
  at(s: number, a: number): Surf {
    const hs = this.ds * 0.5, ha = Math.PI / this.na, p = this.pos(s, a);
    const ts = sub(this.pos(s + hs, a), this.pos(s - hs, a)), ta = sub(this.pos(s, a + ha), this.pos(s, a - ha));
    const F = this.frame(s);
    let n = nrm(crs(ts, ta), nrm(perp(sub(p, F.o), F.T)));
    if (dot(n, sub(p, F.o)) < 0) n = scl(n, -1);
    const ez = nrm(perp(ts, n), F.T), ex = crs(n, ez);
    return { p, n, ex, ez, w: this.wAt(s, a) };
  }
  /** the angle reached walking dx metres round the ring at s from a0 (+dx toward +a) */
  across(s: number, a0: number, dx: number): number {
    let a = a0, rem = Math.abs(dx);
    const sg = Math.sign(dx), da = Math.PI / 48;
    let p = this.pos(s, a);
    for (let it = 0; it < 400 && rem > 1e-7; it++) {
      const q = this.pos(s, a + sg * da), g = len(sub(q, p));
      if (g >= rem) { a += (sg * da * rem) / Math.max(g, 1e-9); break; }
      rem -= g; a += sg * da; p = q;
    }
    return a;
  }
  /** the length of the ring at s from a0 to a1 */
  arc(s: number, a0: number, a1: number): number {
    const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 48)));
    let L = 0, p = this.pos(s, a0);
    for (let i = 1; i <= n; i++) { const q = this.pos(s, a0 + ((a1 - a0) * i) / n); L += len(sub(q, p)); p = q; }
    return L;
  }
  /** the ring's mean radius at s */
  meanR(s: number) { let r = 0; for (let k = 0; k < this.na; k++) r += this.r(s, (k / this.na) * TAU); return r / this.na; }
}

// ------------------------------------------------------------------------------------------------ node maps
/** WRAP (or GIRTH) on a tube: the model's origin (or the node's pivot `pv`) at (s0, a0); x across (an angle times
 *  GIRTH_R round a girth), z along, y out of the hide; `kx` scales x apart from the rest; `mir` mirrors x */
function wrap(t: Tube, s0: number, a0: number, k: number, o: { kx?: number; kz?: number; mir?: boolean; girth?: boolean; lift?: number; pv?: V3 } = {}): Map3 {
  const mir = o.mir ? -1 : 1, kx = o.kx ?? k, kz = o.kz ?? k, lift = o.lift ?? 0, pv = o.pv ?? [0, 0, 0];
  return (q, n) => {
    const x = (q[0] - pv[0]) * mir, s = s0 + (q[2] - pv[2]) * kz;
    const a = o.girth ? a0 + x / GIRTH_R : t.across(s, a0, x * kx), F = t.at(s, a);
    return { p: mad(F.p, F.n, q[1] * k + lift), n: add(add(scl(F.ex, n[0] * mir), scl(F.n, n[1])), scl(F.ez, n[2])), s: F.w };
  };
}
interface Frame { o: V3; x: V3; y: V3; z: V3 }
/** RIGID: local (q - pv) * k in a frame (x, y, z right-handed), one skin for all */
function rigid(F: Frame, k: number, pv: V3, w: Wt, mir = false): Map3 {
  const m = mir ? -1 : 1;
  return (q, n) => ({
    p: add(F.o, add(scl(F.x, (q[0] - pv[0]) * k * m), add(scl(F.y, (q[1] - pv[1]) * k), scl(F.z, (q[2] - pv[2]) * k)))),
    n: add(scl(F.x, n[0] * m), add(scl(F.y, n[1]), scl(F.z, n[2]))), s: w,
  });
}
/** MOUNT: the node's pivot (x, z) taken to the hide like a WRAP point, rigid in the surface frame there (y the height
 *  over the hide, from the model) */
function mount(t: Tube, s0: number, a0: number, k: number, pv: V3, o: { kx?: number; mir?: boolean; girth?: boolean; lift?: number } = {}) {
  const m = o.mir ? -1 : 1, s = s0 + pv[2] * k, a = o.girth ? a0 + (pv[0] * m) / GIRTH_R : t.across(s, a0, pv[0] * m * (o.kx ?? k));
  return mountAt(t.at(s, a), k, pv, o.mir, o.lift);
}
function mountAt(F: Surf, k: number, pv: V3, mir = false, lift = 0) {
  const fr: Frame = { o: mad(F.p, F.n, lift), x: F.ex, y: F.n, z: F.ez }, P: V3 = [pv[0], 0, pv[2]];
  const f = rigid(fr, k, P, F.w, mir);
  return { f, at: F, pt: (q: V3): Pt => ({ p: f(q, [0, 1, 0]).p, w: F.w }) };
}
/** STRETCH: the node's y from A (0) to B (STRETCH_L), x along `side`; `along` keeps it rigid at that scale (a ram's
 *  barrel and rod), else the middle stretches and the end fittings (`ends` model metres) keep their size */
function stretch(A: V3, B: V3, side: V3, k: number, pv: V3, sa: Wt, sb: Wt, o: { along?: number; ends?: number } = {}): Map3 {
  const L = Math.max(1e-4, len(sub(B, A))), d = nrm(sub(B, A)), ex = nrm(perp(side, d), nrm(perp([1, 0, 0], d), [0, 0, 1])), ez = crs(ex, d);
  const e = o.ends ?? 0.06, same = sa === sb;
  return (q, n) => {
    const lx = q[0] - pv[0], ly = q[1] - pv[1], lz = q[2] - pv[2];
    let u: number;
    if (o.along) u = ly * o.along;
    else if (e > 0 && L > 2 * e * k) u = ly < e ? ly * k : ly > STRETCH_L - e ? L - (STRETCH_L - ly) * k : e * k + ((ly - e) / (STRETCH_L - 2 * e)) * (L - 2 * e * k);
    else u = (ly / STRETCH_L) * L;
    const t = clamp(u / L, 0, 1);
    return { p: add(A, add(scl(d, u), add(scl(ex, lx * k), scl(ez, lz * k)))), n: add(add(scl(ex, n[0]), scl(d, n[1])), scl(ez, n[2])), s: same ? sa : mixW([[sa, 1 - t], [sb, t]]) };
  };
}

// ------------------------------------------------------------------------------------------------ the output
class Out {
  P: number[] = []; N: number[] = []; UV: number[] = []; pg: number[] = []; J: number[] = []; W: number[] = []; I: number[] = [];
  pages: PartSrc[] = [];
  node(src: PartSrc | null, node: string, f: Map3, mir = false) {
    const g = src?.nodes.get(node);
    if (!g) return;
    let pg = this.pages.indexOf(src!);
    if (pg < 0) { this.pages.push(src!); pg = this.pages.length - 1; }
    const o = this.P.length / 3, n = g.P.length / 3;
    for (let v = 0; v < n; v++) {
      const r = f([g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2]], [g.N[v * 3], g.N[v * 3 + 1], g.N[v * 3 + 2]]), nn = nrm(r.n);
      this.P.push(r.p[0], r.p[1], r.p[2]); this.N.push(nn[0], nn[1], nn[2]); this.UV.push(g.UV[v * 2], g.UV[v * 2 + 1]); this.pg.push(pg);
      this.J.push(r.s.j[0], r.s.j[1], r.s.j[2], r.s.j[3]); this.W.push(r.s.w[0], r.s.w[1], r.s.w[2], r.s.w[3]);
    }
    for (let t = 0; t < g.I.length; t += 3) {
      if (mir) this.I.push(o + g.I[t], o + g.I[t + 2], o + g.I[t + 1]);
      else this.I.push(o + g.I[t], o + g.I[t + 1], o + g.I[t + 2]);
    }
  }
}

/** the page of every model's atlas the machinery samples, cy_paint recoloured in the role's livery */
function page(out: Out, d: Design): { data: Uint8Array; w: number; h: number; off: [number, number][] } {
  const ims = out.pages.map((p) => p.img), PW = Math.max(256, ...ims.map((i) => i.w)) >= 512 ? Math.max(...ims.map((i) => i.w)) : 512;
  const order = ims.map((_, i) => i).sort((a, b) => ims[b].h - ims[a].h), off: [number, number][] = ims.map(() => [0, 0]);
  let x = 0, y = 0, rowH = 0;
  for (const i of order) {
    if (x + ims[i].w > PW) { x = 0; y += rowH; rowH = 0; }
    off[i] = [x, y]; x += ims[i].w; rowH = Math.max(rowH, ims[i].h);
  }
  const PH = Math.max(4, y + rowH), data = new Uint8Array(PW * PH * 4);
  // the livery: the ochre enamel's steps mapped onto the role's ramp (alpha 254 marks the paint)
  const role = workerProfile(d).role, [rn, step] = LIVERY[role].paint, OCH = RAMPS.ochre as readonly number[], RR = RAMPS[rn as keyof typeof RAMPS] as readonly number[];
  const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const och = OCH.map(rgb), liv = OCH.map((_, i) => rgb(RR[clamp(Math.round((i * (RR.length - 1)) / (OCH.length - 1)) + step - 4, 0, RR.length - 1)]));
  ims.forEach((im, i) => {
    const [ox, oy] = off[i];
    for (let yy = 0; yy < im.h; yy++) for (let xx = 0; xx < im.w; xx++) {
      const a = (yy * im.w + xx) * 4, b = ((oy + yy) * PW + ox + xx) * 4, A = im.data[a + 3];
      let r = im.data[a], g = im.data[a + 1], bl = im.data[a + 2], al = 255;
      if (A >= 248 && A <= 254) {
        let best = -1, bd = 900;
        for (let k = 0; k < och.length; k++) { const e = (och[k][0] - r) ** 2 + (och[k][1] - g) ** 2 + (och[k][2] - bl) ** 2; if (e < bd) { bd = e; best = k; } }
        if (best >= 0) [r, g, bl] = liv[best];
      } else if (A >= 190 && A <= 210) al = 200;
      data[b] = r; data[b + 1] = g; data[b + 2] = bl; data[b + 3] = al;
    }
  });
  return { data, w: PW, h: PH, off };
}

// ------------------------------------------------------------------------------------------------ fitting
export interface FitIn {
  d: Design; rig: Rig; rest: V3[]; sockets: Partial<Record<string, { bone: number; at: V3 }>>;
  /** the creature's re-posed rest geometry: positions, normals, skin, template regions, index, a splice's seam scar */
  P: Float32Array; N: Float32Array; SI: ArrayLike<number>; SW: ArrayLike<number>; REG: Uint8Array; IDX: ArrayLike<number>; SCAR?: ArrayLike<number> | null;
}
/** the machinery (geo and its page; null when only a limb was hidden), the creature's vertices it hides (a cut limb) */
export interface FitOut { geo: THREE.BufferGeometry | null; tex: THREE.DataTexture | null; hide: Uint8Array | null; tris: number }

/** the last fit's numbers (dev: the trunk breadth the parts scale by, the seam staples laid) */
export const CY_STATS = { W: 0, staples: 0 };
const REG = { tail: 1, rump: 2, torso: 3, neck: 4, head: 5, back: 12 };
/** the template's limb regions (fore, mid, hind): a cut takes only these */
const LIMB = new Set([7, 8, 9]);

interface Leg { side: number; pair: number; kind: 'fore' | 'hind'; B: number[]; J: V3[]; cum: number[]; tot: number; rootT: number }
interface Cut { leg: Leg; t: Tube; s: number; C: V3; T: V3; X: V3; U: V3; r: number; k: number; seg: number; bottom: V3 }

/** build every fitted part (and a splice's seam staples) onto a creature; null when there is nothing to fit */
export function fitParts(f: FitIn): FitOut | null {
  const fit = (f.d.fit ?? []).filter(isCyFit), has = (id: string) => fit.includes(id);
  const seams = !!f.SCAR && !!f.d.splice;
  if (!fit.length && !seams) return null;
  const P = f.P, SI = f.SI, SW = f.SW, nv = P.length / 3, rest = f.rest, rig = f.rig;
  const pv = (v: number): V3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const top = (v: number) => { let bj = SI[v * 4], bw = SW[v * 4]; for (let j = 1; j < 4; j++) if (SW[v * 4 + j] > bw) { bw = SW[v * 4 + j]; bj = SI[v * 4 + j]; } return bj; };
  const names = rig.bones.map((b) => b.name), bi = (n: string) => names.indexOf(n);
  const hips = 0, chest = Math.max(0, bi('chest'));
  const out = new Out(), S = partSrc;
  const hide = new Uint8Array(nv);
  let hid = false;

  // ------------------------------------------------ the trunk: an axis through the slices' centres, hips to shoulders
  const trunkV: number[] = [];
  for (let v = 0; v < nv; v++) if (f.REG[v] === REG.rump || f.REG[v] === REG.torso || f.REG[v] === REG.back) trunkV.push(v);
  if (trunkV.length < 16) return null;
  let zmin = Infinity, zmax = -Infinity;
  for (const v of trunkV) { zmin = Math.min(zmin, P[v * 3 + 2]); zmax = Math.max(zmax, P[v * 3 + 2]); }
  const NSL = 14, lo = new Float32Array(NSL).fill(Infinity), hi = new Float32Array(NSL).fill(-Infinity), xs: number[] = [];
  for (const v of trunkV) {
    const i = clamp(Math.round(((P[v * 3 + 2] - zmin) / (zmax - zmin || 1)) * (NSL - 1)), 0, NSL - 1);
    lo[i] = Math.min(lo[i], P[v * 3 + 1]); hi[i] = Math.max(hi[i], P[v * 3 + 1]); xs.push(Math.abs(P[v * 3]));
  }
  const axis: V3[] = [];
  for (let i = 0; i < NSL; i++) if (Number.isFinite(lo[i])) axis.push([0, (lo[i] + hi[i]) / 2, zmin + ((zmax - zmin) * i) / (NSL - 1)]);
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i + 1 < axis.length; i++) axis[i][1] = (axis[i - 1][1] + axis[i][1] * 2 + axis[i + 1][1]) / 4;
  xs.sort((a, b) => a - b);
  // the machinery's scale: the trunk's own breadth (a part is modelled for a 1 m wide animal)
  const W = Math.max(rig.length * 0.12, 2 * xs[Math.floor(xs.length * 0.95)]), kT = clamp(W, 0.2, 3.5);
  const spine = S('cy_spine');
  // the machinery (a splice with nothing fitted only has its seams stapled)
  if (fit.length) {
    const limbV: number[] = []; for (let v = 0; v < nv; v++) if (LIMB.has(f.REG[v])) limbV.push(v);
    const trunk = new Tube(axis, () => [0, 1, 0], trunkV, P, SI, SW, { ns: 30, na: 36, ext0: 0.05 * (zmax - zmin), ext1: 0.05 * (zmax - zmin), fallbackW: boneW(hips), bulge: { verts: limbV, max: 1.4, cosA: -0.3 } });
    const avgZ = (k: 'fore' | 'hind') => { const ls = rig.legs.filter((l) => l.kind === k && (k === 'hind' || l.pair === 0)); return ls.length ? ls.reduce((s, l) => s + rest[l.bones[0]][2], 0) / ls.length : NaN; };
    let z0 = avgZ('hind'), z1 = avgZ('fore');
    if (!Number.isFinite(z0)) z0 = zmin + (zmax - zmin) * 0.2;
    if (!Number.isFinite(z1)) z1 = zmin + (zmax - zmin) * 0.8;
    if (z1 - z0 < (zmax - zmin) * 0.2) z1 = z0 + (zmax - zmin) * 0.2;
    /** the trunk station t (0 the hips, 1 the shoulders) */
    const sAtT = (t: number) => { const z = z0 + (z1 - z0) * t; let best = 0, bd = Infinity; for (let i = 0; i < trunk.ns; i++) { const e = Math.abs(trunk.O[i][2] - z); if (e < bd) { bd = e; best = i; } } const i = best, dz = trunk.O[Math.min(trunk.ns - 1, i + 1)][2] - trunk.O[i][2]; return trunk.s0 + (i + (Math.abs(dz) > 1e-6 ? clamp((z - trunk.O[i][2]) / dz, -1, 1) : 0)) * trunk.ds; };
    /** the hide's length from the top line (a = 0) half way round to the belly, on the +a (sg 1) or -a side */
    const half = (s: number, sg = 1) => trunk.arc(s, 0, sg * Math.PI);

    // ------------------------------------------------ the neck and the head
    const neck0 = bi('neck0'), neck1 = bi('neck1'), iH = rig.head;
    const sk = f.sockets;
    let neck: Tube | null = null, kN = kT * 0.4;
    if (neck0 >= 0 && iH >= 0) {
      const nvs: number[] = []; for (let v = 0; v < nv; v++) if (f.REG[v] === REG.neck) nvs.push(v);
      const ax = [rest[neck0], ...(neck1 >= 0 ? [rest[neck1]] : []), rest[iH]];
      let L = 0; for (let i = 1; i < ax.length; i++) L += len(sub(ax[i], ax[i - 1]));
      if (nvs.length > 24 && L > 1e-3) {
        neck = new Tube(ax, () => [0, 1, 0], nvs, P, SI, SW, { ns: 14, na: 28, ext0: L * 0.15, ext1: L * 0.1, fallbackW: boneW(neck0) });
        kN = clamp(neck.meanR(neck.len * 0.45) / 0.2, kT * 0.3, kT * 1.1);
      }
    }
    let head: Tube | null = null, kH = kT * 0.4, sEye = 0, sBack = 0, eL: V3 | null = null, eR: V3 | null = null;
    if (iH >= 0) {
      const hv: number[] = []; for (let v = 0; v < nv; v++) if (f.REG[v] === REG.head) hv.push(v);
      const hb = rest[iH], mouth = sk.mouth?.at ?? add(hb, [0, 0, rig.length * 0.12]);
      const L = len(sub(mouth, hb));
      if (hv.length > 24 && L > 1e-3) {
        head = new Tube([hb, mouth], () => [0, 1, 0], hv, P, SI, SW, { ns: 16, na: 28, ext0: L * 0.7, ext1: L * 0.15, outlier: 1.45, fallbackW: boneW(iH) });
        eL = sk.eyeL?.at ?? null; eR = sk.eyeR?.at ?? null;
        const em = eL && eR ? lerp(eL, eR, 0.5) : lerp(hb, mouth, 0.4);
        sEye = head.proj(em).s; sBack = Math.min(head.sLo, sEye - L * 0.2);
        kH = clamp(eL && eR ? len(sub(eL, eR)) / (2 * EYE_X) : head.meanR(sEye) / 0.2, kT * 0.25, kT * 1.2);
      }
    }

    // ------------------------------------------------ the legs (a cut limb wears the stump kit)
    const legs: Leg[] = rig.legs.filter((l) => l.kind === 'fore' || l.kind === 'hind').map((l) => {
      const B = l.bones, J = B.map((x) => rest[x]), cum = [0];
      for (let i = 1; i < J.length; i++) cum.push(cum[i - 1] + len(sub(J[i], J[i - 1])));
      const tot = cum[cum.length - 1] || 1e-3;
      const belly = trunk.pos(trunk.proj(J[0]).s, Math.PI)[1];
      return { side: l.side, pair: l.pair, kind: l.kind as 'fore' | 'hind', B, J, cum, tot, rootT: clamp((J[0][1] - belly) / tot, 0.05, 0.5) };
    });
    const six = legs.some((l) => l.pair === 2);
    const pointAt = (L: Leg, s: number): { p: V3; seg: number } => {
      for (let i = 1; i < L.J.length; i++) if (s <= L.cum[i] || i === L.J.length - 1) return { p: lerp(L.J[i - 1], L.J[i], clamp((s - L.cum[i - 1]) / (L.cum[i] - L.cum[i - 1] || 1), 0, 1.5)), seg: i - 1 };
      return { p: L.J[L.J.length - 1], seg: L.J.length - 2 };
    };
    const stump = S('cy_stump');
    /** cut a leg at s along it: its tube, the cut's frame and radius; the limb below is hidden */
    const cutLeg = (L: Leg, sCut: number): Cut => {
      const set = new Set(L.B), lv: number[] = [];
      for (let v = 0; v < nv; v++) if (LIMB.has(f.REG[v]) && set.has(top(v))) lv.push(v);
      const t = new Tube(L.J, (T) => (Math.abs(T[2]) < 0.8 ? [0, 0, 1] : [0, -1, 0]), lv, P, SI, SW, { ns: 22, na: 20, ext0: L.tot * 0.08, ext1: L.tot * 0.1, fallbackW: boneW(L.B[0]) });
      for (const v of lv) if (t.proj(pv(v)).s > sCut) { hide[v] = 1; hid = true; }
      const F = t.frame(sCut), r = t.meanR(sCut), k = clamp((r * 1.12) / 0.09, kT * 0.15, kT * 1.2), seg = pointAt(L, sCut).seg;
      return { leg: L, t, s: sCut, C: F.o, T: F.T, X: F.X, U: F.U, r, k, seg, bottom: mad(F.o, F.T, 0.2 * k) };
    };
    /** the stump kit at a cut: the clamp cuff round the stump (GIRTH), the socket cup under it (RIGID on the cut's bone) */
    const fitStump = (c: Cut) => {
      out.node(stump, 'g_cuff', wrap(c.t, c.s, 0, c.k, { girth: true }));
      // the cup: +y down the limb, +z to the front (its x the leg's -X keeps the frame right-handed)
      out.node(stump, 'body', rigid({ o: c.C, x: scl(c.X, -1), y: c.T, z: c.U }, c.k, [0, 0, 0], boneW(c.leg.B[c.seg])));
    };
    /** a ram across the joint J (between bone a's member and bone b's): the barrel on a, the rod on b */
    const ram = (src: PartSrc | null, Pa: V3, Pb: V3, side: V3, k: number, wa: Wt, wb: Wt) => {
      if (!src) return;
      const d = len(sub(Pb, Pa)), kp = d / 0.74, dir = nrm(sub(Pb, Pa));
      out.node(src, 'barrel', stretch(Pa, mad(Pa, dir, STRETCH_L * kp), side, k, src.at.barrel, wa, wa, { along: kp }));
      out.node(src, 'rod', stretch(mad(Pb, dir, -STRETCH_L * kp), Pb, side, k, src.at.rod, wb, wb, { along: kp }));
    };
    /** the convex side of a leg's joint i (where an extensor ram rides), square to the lower member */
    const convex = (L: Leg, i: number, fb: V3): V3 => {
      const a = L.J[i - 1], b = L.J[i], c = L.J[Math.min(L.J.length - 1, i + 1)], d = nrm(sub(c, b));
      return nrm(perp(sub(b, lerp(a, c, 0.5)), d), nrm(perp(fb, d)));
    };
    const ports: { at: Pt; neck: boolean }[] = [];

    // ------------------------------------------------ the spine socket (every fitted beast): over the withers
    let sockF: Pt | null = null, sockB: Pt | null = null, sSock = sAtT(0.95);
    if (fit.length) {
      if (sk.back) sSock = trunk.proj(sk.back.at).s;
      const sLo = trunk.sLo + 0.2 * kT, sHi = trunk.sHi - 0.1 * kT, sPref = clamp(sSock, sLo, sHi);
      // the box is rigid: it goes where the top line is flattest near the withers (not against the front wall of a
      // shell or a hump), the hide rising into its footprint weighed fully, falling away from under it a third
      const unevenAt = (s: number) => {
        const F = trunk.at(s, 0); let up = 0, dn = 0;
        for (let i = -4; i <= 4; i++) { const h = dot(sub(trunk.pos(s + i * 0.04 * kT, 0), F.p), F.n); up = Math.max(up, h); dn = Math.max(dn, -h); }
        return up + 0.3 * dn;
      };
      let bestC = Infinity;
      for (let d = -0.6; d <= 0.25 + 1e-6; d += 0.03) {
        const s = clamp(sPref + d * kT, sLo, sHi), c = unevenAt(s) / kT + 0.05 * Math.abs(s - sPref) / kT;
        if (c < bestC) { bestC = c; sSock = s; }
      }
      out.node(spine, 'body', wrap(trunk, sSock, 0, kT));
      if (spine) {
        const m = mount(trunk, sSock, 0, kT, spine.at.m_box);
        out.node(spine, 'm_box', m.f);
        sockF = m.pt(spine.at.socket_front); sockB = m.pt(spine.at.socket_back);
      }
    }

    // ------------------------------------------------ armour plating: the spine guard and three plates a side
    const pl = S('cy_plating');
    if (has('cy_plating') && pl) {
      let sR = sAtT(0.42);
      if (Math.abs(sR - sSock) < 0.72 * kT) sR = sSock - 0.72 * kT;
      out.node(pl, 'body', wrap(trunk, Math.max(sR, trunk.sLo + 0.5 * kT), 0, kT));
      // the three plates hang like shingles, edge to edge from the shoulder back to the haunch (their half lengths in
      // model metres: 0.24, 0.3, 0.21); on a short trunk they are shortened along the body so no lames interpenetrate
      const sSh = sAtT(0.8), sHa = sAtT(0.08), gap = 0.012, kz = clamp((sSh - sHa) / (0.24 + 0.6 + 0.21 + 2 * gap), 0.45 * kT, kT);
      const sFl = clamp(sAtT(0.5), sHa + (0.21 + 0.3 + gap) * kz, sSh - (0.24 + 0.3 + gap) * kz);
      for (const [nm, s, fr] of [['w_shoulder', sSh, 0.37], ['w_flank', sFl, 0.46], ['w_haunch', sHa, 0.4]] as [string, number, number][]) for (const sg of [1, -1]) {
        const a = trunk.across(s, 0, sg * fr * half(s, sg));
        out.node(pl, nm, wrap(trunk, s, a, kT, { kz, mir: sg < 0, pv: pl.at[nm], lift: 0.004 * kT }), sg < 0);
      }
    }

    // ------------------------------------------------ back rig: the saddle plate, girth straps, posts and the rack
    const bk = has('cy_cargo') ? 'cy_cargo' : has('cy_hopper') ? 'cy_hopper' : null, bs = bk ? S(bk) : null;
    let sMid = sAtT(0.5);
    if (bk && bs) {
      const nd = bk === 'cy_cargo' ? 'rack' : 'hopper';
      out.node(bs, 'body', wrap(trunk, sMid, 0, kT));
      out.node(bs, 'g_straps', wrap(trunk, sMid, 0, kT, { girth: true }));
      const base = trunk.at(sMid, 0), ey = nrm(add(base.n, [0, 1, 0])), ez = nrm(perp(base.ez, ey)), ex = crs(ey, ez);
      // the rack clears the back (and the spine socket's box when it stands under it)
      let h = 0;
      for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) for (const z of [-0.52, -0.26, 0, 0.26, 0.52]) {
        const q = trunk.proj(add(base.p, add(scl(ex, x * kT), scl(ez, z * kT)))), sp = trunk.pos(q.s, q.a);
        h = Math.max(h, dot(sub(sp, base.p), ey));
      }
      const under = Math.abs(sSock - sMid) < 0.62 * kT;
      const R0 = mad(base.p, ey, h + (under ? 0.17 : 0.1) * kT), rw = base.w;
      out.node(bs, nd, rigid({ o: R0, x: ex, y: ey, z: ez }, kT, bs.at[nd], rw));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const lug = add(R0, add(scl(ex, sx * RACK_X * kT), add(scl(ey, -0.04 * kT), scl(ez, sz * RACK_Z * kT))));
        const q = trunk.proj(lug), F = trunk.at(sMid + sz * RACK_Z * kT, q.a), foot = mad(F.p, F.n, 0.01 * kT);
        out.node(bs, 'post', stretch(foot, lug, ez, kT, bs.at.post, F.w, rw));
      }
      out.node(bs, 'post', stretch(mad(base.p, base.n, 0.014 * kT), mad(R0, ey, -0.03 * kT), ez, kT, bs.at.post, base.w, rw));
    }

    // ------------------------------------------------ the power pack over the hips
    const pw = has('cy_power') ? S('cy_power') : null;
    if (pw) {
      let sP = sk.hips ? trunk.proj(sk.hips.at).s : sAtT(0.02);
      if (bk) sP = Math.min(sP, sMid - 0.85 * kT);
      sP = Math.max(sP, trunk.sLo + 0.18 * kT);
      out.node(pw, 'body', wrap(trunk, sP, 0, kT));
      const m = mount(trunk, sP, 0, kT, pw.at.m_pack);
      out.node(pw, 'm_pack', m.f);
      ports.push({ at: m.pt(pw.at.port), neck: false });
    }

    // ------------------------------------------------ the neural control collar
    const co = has('cy_collar') && neck ? S('cy_collar') : null;
    let lead: Pt | null = null;
    if (co && neck) {
      const s = neck.len * 0.45;
      out.node(co, 'g_band', wrap(neck, s, 0, kN, { girth: true }));
      out.node(co, 'body', wrap(neck, s, 0, kN));
      const m = mount(neck, s, 0, kN, co.at.m_module);
      out.node(co, 'm_module', m.f);
      ports.push({ at: m.pt(co.at.port), neck: true });
      lead = m.pt(co.at.lead);
    }

    // ------------------------------------------------ head gear and the neural implants
    let skull: Pt | null = null;
    if (head) {
      const vis = has('cy_visor') ? S('cy_visor') : null, sen = has('cy_sensor') ? S('cy_sensor') : null;
      if (vis && eL && eR) {
        const qL = head.proj(eL), qR = head.proj(eR), kx = (head.arc(sEye, 0, qL.a) + head.arc(sEye, 0, qR.a)) / 2 / EYE_X;
        out.node(vis, 'body', wrap(head, sEye, 0, kH, { kx: Math.abs(kx) }));
        for (const [nm, q] of [['m_lensL', qL], ['m_lensR', qR]] as [string, { s: number; a: number }][]) out.node(vis, nm, mountAt(head.at(q.s, q.a), kH, vis.at[nm]).f);
        out.node(vis, 'm_range', mount(head, sEye, 0, kH, vis.at.m_range, { kx: Math.abs(kx) }).f);
        const pt = wrap(head, sEye, 0, kH, { kx: Math.abs(kx) })(vis.at.port, [0, 1, 0]);
        ports.push({ at: { p: pt.p, w: pt.s }, neck: true });
      } else if (sen) {
        const s = sEye - (sEye - sBack) * 0.35;
        out.node(sen, 'body', wrap(head, s, 0, kH));
        const m = mount(head, s, 0, kH, sen.at.m_head);
        out.node(sen, 'm_head', m.f);
        ports.push({ at: m.pt(sen.at.port), neck: true });
      }
      // the implants: a tab on the nape, a chip at the back of the skull, a lattice over the crown, a crown behind the eyes
      const imp = (['neural_tab', 'cortex_chip', 'cortex_lattice', 'mind_crown'] as const).filter(has).pop();
      const src = imp ? S(NEURAL_MODEL[imp]) : null;
      if (imp && src) {
        const onNeck = imp === 'neural_tab' && neck;
        const t = onNeck ? neck! : head, k = onNeck ? Math.min(kN, kH * 1.2) : kH;
        const s = onNeck ? neck!.len * 0.86 : imp === 'cortex_chip' || imp === 'neural_tab' ? sBack + (sEye - sBack) * 0.3 : imp === 'cortex_lattice' ? sBack + (sEye - sBack) * 0.55 : sBack + (sEye - sBack) * 0.62;
        if (imp === 'mind_crown') out.node(src, 'g_band', wrap(t, s, 0, k, { girth: true }));
        out.node(src, 'body', wrap(t, s, 0, k));
        let portAt: Pt | null = null;
        for (const nd of src.nodes.keys()) {
          if (nd.startsWith('mg_')) out.node(src, nd, mount(t, s, 0, k, src.at[nd], { girth: true }).f);
          else if (nd.startsWith('m_')) {
            const m = mount(t, s, 0, k, src.at[nd]);
            out.node(src, nd, m.f);
            if (src.at.port) portAt = m.pt(src.at.port);
          }
        }
        if (portAt) ports.push({ at: portAt, neck: true });
        skull = portAt;
      }
      if (lead && !skull) skull = { p: head.at(sBack + (sEye - sBack) * 0.25, 0).p, w: boneW(iH) };
    }

    // ------------------------------------------------ hydraulic legs and digging claws
    for (const L of legs) {
      const front = L.kind === 'fore' && L.pair === 0;
      const hydId = front && has('cy_hydfore') ? 'cy_hydfore' : L.kind === 'hind' && has('cy_hydhind') ? 'cy_hydhind' : null;
      const dig = !hydId && front && has('cy_digclaw');
      const hs = hydId ? S(hydId) : dig ? S('cy_digclaw') : null;
      if (!hs || L.J.length < 4) continue;
      const B = L.B, J = L.J, sCut = hydId ? clamp((L.rootT + 0.1) * L.tot, L.cum[1] * 0.25, L.cum[1] * 0.8) : L.cum[2] + (L.cum[3] - L.cum[2]) * 0.14;
      const c = cutLeg(L, sCut), side = c.X, k = c.k;
      fitStump(c);
      out.node(hs, 'body', wrap(c.t, sCut + 0.02 * k, 0, k));
      const ground: V3 = [J[3][0], 0, J[3][2]], kf = clamp(J[3][1] / FOOT_Y, k * 0.6, k * 1.6), pin = add(ground, [0, FOOT_Y * kf, 0]);
      if (hydId) {
        // the members (cup -> knee -> hock -> ankle pin), the bearings at the joints, a ram across each
        const ends: V3[] = [c.bottom, ...J.slice(c.seg + 1, 3), pin];
        for (let i = 0; i + 1 < ends.length; i++) out.node(hs, 'strut', stretch(ends[i], ends[i + 1], side, k, hs.at.strut, boneW(B[c.seg + i]), boneW(B[c.seg + i])));
        for (let j = c.seg + 1; j <= 2; j++) {
          const lo2 = j === 2 ? pin : J[j + 1], y = nrm(sub(lo2, J[j])), x = nrm(perp(side, y));
          out.node(hs, 'hub', rigid({ o: J[j], x, y, z: crs(x, y) }, k, hs.at.hub, boneW(B[j])));
          const cv = convex(L, j, L.kind === 'fore' ? [0, 0, -1] : [0, 0, 1]), up = j - 1 === c.seg ? c.bottom : J[j - 1];
          ram(hs, mad(lerp(up, J[j], 0.3), cv, 0.075 * k), mad(lerp(J[j], lo2, 0.32), cv, 0.065 * k), side, k, boneW(B[j - 1]), boneW(B[j]));
        }
        out.node(hs, 'foot', rigid({ o: ground, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, kf, hs.at.foot, boneW(B[3])));
      } else {
        out.node(hs, 'housing', stretch(c.bottom, pin, side, k, hs.at.housing, boneW(B[2]), boneW(B[2])));
        out.node(hs, 'claws', rigid({ o: ground, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, kf, hs.at.claws, boneW(B[3])));
      }
      const pq = c.t.at(sCut - 0.08 * k, L.side * Math.PI / 2);
      ports.push({ at: { p: mad(pq.p, pq.n, 0.03 * k), w: pq.w }, neck: false });
    }

    // ------------------------------------------------ the tool arm: on a splice's extra arms in place of the forearms, else a boom on the shoulder
    const tool = TOOLS.find(has), ts = tool ? S(tool) : null;
    if (tool && ts) {
      const nTool = fit.filter((x) => x === tool).length;
      const mids = six ? legs.filter((l) => l.pair === 1 && l.J.length >= 4).sort((a, b) => a.side - b.side) : [];
      const arms = nTool >= 2 ? mids : mids.slice(0, 1);
      if (arms.length) for (const L of arms) {
        const B = L.B, J = L.J, sCut = L.cum[1] + (L.cum[2] - L.cum[1]) * 0.22, c = cutLeg(L, sCut), k = c.k;
        fitStump(c);
        const ground: V3 = [J[3][0], 0, J[3][2]], reach = len(sub(ground, J[2])), y = nrm(sub(ground, J[2])), kt = clamp(reach / TOOL_REACH, k * 0.7, k * 1.8);
        const x = nrm(perp(c.X, y)), wrist = J[2];
        out.node(ts, 'fore', stretch(c.bottom, wrist, c.X, k, ts.at.fore, boneW(B[1]), boneW(B[1])));
        out.node(ts, 'hub', rigid({ o: wrist, x, y, z: crs(x, y) }, k * 0.9, ts.at.hub, boneW(B[2])));
        const cv = convex(L, 2, [0, 0, -1]);
        ram(ts, mad(lerp(c.bottom, wrist, 0.3), cv, 0.07 * k), mad(wrist, y, 0.12 * kt), c.X, k, boneW(B[1]), boneW(B[2]));
        out.node(ts, 'tool', rigid({ o: wrist, x, y, z: crs(x, y) }, kt, ts.at.tool, boneW(B[2])));
        const pq = c.t.at(sCut - 0.08 * k, L.side * Math.PI / 2);
        ports.push({ at: { p: mad(pq.p, pq.n, 0.03 * k), w: pq.w }, neck: false });
      } else {
        // the boom on the right shoulder (like an excavator's): up and forward to the elbow, the tool held out ahead
        const s = sAtT(0.98), a = trunk.across(s, 0, -0.3 * half(s, -1));
        out.node(ts, 'body', wrap(trunk, s, a, kT));
        const m = mount(trunk, s, a, kT, ts.at.m_turret), w = m.at.w;
        out.node(ts, 'm_turret', m.f);
        const base = m.pt(ts.at.shoulder).p, elbow = add(base, scl([-0.16, 0.42, 0.5], kT)), wrist = add(elbow, scl([-0.06, -0.36, 0.62], kT));
        const d1 = nrm(sub(elbow, base)), d2 = nrm(sub(wrist, elbow)), ax = nrm(crs(d1, d2), [1, 0, 0]);
        out.node(ts, 'boom', stretch(base, elbow, ax, kT, ts.at.boom, w, w));
        out.node(ts, 'fore', stretch(elbow, wrist, ax, kT, ts.at.fore, w, w));
        out.node(ts, 'hub', rigid({ o: elbow, x: ax, y: d2, z: crs(ax, d2) }, kT, ts.at.hub, w));
        const up1 = crs(ax, d1), up2 = crs(ax, d2);
        ram(ts, mad(lerp(base, elbow, 0.35), up1, 0.08 * kT), mad(lerp(elbow, wrist, 0.3), up2, 0.06 * kT), ax, kT, w, w);
        out.node(ts, 'tool', rigid({ o: wrist, x: ax, y: d2, z: crs(ax, d2) }, kT, ts.at.tool, w));
        ports.push({ at: m.pt(ts.at.port), neck: false });
      }
    }

    // ------------------------------------------------ the cables: each port to the spine socket over the hide, clipped down
    if (spine && sockB && sockF) {
      const kc = clamp(kT * 0.85, 0.25, 2.5), rc = 0.022 * kc, step = 0.07 * Math.max(0.6, kc), clipEvery = 0.32 * Math.max(0.7, kc);
      const cable = (pts: { p: V3; w: Wt; n: V3; surf: boolean }[]) => {
        let run = 0;
        for (let i = 0; i + 1 < pts.length; i++) {
          const A = pts[i], Bp = pts[i + 1], d = nrm(sub(Bp.p, A.p)), L = len(sub(Bp.p, A.p));
          if (L < 1e-4) continue;
          out.node(spine, 'cable', stretch(mad(A.p, d, -rc * 0.6), mad(Bp.p, d, rc * 0.6), A.n, kc, spine.at.cable, A.w, Bp.w, { ends: 0 }));
          run += L;
          if (A.surf && Bp.surf && run > clipEvery && i > 0 && i + 2 < pts.length) {
            run = 0;
            const x = nrm(crs(A.n, d)), o = mad(A.p, A.n, -(rc + 0.004 * kc));
            out.node(spine, 'clip', rigid({ o, x, y: A.n, z: crs(x, A.n) }, kc, spine.at.clip, A.w));
          }
        }
      };
      const lay = (t: Tube, q0: { s: number; a: number }, q1: { s: number; a: number }, pts: { p: V3; w: Wt; n: V3; surf: boolean }[]) => {
        const L = len(sub(t.pos(q0.s, q0.a), t.pos(q1.s, q1.a))) * 1.25, n = Math.max(2, Math.ceil(L / step)), da = wrapA(q1.a - q0.a);
        for (let i = 0; i <= n; i++) {
          const F = t.at(q0.s + ((q1.s - q0.s) * i) / n, q0.a + (da * i) / n);
          pts.push({ p: mad(F.p, F.n, rc + 0.004 * kc), w: F.w, n: F.n, surf: true });
        }
      };
      const route = (from: Pt, to: Pt, viaNeck: boolean) => {
        const pts: { p: V3; w: Wt; n: V3; surf: boolean }[] = [{ p: from.p, w: from.w, n: [0, 1, 0], surf: false }];
        let q0 = trunk.proj(from.p);
        if (viaNeck && neck) {
          const qn = neck.proj(from.p);
          lay(neck, { s: Math.min(qn.s, neck.len), a: qn.a * 0.3 }, { s: 0, a: 0 }, pts);
          q0 = trunk.proj(pts[pts.length - 1].p);
        }
        lay(trunk, q0, trunk.proj(to.p), pts);
        pts.push({ p: to.p, w: to.w, n: pts[pts.length - 1].n, surf: false });
        if (pts.length > 1) pts[0].n = pts[1].n;
        cable(pts);
      };
      for (const p of ports) route(p.at, p.neck ? sockF : sockB, p.neck);
      // the collar's electrode lead up into the skull
      if (lead && skull && neck) {
        const pts: { p: V3; w: Wt; n: V3; surf: boolean }[] = [{ p: lead.p, w: lead.w, n: [0, 1, 0], surf: false }];
        const q = neck.proj(lead.p);
        lay(neck, { s: q.s + 0.06 * kN, a: 0 }, { s: neck.len + 0.02, a: 0 }, pts);
        pts.push({ p: skull.p, w: skull.w, n: pts[pts.length - 1].n, surf: false });
        pts[0].n = pts[1].n;
        cable(pts);
      }
    }
  }

  // ------------------------------------------------ a splice's graft seams: surgical staples across the scar
  CY_STATS.W = W; CY_STATS.staples = 0;
  if (seams && spine) {
    const SC = f.SCAR!, IDX = f.IDX, gap = 0.065 * clamp(W, 0.4, 2.5), ks = 1.3 * clamp(W, 0.4, 2.5);
    const cellOf = (p: V3) => `${Math.floor(p[0] / gap)},${Math.floor(p[1] / gap)},${Math.floor(p[2] / gap)}`;
    const grid = new Map<string, V3[]>(), seen = new Set<string>();
    const near = (p: V3) => {
      const c = [Math.floor(p[0] / gap), Math.floor(p[1] / gap), Math.floor(p[2] / gap)];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) for (const q of grid.get(`${c[0] + i},${c[1] + j},${c[2] + l}`) ?? []) if (len(sub(p, q)) < gap) return true;
      return false;
    };
    for (let t = 0; t < IDX.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = IDX[t + e], b = IDX[t + ((e + 1) % 3)];
      if (SC[a] < 0.99 || SC[b] < 0.99 || hide[a] || hide[b]) continue;
      const pa = pv(a), pb = pv(b), key = [cellOf(pa), cellOf(pb)].sort().join('|') + `|${Math.round(len(sub(pa, pb)) * 1e4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const L = len(sub(pb, pa)), n0 = Math.max(1, Math.round(L / gap));
      for (let i = 0; i < n0; i++) {
        const p = lerp(pa, pb, (i + 0.5) / n0);
        if (near(p)) continue;
        const c = cellOf(p); const l = grid.get(c); if (l) l.push(p); else grid.set(c, [p]);
        const n = nrm(add([f.N[a * 3], f.N[a * 3 + 1], f.N[a * 3 + 2]], [f.N[b * 3], f.N[b * 3 + 1], f.N[b * 3 + 2]])), d = nrm(sub(pb, pa)), x = nrm(crs(d, n));
        CY_STATS.staples++;
        out.node(spine, 'staple', rigid({ o: mad(p, n, 0.001 * ks), x, y: n, z: crs(x, n) }, ks, spine.at.staple, { j: [SI[a * 4], SI[a * 4 + 1], SI[a * 4 + 2], SI[a * 4 + 3]], w: [SW[a * 4], SW[a * 4 + 1], SW[a * 4 + 2], SW[a * 4 + 3]] }));
      }
    }
  }

  if (!out.I.length) return hid ? { geo: null, tex: null, hide, tris: 0 } : null;
  // ------------------------------------------------ the geometry and its page
  const pg = page(out, f.d), nOut = out.P.length / 3, UV = new Float32Array(nOut * 2);
  for (let v = 0; v < nOut; v++) {
    const im = out.pages[out.pg[v]].img, [ox, oy] = pg.off[out.pg[v]];
    UV[v * 2] = (ox + out.UV[v * 2] * im.w) / pg.w; UV[v * 2 + 1] = (oy + out.UV[v * 2 + 1] * im.h) / pg.h;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.P), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(out.N), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(out.J), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(out.W), 4));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(out.I), 1));
  return { geo, tex: creatureTexture(pg.data, pg.w, pg.h), hide: hid ? hide : null, tris: out.I.length / 3 };
}
