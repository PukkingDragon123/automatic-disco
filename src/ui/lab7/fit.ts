// THE LAB (v7, the dock's LAB slot): the fitting bench. A painted steel frame holds ONE big 3D element, the worker
// creature itself, drawn through the UI kit (toon materials, black ink outline, pixel art at art resolution) on a
// lit turntable: drag to turn it, wheel to lean in. Its body slots are hotspots on it (sensor head, collar, tool arm,
// back rig, power pack, plating, fore and hind limbs). The parts float on the tool rack beside it as outlined 3D tool
// models: drag one onto its slot on the creature and it is welded on (a spark burst, the creature bounces, the weld
// sound); click a fitted slot to strip the part off again. What it becomes shows as icon and number chips under it
// (its job, carry, speed, armour, sight, control, power). V9: the bench holds ONE of the colony's beasts (beasts/
// ranch.ts); INSTALL books the new parts (and the removals) on that beast at the Implant Table (30 s each, then 60 s
// of rest; a removed part goes to the spares shelf at +10% wear). Nothing is filed as a design. The dock's LAB slot
// opens the Splice Rig (ui/lab7/rig.ts); its FITTING BENCH key opens this bench on the rig's beast. No text slop.
import * as THREE from 'three';
import { shipCSS, div, S, clean } from '../kit3d/ui';
import { copy as copyIcon } from '../kit3d/icons3d';
import { renderIcon } from '../../tools/models/icon';
import { mCrate } from '../kit/models';
import { panel, pkey, slot, meter, section, para, kv, status, bindTip, showTip, hideTip, frame, keyHint, type Panel as KPanel, type PKey, type Slot as KSlot, type Status } from '../kit/panel';
import { setMxRes, mxRes } from '../kit/machine';
import { hudIconBitmap } from '../hud7/icons3d';
import { itemIcon } from '../../factory/items';
import { KitView, type KView } from '../kit3d/kitview';
import { plate, strip } from '../kit/mat';
import { Px, P, INK, hex, bevel, rivet, screw, mixHex, glassWell } from '../kit/px';
import { libColor } from '../kit/libmat';
import { bitText, bitReady } from '../kit/bitfont';
import { uiSfx } from '../kit/sound';
import { onFrame, tween, ease, pop, burst, floatUp, Spring, shake, placeDust, squash } from '../kit/juice';
import { ModelView, toon, fitRoot, uiRes } from '../kit/model3d';
import { toonify } from '../kit/models';
import { floatIcon } from '../kit/floatIcon';
import { dockHotkey } from '../hud7/dock';
import { buildSpeciesModel, type SpeciesModel } from '../../life/creatureMesh';
import type { Design } from '../../life/design';
import { CYBER, CYBER_PARTS, SLOT_NAME, SLOT_DESC, slotsFor, fitPart, unfitPart, fitCost, type Slot, type CyberPart } from '../../life/cyber/catalog';
import { ITEMS } from '../../factory/items';
import { workerProfile, type WorkerProfile } from '../../life/cyber/roles';
import { isAnatomy } from '../../life/titans/builders';
import { beastDesign } from '../../life/bestiary';
import { loadPart } from '../labBay';
import { have, pay } from '../../research/util';

export interface LabFitOpts { close?: (after: () => void) => Promise<void> | void; base?: Design; /** the ranch beast on the bench (its id) */ beast?: number }
/** the ranch as the bench reads it (beasts/ranch.ts) */
interface RanchLike { all(): { id: number; name: string; implants: { id: string }[] }[]; byId(id: number): unknown; operate(id: number, part: string, kind: 'install' | 'remove'): string | null; partBill(part: string): Record<string, number>; canPay(b: Record<string, number>): boolean }
const ranchOf = (g: any): RanchLike | null => g?.beasts ?? null;
const SLOT_ICON: Record<Slot, string> = { head: 'lens', collar: 'brain', tool: 'drill', back: 'crate', power: 'battery', armour: 'shield', fore: 'claw', hind: 'muscle' };
const ROLE_ICON: Record<string, string> = { hauler: 'crate', miner: 'pick', farmer: 'wheat', builder: 'wrench', operator: 'gear', guard: 'shield', scout: 'telescope' };
const ROLE_TEXT: Record<string, string> = {
  hauler: 'carries goods between stores, building sites and machines', miner: 'digs ore, stone and soil out of the deposits', farmer: 'sows, waters and harvests the fields',
  builder: 'builds and repairs structures and machines', operator: 'runs the machines: feeds them and works their controls', guard: 'stands watch and fights off threats', scout: 'ranges out ahead, spots and surveys',
};
const SKILL_NAME: Record<string, string> = { haul: 'Hauling', dig: 'Digging', farm: 'Farming', build: 'Building', operate: 'Operating', guard: 'Guarding', scout: 'Scouting' };
const SLOT_SHORT: Record<Slot, string> = { head: 'Sensor head', collar: 'Control collar', tool: 'Tool arm', back: 'Back rig', power: 'Power pack', armour: 'Plating', fore: 'Forelimbs', hind: 'Hind limbs' };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const cloneD = (d: Design): Design => JSON.parse(JSON.stringify(d));

/** the creature as a kit 3D element: its rest-pose geometry with its own painted page, outlined by the kit */
class Specimen {
  readonly group = new THREE.Group();
  model: SpeciesModel; mesh: THREE.Mesh; private geo: THREE.BufferGeometry;
  private tex = new Map<string, THREE.Texture>();
  /** slot anchors (creature space) and outward normals, from the rig and the body's own surface */
  anchors = new Map<Slot, { p: THREE.Vector3; n: THREE.Vector3 }>();
  ready = false;
  constructor(readonly d: Design) {
    this.model = buildSpeciesModel(d);
    this.geo = this.model.geo;
    this.mesh = new THREE.Mesh(this.geo, this.mat()); this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.ready = !(this.model as unknown as { live?: unknown }).live || !!(this.model as unknown as { ready?: boolean }).ready;
    this.findAnchors();
  }
  private raw(t: THREE.Texture) { let c = this.tex.get(t.uuid); if (!c) { c = t.clone(); c.colorSpace = THREE.NoColorSpace; c.magFilter = THREE.NearestFilter; c.needsUpdate = true; this.tex.set(t.uuid, c); } return c; }
  private mat() { return toon({ map: this.raw(this.model.tex), side: THREE.DoubleSide, rim: 0.18, gloss: 0.25 }); }
  /** the full model landed (anatomy builds off the main thread): swap it in */
  poll(): boolean {
    const up = (this.model as unknown as { ready?: boolean }).ready;
    if (this.model.geo !== this.geo) { this.geo = this.model.geo; this.mesh.geometry = this.geo; this.mesh.material = this.mat(); this.findAnchors(); this.ready = true; return true; }
    if (up && !this.ready) { this.ready = true; return true; }
    return false;
  }
  private findAnchors() {
    const rig = this.model.rig, rw = this.model.restWorld, P0 = this.geo.attributes.position as THREE.BufferAttribute;
    this.geo.computeBoundingBox();
    const bb = this.geo.boundingBox!, L = Math.max(0.2, bb.max.z - bb.min.z), Hh = Math.max(0.2, bb.max.y - bb.min.y);
    const V = (i: number) => new THREE.Vector3(...rw[i]);
    // the body's top and its side half-width near a length station z
    const at = (z: number, k = 0.07) => { let top = -1e9, side = 0; const w = L * k; for (let i = 0; i < P0.count; i += 3) { if (Math.abs(P0.getZ(i) - z) > w) continue; top = Math.max(top, P0.getY(i)); side = Math.max(side, Math.abs(P0.getX(i))); } return { top: top > -1e8 ? top : bb.max.y, side: side || 0.2 }; };
    const spine = [...rig.spine].filter((i) => i >= 0 && rw[i]).sort((a, b) => rw[a][2] - rw[b][2]);
    const front = spine.length ? V(spine[spine.length - 1]) : new THREE.Vector3(0, Hh * 0.6, L * 0.25), rear = spine.length ? V(spine[0]) : new THREE.Vector3(0, Hh * 0.6, -L * 0.25);
    const mid = front.clone().lerp(rear, 0.5);
    const head = rig.head >= 0 && rw[rig.head] ? V(rig.head) : new THREE.Vector3(0, Hh * 0.8, bb.max.z - L * 0.1);
    const neck = rig.neck.length ? V(rig.neck[Math.floor(rig.neck.length / 2)]) : head.clone().lerp(front, 0.5);
    const set = (s: Slot, p: THREE.Vector3, n: THREE.Vector3) => this.anchors.set(s, { p, n: n.normalize() });
    this.anchors.clear();
    set('head', head.clone().add(new THREE.Vector3(0, Hh * 0.12, L * 0.03)), new THREE.Vector3(0, 1, 0.6));
    set('collar', neck.clone().add(new THREE.Vector3(0, Hh * 0.06, 0)), new THREE.Vector3(0, 0.6, 0.6));
    const sm = at(mid.z), sf = at(front.z), sr = at(rear.z);
    set('back', new THREE.Vector3(0, sm.top + Hh * 0.04, mid.z), new THREE.Vector3(0, 1, 0));
    set('power', new THREE.Vector3(0, sr.top + Hh * 0.03, rear.z + (mid.z - rear.z) * 0.15), new THREE.Vector3(0, 1, -0.5));
    set('armour', new THREE.Vector3(sm.side, mid.y, mid.z), new THREE.Vector3(1, 0.2, 0));
    set('tool', new THREE.Vector3(sf.side * 0.9, sf.top - Hh * 0.05, front.z), new THREE.Vector3(1, 0.6, 0.3));
    const leg = (kind: 'fore' | 'hind') => { const l = rig.legs.find((x) => x.kind === kind && x.side > 0) ?? rig.legs.find((x) => x.kind === kind); if (!l || !l.bones.length) return null; return V(l.bones[Math.min(l.bones.length - 1, 1)]); };
    const fl = leg('fore'), hl = leg('hind');
    if (fl) set('fore', fl.setX(Math.abs(fl.x) + 0.02), new THREE.Vector3(1, 0, 0.3));
    if (hl) set('hind', hl.setX(Math.abs(hl.x) + 0.02), new THREE.Vector3(1, 0, -0.3));
  }
  dispose() { for (const t of this.tex.values()) t.dispose(); }
}

/** a part's floating model: the lowpix-built part (redrawn with the kit's toon and outline), else a machined stand-in */
function partModel(id: string): () => Promise<THREE.Object3D | null> {
  return async () => {
    const m = await loadPart(id).catch(() => null);
    if (m) { const c = m.clone(true); toonify(c); return c; }
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), toon({ color: 0x9aa0a6, metal: 0.8 })); g.add(b);
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10), toon({ color: 0xd8a040, metal: 0.6 })); c2.rotation.z = Math.PI / 2; c2.position.y = 0.3; g.add(c2);
    return g;
  };
}

export class LabFit {
  static current: LabFit | null = null;
  readonly el: HTMLDivElement;
  private worker: KPanel; private bench: KPanel; private rack: KPanel;
  private cv: HTMLCanvasElement; private ov: HTMLCanvasElement; private oc: CanvasRenderingContext2D;
  private sockets = new Map<Slot, { sl: KSlot; lb: HTMLDivElement }>();
  private stat!: Status; private info: HTMLDivElement; private fileKey: PKey | null = null; private billEl: HTMLDivElement | null = null;
  private bases: Design[] = []; private bi = 0;
  /** the ranch beast each base is (-1: a species on the bench for a look) */
  private ids: number[] = [];
  private d!: Design; private start!: Design;
  private spec: Specimen | null = null; private prevSpec: Specimen | null = null; private kv: KitView | null = null;
  private ghost: THREE.Object3D | null = null; private ghostSlot: Slot | null = null;
  private yaw = new Spring(2.6, { k: 30, d: 9 }); private pitch = new Spring(0.3, { k: 30, d: 9 }); private zoom = new Spring(0.7, { k: 60, d: 10 }); private sq = new Spring(0, { k: 260, d: 12 }); private base = 1.0;
  private cells: { id: string; sl: KSlot; el: HTMLDivElement }[] = [];
  private drag: { id: string; v: ModelView; el: HTMLDivElement } | null = null;
  private turn: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
  private hotSlot: Slot | null = null; private wantSlot: Slot | null = null;
  private flashes: { x: number; y: number; t: number }[] = [];
  private prof: WorkerProfile | null = null; private lastStats: number[] | null = null;
  private off: (() => void)[] = []; private closing = false; private wasPaused = false; private t = 0; private dirty = true; private acc = 0;
  private cw = 0; private ch = 0;
  // SCREENS v8: a header bar (title, breadcrumb, the worker being fitted, counts, close), whole-step UI zoom (2 at
  // 2560 x 1440) so Alagard stays crisp, a turntable under the creature, labels that never overlap or leave the bench,
  // part costs on the rack, the FILE key in the worker panel's foot
  private Z = 1; private LW = 0; private LH = 0; private prevRes = 1;
  private hd!: HTMLDivElement; private hdWho!: HTMLSpanElement; private hdFit!: HTMLSpanElement; private hdFiled!: HTMLSpanElement;
  private floor: HTMLCanvasElement; private infoFoot!: HTMLDivElement;
  private get SZ() { return S * this.Z; }
  constructor(readonly game: any, readonly o: LabFitOpts = {}) {
    LabFit.current = this; (window as unknown as { __lab7?: LabFit }).__lab7 = this;
    shipCSS(); labCSS();
    this.el = div('s7 lf8'); div('s7-veil', this.el);
    this.prevRes = mxRes(); this.zoomUi();
    this.buildHeader();
    this.worker = panel({ title: 'WORKER', tone: 'gun', lamps: ['green', 'amber'], knobs: 1 });
    this.bench = panel({ title: 'FITTING BENCH', tone: 'gun', serial: 'LAB-2', lamps: ['green', 'amber', 'red'], stencil: 'DRAG A PART ONTO ITS SOCKET', handles: true });
    this.rack = panel({ title: 'PARTS RACK', tone: 'olive', lamps: ['amber'], toggles: 2 });
    for (const p of [this.worker, this.bench, this.rack]) { p.el.style.position = 'absolute'; this.el.append(p.el); p.body.style.height = '100%'; }
    const bb = this.bench.body; bb.style.overflow = 'hidden';
    this.floor = document.createElement('canvas'); this.floor.className = 's7-abs lf8-floor'; bb.append(this.floor);
    this.cv = document.createElement('canvas'); this.cv.className = 's7-abs s7-mini'; bb.append(this.cv);
    this.ov = document.createElement('canvas'); this.ov.className = 's7-abs s7-ov'; bb.append(this.ov); this.oc = this.ov.getContext('2d')!;
    for (const c of [this.cv, this.ov]) c.style.imageRendering = 'pixelated';
    const wb = this.worker.body; wb.style.display = 'flex'; wb.style.flexDirection = 'column';
    this.info = div('lf8-scroll', wb);
    this.infoFoot = div('lf8-foot', wb);
    document.body.append(this.el);
    if (game) { this.wasPaused = !!game.paused; game.paused = true; }
    this.bases = this.candidates();
    if (o.beast !== undefined) { const i = this.ids.indexOf(o.beast); if (i >= 0) this.bi = i; }
    this.d = cloneD(o.base ?? this.bases[this.bi]); this.start = cloneD(this.d);
    this.layout();
    this.buildSpecimen(true);
    this.buildRack();
    this.bindInput();
    this.off.push(onFrame((dt) => { if (!this.el.isConnected) return false; this.frame(dt); return true; }) as unknown as () => void);
    addEventListener('keydown', this.onKey, true); addEventListener('resize', this.onResize);
    this.off.push(() => { removeEventListener('keydown', this.onKey, true); removeEventListener('resize', this.onResize); hideTip(); });
    game?.emit?.('screen-open', { id: 'lab' });
  }
  /** the colony's beasts (tame first), as their designs with their fitted parts; no beasts yet: two species to look at */
  private candidates(): Design[] {
    const R = ranchOf(this.game), out: Design[] = [];
    this.ids = [];
    if (R) for (const b of R.all()) {
      try { const d = (R as unknown as { designOf?(b: unknown): Design }).designOf?.(b); if (d && isAnatomy(d)) { d.name = b.name; out.push(d); this.ids.push(b.id); } } catch { /* skip */ }
    }
    if (!out.length) { out.push(beastDesign('knuckler', 7), beastDesign('woolpuff', 3)); this.ids.push(-1, -1); }
    return out.slice(0, 24);
  }
  /** the beast on the bench (null: a species shown for a look) */
  private beastId() { const id = this.ids[this.bi]; return id !== undefined && id >= 0 ? id : null; }
  private removedParts() { const now = new Set(this.d.fit ?? []); return (this.start.fit ?? []).filter((id) => !now.has(id)); }
  private enter() {
    [this.worker.el, this.bench.el, this.rack.el].forEach((e, i) => { e.style.transform = `translateY(${innerHeight}px)`; void tween(560 + i * 100, (k) => { e.style.transform = `translateY(${Math.round((1 - k) * 220)}px)`; }, ease.outBack).then(() => { e.style.transform = ''; }); });
    uiSfx('swishIn', 0.6); setTimeout(() => uiSfx('metalClose', 0.45), 400);
    this.yaw.target = this.base; this.zoom.target = 1;
  }
  async ready() {
    const t0 = performance.now();
    while (this.spec && !this.spec.ready && performance.now() - t0 < 5000) { await new Promise((r) => setTimeout(r, 120)); if (this.spec.poll()) { this.kv = this.viewOf(this.spec); this.dirty = true; } }
    this.enter();
  }

  // ---------------------------------------------------------------- layout
  private onResize = () => { this.zoomUi(); this.layout(); this.paintInfo(); this.dirty = true; };
  /** whole-step UI zoom (Alagard on its pixel grid): 1 up to 1920 x 1080, 2 at 2560 x 1440; the kit's boxes drawn at it */
  private zoomUi() {
    this.Z = innerWidth >= 2400 && innerHeight >= 1300 ? 2 : 1; this.LW = Math.floor(innerWidth / this.Z); this.LH = Math.floor(innerHeight / this.Z);
    Object.assign(this.el.style, { zoom: String(this.Z), width: this.LW + 'px', height: this.LH + 'px', right: 'auto', bottom: 'auto' });
    setMxRes(Math.max(1, (devicePixelRatio || 1) * this.Z));
    this.mk = Math.min(4, S * (devicePixelRatio || 1) * this.Z);
  }
  private buildHeader() {
    const hd = this.hd = div('lf8-hd', this.el);
    const ti = div('lf8-ti', hd); const t = document.createElement('span'); t.className = 'k7-t32'; t.textContent = 'LAB'; ti.append(t);
    const cr = div('lf8-cr', ti); for (const [s, c] of [[String(this.game?.regionName ?? 'SETTLEMENT').toUpperCase(), ''], ['>', 'sep'], ['LAB', ''], ['>', 'sep'], ['FITTING BENCH', 'here']]) { const e = document.createElement('span'); e.className = 'k7-t16 ' + c; e.textContent = s; cr.append(e); }
    const chip = (label: string) => { const c = div('lf8-chip', hd); const l = document.createElement('span'); l.className = 'k7-t16 lab'; l.textContent = label; const v = document.createElement('span'); v.className = 'k7-t16 val'; c.append(l, v); frame(c, (w, h) => ({ w, h, seed: 33 + label.length, tone: 'dark', depth: 4, cut: 4, rivets: false, cornerBolts: false, guards: false }), { pad: 6 }); return v; };
    this.hdWho = chip('ON THE BENCH'); this.hdFit = chip('PARTS FITTED'); this.hdFiled = chip('BEASTS');
    const keys = div('lf8-keys', hd); keys.append(keyHint('DRAG', 'turn'), keyHint('WHEEL', 'zoom'), keyHint('< >', 'worker'));
    const close = div('lf8-close', hd); const ic = hudIconBitmap('close', Math.round(40 * Math.max(1, (devicePixelRatio || 1) * this.Z)));
    if (ic) { ic.style.width = ic.style.height = '40px'; close.append(ic); }
    const esc = document.createElement('b'); esc.className = 'k7-t16 lf8-esc'; esc.textContent = 'ESC'; close.append(esc);
    close.title = 'Close the lab (Esc)'; close.addEventListener('click', () => this.back()); close.addEventListener('pointerenter', () => uiSfx('hover', 0.5));
    frame(hd, (w, h) => ({ w, h, seed: 23, tone: 'gun', depth: 8, cut: 8, guards: true, plates: [{ x: 12, y: 8, w: Math.max(140, ti.offsetWidth + 10), h: h - 16, text: '', ground: 'brass' }], lamps: [{ x: w - 70, y: 10, r: 2.6, col: 'green', on: true }], stencils: [{ text: 'LAB-2 FITTING', x: w - 76, y: h - 6, align: 'right', tiny: true, color: 0xd8c060, alpha: 0.6 }] }), { pad: 10 });
  }
  private paintHeader() {
    if (!this.hdWho) return;
    this.hdWho.textContent = `${clean(this.d.name || 'Specimen')} (${this.bi + 1} / ${this.bases.length})`;
    this.hdFit.textContent = `${(this.d.fit ?? []).length} / ${slotsFor(this.d.plan).length}`;
    this.hdFiled.textContent = String(ranchOf(this.game)?.all().length ?? 0);
  }
  private layout() {
    const W = this.LW, H = this.LH, m = 12, hdH = 64, top = m + hdH + 10, bot = 52;
    Object.assign(this.hd.style, { left: m + 'px', top: m + 'px', width: W - m * 2 + 'px', height: hdH + 'px' });
    const lw = clamp(Math.round(W * 0.27), 330, 420), rw = clamp(Math.round(W * 0.27), 340, 500);
    const cw = W - lw - rw - m * 4, ph = H - top - bot;
    Object.assign(this.worker.el.style, { left: m + 'px', top: top + 'px', width: lw + 'px', height: ph + 'px' });
    Object.assign(this.bench.el.style, { left: m * 2 + lw + 'px', top: top + 'px', width: cw + 'px', height: ph + 'px' });
    Object.assign(this.rack.el.style, { left: m * 3 + lw + cw + 'px', top: top + 'px', width: rw + 'px', height: ph + 'px' });
    this.cw = Math.floor((cw - 32) / S); this.ch = Math.floor((ph - 64) / S);
    for (const c of [this.cv, this.ov, this.floor]) { c.width = this.cw; c.height = this.ch; c.style.left = '0'; c.style.top = '0'; c.style.width = this.cw * S + 'px'; c.style.height = this.ch * S + 'px'; c.getContext('2d')!.imageSmoothingEnabled = false; }
    // the creature renders at the screen's real resolution (the overlay and the hotspot maths stay in art px)
    this.cv.width = Math.round(this.cw * this.mk); this.cv.height = Math.round(this.ch * this.mk); this.cv.style.imageRendering = 'auto'; this.dirty = true;
  }
  /** canvas px per art px for the creature */
  private mk = uiRes(S);
  private parts(): CyberPart[] { const sl = slotsFor(this.d.plan); return CYBER_PARTS.filter((p) => sl.includes(p.slot) && (!p.plans || p.plans.includes(this.d.plan))); }
  /** the rack: every part that fits, each in a slot with its icon rendered from its model and its name under it */
  private buildRack() {
    this.cells = []; this.rack.body.replaceChildren();
    const b = this.rack.body; b.style.overflow = 'hidden auto';
    b.append(section('PARTS THAT FIT', SLOT_SHORT_PLAN(this.d.plan)), para('Drag a part onto its socket on the worker, or click it. Hover a part for what it does and costs.', { dim: true }));
    const grid = div('', b); grid.style.display = 'grid'; grid.style.gridTemplateColumns = 'repeat(3, 1fr)'; grid.style.gap = '8px 6px';
    for (const pt of this.parts()) {
      const cell = div('', grid); cell.style.display = 'flex'; cell.style.flexDirection = 'column'; cell.style.alignItems = 'center'; cell.dataset.part = pt.id;
      const sl = slot(64, { title: clean(pt.name) });
      void partIcon(pt.id, Math.round(48 * Math.min(2, Math.max(1, (devicePixelRatio || 1) * this.Z)))).then((ic) => { ic.style.width = ic.style.height = '48px'; sl.set({ icon: ic }); });
      sl.set({ state: (this.d.fit ?? []).includes(pt.id) ? 3 : 1, n: SLOT_TAG[pt.slot] });
      cell.append(sl.el);
      const nm = para(clean(pt.name)); nm.style.textAlign = 'center'; nm.style.margin = '2px 0 0'; nm.style.fontSize = '16px'; cell.append(nm);
      // its cost under its name: item icons and counts, red where the stores are short (SCREENS v8)
      const cost = div('lf8-cost', cell);
      for (const [it, n] of Object.entries(pt.cost)) {
        if (!(n > 0)) continue;
        const short = !!this.game && have(this.game, it) < n, c = div('lf8-cc' + (short ? ' no' : ''), cost);
        const im = new Image(); im.src = itemIcon(it, 32); im.width = im.height = 18; im.style.imageRendering = 'pixelated'; c.append(im);
        const t = document.createElement('span'); t.className = 'k7-t16'; t.textContent = String(n); c.append(t);
      }
      bindTip(sl.el, () => this.partTip(pt));
      sl.el.addEventListener('pointerenter', () => { this.wantSlot = pt.slot; this.dirty = true; });
      sl.el.addEventListener('pointerleave', () => { if (!this.drag) { this.wantSlot = null; this.dirty = true; } });
      sl.el.addEventListener('pointerdown', (e) => this.grab(e, pt.id, sl.el));
      this.cells.push({ id: pt.id, sl, el: cell });
    }
  }
  private markFitted() { for (const c of this.cells) c.sl.set({ state: (this.d.fit ?? []).includes(c.id) ? 3 : 1 }); }
  private partTip(pt: CyberPart) {
    const cur = this.prof ?? workerProfile(this.d), next = workerProfile({ ...this.d, fit: fitPart(this.d.fit, pt.id) });
    const rows: [string, string | number, string?][] = [];
    for (const [it, n] of Object.entries(pt.cost)) if (n > 0) rows.push([clean(ITEMS[it]?.name ?? it), `${this.game ? have(this.game, it) : '--'} / ${n}`]);
    const ch: string[] = [];
    const dl = (name: string, a: number, b: number, unit: string, f = 0) => { const dd = b - a; if (Math.abs(dd) >= 0.05) ch.push(`${name} ${dd > 0 ? '+' : ''}${dd.toFixed(f)}${unit}`); };
    dl('Carry', cur.carry, next.carry, ' units'); dl('Speed', cur.speed, next.speed, ' m/s', 1); dl('Armour', cur.armour * 100, next.armour * 100, '%'); dl('Sight', cur.sight, next.sight, ' m'); dl('Control', cur.control * 100, next.control * 100, '%'); dl('Power', cur.needs.power, next.needs.power, '/min', 1);
    const short = this.game && Object.entries(pt.cost).some(([it, n]) => have(this.game, it) < n);
    return { title: clean(pt.name), sub: `${SLOT_SHORT[pt.slot]} socket`, desc: clean(pt.desc) + (ch.length ? ` Changes: ${ch.join(', ')}.` : '') + (next.role !== cur.role ? ` Makes it a ${next.roleName}.` : ''), rows, status: [short ? 'The stores are short of parts for it.' : 'Drag it onto its socket.', short ? 'warn' : 'info'] as [string, 'warn' | 'info'] };
  }

  // ---------------------------------------------------------------- the creature
  private buildSpecimen(first = false) {
    const keep = this.spec;
    let s: Specimen;
    try { s = new Specimen(this.d); } catch (e) { console.error('lab specimen', e); return; }
    if (!first && keep && !s.ready) { this.prevSpec?.dispose(); this.prevSpec = s; return; }
    this.setSpec(s);
  }
  private setSpec(s: Specimen) {
    this.spec?.dispose(); this.spec = s; this.prevSpec = null;
    if (this.ghost) { this.ghost.removeFromParent(); this.ghost = null; this.ghostSlot = null; }
    this.kv = this.viewOf(s);
    this.prof = workerProfile(this.d); this.paintInfo();
    this.paintHeader();
    this.dirty = true;
  }
  private viewOf(s: Specimen) { s.group.removeFromParent(); s.group.position.set(0, 0, 0); s.group.rotation.set(0, 0, 0); s.group.updateMatrixWorld(true); return new KitView(s.group, { ink: 2, edge: 0.05, rimK: 1, shadow: [3, 4, 0.45] }); }
  private get view(): KView { return { w: this.cw, h: this.ch, yaw: this.yaw.x, pitch: this.pitch.x, zoom: this.zoom.x * 1.2, lift: 0.04 }; }
  private slotPts(): { s: Slot; x: number; y: number; fitted: string | null; facing: boolean }[] {
    if (!this.spec || !this.kv) return [];
    const v = this.view, side = -Math.sin(v.yaw) >= 0 ? 1 : -1, out: { s: Slot; x: number; y: number; fitted: string | null; facing: boolean }[] = [];
    for (const s of slotsFor(this.d.plan)) {
      const a = this.spec.anchors.get(s); if (!a) continue;
      const p = a.p.clone(), n = a.n.clone(); if (Math.abs(p.x) > 1e-3) { p.x = Math.abs(p.x) * side; n.x = Math.abs(n.x) * side; }
      const [x, y, f] = this.kv.project(p, v, n);
      out.push({ s, x, y, fitted: (this.d.fit ?? []).find((id) => CYBER[id]?.slot === s) ?? null, facing: f });
    }
    return out;
  }
  slotScreen(s: Slot): [number, number] | null { const p = this.slotPts().find((q) => q.s === s); if (!p) return null; const c = this.cv.getBoundingClientRect(); return [Math.round(c.left + p.x * this.SZ), Math.round(c.top + p.y * this.SZ)]; }
  /** the worker housing: the job explained, its numbers with units, its skills, its upkeep, what to do next, FILE */
  private paintInfo() {
    const p = this.prof; if (!p) return;
    const prev = this.lastStats, b = this.info; b.replaceChildren();
    const nav = div('s7-row-top', b);
    const prevK = pkey('<', () => this.cycle(-1), { w: 40, tone: 'cream', lamp: false, sound: 'tab' }), nextK = pkey('>', () => this.cycle(1), { w: 40, tone: 'cream', lamp: false, sound: 'tab' });
    const nm = para(clean(this.d.name || 'Specimen')); nm.style.flex = '1'; nm.style.textAlign = 'center'; nm.style.color = '#ffe39a'; nm.style.margin = '0';
    nav.append(prevK, nm, nextK);
    b.append(section('ITS JOB', p.roleName), para(`It ${ROLE_TEXT[p.role] ?? 'works'}.`));
    b.append(section('NUMBERS'));
    const vals: [string, number, string, number, string?][] = [
      ['Carry', Math.round(p.carry), 'units', p.carry, 'How much it hauls at once.'], ['Speed', +p.speed.toFixed(1), 'm/s', p.speed, 'Walking speed with its load.'],
      ['Armour', Math.round(p.armour * 100), '%', p.armour * 100], ['Sight', Math.round(p.sight), 'm', p.sight], ['Control', Math.round(p.control * 100), '%', p.control * 100, 'Obedience: a collar keeps it on task.'],
      ['Power', p.needs.power < 0 ? 0 : +p.needs.power.toFixed(1), p.needs.power < 0 ? 'own cell' : 'per min', p.needs.power],
    ];
    const kvs = vals.map(([k, v, u, , t]) => { const e = kv(k, p.needs.power < 0 && k === 'Power' ? 'own cell' : v, { unit: k === 'Power' && p.needs.power < 0 ? undefined : u, title: t }); b.append(e.el); return e; });
    b.append(section('BEST AT'));
    const top = (Object.entries(p.skills) as [string, number][]).sort((a, c) => c[1] - a[1]).slice(0, 3);
    for (const [k, n] of top) b.append(meter((SKILL_NAME[k] ?? k).toUpperCase(), n / 10, { w: 140, segs: 10, col: 'green', value: `${Math.round(n)}/10` }).el);
    b.append(section('UPKEEP'), kv('Food', p.needs.food.toFixed(1), { unit: 'biomass/min' }).el, kv('Works then rests', `${Math.round(p.needs.work)} / ${Math.round(p.needs.rest)}`, { unit: 'min' }).el, kv('Part wear', (p.needs.maint * 100).toFixed(0), { unit: '%/h' }).el);
    // the new parts' bill: each item with what the stores hold (SCREENS v8)
    this.billEl = div('lf8-bill'); b.append(section('NEW PARTS BILL'), this.billEl);
    this.stat = status('', 'info'); this.infoFoot.replaceChildren(this.stat.el);
    this.paintStatus();
    if (prev) vals.forEach(([, , , n], i) => { const dd = n - prev[i]; if (Math.abs(dd) > 0.05) setTimeout(() => { const r = kvs[i].el.getBoundingClientRect(); floatUp(r.right - 30, r.top - 4, (dd > 0 ? '+' : '') + (Math.abs(dd) < 3 ? dd.toFixed(1) : Math.round(dd)), { color: dd > 0 ? '#b8f0a0' : '#ffa090', size: 16 }); pop(kvs[i].el, 0.6); }, 60 + i * 50); });
    this.lastStats = vals.map((v) => v[3]);
  }
  private paintStatus() {
    const np = this.newParts(), bl = this.bill(), short = this.game ? Object.entries(bl).filter(([k, n]) => have(this.game, k) < n) : [];
    const n = Object.values(bl).reduce((a, x) => a + x, 0);
    if (!np.length) this.stat.set('Drag a part from the rack onto its socket. Click a fitted socket to take the part off.', 'info');
    else if (short.length) this.stat.set(`Short of ${short.map(([k, x]) => `${x - have(this.game, k)} ${clean(ITEMS[k]?.name ?? k)}`).join(', ')}: the stores cannot pay for the new parts yet.`, 'warn');
    else if (this.beastId() === null) this.stat.set('No beast of yours on the bench: catch one with a Cage Trap first.', 'warn');
    else this.stat.set(`${np.length} new part${np.length > 1 ? 's' : ''}: INSTALL books ${clean(this.d.name)} on the Implant Table (30 s each, 60 s rest) and pays ${n} items.`, 'ok');
    // the bill, item by item
    if (this.billEl) {
      this.billEl.replaceChildren();
      const ents = Object.entries(bl).filter(([, x]) => x > 0);
      if (!ents.length) this.billEl.append(para('No new parts yet: parts are paid for when the robot installs them at the Implant Table (spares first).', { dim: true }));
      for (const [k, x] of ents) {
        const h = this.game ? have(this.game, k) : x, ok = h >= x, r = div('lf8-br ' + (ok ? 'ok' : 'no'), this.billEl);
        const im = new Image(); im.src = itemIcon(k, 32); im.width = im.height = 24; im.style.imageRendering = 'pixelated'; r.append(im);
        const nm = document.createElement('span'); nm.className = 'k7-t16 n'; nm.textContent = clean(ITEMS[k]?.name ?? k);
        const v = document.createElement('span'); v.className = 'k7-t16 v'; v.textContent = `${x} needed · ${h} in stores`;
        r.append(nm, v);
      }
    }
    // FILE: in the worker panel's foot, as wide as the panel, its words saying why when it cannot file
    const off = this.fileOff(), w = Math.max(160, (this.infoFoot.clientWidth || 300));
    this.fileKey?.remove();
    this.fileKey = pkey(off ? (off === 'NOTHING FITTED' ? 'FIT OR REMOVE A PART' : off === 'NO BEAST' ? 'NO BEAST ON THE BENCH' : 'STORES SHORT OF PARTS') : `INSTALL ON ${clean(this.d.name).toUpperCase()}`, () => this.file(), { w, h: 40, tone: off ? 'steel' : 'yellow', lamp: off ? 'red' : 'green', hazard: !off, sound: 'confirm' });
    this.fileKey.setDisabled(!!off);
    this.infoFoot.append(this.fileKey);
    this.paintHeader();
  }

  // ---------------------------------------------------------------- input
  private bindInput() {
    const cv = this.cv;
    const local = (e: PointerEvent | WheelEvent) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / this.SZ, (e.clientY - r.top) / this.SZ] as [number, number]; };
    cv.addEventListener('pointerdown', (e) => { if (e.button > 0) return; const [x, y] = local(e); this.turn = { x, y, yaw: this.yaw.target, pitch: this.pitch.target, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      const [x, y] = local(e);
      if (this.turn) { const dx = x - this.turn.x, dy = y - this.turn.y; if (!this.turn.moved && Math.hypot(dx, dy) > 3) { this.turn.moved = true; cv.classList.add('drag'); } if (this.turn.moved) { this.yaw.target = this.base = this.turn.yaw + dx * 0.012; this.pitch.target = clamp(this.turn.pitch + dy * 0.006, 0.05, 0.9); } }
    });
    cv.addEventListener('pointerup', (e) => { this.turn = null; cv.classList.remove('drag'); try { cv.releasePointerCapture(e.pointerId); } catch { /* */ } });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom.target = clamp(this.zoom.target * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.8, 1.8); uiSfx('tick', 0.25, 1.3); }, { passive: false });
    this.el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.back(); });
  }
  /** the body's sockets: kit slots standing over the creature where each part goes, named */
  private placeSockets() {
    const pts = this.slotPts(), seen = new Set<Slot>(), body = this.bench.body;
    for (const p of pts) {
      seen.add(p.s);
      let s = this.sockets.get(p.s);
      if (!s) {
        const sl = slot(40, { title: SLOT_SHORT[p.s], hover: 'hover' }); sl.el.style.position = 'absolute'; sl.el.style.zIndex = '3'; body.append(sl.el);
        const lb = para(''); lb.style.position = 'absolute'; lb.style.zIndex = '3'; lb.style.margin = '0'; lb.style.pointerEvents = 'none'; lb.style.whiteSpace = 'nowrap'; body.append(lb);
        sl.el.addEventListener('click', () => { const id = (this.d.fit ?? []).find((q) => CYBER[q]?.slot === p.s); if (id) { const pp = this.slotPts().find((q) => q.s === p.s); if (pp) this.strip(id, pp.x, pp.y); } else { uiSfx('tick', 0.5); this.wantSlot = p.s; for (const c of this.cells) if (CYBER[c.id]?.slot === p.s) pop(c.el, 0.6); } });
        bindTip(sl.el, () => { const id = (this.d.fit ?? []).find((q) => CYBER[q]?.slot === p.s); return { title: SLOT_SHORT[p.s], sub: id ? clean(CYBER[id].name) : 'Empty socket', desc: clean(SLOT_DESC_[p.s] ?? ''), status: [id ? 'Click to take the part off.' : 'Drag a part for it from the rack.', 'info'] }; });
        s = { sl, lb }; this.sockets.set(p.s, s);
      }
      const on = p.s === this.hotSlot, want = p.s === this.wantSlot;
      s.sl.set({ state: on ? 2 : want ? 3 : p.fitted ? 1 : 0 });
      if (p.fitted && s.sl.el.dataset.fit !== p.fitted) { s.sl.el.dataset.fit = p.fitted; const fid = p.fitted; void partIcon(fid, 28).then((ic) => { if (s!.sl.el.dataset.fit === fid) s!.sl.set({ icon: ic }); }); }
      if (!p.fitted && s.sl.el.dataset.fit) { s.sl.el.dataset.fit = ''; s.sl.set({ icon: null }); }
      s.sl.el.style.left = Math.round(p.x * S - 20) + 'px'; s.sl.el.style.top = Math.round(p.y * S - 20) + 'px';
      s.sl.el.style.opacity = p.facing || on || want ? '1' : '0.55';
      const txt = p.fitted ? `${SLOT_SHORT[p.s]}: ${clean(CYBER[p.fitted]?.name ?? '')}` : SLOT_SHORT[p.s];
      if (s.lb.textContent !== txt) { s.lb.textContent = txt; s.lb.dataset.w = ''; }
      s.lb.classList.add('lf8-lb');
      s.lb.style.color = on ? '#fff0c0' : p.fitted ? '#ffd890' : '#d8d0b8'; s.lb.style.opacity = p.facing || on || want ? '1' : '0.5';
    }
    for (const [k, s] of this.sockets) if (!seen.has(k)) { s.sl.el.remove(); s.lb.remove(); this.sockets.delete(k); }
    this.placeLabels(pts);
  }
  /** the socket names: on the outer side of each socket, stacked so none overlap, kept inside the bench; a leader line
   *  when one had to move away from its socket (SCREENS v8: they overlapped and ran off the bench) */
  private leaders: [number, number, number, number][] = [];
  private placeLabels(pts: ReturnType<LabFit['slotPts']>) {
    // callout columns, like an exploded diagram: the left sockets' names right-aligned in a column left of every
    // socket, the right ones in a column right of every socket, stacked, each with an elbow leader to its socket
    const BW = this.cw * S, BH = this.ch * S, LH = 22, out: { p: (typeof pts)[number]; lb: HTMLDivElement; w: number; side: number; y: number }[] = [];
    const cx = pts.reduce((a, p) => a + p.x, 0) / Math.max(1, pts.length) * S;
    for (const p of pts) {
      const s = this.sockets.get(p.s); if (!s) continue;
      if (!s.lb.dataset.w) s.lb.dataset.w = String(s.lb.offsetWidth || 120);
      out.push({ p, lb: s.lb, w: Number(s.lb.dataset.w), side: p.x * S < cx ? -1 : 1, y: p.y * S - LH / 2 });
    }
    const L = out.filter((o) => o.side < 0), R = out.filter((o) => o.side > 0);
    const wL = Math.max(0, ...L.map((o) => o.w)), wR = Math.max(0, ...R.map((o) => o.w));
    // the columns sit just outside the sockets on their side, pulled in where the bench is too narrow
    let colL = Math.min(...L.map((o) => o.p.x * S), cx) - 34, colR = Math.max(...R.map((o) => o.p.x * S), cx) + 34;
    colL = clamp(colL, wL + 6, BW - 6); colR = clamp(colR, 6, BW - wR - 6);
    this.leaders = [];
    for (const [g, side] of [[L, -1], [R, 1]] as const) {
      g.sort((a, b) => a.y - b.y);
      for (let i = 1; i < g.length; i++) g[i].y = Math.max(g[i].y, g[i - 1].y + LH + 4);
      for (let i = g.length - 1; i >= 0; i--) g[i].y = Math.min(g[i].y, i < g.length - 1 ? g[i + 1].y - LH - 4 : BH - LH - 4);
      for (const o of g) {
        o.y = Math.max(4, o.y);
        const left = side > 0 ? colR : colL - o.w;
        o.lb.style.left = Math.round(left) + 'px'; o.lb.style.top = Math.round(o.y) + 'px';
        const sx = o.p.x * S + side * 21, edge = side > 0 ? left : left + o.w, ly = o.y + LH / 2;
        if (side * (edge - sx) > 2) this.leaders.push([sx / S, o.p.y, edge / S, ly / S]);
      }
    }
  }
  /** the bench floor: a pool of work-lamp light and a machined turntable the worker stands on (its bolt ring turns
   *  with the creature), drawn in art pixels by scanlines so every edge is crisp */
  private floorKey = '';
  private drawFloor() {
    const sp = this.spec, kv = this.kv; if (!sp || !kv) return;
    const v = this.view, key = [v.yaw.toFixed(3), v.pitch.toFixed(3), v.zoom.toFixed(3), this.cw, this.ch, this.sq.x.toFixed(2)].join('|');
    if (key === this.floorKey) return; this.floorKey = key;
    const c = this.floor.getContext('2d')!, W = this.cw, H = this.ch; c.clearRect(0, 0, W, H);
    sp.mesh.geometry.computeBoundingBox(); const bb = sp.mesh.geometry.boundingBox!;
    const [gx, gy] = kv.project(new THREE.Vector3(0, bb.min.y, (bb.min.z + bb.max.z) / 2), v);
    const [ax] = kv.project(new THREE.Vector3(0, bb.min.y, bb.max.z), v), [bx] = kv.project(new THREE.Vector3(0, bb.min.y, bb.min.z), v);
    const [, cy0] = kv.project(new THREE.Vector3(0, bb.min.y, bb.max.z), v), [, cy1] = kv.project(new THREE.Vector3(0, bb.min.y, bb.min.z), v);
    const rx = clamp(Math.max(Math.abs(ax - bx), Math.abs(cy0 - cy1) * 2) * 0.62 + 18, 46, W * 0.46), ry = Math.max(8, rx * clamp(Math.sin(v.pitch) * 0.9, 0.16, 0.5));
    // the light pool from the work lamp overhead
    const g = c.createRadialGradient(gx, gy - ry * 2, 4, gx, gy, rx * 1.6); g.addColorStop(0, 'rgba(255,226,170,0.16)'); g.addColorStop(0.6, 'rgba(255,210,150,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const fillE = (ex: number, ey: number, a: number, b: number, col: string) => { c.fillStyle = col; for (let y = Math.ceil(-b); y <= Math.floor(b); y++) { const w = Math.round(a * Math.sqrt(Math.max(0, 1 - (y * y) / (b * b)))); c.fillRect(Math.round(ex - w), Math.round(ey + y), w * 2 + 1, 1); } };
    const th = 5; // plinth thickness, art px
    fillE(gx + 3, gy + th + 3, rx + 2, ry + 2, 'rgba(0,0,0,0.45)'); // its shadow
    fillE(gx, gy + th, rx + 1, ry + 1, '#08090c'); fillE(gx, gy + th, rx, ry, '#262b30'); // the plinth's side
    for (let y = 0; y < th; y++) fillE(gx, gy + y, rx, ry, y < 1 ? '#3a4248' : '#2c3237');
    fillE(gx, gy, rx + 1, ry + 1, '#08090c'); fillE(gx, gy, rx, ry, '#5a646a'); fillE(gx - 1, gy - 1, rx - 2, ry - 1, '#6c767c');
    fillE(gx, gy, rx * 0.78, ry * 0.78, '#3c4449'); fillE(gx, gy, rx * 0.78 - 1, ry * 0.78 - 1, '#56606a');
    fillE(gx, gy, rx * 0.36, ry * 0.36, '#3c4449'); fillE(gx, gy, rx * 0.36 - 1, ry * 0.36 - 1, '#7a8288');
    // the bolt ring and the index mark turn with the worker
    for (let i = 0; i < 12; i++) {
      const a = v.yaw + (i * Math.PI) / 6, x = Math.round(gx + Math.cos(a) * rx * 0.89), y = Math.round(gy + Math.sin(a) * ry * 0.89);
      c.fillStyle = '#08090c'; c.fillRect(x - 1, y - 1, 3, 2); c.fillStyle = Math.sin(a) < 0 ? '#9aa4a8' : '#b8c0c2'; c.fillRect(x - 1, y - 1, 2, 1);
    }
    const ia = v.yaw + Math.PI / 2, ix = Math.round(gx + Math.cos(ia) * rx * 0.62), iy = Math.round(gy + Math.sin(ia) * ry * 0.62);
    c.fillStyle = '#08090c'; c.fillRect(ix - 2, iy - 1, 5, 3); c.fillStyle = '#ffb02a'; c.fillRect(ix - 1, iy, 3, 1);
    // the bench lamps: two small amber diodes on the plinth's front
    for (const dx of [-0.5, 0.5]) { const x = Math.round(gx + rx * dx), y = Math.round(gy + ry * Math.sqrt(1 - dx * dx) + th / 2); c.fillStyle = '#08090c'; c.fillRect(x - 1, y - 1, 3, 3); c.fillStyle = this.t % 1.2 < 0.6 || dx > 0 ? '#ffc048' : '#7a4a10'; c.fillRect(x, y, 1, 1); }
  }
  private grab(e: PointerEvent, id: string, from: HTMLElement) {
    if (e.button > 0 || this.closing) return;
    e.preventDefault(); hideTip();
    // the part lifts off the rack as a floating, outlined 3D model that follows the pointer
    const v = new ModelView(partModel(id), { w: 56, h: 52, scale: S, res: this.mk, spin: 1.2, hotSpin: 3, pitch: 0.45, zoom: 1.0, shadow: [3, 5, 0.45] });
    const g = div('', this.el); g.style.position = 'fixed'; g.style.zIndex = '9500'; g.style.pointerEvents = 'none'; g.append(v.cv);
    // client px in, logical px out (the screen is zoomed by Z)
    let gx = 0, gy = 0; const put = (cx: number, cy: number) => { gx = cx; gy = cy; g.style.left = Math.round(cx / this.Z - 56) + 'px'; g.style.top = Math.round(cy / this.Z - 52) + 'px'; };
    put(e.clientX, e.clientY);
    this.drag = { id, v, el: g }; this.wantSlot = CYBER[id].slot; uiSfx('pluck', 0.6); v.hot(true); v.press(0.8);
    from.setPointerCapture(e.pointerId);
    let moved = false; const x0 = e.clientX, y0 = e.clientY;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 4) { moved = true; uiSfx('swishIn', 0.3); }
      put(ev.clientX, ev.clientY); v.point(ev.clientX, ev.clientY);
      const c = this.cv.getBoundingClientRect(), lx = (ev.clientX - c.left) / this.SZ, ly = (ev.clientY - c.top) / this.SZ;
      const tgt = this.slotPts().find((p) => p.s === CYBER[id].slot), near = !!tgt && Math.hypot(tgt.x - lx, tgt.y - ly) < 50;
      if ((near ? tgt!.s : null) !== this.hotSlot) { this.hotSlot = near ? tgt!.s : null; if (near) uiSfx('tick', 0.5, 1.3); }
    };
    const up = (ev: PointerEvent) => {
      from.removeEventListener('pointermove', move); from.removeEventListener('pointerup', up); from.removeEventListener('pointercancel', up);
      try { from.releasePointerCapture(ev.pointerId); } catch { /* */ }
      const drop = this.hotSlot === CYBER[id].slot, tgt = this.slotPts().find((p) => p.s === CYBER[id].slot);
      this.drag = null;
      if ((drop || !moved) && tgt) {
        const c = this.cv.getBoundingClientRect(), tx = c.left + tgt.x * this.SZ, ty = c.top + tgt.y * this.SZ, sx = gx, sy = gy;
        void tween(moved ? 140 : 300, (k) => put(sx + (tx - sx) * k, sy + (ty - sy) * k), ease.inCubic).then(() => { v.dispose(); g.remove(); this.fit(id, tgt.x, tgt.y); });
      } else {
        uiSfx('back', 0.4);
        const r = from.getBoundingClientRect(), sx = gx, sy = gy, tx = r.left + r.width / 2, ty = r.top + r.height / 2;
        void tween(300, (k) => put(sx + (tx - sx) * k, sy + (ty - sy) * k), ease.outCubic).then(() => { v.dispose(); g.remove(); });
      }
      this.hotSlot = null; this.wantSlot = null;
    };
    from.addEventListener('pointermove', move); from.addEventListener('pointerup', up); from.addEventListener('pointercancel', up);
  }
  private fit(id: string, x: number, y: number) {
    const pt = CYBER[id]; if (!pt) return;
    const was = (this.d.fit ?? []).find((f) => CYBER[f]?.slot === pt.slot);
    this.d.fit = fitPart(this.d.fit, id);
    const c = this.cv.getBoundingClientRect(), sx = c.left + x * this.SZ, sy = c.top + y * this.SZ;
    burst(sx, sy, { n: 34, ramp: P.glowAmber, kind: 'spark', layer: 'ui', speed: 260, life: 0.7 });
    burst(sx, sy, { n: 10, ramp: P.steel, kind: 'chip', layer: 'ui', speed: 160 });
    placeDust(sx, sy + 6, 0.25, { ground: 'metal', layer: 'ui', sound: false });
    this.flashes.push({ x, y, t: 0.35 });
    uiSfx('metal', 0.7); uiSfx('glitch', 0.35, 1.4); setTimeout(() => uiSfx('thudHeavy', 0.5), 70); setTimeout(() => uiSfx('scratch', 0.3, 1.6), 140);
    this.sq.kick(7); this.yaw.kick(1.5); shake(this.bench.el, 2, 160);
    floatUp(sx, sy - 20, was ? `SWAPPED: ${clean(pt.name).toUpperCase()}` : `FITTED: ${clean(pt.name).toUpperCase()}`, { color: '#ffd890', size: 16 });
    this.game?.emit?.('mastery-xp', { path: 'robotics', n: 4, why: 'Part fitted' });
    this.attachGhost(id);
    this.buildSpecimen();
    this.prof = workerProfile(this.d); this.paintInfo(); this.markFitted();
    this.dirty = true;
  }
  private attachGhost(id: string) {
    const sp = this.spec; if (!sp) return;
    const a = sp.anchors.get(CYBER[id].slot); if (!a) return;
    void partModel(id)().then((m) => {
      if (!m || this.spec !== sp) return;
      if (this.ghost) this.ghost.removeFromParent();
      const box = new THREE.Box3().setFromObject(sp.mesh), L = box.getSize(new THREE.Vector3()).length();
      const g = fitRoot(m); g.scale.setScalar((L * 0.18) / ((g.userData.fitR as number) || 1));
      const side = -Math.sin(this.yaw.x) >= 0 ? 1 : -1, p = a.p.clone(); if (Math.abs(p.x) > 1e-3) p.x = Math.abs(p.x) * side;
      g.position.copy(p); sp.group.add(g); this.ghost = g; this.ghostSlot = CYBER[id].slot; this.dirty = true;
    });
  }
  private strip(id: string, x: number, y: number) {
    this.d.fit = unfitPart(this.d.fit, id);
    const c = this.cv.getBoundingClientRect(), sx = c.left + x * this.SZ, sy = c.top + y * this.SZ;
    burst(sx, sy, { n: 14, ramp: P.steel, kind: 'chip', layer: 'ui', speed: 200 });
    uiSfx('clunk', 0.6); uiSfx('metalClose', 0.4);
    floatUp(sx, sy - 16, `REMOVED: ${clean(CYBER[id]?.name ?? '').toUpperCase()}`, { color: '#c8c0a8', size: 16 });
    this.sq.kick(-4);
    if (this.ghost && this.ghostSlot === CYBER[id].slot) { this.ghost.removeFromParent(); this.ghost = null; }
    this.buildSpecimen(); this.prof = workerProfile(this.d); this.paintInfo(); this.markFitted();
  }
  private cycle(dir: -1 | 1) {
    if (this.bases.length < 2) { uiSfx('error', 0.4); return; }
    this.bi = (this.bi + dir + this.bases.length) % this.bases.length;
    this.d = cloneD(this.bases[this.bi]); this.start = cloneD(this.d);
    uiSfx('swishOut', 0.5);
    this.zoom.x = 0.6; this.yaw.kick(dir * 10);
    this.buildSpecimen(true); this.buildRack();
  }
  private newParts() { const was = new Set(this.start.fit ?? []); return (this.d.fit ?? []).filter((id) => !was.has(id)); }
  /** the new parts' bill: the ranch's (a spare on the shelf costs nothing), else the catalogue's */
  private bill() {
    const R = ranchOf(this.game); if (!R) return fitCost(this.newParts());
    const out: Record<string, number> = {};
    for (const id of this.newParts()) for (const [k, n] of Object.entries(R.partBill(id))) out[k] = (out[k] ?? 0) + n;
    return out;
  }
  private fileOff(): string | false {
    if (JSON.stringify(this.d.fit ?? []) === JSON.stringify(this.start.fit ?? [])) return 'NOTHING FITTED';
    if (this.beastId() === null) return 'NO BEAST';
    if (!this.game) return false;
    const b = this.bill(); for (const k in b) if (have(this.game, k) < b[k]) return 'SHORT OF PARTS';
    return false;
  }
  /** book the operations on the beast: each new part installed, each stripped part removed (the table pays) */
  private file() {
    const R = ranchOf(this.game), id = this.beastId();
    if (!R || id === null) { uiSfx('error', 0.5); return; }
    const errs: string[] = [];
    for (const p of this.removedParts()) { const e = R.operate(id, p, 'remove'); if (e) errs.push(e); }
    for (const p of this.newParts()) { const e = R.operate(id, p, 'install'); if (e) errs.push(e); }
    if (errs.length && errs.length >= this.newParts().length + this.removedParts().length) { uiSfx('error', 0.5); this.stat.set(errs[0], 'warn'); return; }
    this.sq.kick(10); this.yaw.kick(18); shake(this.bench.el, 4, 300); uiSfx('confirm', 0.8); uiSfx('bong', 0.5);
    const r = this.cv.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height * 0.5, { n: 40, ramp: P.glowTeal, kind: 'spark', layer: 'ui', speed: 300 });
    floatUp(r.left + r.width / 2, r.top + r.height * 0.3, 'BOOKED: ' + clean(this.d.name).toUpperCase(), { color: '#b8f0a0', size: 32 });
    this.game?.emit?.('beast-booked', { id, parts: this.newParts() });
    this.start = cloneD(this.d); this.bases[this.bi] = cloneD(this.d); this.paintStatus();
  }

  // ---------------------------------------------------------------- frame
  private frame(dt: number) {
    this.t += dt;
    if (!this.turn && !this.drag && this.t > 1.2) this.yaw.target = this.base + Math.sin(this.t * 0.35) * 0.3;
    this.yaw.step(dt); this.pitch.step(dt); this.zoom.step(dt); this.sq.step(dt);
    if (this.prevSpec && (this.prevSpec.poll() || this.prevSpec.ready)) this.setSpec(this.prevSpec);
    if (this.spec?.poll()) { this.kv = this.viewOf(this.spec); this.dirty = true; }
    const moving = !this.yaw.settled || !this.pitch.settled || !this.zoom.settled || !this.sq.settled;
    this.acc += dt;
    if (this.kv && (this.dirty || (moving && this.acc > 1 / 30))) { this.acc = 0; this.dirty = false; this.kv.draw(this.cv.getContext('2d')!, this.view, { squash: this.sq.x * 0.03, res: this.mk }); }
    this.placeSockets();
    // weld flashes, and sparks from the slot while the regrown body is on its way
    const c = this.oc; c.clearRect(0, 0, this.ov.width, this.ov.height);
    c.fillStyle = 'rgba(216,206,176,.55)';
    for (const [x0, y0, x1, y1] of this.leaders) {
      const sd = x1 > x0 ? 1 : -1, xa = Math.round(x0), xe = Math.round(x1), xm = xe - sd * 4, ya = Math.round(y0), yb = Math.round(y1);
      c.fillRect(Math.min(xa, xm), ya, Math.abs(xm - xa) + 1, 1); c.fillRect(xm, Math.min(ya, yb), 1, Math.abs(yb - ya) + 1); c.fillRect(Math.min(xm, xe), yb, Math.abs(xe - xm) + 1, 1);
      c.fillRect(xa - 1, ya - 1, 2, 2);
    }
    this.drawFloor();
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.t -= dt; if (f.t <= 0) { this.flashes.splice(i, 1); continue; }
      const k = f.t / 0.35, r = 4 + (1 - k) * 22;
      c.fillStyle = k > 0.6 ? '#ffffff' : '#ffd890'; c.globalAlpha = k;
      c.fillRect(Math.round(f.x - r), Math.round(f.y), Math.round(r * 2), 1); c.fillRect(Math.round(f.x), Math.round(f.y - r), 1, Math.round(r * 2));
      c.fillRect(Math.round(f.x - r * 0.3), Math.round(f.y - r * 0.3), Math.round(r * 0.6), Math.round(r * 0.6));
      c.globalAlpha = 1;
    }
    if (this.prevSpec && this.ghostSlot && Math.random() < 0.3) { const q = this.slotPts().find((s) => s.s === this.ghostSlot); if (q) { const r = this.cv.getBoundingClientRect(); burst(r.left + q.x * this.SZ, r.top + q.y * this.SZ, { n: 3, ramp: P.glowAmber, kind: 'spark', layer: 'ui', speed: 160, life: 0.4 }); } }
  }
  private onKey = (e: KeyboardEvent) => {
    if (!this.el.isConnected || this.closing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.back(); return; }
    if (dockHotkey(e)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.yaw.target = this.base += e.key === 'ArrowLeft' ? -0.4 : 0.4;
    e.stopPropagation();
  };
  back() { this.close(); }
  close() {
    if (this.closing) return; this.closing = true; hideTip();
    uiSfx('swishOut', 0.6);
    void tween(340, (k) => { this.el.style.transform = `translateY(${Math.round(k * k * 320)}px)`; this.el.style.opacity = String(1 - k * 0.6); }, ease.inCubic).then(async () => { if (this.o.close) await this.o.close(() => this.dispose()); else this.dispose(); });
  }
  dispose() {
    this.closing = true;
    for (const f of this.off) try { f(); } catch { /* */ }
    this.off = [];
    this.spec?.dispose(); this.prevSpec?.dispose();
    this.worker.dispose(); this.bench.dispose(); this.rack.dispose();
    this.el.remove(); setMxRes(this.prevRes);
    if (this.game) this.game.paused = this.wasPaused;
    if (LabFit.current === this) LabFit.current = null;
  }
}
const SLOT_TAG: Record<Slot, string> = { head: 'HD', collar: 'CL', tool: 'TL', back: 'BK', power: 'PW', armour: 'AR', fore: 'FL', hind: 'HL' };
const SLOT_DESC_: Partial<Record<Slot, string>> = SLOT_DESC as Partial<Record<Slot, string>>;
const SLOT_SHORT_PLAN = (plan: string) => `${slotsFor(plan as never).length} SOCKETS`;
void showTip; void Px;

// SCREENS v8: the lab's own styles (header bar, label plates, bill rows, rack costs, legible disabled keys)
let labCss = false;
function labCSS() {
  if (labCss) return; labCss = true;
  const st = document.createElement('style'); st.id = 'lf8-css';
  st.textContent = `
.lf8 { left: 0; top: 0; }
.lf8 > .s7-veil { background: radial-gradient(ellipse at 50% 45%, rgba(10,12,14,.9), rgba(6,7,9,.985) 80%); }
.lf8-hd { position: absolute; z-index: 4; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 0 14px 0 18px; }
.lf8-ti { display: flex; flex-direction: column; justify-content: center; padding: 0 14px; flex: none; }
.lf8-ti .k7-t32 { color: #ffe39a; }
.lf8-cr { display: flex; gap: 8px; } .lf8-cr .k7-t16 { color: #b8b8a0; } .lf8-cr .sep { color: #6a6a5a; } .lf8-cr .here { color: #f2c862; }
.lf8-chip { position: relative; box-sizing: border-box; height: 44px; padding: 4px 12px; display: flex; flex-direction: column; justify-content: center; min-width: 0; flex: 0 1 auto; }
.lf8-chip .lab { color: #d8a848; } .lf8-chip .val { color: #fff4d0; overflow: hidden; text-overflow: ellipsis; }
.lf8-keys { display: flex; gap: 2px; margin-left: auto; flex: none; }
.lf8-close { display: flex; flex-direction: column; align-items: center; cursor: pointer; flex: none; transition: transform .15s; }
.lf8-close:hover { transform: translateY(-2px); filter: brightness(1.2); }
.lf8-esc { color: #1a1408 !important; text-shadow: none !important; background: #d8ceb0; padding: 0 5px; line-height: 18px; margin-top: -2px; box-shadow: inset -1px -2px 0 #8a8068, inset 1px 1px 0 #fff4d8, 0 0 0 1px #0a0b0c, 1px 2px 0 #0a0b0c; }
.lf8-scroll { flex: 1 1 auto; min-height: 0; overflow: hidden auto; padding-right: 4px; scrollbar-width: thin; scrollbar-color: #8a7a4a #0a0c0e; }
.lf8-foot { flex: none; padding-top: 8px; margin-top: 6px; box-shadow: 0 -2px 0 #060708, 0 -3px 0 rgba(150,160,150,.18); display: flex; flex-direction: column; gap: 8px; }
.lf8 .kkey.dis .kkey-t.k7-t16 { color: #d8d0b8; text-shadow: 0 1px 0 #000, 1px 0 0 #000, -1px 0 0 #000, 0 -1px 0 #000 !important; }
.lf8-lb { background: rgba(8,9,12,.78); padding: 2px 6px; box-shadow: 0 0 0 1px #2a3036, 1px 2px 0 rgba(0,0,0,.5); line-height: 18px !important; }
.lf8-floor { pointer-events: none; image-rendering: pixelated; }
.lf8-bill { display: flex; flex-direction: column; gap: 4px; margin-bottom: 6px; }
.lf8-br { display: grid; grid-template-columns: 24px 1fr; column-gap: 8px; align-items: center; padding: 3px 6px; background: rgba(0,0,0,.25); }
.lf8-br .n { color: #ece4c8; } .lf8-br .v { grid-column: 2; color: #9ae8a4; } .lf8-br.no .v { color: #ffab90; }
.lf8-cost { display: flex; gap: 4px; justify-content: center; flex-wrap: wrap; margin-top: 2px; }
.lf8-cc { display: inline-flex; align-items: center; gap: 2px; padding: 0 4px 0 1px; height: 22px; background: #0b0d0f; box-shadow: inset 0 0 0 1px #1d2226; }
.lf8-cc .k7-t16 { color: #e8e0c0; } .lf8-cc.no .k7-t16 { color: #ff9a80; }
`;
  document.head.append(st);
}

export async function openLabFit(game: any, o: LabFitOpts = {}): Promise<LabFit | null> {
  if (LabFit.current) return LabFit.current;
  const f = new LabFit(game, o);
  await f.ready();
  return f;
}

const parts = new Map<string, Promise<HTMLCanvasElement>>();
/** a cyborg part's icon, rendered from its own lowpix model in the kit look (cached; a fresh copy each call) */
export function partIcon(id: string, size = 40): Promise<HTMLCanvasElement> {
  const k = id + '|' + size;
  let p = parts.get(k);
  if (!p) {
    p = loadPart(id).then((m) => { const g = m ? toonify(m.clone(true)) : mCrate(); return renderIcon(g, size, { yaw: 0.7, pitch: 0.4 }); }).catch(() => renderIcon(mCrate(), size));
    parts.set(k, p);
  }
  return p.then(copyIcon);
}

interface DockCtx { x: number; y: number; close(after?: () => void): Promise<void> }
interface DockLike { register(id: string, open: (ctx: DockCtx) => void | Promise<void>, o?: { transition?: string }): void }
/** V9: the dock's LAB slot opens the Splice Rig (ui/lab7/rig.ts; its FITTING BENCH key opens this bench). Registers
 *  as soon as the HUD has made the dock; locked until the PATH grants dock:lab. */
export function installLabSlot(game: any) {
  const G = game as { dock?: DockLike; update$: ((dt: number) => void)[]; unlocks?: { has(f: string): boolean } };
  let hooked: DockLike | null = null;
  const hook = () => {
    const d = G.dock ?? (window as unknown as { __dock?: DockLike }).__dock ?? null;
    if (!d || d === hooked) return;
    hooked = d;
    d.register('lab', async (ctx) => {
      if (!(G.unlocks?.has('dock:lab') ?? true)) { uiSfx('error', 0.5); return; }
      const { openRig } = await import('./rig');
      await openRig(game, { close: (after) => ctx.close(after) });
    }, { transition: 'dissolve' });
  };
  G.update$.push(hook);
  // the HUD makes the dock a moment after the game: look for it every frame until it is there
  let tries = 0;
  onFrame(() => { hook(); return !hooked && ++tries < 600; });
  hook();
}
