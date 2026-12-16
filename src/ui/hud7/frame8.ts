// HUD v8 · THE FRAME LANGUAGE. Every HUD element sits on the same crafted backing: a kit machine housing (machine.ts,
// library materials, bevel, rail, bolts, rivets, wear) with the same corner cut (8 px), the same 8 px spacing grid and
// the same type scale. The housing follows the DOM: children marked `data-w8` become sunk WELLS in the housing at their
// exact place (a dark recess behind a lit lip; `data-w8="win"` adds screws, `"glass"` a deeper bezel), `data-p8="TEXT"`
// prints a nameplate there, `data-v8` a louvred vent, `data-r8` a raised rib. So a panel's wells, plates and vents
// always sit under the content they hold, whatever its layout.
//   const f = frame8(el, { tone: 'gun', plate: 'SURVEY', lamps: ['green', 'amber'] }); f.lamp(0, true); f.repaint()
//   TYPE (OW Text, Pixeloid Sans: 18 px, twice its 9 px grid): T8.title (hero numbers), .k8-label (18 amber caps), .k8-val (18
//   cream), .k8-cap (18 dim caption), units after values (.k8-unit). Arrows: deltaArrow(dir).
import { frame, type Frame } from '../kit/panel';
import { bitMeasure } from '../kit/bitfont';
import type { HousingSpec, LampCol, Tone, Rect } from '../kit/machine';
import { settings } from '../../settings';

/** the HUD's scale: whole steps so the pixel art stays crisp (2x from 2560 x 1440 up: the 1280 x 720 layout drawn
 *  twice as large); the player's UI SCALE setting overrides (1.5 = 75%, 2 = 100%, 2.5 = 125%, 3 = 150%, 4 = 200%) */
export function hudZoom(): number {
  const s = settings.uiScale;
  if (s) return Math.max(0.75, s / 2);
  return innerWidth >= 2400 && innerHeight >= 1300 ? 2 : 1;
}
/** the viewport in the HUD's own (zoomed) CSS px */
export const vwz = () => innerWidth / hudZoom();
export const vhz = () => innerHeight / hudZoom();
/** the big layout (1080p class screens): larger bays, cells and turret */
export const bigHud = () => vwz() >= 1700 && vhz() >= 950;

export const CUT8 = 8;
export interface Frame8Opts {
  tone?: Tone; seed?: number; cut?: number;
  /** a printed nameplate in the hood (top left); a list is its wordings longest first, the first that fits is printed */
  plate?: string | string[]; plateGround?: 'yellow' | 'brass' | 'cream' | 'dark';
  /** lamps along the hood (top right) */
  lamps?: LampCol[];
  /** hood height for the plate and lamps (0: none) */
  hood?: number;
  guards?: boolean; hazard?: Rect | null; stencil?: string; glands?: number; rivets?: boolean; wear?: number; depth?: number;
  /** extra spec on top (anything machine.ts housing() takes) */
  extra?: (s: HousingSpec, w: number, h: number) => void;
  pad?: number;
}
/** a child's box relative to the frame element, in layout px (unaffected by transforms or zoom) */
export function relBox(c: HTMLElement, root: HTMLElement): Rect | null {
  let x = 0, y = 0, e: HTMLElement | null = c;
  while (e && e !== root) { x += e.offsetLeft; y += e.offsetTop; const p = e.offsetParent as HTMLElement | null; if (!p) return null; if (p !== root && !root.contains(p)) return null; e = p; }
  if (e !== root) return null;
  const w = c.offsetWidth, h = c.offsetHeight; if (w < 2 || h < 2) return null;
  return { x, y, w, h };
}
/** the first of a plate's wordings whose text fits `max` px, else the last cut short with an ellipsis (never clipped) */
function fitPlate(p: string | string[], max: number): string {
  const all = typeof p === 'string' ? [p] : p;
  for (const t of all) if (bitMeasure(t) <= max) return t;
  let t = all[all.length - 1] ?? '';
  while (t.length > 1 && bitMeasure(t + '…') > max) t = t.slice(0, -1).trimEnd();
  return t + '…';
}
export function spec8(el: HTMLElement, w: number, h: number, o: Frame8Opts): HousingSpec {
  const cut = o.cut ?? CUT8, seed = o.seed ?? 17, hood = o.hood ?? (o.plate || o.lamps?.length ? 28 : 0);
  const s: HousingSpec = { w, h, seed, tone: o.tone ?? 'gun', depth: o.depth ?? 8, cut, wear: o.wear, guards: o.guards ?? (w > 200 && h > 110), rivets: o.rivets, plates: [], lamps: [], vents: [], glands: [], hazards: [], stencils: [], wins: [], seamsY: [], seamsX: [], ribs: [], handles: [] };
  if (hood) s.seamsY!.push(hood);
  if (o.plate && hood >= 20) {
    const max = Math.round(w * 0.7), text = fitPlate(o.plate, max - 22);
    const ph = Math.min(20, hood - 8), pw = Math.min(bitMeasure(text) + 22, max);
    s.plates!.push({ x: cut + 8, y: Math.round((hood - ph) / 2), w: pw, h: ph, text, ground: o.plateGround ?? 'yellow' });
  }
  (o.lamps ?? []).forEach((c, i) => s.lamps!.push({ x: w - cut - 12 - i * 13, y: Math.round(hood / 2), r: 3, col: c, on: i === 0 }));
  if (o.hazard) s.hazards!.push(o.hazard);
  if (o.stencil) s.stencils!.push({ text: o.stencil, x: w - cut - 12, y: h - 7, align: 'right', tiny: true, color: 0xd8c060, alpha: 0.7 });
  const cab = [0x1a1a18, 0xc8a020, 0x2a3440, 0x7a1810];
  for (let i = 0; i < (o.glands ?? 0); i++) s.glands!.push({ x: Math.round(w * (0.3 + i * 0.22)), y: h - 4, col: cab[(i + seed) % cab.length], drop: 8 + ((seed + i * 7) % 9) });
  // the DOM's own wells, plates, vents and ribs
  for (const c of el.querySelectorAll<HTMLElement>('[data-w8]')) {
    if (c.offsetParent === null) continue;
    const r = relBox(c, el); if (!r) continue;
    const k = c.dataset.w8;
    s.wins!.push({ ...r, back: true, cut: k === 'glass' ? 6 : 4, lip: k === 'win' || k === 'glass' ? 4 : 3, lipTone: k === 'brass' ? 'brass' : 'dark', screws: k === 'win' || k === 'glass' });
  }
  for (const c of el.querySelectorAll<HTMLElement>('[data-p8]')) { const r = relBox(c, el); if (r) s.plates!.push({ ...r, text: c.dataset.p8 ?? '', ground: (c.dataset.g8 as 'yellow') ?? 'yellow', tiny: c.dataset.tiny === '1' }); }
  for (const c of el.querySelectorAll<HTMLElement>('[data-v8]')) { const r = relBox(c, el); if (r) s.vents!.push(r); }
  for (const c of el.querySelectorAll<HTMLElement>('[data-r8]')) { const r = relBox(c, el); if (r) s.ribs!.push(r); }
  for (const c of el.querySelectorAll<HTMLElement>('[data-s8]')) { const r = relBox(c, el); if (r) s.seamsX!.push(r.x + Math.round(r.w / 2)); }
  o.extra?.(s, w, h);
  return s;
}
export interface Frame8 extends Frame { el: HTMLElement }
/** hang the HUD's housing on an element (it repaints when the element resizes; call repaint() after a layout change inside) */
export function frame8(el: HTMLElement, o: Frame8Opts = {}): Frame8 {
  installFrame8CSS();
  el.classList.add('f8');
  const f = frame(el, (w, h) => spec8(el, w, h, o), { pad: o.pad ?? 12 });
  return Object.assign(f, { el });
}

/** a small pixel arrow for a trend: 1 up (green), -1 down (red), 0 steady (a dim bar); `bad` flips the colours */
const arrowCache = new Map<string, string>();
export function arrowURL(dir: number, good = dir >= 0): string {
  const key = dir + '|' + good; const hit = arrowCache.get(key); if (hit) return hit;
  const cv = document.createElement('canvas'); cv.width = 9; cv.height = 8; const g = cv.getContext('2d')!;
  const col = dir === 0 ? ['#7a8478', '#b8c0b0'] : good ? ['#2e8a3a', '#8cf07a'] : ['#9a2a1a', '#ff7a5a'];
  const rows = dir > 0 ? ['....#....', '...###...', '..#####..', '.#######.', '...###...', '...###...'] : dir < 0 ? ['...###...', '...###...', '.#######.', '..#####..', '...###...', '....#....'] : ['.........', '.........', '.#######.', '.#######.', '.........', '.........'];
  // ink outline, then the body lit on its upper rows
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '#') return; g.fillStyle = '#08090c'; g.fillRect(x - 1, y, 3, 3); }));
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '#') return; g.fillStyle = y < 3 ? col[1] : col[0]; g.fillRect(x, y + 1, 1, 1); }));
  const u = cv.toDataURL(); arrowCache.set(key, u); return u;
}
export function deltaArrow(dir: number, good = dir >= 0): HTMLImageElement { const im = document.createElement('img'); im.className = 'k8-arrow'; im.src = arrowURL(dir, good); im.alt = dir > 0 ? 'rising' : dir < 0 ? 'falling' : 'steady'; return im; }
export function setArrow(im: HTMLImageElement, dir: number, good = dir >= 0) { const u = arrowURL(dir, good); if (im.src !== u) im.src = u; im.alt = dir > 0 ? 'rising' : dir < 0 ? 'falling' : 'steady'; }

let css = false;
export function installFrame8CSS() {
  if (css) return; css = true;
  const s = document.createElement('style'); s.id = 'k8-frame-css';
  s.textContent = `
:root { --k8-label: #e0b052; --k8-val: #f4eed8; --k8-cap: #a8ae9c; --k8-good: #a2d88a; --k8-warn: #ffc860; --k8-bad: #ff8a6a; --k8-gap: 8px; }
.f8 { box-sizing: border-box; }
.f8 > *:not(.kp-cv) { position: relative; z-index: 1; }
.k8-label, .k8-val, .k8-cap, .k8-unit { font-family: 'OW Text', monospace; font-size: 18px; line-height: 20px; white-space: nowrap; -webkit-font-smoothing: none; }
.k8-label { color: var(--k8-label); letter-spacing: .04em; text-transform: uppercase; }
.k8-val { color: var(--k8-val); }
.k8-cap { color: var(--k8-cap); }
.k8-unit { color: var(--k8-cap); margin-left: 4px; }
.k8-arrow { width: 18px; height: 16px; image-rendering: pixelated; display: inline-block; vertical-align: -2px; flex: none; }
.k8-good { color: var(--k8-good) !important; } .k8-warn { color: var(--k8-warn) !important; } .k8-bad { color: var(--k8-bad) !important; }
@keyframes k8-led { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
@keyframes k8-throb { 0%, 100% { box-shadow: inset 0 0 0 1px rgba(255,90,60,.0), 0 0 0 rgba(255,90,60,0); } 50% { box-shadow: inset 0 0 0 1px rgba(255,90,60,.65), 0 0 10px rgba(255,90,60,.45); } }
@keyframes k8-warnth { 0%, 100% { box-shadow: inset 0 0 0 1px rgba(255,190,80,0); } 50% { box-shadow: inset 0 0 0 1px rgba(255,190,80,.55), 0 0 8px rgba(255,190,80,.3); } }
`;
  document.head.append(s);
}
