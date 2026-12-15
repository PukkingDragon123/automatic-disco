// DECO · the deco atlas: every Poly Haven deco model's own pixel texture and every picture (posters, photos, charts)
// packed into one nearest-filtered texture at runtime, so all of them draw with one material (ph.ts remaps their uvs
// into their rect: aAtlas = u0, v0, du, dv, row 0 at the top as in the material library's atlas).
//   decoAtlas()                          the shared DecoAtlas (2048 x 2048)
//   A.put(key, src, w, h) -> rect | null  copy an image (ImageBitmap / HTMLImageElement / canvas) in, once per key
//   A.material                           the Lambert + gbuf material sampling it (lp/index.ts atlasMaterial, clamped)
import * as THREE from 'three';
import { atlasMaterial } from './lp/index';

export interface DecoRect { u0: number; v0: number; du: number; dv: number; w: number; h: number }

export class DecoAtlas {
  readonly size = 2048;
  readonly data: Uint8Array;
  readonly texture: THREE.DataTexture;
  readonly material: THREE.MeshLambertMaterial;
  private rects = new Map<string, DecoRect>();
  private shelves: { y: number; h: number; x: number }[] = [];
  private nextY = 0;
  private cv: HTMLCanvasElement | null = null;
  constructor() {
    this.data = new Uint8Array(this.size * this.size * 4);
    const t = new THREE.DataTexture(this.data, this.size, this.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.texture = t;
    this.material = atlasMaterial(t, this.size, true);
    // the pictures' clear pixels (a scorch's ragged edge) are cut out
    this.material.alphaTest = 0.5;
  }
  get(key: string) { return this.rects.get(key) ?? null; }
  private alloc(w: number, h: number): [number, number] | null {
    const pw = w + 2, ph = h + 2;
    for (const s of this.shelves) if (ph <= s.h && ph >= s.h * 0.5 && s.x + pw <= this.size) { const x = s.x; s.x += pw; return [x + 1, s.y + 1]; }
    if (this.nextY + ph > this.size) return null;
    const s = { y: this.nextY, h: ph, x: pw };
    this.shelves.push(s); this.nextY += ph;
    return [1, s.y + 1];
  }
  /** copy an image in (its top row first) with a 1 px replicated gutter; null when the atlas is full */
  put(key: string, src: CanvasImageSource, w: number, h: number): DecoRect | null {
    const hit = this.rects.get(key);
    if (hit) return hit;
    const at = this.alloc(w, h);
    if (!at) { console.warn('deco atlas full', key); return null; }
    this.cv ??= document.createElement('canvas');
    const cv = this.cv; cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true })!;
    cx.imageSmoothingEnabled = false;
    cx.clearRect(0, 0, w, h);
    cx.drawImage(src, 0, 0, w, h);
    const px = cx.getImageData(0, 0, w, h).data;
    const S = this.size, D = this.data, [x, y] = at;
    for (let j = -1; j <= h; j++) {
      const sj = Math.min(h - 1, Math.max(0, j));
      for (let i = -1; i <= w; i++) {
        const si = Math.min(w - 1, Math.max(0, i)), o = ((y + j) * S + x + i) * 4, q = (sj * w + si) * 4;
        D[o] = px[q]; D[o + 1] = px[q + 1]; D[o + 2] = px[q + 2]; D[o + 3] = px[q + 3];
      }
    }
    this.texture.needsUpdate = true;
    const r = { u0: x / S, v0: y / S, du: w / S, dv: h / S, w, h };
    this.rects.set(key, r);
    return r;
  }
}

let A: DecoAtlas | null = null;
export const decoAtlas = () => (A ??= new DecoAtlas());
