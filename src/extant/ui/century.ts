// CENTURY (DESIGN.md 3): the hundred years after the run, played out. Two hundred futures run at once
// (sim/century.ts). The years tick from 0 to 100 while the band of futures (where 80 % of them fell) and the median
// fate draw on in step; the median century's events land on the line as they happen and slide into the margin, and
// the trait each one tests moves on the selection bars; the range spreads and thins over the Hollow River map as a
// wash of ochre. Then the odds count up across the two hundred futures and the verdict is stamped. A click shows the
// end at once.
import { century, MAP, YEARS, type CenturyResult, type CEvent } from '../sim/century';
import { TRAIT_NAME, TRAITS, type Genome, type Trait } from '../sim/genome';
import { SPECIES } from '../sim/species';
import { Rand } from '../../core/rand';
import type { RunEnd } from '../game/play';
import { el, svg, ico, clamp, lerp, ease, countUp, roman, drawGlyph, howDied } from './ink';
import { Stage, live } from './prefs';
import { drawing } from './specimen';

export interface CenturyHooks { next(res: CenturyResult, genome: Genome): void; fresh(): void; title(): void }
export type Shown = 'THRIVING' | 'ESTABLISHED' | 'ENDANGERED' | 'EXTINCT';
/** the stamp: the sim's verdict, EXTANT read as established, or thriving when nearly every future lives and the
 *  median line has grown well past what was left */
export function shownVerdict(res: CenturyResult): Shown {
  if (res.verdict !== 'EXTANT') return res.verdict;
  const p0 = Math.max(1, res.input.pop), p1 = res.median.pop[YEARS];
  return res.p >= 0.9 && p1 >= Math.max(12, p0 * 1.5) ? 'THRIVING' : 'ESTABLISHED';
}
const EV_TRAIT: Record<string, Trait> = { drought: 'heat', heat: 'heat', flood: 'stamina', cold: 'cold', plague: 'immune', apex: 'armour', famine: 'diet', bloom: 'fertility' };
const EV_COL: Record<string, string> = { drought: '#c99a55', heat: '#d08a4a', flood: '#7d9cb0', cold: '#9fb6c4', plague: '#b8a64e', apex: '#d2512f', famine: '#b07f4e', bloom: '#98a86a' };
const T_IN = 1.5, T_RUN = 9.5, T_ODDS = 1.4;
const T_END = T_IN + T_RUN + 0.25, T_STAMP = T_END + T_ODDS + 0.1;
// the plates (design px on the 1280×720 stage)
const CW = 760, CH = 292, MW = 248, N = 63;
const INK = '#0d0c09', BONE = '#ece5d3', DIM = '#b5ac97', FAINT = '#7c7464', OCHRE = '#c49653';

const at = (a: number[], y: number) => { const i = Math.floor(y), f = y - i; return i >= a.length - 1 ? a[a.length - 1] : lerp(a[i], a[i + 1], f); };
function niceTop(v: number) {
  const raw = Math.max(6, v) * 1.12, e = Math.pow(10, Math.floor(Math.log10(raw / 4)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * e).find((s) => raw / s <= 5) ?? 10 * e;
  return { top: Math.ceil(raw / step) * step, step };
}
/** marching squares over an n×n field sampled every s px: the iso-line at v as segments on the current path */
function iso(F: Float32Array, n: number, v: number, s: number, c: CanvasRenderingContext2D) {
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = F[j * n + i], b = F[j * n + i + 1], cc = F[(j + 1) * n + i + 1], d = F[(j + 1) * n + i];
    const k = (a > v ? 8 : 0) | (b > v ? 4 : 0) | (cc > v ? 2 : 0) | (d > v ? 1 : 0);
    if (k === 0 || k === 15) continue;
    const x = i * s, y = j * s;
    const T = () => [x + (s * (v - a)) / (b - a), y], R = () => [x + s, y + (s * (v - b)) / (cc - b)];
    const B = () => [x + (s * (v - d)) / (cc - d), y + s], L = () => [x, y + (s * (v - a)) / (d - a)];
    const seg = (p: number[], q: number[]) => { c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); };
    switch (k) {
      case 1: case 14: seg(L(), B()); break;
      case 2: case 13: seg(B(), R()); break;
      case 3: case 12: seg(L(), R()); break;
      case 4: case 11: seg(T(), R()); break;
      case 6: case 9: seg(T(), B()); break;
      case 7: case 8: seg(L(), T()); break;
      case 5: seg(L(), B()); seg(T(), R()); break;
      case 10: seg(L(), T()); seg(B(), R()); break;
    }
  }
}
interface Win { x0: number; z0: number; s: number }
/** a 24×24 cell grid resampled to N×N over the window shown (bilinear, cell centres at k+0.5), optionally softened */
function resample(src: ArrayLike<number>, w: Win, blur = 0): Float32Array {
  const F = new Float32Array(N * N), get = (x: number, z: number) => src[clamp(z, 0, MAP - 1) * MAP + clamp(x, 0, MAP - 1)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = w.x0 + (i / (N - 1)) * w.s - 0.5, v = w.z0 + (j / (N - 1)) * w.s - 0.5, x = Math.floor(u), z = Math.floor(v), fx = u - x, fz = v - z;
    F[j * N + i] = lerp(lerp(get(x, z), get(x + 1, z), fx), lerp(get(x, z + 1), get(x + 1, z + 1), fx), fz);
  }
  for (let p = 0; p < blur; p++) {
    const G = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0, w = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; s += F[jj * N + ii]; w++; }
      G[j * N + i] = s / w;
    }
    F.set(G);
  }
  return F;
}

export class CenturyView {
  readonly root: HTMLElement;
  res: CenturyResult | null = null;
  private stage: Stage; private raf = 0; private t0 = 0; private skipT = 0; private alive = true;
  private cv!: HTMLCanvasElement; private mv!: HTMLCanvasElement; private mapBase: HTMLCanvasElement | null = null;
  private occ: Float32Array[] = []; private wash = document.createElement('canvas'); private win: Win = { x0: 0, z0: 0, s: MAP };
  /** which events get a glyph and which a count of the dead (the rest are ticks): no two glyphs or counts collide */
  private evGlyph = new Set<CEvent>(); private evDead = new Set<CEvent>();
  private yrNum!: HTMLElement; private dial!: SVGPathElement; private bars: { k: Trait; row: HTMLElement; fill: HTMLElement; mk: HTMLElement; d: HTMLElement; last: string }[] = [];
  private evList!: HTMLElement; private shownEv = 0; private evT = new Map<CEvent, number>();
  private mapYr!: HTMLElement; private mapCells!: HTMLElement; private dots: SVGCircleElement[] = []; private order: number[] = [];
  private pctEl!: HTMLElement; private oddsTxt!: HTMLElement; private stampEl!: HTMLElement; private acts!: HTMLElement;
  private phase = 0; private lastYear = -1; private lastLit = -1; private genome: Genome | null = null;
  constructor(parent: HTMLElement, readonly end: RunEnd, readonly hooks: CenturyHooks, readonly onDone: (r: CenturyResult, genome: Genome) => number) {
    this.stage = new Stage(parent, 'x-cent');
    this.root = this.stage.root;
    // compute after the first paint, so the ink of the death carries straight on
    setTimeout(() => { if (this.alive) this.build(); }, 40);
  }
  private build() {
    const end = this.end, sp = SPECIES[end.sp], S = this.stage.box;
    const res = (this.res = century(end.input));
    this.genome = this.descendant(res);
    const verdict = shownVerdict(res);
    // ---- the head: the title, who and how, the year
    const hd = el('div', 'hd', S);
    el('div', 'ttl x-sc', hd, 'Century');
    el('div', 'sub', hd, `<span class="x-sc">${sp.name}</span> · generation ${roman(end.gen)} · ${live.epitaph ?? howDied(end.cause)} · <span class="x-num">${end.minutes.toFixed(0)}′</span> lived · <span class="x-num">${Math.round(end.input.pop)}</span> left behind`);
    const fig = el('div', 'fig', S);
    void drawing(end.sp, end.input.genome).then((d) => { if (d && this.alive) fig.innerHTML = `<img src="${d.url}" alt="">`; });
    const yr = el('div', 'yr', S);
    const ds = svg('svg', { viewBox: '-25 -25 50 50', class: 'dial' }, yr);
    svg('circle', { r: 21, class: 'ring' }, ds);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; svg('line', { x1: Math.sin(a) * 17.5, y1: -Math.cos(a) * 17.5, x2: Math.sin(a) * 21, y2: -Math.cos(a) * 21, class: 'tk' }, ds); }
    this.dial = svg('path', { class: 'arc' }, ds);
    const yt = el('div', 'yt', yr, `<span class="x-sc">year</span><b class="x-num">${end.year}</b>`);
    this.yrNum = yt.querySelector('b')!;
    // ---- the chart
    const ch = el('div', 'chart', S);
    this.cv = el('canvas', '', ch); this.cv.style.width = CW + 'px'; this.cv.style.height = CH + 'px';
    this.stampEl = el('div', `x-stamp ${verdict.toLowerCase()}`, S, `<b class="x-sc">${verdict}</b><i>${Math.round(res.p * res.runs)} of ${res.runs} futures</i>`);
    // ---- selection: the six traits the century moved most
    const sel = el('div', 'sel', S);
    el('div', 'h', sel, '<span class="x-sc">Selection</span><i class="rule"></i>');
    const keys = TRAITS.filter((k) => res.start[k] !== undefined).sort((a, b) => Math.abs(res.end[b] - res.start[b]) - Math.abs(res.end[a] - res.start[a])).slice(0, 6);
    for (const k of keys) {
      const s = res.start[k];
      const row = el('div', 'tr', sel, `<span class="x-sc nm">${TRAIT_NAME[k]}</span><span class="trk"><i class="fill"></i><b class="st" style="left:${(s * 100).toFixed(1)}%"></b><b class="mk"></b></span><span class="x-num d">±0</span>`);
      this.bars.push({ k, row, fill: row.querySelector('.fill')!, mk: row.querySelector('.mk')!, d: row.querySelector('.d')!, last: '' });
    }
    // ---- the median century, as it happens
    const evs = el('div', 'evs', S);
    el('div', 'h', evs, '<span class="x-sc">The median century</span><i class="rule"></i>');
    this.evList = el('div', 'list', evs);
    // ---- the range, on the map of Hollow River
    const pl = el('div', 'plate map', S);
    this.mv = el('canvas', '', pl); this.mv.style.width = MW + 'px'; this.mv.style.height = MW + 'px';
    const cap = el('div', 'cap', pl, `<i>Hollow River</i><span class="x-sc">range</span><span class="x-num cells"></span><span class="x-sc">year</span><span class="x-num my"></span>`);
    this.mapCells = cap.querySelector('.cells')!; this.mapYr = cap.querySelector('.my')!;
    el('div', 'north', pl, '<svg viewBox="0 0 20 34"><path d="M10 2 15 26 10 21 5 26z"/><path d="M10 2 10 21 5 26z" class="f"/></svg><span class="x-sc">n</span>');
    // the window: the range's whole century with a margin, never closer than ten cells
    let x0 = MAP, x1 = 0, z0 = MAP, z1 = 0;
    for (const m of res.median.maps) for (let i = 0; i < m.length; i++) if (m[i]) { const x = i % MAP, z = (i / MAP) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (x1 < x0) { x0 = x1 = z0 = z1 = MAP / 2; }
    const ws = clamp(Math.max(x1 - x0, z1 - z0) + 1 + 7, 10, MAP), cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2;
    this.win = { x0: clamp(cx - ws / 2, 0, MAP - ws), z0: clamp(cz - ws / 2, 0, MAP - ws), s: ws };
    this.occ = res.median.maps.map((m) => resample(m, this.win, 2));
    this.pickEvents(res);
    // ---- the odds: two hundred futures as dots
    const od = el('div', 'odds', S);
    el('div', 'h', od, '<span class="x-sc">Odds</span><i class="rule"></i>');
    const grid = svg('svg', { viewBox: '0 0 219 109', class: 'dots' }, el('div', 'row', od));
    for (let i = 0; i < res.runs; i++) this.dots.push(svg('circle', { cx: 4.5 + (i % 20) * 11, cy: 4.5 + Math.floor(i / 20) * 11, r: 3.1 }, grid));
    this.order = new Rand(end.input.seed ^ 0x51).shuffle([...Array(res.runs).keys()]);
    const big = el('div', 'big', od.querySelector('.row')!, `<b class="x-num pct">0</b><span class="x-num u">%</span><i class="t">of ${res.runs} futures</i>`);
    this.pctEl = big.querySelector('.pct')!; this.oddsTxt = big.querySelector('.t')!;
    // ---- what was left behind
    const f = end.input, lf = el('div', 'left', S);
    el('div', 'h', lf, '<span class="x-sc">Left behind</span><i class="rule"></i>');
    const fact = (icon: string, v: string, k: string) => `<span class="fc">${ico(icon)}<b class="x-num">${v}</b><i class="x-sc">${k}</i></span>`;
    el('div', 'fs', lf, fact('survivors', String(Math.round(f.pop)), 'alive') + fact('adults', String(f.adults), 'adults') + fact('diversity', `${Math.round(f.diversity * 100)}%`, 'diversity')
      + fact('range', String(f.cells), 'cells') + fact('den', f.den ? '✓' : '–', 'den') + fact('food', `${Math.round(f.food * 100)}%`, 'food'));
    // ---- what next
    const acts = (this.acts = el('div', 'acts', S));
    const btn = (label: string, sub: string, fn: () => void, cls = '', icon = '') => {
      const b = el('button', `x-btn ${cls}`, acts, `${icon ? ico(icon) : ''}<span>${label}${sub ? `<small>${sub}</small>` : ''}</span>`); b.onclick = (e) => { e.stopPropagation(); fn(); }; return b;
    };
    const g = this.genome;
    if (res.verdict !== 'EXTINCT') btn('Continue the lineage', `generation ${roman(end.gen + 1)} · year ${end.year + 100}`, () => this.hooks.next(res, g), 'primary', 'lineage');
    btn('A new species', '', () => this.hooks.fresh(), res.verdict === 'EXTINCT' ? 'primary' : '', 'specimen');
    btn('Title', '', () => this.hooks.title(), 'quiet');
    el('div', 'ep', acts, `${ico('ep')}<b class="x-num">+0</b><span class="x-sc">evolution</span>`);
    el('div', 'skip x-sc', S, 'click to see the end');
    // a click skips to the end of the years
    this.root.addEventListener('click', () => { const t = this.now(); if (t < T_END) this.skipT += T_END - t; });
    this.stage.onFit = () => { this.size(); this.drawChart(this.yNow()); this.drawMap(this.yNow()); };
    this.size();
    this.t0 = performance.now();
    this.root.classList.add('go');
    const frame = () => { if (!this.alive) return; this.frame(); if (this.phase < 3) this.raf = requestAnimationFrame(frame); };
    this.raf = requestAnimationFrame(frame);
  }
  private now() { return (performance.now() - this.t0) / 1000 + this.skipT; }
  private yNow() { return YEARS * ease.glide(clamp((this.now() - T_IN) / T_RUN)); }
  private size() {
    const px = this.stage.px;
    for (const [c, w, h] of [[this.cv, CW, CH], [this.mv, MW, MW]] as const) if (c && c.width !== Math.round(w * px)) { c.width = Math.round(w * px); c.height = Math.round(h * px); }
    this.mapBase = null;
  }
  private frame() {
    const res = this.res!, t = this.now(), y = this.yNow();
    // the year
    const yi = Math.floor(y);
    if (yi !== this.lastYear) { this.lastYear = yi; this.yrNum.textContent = String(this.end.year + yi); }
    const k = y / YEARS, a = Math.min(k, 0.9995) * Math.PI * 2;
    this.dial.setAttribute('d', k > 0.001 ? `M0 -21A21 21 0 ${k > 0.5 ? 1 : 0} 1 ${(Math.sin(a) * 21).toFixed(2)} ${(-Math.cos(a) * 21).toFixed(2)}` : '');
    this.drawChart(y); this.drawMap(y);
    // selection
    const T = res.median.traits, ti = y / 10;
    for (const b of this.bars) {
      const s = res.start[b.k], v = at(T.map((x) => x[b.k]), ti);
      b.fill.style.left = `${(Math.min(s, v) * 100).toFixed(2)}%`; b.fill.style.width = `${(Math.abs(v - s) * 100).toFixed(2)}%`;
      b.mk.style.left = `${(v * 100).toFixed(2)}%`;
      const dd = Math.round((v - s) * 100), txt = dd === 0 ? '±0' : `${dd > 0 ? '+' : '−'}${Math.abs(dd)}`;
      if (txt !== b.last) { b.last = txt; b.d.textContent = txt; b.row.classList.toggle('up', dd > 0); b.row.classList.toggle('down', dd < 0); }
    }
    // the events, as they happen
    const L = res.median.events;
    while (this.shownEv < L.length && L[this.shownEv].year <= y) this.addEvent(L[this.shownEv++]);
    const ext = res.median.extinct;
    if (ext !== null && y >= ext && !this.evList.querySelector('.last')) {
      const e = el('div', 'ev last', this.evList, `<span class="g">${ico('dagger')}</span><b class="x-num">${this.end.year + ext}</b><i>the last one dies</i>`);
      e.style.setProperty('--c', DIM);
    }
    // the odds, once the years are run
    if (t >= T_END && this.phase === 0) {
      this.phase = 1; this.root.classList.add('odds-on');
      countUp(this.pctEl, Math.round(res.p * 100), T_ODDS * 1000, undefined, 0);
    }
    if (this.phase >= 1) {
      const lit = Math.round(clamp((t - T_END) / T_ODDS) ** 0.8 * Math.round(res.p * res.runs));
      if (lit !== this.lastLit) { for (let i = Math.max(0, this.lastLit); i < lit; i++) this.dots[this.order[i]].classList.add('on'); this.lastLit = lit; }
    }
    if (t >= T_STAMP && this.phase === 1) {
      this.phase = 2;
      for (const d of this.dots) if (!d.classList.contains('on')) d.classList.add('lost');
      this.oddsTxt.textContent = `${Math.round(res.p * res.runs)} of ${res.runs} futures live`;
      this.stampEl.classList.add('on');
      this.stage.box.classList.add('slam'); setTimeout(() => this.stage.box.classList.remove('slam'), 420);
      const ep = this.onDone(res, this.genome!);
      const epEl = this.acts.querySelector('.ep') as HTMLElement;
      if (ep > 0) { epEl.classList.add('on'); countUp(epEl.querySelector('b')!, ep, 900, (v) => `+${Math.round(v)}`, 0); }
      setTimeout(() => this.alive && this.root.classList.add('done'), 650);
    }
    if (this.phase === 2 && t > T_STAMP + 1.2 && y >= YEARS) this.phase = 3;
  }
  /** the events worth a glyph: the heaviest first (the share of the living they took; a bloom counts a little), none
   *  closer than a glyph's width to another; a count of the dead under the line where it took a real share */
  private pickEvents(res: CenturyResult) {
    const L = 44, pw = CW - L - 14, X = (yy: number) => L + (yy / YEARS) * pw, pop = res.median.pop;
    const w = (e: CEvent) => (e.id === 'bloom' ? 0.04 : e.dead / Math.max(1, pop[e.year]));
    const xs: number[] = [], ds: number[] = [];
    for (const e of [...res.median.events].sort((a, b) => w(b) - w(a))) {
      const x = X(e.year);
      if (xs.some((o) => Math.abs(o - x) < 20) || (xs.length >= 22 && w(e) < 0.05)) continue;
      xs.push(x); this.evGlyph.add(e);
      if (e.dead >= 3 && w(e) >= 0.07 && !ds.some((o) => Math.abs(o - x) < 30)) { ds.push(x); this.evDead.add(e); }
    }
  }
  private addEvent(ev: CEvent) {
    this.evT.set(ev, this.now());
    const col = EV_COL[ev.id] ?? DIM;
    const e = el('div', 'ev', this.evList, `<span class="g">${ico(ev.id)}</span><b class="x-num">${this.end.year + ev.year}</b><i>${ev.name}</i>${ev.dead ? `<em class="x-num">−${ev.dead}</em>` : ''}`);
    e.style.setProperty('--c', col);
    while (this.evList.children.length > 5) this.evList.firstElementChild!.remove();
    const tr = EV_TRAIT[ev.id], bar = this.bars.find((b) => b.k === tr);
    if (bar) { bar.row.classList.remove('hit'); void bar.row.offsetWidth; bar.row.classList.add('hit'); }
  }
  // ------------------------------------------------------------------------------------------------ the chart
  private drawChart(y: number) {
    const res = this.res!, c = this.cv.getContext('2d')!, px = this.stage.px, t = this.now();
    c.setTransform(px, 0, 0, px, 0, 0); c.clearRect(0, 0, CW, CH);
    const L = 44, R = 14, T = 40, B = 26, pw = CW - L - R, ph = CH - T - B;
    const { top, step } = niceTop(Math.max(...res.band.hi, ...res.median.pop));
    const X = (yy: number) => L + (yy / YEARS) * pw, Y = (n: number) => T + ph - (n / top) * ph;
    // the frame draws on
    const g = ease.out(clamp((t - 0.25) / 1.1));
    c.font = '10px "EXT Mono", ui-monospace, monospace'; c.textBaseline = 'middle';
    c.lineWidth = 1;
    for (let n = 0; n <= top + 0.001; n += step) {
      const yy = Math.round(Y(n)) + 0.5;
      c.strokeStyle = n === 0 ? 'rgba(236,229,211,0.42)' : 'rgba(236,229,211,0.1)';
      c.setLineDash(n === 0 ? [] : [1, 3]);
      c.beginPath(); c.moveTo(L, yy); c.lineTo(L + pw * g, yy); c.stroke();
      c.fillStyle = `rgba(124,116,100,${g})`; c.textAlign = 'right'; c.fillText(String(n), L - 8, yy);
    }
    c.setLineDash([]);
    c.textBaseline = 'alphabetic';
    for (let yy = 0; yy <= YEARS; yy += 5) {
      const x = Math.round(X(yy)) + 0.5, major = yy % 25 === 0;
      c.strokeStyle = `rgba(236,229,211,${(major ? 0.45 : yy % 10 ? 0.14 : 0.28) * g})`; c.beginPath(); c.moveTo(x, T + ph); c.lineTo(x, T + ph + (major ? 6 : 3)); c.stroke();
      if (yy % 25 === 0) { c.fillStyle = `rgba(124,116,100,${g})`; c.textAlign = yy === 0 ? 'left' : yy === YEARS ? 'right' : 'center'; c.fillText(String(this.end.year + yy), x, CH - 6); }
    }
    // the key, top left
    c.globalAlpha = g;
    const ky = T + 14;
    c.fillStyle = 'rgba(196,150,83,0.22)'; c.fillRect(L + 12, ky - 5, 18, 9); c.strokeStyle = 'rgba(196,150,83,0.7)'; c.lineWidth = 1; c.strokeRect(L + 12.5, ky - 4.5, 17, 8);
    c.strokeStyle = BONE; c.lineWidth = 1.8; c.beginPath(); c.moveTo(L + 12, ky + 17); c.lineTo(L + 30, ky + 17); c.stroke();
    c.font = 'italic 13px "EXT Serif", Georgia, serif'; c.fillStyle = DIM; c.textAlign = 'left';
    c.fillText('eight in ten futures', L + 38, ky + 4); c.fillText('the median future', L + 38, ky + 21);
    c.globalAlpha = 1;
    if (y <= 0.001) { this.penAt(c, X(0), Y(res.median.pop[0]), res.median.pop[0], g); return; }
    // the band of futures, drawn on with the years
    const n = Math.floor(y), hi = res.band.hi, lo = res.band.lo, pop = res.median.pop;
    c.beginPath();
    for (let i = 0; i <= n; i++) c.lineTo(X(i), Y(hi[i]));
    c.lineTo(X(y), Y(at(hi, y)));
    c.lineTo(X(y), Y(at(lo, y)));
    for (let i = n; i >= 0; i--) c.lineTo(X(i), Y(lo[i]));
    c.closePath();
    const gr = c.createLinearGradient(0, T, 0, T + ph); gr.addColorStop(0, 'rgba(196,150,83,0.28)'); gr.addColorStop(1, 'rgba(196,150,83,0.1)');
    c.fillStyle = gr; c.fill();
    c.strokeStyle = 'rgba(196,150,83,0.55)'; c.lineWidth = 0.9;
    c.beginPath(); for (let i = 0; i <= n; i++) c.lineTo(X(i), Y(hi[i])); c.lineTo(X(y), Y(at(hi, y))); c.stroke();
    c.beginPath(); for (let i = 0; i <= n; i++) c.lineTo(X(i), Y(lo[i])); c.lineTo(X(y), Y(at(lo, y))); c.stroke();
    // the events: a hairline from the line up to its glyph, the dead under the line, a ring as it lands
    for (const ev of res.median.events) {
      if (ev.year > y) break;
      const x = Math.max(L + 12, X(ev.year)), col = EV_COL[ev.id] ?? DIM, py = Y(pop[ev.year]);
      if (!this.evGlyph.has(ev)) { c.fillStyle = col; c.globalAlpha = 0.55; c.beginPath(); c.arc(x, T - 13, 1.6, 0, 7); c.fill(); c.globalAlpha = 1; continue; }
      c.strokeStyle = col; c.globalAlpha = 0.4; c.lineWidth = 0.8; c.setLineDash([2, 3]);
      c.beginPath(); c.moveTo(x + 0.5, T - 3); c.lineTo(X(ev.year) + 0.5, py - 5); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      const age = t - (this.evT.get(ev) ?? -9);
      if (age < 0.9) { const k = age / 0.9; c.strokeStyle = col; c.globalAlpha = 1 - k; c.lineWidth = 1.2; c.beginPath(); c.arc(x, T - 13, 9 + k * 16, 0, 7); c.stroke(); c.globalAlpha = 1; }
      const pop1 = Math.min(1, age / 0.25);
      c.fillStyle = INK; c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); c.arc(x, T - 13, 9 * (0.6 + 0.4 * pop1), 0, 7); c.fill(); c.stroke();
      drawGlyph(c, ev.id, x, T - 13, 12.5, col, 1.25);
      if (this.evDead.has(ev)) { c.font = '10px "EXT Mono", ui-monospace, monospace'; c.fillStyle = col; c.textAlign = 'center'; c.fillText(`−${ev.dead}`, x, Math.min(T + ph - 4, py + 16)); }
    }
    // the median fate, its pen at the head
    // (a line that dies ends where it died)
    const ext = res.median.extinct, ye = ext !== null ? Math.min(y, ext) : y, ne = Math.floor(ye);
    c.strokeStyle = BONE; c.lineWidth = 2; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); for (let i = 0; i <= ne; i++) c.lineTo(X(i), Y(pop[i])); c.lineTo(X(ye), Y(at(pop, ye))); c.stroke();
    if (ext !== null && y >= ext) drawGlyph(c, 'dagger', X(ext), Y(0) - 13, 16, BONE, 1.4);
    else this.penAt(c, X(y), Y(at(pop, y)), Math.round(at(pop, y)), 1);
    // the first count, where the run left it
    c.fillStyle = DIM; c.font = '10px "EXT Mono", ui-monospace, monospace'; c.textAlign = 'left';
    c.fillText(String(pop[0]), X(0) + 5, Y(pop[0]) - 7);
  }
  private penAt(c: CanvasRenderingContext2D, x: number, y: number, v: number, a: number) {
    c.globalAlpha = a;
    c.fillStyle = 'rgba(236,229,211,0.16)'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill();
    c.fillStyle = BONE; c.beginPath(); c.arc(x, y, 3.3, 0, 7); c.fill();
    c.font = '500 12px "EXT Mono", ui-monospace, monospace';
    const right = x > CW - 80, tx = x + (right ? -12 : 12), tw = c.measureText(String(v)).width;
    c.fillStyle = 'rgba(13,12,9,0.82)'; c.fillRect(right ? tx - tw - 3 : tx - 3, y - 21, tw + 6, 16);
    c.fillStyle = BONE; c.textAlign = right ? 'right' : 'left'; c.fillText(String(v), tx, y - 9);
    c.globalAlpha = 1;
  }
  // ------------------------------------------------------------------------------------------------ the map
  /** the plate's still parts: the valley's quality as a faint wash and contour lines, the river, the graticule */
  private base(): HTMLCanvasElement {
    const res = this.res!, px = this.stage.px, cv = document.createElement('canvas');
    cv.width = Math.round(MW * px); cv.height = Math.round(MW * px);
    const c = cv.getContext('2d')!; c.setTransform(px, 0, 0, px, 0, 0);
    const W = this.win, H = resample(res.habitat, W, 1), s = MW / (N - 1), cs = MW / W.s;
    // the wash: richer ground greener
    const im = new ImageData(N, N);
    for (let i = 0; i < N * N; i++) { const h = H[i]; im.data[i * 4] = 120 - h * 40; im.data[i * 4 + 1] = 128 - h * 10; im.data[i * 4 + 2] = 80 - h * 20; im.data[i * 4 + 3] = 30 + h * 70; }
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = N; tmp.getContext('2d')!.putImageData(im, 0, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(tmp, 0, 0, MW, MW);
    // contours
    for (const [v, w, a] of [[0.25, 0.7, 0.3], [0.4, 0.7, 0.34], [0.55, 1.15, 0.5], [0.7, 0.7, 0.36], [0.82, 0.7, 0.32]] as const) {
      c.beginPath(); iso(H, N, v, s, c); c.strokeStyle = `rgba(70,52,32,${a})`; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
    }
    // the river: the sim's own line through the valley, drawn double like an old survey's
    const r = new Rand(res.input.seed ^ 0x7c3), rx = r.range(-2, 2), bends = r.range(1.5, 3.5);
    const rv = (z: number) => MAP / 2 + rx + Math.sin((z / MAP) * Math.PI * bends) * 3;
    const path = () => { c.beginPath(); for (let z = -0.5; z <= MAP - 0.5 + 0.01; z += 0.25) c.lineTo((rv(z) + 0.5 - W.x0) * cs, (z + 0.5 - W.z0) * cs); };
    c.lineJoin = 'round'; c.lineCap = 'round';
    path(); c.strokeStyle = 'rgba(70,104,124,0.9)'; c.lineWidth = 3.4; c.stroke();
    path(); c.strokeStyle = 'rgba(178,204,212,0.9)'; c.lineWidth = 1.3; c.stroke();
    // the graticule: ticks every four cells round the frame
    c.strokeStyle = 'rgba(58,46,32,0.6)'; c.lineWidth = 0.8;
    c.strokeRect(0.5, 0.5, MW - 1, MW - 1);
    const every = W.s <= 14 ? 2 : 4;
    for (let i = Math.ceil(W.x0 / every) * every; i < W.x0 + W.s; i += every) { const p = (i - W.x0) * cs; c.beginPath(); c.moveTo(p, 0); c.lineTo(p, 5); c.moveTo(p, MW); c.lineTo(p, MW - 5); c.stroke(); }
    for (let i = Math.ceil(W.z0 / every) * every; i < W.z0 + W.s; i += every) { const p = (i - W.z0) * cs; c.beginPath(); c.moveTo(0, p); c.lineTo(5, p); c.moveTo(MW, p); c.lineTo(MW - 5, p); c.stroke(); }
    // where the run was lived: the den's mark at the valley's heart
    const mx = (MAP / 2 - W.x0) * cs, mz = (MAP / 2 - W.z0) * cs;
    c.strokeStyle = 'rgba(40,30,20,0.85)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(mx - 4, mz - 4); c.lineTo(mx + 4, mz + 4); c.moveTo(mx + 4, mz - 4); c.lineTo(mx - 4, mz + 4); c.stroke();
    return cv;
  }
  private drawMap(y: number) {
    const res = this.res!, px = this.stage.px, c = this.mv.getContext('2d')!;
    this.mapBase ??= this.base();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.mv.width, this.mv.height); c.drawImage(this.mapBase, 0, 0);
    c.setTransform(px, 0, 0, px, 0, 0);
    // the range between the two nearest surveys (every 25 years), fading out if the line dies
    const f = y / 25, i0 = Math.min(this.occ.length - 1, Math.floor(f)), i1 = Math.min(this.occ.length - 1, i0 + 1), k = ease.inOut(clamp(f - i0));
    const A = this.occ[i0], B = this.occ[i1], live = clamp(at(res.median.pop, y) / 2), F = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) F[i] = lerp(A[i], B[i], k) * live;
    const im = new ImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = F[i]; im.data[i * 4] = 200 - v * 20; im.data[i * 4 + 1] = 112 - v * 50; im.data[i * 4 + 2] = 58 - v * 20; im.data[i * 4 + 3] = Math.min(150, v * 210); }
    const w = this.wash; w.width = w.height = N; w.getContext('2d')!.putImageData(im, 0, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.globalCompositeOperation = 'multiply'; c.drawImage(w, 0, 0, MW, MW); c.globalCompositeOperation = 'source-over';
    c.beginPath(); iso(F, N, 0.32, MW / (N - 1), c);
    c.strokeStyle = 'rgba(168,60,34,0.95)'; c.lineWidth = 1.25; c.setLineDash([3, 2]); c.stroke(); c.setLineDash([]);
    const yi = Math.min(YEARS, Math.floor(y));
    const cells = String(res.median.range[yi]), yy = String(this.end.year + yi);
    if (this.mapCells.textContent !== cells) this.mapCells.textContent = cells;
    if (this.mapYr.textContent !== yy) this.mapYr.textContent = yy;
  }
  /** the genome the descendants carry: the run's, moved by a century of selection */
  private descendant(res: CenturyResult): Genome {
    const g: Genome = { ...this.end.input.genome };
    for (const [k, v] of Object.entries(res.end)) if (typeof v === 'number' && k in g) g[k] = Math.max(0, Math.min(1, v));
    g.gen = Number(g.gen ?? 1) + 1;
    return g;
  }
  dispose() { this.alive = false; cancelAnimationFrame(this.raf); this.stage.dispose(); }
}
