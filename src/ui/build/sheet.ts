// THE BLUEPRINT SHEET (V7: "when you click a building, the info shows as a kind of blueprint"). A sheet of textured
// cyan-blue blueprint paper (paper.ts: mottled diazo stock, fibres, a printed grid and border, a fold, a dog-ear), held by
// two steel bulldog clips, slides in from the right and unrolls. On it, all pixel art at 2 CSS px per art px:
//   the building's TECHNICAL DRAWING traced from its own model (drawing.ts): a big isometric view, a plan and a front
//   elevation with dimension lines in metres; its RECIPES as item icons (in -> out, the time), the current one bracketed
//   (click another to switch); a POWER dial (MW, how well the grid feeds it) and a STATUS dial (working / idle / starved /
//   blocked / dark) with a lamp; the craft in progress and the hull as cell bars; what is IN and OUT as icons with counts;
//   the CREW: its operator and the haulers on its routes as portraits in slots, the free workers waiting beside them.
//   ASSIGN by dragging a portrait onto a slot; drag one off the sheet to free it.
//   Physical icons along the bottom: MOVE, ROTATE, PAUSE / RUN, NODE MAP, DISMANTLE.
// Minimal text: the name, numbers, one status word.
import type { Factory, FBuilding } from '../../factory/factory';
import type { Build } from '../../factory/build';
import { STATUS_COL, STATUS_NAME, type Status } from '../../factory/status';
import { recipesAt, perMin, type Recipe } from '../../factory/recipes';
import { ITEMS, itemIcon, type ItemId } from '../../factory/items';
import type { Creature } from '../../game/creature';
import { thumb } from '../thumbs';
import { techDrawing } from './drawing';
import { blueprintSheet, bulldogClip } from './paper';
import { floatBtn, bpIcon, type FloatBtn } from './bpicons';
import { play } from './juice';
import { Px, cellBar, INK } from '../kit/px';
import { bitText } from '../kit/bitfont';
import { RAMPS as P } from '../../art/palette';
import { matPixels } from '../../gfx/mat';
import { recipeWords, statusWords, itemName } from './info';
import { bindTip, showTip, hideTip, type TipContent } from '../kit/panel';

const W = 300, H = 476; // art px (shown at 2x)
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const WHITE = hex(P.quartz[5]), PALE = hex(P.sapphire[6]), MIDB = hex(P.sapphire[5]), AMB = hex(P.glowAmber[4]);
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
const fmt = (n: number) => (n >= 100 ? Math.round(n).toString() : n >= 10 ? n.toFixed(0) : n.toFixed(1).replace(/\.0$/, ''));
const ST_ORDER: Status[] = ['working', 'idle', 'starved', 'blocked', 'nopower'];

/** a library material's texel at (x, y), times a light factor (the dials' brass and enamel) */
function texel(name: string, x: number, y: number, k = 1) {
  const m = matPixels(name, 1), i = (((y % m.h) + m.h) % m.h * m.w + (((x % m.w) + m.w) % m.w)) * 4, d = m.data;
  return (Math.min(255, Math.round(d[i] * k)) << 16) | (Math.min(255, Math.round(d[i + 1] * k)) << 8) | Math.min(255, Math.round(d[i + 2] * k));
}
/** the recipe arrow: a white pixel arrow with an ink rim (12 x 7 art px) */
let ARROW = '';
function arrowUrl() {
  if (ARROW) return ARROW;
  const p = new Px(12, 7), c = P.quartz[5];
  p.rect(0, 3, 9, 1, c); for (let k = 0; k < 4; k++) p.rect(8 - k + 3, 3 - k, 1, 1 + k * 2, c);
  p.outline(INK);
  return (ARROW = p.url());
}
interface Route { id: number; from: string; to: string; workers: number[] }
type Logi = { routes: Route[]; sync(force?: boolean): void };

export class BlueprintSheet {
  readonly root: HTMLDivElement;
  private paper: HTMLCanvasElement; private art: HTMLCanvasElement; private ag: CanvasRenderingContext2D;
  private title: HTMLDivElement; private desc: HTMLDivElement; private status: HTMLDivElement; private statusKey = ''; private recs: HTMLDivElement; private bufs: HTMLDivElement; private crew: HTMLDivElement; private acts: HTMLDivElement;
  b: FBuilding | null = null;
  isOpen = false;
  private key = ''; private crewKey = ''; private bufKey = '';
  private t = 0; private slow = 0;
  private needle = { p: 0, s: 0 };
  private drag: { c: Creature; from: 'pool' | 'op' | 'haul'; ghost: HTMLImageElement; x: number; y: number; on: boolean } | null = null;
  private pauseBtn: FloatBtn | null = null;

  constructor(readonly f: Factory, readonly build: Build, readonly host: { closed(): void; nodes(b: FBuilding): void }) {
    const r = (this.root = document.createElement('div'));
    r.className = 'bs';
    // the sheet sits in a bolted steel frame (the Blender kit's window frame, hud7/ind.ts .ind-fr) round the paper
    const body0 = () => r.querySelector('.bs-body') as HTMLElement | null;
    r.innerHTML = `<div class="bs-body"><canvas class="bs-paper"></canvas><canvas class="bs-art"></canvas><div class="bs-title k7-t32"></div><div class="bs-desc"></div><div class="bs-h h-draw" data-tip="sec:draw">DRAWINGS: ISO, PLAN AND FRONT (METRES)</div><div class="bs-h h-rec" data-tip="sec:rec">RECIPES (CLICK ONE TO SWITCH)</div><div class="bs-recs"></div><div class="bs-h h-gauge" data-tip="sec:gauge">POWER (MW)  ·  STATUS  ·  BATCH  ·  HULL</div><div class="bs-status" data-tip="status"></div><div class="bs-h h-buf" data-tip="sec:buf">STORES</div><div class="bs-bufs"></div><div class="bs-h h-crew" data-tip="sec:crew">CREW: DRAG A WORKER ONTO A SLOT TO ASSIGN, OFF TO FREE</div><div class="bs-crew"></div></div><canvas class="bs-clip a"></canvas><canvas class="bs-clip b"></canvas><div class="bs-acts"></div>`;
    { const b = body0(); if (b) { b.classList.add('ind-fr'); b.style.setProperty('--ind-fo', '8px'); b.style.setProperty('--ind-fb', '20px'); } }
    document.body.appendChild(r);
    this.paper = r.querySelector('.bs-paper')!; this.art = r.querySelector('.bs-art')!;
    this.title = r.querySelector('.bs-title')!; this.desc = r.querySelector('.bs-desc')!; this.status = r.querySelector('.bs-status')!; this.recs = r.querySelector('.bs-recs')!; this.bufs = r.querySelector('.bs-bufs')!; this.crew = r.querySelector('.bs-crew')!; this.acts = r.querySelector('.bs-acts')!;
    blueprintSheet(W, H, { seed: 11, border: 6, folds: { y: [0.46] }, dogEar: true }).canvas(this.paper);
    this.art.width = W; this.art.height = H;
    this.ag = this.art.getContext('2d')!; this.ag.imageSmoothingEnabled = false;
    const clip = bulldogClip();
    for (const c of r.querySelectorAll<HTMLCanvasElement>('.bs-clip')) clip.canvas(c);
    const close = floatBtn('cancel', '', () => this.close(), { size: 48, cls: 'bs-x', sound: 'close' });
    bindTip(close, () => ({ title: 'CLOSE THE SHEET', desc: 'Puts the blueprint sheet away; the building keeps working.', hint: [['Esc', 'close']] }));
    r.appendChild(close);
    // every marked element on the sheet explains itself (the kit's tooltip, computed when the pointer arrives)
    r.addEventListener('pointerover', (e) => {
      const el = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null;
      if (el === this.tipEl) return;
      this.tipEl = el;
      const c = el && this.b ? this.tipOf(el.dataset.tip!) : null;
      if (c && el) showTip(c, el); else hideTip();
    });
    r.addEventListener('pointerleave', () => { this.tipEl = null; hideTip(); });
    r.addEventListener('pointerdown', (e) => e.stopPropagation());
    r.addEventListener('wheel', (e) => e.stopPropagation());
    this.recs.addEventListener('click', (e) => this.pickRecipe(e));
    this.crew.addEventListener('pointerdown', (e) => this.dragStart(e));
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
  }
  private tipEl: HTMLElement | null = null;
  /** the words behind a marked element: 'sec:*' a section, 'status', 'item:<in|out|held|seam|rin|rout>:<id>', 'rec:<id>',
   *  'face:<op|haul|pool>:<creature id>', 'slot:<op|haul|pool>' */
  private tipOf(key: string): TipContent | null {
    const b = this.b; if (!b) return null;
    const f = this.f, d = b.def, [a, k, id] = key.split(':');
    if (a === 'sec') return ({
      draw: { title: 'TECHNICAL DRAWINGS', desc: 'Traced from the building\'s own model: an isometric view, the plan from above and the front, with the sizes in metres.', rows: [['Footprint', `${b.fw} x ${b.fd}`, 'm'], ['Height', fmt(d.h), 'm']] },
      rec: { title: 'RECIPES', desc: 'What it can make. The lit row is running; click another to switch (locked ones need research). Each row: what goes in, what comes out, the batch time and the rate.', hint: [['LMB', 'switch recipe']] },
      gauge: { title: 'POWER  ·  STATUS  ·  BATCH  ·  HULL', desc: 'The left dial is its power in MW; the right dial its state (working, starved, blocked, no power). The bars: the batch in progress and the hull.' },
      buf: { title: 'STORES', desc: 'What sits in its buffers: IN is waiting to be used (with the cap), OUT is made and waiting to be carried off, HELD is stock in a store, SEAM is the ore left under a miner.' },
      crew: { title: 'CREW', desc: 'Its OPERATOR works at the machine (faster with one); HAULERS carry along its node-map routes; FREE WORKERS stand idle. Drag a portrait onto a slot to assign it, off the sheet to free it.', hint: [['DRAG', 'assign'], ['DRAG OFF', 'free']] },
    } as Record<string, TipContent>)[k] ?? null;
    if (a === 'status') {
      const [head, line] = statusWords(f, b), g = f.gridOf(b);
      return { title: head, desc: line, rows: [['Power', d.power > 0 ? `draws ${fmt(d.power)}` : d.power < 0 ? `makes ${fmt(-d.power)}` : 'none', 'MW'], ...(g ? [['Grid', `${fmt(g.supply)} made / ${fmt(g.demand)} used`, 'MW'] as [string, string, string]] : []), ['Hull', `${Math.ceil(b.hp)} / ${b.maxHp}`, 'HP'], ...(b.recipe ? [['Batch', Math.round(b.prog * 100), '%'] as [string, number, string]] : [])], status: [b.on ? 'Switched on.' : 'Switched off: press RUN.', b.on ? 'ok' : 'warn'] };
    }
    if (a === 'item') {
      const it = ITEMS[id]; if (!it) return null;
      const where: Record<string, string> = { in: 'In its input buffer, waiting to be used.', out: 'Made and waiting to be carried off.', held: 'Kept in this store.', seam: 'Left in the seam under it.', rin: 'Goes in, per batch.', rout: 'Comes out, per batch.' };
      return { title: it.name.toUpperCase(), sub: where[k], desc: it.desc, rows: [['In the settlement\'s stores', Math.floor(f.count(id))]] };
    }
    if (a === 'rec') {
      const r = this.recipes().find((x) => x.id === k); if (!r) return null;
      const ok = f.recipeOk(r), on = b.recipe === r, o = Object.entries(r.out)[0];
      return { title: r.name.toUpperCase(), desc: recipeWords(r) + '.', rows: [['Batch', r.t, 's'], ...(o && !r.robot ? [['Output', fmt(perMin(r, o[1] ?? 0)), 'per min'] as [string, string, string]] : [])], status: on ? ['Running now.', 'ok'] : ok ? ['Click to switch to it.', 'info'] : ['Locked: research it first.', 'bad'], hint: on || !ok ? undefined : [['LMB', 'switch']] };
    }
    if (a === 'face') {
      const c = f.workers.list.find((w) => String(w.c.id) === id)?.c; if (!c) return null;
      const job = f.workers.of(c)?.job ?? 'idle';
      return { title: c.sp.name.toUpperCase(), sub: k === 'op' ? 'Operator of this building' : k === 'haul' ? 'Hauler on its routes' : job === 'idle' ? 'Free worker' : `Worker (${job})`, desc: k === 'op' ? 'Works at the machine: it runs faster. Drag off the sheet to free them.' : k === 'haul' ? 'Carries along this building\'s node-map routes.' : 'Idle: drag onto OPERATOR or HAULERS to give them work here.', hint: [['DRAG', k === 'pool' ? 'assign' : 'move or free']] };
    }
    if (a === 'slot') return ({ op: { title: 'OPERATOR', desc: d.operable ? 'One worker posted at the machine; with nobody here it still runs, slower.' : 'This building takes no operator.' }, haul: { title: 'HAULERS', desc: 'Workers carrying along this building\'s routes on the node map.' }, pool: { title: 'FREE WORKERS', desc: 'Workers with no job right now. Drag one onto a slot.' } } as Record<string, TipContent>)[k] ?? null;
    return null;
  }
  dispose() { removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); this.root.remove(); }

  // ------------------------------------------------------------------ open / close
  open(b: FBuilding) {
    const again = this.isOpen && this.b !== b;
    this.b = b; this.key = ''; this.crewKey = ''; this.bufKey = '';
    if (!this.isOpen) {
      this.isOpen = true;
      this.root.classList.remove('off'); void this.root.offsetWidth;
      this.root.classList.add('on');
      play('swoosh', 1.1, 0.4); setTimeout(() => play('paper', 1, 0.5), 220); setTimeout(() => play('clink', 1.3, 0.35), 420);
    } else if (again) {
      // another building: the sheet is swapped with a quick flutter
      this.root.classList.remove('flip'); void this.root.offsetWidth; this.root.classList.add('flip');
      play('paper', 1.15, 0.45);
    }
    this.render();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false; this.b = null;
    this.root.classList.remove('on', 'flip'); this.root.classList.add('off');
    play('swooshOut', 1, 0.4);
    this.host.closed();
  }

  // ------------------------------------------------------------------ the sheet's content
  private render() {
    const b = this.b; if (!b) return;
    const d = b.def;
    this.title.textContent = d.name.toUpperCase();
    this.desc.textContent = d.desc;
    this.statusKey = '';
    this.drawStatic();
    this.renderRecipes();
    this.renderActs();
    this.live(true);
  }
  /** the technical drawings and their dimension lines (once per building) */
  private drawStatic() {
    const b = this.b!, d = b.def, g = this.ag;
    g.clearRect(0, 0, W, H);
    const iso = techDrawing(b.kind, 'iso', 180, 132), plan = techDrawing(b.kind, 'plan', 88, 60), front = techDrawing(b.kind, 'front', 88, 60);
    if (iso) g.drawImage(iso.cv, 10, 62);
    // the right column: plan and front elevation, framed, with their dimensions
    const box = (x: number, y: number, w: number, h: number) => { g.fillStyle = MIDB; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h); };
    if (plan) { g.drawImage(plan.cv, 200, 64); box(198, 62, 92, 64); this.dims(plan.scale, 200 + 44, 64 + 30, d.w, d.d, 'plan'); }
    if (front) { g.drawImage(front.cv, 200, 136); box(198, 134, 92, 64); this.dims(front.scale, 200 + 44, 136 + 30, d.w, d.h, 'front'); }
    // rules between the blocks
    g.fillStyle = PALE;
    for (const y of [202, 278, 376, 408]) for (let x = 10; x < W - 10; x++) if ((x >> 1) % 3 !== 2) g.fillRect(x, y, 1, 1);
  }
  /** dimension lines round a view: arrows, ticks and the size in metres */
  private dims(scale: number, cx: number, cy: number, a: number, bb: number, kind: 'plan' | 'front') {
    const g = this.ag, la = Math.round(a * scale), lb = Math.round(bb * scale);
    const x0 = Math.round(cx - la / 2), x1 = x0 + la, yb = Math.min(cy + 29, Math.round(cy + (kind === 'front' ? lb : lb / 2) + 4));
    g.fillStyle = WHITE;
    if (la > 6 && la < 92) {
      g.fillRect(x0, yb, la, 1); g.fillRect(x0, yb - 2, 1, 5); g.fillRect(x1 - 1, yb - 2, 1, 5);
      g.fillRect(x0 + 1, yb - 1, 2, 1); g.fillRect(x0 + 1, yb + 1, 2, 1); g.fillRect(x1 - 3, yb - 1, 2, 1); g.fillRect(x1 - 3, yb + 1, 2, 1);
      const s = fmt(a), tw = s.length * 6;
      g.fillStyle = hex(P.sapphire[2]); g.fillRect(Math.round(cx - tw / 2) - 2, yb - 5, tw + 4, 10);
      bitText(g, s, Math.round(cx - tw / 2), yb - 7, { color: WHITE });
    }
    if (lb > 6 && lb < 62) {
      const xr = Math.min(288, Math.round(cx + la / 2 + 4)), y0 = Math.round(kind === 'front' ? cy + 26 - lb : cy - lb / 2), y1 = y0 + lb;
      g.fillStyle = WHITE;
      g.fillRect(xr, y0, 1, lb); g.fillRect(xr - 2, y0, 5, 1); g.fillRect(xr - 2, y1 - 1, 5, 1);
      const s = fmt(bb);
      bitText(g, s, xr - 4 - s.length * 6, Math.round((y0 + y1) / 2) - 7, { color: AMB });
    }
  }
  private recipes(): Recipe[] { const d = this.b?.def; return d?.station && d.station !== 'boiler' && d.station !== 'lab' ? recipesAt(d.station) : d?.station ? recipesAt(d.station) : []; }
  private renderRecipes() {
    // the running recipe first, then the others it could switch to
    const b = this.b!, all = this.recipes(), rs = [...all].sort((x, y) => Number(y === b.recipe) - Number(x === b.recipe) || Number(this.f.recipeOk(y)) - Number(this.f.recipeOk(x))).slice(0, 3);
    if (!rs.length) {
      // no recipe: what the building does, as icons (an extractor's seam, a store's contents)
      this.recs.innerHTML = '';
      return;
    }
    const side = (s: Recipe['in'], k: 'rin' | 'rout') => Object.entries(s).filter(([id]) => ITEMS[id]).map(([id, n]) => `<span class="bs-it" data-tip="item:${k}:${id}"><img src="${itemIcon(id, 32)}" alt=""><b class="k7-t16">${n}</b></span>`).join('');
    this.recs.innerHTML = rs.map((r) => {
      const ok = this.f.recipeOk(r), on = b.recipe === r;
      const out = r.robot ? `<span class="bs-it"><img src="${itemIcon('iron_plate', 32)}" alt=""></span>` : side(r.out, 'rout');
      const rate = Object.entries(r.out)[0];
      return `<div class="bs-rec ${on ? 'on' : ''} ${ok ? '' : 'locked'}" data-rec="${r.id}" data-tip="rec:${r.id}"><span class="bs-in">${side(r.in, 'rin')}</span><img class="bs-arrow" src="${arrowUrl()}" alt=""><span class="bs-out">${out}</span><span class="bs-time">${esc(recipeWords(r))}${on ? '  (running)' : ok ? '' : '  (locked)'}</span></div>`;
    }).join('');
  }
  private pickRecipe(e: MouseEvent) {
    const el = (e.target as HTMLElement).closest('[data-rec]') as HTMLElement | null, b = this.b; if (!el || !b) return;
    const r = this.recipes().find((x) => x.id === el.dataset.rec); if (!r) return;
    if (!this.f.recipeOk(r)) { play('deny', 1, 0.5); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); return; }
    if (b.recipe !== r) { this.f.setRecipe(b, r); b.auto = false; play('turn', 1.1, 0.5); this.renderRecipes(); }
  }
  private renderActs() {
    const b = this.b!, bd = this.build;
    this.acts.innerHTML = '';
    const TIP: Record<string, string> = { MOVE: 'Pick it up in build mode and set it down elsewhere; its stock, recipe, crew and routes go with it.', TURN: 'Turn it a quarter where it stands.', PAUSE: 'Switch it off: it stops and draws no power.', RUN: 'Switch it back on.', NODES: 'Open the node map on this building to wire routes in and out.', 'TAKE DOWN': 'Dismantle it: the whole bill and its contents go back to the stores.' };
    const KEY: Record<string, [string, string]> = { MOVE: ['M', 'move (build mode)'], TURN: ['R', 'turn (build mode)'], 'TAKE DOWN': ['Del', 'take down (build mode)'] };
    const add = (icon: Parameters<typeof floatBtn>[0], name: string, fn: () => void, sound?: string) => {
      const e = floatBtn(icon, name, fn, { size: 48, sound }); this.acts.appendChild(e);
      bindTip(e, () => ({ title: name, sub: this.b?.def.name, desc: TIP[name] ?? name, hint: KEY[name] ? [KEY[name]] : undefined }));
      return e;
    };
    add('move', 'MOVE', () => { const t = this.b; if (!t) return; this.close(); if (!bd.active) bd.open(null, 'select'); bd.pickUp(t); }, 'lift');
    add('rotate', 'TURN', () => { const t = this.b; if (!t) return; bd.selected = t; bd.turnSelected(); const nb = bd.selected; if (nb && nb !== t && !(nb as { need?: unknown }).need) this.open(nb as FBuilding); }, 'turn');
    this.pauseBtn = (b.def.power > 0 || b.def.station || b.def.extract) ? add(b.on ? 'pause' : 'play', b.on ? 'PAUSE' : 'RUN', () => { const t = this.b; if (!t) return; t.on = !t.on; this.renderActs(); }, 'clunk') : null;
    add('jack', 'NODES', () => { const t = this.b; if (t) { this.close(); this.host.nodes(t); } }, 'pick');
    add('dismantle', 'TAKE DOWN', () => { const t = this.b; if (!t) return; this.close(); bd.dismantle(t); }, 'clink');
  }

  // ------------------------------------------------------------------ live values (4 times a second)
  update(dt: number) {
    if (!this.isOpen || !this.b) return;
    this.t += dt; this.slow -= dt;
    if (this.b.dead) { this.close(); return; }
    // the needles swing to their values
    const tp = this.powerFrac(), ts = Math.max(0, ST_ORDER.indexOf(this.b.status === 'offline' ? 'nopower' : this.b.status));
    const dp = tp - this.needle.p, ds = ts - this.needle.s;
    this.needle.p += dp * Math.min(1, dt * 6) + Math.sin(this.t * 13) * 0.002;
    this.needle.s += ds * Math.min(1, dt * 7);
    this.drawGauges();
    if (this.slow <= 0) { this.slow = 0.25; this.live(false); }
  }
  private powerFrac() {
    const b = this.b!, d = b.def;
    if (!d.power) return 0;
    if (d.power < 0) return b.status === 'working' ? 0.85 : 0.1;
    const g = this.f.gridOf(b);
    return g ? Math.max(0, Math.min(1.2, g.sat)) : 0;
  }
  /** the dials, the lamp and the bars, painted into the art layer's gauge band */
  private drawGauges() {
    const b = this.b!, d = b.def, g = this.ag;
    const y0 = 290, band = new Px(W, 62);
    // the POWER dial: brass bezel, paper face, ticks, a red end, the needle
    const dial = (cx: number, cy: number, r: number, frac: number, sectors: number[] | null) => {
      for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) {
        const dd = Math.hypot(x + 0.5, y + 0.5);
        if (dd > r + 1.5) continue;
        // a brass bezel and an enamel face, both from the material library, lit from the upper left
        if (dd > r - 1.5) { band.set(cx + x, cy + y, dd > r + 0.5 ? INK : texel('metal_brass', cx + x, cy + y, x + y < 0 ? 1.25 : 0.7)); continue; }
        if (y > 4) { if (dd > r - 3) band.set(cx + x, cy + y, texel('metal_brass', cx + x, cy + y, 0.9)); continue; }
        const a = Math.atan2(y + 0.5, x + 0.5); // -PI..0 is the upper half
        let c = texel('enamel_white', cx + x, cy + y, 1.02 - (y + r) / r * 0.1);
        if (sectors) { const k = Math.max(0, Math.min(sectors.length - 1, Math.floor(((a + Math.PI) / Math.PI) * sectors.length))); if (dd > r - 7 && y < 0) c = sectors[k]; }
        else if (dd > r - 6 && a > -0.55 && y < 0) c = P.stampRed[3];
        band.set(cx + x, cy + y, c);
      }
      for (let k = 0; k <= 8; k++) { const a = Math.PI + (k / 8) * Math.PI; for (let rr = r - (k % 4 === 0 ? 7 : 4); rr < r - 1.5; rr++) band.set(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), INK); }
      const a = Math.PI + Math.max(0, Math.min(1, frac)) * Math.PI;
      for (let rr = 0; rr < r - 3; rr += 0.5) band.set(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), rr > r - 8 ? P.stampRed[3] : INK);
      band.disc(cx, cy, 2.5, (_dd, lit) => (lit > 0 ? P.brass[5] : P.brass[2]));
    };
    dial(36, 32, 24, d.power ? this.needle.p / 1.2 : 0, null);
    const sect = ST_ORDER.map((s) => STATUS_COL[s]);
    dial(104, 32, 24, (this.needle.s + 0.5) / ST_ORDER.length, sect);
    // the lamp
    const lampOn = b.status === 'working' || b.status === 'idle' || Math.floor(this.t * 3) % 2 === 0;
    band.disc(140, 12, 4.5, (dd, lit) => (dd > 3.8 ? INK : lampOn ? (lit > 0.3 ? 0xffffff : STATUS_COL[b.status]) : P.steel[2]));
    // the craft in progress, the hull
    cellBar(band, 152, 6, 138, 10, b.recipe && b.running ? b.prog : 0, P.glowAmber, this.t);
    cellBar(band, 152, 22, 138, 8, b.hp / b.maxHp, b.hp / b.maxHp > 0.35 ? P.glowTeal : [P.stampRed[0], P.stampRed[1], P.stampRed[2], P.stampRed[3]], 0);
    g.clearRect(0, y0, W, 62);
    g.drawImage(band.canvas(), 0, y0);
    // the numbers under the dials
    const mw = d.power < 0 ? `+${-d.power}` : d.power ? `${d.power}` : '0';
    bitText(g, mw, 36 - mw.length * 3 - 3, y0 + 40, { color: d.power && !this.f.gridOf(b) && d.power > 0 ? hex(P.coral[5]) : WHITE });
    const sw = STATUS_NAME[b.status].split(' ').pop()!;
    bitText(g, sw, 104 - sw.length * 3, y0 + 40, { color: hex(STATUS_COL[b.status]) });
  }
  private live(force: boolean) {
    const b = this.b!, f = this.f;
    // what is in and out
    const items: [string, ItemId, number][] = [];
    for (const [id, n] of b.inBuf) if (n >= 0.5 && ITEMS[id]) items.push(['in', id, n]);
    for (const [id, n] of b.outBuf) if (n >= 0.5 && ITEMS[id]) items.push(['out', id, n]);
    for (const [id, n] of b.store) if (n >= 0.5 && ITEMS[id]) items.push(['held', id, n]);
    if (b.def.extract === 'node') { const s = f.seams[b.seam]; if (s) items.push(['seam', s.item, s.amount]); }
    const bk = items.map((x) => x.join(':')).join('|');
    if (force || bk !== this.bufKey) {
      this.bufKey = bk;
      const LBL: Record<string, string> = { in: 'IN', out: 'OUT', held: 'HELD', seam: 'SEAM' };
      this.bufs.innerHTML = items.length ? items.slice(0, 5).map(([k, id, n]) => `<span class="bs-buf ${k}" data-tip="item:${k}:${id}"><i>${LBL[k]}</i><img src="${itemIcon(id, 32)}" alt=""><span>${esc(itemName(id))}</span><b>${Math.floor(n)}${k === 'in' ? ` / ${b.bufCap(id)}` : k === 'seam' ? ' left' : ''}</b></span>`).join('') : '<span class="bs-empty">Empty: nothing in or out yet.</span>';
    }
    // the crew: operator, the haulers on its routes, the free ones
    const W8 = f.workers; W8.sync();
    const op = b.operator && !b.operator.dead ? b.operator : null;
    const routes = this.routes();
    const haul = routes.flatMap((r) => r.workers).map((id) => W8.list.find((w) => w.c.id === id)?.c).filter((c): c is Creature => !!c && !c.dead);
    const free = W8.list.filter((w) => !w.c.dead && w.job === 'idle').map((w) => w.c);
    const ck = `${op?.id}|${haul.map((c) => c.id).join(',')}|${free.map((c) => c.id).join(',')}|${routes.length}`;
    if (force || ck !== this.crewKey) {
      this.crewKey = ck;
      const role = (c: Creature, k: string) => k === 'op' ? 'Operator' : k === 'haul' ? 'Hauler' : (W8.of(c)?.job ?? 'idle') === 'idle' ? 'Free' : 'Busy';
      const face = (c: Creature, k: string) => `<span class="bs-man"><img class="bs-face ${k}" data-c="${c.id}" src="${thumb(c.sp)}" alt="" draggable="false" data-tip="face:${k}:${c.id}"><span class="bs-cap">${esc(c.sp.name.split(' ')[0])}</span><span class="bs-role">${role(c, k)}</span></span>`;
      let h = '';
      if (b.def.operable) h += `<span class="bs-slot op ${op ? 'full' : ''}" data-slot="op" data-tip="slot:op"><span class="bs-sl">OPERATOR</span><img class="bs-slot-ic" src="${this.icon('hand')}" alt="">${op ? face(op, 'op') : '<span class="bs-none">none: runs slower</span>'}</span>`;
      if (routes.length) h += `<span class="bs-slot haul ${haul.length ? 'full' : ''}" data-slot="haul" data-tip="slot:haul"><span class="bs-sl">HAULERS (${routes.length} ROUTE${routes.length > 1 ? 'S' : ''})</span><img class="bs-slot-ic" src="${this.icon('jack')}" alt="">${haul.slice(0, 2).map((c) => face(c, 'haul')).join('') || '<span class="bs-none">pool workers</span>'}</span>`;
      h += `<span class="bs-pool" data-slot="pool" data-tip="slot:pool"><span class="bs-sl">FREE WORKERS</span>${free.slice(0, 3).map((c) => face(c, 'pool')).join('') || '<span class="bs-none">nobody free</span>'}${free.length > 3 ? `<b class="k7-t16">+${free.length - 3}</b>` : ''}</span>`;
      this.crew.innerHTML = h;
    }
    if (this.pauseBtn && this.pauseBtn.classList.contains('lock') === false) this.pauseBtn.classList.toggle('on', !b.on);
    // the status in words: what it is doing, what it lacks, what to do; its power and hull with units
    const [head, line] = statusWords(f, b), g = f.gridOf(b), d = b.def;
    const pw = d.power < 0 ? `Makes ${-d.power} MW` : d.power > 0 ? (g ? `Draws ${d.power} MW (its grid makes ${fmt(g.supply)}, uses ${fmt(g.demand)})` : `Needs ${d.power} MW: no grid within reach`) : 'Needs no power';
    const sk = `${head}|${line}|${pw}|${Math.ceil(b.hp)}`;
    if (sk !== this.statusKey) { this.statusKey = sk; this.status.innerHTML = `<b>${esc(head)}</b> ${esc(line)}<br><span>${esc(pw)}  ·  Hull ${Math.ceil(b.hp)} / ${b.maxHp}${b.recipe && b.running ? `  ·  Batch ${Math.round(b.prog * 100)}%` : ''}</span>`; }
  }
  private icons = new Map<string, string>();
  private icon(n: 'hand' | 'jack') { let u = this.icons.get(n); if (!u) { u = bpIcon(n); this.icons.set(n, u); } return u; }
  private routes(): Route[] {
    const L = (this.f.g as unknown as { logistics?: Logi }).logistics, id = 'b:' + this.b!.id;
    return L ? L.routes.filter((r) => r.from === id || r.to === id) : [];
  }

  // ------------------------------------------------------------------ ASSIGN: portraits dragged on and off
  private dragStart(e: PointerEvent) {
    const img = (e.target as HTMLElement).closest('.bs-face') as HTMLImageElement | null; if (!img || e.button !== 0) return;
    hideTip(); this.tipEl = null;
    const id = Number(img.dataset.c), w = this.f.workers.list.find((x) => x.c.id === id); if (!w) return;
    e.preventDefault();
    const ghost = document.createElement('img'); ghost.className = 'bs-drag'; ghost.src = img.src; ghost.draggable = false;
    this.drag = { c: w.c, from: img.classList.contains('op') ? 'op' : img.classList.contains('haul') ? 'haul' : 'pool', ghost, x: e.clientX, y: e.clientY, on: false };
  }
  private onMove = (e: PointerEvent) => {
    const d = this.drag; if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) { d.on = true; document.body.appendChild(d.ghost); play('lift', 1.2, 0.4); this.root.classList.add('assigning'); }
    if (!d.on) return;
    d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px';
    const slot = this.slotAt(e.clientX, e.clientY);
    for (const s of this.crew.querySelectorAll('[data-slot]')) s.classList.toggle('drop', s === slot && (s as HTMLElement).dataset.slot !== d.from);
  };
  private onUp = (e: PointerEvent) => {
    const d = this.drag; if (!d) return;
    this.drag = null; d.ghost.remove(); this.root.classList.remove('assigning');
    for (const s of this.crew.querySelectorAll('.drop')) s.classList.remove('drop');
    if (!d.on || !this.b) return;
    const slot = this.slotAt(e.clientX, e.clientY), to = slot?.dataset.slot ?? (this.root.contains(document.elementFromPoint(e.clientX, e.clientY)) ? d.from : 'off');
    if (to === d.from) return;
    const W8 = this.f.workers, b = this.b, c = d.c;
    let err: string | null = null;
    // off its old post first
    if (d.from === 'haul') for (const r of this.routes()) r.workers = r.workers.filter((x) => x !== c.id);
    if (to === 'op') err = W8.assign(c, 'operate', b);
    else if (to === 'haul') {
      const rs = this.routes().sort((a, bb) => a.workers.length - bb.workers.length);
      if (rs[0]) { err = W8.whyJob('haul') ?? W8.assign(c, 'haul'); if (!err && !rs[0].workers.includes(c.id)) rs[0].workers.push(c.id); }
    } else W8.release(c);
    if (err) { play('deny', 1, 0.5); const s = this.crew.querySelector(`[data-slot="${to}"]`) as HTMLElement | null; s?.classList.remove('shake'); void s?.offsetWidth; s?.classList.add('shake'); }
    else { play(to === 'off' || to === 'pool' ? 'swooshOut' : 'clunk', 1.1, 0.5); }
    this.crewKey = '';
    this.live(false);
    // the portrait lands with a little bounce
    const land = this.crew.querySelector(`.bs-face[data-c="${c.id}"]`) as HTMLElement | null;
    if (land) { land.classList.remove('land'); void land.offsetWidth; land.classList.add('land'); }
  };
  private slotAt(x: number, y: number): HTMLElement | null { return (document.elementFromPoint(x, y)?.closest('[data-slot]') as HTMLElement | null) ?? null; }
}
