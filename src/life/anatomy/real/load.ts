// Fetch and unpack a creature .glb (tools/blender/creatures/make.py): the raw vertex arrays, skin and the zone/tone
// paint map as bytes. Cached per species; the first call starts the download.
import { CREATURES } from './creatures.gen';

export interface CreatureSrc {
  name: string;
  P: Float32Array; N: Float32Array; UV: Float32Array; J: Uint16Array; W: Float32Array;
  TV: Uint16Array; REG: Uint8Array; DISP: Float32Array; FLARE: Float32Array | null;
  /** per vertex its optional part's number (types.ts CreatureRec.opts, 1..; 0 always drawn), when the species has any */
  OPT: Uint8Array | null;
  idx: Uint16Array | Uint32Array;
  /** the spare rump's triangles (region 13: drawn only as a splice's extra rumps) */
  spare: Uint32Array;
  /** the paint map (RGBA, row 0 at the top) */
  img: { w: number; h: number; data: Uint8ClampedArray };
}

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const cache = new Map<string, Promise<CreatureSrc | null>>();
const ready = new Map<string, CreatureSrc>();

export const creatureReady = (name: string): CreatureSrc | null => ready.get(name) ?? null;
export const hasCreature = (name: string | undefined): boolean => !!name && !!CREATURES[name];

const CT: Record<number, { a: new (b: ArrayBuffer, o: number, n: number) => ArrayLike<number>; n: number }> = {
  5121: { a: Uint8Array as never, n: 1 }, 5123: { a: Uint16Array as never, n: 2 }, 5125: { a: Uint32Array as never, n: 4 }, 5126: { a: Float32Array as never, n: 4 },
};
const NC: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

interface Gl { accessors: { bufferView: number; componentType: number; count: number; type: string }[]; bufferViews: { byteOffset?: number; byteLength: number }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; images: { bufferView: number }[] }

async function decodePng(bytes: Uint8Array): Promise<CreatureSrc['img']> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/png' });
  // the map's RGB must survive exactly (alpha is 255 everywhere, so no premultiply loss)
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  const cx = (cv as HTMLCanvasElement).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  cx.drawImage(bmp, 0, 0);
  const d = cx.getImageData(0, 0, bmp.width, bmp.height);
  return { w: d.width, h: d.height, data: d.data };
}

export function parseCreature(name: string, buf: ArrayBuffer): Promise<CreatureSrc> {
  const dv = new DataView(buf);
  const jl = dv.getUint32(12, true);
  const js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))) as Gl;
  const binOff = 20 + jl + 8;
  const acc = (i: number) => {
    const a = js.accessors[i], v = js.bufferViews[a.bufferView], t = CT[a.componentType];
    const n = a.count * NC[a.type];
    const off = binOff + (v.byteOffset ?? 0);
    // copy out (the offset may not be aligned for the element size)
    const raw = buf.slice(off, off + n * t.n);
    return new t.a(raw, 0, n);
  };
  const pr = js.meshes[0].primitives[0], at = pr.attributes;
  const iv = js.bufferViews[js.images[0].bufferView];
  const png = new Uint8Array(buf, binOff + (iv.byteOffset ?? 0), iv.byteLength);
  // the spare rump's triangles come out of the drawn index
  const all = acc(pr.indices) as Uint16Array | Uint32Array, reg = acc(at._REG) as Uint8Array;
  const main: number[] = [], spare: number[] = [];
  for (let t = 0; t < all.length; t += 3) (reg[all[t]] === 13 ? spare : main).push(all[t], all[t + 1], all[t + 2]);
  return decodePng(png).then((img) => ({
    name, spare: new Uint32Array(spare),
    P: acc(at.POSITION) as Float32Array, N: acc(at.NORMAL) as Float32Array, UV: acc(at.TEXCOORD_0) as Float32Array,
    J: acc(at.JOINTS_0) as Uint16Array, W: acc(at.WEIGHTS_0) as Float32Array,
    TV: acc(at._TV) as Uint16Array, REG: acc(at._REG) as Uint8Array, DISP: acc(at._DISP) as Float32Array,
    FLARE: at._FLARE !== undefined ? (acc(at._FLARE) as Float32Array) : null,
    OPT: at._OPT !== undefined ? (acc(at._OPT) as Uint8Array) : null,
    idx: (all instanceof Uint16Array ? new Uint16Array(main) : new Uint32Array(main)) as Uint16Array | Uint32Array, img,
  }));
}

export function loadCreature(name: string): Promise<CreatureSrc | null> {
  let p = cache.get(name);
  if (p) return p;
  const rec = CREATURES[name];
  if (!rec) return Promise.resolve(null);
  p = fetch(BASE + rec.file).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
    .then((b) => parseCreature(name, b))
    .then((s) => { ready.set(name, s); return s; })
    .catch((e) => { console.warn('creature', name, e); return null; });
  cache.set(name, p);
  return p;
}

/** start every built species downloading (the game calls this once at boot) */
export function preloadCreatures(): Promise<void> { return Promise.all(Object.keys(CREATURES).map(loadCreature)).then(() => undefined); }
