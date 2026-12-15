// HUD v9 · ENAMEL. The pixel painter behind the HUD's v9 look: enamel-painted metal in each system's own accent colour,
// brass trim and rivets, round brass bezels, cream-faced dials with a lit arc and a needle, glowing lamps, plinth pads
// under the floating icons and rubber cable runs. Everything is whole art pixels (shown at 2x, nearest neighbour), lit
// from the upper left with a 1 px ink outline, every colour from the master ramps (src/art/palette.ts).
//   ACC[sys]                     a system's accent ramp (power amber, build orange, beasts green, lab magenta, path cyan)
//   accVars(el, sys)             sets --acc / --acc-hi / --acc-lo / --acc-ink on an element (CSS reads them)
//   enamelPlate(w, h, o) -> Px   a chamfered enamel plate (o.ramp), brass trim, rivets, chips, grime
//   bezel(p, cx, cy, R, t)       a raised round brass ring with screws
//   dialPx(d, frac, sys, lvl)    a gauge: bezel, cream face, accent arc to frac, ticks (needle drawn by needlePx)
//   needlePx(d, frac)            the dial's needle and hub on its own layer (so the icon sits between face and needle)
//   padPx(w, sys, on)            the machined plinth a floating icon hovers over (an accent ring that glows when on)
//   railPx(w, h, o)              the slim enamel rail along the bottom, cable runs dropping off it to each pad
import { RAMPS, type RampName } from '../../art/palette';
import { Px, INK, at, bayer, hash, hex, rivet, mixHex, type Ramp } from '../kit/px';
import { libColor } from '../kit/libmat';

export type Sys = 'power' | 'battery' | 'stores' | 'hull' | 'teo' | 'beasts' | 'build' | 'lab' | 'path' | 'troops' | 'map' | 'tool' | 'base' | 'rogue'
  | 'wood' | 'stone' | 'ore' | 'food' | 'parts' | 'brass';
const SYS_RAMP: Record<Sys, RampName> = {
  power: 'signalYellow', battery: 'powerBlue', stores: 'gold', wood: 'ochre', stone: 'quartz', ore: 'copper', food: 'amethyst', parts: 'steel', brass: 'brass', hull: 'quartz', teo: 'coral', beasts: 'malachite', rogue: 'ruby',
  build: 'signalOrange', lab: 'bioMagenta', path: 'bioTeal', troops: 'ruby', map: 'bioTeal', tool: 'signalOrange', base: 'slate',
};
export const ACC = (s: Sys): Ramp => RAMPS[SYS_RAMP[s]];
/** the CSS colours of a system: hi (its light, for names and glows), mid, lo (deep), ink (its darkest) */
export function accCss(s: Sys) { const r = ACC(s), n = r.length; return { hi: hex(r[n - 2]), top: hex(r[n - 1]), mid: hex(r[Math.floor(n / 2)]), lo: hex(r[2]), ink: hex(r[0]) }; }
export function accVars(el: HTMLElement, s: Sys) {
  const c = accCss(s);
  el.style.setProperty('--acc', c.hi); el.style.setProperty('--acc-top', c.top); el.style.setProperty('--acc-mid', c.mid); el.style.setProperty('--acc-lo', c.lo); el.style.setProperty('--acc-ink', c.ink);
  el.dataset.sys = s;
}
const lum = (c: number) => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;
const clampI = (r: Ramp, i: number) => Math.max(0, Math.min(r.length - 1, i));

// ------------------------------------------------------------------ the enamel plate
export interface EnOpts {
  ramp: Ramp; base?: number; ch?: number; seed?: number; wear?: number; grime?: number;
  /** a brass bead inset along the edge (null: none) */
  trim?: Ramp | null; trimInset?: number;
  rivets?: boolean;
  /** stencil-like tick marks along the top edge (cable clips), every n px */
  clips?: number;
}
export function enamelPlate(w: number, h: number, o: EnOpts): Px {
  w = Math.max(6, Math.round(w)); h = Math.max(6, Math.round(h));
  const p = new Px(w, h), R = o.ramp, n = R.length, b = o.base ?? Math.floor(n / 2) - (n > 6 ? 0 : 0), ch = o.ch ?? 3, seed = o.seed ?? 1;
  const wear = o.wear ?? 0.5, grime = o.grime ?? 0.5;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && x + y >= ch && (w - 1 - x) + y >= ch && x + (h - 1 - y) >= ch && (w - 1 - x) + (h - 1 - y) >= ch;
  const edgeD = (x: number, y: number) => {
    const d = Math.min(x, y, w - 1 - x, h - 1 - y);
    const c = Math.min(x + y - ch, (w - 1 - x) + y - ch, x + (h - 1 - y) - ch, (w - 1 - x) + (h - 1 - y) - ch) / 1.41;
    return Math.min(d, c);
  };
  const ox = Math.floor(hash(seed, 1) * 97), oy = Math.floor(hash(seed, 2) * 61);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    const d = edgeD(x, y);
    if (d < 1) { p.set(x, y, INK); continue; }
    if (d < 2) {
      // the lip: lit on the top and left, shaded on the bottom and right (the chamfers follow their side)
      const top = y < h / 2 && (y <= x + 1 || y <= w - 1 - x + 1) && y < 3 + ch, left = x < 3 + ch && x <= y + 1;
      const lit = top || (left && y < h - ch - 2);
      p.set(x, y, at(R, clampI(R, lit ? b + 2 : b - 2))); continue;
    }
    // the field: the steel library texture's relief under the paint, lit top-left, a dither between ramp steps
    const rel = (lum(libColor('steel', x + ox, y + oy)) - 0.42) * 2.2;
    let k = (0.5 - y / h) * 1.5 + (0.5 - x / w) * 0.45 + rel * 0.55 + (bayer(x, y) - 0.5) * 0.85;
    if (grime > 0 && y > h * 0.62 && hash(x >> 2, y >> 1, seed + 30) * 0.6 + bayer(x, y) * 0.4 < grime * (y / h - 0.62) * 2.6) k -= 1;
    let idx = b + Math.max(-1, Math.min(1, Math.round(k * 0.8)));
    // chips: paint knocked off near the edges to bright steel, a dark pixel of shadow under each
    if (wear > 0 && d < 5 && hash(x >> 1, y >> 1, seed + 31) > 1 - wear * 0.2 * (5 - d) / 5) { p.set(x, y, libColor('steel', x, y, 1.2)); if (y + 1 < h) p.set(x, y + 1, at(R, clampI(R, b - 2))); continue; }
    // a few long scratches
    if (wear > 0 && hash(Math.floor((x + y * 0.4) / 2), seed, 77) > 0.995 - wear * 0.004) idx = b + 1;
    p.set(x, y, at(R, clampI(R, idx)));
  }
  // the brass bead: a raised 1 px line, lit above and shaded below
  if (o.trim) {
    const t = o.trimInset ?? 3, T = o.trim, c2 = Math.max(0, ch - 1);
    const onPath = (x: number, y: number) => {
      const X0 = t, Y0 = t, X1 = w - 1 - t, Y1 = h - 1 - t;
      if (x < X0 || y < Y0 || x > X1 || y > Y1) return false;
      const inner = x > X0 && y > Y0 && x < X1 && y < Y1 && (x - X0) + (y - Y0) > c2 && (X1 - x) + (y - Y0) > c2 && (x - X0) + (Y1 - y) > c2 && (X1 - x) + (Y1 - y) > c2;
      const box = (x - X0) + (y - Y0) >= c2 && (X1 - x) + (y - Y0) >= c2 && (x - X0) + (Y1 - y) >= c2 && (X1 - x) + (Y1 - y) >= c2;
      return box && !inner;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (onPath(x, y)) {
      const lit = y < h / 2 ? (x < w / 2 || y < t + 2) : x < t + 2;
      p.set(x, y, lit ? T[T.length - 2] : T[2]);
      if (!onPath(x + 1, y + 1) && inside(x + 1, y + 1)) p.set(x + 1, y + 1, at(R, clampI(R, b - 2)));
    }
  }
  if (o.rivets && w > 20 && h > 12) {
    const t = (o.trimInset ?? 3) + 3, B = o.trim ?? RAMPS.brass;
    for (const [x, y] of [[t + 1, t], [w - t - 2, t], [t + 1, h - t - 1], [w - t - 2, h - t - 1]]) rivet(p, x, y, 1, B);
  }
  if (o.clips) for (let x = ch + 6; x < w - ch - 6; x += o.clips) { p.vl(x, 1, 2, at(R, clampI(R, b - 3))); p.set(x + 1, 1, at(R, clampI(R, b + 1))); }
  return p;
}

// ------------------------------------------------------------------ round parts
/** a raised round ring (a torus lit from the upper left) between radii R - t and R, with screw heads */
export function bezel(p: Px, cx: number, cy: number, R: number, t: number, o: { ramp?: Ramp; screws?: number; seed?: number; phase?: number } = {}) {
  const B = o.ramp ?? RAMPS.brass, n = B.length;
  for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y++) for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d > R || d < R - t) continue;
    if (d > R - 1) { p.set(x, y, INK); continue; }
    if (d < R - t + 1) { p.set(x, y, B[0]); continue; }
    const lit = -(dx * 0.6 + dy * 0.8) / (d || 1), u = (d - (R - t + 1)) / Math.max(1, t - 2);
    const sh = lit * (u * 2 - 1);
    let i = Math.round(n / 2 + sh * (n / 2 - 0.5) + (bayer(x, y) - 0.5) * 0.9);
    if (sh > 0.82) i = n - 1;
    p.set(x, y, B[Math.max(1, Math.min(n - 1, i))]);
  }
  const ns = o.screws ?? 0, ph = o.phase ?? Math.PI / 4, rr = R - t / 2;
  for (let k = 0; k < ns; k++) {
    const a = ph + (k / ns) * Math.PI * 2, sx = Math.round(cx + Math.cos(a) * rr - 0.5), sy = Math.round(cy + Math.sin(a) * rr - 0.5);
    const S = RAMPS.steel;
    p.set(sx - 1, sy, INK); p.set(sx + 1, sy, INK); p.set(sx, sy - 1, INK); p.set(sx, sy + 1, INK);
    p.set(sx, sy, S[5]); p.set(sx + 1, sy + 1, INK, 120);
    if (t >= 5) { p.set(sx - 1, sy - 1, S[3]); p.set(sx + 1, sy - 1, S[2]); p.set(sx - 1, sy + 1, S[2]); p.set(sx, sy, S[6]); p.set(sx + 1, sy, S[1]); }
  }
}
/** the dial: brass bezel, a cream enamel face, the accent arc lit up to `frac` (a 270 degree sweep from bottom left),
 *  tick marks, a red zone at the low end for gauges that fail low; crit tints the face */
export function dialPx(d: number, frac: number, sys: Sys, lvl: 'ok' | 'warn' | 'crit' = 'ok', o: { lowRed?: boolean } = {}): Px {
  const p = new Px(d, d), c = d / 2, R = c, A = ACC(sys), F = RAMPS.bone, an = A.length;
  bezel(p, c, c, R, 3, { screws: 0 });
  const fr = R - 3, band0 = fr - 3.2, a0 = (135 * Math.PI) / 180, sweep = (270 * Math.PI) / 180;
  const ticks = 6;
  for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy);
    if (r > fr) continue;
    let a = Math.atan2(dy, dx) - a0; while (a < 0) a += Math.PI * 2; const t = a / sweep;
    // the face: cream enamel lit from the upper left, darker at the rim (the bezel's shadow on the face)
    const lit = -(dx * 0.6 + dy * 0.8) / Math.max(1, fr);
    let fi = Math.round(3.6 + lit * 1.6 + (bayer(x, y) - 0.5) * 0.8 - (r > fr - 1.2 ? 1.6 : 0));
    let col = F[Math.max(1, Math.min(F.length - 1, fi))];
    if (lvl === 'crit') col = mixHex(col, RAMPS.ruby[5], 0.45);
    else if (lvl === 'warn') col = mixHex(col, RAMPS.signalYellow[5], 0.25);
    if (r >= band0 && r <= fr - 0.6 && t <= 1) {
      const tick = Math.abs(t * ticks - Math.round(t * ticks)) * (sweep * r) / ticks < 0.55;
      if (tick) col = INK;
      else if (t <= frac + 1e-6) col = A[Math.max(2, Math.min(an - 1, Math.round(an - 2 + (r > band0 + 1.6 ? 0 : -1) + (lit > 0.2 ? 1 : 0))))];
      else col = o.lowRed && t < 0.18 ? RAMPS.ruby[2] : mixHex(F[1], A[1], 0.35);
    }
    p.set(x, y, col);
  }
  // the glass: a soft glare on the upper left of the face
  for (let k = 0; k < fr * 0.8; k++) { p.set(Math.round(c - fr * 0.55 + k * 0.35), Math.round(c - fr * 0.25 - k * 0.5), 0xffffff, 60); }
  return p;
}
/** the needle (ink with an accent-red tip) and its brass hub, on a transparent layer the dial's size */
export function needlePx(d: number, frac: number): Px {
  const p = new Px(d, d), c = d / 2, a = (135 + Math.max(0, Math.min(1, frac)) * 270) * Math.PI / 180, L = c - 5.5;
  const x1 = c - 0.5 + Math.cos(a) * L, y1 = c - 0.5 + Math.sin(a) * L, xb = c - 0.5 - Math.cos(a) * 2.5, yb = c - 0.5 - Math.sin(a) * 2.5;
  // a drop shadow, the shaft, the tip
  p.line(xb + 1, yb + 1, x1 + 1, y1 + 1, INK, 90);
  p.line(xb, yb, x1, y1, RAMPS.ruby[3]);
  p.line(c - 0.5 + Math.cos(a) * (L * 0.55), c - 0.5 + Math.sin(a) * (L * 0.55), x1, y1, RAMPS.ruby[5]);
  const B = RAMPS.brass, h = Math.round(c - 1.5);
  p.rect(h, h, 3, 3, INK); p.set(h, h, B[5]); p.set(h + 1, h, B[4]); p.set(h, h + 1, B[4]); p.set(h + 1, h + 1, B[3]); p.set(h + 2, h + 2, B[1]);
  return p;
}
/** the plinth a floating icon hovers over: a squat machined disc seen from above at an angle, an enamel top in the
 *  system's colour with a lit accent ring (bright and haloed when on), a steel skirt with bolts */
export function padPx(w: number, sys: Sys, on = false): Px {
  const h = Math.round(w * 0.36) + 5, p = new Px(w, h), A = ACC(sys), S = RAMPS.steel, an = A.length;
  const cx = w / 2, ry = (h - 5) / 2, rx = w / 2 - 1, top = ry + 0.5;
  // the skirt (4 px of steel under the rim), then the top face
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5 - cx) / rx;
    if (Math.abs(dx) > 1) continue;
    const yTop = top + Math.sqrt(1 - dx * dx) * ry, yUp = top - Math.sqrt(1 - dx * dx) * ry;
    const yy = y + 0.5;
    if (yy > yTop && yy <= yTop + 4) {
      const e = yy > yTop + 3 ? INK : S[Math.max(1, Math.min(5, Math.round(3 - dx * 1.6 + (bayer(x, y) - 0.5))))];
      p.set(x, y, e); if (yy <= yTop + 1) p.set(x, y, S[1]);
      continue;
    }
    if (yy < yUp || yy > yTop) continue;
    const ex = dx, ey = (yy - top) / ry, r = Math.hypot(ex, ey);
    if (r > 0.94) { p.set(x, y, INK); continue; }
    if (r > 0.8) { // the brass rim
      const lit = -(ex * 0.6 + ey * 0.8) / (r || 1);
      p.set(x, y, RAMPS.brass[Math.max(1, Math.min(5, Math.round(3 + lit * 2 + (bayer(x, y) - 0.5))))]); continue;
    }
    if (r > 0.64) { // the accent ring (the lamp)
      const lit = -(ex * 0.4 + ey * 0.9) / (r || 1);
      const i = on ? an - 1 - (lit < -0.3 ? 1 : 0) : Math.round(an / 2 - 1 + lit + (bayer(x, y) - 0.5) * 0.7);
      p.set(x, y, A[Math.max(1, Math.min(an - 1, i))]);
      if (r > 0.785 || r < 0.655) p.set(x, y, on ? A[an - 3] : A[1]);
      continue;
    }
    // the dark enamel top, a concentric machining sheen
    const sheen = Math.sin(r * 22) * 0.5 + 0.5, lit = -(ex * 0.5 + ey * 0.8);
    const B = RAMPS.slate;
    p.set(x, y, B[Math.max(0, Math.min(B.length - 1, Math.round(1.4 + lit * 1.4 + sheen * 0.7 + (bayer(x, y) - 0.5) * 0.8)))]);
  }
  // four bolts on the skirt
  for (const fx of [0.18, 0.39, 0.61, 0.82]) { const x = Math.round(w * fx), dx = (x + 0.5 - cx) / rx, y = Math.round(top + Math.sqrt(Math.max(0, 1 - dx * dx)) * ry + 2); p.set(x, y, S[6]); p.set(x + 1, y, S[2]); }
  return p;
}
/** a soft accent glow under a pad (dithered, for when the icon is hot or its mode is open) */
export function haloPx(w: number, h: number, sys: Sys): Px {
  const p = new Px(w, h), A = ACC(sys), cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x + 0.5 - cx) / (w / 2), (y + 0.5 - cy) / (h / 2)); if (d > 1) continue;
    const k = (1 - d) * 1.4;
    if (k + (bayer(x, y) - 0.5) * 0.7 > 0.3) p.set(x, y, A[A.length - 2], Math.round(150 * Math.min(1, k)));
  }
  return p;
}

// ------------------------------------------------------------------ the rail and its cables
export interface RailOpts {
  /** cable drops: x (art px) and a system, from the rail's top edge up to y0 (the pad's foot) */
  cables?: { x: number; sys: Sys; up?: number }[];
  seed?: number;
  /** the beam's height in art px (default 7) */
  beam?: number;
}
/** the bottom rail: a slim dark enamel beam with a brass bead, rivets, and rubber cables (one per accent) running
 *  along its face; each cable rises off it at its drop */
export function railPx(w: number, h: number, o: RailOpts = {}): Px {
  const p = new Px(w, h), beamH = Math.min(h, o.beam ?? 7), by = h - beamH;
  const beam = enamelPlate(w, beamH, { ramp: RAMPS.slate, base: 2, ch: 3, seed: o.seed ?? 5, wear: 0.7, grime: 0.6, trim: RAMPS.brass, trimInset: 2, clips: 0 });
  p.blit(beam, 0, by);
  for (let x = 14; x < w - 14; x += 22) rivet(p, x, by + Math.round(beamH / 2), 1, RAMPS.steel);
  // the cables: a run along the beam's face, then a rise to the pad, each in its system's colour, with clips
  const cs = o.cables ?? [];
  cs.forEach((c, i) => {
    const A = ACC(c.sys), up = c.up ?? 8, yRun = by + 2 + (i % 2) * 2, x0 = Math.round(c.x);
    const cable = (x: number, y: number, horiz: boolean) => {
      if (horiz) { p.set(x, y - 1, INK); p.set(x, y, A[A.length - 2]); p.set(x, y + 1, A[2]); p.set(x, y + 2, INK); }
      else { p.set(x - 1, y, INK); p.set(x, y, A[A.length - 2]); p.set(x + 1, y, A[2]); p.set(x + 2, y, INK); }
    };
    // runs from the nearer end of the rail
    const toLeft = x0 < w / 2, xs = toLeft ? 4 : w - 5;
    for (let x = Math.min(xs, x0); x <= Math.max(xs, x0); x++) cable(x, yRun, true);
    for (let y = by - up; y <= yRun; y++) cable(x0, y, false);
    // a brass clip where it leaves the beam
    p.rect(x0 - 2, by - 1, 5, 2, RAMPS.brass[4]); p.hl(x0 - 2, x0 + 2, by + 1, RAMPS.brass[1]); p.set(x0 - 2, by - 1, RAMPS.brass[5]);
  });
  return p;
}
/** a tiny lamp (7 x 7): dark glass when off, its colour with a hot core and a glint when on */
export function lampPx(sys: Sys, on: boolean): Px {
  const p = new Px(7, 7), A = ACC(sys), n = A.length;
  p.disc(3.5, 3.5, 3.5, (d, lit) => (d > 2.7 ? INK : on ? A[Math.max(2, Math.min(n - 1, Math.round(n - 2 + lit * 1.5 - d * 0.4)))] : A[Math.max(0, Math.min(2, Math.round(1 + lit)))]));
  p.set(2, 2, on ? 0xffffff : A[3]);
  return p;
}

// ------------------------------------------------------------------ the chunky bezel round a screen (the minimap)
/** a thick enamel frame in the system's colour round a clear window (art px rect), its edge sunk with an ink lip, a
 *  brass bead round the outside, four big slotted screws in the corners and a cable gland on the foot */
export function bezelFrame(w: number, h: number, win: { x: number; y: number; w: number; h: number }, sys: Sys, seed = 7): Px {
  const A = ACC(sys);
  const p = enamelPlate(w, h, { ramp: A, base: 2, ch: 5, seed, wear: 0.9, grime: 0.4, trim: RAMPS.brass, trimInset: 2 });
  const { x, y } = win, W = win.w, H = win.h;
  // the window: clear, an ink rim, the bezel's inner wall shaded on the top and left (it is sunk), lit on the far side
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) p.clear(x + i, y + j);
  p.hl(x - 1, x + W, y - 1, INK); p.hl(x - 1, x + W, y + H, INK); p.vl(x - 1, y - 1, y + H, INK); p.vl(x + W, y - 1, y + H, INK);
  p.hl(x - 2, x + W + 1, y - 2, A[0]); p.vl(x - 2, y - 2, y + H + 1, A[0]);
  p.hl(x - 2, x + W + 1, y + H + 1, A[A.length - 2]); p.vl(x + W + 1, y - 2, y + H + 1, A[A.length - 2]);
  p.hl(x - 3, x + W + 2, y - 3, A[1]); p.vl(x - 3, y - 3, y + H + 2, A[1]);
  // corner screws
  const S = RAMPS.steel, scr = (cx: number, cy: number, k: number) => {
    p.disc(cx, cy, 3, (d, lit) => (d > 2.4 ? INK : S[Math.max(1, Math.min(6, Math.round(4 + lit * 2)))]));
    const a = hash(seed, k) * Math.PI; p.line(cx - 0.5 - Math.cos(a) * 1.5, cy - 0.5 - Math.sin(a) * 1.5, cx - 0.5 + Math.cos(a) * 1.5, cy - 0.5 + Math.sin(a) * 1.5, S[1]);
  };
  const m = Math.max(4, Math.floor(Math.min(x, y) / 2) + 1);
  scr(m, m, 1); scr(w - m, m, 2); scr(m, h - m, 3); scr(w - m, h - m, 4);
  return p;
}
