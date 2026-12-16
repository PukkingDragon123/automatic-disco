// BLENDER ICONS (polish 4): the V1 HUD's icons and the tools made in Blender (tools/blender/ui/tools12.py and
// icons12.py: low-poly models, texel-snapped pixel-art materials, one 3/4 key light, a black outline and a dark ink
// line between parts), packed into bl.gen.ts at 64 px (and 32 px for the small HUD set) and decoded synchronously.
//   blKey(name) -> key | null              an icon or tool name ('battery#3|ok', 'claw', 'tool:drill', 'head:bit')
//   blDraw(cv, key, css, dpr)              paint it crisp: the 32 or 64 px sprite at a whole scale; sizes the canvas
//                                          to that multiple (css px = the nearest whole multiple to `css`)
//   blCanvas(key, css) -> canvas           a fresh canvas painted with blDraw
import { BL } from './bl.gen';

const units = new Map<string, HTMLCanvasElement | null>();
function unit(key: string): HTMLCanvasElement | null {
  let u = units.get(key); if (u !== undefined) return u;
  const b = BL[key];
  if (!b || typeof document === 'undefined') { units.set(key, null); return null; }
  const raw = atob(b), d = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) d[i] = raw.charCodeAt(i);
  const S = d[0], n = d[1], pal = d.subarray(2, 2 + n * 3), px = new Uint8ClampedArray(S * S * 4);
  let p = 0;
  for (let i = 2 + n * 3; i + 1 < d.length; i += 2) {
    const cnt = d[i], ix = d[i + 1];
    for (let k = 0; k < cnt && p < S * S; k++, p++) if (ix !== 255) { px[p * 4] = pal[ix * 3]; px[p * 4 + 1] = pal[ix * 3 + 1]; px[p * 4 + 2] = pal[ix * 3 + 2]; px[p * 4 + 3] = 255; }
  }
  u = document.createElement('canvas'); u.width = u.height = S;
  u.getContext('2d')!.putImageData(new ImageData(px, S, S), 0, 0);
  units.set(key, u); return u;
}
/** HUD names that draw with another Blender icon */
const ALIAS: Record<string, string> = { gauge: 'bolt', meal: 'meal', o2: 'o2', close: 'close', compass: 'dock_path', 'head:lens': 'head_lens', 'head:bit': 'head_bit', 'head:claw': 'head_claw', 'head:torch': 'head_torch' };
export function blKey(name: string): string | null {
  const base = String(name ?? '').split('#')[0].split('|')[0].replace(/^tool:/, '');
  const k = ALIAS[base] ?? base;
  return BL[k] ? k : null;
}
/** paint `key` into `cv` at about `css` px, crisp (a whole multiple of the 32 or 64 px sprite) */
export function blDraw(cv: HTMLCanvasElement, key: string, css: number, dpr = Math.max(1, Math.min(3, devicePixelRatio || 1))): HTMLCanvasElement {
  // the largest sprite that fits whole (64, 32 or, for the tiny time-key glyphs, 16 px)
  const want = css * dpr, tiny = want < 24 && BL[key + '@16'], small = want < 48 && BL[key + '@32'];
  const u = unit(tiny ? key + '@16' : small ? key + '@32' : key); if (!u) return cv;
  const S = u.width, k = Math.max(1, Math.round(want / S)), px = S * k;
  if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
  cv.style.width = cv.style.height = px / dpr + 'px'; cv.style.imageRendering = 'pixelated';
  const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false; g.clearRect(0, 0, px, px); g.drawImage(u, 0, 0, px, px);
  cv.dataset.bl = key;
  return cv;
}
export function blCanvas(key: string, css: number, cls = ''): HTMLCanvasElement {
  const cv = document.createElement('canvas'); if (cls) cv.className = cls;
  return blDraw(cv, key, css);
}
