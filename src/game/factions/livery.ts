// Faction livery and the hardware kit: palettes drawn from the master ramps, stencilled decal atlases (the Concord's
// hexagon and chevron, the Consortium's wave crest, Latin serials), shared materials, and a small mesh builder that bakes
// primitives into one vertex-coloured, flat-shaded geometry per model (plus one decal and one lamp geometry).
import * as THREE from 'three';
import { gbuf } from '../../gfx/gbuf';
import { matMaterial, matPixels } from '../../gfx/mat';
import { RAMPS } from '../../art/palette';
import type { FactionId } from './plan';

export interface Livery {
  hull: number; hull2: number; dark: number; metal: number; trim: number; accent: number; star: number; stencil: number; glass: number; lamp: number; rust: number;
}
const O = RAMPS.olive, S = RAMPS.steel, SR = RAMPS.stampRed, P = RAMPS.paper, GA = RAMPS.glowAmber, RU = RAMPS.rust, SN = RAMPS.snow, TL = RAMPS.teal, GT = RAMPS.glowTeal;
export const LIVERY: Record<FactionId, Livery> = {
  // the EURASIAN CONCORD: graphite slab armour, bare machinery, signal-orange bands, an orange hexagon and chevron
  soviet: { hull: S[3], hull2: S[2], dark: RAMPS.basalt[1], metal: S[4], trim: RU[5], accent: RU[5], star: RU[5], stencil: P[4], glass: RAMPS.water[2], lamp: GA[4], rust: RU[3] },
  // the PACIFIC RIM CONSORTIUM: ceramic-white shells, slim forms, teal bands, a teal wave crest
  prc: { hull: SN[4], hull2: SN[3], dark: RAMPS.slate[1], metal: S[5], trim: TL[4], accent: TL[4], star: TL[5], stencil: RAMPS.ink[1], glass: RAMPS.water[2], lamp: GT[4], rust: RAMPS.slate[3] },
  // an off-white private capsule with safety-amber bands, olive field kit
  expedition: { hull: P[3], hull2: O[4], dark: O[1], metal: S[4], trim: GA[2], accent: GA[3], star: GA[3], stencil: RAMPS.ink[1], glass: RAMPS.water[2], lamp: GA[4], rust: RAMPS.rust[3] },
};

// ------------------------------------------------------------------------------------------------ decal atlas
const SERIALS: Record<FactionId, string[]> = {
  soviet: ['CONCORD', 'EC GRANITE-4', 'L-3 N047', 'DANGER', 'BASTION-2', 'T-12 HEAVY', 'FUEL', 'ANVIL-2', 'R-7 N3', 'HALT', 'RIG-3', 'WORKS 9', 'BUNKER 4', 'GUN-1'],
  prc: ['PRX', 'TIDEWATER-1', 'REEF-7', 'PRX-81', 'CAUTION', 'SKIFF-3', 'LANTERN-6', 'MINE-2', 'BREAKER-5', 'HALCYON', 'SHOP-4', 'FUEL', 'TOWER-6', 'GUN-2'],
  expedition: ['SURVEY 9', 'KEEP CLEAR', 'NO STEP', 'FUEL', 'CAMP 2', 'RADIO', 'MV-12', 'DANGER', 'HV-7', 'CREW 4', 'TENT B', 'MAST 1', 'POST 3', 'GUN 1'],
};
/** base names as stencilled on the hull */
const NAME_LOCAL: Record<string, string> = {};
/** serial strip index meanings: 0 the nation mark, 1 the base name, 2.. the serials above (in order) */
export type Rect = [number, number, number, number];
export interface Atlas { tex: THREE.CanvasTexture; star: Rect; roundel: Rect; hazard: Rect; plate: Rect; text: Rect[] }
const ATLAS = new Map<string, Atlas>();
const hexCss = (c: number) => '#' + c.toString(16).padStart(6, '0');

function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, r: number, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5, rr = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath();
}
/** a two-tone star: each arm split into a lit and a shaded half (the Soviet military star), rimmed */
function bevelStar(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, lit: string, shd: string, rim: string, rimW: number) {
  const r = R * 0.4;
  starPath(g, cx, cy, R + rimW, r + rimW * 0.8); g.fillStyle = rim; g.fill();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5, a1 = a - Math.PI / 5, a2 = a + Math.PI / 5;
    const tx = cx + Math.cos(a) * R, ty = cy + Math.sin(a) * R;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r); g.lineTo(tx, ty); g.closePath(); g.fillStyle = lit; g.fill();
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(tx, ty); g.lineTo(cx + Math.cos(a2) * r, cy + Math.sin(a2) * r); g.closePath(); g.fillStyle = shd; g.fill();
  }
}
/** the Concord mark: an orange hexagon with a pale rim and a dark chevron pointing up, split lit / shaded */
function concordMark(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, lit: string, shd: string, rim: string, ink: string) {
  const hex = (r: number) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 3; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); };
  hex(R + 5); g.fillStyle = rim; g.fill();
  hex(R); g.fillStyle = shd; g.fill();
  g.save(); hex(R); g.clip(); g.fillStyle = lit; g.fillRect(cx - R, cy - R, R, R * 2); g.restore();
  const w = R * 0.62, h = R * 0.5, t = R * 0.22;
  g.beginPath(); g.moveTo(cx, cy - h); g.lineTo(cx + w, cy + h * 0.55); g.lineTo(cx + w - t * 1.2, cy + h * 0.55 + t * 0.9); g.lineTo(cx, cy - h + t * 1.5); g.lineTo(cx - w + t * 1.2, cy + h * 0.55 + t * 0.9); g.lineTo(cx - w, cy + h * 0.55); g.closePath();
  g.fillStyle = ink; g.fill();
}
/** the Consortium mark: a teal disc with a pale rim, three wave crests rising over a horizon bar */
function consortiumMark(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, teal: string, tealD: string, pale: string) {
  g.fillStyle = pale; g.beginPath(); g.arc(cx, cy, R + 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = teal; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = tealD; g.fillRect(cx - R, cy + R * 0.25, R * 2, R);
  g.strokeStyle = pale; g.lineWidth = R * 0.13; g.lineCap = 'butt';
  for (let k = 0; k < 3; k++) { const y = cy - R * 0.35 + k * R * 0.3; g.beginPath(); for (let x = -R; x <= R; x += 2) { const u = x / R; g.lineTo(cx + x, y - Math.sin(u * Math.PI * 1.5 + k) * R * 0.1); } g.stroke(); }
  g.fillStyle = pale; g.fillRect(cx - R, cy + R * 0.32, R * 2, R * 0.08);
  g.restore();
}
/** stencil lettering: condensed, with the bridges a sign-painter's stencil leaves, and a little wear */
function stencil(g: CanvasRenderingContext2D, s: string, x: number, y: number, w: number, h: number, col: string, cjk: boolean, seed: number) {
  g.save();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = c.getContext('2d')!;
  t.fillStyle = col; t.textAlign = 'center'; t.textBaseline = 'middle';
  let fs = Math.floor(h * 0.78);
  const font = (n: number) => (cjk ? `900 ${n}px "WenQuanYi Zen Hei", "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif` : `900 ${n}px "DejaVu Sans Condensed", "Arial Narrow", "Roboto Condensed", Arial, sans-serif`);
  t.font = font(fs);
  while (t.measureText(s).width > w * 0.94 && fs > 10) { fs--; t.font = font(fs); }
  // heavy strokes: the letters must survive being a few pixels tall at RTS distance
  t.strokeStyle = col; t.lineWidth = Math.max(2, fs * 0.09); t.lineJoin = 'miter';
  t.strokeText(s, w / 2, h / 2 + (cjk ? 1 : 2));
  t.fillText(s, w / 2, h / 2 + (cjk ? 1 : 2));
  // bridges: a thin horizontal tie through the middle, and vertical ties in round letters
  t.globalCompositeOperation = 'destination-out';
  t.fillRect(0, Math.round(h * 0.5) - 1, w, 3);
  let k = seed;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4; i++) { const px = w * (0.15 + rnd() * 0.7), py = h * (0.2 + rnd() * 0.6); t.fillRect(Math.round(px), Math.round(py), 2 + Math.round(rnd() * 3), 2); }
  g.drawImage(c, x, y);
  g.restore();
}

export function atlas(f: FactionId, name = ''): Atlas {
  const key = f + ':' + name;
  const hit = ATLAS.get(key); if (hit) return hit;
  const W = 1024, H = 512;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  const L = LIVERY[f];
  const red = hexCss(SR[3]), redD = hexCss(SR[2]), pale = hexCss(P[4]), gold = hexCss(RAMPS.ochre[5]), ink = hexCss(RAMPS.ink[1]), amber = hexCss(GA[3]);
  // 0: the emblem
  const orange = hexCss(RU[5]), orangeD = hexCss(RU[3]), teal = hexCss(TL[4]), tealD = hexCss(TL[2]), snow = hexCss(SN[5]), basalt = hexCss(RAMPS.basalt[1]);
  if (f === 'soviet') concordMark(g, 64, 64, 52, orange, orangeD, pale, basalt);
  else if (f === 'prc') consortiumMark(g, 64, 64, 52, teal, tealD, snow);
  else { // expedition: a compass rose roundel
    g.fillStyle = ink; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
    g.fillStyle = amber; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
    g.fillStyle = ink; starPath(g, 64, 64, 46, 10, -Math.PI / 2); g.fill();
    g.fillStyle = pale; starPath(g, 64, 64, 30, 6, -Math.PI / 4); g.fill();
  }
  // 1: roundel (star in a ring: unit markings)
  {
    const cx = 192, cy = 64;
    if (f === 'expedition') {
      g.fillStyle = amber; g.beginPath(); g.arc(cx, cy, 58, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink; g.beginPath(); g.arc(cx, cy, 50, 0, Math.PI * 2); g.fill();
      g.fillStyle = amber; g.fillRect(cx - 40, cy - 8, 80, 16); g.fillRect(cx - 8, cy - 40, 16, 80);
    } else if (f === 'soviet') { g.fillStyle = basalt; g.fillRect(cx - 60, cy - 60, 120, 120); concordMark(g, cx, cy, 44, orange, orangeD, pale, basalt); }
    else { g.fillStyle = snow; g.fillRect(cx - 60, cy - 60, 120, 120); consortiumMark(g, cx, cy, 46, teal, tealD, hexCss(RAMPS.ink[1])); }
  }
  // 2: hazard band (diagonal stripes)
  {
    g.save(); g.beginPath(); g.rect(256, 0, 128, 128); g.clip();
    g.fillStyle = f === 'expedition' ? amber : f === 'prc' ? snow : orange; g.fillRect(256, 0, 128, 128);
    g.fillStyle = f === 'prc' ? teal : ink;
    for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(256 + i * 32, 128); g.lineTo(256 + i * 32 + 16, 128); g.lineTo(256 + i * 32 + 16 + 128, 0); g.lineTo(256 + i * 32 + 128, 0); g.closePath(); g.fill(); }
    g.restore();
  }
  // 3: a riveted data plate
  {
    g.fillStyle = hexCss(S[5]); g.fillRect(388, 20, 120, 88);
    g.fillStyle = hexCss(S[3]); g.fillRect(392, 24, 112, 80);
    g.fillStyle = hexCss(S[6]); for (const [px, py] of [[396, 28], [496, 28], [396, 96], [496, 96]]) g.fillRect(px, py, 5, 5);
    g.fillStyle = hexCss(S[1]); for (let i = 0; i < 5; i++) g.fillRect(404, 40 + i * 12, 60 + ((i * 37) % 30), 4);
  }
  // text strips: 2 columns x 8 rows of 256 x 48 under the emblems
  const texts = [f === 'soviet' ? 'CONCORD' : f === 'prc' ? 'PRX' : 'MERIDIAN', NAME_LOCAL[name] ?? (name || 'BASE 1'), ...SERIALS[f]];
  const rects: Rect[] = [];
  const cjk = false;
  const col = hexCss(L.stencil);
  for (let i = 0; i < 16; i++) {
    const cx = (i % 2) * 512, cy = 128 + Math.floor(i / 2) * 48;
    const s = texts[i % texts.length];
    if (i === 0 && f !== 'expedition') stencil(g, s, cx, cy, 256, 48, f === 'prc' ? teal : orange, cjk, 7 + i);
    else stencil(g, s, cx, cy, 256, 48, col, cjk && /[一-鿿]/.test(s), 7 + i);
    // the same text in pale stencil for dark hulls (second half of each row)
    stencil(g, s, cx + 256, cy, 256, 48, i === 0 && f !== 'expedition' ? (f === 'prc' ? teal : orange) : pale, cjk && /[一-鿿]/.test(s), 31 + i);
    rects.push([cx / W, 1 - (cy + 48) / H, (cx + 256) / W, 1 - cy / H]);
  }
  for (let i = 0; i < 16; i++) { const r = rects[i]; rects.push([r[0] + 256 / W, r[1], r[2] + 256 / W, r[3]]); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // no mip chain: averaged-down stencils fade to nothing; crisp texels suit the pixel-art post anyway
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  const sq = (x: number): Rect => [x / W, 1 - 128 / H, (x + 128) / W, 1];
  const a: Atlas = { tex, star: sq(0), roundel: sq(128), hazard: sq(256), plate: sq(384), text: rects };
  ATLAS.set(key, a);
  return a;
}
/** text strip i (0 nation, 1 base name, 2.. serials), dark ink or pale ink */
export const textRect = (a: Atlas, i: number, pale = false) => a.text[(i % 16) + (pale ? 16 : 0)];

// ------------------------------------------------------------------------------------------------ materials
const DECAL = new Map<string, THREE.Material>();
export function decalMat(f: FactionId, name = ''): THREE.Material {
  const key = f + ':' + name;
  let m = DECAL.get(key);
  if (!m) {
    // blended, not alpha-tested: thin stencil strokes would fall under the test in the far mip levels and vanish
    m = new THREE.MeshLambertMaterial({ map: atlas(f, name).tex, transparent: true, depthWrite: false, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    gbuf(m, 0);
    DECAL.set(key, m);
  }
  return m;
}
let LAMP: THREE.Material | null = null;
export function lampMat() { return (LAMP ??= gbuf(new THREE.MeshBasicMaterial({ vertexColors: true }), 32)); }
/** MODELS v8: the library surface under the livery colours (panel seams, anodised grain): its mean colour is divided
 *  out (material colour = 1 / mean, linear) so the vertex colours keep their hue and value and only gain the grain */
const BODY_LIB = 'panel_anodised_grey';
const NEUTRAL = new Map<string, THREE.Color>();
function neutral(name: string) {
  let c = NEUTRAL.get(name);
  if (c) return c;
  const p = matPixels(name, 1), lin = (v: number) => Math.pow(v / 255, 2.2);
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < p.data.length; i += 4) { r += lin(p.data[i]); g += lin(p.data[i + 1]); b += lin(p.data[i + 2]); n++; }
  c = new THREE.Color().setRGB(n / Math.max(1e-3, r), n / Math.max(1e-3, g), n / Math.max(1e-3, b)).multiplyScalar(0.96);
  NEUTRAL.set(name, c);
  return c;
}
/** a structure's own body material (it flashes when hit and chars when wrecked); `lib` the library grain under the
 *  livery (canvas for tents) */
export function bodyMat(lib = BODY_LIB): THREE.MeshLambertMaterial {
  const m = matMaterial(lib, { hd: 2 }) as THREE.MeshLambertMaterial;
  m.vertexColors = true; m.flatShading = true; m.color.copy(neutral(lib));
  return m;
}
const SHARED = new Map<string, THREE.MeshLambertMaterial>();
export function sharedBody(key: string) { let m = SHARED.get(key); if (!m) SHARED.set(key, (m = bodyMat())); return m; }

// ------------------------------------------------------------------------------------------------ the kit
export type V3 = [number, number, number];
export interface KitGeo { body: THREE.BufferGeometry; decal: THREE.BufferGeometry | null; lamp: THREE.BufferGeometry | null }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _n3 = new THREE.Matrix3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

/** bakes primitives into one flat-shaded vertex-coloured mesh (+ decals on the faction atlas, + self-lit lamps) */
export class Kit {
  private b = { p: [] as number[], n: [] as number[], c: [] as number[] };
  private l = { p: [] as number[], n: [] as number[], c: [] as number[] };
  private d = { p: [] as number[], n: [] as number[], u: [] as number[] };
  /** add any geometry, coloured, placed */
  add(geo: THREE.BufferGeometry, color: number, at: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], lamp = false, q?: THREE.Quaternion) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (q) _q.copy(q); else _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'XYZ'));
    _m.compose(_p.set(at[0], at[1], at[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    _n3.getNormalMatrix(_m);
    const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute;
    const out = lamp ? this.l : this.b;
    _c.setHex(color);
    for (let i = 0; i < P.count; i++) {
      _a.fromBufferAttribute(P, i).applyMatrix4(_m); out.p.push(_a.x, _a.y, _a.z);
      _b.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); out.n.push(_b.x, _b.y, _b.z);
      out.c.push(_c.r, _c.g, _c.b);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }
  box(w: number, h: number, d: number, at: V3, color: number, rot?: V3) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, rot); }
  cyl(rt: number, rb: number, h: number, at: V3, color: number, seg = 12, rot?: V3) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1), color, at, rot); }
  ball(r: number, at: V3, color: number, seg = 10, half = false, rot?: V3) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6)), 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI), color, at, rot); }
  cone(r: number, h: number, at: V3, color: number, seg = 12, rot?: V3) { return this.add(new THREE.ConeGeometry(r, h, seg, 1), color, at, rot); }
  torus(R: number, r: number, at: V3, color: number, rot: V3 = [Math.PI / 2, 0, 0], seg = 16) { return this.add(new THREE.TorusGeometry(R, r, 4, seg), color, at, rot); }
  lamp(r: number, at: V3, color: number) { return this.add(new THREE.SphereGeometry(r, 6, 4), color, at, [0, 0, 0], [1, 1, 1], true); }
  lampBox(w: number, h: number, d: number, at: V3, color: number, rot?: V3) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, rot ?? [0, 0, 0], [1, 1, 1], true); }
  /** a strut between two points */
  rod(a: V3, b: V3, r: number, color: number, seg = 6) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
    const len = _a.distanceTo(_b); if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(_up, _b.clone().sub(_a).normalize());
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    return this.add(new THREE.CylinderGeometry(r, r, len, seg, 1), color, mid, undefined, undefined, false, q);
  }
  /** a ring of rivet heads round a vertical cylinder of radius R at height y */
  rivetRing(cx: number, y: number, cz: number, R: number, n: number, color: number, s = 0.045) {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.box(s, s, s * 0.6, [cx + Math.cos(a) * R, y, cz + Math.sin(a) * R], color, [0, -a + Math.PI / 2, 0]); }
    return this;
  }
  /** rivets on the flat faces of a seg-sided cylinder (three.js puts vertex k at angle rot + k*2pi/seg, x = sin) */
  rivetPoly(cx: number, y: number, cz: number, R: number, seg: number, per: number, color: number, rot = 0, s = 0.045) {
    for (let k = 0; k < seg; k++) {
      const a0 = rot + (k / seg) * Math.PI * 2, a1 = rot + ((k + 1) / seg) * Math.PI * 2;
      for (let i = 0; i < per; i++) {
        const t = (i + 0.5) / per, x = Math.sin(a0) * R * (1 - t) + Math.sin(a1) * R * t, z = Math.cos(a0) * R * (1 - t) + Math.cos(a1) * R * t;
        this.box(s, s, s * 0.6, [cx + x, y, cz + z], color, [0, (a0 + a1) / 2, 0]);
      }
    }
    return this;
  }
  /** a decal on face i of a seg-sided cylinder rotated by rot (face centre at angle rot + (i + 0.5) * 2pi/seg) */
  faceDecal(r: Rect, w: number, h: number, R: number, seg: number, i: number, y: number, rot = 0, rx = 0, cx = 0, cz = 0) {
    const a = rot + ((i + 0.5) / seg) * Math.PI * 2, ap = R * Math.cos(Math.PI / seg) + 0.014;
    return this.decal(r, w, h, [cx + Math.sin(a) * ap, y, cz + Math.cos(a) * ap], a, rx);
  }
  /** a row of rivets from a to b */
  rivetRow(a: V3, b: V3, n: number, color: number, s = 0.045) {
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); this.box(s, s, s, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], color); }
    return this;
  }
  /** a decal quad (w x h) from the atlas rect, centred at `at`, facing out along yaw ry (0 = +Z), tilted by rx */
  decal(r: Rect, w: number, h: number, at: V3, ry: number, rx = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    const U = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < U.count; i++) U.setXY(i, r[0] + U.getX(i) * (r[2] - r[0]), r[1] + U.getY(i) * (r[3] - r[1]));
    const ng = g.toNonIndexed(); g.dispose();
    _q.setFromEuler(_e.set(rx, ry, 0, 'YXZ'));
    _m.compose(_p.set(at[0], at[1], at[2]), _q, _s.set(1, 1, 1));
    _n3.getNormalMatrix(_m);
    const P = ng.attributes.position as THREE.BufferAttribute, N = ng.attributes.normal as THREE.BufferAttribute, UV = ng.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      _a.fromBufferAttribute(P, i).applyMatrix4(_m); this.d.p.push(_a.x, _a.y, _a.z);
      _b.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); this.d.n.push(_b.x, _b.y, _b.z);
      this.d.u.push(UV.getX(i), UV.getY(i));
    }
    ng.dispose();
    return this;
  }
  build(): KitGeo {
    const mk = (p: number[], n: number[], c?: number[], u?: number[]) => {
      if (!p.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    };
    return { body: mk(this.b.p, this.b.n, this.b.c)!, decal: mk(this.d.p, this.d.n, undefined, this.d.u), lamp: mk(this.l.p, this.l.n, this.l.c) };
  }
}

/** a mesh group from a built kit: body (own or shared material), decals, lamps */
export function kitMesh(k: KitGeo, f: FactionId, name: string, body: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  const bm = new THREE.Mesh(k.body, body); bm.castShadow = true; bm.receiveShadow = true; grp.add(bm);
  if (k.decal) { const dm = new THREE.Mesh(k.decal, decalMat(f, name)); dm.receiveShadow = true; grp.add(dm); }
  if (k.lamp) grp.add(new THREE.Mesh(k.lamp, lampMat()));
  return grp;
}
