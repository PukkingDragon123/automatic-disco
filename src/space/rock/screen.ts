// The asteroid base screen (MERIDIAN's game): the sim (sim.ts), its 3D view (view.ts) under the shared RTS camera
// (src/app/rtsCam.ts: WASD / edges pan, Q / E turn, wheel zoom, middle-drag pan), the HUD (src/space/ui/hud.ts) and the
// tools: DIG (drag over rock; right-drag clears marks), a machine from the build bar (a hologram ghost on the footprint;
// R turns it; click places; it stays armed), a ROOM (drag a rectangle over dug floor), SCRAP (click a building). A plain
// click selects a machine, a crew member, a drone or a tile; hovering shows a tooltip. Sim events become juice: dust
// and chips at the dig face, sparks at a site, a squash-and-stretch bounce when a machine lands and when it finishes,
// a soft camera shake, recorded sounds. Saves every 20 s and on every goal through `o.save`.
// Keys: SPACE pause, [ ] speed, G dig, X scrap, 1-9 machines, R turn, O / P / H layers, F follow the selection, ESC back.
import * as THREE from 'three';
import type { Engine, Screen } from '../../app/engine';
import type { Input } from '../../app/input';
import { RtsCam } from '../../app/rtsCam';
import { type Post, resetGrade } from '../../gfx/post';
import { showTip, hideTip, panel, pkey, type Panel } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { toast } from '../../ui/kit';
import { portraitRenderer } from '../../limbo/human/portrait';
import { N, K, TILE, DIGGABLE, HARD } from './grid';
import { BUILD, ROOMS, DRONES } from '../data/build';
import { GOALS } from '../data/goals';
import { ROSTER } from '../crew/roster';
import type { Base, BaseSave } from './sim';
import { BaseView, CREST, fpCentre, type Overlay } from './view';
import { Bot } from './bot';
import { taskLabel } from './agents';
import { Hud, type HudHost, type Tool, type Sel } from '../ui/hud';
import { sfx, preloadSfx, ambience } from './audio';
import { installMeridianCSS, preloadIcons } from '../ui/theme';
import { hooks } from '../hooks';
import { settingsOpen } from '../ui/settings';

export interface BaseScreenOpts {
  save?: (s: BaseSave) => void;
  /** the mission is lost: NEW MISSION / TITLE from the game-over panel */
  onNew?: () => void; onTitle?: () => void;
  /** the mission is lost: the composed lose screen (src/space/ui/ending.ts) instead of the plain panel */
  onLose?: (why: string) => void;
  /** the SETTINGS screen (the HUD's CFG key, Esc with nothing selected) */
  onSettings?: () => void;
  /** QA: the autopilot plays */
  auto?: boolean;
}
const SPEEDS = [0, 1, 2, 3];

export class BaseScreen implements Screen, HudHost {
  readonly cam: RtsCam;
  readonly view: BaseView;
  hud: Hud | null = null;
  bot: Bot | null = null;
  speed = 1;
  tool: Tool = { k: 'select' };
  hint = '';
  private err = ''; private errT = 0;
  private drag: { x0: number; y0: number; x1: number; y1: number; btn: number } | null = null;
  private off: (() => void)[] = [];
  private saveT = 0;
  private hoverT = 0; private hoverKey = ''; private tipT = 0;
  private over: Panel | null = null;
  private fade = 1;
  private ray = new THREE.Raycaster();
  private mouse = { x: -1, y: -1, in: false };

  constructor(readonly engine: Engine, readonly input: Input, readonly base: Base, readonly o: BaseScreenOpts = {}) {
    installMeridianCSS();
    portraitRenderer(engine.renderer);
    this.cam = new RtsCam(engine.w / engine.h);
    this.cam.minDist = 12; this.cam.maxDist = 96; this.cam.bounds = { x0: 8, z0: 8, x1: N * TILE - 8, z1: N * TILE - 8 };
    this.cam.dist = this.cam.distGoal = 34; this.cam.yaw = this.cam.yawGoal = 0;
    this.cam.cam.far = 1200; this.cam.cam.updateProjectionMatrix();
    const pod = base.buildings.find((q) => q.def === 'pod');
    const c = pod ? fpCentre(pod) : new THREE.Vector3(base.cx * TILE, 0, base.cy * TILE);
    this.cam.lookAt(c.x + 4, c.z + 2, true);
    this.view = new BaseView(base);
    if (o.auto) this.bot = new Bot(base);
    preloadSfx();
    // the HUD's icons are snapshots of the item models: load them first (a snapshot of a model still loading is blank)
    void Promise.all([this.view.load(), preloadIcons()]).then(() => {
      this.hud = new Hud(this);
      // a screen pushed over the base while it loaded (the star map, a battle) keeps it covered: suspend() ran before the HUD existed
      if (this.engine.screen !== this) { this.hud.root.style.setProperty('display', 'none'); this.hud.tags.style.setProperty('display', 'none'); } else ambience(true);
    });
    this.bindInput();
    hooks.base = this.api();
  }

  // ---------------------------------------------------------------- the R4 hook surface (src/space/hooks.ts)
  private api() {
    const b = this.base;
    return {
      seed: b.seed,
      time: () => b.t,
      stock: () => ({ ...b.res }),
      canPay: (c: Partial<Record<'ore' | 'ice' | 'carbon', number>>) => b.canAfford(c),
      pay: (c: Partial<Record<'ore' | 'ice' | 'carbon', number>>) => b.pay(c),
      give: (m: 'ore' | 'ice' | 'carbon', n: number) => { b.res[m] = Math.min(b.caps()[m], b.res[m] + n); },
      crew: () => b.crew.map((q) => ({ id: q.id, alive: q.alive, health: q.health })),
      drones: () => b.drones.map((q) => ({ id: q.id, kind: q.kind })),
      // the fleet's screens sit on top of this one (engine.push): they keep the rock's clock running through here
      tick: (dt: number) => { if (b.lost) return; this.bot?.update(dt); b.update(dt); this.events(); this.saveT += dt; if (this.saveT > 20) { this.saveT = 0; this.o.save?.(b.save()); } },
      lost: () => b.lost ?? null,
      settings: () => this.settings(),
    };
  }

  // ---------------------------------------------------------------- HudHost
  setSpeed(n: number) { this.speed = Math.max(0, Math.min(3, n)); }
  setOverlay(ov: Overlay) { this.view.overlay = ov; this.hud?.setLegend(ov); uiSfx('toggle', 0.4); }
  setTool(t: Tool) {
    this.tool = t; this.drag = null; this.view.setRect(null);
    if (t.k !== 'build') this.view.hideGhost();
    uiSfx(t.k === 'select' ? 'back' : 'select', 0.4);
  }
  settings() { this.o.onSettings?.(); }
  /** save the base now (SAVE & TITLE) */
  saveNow() { if (!this.base.lost) this.o.save?.(this.base.save()); }
  select(s: Sel | null, follow = false) {
    this.view.selected = s;
    if (follow && s?.kind === 'c') { const id = s.id as string; this.cam.followFn(() => this.view.crewWorld(id as never)); }
    else if (follow && s?.kind === 'd') { const id = s.id as number; this.cam.followFn(() => this.view.droneWorld(id)); }
  }
  project(v: THREE.Vector3) {
    const p = v.clone().project(this.cam.cam);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, on: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }
  camDist() { return this.cam.dist; }

  // ---------------------------------------------------------------- picking
  /** the tile under a screen point: the rock's cut face where it is solid, else the floor */
  tileAt(x: number, y: number): number {
    const r = this.cam.ray(x, y, this.ray), g = this.base.grid, hit = new THREE.Vector3();
    const at = (h: number) => { if (!r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), hit)) return -1; const tx = Math.floor(hit.x / TILE), ty = Math.floor(hit.z / TILE); return g.inb(tx, ty) ? g.idx(tx, ty) : -1; };
    const top = at(CREST);
    if (top >= 0 && g.kind[top] !== K.FLOOR && g.kind[top] !== K.VOID) return top;
    return at(0);
  }
  private pickThing(x: number, y: number): Sel | null {
    const b = this.base, P = new THREE.Vector3();
    let best: Sel | null = null, bd = 30;
    for (const c of b.crew) { const w = this.view.crewWorld(c.id, P); if (!w) continue; w.y = 1.1; const p = this.project(w), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = { kind: 'c', id: c.id }; } }
    for (const d of b.drones) { const w = this.view.droneWorld(d.id, P); if (!w) continue; w.y = 0.6; const p = this.project(w), dd = Math.hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; best = { kind: 'd', id: d.id }; } }
    if (best) return best;
    const i = this.tileAt(x, y); if (i < 0) return null;
    const o = b.grid.occ[i];
    if (o >= 0) return { kind: 'b', id: o };
    return b.grid.kind[i] === K.VOID ? null : { kind: 't', id: i };
  }

  // ---------------------------------------------------------------- input
  private bindInput() {
    const cv = this.engine.canvas;
    const down = (e: PointerEvent) => {
      if (this.base.lost || !this.view.ready || this.engine.screen !== this) return;
      this.cam.followFn(null);
      const i = this.tileAt(e.clientX, e.clientY); if (i < 0) return;
      const x = i % N, y = (i / N) | 0, t = this.tool;
      if (e.button === 2) {
        if (t.k === 'dig' || t.k === 'cancel') { this.drag = { x0: x, y0: y, x1: x, y1: y, btn: 2 }; return; }
        if (t.k !== 'select') { this.setTool({ k: 'select' }); return; }
        this.select(null); return;
      }
      if (e.button !== 0) return;
      if (t.k === 'dig' || t.k === 'room' || t.k === 'cancel') { this.drag = { x0: x, y0: y, x1: x, y1: y, btn: 0 }; return; }
      if (t.k === 'build') { this.placeAt(x, y); return; }
      const s = this.pickThing(e.clientX, e.clientY);
      this.select(s); if (s) uiSfx('select', 0.35);
    };
    const move = (e: PointerEvent) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.in = e.target === cv;
      if (!this.drag) return;
      const i = this.tileAt(e.clientX, e.clientY); if (i < 0) return;
      const x = i % N, y = (i / N) | 0;
      if (x !== this.drag.x1 || y !== this.drag.y1) { this.drag.x1 = x; this.drag.y1 = y; uiSfx('tick', 0.15); }
    };
    const up = (e: PointerEvent) => {
      const d = this.drag; if (!d || (e.button !== d.btn)) return;
      this.drag = null; this.view.setRect(null);
      const b = this.base, t = this.tool;
      if (t.k === 'dig') {
        const n = b.markRect(d.x0, d.y0, d.x1, d.y1, d.btn === 0);
        if (n) { uiSfx(d.btn === 0 ? 'confirm' : 'back', 0.45); sfx('pick', { vol: 0.25 }); } else this.fail(d.btn === 0 ? 'NOTHING TO DIG THERE' : 'NO MARKS THERE');
      } else if (t.k === 'room') {
        const r = b.canRoom(t.type, d.x0, d.y0, d.x1, d.y1);
        if (r) this.fail(r); else { b.drawRoom(t.type, d.x0, d.y0, d.x1, d.y1); uiSfx('confirm', 0.5); sfx('hammer', { vol: 0.35 }); }
      } else if (t.k === 'cancel') {
        let n = b.markRect(d.x0, d.y0, d.x1, d.y1, false);
        if (d.x0 === d.x1 && d.y0 === d.y1) {
          const o = b.grid.occ[b.grid.idx(d.x0, d.y0)];
          if (o >= 0 && b.deconstruct(o)) { n++; sfx('dump', { vol: 0.6 }); this.cam.shake(0.15, 0.2); }
          else { const r = b.roomOf(b.grid.idx(d.x0, d.y0)); if (r) { b.removeRoom(r.id); n++; } }
        }
        if (n) uiSfx('back', 0.5); else this.fail('NOTHING TO SCRAP THERE');
      }
    };
    const ctx = (e: Event) => e.preventDefault();
    cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); cv.addEventListener('contextmenu', ctx);
    this.off.push(() => { cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); cv.removeEventListener('contextmenu', ctx); });
    this.off.push(this.input.onKey((e) => this.key(e)));
  }
  private key(e: KeyboardEvent) {
    if (this.base.lost || this.engine.screen !== this || settingsOpen()) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === ' ') { this.speed = this.speed ? 0 : 1; uiSfx('switch', 0.4); e.preventDefault(); }
    else if (k === '[') this.setSpeed(this.speed - 1);
    else if (k === ']') this.setSpeed(this.speed + 1);
    else if (k === 'g') this.setTool(this.tool.k === 'dig' ? { k: 'select' } : { k: 'dig' });
    else if (k === 'x') this.setTool(this.tool.k === 'cancel' ? { k: 'select' } : { k: 'cancel' });
    else if (k === 'r' && this.tool.k === 'build') { this.tool = { ...this.tool, rot: (this.tool.rot + 1) % 4 }; uiSfx('tick', 0.4); }
    else if (k === 'o') this.setOverlay(this.view.overlay === 'o2' ? 'none' : 'o2');
    else if (k === 'p') this.setOverlay(this.view.overlay === 'power' ? 'none' : 'power');
    else if (k === 'h') this.setOverlay(this.view.overlay === 'water' ? 'none' : 'water');
    else if (k === 'f' && this.view.selected) this.select(this.view.selected, true);
    else if (k === 'm' && hooks.starmap?.open) hooks.starmap.open();
    else if (k === 'Escape') { if (this.tool.k !== 'select') this.setTool({ k: 'select' }); else if (this.view.selected) this.select(null); else this.settings(); }
    else if (/^[0-9]$/.test(k)) { const id = this.hud?.hotkey(k); if (id) this.setTool({ k: 'build', id, rot: 0 }); }
  }
  private fail(why: string) { this.err = why; this.errT = 2.5; uiSfx('error', 0.45); }
  private placeAt(x: number, y: number) {
    const t = this.tool; if (t.k !== 'build') return;
    const b = this.base, why = b.canPlace(t.id, x, y, t.rot);
    if (why) { this.fail(why); return; }
    const id = b.place(t.id, x, y, t.rot);
    if (id >= 0) { this.view.bounceB(id); sfx('place', { vol: 0.5 }); uiSfx('thudHeavy', 0.35); this.cam.shake(0.12, 0.18); const c = fpCentre(b.bld(id)!); this.view.fx.puff(c.x, c.z, 'rock'); }
  }

  // ---------------------------------------------------------------- frame
  update(dt: number) {
    const b = this.base;
    if (!this.view.ready) return;
    this.fade = Math.max(0, this.fade - dt * 1.5);
    if (!b.lost) {
      const k = SPEEDS[this.speed];
      if (k > 0) { this.bot?.update(dt * k); b.update(dt * k); }
    }
    this.events();
    this.view.sync(dt * (this.speed ? 1 : 0.0001));
    this.cam.update(dt, this.input);
    this.view.focus(this.cam.target.x, this.cam.target.z);
    this.toolTick(dt);
    this.view.updateSel();
    this.hoverTick(dt);
    this.hud?.update(dt);
    this.saveT += dt;
    if (this.saveT > 20 && !b.lost) { this.saveT = 0; this.o.save?.(b.save()); }
    if (b.lost && !this.over) this.gameOver();
  }
  private toolTick(dt: number) {
    const b = this.base, t = this.tool;
    this.errT -= dt; if (this.errT <= 0) this.err = '';
    const i = this.mouse.in ? this.tileAt(this.mouse.x, this.mouse.y) : -1;
    let col = '#ffffff';
    if (t.k === 'build' && i >= 0) {
      const d = BUILD[t.id], x = i % N, y = (i / N) | 0, sz = b.size(t.id, t.rot), why = b.canPlace(t.id, x, y, t.rot);
      this.view.setGhost(t.id, x, y, sz.w, sz.h, t.rot, !why, !!d.onCrust);
      this.hint = why ? `${d.name}: ${why}` : `${d.name}: CLICK TO PLACE · R TURNS IT · RMB TO STOP`;
      this.view.setCursor(-1);
    } else {
      if (t.k === 'build') this.view.hideGhost();
      if (t.k === 'dig') { col = '#de8f4e'; this.hint = this.drag ? `${this.drag.btn === 2 ? 'CLEAR' : 'MARK'} ${(Math.abs(this.drag.x1 - this.drag.x0) + 1) * (Math.abs(this.drag.y1 - this.drag.y0) + 1)} TILES` : 'DIG: DRAG OVER ROCK TO MARK IT · RIGHT-DRAG CLEARS MARKS'; }
      else if (t.k === 'room') { const r = ROOMS[t.type]; col = r.tint; this.hint = this.drag ? (b.canRoom(t.type, this.drag.x0, this.drag.y0, this.drag.x1, this.drag.y1) || `${r.name}: RELEASE TO LAY THE DECK`) : `${r.name}: DRAG A RECTANGLE OVER DUG FLOOR (NEEDS ${r.needs.map((q) => BUILD[q.id].name).join(', ')})`; }
      else if (t.k === 'cancel') { col = '#ff5a3a'; this.hint = 'SCRAP: CLICK A BUILDING OR A ROOM · DRAG TO CLEAR DIG MARKS'; }
      else this.hint = i >= 0 ? this.tileHint(i) : 'G DIG · 1-9 BUILD · O P H LAYERS · SPACE PAUSE';
      this.view.setCursor(i, col);
    }
    if (this.err) this.hint = this.err;
    if (this.drag) {
      const d = this.drag, top = t.k === 'dig' || (t.k === 'cancel' && DIGGABLE(b.grid.kind[b.grid.idx(d.x0, d.y0)]));
      this.view.setRect({ x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, col: t.k === 'room' ? parseInt(ROOMS[t.type].tint.slice(1), 16) : d.btn === 2 || t.k === 'cancel' ? 0xff5a3a : 0xde8f4e, top });
    }
  }
  private tileHint(i: number) {
    const g = this.base.grid, k = g.kind[i];
    if (k === K.FLOOR) return `TUNNEL · AIR ${Math.round(g.o2[i] * 100)}%`;
    if (HARD[k]) return `${['', 'ROCK', 'ORE VEIN', 'ICE', 'CARBON SEAM'][k]}${g.mark[i] ? ' · MARKED' : ''} · G TO DIG`;
    return k === K.CRUST ? 'CRUST · SOLAR WINGS MOUNT HERE' : '';
  }
  private hoverTick(dt: number) {
    if (!this.mouse.in || this.drag || this.tool.k !== 'select') { if (this.hoverKey) { hideTip(); this.hoverKey = ''; } return; }
    const s = this.pickThing(this.mouse.x, this.mouse.y);
    const key = s && s.kind !== 't' ? `${s.kind}:${s.id}` : '';
    if (key !== this.hoverKey) { this.hoverKey = key; this.hoverT = 0; this.tipT = 0; hideTip(); }
    if (!s || s.kind === 't') return;
    this.hoverT += dt;
    // shown after a short dwell, refreshed a few times a second (the values are live)
    if (this.hoverT < 0.35) return;
    this.tipT -= dt; if (this.tipT > 0) return;
    this.tipT = 0.3;
    const b = this.base, at = { x: this.mouse.x, y: this.mouse.y };
    if (s.kind === 'c') { const c = b.crew.find((q) => q.id === s.id)!; showTip({ title: ROSTER[c.id].short.toUpperCase(), sub: ROSTER[c.id].job, status: [c.alive ? taskLabel(b, c.task, c.carry) : `DEAD: ${c.cause}`, c.alive ? 'info' : 'bad'], rows: [['HEALTH', Math.round(c.health), '%'], ['FED', Math.round(100 - c.hunger), '%'], ['REST', Math.round(c.energy), '%']], hint: [['LMB', 'select'], ['F', 'follow']] }, at); }
    else if (s.kind === 'd') { const d = b.drones.find((q) => q.id === s.id); if (d) showTip({ title: DRONES[d.kind].name, status: [d.task ? d.task.k.toUpperCase() : 'PARKED', 'info'], rows: [['BATTERY', Math.round(d.battery * 100), '%']] }, at); }
    else { const q = b.bld(s.id as number); if (q) { const d = q.def === 'pod' ? null : BUILD[q.def]; showTip({ title: d ? d.name : 'LANDER', sub: q.done ? (q.run > 0.05 ? 'RUNNING' : 'IDLE') : `SITE ${Math.floor((q.prog / (d?.work ?? 1)) * 100)}%`, desc: d?.desc, hint: [['LMB', 'select']] }, at); } }
  }

  // ---------------------------------------------------------------- sim events -> juice
  private events() {
    const b = this.base, v = this.view, P = new THREE.Vector3(), T = this.cam.target;
    const dist = (p: THREE.Vector3) => Math.hypot(p.x - T.x, p.z - T.z);
    const matOf = (i: number) => { const k = b.grid.kind[i]; return k === K.ICE ? 'ice' : k === K.ORE ? 'ore' : k === K.CARBON ? 'carbon' : 'rock'; };
    for (const e of b.events) {
      switch (e.k) {
        case 'work': {
          const p = v.tileWorld(e.i, P);
          if (e.what === 'dig') {
            const who = b.crew.find((c) => c.task?.k === 'dig' && c.task.target === e.i) ?? b.drones.find((d) => d.task?.k === 'dig' && d.task.target === e.i);
            const tw = who ? { x: who.x * TILE, z: who.y * TILE } : undefined;
            const toward = tw ? new THREE.Vector3(tw.x, 0, tw.z).sub(p).normalize().multiplyScalar(0.95) : new THREE.Vector3();
            v.fx.dig(p.x + toward.x, 0.9, p.z + toward.z, matOf(e.i), tw);
            sfx('pick', { dist: dist(p), vol: 0.45, gap: 0.12 });
          } else if (e.what === 'build') {
            const q = b.grid.occ[e.i] >= 0 ? b.bld(b.grid.occ[e.i]) : null;
            const c = q ? fpCentre(q, P) : p;
            v.fx.sparks(c.x + (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 0.9, c.z + (Math.random() - 0.5) * 1.2, 0.7);
            sfx(Math.random() < 0.5 ? 'weld' : 'hammer', { dist: dist(c), vol: 0.3, gap: 0.2 });
          } else if (e.what === 'haul') { v.fx.puff(p.x, p.z, 'rock'); sfx('plop', { dist: dist(p), vol: 0.35, gap: 0.15 }); }
          break;
        }
        case 'dug': { const p = v.tileWorld(e.i, P); v.fx.breakTile(p.x, p.z, e.mat === 'ice' ? 'ice' : e.mat); sfx(e.mat === 'ice' ? 'breakIce' : 'crack', { dist: dist(p), vol: 0.55, gap: 0.1 }); if (dist(p) < 30) this.cam.shake(0.08, 0.15); break; }
        case 'placed': break;
        case 'built': {
          const q = b.bld(e.b); if (!q) break;
          const c = fpCentre(q, P); v.bounceB(e.b); v.fx.finish(c.x, c.z, Math.max(q.w, q.h) * 0.9);
          sfx('built', { dist: dist(c), vol: 0.7 }); this.cam.shake(0.22, 0.3);
          if (q.def !== 'pod') toast(`<b>${BUILD[q.def].name}</b> is up.`, 'good', 2600);
          break;
        }
        case 'room': { const r = b.rooms.find((q) => q.id === e.r); if (r) { toast(`The <b>${ROOMS[r.type].name}</b> deck is laid. ${b.roomWorks(r) ? 'The room works.' : 'Fit it out and close it off with bulkheads.'}`, 'good'); sfx('chime', { vol: 0.5 }); } break; }
        case 'drone': { const d = b.drones.find((q) => q.id === e.d); if (d) { toast(`<b>${DRONES[d.kind].name}</b> rolls off the bay.`, 'good', 4000); sfx('servo', { vol: 0.7 }); this.cam.shake(0.15, 0.3); } break; }
        case 'part': sfx('relay', { vol: 0.4, gap: 0.3 }); break;
        case 'death': toast(`<b>${ROSTER[e.crew].name}</b> is dead: ${e.cause.toLowerCase()}.`, 'warn', 7000); sfx('dark', { vol: 0.8 }); sfx('klaxon', { vol: 0.5 }); this.cam.shake(0.3, 0.5); break;
        case 'goal': {
          const g = GOALS.find((q) => q.id === e.goal);
          if (g) toast(`Objective met: <b>${g.title}</b>.${g.unlock.length ? ' New builds unlocked.' : ''}`, 'story', 4200);
          sfx('sting', { vol: 0.55 }); this.o.save?.(b.save());
          hooks.onGoal?.(e.goal);
          break;
        }
        case 'alert': toast(e.text, e.level === 'bad' ? 'warn' : 'info'); break;
        case 'lose': sfx('alarm', { vol: 0.7 }); break;
      }
    }
    b.events.length = 0;
  }

  // ---------------------------------------------------------------- lose
  private gameOver() {
    const b = this.base;
    if (this.o.onLose) { this.o.save?.(b.save()); this.o.onLose(b.lost ?? 'THE MISSION IS LOST'); return; }
    const p = panel({ title: 'MISSION LOST', tone: 'red', lamps: ['red', 'red'], cls: 'mr-over', hazard: true, stencil: 'UNAA MERIDIAN · CASUALTY REPORT' });
    p.el.style.position = 'fixed'; p.el.style.zIndex = '70';
    const h = document.createElement('span'); h.className = 'k7-t32'; h.textContent = b.lost ?? ''; p.body.append(h);
    p.kv('SURVIVED', `SOL ${Math.floor(b.t / 150) + 1}, ${Math.floor(b.t / 60)} MIN ${Math.floor(b.t % 60)} S`);
    p.kv('OBJECTIVES MET', `${b.goal} / ${GOALS.length}`);
    p.kv('TUNNELS DUG', b.dugTotal, { unit: 'tiles' });
    for (const c of b.crew) p.status(`${ROSTER[c.id].name}: ${c.alive ? 'ALIVE' : c.cause}`, c.alive ? 'ok' : 'bad');
    const keys = document.createElement('div'); keys.className = 'keys'; p.body.append(keys);
    keys.append(pkey('NEW MISSION', () => this.o.onNew?.(), { h: 36, lamp: 'green', sound: 'confirm' }), pkey('TITLE', () => this.o.onTitle?.(), { h: 36, lamp: 'amber', sound: 'back' }));
    document.body.append(p.el);
    this.over = p;
    this.o.save?.(b.save());
  }

  // ---------------------------------------------------------------- render
  render(post: Post, t: number) {
    resetGrade(post.grade);
    post.grade.bloom = 0.5; post.grade.sat = 1.08; post.grade.vig = 0.32;
    const ov = this.view.overlay !== 'none';
    if (ov) post.grade.sat = 0.75;
    post.U.uFade.value = this.view.ready ? this.fade : 1; (post.U.uFadeCol.value as THREE.Color).setRGB(0, 0, 0);
    post.render(this.view.scene, this.cam.cam, undefined, t);
  }
  resize(w: number, h: number) { this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix(); }
  suspend() { ambience(false); hideTip(); this.hud?.root.style.setProperty('display', 'none'); this.hud?.tags.style.setProperty('display', 'none'); }
  resume() { ambience(true); this.hud?.root.style.removeProperty('display'); this.hud?.tags.style.removeProperty('display'); }
  dispose() {
    for (const f of this.off) f();
    this.hud?.dispose(); this.over?.dispose(); hideTip();
    ambience(false);
    this.view.dispose();
    this.engine.post.U.uFade.value = 0;
    if (hooks.base) hooks.base = null;
  }
}
