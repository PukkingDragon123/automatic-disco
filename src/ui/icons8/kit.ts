// ICONS v8 · MODEL KIT. Hard-surface building blocks for the icon models: bevelled boxes and chamfered cylinders (their
// edges catch the light), lathes, extruded bevelled glyphs, tubes for cables and hoses, and the greebles that make a
// small object read as a real manufactured thing: slotted and Phillips screws, hex bolts with washers, rivets, panel
// seams, LEDs in chrome bezels, knurled rings, gears, and printed decals (labels, stencils, hazard stripes, dials)
// painted on a canvas at high resolution.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M } from './mats';

export type Mat = THREE.Material;
export const PI = Math.PI, TAU = Math.PI * 2;
export type V3 = [number, number, number];
const geos = new Map<string, THREE.BufferGeometry>();
const SHARED = new WeakSet<THREE.BufferGeometry>();
const G = <T extends THREE.BufferGeometry>(k: string, f: () => T): T => { let g = geos.get(k) as T | undefined; if (!g) { g = f(); geos.set(k, g); SHARED.add(g); } return g; };
/** shared geometries are kept (never dispose what came from the kit cache) */
export const isShared = (g: THREE.BufferGeometry) => SHARED.has(g);
/** free a model's own (unshared) geometries */
export function freeModel(root: THREE.Object3D) { root.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh && m.geometry && !SHARED.has(m.geometry)) m.geometry.dispose(); }); }

/** add a mesh to a parent at a position / rotation (Euler, rad) / scale */
export function put<T extends THREE.Object3D>(p: THREE.Object3D, o: T, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], s: number | V3 = 1): T {
  o.position.set(...pos); o.rotation.set(...rot); if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(...s); p.add(o); return o;
}
export const mesh = (g: THREE.BufferGeometry, m: Mat) => new THREE.Mesh(g, m);
export const grp = (p?: THREE.Object3D, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) => { const g = new THREE.Group(); if (p) put(p, g, pos, rot); return g; };

// ------------------------------------------------------------------ shapes
/** a box with rounded (bevelled) edges */
export const rbox = (w: number, h: number, d: number, r = Math.min(w, h, d) * 0.12, seg = 3) => G(`rb${w}|${h}|${d}|${r}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)));
/** a cylinder (axis Y) with chamfered rims: rt top radius, rb bottom radius, b chamfer */
export function bcyl(rt: number, rb: number, h: number, b = Math.min(rt, rb, h) * 0.12, seg = 32) {
  return G(`bc${rt}|${rb}|${h}|${b}|${seg}`, () => {
    const y0 = -h / 2, y1 = h / 2;
    const pts = [[0, y0], [rb - b, y0], [rb - b * 0.3, y0 + b * 0.1], [rb, y0 + b], [rt, y1 - b], [rt - b * 0.3, y1 - b * 0.1], [rt - b, y1], [0, y1]].map(([x, y]) => new THREE.Vector2(Math.max(0, x), y));
    return new THREE.LatheGeometry(pts, seg);
  });
}
export const cyl = (rt: number, rb: number, h: number, seg = 24, open = false) => G(`cy${rt}|${rb}|${h}|${seg}|${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
export const sph = (r: number, ws = 24, hs = 16) => G(`sp${r}|${ws}|${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
export const tor = (r: number, t: number, rs = 12, ts = 40, arc = TAU) => G(`to${r}|${t}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
export const cone = (r: number, h: number, seg = 24) => G(`co${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));
/** a lathe from [radius, y] pairs (axis Y) */
export const lathe = (pts: [number, number][], seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** an extruded flat shape (in the XY plane, depth along Z, centred) with a rounded bevel */
export function extrude(shape: THREE.Shape | [number, number][], depth: number, bevel = depth * 0.3, seg = 3, curve = 12) {
  const s = Array.isArray(shape) ? new THREE.Shape(shape.map(([x, y]) => new THREE.Vector2(x, y))) : shape;
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: seg, curveSegments: curve });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals();
  return g;
}
/** a rounded rectangle shape (XY) */
export function roundRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** a tube along a smooth curve through points (cables, hoses, pipes) */
export const tube = (pts: V3[], r: number, seg = 48, rs = 10, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.5), seg, r, rs, closed);
/** a gear (XY plane, depth along Z) with bevelled teeth and a bore */
export function gear(r: number, teeth: number, depth: number, o: { bore?: number; spokes?: number; tooth?: number } = {}) {
  return G(`ge${r}|${teeth}|${depth}|${JSON.stringify(o)}`, () => {
    const s = new THREE.Shape(), th = r * (o.tooth ?? 0.16), ri = r - th, N = teeth;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * TAU, da = TAU / N;
      const pts: [number, number][] = [[a0, ri], [a0 + da * 0.12, ri], [a0 + da * 0.22, r], [a0 + da * 0.48, r], [a0 + da * 0.58, ri], [a0 + da, ri]];
      pts.forEach(([a, rr], j) => { const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y); });
    }
    const bore = new THREE.Path(); bore.absarc(0, 0, r * (o.bore ?? 0.16), 0, TAU, true); s.holes.push(bore);
    const sp = o.spokes ?? (r > 0.25 ? 5 : 0);
    for (let j = 0; j < sp; j++) {
      const a0 = (j / sp) * TAU + 0.25, a1 = a0 + TAU / sp - 0.42, r0 = r * 0.32, r1 = ri * 0.76, w = new THREE.Path();
      w.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0); w.absarc(0, 0, r1, a0, a1, false); w.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0); w.absarc(0, 0, r0, a1, a0, true); s.holes.push(w);
    }
    return extrude(s, depth, depth * 0.18, 2, 6);
  });
}

// ------------------------------------------------------------------ greebles (each built facing +Z, sitting on z = 0)
/** a slotted (or cross) screw head: chamfered dome, its slot dark */
export function screw(p: THREE.Object3D, pos: V3, r = 0.03, rot: V3 = [0, 0, 0], cross = false, m: Mat = M.machined()) {
  const g = grp(p, pos, rot);
  put(g, mesh(bcyl(r * 0.92, r, r * 0.5, r * 0.22, 16), m), [0, 0, r * 0.22], [PI / 2, 0, 0]);
  put(g, mesh(rbox(r * 1.5, r * 0.26, r * 0.3, r * 0.08, 1), M.hole()), [0, 0, r * 0.46], [0, 0, 0.6]);
  if (cross) put(g, mesh(rbox(r * 1.5, r * 0.26, r * 0.3, r * 0.08, 1), M.hole()), [0, 0, r * 0.46], [0, 0, 0.6 + PI / 2]);
  return g;
}
/** a hex bolt head on a washer */
export function bolt(p: THREE.Object3D, pos: V3, r = 0.04, rot: V3 = [0, 0, 0], m: Mat = M.steel()) {
  const g = grp(p, pos, rot);
  put(g, mesh(cyl(r * 1.35, r * 1.35, r * 0.18, 24), M.machined()), [0, 0, r * 0.09], [PI / 2, 0, 0]);
  put(g, mesh(bcyl(r, r, r * 0.6, r * 0.12, 6), m), [0, 0, r * 0.18 + r * 0.3], [PI / 2, PI / 6, 0]);
  return g;
}
/** a domed rivet */
export function rivet(p: THREE.Object3D, pos: V3, r = 0.02, rot: V3 = [0, 0, 0], m: Mat = M.steel()) {
  const s = put(p, mesh(sph(r, 12, 8), m), pos, rot); s.scale.z = 0.55; return s;
}
/** rivets along a line */
export function rivetRow(p: THREE.Object3D, a: V3, b: V3, n: number, r = 0.018, rot: V3 = [0, 0, 0], m?: Mat) {
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); rivet(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], r, rot, m); }
}
/** a panel seam: a thin dark groove line */
export function seam(p: THREE.Object3D, pos: V3, len: number, rot: V3 = [0, 0, 0], w = 0.012) {
  return put(p, mesh(rbox(len, w, w, w * 0.3, 1), M.ink()), pos, rot);
}
/** an LED in a chrome bezel (facing +Z) */
export function led(p: THREE.Object3D, pos: V3, c: number, r = 0.035, rot: V3 = [0, 0, 0], on = true) {
  const g = grp(p, pos, rot);
  put(g, mesh(tor(r * 1.05, r * 0.28, 8, 24), M.chrome()), [0, 0, r * 0.2]);
  const lm = put(g, mesh(sph(r, 16, 12), on ? M.lamp(c, 3.2) : M.matte(0x2a2c30, 0.3)), [0, 0, r * 0.1]); lm.scale.z = 0.7;
  return g;
}
/** a knurled ring (axis Y): n ridges round a cylinder */
export function knurl(p: THREE.Object3D, pos: V3, r: number, h: number, n = 36, m: Mat = M.machined(), rot: V3 = [0, 0, 0]) {
  const g = grp(p, pos, rot);
  put(g, mesh(cyl(r * 0.97, r * 0.97, h, 48), m));
  const rg = cyl(r * 0.035, r * 0.035, h * 0.94, 5);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; put(g, mesh(rg, m), [Math.cos(a) * r * 0.97, 0, Math.sin(a) * r * 0.97]); }
  return g;
}
/** a hose / cable with ferrules at both ends */
export function cable(p: THREE.Object3D, pts: V3[], r: number, m: Mat = M.rubber(), ferrule: Mat | null = M.brass()) {
  put(p, mesh(tube(pts, r, Math.max(24, pts.length * 16), 10), m));
  if (ferrule) for (const [a, b] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]]) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const f = put(p, mesh(bcyl(r * 1.45, r * 1.45, r * 3, r * 0.4, 16), ferrule), [a[0] + d.x * r * 1.4, a[1] + d.y * r * 1.4, a[2] + d.z * r * 1.4]);
    f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  }
}

// ------------------------------------------------------------------ decals painted on canvases
const decals = new Map<string, THREE.Texture>();
/** a canvas-painted texture (cached by key); paint gets (ctx, w, h) */
export function canvasTex(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Texture {
  let t = decals.get(key); if (t) return t;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!; paint(c, w, h);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  decals.set(key, t); return t;
}
/** a flat decal (plane, facing +Z) with a canvas texture; o: metal / rough / emissive */
export function decal(p: THREE.Object3D, tex: THREE.Texture, w: number, h: number, pos: V3, rot: V3 = [0, 0, 0], o: { metal?: number; rough?: number; glow?: number; opacity?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, metalness: o.metal ?? 0.1, roughness: o.rough ?? 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: o.opacity ?? 1,
    emissive: o.glow ? new THREE.Color(0xffffff) : new THREE.Color(0), emissiveMap: o.glow ? tex : null, emissiveIntensity: o.glow ?? 0 });
  return put(p, mesh(G(`pl${w}|${h}`, () => new THREE.PlaneGeometry(w, h)), m), pos, rot);
}
/** a decal wrapped round a cylinder (axis Y), arc in radians centred on +Z */
export function wrapDecal(p: THREE.Object3D, tex: THREE.Texture, r: number, h: number, arc: number, pos: V3 = [0, 0, 0], o: { rough?: number; metal?: number; glow?: number } = {}) {
  const g = new THREE.CylinderGeometry(r, r, h, 48, 1, true, PI - arc / 2, arc);
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, metalness: o.metal ?? 0.05, roughness: o.rough ?? 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    emissive: o.glow ? new THREE.Color(0xffffff) : new THREE.Color(0), emissiveMap: o.glow ? tex : null, emissiveIntensity: o.glow ?? 0 });
  // the cylinder's theta 0 is +Z; it starts at PI - arc/2... rotate so the arc centres on +Z
  const me = put(p, mesh(g, m), pos, [0, PI, 0]);
  return me;
}
/** text on a decal canvas (bold condensed sans, stencil-like) */
export function textDecal(key: string, text: string, o: { w?: number; h?: number; bg?: string; fg?: string; font?: string; border?: string; size?: number } = {}) {
  const W = o.w ?? 256, H = o.h ?? 96;
  return canvasTex('tx|' + key, W, H, (c) => {
    if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, W, H); }
    if (o.border) { c.strokeStyle = o.border; c.lineWidth = H * 0.06; c.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1); }
    c.fillStyle = o.fg ?? '#f2eee4'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = o.font ?? `900 ${Math.round(H * (o.size ?? 0.66))}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    c.fillText(text, W / 2, H * 0.54);
  });
}
/** diagonal hazard stripes */
export const hazardTex = (a = '#f0b428', b = '#16161a') => canvasTex('hz' + a + b, 128, 32, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = b; for (let x = -h; x < w + h; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16, h); c.lineTo(x + 16 + h, 0); c.lineTo(x + h, 0); c.fill(); } });
/** a polygon shape (XY) with every corner rounded by r */
export function roundPoly(pts: [number, number][], r: number): THREE.Shape {
  const s = new THREE.Shape(), n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[(i + n - 1) % n], [vx, vy] = pts[i], [nx, ny] = pts[(i + 1) % n];
    const lp = Math.hypot(px - vx, py - vy), ln = Math.hypot(nx - vx, ny - vy), k = Math.min(r, lp * 0.45, ln * 0.45);
    const ax = vx + ((px - vx) / lp) * k, ay = vy + ((py - vy) / lp) * k, bx = vx + ((nx - vx) / ln) * k, by = vy + ((ny - vy) / ln) * k;
    if (i === 0) s.moveTo(ax, ay); else s.lineTo(ax, ay);
    s.quadraticCurveTo(vx, vy, bx, by);
  }
  s.closePath();
  return s;
}
/** smooth value noise fbm in [0, 1] (for painted maps) */
export function fbm(x: number, y: number, oct = 5, seed = 1): number {
  const h = (i: number, j: number) => { let n = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const vn = (u: number, v: number) => { const i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  let s = 0, a = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { s += vn(x * f, y * f) * a; t += a; a *= 0.5; f *= 2; } return s / t;
}
/** smooth 3D value noise fbm in [0, 1] (seamless on spheres) */
export function fbm3(x: number, y: number, z: number, oct = 5, seed = 1): number {
  const h = (i: number, j: number, k: number) => { let n = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const sm = (t: number) => t * t * (3 - 2 * t);
  const vn = (u: number, v: number, w: number) => {
    const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), fx = sm(u - i), fy = sm(v - j), fz = sm(w - k);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(l(l(h(i, j, k), h(i + 1, j, k), fx), l(h(i, j + 1, k), h(i + 1, j + 1, k), fx), fy), l(l(h(i, j, k + 1), h(i + 1, j, k + 1), fx), l(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), fx), fy), fz);
  };
  let s = 0, a = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { s += vn(x * f, y * f, z * f) * a; t += a; a *= 0.5; f *= 2; } return s / t;
}
/** a lumpy faceted rock (icosphere displaced by 3D noise; seed varies it) */
export function rockGeo(r: number, seed = 1, o: { detail?: number; rough?: number; squash?: number; smooth?: boolean } = {}) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(r, o.detail ?? 1);
  const pos = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), k = o.rough ?? 0.35;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm3(v.x * 2.2 / r + seed * 3.1, v.y * 2.2 / r, v.z * 2.2 / r + seed, 3, seed);
    v.multiplyScalar(1 + (n - 0.5) * 2 * k); v.y *= o.squash ?? 1;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  if (o.smooth) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); }
  g.computeVertexNormals();
  // box-project uvs so library textures map onto the faces
  const p2 = g.getAttribute('position') as THREE.BufferAttribute, uv = new Float32Array(p2.count * 2);
  for (let i = 0; i < p2.count; i++) { uv[i * 2] = (p2.getX(i) + p2.getZ(i) * 0.7) / r; uv[i * 2 + 1] = (p2.getY(i) + p2.getZ(i) * 0.3) / r; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** a jagged mountain-like cone (radial ridges, noise) */
export function peakGeo(r: number, h: number, seed = 1, seg = 9) {
  const g = new THREE.ConeGeometry(r, h, seg, 4);
  const pos = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); const t = (v.y + h / 2) / h;
    if (t < 0.99) { const n = fbm3(v.x * 3 + seed, v.y * 3, v.z * 3, 3, seed); const s = 1 + (n - 0.5) * 0.7; v.x *= s; v.z *= s; v.y += (n - 0.5) * h * 0.12 * (1 - t); }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
