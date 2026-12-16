// RENDERED ICONS (polish 3): every icon is its 3D model rendered in Cycles (tools/icons/make.py: the game's own model or
// a Blender-built one, one 3/4 key light, contact AO, a black ink outline) and packed at 128, 64 and 32 px into
// public/icons/r3d/atlas<level>.webp (16 per row, the cell order in r3d.gen.ts). The atlases load when this module is
// first imported (`pxReady`, awaited before the game's screens are built); a canvas asked for before they arrive is
// drawn the moment they do. A size is drawn from the smallest level at least that big, smoothed (never pixelated).
//   pxKey(name) -> key | null       an icon name ('item:ore', 'pick', 'cy_saw', 'drill', 'machine:smelter') to its icon
//   pxCanvas(key, px) -> canvas     px x px device pixels
//   pxURL(key, natural) -> data URL a PNG `natural` CSS px square, its pixels at the device's resolution (null until ready)
import { R3D_COLS, R3D_KEYS, R3D_LEVELS } from './r3d.gen';

const IDX = new Map<string, number>(R3D_KEYS.map((k, i) => [k, i]));
const BASE = (import.meta.env.BASE_URL ?? '/') + 'icons/r3d/';
const sheets = new Map<number, HTMLImageElement>();
const waiting: [HTMLCanvasElement, number, number][] = [];
let ready = false;
/** the icon atlases, loaded (a level that fails to load is left out; the others stand in) */
export const pxReady: Promise<void> = typeof Image === 'undefined' ? Promise.resolve() : Promise.all(R3D_LEVELS.map((lv) => new Promise<void>((res) => {
  const im = new Image(); im.decoding = 'async';
  im.onload = () => { sheets.set(lv, im); res(); }; im.onerror = () => { console.warn('icon atlas', lv, 'did not load'); res(); };
  im.src = `${BASE}atlas${lv}.webp`;
}))).then(() => { ready = true; for (const [cv, i, px] of waiting.splice(0)) draw(cv, i, px); });

/** the icon key an icon name draws with (null: no icon, use the studio) */
export function pxKey(name: string): string | null {
  if (IDX.has(name)) return name;
  // machines are asked for by their full key ('machine:smelter'): bare names like 'lift' or 'pump' mean other things
  for (const f of ['hud:', 'item:', 'tool:']) if (IDX.has(f + name)) return f + name;
  return null;
}
export const hasPx = (name: string) => pxKey(name) !== null;

function draw(cv: HTMLCanvasElement, i: number, px: number): boolean {
  const want = R3D_LEVELS.find((l) => l >= px) ?? R3D_LEVELS[R3D_LEVELS.length - 1];
  const lv = sheets.has(want) ? want : [...sheets.keys()].sort((a, b) => b - a)[0];
  const im = lv ? sheets.get(lv) : undefined; if (!im || !lv) return false;
  const g = cv.getContext('2d')!; g.clearRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(im, (i % R3D_COLS) * lv, Math.floor(i / R3D_COLS) * lv, lv, lv, 0, 0, px, px);
  return true;
}
/** the icon px x px (device pixels); drawn when the atlases arrive if they have not yet */
export function pxCanvas(key: string, px: number, out?: HTMLCanvasElement): HTMLCanvasElement | null {
  px = Math.max(8, Math.round(px));
  const i = IDX.get(key); if (i === undefined) return null;
  const cv = out ?? document.createElement('canvas'); cv.width = cv.height = px;
  if (!draw(cv, i, px)) waiting.push([cv, i, px]);
  return cv;
}
const urls = new Map<string, string>();
/** an <img>-ready URL: an SVG `natural` CSS px square holding the icon at the device's resolution (null until ready) */
export function pxURL(key: string, natural: number): string | null {
  const dpr = Math.min(3, Math.max(1, Math.round((globalThis.devicePixelRatio || 1) * 2) / 2));
  const n = Math.max(8, Math.round(natural)), d = Math.round(n * dpr), k = key + '|' + n + '|' + d;
  let u = urls.get(k); if (u) return u;
  if (!ready) return null;
  const cv = pxCanvas(key, d); if (!cv) return null;
  const png = cv.toDataURL('image/png');
  u = 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n}" height="${n}" viewBox="0 0 ${d} ${d}"><image width="${d}" height="${d}" xlink:href="${png}" href="${png}"/></svg>`);
  urls.set(k, u);
  return u;
}
