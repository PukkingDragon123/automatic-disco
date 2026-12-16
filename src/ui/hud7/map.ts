// HUD v7 · THE MAP. Top right, a SURVEY WINDOW: the painted region (mapPaint.ts) in a riveted steel bezel with brass
// corner plates, the pod, units, seams and the camera's view on it; click to look there, right-click to send the
// selected drone or teammate. M (or the MAP icon under it) opens the FULL MAP with an iris from the window: the region
// painted at 2 art px per metre on a big bezel with a compass rose and a scale bar, landmarks as painted icons (their
// names float on hover), seams, buildings, rival towers, units and the fog of war as painted cloud. Wheel zooms about
// the pointer in whole-pixel steps, drag pans with a fling, double-click zooms in, click looks there and closes.
import type { Game } from '../../game/game';
import { Px, P, INK, hex } from '../kit/px';
import { floatIcon } from '../kit/floatIcon';
import { uiSfx } from '../kit/sound';
import { transition } from '../kit/transitions';
import { onFrame, Spring, pop } from '../kit/juice';
import { installKitStyle } from '../kit/style';
import { paintTerrain, paintFog, type Landmark } from './mapPaint';
import { type MarkKind } from './glyphs';
import { hudIcon, hudIconBitmap } from './icons3d';
import * as THREE from 'three';
import { panel, kv, keyHint, showTip, hideTip, bindTip, pkey, type Panel, type Kv, type PKey, type TipContent } from '../kit/panel';
import { bitText, bitMeasure, bitIsReady, bitReady } from '../kit/bitfont';
import { accVars } from './enamel';
import { key as indKey } from './ind';
import { frame8, installFrame8CSS, vwz, vhz, hudZoom, type Frame8 } from './frame8';
/** what each mark is (legend + tooltips) */
const KIND_INFO: Partial<Record<MarkKind, [string, string]>> = {
  pod: ['POD', 'your landed pod: the settlement centre'], building: ['BUILDING', 'a settlement building'], struct: ['STRUCTURE', 'a settlement structure'],
  worker: ['CREW', 'a crew member or worker'], drone: ['DRONE', 'a settlement drone'], rival: ['RIVAL', 'another faction\'s tower'], beast: ['CREATURE', 'a wild creature seen now'],
  peak: ['PEAK', 'a summit; height above the water line'], fall: ['WATERFALL', 'falling water'], spring: ['SPRING', 'a fresh or mineral spring'], geyser: ['GEYSER', 'erupts on a cycle'],
  cave: ['CAVE', 'a cave mouth'], pass: ['PASS', 'a way through the ridges'], vent: ['STEAM VENT', 'geothermal heat'], ore: ['ORE SEAM', 'drill it for ore'],
  crystal: ['CRYSTAL SEAM', 'rare crystal'], lake: ['LAKE', 'standing water, marsh or tarn'], danger: ['DANGER', 'a hazard reported here'],
};

type G = Game & Record<string, any>;
/** the survey window paints at its full screen size (256 px; it was 128 art px shown 2x) */
const MINI = 256, MK = MINI / 160;

/** the shared picture of what is on the map right now (units, buildings, rivals), in world metres */
interface Dot { x: number; z: number; kind: MarkKind; name: string; key: string; col?: number }
function dotsOf(g: G): Dot[] {
  const out: Dot[] = [], c = g.colony, vis = g.vision, N = g.region?.N ?? 160;
  const seen = (x: number, z: number) => !vis?.seen || vis.seen[Math.max(0, Math.min(N - 1, Math.floor(z))) * N + Math.max(0, Math.min(N - 1, Math.floor(x)))] > 0;
  if (c?.pod) out.push({ x: c.pod.x, z: c.pod.z, kind: 'pod', name: 'POD CP-07', key: 'pod' });
  for (const s of c?.structures ?? []) out.push({ x: s.x, z: s.z, kind: 'struct', name: String(s.name ?? 'STRUCTURE').toUpperCase(), key: 'st' + s.id });
  for (const d of c?.drones ?? []) out.push({ x: d.x, z: d.z, kind: 'drone', name: String(d.name ?? 'DRONE').toUpperCase(), key: 'dr' + d.id });
  for (const t of c?.teammates ?? []) if (t.alive) out.push({ x: t.x, z: t.z, kind: 'worker', name: String(t.name ?? 'CREW').toUpperCase(), key: 'tm' + t.id });
  for (const b of g.factory?.buildings ?? []) if (!b.dead && String(b.faction ?? 'veyr') === 'veyr') out.push({ x: b.x ?? b.cx ?? 0, z: b.z ?? b.cz ?? 0, kind: 'building', name: String(b.def?.name ?? b.kind ?? 'BUILDING').toUpperCase(), key: 'b' + b.id });
  for (const s of g.factions?.structures ?? []) if (!s.dead && seen(s.x, s.z)) out.push({ x: s.x, z: s.z, kind: 'rival', name: String(s.faction ?? 'RIVAL').toUpperCase(), key: 'rv' + (s.id ?? out.length) });
  for (const cr of g.world?.creatures ?? []) if (!cr.dead && cr.visibleNow && cr.faction !== 'veyr') out.push({ x: cr.x, z: cr.z, kind: 'beast', name: String(cr.sp?.name ?? 'CREATURE').toUpperCase(), key: 'cr' + cr.id });
  return out;
}

// ================================================================== the survey window (minimap)
// HUD v8: the survey window in the HUD's housing (frame8.ts): a nameplate (SURVEY and the region), the map in a glass
// well at the screen's resolution with the names of the nearest landmarks written on it, and its controls built into
// the housing's side rail as push keys: MAP (M), EMPIRE (O), LAYERS (cycles everything / ground / people), ZOOM + and -.
// A caption strip under the glass: the layer shown, how much is surveyed, the zoom. Anno 1800's and Manor Lords'
// minimaps have their buttons on the bezel the same way.
type Layer8 = 'all' | 'ground' | 'people';
const LAYER8: Record<Layer8, [string, string]> = { all: ['ALL', 'Everything: ground, landmarks, seams, people and buildings'], ground: ['GROUND', 'The land only: landmarks, ore and crystal seams'], people: ['PEOPLE', 'Your crew, drones, buildings, rivals and creatures'] };
export class MiniMap {
  readonly el: HTMLDivElement;
  private cv: HTMLCanvasElement; private c: CanvasRenderingContext2D;
  private base: HTMLCanvasElement | null = null; private marks: Landmark[] = []; private fog: HTMLCanvasElement | null = null; private fogT = 0; private t = 0; private acc = 0;
  private css = 192; private zoom = 1; private layer: Layer8 = 'all'; private cap: HTMLDivElement; private box: HTMLDivElement; private fr: Frame8 | null = null;
  private btns: Record<string, PKey> = {}; private badges: Record<string, HTMLElement> = {};
  /** kept for older callers (the empire hook, QA): the MAP key */
  readonly mapIcon: { el: HTMLElement };
  constructor(readonly g: G, readonly openFull: (from: { x: number; y: number }) => void) {
    installKitStyle(); installFrame8CSS(); injectMapCSS();
    const el = this.el = document.createElement('div'); el.className = 'h7-mini';
    const box = this.box = document.createElement('div'); box.className = 'm8-box'; el.append(box);
    const row = document.createElement('div'); row.className = 'm8-row';
    const well = document.createElement('div'); well.className = 'm8-well';
    this.cv = document.createElement('canvas'); this.cv.className = 'h7-mini-cv';
    this.c = this.cv.getContext('2d')!;
    well.append(this.cv);
    const rail = document.createElement('div'); rail.className = 'm8-rail';
    const from = () => { const r = this.cv.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const key = (id: string, icon: string | null, label: string, fn: () => void, tip: () => TipContent) => {
      // V9 UI: floating icons beside the bezel (no keycaps): the glyph lifts and tilts on hover, pops on a press
      const b = document.createElement('button') as unknown as PKey; b.type = 'button'; b.className = 'm9-key';
      b.append(indKey());
      if (icon) b.append(hudIcon(icon, 26, '', 'm8-kic')); else { const t = document.createElement('span'); t.className = 'ind-st m9-kt'; t.textContent = label; b.append(t); }
      b.addEventListener('click', () => { uiSfx('click', 0.5); fn(); });
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') uiSfx('hover', 0.3); });
      b.dataset.k = id; b.setAttribute('aria-label', label);
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      bindTip(b, tip);
      const bd = document.createElement('i'); bd.className = 'm8-badge'; b.append(bd); this.badges[id] = bd;
      this.btns[id] = b; rail.append(b); return b;
    };
    key('map', 'compass', 'MAP', () => this.openFull(from()), () => ({ title: 'SURVEY MAP', desc: 'The whole region painted large: every landmark named, seams, buildings, rivals, units and the fog, with zoom and pan.', hint: [['M', 'open']] }));
    key('empire', 'globe', 'EMPIRE', () => { const s = this.g.empireScreen; if (s?.open) { this.badge('empire', null); s.open(from()); } else uiSfx('error', 0.4); }, () => { const n = this.g.empire?.d?.settlements?.length ?? 1; return { title: 'EMPIRE', sub: `${n} SETTLEMENT${n === 1 ? '' : 'S'}`, desc: 'The planet map with your settlements, roads and rail, trade routes, the rival blocs\' ground, the empire\'s numbers and diplomacy.', hint: [['O', 'open']] }; });
    key('layer', 'lake', 'LAYERS', () => { const order: Layer8[] = ['all', 'ground', 'people']; this.layer = order[(order.indexOf(this.layer) + 1) % 3]; this.acc = 0; this.caption(); pop(this.cap, 0.4); }, () => ({ title: `LAYERS: ${LAYER8[this.layer][0]}`, desc: LAYER8[this.layer][1] + '.', status: ['Click to show the next layer', 'info'] }));
    key('in', null, '+', () => this.setZoom(this.zoom + 1), () => ({ title: 'ZOOM IN', desc: 'Closer on the camera\'s view.', rows: [['Zoom', `${this.zoom}x`]] }));
    key('out', null, '-', () => this.setZoom(this.zoom - 1), () => ({ title: 'ZOOM OUT', desc: 'Back to the whole region.', rows: [['Zoom', `${this.zoom}x`]] }));
    row.append(well, rail);
    this.cap = document.createElement('div'); this.cap.className = 'k8-cap m8-cap';
    box.append(row, this.cap);
    this.mapIcon = { el: this.btns.map };
    const size = () => { const css = vwz() < 1500 || vhz() < 800 ? 168 : 200; if (css !== this.css) { this.css = css; this.acc = 0; } well.style.width = well.style.height = css + 36 + 'px'; const d = Math.max(1, Math.min(4, (devicePixelRatio || 1) * hudZoom())); this.cv.width = this.cv.height = Math.round(css * d); this.cv.style.width = this.cv.style.height = css + 'px'; };
    size(); addEventListener('resize', size);
    const name = String((g as unknown as { regionName?: string }).regionName ?? 'REGION').toUpperCase();
    // V9 UI: a CHUNKY BEZEL round the map (thick teal enamel, brass bead, four big screws, a sunk window) and the
    // region's name on a brass plate across its top edge; no housing round the rest
    // V9 4.2: the map is a screen behind glass in a bolted steel window frame, on a grey steel plate with the rail's
    // push keys; the region's name stencilled on an aluminium data plate across the frame's top
    box.classList.add('ind-p', 'grey'); well.classList.add('ind-fr');
    const glassEl = document.createElement('i'); glassEl.className = 'ind-glass m9-glass'; well.append(glassEl);
    const plateEl = document.createElement('div'); plateEl.className = 'm9-plate ind-np'; const plateTx = document.createElement('span'); plateTx.className = 'ind-st'; plateTx.textContent = name; plateEl.append(plateTx); well.append(plateEl);
    accVars(el, 'map');
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    const at = (e: MouseEvent) => { const r = this.cv.getBoundingClientRect(), v = this.view(); return { x: v.x0 + ((e.clientX - r.left) / r.width) * v.span, z: v.z0 + ((e.clientY - r.top) / r.height) * v.span }; };
    this.cv.addEventListener('pointerdown', (e) => { e.stopPropagation(); const p = at(e); if (e.button === 2) { order(g, p.x, p.z); return; } g.cam?.lookAt?.(p.x, p.z); uiSfx('tick', 0.4); });
    this.cv.addEventListener('contextmenu', (e) => e.preventDefault());
    this.cv.addEventListener('dblclick', () => this.openFull(from()));
    this.cv.addEventListener('wheel', (e) => { e.preventDefault(); this.setZoom(this.zoom + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    bindTip(well, () => ({ title: name, sub: 'SURVEY WINDOW', desc: 'Click to look there; right-click sends the selected units; the wheel zooms; double-click opens the survey map.', hint: [['M', 'survey map'], ['O', 'empire']] }));
    this.caption();
    // the names are written in the pixel face: repaint once it has loaded
    void bitReady().then(() => { this.acc = 0; });
    onFrame((dt) => { if (!this.el.isConnected) return false; this.update(dt); return true; });
  }
  /** a badge on one of the rail's keys (the empire's news) */
  badge(id: string, n: number | string | null) { const b = this.badges[id]; if (!b) return; b.textContent = n === null ? '' : String(n); b.classList.toggle('on', n !== null && n !== 0 && n !== ''); }
  private setZoom(z: number) { const n = Math.max(1, Math.min(3, z)); if (n === this.zoom) { uiSfx('error', 0.25); return; } this.zoom = n; this.acc = 0; uiSfx('tick', 0.45, 0.8 + n * 0.1); this.caption(); this.btns.in?.setDisabled(n >= 3); this.btns.out?.setDisabled(n <= 1); }
  private seenK = 0;
  /** under the glass, spaced out: the layer, the survey as a small bar and a number (the tooltip names it), the zoom */
  private capK = '';
  private caption() {
    const k = `${this.layer}|${this.seenK}|${this.zoom}`; if (k === this.capK) return; this.capK = k;
    const sp = (cls: string, t = '') => { const e = document.createElement('span'); e.className = cls; e.textContent = t; return e; };
    const bar = sp('m9-bar'), fill = document.createElement('i'); fill.style.width = Math.max(0, Math.min(100, this.seenK)) + '%'; bar.append(fill);
    const sv = sp('m9-sv'); sv.append(bar, sp('', `${this.seenK}%`)); sv.title = `${this.seenK}% of the region surveyed`;
    this.cap.replaceChildren(sp('m9-l', LAYER8[this.layer][0]), sv, sp('m9-z', `${this.zoom}x`));
  }
  /** the region square shown (world metres): the whole region at 1x, round the camera's view closer in */
  private view() {
    const N = this.g.region?.N ?? 160, span = N / this.zoom;
    if (this.zoom === 1) return { x0: 0, z0: 0, span };
    const q = viewQuad(this.g); let cx = N / 2, cz = N / 2;
    if (q) { cx = q.reduce((a, p) => a + p[0], 0) / 4; cz = q.reduce((a, p) => a + p[1], 0) / 4; } else if (this.g.colony?.pod) { cx = this.g.colony.pod.x; cz = this.g.colony.pod.z; }
    return { x0: Math.max(0, Math.min(N - span, cx - span / 2)), z0: Math.max(0, Math.min(N - span, cz - span / 2)), span };
  }
  private update(dt: number) {
    this.t += dt; this.acc -= dt; this.fogT -= dt;
    if (this.acc > 0) return; this.acc = 0.25;
    const g = this.g, R = g.region; if (!R) return;
    if (!this.base) { const t = paintTerrain(R, R.pal, MK); this.base = t.px.canvas(); this.marks = t.marks; }
    if (this.fogT <= 0 || !this.fog) {
      this.fogT = 2; this.fog = paintFog(R, g.vision?.seen ?? null, MK).canvas();
      const sv = g.vision?.seen; let n = 0, all = 0; if (sv) for (let i = 0; i < sv.length; i += 7) { all++; if (sv[i] > 0) n++; }
      this.seenK = sv ? Math.round((n / Math.max(1, all)) * 100) : 100; this.caption();
    }
    const W = this.cv.width, c = this.c, v = this.view(), k = W / v.span, d = W / this.css;
    c.imageSmoothingEnabled = false; c.clearRect(0, 0, W, W);
    const sx = v.x0 * MK, sy = v.z0 * MK, ss = v.span * MK;
    c.drawImage(this.base, sx, sy, ss, ss, 0, 0, W, W);
    if (this.layer !== 'people') c.drawImage(this.fog, sx, sy, ss, ss, 0, 0, W, W); else { c.drawImage(this.fog, sx, sy, ss, ss, 0, 0, W, W); c.fillStyle = 'rgba(8,10,14,0.35)'; c.fillRect(0, 0, W, W); }
    const P2 = (x: number, z: number): [number, number] => [Math.round((x - v.x0) * k), Math.round((z - v.z0) * k)];
    const sn = g.vision?.seen, NN = R.N, seen = (x: number, z: number) => !sn || sn[Math.max(0, Math.min(NN - 1, Math.floor(z))) * NN + Math.max(0, Math.min(NN - 1, Math.floor(x)))] > 0;
    const col = g.colony;
    if (col?.pod) { const [x, y] = P2(col.pod.x, col.pod.z); ring(c, x, y, (col.controlRadius ?? 30) * k, P.ruby[4], Math.max(1, Math.round(d * 1.5))); }
    const dot = (x: number, y: number, cc: number, s: number) => { const r = Math.round(s * d); c.fillStyle = hex(INK); c.fillRect(x - r - 1, y - r - 1, r * 2 + 3, r * 2 + 3); c.fillStyle = hex(cc); c.fillRect(x - r, y - r, r * 2 + 1, r * 2 + 1); };
    if (this.layer !== 'people') {
      for (const dp of R.deposits) if (!dp.hidden && dp.amount > 0 && seen(dp.x, dp.z)) { const [x, y] = P2(dp.x, dp.z); dot(x, y, dp.kind === 'crystal' ? P.glowTeal[3] : P.copper[5], 1.2); }
      for (const m of this.marks) if (m.kind !== 'peak' && seen(m.x, m.z)) { const [x, y] = P2(m.x, m.z); const gl = hudIconBitmap(m.kind, Math.round(18 * d)); if (gl) c.drawImage(gl, x - gl.width / 2, y - gl.height / 2); }
    }
    if (this.layer !== 'ground') for (const dd of dotsOf(g)) {
      const [x, y] = P2(dd.x, dd.z);
      if (dd.kind === 'pod') { const gl = hudIconBitmap('pod', Math.round(24 * d)); if (gl) c.drawImage(gl, x - gl.width / 2, y - gl.height * 0.6); continue; }
      const cc = dd.kind === 'beast' ? P.coral[5] : dd.kind === 'rival' ? P.ruby[5] : dd.kind === 'worker' ? P.sapphire[5] : dd.kind === 'drone' ? P.ochre[6] : P.bone[5];
      dot(x, y, cc, dd.kind === 'building' ? 2 : 1.4);
    }
    // the camera's view
    const q = viewQuad(g); if (q) { c.strokeStyle = hex(P.snow[5]); c.lineWidth = Math.max(1, Math.round(1.5 * d)); c.beginPath(); q.forEach(([x, z], i) => { const [X, Y] = P2(x, z); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.closePath(); c.stroke(); }
    // the names of the nearest seen landmarks, written on the glass (Alagard, inked), never over each other
    // (never in a fallback face: the names wait for the pixel face to load)
    if (this.layer !== 'people' && bitIsReady()) {
      // (the north letter in the top-right corner is kept clear)
      const pod = col?.pod, boxes: [number, number, number, number][] = [[W - Math.round(26 * d), 0, Math.round(26 * d), Math.round(32 * d)]];
      const near = this.marks.filter((m) => seen(m.x, m.z) && (m.kind !== 'peak' || m.big)).map((m) => ({ m, dd: pod ? Math.hypot(m.x - pod.x, m.z - pod.z) : 0 })).sort((a, b) => a.dd - b.dd).slice(0, 4);
      for (const { m } of near) {
        const [x, y] = P2(m.x, m.z); if (x < 0 || y < 0 || x > W || y > W) continue;
        // beside the mark (right, else left), else centred above or below it; always whole inside the glass, clear of
        // the bezel's sunk rim (a name flipped left of a mark near the edge was cut by the rim)
        const tw = bitMeasure(m.name) * d, th = 18 * d, E = 7 * d;
        if (tw > W - 2 * E) continue;
        const fit = (tx: number, ty: number) => tx >= E && tx + tw <= W - E && ty >= 3 * d && ty + th <= W - 3 * d && !boxes.some(([a, b, w2, h2]) => tx < a + w2 && tx + tw > a && ty < b + h2 && ty + th > b);
        const cx = Math.round(x - tw / 2), cands: [number, number][] = [[Math.round(x + 10 * d), Math.round(y - 9 * d)], [Math.round(x - 10 * d - tw), Math.round(y - 9 * d)], [cx, Math.round(y - th - 6 * d)], [cx, Math.round(y + 6 * d)]];
        const clampX = (v: number) => Math.max(E, Math.min(W - E - tw, v));
        const pick = cands.find(([a, b]) => fit(a, b)) ?? cands.slice(2).map(([a, b]) => [clampX(a), b] as [number, number]).find(([a, b]) => fit(a, b));
        if (!pick) continue;
        const [tx, ty] = pick;
        boxes.push([tx, ty, tw, th]);
        bitText(c, m.name, tx, ty, { scale: d, color: m.kind === 'danger' ? '#ff9a7a' : m.kind === 'ore' || m.kind === 'crystal' ? '#ffd98a' : '#efe4c4' });
      }
    }
    // north
    if (bitIsReady()) bitText(c, 'N', W - Math.round(16 * d), Math.round(4 * d), { scale: d, color: '#ffd98a' });
  }
}

// ================================================================== the full map
export class MapScreen {
  readonly el: HTMLDivElement; private cv: HTMLCanvasElement; private c: CanvasRenderingContext2D;
  isOpen = false;
  private base: { px: Px; marks: Landmark[] } | null = null; private baseCv: HTMLCanvasElement | null = null; private fogCv: HTMLCanvasElement | null = null;
  private zoom = new Spring(4, { k: 200, d: 22 }); private zoomT = 4; private voidPat: CanvasPattern | null = null; private pan = { x: 0, y: 0 }; private vel = { x: 0, y: 0 };
  private drag: { x: number; y: number; lx: number; ly: number; lt: number; moved: boolean } | null = null;
  private hover: { x: number; y: number } | null = null; private hot = ''; private tip: HTMLDivElement;
  private t = 0; private dirty = true; private from = { x: innerWidth - 150, y: 150 };
  private anchor: { sx: number; sy: number; ax: number; ay: number } | null = null;
  private layers = { marks: true, units: true, fog: true };
  private leg!: Panel; private legRows: Record<string, Kv> = {};
  dispose() { this.tip.remove(); }
  constructor(readonly g: G) {
    installKitStyle(); injectMapCSS();
    const el = this.el = document.createElement('div'); el.className = 'h7-map';
    // HUD v8: the map hangs in the HUD's housing (frame8.ts): a nameplate and lamp in the hood, the painted region in a
    // glass well, and the layer and close keys built into the hood as push keys (they floated loose over the frame)
    const frame = document.createElement('div'); frame.className = 'h7-map-frame'; el.append(frame);
    const well = document.createElement('div'); well.className = 'h7-map-well'; well.dataset.w8 = 'glass'; frame.append(well);
    this.cv = document.createElement('canvas'); this.cv.className = 'h7-map-cv';
    this.c = this.cv.getContext('2d')!;
    well.append(this.cv);
    const rail = document.createElement('div'); rail.className = 'h7-map-rail'; frame.append(rail);
    // narrow screens: icon keys without their words (the tooltips say them)
    const nar = innerWidth < 1440, L = (t: string) => (nar ? '' : t), KW = nar ? 40 : undefined;
    const emp = pkey(L('EMPIRE'), () => { const s = this.g.empireScreen; if (!s?.open) { uiSfx('error', 0.4); return; } this.open(false); s.open(); }, { w: KW, h: 28, tone: 'cream', lamp: false, sound: 'open', icon: hudIcon('globe', 20, '', 'm8-kic') });
    emp.dataset.k = 'empire'; bindTip(emp, () => ({ title: 'EMPIRE', desc: 'The planet with your settlements, links, routes and the rival blocs.', hint: [['O', 'open']] })); rail.append(emp);
    const lay = (k: keyof MapScreen['layers'], kind: MarkKind, name: string, desc: string) => { const b = pkey(L(name), () => { this.layers[k] = !this.layers[k]; b.setOn(this.layers[k]); this.dirty = true; }, { w: KW ? KW + 10 : undefined, h: 28, tone: 'cream', lamp: 'green', sound: 'toggle', icon: hudIcon(kind, 20, '', 'm8-kic') }); b.setOn(true); bindTip(b, () => ({ title: name, desc, status: [this.layers[k] ? 'Shown: click to hide' : 'Hidden: click to show', 'info'] })); rail.append(b); };
    lay('marks', 'peak', 'LANDMARKS', 'Peaks, springs, caves, seams and hazards, named.'); lay('units', 'worker', 'UNITS', 'Crew, drones, buildings, rivals and creatures.'); lay('fog', 'lake', 'FOG', 'Ground you have not surveyed stays under cloud.');
    const close = pkey(L('CLOSE'), () => this.open(false), { w: KW, h: 28, tone: 'red', lamp: false, sound: 'back', icon: hudIcon('close', 20, '', 'm8-kic') });
    bindTip(close, () => ({ title: 'CLOSE THE MAP', hint: [['ESC', 'close'], ['M', 'close']] })); rail.append(close);
    requestAnimationFrame(() => { frame8(frame, { tone: 'gun', plate: 'SURVEY MAP · ' + String((g as unknown as { regionName?: string }).regionName ?? 'REGION').toUpperCase(), lamps: ['green', 'amber'], seed: 41, glands: 2, hood: 40 }); });
    this.tip = document.createElement('div'); this.tip.className = 'k7-tip k7-t16'; document.body.append(this.tip);
    // the LEGEND: every mark explained, the region in numbers, the controls
    this.leg = panel({ title: 'SURVEY MAP', tone: 'gun', serial: 'NAV', lamps: ['green'], glands: 1, cls: 'h7-map-leg' });
    this.leg.text('A painted survey of the landing region from the pod\'s scans. Unseen ground stays under cloud.', { dim: true });
    this.leg.section('LEGEND');
    const grid = document.createElement('div'); grid.className = 'h7-leg';
    for (const k of ['pod', 'building', 'worker', 'drone', 'beast', 'rival', 'peak', 'fall', 'spring', 'geyser', 'cave', 'pass', 'vent', 'ore', 'crystal', 'lake', 'danger'] as MarkKind[]) {
      const inf = KIND_INFO[k]; if (!inf) continue;
      const r = document.createElement('div'); r.className = 'h7-leg-r'; r.title = inf[1];
      const g = hudIcon(k, 28, '', 'h7-leg-g');
      const n = document.createElement('span'); n.className = 'k7-t16'; n.textContent = inf[0];
      r.append(g, n); grid.append(r);
    }
    const extra = document.createElement('div'); extra.className = 'h7-leg-x k7-t16'; extra.innerHTML = '<span><i style="background:#c8402a"></i>CONTROL RING</span><span><i style="background:#f0f0e0"></i>CAMERA VIEW</span>';
    this.leg.body.append(grid, extra);
    this.leg.section('REGION');
    for (const [k, l] of [['size', 'Size'], ['seen', 'Surveyed'], ['marks', 'Landmarks'], ['zoom', 'Zoom']] as [string, string][]) this.legRows[k] = this.leg.kv(l, '-');
    this.leg.section('CONTROLS');
    const hk = document.createElement('div'); hk.className = 'h7-leg-keys'; hk.append(keyHint('WHEEL', 'zoom'), keyHint('DRAG', 'pan'), keyHint('RIGHT CLICK', 'send units'), keyHint('M', 'close'));
    this.leg.body.append(hk);
    el.append(this.leg.el);
    this.wire();
    el.addEventListener('pointerdown', (e) => { if (e.target === el) this.open(false); });
    addEventListener('keydown', (e) => { if (this.isOpen && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); this.open(false); } }, true);
    onFrame((dt) => { this.update(dt); return true; });
  }
  /** open (or close) with an iris from the survey window */
  open(on = !this.isOpen, from?: { x: number; y: number }) {
    if (on === this.isOpen) return;
    if (from) this.from = from;
    void transition('iris', () => {
      this.isOpen = on;
      this.el.classList.toggle('on', on);
      if (on) { if (!this.el.isConnected) document.body.append(this.el); this.centreOnPod(); this.dirty = true; this.fogCv = null; }
      else { this.tip.classList.remove('on'); hideTip(); }
    }, { x: this.from.x, y: this.from.y, ms: 300 });
  }
  private centreOnPod() { const c = this.g.colony, R = this.g.region; if (!R) return; this.pan.x = (c?.pod?.x ?? R.N / 2) * 2; this.pan.y = (c?.pod?.z ?? R.N / 2) * 2; this.zoomT = 4; this.zoom.snap(4); }
  private wire() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => { if (e.button === 2) { const w = this.toWorld(e); if (w) { order(this.g, w.x, w.z); uiSfx('confirm', 0.5); } return; } this.drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), moved: false }; this.vel.x = this.vel.y = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect(); this.hover = { x: e.clientX - r.left, y: e.clientY - r.top }; this.dirty = true;
      const d = this.drag; if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) { d.moved = true; cv.classList.add('grab'); uiSfx('scroll', 0.3); }
      if (!d.moved) return;
      const now = performance.now(), dt = Math.max(1, now - d.lt) / 1000, z = this.zoom.x, dx = (e.clientX - d.lx) / z, dy = (e.clientY - d.ly) / z;
      this.pan.x -= dx; this.pan.y -= dy; this.vel.x = this.vel.x * 0.4 - (dx / dt) * 0.6; this.vel.y = this.vel.y * 0.4 - (dy / dt) * 0.6;
      d.lx = e.clientX; d.ly = e.clientY; d.lt = now; this.anchor = null;
    });
    const up = (e: PointerEvent) => {
      const d = this.drag; this.drag = null; cv.classList.remove('grab'); if (!d) return;
      if (!d.moved) { this.vel.x = this.vel.y = 0; const w = this.toWorld(e); if (w) { this.g.cam?.lookAt?.(w.x, w.z); uiSfx('select', 0.5); if (this.hot) this.open(false); } }
      else if (performance.now() - d.lt > 90) this.vel.x = this.vel.y = 0;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { this.hover = null; this.tip.classList.remove('on'); this.dirty = true; });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); this.zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    cv.addEventListener('dblclick', (e) => { const r = cv.getBoundingClientRect(); this.zoomAt(1, e.clientX - r.left, e.clientY - r.top); });
  }
  /** zoom by whole steps (1..8 screen px per art px) about a canvas point */
  private zoomAt(dir: number, sx: number, sy: number) {
    const z = Math.max(1, Math.min(8, this.zoomT + dir)); if (z === this.zoomT) { uiSfx('error', 0.2); return; }
    const W = this.cv.clientWidth, H = this.cv.clientHeight;
    this.anchor = { sx, sy, ax: this.pan.x + (sx - W / 2) / this.zoom.x, ay: this.pan.y + (sy - H / 2) / this.zoom.x };
    this.zoomT = z; this.zoom.target = z; uiSfx('tick', 0.45, 0.8 + z * 0.08); this.dirty = true;
  }
  private toWorld(e: { clientX: number; clientY: number }) { const r = this.cv.getBoundingClientRect(), z = this.zoom.x; return { x: (this.pan.x + (e.clientX - r.left - r.width / 2) / z) / 2, z: (this.pan.y + (e.clientY - r.top - r.height / 2) / z) / 2 }; }
  private update(dt: number) {
    if (!this.isOpen) return;
    this.t += dt;
    const g = this.g, R = g.region; if (!R) return;
    if (!this.base) { this.base = paintTerrain(R, R.pal, 2); this.baseCv = this.base.px.canvas(); }
    if (!this.fogCv) this.fogCv = paintFog(R, g.vision?.seen ?? null, 2).canvas();
    const zs = this.zoom.step(dt);
    if (this.anchor) { const W = this.cv.clientWidth, H = this.cv.clientHeight; this.pan.x = this.anchor.ax - (this.anchor.sx - W / 2) / zs; this.pan.y = this.anchor.ay - (this.anchor.sy - H / 2) / zs; if (this.zoom.settled) this.anchor = null; }
    if (!this.drag && Math.abs(this.vel.x) + Math.abs(this.vel.y) > 1) { this.pan.x += this.vel.x * dt; this.pan.y += this.vel.y * dt; const k = Math.exp(-4.5 * dt); this.vel.x *= k; this.vel.y *= k; this.dirty = true; }
    // keep the painted region filling the frame: the pan stops half a view in from each edge (centred when the
    // region is smaller than the view at this zoom)
    { const S = R.N * 2, hw = this.cv.clientWidth / 2 / zs, hh = this.cv.clientHeight / 2 / zs;
      this.pan.x = hw * 2 >= S ? S / 2 : Math.max(hw, Math.min(S - hw, this.pan.x));
      this.pan.y = hh * 2 >= S ? S / 2 : Math.max(hh, Math.min(S - hh, this.pan.y)); }
    if (!this.zoom.settled || this.anchor) this.dirty = true;
    if (Math.floor(this.t * 8) !== Math.floor((this.t - dt) * 8)) this.dirty = true;
    if (this.dirty) { this.dirty = false; this.draw(); }
  }
  private draw() {
    const g = this.g, R = g.region!, cv = this.cv, W = Math.max(64, cv.clientWidth), H = Math.max(64, cv.clientHeight);
    // ICONS v8: the canvas at device resolution (drawn in css px through a transform), so the marks' studio renders stay sharp
    const dr = Math.max(1, Math.min(3, (devicePixelRatio || 1) * hudZoom()));
    if (cv.width !== Math.round(W * dr) || cv.height !== Math.round(H * dr)) { cv.width = Math.round(W * dr); cv.height = Math.round(H * dr); }
    const c = this.c; c.setTransform(dr, 0, 0, dr, 0, 0); c.imageSmoothingEnabled = false;
    // beyond the survey: dark slate drafting film with a faint grid and grain
    if (!this.voidPat) { const v = new Px(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) v.set(x, y, x === 0 || y === 0 ? 0x1d2432 : ((x * 7 + y * 13) % 17 === 0) ? 0x1a202c : 0x12161e); this.voidPat = c.createPattern(v.canvas(), 'repeat'); }
    c.save(); c.scale(2, 2); c.fillStyle = this.voidPat!; c.fillRect(0, 0, W / 2, H / 2); c.restore();
    // whole-pixel zoom while settled, smooth while it eases
    const zs = this.zoom.settled ? Math.round(this.zoom.x) : this.zoom.x;
    const ox = Math.round(W / 2 - this.pan.x * zs), oy = Math.round(H / 2 - this.pan.y * zs), S = R.N * 2;
    c.drawImage(this.baseCv!, ox, oy, S * zs, S * zs);
    if (this.layers.fog && this.fogCv) c.drawImage(this.fogCv, ox, oy, S * zs, S * zs);
    // a faint survey grid every 16 m with metre numbers on the edge
    c.fillStyle = 'rgba(8,9,12,0.18)';
    for (let m = 0; m <= R.N; m += 16) { const x = ox + m * 2 * zs, y = oy + m * 2 * zs; c.fillRect(Math.round(x), oy, 1, S * zs); c.fillRect(ox, Math.round(y), S * zs, 1); }
    const P2 = (x: number, z: number): [number, number] => [Math.round(ox + x * 2 * zs), Math.round(oy + z * 2 * zs)];
    const marks: { x: number; y: number; r: number; name: string; key: string }[] = [];
    const seen = (x: number, z: number) => !g.vision?.seen || !this.layers.fog || g.vision.seen[Math.max(0, Math.min(R.N - 1, Math.floor(z))) * R.N + Math.max(0, Math.min(R.N - 1, Math.floor(x)))] > 0;
    const glyph = (kind: MarkKind, x: number, y: number, key: string, name: string, big = false) => {
      // the mark rendered from its 3D model at the map's own resolution (bigger while hot)
      const hot = this.hot === key, sz = hot || big ? 36 : 26, cvg = hudIconBitmap(kind, Math.round(sz * dr));
      const bob = hot ? Math.round(Math.sin(this.t * 6) * 2) - 4 : 0;
      c.fillStyle = 'rgba(5,6,8,0.45)'; c.fillRect(x - Math.round(sz * 0.3), y + Math.round(sz * 0.4), Math.round(sz * 0.6), 3);
      if (cvg) { c.imageSmoothingEnabled = true; c.drawImage(cvg, x - Math.round(sz / 2), y - Math.round(sz / 2) + bob, sz, sz); c.imageSmoothingEnabled = false; }
      marks.push({ x, y, r: Math.max(10, sz * 0.5), name, key });
    };
    if (this.layers.marks) for (const m of this.base!.marks) { if (m.kind === 'peak' || !seen(m.x, m.z)) continue; const [x, y] = P2(m.x, m.z); glyph(m.kind, x, y, m.key, m.name); }
    if (this.layers.marks) for (const m of this.base!.marks) if (m.kind === 'peak' && seen(m.x, m.z)) { const [x, y] = P2(m.x, m.z); marks.push({ x, y: y - 8, r: 14, name: m.name, key: m.key }); }
    // landmark names written on the map (Alagard, inked), when there is room for them
    if (this.layers.marks && zs >= 3 && bitIsReady()) {
      // names beside their marks (right, else left, above, below), never over another name: seams lie in clusters, so
      // a name that finds no clear place is left to the tooltip; the same name close by (one seam's two ends) once
      c.imageSmoothingEnabled = false;
      const boxes: [number, number, number, number][] = [], said: [string, number, number][] = [];
      for (const m of this.base!.marks) {
        if (!seen(m.x, m.z) || (m.kind === 'peak' && !m.big)) continue;
        const [x, y] = P2(m.x, m.z); if (x < -40 || y < -20 || x > W + 40 || y > H + 20) continue;
        if (said.some(([n, a2, b2]) => n === m.name && Math.hypot(a2 - x, b2 - y) < 90)) continue;
        const tw = bitMeasure(m.name), th = 18;
        const free = (tx: number, ty: number) => !boxes.some(([a2, b2, w2, h2]) => tx < a2 + w2 + 4 && tx + tw + 4 > a2 && ty < b2 + h2 && ty + th > b2);
        const pick = ([[x + 14, y - 9], [x - 14 - tw, y - 9], [x - tw / 2, y - 30], [x - tw / 2, y + 12]] as [number, number][]).find(([tx, ty]) => free(tx, ty));
        if (!pick) continue;
        boxes.push([pick[0], pick[1], tw, th]); said.push([m.name, x, y]);
        bitText(c, m.name, Math.round(pick[0]), Math.round(pick[1]), { color: m.kind === 'danger' ? '#ff9a7a' : m.kind === 'ore' || m.kind === 'crystal' ? '#ffd98a' : '#efe4c4' });
      }
    }
    { let seenN = 0, all = 0; const sv = g.vision?.seen; if (sv) { for (let i = 0; i < sv.length; i += 7) { all++; if (sv[i] > 0) seenN++; } } this.legRows.size?.set(`${R.N} x ${R.N} m`); this.legRows.seen?.set(sv ? `${Math.round((seenN / Math.max(1, all)) * 100)} %` : 'all'); this.legRows.marks?.set(this.base!.marks.filter((m) => seen(m.x, m.z)).length); this.legRows.zoom?.set(`${zs.toFixed(zs % 1 ? 1 : 0)}x · 16 m grid`); }
    // the control ring and the camera's view
    const col = g.colony;
    if (col?.pod) { const [x, y] = P2(col.pod.x, col.pod.z); ring(c, x, y, (col.controlRadius ?? 30) * 2 * zs, P.ruby[4], 2); }
    const q = viewQuad(g); if (q) { c.strokeStyle = hex(P.snow[5]); c.lineWidth = 2; c.setLineDash([6, 4]); c.beginPath(); q.forEach(([x, z], i) => { const [X, Y] = P2(x, z); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.closePath(); c.stroke(); c.setLineDash([]); }
    if (this.layers.units) for (const d of dotsOf(g)) { const [x, y] = P2(d.x, d.z); glyph(d.kind, x, y, d.key, d.name, d.kind === 'pod'); }
    // the pod's sonar ring
    if (col?.pod) { const [x, y] = P2(col.pod.x, col.pod.z), k = (this.t % 2) / 2; c.strokeStyle = `rgba(255,240,200,${0.6 * (1 - k)})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 10 + k * 50, 0, Math.PI * 2); c.stroke(); }
    // the compass rose and the scale bar
    const cr = hudIconBitmap('compass', Math.round(64 * dr)); if (cr) { c.imageSmoothingEnabled = true; c.drawImage(cr, W - 84, H - 84, 64, 64); c.imageSmoothingEnabled = false; }
    const bar = 16 * 2 * zs; c.fillStyle = hex(INK); c.fillRect(20, H - 30, bar + 4, 10); c.fillStyle = hex(P.bone[5]); c.fillRect(22, H - 28, bar / 2, 6); c.fillStyle = hex(P.steel[2]); c.fillRect(22 + bar / 2, H - 28, bar / 2, 6);
    // hover: the nearest mark grows, its name floats over it
    let best: (typeof marks)[0] | null = null, bd = 1e9;
    const hv = this.hover;
    if (hv && !this.drag?.moved) for (const m of marks) { const d = Math.hypot(m.x - hv.x, m.y - hv.y); if (d < m.r + 6 && d < bd) { bd = d; best = m; } }
    const was = this.hot; this.hot = best?.key ?? '';
    if (this.hot !== was) { this.dirty = true; if (best) uiSfx('hover', 0.4); }
    if (best) { const r = this.cv.getBoundingClientRect(), lm = this.base!.marks.find((m) => m.key === best!.key), dt = dotsOf(g).find((d) => d.key === best!.key), kind = (lm?.kind ?? dt?.kind) as MarkKind | undefined, inf = kind ? KIND_INFO[kind] : undefined, pod = g.colony?.pod, wx = lm?.x ?? dt?.x, wz = lm?.z ?? dt?.z; const dist = pod && wx !== undefined && wz !== undefined ? Math.round(Math.hypot(wx - pod.x, wz - pod.z)) : null; showTip({ title: best.name, sub: inf ? inf[0] : undefined, desc: inf ? inf[1][0].toUpperCase() + inf[1].slice(1) + '.' : undefined, rows: dist !== null ? [['From the pod', dist, 'm']] : undefined, hint: [['RIGHT CLICK', 'send units here']] }, { x: r.left + best.x, y: r.top + best.y });; }
    else hideTip();
    this.cv.style.cursor = this.drag?.moved ? 'grabbing' : best ? 'pointer' : 'crosshair';
    this.scaleLabel(bar);
  }
  private sl: HTMLDivElement | null = null;
  private scaleLabel(bar: number) { if (!this.sl) { this.sl = document.createElement('div'); this.sl.className = 'k7-t16 h7-map-scale'; this.cv.parentElement!.append(this.sl); } this.sl.textContent = '16 M'; this.sl.style.left = Math.round(36 + bar) + 'px'; }
}

const glyphCv = new WeakMap<Px, HTMLCanvasElement>();
function glyphCanvas(p: Px) { let c = glyphCv.get(p); if (!c) { c = p.canvas(); glyphCv.set(p, c); } return c; }
function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: number, w = 1) {
  const n = Math.max(24, Math.round(r * 0.8));
  c.fillStyle = hex(col);
  for (let i = 0; i < n; i++) { if ((i >> 1) % 2) continue; const a = (i / n) * Math.PI * 2; c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), w, w); }
}
/** brass corner plates on a bezel (painted into a plate) */
function brassCorners(p: Px, w: number, h: number, s = 12) {
  for (const [cx, cy, fx, fy] of [[0, 0, 1, 1], [w - 1, 0, -1, 1], [0, h - 1, 1, -1], [w - 1, h - 1, -1, -1]]) {
    for (let j = 0; j < s; j++) for (let i = 0; i < s - j; i++) { const x = cx + i * fx, y = cy + j * fy; if (i + j < 3) continue; const edge = i + j >= s - 2 || i === 3 - j || j === 0 || i === 0; p.set(x, y, edge ? INK : (i + j) < 6 ? P.brass[5] : P.brass[(i * 3 + j * 7) % 5 === 0 ? 2 : 4]); }
    const rx = cx + 5 * fx, ry = cy + 5 * fy; p.set(rx, ry, P.brass[5]); p.set(rx + fx, ry, P.brass[2]); p.set(rx, ry + fy, P.brass[2]);
  }
}
const _v = new THREE.Vector3();
/** the four ground corners of the camera's view (world x, z), or null */
function viewQuad(g: G): [number, number][] | null {
  const cam = g.cam; if (!cam?.ray) return null;
  const out: [number, number][] = [];
  for (const [sx, sy] of [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]]) {
    const rc = cam.ray(sx, sy), o = rc.ray.origin, d = rc.ray.direction, h = g.colony?.pod?.y ?? 0;
    const t = d.y > -0.02 ? 160 : Math.min(220, (h - o.y) / d.y);
    _v.copy(o).addScaledVector(d, t); out.push([_v.x, _v.z]);
  }
  return out;
}
function order(g: G, x: number, z: number) {
  if (g.troops?.orderAt?.(x, z)) { uiSfx('confirm', 0.5); return; } // v7: the troops' selection goes there
  const s = g.colony?.sel; if (!s) return;
  if (s.kind === 'drone') { s.ref.order = { k: 'move', x, z }; s.ref.docked = false; uiSfx('confirm', 0.5); }
  else if (s.kind === 'crew' && s.ref.alive) { s.ref.order({ k: 'move', x, z }); uiSfx('confirm', 0.5); }
}

let css = false;
function injectMapCSS() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
.h7-mini { position: fixed; right: 8px; top: 8px; z-index: 35; pointer-events: none; }
.m8-box { position: relative; padding: 0; pointer-events: none; }
.m8-row { display: flex; gap: 2px; align-items: flex-start; flex-direction: row-reverse; }
.m8-well { position: relative; flex: none; box-sizing: border-box; padding: 18px; pointer-events: auto; filter: drop-shadow(2px 3px 0 rgba(5,6,8,.5)); }
.m8-well .k7-skin { z-index: 0; }
.h7-mini-cv { position: relative; z-index: 1; display: block; cursor: crosshair; image-rendering: pixelated; }
.m9-plate { position: absolute; left: 50%; top: -4px; transform: translateX(-50%); z-index: 3; padding: 0 12px; max-width: 70%; overflow: hidden; text-overflow: ellipsis; color: #2a1c08 !important; text-shadow: 0 1px 0 rgba(255,236,170,.6) !important; font-size: 18px; line-height: 20px; isolation: isolate; pointer-events: none; }
.m9-plate .k7-skin { z-index: -1 !important; }
.m8-rail { display: flex; flex-direction: column; gap: 0; padding-top: 16px; pointer-events: auto; }
.m9-key { position: relative; width: 36px; height: 34px; border: 0; padding: 0; margin: 0; background: none; cursor: pointer; display: grid; place-items: center; }
.m9-key canvas { display: block; width: 26px; height: 26px; filter: drop-shadow(2px 2px 0 #08090c); transition: transform .2s cubic-bezier(.2,.9,.3,1.6), filter .15s; }
.m9-key:hover canvas { transform: translateY(-2px) rotate(-8deg) scale(1.1); filter: drop-shadow(2px 2px 0 #08090c) drop-shadow(0 0 5px var(--acc)); }
.m9-kt { font-size: 18px; color: var(--acc); transition: transform .2s cubic-bezier(.2,.9,.3,1.6); }
.m9-key:hover .m9-kt { color: var(--acc-top); transform: scale(1.25); }
.m8-badge { position: absolute; right: -6px; top: -6px; z-index: 3; display: none; min-width: 16px; height: 16px; padding: 0 3px; font: 11px/16px 'OW Num', monospace; font-style: normal; color: #fff4d8; text-align: center; background: #c8301e; box-shadow: 0 0 0 1px #08090c; }
.m8-badge.on { display: block; animation: k7-pulse 1.1s ease-in-out infinite; }
.m8-cap { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 4px 22px 0 58px; font-family: 'OW Num', monospace; font-size: 11px; line-height: 12px; letter-spacing: .08em; color: var(--acc); text-shadow: -1px 0 #08090c, 1px 0 #08090c, 0 -1px #08090c, 0 1px #08090c, 1px 2px #08090c; pointer-events: none; white-space: nowrap; }
.m8-cap .m9-sv { display: inline-flex; align-items: center; gap: 5px; color: #e8f0e0; }
.m8-cap .m9-bar { position: relative; width: 40px; height: 4px; background: #10161a; box-shadow: 0 0 0 1px #08090c; }
.m8-cap .m9-bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--acc-top); box-shadow: 0 0 4px var(--acc); }
.m8-cap .m9-z { color: var(--acc-top); }
.h7-map { position: fixed; inset: 0; z-index: 9300; display: none; align-items: center; justify-content: center; background: radial-gradient(ellipse at 50% 50%, rgba(6,7,9,.6), rgba(6,7,9,.92)); }
.h7-map.on { display: flex; gap: 22px; }
.h7-map-leg { width: 336px; flex: none; align-self: center; }
.h7-leg { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 8px; }
.h7-leg-r { display: flex; align-items: center; gap: 6px; min-height: 26px; }
.h7-leg-g { image-rendering: pixelated; flex: none; }
.h7-leg-r .k7-t16 { color: #e8dcb8; }
.h7-leg-x { display: flex; gap: 14px; margin-top: 4px; color: #e8dcb8; }
.h7-leg-x i { display: inline-block; width: 10px; height: 10px; margin-right: 5px; box-shadow: 0 0 0 1px #060708; }
.h7-leg-keys { display: flex; flex-wrap: wrap; row-gap: 6px; }
.h7-map-frame { position: relative; width: min(1300px, calc(94vw - 360px)); height: min(900px, 88vh); }
.h7-map-well { position: absolute !important; left: 18px; top: 48px; right: 18px; bottom: 18px; }
.h7-map-cv { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; image-rendering: pixelated; cursor: crosshair; touch-action: none; }
.h7-map-cv.grab { cursor: grabbing; }
.h7-map-rail { position: absolute !important; right: 64px; top: 7px; z-index: 3; display: flex; gap: 6px; align-items: center; }
.h7-map-rail .m8-kic { width: 20px; height: 20px; }
.h7-map-scale { position: absolute; bottom: 16px; z-index: 2; pointer-events: none; }
/* ---- V9 4.2 · the survey window: a screen in a bolted frame on a grey steel plate, push keys beside it */
.m8-box { padding: 8px 8px 8px 6px; --ind-b: 18px; }
.m8-well { padding: 18px; filter: none; --ind-fo: -9px; --ind-fb: 13px; }
.m8-well::before { content: ''; position: absolute; inset: 14px; background: #040505; box-shadow: inset 0 0 0 1px #000; }
.m9-glass { inset: 18px; }
.m9-plate { top: 0; padding: 2px 12px 1px; --ind-b: 9px; z-index: 6; color: var(--ind-ink) !important; text-shadow: none !important; font-size: 13px; line-height: 15px; white-space: nowrap; }
.m9-plate .ind-st { font-size: 13px; letter-spacing: .14em; }
.m8-rail { gap: 4px; padding-top: 18px; }
.m9-key { width: 32px; height: 32px; }
.m9-key .ind-key { position: absolute; inset: 1px; width: 30px; height: 30px; }
.m9-key canvas { position: relative; z-index: 1; width: 20px; height: 20px; filter: none; }
.m9-key:hover canvas { transform: none; filter: brightness(1.2); }
.m9-key:active canvas, .m9-key:active .m9-kt { translate: 0 1px; }
.m9-kt { position: relative; z-index: 1; font-size: 16px; line-height: 16px; color: var(--ind-paint); }
.m9-key:hover .m9-kt { color: #fff; transform: none; }
.m8-cap { margin: 2px 14px 0 46px; font-family: 'IND Stencil', monospace; font-size: 10px; letter-spacing: .12em; color: var(--ind-paint); text-shadow: 0 1px 0 rgba(0,0,0,.75); }
.m8-cap .m9-sv { color: var(--ind-paint); }
.m8-cap .m9-bar { background: #0b0d0d; box-shadow: inset 0 1px 1px #000, 0 1px 0 rgba(255,255,255,.12); }
.m8-cap .m9-bar i { background: var(--ind-grn); box-shadow: 0 0 4px var(--ind-grn); }
.m8-cap .m9-z { color: var(--ind-yel); }
`;
  document.head.append(s);
}
export { pop };
