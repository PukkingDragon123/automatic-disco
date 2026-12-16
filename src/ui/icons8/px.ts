// PIXEL ICONS (V9 4.1): the 32 x 32 Minecraft-item-style sprites made by tools/icons/make.py (px.gen.ts), decoded
// synchronously and drawn only at whole multiples (nearest neighbour; below 32 px the one shrink is smoothed).
//   pxKey(name) -> key | null       an icon name ('item:ore', 'pick', 'cy_saw', 'drill', 'machine:smelter') to its sprite
//   pxCanvas(key, px) -> canvas     px x px device pixels, the sprite at the largest whole scale that fits, centred
//   pxURL(key, natural) -> data URL a PNG `natural` px square (natural a multiple of 32 keeps every pixel square)
import { PX, PX_SIZE } from './px.gen';

const S = PX_SIZE;
const dec = new Map<string, ImageData | null>();
function decode(key: string): ImageData | null {
  let d = dec.get(key); if (d !== undefined) return d;
  const b = PX[key];
  if (!b) { dec.set(key, null); return null; }
  const raw = atob(b), u = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
  const n = u[0], pal = u.subarray(1, 1 + n * 3), px = new Uint8ClampedArray(S * S * 4);
  let p = 0;
  for (let i = 1 + n * 3; i + 1 < u.length; i += 2) {
    const cnt = u[i], ix = u[i + 1];
    for (let k = 0; k < cnt && p < S * S; k++, p++) if (ix !== 255) { px[p * 4] = pal[ix * 3]; px[p * 4 + 1] = pal[ix * 3 + 1]; px[p * 4 + 2] = pal[ix * 3 + 2]; px[p * 4 + 3] = 255; }
  }
  finish(px);
  d = new ImageData(px, S, S); dec.set(key, d);
  return d;
}
/** the hand-painted finish (polish 4): every sprite's inner edge lit warm where it meets the ink or the air on its
 *  upper left, shaded cool on its lower right, so each icon reads as a lit object with the HUD's light */
function finish(px: Uint8ClampedArray) {
  const src = px.slice(), lum = (i: number) => src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11;
  const open = (x: number, y: number) => x < 0 || y < 0 || x >= S || y >= S || src[(y * S + x) * 4 + 3] === 0 || lum((y * S + x) * 4) < 26;
  const mix = (i: number, c: number[], t: number) => { for (let k = 0; k < 3; k++) px[i + k] = Math.round(src[i + k] + (c[k] - src[i + k]) * t); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4; if (src[i + 3] === 0 || lum(i) < 26) continue;
    if (open(x, y - 1) || open(x - 1, y)) mix(i, [255, 240, 208], 0.16);
    else if (open(x, y + 1) || open(x + 1, y)) mix(i, [16, 24, 42], 0.16);
  }
}
/** the sprite key an icon name draws with (null: no sprite, use the studio) */
export function pxKey(name: string): string | null {
  if (PX[name]) return name;
  // machines are asked for by their full key ('machine:smelter'): bare names like 'lift' or 'pump' mean other things
  for (const f of ['hud:', 'item:', 'tool:']) if (PX[f + name]) return f + name;
  return null;
}
export const hasPx = (name: string) => pxKey(name) !== null;
let unit: HTMLCanvasElement | null = null;
function unitOf(key: string): HTMLCanvasElement | null {
  const d = decode(key); if (!d) return null;
  unit ??= document.createElement('canvas'); unit.width = unit.height = S;
  unit.getContext('2d')!.putImageData(d, 0, 0);
  return unit;
}
/** the sprite px x px (device pixels) at the largest whole scale that fits, centred */
export function pxCanvas(key: string, px: number, out?: HTMLCanvasElement): HTMLCanvasElement | null {
  px = Math.max(8, Math.round(px));
  const u = unitOf(key); if (!u) return null;
  const cv = out ?? document.createElement('canvas'); cv.width = cv.height = px;
  const g = cv.getContext('2d')!;
  const k = px >= S ? Math.floor(px / S) : px / S, w = Math.round(S * k), o = Math.floor((px - w) / 2);
  g.imageSmoothingEnabled = k < 1; g.clearRect(0, 0, px, px); g.drawImage(u, o, o, w, w);
  return cv;
}
const urls = new Map<string, string>();
export function pxURL(key: string, natural: number): string | null {
  const n = Math.max(S, Math.round(natural / S) * S), k = key + '|' + n;
  let u = urls.get(k); if (u) return u;
  const cv = pxCanvas(key, n); if (!cv) return null;
  u = cv.toDataURL('image/png'); urls.set(k, u);
  return u;
}
