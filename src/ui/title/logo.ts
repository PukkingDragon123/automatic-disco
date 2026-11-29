// The ODDWORLD wordmark: the game's own letterforms (Alagard, cut to its 16 px grid) built up as a machined metal
// nameplate at full device resolution: a soft cast shadow, an ink outline, a deep extruded side in dark gunmetal,
// the face in polished steel (a sky-to-horizon chrome gradient with the library's brushed-metal grain) with a
// bevel lit from the upper left, an engraved inset line following every letter, and an amber lit lip along the top
// edges from the sun. A light glint sweeps across it now and then (CSS mask over the face). Under it the programme
// line, flanked by engraved rules with brass studs, and the ship's line.
import { matCanvas } from '../../gfx/mat';

const FONT = "16px 'Alagard'";
/** the 1-bit art mask of a word at Alagard's native 16 px (tracking: extra art px between glyphs) */
function wordMask(word: string, track = 1): { w: number; h: number; a: Uint8Array } {
  const c = document.createElement('canvas'); c.width = 16 * word.length + 32; c.height = 24;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = FONT; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  let x = 4; const adv: number[] = [];
  for (const ch of word) { g.fillText(ch, x, 17); const w = Math.round(g.measureText(ch).width); adv.push(w); x += w + track; }
  const W = x + 4, H = 24, d = g.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  // crop to the ink
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) if (a[y * W + xx]) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0) return { w: 1, h: 1, a: new Uint8Array(1) };
  // a display weight: each glyph pixel doubled one to the right (the counters stay open), cropped to the ink
  const w = x1 - x0 + 2, h = y1 - y0 + 1, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const X = xx + x0; out[y * w + xx] = (X < W && a[(y + y0) * W + X]) || (X - 1 >= 0 && a[(y + y0) * W + X - 1]) ? 1 : 0; }
  return { w, h, a: out };
}
/** exact-ish Euclidean distance inside a mask (two-pass 3-4 chamfer, in px) */
function insideDist(m: Uint8Array, W: number, H: number): Float32Array {
  const INF = 1e6, d = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) d[i] = m[i] ? INF : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!d[i]) continue; d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!d[i]) continue; d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414); }
  return d;
}
const clamp = (v: number, a = 0, b = 255) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hexRGB = (h: number): [number, number, number] => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

export interface Wordmark { cv: HTMLCanvasElement; mask: string; cssW: number; cssH: number; faceTop: number; faceH: number }
/**
 * paint the wordmark: `u` CSS px per art px (the letter pixel), at the device ratio `dpr`. The face sits at the top
 * left; the extrusion and the shadow hang below and to the right (cssW / cssH include them).
 */
export function paintWordmark(word = 'ODDWORLD', u = 6, dpr = Math.max(1, Math.min(3, devicePixelRatio || 1))): Wordmark {
  const M = wordMask(word, 1);
  const S = u * dpr;                              // device px per art px
  const ext = Math.round(1.25 * S), pad = Math.round(2.2 * S);
  const W = Math.ceil(M.w * S + pad * 2 + ext), H = Math.ceil(M.h * S + pad * 2 + ext);
  // the face mask at device resolution (the font's own pixels, hard edged)
  const F = new Uint8Array(W * H);
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.a[y * M.w + x]) {
    const X0 = Math.round(pad + x * S), Y0 = Math.round(pad + y * S), X1 = Math.round(pad + (x + 1) * S), Y1 = Math.round(pad + (y + 1) * S);
    for (let yy = Y0; yy < Y1; yy++) F.fill(1, yy * W + X0, yy * W + X1);
  }
  const D = insideDist(F, W, H);
  // the extruded side: the face swept down-right; its silhouette with the face for the outline and the shadow
  const dx = 0.22, dy = 1;
  const E = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!F[y * W + x]) continue;
    for (let k = 0; k <= ext; k += 1) { const X = Math.round(x + k * dx), Y = Math.round(y + k * dy); if (X < W && Y < H) E[Y * W + X] = 1; }
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  // 1. the cast shadow (soft, down-right) and 2. the ink outline round face + side
  const sil = document.createElement('canvas'); sil.width = W; sil.height = H;
  { const sg = sil.getContext('2d')!, im = sg.createImageData(W, H); for (let i = 0; i < W * H; i++) if (E[i] || F[i]) { im.data[i * 4 + 3] = 255; } sg.putImageData(im, 0, 0); }
  g.save(); g.filter = `blur(${Math.round(S * 0.9)}px)`; g.globalAlpha = 0.75; g.drawImage(sil, Math.round(S * 0.5), Math.round(S * 0.9)); g.restore();
  const ink = Math.max(1, Math.round(S * 0.42));
  g.save(); g.globalCompositeOperation = 'source-over';
  const inkC = document.createElement('canvas'); inkC.width = W; inkC.height = H;
  { const ig = inkC.getContext('2d')!; ig.drawImage(sil, 0, 0); ig.globalCompositeOperation = 'source-in'; ig.fillStyle = '#07080b'; ig.fillRect(0, 0, W, H); }
  for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; g.drawImage(inkC, Math.round(Math.cos(t) * ink), Math.round(Math.sin(t) * ink)); }
  g.restore();
  // 3 + 4. the side and the face, per pixel
  const grain = matCanvas('metal_brushed', { hd: 4 }) as HTMLCanvasElement | null;
  let gd: Uint8ClampedArray | null = null, gw = 1, gh = 1;
  if (grain) { gw = grain.width; gh = grain.height; gd = grain.getContext('2d')!.getImageData(0, 0, gw, gh).data; }
  const gAt = (x: number, y: number) => { if (!gd) return 0; const X = Math.floor(x / 1.5) % gw, Y = Math.floor(y / 1.5) % gh, i = (Y * gw + X) * 4; return (gd[i] + gd[i + 1] + gd[i + 2]) / 765 - 0.5; };
  const im = g.getImageData(0, 0, W, H), p = im.data;
  const faceTop = pad, faceH = M.h * S;
  const SKY0 = hexRGB(0xf4f6f4), SKY1 = hexRGB(0xaab6c0), HOR0 = hexRGB(0x3c4550), HOR1 = hexRGB(0x6e7882), GND1 = hexRGB(0xd8c4a0);
  const bevel = S * 0.62, groove = S * 1.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4;
    if (F[i]) {
      // chrome: a bright sky down to a sharp horizon at 52%, the dark band, a warm ground reflection at the foot
      const v = (y - faceTop) / faceH;
      let c: [number, number, number];
      if (v < 0.52) { const t = v / 0.52; c = [lerp(SKY0[0], SKY1[0], t * t), lerp(SKY0[1], SKY1[1], t * t), lerp(SKY0[2], SKY1[2], t * t)]; }
      else { const t = (v - 0.52) / 0.48; const a = t < 0.35 ? t / 0.35 : 1, b = t < 0.35 ? 0 : (t - 0.35) / 0.65; c = [lerp(HOR0[0], HOR1[0], a) * (1 - b) + GND1[0] * b, lerp(HOR0[1], HOR1[1], a) * (1 - b) + GND1[1] * b, lerp(HOR0[2], HOR1[2], a) * (1 - b) + GND1[2] * b]; }
      // brushed grain
      const gr = gAt(x, y) * 46;
      // the bevel: the distance field's slope faces the light (upper left) or away
      const d = D[i];
      let lit = 0;
      if (d < bevel) {
        const gxv = (D[i + 1] ?? d) - (D[i - 1] ?? d), gyv = (D[i + W] ?? d) - (D[i - W] ?? d);
        const len = Math.hypot(gxv, gyv) || 1;
        // the normal points out of the shape: -gradient
        const nx = -gxv / len, ny = -gyv / len;
        lit = (nx * -0.62 + ny * -0.78) * (1 - d / bevel);
      }
      // the engraved inset line (a dark groove with a lit lower lip)
      const inG = Math.abs(d - groove) < S * 0.14 ? -0.55 : Math.abs(d - groove - S * 0.24) < S * 0.1 ? 0.25 : 0;
      let r = c[0] + gr, gg = c[1] + gr, b = c[2] + gr;
      const k = lit > 0 ? 1 + lit * 0.9 : 1 + lit * 0.75;
      r *= k; gg *= k; b *= k;
      // the sun's warm lip along the upper edges
      if (lit > 0.35) { r += 60 * lit; gg += 34 * lit; b += 6 * lit; }
      if (inG && d > groove * 0.6) { const kk = 1 + inG; r *= kk; gg *= kk; b *= kk; }
      p[o] = clamp(r); p[o + 1] = clamp(gg); p[o + 2] = clamp(b); p[o + 3] = 255;
    } else if (E[i]) {
      // the side: dark gunmetal, lighter at the face (the edge catches light), a rim of planet-blue at the far edge
      let k = 0; for (let s = 1; s <= ext; s++) { const X = Math.round(x - s * dx), Y = Math.round(y - s * dy); if (X >= 0 && Y >= 0 && F[Y * W + X]) { k = s / ext; break; } }
      const gr = gAt(x * 0.5, y * 3) * 18;
      const base = lerp(92, 24, Math.pow(k, 0.7));
      p[o] = clamp(base * 0.92 + gr + (k > 0.86 ? 20 : 0)); p[o + 1] = clamp(base * 0.98 + gr + (k > 0.86 ? 34 : 0)); p[o + 2] = clamp(base * 1.1 + gr + (k > 0.86 ? 52 : 0)); p[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  // the glint's mask: the face only, at CSS resolution
  const mk = document.createElement('canvas'); mk.width = Math.ceil(W / dpr); mk.height = Math.ceil(H / dpr);
  { const mg = mk.getContext('2d')!, fm = document.createElement('canvas'); fm.width = W; fm.height = H; const fg = fm.getContext('2d')!, fi = fg.createImageData(W, H); for (let i = 0; i < W * H; i++) if (F[i]) fi.data[i * 4 + 3] = 255; fg.putImageData(fi, 0, 0); mg.drawImage(fm, 0, 0, mk.width, mk.height); }
  return { cv, mask: mk.toDataURL(), cssW: W / dpr, cssH: H / dpr, faceTop: faceTop / dpr, faceH: faceH / dpr };
}

/** an engraved rule with a brass stud at its far end (for the programme line); w x 8 CSS px at the device ratio */
export function ruleCanvas(w: number, flip = false, dpr = Math.max(1, Math.min(3, devicePixelRatio || 1))): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(10 * dpr);
  c.style.width = w + 'px'; c.style.height = '10px';
  const g = c.getContext('2d')!; g.scale(dpr, dpr);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(flip ? 1 : 0, 'rgba(232,176,96,0)'); grad.addColorStop(flip ? 0.3 : 0.7, 'rgba(232,176,96,0.85)'); grad.addColorStop(flip ? 0 : 1, 'rgba(255,214,140,1)');
  g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(0, 4, w, 3);
  g.fillStyle = grad; g.fillRect(0, 4, w, 1);
  g.fillStyle = 'rgba(255,230,180,0.25)'; g.fillRect(0, 6, w, 1);
  // the stud: a small brass diamond
  const x = flip ? 5 : w - 5;
  g.save(); g.translate(x, 5); g.rotate(Math.PI / 4);
  g.fillStyle = '#07080b'; g.fillRect(-4, -4, 8, 8);
  const sg = g.createLinearGradient(-3, -3, 3, 3); sg.addColorStop(0, '#ffe7a8'); sg.addColorStop(0.5, '#d89a3a'); sg.addColorStop(1, '#6a4416');
  g.fillStyle = sg; g.fillRect(-3, -3, 6, 6);
  g.restore();
  return c;
}
