// CENTURY (DESIGN.md 3): the hundred years after the run, as an animated report. Two hundred futures run at once
// (sim/century.ts); the band is where 80 % of them fell, the bright line is the median fate told year by year with
// its events, the map is the species' range, the bars are what selection did to it. Then the verdict is stamped.
import { century, MAP, YEARS, type CenturyResult } from '../sim/century';
import { TRAIT_NAME, type Genome } from '../sim/genome';
import { SPECIES } from '../sim/species';
import type { RunEnd } from '../game/play';

const el = (tag: string, cls = '', parent?: HTMLElement, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };
export interface CenturyHooks { next(res: CenturyResult, genome: Genome): void; fresh(): void; title(): void }
const SHOWN = ['size', 'speed', 'armour', 'bite', 'fertility', 'heat', 'cold', 'immune', 'social', 'metab'];

/** 'a Sawjaw' reads as 'killed by a Sawjaw'; 'thirst' stays as it is */
const causeText = (c: string) => (/^(a|an|the) /i.test(c) ? `killed by ${c}` : c);

export class CenturyView {
  readonly root: HTMLElement;
  res: CenturyResult | null = null;
  private raf = 0; private t0 = 0; private done = false;
  private mapHab: HTMLCanvasElement; private mapOcc: HTMLCanvasElement;
  constructor(parent: HTMLElement, readonly end: RunEnd, readonly hooks: CenturyHooks, readonly onDone: (r: CenturyResult, genome: Genome) => number) {
    const sp = SPECIES[end.sp];
    this.root = el('div', 'ex-cent', parent);
    const cause = causeText(end.cause);
    const head = el('header', '', this.root, `<h1>CENTURY</h1><span class="sub">${sp.name} · generation ${end.gen} · ${cause} after ${end.minutes.toFixed(1)} minutes · simulating ${200} futures…</span><span class="yr ex-num">year ${end.year}</span>`);
    void head;
    // compute after the first paint so the screen appears at once
    setTimeout(() => this.run(), 30);
  }
  private run() {
    const end = this.end, sp = SPECIES[end.sp];
    const res = (this.res = century(end.input));
    const r = this.root;
    r.querySelector('.sub')!.textContent = `${sp.name} · generation ${end.gen} · ${causeText(end.cause)} after ${end.minutes.toFixed(1)} min · ${Math.round(end.input.pop)} left alive · 200 futures`;
    const main = el('div', 'main', r);
    el('div', 'ex-cap', main, 'Population, 100 years · band: 80 % of futures · line: the median fate');
    const chart = el('div', 'chart', main), cv = el('canvas', '', chart) as HTMLCanvasElement;
    const side = el('div', 'side', r);
    const row2 = el('div', 'row2', side);
    const mapBox = el('div', 'box', row2); el('div', 'ex-cap', mapBox, 'Range');
    const mv = el('canvas', 'mapc', mapBox) as HTMLCanvasElement; mv.width = MAP * 10; mv.height = MAP * 10; mv.style.marginTop = '6px';
    const trBox = el('div', 'box traits', side); el('div', 'ex-cap', trBox, 'Selection over a century');
    const bars: { b: HTMLElement; d: HTMLElement; k: string }[] = [];
    for (const k of SHOWN) {
      if (res.start[k] === undefined) continue;
      const row = el('div', 'tr', trBox), s = res.start[k];
      el('span', '', row, TRAIT_NAME[k as keyof typeof TRAIT_NAME] ?? k);
      const t = el('div', 't', row);
      const i = el('i', '', t); i.style.left = `${Math.min(s, res.end[k]) * 100}%`; i.style.width = '0%';
      const b = el('b', '', t); b.style.left = `${s * 100}%`;
      bars.push({ b, d: el('span', 'd', row), k });
    }
    const odds = el('div', 'box', row2), alive = Math.round(res.p * res.runs);
    odds.innerHTML = `<div class="ex-cap">Odds</div><div class="odds">${Math.round(res.p * 100)}%<small>survived in ${alive} of ${res.runs} futures</small></div>`;
    side.appendChild(trBox);
    const evBox = el('div', 'box', side); el('div', 'ex-cap', evBox, 'The median century'); evBox.style.flex = '1';
    const evs = el('div', 'ex-events', evBox);
    const stamp = el('div', `ex-stamp ${res.verdict}`, main, res.verdict);
    const foot = el('footer', '', r);
    const f = end.input;
    el('div', 'facts', foot, `Left behind: ${Math.round(f.pop)} (adults ${f.adults}) · diversity ${(f.diversity * 100).toFixed(0)}% · range ${f.cells} cells · den ${f.den ? 'yes' : 'no'} · food ${(f.food * 100).toFixed(0)}% · ${f.established ? 'ESTABLISHED' : 'not established'}`);
    const btn = (t: string, fn: () => void, cls = '') => { const b = el('button', cls, foot, t) as HTMLButtonElement; b.onclick = fn; b.disabled = true; return b; };
    const genome = this.descendant(res);
    const bs = [
      ...(res.verdict !== 'EXTINCT' ? [btn('Play 100 years later', () => this.hooks.next(res, genome), 'primary')] : []),
      btn(res.verdict === 'EXTINCT' ? 'Choose a new species' : 'A new species', () => this.hooks.fresh(), res.verdict === 'EXTINCT' ? 'primary' : ''),
      btn('Title', () => this.hooks.title()),
    ];
    // the animation: 100 years in 8 seconds
    const dpr = Math.min(2, devicePixelRatio || 1);
    const yr = r.querySelector('.yr') as HTMLElement;
    let shownEv = 0;
    this.t0 = performance.now();
    const frame = () => {
      const e = (performance.now() - this.t0) / 1000, y = Math.min(YEARS, (e / 8) * YEARS);
      yr.textContent = `year ${end.year + Math.floor(y)}`;
      this.drawChart(cv, res, y, dpr);
      this.drawMap(mv, res, y);
      const k = y / YEARS;
      for (const { b, d, k: key } of bars) {
        const s = res.start[key], v = s + (res.end[key] - s) * k;
        b.style.left = `${(v * 100).toFixed(1)}%`;
        const i = b.previousElementSibling as HTMLElement; i.style.left = `${Math.min(s, v) * 100}%`; i.style.width = `${Math.abs(v - s) * 100}%`;
        const dd = (v - s) * 100; d.textContent = `${dd >= 0 ? '+' : ''}${dd.toFixed(0)}`;
      }
      const list = res.median.events;
      while (shownEv < list.length && list[shownEv].year <= y) { const ev = list[shownEv++]; el('div', '', evs, `<b>${end.year + ev.year}</b>${ev.name}${ev.dead ? ` · ${ev.dead} died` : ''}`); if (evs.children.length > 7) evs.firstElementChild?.remove(); }
      if (res.median.extinct !== null && y >= res.median.extinct && !evs.querySelector('.ext')) el('div', 'ext', evs, `<b>${end.year + res.median.extinct}</b>The last one dies.`);
      if (y >= YEARS && !this.done) {
        this.done = true; stamp.classList.add('on');
        for (const b of bs) b.disabled = false;
        const ep = this.onDone(res, genome);
        if (ep) el('div', 'facts', foot, `+${ep} EP`).style.cssText = 'margin:0 8px 0 0;color:var(--ex-ochre)';
      }
      if (!this.done || e < 9) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }
  /** the genome the descendants carry: the run's mean, moved by a century of selection */
  private descendant(res: CenturyResult): Genome {
    const g: Genome = { ...this.end.input.genome };
    for (const [k, v] of Object.entries(res.end)) if (typeof v === 'number' && k in g) g[k] = Math.max(0, Math.min(1, v));
    g.gen = Number(g.gen ?? 1) + 1;
    return g;
  }
  private drawChart(cv: HTMLCanvasElement, res: CenturyResult, y: number, dpr: number) {
    const W = Math.max(10, cv.clientWidth), H = Math.max(10, cv.clientHeight);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const L = 44, R = 12, T = 12, B = 26, pw = W - L - R, ph = H - T - B;
    const top = Math.max(10, ...res.band.hi, ...res.median.pop) * 1.1;
    const X = (yy: number) => L + (yy / YEARS) * pw, Y = (n: number) => T + ph - (n / top) * ph;
    // axes and grid
    c.strokeStyle = 'rgba(233,227,211,0.08)'; c.fillStyle = 'rgba(233,227,211,0.45)'; c.font = '11px ui-monospace, Consolas, monospace'; c.lineWidth = 1;
    const step = top > 400 ? 200 : top > 120 ? 50 : top > 40 ? 10 : 5;
    for (let n = 0; n <= top; n += step) { c.beginPath(); c.moveTo(L, Y(n) + 0.5); c.lineTo(L + pw, Y(n) + 0.5); c.stroke(); c.fillText(String(n), 4, Y(n) + 4); }
    for (let yy = 0; yy <= YEARS; yy += 25) { c.textAlign = yy === 0 ? 'left' : yy === YEARS ? 'right' : 'center'; c.fillText(`+${yy}`, X(yy), H - 8); }
    c.textAlign = 'left';
    // the band of futures
    const n = Math.floor(y);
    c.beginPath();
    for (let i = 0; i <= n; i++) c.lineTo(X(i), Y(res.band.hi[i]));
    for (let i = n; i >= 0; i--) c.lineTo(X(i), Y(res.band.lo[i]));
    c.closePath(); c.fillStyle = 'rgba(201,162,92,0.16)'; c.fill();
    c.setLineDash([4, 4]); c.strokeStyle = 'rgba(233,227,211,0.35)'; c.beginPath();
    for (let i = 0; i <= n; i++) c.lineTo(X(i), Y(res.band.med[i]));
    c.stroke(); c.setLineDash([]);
    // the median fate
    const pop = res.median.pop;
    c.strokeStyle = '#e9e3d3'; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i <= n; i++) c.lineTo(X(i), Y(pop[i]));
    c.stroke();
    // its events
    for (const ev of res.median.events) {
      if (ev.year > y) break;
      const x = X(ev.year);
      c.strokeStyle = ev.id === 'bloom' ? 'rgba(140,174,110,0.6)' : 'rgba(184,71,58,0.6)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x + 0.5, T); c.lineTo(x + 0.5, T + ph); c.stroke();
    }
    if (n >= 0) { c.fillStyle = '#e9e3d3'; c.beginPath(); c.arc(X(n), Y(pop[n]), 3.5, 0, 7); c.fill(); const late = X(n) > L + pw - 40; c.textAlign = late ? 'right' : 'left'; c.fillText(String(pop[n]), X(n) + (late ? -6 : 6), Y(pop[n]) - 6); c.textAlign = 'left'; }
  }
  /** the range: habitat and the median run's occupancy, drawn one pixel per cell and scaled up smoothly */
  private drawMap(cv: HTMLCanvasElement, res: CenturyResult, y: number) {
    const H = res.habitat, maps = res.median.maps, m = maps[Math.min(maps.length - 1, Math.floor(y / 25))];
    const hab = (this.mapHab ??= document.createElement('canvas')), occ = (this.mapOcc ??= document.createElement('canvas'));
    hab.width = occ.width = hab.height = occ.height = MAP;
    const hc = hab.getContext('2d')!, oc = occ.getContext('2d')!, hi = hc.createImageData(MAP, MAP), oi = oc.createImageData(MAP, MAP);
    for (let k = 0; k < MAP * MAP; k++) {
      const h = H[k], o = m ? m[k] : 0, q = k * 4;
      hi.data[q] = 28 + h * 40; hi.data[q + 1] = 32 + h * 52; hi.data[q + 2] = 26 + h * 24; hi.data[q + 3] = 255;
      oi.data[q] = 233; oi.data[q + 1] = 190 - Math.min(o, 4) * 15; oi.data[q + 2] = 120; oi.data[q + 3] = o ? Math.min(0.95, 0.4 + o * 0.15) * 255 : 0;
    }
    hc.putImageData(hi, 0, 0); oc.putImageData(oi, 0, 0);
    const c = cv.getContext('2d')!, W = cv.width, s = W / MAP;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(hab, 0, 0, W, W);
    c.filter = `blur(${(s * 0.35).toFixed(1)}px)`; c.drawImage(occ, 0, 0, W, W); c.filter = 'none';
  }
  dispose() { cancelAnimationFrame(this.raf); this.root.remove(); }
}
