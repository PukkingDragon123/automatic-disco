// The planet's plant families as Blender models (tools/blender/flora, MODELS v9 in src/game/V7.md): real branching
// trunks with painted bark, leaf-clump crowns lit on top and shaded beneath, fronds, caps, bulbs, reeds, flowers and
// bioluminescent tissue, each family in public/models/v9/flora/<family>.glb with three variants at three LODs.
//
// A family's texture is a palette INDEX atlas (R = light step, G = colour role, A = cut-out). Each species recolours
// it from its own master-palette ramps (bark, leaf, leaf kin, accent, glow, stem, pale, second accent) into the flora
// atlas (FloraTex), so one model serves every biome's palette and stays exactly on the palette. The index art is drawn
// onto the atlas four times finer (Scale2x twice: a leaf's outline, its lit and shaded halves and the vein between
// them come out as smooth curves instead of stairs of texels), only the parts the meshes use (their uv islands), each
// island packed on its own. The meshes become
// ordinary PlantGeo (the flora shader's attributes: aW wind weights, aP pivot + kind), so instancing, LOD bands, wind,
// trampling, seasons, grafts, felling and the cutaway all work unchanged. Their uvs are offset by +2 in u: the shader
// reads such texels from the flora atlas even on bark (floraGL).
//
//   loadFloraFamilies() -> Promise<void>   (started on import; Flora swaps a species onto its model when it lands)
//   floraFamily(arch)   -> the loaded family or null
//   glbPlantGeo(fam, sp, v, lod, tex, h) -> PlantGeo (the species' colours, scaled to height h)
import * as THREE from 'three';
import type { PlantGeo } from './floraMesh';
import { scale2x, type FloraTex, type Rect } from './floraTex';
import type { PlantSpecies } from './plantArt';
import type { V3 } from './plantStyle';
import { foliageRamps, rampFor, rampNamed } from './pixelKit';
import { RAMPS, type RampName } from '../art/palette';

/** the families built in Blender (their archetype names) */
export const FLORA_FAMILIES = ['broadleaf', 'umbrella', 'palm', 'weeper', 'shrub', 'fern', 'fiddle', 'reed', 'tuft', 'spike', 'rosette', 'coral', 'fungus', 'bulb', 'barrel', 'crystalbloom', 'eyeflower',
  // the hero plants (tools/blender/flora/heroes.py): their mechanisms are modelled (hinged jaws and lids, curling tentacles)
  'snaptrap', 'pitcher', 'sundew', 'sail', 'lure', 'bloom', 'lily', 'crust'];
const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

interface FamMesh { pos: Float32Array; nrm: Float32Array; uv: Float32Array; col: Float32Array; aw: Float32Array; ap: Float32Array; index: Uint16Array | Uint32Array; H: number; R: number; tris: number; anchors: V3[] }
export interface FloraFamily { name: string; w: number; h: number; img: Uint8ClampedArray; meshes: Map<string, FamMesh>; variants: number }

const ready = new Map<string, FloraFamily | null>();
const loading = new Map<string, Promise<FloraFamily | null>>();
const listeners = new Set<(name: string) => void>();

export const floraFamily = (arch: string): FloraFamily | null => ready.get(arch) ?? null;
/** called with a family's name when it has loaded (returns an unsubscribe) */
export function onFloraFamily(fn: (name: string) => void) { listeners.add(fn); return () => listeners.delete(fn); }

// ------------------------------------------------------------------------------------------------ loading
const CT: Record<number, [number, boolean]> = { 5120: [1, true], 5121: [1, false], 5122: [2, true], 5123: [2, false], 5125: [4, false], 5126: [4, true] };
const NC: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
interface Gltf { accessors: { bufferView: number; byteOffset?: number; componentType: number; normalized?: boolean; count: number; type: string }[]; bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[]; meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]; nodes: { name: string; mesh: number; scale?: number[]; extras?: { H: number; R: number; tris: number; anchors?: number[][] } }[]; images: { bufferView: number }[]; extras: { atlas: [number, number]; posQ: number; variants: Record<string, unknown> } }

/** an accessor as floats (normalised integers scaled to -1..1 / 0..1 when the accessor says so) */
function read(js: Gltf, bin: DataView, i: number): Float32Array {
  const a = js.accessors[i], bv = js.bufferViews[a.bufferView], [sz, signed] = CT[a.componentType], n = NC[a.type];
  const stride = bv.byteStride ?? sz * n, off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float32Array(a.count * n);
  const norm = a.normalized ? (sz === 1 ? (signed ? 127 : 255) : sz === 2 ? (signed ? 32767 : 65535) : 1) : 1;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
    const o = off + k * stride + c * sz;
    let v: number;
    if (a.componentType === 5126) v = bin.getFloat32(o, true);
    else if (sz === 1) v = signed ? bin.getInt8(o) : bin.getUint8(o);
    else if (sz === 2) v = signed ? bin.getInt16(o, true) : bin.getUint16(o, true);
    else v = bin.getUint32(o, true);
    out[k * n + c] = norm !== 1 ? Math.max(-1, v / norm) : v;
  }
  return out;
}
async function decodePng(bytes: Uint8Array): Promise<{ w: number; h: number; data: Uint8ClampedArray }> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const cv: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  const cx = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  cx.drawImage(bmp, 0, 0);
  const d = cx.getImageData(0, 0, bmp.width, bmp.height);
  bmp.close?.();
  return { w: d.width, h: d.height, data: d.data };
}
async function parse(name: string, buf: ArrayBuffer): Promise<FloraFamily> {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb');
  let o = 12, js: Gltf | null = null, bin: DataView | null = null, binOff = 0;
  while (o + 8 <= buf.byteLength) {
    const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
    if (type === 0x4e4f534a) js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, len)));
    else if (type === 0x004e4942) { bin = new DataView(buf, o + 8, len); binOff = o + 8; }
    o += 8 + len;
  }
  if (!js || !bin) throw new Error('glb without json or bin');
  const imgBv = js.bufferViews[js.images[0].bufferView];
  const png = await decodePng(new Uint8Array(buf, binOff + (imgBv.byteOffset ?? 0), imgBv.byteLength));
  const q = js.extras?.posQ ?? 2048, meshes = new Map<string, FamMesh>();
  let variants = 0;
  for (const nd of js.nodes) {
    const pr = js.meshes[nd.mesh].primitives[0], at = pr.attributes, ex = nd.extras ?? { H: 1, R: 0.5, tris: 0 };
    const p3 = read(js, bin, at.POSITION), s = nd.scale?.[0] ?? 1 / q;
    for (let k = 0; k < p3.length; k++) p3[k] *= s;
    const ap = read(js, bin, at._PIVOT);
    for (let k = 0; k < ap.length; k += 4) { ap[k] /= q; ap[k + 1] /= q; ap[k + 2] /= q; }
    const c4 = read(js, bin, at.COLOR_0), col = new Float32Array((c4.length / 4) * 3);
    // painted light (ambient occlusion, a clump's lit top and shaded underside), multiplied straight in
    for (let k = 0, j = 0; k < c4.length; k += 4, j += 3) { col[j] = c4[k]; col[j + 1] = c4[k + 1]; col[j + 2] = c4[k + 2]; }
    const ia = js.accessors[pr.indices], ibv = js.bufferViews[ia.bufferView], ioff = binOff + (ibv.byteOffset ?? 0) + (ia.byteOffset ?? 0);
    const index = ia.componentType === 5125 ? new Uint32Array(buf.slice(ioff, ioff + ia.count * 4)) : new Uint16Array(buf.slice(ioff, ioff + ia.count * 2));
    meshes.set(nd.name, { pos: p3, nrm: read(js, bin, at.NORMAL), uv: read(js, bin, at.TEXCOORD_0), col, aw: read(js, bin, at._WIND), ap, index, H: ex.H, R: ex.R, tris: ex.tris, anchors: (ex.anchors ?? []) as V3[] });
    variants = Math.max(variants, Number(nd.name.slice(1, nd.name.indexOf('_'))) + 1);
  }
  return { name, w: png.w, h: png.h, img: png.data, meshes, variants };
}
export function loadFloraFamily(name: string): Promise<FloraFamily | null> {
  let p = loading.get(name);
  if (p) return p;
  p = fetch(`${BASE}models/v9/flora/${name}.glb`)
    .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
    .then((b) => parse(name, b))
    .then((f) => { ready.set(name, f); for (const fn of listeners) fn(name); return f; })
    .catch((e) => { console.warn('flora family', name, e); ready.set(name, null); return null; });
  loading.set(name, p);
  return p;
}
export function loadFloraFamilies(): Promise<void> { return Promise.all(FLORA_FAMILIES.map(loadFloraFamily)).then(() => undefined); }
// start fetching at once: by the time a world is generated the families are usually in
if (typeof fetch !== 'undefined' && typeof createImageBitmap !== 'undefined') void loadFloraFamilies();

// ------------------------------------------------------------------------------------------------ colours
/** colour roles of the index atlas (tools/blender/flora/flib.py) */
const enum Role { BARK, LEAF, LEAF2, ACC, GLOW, STEM, PALE, ACC2 }
/** bioluminescence: the light end of a master ramp (the shader makes it glow at night) */
const GLOWS: RampName[] = ['glowTeal', 'glowAmber', 'amethyst', 'malachite', 'sapphire'];
const glowRamp = (name: RampName): number[] => { const r = RAMPS[name]; const n = r.length; return [0, 1, 2, 3, 4, 5, 6].map((i) => r[Math.min(n - 1, Math.round(n * 0.35 + (i * (n - 1 - n * 0.35)) / 6))]); };
/** a species' eight role ramps (7 steps each, master palette) */
/** a 7-step ramp moved off steps lighter (+) or darker (-), clamped at its ends */
const shift = (r: number[], off: number) => r.map((_, i) => r[Math.max(0, Math.min(r.length - 1, i + off))]);
export function speciesRamps(sp: PlantSpecies): number[][] {
  // the species' tone: where its leaf colour sits on its ramp (a step darker or lighter than the mid tone)
  const R = (RAMPS as Record<string, readonly number[]>)[Object.keys(RAMPS).find((k) => (RAMPS as Record<string, readonly number[]>)[k].includes(sp.leaf)) ?? ''];
  const tone = R ? Math.max(-1, Math.min(1, R.indexOf(sp.leaf) - 3)) : 0;
  const fol = foliageRamps(sp.leaf).map((r) => shift(r, tone)), acc = rampFor(sp.accent);
  const glow = sp.glowRamp ? glowRamp(sp.glowRamp as RampName) : glowRamp(GLOWS[sp.id % 2]);
  const kin = foliageRamps(sp.accent);
  return [rampFor(sp.trunk), fol[0], fol[1], acc, glow, fol[2] ?? fol[1], rampNamed('bone'), sp.accent2 !== undefined ? rampFor(sp.accent2) : (kin[1] ?? rampNamed('ochre'))];
}
/** how much finer than the Blender drawing a family lands on the flora atlas (Scale2x passes: 2 = four times) */
const HD_PASSES = 2;
/** a uv island of a family's atlas (source texels, a texel of margin round what its triangles touch) */
interface Island { x0: number; y0: number; w: number; h: number }
interface FamHD { islands: Island[]; /** per mesh: each vertex's island */ of: Map<FamMesh, Uint8Array>; /** per Scale2x pass count: the index art's codes (0 empty, else 1 + role * 16 + step * 2 + glow) */ codes: Map<number, Uint8Array> }
const famHD = new WeakMap<FloraFamily, FamHD>();
/** the family's uv islands: the texels its triangles cover (all variants and LODs), grouped into connected parts */
function hdOf(fam: FloraFamily): FamHD {
  let hd = famHD.get(fam);
  if (hd) return hd;
  const W = fam.w, H = fam.h, mask = new Uint8Array(W * H);
  const tx = (u: number) => Math.min(W - 1, Math.max(0, u * W)), ty = (v: number) => Math.min(H - 1, Math.max(0, v * H));
  for (const m of fam.meshes.values()) for (let t = 0; t < m.index.length; t += 3) {
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let k = 0; k < 3; k++) { const j = m.index[t + k]; const x = tx(m.uv[j * 2]), y = ty(m.uv[j * 2 + 1]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.max(0, Math.floor(y0) - 1); y <= Math.min(H - 1, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0) - 1); x <= Math.min(W - 1, Math.ceil(x1)); x++) mask[y * W + x] = 1;
  }
  // connected parts of the covered texels (a vertex shared by two triangles lies in both their boxes: one part)
  const lab = new Int16Array(W * H).fill(-1), islands: Island[] = [], st: number[] = [];
  for (let i0 = 0; i0 < W * H; i0++) {
    if (!mask[i0] || lab[i0] >= 0) continue;
    const id = islands.length; let x0 = W, x1 = 0, y0 = H, y1 = 0;
    lab[i0] = id; st.push(i0);
    while (st.length) {
      const i = st.pop()!, x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (x > 0 && mask[i - 1] && lab[i - 1] < 0) { lab[i - 1] = id; st.push(i - 1); }
      if (x < W - 1 && mask[i + 1] && lab[i + 1] < 0) { lab[i + 1] = id; st.push(i + 1); }
      if (y > 0 && mask[i - W] && lab[i - W] < 0) { lab[i - W] = id; st.push(i - W); }
      if (y < H - 1 && mask[i + W] && lab[i + W] < 0) { lab[i + W] = id; st.push(i + W); }
    }
    islands.push({ x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  const of = new Map<FamMesh, Uint8Array>();
  for (const m of fam.meshes.values()) {
    const n = m.uv.length / 2, a = new Uint8Array(n);
    for (let j = 0; j < n; j++) a[j] = Math.max(0, lab[Math.floor(ty(m.uv[j * 2 + 1])) * W + Math.floor(tx(m.uv[j * 2]))]);
    of.set(m, a);
  }
  const c0 = new Uint8Array(W * H), d = fam.img;
  for (let i = 0; i < W * H; i++) c0[i] = d[i * 4 + 3] < 128 ? 0 : 1 + Math.min(7, d[i * 4 + 1] >> 5) * 16 + Math.min(6, d[i * 4] >> 5) * 2 + (d[i * 4 + 3] > 228 ? 1 : 0);
  hd = { islands, of, codes: new Map([[0, c0]]) };
  famHD.set(fam, hd);
  return hd;
}
/** the index art after p Scale2x passes */
function codesAt(fam: FloraFamily, hd: FamHD, p: number): Uint8Array {
  let c = hd.codes.get(p);
  if (!c) { const prev = codesAt(fam, hd, p - 1), k = 1 << (p - 1); c = scale2x(prev, fam.w * k, fam.h * k); hd.codes.set(p, c); }
  return c;
}
/** the family's islands painted in one species' colours, each placed in the flora atlas (cached per colour set) */
function speciesRects(fam: FloraFamily, ramps: number[][], tex: FloraTex): Rect[] {
  const hd = hdOf(fam), key = `glb|${fam.name}|${ramps.map((r) => r.join('.')).join('|')}`;
  // as fine as the atlas has room for (a crowded biome's last families come out twice, then once as fine)
  let p = HD_PASSES;
  const area = hd.islands.reduce((a, b) => a + b.w * b.h, 0);
  while (p > 0 && !tex.fits(area << (2 * p), Math.max(...hd.islands.map((b) => b.h)) << p)) p--;
  const k = 1 << p, codes = codesAt(fam, hd, p), CW = fam.w * k;
  return hd.islands.map((b, ii) => tex.blit(`${key}|${ii}`, b.w * k, b.h * k, (put) => {
    for (let y = 0; y < b.h * k; y++) for (let x = 0; x < b.w * k; x++) {
      const cd = codes[(b.y0 * k + y) * CW + b.x0 * k + x];
      if (!cd) { put(x, y, 0, 0, 0, 0); continue; }
      const v = cd - 1, c = ramps[v >> 4]?.[(v >> 1) & 7] ?? 0xff00ff;
      // (a vein drawing keeps its mark: 255 on the texels that glow at night, 200 on the rest; floraGL reads it)
      put(x, y, (c >> 16) & 255, (c >> 8) & 255, c & 255, v & 1 ? 255 : 200);
    }
  }));
}

// ------------------------------------------------------------------------------------------------ meshes
const geoCache = new WeakMap<FamMesh, Map<string, PlantGeo>>();
/** variant v (any index: folded onto the family's), LOD lod, in species sp's colours, scaled to height h */
export function glbPlantGeo(fam: FloraFamily, sp: PlantSpecies, v: number, lod: number, tex: FloraTex, h: number): PlantGeo | null {
  const vv = ((v % fam.variants) + fam.variants) % fam.variants;
  const m = fam.meshes.get(`v${vv}_l${lod}`) ?? fam.meshes.get(`v${vv}_l0`);
  if (!m) return null;
  const rects = speciesRects(fam, speciesRamps(sp), tex), hd = hdOf(fam), isl = hd.of.get(m)!;
  const k = h > 0 ? h / Math.max(0.05, m.H) : 1;
  const key = `${rects[0].u0},${rects[0].v0}|${k.toFixed(3)}`;
  let per = geoCache.get(m);
  if (!per) geoCache.set(m, (per = new Map()));
  const hit = per.get(key);
  if (hit) return hit;
  const n = m.pos.length / 3, pos = new Float32Array(m.pos.length), ap = new Float32Array(m.ap), uv = new Float32Array(m.uv.length);
  for (let i = 0; i < m.pos.length; i++) pos[i] = m.pos[i] * k;
  for (let i = 0; i < n; i++) {
    ap[i * 4] *= k; ap[i * 4 + 1] *= k; ap[i * 4 + 2] *= k;
    const b = hd.islands[isl[i]], rc = rects[isl[i]];
    uv[i * 2] = 2 + rc.u0 + ((m.uv[i * 2] * fam.w - b.x0) / b.w) * rc.du; uv[i * 2 + 1] = rc.v0 + ((m.uv[i * 2 + 1] * fam.h - b.y0) / b.h) * rc.dv;
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(m.col, 3));
  g.setAttribute('aW', new THREE.BufferAttribute(m.aw, 4));
  g.setAttribute('aP', new THREE.BufferAttribute(ap, 4));
  g.computeBoundingSphere();
  const pg: PlantGeo = { geo: g, H: m.H * k, R: m.R * k, tris: m.tris, anchors: m.anchors.map((a) => [a[0] * k, a[1] * k, a[2] * k] as V3) };
  per.set(key, pg);
  return pg;
}
