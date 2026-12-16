// UI KIT · THE INDUSTRIAL PAINTER (V9 4.2). Every kit housing (panel(), frame(), frame8()), item socket (slot()) and
// push key (pkey()) is painted here in 2D from the Blender-rendered plate kit (tools/blender/ui/kit.py →
// public/ui/ind/*.png), at the element's own resolution, never pixelated: 9-sliced worn painted steel (olive, grey,
// safety yellow, charcoal) whose texture repeats seamlessly, content wells sunk behind a machined lip, nameplates and
// data plates lettered in the stencil face, glass lamps, vent slots, hazard trim, knobs, toggles and bolts.
// The spec is the kit's own HousingSpec (machine.ts), so every screen that hangs a housing gets the console look.
//   indReady()                                   the plate kit and the stencil face, loaded (housings repaint then)
//   paintHousing(c, spec, pad, k)                a housing into a canvas of (w + 2 pad) x (h + 2 pad) CSS px at k
//   paintSocket(c, S, state, pad, k)             an item socket: a sunk cup in a charcoal bezel, lit by its state
//   paintKey(c, spec, state, pad, k)             a push key: a painted cap in a dark bezel, with its lamp
import type { HousingSpec, Tone, LampCol, Rect, KeySpec, KeyState, SlotState } from './machine';

const B = (import.meta.env.BASE_URL ?? '/') + 'ui/ind/';
const F = (import.meta.env.BASE_URL ?? '/') + 'fonts/';
/** a plate-kit file's URL (name without .png) */
export const indKitURL = (n: string) => `${B}${n}.png`;

let fontsIn = false;
/** the kit's faces, all pixel faces (the user's rule: every face in the game is pixel art): IND Stencil (labels, Jersey 15),
 *  IND Plate (stamped numbers, Jersey 10), IND Logo (the wordmark, Jersey 25) */
export function installIndFonts() {
  if (fontsIn || typeof document === 'undefined') return; fontsIn = true;
  const s = document.createElement('style'); s.id = 'ind-fonts';
  s.textContent = `
@font-face { font-family: 'IND Stencil'; src: url("${F}jersey15/ow-sub.woff2") format('woff2'); font-display: block; }
@font-face { font-family: 'IND Plate'; src: url("${F}jersey10.woff2") format('woff2'); font-display: block; }
@font-face { font-family: 'IND Logo'; src: url("${F}jersey25/ow-head.woff2") format('woff2'); font-display: block; }`;
  document.head.append(s);
}

// ------------------------------------------------------------------ the kit's images
type PlateK = 'olive' | 'grey' | 'yellow' | 'dark';
const LAMPS = ['green', 'amber', 'red', 'blue'] as const;
const NAMES = ['plate_olive', 'plate_grey', 'plate_yellow', 'plate_dark', 'nameplate', 'hazard', 'knob', 'toggle_on', 'toggle_off', 'screen',
  ...LAMPS.flatMap((c) => [`lamp_${c}_on`, `lamp_${c}_off`])];
const IMG = new Map<string, HTMLImageElement>();
let ready: Promise<void> | null = null, loaded = false;
/** resolves once the plate kit's images and the stencil face are in (painting before that draws nothing) */
export function indReady(): Promise<void> {
  if (ready) return ready;
  if (typeof document === 'undefined') return (ready = Promise.resolve());
  installIndFonts();
  const ims = NAMES.map((n) => new Promise<void>((res) => { const im = new Image(); im.decoding = 'async'; im.onload = im.onerror = () => res(); im.src = indKitURL(n); IMG.set(n, im); }));
  const font = document.fonts?.load ? document.fonts.load("800 14px 'IND Stencil'").then(() => undefined, () => undefined) : Promise.resolve();
  ready = Promise.all([...ims, font]).then(() => { loaded = true; });
  return ready;
}
/** true once indReady() has resolved */
export const indLoaded = () => loaded;
const im = (n: string): HTMLImageElement | null => { const i = IMG.get(n); return i && i.complete && i.naturalWidth > 0 ? i : null; };

/** the painted plate for a kit tone (the old kit's brass, cream and blue are olive, grey and grey steel now) */
const TONE: Record<Tone, PlateK> = { gun: 'grey', steel: 'grey', dark: 'dark', olive: 'olive', cream: 'grey', red: 'dark', yellow: 'yellow', blue: 'olive', teal: 'dark', brass: 'olive' };
const LAMP: Record<LampCol, (typeof LAMPS)[number]> = { green: 'green', amber: 'amber', red: 'red', white: 'amber', teal: 'blue' };
const hex = (n: number) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
/** safety red: the yellow plate's paint turned to flame red (there is no red plate in the kit) */
const RED_F = 'hue-rotate(-48deg) saturate(2.8) brightness(.66) contrast(1.12)';

// ------------------------------------------------------------------ drawing primitives (CSS px; the context is scaled)
/** a 9-slice: corners of b px, edges and centre tiled a whole number of times (the textures repeat seamlessly) */
export function nine(c: CanvasRenderingContext2D, img: HTMLImageElement, S: number, x: number, y: number, w: number, h: number, b: number) {
  const W = img.naturalWidth, H = img.naturalHeight, iw = W - 2 * S, ih = H - 2 * S;
  b = Math.max(1, Math.min(b, w / 2, h / 2));
  const mw = w - 2 * b, mh = h - 2 * b, tw = (iw * b) / S, th = (ih * b) / S;
  const nx = Math.max(1, Math.round(mw / tw)), ny = Math.max(1, Math.round(mh / th)), dx = mw / nx, dy = mh / ny, o = 0.6;
  c.drawImage(img, 0, 0, S, S, x, y, b, b); c.drawImage(img, W - S, 0, S, S, x + w - b, y, b, b);
  c.drawImage(img, 0, H - S, S, S, x, y + h - b, b, b); c.drawImage(img, W - S, H - S, S, S, x + w - b, y + h - b, b, b);
  if (mw > 0.5) for (let i = 0; i < nx; i++) {
    const X = x + b + i * dx, ww = dx + (i < nx - 1 ? o : 0);
    c.drawImage(img, S, 0, iw, S, X, y, ww, b); c.drawImage(img, S, H - S, iw, S, X, y + h - b, ww, b);
  }
  if (mh > 0.5) for (let j = 0; j < ny; j++) {
    const Y = y + b + j * dy, hh = dy + (j < ny - 1 ? o : 0);
    c.drawImage(img, 0, S, S, ih, x, Y, b, hh); c.drawImage(img, W - S, S, S, ih, x + w - b, Y, b, hh);
  }
  if (mw > 0.5 && mh > 0.5) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    c.drawImage(img, S, S, iw, ih, x + b + i * dx, y + b + j * dy, dx + (i < nx - 1 ? o : 0), dy + (j < ny - 1 ? o : 0));
}
/** a painted steel plate of the kit (falls back to a flat charcoal plate until the kit is in) */
function steel(c: CanvasRenderingContext2D, kind: PlateK, x: number, y: number, w: number, h: number, b: number, filter = '') {
  const i = im('plate_' + kind);
  if (!i) { chamfer(c, x, y, w, h, Math.min(6, b / 3)); c.fillStyle = '#2b2f31'; c.fill(); return; }
  if (filter) { c.save(); c.filter = filter; nine(c, i, 40, x, y, w, h, b); c.restore(); } else nine(c, i, 40, x, y, w, h, b);
}
function chamfer(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, begin = true) {
  k = Math.max(0, Math.min(k, w / 2, h / 2));
  if (begin) c.beginPath();
  c.moveTo(x + k, y); c.lineTo(x + w - k, y); c.lineTo(x + w, y + k); c.lineTo(x + w, y + h - k); c.lineTo(x + w - k, y + h);
  c.lineTo(x + k, y + h); c.lineTo(x, y + h - k); c.lineTo(x, y + k); c.closePath();
}
/** a content well: a dark recess with an inner shadow under its top-left lip and a lit bottom-right lip */
function well(c: CanvasRenderingContext2D, r: Rect, cut = 4, lip = 3, screws = false, tint = '#07090a') {
  const { x, y, w, h } = r; if (w < 3 || h < 3) return;
  // the machined lip round the recess: shadowed where it faces the light's away side, lit bottom-right
  const g = c.createLinearGradient(x - lip, y - lip, x + w + lip, y + h + lip);
  g.addColorStop(0, 'rgba(8,10,10,.6)'); g.addColorStop(0.55, 'rgba(36,40,40,.35)'); g.addColorStop(1, 'rgba(226,228,214,.3)');
  chamfer(c, x - lip, y - lip, w + lip * 2, h + lip * 2, cut + lip * 0.6); chamfer(c, x, y, w, h, cut, false);
  c.fillStyle = g; c.fill('evenodd');
  chamfer(c, x, y, w, h, cut); c.fillStyle = tint; c.globalAlpha = 0.93; c.fill(); c.globalAlpha = 1;
  // the inner shadow the top-left lip casts on the floor
  c.save(); chamfer(c, x, y, w, h, cut); c.clip();
  c.shadowColor = 'rgba(0,0,0,.95)'; c.shadowBlur = 6; c.shadowOffsetX = 2; c.shadowOffsetY = 3;
  c.beginPath(); c.rect(x - 40, y - 40, w + 80, h + 80); chamfer(c, x, y, w, h, cut, false);
  c.fillStyle = '#000'; c.fill('evenodd');
  c.restore();
  // the floor's far edge catching the light
  c.fillStyle = 'rgba(255,255,240,.07)'; c.fillRect(x + cut, y + h - 1, w - cut * 2, 1);
  if (screws && w > 30 && h > 24) for (const [sx, sy] of [[x - lip / 2, y - lip / 2], [x + w + lip / 2, y - lip / 2], [x - lip / 2, y + h + lip / 2], [x + w + lip / 2, y + h + lip / 2]]) screw(c, sx, sy, Math.max(1.6, lip * 0.55));
  // the Blender screen (tools/blender/ui/kit.py screen): a chamfered bezel round smoked glass with a soft reflection,
  // stretched (never tiled, so the reflection stays one sweep) over every well big enough to read as a screen
  const sc = im('screen');
  if (sc && w >= 40 && h >= 28) {
    const S = 40, W = sc.naturalWidth, H = sc.naturalHeight, b = Math.min(12, w / 4, h / 4), e = b * 0.55;
    const xs = [0, S, W - S, W], ys = [0, S, H - S, H], X = [x - e, x - e + b, x + w + e - b, x + w + e], Y = [y - e, y - e + b, y + h + e - b, y + h + e];
    c.save(); c.globalAlpha = 0.96;
    for (let jj = 0; jj < 3; jj++) for (let ii = 0; ii < 3; ii++) c.drawImage(sc, xs[ii], ys[jj], xs[ii + 1] - xs[ii], ys[jj + 1] - ys[jj], X[ii], Y[jj], X[ii + 1] - X[ii], Y[jj + 1] - Y[jj]);
    c.restore();
  }
}
/** a slotted screw head */
function screw(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#d9dbd4'); g.addColorStop(0.6, '#7d8380'); g.addColorStop(1, '#2a2e2e');
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = Math.max(0.6, r * 0.28); c.beginPath(); c.moveTo(x - r * 0.7, y + r * 0.35); c.lineTo(x + r * 0.7, y - r * 0.35); c.stroke();
}
/** text in the stencil face, shrunk to fit max px */
function stencil(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, max: number, color: string, align: CanvasTextAlign = 'center', track = 0.08) {
  if (!t) return;
  const cx = c as CanvasRenderingContext2D & { letterSpacing?: string };
  let fs = size;
  for (let i = 0; i < 12; i++) {
    c.font = `800 ${fs}px 'IND Stencil', 'Arial Narrow', sans-serif`; cx.letterSpacing = `${(fs * track).toFixed(2)}px`;
    if (c.measureText(t).width <= max || fs <= 7) break;
    fs -= 0.75;
  }
  c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(0,0,0,.45)'; c.fillText(t, x, y + 1);
  c.fillStyle = color; c.fillText(t, x, y);
  cx.letterSpacing = '0px';
}
/** a label plate: painted (yellow, olive, charcoal) or the embossed aluminium data plate (cream, brass) */
function label(c: CanvasRenderingContext2D, p: Rect & { text: string; ground?: string; tiny?: boolean; sub?: string }) {
  const g = p.ground ?? 'yellow', b = Math.max(3, Math.min(9, p.h * 0.36));
  const alu = g === 'cream' || g === 'brass';
  if (alu) { const i = im('nameplate'); if (i) nine(c, i, 24, p.x, p.y, p.w, p.h, b); }
  else steel(c, g === 'dark' || g === 'gun' ? 'dark' : g === 'olive' ? 'olive' : 'yellow', p.x, p.y, p.w, p.h, b, g === 'red' ? RED_F : '');
  const ink = alu || g === 'yellow' ? '#1b1a16' : g === 'red' ? '#fff1dc' : '#f2b518';
  const fs = p.tiny ? Math.min(10, p.h - 3) : Math.min(15, Math.max(8, p.h * 0.62));
  stencil(c, p.text.toUpperCase(), p.x + p.w / 2, p.y + p.h / 2 + 0.5, fs, p.w - b * 1.6, ink);
}
function lampAt(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: LampCol, on: boolean) {
  const i = im(`lamp_${LAMP[col] ?? 'amber'}_${on ? 'on' : 'off'}`); if (!i) return;
  const s = Math.max(11, r * 2 * 2.3);
  if (on) { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(x, y, 0, x, y, s * 1.1); const rgb = { green: '80,230,100', amber: '255,170,40', red: '255,70,40', blue: '90,170,255' }[LAMP[col] ?? 'amber']; g.addColorStop(0, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - s * 1.1, y - s * 1.1, s * 2.2, s * 2.2); c.restore(); }
  c.drawImage(i, x - s / 2, y - s / 2, s, s);
}
function hazard(c: CanvasRenderingContext2D, r: Rect) {
  const i = im('hazard'); if (!i || r.w < 2 || r.h < 2) return;
  c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
  const tw = (i.naturalWidth * r.h) / i.naturalHeight;
  for (let x = r.x; x < r.x + r.w; x += tw) c.drawImage(i, x, r.y, tw + 0.5, r.h);
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1; c.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
}
function vent(c: CanvasRenderingContext2D, r: Rect) {
  well(c, r, 2, 2);
  const n = Math.max(2, Math.floor((r.w - 4) / 6));
  for (let i = 0; i < n; i++) {
    const x = r.x + 3 + i * ((r.w - 6) / n);
    c.fillStyle = 'rgba(0,0,0,.9)'; c.fillRect(x, r.y + 2, 2.4, r.h - 4);
    c.fillStyle = 'rgba(220,224,210,.18)'; c.fillRect(x + 2.4, r.y + 2, 1, r.h - 4);
  }
}
function seam(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  c.fillStyle = 'rgba(0,0,0,.5)'; if (y0 === y1) c.fillRect(x0, y0, x1 - x0, 1); else c.fillRect(x0, y0, 1, y1 - y0);
  c.fillStyle = 'rgba(255,255,240,.12)'; if (y0 === y1) c.fillRect(x0, y0 + 1, x1 - x0, 1); else c.fillRect(x0 + 1, y0, 1, y1 - y0);
}
function bolt(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath();
  const g = c.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, '#b9bdb6'); g.addColorStop(1, '#3a3f3e');
  c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 0.8; c.stroke();
}

// ------------------------------------------------------------------ housings
/** paint a kit housing into c (a canvas of (w + 2 pad) x (h + 2 pad) CSS px drawn at k device px each) */
export function paintHousing(c: CanvasRenderingContext2D, s: HousingSpec, pad: number, k: number) {
  const W = s.w, H = s.h, kind = TONE[s.tone ?? 'gun'] ?? 'grey';
  const b = Math.max(6, Math.min(20, Math.round(Math.min(W, H) / 4.5)));
  // the plate on its own layer (holes cut through it), dropped onto the canvas with its shadow
  const off = document.createElement('canvas'); off.width = c.canvas.width; off.height = c.canvas.height;
  const o = off.getContext('2d')!; o.setTransform(k, 0, 0, k, pad * k, pad * k); o.imageSmoothingQuality = 'high';
  steel(o, kind, 0, 0, W, H, b, s.tone === 'red' ? 'sepia(.3) hue-rotate(-30deg) saturate(1.6) brightness(.9)' : '');
  for (const w of s.wins ?? []) if (!w.back) { o.save(); o.globalCompositeOperation = 'destination-out'; chamfer(o, w.x, w.y, w.w, w.h, w.cut ?? 6); o.fill(); o.restore(); }
  const inner = b * 0.55;
  for (const y of s.seamsY ?? []) if (y > inner && y < H - inner) seam(o, inner, Math.round(y), W - inner, Math.round(y));
  for (const x of s.seamsX ?? []) if (x > inner && x < W - inner) seam(o, Math.round(x), inner, Math.round(x), H - inner);
  for (const r of s.ribs ?? []) { o.fillStyle = 'rgba(255,255,240,.10)'; o.fillRect(r.x, r.y, r.w, r.h); o.fillStyle = 'rgba(255,255,240,.22)'; o.fillRect(r.x, r.y, r.w, 1); o.fillStyle = 'rgba(0,0,0,.45)'; o.fillRect(r.x, r.y + r.h - 1, r.w, 1); }
  for (const r of [...(s.hazards ?? []), ...(s.hazPaint ?? [])]) hazard(o, r);
  for (const r of s.wells ?? []) well(o, r, 3, 2);
  for (const w of s.wins ?? []) {
    if (w.back) well(o, w, w.cut ?? 5, Math.min(4, w.lip ?? 3), !!w.screws, w.lipTone === 'brass' ? '#0a0b09' : '#07090a');
    else { // a hole: only its lip, round the content showing through
      const lip = Math.min(5, w.lip ?? 4);
      o.save(); chamfer(o, w.x - lip, w.y - lip, w.w + lip * 2, w.h + lip * 2, (w.cut ?? 6) + lip * 0.6); chamfer(o, w.x, w.y, w.w, w.h, w.cut ?? 6, false);
      const g = o.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h); g.addColorStop(0, 'rgba(8,10,10,.7)'); g.addColorStop(1, 'rgba(210,214,200,.3)');
      o.fillStyle = g; o.fill('evenodd'); o.restore();
      if (w.screws) for (const [sx, sy] of [[w.x - lip / 2, w.y - lip / 2], [w.x + w.w + lip / 2, w.y - lip / 2], [w.x - lip / 2, w.y + w.h + lip / 2], [w.x + w.w + lip / 2, w.y + w.h + lip / 2]]) screw(o, sx, sy, Math.max(1.6, lip * 0.5));
    }
  }
  for (const v of s.vents ?? []) vent(o, v);
  for (const h of s.handles ?? []) { // a bent steel grab handle on two blocks
    const x = h.x - 3; o.fillStyle = '#1d2122'; o.fillRect(x - 1, h.y0 - 4, 8, 8); o.fillRect(x - 1, h.y1 - 4, 8, 8);
    const g = o.createLinearGradient(x, 0, x + 6, 0); g.addColorStop(0, '#d0d3cc'); g.addColorStop(0.5, '#8a908c'); g.addColorStop(1, '#30353a');
    o.fillStyle = g; o.fillRect(x, h.y0, 6, h.y1 - h.y0);
  }
  for (const [x, y] of s.bolts ?? []) bolt(o, x, y, 3.2);
  for (const g of s.glands ?? []) bolt(o, g.x, Math.min(g.y, H - 5), 3.4);
  for (const st of s.stencils ?? []) {
    o.save(); o.globalAlpha = st.alpha ?? 0.8;
    stencil(o, st.text.toUpperCase(), st.x, st.y, st.tiny ? 9 : 12, W, hex(st.color ?? 0xd8c060), st.align === 'right' ? 'right' : st.align === 'center' ? 'center' : 'left', 0.14);
    o.restore();
  }
  for (const p of s.plates ?? []) label(o, p);
  for (const kb of s.knobs ?? []) { const i = im('knob'); if (!i) continue; const r = Math.max(5, (kb.r ?? 4) * 1.9); o.save(); o.translate(kb.x, kb.y); o.rotate(kb.a ?? 0); o.drawImage(i, -r, -r, r * 2, r * 2); o.restore(); }
  for (const t of s.toggles ?? []) { const i = im(t.on ? 'toggle_on' : 'toggle_off'); if (i) o.drawImage(i, t.x - 5, t.y - 7, 10, 14); }
  for (const l of s.lamps ?? []) lampAt(o, l.x, l.y, l.r ?? 3, l.col, !!l.on);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 7 * k; c.shadowOffsetX = 3 * k; c.shadowOffsetY = 4 * k;
  c.drawImage(off, 0, 0);
  c.restore();
}

// ------------------------------------------------------------------ item sockets
/** an item socket S x S (its canvas is S + 2 pad square): a charcoal bezel round a sunk cup; hot glows amber,
 *  picked wears a safety-yellow ring, locked is dimmed behind a red lamp */
export function paintSocket(c: CanvasRenderingContext2D, S: number, st: SlotState, pad: number, k: number) {
  c.save(); c.setTransform(k, 0, 0, k, pad * k, pad * k);
  c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 4; c.shadowOffsetX = 2; c.shadowOffsetY = 3;
  steel(c, st === 3 ? 'yellow' : 'dark', 0, 0, S, S, Math.max(6, Math.min(12, S / 4.5)));
  c.shadowColor = 'transparent';
  const lip = Math.max(5, Math.round(S * 0.12));
  well(c, { x: lip, y: lip, w: S - lip * 2, h: S - lip * 2 }, 3, 1.5, false, st === 1 || st === 3 ? '#121517' : '#07090a');
  if (st === 2 || st === 3) {
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.5);
    g.addColorStop(0, st === 2 ? 'rgba(255,170,40,.32)' : 'rgba(242,181,24,.22)'); g.addColorStop(1, 'rgba(255,170,40,0)');
    c.fillStyle = g; c.fillRect(lip, lip, S - lip * 2, S - lip * 2);
  }
  if (st === 4) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(lip, lip, S - lip * 2, S - lip * 2); lampAt(c, S - lip * 0.9, lip * 0.9, 2.4, 'red', true); }
  c.restore();
}

// ------------------------------------------------------------------ push keys
const CAP: Record<Tone, PlateK | 'alu'> = { cream: 'alu', yellow: 'yellow', olive: 'olive', dark: 'grey', gun: 'grey', steel: 'grey', red: 'yellow', blue: 'grey', teal: 'grey', brass: 'alu' };
/** the cap's paint for a key tone (the legend's ink follows it: dark on yellow and aluminium, cream on steel and red) */
export const keyInk = (t: Tone) => (t !== 'red' && (CAP[t] === 'alu' || CAP[t] === 'yellow') ? 'dark' : 'light');
/** a push key w x h (its canvas is w + 2 pad by h + 2 pad): a painted cap in a dark bezel; down sinks and darkens it,
 *  latched keeps it half in with its lamp lit, hot lifts its paint, disabled greys it */
export function paintKey(c: CanvasRenderingContext2D, s: KeySpec, st: KeyState, pad: number, k: number, lamp?: { x: number; y: number; r: number }) {
  const { w, h } = s, tone = s.tone ?? 'cream', cap = CAP[tone] ?? 'alu';
  c.save(); c.setTransform(k, 0, 0, k, pad * k, pad * k);
  // the bezel: a dark recess the cap sits in
  c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 3; c.shadowOffsetX = 1; c.shadowOffsetY = 2;
  chamfer(c, 0, 0, w, h, 3); c.fillStyle = '#0c0e0f'; c.fill();
  c.shadowColor = 'transparent';
  c.fillStyle = 'rgba(255,255,240,.14)'; c.fillRect(3, h - 1, w - 6, 1);
  const dy = st === 2 ? 1.5 : st === 3 ? 0.8 : 0, m = 2;
  const f = st === 4 ? 'grayscale(.7) brightness(.5)' : st === 2 ? 'brightness(.8)' : st === 1 ? 'brightness(1.1)' : st === 3 ? 'brightness(.95)' : '';
  const filter = tone === 'red' ? `${RED_F} ${f}` : f;
  const b = Math.max(3, Math.min(8, h * 0.3));
  if (cap === 'alu') { const i = im('nameplate'); if (i) { c.save(); if (filter) c.filter = filter; nine(c, i, 24, m, m + dy, w - m * 2, h - m * 2 - 1, b); c.restore(); } }
  else steel(c, cap, m, m + dy, w - m * 2, h - m * 2 - 1, b, filter);
  if (s.hazard) hazard(c, { x: m + b, y: h - m - 5 + dy, w: w - m * 2 - b * 2, h: 3 });
  // the cap's top edge catches the light unless it is pressed in
  if (st !== 2) { c.fillStyle = 'rgba(255,255,240,.16)'; c.fillRect(m + b * 0.6, m + dy, w - m * 2 - b * 1.2, 1); }
  if (s.lamp && lamp) lampAt(c, lamp.x, lamp.y + dy, lamp.r, s.lamp, st === 3);
  c.restore();
}

// ------------------------------------------------------------------ slider parts
/** a slider's channel w x h: a charcoal plate with the LED channel sunk in it at (9, 8, w - 18, h - 16) */
export function paintTrack(c: CanvasRenderingContext2D, w: number, h: number, pad: number, k: number) {
  c.save(); c.setTransform(k, 0, 0, k, pad * k, pad * k);
  c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 4; c.shadowOffsetX = 1; c.shadowOffsetY = 3;
  steel(c, 'dark', 0, 0, w, h, Math.min(9, h / 3));
  c.shadowColor = 'transparent';
  well(c, { x: 9, y: 8, w: w - 18, h: h - 16 }, 2, 2, false, '#050607');
  c.restore();
}
/** a slider's riding knob w x h: a safety-yellow steel cap with grip grooves and a black index line */
export function paintSliderKnob(c: CanvasRenderingContext2D, w: number, h: number, pad: number, k: number) {
  c.save(); c.setTransform(k, 0, 0, k, pad * k, pad * k);
  c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 4; c.shadowOffsetX = 1; c.shadowOffsetY = 3;
  steel(c, 'yellow', 0, 0, w, h, Math.min(5, w / 3));
  c.shadowColor = 'transparent';
  for (const y of [h * 0.22, h * 0.78]) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(3, y - 1, w - 6, 1); c.fillStyle = 'rgba(255,250,230,.3)'; c.fillRect(3, y, w - 6, 1); }
  c.fillStyle = '#141414'; c.fillRect(w / 2 - 1, h * 0.3, 2, h * 0.4);
  c.restore();
}

// ------------------------------------------------------------------ small parts as images (tabs, chips, trays)
const URLS = new Map<string, string>();
/** a small control key w x h CSS px as an image drawn s device px per CSS px: a steel cap (lifted when hovered,
 *  safety yellow when latched) with a mark (rows of '#') stamped into it, cream on steel, black on yellow */
export function ctlKeyURL(w: number, h: number, state: 0 | 1 | 2, mark?: string[], s = 2): string {
  const key = `${w}x${h}|${state}|${mark?.join('/') ?? ''}|${s}|${loaded}`;
  let u = URLS.get(key); if (u) return u;
  const cv = document.createElement('canvas'); cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  const c = cv.getContext('2d')!;
  paintKey(c, { w, h, tone: state === 2 ? 'yellow' : 'steel' }, state === 2 ? 3 : state === 1 ? 1 : 0, 0, s);
  if (mark?.length) {
    const gw = Math.max(...mark.map((r) => r.length)), gh = mark.length, dy = state === 2 ? 0.8 : 0;
    const n = Math.max(1, Math.floor(Math.min((w - 7) / gw, (h - 8) / gh))), U = Math.max(1, Math.round(n * s));
    const ox = Math.round((cv.width - gw * U) / 2), oy = Math.round(((h - 1 + dy * 2) * s - gh * U) / 2);
    const ink = state === 2 ? '#1b1a16' : state === 1 ? '#fff6dc' : '#e3dcc4';
    for (const [col, ddy] of [[state === 2 ? 'rgba(255,240,170,.45)' : 'rgba(0,0,0,.7)', Math.max(1, Math.round(s * 0.6))], [ink, 0]] as [string, number][]) {
      c.fillStyle = col;
      mark.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') c.fillRect(ox + x * U, oy + y * U + ddy, U, U); });
    }
  }
  u = cv.toDataURL('image/png'); URLS.set(key, u);
  return u;
}
/** an item tray cols x rows of cell CSS px pockets (its canvas is (cols cell + 2 m) by (rows cell + 2 m) at k): a
 *  charcoal steel tray standing on the housing, each cell a pocket sunk into it */
export function paintTray(c: CanvasRenderingContext2D, cols: number, rows: number, cell: number, m: number, k: number) {
  const W = cols * cell, H = rows * cell;
  c.save(); c.setTransform(k, 0, 0, k, m * k, m * k);
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 5; c.shadowOffsetX = 1; c.shadowOffsetY = 2;
  steel(c, 'dark', -m + 1, -m + 1, W + m * 2 - 2, H + m * 2 - 2, Math.min(14, cell / 2.6));
  c.shadowColor = 'transparent';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) well(c, { x: x * cell + 3, y: y * cell + 3, w: cell - 6, h: cell - 6 }, 3, 1.5, false, '#08090a');
  c.restore();
}
