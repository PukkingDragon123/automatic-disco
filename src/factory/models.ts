// The machines as geometry: boxes, prisms and frusta in the texture-array material (tex.ts), one tile per world
// unit so plates, bricks and planks read at the same scale everywhere. Each model is a static body plus a few moving
// parts (drill shafts, press heads, flywheels, pump beams, turret heads) that are instanced separately and animated
// around a pivot. Local frame: origin at the footprint centre on the ground, +z forward (the output face).
import * as THREE from 'three';
import { L, labelLayer } from './tex';
import type { FKind } from './defs';

type V3 = [number, number, number];
interface BoxO { rx?: number; ry?: number; rz?: number; glow?: number; uv?: number; label?: boolean; sharp?: boolean; b?: number }
/** MODELS v8: the far level of detail is being built (no chamfers, bolts, gauges or thin rods; prism cylinders) */
let LOW = false;
/** MODELS v8: plate layers whose boxes get chamfered edges automatically (lamps, glass, belts and labels stay sharp) */
const BEVEL = new Set<number>([L.OLIVE, L.GUN, L.STEEL, L.HAZARD, L.BRICK, L.CONCRETE, L.COPPER, L.RUST, L.CREAM, L.RED, L.WOOD, L.TREAD, L.BRASS, L.GRILLE]);
export class MG {
  /** MODELS v8: chamfer every plate box of 10 cm and up, and round every cylinder of 6+ sides (smooth-shaded) */
  autoBevel = true;
  pos: number[] = []; nor: number[] = []; uv: number[] = []; lay: number[] = []; glw: number[] = [];
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private n = new THREE.Vector3();
  private push(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, layer: number, glow: number) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.lay.push(layer); this.glw.push(glow);
  }
  /** a quad from four corners (counter-clockwise seen from outside) with uv extents */
  quad(c: V3, a: V3[], u0: number, v0: number, u1: number, v1: number, layer: number, glow = 0) {
    const p = a.map((x) => new THREE.Vector3(x[0] + c[0], x[1] + c[1], x[2] + c[2]));
    const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0])).normalize();
    const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.push(p[i], n, uvs[i][0], uvs[i][1], layer, glow);
  }
  box(c: V3, s: V3, layer: number, o: BoxO = {}) {
    if (this.autoBevel && !LOW && !o.sharp && !o.label && !o.glow && BEVEL.has(layer)) {
      const mn = Math.min(s[0], s[1], s[2]);
      if (mn >= 0.1) { this.bbox(c, s, layer, { ...o, b: o.b ?? Math.min(0.045, Math.max(0.014, mn * 0.07)) }); return; }
    }
    this.e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); this.q.setFromEuler(this.e);
    const hs = [s[0] / 2, s[1] / 2, s[2] / 2], k = o.uv ?? 1;
    // faces: normal, u axis, v axis
    const F: [V3, V3, V3][] = [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]];
    for (const [n, u, w] of F) {
      const su = Math.abs(u[0]) * s[0] + Math.abs(u[1]) * s[1] + Math.abs(u[2]) * s[2], sv = Math.abs(w[0]) * s[0] + Math.abs(w[1]) * s[1] + Math.abs(w[2]) * s[2];
      const corner = (a: number, b: number) => this.v.set((n[0] + u[0] * a + w[0] * b) * hs[0], (n[1] + u[1] * a + w[1] * b) * hs[1], (n[2] + u[2] * a + w[2] * b) * hs[2]).applyQuaternion(this.q).add(new THREE.Vector3(...c)).clone();
      const P = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      const N = this.n.set(n[0], n[1], n[2]).applyQuaternion(this.q).clone();
      const lab = o.label && n[2] === 1;
      const lay = lab ? layer : o.label ? L.OLIVE : layer;
      const U1 = lab ? 1 : su * k, V1 = lab ? 1 : sv * k;
      const uvs = [[0, 0], [U1, 0], [U1, V1], [0, V1]];
      for (const i of [0, 1, 2, 0, 2, 3]) this.push(P[i], N, uvs[i][0], uvs[i][1], lay, o.glow ?? 0);
    }
  }
  /** an n-sided prism / frustum along an axis (radius r0 at the bottom, r1 at the top), capped */
  cyl(c: V3, r0: number, h: number, layer: number, o: { r1?: number; n?: number; axis?: 'x' | 'y' | 'z'; cap?: number; glow?: number; rot?: number; open?: boolean; facet?: boolean } = {}) {
    let n = o.n ?? 8;
    const r1 = o.r1 ?? r0, ax = o.axis ?? 'y';
    // MODELS v8: round things are round (6+ sides grow with the radius, smooth-shaded); prisms below 6 sides stay
    const round = this.autoBevel && !LOW && !o.facet && n >= 6;
    if (round) n = Math.max(n, Math.min(28, Math.round(7 + Math.max(r0, r1) * 30)));
    const rot = o.rot ?? Math.PI / n;
    const map = (x: number, y: number, z: number): THREE.Vector3 => ax === 'y' ? new THREE.Vector3(x, y, z) : ax === 'x' ? new THREE.Vector3(y, -x, z) : new THREE.Vector3(x, z, y);
    const C = new THREE.Vector3(...c);
    const per = 2 * Math.PI * Math.max(r0, r1);
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * Math.PI * 2, a1 = rot + ((i + 1) / n) * Math.PI * 2;
      const p = [map(Math.cos(a0) * r0, -h / 2, Math.sin(a0) * r0), map(Math.cos(a1) * r0, -h / 2, Math.sin(a1) * r0), map(Math.cos(a1) * r1, h / 2, Math.sin(a1) * r1), map(Math.cos(a0) * r1, h / 2, Math.sin(a0) * r1)].map((v) => v.add(C));
      const am = (a0 + a1) / 2, nn = map(Math.cos(am), (r0 - r1) / h, Math.sin(am)).normalize();
      const n0 = round ? map(Math.cos(a0), (r0 - r1) / h, Math.sin(a0)).normalize() : nn, n1 = round ? map(Math.cos(a1), (r0 - r1) / h, Math.sin(a1)).normalize() : nn;
      const vn = [n0, n1, n1, n0];
      const u0 = (i / n) * per, u1 = ((i + 1) / n) * per;
      const uvs = [[u0, 0], [u1, 0], [u1, h], [u0, h]];
      for (const k of ax === 'z' ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) this.push(p[k], vn[k], uvs[k][0], uvs[k][1], layer, o.glow ?? 0);
      if (!o.open) for (const [yy, rr, sgn] of [[h / 2, r1, 1], [-h / 2, r0, -1]] as const) {
        if (rr <= 0.001) continue;
        const q0 = map(Math.cos(a0) * rr, yy, Math.sin(a0) * rr).add(C), q1 = map(Math.cos(a1) * rr, yy, Math.sin(a1) * rr).add(C), cc = map(0, yy, 0).add(C);
        const cn = map(0, sgn, 0);
        const tri = (sgn > 0) !== (ax === 'z') ? [cc, q1, q0] : [cc, q0, q1];
        for (const t of tri) { const l = t.clone().sub(C); this.push(t, cn, ax === 'y' ? l.x : l.z, ax === 'y' ? l.z : l.y, o.cap ?? layer, o.glow ?? 0); }
      }
    }
  }
  /** a sloped hopper: square frustum */
  hopper(c: V3, s0: number, s1: number, h: number, layer: number) { this.cyl(c, s0 * 0.7071, h, layer, { r1: s1 * 0.7071, n: 4, rot: Math.PI / 4 }); }
  /** a ladder up a face */
  ladder(x: number, z: number, y0: number, y1: number, ry = 0) {
    const s = Math.sin(ry), c = Math.cos(ry);
    for (const o of [-0.13, 0.13]) this.box([x + c * o, (y0 + y1) / 2, z - s * o], [0.04, y1 - y0, 0.04], L.STEEL, { ry });
    for (let y = y0 + 0.2; y < y1; y += 0.25) this.box([x, y, z], [0.26, 0.03, 0.03], L.STEEL, { ry });
  }
  /** a bolted label plate facing +z (or rotated) */
  label(c: V3, w: number, h: number, name: string, ry = 0) { this.box(c, [w, h, 0.04], labelLayer(name), { ry, label: true }); }
  /** the status lamp: a beacon on a short stub, a ribbed lens that takes the instance's status colour, a cage over it */
  lamp(c: V3) {
    this.cyl([c[0], c[1] - 0.13, c[2]], 0.03, 0.1, L.GUN, { n: 6 });
    this.cyl([c[0], c[1] - 0.075, c[2]], 0.075, 0.035, L.GUN, { n: 10 });
    this.cyl([c[0], c[1] + 0.005, c[2]], 0.06, 0.13, L.LAMP, { n: 8, glow: 2, facet: true });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; this.box([c[0] + Math.cos(a) * 0.066, c[1], c[2] + Math.sin(a) * 0.066], [0.012, 0.15, 0.012], L.GUN, { sharp: true }); }
    this.cyl([c[0], c[1] + 0.085, c[2]], 0.078, 0.025, L.GUN, { n: 10 });
  }
  // ------------------------------------------------------------------ MODELS v8: the detail kit
  /** a polygon (3 or 4 points, any order round its rim) with an outward normal; uvs by planar projection in metres */
  poly(pts: THREE.Vector3[], n: THREE.Vector3, layer: number, glow = 0) {
    const a = new THREE.Vector3().subVectors(pts[1], pts[0]), b = new THREE.Vector3().subVectors(pts[2], pts[0]);
    if (a.cross(b).dot(n) < 0) pts = [...pts].reverse();
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const uvOf = (p: THREE.Vector3): [number, number] => ay >= ax && ay >= az ? [p.x, n.y < 0 ? p.z : -p.z] : ax >= az ? [n.x < 0 ? p.z : -p.z, p.y] : [n.z < 0 ? -p.x : p.x, p.y];
    const idx = pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    for (const i of idx) { const [u, v] = uvOf(pts[i]); this.push(pts[i], n, u, v, layer, glow); }
  }
  /** a box with chamfered edges (b metres): the lit lip on every edge reads as machined plate, not a primitive */
  bbox(c: V3, s: V3, layer: number, o: BoxO & { b?: number } = {}) {
    const b = Math.min(o.b ?? 0.035, s[0] * 0.3, s[1] * 0.3, s[2] * 0.3);
    if (b < 0.004 || o.label || LOW) { this.box(c, s, layer, { ...o, sharp: true }); return; }
    this.e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); this.q.setFromEuler(this.e);
    const h = [s[0] / 2, s[1] / 2, s[2] / 2], C = new THREE.Vector3(...c), q = this.q, glow = o.glow ?? 0;
    // the point of corner (sx, sy, sz) that lies on the face across axis a
    const P = (a: number, sg: number[]) => { const v = [0, 0, 0]; for (let k = 0; k < 3; k++) v[k] = sg[k] * (k === a ? h[k] : h[k] - b); return new THREE.Vector3(v[0], v[1], v[2]).applyQuaternion(q).add(C); };
    const N = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().applyQuaternion(q);
    // faces
    for (let a = 0; a < 3; a++) for (const sa of [-1, 1]) {
      const u = (a + 1) % 3, w = (a + 2) % 3, pts: THREE.Vector3[] = [];
      for (const [su, sw] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const sg = [0, 0, 0]; sg[a] = sa; sg[u] = su; sg[w] = sw; pts.push(P(a, sg)); }
      const nv = [0, 0, 0]; nv[a] = sa; this.poly(pts, N(nv[0], nv[1], nv[2]), layer, glow);
    }
    // edges: along axis a, between the faces across u and w
    for (let a = 0; a < 3; a++) for (const su of [-1, 1]) for (const sw of [-1, 1]) {
      const u = (a + 1) % 3, w = (a + 2) % 3, pts: THREE.Vector3[] = [];
      for (const [sa, f] of [[-1, u], [-1, w], [1, w], [1, u]] as const) { const sg = [0, 0, 0]; sg[a] = sa; sg[u] = su; sg[w] = sw; pts.push(P(f, sg)); }
      const nv = [0, 0, 0]; nv[u] = su; nv[w] = sw; this.poly(pts, N(nv[0], nv[1], nv[2]), layer, glow);
    }
    // corners
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const sg = [sx, sy, sz]; this.poly([P(0, sg), P(1, sg), P(2, sg)], N(sx, sy, sz), layer, glow); }
  }
  /** a hex bolt head with its washer, standing out of a face along normal n */
  bolt(c: V3, n: V3 = [0, 0, 1], r = 0.022, layer: number = L.STEEL) {
    if (LOW) return;
    const ax = Math.abs(n[0]) > 0.7 ? 'x' : Math.abs(n[1]) > 0.7 ? 'y' : 'z';
    const off = (d: number): V3 => [c[0] + n[0] * d, c[1] + n[1] * d, c[2] + n[2] * d];
    // a hex head on a broad shoulder: sides and the top cap only (the face hides the bottom), 24 triangles
    const N = new THREE.Vector3(...n).normalize(), qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), N), C = new THREE.Vector3(...c);
    const ring = (rr: number, h: number, rot: number) => Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos(rot + (i / 6) * Math.PI * 2) * rr, h, Math.sin(rot + (i / 6) * Math.PI * 2) * rr).applyQuaternion(qq).add(C));
    const b0 = ring(r * 1.25, 0, 0), b1 = ring(r, 0.007, Math.PI / 6), t1 = ring(r, 0.02, Math.PI / 6);
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6, sn = new THREE.Vector3().subVectors(t1[i].clone().add(t1[j]).multiplyScalar(0.5), C).sub(N.clone().multiplyScalar(0.02)).normalize();
      this.poly([b1[i], b1[j], t1[j], t1[i]], sn, layer);
      this.poly([b0[i], b0[j], b1[j], b1[i]], sn.clone().add(N).normalize(), layer);
    }
    this.poly([t1[0], t1[1], t1[2], t1[3]], N, layer); this.poly([t1[0], t1[3], t1[4], t1[5]], N, layer);
    void ax; void off;
  }
  /** a row of bolts from a to b (inclusive) on a face with normal n */
  bolts(a: V3, b: V3, count: number, n: V3 = [0, 0, 1], r = 0.02, layer: number = L.STEEL) {
    for (let i = 0; i < count; i++) { const t = count === 1 ? 0.5 : i / (count - 1); this.bolt([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], n, r, layer); }
  }
  /** a round bar / pipe between two points (n sides), with optional end flanges */
  rod(a: V3, b: V3, r: number, layer: number, o: { n?: number; flange?: number; flangeLayer?: number; open?: boolean } = {}) {
    if (LOW && r < 0.02) return;
    if (LOW) o = { ...o, n: Math.min(o.n ?? 8, 6), flange: 0 };
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = new THREE.Vector3().subVectors(B, A), L0 = d.length();
    if (L0 < 1e-4) return;
    d.normalize();
    const n = o.n ?? 8, qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    // a side axis to ring round the rod
    const ring = (t: number, rr: number) => { const out: THREE.Vector3[] = []; for (let i = 0; i <= n; i++) { const an = (i / n) * Math.PI * 2; out.push(new THREE.Vector3(Math.cos(an) * rr, t, Math.sin(an) * rr).applyQuaternion(qq).add(A)); } return out; };
    const seg = (t0: number, t1: number, rr: number, lay: number, cap: boolean) => {
      const r0 = ring(t0, rr), r1 = ring(t1, rr);
      const nr = (i: number) => { const an = (i / n) * Math.PI * 2; return new THREE.Vector3(Math.cos(an), 0, Math.sin(an)).applyQuaternion(qq); };
      for (let i = 0; i < n; i++) {
        const na = nr(i), nb = nr(i + 1);
        const u0 = (i / n) * Math.PI * 2 * rr, u1 = ((i + 1) / n) * Math.PI * 2 * rr;
        const P0 = r0[i], P1 = r0[i + 1], P2 = r1[i + 1], P3 = r1[i];
        for (const [p, nn, u, v] of [[P0, na, u0, t0], [P2, nb, u1, t1], [P1, nb, u1, t0], [P0, na, u0, t0], [P3, na, u0, t1], [P2, nb, u1, t1]] as const) this.push(p, nn, u, v, lay, 0);
      }
      if (cap) for (const [t, rs, sg] of [[t0, r0, -1], [t1, r1, 1]] as const) {
        const cc = new THREE.Vector3(0, t, 0).applyQuaternion(qq).add(A), cn = d.clone().multiplyScalar(sg);
        for (let i = 0; i < n; i++) this.poly([cc, rs[i], rs[i + 1]], cn, lay);
      }
    };
    seg(0, L0, r, layer, !o.open);
    if (o.flange) for (const t of [0.02, L0 - 0.02]) seg(t - 0.02, t + 0.02, r + o.flange, o.flangeLayer ?? L.STEEL, true);
  }
  /** a pipe run through points (elbow collars at the bends) */
  pipe(pts: V3[], r: number, layer: number, o: { n?: number; collar?: number; collarLayer?: number } = {}) {
    for (let i = 0; i + 1 < pts.length; i++) this.rod(pts[i], pts[i + 1], r, layer, { n: o.n ?? 8 });
    for (let i = 1; i + 1 < pts.length; i++) { const p = pts[i]; this.rod([p[0], p[1] - r * 1.2, p[2]], [p[0], p[1] + r * 1.2, p[2]], r * 1.3, o.collarLayer ?? L.STEEL, { n: o.n ?? 8 }); }
    if (o.collar) for (const p of [pts[0], pts[pts.length - 1]]) this.cyl(p, r + o.collar, 0.05, o.collarLayer ?? L.STEEL, { n: o.n ?? 8 });
  }
  /** a hanging cable between two points, sagging by `sag` metres */
  cable(a: V3, b: V3, sag: number, r = 0.018, layer: number = L.INK, segs = 6) {
    const pts: V3[] = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]); }
    for (let i = 0; i < segs; i++) this.rod(pts[i], pts[i + 1], r, layer, { n: 5, open: true });
  }
  /** a louvred vent on a face (centre, width, height), facing +z then turned by ry */
  vent(c: V3, w: number, h: number, ry = 0, layer: number = L.GUN) {
    const s = Math.sin(ry), co = Math.cos(ry), at = (dx: number, dy: number, dz: number): V3 => [c[0] + co * dx + s * dz, c[1] + dy, c[2] - s * dx + co * dz];
    this.bbox(at(0, 0, -0.005), [w + 0.06, h + 0.06, 0.03], layer, { ry, b: 0.01 });
    this.box(at(0, 0, 0.008), [w, h, 0.01], L.INK, { ry });
    const n = LOW ? 0 : Math.max(2, Math.round(h / 0.07));
    for (let i = 0; i < n; i++) this.box(at(0, -h / 2 + (i + 0.5) * (h / n), 0.03), [w - 0.02, 0.012, (h / n) * 1.1], layer, { ry, rx: -0.7 });
  }
  /** a hinged access hatch with a handle and corner screws, facing +z then turned by ry */
  hatch(c: V3, w: number, h: number, ry = 0, layer: number = L.GUN) {
    const s = Math.sin(ry), co = Math.cos(ry), at = (dx: number, dy: number, dz: number): V3 => [c[0] + co * dx + s * dz, c[1] + dy, c[2] - s * dx + co * dz];
    this.bbox(at(0, 0, 0.008), [w, h, 0.016], layer, { ry, b: 0.006 });
    this.box(at(w * 0.32, 0, 0.026), [0.03, h * 0.32, 0.02], L.STEEL, { ry });
    const nn: V3 = [s, 0, co];
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.bolt(at(dx * (w / 2 - 0.035), dy * (h / 2 - 0.035), 0.016), nn, 0.012);
  }
  /** a hazard-striped kerb or band (the HAZARD layer on a thin bevelled strip) */
  band(c: V3, s: V3, ry = 0) { this.bbox(c, s, L.HAZARD, { ry, b: 0.008 }); }
  /** an I-beam (flanges and web) from a to b along y, x or z */
  ibeam(c: V3, len: number, axis: 'x' | 'y' | 'z', w = 0.12, layer: number = L.GUN) {
    const t = 0.02;
    if (axis === 'y') { this.box(c, [t, len, w], layer); this.box([c[0] - w / 2, c[1], c[2]], [t, len, w], layer); this.box([c[0] + w / 2, c[1], c[2]], [t, len, w], layer); this.box(c, [w, len, t], layer); }
    else if (axis === 'x') { this.box([c[0], c[1] + w / 2, c[2]], [len, t, w], layer); this.box([c[0], c[1] - w / 2, c[2]], [len, t, w], layer); this.box(c, [len, w, t], layer); }
    else { this.box([c[0], c[1] + w / 2, c[2]], [w, t, len], layer); this.box([c[0], c[1] - w / 2, c[2]], [w, t, len], layer); this.box(c, [t, w, len], layer); }
  }
  /** a gauge: bezel, dial and needle (lit glass), facing +z then turned by ry */
  gauge(c: V3, r = 0.06, ry = 0) {
    if (LOW) return;
    const s = Math.sin(ry), co = Math.cos(ry), at = (dz: number): V3 => [c[0] + s * dz, c[1], c[2] + co * dz];
    this.cyl(at(0.01), r * 1.2, 0.03, L.BRASS, { n: 10, axis: 'z', rot: ry });
    this.box(at(0.027), [r * 1.5, r * 1.5, 0.004], L.CREAM, { ry });
    this.box(at(0.031), [0.01, r * 1.1, 0.004], L.RED, { ry, rz: 0.6 });
  }
  /** an indicator LED (lit while working; `status` takes the instance's status colour) */
  led(c: V3, status = false, s = 0.035) { this.box(c, [s, s, s], L.LAMP, { glow: status ? 2 : 1 }); }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLayer', new THREE.Float32BufferAttribute(this.lay, 1));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glw, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export interface Part { geo: THREE.BufferGeometry; pivot: V3; mode: 'spin' | 'bob' | 'rock' | 'yaw' | 'press'; axis: 'x' | 'y' | 'z'; speed: number; amp?: number }
export interface Model { base: THREE.BufferGeometry; parts: Part[]; lamp: V3; smoke?: V3[]; carry?: V3 }

function part(build: (m: MG) => void, pivot: V3, mode: Part['mode'], axis: Part['axis'], speed: number, amp?: number): Part {
  const m = new MG(); build(m);
  const g = m.geo(); g.translate(-pivot[0], -pivot[1], -pivot[2]);
  return { geo: g, pivot, mode, axis, speed, amp };
}
/** a concrete pad under every machine (it sits on its foundation) */
function pad(m: MG, w: number, d: number, h = 0.18) {
  // MODELS v8: a poured plinth with a chamfered edge, cast-in anchor bolts at the corners, a drain grate and the
  // hazard-painted kerb along the output face
  m.bbox([0, h / 2 - 0.06, 0], [w - 0.04, h + 0.12, d - 0.04], L.CONCRETE, { b: 0.04 });
  m.band([0, h + 0.006, d / 2 - 0.1], [w - 0.2, 0.014, 0.14]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * (w / 2 - 0.13), z = sz * (d / 2 - 0.13);
    m.box([x, h + 0.008, z], [0.12, 0.016, 0.12], L.STEEL);
    m.bolt([x, h + 0.016, z], [0, 1, 0], 0.024);
  }
  if (w >= 2) { m.box([-w / 2 + 0.32, h + 0.004, -d / 2 + 0.26], [0.26, 0.01, 0.16], L.INK); m.box([-w / 2 + 0.32, h + 0.009, -d / 2 + 0.26], [0.24, 0.006, 0.14], L.GRILLE); }
}
/** an output chute on the front face: a bolted steel trough on brackets with a rubber flap */
function chute(m: MG, x: number, y: number, d: number) {
  const z = d / 2 - 0.12;
  m.box([x, y, z], [0.42, 0.04, 0.36], L.STEEL, { rx: 0.35, sharp: true });
  for (const s of [-1, 1]) {
    m.box([x + s * 0.22, y + 0.06, z], [0.03, 0.14, 0.36], L.GUN, { rx: 0.35 });
    m.bolts([x + s * 0.24, y + 0.06, z - 0.12], [x + s * 0.24, y + 0.0, z + 0.06], 2, [s, 0, 0], 0.012);
  }
  m.box([x, y - 0.08, z + 0.17], [0.4, 0.12, 0.012], L.INK, { rx: 0.1 });
  m.rod([x - 0.18, y - 0.2, z - 0.1], [x - 0.18, y - 0.02, z - 0.02], 0.015, L.GUN, { n: 5 });
  m.rod([x + 0.18, y - 0.2, z - 0.1], [x + 0.18, y - 0.02, z - 0.02], 0.015, L.GUN, { n: 5 });
}
/** an intake hopper on the back face: a funnel with a bolted collar, a hazard rim and a grille over its mouth */
function intake(m: MG, x: number, y: number, d: number) {
  const z = -d / 2 + 0.22;
  m.hopper([x, y, z], 0.34, 0.5, 0.3, L.GUN);
  m.box([x, y + 0.16, z], [0.52, 0.03, 0.52], L.GUN, { sharp: true });
  m.band([x, y + 0.178, z + 0.24], [0.5, 0.006, 0.04]);
  m.box([x, y - 0.17, z], [0.3, 0.06, 0.3], L.STEEL);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.bolt([x + a * 0.2, y + 0.175, z + b * 0.2], [0, 1, 0], 0.012);
  for (let k = -2; k <= 2; k++) m.box([x + k * 0.085, y + 0.17, z], [0.016, 0.02, 0.46], L.STEEL, { sharp: true });
}

/** MODELS v8: a cabinet housing: chamfered body, an overhanging cap plate, a base skirt, bolt columns at the corners */
function housing(m: MG, c: V3, s: V3, layer: number, o: { cap?: number } = {}) {
  m.bbox(c, s, layer, { b: 0.035 });
  const top = c[1] + s[1] / 2, bot = c[1] - s[1] / 2;
  if (o.cap !== 0) m.bbox([c[0], top + 0.025, c[2]], [s[0] + 0.07, 0.05, s[2] + 0.07], L.GUN, { b: 0.015 });
  m.bbox([c[0], bot + 0.035, c[2]], [s[0] + 0.05, 0.07, s[2] + 0.05], L.GUN, { b: 0.012 });
  const nB = Math.max(2, Math.round((s[1] - 0.15) / 0.22));
  for (const sz of [1, -1]) for (const sx of [-1, 1]) {
    const x = c[0] + sx * (s[0] / 2 - 0.06), z = c[2] + sz * (s[2] / 2 + 0.002);
    m.bolts([x, bot + 0.12, z], [x, top - 0.08, z], nB, [0, 0, sz], 0.016);
  }
}
/** MODELS v8: a painted roof on a housing whose top is at c (centre): an overhanging cap plate with standing seams,
 *  louvred vent boxes and mushroom vents where asked, and only a thin hazard band along the front edge */
function roof(m: MG, c: V3, w: number, d: number, o: { layer?: number; vents?: [number, number][]; mush?: [number, number][]; band?: boolean } = {}) {
  const L0 = o.layer ?? L.GUN, y = c[1];
  m.bbox([c[0], y + 0.03, c[2]], [w, 0.06, d], L0, { b: 0.015 });
  const n = Math.max(2, Math.round(w / 0.28));
  for (let i = 1; i < n; i++) m.box([c[0] - w / 2 + (i * w) / n, y + 0.072, c[2]], [0.022, 0.024, d - 0.05], L0, { sharp: true });
  if (o.band !== false) m.band([c[0], y + 0.063, c[2] + d / 2 - 0.035], [w - 0.03, 0.008, 0.05]);
  for (const [x, z] of o.vents ?? []) { m.bbox([c[0] + x, y + 0.15, c[2] + z], [0.3, 0.16, 0.24], L.GUN, { b: 0.012 }); m.vent([c[0] + x, y + 0.15, c[2] + z + 0.121], 0.24, 0.1); }
  for (const [x, z] of o.mush ?? []) { m.cyl([c[0] + x, y + 0.13, c[2] + z], 0.045, 0.14, L.STEEL); m.cyl([c[0] + x, y + 0.215, c[2] + z], 0.1, 0.045, L.STEEL, { r1: 0.03 }); }
}
/** MODELS v8: an I-beam skid frame under a machine (two runners and cross members) */
function skid(m: MG, x: number, y: number, z: number, w: number, d: number) {
  for (const s of [-1, 1]) m.ibeam([x + s * (w / 2 - 0.06), y, z], d, 'z', 0.1);
  for (const t of [-0.42, 0, 0.42]) m.ibeam([x, y, z + t * d], w - 0.12, 'x', 0.08);
}

const MODELS: Partial<Record<string, (tier: number) => Model>> = {
  depot: () => {
    // MODELS v8: a riveted receiving bin on a skid, four belt mouths with rubber flaps, a grilled funnel, the uplink
    // mast (copper rungs on insulators, a beacon) wired down through a junction box with a gauge
    const m = new MG(); pad(m, 2, 2);
    skid(m, 0, 0.22, 0, 1.56, 1.56);
    housing(m, [0, 0.58, 0], [1.5, 0.66, 1.5], L.OLIVE, { cap: 0 });
    m.hopper([0, 1.15, 0], 1.0, 1.5, 0.4, L.GUN);
    for (const s of [-1, 1]) { m.bbox([0, 1.36, s * 0.72], [1.52, 0.05, 0.08], L.GUN, { b: 0.01 }); m.bbox([s * 0.72, 1.36, 0], [0.08, 0.05, 1.36], L.GUN, { b: 0.01 }); }
    m.band([0, 1.39, 0.72], [1.5, 0.008, 0.05]);
    for (let k = -4; k <= 4; k++) { m.box([k * 0.15, 1.37, 0], [0.02, 0.03, 1.42], L.STEEL, { sharp: true }); }
    m.box([0, 1.375, 0], [1.42, 0.03, 0.02], L.STEEL, { sharp: true });
    for (const [x, z, r] of [[0, 0.78, 0], [0, -0.78, Math.PI], [0.78, 0, Math.PI / 2], [-0.78, 0, -Math.PI / 2]] as const) {
      const s = Math.sin(r), c = Math.cos(r), at = (dx: number, dy: number, dz: number): V3 => [x + c * dx + s * dz, dy, z - s * dx + c * dz];
      m.bbox(at(0, 0.42, 0.02), [0.56, 0.36, 0.08], L.GUN, { ry: r, b: 0.015 });
      m.box(at(0, 0.4, 0.07), [0.44, 0.24, 0.02], L.INK, { ry: r });
      for (let f = 0; f < 4; f++) m.box(at(-0.165 + f * 0.11, 0.4, 0.085), [0.1, 0.22, 0.01], L.BELT, { ry: r, rx: 0.08 });
      m.band(at(0, 0.62, 0.06), [0.56, 0.04, 0.02], r);
    }
    m.label([-0.4, 0.68, 0.78], 0.56, 0.34, 'CORE UPLINK');
    m.vent([0.35, 0.72, 0.775], 0.4, 0.22);
    // the mast
    const mx = 0.62, mz = -0.62;
    m.box([mx, 0.98, mz], [0.22, 0.08, 0.22], L.GUN);
    m.rod([mx, 0.98, mz], [mx, 2.5, mz], 0.04, L.COPPER, { n: 8 });
    for (let k = 0; k < 4; k++) { const y = 1.35 + k * 0.32, w = 0.34 - k * 0.06; m.rod([mx - w, y, mz], [mx + w, y, mz], 0.014, L.COPPER, { n: 5 }); for (const s of [-1, 1]) m.cyl([mx + s * w, y, mz], 0.025, 0.06, L.CREAM, { n: 8 }); }
    m.cyl([mx, 1.12, mz], 0.06, 0.12, L.CREAM, { n: 10 });
    for (const a of [0.6, 2.7, 4.7]) m.rod([mx, 2.2, mz], [mx + Math.cos(a) * 0.5, 1.0, mz + Math.sin(a) * 0.5], 0.006, L.STEEL, { n: 4 });
    m.lamp([mx, 2.62, mz]);
    // junction box and its cable to the ground
    m.bbox([-0.62, 1.0, -0.62], [0.3, 0.36, 0.2], L.GUN, { b: 0.02 });
    m.gauge([-0.62, 1.04, -0.51], 0.06);
    m.led([-0.52, 1.13, -0.515], true, 0.03);
    m.pipe([[-0.62, 0.82, -0.62], [-0.62, 0.3, -0.62], [-0.62, 0.22, -0.88]], 0.025, L.INK);
    return { base: m.geo(), parts: [], lamp: [mx, 2.62, mz] };
  },
  miner: (tier) => {
    // MODELS v8: a braced drill derrick on a tracked crawler base: lattice legs with cross bracing and gussets, a
    // motor head (cooling fins, a drive belt guard, a ladder and a railed platform), a hose loop to the bit, a gearbox
    const m = new MG(); pad(m, 2, 2);
    const H = 2.1 + tier * 0.3, body = tier === 3 ? L.CREAM : tier === 2 ? L.RED : L.OLIVE;
    // crawler base: two tracks and the deck
    for (const s of [-1, 1]) {
      m.bbox([s * 0.68, 0.36, 0], [0.34, 0.3, 1.86], L.INK, { b: 0.06 });
      for (let k = 0; k < 5; k++) m.cyl([s * 0.68, 0.33, -0.66 + k * 0.33], 0.1, 0.36, L.GUN, { axis: 'x' });
      m.bbox([s * 0.68, 0.48, 0], [0.38, 0.06, 1.7], L.GUN, { b: 0.015 });
    }
    m.bbox([0, 0.55, 0], [1.2, 0.14, 1.6], L.TREAD, { b: 0.02 });
    m.box([0, 0.56, 0], [0.5, 0.15, 0.5], L.INK);
    // the derrick: four raked legs, horizontal rings, X bracing on every face
    const legs: [number, number][] = [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]];
    const top = H - 0.32, inset = 0.26;
    for (const [x, z] of legs) m.rod([x, 0.6, z], [x * (1 - inset), top, z * (1 - inset)], 0.045, L.GUN, { n: 6 });
    const ring = (y: number) => { const k = 1 - inset * (y - 0.6) / (top - 0.6); return 0.62 * k; };
    for (const y of [1.15, top - 0.05]) { const r = ring(y); for (const [a, b] of [[[-r, -r], [r, -r]], [[r, -r], [r, r]], [[r, r], [-r, r]], [[-r, r], [-r, -r]]] as [number, number][][]) m.rod([a[0], y, a[1]], [b[0], y, b[1]], 0.028, L.GUN, { n: 5 }); }
    for (const [y0, y1] of [[0.62, 1.15], [1.15, top - 0.05]]) { const r0 = ring(y0), r1 = ring(y1); for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { m.rod([ax * r0, y0, az * r0], [bx * r1, y1, bz * r1], 0.018, L.GUN, { n: 4 }); m.rod([bx * r0, y0, bz * r0], [ax * r1, y1, az * r1], 0.018, L.GUN, { n: 4 }); } }
    // motor head
    housing(m, [0, H, 0], [1.0, 0.6, 1.0], body);
    for (let k = 0; k < 6; k++) m.box([0.52, H - 0.15 + k * 0.06, 0], [0.05, 0.02, 0.7], L.STEEL, { sharp: true });
    m.label([0, H, 0.51], 0.5, 0.36, 'MINER');
    m.bbox([-0.36, H + 0.42, 0.1], [0.24, 0.22, 0.5], L.GUN, { b: 0.02 });  // belt guard
    m.cyl([0.1, H + 0.42, 0.1], 0.18, 0.3, L.STEEL, { n: 14, axis: 'z' }); // motor
    for (let k = 0; k < 5; k++) m.cyl([0.1, H + 0.42, -0.02 + k * 0.06], 0.21, 0.015, L.GUN, { n: 14, axis: 'z' });
    m.gauge([0.3, H + 0.1, 0.51], 0.05);
    m.led([-0.3, H + 0.18, 0.515], true, 0.03); m.led([-0.22, H + 0.18, 0.515], false, 0.03);
    // platform rail on one side and a ladder up to it
    m.box([0, H - 0.34, -0.62], [1.1, 0.03, 0.26], L.TREAD, { sharp: true });
    for (const x of [-0.5, 0, 0.5]) m.rod([x, H - 0.33, -0.74], [x, H + 0.1, -0.74], 0.012, L.HAZARD, { n: 4 });
    m.rod([-0.5, H + 0.1, -0.74], [0.5, H + 0.1, -0.74], 0.012, L.HAZARD, { n: 4 });
    m.ladder(0.5, -0.78, 0.6, H - 0.34);
    // hose loop from the head down to the bit collar
    m.pipe([[0.35, H - 0.3, 0.35], [0.42, H - 0.7, 0.42], [0.3, 0.95, 0.3], [0.12, 0.82, 0.12]], 0.03, L.INK);
    m.cyl([0, 0.8, 0], 0.16, 0.12, L.STEEL, { n: 12 });
    if (tier >= 2) { m.cyl([-0.35, H + 0.62, -0.25], 0.16, 0.5, L.CREAM, { n: 12 }); m.cyl([-0.35, H + 0.88, -0.25], 0.17, 0.04, L.STEEL, { n: 12 }); m.cyl([0.3, H + 0.55, -0.3], 0.08, 0.4, L.COPPER, { n: 8 }); }
    if (tier >= 3) { m.bbox([0, H - 0.36, 0], [1.1, 0.1, 1.1], L.GUN, { b: 0.015 }); m.band([0, H - 0.36, 0.556], [1.08, 0.08, 0.012]); m.vent([0, H, -0.51], 0.6, 0.3, Math.PI); }
    chute(m, 0.45, 0.7, 2);
    m.bbox([0.45, 0.62, 0.5], [0.3, 0.2, 0.3], L.GUN, { b: 0.02 });
    m.lamp([-0.42, H + 0.48, 0.42]);
    const drill = part((p) => {
      p.cyl([0, H / 2 + 0.1, 0], 0.07, H - 0.2, L.STEEL, { n: 10 });
      // helical flights up the shaft
      for (let y = 0.35; y < H - 0.5; y += 0.07) p.box([0, y, 0], [0.26, 0.018, 0.07], L.STEEL, { ry: y * 9, sharp: true });
      p.cyl([0, 0.15, 0], 0.18, 0.3, L.RUST, { r1: 0.04, n: 6, facet: true });
      for (let k = 0; k < 3; k++) p.box([Math.cos(k * 2.1) * 0.12, 0.12, Math.sin(k * 2.1) * 0.12], [0.05, 0.05, 0.05], L.BRASS, { sharp: true });
    }, [0, 0, 0], 'spin', 'y', 6 + tier * 3);
    return { base: m.geo(), parts: [drill], lamp: [-0.42, H + 0.48, 0.42], smoke: tier === 3 ? [[-0.35, H + 0.95, -0.25]] : undefined };
  },
  pump: () => {
    // MODELS v8: a nodding-donkey pump: A-frame samson post with braces, walking beam with the horse head and bridle,
    // counterweight crank on the gearbox, motor with belt guard, the wellhead with valves and a pressure gauge
    const m = new MG(); pad(m, 2, 2, 0.12);
    skid(m, 0, 0.16, -0.25, 1.5, 1.2);
    housing(m, [0, 0.42, -0.55], [1.0, 0.44, 0.7], L.OLIVE);
    m.vent([0.51, 0.42, -0.55], 0.4, 0.22, Math.PI / 2);
    m.cyl([-0.3, 0.75, -0.55], 0.16, 0.36, L.STEEL, { n: 14, axis: 'x' });
    m.bbox([0.25, 0.78, -0.55], [0.12, 0.3, 0.4], L.GUN, { b: 0.02 });
    // wellhead
    m.cyl([0, 0.25, 0.62], 0.16, 0.3, L.STEEL, { n: 12 });
    m.cyl([0, 0.42, 0.62], 0.2, 0.05, L.STEEL, { n: 12 });
    m.cyl([0, 0.6, 0.62], 0.08, 0.35, L.STEEL, { n: 10 });
    m.pipe([[0, 0.5, 0.62], [0.35, 0.5, 0.62], [0.35, 0.3, 0.62], [0.35, 0.3, 0.9]], 0.05, L.COPPER, { collar: 0.02 });
    m.cyl([0.18, 0.5, 0.62], 0.08, 0.04, L.RED, { n: 10, axis: 'x' });
    m.gauge([-0.12, 0.5, 0.75], 0.05);
    // samson post
    for (const s of [-1, 1]) { m.rod([s * 0.32, 0.2, 0.15], [s * 0.06, 1.62, 0], 0.05, L.GUN, { n: 6 }); m.rod([s * 0.32, 0.2, -0.25], [s * 0.06, 1.62, 0], 0.035, L.GUN, { n: 6 }); }
    m.rod([-0.25, 0.7, 0.1], [0.25, 0.7, 0.1], 0.025, L.GUN, { n: 5 });
    m.bbox([0, 1.6, 0], [0.28, 0.1, 0.24], L.STEEL, { b: 0.015 });
    m.label([0, 0.42, -0.19], 0.5, 0.3, 'WATER PUMP');
    chute(m, -0.55, 0.5, 2);
    m.lamp([-0.38, 0.86, -0.75]);
    const beam = part((p) => {
      p.bbox([0, 1.72, -0.05], [0.12, 0.16, 1.8], L.RED, { b: 0.02 });
      // horse head
      p.bbox([0, 1.66, 0.88], [0.16, 0.44, 0.16], L.RED, { b: 0.02, rx: 0.2 });
      p.rod([0, 1.45, 0.98], [0, 0.6, 0.62], 0.012, L.STEEL, { n: 4 });
      p.bbox([0, 1.6, -0.88], [0.32, 0.32, 0.26], L.RUST, { b: 0.03 });
      p.cyl([0, 1.72, 0], 0.09, 0.24, L.STEEL, { n: 10, axis: 'x' });
    }, [0, 1.65, 0], 'rock', 'x', 1.6, 0.28);
    return { base: m.geo(), parts: [beam], lamp: [-0.38, 0.86, -0.75] };
  },
  excavator: () => {
    // MODELS v8: a bucket-wheel excavator: tracked chassis, the slewing cab with glazing, the boom on hydraulic rams,
    // the wheel with real scoop buckets and teeth, an engine house with an exhaust and a radiator grille
    const m = new MG(); pad(m, 2, 2, 0.12);
    for (const s of [-1, 1]) { m.bbox([s * 0.6, 0.3, -0.3], [0.3, 0.28, 1.3], L.INK, { b: 0.06 }); for (let k = 0; k < 4; k++) m.cyl([s * 0.6, 0.28, -0.8 + k * 0.33], 0.09, 0.32, L.GUN, { axis: 'x' }); }
    housing(m, [0, 0.62, -0.38], [1.3, 0.4, 1.0], L.OLIVE);
    m.vent([0.66, 0.62, -0.5], 0.5, 0.26, Math.PI / 2);
    m.bbox([0, 1.05, -0.62], [0.52, 0.4, 0.44], L.CREAM, { b: 0.025 });
    m.box([0, 1.1, -0.395], [0.44, 0.2, 0.02], L.PANE);
    m.box([0.265, 1.1, -0.62], [0.02, 0.2, 0.34], L.PANE);
    m.bbox([0, 1.27, -0.62], [0.56, 0.04, 0.48], L.GUN, { b: 0.012 });
    m.rod([-0.45, 0.85, -0.75], [-0.45, 1.45, -0.75], 0.04, L.RUST, { n: 8 });
    m.cyl([-0.45, 1.47, -0.75], 0.05, 0.04, L.STEEL, { n: 8 });
    for (const s of [-1, 1]) {
      m.bbox([s * 0.5, 0.8, 0.2], [0.08, 0.12, 0.9], L.GUN, { rx: -0.45, b: 0.015 });
      m.rod([s * 0.42, 0.7, -0.1], [s * 0.42, 0.95, 0.4], 0.035, L.OLIVE, { n: 8 }); m.rod([s * 0.42, 0.95, 0.4], [s * 0.42, 1.0, 0.5], 0.018, L.STEEL, { n: 6 });
    }
    m.label([0, 0.6, 0.13], 0.5, 0.3, 'EXCAVATOR');
    chute(m, 0.6, 0.45, 2);
    m.lamp([0.5, 1.12, -0.8]);
    const wheel = part((p) => {
      p.cyl([0, 1.0, 0.62], 0.5, 0.1, L.RUST, { axis: 'x', n: 16 });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, y = 1.0 + Math.sin(a) * 0.5, z = 0.62 + Math.cos(a) * 0.5;
        p.rod([0, 1.0, 0.62], [0, y, z], 0.02, L.STEEL, { n: 4 });
        p.bbox([0, 1.0 + Math.sin(a) * 0.6, 0.62 + Math.cos(a) * 0.6], [0.32, 0.18, 0.2], L.STEEL, { rx: -a, b: 0.02 });
        for (const tx of [-0.1, 0, 0.1]) p.box([tx, 1.0 + Math.sin(a + 0.22) * 0.72, 0.62 + Math.cos(a + 0.22) * 0.72], [0.04, 0.06, 0.04], L.RUST, { rx: -a, sharp: true }); }
      p.cyl([0, 1.0, 0.62], 0.1, 0.4, L.GUN, { axis: 'x', n: 10 });
    }, [0, 1.0, 0.62], 'spin', 'x', 2.4);
    return { base: m.geo(), parts: [wheel], lamp: [0.5, 1.12, -0.8] };
  },
  belt: () => {
    const m = new MG();
    beltBody(m, 'straight');
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  smelter: () => {
    // MODELS v8: a firebrick furnace in a steel cage (corner angles, banding straps with bolts), a cast door frame
    // round the lit porthole, a charging hopper, a tapered stack with a rain cap and guy straps, the blower and its duct
    const m = new MG(); pad(m, 2, 2);
    m.bbox([0, 0.78, -0.05], [1.56, 1.2, 1.46], L.BRICK, { b: 0.03 });
    for (const [x, z] of [[-0.79, -0.79], [0.79, -0.79], [-0.79, 0.69], [0.79, 0.69]]) m.box([x, 0.78, z], [0.07, 1.24, 0.07], L.GUN, { sharp: true });
    for (const y of [0.35, 0.78, 1.2]) { m.box([0, y, -0.05], [1.62, 0.05, 1.52], L.RUST, { sharp: true }); for (const s of [-1, 1]) m.bolts([s * 0.79, y, 0.72], [s * 0.79, y, 0.72], 1, [0, 0, 1], 0.016); }
    m.bbox([0, 1.42, -0.05], [1.7, 0.1, 1.6], L.STEEL, { b: 0.02 });
    m.bbox([0, 1.62, -0.05], [1.26, 0.3, 1.16], L.BRICK, { b: 0.025 });
    // stack: tapered, banded, a rain cap on struts, straps to the roof
    m.cyl([-0.5, 2.3, -0.45], 0.2, 1.4, L.BRICK, { r1: 0.15 });
    for (const y of [1.9, 2.4, 2.9]) m.cyl([-0.5, y, -0.45], 0.2 - (y - 1.6) * 0.035 + 0.02, 0.05, L.RUST);
    m.cyl([-0.5, 3.04, -0.45], 0.16, 0.06, L.RUST);
    for (let k = 0; k < 3; k++) { const a = k * 2.1; m.rod([-0.5 + Math.cos(a) * 0.13, 3.05, -0.45 + Math.sin(a) * 0.13], [-0.5 + Math.cos(a) * 0.13, 3.22, -0.45 + Math.sin(a) * 0.13], 0.01, L.GUN, { n: 4 }); }
    m.cyl([-0.5, 3.24, -0.45], 0.28, 0.08, L.GUN, { r1: 0.04 });
    for (const [x, z] of [[0.1, -0.45], [-0.5, 0.15]]) m.rod([-0.5, 2.6, -0.45], [x, 1.78, z], 0.01, L.STEEL, { n: 4 });
    // furnace door: a cast frame, the porthole, hinges and a latch lever
    m.bbox([0.25, 0.76, 0.69], [0.78, 0.62, 0.06], L.GUN, { b: 0.02 });
    m.box([0.25, 0.76, 0.73], [0.5, 0.36, 0.03], L.GLASS, { glow: 1 });
    for (let k = 0; k < 4; k++) m.box([0.25 - 0.18 + k * 0.12, 0.76, 0.75], [0.02, 0.38, 0.02], L.GUN, { sharp: true });
    for (const y of [0.6, 0.92]) m.cyl([-0.16, y, 0.71], 0.03, 0.1, L.STEEL);
    m.rod([0.66, 0.66, 0.74], [0.7, 0.92, 0.78], 0.015, L.STEEL, { n: 5 });
    m.bolts([-0.1, 1.05, 0.725], [0.6, 1.05, 0.725], 5, [0, 0, 1], 0.014); m.bolts([-0.1, 0.47, 0.725], [0.6, 0.47, 0.725], 5, [0, 0, 1], 0.014);
    m.label([-0.5, 0.98, 0.71], 0.42, 0.3, 'SMELTER');
    // blower and duct on the side
    m.cyl([0.88, 0.45, -0.3], 0.2, 0.18, L.OLIVE, { axis: 'x', n: 16 });
    m.pipe([[0.88, 0.45, -0.1], [0.88, 0.45, 0.2], [0.8, 0.45, 0.2]], 0.07, L.GUN, { collar: 0.02 });
    m.cyl([0.99, 0.45, -0.3], 0.12, 0.05, L.GRILLE, { axis: 'x', n: 12 });
    m.gauge([0.81, 0.95, 0.2], 0.05, Math.PI / 2);
    intake(m, 0, 1.85, 2);
    chute(m, 0.25, 0.4, 2);
    m.lamp([0.62, 1.66, 0.5]);
    return { base: m.geo(), parts: [], lamp: [0.62, 1.66, 0.5], smoke: [[-0.5, 3.3, -0.45]] };
  },
  foundry: () => {
    const m = new MG(); pad(m, 3, 3);
    for (const x of [-0.75, 0.75]) {
      m.box([x, 0.9, -0.2], [1.25, 1.5, 1.8], L.BRICK);
      m.box([x, 1.7, -0.2], [1.3, 0.1, 1.85], L.STEEL);
      m.cyl([x, 2.6, -0.8], 0.24, 1.8, L.BRICK, { n: 6, r1: 0.18 });
      m.box([x, 0.8, 0.71], [0.5, 0.45, 0.04], L.GLASS, { glow: 1 });
    }
    m.box([0, 0.6, 1.0], [2.2, 0.5, 0.7], L.OLIVE);
    m.label([0, 0.6, 1.36], 0.7, 0.4, 'FOUNDRY');
    m.box([0, 2.1, 0.2], [2.6, 0.1, 0.1], L.GUN); m.box([-1.3, 1.1, 0.2], [0.1, 2.0, 0.1], L.GUN); m.box([1.3, 1.1, 0.2], [0.1, 2.0, 0.1], L.GUN);
    intake(m, -0.75, 1.9, 3); intake(m, 0.75, 1.9, 3);
    chute(m, 0, 0.85, 3);
    m.lamp([1.1, 1.0, 1.2]);
    const ladle = part((p) => { p.box([0, 1.85, 0.2], [0.12, 0.4, 0.12], L.STEEL); p.cyl([0, 1.5, 0.2], 0.28, 0.35, L.RUST, { r1: 0.34, n: 8 }); p.box([0, 1.66, 0.2], [0.5, 0.02, 0.5], L.GLASS, { glow: 1 }); }, [0, 2.05, 0.2], 'press', 'x', 0.5, 0.9);
    // MODELS v8: steel cages and straps on the furnaces, cast door frames, stack bands and caps, the crucible
    // runway with its trolley rails, a tuyere air main with branches, gauges and the control desk
    for (const x of [-0.75, 0.75]) {
      for (const [dx, dz] of [[-0.63, -1.1], [0.63, -1.1], [-0.63, 0.7], [0.63, 0.7]]) m.box([x + dx, 0.9, -0.2 + dz + 0.2], [0.07, 1.54, 0.07], L.GUN, { sharp: true });
      for (const y of [0.4, 0.9, 1.4]) m.box([x, y, -0.2], [1.3, 0.05, 1.86], L.RUST, { sharp: true });
      m.bbox([x, 0.8, 0.72], [0.66, 0.6, 0.05], L.GUN, { b: 0.015 });
      m.bolts([x - 0.28, 1.06, 0.75], [x + 0.28, 1.06, 0.75], 4, [0, 0, 1], 0.013);
      for (const y of [2.0, 2.6, 3.2]) m.cyl([x, y, -0.8], 0.24 - (y - 1.7) * 0.034 + 0.02, 0.05, L.RUST);
      m.cyl([x, 3.52, -0.8], 0.24, 0.06, L.GUN, { r1: 0.05 });
      m.gauge([x + 0.4, 1.35, 0.7], 0.05);
    }
    m.pipe([[-1.45, 0.5, -0.9], [-1.45, 1.55, -0.9], [1.45, 1.55, -0.9], [1.45, 0.5, -0.9]], 0.07, L.GUN, { collar: 0.02 });
    for (const x of [-0.75, 0.75]) m.pipe([[x, 1.55, -0.9], [x, 1.3, -1.1]], 0.04, L.GUN);
    for (const x of [-1.3, 1.3]) m.bolts([x, 0.2, 0.25], [x, 2.0, 0.25], 6, [0, 0, 1], 0.014);
    m.box([0, 2.17, 0.2], [2.6, 0.03, 0.14], L.STEEL, { sharp: true });
    m.bbox([0, 0.95, 1.0], [0.8, 0.2, 0.4], L.GUN, { rx: -0.4, b: 0.015 });
    m.led([-0.25, 1.02, 1.14], true, 0.03); m.led([-0.15, 1.02, 1.14], false, 0.03);
    m.vent([0.75, 0.6, 1.355], 0.5, 0.26);
    return { base: m.geo(), parts: [ladle], lamp: [1.1, 1.0, 1.2], smoke: [[-0.75, 3.55, -0.8], [0.75, 3.55, -0.8]] };
  },
  ctor: () => {
    // MODELS v8: a C-frame press: the cast bed with T-slots, two columns with guide rails, the crown with the
    // hydraulic cylinder, hoses to the power pack, a guard cage, the control pendant on a boom
    const m = new MG(); pad(m, 2, 2);
    housing(m, [0, 0.45, 0], [1.6, 0.56, 1.6], L.OLIVE, { cap: 0 });
    m.bbox([0, 0.78, 0.15], [0.96, 0.08, 1.22], L.STEEL, { b: 0.02 });
    for (let k = -2; k <= 2; k++) m.box([k * 0.16, 0.825, 0.15], [0.04, 0.012, 1.16], L.INK, { sharp: true });
    for (const x of [-0.6, 0.6]) {
      m.bbox([x, 1.32, 0.15], [0.18, 1.08, 0.3], L.OLIVE, { b: 0.025 });
      m.box([x * 0.86, 1.32, 0.15], [0.03, 1.0, 0.08], L.STEEL, { sharp: true });
      m.bolts([x + (x > 0 ? 0.091 : -0.091), 0.9, 0.05], [x + (x > 0 ? 0.091 : -0.091), 1.75, 0.05], 4, [x > 0 ? 1 : -1, 0, 0], 0.015);
    }
    m.bbox([0, 1.92, 0.15], [1.4, 0.3, 0.42], L.OLIVE, { b: 0.03 });
    m.band([0, 2.1, 0.15], [1.44, 0.06, 0.46]);
    m.cyl([0, 2.28, 0.15], 0.15, 0.3, L.STEEL);
    m.cyl([0, 2.44, 0.15], 0.17, 0.04, L.GUN);
    // power pack at the back: tank, motor, hoses up to the cylinder
    m.bbox([0, 1.06, -0.56], [1.1, 0.7, 0.4], L.CREAM, { b: 0.03 });
    m.box([0.3, 1.12, -0.355], [0.22, 0.22, 0.02], L.PANE);
    m.label([-0.25, 1.12, -0.35], 0.36, 0.28, 'CONSTRUCTOR');
    m.gauge([0.3, 1.3, -0.35], 0.045);
    m.cyl([0.4, 0.7, -0.6], 0.12, 0.3, L.STEEL, { axis: 'x' });
    m.pipe([[0.12, 1.42, -0.5], [0.12, 2.0, -0.25], [0.06, 2.3, 0.05]], 0.025, L.INK);
    m.pipe([[-0.12, 1.42, -0.5], [-0.12, 2.0, -0.25], [-0.06, 2.3, 0.05]], 0.025, L.INK);
    m.vent([0.81, 0.45, 0.3], 0.5, 0.26, Math.PI / 2);
    // pendant control on a boom
    m.rod([-0.8, 1.6, -0.4], [-1.0, 1.75, 0.2], 0.02, L.GUN, { n: 5 });
    m.cable([-1.0, 1.75, 0.2], [-1.0, 1.1, 0.25], 0.0, 0.01, L.INK, 2);
    m.bbox([-1.0, 1.02, 0.25], [0.1, 0.18, 0.08], L.CREAM, { b: 0.012 });
    m.led([-1.0, 1.06, 0.295], true, 0.025);
    intake(m, 0, 0.85, 2);
    chute(m, 0, 0.6, 2);
    m.lamp([-0.55, 1.6, -0.55]);
    const press = part((p) => { p.bbox([0, 1.5, 0.15], [0.5, 0.3, 0.5], L.STEEL, { b: 0.02 }); p.box([0, 1.33, 0.15], [0.56, 0.06, 0.56], L.RUST, { sharp: true }); p.cyl([0, 1.75, 0.15], 0.07, 0.4, L.STEEL); for (const [x, z] of [[-0.2, -0.05], [0.2, -0.05], [-0.2, 0.35], [0.2, 0.35]]) p.bolt([x, 1.65, z], [0, 1, 0], 0.016); }, [0, 1.5, 0.15], 'press', 'y', 2.2, 0.38);
    return { base: m.geo(), parts: [press], lamp: [-0.55, 1.6, -0.55] };
  },
  assembler: () => {
    const m = new MG(); pad(m, 3, 3);
    m.box([0, 0.4, 0], [2.6, 0.5, 2.6], L.OLIVE);
    m.box([0, 0.68, 0], [1.2, 0.06, 2.4], L.BELT);
    for (const x of [-0.65, 0.65]) m.box([x, 0.7, 0], [0.08, 0.1, 2.4], L.GUN);
    m.box([0, 1.2, -1.05], [2.4, 1.1, 0.5], L.OLIVE);
    m.box([0, 1.8, -1.05], [2.5, 0.08, 0.6], L.STEEL);
    m.box([-0.6, 1.25, -0.79], [0.6, 0.5, 0.03], L.PANE);
    m.label([0.5, 1.25, -0.79], 0.6, 0.45, 'ASSEMBLER');
    for (const x of [-1.2, 1.2]) m.box([x, 1.4, 0.4], [0.16, 1.5, 0.16], L.GUN);
    m.bbox([0, 2.15, 0.4], [2.56, 0.14, 0.18], L.OLIVE, { b: 0.015 }); m.band([0, 2.15, 0.492], [2.5, 0.05, 0.006]);
    intake(m, -0.8, 0.75, 3); intake(m, 0.8, 0.75, 3);
    chute(m, 0, 0.6, 3);
    m.lamp([1.05, 1.95, -1.05]);
    const arm = (x: number, sp: number) => part((p) => {
      p.cyl([x, 2.0, 0.4], 0.14, 0.2, L.STEEL, { n: 6 });
      p.box([x, 1.7, 0.4], [0.1, 0.6, 0.1], L.RED);
      p.box([x + 0.25 * Math.sign(-x), 1.42, 0.4], [0.6, 0.08, 0.08], L.RED);
      p.box([x + 0.5 * Math.sign(-x), 1.18, 0.4], [0.06, 0.4, 0.06], L.STEEL);
      p.box([x + 0.5 * Math.sign(-x), 0.98, 0.4], [0.2, 0.06, 0.12], L.GUN);
    }, [x, 2.0, 0.4], 'yaw', 'y', sp, 0.9);
    // MODELS v8: bolted bed edges, belt rollers, a control console with a screen and lamps, cable trays to the robots,
    // vents and doubler plates on the back cabinet, base rings on the robot columns
    for (const s of [-1, 1]) m.bolts([s * 1.3, 0.55, -1.2], [s * 1.3, 0.55, 1.2], 6, [s, 0, 0], 0.016);
    for (let z = -1.0; z <= 1.0; z += 0.5) m.cyl([0, 0.66, z], 0.04, 1.18, L.STEEL, { axis: 'x' });
    for (const x of [-1.2, 1.2]) { m.cyl([x, 0.7, 0.4], 0.16, 0.06, L.STEEL); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; m.bolt([x + Math.cos(a) * 0.13, 0.74, 0.4 + Math.sin(a) * 0.13], [0, 1, 0], 0.012); } }
    m.vent([-0.6, 1.25, -1.31], 0.6, 0.4, Math.PI); m.vent([0.6, 1.25, -1.31], 0.6, 0.4, Math.PI);
    m.bbox([1.0, 0.95, 1.05], [0.5, 0.3, 0.3], L.CREAM, { rx: -0.5, b: 0.02 });
    m.box([1.0, 1.0, 1.15], [0.3, 0.14, 0.02], L.PANE, { rx: -0.5 });
    m.led([0.85, 0.93, 1.2], true, 0.03); m.led([1.15, 0.93, 1.2], false, 0.03);
    m.pipe([[-1.2, 2.25, 0.4], [-1.2, 2.3, -0.8], [-1.0, 1.85, -1.0]], 0.025, L.INK);
    m.pipe([[1.2, 2.25, 0.4], [1.2, 2.3, -0.8], [1.0, 1.85, -1.0]], 0.025, L.INK);
    m.gauge([-0.1, 1.55, -0.79], 0.05);
    return { base: m.geo(), parts: [arm(-1.2, 1.7), arm(1.2, -2.1)], lamp: [1.05, 1.95, -1.05] };
  },
  manufacturer: () => {
    const m = new MG(); pad(m, 4, 4);
    m.box([0, 1.25, -0.2], [3.6, 2.2, 3.2], L.CREAM);
    m.box([0, 0.35, -0.2], [3.64, 0.4, 3.24], L.OLIVE);
    m.box([0, 2.42, -0.2], [3.7, 0.12, 3.3], L.STEEL);
    m.box([0, 2.75, -0.2], [1.4, 0.55, 3.0], L.CREAM);
    for (let k = -1; k <= 1; k++) m.box([0.71, 2.75, -0.2 + k * 0.9], [0.02, 0.36, 0.6], L.PANE);
    for (let k = -1; k <= 1; k++) m.box([-0.71, 2.75, -0.2 + k * 0.9], [0.02, 0.36, 0.6], L.PANE);
    m.box([0, 1.0, 1.41], [1.6, 1.3, 0.04], L.HAZARD);
    m.box([0, 1.1, 1.42], [1.4, 1.1, 0.04], L.GUN);
    for (let y = 0.6; y < 1.6; y += 0.12) m.box([0, y, 1.45], [1.38, 0.02, 0.02], L.STEEL);
    m.label([-1.3, 1.6, 1.41], 0.7, 0.5, 'MANUFACTURER');
    m.box([1.81, 1.5, -0.2], [0.02, 0.8, 2.0], L.GRILLE);
    m.ladder(1.85, 0.9, 0.3, 2.5, Math.PI / 2);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) intake(m, x, 0.75, 4);
    chute(m, 0, 0.5, 4);
    m.lamp([1.4, 2.65, 1.2]);
    const fan = part((p) => { p.cyl([-1.0, 2.6, -1.0], 0.06, 0.1, L.GUN, { n: 6 }); for (let k = 0; k < 4; k++) p.box([-1.0, 2.62, -1.0], [0.9, 0.02, 0.16], L.STEEL, { ry: k * Math.PI / 4 }); }, [-1.0, 2.6, -1.0], 'spin', 'y', 5);
    m.box([-1.0, 2.55, -1.0], [1.0, 0.12, 1.0], L.GRILLE);
    // MODELS v8: wall panels with pilasters and bolts, a personnel door, downpipes and a rain gutter, roof vents and a
    // rail, an exterior service pipe run with valves, the dock door's guide rails and bump stops
    for (let k = 0; k < 5; k++) { const x = -1.8 + k * 0.9; m.box([x, 1.25, 1.41], [0.08, 2.2, 0.06], L.CREAM, { sharp: true }); m.bolts([x, 0.3, 1.45], [x, 2.25, 1.45], 6, [0, 0, 1], 0.014); }
    for (let k = 0; k < 5; k++) { const x = -1.8 + k * 0.9; m.box([x, 1.25, -1.81], [0.08, 2.2, 0.06], L.CREAM, { sharp: true }); }
    m.hatch([1.82, 0.95, 0.9], 0.6, 1.1, Math.PI / 2, L.GUN);
    for (const x of [-1.85, 1.85]) m.rod([x, 2.38, 1.43], [x, 0.3, 1.43], 0.04, L.STEEL, { n: 8 });
    m.box([0, 2.4, 1.48], [3.7, 0.06, 0.1], L.STEEL, { sharp: true });
    for (const s of [-1, 1]) { m.box([s * 0.82, 1.0, 1.45], [0.06, 1.4, 0.06], L.STEEL, { sharp: true }); m.bbox([s * 0.85, 0.3, 1.52], [0.14, 0.14, 0.12], L.INK, { b: 0.02 }); }
    m.pipe([[-1.85, 0.6, -1.0], [-1.85, 0.6, 1.0], [-1.85, 2.0, 1.0]], 0.06, L.COPPER, { collar: 0.02 });
    m.cyl([-1.92, 0.6, 0], 0.08, 0.04, L.RED, { axis: 'x' });
    for (const [x, z] of [[1.0, -1.2], [1.2, 0.5]]) { m.cyl([x, 2.6, z], 0.14, 0.2, L.STEEL); m.cyl([x, 2.74, z], 0.22, 0.06, L.STEEL, { r1: 0.04 }); }
    m.gauge([1.82, 1.8, 0.2], 0.06, Math.PI / 2);
    return { base: m.geo(), parts: [fan], lamp: [1.4, 2.65, 1.2], smoke: [[1.0, 3.2, -1.2]] };
  },
  refinery: () => {
    const m = new MG(); pad(m, 3, 3);
    m.cyl([-0.75, 1.05, -0.6], 0.6, 1.8, L.CREAM, { n: 10 });
    m.cyl([-0.75, 2.02, -0.6], 0.6, 0.16, L.STEEL, { r1: 0.3, n: 10 });
    m.cyl([0.75, 1.75, -0.7], 0.32, 3.2, L.STEEL, { n: 8 });
    for (let y = 0.6; y < 3.2; y += 0.55) m.cyl([0.75, y, -0.7], 0.36, 0.06, L.RED, { n: 8 });
    m.ladder(0.75, -0.3, 0.2, 3.2);
    m.cyl([-0.6, 0.55, 0.65], 0.42, 0.9, L.CREAM, { n: 8, axis: 'x' });
    for (const x of [-0.95, -0.25]) m.box([x, 0.25, 0.65], [0.1, 0.4, 0.6], L.GUN);
    m.cyl([0.1, 1.2, -0.6], 0.07, 1.3, L.COPPER, { n: 6, axis: 'x' });
    m.cyl([0.75, 0.4, 0.2], 0.07, 0.9, L.COPPER, { n: 6, axis: 'z' });
    m.box([0.75, 0.6, 0.8], [0.9, 0.9, 0.7], L.OLIVE);
    m.label([0.75, 0.65, 1.16], 0.6, 0.4, 'REFINERY');
    intake(m, -0.8, 0.25, 3); intake(m, 0.8, 0.25, 3);
    chute(m, 0, 0.45, 3);
    m.lamp([0.3, 1.2, 0.8]);
    // MODELS v8: tank hoops and a manway, platforms round the column with rails, a pipe rack with valves and
    // flanges, sight glasses, gauges and a flare tip
    for (const y of [0.5, 1.05, 1.6]) m.cyl([-0.75, y, -0.6], 0.62, 0.04, L.RUST);
    m.cyl([-0.75, 1.0, 0.02], 0.14, 0.06, L.STEEL, { axis: 'z' });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; m.bolt([-0.75 + Math.cos(a) * 0.11, 1.0 + Math.sin(a) * 0.11, 0.05], [0, 0, 1], 0.01); }
    for (const y of [1.4, 2.6]) { m.cyl([0.75, y, -0.7], 0.55, 0.05, L.TREAD); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; m.rod([0.75 + Math.cos(a) * 0.52, y, -0.7 + Math.sin(a) * 0.52], [0.75 + Math.cos(a) * 0.52, y + 0.32, -0.7 + Math.sin(a) * 0.52], 0.01, L.HAZARD, { n: 4 }); } }
    m.pipe([[-0.2, 2.0, -0.6], [0.3, 2.0, -0.6], [0.3, 2.0, -0.7], [0.45, 2.0, -0.7]], 0.05, L.COPPER, { collar: 0.02 });
    m.pipe([[1.2, 0.3, -0.2], [1.2, 0.9, -0.2], [1.2, 0.9, -0.7], [1.05, 0.9, -0.7]], 0.05, L.STEEL, { collar: 0.02 });
    m.cyl([1.2, 0.6, -0.2], 0.08, 0.04, L.RED);
    m.box([-0.75 + 0.62, 1.2, -0.6], [0.04, 0.6, 0.05], L.GLASS);
    m.gauge([0.75, 0.85, 1.16], 0.05);
    m.rod([0.75, 3.35, -0.7], [0.75, 3.7, -0.7], 0.03, L.STEEL, { n: 8 });
    return { base: m.geo(), parts: [], lamp: [0.3, 1.2, 0.8], smoke: [[0.75, 3.45, -0.7]] };
  },
  shed: () => {
    const m = new MG(); pad(m, 3, 3, 0.12);
    m.box([0, 0.3, 0], [2.6, 0.3, 2.6], L.BRICK);
    m.box([0, 0.47, 0], [2.4, 0.06, 2.4], L.MOSS);
    // V9: the beds hold what the shed grows: the planet's own species, set in by factory/v9.ts (the live flora's
    // meshes), not generic crops; here only the bed edging and the furrows between the rows
    for (const z of [-0.6, 0.6]) { m.box([0, 0.53, z], [2.3, 0.06, 0.58], L.COAL); for (const e of [-0.31, 0.31]) m.box([0, 0.56, z + e], [2.34, 0.12, 0.04], L.WOOD, { sharp: true }); }
    for (const x of [-1.3, 1.3]) for (const z of [-1.3, 0, 1.3]) m.box([x, 0.95, z], [0.06, 1.0, 0.06], L.STEEL);
    m.box([-0.68, 1.62, 0], [1.5, 0.04, 2.66], L.PANE, { rz: 0.5 }); m.box([0.68, 1.62, 0], [1.5, 0.04, 2.66], L.PANE, { rz: -0.5 });
    m.box([0, 1.98, 0], [0.08, 0.08, 2.7], L.STEEL);
    for (const z of [-1.3, 1.3]) m.box([0, 0.95, z], [2.6, 0.9, 0.02], L.PANE);
    m.label([1.0, 0.3, 1.31], 0.5, 0.26, 'GROW SHED');
    intake(m, 0, 0.2, 3);
    chute(m, -0.6, 0.35, 3);
    m.lamp([1.2, 0.6, 1.2]);
    // MODELS v8: glazing bars on the roof and the gables, a ridge vent, irrigation pipes with spray heads over the
    // beds, a water tank on a stand and a door
    for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) m.box([s * 0.68, 1.62, k * 0.55], [1.5, 0.05, 0.03], L.STEEL, { rz: s * -0.5 + 0, sharp: true });
    for (let k = -1; k <= 1; k++) for (const z of [-1.3, 1.3]) m.box([k * 0.65, 0.95, z], [0.03, 0.9, 0.04], L.STEEL, { sharp: true });
    m.bbox([0, 2.05, 0], [0.24, 0.1, 2.7], L.GUN, { b: 0.015 });
    for (const x of [-0.45, 0.45]) { m.rod([x, 1.45, -1.25], [x, 1.45, 1.25], 0.018, L.COPPER, { n: 5 }); for (let z = -1.0; z <= 1.0; z += 0.5) m.cyl([x, 1.4, z], 0.02, 0.05, L.BRASS, { n: 6 }); }
    for (const [x, z] of [[1.42, -1.42], [1.42, -1.1]]) m.rod([x, 0.2, z], [x, 0.8, z], 0.02, L.GUN, { n: 4 });
    m.cyl([1.55, 1.05, -1.25], 0.22, 0.5, L.CREAM);
    m.pipe([[1.55, 0.85, -1.05], [1.55, 0.6, -0.9], [1.3, 0.6, -0.9]], 0.02, L.INK);
    m.bbox([0, 0.85, 1.32], [0.5, 0.8, 0.03], L.GUN, { b: 0.01 });
    return { base: m.geo(), parts: [], lamp: [1.2, 0.6, 1.2] };
  },
  crate: () => {
    // MODELS v8: a steel-framed plank crate on a pallet: corner angles with gussets, cross straps, lifting eyes, a
    // stencilled plate, the lid hinges and hasp
    const m = new MG();
    m.box([0, 0.06, 0], [0.92, 0.12, 0.92], L.CONCRETE);
    for (const x of [-0.36, 0, 0.36]) m.box([x, 0.16, 0], [0.1, 0.08, 0.86], L.WOOD, { sharp: true });
    m.box([0, 0.21, 0], [0.86, 0.025, 0.86], L.WOOD, { sharp: true });
    m.bbox([0, 0.58, 0], [0.8, 0.72, 0.8], L.WOOD, { b: 0.012 });
    for (const [x, z] of [[-0.41, -0.41], [0.41, -0.41], [-0.41, 0.41], [0.41, 0.41]]) { m.box([x, 0.58, z], [0.06, 0.76, 0.06], L.STEEL); for (const y of [0.3, 0.86]) m.box([x * 0.92, y, z * 0.92], [0.08, 0.05, 0.08], L.GUN, { sharp: true }); }
    for (const s of [-1, 1]) { m.box([0, 0.58, s * 0.405], [0.82, 0.04, 0.012], L.GUN, { sharp: true }); m.box([s * 0.405, 0.58, 0], [0.012, 0.04, 0.82], L.GUN, { sharp: true }); }
    m.bbox([0, 0.96, 0], [0.84, 0.05, 0.84], L.WOOD, { b: 0.01 });
    for (const s of [-1, 1]) m.box([s * 0.25, 0.97, -0.41], [0.12, 0.04, 0.03], L.STEEL, { sharp: true });
    m.box([0, 0.93, 0.415], [0.06, 0.1, 0.02], L.BRASS, { sharp: true });
    for (const [x, z] of [[-0.36, -0.36], [0.36, 0.36]]) { m.cyl([x, 1.01, z], 0.035, 0.012, L.STEEL, { n: 10 }); }
    m.label([0, 0.58, 0.405], 0.44, 0.3, 'STORAGE');
    m.lamp([0.3, 1.12, -0.3]);
    return { base: m.geo(), parts: [], lamp: [0.3, 1.12, -0.3] };
  },
  silo: () => {
    // MODELS v8: a welded bulk tank on a braced four-leg stand, the cone with its discharge gate, hoops with bolted
    // lugs, a caged ladder to a railed roof walk, a breather and a fill pipe, the level gauge strip
    const m = new MG(); pad(m, 2, 2);
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { m.box([x, 0.6, z], [0.12, 0.86, 0.12], L.GUN); m.box([x, 0.22, z], [0.24, 0.03, 0.24], L.STEEL, { sharp: true }); m.bolt([x + 0.08, 0.235, z + 0.08], [0, 1, 0], 0.014); }
    for (const [a, b] of [[[-0.6, -0.6], [0.6, -0.6]], [[0.6, -0.6], [0.6, 0.6]], [[0.6, 0.6], [-0.6, 0.6]], [[-0.6, 0.6], [-0.6, -0.6]]] as [number, number][][]) { m.rod([a[0], 0.3, a[1]], [b[0], 0.9, b[1]], 0.016, L.GUN, { n: 4 }); m.rod([b[0], 0.3, b[1]], [a[0], 0.9, a[1]], 0.016, L.GUN, { n: 4 }); }
    m.cyl([0, 2.3, 0], 0.85, 2.9, L.CREAM);
    m.cyl([0, 0.75, 0], 0.15, 0.6, L.CREAM, { r1: 0.85 });
    m.cyl([0, 0.4, 0], 0.16, 0.1, L.STEEL);
    m.bbox([0, 0.32, 0.12], [0.2, 0.08, 0.28], L.STEEL, { b: 0.01 });
    m.cyl([0, 3.95, 0], 0.85, 0.4, L.STEEL, { r1: 0.15 });
    for (const y of [1.3, 2.3, 3.3]) { m.cyl([0, y, 0], 0.88, 0.06, L.RUST); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; m.bbox([Math.cos(a) * 0.89, y, Math.sin(a) * 0.89], [0.05, 0.1, 0.05], L.GUN, { b: 0.008 }); } }
    m.box([0.62, 2.3, 0.6], [0.04, 2.4, 0.06], L.GLASS, { ry: -Math.PI / 4 });
    // caged ladder and roof rail
    m.ladder(0.0, 0.9, 0.3, 3.8);
    for (let y = 1.4; y < 3.9; y += 0.5) m.pipe([[-0.2, y, 0.9], [-0.25, y, 1.15], [0.25, y, 1.15], [0.2, y, 0.9]], 0.01, L.STEEL, { n: 4 });
    for (const x of [-0.25, 0.25]) m.rod([x, 1.4, 1.15], [x, 3.9, 1.15], 0.01, L.STEEL, { n: 4 });
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; m.rod([Math.cos(a) * 0.7, 4.05, Math.sin(a) * 0.7], [Math.cos(a) * 0.7, 4.35, Math.sin(a) * 0.7], 0.01, L.HAZARD, { n: 4 }); }
    for (let k = 0; k < 10; k++) { const a0 = (k / 10) * Math.PI * 2, a1 = ((k + 1) / 10) * Math.PI * 2; m.rod([Math.cos(a0) * 0.7, 4.35, Math.sin(a0) * 0.7], [Math.cos(a1) * 0.7, 4.35, Math.sin(a1) * 0.7], 0.012, L.HAZARD, { n: 4 }); }
    m.pipe([[-0.3, 4.1, -0.3], [-0.3, 4.4, -0.3], [-0.42, 4.45, -0.3]], 0.04, L.STEEL);
    m.pipe([[0.75, 0.3, -0.6], [0.95, 0.3, -0.6], [0.95, 3.6, -0.6], [0.7, 3.9, -0.45]], 0.05, L.COPPER, { collar: 0.02 });
    m.label([0.55, 2.6, 0.66], 0.5, 0.4, 'SILO', 0.7);
    m.lamp([0, 4.25, 0]);
    chute(m, 0, 0.35, 2);
    return { base: m.geo(), parts: [], lamp: [0, 4.25, 0] };
  },
  boiler: () => {
    // MODELS v8: a riveted fire-tube boiler on a brick setting: the shell with hoops, a manhole and its yoke, the
    // firebox door, the steam dome with the safety valve and whistle, a sight glass, a feed pump and pipes, the stack
    const m = new MG(); pad(m, 2, 2);
    m.bbox([0, 0.45, 0], [1.5, 0.6, 1.7], L.BRICK, { b: 0.03 });
    m.box([0, 0.77, 0], [1.54, 0.05, 1.74], L.RUST, { sharp: true });
    m.cyl([0, 1.15, 0], 0.62, 1.7, L.OLIVE, { axis: 'z' });
    for (const z of [-0.8, -0.4, 0, 0.4, 0.8]) m.cyl([0, 1.15, z], 0.64, 0.05, L.RUST, { axis: 'z' });
    for (const z of [-0.85, 0.85]) for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; m.cyl([Math.cos(a) * 0.56, 1.15 + Math.sin(a) * 0.56, z + Math.sign(z) * 0.02], 0.018, 0.012, L.STEEL, { axis: 'z', n: 6, facet: true }); }
    // steam dome, safety valve, whistle
    m.cyl([0.0, 1.85, -0.2], 0.24, 0.28, L.OLIVE);
    m.cyl([0.0, 2.0, -0.2], 0.27, 0.04, L.RUST);
    m.cyl([0.1, 2.12, -0.15], 0.04, 0.2, L.BRASS); m.cyl([0.1, 2.24, -0.15], 0.06, 0.04, L.BRASS);
    m.cyl([-0.12, 2.1, -0.25], 0.025, 0.16, L.BRASS); m.cyl([-0.12, 2.22, -0.25], 0.04, 0.08, L.BRASS);
    // manhole on the shell top
    m.bbox([0, 1.75, 0.45], [0.3, 0.06, 0.22], L.STEEL, { b: 0.015 });
    m.rod([-0.12, 1.82, 0.45], [0.12, 1.82, 0.45], 0.015, L.STEEL, { n: 5 });
    // stack
    m.cyl([0.35, 2.2, -0.55], 0.14, 1.4, L.RUST);
    m.cyl([0.35, 2.92, -0.55], 0.18, 0.06, L.RUST);
    // firebox door and the sight glass
    m.bbox([0, 0.5, 0.86], [0.62, 0.46, 0.04], L.GUN, { b: 0.015 });
    m.box([0, 0.5, 0.89], [0.5, 0.34, 0.02], L.GLASS, { glow: 1 });
    for (let k = 0; k < 3; k++) m.box([-0.15 + k * 0.15, 0.5, 0.905], [0.02, 0.36, 0.015], L.GUN, { sharp: true });
    m.rod([0.36, 0.5, 0.92], [0.42, 0.62, 0.96], 0.014, L.STEEL, { n: 5 });
    m.box([0.48, 1.32, 0.86], [0.04, 0.24, 0.03], L.GLASS);
    m.gauge([0.25, 1.45, 0.8], 0.07);
    m.label([-0.42, 1.15, 0.87], 0.36, 0.28, 'BOILER');
    // feed pump and pipe
    m.cyl([-0.85, 0.55, 0.4], 0.12, 0.3, L.STEEL, { axis: 'x' });
    m.pipe([[-0.85, 0.65, 0.4], [-0.85, 1.0, 0.4], [-0.55, 1.0, 0.4]], 0.035, L.COPPER);
    m.pipe([[0.0, 2.0, 0.0], [0.0, 2.1, 0.3], [0.62, 2.1, 0.3], [0.62, 1.2, 0.85]], 0.04, L.COPPER, { collar: 0.015 });
    intake(m, -0.4, 0.85, 2);
    m.lamp([0.55, 1.95, 0.4]);
    return { base: m.geo(), parts: [], lamp: [0.55, 1.95, 0.4], smoke: [[0.35, 3.0, -0.55]] };
  },
  steamgen: () => {
    // MODELS v8: a turbine and dynamo set: the turbine casing (bolted split flange, governor, steam chest with valve
    // wheel), the coupling guard over the shaft, the dynamo with copper windings showing through its vents, the
    // exciter, cable trays to a terminal box, the flywheel
    const m = new MG(); pad(m, 2, 3);
    skid(m, 0, 0.22, 0, 1.4, 2.6);
    m.cyl([0, 0.8, -0.65], 0.55, 1.3, L.GUN, { axis: 'z', r1: 0.42 });
    m.box([0, 0.8, -0.65], [1.16, 0.05, 1.32], L.STEEL, { sharp: true });
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) m.bolt([s * 0.58, 0.83, -1.2 + k * 0.18], [0, 1, 0], 0.016);
    m.bbox([0.35, 1.38, -0.8], [0.3, 0.22, 0.4], L.GUN, { b: 0.02 });
    m.cyl([0.35, 1.58, -0.8], 0.12, 0.02, L.RED, { n: 14 });
    m.rod([0.35, 1.5, -0.8], [0.35, 1.58, -0.8], 0.015, L.STEEL, { n: 5 });
    m.cyl([-0.3, 1.32, -0.95], 0.08, 0.2, L.BRASS);
    m.pipe([[0, 0.8, -1.35], [0, 0.8, -1.55], [0, 1.6, -1.55], [0.35, 1.6, -1.0]], 0.09, L.COPPER, { collar: 0.03 });
    // bearing pedestals either side of the flywheel
    for (const z of [-0.18, 0.18]) { m.bbox([0, 0.5, z], [0.3, 0.5, 0.1], L.GUN, { b: 0.015 }); m.cyl([0, 0.8, z], 0.11, 0.1, L.STEEL, { axis: 'z' }); }
    // dynamo
    housing(m, [0, 0.75, 0.55], [1.1, 0.9, 1.1], L.OLIVE);
    for (const s of [-1, 1]) { m.vent([s * 0.56, 0.78, 0.55], 0.6, 0.4, s * Math.PI / 2); for (let k = 0; k < 4; k++) m.cyl([s * 0.5, 0.64 + k * 0.09, 0.55], 0.04, 0.5, L.COPPER, { axis: 'z', n: 8 }); }
    m.cyl([0, 0.75, 1.15], 0.22, 0.12, L.GUN, { axis: 'z' });
    m.bbox([0.4, 1.42, 0.9], [0.3, 0.26, 0.2], L.GUN, { b: 0.015 });
    m.gauge([0.4, 1.44, 1.005], 0.05);
    m.pipe([[0.4, 1.28, 0.9], [0.4, 1.28, 1.25], [0.4, 0.3, 1.32]], 0.03, L.INK);
    m.label([-0.56, 0.75, 0.55], 0.5, 0.4, 'STEAM GEN.', -Math.PI / 2);
    m.lamp([0.4, 1.62, 0.9]);
    const fly = part((p) => { p.cyl([0, 0.8, 0.0], 0.6, 0.12, L.RED, { axis: 'z' }); p.cyl([0, 0.8, 0.0], 0.48, 0.14, L.GUN, { axis: 'z' }); for (let k = 0; k < 6; k++) p.box([0, 0.8, 0.0], [0.95, 0.06, 0.05], L.STEEL, { rz: k * Math.PI / 6, sharp: true }); p.cyl([0, 0.8, 0], 0.1, 0.2, L.STEEL, { axis: 'z' }); }, [0, 0.8, 0.0], 'spin', 'z', 9);
    return { base: m.geo(), parts: [fly], lamp: [0.4, 1.62, 0.9] };
  },
  reactor: () => {
    const m = new MG(); pad(m, 3, 3);
    m.cyl([0, 1.6, 0], 1.3, 3.0, L.CONCRETE, { n: 10, r1: 0.95 });
    m.cyl([0, 3.2, 0], 0.95, 0.2, L.STEEL, { n: 10 });
    m.cyl([0, 3.5, 0], 0.7, 0.5, L.CONCRETE, { n: 10, r1: 0.8 });
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; m.box([Math.sin(a) * 1.12, 1.4, Math.cos(a) * 1.12], [0.3, 0.6, 0.06], L.TEAL, { ry: a, glow: 1 }); }
    m.cyl([0, 0.9, 0], 1.33, 0.18, L.HAZARD, { n: 10 });
    m.box([0, 0.55, 1.35], [0.9, 0.9, 0.3], L.OLIVE);
    m.label([0, 0.6, 1.51], 0.6, 0.4, 'ATOMIC PILE');
    intake(m, -0.8, 0.2, 3);
    m.lamp([0.9, 1.2, 1.2]);
    // MODELS v8: prestress bands and buttresses round the shield, the control-rod drive house on the head with its
    // drives, coolant loops with pumps and flanges, warning beacons, a ladder and a gallery rail
    for (const y of [1.0, 1.7, 2.4]) m.cyl([0, y, 0], 1.3 - (y - 0.1) * 0.118 + 0.03, 0.06, L.STEEL);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; m.bbox([Math.cos(a) * 1.25, 0.6, Math.sin(a) * 1.25], [0.2, 0.9, 0.2], L.CONCRETE, { ry: -a, b: 0.02 }); }
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; m.cyl([Math.cos(a) * 0.4, 3.85, Math.sin(a) * 0.4], 0.07, 0.3, L.STEEL); m.cyl([Math.cos(a) * 0.4, 4.02, Math.sin(a) * 0.4], 0.09, 0.04, L.RED); }
    for (const s of [-1, 1]) { m.pipe([[s * 1.0, 2.8, -0.4], [s * 1.45, 2.8, -0.4], [s * 1.45, 0.45, -0.4], [s * 1.2, 0.45, -0.9]], 0.08, L.STEEL, { collar: 0.03 }); m.cyl([s * 1.2, 0.45, -1.05], 0.16, 0.3, L.OLIVE, { axis: 'z' }); }
    m.ladder(0, -1.25, 0.3, 3.2, Math.PI);
    m.gauge([0.3, 0.75, 1.51], 0.06); m.led([-0.3, 0.85, 1.51], true, 0.04);
    return { base: m.geo(), parts: [], lamp: [0.9, 1.2, 1.2], smoke: [[0, 3.9, 0]] };
  },
  pole: () => {
    // MODELS v8: a creosoted timber pole in a concrete footing with a steel boot, the crossarm on braces, glass
    // insulators on pins, a pole-top transformer can with its bushings, a climbing-step row and a drop cable
    const m = new MG();
    m.bbox([0, 0.08, 0], [0.4, 0.16, 0.4], L.CONCRETE, { b: 0.02 });
    m.cyl([0, 0.3, 0], 0.11, 0.3, L.GUN, { n: 10 });
    m.cyl([0, 1.6, 0], 0.09, 2.8, L.WOOD, { r1: 0.07, n: 10 });
    m.bbox([0, 2.8, 0], [0.9, 0.08, 0.1], L.WOOD, { b: 0.012 });
    for (const s of [-1, 1]) m.rod([0, 2.45, 0.02], [s * 0.3, 2.77, 0.02], 0.012, L.STEEL, { n: 4 });
    for (const x of [-0.36, 0, 0.36]) { m.rod([x, 2.84, 0], [x, 2.9, 0], 0.01, L.STEEL, { n: 4 }); m.cyl([x, 2.94, 0], 0.045, 0.08, L.GLASS, { n: 8, facet: true }); m.cyl([x, 2.96, 0], 0.055, 0.015, L.GLASS, { n: 8, facet: true }); }
    m.cyl([0, 2.25, 0.16], 0.1, 0.3, L.OLIVE, { n: 12 });
    m.cyl([0, 2.41, 0.16], 0.11, 0.03, L.GUN, { n: 12 });
    for (const x of [-0.04, 0.04]) m.cyl([x, 2.46, 0.16], 0.015, 0.07, L.CREAM, { n: 6 });
    m.rod([0, 2.25, 0.08], [0, 2.25, 0.05], 0.03, L.GUN, { n: 6 });
    for (let y = 0.8; y < 2.2; y += 0.3) m.rod([0, y, 0], [((y * 10) % 2 < 1 ? 0.16 : -0.16), y, 0.02], 0.012, L.STEEL, { n: 4 });
    m.cable([0, 2.1, 0.17], [0.05, 0.4, 0.12], 0.0, 0.012, L.INK, 2);
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  lab: () => {
    // MODELS v8: a field laboratory cabin: enamel walls on a skid with steps, windows with frames and sills, a
    // fume extractor on the roof, a gas bottle rack, a sample hatch, the tracking survey dish on its pedestal
    const m = new MG(); pad(m, 2, 2);
    housing(m, [0, 0.78, 0], [1.7, 1.14, 1.6], L.CREAM, { cap: 0 });
    m.bbox([0, 1.4, 0], [1.82, 0.1, 1.72], L.STEEL, { b: 0.02 });
    for (const x of [-0.45, 0.45]) { m.bbox([x, 0.9, 0.81], [0.56, 0.42, 0.04], L.GUN, { b: 0.012 }); m.box([x, 0.9, 0.83], [0.48, 0.34, 0.02], L.PANE); m.box([x, 0.9, 0.845], [0.02, 0.34, 0.01], L.GUN, { sharp: true }); m.box([x, 0.67, 0.84], [0.56, 0.035, 0.07], L.STEEL, { sharp: true }); }
    m.band([0, 0.5, 0.815], [1.2, 0.08, 0.03]);
    m.label([0.0, 0.33, 0.84], 0.5, 0.24, 'RESEARCH');
    // steps up the side
    for (let k = 0; k < 3; k++) m.bbox([0.98, 0.28 + k * 0.12, 0.3], [0.2, 0.05, 0.5], L.TREAD, { b: 0.01 });
    m.hatch([0.86, 0.8, 0.3], 0.5, 0.8, Math.PI / 2, L.GUN);
    // gas bottles in a rack at the back
    for (const x of [-0.5, -0.3]) { m.cyl([x, 0.62, -0.92], 0.08, 0.76, x < -0.4 ? L.RED : L.CREAM); m.cyl([x, 1.03, -0.92], 0.03, 0.06, L.BRASS); }
    m.box([-0.4, 0.75, -0.86], [0.36, 0.03, 0.03], L.GUN, { sharp: true });
    // fume extractor
    m.cyl([-0.5, 1.6, -0.4], 0.14, 0.3, L.STEEL);
    m.cyl([-0.5, 1.78, -0.4], 0.22, 0.06, L.STEEL, { r1: 0.05 });
    m.vent([0.3, 1.0, -0.805], 0.4, 0.3, Math.PI);
    // dish pedestal
    m.cyl([0.5, 1.6, -0.4], 0.09, 0.3, L.GUN);
    m.cyl([0.5, 1.78, -0.4], 0.05, 0.12, L.STEEL);
    intake(m, 0, 0.3, 2);
    m.lamp([-0.62, 1.95, 0.55]);
    const dish = part((p) => {
      p.cyl([0.5, 2.15, -0.4], 0.45, 0.16, L.STEEL, { r1: 0.1, rot: 0 });
      p.cyl([0.5, 2.24, -0.4], 0.46, 0.03, L.GUN);
      for (let k = 0; k < 3; k++) { const a = k * 2.1; p.rod([0.5 + Math.cos(a) * 0.38, 2.24, -0.4 + Math.sin(a) * 0.38], [0.5, 2.55, -0.4], 0.008, L.STEEL, { n: 4 }); }
      p.cyl([0.5, 2.56, -0.4], 0.035, 0.06, L.BRASS);
    }, [0.5, 2.05, -0.4], 'yaw', 'y', 0.6, 3.14);
    return { base: m.geo(), parts: [dish], lamp: [-0.62, 1.95, 0.55] };
  },
  robotfab: () => {
    const m = new MG(); pad(m, 4, 4);
    m.box([0, 1.5, -0.2], [3.6, 2.7, 3.2], L.OLIVE);
    m.box([0, 2.95, -0.2], [3.7, 0.2, 3.3], L.STEEL);
    m.box([0, 1.25, 1.41], [2.2, 2.0, 0.04], L.HAZARD);
    m.box([0, 1.2, 1.43], [2.0, 1.8, 0.04], L.GUN);
    for (let y = 0.4; y < 2.1; y += 0.15) m.box([0, y, 1.46], [1.98, 0.03, 0.02], L.STEEL);
    m.label([-1.35, 2.3, 1.41], 0.7, 0.55, 'ROBOT WORKS');
    m.box([1.81, 1.6, -0.6], [0.02, 1.2, 1.6], L.GRILLE);
    m.cyl([-1.2, 3.4, -1.2], 0.18, 0.9, L.RUST, { n: 6 });
    m.ladder(-1.85, -0.2, 0.3, 2.9, -Math.PI / 2);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) intake(m, x, 0.4, 4);
    m.lamp([1.4, 2.6, 1.45]);
    const crane = part((p) => { p.bbox([0, 3.15, -0.2], [0.3, 0.2, 3.4], L.OLIVE, { b: 0.015 }); p.band([0, 3.15, -0.2], [0.304, 0.06, 3.2]); p.box([0, 2.95, 0.3], [0.2, 0.3, 0.3], L.GUN); p.box([0, 2.5, 0.3], [0.04, 0.8, 0.04], L.STEEL); }, [0, 3.15, -0.2], 'press', 'x', 0.4, 0.0);
    // MODELS v8: wall panels with pilasters, the dock door's rails and bump stops, roof extract fans, a gantry
    // runway on the roof, an air main, a personnel door, downpipes and cable trays
    for (let k = 0; k < 5; k++) { const x = -1.8 + k * 0.9; if (Math.abs(x) < 1.0) continue; m.box([x, 1.5, 1.41], [0.08, 2.7, 0.06], L.OLIVE, { sharp: true }); m.bolts([x, 0.3, 1.45], [x, 2.7, 1.45], 7, [0, 0, 1], 0.014); }
    for (const s of [-1, 1]) { m.box([s * 1.08, 1.25, 1.45], [0.06, 2.0, 0.06], L.STEEL, { sharp: true }); m.bbox([s * 1.1, 0.3, 1.52], [0.14, 0.14, 0.12], L.INK, { b: 0.02 }); }
    for (const [x, z] of [[1.0, -1.2], [0.2, -1.2]]) { m.cyl([x, 3.12, z], 0.2, 0.14, L.STEEL); m.cyl([x, 3.22, z], 0.24, 0.05, L.GRILLE); }
    m.hatch([1.82, 0.85, 0.7], 0.6, 1.1, Math.PI / 2, L.GUN);
    m.pipe([[1.85, 0.5, -1.6], [1.85, 2.6, -1.6], [1.85, 2.6, 0.2]], 0.06, L.COPPER, { collar: 0.02 });
    for (const x of [-1.85, 1.85]) m.rod([x, 2.85, 1.43], [x, 0.3, 1.43], 0.04, L.STEEL, { n: 8 });
    m.gauge([1.83, 1.6, -0.6], 0.06, Math.PI / 2);
    return { base: m.geo(), parts: [crane], lamp: [1.4, 2.6, 1.45], smoke: [[-1.2, 3.9, -1.2]] };
  },
  barracks: () => {
    // MODELS v8: the worker pen as a camp: a post-and-rail fence on footings (bolted, capped), a tin lean-to on
    // purlins over two cots with bedrolls, a water barrel, a stove with its flue, crates and the mess table
    const m = new MG(); pad(m, 3, 3, 0.1);
    const post = (x: number, z: number) => {
      m.cyl([x, 0.13, z], 0.09, 0.06, L.CONCRETE, { n: 7, facet: true });
      m.box([x, 0.54, z], [0.1, 0.8, 0.1], L.WOOD);
      m.cyl([x, 0.97, z], 0.072, 0.06, L.WOOD, { n: 4, r1: 0.01, rot: Math.PI / 4, facet: true });
    };
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { post(1.35 * s, 1.35 * k); if (k !== 0) post(1.35 * k, 1.35 * s); }
    post(0, -1.35);
    for (const s of [-1, 1]) for (const y of [0.55, 0.8]) { m.box([1.39 * s, y, 0], [0.05, 0.08, 2.76], L.WOOD); if (s < 0 || y < 0.6) m.box([0, y, 1.39 * s], [2.76, 0.08, 0.05], L.WOOD); }
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) for (const y of [0.55, 0.8]) m.bolt([1.42 * s, y, 1.35 * k], [s, 0, 0], 0.01);
    // the lean-to: posts, purlins, a corrugated sheet with ridges
    for (const x of [-1.2, 0.2]) m.box([x, 0.62, -0.35], [0.07, 1.05, 0.07], L.WOOD);
    for (const z of [-1.3, -0.82, -0.35]) m.box([-0.5, 1.13 - (z + 0.82) * 0.25, z], [1.56, 0.05, 0.06], L.WOOD);
    m.box([-0.5, 1.18, -0.82], [1.7, 0.02, 1.08], L.RUST, { rx: 0.25, sharp: true });
    for (let i = 0; i < 11; i++) m.box([-1.3 + i * 0.16, 1.2, -0.82], [0.03, 0.025, 1.08], L.RUST, { rx: 0.25, sharp: true });
    // two cots with bedrolls under it
    for (const x of [-0.95, -0.15]) {
      m.bbox([x, 0.38, -0.85], [0.5, 0.05, 0.9], L.OLIVE, { b: 0.01 });
      for (const dx of [-0.22, 0.22]) for (const dz of [-0.4, 0.4]) m.box([x + dx, 0.24, -0.85 + dz], [0.03, 0.24, 0.03], L.GUN);
      m.cyl([x, 0.47, -1.18], 0.09, 0.42, L.CREAM, { axis: 'x', n: 8 });
      m.box([x + 0.02, 0.425, -0.72], [0.44, 0.04, 0.5], L.TEAL);
    }
    // the mess table with its feed tray, the water barrel, the stove, a stack of crates
    m.bbox([0.6, 0.3, 0.5], [1.0, 0.06, 0.5], L.WOOD, { b: 0.01 });
    for (const dx of [-0.42, 0.42]) for (const dz of [-0.18, 0.18]) m.box([0.6 + dx, 0.18, 0.5 + dz], [0.05, 0.2, 0.05], L.WOOD);
    m.box([0.6, 0.35, 0.5], [0.6, 0.04, 0.3], L.MOSS);
    m.cyl([1.05, 0.42, -0.95], 0.2, 0.64, L.STEEL, { n: 12 }); for (const y of [0.2, 0.62]) m.cyl([1.05, y, -0.95], 0.205, 0.03, L.RED, { n: 12 });
    m.bbox([0.55, 0.3, -0.95], [0.34, 0.34, 0.3], L.GUN, { b: 0.012 }); m.box([0.55, 0.28, -0.795], [0.18, 0.12, 0.01], L.LAMP, { glow: 1 });
    m.rod([0.55, 0.47, -1.0], [0.55, 1.35, -1.05], 0.04, L.GUN, { flange: 0.06 }); m.cyl([0.55, 1.4, -1.05], 0.07, 0.04, L.GUN);
    m.bbox([-1.0, 0.32, 0.85], [0.42, 0.34, 0.36], L.WOOD, { b: 0.015 }); m.bbox([-0.95, 0.62, 0.85], [0.34, 0.26, 0.3], L.OLIVE, { b: 0.015, ry: 0.2 });
    m.label([0.6, 0.3, 0.76], 0.4, 0.22, 'BARRACKS');
    m.lamp([-1.3, 1.05, 1.3]);
    return { base: m.geo(), parts: [], lamp: [-1.3, 1.05, 1.3] };
  },
  turret: () => {
    // MODELS v8: a twin-gun emplacement: a sandbag-and-concrete ring, the slewing bearing with bolts, the armoured
    // head with a sloped mantlet, cooled barrels with muzzle brakes, ammo boxes and the feed chute, a periscope
    const m = new MG(); pad(m, 2, 2, 0.12);
    m.cyl([0, 0.45, 0], 0.9, 0.6, L.CONCRETE, { r1: 0.75 });
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; m.bbox([Math.cos(a) * 0.95, 0.22, Math.sin(a) * 0.95], [0.34, 0.16, 0.22], L.WOOD, { ry: -a + Math.PI / 2, b: 0.05 }); }
    m.cyl([0, 0.78, 0], 0.66, 0.08, L.HAZARD);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; m.bolt([Math.cos(a) * 0.6, 0.82, Math.sin(a) * 0.6], [0, 1, 0], 0.016); }
    m.bbox([0.65, 0.55, -0.55], [0.4, 0.3, 0.3], L.OLIVE, { b: 0.02 });
    m.bbox([0.6, 0.55, 0.62], [0.36, 0.26, 0.22], L.OLIVE, { b: 0.02 });
    m.label([0, 0.45, 0.82], 0.36, 0.24, 'TURRET', 0);
    m.lamp([-0.6, 1.0, -0.55]);
    const head = part((p) => {
      p.cyl([0, 1.05, 0], 0.5, 0.45, L.OLIVE, { r1: 0.4 });
      p.bbox([0, 1.1, 0.36], [0.72, 0.34, 0.24], L.OLIVE, { rx: -0.25, b: 0.03 });
      p.bbox([0, 1.12, 0.48], [0.5, 0.22, 0.08], L.GUN, { b: 0.015 });
      for (const x of [-0.16, 0.16]) {
        p.cyl([x, 1.12, 0.85], 0.045, 0.9, L.GUN, { axis: 'z' });
        p.cyl([x, 1.12, 0.62], 0.07, 0.36, L.STEEL, { axis: 'z' });
        for (let k = 0; k < 5; k++) p.cyl([x, 1.12, 0.48 + k * 0.06], 0.075, 0.015, L.GUN, { axis: 'z' });
        p.cyl([x, 1.12, 1.3], 0.065, 0.12, L.STEEL, { axis: 'z' });
        p.box([x, 1.12, 1.3], [0.14, 0.02, 0.06], L.INK, { sharp: true });
      }
      p.bbox([-0.42, 1.05, -0.05], [0.18, 0.2, 0.32], L.OLIVE, { b: 0.015 });
      p.pipe([[-0.36, 1.05, 0.1], [-0.25, 1.1, 0.3]], 0.03, L.INK);
      p.cyl([0.12, 1.38, -0.1], 0.05, 0.14, L.GUN);
      p.box([0.12, 1.45, -0.04], [0.08, 0.05, 0.03], L.PANE);
      p.bbox([0, 1.3, -0.25], [0.3, 0.08, 0.25], L.GUN, { b: 0.012 });
      for (const [x, z] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) p.bolt([x, 1.28, z], [0, 1, 0], 0.014);
    }, [0, 1.0, 0], 'yaw', 'y', 0, 0);
    return { base: m.geo(), parts: [head], lamp: [-0.6, 1.0, -0.55] };
  },
  wall: () => {
    // MODELS v8: a cast panel wall: a footing, the panel with form-tie holes and a chamfered coping, a steel cap with
    // a hazard band, drainage weep holes and a buttress on the inside
    const m = new MG();
    m.bbox([0, 0.08, 0], [1.0, 0.16, 1.0], L.CONCRETE, { b: 0.02 });
    m.bbox([0, 0.75, 0], [1.0, 1.3, 0.6], L.CONCRETE, { b: 0.025 });
    for (const [x, y] of [[-0.3, 0.55], [0.3, 0.55], [-0.3, 1.05], [0.3, 1.05]]) for (const s of [-1, 1]) m.cyl([x, y, s * 0.3], 0.018, 0.012, L.GUN, { axis: 'z', n: 6, facet: true });
    for (const x of [-0.25, 0.25]) m.box([x, 0.2, 0.3], [0.05, 0.04, 0.012], L.INK, { sharp: true });
    m.bbox([0, 1.43, 0], [1.02, 0.06, 0.66], L.GUN, { b: 0.015 });
    m.band([0, 1.465, 0.27], [1.02, 0.012, 0.06]);
    m.bbox([0, 0.45, -0.38], [0.2, 0.6, 0.18], L.CONCRETE, { b: 0.02 });
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  found: () => {
    const m = new MG();
    m.box([0, -0.2, 0], [2, 0.7, 2], L.CONCRETE);
    m.box([0, 0.152, 0], [1.96, 0.01, 1.96], L.TREAD);
    for (const [x, z] of [[-0.97, 0], [0.97, 0]]) m.box([x, 0.155, z], [0.04, 0.01, 1.96], L.HAZARD);
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  splitter: () => {
    // MODELS v8: a diverter box over the belt: a bolted gearbox housing with an inspection window, three rubber
    // curtains on the outlets, the flapper motor, a hazard top with lifting lugs
    const m = new MG();
    beltBody(m, 'straight');
    housing(m, [0, 0.5, 0], [0.8, 0.46, 0.7], L.OLIVE, { cap: 0 });
    roof(m, [0, 0.73, 0], 0.86, 0.76, { layer: L.OLIVE, mush: [[-0.25, -0.2]] });
    for (const [x, z, r] of [[0, 0.36, 0], [0.4, 0, Math.PI / 2], [-0.4, 0, -Math.PI / 2]] as const) { const s = Math.sin(r), c = Math.cos(r); m.box([x, 0.42, z], [0.42, 0.26, 0.04], L.INK, { ry: r }); for (let k = 0; k < 4; k++) m.box([x + c * (-0.15 + k * 0.1) + s * 0.025, 0.42, z - s * (-0.15 + k * 0.1) + c * 0.025], [0.09, 0.24, 0.01], L.BELT, { ry: r }); }
    m.cyl([0.22, 0.88, -0.15], 0.08, 0.16, L.STEEL);
    for (const x of [-0.3, 0.3]) m.cyl([x, 0.82, 0.25], 0.03, 0.06, L.STEEL, { axis: 'z' });
    m.box([-0.1, 0.55, -0.356], [0.2, 0.14, 0.012], L.PANE);
    m.label([0.18, 0.55, -0.36], 0.3, 0.2, 'SPLITTER', Math.PI);
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  merger: () => {
    const m = new MG();
    beltBody(m, 'straight');
    housing(m, [0, 0.5, 0], [0.8, 0.46, 0.7], L.GUN, { cap: 0 });
    roof(m, [0, 0.73, 0], 0.86, 0.76, { mush: [[0.25, -0.2]] });
    for (const [x, z, r] of [[0, -0.36, 0], [0.4, 0, Math.PI / 2], [-0.4, 0, -Math.PI / 2], [0, 0.36, 0]] as const) { const s = Math.sin(r), c = Math.cos(r); m.box([x, 0.42, z], [0.42, 0.26, 0.04], L.INK, { ry: r }); for (let k = 0; k < 4; k++) m.box([x + c * (-0.15 + k * 0.1) + s * 0.025, 0.42, z - s * (-0.15 + k * 0.1) + c * 0.025], [0.09, 0.24, 0.01], L.BELT, { ry: r }); }
    m.cyl([-0.22, 0.88, 0.15], 0.08, 0.16, L.STEEL);
    m.label([0, 0.6, 0.36], 0.4, 0.2, 'MERGER');
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  dam: () => {
    const m = new MG();
    m.box([0, 0.1, 0], [1.0, 0.2, 1.1], L.CONCRETE);
    m.box([0, 0.95, 0], [1.0, 1.7, 0.7], L.CONCRETE);
    m.box([0, 0.55, -0.42], [1.0, 0.9, 0.2], L.CONCRETE, { rx: 0.35 });
    m.box([0, 1.82, 0], [1.02, 0.08, 0.76], L.STEEL);
    m.box([0, 1.4, 0.36], [1.0, 0.06, 0.02], L.HAZARD);
    // MODELS v8: expansion joints, a spillway lip, form-tie holes, a walkway rail on top
    for (const x of [-0.49, 0.49]) for (const z of [-0.355, 0.355]) m.box([x, 0.95, z], [0.025, 1.7, 0.012], L.INK, { sharp: true });
    for (const [x, y] of [[-0.25, 0.6], [0.25, 0.6], [-0.25, 1.3], [0.25, 1.3]]) m.cyl([x, y, 0.35], 0.018, 0.012, L.GUN, { axis: 'z', n: 6, facet: true });
    for (const x of [-0.4, 0.4]) m.rod([x, 1.86, -0.3], [x, 2.2, -0.3], 0.012, L.HAZARD, { n: 4 });
    m.rod([-0.5, 2.2, -0.3], [0.5, 2.2, -0.3], 0.012, L.HAZARD, { n: 4 });
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  sluice: () => {
    const m = new MG();
    m.box([0, 0.1, 0], [1.0, 0.2, 1.1], L.CONCRETE);
    for (const x of [-0.42, 0.42]) m.box([x, 1.0, 0], [0.16, 1.9, 0.7], L.CONCRETE);
    m.box([0, 2.0, 0], [1.02, 0.14, 0.5], L.OLIVE);
    m.cyl([0, 2.2, 0.1], 0.18, 0.06, L.RED, { n: 8, axis: 'z' });
    m.label([0, 2.0, 0.26], 0.4, 0.12, 'SLUICE');
    m.cyl([0, 2.2, 0.1], 0.05, 0.3, L.STEEL, { n: 6, axis: 'z' });
    m.lamp([0.4, 2.25, -0.2]);
    // MODELS v8: gate guides with bolts, the rack and its handwheel (spokes), a walkway grating and a rail
    for (const x of [-0.33, 0.33]) { m.box([x, 1.0, 0.0], [0.04, 1.9, 0.18], L.STEEL, { sharp: true }); m.bolts([x, 0.3, 0.1], [x, 1.8, 0.1], 5, [0, 0, 1], 0.014); }
    for (let k = 0; k < 4; k++) m.box([0, 2.2, 0.13], [0.34, 0.025, 0.025], L.RED, { rz: k * Math.PI / 4, sharp: true });
    m.box([0, 2.0, -0.35], [1.0, 0.03, 0.3], L.TREAD, { sharp: true });
    for (const x of [-0.45, 0.45]) m.rod([x, 2.0, -0.48], [x, 2.4, -0.48], 0.012, L.HAZARD, { n: 4 });
    m.rod([-0.45, 2.4, -0.48], [0.45, 2.4, -0.48], 0.012, L.HAZARD, { n: 4 });
    const gate = part((p) => { p.box([0, 0.9, 0], [0.7, 1.4, 0.12], L.RUST); for (let y = 0.4; y < 1.6; y += 0.3) p.box([0, y, 0.07], [0.7, 0.05, 0.03], L.STEEL); }, [0, 0.9, 0], 'press', 'y', 0, 0);
    return { base: m.geo(), parts: [gate], lamp: [0.4, 2.25, -0.2] };
  },
  sprinkler: () => {
    const m = new MG();
    m.box([0, 0.06, 0], [0.5, 0.12, 0.5], L.CONCRETE);
    m.cyl([0, 0.6, 0], 0.06, 1.0, L.COPPER, { n: 6 });
    m.cyl([0, 0.15, 0], 0.16, 0.18, L.OLIVE, { n: 6 });
    m.lamp([0.18, 0.4, 0.0]);
    // MODELS v8: a valve body with its handwheel, a pipe stub to the next run, a pressure gauge, braces to the base
    m.cyl([0, 0.42, 0], 0.08, 0.14, L.BRASS);
    m.cyl([0.1, 0.42, 0], 0.07, 0.015, L.RED, { axis: 'x' });
    m.pipe([[0, 0.25, 0], [0, 0.25, -0.25]], 0.04, L.COPPER, { collar: 0.015 });
    m.gauge([0, 0.6, 0.07], 0.035);
    for (const a of [0.4, 2.5, 4.6]) m.rod([Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2], [0, 0.45, 0], 0.012, L.GUN, { n: 4 });
    const head = part((p) => { p.cyl([0, 1.15, 0], 0.08, 0.12, L.BRASS, { n: 6 }); for (const sgn of [-1, 1]) { p.box([sgn * 0.25, 1.18, 0], [0.5, 0.04, 0.04], L.COPPER); p.box([sgn * 0.5, 1.2, 0], [0.06, 0.08, 0.06], L.BRASS); } }, [0, 1.15, 0], 'spin', 'y', 4);
    return { base: m.geo(), parts: [head], lamp: [0.18, 0.4, 0.0] };
  },
  spreader: () => {
    const m = new MG(); pad(m, 2, 2, 0.12);
    m.hopper([0, 1.1, -0.2], 0.4, 1.3, 0.8, L.OLIVE);
    for (const sg of [-1, 1]) { m.band([0, 1.52, -0.2 + sg * 0.63], [1.3, 0.05, 0.06]); m.band([sg * 0.63, 1.52, -0.2], [0.06, 0.05, 1.2]); }
    for (const [x, z] of [[-0.5, -0.7], [0.5, -0.7], [-0.5, 0.3], [0.5, 0.3]]) m.box([x, 0.45, z], [0.08, 0.7, 0.08], L.GUN);
    m.box([0, 0.35, 0.65], [0.5, 0.4, 0.4], L.CREAM);
    m.lamp([0.6, 0.7, 0.65]);
    // MODELS v8: hopper bands with bolts, a sight window, the gearbox and motor, leg braces
    for (const y of [0.95, 1.3]) m.box([0, y, -0.2], [0.4 + (y - 0.7) * 1.1, 0.03, 0.4 + (y - 0.7) * 1.1], L.RUST, { sharp: true });
    m.box([0, 1.12, 0.22], [0.3, 0.2, 0.02], L.GLASS, { rx: -0.6 });
    m.bbox([0, 0.78, -0.2], [0.26, 0.18, 0.26], L.GUN, { b: 0.015 });
    m.cyl([0.24, 0.78, -0.2], 0.08, 0.2, L.STEEL, { axis: 'x' });
    for (const s2 of [-1, 1]) m.rod([s2 * 0.5, 0.15, -0.7], [s2 * 0.5, 0.75, 0.3], 0.018, L.GUN, { n: 4 });
    m.vent([0, 0.35, 0.851], 0.3, 0.2);
    const disc = part((p) => { p.cyl([0, 0.55, -0.2], 0.4, 0.05, L.STEEL, { n: 8 }); for (let k = 0; k < 4; k++) p.box([0, 0.6, -0.2], [0.7, 0.05, 0.04], L.RUST, { ry: k * 0.785 }); }, [0, 0.55, -0.2], 'spin', 'y', 6);
    return { base: m.geo(), parts: [disc], lamp: [0.6, 0.7, 0.65] };
  },
  sprayer: () => {
    // MODELS v8: a chemical tank on saddles with bands, filler and level sight, the pump and hose up a gusseted mast,
    // a braced spray boom with nozzle drops that turns
    const m = new MG();
    m.bbox([0, 0.06, 0], [0.8, 0.12, 0.8], L.CONCRETE, { b: 0.02 });
    for (const z of [0.0, 0.3]) m.bbox([0.15, 0.17, z], [0.5, 0.1, 0.06], L.GUN, { b: 0.01 });
    m.cyl([0.15, 0.42, 0.15], 0.25, 0.56, L.OLIVE, { n: 12 }); m.cyl([0.15, 0.72, 0.15], 0.25, 0.06, L.OLIVE, { n: 12, r1: 0.18 });
    for (const y of [0.25, 0.55]) m.cyl([0.15, y, 0.15], 0.258, 0.03, L.RUST, { n: 12 });
    m.box([0.15, 0.42, 0.4], [0.03, 0.26, 0.012], L.PANE); m.box([0.15, 0.42, 0.395], [0.06, 0.3, 0.008], L.GUN);
    m.box([0.36, 0.42, 0.12], [0.012, 0.1, 0.16], L.HAZARD, { ry: 0.3 });
    m.cyl([0.15, 0.77, 0.15], 0.06, 0.06, L.BRASS); m.cyl([0.15, 0.81, 0.15], 0.07, 0.02, L.BRASS);
    m.bbox([-0.25, 0.13, -0.25], [0.22, 0.02, 0.22], L.STEEL, { b: 0.004 });
    for (const [dx, dz] of [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]] as const) m.box([-0.25 + dx, 0.22, -0.25 + dz], [dx ? 0.1 : 0.01, 0.16, dz ? 0.1 : 0.01], L.GUN, { sharp: true });
    m.cyl([-0.25, 0.9, -0.25], 0.045, 1.6, L.GUN, { n: 8 });
    m.lamp([0.4, 0.85, 0.15]);
    m.bbox([-0.12, 0.25, 0.3], [0.2, 0.2, 0.16], L.GUN, { b: 0.015 });
    m.cyl([-0.12, 0.25, 0.4], 0.06, 0.05, L.STEEL, { axis: 'z' });
    m.pipe([[-0.12, 0.36, 0.3], [-0.2, 0.6, -0.2], [-0.2, 1.6, -0.2]], 0.018, L.INK);
    m.gauge([-0.12, 0.28, 0.385], 0.035);
    const boom = part((p) => {
      p.cyl([-0.25, 1.72, -0.25], 0.07, 0.1, L.STEEL, { n: 10 });
      p.bbox([-0.25, 1.74, -0.25], [1.4, 0.05, 0.05], L.GUN, { b: 0.008 });
      p.box([-0.25, 1.62, -0.25], [1.3, 0.02, 0.02], L.STEEL);
      for (const s2 of [-1, 1]) { p.rod([-0.25, 1.95, -0.25], [-0.25 + s2 * 0.65, 1.75, -0.25], 0.008, L.STEEL); p.rod([-0.25 + s2 * 0.3, 1.73, -0.25], [-0.25 + s2 * 0.45, 1.63, -0.25], 0.01, L.GUN); }
      p.cyl([-0.25, 1.86, -0.25], 0.02, 0.2, L.GUN, { n: 6 });
      for (let k = -2; k <= 2; k++) { p.box([-0.25 + k * 0.3, 1.66, -0.25], [0.03, 0.1, 0.03], L.BRASS); p.cyl([-0.25 + k * 0.3, 1.6, -0.25], 0.022, 0.03, L.BRASS, { r1: 0.01, n: 6 }); }
      p.box([-0.25, 1.7, -0.22], [1.3, 0.012, 0.012], L.INK);
    }, [-0.25, 1.72, -0.25], 'spin', 'y', 0.8);
    return { base: m.geo(), parts: [boom], lamp: [0.4, 0.85, 0.15] };
  },
  planter: () => {
    const m = new MG(); pad(m, 2, 2, 0.1);
    m.box([0, 0.55, -0.3], [1.5, 0.7, 0.9], L.RED);
    m.box([0, 0.93, -0.3], [1.56, 0.06, 0.96], L.STEEL);
    for (const x of [-0.45, 0, 0.45]) m.hopper([x, 1.15, -0.3], 0.2, 0.42, 0.36, L.CREAM);
    m.box([0, 0.3, 0.55], [1.6, 0.12, 0.14], L.GUN);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) m.box([x, 0.2, 0.62], [0.05, 0.25, 0.08], L.STEEL, { rx: 0.4 });
    // MODELS v8: hopper lids, a seed metering drive with chain guard, coulter discs on springs, a hitch frame
    for (const x of [-0.45, 0, 0.45]) { m.box([x, 1.34, -0.3], [0.44, 0.025, 0.44], L.GUN, { sharp: true }); m.cyl([x, 0.98, -0.3], 0.06, 0.08, L.STEEL); }
    m.bbox([0.8, 0.55, -0.3], [0.08, 0.5, 0.6], L.HAZARD, { b: 0.012 });
    for (const x of [-0.6, -0.2, 0.2, 0.6]) { m.cyl([x, 0.18, 0.66], 0.1, 0.02, L.STEEL, { axis: 'x' }); m.rod([x, 0.32, 0.55], [x, 0.24, 0.62], 0.015, L.RUST, { n: 4 }); }
    m.bolts([-0.7, 0.75, 0.155], [0.7, 0.75, 0.155], 6, [0, 0, 1], 0.014);
    m.label([0, 0.55, 0.16], 0.5, 0.3, 'SEED DRILL');
    m.lamp([0.65, 1.0, -0.65]);
    return { base: m.geo(), parts: [], lamp: [0.65, 1.0, -0.65] };
  },
  // MODELS v8: the animal kit rebuilt from plain boxes: posts on footings with weathered tops, rails let in and nailed,
  // strapped plank troughs with heaped feed, a water tank, a hinged gate with its latch, a nesting hut under a tin roof
  trough: () => {
    const m = new MG();
    m.bbox([0, 0.06, 0], [1.9, 0.12, 0.9], L.CONCRETE, { b: 0.03 });
    for (const x of [-0.72, 0.72]) for (const z of [-0.24, 0.24]) m.bbox([x, 0.2, z], [0.08, 0.2, 0.08], L.WOOD, { b: 0.01 });
    // the plank trough: sides, ends, iron straps and corner plates
    for (const z of [-0.29, 0.29]) for (let k = 0; k < 3; k++) m.bbox([0, 0.33 + k * 0.1, z], [1.62, 0.095, 0.04], L.WOOD, { b: 0.008 });
    for (const x of [-0.79, 0.79]) m.bbox([x, 0.43, 0], [0.04, 0.3, 0.62], L.WOOD, { b: 0.008 });
    m.bbox([0, 0.3, 0], [1.6, 0.04, 0.56], L.WOOD, { b: 0.006 });
    for (const x of [-0.5, 0, 0.5]) for (const z of [-0.315, 0.315]) { m.box([x, 0.43, z], [0.06, 0.32, 0.012], L.RUST); m.bolt([x, 0.5, z + Math.sign(z) * 0.008], [0, 0, Math.sign(z)], 0.01); }
    for (const x of [-0.8, 0.8]) for (const z of [-0.3, 0.3]) m.box([x, 0.43, z], [0.06, 0.32, 0.06], L.RUST, { sharp: true });
    // the feed, heaped
    m.box([0, 0.48, 0], [1.54, 0.08, 0.52], L.MOSS);
    for (const [x, z, r] of [[-0.45, 0.05, 0.22], [0.1, -0.08, 0.26], [0.55, 0.06, 0.2]] as const) m.cyl([x, 0.56, z], r, 0.1, L.MOSS, { r1: r * 0.3, n: 7, facet: true });
    // a water tank on the end with its float box and tap
    m.cyl([0.62, 0.69, 0.33], 0.15, 0.36, L.STEEL, { n: 10 }); m.cyl([0.62, 0.88, 0.33], 0.155, 0.03, L.RED, { n: 10 });
    m.rod([0.62, 0.6, 0.18], [0.62, 0.52, 0.12], 0.015, L.BRASS);
    m.box([-0.6, 0.62, -0.18], [0.24, 0.2, 0.18], L.CREAM, { ry: 0.3 }); m.box([-0.6, 0.73, -0.18], [0.1, 0.03, 0.12], L.INK, { ry: 0.3 });
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
  pen: () => {
    const m = new MG();
    const post = (x: number, z: number, h: number) => {
      m.cyl([x, 0.04, z], 0.1, 0.08, L.CONCRETE, { n: 7, facet: true });
      m.box([x, h / 2 + 0.02, z], [0.1, h, 0.1], L.WOOD);
      m.cyl([x, h + 0.04, z], 0.072, 0.06, L.WOOD, { n: 4, r1: 0.01, rot: Math.PI / 4, facet: true });
    };
    for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { post(s * 1.4, k * 0.95, 1.36); if (k !== 0 || s < 0) post(k * 0.95, s * 1.4, 1.36); }
    for (const [y, t] of [[0.45, 0.01], [0.95, -0.008]] as const) {
      for (const s of [-1, 1]) m.box([s * 1.44, y, 0], [0.05, 0.08, 2.86], L.WOOD, { rx: t });
      m.box([0, y, -1.44], [2.86, 0.08, 0.05], L.WOOD, { rz: t });
      m.box([-0.97, y, 1.44], [0.92, 0.08, 0.05], L.WOOD, { rz: -t }); m.box([0.97, y, 1.44], [0.92, 0.08, 0.05], L.WOOD, { rz: t });
      for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { m.bolt([s * 1.47, y, k * 0.95], [s, 0, 0], 0.01); m.bolt([k * 0.95, y, -1.47], [0, 0, -1], 0.01); }
    }
    // the gate frame: steel posts with a header, hinge pins and a latch
    for (const x of [-0.55, 0.55]) { m.cyl([x, 0.05, 1.4], 0.12, 0.1, L.CONCRETE, { n: 8 }); m.bbox([x, 0.8, 1.4], [0.1, 1.6, 0.12], L.GUN, { b: 0.012 }); }
    m.bbox([0, 1.55, 1.4], [1.22, 0.1, 0.12], L.GUN, { b: 0.012 });
    for (const y of [0.55, 1.2]) m.cyl([-0.49, y, 1.4], 0.025, 0.1, L.STEEL, { n: 6 });
    m.box([0.5, 0.95, 1.46], [0.06, 0.05, 0.04], L.STEEL);
    // a feeder box with its feed, a water barrel, a scatter of straw
    m.bbox([0, 0.15, -0.3], [1.0, 0.2, 0.5], L.WOOD, { b: 0.01 }); m.box([0, 0.26, -0.3], [0.9, 0.04, 0.4], L.MOSS);
    for (const x of [-0.45, 0.45]) m.box([x, 0.15, -0.3], [0.04, 0.22, 0.52], L.RUST, { sharp: true });
    m.cyl([1.05, 0.33, -1.05], 0.2, 0.6, L.WOOD, { n: 12 });
    for (const y of [0.12, 0.54]) m.cyl([1.05, y, -1.05], 0.205, 0.04, L.RUST, { n: 12 });
    m.cyl([1.05, 0.64, -1.05], 0.17, 0.02, L.PANE, { n: 12 });
    for (const [x, z, r] of [[-0.8, 0.6, 0.3], [-0.3, 0.9, 0.22], [0.6, 0.3, 0.26]] as const) m.cyl([x, 0.02, z], r, 0.04, L.CREAM, { r1: r * 0.7, n: 7, facet: true });
    m.lamp([0.55, 1.65, 1.4]);
    const gate = part((p) => {
      p.bbox([0, 0.9, 1.4], [1.0, 0.06, 0.06], L.WOOD, { b: 0.008 }); p.bbox([0, 0.45, 1.4], [1.0, 0.06, 0.06], L.WOOD, { b: 0.008 });
      for (const x of [-0.46, 0, 0.46]) p.box([x, 0.88, 1.4], [0.06, 1.0, 0.05], L.WOOD);
      p.rod([-0.44, 0.45, 1.42], [0.44, 1.32, 1.42], 0.025, L.WOOD, { n: 4 });
      p.bbox([0, 1.36, 1.4], [1.0, 0.06, 0.06], L.WOOD, { b: 0.008 });
      p.box([0, 1.2, 1.435], [0.5, 0.06, 0.012], L.HAZARD);
    }, [0, 1.45, 1.4], 'press', 'y', 0, 0);
    return { base: m.geo(), parts: [gate], lamp: [0.55, 1.65, 1.4] };
  },
  breeder: () => {
    const m = new MG();
    const post = (x: number, z: number) => {
      m.cyl([x, 0.04, z], 0.1, 0.08, L.CONCRETE, { n: 7, facet: true });
      m.box([x, 0.6, z], [0.1, 1.16, 0.1], L.WOOD);
      m.cyl([x, 1.21, z], 0.072, 0.06, L.WOOD, { n: 4, r1: 0.01, rot: Math.PI / 4, facet: true });
    };
    for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { post(s * 1.4, k * 1.35); if (k !== 0) post(k * 1.35, s * 1.4); }
    for (const y of [0.4, 0.85]) for (const s of [-1, 1]) {
      m.box([s * 1.44, y, 0], [0.05, 0.08, 2.86], L.WOOD); m.box([0, y, s * 1.44], [2.86, 0.08, 0.05], L.WOOD);
      for (let k = -1; k <= 1; k++) { m.bolt([s * 1.47, y, k * 1.35], [s, 0, 0], 0.01); m.bolt([k * 1.35, y, s * 1.47], [0, 0, s], 0.01); }
    }
    // wire mesh along the low rail
    for (const s of [-1, 1]) for (let i = -6; i <= 6; i++) { m.box([s * 1.45, 0.4, i * 0.2], [0.006, 0.72, 0.006], L.STEEL, { sharp: true }); m.box([i * 0.2, 0.4, s * 1.45], [0.006, 0.72, 0.006], L.STEEL, { sharp: true }); }
    // the nesting hut: plank walls, a corrugated tin lean-to roof on purlins, a pop hole with a ramp
    m.bbox([-0.7, 0.42, -0.8], [1.3, 0.74, 1.0], L.WOOD, { b: 0.012 });
    for (let k = 0; k < 6; k++) m.box([-0.7, 0.1 + k * 0.13, -0.29], [1.3, 0.01, 0.012], L.INK, { sharp: true });
    for (const x of [-1.33, -0.07]) m.box([x, 0.64, -0.3], [0.08, 1.2, 0.08], L.WOOD);
    for (const z of [-1.3, -0.8, -0.3]) m.box([-0.7, 1.09 - (z + 0.8) * 0.08, z], [1.46, 0.05, 0.06], L.WOOD);
    m.box([-0.7, 1.13, -0.8], [1.56, 0.02, 1.24], L.RUST, { rx: 0.08, sharp: true });
    for (let i = 0; i < 10; i++) m.box([-1.44 + i * 0.165, 1.15, -0.8], [0.03, 0.025, 1.24], L.RUST, { rx: 0.08, sharp: true });
    m.bbox([-0.7, 0.2, -0.3], [0.26, 0.24, 0.03], L.INK, { b: 0.006 });
    m.box([-0.7, 0.07, -0.12], [0.24, 0.025, 0.4], L.WOOD, { rx: 0.35 });
    // a bedding of straw inside, a feed bin, a water barrel
    m.box([0, 0.03, 0.2], [2.6, 0.04, 2.2], L.CREAM);
    m.bbox([0.8, 0.3, 0.8], [0.8, 0.3, 0.4], L.WOOD, { b: 0.01 }); m.box([0.8, 0.43, 0.8], [0.7, 0.04, 0.3], L.MOSS);
    for (const x of [0.42, 1.18]) m.box([x, 0.3, 0.8], [0.04, 0.32, 0.42], L.RUST, { sharp: true });
    m.cyl([0.9, 0.31, -0.9], 0.2, 0.56, L.CREAM, { n: 12 }); m.cyl([0.9, 0.6, -0.9], 0.21, 0.04, L.RED, { n: 12 });
    for (const y of [0.12, 0.48]) m.cyl([0.9, y, -0.9], 0.205, 0.03, L.GUN, { n: 12 });
    m.label([0.8, 0.3, 1.01], 0.36, 0.2, 'BREEDING PEN');
    m.lamp([1.35, 1.25, 1.35]);
    return { base: m.geo(), parts: [], lamp: [1.35, 1.25, 1.35] };
  },
  lift: () => {
    const m = new MG();
    m.box([0, 0.08, 0], [0.9, 0.16, 0.9], L.CONCRETE);
    for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) m.box([x, 0.95, z], [0.08, 1.7, 0.08], L.GUN);
    for (const y of [0.6, 1.2]) m.box([0, y, 0], [0.8, 0.06, 0.8], L.GUN);
    roof(m, [0, 1.76, 0], 0.86, 0.86, { vents: [[0, -0.15]] });
    m.box([0, 0.95, 0], [0.5, 1.6, 0.5], L.BELT, { uv: 1 });
    m.box([0, 0.35, 0], [0.6, 0.5, 0.6], L.OLIVE);
    // MODELS v8: X bracing on the tower faces, head and tail drums, a motor on the head, a ladder up the back
    for (const z of [-0.36, 0.36]) { m.rod([-0.36, 0.2, z], [0.36, 0.6, z], 0.012, L.GUN, { n: 4 }); m.rod([0.36, 0.2, z], [-0.36, 0.6, z], 0.012, L.GUN, { n: 4 }); m.rod([-0.36, 0.6, z], [0.36, 1.2, z], 0.012, L.GUN, { n: 4 }); m.rod([0.36, 0.6, z], [-0.36, 1.2, z], 0.012, L.GUN, { n: 4 }); }
    m.cyl([0, 1.68, 0], 0.12, 0.52, L.STEEL, { axis: 'x' });
    m.cyl([0.38, 1.68, 0], 0.1, 0.18, L.OLIVE, { axis: 'x' });
    m.ladder(0, -0.42, 0.2, 1.7, Math.PI);
    m.label([0, 0.35, 0.31], 0.36, 0.22, 'LIFT');
    return { base: m.geo(), parts: [], lamp: [0, -9, 0] };
  },
};
/** a belt cell: rails, legs and the running belt; 'left' / 'right' curve in from that side */
export function beltBody(m: MG, shape: 'straight' | 'left' | 'right') {
  const W = 0.62, y = 0.3;
  if (shape === 'straight') {
    // MODELS v8: the belt over its rollers between two channel stringers (lipped, bolted), a leg pair with a cross
    // brace and feet, the return run underneath
    m.box([0, y, 0], [W, 0.04, 1.0], L.BELT);
    for (const s of [-1, 1]) {
      m.box([s * (W / 2 + 0.04), y + 0.02, 0], [0.07, 0.12, 1.0], L.GUN);
      m.box([s * (W / 2 + 0.07), y + 0.085, 0], [0.025, 0.012, 1.0], L.STEEL, { sharp: true });
      m.bolts([s * (W / 2 + 0.077), y + 0.02, -0.38], [s * (W / 2 + 0.077), y + 0.02, 0.38], 3, [s, 0, 0], 0.013);
      m.box([s * (W / 2 + 0.04), y / 2 - 0.02, 0.3], [0.05, y, 0.05], L.STEEL);
      m.box([s * (W / 2 + 0.04), 0.012, 0.3], [0.1, 0.024, 0.1], L.GUN, { sharp: true });
    }
    m.rod([-(W / 2 + 0.04), 0.06, 0.3], [W / 2 + 0.04, y - 0.06, 0.3], 0.012, L.STEEL, { n: 4 });
    for (const z of [-0.25, 0.25]) m.cyl([0, y - 0.035, z], 0.03, W - 0.02, L.STEEL, { axis: 'x', n: 8 });
    m.box([0, y - 0.09, 0], [W - 0.04, 0.02, 0.94], L.BELT, { sharp: true });
    return;
  }
  // a quarter turn: from the side (local x = -/+0.5) to the front (z = +0.5), in 6 straight pieces along the arc
  const sx = shape === 'left' ? -1 : 1, cx = sx * 0.5, cz = 0.5, n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI / 2, a1 = ((i + 1) / n) * Math.PI / 2, am = (a0 + a1) / 2;
    const ry = Math.atan2(-sx * Math.cos(am), Math.sin(am));
    for (const [r, w, layer, yy, hh] of [[0.5, W, L.BELT, y, 0.04], [0.5 - W / 2 - 0.04, 0.07, L.GUN, y + 0.02, 0.12], [0.5 + W / 2 + 0.04, 0.07, L.GUN, y + 0.02, 0.12]] as const) {
      const px = cx - sx * Math.sin(am) * r, pz = cz - Math.cos(am) * r;
      m.box([px, yy, pz], [w, hh, r * (a1 - a0) + 0.03], layer, { ry });
    }
  }
  m.box([cx - sx * 0.35, y / 2 - 0.02, 0.15], [0.05, y, 0.05], L.STEEL);
  m.box([cx - sx * 0.5 * 0.7, y - 0.06, cz - 0.5 * 0.7], [0.5, 0.06, 0.5], L.INK, { ry: Math.PI / 4 });
}
/** a point and heading along a belt cell's centre line, t 0..1, in local coordinates */
export function beltPath(shape: 'straight' | 'left' | 'right', t: number): [number, number, number, number] {
  if (shape === 'straight') return [0, t - 0.5, 0, 1];
  const sx = shape === 'left' ? -1 : 1, a = t * Math.PI / 2;
  return [sx * 0.5 - sx * Math.sin(a) * 0.5, 0.5 - Math.cos(a) * 0.5, -sx * Math.cos(a), Math.sin(a)];
}
/** a pipe cell: copper run on a trestle; curves turn in from the side through an elbow */
export function pipeBody(m: MG, shape: 'straight' | 'left' | 'right') {
  const y = 0.42;
  m.box([0, y / 2 - 0.05, 0], [0.5, 0.06, 0.1], L.GUN); m.box([0, y / 2 - 0.1, 0], [0.06, y - 0.1, 0.06], L.GUN);
  if (shape === 'straight') {
    // MODELS v8: a round copper run with a bolted flange joint, a U-bolt clamp on the trestle saddle, a foot plate
    m.cyl([0, y, 0], 0.13, 1.0, L.COPPER, { n: 6, axis: 'z', open: true });
    m.cyl([0, y, 0.45], 0.17, 0.08, L.BRASS, { n: 6, axis: 'z' });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5; m.bolt([Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, 0.49], [0, 0, 1], 0.012); }
    m.box([0, y - 0.15, 0], [0.32, 0.03, 0.1], L.GUN, { sharp: true });
    m.cyl([0, y, 0], 0.145, 0.05, L.STEEL, { n: 10, axis: 'z' });
    m.box([0, 0.012, 0], [0.24, 0.024, 0.16], L.GUN, { sharp: true });
    return;
  }
  const sx = shape === 'left' ? -1 : 1;
  m.cyl([sx * 0.25, y, 0], 0.13, 0.5, L.COPPER, { n: 6, axis: 'x', open: true });
  m.cyl([0, y, 0.25], 0.13, 0.5, L.COPPER, { n: 6, axis: 'z', open: true });
  m.box([0, y, 0], [0.3, 0.3, 0.3], L.BRASS);
}
const CACHE = new Map<string, Model>();
/** MODELS v8: lod 'lo' = the far version (the renderer swaps to it when the camera is pulled back) */
export function modelFor(kind: FKind | string, model: string, hook?: (m: MG) => void, lod: 'hi' | 'lo' = 'hi'): Model {
  const tier = kind === 'miner2' ? 2 : kind === 'miner3' ? 3 : 1;
  const key = (hook ? 'hook:' + kind : model) + tier + (lod === 'lo' ? ':lo' : '');
  let m = CACHE.get(key);
  if (!m) {
    LOW = lod === 'lo';
    try {
      if (hook) { const g = new MG(); hook(g); m = { base: g.geo(), parts: [], lamp: [0, -9, 0] }; }
      else m = (Object.prototype.hasOwnProperty.call(MODELS, model) ? MODELS[model]! : MODELS.crate!)(tier);
    } finally { LOW = false; }
    CACHE.set(key, m);
  }
  return m;
}
export function beltGeo(shape: 'straight' | 'left' | 'right', pipe = false, lod: 'hi' | 'lo' = 'hi'): THREE.BufferGeometry {
  const key = (pipe ? 'pipe-' : 'belt-') + shape + (lod === 'lo' ? ':lo' : '');
  let m = CACHE.get(key);
  if (!m) { LOW = lod === 'lo'; try { const g = new MG(); if (pipe) pipeBody(g, shape); else beltBody(g, shape); m = { base: g.geo(), parts: [], lamp: [0, -9, 0] }; } finally { LOW = false; } CACHE.set(key, m); }
  return m.base;
}
/** an outcrop over a coal or copper seam */
export function seamGeo(kind: 'coal' | 'copper', seed: number): THREE.BufferGeometry {
  const m = new MG(), layer = kind === 'coal' ? L.COAL : L.CUORE;
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return (s % 1000) / 1000; };
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = 0.3 + r() * 1.4, h = 0.25 + r() * 0.6;
    m.cyl([Math.cos(a) * d, h / 2 - 0.1, Math.sin(a) * d], 0.25 + r() * 0.35, h, layer, { n: 5, r1: 0.08 + r() * 0.2, rot: r() * 3 });
  }
  return m.geo();
}
