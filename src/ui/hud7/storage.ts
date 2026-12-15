// HUD v7 · STORAGE (HUD v8: the left section of the bottom console). A small open 3D crate heaped with logs, ore, a
// lumen crystal and a gear (outlined, turning on hover) over the word STORES and the total, and five sunk CELLS with the
// settlement's TOTAL stock (timber, stone, ore, food, parts): the item icon, a rolling count, the category's name, and an
// arrow for a recent change. A count that rises rolls up, its icon pops and a +n floats off it; one that falls rolls
// down. Click the crate to open the container grids (the pod hold and the fullest store side by side); click a cell to
// open the store that holds most of that kind; tooltips list every item by name with its count.
import type { Game } from '../../game/game';
import { pxCanvas as pxIcon } from '../icons8/px';
import { accVars, type Sys } from './enamel';
import { P } from '../kit/px';
import { Counter, pop, floatUp, burst, squash } from '../kit/juice';
import { uiSfx } from '../kit/sound';
import { installKitStyle } from '../kit/style';
import { bindTip } from '../kit/panel';
import { deltaArrow, setArrow, installFrame8CSS, bigHud, hudZoom } from './frame8';
import { itemDef, itemIcon, ITEMS, type ItemId } from '../../factory/items';

type G = Game & Record<string, any>;
interface Cat { k: string; icon: ItemId; name: string; test: (d: ReturnType<typeof itemDef>) => boolean }
const CATS: Cat[] = [
  { k: 'wood', icon: 'wood', name: 'TIMBER', test: (d) => d.group === 'bio' && !d.tags.includes('food') && !d.tags.includes('seed') },
  { k: 'stone', icon: 'rock_granite', name: 'STONE', test: (d) => d.group === 'earth' },
  { k: 'ore', icon: 'ore', name: 'ORE', test: (d) => d.group === 'mineral' },
  { k: 'food', icon: 'berries', name: 'FOOD', test: (d) => d.tags.includes('food') },
  { k: 'parts', icon: 'iron_plate', name: 'PARTS', test: (d) => d.group === 'part' || d.group === 'refined' },
];
const fmt = (n: number) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.max(0, Math.round(n))));

export class StorageWidget {
  readonly el: HTMLDivElement;
  private view: { cv: HTMLCanvasElement };
  private slots: { cat: Cat; el: HTMLDivElement; icon: HTMLImageElement; count: Counter; last: number; arrow: HTMLImageElement; moved: number; delta: number }[] = [];
  private acc = 0; private first = true; private lastFloat = 0;
  private byCat: Record<string, Map<string, number>> = {}; private cap: HTMLDivElement; private names: HTMLDivElement;
  private total: HTMLDivElement; private totalN: Counter;
  constructor(readonly g: G) {
    installKitStyle(); installFrame8CSS(); injectStorageCSS();
    // HUD v8: the STORES section of the bottom console: the crate (3D, turns on hover, click for the container grids)
    // over its name and the total, then five sunk resource CELLS: the item icon, the rolling count, the category's
    // name and, when it moved lately, an arrow with the change (Anno's resource bar)
    const el = this.el = document.createElement('div'); el.className = 'h7-store ind-p grey';
    const big = bigHud();
    const col = document.createElement('div'); col.className = 's8-crate';
    const crate = document.createElement('button'); crate.type = 'button'; crate.className = 'h7-crate'; crate.setAttribute('aria-label', 'Stores');
    const sh = document.createElement('i'); sh.className = 'h7-crate-sh'; crate.append(sh);
    // V9 4.1: the stores crate is its 32 x 32 pixel sprite (an open crate heaped with goods) at 2x, nearest neighbour,
    // drawn at the device's whole multiple; it lifts on hover and squashes on a press
    const css = 64, dev = css * Math.max(1, Math.round((devicePixelRatio || 1) * hudZoom()));
    const cv = pxIcon('hud:stores', dev) ?? document.createElement('canvas'); cv.className = 'k7-model s8-crate-px'; cv.style.width = cv.style.height = css + 'px';
    this.view = { cv }; void big;
    crate.append(cv);
    crate.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') uiSfx('hover', 0.5); });
    crate.addEventListener('pointerdown', (e) => { e.stopPropagation(); squash(crate, 0.6); uiSfx('clunk', 0.6); });
    crate.addEventListener('click', (e) => { e.stopPropagation(); this.expand(true); });
    this.cap = document.createElement('div'); this.cap.className = 'ind-st s8-name'; this.cap.textContent = 'STORES'; accVars(col, 'stores');
    // the total rolls digit by digit too (the kit Counter), its unit after it
    this.total = document.createElement('div'); this.total.className = 'k8-cap s8-total';
    this.totalN = new Counter(this.total, { size: 16, fmt, sound: false });
    const unit = document.createElement('span'); unit.className = 'k8-cap s8-tu'; unit.textContent = ' items'; this.total.append(unit);
    col.append(crate, this.cap, this.total);
    const cells = document.createElement('div'); cells.className = 's8-cells';
    for (const cat of CATS) {
      const s = document.createElement('div'); s.className = 'h7-res s8-cell'; accVars(s, cat.k as Sys);
      const ic = document.createElement('img'); ic.className = 'h7-res-ic'; ic.alt = cat.name; ic.src = itemIcon(cat.icon, 64); ic.draggable = false;
      const cw = document.createElement('div'); cw.className = 'h7-res-n ind-well';
      const count = new Counter(cw, { size: 16, fmt, sound: false });
      const arrow = deltaArrow(0); arrow.classList.add('s8-arw');
      const nm = document.createElement('div'); nm.className = 'ind-st h7-res-name'; nm.textContent = cat.name;
      s.append(ic, arrow, cw, nm); cells.append(s);
      s.addEventListener('pointerenter', () => { uiSfx('hover', 0.4); s.classList.add('hot'); });
      s.addEventListener('pointerleave', () => s.classList.remove('hot'));
      s.addEventListener('pointerdown', (e) => e.stopPropagation());
      s.addEventListener('click', (e) => { e.stopPropagation(); squash(s, 0.8); this.openFor(cat); });
      this.slots.push({ cat, el: s, icon: ic, count, last: 0, arrow, moved: 0, delta: 0 });
    }
    this.names = cells;
    el.append(col, cells);
    // tooltips with the real contents: every item in the category by name, and what a click does
    this.slots.forEach((sl) => bindTip(sl.el, () => {
      const m = this.byCat[sl.cat.k] ?? new Map<string, number>(), list = [...m.entries()].sort((a, b) => b[1] - a[1]);
      const rows: [string, string | number][] = list.slice(0, 9).map(([it, n]) => [ITEMS[it as ItemId]?.name ?? it, n]);
      if (list.length > 9) rows.push([`+${list.length - 9} more kinds`, list.slice(9).reduce((q, [, n]) => q + n, 0)]);
      if (sl.moved && performance.now() - sl.moved < 30000) rows.unshift(['Last change', `${sl.delta > 0 ? '+' : ''}${sl.delta}`]);
      return { title: `${sl.cat.name}: ${sl.last}`, sub: 'TOTAL IN ALL SETTLEMENT STORES', rows, status: list.length ? ['Click: open the store that holds the most', 'info'] : ['None in store yet', 'warn'] };
    }));
    bindTip(crate, () => {
      const st = this.g.storage, all = (st?.all?.() ?? []) as { contents(): { n: number }[] }[];
      const items = all.reduce((q, c) => q + c.contents().reduce((a, b) => a + b.n, 0), 0);
      return { title: 'SETTLEMENT STORES', desc: 'Everything this settlement has hauled in: the pod hold and every crate and silo you build.', rows: [['Containers', all.length], ['Items stored', items]], hint: [['CLICK', 'open the container grids']] };
    });
    // the icon art arrives late (item sprites load lazily): refresh once a second for a while
    let tries = 0; const t = setInterval(() => { for (const s of this.slots) s.icon.src = itemIcon(s.cat.icon, 64); if (++tries > 6) clearInterval(t); }, 1200);
  }
  private totals(): Record<string, number> {
    const out: Record<string, number> = {}; for (const c of CATS) out[c.k] = 0;
    const st = this.g.storage; if (!st) return out;
    const by: Record<string, Map<string, number>> = {}; for (const c of CATS) by[c.k] = new Map();
    let n = 0;
    for (const c of st.all()) { n++; for (const s of c.contents()) {
      const d = ITEMS[s.item] ? itemDef(s.item) : null; if (!d) continue;
      for (const cat of CATS) if (cat.test(d)) { out[cat.k] += s.n; by[cat.k].set(s.item, (by[cat.k].get(s.item) ?? 0) + s.n); break; }
    } }
    this.byCat = by;
    const tot = Object.values(out).reduce((a, b) => a + b, 0);
    void n;
    if (this.totalN.value !== tot) this.totalN.set(tot, this.first);
    return out;
  }
  update(dt: number) {
    this.acc -= dt; if (this.acc > 0) return; this.acc = 0.4;
    const t = this.totals(), now = performance.now();
    for (const s of this.slots) {
      if (s.moved && now - s.moved > 12000) { s.moved = 0; s.arrow.classList.remove('on'); }
      const n = t[s.cat.k] ?? 0;
      if (n === s.last && !this.first) continue;
      const up = n > s.last;
      s.count.set(n, this.first);
      if (!this.first) { s.delta = n - s.last; s.moved = now; setArrow(s.arrow, up ? 1 : -1); s.arrow.classList.add('on'); }
      if (!this.first && up) {
        pop(s.icon, 0.7);
        if (now - this.lastFloat > 300) { this.lastFloat = now; const r = s.icon.getBoundingClientRect(); floatUp(r.left + r.width / 2, r.top - 4, '+' + fmt(n - s.last), { size: 16, color: '#cfe8a8' }); uiSfx('pluck', 0.35, 1.2); }
      }
      s.last = n;
    }
    this.first = false;
  }
  /** open the container grids (the hold, and the fullest store beside it) */
  expand(on: boolean) {
    // folded: the container grid windows close (a dock mode opening, one thing open at a time)
    if (!on) { void import('../crates/grid').then(({ invUI }) => { try { invUI(this.g)?.closeAll(); } catch { /* none open */ } }); return; }
    const st = this.g.storage; if (!st) { uiSfx('error', 0.4); return; }
    void import('../crates/grid').then(({ invUI }) => {
      const ui = invUI(this.g); if (!ui) return;
      const all = st.all() as { contents(): { n: number }[] }[];
      const r = this.view.cv.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height * 0.4, { n: 14, ramp: P.ochre, speed: 200, up: 140, spread: 1.4, gravity: 700, kind: 'chip', life: 0.7 });
      uiSfx('open', 0.6);
      squash(this.view.cv, 0.7);
      ui.open(all[0] as never);
      const fullest = all.slice(1).map((c) => ({ c, n: c.contents().reduce((s, q) => s + q.n, 0) })).sort((a, b) => b.n - a.n)[0];
      if (fullest && fullest.n > 0) ui.open(fullest.c as never);
    });
  }
  private openFor(cat: Cat) {
    const st = this.g.storage; if (!st) return;
    void import('../crates/grid').then(({ invUI }) => {
      const ui = invUI(this.g); if (!ui) return;
      let best: unknown = null, bn = 0;
      for (const c of st.all()) { let n = 0; for (const s of c.contents()) { const d = ITEMS[s.item] ? itemDef(s.item) : null; if (d && cat.test(d)) n += s.n; } if (n > bn) { bn = n; best = c; } }
      if (best) { uiSfx('open', 0.5); ui.open(best as never); } else uiSfx('error', 0.4);
    });
  }
}

let css = false;
function injectStorageCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-store { position: fixed; left: 10px; bottom: 8px; z-index: 35; display: flex; align-items: flex-end; gap: 8px; pointer-events: none; }
.b8 .h7-store { position: relative; left: auto; bottom: auto; z-index: 1; pointer-events: auto; align-items: stretch; }
.s8-crate { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 92px; }
.h7-crate { position: relative; border: 0; background: none; padding: 0; margin: 0 0 2px; cursor: pointer; pointer-events: auto; line-height: 0; transform-origin: 50% 100%; transition: transform .22s cubic-bezier(.2,.9,.3,1.5), filter .15s; }
.h7-crate:hover { transform: translateY(-5px); filter: brightness(1.15) drop-shadow(0 0 8px rgba(255,200,110,.55)); }
.h7-crate .k7-model { position: relative; z-index: 1; display: block; }
.s8-crate-px { image-rendering: pixelated; }
.h7-crate-sh { position: absolute; left: 50%; bottom: 0; width: 88px; height: 16px; transform: translateX(-50%); z-index: 0; background: radial-gradient(closest-side, rgba(0,0,0,.6), rgba(0,0,0,.3) 55%, rgba(0,0,0,0)); }
.s8-name { line-height: 18px; }
.s8-total { line-height: 18px; display: flex; align-items: flex-start; }
.s8-total .k7-count { color: var(--k8-cap); text-shadow: none; }
.s8-tu { white-space: pre; }
.s8-cells { display: flex; gap: 6px; align-items: stretch; }
.s8-cell { position: relative; width: 60px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; padding: 4px 0 4px; cursor: pointer; transition: transform .18s cubic-bezier(.2,.9,.3,1.6); }
.s8-cell::before { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .2s; background: radial-gradient(ellipse 70% 50% at 50% 40%, rgba(255,196,110,.25), rgba(255,196,110,0) 70%); }
.s8-cell.hot::before { opacity: 1; }
.s8-cell .h7-res-ic { display: block; width: 32px; height: 32px; image-rendering: pixelated; filter: drop-shadow(2px 2px 0 rgba(5,6,8,.55)); pointer-events: none; transition: transform .18s cubic-bezier(.2,.9,.3,1.6); }
.s8-cell.hot .h7-res-ic { transform: translateY(-4px); }
.s8-cell .h7-res-n { display: flex; justify-content: center; color: var(--k8-val); }
.s8-cell .h7-res-name { font-size: 16px; letter-spacing: 0; }
.s8-arw { position: absolute; right: 3px; top: 4px; opacity: 0; transition: opacity .3s; }
.s8-arw.on { opacity: 1; }
.h7-store.big .s8-cell, .b8.big .s8-cell { width: 70px; }
/* V9 UI: the stores float over the rail: the crate and five resource sprites with rolling numbers, no wells */
.b8 .s8-cells { gap: 4px; align-items: flex-end; }
.b8 .s8-cell { width: 52px; padding: 0 0 1px; }
.b8 .s8-cell::before { background: radial-gradient(ellipse 60% 45% at 50% 38%, color-mix(in srgb, var(--acc) 45%, transparent), transparent 70%); }
.b8 .s8-cell .h7-res-ic { filter: drop-shadow(2px 2px 0 #08090c) drop-shadow(0 4px 0 rgba(5,6,8,.35)); animation: s9-bob 3.2s ease-in-out var(--ph, 0s) infinite alternate; }
.b8 .s8-cell:nth-child(2) .h7-res-ic { --ph: -1.1s; } .b8 .s8-cell:nth-child(3) .h7-res-ic { --ph: -2.3s; } .b8 .s8-cell:nth-child(4) .h7-res-ic { --ph: -.6s; } .b8 .s8-cell:nth-child(5) .h7-res-ic { --ph: -1.8s; }
@keyframes s9-bob { from { translate: 0 1px; } to { translate: 0 -3px; } }
.b8 .s8-cell.hot .h7-res-ic { transform: translateY(-6px) scale(1.08); }
.b8 .s8-cell .h7-res-n { margin-top: 1px; }
.b8 .s8-cell .h7-res-n .k7-count { color: #fff4d8; }
.b8 .s8-cell .h7-res-name { color: var(--acc); font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; letter-spacing: .04em; margin-top: 1px; text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 2px #08090c; }
.b8 .s8-cell.hot .h7-res-name { color: var(--acc-top); }
.b8 .s8-crate .s8-name { color: var(--acc); text-shadow: -2px 0 #08090c, 2px 0 #08090c, 0 -2px #08090c, 0 2px #08090c, 2px 2px #08090c; }
.b8 .s8-total .k7-count { color: #e8dcb8; }
.b8 .s8-crate { width: 84px; }
.b8 .s8-total { white-space: nowrap; }
.b8 .s8-total .s8-tu { font-family: 'OW Num', monospace; font-size: 11px; line-height: 18px; color: #b8ae92; text-shadow: -1px 0 #08090c, 1px 0 #08090c, 0 1px #08090c; }
.b8.big .s8-crate { width: 104px; }
/* ---- V9 4.2 · the stores: a bolted olive steel strip, each category's count stamped in a black readout window */
.b8 .h7-store { padding: 12px 14px 12px 10px; gap: 6px; align-items: stretch; --ind-b: 16px; margin-bottom: 6px; }
.b8 .s8-crate { width: 74px; justify-content: center; }
.b8 .s8-crate .h7-crate { margin: -6px 0 0; }
.b8 .s8-crate .s8-crate-px { width: 48px !important; height: 48px !important; }
.h7-crate:hover { filter: brightness(1.15); transform: translateY(-2px); }
.b8 .s8-crate .s8-name { font-size: 12px; line-height: 14px; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.7); letter-spacing: .14em; }
.b8 .s8-total .k7-count { color: var(--ind-paint); font-family: 'IND Plate', monospace; }
.b8 .s8-total .s8-tu { font-family: 'IND Stencil', monospace; font-size: 9px; color: #cfc7ab; text-shadow: 0 1px 0 rgba(0,0,0,.7); }
.b8 .s8-cells { gap: 6px; align-items: stretch; }
.b8 .s8-cell { width: 56px; padding: 0; justify-content: flex-start; }
.b8 .s8-cell::before { display: none; }
.b8 .s8-cell .h7-res-ic { animation: none; filter: drop-shadow(1px 2px 0 rgba(0,0,0,.55)); margin-top: -4px; }
.b8 .s8-cell.hot .h7-res-ic { transform: translateY(-3px); }
.b8 .s8-cell .h7-res-n { margin-top: 2px; width: 52px; height: 18px; align-items: center; overflow: hidden; }
.b8 .s8-cell .h7-res-n .k7-count, .b8 .s8-cell .h7-res-n .k7-count * { font-family: 'IND Plate', monospace !important; font-size: 13px !important; line-height: 18px !important; color: #ffc23a !important; text-shadow: 0 0 4px rgba(255,170,30,.55) !important; letter-spacing: .06em; }
.b8 .s8-cell .h7-res-name { margin-top: 3px; font-size: 9px; line-height: 11px; letter-spacing: .12em; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.75); font-family: 'IND Stencil', monospace; }
.b8 .s8-cell.hot .h7-res-name { color: #fff; }
.b8.big .s8-cell { width: 62px; }
`;
  document.head.append(s);
}
