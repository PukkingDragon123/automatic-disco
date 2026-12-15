// Hollow River's environment assets (tools/blender/extant_env, npm run extant:env:build): the ground's photographed
// layers (CC0, Poly Haven) as two texture arrays (albedo; normal + height), a tileable macro noise, the water's ripple,
// caustic and foam maps, the plant atlas (colour + normals) and flora.glb, every plant and prop at three levels of
// detail. Loaded once per page before the valley is built (play.ts awaits loadEnv()); without them the world draws
// with flat colours. Every map is linear-filtered with mipmaps and anisotropy (DESIGN.md 1).
import * as THREE from 'three';
import { ATLAS, GROUND, PIECES, type PieceMeta } from './assets.gen';

export { ATLAS, GROUND, PIECES, type PieceMeta };

const DIR = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'extant/env/';
/** the ground layers, in the arrays' order (assets.gen.ts GROUND) */
export const LAYER = { grass: 0, moss: 1, soil: 2, mud: 3, sand: 4, gravel: 5, litter: 6, outcrop: 7, rock: 8 } as const;
export const NLAYER = 9;

export interface EnvAssets {
  /** ground albedo (sRGB) and detail (rg normal, b height), one layer per ground kind */
  groundA: THREE.DataArrayTexture; groundN: THREE.DataArrayTexture;
  /** macro noise: r brightness, g hue, b patches, a puddles (tileable) */
  macro: THREE.Texture;
  /** water: rg ripple normal, b caustics, a foam (tileable) */
  water: THREE.Texture;
  /** plant atlas: colour + alpha, normals */
  floraC: THREE.Texture; floraN: THREE.Texture;
  /** flora.glb's meshes by name: `${kind}${variant}_${lod}` (position, normal, uv, aTint = rgb tint + a sway/moss) */
  geo: Map<string, THREE.BufferGeometry>;
}

export let envAssets: EnvAssets | null = null;
let pending: Promise<EnvAssets | null> | null = null;

/** load the environment's assets once (every later call shares the same promise); null when they are missing */
export function loadEnv(): Promise<EnvAssets | null> {
  // (?env=0: the plain placeholder world, for before/after comparisons)
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('env') === '0') return Promise.resolve(null);
  pending ??= load().then((a) => (envAssets = a), (e) => { console.warn('[extant] environment assets', e); return null; });
  return pending;
}

async function bitmap(name: string, flipY = false): Promise<ImageBitmap> {
  const r = await fetch(DIR + name);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const o: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (flipY) o.imageOrientation = 'flipY';
  return createImageBitmap(await r.blob(), o);
}
function filtered<T extends THREE.Texture>(t: T, srgb: boolean, aniso = 4): T {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = aniso; t.flipY = false; t.premultiplyAlpha = false;
  t.userData.smooth = true; t.needsUpdate = true;
  return t;
}
/** a texture array from layers stacked top to bottom in one image (texSubImage3D slices a bitmap by height) */
function layers(bmp: ImageBitmap, n: number, srgb: boolean) {
  const t = new THREE.DataArrayTexture(null, bmp.width, bmp.height / n, n);
  (t.image as unknown as { data: unknown }).data = bmp;
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  // (2x anisotropy: the ground is seen from above, and five reads a pixel must stay cheap on software GL)
  return filtered(t, srgb, 2);
}

/** flora.glb: the minimal layout tools/blender/extant_env/glbw.py writes (one primitive per mesh) */
function parseGLB(buf: ArrayBuffer): Map<string, THREE.BufferGeometry> {
  const dv = new DataView(buf), jl = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))) as {
    accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[];
    bufferViews: { byteOffset?: number }[];
    meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
  };
  const bin = 20 + jl + 8, size: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = (i: number) => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = size[a.type], off = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), c = a.count * n;
    const arr = a.componentType === 5126 ? new Float32Array(buf, off, c) : a.componentType === 5121 ? new Uint8Array(buf, off, c)
      : a.componentType === 5123 ? new Uint16Array(buf, off, c) : new Uint32Array(buf, off, c);
    return new THREE.BufferAttribute(arr, n, !!a.normalized);
  };
  const out = new Map<string, THREE.BufferGeometry>();
  for (const m of doc.meshes) {
    const p = m.primitives[0], g = new THREE.BufferGeometry();
    g.setAttribute('position', acc(p.attributes.POSITION));
    g.setAttribute('normal', acc(p.attributes.NORMAL));
    g.setAttribute('uv', acc(p.attributes.TEXCOORD_0));
    g.setAttribute('aTint', acc(p.attributes.COLOR_0));
    g.setIndex(acc(p.indices));
    g.computeBoundingBox(); g.computeBoundingSphere();
    out.set(m.name, g);
  }
  return out;
}

async function load(): Promise<EnvAssets> {
  const glb = fetch(DIR + 'flora.glb').then((r) => { if (!r.ok) throw new Error('flora.glb: ' + r.status); return r.arrayBuffer(); });
  const [ga, gn, mac, wat, fc, fn, gb] = await Promise.all([bitmap('ground_a.webp'), bitmap('ground_n.webp'), bitmap('macro.webp'), bitmap('water.webp'),
    bitmap('flora_c.webp', true), bitmap('flora_n.webp', true), glb]);
  return {
    groundA: layers(ga, NLAYER, true), groundN: layers(gn, NLAYER, false),
    macro: filtered(new THREE.Texture(mac), false, 1), water: filtered(new THREE.Texture(wat), false, 4),
    floraC: filtered(new THREE.Texture(fc), true, 4), floraN: filtered(new THREE.Texture(fn), false, 4),
    geo: parseGLB(gb),
  };
}

/** the geometry of a piece (kind, variant, level of detail), or null when that level is empty */
export function pieceGeo(kind: string, v: number, lod: number): THREE.BufferGeometry | null {
  return envAssets?.geo.get(`${kind}${v}_${lod}`) ?? null;
}
export function pieceMeta(kind: string, v: number): PieceMeta | null {
  return PIECES[kind]?.[v] ?? null;
}
