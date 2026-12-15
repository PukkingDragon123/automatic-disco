// The battle screen (V9 section 3: RTS battles, top-down 3D): pushed over the star map when the fleet fights. The
// shared RTS camera (WASD / edges pan, Q / E turn, wheel zoom, middle-drag), the sim (sim.ts) at a fixed step, the
// view (view.ts), and the HUD in the base's kit:
//   ENGAGEMENT (top)   both sides' remaining strength in LED wells, the clock, the speed keys
//   FLEET (left)       a card per hull: picture, hull and shield, guns, missiles, its order; click to select
//   CONTACTS (right)   the enemy, the same cards compact, faction badges; click one to set the selected ships on it
//   ORDERS (bottom)    MOVE, ATTACK, HOLD, RETREAT, the SALVO switch (missiles free / held); the hint line
//   SALVAGE (corner)   what the tractors have hauled in so far
// Mouse: left-click or drag a box to select, right-click empty space to move (the ships spread round the point),
// right-click an enemy to attack it. Keys: 1-3 pick a ship, TAB all, H hold, R retreat, V salvo, F follow,
// SPACE pause, [ ] speed. Victory opens the loot panel (CLAIM hauls in everything still drifting); a loss or a full
// retreat opens the after-action panel. Sounds are the recorded set (fleet/audio.ts).
import * as THREE from 'three';
import type { Engine, Screen } from '../../app/engine';
import type { Input } from '../../app/input';
import { RtsCam } from '../../app/rtsCam';
import { type Post, resetGrade } from '../../gfx/post';
import { panel, pkey, bindTip, hideTip, type Panel, type PKey } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { pop } from '../../ui/kit/juice';
import { CLASSES, FACTIONS, GOODS, type GoodId } from '../fleet/data';
import { installFleetCSS, shipCard, badgeEl, goodIcon, elx, mmss, preloadFleet, type ShipCard, HULL_COL, SHIELD_COL } from '../fleet/theme';
import { px, ledBar } from '../ui/theme';
import { fsfx, preloadFleetSfx, bed } from '../fleet/audio';
import { Battle, ARENA, type BattleSpec, type BattleResult, type BEvent, type Order } from './sim';
import { BattleView, type Backdrop } from './view';

export interface BattleOpts {
  where: Backdrop; place: string;
  /** the world's clock (the base and the sector) runs on under the fight */
  tick?: (dt: number) => void;
  /** the fight is over and claimed: the star map applies it */
  onDone: (r: BattleResult) => void;
  /** QA: fight this many seconds before the first frame; auto: the fleet fights on its own AI */
  ff?: number; auto?: boolean;
}
const SPEEDS = [0, 1, 2, 4];

export class BattleScreen implements Screen {
  readonly b: Battle;
  readonly view: BattleView;
  readonly cam: RtsCam;
  speed = 1;
  private root: HTMLDivElement;
  private tags: HTMLDivElement;
  private tagEls = new Map<number, { e: HTMLDivElement; h: HTMLCanvasElement; s: HTMLCanvasElement; last: string }>();
  private cards = new Map<number, ShipCard>();
  private eng!: { a: HTMLCanvasElement; b: HTMLCanvasElement; t: HTMLSpanElement; na: HTMLSpanElement; nb: HTMLSpanElement; ha: HTMLSpanElement; hb: HTMLSpanElement };
  private spdKeys: PKey[] = [];
  private salvoKey!: PKey;
  private modeKeys: Record<string, PKey> = {};
  private hint!: HTMLSpanElement;
  private salEl!: HTMLDivElement;
  /** the SALVAGE housing: shown only while there is wreckage adrift or hauled in (an empty plate said nothing) */
  private salP!: HTMLElement;
  private salLast = '';
  private panels: Panel[] = [];
  private end: Panel | null = null;
  private endT = 0;
  private done = false;
  private mode: 'none' | 'move' | 'attack' = 'none';
  private drag: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private box: HTMLDivElement;
  private off: (() => void)[] = [];
  private ray = new THREE.Raycaster();
  private w0: number; private w1: number;
  private ff: number;
  private follow = -1;
  private V = new THREE.Vector3();

  constructor(readonly engine: Engine, readonly input: Input, readonly spec: BattleSpec, readonly o: BattleOpts) {
    installFleetCSS();
    this.b = new Battle(spec);
    this.b.manual = !o.auto;
    this.w0 = Math.max(1, this.b.worthOf(0)); this.w1 = Math.max(1, this.b.worthOf(1));
    this.ff = o.ff ?? 0;
    this.view = new BattleView(this.b, o.where, spec.seed);
    this.cam = new RtsCam(engine.w / engine.h);
    this.cam.minDist = 70; this.cam.maxDist = 560;
    this.cam.bounds = { x0: -ARENA.w - 200, z0: -ARENA.h - 160, x1: ARENA.w + 200, z1: ARENA.h + 160 };
    this.cam.dist = this.cam.distGoal = 280; this.cam.yaw = this.cam.yawGoal = 0;
    this.cam.cam.far = 5000; this.cam.cam.updateProjectionMatrix();
    this.cam.lookAt(-30, 0, true);
    this.root = elx('div', 'fl-hud', document.body);
    this.tags = elx('div', 'fl-tags', document.body);
    this.box = elx('div', 'fl-drag', document.body); this.box.style.display = 'none';
    preloadFleetSfx();
    void preloadFleet().then(() => this.view.load()).then(() => { this.buildHud(); this.start(); });
    this.bindInput();
  }
  private start() {
    bed('engine', true, 0.16); bed('radio', true, 0.05);
    fsfx('klaxon', { vol: 0.45 }); fsfx('radio', { vol: 0.5 });
    const own = this.b.live(0).map((s) => s.i);
    this.select(own);
  }

  // ---------------------------------------------------------------- HUD
  private buildHud() {
    const R = this.root, b = this.b, foeF = b.ships.find((s) => s.side === 1)?.cls, foeFaction = foeF ? CLASSES[foeF].faction : 'pirate';
    // engagement
    const e = panel({ title: 'ENGAGEMENT', tone: 'gun', lamps: ['red', 'amber'], cls: 'fl-eng', serial: 'TAC-1', stencil: this.o.place });
    const sa = elx('div', 'sd', e.body), mid = elx('div', 'mid', e.body), sb = elx('div', 'sd b', e.body);
    const na = elx('span', 'k7-t16', sa, 'UNAA FLEET'); const a = elx('canvas', '', sa); const ha = elx('span', 'mr-st', sa, '');
    const t = elx('span', 'k7-t16', mid, '0:00'); elx('span', 'mr-st', mid, this.spec.kind === 'raid' ? 'RAID' : 'ACTION');
    const nb = elx('span', 'k7-t16', sb, FACTIONS[foeFaction].short); const bb = elx('canvas', '', sb); const hb = elx('span', 'mr-st', sb, '');
    bindTip(sa, () => ({ title: 'YOUR STRENGTH', desc: 'What is left of the fleet\'s fighting worth: hull, shields, guns and missiles together.' }));
    bindTip(sb, () => ({ title: 'ENEMY STRENGTH', desc: 'What is left of theirs.' }));
    const spd = elx('div', 'spd', e.body);
    elx('span', 'mr-st', spd, 'SPEED');
    ['II', '1x', '2x', '4x'].forEach((l, i) => { const k = pkey(l, () => this.setSpeed(i), { w: 46, h: 28, lamp: i === 0 ? 'red' : 'green', sound: 'toggle' }); this.spdKeys.push(k); spd.append(k); });
    this.eng = { a, b: bb, t, na, nb, ha, hb };
    R.append(e.el); this.panels.push(e);
    // own fleet
    const f = panel({ title: 'FLEET', tone: 'gun', lamps: ['green', 'amber'], cls: 'fl-own', serial: 'UNAA', head: 34 });
    b.ships.filter((s) => s.side === 0).forEach((s, k) => {
      const c = shipCard(s.cls, s.name, { onClick: (ev) => { this.select(ev.shiftKey ? [...this.view.sel, s.i] : [s.i]); if (ev.detail > 1) this.cam.lookAt(s.x, s.z); uiSfx('select', 0.35); } });
      const n = elx('span', 'mr-st b', undefined, String(k + 1)); n.style.cssText = 'position:absolute;left:6px;top:5px;color:#f2c862'; c.el.append(n);
      this.cards.set(s.i, c); f.body.append(c.el);
    });
    R.append(f.el); this.panels.push(f);
    // contacts
    const c = panel({ title: 'CONTACTS', tone: 'red', lamps: ['red', 'amber'], cls: 'fl-foe' });
    const hd = elx('div', '', c.body); hd.style.cssText = 'display:flex;align-items:center;gap:6px';
    hd.append(badgeEl(foeFaction, 1)); elx('span', 'mr-st', hd, FACTIONS[foeFaction].name);
    for (const s of b.ships.filter((q) => q.side === 1)) {
      const cc = shipCard(s.cls, s.name, { compact: true, onClick: () => { const sel = [...this.view.sel]; if (sel.length) { this.order(sel, { k: 'attack', t: s.i }); fsfx('beep', { vol: 0.3 }); } else this.cam.lookAt(s.x, s.z); } });
      this.cards.set(s.i, cc); c.body.append(cc.el);
    }
    R.append(c.el); this.panels.push(c);
    // orders
    const ord = panel({ title: 'ORDERS', tone: 'gun', lamps: ['amber', 'green'], cls: 'fl-ord', head: 30 });
    const K = (l: string, fn: () => void, tip: [string, string], o: Parameters<typeof pkey>[2] = {}) => { const k = pkey(l, fn, { h: 32, ...o }); bindTip(k, () => ({ title: tip[0], desc: tip[1] })); ord.body.append(k); return k; };
    this.modeKeys.move = K('MOVE', () => this.setMode(this.mode === 'move' ? 'none' : 'move'), ['MOVE', 'Then left-click where to go (or right-click any time). Several ships spread round the point.'], { lamp: 'green' });
    this.modeKeys.attack = K('ATTACK', () => this.setMode(this.mode === 'attack' ? 'none' : 'attack'), ['ATTACK', 'Then left-click an enemy (or right-click it any time). The ships close to gun range and circle it.'], { lamp: 'red' });
    K('HOLD', () => this.order([...this.view.sel], { k: 'idle' }, true), ['HOLD  (H)', 'Stop and hold here: fire at anything in reach, reel in loose salvage.'], { lamp: 'amber' });
    K('RETREAT', () => this.order([...this.view.sel], { k: 'retreat' }, true), ['RETREAT  (R)', 'Run for the edge and jump out. Ships that leave are safe but out of the fight; if all leave, the fight is lost.'], { lamp: 'red', hazard: true, tone: 'red' });
    elx('div', 'vsep', ord.body);
    this.salvoKey = K('SALVO', () => { this.b.salvo = !this.b.salvo; this.salvoKey.setOn(this.b.salvo); fsfx(this.b.salvo ? 'relay' : 'beep', { vol: 0.4 }); }, ['SALVO  (V)', 'Missiles free: the pods fire at the ships\' targets. Off: missiles are held for later.'], { lamp: 'red', sound: 'switch' });
    this.salvoKey.setOn(this.b.salvo);
    this.hint = elx('span', 'hint mr-st', ord.body, '');
    R.append(ord.el); this.panels.push(ord);
    // salvage
    const sal = panel({ title: 'SALVAGE', tone: 'gun', lamps: ['teal'], cls: 'fl-sal', head: 30 });
    this.salEl = sal.body as HTMLDivElement; this.salP = sal.el;
    bindTip(sal.el, () => ({ title: 'SALVAGE', desc: 'Wreckage, torn plates and cargo pods your ships have reeled in. A ship holding still tractors what drifts near it; once the enemy is gone everything in reach is hauled in.' }));
    R.append(sal.el); this.panels.push(sal);
    this.setSpeed(this.speed);
  }
  setSpeed(n: number) { this.speed = Math.max(0, Math.min(3, n)); this.spdKeys.forEach((k, i) => k.setOn(i === this.speed)); }
  private setMode(m: 'none' | 'move' | 'attack') { this.mode = m; this.modeKeys.move?.setOn(m === 'move'); this.modeKeys.attack?.setOn(m === 'attack'); }
  select(ids: number[]) {
    this.view.sel = new Set(ids.filter((i) => this.b.ships[i]?.side === 0 && this.b.ships[i].alive && !this.b.ships[i].escaped));
  }
  private order(ids: number[], o: Order, sound = false) {
    if (!ids.length) { if (sound) uiSfx('error', 0.4); return; }
    if (o.k === 'move') {
      // spread round the point: a small wedge facing the way they travel
      const live = ids.map((i) => this.b.ships[i]).filter((s) => s && s.alive);
      const cx = live.reduce((t, s) => t + s.x, 0) / live.length, cz = live.reduce((t, s) => t + s.z, 0) / live.length;
      const dir = Math.atan2(o.x - cx, o.z - cz);
      live.forEach((s, k) => {
        const row = k === 0 ? 0 : Math.ceil(k / 2), side = k === 0 ? 0 : (k % 2 ? 1 : -1);
        const ox = Math.cos(dir) * side * 40 - Math.sin(dir) * row * 26, oz = -Math.sin(dir) * side * 40 - Math.cos(dir) * row * 26;
        this.b.order([s.i], { k: 'move', x: o.x + ox, z: o.z + oz });
      });
      this.view.mark(o.x, o.z);
    } else this.b.order(ids, o);
    if (o.k === 'attack') { this.view.targeted = new Set([o.t]); setTimeout(() => this.view.targeted.delete(o.t), 900); }
    fsfx('radio', { vol: 0.22, gap: 0.3 }); uiSfx('confirm', 0.3);
    this.setMode('none');
  }

  // ---------------------------------------------------------------- input
  private shipAtScreen(x: number, y: number, side?: 0 | 1): number {
    let best = -1, bd = 26;
    for (const s of this.b.ships) {
      if (!s.alive || s.escaped || (side !== undefined && s.side !== side)) continue;
      const p = this.project(this.V.set(s.x, 0, s.z)), rr = Math.max(18, this.pxRadius(s.r));
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < Math.max(bd, rr) && d < rr + 8) { bd = d; best = s.i; }
    }
    return best;
  }
  private pxRadius(r: number) { return r / (this.cam.dist * Math.tan(THREE.MathUtils.degToRad(this.cam.cam.fov / 2))) * innerHeight * 0.5; }
  private ground(x: number, y: number) { const r = this.cam.ray(x, y, this.ray), hit = new THREE.Vector3(); return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) ? hit : null; }
  project(v: THREE.Vector3) { const p = v.clone().project(this.cam.cam); return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, on: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 }; }
  private bindInput() {
    const cv = this.engine.canvas;
    const live = () => this.engine.screen === this && this.view.ready && !this.done;
    const down = (e: PointerEvent) => {
      if (!live() || e.target !== cv) return;
      if (e.button === 2) {
        const sel = [...this.view.sel]; if (!sel.length) return;
        const foe = this.shipAtScreen(e.clientX, e.clientY, 1);
        if (foe >= 0) { this.order(sel, { k: 'attack', t: foe }); return; }
        const g = this.ground(e.clientX, e.clientY); if (g) this.order(sel, { k: 'move', x: g.x, z: g.z });
        return;
      }
      if (e.button !== 0) return;
      if (this.mode === 'attack') { const foe = this.shipAtScreen(e.clientX, e.clientY, 1); if (foe >= 0) this.order([...this.view.sel], { k: 'attack', t: foe }); else uiSfx('error', 0.3); return; }
      if (this.mode === 'move') { const g = this.ground(e.clientX, e.clientY); if (g) this.order([...this.view.sel], { k: 'move', x: g.x, z: g.z }); return; }
      this.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!live()) return;
      if (this.drag) {
        this.drag.x1 = e.clientX; this.drag.y1 = e.clientY;
        const d = this.drag, w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
        if (w + h > 8) { Object.assign(this.box.style, { display: 'block', left: Math.min(d.x0, d.x1) + 'px', top: Math.min(d.y0, d.y1) + 'px', width: w + 'px', height: h + 'px' }); }
      }
      this.view.hover = e.target === cv ? this.shipAtScreen(e.clientX, e.clientY) : -1;
    };
    const up = (e: PointerEvent) => {
      if (e.button !== 0 || !this.drag) return;
      const d = this.drag; this.drag = null; this.box.style.display = 'none';
      if (!live()) return;
      if (Math.abs(d.x1 - d.x0) + Math.abs(d.y1 - d.y0) <= 8) {
        const i = this.shipAtScreen(d.x0, d.y0);
        if (i >= 0 && this.b.ships[i].side === 0) { this.select(e.shiftKey ? [...this.view.sel, i] : [i]); uiSfx('select', 0.35); }
        else if (i >= 0) { const sel = [...this.view.sel]; if (sel.length) this.order(sel, { k: 'attack', t: i }); }
        else if (!e.shiftKey) this.select([]);
        return;
      }
      const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
      const ids = this.b.live(0).filter((s) => { const p = this.project(this.V.set(s.x, 0, s.z)); return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; }).map((s) => s.i);
      this.select(e.shiftKey ? [...this.view.sel, ...ids] : ids);
      if (ids.length) uiSfx('select', 0.35);
    };
    const key = (e: KeyboardEvent) => {
      if (!live()) return;
      const own = this.b.ships.filter((s) => s.side === 0);
      if (e.key >= '1' && e.key <= '3') { const s = own[+e.key - 1]; if (s?.alive) { this.select([s.i]); uiSfx('select', 0.3); } }
      else if (e.key === 'Tab') { e.preventDefault(); this.select(this.b.live(0).map((s) => s.i)); uiSfx('select', 0.3); }
      else if (e.key === 'h' || e.key === 'H') this.order([...this.view.sel], { k: 'idle' }, true);
      else if (e.key === 'r' || e.key === 'R') this.order([...this.view.sel], { k: 'retreat' }, true);
      else if (e.key === 'v' || e.key === 'V') this.salvoKey?.click();
      else if (e.key === 'z' || e.key === 'Z') this.frameAll();
      else if (e.key === 'f' || e.key === 'F') { const s = [...this.view.sel][0]; this.follow = this.follow === s ? -1 : s ?? -1; this.cam.followFn(this.follow >= 0 ? () => this.view.shipAt(this.follow, new THREE.Vector3()) : null); }
      else if (e.key === ' ') { e.preventDefault(); this.setSpeed(this.speed ? 0 : 1); }
      else if (e.key === '[') this.setSpeed(this.speed - 1);
      else if (e.key === ']') this.setSpeed(this.speed + 1);
      else if (e.key === 'Escape') { this.setMode('none'); this.select([]); }
    };
    const ctx = (e: Event) => { if (this.engine.screen === this) e.preventDefault(); };
    cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('keydown', key); cv.addEventListener('contextmenu', ctx);
    this.off.push(() => { cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('keydown', key); cv.removeEventListener('contextmenu', ctx); });
  }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    if (!this.view.ready) return;
    const b = this.b;
    // QA: fight a stretch blind before showing it (events still drive the pictures, silently)
    if (this.ff > 0) { const n = Math.min(this.ff, 6); this.ff -= n; for (let t = 0; t < n; t += 1 / 30) { b.update(1 / 30); for (const e of b.events) this.view.onEvent(e); b.events.length = 0; this.view.sync(1 / 30, this.cam.target); } if (this.ff <= 0) this.frameAll(true); this.cam.update(dt, this.input); this.hud(dt); return; }
    const k = SPEEDS[this.speed];
    if (k > 0) {
      b.update(dt * k);
      this.o.tick?.(dt * k);
      for (const e of b.events) { this.view.onEvent(e); this.sound(e); }
      b.events.length = 0;
    }
    this.view.sync(dt * (k ? Math.min(k, 2) : 0.0001), this.cam.target);
    this.cam.update(dt, this.input);
    if (!b.over) this.autoFrame(dt);
    this.hud(dt);
    if (b.over && !this.end) { this.endT += dt; if (this.endT > 0.6) this.showEnd(); }
  }
  /** the camera keeps the fight in view by itself (it reframed only on Z): every 1.5 s, unless the player moved, turned
   *  or zoomed it in the last 5 s or follows a ship, it reframes once a live ship has left the open window */
  private camMark = { x: 0, z: 0, d: 0, yaw: 0 }; private manualT = -99; private autoT = 0; private clock = 0;
  private autoFrame(dt: number) {
    const C = this.cam, m = this.camMark; this.clock += dt;
    if (Math.abs(C.goal.x - m.x) > 0.5 || Math.abs(C.goal.z - m.z) > 0.5 || Math.abs(C.distGoal - m.d) > 0.5 || Math.abs(C.yawGoal - m.yaw) > 1e-3) this.manualT = this.clock;
    if (this.follow < 0 && this.clock - this.manualT > 5 && (this.autoT -= dt) <= 0) {
      this.autoT = 1.5;
      const v = new THREE.Vector3();
      if (this.b.ships.some((q) => q.alive && !q.escaped && (v.set(q.x, 0, q.z).project(C.cam), v.z > 1 || v.x < -0.56 || v.x > 0.58 || v.y < -0.7 || v.y > 0.5))) this.frameAll();
    }
    m.x = C.goal.x; m.z = C.goal.z; m.d = C.distGoal; m.yaw = C.yawGoal;
  }
  /** swing the camera over every ship still in the fight (Z, and once a QA fast-forward ends): fits them, through the
   *  real perspective, into the open middle of the screen between the side panels */
  frameAll(snap = false) {
    const live = this.b.ships.filter((q) => q.alive && !q.escaped); if (!live.length) return;
    const C = this.cam, cam = C.cam.clone(), v = new THREE.Vector3(), dMax = Math.min(C.maxDist, 470);
    // the open window in NDC: right of FLEET, left of CONTACTS, under ENGAGEMENT, over ORDERS
    const W = { x0: -0.5, x1: 0.52, y0: -0.62, y1: 0.42 }, cx = (W.x0 + W.x1) / 2, cy = (W.y0 + W.y1) / 2;
    const fitTo = (list: typeof live) => {
      // start high: from too close, a ship behind the lens projects to nonsense and the fit runs away
      let tx = list.reduce((a, q) => a + q.x, 0) / list.length, tz = list.reduce((a, q) => a + q.z, 0) / list.length, d = dMax, fit = 1;
      for (let it = 0; it < 24; it++) {
        const p = C.pitch(d);
        cam.position.set(tx + Math.sin(C.yaw) * Math.cos(p) * d, Math.sin(p) * d, tz + Math.cos(C.yaw) * Math.cos(p) * d);
        cam.lookAt(tx, 0.5, tz); cam.updateMatrixWorld();
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        let bad = false;
        for (const q of list) { v.set(q.x, 0, q.z).project(cam); if (Math.abs(v.z) > 1) bad = true; v.x = THREE.MathUtils.clamp(v.x, -3, 3); v.y = THREE.MathUtils.clamp(v.y, -3, 3); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
        // zoom so the spread (plus a ship's margin) fills ~80% of the window, then slide the middle of it to the window's middle
        fit = Math.max((x1 - x0 + 0.12) / ((W.x1 - W.x0) * 0.8), (y1 - y0 + 0.16) / ((W.y1 - W.y0) * 0.8));
        if (bad) fit = Math.max(fit, 3);
        d = THREE.MathUtils.clamp(d * Math.pow(fit, 0.85), 180, dMax);
        const ox = THREE.MathUtils.clamp((x0 + x1) / 2 - cx, -1, 1), oy = THREE.MathUtils.clamp((y0 + y1) / 2 - cy, -1, 1), hw = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
        const a = ox * hw * cam.aspect * 0.8, b = oy * hw * 0.9, sy = Math.sin(C.yaw), cy2 = Math.cos(C.yaw);
        tx += cy2 * a - sy * b; tz += -sy * a - cy2 * b;
      }
      return { tx, tz, d, fit };
    };
    let r = fitTo(live);
    if (r.fit > 1.08 && live.length > 1) {
      // too spread to read at once: frame the biggest knot (ships within a window's reach of one another; ours break ties)
      let best = live, score = -1;
      for (const s0 of live) {
        const set = live.filter((q) => ((q.x - s0.x) / 150) ** 2 + ((q.z - s0.z) / 95) ** 2 < 1);
        const k = set.length + set.filter((q) => q.side === 0).length * 0.1 + this.b.debris.filter((dd) => !dd.taken && ((dd.x - s0.x) / 150) ** 2 + ((dd.z - s0.z) / 95) ** 2 < 1).length * 0.01;
        if (k > score) { score = k; best = set; }
      }
      r = fitTo(best);
    }
    const B = C.bounds; C.distGoal = r.d; C.lookAt(THREE.MathUtils.clamp(r.tx, B.x0, B.x1), THREE.MathUtils.clamp(r.tz, B.z0, B.z1), snap);
    if (snap) C.dist = r.d;
  }
  private sound(e: BEvent) {
    const T = this.cam.target, d = (x: number, z: number) => Math.hypot(x - T.x, z - T.z) * 0.35 + this.cam.dist * 0.25;
    switch (e.k) {
      case 'fire': {
        const dd = d(e.x, e.z);
        if (e.w === 'heavy_cannon') fsfx('heavy', { vol: 0.5, rate: 0.85, dist: dd, gap: 0.06 });
        else if (e.w === 'pd_gun') fsfx('pd', { vol: 0.18, rate: 1.5, dist: dd, gap: 0.05 });
        else fsfx('gun', { vol: 0.28, rate: 1.4, dist: dd, gap: 0.035 });
        break;
      }
      case 'launch': fsfx('launch', { vol: 0.45, dist: d(e.x, e.z), gap: 0.15 }); fsfx('whoosh', { vol: 0.25, dist: d(e.x, e.z), gap: 0.2 }); break;
      case 'hit': if (e.shield) fsfx('shield', { vol: e.heavy ? 0.45 : 0.25, dist: d(e.x, e.z), gap: 0.05 }); else fsfx(e.heavy ? 'crunch' : 'hull', { vol: e.heavy ? 0.5 : 0.32, dist: d(e.x, e.z), gap: 0.05 }); break;
      case 'boom': fsfx('boom', { vol: Math.min(1, 0.35 + e.size * 0.35), rate: e.size > 1.2 ? 0.8 : 1.2, dist: d(e.x, e.z) * 0.6, gap: 0.08 }); this.cam.shake(Math.min(2.4, e.size * 0.9), 0.35 + e.size * 0.1); break;
      case 'die': { const s = this.b.ships[e.s]; fsfx('crunch', { vol: 0.8 }); fsfx(s.side === 0 ? 'dark' : 'sting', { vol: 0.55, gap: 0.5 }); this.cam.shake(3, 0.7); if (s.side === 0) fsfx('klaxon', { vol: 0.4, gap: 2 }); break; }
      case 'loose': fsfx('tear', { vol: 0.55, gap: 0.1 }); break;
      case 'escape': fsfx('whoosh', { vol: 0.6 }); fsfx('static', { vol: 0.3 }); break;
      case 'intercept': fsfx('pd', { vol: 0.35, rate: 0.7, dist: d(e.x, e.z) }); break;
      case 'salvage': fsfx('clank', { vol: 0.45, gap: 0.15 }); fsfx('winch', { vol: 0.25, gap: 0.6 }); break;
      case 'ram': fsfx('ram', { vol: 0.8, dist: d(e.x, e.z) }); this.cam.shake(1.4, 0.4); break;
      case 'shieldDown': { const s = this.b.ships[e.s]; fsfx('shieldDown', { vol: 0.45, gap: 0.3 }); if (s.side === 0) fsfx('beephi', { vol: 0.35, gap: 0.6 }); break; }
    }
  }
  private hud(dt: number) {
    const b = this.b;
    if (!this.eng) return;
    // strength
    const wa = b.worthOf(0) / this.w0, wb = b.worthOf(1) / this.w1;
    ledBar(this.eng.a, 160, 10, wa, '#62e8d8', '#0f2e30', { segs: 20, blink: wa < 0.25 && wa > 0 });
    ledBar(this.eng.b, 160, 10, wb, '#ff6a4a', '#3a120c', { segs: 20, blink: wb < 0.25 && wb > 0 });
    this.eng.t.textContent = mmss(b.t);
    const n0 = b.live(0).length, n1 = b.live(1).length;
    this.eng.ha.textContent = `${n0} ${n0 === 1 ? 'HULL' : 'HULLS'}`; this.eng.hb.textContent = `${n1} ${n1 === 1 ? 'HULL' : 'HULLS'}`;
    // cards
    for (const s of b.ships) {
      const c = this.cards.get(s.i); if (!c) continue;
      const salv = b.debris.some((d) => !d.taken && d.tractor === s.i);
      let st = '', tone: 'ok' | 'warn' | 'bad' | 'dim' = 'ok';
      if (!s.alive) { st = 'DESTROYED'; tone = 'bad'; }
      else if (s.escaped) { st = s.side === 0 ? 'JUMPED OUT' : 'GOT AWAY'; tone = 'dim'; }
      else if (s.side === 1) { const t = b.ships[s.ai.target]; st = s.flee ? 'RUNNING FOR THE EDGE' : t ? `ENGAGING ${t.name}` : 'HUNTING'; tone = s.flee ? 'warn' : 'bad'; }
      else if (s.order.k === 'retreat') { st = 'RETREATING'; tone = 'warn'; }
      else if (s.order.k === 'move') { st = 'MOVING'; }
      else if (s.order.k === 'attack') { st = `ATTACKING ${b.ships[s.order.t]?.name ?? ''}`; tone = 'warn'; }
      else if (salv) { st = 'TRACTOR: HAULING SALVAGE'; }
      else { const t = b.ships[s.ai.target]; st = t && t.alive && !t.escaped ? `HOLDING · FIRING ON ${t.name}` : 'HOLDING'; }
      if (s.alive && s.hull / s.maxHull < 0.25 && !s.escaped) { st = 'HULL CRITICAL · ' + st; tone = 'bad'; }
      c.set({ hull: s.hull, maxHull: s.maxHull, shield: s.shield, maxShield: s.maxShield, missiles: s.missiles, magazine: CLASSES[s.cls].magazine, status: st, tone, sel: this.view.sel.has(s.i), dead: !s.alive || s.escaped });
    }
    // salvage tally
    const adrift = b.debris.filter((dd) => !dd.taken).length;
    const key = Object.entries(b.taken).map(([g, v]) => `${g}${v}`).join('|') + '#' + adrift;
    this.salP.style.display = key !== '#0' ? '' : 'none';
    if (key !== this.salLast) {
      this.salLast = key; this.salEl.textContent = '';
      const list = Object.entries(b.taken).filter(([, v]) => (v ?? 0) > 0) as [GoodId, number][];
      if (!list.length) { const it = elx('span', 'it', this.salEl); const ic = px(goodIcon('salvage'), 1); ic.style.opacity = '0.45'; it.append(ic); elx('span', 'mr-st', it, `${adrift} ADRIFT`).style.color = '#8e9190'; }
      for (const [g, v] of list) { const it = elx('span', 'it', this.salEl); it.append(px(goodIcon(g), 1)); elx('span', 'k7-t16', it, String(v)); bindTip(it, () => ({ title: GOODS[g].name, desc: GOODS[g].desc })); pop(it, 0.6); }
    }
    // hint
    const sel = [...this.view.sel];
    this.hint.textContent = this.mode === 'move' ? 'CLICK WHERE TO GO' : this.mode === 'attack' ? 'CLICK AN ENEMY' : sel.length ? `${sel.length} SELECTED · RMB ORDERS · Z VIEW` : 'DRAG TO SELECT · TAB ALL · Z VIEW';
    // world tags
    for (const s of b.ships) {
      let t = this.tagEls.get(s.i);
      if (!t) {
        const e = elx('div', 'fl-tag ship bt ' + (s.side === 0 ? 'me' : 'foe'), this.tags);
        elx('span', 'mr-st', e, s.name);
        const hb = elx('div', 'hb', e), h = elx('canvas', '', hb), sh = elx('canvas', '', hb);
        t = { e, h, s: sh, last: '' }; this.tagEls.set(s.i, t);
      }
      const show = s.alive && !s.escaped;
      const p = show ? this.project(this.view.shipAt(s.i, this.V)) : { x: 0, y: 0, on: false };
      if (!p.on) { t.e.style.display = 'none'; continue; }
      t.e.style.display = ''; t.e.style.left = Math.round(p.x) + 'px'; t.e.style.top = Math.round(p.y - this.pxRadius(s.r) * 0.6 - 6) + 'px';
      const k = `${Math.round(s.hull / s.maxHull * 17)}|${Math.round(s.shield / s.maxShield * 17)}`;
      if (k !== t.last) { t.last = k; const hf = s.hull / s.maxHull, [hc, hd] = HULL_COL(hf); ledBar(t.h, 34, 4, hf, hc, hd, { segs: 8 }); ledBar(t.s, 34, 4, s.shield / s.maxShield, SHIELD_COL[0], SHIELD_COL[1], { segs: 8 }); }
    }
    void dt;
  }

  // ---------------------------------------------------------------- the end
  private showEnd() {
    const b = this.b, r = b.over!; hideTip(); this.frameAll();
    const won = r.winner === 0;
    // what CLAIM would bring in: hauled plus everything still drifting
    const goods: Partial<Record<GoodId, number>> = { ...b.taken };
    if (won) for (const d of b.debris) if (!d.taken) for (const [g, v] of Object.entries(d.loot)) goods[g as GoodId] = (goods[g as GoodId] ?? 0) + (v ?? 0);
    const title = won ? (r.reason === 'escaped' ? 'THEY RAN' : 'VICTORY') : r.reason === 'retreat' ? 'WITHDRAWN' : r.winner === -1 ? 'STALEMATE' : 'FLEET LOST';
    const p = panel({ title, tone: won ? 'gun' : 'red', lamps: won ? ['green', 'green'] : ['red', 'red'], cls: 'fl-loot fl-aar', hazard: !won, serial: 'AAR', stencil: this.o.place });
    const big = elx('div', 'big', p.body);
    const line = won ? (r.reason === 'escaped' ? 'The trader jumped out with what was left of its hold.' : `${this.o.place} is quiet. The field is yours.`) : r.reason === 'retreat' ? 'The fleet jumped clear. The enemy holds the field.' : r.winner === -1 ? 'Neither side could finish it. The fleet pulls back.' : 'The fleet is gone.';
    elx('span', 'k7-t32' + (won ? '' : ' bad'), big, won ? 'THE FIELD IS YOURS' : r.reason === 'retreat' ? 'FLEET WITHDRAWN' : 'DEFEAT');
    elx('span', 'mr-st', big, line);
    const st = elx('div', 'stats', p.body);
    const cell = (k: string, v: string) => { const c = elx('div', 'c fl-well', st); elx('span', 'k7-t16', c, v); elx('span', 'mr-st', c, k); };
    cell('TIME', mmss(r.t)); cell('KILLS', String(r.kills)); cell('HULLS LOST', String(r.lost)); cell('BOUNTY', won ? `${r.loot.credits} CR` : '-');
    if (won) {
      p.section('SALVAGE IN THE FIELD', `${b.debris.filter((d) => !d.taken).length + b.takenN} PIECES`);
      const gl = elx('div', 'goods fl-well', p.body);
      const list = Object.entries(goods).filter(([, v]) => (v ?? 0) > 0) as [GoodId, number][];
      if (!list.length) elx('span', 'mr-st', gl, 'NOTHING WORTH HAULING');
      list.forEach(([g, v], i) => {
        const it = elx('div', 'it', gl); it.append(px(goodIcon(g), 1)); elx('span', 'k7-t16', it, `${v}`); elx('span', 'mr-st', it, GOODS[g].name);
        bindTip(it, () => ({ title: GOODS[g].name, desc: GOODS[g].desc, rows: [['UNITS', v, GOODS[g].unit], ['BASE PRICE', GOODS[g].price, 'CR']] }));
        it.style.opacity = '0'; setTimeout(() => { it.style.opacity = '1'; pop(it, 0.8); fsfx('clank', { vol: 0.25, gap: 0 }); }, 250 + i * 140);
      });
    }
    const keys = elx('div', 'keys', p.body); keys.style.cssText = 'display:flex;gap:10px;justify-content:center;margin-top:4px';
    keys.append(pkey(won ? 'CLAIM' : 'CONTINUE', () => this.finish(), { h: 38, w: 150, lamp: won ? 'green' : 'amber', sound: 'confirm' }));
    // docked at the side: the battlefield (the wrecks, the salvage drifting) stays in view behind the report
    // the fight is over: the contacts and the orders fold away for it
    for (const q of document.querySelectorAll<HTMLElement>('.fl-hud .fl-foe, .fl-hud .fl-ord')) q.style.visibility = 'hidden';
    const m = elx('div', 'fl-modal fl-side', document.body); m.append(p.el);
    this.end = p; (this.end as Panel & { modal?: HTMLDivElement }).modal = m;
    pop(p.el, 0.6);
    fsfx(won ? 'sting' : 'dark', { vol: 0.7 });
    if (won) fsfx('chime', { vol: 0.4 });
  }
  /** CLAIM / CONTINUE: sweep what is left, hand the result back, close */
  private finish() {
    if (this.done) return; this.done = true;
    const r = this.b.claim();
    fsfx('winch', { vol: 0.5 });
    this.engine.pop();
    this.o.onDone(r);
  }
  /** QA: the result as it stands */
  get result() { return this.b.over; }

  render(post: Post, t: number) {
    resetGrade(post.grade);
    post.grade.bloom = 0.7; post.grade.sat = 1.06; post.grade.vig = 0.38;
    post.U.uFade.value = this.view.ready ? 0 : 1; (post.U.uFadeCol.value as THREE.Color).setRGB(0, 0, 0);
    post.render(this.view.scene, this.cam.cam, undefined, t);
  }
  resize(w: number, h: number) { this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix(); this.view.resize(h / (this.engine.pxRatio || 1), this.cam.cam.fov); }
  suspend() { this.root.style.display = 'none'; this.tags.style.display = 'none'; bed('engine', false); }
  resume() { this.root.style.display = ''; this.tags.style.display = ''; bed('engine', true, 0.16); }
  dispose() {
    for (const f of this.off) f();
    for (const p of this.panels) p.dispose();
    if (this.end) { this.end.dispose(); (this.end as Panel & { modal?: HTMLDivElement }).modal?.remove(); }
    this.root.remove(); this.tags.remove(); this.box.remove(); hideTip();
    bed('engine', false); bed('radio', false);
    this.view.dispose();
    this.engine.post.U.uFade.value = 0;
  }
}
