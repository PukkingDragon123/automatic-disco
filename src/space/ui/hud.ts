// The asteroid base HUD (V9: detailed and handmade, readable, not overwhelming). Kit housings throughout:
//   LIFE SUPPORT (top left)  O2, water, power, food gauges: a model icon, the value, an LED bar, a trend arrow (per
//                            minute, from the sim's history), a tooltip with what makes and uses it; ore, ice, carbon below
//   CLOCK (top centre)       sol and sun beside two rows: pause / 1x / 2x / 3x and SETTINGS; the O2 / power / water
//                            overlay keys (ONI layers) and the star MAP
//   OBJECTIVE (top right)    the goal in the mission's voice, its progress, the builds it unlocks; alerts under it
//   CREW (left)              a card each: portrait, name, job, what they are doing, five need bars (air, food, rest,
//                            health, morale); click to select and follow
//   BUILD (bottom)           dig and deconstruct tools, the unlocked machines by category (the next locked one as a
//                            silhouette), the room types; a hint line says what the tool does or why it cannot
//   INFO (bottom right)      the selected machine / room / crew member / drone / tile, live, with its actions
// World tags (crew names when close, overlay figures on machines, site progress) ride over the 3D view.
import * as THREE from 'three';
import { panel, pkey, slot, bindTip, kv, status, type Panel, type PKey, type Slot, type TipContent, type StatusKind } from '../../ui/kit/panel';
import { uiSfx } from '../../ui/kit/sound';
import { pop } from '../../ui/kit/juice';
import { portrait } from '../../limbo/human/portrait';
import { RES, LIFE, MATS, type ResK } from '../data/res';
import { BUILD, ROOMS, ROOM_IDS, DRONES, PARTS, type BuildId, type RoomType, type DroneKind, type Cat } from '../data/build';
import { GOALS } from '../data/goals';
import { CREW_SHEET, TRAIT, STATS, STAT_NAME, STAT_DESC } from '../data/crew';
import { ROSTER, type CrewId } from '../crew/roster';
import { N, K, KIND_NAME, HARD } from '../rock/grid';
import { DAY, type Base, type Building, type Crew } from '../rock/sim';
import { taskLabel } from '../rock/agents';
import { TILE } from '../rock/grid';
import type { BaseView, Overlay } from '../rock/view';
import { installMeridianCSS, resIcon, buildIcon, glbIcon, px, trendArrow, ledBar, pips } from './theme';
import { hooks } from '../hooks';

export type Tool = { k: 'select' } | { k: 'dig' } | { k: 'cancel' } | { k: 'build'; id: BuildId; rot: number } | { k: 'room'; type: RoomType };
export type Sel = { kind: 'b' | 'c' | 'd' | 't'; id: number | string };
export interface HudHost {
  base: Base; view: BaseView;
  speed: number; setSpeed(n: number): void;
  setOverlay(o: Overlay): void;
  tool: Tool; setTool(t: Tool): void;
  select(s: Sel | null, follow?: boolean): void;
  project(v: THREE.Vector3): { x: number; y: number; on: boolean };
  camDist(): number;
  hint: string;
  /** the SETTINGS screen (src/space/ui/settings.ts), paused under it */
  settings?(): void;
}

const CATS: [Cat, string][] = [['life', 'LIFE'], ['power', 'POWER'], ['crew', 'CREW'], ['robots', 'ROBOTS']];
const ORDER: BuildId[] = ['ice_melter', 'electrolyzer', 'water_tank', 'hydroponics', 'solar', 'battery', 'rtg', 'bunk', 'mess_table', 'lab_bench', 'med_bed', 'storage_rack', 'door', 'drone_bay', 'fabricator'];
const NEEDS: { k: 'air' | 'food' | 'rest' | 'hp' | 'mood'; st: string; col: string; dark: string; desc: string }[] = [
  { k: 'air', st: 'AIR', col: '#95ccb0', dark: '#1a3a32', desc: 'The air on the tile they stand on. Under 30% they go looking for better; under 18% they suffocate.' },
  { k: 'food', st: 'FOOD', col: '#a8d09d', dark: '#1a3a1c', desc: 'Fed. They eat at a mess table or the lander when it drops; starving hurts.' },
  { k: 'rest', st: 'REST', col: '#6f99c5', dark: '#15264f', desc: 'Rest. They sleep in a bunk (faster in working quarters) or on the lander floor.' },
  { k: 'hp', st: 'HP', col: '#cf6066', dark: '#43111d', desc: 'Health. Lost to bad air and hunger; heals on good air and food, fastest on a med bed in a working medbay.' },
  { k: 'mood', st: 'MOOD', col: '#d7a856', dark: '#503a1a', desc: 'Morale. Low morale slows work; meals at a table and sleep in quarters lift it.' },
];
const fmt = (v: number, d = 0) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(d));
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement, text?: string) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

interface Gauge { k: ResK; root: HTMLDivElement; val: HTMLSpanElement; bar: HTMLCanvasElement; tr: HTMLCanvasElement; last: string }
interface CrewCard { id: CrewId; p: Panel; face: HTMLDivElement; task: HTMLDivElement; bars: HTMLCanvasElement[]; dead: boolean; hasFace: boolean }

export class Hud {
  readonly root: HTMLDivElement;
  readonly tags: HTMLDivElement;
  private gauges: Gauge[] = [];
  private speedKeys: PKey[] = [];
  private ovKeys: Record<string, PKey> = {};
  private sun!: HTMLCanvasElement; private day!: HTMLSpanElement; private clockT!: HTMLSpanElement;
  private goal!: Panel; private goalT!: HTMLDivElement; private goalL!: HTMLDivElement; private goalBar!: HTMLCanvasElement; private goalN!: HTMLSpanElement; private goalU!: HTMLDivElement; private goalIdx = -1;
  private alerts!: HTMLDivElement; private alertKeys = new Map<string, { s: ReturnType<typeof status>; seen: number }>();
  private crew!: HTMLDivElement; private cards: CrewCard[] = [];
  private build!: Panel; private buildSlots = new Map<BuildId, Slot>(); private buildKey = ''; private toolKeys: Record<string, PKey> = {}; private roomRow!: HTMLDivElement; private hintEl!: HTMLDivElement;
  private info: Panel | null = null; private infoKey = ''; private infoUpd: (() => void) | null = null;
  private legend: Panel | null = null;
  private tagEls = new Map<string, HTMLDivElement>();
  private acc = 0;

  constructor(readonly host: HudHost) {
    installMeridianCSS();
    this.root = el('div', 'mr-hud', document.body);
    this.tags = el('div', 'mr-tags', document.body);
    this.mkRes(); this.mkTop(); this.mkGoal(); this.mkCrew(); this.mkBuild();
    this.update(1, true);
  }
  dispose() { this.root.remove(); this.tags.remove(); }

  // ---------------------------------------------------------------- life support
  private mkRes() {
    const p = panel({ title: 'LIFE SUPPORT', tone: 'gun', lamps: ['green', 'amber'], serial: 'MER-LS 04', stencil: 'ASTEROID 2031-RQ', cls: 'mr-res', glands: 1 });
    this.root.append(p.el);
    const mk = (k: ResK, mat: boolean) => {
      const r = el('div', 'mr-g' + (mat ? ' mat' : ''), p.body); r.dataset.k = k;
      const ic = el('div', 'ic', r); const icon = resIcon(k, mat ? 24 : 40); if (icon) ic.append(px(icon, 1));
      const top = el('div', 'top', r);
      el('span', 'mr-st b', top, RES[k].short);
      // a material reads its amount on a line of its own under the label (the cell is narrow); its bar stays hidden
      const val = el('span', 'k7-t16 v', mat ? r : top);
      const tr = el('canvas', 'tr', top);
      const bar = el('canvas', 'bar', r);
      this.gauges.push({ k, root: r, val, bar, tr, last: '' });
      bindTip(r, () => this.resTip(k));
    };
    for (const k of LIFE) mk(k, false);
    el('div', 'mr-sep', p.body);
    for (const k of MATS) mk(k, true);
  }
  private resTip(k: ResK): TipContent {
    const b = this.host.base, f = b.flow, cap = b.caps(), info = RES[k];
    const col = { o2: 1, water: 2, power: 3, food: 4, ore: 5, ice: 6, carbon: 7 }[k], tr = b.trend(col);
    const rows: TipContent['rows'] = [];
    if (k === 'o2') { rows.push(['AIR (AVERAGE)', Math.round(b.airAvg() * 100), '%'], ['IN THE TUNNELS', b.airTotal().toFixed(1), 'm3'], ['LANDER BOTTLE', b.res.o2tank.toFixed(1), 'm3'], ['MAKING', (f.o2make * 60).toFixed(1), 'm3/min'], ['BREATHED', (f.o2use * 60).toFixed(1), 'm3/min']); }
    else if (k === 'water') rows.push(['STORED', `${b.res.water.toFixed(0)} / ${cap.water}`, 'L'], ['MELTING', (f.waterMake * 60).toFixed(0), 'L/min'], ['DRUNK', (f.waterUse * 60).toFixed(0), 'L/min']);
    else if (k === 'power') rows.push(['STORED', `${b.res.power.toFixed(0)} / ${cap.power}`, 'kJ'], ['GENERATING', f.gen.toFixed(1), 'kW'], ['DRAWING', f.use.toFixed(1), 'kW'], ['SUN', Math.round(b.sun() * 100), '%']);
    else if (k === 'food') rows.push(['STORED', `${b.res.food.toFixed(1)} / ${cap.food}`, 'meals'], ['GROWING', (f.foodMake * 60).toFixed(2), '/min'], ['EATEN', (f.foodUse * 60).toFixed(2), '/min']);
    else rows.push(['STORED', `${b.res[k].toFixed(0)} / ${cap[k]}`, 'kg'], ['ON THE FLOOR', [...b.piles.values()].filter((p) => p.mat === k).reduce((s, p) => s + p.n, 0), 'kg']);
    rows.push(['TREND', (tr >= 0 ? '+' : '') + tr.toFixed(1), (k === 'o2' ? 'm3' : info.unit) + '/min']);
    const warn = this.warnOf(k);
    return { title: info.name, sub: info.unit.toUpperCase(), desc: info.desc, rows, status: warn ? [warn[0], warn[1]] : undefined };
  }
  private warnOf(k: ResK): [string, StatusKind] | null {
    const b = this.host.base;
    if (k === 'o2') { const a = b.airAvg(); return a < 0.35 ? ['THE AIR IS RUNNING OUT', 'bad'] : a < 0.6 ? ['THE AIR IS THIN: BUILD AN ELECTROLYZER', 'warn'] : null; }
    if (k === 'water') return b.res.water < 3 && b.count('electrolyzer') ? ['NO WATER: MELT ICE', 'bad'] : b.res.water < 12 ? ['WATER LOW', 'warn'] : null;
    if (k === 'power') return b.res.power < 1 && b.flow.eff < 0.99 ? ['BROWNOUT: MACHINES SLOWED', 'bad'] : b.res.power < 80 && b.flow.gen < b.flow.use ? ['POWER LOW: MORE SOLAR OR A BATTERY', 'warn'] : null;
    if (k === 'food') return b.res.food < 1 ? ['NO FOOD', 'bad'] : b.res.food < 4 ? ['RATIONS LOW: GROW FOOD', 'warn'] : null;
    return null;
  }
  private updRes() {
    const b = this.host.base, cap = b.caps();
    for (const g of this.gauges) {
      const k = g.k, info = RES[k];
      let v = '', frac = 0, col = info.col, dark = info.dark;
      if (k === 'o2') { const a = b.airAvg(); v = Math.round(a * 100) + '%'; frac = a / 1.2; }
      else if (k === 'water') { v = fmt(b.res.water) + 'L'; frac = b.res.water / cap.water; }
      else if (k === 'power') { v = fmt(b.res.power) + 'kJ'; frac = b.res.power / cap.power; }
      else if (k === 'food') { v = b.res.food.toFixed(1); frac = b.res.food / cap.food; }
      else { v = fmt(b.res[k]); frac = b.res[k] / cap[k]; }
      const w = this.warnOf(k);
      g.root.classList.toggle('warn', w?.[1] === 'warn'); g.root.classList.toggle('bad', w?.[1] === 'bad');
      if (w?.[1] === 'bad') { col = '#ff5a3a'; dark = '#3a0e08'; }
      if (g.last !== v) { if (g.last && parseFloat(g.last) < parseFloat(v) && MATS.includes(k)) pop(g.val, 0.4); g.val.textContent = v; g.last = v; }
      const mat = MATS.includes(k);
      if (!mat) ledBar(g.bar, 64, 8, frac, col, dark, { segs: 12, marks: k === 'o2' ? [1 / 1.2] : undefined });
      const col_ = { o2: 1, water: 2, power: 3, food: 4, ore: 5, ice: 6, carbon: 7 }[k];
      const tr = b.trend(col_), scale = k === 'power' ? 40 : k === 'water' ? 6 : k === 'o2' ? 1 : k === 'food' ? 0.4 : 6;
      const dir: -1 | 0 | 1 = Math.abs(tr) < scale * 0.15 ? 0 : tr > 0 ? 1 : -1;
      trendArrow(g.tr, dir, Math.abs(tr) > scale * 1.5, dir < 0);
    }
  }

  // ---------------------------------------------------------------- clock, speed, overlays
  private mkTop() {
    const p = panel({ tone: 'gun', head: 12, foot: 12, side: 10, lamps: [], hazard: false, glands: 0, vents: false, guards: false, cls: 'mr-top' });
    this.root.append(p.el);
    const ck = el('div', 'mr-clock', p.body);
    this.day = el('span', 'k7-t16', ck, 'SOL 1');
    this.clockT = el('span', 'mr-st', ck, '06:00');
    this.sun = el('canvas', '', ck); this.sun.style.gridColumn = '1 / -1'; this.sun.style.width = '104px'; this.sun.style.height = '8px';
    bindTip(ck, () => { const b = this.host.base; return { title: 'SOL AND SUN', desc: `A sol on the rock is ${DAY} s. Solar wings only work while the star is up; batteries carry the night.`, rows: [['SUN', Math.round(b.sun() * 100), '%'], ['MISSION TIME', `${Math.floor(b.t / 60)}:${String(Math.floor(b.t % 60)).padStart(2, '0')}`]] }; });
    const sg = el('div', 'mr-grp g-spd', p.body); el('span', 'mr-st', sg, 'SPEED');
    ['||', '1x', '2x', '3x'].forEach((l, i) => { const k = pkey(l, () => this.host.setSpeed(i), { w: 48, h: 30, lamp: i === 0 ? 'red' : 'green', sound: 'switch' }); sg.append(k); this.speedKeys.push(k); bindTip(k, () => ({ title: i === 0 ? 'PAUSE' : `SPEED ${l}`, hint: [[i === 0 ? 'SPACE' : String(i), i === 0 ? 'pause / resume' : 'set speed']] })); });
    const og = el('div', 'mr-grp g-lay', p.body); el('span', 'mr-st', og, 'LAYER');
    const ovs: [Overlay, string, string, string][] = [['o2', 'O2', 'O', 'Oxygen: the tunnel floor tinted by its air (red none, amber thin, green good, teal rich).'], ['power', 'PWR', 'P', 'Power: every machine labelled with what it makes or draws (kW).'], ['water', 'H2O', 'H', 'Water: melters, tanks, electrolyzers and racks with their flows.']];
    for (const [o, l, key, d] of ovs) { const k = pkey(l, () => this.host.setOverlay(this.host.view.overlay === o ? 'none' : o), { w: 62, h: 30, lamp: 'teal', sound: 'toggle' }); og.append(k); this.ovKeys[o] = k; bindTip(k, () => ({ title: `${l} LAYER`, desc: d, hint: [[key, 'toggle']] })); }
    // the fleet's star map (src/space/starmap, through hooks.starmap)
    if (hooks.starmap?.open) { const fg = el('div', 'mr-grp g-flt', p.body); el('span', 'mr-st', fg, 'FLEET'); const k = pkey('MAP', () => hooks.starmap?.open?.(), { w: 64, h: 30, lamp: 'amber', sound: 'confirm' }); fg.append(k); bindTip(k, () => ({ title: 'STAR MAP', desc: 'The sector: your ships, the stations and lanes, merchants and pirates. Trade, raid, claim fields: hold five nodes.', hint: [['M', 'open']] })); }
    if (this.host.settings) { const cg = el('div', 'mr-grp g-cfg', p.body); el('span', 'mr-st', cg, 'MENU'); const k = pkey('CFG', () => this.host.settings?.(), { w: 64, h: 30, lamp: 'amber', sound: 'switch' }); cg.append(k); bindTip(k, () => ({ title: 'SETTINGS', desc: 'Sound, UI scale, fullscreen, screen shake and gore; SAVE & TITLE. The base waits while it is open.', hint: [['ESC', 'with nothing selected'], ['F10', 'anywhere']] })); }
  }
  private updTop() {
    const b = this.host.base, sol = Math.floor(b.t / DAY) + 1, f = (b.t % DAY) / DAY, hh = Math.floor(f * 24), mm = Math.floor((f * 24 - hh) * 60);
    this.day.textContent = `SOL ${sol}`; this.clockT.textContent = `${String((hh + 6) % 24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    ledBar(this.sun, 104, 8, b.sun(), '#eecc8e', '#2a2210', { segs: 18 });
    this.speedKeys.forEach((k, i) => k.setOn(this.host.speed === i));
    for (const [o, k] of Object.entries(this.ovKeys)) k.setOn(this.host.view.overlay === o);
  }
  /** the overlay legend under the clock */
  setLegend(o: Overlay) {
    this.legend?.dispose(); this.legend = null;
    if (o === 'none') return;
    const p = panel({ tone: 'dark', head: 8, foot: 8, side: 8, lamps: [], hazard: false, glands: 0, vents: false, guards: false, cls: 'mr-legend' });
    const item = (c: string, t: string) => { const s = el('span', 'k7-t16', p.body); const i = el('i', '', s); i.style.background = c; s.append(t); };
    if (o === 'o2') { item('#c82818', 'NONE'); item('#e67828', 'THIN'); item('#dcc846', 'FAIR'); item('#5ad26e', 'GOOD'); item('#46c8dc', 'RICH'); }
    else if (o === 'power') { item('#5cff7a', 'MAKES'); item('#ffb02a', 'DRAWS'); item('#8e9190', 'IDLE'); item('#ff5a3a', 'STARVED'); }
    else { item('#6f99c5', 'MAKES WATER'); item('#ffb02a', 'DRINKS'); item('#8e9190', 'IDLE'); }
    this.root.append(p.el); this.legend = p;
  }

  // ---------------------------------------------------------------- objective and alerts
  private mkGoal() {
    const p = panel({ title: 'OBJECTIVE', tone: 'gun', lamps: ['amber'], cls: 'mr-goal', glands: 1 });
    this.root.append(p.el); this.goal = p;
    this.goalT = el('div', 'k7-t16', p.body); this.goalT.style.color = '#f2c862';
    this.goalL = el('div', 'k7-t16 gl', p.body);
    const pr = el('div', 'pr', p.body); this.goalBar = el('canvas', '', pr); this.goalBar.style.width = '180px'; this.goalBar.style.height = '10px'; this.goalN = el('span', 'k7-t16', pr);
    this.goalU = el('div', 'un', p.body);
    this.alerts = el('div', 'mr-alerts', this.root);
  }
  private updGoal() {
    const b = this.host.base, g = b.goalNow();
    if (b.goal !== this.goalIdx) {
      const first = this.goalIdx < 0; this.goalIdx = b.goal;
      this.goal.setTitle(`OBJECTIVE ${Math.min(b.goal + 1, GOALS.length)}/${GOALS.length}`);
      this.goalT.textContent = g ? g.title : 'THE ROCK HOLDS';
      this.goalL.textContent = g ? g.log : 'Every goal met. Keep them alive: the fleet is coming.';
      this.goalU.textContent = '';
      if (g?.unlock.length) {
        el('span', 'mr-st', this.goalU, 'UNLOCKS');
        for (const u of g.unlock) {
          if (u.startsWith('room:')) { const r = ROOMS[u.slice(5) as RoomType]; const s = el('span', 'mr-chip', this.goalU); const i = el('i', '', s); i.style.background = r.tint; i.style.color = r.tint; el('span', 'k7-t16', s, r.name); }
          else if (u.startsWith('drone:')) { const d = DRONES[u.slice(6) as DroneKind]; const ic = glbIcon(d.model, 40, 40); if (ic) { const c = px(ic, 1); this.goalU.append(c); bindTip(c, () => ({ title: d.name, desc: d.desc })); } }
          else { const ic = buildIcon(u as BuildId, 40); if (ic) { const c = px(ic, 1); this.goalU.append(c); bindTip(c, () => ({ title: BUILD[u as BuildId].name, desc: BUILD[u as BuildId].desc })); } }
        }
      }
      if (!first) { pop(this.goal.el, 0.6); this.goal.lamp(0, true); }
    }
    if (g) { const [a, n] = b.goalProgress(g); ledBar(this.goalBar, 180, 10, a / n, '#f2c862', '#3a2a10', { segs: Math.min(30, Math.max(6, n)) }); this.goalN.textContent = `${a} / ${n}`; }
    else { ledBar(this.goalBar, 180, 10, 1, '#5cff7a', '#0e3a18'); this.goalN.textContent = 'DONE'; }
    // alerts: what is wrong right now (kept on screen while true)
    const now: [string, string, StatusKind][] = [];
    for (const k of LIFE) { const w = this.warnOf(k); if (w) now.push([k, w[0], w[1]]); }
    for (const c of b.crew) if (c.alive) {
      if (c.task?.k === 'breathe') now.push(['gasp:' + c.id, `${ROSTER[c.id].short.toUpperCase()} IS GASPING FOR AIR`, 'bad']);
      if (c.health < 40) now.push(['hurt:' + c.id, `${ROSTER[c.id].short.toUpperCase()} IS HURT (${Math.round(c.health)} HP)`, 'warn']);
    }
    if (b.living().length && b.living().every((c) => c.task?.k === 'idle' || !c.task) && b.t > 20) now.push(['idle', 'THE CREW IS IDLE: MARK ROCK TO DIG OR PLACE A BUILD', 'info']);
    const seen = new Set<string>();
    for (const [k, t, kind] of now.slice(0, 5)) {
      seen.add(k);
      let a = this.alertKeys.get(k);
      if (!a) { const p = panel({ tone: 'dark', head: 6, foot: 6, side: 6, lamps: [], hazard: kind === 'bad', glands: 0, vents: false, guards: false, cls: 'mr-alert' }); const s = status(t, kind); p.body.append(s.el); this.alerts.append(p.el); a = { s, seen: 0 }; (s.el as HTMLElement & { _p?: Panel })._p = p; this.alertKeys.set(k, a); if (kind === 'bad') uiSfx('error', 0.4); }
      a.s.set(t, kind);
    }
    for (const [k, a] of this.alertKeys) if (!seen.has(k)) { ((a.s.el as HTMLElement & { _p?: Panel })._p)?.dispose(); this.alertKeys.delete(k); }
  }

  // ---------------------------------------------------------------- crew cards
  private mkCrew() {
    this.crew = el('div', 'mr-crew', this.root);
    for (const c of this.host.base.crew) {
      const d = ROSTER[c.id];
      const p = panel({ tone: 'gun', head: 10, foot: 10, side: 8, lamps: [], hazard: false, glands: 0, vents: false, guards: false, cls: 'mr-cc' });
      this.crew.append(p.el);
      const face = el('div', 'face', p.body);
      const dept = el('div', 'dept', face); dept.style.background = `rgb(${d.dept_col.map((v) => Math.round(v * 255)).join(',')})`;
      const nm = el('div', 'nm', p.body); el('span', 'k7-t16', nm, d.short.toUpperCase()); el('span', 'mr-st', nm, d.job);
      const task = el('div', 'k7-t16 task', p.body);
      const needs = el('div', 'needs', p.body);
      const bars: HTMLCanvasElement[] = [];
      for (const n of NEEDS) { const w = el('div', 'nd', needs); el('span', 'mr-st', w, n.st); const cv = el('canvas', '', w); bars.push(cv); bindTip(w, () => this.needTip(c.id, n.k)); }
      bindTip(nm, () => this.crewTip(c.id));
      p.el.addEventListener('click', () => { uiSfx('select', 0.5); this.host.select({ kind: 'c', id: c.id }, true); });
      this.cards.push({ id: c.id, p, face, task, bars, dead: false, hasFace: false });
    }
  }
  private needVal(c: Crew, k: string) {
    const air = this.host.base.grid.o2[Math.floor(c.y) * N + Math.floor(c.x)];
    return k === 'air' ? Math.min(1, air) : k === 'food' ? 1 - c.hunger / 100 : k === 'rest' ? c.energy / 100 : k === 'hp' ? c.health / 100 : c.mood / 100;
  }
  private needTip(id: CrewId, k: string): TipContent {
    const c = this.host.base.crew.find((q) => q.id === id)!, n = NEEDS.find((q) => q.k === k)!;
    return { title: `${ROSTER[id].short.toUpperCase()}: ${n.st}`, desc: n.desc, rows: [[n.st, Math.round(this.needVal(c, k) * 100), '%']] };
  }
  crewTip(id: CrewId): TipContent {
    const d = ROSTER[id], s = CREW_SHEET[id];
    return { title: d.name.toUpperCase(), sub: `${d.role} · ${d.origin}`, desc: s.pitch, rows: STATS.map((k) => [STAT_NAME[k], '#'.repeat(s.stats[k]) + '.'.repeat(5 - s.stats[k])] as [string, string]), status: [s.traits.map((t) => TRAIT[t].name).join(' · '), 'info'] };
  }
  private updCrew() {
    const b = this.host.base, sel = this.host.view.selected;
    for (const cc of this.cards) {
      const c = b.crew.find((q) => q.id === cc.id); if (!c) continue;
      if (!cc.hasFace) { const f = portrait(c.id); if (f) { cc.face.prepend(px(f, 2)); cc.hasFace = true; } }
      if (!c.alive && !cc.dead) { cc.dead = true; cc.p.el.classList.add('dead'); }
      cc.task.textContent = c.alive ? taskLabel(b, c.task, c.carry) : `DEAD: ${c.cause}`;
      cc.task.style.color = !c.alive ? '#ff8a70' : c.task?.k === 'breathe' ? '#ff9a80' : '';
      NEEDS.forEach((n, i) => { const v = c.alive ? this.needVal(c, n.k) : 0; const low = v < 0.25; ledBar(cc.bars[i], 34, 6, v, low ? '#ff5a3a' : n.col, low ? '#3a0e08' : n.dark, { segs: 6, blink: low && c.alive && Math.floor(performance.now() / 300) % 2 === 0 }); });
      cc.p.el.classList.toggle('sel', sel?.kind === 'c' && sel.id === c.id);
    }
  }

  // ---------------------------------------------------------------- build bar
  private mkBuild() {
    const p = panel({ title: 'CONSTRUCTION', tone: 'gun', lamps: ['green', 'amber'], cls: 'mr-build', stencil: 'LMB PLACE · RMB CANCEL · R TURN', serial: 'FAB-2' });
    this.root.append(p.el); this.build = p;
    // rooms and the hint line share the foot row (the bar stays low on small screens)
    const ft = el('div', 'ft', p.body);
    this.roomRow = el('div', 'rooms', ft);
    this.hintEl = el('div', 'k7-t16 hint', ft);
    this.buildRow();
  }
  private buildRow() {
    const b = this.host.base, p = this.build;
    // the next locked build: the first entry of the first goal not yet met that unlocks one
    let next: BuildId | null = null;
    for (const g of GOALS.slice(b.goal)) { const u = g.unlock.find((x) => !x.includes(':') && !b.unlocked.has(x)); if (u) { next = u as BuildId; break; } }
    const key = [...b.unlocked].sort().join(',') + '|' + next;
    if (key === this.buildKey) return;
    this.buildKey = key;
    p.body.querySelector('.row')?.remove();
    const row = el('div', 'row'); p.body.prepend(row);
    const tools = el('div', 'cat', row); el('span', 'mr-st', tools, 'TOOLS');
    const tl = el('div', 'sl', tools);
    const tk = (id: string, label: string, hot: string, t: Tool, d: string) => {
      const k = pkey(label, () => this.host.setTool(this.host.tool.k === t.k ? { k: 'select' } : t), { w: id === 'cancel' ? 84 : 66, h: 40, lamp: 'amber', sound: 'click', tone: id === 'cancel' ? 'red' : 'cream', hazard: id === 'cancel' });
      tl.append(k); this.toolKeys[id] = k; bindTip(k, () => ({ title: label, desc: d, hint: [[hot, 'tool'], ['DRAG', 'an area'], ['RMB', 'back']] }));
    };
    tk('dig', 'DIG', 'G', { k: 'dig' }, 'Mark rock, ore, ice or carbon to dig: drag over it. The crew (and miner drones) dig reachable marks; each tile leaves a heap to haul. Right-drag clears marks.');
    tk('cancel', 'SCRAP', 'X', { k: 'cancel' }, 'Take a building down (a site refunds in full, a finished machine half) or clear dig marks.');
    let n = 1;
    for (const [cat, name] of CATS) {
      const ids = ORDER.filter((id) => BUILD[id].cat === cat && (b.unlocked.has(id) || id === next));
      if (!ids.length) continue;
      el('div', 'vsep', row);
      const c = el('div', 'cat', row); el('span', 'mr-st', c, name);
      const sl = el('div', 'sl', c);
      for (const id of ids) {
        const locked = !b.unlocked.has(id), hk = locked ? '' : String(n++ % 10);
        const s = slot(46, { n: hk, onClick: () => { if (locked) { uiSfx('error', 0.4); return; } this.host.setTool({ k: 'build', id, rot: 0 }); } });
        const ic = buildIcon(id, 36, locked); if (ic) s.set({ icon: px(ic, 1), state: locked ? 4 : 1 });
        s.el.dataset.id = id; if (hk) s.el.dataset.hk = hk;
        sl.append(s.el); this.buildSlots.set(id, s);
        bindTip(s.el, () => this.buildTip(id, locked));
      }
    }
    // rooms
    this.roomRow.textContent = '';
    const rooms = ROOM_IDS.filter((r) => b.unlocked.has('room:' + r));
    if (rooms.length) {
      el('span', 'mr-st', this.roomRow, 'ROOMS');
      for (const r of rooms) {
        const d = ROOMS[r];
        const k = pkey(d.name, () => this.host.setTool(this.host.tool.k === 'room' && this.host.tool.type === r ? { k: 'select' } : { k: 'room', type: r }), { h: 28, lamp: 'teal', sound: 'click' });
        this.roomRow.append(k); this.toolKeys['room:' + r] = k;
        bindTip(k, () => ({ title: `${d.name} ROOM`, desc: `${d.desc} Drag a rectangle (2 to 6 tiles a side) over dug floor; the crew lay deck plating (1 ore a tile). It works with ${d.needs.map((q) => `${q.n} ${BUILD[q.id].name}`).join(', ')} inside and every tunnel mouth closed by a bulkhead.`, rows: [['BONUS', d.bonus]] }));
      }
    }
    pop(p.el, 0.3);
  }
  private buildTip(id: BuildId, locked: boolean): TipContent {
    const d = BUILD[id], b = this.host.base;
    if (locked) { const g = GOALS.find((q) => q.unlock.includes(id)); return { title: '? ? ?', sub: 'LOCKED', desc: g ? `Unlocks with the objective ${g.title}.` : 'Not yet.', status: ['NOT YET UNLOCKED', 'warn'] }; }
    const rows: TipContent['rows'] = [];
    for (const m of MATS) { const c = d.cost[m as keyof typeof d.cost]; if (c) rows.push([RES[m].name, `${c} (HAVE ${Math.floor(b.res[m])})`, 'kg']); }
    rows.push(['SIZE', `${d.w} x ${d.h}`, 'tiles']);
    if (d.kw) rows.push([d.kw > 0 ? 'MAKES' : 'DRAWS', Math.abs(d.kw).toFixed(1), 'kW']);
    if (d.make) for (const [k, v] of Object.entries(d.make)) rows.push(['MAKES ' + k.toUpperCase(), (v! * 60).toFixed(k === 'food' ? 1 : 0), '/min']);
    if (d.use) for (const [k, v] of Object.entries(d.use)) rows.push(['USES ' + k.toUpperCase(), (v! * 60).toFixed(1), '/min']);
    if (d.room) rows.push(['ROOM', ROOMS[d.room].name]);
    const ok = b.canAfford(d.cost);
    return { title: d.name, sub: d.cat.toUpperCase(), desc: d.desc, rows, status: ok ? ['READY TO PLACE', 'ok'] : ['NOT ENOUGH MATERIAL: DIG AND HAUL', 'warn'], hint: [['LMB', 'place'], ['R', 'turn']] };
  }
  private updBuild() {
    this.buildRow();
    const b = this.host.base, t = this.host.tool;
    for (const [id, s] of this.buildSlots) {
      if (!b.unlocked.has(id)) continue;
      s.el.classList.toggle('on', t.k === 'build' && t.id === id);
      s.el.classList.toggle('cant', !b.canAfford(BUILD[id].cost));
    }
    for (const [id, k] of Object.entries(this.toolKeys)) k.setOn(id === t.k || (t.k === 'room' && id === 'room:' + t.type));
    this.hintEl.textContent = this.host.hint;
  }
  /** the slot for a hotkey number ('1'..'0') */
  hotkey(k: string): BuildId | null { for (const [id, s] of this.buildSlots) if (s.el.dataset.hk === k) return id; return null; }

  // ---------------------------------------------------------------- info panel
  private updInfo(force = false) {
    const s = this.host.view.selected, b = this.host.base;
    const key = s ? `${s.kind}:${s.id}` : '';
    if (key !== this.infoKey || force) {
      this.info?.dispose(); this.info = null; this.infoUpd = null; this.infoKey = key;
      if (!s) return;
      if (s.kind === 'b') { const q = b.bld(s.id as number); if (q) this.infoBuilding(q); }
      else if (s.kind === 'c') this.infoCrew(s.id as CrewId);
      else if (s.kind === 'd') this.infoDrone(s.id as number);
      else this.infoTile(s.id as number);
    }
    this.infoUpd?.();
  }
  private infoPanel(title: string, lamps: ('green' | 'amber' | 'red' | 'teal')[] = ['green']) {
    const p = panel({ title, tone: 'gun', lamps, cls: 'mr-info', glands: 1 });
    this.root.append(p.el); this.info = p; pop(p.el, 0.3);
    return p;
  }
  private infoBuilding(q: Building) {
    const b = this.host.base, d = q.def === 'pod' ? null : BUILD[q.def];
    const p = this.infoPanel(d ? d.name : 'LANDER');
    const ic = glbIcon(d ? d.model : 'space/pod', 64, 64); if (ic) { const c = px(ic, 1, 'pic'); p.body.append(c); }
    const st = p.status('', 'info');
    p.text(d ? d.desc : 'The lander: rations, the O2 bottle (its regulator bleeds air into the cave when it thins), a small cell (0.6 kW) and storage. The crew sleep on its floor until there are bunks.', { dim: true });
    const rows = el('div', 'rows', p.body);
    const kvs: Record<string, ReturnType<typeof kv>> = {};
    const row = (k: string) => { kvs[k] = kv(k, ''); rows.append(kvs[k].el); return kvs[k]; };
    const keys = el('div', 'keys', p.body);
    const room = q.def !== 'pod' ? b.roomOf(q.y * N + q.x) : null;
    if (d) {
      if (d.kw) row(d.kw > 0 ? 'MAKES' : 'DRAWS');
      if (q.def === 'hydroponics') row('TENDED');
      if (q.def === 'lab_bench') row('DATA');
      if (d.room) row('ROOM');
      const sc = pkey('SCRAP', () => { if (b.deconstruct(q.id)) { uiSfx('metal', 0.6); this.host.select(null); } }, { tone: 'red', hazard: true, h: 30, lamp: 'red', sound: 'metal' });
      keys.append(sc); bindTip(sc, () => ({ title: 'SCRAP', desc: q.done ? 'Take it down: half its material back.' : 'Cancel the site: all its material back.' }));
    }
    // drone bay: order a drone, the parts printing, assembly
    let parts: HTMLDivElement | null = null;
    if (q.def === 'drone_bay') {
      p.section('PRODUCTION');
      parts = el('div', 'parts', p.body);
      for (const kind of ['miner', 'hauler'] as DroneKind[]) {
        const dd = DRONES[kind], cost = b.droneCost(kind);
        const k = pkey(`BUILD ${dd.tag}`, () => { const r = b.orderDrone(q.id, kind); if (r) { uiSfx('error', 0.5); this.host.hint = r; } else uiSfx('confirm', 0.6); }, { h: 30, lamp: 'green', sound: 'click', icon: (() => { const i = glbIcon(dd.model, 22, 22); return i ? px(i, 1) : undefined; })() });
        keys.prepend(k);
        bindTip(k, () => ({ title: dd.name, desc: dd.desc, rows: [...dd.parts.map((pp) => [PARTS[pp].name, `${PARTS[pp].print}s`] as [string, string]), ['COST', Object.entries(cost).map(([m, v]) => `${v} ${m.toUpperCase()}`).join(' ')], ['ASSEMBLY', `${dd.assemble}s crew work`]], status: b.unlocked.has('drone:' + kind) ? (b.canAfford(cost) ? ['READY', 'ok'] : ['NOT ENOUGH MATERIAL', 'warn']) : ['LOCKED', 'warn'] }));
      }
    }
    this.infoUpd = () => {
      const qq = b.bld(q.id); if (!qq) { this.host.select(null); return; }
      const brown = b.flow.eff < 0.99 && d && d.kw < 0;
      if (!qq.done) st.set(`UNDER CONSTRUCTION ${Math.floor((qq.prog / (d?.work ?? 1)) * 100)}%`, 'busy');
      else if (qq.def === 'pod') st.set('LANDER OK', 'ok');
      else if (d && d.kw < 0) st.set(qq.run > 0.05 ? (brown ? 'RUNNING SLOW: BROWNOUT' : 'RUNNING') : qq.def === 'ice_melter' && b.res.ice < 0.05 ? 'IDLE: NO ICE IN STORE' : qq.def === 'electrolyzer' && b.res.water < 0.2 ? 'IDLE: NO WATER' : 'IDLE: NOTHING TO DO', qq.run > 0.05 ? (brown ? 'warn' : 'ok') : 'info');
      else if (qq.def === 'solar') st.set(qq.run > 0.05 ? `GENERATING ${(2.2 * qq.run).toFixed(1)} kW` : 'NIGHT: NO SUN', qq.run > 0.05 ? 'ok' : 'info');
      else st.set('OK', 'ok');
      if (d?.kw && kvs.MAKES) kvs.MAKES.set((d.kw * qq.run).toFixed(1), { unit: 'kW', color: '#5cff7a' });
      if (d?.kw && kvs.DRAWS) kvs.DRAWS.set((-d.kw * qq.run).toFixed(1), { unit: 'kW', color: '#ffb02a' });
      if (kvs.TENDED) kvs.TENDED.set(Math.round(qq.tend * 100), { unit: '%', bar: qq.tend, color: qq.tend < 0.2 ? '#ff8a70' : undefined });
      if (kvs.DATA) kvs.DATA.set(b.res.data.toFixed(1));
      if (kvs.ROOM) kvs.ROOM.set(room ? `${ROOMS[room.type].name}${b.roomWorks(room) ? '' : ' (NOT WORKING)'}` : 'NONE');
      if (parts) {
        parts.textContent = '';
        const o = qq.order;
        if (!o) { el('span', 'k7-t16', parts, 'BAY IDLE').style.gridColumn = '1 / -1'; }
        else {
          for (const pp of o.parts) { el('span', 'k7-t16', parts, PARTS[pp.id].name); const cv = el('canvas', '', parts); ledBar(cv, 120, 8, pp.t / PARTS[pp.id].print, '#62e8d8', '#0a3a3a', { segs: 12 }); }
          el('span', 'k7-t16', parts, 'ASSEMBLY'); const cv = el('canvas', '', parts); ledBar(cv, 120, 8, o.work / DRONES[o.kind].assemble, '#f2c862', '#3a2a10', { segs: 12 });
        }
      }
    };
    if (room) {
      p.section(`${ROOMS[room.type].name} ROOM`);
      const chk = el('div', '', p.body);
      const upd0 = this.infoUpd;
      this.infoUpd = () => { upd0(); chk.textContent = ''; for (const [t, ok] of b.roomCheck(room)) chk.append(status(t, ok ? 'ok' : 'warn').el); };
    }
  }
  private infoCrew(id: CrewId) {
    const b = this.host.base, d = ROSTER[id], s = CREW_SHEET[id];
    const p = this.infoPanel(d.short.toUpperCase(), ['green', 'amber']);
    const f = portrait(id); if (f) p.body.append(px(f, 2, 'pic'));
    el('div', 'k7-t16', p.body, d.role).style.color = '#ddd8c2';
    const st = p.status('', 'info');
    p.section('STATS');
    const sg = el('div', 'parts', p.body);
    for (const k of STATS) { const l = el('span', 'k7-t16', sg, STAT_NAME[k]); const cv = el('canvas', '', sg); pips(cv, s.stats[k]); cv.style.width = '58px'; cv.style.height = '10px'; bindTip(l, () => ({ title: STAT_NAME[k], desc: STAT_DESC[k], rows: [['LEVEL', s.stats[k], '/ 5']] })); }
    p.section('TRAITS');
    const tr = el('div', 'keys', p.body);
    for (const t of s.traits) { const c = el('span', 'mr-chip ' + (TRAIT[t].good ? 'good' : 'bad'), tr); el('i', '', c); el('span', 'k7-t16', c, TRAIT[t].name); bindTip(c, () => ({ title: TRAIT[t].name, desc: TRAIT[t].desc, status: [TRAIT[t].good ? 'A STRENGTH' : 'A FLAW', TRAIT[t].good ? 'ok' : 'warn'] })); }
    this.infoUpd = () => {
      const c = b.crew.find((q) => q.id === id); if (!c) return;
      st.set(c.alive ? taskLabel(b, c.task, c.carry) : `DEAD: ${c.cause}`, !c.alive ? 'bad' : c.task?.k === 'breathe' ? 'bad' : c.task?.k === 'idle' ? 'info' : 'ok');
    };
  }
  private infoDrone(id: number) {
    const b = this.host.base, dr = b.drones.find((q) => q.id === id); if (!dr) return;
    const dd = DRONES[dr.kind];
    const p = this.infoPanel(`${dd.name} ${dd.tag}`, ['teal']);
    const ic = glbIcon(dd.model, 64, 64); if (ic) p.body.append(px(ic, 1, 'pic'));
    const st = p.status('', 'info'); p.text(dd.desc, { dim: true });
    const bat = p.kv('BATTERY', '');
    this.infoUpd = () => { const q = b.drones.find((x) => x.id === id); if (!q) return; st.set(q.task ? q.task.k.toUpperCase() + (q.carry ? ` (${q.carry.n} ${q.carry.mat.toUpperCase()})` : '') : 'PARKED', q.battery < 0.2 ? 'warn' : 'ok'); bat.set(Math.round(q.battery * 100), { unit: '%', bar: q.battery, color: q.battery < 0.2 ? '#ff8a70' : undefined }); };
  }
  private infoTile(i: number) {
    const b = this.host.base, g = b.grid, k = g.kind[i];
    const p = this.infoPanel(KIND_NAME[k]);
    const st = p.status('', 'info');
    const air = p.kv('AIR', ''); const heap = p.kv('HEAP', '');
    const keys = el('div', 'keys', p.body);
    if (HARD[k]) { const m = pkey(g.mark[i] ? 'UNMARK' : 'MARK TO DIG', () => { b.markDig(i, !g.mark[i]); uiSfx('click', 0.5); this.updInfo(true); }, { h: 30, lamp: 'amber' }); keys.append(m); }
    this.infoUpd = () => {
      const kk = g.kind[i];
      st.set(kk === K.FLOOR ? (g.room[i] >= 0 ? `${ROOMS[b.roomOf(i)!.type].name} DECK` : 'DUG TUNNEL') : HARD[kk] ? (g.mark[i] ? 'MARKED FOR DIGGING' : 'SOLID: DIGGABLE') : kk === K.CRUST ? 'THE OUTER CRUST: SOLAR WINGS MOUNT HERE' : 'SPACE', g.mark[i] ? 'busy' : 'info');
      air.set(kk === K.FLOOR ? Math.round(g.o2[i] * 100) : '-', { unit: kk === K.FLOOR ? '%' : '', bar: kk === K.FLOOR ? Math.min(1, g.o2[i]) : 0 });
      const pl = b.piles.get(i); heap.set(pl ? `${pl.n} ${pl.mat.toUpperCase()}` : 'NONE');
    };
  }

  // ---------------------------------------------------------------- world tags
  private tag(key: string, cls: string, html: (e: HTMLDivElement) => void, at: THREE.Vector3, live: Set<string>) {
    const pr = this.host.project(at);
    if (!pr.on) return;
    let e = this.tagEls.get(key);
    if (!e) { e = el('div', 'mr-tag ' + cls, this.tags); this.tagEls.set(key, e); }
    e.className = 'mr-tag ' + cls;
    html(e);
    e.style.left = Math.round(pr.x) + 'px'; e.style.top = Math.round(pr.y) + 'px';
    live.add(key);
  }
  private updTags() {
    const b = this.host.base, v = this.host.view, live = new Set<string>(), close = this.host.camDist() < 46, ov = v.overlay;
    const P = new THREE.Vector3();
    if (close) for (const c of b.crew) {
      const w = v.crewWorld(c.id, P); if (!w) continue;
      w.y = 2.4;
      this.tag('c:' + c.id, '', (e) => { if (e.dataset.v !== c.id + c.alive) { e.dataset.v = c.id + c.alive; e.innerHTML = ''; const s = el('span', 'k7-t16', e, ROSTER[c.id].short.toUpperCase()); s.style.color = c.alive ? CREW_SHEET[c.id].accent : '#8e9190'; s.style.filter = 'brightness(1.5)'; } }, w, live);
    }
    for (const q of b.buildings) {
      const ctr = new THREE.Vector3((q.x + q.w / 2) * TILE, q.def === 'solar' ? 4.2 : 2.9, (q.y + q.h / 2) * TILE);
      if (!q.done && q.def !== 'pod') {
        const f = q.prog / BUILD[q.def].work;
        this.tag('s:' + q.id, '', (e) => { e.innerHTML = ''; el('span', 'mr-st b', e, 'SITE'); const cv = el('canvas', 'bar', e); ledBar(cv, 26, 4, f, '#62e8d8', '#0a3a3a', { segs: 6 }); }, ctr, live);
        continue;
      }
      if (ov === 'power' && q.def !== 'pod') {
        const d = BUILD[q.def]; if (!d.kw && q.def !== 'battery') continue;
        const val = q.def === 'battery' ? `${Math.round(b.res.power)}kJ` : `${d.kw > 0 ? '+' : '-'}${Math.abs(d.kw * (d.kw > 0 ? q.run : q.run || 0)).toFixed(1)}kW`;
        const cls = d.kw > 0 ? (q.run > 0.05 ? 'gen' : 'off') : q.run > 0.05 ? (b.flow.eff < 0.99 ? 'bad' : 'use') : 'off';
        this.tag('o:' + q.id, 'ov ' + cls, (e) => { if (e.textContent !== val) { e.innerHTML = ''; el('span', 'k7-t16', e, val); } }, ctr, live);
      } else if (ov === 'water') {
        const id = q.def; let val = '', cls = 'off';
        if (id === 'ice_melter') { val = q.run > 0.05 ? `+${(q.run * 60).toFixed(0)}L/m` : 'NO ICE'; cls = q.run > 0.05 ? 'gen' : 'off'; }
        else if (id === 'electrolyzer') { val = q.run > 0.05 ? `-${(7.2 * q.run).toFixed(1)}L/m` : 'IDLE'; cls = q.run > 0.05 ? 'use' : 'off'; }
        else if (id === 'hydroponics') { val = q.run > 0.05 ? '-2.4L/m' : 'DRY'; cls = q.run > 0.05 ? 'use' : 'bad'; }
        else if (id === 'water_tank' || id === 'pod') { val = `${Math.round(b.res.water)}L`; cls = 'gen'; }
        else continue;
        this.tag('w:' + q.id, 'ov ' + cls, (e) => { if (e.textContent !== val) { e.innerHTML = ''; el('span', 'k7-t16', e, val); } }, ctr, live);
      }
    }
    for (const [k, e] of this.tagEls) if (!live.has(k)) { e.remove(); this.tagEls.delete(k); }
    // a tag never slides under a panel (it would show clipped at the panel's edge): it hides until clear
    const obs = [...this.root.children].filter((c) => (c as HTMLElement).offsetParent !== null).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
    for (const e of this.tagEls.values()) {
      const x = parseFloat(e.style.left), y = parseFloat(e.style.top), w = e.offsetWidth, h = e.offsetHeight;
      const l = x - w / 2, t = y - h, hit = obs.some((r) => l < r.right + 4 && l + w > r.left - 4 && t < r.bottom + 4 && y > r.top - 4);
      e.style.visibility = hit ? 'hidden' : '';
    }
  }

  // ---------------------------------------------------------------- tick
  update(dt: number, force = false) {
    this.updTags();
    this.acc -= dt;
    if (this.acc > 0 && !force) return;
    this.acc = 0.25;
    this.updRes(); this.updTop(); this.updGoal(); this.updCrew(); this.updBuild(); this.updInfo();
  }
}
