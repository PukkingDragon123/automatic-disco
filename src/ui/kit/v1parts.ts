// UI KIT · V1 PARTS (polish 5). The V1 UI's frames, bezels and controls are Blender models (tools/blender/ui_v1/parts.py)
// rendered as pixel sprites at one pixel per CSS pixel into one atlas (public/ui/v1/parts.png + parts.json). This module
// lays them out: 9-slices for anything that stretches (housing plates, wells, vents, nameplates, hazard plates, keys,
// sockets, the title's panels and slider), tiled whole pixels (never stretched), and single sprites for the fixings and
// controls (bolts, rivets, screws, guards, glands, hinges, lamps, toggles, knobs, gears, needles). It draws the same
// HousingSpec, socket and key layouts machine.ts used to build in three.js, so every screen keeps its layout.
//   await v1Ready()                     the atlas is decoded (v1Ok() after)
//   v1Sprite(c, name, x, y)             one sprite, top left at x, y (css px; the context carries any scale)
//   v1Nine(c, name, x, y, w, h)         a 9-slice filling x, y, w, h (the sprite's own margin included)
//   v1Housing(c, spec, pad, k, lamps)   a whole housing into a canvas (w + 2 pad) * k wide
//   v1Socket(c, S, state, pad, k)       an item socket;  v1Key(c, spec, state, pad, k)  a push key
//   v1Gear(c, x, y, step)               the small gear (4 steps a tooth) centred at x, y
import { bitText } from './bitfont';
import { tinyText, tinyW, stencil, keyLayout, type HousingSpec, type KeySpec, type KeyState, type SlotState, type LampCol, type Tone } from './machine';

type Part = number[]; // x, y, w, h, [left, top, right, bottom insets]
let IMG: HTMLImageElement | null = null, META: Record<string, Part> = {}, ok = false, P: Promise<boolean> | null = null;
const BASE = () => (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
export function v1Ready(): Promise<boolean> {
  if (P) return P;
  if (typeof document === 'undefined') return (P = Promise.resolve(false));
  P = (async () => {
    try {
      const r = await fetch(BASE() + 'ui/v1/parts.json'); const j = await r.json() as { parts: Record<string, Part> };
      const im = new Image(); im.src = BASE() + 'ui/v1/parts.png'; await im.decode();
      META = j.parts; IMG = im; ok = true;
    } catch (e) { console.warn('v1 parts', e); ok = false; }
    return ok;
  })();
  return P;
}
export const v1Ok = () => ok;
export const v1Has = (n: string) => !!META[n];
void v1Ready();

export function v1Size(n: string): [number, number] { const p = META[n]; return p ? [p[2], p[3]] : [0, 0]; }
export function v1Sprite(c: CanvasRenderingContext2D, n: string, x: number, y: number, crop?: { w?: number; h?: number }) {
  const p = META[n]; if (!p || !IMG) return;
  const w = Math.min(p[2], crop?.w ?? p[2]), h = Math.min(p[3], crop?.h ?? p[3]);
  if (w > 0 && h > 0) c.drawImage(IMG, p[0], p[1], w, h, Math.round(x), Math.round(y), w, h);
}
/** a sprite centred on x, y (whole pixels) */
const at = (c: CanvasRenderingContext2D, n: string, x: number, y: number) => { if (n.startsWith('lamp.')) n = n.replace('.green.', '.lime.'); const p = META[n]; if (p) v1Sprite(c, n, Math.round(x - p[2] / 2), Math.round(y - p[3] / 2)); };
/** the pieces of one axis: [source start, length, dest start] — the ends from the sprite's ends, the middle tiled */
function segs(s0: number, S: number, A: number, B: number, d0: number, D: number): [number, number, number][] {
  let a = A, b = B;
  if (a + b > D) { a = Math.floor(D * (A / Math.max(1, A + B))); b = D - a; }
  const out: [number, number, number][] = [];
  if (a > 0) out.push([s0, a, d0]);
  const m0 = s0 + A, mL = S - A - B, dEnd = d0 + D - b;
  if (mL > 0) for (let d = d0 + a; d < dEnd;) { const L = Math.min(mL, dEnd - d); out.push([m0, L, d]); d += L; }
  if (b > 0) out.push([s0 + S - b, b, dEnd]);
  return out;
}
export function v1Nine(c: CanvasRenderingContext2D, n: string, x: number, y: number, w: number, h: number) {
  const p = META[n]; if (!p || !IMG) return;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (w < 1 || h < 1) return;
  const [sx, sy, sw, sh, L = 0, T = 0, R = 0, B = 0] = p;
  const xs = segs(sx, sw, L, R, x, w), ys = segs(sy, sh, T, B, y, h);
  for (const [syy, lh, dy] of ys) for (const [sxx, lw, dx] of xs) c.drawImage(IMG, sxx, syy, lw, lh, dx, dy, lw, lh);
}

// ------------------------------------------------------------------ names
const PLATE_TONES = new Set(['gun', 'steel', 'dark', 'olive', 'cream', 'red', 'yellow', 'blue', 'teal', 'brass']);
const CAP_TONES = new Set(['cream', 'yellow', 'red', 'gun', 'olive', 'steel', 'dark']);
const tone = (t?: Tone | string) => (t && PLATE_TONES.has(t) ? t : 'gun');
const lampSize = (r: number) => (r <= 2.3 ? 's' : r <= 3.8 ? 'm' : 'l');
export function v1Lamp(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: LampCol, on: boolean) { at(c, `lamp.${lampSize(r)}.${col}.${on ? 1 : 0}`, x, y); }
const CABLE: [number, string][] = [[0x1a1a18, 'k'], [0xc8a020, 'y'], [0x2a3440, 'b'], [0x7a1810, 'r']];
const cable = (col?: number) => { if (col === undefined) return 'k'; let best = 'k', d = 1e9; for (const [v, k] of CABLE) { const e = Math.abs(((v >> 16) & 255) - ((col >> 16) & 255)) + Math.abs(((v >> 8) & 255) - ((col >> 8) & 255)) + Math.abs((v & 255) - (col & 255)); if (e < d) { d = e; best = k; } } return best; };
/** the small gear (16 px) centred at x, y; step counts quarter-teeth, so stepping it turns it */
export function v1Gear(c: CanvasRenderingContext2D, x: number, y: number, step: number) { at(c, `gear.${((Math.round(step) % 4) + 4) % 4}`, x, y); }
/** a gauge needle (24 px, its hub centred at x, y) for a reading 0..1 across the dial's 270 degrees */
export function v1Needle(c: CanvasRenderingContext2D, x: number, y: number, frac: number) { at(c, `needle.${Math.max(0, Math.min(15, Math.round(frac * 15)))}`, x, y); }

/** a nameplate with its words */
export function v1Plate(c: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number; text: string; ground?: string; tiny?: boolean; sub?: string }) {
  const g = r.ground === 'brass' || r.ground === 'cream' || r.ground === 'yellow' ? r.ground : r.ground ? 'dark' : 'yellow';
  v1Nine(c, 'nameplate.' + g, r.x - 2, r.y - 2, r.w + 4, r.h + 4);
  const ink = g === 'dark' ? '#e8c440' : '#1a140a';
  if (!r.text) return;
  if (r.tiny || r.h < 17) tinyText(c, r.text, Math.round(r.x + r.w / 2 - tinyW(r.text) / 2), Math.round(r.y + r.h / 2 - 2.5), ink, null);
  else bitText(c, r.text, Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2 - 7.5 + (r.sub ? -4 : 0)), { color: ink, outline: null, align: 'center' });
  if (r.sub) tinyText(c, r.sub, Math.round(r.x + r.w / 2 - tinyW(r.sub) / 2), r.y + r.h - 9, ink, null);
}

// ------------------------------------------------------------------ the housing
function shadowed(out: CanvasRenderingContext2D, src: HTMLCanvasElement, dx: number, dy: number, a: number) {
  out.save(); out.globalAlpha = a; out.filter = 'brightness(0)'; out.drawImage(src, dx, dy); out.restore();
  out.drawImage(src, 0, 0);
}
function layer(W: number, H: number, k: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false; g.setTransform(k, 0, 0, k, 0, 0);
  return [cv, g];
}
/** draw a housing into `out` (its canvas (w + 2 pad) * k square px), the element's top left at (pad, pad) */
export function v1Housing(out: CanvasRenderingContext2D, s: HousingSpec, pad: number, k = 1, lampOn?: boolean[], shadow: [number, number] = [3, 4], shadowA = 0.5) {
  const W = s.w, H = s.h, t = tone(s.tone), cut = s.cut ?? Math.max(4, Math.min(14, Math.round(Math.min(W, H) * 0.07)));
  const [cv, c] = layer(Math.round((W + pad * 2) * k), Math.round((H + pad * 2) * k), k);
  c.translate(pad, pad);
  const rw = W > 220 && H > 120 ? 8 : W > 90 && H > 50 ? 5 : 0;
  v1Nine(c, `plate.${t}.${rw}`, -12, -12, W + 24, H + 24);
  // the hood's seam: the lid over the lamps and nameplate swings up on two hinges (a service cover)
  for (const y of s.seamsY ?? []) {
    c.fillStyle = 'rgba(8,9,12,.82)'; c.fillRect(rw + 2, y, W - rw * 2 - 4, 1);
    c.fillStyle = 'rgba(255,236,200,.13)'; c.fillRect(rw + 2, y + 1, W - rw * 2 - 4, 1);
    if (W > 150 && y > 18) for (const x of [cut + 20, W - cut - 42]) v1Sprite(c, 'hinge', x, y - 4);
  }
  // vertical seams are welded joints
  for (const x of s.seamsX ?? []) v1Nine(c, 'weld.v', x - 4, rw + 2, 8, H - rw * 2 - 4);
  for (const hz of s.hazPaint ?? []) v1Nine(c, 'hazard', hz.x - 2, hz.y - 2, hz.w + 4, hz.h + 4);
  for (const st of s.stencils ?? []) stencil(c, st, s.seed ?? 7);
  for (const w of s.wells ?? []) v1Nine(c, 'well.dark', w.x - 8, w.y - 8, w.w + 16, w.h + 16);
  for (const r of s.ribs ?? []) v1Nine(c, `plate.${t}.0`, r.x - 12, r.y - 12, r.w + 24, r.h + 24);
  for (const v of s.vents ?? []) v1Nine(c, 'vent', v.x - 4, v.y - 4, v.w + 8, v.h + 8);
  for (const w of s.wins ?? []) {
    const lip = w.lip ?? 5;
    v1Nine(c, w.lipTone === 'brass' ? 'well.brass' : 'well.dark', w.x - 8, w.y - 8, w.w + 16, w.h + 16);
    if (lip >= 4 && w.screws !== false) for (const [sx, sy] of [[w.x - 2, w.y - 2], [w.x + w.w + 2, w.y - 2], [w.x - 2, w.y + w.h + 2], [w.x + w.w + 2, w.y + w.h + 2]]) at(c, 'screw', sx, sy);
  }
  // fixings: corner guards, the bolts through them, the rail's rivets
  if (s.guards && W > 60 && H > 50) { v1Sprite(c, 'guard.tl', -3, -3); v1Sprite(c, 'guard.tr', W - 27, -3); v1Sprite(c, 'guard.bl', -3, H - 27); v1Sprite(c, 'guard.br', W - 27, H - 27); }
  const inset = Math.max(6, cut * 0.5 + 5), big = cut >= 11 ? 'bolt.l' : 'bolt';
  const bolts: [number, number][] = [...(s.bolts ?? [])];
  if (s.cornerBolts !== false && W > 40 && H > 30) bolts.push([inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]);
  if (s.rivets !== false && W > 80 && H > 40) {
    const step = 26, e = rw ? rw / 2 : 2.6;
    for (let x = inset + 16; x < W - inset - 12; x += step) { at(c, 'rivet.' + t, x, e); at(c, 'rivet.' + t, x, H - e); }
    for (let y = inset + 16; y < H - inset - 12; y += step) { at(c, 'rivet.' + t, e, y); at(c, 'rivet.' + t, W - e, y); }
  }
  for (const [x, y] of bolts) at(c, big, x, y);
  for (const g of s.glands ?? []) { const d = g.drop ?? 14; v1Sprite(c, 'gland.' + cable(g.col), g.x - 8, g.y - 5, { h: Math.min(30, 7 + d) }); }
  for (const hd of s.handles ?? []) v1Nine(c, 'handle', hd.x - 7, hd.y0 - 7, 14, hd.y1 - hd.y0 + 14);
  for (const [x0, y0, x1, y1] of s.welds ?? []) { if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) v1Nine(c, 'weld.h', Math.min(x0, x1) - 2, y0 - 4, Math.abs(x1 - x0) + 4, 8); else v1Nine(c, 'weld.v', x0 - 4, Math.min(y0, y1) - 2, 8, Math.abs(y1 - y0) + 4); }
  for (const tg of s.toggles ?? []) v1Sprite(c, `toggle.${tg.on ? 1 : 0}`, tg.x - 6, tg.y - 12);
  for (const kn of s.knobs ?? []) at(c, `knob.${(((Math.round(((kn.a ?? 0) / (Math.PI * 2)) * 8)) % 8) + 8) % 8}`, kn.x, kn.y);
  for (const p of s.plates ?? []) v1Plate(c, p);
  for (const hz of s.hazards ?? []) v1Nine(c, 'hazard', hz.x - 2, hz.y - 2, hz.w + 4, hz.h + 4);
  (s.lamps ?? []).forEach((l, i) => v1Lamp(c, l.x, l.y, l.r ?? 3, l.col, lampOn?.[i] ?? !!l.on));
  shadowed(out, cv, shadow[0] * k, shadow[1] * k, shadowA);
}

// ------------------------------------------------------------------ an item socket
/** a socket S css px square at (pad, pad) in a (S + 2 pad) * k canvas: the cup, its bed, a bolt and a screw (in the
 *  sprite) and its lamp (lit when hot or picked) */
export function v1Socket(out: CanvasRenderingContext2D, S: number, st: SlotState, pad: number, k = 1) {
  const [cv, c] = layer(Math.round((S + pad * 2) * k), Math.round((S + pad * 2) * k), k);
  c.translate(pad, pad);
  v1Nine(c, `slot.${st}`, -6, -6, S + 12, S + 12);
  if (S >= 40) v1Lamp(c, S - 7, 7, 1.8, st === 2 ? 'teal' : 'amber', st === 2 || st === 3);
  shadowed(out, cv, 2 * k, 3 * k, 0.45);
}

// ------------------------------------------------------------------ a push key
/** a key w x h at (pad, pad): its bezel, the pit the cap travels in, the cap for the state (rest, hover, pressed, lit,
 *  disabled), the lamp (lit while hovered, held or latched), a hazard plate and the bezel's screws */
export function v1Key(out: CanvasRenderingContext2D, s: KeySpec, st: KeyState, pad: number, k = 1) {
  const [cv, c] = layer(Math.round((s.w + pad * 2) * k), Math.round((s.h + pad * 2) * k), k);
  c.translate(pad, pad);
  const L = keyLayout(s), bz = s.bezel === 'gun' || s.bezel === 'olive' ? s.bezel : 'dark';
  v1Nine(c, 'kbz.' + bz, -6, -6, s.w + 12, s.h + 12);
  v1Nine(c, 'kpit', L.cap.x - 4, L.cap.y - 4, L.cap.w + 8, L.cap.h + 8);
  if (s.hazard) v1Nine(c, 'hazard', L.cap.x + L.cap.w + 1, 1, Math.max(0, s.w - L.cap.x - L.cap.w - 3), s.h - 2);
  const ct = s.tone && CAP_TONES.has(s.tone) ? s.tone : 'cream';
  v1Nine(c, `kcap.${ct}.${st}`, L.cap.x - 6, L.cap.y - 8, L.cap.w + 12, L.cap.h + 16);
  if (s.lamp) v1Lamp(c, L.lx, L.ly, L.lr, s.lamp, st === 1 || st === 2 || st === 3);
  if (s.w > 90) { at(c, 'screw', s.w - 6, 6.5); at(c, 'screw', s.w - 6, s.h - 6.5); }
  shadowed(out, cv, 2 * k, 2 * k, 0.4);
}
export const v1At = at;
