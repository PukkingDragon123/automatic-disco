// THE BUILD CATALOGUE (V7 "EMPIRE BUILDING + city-builder build UI": a shop-style catalogue like Planet Zoo's and Dragon
// City's). One of the kit's detailed housings (panel()) along the bottom left of build mode:
//   CATEGORY TABS down its left side: push keys with the category's name and how many buildings it holds (lit green
//   while something in it can be built, red while the whole category is locked);
//   a BAR over the cards: SEARCH (names, descriptions, materials, products; it searches every category), SHOW keys
//   (ALL / CAN BUILD / LOCKED: the sub-filters) and SORT keys (CATALOGUE / NAME / TIER / COST / SIZE);
//   a header: the category (or the search), what it is for, and its counts (buildings, unlocked, affordable now);
//   the CARDS: a strip of small steel housings, one per building, each with its outlined picture in a sunk well (it
//   turns right round on its own turntable under the pointer), its tier, how many stand already, its name, size and
//   power, and its bill as item icons with the stores' count (red where short); locked ones dark with a padlock and the
//   one line that unlocks them.
// V9 1 (not overwhelming): ONE CARD PER MENU ENTRY (research/path.ts MENU_ENTRY groups kinds: the fittings, the lab
// benches, the ROOM tool and its openings, the conveyor marks ...): its open kinds are the card's variants (kit keys
// for up to three, a stepper past that). Locked entries are HIDDEN except the next one on the PATH, the TEASER: its
// card stands as a dark silhouette with the one line that opens it (research/menu.ts). A tab with no card hides.
// Hover a card: the detail card (detail.ts) shows everything about it. Click a card: it is picked and taken in hand.
// Drag a card onto the map: the ghost follows the pointer; let go to stake the site.
import type { Factory } from '../../factory/factory';
import { FDEFS, footW, footD, type FKind } from '../../factory/defs';
import { ITEMS, itemIcon } from '../../factory/items';
import { recipesAt } from '../../factory/recipes';
import { BUILD_CATS, kindsIn, catOf, workOf, registerColonyBuildings, type BuildCat } from '../../logistics/catalog';
import { buildingLock, type Lock } from '../../logistics/unlocks';
import { panel, pkey, frame, panelSpec, bindTip, slot, type Panel, type PKey, type Frame, type TipContent } from '../kit/panel';
import type { HousingSpec, Tone } from '../kit/machine';
import { padPx, accVars, type Sys } from '../hud7/enamel';
import { pxURL } from '../icons8/px';
import { pop, wobble } from '../kit/juice';
/** V9 UI: each category's sprite and colour */
const CAT9: Record<BuildCat, [string, Sys]> = {
  extraction: ['hud:pick', 'ore'], storage: ['hud:crate', 'stores'], logistics: ['hud:drone', 'path'], processing: ['hud:gear', 'build'], power: ['hud:bolt', 'power'],
  bio: ['hud:helix', 'beasts'], research: ['hud:flask', 'lab'], defence: ['hud:badge', 'troops'], habitat: ['item:brick', 'wood'], decor: ['hud:gift', 'food'],
};
import { art } from './art';
import { buildingStill as spinFrame, PIC_RES } from '../icons8/building'; // ICONS v8: pictures from the icon studio
import { bpIcon } from './bpicons';
import { play } from './juice';
import { bill, billSum, tierOf, ROMAN, CAT_DESC, catName, esc, fmt, builtOf, oneLine, say, upkeep, lockWords, type BillLine } from './info';
import { menuEntries, type MenuView } from '../../research/menu';
import { entryOf } from '../../research/path';

export interface CatalogHost {
  /** a click: take the building in hand */
  take(kind: FKind): void;
  /** a card dragged out over the map, moved, released */
  dragStart(kind: FKind): void;
  dragMove(x: number, y: number, overUi: boolean): void;
  dragEnd(x: number, y: number, overUi: boolean): void;
  /** is a screen point over build mode's own panels */
  overUi(x: number, y: number): boolean;
}
type Show = 'all' | 'ready' | 'locked';
type Sort = 'cat' | 'name' | 'tier' | 'cost' | 'size';
const SHOW: [Show, string, string][] = [
  ['all', 'ALL', 'Every building in the category, open or locked.'],
  ['ready', 'CAN BUILD', 'Only what is unlocked and paid for from the stores right now.'],
  ['locked', 'LOCKED', 'Only what is still locked, with what opens it.'],
];
const SORT: [Sort, string, string][] = [
  ['cat', 'CATALOGUE', 'The catalogue order: basic first.'],
  ['name', 'A - Z', 'By name.'],
  ['tier', 'TIER', 'By tier (I basic materials .. V advanced), lowest first.'],
  ['cost', 'COST', 'By the size of the bill, cheapest first.'],
  ['size', 'SIZE', 'By footprint, smallest first.'],
];
/** POLISH v8: the cards' pictures render from the real 3D building at their full 128 x 96 size (they were 64 x 48 art px
 *  blown up 2x); the baked painting shows first, the render replaces it as the queue reaches the card */
const FRAMES = 24, PW = 128, PH = 96;
const hiArt = new Map<FKind, string>();
const hiQueue: { kind: FKind; img: HTMLImageElement }[] = [];
function wantHiArt(kind: FKind, img: HTMLImageElement) { const u = hiArt.get(kind); if (u) { img.src = u; img.style.imageRendering = 'auto'; return; } hiQueue.push({ kind, img }); }
/** render queued card pictures (a couple a frame: each is a small render and read-back) */
function pumpHiArt(n: number) {
  while (n-- > 0 && hiQueue.length) {
    const q = hiQueue.shift()!; if (!q.img.isConnected) continue;
    let u = hiArt.get(q.kind);
    if (!u) { const cv = spinFrame(q.kind, PW, PH, 0); if (!cv) continue; u = cv.toDataURL('image/png'); hiArt.set(q.kind, u); }
    q.img.src = u; q.img.style.imageRendering = 'auto';
  }
}

// ------------------------------------------------------------------ turntable frames (shared, a few per frame)
const reels = new Map<FKind, (HTMLCanvasElement | null)[]>();
let budget = 0;
function reelFrame(kind: FKind, i: number): HTMLCanvasElement | null {
  let r = reels.get(kind);
  if (!r) reels.set(kind, (r = new Array(FRAMES).fill(null)));
  if (!r[i] && budget > 0) { budget--; r[i] = spinFrame(kind, PW, PH, (i / FRAMES) * Math.PI * 2); }
  return r[i];
}

/** a card's housing: a small steel box, the picture sunk in a well with a lip, a status lamp in the corner */
function cardSpec(w: number, h: number, tone: Tone, lamp: 'green' | 'amber' | 'red', seed: number): HousingSpec {
  const s = panelSpec(w, h, { tone, seed, well: 'none', head: 6, foot: 6, side: 4, lamps: [], hazard: false, glands: 0, vents: false, guards: false });
  s.seamsY = [];
  s.rivets = false;
  s.wins = [{ x: 6, y: 6, w: w - 12, h: 100, back: true, cut: 4, lip: 3, lipTone: 'dark', screws: false }];
  s.lamps = [{ x: Math.round(w / 2), y: h - 7, r: 3, col: lamp, on: true }];
  return s;
}

/** the ROOM tool's three openings are ONE menu entry (research/path.ts MENU_ENTRY) and so ONE card, with a three-way
 *  DOOR / WINDOW / PORT choice on it (the room panel keeps its own DOOR / WINDOW / PORT keys) */
const OPENINGS = ['door', 'window', 'wall_port'] as FKind[];
const VAR_LABEL: Record<string, [string, number]> = { door: ['DOOR', 40], window: ['WINDOW', 50], wall_port: ['PORT', 40], room: ['ROOM', 40], belt1: ['MK I', 36], belt2: ['MK II', 40], belt3: ['MK III', 46], lift: ['LIFT', 38] };
/** a list with each menu entry folded into the first of its kinds that is in it */
export function oneCardEach(ks: FKind[]): FKind[] {
  const seen = new Set<string>();
  return ks.filter((k) => { const e = entryOf(k); if (seen.has(e)) return false; seen.add(e); return true; });
}
/** a menu entry as the catalogue shows it: its kinds (the open ones; the teaser's one), its tab, whether it is the teaser */
interface EntryCard { entry: string; kinds: FKind[]; home: BuildCat; teaser: boolean }
/** every card of the menu now, in catalogue order: an entry lives in the tab of its first open kind */
function entryCards(view: MenuView): EntryCard[] {
  const out = new Map<string, EntryCard>();
  for (const c of BUILD_CATS) for (const k of kindsIn(c.k)) {
    const e = entryOf(k);
    const open = view.kinds[e]?.includes(k);
    if (open) { const x = out.get(e); if (x) x.kinds.push(k); else out.set(e, { entry: e, kinds: [k], home: c.k, teaser: false }); }
    else if (view.teaserKind === k && !out.has(e)) out.set(e, { entry: e, kinds: [k], home: c.k, teaser: true });
  }
  return [...out.values()];
}
let varCss = false;
function installVarCSS() {
  if (varCss) return; varCss = true;
  const st = document.createElement('style'); st.id = 'bk-var-css';
  st.textContent = `.bk-var { position: absolute; left: 6px; right: 6px; top: 80px; z-index: 3; display: flex; justify-content: center; gap: 1px; }
.bk-card.vars .bk-built { display: none; }
.bk-var .kkey { cursor: pointer; }
.bk-var .kkey-t.k7-t16 { font: 11px 'OW Num', monospace; letter-spacing: 0; }
.bk-var.step { justify-content: space-between; align-items: center; left: 10px; right: 10px; }
.bk-var.step .bk-vn.k7-t16 { color: #f2ecd4; background: rgba(10,11,12,.82); padding: 0 6px; line-height: 18px; box-shadow: 0 0 0 1px #0a0b0c, inset 0 1px 0 rgba(255,255,255,.08); }`;
  document.head.append(st);
}

class Card {
  readonly el: HTMLDivElement;
  private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D; private img: HTMLImageElement; private costEl: HTMLDivElement; private builtEl: HTMLElement;
  private nameEl: HTMLElement; private factsEl: HTMLElement; private tierEl: HTMLElement; private lockEl: HTMLElement | null = null;
  lock: Lock; short = false; hot = false; ang = 0; private spin = 0; private cur = -1; private key = ''; private fr: Frame;
  /** the kinds this card offers (its menu entry's open kinds) and the one chosen */
  readonly variants: FKind[]; private vi = 0; private varKeys: PKey[] = []; private stepN: HTMLElement | null = null;
  get kind(): FKind { return this.variants[this.vi]; }
  constructor(kinds: FKind[], readonly cat: BuildCatalog, i: number, readonly teaser = false) {
    const kind = kinds[0];
    this.variants = kinds.filter((k) => FDEFS[k]);
    this.vi = 0;
    const d = FDEFS[kind], f = cat.f;
    this.lock = buildingLock(f.g, kind);
    const el = (this.el = document.createElement('div'));
    el.className = 'bk-card' + (this.lock.ok ? '' : ' locked') + (teaser ? ' teaser' : '');
    el.dataset.kind = kind;
    el.style.setProperty('--i', String(i));
    el.innerHTML = `<div class="bk-pic"><img class="bk-art" src="${art(kind)}" alt="" draggable="false"><canvas class="bk-spin" width="${PW * PIC_RES}" height="${PH * PIC_RES}"></canvas></div>`
      + `<b class="bk-tier k7-t16"></b><b class="bk-built k7-t16"></b>`
      + `<div class="bk-name k7-t16">${esc(d.name)}</div><div class="bk-facts k7-t16"></div><div class="bk-cost"></div>`;
    this.cv = el.querySelector('canvas')!; this.g = this.cv.getContext('2d')!; this.g.imageSmoothingEnabled = false;
    this.img = el.querySelector('.bk-art')!; this.costEl = el.querySelector('.bk-cost')!; this.builtEl = el.querySelector('.bk-built')!;
    this.nameEl = el.querySelector('.bk-name')!; this.factsEl = el.querySelector('.bk-facts')!; this.tierEl = el.querySelector('.bk-tier')!;
    if (this.variants.length > 1) {
      installVarCSS();
      el.classList.add('vars');
      const row = document.createElement('div'); row.className = 'bk-var';
      const labels = this.variants.map((k) => VAR_LABEL[k] ?? [shortName(k), 8 + shortName(k).length * 7] as [string, number]);
      if (this.variants.length <= 3 && labels.reduce((s, [, w]) => s + w + 1, 0) <= 128) {
        // up to three: a row of kit keys over the foot of the picture well; a key picks that kind and takes it in hand
        // (its own tooltip says what it is and costs)
        this.variants.forEach((k, j) => {
          const [lab, w] = labels[j];
          const key = pkey(lab, () => this.choose(j, true), { w, h: 22, tone: 'cream', lamp: false, sound: 'switch' });
          key.addEventListener('pointerdown', (e) => e.stopPropagation());
          bindTip(key, () => ({ ...buildingTip(this.cat.f, k), hint: [['Click', `take a ${FDEFS[k].name.toLowerCase()} in hand`]] }));
          row.append(key); this.varKeys.push(key);
        });
      } else {
        // more: a stepper (the previous and next kit keys either side of "2 / 5"); the card shows the one chosen
        row.classList.add('step');
        const n = document.createElement('b'); n.className = 'bk-vn k7-t16'; this.stepN = n;
        const arrow = (d: -1 | 1) => {
          const key = pkey('', () => this.choose((this.vi + d + this.variants.length) % this.variants.length), { w: 28, h: 26, tone: 'cream', lamp: false, sound: 'switch' });
          const im = new Image(); im.src = bpIcon(d < 0 ? 'prev' : 'next'); im.alt = ''; im.className = 'bk-varr'; key.querySelector('.kkey-t')!.append(im);
          key.addEventListener('pointerdown', (e) => e.stopPropagation());
          bindTip(key, () => ({ title: d < 0 ? 'PREVIOUS' : 'NEXT', desc: `The ${this.variants.length} kinds on this card: ${this.variants.map((k) => FDEFS[k].name).join(', ')}.`, hint: [['Click', 'show the ' + (d < 0 ? 'previous' : 'next') + ' one']] }));
          return key;
        };
        row.append(arrow(-1), n, arrow(1));
      }
      el.append(row);
    }
    this.paintKind();
    this.fr = frame(el, (w, h) => cardSpec(w, h, this.teaser ? 'dark' : this.lock.ok ? (this.cat.pick === this.kind ? 'brass' : 'steel') : 'dark', this.teaser ? 'amber' : !this.lock.ok ? 'red' : this.short ? 'amber' : 'green', 31), { pad: 8 });
    el.addEventListener('pointerenter', () => this.setHot(true));
    el.addEventListener('pointerleave', () => this.setHot(false));
    bindTip(el, () => (this.teaser ? teaserTip(this.cat.f, this.kind) : buildingTip(this.cat.f, this.kind)));
  }
  /** the chosen kind's name, facts, tier, picture, lock and bill */
  private paintKind() {
    const kind = this.kind, d = FDEFS[kind];
    this.lock = buildingLock(this.cat.f.g, kind);
    this.el.classList.toggle('locked', !this.lock.ok);
    this.el.dataset.kind = kind;
    // (the facts line fits the card at 18 px: "2x1 m · 0 MW"; the name takes a second line when it must)
    const pw = d.power < 0 ? `+${fmt(-d.power)} MW` : `${fmt(Math.max(0, d.power))} MW`;
    this.tierEl.textContent = this.teaser ? 'NEXT' : `TIER ${ROMAN[tierOf(kind)]}`;
    this.nameEl.textContent = d.name;
    this.factsEl.textContent = this.teaser ? 'ON THE PATH' : `${footW(d, 0)}x${footD(d, 0)} m · ${pw}`;
    requestAnimationFrame(() => this.fit());
    if (this.stepN) this.stepN.textContent = `${this.vi + 1} / ${this.variants.length}`;
    this.lockEl?.remove(); this.lockEl = null;
    if (!this.lock.ok && !this.teaser) { const l = document.createElement('span'); l.className = 'bk-lock'; l.innerHTML = `<img src="${bpIcon('lock')}" alt="">`; this.el.querySelector('.bk-pic')!.append(l); this.lockEl = l; }
    this.img.src = art(kind); this.img.style.imageRendering = ''; wantHiArt(kind, this.img);
    this.cur = -1;
    this.varKeys.forEach((k, j) => k.setOn(j === this.vi));
    this.key = '';
    this.refresh();
  }
  /** a name too long for one line wraps to two over the facts line (never an ellipsis) */
  private fit() {
    const n = this.nameEl; this.el.classList.remove('two');
    if (n.isConnected && n.scrollWidth > n.clientWidth + 1) this.el.classList.add('two');
  }
  /** pick one of the card's variants (the openings' DOOR / WINDOW / PORT) */
  choose(j: number, take = false) {
    if (j < 0 || j >= this.variants.length) return;
    const was = this.kind;
    if (j !== this.vi) { this.vi = j; this.paintKind(); this.fr?.repaint(); if (this.hot) this.cat.hover(this.kind, this); }
    if (!take) return;
    if (!this.lock.ok) { this.shake(); play('deny', 1, 0.45); return; }
    if (this.cat.pick === was && was !== this.kind) this.cat.setPick(null);
    this.cat.setPick(this.kind); this.cat.host.take(this.kind); this.ping();
  }
  /** the bill and the built count (kept current while the catalogue is open) */
  refresh() {
    const f = this.cat.f, lines = bill(f, this.kind), [n, s] = builtOf(f, this.kind);
    const short = lines.some((l) => l.short);
    const key = `${lines.map((l) => Math.min(l.have, l.need)).join(',')}|${n}|${s}|${this.lock.ok}`;
    if (key === this.key) return;
    const lampChanged = this.key !== '' && short !== this.short;
    this.key = key; this.short = short;
    this.el.classList.toggle('short', short);
    this.builtEl.textContent = n && s ? `${n} BUILT +${s}` : n ? `${n} BUILT` : s ? `${s} SITE${s > 1 ? 'S' : ''}` : '';
    if (!this.lock.ok) this.costEl.innerHTML = `<span class="bk-why k7-t16">${esc(shortWhy(this.lock.why))}</span>`;
    else {
      // the bill in the kit's item slots: the item, how many it takes; amber where the stores are short
      this.costEl.textContent = '';
      if (!lines.length) this.costEl.innerHTML = '<span class="bk-c free k7-t16">FREE</span>';
      for (const l of lines.slice(0, 3)) this.costEl.append(costSlot(l, 42).el);
    }
    if (lampChanged) this.fr.repaint();
  }
  setHot(on: boolean) {
    if (this.hot === on) return;
    this.hot = on;
    this.el.classList.toggle('hot', on);
    if (on) play('tick', 1.2, 0.22);
    this.cat.hover(on ? this.kind : null, this);
  }
  update(dt: number) {
    // under the pointer it turns right round; let go, it eases back to face front and the painted picture returns
    if (this.hot && this.lock.ok) { this.spin = Math.min(1, this.spin + dt * 4); this.ang += dt * 2.6; }
    else {
      this.spin = Math.max(0, this.spin - dt * 2.5);
      const TAU = Math.PI * 2, r = ((this.ang % TAU) + TAU) % TAU; this.ang = r > Math.PI ? r + (TAU - r) * Math.min(1, dt * 5) : r * (1 - Math.min(1, dt * 5));
    }
    const live = this.spin > 0.01 && (Math.abs(Math.sin(this.ang / 2)) > 0.02 || this.hot);
    this.el.classList.toggle('spin', live);
    if (!live) return;
    const i = ((Math.round((this.ang / (Math.PI * 2)) * FRAMES) % FRAMES) + FRAMES) % FRAMES;
    if (i === this.cur) return;
    const fr = reelFrame(this.kind, i); if (!fr) return;
    this.cur = i; this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.g.drawImage(fr, 0, 0);
  }
  /** the housing again (picked: brass; the lamp's colour) */
  repaint() { this.fr?.repaint(); }
  /** let go of the housing (its resize watch and canvas) */
  dispose() { this.fr?.dispose(); }
  ping() { this.el.classList.remove('ping'); void this.el.offsetWidth; this.el.classList.add('ping'); }
  shake() { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); }
  get imgEl() { return this.img; }
}
/** one line of a bill as a kit item slot (the item's icon, the count it takes; amber lit where the stores are short),
 *  with a tooltip saying what the item is and how much of it the stores hold */
export function costSlot(l: BillLine, S = 42) {
  const sl = slot(S, { tone: 'dark', hover: '', title: `${l.need} ${l.name}` });
  const im = new Image(); im.src = itemIcon(l.id, 32); im.alt = ''; im.draggable = false;
  sl.set({ icon: im, count: l.need, state: l.short ? 3 : 1 });
  sl.el.classList.add('bk-slot'); sl.el.classList.toggle('short', l.short); sl.el.tabIndex = -1;
  bindTip(sl.el, () => itemTip(l));
  return sl;
}
/** an item of a bill, in words */
export function itemTip(l: BillLine): TipContent {
  const it = ITEMS[l.id];
  return {
    title: l.name.toUpperCase(), sub: it ? `${it.cat === 'raw' ? 'Raw material' : it.cat === 'refined' ? 'Refined material' : it.cat === 'part' ? 'Machine part' : it.cat === 'assembly' ? 'Assembly' : it.cat === 'advanced' ? 'Advanced part' : it.cat === 'bio' ? 'Living material' : 'Material'}` : undefined,
    desc: it ? oneLine(say(it.desc)) : undefined,
    rows: [['Needed', l.need], ['In the stores', l.have], ...(l.short ? [['Short by', l.need - l.have] as [string, number]] : [])],
    status: l.short ? [`Short: haulers deliver what there is; the site waits for ${l.need - l.have} more.`, 'warn'] : ['Enough in the stores.', 'ok'],
  };
}
/** a variant key's label: the kind's name, shortened to fit a key (STRAW BED, TROUGH, CRATE ...) */
function shortName(k: FKind): string {
  const n = FDEFS[k].name.toUpperCase().replace(/^(STORAGE|BAIT|TIMBER|CAGE) /, '').replace(/ (MK\.?|MARK) /, ' ');
  return n.length > 9 ? n.split(' ')[0].slice(0, 9) : n;
}
/** the teaser card in a tooltip: what is coming next on the PATH and what opens it (its bill stays a surprise) */
function teaserTip(f: Factory, kind: FKind): TipContent {
  const lk = buildingLock(f.g, kind), d = FDEFS[kind];
  return { title: d.name.toUpperCase(), sub: 'NEXT ON THE PATH', desc: oneLine(say(d.desc)), status: [lk.why ? shortWhy(lk.why) : 'Soon.', 'info'] };
}
/** a building in a tooltip: what it is, what it costs, what it takes to run, where it goes, whether it can be built */
export function buildingTip(f: Factory, kind: FKind): TipContent {
  const d = FDEFS[kind], lines = bill(f, kind), [n, s] = builtOf(f, kind), lk = buildingLock(f.g, kind), short = lines.filter((l) => l.short);
  const up = upkeep(kind).filter(([k]) => k !== 'Hull');
  return {
    title: d.name.toUpperCase(), sub: `${catName(catOf(kind))}  ·  Tier ${ROMAN[tierOf(kind)]}  ·  ${footW(d, 0)} x ${footD(d, 0)} m`,
    desc: oneLine(say(d.desc)),
    // short: the full data stands on the BUILDING DATA card beside it
    rows: [
      ['Cost', lines.length ? lines.map((l) => `${l.need} ${l.name}`).join(', ') : 'free'],
      ['Power', up.find(([k]) => k === 'Power')?.[1] ?? 'none'],
      ['Build time', `${Math.round(workOf(d))} s`],
      ['Built', n || s ? `${n}${s ? ` (+${s} site${s > 1 ? 's' : ''})` : ''}` : 'none yet'],
    ],
    status: !lk.ok ? [lockWords(f, kind), 'bad'] : short.length ? [`Short of ${short.map((l) => `${l.need - l.have} ${l.name}`).join(', ')}: the site can still be staked.`, 'warn'] : ['Ready: everything is in the stores.', 'ok'],
    hint: lk.ok ? [['LMB', 'take in hand'], ['DRAG', 'onto the map'], ['R', 'turn']] : undefined,
  };
}
/** a lock line short enough for a card ('RESEARCH COLD CHAIN' -> 'Research Cold Chain') */
const shortWhy = (w: string) => { const s = w.charAt(0) + w.slice(1).toLowerCase(); return s.replace(/\b(lv|mk)\b/gi, (m) => m.toUpperCase()); };

export class BuildCatalog {
  readonly pan: Panel;
  readonly root: HTMLDivElement;
  private tabs = new Map<BuildCat, PKey>(); private tabN = new Map<BuildCat, HTMLElement>();
  private showKeys = new Map<Show, PKey>(); private sortKeys = new Map<Sort, PKey>();
  private strip: HTMLDivElement; private head: HTMLDivElement; private sub: HTMLDivElement; private q: HTMLInputElement; private thumb: HTMLDivElement; private track: HTMLDivElement;
  private cards: Card[] = [];
  cat: BuildCat = 'extraction'; show: Show = 'all'; sort: Sort = 'cat'; query = '';
  isOpen = false;
  /** the card under the pointer, and the last card clicked (the detail card shows the hovered one, else the picked) */
  hot: FKind | null = null; pick: FKind | null = null;
  private drag: { kind: FKind; card: Card; x: number; y: number; on: boolean; out: boolean; ghost: HTMLDivElement | null } | null = null;
  private lockKey = ''; private t = 0;
  /** the menu now (research/menu.ts): open entries, the teaser */
  private view: MenuView | null = null;
  private entries(): EntryCard[] { this.view = menuEntries(this.f.g); return entryCards(this.view); }
  private inCat(c: BuildCat, es = this.entries()) { return es.filter((e) => e.home === c); }

  constructor(readonly f: Factory, readonly host: CatalogHost) {
    registerColonyBuildings();
    const p = (this.pan = panel({ title: 'BUILD CATALOGUE', tone: 'blue', seed: 23, serial: 'SETTLEMENT WORKS', lamps: ['green', 'amber'], glands: 2, stencil: 'DRAG A CARD ONTO THE MAP', cls: 'bk' }));
    this.root = p.el;
    const body = p.body;
    body.innerHTML = `<div class="bk-tabs"></div><div class="bk-main"><div class="bk-bar"><label class="bk-q"><img src="${bpIcon('info')}" alt=""><input class="k7-t16" type="text" spellcheck="false" placeholder="${innerWidth < 1440 ? 'Search...' : 'Search buildings, materials...'}" aria-label="search the catalogue"></label><span class="bk-lbl k7-t16">SHOW</span><span class="bk-show"></span><span class="bk-lbl k7-t16">SORT</span><span class="bk-sort"></span></div>`
      + `<div class="bk-head"></div><div class="bk-sub k7-t16"></div><div class="bk-strip"></div><div class="bk-track"><div class="bk-thumb"></div></div></div>`;
    // FOLD: the catalogue sinks to its title band (more of the map to build on), SHOW brings it back
    const fold = pkey('FOLD', () => { const f = this.root.classList.toggle('fold'); fold.querySelector('.kkey-t')!.textContent = f ? 'SHOW' : 'FOLD'; fold.setOn(f); }, { w: 76, h: 24, tone: 'cream', lamp: 'amber', sound: 'switch' });
    fold.classList.add('bk-fold');
    bindTip(fold, () => ({ title: this.root.classList.contains('fold') ? 'SHOW THE CATALOGUE' : 'FOLD THE CATALOGUE', desc: 'Sinks the catalogue to its title band to free the map; the building in hand stays in hand.' }));
    this.root.appendChild(fold);
    document.body.appendChild(this.root);
    this.strip = body.querySelector('.bk-strip')!; this.head = body.querySelector('.bk-head')!; this.sub = body.querySelector('.bk-sub')!;
    this.q = body.querySelector('input')!; this.thumb = body.querySelector('.bk-thumb')!; this.track = body.querySelector('.bk-track')!;
    // the tabs: every category, its name and count
    const tabs = body.querySelector('.bk-tabs')!;
    // HUD v8: the tabs fit their column on narrow screens (they were 192 px in a 150 px column) and stay inside the
    // catalogue's height on short ones
    // V9 UI: the categories are FLOATING ICONS in two columns (the category's 32 x 32 sprite over its short name in
    // the category's own colour, the open count on a small lamp-coloured tag), no push keys; the one shown sits on a
    // lit plinth and lifts, the rest bob gently; hover wobbles
    for (const c of BUILD_CATS) {
      const k = document.createElement('button') as unknown as PKey; k.type = 'button'; k.className = 'bk-tab bk9-tab'; k.dataset.cat = c.k;
      accVars(k, CAT9[c.k][1]);
      const pad = document.createElement('canvas'); pad.className = 'bk9-pad'; padPx(30, CAT9[c.k][1], true).canvas(pad);
      const im = document.createElement('img'); im.className = 'bk9-ic'; im.alt = ''; im.draggable = false; im.src = pxURL(CAT9[c.k][0], 32) ?? '';
      const nm = document.createElement('span'); nm.className = 'bk9-nm'; nm.textContent = c.short;
      const n = document.createElement('b'); n.className = 'bk-tab-n';
      k.append(pad, im, nm, n);
      k.setOn = (on: boolean) => { if (k.classList.contains('on') !== on) { k.classList.toggle('on', on); if (on) pop(im, 0.4); } };
      k.addEventListener('click', () => { play('click', 1.2, 0.4); this.setCat(c.k); });
      k.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { play('tick', 1.3, 0.25); wobble(im); } });
      tabs.appendChild(k); this.tabs.set(c.k, k); this.tabN.set(c.k, n);
      bindTip(k, () => this.tabTip(c.k));
    }
    const sh = body.querySelector('.bk-show')!, so = body.querySelector('.bk-sort')!;
    for (const [s, l, tip] of SHOW) { const k = pkey(l, () => this.setShow(s), { h: 28, tone: 'cream', lamp: 'amber', sound: 'switch' }); sh.appendChild(k); this.showKeys.set(s, k); bindTip(k, () => ({ title: `SHOW: ${l}`, desc: tip })); }
    for (const [s, l, tip] of SORT) { const k = pkey(l, () => this.setSort(s), { h: 28, tone: 'cream', lamp: 'amber', sound: 'switch' }); so.appendChild(k); this.sortKeys.set(s, k); bindTip(k, () => ({ title: `SORT: ${l}`, desc: tip })); }
    // HUD v8: narrow screens sort with ONE key that steps through the orders (the five keys ran off the panel)
    // (the cycle key's own short words: 'SORT: CATALOGUE' ran past its 150 px at 720p)
    const sw = (l: string) => 'SORT: ' + (l === 'CATALOGUE' ? 'BASIC' : l);
    const cyc = pkey(sw(SORT.find((x) => x[0] === this.sort)![1]), () => { const i = SORT.findIndex((x) => x[0] === this.sort), n = SORT[(i + 1) % SORT.length]; this.setSort(n[0]); cyc.querySelector('.kkey-t')!.textContent = sw(n[1]); }, { w: 150, h: 28, tone: 'cream', lamp: false, sound: 'switch' });
    cyc.classList.add('bk-sortc'); so.parentElement!.appendChild(cyc);
    bindTip(cyc, () => ({ title: 'SORT ORDER', desc: SORT.find((x) => x[0] === this.sort)![2], status: ['Click for the next order', 'info'] }));
    // the search well: a sunk dark housing of its own
    const qw = body.querySelector('.bk-q') as HTMLElement;
    frame(qw, (w, h) => ({ w, h, tone: 'dark', seed: 5, depth: 3, cut: 3, cornerBolts: false, rivets: false, wins: [{ x: 2, y: 2, w: w - 4, h: h - 4, back: true, cut: 2, lip: 2, lipTone: 'dark', screws: false }] }), { pad: 6 });
    bindTip(qw, () => ({ title: 'SEARCH THE CATALOGUE', desc: 'Type part of a name, a material it is built from or a product it makes; every word must match. It searches every category at once.', rows: [['Example', 'ingot: what makes ingots'], ['Example', 'copper: built from or making copper']], hint: [['Esc', 'clear the search']] }));
    bindTip(this.head, () => this.headTip());
    this.q.addEventListener('input', () => { this.query = this.q.value.trim().toLowerCase(); this.fill(); });
    this.q.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { this.q.value = ''; this.query = ''; this.fill(); this.q.blur(); } });
    this.q.addEventListener('focus', () => play('tick', 1, 0.3));
    // the wheel runs the strip sideways
    this.strip.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); this.strip.scrollLeft += (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * 1.2; }, { passive: false });
    this.strip.addEventListener('scroll', () => this.placeThumb());
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.strip.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    this.syncKeys();
  }
  dispose() { removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); for (const c of this.cards) c.dispose(); this.pan.dispose(); }

  // ------------------------------------------------------------------ open / close, tabs, filters
  open(cat?: BuildCat) {
    const es = this.entries();
    if (cat) this.cat = cat;
    if (!this.inCat(this.cat, es).some((e) => !e.teaser)) { const c = BUILD_CATS.find((x) => this.inCat(x.k, es).some((e) => !e.teaser)) ?? BUILD_CATS.find((x) => this.inCat(x.k, es).length); if (c) this.cat = c.k; }
    this.isOpen = true;
    this.root.classList.remove('out'); void this.root.offsetWidth;
    this.root.classList.add('on', 'in');
    this.fill(true);
    setTimeout(() => this.root.classList.remove('in'), 1100);
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.endDrag();
    if (this.hot) this.hover(null, null);
    this.q.blur();
    this.root.classList.add('out'); this.root.classList.remove('on');
  }
  setCat(c: BuildCat) {
    if (this.query) { this.q.value = ''; this.query = ''; }
    if (c === this.cat && this.cards.length) return;
    this.cat = c; this.strip.scrollLeft = 0;
    this.fill(false, true);
  }
  private setShow(s: Show) { if (this.show === s) return; this.show = s; this.fill(false, true); }
  private setSort(s: Sort) { if (this.sort === s) return; this.sort = s; this.fill(false, true); }
  private syncKeys() {
    for (const [c, k] of this.tabs) k.setOn(c === this.cat && !this.query);
    for (const [s, k] of this.showKeys) k.setOn(s === this.show);
    for (const [s, k] of this.sortKeys) k.setOn(s === this.sort);
  }
  private headTip(): TipContent {
    const f = this.f, all = this.query ? this.list().map((e) => e.kinds[0]) : this.inCat(this.cat).map((e) => e.kinds[0]), open = all.filter((k) => buildingLock(f.g, k).ok), can = open.filter((k) => !bill(f, k).some((l) => l.short));
    return { title: this.query ? 'SEARCH RESULTS' : catName(this.cat).toUpperCase(), desc: this.query ? 'Buildings whose name, description, materials or products match every word.' : CAT_DESC[this.cat],
      rows: [['Buildings', all.length], ['Unlocked', open.length], ['Affordable now', can.length], ['Shown', this.cards.length], ['Show', SHOW.find((x) => x[0] === this.show)![1]], ['Sort', SORT.find((x) => x[0] === this.sort)![1]]] };
  }
  private tabTip(c: BuildCat) {
    const ks = this.inCat(c).map((e) => e.kinds[0]), open = ks.filter((k) => buildingLock(this.f.g, k).ok);
    const can = open.filter((k) => !bill(this.f, k).some((l) => l.short));
    return { title: catName(c).toUpperCase(), desc: CAT_DESC[c], rows: [['Buildings', ks.length] as [string, number], ['Unlocked', open.length] as [string, number], ['Affordable now', can.length] as [string, number]], status: open.length ? [`${open.length} of ${ks.length} can be built`, 'ok'] as [string, 'ok'] : ['Locked: unlock it on the skill tree', 'bad'] as [string, 'bad'] };
  }

  // ------------------------------------------------------------------ the cards
  /** what matches the search (every category) or the open tab, through the SHOW filter, in the SORT order */
  private list(): EntryCard[] {
    const f = this.f, q = this.query, es = this.entries();
    const match = (k: FKind) => {
      const d = FDEFS[k]; if (!d) return false;
      const outs = d.station ? recipesAt(d.station).flatMap((r) => Object.keys(r.out)) : [];
      const hay = [d.name, d.desc, catName(catOf(k)), ...Object.keys(d.cost).map((id) => ITEMS[id]?.name ?? id), ...outs.map((id) => ITEMS[id]?.name ?? id)].join(' ').toLowerCase();
      return q.split(/\s+/).every((w) => hay.includes(w));
    };
    let cs = q ? es.filter((e) => e.kinds.some(match)) : es.filter((e) => e.home === this.cat);
    const ok = (k: FKind) => buildingLock(f.g, k).ok;
    if (this.show === 'ready') cs = cs.filter((e) => !e.teaser && e.kinds.some((k) => ok(k) && !bill(f, k).some((l) => l.short)));
    if (this.show === 'locked') cs = cs.filter((e) => e.teaser);
    const byKind = new Map(cs.map((e) => [e.kinds[0], e]));
    const ks = cs.map((e) => e.kinds[0]);
    const base = new Map(ks.map((k, i) => [k, i]));
    const by: Record<Sort, (a: FKind, b: FKind) => number> = {
      cat: (a, b) => Number(!ok(a)) - Number(!ok(b)) || base.get(a)! - base.get(b)!,
      name: (a, b) => FDEFS[a].name.localeCompare(FDEFS[b].name),
      tier: (a, b) => tierOf(a) - tierOf(b) || billSum(a) - billSum(b),
      cost: (a, b) => billSum(a) - billSum(b),
      size: (a, b) => FDEFS[a].w * FDEFS[a].d - FDEFS[b].w * FDEFS[b].d || billSum(a) - billSum(b),
    };
    return [...ks].sort(by[this.sort]).map((k) => byKind.get(k)!);
  }
  /** (re)build the strip; the old cards drop out, the new ones bounce in one after another */
  private fill(first = false, swap = false) {
    const old = [...this.strip.children] as HTMLElement[];
    if (swap) {
      // the old row leaves in place (lifted out of the flow), its cards dropping one after another
      for (const r of old) { r.style.position = 'absolute'; r.style.left = r.offsetLeft + 'px'; r.style.top = r.offsetTop + 'px'; r.style.pointerEvents = 'none'; }
      old.forEach((r) => r.querySelectorAll('.bk-card').forEach((e, i) => { e.classList.add('drop'); (e as HTMLElement).style.setProperty('--i', String(Math.min(i, 8))); }));
      setTimeout(() => old.forEach((e) => e.remove()), 240);
    } else this.strip.innerHTML = '';
    const gone = this.cards;
    setTimeout(() => gone.forEach((c) => c.dispose()), swap ? 260 : 0);
    this.cards = [];
    this.syncKeys();
    const ks = this.list(), f = this.f;
    const row = document.createElement('div'); row.className = 'bk-row' + (first ? ' first' : '');
    ks.forEach((e, i) => { const c = new Card(e.kinds, this, i, e.teaser); this.cards.push(c); row.appendChild(c.el); });
    if (!ks.length) row.innerHTML = `<div class="bk-none k7-t16">${this.query ? `Nothing matches "${esc(this.query)}". Try a material (ferrite, copper) or a product (ingot, glass).` : this.show === 'ready' ? 'Nothing here can be built from the stores right now: gather more materials, or show ALL.' : this.show === 'locked' ? 'Nothing locked here: everything in this category is open.' : 'Nothing in this category yet.'}</div>`;
    this.strip.appendChild(row);
    // the header: the category (or the search), what it is for, its counts
    const all = (this.query ? ks : this.inCat(this.cat)).map((e) => e.kinds[0]), open = all.filter((k) => buildingLock(f.g, k).ok), can = open.filter((k) => !bill(f, k).some((l) => l.short));
    const title = this.query ? `SEARCH: "${this.query.toUpperCase()}"` : catName(this.cat).toUpperCase();
    this.head.innerHTML = `<span class="bk-head-t k7-t16">${esc(title)}</span><span class="bk-head-r k7-t16">${all.length} building${all.length === 1 ? '' : 's'}  ·  ${open.length} unlocked  ·  ${can.length} affordable now${ks.length !== all.length ? `  ·  ${ks.length} shown` : ''}</span>`;
    this.sub.textContent = this.query ? `Across every category: ${[...new Set(ks.map((e) => catName(e.home)))].join(', ') || 'none'}.` : `${CAT_DESC[this.cat]} Click a card to take it in hand, or drag it onto the map.`;
    this.head.classList.remove('flash'); void this.head.offsetWidth; this.head.classList.add('flash');
    this.lockKey = this.locks();
    this.counts();
    requestAnimationFrame(() => this.placeThumb());
  }
  private locks() { return this.entries().map((e) => `${e.entry}:${e.kinds.length}${e.teaser ? '?' : ''}`).join('|'); }
  /** the tabs' counts and lamps */
  private counts() {
    const es = this.entries();
    for (const c of BUILD_CATS) {
      const cs = this.inCat(c.k, es), open = cs.filter((e) => !e.teaser).length;
      const n = this.tabN.get(c.k)!;
      n.textContent = String(open);
      const k = this.tabs.get(c.k)!;
      // V9: a tab with nothing open and no teaser is hidden; a tab holding only the teaser is dim
      k.style.display = cs.length ? '' : 'none';
      k.classList.toggle('dead', !open);
      n.title = `${open} open${cs.some((e) => e.teaser) ? ' and the next one' : ''}`;
    }
  }
  private placeThumb() {
    const s = this.strip, W = s.scrollWidth, w = s.clientWidth;
    this.track.classList.toggle('on', W > w + 4);
    if (W <= w + 4) return;
    const tw = Math.max(40, (w / W) * this.track.clientWidth), x = (s.scrollLeft / (W - w)) * (this.track.clientWidth - tw);
    this.thumb.style.width = Math.round(tw) + 'px'; this.thumb.style.left = Math.round(x) + 'px';
  }
  /** the detail card follows this */
  onHover?: (k: FKind | null) => void;
  hover(k: FKind | null, _c: Card | null) { this.hot = k; this.onHover?.(k); }
  cardOf(kind: FKind) { return this.cards.find((c) => c.kind === kind) ?? this.cards.find((c) => c.variants.includes(kind)) ?? null; }
  /** a building was placed from this card */
  placed(kind: FKind) { this.cardOf(kind)?.ping(); }
  /** is a screen point over the catalogue */
  over(x: number, y: number) { const r = this.root.getBoundingClientRect(); return this.isOpen && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }

  // ------------------------------------------------------------------ drag and drop
  private down(e: PointerEvent) {
    if (e.button !== 0) return;
    const el = (e.target as HTMLElement).closest('.bk-card') as HTMLElement | null; if (!el) return;
    const c = this.cards.find((x) => x.el === el); if (!c) return;
    e.preventDefault();
    if (!c.lock.ok) { c.shake(); play('deny', 1, 0.45); this.setPick(c.kind); return; }
    this.drag = { kind: c.kind, card: c, x: e.clientX, y: e.clientY, on: false, out: false, ghost: null };
  }
  /** the picked card (brass, lit): clicked, dragged, or the building in hand */
  setPick(k: FKind | null) {
    if (k === this.pick) return;
    const was = this.pick; this.pick = k;
    // a card of variants shows the one in hand (the room panel's DOOR / WINDOW / PORT keys take one too)
    if (k) { const c = this.cards.find((x) => x.variants.length > 1 && x.variants.includes(k) && x.kind !== k); c?.choose(c.variants.indexOf(k)); }
    for (const c of this.cards) if (c.kind === k || c.kind === was || (was && c.variants.includes(was))) { c.el.classList.toggle('picked', c.kind === k); c.repaint(); }
  }
  private onMove = (e: PointerEvent) => {
    const d = this.drag; if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
      d.on = true;
      d.ghost = document.createElement('div'); d.ghost.className = 'bk-drag';
      d.ghost.innerHTML = `<img src="${art(d.kind)}" alt="">`;
      document.body.appendChild(d.ghost);
      d.card.el.classList.add('lifted');
      this.setPick(d.kind);
      play('lift', 1, 0.5);
    }
    if (!d.on || !d.ghost) return;
    const over = this.host.overUi(e.clientX, e.clientY);
    d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px';
    if (!over && !d.out) { d.out = true; d.ghost.classList.add('out'); this.host.dragStart(d.kind); }
    if (over && d.out) d.ghost.classList.remove('out');
    if (d.out) this.host.dragMove(e.clientX, e.clientY, over);
  };
  private onUp = (e: PointerEvent) => {
    const d = this.drag; if (!d) return;
    this.drag = null;
    d.card.el.classList.remove('lifted');
    if (!d.on) { d.ghost?.remove(); if (e.button === 0) { this.setPick(d.kind); this.host.take(d.kind); d.card.ping(); } return; }
    const over = this.host.overUi(e.clientX, e.clientY);
    if (d.ghost) {
      // back onto the panels: it flies home; onto the map: it is gone into the ghost
      const g = d.ghost;
      if (over || !d.out) { const r = d.card.imgEl.getBoundingClientRect(); g.classList.remove('out'); g.classList.add('home'); g.style.left = r.left + r.width / 2 + 'px'; g.style.top = r.top + r.height / 2 + 'px'; setTimeout(() => g.remove(), 260); }
      else g.remove();
    }
    if (d.out) this.host.dragEnd(e.clientX, e.clientY, over);
  };
  private endDrag() { if (this.drag) { this.drag.ghost?.remove(); this.drag.card.el.classList.remove('lifted'); this.drag = null; } }

  update(dt: number) {
    if (!this.isOpen) return;
    this.t += dt;
    budget = 2;
    pumpHiArt(2);
    for (const c of this.cards) c.update(dt);
    const sec = Math.floor(this.t) !== Math.floor(this.t - dt);
    // research finished while the catalogue is up: rebuild; the stores changed: the bills and lamps follow
    if (sec && this.locks() !== this.lockKey) this.fill();
    else if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) for (const c of this.cards) c.refresh();
  }
}
