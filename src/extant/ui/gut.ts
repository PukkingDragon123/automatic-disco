// The stomach as an anatomical cutaway (DESIGN.md 4, 5): every swallowed chunk drops down the oesophagus and settles
// in the stomach as its own piece, sized by what is left of it, and shrinks, pales and frays as it digests (the pieces
// are sim/stomach.ts's own, read through the player). Gastric fluid rises to the fullness line; past the brim it is
// drawn in the accent (vomit waits at 105 %). Below, the bowel fills from the vent back along its coils and nudges the
// player when it is time to pass it (P).
import type { Creature } from '../game/creature';
import { FOOD, type Piece, type FoodKind } from '../sim/stomach';
import { svg, clamp, damp, keyCap } from './ink';
import { learned } from './prefs';

type Pt = [number, number];
/** a closed or open Catmull-Rom spline through the points, as cubic Béziers and as a polyline */
function spline(pts: Pt[], closed: boolean): { d: string; poly: Pt[] } {
  const n = pts.length, at = (i: number) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  const poly: Pt[] = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
    for (let k = 0; k < 8; k++) {
      const t = k / 8, u = 1 - t;
      poly.push([u * u * u * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p2[0], u * u * u * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p2[1]]);
    }
  }
  if (!closed) poly.push(pts[n - 1]);
  return { d: closed ? d + 'Z' : d, poly };
}
const along = (poly: Pt[], t: number): Pt => {
  const f = clamp(t) * (poly.length - 1), i = Math.min(poly.length - 2, Math.floor(f)), k = f - i;
  return [poly[i][0] + (poly[i + 1][0] - poly[i][0]) * k, poly[i][1] + (poly[i + 1][1] - poly[i][1]) * k];
};

// ------------------------------------------------------------------------------------------------ the anatomy (220 × 150)
const STOMACH: Pt[] = [[52, 33], [41, 26], [29, 33], [23, 50], [23, 72], [31, 96], [49, 115], [76, 124], [104, 121], [127, 110], [142, 96], [151, 84], [156, 76],
  [154, 68], [145, 69], [131, 77], [113, 85], [93, 87], [77, 80], [69, 66], [66, 48], [64, 37]];
const GULLET: Pt[] = [[44, -6], [47, 10], [53, 24], [58, 36], [60, 44]];
const DUODENUM: Pt[] = [[150, 72], [163, 70], [172, 76], [176, 88]];
const BOWEL: Pt[] = [[176, 88], [177, 100], [168, 106], [157, 110], [152, 120], [158, 130], [172, 132], [190, 131], [203, 126], [208, 114], [204, 102], [194, 98], [188, 106],
  [192, 116], [204, 121], [214, 128], [215, 140], [207, 146]];
const S = spline(STOMACH, true), G = spline(GULLET, false), D = spline(DUODENUM, false), B = spline(BOWEL, false);
// interior bounds for the fluid
let yTop = 1e9, yBot = -1e9;
for (const [, y] of S.poly) { yTop = Math.min(yTop, y); yBot = Math.max(yBot, y); }
// the area inside (shoelace): a full stomach packs its pieces into ~60 % of it
let AREA = 0;
for (let i = 0; i < S.poly.length; i++) { const a = S.poly[i], b = S.poly[(i + 1) % S.poly.length]; AREA += a[0] * b[1] - b[0] * a[1]; }
AREA = Math.abs(AREA) / 2;
function inside(x: number, y: number) {
  let c = false; const P = S.poly;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
/** the nearest point of the wall and the distance to it */
function wall(x: number, y: number): [number, number, number] {
  let bd = 1e9, bx = x, by = y; const P = S.poly;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L = ex * ex + ey * ey;
    const t = L > 0 ? clamp(((x - a[0]) * ex + (y - a[1]) * ey) / L) : 0, px = a[0] + ex * t, py = a[1] + ey * t, d = Math.hypot(x - px, y - py);
    if (d < bd) { bd = d; bx = px; by = py; }
  }
  return [bx, by, bd];
}

// ------------------------------------------------------------------------------------------------ the pieces' look
const rnd = (s: number) => { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const hexc = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const CHYME = [120, 98, 62];
/** the muted pigment of a food (the sim's colour, toned toward sepia) */
function pigment(kind: FoodKind, digested: number, tox: number) {
  const c = hexc(FOOD[kind].col), k = 0.25 + digested * 0.55;
  let r = c[0] * (1 - k) + CHYME[0] * k, g = c[1] * (1 - k) + CHYME[1] * k, b = c[2] * (1 - k) + CHYME[2] * k;
  if (tox > 0.3) { r = r * 0.7 + 90 * 0.3; g = g * 0.7 + 110 * 0.3; b = b * 0.7 + 50 * 0.3; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
/** an irregular lump at radius 10 */
function lump(seed: number, kind: FoodKind): string {
  const n = kind === 'bone' ? 7 : 9, pts: Pt[] = [];
  const stretch = kind === 'bone' ? 1.45 : kind === 'grass' || kind === 'leaf' ? 1.25 : 1.08;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 10 * (0.78 + rnd(seed + i) * 0.34);
    pts.push([+(Math.cos(a) * r * stretch).toFixed(2), +(Math.sin(a) * r / stretch).toFixed(2)]);
  }
  return spline(pts, true).d;
}
/** what the inside of a lump shows: fibres, a midrib, a seed, a marrow hole */
function grain(kind: FoodKind, seed: number): string {
  const j = (k: number) => (rnd(seed + k) - 0.5) * 3;
  switch (kind) {
    case 'meat': case 'carrion': return `M-6 ${-3 + j(1)}c3 -2 8 -2 12 0M-7 ${1 + j(2)}c4 -2 9 -1.5 13 .5M-4 ${5 + j(3)}c3 -1 6 -1 8 0`;
    case 'organ': return 'M-5 -2c2 -3 7 -3 9 0M-3 3c2 1 5 1 7 -1';
    case 'fat': return 'M-4 -3a2 2 0 1 0 .1 0M2 1a2.6 2.6 0 1 0 .1 0';
    case 'bone': return 'M-8 0h16M-9 -2.5a2.5 2.5 0 1 0 0 5M9 -2.5a2.5 2.5 0 1 1 0 5';
    case 'leaf': return 'M-9 2 8 -2M-3 0.6l-2 -4M2 -0.6l-1.5 -4M-2 1l2 3.6';
    case 'grass': return 'M-8 3c5 -4 10 -5 16 -6M-7 -1c4 -2 8 -3 13 -3M-5 5c4 -2 7 -3 11 -3';
    case 'fruit': return 'M0 -6c1 -2 3 -3 4 -3M-2.2 1a1.4 1.4 0 1 0 .1 0M2.4 -1a1.1 1.1 0 1 0 .1 0';
    default: return '';
  }
}

interface Lump { p: Piece; g: SVGGElement; body: SVGPathElement; gr: SVGPathElement; x: number; y: number; vx: number; vy: number; r: number; a: number; seed: number; drop: number; gone: number }

export class Gut {
  readonly root: HTMLElement;
  private s: SVGSVGElement; private fluid: SVGRectElement; private level: SVGLineElement; private pct: SVGTextElement; private lumps: SVGGElement;
  private bowelFill: SVGPathElement; private seeds: SVGPathElement; private bowelG: SVGGElement; private vent: SVGGElement; private wallPath: SVGPathElement;
  private key: HTMLElement; private legend: HTMLElement;
  private live = new Map<Piece, Lump>();
  private seq = 0; private fillK = 0; private bowK = 0; private last = 0; private lastLoad = 0; private bolus: { t: number; c: SVGCircleElement }[] = [];
  private legendTxt = '';
  constructor(parent: HTMLElement) {
    const r = (this.root = document.createElement('div')); r.className = 'x-gut'; parent.appendChild(r);
    const s = (this.s = svg('svg', { viewBox: '0 -8 222 158', class: 'x-gut-svg' }, r));
    const defs = svg('defs', {}, s);
    const clip = svg('clipPath', { id: 'x-gut-in' }, defs); svg('path', { d: S.d }, clip);
    const hat = svg('pattern', { id: 'x-gut-hatch', width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' }, defs);
    svg('line', { x1: 0, y1: 0, x2: 0, y2: 4, class: 'hl' }, hat);
    // the gullet and the duodenum: tubes drawn as a wall stroke with the lumen inside
    for (const d of [G.d, D.d]) { svg('path', { d, class: 'tube-w' }, s); svg('path', { d, class: 'tube-l' }, s); }
    // the bowel
    this.bowelG = svg('g', { class: 'bowel' }, s);
    svg('path', { d: B.d, class: 'tube-w b' }, this.bowelG); svg('path', { d: B.d, class: 'tube-l b' }, this.bowelG);
    this.bowelFill = svg('path', { d: B.d, class: 'bowel-fill', pathLength: 1 }, this.bowelG);
    this.seeds = svg('path', { d: B.d, class: 'bowel-seeds', pathLength: 1 }, this.bowelG);
    this.vent = svg('g', { class: 'vent' }, s);
    const e = B.poly[B.poly.length - 1];
    svg('circle', { cx: e[0], cy: e[1], r: 2.6 }, this.vent);
    // the stomach: wall hatching, the fluid, the pieces, the wall line on top
    const sg = svg('g', { 'clip-path': 'url(#x-gut-in)' }, s);
    svg('path', { d: S.d, class: 'lining' }, sg);
    this.fluid = svg('rect', { x: 0, y: yBot, width: 222, height: 0, class: 'fluid' }, sg);
    this.level = svg('line', { x1: 0, x2: 222, y1: yBot, y2: yBot, class: 'level' }, sg);
    this.lumps = svg('g', {}, sg);
    this.wallPath = svg('path', { d: S.d, class: 'wall' }, s);
    svg('path', { d: S.d, class: 'wall2' }, s);
    // the brim (100 %) and the scale beside the stomach
    const sc = svg('g', { class: 'scale' }, s);
    for (let i = 0; i <= 4; i++) { const y = this.yAt(i / 4); svg('line', { x1: 9, x2: i % 2 ? 12 : 15, y1: y, y2: y }, sc); }
    svg('line', { x1: 9, x2: 9, y1: this.yAt(0), y2: this.yAt(1) }, sc);
    this.pct = svg('text', { x: 5, y: yBot, class: 'pct', 'text-anchor': 'end' }, s);
    this.key = document.createElement('div'); this.key.className = 'x-gut-key'; r.appendChild(this.key);
    this.key.innerHTML = `${keyCap('P')}<svg viewBox="0 0 24 24" class="x-ico"><path d="M7 18.6c-2.4 0-3.2-2.6-1.4-3.6-1-1.6.4-3.2 2-2.8-.2-1.8 1.8-3 3.4-2 .6-1.6 3-1.6 3.6 0 1.6-.8 3.4.6 2.8 2.4 1.6 0 2.6 1.8 1.6 3.2 1.6 1-.4 3.6-2.4 3.6z"/></svg>`;
    this.legend = document.createElement('div'); this.legend.className = 'x-gut-legend'; r.appendChild(this.legend);
  }
  /** the fluid's surface for a fill fraction (0 the floor, 1 the brim) */
  private yAt(f: number) { return yBot - 6 - (yBot - yTop - 20) * clamp(f, 0, 1.25); }
  update(P: Creature, now: number) {
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016); this.last = now;
    const st = P.st, cap = Math.max(1e-3, st.cap);
    // the fluid rises with the fill; the line and its figure
    this.fillK = damp(this.fillK, st.fill, 5, dt);
    const y = this.yAt(this.fillK), over = st.fill > 1;
    this.fluid.setAttribute('y', y.toFixed(1)); this.fluid.setAttribute('height', (yBot + 4 - y).toFixed(1));
    this.level.setAttribute('y1', y.toFixed(1)); this.level.setAttribute('y2', y.toFixed(1));
    const water = st.pieces.reduce((s, p) => s + (p.kind === 'water' ? p.mass * (1 - p.digested) : 0), 0);
    this.fluid.classList.toggle('wet', water > st.load * 0.4 && water > 0.01);
    this.pct.setAttribute('y', (y + 3.5).toFixed(1)); this.pct.textContent = `${Math.round(st.fill * 100)}%`;
    this.root.classList.toggle('over', over); this.root.classList.toggle('urge', !!st.urge);
    // a bolus runs down the gullet whenever the load jumps
    if (st.load > this.lastLoad + cap * 0.02) this.gulp();
    this.lastLoad = st.load;
    // the pieces: new ones drop in, gone ones dissolve away
    const seen = new Set<Piece>();
    const unit = Math.sqrt((AREA * 0.6) / Math.PI);
    for (const p of st.pieces) {
      if (p.kind === 'water') continue;
      seen.add(p);
      let L = this.live.get(p);
      if (!L) L = this.add(p);
      L.r = damp(L.r, Math.max(1.4, unit * Math.sqrt((p.mass * (1 - p.digested)) / cap)), 4, dt);
    }
    for (const [p, L] of this.live) if (!seen.has(p)) { L.gone += dt; L.r = damp(L.r, 0, 3, dt); if (L.gone > 1.2) { L.g.remove(); this.live.delete(p); } }
    this.physics(dt, now);
    for (const L of this.live.values()) {
      const p = L.p, d = p.digested;
      L.g.setAttribute('transform', `translate(${L.x.toFixed(1)} ${L.y.toFixed(1)}) rotate(${(L.a * 57.3).toFixed(0)}) scale(${(L.r / 10).toFixed(3)})`);
      if ((this.seq + L.seed) % 6 === 0 || L.gone) {
        L.body.setAttribute('fill', pigment(p.kind, d, p.tox));
        L.body.style.strokeDasharray = d > 0.25 ? `${(5 * (1 - d) + 1).toFixed(1)} ${(d * 4).toFixed(1)}` : '';
        L.g.style.opacity = String(L.gone ? Math.max(0, 1 - L.gone) : 0.55 + 0.45 * (1 - d));
        L.gr.style.opacity = String(Math.max(0, 0.85 - d * 1.2));
      }
    }
    this.seq++;
    // boluses in flight
    for (const b of this.bolus) { b.t += dt / 0.45; const [x, yy] = along(G.poly, b.t); b.c.setAttribute('cx', x.toFixed(1)); b.c.setAttribute('cy', yy.toFixed(1)); }
    while (this.bolus.length && this.bolus[0].t >= 1) this.bolus.shift()!.c.remove();
    // the bowel: filled from the vent back, coloured by what made it
    const bf = clamp(st.bowelFill);
    this.bowK = damp(this.bowK, bf, 3, dt);
    const k = this.bowK;
    this.bowelFill.style.strokeDasharray = `0 ${(1 - k).toFixed(4)} ${k.toFixed(4)} 1`;
    this.seeds.style.strokeDasharray = st.bowelSeeds > 0.01 ? `0 ${(1 - k).toFixed(4)} ${k.toFixed(4)} 1` : '0 1';
    const meat = st.bowel > 0 ? clamp(st.bowelMeat / st.bowel) : 0.5;
    this.bowelFill.style.stroke = `rgb(${(96 - meat * 40) | 0},${(92 - meat * 52) | 0},${(52 - meat * 22) | 0})`;
    const ready = bf >= 0.25, nudge = bf >= 0.6, burst = bf >= 0.85;
    this.root.classList.toggle('ready', ready); this.root.classList.toggle('nudge', nudge); this.root.classList.toggle('burst', burst);
    this.key.classList.toggle('learned', learned('p') && !nudge);
    // the legend: what is in there, heaviest first
    const by = new Map<FoodKind, number>();
    for (const p of st.pieces) by.set(p.kind, (by.get(p.kind) ?? 0) + p.mass * (1 - p.digested));
    const top = [...by.entries()].filter(([, m]) => m > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const txt = top.map(([k2]) => k2).join(',');
    if (txt !== this.legendTxt) {
      this.legendTxt = txt;
      this.legend.innerHTML = top.map(([k2]) => `<span><i style="background:${pigment(k2, 0, 0)}"></i>${k2}</span>`).join('');
    }
  }
  private add(p: Piece): Lump {
    const seed = ++this.seq * 7.31 + Math.random() * 100;
    const g = svg('g', { class: 'lump' }, this.lumps);
    const body = svg('path', { d: lump(seed, p.kind), class: 'lb' }, g);
    const gr = svg('path', { d: grain(p.kind, seed), class: 'lg' }, g);
    // it arrives from the gullet's mouth (the first frame of a run lays the old contents straight in)
    const fresh = this.seq > 2;
    const [x, y] = fresh ? along(G.poly, 1) : [50 + Math.random() * 60, 90 + Math.random() * 20];
    const L: Lump = { p, g, body, gr, x, y, vx: fresh ? 18 : 0, vy: fresh ? 46 : 0, r: fresh ? 3 : 6, a: Math.random() * 6, seed: Math.floor(seed), drop: 0, gone: 0 };
    this.live.set(p, L);
    return L;
  }
  private gulp() {
    const c = svg('circle', { r: 3.4, class: 'bolus' }, this.s);
    this.bolus.push({ t: 0, c });
  }
  private physics(dt: number, now: number) {
    const L = [...this.live.values()], n = L.length, t = now / 1000;
    const steps = 2, h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const a of L) {
        // gravity, the slow churn of the wall (toward the pylorus), the drag of the fluid
        a.vy += 70 * h;
        a.vx += Math.sin(t * 1.1 + a.y * 0.06) * 9 * h + (a.x < 120 ? 2.5 : -1) * h;
        const f = Math.exp(-2.6 * h); a.vx *= f; a.vy *= f;
        a.x += a.vx * h; a.y += a.vy * h; a.a += a.vx * h * 0.03;
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = L[i], b = L[j], dx = b.x - a.x, dy = b.y - a.y, m = (a.r + b.r) * 0.92, d2 = dx * dx + dy * dy;
        if (d2 >= m * m || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = (m - d) / 2, ux = dx / d, uy = dy / d, wa = b.r * b.r / (a.r * a.r + b.r * b.r);
        a.x -= ux * push * wa * 2; a.y -= uy * push * wa * 2; b.x += ux * push * (1 - wa) * 2; b.y += uy * push * (1 - wa) * 2;
        const rv = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rv < 0) { a.vx += ux * rv * 0.5; a.vy += uy * rv * 0.5; b.vx -= ux * rv * 0.5; b.vy -= uy * rv * 0.5; }
      }
      for (const a of L) {
        const [wx, wy, d] = wall(a.x, a.y), inn = inside(a.x, a.y), want = Math.min(a.r * 0.9, 14);
        if (inn && d >= want) continue;
        // pushed back inside, along the wall's inward normal
        let nx = a.x - wx, ny = a.y - wy, nl = Math.hypot(nx, ny);
        if (!inn) { nx = -nx; ny = -ny; }
        if (nl < 1e-4) { nx = 80 - a.x; ny = 95 - a.y; nl = Math.hypot(nx, ny); }
        nx /= nl || 1; ny /= nl || 1;
        a.x = wx + nx * want; a.y = wy + ny * want;
        const vn = a.vx * nx + a.vy * ny;
        if (vn < 0) { a.vx -= vn * nx * 1.4; a.vy -= vn * ny * 1.4; }
      }
    }
  }
  dispose() { this.root.remove(); }
}
