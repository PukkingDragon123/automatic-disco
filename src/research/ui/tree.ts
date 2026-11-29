// THE SKILL TREE (the RESEARCH dock slot). SCREENS v8 redesign, after the user's "the research screen is the worst:
// spaghetti wires, tiny icons, unlabelled tabs, clipped text". Built like a shipped strategy game's tech tree
// (Frostpunk 2 / Dyson Sphere Program / Stellaris lanes and cards, Satisfactory's HUB detail file, Oxygen Not
// Included's requirement checklist) in the kit's machined look (Limbophobia's panels: library-material housings,
// Alagard with the ink outline, lamps, bolts, sunk wells):
//   TOP BAR      the title and its breadcrumb; the four KNOWLEDGE banks with label, points and rate per minute (from
//                the research log); the TARGET being worked toward (requirements met, a bar; click to fly to it);
//                the close key with ESC.
//   THE BOARD    a pannable, zoomable board in a sunk well: LANES as labelled swim lanes (pinned headers with the
//                lane's icon, name, learned / total and a bar), TIERS as columns, NODES as machined cards (a big 3D
//                model of what the node opens in a sunk window, the name, the state, the cost as item / knowledge /
//                quest / bond chips, a progress bar, a lamp); three semantic zoom levels (detail / compact /
//                overview: the cards change their detail, the text never scales); thin ORTHOGONAL ROUTED wires
//                (treeLayout.ts: own ports, own tracks, no shared lines) coloured by state with beads running into
//                every node you can learn now; hovering a node lights its whole prerequisite path and mutes the
//                rest; a MINIMAP with the view box (click / drag to fly), the view keys.
//   NODE FILE    the picked node: the model large, the name (32), lane and tier, its state, requirements met, the
//                REQUIREMENTS checklist (tick / cross, icon, what, current / needed with units, where it comes from),
//                WHAT IT OPENS with thumbnails, LEADS TO (click to fly), a status line; the LEARN key and TRACK in
//                its foot (never clipped: the file scrolls above them).
//   TOOLTIP      on hover, everything in brief.
// Keys: arrows move, Enter learns, P tracks, + / - zoom, F fits, Home centres, Esc / K close; B T L U the dock.
import type { Engine } from '../../app/engine';
import { NODES, NODE, LANES, type UnlockNode } from '../unlocks';
import type { NodeState, Req } from '../progress';
import { panel, frame, pkey, keyHint, section, status, kv, type Panel, type Frame, type Status } from '../../ui/kit/panel';
import { setMxRes, mxRes, type HousingSpec, type Tone, type LampCol } from '../../ui/kit/machine';
import { bitReady } from '../../ui/kit/bitfont';
import { uiSfx } from '../../ui/kit/sound';
import { IconLive, StudioView } from '../../ui/icons8/studio';
import { burst, Counter } from '../../ui/kit/juice';
import { P } from '../../ui/kit/px';
import { nodeModel } from './nodeModels';
import { stepIcon, DATA_ICON } from '../../story/icons';
import { QUEST } from '../../story/questData';
import { portrait } from '../../social/portrait';
import { DATA_KINDS, DATA_NAME, DATA_FROM, type DataKind } from '../tech';
import { dockHotkey } from '../../ui/hud7/dock';
import { LEVELS, layoutTree, ancestry, children, TOP, type LevelId, type Layout, type Edge } from './treeLayout';
import { TREE_CSS } from './treeCss';
import { setRes, icn, nodeIcon, hudIco, itemEl, grantWords, grantIcon, reqRow, progressOf, knowRate, matTile, glyph, LANE, STATE_WORD, STATE_COL, tierOf, itemName } from './treeParts';

const VIEW = 88; // css px of every card's live model (scaled down for the smaller levels)
const LAMP: Record<NodeState, LampCol> = { owned: 'green', open: 'amber', poor: 'amber', locked: 'red' };
const TONE: Record<NodeState, Tone> = { owned: 'olive', open: 'gun', poor: 'gun', locked: 'dark' };
const LS_LV = 'oddworld.rt8.level';
const SVGNS = 'http://www.w3.org/2000/svg';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const t16 = (text: string, cls = '') => { const e = document.createElement('span'); e.className = 'k7-t16' + (cls ? ' ' + cls : ''); e.textContent = text; return e; };
const div = (cls: string, ...kids: Node[]) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
const led = (k: number, col: string, w?: number) => { const e = div('rt8-led'); const i = document.createElement('i'); e.append(i); e.style.setProperty('--k', String(clamp(k, 0, 1))); e.style.setProperty('--c', col); if (w) e.style.width = w + 'px'; return e; };
const setLed = (e: HTMLElement, k: number, col?: string) => { e.style.setProperty('--k', String(clamp(k, 0, 1))); if (col) e.style.setProperty('--c', col); };
/** the UI zoom: whole steps only, so Alagard stays on its pixel grid (1280 x 720 and 1920 x 1080: 1; 2560 x 1440: 2) */
const uiZoom = () => (innerWidth >= 2400 && innerHeight >= 1300 ? 2 : 1);

interface CardV { n: UnlockNode; el: HTMLDivElement; ib: HTMLDivElement; tx: HTMLDivElement; nm: HTMLSpanElement; sw: HTMLDivElement; chips: HTMLDivElement; bar: HTMLDivElement; lk: HTMLElement | null; tags: HTMLDivElement; view: IconLive; fr: Frame | null; st: NodeState; prog: number; sig: string }
interface HeadV { id: string; el: HTMLDivElement; fr: Frame | null; ic: HTMLDivElement; tx: HTMLDivElement; hn: HTMLSpanElement; hc: HTMLSpanElement; bar: HTMLDivElement }
interface WireV { e: Edge; g: SVGGElement; f: SVGPathElement; cls: string }

export class SkillTree {
  static current: SkillTree | null = null;
  readonly pendingDock: string[] = [];
  private root: HTMLDivElement; private Z = 1; private LW = 0; private LH = 0; private prevRes = 1;
  private lv: LevelId = 2; private L: Layout;
  private topEl!: HTMLDivElement; private topFr: Frame | null = null;
  private kc = new Map<DataKind, { el: HTMLDivElement; val: Counter; rate: HTMLSpanElement; fr: Frame | null }>();
  private tgt!: HTMLDivElement; private tgtNm!: HTMLSpanElement; private tgtLab!: HTMLSpanElement; private tgtV!: HTMLSpanElement; private tgtBar!: HTMLDivElement; private tgtIc!: HTMLDivElement; private tgtFor = '';
  private learnedV!: HTMLSpanElement;
  private bw!: HTMLDivElement; private bwFr: Frame | null = null; private vp!: HTMLDivElement; private world!: HTMLDivElement; private bands!: HTMLDivElement; private cols!: HTMLDivElement;
  private svg!: SVGSVGElement; private headsEl!: HTMLDivElement; private headSh!: HTMLDivElement;
  private mm!: HTMLDivElement; private mmCv!: HTMLCanvasElement; private mmCap!: HTMLSpanElement; private vk!: HTMLDivElement; private vkCap!: HTMLSpanElement;
  private hclip!: HTMLDivElement; private ro!: HTMLDivElement; private roIc!: HTMLDivElement; private roT!: HTMLSpanElement; private roB!: HTMLDivElement; private roSub!: HTMLSpanElement; private roS!: HTMLSpanElement; private roK!: HTMLDivElement; private roFor = '';
  private savedLv = false; private lvAuto = false; private mctx: CanvasRenderingContext2D | null = null;
  private side!: Panel; private ds!: HTMLDivElement; private da!: HTMLDivElement; private heroView: StudioView | null = null; private sideFor = ''; private sideSig = '';
  private foot!: HTMLDivElement;
  private cards = new Map<string, CardV>(); private heads = new Map<string, HeadV>(); private wires: WireV[] = [];
  private pan = { x: 0, y: 0 }; private panT = { x: 0, y: 0 }; private VW = 0; private VH = 0; private panSet = '';
  private drag: { x: number; y: number; px: number; py: number; moved: boolean; id: number; mm?: boolean } | null = null;
  private sel: string | null = null; private hover: string | null = null; private target: string | null = null;
  private raf = 0; private last = 0; private t = 0; private sig = ''; private sigT = 0; private blinkT = 0; private blink = false; private mmDirty = true; private wheelT = 0;
  private wasPaused = false;
  constructor(readonly g: any, readonly engine: Engine | null, readonly onClose: () => void, readonly via?: (after: () => void) => Promise<void>) {
    SkillTree.current = this; (window as unknown as { __tree?: SkillTree }).__tree = this;
    if (!document.getElementById('rt8-css')) { const s = document.createElement('style'); s.id = 'rt8-css'; s.textContent = TREE_CSS; document.head.append(s); }
    this.prevRes = mxRes();
    try { const raw = localStorage.getItem(LS_LV), v = raw === null ? NaN : Number(raw); if (v === 0 || v === 1 || v === 2) { this.lv = v as LevelId; this.savedLv = true; } } catch { /* private window */ }
    this.L = layoutTree(this.lv);
    this.target = (this.g?.run?.flags?.['research.target'] as string | undefined) ?? null;
    if (this.target && !NODE[this.target]) this.target = null;
    this.root = document.createElement('div'); this.root.className = 'rt8 lv' + this.lv;
    this.scale();
    const bgT = matTile('panel_anodised_grey', 0.42, [0.92, 0.98, 1.04]);
    this.root.style.backgroundImage = `url(${bgT.url})`; this.root.style.backgroundSize = `${bgT.w * 2}px ${bgT.h * 2}px`;
    this.root.append(div('rt8-vig'));
    this.buildTop(); this.buildBoard(); this.buildSide(); this.buildFoot();
    const wipe = div('rt8-wipe'); this.root.append(wipe);
    document.body.append(this.root);
    document.body.classList.add('menu7', 'rt8-on');
    this.wasPaused = !!this.g?.paused; if (this.g) this.g.paused = true;
    addEventListener('keydown', this.onKey, true);
    addEventListener('resize', this.onResize);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.layout();
    this.sel = this.target ?? this.firstOpen();
    this.refreshAll();
    this.frameStart(true); if (!this.inView(this.sel)) this.centreOn(this.sel, true);
    this.readIdle();
    void bitReady().then(() => { this.layout(); this.refreshAll(); });
    // the reveal slides a shutter off to the right on the compositor (a clip-path wipe stalled half-way on a busy main thread)
    requestAnimationFrame(() => { this.root.classList.add('on'); const a = wipe.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(101%)' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }); a.onfinish = () => wipe.remove(); setTimeout(() => wipe.remove(), 1500); });
    uiSfx('open', 0.8); uiSfx('swishIn', 0.5);
    this.g?.emit?.('screen-open', { id: 'research' });
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  private get U() { return this.g?.unlocks; }
  private state(id: string): NodeState { return this.U?.state(id) ?? (NODE[id]?.start ? 'owned' : 'locked'); }
  private reqs(id: string): Req[] { return this.U?.reqs(id) ?? []; }
  private firstOpen() { return NODES.find((n) => this.state(n.id) === 'open')?.id ?? NODES.find((n) => this.state(n.id) === 'poor')?.id ?? 'boot'; }
  private scale() {
    this.Z = uiZoom(); this.LW = Math.floor(innerWidth / this.Z); this.LH = Math.floor(innerHeight / this.Z);
    this.root.style.zoom = String(this.Z); this.root.style.width = this.LW + 'px'; this.root.style.height = this.LH + 'px';
    const r = Math.max(1, (devicePixelRatio || 1) * this.Z); setMxRes(r); setRes(r);
  }

  // ================================================================ building
  private buildTop() {
    const top = this.topEl = div('rt8-top');
    const title = div('rt8-title');
    const h = t16('RESEARCH'); h.className = 'k7-t32';
    this.learnedV = t16('', 'lv');
    const crumb = div('rt8-crumb', t16(String(this.g?.regionName ?? 'SETTLEMENT').toUpperCase()), t16('>', 'sep'), t16('RESEARCH', 'here'), t16('·', 'sep lvs'), this.learnedV);
    title.append(h, crumb);
    const res = div('rt8-res');
    for (const k of DATA_KINDS) {
      const el = div('rt8-kc'); const ic = div('ic'); ic.append(icn(stepIcon(DATA_ICON[k]), 36)); el.append(ic);
      const l1 = div('l1', t16(DATA_NAME[k], 'lab')); const vs = t16('', 'val'); const val = new Counter(vs, { size: 16 }); val.set(Math.floor(this.g?.research?.data?.[k] ?? 0)); l1.append(vs, t16('pts', 'unit'));
      const rate = t16('', 'rate');
      el.append(l1, rate); res.append(el);
      const fr = frame(el, (w, hh) => ({ w, h: hh, seed: 31 + k.length, tone: 'dark', depth: 4, cut: 4, rivets: false, cornerBolts: false, guards: false, wins: [{ x: 6, y: 6, w: 40, h: hh - 12, back: true, lip: 2, cut: 3, screws: false }] }), { pad: 6 });
      this.kc.set(k, { el, val, rate, fr });
      el.addEventListener('pointerenter', () => this.readKnow(k));
      el.addEventListener('pointerleave', () => this.readIdle());
    }
    const tg = this.tgt = div('rt8-tgt'); this.tgtIc = div('ic'); tg.append(this.tgtIc);
    this.tgtLab = t16('TARGET', 'lab'); this.tgtNm = t16('', 'nm'); this.tgtV = t16(''); this.tgtBar = led(0, '#ffb02a', 96);
    tg.append(div('l1', this.tgtLab, this.tgtNm), div('l2', this.tgtV, this.tgtBar));
    frame(tg, (w, hh) => ({ w, h: hh, seed: 44, tone: 'dark', depth: 4, cut: 4, rivets: false, cornerBolts: false, guards: false, wins: [{ x: 6, y: 6, w: 40, h: hh - 12, back: true, lip: 2, cut: 3, screws: false }], lamps: [{ x: w - 9, y: 9, r: 2.4, col: 'amber', on: true }] }), { pad: 6 });
    tg.addEventListener('click', () => { const id = this.target ?? this.firstOpen(); uiSfx('select', 0.6); this.select(id); this.centreOn(id); });
    tg.addEventListener('pointerenter', () => { uiSfx('hover', 0.4); this.readNode(this.target ?? this.firstOpen(), this.target ? 'TARGET' : 'NEXT UP'); });
    tg.addEventListener('pointerleave', () => this.readIdle());
    const close = div('rt8-close'); close.append(hudIco('close', 40)); const esc = t16('ESC', 'rt8-esc'); close.append(esc);
    close.title = 'Close (Esc or K)';
    close.addEventListener('click', () => this.close()); close.addEventListener('pointerenter', () => uiSfx('hover', 0.6));
    top.append(title, res, tg, close);
    this.topFr = frame(top, (w, hh) => ({
      w, h: hh, seed: 21, tone: 'gun', depth: 8, cut: 8, guards: true,
      plates: [{ x: 14, y: 8, w: Math.max(150, title.offsetWidth + 8), h: hh - 16, text: '', ground: 'brass' }],
      lamps: [{ x: w - 74, y: 10, r: 2.6, col: 'green', on: true }, { x: w - 86, y: 10, r: 2.6, col: 'amber', on: false }],
      stencils: [{ text: 'RSH-07 KNOWLEDGE BUS', x: w - 80, y: hh - 6, align: 'right', tiny: true, color: 0xd8c060, alpha: 0.6 }],
    }), { pad: 10 });
    this.root.append(top);
  }
  private buildBoard() {
    const bw = this.bw = div('rt8-bw');
    const vp = this.vp = div('rt8-vp');
    const bt = matTile('metal_anodised_grey', 0.24, [0.9, 1, 1.05]);
    vp.style.backgroundImage = `url(${bt.url})`; vp.style.backgroundSize = `${bt.w * 2}px ${bt.h * 2}px`;
    this.world = div('rt8-world'); this.bands = div('rt8-bands'); this.cols = div('rt8-cols');
    this.svg = document.createElementNS(SVGNS, 'svg') as SVGSVGElement; this.svg.setAttribute('class', 'rt8-w');
    this.world.append(this.bands, this.cols, this.svg);
    for (const n of NODES) this.world.append(this.makeCard(n).el);
    this.headsEl = div('rt8-heads'); this.headSh = div('rt8-headsh');
    for (const L of LANES) if (NODES.some((n) => n.lane === L.id)) this.headsEl.append(this.makeHead(L.id).el);
    // the pinned header column ends above the dock, so the dock never covers a card or a header
    this.hclip = div('rt8-hclip'); this.hclip.append(this.headsEl);
    // ONE DOCK in the header column's foot: the map with its view box, the view keys under it
    this.mm = div('rt8-dock'); this.mmCv = document.createElement('canvas'); this.mmCap = t16('MAP', 'rt8-mmcap');
    this.vk = div('rt8-vk'); this.vkCap = t16('', 'cap');
    const zin = pkey('+', () => this.setLevel(Math.min(2, this.lv + 1) as LevelId), { w: 32, h: 28, lamp: false, tone: 'steel' });
    const zout = pkey('-', () => this.setLevel(Math.max(0, this.lv - 1) as LevelId), { w: 32, h: 28, lamp: false, tone: 'steel' });
    const fit = pkey('FIT', () => this.fit(), { w: 50, h: 28, lamp: false, tone: 'steel' });
    for (const [k, t] of [[zout, 'Less detail (-)'], [zin, 'More detail (+)'], [fit, 'Overview, framed on what you can learn next (F)']] as const) { k.addEventListener('pointerenter', () => this.readText(t, '')); k.addEventListener('pointerleave', () => this.readIdle()); }
    this.vk.append(zout, zin, fit);
    this.mm.append(this.mmCap, this.mmCv, this.vk);
    frame(this.mm, (w, h) => ({ w, h, seed: 52, tone: 'dark', depth: 5, cut: 5, rivets: false, cornerBolts: false, guards: false, wins: [{ x: 6, y: 24, w: w - 12, h: this.mmCv.offsetHeight + 8, back: true, lip: 3, cut: 3, screws: false }], lamps: [{ x: w - 10, y: 12, r: 2.4, col: 'teal', on: true }] }), { pad: 6 });
    vp.append(this.world, this.hclip, this.headSh, this.mm);
    this.mm.addEventListener('pointerdown', (e) => e.stopPropagation());
    // the READOUT strip over the board: what is under the pointer (node, lane, bank, key), in two lines; it has its own
    // room in the frame, so it never covers a card or a control
    this.ro = div('rt8-ro'); this.roIc = div('rt8-ro-ic'); this.roT = t16('', 'rt8-ro-t'); this.roB = div('rt8-badge'); this.roSub = t16('', 'rt8-ro-sub'); this.roS = t16('', 'rt8-ro-s'); this.roK = div('rt8-ro-k');
    this.ro.append(this.roIc, div('rt8-ro-l1', this.roT, this.roB, this.roSub), this.roS, this.roK);
    bw.append(this.ro, vp);
    this.bwFr = frame(bw, (w, h) => ({ w, h, seed: 61, tone: 'gun', depth: 8, cut: 10, guards: true, wins: [{ x: 12, y: 12, w: w - 24, h: h - 24, back: true, lip: 5, cut: 6, lipTone: 'dark' }] }), { pad: 10 });
    // pan / zoom / pick
    vp.addEventListener('pointerdown', this.onDown);
    vp.addEventListener('pointermove', this.onMove);
    vp.addEventListener('pointerup', this.onUp);
    vp.addEventListener('pointercancel', () => { this.drag = null; vp.classList.remove('drag'); });
    vp.addEventListener('wheel', this.onWheel, { passive: false });
    vp.addEventListener('dblclick', (e) => { const id = this.cardAt(document.elementFromPoint(e.clientX, e.clientY)); if (id) this.unlock(id); });
    this.mmCv.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.mmCv.setPointerCapture(e.pointerId); this.drag = { x: e.clientX, y: e.clientY, px: 0, py: 0, moved: true, id: e.pointerId, mm: true }; this.mmGo(e); });
    this.mmCv.addEventListener('pointermove', (e) => { if (this.drag?.mm) this.mmGo(e); });
    this.mmCv.addEventListener('pointerup', () => { this.drag = null; });
    this.root.append(bw);
  }
  private makeCard(n: UnlockNode): CardV {
    const el = div('rt8-card'); el.dataset.id = n.id;
    const ib = div('rt8-ib');
    // ICONS v8: the node's model as a studio still (PBR, the icon rig, thin ink) that turns while hovered
    const view = new IconLive(() => nodeModel(n.model), { w: VIEW, h: VIEW, res: Math.min(4, (devicePixelRatio || 1) * this.Z), yaw: 0.55 + (n.col % 3) * 0.25, hotSpin: 2.4, pitch: 0.42, fill: 0.86 });
    ib.append(view.cv);
    const tx = div('rt8-tx'); const nm = t16(n.name, 'rt8-nm'); const sw = div('rt8-sw'); const chips = div('rt8-chips');
    tx.append(nm, sw, chips);
    const bar = led(0, '#ffb02a'); bar.classList.add('rt8-bar');
    const tags = div('rt8-tags');
    el.append(ib, tx, bar, tags);
    const v: CardV = { n, el, ib, tx, nm, sw, chips, bar, lk: null, tags, view, fr: null, st: this.state(n.id), prog: 0, sig: '' };
    v.fr = frame(el, (w, h) => this.cardSpec(w, h, v.st), { pad: 6 });
    el.addEventListener('pointerenter', () => { this.hover = n.id; view.hot(true); el.classList.add('hov'); uiSfx('hover', 0.45); this.focusWires(); this.readNode(n.id); });
    el.addEventListener('pointermove', (e) => view.point(e.clientX, e.clientY));
    el.addEventListener('pointerleave', () => { if (this.hover === n.id) this.hover = null; view.hot(false); el.classList.remove('hov'); this.focusWires(); this.readIdle(); });
    this.cards.set(n.id, v);
    return v;
  }
  private cardSpec(w: number, h: number, st: NodeState): HousingSpec {
    const L = LEVELS[this.lv];
    return {
      w, h, seed: 9, tone: TONE[st], depth: this.lv === 2 ? 7 : 5, cut: this.lv === 0 ? 5 : 7, wear: 0.6, rivets: false, cornerBolts: false, guards: false,
      wins: [{ x: L.pad, y: L.pad, w: L.icon, h: L.icon, back: true, lip: this.lv ? 4 : 3, cut: 4, lipTone: 'dark', screws: this.lv === 2 }],
      lamps: this.lv === 0 ? [] : [{ x: w - 11, y: 11, r: 3, col: LAMP[st], on: st === 'owned' || st === 'open' }],
      bolts: this.lv === 2 ? [[w - 9, h - 9]] : [],
    };
  }
  private makeHead(id: string): HeadV {
    const lane = LANE[id];
    const el = div('rt8-head'); const ic = div('hic'); ic.append(nodeIcon(lane.icon, 48));
    const hn = t16(lane.name, 'hn'); const hc = t16('', 'hc'); const bar = led(0, '#' + lane.col.toString(16).padStart(6, '0'));
    const tx = div('hx', hn, hc, bar);
    const strip = div('hs'); strip.style.background = '#' + lane.col.toString(16).padStart(6, '0');
    el.append(strip, ic, tx);
    const hv: HeadV = { id, el, fr: null, ic, tx, hn, hc, bar };
    hv.fr = frame(el, (w, h) => ({ w, h, seed: 13, tone: 'gun', depth: 6, cut: 6, rivets: false, cornerBolts: false, guards: false, wins: [{ x: 12, y: 12, w: [36, 44, 52][this.lv], h: [36, 44, 52][this.lv], back: true, lip: 3, cut: 3, screws: false }], bolts: [[w - 9, h - 9]] }), { pad: 6 });
    el.addEventListener('pointerenter', () => { uiSfx('hover', 0.35); this.readLane(id); });
    el.addEventListener('pointerleave', () => this.readIdle());
    el.addEventListener('click', () => { const n = NODES.filter((q) => q.lane === id).find((q) => this.state(q.id) === 'open') ?? NODES.filter((q) => q.lane === id).find((q) => this.state(q.id) !== 'owned') ?? NODES.find((q) => q.lane === id); if (n) { uiSfx('select', 0.6); this.select(n.id); this.centreOn(n.id); } });
    this.heads.set(id, hv);
    return hv;
  }
  private buildSide() {
    const p = this.side = panel({ title: 'NODE FILE', tone: 'gun', lamps: ['green', 'amber'], serial: 'RSH-07', glands: 1, cls: 'rt8-side', vents: true, foot: 18 });
    this.ds = div('rt8-ds'); this.da = div('rt8-da');
    p.body.append(this.ds, this.da);
    this.root.append(p.el);
  }
  private buildFoot() {
    const f = this.foot = div('rt8-foot');
    const pk = keyHint('P', 'track'); pk.classList.add('wide-only');
    const fl = div('fl', keyHint('DRAG', 'pan'), keyHint('WHEEL', 'zoom'), keyHint('ENTER', 'learn'), pk);
    const lg = (st: NodeState, w: string) => { const e = div('rt8-lg'); const i = document.createElement('i'); e.style.setProperty('--sc', STATE_COL[st]); e.append(i, t16(w)); return e; };
    const fr = div('fr', lg('owned', 'LEARNED'), lg('open', 'READY'), lg('poor', 'MISSING ITEMS'), lg('locked', 'LOCKED'));
    f.append(fl, fr);
    frame(f, (w, h) => ({ w, h, seed: 71, tone: 'dark', depth: 5, cut: 5, rivets: false, cornerBolts: false, guards: false }), { pad: 6 });
    this.root.append(f);
  }

  // ================================================================ layout (screen and board)
  private onResize = () => { this.scale(); this.layout(); this.refreshAll(); this.clampPan(true); };
  private layout() {
    const { LW, LH } = this, M = 12, topH = 72, footH = 40, gap = 10;
    const top = this.topEl; top.style.left = M + 'px'; top.style.top = M + 'px'; top.style.width = LW - M * 2 + 'px'; top.style.height = topH + 'px';
    // narrow: the knowledge chips drop their rate line's words
    top.classList.toggle('narrow', LW < 1400); this.foot.classList.toggle('narrow', LW < 1400);
    const midY = M + topH + gap, footY = LH - footH - 6, midH = footY - gap - midY;
    const sideW = clamp(Math.round(LW * 0.27), 340, 440);
    const bwW = LW - M * 2 - sideW - gap;
    Object.assign(this.bw.style, { left: M + 'px', top: midY + 'px', width: bwW + 'px', height: midH + 'px' });
    const vpI = 14, roH = 46;
    Object.assign(this.ro.style, { left: vpI + 'px', top: vpI + 'px', width: bwW - vpI * 2 + 'px', height: roH + 'px' });
    Object.assign(this.vp.style, { left: vpI + 'px', top: vpI + roH + 4 + 'px', width: bwW - vpI * 2 + 'px', height: midH - vpI * 2 - roH - 4 + 'px' });
    this.VW = bwW - vpI * 2; this.VH = midH - vpI * 2 - roH - 4;
    if (!this.savedLv && !this.lvAuto) { this.lvAuto = true; this.lv = this.VW < 1100 ? 1 : 2; }
    const sp = this.side.el; Object.assign(sp.style, { left: LW - M - sideW + 'px', top: midY + 'px', width: sideW + 'px', height: midH + 'px' });
    Object.assign(this.foot.style, { left: M + 'px', top: footY + 'px', width: LW - M * 2 + 'px', height: footH + 'px' });
    this.layoutBoard();
  }
  /** place everything on the board for the current zoom level */
  private layoutBoard() {
    const L = this.L = layoutTree(this.lv), lv = L.lv;
    this.root.classList.remove('lv0', 'lv1', 'lv2'); this.root.classList.add('lv' + this.lv);
    this.world.style.width = L.W + 'px'; this.world.style.height = L.H + 'px';
    this.vkCap.textContent = lv.name;
    // lanes (bands across the world) and the tier numbers
    this.bands.textContent = '';
    L.bands.forEach((B, i) => {
      const e = div('rt8-band' + (i % 2 ? ' alt' : '')); Object.assign(e.style, { top: B.y0 + 'px', height: B.y1 - B.y0 + 'px', width: L.W + 'px' });
      const s = document.createElement('b'); s.style.background = '#' + B.col.toString(16).padStart(6, '0'); e.append(s);
      if (this.lv) { const em = document.createElement('em'); em.className = 'k7-t32'; em.textContent = B.name; em.style.right = '24px'; e.append(em); }
      this.bands.append(e);
    });
    this.cols.textContent = '';
    const nCols = Math.max(...NODES.map((n) => n.col)) + 1;
    for (let c = 0; c < nCols; c++) { const s = t16(this.lv ? `TIER ${c + 1}` : String(c + 1)); s.style.left = L.X0 + c * (lv.cw + lv.gx) + 'px'; s.style.width = lv.cw + 'px'; s.style.textAlign = 'center'; s.style.top = Math.round((TOP - 18) / 2) + 'px'; this.cols.append(s); }
    // cards
    for (const v of this.cards.values()) {
      const p = L.nodes.get(v.n.id); if (!p) { v.el.style.display = 'none'; continue; }
      Object.assign(v.el.style, { left: p.x + 'px', top: p.y + 'px', width: lv.cw + 'px', height: lv.ch + 'px' });
      Object.assign(v.ib.style, { left: lv.pad + 'px', top: lv.pad + 'px', width: lv.icon + 'px', height: lv.icon + 'px' });
      v.view.cv.style.transform = `scale(${lv.icon / VIEW})`;
      const tl = lv.pad + lv.icon + (this.lv === 2 ? 14 : 10);
      Object.assign(v.tx.style, { left: tl + 'px', top: lv.pad - (this.lv === 2 ? 0 : 1) + 'px', right: '10px' });
      if (this.lv === 0) Object.assign(v.bar.style, { left: lv.pad + 'px', right: lv.pad + 'px', top: lv.pad + lv.icon + 6 + 'px', height: '6px' });
      else Object.assign(v.bar.style, { left: tl + 'px', right: (this.lv === 2 ? 18 : 12) + 'px', top: lv.ch - lv.pad - 8 + 'px', height: '8px' });
      Object.assign(v.tags.style, { left: lv.pad + 2 + 'px', top: lv.pad + 2 + 'px' });
      v.sig = '';
    }
    // pinned lane headers
    for (const B of L.bands) {
      const h = this.heads.get(B.id); if (!h) continue;
      const hh = B.y1 - B.y0 - 12, ics = this.lv === 2 ? 48 : this.lv === 1 ? 40 : 32;
      Object.assign(h.el.style, { top: B.y0 + 6 + 'px', width: lv.headW - 12 + 'px', height: hh + 'px' });
      Object.assign(h.ic.style, { left: '14px', top: '14px', width: ics + 'px', height: ics + 'px' });
      (h.ic.firstChild as HTMLCanvasElement).style.width = (h.ic.firstChild as HTMLCanvasElement).style.height = ics + 'px';
      Object.assign(h.tx.style, { left: 14 + ics + (this.lv === 0 ? 10 : 14) + 'px', right: '10px', top: '14px' });
    }
    this.headsEl.style.width = lv.headW + 'px'; this.headSh.style.left = lv.headW + 'px';
    // the dock: as wide as the header column, at its foot; the header column is clipped above it
    const dW = lv.headW - 12, R = (devicePixelRatio || 1) * this.Z, cw = dW - 16, ch = Math.round(cw * 0.58), dH = 24 + ch + 8 + 40;
    this.mmCv.width = Math.round(cw * R); this.mmCv.height = Math.round(ch * R); Object.assign(this.mmCv.style, { left: '8px', top: '28px', width: cw + 'px', height: ch + 'px' });
    Object.assign(this.mm.style, { left: '6px', bottom: '6px', width: dW + 'px', height: dH + 'px' });
    Object.assign(this.vk.style, { left: '8px', right: '8px', bottom: '8px' });
    Object.assign(this.hclip.style, { width: lv.headW + 'px', height: Math.max(60, this.VH - dH - 12) + 'px' });
    this.buildWires();
    this.clampPan(true);
    this.mmDirty = true;
  }
  private buildWires() {
    const L = this.L, s = this.svg;
    s.setAttribute('width', String(L.W)); s.setAttribute('height', String(L.H)); s.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`);
    s.textContent = ''; this.wires = [];
    for (const e of L.edges) {
      const g = document.createElementNS(SVGNS, 'g') as SVGGElement;
      const d = 'M' + e.pts.map((p) => p[0] + ' ' + p[1]).join(' L');
      const mk = (cls: string) => { const p = document.createElementNS(SVGNS, 'path') as SVGPathElement; p.setAttribute('class', cls); p.setAttribute('d', d); g.append(p); return p; };
      mk('c'); mk('m'); mk('k'); const f = mk('f');
      for (let i = 1; i < e.pts.length - 1; i++) { const r = document.createElementNS(SVGNS, 'rect'); r.setAttribute('class', 'clp'); r.setAttribute('x', String(e.pts[i][0] - 3)); r.setAttribute('y', String(e.pts[i][1] - 3)); r.setAttribute('width', '6'); r.setAttribute('height', '6'); g.append(r); }
      const plug = (x: number, y: number) => { const r = document.createElementNS(SVGNS, 'rect'); r.setAttribute('class', 'plug'); r.setAttribute('x', String(x)); r.setAttribute('y', String(y - 4)); r.setAttribute('width', '4'); r.setAttribute('height', '8'); g.append(r); };
      plug(e.pts[0][0], e.pts[0][1]); plug(e.pts[e.pts.length - 1][0] - 4, e.pts[e.pts.length - 1][1]);
      s.append(g); this.wires.push({ e, g, f, cls: '' });
    }
    this.paintWires();
  }

  // ================================================================ state -> view
  private refreshAll() {
    for (const v of this.cards.values()) this.paintCard(v);
    this.paintHeads(); this.paintWires(); this.paintTop(); this.paintSide(true);
    this.mmDirty = true;
  }
  private paintCard(v: CardV) {
    const id = v.n.id, st = this.state(id), rs = this.reqs(id), prog = progressOf(rs, st);
    const sig = st + '|' + this.lv + '|' + rs.map((r) => (r.ok ? 1 : 0) + ('have' in r ? ':' + r.have : '') + ('n' in r ? ':' + r.n : '')).join(',');
    if (sig === v.sig) return;
    const stChanged = st !== v.st; v.sig = sig; v.st = st; v.prog = prog;
    v.el.classList.remove('st-owned', 'st-open', 'st-poor', 'st-locked'); v.el.classList.add('st-' + st);
    v.el.style.setProperty('--sc', STATE_COL[st]);
    const miss = rs.filter((r) => !r.ok);
    // the state line: what it is now, in a few words
    v.sw.textContent = ''; const i = document.createElement('i'); v.sw.append(i);
    const word = st === 'owned' ? 'LEARNED' : st === 'open' ? 'READY' : st === 'poor' ? `MISSING ${miss.length}` : this.lockWord(rs);
    v.sw.append(t16(word));
    setLed(v.bar, prog, st === 'owned' ? '#5ce070' : st === 'open' ? '#ffb02a' : st === 'poor' ? '#e8a050' : '#c85a40');
    // cost chips: knowledge, items, quest, bond (missing ones first), at most three and a count of the rest
    v.chips.textContent = '';
    if (st !== 'owned') {
      const cost = rs.filter((r) => r.k !== 'need').sort((a, b) => Number(a.ok) - Number(b.ok));
      for (const r of cost.slice(0, cost.length > 3 ? 2 : 3)) v.chips.append(this.chip(r));
      if (cost.length > 3) { const m = div('rt8-chip more'); m.append(t16('+' + (cost.length - 2))); v.chips.append(m); }
    } else { const c = div('rt8-chip ok'); c.append(t16(`${v.n.grants.length} UNLOCKED`)); v.chips.append(c); }
    // padlock on a locked card; small faces for a quest or bond still owed
    if (st === 'locked' && !v.lk) { v.lk = hudIco('lock', this.lv === 2 ? 24 : 20, '', 'rt8-lk'); v.el.append(v.lk); }
    if (st !== 'locked' && v.lk) { v.lk.remove(); v.lk = null; }
    if (v.lk) { const L = LEVELS[this.lv], s = this.lv === 2 ? 24 : 20; Object.assign(v.lk.style, { left: L.pad + L.icon - s - 2 + 'px', top: L.pad + L.icon - s - 2 + 'px' }); }
    v.tags.textContent = '';
    if (this.lv && st !== 'owned') for (const r of miss) {
      if (r.k === 'quest') v.tags.append(icn(stepIcon(QUEST[r.id]?.icon ?? 'lens', QUEST[r.id]?.giver), 18));
      if (r.k === 'close') v.tags.append(icn(portrait(r.npc), 18));
    }
    if (stChanged || !v.el.dataset.painted) { v.fr?.repaint(); v.el.dataset.painted = '1'; }
    v.el.title = '';
  }
  private lockWord(rs: Req[]) {
    const n = rs.filter((q) => !q.ok && q.k === 'need').length; if (n) return n > 1 ? `NEEDS ${n} NODES` : 'NEEDS 1 NODE';
    const q = rs.find((x) => !x.ok && x.k === 'quest'); if (q) return 'NEEDS QUEST';
    return 'NEEDS BOND';
  }
  private chip(r: Req): HTMLDivElement {
    const c = div('rt8-chip ' + (r.ok ? 'ok' : 'no'));
    if (r.k === 'know') { c.append(icn(stepIcon(DATA_ICON[r.kind]), 20), t16(String(r.need))); }
    else if (r.k === 'item') { c.append(itemEl(r.id, 20), t16(String(r.need))); }
    else if (r.k === 'quest') { c.append(icn(stepIcon(QUEST[r.id]?.icon ?? 'lens', QUEST[r.id]?.giver), 20), t16(r.ok ? 'OK' : `${r.n}/${r.of}`)); }
    else if (r.k === 'close') { c.append(icn(portrait(r.npc), 20), t16('L' + r.need)); }
    return c;
  }
  private paintHeads() {
    for (const h of this.heads.values()) {
      const ns = NODES.filter((n) => n.lane === h.id), own = ns.filter((n) => this.state(n.id) === 'owned').length, open = ns.filter((n) => this.state(n.id) === 'open').length;
      h.hc.textContent = ''; const b = document.createElement('b'); b.textContent = `${own}/${ns.length}`; h.hc.append(b, this.lv === 0 ? '' : ' learned');
      if (open && this.lv) h.hc.append(` · ${open} ready`);
      setLed(h.bar, own / Math.max(1, ns.length));
    }
  }
  private wireClass(e: Edge) {
    const a = this.state(e.f), b = this.state(e.t);
    return a === 'owned' && b === 'owned' ? 'own' : a === 'owned' && b === 'open' ? 'live' : a === 'owned' ? 'feed' : 'off';
  }
  private paintWires() { for (const w of this.wires) w.cls = this.wireClass(w.e); this.focusWires(); }
  /** the focused node (hovered, else picked) lights its prerequisite path; a hovered one mutes everything else */
  private focusWires() {
    const f = this.hover ?? this.sel, mute = !!this.hover;
    const chain = f ? ancestry(f) : new Set<string>(); if (f) chain.add(f);
    for (const w of this.wires) {
      const path = !!f && chain.has(w.e.t) && chain.has(w.e.f), next = !!f && w.e.f === f;
      w.g.setAttribute('class', w.cls + (path ? ' path' : next ? ' next' : mute ? ' mute' : ''));
    }
    // lit wires drawn last (on top)
    for (const w of this.wires) if (/path|next/.test(w.g.getAttribute('class') ?? '')) this.svg.append(w.g);
    for (const v of this.cards.values()) { v.el.classList.toggle('path', !!f && chain.has(v.n.id) && v.n.id !== f); v.el.classList.toggle('sel', v.n.id === this.sel); }
  }
  private paintTop() {
    const K = this.g?.research?.data ?? {}, rate = knowRate(this.g);
    for (const [k, c] of this.kc) {
      c.val.set(Math.floor(K[k] ?? 0));
      const r = rate[k]; c.rate.textContent = r > 0.05 ? `+${r < 10 ? r.toFixed(1) : Math.round(r)} /min` : 'no new finds';
      c.rate.classList.toggle('none', !(r > 0.05));
    }
    const id = this.target ?? this.firstOpen(), n = NODE[id], rs = this.reqs(id), ok = rs.filter((r) => r.ok).length, st = this.state(id);
    this.tgtLab.textContent = this.target ? 'TARGET' : 'NEXT UP';
    this.tgtNm.textContent = n?.name ?? id;
    this.tgtV.textContent = st === 'owned' ? 'learned' : `${ok}/${rs.length} met`;
    setLed(this.tgtBar, progressOf(rs, st), st === 'owned' ? '#5ce070' : st === 'open' ? '#ffb02a' : '#e8a050');
    if (this.tgtFor !== id) { this.tgtFor = id; this.tgtIc.textContent = ''; this.tgtIc.append(nodeIcon(n?.icon ?? 'gear', 36)); }
    const own = NODES.filter((q) => this.state(q.id) === 'owned').length;
    this.learnedV.textContent = `${own} / ${NODES.length} LEARNED`;
    this.mmCap.textContent = `MAP · ${own}/${NODES.length}`;
  }

  // ================================================================ the node file
  private paintSide(force = false) {
    const id = this.sel ?? this.firstOpen(), n = NODE[id]; if (!n) return;
    const st = this.state(id), rs = this.reqs(id);
    const sig = id + '|' + st + '|' + (this.target === id) + '|' + rs.map((r) => (r.ok ? 1 : 0) + ('have' in r ? ':' + r.have : '') + ('n' in r ? ':' + r.n : '')).join(',') + '|' + this.side.el.offsetWidth + 'x' + this.side.el.offsetHeight;
    if (!force && sig === this.sideSig) return;
    this.sideSig = sig;
    const keepScroll = this.sideFor === id ? this.ds.scrollTop : 0;
    const ds = this.ds; ds.textContent = '';
    const lane = LANE[n.lane];
    // the model, large, in a sunk window
    const innerW = Math.max(200, this.ds.clientWidth - 8 || this.side.el.offsetWidth - 48);
    const heroH = clamp(Math.round(this.VH * 0.26), 112, 176);
    const hero = div('rt8-hero'); hero.style.height = heroH + 'px';
    const tierP = t16(`TIER ${tierOf(n)}`, 'tierp'); hero.append(tierP);
    ds.append(hero);
    frame(hero, (w, h) => ({ w, h, seed: 81, tone: 'dark', depth: 5, cut: 6, rivets: false, cornerBolts: false, guards: false, wins: [{ x: 6, y: 6, w: w - 12, h: h - 12, back: true, lip: 3, cut: 4, screws: true }] }), { pad: 6 });
    if (this.sideFor !== id || !this.heroView || this.heroView.cv.style.width !== (Math.floor((innerW - 24) / 2) * 2) + 'px') {
      this.heroView?.dispose();
      const vw = Math.floor((innerW - 24) / 2), vh = Math.floor((heroH - 16) / 2);
      this.heroView = new StudioView(() => nodeModel(n.model), { w: vw * 2, h: vh * 2, res: Math.min(3, (devicePixelRatio || 1) * this.Z), spin: 0.45, hotSpin: 1.6, pitch: 0.4, fill: 0.84, fps: 15 });
      const cv = this.heroView.cv; cv.style.left = '12px'; cv.style.top = '8px';
      cv.onpointermove = (e) => { this.heroView?.hot(true); this.heroView?.point(e.clientX, e.clientY); };
      cv.onpointerleave = () => this.heroView?.hot(false);
      cv.onpointerdown = () => { this.heroView?.poke(8); uiSfx('pluck', 0.5); };
    }
    this.heroView.cv.style.filter = st === 'locked' ? 'brightness(.55) saturate(.3)' : '';
    hero.append(this.heroView.cv);
    this.sideFor = id;
    // name, lane and tier, state
    const nm = document.createElement('div'); nm.className = 'k7-t32 rt8-dn'; nm.textContent = n.name; ds.append(nm);
    const sub = div('rt8-dsub');
    const laneIc = nodeIcon(lane.icon, 24); sub.append(laneIc, t16(`${lane.name} LANE · TIER ${tierOf(n)}`));
    const badge = div('rt8-badge'); badge.style.setProperty('--sc', STATE_COL[st]); badge.append(document.createElement('i'), t16(STATE_WORD[st]));
    sub.append(badge);
    if (this.target === id) { const tb = div('rt8-badge'); tb.style.setProperty('--sc', '#8fd8c8'); tb.append(document.createElement('i'), t16('TRACKED')); sub.append(tb); }
    ds.append(sub);
    const ok = rs.filter((r) => r.ok).length;
    const prog = div('rt8-prog', t16('REQUIREMENTS'), led(progressOf(rs, st), st === 'owned' ? '#5ce070' : st === 'open' ? '#ffb02a' : '#e8a050'), t16(st === 'owned' ? 'all met' : `${ok} / ${rs.length} met`, 'v'));
    ds.append(prog);
    // the node in numbers
    const kn = DATA_KINDS.filter((k) => (n.know?.[k] ?? 0) > 0), kt = kn.reduce((a, k) => a + (n.know![k] ?? 0), 0);
    const it = rs.filter((r) => r.k === 'item') as Extract<Req, { k: 'item' }>[], itn = it.reduce((a, r) => a + r.need, 0);
    const stats = div('rt8-stats');
    stats.append(
      kv('Knowledge cost', kt ? `${kt} pts · ${kn.map((k) => `${DATA_NAME[k]} ${n.know![k]}`).join(', ')}` : 'none').el,
      kv('Items paid', itn ? `${itn} (${it.length} kind${it.length === 1 ? '' : 's'})` : 'none').el,
      kv('Also needs', [n.quest ? 'a quest' : '', n.close ? 'a bond' : '', n.needs.length ? `${n.needs.length} node${n.needs.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'nothing').el,
      kv('Opens', `${n.grants.length} feature${n.grants.length === 1 ? '' : 's'}`).el,
    );
    ds.append(stats);
    // REQUIREMENTS: a checklist with current values
    if (st !== 'owned' && rs.length) {
      ds.append(section('REQUIREMENTS', `${ok} / ${rs.length}`));
      for (const r of rs) {
        const row = reqRow(r, this.g, 28);
        const e = div('rt8-req ' + (row.ok ? 'ok' : 'no'));
        const ck = new Image(); ck.className = 'ck'; ck.src = glyph(row.ok ? 'tick' : 'cross'); ck.width = row.ok ? 13 : 11; ck.height = 9;
        const ri = div('ri'); const icon = row.icon(); (icon as HTMLElement).style.width = (icon as HTMLElement).style.height = '28px'; ri.append(icon);
        e.append(ck, ri, t16(row.label, 'rl'), t16(row.value, 'rv'));
        if (row.frac !== null && !row.ok) { const b = led(row.frac, '#e8a050'); b.classList.add('rb'); e.append(b); }
        if (row.note) e.append(t16(row.note, 'rn'));
        if (r.k === 'need') { e.classList.add('link'); e.addEventListener('click', () => { uiSfx('select', 0.6); this.select(r.id); this.centreOn(r.id); }); }
        ds.append(e);
      }
    } else if (st === 'owned') {
      const when = (this.U?.history as { id: string; t: number }[] | undefined)?.find((h) => h.id === id), now = this.g?.world?.time;
      const ago = when && typeof now === 'number' ? Math.max(0, Math.round((now - when.t) / 60)) : null;
      ds.append(status(ago !== null && when!.t > 0 ? `Learned ${ago < 1 ? 'just now' : ago + ' min ago'} (game time). Everything below is open.` : 'Learned. Everything below is open.', 'ok').el);
    }
    // WHAT IT OPENS, with thumbnails
    ds.append(section('WHAT IT OPENS', String(n.grants.length)));
    for (const gr of n.grants) {
      const e = div('rt8-un'); const ui = div('ui'); ui.append(grantIcon(gr, n, 36)); e.append(ui, t16(grantWords(gr), 'ut'));
      ds.append(e);
    }
    if (n.install?.length) ds.append(status(`Installs on the pod when learned: ${n.install.map((x) => x.replace(/_/g, ' ')).join(', ')}.`, 'info').el);
    // LEADS TO
    const kids = children(id);
    if (kids.length) {
      ds.append(section('LEADS TO', String(kids.length)));
      const k = div('rt8-kids');
      for (const c of kids) {
        const e = div('rt8-kid'); e.style.setProperty('--sc', STATE_COL[this.state(c)]); e.append(nodeIcon(NODE[c].icon, 24), t16(NODE[c].name), document.createElement('i'));
        e.addEventListener('click', () => { uiSfx('select', 0.6); this.select(c); this.centreOn(c); });
        e.addEventListener('pointerenter', () => uiSfx('hover', 0.35));
        k.append(e);
      }
      ds.append(k);
    }
    // what to do now
    ds.append(this.statusFor(id, st, rs).el);
    ds.scrollTop = keepScroll;
    // the keys, in the file's foot (they never leave the panel)
    this.da.textContent = '';
    const aw = Math.max(160, (this.da.clientWidth || innerW) - 112);
    const word = st === 'owned' ? 'LEARNED' : st === 'open' ? 'LEARN  [ENTER]' : st === 'poor' ? `MISSING ${rs.filter((r) => !r.ok).length}` : 'LOCKED';
    const main = pkey(word, () => this.unlock(id), { w: aw, h: 40, tone: st === 'open' ? 'yellow' : st === 'owned' ? 'olive' : 'steel', lamp: st === 'owned' ? 'green' : st === 'open' ? 'amber' : 'red', sound: 'confirm' });
    if (st === 'owned') main.setOn(true); else if (st !== 'open') main.setDisabled(true);
    main.addEventListener('pointerenter', () => this.readText(word, st === 'open' ? 'Pays the costs and learns the node.' : st === 'owned' ? 'Already learned.' : 'Not yet: the crossed requirements above are missing.'));
    main.addEventListener('pointerleave', () => this.readIdle());
    const tracked = this.target === id;
    const trk = pkey(tracked ? 'TRACKED' : 'TRACK', () => this.track(id), { w: 104, h: 40, tone: 'cream', lamp: 'teal', sound: 'toggle' });
    trk.setOn(tracked); if (st === 'owned') trk.setDisabled(true);
    trk.addEventListener('pointerenter', () => this.readText(tracked ? 'TRACKED (P)' : 'TRACK (P)', 'Show this node as the TARGET on the top bar, with what it still needs.'));
    trk.addEventListener('pointerleave', () => this.readIdle());
    this.da.append(main, trk);
  }
  private statusFor(id: string, st: NodeState, rs: Req[]): Status {
    if (st === 'owned') return status('Learned. Pick a READY node (amber) to keep going.', 'ok');
    if (st === 'open') return status('Everything is in place: press LEARN (or Enter). The costs are paid from the stores and the knowledge banks.', 'ok');
    const miss = rs.filter((r) => !r.ok);
    const words = miss.slice(0, 3).map((r) => {
      if (r.k === 'need') return `learn ${NODE[r.id]?.name ?? r.id} first`;
      if (r.k === 'quest') return `finish the quest ${QUEST[r.id]?.title ?? r.id}`;
      if (r.k === 'close') return `grow closer to ${r.npc === 'guide' ? 'Teo' : r.npc} (level ${r.need})`;
      if (r.k === 'know') return `${r.need - r.have} more ${DATA_NAME[r.kind]} knowledge (scan ${DATA_FROM[r.kind]})`;
      return `${r.need - r.have} more ${itemName(r.id)}`;
    });
    void id;
    return status('To learn it: ' + words.join('; ') + (miss.length > 3 ? `; and ${miss.length - 3} more.` : '.'), st === 'poor' ? 'warn' : 'bad');
  }


  // ================================================================ selection, targets, zoom, pan
  select(id: string) { if (!NODE[id]) return; this.sel = id; this.focusWires(); this.paintSide(); this.mmDirty = true; }
  /** kept for older callers: pick a node (pin = make it the selection) */
  pick(id: string, _pin = false, preview = false) { if (!preview) this.select(id); }
  private track(id: string) {
    this.target = this.target === id ? null : id;
    try { if (this.g?.run?.flags) { if (this.target) this.g.run.flags['research.target'] = this.target; else delete this.g.run.flags['research.target']; } } catch { /* no run */ }
    uiSfx(this.target ? 'confirm' : 'back', 0.6);
    this.paintTop(); this.paintSide(true);
  }
  private setLevel(l: LevelId, anchor?: { x: number; y: number }) {
    if (l === this.lv) { uiSfx('tick', 0.3, 0.6); return; }
    // keep the node under the pointer (or the picked one) where it is on the screen
    const old = this.L, aid = anchor ? this.nearest(anchor) : this.sel;
    const op = aid ? old.nodes.get(aid) : null;
    const ox = op ? op.cx - this.pan.x : 0, oy = op ? op.cy - this.pan.y : 0;
    this.lv = l; try { localStorage.setItem(LS_LV, String(l)); } catch { /* ignore */ }
    uiSfx('switch', 0.5, 0.9 + l * 0.1);
    this.layoutBoard();
    const np = aid ? this.L.nodes.get(aid) : null;
    if (np) { this.panT.x = this.pan.x = np.cx - ox; this.panT.y = this.pan.y = np.cy - oy; }
    this.clampPan(true);
    for (const v of this.cards.values()) this.paintCard(v);
    this.paintHeads();
    this.world.animate([{ opacity: 0.35, filter: 'brightness(1.6)' }, { opacity: 1, filter: 'brightness(1)' }], { duration: 200, easing: 'ease-out' });
    this.readIdle();
  }
  private fit() { uiSfx('swishIn', 0.4); if (this.lv !== 0) this.setLevel(0); this.frameStart(); }
  /** the frontier: what is learned and what can be worked toward next (every prerequisite learned) */
  private frontierBox() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const lv = this.L.lv;
    for (const n of NODES) {
      const st = this.state(n.id); if (!(st !== 'locked' || n.needs.every((r) => this.state(r) === 'owned'))) continue;
      const p = this.L.nodes.get(n.id); if (!p) continue;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + lv.cw); y1 = Math.max(y1, p.y + lv.ch);
    }
    return x0 > x1 ? { x0: 0, y0: 0, x1: 1, y1: 1 } : { x0, y0, x1, y1 };
  }
  /** open on the frontier: centred when it fits, else from its top-left corner (the busy start of the tree) */
  private frameStart(now = false) {
    const b = this.frontierBox(), lv = this.L.lv, hw = lv.headW, vw = this.VW - hw, vh = this.VH;
    this.panT.x = b.x1 - b.x0 + 32 <= vw ? (b.x0 + b.x1) / 2 - (hw + vw / 2) : b.x0 - hw - Math.round(lv.gx / 2);
    this.panT.y = b.y1 - b.y0 + 32 <= vh ? (b.y0 + b.y1) / 2 - vh / 2 : b.y0 - lv.lanePad - 12;
    this.panT.x = this.snapX(this.panT.x);
    this.clampPan(now);
  }
  private snapX(x: number) {
    const lv = this.L.lv, hw = lv.headW, step = lv.cw + lv.gx;
    const c = Math.max(0, Math.round((x + hw + lv.gx / 2 - this.L.X0) / step));
    const v = this.L.X0 + c * step - hw - Math.round(lv.gx / 2);
    return c === 0 && v < 0 ? 0 : v;
  }

  // ================================================================ the readout (what is under the pointer)
  private textW(t: string) { const c = this.mctx ??= document.createElement('canvas').getContext('2d')!; c.font = "16px 'Alagard'"; return c.measureText(t).width; }
  /** join parts with ' · ' while they fit the line (never clipped) */
  private fitParts(parts: string[], room: number) {
    let out = '';
    for (const p of parts) { const n = out ? out + ' · ' + p : p; if (this.textW(n) > room) break; out = n; }
    if (!out && parts[0]) { let t = parts[0]; while (t.length > 3 && this.textW(t + '...') > room) t = t.slice(0, -1); out = t + '...'; }
    return out;
  }
  private read(icon: HTMLCanvasElement | null, title: string, badge: [string, string] | null, sub: string, parts: string[], keys: [string, string][] = []) {
    this.roIc.textContent = ''; if (icon) this.roIc.append(icon);
    this.roT.textContent = title;
    this.roB.style.display = badge ? '' : 'none';
    if (badge) { this.roB.textContent = ''; this.roB.style.setProperty('--sc', badge[1]); this.roB.append(document.createElement('i'), t16(badge[0])); }
    this.roK.textContent = ''; for (const [k, a] of keys) this.roK.append(keyHint(k, a));
    const W = this.ro.clientWidth - 52 - 14, room1 = W - (this.roK.offsetWidth + 16) - this.textW(title) - (badge ? this.textW(badge[0]) + 34 : 0) - 12;
    this.roSub.textContent = sub && this.textW(sub) <= room1 ? sub : '';
    this.roS.textContent = this.fitParts(parts, W);
  }
  private readText(title: string, line: string) { this.read(null, title, null, '', line ? [line] : []); }
  private readIdle() {
    if (this.hover) return;
    this.read(hudIco('dish', 28), `${this.L.lv.name} VIEW`, null, '', ['Hover a node, a lane or a knowledge bank for a summary', 'click a node to open its file', 'drag to pan', 'wheel or + / - to zoom', 'F frames what you can learn next']);
  }
  private missWord(r: Req): string {
    if (r.k === 'need') return `learn ${NODE[r.id]?.name ?? r.id}`;
    if (r.k === 'quest') return `quest ${QUEST[r.id]?.title ?? r.id} (${r.n}/${r.of})`;
    if (r.k === 'close') return `closeness with ${r.npc === 'guide' ? 'Teo' : r.npc.charAt(0).toUpperCase() + r.npc.slice(1)} ${r.have}/${r.need}`;
    if (r.k === 'know') return `${r.need - r.have} more ${DATA_NAME[r.kind]} pts`;
    return `${r.need - r.have} more ${itemName(r.id)}`;
  }
  private readNode(id: string, prefix = '') {
    const n = NODE[id]; if (!n) return;
    const st = this.state(id), rs = this.reqs(id), ok = rs.filter((r) => r.ok).length, lane = LANE[n.lane];
    const opens = n.grants.map(grantWords);
    const parts = st === 'owned' ? ['Learned', `opens ${opens[0]}`, ...opens.slice(1)]
      : st === 'open' ? [`all ${rs.length} requirements met`, 'Enter or double-click learns it', `opens ${opens[0]}`, ...opens.slice(1)]
        : [`${ok}/${rs.length} met`, ...rs.filter((r) => !r.ok).map((r, i) => (i ? '' : 'missing ') + this.missWord(r))];
    this.read(nodeIcon(n.icon, 28), (prefix ? prefix + ': ' : '') + n.name.toUpperCase(), [STATE_WORD[st], STATE_COL[st]], `${lane.name} · TIER ${tierOf(n)}`, parts, st === 'open' ? [['CLICK', 'file'], ['DBL', 'learn']] : [['CLICK', 'file']]);
  }
  private readLane(id: string) {
    const ns = NODES.filter((n) => n.lane === id), lane = LANE[id], by = (q: NodeState) => ns.filter((n) => this.state(n.id) === q).length;
    this.read(nodeIcon(lane.icon, 28), `${lane.name} LANE`, [`${by('owned')}/${ns.length} LEARNED`, '#6ee07e'], `${by('open')} ready · ${by('poor')} missing items · ${by('locked')} locked`, [LANE_DESC[id] ?? ''], [['CLICK', 'its next node']]);
  }
  private readKnow(k: DataKind) {
    const R = this.g?.research, have = Math.floor(R?.data?.[k] ?? 0), tot = Math.floor(R?.total?.[k] ?? have), r = knowRate(this.g)[k];
    const need = NODES.filter((n) => this.state(n.id) !== 'owned' && (n.know?.[k] ?? 0) > 0).map((n) => n.know![k]!).sort((a, b) => a - b)[0];
    this.read(icn(stepIcon(DATA_ICON[k]), 28), `${DATA_NAME[k]} KNOWLEDGE`, [`${have} PTS`, '#ffe39a'], r > 0 ? `+${(r * 5).toFixed(1)} pts in 5 min` : 'nothing new in 5 min', [`gathered by scanning ${DATA_FROM[k]}`, `${tot} pts gathered in all`, need ? `the cheapest node wants ${need}` : 'no node wants more', 'learning a node spends it']);
  }
  private nearest(p: { x: number; y: number }) {
    let best: string | null = null, bd = 1e9;
    for (const [id, q] of this.L.nodes) { const d = (q.cx - p.x) ** 2 + (q.cy - p.y) ** 2; if (d < bd) { bd = d; best = id; } }
    return best;
  }
  private centreOn(id: string, now = false) {
    const p = this.L.nodes.get(id); if (!p) return;
    const lv = this.L.lv, hw = lv.headW, step = lv.cw + lv.gx;
    this.panT.x = p.cx - (hw + (this.VW - hw) / 2); this.panT.y = p.cy - this.VH / 2;
    // snap so the first column right of the pinned headers is whole (no card half under a header)
    const c = Math.max(0, Math.round((this.panT.x + hw + lv.gx / 2 - this.L.X0) / step));
    let x = this.L.X0 + c * step - hw - Math.round(lv.gx / 2);
    if (p.x + lv.cw > x + this.VW - 8) x += step; if (p.x < x + hw) x -= step;
    this.panT.x = c === 0 && x < 0 ? 0 : x;
    this.clampPan(now);
  }
  private inView(id: string) {
    const p = this.L.nodes.get(id); if (!p) return true; const lv = this.L.lv;
    return p.x + lv.cw > this.panT.x + lv.headW && p.x < this.panT.x + this.VW && p.y + lv.ch > this.panT.y && p.y < this.panT.y + this.VH;
  }
  private ensureVisible(id: string) {
    const p = this.L.nodes.get(id); if (!p) return;
    const lv = this.L.lv, m = 24, x0 = this.panT.x + lv.headW + m, x1 = this.panT.x + this.VW - m, y0 = this.panT.y + m, y1 = this.panT.y + this.VH - m;
    if (p.x < x0) this.panT.x -= x0 - p.x; else if (p.x + lv.cw > x1) this.panT.x += p.x + lv.cw - x1;
    if (p.y < y0) this.panT.y -= y0 - p.y; else if (p.y + lv.ch > y1) this.panT.y += p.y + lv.ch - y1;
    this.clampPan();
  }
  private clampPan(now = false) {
    const L = this.L, mx = Math.max(0, L.W - this.VW), my = Math.max(0, L.H - this.VH);
    this.panT.x = clamp(this.panT.x, 0, mx); this.panT.y = clamp(this.panT.y, 0, my);
    if (now) { this.pan.x = this.panT.x; this.pan.y = this.panT.y; this.applyPan(); }
  }
  private applyPan() {
    const x = Math.round(this.pan.x), y = Math.round(this.pan.y), k = x + ',' + y;
    if (k === this.panSet) return; this.panSet = k;
    this.world.style.transform = `translate(${-x}px, ${-y}px)`;
    this.headsEl.style.transform = `translate(0, ${-y}px)`;
    this.vp.style.backgroundPosition = `${-x}px ${-y}px`;
    this.mmDirty = true;
  }
  private toLocal(e: { clientX: number; clientY: number }) {
    const r = this.vp.getBoundingClientRect(), k = r.width / this.VW || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, k };
  }
  private cardAt(t: EventTarget | null): string | null { const c = (t as HTMLElement | null)?.closest?.('.rt8-card') as HTMLElement | null; return c?.dataset.id ?? null; }
  private onDown = (e: PointerEvent) => {
    if (e.button === 2) { const id = this.cardAt(e.target); if (id) this.track(id); return; }
    if (e.button !== 0) return;
    this.drag = { x: e.clientX, y: e.clientY, px: this.panT.x, py: this.panT.y, moved: false, id: e.pointerId };
    const id = this.cardAt(e.target); if (id) this.cards.get(id)?.view.press(0.6);
  };
  private onMove = (e: PointerEvent) => {
    const d = this.drag; if (!d || d.mm) return;
    const k = this.toLocal(e).k, dx = (e.clientX - d.x) / k, dy = (e.clientY - d.y) / k;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 5) { d.moved = true; this.vp.classList.add('drag'); try { this.vp.setPointerCapture(d.id); } catch { /* gone */ } }
    if (d.moved) { this.panT.x = d.px - dx; this.panT.y = d.py - dy; this.clampPan(true); }
  };
  private onUp = (e: PointerEvent) => {
    const d = this.drag; this.drag = null; this.vp.classList.remove('drag');
    if (!d || d.mm || d.moved) return;
    const id = this.cardAt(document.elementFromPoint(e.clientX, e.clientY));
    if (id) { uiSfx('click', 0.7); this.select(id); }
  };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const now = performance.now(); if (now - this.wheelT < 220) return; this.wheelT = now;
    const p = this.toLocal(e), wp = { x: p.x + this.pan.x, y: p.y + this.pan.y };
    const l = clamp(this.lv + (e.deltaY < 0 ? 1 : -1), 0, 2) as LevelId;
    this.setLevel(l, wp);
  };
  private mmGo(e: PointerEvent) {
    const r = this.mmCv.getBoundingClientRect(), s = this.mmScale();
    const k = r.width / (this.mmCv.width / ((devicePixelRatio || 1) * this.Z));
    const lx = (e.clientX - r.left) / k, ly = (e.clientY - r.top) / k, m = this.mmOff();
    const wx = (lx - m.x) / s, wy = (ly - m.y) / s;
    this.panT.x = wx - this.VW / 2; this.panT.y = wy - this.VH / 2; this.clampPan();
  }
  private mmScale() { const R = (devicePixelRatio || 1) * this.Z, w = this.mmCv.width / R, h = this.mmCv.height / R; return Math.min((w - 8) / this.L.W, (h - 8) / this.L.H); }
  private mmOff() { const R = (devicePixelRatio || 1) * this.Z, w = this.mmCv.width / R, h = this.mmCv.height / R, s = this.mmScale(); return { x: (w - this.L.W * s) / 2, y: (h - this.L.H * s) / 2 }; }
  private drawMinimap() {
    const cv = this.mmCv, c = cv.getContext('2d')!, R = (devicePixelRatio || 1) * this.Z, L = this.L, s = this.mmScale(), o = this.mmOff();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(R, 0, 0, R, 0, 0);
    c.fillStyle = '#07090a'; c.fillRect(0, 0, cv.width / R, cv.height / R);
    const X = (x: number) => o.x + x * s, Y = (y: number) => o.y + y * s;
    L.bands.forEach((B, i) => { c.fillStyle = '#' + B.col.toString(16).padStart(6, '0'); c.globalAlpha = i % 2 ? 0.1 : 0.16; c.fillRect(X(0), Y(B.y0), L.W * s, (B.y1 - B.y0) * s); c.globalAlpha = 0.8; c.fillRect(X(0), Y(B.y0), 2, (B.y1 - B.y0) * s); });
    c.globalAlpha = 1; c.lineWidth = 1;
    for (const w of this.wires) {
      if (w.cls === 'off' || w.cls === 'feed') continue;
      c.strokeStyle = w.cls === 'own' ? 'rgba(90,220,110,.55)' : 'rgba(255,176,48,.8)'; c.beginPath();
      w.e.pts.forEach(([x, y], i) => (i ? c.lineTo(Math.round(X(x)) + 0.5, Math.round(Y(y)) + 0.5) : c.moveTo(Math.round(X(x)) + 0.5, Math.round(Y(y)) + 0.5))); c.stroke();
    }
    for (const [id, p] of L.nodes) {
      const st = this.state(id), x = Math.round(X(p.x)), y = Math.round(Y(p.y)), w = Math.max(3, Math.round(L.lv.cw * s)), h = Math.max(3, Math.round(L.lv.ch * s));
      c.fillStyle = '#050607'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
      c.fillStyle = st === 'owned' ? '#4cc060' : st === 'open' ? (this.blink ? '#ffd070' : '#ffb030') : st === 'poor' ? '#a8702c' : '#4a3430'; c.fillRect(x, y, w, h);
      if (id === this.sel) { c.strokeStyle = '#ffe08a'; c.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3); }
      if (id === this.target) { c.fillStyle = '#8fd8c8'; c.fillRect(x + w / 2 - 1, y - 4, 2, 2); }
    }
    // the view box
    const vx = X(this.pan.x + this.L.lv.headW), vy = Y(this.pan.y), vw = (this.VW - this.L.lv.headW) * s, vh = this.VH * s;
    c.strokeStyle = '#fff4d0'; c.lineWidth = 1; c.strokeRect(Math.round(vx) + 0.5, Math.round(vy) + 0.5, Math.round(vw), Math.round(vh));
    c.fillStyle = 'rgba(255,244,208,.06)'; c.fillRect(vx, vy, vw, vh);
  }

  // ================================================================ unlocking
  unlock(id: string) {
    const v = this.cards.get(id); if (!v) return;
    const st = this.state(id);
    if (st !== 'open') { uiSfx('error', 0.7); v.view.poke(-4); v.el.classList.remove('shake'); void v.el.offsetWidth; v.el.classList.add('shake'); return; }
    const why = this.U?.unlock(id);
    if (why) { uiSfx('error', 0.7); return; }
    uiSfx('clunk', 0.9); uiSfx('winch', 0.7, 1.2);
    v.view.press(1.6); v.view.poke(16);
    v.el.classList.remove('flash'); void v.el.offsetWidth; v.el.classList.add('flash');
    const r = v.el.getBoundingClientRect();
    setTimeout(() => { uiSfx('swishIn', 0.7); uiSfx('confirm', 0.9); burst(r.left + r.width * 0.2, r.top + r.height / 2, { n: 46, ramp: P.glowAmber, speed: 320, life: 0.8, gravity: 300 }); burst(r.left + r.width * 0.2, r.top + r.height / 2, { n: 20, ramp: P.glowTeal, speed: 180, life: 0.6 }); }, 200);
    setTimeout(() => uiSfx('bong', 0.6), 520);
    for (const f of NODE[id].grants) if (f.startsWith('dock:')) this.pendingDock.push(f.slice(5));
    this.sig = '';
    this.refreshAll();
    // a charge runs down every wire out of it, and the nodes it reaches flash
    for (const w of this.wires) if (w.e.f === id) {
      w.g.classList.add('charge'); w.f.style.strokeDasharray = `14 ${w.e.len + 30}`;
      const a = w.f.animate([{ strokeDashoffset: 14 }, { strokeDashoffset: -w.e.len }], { duration: 500 + w.e.len * 1.2, easing: 'ease-in', delay: 260 });
      a.onfinish = () => { w.g.classList.remove('charge'); w.f.style.strokeDasharray = ''; const t = this.cards.get(w.e.t); if (t) { t.el.classList.remove('flash'); void t.el.offsetWidth; t.el.classList.add('flash'); uiSfx('tick', 0.5, 1.3); } };
    }
    if (this.target === id) { this.target = null; try { delete this.g?.run?.flags?.['research.target']; } catch { /* no run */ } this.paintTop(); }
  }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === 'Escape' || k === 'k' || k === 'K') { e.preventDefault(); e.stopPropagation(); this.close(); return; }
    if (dockHotkey(e)) return;
    if (k === 'Enter') { e.preventDefault(); e.stopPropagation(); if (this.sel) this.unlock(this.sel); return; }
    if (k === 'p' || k === 'P') { e.preventDefault(); e.stopPropagation(); if (this.sel) this.track(this.sel); return; }
    if (k === '+' || k === '=') { e.preventDefault(); this.setLevel(Math.min(2, this.lv + 1) as LevelId); return; }
    if (k === '-' || k === '_') { e.preventDefault(); this.setLevel(Math.max(0, this.lv - 1) as LevelId); return; }
    if (k === 'f' || k === 'F') { e.preventDefault(); this.fit(); return; }
    if (k === 'Home') { e.preventDefault(); this.centreOn(this.sel ?? this.firstOpen()); return; }
    if (k.startsWith('Arrow')) {
      e.preventDefault(); e.stopPropagation();
      const cur = this.L.nodes.get(this.sel ?? '') ?? [...this.L.nodes.values()][0];
      const dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, dy = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
      let best: string | null = null, bs = 1e9;
      for (const [id, v] of this.L.nodes) { if (v === cur) continue; const ox = v.cx - cur.cx, oy = v.cy - cur.cy; if ((dx && Math.sign(ox) !== dx) || (dy && Math.sign(oy) !== dy)) continue; const s = dx ? Math.abs(ox) + Math.abs(oy) * 2.5 : Math.abs(oy) + Math.abs(ox) * 2.5; if (s < bs) { bs = s; best = id; } }
      if (best) { uiSfx('tick', 0.7); this.select(best); this.ensureVisible(best); this.cards.get(best)?.view.poke(5); }
    }
  };

  // ================================================================ the frame
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now; this.t += dt;
    // smooth pan
    const kx = this.panT.x - this.pan.x, ky = this.panT.y - this.pan.y;
    if (Math.abs(kx) > 0.3 || Math.abs(ky) > 0.3) { const a = Math.min(1, dt * 12); this.pan.x += kx * a; this.pan.y += ky * a; this.applyPan(); }
    else if (kx || ky) { this.pan.x = this.panT.x; this.pan.y = this.panT.y; this.applyPan(); }
    // the lamps of nodes you can learn now blink
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinkT = 0.55; this.blink = !this.blink;
      if (this.lv) for (const v of this.cards.values()) if (v.st === 'open') v.fr?.lamp(0, this.blink);
      this.topFr?.lamp(1, this.blink && NODES.some((n) => this.state(n.id) === 'open'));
      this.mmDirty = true;
    }
    // states change as data arrives and quests finish (twice a second)
    this.sigT -= dt;
    if (this.sigT <= 0) {
      this.sigT = 0.5;
      const s = NODES.map((n) => this.state(n.id)[0]).join('') + JSON.stringify(this.g?.research?.data ?? {}) + this.target;
      if (s !== this.sig) { this.sig = s; for (const v of this.cards.values()) this.paintCard(v); this.paintHeads(); this.paintWires(); this.paintTop(); this.paintSide(); this.mmDirty = true; }
    }
    if (this.mmDirty) { this.mmDirty = false; this.drawMinimap(); }
  };
  close() {
    if (SkillTree.current !== this) return;
    SkillTree.current = null;
    cancelAnimationFrame(this.raf);
    removeEventListener('keydown', this.onKey, true); removeEventListener('resize', this.onResize);
    uiSfx('close', 0.7); uiSfx('swishOut', 0.5);
    const docks = this.pendingDock.splice(0);
    const gone = () => {
      document.body.classList.remove('menu7', 'rt8-on');
      setMxRes(this.prevRes);
      if (this.g) this.g.paused = this.wasPaused;
      for (const v of this.cards.values()) v.view.dispose(); this.heroView?.dispose(); this.root.remove();
      this.onClose();
      if (docks.length) setTimeout(() => this.g?.emit?.('dock-reveal', { slots: docks }), this.via ? 500 : 300);
    };
    if (this.via) void this.via(gone);
    else { this.root.classList.remove('on'); setTimeout(gone, 260); }
  }
}

const LANE_DESC: Record<string, string> = {
  core: 'The settlement itself: the dock modes, the ship link, directives and the field lab.',
  tools: 'The tools in your arsenal, one at a time, and the workshop bench for custom tools.',
  build: 'Building categories for build mode: extraction, power, processing, logistics, habitat...',
  pod: 'The pod: its lamp and relay, the Upgrader, drones, plating, arm sockets and capacitors.',
  life: 'Living things: bio-engineering, labour harnesses, bio-reactors and growth vats.',
  ship: 'The MERIDIAN in orbit: each room and function on the ship, one by one.',
  empire: 'Beyond this region: the planet survey, convoys, trade routes, rail, diplomacy and pod drops.',
};

/** open the tree over the game (idempotent) */
export function openTree(g: any, engine: Engine | null, via?: (after: () => void) => Promise<void>): SkillTree {
  return SkillTree.current ?? new SkillTree(g, engine, () => { /* closed */ }, via);
}
