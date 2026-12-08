// DECO (src/deco): ported from LIMBOPHOBIA src/creatures/kit/anomalies.ts (its smooth-surface helpers only) (the user's own game, same author), imports rewritten for ODDWORLD.
import * as THREE from 'three';
import { ModelBuilder } from '../../limbo/gfx/modelBuilder';
import { atlas } from '../../gfx/mat/atlas';

export type V3 = [number, number, number];

// ====================================================================== smooth surfaces
const TMP_V = new THREE.Vector3(), TMP_N = new THREE.Vector3(), TMP_M3 = new THREE.Matrix3();
const ID = new THREE.Matrix4();
/** the builder's current transform (ModelBuilder keeps it private) */
export const mbMatrix = (mb: ModelBuilder): THREE.Matrix4 => (mb as unknown as { m: THREE.Matrix4 }).m ?? ID;

export interface SurfOpts {
  /** vertex tint */
  color?: number;
  /** per-vertex brightness (AO in creases, wet sheen...) on top of the tint */
  shade?: (i: number, j: number, p: V3) => number;
  /** per-vertex tint (overrides color) */
  tint?: (i: number, j: number, p: V3) => number;
  emissive?: number;
  /** flip the automatic outward orientation */
  flip?: boolean;
  /** orient faces away from this point (default: the centroid); null keeps the parametric orientation */
  inside?: V3 | null;
  /** fake top-light shading like ModelBuilder's faces (default true) */
  ao?: boolean;
  /** flat normals (faceted) */
  flat?: boolean;
}

const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm3 = (a: V3): V3 => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Generic grid surface with smooth normals. P(i, j) for i in 0..nu, j in 0..nv;
 * UV(i, j) in texture repeats (fit textures: 0..1). Appended into `mb` under
 * its current transform.
 */
export function surf(mb: ModelBuilder, nu: number, nv: number, P: (i: number, j: number) => V3, UV: (i: number, j: number, p: V3) => [number, number], tex: string, o: SurfOpts = {}) {
  const W = nu + 1, H = nv + 1, n = W * H;
  const pts: V3[] = new Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) pts[j * W + i] = P(i, j);
  // orientation
  let flip = !!o.flip;
  if (o.inside !== null) {
    let c: V3 = [0, 0, 0];
    if (o.inside) c = o.inside;
    else { for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } c = [c[0] / n, c[1] / n, c[2] / n]; }
    let s = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = pts[j * W + i], b = pts[j * W + i + 1], d = pts[(j + 1) * W + i], cc = pts[(j + 1) * W + i + 1];
      const nn = cross3(sub3(cc, a), sub3(d, b));
      const m: V3 = [(a[0] + cc[0]) / 2 - c[0], (a[1] + cc[1]) / 2 - c[1], (a[2] + cc[2]) / 2 - c[2]];
      s += dot3(nn, m);
    }
    if (s < 0) flip = !flip;
  }
  // smooth normals: face normals accumulated at the corners, coincident points merged
  const N: V3[] = pts.map(() => [0, 0, 0] as V3);
  const faceN = (a: V3, b: V3, c: V3, d: V3): V3 => { const nn = cross3(sub3(c, a), sub3(d, b)); return flip ? [-nn[0], -nn[1], -nn[2]] : nn; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const ia = j * W + i, ib = ia + 1, id = ia + W, ic = id + 1;
    const fn = faceN(pts[ia], pts[ib], pts[ic], pts[id]);
    for (const k of [ia, ib, ic, id]) { N[k][0] += fn[0]; N[k][1] += fn[1]; N[k][2] += fn[2]; }
  }
  if (!o.flat) {
    const groups = new Map<string, number[]>();
    for (let k = 0; k < n; k++) {
      const p = pts[k];
      const key = Math.round(p[0] * 4000) + ',' + Math.round(p[1] * 4000) + ',' + Math.round(p[2] * 4000);
      let l = groups.get(key); if (!l) groups.set(key, l = []); l.push(k);
    }
    for (const l of groups.values()) {
      if (l.length < 2) continue;
      const s: V3 = [0, 0, 0];
      for (const k of l) { s[0] += N[k][0]; s[1] += N[k][1]; s[2] += N[k][2]; }
      for (const k of l) N[k] = [s[0], s[1], s[2]];
    }
  }
  const r = atlas().get(tex);
  const m = mbMatrix(mb);
  TMP_M3.getNormalMatrix(m);
  const tint = o.color ?? 0xffffff;
  const emis = o.emissive ?? 0;
  const ao = o.ao !== false;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], atl: number[] = [], fx: number[] = [], idx: number[] = [];
  const emit = (k: number, i: number, j: number, nn: V3) => {
    const p = pts[k];
    TMP_V.set(p[0], p[1], p[2]).applyMatrix4(m);
    TMP_N.set(nn[0], nn[1], nn[2]).applyMatrix3(TMP_M3).normalize();
    pos.push(TMP_V.x, TMP_V.y, TMP_V.z);
    nor.push(TMP_N.x, TMP_N.y, TMP_N.z);
    const t = UV(i, j, p);
    uv.push(t[0], t[1]);
    const c = o.tint ? o.tint(i, j, p) : tint;
    let s = o.shade ? o.shade(i, j, p) : 1;
    if (ao) { const ny = TMP_N.y; s *= ny >= 0 ? 0.9 + 0.1 * ny : 0.9 + 0.32 * ny; }
    col.push(((c >> 16) & 255) / 255 * s, ((c >> 8) & 255) / 255 * s, (c & 255) / 255 * s);
    atl.push(r.u0, r.v0, r.du, r.dv);
    fx.push(emis, 0);
  };
  if (o.flat) {
    // faceted: unshared vertices per quad
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const ia = j * W + i, ib = ia + 1, id = ia + W, ic = id + 1;
      const fn = norm3(faceN(pts[ia], pts[ib], pts[ic], pts[id]));
      if (!isFinite(fn[0]) || len3(fn) < 0.5) continue;
      const base = pos.length / 3;
      emit(ia, i, j, fn); emit(ib, i + 1, j, fn); emit(ic, i + 1, j + 1, fn); emit(id, i, j + 1, fn);
      pushQuad(idx, base, base + 1, base + 2, base + 3, flip, pts[ia], pts[ib], pts[ic], pts[id]);
    }
  } else {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; emit(k, i, j, norm3(N[k])); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const ia = j * W + i, ib = ia + 1, id = ia + W, ic = id + 1;
      pushQuad(idx, ia, ib, ic, id, flip, pts[ia], pts[ib], pts[ic], pts[id]);
    }
  }
  if (!idx.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aAtlas', new THREE.Float32BufferAttribute(atl, 4));
  g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 2));
  g.setIndex(idx);
  mb.appendGeometry(g, ID);
  g.dispose();
}

function pushQuad(idx: number[], a: number, b: number, c: number, d: number, flip: boolean, A: V3, B: V3, C: V3, D: V3) {
  const t1 = len3(cross3(sub3(B, A), sub3(C, A))) > 1e-12, t2 = len3(cross3(sub3(C, A), sub3(D, A))) > 1e-12;
  // parametric order a(i,j) b(i+1,j) c(i+1,j+1) d(i,j+1): normal = (c-a)x(d-b) is +u x +v
  if (!flip) { if (t1) idx.push(a, b, c); if (t2) idx.push(a, c, d); }
  else { if (t1) idx.push(a, c, b); if (t2) idx.push(a, d, c); }
}

/** metres → texture repeats for an atlas texture */
export function texM(tex: string): [number, number] { const r = atlas().get(tex); return [r.mw, r.mh]; }

export interface TubeOpts extends SurfOpts {
  /** cross-section squash: [x, y] scale of the ring in the frame (1 = round) */
  squash?: [number, number] | ((t: number) => [number, number]);
  /** close the ends with a rounded cap (rings toward the axis) */
  capStart?: boolean; capEnd?: boolean;
  /** stretch the texture once around (u) and/or along (v) */
  fitU?: boolean; fitV?: boolean;
  /** extra texture offset (repeats) */
  u0?: number; v0?: number;
  /** reference "up" for the first frame (default world y, or z for vertical tubes) */
  up?: V3;
  /** angular offset of the seam */
  seam?: number;
  /** radial displacement per vertex: (t, angle) → multiplier around 1 */
  bump?: (t: number, a: number) => number;
}

/**
 * Tube along a polyline with radius r(t) (t = 0..1 along the length), segs
 * around; smooth shaded. Parallel-transport frames, so it does not twist.
 */
export function tube(mb: ModelBuilder, path: V3[], r: number | ((t: number) => number), segs: number, tex: string, o: TubeOpts = {}) {
  const rf = typeof r === 'number' ? () => r : r;
  const npts = path.length;
  // arc length
  const s: number[] = [0];
  for (let i = 1; i < npts; i++) s.push(s[i - 1] + len3(sub3(path[i], path[i - 1])));
  const L = s[npts - 1] || 1;
  // frames
  const T: V3[] = path.map((_, i) => norm3(sub3(path[Math.min(npts - 1, i + 1)], path[Math.max(0, i - 1)])));
  const up = o.up ?? (Math.abs(T[0][1]) > 0.9 ? [0, 0, 1] as V3 : [0, 1, 0] as V3);
  let Nn = norm3(cross3(cross3(T[0], up), T[0]));
  if (!isFinite(Nn[0])) Nn = [1, 0, 0];
  const NS: V3[] = [Nn], BS: V3[] = [norm3(cross3(T[0], Nn))];
  for (let i = 1; i < npts; i++) {
    // project previous normal onto the new tangent plane
    const prev = NS[i - 1];
    const d = dot3(prev, T[i]);
    let nn = norm3([prev[0] - T[i][0] * d, prev[1] - T[i][1] * d, prev[2] - T[i][2] * d]);
    if (!isFinite(nn[0])) nn = prev;
    NS.push(nn); BS.push(norm3(cross3(T[i], nn)));
  }
  // rings: optional caps add rings that close to the axis
  interface Ring { c: V3; n: V3; b: V3; r: number; t: number; v: number }
  const rings: Ring[] = [];
  const capRings = (i: number, dir: number, out: Ring[]) => {
    const r0 = rf(s[i] / L);
    for (const k of [0.92, 0.7, 0.38, 0]) {
      const a = Math.acos(Math.min(1, k));
      const off = Math.sin(a) * r0 * 0.85 * dir;
      const tt: V3 = T[i];
      out.push({ c: [path[i][0] + tt[0] * off, path[i][1] + tt[1] * off, path[i][2] + tt[2] * off], n: NS[i], b: BS[i], r: r0 * k, t: s[i] / L, v: s[i] + off });
    }
  };
  if (o.capStart) { const cs: Ring[] = []; capRings(0, -1, cs); rings.push(...cs.reverse()); }
  for (let i = 0; i < npts; i++) rings.push({ c: path[i], n: NS[i], b: BS[i], r: rf(s[i] / L), t: s[i] / L, v: s[i] });
  if (o.capEnd) capRings(npts - 1, 1, rings);
  const [mw, mh] = texM(tex);
  let rAvg = 0; for (const g of rings) rAvg += g.r; rAvg = Math.max(0.001, rAvg / rings.length);
  const circ = 2 * Math.PI * rAvg;
  const seam = o.seam ?? 0;
  const sq = o.squash;
  surf(mb, segs, rings.length - 1, (i, j) => {
    const g = rings[j];
    const a = seam + (i / segs) * Math.PI * 2;
    const q = typeof sq === 'function' ? sq(g.t) : sq || [1, 1];
    const rr = g.r * (o.bump ? o.bump(g.t, a) : 1);
    const cx = Math.cos(a) * rr * q[0], cy = Math.sin(a) * rr * q[1];
    return [g.c[0] + g.n[0] * cx + g.b[0] * cy, g.c[1] + g.n[1] * cx + g.b[1] * cy, g.c[2] + g.n[2] * cx + g.b[2] * cy];
  }, (i, j) => {
    const g = rings[j];
    const u = o.fitU ? i / segs : (i / segs) * circ / mw;
    const v = o.fitV ? (g.v - (rings[0].v)) / ((rings[rings.length - 1].v - rings[0].v) || 1) : g.v / mh;
    return [u + (o.u0 ?? 0), v + (o.v0 ?? 0)];
  }, tex, { ...o, inside: o.inside === undefined ? null : o.inside });
}

export interface BlobOpts extends SurfOpts {
  /** radial displacement: (dir) → multiplier around 1 */
  disp?: (d: V3, u: number, v: number) => number;
  fit?: boolean;
  /** only part of the sphere: v range 0 (top) .. 1 (bottom) */
  v0?: number; v1?: number;
  /** rotate the texture seam */
  seam?: number;
}

/** deformed ellipsoid, smooth shaded */
export function blob(mb: ModelBuilder, c: V3, r: V3, segs: number, rings: number, tex: string, o: BlobOpts = {}) {
  const [mw, mh] = texM(tex);
  const v0 = o.v0 ?? 0, v1 = o.v1 ?? 1;
  const seam = o.seam ?? 0;
  const circ = Math.PI * (r[0] + r[2]), half = Math.PI * r[1];
  surf(mb, segs, rings, (i, j) => {
    const th = seam + (i / segs) * Math.PI * 2, ph = (v0 + (j / rings) * (v1 - v0)) * Math.PI;
    const d: V3 = [Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)];
    const k = o.disp ? o.disp(d, i / segs, j / rings) : 1;
    return [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k];
  }, (i, j) => o.fit ? [i / segs, 1 - j / rings] : [(i / segs) * circ / mw, (1 - (v0 + (j / rings) * (v1 - v0))) * half / mh], tex, { ...o, inside: o.inside === undefined ? c : o.inside });
}

/** surface of revolution around +y through `c`: profile [radius, y] bottom → top */
